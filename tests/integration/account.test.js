// Customer accounts: registration, sign-in, lockout, own data only, enquiry linking,
// HTML pages in three languages, JSON API, admin customer list.
import { resetDb, seedMinimal, startApp, closeAll, client, signedIn } from '../helpers.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

let srv;
let q;
before(async () => {
  await resetDb();
  await seedMinimal();
  srv = await startApp();
  ({ q } = await import('../../src/lib/db/index.js'));
});
after(async () => {
  await srv.close();
  await closeAll();
});
beforeEach(() => srv.app.limiter.reset());

const pre = (htmlText) => /name="_pre" value="([^"]+)"/.exec(htmlText)[1];
const csrfOf = (htmlText) => /name="_csrf" value="([^"]+)"/.exec(htmlText)[1];

async function registerViaPage(c, lang, fields) {
  const page = await (await c.req(`/${lang}/account/register`)).text();
  return c.req(`/${lang}/account/register`, { method: 'POST', form: { _pre: pre(page), ...fields } });
}

test('register page → account created, signed in, data stored (hashed password)', async () => {
  const c = client(srv.base);
  const res = await registerViaPage(c, 'ru', { name: 'Айгерим Садыкова', email: 'Aigerim@Example.com', phone: '+996 555 123 456', password: 'mountains123' });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/ru/account?welcome=1');
  const cookie = res.headers.getSetCookie().find((x) => x.startsWith('jl_cid='));
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  const [row] = await q("SELECT * FROM customers WHERE email = 'aigerim@example.com'");
  assert.equal(row.name, 'Айгерим Садыкова');
  assert.equal(row.phone, '+996 555 123 456');
  assert.equal(row.language, 'ru');
  assert.match(row.password_hash, /^\$argon2id\$/);
  assert.ok(!row.password_hash.includes('mountains123'));
  const account = await c.req('/ru/account?welcome=1');
  assert.equal(account.status, 200);
  assert.equal(account.headers.get('cache-control'), 'private, no-store');
  const body = await account.text();
  assert.match(body, /Добро пожаловать в Jailoo, Айгерим Садыкова/);
  assert.match(body, /Мои заявки/);
  assert.match(body, /noindex/);
});

test('register: validation errors and duplicate email are shown on the page, values kept', async () => {
  const c = client(srv.base);
  const bad = await registerViaPage(c, 'en', { name: 'A', email: 'not-an-email', password: 'short' });
  assert.equal(bad.status, 422);
  const t = await bad.text();
  assert.match(t, /id="err-name"/);
  assert.match(t, /id="err-email"/);
  assert.match(t, /Use at least 8 characters/);
  assert.match(t, /value="not-an-email"/);
  assert.ok(!t.includes('value="short"'), 'password is never echoed back');
  const dup = await registerViaPage(c, 'en', { name: 'Someone', email: 'AIGERIM@example.com', password: 'whatever123' });
  assert.equal(dup.status, 422);
  assert.match(await dup.text(), /already exists/);
  assert.equal((await q("SELECT count(*)::int AS n FROM customers WHERE lower(email) = 'aigerim@example.com'"))[0].n, 1);
});

test('register/login forms need the form token and a same-origin request', async () => {
  const noToken = await fetch(`${srv.base}/en/account/register`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: srv.base }, body: 'name=X+Y&email=x%40y.com&password=12345678', redirect: 'manual' });
  assert.equal(noToken.status, 403);
  const c = client(srv.base);
  const page = await (await c.req('/en/account/login')).text();
  const cross = await c.req('/en/account/login', { method: 'POST', form: { _pre: pre(page), email: 'aigerim@example.com', password: 'mountains123' }, headers: { origin: 'https://evil.example' } });
  assert.equal(cross.status, 403);
});

test('login: wrong password → 401 page; 5 failures lock for 15 minutes; correct password then refused', async () => {
  const c = client(srv.base);
  await registerViaPage(c, 'en', { name: 'Lock Test', email: 'lock@example.com', password: 'right-password' });
  const d = client(srv.base);
  for (let i = 0; i < 5; i += 1) {
    const page = await (await d.req('/en/account/login')).text();
    const r = await d.req('/en/account/login', { method: 'POST', form: { _pre: pre(page), email: 'lock@example.com', password: 'nope-nope' } });
    // the fifth wrong password locks the account and says so
    assert.equal(r.status, i < 4 ? 401 : 423);
    assert.match(await r.text(), i < 4 ? /Wrong email or password/ : /15 minutes/);
  }
  const page = await (await d.req('/en/account/login')).text();
  const locked = await d.req('/en/account/login', { method: 'POST', form: { _pre: pre(page), email: 'lock@example.com', password: 'right-password' } });
  assert.equal(locked.status, 423);
  assert.match(await locked.text(), /15 minutes/);
  await q("UPDATE customers SET locked_until = NULL, failed_attempts = 0 WHERE email = 'lock@example.com'");
  const page2 = await (await d.req('/en/account/login')).text();
  const ok = await d.req('/en/account/login', { method: 'POST', form: { _pre: pre(page2), email: 'LOCK@example.com', password: 'right-password', next: '/en/plan-your-trip' } });
  assert.equal(ok.status, 303);
  assert.equal(ok.headers.get('location'), '/en/plan-your-trip');
});

test('login ignores an off-site "next" redirect', async () => {
  const c = client(srv.base);
  const page = await (await c.req('/en/account/login')).text();
  const r = await c.req('/en/account/login', { method: 'POST', form: { _pre: pre(page), email: 'aigerim@example.com', password: 'mountains123', next: '//evil.example/x' } });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), '/en/account');
});

test('signed-in enquiry is linked to the account, form is prefilled, list shows only own enquiries', async () => {
  const a = client(srv.base);
  await registerViaPage(a, 'en', { name: 'Customer A', email: 'a@example.com', phone: '+996 700 111 222', password: 'password-a' });
  const b = client(srv.base);
  await registerViaPage(b, 'ky', { name: 'Customer B', email: 'b@example.com', password: 'password-b' });

  const plan = await (await a.req('/en/plan-your-trip?tour=ala-kul-pass-trek')).text();
  assert.match(plan, /id="f-name"[^>]*value="Customer A"/);
  assert.match(plan, /id="f-email"[^>]*value="a@example.com"/);
  assert.match(plan, /Signed in as a@example.com/);

  // no-JavaScript HTML form path
  const sent = await a.req('/en/plan-your-trip', { method: 'POST', form: { type: 'tour', tour: 'ala-kul-pass-trek', travellers: '2', name: 'Customer A', email: 'a@example.com', message: 'July please', idempotency_key: 'acct-form-0001' } });
  assert.equal(sent.status, 303);
  const ref = /ref=(JL-\d{4}-\d{5})/.exec(sent.headers.get('location'))[1];
  // JSON API path
  const apiSent = await a.req('/api/v1/enquiries', { method: 'POST', json: { type: 'general', name: 'Customer A', email: 'other@example.com', message: 'Question', lang: 'en' }, headers: { 'idempotency-key': 'acct-api-00001' } });
  assert.equal(apiSent.status, 201);
  const ref2 = (await apiSent.json()).reference;
  // guest enquiry with A's email is NOT linked (emails are not verified)
  const guest = await fetch(`${srv.base}/api/v1/enquiries`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'general', name: 'Impostor', email: 'a@example.com', message: 'hi', lang: 'en' }) });
  const guestRef = (await guest.json()).reference;

  const [cust] = await q("SELECT id FROM customers WHERE email = 'a@example.com'");
  const linked = await q('SELECT reference FROM enquiries WHERE customer_id = $1 ORDER BY id', [cust.id]);
  assert.deepEqual(linked.map((r) => r.reference), [ref, ref2]);
  assert.equal((await q('SELECT customer_id FROM enquiries WHERE reference = $1', [guestRef]))[0].customer_id, null);

  const pageA = await (await a.req('/en/account')).text();
  assert.ok(pageA.includes(ref) && pageA.includes(ref2));
  assert.ok(!pageA.includes(guestRef));
  assert.match(pageA, /Ala-Kul/);
  assert.match(pageA, /Received/);

  const pageB = await (await b.req('/ky/account')).text();
  assert.ok(!pageB.includes(ref) && !pageB.includes(ref2));
  assert.match(pageB, /Менин өтүнмөлөрүм/);

  // status changes made by staff are visible to the customer
  await q("UPDATE enquiries SET status = 'contacted' WHERE reference = $1", [ref]);
  assert.match(await (await a.req('/en/account')).text(), /In progress/);
});

test('profile update with session CSRF; logout revokes the session', async () => {
  const c = client(srv.base);
  await registerViaPage(c, 'en', { name: 'Profile Person', email: 'profile@example.com', password: 'profile-pass' });
  const page = await (await c.req('/en/account')).text();
  const csrf = csrfOf(page);
  const noCsrf = await c.req('/en/account', { method: 'POST', form: { name: 'Hacked' } });
  assert.equal(noCsrf.status, 403);
  const bad = await c.req('/en/account', { method: 'POST', form: { _csrf: csrf, name: 'Profile Person', phone: 'call me' } });
  assert.equal(bad.status, 422);
  const ok = await c.req('/en/account', { method: 'POST', form: { _csrf: csrf, name: 'New Name', phone: '+996 555 000 111', language: 'ru' } });
  assert.equal(ok.status, 303);
  assert.equal(ok.headers.get('location'), '/ru/account?saved=1');
  const [row] = await q("SELECT name, phone, language FROM customers WHERE email = 'profile@example.com'");
  assert.deepEqual({ ...row }, { name: 'New Name', phone: '+996 555 000 111', language: 'ru' });
  assert.match(await (await c.req('/ru/account?saved=1')).text(), /Изменения сохранены/);

  const sid = c.jar.get('jl_cid');
  const out = await c.req('/ru/account/logout', { method: 'POST', form: { _csrf: csrf } });
  assert.equal(out.status, 303);
  assert.ok(!c.jar.has('jl_cid'));
  const stale = await fetch(`${srv.base}/ru/account`, { headers: { cookie: `jl_cid=${sid}` }, redirect: 'manual' });
  assert.equal(stale.status, 303);
  assert.equal(stale.headers.get('location'), '/ru/account/login');
});

test('account pages render in all three languages; bare /account redirects; header links to the account', async () => {
  for (const [lang, title] of [['en', 'Create an account'], ['ru', 'Регистрация'], ['ky', 'Катталуу']]) {
    const r = await fetch(`${srv.base}/${lang}/account/register`);
    assert.equal(r.status, 200);
    const t = await r.text();
    assert.match(t, new RegExp(`<h1 class="h1">${title}</h1>`));
    assert.match(t, new RegExp(`href="/${lang}/account"`)); // header link
  }
  const r = await fetch(`${srv.base}/account`, { headers: { 'accept-language': 'ru' }, redirect: 'manual' });
  assert.equal(r.headers.get('location'), '/ru/account');
  const guest = await fetch(`${srv.base}/en/account`, { redirect: 'manual' });
  assert.equal(guest.status, 303);
  assert.equal(guest.headers.get('location'), '/en/account/login');
  // public pages stay publicly cacheable (header does not depend on the session)
  const home = await fetch(`${srv.base}/en/`);
  assert.match(home.headers.get('cache-control'), /^public/);
});

test('JSON API: register → me → patch (CSRF) → my enquiries → logout', async () => {
  const c = client(srv.base);
  const reg = await c.req('/api/v1/account/register', { method: 'POST', json: { name: 'Api User', email: 'api@example.com', password: 'api-password', lang: 'ru' } });
  assert.equal(reg.status, 201);
  const { customer, csrf_token } = await reg.json();
  assert.equal(customer.email, 'api@example.com');
  assert.equal(customer.language, 'ru');
  assert.equal(customer.password_hash, undefined);
  assert.ok(csrf_token);

  const dup = await c.req('/api/v1/account/register', { method: 'POST', json: { name: 'Api User', email: 'API@example.com', password: 'api-password' } });
  assert.equal(dup.status, 409);
  assert.equal((await dup.json()).reason, 'email_taken');
  const invalid = await c.req('/api/v1/account/register', { method: 'POST', json: { name: 'X', email: 'nope', password: '1', lang: 'ru' } });
  assert.equal(invalid.status, 422);
  const ij = await invalid.json();
  assert.deepEqual(ij.errors.map((e) => e.field).sort(), ['email', 'name', 'password']);
  assert.match(ij.errors[0].message, /[а-яё]/i);

  const me = await c.req('/api/v1/account/me');
  assert.equal(me.status, 200);
  assert.equal((await me.json()).customer.name, 'Api User');

  const noCsrf = await c.req('/api/v1/account/me', { method: 'PATCH', json: { name: 'Nope' } });
  assert.equal(noCsrf.status, 403);
  const patched = await c.req('/api/v1/account/me', { method: 'PATCH', json: { name: 'Api Person', phone: '+996 555 999 000' }, headers: { 'x-csrf-token': csrf_token } });
  assert.equal(patched.status, 200);
  assert.equal((await patched.json()).customer.phone, '+996 555 999 000');
  const badPatch = await c.req('/api/v1/account/me', { method: 'PATCH', json: { phone: 'abc' }, headers: { 'x-csrf-token': csrf_token } });
  assert.equal(badPatch.status, 422);

  await c.req('/api/v1/enquiries', { method: 'POST', json: { type: 'tour', tour: 'ala-kul-pass-trek', travellers: 3, name: 'Api Person', email: 'api@example.com', lang: 'ru' } });
  const list = await (await c.req('/api/v1/account/me/enquiries')).json();
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].tour.slug, 'ala-kul-pass-trek');
  assert.equal(list.items[0].status, 'new');
  assert.equal(typeof list.items[0].estimate_total_usd, 'number');

  const out = await c.req('/api/v1/account/logout', { method: 'POST', headers: { 'x-csrf-token': csrf_token } });
  assert.equal(out.status, 204);
  assert.equal((await c.req('/api/v1/account/me')).status, 401);

  const wrong = await c.req('/api/v1/account/login', { method: 'POST', json: { email: 'api@example.com', password: 'bad' } });
  assert.equal(wrong.status, 401);
  const cross = await c.req('/api/v1/account/login', { method: 'POST', json: { email: 'api@example.com', password: 'api-password' }, headers: { origin: 'https://evil.example' } });
  assert.equal(cross.status, 403);
  const login = await c.req('/api/v1/account/login', { method: 'POST', json: { email: 'Api@Example.com', password: 'api-password' } });
  assert.equal(login.status, 200);
  assert.equal((await c.req('/api/v1/account/me/enquiries')).status, 200);
});

test('admin: customers page and API (owner/coordinator), enquiry detail shows the account', async () => {
  const { c } = await signedIn(srv.base, { email: 'coord-acct@jailoo.test', role: 'coordinator' });
  const page = await (await c.req('/admin/customers')).text();
  assert.match(page, /api@example.com/);
  assert.match(page, /Customer A/);
  const api = await (await c.req('/api/v1/admin/customers?q=customer', { headers: { accept: 'application/json' } })).json();
  assert.deepEqual(api.items.map((x) => x.email).sort(), ['a@example.com', 'b@example.com']);
  assert.equal(api.items.find((x) => x.email === 'a@example.com').enquiries, 2);
  assert.ok(api.items.every((x) => !('password_hash' in x)));
  const [{ reference }] = await q("SELECT e.reference FROM enquiries e JOIN customers cu ON cu.id = e.customer_id WHERE cu.email = 'a@example.com' LIMIT 1");
  assert.match(await (await c.req(`/admin/enquiries/${reference}`)).text(), /Registered customer #\d+/);
  const detail = await (await c.req(`/api/v1/admin/enquiries/${reference}`, { headers: { accept: 'application/json' } })).json();
  assert.equal(detail.customer_email, 'a@example.com');

  const { c: editor } = await signedIn(srv.base, { email: 'editor-acct@jailoo.test', role: 'editor' });
  assert.equal((await editor.req('/api/v1/admin/customers', { headers: { accept: 'application/json' } })).status, 403);
});

test('rate limit: 10 registrations per hour per IP', async () => {
  for (let i = 0; i < 10; i += 1) {
    const r = await fetch(`${srv.base}/api/v1/account/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Rate Limit', email: `rl${i}@example.com`, password: 'password123' }) });
    assert.equal(r.status, 201);
  }
  const r = await fetch(`${srv.base}/api/v1/account/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Rate Limit', email: 'rl-x@example.com', password: 'password123' }) });
  assert.equal(r.status, 429);
  assert.ok(r.headers.get('retry-after'));
});

// ---------- e-mail confirmation and password reset ----------

async function lastMailTo(email) {
  const { runOnce } = await import('../../src/services/outbox.js');
  while ((await runOnce({ limit: 100 })) > 0);
  const { sentMail } = await import('../../src/lib/notify/mailer.js');
  return sentMail.filter((m) => m.to === email).at(-1);
}

test('registration sends a confirmation email in the customer language; the link confirms the address', async () => {
  const c = client(srv.base);
  await registerViaPage(c, 'ky', { name: 'Бакыт', email: 'verify@example.com', password: 'verify-pass' });
  let page = await (await c.req('/ky/account')).text();
  assert.match(page, /Email дарегиңизди ырастаңыз/);
  assert.match(page, /Ырастала элек/);
  const mail = await lastMailTo('verify@example.com');
  assert.ok(mail, 'confirmation email sent');
  assert.match(mail.subject, /ырастаңыз/);
  assert.match(mail.html, /Бакыт/);
  const link = /https?:\/\/[^\s"<]+\/ky\/account\/verify\/[\w-]+/.exec(mail.text)[0];
  const path = new URL(link).pathname;
  const res = await c.req(path);
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/ky/account?verified=1');
  page = await (await c.req('/ky/account?verified=1')).text();
  assert.match(page, /Email ырасталды/);
  assert.match(page, /Ырасталган/);
  assert.ok(!page.includes('verify-banner'));
  assert.ok((await q("SELECT email_verified_at FROM customers WHERE email = 'verify@example.com'"))[0].email_verified_at);
  // a link works only once
  assert.equal((await fetch(srv.base + path, { redirect: 'manual' })).status, 410);
  const me = await (await c.req('/api/v1/account/me')).json();
  assert.equal(me.customer.email_verified, true);
});

test('resend confirmation: new link replaces the old one, limited to one per minute', async () => {
  const c = client(srv.base);
  await registerViaPage(c, 'en', { name: 'Resend Person', email: 'resend@example.com', password: 'resend-pass' });
  const first = await lastMailTo('resend@example.com');
  const csrf = csrfOf(await (await c.req('/en/account')).text());
  const r1 = await c.req('/en/account/verify/resend', { method: 'POST', form: { _csrf: csrf } });
  assert.equal(r1.headers.get('location'), '/en/account?sent=1');
  const second = await lastMailTo('resend@example.com');
  assert.notEqual(first.id, second.id);
  const r2 = await c.req('/en/account/verify/resend', { method: 'POST', form: { _csrf: csrf } });
  assert.equal(r2.headers.get('location'), '/en/account?wait=1');
  const oldPath = new URL(/https?:\/\/\S+\/verify\/[\w-]+/.exec(first.text)[0]).pathname;
  assert.equal((await c.req(oldPath)).status, 410, 'old link stops working');
  const newPath = new URL(/https?:\/\/\S+\/verify\/[\w-]+/.exec(second.text)[0]).pathname;
  assert.equal((await c.req(newPath)).status, 303);
});

test('forgot password: same answer for unknown emails; reset link sets a new password, signs in, revokes old sessions', async () => {
  const c = client(srv.base);
  await registerViaPage(c, 'ru', { name: 'Forgetful', email: 'forgot@example.com', password: 'old-password' });
  const oldSid = c.jar.get('jl_cid');
  const d = client(srv.base);
  const send = async (email) => {
    const page = await (await d.req('/ru/account/forgot')).text();
    return d.req('/ru/account/forgot', { method: 'POST', form: { _pre: pre(page), email } });
  };
  const unknown = await send('nobody@example.com');
  const known = await send('FORGOT@example.com');
  assert.equal(unknown.status, 200);
  assert.equal(known.status, 200);
  assert.equal(await unknown.text().then((x) => /Если аккаунт с таким email существует/.test(x)), true);
  const mail = await lastMailTo('forgot@example.com');
  assert.match(mail.subject, /Сброс пароля/);
  const path = new URL(/https?:\/\/\S+\/ru\/account\/reset\/[\w-]+/.exec(mail.text)[0]).pathname;
  const form = await (await d.req(path)).text();
  assert.match(form, /forgot@example.com/);
  const short = await d.req(path, { method: 'POST', form: { _pre: pre(form), password: '123' } });
  assert.equal(short.status, 422);
  const ok = await d.req(path, { method: 'POST', form: { _pre: pre(form), password: 'brand-new-password' } });
  assert.equal(ok.status, 303);
  assert.equal(ok.headers.get('location'), '/ru/account?reset=1');
  assert.match(await (await d.req('/ru/account?reset=1')).text(), /Пароль изменён/);
  assert.equal((await d.req(path)).status, 410, 'reset link works once');
  const stale = await fetch(`${srv.base}/ru/account`, { headers: { cookie: `jl_cid=${oldSid}` }, redirect: 'manual' });
  assert.equal(stale.status, 303, 'other sessions were signed out');
  const api = await client(srv.base).req('/api/v1/account/login', { method: 'POST', json: { email: 'forgot@example.com', password: 'brand-new-password' } });
  assert.equal(api.status, 200);
  assert.equal((await api.json()).customer.email_verified, true);
});

test('JSON API: verify with token, resend, forgot (202 always), reset', async () => {
  const c = client(srv.base);
  const reg = await c.req('/api/v1/account/register', { method: 'POST', json: { name: 'Api Verify', email: 'apiverify@example.com', password: 'api-verify-1', lang: 'en' } });
  const { csrf_token, customer } = await reg.json();
  assert.equal(customer.email_verified, false);
  const mail = await lastMailTo('apiverify@example.com');
  const tokenValue = /\/verify\/([\w-]+)/.exec(mail.text)[1];
  assert.equal((await c.req('/api/v1/account/verify/resend', { method: 'POST' })).status, 403, 'needs CSRF');
  const resent = await c.req('/api/v1/account/verify/resend', { method: 'POST', headers: { 'x-csrf-token': csrf_token } });
  assert.equal(resent.status, 202);
  assert.equal((await c.req('/api/v1/account/verify', { method: 'POST', json: { token: tokenValue } })).status, 410, 'replaced by the resent link');
  const fresh = /\/verify\/([\w-]+)/.exec((await lastMailTo('apiverify@example.com')).text)[1];
  const v = await c.req('/api/v1/account/verify', { method: 'POST', json: { token: fresh } });
  assert.equal(v.status, 200);
  assert.equal((await v.json()).customer.email_verified, true);

  const f1 = await c.req('/api/v1/account/password/forgot', { method: 'POST', json: { email: 'nobody@nowhere.test' } });
  assert.equal(f1.status, 202);
  const f2 = await c.req('/api/v1/account/password/forgot', { method: 'POST', json: { email: 'apiverify@example.com', lang: 'en' } });
  assert.equal(f2.status, 202);
  const rt = /\/reset\/([\w-]+)/.exec((await lastMailTo('apiverify@example.com')).text)[1];
  assert.equal((await c.req('/api/v1/account/password/reset', { method: 'POST', json: { token: rt, password: 'x' } })).status, 422);
  const r = await c.req('/api/v1/account/password/reset', { method: 'POST', json: { token: rt, password: 'api-verify-2' } });
  assert.equal(r.status, 200);
  assert.ok((await r.json()).csrf_token);
  assert.equal((await c.req('/api/v1/account/password/reset', { method: 'POST', json: { token: rt, password: 'api-verify-3' } })).status, 410);
});
