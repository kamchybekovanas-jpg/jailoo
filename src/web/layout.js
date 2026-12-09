// Public page layout: <head> with SEO (canonical, hreflang, OG), header, footer.
import { html, raw, attrs, jsonScript } from '../lib/html.js';
import { t } from '../lib/i18n.js';
import { LANGS, config } from '../config.js';
import { icon, assetUrl } from './ui.js';

const NAV = [
  ['tours', 'nav.tours'],
  ['experiences', 'nav.experiences'],
  ['partners', 'nav.partners'],
  ['about', 'nav.about'],
];

/** Path without the language prefix: "/en/tours/x" → "/tours/x" */
export const stripLang = (p) => p.replace(/^\/(en|ru|ky)(?=\/|$)/, '') || '/';
export const langPath = (lang, rest) => `/${lang}${rest === '/' ? '/' : rest}`;

export function alternates(ctx) {
  const rest = stripLang(ctx.path);
  return LANGS.map((l) => ({ lang: l, href: `${config.publicBaseUrl}${langPath(l, rest)}` }));
}

function langSwitcher(ctx, lang) {
  const rest = stripLang(ctx.path);
  const qs = ctx.url.search;
  return html`<nav class="lang" aria-label="${t(lang, 'lang.switcher_label')}">
    <ul>
      ${LANGS.map(
        (l) => html`<li><a href="${langPath(l, rest)}${qs}" hreflang="${l}" lang="${l}"${attrs({ 'aria-current': l === lang ? 'true' : null })} data-lang-switch="${l}" data-lang-from="${lang}"
          ><span aria-hidden="true">${l.toUpperCase()}</span><span class="sr-only">${t(l, `lang.${l}`)}</span></a></li>`,
      )}
    </ul>
  </nav>`;
}

export function header(ctx, lang, { overHero = false } = {}) {
  const section = stripLang(ctx.path).split('/')[1] || '';
  return html`<header class="site-header${overHero ? ' is-over-hero' : ''}" data-header>
    <div class="site-header__inner wrap">
      <a class="wordmark" href="/${lang}/" aria-label="Jailoo — ${t(lang, 'nav.home')}">
        <span class="wordmark__name">JAILOO</span>
        <span class="wordmark__desc">${t(lang, 'brand.descriptor')}</span>
      </a>
      <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" data-nav-open>
        ${icon('menu')}<span>${t(lang, 'nav.menu')}</span>
      </button>
      <div class="site-nav" id="site-nav" data-nav>
        <button class="nav-close" type="button" data-nav-close>${icon('close', { label: t(lang, 'nav.close') })}</button>
        <nav aria-label="${t(lang, 'nav.main')}">
          <ul class="site-nav__list">
            ${NAV.map(
              ([slug, key]) => html`<li><a href="/${lang}/${slug}"${attrs({ 'aria-current': section === slug ? 'page' : null })}>${t(lang, key)}</a></li>`,
            )}
          </ul>
        </nav>
        ${langSwitcher(ctx, lang)}
        <a class="site-nav__account" href="/${lang}/account"${attrs({ 'aria-current': section === 'account' ? 'page' : null })}>${icon('user', { size: 22 })}<span>${t(lang, 'nav.account')}</span></a>
        <a class="btn btn--primary site-nav__cta" href="/${lang}/plan-your-trip"${attrs({ 'aria-current': section === 'plan-your-trip' ? 'page' : null })}>${t(lang, 'nav.plan')}</a>
      </div>
    </div>
  </header>`;
}

export function footer(ctx, lang, settings) {
  const wa = settings.whatsapp ? `https://wa.me/${settings.whatsapp}` : null;
  const tg = settings.telegram_username ? `https://t.me/${settings.telegram_username}` : null;
  return html`<footer class="site-footer">
    <div class="wrap site-footer__grid">
      <div>
        <p class="wordmark wordmark--footer"><span class="wordmark__name">JAILOO</span><span class="wordmark__desc">${t(lang, 'brand.descriptor')}</span></p>
        <p class="small">${settings.address}</p>
      </div>
      <div>
        <h2 class="label">${t(lang, 'footer.contact')}</h2>
        <ul class="footer-list">
          ${wa ? html`<li><a href="${wa}" data-contact="whatsapp" rel="noopener">${icon('chat', { size: 18 })} ${t(lang, 'common.whatsapp')}</a></li>` : ''}
          ${tg ? html`<li><a href="${tg}" data-contact="telegram" rel="noopener">${icon('send', { size: 18 })} ${t(lang, 'common.telegram')}</a></li>` : ''}
          <li><a href="tel:${settings.phone.replace(/[^\d+]/g, '')}" data-contact="phone">${icon('phone', { size: 18 })} ${settings.phone}</a></li>
          <li><a href="mailto:${settings.contact_email}" data-contact="email">${icon('mail', { size: 18 })} ${settings.contact_email}</a></li>
          ${settings.instagram_url ? html`<li><a href="${settings.instagram_url}" rel="noopener" data-contact="instagram">${icon('camera', { size: 18 })} ${t(lang, 'common.instagram')}</a></li>` : ''}
        </ul>
      </div>
      <div>
        <h2 class="label">${t(lang, 'footer.legal')}</h2>
        <ul class="footer-list">
          <li><a href="/${lang}/tours">${t(lang, 'nav.tours')}</a></li>
          <li><a href="/${lang}/experiences">${t(lang, 'nav.experiences')}</a></li>
          <li><a href="/${lang}/about">${t(lang, 'nav.about')}</a></li>
          <li><a href="/${lang}/faq">${t(lang, 'nav.faq')}</a></li>
        </ul>
      </div>
      <div>
        <h2 class="label">${t(lang, 'lang.switcher_label')}</h2>
        ${langSwitcher(ctx, lang)}
      </div>
    </div>
    <div class="wrap site-footer__base small">
      <p>© ${new Date().getUTCFullYear()} ${settings.company_name} · ${t(lang, 'footer.rights')}</p>
      <p>${t(lang, 'footer.made_in')}</p>
    </div>
  </footer>`;
}

/**
 * Full HTML document.
 * @param {object} p { lang, title, description, body, ctx, settings, jsonld, noindex, ogImage, overHero, scripts, bodyClass, canonicalPath }
 */
export function page(p) {
  const { ctx, lang, settings } = p;
  const canonicalPath = p.canonicalPath || ctx.path;
  const canonical = `${config.publicBaseUrl}${canonicalPath}`;
  const alts = p.noAlternates ? [] : alternates({ ...ctx, path: canonicalPath });
  const fullTitle = p.title ? `${p.title}` : 'Jailoo';
  const noindex = p.noindex || config.noindexAll;
  const ogImage = p.ogImage || `${config.publicBaseUrl}${assetUrl('/img/og-default.jpg')}`;
  const plausible = config.analytics.plausibleDomain;
  return html`<!doctype html>
<html lang="${lang}" dir="ltr" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${fullTitle}</title>
${p.description ? html`<meta name="description" content="${p.description}">` : ''}
${noindex ? raw('<meta name="robots" content="noindex, nofollow">') : html`<link rel="canonical" href="${canonical}">`}
${noindex ? '' : alts.map((a) => html`<link rel="alternate" hreflang="${a.lang}" href="${a.href}">`)}
${noindex || !alts.length ? '' : html`<link rel="alternate" hreflang="x-default" href="${alts[0].href}">`}
<meta property="og:type" content="${p.ogType || 'website'}">
<meta property="og:site_name" content="Jailoo">
<meta property="og:title" content="${fullTitle}">
${p.description ? html`<meta property="og:description" content="${p.description}">` : ''}
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="${{ en: 'en_GB', ru: 'ru_RU', ky: 'ky_KG' }[lang]}">
<meta property="og:image" content="${ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#18222B">
<link rel="icon" href="${assetUrl('/img/favicon.svg')}" type="image/svg+xml">
<link rel="preload" href="${assetUrl('/fonts/golos-text-var.woff')}" as="font" type="font/woff" crossorigin>
<link rel="stylesheet" href="${assetUrl('/css/site.css')}">
${(p.jsonld || []).map((j) => html`<script type="application/ld+json">${jsonScript(j)}</script>`)}
<script type="module" src="${assetUrl('/js/site.js')}"></script>
${(p.scripts || []).map((s) => html`<script type="module" src="${assetUrl(s)}"></script>`)}
${p.turnstile ? raw('<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>') : ''}
${plausible ? html`<script defer data-domain="${plausible}" src="${config.analytics.plausibleScript}"></script>` : ''}
</head>
<body class="${p.bodyClass || ''}"${attrs({ 'data-page': p.pageName || null, 'data-lang': lang, 'data-event': p.event ? JSON.stringify(p.event) : null })}>
<a class="skip-link" href="#main">${t(lang, 'nav.skip')}</a>
${header(ctx, lang, { overHero: p.overHero })}
${p.previewBanner ? html`<div class="preview-banner" role="status">${t(lang, 'common.preview_banner')}</div>` : ''}
<main id="main" tabindex="-1">
${p.body}
</main>
${footer(ctx, lang, settings)}
</body>
</html>`;
}

export function breadcrumbs(lang, items) {
  return html`<nav class="breadcrumbs small" aria-label="${t(lang, 'nav.breadcrumb')}">
    <ol>
      ${items.map((it, i) =>
        i === items.length - 1
          ? html`<li><span aria-current="page">${it.name}</span></li>`
          : html`<li><a href="${it.href}">${it.name}</a></li>`,
      )}
    </ol>
  </nav>`;
}

export function breadcrumbJsonLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: `${config.publicBaseUrl}${it.href}` })),
  };
}
