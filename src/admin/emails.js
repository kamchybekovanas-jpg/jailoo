// Staff emails: invitations and password resets (links expire after 30 minutes, ADM-11).
import { escapeHtml } from '../lib/html.js';

const wrap = (lines, link, cta) => `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#18222B;max-width:520px">
<p style="font-family:Georgia,serif;letter-spacing:.08em;font-size:20px">JAILOO</p>
${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('\n')}
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#B4432F;color:#fff;padding:10px 18px;border-radius:4px;text-decoration:none">${escapeHtml(cta)}</a></p>
<p style="color:#5B6670;font-size:13px">If the button does not work, copy this link: ${escapeHtml(link)}</p></div>`;

export function invitationEmail(link, role) {
  const lines = [
    `You have been invited to the Jailoo back office as ${role}.`,
    'Choose a password, then set up two-factor authentication with an authenticator app (Google Authenticator, 1Password, Aegis…).',
    'This link expires in 30 minutes. If it has expired, use "Forgot password" on the sign-in page.',
  ];
  return { subject: 'Your Jailoo back-office invitation', text: `${lines.join('\n\n')}\n\n${link}`, html: wrap(lines, link, 'Accept invitation') };
}

export function resetEmail(link) {
  const lines = ['Someone asked to reset the password of your Jailoo back-office account.', 'The link expires in 30 minutes. If you did not ask for this, ignore this email.'];
  return { subject: 'Reset your Jailoo password', text: `${lines.join('\n\n')}\n\n${link}`, html: wrap(lines, link, 'Choose a new password') };
}
