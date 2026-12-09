// Enquiries: store first, notify second (§10). The enquiry row and its outbox jobs
// are written in one transaction; the HTTP response never waits for a notifier.
import { createHash } from 'node:crypto';
import { q, q1, tx } from '../lib/db/index.js';
import { PgError } from '../lib/db/pg.js';
import { validate } from '../../public/js/shared/validate.js';
import { enquirySchema } from '../../public/js/shared/schemas.js';
import { quote } from '../lib/pricing.js';
import { verifyTurnstile } from '../lib/notify/turnstile.js';
import { getCatalogue } from './catalogue.js';
import { getSettings } from './settings.js';
import { config, LANGS } from '../config.js';
import { log } from '../lib/log.js';

export const IDEMPOTENCY_WINDOW_MS = 10 * 60 * 1000;
export const STATUSES = ['new', 'contacted', 'proposal_sent', 'won', 'lost', 'spam'];
export const TYPES = ['tour', 'experience', 'partner', 'general'];
export const NOTIFY_KINDS = ['telegram', 'staff_email', 'ack_email'];

export class EnquiryRejected extends Error {
  constructor(reason, errors = []) {
    super(reason);
    this.status = 422;
    this.reason = reason;
    this.errors = errors;
  }
}

const ipHash = (ip) => createHash('sha256').update(`${config.sessionSecret}:${ip}`).digest('hex').slice(0, 32);

export function formatReference(year, n) {
  return `JL-${year}-${String(n).padStart(5, '0')}`;
}

async function nextReference(c) {
  const year = new Date().getUTCFullYear();
  const r = await c.query(
    `INSERT INTO reference_counters (year, last) VALUES ($1, 1)
     ON CONFLICT (year) DO UPDATE SET last = reference_counters.last + 1 RETURNING last`,
    [year],
  );
  return formatReference(year, r.rows[0].last);
}

async function findByIdempotencyKey(key) {
  if (!key) return null;
  return q1(`SELECT id, reference, created_at FROM enquiries WHERE idempotency_key = $1 AND created_at > now() - interval '10 minutes'`, [key]);
}

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

/**
 * Validate, de-duplicate, verify and store an enquiry.
 * @param {object} input raw form/JSON body
 * @param {object} meta { ip, idempotencyKey, lang, turnstileToken, referrer }
 * @returns {Promise<{reference, created:boolean}>}
 */
export async function submitEnquiry(input, meta) {
  const body = { ...input };
  // Honeypot: real people never fill the hidden "website" field (ENQ-05).
  const honeypot = body.website;
  delete body.website;
  const turnstileToken = meta.turnstileToken ?? body['cf-turnstile-response'];
  for (const k of ['cf-turnstile-response', 'idempotency_key', 'lang', '_csrf', ...UTM_KEYS, 'referrer']) delete body[k];

  if (honeypot) {
    log.warn({ ip_hash: ipHash(meta.ip), reason: 'honeypot' }, 'enquiry blocked');
    throw new EnquiryRejected('spam');
  }

  const idemKey = typeof meta.idempotencyKey === 'string' && /^[\w-]{8,100}$/.test(meta.idempotencyKey) ? meta.idempotencyKey : null;
  const existing = await findByIdempotencyKey(idemKey);
  if (existing) return { reference: existing.reference, created: false };

  const { valid, errors, value } = validate(enquirySchema, body);
  if (!valid) throw new EnquiryRejected('validation', errors);

  const turnstile = await verifyTurnstile(turnstileToken, meta.ip);
  if (turnstile === 'missing' || turnstile === 'failed') {
    log.warn({ ip_hash: ipHash(meta.ip), reason: `turnstile_${turnstile}` }, 'enquiry blocked');
    throw new EnquiryRejected('bot_check', [{ field: 'turnstile', keyword: turnstile, params: {} }]);
  }

  const cat = await getCatalogue();
  const settings = await getSettings();
  // Unknown slugs are ignored without an error (TOUR-02).
  const tour = value.tour ? cat.toursBySlug.get(value.tour) || null : null;
  const departure = tour && value.departure ? tour.departures.find((d) => d.id === value.departure) || null : null;
  const experience = value.interest ? cat.experiences.find((x) => x.slug === value.interest) || null : null;

  let estimate = null;
  if (tour && value.travellers) {
    estimate = quote(
      tour,
      { travellers: value.travellers, singles: value.single_rooms || 0, departureId: departure?.id, month: departure ? null : value.month },
      { kgsRate: settings.show_kgs ? Number(settings.kgs_rate) : null, kgsRateDate: settings.kgs_rate_date },
    );
    estimate.tier_snapshot_at = new Date().toISOString();
  }

  const lang = LANGS.includes(meta.lang) ? meta.lang : 'en';
  const utm = {};
  for (const k of UTM_KEYS) {
    const v = input[k];
    if (typeof v === 'string' && v.trim()) utm[k] = v.trim().slice(0, 120);
  }

  try {
    return await tx(async (c) => {
      const reference = await nextReference(c);
      const row = (
        await c.query(
          `INSERT INTO enquiries (reference, type, name, email, phone, tour_id, departure_id, experience_id, preferred_month,
             travellers, single_rooms, message, language, estimate_snapshot, utm, referrer,
             turnstile_status, idempotency_key, ip_hash, customer_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, $14::jsonb, $15::jsonb, $16, $17, $18, $19, $20)
           RETURNING id, reference`,
          [
            reference,
            value.type,
            value.name,
            value.email.toLowerCase(),
            value.phone || null,
            tour?.id || null,
            departure?.id || null,
            experience?.id || null,
            departure ? departure.start_date.slice(0, 7) : value.month || null,
            value.travellers || null,
            value.single_rooms ?? null,
            value.message || null,
            lang,
            estimate ? JSON.stringify(estimate) : null,
            JSON.stringify(utm),
            typeof input.referrer === 'string' ? input.referrer.slice(0, 300) : meta.referrer?.slice(0, 300) || null,
            turnstile,
            idemKey,
            ipHash(meta.ip),
            meta.customerId || null,
          ],
        )
      ).rows[0];
      await c.query(`INSERT INTO enquiry_events (enquiry_id, type, payload) VALUES ($1, 'created', $2::jsonb)`, [row.id, JSON.stringify({ turnstile, lang })]);
      for (const kind of NOTIFY_KINDS) {
        await c.query('INSERT INTO outbox_jobs (enquiry_id, kind) VALUES ($1, $2)', [row.id, kind]);
      }
      return { reference: row.reference, created: true, id: row.id };
    });
  } catch (err) {
    // Two identical submissions racing: the unique index decides, both get one reference (ENQ-04).
    if (err instanceof PgError && err.code === '23505' && err.constraint === 'enquiries_idempotency_key') {
      const again = await q1('SELECT reference FROM enquiries WHERE idempotency_key = $1', [idemKey]);
      if (again) return { reference: again.reference, created: false };
    }
    throw err;
  }
}

// ---------------------------------------------------------------- back office

export async function listEnquiries({ status, type, from, to, assignee, search, limit = 50, cursor } = {}) {
  const where = [];
  const params = [];
  const p = (v) => {
    params.push(v);
    return `$${params.length}`;
  };
  if (status) where.push(`e.status = ${p(status)}`);
  else where.push("e.status <> 'spam'");
  if (type) where.push(`e.type = ${p(type)}`);
  if (from) where.push(`e.created_at >= ${p(from)}::date`);
  if (to) where.push(`e.created_at < (${p(to)}::date + interval '1 day')`);
  if (assignee === 'none') where.push('e.assignee_id IS NULL');
  else if (assignee) where.push(`e.assignee_id = ${p(Number(assignee))}`);
  if (search && search.trim()) {
    const s = search.trim();
    if (/^JL-\d{4}-\d{5}$/i.test(s)) where.push(`e.reference = ${p(s.toUpperCase())}`);
    else {
      const ph = p(`%${s.replace(/[%_\\]/g, (c) => '\\' + c)}%`);
      where.push(`(e.reference ILIKE ${ph} OR e.name ILIKE ${ph} OR e.email ILIKE ${ph})`);
    }
  }
  if (cursor) where.push(`e.id < ${p(Number(cursor))}`);
  const lim = p(limit + 1);
  const sql = `SELECT e.*, u.name AS assignee_name, u.email AS assignee_email, t.slug AS tour_slug,
      (SELECT value FROM translations tr WHERE tr.entity='tour' AND tr.entity_id=e.tour_id AND tr.lang='en' AND tr.field='title') AS tour_title
    FROM enquiries e LEFT JOIN users u ON u.id = e.assignee_id LEFT JOIN tours t ON t.id = e.tour_id
    WHERE ${where.join(' AND ')} ORDER BY e.id DESC LIMIT ${lim}`;
  const rows = await q(sql, params);
  const hasMore = rows.length > limit;
  return { rows: rows.slice(0, limit), nextCursor: hasMore ? rows[limit - 1].id : null };
}

export async function getEnquiry(reference) {
  const e = await q1(
    `SELECT e.*, u.name AS assignee_name, u.email AS assignee_email, t.slug AS tour_slug, x.slug AS experience_slug,
       cu.name AS customer_name, cu.email AS customer_email,
       d.start_date AS departure_start, d.end_date AS departure_end,
       (SELECT value FROM translations tr WHERE tr.entity='tour' AND tr.entity_id=e.tour_id AND tr.lang='en' AND tr.field='title') AS tour_title
     FROM enquiries e LEFT JOIN users u ON u.id = e.assignee_id LEFT JOIN tours t ON t.id = e.tour_id
     LEFT JOIN experiences x ON x.id = e.experience_id LEFT JOIN departures d ON d.id = e.departure_id
     LEFT JOIN customers cu ON cu.id = e.customer_id
     WHERE e.reference = $1`,
    [reference],
  );
  if (!e) return null;
  e.events = await q(
    `SELECT ev.*, u.email AS user_email, u.name AS user_name FROM enquiry_events ev LEFT JOIN users u ON u.id = ev.user_id
     WHERE ev.enquiry_id = $1 ORDER BY ev.created_at, ev.id`,
    [e.id],
  );
  e.jobs = await q('SELECT id, kind, status, attempts, run_at, last_error, done_at FROM outbox_jobs WHERE enquiry_id = $1 ORDER BY id', [e.id]);
  return e;
}

export async function updateEnquiry(reference, { status, lostReason, assigneeId, note }, userId) {
  return tx(async (c) => {
    const e = (await c.query('SELECT * FROM enquiries WHERE reference = $1 FOR UPDATE', [reference])).rows[0];
    if (!e) throw Object.assign(new Error('Not found'), { status: 404 });
    if (status && status !== e.status) {
      if (!STATUSES.includes(status)) throw Object.assign(new Error('Invalid status'), { status: 422 });
      if (status === 'lost' && !lostReason) throw Object.assign(new Error('A reason is required for Lost'), { status: 422 });
      await c.query('UPDATE enquiries SET status=$2, lost_reason=$3, updated_at=now(), last_contact_at=now() WHERE id=$1', [e.id, status, status === 'lost' ? lostReason : null]);
      await c.query(`INSERT INTO enquiry_events (enquiry_id, type, payload, user_id) VALUES ($1, 'status_changed', $2::jsonb, $3)`, [e.id, JSON.stringify({ from: e.status, to: status, reason: lostReason || undefined }), userId]);
    }
    if (assigneeId !== undefined) {
      const newA = assigneeId ? Number(assigneeId) : null;
      if (newA !== e.assignee_id) {
        await c.query('UPDATE enquiries SET assignee_id=$2, updated_at=now() WHERE id=$1', [e.id, newA]);
        await c.query(`INSERT INTO enquiry_events (enquiry_id, type, payload, user_id) VALUES ($1, 'assigned', $2::jsonb, $3)`, [e.id, JSON.stringify({ from: e.assignee_id, to: newA }), userId]);
      }
    }
    if (note && note.trim()) {
      await c.query(`INSERT INTO enquiry_events (enquiry_id, type, payload, user_id) VALUES ($1, 'note', $2::jsonb, $3)`, [e.id, JSON.stringify({ text: note.trim().slice(0, 4000) }), userId]);
      await c.query('UPDATE enquiries SET updated_at=now(), last_contact_at=now() WHERE id=$1', [e.id]);
    }
  });
}

const csvCell = (v) => {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // CSV/formula injection guard
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function exportCsv(filters = {}) {
  const { rows } = await listEnquiries({ ...filters, limit: 10000 });
  const cols = ['reference', 'created_at', 'status', 'type', 'name', 'email', 'phone', 'language', 'tour_slug', 'preferred_month', 'travellers', 'single_rooms', 'estimate_total_usd', 'message', 'assignee_email', 'utm_source', 'utm_medium', 'utm_campaign', 'lost_reason'];
  const lines = [cols.join(',')];
  for (const r of rows) {
    const rec = {
      ...r,
      estimate_total_usd: r.estimate_snapshot?.total_cents != null ? Math.round(r.estimate_snapshot.total_cents / 100) : '',
      utm_source: r.utm?.utm_source,
      utm_medium: r.utm?.utm_medium,
      utm_campaign: r.utm?.utm_campaign,
    };
    lines.push(cols.map((c) => csvCell(rec[c])).join(','));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------- privacy (§13)

export async function findByEmail(email) {
  return q('SELECT id, reference, created_at, status, type FROM enquiries WHERE lower(email) = lower($1) ORDER BY id DESC', [email]);
}

export async function exportPersonData(email) {
  const rows = await q('SELECT * FROM enquiries WHERE lower(email) = lower($1) ORDER BY id', [email]);
  for (const r of rows) r.events = await q('SELECT type, payload, created_at FROM enquiry_events WHERE enquiry_id = $1 ORDER BY id', [r.id]);
  return rows.map(({ ip_hash, idempotency_key, ...rest }) => rest);
}

export async function deletePersonData(email) {
  const rows = await q('DELETE FROM enquiries WHERE lower(email) = lower($1) RETURNING reference', [email]);
  return rows.map((r) => r.reference);
}

/** Retention job: anonymise after 24 months without contact, delete spam after 30 days. */
export async function applyRetention() {
  const anonymised = await q(
    `UPDATE enquiries SET name = 'anonymised', email = 'anonymised@invalid', phone = NULL, message = NULL, ip_hash = NULL,
       referrer = NULL, anonymised_at = now()
     WHERE anonymised_at IS NULL AND last_contact_at < now() - interval '24 months' RETURNING id`,
  );
  if (anonymised.length) await q("UPDATE enquiry_events SET payload = '{}'::jsonb WHERE enquiry_id = ANY($1::bigint[]) AND type = 'note'", [anonymised.map((r) => r.id)]);
  const spam = await q("DELETE FROM enquiries WHERE status = 'spam' AND updated_at < now() - interval '30 days' RETURNING id");
  return { anonymised: anonymised.length, spamDeleted: spam.length };
}
