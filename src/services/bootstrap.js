// First deploy: send the first Owner invitation to ADMIN_BOOTSTRAP_EMAIL, then ignore it (§16).
import { q, q1 } from '../lib/db/index.js';
import { config } from '../config.js';
import { log } from '../lib/log.js';
import { inviteUser } from './auth.js';
import { invitationEmail } from '../admin/emails.js';

export async function bootstrapOwner() {
  if (!config.adminBootstrapEmail) return;
  const any = await q1('SELECT count(*)::int AS n FROM users');
  if (any.n > 0) return;
  const { token } = await inviteUser({ email: config.adminBootstrapEmail, name: 'Owner', role: 'owner' }, null);
  const link = `${config.publicBaseUrl}/admin/invite/${token}`;
  await q("INSERT INTO outbox_jobs (kind, payload) VALUES ('user_email', $1::jsonb)", [JSON.stringify({ to: config.adminBootstrapEmail, ...invitationEmail(link, 'owner') })]);
  if (!config.isProd) log.info({ link }, 'bootstrap owner invitation created (development: link logged)');
  else log.info('bootstrap owner invitation queued');
}
