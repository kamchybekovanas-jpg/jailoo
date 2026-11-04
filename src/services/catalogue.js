// Public read model: published snapshots + live departures, cached in memory.
// Publishing invalidates the cache immediately; the TTL bounds staleness to 30 s if
// more than one instance ever runs (ADM-06: visible within 60 s).
import { q, q1 } from '../lib/db/index.js';
import { loadTranslations } from './i18n-content.js';
import { fromPriceCents } from '../lib/pricing.js';

const TTL = 30_000;
let cache = null;
let cacheAt = 0;
let loading = null;

export function invalidateCatalogue() {
  cache = null;
}

async function loadDepartures(tourIds) {
  if (!tourIds.length) return new Map();
  const rows = await q(
    `SELECT id, tour_id, start_date, end_date, seats_total, seats_held, status, price_override_usd_cents
     FROM departures WHERE tour_id = ANY($1::int[]) AND end_date >= current_date AND status <> 'cancelled'
     ORDER BY start_date`,
    [tourIds],
  );
  const map = new Map(tourIds.map((id) => [id, []]));
  for (const r of rows) {
    const { tour_id, ...d } = r;
    map.get(tour_id).push({ ...d, seats_left: Math.max(0, d.seats_total - d.seats_held) });
  }
  return map;
}

async function build() {
  const [tourRows, expRows, pageRows, regionRows, placeRows, faqRows, testiRows] = await Promise.all([
    q("SELECT id, published_data FROM tours WHERE status = 'published' AND published_data IS NOT NULL ORDER BY sort_order, id"),
    q("SELECT id, published_data FROM experiences WHERE status = 'published' AND published_data IS NOT NULL ORDER BY sort_order, id"),
    q("SELECT key, published_data FROM pages WHERE status = 'published' AND published_data IS NOT NULL"),
    q('SELECT * FROM regions ORDER BY sort_order, id'),
    q('SELECT * FROM places ORDER BY id'),
    q("SELECT * FROM faq_items WHERE status = 'published' ORDER BY group_key, sort_order, id"),
    q("SELECT t.*, tr.slug AS tour_slug FROM testimonials t LEFT JOIN tours tr ON tr.id = t.tour_id WHERE t.status = 'published' ORDER BY t.sort_order, t.review_date DESC NULLS LAST"),
  ]);
  const departures = await loadDepartures(tourRows.map((r) => r.id));
  const tours = tourRows.map((r) => {
    const t = { ...r.published_data, departures: departures.get(r.id) || [] };
    t.from_price_cents = fromPriceCents(t);
    return t;
  });
  const [regionTr, placeTr, faqTr, testiTr] = await Promise.all([
    loadTranslations('region', regionRows.map((r) => r.id)),
    loadTranslations('place', placeRows.map((r) => r.id)),
    loadTranslations('faq', faqRows.map((r) => r.id)),
    loadTranslations('testimonial', testiRows.map((r) => r.id)),
  ]);
  return {
    tours,
    toursBySlug: new Map(tours.map((t) => [t.slug, t])),
    experiences: expRows.map((r) => r.published_data),
    pages: Object.fromEntries(pageRows.map((r) => [r.key, r.published_data])),
    regions: regionRows.map((r) => ({ id: r.id, slug: r.slug, lat: r.lat, lon: r.lon, i18n: regionTr.get(r.id) })),
    places: placeRows.map((r) => ({ key: r.key, kind: r.kind, lat: r.lat, lon: r.lon, i18n: placeTr.get(r.id) })),
    faq: faqRows.map((r) => ({ id: r.id, group: r.group_key, i18n: faqTr.get(r.id) })),
    testimonials: testiRows.map((r) => ({ id: r.id, author_name: r.author_name, author_country: r.author_country, rating: r.rating, review_date: r.review_date, source: r.source, tour_slug: r.tour_slug, i18n: testiTr.get(r.id) })),
    builtAt: new Date(),
  };
}

export async function getCatalogue() {
  if (cache && Date.now() - cacheAt < TTL) return cache;
  if (!loading) {
    loading = build()
      .then((c) => {
        cache = c;
        cacheAt = Date.now();
        return c;
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

export async function getPublishedTour(slug) {
  return (await getCatalogue()).toursBySlug.get(slug) || null;
}

/** Working copy of a tour for signed-in preview (never cached, never public). */
export async function getTourPreview(slug, loadTourWorking) {
  const row = await q1('SELECT id FROM tours WHERE slug = $1', [slug]);
  if (!row) return null;
  const t = await loadTourWorking(row.id);
  t.departures = (await loadDepartures([row.id])).get(row.id) || [];
  t.from_price_cents = fromPriceCents(t);
  return t;
}
