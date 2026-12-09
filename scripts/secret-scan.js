// Secret scan of the working tree and git history (§13; gitleaks runs too in CI).
import { execFileSync } from 'node:child_process';

const PATTERNS = [
  [/\b\d{8,10}:[A-Za-z0-9_-]{35}\b/, 'Telegram bot token'],
  [/\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,}\b/, 'Resend API key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key'],
  [/-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/, 'private key'],
  [/\b0x4AAAAAAA[A-Za-z0-9_-]{20,}\b/, 'Turnstile secret'],
  [/postgres(ql)?:\/\/[^:\s]+:[^@\s]{12,}@(?!localhost)[^\s'"]+/, 'database URL with password'],
  [/\bsk_live_[A-Za-z0-9]{20,}\b/, 'live payment key'],
];
let text = '';
try {
  text = execFileSync('git', ['log', '-p', '--all', '--no-color'], { maxBuffer: 512 * 1024 * 1024 }).toString();
} catch {
  /* not a git repository yet */
}
try {
  text += execFileSync('git', ['diff', '--cached', '--no-color']).toString();
  text += execFileSync('git', ['ls-files', '-z', '--others', '--cached', '--exclude-standard'])
    .toString()
    .split('\0')
    .filter((f) => f && !/\.(woff2?|png|jpg|ico)$/.test(f))
    .map((f) => {
      try {
        return execFileSync('cat', [f]).toString();
      } catch {
        return '';
      }
    })
    .join('\n');
} catch {
  /* ignore */
}
// Obvious test fixtures are not secrets.
const ALLOW = [/1234567890:good-token-good-token-good-token-xx/g, /1111111111:invalidated-token-invalidated-token-x/g];
for (const a of ALLOW) text = text.replace(a, '[test-fixture]');
const hits = PATTERNS.filter(([re]) => re.test(text)).map(([, name]) => name);
if (hits.length) {
  console.error(`secret scan: possible secrets found — ${hits.join(', ')}`);
  process.exit(1);
}
console.log('secret scan ok');
