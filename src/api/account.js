// Customer account JSON API (/api/v1/account/*). Same cookie session as the HTML pages.
// Writes after sign-in need the X-CSRF-Token header (returned by register/login/me).
// A cross-site Origin header is rejected on every write.
import { config } from '../config.js';
import {
  CUSTOMER_COOKIE, AccountError, publicCustomer, registerCustomer, authenticateCustomer, createCustomerSession,
  revokeCustomerSession, updateCustomerProfile, customerEnquiries, useCustomerToken, markEmailVerified, resetCustomerPassword, findCustomerByEmail,
} from '../services/customers.js';
import { sendVerification, sendPasswordReset } from '../services/customer-mail.js';
import { setCustomerCookie, clearCustomerCookie } from '../web/account.js';
import { errorMessage } from '../web/enquiry-form.js';
import { LANGS } from '../config.js';

function crossSite(ctx) {
  const origin = ctx.headers.origin;
  if (!origin || origin === 'null') return Boolean(origin);
  try {
    const host = new URL(origin).host;
    return host !== new URL(config.publicBaseUrl).host && host !== (ctx.headers['x-forwarded-host'] || ctx.headers.host);
  } catch {
    return true;
  }
}

const langOf = (ctx, body) => (LANGS.includes(body?.lang) ? body.lang : LANGS.includes(ctx.query.lang) ? ctx.query.lang : 'en');

function accountProblem(ctx, err, lang) {
  const titles = { 401: 'Unauthorized', 409: 'Conflict', 422: 'Unprocessable Content', 423: 'Locked' };
  const detail = {
    invalid: 'Wrong email or password',
    locked: 'Too many failed attempts — the account is locked for 15 minutes',
    email_taken: 'An account with this email already exists',
    validation: 'Some fields are invalid',
  }[err.reason] || err.reason;
  return ctx.problem(err.status, titles[err.status] || 'Error', detail, {
    reason: err.reason,
    ...(err.errors?.length ? { errors: err.errors.map((e) => ({ ...e, message: errorMessage(lang, e) })) } : {}),
  });
}

async function jsonBody(ctx) {
  const body = await ctx.body({ limit: 16 * 1024 });
  if (!body || typeof body !== 'object' || Buffer.isBuffer(body)) return null;
  return body;
}

export function registerAccountApi(router, { limiter }) {
  const noStore = (ctx) => ctx.header('cache-control', 'no-store');

  const requireCustomer = (ctx, { write = false } = {}) => {
    noStore(ctx);
    const c = ctx.state.customer;
    if (!c) {
      ctx.problem(401, 'Unauthorized', 'Sign in first: POST /api/v1/account/login');
      return null;
    }
    if (write && (crossSite(ctx) || ctx.headers['x-csrf-token'] !== c.csrf_token)) {
      ctx.problem(403, 'Forbidden', 'Missing or wrong X-CSRF-Token header (use csrf_token from login / register / me)');
      return null;
    }
    return c;
  };

  router.post('/api/v1/account/register', async (ctx) => {
    noStore(ctx);
    if (crossSite(ctx)) return ctx.problem(403, 'Forbidden', 'Cross-site request');
    const rl = limiter.hit(`register:${ctx.ip}`, 10, 60 * 60_000);
    if (!rl.allowed) {
      ctx.header('retry-after', String(Math.ceil((rl.resetAt - Date.now()) / 1000)));
      return ctx.problem(429, 'Too Many Requests', 'Rate limit: 10 registrations per hour');
    }
    const body = await jsonBody(ctx);
    if (!body) return ctx.problem(415, 'Unsupported Media Type', 'Send JSON');
    const lang = langOf(ctx, body);
    try {
      const c = await registerCustomer({ ...body, language: body.language || lang });
      const s = await createCustomerSession(c.id);
      await sendVerification(c, lang);
      setCustomerCookie(ctx, s);
      ctx.header('location', '/api/v1/account/me');
      ctx.json(201, { customer: publicCustomer(c), csrf_token: s.csrf });
    } catch (err) {
      if (err instanceof AccountError) return accountProblem(ctx, err, lang);
      throw err;
    }
  });

  router.post('/api/v1/account/login', async (ctx) => {
    noStore(ctx);
    if (crossSite(ctx)) return ctx.problem(403, 'Forbidden', 'Cross-site request');
    const rl = limiter.hit(`clogin:${ctx.ip}`, 10, 15 * 60_000);
    if (!rl.allowed) {
      ctx.header('retry-after', String(Math.ceil((rl.resetAt - Date.now()) / 1000)));
      return ctx.problem(429, 'Too Many Requests', 'Rate limit: 10 sign-in attempts per 15 minutes');
    }
    const body = await jsonBody(ctx);
    if (!body) return ctx.problem(415, 'Unsupported Media Type', 'Send JSON');
    try {
      const c = await authenticateCustomer(body.email, body.password);
      const s = await createCustomerSession(c.id);
      setCustomerCookie(ctx, s);
      ctx.json(200, { customer: publicCustomer(c), csrf_token: s.csrf });
    } catch (err) {
      if (err instanceof AccountError) return accountProblem(ctx, err, langOf(ctx, body));
      throw err;
    }
  });

  router.post('/api/v1/account/logout', async (ctx) => {
    const c = requireCustomer(ctx, { write: true });
    if (!c) return;
    await revokeCustomerSession(ctx.cookies[CUSTOMER_COOKIE]);
    clearCustomerCookie(ctx);
    ctx.send(204, '');
  });

  router.get('/api/v1/account/me', async (ctx) => {
    const c = requireCustomer(ctx);
    if (!c) return;
    ctx.json(200, { customer: publicCustomer(c), csrf_token: c.csrf_token });
  });

  router.patch('/api/v1/account/me', async (ctx) => {
    const c = requireCustomer(ctx, { write: true });
    if (!c) return;
    const body = await jsonBody(ctx);
    if (!body) return ctx.problem(415, 'Unsupported Media Type', 'Send JSON');
    try {
      const updated = await updateCustomerProfile(c.id, body);
      ctx.json(200, { customer: publicCustomer(updated) });
    } catch (err) {
      if (err instanceof AccountError) return accountProblem(ctx, err, langOf(ctx, body));
      throw err;
    }
  });

  router.post('/api/v1/account/verify/resend', async (ctx) => {
    const c = requireCustomer(ctx, { write: true });
    if (!c) return;
    if (c.email_verified_at) return ctx.json(200, { sent: false, email_verified: true });
    const quick = limiter.hit(`verify1:${c.id}`, 1, 60_000);
    const hourly = quick.allowed ? limiter.hit(`verifyh:${c.id}`, 5, 60 * 60_000) : quick;
    if (!hourly.allowed) {
      ctx.header('retry-after', String(Math.ceil((hourly.resetAt - Date.now()) / 1000)));
      return ctx.problem(429, 'Too Many Requests', 'One confirmation email per minute, 5 per hour');
    }
    await sendVerification(c, LANGS.includes(ctx.query.lang) ? ctx.query.lang : c.language);
    ctx.json(202, { sent: true, email_verified: false });
  });

  router.post('/api/v1/account/verify', async (ctx) => {
    noStore(ctx);
    const body = await jsonBody(ctx);
    if (!body) return ctx.problem(415, 'Unsupported Media Type', 'Send JSON');
    const c = await useCustomerToken(body.token, 'verify');
    if (!c) return ctx.problem(410, 'Gone', 'The confirmation link is invalid, already used or expired', { reason: 'invalid_token' });
    ctx.json(200, { customer: publicCustomer(await markEmailVerified(c.id)) });
  });

  router.post('/api/v1/account/password/forgot', async (ctx) => {
    noStore(ctx);
    if (crossSite(ctx)) return ctx.problem(403, 'Forbidden', 'Cross-site request');
    const body = await jsonBody(ctx);
    if (!body) return ctx.problem(415, 'Unsupported Media Type', 'Send JSON');
    const rl = limiter.hit(`cforgot:${ctx.ip}`, 5, 15 * 60_000);
    if (!rl.allowed) {
      ctx.header('retry-after', String(Math.ceil((rl.resetAt - Date.now()) / 1000)));
      return ctx.problem(429, 'Too Many Requests', 'Rate limit: 5 requests per 15 minutes');
    }
    const c = await findCustomerByEmail(body.email);
    if (c && limiter.hit(`cforgot-acct:${c.id}`, 3, 60 * 60_000).allowed) await sendPasswordReset(c, langOf(ctx, body));
    ctx.json(202, { accepted: true }); // same answer whether or not the account exists
  });

  router.post('/api/v1/account/password/reset', async (ctx) => {
    noStore(ctx);
    if (crossSite(ctx)) return ctx.problem(403, 'Forbidden', 'Cross-site request');
    const body = await jsonBody(ctx);
    if (!body) return ctx.problem(415, 'Unsupported Media Type', 'Send JSON');
    const lang = langOf(ctx, body);
    const peek = await useCustomerToken(body.token, 'reset', { consume: false });
    if (!peek) return ctx.problem(410, 'Gone', 'The reset link is invalid, already used or expired', { reason: 'invalid_token' });
    if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 200) {
      return accountProblem(ctx, new AccountError(422, 'validation', [{ field: 'password', keyword: body.password ? 'minLength' : 'required', params: { limit: 8 } }]), lang);
    }
    const c = await useCustomerToken(body.token, 'reset');
    if (!c) return ctx.problem(410, 'Gone', 'The reset link is invalid, already used or expired', { reason: 'invalid_token' });
    const updated = await resetCustomerPassword(c.id, body.password);
    const s = await createCustomerSession(c.id);
    setCustomerCookie(ctx, s);
    ctx.json(200, { customer: publicCustomer(updated), csrf_token: s.csrf });
  });

  router.get('/api/v1/account/me/enquiries', async (ctx) => {
    const c = requireCustomer(ctx);
    if (!c) return;
    const lang = LANGS.includes(ctx.query.lang) ? ctx.query.lang : c.language || 'en';
    const rows = await customerEnquiries(c.id, lang);
    ctx.json(200, {
      items: rows.map((e) => ({
        reference: e.reference,
        type: e.type,
        status: e.status === 'spam' ? 'new' : e.status,
        created_at: e.created_at,
        tour: e.tour_slug ? { slug: e.tour_slug, title: e.tour_title } : null,
        experience: e.experience_slug ? { slug: e.experience_slug, title: e.experience_title } : null,
        departure: e.departure_start ? { start_date: e.departure_start, end_date: e.departure_end } : null,
        preferred_month: e.preferred_month,
        travellers: e.travellers,
        single_rooms: e.single_rooms,
        message: e.message,
        estimate_total_usd: e.estimate_snapshot && !e.estimate_snapshot.custom_quote && e.estimate_snapshot.total_cents != null ? Math.round(e.estimate_snapshot.total_cents / 100) : null,
      })),
    });
  });
}
