/* The desktop app's icons (PRD 1.7.0 part G, decision 146): the iPhone's
   white-on-red tile, from the one drawing in src/brandmark.js.

   Windows: the tile fills the square, with rounder corners (rx 18%), as
   agreed from the mock-ups. Mac: Apple's grid, the tile 824 of 1024 with a
   185 radius, so it sits with the Mac's other icons.

   `node scripts/desktop-icons.mjs` writes desktop/icons/ (ico, icns and the
   PNGs tauri.conf.json lists) through `tauri icon`; the files are committed,
   like the iPhone's icons. */
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, copyFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tileSVG, BRAND_RED } from '../src/brandmark.js';

const S = 1024;
/** The tile `size` wide at (x, y), corners `r`, inside a transparent square. */
function rounded(size, x, y, r) {
  const inner = tileSVG({ size, bg: BRAND_RED, ink: '#fff' }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">`
    + `<defs><clipPath id="c"><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${r}"/></clipPath></defs>`
    + `<g clip-path="url(#c)"><g transform="translate(${x} ${y})">${inner}</g></g></svg>`;
}

const work = mkdtempSync(join(tmpdir(), 'stackd-icons-'));
const CLI = join('node_modules', '@tauri-apps', 'cli', 'tauri.js');   // the pinned devDependency, run by this Node: no shell
const tauri = (src, out) => execFileSync(process.execPath, [CLI, 'icon', src, '-o', out], { stdio: 'pipe' });
try {
  const win = join(work, 'windows.png'), mac = join(work, 'mac.png');
  await sharp(Buffer.from(rounded(S, 0, 0, S * 0.18))).png().toFile(win);
  await sharp(Buffer.from(rounded(824, 100, 100, 185))).png().toFile(mac);
  tauri(win, join(work, 'w'));
  tauri(mac, join(work, 'm'));
  mkdirSync('desktop/icons', { recursive: true });
  for (const f of ['32x32.png', '128x128.png', '128x128@2x.png', 'icon.ico', 'icon.png']) copyFileSync(join(work, 'w', f), join('desktop/icons', f));
  copyFileSync(join(work, 'm', 'icon.icns'), join('desktop/icons', 'icon.icns'));
  console.log('desktop/icons: Windows tile and Mac icon written');
} finally {
  rmSync(work, { recursive: true, force: true });
}
