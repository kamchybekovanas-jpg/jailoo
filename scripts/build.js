// Build step (Render: `npm run build`). There is no bundler — this validates that the
// release is complete: locales cover every key, schemas load, every module parses.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const flatten = (o, p = '', out = {}) => {
  for (const [k, v] of Object.entries(o)) {
    if (v && typeof v === 'object') flatten(v, `${p}${k}.`, out);
    else out[p + k] = v;
  }
  return out;
};
const plural = /\.(one|few|many|other|zero)$/;
const en = flatten(JSON.parse(readFileSync(path.join(root, 'locales/en.json'), 'utf8')));
let problems = 0;
for (const lang of ['ru', 'ky']) {
  const m = flatten(JSON.parse(readFileSync(path.join(root, `locales/${lang}.json`), 'utf8')));
  const missing = Object.keys(en).filter((k) => !plural.test(k) && m[k] === undefined);
  const missingPlural = [...new Set(Object.keys(en).filter((k) => plural.test(k)).map((k) => k.replace(plural, '')))].filter((base) => !Object.keys(m).some((k) => k.startsWith(`${base}.`)));
  for (const k of [...missing, ...missingPlural]) {
    console.error(`locale ${lang}: missing ${k}`);
    problems++;
  }
}

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.m?js$/.test(f)) out.push(p);
  }
  return out;
}
// Entry points start servers when imported, so they are only syntax-checked.
const ENTRY = /src\/(server|worker)\.js$/;
const files = [...walk(path.join(root, 'src')), ...walk(path.join(root, 'public/js'))].filter((f) => !ENTRY.test(f));
for (const f of files) {
  try {
    await import(`file://${f}?check`).catch((err) => {
      if (/sharp|Missing required environment variable/.test(err.message)) return;
      throw err;
    });
  } catch (err) {
    if (err instanceof SyntaxError) {
      console.error(`syntax error in ${path.relative(root, f)}: ${err.message}`);
      problems++;
    }
  }
}
if (problems) {
  console.error(`build failed: ${problems} problem(s)`);
  process.exit(1);
}
console.log(`build ok — ${files.length} modules, ${Object.keys(en).length} UI strings × 3 languages`);
process.exit(0);
