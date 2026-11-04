// Object storage for media. S3-compatible (Cloudflare R2, AWS S3, MinIO) when
// S3_BUCKET is set; otherwise the local filesystem (development and tests only —
// Render instance disks are ephemeral, §12).
import { createHash, createHmac } from 'node:crypto';
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const encodeKey = (key) => key.split('/').map(encodeURIComponent).join('/');

function signedRequest(s3, method, key, body = Buffer.alloc(0), extraHeaders = {}) {
  const endpoint = new URL(s3.endpoint);
  const host = endpoint.host;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const date = amzDate.slice(0, 8);
  const payloadHash = sha256(body);
  const uri = `${endpoint.pathname.replace(/\/$/, '')}/${s3.bucket}/${encodeKey(key)}`;
  const headers = { host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate, ...extraHeaders };
  const names = Object.keys(headers).map((h) => h.toLowerCase()).sort();
  const canonicalHeaders = names.map((n) => `${n}:${String(headers[Object.keys(headers).find((h) => h.toLowerCase() === n)]).trim()}\n`).join('');
  const signedHeaders = names.join(';');
  const canonical = [method, uri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${date}/${s3.region}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonical)].join('\n');
  const kDate = hmac(`AWS4${s3.secretAccessKey}`, date);
  const kSigning = hmac(hmac(hmac(kDate, s3.region), 's3'), 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(toSign).digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${s3.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const reqHeaders = { ...headers, authorization };
  delete reqHeaders.host;
  return fetch(`${endpoint.origin}${uri}`, { method, headers: reqHeaders, body: method === 'PUT' ? body : undefined });
}

const s3Driver = (s3) => ({
  name: 's3',
  async put(key, data, contentType) {
    const res = await signedRequest(s3, 'PUT', key, data, { 'content-type': contentType });
    if (!res.ok) throw new Error(`S3 PUT ${key} failed: ${res.status} ${await res.text()}`);
  },
  async get(key) {
    const res = await signedRequest(s3, 'GET', key);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`S3 GET ${key} failed: ${res.status}`);
    return { data: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get('content-type') };
  },
  async remove(key) {
    const res = await signedRequest(s3, 'DELETE', key);
    if (!res.ok && res.status !== 404) throw new Error(`S3 DELETE ${key} failed: ${res.status}`);
  },
});

const MIME = { avif: 'image/avif', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml' };

const localDriver = (dir) => ({
  name: 'local',
  async put(key, data) {
    const p = path.resolve(dir, key);
    if (!p.startsWith(path.resolve(dir))) throw new Error('Invalid key');
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, data);
  },
  async get(key) {
    const p = path.resolve(dir, key);
    if (!p.startsWith(path.resolve(dir))) return null;
    try {
      return { data: await readFile(p), contentType: MIME[path.extname(p).slice(1)] || 'application/octet-stream' };
    } catch {
      return null;
    }
  },
  async remove(key) {
    try {
      await unlink(path.resolve(dir, key));
    } catch {
      /* already gone */
    }
  },
});

export const storage = config.s3 ? s3Driver(config.s3) : localDriver(config.localStorageDir);
