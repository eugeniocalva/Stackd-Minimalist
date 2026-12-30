/* Settings: Appearance (theme), Priorities (levels: rename, colour, order,
   add, delete), Labels (rename, merge, add, delete) and Automations (the
   built-in rule; custom rules come later). Names edit in place: Enter or
   leaving the field saves, Esc reverts. */

import {
  S, UI, PRIORITY_COLORS, THEMES, PROXY_URL, ownTags, labelMergeTarget, tagUseCounts, priorityUseCount, nameTaken,
  setTheme, setDateFormat, addPriority, updatePriority, movePriority, deletePriority,
  addLabel, renameLabel, deleteLabel, setProxyUrl, resetNotices, rerender,
  subscriberIdLock, newSubscriberId,
} from '../store.js';
import { anonymous } from '../purchases.js';

/* Settings › Developer: replace this phone's subscriber id (decisions 112 to 114) */
function newSubRowHTML() {
  const lock = subscriberIdLock();
  return `
        <div class="card list-card">
          <div class="set-row set-wrap">
            <span class="lrow-icon">${icon('document', 18)}</span>
            <div class="set-text">
              <span class="set-title">New subscriber id</span>
              <span class="set-sub">${esc(lock || 'Replaces this phone\'s id with a new one')}</span>
            </div>
            <button class="btn btn-sm btn-secondary" data-new-sub ${lock ? 'disabled' : ''}>New id</button>
          </div>
        </div>`;
}
import { toast } from './primitives.js';
import { planSectionHTML, bindPlanSection, plansShown } from './paywall.js';
import { DATE_FORMATS, fmtDate, todayISO } from '../dates.js';
import { resolvedTheme } from '../theme.js';
import { esc, app } from '../util.js';
import { icon } from './icons.js';
import { bindScrollShadow } from './board.js';
import { confirmDialog, openMenu, focusKey, refocus } from './primitives.js';
import { PRIVACY_URL } from '../legal.js';
import { dataSectionHTML, bindDataSection, settingsPageHTML, bindSettingsPage } from './data.js';
import { accountSectionHTML, bindAccountSection } from './account.js';
import { sharedSectionHTML, bindSharedSection } from './sharing.js';
import { lockSectionHTML, bindLockSection } from './lockscreen.js';
import * as account from '../account.js';

const THEME_LABEL = { light: 'Light', dark: 'Dark', system: 'System' };
const THEME_ICON = { light: 'sun', dark: 'moon', system: 'monitor' };
const COLOR_NAME = { red: 'Red', amber: 'Amber', green: 'Green', blue: 'Blue', violet: 'Violet', gray: 'Gray' };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** "2 tasks and 3 notes", "1 note": where a label is used (1.7.0, BUG-70). */
export const labelUseText = ({ tasks, notes }) =>
  [tasks ? plural(tasks, 'task') : '', notes ? plural(notes, 'note') : ''].filter(Boolean).join(' and ');

/** Meetings: what leaves the device, and to whom. */
const leavesDevice = () => [
  plansShown() ? 'Transcribe sends the recording to AssemblyAI, in the European Union. Summarise sends the transcript to Anthropic, in the United States. Both go through our server, only when you press the button, and neither company trains its models on them.' : '',
  account.signedIn() ? 'Your meetings, with their transcripts, minutes and actions, are kept in your account by sync. Recordings stay on this device.'
    : plansShown() ? 'Everything else stays on this device.' : 'Nothing: recordings, transcripts and meetings stay on this device.',
].filter(Boolean).join(' ');

/** section: 'account' | 'appearance' | 'dates' | 'priorities' | 'labels' | 'plan' | 'ai' | 'data' | 'automations' */
export function openSettings(section) {
  UI.screen = 'settings';
  UI.settingsPage = null;   // Settings itself, not a page under it (ui/data.js)
  rerender();
  if (section) app.querySelector(`#settings-${section}`)?.scrollIntoView({ block: 'start' });
}

/* — rows — */

const themeSub = () => (S.theme === 'system'
  ? `Following the system · ${resolvedTheme()} now`
  : `${THEME_LABEL[S.theme]} mode on`);

function priorityRowHTML(p, i, n) {
  return `
  <div class="set-row" data-prio="${p.id}">
    <button class="lrow-icon pc pc-${p.color}" data-color aria-label="Colour: ${COLOR_NAME[p.color]}" title="Change colour">${icon('flag', 18)}</button>
    <div class="set-text">
      <input class="set-input" data-name value="${esc(p.name)}" maxlength="24" autocomplete="off" aria-label="Priority name">
      <span class="set-sub">${plural(priorityUseCount(p.id), 'task')}</span>
    </div>
    <div class="set-actions">
      <button class="set-btn" data-move="-1" aria-label="Move ${esc(p.name)} up" ${i === 0 ? 'disabled' : ''}>${icon('chevronUp', 18)}</button>
      <button class="set-btn" data-move="1" aria-label="Move ${esc(p.name)} down" ${i === n - 1 ? 'disabled' : ''}>${icon('chevronDown', 18)}</button>
      <button class="set-btn danger" data-delete aria-label="Delete ${esc(p.name)}">${icon('trash', 18)}</button>
    </div>
  </div>`;
}

function labelRowHTML(name) {
  const use = tagUseCounts(name);
  const sub = use.notes ? `${plural(use.tasks, 'task')} · ${plural(use.notes, 'note')}` : plural(use.tasks, 'task');
  return `
  <div class="set-row" data-label="${esc(name)}">
    <span class="lrow-icon">${icon('tag', 18)}</span>
    <div class="set-text">
      <input class="set-input" data-name value="${esc(name)}" maxlength="32" autocomplete="off" autocapitalize="none" aria-label="Label name">
      <span class="set-sub">${sub}</span>
    </div>
    <div class="set-actions">
      <button class="set-btn danger" data-delete aria-label="Delete label ${esc(name)}">${icon('trash', 18)}</button>
    </div>
  </div>`;
}

const addRowHTML = (attr, label) => `
  <div class="set-row set-add">
    <span class="lrow-icon dashed">${icon('plus', 18)}</span>
    <input class="set-input" ${attr} placeholder="${label}" maxlength="32" autocomplete="off" aria-label="${label}">
  </div>`;


/* — screen — */

export function settingsHTML() {
  const page = settingsPageHTML();   // Backup or Remembered imports, drawn in place of Settings
  if (page) return page;
  const labels = ownTags().sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));   // 1.7.0 (BUG-35, review)
  const n = S.priorities.length;
  return `
  <div class="screen settings-screen">
    <header class="page-head">
      <div class="page-title-row">
        <h1 class="page-title-text">Settings</h1>
        <span class="kicker">Stack'd</span>
      </div>
    </header>
    <div class="scroll-area">
      ${accountSectionHTML()}
      ${sharedSectionHTML()}
      ${lockSectionHTML()}

      <span class="section-title list-label" id="settings-appearance">Appearance</span>
      <div class="card list-card">
        <div class="set-row set-wrap">
          <span class="lrow-icon">${icon(THEME_ICON[S.theme], 18)}</span>
          <div class="set-text">
            <span class="set-title">Theme</span>
            <span class="set-sub">${themeSub()}</span>
          </div>
          <div class="segmented solid" role="radiogroup" aria-label="Theme">
            ${THEMES.map((t) => `<button class="seg ${S.theme === t ? 'active' : ''}" role="radio" aria-checked="${S.theme === t}" data-theme-opt="${t}">${THEME_LABEL[t]}</button>`).join('')}
          </div>
        </div>
      </div>

      <span class="section-title list-label" id="settings-dates">Dates</span>
      <div class="card list-card">
        <div class="set-row set-wrap">
          <span class="lrow-icon">${icon('calendar', 18)}</span>
          <div class="set-text">
            <span class="set-title">Date format</span>
            <span class="set-sub">Today is ${fmtDate(todayISO(), S.dateFormat)}</span>
          </div>
          <div class="segmented solid" role="radiogroup" aria-label="Date format">
            ${DATE_FORMATS.map(([f, label]) => `<button class="seg ${S.dateFormat === f ? 'active' : ''}" role="radio" aria-checked="${S.dateFormat === f}" data-date-format="${f}" title="${fmtDate(todayISO(), f)}" aria-label="${label}, for example ${fmtDate(todayISO(), f)}">${label}</button>`).join('')}
          </div>
        </div>
      </div>
      <p class="hint set-hint">Used wherever a full date is written. Chips keep Today, Tomorrow and weekdays; the calendar's typed date fields follow your device.</p>

      <span class="section-title list-label" id="settings-priorities">Priorities</span>
      <div class="card list-card" data-priorities>
        ${S.priorities.map((p, i) => priorityRowHTML(p, i, n)).join('')}
        ${addRowHTML('data-add-priority', 'Add priority')}
      </div>
      <p class="hint set-hint">Highest first: Sort by priority follows this order, and tasks with no priority come last.</p>

      <span class="section-title list-label" id="settings-labels">Labels</span>
      <div class="card list-card" data-labels>
        ${labels.map(labelRowHTML).join('')}
        ${addRowHTML('data-add-label', 'Add label')}
      </div>
      <p class="hint set-hint">Renaming a label updates every task and note that has it; renaming it to an existing label merges the two.</p>

      ${planSectionHTML()}

      <span class="section-title list-label" id="settings-ai">${plansShown() ? 'Meetings &amp; AI' : 'Meetings'}</span>
      <div class="card list-card">
        <div class="set-row">
          <span class="lrow-icon">${icon('lock', 18)}</span>
          <div class="set-text">
            <span class="set-title">What leaves your device</span>
            <span class="set-sub set-long">${esc(leavesDevice())} <a href="${PRIVACY_URL}" target="_blank" rel="noopener">Privacy Policy</a></span>
          </div>
        </div>
        ${!plansShown() ? '' : account.signedIn() ? `
        <div class="set-row">
          <span class="lrow-icon">${icon('document', 18)}</span>
          <div class="set-text">
            <span class="set-title">Plan account</span>
            <span class="set-sub">${esc(account.current().email)}</span>
          </div>
        </div>` : `
        <div class="set-row set-wrap">
          <span class="lrow-icon">${icon('document', 18)}</span>
          <div class="set-text">
            <span class="set-title">Subscriber id</span>
            <span class="set-sub num">${esc(S.plan.subscriberId)}</span>
          </div>
          <button class="btn btn-sm btn-secondary" data-copy-sub>Copy</button>
        </div>`}
        <div class="set-row set-wrap">
          <span class="lrow-icon">${icon('undo', 18)}</span>
          <div class="set-text">
            <span class="set-title">One-time notices</span>
            <span class="set-sub">${S.ai.disclosed || S.ai.disclosedAudio || S.ai.consented ? 'Shown · tap to see them again' : 'Not shown yet'}</span>
          </div>
          <button class="btn btn-sm btn-secondary" data-reset-notices ${S.ai.disclosed || S.ai.disclosedAudio || S.ai.consented ? '' : 'disabled'}>Show again</button>
        </div>
      </div>
      <details class="set-dev">
        <summary class="hint">Developer</summary>
        <div class="card list-card">
          <div class="set-row set-add">
            <span class="lrow-icon dashed">${icon('settings', 18)}</span>
            <input class="set-input" data-proxy-url value="${esc(S.ai.proxyUrl || '')}" placeholder="${esc(PROXY_URL)}" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Proxy URL (leave empty for the default)">
          </div>
        </div>
        <p class="hint set-hint">Proxy URL override, https only (http://localhost for a local Worker). Leave empty for the default.</p>
        ${account.signedIn() ? '' : newSubRowHTML()}
      </details>

      ${dataSectionHTML()}

      <span class="section-title list-label" id="settings-automations">Automations</span>
      <div class="card list-card">
        <div class="set-row">
          <span class="lrow-icon">${icon('zap', 18)}</span>
          <div class="set-text">
            <span class="set-title">Completed tasks move to Done</span>
            <span class="set-sub">Built in · repeating tasks roll to their next date instead</span>
          </div>
          <span class="tag pc pc-green">On</span>
        </div>
      </div>
    </div>
  </div>`;
}

/** Enter or blur saves through save(value); Esc restores the old name. */
function bindName(input, save) {
  const original = input.value;
  input.addEventListener('keydown', (e) => {
    /* review: the Enter ends here, so a Merge question it opens is not answered by its keypress */
    if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    else if (e.key === 'Escape') { input.value = original; input.blur(); }
  });
  input.addEventListener('change', () => {
    const v = input.value.trim();
    if (!v || v === original) { input.value = original; return; }
    /* 1.7.0 (BUG-56, review): saved once the blur is over, so the redraw finds the control Tab moved
       to; after Enter (nothing focused) the field itself is focused again */
    const key = focusKey(input);
    setTimeout(() => {
      save(v);
      const at = document.activeElement;
      if (!at || at === document.body) refocus(key);
    }, 0);
  });
}

/** Enter adds and keeps the field focused for the next one; blur adds too. */
function bindAdd(selector, add) {
  const input = app.querySelector(selector);
  const take = () => { const v = input.value.trim(); input.value = ''; if (v) add(v); };
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    take();
    app.querySelector(selector)?.focus();
  });
  input.addEventListener('change', take);
}

export function bindSettings() {
  if (bindSettingsPage()) return;
  bindScrollShadow();
  bindAccountSection(app);
  bindSharedSection(app);
  bindLockSection(app);

  app.querySelectorAll('[data-theme-opt]').forEach((b) =>
    b.addEventListener('click', () => setTheme(b.dataset.themeOpt)));
  app.querySelectorAll('[data-date-format]').forEach((b) =>
    b.addEventListener('click', () => setDateFormat(b.dataset.dateFormat)));

  /* priorities */
  app.querySelectorAll('[data-prio]').forEach((row) => {
    const id = row.dataset.prio;
    const p = S.priorities.find((x) => x.id === id);
    bindName(row.querySelector('[data-name]'), (name) => {
      if (nameTaken('priority', name, { except: id })) { toast(`There is already a priority called ${name}`); rerender(); return; }
      updatePriority(id, { name });
    });
    row.querySelector('[data-color]').addEventListener('click', (e) =>
      openMenu(e.currentTarget, PRIORITY_COLORS.map((c) => ({
        label: COLOR_NAME[c] + (c === p.color ? ' ✓' : ''), swatch: c,
        onClick: () => updatePriority(id, { color: c }),
      }))));
    row.querySelectorAll('[data-move]').forEach((b) =>
      b.addEventListener('click', () => movePriority(id, +b.dataset.move)));
    row.querySelector('[data-delete]').addEventListener('click', async () => {
      const used = priorityUseCount(id);
      if (used && !await confirmDialog(`Delete “${p.name}”?`, `${plural(used, 'task')} will have no priority.`, { confirmLabel: 'Delete', danger: true })) return;
      deletePriority(id);
    });
  });
  bindAdd('[data-add-priority]', (name) => {
    if (nameTaken('priority', name)) { toast(`There is already a priority called ${name}`); return; }
    addPriority(name);
  });

  /* labels */
  app.querySelectorAll('[data-label]').forEach((row) => {
    const name = row.dataset.label;
    bindName(row.querySelector('[data-name]'), async (next) => {
      /* 1.7.0 (BUG-70): "#Work" is read as the store saves it, "Work", so the
         Merge question is asked; labels are on notes too */
      const target = labelMergeTarget(name, next);
      if (target && !await confirmDialog(`Merge #${name} into #${target}?`, `Every task and note with #${name} gets #${target} instead.`, { confirmLabel: 'Merge' })) {
        rerender(); return;
      }
      renameLabel(name, target || next);
    });
    row.querySelector('[data-delete]').addEventListener('click', async () => {
      const use = tagUseCounts(name);   // 1.7.0 (BUG-70): tasks and notes counted apart
      if (use.tasks + use.notes && !await confirmDialog(`Delete #${name}?`, `It is removed from ${labelUseText(use)}.`, { confirmLabel: 'Delete', danger: true })) return;
      deleteLabel(name);
    });
  });
  bindAdd('[data-add-label]', addLabel);

  /* Data (PRD 1.7.0 §06): Import and export, Backup, Remembered imports */
  bindDataSection();

  /* Plan (PRD-meetings US-12) and Meetings & AI (AC-11.1) */
  bindPlanSection(app);
  app.querySelector('[data-copy-sub]')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(S.plan.subscriberId); toast('Subscriber id copied'); }
    catch { toast(S.plan.subscriberId); }
  });
  app.querySelector('[data-new-sub]')?.addEventListener('click', async () => {
    if (subscriberIdLock()) return;
    if (!await confirmDialog('Get a new subscriber id?', 'The old id stops working on this phone. This phone gets the free allowance until the new id is added as a tester.', { confirmLabel: 'New id' })) return;
    const id = newSubscriberId();
    if (!id) return;
    anonymous(id);   // the store's purchases follow the new id
    toast(`New subscriber id: ${id}`);
    rerender();
  });
  app.querySelector('[data-reset-notices]')?.addEventListener('click', () => { resetNotices(); toast('The notices will show again'); });
  const url = app.querySelector('[data-proxy-url]');
  if (url) {
    let asking = false;
    const save = async () => {
      if (asking || url.value.trim() === (S.ai.proxyUrl || '')) return;
      /* recordings, transcripts and the subscriber id go to this address:
         one that is neither ours nor this computer is asked about first */
      let host = '';
      try { host = new URL(url.value.trim()).hostname; } catch { /* setProxyUrl refuses it below */ }
      const known = !host || host === 'localhost' || host === 'stackdplatform.com' || host.endsWith('.stackdplatform.com');
      asking = !known;
      const refused = !known && !await confirmDialog(`Send your meetings to ${host}?`, 'Recordings and transcripts would go to this address instead of the Stack\'d service, with your subscriber id. Only use an address you run yourself.', { confirmLabel: 'Use it', danger: true });
      asking = false;
      if (refused) { url.value = S.ai.proxyUrl || ''; return; }
      if (!setProxyUrl(url.value)) { toast('Use an https:// address (or http://localhost)'); url.value = S.ai.proxyUrl || ''; return; }
      toast(S.ai.proxyUrl ? 'Proxy URL set' : 'Proxy URL reset to the default');
    };
    url.addEventListener('keydown', (e) => { if (e.key === 'Enter') url.blur(); });
    url.addEventListener('change', save);
  }
}
