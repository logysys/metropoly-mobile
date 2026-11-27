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
