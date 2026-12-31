/* App chrome: onboarding, mobile Boards menu, mobile bottom nav + FAB,
   desktop shell with sidebar. */

import {
  S, UI, listById, taskById, noteById, meetingById, openCount, folderCount, activeNotes, activeMeetings, activeLists,
  addTask, addList, reorderList, commit, rerender,
  openAcrossBoards, dueTone, boardDueTone,
} from '../store.js';
import { bindHold } from './gestures.js';
import { openAddMenu } from './addmenu.js';
import { openVoice } from './voice.js';
import { buzz } from '../haptics.js';
import { SAY_KEYS } from '../desktop.js';
import { askRemoveBoard } from './actions.js';
import { newBoardFlow, invitesHTML, bindInvites, invitations, sharedChipHTML, bindSharedChip } from './sharing.js';
import * as account from '../account.js';
import * as sync from '../sync.js';
import { syncDot, ago } from './account.js';

/* Who is here and how sync stands, for the menu and the sidebar (AC-05.8). */
function accountLine() {
  const a = account.current();
  if (!a) return { who: 'On this device', sub: 'Not signed in · sync is off' };
  const s = sync.state();
  const sub = s.state === 'syncing' ? 'Syncing…'
    : s.state === 'offline' ? (s.pending ? `Offline · ${s.pending} to sync` : 'Offline')
    : s.state === 'paused' ? 'Sync paused'
    : s.lastSyncAt ? `Synced ${ago(s.lastSyncAt)}` : 'Signed in';
  return { who: a.email, sub };
}
const dotHTML = () => (syncDot() ? '<span class="sync-dot" aria-label="Changes waiting to sync"></span>' : '');
import { esc, app } from '../util.js';
import { icon } from './icons.js';
import { markSVG } from '../brandmark.js';
import {
  viewbarHTML, kanbanHTML, desktopTableHTML,
  bindViewbar, bindChecks, bindKanban, bindRowGestures, bindReorder, taskReorder, bindScrollShadow, boardKey,
} from './board.js';
import { detailHTML, bindDetail } from './detail.js';
import { foldersHTML, bindFolders, openFolder } from './folders.js';
import { openSheet } from './addsheet.js';
import { settingsHTML, bindSettings, openSettings } from './settings.js';
import { notesHTML, bindNotes, openNotes } from './notes.js';
import { noteDetailHTML, bindNoteDetail } from './notedetail.js';
import { searchFieldHTML, bindSearch } from './search.js';
import { meetingsHTML, bindMeetings, openMeetings } from './meetings.js';
import { meetingHTML, bindMeeting } from './meeting.js';
import { agendaMainHTML, bindAgenda, openAgenda } from './agenda.js';
import { statsMainHTML, bindStats, openStats } from './stats.js';
import { promptDialog, noticeDialog } from './primitives.js';
import { APP_ORIGIN, APP_HOST, isLegacyOrigin } from '../legal.js';
import { makeBackup } from '../backup.js';
import { saveFile } from '../files.js';
import { openSignIn } from './signin.js';

/* — the old address (PRD-accounts AC-12.2, AC-12.3) — */

/** On github.io only: the app has moved, and the data stored under this
    address can only leave as a file. Shown above every screen, installed
    PWA included; it cannot be dismissed, the address goes away. */
export function moveBannerHTML() {
  if (!isLegacyOrigin()) return '';
  return `
  <div class="notice move-banner" role="region" aria-label="Stack'd has moved">
    ${icon('move', 18)}
    <span><strong>Stack'd has moved to <a href="${APP_ORIGIN}" target="_blank" rel="noopener">${APP_HOST}</a>.</strong>
      Download your data here, then restore it there in Settings › Backup. Recordings cannot travel in the file; their transcripts and minutes do.</span>
    <button class="btn btn-sm btn-secondary" data-download-data>${icon('download', 16)}Download my data</button>
  </div>`;
}

export function bindMoveBanner() {
  /* the same file as Settings › Backup › Back up now; what to do next is a
     dialog, a toast would cut it (PRD 1.7.0, decisions 37 and 42) */
  app.querySelector('[data-download-data]')?.addEventListener('click', async () => {
    let made;
    try { made = makeBackup(); } catch (e) {
      noticeDialog('No file was made', e?.code ? e.message : 'Something went wrong while making the file. Nothing was changed.');
      return;
    }
    if ((await saveFile(made.blob, made.name).catch(() => 'failed')) !== 'handed') { noticeDialog('No file was made', 'Saving a file is not possible here.'); return; }
    noticeDialog('Your data is in a file', `It is called ${made.name}. Open ${APP_HOST}, go to Settings › Backup, press Restore a backup and choose that file.`);
  });
}

/* — onboarding — */

export function onboardingHTML() {
  return `
  <div class="screen">
    <div class="onboarding">
      <div class="brand">${markSVG({ height: 12, className: 'brand-mark' })}<div class="brand-name">STACK'D</div></div>
      <div class="onboarding-hero">
        <h1><span>Simplify.</span><span>Focus.</span><span class="accent">Achieve.</span></h1>
        <div class="onboarding-points">
          <div><span class="point-dot"></span><span>One board, nothing else on screen.</span></div>
          <div><span class="point-dot"></span><span>Drag to prioritize. Double-tap to finish.</span></div>
          <div><span class="point-dot"></span><span>Lists and kanban, side by side.</span></div>
        </div>
      </div>
      <div class="onboarding-actions">
        <button class="btn btn-primary btn-block" style="min-height:52px" data-go>Get started</button>
        ${account.availability().ok ? '<button class="btn btn-ghost btn-block" data-signin>I have an account</button>' : ''}
      </div>
    </div>
  </div>`;
}

export function bindOnboarding() {
  app.querySelectorAll('[data-go]').forEach((b) =>
    b.addEventListener('click', () => { S.onboarded = true; commit(); }));
  /* 1.7.0 (BUG-52): "I have an account" goes on to the sign-in sheet, at
     its email step; it is only drawn where accounts can be used */
  app.querySelector('[data-signin]')?.addEventListener('click', () => {
    S.onboarded = true; commit();
    openSignIn({ mode: 'signin' });
  });
}

/* — boards in the menu and the sidebar (PRD-improvements US-10) — */

function openBoard(id) { S.currentList = id; UI.screen = 'list'; commit(); }

/* "New board" asks Personal or Shared first (PRD-improvements AC-12.1) */
const newBoard = () => newBoardFlow();

/* A div that acts as a button: Enter and Space press it. */
function pressable(el, onPress) {
  if (!el) return;
  el.addEventListener('click', onPress);
  el.addEventListener('keydown', (e) => {
    if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onPress(); }
  });
}

/* Board rows: tap opens; hold (touch) or drag (mouse) moves the board up
   and down; hold longer shows the buttons that move it one step or remove
   it. Keyboard: Enter opens, Alt+↑ / Alt+↓ moves, Delete asks to remove. */
function bindBoardRows(rowSel) {
  const rows = [...app.querySelectorAll(rowSel)];
  const ids = rows.map((r) => r.dataset.id);
  /* the board lands before `ids[at]`, counted without itself; past the end = last */
  const moveTo = (id, at) => reorderList(id, ids.filter((x) => x !== id)[at] ?? null);
  const step = (id, dir) => {
    const to = ids.indexOf(id) + dir;
    if (to >= 0 && to < ids.length) moveTo(id, to);
  };
  rows.forEach((row) => {
    const id = row.dataset.id, i = ids.indexOf(id);
    const name = () => listById(id)?.name || 'board';
    let over = null, after = false, drop = null;
    const clear = () => over?.classList.remove('dropover', 'dropover-after');
    bindHold(row, {
      ghostClass: row.classList.contains('side-item') ? 'side-item' : 'lrow',
      scroller: () => row.closest('.scroll-area, .sidebar'),
      axis: 'y',
      onTap: () => openBoard(id),
      onDragMove: (ev) => {
        const target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(rowSel);
        clear();
        over = target && target !== row ? target : null;
        if (!over) return;
        const r = over.getBoundingClientRect();
        after = ev.clientY > r.top + r.height / 2;
        over.classList.add(after ? 'dropover-after' : 'dropover');
      },
      onDragEnd: () => { clear(); drop = over ? { id: over.dataset.id, after } : null; over = null; },
      onDrop: () => {
        if (!drop) return;
        const rest = ids.filter((x) => x !== id);
        moveTo(id, rest.indexOf(drop.id) + (drop.after ? 1 : 0));
        drop = null;
      },
      armButtons: () => [
        ...(i > 0 ? [{ icon: 'chevronUp', label: `Move ${name()} up`, onClick: () => step(id, -1) }] : []),
        ...(i < ids.length - 1 ? [{ icon: 'chevronDown', label: `Move ${name()} down`, onClick: () => step(id, 1) }] : []),
        { icon: 'x', label: `Remove board: ${name()}`, onClick: () => askRemoveBoard(id) },
      ],
    });
    row.addEventListener('keydown', (e) => {
      if (e.target !== row) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBoard(id); }
      else if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); step(id, -1); }
      else if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); step(id, 1); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); askRemoveBoard(id); }
    });
  });
}

/* Counts that turn amber or red when a card is due today or overdue (decision 131) */
const toneClass = (tone) => (tone ? ` due-${tone}` : '');
const toneSaid = (tone) => (tone === 'overdue' ? ', some overdue' : tone === 'today' ? ', some due today' : '');

/* — Archive & Bin entries (shared by the main menu and the sidebar) — */

const folderEntries = () => [
  { tab: 'archived', label: 'Archived', icon: 'archive', count: folderCount('archived') },
  { tab: 'deleted', label: 'Deleted', icon: 'trash', count: folderCount('deleted') },
];

/* 1.7.0 (BUG-51): buttons (role, tab stop, Enter and Space), as the board rows are */
function bindFolderLinks() {
  app.querySelectorAll('[data-open-folder]').forEach((el) =>
    pressable(el, () => openFolder(el.dataset.openFolder)));
  pressable(app.querySelector('[data-open-settings]'), () => openSettings());
  pressable(app.querySelector('[data-open-notes]'), () => openNotes());
  pressable(app.querySelector('[data-open-meetings]'), () => openMeetings());
  pressable(app.querySelector('[data-open-agenda]'), () => openAgenda());
  pressable(app.querySelector('[data-open-stats]'), () => openStats());
}

/* — mobile: the main menu (PRD-improvements US-08). Only the app name is
   anchored at the top; "Boards" is a section title like the others and
   scrolls with the list. — */

export function listsMenuHTML() {
  return `
  <div class="screen menu-screen ${UI.menuSlide ? 'slide-in' : ''}">
    <header class="page-head">
      <div class="page-title-row menu-brand-row">
        <h1 class="kicker menu-brand">Stack'd Minimalist</h1>
      </div>
    </header>
    <div class="scroll-area">
      ${invitesHTML()}
      <h2 class="menu-title">Boards</h2>
      <div class="card list-card">
        <div class="lrow ${UI.lastPage === 'all' ? 'current' : ''}" data-open-agenda role="button" tabindex="0" aria-label="All open tasks, ${openAcrossBoards().length} open${toneSaid(dueTone(openAcrossBoards()))}">
          <span class="lrow-icon">${icon('tasks', 18)}</span>
          <span class="lname">All open tasks</span>
          <span class="lcount num${toneClass(dueTone(openAcrossBoards()))}">${openAcrossBoards().length}</span>
        </div>
        ${activeLists().map((l) => `
        <div class="lrow ${l.id === S.currentList && UI.lastPage !== 'all' ? 'current' : ''}" data-id="${l.id}" role="button" tabindex="0" aria-label="${esc(l.name)}, ${openCount(l.id)} open${toneSaid(boardDueTone(l.id))}" aria-keyshortcuts="Enter Alt+ArrowUp Alt+ArrowDown Delete">
          <span class="lrow-icon">${icon('board', 18)}</span>
          <span class="lname">${esc(l.name)}</span>
          <span class="lcount num${toneClass(boardDueTone(l.id))}">${openCount(l.id)}</span>
        </div>`).join('')}
        <div class="lrow newlist" data-newlist role="button" tabindex="0">
          <span class="lrow-icon">${icon('plus', 18)}</span>
          <span class="lname">New board…</span>
        </div>
      </div>
      <h2 class="menu-title">Notes</h2>
      <div class="card list-card">
        <div class="lrow" data-open-notes role="button" tabindex="0">
          <span class="lrow-icon">${icon('note', 18)}</span>
          <span class="lname">Notes</span>
          <span class="lcount num">${activeNotes().length}</span>
        </div>
        <div class="lrow" data-open-meetings role="button" tabindex="0">
          <span class="lrow-icon">${icon('meeting', 18)}</span>
          <span class="lname">Meetings</span>
          <span class="lcount num">${activeMeetings().length}</span>
        </div>
      </div>
      <div class="card list-card">
        <div class="lrow" data-open-stats role="button" tabindex="0">
          <span class="lrow-icon">${icon('chart', 18)}</span>
          <span class="lname">Statistics</span>
          ${icon('chevronRight', 18)}
        </div>
      </div>
      <h2 class="menu-title">Archive &amp; Bin</h2>
      <div class="card list-card">
        ${folderEntries().map((f) => `
        <div class="lrow" data-open-folder="${f.tab}" role="button" tabindex="0">
          <span class="lrow-icon">${icon(f.icon, 18)}</span>
          <span class="lname">${f.label}</span>
          <span class="lcount num">${f.count}</span>
        </div>`).join('')}
      </div>
      <div class="card list-card">
        <div class="lrow" data-open-settings role="button" tabindex="0">
          <span class="lrow-icon">${icon('settings', 18)}</span>
          <span class="lname">Settings</span>
          ${dotHTML()}
          ${icon('chevronRight', 18)}
        </div>
      </div>
      <span class="hint">${esc(accountLine().sub)}</span>
    </div>
  </div>`;
}

export function bindListsMenu() {
  UI.menuSlide = false;            // the slide belongs to the render that opened the menu
  bindScrollShadow();
  bindBoardRows('.lrow[data-id]');
  pressable(app.querySelector('[data-newlist]'), newBoard);
  bindFolderLinks();
  bindInvites(app);
}

/* — mobile: bottom nav pill + FAB (hidden on the detail screen) — */

/* Tasks is All open tasks, the page the app opens on; a board is reached from
   Boards, which stays lit while one is open (PRD 1.7.0 decision 150). */
const tabOf = (screen) => (screen === 'list' ? 'lists' : screen);
export function mobileNavHTML() {
  const item = (screen, label, name) => `
    <button class="nav-item ${tabOf(UI.screen) === screen ? 'active' : ''}" data-nav="${screen}" aria-label="${label}"${tabOf(UI.screen) === screen ? ' aria-current="page"' : ''}>
      <span class="nav-icon">${icon(name, 24)}</span>
      ${screen === 'lists' && invitations().length ? '<span class="nav-dot" aria-hidden="true"></span>' : ''}
      <span class="nav-item-indicator"></span>
    </button>`;
  return `
  <nav class="bottom-nav">
    <div class="nav-pill">
      ${item('lists', invitations().length ? 'Boards, an invitation is waiting' : 'Boards', 'grid')}
      ${item('all', 'All open tasks', 'tasks')}
      ${item('notes', 'Notes', 'note')}
      ${item('folders', 'Archive & Bin', 'archive')}
    </div>
    <button class="nav-fab" data-add aria-label="Add" aria-haspopup="dialog">${icon('plus', 28)}</button>
  </nav>`;
}

export function bindMobileNav() {
  app.querySelectorAll('[data-nav]').forEach((b) =>
    b.addEventListener('click', () => {
      const target = b.dataset.nav;
      if (UI.screen === target) return;
      if (target === 'folders') { openFolder(UI.folder); return; }
      if (target === 'notes') { openNotes(); return; }
      if (target === 'all') { openAgenda(); return; }
      UI.screen = target; rerender();
    }));
  /* one "+" everywhere: it opens the Add menu (PRD-improvements US-09) */
  bindAddButton(app.querySelector('.nav-fab'));
}

/* A tap opens the Add menu; pressing and holding goes straight to Add by
   voice, with a buzz (PRD 1.7.0 decision 87). */
const HOLD_MS = 500;
export function bindAddButton(btn) {
  if (!btn) return;
  let timer = null, held = false;
  const stop = () => { clearTimeout(timer); timer = null; };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    held = false; stop();
    timer = setTimeout(() => { timer = null; held = true; buzz('LIGHT'); openVoice(); }, HOLD_MS);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, stop));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());   // no long-press menu over it
  btn.addEventListener('click', (e) => { if (held) { held = false; e.preventDefault(); return; } openAddMenu(); });
}

/* — desktop shell — */

export function desktopHTML() {
  const list = listById(S.currentList);
  if (!['detail', 'folders', 'settings', 'notes', 'note', 'meetings', 'meeting', 'all', 'stats'].includes(UI.screen)) boardKey();
  const main = UI.screen === 'detail' ? detailHTML()
    : UI.screen === 'folders' ? foldersHTML()
    : UI.screen === 'settings' ? settingsHTML()
    : UI.screen === 'notes' ? notesHTML()
    : UI.screen === 'note' ? noteDetailHTML()
    : UI.screen === 'meetings' ? meetingsHTML()
    : UI.screen === 'meeting' ? meetingHTML()
    : UI.screen === 'all' ? agendaMainHTML()
    : UI.screen === 'stats' ? statsMainHTML()
    : `
    <header class="main-head">
      <h1 class="page-title-text">${esc(list.name)}</h1>
      ${sharedChipHTML(list)}
      ${searchFieldHTML({ placeholder: 'Search tasks' })}
      ${viewbarHTML()}
      ${S.view === 'kanban' ? `<button class="btn btn-primary btn-sm" data-add>${icon('plus', 18)}Add task</button>` : ''}
    </header>
    ${S.view === 'kanban' ? kanbanHTML({ desktop: true }) : desktopTableHTML()}`;
  /* a read-only (archived / deleted) detail belongs to the Folders section */
  const inFolders = UI.screen === 'folders'
    || (UI.screen === 'detail' && taskById(UI.detailId)?.status !== 'active')
    || (UI.screen === 'note' && noteById(UI.detailId)?.status !== 'active')
    || (UI.screen === 'meeting' && meetingById(UI.detailId)?.status !== 'active');
  const onNotes = UI.screen === 'notes' || (UI.screen === 'note' && !inFolders);
  const onMeetings = UI.screen === 'meetings' || (UI.screen === 'meeting' && !inFolders);
  const onAgenda = UI.screen === 'all' || (UI.screen === 'detail' && !inFolders && UI.detailFrom === 'all');
  const onStats = UI.screen === 'stats' || (UI.screen === 'detail' && !inFolders && UI.detailFrom === 'stats');
  const onBoard = !inFolders && !onNotes && !onMeetings && !onAgenda && !onStats && UI.screen !== 'settings';
  return `
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">${markSVG({ height: 12, className: 'brand-mark' })}<div class="brand-name">STACK'D</div></div>
      <button type="button" class="side-say" data-say aria-keyshortcuts="Control+K Meta+K">${icon('mic', 16)}<span class="name">Say or type…</span><kbd aria-hidden="true">${SAY_KEYS}</kbd></button>
      ${invitations().length ? `<div class="side-invites">${invitesHTML()}</div>` : ''}
      <span class="section-title side-label">Boards</span>
      <div class="side-item side-notes ${onAgenda ? 'active' : ''}" data-open-agenda role="button" tabindex="0" aria-label="All open tasks, ${openAcrossBoards().length} open${toneSaid(dueTone(openAcrossBoards()))}">
        ${icon('tasks', 16)}
        <span class="name">All open tasks</span>
        <span class="count num${toneClass(dueTone(openAcrossBoards()))}">${openAcrossBoards().length}</span>
      </div>
      ${activeLists().map((l) => `
      <div class="side-item ${onBoard && l.id === S.currentList ? 'active' : ''}" data-id="${l.id}" role="button" tabindex="0" aria-label="${esc(l.name)}, ${openCount(l.id)} open${toneSaid(boardDueTone(l.id))}" aria-keyshortcuts="Enter Alt+ArrowUp Alt+ArrowDown Delete">
        <span class="name">${esc(l.name)}</span>
        <span class="count num${toneClass(boardDueTone(l.id))}">${openCount(l.id)}</span>
      </div>`).join('')}
      <div class="side-newlist"><button class="btn btn-secondary" data-newlist>${icon('plus', 16)}New board</button></div>
      <div class="side-item side-notes ${onNotes ? 'active' : ''}" data-open-notes role="button" tabindex="0">
        ${icon('note', 16)}
        <span class="name">Notes</span>
        <span class="count num">${activeNotes().length}</span>
      </div>
      <div class="side-item side-notes ${onMeetings ? 'active' : ''}" data-open-meetings role="button" tabindex="0">
        ${icon('meeting', 16)}
        <span class="name">Meetings</span>
        <span class="count num">${activeMeetings().length}</span>
      </div>
      <div class="side-item side-notes ${onStats ? 'active' : ''}" data-open-stats role="button" tabindex="0">
        ${icon('chart', 16)}
        <span class="name">Statistics</span>
      </div>
      <span class="section-title side-label">Archive &amp; Bin</span>
      ${folderEntries().map((f) => `
      <div class="side-item ${inFolders && UI.folder === f.tab ? 'active' : ''}" data-open-folder="${f.tab}" role="button" tabindex="0">
        ${icon(f.icon, 16)}
        <span class="name">${f.label}</span>
        <span class="count num">${f.count}</span>
      </div>`).join('')}
      <div class="side-item side-settings ${UI.screen === 'settings' ? 'active' : ''}" data-open-settings role="button" tabindex="0">
        ${icon('settings', 16)}
        <span class="name">Settings</span>
        ${dotHTML()}
      </div>
      <div class="side-user">
        <span class="who">${esc(accountLine().who)}</span>
        <span class="sub">${esc(accountLine().sub)}</span>
      </div>
    </aside>
    <main class="main">${main}</main>
  </div>`;
}

export function bindDesktop() {
  bindBoardRows('.side-item[data-id]');
  app.querySelector('[data-newlist]').addEventListener('click', newBoard);
  app.querySelector('[data-say]').addEventListener('click', () => openVoice({ typing: true }));
  bindFolderLinks();
  bindInvites(app);
  bindSharedChip(app);
  if (UI.screen === 'detail') { bindDetail(); return; }
  if (UI.screen === 'folders') { bindFolders(); return; }
  if (UI.screen === 'settings') { bindSettings(); return; }
  if (UI.screen === 'notes') { bindNotes(); return; }
  if (UI.screen === 'note') { bindNoteDetail(); return; }
  if (UI.screen === 'meetings') { bindMeetings(); return; }
  if (UI.screen === 'meeting') { bindMeeting(); return; }
  if (UI.screen === 'all') { bindAgenda(); return; }
  if (UI.screen === 'stats') { bindStats(); return; }
  bindViewbar();
  bindSearch(app);
  bindChecks();
  app.querySelector('[data-add]')?.addEventListener('click', () => openSheet());
  const qa = app.querySelector('[data-quickadd]');
  if (qa) {
    const commitAdd = () => {
      if (!qa.value.trim()) return;
      addTask({ listId: S.currentList, title: qa.value.trim(), due: null, priority: 'none', tags: [] });
    };
    qa.addEventListener('keydown', (e) => { if (e.key === 'Enter') commitAdd(); });
    app.querySelector('[data-quickadd-btn]').addEventListener('click', commitAdd);
  }
  app.querySelectorAll('.tgrid-row').forEach((row) => {
    const t = taskById(row.dataset.id);
    bindRowGestures(row, t);
    bindReorder(row, row, taskReorder(t, '.tgrid-row'));
  });
  bindKanban();
}
