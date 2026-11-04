// UI strings (locales/*.json) and Intl-based formatting (§8 I18N-03..05).
// Content strings live in the database; this module only handles interface text.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS, DEFAULT_LANG, LOCALES } from '../config.js';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../locales');

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

export const messages = Object.fromEntries(
  LANGS.map((l) => [l, flatten(JSON.parse(readFileSync(path.join(DIR, `${l}.json`), 'utf8')))]),
);

export const isLang = (l) => LANGS.includes(l);

function interpolate(str, params) {
  return str.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined ? String(params[k]) : m));
}

const pluralRules = Object.fromEntries(LANGS.map((l) => [l, new Intl.PluralRules(LOCALES[l])]));

/**
 * Translate a UI key. Falls back to English per key, never renders a raw key in
 * production (returns the last key segment humanised instead).
 * Plural keys are objects {one, few, many, other} selected with Intl.PluralRules when
 * params.count is given.
 */
export function t(lang, key, params = {}) {
  let msg = messages[lang]?.[key];
  if (msg === undefined && params.count !== undefined) {
    const cat = pluralRules[lang].select(params.count);
    msg = messages[lang]?.[`${key}.${cat}`] ?? messages[lang]?.[`${key}.other`];
    if (msg === undefined) {
      const enCat = pluralRules.en.select(params.count);
      msg = messages.en[`${key}.${enCat}`] ?? messages.en[`${key}.other`];
    }
  }
  if (msg === undefined) msg = messages[DEFAULT_LANG][key];
  if (msg === undefined) return key.split('.').pop().replace(/_/g, ' ');
  return interpolate(String(msg), { ...params, count: params.count !== undefined ? formatNumber(lang, params.count) : undefined });
}

export const translator = (lang) => (key, params) => t(lang, key, params);

// ---------- formatting ----------

const nf = Object.fromEntries(LANGS.map((l) => [l, new Intl.NumberFormat(LOCALES[l])]));

export function formatNumber(lang, n) {
  return nf[lang].format(n);
}

/** Whole-dollar amount from integer cents, e.g. "USD 3,960" / "3 960 USD". */
export function formatUsd(lang, cents) {
  const dollars = Math.round(cents / 100);
  return new Intl.NumberFormat(LOCALES[lang], {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'code',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(dollars);
}

export function formatKgs(lang, amount) {
  return `≈ ${formatNumber(lang, amount)} KGS`;
}

const toDate = (d) => (d instanceof Date ? d : new Date(String(d).length === 10 ? `${d}T12:00:00Z` : d));

export function formatDate(lang, d, opts = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!d) return '';
  return new Intl.DateTimeFormat(LOCALES[lang], { timeZone: 'UTC', ...opts }).format(toDate(d));
}

export function formatDateRange(lang, a, b) {
  const fmt = new Intl.DateTimeFormat(LOCALES[lang], { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  try {
    return fmt.formatRange(toDate(a), toDate(b));
  } catch {
    return `${fmt.format(toDate(a))} – ${fmt.format(toDate(b))}`;
  }
}

export function formatDateTime(lang, d) {
  if (!d) return '';
  return new Intl.DateTimeFormat(LOCALES[lang], {
    timeZone: 'Asia/Bishkek',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(toDate(d));
}

/** Month name for 1..12 ("July" / "июль" / "июль"). */
export function monthName(lang, m, style = 'long') {
  return new Intl.DateTimeFormat(LOCALES[lang], { month: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2027, m - 1, 15)));
}

/** "Jul–Sep" style compact season label from a list of months. */
export function seasonLabel(lang, months) {
  if (!months || !months.length) return '';
  const sorted = [...months].sort((a, b) => a - b);
  const first = monthName(lang, sorted[0], 'short').replace('.', '');
  const last = monthName(lang, sorted[sorted.length - 1], 'short').replace('.', '');
  return sorted.length === 1 ? first : `${first}–${last}`;
}

export function capitalize(s) {
  return s ? s[0].toLocaleUpperCase() + s.slice(1) : s;
}
