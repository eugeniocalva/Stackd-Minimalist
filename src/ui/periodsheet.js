/* The sheet behind the period's name on Statistics (PRD 1.7.0 decision 200),
   as in Stack'd Finance: Week, Month or Year over a grid that opens where
   you are, where a tap applies and closes; and "Custom range…", a calendar
   where you tap the first day, then the last. Days to come are off: nothing
   can be finished there yet. */

import { periodOf, spanOf, onView, periodLabel, PERIODS } from '../stats.js';
import { todayISO, addDays, addMonths, monthGrid, fmtMonth, daysBetween } from '../dates.js';
import { daysText } from '../worktime.js';
import { esc } from '../util.js';
import { icon } from './icons.js';
import { overlay } from './primitives.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const first = (iso) => `${iso.slice(0, 7)}-01`;
const long = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

export function openPeriodSheet({ view, format, onPick }) {
  const today = todayISO(), shown = spanOf(view, today);
  const anchor = shown.start <= today && today <= shown.end ? today : shown.start;
  let step = 'grid', unit = view.type === 'custom' ? 'month' : view.type;
  let at = first(anchor);                                   // the month or year the grid is on
  let lastYear = Math.max(+today.slice(0, 4), +anchor.slice(0, 4));
  let a = view.type === 'custom' ? shown.start : null, b = view.type === 'custom' ? shown.end : null;
  const opener = document.activeElement;
  const { ov, close } = overlay('<div class="sheet period-sheet" role="dialog" aria-modal="true" aria-labelledby="ps-title"></div>', { onClose: () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); } });
  const sheet = ov.firstElementChild;
  const pick = (v) => { close(); onPick(v); };

  const cell = (type, day, text, said) => {
    const p = periodOf(type, day), on = view.type === type && p.start === shown.start, now = p.start <= today && today <= p.end;
    return `<button type="button" class="ps-cell ${on ? 'is-on' : ''} ${now ? 'is-now' : ''}" data-pick="${p.start}" aria-pressed="${on}" ${now ? 'aria-current="date"' : ''} ${said ? `aria-label="${esc(said)}"` : ''} ${p.start > today ? 'disabled' : ''}>${esc(text)}</button>`;
  };
  function grid() {
    if (unit === 'year') {
      return { title: `${lastYear - 11} – ${lastYear}`, prev: 'Earlier years', next: 'Later years', end: `${lastYear + 1}-01-01`,
        cells: Array.from({ length: 12 }, (_, i) => lastYear - 11 + i).map((y) => cell('year', `${y}-01-01`, String(y))).join('') };
    }
    if (unit === 'month') {
      const y = at.slice(0, 4);
      return { title: y, prev: 'Previous year', next: 'Next year', end: `${+y + 1}-01-01`,
        cells: MONTHS.map((m, i) => { const d = `${y}-${String(i + 1).padStart(2, '0')}-01`; return cell('month', d, m, periodLabel('month', { start: d })); }).join('') };
    }
    const weeks = [], last = addDays(addMonths(at, 1), -1);
    for (let p = periodOf('week', at); p.start <= last; p = periodOf('week', addDays(p.end, 1))) weeks.push(p);
    return { title: fmtMonth(+at.slice(0, 4), +at.slice(5, 7) - 1), prev: 'Previous month', next: 'Next month', end: addMonths(at, 1),
      cells: weeks.map((p) => cell('week', p.start, periodLabel('week', p, format).replace(/,? \d{4}$/, ''), periodLabel('week', p, format))).join('') };
  }
  const head = (title, back) => `
    <div class="sheet-handle"></div>
    <div class="sheet-head">
      ${back ? `<button type="button" class="icon-btn" data-k="back" aria-label="Back">${icon('chevronLeft')}</button>` : ''}
      <span class="section-title" id="ps-title">${title}</span>
      <button type="button" class="icon-btn" data-k="close" aria-label="Close">${icon('x')}</button>
    </div>`;
  const nav = (title, prev, next, off) => `
    <div class="cal-nav">
      <button type="button" class="cal-btn" data-k="prev" aria-label="${prev}">${icon('chevronLeft', 18)}</button>
      <span class="cal-title" aria-live="polite">${esc(title)}</span>
      <button type="button" class="cal-btn" data-k="next" aria-label="${next}" ${off ? 'disabled' : ''}>${icon('chevronRight', 18)}</button>
    </div>`;

  function gridHTML() {
    const g = grid();
    return `${head('Period')}
    <div class="segmented ps-units" role="group" aria-label="Period">
      ${PERIODS.map(([v, l]) => `<button type="button" class="seg ${unit === v ? 'active' : ''}" data-k="unit-${v}" data-unit="${v}" aria-pressed="${unit === v}">${l}</button>`).join('')}
    </div>
    ${nav(g.title, g.prev, g.next, g.end > today)}
    <div class="ps-grid is-${unit}">${g.cells}</div>
    <button type="button" class="ps-custom" data-k="custom"><span>Custom range…</span>${icon('chevronRight', 18)}</button>`;
  }
  function calendarHTML() {
    const lo = a && b && b < a ? b : a, hi = a && b && b < a ? a : b;
    const days = monthGrid(+at.slice(0, 4), +at.slice(5, 7) - 1).map((c) => {
      if (!c.inMonth) return '<span aria-hidden="true"></span>';
      const end = c.iso === lo || c.iso === hi;
      const cls = ['cal-day', c.iso === today && 'today', end && 'sel', lo && hi && c.iso > lo && c.iso < hi && 'in-range'].filter(Boolean).join(' ');
      const said = long(c.iso) + (c.iso === lo ? ', first day' : c.iso === hi ? ', last day' : '');
      return `<button type="button" class="${cls}" data-day="${c.iso}" data-k="d${c.iso}" aria-pressed="${end}" aria-label="${said}" ${c.iso > today ? 'disabled' : ''}>${c.day}</button>`;
    }).join('');
    const status = !a ? 'Tap the first day' : !b ? 'Now tap the last day' : `${periodLabel('custom', { start: lo, end: hi }, format)} · ${daysText(daysBetween(lo, hi) + 1)}`;
    return `${head('Custom range', true)}
    ${nav(fmtMonth(+at.slice(0, 4), +at.slice(5, 7) - 1), 'Previous month', 'Next month', addMonths(at, 1) > today)}
    <div class="cal">
      <div class="cal-grid" aria-hidden="true">${WEEKDAYS.map((w) => `<span class="cal-wd">${w}</span>`).join('')}</div>
      <div class="cal-grid">${days}</div>
    </div>
    <p class="hint ps-status" role="status">${esc(status)}</p>
    <div class="dialog-actions"><button type="button" class="btn btn-primary" data-k="done" ${a ? '' : 'disabled'}>Done</button></div>`;
  }
  function paint(key) {
    sheet.innerHTML = step === 'grid' ? gridHTML() : calendarHTML();
    (sheet.querySelector(`[data-k="${key}"]:not([disabled])`) || sheet.querySelector('.is-on, .cal-day.sel') || sheet.querySelector('[data-k="close"]')).focus({ preventScroll: true });
  }
  sheet.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    const k = t.dataset.k;
    if (t.dataset.pick) return pick(onView(unit, t.dataset.pick, today));
    if (t.dataset.unit) { unit = t.dataset.unit; return paint(k); }
    if (t.dataset.day) { if (!a || b) { a = t.dataset.day; b = null; } else b = t.dataset.day; return paint(k); }
    if (k === 'close') return close();
    if (k === 'custom') { step = 'custom'; if (a) at = first(a); return paint(); }
    if (k === 'back') { step = 'grid'; return paint('custom'); }
    if (k === 'done') return pick({ type: 'custom', start: !b || a < b ? a : b, end: !b || a > b ? a : b });
    const dir = k === 'next' ? 1 : -1;
    if (step === 'grid' && unit === 'year') lastYear += 12 * dir; else at = addMonths(at, step === 'grid' && unit === 'month' ? 12 * dir : dir);
    return paint(k);
  });
  paint();
}
