// Monopoly Rush: renders the store icon + splash source PNGs into assets/ from resources/rush/*.svg
// (the original logo art; same drawings as public/icon*.svg in the site repo, with the wordmark outlined to paths,
// so no fonts are needed). @capacitor/assets then makes every size.
import { mkdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';

mkdirSync('assets', { recursive: true });
const jobs = [
  // iOS + legacy Android: full-bleed square, the OS rounds the corners.
  ['icon-square.svg', 'assets/icon-only.png', 1024, false],
  // Android adaptive icon: foreground sits inside the 66% safe zone, background is the indigo gradient.
  ['android-foreground.svg', 'assets/icon-foreground.png', 1024, false],
  ['android-background.svg', 'assets/icon-background.png', 1024, false],
  ['splash.svg', 'assets/splash.png', 2732, true],
  ['splash.svg', 'assets/splash-dark.png', 2732, true],
];
for (const [from, to, size, palette] of jobs) {
  const svg = readFileSync(new URL(`../resources/rush/${from}`, import.meta.url));
  const w = Number(/<svg[^>]*\swidth="(\d+)"/.exec(svg.toString('utf8'))?.[1] || 512); // render at the target size, not upscaled
  await sharp(svg, { density: (72 * size) / w }).resize(size, size).png({ compressionLevel: 9, palette }).toFile(to);
  console.log('wrote', to);
}
