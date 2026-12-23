/* Runs in the TestFlight build (.github/workflows/ios-testflight.yml) right
   after `@capacitor/assets generate --ios`, which makes only the normal
   icon. Adds iPhone's Dark and Tinted icons (PRD 1.7.0 decision 92, as
   Stack'd Finance's): assets/icon-dark.png (the red mark, see-through) and
   assets/icon-tinted.png (white on black, grey), both made by
   scripts/brand.mjs, go into the icon set with a "luminosity" appearance.
   Fails the build when anything it needs is missing. */
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SET = 'ios/App/App/Assets.xcassets/AppIcon.appiconset';
const fail = (msg) => { console.error(`::error::${msg}`); process.exit(1); };

if (!existsSync(join(SET, 'Contents.json'))) fail(`${SET}/Contents.json is missing: did @capacitor/assets run?`);
const contents = JSON.parse(readFileSync(join(SET, 'Contents.json'), 'utf8'));
const base = (contents.images || []).find((i) => i.size === '1024x1024' && !i.appearances && i.filename);
if (!base) fail('the icon set has no 1024 px icon');
if (!existsSync(join(SET, base.filename))) fail(`${base.filename} is not in the icon set`);

const stem = base.filename.replace(/\.png$/i, '');
const variants = [['dark', 'assets/icon-dark.png'], ['tinted', 'assets/icon-tinted.png']];
const images = [{ filename: base.filename, idiom: 'universal', platform: 'ios', size: '1024x1024' }];
for (const [value, src] of variants) {
  if (!existsSync(src)) fail(`${src} is missing: run node scripts/brand.mjs`);
  const filename = `${stem}-${value}.png`;
  copyFileSync(src, join(SET, filename));
  images.push({ appearances: [{ appearance: 'luminosity', value }], filename, idiom: 'universal', platform: 'ios', size: '1024x1024' });
}
writeFileSync(join(SET, 'Contents.json'), JSON.stringify({ images, info: { author: 'xcode', version: 1 } }, null, 2) + '\n');
console.log(`app icon: ${images.map((i) => i.filename).join(', ')}`);
