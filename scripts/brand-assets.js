// Generates static brand images (OG card, logo PNG, favicon.ico fallback) from SVG.
// Run once after changing the brand: node scripts/brand-assets.js
import { createRequire } from 'node:module';
import { writeFile, readFile } from 'node:fs/promises';
import { landscapeSvg } from './lib/placeholder-art.js';

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  sharp = require(`${process.env.HOME}/.npm-global/lib/node_modules/sharp`);
}

const W = 1200;
const H = 630;
const bg = landscapeSvg('jailoo-og', { width: W, height: H, label: '' });
const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="#18222B" opacity=".45"/>
  <text x="80" y="300" font-family="Georgia, serif" font-size="110" font-weight="600" letter-spacing="16" fill="#F5F1E8">JAILOO</text>
  <text x="84" y="370" font-family="sans-serif" font-size="34" letter-spacing="4" fill="#F5F1E8">HIGHLAND JOURNEYS · KYRGYZSTAN</text>
  <rect x="84" y="400" width="120" height="4" fill="#C8963E"/>
</svg>`;
const og = await sharp(Buffer.from(bg)).composite([{ input: Buffer.from(overlay) }]).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
await writeFile('public/img/og-default.jpg', og);
const icon = await readFile('public/img/favicon.svg');
await writeFile('public/img/logo.png', await sharp(icon, { density: 600 }).resize(512, 512).png().toBuffer());
// favicon.ico: a 32×32 PNG wrapped in an ICO container
const png32 = await sharp(icon, { density: 300 }).resize(32, 32).png().toBuffer();
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header.writeUInt8(32, 6);
header.writeUInt8(32, 7);
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(png32.length, 14);
header.writeUInt32LE(22, 18);
await writeFile('public/img/favicon.ico', Buffer.concat([header, png32]));
console.log('brand assets written', og.length, 'bytes OG');
