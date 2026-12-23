/* Classic script, loaded in <head> before the stylesheets: applies the saved
   theme (Settings → Appearance) before the first paint; src/theme.js keeps
   it in step afterwards. A file rather than an inline script so the web
   host can send `script-src 'self'` (architecture §30).

   The opening (PRD 1.7.0 §15): inside the iPhone app the phone's own launch
   screen is held until the app is drawn, so the web opening (#splash in
   index.html) must never paint there: html.native-boot hides it. And if the
   app never gets to src/launch.js, the launch screen, the white clock and
   the web opening are taken away after 8 s, so a failed start never stays
   on the logo. */
(function () {
  var t;
  try { t = (JSON.parse(localStorage.getItem('stackd-v2')) || {}).theme; } catch (e) {}
  if (t !== 'light' && t !== 'dark') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;

  var cap = window.Capacitor;
  var native = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  if (native) document.documentElement.classList.add('native-boot');
  setTimeout(function () {
    try {
      var p = (window.Capacitor && window.Capacitor.Plugins) || {};
      if (p.SplashScreen && p.SplashScreen.hide) { var h = p.SplashScreen.hide(); if (h && h.catch) h.catch(function () {}); }
      if (p.StatusBar && p.StatusBar.setStyle) { var s = p.StatusBar.setStyle({ style: 'DEFAULT' }); if (s && s.catch) s.catch(function () {}); }
    } catch (e) { /* nothing to hide */ }
    var el = document.getElementById('splash');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }, 8000);
})();
