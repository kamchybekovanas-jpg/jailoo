// Public HTML routes, language negotiation, sitemap, robots, media, health checks.
import { config, LANGS, DEFAULT_LANG } from '../config.js';
import { q1 } from '../lib/db/index.js';
import { getCatalogue, getTourPreview } from '../services/catalogue.js';
import { getSettings } from '../services/settings.js';
import { submitEnquiry, EnquiryRejected } from '../services/enquiries.js';
import { loadTourWorking } from '../services/content.js';
import { openapiSpec } from '../api/openapi.js';
import { assetUrl } from './assets.js';
import { outboxHealth } from '../services/outbox.js';
import { storage } from '../lib/storage.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SEED_MEDIA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../seed-media');
const SEED_TYPES = { avif: 'image/avif', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
import { escapeHtml } from '../lib/html.js';
import * as P from './pages.js';
import { registerAccountRoutes } from './account.js';
import { registerGoogleRoutes } from './google-auth.js';

const LANG_COOKIE = 'lang';
const PUBLIC_CACHE = 'public, max-age=0, s-maxage=30, stale-while-revalidate=30';

export function negotiateLang(ctx) {
  if (LANGS.includes(ctx.cookies[LANG_COOKIE])) return ctx.cookies[LANG_COOKIE];
  const header = String(ctx.headers['accept-language'] || '');
  const prefs = header
    .split(',')
    .map((part) => {
      const [tag, qv] = part.trim().split(';q=');
      return { tag: tag.toLowerCase(), q: qv ? Number(qv) : 1 };
    })
    .sort((a, b) => b.q - a.q);
  for (const { tag } of prefs) {
    const base = tag.split('-')[0];
    if (LANGS.includes(base)) return base;
    if (['kk', 'uz', 'tg', 'be', 'uk'].includes(base)) return 'ru';
  }
  return DEFAULT_LANG;
}

function rememberLang(ctx, lang) {
  if (ctx.cookies[LANG_COOKIE] !== lang) {
    ctx.cookie(LANG_COOKIE, lang, { maxAge: 365 * 24 * 3600, sameSite: 'Lax', secure: config.isProd, path: '/' });
  }
}

async function base(ctx) {
  const lang = ctx.params.lang;
  rememberLang(ctx, lang);
  const [cat, settings] = await Promise.all([getCatalogue(), getSettings()]);
  return { ctx, lang, cat, settings };
}

function sendPage(ctx, htmlDoc, { status = 200, cache = PUBLIC_CACHE } = {}) {
  ctx.header('cache-control', ctx.state.user ? 'private, no-store' : cache);
  ctx.html(status, htmlDoc);
}

const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

async function handleFormPost(ctx, render, { limiter }) {
  const b = await base(ctx);
  const body = await ctx.body({ limit: 32 * 1024 });
  const rl = limiter.hit(`enquiry:${ctx.ip}`, 5, 10 * 60_000);
  if (!rl.allowed) {
    return sendPage(ctx, P.errorPage({ ...b, status: 429 }), { status: 429, cache: 'no-store' });
  }
  try {
    const r = await submitEnquiry(body, { ip: ctx.ip, idempotencyKey: body.idempotency_key, lang: b.lang, turnstileToken: body['cf-turnstile-response'], referrer: ctx.headers.referer, customerId: ctx.state.customer?.id });
    const tour = /^[a-z0-9-]{1,80}$/.test(body.tour || '') ? `&tour=${body.tour}` : '';
    ctx.redirect(`/${b.lang}/plan-your-trip/thank-you?ref=${r.reference}&type=${encodeURIComponent(body.type || 'tour')}${tour}`, 303);
  } catch (err) {
    if (!(err instanceof EnquiryRejected)) throw err;
    const errors = err.errors.length ? err.errors : [{ field: 'name', keyword: 'type', params: {} }];
    const out = render({ ...b, values: body, errors });
    sendPage(ctx, out.html || out, { status: 422, cache: 'no-store' });
  }
}

export function registerPublicRoutes(router, { limiter }) {
  router.get('/', (ctx) => {
    const lang = negotiateLang(ctx);
    ctx.header('vary', 'Accept-Language, Cookie');
    ctx.header('cache-control', 'private, no-store');
    ctx.redirect(`/${lang}/${ctx.url.search}`, 302);
  });

  // Bare paths without language (e.g. /tours) → negotiated language.
  registerGoogleRoutes(router);
  registerAccountRoutes(router, { limiter });

  for (const p of ['/tours', '/experiences', '/partners', '/about', '/plan-your-trip', '/faq', '/account', '/account/login', '/account/register', '/privacy']) {
    router.get(p, (ctx) => ctx.redirect(`/${negotiateLang(ctx)}${p}${ctx.url.search}`, 302));
  }

  router.get('/:lang', async (ctx) => {
    if (!LANGS.includes(ctx.params.lang)) return null;
    if (!ctx.path.endsWith('/')) return ctx.redirect(`/${ctx.params.lang}/${ctx.url.search}`, 301);
    sendPage(ctx, P.homePage(await base(ctx)));
  });

  router.get('/:lang/tours', async (ctx) => {
    if (!LANGS.includes(ctx.params.lang)) return null;
    sendPage(ctx, P.toursPage(await base(ctx)));
  });

  router.get('/:lang/tours/:slug', async (ctx) => {
    if (!LANGS.includes(ctx.params.lang)) return null;
    const b = await base(ctx);
    // Preview of unpublished changes: signed-in staff only (ADM-06).
    if (ctx.query.preview === '1' && ctx.state.user) {
      const tour = await getTourPreview(ctx.params.slug, loadTourWorking);
      if (!tour) return null;
      return sendPage(ctx, P.tourPage({ ...b, tour, preview: true }), { cache: 'private, no-store' });
    }
    const tour = b.cat.toursBySlug.get(ctx.params.slug);
    if (!tour) return null;
    sendPage(ctx, P.tourPage({ ...b, tour }));
  });

  router.get('/:lang/experiences', async (ctx) => {
    if (!LANGS.includes(ctx.params.lang)) return null;
    sendPage(ctx, P.experiencesPage(await base(ctx)));
  });

  router.get('/:lang/partners', async (ctx) => {
    if (!LANGS.includes(ctx.params.lang)) return null;
    sendPage(ctx, P.partnersPage(await base(ctx)), { cache: 'private, no-store' });
  });
  router.post('/:lang/partners', async (ctx) => {
    if (!LANGS.includes(ctx.params.lang)) return null;
    await handleFormPost(ctx, (b) => P.partnersPage(b), { limiter: ctx.app.limiter });
  });

  router.get('/:lang/about', async (ctx) => {
    if (!LANGS.includes(ctx.params.lang)) return null;
    sendPage(ctx, P.aboutPage(await base(ctx)));
  });

  router.get('/:lang/plan-your-trip', async (ctx) => {
    if (!LANGS.includes(ctx.params.lang)) return null;
    const b = await base(ctx);
    const values = {};
    for (const k of ['tour', 'departure', 'interest', 'type', 'month', ...UTM]) if (typeof ctx.query[k] === 'string') values[k] = ctx.query[k].slice(0, 120);
    if (values.interest && !values.type) values.type = 'experience';
    if (values.tour && !b.cat.toursBySlug.has(values.tour)) delete values.tour; // unknown slug ignored (TOUR-02)
    if (values.type && !['tour', 'experience', 'general'].includes(values.type)) delete values.type;
    const c = ctx.state.customer;
    if (c) Object.assign(values, { name: c.name, email: c.email, ...(c.phone ? { phone: c.phone } : {}) });
    const out = P.planPage({ ...b, values });
    sendPage(ctx, out.html, { cache: 'private, no-store' });
  });
  router.post('/:lang/plan-your-trip', async (ctx) => {
    if (!LANGS.includes(ctx.params.lang)) return null;
    await handleFormPost(ctx, (b) => P.planPage(b), { limiter: ctx.app.limiter });
  });

  router.get('/:lang/plan-your-trip/thank-you', async (ctx) => {
    if (!LANGS.includes(ctx.params.lang)) return null;
    sendPage(ctx, P.thankYouPage(await base(ctx)), { cache: 'private, no-store' });
  });

  router.get('/:lang/faq', async (ctx) => {
    if (!LANGS.includes(ctx.params.lang)) return null;
    sendPage(ctx, P.faqPage(await base(ctx)));
  });

  // ------------------------------------------------------------ SEO
  router.get('/robots.txt', (ctx) => {
    const body = config.noindexAll
      ? 'User-agent: *\nDisallow: /\n'
      : `User-agent: *\nDisallow: /admin\nDisallow: /api\nDisallow: /*/plan-your-trip/thank-you\nDisallow: /*/account\n\nSitemap: ${config.publicBaseUrl}/sitemap.xml\n`;
    ctx.header('cache-control', 'public, max-age=3600');
    ctx.send(200, body, 'text/plain; charset=utf-8');
  });

  router.get('/sitemap.xml', async (ctx) => {
    const cat = await getCatalogue();
    const paths = ['/', '/tours', '/experiences', '/partners', '/about', '/plan-your-trip', '/faq', ...cat.tours.map((x) => `/tours/${x.slug}`)];
    const lastmod = (p) => {
      const slug = p.startsWith('/tours/') ? p.slice(7) : null;
      const tour = slug ? cat.toursBySlug.get(slug) : null;
      const d = tour?.published_at || cat.builtAt;
      return new Date(d).toISOString().slice(0, 10);
    };
    const url = (p) => {
      const alts = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${config.publicBaseUrl}/${l}${p === '/' ? '/' : p}"/>`).join('\n');
      return LANGS.map(
        (l) => `  <url>\n    <loc>${escapeHtml(`${config.publicBaseUrl}/${l}${p === '/' ? '/' : p}`)}</loc>\n    <lastmod>${lastmod(p)}</lastmod>\n${alts}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${config.publicBaseUrl}/en${p === '/' ? '/' : p}"/>\n  </url>`,
      ).join('\n');
    };
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${paths.map(url).join('\n')}\n</urlset>\n`;
    ctx.header('cache-control', 'public, max-age=300');
    ctx.send(200, xml, 'application/xml; charset=utf-8');
  });

  // ------------------------------------------------------------ media
  router.get('/media/*', async (ctx) => {
    const key = `media/${ctx.params.wild}`;
    if (!/^media\/[\w\-/]+\.(avif|webp|jpg|png)$/.test(key) || key.includes('..')) return null;
    let obj = await storage.get(key);
    if (!obj && key.startsWith('media/seed/')) {
      // Demo photos ship with the code (seed-media/), so they survive ephemeral disks.
      try {
        obj = { data: await readFile(path.join(SEED_MEDIA_DIR, key)), contentType: SEED_TYPES[key.split('.').pop()] };
      } catch {
        obj = null;
      }
    }
    if (!obj) return null;
    ctx.header('cache-control', 'public, max-age=31536000, immutable');
    ctx.header('x-content-type-options', 'nosniff');
    ctx.send(200, obj.data, obj.contentType || 'application/octet-stream');
  });

  // ------------------------------------------------------------ API documentation (Swagger)
  router.get('/api/openapi.json', (ctx) => {
    ctx.header('cache-control', 'no-cache');
    ctx.header('access-control-allow-origin', '*');
    ctx.json(200, openapiSpec());
  });
  router.get('/api/docs', (ctx) => {
    ctx.header('cache-control', 'no-cache');
    ctx.header('x-robots-tag', 'noindex');
    ctx.html(
      200,
      `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Jailoo API — Swagger</title>
<link rel="icon" href="${assetUrl('/img/favicon.svg')}" type="image/svg+xml">
<link rel="stylesheet" href="${assetUrl('/vendor/swagger-ui/swagger-ui.css')}">
<style>body{margin:0;background:#fafafa}.topbar-jl{background:#18222B;color:#F5F1E8;padding:12px 20px;font:600 18px/1.2 Georgia,serif;letter-spacing:.12em}.topbar-jl a{color:#F5F1E8;font:400 14px system-ui,sans-serif;letter-spacing:0;margin-left:16px}</style>
</head>
<body>
<div class="topbar-jl">JAILOO <a href="/">Website</a><a href="/admin">Back office</a><a href="/api/openapi.json">openapi.json</a></div>
<div id="swagger-ui"></div>
<script src="${assetUrl('/vendor/swagger-ui/swagger-ui-bundle.js')}"></script>
<script src="${assetUrl('/js/api-docs.js')}"></script>
</body>
</html>`,
    );
  });
  for (const p of ['/docs', '/swagger', '/api', '/api/']) router.get(p, (ctx) => ctx.redirect('/api/docs', 302));

  // ------------------------------------------------------------ health
  router.get('/healthz', (ctx) => {
    ctx.header('cache-control', 'no-store');
    ctx.json(200, { status: 'ok' });
  });
  router.get('/readyz', async (ctx) => {
    ctx.header('cache-control', 'no-store');
    try {
      await q1('SELECT 1 AS ok');
      const outbox = await outboxHealth();
      ctx.json(200, { status: 'ready', database: 'ok', outbox: { pending: outbox.pending, stale: outbox.stale, dead: outbox.dead } });
    } catch (err) {
      ctx.json(503, { status: 'not_ready', database: 'error' });
    }
  });
}
