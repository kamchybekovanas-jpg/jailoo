// Test helpers: a clean database, a minimal published catalogue and an app on a random port.
// Integration tests need PostgreSQL; set TEST_DATABASE_URL (default: local jailoo_test).
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://jailoo:jailoo@localhost:5432/jailoo_test';
process.env.SESSION_SECRET ||= 'test-secret-test-secret-test-secret-0123';
process.env.RUN_WORKER_IN_WEB = 'false';
process.env.LOCAL_STORAGE_DIR ||= `/tmp/jailoo-test-storage-${process.pid}`;

export async function resetDb() {
  const { getPool } = await import('../src/lib/db/index.js');
  const { migrate } = await import('../src/lib/db/migrate.js');
  const pool = getPool();
  await pool.query('DROP SCHEMA public CASCADE');
  await pool.query('CREATE SCHEMA public');
  await migrate(pool, { log: () => {} });
  const { invalidateCatalogue } = await import('../src/services/catalogue.js');
  const { invalidateSettings } = await import('../src/services/settings.js');
  invalidateCatalogue();
  invalidateSettings();
}

/** Seed one region, two places, the Appendix A Ala-Kul tour (tiers 2–3 / 4–6 / 7–12) and pages. */
export async function seedMinimal() {
  const { q1, tx } = await import('../src/lib/db/index.js');
  const { saveTranslations } = await import('../src/services/i18n-content.js');
  const { saveTourWorking, publishTour, savePageWorking, publishPage, PAGE_DEFS } = await import('../src/services/content.js');
  const region = await q1("INSERT INTO regions (slug, lat, lon) VALUES ('issyk-kul', 42.4, 77.5) RETURNING id");
  await tx((c) => saveTranslations(c, 'region', region.id, { en: { name: 'Issyk-Kul' }, ru: { name: 'Иссык-Куль' }, ky: { name: 'Ысык-Көл' } }, ['name']));
  for (const [key, kind, lat, lon, ky] of [['karakol', 'town', 42.49, 78.39, 'Каракол'], ['ala-kul', 'lake', 42.3, 78.5, 'Ала-Көл']]) {
    const p = await q1('INSERT INTO places (key, kind, lat, lon) VALUES ($1,$2,$3,$4) RETURNING id', [key, kind, lat, lon]);
    await tx((c) => saveTranslations(c, 'place', p.id, { en: { name: key }, ru: { name: key }, ky: { name: ky } }, ['name']));
  }
  const L = (en, ru, ky) => ({ en, ru, ky });
  const i18n = {};
  const text = {
    title: L('Ala-Kul Pass Trek', 'Трек через перевал Ала-Куль', 'Ала-Көл ашуусу'),
    start_point: L('Karakol', 'Каракол', 'Каракол'),
    summary: L('A seven-day trek.', 'Семидневный трек.', 'Жети күндүк жөө жүрүш.'),
    overview: L('Overview.', 'Обзор.', 'Сереп.'),
    highlights: L('Lake\nPass', 'Озеро\nПеревал', 'Көл\nАшуу'),
    included: L('Guide', 'Гид', 'Гид'),
    excluded: L('Flights', 'Перелёты', 'Учуулар'),
    what_to_bring: L('Boots', 'Ботинки', 'Бут кийим'),
    fitness_note: L('Challenging.', 'Сложно.', 'Оор.'),
    seo_title: L('Ala-Kul Pass Trek', 'Ала-Куль', 'Ала-Көл'),
    seo_description: L('Trek', 'Трек', 'Жүрүш'),
  };
  for (const lang of ['en', 'ru', 'ky']) i18n[lang] = Object.fromEntries(Object.entries(text).map(([k, v]) => [k, v[lang]]));
  const days = Array.from({ length: 7 }, (_, i) => ({ day_no: i + 1, distance_km: 10, ascent_m: 500, overnight: 'tent', meals: 'B,L,D', i18n: { en: { title: `Day ${i + 1}`, description: 'Walk.' }, ru: { title: `День ${i + 1}`, description: 'Идём.' }, ky: { title: `${i + 1}-күн`, description: 'Жүрөбүз.' } } }));
  const id = await saveTourWorking(
    null,
    {
      code: 'JL-T01', slug: 'ala-kul-pass-trek', region_id: region.id, duration_days: 7, difficulty: 'challenging', max_altitude_m: 3900, group_max: 12,
      season_months: [7, 8, 9], peak_months: [7, 8], activities: ['trekking'], route_places: ['karakol', 'ala-kul'], featured: true, sort_order: 1, i18n, days,
      tiers: [
        { season: 'peak', min_pax: 2, max_pax: 3, price_usd: 1180, valid_from: '2026-01-01', valid_to: '2030-12-31' },
        { season: 'peak', min_pax: 4, max_pax: 6, price_usd: 960, valid_from: '2026-01-01', valid_to: '2030-12-31' },
        { season: 'peak', min_pax: 7, max_pax: 12, price_usd: 890, valid_from: '2026-01-01', valid_to: '2030-12-31' },
      ],
      supplements: [{ type: 'single_room', price_usd: 120, unit: 'per_person', i18n: { en: { label: 'Single room' }, ru: { label: 'Одноместное' }, ky: { label: 'Бир кишилик бөлмө' } } }],
    },
    { parts: ['basics', 'content', 'days', 'prices'] },
  );
  const dep = await q1("INSERT INTO departures (tour_id, start_date, end_date, seats_total, seats_held, status) VALUES ($1, '2030-07-14', '2030-07-20', 12, 4, 'open') RETURNING id", [id]);
  await publishTour(id);
  for (const key of Object.keys(PAGE_DEFS)) {
    const fields = PAGE_DEFS[key];
    const pi18n = Object.fromEntries(['en', 'ru', 'ky'].map((l) => [l, Object.fromEntries(fields.map((f) => [f, f === 'body' ? '## Section\n\nText [link](/privacy).' : `${key} ${f} ${l} ҢӨҮ`]))]));
    await savePageWorking(key, { version: '1.0', effective_date: '2026-11-04', i18n: pi18n });
    await publishPage(key);
  }
  return { tourId: id, departureId: dep.id, regionId: region.id };
}

export async function startApp() {
  const { createApp } = await import('../src/app.js');
  const app = createApp();
  const server = app.server();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    app,
    base,
    close: async () => {
      await new Promise((r) => server.close(r));
      server.closeAllConnections?.();
    },
  };
}

export async function closeAll() {
  const { closeDb } = await import('../src/lib/db/index.js');
  await closeDb();
}

/** Minimal cookie-aware fetch for admin flows. */
export function client(base) {
  const jar = new Map();
  const origin = base;
  return {
    jar,
    async req(path, { method = 'GET', form, json, headers = {} } = {}) {
      const h = { ...headers, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') };
      let body;
      if (form) {
        h['content-type'] = 'application/x-www-form-urlencoded';
        body = new URLSearchParams(form).toString();
      }
      if (json) {
        h['content-type'] = 'application/json';
        body = JSON.stringify(json);
      }
      if (method !== 'GET') h.origin ||= origin;
      const res = await fetch(base + path, { method, headers: h, body, redirect: 'manual' });
      for (const c of res.headers.getSetCookie()) {
        const [kv] = c.split(';');
        const i = kv.indexOf('=');
        const v = decodeURIComponent(kv.slice(i + 1));
        if (v === '' || /Max-Age=0/.test(c)) jar.delete(kv.slice(0, i));
        else jar.set(kv.slice(0, i), v);
      }
      return res;
    },
  };
}

/** Create an active staff account and return a signed-in client + CSRF token. */
export async function signedIn(base, { email, role, password = 'correct horse battery staple' }) {
  const { q1 } = await import('../src/lib/db/index.js');
  const { hashPassword } = await import('../src/lib/passwords.js');
  const { generateSecret, totp } = await import('../src/lib/totp.js');
  const secret = generateSecret();
  await q1('INSERT INTO users (email, name, role, password_hash, totp_secret, totp_enabled) VALUES ($1,$2,$3,$4,$5,true) RETURNING id', [email, role, role, await hashPassword(password), secret]);
  const c = client(base);
  const loginPage = await (await c.req('/admin/login')).text();
  const pre = /name="_pre" value="([^"]+)"/.exec(loginPage)[1];
  await c.req('/admin/login', { method: 'POST', form: { _pre: pre, email, password, next: '/admin' } });
  const twofa = await (await c.req('/admin/2fa')).text();
  const csrf1 = /name="_csrf" value="([^"]+)"/.exec(twofa)[1];
  const r = await c.req('/admin/2fa', { method: 'POST', form: { _csrf: csrf1, code: totp(secret), next: '/admin' } });
  if (r.status !== 303 || r.headers.get('location') !== '/admin') throw new Error(`2FA failed: ${r.status} ${r.headers.get('location')}`);
  const session = await (await c.req('/api/v1/admin/session', { headers: { accept: 'application/json' } })).json();
  return { c, csrf: session.csrf_token, secret };
}
