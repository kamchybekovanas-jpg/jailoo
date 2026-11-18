// External providers against local stubs: S3 SigV4 storage, Resend email, Telegram, Sentry.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash, createHmac } from 'node:crypto';

const objects = new Map();
const calls = [];
const stub = http.createServer((req, res) => {
  let body = [];
  req.on('data', (c) => body.push(c));
  req.on('end', () => {
    body = Buffer.concat(body);
    calls.push({ method: req.method, url: req.url, headers: req.headers, body: body.toString() });
    if (req.url.startsWith('/bucket/')) {
      // Verify the SigV4 signature exactly as S3/R2 would.
      const auth = req.headers.authorization || '';
      const m = /Credential=([^/]+)\/(\d{8})\/([^/]+)\/s3\/aws4_request, SignedHeaders=([^,]+), Signature=([0-9a-f]+)/.exec(auth);
      if (!m) {
        res.writeHead(403);
        return res.end('no auth');
      }
      const [, , date, region, signed, sig] = m;
      const headers = signed.split(';').map((h) => `${h}:${String(req.headers[h]).trim()}\n`).join('');
      const canonical = [req.method, req.url, '', headers, signed, req.headers['x-amz-content-sha256']].join('\n');
      const toSign = ['AWS4-HMAC-SHA256', req.headers['x-amz-date'], `${date}/${region}/s3/aws4_request`, createHash('sha256').update(canonical).digest('hex')].join('\n');
      const kDate = createHmac('sha256', 'AWS4secret-key').update(date).digest();
      const kSign = createHmac('sha256', createHmac('sha256', createHmac('sha256', kDate).update(region).digest()).update('s3').digest()).update('aws4_request').digest();
      if (createHmac('sha256', kSign).update(toSign).digest('hex') !== sig) {
        res.writeHead(403);
        return res.end('bad signature');
      }
      const key = req.url;
      if (req.method === 'PUT') {
        objects.set(key, { body, type: req.headers['content-type'] });
        res.writeHead(200);
        return res.end();
      }
      if (req.method === 'GET') {
        const o = objects.get(key);
        if (!o) {
          res.writeHead(404);
          return res.end();
        }
        res.writeHead(200, { 'content-type': o.type });
        return res.end(o.body);
      }
      if (req.method === 'DELETE') {
        objects.delete(key);
        res.writeHead(204);
        return res.end();
      }
    }
    if (req.url === '/emails') {
      res.writeHead(req.headers.authorization === 'Bearer re_test' ? 200 : 401, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ id: 'email-1' }));
    }
    if (req.url.startsWith('/bot1234567890:good-token-good-token-good-token-xx/sendMessage')) {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, result: { message_id: 42 } }));
    }
    if (req.url.startsWith('/api/7/envelope')) {
      res.writeHead(200);
      return res.end('{}');
    }
    res.writeHead(404);
    res.end();
  });
});
await new Promise((r) => stub.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${stub.address().port}`;
Object.assign(process.env, {
  S3_ENDPOINT: base,
  S3_BUCKET: 'bucket',
  S3_REGION: 'auto',
  S3_ACCESS_KEY_ID: 'access-key',
  S3_SECRET_ACCESS_KEY: 'secret-key',
  EMAIL_PROVIDER: 'resend',
  EMAIL_API_KEY: 're_test',
  EMAIL_API_BASE: base,
  TELEGRAM_BOT_TOKEN: '1234567890:good-token-good-token-good-token-xx',
  TELEGRAM_CHAT_ID: '-1',
  TELEGRAM_API_BASE: base,
  SENTRY_DSN: `http://publickey@127.0.0.1:${stub.address().port}/7`,
});
await import('../helpers.js');
after(() => stub.close());

test('S3 storage signs requests (SigV4) for put, get and delete', async () => {
  const { storage } = await import('../../src/lib/storage.js');
  assert.equal(storage.name, 's3');
  await storage.put('media/2026-11/a b.jpg', Buffer.from('hello'), 'image/jpeg');
  const got = await storage.get('media/2026-11/a b.jpg');
  assert.equal(got.data.toString(), 'hello');
  assert.equal(got.contentType, 'image/jpeg');
  await storage.remove('media/2026-11/a b.jpg');
  assert.equal(await storage.get('media/2026-11/a b.jpg'), null);
});

test('Resend email provider sends JSON with the API key', async () => {
  const { sendEmail } = await import('../../src/lib/notify/mailer.js');
  const id = await sendEmail({ to: 'a@example.com', subject: 'Hi', text: 't', html: '<p>t</p>', replyTo: 'r@example.com' });
  assert.equal(id, 'email-1');
  const call = calls.find((c) => c.url === '/emails');
  assert.deepEqual(JSON.parse(call.body).to, ['a@example.com']);
  await assert.rejects(() => sendEmail({ to: [], subject: 'x' }), /no recipient/);
});

test('Telegram provider posts to the Bot API', async () => {
  const { sendTelegram } = await import('../../src/lib/notify/telegram.js');
  assert.equal(await sendTelegram('hello'), '42');
  const call = calls.find((c) => c.url.startsWith('/bot1234567890:'));
  assert.equal(JSON.parse(call.body).chat_id, '-1');
});

test('Sentry reporter sends an envelope', async () => {
  const { captureException } = await import('../../src/lib/sentry.js');
  captureException(new Error('boom'), { path: '/x' });
  await new Promise((r) => setTimeout(r, 300));
  const call = calls.find((c) => c.url.startsWith('/api/7/envelope'));
  assert.ok(call);
  assert.match(call.headers['x-sentry-auth'], /sentry_key=publickey/);
  assert.match(call.body, /boom/);
});
