// Notification templates (Appendix B): Telegram staff alert, staff email,
// visitor acknowledgement in the visitor's language, owner dead-letter alert.
import { config } from '../config.js';
import { t, formatUsd, formatDateRange, monthName, formatKgs, formatNumber } from '../lib/i18n.js';
import { escapeHtml } from '../lib/html.js';
import { tr } from './i18n-content.js';

const adminLink = (ref) => `${config.publicBaseUrl}/admin/enquiries/${encodeURIComponent(ref)}`;

function tripLine(ctx, lang) {
  const parts = [];
  if (ctx.tour) parts.push(tr(ctx.tour.i18n, lang, 'title'));
  if (ctx.experience) parts.push(tr(ctx.experience.i18n, lang, 'title'));
  if (ctx.departure) parts.push(formatDateRange(lang, ctx.departure.start_date, ctx.departure.end_date));
  else if (ctx.enquiry.preferred_month) {
    const [y, m] = ctx.enquiry.preferred_month.split('-').map(Number);
    parts.push(`${monthName(lang, m)} ${y}`);
  }
  return parts.join(' · ');
}

function estimateLine(e, lang) {
  const s = e.estimate_snapshot;
  if (!s) return null;
  if (s.custom_quote) return t(lang, 'pricing.custom_quote', { n: s.custom_quote_over });
  let line = `${formatUsd(lang, s.total_cents)} — ${t(lang, 'pricing.non_binding')}`;
  if (s.kgs) line += ` (${formatKgs(lang, s.kgs.total)})`;
  return line;
}

export function telegramText(ctx, mode = 'full') {
  const e = ctx.enquiry;
  const L = 'en';
  const lines = [`NEW ENQUIRY · ${e.reference}`];
  lines.push(`Type: ${e.type}`);
  const trip = tripLine(ctx, L);
  if (trip) lines.push(`${ctx.tour ? 'Tour' : 'Interest'}: ${trip}`);
  if (e.travellers) lines.push(`Travellers: ${e.travellers}${e.single_rooms ? ` (${e.single_rooms} single room${e.single_rooms > 1 ? 's' : ''})` : ''}`);
  const est = estimateLine(e, L);
  if (est) lines.push(`Estimate: ${est}`);
  if (mode === 'full') {
    lines.push(`Name: ${e.name} · Language: ${e.language.toUpperCase()}`);
    lines.push(`Email: ${e.email}${e.phone ? ` · WhatsApp: ${e.phone}` : ''}`);
    if (e.message) lines.push(`Message: ${e.message.slice(0, 800)}`);
  } else {
    lines.push(`Language: ${e.language.toUpperCase()}`);
  }
  const src = [e.utm?.utm_source, e.utm?.utm_medium].filter(Boolean).join(' / ');
  if (src) lines.push(`Source: ${src}`);
  if (e.turnstile_status === 'unverified') lines.push('⚠ Bot check unavailable — verify manually');
  lines.push(`Open: ${adminLink(e.reference)}`);
  return lines.join('\n');
}

export function staffEmail(ctx) {
  const e = ctx.enquiry;
  const text = telegramText(ctx, 'full');
  const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#18222B">
<pre style="white-space:pre-wrap;font-family:inherit">${escapeHtml(text)}</pre>
<p><a href="${escapeHtml(adminLink(e.reference))}">Open in the back office</a></p></div>`;
  const trip = tripLine(ctx, 'en');
  return { subject: `New enquiry ${e.reference}${trip ? ` · ${trip}` : ''}`, text, html, replyTo: e.email };
}

export function ackEmail(ctx, settings) {
  const e = ctx.enquiry;
  const lang = e.language;
  const L = (k, p) => t(lang, k, p);
  const trip = tripLine(ctx, lang);
  const est = estimateLine(e, lang);
  const wa = settings.whatsapp ? `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(e.reference)}` : null;
  const rows = [
    [L('email.ack.reference'), e.reference],
    trip && [L('email.ack.trip'), trip],
    e.travellers && [L('form.travellers'), `${formatNumber(lang, e.travellers)}${e.single_rooms ? ` · ${L('form.single_rooms')}: ${e.single_rooms}` : ''}`],
    est && [L('email.ack.estimate'), est],
  ].filter(Boolean);
  const subject = L('email.ack.subject', { reference: e.reference });
  const hours = settings.reply_time_hours || 24;
  const textBody = [
    L('email.ack.greeting', { name: e.name }),
    '',
    L('email.ack.intro'),
    '',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    est ? L('pricing.disclaimer') : null,
    L('email.ack.next', { hours }),
    wa ? `${L('email.ack.whatsapp')}: ${wa}` : null,
    '',
    '—',
    `${settings.company_name} · ${L('brand.descriptor')}`,
    `${settings.legal_name} · ${settings.registration_number}`,
    `${settings.address} · ${settings.contact_email} · ${settings.phone}`,
  ]
    .filter((x) => x !== null)
    .join('\n');
  const html = `<!doctype html><html lang="${lang}"><body style="margin:0;background:#F5F1E8">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:'Golos Text',system-ui,sans-serif;font-size:16px;line-height:1.6;color:#18222B">
<p style="font-family:Georgia,serif;font-size:22px;letter-spacing:.08em;margin:0 0 24px">JAILOO</p>
<p>${escapeHtml(L('email.ack.greeting', { name: e.name }))}</p>
<p>${escapeHtml(L('email.ack.intro'))}</p>
<table style="border-collapse:collapse;width:100%;margin:16px 0;background:#fff;border:1px solid #E2DCCF">
${rows.map(([k, v]) => `<tr><td style="padding:8px 12px;color:#5B6670;border-bottom:1px solid #E2DCCF;width:40%">${escapeHtml(k)}</td><td style="padding:8px 12px;border-bottom:1px solid #E2DCCF"><strong>${escapeHtml(v)}</strong></td></tr>`).join('\n')}
</table>
${est ? `<p style="color:#5B6670;font-size:14px">${escapeHtml(L('pricing.disclaimer'))}</p>` : ''}
<p>${escapeHtml(L('email.ack.next', { hours }))}</p>
${wa ? `<p><a href="${escapeHtml(wa)}" style="color:#1F6F78">${escapeHtml(L('email.ack.whatsapp'))}</a></p>` : ''}
<hr style="border:0;border-top:1px solid #E2DCCF;margin:24px 0">
<p style="font-size:13px;color:#5B6670">${escapeHtml(settings.company_name)} · ${escapeHtml(L('brand.descriptor'))}<br>
${escapeHtml(settings.legal_name)} · ${escapeHtml(settings.registration_number)}<br>
${escapeHtml(settings.address)} · ${escapeHtml(settings.contact_email)} · ${escapeHtml(settings.phone)}</p>
</div></body></html>`;
  return { subject, text: textBody, html };
}

export function ownerAlert(job, enquiryRef) {
  const subject = `[Jailoo] Notification failed permanently${enquiryRef ? ` — ${enquiryRef}` : ''}`;
  const text = [
    `A ${job.kind} notification has failed ${job.attempts} times and moved to the dead-letter state.`,
    enquiryRef ? `Enquiry: ${enquiryRef} — ${adminLink(enquiryRef)}` : '',
    `Last error: ${job.last_error || 'unknown'}`,
    '',
    'The enquiry itself is safely stored. Please contact the visitor manually and check the integration settings.',
  ]
    .filter(Boolean)
    .join('\n');
  return { subject, text, html: `<pre style="font-family:system-ui,sans-serif;white-space:pre-wrap">${escapeHtml(text)}</pre>` };
}
