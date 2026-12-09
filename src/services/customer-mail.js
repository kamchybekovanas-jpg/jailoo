// E-mails to customers in their language: confirm address, reset password.
// Queued in the outbox (kind user_email) so a slow or failing provider never breaks sign-up.
import { q } from '../lib/db/index.js';
import { escapeHtml } from '../lib/html.js';
import { t } from '../lib/i18n.js';
import { config, LANGS } from '../config.js';
import { createCustomerToken, VERIFY_HOURS, RESET_MINUTES } from './customers.js';

function layout(lang, { greeting, lines, cta, link, note }) {
  const L = (k, p) => t(lang, k, p);
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#F5F1E8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F1E8"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #E2DCCF;border-radius:12px;overflow:hidden">
<tr><td style="background:#18222B;padding:22px 32px">
  <span style="font-family:Georgia,serif;font-size:22px;letter-spacing:.12em;color:#F5F1E8">JAILOO</span>
  <span style="display:block;font-family:system-ui,sans-serif;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#C8963E;margin-top:2px">${escapeHtml(L('brand.descriptor'))}</span>
</td></tr>
<tr><td style="padding:32px;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:16px;line-height:1.6;color:#18222B">
  <p style="margin:0 0 16px;font-size:18px"><strong>${escapeHtml(greeting)}</strong></p>
  ${lines.map((l) => `<p style="margin:0 0 16px">${escapeHtml(l)}</p>`).join('\n  ')}
  <p style="margin:28px 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#B4432F;color:#ffffff;font-weight:600;padding:14px 26px;border-radius:8px;text-decoration:none">${escapeHtml(cta)}</a></p>
  <p style="margin:0 0 8px;color:#5B6670;font-size:13px">${escapeHtml(L('account.mail_link_hint'))}</p>
  <p style="margin:0 0 20px;font-size:13px;word-break:break-all"><a href="${escapeHtml(link)}" style="color:#1F6F78">${escapeHtml(link)}</a></p>
  <p style="margin:0;color:#5B6670;font-size:13px">${escapeHtml(note)}</p>
</td></tr>
<tr><td style="padding:18px 32px;border-top:1px solid #E2DCCF;font-family:system-ui,sans-serif;font-size:12px;color:#8A8F94">Jailoo · ${escapeHtml(config.publicBaseUrl.replace(/^https?:\/\//, ''))}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [greeting, '', ...lines, '', `${cta}: ${link}`, '', note].join('\n');
  return { html, text };
}

const langOf = (c, lang) => (LANGS.includes(lang) ? lang : LANGS.includes(c.language) ? c.language : 'en');

export function verifyEmail(c, lang, link) {
  const L = (k, p) => t(lang, k, p);
  return {
    subject: L('account.mail_verify_subject'),
    ...layout(lang, {
      greeting: L('account.mail_hello', { name: c.name }),
      lines: [L('account.mail_verify_intro'), L('account.mail_verify_why')],
      cta: L('account.mail_verify_cta'),
      link,
      note: L('account.mail_verify_note', { hours: VERIFY_HOURS }),
    }),
  };
}

export function resetEmail(c, lang, link) {
  const L = (k, p) => t(lang, k, p);
  return {
    subject: L('account.mail_reset_subject'),
    ...layout(lang, {
      greeting: L('account.mail_hello', { name: c.name }),
      lines: [L('account.mail_reset_intro')],
      cta: L('account.mail_reset_cta'),
      link,
      note: L('account.mail_reset_note', { minutes: RESET_MINUTES }),
    }),
  };
}

async function enqueue(to, msg) {
  await q("INSERT INTO outbox_jobs (kind, payload) VALUES ('user_email', $1::jsonb)", [JSON.stringify({ to, ...msg })]);
}

/** Send (queue) the "confirm your e-mail" letter with a fresh link. */
export async function sendVerification(c, lang) {
  const l = langOf(c, lang);
  const raw = await createCustomerToken(c.id, 'verify');
  await enqueue(c.email, verifyEmail(c, l, `${config.publicBaseUrl}/${l}/account/verify/${raw}`));
}

/** Send (queue) the password-reset letter. */
export async function sendPasswordReset(c, lang) {
  const l = langOf(c, lang);
  const raw = await createCustomerToken(c.id, 'reset');
  await enqueue(c.email, resetEmail(c, l, `${config.publicBaseUrl}/${l}/account/reset/${raw}`));
}
