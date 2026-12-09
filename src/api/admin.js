// Back-office JSON API under /api/v1/admin (§12). Every state-changing request needs a
// valid session, a same-origin Origin header and the X-CSRF-Token from GET /session.
import { config } from '../config.js';
import { listCustomers } from '../services/customers.js';
import { q } from '../lib/db/index.js';
import { HttpError } from '../lib/http/core.js';
import { guard } from '../admin/routes.js';
import { ROLE_CAN } from '../admin/layout.js';
import { getGapReport } from '../admin/gaps.js';
import { checkPassword, createSession, completeSecondFactor, revokeSession, getSession, SESSION_COOKIE, ABSOLUTE_MS, listUsers } from '../services/auth.js';
import { loadTourWorking, saveTourWorking, publishTour, tourCompleteness, tourPublishProblems, PublishBlockedError, loadExperienceWorking, loadPageWorking, PAGE_DEFS } from '../services/content.js';
import { listEnquiries, getEnquiry, updateEnquiry, exportCsv, STATUSES, TYPES } from '../services/enquiries.js';
import { listMedia } from '../services/media.js';
import { getSettings, setSetting, SETTING_DEFAULTS } from '../services/settings.js';
import { audit } from '../services/audit.js';

const cookieOpts = (ms) => ({ httpOnly: true, secure: config.isProd, sameSite: 'Strict', path: '/', maxAge: Math.floor(ms / 1000) });

export function registerAdminApi(router, { limiter }) {
  // ------------------------------------------------------------ auth
  router.post('/api/v1/admin/auth/login', async (ctx) => {
    const rl = limiter.hit(`login:${ctx.ip}`, 10, 15 * 60_000);
    if (!rl.allowed) return ctx.problem(429, 'Too Many Requests');
    const b = await ctx.body();
    const r = await checkPassword(b.email, b.password, ctx.ip);
    if (!r.ok) return ctx.problem(r.reason === 'locked' ? 423 : 401, r.reason === 'locked' ? 'Locked' : 'Unauthorized', r.reason === 'locked' ? 'Account locked for 15 minutes' : 'Invalid credentials');
    const s = await createSession(r.user.id, { stage: 'password', ip: ctx.ip, userAgent: ctx.headers['user-agent'] });
    ctx.cookie(SESSION_COOKIE, s.token, cookieOpts(15 * 60_000));
    ctx.json(200, { next: r.user.totp_enabled ? 'verify-2fa' : 'enrol-2fa-in-browser', csrf_token: s.csrf });
  });

  router.post('/api/v1/admin/auth/verify-2fa', async (ctx) => {
    const s = ctx.cookies[SESSION_COOKIE] ? await getSession(ctx.cookies[SESSION_COOKIE]) : null;
    if (!s || s.stage !== 'password') return ctx.problem(401, 'Unauthorized', 'Sign in first');
    if (!s.totp_enabled) return ctx.problem(409, 'Conflict', 'Two-factor enrolment must be completed in the back office');
    const rl = limiter.hit(`2fa:${ctx.ip}`, 10, 15 * 60_000);
    if (!rl.allowed) return ctx.problem(429, 'Too Many Requests');
    const b = await ctx.body();
    if (ctx.headers['x-csrf-token'] !== s.csrf_token) return ctx.problem(403, 'Forbidden', 'Invalid CSRF token');
    const r = await completeSecondFactor(s, b.code, { ip: ctx.ip });
    if (!r.ok) return ctx.problem(401, 'Unauthorized', r.locked ? 'Account locked' : 'Invalid code');
    ctx.cookie(SESSION_COOKIE, r.token, cookieOpts(ABSOLUTE_MS));
    ctx.json(200, { ok: true, csrf_token: r.csrf });
  });

  router.post('/api/v1/admin/auth/logout', async (ctx) => {
    if (ctx.state.session && ctx.headers['x-csrf-token'] === ctx.state.session.csrf_token) await revokeSession(ctx.cookies[SESSION_COOKIE]);
    ctx.cookie(SESSION_COOKIE, '', { ...cookieOpts(0), maxAge: 0 });
    ctx.json(200, { ok: true });
  });

  router.get('/api/v1/admin/session', async (ctx) => {
    if (!(await guard(ctx, null))) return;
    ctx.json(200, { user: ctx.state.user, csrf_token: ctx.state.session.csrf_token, expires_at: ctx.state.session.expires_at });
  });

  // ------------------------------------------------------------ tours
  router.get('/api/v1/admin/tours', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    const rows = await q('SELECT id FROM tours ORDER BY sort_order, id');
    const tours = await Promise.all(rows.map((r) => loadTourWorking(r.id)));
    ctx.json(200, { items: tours.map((t) => ({ id: t.id, slug: t.slug, status: t.status, title: t.i18n.en?.title, has_unpublished_changes: t.has_unpublished_changes, completeness: tourCompleteness(t).byLang })) });
  });
  const tourId = (ctx) => (/^\d{1,9}$/.test(ctx.params.id) ? Number(ctx.params.id) : null);
  router.get('/api/v1/admin/tours/:id', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    const t = tourId(ctx) && (await loadTourWorking(tourId(ctx)));
    if (!t) return ctx.problem(404, 'Not Found');
    ctx.json(200, { ...t, completeness: tourCompleteness(t), publish_problems: tourPublishProblems(t) });
  });
  const writeTour = async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    const b = await ctx.body({ limit: 512 * 1024 });
    if (!b || typeof b !== 'object' || Buffer.isBuffer(b) || Array.isArray(b)) return ctx.problem(415, 'Unsupported Media Type', 'Send a JSON object');
    const id = ctx.params.id ? tourId(ctx) : null;
    if (ctx.params.id && !id) return ctx.problem(404, 'Not Found');
    const current = id ? await loadTourWorking(id) : null;
    if (id && !current) return ctx.problem(404, 'Not Found');
    if (!id && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(b.slug || ''))) return ctx.problem(422, 'Unprocessable Content', 'slug is required: lowercase letters, digits and hyphens', { errors: [{ field: 'slug', keyword: 'pattern' }] });
    const parts = ['basics', 'content', 'days', 'prices'].filter((p) => (p === 'basics' ? Object.keys(b).some((k) => !['i18n', 'days', 'tiers', 'supplements'].includes(k)) : p === 'content' ? b.i18n : p === 'days' ? b.days : b.tiers || b.supplements));
    const merged = { ...(current || {}), ...b, tiers: b.tiers || current?.tiers, supplements: b.supplements || current?.supplements };
    const newId = await saveTourWorking(id, merged, { parts: id ? parts : ['basics', 'content', 'days', 'prices'], userId: ctx.state.user.id });
    ctx.json(id ? 200 : 201, await loadTourWorking(newId));
  };
  router.post('/api/v1/admin/tours', writeTour);
  router.patch('/api/v1/admin/tours/:id', writeTour);
  router.post('/api/v1/admin/tours/:id/publish', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    if (!tourId(ctx)) return ctx.problem(404, 'Not Found');
    try {
      await publishTour(tourId(ctx), { userId: ctx.state.user.id });
      ctx.json(200, { ok: true });
    } catch (err) {
      if (err instanceof PublishBlockedError) return ctx.problem(422, 'Unprocessable Content', 'Publishing blocked', { problems: err.problems });
      throw err;
    }
  });
  router.delete('/api/v1/admin/tours/:id', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const gone = tourId(ctx) ? await q('DELETE FROM tours WHERE id = $1 RETURNING id', [tourId(ctx)]) : [];
    if (!gone.length) return ctx.problem(404, 'Not Found');
    await audit({ userId: ctx.state.user.id, action: 'delete', entity: 'tour', entityId: ctx.params.id });
    ctx.json(200, { ok: true });
  });

  // ------------------------------------------------------------ other content (read)
  router.get('/api/v1/admin/experiences', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    const rows = await q('SELECT id FROM experiences ORDER BY sort_order, id');
    ctx.json(200, { items: await Promise.all(rows.map((r) => loadExperienceWorking(r.id))) });
  });
  router.get('/api/v1/admin/pages', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    ctx.json(200, { items: await Promise.all(Object.keys(PAGE_DEFS).map((k) => loadPageWorking(k))) });
  });
  router.get('/api/v1/admin/media', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    ctx.json(200, { items: await listMedia() });
  });
  router.get('/api/v1/admin/translations', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.content))) return;
    ctx.json(200, { gaps: await getGapReport() });
  });

  // ------------------------------------------------------------ settings & users (owner)
  router.get('/api/v1/admin/settings', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    ctx.json(200, await getSettings());
  });
  router.patch('/api/v1/admin/settings', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    const b = await ctx.body();
    for (const [k, v] of Object.entries(b)) if (k in SETTING_DEFAULTS) await setSetting(k, v, ctx.state.user.id);
    await audit({ userId: ctx.state.user.id, action: 'update', entity: 'settings', diff: b });
    ctx.json(200, await getSettings());
  });
  router.get('/api/v1/admin/users', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.owner))) return;
    ctx.json(200, { items: await listUsers() });
  });

  // ------------------------------------------------------------ enquiries (owner, coordinator; editor read-only)
  router.get('/api/v1/admin/enquiries', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.enquiriesRead))) return;
    const f = {};
    if (STATUSES.includes(ctx.query.status)) f.status = ctx.query.status;
    if (TYPES.includes(ctx.query.type)) f.type = ctx.query.type;
    if (ctx.query.q) f.search = String(ctx.query.q).slice(0, 100);
    const { rows, nextCursor } = await listEnquiries({ ...f, cursor: ctx.query.cursor, limit: Math.min(Number(ctx.query.limit) || 50, 200) });
    ctx.json(200, { items: rows.map(({ ip_hash, idempotency_key, ...r }) => r), next_cursor: nextCursor });
  });
  router.get('/api/v1/admin/customers', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.enquiriesWrite))) return;
    const items = await listCustomers({ search: ctx.query.q ? String(ctx.query.q).slice(0, 100) : '', limit: Math.min(Math.max(Number(ctx.query.limit) || 100, 1), 500) });
    ctx.json(200, { items });
  });
  router.get('/api/v1/admin/enquiries/export.csv', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.enquiriesWrite))) return;
    ctx.header('content-disposition', 'attachment; filename="jailoo-enquiries.csv"');
    ctx.send(200, await exportCsv({}), 'text/csv; charset=utf-8');
  });
  router.get('/api/v1/admin/enquiries/:ref', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.enquiriesRead))) return;
    const e = await getEnquiry(ctx.params.ref);
    if (!e) return ctx.problem(404, 'Not Found');
    const { ip_hash, idempotency_key, ...rest } = e;
    ctx.json(200, rest);
  });
  router.patch('/api/v1/admin/enquiries/:ref', async (ctx) => {
    if (!(await guard(ctx, ROLE_CAN.enquiriesWrite))) return;
    const b = await ctx.body();
    try {
      await updateEnquiry(ctx.params.ref, { status: b.status, lostReason: b.lost_reason, assigneeId: b.assignee_id, note: b.note }, ctx.state.user.id);
    } catch (err) {
      if (err.status) throw new HttpError(err.status, err.status === 404 ? 'Not Found' : 'Unprocessable Content', err.message);
      throw err;
    }
    ctx.json(200, await getEnquiry(ctx.params.ref));
  });
}
