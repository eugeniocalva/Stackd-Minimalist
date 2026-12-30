/* The device's own way to say "it's you" (PRD 1.7.0 decision 155): Face ID,
   Touch ID or the passcode on the iPhone, Windows Hello on the PC, Touch ID
   or its password on the Mac (decision 182). The app
   lock (lock.js) asks it; Stack'd never sees a face, a finger or a code,
   only yes or no.

   iPhone: our own plugin, plugins/device-auth, as Capacitor.Plugins.DeviceAuth
   with status() → { ready, kind } and ask({ reason }) → { result }. Windows
   and the Mac: the app's own commands auth_status → kind, or null when there is
   nothing to ask with, and auth_ask → result (desktop/src/lib.rs). A browser has neither, and no lock. */

import { isDesktop, onMac, invoke } from './desktop.js';

const plugin = () => {
  const cap = globalThis.Capacitor;
  const p = cap?.isNativePlatform?.() ? cap.Plugins?.DeviceAuth : null;
  return typeof p?.ask === 'function' ? p : null;
};

/** Can this kind of app lock at all? */
export const possible = () => !!plugin() || isDesktop();

const NAMES = { face: 'Face ID', touch: 'Touch ID', passcode: 'your iPhone’s passcode', hello: 'Windows Hello', password: 'your Mac’s password' };
/** What opens the lock, by name. */
export const nameOf = (kind) => NAMES[kind] || NAMES[onMac() ? 'password' : isDesktop() ? 'hello' : 'passcode'];

/** → { ready, kind }: ready is false when the device has nothing to ask with (no passcode, no Windows Hello, no password). */
export async function status() {
  try {
    if (isDesktop()) { const kind = await invoke('auth_status'); return { ready: !!NAMES[kind], kind: NAMES[kind] ? kind : null }; }
    const r = await plugin()?.status();
    return { ready: !!r?.ready, kind: r?.kind || null };
  } catch { return { ready: false, kind: null }; }
}

/** → 'ok' | 'cancelled' | 'unavailable' (nothing to ask with: no passcode or Hello any more). */
export async function ask(reason) {
  try {
    if (onMac()) reason = reason[0].toLowerCase() + reason.slice(1);   // macOS writes “Stack'd Minimalist” is trying to … before it
    const r = isDesktop() ? await invoke('auth_ask', { reason }) : (await plugin()?.ask({ reason }))?.result;
    return ['ok', 'unavailable'].includes(r) ? r : 'cancelled';
  } catch { return 'cancelled'; }
}
