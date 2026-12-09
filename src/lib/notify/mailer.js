// Transactional email over HTTP APIs (Brevo, Resend or Postmark), with a "log" driver for
// development/tests. SMTP is not used: free Render web services block SMTP ports.
import { mkdir, writeFile } from 'node:fs/promises';
import { config } from '../../config.js';
import { log } from '../log.js';

export const sentMail = []; // inspected by tests and the local dev mailbox

async function sendResend(msg) {
  const res = await fetch(`${config.email.apiBase || 'https://api.resend.com'}/emails`, {
    method: 'POST',
    headers: { authorization: `Bearer ${config.email.apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: config.email.from, to: [].concat(msg.to), subject: msg.subject, html: msg.html, text: msg.text, reply_to: msg.replyTo || undefined }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()).id;
}

/** "Jailoo <a@b.c>" or "a@b.c" → { name, email } */
export function parseAddress(v) {
  const m = /^\s*(?:"?([^"<]*?)"?\s*)?<([^>]+)>\s*$/.exec(String(v || ''));
  if (m) return { name: m[1] || undefined, email: m[2].trim() };
  return { email: String(v || '').trim() };
}

const BREVO_HINTS = {
  401: 'BREVO_API_KEY is wrong — create a new API key in Brevo → SMTP & API → API keys and paste it into Render.',
  400: 'Brevo refused the message. Most often the sender (EMAIL_FROM) is not a verified sender in Brevo → Senders, domains & IPs.',
  403: 'Brevo blocked sending — the account may still be under review or not activated (check the Brevo dashboard and your inbox).',
};

async function sendBrevo(msg) {
  const res = await fetch(`${config.email.apiBase || 'https://api.brevo.com'}/v3/smtp/email`, {
    method: 'POST',
    headers: { 'api-key': config.email.apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: parseAddress(config.email.from),
      to: [].concat(msg.to).map((email) => ({ email })),
      subject: msg.subject,
      htmlContent: msg.html,
      textContent: msg.text,
      ...(msg.replyTo ? { replyTo: parseAddress(msg.replyTo) } : {}),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    throw new Error(`Brevo ${res.status}: ${body}${BREVO_HINTS[res.status] ? ` — ${BREVO_HINTS[res.status]}` : ''}`);
  }
  return (await res.json()).messageId;
}

async function sendPostmark(msg) {
  const res = await fetch(`${config.email.apiBase || 'https://api.postmarkapp.com'}/email`, {
    method: 'POST',
    headers: { 'x-postmark-server-token': config.email.apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ From: config.email.from, To: [].concat(msg.to).join(','), Subject: msg.subject, HtmlBody: msg.html, TextBody: msg.text, ReplyTo: msg.replyTo || undefined, MessageStream: 'outbound' }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Postmark ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()).MessageID;
}

async function sendLog(msg) {
  const id = `log-${Date.now()}-${sentMail.length}`;
  sentMail.push({ id, ...msg, at: new Date() });
  if (sentMail.length > 200) sentMail.shift();
  if (!config.isTest) {
    log.info({ to_count: [].concat(msg.to).length, subject: msg.subject }, 'email (log driver) — not actually sent');
    await mkdir('dev-mailbox', { recursive: true });
    await writeFile(`dev-mailbox/${id}.html`, `<!-- To: ${[].concat(msg.to).join(', ')} | Subject: ${msg.subject} -->\n${msg.html}`);
  }
  return id;
}

export async function sendEmail(msg) {
  if (!msg.to || ![].concat(msg.to).filter(Boolean).length) throw new Error('Email has no recipient');
  const p = config.email.provider;
  if (p === 'brevo') return sendBrevo(msg);
  if (p === 'resend') return sendResend(msg);
  if (p === 'postmark') return sendPostmark(msg);
  if (p === 'log') return sendLog(msg);
  throw new Error(`Unknown EMAIL_PROVIDER ${p}`);
}
