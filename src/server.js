// Web service entry point (Render: `npm start`). Binds 0.0.0.0:$PORT (§16).
import { config } from './config.js';
import { log } from './lib/log.js';
import { createApp } from './app.js';
import { closeDb, getPool } from './lib/db/index.js';
import { startWorker } from './services/outbox.js';
import { bootstrapOwner } from './services/bootstrap.js';
import { captureException } from './lib/sentry.js';

const app = createApp();
const server = app.server();
let stopWorker = null;

server.listen(config.port, config.host, async () => {
  log.info({ port: config.port, env: config.env }, 'jailoo web listening');
  try {
    await getPool().query('SELECT 1');
    await bootstrapOwner();
  } catch (err) {
    log.error({ err }, 'startup check failed');
  }
  if (config.runWorkerInWeb) stopWorker = startWorker();
});

process.on('unhandledRejection', (err) => {
  log.error({ err }, 'unhandled rejection');
  captureException(err);
});

async function shutdown(signal) {
  log.info({ signal }, 'shutting down');
  if (stopWorker) stopWorker();
  server.close(async () => {
    await closeDb();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
