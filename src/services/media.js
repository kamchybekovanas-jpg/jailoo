// Media library with a rights register (credit, licence, expiry) and per-language alt text.
import { q, q1, tx } from '../lib/db/index.js';
import { storage } from '../lib/storage.js';
import { processUpload } from '../lib/images.js';
import { loadTranslations, saveTranslations, FIELDS, missingFields } from './i18n-content.js';

export function shapeMedia(row, i18n) {
  if (!row) return null;
  return {
    id: row.id,
    key: row.storage_key,
    width: row.width,
    height: row.height,
    variants: row.variants || [],
    credit: row.credit,
    licence: row.licence,
    licence_expiry: row.licence_expiry,
    is_placeholder: row.is_placeholder,
    i18n: i18n || {},
  };
}

export async function getMediaMap(ids) {
  const uniq = [...new Set(ids.filter(Boolean).map(Number))];
  if (!uniq.length) return new Map();
  const rows = await q('SELECT * FROM media WHERE id = ANY($1::int[])', [uniq]);
  const tr = await loadTranslations('media', uniq);
  return new Map(rows.map((r) => [r.id, shapeMedia(r, tr.get(r.id))]));
}

export async function listMedia({ limit = 200 } = {}) {
  const rows = await q('SELECT * FROM media ORDER BY created_at DESC, id DESC LIMIT $1', [limit]);
  const tr = await loadTranslations('media', rows.map((r) => r.id));
  return rows.map((r) => shapeMedia(r, tr.get(r.id)));
}

export async function getMedia(id) {
  return (await getMediaMap([id])).get(Number(id)) || null;
}

/** Problems that block publishing a page that uses this media (ADM-07). */
export function mediaProblems(m) {
  const problems = [];
  if (!m) return ['missing'];
  for (const { lang, field } of missingFields(m.i18n, FIELDS.media.required)) problems.push(`${field}:${lang}`);
  if (!m.credit) problems.push('credit');
  if (!m.licence) problems.push('licence');
  if (m.licence_expiry && m.licence_expiry < new Date().toISOString().slice(0, 10)) problems.push('licence_expired');
  return problems;
}

export async function uploadMedia({ data, originalName, userId, meta = {} }) {
  const processed = await processUpload(data);
  for (const f of processed.files) await storage.put(f.key, f.data, f.contentType);
  return tx(async (c) => {
    const row = (
      await c.query(
        `INSERT INTO media (storage_key, original_name, mime, width, height, bytes, variants, credit, licence, licence_expiry, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11) RETURNING *`,
        [
          processed.key,
          originalName?.slice(0, 200) || null,
          processed.mime,
          processed.width,
          processed.height,
          processed.bytes,
          JSON.stringify(processed.variants),
          meta.credit || '',
          meta.licence || '',
          meta.licence_expiry || null,
          userId,
        ],
      )
    ).rows[0];
    if (meta.i18n) await saveTranslations(c, 'media', row.id, meta.i18n, FIELDS.media.fields);
    return row;
  });
}

export async function updateMediaMeta(id, { credit, licence, licence_expiry, i18n }) {
  await tx(async (c) => {
    await c.query('UPDATE media SET credit = $2, licence = $3, licence_expiry = $4 WHERE id = $1', [id, credit || '', licence || '', licence_expiry || null]);
    await saveTranslations(c, 'media', id, i18n, FIELDS.media.fields);
  });
}

export async function deleteMedia(id) {
  const row = await q1('SELECT * FROM media WHERE id = $1', [id]);
  if (!row) return false;
  const used = await q1(
    `SELECT (SELECT count(*) FROM tours WHERE hero_media_id = $1 OR $1 = ANY(gallery_media_ids))
          + (SELECT count(*) FROM experiences WHERE media_id = $1) AS n`,
    [id],
  );
  if (Number(used.n) > 0) throw Object.assign(new Error('This image is still used by a tour or experience.'), { status: 409 });
  await q('DELETE FROM translations WHERE entity = $1 AND entity_id = $2', ['media', id]);
  await q('DELETE FROM media WHERE id = $1', [id]);
  for (const v of row.variants || []) await storage.remove(v.key).catch(() => {});
  return true;
}
