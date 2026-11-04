// Performance budget check (NFR-03): JS ≤ 60 KB and CSS ≤ 40 KB gzipped per page.
// Page-weight and Lighthouse budgets run in CI with Lighthouse CI (lighthouserc.json).
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const gz = (rel) => gzipSync(readFileSync(path.join(root, 'public', rel))).length;
const PAGES = {
  'home / tours / tour / faq / legal': { js: ['js/site.js'], css: ['css/site.css'] },
  'plan your trip / partners': { js: ['js/site.js', 'js/enquiry.js', 'js/shared/validate.js'], css: ['css/site.css'] },
};
let fail = false;
for (const [name, { js, css }] of Object.entries(PAGES)) {
  const j = js.reduce((a, f) => a + gz(f), 0);
  const c = css.reduce((a, f) => a + gz(f), 0);
  const ok = j <= 60 * 1024 && c <= 40 * 1024;
  if (!ok) fail = true;
  console.log(`${ok ? '✔' : '✖'} ${name}: JS ${(j / 1024).toFixed(1)} KB, CSS ${(c / 1024).toFixed(1)} KB (gzipped)`);
}
const fonts = ['fonts/golos-text-var.woff', 'fonts/literata-var.woff'].map((f) => readFileSync(path.join(root, 'public', f)).length);
console.log(`  fonts: ${(fonts.reduce((a, b) => a + b, 0) / 1024).toFixed(0)} KB (loaded with font-display: swap)`);
process.exit(fail ? 1 : 0);
