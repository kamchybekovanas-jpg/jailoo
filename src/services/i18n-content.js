// Translatable content stored as per-language rows in `translations`.
import { LANGS, DEFAULT_LANG } from '../config.js';
import { q } from '../lib/db/index.js';

/** Registry of translatable fields per entity; `required` drive completeness and the gap report. */
export const FIELDS = {
  tour: {
    fields: ['title', 'start_point', 'summary', 'overview', 'highlights', 'included', 'excluded', 'what_to_bring', 'fitness_note', 'seo_title', 'seo_description'],
    required: ['title', 'start_point', 'summary', 'overview', 'highlights', 'included', 'excluded', 'what_to_bring', 'fitness_note', 'seo_title', 'seo_description'],
    multiline: ['overview', 'highlights', 'included', 'excluded', 'what_to_bring', 'fitness_note'],
    lists: ['highlights', 'included', 'excluded'],
  },
  day: { fields: ['title', 'description'], required: ['title', 'description'], multiline: ['description'] },
  supplement: { fields: ['label'], required: ['label'] },
  experience: { fields: ['title', 'description'], required: ['title', 'description'], multiline: ['description'] },
  testimonial: { fields: ['quote'], required: ['quote'], multiline: ['quote'] },
  faq: { fields: ['question', 'answer'], required: ['question', 'answer'], multiline: ['answer'] },
  media: { fields: ['alt', 'caption'], required: ['alt'] },
  region: { fields: ['name'], required: ['name'] },
  place: { fields: ['name'], required: ['name'] },
  glossary: { fields: ['term'], required: ['term'] },
};

/** Per-language text for one field, with per-field fallback to English (I18N-03). */
export function tr(i18n, lang, field) {
  const v = i18n?.[lang]?.[field];
  if (v !== undefined && v !== null && String(v).trim() !== '') return v;
  const en = i18n?.[DEFAULT_LANG]?.[field];
  return en ?? '';
}

/** Lines → array for list fields. */
export function trList(i18n, lang, field) {
  return String(tr(i18n, lang, field) || '')
    .split('\n')
    .map((s) => s.replace(/^[-•]\s*/, '').trim())
    .filter(Boolean);
}

/** Load translations for many ids of one entity → Map(id → {en:{…}, ru:{…}, ky:{…}}). */
export async function loadTranslations(entity, ids, db = { query: null }) {
  const map = new Map();
  if (!ids.length) return map;
  const rows = db.query
    ? (await db.query('SELECT entity_id, lang, field, value FROM translations WHERE entity = $1 AND entity_id = ANY($2::int[])', [entity, ids])).rows
    : await q('SELECT entity_id, lang, field, value FROM translations WHERE entity = $1 AND entity_id = ANY($2::int[])', [entity, ids]);
  for (const id of ids) map.set(id, Object.fromEntries(LANGS.map((l) => [l, {}])));
  for (const r of rows) {
    const o = map.get(r.entity_id);
    if (!o[r.lang]) o[r.lang] = {};
    o[r.lang][r.field] = r.value;
  }
  return map;
}

/** Replace all translations of one entity row (inside a transaction client). */
export async function saveTranslations(client, entity, id, i18n, fields) {
  await client.query('DELETE FROM translations WHERE entity = $1 AND entity_id = $2', [entity, id]);
  const rows = [];
  for (const lang of Object.keys(i18n || {})) {
    if (!/^[a-z]{2}$/.test(lang)) continue;
    for (const field of fields) {
      let v = i18n[lang]?.[field];
      if (Array.isArray(v)) v = v.join('\n');
      if (v === undefined || v === null) continue;
      v = String(v).replace(/\r\n/g, '\n').trim();
      if (!v) continue;
      rows.push([entity, id, lang, field, v]);
    }
  }
  if (!rows.length) return;
  const params = [];
  const values = rows.map((r, i) => {
    params.push(...r);
    const b = i * 5;
    return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5})`;
  });
  await client.query(`INSERT INTO translations (entity, entity_id, lang, field, value) VALUES ${values.join(',')}`, params);
}

/** Missing required fields of one i18n object → [{lang, field}] */
export function missingFields(i18n, required) {
  const out = [];
  for (const lang of LANGS) {
    for (const field of required) {
      const v = i18n?.[lang]?.[field];
      if (v === undefined || v === null || String(Array.isArray(v) ? v.join('') : v).trim() === '') out.push({ lang, field });
    }
  }
  return out;
}
