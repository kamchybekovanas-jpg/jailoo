// Telegram Bot API staff alerts.
import { config } from '../../config.js';
import { log } from '../log.js';

export const sentTelegram = []; // used in development/tests when no token is configured

export async function sendTelegram(text, { chatId = config.telegram.chatId } = {}) {
  if (!config.telegram.token) {
    // Telegram is optional: without a token alerts are only logged (and visible in the back office).
    sentTelegram.push({ chatId, text, at: new Date() });
    if (!config.isTest) log.info({ chars: text.length }, 'telegram (dev log driver) — not actually sent');
    return 'dev';
  }
  if (!chatId) throw new Error('TELEGRAM_CHAT_ID is not configured');
  const res = await fetch(`${config.telegram.apiBase}/bot${config.telegram.token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.ok) throw new Error(`Telegram ${res.status}: ${body.description || 'error'}`);
  return String(body.result?.message_id ?? '');
}
