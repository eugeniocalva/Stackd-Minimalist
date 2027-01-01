/* The locked app, and the App lock switch in Settings (PRD 1.7.0 decision
   155). Nothing else is drawn while the app is locked. The system's own
   prompt (Face ID, the passcode, Windows Hello) comes up at once; the button
   brings it back after a Cancel. */

import { app, esc } from '../util.js';
import { icon } from './icons.js';
import * as lock from '../lock.js';
import * as widgets from '../widgets.js';
import * as deviceauth from '../deviceauth.js';
import { openMenu, toast, noticeDialog } from './primitives.js';
import { isDesktop, onMac } from '../desktop.js';
import { rerender } from '../store.js';

export function lockHTML() {
  return `
  <main class="screen lock-screen" role="main" aria-label="Stack'd is locked">
    <div class="lock-card">
      <span class="lock-icon" aria-hidden="true">${icon('lock', 22)}</span>
      <h1 class="lock-title">Stack'd is locked</h1>
      <button type="button" class="btn btn-primary btn-block" data-unlock>Unlock with ${esc(deviceauth.nameOf(null))}</button>
    </div>
  </main>`;
}

export function bindLock() {
  const btn = app.querySelector('[data-unlock]');
  const go = async () => { if (await lock.unlock() === 'gone') toast(GONE(), { ms: 8000 }); };
  btn.addEventListener('click', go);
  btn.focus();
  deviceauth.status().then(({ kind }) => { if (btn.isConnected) btn.textContent = `Unlock with ${deviceauth.nameOf(kind)}`; });
  if (lock.askByItself()) go();   // at once, without a tap
}
const GONE = () => `App lock was turned off: this ${onMac() ? 'Mac has no password' : isDesktop() ? 'PC has no Windows Hello' : 'iPhone has no passcode'} any more.`;

/* ── Settings › App lock ─────────────────────────────────────────────── */

export function lockSectionHTML() {
  if (!deviceauth.possible()) return '';
  const now = lock.setting(), label = lock.AFTER.find(([v]) => v === now)[1];
  const name = `<span data-lock-name>${esc(deviceauth.nameOf(null))}</span>`;
  return `
      <span class="section-title list-label" id="settings-lock">App lock</span>
      <div class="card list-card">
        <div class="set-row set-wrap">
          <span class="lrow-icon">${icon('lock', 18)}</span>
          <div class="set-text"><span class="set-title">${esc(label)}</span><span class="set-sub">${now === 'off'
            ? `The app opens without asking. It can ask for ${name} first.`
            : `${name} opens it on this device. It locks the screen; it does not encrypt your data.`}</span></div>
          <button class="btn btn-sm btn-secondary" data-lock-after aria-haspopup="menu" aria-label="Change the app lock">Change</button>
        </div>
        ${widgets.possible() && now !== 'off' ? `
        <div class="set-row set-wrap">
          <span class="lrow-icon">${icon('eye', 18)}</span>
          <div class="set-text"><span class="set-title" id="widget-names">Show task names in widgets</span><span class="set-sub">${widgets.namesShown()
            ? 'Anyone who sees this iPhone’s screen can read them.'
            : 'Widgets show only how many there are.'}</span></div>
          <button class="switch" role="switch" aria-checked="${widgets.namesShown()}" aria-labelledby="widget-names" data-widget-names></button>
        </div>` : ''}
      </div>`;
}

export function bindLockSection(root = app) {
  root.querySelector('[data-widget-names]')?.addEventListener('click', () => { widgets.showNames(!widgets.namesShown()); rerender(); });
  const btn = root.querySelector('[data-lock-after]');
  if (!btn) return;
  deviceauth.status().then(({ kind }) => root.querySelectorAll('[data-lock-name]').forEach((n) => { n.textContent = deviceauth.nameOf(kind); }));
  btn.addEventListener('click', () => openMenu(btn, lock.AFTER.map(([v, label]) => ({
    label, checked: lock.setting() === v,
    onClick: async () => {
      if (v === lock.setting()) return;
      const wasOff = lock.setting() === 'off';
      const r = await lock.change(v);
      if (r === 'unavailable') {
        noticeDialog('Nothing to unlock with yet', onMac()
          ? 'Set a password for this Mac first: System Settings › Touch ID & Password, or Login Password on a Mac without Touch ID.'
          : isDesktop()
          ? 'Set up Windows Hello first: Windows Settings › Accounts › Sign-in options. A face, a fingerprint or a PIN for Windows will do.'
          : 'Set a passcode on this iPhone first: Settings › Face ID & Passcode.');
        return;
      }
      if (r === 'ok' && (v === 'off' || wasOff)) widgets.showNames(false);   // each time it is turned on, the names start hidden
      if (r === 'ok') { widgets.syncWidgets({ now: true }); toast(v === 'off' ? 'App lock is off' : `App lock: ${label.toLowerCase()}`); rerender(); }
    },
  }))));
}
