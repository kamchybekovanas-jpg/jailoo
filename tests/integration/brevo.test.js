// Brevo HTTP email API (used on free Render, where SMTP ports are blocked).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

const calls = [];
let reply = { status: 201, body: { messageId: '<abc@smtp-relay.brevo.com>' } };
const stub = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    calls.push({ url: req.url, headers: req.headers, body: JSON.parse(body || '{}') });
    res.writeHead(reply.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(reply.body));
  });
});
await new Promise((r) => stub.listen(0, '127.0.0.1', r));
Object.assign(process.env, {
  BREVO_API_KEY: ' xkeysib-test-key\n', // pasted with spaces / newline
  EMAIL_API_BASE: `http://127.0.0.1:${stub.address().port}`,
  ADMIN_EMAIL: 'owner@example.com',
  EMAIL_FROM: '',
  EMAIL_PROVIDER: '',
});
await import('../helpers.js');
after(() => stub.close());

test('BREVO_API_KEY alone selects Brevo; sender defaults to ADMIN_EMAIL; staff alerts go to ADMIN_EMAIL', async () => {
  const { config } = await import('../../src/config.js');
  assert.equal(config.email.provider, 'brevo');
  assert.equal(config.email.apiKey, 'xkeysib-test-key');
  assert.equal(config.email.from, 'Jailoo <owner@example.com>');
  assert.equal(config.email.staffTo, 'owner@example.com');
  const { sendEmail } = await import('../../src/lib/notify/mailer.js');
  const id = await sendEmail({ to: 'guest@example.com', subject: 'Привет', html: '<p>Hi</p>', text: 'Hi', replyTo: 'Team <team@example.com>' });
  assert.equal(id, '<abc@smtp-relay.brevo.com>');
  const c = calls.at(-1);
  assert.equal(c.url, '/v3/smtp/email');
  assert.equal(c.headers['api-key'], 'xkeysib-test-key');
  assert.deepEqual(c.body.sender, { name: 'Jailoo', email: 'owner@example.com' });
  assert.deepEqual(c.body.to, [{ email: 'guest@example.com' }]);
  assert.deepEqual(c.body.replyTo, { name: 'Team', email: 'team@example.com' });
  assert.equal(c.body.subject, 'Привет');
  assert.equal(c.body.htmlContent, '<p>Hi</p>');
});

test('Brevo errors carry a hint for the admin (wrong key, unverified sender)', async () => {
  const { sendEmail } = await import('../../src/lib/notify/mailer.js');
  reply = { status: 401, body: { code: 'unauthorized', message: 'Key not found' } };
  await assert.rejects(sendEmail({ to: 'a@b.c', subject: 's', html: 'h', text: 't' }), /Brevo 401.*BREVO_API_KEY is wrong/);
  reply = { status: 400, body: { code: 'invalid_parameter', message: 'Sender is invalid / inactive' } };
  await assert.rejects(sendEmail({ to: 'a@b.c', subject: 's', html: 'h', text: 't' }), /Brevo 400.*verified sender/);
});

test('parseAddress handles bare and named addresses', async () => {
  const { parseAddress } = await import('../../src/lib/notify/mailer.js');
  assert.deepEqual(parseAddress('a@b.c'), { email: 'a@b.c' });
  assert.deepEqual(parseAddress('"Jailoo Tours" <hi@x.kg>'), { name: 'Jailoo Tours', email: 'hi@x.kg' });
});
