// Translation gap report (I18N-03, NFR-13): every missing required field per language.
import { q } from '../lib/db/index.js';
import { FIELDS, loadTranslations, missingFields } from '../services/i18n-content.js';
import { PAGE_DEFS } from '../services/content.js';

export async function getGapReport() {
  const out = [];
  const push = (entity, id, label, href, i18n, required) => {
    for (const m of missingFields(i18n, required)) out.push({ entity, id, label, href, ...m });
  };
  const tours = await q("SELECT id, slug FROM tours WHERE status <> 'archived'");
  const tTr = await loadTranslations('tour', tours.map((x) => x.id));
  for (const x of tours) push('tour', x.id, x.slug, `/admin/tours/${x.id}#content`, tTr.get(x.id), FIELDS.tour.required);
  const days = await q("SELECT d.id, d.day_no, t.id AS tour_id, t.slug FROM itinerary_days d JOIN tours t ON t.id = d.tour_id WHERE t.status <> 'archived'");
  const dTr = await loadTranslations('day', days.map((x) => x.id));
  for (const x of days) push('day', x.id, `${x.slug} · day ${x.day_no}`, `/admin/tours/${x.tour_id}#itinerary`, dTr.get(x.id), FIELDS.day.required);
  const sups = await q("SELECT s.id, s.type, t.id AS tour_id, t.slug FROM supplements s JOIN tours t ON t.id = s.tour_id WHERE t.status <> 'archived'");
  const sTr = await loadTranslations('supplement', sups.map((x) => x.id));
  for (const x of sups) push('supplement', x.id, `${x.slug} · ${x.type}`, `/admin/tours/${x.tour_id}#prices`, sTr.get(x.id), FIELDS.supplement.required);
  const exps = await q("SELECT id, slug FROM experiences WHERE status <> 'archived'");
  const eTr = await loadTranslations('experience', exps.map((x) => x.id));
  for (const x of exps) push('experience', x.id, x.slug, `/admin/experiences/${x.id}`, eTr.get(x.id), FIELDS.experience.required);
  const faq = await q("SELECT id FROM faq_items WHERE status <> 'archived'");
  const fTr = await loadTranslations('faq', faq.map((x) => x.id));
  for (const x of faq) push('faq', x.id, `FAQ #${x.id}`, `/admin/faq/${x.id}`, fTr.get(x.id), FIELDS.faq.required);
  const testi = await q("SELECT id, author_name FROM testimonials WHERE status = 'published'");
  const teTr = await loadTranslations('testimonial', testi.map((x) => x.id));
  for (const x of testi) push('testimonial', x.id, x.author_name, `/admin/testimonials/${x.id}`, teTr.get(x.id), FIELDS.testimonial.required);
  const media = await q('SELECT id, original_name FROM media');
  const mTr = await loadTranslations('media', media.map((x) => x.id));
  for (const x of media) push('media', x.id, x.original_name || `image #${x.id}`, `/admin/media#m${x.id}`, mTr.get(x.id), FIELDS.media.required);
  const pages = await q('SELECT id, key FROM pages');
  const pTr = await loadTranslations('page', pages.map((x) => x.id));
  for (const x of pages) push('page', x.id, x.key, `/admin/pages/${x.key}`, pTr.get(x.id), PAGE_DEFS[x.key] || []);
  for (const [entity, table] of [['region', 'regions'], ['place', 'places'], ['glossary', 'glossary']]) {
    const rows = await q(`SELECT id, ${entity === 'region' ? 'slug' : 'key'} AS k FROM ${table}`);
    const tr = await loadTranslations(entity, rows.map((x) => x.id));
    for (const x of rows) push(entity, x.id, x.k, '/admin/translations#glossary', tr.get(x.id), FIELDS[entity].required);
  }
  return out;
}
