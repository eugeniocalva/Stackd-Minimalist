/* Statistics (PRD 1.7.0 §19, decisions 187 to 195): what was finished this
   week, month or year, by board, how long it took, and what has been in
   progress the longest. No goals, no streaks. The numbers: src/stats.js. */

import { S, UI, isDesktop, activeLists, listById, taskById, me, rerender } from '../store.js';
import { statistics, spanOf, stepView, periodLabel } from '../stats.js';
import { daysText } from '../worktime.js';
import { fmtDate, todayISO, daysBetween } from '../dates.js';
import { esc, app } from '../util.js';
import { icon } from './icons.js';
import { pageTitleHTML, bindPageTitle, bindScrollShadow } from './board.js';
import { openPeriodSheet } from './periodsheet.js';

const TITLE = 'Statistics';
/* until the app is closed; on a new start, this week of all boards */
let view = { type: 'week', on: null };            // src/stats.js, "moving through time"
let boardId = null;

export function openStats() {
  UI.screen = 'stats'; UI.sortMenu = false; UI.detailId = null;
  rerender();
}

const BEFORE = { week: 'the week before', month: 'the month before', year: 'the year before' };
const shared = () => activeLists().some((l) => l.share);
const label = (v) => periodLabel(v.type, spanOf(v), S.dateFormat);
const isNow = (span, today = todayISO()) => span.start <= today && today <= span.end;
/** "this week", "in November 2026", "9 – 23 Oct 2026": inside a sentence. */
const when = (span) => (view.type !== 'custom' && isNow(span) ? `this ${view.type}` : ['month', 'year'].includes(view.type) ? `in ${label(view)}` : label(view));

/* ‹ December 2026 ›, as in Stack'd Finance: the arrows go one period back or
   on, the name opens the sheet with the others */
function periodHTML() {
  const back = stepView(view, -1), on = stepView(view, 1), now = isNow(spanOf(view));
  const arrow = (dir, to, name) => `<button type="button" class="st-arrow" data-stats-step="${dir}" ${to ? `aria-label="${name}: ${esc(label(to))}"` : `disabled aria-label="${name}"`}>${icon(dir < 0 ? 'chevronLeft' : 'chevronRight', 20)}</button>`;
  return `
      <div class="st-period">
        ${arrow(-1, back, 'Previous')}
        <button type="button" class="st-pill num" data-stats-pick aria-haspopup="dialog" aria-label="Change the period: ${esc(label(view))}"><span aria-live="polite">${esc(label(view))}</span></button>
        ${arrow(1, on, 'Next')}
      </div>
      ${now ? '' : `<button type="button" class="st-now" data-stats-now>${icon('undo', 14)}${view.type === 'custom' ? 'This week' : `This ${view.type}`}</button>`}`;
}

function boardHTML() {
  const name = boardId ? listById(boardId).name : 'All boards';
  const item = (id, text) => `<button role="menuitemradio" aria-checked="${boardId === id}" data-stats-board="${id || ''}" class="${boardId === id ? 'active' : ''}">${esc(text)}</button>`;
  return `
        <span class="sortwrap st-boards">
          <button class="sortbtn ${boardId ? 'on' : ''}" data-stats-boardbtn aria-haspopup="menu" aria-expanded="${!!UI.sortMenu}" aria-label="Boards: ${esc(name)}"><span class="chip-text">${esc(name)}</span>${icon('chevronDown', 14)}</button>
          ${UI.sortMenu ? `<div class="sortmenu st-menu" role="menu">${item(null, 'All boards')}${activeLists().map((l) => item(l.id, l.name)).join('')}</div>` : ''}
        </span>`;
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
    s.previous === null ? '' : `${s.previous} ${BEFORE[view.type] || `the ${daysText(daysBetween(s.start, s.end) + 1)} before`}`,
    s.onTime === null ? '' : `${s.onTime}% on time`,
  ].filter(Boolean).join(' · ');
  return `
      <section class="card st-card">
        <h2>Completed</h2>
        <p class="st-big num">${s.completed}</p>
        <p class="st-sub">${esc(!s.completed && (!s.since || s.end < s.since) && !isNow(s) ? 'Nothing was recorded yet back then'
    : under || (s.completed ? when(s) : isNow(s) ? `Nothing finished ${when(s)} yet` : 'Nothing finished'))}</p>
        ${max ? `
        <div class="st-cols ${s.buckets.length > 14 ? 'is-many' : ''}" role="img" aria-label="${s.buckets.map((b) => `${b.said} ${b.n}`).join(', ')}">
          ${s.buckets.map((b, i) => `
          <div class="st-col ${i === top ? 'is-top' : ''}">
            <span class="st-plot">${b.n ? `<span class="st-val num">${b.n}</span><span class="st-bar" style="height:${(100 * b.n) / max}%"></span>` : ''}</span>
            <span class="st-lab">${b.label}</span>
          </div>`).join('')}
        </div>` : ''}
      </section>`;
}

function boardsHTML(s) {
  if (boardId || !s.boards.length) return '';
  const rows = s.boards.slice(0, 6).map((x) => ({ name: x.list.name, n: x.n }));
  const rest = s.boards.slice(6).reduce((n, x) => n + x.n, 0);
  if (rest) rows.push({ name: 'Other boards', n: rest });
  return `
      <section class="card st-card">
        <h2>By board</h2>
        <p class="st-sub">Completed ${esc(when(s))}</p>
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
  if (!s.longest.length || !isNow(s)) return '';      // it is about today, not about a month gone by
  return `
      <section class="card st-card">
        <h2>In progress the longest</h2>
        <div class="st-long">
          ${s.longest.map(({ task: t, days }) => `
          <button type="button" data-stats-open="${t.id}"><span class="st-what"><span class="st-title">${esc(t.title)}</span>${boardId ? '' : `<span class="st-where">${esc(listById(t.listId)?.name || '')}</span>`}</span><span class="st-n num">${daysText(days)}</span></button>`).join('')}
        </div>
      </section>`;
}

function bodyHTML() {
  if (boardId && listById(boardId)?.status !== 'active') boardId = null;   // deleted or archived meanwhile
  const s = statistics({ tasks: S.tasks, lists: S.lists, me: me(), span: spanOf(view), boardId });
  const notes = [
    s.since ? `Counts tasks finished since ${fmtDate(s.since)}. Older ones have no finish date.` : 'Counts tasks you finish from now on. Older ones have no finish date.',
    shared() ? 'On shared boards, only the tasks you finish.' : '',
  ].filter(Boolean).join(' ');
  return { period: periodHTML(), boards: boardHTML(), body: `
    <div class="st-grid">${completedHTML(s)}${timeHTML(s)}${boardsHTML(s)}${longestHTML(s)}</div>
    <p class="hint st-note">${esc(notes)}</p>` };
}

/** The phone's screen. */
export function statsHTML() {
  const { period, boards, body } = bodyHTML();
  return `
  <div class="screen">
    <header class="page-head">
      <div class="page-title-row">${pageTitleHTML(TITLE)}${boards}</div>
      <div class="st-when">${period}</div>
    </header>
    <div class="scroll-area">${body}</div>
  </div>`;
}

/** The main column on a wide screen. */
export function statsMainHTML() {
  const { period, boards, body } = bodyHTML();
  return `
    <header class="main-head">
      <h1 class="page-title-text">${TITLE}</h1>
      <span class="main-head-gap"></span>
      <div class="st-when">${period}</div>
      ${boards}
    </header>
    <div class="st-wide">${body}</div>`;
}

export function bindStats() {
  if (!isDesktop.matches) { bindPageTitle(); bindScrollShadow(); }
  const show = (next, focus) => {
    if (!next) return;
    view = next; UI.sortMenu = false; rerender();
    const area = app.querySelector('.scroll-area, .main'); if (area) area.scrollTop = 0;
    if (focus) (app.querySelector(`${focus}:not([disabled])`) || app.querySelector('[data-stats-pick]'))?.focus({ preventScroll: true });
  };
  app.querySelectorAll('[data-stats-step]').forEach((b) => b.addEventListener('click', () => show(stepView(view, Number(b.dataset.statsStep)), `[data-stats-step="${b.dataset.statsStep}"]`)));
  app.querySelector('[data-stats-now]')?.addEventListener('click', () => show({ type: view.type === 'custom' ? 'week' : view.type, on: null }, '[data-stats-pick]'));
  app.querySelector('[data-stats-pick]').addEventListener('click', () => openPeriodSheet({ view, format: S.dateFormat, onPick: (v) => show(v, '[data-stats-pick]') }));
  app.querySelector('[data-stats-boardbtn]').addEventListener('click', (e) => { e.stopPropagation(); UI.sortMenu = !UI.sortMenu; rerender(); });
  app.querySelectorAll('[data-stats-board]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation(); boardId = b.dataset.statsBoard || null; UI.sortMenu = false; rerender();
  }));
  app.querySelectorAll('[data-stats-open]').forEach((b) => b.addEventListener('click', () => {
    if (!taskById(b.dataset.statsOpen)) return;
    UI.detailId = b.dataset.statsOpen; UI.detailFrom = 'stats'; UI.screen = 'detail'; UI.sortMenu = false;
    rerender();
  }));
}
