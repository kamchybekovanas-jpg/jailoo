// Swagger / OpenAPI: the docs page loads, the spec is valid enough for Swagger UI,
// and every JSON route in the app is documented (so the docs never drift from the code).
import { resetDb, startApp, closeAll } from '../helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

let srv;
before(async () => {
  await resetDb();
  srv = await startApp();
});
after(async () => {
  await srv.close();
  await closeAll();
});

test('Swagger UI page and assets are served', async () => {
  const page = await fetch(`${srv.base}/api/docs`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /swagger-ui-bundle\.js/);
  assert.match(html, /\/js\/api-docs\.js/);
  for (const src of html.match(/\/assets\/[^"]+/g)) assert.equal((await fetch(srv.base + src)).status, 200, src);
  const r = await fetch(`${srv.base}/docs`, { redirect: 'manual' });
  assert.equal(r.headers.get('location'), '/api/docs');
});

test('openapi.json is OpenAPI 3.1 with resolvable $refs, unique operationIds and documented responses', async () => {
  const spec = await (await fetch(`${srv.base}/api/openapi.json`)).json();
  assert.equal(spec.openapi, '3.1.0');
  const ids = new Set();
  const refs = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.$ref === 'string') refs.push(o.$ref);
    Object.values(o).forEach(walk);
  };
  walk(spec);
  for (const r of refs) {
    const target = r.replace('#/', '').split('/').reduce((o, k) => o?.[k], spec);
    assert.ok(target, `unresolved ${r}`);
  }
  for (const [path, item] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(item)) {
      assert.ok(op.summary && op.description, `${method} ${path} needs summary and description`);
      assert.ok(op.operationId && !ids.has(op.operationId), `${method} ${path} operationId`);
      ids.add(op.operationId);
      assert.ok(Object.keys(op.responses).length >= 1, `${method} ${path} responses`);
      for (const p of (path.match(/\{(\w+)\}/g) || []).map((x) => x.slice(1, -1))) {
        assert.ok((op.parameters || []).some((x) => x.in === 'path' && x.name === p), `${method} ${path} documents {${p}}`);
      }
      if (path.startsWith('/api/v1/admin/') && !path.endsWith('/auth/login')) assert.ok(op.security, `${method} ${path} security`);
    }
  }
});

test('every JSON API route is documented', async () => {
  const spec = await (await fetch(`${srv.base}/api/openapi.json`)).json();
  const documented = new Set(Object.entries(spec.paths).flatMap(([p, item]) => Object.keys(item).map((m) => `${m.toUpperCase()} ${p.replace(/\{(\w+)\}/g, ':$1')}`)));
  const norm = (s) => s.replace(/:\w+/g, ':x');
  const docNorm = new Set([...documented].map(norm));
  const routes = srv.app.router.routes.filter((r) => (r.pattern.startsWith('/api/v1') || ['/healthz', '/readyz'].includes(r.pattern)) && r.method !== 'HEAD');
  const missing = routes.map((r) => `${r.method} ${r.pattern}`).filter((k) => !docNorm.has(norm(k)));
  assert.deepEqual(missing, []);
});

test('documented error codes are real: bad admin input gives 404/409/422, never 500', async () => {
  const { signedIn } = await import('../helpers.js');
  const { c, csrf } = await signedIn(srv.base, { email: 'api-owner@jailoo.test', role: 'owner' });
  const H = { accept: 'application/json', 'x-csrf-token': csrf };
  assert.equal((await c.req('/api/v1/admin/tours/abc', { headers: H })).status, 404);
  assert.equal((await c.req('/api/v1/admin/tours', { method: 'POST', json: { slug: 'Bad Slug' }, headers: H })).status, 422);
  assert.equal((await c.req('/api/v1/admin/tours', { method: 'POST', json: { slug: 'dup-trek' }, headers: H })).status, 201);
  assert.equal((await c.req('/api/v1/admin/tours', { method: 'POST', json: { slug: 'dup-trek' }, headers: H })).status, 409);
  assert.equal((await c.req('/api/v1/admin/tours/999999', { method: 'DELETE', headers: H })).status, 404);
  assert.equal((await c.req('/api/v1/admin/tours/999999/publish', { method: 'POST', headers: H })).status, 404);
  assert.equal((await c.req('/api/v1/admin/tours', { method: 'POST', json: { slug: 'x-trek', duration_days: 500 }, headers: H })).status, 422);
});
