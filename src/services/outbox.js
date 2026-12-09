// Transactional outbox worker (§10): sends the Telegram alert, the staff email and the
// visitor acknowledgement independently, retrying with back-off at 1 min, 5 min,
// 30 min, 2 h, 6 h and 24 h. A job that still fails is dead-lettered and the owner is
// alerted by email. The visitor's HTTP response never waits for any of this.
import { q, q1 } from '../lib/db/index.js';
import { config } from '../config.js';
import { log } from '../lib/log.js';
import { sendEmail } from '../lib/notify/mailer.js';
import { sendTelegram } from '../lib/notify/telegram.js';
import { getSettings } from './settings.js';
import { loadTranslations } from './i18n-content.js';
import { telegramText, staffEmail, ackEmail, ownerAlert } from './notifications.js';
import { applyRetention } from './enquiries.js';

export const BACKOFF_MS = [60e3, 5 * 60e3, 30 * 60e3, 2 * 3600e3, 6 * 3600e3, 24 * 3600e3];
export const MAX_ATTEMPTS = BACKOFF_MS.length + 1; // first try + six retries
const EVENT_FOR = { telegram: 'telegram_sent', staff_email: 'email_sent', ack_email: 'ack_sent' };

async function enquiryContext(enquiryId) {
  const enquiry = await q1('SELECT * FROM enquiries WHERE id = $1', [enquiryId]);
  if (!enquiry) return null;
  const ctx = { enquiry, tour: null, departure: null, experience: null };
  if (enquiry.tour_id) {
    ctx.tour = { id: enquiry.tour_id, i18n: (await loadTranslations('tour', [enquiry.tour_id])).get(enquiry.tour_id) };
  }
  if (enquiry.departure_id) ctx.departure = await q1('SELECT start_date, end_date FROM departures WHERE id = $1', [enquiry.departure_id]);
  if (enquiry.experience_id) {
    ctx.experience = { id: enquiry.experience_id, i18n: (await loadTranslations('experience', [enquiry.experience_id])).get(enquiry.experience_id) };
  }
  return ctx;
}

async function deliver(job) {
  const settings = await getSettings();
  if (job.kind === 'owner_alert') {
    const to = config.email.ownerAlertTo || settings.contact_email;
    const msg = ownerAlert(job.payload.job, job.payload.reference);
    await sendEmail({ to, ...msg });
    // Best effort: also ping the ops Telegram group.
    await sendTelegram(`⚠ ${msg.subject}`, { chatId: config.telegram.opsChatId }).catch(() => {});
    return 'sent';
  }
  if (job.kind === 'user_email') {
    await sendEmail(job.payload);
    return 'sent';
  }
  const ctx = await enquiryContext(job.enquiry_id);
  if (!ctx) return 'skipped'; // enquiry deleted on request — nothing to send
  if (ctx.enquiry.status === 'spam') return 'skipped';
  if (job.kind === 'telegram') return sendTelegram(telegramText(ctx, settings.telegram_alert_mode === 'minimal' ? 'minimal' : 'full'));
  if (job.kind === 'staff_email') {
    const to = config.email.staffTo || settings.contact_email;
    return sendEmail({ to, ...staffEmail(ctx) });
  }
  if (job.kind === 'ack_email') return sendEmail({ to: ctx.enquiry.email, replyTo: settings.contact_email, ...ackEmail(ctx, settings) });
  throw new Error(`Unknown job kind ${job.kind}`);
}

async function claim(limit) {
  return q(
    `UPDATE outbox_jobs SET status = 'processing', attempts = attempts + 1, locked_until = now() + interval '5 minutes'
     WHERE id IN (
       SELECT id FROM outbox_jobs
       WHERE (status = 'pending' AND run_at <= now()) OR (status = 'processing' AND locked_until < now())
       ORDER BY run_at, id LIMIT $1 FOR UPDATE SKIP LOCKED)
     RETURNING *`,
    [limit],
  );
}

async function succeed(job, result) {
  await q("UPDATE outbox_jobs SET status = 'done', done_at = now(), locked_until = NULL, last_error = NULL WHERE id = $1", [job.id]);
  if (job.enquiry_id && EVENT_FOR[job.kind]) {
    await q('INSERT INTO enquiry_events (enquiry_id, type, payload) VALUES ($1, $2, $3::jsonb)', [job.enquiry_id, EVENT_FOR[job.kind], JSON.stringify({ attempt: job.attempts, result: String(result ?? '') })]);
  }
}

async function fail(job, err) {
  const message = String(err?.message || err).slice(0, 500);
  if (job.attempts >= MAX_ATTEMPTS) {
    await q("UPDATE outbox_jobs SET status = 'dead', locked_until = NULL, last_error = $2 WHERE id = $1", [job.id, message]);
    if (job.enquiry_id) {
      await q('INSERT INTO enquiry_events (enquiry_id, type, payload) VALUES ($1, $2, $3::jsonb)', [job.enquiry_id, 'notify_dead', JSON.stringify({ kind: job.kind, attempts: job.attempts, error: message })]);
    }
    if (job.kind !== 'owner_alert') {
      const ref = job.enquiry_id ? (await q1('SELECT reference FROM enquiries WHERE id = $1', [job.enquiry_id]))?.reference : null;
      await q("INSERT INTO outbox_jobs (enquiry_id, kind, payload) VALUES ($1, 'owner_alert', $2::jsonb)", [
        job.enquiry_id,
        JSON.stringify({ reference: ref, job: { kind: job.kind, attempts: job.attempts, last_error: message } }),
      ]);
    }
    log.error({ job_id: job.id, kind: job.kind, err: message }, 'outbox job dead-lettered');
    return;
  }
  const delay = BACKOFF_MS[job.attempts - 1];
  await q("UPDATE outbox_jobs SET status = 'pending', locked_until = NULL, last_error = $2, run_at = now() + ($3::int * interval '1 millisecond') WHERE id = $1", [job.id, message, delay]);
  if (job.enquiry_id) {
    await q('INSERT INTO enquiry_events (enquiry_id, type, payload) VALUES ($1, $2, $3::jsonb)', [job.enquiry_id, 'notify_retry', JSON.stringify({ kind: job.kind, attempt: job.attempts, next_in_ms: delay, error: message })]);
  }
  log.warn({ job_id: job.id, kind: job.kind, attempt: job.attempts, err: message }, 'outbox job failed, will retry');
}

/** Process due jobs once. Returns the number processed. */
export async function runOnce({ limit = 20 } = {}) {
  // UPDATE … RETURNING does not keep the subquery order: send oldest first.
  const jobs = (await claim(limit)).sort((a, b) => new Date(a.run_at) - new Date(b.run_at) || Number(a.id) - Number(b.id));
  for (const job of jobs) {
    try {
      const result = await deliver(job);
      await succeed(job, result);
    } catch (err) {
      await fail(job, err);
    }
  }
  return jobs.length;
}

/** Outbox health for /readyz, dashboards and alerts (§16 "Outbox health"). */
export async function outboxHealth() {
  const r = await q1(`SELECT
      count(*) FILTER (WHERE status IN ('pending','processing')) AS pending,
      count(*) FILTER (WHERE status IN ('pending','processing') AND created_at < now() - interval '15 minutes') AS stale,
      count(*) FILTER (WHERE status = 'dead') AS dead,
      min(created_at) FILTER (WHERE status IN ('pending','processing')) AS oldest
    FROM outbox_jobs`);
  return { pending: Number(r.pending), stale: Number(r.stale), dead: Number(r.dead), oldest: r.oldest };
}

async function checkHealthAndAlert() {
  const h = await outboxHealth();
  if (!h.stale && !h.dead) return;
  const state = await q1("SELECT value FROM ops_state WHERE key = 'outbox_alert'");
  const signature = `${h.stale}:${h.dead}`;
  const last = state?.value;
  if (last && last.signature === signature && Date.now() - new Date(last.at).getTime() < 6 * 3600e3) return;
  await q(
    `INSERT INTO ops_state (key, value, updated_at) VALUES ('outbox_alert', $1::jsonb, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [JSON.stringify({ signature, at: new Date().toISOString() })],
  );
  const text = `⚠ Jailoo outbox: ${h.stale} job(s) older than 15 min, ${h.dead} dead-lettered. Check ${config.publicBaseUrl}/admin`;
  log.error(h, 'outbox health alert');
  await sendTelegram(text, { chatId: config.telegram.opsChatId }).catch(() => {});
  const settings = await getSettings();
  await sendEmail({ to: config.email.ownerAlertTo || settings.contact_email, subject: '[Jailoo] Outbox health alert', text, html: `<p>${text}</p>` }).catch(() => {});
}

async function housekeeping() {
  const r = await applyRetention();
  await q("DELETE FROM sessions WHERE expires_at < now() - interval '1 day' OR revoked_at < now() - interval '1 day'");
  await q("DELETE FROM user_tokens WHERE expires_at < now() - interval '7 days'");
  await q("DELETE FROM outbox_jobs WHERE status = 'done' AND done_at < now() - interval '90 days'");
  if (r.anonymised || r.spamDeleted) log.info(r, 'retention applied');
}

/** Long-running loop used by `npm run worker` (and in-process in development). */
export function startWorker({ intervalMs = 5000 } = {}) {
  let stopped = false;
  let timer;
  let lastHealth = 0;
  let lastHousekeeping = 0;
  const tick = async () => {
    if (stopped) return;
    try {
      while ((await runOnce()) > 0 && !stopped);
      if (Date.now() - lastHealth > 60_000) {
        lastHealth = Date.now();
        await checkHealthAndAlert();
      }
      if (Date.now() - lastHousekeeping > 6 * 3600e3) {
        lastHousekeeping = Date.now();
        await housekeeping();
      }
    } catch (err) {
      log.error({ err }, 'outbox worker tick failed');
    }
    if (!stopped) timer = setTimeout(tick, intervalMs);
  };
  timer = setTimeout(tick, 200);
  log.info({ intervalMs }, 'outbox worker started');
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
