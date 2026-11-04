// Back-office screens and workflows end to end (owner, editor), privacy tools,
// media pipeline and housekeeping.
import { resetDb, seedMinimal, startApp, closeAll, signedIn, client } from '../helpers.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

let srv;
let fx;
let q;
let owner;
before(async () => {
  await resetDb();
  fx = await seedMinimal();
  srv = await startApp();
  ({ q } = await import('../../src/lib/db/index.js'));
  owner = await signedIn(srv.base, { email: 'owner@jailoo.test', role: 'owner' });
});
after(async () => {
  await srv.close();
  await closeAll();
});
beforeEach(() => srv.app.limiter.reset());

const post = (path, form = {}) => owner.c.req(path, { method: 'POST', form: { _csrf: owner.csrf, ...form } });
const loc = (r) => decodeURIComponent(r.headers.get('location') || '');

test('every back-office screen renders for the owner', async () => {
  for (const p of ['/admin', '/admin/enquiries', '/admin/tours', '/admin/tours/new', `/admin/tours/${fx.tourId}`, '/admin/experiences', '/admin/experiences/new', '/admin/pages', '/admin/pages/home', '/admin/pages/privacy', '/admin/faq', '/admin/faq/new', '/admin/testimonials', '/admin/testimonials/new', '/admin/media', '/admin/translations', '/admin/settings', '/admin/users', '/admin/audit', '/admin/audit?entity=tour&id=1', '/admin/privacy', '/admin/privacy?email=x@y.z', '/admin/account']) {
    const r = await owner.c.req(p);
    assert.equal(r.status, 200, p);
    const body = await r.text();
    assert.match(body, /<meta name="robots" content="noindex, nofollow">/, p);
  }
  assert.equal((await owner.c.req('/admin/tours/999999')).status, 404);
  assert.equal((await owner.c.req('/admin/pages/nope')).status, 404);
});

test('create a tour, edit every section, add departures and publish it', async () => {
  let r = await post('/admin/tours/new', { slug: 'test-trek', title: 'Test Trek', region_id: String(fx.regionId), duration_days: '2' });
  const id = Number(/\/admin\/tours\/(\d+)/.exec(loc(r))[1]);
  r = await post(`/admin/tours/new`, { slug: 'test-trek', title: 'Dup' });
  assert.match(loc(r), /already used/);
  r = await post(`/admin/tours/${id}/basics`, { code: 'JL-T99', slug: 'test-trek', region_id: String(fx.regionId), duration_days: '2', difficulty: 'easy', max_altitude_m: '2000', group_max: '8', sort_order: '5', 'season_months[]': '7', 'peak_months[]': '7', 'activities[]': 'trekking', route_places: 'karakol', featured: 'true' });
  assert.match(loc(r), /ok=saved/);
  const content = {};
  for (const l of ['en', 'ru', 'ky']) for (const f of ['title', 'start_point', 'summary', 'overview', 'highlights', 'included', 'excluded', 'what_to_bring', 'fitness_note', 'seo_title', 'seo_description']) content[`i18n[${l}][${f}]`] = `${f} ${l}`;
  assert.match(loc(await post(`/admin/tours/${id}/content`, content)), /ok=saved/);
  const days = {};
  for (const d of [1, 2, 3]) {
    days[`days[${d}][day_no]`] = String(d);
    days[`days[${d}][overnight]`] = 'yurt';
    days[`days[${d}][meals][]`] = 'B';
    for (const l of ['en', 'ru', 'ky']) Object.assign(days, { [`days[${d}][i18n][${l}][title]`]: `D${d}`, [`days[${d}][i18n][${l}][description]`]: 'x' });
  }
  days['days[3][_remove]'] = '1';
  await post(`/admin/tours/${id}/days`, days);
  assert.equal((await q('SELECT count(*)::int AS n FROM itinerary_days WHERE tour_id = $1', [id]))[0].n, 2);
  await post(`/admin/tours/${id}/prices`, { 'tiers[0][season]': 'peak', 'tiers[0][min_pax]': '1', 'tiers[0][max_pax]': '8', 'tiers[0][price_usd]': '500' });
  r = await post(`/admin/tours/${id}/departures`, { start_date: '2031-07-01', seats_total: '8', seats_held: '0', status: 'open' });
  const dep = (await q('SELECT * FROM departures WHERE tour_id = $1', [id]))[0];
  assert.equal(dep.end_date, '2031-07-02', 'end date derived from duration');
  await post(`/admin/tours/${id}/departures/${dep.id}`, { start_date: '2031-07-01', end_date: '2031-07-02', seats_total: '8', seats_held: '8', status: 'full', price_override_usd: '450' });
  assert.equal((await q('SELECT price_override_usd_cents FROM departures WHERE id = $1', [dep.id]))[0].price_override_usd_cents, 45000);
  r = await post(`/admin/tours/${id}/departures`, { start_date: '' });
  assert.match(loc(r), /Start date is required/);
  r = await post(`/admin/tours/${id}/publish`);
  assert.match(loc(r), /ok=published/);
  assert.equal((await fetch(`${srv.base}/ru/tours/test-trek`)).status, 200);
  await post(`/admin/tours/${id}/departures/${dep.id}`, { _delete: '1' });
  assert.equal((await q('SELECT count(*)::int AS n FROM departures WHERE tour_id = $1', [id]))[0].n, 0);
  await post(`/admin/tours/${id}/status`, { status: 'draft' });
  assert.equal((await fetch(`${srv.base}/en/tours/test-trek`)).status, 404);
  await post(`/admin/tours/${id}/status`, { status: 'archived' });
  const api = await owner.c.req(`/api/v1/admin/tours/${id}`, { headers: { accept: 'application/json' } });
  assert.equal((await api.json()).status, 'archived');
});

test('experiences: create, publish, unpublish', async () => {
  const form = { slug: 'tea-ceremony', region_id: String(fx.regionId), duration_minutes: '90', from_price_usd: '30', icon: 'utensils', sort_order: '1', 'addable_to_tours[]': String(fx.tourId) };
  for (const l of ['en', 'ru', 'ky']) Object.assign(form, { [`i18n[${l}][title]`]: `Tea ${l}`, [`i18n[${l}][description]`]: `Tea description ${l}` });
  const r = await post('/admin/experiences/new', form);
  const id = /\/admin\/experiences\/(\d+)/.exec(loc(r))[1];
  assert.match(loc(await post(`/admin/experiences/${id}/publish`)), /ok=published/);
  const page = await (await fetch(`${srv.base}/en/experiences`)).text();
  assert.match(page, /Tea en/);
  assert.match(page, /1 hour|1\.5 hours|hours/);
  await post(`/admin/experiences/${id}/status`, { status: 'draft' });
  assert.doesNotMatch(await (await fetch(`${srv.base}/en/experiences`)).text(), /Tea en/);
  const plan = await (await fetch(`${srv.base}/en/plan-your-trip?interest=tea-ceremony`)).text();
  assert.match(plan, /value="experience" id=|value="experience"[^>]*checked/);
});

test('pages: save a draft, publish, version restore', async () => {
  const form = { version: '1.1', effective_date: '2026-12-01' };
  for (const l of ['en', 'ru', 'ky']) Object.assign(form, { [`i18n[${l}][title]`]: `Privacy ${l}`, [`i18n[${l}][body]`]: `## Updated ${l}\n\nNew text.`, [`i18n[${l}][seo_title]`]: 'P', [`i18n[${l}][seo_description]`]: 'P' });
  await post('/admin/pages/privacy', form);
  assert.doesNotMatch(await (await fetch(`${srv.base}/en/privacy`)).text(), /Updated en/);
  await post('/admin/pages/privacy/publish');
  const live = await (await fetch(`${srv.base}/en/privacy`)).text();
  assert.match(live, /Updated en/);
  assert.match(live, /Version 1\.1/);
  const v = await q("SELECT id FROM entity_versions WHERE entity = 'page' AND entity_id = (SELECT id FROM pages WHERE key = 'privacy') ORDER BY id LIMIT 1");
  await post(`/admin/versions/${v[0].id}/restore`, { back: '/admin/pages/privacy' });
  assert.doesNotMatch(await (await fetch(`${srv.base}/en/privacy`)).text(), /Updated en/);
});

test('FAQ and testimonials: CRUD; sample reviews can never be published', async () => {
  const faq = { group_key: 'safety', sort_order: '1', status: 'published' };
  for (const l of ['en', 'ru', 'ky']) Object.assign(faq, { [`i18n[${l}][question]`]: `Is it safe ${l}?`, [`i18n[${l}][answer]`]: `Yes ${l}.` });
  const r = await post('/admin/faq/new', faq);
  const fid = /\/admin\/faq\/(\d+)/.exec(loc(r))[1];
  assert.match(await (await fetch(`${srv.base}/ky/faq`)).text(), /Is it safe ky\?/);
  await post(`/admin/faq/${fid}/delete`);
  assert.doesNotMatch(await (await fetch(`${srv.base}/ky/faq`)).text(), /Is it safe ky\?/);
  const sample = await post('/admin/testimonials/new', { author_name: 'X', source: 'sample', status: 'published', 'i18n[en][quote]': 'q' });
  assert.match(loc(sample), /cannot be published/);
  const real = { author_name: 'Maria', author_country: 'Spain', rating: '5', review_date: '2026-09-01', source: 'email', status: 'published' };
  for (const l of ['en', 'ru', 'ky']) real[`i18n[${l}][quote]`] = `Wonderful ${l}`;
  await post('/admin/testimonials/new', real);
  const home = await (await fetch(`${srv.base}/en/`)).text();
  assert.match(home, /Wonderful en/);
  assert.match(home, /5 out of 5/);
});

test('media: upload re-encodes into variants, edits rights metadata, deletes unused images', async (t) => {
  const { imagesAvailable } = await import('../../src/lib/images.js');
  if (!imagesAvailable()) return t.skip('sharp not installed');
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  let sharp;
  try {
    sharp = require('sharp');
  } catch {
    sharp = require(`${process.env.HOME}/.npm-global/lib/node_modules/sharp`);
  }
  const jpg = await sharp({ create: { width: 1000, height: 600, channels: 3, background: '#1F6F78' } }).jpeg().withMetadata({ exif: { IFD0: { Artist: 'GPS test' } } }).toBuffer();
  const fd = new FormData();
  fd.append('_csrf', owner.csrf);
  fd.append('credit', 'Test Photographer');
  fd.append('licence', 'Owned');
  for (const l of ['en', 'ru', 'ky']) fd.append(`i18n[${l}][alt]`, `Lake ${l}`);
  fd.append('file', new Blob([jpg], { type: 'image/jpeg' }), 'lake.jpg');
  const cookie = [...owner.c.jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const r = await fetch(`${srv.base}/admin/media`, { method: 'POST', body: fd, headers: { cookie, origin: srv.base }, redirect: 'manual' });
  assert.match(loc(r), /ok=uploaded/);
  const m = (await q("SELECT * FROM media WHERE original_name = 'lake.jpg'"))[0];
  assert.deepEqual([...new Set(m.variants.map((v) => v.format))].sort(), ['avif', 'jpg', 'webp']);
  const variant = m.variants.find((v) => v.format === 'jpg');
  const img = await fetch(`${srv.base}/${variant.key}`);
  assert.equal(img.status, 200);
  const meta = await sharp(Buffer.from(await img.arrayBuffer())).metadata();
  assert.equal(meta.exif, undefined, 'EXIF stripped');
  const bad = new FormData();
  bad.append('_csrf', owner.csrf);
  bad.append('file', new Blob([Buffer.from('not an image')], { type: 'image/jpeg' }), 'x.jpg');
  const r2 = await fetch(`${srv.base}/admin/media`, { method: 'POST', body: bad, headers: { cookie, origin: srv.base }, redirect: 'manual' });
  assert.match(loc(r2), /Unsupported image type/);
  await post(`/admin/media/${m.id}`, { credit: 'New credit', licence: 'CC BY 4.0', licence_expiry: '2030-01-01', 'i18n[en][alt]': 'A', 'i18n[ru][alt]': 'Б', 'i18n[ky][alt]': 'В' });
  assert.equal((await q('SELECT credit FROM media WHERE id = $1', [m.id]))[0].credit, 'New credit');
  await post(`/admin/media/${m.id}`, { _delete: '1' });
  assert.equal((await q('SELECT count(*)::int AS n FROM media WHERE id = $1', [m.id]))[0].n, 0);
});

test('translations gap report and glossary editing', async () => {
  const before = await (await owner.c.req('/api/v1/admin/translations', { headers: { accept: 'application/json' } })).json();
  await q("DELETE FROM translations WHERE entity = 'tour' AND lang = 'ky' AND field = 'summary'");
  const after = await (await owner.c.req('/api/v1/admin/translations', { headers: { accept: 'application/json' } })).json();
  assert.equal(after.gaps.length, before.gaps.length + 1);
  // Missing KY falls back to EN on the public site (I18N-03) once published
  await post(`/admin/tours/${fx.tourId}/publish`);
  assert.match(await (await fetch(`${srv.base}/ky/tours/ala-kul-pass-trek`)).text(), /A seven-day trek\./);
  await post('/admin/glossary', { 'g[new][key]': 'issyk-kul', 'g[new][en]': 'Issyk-Kul', 'g[new][ru]': 'Иссык-Куль', 'g[new][ky]': 'Ысык-Көл' });
  const page = await (await owner.c.req('/admin/translations')).text();
  assert.match(page, /value="Ысык-Көл"/);
});

test('settings: save, audit and KGS display; test alert', async () => {
  await post('/admin/settings', { company_name: 'Jailoo', whatsapp: '+996 555 000 111', telegram_username: '@jailoo', kgs_rate: '90', kgs_rate_date: '2026-11-04', reply_time_hours: '12', telegram_alert_mode: 'minimal' });
  const s = await (await owner.c.req('/api/v1/admin/settings', { headers: { accept: 'application/json' } })).json();
  assert.equal(s.whatsapp, '996555000111');
  assert.equal(s.telegram_username, 'jailoo');
  assert.equal(s.show_kgs, false);
  assert.equal(s.telegram_alert_mode, 'minimal');
  await post('/admin/settings', { kgs_rate: '87.45', show_kgs: 'true', telegram_alert_mode: 'full' });
  assert.match(await (await fetch(`${srv.base}/en/tours/ala-kul-pass-trek`)).text(), /≈ 103,200 KGS/);
  assert.match(loc(await post('/admin/settings/test-notify')), /ok=saved/);
  const audit = await (await owner.c.req('/admin/audit?entity=settings')).text();
  assert.match(audit, /telegram_alert_mode/);
});

test('users: invite, accept, change role, disable, reset 2FA, delete; last owner protected', async () => {
  let r = await post('/admin/users', { email: 'guide@jailoo.test', name: 'Guide', role: 'coordinator' });
  const link = /link=(.+)$/.exec(loc(r))[1];
  const token = link.split('/').pop();
  const c = client(srv.base);
  const page = await (await c.req(`/admin/invite/${token}`)).text();
  const pre = /name="_pre" value="([^"]+)"/.exec(page)[1];
  r = await c.req(`/admin/invite/${token}`, { method: 'POST', form: { _pre: pre, password: 'short', password2: 'short' } });
  assert.equal(r.status, 422);
  r = await c.req(`/admin/invite/${token}`, { method: 'POST', form: { _pre: pre, password: 'mountain river wind stone', password2: 'mountain river wind stone' } });
  assert.equal(loc(r), '/admin/login?ok=password');
  const u = (await q("SELECT id FROM users WHERE email = 'guide@jailoo.test'"))[0];
  await post(`/admin/users/${u.id}`, { action: 'role', role: 'editor' });
  await post(`/admin/users/${u.id}`, { action: 'disable' });
  await post(`/admin/users/${u.id}`, { action: 'enable' });
  await post(`/admin/users/${u.id}`, { action: 'reset2fa' });
  r = await post(`/admin/users/${u.id}`, { action: 'reset_link' });
  assert.match(loc(r), /reset_sent/);
  const row = (await q('SELECT role, disabled, totp_enabled FROM users WHERE id = $1', [u.id]))[0];
  assert.deepEqual(row, { role: 'editor', disabled: false, totp_enabled: false });
  await post(`/admin/users/${u.id}`, { action: 'delete' });
  assert.equal((await q('SELECT count(*)::int AS n FROM users WHERE id = $1', [u.id]))[0].n, 0);
  const me = (await q("SELECT id FROM users WHERE email = 'owner@jailoo.test'"))[0];
  r = await post(`/admin/users/${me.id}`, { action: 'role', role: 'editor' });
  assert.match(loc(r), /At least one active owner/);
  r = await post('/admin/users', { email: 'bad', role: 'owner' });
  assert.match(loc(r), /Invalid email/);
});

test('forgot password sends a single-use reset link that sets a new password', async () => {
  const { sentMail } = await import('../../src/lib/notify/mailer.js');
  const { runOnce } = await import('../../src/services/outbox.js');
  const { hashPassword } = await import('../../src/lib/passwords.js');
  await q("INSERT INTO users (email, role, password_hash) VALUES ('forgot@jailoo.test', 'editor', $1)", [await hashPassword('old password value 1')]);
  const c = client(srv.base);
  const pre = /name="_pre" value="([^"]+)"/.exec(await (await c.req('/admin/forgot')).text())[1];
  await c.req('/admin/forgot', { method: 'POST', form: { _pre: pre, email: 'forgot@jailoo.test' } });
  await runOnce();
  const mail = sentMail.find((m) => m.to === 'forgot@jailoo.test');
  const token = /\/admin\/reset\/([\w-]+)/.exec(mail.text)[1];
  const p2 = /name="_pre" value="([^"]+)"/.exec(await (await c.req(`/admin/reset/${token}`)).text())[1];
  const r = await c.req(`/admin/reset/${token}`, { method: 'POST', form: { _pre: p2, password: 'brand new pass phrase', password2: 'brand new pass phrase' } });
  assert.equal(loc(r), '/admin/login?ok=password');
  assert.equal((await c.req(`/admin/reset/${token}`)).status, 410, 'single use');
});

test('account password change and privacy export/delete', async () => {
  let r = await post('/admin/account/password', { current: 'wrong', password: 'another long passphrase' });
  assert.match(loc(r), /incorrect/);
  r = await post('/admin/account/password', { current: 'correct horse battery staple', password: 'another long passphrase' });
  assert.match(loc(r), /ok=password/);
  await fetch(`${srv.base}/api/v1/enquiries`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'general', name: 'Privacy Person', email: 'gdpr@example.com', consent: true }) });
  const exp = await post('/admin/privacy/export', { email: 'gdpr@example.com' });
  const data = JSON.parse(await exp.text());
  assert.equal(data.length, 1);
  assert.equal(data[0].ip_hash, undefined);
  await post('/admin/privacy/delete', { email: 'gdpr@example.com' });
  assert.equal((await q("SELECT count(*)::int AS n FROM enquiries WHERE email = 'gdpr@example.com'"))[0].n, 0);
});

test('admin JSON API: session, lists, enquiry patch, CSV export', async () => {
  const H = { accept: 'application/json', 'x-csrf-token': owner.csrf };
  for (const p of ['/api/v1/admin/session', '/api/v1/admin/tours', '/api/v1/admin/experiences', '/api/v1/admin/pages', '/api/v1/admin/media', '/api/v1/admin/users', '/api/v1/admin/enquiries']) {
    assert.equal((await owner.c.req(p, { headers: H })).status, 200, p);
  }
  await fetch(`${srv.base}/api/v1/enquiries`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'general', name: 'Api Person', email: 'api@example.com', consent: true }) });
  const ref = (await q("SELECT reference FROM enquiries WHERE email = 'api@example.com'"))[0].reference;
  let r = await owner.c.req(`/api/v1/admin/enquiries/${ref}`, { method: 'PATCH', json: { status: 'won', note: 'Booked' }, headers: H });
  assert.equal((await r.json()).status, 'won');
  r = await owner.c.req(`/api/v1/admin/enquiries/${ref}`, { method: 'PATCH', json: { status: 'lost' }, headers: H });
  assert.equal(r.status, 422);
  assert.equal((await owner.c.req('/api/v1/admin/enquiries/JL-1999-00000', { headers: H })).status, 404);
  r = await owner.c.req('/api/v1/admin/enquiries/export.csv', { headers: H });
  const bytes = Buffer.from(await r.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'UTF-8 BOM for Excel');
  assert.match(bytes.toString('utf8'), /reference,created_at/);
  r = await owner.c.req(`/api/v1/admin/tours/${fx.tourId}`, { method: 'PATCH', json: { group_max: 11 }, headers: H });
  assert.equal((await r.json()).group_max, 11);
  r = await owner.c.req('/api/v1/admin/settings', { method: 'PATCH', json: { reply_time_hours: 8 }, headers: H });
  assert.equal((await r.json()).reply_time_hours, 8);
  r = await owner.c.req(`/api/v1/admin/tours/${fx.tourId}/publish`, { method: 'POST', headers: H });
  assert.equal(r.status, 200);
});

test('JSON sign-in API requires the second factor', async () => {
  const { hashPassword } = await import('../../src/lib/passwords.js');
  const { generateSecret, totp } = await import('../../src/lib/totp.js');
  const secret = generateSecret();
  await q("INSERT INTO users (email, role, password_hash, totp_secret, totp_enabled) VALUES ('api2@jailoo.test', 'editor', $1, $2, true)", [await hashPassword('api user passphrase'), secret]);
  const c = client(srv.base);
  let r = await c.req('/api/v1/admin/auth/login', { method: 'POST', json: { email: 'api2@jailoo.test', password: 'nope' } });
  assert.equal(r.status, 401);
  r = await c.req('/api/v1/admin/auth/login', { method: 'POST', json: { email: 'api2@jailoo.test', password: 'api user passphrase' } });
  const { csrf_token } = await r.json();
  assert.equal((await c.req('/api/v1/admin/tours', { headers: { accept: 'application/json' } })).status, 401);
  r = await c.req('/api/v1/admin/auth/verify-2fa', { method: 'POST', json: { code: totp(secret) }, headers: { 'x-csrf-token': csrf_token } });
  const after2 = await r.json();
  assert.equal(after2.ok, true);
  assert.equal((await c.req('/api/v1/admin/tours', { headers: { accept: 'application/json' } })).status, 200);
  await c.req('/api/v1/admin/auth/logout', { method: 'POST', headers: { 'x-csrf-token': after2.csrf_token } });
  assert.equal((await c.req('/api/v1/admin/tours', { headers: { accept: 'application/json' } })).status, 401);
});

test('retention: spam deleted after 30 days, enquiries anonymised after 24 months; outbox health alert', async () => {
  const { applyRetention } = await import('../../src/services/enquiries.js');
  const { outboxHealth } = await import('../../src/services/outbox.js');
  await q("INSERT INTO reference_counters (year, last) VALUES (1999, 0) ON CONFLICT DO NOTHING");
  await q("INSERT INTO enquiries (reference, type, status, name, email, language, consent_at, updated_at, last_contact_at) VALUES ('JL-1999-00001','general','spam','S','s@x.y','en',now(), now() - interval '31 days', now()), ('JL-1999-00002','general','new','Old Person','old@x.y','en',now(), now(), now() - interval '25 months')");
  const r = await applyRetention();
  assert.deepEqual(r, { anonymised: 1, spamDeleted: 1 });
  assert.equal((await q("SELECT name FROM enquiries WHERE reference = 'JL-1999-00002'"))[0].name, 'anonymised');
  await q("INSERT INTO outbox_jobs (kind, status, created_at, payload) VALUES ('user_email', 'pending', now() - interval '20 minutes', '{}')");
  const h = await outboxHealth();
  assert.ok(h.stale >= 1);
});

test('dashboard shows KPIs to coordinators without content links', async () => {
  const coord = await signedIn(srv.base, { email: 'c-dash@jailoo.test', role: 'coordinator' });
  const page = await (await coord.c.req('/admin')).text();
  assert.match(page, /New enquiries/);
  assert.doesNotMatch(page, /Missing translations/);
});
