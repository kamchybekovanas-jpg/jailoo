// Small HTTP toolkit: routing, context, body parsing, cookies, compression and
// problem+json errors. Replaces Fastify (see README "Deviations") while keeping
// the same ideas: per-route schema validation, body limits, rate limits and hooks.
import zlib from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { SafeHtml } from '../html.js';
import { config } from '../../config.js';

export class HttpError extends Error {
  constructor(status, title, detail, extra = {}) {
    super(detail || title);
    this.status = status;
    this.title = title;
    this.detail = detail;
    this.extra = extra;
  }
}

// ---------- cookies ----------

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k || k in out) continue;
    try {
      out[k] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[k] = part.slice(i + 1).trim();
    }
  }
  return out;
}

export function serializeCookie(name, value, opts = {}) {
  let s = `${name}=${encodeURIComponent(value)}`;
  if (opts.maxAge !== undefined) s += `; Max-Age=${Math.floor(opts.maxAge)}`;
  s += `; Path=${opts.path || '/'}`;
  if (opts.httpOnly) s += '; HttpOnly';
  if (opts.secure) s += '; Secure';
  if (opts.sameSite) s += `; SameSite=${opts.sameSite}`;
  return s;
}

// ---------- body parsing ----------

function setDeep(obj, keyPath, value) {
  // Supports a[b][0][c] style names (urlencoded forms with nested rows).
  const parts = [];
  const re = /([^[\]]+)|\[\]/g;
  let m;
  const first = keyPath.indexOf('[');
  parts.push(first === -1 ? keyPath : keyPath.slice(0, first));
  if (first !== -1) {
    const rest = keyPath.slice(first);
    while ((m = re.exec(rest))) parts.push(m[1] === undefined ? '' : m[1]);
  }
  let cur = obj;
  for (let i = 0; i < parts.length; i++) {
    const key = parts[i];
    const last = i === parts.length - 1;
    const nextIsIndex = !last && /^\d*$/.test(parts[i + 1]);
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return;
    if (Array.isArray(cur) && key === '') {
      if (last) cur.push(value);
      else {
        const child = nextIsIndex ? [] : {};
        cur.push(child);
        cur = child;
      }
      continue;
    }
    if (last) {
      if (cur[key] === undefined) cur[key] = value;
      else if (Array.isArray(cur[key])) cur[key].push(value);
      else cur[key] = [cur[key], value];
    } else {
      if (cur[key] === undefined || typeof cur[key] !== 'object') {
        cur[key] = nextIsIndex ? [] : {};
      }
      cur = cur[key];
    }
  }
}

export function parseForm(text) {
  const out = {};
  if (!text) return out;
  for (const pair of text.split('&')) {
    if (!pair) continue;
    const i = pair.indexOf('=');
    const k = decodeURIComponent((i < 0 ? pair : pair.slice(0, i)).replace(/\+/g, ' '));
    const v = i < 0 ? '' : decodeURIComponent(pair.slice(i + 1).replace(/\+/g, ' '));
    if (k.length > 200) continue;
    setDeep(out, k, v);
  }
  // compact sparse arrays created from indexed names
  const compact = (o) => {
    if (Array.isArray(o)) return o.filter((x) => x !== undefined).map(compact);
    if (o && typeof o === 'object') for (const k of Object.keys(o)) o[k] = compact(o[k]);
    return o;
  };
  return compact(out);
}

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > limit) {
      req.resume();
      return reject(new HttpError(413, 'Payload too large'));
    }
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new HttpError(413, 'Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function parseMultipart(buf, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  if (!m) throw new HttpError(400, 'Bad multipart body');
  const boundary = Buffer.from('--' + (m[1] || m[2]));
  const fields = {};
  const files = [];
  let pos = buf.indexOf(boundary);
  while (pos !== -1) {
    pos += boundary.length;
    if (buf[pos] === 0x2d && buf[pos + 1] === 0x2d) break; // closing --
    pos += 2; // CRLF
    const headerEnd = buf.indexOf('\r\n\r\n', pos);
    if (headerEnd === -1) break;
    const headerText = buf.toString('utf8', pos, headerEnd);
    const next = buf.indexOf(boundary, headerEnd + 4);
    if (next === -1) break;
    const content = buf.subarray(headerEnd + 4, next - 2);
    const disp = /content-disposition:[^\n]*?;\s*name="([^"]*)"(?:;\s*filename="([^"]*)")?/i.exec(headerText);
    const ctype = /content-type:\s*([^\r\n]+)/i.exec(headerText);
    if (disp) {
      if (disp[2] !== undefined) {
        if (content.length) files.push({ field: disp[1], filename: disp[2], contentType: ctype ? ctype[1].trim() : 'application/octet-stream', data: Buffer.from(content) });
      } else setDeep(fields, disp[1], content.toString('utf8'));
    }
    pos = next;
  }
  return { fields, files };
}

// ---------- context ----------

const COMPRESSIBLE = /^(text\/|application\/(json|javascript|xml|problem\+json|ld\+json|manifest\+json)|image\/svg\+xml)/;

export class Context {
  constructor(req, res, app) {
    this.req = req;
    this.res = res;
    this.app = app;
    this.method = req.method;
    this.url = new URL(req.url, 'http://local');
    this.path = this.url.pathname;
    this.query = Object.fromEntries(this.url.searchParams);
    this.headers = req.headers;
    this.params = {};
    this.state = {};
    this.cookies = parseCookies(req.headers.cookie);
    this.requestId = req.headers['x-request-id'] || randomUUID();
    this.ip = clientIp(req);
    this.responseHeaders = { 'x-request-id': this.requestId };
    this.setCookies = [];
    this._body = undefined;
    this.done = false;
  }

  header(name, value) {
    this.responseHeaders[name.toLowerCase()] = value;
    return this;
  }

  cookie(name, value, opts) {
    this.setCookies.push(serializeCookie(name, value, opts));
  }

  async body({ limit = 32 * 1024 } = {}) {
    if (this._body !== undefined) return this._body;
    const ct = (this.headers['content-type'] || '').toLowerCase();
    const buf = await readRaw(this.req, limit);
    if (ct.startsWith('application/json')) {
      try {
        this._body = buf.length ? JSON.parse(buf.toString('utf8')) : {};
      } catch {
        throw new HttpError(400, 'Invalid JSON body');
      }
    } else if (ct.startsWith('application/x-www-form-urlencoded')) {
      this._body = parseForm(buf.toString('utf8'));
    } else if (ct.startsWith('multipart/form-data')) {
      this._body = parseMultipart(buf, ct);
    } else {
      this._body = buf.length ? buf : {};
    }
    return this._body;
  }

  send(status, body, contentType) {
    if (this.done) return;
    this.done = true;
    const res = this.res;
    let payload = body;
    if (payload instanceof SafeHtml) payload = payload.value;
    if (typeof payload === 'string') payload = Buffer.from(payload, 'utf8');
    const headers = { ...this.app.defaultHeaders(this), ...this.responseHeaders };
    if (contentType) headers['content-type'] = contentType;
    if (this.setCookies.length) headers['set-cookie'] = this.setCookies;
    if (payload && payload.length > 1024 && COMPRESSIBLE.test(headers['content-type'] || '') && this.method !== 'HEAD') {
      const ae = this.headers['accept-encoding'] || '';
      if (/\bbr\b/.test(ae)) {
        payload = zlib.brotliCompressSync(payload, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } });
        headers['content-encoding'] = 'br';
      } else if (/\bgzip\b/.test(ae)) {
        payload = zlib.gzipSync(payload, { level: 6 });
        headers['content-encoding'] = 'gzip';
      }
      headers.vary = headers.vary ? headers.vary + ', Accept-Encoding' : 'Accept-Encoding';
    }
    if (payload) headers['content-length'] = payload.length;
    res.writeHead(status, headers);
    res.end(this.method === 'HEAD' ? undefined : payload);
  }

  html(status, body) {
    if (typeof status !== 'number') [status, body] = [200, status];
    this.send(status, body, 'text/html; charset=utf-8');
  }

  json(status, obj) {
    if (typeof status !== 'number') [status, obj] = [200, status];
    this.send(status, JSON.stringify(obj), 'application/json; charset=utf-8');
  }

  problem(status, title, detail, extra = {}) {
    this.send(
      status,
      JSON.stringify({ type: 'about:blank', title, status, ...(detail ? { detail } : {}), ...extra }),
      'application/problem+json; charset=utf-8',
    );
  }

  redirect(location, status = 302) {
    this.header('location', location);
    this.send(status, '', 'text/plain; charset=utf-8');
  }

  wantsJson() {
    return (this.headers.accept || '').includes('application/json') || this.path.startsWith('/api/');
  }
}

export function clientIp(req) {
  if (config.trustProxy) {
    const cf = req.headers['cf-connecting-ip'];
    if (cf) return String(cf).trim();
    const xff = req.headers['x-forwarded-for'];
    if (xff) return String(xff).split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

// ---------- router ----------

function compile(pattern) {
  const keys = [];
  const src = pattern
    .split('/')
    .map((seg) => {
      if (seg.startsWith(':')) {
        keys.push(seg.slice(1));
        return '([^/]+)';
      }
      if (seg === '*') {
        keys.push('wild');
        return '(.*)';
      }
      return seg.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return { re: new RegExp(`^${src}/?$`), keys };
}

export class Router {
  constructor() {
    this.routes = [];
    this.hooks = [];
  }
  add(method, pattern, handler, opts = {}) {
    const { re, keys } = compile(pattern);
    for (const m of [].concat(method)) this.routes.push({ method: m, pattern, re, keys, handler, opts });
    return this;
  }
  get(p, h, o) {
    return this.add(['GET', 'HEAD'], p, h, o);
  }
  post(p, h, o) {
    return this.add('POST', p, h, o);
  }
  patch(p, h, o) {
    return this.add('PATCH', p, h, o);
  }
  put(p, h, o) {
    return this.add('PUT', p, h, o);
  }
  delete(p, h, o) {
    return this.add('DELETE', p, h, o);
  }
  /** All routes matching the path for this method, in registration order (handlers may fall through by returning null). */
  matchAll(method, path) {
    const out = [];
    let pathMatched = false;
    for (const r of this.routes) {
      const m = r.re.exec(path);
      if (!m) continue;
      pathMatched = true;
      if (r.method !== method) continue;
      const params = {};
      r.keys.forEach((k, i) => {
        try {
          params[k] = decodeURIComponent(m[i + 1]);
        } catch {
          params[k] = m[i + 1];
        }
      });
      out.push({ route: r, params });
    }
    return { matches: out, pathMatched };
  }
}

// ---------- rate limiting (fixed window, in memory — one instance per §4 A3) ----------

export class RateLimiter {
  constructor() {
    this.buckets = new Map();
    this.timer = setInterval(() => this.sweep(), 60_000);
    this.timer.unref();
  }
  hit(key, max, windowMs) {
    const now = Date.now();
    let b = this.buckets.get(key);
    if (!b || b.resetAt <= now) {
      b = { count: 0, resetAt: now + windowMs };
      this.buckets.set(key, b);
    }
    b.count++;
    return { allowed: b.count <= max, remaining: Math.max(0, max - b.count), resetAt: b.resetAt };
  }
  reset() {
    this.buckets.clear();
  }
  sweep() {
    const now = Date.now();
    for (const [k, b] of this.buckets) if (b.resetAt <= now) this.buckets.delete(k);
  }
}
