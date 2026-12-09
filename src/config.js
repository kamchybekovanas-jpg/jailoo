// Central configuration, read once from the environment (§16 "Environment variables").
import { randomBytes } from 'node:crypto';

const env = process.env;
const bool = (v, d = false) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));
const clean = (v) => String(v ?? '').replace(/[\s"'`\u200b-\u200d\ufeff]/g, '');
// Finds a bot token inside whatever was pasted (e.g. the whole BotFather message, "bot" prefix).
const extractToken = (v) => {
  const raw = String(v ?? '').replace(/["'`\u200b-\u200d\ufeff]/g, '');
  const m = /\d{5,}:[A-Za-z0-9_-]{30,}/.exec(raw); // stops at spaces and line breaks
  return m ? m[0] : clean(raw).replace(/^bot/i, '');
};
const int = (v, d) => (v === undefined || v === '' ? d : Number.parseInt(v, 10));

const NODE_ENV = env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';

function requireInProd(name, fallback) {
  const v = env[name];
  if (v) return v;
  if (isProd) throw new Error(`Missing required environment variable ${name}`);
  return fallback;
}

export const config = Object.freeze({
  env: NODE_ENV,
  isProd,
  isTest: NODE_ENV === 'test',
  port: int(env.PORT, 3000),
  host: env.HOST || '0.0.0.0',
  publicBaseUrl: (env.PUBLIC_BASE_URL || env.RENDER_EXTERNAL_URL || `http://localhost:${int(env.PORT, 3000)}`).replace(/\/$/, ''),
  databaseUrl: requireInProd('DATABASE_URL', 'postgres://jailoo:jailoo@localhost:5432/jailoo'),
  dbPoolMax: int(env.DB_POOL_MAX, 10),
  sessionSecret: requireInProd('SESSION_SECRET', 'dev-only-session-secret-change-me-0123456789'),
  trustProxy: bool(env.TRUST_PROXY, isProd),
  // Staging runs behind HTTP basic auth and noindex (§16).
  basicAuth: env.BASIC_AUTH_USER ? { user: env.BASIC_AUTH_USER, pass: env.BASIC_AUTH_PASS || '' } : null,
  noindexAll: bool(env.NOINDEX_ALL, false),
  runWorkerInWeb: bool(env.RUN_WORKER_IN_WEB, !isProd),

  // Values pasted into hosting dashboards often carry spaces, quotes or a trailing newline.
  telegram: {
    token: extractToken(env.TELEGRAM_BOT_TOKEN),
    tokenRaw: env.TELEGRAM_BOT_TOKEN || '',
    chatId: clean(env.TELEGRAM_CHAT_ID),
    opsChatId: clean(env.TELEGRAM_OPS_CHAT_ID) || clean(env.TELEGRAM_CHAT_ID),
    apiBase: env.TELEGRAM_API_BASE || 'https://api.telegram.org',
  },
  // Free Render blocks SMTP ports, so mail goes out over an HTTP API (Brevo, Resend or Postmark).
  // Brevo: only BREVO_API_KEY is needed when the Brevo account uses the same address as ADMIN_EMAIL.
  email: {
    provider: (clean(env.EMAIL_PROVIDER) || (clean(env.BREVO_API_KEY) ? 'brevo' : clean(env.EMAIL_API_KEY) ? 'resend' : 'log')).toLowerCase(),
    apiKey: clean(env.BREVO_API_KEY) || clean(env.EMAIL_API_KEY),
    from: String(env.EMAIL_FROM || '').trim() || (clean(env.BREVO_API_KEY) && clean(env.ADMIN_EMAIL) ? `Jailoo <${clean(env.ADMIN_EMAIL)}>` : 'Jailoo <hello@jailoo.kg>'),
    staffTo: clean(env.STAFF_NOTIFY_EMAIL) || clean(env.ADMIN_EMAIL),
    ownerAlertTo: clean(env.OWNER_ALERT_EMAIL) || clean(env.STAFF_NOTIFY_EMAIL) || clean(env.ADMIN_EMAIL),
    apiBase: env.EMAIL_API_BASE || '',
  },
  // "Continue with Google" (OAuth 2.0 / OpenID Connect). Redirect URI: {PUBLIC_BASE_URL}/auth/google/callback
  google: {
    clientId: clean(env.GOOGLE_CLIENT_ID),
    clientSecret: clean(env.GOOGLE_CLIENT_SECRET),
    authUrl: env.GOOGLE_AUTH_URL || 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token',
  },
  turnstile: {
    siteKey: env.TURNSTILE_SITE_KEY || '',
    secretKey: env.TURNSTILE_SECRET_KEY || '',
    verifyUrl: env.TURNSTILE_VERIFY_URL || 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
  },
  s3: env.S3_BUCKET
    ? {
        endpoint: env.S3_ENDPOINT,
        bucket: env.S3_BUCKET,
        region: env.S3_REGION || 'auto',
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      }
    : null,
  localStorageDir: env.LOCAL_STORAGE_DIR || 'storage',
  sentryDsn: env.SENTRY_DSN || '',
  analytics: {
    plausibleDomain: env.PLAUSIBLE_DOMAIN || '',
    plausibleScript: env.PLAUSIBLE_SCRIPT_URL || 'https://plausible.io/js/script.tagged-events.js',
  },
  adminBootstrapEmail: env.ADMIN_BOOTSTRAP_EMAIL || env.ADMIN_EMAIL || '',
  // Demo hosting without email: create the first owner with this password (2FA is set up at first sign-in).
  adminBootstrapPassword: env.ADMIN_PASSWORD || '',
  logLevel: env.LOG_LEVEL || (NODE_ENV === 'test' ? 'silent' : 'info'),
  // Random per-process value used only when nothing else is configured (tests).
  instanceId: randomBytes(4).toString('hex'),
});

export const LANGS = ['en', 'ru', 'ky'];
export const DEFAULT_LANG = 'en';
export const LOCALES = { en: 'en', ru: 'ru-RU', ky: 'ky-KG' };
