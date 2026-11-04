// First start: create the first Owner (§16).
// - ADMIN_EMAIL + ADMIN_PASSWORD: the owner is created directly (handy for a demo without email);
//   two-factor authentication is set up with an authenticator app at the first sign-in.
// - ADMIN_EMAIL only: an invitation link is emailed (and logged in development).
import { q, q1 } from '../lib/db/index.js';
import { config } from '../config.js';
import { log } from '../lib/log.js';
import { inviteUser } from './auth.js';
import { hashPassword, passwordProblems } from '../lib/passwords.js';
import { invitationEmail } from '../admin/emails.js';

export async function bootstrapOwner() {
  if (!config.adminBootstrapEmail) return;
  const any = await q1('SELECT count(*)::int AS n FROM users');
  if (any.n > 0) return;
  const email = config.adminBootstrapEmail.trim().toLowerCase();
  if (config.adminBootstrapPassword) {
    if (passwordProblems(config.adminBootstrapPassword).length) {
      log.error('ADMIN_PASSWORD must be at least 12 characters — owner not created');
      return;
    }
    await q("INSERT INTO users (email, name, role, password_hash) VALUES ($1, 'Owner', 'owner', $2)", [email, await hashPassword(config.adminBootstrapPassword)]);
    log.info('owner account created from ADMIN_EMAIL / ADMIN_PASSWORD');
    return;
  }
  const { token } = await inviteUser({ email, name: 'Owner', role: 'owner' }, null);
  const link = `${config.publicBaseUrl}/admin/invite/${token}`;
  await q("INSERT INTO outbox_jobs (kind, payload) VALUES ('user_email', $1::jsonb)", [JSON.stringify({ to: email, ...invitationEmail(link, 'owner') })]);
  log.info({ link }, 'owner invitation created (link valid for 30 minutes)');
}
