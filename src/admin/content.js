// Structured content editors (ADM-04..07, ADM-10): tours with itinerary, prices,
// supplements and departures; experiences; pages; FAQ; testimonials.
import { html, raw } from '../lib/html.js';
import { q, q1, tx } from '../lib/db/index.js';
import { LANGS } from '../config.js';
import { FIELDS, loadTranslations, saveTranslations, missingFields } from '../services/i18n-content.js';
import {
  loadTourWorking, saveTourWorking, publishTour, setTourStatus, tourCompleteness, tourPublishProblems, PublishBlockedError,
  loadExperienceWorking, saveExperienceWorking, publishExperience, setExperienceStatus, experienceProblems,
  loadPageWorking, savePageWorking, publishPage, PAGE_DEFS, LEGAL_PAGES, MULTILINE_PAGE_FIELDS, pageCompleteness,
  listVersions, restoreVersion,
} from '../services/content.js';
import { invalidateCatalogue } from '../services/catalogue.js';
import { listMedia } from '../services/media.js';
import { audit } from '../services/audit.js';
import { mediaUrl } from '../web/ui.js';
import {
  adminPage, csrfField, field, input, select, checkbox, i18nRows, completenessBadges, statusBadge, fmtDate, usd, ROLE_CAN,
} from './layout.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ACTIVITIES = ['trekking', 'horse-riding', 'culture', 'lakes', 'road-trip', 'hot-springs'];
const DIFFICULTIES = ['easy', 'moderate', 'challenging', 'strenuous'];
const OVERNIGHT = ['yurt', 'guesthouse', 'tent', 'hotel'];
const SUP_TYPES = [['single_room', 'Single room'], ['private_transfer', 'Private transfer'], ['extra_horse', 'Extra horse']];
const UNITS = [['per_person', 'per person'], ['per_group', 'per group'], ['per_day', 'per day'], ['per_room', 'per room']];

const thumb = (m) => {
  const v = (m?.variants || []).find((x) => x.format === 'webp' && x.w <= 480) || (m?.variants || [])[0];
  return v ? html`<img class="thumb" src="${mediaUrl(v.key)}" alt="" width="96" height="64" loading="lazy">` : html`<span class="thumb thumb--empty"></span>`;
};

function problemsList(problems) {
  if (!problems.length) return '';
  const text = (p) => {
    if (p.code === 'media') return `Image #${p.media_id}: ${p.problems.map((x) => (x.startsWith('alt:') ? `missing ${x.slice(4).toUpperCase()} alt text` : x.startsWith('caption') ? '' : x === 'licence' ? 'missing licence' : x === 'credit' ? 'missing credit' : x === 'licence_expired' ? 'licence expired' : x)).filter(Boolean).join(', ')}`;
    if (p.code === 'days_mismatch') return `Itinerary has ${p.days} day(s) but duration is ${p.duration}`;
    if (p.code === 'missing_prices') return 'No price tiers';
    if (p.code === 'missing_title') return 'English title is missing';
    return p.code;
  };
  return html`<div class="flash flash--err" role="alert"><strong>Publishing is blocked until these are fixed:</strong><ul>${problems.map((p) => html`<li>${text(p)}</li>`)}</ul></div>`;
}

function blockedRedirect(ctx, base, err) {
  if (err instanceof PublishBlockedError) {
    const msg = err.problems.map((p) => (p.code === 'media' ? `Image #${p.media_id}: ${p.problems.join(', ')}` : p.code)).join('; ');
    return ctx.redirect(`${base}?err=${encodeURIComponent(`Publishing blocked — ${msg}`)}`, 303);
  }
  throw err;
}

function versionsTable(ctx, versions, entity) {
  if (!versions.length) return html`<p class="muted">No published versions yet.</p>`;
  return html`<table class="atable atable--compact"><thead><tr><th>Published</th><th>By</th><th></th></tr></thead><tbody>
    ${versions.map(
      (v, i) => html`<tr><td>${fmtDate(v.created_at)}${i === 0 ? html` <span class="badge badge--ok">current</span>` : ''}</td><td>${v.created_by_email || '—'}</td>
      <td>${i === 0 ? '' : html`<form method="post" action="/admin/versions/${v.id}/restore" data-confirm="Restore this version and republish it?">${csrfField(ctx)}<input type="hidden" name="back" value="${entity}"><button class="abtn abtn--sm" type="submit">Restore</button></form>`}</td></tr>`,
    )}</tbody></table>`;
}

export function registerContentAdmin(router, { guard }) {
  const G = ROLE_CAN.content;

  // ================================================================ tours
  router.get('/admin/tours', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const rows = await q('SELECT id FROM tours ORDER BY status = \'archived\', sort_order, id');
    const tours = await Promise.all(rows.map((r) => loadTourWorking(r.id)));
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Tours',
        active: '/admin/tours',
        body: html`<div class="head-row"><h1>Tours</h1><a class="abtn abtn--primary" href="/admin/tours/new">New tour</a></div>
      <table class="atable"><thead><tr><th></th><th>Tour</th><th>Status</th><th>Translations</th><th>From</th><th>Updated</th></tr></thead><tbody>
        ${tours.map((t) => {
          const c = tourCompleteness(t);
          const from = t.tiers.length ? Math.min(...t.tiers.map((x) => x.price_usd_cents)) : null;
          return html`<tr><td>${thumb(t.hero)}</td><td><a href="/admin/tours/${t.id}"><strong>${t.i18n.en?.title || t.slug}</strong></a><br><span class="small muted">${t.code || ''} · /${t.slug}</span></td>
            <td>${statusBadge(t.status)}${t.has_unpublished_changes && t.status === 'published' ? html` <span class="badge badge--warn">unpublished changes</span>` : ''}</td>
            <td>${completenessBadges(c.byLang)}</td><td>${from != null ? `USD ${usd(from)}` : '—'}</td><td class="small">${fmtDate(t.updated_at)}</td></tr>`;
        })}
      </tbody></table>`,
      }),
    );
  });

  router.get('/admin/tours/new', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const regions = await q('SELECT id, slug FROM regions ORDER BY sort_order');
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'New tour',
        active: '/admin/tours',
        body: html`<h1>New tour</h1>
      <form method="post" action="/admin/tours/new" class="aform aform--narrow">
        ${csrfField(ctx)}
        ${field('Slug (URL)', input('slug', '', { id: 'slug', required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*' }), { id: 'slug', hint: 'Lowercase letters, numbers and hyphens, e.g. ala-kul-pass-trek. Same in all languages.' })}
        ${field('English title', input('title', '', { id: 'title', required: true }), { id: 'title' })}
        ${field('Region', select('region_id', '', regions.map((r) => [r.id, r.slug]), { id: 'region' }), { id: 'region' })}
        ${field('Duration (days)', input('duration_days', 5, { id: 'dur', type: 'number', min: 1, max: 60 }), { id: 'dur' })}
        <button class="abtn abtn--primary" type="submit">Create draft</button>
      </form>`,
      }),
    );
  });

  router.post('/admin/tours/new', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const b = await ctx.body();
    try {
      const id = await saveTourWorking(null, { ...b, i18n: { en: { title: b.title } } }, { parts: ['basics', 'content'], userId: ctx.state.user.id });
      ctx.redirect(`/admin/tours/${id}?ok=saved`, 303);
    } catch (err) {
      if (err.code === '23505' || err.code === '23514') return ctx.redirect(`/admin/tours/new?err=${encodeURIComponent('That slug is already used or invalid.')}`, 303);
      throw err;
    }
  });

  router.get('/admin/tours/:id', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const id = Number(ctx.params.id);
    if (!Number.isInteger(id)) return null;
    const tour = await loadTourWorking(id);
    if (!tour) return null;
    const [regions, places, media, departures, versions] = await Promise.all([
      q('SELECT id, slug FROM regions ORDER BY sort_order'),
      q('SELECT key FROM places ORDER BY id'),
      listMedia(),
      q('SELECT * FROM departures WHERE tour_id = $1 ORDER BY start_date', [id]),
      listVersions('tour', id),
    ]);
    const comp = tourCompleteness(tour);
    const problems = tourPublishProblems(tour);
    const mediaOpts = media.map((m) => [m.id, `#${m.id} ${m.i18n.en?.caption || m.i18n.en?.alt || ''}`.slice(0, 80)]);
    const days = [...tour.days, { day_no: '', i18n: {} }];
    const tiers = [...tour.tiers, { season: 'peak' }];
    const sups = [...tour.supplements, { type: '', i18n: {} }];
    const body = html`<p class="small"><a href="/admin/tours">← Tours</a></p>
    <div class="head-row">
      <h1>${tour.i18n.en?.title || tour.slug}</h1>
      <div class="head-actions">
        ${statusBadge(tour.status)} ${tour.has_unpublished_changes ? html`<span class="badge badge--warn">unpublished changes</span>` : ''}
        <a class="abtn" href="/en/tours/${tour.slug}?preview=1" target="_blank" rel="noopener">Preview</a>
        <form method="post" action="/admin/tours/${id}/publish">${csrfField(ctx)}<button class="abtn abtn--primary" type="submit"${problems.length ? raw(' disabled') : ''}>Publish</button></form>
        ${tour.status === 'published' ? html`<form method="post" action="/admin/tours/${id}/status" data-confirm="Unpublish this tour? It disappears from the public site.">${csrfField(ctx)}<input type="hidden" name="status" value="draft"><button class="abtn" type="submit">Unpublish</button></form>` : ''}
        ${tour.status !== 'archived' ? html`<form method="post" action="/admin/tours/${id}/status" data-confirm="Archive this tour?">${csrfField(ctx)}<input type="hidden" name="status" value="archived"><button class="abtn abtn--ghost" type="submit">Archive</button></form>` : ''}
      </div>
    </div>
    <p>Translations: ${completenessBadges(comp.byLang)}</p>
    ${problemsList(problems)}
    <nav class="tabs" aria-label="Tour sections"><a href="#basics">Basics</a><a href="#content">Content</a><a href="#itinerary">Itinerary</a><a href="#prices">Prices</a><a href="#departures">Departures</a><a href="#versions">Versions</a><a href="/admin/audit?entity=tour&id=${id}">Audit</a></nav>

    <section id="basics" class="panel"><h2>Basics</h2>
      <form method="post" action="/admin/tours/${id}/basics" class="aform grid-3">
        ${csrfField(ctx)}
        ${field('Code', input('code', tour.code, { id: 'code' }), { id: 'code' })}
        ${field('Slug', input('slug', tour.slug, { id: 'slug', required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*' }), { id: 'slug', hint: 'Changing it changes public URLs.' })}
        ${field('Region', select('region_id', tour.region_id, regions.map((r) => [r.id, r.slug]), { id: 'reg', empty: '—' }), { id: 'reg' })}
        ${field('Duration (days)', input('duration_days', tour.duration_days, { id: 'dd', type: 'number', min: 1, max: 60 }), { id: 'dd' })}
        ${field('Difficulty', select('difficulty', tour.difficulty, DIFFICULTIES.map((d) => [d, d]), { id: 'dif' }), { id: 'dif' })}
        ${field('Max altitude (m, approx.)', input('max_altitude_m', tour.max_altitude_m, { id: 'alt', type: 'number', min: 0, max: 8000 }), { id: 'alt' })}
        ${field('Max group size', input('group_max', tour.group_max, { id: 'gm', type: 'number', min: 1, max: 50 }), { id: 'gm' })}
        ${field('Sort order', input('sort_order', tour.sort_order, { id: 'so', type: 'number' }), { id: 'so' })}
        ${field('Permit lead time (days)', input('permit_lead_days', tour.permit_lead_days, { id: 'pl', type: 'number', min: 0 }), { id: 'pl' })}
        <div class="af span-3"><span class="af__label">Season months</span><div class="checks">${MONTHS.map((m, i) => checkbox('season_months[]', tour.season_months.includes(i + 1), m, i + 1))}</div></div>
        <div class="af span-3"><span class="af__label">Peak months (price season)</span><div class="checks">${MONTHS.map((m, i) => checkbox('peak_months[]', tour.peak_months.includes(i + 1), m, i + 1))}</div></div>
        <div class="af span-3"><span class="af__label">Activities</span><div class="checks">${ACTIVITIES.map((a) => checkbox('activities[]', tour.activities.includes(a), a, a))}</div></div>
        <div class="af span-3"><span class="af__label">Route on the schematic map (in order)</span>
          ${input('route_places', (tour.route_places || []).join(','), { id: 'rp', label: 'Route places' })}
          <p class="af__hint">Comma-separated place keys: ${places.map((p) => p.key).join(', ')}</p></div>
        <div class="af span-3 checks">${checkbox('permit_required', tour.permit_required, 'Border-zone permit required')} ${checkbox('featured', tour.featured, 'Signature tour (home page)')}</div>
        ${field('Hero image', select('hero_media_id', tour.hero_media_id, mediaOpts, { id: 'hero', empty: '—' }), { id: 'hero' })}
        <div class="af span-3"><span class="af__label">Gallery</span><div class="media-pick">
          ${media.map((m) => html`<label class="media-pick__item"><input type="checkbox" name="gallery_media_ids[]" value="${m.id}"${tour.gallery_media_ids.includes(m.id) ? raw(' checked') : ''}>${thumb(m)}<span class="small">#${m.id}</span></label>`)}
        </div></div>
        <div class="span-3"><button class="abtn abtn--primary" type="submit">Save basics</button></div>
      </form>
    </section>

    <section id="content" class="panel"><h2>Content</h2>
      <form method="post" action="/admin/tours/${id}/content" class="aform">
        ${csrfField(ctx)}
        ${i18nRows('i18n', tour.i18n, FIELDS.tour.fields, { multiline: FIELDS.tour.multiline, rows: { overview: 6, what_to_bring: 4 }, labels: { highlights: 'highlights (one per line)', included: 'included (one per line)', excluded: 'not included (one per line)', seo_title: 'SEO title (≤ 60)', seo_description: 'SEO description (≤ 155)' } })}
        <button class="abtn abtn--primary" type="submit">Save content</button>
      </form>
    </section>

    <section id="itinerary" class="panel"><h2>Itinerary</h2>
      <form method="post" action="/admin/tours/${id}/days" class="aform" data-repeat>
        ${csrfField(ctx)}
        ${days.map(
          (d, i) => html`<fieldset class="row-card" data-row>
          <legend>${d.day_no ? `Day ${d.day_no}` : 'Add a day'}</legend>
          <div class="grid-5">
            ${field('Day no.', input(`days[${i}][day_no]`, d.day_no, { type: 'number', min: 1, label: 'Day number' }))}
            ${field('Distance km', input(`days[${i}][distance_km]`, d.distance_km, { type: 'number', step: '0.1', min: 0, label: 'Distance km' }))}
            ${field('Ascent m', input(`days[${i}][ascent_m]`, d.ascent_m, { type: 'number', min: 0, label: 'Ascent m' }))}
            ${field('Overnight', select(`days[${i}][overnight]`, d.overnight, OVERNIGHT.map((o) => [o, o]), { empty: '—', label: 'Overnight' }))}
            <div class="af"><span class="af__label">Meals</span><div class="checks">${['B', 'L', 'D'].map((m) => checkbox(`days[${i}][meals][]`, (d.meals || '').split(',').includes(m), m, m))}</div></div>
          </div>
          ${i18nRows(`days[${i}][i18n]`, d.i18n, ['title', 'description'], { multiline: ['description'] })}
          ${d.day_no ? html`<label class="acheck small"><input type="checkbox" name="days[${i}][_remove]" value="1"> Remove this day</label>` : ''}
        </fieldset>`,
        )}
        <p class="af__hint">To add a day fill in the last block. Remove a day by ticking “Remove” (or clearing its day number), then save.</p>
        <button class="abtn abtn--primary" type="submit">Save itinerary</button>
      </form>
    </section>

    <section id="prices" class="panel"><h2>Prices</h2>
      <p class="af__hint">Whole US dollars per person. The estimate, the cards and the tour page all read these values after you publish (PRC-01). Every change is audit-logged with the old value.</p>
      <form method="post" action="/admin/tours/${id}/prices" class="aform">
        ${csrfField(ctx)}
        <h3>Group-size tiers</h3>
        <table class="atable atable--form"><thead><tr><th>Season</th><th>Min pax</th><th>Max pax</th><th>USD / person</th><th>Valid from</th><th>Valid to</th></tr></thead><tbody>
          ${tiers.map(
            (r, i) => html`<tr>
            <td>${select(`tiers[${i}][season]`, r.season, [['peak', 'peak'], ['shoulder', 'shoulder']], { label: 'Season' })}</td>
            <td>${input(`tiers[${i}][min_pax]`, r.min_pax, { type: 'number', min: 1, label: 'Min pax' })}</td>
            <td>${input(`tiers[${i}][max_pax]`, r.max_pax, { type: 'number', min: 1, label: 'Max pax' })}</td>
            <td>${input(`tiers[${i}][price_usd]`, usd(r.price_usd_cents), { type: 'number', min: 0, label: 'USD per person' })}</td>
            <td>${input(`tiers[${i}][valid_from]`, r.valid_from, { type: 'date', label: 'Valid from' })}</td>
            <td>${input(`tiers[${i}][valid_to]`, r.valid_to, { type: 'date', label: 'Valid to' })}</td></tr>`,
          )}
        </tbody></table>
        <p class="af__hint">Clear “Min pax” to delete a tier. The last row adds a new tier.</p>
        <h3>Supplements</h3>
        ${sups.map(
          (s, i) => html`<fieldset class="row-card"><div class="grid-3">
          ${field('Type', select(`supplements[${i}][type]`, s.type, SUP_TYPES, { empty: '— remove / none —', label: 'Supplement type' }))}
          ${field('USD', input(`supplements[${i}][price_usd]`, usd(s.price_usd_cents), { type: 'number', min: 0, label: 'Supplement USD' }))}
          ${field('Unit', select(`supplements[${i}][unit]`, s.unit, UNITS, { label: 'Unit' }))}
          </div>${i18nRows(`supplements[${i}][i18n]`, s.i18n, ['label'])}</fieldset>`,
        )}
        <button class="abtn abtn--primary" type="submit">Save prices</button>
      </form>
    </section>

    <section id="departures" class="panel"><h2>Departures</h2>
      <p class="af__hint">Departures are operational data and go live as soon as you save them (no publish needed).</p>
      <table class="atable atable--form"><thead><tr><th>Start</th><th>End</th><th>Seats</th><th>Held</th><th>Status</th><th>Price override USD</th><th></th></tr></thead><tbody>
      ${[...departures, {}].map(
        (d) => html`<tr><td colspan="7"><form method="post" action="/admin/tours/${id}/departures${d.id ? `/${d.id}` : ''}" class="inline-form">
          ${csrfField(ctx)}
          ${input('start_date', d.start_date, { type: 'date', required: true, label: 'Start date' })}
          ${input('end_date', d.end_date, { type: 'date', label: 'End date (auto if empty)' })}
          ${input('seats_total', d.seats_total ?? tour.group_max, { type: 'number', min: 1, label: 'Seats total' })}
          ${input('seats_held', d.seats_held ?? 0, { type: 'number', min: 0, label: 'Seats held' })}
          ${select('status', d.status || 'open', [['open', 'open'], ['guaranteed', 'guaranteed'], ['full', 'full'], ['cancelled', 'cancelled']], { label: 'Status' })}
          ${input('price_override_usd', usd(d.price_override_usd_cents), { type: 'number', min: 0, label: 'Price override USD' })}
          <button class="abtn abtn--sm${d.id ? '' : ' abtn--primary'}" type="submit">${d.id ? 'Save' : 'Add departure'}</button>
          ${d.id ? html`<button class="abtn abtn--sm abtn--ghost" type="submit" name="_delete" value="1" data-confirm-click="Delete this departure?">Delete</button>` : ''}
        </form></td></tr>`,
      )}
      </tbody></table>
    </section>

    <section id="versions" class="panel"><h2>Version history</h2>${versionsTable(ctx, versions, `/admin/tours/${id}`)}</section>`;
    ctx.html(200, adminPage({ ctx, title: tour.i18n.en?.title || tour.slug, active: '/admin/tours', body, wide: true }));
  });

  const tourPart = (part) => async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const id = Number(ctx.params.id);
    const b = await ctx.body({ limit: 512 * 1024 });
    if (part === 'days') b.days = (b.days || []).filter((d) => d && d.day_no !== '' && d.day_no !== undefined && !d._remove);
    if (part === 'basics') {
      for (const k of ['season_months', 'peak_months', 'activities', 'gallery_media_ids']) b[k] = b[k] || [];
    }
    try {
      await saveTourWorking(id, b, { parts: [part === 'days' ? 'days' : part], userId: ctx.state.user.id });
    } catch (err) {
      if (['23505', '23514', '22P02', '23502'].includes(err.code)) return ctx.redirect(`/admin/tours/${id}?err=${encodeURIComponent(`Could not save: ${err.message}`)}#${part}`, 303);
      throw err;
    }
    ctx.redirect(`/admin/tours/${id}?ok=saved#${part === 'days' ? 'itinerary' : part}`, 303);
  };
  router.post('/admin/tours/:id/basics', tourPart('basics'));
  router.post('/admin/tours/:id/content', tourPart('content'));
  router.post('/admin/tours/:id/days', tourPart('days'));
  router.post('/admin/tours/:id/prices', tourPart('prices'));

  router.post('/admin/tours/:id/publish', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    try {
      await publishTour(Number(ctx.params.id), { userId: ctx.state.user.id });
      ctx.redirect(`/admin/tours/${ctx.params.id}?ok=published`, 303);
    } catch (err) {
      blockedRedirect(ctx, `/admin/tours/${ctx.params.id}`, err);
    }
  });

  router.post('/admin/tours/:id/status', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const b = await ctx.body();
    if (!['draft', 'archived'].includes(b.status)) return ctx.redirect(`/admin/tours/${ctx.params.id}`, 303);
    await setTourStatus(Number(ctx.params.id), b.status, { userId: ctx.state.user.id });
    ctx.redirect(`/admin/tours/${ctx.params.id}?ok=unpublished`, 303);
  });

  const saveDeparture = async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const tourId = Number(ctx.params.id);
    const depId = ctx.params.dep ? Number(ctx.params.dep) : null;
    const b = await ctx.body();
    const tour = await q1('SELECT duration_days FROM tours WHERE id = $1', [tourId]);
    if (!tour) return null;
    if (depId && b._delete) {
      await q('DELETE FROM departures WHERE id = $1 AND tour_id = $2', [depId, tourId]);
      await audit({ userId: ctx.state.user.id, action: 'delete', entity: 'departure', entityId: depId });
    } else {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.start_date || '')) return ctx.redirect(`/admin/tours/${tourId}?err=${encodeURIComponent('Start date is required')}#departures`, 303);
      let end = b.end_date;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(end || '')) {
        const d = new Date(`${b.start_date}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + tour.duration_days - 1);
        end = d.toISOString().slice(0, 10);
      }
      const vals = [b.start_date, end, Number(b.seats_total) || 12, Number(b.seats_held) || 0, ['open', 'guaranteed', 'full', 'cancelled'].includes(b.status) ? b.status : 'open', b.price_override_usd === '' || b.price_override_usd == null ? null : Math.round(Number(b.price_override_usd) * 100)];
      try {
        if (depId) {
          const before = await q1('SELECT * FROM departures WHERE id = $1 AND tour_id = $2', [depId, tourId]);
          await q('UPDATE departures SET start_date=$3, end_date=$4, seats_total=$5, seats_held=$6, status=$7, price_override_usd_cents=$8 WHERE id=$1 AND tour_id=$2', [depId, tourId, ...vals]);
          await audit({ userId: ctx.state.user.id, action: 'update', entity: 'departure', entityId: depId, diff: { before, after: vals } });
        } else {
          const r = await q1('INSERT INTO departures (tour_id, start_date, end_date, seats_total, seats_held, status, price_override_usd_cents) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id', [tourId, ...vals]);
          await audit({ userId: ctx.state.user.id, action: 'create', entity: 'departure', entityId: r.id, diff: { after: vals } });
        }
      } catch (err) {
        if (err.code === '23514') return ctx.redirect(`/admin/tours/${tourId}?err=${encodeURIComponent('End date must be after start date')}#departures`, 303);
        throw err;
      }
    }
    invalidateCatalogue();
    ctx.redirect(`/admin/tours/${tourId}?ok=saved#departures`, 303);
  };
  router.post('/admin/tours/:id/departures', saveDeparture);
  router.post('/admin/tours/:id/departures/:dep', saveDeparture);

  router.post('/admin/versions/:vid/restore', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const b = await ctx.body();
    const back = /^\/admin\/[a-z]+\/[\w-]+$/.test(b.back || '') ? b.back : '/admin';
    try {
      await restoreVersion(Number(ctx.params.vid), { userId: ctx.state.user.id });
      ctx.redirect(`${back}?ok=restored`, 303);
    } catch (err) {
      blockedRedirect(ctx, back, err);
    }
  });

  // ================================================================ experiences
  router.get('/admin/experiences', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const rows = await q('SELECT id FROM experiences ORDER BY sort_order, id');
    const list = await Promise.all(rows.map((r) => loadExperienceWorking(r.id)));
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Experiences',
        active: '/admin/experiences',
        body: html`<div class="head-row"><h1>Experiences</h1><a class="abtn abtn--primary" href="/admin/experiences/new">New experience</a></div>
      <table class="atable"><thead><tr><th>Experience</th><th>Status</th><th>Translations</th><th>From</th></tr></thead><tbody>
      ${list.map((x) => {
        const miss = missingFields(x.i18n, FIELDS.experience.required);
        const byLang = Object.fromEntries(LANGS.map((l) => [l, miss.filter((m) => m.lang === l).length]));
        return html`<tr><td><a href="/admin/experiences/${x.id}"><strong>${x.i18n.en?.title || x.slug}</strong></a></td><td>${statusBadge(x.status)}${x.has_unpublished_changes && x.status === 'published' ? html` <span class="badge badge--warn">unpublished changes</span>` : ''}</td><td>${completenessBadges(byLang)}</td><td>${x.from_price_usd_cents != null ? `USD ${usd(x.from_price_usd_cents)}` : '—'}</td></tr>`;
      })}</tbody></table>`,
      }),
    );
  });

  const experienceForm = async (ctx, x) => {
    const [regions, tours, media, versions] = await Promise.all([
      q('SELECT id, slug FROM regions ORDER BY sort_order'),
      q('SELECT id, slug FROM tours ORDER BY sort_order'),
      listMedia(),
      x.id ? listVersions('experience', x.id) : [],
    ]);
    const problems = x.id ? experienceProblems(x) : [];
    return html`<p class="small"><a href="/admin/experiences">← Experiences</a></p>
    <div class="head-row"><h1>${x.id ? x.i18n.en?.title || x.slug : 'New experience'}</h1>
      ${x.id
        ? html`<div class="head-actions">${statusBadge(x.status)}
        <form method="post" action="/admin/experiences/${x.id}/publish">${csrfField(ctx)}<button class="abtn abtn--primary" type="submit"${problems.length ? raw(' disabled') : ''}>Publish</button></form>
        ${x.status === 'published' ? html`<form method="post" action="/admin/experiences/${x.id}/status">${csrfField(ctx)}<input type="hidden" name="status" value="draft"><button class="abtn" type="submit">Unpublish</button></form>` : ''}</div>`
        : ''}
    </div>
    ${problemsList(problems)}
    <form method="post" action="/admin/experiences/${x.id || 'new'}" class="aform">
      ${csrfField(ctx)}
      <div class="grid-3">
        ${field('Slug', input('slug', x.slug, { id: 'slug', required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*' }), { id: 'slug' })}
        ${field('Region', select('region_id', x.region_id, regions.map((r) => [r.id, r.slug]), { id: 'reg', empty: '—' }), { id: 'reg' })}
        ${field('Duration (minutes)', input('duration_minutes', x.duration_minutes, { id: 'dm', type: 'number', min: 0 }), { id: 'dm' })}
        ${field('From price (USD)', input('from_price_usd', usd(x.from_price_usd_cents), { id: 'fp', type: 'number', min: 0 }), { id: 'fp' })}
        ${field('Icon', select('icon', x.icon, ['horse', 'tent', 'utensils', 'mountain', 'bird', 'scissors'].map((i) => [i, i]), { id: 'ic' }), { id: 'ic' })}
        ${field('Sort order', input('sort_order', x.sort_order ?? 100, { id: 'so', type: 'number' }), { id: 'so' })}
        ${field('Image', select('media_id', x.media_id, media.map((m) => [m.id, `#${m.id} ${m.i18n.en?.caption || ''}`.slice(0, 80)]), { id: 'img', empty: '— icon only —' }), { id: 'img' })}
      </div>
      <div class="af"><span class="af__label">Can be added to</span><div class="checks">${tours.map((t) => checkbox('addable_to_tours[]', (x.addable_to_tours || []).includes(t.id), t.slug, t.id))}</div></div>
      ${i18nRows('i18n', x.i18n, FIELDS.experience.fields, { multiline: FIELDS.experience.multiline, rows: { description: 4 } })}
      <button class="abtn abtn--primary" type="submit">Save</button>
    </form>
    ${x.id ? html`<section class="panel"><h2>Version history</h2>${versionsTable(ctx, versions, `/admin/experiences/${x.id}`)}</section>` : ''}`;
  };

  router.get('/admin/experiences/new', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    ctx.html(200, adminPage({ ctx, title: 'New experience', active: '/admin/experiences', body: await experienceForm(ctx, { i18n: {} }), wide: true }));
  });
  router.get('/admin/experiences/:id', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const x = /^\d+$/.test(ctx.params.id) ? await loadExperienceWorking(Number(ctx.params.id)) : null;
    if (!x) return null;
    ctx.html(200, adminPage({ ctx, title: x.i18n.en?.title || x.slug, active: '/admin/experiences', body: await experienceForm(ctx, x), wide: true }));
  });
  router.post('/admin/experiences/:id', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const b = await ctx.body({ limit: 256 * 1024 });
    const id = ctx.params.id === 'new' ? null : Number(ctx.params.id);
    try {
      const newId = await saveExperienceWorking(id, { ...b, addable_to_tours: b.addable_to_tours || [] }, { userId: ctx.state.user.id });
      ctx.redirect(`/admin/experiences/${newId}?ok=saved`, 303);
    } catch (err) {
      if (['23505', '23514'].includes(err.code)) return ctx.redirect(`/admin/experiences/${ctx.params.id}?err=${encodeURIComponent('Slug already used or invalid.')}`, 303);
      throw err;
    }
  });
  router.post('/admin/experiences/:id/publish', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    try {
      await publishExperience(Number(ctx.params.id), { userId: ctx.state.user.id });
      ctx.redirect(`/admin/experiences/${ctx.params.id}?ok=published`, 303);
    } catch (err) {
      blockedRedirect(ctx, `/admin/experiences/${ctx.params.id}`, err);
    }
  });
  router.post('/admin/experiences/:id/status', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const b = await ctx.body();
    if (['draft', 'archived'].includes(b.status)) await setExperienceStatus(Number(ctx.params.id), b.status, { userId: ctx.state.user.id });
    ctx.redirect(`/admin/experiences/${ctx.params.id}?ok=unpublished`, 303);
  });

  // ================================================================ pages
  router.get('/admin/pages', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const list = await Promise.all(Object.keys(PAGE_DEFS).map(async (k) => ({ key: k, page: await loadPageWorking(k) })));
    ctx.html(
      200,
      adminPage({
        ctx,
        title: 'Pages',
        active: '/admin/pages',
        body: html`<h1>Pages</h1><table class="atable"><thead><tr><th>Page</th><th>Status</th><th>Translations</th><th>Published</th></tr></thead><tbody>
      ${list.map(({ key, page: p }) => {
        const miss = pageCompleteness(key, p);
        const byLang = Object.fromEntries(LANGS.map((l) => [l, miss.filter((m) => m.lang === l).length]));
        return html`<tr><td><a href="/admin/pages/${key}"><strong>${key.replace('_', ' ')}</strong></a></td><td>${p ? statusBadge(p.status) : statusBadge('draft')}${p?.has_unpublished_changes && p.status === 'published' ? html` <span class="badge badge--warn">unpublished changes</span>` : ''}</td><td>${completenessBadges(byLang)}</td><td class="small">${fmtDate(p?.published_at)}</td></tr>`;
      })}</tbody></table>`,
      }),
    );
  });

  router.get('/admin/pages/:key', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    const key = ctx.params.key;
    if (!PAGE_DEFS[key]) return null;
    const p = (await loadPageWorking(key)) || { key, i18n: {}, status: 'draft' };
    const versions = p.id ? await listVersions('page', p.id) : [];
    const fields = PAGE_DEFS[key];
    const multiline = fields.filter((f) => MULTILINE_PAGE_FIELDS.test(f));
    const isLegal = LEGAL_PAGES.includes(key);
    const publicPath = { home: '', thank_you: 'plan-your-trip/thank-you?ref=JL-2026-00000', plan: 'plan-your-trip' }[key] ?? key;
    ctx.html(
      200,
      adminPage({
        ctx,
        title: `Page: ${key}`,
        active: '/admin/pages',
        wide: true,
        body: html`<p class="small"><a href="/admin/pages">← Pages</a></p>
      <div class="head-row"><h1>Page: ${key.replace('_', ' ')}</h1>
        <div class="head-actions">${statusBadge(p.status)} <a class="abtn" href="/en/${publicPath}" target="_blank" rel="noopener">View live</a>
        <form method="post" action="/admin/pages/${key}/publish">${csrfField(ctx)}<button class="abtn abtn--primary" type="submit">Publish</button></form></div></div>
      ${isLegal ? html`<p class="af__hint">Legal pages are versioned and dated. Raise the version when the meaning changes; new enquiries store the version from Settings → policy version.</p>` : ''}
      <form method="post" action="/admin/pages/${key}" class="aform">
        ${csrfField(ctx)}
        ${isLegal ? html`<div class="grid-3">${field('Version', input('version', p.version, { id: 'ver' }), { id: 'ver' })}${field('Effective date', input('effective_date', p.effective_date, { id: 'eff', type: 'date' }), { id: 'eff' })}</div>` : ''}
        ${i18nRows('i18n', p.i18n, fields, { multiline, rows: { body: 18 } })}
        <p class="af__hint">Lists: one item per line. Legal body supports ## headings, - lists, **bold** and [links](/privacy).</p>
        <button class="abtn abtn--primary" type="submit">Save draft</button>
      </form>
      <section class="panel"><h2>Version history</h2>${versionsTable(ctx, versions, `/admin/pages/${key}`)}</section>`,
      }),
    );
  });
  router.post('/admin/pages/:key', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    if (!PAGE_DEFS[ctx.params.key]) return null;
    const b = await ctx.body({ limit: 512 * 1024 });
    await savePageWorking(ctx.params.key, b, { userId: ctx.state.user.id });
    ctx.redirect(`/admin/pages/${ctx.params.key}?ok=saved`, 303);
  });
  router.post('/admin/pages/:key/publish', async (ctx) => {
    if (!(await guard(ctx, G))) return;
    try {
      await publishPage(ctx.params.key, { userId: ctx.state.user.id });
      ctx.redirect(`/admin/pages/${ctx.params.key}?ok=published`, 303);
    } catch (err) {
      blockedRedirect(ctx, `/admin/pages/${ctx.params.key}`, err);
    }
  });

  // ================================================================ FAQ and testimonials (simple status workflow)
  const simple = {
    faq: {
      table: 'faq_items',
      title: 'FAQ',
      entity: 'faq',
      fields: FIELDS.faq,
      list: (r, tr) => `${tr?.en?.question || `#${r.id}`} (${r.group_key})`,
      columns: (r) => [
        field('Group', select('group_key', r.group_key, ['visas', 'season', 'altitude', 'payment', 'cancellation', 'safety'].map((g) => [g, g]), { id: 'g' }), { id: 'g' }),
        field('Sort order', input('sort_order', r.sort_order ?? 100, { id: 'so', type: 'number' }), { id: 'so' }),
      ],
      save: (b) => ({ cols: ['group_key', 'sort_order'], vals: [b.group_key, Number(b.sort_order) || 100] }),
    },
    testimonials: {
      table: 'testimonials',
      title: 'Testimonials',
      entity: 'testimonial',
      fields: FIELDS.testimonial,
      note: 'Publish only genuine reviews from real travellers, with their permission. Review markup is only emitted for these first-party reviews.',
      list: (r) => `${r.author_name}${r.source === 'sample' ? ' — SAMPLE, do not publish' : ''}`,
      columns: (r) => [
        field('Author name', input('author_name', r.author_name, { id: 'an', required: true }), { id: 'an' }),
        field('Country', input('author_country', r.author_country, { id: 'ac' }), { id: 'ac' }),
        field('Rating (1–5)', input('rating', r.rating, { id: 'ra', type: 'number', min: 1, max: 5 }), { id: 'ra' }),
        field('Review date', input('review_date', r.review_date, { id: 'rd', type: 'date' }), { id: 'rd' }),
        field('Source', input('source', r.source || 'direct', { id: 'src' }), { id: 'src', hint: 'e.g. email, Google, TripAdvisor' }),
        field('Sort order', input('sort_order', r.sort_order ?? 100, { id: 'so', type: 'number' }), { id: 'so' }),
      ],
      save: (b) => ({ cols: ['author_name', 'author_country', 'rating', 'review_date', 'source', 'sort_order'], vals: [String(b.author_name || '').slice(0, 120) || 'Anonymous', b.author_country || '', b.rating ? Number(b.rating) : null, b.review_date || null, b.source || 'direct', Number(b.sort_order) || 100] }),
    },
  };

  for (const [path, def] of Object.entries(simple)) {
    router.get(`/admin/${path}`, async (ctx) => {
      if (!(await guard(ctx, G))) return;
      const rows = await q(`SELECT * FROM ${def.table} ORDER BY ${path === 'faq' ? 'group_key, ' : ''}sort_order, id`);
      const tr = await loadTranslations(def.entity, rows.map((r) => r.id));
      ctx.html(
        200,
        adminPage({
          ctx,
          title: def.title,
          active: `/admin/${path}`,
          body: html`<div class="head-row"><h1>${def.title}</h1><a class="abtn abtn--primary" href="/admin/${path}/new">Add</a></div>
        ${def.note ? html`<p class="af__hint">${def.note}</p>` : ''}
        <table class="atable"><thead><tr><th>Item</th><th>Status</th><th>Translations</th></tr></thead><tbody>
        ${rows.map((r) => {
          const miss = missingFields(tr.get(r.id), def.fields.required);
          const byLang = Object.fromEntries(LANGS.map((l) => [l, miss.filter((m) => m.lang === l).length]));
          return html`<tr><td><a href="/admin/${path}/${r.id}">${def.list(r, tr.get(r.id))}</a></td><td>${statusBadge(r.status)}</td><td>${completenessBadges(byLang)}</td></tr>`;
        })}</tbody></table>`,
        }),
      );
    });

    router.get(`/admin/${path}/:id`, async (ctx) => {
      if (!(await guard(ctx, G))) return;
      const isNew = ctx.params.id === 'new';
      const r = isNew ? { status: 'draft' } : /^\d+$/.test(ctx.params.id) ? await q1(`SELECT * FROM ${def.table} WHERE id = $1`, [Number(ctx.params.id)]) : null;
      if (!r) return null;
      const i18n = isNew ? {} : (await loadTranslations(def.entity, [r.id])).get(r.id);
      ctx.html(
        200,
        adminPage({
          ctx,
          title: def.title,
          active: `/admin/${path}`,
          wide: true,
          body: html`<p class="small"><a href="/admin/${path}">← ${def.title}</a></p><h1>${isNew ? 'Add' : 'Edit'} — ${def.title}</h1>
        ${def.note ? html`<p class="af__hint">${def.note}</p>` : ''}
        <form method="post" action="/admin/${path}/${isNew ? 'new' : r.id}" class="aform">
          ${csrfField(ctx)}
          <div class="grid-3">${def.columns(r)}${field('Status', select('status', r.status, [['draft', 'draft'], ['published', 'published'], ['archived', 'archived']], { id: 'st' }), { id: 'st' })}</div>
          ${i18nRows('i18n', i18n, def.fields.fields, { multiline: def.fields.multiline || [], rows: { answer: 5, quote: 4 } })}
          <button class="abtn abtn--primary" type="submit">Save</button>
        </form>
        ${isNew ? '' : html`<form method="post" action="/admin/${path}/${r.id}/delete" data-confirm="Delete permanently?">${csrfField(ctx)}<button class="abtn abtn--ghost" type="submit">Delete</button></form>`}`,
        }),
      );
    });

    router.post(`/admin/${path}/:id`, async (ctx) => {
      if (!(await guard(ctx, G))) return;
      const b = await ctx.body({ limit: 256 * 1024 });
      const isNew = ctx.params.id === 'new';
      const status = ['draft', 'published', 'archived'].includes(b.status) ? b.status : 'draft';
      if (path === 'testimonials' && status === 'published') {
        const existing = isNew ? null : await q1('SELECT source FROM testimonials WHERE id = $1', [Number(ctx.params.id)]);
        if ((b.source || existing?.source) === 'sample') return ctx.redirect(`/admin/${path}/${ctx.params.id}?err=${encodeURIComponent('Sample testimonials cannot be published. Replace with a genuine review and change the source.')}`, 303);
      }
      const { cols, vals } = def.save(b);
      const id = await tx(async (c) => {
        let rid;
        if (isNew) {
          rid = (await c.query(`INSERT INTO ${def.table} (${cols.join(', ')}, status) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}, $${cols.length + 1}) RETURNING id`, [...vals, status])).rows[0].id;
        } else {
          rid = Number(ctx.params.id);
          await c.query(`UPDATE ${def.table} SET ${cols.map((col, i) => `${col} = $${i + 2}`).join(', ')}, status = $${cols.length + 2} WHERE id = $1`, [rid, ...vals, status]);
        }
        await saveTranslations(c, def.entity, rid, b.i18n || {}, def.fields.fields);
        return rid;
      });
      await audit({ userId: ctx.state.user.id, action: isNew ? 'create' : 'update', entity: def.entity, entityId: id, diff: { status } });
      invalidateCatalogue();
      ctx.redirect(`/admin/${path}/${id}?ok=saved`, 303);
    });

    router.post(`/admin/${path}/:id/delete`, async (ctx) => {
      if (!(await guard(ctx, G))) return;
      const id = Number(ctx.params.id);
      await q(`DELETE FROM ${def.table} WHERE id = $1`, [id]);
      await q('DELETE FROM translations WHERE entity = $1 AND entity_id = $2', [def.entity, id]);
      await audit({ userId: ctx.state.user.id, action: 'delete', entity: def.entity, entityId: id });
      invalidateCatalogue();
      ctx.redirect(`/admin/${path}?ok=deleted`, 303);
    });
  }
}
