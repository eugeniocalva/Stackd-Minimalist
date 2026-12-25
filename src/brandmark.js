/* The Stack'd Minimalist mark (PRD 1.7.0 §15, decision 88): Stack'd
   Finance's three layers, with a check rising where Finance has its arrow.
   This is the one drawing. The app icon and its Dark and Tinted versions,
   the web icons, the launch screen (scripts/brand.mjs), the web opening in
   index.html (scripts/check-brand.mjs keeps it equal) and the mark beside
   STACK'D (src/ui/shell.js) are all made from it.

   Units are Finance's own: a 130 × 100 box in which the layers are exactly
   the size of the layers in Finance's logo. The whole mark is moved 2.7 to
   the left and 1.4 up so that its ink, which the check takes a little
   further right than Finance's arrow, is centred. Pure: no DOM, also run under Node. */

export const BRAND_RED = '#ec3013';
export const MARK_BOX = [130, 100];
/** Where the ink is in the box: x, y, width, height (the layers' 10 to 88
    high, as Finance's; the check's tip reaches 125.35 before the shift). */
export const MARK_INK = [7.3, 12, 115.35, 76];
/** The shift that centres the ink in the box: 2.7 left, and 1.4 up, since
    the check now ends lower than the top layer (its ink is 14.8 to 88). */
export const MARK_SHIFT = -2.7;
export const MARK_LIFT = -1.4;
/* Finance's rule for the icon: the drawing is 0.6855 of the tile's width,
   which puts Finance's ink at 58% of it (docs/app-icon-plan.md there). */
export const TILE_SHARE = 0.6855;
/* Finance's rule for the lockup: the mark is 1.45 × the name's letters
   high, and 0.3 × its own height away from them. */
export const LOCKUP_MARK = 1.45;
export const LOCKUP_GAP = 0.3;

/** The shapes. `ink` fills them; `paper` paints the gaps between the
    layers, as Finance's logo does, so it is the colour behind the mark (a
    colour, or a CSS variable such as var(--bg-surface)). */
export function markShapes(ink, paper) {
  const layer = (points, gap) => `<polygon points="${points}" fill="${ink}"${gap ? ` style="stroke:${paper};stroke-width:5;stroke-linejoin:miter"` : ''}/>`;
  /* The check (decisions 115 and 116, after the owner's review of build 25):
     a classic 2 : 1 check, 18 thick, short arm at 45°, long arm at 55°,
     laid over the layers. A band of paper 5 wide all round it, its start
     included, cuts the layers as the gaps between them do. Its start sits so
     that the band's corner falls inside the gap between the middle and the
     lower layer: the two gaps meet in one clean joint and no small piece of
     a layer is left. */
  const check = '70,55.7 88,73.7 118,30.7';
  const band = '66.464,52.164 88,73.7 118,30.7';   // the start pushed back 5 along the short arm
  return `<g transform="translate(${MARK_SHIFT} ${MARK_LIFT})">${layer('10,70 45,52 80,70 45,88')}${layer('10,50 45,32 80,50 45,68', true)}${layer('10,30 45,12 80,30 45,48', true)}`
    + `<polyline points="${band}" fill="none" style="stroke:${paper};stroke-width:28;stroke-linejoin:miter;stroke-miterlimit:6"/>`
    + `<polyline points="${check}" fill="none" style="stroke:${ink};stroke-width:18;stroke-linejoin:miter;stroke-miterlimit:6"/></g>`;
}

/** The mark alone, cropped to its ink, `height` px tall. */
export function markSVG({ height, ink = 'currentColor', paper = 'var(--mark-paper)', className = '' } = {}) {
  const width = Math.round(height * MARK_INK[2] / MARK_INK[3] * 10) / 10;
  return `<svg${className ? ` class="${className}"` : ''} width="${width}" height="${height}" viewBox="${MARK_INK.join(' ')}" aria-hidden="true" focusable="false">${markShapes(ink, paper)}</svg>`;
}

/** A square tile with the mark centred at Finance's scale: the app icon. */
export function tileSVG({ size, bg, ink, paper = bg }) {
  const k = size * TILE_SHARE / MARK_BOX[0];
  const tx = (size - MARK_BOX[0] * k) / 2, ty = (size - MARK_BOX[1] * k) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`
    + `${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ''}`
    + `<g transform="translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${k.toFixed(5)})">${markShapes(ink, paper)}</g></svg>`;
}
