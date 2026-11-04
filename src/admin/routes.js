// Back office: authentication flow, guards and route registration (§11).
import { html, raw } from '../lib/html.js';
import { config } from '../config.js';
import { q, q1 } from '../lib/db/index.js';
import { HttpError } from '../lib/http/core.js';
import { qrSvg, otpauthUri } from '../lib/totp.js';
import { passwordProblems } from '../lib/passwords.js';
import {
  SESSION_COOKIE, ABSOLUTE_MS, checkPassword, createSession, revokeSession, completeSecondFactor, newTotpSecret,
  peekToken, consumeTokenAndSetPassword, createUserToken, changePassword,
} from '../services/auth.js';
import { audit } from '../services/audit.js';
import { adminPage, preAuthToken, checkPreAuthToken, csrfField, field, input } from './layout.js';
import { resetEmail } from './emails.js';
import { registerContentAdmin } from './content.js';
import { registerEnquiryAdmin } from './enquiries.js';
import { registerSystemAdmin } from './system.js';

const cookieOpts = (maxAgeMs) => ({ httpOnly: true, secure: config.isProd, sameSite: 'Strict', path: '/', maxAge: Math.floor(maxAgeMs / 1000) });

function sameOrigin(ctx) {
  const origin = ctx.headers.origin || (ctx.headers.referer ? new URL(ctx.headers.referer).origin : null);
  if (!origin) return false;
  try {
    const o = new URL(origin);
    const site = new URL(config.publicBaseUrl);
    const host = ctx.headers['x-forwarded-host'] || ctx.headers.host;
    return o.host === site.host || o.host === host;
  } catch {
    return false;
  }
}

/** Guard: signed-in, active session, allowed role; for POST also same origin + CSRF token. */
export async function guard(ctx, roles, { csrf = ctx.method !== 'GET' && ctx.method !== 'HEAD' } = {}) {
  if (!ctx.state.user) {
    if (ctx.wantsJson()) throw new HttpError(401, 'Unauthorized', 'Sign in required');
    ctx.redirect(`/admin/login?next=${encodeURIComponent(ctx.path + ctx.url.search)}`, 303);
    return false;
  }
  if (roles && !roles.includes(ctx.state.user.role)) throw new HttpError(403, 'Forbidden', 'Your role does not allow this action');
  if (csrf) {
    if (!sameOrigin(ctx)) throw new HttpError(403, 'Forbidden', 'Cross-origin request blocked');
    let token = ctx.headers['x-csrf-token'];
    if (!token) {
      const body = await ctx.body({ limit: 25 * 1024 * 1024 });
      token = body?._csrf ?? body?.fields?._csrf;
    }
    if (!token || token !== ctx.state.session.csrf_token) throw new HttpError(403, 'Forbidden', 'Invalid or missing CSRF token — reload the page and try again');
  }
  return true;
}

function authPage(ctx, title, body) {
  return adminPage({ ctx: { ...ctx, state: {} , query: ctx.query }, title, body: html`<div class="auth-card"><p class="admin-brand admin-brand--big">JAILOO <span>admin</span></p>${body}</div>` });
}

const safeNext = (n) => (typeof n === 'string' && /^\/admin(\/|$|\?)/.test(n) && !n.startsWith('//') ? n : '/admin');

export function registerAdmin(router, { limiter }) {
  // ------------------------------------------------------------ sign-in
  router.get('/admin/login', (ctx) => {
    if (ctx.state.user) return ctx.redirect('/admin', 303);
    const err = { invalid: 'Email or password is incorrect.', locked: 'Too many failed attempts. The account is locked for 15 minutes.', rate: 'Too many attempts from this network. Try again in 15 minutes.', expired: 'Your session expired. Please sign in again.' }[ctx.query.e];
    ctx.html(
      200,
      authPage(
        ctx,
        'Sign in',
        html`<h1>Sign in</h1>
      ${err ? html`<p class="flash flash--err" role="alert">${err}</p>` : ''}
      <form method="post" action="/admin/login" class="aform">
        <input type="hidden" name="_pre" value="${preAuthToken()}">
        <input type="hidden" name="next" value="${safeNext(ctx.query.next)}">
        ${field('Email', input('email', '', { id: 'email', type: 'email', required: true }), { id: 'email' })}
        ${field('Password', input('password', '', { id: 'password', type: 'password', required: true }), { id: 'password' })}
        <button class="abtn abtn--primary" type="submit">Continue</button>
      </form>
      <p><a href="/admin/forgot">Forgot password?</a></p>`,
      ),
    );
  });

  router.post('/admin/login', async (ctx) => {
    const body = await ctx.body();
    if (!checkPreAuthToken(body._pre) || !sameOrigin(ctx)) throw new HttpError(403, 'Forbidden', 'Expired form — reload the sign-in page');
    const rl = limiter.hit(`login:${ctx.ip}`, 10, 15 * 60_000); // ADM-03: 10 attempts / 15 min / IP
    if (!rl.allowed) {
      await audit({ action: 'login_rate_limited', ip: ctx.ip });
      return ctx.redirect('/admin/login?e=rate', 303);
    }
    const r = await checkPassword(body.email, body.password, ctx.ip);
    if (!r.ok) return ctx.redirect(`/admin/login?e=${r.reason === 'locked' ? 'locked' : 'invalid'}`, 303);
    const s = await createSession(r.user.id, { stage: 'password', ip: ctx.ip, userAgent: ctx.headers['user-agent'] });
    ctx.cookie(SESSION_COOKIE, s.token, cookieOpts(15 * 60_000));
    ctx.redirect(`/admin/2fa?next=${encodeURIComponent(safeNext(body.next))}`, 303);
  });

  // ------------------------------------------------------------ second factor (mandatory, ADM-01)
  router.get('/admin/2fa', async (ctx) => {
    const s = ctx.state.session;
    if (!s) return ctx.redirect('/admin/login?e=expired', 303);
    if (s.stage === 'active') return ctx.redirect('/admin', 303);
    let enrol = '';
    if (!s.totp_enabled) {
      // Enrolment: the pending secret is kept in an HttpOnly cookie bound to this short session.
      const secret = ctx.cookies.jl_totp && /^[A-Z2-7]{32}$/.test(ctx.cookies.jl_totp) ? ctx.cookies.jl_totp : newTotpSecret();
      ctx.cookie('jl_totp', secret, cookieOpts(15 * 60_000));
      const uri = otpauthUri(secret, s.email);
      enrol = html`<p>Two-factor authentication is required for every account. Scan this code with an authenticator app, then enter the 6-digit code it shows.</p>
        <div class="qr">${raw(qrSvg(uri))}</div>
        <p class="af__hint">Can't scan? Enter this key manually: <code class="secret">${secret.replace(/(.{4})/g, '$1 ').trim()}</code></p>`;
    }
    const err = ctx.query.e === 'code' ? 'That code is not valid. Check the time on your phone and try again.' : null;
    ctx.html(
      200,
      authPage(
        ctx,
        'Two-factor authentication',
        html`<h1>${s.totp_enabled ? 'Enter your code' : 'Set up two-factor'}</h1>
      ${err ? html`<p class="flash flash--err" role="alert">${err}</p>` : ''}
      ${enrol}
      <form method="post" action="/admin/2fa" class="aform">
        <input type="hidden" name="_csrf" value="${s.csrf_token}">
        <input type="hidden" name="next" value="${safeNext(ctx.query.next)}">
        ${field('6-digit code', input('code', '', { id: 'code', required: true, pattern: '[0-9 ]{6,7}', maxlength: 7 }), { id: 'code' })}
        <button class="abtn abtn--primary" type="submit">Verify</button>
      </form>
      <form method="post" action="/admin/logout"><input type="hidden" name="_csrf" value="${s.csrf_token}"><button class="linklike" type="submit">Cancel</button></form>`,
      ),
    );
  });

  router.post('/admin/2fa', async (ctx) => {
    const s = ctx.state.session;
    if (!s || s.stage !== 'password') return ctx.redirect('/admin/login?e=expired', 303);
    const body = await ctx.body();
    if (!sameOrigin(ctx) || body._csrf !== s.csrf_token) throw new HttpError(403, 'Forbidden', 'Invalid form token');
    const rl = limiter.hit(`2fa:${ctx.ip}`, 10, 15 * 60_000);
    if (!rl.allowed) return ctx.redirect('/admin/login?e=rate', 303);
    const r = await completeSecondFactor(s, body.code, { pendingSecret: ctx.cookies.jl_totp, ip: ctx.ip });
    if (!r.ok) {
      if (r.locked) {
        ctx.cookie(SESSION_COOKIE, '', { ...cookieOpts(0), maxAge: 0 });
        return ctx.redirect('/admin/login?e=locked', 303);
      }
      return ctx.redirect(`/admin/2fa?e=code&next=${encodeURIComponent(safeNext(body.next))}`, 303);
    }
    ctx.cookie('jl_totp', '', { ...cookieOpts(0), maxAge: 0 });
    ctx.cookie(SESSION_COOKIE, r.token, cookieOpts(ABSOLUTE_MS));
    ctx.redirect(safeNext(body.next), 303);
  });

  router.post('/admin/logout', async (ctx) => {
    const body = await ctx.body();
    if (ctx.state.session && body._csrf === ctx.state.session.csrf_token && sameOrigin(ctx)) {
      await revokeSession(ctx.cookies[SESSION_COOKIE]); // server-side revocation (ADM-02)
      await audit({ userId: ctx.state.session.user_id, action: 'logout', entity: 'user', entityId: ctx.state.session.user_id, ip: ctx.ip });
    }
    ctx.cookie(SESSION_COOKIE, '', { ...cookieOpts(0), maxAge: 0 });
    ctx.redirect('/admin/login', 303);
  });

  // ------------------------------------------------------------ invitations and resets (ADM-11)
  const setPasswordForm = (ctx, purpose, tokenRow, error) =>
    authPage(
      ctx,
      purpose === 'invite' ? 'Accept invitation' : 'Choose a new password',
      html`<h1>${purpose === 'invite' ? 'Welcome to Jailoo' : 'Choose a new password'}</h1>
    <p>Account: <strong>${tokenRow.email}</strong></p>
    ${error ? html`<p class="flash flash--err" role="alert">${error}</p>` : ''}
    <form method="post" class="aform">
      <input type="hidden" name="_pre" value="${preAuthToken()}">
      ${field('New password', input('password', '', { id: 'password', type: 'password', required: true }), { id: 'password', hint: 'At least 12 characters. A passphrase of four or more words works well.' })}
      ${field('Repeat password', input('password2', '', { id: 'password2', type: 'password', required: true }), { id: 'password2' })}
      <button class="abtn abtn--primary" type="submit">Save password</button>
    </form>`,
    );

  for (const purpose of ['invite', 'reset']) {
    router.get(`/admin/${purpose}/:token`, async (ctx) => {
      const tk = await peekToken(ctx.params.token, purpose);
      if (!tk) return ctx.html(410, authPage(ctx, 'Link expired', html`<h1>This link has expired</h1><p>Links are valid for 30 minutes and can be used once. <a href="/admin/forgot">Request a new link</a>.</p>`));
      ctx.html(200, setPasswordForm(ctx, purpose, tk));
    });
    router.post(`/admin/${purpose}/:token`, async (ctx) => {
      const body = await ctx.body();
      if (!checkPreAuthToken(body._pre) || !sameOrigin(ctx)) throw new HttpError(403, 'Forbidden', 'Expired form');
      const tk = await peekToken(ctx.params.token, purpose);
      if (!tk) return ctx.html(410, authPage(ctx, 'Link expired', html`<h1>This link has expired</h1><p><a href="/admin/forgot">Request a new link</a>.</p>`));
      const problems = passwordProblems(body.password, tk.email);
      if (body.password !== body.password2) problems.push('mismatch');
      if (problems.length) {
        const msg = { too_short: 'Use at least 12 characters.', too_long: 'Use at most 200 characters.', contains_email: 'Do not include your email name.', repetitive: 'Too repetitive.', mismatch: 'The passwords do not match.' };
        return ctx.html(422, setPasswordForm(ctx, purpose, tk, problems.map((p) => msg[p]).join(' ')));
      }
      const userId = await consumeTokenAndSetPassword(ctx.params.token, purpose, body.password);
      await audit({ userId, action: purpose === 'invite' ? 'invite_accepted' : 'password_reset', entity: 'user', entityId: userId, ip: ctx.ip });
      ctx.redirect('/admin/login?ok=password', 303);
    });
  }

  router.get('/admin/forgot', (ctx) => {
    ctx.html(
      200,
      authPage(
        ctx,
        'Forgot password',
        html`<h1>Reset your password</h1>
      ${ctx.query.ok ? html`<p class="flash flash--ok" role="status">If the account exists, we have emailed a reset link. It expires in 30 minutes.</p>` : ''}
      <form method="post" action="/admin/forgot" class="aform">
        <input type="hidden" name="_pre" value="${preAuthToken()}">
        ${field('Email', input('email', '', { id: 'email', type: 'email', required: true }), { id: 'email' })}
        <button class="abtn abtn--primary" type="submit">Send reset link</button>
      </form>
      <p><a href="/admin/login">Back to sign in</a></p>`,
      ),
    );
  });

  router.post('/admin/forgot', async (ctx) => {
    const body = await ctx.body();
    if (!checkPreAuthToken(body._pre) || !sameOrigin(ctx)) throw new HttpError(403, 'Forbidden', 'Expired form');
    const rl = limiter.hit(`forgot:${ctx.ip}`, 5, 15 * 60_000);
    if (rl.allowed) {
      const u = await q1('SELECT id, email FROM users WHERE lower(email) = lower($1) AND NOT disabled', [String(body.email || '').trim()]);
      if (u) {
        const token = await createUserToken(u.id, 'reset');
        const link = `${config.publicBaseUrl}/admin/reset/${token}`;
        await q("INSERT INTO outbox_jobs (kind, payload) VALUES ('user_email', $1::jsonb)", [JSON.stringify({ to: u.email, ...resetEmail(link) })]);
        await audit({ userId: u.id, action: 'reset_requested', entity: 'user', entityId: u.id, ip: ctx.ip });
      }
    }
    ctx.redirect('/admin/forgot?ok=1', 303);
  });

  // ------------------------------------------------------------ account
  router.get('/admin/account', async (ctx) => {
    if (!(await guard(ctx, null))) return;
    const u = ctx.state.user;
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Your account',
        body: html`<h1>Your account</h1>
      <p>${u.email} · role <strong>${u.role}</strong> · two-factor authentication is on.</p>
      <h2>Change password</h2>
      <form method="post" action="/admin/account/password" class="aform aform--narrow">
        ${csrfField(ctx)}
        ${field('Current password', input('current', '', { id: 'current', type: 'password', required: true }), { id: 'current' })}
        ${field('New password', input('password', '', { id: 'np', type: 'password', required: true }), { id: 'np', hint: 'At least 12 characters.' })}
        <button class="abtn abtn--primary" type="submit">Change password</button>
      </form>`,
      }),
    );
  });

  router.post('/admin/account/password', async (ctx) => {
    if (!(await guard(ctx, null))) return;
    const body = await ctx.body();
    const problems = passwordProblems(body.password, ctx.state.user.email);
    if (problems.length) return ctx.redirect(`/admin/account?err=${encodeURIComponent('New password: use at least 12 characters and avoid your email name.')}`, 303);
    const ok = await changePassword(ctx.state.user.id, body.current, body.password);
    ctx.redirect(ok ? '/admin/account?ok=password' : `/admin/account?err=${encodeURIComponent('Current password is incorrect.')}`, 303);
  });

  registerEnquiryAdmin(router, { guard });
  registerContentAdmin(router, { guard });
  registerSystemAdmin(router, { guard });
}
