// Minimal, dependency-free PostgreSQL client and pool (wire protocol v3).
// Supports: TCP or TLS (sslmode=require/verify-full), SCRAM-SHA-256, MD5 and cleartext auth,
// the extended query protocol with text parameters, the simple query protocol for
// multi-statement scripts (migrations), transactions and connection pooling.
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

export class PgError extends Error {
  constructor(fields) {
    super(fields.M || 'PostgreSQL error');
    this.name = 'PgError';
    this.code = fields.C;
    this.severity = fields.S;
    this.detail = fields.D;
    this.constraint = fields.n;
    this.table = fields.t;
    this.column = fields.c;
  }
}

export function parseConnectionString(url) {
  const u = new URL(url);
  const sslmode = u.searchParams.get('sslmode') || (u.searchParams.get('ssl') === 'true' ? 'require' : 'disable');
  return {
    host: decodeURIComponent(u.hostname) || 'localhost',
    port: Number(u.port || 5432),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, '')) || decodeURIComponent(u.username),
    sslmode,
  };
}

// ---------- value encoding / decoding ----------

function encodeArrayElement(v) {
  if (v === null || v === undefined) return 'NULL';
  if (Array.isArray(v)) return encodeArray(v);
  const s = v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);
  return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}
function encodeArray(arr) {
  return '{' + arr.map(encodeArrayElement).join(',') + '}';
}

export function encodeParam(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'boolean') return v ? 't' : 'f';
  if (Array.isArray(v)) return encodeArray(v);
  if (Buffer.isBuffer(v)) return '\\x' + v.toString('hex');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function parseArray(text, parseElement) {
  // Parses a one-dimensional PostgreSQL array literal like {1,2,"a b",NULL}
  if (text === '{}') return [];
  const out = [];
  let i = 1;
  while (i < text.length - 1) {
    let value;
    let quoted = false;
    if (text[i] === '"') {
      quoted = true;
      i++;
      let s = '';
      while (text[i] !== '"') {
        if (text[i] === '\\') i++;
        s += text[i++];
      }
      i++;
      value = s;
    } else {
      let j = i;
      while (j < text.length - 1 && text[j] !== ',') j++;
      value = text.slice(i, j);
      i = j;
    }
    out.push(!quoted && value === 'NULL' ? null : parseElement(value));
    i++; // skip comma
  }
  return out;
}

const ident = (s) => s;
const toInt = (s) => Number(s);
const toBool = (s) => s === 't';
const toJson = (s) => JSON.parse(s);
const toDate = (s) => {
  if (s === 'infinity' || s === '-infinity') return s;
  // PostgreSQL timestamptz text looks like 2026-11-04 07:10:10.123+00
  let iso = s.replace(' ', 'T');
  if (/[+-]\d\d$/.test(iso)) iso += ':00';
  else if (!/[zZ]|[+-]\d\d:\d\d$/.test(iso)) iso += 'Z';
  return new Date(iso);
};

const PARSERS = {
  16: toBool,
  20: toInt,
  21: toInt,
  23: toInt,
  26: toInt,
  700: Number,
  701: Number,
  1700: Number,
  114: toJson,
  3802: toJson,
  1082: ident, // date stays 'YYYY-MM-DD'
  1114: toDate,
  1184: toDate,
  1000: (s) => parseArray(s, toBool),
  1005: (s) => parseArray(s, toInt),
  1007: (s) => parseArray(s, toInt),
  1016: (s) => parseArray(s, toInt),
  1009: (s) => parseArray(s, ident),
  1015: (s) => parseArray(s, ident),
  1182: (s) => parseArray(s, ident),
  199: (s) => parseArray(s, toJson),
  3807: (s) => parseArray(s, toJson),
  1231: (s) => parseArray(s, Number),
};

// ---------- protocol helpers ----------

class Writer {
  constructor() {
    this.parts = [];
  }
  int32(n) {
    const b = Buffer.alloc(4);
    b.writeInt32BE(n);
    this.parts.push(b);
    return this;
  }
  int16(n) {
    const b = Buffer.alloc(2);
    b.writeInt16BE(n);
    this.parts.push(b);
    return this;
  }
  cstr(s) {
    this.parts.push(Buffer.from(s, 'utf8'), Buffer.from([0]));
    return this;
  }
  bytes(b) {
    this.parts.push(b);
    return this;
  }
  build(type) {
    const body = Buffer.concat(this.parts);
    const len = Buffer.alloc(4);
    len.writeInt32BE(body.length + 4);
    return type ? Buffer.concat([Buffer.from(type), len, body]) : Buffer.concat([len, body]);
  }
}

function parseFields(buf) {
  const fields = {};
  let i = 0;
  while (i < buf.length && buf[i] !== 0) {
    const code = String.fromCharCode(buf[i]);
    const end = buf.indexOf(0, i + 1);
    fields[code] = buf.toString('utf8', i + 1, end);
    i = end + 1;
  }
  return fields;
}

function xorBuffers(a, b) {
  const out = Buffer.alloc(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] ^ b[i];
  return out;
}

// ---------- single connection ----------

export class Connection extends EventEmitter {
  constructor(opts) {
    super();
    this.opts = opts;
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.queue = [];
    this.current = null;
    this.ready = false;
    this.closed = false;
    this.inTransaction = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const { host, port, sslmode } = this.opts;
      const sock = net.connect({ host, port });
      sock.setNoDelay(true);
      sock.setKeepAlive(true, 30000);
      const fail = (err) => {
        cleanup();
        reject(err);
      };
      const cleanup = () => {
        sock.removeListener('error', fail);
      };
      sock.once('error', fail);
      sock.once('connect', () => {
        if (sslmode && sslmode !== 'disable' && sslmode !== 'allow' && sslmode !== 'prefer') {
          sock.write(new Writer().int32(80877103).build());
          sock.once('data', (d) => {
            if (d[0] !== 0x53) return fail(new Error('Server does not support SSL'));
            const verify = sslmode === 'verify-full' || sslmode === 'verify-ca';
            const secure = tls.connect({
              socket: sock,
              servername: net.isIP(host) ? undefined : host,
              rejectUnauthorized: verify,
            });
            secure.once('error', fail);
            secure.once('secureConnect', () => {
              secure.removeListener('error', fail);
              cleanup();
              this._start(secure, resolve, reject);
            });
          });
        } else {
          cleanup();
          this._start(sock, resolve, reject);
        }
      });
    });
  }

  _start(socket, resolve, reject) {
    this.socket = socket;
    socket.on('data', (d) => this._onData(d));
    socket.on('error', (err) => this._fatal(err));
    socket.on('close', () => this._fatal(new Error('Connection closed')));
    this._startup = { resolve, reject };
    const w = new Writer().int32(196608);
    w.cstr('user').cstr(this.opts.user);
    w.cstr('database').cstr(this.opts.database);
    w.cstr('client_encoding').cstr('UTF8');
    w.cstr('application_name').cstr(this.opts.applicationName || 'jailoo');
    w.cstr('TimeZone').cstr('UTC');
    w.bytes(Buffer.from([0]));
    socket.write(w.build());
  }

  _fatal(err) {
    if (this.closed) return;
    this.closed = true;
    this.ready = false;
    if (this._startup) {
      this._startup.reject(err);
      this._startup = null;
    }
    const pending = this.current ? [this.current, ...this.queue] : this.queue;
    this.current = null;
    this.queue = [];
    for (const q of pending) q.reject(err);
    this.emit('end', err);
  }

  _onData(chunk) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    while (this.buffer.length >= 5) {
      const type = String.fromCharCode(this.buffer[0]);
      const len = this.buffer.readInt32BE(1);
      if (this.buffer.length < len + 1) break;
      const body = this.buffer.subarray(5, len + 1);
      this.buffer = this.buffer.subarray(len + 1);
      try {
        this._onMessage(type, body);
      } catch (err) {
        this._fatal(err);
        this.socket.destroy();
        return;
      }
    }
  }

  _onMessage(type, body) {
    switch (type) {
      case 'R':
        return this._onAuth(body);
      case 'S': // ParameterStatus
      case 'K': // BackendKeyData
      case 'N': // Notice
      case 'A': // Notification
      case '1': // ParseComplete
      case '2': // BindComplete
      case '3': // CloseComplete
      case 'n': // NoData
      case 's': // PortalSuspended
      case 'I': // EmptyQueryResponse
        return;
      case 'T':
        return this._onRowDescription(body);
      case 'D':
        return this._onDataRow(body);
      case 'C': {
        const tag = body.toString('utf8', 0, body.length - 1);
        if (this.current) {
          this.current.command = tag.split(' ')[0];
          const m = /(\d+)$/.exec(tag);
          this.current.rowCount = m ? Number(m[1]) : 0;
        }
        return;
      }
      case 'E': {
        const err = new PgError(parseFields(body));
        if (this._startup) {
          const s = this._startup;
          this._startup = null;
          s.reject(err);
          this.socket.destroy();
          return;
        }
        if (this.current) this.current.error = err;
        return;
      }
      case 'Z': {
        const status = String.fromCharCode(body[0]);
        this.inTransaction = status !== 'I';
        if (this._startup) {
          const s = this._startup;
          this._startup = null;
          this.ready = true;
          s.resolve(this);
          return;
        }
        const q = this.current;
        this.current = null;
        if (q) {
          if (q.error) q.reject(q.error);
          else q.resolve({ rows: q.rows, rowCount: q.rowCount ?? q.rows.length, command: q.command, fields: q.fields });
        }
        this._next();
        return;
      }
      default:
        return;
    }
  }

  _onAuth(body) {
    const code = body.readInt32BE(0);
    const { user, password } = this.opts;
    if (code === 0) return; // AuthenticationOk
    if (code === 3) {
      this.socket.write(new Writer().cstr(password).build('p'));
      return;
    }
    if (code === 5) {
      const salt = body.subarray(4, 8);
      const inner = crypto.createHash('md5').update(password + user).digest('hex');
      const outer = crypto.createHash('md5').update(Buffer.concat([Buffer.from(inner), salt])).digest('hex');
      this.socket.write(new Writer().cstr('md5' + outer).build('p'));
      return;
    }
    if (code === 10) {
      const mechanisms = body.toString('utf8', 4).split('\0');
      if (!mechanisms.includes('SCRAM-SHA-256')) throw new Error('Unsupported SASL mechanism');
      const nonce = crypto.randomBytes(18).toString('base64');
      this._scram = { nonce, clientFirstBare: `n=*,r=${nonce}` };
      const first = Buffer.from('n,,' + this._scram.clientFirstBare);
      const w = new Writer().cstr('SCRAM-SHA-256').int32(first.length).bytes(first);
      this.socket.write(w.build('p'));
      return;
    }
    if (code === 11) {
      const serverFirst = body.toString('utf8', 4);
      const attrs = Object.fromEntries(serverFirst.split(',').map((kv) => [kv[0], kv.slice(2)]));
      if (!attrs.r.startsWith(this._scram.nonce)) throw new Error('SCRAM nonce mismatch');
      const salt = Buffer.from(attrs.s, 'base64');
      const iterations = Number(attrs.i);
      const salted = crypto.pbkdf2Sync(password.normalize('NFKC'), salt, iterations, 32, 'sha256');
      const clientKey = crypto.createHmac('sha256', salted).update('Client Key').digest();
      const storedKey = crypto.createHash('sha256').update(clientKey).digest();
      const clientFinalNoProof = `c=biws,r=${attrs.r}`;
      const authMessage = `${this._scram.clientFirstBare},${serverFirst},${clientFinalNoProof}`;
      const signature = crypto.createHmac('sha256', storedKey).update(authMessage).digest();
      const proof = xorBuffers(clientKey, signature).toString('base64');
      const serverKey = crypto.createHmac('sha256', salted).update('Server Key').digest();
      this._scram.serverSignature = crypto.createHmac('sha256', serverKey).update(authMessage).digest('base64');
      this.socket.write(new Writer().bytes(Buffer.from(`${clientFinalNoProof},p=${proof}`)).build('p'));
      return;
    }
    if (code === 12) {
      const final = body.toString('utf8', 4);
      const v = final.split(',').find((p) => p.startsWith('v='));
      if (!v || v.slice(2) !== this._scram.serverSignature) throw new Error('SCRAM server signature mismatch');
      return;
    }
    throw new Error(`Unsupported authentication method ${code}`);
  }

  _onRowDescription(body) {
    const q = this.current;
    if (!q) return;
    const n = body.readInt16BE(0);
    let i = 2;
    const fields = [];
    for (let k = 0; k < n; k++) {
      const end = body.indexOf(0, i);
      const name = body.toString('utf8', i, end);
      i = end + 1;
      const typeOid = body.readInt32BE(i + 6);
      i += 18;
      fields.push({ name, typeOid, parse: PARSERS[typeOid] || ident });
    }
    q.fields = fields;
  }

  _onDataRow(body) {
    const q = this.current;
    if (!q) return;
    const n = body.readInt16BE(0);
    let i = 2;
    const row = {};
    for (let k = 0; k < n; k++) {
      const len = body.readInt32BE(i);
      i += 4;
      const f = q.fields[k];
      if (len === -1) row[f.name] = null;
      else {
        row[f.name] = f.parse(body.toString('utf8', i, i + len));
        i += len;
      }
    }
    q.rows.push(row);
  }

  _next() {
    if (this.current || !this.queue.length || !this.ready) return;
    this.current = this.queue.shift();
    this.socket.write(this.current.message);
  }

  query(text, params = []) {
    if (this.closed) return Promise.reject(new Error('Connection closed'));
    let message;
    if (params === null) {
      // simple query protocol (multi-statement)
      message = new Writer().cstr(text).build('Q');
    } else {
      const parse = new Writer().cstr('').cstr(text).int16(0).build('P');
      const bind = new Writer().cstr('').cstr('').int16(0).int16(params.length);
      for (const p of params) {
        const v = encodeParam(p);
        if (v === null) bind.int32(-1);
        else {
          const b = Buffer.from(v, 'utf8');
          bind.int32(b.length).bytes(b);
        }
      }
      bind.int16(0);
      const describe = new Writer().bytes(Buffer.from('P')).cstr('').build('D');
      const execute = new Writer().cstr('').int32(0).build('E');
      const sync = new Writer().build('S');
      message = Buffer.concat([parse, bind.build('B'), describe, execute, sync]);
    }
    return new Promise((resolve, reject) => {
      this.queue.push({ message, resolve, reject, rows: [], fields: [], text });
      this._next();
    });
  }

  simpleQuery(text) {
    return this.query(text, null);
  }

  end() {
    if (this.closed) return;
    try {
      this.socket.write(new Writer().build('X'));
    } catch {
      /* ignore */
    }
    this.closed = true;
    this.socket.end();
  }
}

// ---------- pool ----------

export class Pool {
  constructor({ connectionString, max = 10, idleTimeoutMs = 30000, applicationName } = {}) {
    this.opts = { ...parseConnectionString(connectionString), applicationName };
    this.max = max;
    this.idleTimeoutMs = idleTimeoutMs;
    this.idle = [];
    this.all = new Set();
    this.waiters = [];
    this.ending = false;
  }

  async _create() {
    const conn = new Connection(this.opts);
    this.all.add(conn);
    conn.on('end', () => {
      this.all.delete(conn);
      this.idle = this.idle.filter((c) => c.conn !== conn);
    });
    try {
      await conn.connect();
    } catch (err) {
      this.all.delete(conn);
      throw err;
    }
    return conn;
  }

  async connect() {
    if (this.ending) throw new Error('Pool is closing');
    while (this.idle.length) {
      const { conn, timer } = this.idle.pop();
      clearTimeout(timer);
      if (!conn.closed) return conn;
    }
    if (this.all.size < this.max) return this._create();
    return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
  }

  release(conn, destroy = false) {
    if (destroy || conn.closed || conn.inTransaction || this.ending) {
      this.all.delete(conn);
      conn.end();
      if (this.waiters.length && !this.ending) {
        const w = this.waiters.shift();
        this._create().then(w.resolve, w.reject);
      }
      return;
    }
    if (this.waiters.length) {
      this.waiters.shift().resolve(conn);
      return;
    }
    const timer = setTimeout(() => {
      this.idle = this.idle.filter((c) => c.conn !== conn);
      this.all.delete(conn);
      conn.end();
    }, this.idleTimeoutMs);
    timer.unref();
    this.idle.push({ conn, timer });
  }

  async query(text, params = []) {
    const conn = await this.connect();
    try {
      const res = await conn.query(text, params);
      this.release(conn);
      return res;
    } catch (err) {
      this.release(conn, !(err instanceof PgError));
      throw err;
    }
  }

  async tx(fn) {
    const conn = await this.connect();
    const client = {
      query: (t, p = []) => conn.query(t, p),
      simpleQuery: (t) => conn.simpleQuery(t),
    };
    try {
      await conn.query('BEGIN');
      const result = await fn(client);
      await conn.query('COMMIT');
      this.release(conn);
      return result;
    } catch (err) {
      try {
        if (!conn.closed) await conn.query('ROLLBACK');
        this.release(conn);
      } catch {
        this.release(conn, true);
      }
      throw err;
    }
  }

  async end() {
    this.ending = true;
    for (const w of this.waiters) w.reject(new Error('Pool closed'));
    this.waiters = [];
    for (const { timer } of this.idle) clearTimeout(timer);
    this.idle = [];
    for (const c of this.all) c.end();
    this.all.clear();
  }
}
