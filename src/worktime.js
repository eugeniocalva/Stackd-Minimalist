/* How long work on a card took, or has taken so far (PRD 1.7.0 §19).
   Worked out from the card when it is read; store.js (stampWork) writes the
   moments. Days are calendar days: started Monday, done Tuesday, is 1 day. */

import { toISO, todayISO, daysBetween } from './dates.js';

const dayOf = (ts) => toISO(new Date(ts));
export const LONG_DAYS = 14;                 // decision 186

/** { state: 'todo' | 'doing' | 'done', started, finished, days, late }
    started, finished: 'YYYY-MM-DD' or null when not known.
    The clock starts when the card left the first lane, or on its Start date
    once that has come, whichever is first (decision 184).
    late: days after the due day, 0 when on time, null without both dates. */
export function workTime(t, today = todayISO()) {
  const finished = t.done && t.doneAt ? dayOf(t.doneAt) : null;
  const end = finished || today;
  const known = [t.startedAt ? dayOf(t.startedAt) : null, t.start || null].filter((d) => d && d <= end).sort();
  const started = known[0] || null;
  return {
    state: t.done ? 'done' : started ? 'doing' : 'todo',
    started, finished,
    days: started && (finished || !t.done) ? daysBetween(started, end) : null,
    late: finished && t.due ? Math.max(0, daysBetween(t.due, finished)) : null,
  };
}

/** Days in progress, once that is long and nothing says it is on plan: not
    while its due day is still ahead (or today). 0: nothing to mark. */
export function longInProgress(t, today = todayISO()) {
  if (t.done || t.status !== 'active' || (t.due && t.due >= today)) return 0;
  const { state, days } = workTime(t, today);
  return state === 'doing' && days >= LONG_DAYS ? days : 0;
}

export const daysText = (n) => (n === 0 ? 'Same day' : `${n} day${n === 1 ? '' : 's'}`);
