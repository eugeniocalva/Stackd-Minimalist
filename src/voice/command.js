/* Changing and deleting by voice (PRD 1.7.0 §14.4 and §14.5, phase 12;
   decisions 77 to 79 and 108 to 111). Read before the adding sentences:
   a sentence that starts with a change or a delete names one task, note or
   board that exists, then what to do with it.

   command(text, ctx) → null when the sentence is not a change or a delete, or
     { kind: 'change', target, parts, op, notes }
       op: 'done' | 'reopen' | 'rename' | 'labels' | 'unlabel' | 'set'
       parts: what was said (src/voice/parse.js readTask, raw), plus
              newTitle, labels to add or remove
     { kind: 'delete', what: 'task' | 'note' | 'board', target, notes }
   target = { said, item, choices }: item when one clearly matches,
   choices (closest first) when several do or none does: the card asks.

   changesFor(task, cmd, ctx) → the before → after lines for the card.
   ctx (beyond parse.js's): tasks: [{ id, name, listId, lane, done,
   priority, due, dueTime, recur, reminder, tags }], notes: [{ id, name }].
   Pure: tested in scripts/check-voice.mjs. */

import { words, readTask, saidText, plain, capital, MAX_TITLE, parse } from './parse.js';
import { norm, score, findName, GOOD } from './match.js';
import { addDays } from '../dates.js';

const POLITE = ['please', 'can you', 'could you', 'would you', 'will you', 'hey', 'ok', 'okay', 'so', 'i want to', 'id like to', 'i would like to', 'lets'];

/* the verbs, longest first within each */
const VERBS = [
  ['delete', ['get rid of', 'throw away', 'delete', 'remove', 'erase', 'trash', 'bin']],
  ['done', ['mark', 'tick off', 'check off', 'cross off', 'complete', 'finish', 'i finished', 'i did', 'ive done', 'i have done']],
  ['reopen', ['reopen', 're open', 'uncheck', 'untick', 'undo']],
  ['rename', ['rename', 'change the name of', 'change the title of', 'retitle']],
  ['unlabel', ['remove the label', 'remove label', 'remove the tag', 'remove tag', 'take the label', 'untag']],
  ['addlabel', ['add the label', 'add label', 'add the tag', 'add tag', 'add the labels', 'add labels']],
  ['label', ['label', 'tag']],
  ['remind', ['remind me about', 'remind me of', 'set a reminder for', 'add a reminder to', 'add a reminder for']],
  ['repeat', ['stop repeating', 'repeat']],
  ['set', ['change the priority of', 'set the priority of', 'change the due date of', 'set the due date of', 'change the date of', 'reschedule', 'postpone', 'push', 'move', 'set', 'change', 'make', 'put off']],
];
const LEAD = new Set(['the', 'my', 'task', 'card', 'to', 'do', 'todo', 'item']);
const TRAIL = new Set(['to', 'for', 'as', 'the', 'on', 'in', 'at', 'by', 'from', 'with', 'and', 'into', 'onto']);
const DONE_TAIL = [['as', 'done'], ['as', 'complete'], ['as', 'completed'], ['as', 'finished'], ['done'], ['complete'], ['completed'], ['finished'], ['as', 'not', 'done'], ['not', 'done'], ['as', 'undone'], ['undone'], ['as', 'open'], ['off']];

DONE_TAIL.sort((x, y) => y.length - x.length);
const starts = (ws, i, phrase) => { const p = phrase.split(' '); return p.every((x, k) => ws[i + k] === x) ? i + p.length : -1; };

function verbAt(ws) {
  let i = 0;
  for (let again = true; again;) {
    again = false;
    for (const p of POLITE) { const e = starts(ws, i, p); if (e > 0) { i = e; again = true; break; } }
  }
  let best = null;
  for (const [op, list] of VERBS) for (const v of list) {
    const e = starts(ws, i, v);
    if (e > 0 && (!best || e > best.end)) best = { op, verb: v, end: e };
  }
  return best;
}

/** A spoken name against titles: findName, then "every word said is in the
    title, in order" ("the note about parking" finds "Parking on level 3"). */
export function matchTitle(spoken, items) {
  const r = findName(spoken, items);
  if (r.best || r.candidates.length) return r;
  const said = norm(spoken).split(' ').filter((w) => !LEAD.has(w));
  if (!said.length || said.join('').length < 4) return r;
  const within = items.filter((it) => {
    const t = norm(it.name).split(' ');
    let k = 0;
    for (const w of t) if (k < said.length && (w === said[k] || (said[k].length > 3 && score(said[k], w) >= GOOD))) k += 1;
    return k === said.length;
  });
  if (within.length === 1) return { best: within[0], candidates: [] };
  return { best: null, candidates: within };
}

/** The closest names first, for the modal when nothing matches. */
export function closest(spoken, items, n = 8) {
  return items.map((it) => ({ it, s: Math.max(score(spoken, it.name), norm(it.name).includes(norm(spoken)) ? 0.7 : 0) }))
    .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.it);
}

/* the target between a and b: the longest span from a that names one item */
function target(text, toks, ws, a, b, items) {
  while (a < b && LEAD.has(ws[a]) && a + 1 < b) a += 1;
  let full = b; while (full > a + 1 && TRAIL.has(ws[full - 1])) full -= 1;
  for (let e = full; e > a; e--) {
    if (TRAIL.has(ws[e - 1])) continue;                      // a name never ends on "to", "for", "the"…
    const spoken = saidText(text, toks, a, e);
    const r = matchTitle(spoken, items);
    if (r.best) return { said: spoken, item: r.best, choices: [], end: e };
    /* several close ones are offered only for the whole span: a shorter one is too loose */
    if (r.candidates.length && e === full) return { said: spoken, item: null, choices: r.candidates, end: e };
  }
  return null;
}

const tailAt = (ws, b) => {
  for (const t of DONE_TAIL) { const s = b - t.length; if (s >= 0 && t.every((x, k) => ws[s + k] === x)) return { start: s, words: t }; }
  return null;
};

/** null, or the change or delete the sentence asks for. */
export function command(text, ctx) {
  const toks = words(text);
  const ws = plain(toks);
  if (!ws.length) return null;
  const v = verbAt(ws);
  if (!v) return null;
  const n = ws.length;
  const tasks = ctx.tasks || [];
  const notes = [];

  /* ── delete ─────────────────────────────────────────────────────────── */
  if (v.op === 'delete') {
    let a = v.end;
    while (ws[a] === 'the' || ws[a] === 'my') a += 1;
    let what = 'task';
    if (['note', 'notes'].includes(ws[a])) { what = 'note'; a += 1; if (['about', 'called', 'named', 'titled', 'on'].includes(ws[a])) a += 1; }
    else if (['board', 'list', 'project'].includes(ws[a])) { what = 'board'; a += 1; if (['called', 'named'].includes(ws[a])) a += 1; }
    else if (['task', 'card', 'todo'].includes(ws[a])) { a += 1; if (['called', 'named'].includes(ws[a])) a += 1; }
    let b = n;
    if (what === 'task' && ['board', 'note'].includes(ws[n - 1]) && n - 1 > a) { what = ws[n - 1]; b = n - 1; }    // "delete the Garden board"
    if (a >= b) return { kind: 'delete', what, target: { said: '', item: null, choices: [] }, notes };
    const pool = what === 'note' ? (ctx.notes || []) : what === 'board' ? ctx.lists.map((l) => ({ ...l, name: l.name })) : tasks;
    const t = target(text, toks, ws, a, b, pool);
    const said = saidText(text, toks, a, b);
    if (!t) return { kind: 'delete', what, target: { said, item: null, choices: closest(said, pool) }, notes };
    if (t.end < b) notes.push(`Not understood: "${saidText(text, toks, t.end, b)}"`);
    return { kind: 'delete', what, target: { said: t.said, item: t.item, choices: t.choices }, notes };
  }

  /* ── changes ────────────────────────────────────────────────────────── */
  let op = v.op, a = v.end, b = n;
  let newTitle = null, labels = [], restFrom = null;

  if (op === 'done' || op === 'reopen') {
    const tail = tailAt(ws, b);
    if (tail) { b = tail.start; if (tail.words.includes('not') || tail.words.includes('undone') || tail.words.includes('open')) op = 'reopen'; }
    else if (v.verb === 'mark') return null;                               // "mark …" with no "done": not this
    const t = target(text, toks, ws, a, b, tasks);
    const said = saidText(text, toks, a, b);
    if (!t && !tail && !closest(said, tasks).length) return null;
    return { kind: 'change', op, target: t ? { said: t.said, item: t.item, choices: t.choices } : { said, item: null, choices: closest(said, tasks) }, parts: { said: [] }, notes };
  }

  if (op === 'rename') {
    for (let p = b - 1; p > a; p--) {
      if (ws[p] !== 'to' && ws[p] !== 'as') continue;
      const t = target(text, toks, ws, a, p, tasks);
      if (t && t.end === p) {
        newTitle = capital(saidText(text, toks, p + 1, b)).slice(0, MAX_TITLE);
        return { kind: 'change', op, target: { said: t.said, item: t.item, choices: t.choices }, parts: { said: ['title'], newTitle }, notes };
      }
    }
    const p = ws.lastIndexOf('to');
    const said = saidText(text, toks, a, p > a ? p : b);
    newTitle = p > a ? capital(saidText(text, toks, p + 1, b)) : null;
    return { kind: 'change', op, target: { said, item: null, choices: closest(said, tasks) }, parts: { said: newTitle ? ['title'] : [], newTitle }, notes };
  }

  /* labels: "add the label shopping to buy milk", "remove the label shopping from buy milk", "label buy milk shopping" */
  const labelNames = (from, to) => saidText(text, toks, from, to).split(/\s*(?:,|\band\b)\s*/i).map((x) => x.replace(/^#/, '').trim()).filter(Boolean)
    .map((x) => { const hit = (ctx.labels || []).find((l) => norm(l) === norm(x)); return { name: hit || x.toLowerCase(), isNew: !hit }; });
  if (op === 'addlabel' || op === 'unlabel') {
    const joint = op === 'addlabel' ? ['to', 'on'] : ['from', 'off'];
    for (let p = a + 1; p < b; p++) {
      if (!joint.includes(ws[p])) continue;
      const t = target(text, toks, ws, p + 1, b, tasks);
      if (t) {
        labels = labelNames(a, p);
        return { kind: 'change', op: op === 'addlabel' ? 'labels' : 'unlabel', target: { said: t.said, item: t.item, choices: t.choices }, parts: { said: ['labels'], labels }, notes };
      }
    }
    return null;
  }
  if (op === 'label') {
    for (let e = b - 1; e > a; e--) {
      const t = target(text, toks, ws, a, e, tasks);
      if (t && t.item) {
        let from = t.end; if (['as', 'with', 'tagged'].includes(ws[from])) from += 1;
        labels = labelNames(from, b);
        if (labels.length) return { kind: 'change', op: 'labels', target: { said: t.said, item: t.item, choices: [] }, parts: { said: ['labels'], labels }, notes };
      }
    }
    return null;
  }

  /* "stop repeating buy milk" */
  if (v.verb === 'stop repeating') {
    const t = target(text, toks, ws, a, b, tasks);
    const said = saidText(text, toks, a, b);
    return { kind: 'change', op: 'set', target: t ? { said: t.said, item: t.item, choices: t.choices } : { said, item: null, choices: closest(said, tasks) }, parts: { said: ['repeat'], recur: 'none' }, notes };
  }

  /* the rest: the task, then what to set ("set buy milk for Friday at 3 pm and make it high priority") */
  const t = target(text, toks, ws, a, b, tasks);
  let restText;
  if (t) restFrom = t.end;
  if (restFrom !== null) restText = saidText(text, toks, restFrom, b);
  else {
    /* no task named: read the whole rest, and what is left of it is the name said */
    const whole = saidText(text, toks, a, b);
    const r = readTask(whole, words(whole), 0, ctx, null, { raw: true });
    if (!r.said.length && !r.labels.length) return null;
    /* no task anywhere near the name said: an adding sentence ("make a cake tomorrow", "set up the printer") */
    if (!closest(r.title, tasks).length && v.op !== 'remind') return null;
    return { kind: 'change', op, target: { said: r.title, item: null, choices: closest(r.title, tasks) }, parts: partsOf(r, v), notes };
  }
  if (/priority/.test(v.verb) && !/priority/.test(restText)) restText = `${restText} priority`;
  if (v.op === 'remind' && !/^\s*remind/i.test(restText)) restText = `remind me ${restText}`;
  if (v.verb === 'repeat' && !/^\s*(every|each|daily|weekly|monthly|yearly)/i.test(restText)) restText = `every ${restText}`;
  const r = readTask(restText, words(restText), 0, ctx, null, { raw: true });
  if (!r.said.length && !r.labels.length) {
    if (v.verb === 'make' || v.verb === 'set' || v.verb === 'change' || v.verb === 'move' || v.verb === 'repeat') return null;   // nothing to set: not a change
  }
  if (r.title) notes.push(`Not understood: "${[r.title, ...(r.extra || [])].join('", "')}"`);
  return { kind: 'change', op, target: { said: t.said, item: t.item, choices: t.choices }, parts: partsOf(r, v), notes };
}

function partsOf(r, v) {
  const said = [...r.said];
  if (r.labels.length) said.push('labels');
  return {
    said, board: r.board || null, boardChoices: r.boardChoices || [], boardSaid: r.boardSaid, lane: r.lane || null, laneSaid: r.laneSaid,
    priority: r.priority || null, due: r.due, dueTime: r.dueTime, recur: r.recur, reminder: r.reminder,
    labels: r.labels, remind: v.op === 'remind',
  };
}

/* ── what changes ──────────────────────────────────────────────────── */

/** The lines of the card: { field, from, to, value }. `fmt` turns values into words. */
export function changesFor(task, cmd, ctx, fmt) {
  const out = [];
  const p = cmd.parts || {};
  const has = (k) => p.said?.includes(k);
  if (cmd.op === 'done') { out.push({ field: 'done', from: task.done ? 'Done' : 'Open', to: 'Done', value: true }); return out; }
  if (cmd.op === 'reopen') { out.push({ field: 'done', from: task.done ? 'Done' : 'Open', to: 'Open', value: false }); return out; }
  if (cmd.op === 'rename') { if (p.newTitle) out.push({ field: 'title', from: task.name, to: p.newTitle, value: p.newTitle }); return out; }
  if (cmd.op === 'labels' || cmd.op === 'unlabel') {
    const had = task.tags || [];
    const names = p.labels.map((l) => l.name);
    const next = cmd.op === 'labels' ? [...had, ...names.filter((x) => !had.some((h) => norm(h) === norm(x)))] : had.filter((h) => !names.some((x) => norm(h) === norm(x)));
    out.push({ field: 'tags', from: fmt.tags(had), to: fmt.tags(next), value: next });
    return out;
  }
  /* the board and the column (decision 110: as Move by hand) */
  if (has('board') && p.board && p.board.id !== task.listId) {
    const list = ctx.lists.find((l) => l.id === p.board.id);
    const lane = p.laneSaid ? list?.lanes.find((x) => score(p.laneSaid, x.name) >= GOOD) : null;
    const keep = list?.lanes.find((x) => x.id === task.lane);
    const to = lane || keep || list?.lanes.find((x) => x.id !== 'done');
    out.push({ field: 'move', from: fmt.where(task.listId, task.lane), to: fmt.where(list.id, to?.id), value: { listId: list.id, lane: to?.id } });
  } else if (has('lane') || p.laneSaid) {
    const list = ctx.lists.find((l) => l.id === task.listId);
    const lane = p.laneSaid ? list?.lanes.find((x) => score(p.laneSaid, x.name) >= GOOD) : null;
    if (lane && lane.id !== task.lane) out.push({ field: 'lane', from: fmt.lane(task.listId, task.lane), to: lane.name, value: lane.id });
  }
  if (has('priority')) {
    const to = p.priority?.id || 'none';
    if (to !== task.priority) out.push({ field: 'priority', from: fmt.priority(task.priority), to: fmt.priority(to), value: to });
  }
  /* the schedule: what was said, on top of what the task has */
  const sch = { due: task.due, dueTime: task.dueTime, recur: task.recur || 'none', reminder: task.reminder ?? null };
  if (has('date')) sch.due = p.due;
  if (has('time')) { sch.dueTime = p.dueTime; if (!has('date') && !sch.due) sch.due = p.dueTime > ctx.now ? ctx.today : addDays(ctx.today, 1); }
  if (has('repeat')) { sch.recur = p.recur; if (p.due && !has('date')) sch.due = p.due; if (sch.recur !== 'none' && !sch.due) sch.due = ctx.today; }
  if (has('reminder')) sch.reminder = p.reminder;
  const dueChanged = sch.due !== task.due || sch.dueTime !== task.dueTime;
  if (dueChanged) out.push({ field: 'due', from: fmt.due(task.due, task.dueTime), to: fmt.due(sch.due, sch.dueTime), value: sch });
  if (sch.recur !== (task.recur || 'none')) out.push({ field: 'recur', from: fmt.recur(task.recur || 'none'), to: fmt.recur(sch.recur), value: sch });
  if (sch.reminder !== (task.reminder ?? null)) out.push({ field: 'reminder', from: fmt.reminder(task.reminder ?? null), to: fmt.reminder(sch.reminder), value: sch, needsDate: sch.reminder !== null && !sch.due });
  if (has('labels') && p.labels.length) {
    const had = task.tags || [];
    const next = [...had, ...p.labels.map((l) => l.name).filter((x) => !had.some((h) => norm(h) === norm(x)))];
    if (next.length !== had.length) out.push({ field: 'tags', from: fmt.tags(had), to: fmt.tags(next), value: next });
  }
  return out;
}

/** Any sentence: a change or a delete first, then the adding ones. */
export function read(text, ctx) {
  return command(text, ctx) || parse(text, ctx);
}
