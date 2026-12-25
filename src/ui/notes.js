/* Notes screen (PRD-notes US-01 – US-03): sticky header, the composer at the
   top, and the flat list of notes under it. The composer draft lives in this
   module and in localStorage under its own key: leaving the screen, the app
   or the composer never adds or discards it (AC-02.10). Sort menu: Phase 9;
   search and tag filter: Phase 10; opening a note: Phase 8. */

import {
  S, UI, NOTES_SORTS, sortedNotes, activeNotes, addNote, loadDraft, saveDraft, blankDraft,
  checklistProgress, noteTitle, setNotesSort, reorderNote, rerender,
} from '../store.js';
import { fmtDateOrRelative } from '../dates.js';
import { firstLine, isEmpty } from '../richtext.js';
import { esc, app, uid } from '../util.js';
import { icon } from './icons.js';
import { bindScrollShadow, bindReorder, pageTitleHTML, bindPageTitle } from './board.js';
import { toast, openMenu } from './primitives.js';
import { editorHTML, bindEditor, colorBarHTML, colorName } from './noteeditor.js';
import { openNote } from './notedetail.js';
import { filterNotes } from '../search.js';
import { queryFor, searchOpen, searchToggleHTML, searchFieldHTML, bindSearch } from './search.js';

let draft = loadDraft() || blankDraft();
let saveTimer = null;
const persist = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => saveDraft(draft), 300); };
const persistNow = () => { clearTimeout(saveTimer); saveDraft(draft); };
let editor = null;

export function openNotes() {
  UI.screen = 'notes'; UI.query = ''; UI.tagFilter = null; UI.sortMenu = false;
  UI.composer.expanded = false;     // coming back shows the draft collapsed (AC-02.10)
  rerender();
}

/* ── Composer state ──────────────────────────────────────────────────── */

/** target: 'body' | 'title' | 'checklist' */
function expand(target = 'body') {
  if (target === 'checklist') {
    if (!draft.checklist) { draft.checklist = [{ id: uid(), text: '', done: false }]; persist(); }
    target = `ci:${draft.checklist[0].id}`;
  }
  if (UI.composer.expanded) { editor?.focus(target); return; }
  UI.composer.expanded = true;
  UI.composer.focus = target;
  rerender();                       // the mobile nav hides while the composer is open
}

function collapse() {
  if (!UI.composer.expanded) return;
  UI.composer.expanded = false;
  persistNow();
  if (UI.screen === 'notes') rerender();
}

/** "Add note" in the + menu (AC-01.3): the composer opens with the caret in it. */
export function focusComposer() {
  expand('body');
  app.querySelector('[data-editor]')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function add() {
  const d = draft;
  draft = blankDraft();
  UI.composer.expanded = false;
  const n = addNote(d);             // commits → full render with the composer collapsed and empty
  if (!n) { draft = d; UI.composer.expanded = true; rerender(); return; }
  toast('Note added', { action: { label: 'Open', onClick: () => openNote(n.id) } });
}

/* Click anywhere outside the composer keeps the draft and collapses it. Uses
   click (not pointerdown) so the control that was clicked still gets its
   event before the re-render replaces it. */
document.addEventListener('click', (e) => {
  if (!UI.composer.expanded) return;
  /* a control whose own handler already re-rendered (the FAB, the placeholder)
     is detached by the time the event reaches here: it was not "outside" */
  if (!e.target.isConnected) return;
  if (e.target.closest('[data-editor], .overlay, .menu-popover, .menu-backdrop, .toast')) return;
  collapse();
});

/* ── Markup ──────────────────────────────────────────────────────────── */

const MAX_CHIPS = 3;

/** Tag chips (max 3 + "+n") and the checklist progress; shared with the
    folders. links: chips are buttons that filter the list (AC-03.6). */
export function noteMetaHTML(n, { links = false } = {}) {
  const chips = n.tags.slice(0, MAX_CHIPS).map((t) => (links
    ? `<button type="button" class="tag tag-btn" data-tagfilter="${esc(t)}" aria-label="Show notes tagged ${esc(t)}">#${esc(t)}</button>`
    : `<span class="tag">#${esc(t)}</span>`));
  if (n.tags.length > MAX_CHIPS) chips.push(`<span class="tag">+${n.tags.length - MAX_CHIPS}</span>`);
  const p = checklistProgress(n);
  if (p) chips.push(`<span class="t-sub num" aria-label="Checklist, ${p.done} of ${p.total} done">${icon('checklist', 12)}${p.done}/${p.total}</span>`);
  return chips.length ? `<div class="t-meta">${chips.join('')}</div>` : '';
}

/** One list row. dateLabel follows the sort; a grip appears when the list can be reordered.
    1.7.0 (BUG-36): a list item with its own buttons (open, tag chips, move);
    it was a role="button" row holding the chips, so a chip pressed with the
    keyboard opened the note. 1.7.0 (BUG-39): the grip is a button too
    (Move up / Move down), no longer hidden from assistive tech. */
export function noteRowHTML(n, { dateLabel = 'Created', grip = false } = {}) {
  const hasTitle = !!n.title.trim();
  const title = noteTitle(n);
  const preview = hasTitle && !isEmpty(n.body) ? firstLine(n.body) : '';
  const when = fmtDateOrRelative(dateLabel === 'Created' ? n.createdAt : n.updatedAt, S.dateFormat);
  return `
  <div class="row nrow" data-id="${n.id}" role="listitem">
    ${colorBarHTML(n.color)}
    <div class="t-main">
      <div class="nrow-line">
        <button type="button" class="t-title nrow-open${hasTitle ? '' : ' untitled'}" data-open-note aria-label="${esc(title)}${n.color ? `, ${colorName(n.color)}` : ''}"${grip ? ' aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"' : ''}>${esc(title)}</button>
        <span class="nrow-date num">${dateLabel} ${esc(when)}</span>
      </div>
      ${noteMetaHTML(n, { links: true })}
      ${preview ? `<span class="nrow-preview">${esc(preview)}</span>` : ''}
    </div>
    ${grip ? `<button type="button" class="grip" data-grip aria-label="Move ${esc(title)}" aria-haspopup="menu">${icon('grip')}</button>` : ''}
  </div>`;
}

const dateLabel = () => (S.notesSort.startsWith('created') ? 'Created' : 'Edited');

/* ── Sort (PRD-notes US-07) ──────────────────────────────────────────── */

const DEFAULT_SORT = 'created-desc';
const SHORT = {
  manual: 'Manual', 'created-desc': 'Newest first', 'created-asc': 'Oldest first',
  'updated-desc': 'Recently edited', 'updated-asc': 'Least recently edited',
};
/** Manual drag only in manual sort and on the full list (no search / tag filter). */
const canReorder = () => S.notesSort === 'manual' && !UI.query && !UI.tagFilter;

/* 1.7.0 (BUG-39): a drop always went above the row under the pointer, so A
   dropped on B (just below it) changed nothing and no note could go last.
   Now: dropped on a row below, the note goes after it (on the last row:
   last); on a row above, before it. reorderNote() keeps it to manual order. */
const manualIds = () => sortedNotes('manual').map((n) => n.id);
export function dropNote(id, overId) {
  const ids = manualIds(), from = ids.indexOf(id), to = ids.indexOf(overId);
  if (from === -1 || to === -1 || from === to) return;
  reorderNote(id, to > from ? (ids[to + 1] ?? null) : overId);
}
/** One place up (-1) or down (1): Move up / Move down, Alt+↑ / Alt+↓ (1.7.0, BUG-39). */
export function stepNote(id, dir) {
  const ids = manualIds(), j = ids.indexOf(id) + dir;
  if (ids.includes(id) && j >= 0 && j < ids.length) dropNote(id, ids[j]);
}
/* the list is drawn again: focus goes back to the moved note's control */
function stepAndFocus(id, dir, sel) {
  stepNote(id, dir);
  app.querySelector(`.nrow[data-id="${id}"] ${sel}`)?.focus();
}
/** The way to reorder without dragging (WCAG 2.5.7): a tap on the grip. */
function openMoveMenu(grip, id) {
  const ids = manualIds(), i = ids.indexOf(id);
  const items = [
    ...(i > 0 ? [{ label: 'Move up', icon: 'chevronUp', onClick: () => stepAndFocus(id, -1, '[data-grip]') }] : []),
    ...(i !== -1 && i < ids.length - 1 ? [{ label: 'Move down', icon: 'chevronDown', onClick: () => stepAndFocus(id, 1, '[data-grip]') }] : []),
  ];
  if (items.length) openMenu(grip, items);
}

function sortbarHTML() {
  return `
  <div class="viewbar notes-bar ${searchOpen() ? 'searching' : ''}">
    ${searchFieldHTML({ placeholder: 'Search notes' })}
    <span class="sortwrap">
      <button class="sortbtn ${S.notesSort !== DEFAULT_SORT ? 'on' : ''}" data-sortbtn aria-haspopup="menu" aria-expanded="${UI.sortMenu}">${icon('sort')}${SHORT[S.notesSort]}</button>
      ${UI.sortMenu ? `
      <div class="sortmenu" role="menu">
        ${NOTES_SORTS.map(([v, label]) => `<button role="menuitemradio" aria-checked="${S.notesSort === v}" data-notes-sort="${v}" class="${S.notesSort === v ? 'active' : ''}">${label}</button>`).join('')}
      </div>` : ''}
    </span>
  </div>`;
}

function bindSortbar() {
  app.querySelector('[data-sortbtn]')?.addEventListener('click', () => { UI.sortMenu = !UI.sortMenu; rerender(); });
  app.querySelectorAll('[data-notes-sort]').forEach((b) =>
    b.addEventListener('click', () => { UI.sortMenu = false; setNotesSort(b.dataset.notesSort); rerender(); }));
}

export function notesHTML() {
  queryFor('notes');
  const all = sortedNotes();
  const total = all.length;
  const filtering = !!(UI.query || UI.tagFilter);
  const notes = filtering ? filterNotes(all, UI.query, UI.tagFilter) : all;
  const kicker = !total ? 'No notes'
    : filtering ? `${notes.length} of ${total} note${total === 1 ? '' : 's'}`
    : `${total} note${total === 1 ? '' : 's'}`;
  const empty = !total ? 'No notes yet. Write one above.'
    : UI.query ? `No notes match “${esc(UI.query)}”.`
    : `No notes with #${esc(UI.tagFilter)}.`;
  return `
  <div class="screen notes-screen">
    <header class="page-head">
      <div class="page-title-row">
        ${pageTitleHTML('Notes')}
        <span class="head-right"><span class="kicker">${kicker}</span>${searchToggleHTML()}</span>
      </div>
      ${sortbarHTML()}
      ${UI.tagFilter ? `
      <div class="filterline">
        <button type="button" class="chip sm on removable" data-tagfilter-clear aria-label="Remove tag filter ${esc(UI.tagFilter)}">#${esc(UI.tagFilter)}${icon('x', 14)}</button>
      </div>` : ''}
    </header>
    <div class="scroll-area">
      <div data-composer-host>${editorHTML(draft, { mode: 'composer', expanded: UI.composer.expanded, formatOpen: UI.composer.formatOpen })}</div>
      ${notes.length
        ? `<div class="card list-card" role="list">${notes.map((n) => noteRowHTML(n, { dateLabel: dateLabel(), grip: canReorder() })).join('')}</div>`
        : `<p class="empty">${empty}</p>`}
      ${notes.length > 1 && canReorder() ? '<span class="hint">Drag or tap the handle to reorder</span>' : ''}
    </div>
  </div>`;
}

export function bindNotes() {
  bindScrollShadow();
  bindPageTitle();
  const host = app.querySelector('[data-composer-host]');
  editor = bindEditor(host, {
    mode: 'composer',
    get: () => draft,
    set: (patch) => { Object.assign(draft, patch); persist(); },
    expanded: () => UI.composer.expanded,
    formatOpen: () => UI.composer.formatOpen,
    onFormatToggle: (v) => { UI.composer.formatOpen = v; },
    onAdd: add,
    onCollapse: collapse,
    onExpand: expand,
  });
  if (UI.composer.focus) { editor.focus(UI.composer.focus); UI.composer.focus = null; }
  bindSortbar();
  bindSearch(app);
  app.querySelector('[data-tagfilter-clear]')?.addEventListener('click', () => { UI.tagFilter = null; rerender(); });
  app.querySelectorAll('.nrow').forEach((row) => {
    const id = row.dataset.id;
    row.addEventListener('click', (e) => {
      const tag = e.target.closest('[data-tagfilter]');
      if (tag) { UI.tagFilter = tag.dataset.tagfilter; rerender(); return; }
      if (e.target.closest('.grip') || row.dataset.dragged) { delete row.dataset.dragged; return; }
      openNote(id);
    });
    /* 1.7.0 (BUG-36): Enter and Space work each button as a click (open, tag
       chip, grip); the row no longer opens the note on keys meant for a chip */
    row.querySelector('[data-open-note]').addEventListener('keydown', (e) => {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || !canReorder()) return;
      e.preventDefault();
      stepAndFocus(id, e.key === 'ArrowUp' ? -1 : 1, '[data-open-note]');   // 1.7.0 (BUG-39)
    });
    const grip = row.querySelector('.grip');
    if (grip) {
      /* a touch drag that ended off the list sends no click to clear the mark: the next press does */
      row.addEventListener('pointerdown', () => { delete row.dataset.dragged; });
      bindReorder(grip, row, { rowSel: '.nrow', enabled: canReorder, onDrop: (overId) => dropNote(id, overId) });   // 1.7.0 (BUG-39)
      grip.addEventListener('click', () => { if (!row.dataset.dragged) openMoveMenu(grip, id); });
    }
  });
}
