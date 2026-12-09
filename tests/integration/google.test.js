// "Continue with Google": OAuth code flow with PKCE against a stand-in Google token endpoint.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';

let claims = {};
let lastToken = null;
const challenges = new Map(); // state → code_challenge seen at the authorize step
const stub = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    lastToken = Object.fromEntries(new URLSearchParams(body));
    const jwt = ['{"alg":"RS256"}', JSON.stringify(claims), 'sig'].map((x, i) => (i < 2 ? Buffer.from(x).toString('base64url') : x)).join('.');
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ access_token: 'at', id_token: jwt, token_type: 'Bearer', expires_in: 3600 }));
  });
});
await new Promise((r) => stub.listen(0, '127.0.0.1', r));
Object.assign(process.env, {
  GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'test-secret',
  GOOGLE_TOKEN_URL: `http://127.0.0.1:${stub.address().port}/token`,
});
const { resetDb, seedMinimal, startApp, closeAll, client } = await import('../helpers.js');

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
  stub.close();
});
beforeEach(() => srv.app.limiter.reset());

const goodClaims = (over = {}) => ({
  iss: 'https://accounts.google.com',
  aud: 'test-client.apps.googleusercontent.com',
  sub: '1098765432100',
  email: 'traveller@gmail.com',
  email_verified: true,
  name: 'Asel Traveller',
  exp: Math.floor(Date.now() / 1000) + 600,
  ...over,
});

async function start(c, lang = 'ru', next = '') {
  const res = await c.req(`/${lang}/account/google${next ? `?next=${encodeURIComponent(next)}` : ''}`);
  assert.equal(res.status, 302);
  const url = new URL(res.headers.get('location'));
  assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(url.searchParams.get('client_id'), 'test-client.apps.googleusercontent.com');
  assert.match(url.searchParams.get('redirect_uri'), /\/auth\/google\/callback$/);
  assert.equal(url.searchParams.get('scope'), 'openid email profile');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  challenges.set(url.searchParams.get('state'), url.searchParams.get('code_challenge'));
  return url.searchParams.get('state');
}

test('login and register pages show "Continue with Google" in every language', async () => {
  for (const [lang, label] of [['en', 'Continue with Google'], ['ru', 'Продолжить с Google'], ['ky', 'Google менен улантуу']]) {
    for (const page of ['login', 'register']) {
      const t = await (await fetch(`${srv.base}/${lang}/account/${page}?next=/${lang}/plan-your-trip`)).text();
      assert.ok(t.includes(label), `${lang}/${page}`);
      assert.ok(t.includes(`href="/${lang}/account/google?next=%2F${lang}%2Fplan-your-trip"`));
    }
  }
});

test('new Google user: account created (no password, email confirmed), signed in, PKCE verified', async () => {
  const c = client(srv.base);
  const state = await start(c, 'ky');
  claims = goodClaims();
  const cb = await c.req(`/auth/google/callback?code=auth-code-1&state=${state}`);
  assert.equal(cb.status, 303);
  assert.equal(cb.headers.get('location'), '/ky/account?welcome=1');
  assert.equal(lastToken.code, 'auth-code-1');
  assert.equal(lastToken.client_secret, 'test-secret');
  assert.equal(lastToken.grant_type, 'authorization_code');
  assert.equal(createHash('sha256').update(lastToken.code_verifier).digest('base64url'), challenges.get(state));
  const [row] = await q("SELECT * FROM customers WHERE email = 'traveller@gmail.com'");
  assert.equal(row.google_sub, '1098765432100');
  assert.equal(row.password_hash, null);
  assert.equal(row.language, 'ky');
  assert.equal(row.name, 'Asel Traveller');
  assert.ok(row.email_verified_at);
  const page = await (await c.req('/ky/account?welcome=1')).text();
  assert.match(page, /Asel Traveller/);
  assert.match(page, /Google аккаунту туташтырылган/);
  assert.ok(!page.includes('verify-banner'));
  // signing in again finds the same account and honours "next"
  const d = client(srv.base);
  const s2 = await start(d, 'en', '/en/plan-your-trip');
  const again = await d.req(`/auth/google/callback?code=auth-code-2&state=${s2}`);
  assert.equal(again.headers.get('location'), '/en/plan-your-trip');
  assert.equal((await q("SELECT count(*)::int AS n FROM customers WHERE email = 'traveller@gmail.com'"))[0].n, 1);
});

test('Google sign-in links to an existing email/password account and confirms its email', async () => {
  const c = client(srv.base);
  const reg = await c.req('/api/v1/account/register', { method: 'POST', json: { name: 'Existing Person', email: 'Existing@Gmail.com', password: 'existing-pass' } });
  assert.equal(reg.status, 201);
  await q("UPDATE customers SET email_verified_at = now() WHERE lower(email) = 'existing@gmail.com'");
  const d = client(srv.base);
  const state = await start(d, 'en');
  claims = goodClaims({ sub: '2222', email: 'existing@gmail.com', name: 'Other Name' });
  const cb = await d.req(`/auth/google/callback?code=x&state=${state}`);
  assert.equal(cb.headers.get('location'), '/en/account');
  const [row] = await q("SELECT * FROM customers WHERE lower(email) = 'existing@gmail.com'");
  assert.equal(row.google_sub, '2222');
  assert.equal(row.name, 'Existing Person', 'name is not overwritten');
  assert.ok(row.email_verified_at);
  assert.ok(row.password_hash, 'password still works');
  const login = await client(srv.base).req('/api/v1/account/login', { method: 'POST', json: { email: 'existing@gmail.com', password: 'existing-pass' } });
  assert.equal(login.status, 200);
});

test('linking to an account whose email was never confirmed drops its password and sessions', async () => {
  const squatter = client(srv.base);
  const reg = await squatter.req('/api/v1/account/register', { method: 'POST', json: { name: 'Squatter', email: 'victim@gmail.com', password: 'squatter-pass' } });
  assert.equal(reg.status, 201);
  const owner = client(srv.base);
  const state = await start(owner, 'en');
  claims = goodClaims({ sub: '4444', email: 'victim@gmail.com', name: 'Real Owner' });
  await owner.req(`/auth/google/callback?code=z&state=${state}`);
  assert.equal((await squatter.req('/api/v1/account/me')).status, 401, 'old session signed out');
  const login = await client(srv.base).req('/api/v1/account/login', { method: 'POST', json: { email: 'victim@gmail.com', password: 'squatter-pass' } });
  assert.equal(login.status, 401, 'old password no longer works');
  assert.equal((await owner.req('/api/v1/account/me')).status, 200);
});

test('rejects: wrong state, missing state cookie, cancelled, unverified email, wrong audience, expired token', async () => {
  const c = client(srv.base);
  await start(c, 'ru');
  const bad = await c.req('/auth/google/callback?code=x&state=forged-state-value-000000000000');
  assert.equal(bad.headers.get('location'), '/ru/account/login?error=google');
  const noCookie = await fetch(`${srv.base}/auth/google/callback?code=x&state=abc`, { redirect: 'manual' });
  assert.equal(noCookie.headers.get('location'), '/en/account/login?error=google');

  const cases = [
    [{ query: 'error=access_denied' }, 'google_cancelled'],
    [{ claims: { email_verified: false, sub: '333', email: 'unverified@example.com' } }, 'google_email'],
    [{ claims: { aud: 'someone-else' } }, 'google'],
    [{ claims: { exp: Math.floor(Date.now() / 1000) - 3600 } }, 'google'],
    [{ claims: { iss: 'https://evil.example' } }, 'google'],
  ];
  for (const [k, reason] of cases) {
    const d = client(srv.base);
    const state = await start(d, 'ru');
    claims = goodClaims(k.claims || {});
    const r = await d.req(`/auth/google/callback?${k.query || 'code=x'}&state=${state}`);
    assert.equal(r.headers.get('location'), `/ru/account/login?error=${reason}`, JSON.stringify(k));
    assert.ok(!d.jar.has('jl_cid'), 'not signed in');
  }
  assert.equal((await q("SELECT count(*)::int AS n FROM customers WHERE email = 'unverified@example.com'"))[0].n, 0);
  const msg = await (await fetch(`${srv.base}/ru/account/login?error=google_email`)).text();
  assert.match(msg, /нет подтверждённой почты/);
});

test('Google-only account cannot sign in with a password until it sets one via "Forgot password?"', async () => {
  const login = await client(srv.base).req('/api/v1/account/login', { method: 'POST', json: { email: 'traveller@gmail.com', password: 'anything-123' } });
  assert.equal(login.status, 401);
  const me = client(srv.base);
  const state = await start(me, 'en');
  claims = goodClaims();
  await me.req(`/auth/google/callback?code=y&state=${state}`);
  const j = await (await me.req('/api/v1/account/me')).json();
  assert.equal(j.customer.google, true);
  assert.equal(j.customer.has_password, false);
  const admin = await q("SELECT (google_sub IS NOT NULL) AS google FROM customers WHERE email = 'traveller@gmail.com'");
  assert.equal(admin[0].google, true);
});

test('privacy policy page exists in three languages and is linked from the sign-in window', async () => {
  for (const [lang, title] of [['en', 'Privacy policy'], ['ru', 'Политика конфиденциальности'], ['ky', 'Купуялык саясаты']]) {
    const r = await fetch(`${srv.base}/${lang}/privacy`);
    assert.equal(r.status, 200);
    assert.match(await r.text(), new RegExp(title));
    assert.ok((await (await fetch(`${srv.base}/${lang}/account/login`)).text()).includes(`href="/${lang}/privacy"`));
  }
});
