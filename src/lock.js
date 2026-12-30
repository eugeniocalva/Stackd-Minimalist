/* App lock (PRD 1.7.0 decision 155): a switch on each device, off until it is
   turned on, with or without an account. Face ID or the iPhone's passcode
   opens it, Windows Hello on the PC, Touch ID or the password on the Mac
   (deviceauth.js); a browser has none. It
   guards the screen; it does not encrypt anything. Until decision 154 it was
   a PIN shared by the account's devices (PRD-accounts US-07). */

import * as deviceauth from './deviceauth.js';
import { isDesktop, onMac, putAway } from './desktop.js';
import { appName } from './legal.js';

export const AFTER = [['off', 'Off'], ['immediately', 'Immediately'], ['5m', 'After 5 minutes'], ['1h', 'After 1 hour']];
const AFTER_MS = { immediately: 0, '5m': 5 * 60_000, '1h': 3600_000 };
export const LOCK_KEY = 'stackd-lock';       // { after, lastActiveAt }, this device only: never synced, never in a backup

/** Should the app ask now? booting: the app was just opened. */
export function shouldLock({ after = 'off', lastActiveAt = 0, now = Date.now(), booting = false }) {
  if (!(after in AFTER_MS)) return false;
  const away = now - lastActiveAt;
  return (booting && after === 'immediately') || away < 0 || away >= AFTER_MS[after];   // < 0: the clock was turned back
}

const read = () => { try { const v = JSON.parse(localStorage.getItem(LOCK_KEY)); return v && v.after in AFTER_MS ? v : null; } catch { return null; } };
const write = (v) => { if (v) localStorage.setItem(LOCK_KEY, JSON.stringify(v)); else localStorage.removeItem(LOCK_KEY); };

/** 'off' | 'immediately' | '5m' | '1h'. */
export const setting = () => (deviceauth.possible() ? read()?.after || 'off' : 'off');

let isLocked = false, asking = false, askNow = false;
const listeners = new Set();
export const locked = () => isLocked;
export function onLockChange(fn) { listeners.add(fn); }
const emit = () => listeners.forEach((fn) => fn(isLocked));

export function lock() {
  if (isLocked || asking || setting() === 'off') return;
  isLocked = askNow = true; emit();
}
/** True once per lock: the system's prompt comes up by itself, and after a
    Cancel only the button brings it back, however often the page is redrawn. */
export function askByItself() { const yes = askNow && globalThis.document?.visibilityState !== 'hidden'; if (yes) askNow = false; return yes; }
function open() {
  isLocked = false;
  const v = read(); if (v) write({ ...v, lastActiveAt: Date.now() });
  emit();
}

const once = async (reason) => {
  if (asking) return 'cancelled';
  asking = true;
  let r = 'cancelled';
  try { r = await deviceauth.ask(reason); return r; } finally { asking = false; answered(r); }
};
/* set by init: what the prompt's answer says about having left the app meanwhile */
let answered = () => {};

/** Asks Face ID or Windows Hello. → 'ok' | 'cancelled' | 'gone': the device
    has nothing to ask with any more (its passcode or Hello was removed, which
    itself needs the passcode or the Windows password): the lock is taken off,
    so the person is not shut out of their own boards. */
export async function unlock() {
  if (!isLocked) return 'ok';
  const r = await once(`Unlock ${appName()}`);
  if (r === 'ok') { open(); return 'ok'; }
  if (r === 'unavailable') { write(null); open(); return 'gone'; }
  return 'cancelled';
}

/** Turns the lock on, off, or to another delay, once the device has said it
    is you: so a lock that cannot be opened is never turned on, and nobody
    else turns it off. → 'ok' | 'cancelled' | 'unavailable' */
export async function change(after) {
  const r = await once(after === 'off' ? 'Turn off the app lock' : 'Turn on the app lock');
  if (r === 'ok' || (after === 'off' && r === 'unavailable')) { write(after === 'off' ? null : { after, lastActiveAt: Date.now() }); return 'ok'; }
  return r;
}

/** Records use, so "after 5 minutes" counts from the last one: at most every 15 s. */
let touchedAt = 0;
export function touch(now = Date.now()) {
  if (isLocked || now - touchedAt < 15_000) return;
  touchedAt = now;
  const v = read(); if (v) write({ ...v, lastActiveAt: now });
}

export function init() {
  const v = read();
  if (setting() !== 'off' && shouldLock({ after: v.after, lastActiveAt: v.lastActiveAt || 0, booting: true })) isLocked = askNow = true;
  /* The system's own prompt can hide or blur the app. That is not leaving it
     when the answer is yes; with a No, or none, the time away counts. */
  let leftAt = 0;
  const left = () => { leftAt ||= Date.now(); if (!asking) { touchedAt = 0; touch(); } };
  const back = () => {
    if (asking) return;                                    // the answer settles it
    const at = leftAt; leftAt = 0;
    if (at && setting() !== 'off' && shouldLock({ after: setting(), lastActiveAt: at })) lock();
  };
  const here = () => globalThis.document?.visibilityState !== 'hidden';
  answered = (r) => { if (r === 'ok') leftAt = 0; else if (here()) back(); };
  globalThis.document?.addEventListener?.('visibilitychange', async () => {
    if (here()) { back(); return; }
    /* a Mac calls the page hidden when another window covers all of it */
    if (onMac() && setting() === 'immediately' && !(await putAway() && !here())) return;
    left();
  });
  /* on a computer the window stays on screen behind others: with a delay,
     that counts as away too; "Immediately" waits until it is minimised or closed */
  if (isDesktop()) {
    const timed = () => ['5m', '1h'].includes(setting());
    window.addEventListener('blur', async () => {
      if (leftAt) return;
      if (timed()) left();
      else if (setting() === 'immediately' && await putAway() && !document.hasFocus()) left();
    });
    window.addEventListener('focus', back);
  }
}
