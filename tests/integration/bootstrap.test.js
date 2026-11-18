// The owner account follows ADMIN_EMAIL / ADMIN_PASSWORD on every start (demo hosting).
// Each "start" runs in a child process because config is read once per process.
import { resetDb, closeAll } from '../helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const bootstrapUrl = new URL('../../src/services/bootstrap.js', import.meta.url).href;
function start(env) {
  execFileSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(bootstrapUrl)}); await m.bootstrapOwner(); (await import(${JSON.stringify(new URL('../../src/lib/db/index.js', import.meta.url).href)})).closeDb();`], {
    env: { ...process.env, LOG_LEVEL: 'silent', ...env },
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
  });
}

let q;
let verifyPassword;
before(async () => {
  await resetDb();
  ({ q } = await import('../../src/lib/db/index.js'));
  ({ verifyPassword } = await import('../../src/lib/passwords.js'));
});
after(closeAll);

const owner = async () => (await q("SELECT * FROM users WHERE email = 'owner@example.com'"))[0];

test('a password under 8 characters is refused', async () => {
  start({ ADMIN_EMAIL: 'Owner@Example.com', ADMIN_PASSWORD: 'short1' });
  assert.equal((await q('SELECT count(*)::int AS n FROM users'))[0].n, 0);
});

test('first start creates the owner; a changed password replaces it and unlocks the account', async () => {
  start({ ADMIN_EMAIL: 'Owner@Example.com', ADMIN_PASSWORD: 'jailoo2026' });
  let u = await owner();
  assert.equal(u.role, 'owner');
  assert.equal(await verifyPassword('jailoo2026', u.password_hash), true);
  await q("UPDATE users SET failed_attempts = 4, locked_until = now() + interval '1 hour', totp_enabled = true, totp_secret = 'ABC' WHERE id = $1", [u.id]);
  start({ ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: 'new password 2026' });
  u = await owner();
  assert.equal(u.locked_until, null);
  assert.equal(u.failed_attempts, 0);
  assert.equal(await verifyPassword('new password 2026', u.password_hash), true);
  assert.equal(u.totp_enabled, true, '2FA kept unless ADMIN_RESET_2FA=true');
  start({ ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: 'new password 2026', ADMIN_RESET_2FA: 'true' });
  assert.equal((await owner()).totp_enabled, false);
});
