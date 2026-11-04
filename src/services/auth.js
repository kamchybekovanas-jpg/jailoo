// Staff authentication (§11, §13): named accounts, Argon2id, mandatory TOTP,
// database sessions (idle 30 min, absolute 12 h), lockout after five failures,
// invitation and reset links that expire after 30 minutes.
import { createHash, randomBytes } from 'node:crypto';
import { q, q1, tx } from '../lib/db/index.js';
import { hashPassword, verifyPassword } from '../lib/passwords.js';
import { generateSecret, verifyTotp } from '../lib/totp.js';
import { audit } from './audit.js';

export const SESSION_COOKIE = 'jl_sid';
export const IDLE_MS = 30 * 60 * 1000;
export const ABSOLUTE_MS = 12 * 60 * 60 * 1000;
export const LOCK_AFTER = 5;
export const LOCK_MS = 15 * 60 * 1000;
export const TOKEN_TTL_MS = 30 * 60 * 1000;
export const ROLES = ['owner', 'editor', 'coordinator'];

const sha = (s) => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(32).toString('base64url');

// Dummy hash so unknown e-mails take the same time as known ones.
let dummyHash = null;
async function dummy() {
  if (!dummyHash) dummyHash = await hashPassword(randomBytes(16).toString('hex'));
  return dummyHash;
}

/**
 * Password step. Returns { ok, user, reason } where reason ∈ invalid|locked|disabled|no_password.
 * Five consecutive failures lock the account for 15 minutes (ADM-03).
 */
export async function checkPassword(email, password, ip) {
  const user = await q1('SELECT * FROM users WHERE lower(email) = lower($1)', [String(email || '').trim()]);
  if (!user || !user.password_hash) {
    await verifyPassword(String(password || ''), await dummy());
    await audit({ action: 'login_failed', entity: 'user', entityId: email ? String(email).slice(0, 120) : null, ip, diff: { reason: user ? 'no_password' : 'unknown_user' } });
    return { ok: false, reason: 'invalid' };
  }
  if (user.disabled) {
    await audit({ userId: user.id, action: 'login_failed', entity: 'user', entityId: user.id, ip, diff: { reason: 'disabled' } });
    return { ok: false, reason: 'invalid' };
  }
  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    await audit({ userId: user.id, action: 'login_rejected_locked', entity: 'user', entityId: user.id, ip });
    return { ok: false, reason: 'locked', lockedUntil: user.locked_until };
  }
  const ok = await verifyPassword(String(password || ''), user.password_hash);
  if (!ok) {
    const attempts = user.failed_attempts + 1;
    const lock = attempts >= LOCK_AFTER;
    await q('UPDATE users SET failed_attempts = $2, locked_until = $3 WHERE id = $1', [user.id, lock ? 0 : attempts, lock ? new Date(Date.now() + LOCK_MS) : null]);
    await audit({ userId: user.id, action: lock ? 'account_locked' : 'login_failed', entity: 'user', entityId: user.id, ip, diff: { attempts } });
    return { ok: false, reason: lock ? 'locked' : 'invalid' };
  }
  return { ok: true, user };
}

export async function createSession(userId, { stage, ip, userAgent }) {
  const raw = token();
  const csrf = token();
  await q(
    'INSERT INTO sessions (id, user_id, stage, csrf_token, ip, user_agent, expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [sha(raw), userId, stage, csrf, ip || null, String(userAgent || '').slice(0, 300), new Date(Date.now() + ABSOLUTE_MS)],
  );
  return { token: raw, csrf };
}

/** Load a live session (enforces idle and absolute expiry) and touch it. */
export async function getSession(raw) {
  if (!raw || typeof raw !== 'string' || raw.length > 100) return null;
  const s = await q1(
    `SELECT s.*, u.email, u.name, u.role, u.disabled, u.totp_enabled, u.totp_secret, u.totp_last_step
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1`,
    [sha(raw)],
  );
  if (!s || s.revoked_at || s.disabled) return null;
  const now = Date.now();
  if (new Date(s.expires_at).getTime() < now) return null;
  if (now - new Date(s.last_seen_at).getTime() > IDLE_MS) {
    await q('UPDATE sessions SET revoked_at = now() WHERE id = $1', [s.id]);
    return null;
  }
  if (now - new Date(s.last_seen_at).getTime() > 30_000) await q('UPDATE sessions SET last_seen_at = now() WHERE id = $1', [s.id]);
  return s;
}

export async function revokeSession(raw) {
  if (raw) await q('UPDATE sessions SET revoked_at = now() WHERE id = $1', [sha(raw)]);
}

export async function revokeAllSessions(userId) {
  await q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
}

/** Second factor. Enrols a new secret on first use; blocks code replay. */
export async function completeSecondFactor(session, code, { pendingSecret, ip } = {}) {
  const secret = session.totp_enabled ? session.totp_secret : pendingSecret;
  if (!secret) return { ok: false };
  const step = verifyTotp(secret, code, { lastStep: session.totp_last_step });
  if (step === null) {
    await audit({ userId: session.user_id, action: '2fa_failed', entity: 'user', entityId: session.user_id, ip });
    const u = await q1('UPDATE users SET failed_attempts = failed_attempts + 1 WHERE id = $1 RETURNING failed_attempts', [session.user_id]);
    if (u.failed_attempts >= LOCK_AFTER) {
      await q('UPDATE users SET failed_attempts = 0, locked_until = $2 WHERE id = $1', [session.user_id, new Date(Date.now() + LOCK_MS)]);
      await q('UPDATE sessions SET revoked_at = now() WHERE id = $1', [session.id]);
      await audit({ userId: session.user_id, action: 'account_locked', entity: 'user', entityId: session.user_id, ip });
      return { ok: false, locked: true };
    }
    return { ok: false };
  }
  await tx(async (c) => {
    await c.query(
      'UPDATE users SET totp_secret = $2, totp_enabled = true, totp_last_step = $3, failed_attempts = 0, locked_until = NULL, last_login_at = now() WHERE id = $1',
      [session.user_id, secret, step],
    );
    await c.query("UPDATE sessions SET revoked_at = now() WHERE id = $1", [session.id]);
  });
  await audit({ userId: session.user_id, action: session.totp_enabled ? 'login' : '2fa_enrolled_login', entity: 'user', entityId: session.user_id, ip });
  // Rotate the session id at the privilege change (password → active).
  return { ok: true, ...(await createSession(session.user_id, { stage: 'active', ip, userAgent: session.user_agent })) };
}

export const newTotpSecret = generateSecret;

// ---------------------------------------------------------------- users

export async function listUsers() {
  return q('SELECT id, email, name, role, totp_enabled, disabled, locked_until, created_at, last_login_at, (password_hash IS NOT NULL) AS has_password FROM users ORDER BY id');
}

export async function createUserToken(userId, purpose) {
  const raw = token();
  await q('UPDATE user_tokens SET used_at = now() WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL', [userId, purpose]);
  await q('INSERT INTO user_tokens (user_id, purpose, token_hash, expires_at) VALUES ($1,$2,$3,$4)', [userId, purpose, sha(raw), new Date(Date.now() + TOKEN_TTL_MS)]);
  return raw;
}

export async function inviteUser({ email, name, role }, byUserId) {
  if (!ROLES.includes(role)) throw Object.assign(new Error('Invalid role'), { status: 422 });
  const clean = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw Object.assign(new Error('Invalid email'), { status: 422 });
  let user = await q1('SELECT * FROM users WHERE lower(email) = $1', [clean]);
  if (user && user.password_hash) throw Object.assign(new Error('This user already exists'), { status: 409 });
  if (!user) user = await q1('INSERT INTO users (email, name, role) VALUES ($1,$2,$3) RETURNING *', [clean, String(name || '').slice(0, 120), role]);
  const raw = await createUserToken(user.id, 'invite');
  await audit({ userId: byUserId, action: 'invite', entity: 'user', entityId: user.id, diff: { email: clean, role } });
  return { user, token: raw };
}

/** Validate an invite/reset token without consuming it. Expired links are rejected (ADM-11). */
export async function peekToken(raw, purpose) {
  if (!raw) return null;
  const t = await q1(
    `SELECT t.*, u.email, u.name FROM user_tokens t JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = $1 AND t.purpose = $2 AND t.used_at IS NULL AND t.expires_at > now()`,
    [sha(raw), purpose],
  );
  return t;
}

export async function consumeTokenAndSetPassword(raw, purpose, password) {
  return tx(async (c) => {
    const t = (await c.query('SELECT * FROM user_tokens WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now() FOR UPDATE', [sha(raw), purpose])).rows[0];
    if (!t) return null;
    const hash = await hashPassword(password);
    await c.query('UPDATE user_tokens SET used_at = now() WHERE id = $1', [t.id]);
    // A password reset also resets 2FA enrolment only when requested by an owner; here we keep it.
    await c.query('UPDATE users SET password_hash = $2, failed_attempts = 0, locked_until = NULL WHERE id = $1', [t.user_id, hash]);
    await c.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [t.user_id]);
    return t.user_id;
  });
}

export async function updateUser(id, { role, disabled, name, reset2fa }, byUserId) {
  const u = await q1('SELECT * FROM users WHERE id = $1', [id]);
  if (!u) throw Object.assign(new Error('Not found'), { status: 404 });
  if (role && !ROLES.includes(role)) throw Object.assign(new Error('Invalid role'), { status: 422 });
  if (u.role === 'owner' && (role && role !== 'owner' || disabled)) {
    const owners = await q1("SELECT count(*)::int AS n FROM users WHERE role = 'owner' AND NOT disabled");
    if (owners.n <= 1) throw Object.assign(new Error('At least one active owner is required'), { status: 409 });
  }
  await q('UPDATE users SET role = COALESCE($2, role), disabled = COALESCE($3, disabled), name = COALESCE($4, name) WHERE id = $1', [id, role || null, disabled ?? null, name ?? null]);
  if (reset2fa) await q('UPDATE users SET totp_enabled = false, totp_secret = NULL, totp_last_step = NULL WHERE id = $1', [id]);
  if (disabled || reset2fa || (role && role !== u.role)) await revokeAllSessions(id);
  await audit({ userId: byUserId, action: 'user_update', entity: 'user', entityId: id, diff: { before: { role: u.role, disabled: u.disabled }, after: { role, disabled, reset2fa } } });
}

export async function deleteUser(id, byUserId) {
  const u = await q1('SELECT * FROM users WHERE id = $1', [id]);
  if (!u) return;
  if (u.role === 'owner') {
    const owners = await q1("SELECT count(*)::int AS n FROM users WHERE role = 'owner' AND NOT disabled");
    if (owners.n <= 1) throw Object.assign(new Error('At least one active owner is required'), { status: 409 });
  }
  await q('DELETE FROM users WHERE id = $1', [id]);
  await audit({ userId: byUserId, action: 'delete', entity: 'user', entityId: id, diff: { email: u.email } });
}

export async function changePassword(userId, current, next) {
  const u = await q1('SELECT * FROM users WHERE id = $1', [userId]);
  if (!u || !(await verifyPassword(current, u.password_hash))) return false;
  await q('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, await hashPassword(next)]);
  await audit({ userId, action: 'password_changed', entity: 'user', entityId: userId });
  return true;
}

export { sha as hashToken };
