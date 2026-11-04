// Editorial content: working copies in normalised tables, published snapshots in
// `published_data`, version history in `entity_versions` (ADM-06, ADM-10).
// Draft → preview → publish: editors change the working copy; the public site reads
// only the published snapshot; publishing copies working → snapshot and records a version.
import { q, q1, tx } from '../lib/db/index.js';
import { LANGS } from '../config.js';
import { FIELDS, loadTranslations, saveTranslations, missingFields } from './i18n-content.js';
import { getMediaMap, mediaProblems } from './media.js';
import { invalidateCatalogue } from './catalogue.js';
import { audit } from './audit.js';

const dollarsToCents = (v) => (v === '' || v === null || v === undefined ? null : Math.round(Number(v) * 100));

// ---------------------------------------------------------------- pages registry

export const PAGE_DEFS = {
  home: ['seo_title', 'seo_description', 'hero_title', 'hero_lead', 'tours_title', 'tours_lead', 'proof_title', 'proof_1_title', 'proof_1_text', 'proof_2_title', 'proof_2_text', 'proof_3_title', 'proof_3_text', 'experiences_title', 'experiences_lead', 'map_title', 'map_lead', 'reviews_title', 'partner_teaser_title', 'partner_teaser_text', 'cta_title', 'cta_text'],
  tours: ['seo_title', 'seo_description', 'title', 'lead'],
  experiences: ['seo_title', 'seo_description', 'title', 'lead'],
  partners: ['seo_title', 'seo_description', 'title', 'lead', 'who_title', 'who_text', 'standards_title', 'standard_safety', 'standard_pay', 'standard_environment', 'steps_title', 'step_1', 'step_2', 'step_3', 'form_title', 'form_lead'],
  about: ['seo_title', 'seo_description', 'title', 'lead', 'meaning_title', 'meaning_text', 'team_title', 'team_text', 'responsible_title', 'responsible_text', 'licences_title', 'licences_text'],
  plan: ['seo_title', 'seo_description', 'title', 'lead', 'channels_title', 'channels_text', 'response_promise'],
  thank_you: ['title', 'lead', 'next_steps'],
  faq: ['seo_title', 'seo_description', 'title', 'lead'],
  privacy: ['seo_title', 'seo_description', 'title', 'body'],
  terms: ['seo_title', 'seo_description', 'title', 'body'],
  cookies: ['seo_title', 'seo_description', 'title', 'body'],
};
export const LEGAL_PAGES = ['privacy', 'terms', 'cookies'];
export const MULTILINE_PAGE_FIELDS = /(_text|_lead|^lead|body|next_steps|meaning_text|who_text|responsible_text|standard_|step_|response_promise|channels_text|seo_description|hero_lead)/;

// ---------------------------------------------------------------- tours

const TOUR_COLUMNS = ['code', 'slug', 'region_id', 'duration_days', 'difficulty', 'max_altitude_m', 'group_max', 'season_months', 'peak_months', 'activities', 'permit_required', 'permit_lead_days', 'hero_media_id', 'gallery_media_ids', 'route_places', 'sort_order', 'featured'];

/** Full working copy of a tour in snapshot shape. */
export async function loadTourWorking(id) {
  const t = await q1('SELECT * FROM tours WHERE id = $1', [id]);
  if (!t) return null;
  const [days, tiers, supplements, region] = await Promise.all([
    q('SELECT * FROM itinerary_days WHERE tour_id = $1 ORDER BY day_no', [id]),
    q('SELECT * FROM price_tiers WHERE tour_id = $1 ORDER BY season, min_pax', [id]),
    q('SELECT * FROM supplements WHERE tour_id = $1 ORDER BY id', [id]),
    t.region_id ? q1('SELECT * FROM regions WHERE id = $1', [t.region_id]) : null,
  ]);
  const [tTr, dTr, sTr, rTr] = await Promise.all([
    loadTranslations('tour', [id]),
    loadTranslations('day', days.map((d) => d.id)),
    loadTranslations('supplement', supplements.map((s) => s.id)),
    region ? loadTranslations('region', [region.id]) : new Map(),
  ]);
  const media = await getMediaMap([t.hero_media_id, ...(t.gallery_media_ids || [])]);
  return {
    id: t.id,
    code: t.code,
    slug: t.slug,
    status: t.status,
    region_id: t.region_id,
    region: region ? { slug: region.slug, i18n: rTr.get(region.id) } : null,
    duration_days: t.duration_days,
    difficulty: t.difficulty,
    max_altitude_m: t.max_altitude_m,
    group_max: t.group_max,
    season_months: t.season_months,
    peak_months: t.peak_months,
    activities: t.activities,
    permit_required: t.permit_required,
    permit_lead_days: t.permit_lead_days,
    hero_media_id: t.hero_media_id,
    gallery_media_ids: t.gallery_media_ids,
    route_places: t.route_places,
    hero: media.get(t.hero_media_id) || null,
    gallery: (t.gallery_media_ids || []).map((m) => media.get(m)).filter(Boolean),
    sort_order: t.sort_order,
    featured: t.featured,
    i18n: tTr.get(id),
    days: days.map((d) => ({ day_no: d.day_no, distance_km: d.distance_km, ascent_m: d.ascent_m, overnight: d.overnight, meals: d.meals, i18n: dTr.get(d.id) })),
    tiers: tiers.map((x) => ({ id: x.id, season: x.season, min_pax: x.min_pax, max_pax: x.max_pax, price_usd_cents: x.price_usd_cents, valid_from: x.valid_from, valid_to: x.valid_to })),
    supplements: supplements.map((s) => ({ type: s.type, price_usd_cents: s.price_usd_cents, unit: s.unit, i18n: sTr.get(s.id) })),
    has_unpublished_changes: t.has_unpublished_changes,
    published_at: t.published_at,
    updated_at: t.updated_at,
  };
}

function normaliseTour(data) {
  const intArr = (a) => (Array.isArray(a) ? a : a ? String(a).split(',') : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const strArr = (a) => (Array.isArray(a) ? a : a ? String(a).split(',') : []).map((s) => String(s).trim()).filter(Boolean);
  const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
  return {
    code: data.code || null,
    slug: String(data.slug || '').trim().toLowerCase(),
    region_id: num(data.region_id),
    duration_days: num(data.duration_days) || 1,
    difficulty: data.difficulty || 'moderate',
    max_altitude_m: num(data.max_altitude_m),
    group_max: num(data.group_max) || 12,
    season_months: intArr(data.season_months).filter((m) => m <= 12),
    peak_months: intArr(data.peak_months).filter((m) => m <= 12),
    activities: strArr(data.activities),
    permit_required: data.permit_required === true || data.permit_required === 'on' || data.permit_required === 'true',
    permit_lead_days: num(data.permit_lead_days),
    hero_media_id: num(data.hero_media_id),
    gallery_media_ids: intArr(data.gallery_media_ids),
    route_places: strArr(data.route_places),
    sort_order: num(data.sort_order) ?? 100,
    featured: data.featured === true || data.featured === 'on' || data.featured === 'true',
  };
}

/** Partial update of a tour's working copy. `parts` selects which sections to replace. */
export async function saveTourWorking(id, data, { parts = ['basics', 'content', 'days', 'prices'], userId = null } = {}) {
  return tx(async (c) => {
    let tourId = id;
    if (parts.includes('basics')) {
      const v = normaliseTour(data);
      const values = TOUR_COLUMNS.map((k) => v[k]);
      if (tourId) {
        const sets = TOUR_COLUMNS.map((k, i) => `${k} = $${i + 2}`).join(', ');
        await c.query(`UPDATE tours SET ${sets}, has_unpublished_changes = true, updated_at = now() WHERE id = $1`, [tourId, ...values]);
      } else {
        const res = await c.query(
          `INSERT INTO tours (${TOUR_COLUMNS.join(', ')}) VALUES (${TOUR_COLUMNS.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
          values,
        );
        tourId = res.rows[0].id;
      }
    } else {
      await c.query('UPDATE tours SET has_unpublished_changes = true, updated_at = now() WHERE id = $1', [tourId]);
    }
    if (parts.includes('content')) await saveTranslations(c, 'tour', tourId, data.i18n || {}, FIELDS.tour.fields);
    if (parts.includes('days')) {
      const old = (await c.query('SELECT id FROM itinerary_days WHERE tour_id = $1', [tourId])).rows.map((r) => r.id);
      if (old.length) await c.query("DELETE FROM translations WHERE entity = 'day' AND entity_id = ANY($1::int[])", [old]);
      await c.query('DELETE FROM itinerary_days WHERE tour_id = $1', [tourId]);
      const days = (data.days || []).filter((d) => d && d.day_no !== undefined && d.day_no !== '');
      for (const d of days) {
        const r = await c.query(
          'INSERT INTO itinerary_days (tour_id, day_no, distance_km, ascent_m, overnight, meals) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
          [tourId, Number(d.day_no), d.distance_km === '' || d.distance_km == null ? null : Number(d.distance_km), d.ascent_m === '' || d.ascent_m == null ? null : Number(d.ascent_m), d.overnight || null, Array.isArray(d.meals) ? d.meals.join(',') : d.meals || ''],
        );
        await saveTranslations(c, 'day', r.rows[0].id, d.i18n || {}, FIELDS.day.fields);
      }
    }
    let priceDiff = null;
    if (parts.includes('prices')) {
      const before = {
        tiers: (await c.query('SELECT season, min_pax, max_pax, price_usd_cents, valid_from, valid_to FROM price_tiers WHERE tour_id = $1 ORDER BY season, min_pax', [tourId])).rows,
        supplements: (await c.query('SELECT type, price_usd_cents, unit FROM supplements WHERE tour_id = $1 ORDER BY id', [tourId])).rows,
      };
      priceDiff = { before };
      await c.query('DELETE FROM price_tiers WHERE tour_id = $1', [tourId]);
      for (const t of (data.tiers || []).filter((x) => x && x.min_pax !== '' && x.min_pax != null)) {
        const cents = t.price_usd_cents ?? dollarsToCents(t.price_usd);
        await c.query(
          'INSERT INTO price_tiers (tour_id, season, min_pax, max_pax, price_usd_cents, valid_from, valid_to) VALUES ($1,$2,$3,$4,$5,$6,$7)',
          [tourId, t.season || 'peak', Number(t.min_pax), Number(t.max_pax), cents, t.valid_from || null, t.valid_to || null],
        );
      }
      const oldS = (await c.query('SELECT id FROM supplements WHERE tour_id = $1', [tourId])).rows.map((r) => r.id);
      if (oldS.length) await c.query("DELETE FROM translations WHERE entity = 'supplement' AND entity_id = ANY($1::int[])", [oldS]);
      await c.query('DELETE FROM supplements WHERE tour_id = $1', [tourId]);
      for (const s of (data.supplements || []).filter((x) => x && x.type)) {
        const cents = s.price_usd_cents ?? dollarsToCents(s.price_usd);
        const r = await c.query('INSERT INTO supplements (tour_id, type, price_usd_cents, unit) VALUES ($1,$2,$3,$4) RETURNING id', [tourId, s.type, cents, s.unit || 'per_person']);
        await saveTranslations(c, 'supplement', r.rows[0].id, s.i18n || {}, FIELDS.supplement.fields);
      }
    }
    if (priceDiff) {
      priceDiff.after = {
        tiers: (await c.query('SELECT season, min_pax, max_pax, price_usd_cents, valid_from, valid_to FROM price_tiers WHERE tour_id = $1 ORDER BY season, min_pax', [tourId])).rows,
        supplements: (await c.query('SELECT type, price_usd_cents, unit FROM supplements WHERE tour_id = $1 ORDER BY id', [tourId])).rows,
      };
    }
    await c.query(
      `INSERT INTO audit_log (user_id, user_email, action, entity, entity_id, diff)
       VALUES ($1, (SELECT email FROM users WHERE id = $1), $2, 'tour', $3, $4::jsonb)`,
      [userId, id ? 'update' : 'create', String(tourId), JSON.stringify({ parts, ...(priceDiff ? { prices: priceDiff } : {}) })],
    );
    return tourId;
  });
}

/** Completeness of a working tour: missing translated fields per language (ADM-05). */
export function tourCompleteness(tour) {
  const missing = [];
  for (const m of missingFields(tour.i18n, FIELDS.tour.required)) missing.push({ ...m, where: 'tour' });
  tour.days.forEach((d) => {
    for (const m of missingFields(d.i18n, FIELDS.day.required)) missing.push({ ...m, where: `day ${d.day_no}` });
  });
  tour.supplements.forEach((s) => {
    for (const m of missingFields(s.i18n, FIELDS.supplement.required)) missing.push({ ...m, where: `supplement ${s.type}` });
  });
  const byLang = Object.fromEntries(LANGS.map((l) => [l, missing.filter((m) => m.lang === l).length]));
  return { complete: missing.length === 0, missing, byLang };
}

/** Problems that block publishing (ADM-07 media rights + alt text; minimum data). */
export function tourPublishProblems(tour) {
  const problems = [];
  if (!tour.i18n?.en?.title) problems.push({ code: 'missing_title' });
  if (!tour.tiers.length) problems.push({ code: 'missing_prices' });
  if (tour.days.length !== tour.duration_days) problems.push({ code: 'days_mismatch', days: tour.days.length, duration: tour.duration_days });
  for (const m of [tour.hero, ...tour.gallery].filter(Boolean)) {
    const p = mediaProblems(m);
    if (p.length) problems.push({ code: 'media', media_id: m.id, problems: p });
  }
  return problems;
}

async function recordVersion(c, entity, id, data, userId, note) {
  await c.query('INSERT INTO entity_versions (entity, entity_id, data, note, created_by) VALUES ($1,$2,$3::jsonb,$4,$5)', [entity, id, JSON.stringify(data), note || null, userId || null]);
}

export class PublishBlockedError extends Error {
  constructor(problems) {
    super('Publishing blocked');
    this.status = 422;
    this.problems = problems;
  }
}

export async function publishTour(id, { userId = null, force = false } = {}) {
  const working = await loadTourWorking(id);
  if (!working) throw Object.assign(new Error('Not found'), { status: 404 });
  const problems = tourPublishProblems(working);
  if (problems.length && !force) throw new PublishBlockedError(problems);
  await tx(async (c) => {
    await c.query(
      "UPDATE tours SET status = 'published', published_data = $2::jsonb, published_at = now(), has_unpublished_changes = false WHERE id = $1",
      [id, JSON.stringify({ ...working, status: 'published' })],
    );
    await recordVersion(c, 'tour', id, working, userId, 'publish');
  });
  await audit({ userId, action: 'publish', entity: 'tour', entityId: id });
  invalidateCatalogue();
  return working;
}

export async function setTourStatus(id, status, { userId = null } = {}) {
  await q('UPDATE tours SET status = $2, updated_at = now() WHERE id = $1', [id, status]);
  await audit({ userId, action: `status:${status}`, entity: 'tour', entityId: id });
  invalidateCatalogue();
}

// ---------------------------------------------------------------- experiences

export async function loadExperienceWorking(id) {
  const e = await q1('SELECT * FROM experiences WHERE id = $1', [id]);
  if (!e) return null;
  const tr = await loadTranslations('experience', [id]);
  const region = e.region_id ? await q1('SELECT * FROM regions WHERE id = $1', [e.region_id]) : null;
  const rTr = region ? await loadTranslations('region', [region.id]) : new Map();
  const media = await getMediaMap([e.media_id]);
  const tours = e.addable_to_tours?.length ? await q('SELECT id, slug FROM tours WHERE id = ANY($1::int[])', [e.addable_to_tours]) : [];
  return {
    id: e.id,
    slug: e.slug,
    status: e.status,
    region_id: e.region_id,
    region: region ? { slug: region.slug, i18n: rTr.get(region.id) } : null,
    duration_minutes: e.duration_minutes,
    from_price_usd_cents: e.from_price_usd_cents,
    addable_to_tours: e.addable_to_tours,
    addable_tour_slugs: tours.map((t) => t.slug),
    media_id: e.media_id,
    media: media.get(e.media_id) || null,
    icon: e.icon,
    sort_order: e.sort_order,
    i18n: tr.get(id),
    has_unpublished_changes: e.has_unpublished_changes,
    published_at: e.published_at,
  };
}

export async function saveExperienceWorking(id, data, { userId = null } = {}) {
  const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
  const toursIds = (Array.isArray(data.addable_to_tours) ? data.addable_to_tours : data.addable_to_tours ? [data.addable_to_tours] : []).map(Number).filter(Boolean);
  const vals = [
    String(data.slug || '').trim().toLowerCase(),
    num(data.region_id),
    num(data.duration_minutes),
    data.from_price_usd_cents ?? dollarsToCents(data.from_price_usd),
    toursIds,
    num(data.media_id),
    data.icon || 'mountain',
    num(data.sort_order) ?? 100,
  ];
  return tx(async (c) => {
    let expId = id;
    if (expId) {
      await c.query(
        `UPDATE experiences SET slug=$2, region_id=$3, duration_minutes=$4, from_price_usd_cents=$5, addable_to_tours=$6, media_id=$7, icon=$8, sort_order=$9,
         has_unpublished_changes = true, updated_at = now() WHERE id = $1`,
        [expId, ...vals],
      );
    } else {
      expId = (
        await c.query(
          'INSERT INTO experiences (slug, region_id, duration_minutes, from_price_usd_cents, addable_to_tours, media_id, icon, sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',
          vals,
        )
      ).rows[0].id;
    }
    await saveTranslations(c, 'experience', expId, data.i18n || {}, FIELDS.experience.fields);
    await c.query('INSERT INTO audit_log (user_id, action, entity, entity_id) VALUES ($1,$2,$3,$4)', [userId, id ? 'update' : 'create', 'experience', String(expId)]);
    return expId;
  });
}

export function experienceProblems(exp) {
  const problems = [];
  if (!exp.i18n?.en?.title) problems.push({ code: 'missing_title' });
  if (exp.media) {
    const p = mediaProblems(exp.media);
    if (p.length) problems.push({ code: 'media', media_id: exp.media.id, problems: p });
  }
  return problems;
}

export async function publishExperience(id, { userId = null } = {}) {
  const working = await loadExperienceWorking(id);
  if (!working) throw Object.assign(new Error('Not found'), { status: 404 });
  const problems = experienceProblems(working);
  if (problems.length) throw new PublishBlockedError(problems);
  await tx(async (c) => {
    await c.query("UPDATE experiences SET status='published', published_data=$2::jsonb, published_at=now(), has_unpublished_changes=false WHERE id=$1", [id, JSON.stringify({ ...working, status: 'published' })]);
    await recordVersion(c, 'experience', id, working, userId, 'publish');
  });
  await audit({ userId, action: 'publish', entity: 'experience', entityId: id });
  invalidateCatalogue();
}

export async function setExperienceStatus(id, status, { userId = null } = {}) {
  await q('UPDATE experiences SET status = $2, updated_at = now() WHERE id = $1', [id, status]);
  await audit({ userId, action: `status:${status}`, entity: 'experience', entityId: id });
  invalidateCatalogue();
}

// ---------------------------------------------------------------- pages

export async function loadPageWorking(key) {
  const p = await q1('SELECT * FROM pages WHERE key = $1', [key]);
  if (!p) return null;
  const tr = await loadTranslations('page', [p.id]);
  return { id: p.id, key: p.key, status: p.status, version: p.version, effective_date: p.effective_date, i18n: tr.get(p.id), has_unpublished_changes: p.has_unpublished_changes, published_at: p.published_at };
}

export async function savePageWorking(key, data, { userId = null } = {}) {
  const fields = PAGE_DEFS[key];
  if (!fields) throw Object.assign(new Error('Unknown page'), { status: 404 });
  return tx(async (c) => {
    let row = (await c.query('SELECT id FROM pages WHERE key = $1', [key])).rows[0];
    if (!row) row = (await c.query('INSERT INTO pages (key) VALUES ($1) RETURNING id', [key])).rows[0];
    await c.query('UPDATE pages SET version = $2, effective_date = $3, has_unpublished_changes = true, updated_at = now() WHERE id = $1', [row.id, data.version || null, data.effective_date || null]);
    await saveTranslations(c, 'page', row.id, data.i18n || {}, fields);
    await c.query('INSERT INTO audit_log (user_id, action, entity, entity_id) VALUES ($1,$2,$3,$4)', [userId, 'update', 'page', key]);
    return row.id;
  });
}

export function pageCompleteness(key, page) {
  return missingFields(page?.i18n || {}, PAGE_DEFS[key] || []);
}

export async function publishPage(key, { userId = null } = {}) {
  const working = await loadPageWorking(key);
  if (!working) throw Object.assign(new Error('Not found'), { status: 404 });
  if (!working.i18n?.en?.title && !working.i18n?.en?.hero_title) throw new PublishBlockedError([{ code: 'missing_title' }]);
  await tx(async (c) => {
    await c.query("UPDATE pages SET status='published', published_data=$2::jsonb, published_at=now(), has_unpublished_changes=false WHERE id=$1", [working.id, JSON.stringify(working)]);
    await recordVersion(c, 'page', working.id, working, userId, 'publish');
  });
  await audit({ userId, action: 'publish', entity: 'page', entityId: key });
  invalidateCatalogue();
}

// ---------------------------------------------------------------- versions

export async function listVersions(entity, id) {
  return q(
    `SELECT v.id, v.note, v.created_at, u.email AS created_by_email
     FROM entity_versions v LEFT JOIN users u ON u.id = v.created_by
     WHERE v.entity = $1 AND v.entity_id = $2 ORDER BY v.created_at DESC, v.id DESC LIMIT 50`,
    [entity, id],
  );
}

/** One-click restore: load a version into the working copy and republish it (ADM-10). */
export async function restoreVersion(versionId, { userId = null } = {}) {
  const v = await q1('SELECT * FROM entity_versions WHERE id = $1', [versionId]);
  if (!v) throw Object.assign(new Error('Version not found'), { status: 404 });
  const d = v.data;
  if (v.entity === 'tour') {
    await saveTourWorking(v.entity_id, d, { userId });
    await publishTour(v.entity_id, { userId, force: true });
  } else if (v.entity === 'experience') {
    await saveExperienceWorking(v.entity_id, d, { userId });
    await publishExperience(v.entity_id, { userId });
  } else if (v.entity === 'page') {
    await savePageWorking(d.key, d, { userId });
    await publishPage(d.key, { userId });
  }
  await audit({ userId, action: 'restore', entity: v.entity, entityId: v.entity_id, diff: { version_id: v.id } });
  return v;
}
