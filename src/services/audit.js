// Audit log of create, update, delete, publish and sign-in events (ADM-09).
import { q } from '../lib/db/index.js';

export async function audit({ userId = null, action, entity = null, entityId = null, diff = null, ip = null }) {
  await q(
    `INSERT INTO audit_log (user_id, user_email, action, entity, entity_id, diff, ip)
     VALUES ($1, (SELECT email FROM users WHERE id = $1), $2, $3, $4, $5::jsonb, $6)`,
    [userId, action, entity, entityId === null ? null : String(entityId), diff ? JSON.stringify(diff) : null, ip],
  );
}

export async function listAudit({ entity, entityId, limit = 200 } = {}) {
  const where = [];
  const params = [];
  if (entity) {
    params.push(entity);
    where.push(`entity = $${params.length}`);
  }
  if (entityId) {
    params.push(String(entityId));
    where.push(`entity_id = $${params.length}`);
  }
  params.push(limit);
  return q(`SELECT * FROM audit_log ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC, id DESC LIMIT $${params.length}`, params);
}
