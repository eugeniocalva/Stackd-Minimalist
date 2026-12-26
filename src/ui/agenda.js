/* All open tasks (PRD 1.7.0 part G, decisions 117 to 125): one list of the
   open cards of every board, under the day each is due, as Stack'd
   Finance lists transactions by day. The first row of Boards in the menu
   and in the sidebar opens it.

   - A small header per day ("Today · Fri 26 Dec", the number of cards on
     the right) above a card of rows; "Overdue" first and "No date" last.
     Today always shows; with nothing due it says so.
   - The Sort button switches Soonest first / Latest first, as a board's.
   - A row: title, then its board, its time (its date in Overdue), repeat,
     priority and labels. A tap opens the card, and Back comes here; the
     circle completes it, with Undo. */

import {
  S, UI, isDesktop, AGENDA_SORTS, agendaGroups, openAcrossBoards, setAgendaSort, listById, taskById,
  toggleDone, commit, rerender,
} from '../store.js';
import { daysFrom, getDefaultDateFormat, isOverdue } from '../dates.js';
import { esc, app } from '../util.js';
import { icon } from './icons.js';
import { toast } from './primitives.js';
import { completeTask } from './actions.js';
import { pageTitleHTML, bindPageTitle, priorityTagHTML, descMarkHTML, checkLabel, bindScrollShadow } from './board.js';

const TITLE = 'All open tasks';
const PAGE = 200;            // rows drawn at first; "Show more" adds as many again
let shown = PAGE;

export function openAgenda() {
  UI.screen = 'all'; UI.sortMenu = false; shown = PAGE;
  commit();
}

/* — labels — */

const parse = (iso) => new Date(`${iso}T00:00:00`);
/** 'Mon 29 Dec' (or 'Mon Dec 29' for month-first dates), with the year when the list spans years. */
function shortDate(iso, withYear) {
  const d = parse(iso);
  const wd = d.toLocaleDateString('en-US', { weekday: 'short' });
  const mon = d.toLocaleDateString('en-US', { month: 'short' });
  const day = d.getDate(), y = withYear ? ` ${d.getFullYear()}` : '';
  return getDefaultDateFormat() === 'dmy' ? `${wd} ${day} ${mon}${y}` : `${wd} ${mon} ${day}${y}`;
}
function headLabel(g, today, withYear) {
  if (g.key === 'overdue') return 'Overdue';
  if (g.key === 'nodate') return 'No date';
  const date = shortDate(g.date, withYear);
  if (g.key === 'today') return `Today · ${date}`;
  if (g.date === daysFrom(1)) return `Tomorrow · ${date}`;
  return date;
}

/* — markup — */

function metaHTML(t, g, withYear) {
  const list = listById(t.listId);
  const bits = [`<span class="ag-board">${icon('board', 12)}${esc(list?.name || '')}</span>`];
  if (g.key === 'overdue') bits.push(`<span class="ag-when ag-late">${esc(shortDate(t.due, withYear))}${t.dueTime ? ` ${esc(t.dueTime)}` : ''}</span>`);
  else if (t.dueTime) bits.push(`<span class="ag-when ${g.key === 'today' && isOverdue(t.due, t.dueTime) ? 'ag-late' : ''}">${esc(t.dueTime)}</span>`);
  if (t.recur !== 'none') bits.push(`<span class="ag-when" aria-label="Repeats ${esc(t.recur)}">${icon('repeat', 11)}</span>`);
  bits.push(priorityTagHTML(t));
  t.tags.forEach((tag) => bits.push(`<span class="tag">#${esc(tag)}</span>`));
  bits.push(descMarkHTML(t));
  return `<div class="t-meta">${bits.join('')}</div>`;
}

const rowHTML = (t, g, withYear) => `
  <div class="row trow ag-row" data-agenda-id="${t.id}" role="button" tabindex="0" aria-label="${esc(t.title)}, ${esc(listById(t.listId)?.name || '')}">
    <input type="checkbox" class="check" data-agenda-check="${t.id}" aria-label="${esc(checkLabel(t))}">
    <div class="t-main">
      <span class="t-title">${esc(t.title)}</span>
      ${metaHTML(t, g, withYear)}
    </div>
  </div>`;

function listHTML() {
  const today = daysFrom(0);
  const groups = agendaGroups({ today });
  const years = new Set(groups.flatMap((g) => g.tasks.map((t) => t.due?.slice(0, 4)).filter(Boolean)).concat(groups.filter((g) => g.date).map((g) => g.date.slice(0, 4))));
  const withYear = years.size > 1;
  let left = shown, hidden = 0;
  const parts = groups.map((g) => {
    const take = g.tasks.slice(0, Math.max(0, left));
    left -= take.length; hidden += g.tasks.length - take.length;
    if (!take.length && g.key !== 'today') return '';
    return `
    <section class="ag-group" aria-label="${esc(headLabel(g, today, withYear))}, ${g.tasks.length} open">
      <h2 class="ag-head ${g.key === 'overdue' ? 'ag-head-late' : ''}"><span>${esc(headLabel(g, today, withYear))}</span><span class="ag-n num">${g.tasks.length}</span></h2>
      ${take.length ? `<div class="card list-card">${take.map((t) => rowHTML(t, g, withYear)).join('')}</div>`
        : '<p class="ag-empty">Nothing due today</p>'}
    </section>`;
  }).join('');
  return parts + (hidden ? `<button type="button" class="showmore" data-agenda-more>Show ${Math.min(hidden, PAGE)} more<span class="hint"> · ${hidden} not shown</span></button>` : '');
}

function sortHTML() {
  const label = AGENDA_SORTS.find(([v]) => v === S.agendaSort)?.[1] || 'Sort';
  return `
    <span class="sortwrap">
      <button class="sortbtn on" data-agenda-sortbtn aria-haspopup="menu" aria-expanded="${!!UI.sortMenu}">${icon('sort')}${esc(label)}</button>
      ${UI.sortMenu ? `
      <div class="sortmenu" role="menu">
        ${AGENDA_SORTS.map(([v, l]) => `<button role="menuitemradio" aria-checked="${S.agendaSort === v}" data-agenda-sort="${v}" class="${S.agendaSort === v ? 'active' : ''}">${l}</button>`).join('')}
      </div>` : ''}
    </span>`;
}

/** The phone's screen. */
export function agendaHTML() {
  return `
  <div class="screen">
    <header class="page-head">
      <div class="page-title-row">
        ${pageTitleHTML(TITLE)}
        <span class="head-right"><span class="kicker">${openAcrossBoards().length} open</span></span>
      </div>
      <div class="viewbar"><span></span>${sortHTML()}</div>
    </header>
    <div class="scroll-area ag-list">${listHTML()}</div>
  </div>`;
}

/** The main column on a wide screen. */
export function agendaMainHTML() {
  return `
    <header class="main-head">
      <h1 class="page-title-text">${TITLE}</h1>
      <span class="kicker">${openAcrossBoards().length} open</span>
      <span class="main-head-gap"></span>
      ${sortHTML()}
    </header>
    <div class="ag-list ag-list-wide">${listHTML()}</div>`;
}

/* — behaviour — */

/** Done with Undo; a repeating card moves to its next date (with its own Undo). */
function complete(id, row) {
  const t = taskById(id); if (!t) return;
  if (t.recur !== 'none' && t.due) { completeTask(id, row); return; }
  row?.classList.add('done');
  setTimeout(() => {
    toggleDone(id);
    toast(`Done: “${t.title}”`, { action: { label: 'Undo', onClick: () => { if (taskById(id)?.done) toggleDone(id); } } });
  }, 250);
}

function open(id) {
  if (!taskById(id)) return;
  UI.detailId = id; UI.detailFrom = 'all'; UI.screen = 'detail'; UI.sortMenu = false;
  rerender();
}

export function bindAgenda() {
  if (!isDesktop.matches) { bindPageTitle(); bindScrollShadow(); }
  app.querySelector('[data-agenda-sortbtn]')?.addEventListener('click', (e) => {
    e.stopPropagation(); UI.sortMenu = !UI.sortMenu; rerender();
  });
  app.querySelectorAll('[data-agenda-sort]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation(); UI.sortMenu = false; setAgendaSort(b.dataset.agendaSort); rerender();
  }));
  app.querySelector('[data-agenda-more]')?.addEventListener('click', () => { shown += PAGE; rerender(); });
  app.querySelectorAll('[data-agenda-check]').forEach((c) => {
    c.addEventListener('click', (e) => e.stopPropagation());
    c.addEventListener('pointerdown', (e) => e.stopPropagation());
    c.addEventListener('change', () => complete(c.dataset.agendaCheck, c.closest('.ag-row')));
  });
  app.querySelectorAll('[data-agenda-id]').forEach((row) => {
    row.addEventListener('click', () => open(row.dataset.agendaId));
    row.addEventListener('keydown', (e) => {
      if (e.target === row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(row.dataset.agendaId); }
    });
  });
}
