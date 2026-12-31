/* Checks for the numbers on the Statistics page (src/stats.js, PRD 1.7.0
   part J) — `npm run check`. */
import assert from 'node:assert/strict';
import { statistics, completions, periodOf } from '../src/stats.js';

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
