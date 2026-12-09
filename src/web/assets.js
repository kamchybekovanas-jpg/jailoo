// Static assets from /public with content-hash cache busting and in-memory
// precompression. URLs look like /assets/css/site.css?v=1a2b3c4d and are immutable.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public');

const TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const files = new Map();

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else {
      const rel = '/' + path.relative(PUBLIC_DIR, p).split(path.sep).join('/');
      const data = readFileSync(p);
      const type = TYPES[path.extname(p)] || 'application/octet-stream';
      const hash = createHash('sha256').update(data).digest('hex').slice(0, 10);
      const entry = { data, type, hash };
      if (/^(text|application\/(json|manifest)|image\/svg)/.test(type) && data.length > 512) {
        entry.br = zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: data.length > 300_000 ? 6 : 11 } });
        entry.gz = zlib.gzipSync(data, { level: 9 });
      }
      files.set(rel, entry);
    }
  }
}
walk(PUBLIC_DIR);

export function assetUrl(rel) {
  const f = files.get(rel);
  return `/assets${rel}${f ? `?v=${f.hash}` : ''}`;
}

export function getAsset(rel) {
  return files.get(rel) || null;
}

/** Serve /assets/* and a few root files (favicon, robots handled elsewhere). */
export function serveAsset(ctx, rel) {
  const f = files.get(rel);
  if (!f) return false;
  const ae = ctx.headers['accept-encoding'] || '';
  let body = f.data;
  if (f.br && /\bbr\b/.test(ae)) {
    body = f.br;
    ctx.header('content-encoding', 'br');
  } else if (f.gz && /\bgzip\b/.test(ae)) {
    body = f.gz;
    ctx.header('content-encoding', 'gzip');
  }
  if (f.br) ctx.header('vary', 'Accept-Encoding');
  ctx.header('cache-control', ctx.query.v ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
  ctx.header('etag', `"${f.hash}"`);
  if (ctx.headers['if-none-match'] === `"${f.hash}"`) {
    ctx.send(304, '');
    return true;
  }
  ctx.done = true;
  const headers = { ...ctx.app.defaultHeaders(ctx), ...ctx.responseHeaders, 'content-type': f.type, 'content-length': body.length };
  ctx.res.writeHead(200, headers);
  ctx.res.end(ctx.method === 'HEAD' ? undefined : body);
  return true;
}
