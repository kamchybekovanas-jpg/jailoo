// Owner account from the environment (demo hosting without email or a shell).
// - ADMIN_EMAIL + ADMIN_PASSWORD: on every start the owner with this email is created or
//   updated so that this password works (the account is also unlocked and re-enabled).
//   Change the values in Render → Environment and the site uses them after the restart.
//   Two-factor authentication is set up with an authenticator app at the first sign-in;
//   set ADMIN_RESET_2FA=true to enrol a new phone.
// - ADMIN_EMAIL only (and no users yet): an invitation link is queued and logged.
import { q, q1 } from '../lib/db/index.js';
import { config } from '../config.js';
import { log } from '../lib/log.js';
import { inviteUser } from './auth.js';
import { hashPassword, verifyPassword } from '../lib/passwords.js';
import { invitationEmail } from '../admin/emails.js';

export async function bootstrapOwner() {
  const email = (config.adminBootstrapEmail || '').trim().toLowerCase();
  if (!email) return;
  const password = config.adminBootstrapPassword;

  if (password) {
    if (password.length < 8) {
      log.error('ADMIN_PASSWORD must be at least 8 characters — owner account not updated');
      return;
    }
    const existing = await q1('SELECT * FROM users WHERE lower(email) = $1', [email]);
    if (!existing) {
      await q("INSERT INTO users (email, name, role, password_hash) VALUES ($1, 'Owner', 'owner', $2)", [email, await hashPassword(password)]);
      log.info('owner account created from ADMIN_EMAIL / ADMIN_PASSWORD');
    } else {
      const same = existing.password_hash && (await verifyPassword(password, existing.password_hash));
      await q(
        `UPDATE users SET role = 'owner', disabled = false, failed_attempts = 0, locked_until = NULL,
           password_hash = COALESCE($2, password_hash) WHERE id = $1`,
        [existing.id, same ? null : await hashPassword(password)],
      );
      if (!same) {
        await q('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [existing.id]);
        log.info('owner password updated from ADMIN_PASSWORD');
      }
    }
    if (process.env.ADMIN_RESET_2FA === 'true') {
      await q('UPDATE users SET totp_enabled = false, totp_secret = NULL, totp_last_step = NULL WHERE lower(email) = $1', [email]);
      log.info('owner two-factor reset — scan a new QR code at the next sign-in');
    }
    return;
  }

  const any = await q1('SELECT count(*)::int AS n FROM users');
  if (any.n > 0) return;
  const { token } = await inviteUser({ email, name: 'Owner', role: 'owner' }, null);
  const link = `${config.publicBaseUrl}/admin/invite/${token}`;
  await q("INSERT INTO outbox_jobs (kind, payload) VALUES ('user_email', $1::jsonb)", [JSON.stringify({ to: email, ...invitationEmail(link, 'owner') })]);
  log.info({ link }, 'owner invitation created (link valid for 30 minutes)');
}
