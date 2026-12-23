/* Spoken dates, times, repeats and reminders (PRD 1.7.0 §14.4, decision
   75). Each reader looks at the words from position i and returns
   { end, value } (end is the index after the last word it used) or null.
   Words are already lower case, without punctuation. Pure: today comes in
   as an argument. */

import { addDays, addMonths, toISO } from '../dates.js';

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y, m) => new Date(y, m, 0).getDate();
const weekdayOf = (isoDate) => new Date(`${isoDate}T00:00:00`).getDay();

export const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_SHORT = { jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50 };
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth',
  'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth'];
const ORD_TENS = { twentieth: 20, thirtieth: 30 };

/** A number said as digits or words, cardinal or ordinal: "5", "5th",
    "five", "fifth", "twenty one", "twenty-first", "a"/"an" (one). */
export function number(w, i, { ordinal = 'any', allowA = false } = {}) {
  const x = w[i];
  if (x === undefined) return null;
  let m = /^(\d{1,4})(st|nd|rd|th)?$/.exec(x);
  if (m) {
    if (ordinal === 'yes' && !m[2]) return null;
    return { end: i + 1, value: Number(m[1]), ordinal: !!m[2] };
  }
  if (allowA && (x === 'a' || x === 'an')) return { end: i + 1, value: 1, ordinal: false };
  const card = ONES.indexOf(x), ord = ORD.indexOf(x);
  if (x in TENS) {
    const n = w[i + 1];
    const c2 = ONES.indexOf(n), o2 = ORD.indexOf(n);
    if (c2 >= 1 && c2 <= 9 && ordinal !== 'yes') return { end: i + 2, value: TENS[x] + c2, ordinal: false };
    if (o2 >= 1 && o2 <= 9 && ordinal !== 'no') return { end: i + 2, value: TENS[x] + o2, ordinal: true };
    return ordinal === 'yes' ? null : { end: i + 1, value: TENS[x], ordinal: false };
  }
  if (x in ORD_TENS && ordinal !== 'no') return { end: i + 1, value: ORD_TENS[x], ordinal: true };
  if (card >= 0 && ordinal !== 'yes') return { end: i + 1, value: card, ordinal: false };
  if (ord >= 1 && ordinal !== 'no') return { end: i + 1, value: ord, ordinal: true };
  return null;
}

const monthAt = (w, i) => {
  const x = w[i];
  if (!x) return null;
  const full = MONTHS.indexOf(x);
  if (full >= 0) return full + 1;
  return MONTH_SHORT[x] || null;
};
/* full names only ("sun" and "sat" are words); "friday's" is not a day */
const weekdayAt = (w, i) => {
  const x = w[i];
  if (!x) return null;
  const full = WEEKDAYS.indexOf(x);
  return full >= 0 ? full : null;
};

/* How "next Friday" is read. 'coming': the first Friday after today.
   'following': the Friday of next week. Asked of the owner (§14.11). */
export const NEXT_WEEKDAY = 'coming';

/** The coming weekday: today counts when sameDay is true. */
function upcoming(today, day, { sameDay = false } = {}) {
  let n = (day - weekdayOf(today) + 7) % 7;
  if (n === 0 && !sameDay) n = 7;
  return addDays(today, n);
}

/** A calendar day given without a year: this year, or next year once it has passed. */
function dayInYear(today, m, d, y = null) {
  const [ty] = today.split('-').map(Number);
  if (d < 1 || d > 31 || m < 1 || m > 12) return null;
  if (y) return d <= daysIn(y, m) ? iso(y, m, d) : null;
  if (d > daysIn(2028, m)) return null;                       // 31 April, 30 February: no such day
  /* the next time that day comes: 29 February waits for a leap year */
  for (let year = ty; year < ty + 9; year++) {
    if (d <= daysIn(year, m) && iso(year, m, d) >= today) return iso(year, m, d);
  }
  return null;
}

/** "the 5th": this month, or next month once it has passed. */
/* "the 31st" said in November is 31 December: the first month from now
   that has that day and where it has not passed */
function dayInMonth(today, d) {
  if (d < 1 || d > 31) return null;
  let [y, m] = today.split('-').map(Number);
  for (let k = 0; k < 13; k++) {
    if (d <= daysIn(y, m) && iso(y, m, d) >= today) return iso(y, m, d);
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return null;
}

const UNITS = { day: 'd', days: 'd', week: 'w', weeks: 'w', month: 'm', months: 'm', year: 'y', years: 'y' };
const shift = (today, n, u) => (u === 'd' ? addDays(today, n) : u === 'w' ? addDays(today, 7 * n) : u === 'm' ? addMonths(today, n) : addMonths(today, 12 * n));

/** A date at w[i] → { end, value: 'YYYY-MM-DD' } */
export function date(w, i, today) {
  const x = w[i], y = w[i + 1];
  if (x === 'today' || x === 'tonight') return { end: i + 1, value: today };
  if (x === 'tomorrow') return { end: i + 1, value: addDays(today, 1) };
  if (x === 'the' && y === 'day' && w[i + 2] === 'after' && w[i + 3] === 'tomorrow') return { end: i + 4, value: addDays(today, 2) };
  if (x === 'day' && y === 'after' && w[i + 2] === 'tomorrow') return { end: i + 3, value: addDays(today, 2) };
  if (x === 'this' && (y === 'weekend' || y === 'saturday')) return { end: i + 2, value: upcoming(today, 6, { sameDay: true }) };
  if (x === 'next' || x === 'this') {
    const wd = weekdayAt(w, i + 1);
    if (wd !== null) {
      if (x === 'this') return { end: i + 2, value: upcoming(today, wd, { sameDay: true }) };
      if (NEXT_WEEKDAY === 'coming') return { end: i + 2, value: upcoming(today, wd) };
      const nextMonday = addDays(today, 7 - ((weekdayOf(today) + 6) % 7));     // weeks start on Monday
      return { end: i + 2, value: addDays(nextMonday, (wd + 6) % 7) };
    }
    if (x === 'next' && y in UNITS && UNITS[y] !== 'd') return { end: i + 2, value: shift(today, 1, UNITS[y]) };
    if (x === 'next' && y === 'weekend') return { end: i + 2, value: addDays(upcoming(today, 6, { sameDay: true }), 7) };
  }
  if (x === 'in') {
    const n = number(w, i + 1, { ordinal: 'no', allowA: true });
    if (n && w[n.end] in UNITS) return { end: n.end + 1, value: shift(today, n.value, UNITS[w[n.end]]) };
    if (w[i + 1] === 'a' && w[i + 2] === 'couple' && w[i + 3] === 'of' && w[i + 4] in UNITS) return { end: i + 5, value: shift(today, 2, UNITS[w[i + 4]]) };
  }
  if (x === 'weekend') return { end: i + 1, value: upcoming(today, 6, { sameDay: true }) };
  const wd = weekdayAt(w, i);
  if (wd !== null) return { end: i + 1, value: upcoming(today, wd, { sameDay: true }) };
  /* December 5, December 5th, Dec 5 2027 */
  const mo = monthAt(w, i);
  if (mo && !(x === 'may' && !number(w, i + 1))) {
    const d = number(w, i + 1);
    if (d && d.value >= 1 && d.value <= 31) {
      const yr = /^\d{4}$/.test(w[d.end] || '') ? Number(w[d.end]) : null;
      const v = dayInYear(today, mo, d.value, yr);
      if (v) return { end: d.end + (yr ? 1 : 0), value: v };
    }
  }
  /* the 5th, the 5th of December, 5 December, 5th December 2027 */
  const at = x === 'the' ? i + 1 : i;
  const d = number(w, at, { ordinal: x === 'the' ? 'any' : 'any' });
  if (d && d.value >= 1 && d.value <= 31) {
    const k = w[d.end] === 'of' ? d.end + 1 : d.end;
    const m2 = monthAt(w, k);
    if (m2) {
      const yr = /^\d{4}$/.test(w[k + 1] || '') ? Number(w[k + 1]) : null;
      const v = dayInYear(today, m2, d.value, yr);
      if (v) return { end: k + 1 + (yr ? 1 : 0), value: v };
    }
    if (d.ordinal) return { end: d.end, value: dayInMonth(today, d.value) };   // "the 5th", "5th" alone
  }
  return null;
}

/** A time at w[i] ("3 pm", "3:30", "15:30", "noon", "half past 3",
    "9 in the morning", "3 o clock") → { end, value: 'HH:MM' } */
export function time(w, i) {
  const x = w[i];
  if (x === 'noon' || x === 'midday') return { end: i + 1, value: '12:00' };
  if (x === 'midnight') return { end: i + 1, value: '00:00' };
  let h = null, min = 0, end = i;
  const half = x === 'half' && w[i + 1] === 'past' ? 30 : x === 'quarter' && w[i + 1] === 'past' ? 15 : x === 'quarter' && w[i + 1] === 'to' ? -15 : null;
  if (half !== null) {
    const n = number(w, i + 2, { ordinal: 'no' });
    if (!n || n.value < 1 || n.value > 12) return null;
    h = half < 0 ? n.value - 1 : n.value; min = half < 0 ? 45 : half; end = n.end;
  } else {
    const m = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/.exec(x || '');
    if (m) {
      h = Number(m[1]); min = m[2] ? Number(m[2]) : 0; end = i + 1;
      if (m[3]) w = [...w.slice(0, end), m[3], ...w.slice(end)];
    } else {
      const n = number(w, i, { ordinal: 'no' });
      if (!n || n.value < 1 || n.value > 12) return null;
      h = n.value; end = n.end;
      const mm = number(w, end, { ordinal: 'no' });                  // "three thirty"
      if (mm && mm.value >= 10 && mm.value < 60 && w[end] !== 'a') { min = mm.value; end = mm.end; }
      else if (w[end] === 'oh' && number(w, end + 1, { ordinal: 'no' })) { const z = number(w, end + 1, { ordinal: 'no' }); min = z.value; end = z.end; }
    }
  }
  if (h === null || h > 23 || min > 59) return null;
  let mer = null;
  if (w[end] === 'o' && w[end + 1] === 'clock') end += 2;
  else if (w[end] === 'oclock') end += 1;
  if (w[end] === 'am' || w[end] === 'pm') { mer = w[end]; end += 1; }
  else if ((w[end] === 'a' || w[end] === 'p') && w[end + 1] === 'm') { mer = `${w[end]}m`; end += 2; }   // "p.m." without its dots
  if (!mer && w[end] === 'in' && w[end + 1] === 'the' && ['morning', 'afternoon', 'evening'].includes(w[end + 2])) { mer = w[end + 2] === 'morning' ? 'am' : 'pm'; end += 3; }
  else if (!mer && w[end] === 'at' && w[end + 1] === 'night') { mer = 'pm'; end += 2; }
  else if (!mer && w[end] === 'tonight') { mer = 'pm'; end += 1; }
  if (mer === 'pm' && h < 12) h += 12;
  if (mer === 'am' && h === 12) h = 0;
  /* no am or pm, an hour from 1 to 12: from 7 to 11 is the morning, 12 is
     noon, from 1 to 6 is the afternoon (asked of the owner, §14.11) */
  if (!mer && h >= 1 && h <= 6 && !/^\d{2}:/.test(x || '')) h += 12;
  return { end, value: `${pad(h)}:${pad(min)}` };
}

/** Repeating: "every day", "daily", "every week", "every Monday",
    "every month", "monthly", "every year", "yearly", "annually"
    → { end, value: { recur, due? } } */
export function repeat(w, i, today) {
  const x = w[i], y = w[i + 1];
  const simple = { daily: 'daily', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly', annually: 'yearly' };
  if (x in simple) return { end: i + 1, value: { recur: simple[x] } };
  if (x === 'every' || x === 'each') {
    if (y === 'day' || y === 'morning' || y === 'evening' || y === 'night') return { end: i + 2, value: { recur: 'daily' } };
    if (y === 'week') return { end: i + 2, value: { recur: 'weekly' } };
    if (y === 'month') return { end: i + 2, value: { recur: 'monthly' } };
    if (y === 'year') return { end: i + 2, value: { recur: 'yearly' } };
    const wd = weekdayAt(w, i + 1);
    if (wd !== null) return { end: i + 2, value: { recur: 'weekly', due: upcoming(today, wd, { sameDay: true }) } };
    const at = y === 'the' ? i + 2 : i + 1;
    const d = number(w, at, { ordinal: 'yes' });
    if (d && d.value >= 1 && d.value <= 31) return { end: d.end, value: { recur: 'monthly', due: dayInMonth(today, d.value) } };
  }
  return null;
}

/** Reminders, as the schedule sheet offers them (store.REMINDER_OPTIONS):
    at the time it is due, 10 minutes, 1 hour, 1 day or 2 days before.
    Called after "remind me" (and the task's name, for changes). */
export function reminder(w, i) {
  const x = w[i], y = w[i + 1];
  if ((x === 'at' && y === 'the' && w[i + 2] === 'time') || (x === 'on' && y === 'time')) return { end: x === 'at' ? i + 3 : i + 2, value: 0 };
  if (x === 'when' && (y === 'its' || y === 'it') ) {
    const k = y === 'it' && w[i + 2] === 'is' ? i + 3 : i + 2;
    if (w[k] === 'due') return { end: k + 1, value: 0 };
  }
  if ((x === 'the' || x === 'a' || x === 'one') && y === 'day' && w[i + 2] === 'before') return { end: i + 3, value: 1440 };
  if (x === 'two' && y === 'days' && w[i + 2] === 'before') return { end: i + 3, value: 2880 };
  const n = number(w, i, { ordinal: 'no', allowA: true });
  if (n) {
    const u = w[n.end], b = w[n.end + 1];
    if (b === 'before' || b === 'earlier') {
      const minutes = /^minutes?$/.test(u) ? n.value : /^hours?$/.test(u) ? n.value * 60 : /^days?$/.test(u) ? n.value * 1440 : null;
      if ([10, 60, 1440, 2880].includes(minutes)) return { end: n.end + 2, value: minutes };
      if (minutes !== null) return { end: n.end + 2, value: null, unsupported: true };
    }
  }
  return null;
}

/** Today's date for the reader; the tests pass their own. */
export const todayOf = (d = new Date()) => toISO(d);
