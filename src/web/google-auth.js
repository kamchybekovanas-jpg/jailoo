// "Continue with Google": OAuth 2.0 authorization-code flow with PKCE (OpenID Connect).
// Start:    GET /{lang}/account/google?next=…  → redirect to Google
// Callback: GET /auth/google/callback          → one redirect URI for every language
// The ID token comes straight from Google's token endpoint over TLS with our client secret,
// so its signature check may be replaced by TLS server authentication (OIDC Core §3.1.3.7);
// issuer, audience, expiry and e-mail verification are still checked.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { config, LANGS } from '../config.js';
import { log } from '../lib/log.js';
import { signInWithGoogle, createCustomerSession } from '../services/customers.js';
import { setCustomerCookie } from './account.js';

const STATE_COOKIE = 'jl_goauth';
const b64url = (buf) => Buffer.from(buf).toString('base64url');
export const googleEnabled = () => Boolean(config.google.clientId && config.google.clientSecret);
export const redirectUri = () => `${config.publicBaseUrl}/auth/google/callback`;
const safeNext = (lang, next) => (typeof next === 'string' && new RegExp(`^/${lang}/[a-z0-9\\-/?=&%._]*$`, 'i').test(next) && !next.startsWith('//') ? next : '');

function decodeIdToken(idToken) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new Error('malformed id_token');
  return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
}

export function checkClaims(claims, now = Date.now()) {
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)) throw new Error('wrong issuer');
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(config.google.clientId)) throw new Error('wrong audience');
  if (!claims.exp || claims.exp * 1000 < now - 60_000) throw new Error('token expired');
  if (!claims.sub || !claims.email) throw new Error('no subject or email');
  if (claims.email_verified !== true && claims.email_verified !== 'true') return 'email';
  return null;
}

export function registerGoogleRoutes(router) {
  router.get('/:lang/account/google', (ctx) => {
    const { lang } = ctx.params;
    if (!LANGS.includes(lang)) return null;
    ctx.header('cache-control', 'no-store');
    if (!googleEnabled()) return ctx.redirect(`/${lang}/account/login?error=google_unavailable`, 303);
    const state = b64url(randomBytes(24));
    const verifier = b64url(randomBytes(32));
    const challenge = b64url(createHash('sha256').update(verifier).digest());
    const payload = b64url(JSON.stringify({ s: state, v: verifier, l: lang, n: safeNext(lang, ctx.query.next) }));
    ctx.cookie(STATE_COOKIE, payload, { httpOnly: true, secure: config.isProd, sameSite: 'Lax', path: '/auth/google', maxAge: 600 });
    const url = new URL(config.google.authUrl);
    url.search = new URLSearchParams({
      client_id: config.google.clientId,
      redirect_uri: redirectUri(),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
      hl: lang === 'ky' ? 'ky' : lang,
    }).toString();
    ctx.redirect(url.toString(), 302);
  });

  router.get('/auth/google/callback', async (ctx) => {
    ctx.header('cache-control', 'no-store');
    ctx.header('referrer-policy', 'no-referrer');
    let saved = null;
    try {
      saved = JSON.parse(Buffer.from(ctx.cookies[STATE_COOKIE] || '', 'base64url').toString('utf8'));
    } catch {
      saved = null;
    }
    ctx.cookie(STATE_COOKIE, '', { httpOnly: true, secure: config.isProd, sameSite: 'Lax', path: '/auth/google', maxAge: 0 });
    const lang = LANGS.includes(saved?.l) ? saved.l : 'en';
    const fail = (reason) => ctx.redirect(`/${lang}/account/login?error=${reason}`, 303);
    const state = String(ctx.query.state || '');
    if (!saved?.s || state.length !== saved.s.length || !timingSafeEqual(Buffer.from(state), Buffer.from(saved.s))) return fail('google');
    if (ctx.query.error) return fail(ctx.query.error === 'access_denied' ? 'google_cancelled' : 'google');
    if (!googleEnabled() || !ctx.query.code) return fail('google');
    try {
      const res = await fetch(config.google.tokenUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: new URLSearchParams({
          code: String(ctx.query.code),
          client_id: config.google.clientId,
          client_secret: config.google.clientSecret,
          redirect_uri: redirectUri(),
          grant_type: 'authorization_code',
          code_verifier: saved.v,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`token endpoint ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const claims = decodeIdToken((await res.json()).id_token);
      if (checkClaims(claims) === 'email') return fail('google_email');
      const { customer, created } = await signInWithGoogle({ sub: String(claims.sub), email: String(claims.email), name: claims.name, lang });
      setCustomerCookie(ctx, await createCustomerSession(customer.id));
      ctx.redirect(saved.n || `/${lang}/account${created ? '?welcome=1' : ''}`, 303);
    } catch (err) {
      log.warn({ err: String(err?.message || err) }, 'google sign-in failed');
      return fail('google');
    }
  });
}
