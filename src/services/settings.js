// Site settings editable in the back office (contacts, KGS reference rate, alert mode…).
import { q, q1 } from '../lib/db/index.js';

export const SETTING_DEFAULTS = {
  company_name: 'Jailoo',
  legal_name: '[Company legal name — TBC]',
  registration_number: '[Registration / licence number — TBC]',
  address: 'Bishkek, Kyrgyzstan',
  contact_email: 'hello@jailoo.kg',
  phone: '+996 000 000 000',
  whatsapp: '996000000000',
  telegram_username: 'jailoo_travel',
  instagram_url: 'https://www.instagram.com/',
  show_kgs: true,
  kgs_rate: 87.45,
  kgs_rate_date: '2026-11-04',
  kgs_rate_source: 'National Bank of the Kyrgyz Republic (seed value — confirm before launch)',
  telegram_alert_mode: 'full', // 'full' | 'minimal' (§13 minimisation, Q4)
  reply_time_hours: 24,
  policy_version: '1.0',
};

const TTL = 30_000;
let cache = null;
let cacheAt = 0;

export async function getSettings() {
  if (cache && Date.now() - cacheAt < TTL) return cache;
  const rows = await q('SELECT key, value FROM settings');
  const s = { ...SETTING_DEFAULTS };
  for (const r of rows) s[r.key] = r.value;
  cache = s;
  cacheAt = Date.now();
  return s;
}

export function invalidateSettings() {
  cache = null;
}

export async function setSetting(key, value, userId = null) {
  await q1(
    `INSERT INTO settings (key, value, updated_at, updated_by) VALUES ($1, $2::jsonb, now(), $3)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
    [key, JSON.stringify(value), userId],
  );
  invalidateSettings();
}
