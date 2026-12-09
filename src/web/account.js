// Customer account pages: register, sign in, "My account" with the customer's enquiries.
// Plain HTML forms (work without JavaScript). Pre-sign-in forms carry an HMAC form token,
// signed-in forms carry the session's CSRF token; every POST also checks the Origin.
import { html, attrs, raw } from '../lib/html.js';
import { t, formatDate, formatDateRange, formatUsd, monthName, formatNumber } from '../lib/i18n.js';
import { config, LANGS } from '../config.js';
import { page, breadcrumbs } from './layout.js';
import { icon, picture } from './ui.js';
import { getCatalogue } from '../services/catalogue.js';
import { errorMessage } from './enquiry-form.js';
import { preAuthToken, checkPreAuthToken } from '../admin/layout.js';
import { getSettings } from '../services/settings.js';
import {
  CUSTOMER_COOKIE, AccountError, registerCustomer, authenticateCustomer, createCustomerSession, revokeCustomerSession,
  updateCustomerProfile, customerEnquiries, useCustomerToken, markEmailVerified, resetCustomerPassword, findCustomerByEmail,
} from '../services/customers.js';
import { sendVerification, sendPasswordReset } from '../services/customer-mail.js';
import { HttpError } from '../lib/http/core.js';

const cookieOpts = (maxAge) => ({ httpOnly: true, secure: config.isProd, sameSite: 'Lax', path: '/', maxAge });

export function sameOrigin(ctx) {
  const origin = ctx.headers.origin || (ctx.headers.referer ? (() => { try { return new URL(ctx.headers.referer).origin; } catch { return null; } })() : null);
  if (!origin) return false;
  try {
    const o = new URL(origin);
    return o.host === new URL(config.publicBaseUrl).host || o.host === (ctx.headers['x-forwarded-host'] || ctx.headers.host);
  } catch {
    return false;
  }
}

export function setCustomerCookie(ctx, session) {
  ctx.cookie(CUSTOMER_COOKIE, session.token, cookieOpts(session.maxAge));
}
export function clearCustomerCookie(ctx) {
  ctx.cookie(CUSTOMER_COOKIE, '', cookieOpts(0));
}

const safeNext = (lang, next) => (typeof next === 'string' && new RegExp(`^/${lang}/[a-z0-9\\-/?=&%._]*$`, 'i').test(next) && !next.startsWith('//') ? next : `/${lang}/account`);

function fieldErr(lang, errors, f) {
  const e = errors.find((x) => x.field === f);
  if (!e) return '';
  const msg = e.keyword === 'taken' ? t(lang, 'account.email_taken') : e.keyword === 'minLength' && f === 'password' ? t(lang, 'account.password_short') : errorMessage(lang, e);
  return html`<p class="field__error" id="err-${f}">${msg}</p>`;
}
const inv = (errors, f) => attrs({ 'aria-invalid': errors.some((e) => e.field === f) ? 'true' : null, 'aria-describedby': errors.some((e) => e.field === f) ? `err-${f}` : null });

async function shell(ctx, lang, { title, body, crumbs, noindex = true, auth = null }) {
  const settings = await getSettings();
  if (auth) {
    return page({ ctx, lang, settings, title: `${title} · Jailoo`, body: await authLayout(ctx, lang, auth, body), noindex, pageName: 'auth', scripts: ['/js/account.js'] });
  }
  return page({ ctx, lang, settings, title: `${title} · Jailoo`, body: html`<section class="wrap narrow account">${breadcrumbs(lang, crumbs)}${body}</section>`, noindex, pageName: 'account' });
}

/** Sign-in / registration window: photo panel + form card, tabs to switch between the two. */
async function authLayout(ctx, lang, auth, body) {
  const L = (k, p) => t(lang, k, p);
  const cat = await getCatalogue();
  const photo = cat.tours[2]?.hero || cat.tours[0]?.hero;
  const next = typeof ctx.query.next === 'string' ? ctx.query.next : '';
  const q = next ? `?next=${encodeURIComponent(next)}` : '';
  const tabs = auth === 'login' || auth === 'register'
    ? html`<nav class="auth-tabs" aria-label="${L('account.tabs_label')}">
        <a href="/${lang}/account/login${q}"${attrs({ 'aria-current': auth === 'login' ? 'page' : null })}>${L('account.login_link')}</a>
        <a href="/${lang}/account/register${q}"${attrs({ 'aria-current': auth === 'register' ? 'page' : null })}>${L('account.register_link')}</a>
      </nav>`
    : '';
  return html`<section class="auth">
    <div class="auth__card">
      <aside class="auth__visual" aria-hidden="true">
        ${photo ? picture(photo, lang, { sizes: '(min-width: 960px) 520px, 1px' }) : ''}
        <div class="auth__visual-text">
          <p class="auth__brand">JAILOO</p>
          <p class="auth__claim">${L('account.side_title')}</p>
          <ul class="auth__points">
            ${['side_1', 'side_2', 'side_3'].map((k) => html`<li>${icon('check', { size: 18 })}<span>${L(`account.${k}`)}</span></li>`)}
          </ul>
        </div>
      </aside>
      <div class="auth__panel">
        ${tabs}
        ${body}
        <p class="auth-privacy small muted">${L('account.privacy_note')} <a href="/${lang}/privacy">${L('account.privacy_link')}</a>${L('account.privacy_note_after')}.</p>
      </div>
    </div>
  </section>`;
}

// Google's standard "G" mark (required by Google's sign-in branding guidelines).
const GOOGLE_G = '<svg class="btn-google__g" width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

const googleBlock = (lang, next) => html`<a class="btn-google" href="/${lang}/account/google${next ? `?next=${encodeURIComponent(next)}` : ''}">${raw(GOOGLE_G)}<span>${t(lang, 'account.google_continue')}</span></a>
  <p class="auth-divider"><span>${t(lang, 'account.or_divider')}</span></p>`;

const passwordInput = (lang, { id = 'f-password', autocomplete, minlength, invalid = '' }) =>
  html`<div class="pw">
    <input id="${id}" name="password" type="password" autocomplete="${autocomplete}" required${minlength ? raw(` minlength="${minlength}" maxlength="200"`) : ''}${invalid}>
    <button class="pw__toggle" type="button" hidden data-pw-toggle data-show="${t(lang, 'account.show_password')}" data-hide="${t(lang, 'account.hide_password')}" aria-label="${t(lang, 'account.show_password')}" aria-controls="${id}" aria-pressed="false">${icon('eye', { size: 20 })}</button>
  </div>`;

function registerForm(ctx, lang, { values = {}, errors = [], next }) {
  const L = (k, p) => t(lang, k, p);
  return html`<h1 class="h1">${L('account.register_title')}</h1>
  <p class="lead">${L('account.register_lead')}</p>
  ${googleBlock(lang, next)}
  ${errors.length ? html`<div class="form-errors" role="alert" tabindex="-1" data-error-summary><p><strong>${L('form.errors_title', { count: errors.length })}</strong></p></div>` : ''}
  <form class="account-form" method="post" action="/${lang}/account/register" novalidate>
    <input type="hidden" name="_pre" value="${preAuthToken()}">
    <input type="hidden" name="next" value="${next || ''}">
    <div class="field"><label class="field__label" for="f-name">${L('form.name')}</label>
      <input id="f-name" name="name" type="text" autocomplete="name" required maxlength="120" value="${values.name || ''}"${inv(errors, 'name')}>${fieldErr(lang, errors, 'name')}</div>
    <div class="field"><label class="field__label" for="f-email">${L('form.email')}</label>
      <input id="f-email" name="email" type="email" autocomplete="email" required maxlength="200" value="${values.email || ''}"${inv(errors, 'email')}>${fieldErr(lang, errors, 'email')}</div>
    <div class="field"><label class="field__label" for="f-phone">${L('form.phone')} <span class="muted small">(${L('common.optional')})</span></label>
      <input id="f-phone" name="phone" type="tel" autocomplete="tel" maxlength="32" placeholder="+" value="${values.phone || ''}"${inv(errors, 'phone')}>
      <p class="field__hint">${L('form.phone_hint')}</p>${fieldErr(lang, errors, 'phone')}</div>
    <div class="field"><label class="field__label" for="f-password">${L('account.password')}</label>
      ${passwordInput(lang, { autocomplete: 'new-password', minlength: 8, invalid: inv(errors, 'password') })}
      <p class="field__hint">${L('account.password_hint')}</p>${fieldErr(lang, errors, 'password')}</div>
    <button class="btn btn--primary btn--lg btn--block" type="submit">${L('account.register_submit')}</button>
  </form>
  <p class="account-switch">${L('account.have_account')} <a href="/${lang}/account/login${next ? `?next=${encodeURIComponent(next)}` : ''}">${L('account.login_link')}</a></p>`;
}

function loginForm(ctx, lang, { email = '', error = null, next }) {
  const L = (k, p) => t(lang, k, p);
  return html`<h1 class="h1">${L('account.login_title')}</h1>
  <p class="lead">${L('account.login_lead')}</p>
  ${googleBlock(lang, next)}
  ${error ? html`<p class="form-errors" role="alert">${L(`account.error_${error}`)}</p>` : ''}
  <form class="account-form" method="post" action="/${lang}/account/login">
    <input type="hidden" name="_pre" value="${preAuthToken()}">
    <input type="hidden" name="next" value="${next || ''}">
    <div class="field"><label class="field__label" for="f-email">${L('form.email')}</label>
      <input id="f-email" name="email" type="email" autocomplete="email" required value="${email}"></div>
    <div class="field"><label class="field__label" for="f-password">${L('account.password')}</label>
      ${passwordInput(lang, { autocomplete: 'current-password' })}
      <p class="field__hint auth-forgot"><a href="/${lang}/account/forgot">${L('account.forgot_link')}</a></p></div>
    <button class="btn btn--primary btn--lg btn--block" type="submit">${L('account.login_submit')}</button>
  </form>
  <p class="account-switch">${L('account.no_account')} <a href="/${lang}/account/register${next ? `?next=${encodeURIComponent(next)}` : ''}">${L('account.register_link')}</a></p>`;
}

function enquiryCard(lang, e) {
  const L = (k, p) => t(lang, k, p);
  const what = e.tour_title || e.experience_title || L(`form.type_${e.type}`);
  let when = '';
  if (e.departure_start) when = formatDateRange(lang, e.departure_start, e.departure_end);
  else if (e.preferred_month) {
    const [y, m] = e.preferred_month.split('-').map(Number);
    when = `${monthName(lang, m)} ${y}`;
  }
  const est = e.estimate_snapshot;
  return html`<li class="enq-card">
    <div class="enq-card__head">
      <span class="enq-card__ref num">${e.reference}</span>
      <span class="badge badge--st-${e.status}">${L(`account.status_${e.status}`)}</span>
    </div>
    <p class="enq-card__what">${e.tour_slug ? html`<a href="/${lang}/tours/${e.tour_slug}">${what}</a>` : what}</p>
    <dl class="enq-card__facts small">
      <div><dt>${L('account.sent')}</dt><dd>${formatDate(lang, e.created_at)}</dd></div>
      ${when ? html`<div><dt>${L('form.month')}</dt><dd>${when}</dd></div>` : ''}
      ${e.travellers ? html`<div><dt>${L('form.travellers')}</dt><dd>${formatNumber(lang, e.travellers)}${e.single_rooms ? ` · ${L('form.single_rooms')}: ${e.single_rooms}` : ''}</dd></div>` : ''}
      ${est && !est.custom_quote && est.total_cents != null ? html`<div><dt>${L('email.ack.estimate')}</dt><dd>${formatUsd(lang, est.total_cents)}</dd></div>` : ''}
    </dl>
    ${e.message ? html`<p class="enq-card__msg small muted">${e.message}</p>` : ''}
  </li>`;
}

function dashboard(ctx, lang, customer, enquiries, { saved, errors = [], welcome, flash }) {
  const L = (k, p) => t(lang, k, p);
  const notices = {
    verified: ['ok', L('account.verified_ok')],
    sent: ['ok', L('account.verify_sent', { email: customer.email })],
    wait: ['warn', L('account.verify_wait')],
    reset: ['ok', L('account.reset_done')],
  };
  const n = notices[flash];
  return html`<div class="account-head">
    <div>
      <h1 class="h1">${L('account.my_title')}</h1>
      <p class="lead">${welcome ? L('account.welcome', { name: customer.name }) : L('account.hello', { name: customer.name })}</p>
    </div>
    <form method="post" action="/${lang}/account/logout"><input type="hidden" name="_csrf" value="${customer.csrf_token}"><button class="btn btn--secondary" type="submit">${L('account.logout')}</button></form>
  </div>
  ${n ? html`<p class="notice${n[0] === 'warn' ? ' notice--warn' : ''}" role="status">${icon('check', { size: 20 })} <span>${n[1]}</span></p>` : ''}
  ${!customer.email_verified_at
    ? html`<div class="notice notice--warn verify-banner" role="status">${icon('mail', { size: 20 })}
      <div><p><strong>${L('account.verify_banner', { email: customer.email })}</strong></p>
      <form method="post" action="/${lang}/account/verify/resend" class="inline-form"><input type="hidden" name="_csrf" value="${customer.csrf_token}">${L('account.verify_spam')} <button class="linklike" type="submit">${L('account.verify_resend')}</button>.</form></div></div>`
    : ''}
  <section class="account-section" aria-labelledby="h-enq">
    <div class="account-section__head"><h2 id="h-enq" class="h2">${L('account.my_enquiries')}</h2><a class="btn btn--primary" href="/${lang}/plan-your-trip">${L('account.new_enquiry')}</a></div>
    ${enquiries.length
      ? html`<ul class="enq-list">${enquiries.map((e) => enquiryCard(lang, e))}</ul>`
      : html`<div class="empty"><p>${L('account.no_enquiries')}</p><p><a class="btn btn--primary" href="/${lang}/tours">${L('common.explore_tours')}</a></p></div>`}
  </section>
  <section class="account-section" aria-labelledby="h-profile">
    <h2 id="h-profile" class="h2">${L('account.profile')}</h2>
    ${saved ? html`<p class="notice" role="status">${icon('check', { size: 20 })} ${L('account.saved')}</p>` : ''}
    <form class="account-form" method="post" action="/${lang}/account" novalidate>
      <input type="hidden" name="_csrf" value="${customer.csrf_token}">
      <div class="field"><span class="field__label">${L('form.email')}</span><p class="email-line">${customer.email} ${customer.email_verified_at ? html`<span class="badge badge--st-won">${icon('check', { size: 14 })} ${L('account.email_confirmed')}</span>` : html`<span class="badge badge--st-contacted">${L('account.email_unconfirmed')}</span>`}</p></div>
      ${customer.google_sub ? html`<p class="small muted google-linked">${raw(GOOGLE_G)} ${L('account.google_linked')}</p>` : ''}
      <div class="field"><label class="field__label" for="f-name">${L('form.name')}</label>
        <input id="f-name" name="name" type="text" required maxlength="120" value="${customer.name}"${inv(errors, 'name')}>${fieldErr(lang, errors, 'name')}</div>
      <div class="field"><label class="field__label" for="f-phone">${L('form.phone')} <span class="muted small">(${L('common.optional')})</span></label>
        <input id="f-phone" name="phone" type="tel" maxlength="32" placeholder="+" value="${customer.phone || ''}"${inv(errors, 'phone')}>${fieldErr(lang, errors, 'phone')}</div>
      <div class="field"><label class="field__label" for="f-language">${L('account.language')}</label>
        <select id="f-language" name="language">${LANGS.map((l) => html`<option value="${l}"${attrs({ selected: customer.language === l })}>${t(l, `lang.${l}`)}</option>`)}</select></div>
      <button class="btn btn--secondary" type="submit">${L('account.save')}</button>
    </form>
  </section>`;
}

function messageBlock(lang, kind, text, action) {
  return html`<div class="message-block message-block--${kind}">
    <span class="message-block__icon">${icon(kind === 'ok' ? 'check' : 'mail', { size: 32 })}</span>
    <h1 class="h2">${text}</h1>
    ${action ? html`<p>${action}</p>` : ''}
  </div>`;
}

export function registerAccountRoutes(router, { limiter }) {
  const crumbs = (lang, name, href) => [
    { name: t(lang, 'nav.home'), href: `/${lang}/` },
    { name, href },
  ];
  const isLang = (ctx) => LANGS.includes(ctx.params.lang);
  const noStore = (ctx) => ctx.header('cache-control', 'private, no-store');

  router.get('/:lang/account', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    const c = ctx.state.customer;
    if (!c) return ctx.redirect(`/${lang}/account/login`, 303);
    noStore(ctx);
    const enquiries = await customerEnquiries(c.id, lang);
    ctx.html(200, await shell(ctx, lang, { title: t(lang, 'account.my_title'), crumbs: crumbs(lang, t(lang, 'account.my_title'), `/${lang}/account`), body: dashboard(ctx, lang, c, enquiries, { saved: ctx.query.saved === '1', welcome: ctx.query.welcome === '1', flash: ['verified', 'sent', 'wait', 'reset'].find((k) => ctx.query[k] === '1') }) }));
  });

  router.post('/:lang/account', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    const c = ctx.state.customer;
    const b = await ctx.body();
    if (!c) return ctx.redirect(`/${lang}/account/login`, 303);
    if (!sameOrigin(ctx) || b._csrf !== c.csrf_token) throw new HttpError(403, 'Forbidden', 'Expired form — reload the page');
    try {
      const updated = await updateCustomerProfile(c.id, b);
      return ctx.redirect(`/${updated.language || lang}/account?saved=1`, 303);
    } catch (err) {
      if (!(err instanceof AccountError)) throw err;
      noStore(ctx);
      const enquiries = await customerEnquiries(c.id, lang);
      ctx.html(422, await shell(ctx, lang, { title: t(lang, 'account.my_title'), crumbs: crumbs(lang, t(lang, 'account.my_title'), `/${lang}/account`), body: dashboard(ctx, lang, { ...c, name: b.name ?? c.name, phone: b.phone ?? c.phone }, enquiries, { errors: err.errors }) }));
    }
  });

  router.get('/:lang/account/register', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    if (ctx.state.customer) return ctx.redirect(`/${lang}/account`, 303);
    noStore(ctx);
    ctx.html(200, await shell(ctx, lang, { title: t(lang, 'account.register_title'), auth: 'register', crumbs: crumbs(lang, t(lang, 'account.register_title'), `/${lang}/account/register`), body: registerForm(ctx, lang, { next: ctx.query.next }) }));
  });

  router.post('/:lang/account/register', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    const b = await ctx.body();
    if (!checkPreAuthToken(b._pre) || !sameOrigin(ctx)) throw new HttpError(403, 'Forbidden', 'Expired form — reload the page');
    noStore(ctx);
    const rl = limiter.hit(`register:${ctx.ip}`, 10, 60 * 60_000);
    if (!rl.allowed) return ctx.html(429, await shell(ctx, lang, { title: t(lang, 'account.register_title'), auth: 'register', crumbs: crumbs(lang, t(lang, 'account.register_title'), `/${lang}/account/register`), body: html`<p class="form-errors" role="alert">${t(lang, 'form.error_rate')}</p>` }));
    try {
      const c = await registerCustomer({ ...b, language: lang });
      setCustomerCookie(ctx, await createCustomerSession(c.id));
      await sendVerification(c, lang);
      const next = safeNext(lang, b.next);
      ctx.redirect(next === `/${lang}/account` ? `/${lang}/account?welcome=1` : next, 303);
    } catch (err) {
      if (!(err instanceof AccountError)) throw err;
      ctx.html(422, await shell(ctx, lang, { title: t(lang, 'account.register_title'), auth: 'register', crumbs: crumbs(lang, t(lang, 'account.register_title'), `/${lang}/account/register`), body: registerForm(ctx, lang, { values: b, errors: err.errors, next: b.next }) }));
    }
  });

  router.get('/:lang/account/login', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    if (ctx.state.customer) return ctx.redirect(safeNext(lang, ctx.query.next), 303);
    noStore(ctx);
    const error = ['google', 'google_cancelled', 'google_email', 'google_unavailable'].includes(ctx.query.error) ? ctx.query.error : null;
    ctx.html(200, await shell(ctx, lang, { title: t(lang, 'account.login_title'), auth: 'login', crumbs: crumbs(lang, t(lang, 'account.login_title'), `/${lang}/account/login`), body: loginForm(ctx, lang, { next: ctx.query.next, error }) }));
  });

  router.post('/:lang/account/login', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    const b = await ctx.body();
    if (!checkPreAuthToken(b._pre) || !sameOrigin(ctx)) throw new HttpError(403, 'Forbidden', 'Expired form — reload the page');
    noStore(ctx);
    const render = async (status, error) => ctx.html(status, await shell(ctx, lang, { title: t(lang, 'account.login_title'), auth: 'login', crumbs: crumbs(lang, t(lang, 'account.login_title'), `/${lang}/account/login`), body: loginForm(ctx, lang, { email: b.email || '', error, next: b.next }) }));
    const rl = limiter.hit(`clogin:${ctx.ip}`, 10, 15 * 60_000);
    if (!rl.allowed) return render(429, 'rate');
    try {
      const c = await authenticateCustomer(b.email, b.password);
      setCustomerCookie(ctx, await createCustomerSession(c.id));
      ctx.redirect(safeNext(lang, b.next), 303);
    } catch (err) {
      if (!(err instanceof AccountError)) throw err;
      return render(err.status === 423 ? 423 : 401, err.reason);
    }
  });

  // ---------- e-mail confirmation ----------
  router.get('/:lang/account/verify/:token', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    noStore(ctx);
    ctx.header('referrer-policy', 'no-referrer');
    const c = await useCustomerToken(ctx.params.token, 'verify');
    if (c) {
      await markEmailVerified(c.id);
      if (ctx.state.customer?.id === c.id) return ctx.redirect(`/${lang}/account?verified=1`, 303);
      return ctx.html(200, await shell(ctx, lang, { title: t(lang, 'account.verified_ok'), auth: true, crumbs: crumbs(lang, t(lang, 'account.login_title'), `/${lang}/account/login`), body: messageBlock(lang, 'ok', t(lang, 'account.verified_ok'), html`<a class="btn btn--primary" href="/${lang}/account/login">${t(lang, 'account.login_submit')}</a>`) }));
    }
    ctx.html(410, await shell(ctx, lang, { title: t(lang, 'account.verify_invalid'), auth: true, crumbs: crumbs(lang, t(lang, 'account.my_title'), `/${lang}/account`), body: messageBlock(lang, 'warn', t(lang, 'account.verify_invalid'), html`<a class="btn btn--primary" href="/${lang}/account">${t(lang, 'account.my_title')}</a>`) }));
  });

  router.post('/:lang/account/verify/resend', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    const c = ctx.state.customer;
    const b = await ctx.body();
    if (!c) return ctx.redirect(`/${lang}/account/login`, 303);
    if (!sameOrigin(ctx) || b._csrf !== c.csrf_token) throw new HttpError(403, 'Forbidden', 'Expired form — reload the page');
    if (c.email_verified_at) return ctx.redirect(`/${lang}/account?verified=1`, 303);
    const quick = limiter.hit(`verify1:${c.id}`, 1, 60_000);
    const hourly = quick.allowed ? limiter.hit(`verifyh:${c.id}`, 5, 60 * 60_000) : quick;
    if (!hourly.allowed) return ctx.redirect(`/${lang}/account?wait=1`, 303);
    await sendVerification(c, lang);
    ctx.redirect(`/${lang}/account?sent=1`, 303);
  });

  // ---------- forgotten password ----------
  const forgotForm = (lang, { email = '', sent = false } = {}) => {
    const L = (k, p) => t(lang, k, p);
    return html`<h1 class="h1">${L('account.forgot_title')}</h1>
    ${sent
      ? html`<p class="notice" role="status">${icon('mail', { size: 20 })} <span>${L('account.forgot_sent')}</span></p><p class="account-switch"><a href="/${lang}/account/login">${L('account.back_to_login')}</a></p>`
      : html`<p class="lead">${L('account.forgot_lead')}</p>
    <form class="account-form" method="post" action="/${lang}/account/forgot">
      <input type="hidden" name="_pre" value="${preAuthToken()}">
      <div class="field"><label class="field__label" for="f-email">${L('form.email')}</label>
        <input id="f-email" name="email" type="email" autocomplete="email" required value="${email}"></div>
      <button class="btn btn--primary btn--lg btn--block" type="submit">${L('account.forgot_submit')}</button>
    </form>
    <p class="account-switch"><a href="/${lang}/account/login">${L('account.back_to_login')}</a></p>`}`;
  };

  router.get('/:lang/account/forgot', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    noStore(ctx);
    ctx.html(200, await shell(ctx, lang, { title: t(lang, 'account.forgot_title'), auth: true, crumbs: crumbs(lang, t(lang, 'account.forgot_title'), `/${lang}/account/forgot`), body: forgotForm(lang) }));
  });

  router.post('/:lang/account/forgot', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    const b = await ctx.body();
    if (!checkPreAuthToken(b._pre) || !sameOrigin(ctx)) throw new HttpError(403, 'Forbidden', 'Expired form — reload the page');
    noStore(ctx);
    const rl = limiter.hit(`cforgot:${ctx.ip}`, 5, 15 * 60_000);
    if (rl.allowed) {
      const c = await findCustomerByEmail(b.email);
      if (c && limiter.hit(`cforgot-acct:${c.id}`, 3, 60 * 60_000).allowed) await sendPasswordReset(c, lang);
    }
    // Same answer whether or not the account exists.
    ctx.html(200, await shell(ctx, lang, { title: t(lang, 'account.forgot_title'), auth: true, crumbs: crumbs(lang, t(lang, 'account.forgot_title'), `/${lang}/account/forgot`), body: forgotForm(lang, { sent: true }) }));
  });

  const resetForm = (lang, token, c, errors = []) => {
    const L = (k, p) => t(lang, k, p);
    return html`<h1 class="h1">${L('account.reset_title')}</h1>
    <p class="lead">${L('account.reset_lead', { email: c.email })}</p>
    <form class="account-form" method="post" action="/${lang}/account/reset/${token}" novalidate>
      <input type="hidden" name="_pre" value="${preAuthToken()}">
      <div class="field"><label class="field__label" for="f-password">${L('account.new_password')}</label>
        ${passwordInput(lang, { autocomplete: 'new-password', minlength: 8, invalid: inv(errors, 'password') })}
        <p class="field__hint">${L('account.password_hint')}</p>${fieldErr(lang, errors, 'password')}</div>
      <button class="btn btn--primary btn--lg btn--block" type="submit">${L('account.reset_submit')}</button>
    </form>`;
  };
  const resetInvalid = async (ctx, lang) =>
    ctx.html(410, await shell(ctx, lang, { title: t(lang, 'account.reset_title'), auth: true, crumbs: crumbs(lang, t(lang, 'account.forgot_title'), `/${lang}/account/forgot`), body: messageBlock(lang, 'warn', t(lang, 'account.reset_invalid'), html`<a class="btn btn--primary" href="/${lang}/account/forgot">${t(lang, 'account.forgot_submit')}</a>`) }));

  router.get('/:lang/account/reset/:token', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    noStore(ctx);
    ctx.header('referrer-policy', 'no-referrer');
    const c = await useCustomerToken(ctx.params.token, 'reset', { consume: false });
    if (!c) return resetInvalid(ctx, lang);
    ctx.html(200, await shell(ctx, lang, { title: t(lang, 'account.reset_title'), auth: true, crumbs: crumbs(lang, t(lang, 'account.reset_title'), ctx.path), body: resetForm(lang, ctx.params.token, c) }));
  });

  router.post('/:lang/account/reset/:token', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    const b = await ctx.body();
    if (!checkPreAuthToken(b._pre) || !sameOrigin(ctx)) throw new HttpError(403, 'Forbidden', 'Expired form — reload the page');
    noStore(ctx);
    ctx.header('referrer-policy', 'no-referrer');
    const peek = await useCustomerToken(ctx.params.token, 'reset', { consume: false });
    if (!peek) return resetInvalid(ctx, lang);
    if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 200) {
      const errors = [{ field: 'password', keyword: b.password ? 'minLength' : 'required', params: { limit: 8 } }];
      return ctx.html(422, await shell(ctx, lang, { title: t(lang, 'account.reset_title'), auth: true, crumbs: crumbs(lang, t(lang, 'account.reset_title'), ctx.path), body: resetForm(lang, ctx.params.token, peek, errors) }));
    }
    const c = await useCustomerToken(ctx.params.token, 'reset');
    if (!c) return resetInvalid(ctx, lang);
    await resetCustomerPassword(c.id, b.password);
    setCustomerCookie(ctx, await createCustomerSession(c.id));
    ctx.redirect(`/${lang}/account?reset=1`, 303);
  });

  // Privacy policy (linked from the sign-in window and from Google's consent screen).
  router.get('/:lang/privacy', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    const settings = await getSettings();
    const email = config.email.staffTo || settings.contact_email;
    const L = (k, p) => t(lang, k, p);
    ctx.header('cache-control', 'public, max-age=300');
    const body = html`<h1 class="h1">${L('account.privacy_title')}</h1>
      <div class="prose privacy">${[1, 2, 3, 4, 5].map((i) => html`<p>${L(`account.privacy_p${i}`, { email })}</p>`)}</div>`;
    ctx.html(200, await shell(ctx, lang, { title: L('account.privacy_title'), crumbs: crumbs(lang, L('account.privacy_title'), `/${lang}/privacy`), body, noindex: false }));
  });

  router.post('/:lang/account/logout', async (ctx) => {
    if (!isLang(ctx)) return null;
    const b = await ctx.body();
    if (ctx.state.customer && b._csrf === ctx.state.customer.csrf_token && sameOrigin(ctx)) await revokeCustomerSession(ctx.cookies[CUSTOMER_COOKIE]);
    clearCustomerCookie(ctx);
    ctx.redirect(`/${ctx.params.lang}/`, 303);
  });

}
