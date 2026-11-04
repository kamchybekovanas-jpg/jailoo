// Cloudflare Turnstile verification. An outage at Cloudflare must never lose a lead:
// network errors and 5xx responses return 'unverified' and the enquiry is accepted (§10).
import { config } from '../../config.js';

export const turnstileEnabled = () => Boolean(config.turnstile.secretKey);

/** @returns {Promise<'verified'|'unverified'|'failed'|'missing'|'skipped'>} */
export async function verifyTurnstile(token, ip) {
  if (!turnstileEnabled()) return 'skipped';
  if (!token) return 'missing';
  try {
    const res = await fetch(config.turnstile.verifyUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: config.turnstile.secretKey, response: token, remoteip: ip || '' }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.status >= 500) return 'unverified';
    const data = await res.json();
    return data.success ? 'verified' : 'failed';
  } catch {
    return 'unverified';
  }
}
