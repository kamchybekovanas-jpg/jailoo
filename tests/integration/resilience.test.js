// AT-08 (Telegram outage never blocks enquiries; retries logged; owner alerted after the
// final retry) and AT-09 (missing Turnstile token rejected; Cloudflare outage → accept).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

// Local stand-ins for the Telegram API and Cloudflare Turnstile.
let turnstileMode = 'ok';
const stub = http.createServer((req, res) => {
  if (req.url.startsWith('/bot')) {
    res.writeHead(401, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: false, description: 'Unauthorized (token invalidated)' }));
  }
  if (req.url.startsWith('/turnstile')) {
    if (turnstileMode === 'down') {
      res.writeHead(503);
      return res.end();
    }
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const ok = new URLSearchParams(body).get('response') === 'good-token';
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ success: ok }));
    });
    return;
  }
  res.writeHead(404);
  res.end();
});
await new Promise((r) => stub.listen(0, '127.0.0.1', r));
const stubBase = `http://127.0.0.1:${stub.address().port}`;
process.env.TELEGRAM_BOT_TOKEN = '1111111111:invalidated-token-invalidated-token-x';
process.env.TELEGRAM_CHAT_ID = '-100123';
process.env.TELEGRAM_API_BASE = stubBase;
process.env.TURNSTILE_SITE_KEY = 'site-key';
process.env.TURNSTILE_SECRET_KEY = 'secret-key';
process.env.TURNSTILE_VERIFY_URL = `${stubBase}/turnstile`;
process.env.OWNER_ALERT_EMAIL = 'owner@jailoo.test';

const { resetDb, seedMinimal, startApp, closeAll } = await import('../helpers.js');
let srv;
let q;
let runOnce;
let MAX_ATTEMPTS;
let sentMail;

before(async () => {
  await resetDb();
  await seedMinimal();
  srv = await startApp();
  ({ q } = await import('../../src/lib/db/index.js'));
  ({ runOnce, MAX_ATTEMPTS } = await import('../../src/services/outbox.js'));
  ({ sentMail } = await import('../../src/lib/notify/mailer.js'));
});
after(async () => {
  await srv.close();
  await closeAll();
  stub.close();
});

const enquiry = (extra = {}) => ({ type: 'general', name: 'Test Person', email: 'person@example.com', message: 'Hello', lang: 'en', ...extra });
const post = (body) => fetch(`${srv.base}/api/v1/enquiries`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('AT-09: no Turnstile token → rejected, nothing stored or notified', async () => {
  const res = await post(enquiry());
  assert.equal(res.status, 422);
  assert.equal((await res.json()).reason, 'bot_check');
  const bad = await post(enquiry({ 'cf-turnstile-response': 'forged' }));
  assert.equal(bad.status, 422);
  assert.equal((await q('SELECT count(*)::int AS n FROM enquiries'))[0].n, 0);
});

test('Turnstile outage: accept and flag "unverified" rather than lose a lead', async () => {
  turnstileMode = 'down';
  const res = await post(enquiry({ 'cf-turnstile-response': 'anything' }));
  turnstileMode = 'ok';
  assert.equal(res.status, 201);
  const { reference } = await res.json();
  assert.equal((await q('SELECT turnstile_status FROM enquiries WHERE reference = $1', [reference]))[0].turnstile_status, 'unverified');
});

test('AT-08: invalid Telegram token — visitor still gets 201, retries are logged, owner alerted after final retry', async () => {
  const res = await post(enquiry({ 'cf-turnstile-response': 'good-token', email: 'at08@example.com' }));
  assert.equal(res.status, 201);
  const { reference } = await res.json();
  const [{ id }] = await q('SELECT id FROM enquiries WHERE reference = $1', [reference]);
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    await q("UPDATE outbox_jobs SET run_at = now() WHERE enquiry_id = $1 AND status = 'pending'", [id]); // fast-forward back-off
    await runOnce();
  }
  const tg = (await q("SELECT status, attempts, last_error FROM outbox_jobs WHERE enquiry_id = $1 AND kind = 'telegram'", [id]))[0];
  assert.equal(tg.status, 'dead');
  assert.equal(tg.attempts, MAX_ATTEMPTS);
  assert.match(tg.last_error, /Unauthorized/);
  const others = await q("SELECT kind, status FROM outbox_jobs WHERE enquiry_id = $1 AND kind IN ('staff_email','ack_email')", [id]);
  assert.ok(others.every((j) => j.status === 'done'), 'email still sent');
  const retries = await q("SELECT count(*)::int AS n FROM enquiry_events WHERE enquiry_id = $1 AND type = 'notify_retry'", [id]);
  assert.equal(retries[0].n, MAX_ATTEMPTS - 1);
  await runOnce(); // delivers the owner alert job
  const alert = sentMail.find((m) => m.to === 'owner@jailoo.test');
  assert.ok(alert, 'owner alert email sent');
  assert.match(alert.subject, new RegExp(reference));
});

test('back-off schedule is 1 min, 5 min, 30 min, 2 h, 6 h, 24 h', async () => {
  const { BACKOFF_MS } = await import('../../src/services/outbox.js');
  assert.deepEqual(BACKOFF_MS.map((ms) => ms / 60000), [1, 5, 30, 120, 360, 1440]);
});
