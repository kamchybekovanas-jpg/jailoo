// Seed catalogue (Appendix A) and site content for build and QA.
// Usage: npm run seed            — seed if the database has no tours yet
//        npm run seed -- --reset — wipe content (not enquiries or users) and seed again
import { getPool, q, q1, tx, closeDb } from '../src/lib/db/index.js';
import { migrate } from '../src/lib/db/migrate.js';
import { saveTranslations, FIELDS } from '../src/services/i18n-content.js';
import { saveTourWorking, publishTour, saveExperienceWorking, publishExperience, savePageWorking, publishPage } from '../src/services/content.js';
import tours from './seed-data/tours.js';
import { regions, places, experiences, faq, pages, glossary, sampleTestimonials } from './seed-data/content.js';
import { readFileSync } from 'node:fs';

const RESET = process.argv.includes('--reset');
const ROUTES = {
  'ala-kul-pass-trek': ['karakol', 'ala-kul'],
  'song-kul-nomad-circuit': ['bishkek', 'kochkor', 'song-kul'],
  'issyk-kul-grand-loop': ['bishkek', 'karakol'],
  'jyrgalan-valleys': ['karakol', 'jyrgalan'],
  'kel-suu-frontier-lake': ['naryn', 'tash-rabat', 'kel-suu'],
};
const VALID_FROM = '2026-11-01';
const VALID_TO = '2027-12-31';

const manifest = JSON.parse(readFileSync(new URL('../seed-media/manifest.json', import.meta.url), 'utf8'));
const photoIds = {};

async function photo(name) {
  if (photoIds[name]) return photoIds[name];
  const m = manifest.find((x) => x.name === name);
  if (!m) throw new Error(`Unknown seed photo ${name}`);
  const row = await q1(
    `INSERT INTO media (storage_key, original_name, mime, width, height, bytes, variants, credit, licence)
     VALUES ($1,$2,'image/jpeg',$3,$4,$5,$6::jsonb,$7,$8) RETURNING id`,
    [`media/seed/${m.name}`, `${m.name}.jpg`, m.width, m.height, m.variants.reduce((a, v) => a + v.bytes, 0), JSON.stringify(m.variants), 'Jailoo', 'Provided by the site owner'],
  );
  await tx((c) => saveTranslations(c, 'media', row.id, m.i18n, FIELDS.media.fields));
  photoIds[name] = row.id;
  return row.id;
}

// Hero photo first, then the gallery, per tour.
const TOUR_PHOTOS = {
  'ala-kul-pass-trek': ['valley-horses', 'river-valley', 'snowy-range'],
  'song-kul-nomad-circuit': ['jeep-river', 'forest-horses', 'river-valley'],
  'issyk-kul-grand-loop': ['river-valley', 'jeep-river', 'valley-horses'],
  'jyrgalan-valleys': ['forest-horses', 'valley-horses', 'snowy-range'],
  'kel-suu-frontier-lake': ['snowy-range', 'jeep-river', 'river-valley'],
};
const EXPERIENCE_PHOTOS = { 'horse-riding': 'valley-horses', 'jeti-oguz-day-trek': 'river-valley' };

async function main() {
  const pool = getPool();
  await migrate(pool, { log: () => {} });
  const existing = await q1('SELECT count(*)::int AS n FROM tours');
  if (existing.n > 0 && !RESET) {
    console.log('Content already seeded — use `npm run seed -- --reset` to replace it.');
    return;
  }
  if (RESET) {
    await pool.query(`UPDATE enquiries SET tour_id = NULL, departure_id = NULL, experience_id = NULL`);
    await pool.query(`TRUNCATE tours, experiences, faq_items, testimonials, pages, regions, places, glossary, media, entity_versions RESTART IDENTITY CASCADE`);
    await pool.query(`DELETE FROM translations WHERE entity <> 'none'`);
  }

  // Regions, places, glossary
  const regionIds = {};
  for (const r of regions) {
    const row = await q1('INSERT INTO regions (slug, lat, lon, sort_order) VALUES ($1,$2,$3,$4) RETURNING id', [r.slug, r.lat, r.lon, r.sort_order ?? 0]);
    regionIds[r.slug] = row.id;
    await tx((c) => saveTranslations(c, 'region', row.id, r.i18n, ['name']));
  }
  for (const p of places) {
    const row = await q1('INSERT INTO places (key, kind, lat, lon) VALUES ($1,$2,$3,$4) RETURNING id', [p.key, p.kind, p.lat, p.lon]);
    await tx((c) => saveTranslations(c, 'place', row.id, p.i18n, ['name']));
  }
  for (const g of glossary) {
    const row = await q1('INSERT INTO glossary (key) VALUES ($1) RETURNING id', [g.key]);
    await tx((c) => saveTranslations(c, 'glossary', row.id, g.i18n, ['term']));
  }
  console.log(`regions ${regions.length}, places ${places.length}, glossary ${glossary.length}`);

  // Tours with placeholder images, itinerary, tiers, supplements, departures
  const tourIds = {};
  for (const t of tours) {
    const mediaIds = [];
    for (const name of TOUR_PHOTOS[t.slug] || ['valley-horses']) mediaIds.push(await photo(name));
    const data = {
      ...t,
      region_id: regionIds[t.region],
      route_places: ROUTES[t.slug] || [],
      hero_media_id: mediaIds[0],
      gallery_media_ids: mediaIds.slice(1),
      tiers: t.tiers.map((x) => ({ ...x, valid_from: VALID_FROM, valid_to: VALID_TO })),
    };
    const id = await saveTourWorking(null, data, { parts: ['basics', 'content', 'days', 'prices'] });
    tourIds[t.slug] = id;
    for (const d of t.departures || []) {
      await q(
        'INSERT INTO departures (tour_id, start_date, end_date, seats_total, seats_held, status, price_override_usd_cents) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [id, d.start_date, d.end_date, d.seats_total ?? 12, d.seats_held ?? 0, d.status || 'open', d.price_override_usd != null ? d.price_override_usd * 100 : null],
      );
    }
    await publishTour(id);
    console.log(`tour ${t.code} ${t.slug} published (${t.days.length} days, ${t.departures?.length || 0} departures)`);
  }

  // Experiences
  for (const x of experiences) {
    const id = await saveExperienceWorking(null, {
      ...x,
      region_id: regionIds[x.region],
      media_id: EXPERIENCE_PHOTOS[x.slug] ? await photo(EXPERIENCE_PHOTOS[x.slug]) : null,
      addable_to_tours: (x.addable_to_tours || []).map((s) => tourIds[s]).filter(Boolean),
      from_price_usd: x.from_price_usd,
    });
    await publishExperience(id);
  }
  console.log(`experiences ${experiences.length} published`);

  // FAQ
  for (const f of faq.filter((x) => !['payment', 'cancellation'].includes(x.group))) {
    const row = await q1("INSERT INTO faq_items (group_key, sort_order, status) VALUES ($1,$2,'published') RETURNING id", [f.group, f.sort_order ?? 100]);
    await tx((c) => saveTranslations(c, 'faq', row.id, f.i18n, FIELDS.faq.fields));
  }
  console.log(`faq ${(await q('SELECT count(*)::int AS n FROM faq_items'))[0].n}`);

  // Sample testimonials stay drafts — never published as genuine reviews.
  for (const s of sampleTestimonials) {
    const row = await q1(
      "INSERT INTO testimonials (status, source, author_name, author_country, rating, review_date, tour_id) VALUES ('draft','sample',$1,$2,$3,$4,$5) RETURNING id",
      [s.author_name, s.author_country || '', s.rating, s.review_date, tourIds[s.tour_slug] || null],
    );
    await tx((c) => saveTranslations(c, 'testimonial', row.id, s.i18n, ['quote']));
  }

  // Pages
  for (const [key, p] of Object.entries(pages).filter(([k]) => !['privacy', 'terms', 'cookies'].includes(k))) {
    const { version, effective_date, ...i18n } = p;
    await savePageWorking(key, { version, effective_date, i18n });
    await publishPage(key);
  }
  console.log(`pages ${(await q('SELECT count(*)::int AS n FROM pages'))[0].n} published`);
}

main()
  .then(() => closeDb())
  .catch(async (err) => {
    console.error(err);
    await closeDb();
    process.exit(1);
  });
