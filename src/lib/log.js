// Structured JSON logger (pino-compatible field names: level, time, msg).
import { config } from '../config.js';

const LEVELS = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60, silent: Infinity };
const threshold = LEVELS[config.logLevel] ?? 30;
const REDACT = /^(password|token|secret|authorization|cookie|totp|code|email|phone|name)$/i;

function serialize(v, depth = 0) {
  if (v instanceof Error) return { type: v.name, message: v.message, code: v.code, stack: v.stack };
  if (!v || typeof v !== 'object' || depth > 4) return v;
  if (Array.isArray(v)) return v.map((x) => serialize(x, depth + 1));
  const out = {};
  for (const [k, val] of Object.entries(v)) out[k] = REDACT.test(k) ? '[redacted]' : serialize(val, depth + 1);
  return out;
}

function make(bindings = {}) {
  const write = (level) => (obj, msg) => {
    if (LEVELS[level] < threshold) return;
    if (typeof obj === 'string') [obj, msg] = [{}, obj];
    const line = { level: LEVELS[level], time: Date.now(), ...bindings, ...serialize(obj), msg };
    (LEVELS[level] >= 50 ? process.stderr : process.stdout).write(JSON.stringify(line) + '\n');
  };
  return {
    trace: write('trace'),
    debug: write('debug'),
    info: write('info'),
    warn: write('warn'),
    error: write('error'),
    fatal: write('fatal'),
    child: (b) => make({ ...bindings, ...b }),
  };
}

export const log = make({ service: process.env.SERVICE_NAME || 'jailoo' });
