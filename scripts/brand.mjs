/* Every picture of the Stack'd Minimalist logo, made from the one drawing in
   src/brandmark.js (PRD 1.7.0 §15, decisions 88 to 94).

   node scripts/brand.mjs           the icons
     assets/icon.png          the iPhone icon: white mark on red, 1024 px, no
                              alpha channel (App Store Connect refuses one)
     assets/icon-dark.png     iPhone Dark: the red mark on a see-through
                              background; the gaps between the layers stay
                              see-through (decision 92)
     assets/icon-tinted.png   iPhone Tinted: a white mark on black, grey, for
                              the phone to recolour (decision 92)
     icons/apple-touch-icon.png, icon-192.png, icon-512.png,
     icon-maskable-512.png    the web app's icons, white on red, full bleed
     icons/favicon.svg        the browser tab's icon

   node scripts/brand.mjs splash    the launch screen
     Serves scripts/brand-splash.html on 127.0.0.1 and prints its address.
     Open it in a browser: it draws the pure black page with the white mark
     and "Stack'd" in the app's own Manrope (fonts/), the size of Finance's,
     and sends the picture back. assets/splash.png and assets/splash-dark.png
     are written (the same picture: black in every mode, decision 90) and the
     script stops. The TestFlight build turns assets/ into the iPhone's
     files with @capacitor/assets. */

import { writeFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, dirname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { tileSVG, BRAND_RED } from '../src/brandmark.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (p) => join(ROOT, p);
export const SPLASH = 2732;

const png = (svg) => sharp(Buffer.from(svg)).png({ compressionLevel: 9 });

/** The mark's coverage, 0 to 255 per pixel: white on black, gaps black. */
async function coverage(size) {
  return sharp(Buffer.from(tileSVG({ size, bg: '#000000', ink: '#ffffff' }))).greyscale().extractChannel(0).raw().toBuffer();
}

async function icons() {
  /* the iPhone icon, flattened onto red so it has no alpha channel */
  await png(tileSVG({ size: 1024, bg: BRAND_RED, ink: '#ffffff' })).flatten({ background: BRAND_RED }).removeAlpha().toFile(out('assets/icon.png'));
  /* Dark: red where the mark is, see-through elsewhere (its coverage is the alpha) */
  const alpha = await coverage(1024);
  await sharp({ create: { width: 1024, height: 1024, channels: 3, background: BRAND_RED } })
    .joinChannel(alpha, { raw: { width: 1024, height: 1024, channels: 1 } })
    .png({ compressionLevel: 9 }).toFile(out('assets/icon-dark.png'));
  /* Tinted: white on black, grey and opaque, as Finance's */
  await png(tileSVG({ size: 1024, bg: '#000000', ink: '#ffffff' })).flatten({ background: '#000000' }).removeAlpha().toFile(out('assets/icon-tinted.png'));
  /* the web app */
  for (const [file, size] of [['icons/apple-touch-icon.png', 180], ['icons/icon-192.png', 192], ['icons/icon-512.png', 512], ['icons/icon-maskable-512.png', 512]]) {
    await png(tileSVG({ size, bg: BRAND_RED, ink: '#ffffff' })).flatten({ background: BRAND_RED }).removeAlpha().toFile(out(file));
  }
  /* the browser tab: a rounded red tile */
  const fav = tileSVG({ size: 64, bg: BRAND_RED, ink: '#ffffff' }).replace(`<rect width="64" height="64" fill="${BRAND_RED}"/>`, `<rect width="64" height="64" rx="14" fill="${BRAND_RED}"/>`);
  writeFileSync(out('icons/favicon.svg'), fav + '\n');
  console.log('brand: assets/icon.png, icon-dark.png, icon-tinted.png and the web icons written');
}

/* ── The launch screen, drawn in a browser for the font ──────────────── */

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2' };

function splash() {
  const server = createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/save') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', async () => {
        const buf = Buffer.concat(chunks);
        const meta = await sharp(buf).metadata().catch(() => null);
        if (!meta || meta.width !== SPLASH || meta.height !== SPLASH) { res.writeHead(400); res.end('not a 2732 px square'); return; }
        for (const f of ['assets/splash.png', 'assets/splash-dark.png']) await sharp(buf).removeAlpha().png({ compressionLevel: 9 }).toFile(out(f));
        res.writeHead(200); res.end('saved');
        console.log('brand: assets/splash.png and assets/splash-dark.png written');
        server.close();
      });
      return;
    }
    /* only the page, the drawing and the font, nothing else in the repository */
    const allowed = { '/': 'scripts/brand-splash.html', '/src/brandmark.js': 'src/brandmark.js', '/fonts/manrope-latin.woff2': 'fonts/manrope-latin.woff2' };
    const file = allowed[req.url.split('?')[0]];
    if (!file) { res.writeHead(404); res.end(); return; }
    const p = normalize(out(file));
    if (!p.startsWith(normalize(ROOT) + sep)) { res.writeHead(403); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[p.slice(p.lastIndexOf('.'))] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(readFileSync(p));
  });
  server.listen(8140, '127.0.0.1', () => console.log('brand: open http://127.0.0.1:8140/ in a browser to draw the launch screen'));
}

if (process.argv[2] === 'splash') splash();
else await icons();
