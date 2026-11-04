// AT-06, AT-07, AT-09 and the no-JavaScript form path.
import { resetDb, seedMinimal, startApp, closeAll } from '../helpers.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

let srv;
let fx;
let q;
let runOnce;
let sentMail;
let sentTelegram;
before(async () => {
  await resetDb();
  fx = await seedMinimal();
  srv = await startApp();
  ({ q } = await import('../../src/lib/db/index.js'));
  ({ runOnce } = await import('../../src/services/outbox.js'));
  ({ sentMail } = await import('../../src/lib/notify/mailer.js'));
  ({ sentTelegram } = await import('../../src/lib/notify/telegram.js'));
});
after(async () => {
  await srv.close();
  await closeAll();
});
beforeEach(() => srv.app.limiter.reset());

const valid = () => ({ type: 'tour', name: 'Anna Keller', email: 'Anna@Example.com', phone: '+49 151 2345 6789', tour: 'ala-kul-pass-trek', departure: fx.departureId, travellers: 4, single_rooms: 1, message: "We'd like an extra day in Karakol.", consent: true, lang: 'ru', utm_source: 'google', utm_medium: 'organic' });
const post = (body, headers = {}) =>
  fetch(`${srv.base}/api/v1/enquiries`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('AT-06: valid enquiry → 201 with reference, stored before notifications, alerts and acknowledgement sent', async () => {
  const t0 = Date.now();
  const res = await post(valid(), { 'idempotency-key': 'k-at06-0001' });
  assert.ok(Date.now() - t0 < 1000, 'responds within 1 s');
  assert.equal(res.status, 201);
  const { reference, thank_you_url } = await res.json();
  assert.match(reference, /^JL-\d{4}-\d{5}$/);
  assert.match(thank_you_url, /^\/ru\/plan-your-trip\/thank-you\?ref=/);
  const [row] = await q('SELECT * FROM enquiries WHERE reference = $1', [reference]);
  assert.equal(row.email, 'anna@example.com');
  assert.equal(row.estimate_snapshot.total_cents, 396000);
  assert.deepEqual(row.utm, { utm_source: 'google', utm_medium: 'organic' });
  assert.equal(row.policy_version, '1.0');
  assert.ok(row.consent_at);
  const jobs = await q('SELECT kind, status FROM outbox_jobs WHERE enquiry_id = $1 ORDER BY kind', [row.id]);
  assert.deepEqual(jobs.map((j) => j.status), ['pending', 'pending', 'pending']);
  await runOnce();
  const events = (await q('SELECT type FROM enquiry_events WHERE enquiry_id = $1', [row.id])).map((e) => e.type).sort();
  assert.deepEqual(events, ['ack_sent', 'created', 'email_sent', 'telegram_sent']);
  const ack = sentMail.find((m) => m.to === 'anna@example.com');
  assert.match(ack.subject, new RegExp(reference));
  assert.match(ack.subject, /[а-яё]/i); // visitor's language (RU)
  assert.match(ack.text, /3\s960\sUSD/u);
  const alert = sentTelegram.find((m) => m.text.includes(reference));
  assert.match(alert.text, /Travellers: 4 \(1 single room\)/);
  assert.match(alert.text, /Estimate: USD\s3,960 — non-binding/u);
});

test('AT-07: double submit / resend with the same Idempotency-Key creates one record', async () => {
  const [a, b] = await Promise.all([post(valid(), { 'idempotency-key': 'k-at07-dup1' }), post(valid(), { 'idempotency-key': 'k-at07-dup1' })]);
  const ra = await a.json();
  const rb = await b.json();
  assert.equal(ra.reference, rb.reference);
  const c = await (await post(valid(), { 'idempotency-key': 'k-at07-dup1' })).json();
  assert.equal(c.reference, ra.reference);
  const [{ n }] = await q("SELECT count(*)::int AS n FROM enquiries WHERE idempotency_key = 'k-at07-dup1'");
  assert.equal(n, 1);
});

test('AT-09: honeypot is rejected and never notified', async () => {
  const before = (await q('SELECT count(*)::int AS n FROM enquiries'))[0].n;
  const res = await post({ ...valid(), website: 'http://spam.example' });
  assert.equal(res.status, 422);
  assert.equal((await res.json()).reason, 'spam');
  assert.equal((await q('SELECT count(*)::int AS n FROM enquiries'))[0].n, before);
});

test('validation errors are returned per field in the visitor language', async () => {
  const res = await post({ type: 'tour', name: '', email: 'bad', travellers: 25, consent: false, lang: 'ru' });
  assert.equal(res.status, 422);
  const body = await res.json();
  assert.equal(res.headers.get('content-type').split(';')[0], 'application/problem+json');
  const fields = body.errors.map((e) => e.field);
  assert.deepEqual(fields, ['name', 'email', 'travellers', 'consent']); // form order
  assert.match(body.errors[0].message, /[а-я]/);
});

test('rate limit: 5 enquiries per 10 minutes per IP', async () => {
  const statuses = [];
  for (let i = 0; i < 6; i++) statuses.push((await post({ ...valid(), message: `n${i}` }, { 'idempotency-key': `k-rl-${i}-xxxx` })).status);
  assert.deepEqual(statuses, [201, 201, 201, 201, 201, 429]);
});

test('no-JavaScript form: POST → 303 to thank-you; invalid → 422 page with errors and values kept', async () => {
  const form = new URLSearchParams({ type: 'general', name: 'Nurlan', email: 'nurlan@example.kg', message: 'Hi', consent: 'true', idempotency_key: 'nojs-key-0001', lang: 'ky' });
  const ok = await fetch(`${srv.base}/ky/plan-your-trip`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form, redirect: 'manual' });
  assert.equal(ok.status, 303);
  assert.match(ok.headers.get('location'), /^\/ky\/plan-your-trip\/thank-you\?ref=JL-/);
  const thanks = await (await fetch(srv.base + ok.headers.get('location'))).text();
  assert.match(thanks, /data-reference>JL-/);
  const bad = new URLSearchParams({ type: 'tour', name: 'Nurlan', email: 'nope', consent: '', travellers: '2', idempotency_key: 'nojs-key-0002' });
  const r = await fetch(`${srv.base}/en/plan-your-trip`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: bad, redirect: 'manual' });
  assert.equal(r.status, 422);
  const page = await r.text();
  assert.match(page, /data-error-summary/);
  assert.match(page, /value="Nurlan"/);
  assert.match(page, /aria-invalid="true"/);
});

test('partner application is stored with type partner', async () => {
  const res = await post({ type: 'partner', name: 'Guesthouse Ak-Suu', email: 'host@example.kg', message: 'Guesthouse in Ak-Suu, 6 rooms', consent: true, lang: 'en' });
  assert.equal(res.status, 201);
  const { reference } = await res.json();
  assert.equal((await q('SELECT type FROM enquiries WHERE reference = $1', [reference]))[0].type, 'partner');
});
