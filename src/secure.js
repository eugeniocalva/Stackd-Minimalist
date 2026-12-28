/* Protected storage in the shells (PRD-accounts AC-04.6): the session
   token and the lock's PIN verifier. On the iPhone they go to the Keychain
   through our own plugin, plugins/secure-storage (PRD 1.7.0 decision 144),
   reached through the bridge like every other plugin (no import, so the
   module build keeps loading on the web): Capacitor.Plugins.SecureStorage
   with get({ key }) → { value }, set({ key, value }) and remove({ key }).
   Without it, available() is false and the app offers no sign-in rather
   than keep a token in plain storage. The web needs none of this: its
   session is a cookie the page cannot read. In the desktop apps (PRD 1.7.0
   part G) the token and the verifier go to Windows Credential Manager (and
   the Mac's Keychain) through the app's own Rust commands secure_get,
   secure_set and secure_remove (decision 145). */

import { isDesktop, invoke } from './desktop.js';

const plugin = () => globalThis.Capacitor?.Plugins?.SecureStorage;
const native = () => !!globalThis.Capacitor?.isNativePlatform?.();

export const needed = () => native() || isDesktop();
export const available = () => isDesktop() || (native() && ['get', 'set', 'remove'].every((f) => typeof plugin()?.[f] === 'function'));

export async function get(key) {
  if (!available()) return null;
  if (isDesktop()) { try { return (await invoke('secure_get', { key })) ?? null; } catch { return null; } }
  try { return (await plugin().get({ key }))?.value ?? null; } catch { return null; }
}
export async function set(key, value) {
  if (!available()) return false;
  if (isDesktop()) { await invoke('secure_set', { key, value: String(value) }); return true; }
  await plugin().set({ key, value: String(value) });
  return true;
}
export async function remove(key) {
  if (!available()) return;
  if (isDesktop()) { try { await invoke('secure_remove', { key }); } catch { /* already gone */ } return; }
  try { await plugin().remove({ key }); } catch { /* already gone */ }
}
