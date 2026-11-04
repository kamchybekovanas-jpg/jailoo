// AT-01..AT-05, AT-11 and SEO/security checks against a real server and database.
import { resetDb, seedMinimal, startApp, closeAll } from '../helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

let srv;
let fx;
before(async () => {
  await resetDb();
  fx = await seedMinimal();
  srv = await startApp();
});
after(async () => {
  await srv.close();
  await closeAll();
});
const get = (p, h = {}) => fetch(srv.base + p, { headers: h, redirect: 'manual' });

const PAGES = ['/', '/tours', '/tours/ala-kul-pass-trek', '/experiences', '/partners', '/about', '/plan-your-trip', '/faq', '/privacy', '/terms', '/cookies'];

test('AT-01: every public page returns 200 in EN, RU and KY with the right lang and no raw keys', async () => {
  for (const lang of ['en', 'ru', 'ky']) {
    for (const p of PAGES) {
      const res = await get(`/${lang}${p}`);
      assert.equal(res.status, 200, `${lang}${p}`);
      const body = await res.text();
      assert.match(body, new RegExp(`<html lang="${lang}"`), `${lang}${p} lang`);
      assert.doesNotMatch(body, />\s*(nav|common|form|tour|tours|plan|footer)\.[a-z_]+\s*</, `${lang}${p} raw key`);
      assert.match(body, /<link rel="alternate" hreflang="ky"/);
      assert.match(body, /hreflang="x-default" href="[^"]+\/en\//);
    }
  }
  const ky = await (await get('/ky/tours/ala-kul-pass-trek')).text();
  assert.match(ky, /Ала-Көл ашуусу/);
});

test('/ redirects (302) using Accept-Language and the lang cookie; URLs with a language never redirect', async () => {
  let r = await get('/', { 'accept-language': 'ru-RU,ru;q=0.9,en;q=0.8' });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/ru/');
  r = await get('/', { 'accept-language': 'ru', cookie: 'lang=ky' });
  assert.equal(r.headers.get('location'), '/ky/');
  r = await get('/', { 'accept-language': 'de-DE' });
  assert.equal(r.headers.get('location'), '/en/');
  r = await get('/en/tours', { cookie: 'lang=ru', 'accept-language': 'ru' });
  assert.equal(r.status, 200);
});

test('AT-02: the switcher links to the same page with the same query string', async () => {
  const body = await (await get('/en/tours?region=issyk-kul&month=7')).text();
  assert.match(body, /href="\/ru\/tours\?region=issyk-kul&amp;month=7"/);
  assert.match(body, /href="\/ky\/tours\?region=issyk-kul&amp;month=7"/);
});

test('AT-03: filters are reflected in the URL and the result count; empty state offers enquiry', async () => {
  const a = await (await get('/en/tours?region=issyk-kul&month=7&difficulty=challenging')).text();
  assert.match(a, /role="status"[^>]*>1 tour</);
  const b = await (await get('/en/tours?month=1')).text();
  assert.match(b, /No tours match/);
  assert.match(b, /plan-your-trip\?type=general/);
  assert.match(a, /<link rel="canonical" href="[^"]+\/en\/tours">/);
});

test('AT-04: enquiry links preselect tour and departure; unknown slugs are ignored', async () => {
  const tour = await (await get('/en/tours/ala-kul-pass-trek')).text();
  assert.match(tour, new RegExp(`plan-your-trip\\?tour=ala-kul-pass-trek&(amp;)?departure=${fx.departureId}"`));
  const plan = await (await get(`/en/plan-your-trip?tour=ala-kul-pass-trek&departure=${fx.departureId}`)).text();
  assert.match(plan, /<option value="ala-kul-pass-trek" selected>/);
  assert.match(plan, new RegExp(`<option value="${fx.departureId}" selected>`));
  const unknown = await get('/en/plan-your-trip?tour=does-not-exist');
  assert.equal(unknown.status, 200);
});

test('AT-05: quote tiers, custom quote and 422 for invalid travellers', async () => {
  const q = async (n) => get(`/api/v1/quote?tour=ala-kul-pass-trek&travellers=${n}&departure=${fx.departureId}`);
  assert.equal((await (await q(1)).json()).per_person_cents, 118000);
  assert.equal((await (await q(12)).json()).per_person_cents, 89000);
  for (const n of [13, 20]) {
    const body = await (await q(n)).json();
    assert.equal(body.custom_quote, true);
    assert.equal(body.total_cents, null);
  }
  for (const n of [0, 21, 2.5]) assert.equal((await q(n)).status, 422, String(n));
  const ex = await (await get(`/api/v1/quote?tour=ala-kul-pass-trek&travellers=4&singles=1&departure=${fx.departureId}`)).json();
  assert.equal(ex.total_cents, 396000);
  assert.match(ex.disclaimer, /Estimate/);
  assert.equal((await get('/api/v1/quote?tour=nope&travellers=2')).status, 404);
});

test('public API lists published tours with integer-cent money', async () => {
  const list = await (await get('/api/v1/tours?lang=ru')).json();
  assert.equal(list.items.length, 1);
  assert.deepEqual(list.items[0].from_price, { amount_cents: 89000, currency: 'USD' });
  const one = await (await get('/api/v1/tours/ala-kul-pass-trek?lang=ky')).json();
  assert.equal(one.itinerary.length, 7);
  assert.equal(one.departures[0].seats_left, 8);
});

test('security headers, robots, sitemap with hreflang, health checks', async () => {
  const r = await get('/en/');
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  const robots = await (await get('/robots.txt')).text();
  assert.match(robots, /Disallow: \/admin/);
  assert.match(robots, /Disallow: \/api/);
  const sm = await (await get('/sitemap.xml')).text();
  assert.match(sm, /<loc>[^<]+\/ky\/tours\/ala-kul-pass-trek<\/loc>/);
  assert.match(sm, /hreflang="x-default"/);
  assert.equal((await get('/healthz')).status, 200);
  assert.equal((await (await get('/readyz')).json()).database, 'ok');
  const nf = await get('/ru/no-such-page');
  assert.equal(nf.status, 404);
  assert.match(await nf.text(), /<html lang="ru"/);
});

test('JSON-LD: TravelAgency, TouristTrip with Offer, FAQPage', async () => {
  assert.match(await (await get('/en/')).text(), /"@type":"TravelAgency"/);
  const tour = await (await get('/en/tours/ala-kul-pass-trek')).text();
  assert.match(tour, /"@type":"TouristTrip"/);
  assert.match(tour, /"@type":"Offer","price":890,"priceCurrency":"USD"/);
  assert.match(await (await get('/en/faq')).text(), /"@type":"FAQPage"/);
});

test('legal links get the language prefix', async () => {
  const body = await (await get('/ky/terms')).text();
  assert.match(body, /href="\/ky\/privacy"/);
});
