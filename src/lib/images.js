// Image pipeline (§6, ADM-07): re-encode every upload, strip EXIF/GPS, produce
// AVIF + WebP + JPEG variants for srcset 480–2,400 px. Uses `sharp` (optional
// dependency, installed on Render by `npm install`).
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';

const require = createRequire(import.meta.url);
let sharp = null;
try {
  sharp = require('sharp');
} catch {
  try {
    // Fallback for development machines with a global sharp install.
    sharp = require(`${process.env.HOME}/.npm-global/lib/node_modules/sharp`);
  } catch {
    sharp = null;
  }
}

export const imagesAvailable = () => Boolean(sharp);
export const WIDTHS = [480, 960, 1440, 2400];
export const ACCEPTED = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

function sniff(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/**
 * @returns {Promise<{key, mime, width, height, bytes, variants:[{w, format, key, bytes, contentType}], files:[{key, data, contentType}]}>}
 */
export async function processUpload(buf) {
  const mime = sniff(buf); // content sniffing — never trust the declared type
  if (!mime) throw Object.assign(new Error('Unsupported image type. Upload JPEG, PNG or WebP.'), { status: 415 });
  if (!sharp) throw Object.assign(new Error('Image processing is not available on this server (sharp missing).'), { status: 503 });
  const base = `media/${new Date().toISOString().slice(0, 7)}/${randomBytes(12).toString('hex')}`;
  const img = sharp(buf, { failOn: 'error' }).rotate(); // apply EXIF orientation, then metadata is dropped
  const meta = await img.metadata();
  const width = meta.autoOrient?.width || meta.width;
  const height = meta.autoOrient?.height || meta.height;
  const files = [];
  const variants = [];
  const widths = WIDTHS.filter((w) => w < width).concat(width < 2400 ? [width] : []);
  for (const w of [...new Set(widths)].sort((a, b) => a - b)) {
    const resized = sharp(buf).rotate().resize({ width: w, withoutEnlargement: true });
    const outputs = [
      ['avif', 'image/avif', resized.clone().avif({ quality: 50, effort: 4 })],
      ['webp', 'image/webp', resized.clone().webp({ quality: 72 })],
      ['jpg', 'image/jpeg', resized.clone().jpeg({ quality: 78, mozjpeg: true, progressive: true })],
    ];
    for (const [ext, contentType, pipeline] of outputs) {
      const data = await pipeline.toBuffer(); // sharp strips EXIF unless withMetadata() is called
      const key = `${base}-${w}.${ext}`;
      files.push({ key, data, contentType });
      variants.push({ w, format: ext, key, bytes: data.length });
    }
  }
  return { key: base, mime, width, height, bytes: buf.length, variants, files };
}
