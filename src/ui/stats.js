/* Statistics (PRD 1.7.0 §19, decisions 187 to 195): what was finished this
   week, month or year, by board, how long it took, and what has been in
   progress the longest. No goals, no streaks. The numbers: src/stats.js. */

import { S, UI, isDesktop, activeLists, listById, taskById, me, rerender } from '../store.js';
import { statistics, PERIODS } from '../stats.js';
import { daysText } from '../worktime.js';
import { fmtDate } from '../dates.js';
import { esc, app } from '../util.js';
import { icon } from './icons.js';
import { pageTitleHTML, bindPageTitle, bindScrollShadow } from './board.js';

const TITLE = 'Statistics';
const view = { period: 'week', boardId: null };   // until the app is closed

export function openStats() {
  UI.screen = 'stats'; UI.sortMenu = false; UI.detailId = null;
  rerender();
}

const BEFORE = { week: 'the week before', month: 'the month before', year: 'the year before' };
const THIS = { week: 'this week', month: 'this month', year: 'this year' };
const shared = () => activeLists().some((l) => l.share);

function barHTML() {
  const name = view.boardId ? listById(view.boardId).name : 'All boards';
  const item = (id, label) => `<button role="menuitemradio" aria-checked="${view.boardId === id}" data-stats-board="${id || ''}" class="${view.boardId === id ? 'active' : ''}">${esc(label)}</button>`;
  return `
      <div class="viewbar st-head">
        <div class="segmented" role="group" aria-label="Period">
          ${PERIODS.map(([v, l]) => `<button class="seg ${view.period === v ? 'active' : ''}" data-stats-period="${v}" aria-pressed="${view.period === v}">${l}</button>`).join('')}
        </div>
        <span class="sortwrap">
          <button class="sortbtn ${view.boardId ? 'on' : ''}" data-stats-boardbtn aria-haspopup="menu" aria-expanded="${!!UI.sortMenu}" aria-label="Boards: ${esc(name)}"><span class="chip-text">${esc(name)}</span>${icon('chevronDown', 14)}</button>
          ${UI.sortMenu ? `<div class="sortmenu st-menu" role="menu">${item(null, 'All boards')}${activeLists().map((l) => item(l.id, l.name)).join('')}</div>` : ''}
        </span>
      </div>`;
}

/* bars across: one measure, one colour; the longest is the full width */
const rowsHTML = (rows, label) => {
  const max = Math.max(...rows.map((r) => r.n), 1);
  return `<ul class="st-rows" aria-label="${label}">${rows.map((r) => `
          <li><span class="st-name">${esc(r.name)}</span><span class="st-track" aria-hidden="true">${r.n ? `<span style="width:${(100 * r.n) / max}%"></span>` : ''}</span><span class="st-n num">${r.n}</span></li>`).join('')}</ul>`;
};

function completedHTML(s) {
  const max = Math.max(...s.buckets.map((b) => b.n));
  const top = s.buckets.findIndex((b) => b.n === max);
  const under = [
    s.previous === null ? '' : `${s.previous} ${BEFORE[view.period]}`,
    s.onTime === null ? '' : `${s.onTime}% on time`,
  ].filter(Boolean).join(' · ');
  return `
      <section class="card st-card">
        <h2>Completed</h2>
        <p class="st-big num">${s.completed}</p>
        <p class="st-sub">${under || (s.completed ? THIS[view.period] : `Nothing finished ${THIS[view.period]} yet`)}</p>
        ${max ? `
        <div class="st-cols" role="img" aria-label="${s.buckets.map((b) => `${b.said} ${b.n}`).join(', ')}">
          ${s.buckets.map((b, i) => `
          <div class="st-col ${i === top ? 'is-top' : ''}">
            <span class="st-plot">${b.n ? `<span class="st-val num">${b.n}</span><span class="st-bar" style="height:${(100 * b.n) / max}%"></span>` : ''}</span>
            <span class="st-lab">${b.label}</span>
          </div>`).join('')}
        </div>` : ''}
      </section>`;
}

function boardsHTML(s) {
  if (view.boardId || !s.boards.length) return '';
  const rows = s.boards.slice(0, 6).map((x) => ({ name: x.list.name, n: x.n }));
  const rest = s.boards.slice(6).reduce((n, x) => n + x.n, 0);
  if (rest) rows.push({ name: 'Other boards', n: rest });
  return `
      <section class="card st-card">
        <h2>By board</h2>
        <p class="st-sub">Completed ${THIS[view.period]}</p>
        ${rowsHTML(rows, 'Completed by board')}
      </section>`;
}

function timeHTML(s) {
  if (!s.completed) return '';
  const t = s.time;
  const had = t ? `${t.n} of ${s.completed} ${s.completed === 1 ? 'task' : 'tasks'} had a start.` : '';
  const in_ = (n) => (n === 0 ? 'the day they were started' : `within ${daysText(n)} of starting`);
  const said = !t ? '' : t.n === 1 ? had
    : t.most === null ? `Half were done ${in_(t.half)}. ${had}`
    : t.half === t.most ? `85% were done ${in_(t.most)}. ${had}`
    : `Half were done ${in_(t.half)}, and 85% within ${daysText(t.most)}. ${had}`;
  return `
      <section class="card st-card">
        <h2>Time to finish</h2>
        ${t ? `
        <p class="st-big">${daysText(t.half)}</p>
        <p class="st-sub">${said}</p>
        ${rowsHTML(t.groups.map((g) => ({ name: g.label, n: g.n })), 'Tasks by time to finish')}`
        : '<p class="st-sub">Move a card out of the first column when you begin it, or give it a Start date. Then you see here how long tasks take.</p>'}
      </section>`;
}

function longestHTML(s) {
  if (!s.longest.length) return '';
  return `
      <section class="card st-card">
        <h2>In progress the longest</h2>
        <div class="st-long">
          ${s.longest.map(({ task: t, days }) => `
          <button type="button" data-stats-open="${t.id}"><span class="st-what"><span class="st-title">${esc(t.title)}</span>${view.boardId ? '' : `<span class="st-where">${esc(listById(t.listId)?.name || '')}</span>`}</span><span class="st-n num">${daysText(days)}</span></button>`).join('')}
        </div>
      </section>`;
}

function bodyHTML() {
  if (view.boardId && listById(view.boardId)?.status !== 'active') view.boardId = null;   // deleted or archived meanwhile
  const s = statistics({ tasks: S.tasks, lists: S.lists, me: me(), period: view.period, boardId: view.boardId });
  const notes = [
    s.since ? `Counts tasks finished since ${fmtDate(s.since)}. Older ones have no finish date.` : 'Counts tasks you finish from now on. Older ones have no finish date.',
    shared() ? 'On shared boards, only the tasks you finish.' : '',
  ].filter(Boolean).join(' ');
  return { bar: barHTML(), body: `
    <div class="st-grid">${completedHTML(s)}${timeHTML(s)}${boardsHTML(s)}${longestHTML(s)}</div>
    <p class="hint st-note">${esc(notes)}</p>` };
}

/** The phone's screen. */
export function statsHTML() {
  const { bar, body } = bodyHTML();
  return `
  <div class="screen">
    <header class="page-head">
      <div class="page-title-row">${pageTitleHTML(TITLE)}</div>
      ${bar}
    </header>
    <div class="scroll-area">${body}</div>
  </div>`;
}

/** The main column on a wide screen. */
export function statsMainHTML() {
  const { bar, body } = bodyHTML();
  return `
    <header class="main-head">
      <h1 class="page-title-text">${TITLE}</h1>
      <span class="main-head-gap"></span>
      ${bar}
    </header>
    <div class="st-wide">${body}</div>`;
}

export function bindStats() {
  if (!isDesktop.matches) { bindPageTitle(); bindScrollShadow(); }
  app.querySelectorAll('[data-stats-period]').forEach((b) => b.addEventListener('click', () => { view.period = b.dataset.statsPeriod; UI.sortMenu = false; rerender(); }));
  app.querySelector('[data-stats-boardbtn]').addEventListener('click', (e) => { e.stopPropagation(); UI.sortMenu = !UI.sortMenu; rerender(); });
  app.querySelectorAll('[data-stats-board]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation(); view.boardId = b.dataset.statsBoard || null; UI.sortMenu = false; rerender();
  }));
  app.querySelectorAll('[data-stats-open]').forEach((b) => b.addEventListener('click', () => {
    if (!taskById(b.dataset.statsOpen)) return;
    UI.detailId = b.dataset.statsOpen; UI.detailFrom = 'stats'; UI.screen = 'detail'; UI.sortMenu = false;
    rerender();
  }));
}
