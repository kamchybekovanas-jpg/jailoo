// Background worker entry point (Render Background Worker: `npm run worker`).
import { log } from './lib/log.js';
import { startWorker } from './services/outbox.js';
import { closeDb } from './lib/db/index.js';

const stop = startWorker({ intervalMs: Number(process.env.OUTBOX_POLL_MS || 5000) });
async function shutdown(signal) {
  log.info({ signal }, 'worker shutting down');
  stop();
  await closeDb();
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
