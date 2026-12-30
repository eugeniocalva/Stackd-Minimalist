/* The device's own way to say "it's you" (PRD 1.7.0 decision 155): Face ID,
   Touch ID or the passcode on the iPhone, Windows Hello on the PC. The app
   lock (lock.js) asks it; Stack'd never sees a face, a finger or a code,
   only yes or no.

   iPhone: our own plugin, plugins/device-auth, as Capacitor.Plugins.DeviceAuth
   with status() → { ready, kind } and ask({ reason }) → { result }. Windows:
   the app's own commands auth_status → ready and auth_ask → result
   (desktop/src/lib.rs). A browser has neither, and no lock. */

import { isDesktop, desktopOS, invoke } from './desktop.js';

/* the Mac app is prepared only (part G5): Touch ID there comes with it */
const onWindows = () => isDesktop() && desktopOS() === 'windows';

const plugin = () => {
  const cap = globalThis.Capacitor;
  const p = cap?.isNativePlatform?.() ? cap.Plugins?.DeviceAuth : null;
  return typeof p?.ask === 'function' ? p : null;
};

/** Can this kind of app lock at all? */
export const possible = () => !!plugin() || onWindows();

const NAMES = { face: 'Face ID', touch: 'Touch ID', passcode: 'your iPhone’s passcode', hello: 'Windows Hello' };
/** What opens the lock, by name. */
export const nameOf = (kind) => NAMES[kind] || (onWindows() ? NAMES.hello : NAMES.passcode);

/** → { ready, kind }: ready is false when the device has nothing to ask with (no passcode, no Windows Hello). */
export async function status() {
  try {
    if (onWindows()) return { ready: await invoke('auth_status') === true, kind: 'hello' };
    const r = await plugin()?.status();
    return { ready: !!r?.ready, kind: r?.kind || null };
  } catch { return { ready: false, kind: null }; }
}

/** → 'ok' | 'cancelled' | 'unavailable' (nothing to ask with: no passcode or Hello any more). */
export async function ask(reason) {
  try {
    const r = onWindows() ? await invoke('auth_ask', { reason }) : (await plugin()?.ask({ reason }))?.result;
    return ['ok', 'unavailable'].includes(r) ? r : 'cancelled';
  } catch { return 'cancelled'; }
}
