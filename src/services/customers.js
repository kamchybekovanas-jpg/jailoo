// Customer accounts (travellers): registration, sign-in, sessions and "My enquiries".
// Enquiries are linked to an account only when they are sent while signed in — never by
// matching e-mail addresses, because addresses are not verified (no e-mail service).
import { createHash, randomBytes } from 'node:crypto';
import { q, q1 } from '../lib/db/index.js';
import { hashPassword, verifyPassword } from '../lib/passwords.js';
import { validate } from '../../public/js/shared/validate.js';
import { registerSchema } from '../../public/js/shared/schemas.js';
import { LANGS } from '../config.js';

export const CUSTOMER_COOKIE = 'jl_cid';
export const SESSION_DAYS = 30;
export const LOCK_AFTER = 5;
export const LOCK_MS = 15 * 60 * 1000;

const sha = (s) => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(32).toString('base64url');

export class AccountError extends Error {
  constructor(status, reason, errors = []) {
    super(reason);
    this.status = status;
    this.reason = reason;
    this.errors = errors;
  }
}

export function publicCustomer(c) {
  return c ? { id: c.id, email: c.email, name: c.name, phone: c.phone, language: c.language, created_at: c.created_at } : null;
}

/** Create an account. Throws AccountError(422 validation | 409 email_taken). */
export async function registerCustomer(input) {
  const { valid, errors, value } = validate(registerSchema, input || {});
  if (!valid) throw new AccountError(422, 'validation', errors);
  const email = value.email.toLowerCase();
  if (await q1('SELECT id FROM customers WHERE lower(email) = $1', [email])) {
    throw new AccountError(409, 'email_taken', [{ field: 'email', keyword: 'taken', params: {} }]);
  }
  try {
    return await q1(
      'INSERT INTO customers (email, name, phone, password_hash, language, last_login_at) VALUES ($1,$2,$3,$4,$5, now()) RETURNING *',
      [email, value.name, value.phone || null, await hashPassword(String(input.password)), LANGS.includes(value.language) ? value.language : 'en'],
    );
  } catch (err) {
    if (err.code === '23505') throw new AccountError(409, 'email_taken', [{ field: 'email', keyword: 'taken', params: {} }]);
    throw err;
  }
}

// Same time for unknown e-mails as for wrong passwords.
let dummyHash = null;
const dummy = async () => (dummyHash ||= await hashPassword(randomBytes(12).toString('hex')));

/** Check e-mail + password; five wrong passwords lock the account for 15 minutes. */
export async function authenticateCustomer(email, password) {
  const c = await q1('SELECT * FROM customers WHERE lower(email) = lower($1)', [String(email || '').trim()]);
  if (!c) {
    await verifyPassword(String(password || ''), await dummy());
    throw new AccountError(401, 'invalid');
  }
  if (c.locked_until && new Date(c.locked_until) > new Date()) throw new AccountError(423, 'locked');
  if (!(await verifyPassword(String(password || ''), c.password_hash))) {
    const attempts = c.failed_attempts + 1;
    const lock = attempts >= LOCK_AFTER;
    await q('UPDATE customers SET failed_attempts = $2, locked_until = $3 WHERE id = $1', [c.id, lock ? 0 : attempts, lock ? new Date(Date.now() + LOCK_MS) : null]);
    throw new AccountError(lock ? 423 : 401, lock ? 'locked' : 'invalid');
  }
  await q('UPDATE customers SET failed_attempts = 0, locked_until = NULL, last_login_at = now() WHERE id = $1', [c.id]);
  return c;
}

export async function createCustomerSession(customerId) {
  const raw = token();
  const csrf = token();
  await q('INSERT INTO customer_sessions (id, customer_id, csrf_token, expires_at) VALUES ($1,$2,$3,$4)', [sha(raw), customerId, csrf, new Date(Date.now() + SESSION_DAYS * 86400e3)]);
  return { token: raw, csrf, maxAge: SESSION_DAYS * 86400 };
}

/** Live session joined with its customer, or null. */
export async function getCustomerSession(raw) {
  if (!raw || typeof raw !== 'string' || raw.length > 100) return null;
  const s = await q1(
    `SELECT s.id AS session_id, s.csrf_token, s.expires_at, s.last_seen_at, s.revoked_at, c.*
     FROM customer_sessions s JOIN customers c ON c.id = s.customer_id WHERE s.id = $1`,
    [sha(raw)],
  );
  if (!s || s.revoked_at || new Date(s.expires_at) < new Date()) return null;
  if (Date.now() - new Date(s.last_seen_at).getTime() > 3600e3) await q('UPDATE customer_sessions SET last_seen_at = now() WHERE id = $1', [s.session_id]);
  return s;
}

export async function revokeCustomerSession(raw) {
  if (raw) await q('UPDATE customer_sessions SET revoked_at = now() WHERE id = $1', [sha(raw)]);
}

export async function updateCustomerProfile(id, input) {
  const name = typeof input.name === 'string' ? input.name.trim() : undefined;
  const phone = typeof input.phone === 'string' ? input.phone.trim() : undefined;
  const language = LANGS.includes(input.language) ? input.language : undefined;
  const { valid, errors } = validate({ properties: { name: registerSchema.properties.name, phone: registerSchema.properties.phone } }, { name, phone });
  if (!valid) throw new AccountError(422, 'validation', errors);
  if (name === '') throw new AccountError(422, 'validation', [{ field: 'name', keyword: 'required', params: {} }]);
  return q1(
    'UPDATE customers SET name = COALESCE($2, name), phone = CASE WHEN $3::text IS NULL THEN phone ELSE NULLIF($3, \'\') END, language = COALESCE($4, language) WHERE id = $1 RETURNING *',
    [id, name ?? null, phone ?? null, language ?? null],
  );
}

/** The customer's own enquiries, newest first, with the tour title in their language. */
export async function customerEnquiries(customerId, lang = 'en') {
  return q(
    `SELECT e.reference, e.type, e.status, e.created_at, e.preferred_month, e.travellers, e.single_rooms, e.message,
       e.estimate_snapshot, t.slug AS tour_slug, x.slug AS experience_slug, d.start_date AS departure_start, d.end_date AS departure_end,
       COALESCE((SELECT value FROM translations WHERE entity='tour' AND entity_id=e.tour_id AND lang=$2 AND field='title'),
                (SELECT value FROM translations WHERE entity='tour' AND entity_id=e.tour_id AND lang='en' AND field='title')) AS tour_title,
       COALESCE((SELECT value FROM translations WHERE entity='experience' AND entity_id=e.experience_id AND lang=$2 AND field='title'),
                (SELECT value FROM translations WHERE entity='experience' AND entity_id=e.experience_id AND lang='en' AND field='title')) AS experience_title
     FROM enquiries e LEFT JOIN tours t ON t.id = e.tour_id LEFT JOIN experiences x ON x.id = e.experience_id LEFT JOIN departures d ON d.id = e.departure_id
     WHERE e.customer_id = $1 ORDER BY e.id DESC LIMIT 200`,
    [customerId, LANGS.includes(lang) ? lang : 'en'],
  );
}

/** Admin: all customers with their enquiry counts. */
export async function listCustomers({ search, limit = 200 } = {}) {
  const params = [];
  let where = '';
  if (search && search.trim()) {
    params.push(`%${search.trim().replace(/[%_\\]/g, (c) => '\\' + c)}%`);
    where = 'WHERE c.email ILIKE $1 OR c.name ILIKE $1';
  }
  params.push(limit);
  return q(
    `SELECT c.id, c.email, c.name, c.phone, c.language, c.created_at, c.last_login_at,
       (SELECT count(*)::int FROM enquiries e WHERE e.customer_id = c.id) AS enquiries
     FROM customers c ${where} ORDER BY c.id DESC LIMIT $${params.length}`,
    params,
  );
}
