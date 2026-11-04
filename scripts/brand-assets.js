// Generates static brand images (logo PNG, favicon.ico fallback) from the SVG favicon.
// The social card (og-default.jpg) is built from the photos by build-seed-media.js.
// Run once after changing the brand: node scripts/brand-assets.js
import { createRequire } from 'node:module';
import { writeFile, readFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  sharp = require(`${process.env.HOME}/.npm-global/lib/node_modules/sharp`);
}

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
console.log('brand assets written');
