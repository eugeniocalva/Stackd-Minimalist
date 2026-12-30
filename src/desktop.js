/* The desktop apps (PRD 1.7.0 parts G and I): the same files as the website
   and the iPhone app, inside a Tauri window on Windows and on the Mac.
   Tauri puts its bridge on window.__TAURI__ before any page script runs
   (app.withGlobalTauri in desktop/tauri.conf.json), so nothing is imported
   and the website and the iPhone app never see it. The Rust side
   (desktop/src/lib.rs) offers only the three secure_*, the two auth_*,
   mic_ask_again and, on the Mac, save_file. */

const bridge = () => globalThis.__TAURI__;

/** Inside the Windows or Mac app. */
export const isDesktop = () => typeof bridge()?.core?.invoke === 'function';

/** 'windows' | 'macos': what the server is told in X-Stackd-Client. */
export const desktopOS = (ua = globalThis.navigator?.userAgent || '') => (/Mac OS X|Macintosh/.test(ua) ? 'macos' : 'windows');

/** Inside the Mac app. */
export const onMac = () => isDesktop() && desktopOS() === 'macos';
/** What the app's sentences call this computer. */
export const machine = () => (onMac() ? 'Mac' : 'PC');
/** The shortcut for "Say or type", as this keyboard writes it (a browser on a Mac too). */
export const SAY_KEYS = /Mac/.test(globalThis.navigator?.platform || '') ? '⌘ K' : 'Ctrl K';

/** A command of desktop/src/lib.rs. */
export const invoke = (cmd, args, options) => bridge().core.invoke(cmd, args, options);

const ofWindow = (what) => invoke(`plugin:window|${what}`, { label: 'main' }).catch(() => null);
/** Is the window put away: minimised or, on the Mac, closed to the Dock or
    hidden with Cmd+H? WebView2 goes on calling a minimised page visible; the
    Mac calls a page hidden that is only covered by another window. */
export const putAway = async () => await ofWindow('is_minimized') === true || (onMac() && await ofWindow('is_visible') === false);

/** Links that leave the app (the privacy page, the terms, the store) open in
    the default browser, as on the iPhone; the window only ever shows the
    app's own files (decision 148). The opener plugin is limited to https
    and mailto in desktop/capabilities/default.json. */
export function initDesktop() {
  if (!isDesktop()) return;
  const outside = (href) => {
    try {
      const u = new URL(href, location.href);
      return (u.protocol === 'https:' && u.origin !== location.origin) || u.protocol === 'mailto:' ? u.href : null;
    } catch { return null; }
  };
  const open = (url) => invoke('plugin:opener|open_url', { url }).catch(() => {});
  document.addEventListener('click', (e) => {
    const a = e.target?.closest?.('a[href]');
    const url = a && outside(a.getAttribute('href'));
    if (!url) return;
    e.preventDefault();
    open(url);
  }, true);
  const own = window.open.bind(window);
  window.open = (href, ...rest) => {
    const url = outside(String(href ?? ''));
    if (url) { open(url); return null; }
    return own(href, ...rest);
  };
}
