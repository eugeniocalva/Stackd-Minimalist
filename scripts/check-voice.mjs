/* Add by voice, reading the sentence (src/voice/, PRD 1.7.0 §14.4 and
   §14.5): every sentence in scripts/voice-cases.mjs must become what it
   says, plus the name matcher and the date readers on their own. */
import assert from 'node:assert/strict';
import { parse } from '../src/voice/parse.js';
import { score, findName, norm } from '../src/voice/match.js';
import { date, time, reminder, repeat } from '../src/voice/when.js';
import { CTX, CASES, CHANGE_CASES } from './voice-cases.mjs';
import { read, changesFor } from '../src/voice/command.js';

/** The result in the shape the cases use. */
export function view(r) {
  const name = (x) => (x ? x.name : null);
  return {
    ...r,
    board: name(r.board), lane: name(r.lane), priority: name(r.priority),
    labels: r.labels?.map((l) => l.name + (l.isNew ? '*' : '')),
  };
}

let n = 0;
for (const [, sentence, want] of CASES) {
  const got = view(read(sentence, CTX));   // the change reader must leave every adding sentence alone
  for (const [k, v] of Object.entries(want)) {
    assert.deepEqual(got[k] ?? (Array.isArray(v) ? [] : null), v, `"${sentence}" → ${k}: ${JSON.stringify(got[k])}, wanted ${JSON.stringify(v)}`);
  }
  n += 1;
}

/* changes and deletes (phase 12) */
const RAW = {
  due: (due, time) => (due ? `${due}${time ? ` ${time}` : ''}` : ''), priority: (p) => p, recur: (r) => r, reminder: (m) => String(m),
  tags: (t) => t.join(' '), lane: (l, lane) => CTX.lists.find((x) => x.id === l).lanes.find((x) => x.id === lane)?.name,
  where: (l, lane) => { const b = CTX.lists.find((x) => x.id === l); return `${b.name} · ${b.lanes.find((x) => x.id === lane)?.name}`; },
};
export function changeView(r) {
  const item = r.target?.item || null;
  const lines = item && r.kind === 'change' ? changesFor(item, r, CTX, RAW) : [];
  return { ...r, item: item?.name ?? null, choices: r.target?.choices?.map((c) => c.name) ?? [], lines: Object.fromEntries(lines.map((l) => [l.field, l.to])), needsDate: lines.some((l) => l.needsDate) };
}
let m = 0;
for (const [, sentence, want] of CHANGE_CASES) {
  const got = changeView(read(sentence, CTX));
  for (const [k, v] of Object.entries(want)) {
    if (k === 'lines') { for (const [f, to] of Object.entries(v)) assert.equal(got.lines[f], to, `"${sentence}" → ${f}: ${JSON.stringify(got.lines)}`); continue; }
    assert.deepEqual(got[k], v, `"${sentence}" → ${k}: ${JSON.stringify(got[k])}, wanted ${JSON.stringify(v)}`);
  }
  m += 1;
}

/* names */
assert.equal(norm("Stack'd  Work!"), 'stackd work');
assert.equal(score('Work', 'work'), 1);
assert.ok(score('wrk', 'Work') >= 0.8 && score('works', 'Work') >= 0.8 && score('stacked', "Stack'd") >= 0.8);
assert.equal(score('work', 'Home'), 0);
assert.equal(score('hi', 'High'), 0, 'a short name must be nearly exact');
assert.deepEqual(findName('call ana', [{ name: 'Call Ana' }, { name: 'Call Anna' }]).best, { name: 'Call Ana' }, 'an exact name wins over a close one');
assert.equal(findName('call ana', [{ name: 'Call Anna' }, { name: 'Call Ann' }]).best, null, 'two close ones: both offered');

/* dates on their own, from Sunday 29 November 2026 */
const T = '2026-11-29';
const d = (s) => date(s.split(' '), 0, T)?.value ?? null;
assert.equal(d('friday'), '2026-12-04');
assert.equal(d('sunday'), '2026-11-29', 'the day itself, said on that day, is today');
assert.equal(d('next sunday'), '2026-12-06');
assert.equal(d('the 29th'), '2026-11-29');
assert.equal(d('the 28th'), '2026-12-28', 'a day of the month that has passed: next month');
assert.equal(d('the 31st'), '2026-12-31');
assert.equal(d('november 1'), '2027-11-01', 'a date that has passed: next year');
assert.equal(d('february 29'), '2028-02-29', 'the next 29 February');
assert.equal(d('april 31'), null, 'no such day');
assert.equal(d('may'), null, '"may" alone is not a month');
assert.equal(d('the twenty first'), '2026-12-21');
const t = (s) => time(s.split(' '), 0)?.value ?? null;
assert.equal(t('12 am'), '00:00'); assert.equal(t('12 pm'), '12:00'); assert.equal(t('quarter to 5'), '16:45');
assert.equal(t('7'), '07:00'); assert.equal(t('6'), '18:00'); assert.equal(t('25'), null);
assert.equal(reminder('3 hours before'.split(' '), 0).unsupported, true);
assert.deepEqual(repeat('every 31st'.split(' '), 0, T).value, { recur: 'monthly', due: '2026-12-31' });

console.log(`check-voice: ${n} adding sentences, ${m} changes and deletes, names and dates pass`);
