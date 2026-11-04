import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hotp, totp, verifyTotp, base32Encode, generateSecret } from '../../src/lib/totp.js';
import { hashPassword, verifyPassword, passwordProblems } from '../../src/lib/passwords.js';
import { html, raw } from '../../src/lib/html.js';
import { markdown } from '../../src/lib/markdown.js';
import { parseForm } from '../../src/lib/http/core.js';

test('HOTP matches RFC 4226 test vectors', () => {
  const s = base32Encode(Buffer.from('12345678901234567890'));
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => hotp(s, i)), ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489']);
});

test('TOTP accepts ±1 step and blocks replay', () => {
  const s = generateSecret();
  const now = Date.now();
  const code = totp(s, now);
  const step = verifyTotp(s, code, { now });
  assert.ok(step);
  assert.equal(verifyTotp(s, code, { now, lastStep: step }), null);
  assert.ok(verifyTotp(s, totp(s, now - 30_000), { now }));
  assert.equal(verifyTotp(s, totp(s, now - 120_000), { now }), null);
  assert.equal(verifyTotp(s, 'abcdef', { now }), null);
});

test('Argon2id hashes verify and use PHC format', async () => {
  const h = await hashPassword('correct horse battery staple');
  assert.match(h, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  assert.equal(await verifyPassword('correct horse battery staple', h), true);
  assert.equal(await verifyPassword('wrong', h), false);
  assert.deepEqual(passwordProblems('short'), ['too_short']);
});

test('templates escape by default', () => {
  const evil = '<script>alert(1)</script>"';
  assert.equal(String(html`<p title="${evil}">${evil}</p>`), '<p title="&lt;script&gt;alert(1)&lt;/script&gt;&quot;">&lt;script&gt;alert(1)&lt;/script&gt;&quot;</p>');
  assert.equal(String(html`${raw('<b>ok</b>')}`), '<b>ok</b>');
});

test('markdown only allows safe links and escapes HTML', () => {
  const out = String(markdown('## Title\n\nHello <img src=x onerror=alert(1)> [x](javascript:alert(1)) [ok](/privacy)\n\n- a\n- **b**'));
  assert.ok(!out.includes('<img'));
  assert.ok(!out.includes('javascript:'));
  assert.ok(out.includes('<a href="/privacy">ok</a>'));
  assert.ok(out.includes('<ul><li>a</li><li><strong>b</strong></li></ul>'));
});

test('form parser builds nested rows and ignores prototype keys', () => {
  const v = parseForm('days%5B0%5D%5Bday_no%5D=1&days%5B0%5D%5Bi18n%5D%5Ben%5D%5Btitle%5D=A&days%5B1%5D%5Bday_no%5D=2&m%5B%5D=B&m%5B%5D=L&__proto__%5Bx%5D=1');
  assert.equal(v.days[1].day_no, '2');
  assert.equal(v.days[0].i18n.en.title, 'A');
  assert.deepEqual(v.m, ['B', 'L']);
  assert.equal({}.x, undefined);
});
