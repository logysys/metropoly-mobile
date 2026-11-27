// Renders the store icon + splash source PNGs into assets/ from resources/logo-mark.svg
// (the same drawing as wriest.com's favicon). @capacitor/assets then makes every size.
import { mkdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';

const BG = '#0f1726';
const GOLD = '#d4a84b';
const mark = readFileSync(new URL('../resources/logo-mark.svg', import.meta.url), 'utf8');
mkdirSync('assets', { recursive: true });

// The mark's drawing spans roughly x 16..52, y 20..56 of a 64 grid; centre it.
const centred = (scale, size) => {
  const s = (size * scale) / 64;
  const off = (size - 64 * s) / 2;
  return `<g transform="translate(${off - 2 * s} ${off - 6 * s}) scale(${s})">${mark}</g>`;
};
const svg = (size, body, bg = BG) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ''}${body}</svg>`);

const frame = (size) => {
  const inset = size * 0.06;
  return `<rect x="${inset}" y="${inset}" width="${size - 2 * inset}" height="${size - 2 * inset}" rx="${size * 0.17}" fill="none" stroke="${GOLD}" stroke-width="${size * 0.03}"/>`;
};

const jobs = [
  // iOS + legacy Android: full-bleed square, the OS rounds the corners.
  ['assets/icon-only.png', svg(1024, frame(1024) + centred(1.05, 1024))],
  // Android adaptive icon: foreground must sit inside the 66% safe zone.
  ['assets/icon-foreground.png', svg(1024, centred(0.62, 1024), null)],
  ['assets/icon-background.png', svg(1024, '')],
  ['assets/splash.png', svg(2732, centred(0.32, 2732))],
  ['assets/splash-dark.png', svg(2732, centred(0.32, 2732))],
];
for (const [out, buf] of jobs) {
  await sharp(buf).png({ compressionLevel: 9, palette: out.includes('splash') }).toFile(out);
  console.log('wrote', out);
}
