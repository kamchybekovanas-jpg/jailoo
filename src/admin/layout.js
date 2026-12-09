// Back-office layout and form helpers. The back office is in English (staff tool);
// content is edited side by side in EN / RU / KY (ADM-05).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { html, raw, attrs } from '../lib/html.js';
import { LANGS, config } from '../config.js';
import { assetUrl } from '../web/assets.js';

export const ROLE_CAN = {
  content: ['owner', 'editor'],
  enquiriesWrite: ['owner', 'coordinator'],
  enquiriesRead: ['owner', 'editor', 'coordinator'],
  owner: ['owner'],
};

const NAV = [
  ['/admin', 'Dashboard', ROLE_CAN.enquiriesRead],
  ['/admin/enquiries', 'Enquiries', ROLE_CAN.enquiriesRead],
  ['/admin/customers', 'Customers', ROLE_CAN.enquiriesWrite],
  ['/admin/tours', 'Tours', ROLE_CAN.content],
  ['/admin/experiences', 'Experiences', ROLE_CAN.content],
  ['/admin/pages', 'Pages', ROLE_CAN.content],
  ['/admin/faq', 'FAQ', ROLE_CAN.content],
  ['/admin/testimonials', 'Testimonials', ROLE_CAN.content],
  ['/admin/media', 'Media', ROLE_CAN.content],
  ['/admin/translations', 'Translations', ROLE_CAN.content],
  ['/admin/settings', 'Settings', ROLE_CAN.owner],
  ['/admin/users', 'Users', ROLE_CAN.owner],
  ['/admin/audit', 'Audit log', ROLE_CAN.owner],
];

const FLASH = {
  saved: 'Saved.',
  published: 'Published. The public site shows the change within a minute.',
  restored: 'Version restored and republished.',
  deleted: 'Deleted.',
  invited: 'Invitation created.',
  uploaded: 'Image uploaded and processed.',
  status: 'Status updated.',
  password: 'Password changed.',
  reset_sent: 'If the account exists, a reset link has been sent.',
  unpublished: 'Unpublished — no longer visible on the public site.',
};

export function adminPage({ ctx, title, body, active = '', wide = false }) {
  const user = ctx.state.user;
  const csrf = ctx.state.session?.csrf_token;
  const flash = FLASH[ctx.query.ok];
  const error = ctx.query.err ? String(ctx.query.err).slice(0, 300) : null;
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} · Jailoo admin</title>
<link rel="icon" href="${assetUrl('/img/favicon.svg')}" type="image/svg+xml">
<link rel="stylesheet" href="${assetUrl('/css/admin.css')}">
<script type="module" src="${assetUrl('/js/admin.js')}"></script>
</head>
<body class="admin">
<a class="skip-link" href="#main">Skip to content</a>
${user
  ? html`<header class="admin-bar">
  <a class="admin-brand" href="/admin">JAILOO <span>admin</span></a>
  <nav aria-label="Back office"><ul>
    ${NAV.filter(([, , roles]) => roles.includes(user.role)).map(
      ([href, label]) => html`<li><a href="${href}"${attrs({ 'aria-current': active === href ? 'page' : null })}>${label}</a></li>`,
    )}
  </ul></nav>
  <div class="admin-user">
    <a href="/admin/account">${user.name || user.email}</a> <span class="role">${user.role}</span>
    <form method="post" action="/admin/logout"><input type="hidden" name="_csrf" value="${csrf}"><button type="submit" class="linklike">Sign out</button></form>
  </div>
</header>`
  : ''}
<main id="main" class="admin-main${wide ? ' is-wide' : ''}" tabindex="-1">
  ${flash ? html`<p class="flash flash--ok" role="status">${flash}</p>` : ''}
  ${error ? html`<p class="flash flash--err" role="alert">${error}</p>` : ''}
  ${body}
</main>
</body>
</html>`;
}

export const csrfField = (ctx) => html`<input type="hidden" name="_csrf" value="${ctx.state.session?.csrf_token || ''}">`;

// ---------- pre-authentication form tokens (login, invite, reset) ----------

export function preAuthToken() {
  const ts = Date.now().toString(36);
  const mac = createHmac('sha256', config.sessionSecret).update(`preauth:${ts}`).digest('base64url');
  return `${ts}.${mac}`;
}

export function checkPreAuthToken(token) {
  const [ts, mac] = String(token || '').split('.');
  if (!ts || !mac) return false;
  const expected = createHmac('sha256', config.sessionSecret).update(`preauth:${ts}`).digest('base64url');
  if (expected.length !== mac.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(mac))) return false;
  return Date.now() - parseInt(ts, 36) < 2 * 3600e3;
}

// ---------- field helpers ----------

export const field = (label, control, { hint, id } = {}) =>
  html`<div class="af">${id ? html`<label for="${id}">${label}</label>` : html`<span class="af__label">${label}</span>`}${control}${hint ? html`<p class="af__hint">${hint}</p>` : ''}</div>`;

export const input = (name, value, opts = {}) =>
  html`<input name="${name}"${attrs({ id: opts.id || null, type: opts.type || 'text', value: value ?? '', required: opts.required, min: opts.min, max: opts.max, step: opts.step, maxlength: opts.maxlength, pattern: opts.pattern, placeholder: opts.placeholder, class: opts.cls, 'aria-label': opts.label })}>`;

export const textarea = (name, value, opts = {}) =>
  html`<textarea name="${name}"${attrs({ id: opts.id || null, rows: opts.rows || 3, maxlength: opts.maxlength, class: opts.cls, 'aria-label': opts.label, lang: opts.lang })}>${value ?? ''}</textarea>`;

export const select = (name, value, options, opts = {}) =>
  html`<select name="${name}"${attrs({ id: opts.id || null, 'aria-label': opts.label, required: opts.required })}>
    ${opts.empty !== undefined ? html`<option value="">${opts.empty}</option>` : ''}
    ${options.map(([v, l]) => html`<option value="${v}"${String(v) === String(value ?? '') ? raw(' selected') : ''}>${l}</option>`)}
  </select>`;

export const checkbox = (name, checked, label, value = 'true') =>
  html`<label class="acheck"><input type="checkbox" name="${name}" value="${value}"${checked ? raw(' checked') : ''}> ${label}</label>`;

/** Side-by-side EN / RU / KY editors for translatable fields (ADM-05). */
export function i18nRows(prefix, i18n, fields, { multiline = [], labels = {}, rows = {} } = {}) {
  return html`<div class="i18n-grid">
    <div class="i18n-grid__head"><span></span>${LANGS.map((l) => html`<span class="i18n-grid__lang">${l.toUpperCase()}</span>`)}</div>
    ${fields.map(
      (f) => html`<div class="i18n-grid__row">
      <span class="i18n-grid__label">${labels[f] || f.replace(/_/g, ' ')}</span>
      ${LANGS.map((l) => {
        const v = i18n?.[l]?.[f];
        const val = Array.isArray(v) ? v.join('\n') : v;
        const missing = !val || !String(val).trim();
        const name = `${prefix}[${l}][${f}]`;
        const label = `${labels[f] || f} (${l.toUpperCase()})`;
        return multiline.includes(f)
          ? html`<textarea name="${name}" rows="${rows[f] || 3}" lang="${l}" aria-label="${label}"${missing ? raw(' class="is-missing"') : ''}>${val || ''}</textarea>`
          : html`<input name="${name}" value="${val || ''}" lang="${l}" aria-label="${label}"${missing ? raw(' class="is-missing"') : ''}>`;
      })}
    </div>`,
    )}
  </div>`;
}

export function completenessBadges(byLang) {
  return html`<span class="badges">${LANGS.map((l) =>
    byLang[l] ? html`<span class="badge badge--warn" title="${byLang[l]} missing field(s)">${l.toUpperCase()} · ${byLang[l]} missing</span>` : html`<span class="badge badge--ok">${l.toUpperCase()} ✓</span>`,
  )}</span>`;
}

export const statusBadge = (s) => html`<span class="badge badge--${s}">${s.replace(/_/g, ' ')}</span>`;

export function fmtDate(d) {
  if (!d) return '—';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bishkek', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(d));
}

export const usd = (cents) => (cents === null || cents === undefined || cents === '' ? '' : String(Math.round(Number(cents) / 100)));
