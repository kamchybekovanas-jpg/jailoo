// Create a back-office invitation and print the link (operations / first setup).
// Usage: npm run invite -- owner@example.com owner
import { inviteUser } from '../src/services/auth.js';
import { closeDb } from '../src/lib/db/index.js';
import { config } from '../src/config.js';

const [email, role = 'owner'] = process.argv.slice(2);
if (!email) {
  console.error('Usage: npm run invite -- <email> [owner|editor|coordinator]');
  process.exit(1);
}
try {
  const { token } = await inviteUser({ email, name: '', role }, null);
  console.log(`Invitation for ${email} (${role}) — valid for 30 minutes:\n${config.publicBaseUrl}/admin/invite/${token}`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
await closeDb();
