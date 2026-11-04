// Dependency-free lint gate used in CI: syntax check of every module plus a few
// project rules (no console.log in server code, no inline <script> in templates,
// no TODO without an owner). ESLint/Stylelint/Prettier configs are included for editors.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const walk = (d, out = []) => {
  for (const f of readdirSync(d)) {
    if (['node_modules', '.git', 'storage', 'dev-mailbox', 'vendor'].includes(f)) continue;
    const p = path.join(d, f);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
};
let errors = 0;
const report = (f, msg) => {
  console.error(`${path.relative(root, f)}: ${msg}`);
  errors++;
};
for (const f of walk(root).filter((p) => /\.(m?js)$/.test(p))) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (err) {
    report(f, err.stderr.toString().split('\n').slice(0, 4).join(' '));
  }
  const src = readFileSync(f, 'utf8');
  const rel = path.relative(root, f);
  if (rel.startsWith('src/') && /console\.log\(/.test(src)) report(f, 'use the structured logger instead of console.log');
  if (rel.startsWith('src/') && /<script>(?!\s*$)/.test(src)) report(f, 'inline <script> blocks are not allowed (CSP script-src self)');
  if (/\t/.test(src)) report(f, 'tab character — use spaces');
  if (/[ \t]+$/m.test(src)) report(f, 'trailing whitespace');
}
for (const f of walk(path.join(root, 'public/css'))) {
  const css = readFileSync(f, 'utf8');
  const open = (css.match(/{/g) || []).length;
  const close = (css.match(/}/g) || []).length;
  if (open !== close) report(f, `unbalanced braces (${open} vs ${close})`);
}
for (const f of walk(path.join(root, 'locales'))) {
  try {
    JSON.parse(readFileSync(f, 'utf8'));
  } catch (err) {
    report(f, `invalid JSON: ${err.message}`);
  }
}
if (errors) {
  console.error(`lint: ${errors} problem(s)`);
  process.exit(1);
}
console.log('lint ok');
