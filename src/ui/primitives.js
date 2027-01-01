/* Overlay primitives rendered outside #app: toast with an action, confirm
   dialog, context menu (popover on desktop, action sheet on mobile). */

import { isDesktop } from '../store.js';
import { esc } from '../util.js';
import { icon } from './icons.js';

/* ── Toast ───────────────────────────────────────────────────────────── */

let toastEl = null, toastTimer = null;
const TOAST_FADE_MS = 250;   // matches .toast / .toast.leaving in components.css

/** Takes the toast away. It fades out (PRD-improvements AC-05.1) unless
    `now` is set, which is what a newer toast taking its place needs. */
export function dismissToast({ now = false } = {}) {
  clearTimeout(toastTimer);
  const el = toastEl;
  toastEl = null;
  if (!el) return;
  if (now) { el.remove(); return; }
  el.classList.add('leaving');
  setTimeout(() => el.remove(), TOAST_FADE_MS);
}

/** toast('Archived', { action: { label: 'Undo', onClick } }) — one at a time;
    the countdown pauses while the toast is pressed. */
export function toast(message, { action = null, ms = 5000 } = {}) {
  dismissToast({ now: true });
  document.querySelectorAll('.toast.leaving').forEach((el) => el.remove());
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="toast-msg">${esc(message)}</span>${
    action ? `<button class="toast-action">${esc(action.label)}</button>` : ''}`;
  document.body.appendChild(el);
  toastEl = el;

  let remaining = ms, started = Date.now();
  const start = () => { started = Date.now(); clearTimeout(toastTimer); toastTimer = setTimeout(() => dismissToast(), remaining); };
  const pause = () => { clearTimeout(toastTimer); remaining = Math.max(1500, remaining - (Date.now() - started)); };
  el.addEventListener('pointerdown', pause);
  el.addEventListener('pointerup', start);
  el.addEventListener('pointercancel', start);
  if (action) el.querySelector('.toast-action').addEventListener('click', () => { dismissToast(); action.onClick(); });
  start();
}

/* ── Overlay helper ──────────────────────────────────────────────────── */

/** When the on-screen keyboard opens, WebKit scrolls the page to reveal the
    focused field and drags a fixed overlay (and its sheet) up with it. Pin the
    overlay to the visual viewport instead: it shrinks to the space above the
    keyboard, the page stays put, and the sheet scrolls inside itself. Inside
    the iOS app the Keyboard plugin (resize: native) shrinks the web view, so
    the viewport never changes and this does nothing. Returns a cleanup. */
export function pinToViewport(ov) {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const fit = () => {
    const shrunk = vv.height < window.innerHeight - 1;
    ov.style.height = shrunk ? `${vv.height}px` : '';
    ov.style.top = shrunk ? `${vv.offsetTop}px` : '';
    if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  fit();
  return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
}

/* ── Focus found again (1.7.0, BUG-55 and BUG-56) ───────────────────────
   A redraw replaces #app, so the control that had focus is gone. Its key
   says what it was: its id, or its first data-* attribute with that of the
   row, lane or Settings row around it. refocus(key) focuses the control
   drawn in its place, if there is one. */
const ROW_ATTRS = ['data-id', 'data-prio', 'data-label', 'data-lane'];
const attrSel = (el, name) => `${el.tagName.toLowerCase()}[${name}="${CSS.escape(el.getAttribute(name))}"]`;
export function focusKey(el) {
  if (!el?.isConnected || !el.closest?.('#app')) return null;
  if (el.id) return [`#${CSS.escape(el.id)}`];
  const own = [...el.attributes].find((a) => a.name.startsWith('data-'))?.name;
  if (!own) return null;
  const row = el.parentElement?.closest(ROW_ATTRS.map((a) => `[${a}]`).join(','));
  const rowAttr = row && ROW_ATTRS.find((a) => row.hasAttribute(a));
  return rowAttr ? [`${attrSel(row, rowAttr)} ${attrSel(el, own)}`, attrSel(el, own)] : [attrSel(el, own)];
}
/** 1.7.0 (BUG-56, review): where the caret or selection is in a field, as character offsets, so a
    redraw puts it back where the person was typing instead of at the start. */
export function caretOf(el) {
  if (!el) return null;
  if (typeof el.selectionStart === 'number') { try { return { s: el.selectionStart, e: el.selectionEnd }; } catch { return null; } }
  if (!el.isContentEditable) return null;
  const sel = globalThis.getSelection?.();
  if (!sel?.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (!el.contains(r.startContainer) || !el.contains(r.endContainer)) return null;
  const at = (node, o) => { const pre = document.createRange(); pre.selectNodeContents(el); pre.setEnd(node, o); return pre.toString().length; };
  return { s: at(r.startContainer, r.startOffset), e: at(r.endContainer, r.endOffset), editable: true };
}
export function putCaret(el, c) {
  if (!el || !c) return;
  if (!c.editable) { try { el.setSelectionRange?.(c.s, c.e); } catch { /* a field without a caret */ } return; }
  if (!el.isContentEditable) return;
  const find = (n) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode(), left = n; t; t = walk.nextNode()) { if (left <= t.length) return [t, left]; left -= t.length; }
    return [el, el.childNodes.length];
  };
  const [sn, so] = find(c.s), [en, eo] = find(c.e);
  const r = document.createRange(); r.setStart(sn, so); r.setEnd(en, eo);
  const sel = globalThis.getSelection(); sel.removeAllRanges(); sel.addRange(r);
}
export function refocus(key) {
  const root = document.getElementById('app');
  for (const [i, sel] of (key || []).entries()) {
    const found = root?.querySelectorAll(sel) || [];
    if (found.length !== 1 && !(i === 0 && found.length)) continue;   // the short form only when it is unambiguous
    /* a Move up that is now disabled (the row reached the top): the next button beside it */
    const el = found[0].disabled ? found[0].parentElement?.querySelector('button:not(:disabled)') : found[0];
    el?.focus({ preventScroll: true });
    if (el && document.activeElement === el) return true;
  }
  return false;
}

/* ── Modal (1.7.0, BUG-55 and BUG-81) ───────────────────────────────────
   While a sheet or a dialog is open the page behind (#app) is inert, Tab
   goes round inside the topmost one, only the topmost one takes Escape, and
   on close the focus goes back to what opened it. The swipe layers of
   app.js are inert elements of their own and are not touched here. */
const TABBABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex], [contenteditable="true"]';
const modals = [];
/** The sheet, dialog or popover on top, whoever made it. */
const topmost = () => [...document.querySelectorAll('body > .overlay, body > .menu-popover')].pop() || null;
/** #app is inert while a modal is open. Also called when overlays are taken
    away from outside (app.js does so on lock and for the parent's approval). */
export function syncInert() {
  for (let i = modals.length - 1; i >= 0; i--) if (!modals[i].isConnected) modals.splice(i, 1);
  const root = document.getElementById('app');
  if (root) root.inert = modals.length > 0;
}
let watching = null;
/** Makes an .overlay already on <body> modal. Returns release(), for its close. */
export function makeModal(ov) {
  const opener = document.activeElement;
  const key = focusKey(opener);
  ov.querySelector('[role="dialog"], [role="alertdialog"]')?.setAttribute('aria-modal', 'true');
  modals.push(ov);
  syncInert();
  /* an overlay removed without its close (another module's clean-up) must not leave the page inert */
  if (!watching && typeof MutationObserver === 'function') {
    watching = new MutationObserver(syncInert);
    watching.observe(document.body, { childList: true });
  }
  const onTab = (e) => {
    if (e.key !== 'Tab' || topmost() !== ov) return;
    const items = [...ov.querySelectorAll(TABBABLE)].filter((x) => x.tabIndex >= 0 && x.getClientRects().length);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1], at = document.activeElement;
    if (!ov.contains(at)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', onTab);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    document.removeEventListener('keydown', onTab);
    if (modals.includes(ov)) modals.splice(modals.indexOf(ov), 1);
    syncInert();
    /* review: after the key that closed it (Enter on a prompt), never during it: the same Enter's
       keypress would press the opener and open the sheet again. Something focused meanwhile keeps it. */
    setTimeout(() => {
      const at = document.activeElement;
      if (at && at !== document.body && at.isConnected) return;
      if (opener?.isConnected && opener !== document.body && !opener.closest('[inert]')) opener.focus({ preventScroll: true });
      else refocus(key);   // the page was redrawn while it was open
    }, 0);
  };
}

export function overlay(innerHTML, { onClose } = {}) {
  /* a toast that only says something would lie on top of the sheet and take
     its taps; one with Undo stays, and only its button takes taps
     (testing report BUG-09) */
  if (toastEl && !toastEl.querySelector('.toast-action')) dismissToast({ now: true });
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = innerHTML;
  document.body.appendChild(ov);
  const unpin = pinToViewport(ov);
  const release = makeModal(ov);   // 1.7.0 (BUG-55)
  const close = (result) => { unpin(); ov.remove(); document.removeEventListener('keydown', onKey, true); release(); onClose?.(result); };
  /* 1.7.0 (BUG-81): only the topmost one closes, and the sheet under it never
     hears the key (capture phase, as ui/schedule.js does) */
  const onKey = (e) => { if (e.key === 'Escape' && topmost() === ov) { e.stopPropagation(); close(undefined); } };
  ov.addEventListener('click', (e) => { if (e.target === ov) close(undefined); });
  document.addEventListener('keydown', onKey, true);
  ov.dismiss = () => close(undefined);
  return { ov, close };
}

/** Everything that lies over the page goes: the app was locked, or waits for a
    parent. Closed like a tap beside it, so whoever waits for the answer hears. */
export function dismissOverlays() {
  document.querySelectorAll('.overlay').forEach((o) => (o.dismiss ? o.dismiss() : o.remove()));
  document.querySelectorAll('.menu-popover, .menu-backdrop').forEach((o) => o.remove());
}

/* ── Confirm dialog ──────────────────────────────────────────────────── */

/** 1.7.0 (BUG-54): the button a confirmation opens on. A destructive one
    (Delete forever, Empty Deleted, Remove) opens on Cancel, as choiceDialog
    does, so an Enter or a Space meant for something else destroys nothing. */
export const confirmFocusTarget = (danger) => (danger ? '[data-cancel]' : '[data-ok]');

export function confirmDialog(title, body, { confirmLabel = 'Confirm', danger = false } = {}) {
  return new Promise((resolve) => {
    const { ov, close } = overlay(`
      <div class="sheet dialog" role="alertdialog" aria-labelledby="dlg-title">
        <h2 id="dlg-title">${esc(title)}</h2>
        <p>${esc(body)}</p>
        <div class="dialog-actions">
          <button class="btn btn-secondary" data-cancel><span class="btn-label">Cancel</span></button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok><span class="btn-label">${esc(confirmLabel)}</span></button>
        </div>
      </div>`, { onClose: (r) => resolve(r === true) });
    ov.querySelector('[data-cancel]').addEventListener('click', () => close(false));
    ov.querySelector('[data-ok]').addEventListener('click', () => close(true));
    ov.querySelector(confirmFocusTarget(danger)).focus();
  });
}

/** Something the person has to read in full: a title, a sentence or two and
    one button. A toast is one line and is cut on a phone; a refusal is not
    said in a toast (PRD 1.7.0, decision 42). Resolves when it is closed. */
export function noticeDialog(title, body, { label = 'OK', holdKeys = false } = {}) {
  return new Promise((resolve) => {
    const { ov, close } = overlay(`
      <div class="sheet dialog" role="alertdialog" aria-labelledby="dlg-title" aria-describedby="dlg-body" tabindex="-1">
        <h2 id="dlg-title">${esc(title)}</h2>
        <p id="dlg-body">${esc(body)}</p>
        <div class="dialog-actions">
          <button class="btn btn-primary" data-ok><span class="btn-label">${esc(label)}</span></button>
        </div>
      </div>`, { onClose: () => resolve() });
    ov.querySelector('[data-ok]').addEventListener('click', () => close());
    /* review: holdKeys, for a notice that can arrive while the person types (out of space): the dialog
       itself takes the focus, so the next Space or Enter does not press OK unread */
    (holdKeys ? ov.querySelector('[role="alertdialog"]') : ov.querySelector('[data-ok]')).focus();
  });
}

/** A question with more than one way to go ahead: Cancel plus one button
    per choice ({ id, label, danger? }). Resolves with the chosen id, or null. */
export function choiceDialog(title, body, choices) {
  return new Promise((resolve) => {
    const { ov, close } = overlay(`
      <div class="sheet dialog" role="alertdialog" aria-labelledby="dlg-title" aria-describedby="dlg-body">
        <h2 id="dlg-title">${esc(title)}</h2>
        <p id="dlg-body">${esc(body)}</p>
        <div class="dialog-actions">
          <button class="btn btn-secondary" data-cancel><span class="btn-label">Cancel</span></button>
          ${choices.map((c) => `<button class="btn ${c.danger ? 'btn-danger' : 'btn-primary'}" data-choice="${esc(c.id)}"><span class="btn-label">${esc(c.label)}</span></button>`).join('')}
        </div>
      </div>`, { onClose: (r) => resolve(typeof r === 'string' ? r : null) });
    ov.querySelector('[data-cancel]').addEventListener('click', () => close(null));
    ov.querySelectorAll('[data-choice]').forEach((b) => b.addEventListener('click', () => close(b.dataset.choice)));
    ov.querySelector('[data-cancel]').focus();
  });
}

/** One text field with Cancel / confirm. Resolves with the trimmed value,
    or null when cancelled or left empty; with allowEmpty an empty field
    resolves with '' (used to clear a name) and only Cancel gives null. */
export function promptDialog(title, { value = '', placeholder = '', confirmLabel = 'Save', allowEmpty = false } = {}) {
  return new Promise((resolve) => {
    const { ov, close } = overlay(`
      <div class="sheet dialog" role="dialog" aria-labelledby="dlg-title">
        <h2 id="dlg-title">${esc(title)}</h2>
        <input class="input" data-field value="${esc(value)}" placeholder="${esc(placeholder)}" aria-label="${esc(title)}" autocomplete="off">
        <div class="dialog-actions">
          <button class="btn btn-secondary" data-cancel><span class="btn-label">Cancel</span></button>
          <button class="btn btn-primary" data-ok><span class="btn-label">${esc(confirmLabel)}</span></button>
        </div>
      </div>`, { onClose: (r) => resolve(typeof r === 'string' && (r.trim() || allowEmpty) ? r.trim() : null) });
    /* a dialog with a field sits in the upper part of the screen: at the
       bottom it was behind the keyboard until the page had resized, so the
       keyboard showed first and the dialog a moment later (owner's review
       of build 17) */
    ov.classList.add('overlay-top');
    const input = ov.querySelector('[data-field]');
    const okBtn = ov.querySelector('[data-ok]');
    /* nothing to save yet: the button says so, instead of closing without
       a word (testing report BUG-13) */
    const sync = () => { okBtn.disabled = !allowEmpty && !input.value.trim(); };
    input.addEventListener('input', sync); sync();
    const ok = () => { if (!okBtn.disabled) close(input.value); };
    ov.querySelector('[data-cancel]').addEventListener('click', () => close(null));
    ov.querySelector('[data-ok]').addEventListener('click', ok);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });   // review: the Enter ends here
    input.focus(); input.select();
  });
}

/* ── Context menu ────────────────────────────────────────────────────── */

const itemHTML = (it, i) => it.divider
  ? '<div class="menu-divider"></div>'
  : `<button class="menu-item ${it.danger ? 'danger' : ''}" data-i="${i}" ${it.checked === undefined ? 'role="menuitem"' : `role="menuitemradio" aria-checked="${!!it.checked}"`}>${it.icon ? icon(it.icon) : ''}${
    it.swatch ? `<span class="swatch pc-${it.swatch}"></span>` : ''}${
    it.swatch === 'none' ? '<span class="swatch swatch-none"></span>' : ''}<span>${esc(it.label)}</span>${
    it.checked ? `<span class="menu-check">${icon('check')}</span>` : ''}</button>`;

/** items: [{ label, icon?, swatch?, checked?, danger?, onClick }, { divider: true }, …] */
export function openMenu(anchorEl, items) {
  const bind = (root, close) => {
    root.querySelectorAll('.menu-item').forEach((b) =>
      b.addEventListener('click', () => { close(); items[+b.dataset.i].onClick(); }));
  };
  if (!isDesktop.matches) {
    const { ov, close } = overlay(`
      <div class="sheet menu-sheet" role="menu">
        <div class="sheet-handle"></div>
        ${items.map(itemHTML).join('')}
      </div>`);
    bind(ov, close);
    return;
  }
  const back = document.createElement('div');
  back.className = 'menu-backdrop';
  const pop = document.createElement('div');
  pop.className = 'menu-popover';
  pop.setAttribute('role', 'menu');
  pop.innerHTML = items.map(itemHTML).join('');
  document.body.append(back, pop);
  const r = anchorEl.getBoundingClientRect();
  pop.style.top = `${r.bottom + 6}px`;
  /* open away from the nearer screen edge */
  if (r.left < window.innerWidth / 2) pop.style.left = `${r.left}px`;
  else pop.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
  const close = () => { back.remove(); pop.remove(); document.removeEventListener('keydown', onKey, true); };
  /* 1.7.0 (BUG-81): the popover alone, not a sheet it was opened from. Review: it takes the focus,
     ↑/↓ move through it, and Escape or Tab leave it with the focus back on what opened it */
  const choices = () => [...pop.querySelectorAll('.menu-item:not(:disabled)')];
  const leave = () => { close(); if (anchorEl?.isConnected) anchorEl.focus({ preventScroll: true }); };
  const onKey = (e) => {
    if (topmost() !== pop) return;
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); leave(); return; }
    if (e.key === 'Tab') { e.preventDefault(); leave(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const all = choices(); const i = all.indexOf(document.activeElement);
      all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus();
    }
  };
  back.addEventListener('click', close);
  document.addEventListener('keydown', onKey, true);
  bind(pop, close);
  choices()[0]?.focus({ preventScroll: true });
}

/* ── File download ───────────────────────────────────────────────────── */

