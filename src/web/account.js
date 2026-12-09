// Customer account pages: register, sign in, "My account" with the customer's enquiries.
// Plain HTML forms (work without JavaScript). Pre-sign-in forms carry an HMAC form token,
// signed-in forms carry the session's CSRF token; every POST also checks the Origin.
import { html, attrs } from '../lib/html.js';
import { t, formatDate, formatDateRange, formatUsd, monthName, formatNumber } from '../lib/i18n.js';
import { config, LANGS } from '../config.js';
import { page, breadcrumbs } from './layout.js';
import { icon } from './ui.js';
import { errorMessage } from './enquiry-form.js';
import { preAuthToken, checkPreAuthToken } from '../admin/layout.js';
import { getSettings } from '../services/settings.js';
import {
  CUSTOMER_COOKIE, AccountError, registerCustomer, authenticateCustomer, createCustomerSession, revokeCustomerSession,
  updateCustomerProfile, customerEnquiries,
} from '../services/customers.js';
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

async function shell(ctx, lang, { title, body, crumbs, noindex = true }) {
  const settings = await getSettings();
  return page({ ctx, lang, settings, title: `${title} · Jailoo`, body: html`<section class="wrap narrow account">${breadcrumbs(lang, crumbs)}${body}</section>`, noindex, pageName: 'account' });
}

function registerForm(ctx, lang, { values = {}, errors = [], next }) {
  const L = (k, p) => t(lang, k, p);
  return html`<h1 class="h1">${L('account.register_title')}</h1>
  <p class="lead">${L('account.register_lead')}</p>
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
      <input id="f-password" name="password" type="password" autocomplete="new-password" required minlength="8" maxlength="200"${inv(errors, 'password')}>
      <p class="field__hint">${L('account.password_hint')}</p>${fieldErr(lang, errors, 'password')}</div>
    <button class="btn btn--primary btn--lg" type="submit">${L('account.register_submit')}</button>
  </form>
  <p class="account-switch">${L('account.have_account')} <a href="/${lang}/account/login${next ? `?next=${encodeURIComponent(next)}` : ''}">${L('account.login_link')}</a></p>`;
}

function loginForm(ctx, lang, { email = '', error = null, next }) {
  const L = (k, p) => t(lang, k, p);
  return html`<h1 class="h1">${L('account.login_title')}</h1>
  <p class="lead">${L('account.login_lead')}</p>
  ${error ? html`<p class="form-errors" role="alert">${L(`account.error_${error}`)}</p>` : ''}
  <form class="account-form" method="post" action="/${lang}/account/login">
    <input type="hidden" name="_pre" value="${preAuthToken()}">
    <input type="hidden" name="next" value="${next || ''}">
    <div class="field"><label class="field__label" for="f-email">${L('form.email')}</label>
      <input id="f-email" name="email" type="email" autocomplete="email" required value="${email}"></div>
    <div class="field"><label class="field__label" for="f-password">${L('account.password')}</label>
      <input id="f-password" name="password" type="password" autocomplete="current-password" required></div>
    <button class="btn btn--primary btn--lg" type="submit">${L('account.login_submit')}</button>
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

function dashboard(ctx, lang, customer, enquiries, { saved, errors = [], welcome }) {
  const L = (k, p) => t(lang, k, p);
  return html`<div class="account-head">
    <div>
      <h1 class="h1">${L('account.my_title')}</h1>
      <p class="lead">${welcome ? L('account.welcome', { name: customer.name }) : L('account.hello', { name: customer.name })}</p>
    </div>
    <form method="post" action="/${lang}/account/logout"><input type="hidden" name="_csrf" value="${customer.csrf_token}"><button class="btn btn--secondary" type="submit">${L('account.logout')}</button></form>
  </div>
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
      <div class="field"><span class="field__label">${L('form.email')}</span><p>${customer.email}</p></div>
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
    ctx.html(200, await shell(ctx, lang, { title: t(lang, 'account.my_title'), crumbs: crumbs(lang, t(lang, 'account.my_title'), `/${lang}/account`), body: dashboard(ctx, lang, c, enquiries, { saved: ctx.query.saved === '1', welcome: ctx.query.welcome === '1' }) }));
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
    ctx.html(200, await shell(ctx, lang, { title: t(lang, 'account.register_title'), crumbs: crumbs(lang, t(lang, 'account.register_title'), `/${lang}/account/register`), body: registerForm(ctx, lang, { next: ctx.query.next }) }));
  });

  router.post('/:lang/account/register', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    const b = await ctx.body();
    if (!checkPreAuthToken(b._pre) || !sameOrigin(ctx)) throw new HttpError(403, 'Forbidden', 'Expired form — reload the page');
    noStore(ctx);
    const rl = limiter.hit(`register:${ctx.ip}`, 10, 60 * 60_000);
    if (!rl.allowed) return ctx.html(429, await shell(ctx, lang, { title: t(lang, 'account.register_title'), crumbs: crumbs(lang, t(lang, 'account.register_title'), `/${lang}/account/register`), body: html`<p class="form-errors" role="alert">${t(lang, 'form.error_rate')}</p>` }));
    try {
      const c = await registerCustomer({ ...b, language: lang });
      setCustomerCookie(ctx, await createCustomerSession(c.id));
      const next = safeNext(lang, b.next);
      ctx.redirect(next === `/${lang}/account` ? `/${lang}/account?welcome=1` : next, 303);
    } catch (err) {
      if (!(err instanceof AccountError)) throw err;
      ctx.html(422, await shell(ctx, lang, { title: t(lang, 'account.register_title'), crumbs: crumbs(lang, t(lang, 'account.register_title'), `/${lang}/account/register`), body: registerForm(ctx, lang, { values: b, errors: err.errors, next: b.next }) }));
    }
  });

  router.get('/:lang/account/login', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    if (ctx.state.customer) return ctx.redirect(safeNext(lang, ctx.query.next), 303);
    noStore(ctx);
    ctx.html(200, await shell(ctx, lang, { title: t(lang, 'account.login_title'), crumbs: crumbs(lang, t(lang, 'account.login_title'), `/${lang}/account/login`), body: loginForm(ctx, lang, { next: ctx.query.next }) }));
  });

  router.post('/:lang/account/login', async (ctx) => {
    if (!isLang(ctx)) return null;
    const { lang } = ctx.params;
    const b = await ctx.body();
    if (!checkPreAuthToken(b._pre) || !sameOrigin(ctx)) throw new HttpError(403, 'Forbidden', 'Expired form — reload the page');
    noStore(ctx);
    const render = async (status, error) => ctx.html(status, await shell(ctx, lang, { title: t(lang, 'account.login_title'), crumbs: crumbs(lang, t(lang, 'account.login_title'), `/${lang}/account/login`), body: loginForm(ctx, lang, { email: b.email || '', error, next: b.next }) }));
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

  router.post('/:lang/account/logout', async (ctx) => {
    if (!isLang(ctx)) return null;
    const b = await ctx.body();
    if (ctx.state.customer && b._csrf === ctx.state.customer.csrf_token && sameOrigin(ctx)) await revokeCustomerSession(ctx.cookies[CUSTOMER_COOKIE]);
    clearCustomerCookie(ctx);
    ctx.redirect(`/${ctx.params.lang}/`, 303);
  });

}
