// Argon2id password hashing (ADM-01) using Node's built-in crypto.argon2 (Node ≥ 24.7).
// Parameters follow OWASP's minimum recommendation: m = 19 MiB, t = 2, p = 1.
import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';

const PARAMS = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 };
const b64 = (b) => b.toString('base64').replace(/=+$/, '');

function derive(password, nonce, p) {
  return new Promise((resolve, reject) => {
    argon2('argon2id', { message: Buffer.from(password, 'utf8'), nonce, memory: p.memory, passes: p.passes, parallelism: p.parallelism, tagLength: p.tagLength }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await derive(password, salt, PARAMS);
  return `$argon2id$v=19$m=${PARAMS.memory},t=${PARAMS.passes},p=${PARAMS.parallelism}$${b64(salt)}$${b64(hash)}`;
}

export async function verifyPassword(password, phc) {
  const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(phc || '');
  if (!m) return false;
  const expected = Buffer.from(m[5], 'base64');
  const actual = await derive(password, Buffer.from(m[4], 'base64'), { memory: Number(m[1]), passes: Number(m[2]), parallelism: Number(m[3]), tagLength: expected.length });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Minimum password policy for staff accounts. */
export function passwordProblems(pw, email = '') {
  const problems = [];
  if (typeof pw !== 'string' || pw.length < 12) problems.push('too_short');
  if (pw && pw.length > 200) problems.push('too_long');
  if (pw && email && pw.toLowerCase().includes(email.split('@')[0].toLowerCase()) && email.split('@')[0].length > 3) problems.push('contains_email');
  if (pw && /^(.)\1+$/.test(pw)) problems.push('repetitive');
  return problems;
}
