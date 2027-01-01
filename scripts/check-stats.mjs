/* Checks for the numbers on the Statistics page (src/stats.js, PRD 1.7.0
   part J) — `npm run check`. */
import assert from 'node:assert/strict';
import { statistics, completions, periodOf, customPeriod, spanOf, stepView, onView, periodLabel } from '../src/stats.js';

const T = '2026-12-31';                      // a Thursday
const at = (iso, h = 12) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, h).getTime(); };
const lists = [
  { id: 'work', name: 'Work', status: 'active' }, { id: 'home', name: 'Home', status: 'active' },
  { id: 'old', name: 'Old', status: 'archived' }, { id: 'gone', name: 'Gone', status: 'deleted' },
  { id: 'fam', name: 'Family', status: 'active', share: { role: 'owner' } },
];
let n = 0;
const card = (o) => ({ id: `t${++n}`, listId: 'work', status: 'active', done: false, start: null, due: null, startedAt: null, doneAt: null, order: n, ...o });
const done = (day, o = {}) => card({ done: true, doneAt: at(day), ...o });
const stats = (tasks, o = {}) => statistics({ tasks, lists, today: T, ...o });

/* periods */
const span = (p, today) => { const x = periodOf(p, today); return [x.start, x.end, x.before, x.buckets.length]; };
assert.deepEqual(span('week', T), ['2026-12-28', '2027-01-03', '2026-12-21', 7], 'Monday to Sunday, across the year');
assert.deepEqual(span('week', '2027-01-03'), ['2026-12-28', '2027-01-03', '2026-12-21', 7], 'Sunday closes the week');
assert.deepEqual(span('month', '2027-02-10'), ['2027-02-01', '2027-02-28', '2027-01-01', 4]);
assert.deepEqual(span('month', '2028-02-29'), ['2028-02-01', '2028-02-29', '2028-01-01', 4], 'a leap year');
assert.deepEqual(span('year', T), ['2026-01-01', '2026-12-31', '2025-01-01', 12]);
for (const p of ['week', 'month', 'year']) for (const d of [T, '2027-03-28', '2028-02-29']) {
  const x = periodOf(p, d);
  assert.deepEqual([x.buckets[0].from, x.buckets.at(-1).to], [x.start, x.end], `${p} ${d}: the bars cover the period`);
  x.buckets.slice(1).forEach((b, i) => assert.equal((at(b.from) - at(x.buckets[i].to)) > 0 && b.from > x.buckets[i].to, true));
}

/* moving through time (decision 200) */
const W = { type: 'week', on: null }, M = { type: 'month', on: null };
assert.deepEqual([stepView(W, 1, T), stepView(M, 1, T), stepView({ type: 'year', on: null }, 1, T)], [null, null, null], 'not into the future');
assert.deepEqual(stepView(W, -1, T), { type: 'week', on: '2026-12-21' });
assert.deepEqual(stepView({ type: 'week', on: '2026-12-21' }, 1, T), W, 'back at the current week, it is the current week again');
let m = M; for (let i = 0; i < 14; i++) m = stepView(m, -1, '2027-03-31');
assert.deepEqual(m, { type: 'month', on: '2026-01-01' }, 'from the 31st, no month is skipped');
assert.deepEqual(onView('month', '2026-12-05', T), M); assert.deepEqual(onView('year', '2024-06-01', T), { type: 'year', on: '2024-01-01' });
assert.equal(spanOf(W, '2027-01-04').start, '2027-01-04', 'this week goes on with the calendar');
const C = (start, end) => ({ type: 'custom', start, end });
assert.deepEqual(stepView(C('2026-12-01', '2026-12-10'), -1, T), C('2026-11-21', '2026-11-30'), 'a range by its own length');
assert.deepEqual(stepView(C('2026-10-01', '2026-11-30'), -1, T), C('2026-08-01', '2026-09-30'), 'whole months by whole months');
assert.deepEqual([stepView(C('2026-10-01', '2026-11-30'), 1, T), stepView(C('2026-12-20', '2026-12-31'), 1, T)], [C('2026-12-01', '2027-01-31'), null]);
for (const [a, b, n] of [['2026-12-01', '2026-12-31', 31], ['2026-12-31', '2026-12-31', 1], ['2026-10-01', '2026-12-31', 14], ['2026-01-01', '2026-12-31', 12], ['2024-02-10', '2026-12-31', 35], ['2020-06-01', '2026-12-31', 7], ['2026-12-10', '2026-12-01', 10]]) {
  const x = customPeriod(a, b);
  assert.deepEqual([x.buckets.length, x.buckets[0].from, x.buckets.at(-1).to], [n, x.start, x.end], `${a} to ${b}`);
  x.buckets.slice(1).forEach((k, i) => assert.equal(at(k.from) - at(x.buckets[i].to) > 0 && k.from <= k.to, true));
}
assert.equal(customPeriod('2026-10-01', '2026-11-30').before, '2026-08-01');
const L = (t, a, b, f) => periodLabel(t, { start: a, end: b }, f);
assert.deepEqual([L('week', '2026-12-28', '2027-01-03'), L('week', '2026-12-21', '2026-12-27'), L('week', '2026-12-21', '2026-12-27', 'mdy'), L('month', '2026-11-01'), L('year', '2026-01-01'), L('custom', '2026-11-07', '2026-11-07'), L('custom', '2025-11-07', '2026-02-01')],
  ['28 Dec – 3 Jan 2027', '21 – 27 Dec 2026', 'Dec 21 – 27, 2026', 'November 2026', '2026', '7 Nov 2026', '7 Nov 2025 – 1 Feb 2026']);
{
  const tasks = [done('2026-12-22'), done('2026-12-23'), done('2026-12-16'), done('2026-12-30')];
  const x = stats(tasks, { span: spanOf({ type: 'week', on: '2026-12-21' }, T) });
  assert.deepEqual([x.completed, x.previous, x.buckets.map((b) => b.n).join('')], [2, 1, '0110000'], 'a week gone by');
  assert.equal(stats(tasks, { span: customPeriod('2026-12-16', '2026-12-30') }).completed, 4);
}

/* nothing yet */
let s = stats([card({}), card({ done: true })]);
assert.deepEqual([s.completed, s.previous, s.onTime, s.since, s.time, s.boards, s.longest], [0, null, null, null, null, [], []], 'a card finished before the dates were kept is not counted');

/* what counts */
s = stats([
  done('2026-12-28'), done('2026-12-31', { listId: 'home' }), done('2026-12-30', { listId: 'old' }), done('2026-12-30', { status: 'archived' }),
  done('2026-12-30', { status: 'deleted' }), done('2026-12-30', { listId: 'gone' }), done('2026-12-30', { listId: 'nowhere' }),
  done('2026-12-27'), done('2026-12-21'), done('2026-12-20'),
]);
assert.deepEqual([s.completed, s.previous, s.since], [4, 2, '2026-12-20'], 'archived ones count, deleted ones do not');
assert.deepEqual(s.buckets.map((b) => b.n), [1, 0, 2, 1, 0, 0, 0]);
assert.deepEqual(s.boards.map((b) => [b.list.name, b.n]), [['Work', 2], ['Home', 1], ['Old', 1]]);
assert.equal(s.buckets.reduce((a, b) => a + b.n, 0), s.completed);
s = stats([done('2026-12-28'), done('2026-12-31')]);
assert.equal(s.previous, null, 'no history for the week before: nothing is claimed about it');
s = stats([done('2026-12-28'), done('2026-12-31', { listId: 'home' })], { boardId: 'home' });
assert.deepEqual([s.completed, s.boards.length], [1, 1], 'one board');

/* a repeating card: one per completion, no time, not in "on time" */
s = stats([card({ due: '2027-01-01', recur: 'daily', startedAt: at('2026-12-31'), completions: [{ at: at('2026-12-29') }, { at: at('2026-12-30') }, { at: at('2026-12-01') }] })]);
assert.deepEqual([s.completed, s.onTime, s.time], [2, null, null]);

/* shared boards: only mine */
const fam = [done('2026-12-30', { listId: 'fam', doneBy: 'me' }), done('2026-12-30', { listId: 'fam', doneBy: 'you' }), done('2026-12-30', { listId: 'fam' }),
  card({ listId: 'fam', completions: [{ at: at('2026-12-30'), by: 'me' }, { at: at('2026-12-30'), by: 'you' }] })];
assert.equal(completions({ tasks: fam, lists, me: 'me' }).length, 2);
assert.equal(completions({ tasks: fam, lists, me: null }).length, 0, 'signed out, nobody is me');
/* finished by somebody else on a shared board, then brought onto a board of one's own */
const brought = [done('2026-12-30', { doneBy: 'you' }), done('2026-12-30', { doneBy: 'me' }), done('2026-12-30'), card({ completions: [{ at: at('2026-12-30'), by: 'you' }, { at: at('2026-12-30') }] })];
assert.equal(completions({ tasks: brought, lists, me: 'me' }).length, 3, "theirs is not mine");
assert.equal(completions({ tasks: brought, lists, me: null }).length, 5, 'signed out, they cannot be told apart');

/* on time, by the due day */
s = stats([done('2026-12-29', { due: '2026-12-29' }), done('2026-12-29', { due: '2026-12-28' }), done('2026-12-29', { due: '2027-02-01' }), done('2026-12-29')]);
assert.equal(s.onTime, 67, 'two of the three with a due date');

/* time to finish */
const took = (days) => done('2026-12-30', { startedAt: at('2026-12-30') - days * 86400000 });
s = stats([0, 0, 1, 2, 3, 3, 5, 7, 8, 30].map(took).concat(done('2026-12-30')));
assert.deepEqual([s.completed, s.time.n, s.time.half, s.time.most], [11, 10, 3, 8]);
assert.deepEqual(s.time.groups.map((g) => g.n), [2, 4, 2, 2]);
s = stats([4, 1].map(took));
assert.deepEqual([s.time.half, s.time.most], [1, null], 'too few for 85%');

/* in progress the longest */
s = stats([
  card({ id: 'a', startedAt: at('2026-12-23') }), card({ id: 'b', startedAt: at('2026-12-10'), listId: 'home' }), card({ id: 'c', start: '2026-12-01' }),
  card({ id: 'd' }), card({ id: 'e', startedAt: at('2026-11-01'), listId: 'old' }), card({ id: 'f', startedAt: at('2026-11-01'), status: 'archived' }), card({ id: 'g', startedAt: at(T) }),
]);
assert.deepEqual(s.longest.map((x) => [x.task.id, x.days]), [['c', 30], ['b', 21], ['a', 8]]);

/* 5,000 cards stay quick */
const many = Array.from({ length: 5000 }, (_, i) => done('2026-12-30', { startedAt: at('2026-12-20'), listId: i % 2 ? 'work' : 'home' }));
const t0 = performance.now(); assert.equal(stats(many, { period: 'year' }).completed, 5000);
assert.ok(performance.now() - t0 < 1500, 'a year of 5,000 cards');

console.log('check-stats: all assertions passed');
