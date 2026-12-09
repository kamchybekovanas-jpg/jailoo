// Application assembly: security headers, routing, sessions, error pages.
import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { config, LANGS } from './config.js';
import { log } from './lib/log.js';
import { Context, HttpError, Router, RateLimiter } from './lib/http/core.js';
import { PgError } from './lib/db/pg.js';
import { serveAsset } from './web/assets.js';
import { registerPublicRoutes, negotiateLang } from './web/routes.js';
import { registerPublicApi } from './api/public.js';
import { registerAccountApi } from './api/account.js';
import { registerAdmin } from './admin/routes.js';
import { registerAdminApi } from './api/admin.js';
import { getSession, SESSION_COOKIE } from './services/auth.js';
import { getCustomerSession, CUSTOMER_COOKIE } from './services/customers.js';
import { getSettings } from './services/settings.js';
import { errorPage } from './web/pages.js';
import { captureException } from './lib/sentry.js';

function csp() {
  const plausible = config.analytics.plausibleDomain ? new URL(config.analytics.plausibleScript).origin : '';
  return [
    "default-src 'self'",
    `script-src 'self' https://challenges.cloudflare.com ${plausible}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${plausible}`.trim(),
    'frame-src https://challenges.cloudflare.com',
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(config.isProd ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}
const CSP = csp();

function defaultHeaders(ctx) {
  const h = {
    'content-security-policy': CSP,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    'x-frame-options': 'DENY',
    'cross-origin-opener-policy': 'same-origin',
  };
  if (config.isProd) h['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
  if (ctx.path.startsWith('/admin') || ctx.path.startsWith('/api/v1/admin')) {
    h['x-robots-tag'] = 'noindex, nofollow'; // ADM-12
    h['cache-control'] = 'no-store';
  } else if (config.noindexAll) {
    h['x-robots-tag'] = 'noindex, nofollow';
  }
  return h;
}

function checkBasicAuth(ctx) {
  if (!config.basicAuth || ctx.path === '/healthz' || ctx.path === '/readyz') return true;
  const header = ctx.headers.authorization || '';
  if (!header.startsWith('Basic ')) return false;
  const [user, ...rest] = Buffer.from(header.slice(6), 'base64').toString('utf8').split(':');
  const a = Buffer.from(`${user}:${rest.join(':')}`);
  const b = Buffer.from(`${config.basicAuth.user}:${config.basicAuth.pass}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

const CUSTOMER_PATHS = /^\/(?:(?:en|ru|ky)\/(?:account|plan-your-trip|partners)(?:\/|$)|api\/v1\/(?:account|enquiries)(?:\/|$))/;

const langFromPath = (p) => {
  const m = /^\/(en|ru|ky)(\/|$)/.exec(p);
  return m ? m[1] : null;
};

export function createApp() {
  const router = new Router();
  const limiter = new RateLimiter();
  const app = { router, limiter, defaultHeaders };

  registerPublicApi(router, { limiter });
  registerAccountApi(router, { limiter });
  registerAdminApi(router, { limiter });
  registerAdmin(router, { limiter });
  registerPublicRoutes(router, { limiter });

  async function renderError(ctx, status, err) {
    if (ctx.done) return;
    if (ctx.wantsJson()) {
      const titles = { 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 413: 'Payload Too Large', 415: 'Unsupported Media Type', 422: 'Unprocessable Content', 429: 'Too Many Requests' };
      return ctx.problem(status, err?.title || titles[status] || 'Internal Server Error', status < 500 ? err?.detail || err?.message : undefined);
    }
    if (ctx.path.startsWith('/admin')) {
      return ctx.html(status, `<!doctype html><meta charset="utf-8"><title>${status}</title><link rel="stylesheet" href="/assets/css/admin.css"><main class="admin-error"><h1>${status}</h1><p>${status === 404 ? 'Not found.' : status === 403 ? 'You do not have access to this page.' : status < 500 ? String(err?.message || 'Request error').replace(/[<>&]/g, '') : 'Something went wrong. The error has been logged.'}</p><p><a href="/admin">Back to the dashboard</a></p></main>`);
    }
    const lang = langFromPath(ctx.path) || negotiateLang(ctx);
    let settings;
    try {
      settings = await getSettings();
    } catch {
      settings = (await import('./services/settings.js')).SETTING_DEFAULTS;
    }
    ctx.header('cache-control', 'no-store');
    ctx.html(status, errorPage({ ctx, lang, settings, status: status === 404 || status === 429 ? status : 500 }));
  }

  async function handle(req, res) {
    const start = process.hrtime.bigint();
    const ctx = new Context(req, res, app);
    try {
      if (config.isProd && config.trustProxy && req.headers['x-forwarded-proto'] === 'http') {
        return ctx.redirect(`https://${req.headers.host}${req.url}`, 301);
      }
      if (!checkBasicAuth(ctx)) {
        ctx.header('www-authenticate', 'Basic realm="Jailoo staging", charset="UTF-8"');
        return ctx.send(401, 'Authentication required', 'text/plain; charset=utf-8');
      }
      if ((ctx.method === 'GET' || ctx.method === 'HEAD') && ctx.path.startsWith('/assets/')) {
        if (serveAsset(ctx, ctx.path.slice(7))) return;
      }
      if (ctx.path === '/favicon.ico') {
        if (serveAsset(ctx, '/img/favicon.ico')) return;
      }
      // Staff session: loaded for the back office, its API and preview links.
      if (ctx.cookies[SESSION_COOKIE] && (ctx.path.startsWith('/admin') || ctx.path.startsWith('/api/v1/admin') || ctx.query.preview === '1')) {
        const s = await getSession(ctx.cookies[SESSION_COOKIE]);
        if (s) {
          ctx.state.session = s;
          if (s.stage === 'active') ctx.state.user = { id: s.user_id, email: s.email, name: s.name, role: s.role };
        }
      }
      // Customer session: only where it changes the response (account pages, the enquiry
      // form and its API), so the rest of the public site stays cacheable.
      if (ctx.cookies[CUSTOMER_COOKIE] && CUSTOMER_PATHS.test(ctx.path)) {
        const c = await getCustomerSession(ctx.cookies[CUSTOMER_COOKIE]);
        if (c) ctx.state.customer = c;
      }
      const { matches, pathMatched } = router.matchAll(ctx.method, ctx.path);
      for (const { route, params } of matches) {
        ctx.params = params;
        await route.handler(ctx);
        if (ctx.done) break;
      }
      if (!ctx.done) await renderError(ctx, pathMatched && !matches.length ? 405 : 404);
    } catch (caught) {
      let err = caught;
      // Database constraint errors caused by client input are client errors, not 500s.
      if (err instanceof PgError) {
        if (err.code === '23505') err = new HttpError(409, 'Conflict', `Already exists (${err.constraint || 'unique value'})`);
        else if (['23514', '22P02', '23502', '22007', '22008', '22003', '23503'].includes(err.code)) err = new HttpError(422, 'Unprocessable Content', err.message);
      }
      const status = err instanceof HttpError || (err?.status >= 400 && err?.status < 600) ? err.status : 500;
      if (status >= 500) {
        log.error({ err, path: ctx.path, request_id: ctx.requestId }, 'request failed');
        captureException(err, { path: ctx.path, request_id: ctx.requestId });
      }
      try {
        await renderError(ctx, status, err);
      } catch (e2) {
        log.error({ err: e2 }, 'error page failed');
        if (!ctx.done) ctx.send(500, 'Internal Server Error', 'text/plain');
      }
    } finally {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      if (!ctx.path.startsWith('/assets/') && ctx.path !== '/healthz') {
        log.info({ request_id: ctx.requestId, method: ctx.method, path: ctx.path, status: res.statusCode, ms: Math.round(ms * 10) / 10 }, 'request');
      }
    }
  }

  app.handle = handle;
  app.server = () => {
    const server = http.createServer(handle);
    server.keepAliveTimeout = 75_000; // longer than Render / Cloudflare idle timeouts
    server.headersTimeout = 80_000;
    server.requestTimeout = 60_000;
    return server;
  };
  return app;
}

export { LANGS };
