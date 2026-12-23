/* The opening (PRD 1.7.0 §15, decisions 90, 91 and 94), as Stack'd Finance's.

   iPhone: the launch screen (the white mark and "Stack'd" on black, drawn
   by scripts/brand.mjs) is held by @capacitor/splash-screen
   (launchAutoHide: false) until the app has drawn its first screen; then it
   fades in 0.3 s, and the clock, white while it showed (Info.plist
   UIStatusBarStyleLightContent, set by the TestFlight build), goes back to
   following the phone. The web opening in index.html is never shown there
   (html.native-boot, set by src/pretheme.js).

   Web: the same lockup on the app's own light or dark page (#splash in
   index.html) fades in 0.3 s and is removed.

   src/pretheme.js calls the same steps after 8 s if the app never gets
   here, so a failed start can never leave the logo on screen. */

const FADE_MS = 300;
let done = false;

export function launchDone() {
  if (done) return;
  done = true;
  const cap = globalThis.Capacitor;
  const splash = document.getElementById('splash');
  if (cap?.isNativePlatform?.()) {
    splash?.remove();
    try { cap.Plugins?.SplashScreen?.hide?.({ fadeOutDuration: FADE_MS })?.catch?.(() => {}); } catch { /* the safety timer hides it */ }
    try { cap.Plugins?.StatusBar?.setStyle?.({ style: 'DEFAULT' })?.catch?.(() => {}); } catch { /* the clock stays white: cosmetic */ }
    return;
  }
  if (!splash) return;
  /* after the first screen is painted, so the fade shows the app, not a blank page */
  requestAnimationFrame(() => requestAnimationFrame(() => {
    splash.classList.add('gone');
    setTimeout(() => splash.remove(), FADE_MS + 100);
  }));
}
