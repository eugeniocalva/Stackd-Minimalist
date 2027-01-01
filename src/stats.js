/* The numbers on the Statistics page (PRD 1.7.0 §19, decisions 187 to 194),
   worked out from the cards on this device; nothing is stored or sent.

   Counted: finished cards that say when, archived ones too, and every
   completion of a repeating card. Deleted cards, and those on a deleted
   board, are not. On a shared board, only what I finished. */

import { toISO, todayISO, addDays, addMonths, daysBetween } from './dates.js';
import { workTime } from './worktime.js';

export const PERIODS = [['week', 'Week'], ['month', 'Month'], ['year', 'Year']];
const dayOf = (ts) => toISO(new Date(ts));
const weekday = (iso) => (new Date(`${iso}T12:00:00`).getDay() + 6) % 7;   // Monday is 0

/** { start, end, before, buckets: [{ label, said, from, to }] }, all days
    inclusive. before: the first day of the period before. */
export function periodOf(period, today = todayISO()) {
  const [y, m] = today.split('-');
  if (period === 'week') {
    const start = addDays(today, -weekday(today));
    const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    return { start, end: addDays(start, 6), before: addDays(start, -7), buckets: names.map((n, i) => ({ label: n.slice(0, 3), said: n, from: addDays(start, i), to: addDays(start, i) })) };
  }
  if (period === 'month') {
    const start = `${y}-${m}-01`, end = addDays(addMonths(start, 1), -1), last = Number(end.slice(8));
    const day = (d) => `${y}-${m}-${String(d).padStart(2, '0')}`;
    return { start, end, before: addMonths(start, -1), buckets: [[1, 7], [8, 14], [15, 21], [22, last]].map(([a, b]) => ({ label: `${a}–${b}`, said: `${a} to ${b}`, from: day(a), to: day(b) })) };
  }
  const start = `${y}-01-01`;
  return {
    start, end: `${y}-12-31`, before: addMonths(start, -12),
    buckets: Array.from({ length: 12 }, (_, i) => {
      const from = addMonths(start, i);
      const name = new Date(`${from}T12:00:00`).toLocaleDateString('en-US', { month: 'long' });
      return { label: name.slice(0, 3), said: name, from, to: addDays(addMonths(start, i + 1), -1) };
    }),
  };
}

/* — moving through time (decision 200), as Stack'd Finance's Analytics does —
   What the page shows: { type: 'week' | 'month' | 'year', on } with any day
   of that period, or null for the current one, which goes on with the
   calendar; or { type: 'custom', start, end }. */

const monthName = (iso, month = 'short') => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month });
const lastOfMonth = (iso) => addDays(addMonths(`${iso.slice(0, 7)}-01`, 1), -1);
/** How many whole calendar months a range is, or 0. */
const wholeMonths = (start, end) => (start.endsWith('-01') && end === lastOfMonth(end)
  ? (end.slice(0, 4) - start.slice(0, 4)) * 12 + (end.slice(5, 7) - start.slice(5, 7)) + 1 : 0);

const dayMonth = (iso, format) => (format === 'mdy' ? `${monthName(iso)} ${+iso.slice(8)}` : `${+iso.slice(8)} ${monthName(iso)}`);
/** "28 Dec – 3 Jan 2027", "9 – 23 Oct 2026", "Oct 9 – 23, 2026", "7 Nov 2026". */
function rangeLabel(a, b, format) {
  const ya = a.slice(0, 4), yb = b.slice(0, 4), mdy = format === 'mdy', year = mdy ? `, ${yb}` : ` ${yb}`;
  if (a === b) return dayMonth(a, format) + year;
  if (ya !== yb && daysBetween(a, b) > 31) return `${dayMonth(a, format)}${mdy ? `, ${ya}` : ` ${ya}`} – ${dayMonth(b, format)}${year}`;
  if (a.slice(0, 7) === b.slice(0, 7)) return mdy ? `${monthName(a)} ${+a.slice(8)} – ${+b.slice(8)}${year}` : `${+a.slice(8)} – ${+b.slice(8)} ${monthName(b)}${year}`;
  return `${dayMonth(a, format)} – ${dayMonth(b, format)}${year}`;
}
export function periodLabel(type, { start, end }, format = 'dmy') {
  return type === 'year' ? start.slice(0, 4) : type === 'month' ? `${monthName(start, 'long')} ${start.slice(0, 4)}` : rangeLabel(start, end, format);
}

/** Any span of days, with its bars: one per day up to 31 days, per week
    (Monday to Sunday) up to three months, per month up to three years, then
    per year. Of many bars only some are labelled. */
export function customPeriod(a, b) {
  const [start, end] = a <= b ? [a, b] : [b, a];
  const n = daysBetween(start, end) + 1, months = wholeMonths(start, end);
  const unit = n <= 31 ? 'day' : n <= 93 ? 'week' : n <= 1096 ? 'month' : 'year';
  const buckets = [];
  for (let from = start; from <= end;) {
    const last = unit === 'day' ? from : unit === 'week' ? addDays(from, 6 - weekday(from)) : unit === 'month' ? lastOfMonth(from) : `${from.slice(0, 4)}-12-31`;
    const to = last < end ? last : end;
    buckets.push({
      label: unit === 'day' ? String(+from.slice(8)) : unit === 'week' ? dayMonth(from) : unit === 'month' ? monthName(from) : from.slice(0, 4),
      said: unit === 'month' ? `${monthName(from, 'long')} ${from.slice(0, 4)}` : unit === 'year' ? from.slice(0, 4) : rangeLabel(from, to),
      from, to,
    });
    from = addDays(to, 1);
  }
  const every = Math.ceil(buckets.length / (unit === 'week' ? 5 : 12));
  buckets.forEach((x, i) => { if (i % every) x.label = ''; });
  return { start, end, before: months ? addMonths(start, -months) : addDays(start, -n), buckets };
}

export const spanOf = (view, today = todayISO()) => (view.type === 'custom' ? customPeriod(view.start, view.end) : periodOf(view.type, view.on || today));

/** One period back (-1) or on (1); null where that would be all in the
    future, where nothing can be finished yet. */
export function stepView(view, dir, today = todayISO()) {
  const { start, end } = spanOf(view, today);
  if (view.type === 'custom') {
    const n = daysBetween(start, end) + 1, months = wholeMonths(start, end);
    const from = months ? addMonths(start, dir * months) : addDays(start, dir * n);
    if (from > today) return null;
    return { type: 'custom', start: from, end: months ? addDays(addMonths(from, months), -1) : addDays(from, n - 1) };
  }
  const on = view.type === 'week' ? addDays(start, 7 * dir) : addMonths(start, view.type === 'month' ? dir : 12 * dir);
  return on > today ? null : onView(view.type, on, today);
}
/** The week, month or year a day is in; the current one stays current. */
export function onView(type, day, today = todayISO()) {
  const p = periodOf(type, day);
  return { type, on: p.start <= today && today <= p.end ? null : p.start };
}

/** Every completion: { day, listId, days, late }. days: null without a start; late: null without a due date. */
export function completions({ tasks, lists, me = null }) {
  const boards = new Map(lists.filter((l) => l.status !== 'deleted').map((l) => [l.id, l]));
  /* On a shared board, only what says it was me. On a board of one's own,
     everything but a card somebody else finished on a shared board before it
     came here; signed out, nobody can be told apart */
  const mine = (t, by) => (boards.get(t.listId).share ? !!me && by === me : !by || !me || by === me);
  const out = [];
  for (const t of tasks) {
    if (t.status === 'deleted' || !boards.has(t.listId)) continue;
    if (t.done && t.doneAt && mine(t, t.doneBy)) {
      const w = workTime(t);
      out.push({ day: w.finished, listId: t.listId, days: w.days, late: w.late });
    }
    for (const c of t.completions || []) if (mine(t, c.by)) out.push({ day: dayOf(c.at), listId: t.listId, days: null, late: null });
  }
  return out;
}

/** The smallest number of days within which this share of them was done. */
const within = (sorted, share) => sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)];
export const GROUPS = [['Same day', 0, 0], ['1–3 days', 1, 3], ['4–7 days', 4, 7], ['Longer', 8, Infinity]];

/** boardId: one board, or null for all of them. span: from spanOf(), else the current `period`. */
export function statistics({ tasks, lists, me = null, period = 'week', span = null, boardId = null, today = todayISO() }) {
  const p = span || periodOf(period, today);
  const every = completions({ tasks, lists, me });
  const all = boardId ? every.filter((c) => c.listId === boardId) : every;
  const now = all.filter((c) => c.day >= p.start && c.day <= p.end);
  const since = every.reduce((min, c) => (min === null || c.day < min ? c.day : min), null);
  const dated = now.filter((c) => c.late !== null);
  const timed = now.map((c) => c.days).filter((d) => d !== null).sort((a, b) => a - b);

  const live = new Set(lists.filter((l) => l.status === 'active' && (!boardId || l.id === boardId)).map((l) => l.id));
  const longest = tasks
    .filter((t) => t.status === 'active' && !t.done && live.has(t.listId))
    .map((t) => ({ task: t, ...workTime(t, today) }))
    .filter((x) => x.state === 'doing' && x.days > 0)
    .sort((a, b) => b.days - a.days || a.task.order - b.task.order)
    .slice(0, 5).map(({ task, days }) => ({ task, days }));

  return {
    ...p, since,
    completed: now.length,
    /* null when nothing was recorded yet back then: "0 the week before" would not be true */
    previous: since && since < p.start ? all.filter((c) => c.day >= p.before && c.day < p.start).length : null,
    onTime: dated.length ? Math.round((100 * dated.filter((c) => c.late === 0).length) / dated.length) : null,
    buckets: p.buckets.map((b) => ({ ...b, n: now.filter((c) => c.day >= b.from && c.day <= b.to).length })),
    boards: lists.map((l) => ({ list: l, n: now.filter((c) => c.listId === l.id).length })).filter((x) => x.n).sort((a, b) => b.n - a.n),
    time: timed.length ? {
      n: timed.length, half: within(timed, 0.5),
      most: timed.length >= 5 ? within(timed, 0.85) : null,   // of fewer, "85%" says nothing
      groups: GROUPS.map(([label, a, b]) => ({ label, n: timed.filter((d) => d >= a && d <= b).length })),
    } : null,
    longest,
  };
}
