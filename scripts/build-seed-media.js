// Builds the demo photos into ready-to-serve variants (AVIF/WebP/JPEG, 480–2,400 px)
// under seed-media/ with stable keys, plus a manifest the seed script reads.
// Committed to the repo so the demo works on hosts with an ephemeral disk (Render free).
// Run after changing photos: node scripts/build-seed-media.js
import { createRequire } from 'node:module';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  sharp = require(`${process.env.HOME}/.npm-global/lib/node_modules/sharp`);
}

const SRC = 'scripts/seed-data/photos';
const OUT = 'seed-media';
const L = (en, ru, ky) => ({ en, ru, ky });
const CAPTION = L('Tian Shan, Kyrgyzstan', 'Тянь-Шань, Кыргызстан', 'Теңир-Тоо, Кыргызстан');

const PHOTOS = [
  {
    name: 'valley-horses',
    file: 'valley-horses.jpg',
    alt: L('Horses grazing in a green mountain valley below a snow-capped peak', 'Лошади пасутся в зелёной горной долине под заснеженной вершиной', 'Карлуу чокунун этегиндеги жашыл өрөөндө оттоп жүргөн жылкылар'),
  },
  {
    name: 'forest-horses',
    file: 'valley-horses.jpg',
    crop: { left: 0, top: 120, width: 960, height: 760 },
    alt: L('Spruce forest and grazing horses on a high summer pasture', 'Еловый лес и пасущиеся лошади на летнем горном пастбище', 'Бийик жайлоодогу карагай токою жана оттоп жүргөн жылкылар'),
  },
  {
    name: 'river-valley',
    file: 'river-valley.webp',
    alt: L('A river winding through a green valley towards a sunlit peak', 'Река петляет по зелёной долине к освещённой солнцем вершине', 'Күн нуруна чөмүлгөн чокуну көздөй жашыл өрөөндөн ийрелеңдеп аккан дарыя'),
  },
  {
    name: 'jeep-river',
    file: 'jeep-river.webp',
    alt: L('Two travellers on a 4×4 by a river, with a snowy mountain range behind', 'Двое путешественников на внедорожнике у реки, позади снежный хребет', 'Дарыянын жээгиндеги жол тандабас унаадагы эки саякатчы, артында карлуу кырка тоолор'),
  },
  {
    name: 'snowy-range',
    file: 'jeep-river.webp',
    crop: { left: 300, top: 220, width: 1700, height: 1000 },
    alt: L('Snow-covered peaks rising above a wide green valley', 'Заснеженные вершины над широкой зелёной долиной', 'Кең жашыл өрөөндүн үстүндөгү карлуу чокулар'),
  },
];

const WIDTHS = [480, 960, 1440, 2400];
await rm(OUT, { recursive: true, force: true });
await mkdir(path.join(OUT, 'media/seed'), { recursive: true });
const manifest = [];
for (const p of PHOTOS) {
  let base = sharp(path.join(SRC, p.file)).rotate();
  if (p.crop) base = base.extract(p.crop);
  const buf = await base.toBuffer();
  const meta = await sharp(buf).metadata();
  const widths = [...new Set(WIDTHS.filter((w) => w < meta.width).concat(meta.width < 2400 ? [meta.width] : []))].sort((a, b) => a - b);
  const variants = [];
  for (const w of widths) {
    const r = sharp(buf).resize({ width: w, withoutEnlargement: true });
    for (const [ext, pipeline] of [
      ['avif', r.clone().avif({ quality: 50, effort: 4 })],
      ['webp', r.clone().webp({ quality: 74 })],
      ['jpg', r.clone().jpeg({ quality: 80, mozjpeg: true, progressive: true })],
    ]) {
      const data = await pipeline.toBuffer();
      const key = `media/seed/${p.name}-${w}.${ext}`;
      await writeFile(path.join(OUT, key), data);
      variants.push({ w, format: ext, key, bytes: data.length });
    }
  }
  manifest.push({ name: p.name, width: meta.width, height: meta.height, variants, i18n: Object.fromEntries(['en', 'ru', 'ky'].map((l) => [l, { alt: p.alt[l], caption: CAPTION[l] }])) });
  console.log(`${p.name}: ${meta.width}×${meta.height}, ${variants.length} files`);
}
await writeFile(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

// Social sharing card from the river photo with the wordmark.
const W = 1200;
const H = 630;
const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#18222B" stop-opacity=".75"/><stop offset=".7" stop-color="#18222B" stop-opacity="0"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <text x="72" y="300" font-family="Georgia, serif" font-size="104" font-weight="600" letter-spacing="14" fill="#F5F1E8">JAILOO</text>
  <text x="76" y="364" font-family="sans-serif" font-size="30" letter-spacing="4" fill="#F5F1E8">HIGHLAND JOURNEYS · KYRGYZSTAN</text>
  <rect x="76" y="394" width="120" height="4" fill="#C8963E"/>
</svg>`;
const og = await sharp(path.join(SRC, 'jeep-river.webp')).resize(W, H, { fit: 'cover', position: 'centre' }).composite([{ input: Buffer.from(overlay) }]).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
await writeFile('public/img/og-default.jpg', og);
console.log('og-default.jpg', og.length, 'bytes');
