// Telegram Bot API staff alerts.
import { config } from '../../config.js';
import { log } from '../log.js';

export const sentTelegram = [];

/** Describes what is wrong with a token without revealing it. */
export function tokenProblem(token) {
  if (/^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(token)) return null;
  const bad = [...new Set([...token].filter((c) => !/[A-Za-z0-9_:-]/.test(c)))];
  if (bad.length) {
    const names = bad.slice(0, 5).map((c) => `"${c}" (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}${/[\u0400-\u04FF]/.test(c) ? ', Cyrillic letter' : ''})`);
    return `contains characters that are not allowed: ${names.join(', ')}`;
  }
  const colon = token.indexOf(':');
  if (colon === -1) return `the ":" between the bot number and the secret is missing (${token.length} characters)`;
  const [id, secret] = [token.slice(0, colon), token.slice(colon + 1)];
  if (!/^\d{5,}$/.test(id)) return `the part before ":" must be digits only (it has ${id.length} characters)`;
  return `the part after ":" is ${secret.length} characters long, expected 35`;
} // used in development/tests when no token is configured

export async function sendTelegram(text, { chatId = config.telegram.chatId } = {}) {
  if (!config.telegram.token) {
    // Telegram is optional: without a token alerts are only logged (and visible in the back office).
    sentTelegram.push({ chatId, text, at: new Date() });
    if (!config.isTest) log.info({ chars: text.length }, 'telegram (dev log driver) — not actually sent');
    return 'dev';
  }
  if (!chatId) throw new Error('TELEGRAM_CHAT_ID is not configured');
  const problem = tokenProblem(config.telegram.token);
  if (problem) throw new Error(`TELEGRAM_BOT_TOKEN: ${problem}. Copy the token again from @BotFather (tap it to copy) and paste it into Render`);
  const res = await fetch(`${config.telegram.apiBase}/bot${config.telegram.token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.ok) {
    const hint = res.status === 404 ? ' (the bot token is malformed — copy it again from @BotFather)' : res.status === 401 ? ' (wrong bot token)' : res.status === 403 ? ' (press Start in the bot chat first)' : res.status === 400 ? ' (check TELEGRAM_CHAT_ID)' : '';
    throw new Error(`Telegram ${res.status}: ${body.description || 'error'}${hint}`);
  }
  return String(body.result?.message_id ?? '');
}
