import { mkdirSync } from "node:fs";
import sharp from 'sharp';
// @capacitor/assets writes iOS splash files under new names but the Xcode asset catalog
// references the template's Default@Nx~universal~anyany(-dark).png: copy ours over those.
import { copyFileSync, readdirSync, rmSync } from 'node:fs';
const dir = 'ios/App/App/Assets.xcassets/Splash.imageset';
for (const n of ['1x', '2x', '3x']) {
  copyFileSync('assets/splash.png', `${dir}/Default@${n}~universal~anyany.png`);
  copyFileSync('assets/splash-dark.png', `${dir}/Default@${n}~universal~anyany-dark.png`);
}
for (const f of readdirSync(dir)) if (f.startsWith('splash-')) rmSync(`${dir}/${f}`);
console.log('iOS splash images updated');

// Android 13+ themed icon: add the monochrome layer to the adaptive icon capacitor-assets just wrote.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const res = 'android/app/src/main/res';
const mono = 'assets/icon-monochrome.png';
if (existsSync(res)) {
  mkdirSync(`${res}/drawable-nodpi`, { recursive: true });
  await sharp(readFileSync(new URL('../resources/rush/android-monochrome.svg', import.meta.url)), { density: (72 * 1024) / 512 }).resize(1024, 1024).png().toFile(mono);
  copyFileSync(mono, `${res}/drawable-nodpi/ic_launcher_monochrome.png`);
  for (const n of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
    const f = `${res}/mipmap-anydpi-v26/${n}`;
    if (!existsSync(f)) continue;
    let x = readFileSync(f, 'utf8');
    if (!x.includes('<monochrome')) x = x.replace('</adaptive-icon>', '    <monochrome android:drawable="@drawable/ic_launcher_monochrome"/>\n</adaptive-icon>');
    writeFileSync(f, x);
  }
  console.log('Android monochrome icon layer added');
}
