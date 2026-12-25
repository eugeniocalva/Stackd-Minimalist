/* The logo and the opening (PRD 1.7.0 §15, decisions 88 to 94). Every
   picture is still the one drawing in src/brandmark.js (made again here and
   compared), the iPhone icon has no alpha channel, Dark is see-through and
   Tinted grey, the launch page is black with the lockup centred at
   Finance's size, and the opening is wired into the app, the web page and
   the TestFlight build. */
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { tileSVG, markSVG, BRAND_RED } from '../src/brandmark.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const path = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url));
const raw = async (f) => sharp(f).raw().toBuffer({ resolveWithObject: true });
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/* the ink's box: pixels that differ from the corner's colour */
function inkBox({ data, info }) {
  const ch = info.channels, at = (x, y) => (y * info.width + x) * ch;
  const bg = [...data.slice(0, ch)];
  let x0 = info.width, x1 = -1, y0 = info.height, y1 = -1;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const i = at(x, y);
    if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 96) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return { x0, x1, y0, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

/* ── the iPhone icon ── */
{
  const meta = await sharp(path('assets/icon.png')).metadata();
  assert.equal(meta.width, 1024); assert.equal(meta.height, 1024);
  assert.equal(meta.hasAlpha, false, 'App Store Connect refuses an icon with an alpha channel');
  const img = await raw(path('assets/icon.png'));
  assert.deepEqual([...img.data.slice(0, 3)], rgb(BRAND_RED), 'the tile is Minimalist red');
  const box = inkBox(img);
  assert.ok(Math.abs(box.w / 1024 - 0.612) < 0.01, `the ink is 61% of the tile's width, at Finance's scale (got ${(box.w / 1024 * 100).toFixed(1)}%)`);
  assert.ok(Math.abs(box.cx - 511.5) < 3 && Math.abs(box.cy - 511.5) < 3, `the mark is centred (${box.cx}, ${box.cy})`);
  /* the file is still the drawing: made again, pixel for pixel */
  const again = await sharp(Buffer.from(tileSVG({ size: 1024, bg: BRAND_RED, ink: '#ffffff' }))).flatten({ background: BRAND_RED }).removeAlpha().raw().toBuffer();
  let diff = 0; for (let i = 0; i < again.length; i++) diff = Math.max(diff, Math.abs(again[i] - img.data[i]));
  assert.ok(diff <= 2, 'assets/icon.png is out of date: run node scripts/brand.mjs');
}
/* Dark: see-through, the mark red; Tinted: opaque and grey */
{
  const d = await raw(path('assets/icon-dark.png'));
  assert.equal(d.info.channels, 4);
  assert.equal(d.data[3], 0, 'Dark is see-through around the mark');
  const centreTop = ((404 * 1024) + 388) * 4;            // the top layer's centre: (42, 30) in the drawing
  assert.deepEqual([...d.data.slice(centreTop, centreTop + 4)], [...rgb(BRAND_RED), 255], 'Dark: the mark is red and solid');
  const gap = ((500 * 1024) + 388) * 4;                  // the gap under the top layer's bottom point: (42, 46.3)
  assert.ok(d.data[gap + 3] < 40, 'Dark: the gap between the layers is see-through');
  const t = await raw(path('assets/icon-tinted.png'));
  assert.equal(t.info.channels, 3, 'Tinted is opaque, as Finance\u2019s');
  for (let i = 0; i < t.data.length; i += 3 * 997) assert.ok(t.data[i] === t.data[i + 1] && t.data[i + 1] === t.data[i + 2], 'Tinted is grey');
  assert.deepEqual([...t.data.slice(0, 3)], [0, 0, 0]);
}
/* the web app's icons */
for (const [f, size] of [['icons/apple-touch-icon.png', 180], ['icons/icon-192.png', 192], ['icons/icon-512.png', 512], ['icons/icon-maskable-512.png', 512]]) {
  const m = await sharp(path(f)).metadata();
  assert.equal(m.width, size, f); assert.equal(m.height, size, f);
  const img = await raw(path(f));
  assert.deepEqual([...img.data.slice(0, 3)], rgb(BRAND_RED), `${f} is red to the edge`);
  const box = inkBox(img);
  /* a maskable icon may be cut to a circle 80% of its width: the mark stays inside */
  const r = Math.hypot(Math.max(box.x1 - size / 2, size / 2 - box.x0), Math.max(box.y1 - size / 2, size / 2 - box.y0));
  assert.ok(r < size * 0.4, `${f}: the mark is inside the maskable safe circle`);
}
assert.ok(read('icons/favicon.svg').includes(`rx="14" fill="${BRAND_RED}"`) && read('icons/favicon.svg').includes('<polyline points="70,55.7 88,73.7 118,30.7"'), 'the tab icon is the mark on red');

/* ── the launch screen ── */
{
  const a = await raw(path('assets/splash.png')), b = await raw(path('assets/splash-dark.png'));
  assert.equal(a.info.width, 2732); assert.equal(a.info.height, 2732);
  assert.ok(a.data.equals(b.data), 'the launch page is the same in Light and Dark mode (decision 90)');
  assert.deepEqual([...a.data.slice(0, 3)], [0, 0, 0], 'pure black');
  const box = inkBox(a);
  assert.ok(Math.abs(box.w - 568) <= 12, `the lockup is about 568 px wide, Finance's letter size (got ${box.w})`);
  assert.ok(Math.abs(box.cx - 1365.5) < 4 && Math.abs(box.cy - 1365.5) < 6, `the lockup is centred (${box.cx}, ${box.cy})`);
}

/* ── the opening, wired ── */
const html = read('index.html');
assert.ok(html.includes(markSVG({ height: 30.5, ink: 'currentColor', paper: 'var(--bg-base)', className: 'splash-mark' })), 'the web opening\u2019s mark is src/brandmark.js\u2019s drawing');
assert.match(html, /<div id="splash" aria-hidden="true"><div class="splash-lockup"><svg[^]*?<span class="splash-name">Stack'd<\/span><\/div><\/div>/);
assert.ok(html.includes('<link rel="icon" href="icons/favicon.svg" type="image/svg+xml">'));
assert.ok(html.includes('<link rel="preload" href="fonts/manrope-latin.woff2" as="font" type="font/woff2" crossorigin>'), 'the name shows in Manrope from the start');
assert.ok(!/<script>(?!\s*<\/script>)/.test(html) && !/<script(?![^>]*\bsrc=)[^>]*>/.test(html), 'no inline script: the web host sends script-src \u2019self\u2019');
const css = read('styles/base.css');
assert.match(css, /#splash \{[^}]*transition: opacity 300ms ease;/);
assert.match(css, /html\.native-boot #splash \{ display: none; \}/, 'the web opening never paints in the iPhone app');
const pre = read('src/pretheme.js');
assert.ok(pre.includes("classList.add('native-boot')") && pre.includes('}, 8000);'), 'pretheme.js marks the iPhone app and has the 8 s safety hide');
const app = read('app.js');
assert.ok(app.includes("import { launchDone } from './src/launch.js';") && /\nrender\(\);\nlaunchDone\(\);/.test(app), 'the launch screen goes once the first screen is drawn');
const launch = read('src/launch.js');
assert.ok(launch.includes("hide?.({ fadeOutDuration: FADE_MS })") && launch.includes("setStyle?.({ style: 'DEFAULT' })") && launch.includes('const FADE_MS = 300;'));
const cap = JSON.parse(read('capacitor.config.json'));
assert.deepEqual(cap.plugins.SplashScreen, { launchAutoHide: false, launchShowDuration: 30000, backgroundColor: '#000000', showSpinner: false }, 'the splash plugin holds the launch screen on black');
const pkg = JSON.parse(read('package.json'));
assert.ok(pkg.dependencies['@capacitor/splash-screen'] && pkg.dependencies['@capacitor/status-bar']);
const wf = read('.github/workflows/ios-testflight.yml');
assert.ok(wf.includes("--splashBackgroundColor '#000000'") && wf.includes("--splashBackgroundColorDark '#000000'") && wf.includes("--iconBackgroundColor '#ec3013'"));
assert.ok(wf.includes('node scripts/ios/app-icon.mjs'), 'the build adds the Dark and Tinted icons');
assert.ok(wf.includes('Add :UIStatusBarStyle string UIStatusBarStyleLightContent') && wf.includes('CapacitorSplashScreen') && wf.includes('CapacitorStatusBar'));
assert.ok(existsSync(path('scripts/ios/app-icon.mjs')));
/* the name under the icon: Minimalist on the iPhone and on a home screen (decision 96) */
assert.equal(cap.appName, 'Minimalist', 'capacitor.config.json names the app Minimalist');
assert.equal(JSON.parse(read('manifest.webmanifest')).short_name, 'Minimalist', 'the web app’s home-screen name');
assert.ok(html.includes('<meta name="apple-mobile-web-app-title" content="Minimalist">'), 'the name Safari gives a home-screen icon');
assert.ok(wf.includes('Set :CFBundleDisplayName Minimalist') && wf.includes('[ "$shown" = "Minimalist" ]'), 'the TestFlight build sets and checks the name');
const shell = read('src/ui/shell.js');
assert.equal(shell.split("markSVG({ height: 12, className: 'brand-mark' })").length - 1, 2, 'the mark beside STACK\u2019D, in onboarding and the sidebar (decision 93)');
assert.ok(!shell.includes('<div class="brand-mark"></div>'), 'no red square left');

console.log('check-brand: icons, Dark, Tinted, web icons, launch screen and the opening\u2019s wiring pass');
