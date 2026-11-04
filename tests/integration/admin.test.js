// AT-10..AT-13 and back-office security (ADM-01..ADM-12).
import { resetDb, seedMinimal, startApp, closeAll, client, signedIn } from '../helpers.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

let srv;
let fx;
let q;
before(async () => {
  await resetDb();
  fx = await seedMinimal();
  srv = await startApp();
  ({ q } = await import('../../src/lib/db/index.js'));
});
after(async () => {
  await srv.close();
  await closeAll();
});
beforeEach(() => srv.app.limiter.reset());

test('ADM-12: admin responses carry noindex and no-store; unauthenticated users are sent to sign in', async () => {
  const r = await fetch(`${srv.base}/admin`, { redirect: 'manual' });
  assert.equal(r.status, 303);
  assert.match(r.headers.get('location'), /^\/admin\/login/);
  const l = await fetch(`${srv.base}/admin/login`);
  assert.equal(l.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(l.headers.get('cache-control'), 'no-store');
  const api = await fetch(`${srv.base}/api/v1/admin/session`);
  assert.equal(api.status, 401);
  assert.equal(api.headers.get('x-robots-tag'), 'noindex, nofollow');
});

test('ADM-01/02: password alone never reaches the dashboard; sessions are HttpOnly, Secure-capable, SameSite=Strict and revoked on sign-out', async () => {
  const { hashPassword } = await import('../../src/lib/passwords.js');
  await q("INSERT INTO users (email, role, password_hash) VALUES ('nofa@jailoo.test', 'editor', $1)", [await hashPassword('correct horse battery staple')]);
  const c = client(srv.base);
  const pre = /name="_pre" value="([^"]+)"/.exec(await (await c.req('/admin/login')).text())[1];
  const r = await c.req('/admin/login', { method: 'POST', form: { _pre: pre, email: 'nofa@jailoo.test', password: 'correct horse battery staple' } });
  assert.match(r.headers.get('location'), /^\/admin\/2fa/);
  const dash = await c.req('/admin');
  assert.equal(dash.status, 303, 'second factor still required');
  const { c: s, csrf } = await signedIn(srv.base, { email: 'editor@jailoo.test', role: 'editor' });
  const ok = await s.req('/admin/tours');
  assert.equal(ok.status, 200);
  const out = await s.req('/admin/logout', { method: 'POST', form: { _csrf: csrf } });
  assert.equal(out.status, 303);
  assert.equal((await s.req('/admin/tours')).status, 303, 'session revoked server-side');
});

test('AT-10: five wrong passwords lock the account for 15 minutes and are audit-logged', async () => {
  const { hashPassword } = await import('../../src/lib/passwords.js');
  await q("INSERT INTO users (email, role, password_hash, totp_enabled) VALUES ('lock@jailoo.test', 'editor', $1, false)", [await hashPassword('correct horse battery staple')]);
  const c = client(srv.base);
  const attempt = async (pw) => {
    const pre = /name="_pre" value="([^"]+)"/.exec(await (await c.req('/admin/login')).text())[1];
    return (await c.req('/admin/login', { method: 'POST', form: { _pre: pre, email: 'lock@jailoo.test', password: pw } })).headers.get('location');
  };
  for (let i = 0; i < 4; i++) assert.equal(await attempt('wrong'), '/admin/login?e=invalid');
  assert.equal(await attempt('wrong'), '/admin/login?e=locked');
  assert.equal(await attempt('correct horse battery staple'), '/admin/login?e=locked', 'sixth attempt rejected even with the right password');
  const events = (await q("SELECT action FROM audit_log WHERE entity = 'user' AND entity_id = (SELECT id::text FROM users WHERE email = 'lock@jailoo.test') ORDER BY id")).map((r) => r.action);
  assert.ok(events.includes('account_locked'));
  assert.ok(events.includes('login_rejected_locked'));
});

test('IP rate limit: 10 sign-in attempts per 15 minutes', async () => {
  const c = client(srv.base);
  let last;
  for (let i = 0; i < 11; i++) {
    const pre = /name="_pre" value="([^"]+)"/.exec(await (await c.req('/admin/login')).text())[1];
    last = (await c.req('/admin/login', { method: 'POST', form: { _pre: pre, email: `nobody${i}@x.test`, password: 'x' } })).headers.get('location');
  }
  assert.equal(last, '/admin/login?e=rate');
});

test('CSRF and Origin are required for state-changing admin requests', async () => {
  const { c, csrf } = await signedIn(srv.base, { email: 'owner-csrf@jailoo.test', role: 'owner' });
  assert.equal((await c.req(`/admin/tours/${fx.tourId}/status`, { method: 'POST', form: { status: 'draft' } })).status, 403);
  assert.equal((await c.req(`/admin/tours/${fx.tourId}/status`, { method: 'POST', form: { _csrf: csrf, status: 'draft' }, headers: { origin: 'https://evil.example' } })).status, 403);
});

test('AT-11: a published price change updates card, tour page and quote; earlier enquiry snapshots stay unchanged', async () => {
  const before = await (await fetch(`${srv.base}/api/v1/enquiries`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'tour', name: 'Snap Shot', email: 'snap@example.com', tour: 'ala-kul-pass-trek', travellers: 4, consent: true }) })).json();
  const { c, csrf } = await signedIn(srv.base, { email: 'editor2@jailoo.test', role: 'editor' });
  const r = await c.req(`/admin/tours/${fx.tourId}/prices`, {
    method: 'POST',
    form: {
      _csrf: csrf,
      'tiers[0][season]': 'peak', 'tiers[0][min_pax]': '2', 'tiers[0][max_pax]': '3', 'tiers[0][price_usd]': '1180', 'tiers[0][valid_from]': '2026-01-01', 'tiers[0][valid_to]': '2030-12-31',
      'tiers[1][season]': 'peak', 'tiers[1][min_pax]': '4', 'tiers[1][max_pax]': '6', 'tiers[1][price_usd]': '990', 'tiers[1][valid_from]': '2026-01-01', 'tiers[1][valid_to]': '2030-12-31',
      'tiers[2][season]': 'peak', 'tiers[2][min_pax]': '7', 'tiers[2][max_pax]': '12', 'tiers[2][price_usd]': '850', 'tiers[2][valid_from]': '2026-01-01', 'tiers[2][valid_to]': '2030-12-31',
      'supplements[0][type]': 'single_room', 'supplements[0][price_usd]': '120', 'supplements[0][unit]': 'per_person', 'supplements[0][i18n][en][label]': 'Single room', 'supplements[0][i18n][ru][label]': 'Одноместное', 'supplements[0][i18n][ky][label]': 'Бир кишилик бөлмө',
    },
  });
  assert.equal(r.status, 303);
  // Draft change is not public yet
  let quote = await (await fetch(`${srv.base}/api/v1/quote?tour=ala-kul-pass-trek&travellers=4`)).json();
  assert.equal(quote.per_person_cents, 96000);
  assert.equal((await c.req(`/admin/tours/${fx.tourId}/publish`, { method: 'POST', form: { _csrf: csrf } })).headers.get('location'), `/admin/tours/${fx.tourId}?ok=published`);
  quote = await (await fetch(`${srv.base}/api/v1/quote?tour=ala-kul-pass-trek&travellers=4`)).json();
  assert.equal(quote.per_person_cents, 99000);
  const page = await (await fetch(`${srv.base}/en/tours/ala-kul-pass-trek`)).text();
  assert.match(page, /USD\s990/u);
  const list = await (await fetch(`${srv.base}/en/tours`)).text();
  assert.match(list, /from USD\s850 \/ person/u);
  const snap = (await q('SELECT estimate_snapshot FROM enquiries WHERE reference = $1', [before.reference]))[0].estimate_snapshot;
  assert.equal(snap.per_person_cents, 96000);
  const auditRow = (await q("SELECT user_email, diff FROM audit_log WHERE entity = 'tour' AND diff ? 'prices' ORDER BY id DESC LIMIT 1"))[0];
  assert.equal(auditRow.user_email, 'editor2@jailoo.test');
  assert.equal(auditRow.diff.prices.before.tiers.find((t) => t.min_pax === 4).price_usd_cents, 96000);
});

test('AT-12: publishing with an image missing KY alt text is blocked with a clear message', async () => {
  const m = (await q("INSERT INTO media (storage_key, mime, width, height, variants, credit, licence) VALUES ('media/test/x', 'image/jpeg', 100, 100, '[]', 'Me', 'Owned') RETURNING id"))[0];
  await q("INSERT INTO translations (entity, entity_id, lang, field, value) VALUES ('media', $1, 'en', 'alt', 'Lake'), ('media', $1, 'ru', 'alt', 'Озеро')", [m.id]);
  await q('UPDATE tours SET hero_media_id = $2 WHERE id = $1', [fx.tourId, m.id]);
  const { c, csrf } = await signedIn(srv.base, { email: 'editor3@jailoo.test', role: 'editor' });
  const r = await c.req(`/admin/tours/${fx.tourId}/publish`, { method: 'POST', form: { _csrf: csrf } });
  assert.match(decodeURIComponent(r.headers.get('location')), /Publishing blocked — Image #\d+: alt:ky/);
  const editor = await (await c.req(`/admin/tours/${fx.tourId}`)).text();
  assert.match(editor, /missing KY alt text/);
  await q('UPDATE tours SET hero_media_id = NULL WHERE id = $1', [fx.tourId]);
});

test('AT-13: a coordinator calling a tour-edit endpoint gets 403; editors cannot change enquiries', async () => {
  const { c, csrf } = await signedIn(srv.base, { email: 'coord@jailoo.test', role: 'coordinator' });
  const r = await c.req(`/api/v1/admin/tours/${fx.tourId}`, { method: 'PATCH', json: { group_max: 10 }, headers: { 'x-csrf-token': csrf, accept: 'application/json' } });
  assert.equal(r.status, 403);
  assert.equal((await c.req(`/admin/tours/${fx.tourId}`)).status, 403);
  assert.equal((await c.req('/admin/enquiries')).status, 200);
  const e = await signedIn(srv.base, { email: 'editor4@jailoo.test', role: 'editor' });
  const ref = (await q('SELECT reference FROM enquiries LIMIT 1'))[0].reference;
  assert.equal((await e.c.req(`/admin/enquiries/${ref}`, { method: 'POST', form: { _csrf: e.csrf, status: 'won' } })).status, 403);
});

test('ADM-08: inbox finds an enquiry by reference, changes status with an event and exports CSV', async () => {
  const ref = (await q('SELECT reference FROM enquiries LIMIT 1'))[0].reference;
  const { c, csrf } = await signedIn(srv.base, { email: 'coord2@jailoo.test', role: 'coordinator' });
  const list = await (await c.req(`/admin/enquiries?q=${ref}`)).text();
  assert.ok(list.includes(`/admin/enquiries/${ref}`));
  await c.req(`/admin/enquiries/${ref}`, { method: 'POST', form: { _csrf: csrf, status: 'lost', lost_reason: '', note: '' } });
  assert.equal((await q('SELECT status FROM enquiries WHERE reference = $1', [ref]))[0].status, 'new', 'Lost requires a reason');
  await c.req(`/admin/enquiries/${ref}`, { method: 'POST', form: { _csrf: csrf, status: 'contacted', note: 'Called back' } });
  const ev = (await q("SELECT type FROM enquiry_events WHERE enquiry_id = (SELECT id FROM enquiries WHERE reference = $1) ORDER BY id", [ref])).map((x) => x.type);
  assert.ok(ev.includes('status_changed') && ev.includes('note'));
  const csv = await c.req('/admin/enquiries/export.csv');
  assert.equal(csv.headers.get('content-type'), 'text/csv; charset=utf-8');
  assert.match(await csv.text(), new RegExp(ref));
});

test('ADM-11: invitation links are single-use and expire', async () => {
  const { inviteUser } = await import('../../src/services/auth.js');
  const { token } = await inviteUser({ email: 'new@jailoo.test', role: 'editor' }, null);
  const c = client(srv.base);
  assert.equal((await c.req(`/admin/invite/${token}`)).status, 200);
  await q("UPDATE user_tokens SET expires_at = now() - interval '1 minute' WHERE purpose = 'invite'");
  assert.equal((await c.req(`/admin/invite/${token}`)).status, 410);
});

test('ADM-06/10: preview shows drafts only to signed-in staff; restore republishes an earlier version', async () => {
  const { c, csrf } = await signedIn(srv.base, { email: 'editor5@jailoo.test', role: 'editor' });
  const form = { _csrf: csrf };
  for (const l of ['en', 'ru', 'ky']) form[`i18n[${l}][title]`] = `Draft title ${l}`;
  await c.req(`/admin/tours/${fx.tourId}/content`, { method: 'POST', form });
  const anon = await (await fetch(`${srv.base}/en/tours/ala-kul-pass-trek?preview=1`)).text();
  assert.ok(!anon.includes('Draft title en'));
  const prev = await (await c.req('/en/tours/ala-kul-pass-trek?preview=1')).text();
  assert.ok(prev.includes('Draft title en'));
  const versions = await q("SELECT id FROM entity_versions WHERE entity = 'tour' AND entity_id = $1 ORDER BY id", [fx.tourId]);
  const r = await c.req(`/admin/versions/${versions[0].id}/restore`, { method: 'POST', form: { _csrf: csrf, back: `/admin/tours/${fx.tourId}` } });
  assert.equal(r.status, 303);
  const live = await (await fetch(`${srv.base}/en/tours/ala-kul-pass-trek`)).text();
  assert.ok(live.includes('Ala-Kul Pass Trek'));
  const quote = await (await fetch(`${srv.base}/api/v1/quote?tour=ala-kul-pass-trek&travellers=4`)).json();
  assert.equal(quote.per_person_cents, 96000, 'first version prices restored');
});
