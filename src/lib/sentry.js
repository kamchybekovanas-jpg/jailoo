// Minimal Sentry reporter (envelope API) so errors are seen before customers report them.
// Active only when SENTRY_DSN is set.
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';

let dsn = null;
if (config.sentryDsn) {
  try {
    const u = new URL(config.sentryDsn);
    dsn = { key: u.username, host: u.host, protocol: u.protocol, project: u.pathname.replace(/^\//, '') };
  } catch {
    dsn = null;
  }
}

export function captureException(err, extra = {}) {
  if (!dsn) return;
  const eventId = randomUUID().replace(/-/g, '');
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'node',
    level: 'error',
    environment: config.env,
    server_name: process.env.RENDER_SERVICE_NAME || 'jailoo',
    release: process.env.RENDER_GIT_COMMIT || undefined,
    exception: { values: [{ type: err?.name || 'Error', value: String(err?.message || err), stacktrace: err?.stack ? { frames: err.stack.split('\n').slice(1, 30).reverse().map((l) => ({ function: l.trim() })) } : undefined }] },
    extra,
  };
  const body = `${JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() })}\n${JSON.stringify({ type: 'event' })}\n${JSON.stringify(event)}\n`;
  fetch(`${dsn.protocol}//${dsn.host}/api/${dsn.project}/envelope/`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-sentry-envelope', 'x-sentry-auth': `Sentry sentry_version=7, sentry_key=${dsn.key}, sentry_client=jailoo/1.0` },
    body,
    signal: AbortSignal.timeout(5000),
  }).catch(() => {});
}
