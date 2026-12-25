/* Reading one spoken sentence (PRD 1.7.0 §14.4, decisions 63, 70, 74 to
   76). Rules, not a model: the sentence starts with what to do, then the
   parts in any order. A part is taken out of the sentence only when it
   matches something real (a board, a column, a priority, a label that
   exists) or is a date, a time, a repeat or a reminder; everything else
   stays in the title. Nothing is guessed: what is missing or unclear is
   returned in `needs` and `notes`, for the card and the "which board"
   modal (phase 11) to ask.

   parse(text, ctx) → one of
     { kind: 'task', title, board, boardSaid, boardChoices, lane, laneSaid,
       priority, due, dueTime, recur, reminder, labels, needs, notes, extra }
     { kind: 'note', title, body, notes }
     { kind: 'board', name, columns, nameTaken, notes }
     { kind: 'unknown', reason }
   ctx = { today: 'YYYY-MM-DD', now: 'HH:MM', currentListId,
           lists: [{ id, name, lanes: [{ id, name }], shared }],
           priorities: [{ id, name }], labels: [name] }

   Pure: tested sentence by sentence in scripts/check-voice.mjs. */

import { norm, findName } from './match.js';
import { date, time, repeat, reminder } from './when.js';
import { addDays } from '../dates.js';

export const MAX_TITLE = 200;
const DONE = 'done';

/* ── Words ───────────────────────────────────────────────────────────── */

/** The sentence as words: { w: normalised, s, e: where it is in the text,
    hash: said with #, stop: a comma, colon or full stop right after it } */
export function words(text) {
  const out = [];
  const src = String(text ?? '');
  for (const m of src.matchAll(/[^\s,;!?()"“”]+/g)) {
    /* "twenty-first", "x-ray": one word in the title, two for reading */
    let at = m.index;
    for (const part of m[0].split(/(?<=[a-zA-Z])-(?=[a-zA-Z])/)) {
      const raw = part;
      const w = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/['’`.]/g, '').replace(/^#+/, '').replace(/[^a-z0-9:&+]/g, '').replace(/^:+|:+$/g, '');
      if (w) out.push({ w, s: at, e: at + raw.length, hash: raw.startsWith('#'), stop: null });
      at += raw.length + 1;
    }
  }
  /* the punctuation that follows each word (speech adds it on some phones) */
  out.forEach((t, i) => {
    const gap = src.slice(t.e, out[i + 1]?.s ?? src.length);
    const p = /[,;:.]/.exec(gap.replace(/^['’`]/, ''));
    t.stop = p ? p[0] : null;
    if (/[:.]$/.test(src.slice(t.s, t.e)) && !/\d:\d/.test(src.slice(t.s, t.e))) t.stop = src[t.e - 1];
  });
  return out;
}

const W = (toks) => toks.map((t) => t.w);
/** The text as said, from token a to token b (b not included). */
const said = (text, toks, a, b) => (a < b ? text.slice(toks[a].s, toks[b - 1].e).replace(/[\s,;:.]+$/, '') : '');
export { said as saidText, W as plain };
export const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/* ── What to do ──────────────────────────────────────────────────────── */

const POLITE = ['please', 'can you', 'could you', 'would you', 'will you', 'hey', 'ok', 'okay', 'so', 'stackd', 'stacked', 'i want to', 'id like to', 'i would like to', 'lets', 'let s'];
const VERBS = [
  ['note', ['add a new note', 'add a note', 'add note', 'new note', 'create a new note', 'create a note', 'create note', 'make a note', 'make note',
    'take a note', 'take note', 'write a note', 'write down a note', 'write down', 'jot down', 'note down', 'note that', 'note']],
  ['board', ['add a new board', 'add a board', 'add board', 'new board', 'create a new board', 'create a board', 'create board',
    'make a new board', 'make a board', 'start a new board', 'start a board', 'set up a board', 'open a new board']],
  ['task', ['add a new task', 'add a task', 'add task', 'add a to do', 'add a todo', 'add to do', 'add todo', 'new task', 'create a new task',
    'create a task', 'create task', 'make a task', 'put', 'remind me to', 'i need to', 'i have to', 'i must', 'todo', 'to do', 'task', 'add']],
];
const startsWith = (ws, i, phrase) => { const p = phrase.split(' '); return p.every((x, k) => ws[i + k] === x) ? i + p.length : -1; };

function intent(ws) {
  let i = 0;
  for (let again = true; again;) {
    again = false;
    for (const p of POLITE) { const e = startsWith(ws, i, p); if (e > 0) { i = e; again = true; break; } }
  }
  let best = null;
  for (const [kind, list] of VERBS) {
    for (const p of list) {
      const e = startsWith(ws, i, p);
      if (e > 0 && (!best || e > best.end)) best = { kind, end: e, verb: p };
    }
  }
  /* no command word ("buy milk tomorrow"): a new task, the whole sentence
     its title less the parts found (decision 104); the card still asks */
  if (!best && i < ws.length) best = { kind: 'task', end: i, verb: null, bare: true };
  return best;
}

/* ── Task parts ──────────────────────────────────────────────────────── */

const FILLER = new Set(['and', 'with', 'a', 'an', 'the', 'please', 'thanks', 'thank', 'you', 'also', 'its', 'it', 'is', 'set', 'make', 'that', 'should', 'be', 'to', 'for', 'on', 'in', 'at', 'by', 'it', 'due', 'which', 'has', 'have', 'as', 'under', 'into', 'onto', 'then', 'now', 'just']);
const PLACE = ['to', 'in', 'on', 'into', 'onto', 'under', 'for', 'at'];
const BOARD_WORD = new Set(['board', 'boards', 'list', 'project']);
const LANE_WORD = new Set(['column', 'columns', 'lane', 'list', 'stage', 'status', 'section']);
const DATE_LEAD = ['due on', 'due by', 'due date', 'due', 'on', 'by', 'for', 'before', 'this coming', 'starting'];

/* Try the longest span of 1 to 4 words at i that names one of `items`. */
function nameSpan(ws, i, items, max = 4) {
  for (let n = Math.min(max, ws.length - i); n >= 1; n--) {
    const text = ws.slice(i, i + n).join(' ');
    const r = findName(text, items);
    if (r.best || r.candidates.length) return { end: i + n, text, ...r };
  }
  return null;
}

/* A board or a column at i: "to Home", "in the Work board", "on Home",
   "in Backlog", "in the In Progress column", "board Home". */
function place(ws, i, ctx, st) {
  let k = i, lead = null;
  if (ws[k] === 'board' || ws[k] === 'column' || ws[k] === 'lane') { lead = ws[k]; k += 1; }
  else if (PLACE.includes(ws[k])) { lead = ws[k]; k += 1; if (ws[k] === 'the' || ws[k] === 'my' || ws[k] === 'our') k += 1; }
  else return null;
  if (k >= ws.length) return null;
  const boards = ctx.lists;
  /* the board's own columns, then the other boards' (one of those is said, and the card says this board has none of that name) */
  const lanePool = st.board ? [...st.board.lanes, ...uniqueLanes(ctx).filter((x) => !st.board.lanes.some((y) => norm(y.name) === norm(x.name)))] : uniqueLanes(ctx);
  /* a name that starts with the little word itself: "In Progress", "To do", "On hold" */
  const span = (items, max) => { const at = nameSpan(ws, k, items, max); const whole = PLACE.includes(lead) && k === i + 1 ? nameSpan(ws, i, items, max) : null;
    return whole?.best && !at?.best ? whole : at; };
  const b = st.board ? null : span(boards, 4);
  const l = st.lane ? null : span(lanePool, 3);
  const after = (span) => (span && (BOARD_WORD.has(ws[span.end]) ? 'board' : LANE_WORD.has(ws[span.end]) ? 'lane' : null));
  const pick = (kind, span) => ({ kind, span, end: span.end + (after(span) ? 1 : 0) });
  const bScore = b?.best ? 1 : b?.candidates.length ? 0.5 : 0;
  const lScore = l?.best ? 1 : l?.candidates.length ? 0.5 : 0;
  if (lead === 'board' && b) return pick('board', b);
  if ((lead === 'column' || lead === 'lane') && l) return pick('lane', l);
  if (b && after(b) === 'board') return pick('board', b);
  if (l && after(l) === 'lane') return pick('lane', l);
  if (b && l) {
    if (bScore !== lScore) return bScore > lScore ? pick('board', b) : pick('lane', l);
    const exactB = norm(b.best?.name) === b.text, exactL = norm(l.best?.name) === l.text;
    if (exactL && !exactB) return pick('lane', l);
    return pick('board', b);
  }
  if (b && lead !== 'at') return pick('board', b);
  if (l && lead !== 'at' && lead !== 'for') return pick('lane', l);
  /* "on the Garden board": said as a board, but there is none of that name */
  for (let n = 1; n <= 4 && k + n < ws.length; n++) {
    if (BOARD_WORD.has(ws[k + n]) && ws[k + n] !== 'list') return { kind: 'missingBoard', text: ws.slice(k, k + n).join(' '), end: k + n + 1 };
  }
  return null;
}

function uniqueLanes(ctx) {
  const seen = new Map();
  ctx.lists.forEach((l) => l.lanes.forEach((x) => { const k = norm(x.name); if (!seen.has(k)) seen.set(k, { id: null, name: x.name }); }));
  return [...seen.values()];
}

function priority(ws, i, ctx) {
  const items = [...ctx.priorities, { id: 'none', name: 'no' }, { id: 'none', name: 'none' }];
  let k = i, lead = false;
  if (ws[k] === 'with' || ws[k] === 'at' || ws[k] === 'as') { k += 1; lead = true; }
  if (ws[k] === 'a' || ws[k] === 'an') { k += 1; lead = true; }
  /* "priority high", "priority is high", "priority: high" */
  if (ws[k] === 'priority') {
    let j = k + 1;
    if (ws[j] === 'is' || ws[j] === 'of' || ws[j] === 'to') j += 1;
    const r = nameSpan(ws, j, items, 2);
    if (r?.best) return { end: r.end, value: r.best };
    if (r?.candidates.length) return { end: r.end, value: null, choices: r.candidates, said: r.text };
    return null;
  }
  /* "high priority", "a high priority" */
  for (let n = 1; n <= 2; n++) {
    if (ws[k + n] !== 'priority') continue;
    const text = ws.slice(k, k + n).join(' ');
    const r = findName(text, items);
    if (r.best) return { end: k + n + 1, value: r.best };
    if (r.candidates.length) return { end: k + n + 1, value: null, choices: r.candidates, said: text };
    /* "with purple priority": said as a priority, but there is none. Without
       "with" or "a", the words may be the title ("buy milk priority high") */
    if (lead && n === 1) return { end: k + n + 1, value: null, choices: [], said: text };
    return null;
  }
  return null;
}

function dateAt(ws, i, ctx) {
  for (const lead of [...DATE_LEAD, '']) {
    const k = lead ? startsWith(ws, i, lead) : i;
    if (k < 0) continue;
    const r = date(ws, k, ctx.today);
    if (r) return r;
  }
  return null;
}

function timeAt(ws, i) {
  const lead = ['at', 'by', 'around', 'before'].find((x) => ws[i] === x);
  if (lead) {
    const k = ws[i + 1] === 'about' || ws[i + 1] === 'around' ? i + 2 : i + 1;
    return time(ws, k);
  }
  /* no "at": only a time that cannot be anything else ("3pm", "15:30", "noon") */
  if (/^(\d{1,2}(:\d{2})?(am|pm)|\d{1,2}:\d{2}|noon|midnight)$/.test(ws[i] || '') || (/^\d{1,2}$/.test(ws[i] || '') && /^(am|pm)$/.test(ws[i + 1] || ''))) return time(ws, i);
  return null;
}

function repeatAt(ws, i, ctx) {
  let k = i;
  if (['repeat', 'repeats', 'repeating', 'recurring', 'recur'].includes(ws[k])) k += 1;
  const r = repeat(ws, k, ctx.today);
  return r && { ...r };
}

function reminderAt(ws, i) {
  let k = i;
  if (ws[k] === 'and') k += 1;
  if (ws[k] === 'remind' && ws[k + 1] === 'me') {
    k += 2;
    if (ws[k] === 'about' && ws[k + 1] === 'it') k += 2;
    const r = reminder(ws, k);
    if (r) return r;
    return { end: k, value: 0 };
  }
  if ((ws[k] === 'with' && (ws[k + 1] === 'a' || ws[k + 1] === 'the') && ws[k + 2] === 'reminder') || (ws[k] === 'reminder')) {
    const e = ws[k] === 'reminder' ? k + 1 : k + 3;
    const r = reminder(ws, e);
    return r || { end: e, value: 0 };
  }
  return null;
}

/* "label shopping and home", "tagged errands", "#errands" */
function labelsAt(toks, ws, i, ctx, stopAt) {
  let k = i;
  if (toks[k]?.hash) return { end: k + 1, value: [labelOf(ws[k], toks[k], ctx)] };
  if (ws[k] === 'with' && (ws[k + 1] === 'the' || ws[k + 1] === 'a') && /^(labels?|tags?)$/.test(ws[k + 2] || '')) k += 3;
  else if (ws[k] === 'with' && /^(labels?|tags?)$/.test(ws[k + 1] || '')) k += 2;
  else if (/^(label|labels|labelled|labeled|tag|tags|tagged|hashtag)$/.test(ws[k] || '')) { k += 1; if (ws[k] === 'with' || ws[k] === 'as') k += 1; }
  else return null;
  const out = [];
  const known = ctx.labels.map((name) => ({ id: name, name }));
  while (k < ws.length && !stopAt(k)) {
    const r = nameSpan(ws, k, known, 3);
    if (r?.best) { out.push({ name: r.best.name, isNew: false }); k = r.end; }
    else { out.push({ name: toks[k].w, isNew: true }); k += 1; }
    if ((ws[k] === 'and' || toks[k - 1]?.stop === ',') && k + 1 < ws.length && !stopAt(ws[k] === 'and' ? k + 1 : k)) { if (ws[k] === 'and') k += 1; continue; }
    break;
  }
  return out.length ? { end: k, value: out } : null;
}
const labelOf = (w, tok, ctx) => {
  const r = findName(w, ctx.labels.map((name) => ({ id: name, name })));
  return r.best ? { name: r.best.name, isNew: false } : { name: w, isNew: true };
};

export function readTask(text, toks, start, ctx, verb, { raw = false } = {}) {
  const ws = W(toks);
  const st = { board: null, boardSaid: null, boardChoices: [], lane: null, laneSaid: null, laneChoices: [], priority: null, prioritySaid: null,
    priorityChoices: [], due: null, dueTime: null, recur: 'none', reminder: null, labels: [], notes: [] };
  const slot = new Array(ws.length).fill(false);
  const mark = (a, b) => { for (let x = a; x < b; x++) slot[x] = true; };
  const taken = new Set();
  /* a word that starts a part: where a list of labels must stop */
  const startsPart = (k) => !!(dateAt(ws, k, ctx) || timeAt(ws, k) || repeatAt(ws, k, ctx) || reminderAt(ws, k) || priority(ws, k, ctx) || place(ws, k, ctx, st));

  for (let j = start; j < ws.length;) {
    let r;
    if (!taken.has('reminder') && (r = reminderAt(ws, j))) {
      taken.add('reminder');
      if (r.unsupported) st.notes.push('The app has reminders at the time, 10 minutes, 1 hour, 1 day or 2 days before. Pick one on the card.');
      else st.reminder = r.value;
      mark(j, r.end); j = r.end; continue;
    }
    if (!taken.has('labels') && (r = labelsAt(toks, ws, j, ctx, startsPart))) {
      st.labels.push(...r.value); mark(j, r.end); j = r.end; continue;
    }
    if (!taken.has('repeat') && (r = repeatAt(ws, j, ctx))) {
      taken.add('repeat'); st.recur = r.value.recur; if (r.value.due && !st.due) { st.due = r.value.due; taken.add('date'); }
      mark(j, r.end); j = r.end; continue;
    }
    if (!taken.has('priority') && (r = priority(ws, j, ctx))) {
      taken.add('priority');
      if (r.value) st.priority = r.value.id === 'none' ? null : r.value;
      else { st.prioritySaid = r.said; st.priorityChoices = r.choices; st.notes.push(r.choices.length ? `Which priority is "${r.said}"?` : `There is no priority called "${r.said}".`); }
      mark(j, r.end); j = r.end; continue;
    }
    if (!taken.has('time') && (r = timeAt(ws, j))) {
      taken.add('time'); st.dueTime = r.value; mark(j, r.end); j = r.end; continue;
    }
    if (!taken.has('date') && (r = dateAt(ws, j, ctx))) {
      taken.add('date'); st.due = r.value; mark(j, r.end); j = r.end; continue;
    }
    if ((r = place(ws, j, ctx, st))) {
      if (r.kind === 'board' && !taken.has('board')) {
        taken.add('board'); st.boardSaid = r.span.text;
        if (r.span.best) st.board = r.span.best; else st.boardChoices = r.span.candidates;
        mark(j, r.end); j = r.end; continue;
      }
      if (r.kind === 'missingBoard' && !taken.has('board')) {
        taken.add('board'); st.boardSaid = r.text; mark(j, r.end); j = r.end; continue;
      }
      if (r.kind === 'lane' && !taken.has('lane')) {
        taken.add('lane'); st.laneSaid = r.span.text;
        if (r.span.best && r.span.best.id) st.lane = r.span.best;
        mark(j, r.end); j = r.end; continue;
      }
    }
    j += 1;
  }

  /* the title: the words that are not parts, fillers trimmed at both ends */
  const runs = [];
  for (let a = start; a < ws.length;) {
    if (slot[a]) { a += 1; continue; }
    let b = a; while (b < ws.length && !slot[b]) b += 1;
    let x = a, y = b;
    /* a sentence with no command word keeps its own first word: "Set up the printer", "Make a cake" (decision 104) */
    const keep = verb === null && a === start ? new Set(['set', 'make', 'put', 'be', 'have', 'has']) : null;
    while (x < y && FILLER.has(ws[x]) && !keep?.has(ws[x])) x += 1;
    while (y > x && (FILLER.has(ws[y - 1]) || ws[y - 1] === 'priority')) y -= 1;
    if (x < y) runs.push([x, y]);
    a = b;
  }
  const [first, ...rest] = runs;
  let title = first ? capital(said(text, toks, first[0], first[1])) : '';
  const extra = rest.map(([a, b]) => said(text, toks, a, b));
  if (title.length > MAX_TITLE) title = title.slice(0, MAX_TITLE).trimEnd();

  /* the board: said, or asked (decision 76) */
  const needs = [];
  if (!title) needs.push('title');
  if (!st.board) needs.push('board');
  /* the column belongs to the board; one said before the board is known is matched again */
  if (st.laneSaid && st.board) resolveLane(st, st.board);

  /* a change to a task (src/voice/command.js) reads only what was said */
  if (raw) return { ...st, title, extra, said: [...taken] };
  /* the schedule: a time, a repeat or a reminder needs a date, as in the New task sheet */
  if (st.dueTime && !st.due) st.due = st.dueTime > ctx.now ? ctx.today : addDays(ctx.today, 1);
  if (st.recur !== 'none' && !st.due) st.due = ctx.today;
  if (st.reminder !== null && !st.due) needs.push('date');
  if (verb === 'remind me to' && st.reminder === null) { if (st.due) st.reminder = 0; else needs.push('date'); }
  if (extra.length) st.notes.push(`Not understood: "${extra.join('", "')}"`);

  return {
    kind: 'task', title,
    board: st.board ? { id: st.board.id, name: st.board.name } : null, boardSaid: st.boardSaid,
    boardChoices: st.boardChoices.map((b) => ({ id: b.id, name: b.name })),
    lane: st.lane ? { id: st.lane.id, name: st.lane.name } : null, laneSaid: st.laneSaid,
    priority: st.priority ? { id: st.priority.id, name: st.priority.name } : null, prioritySaid: st.prioritySaid,
    priorityChoices: st.priorityChoices.filter((p) => p.name !== 'no' && p.name !== 'none').map((p) => ({ id: p.id, name: p.name })),
    due: st.due, dueTime: st.dueTime, recur: st.recur, reminder: st.reminder,
    labels: dedupe(st.labels), needs, notes: st.notes, extra,
  };
}

const dedupe = (labels) => labels.filter((x, i) => labels.findIndex((y) => norm(y.name) === norm(x.name)) === i);

/** The column said, on a given board: found, or left to the card. */
export function resolveLane(st, board) {
  if (!st.laneSaid) return st;
  const r = findName(st.laneSaid, board.lanes);
  if (r.best) st.lane = r.best;
  else { st.lane = null; st.notes.push(`${board.name} has no column called "${st.laneSaid}".`); }
  return st;
}

/* ── A note (decision 74) ────────────────────────────────────────────── */

const NOTE_LEAD = ['about', 'on', 'called', 'titled', 'named', 'regarding', 'saying', 'that', 'to', 'for'];
const NOTE_SPLIT = ['that says', 'which says', 'saying', 'with the text', 'with text', 'the text is', 'text', 'colon', 'body', 'content'];

function readNote(text, toks, start) {
  const ws = W(toks);
  let a = start;
  if (ws[a] === 'about' || ws[a] === 'called' || ws[a] === 'titled' || ws[a] === 'named' || ws[a] === 'regarding' || ws[a] === 'on') a += 1;
  else if (NOTE_LEAD.includes(ws[a]) && a + 1 < ws.length && ws[a] !== 'that' && ws[a] !== 'saying') a += 0;
  /* where the title ends: a colon or a comma after it, or "saying", "that says" */
  let cut = -1, bodyAt = -1;
  for (let k = a; k < ws.length && cut < 0; k++) {
    for (const p of NOTE_SPLIT) {
      const e = startsWith(ws, k, p);
      if (e > 0 && k > a) { cut = k; bodyAt = e; break; }
    }
    if (cut < 0 && (toks[k].stop === ':' || toks[k].stop === ',' || toks[k].stop === '.') && k + 1 < ws.length && k >= a) { cut = k + 1; bodyAt = k + 1; }
  }
  const title = capital(said(text, toks, a, cut < 0 ? ws.length : cut));
  const body = bodyAt >= 0 ? capital(said(text, toks, bodyAt, ws.length)) : '';
  const notes = [];
  if (!title && !body) notes.push('The note has no words yet.');
  return { kind: 'note', title: title.slice(0, MAX_TITLE), body, notes, needs: title || body ? [] : ['title'] };
}

/* ── A board (decision 70) ───────────────────────────────────────────── */

const COLUMN_LEAD = ['with the columns', 'with columns', 'with the lists', 'with lists', 'with the lanes', 'with lanes', 'with the stages', 'with stages',
  'with the column', 'with column', 'with a column', 'that has the columns', 'that has columns', 'having columns', 'and columns', 'columns', 'with'];
/* two-word columns people use, kept together when the phone gives no commas */
const COMMON_COLUMNS = ['to do', 'in progress', 'in review', 'on hold', 'next up', 'waiting for', 'up next', 'not started', 'in testing'];

function readBoard(text, toks, start, ctx) {
  const ws = W(toks);
  let a = start;
  if (['called', 'named', 'titled', 'for'].includes(ws[a])) a += 1;
  if (['the', 'a', 'my', 'our'].includes(ws[a]) && a + 1 < ws.length) a += 1;
  let nameEnd = ws.length, colAt = -1, aboutAt = -1;
  for (let k = a + 1; k < ws.length; k++) {
    if (ws[k] === 'about' && aboutAt < 0) { aboutAt = k; nameEnd = Math.min(nameEnd, k); }
    for (const p of COLUMN_LEAD) {
      const e = startsWith(ws, k, p);
      if (e > 0 && e < ws.length && (p !== 'with' || true)) { colAt = e; nameEnd = Math.min(nameEnd, k); break; }
    }
    if (colAt >= 0) break;
  }
  const name = capital(said(text, toks, a, nameEnd)).slice(0, 80);
  const notes = [];
  if (aboutAt >= 0) notes.push('Boards have a name and columns only: the "about" part is left out.');
  let columns = [];
  if (colAt >= 0) columns = splitColumns(text, toks, colAt, ctx);
  const doneSaid = columns.some((c) => norm(c) === DONE);
  columns = columns.filter((c) => norm(c) !== DONE).filter((c, i, all) => all.findIndex((x) => norm(x) === norm(c)) === i).slice(0, 20);
  if (doneSaid) notes.push('Done is always the last column.');
  const taken = !!name && ctx.lists.some((l) => !l.shared && norm(l.name) === norm(name));
  if (taken) notes.push(`There is already a board called ${name}.`);
  return { kind: 'board', name, columns, nameTaken: taken, notes, needs: name ? [] : ['name'] };
}

function splitColumns(text, toks, from, ctx) {
  const ws = W(toks);
  const out = [];
  const hasCommas = toks.slice(from, -1).some((t) => t.stop === ',');
  let a = from;
  const flush = (b) => {
    let x = a; while (x < b && (ws[x] === 'and' || ws[x] === 'then' || ws[x] === 'the' || ws[x] === 'a')) x += 1;
    if (x < b) out.push([x, b]);
  };
  for (let k = from; k < ws.length; k++) {
    if (ws[k] === 'and' || ws[k] === 'then') { flush(k); a = k + 1; continue; }
    if (hasCommas && toks[k].stop === ',') { flush(k + 1); a = k + 1; }
  }
  flush(ws.length);
  /* no commas: "ideas buying and planting" is three columns, "to do in progress and done" is three too */
  const known = [...COMMON_COLUMNS, ...ctx.lists.flatMap((l) => l.lanes.map((x) => norm(x.name)))].filter((x) => x.includes(' '));
  const pieces = [];
  for (const [x, y] of out) {
    if (hasCommas || y - x === 1) { pieces.push([x, y]); continue; }
    for (let k = x; k < y;) {
      const hit = known.map((p) => p.split(' ')).find((p) => p.every((q, n) => ws[k + n] === q) && k + p.length <= y);
      const n = hit ? hit.length : 1;
      pieces.push([k, k + n]); k += n;
    }
  }
  return pieces.map(([x, y]) => capital(said(text, toks, x, y)).slice(0, 80)).filter(Boolean);
}

/* ── The reader ──────────────────────────────────────────────────────── */

export function parse(text, ctx) {
  const toks = words(text);
  if (!toks.length) return { kind: 'unknown', reason: 'empty' };
  const ws = W(toks);
  const it = intent(ws);
  if (!it) return { kind: 'unknown', reason: 'no_verb' };
  if (it.kind === 'note') return readNote(text, toks, it.end);
  if (it.kind === 'board') return readBoard(text, toks, it.end, ctx);
  return readTask(text, toks, it.end, ctx, it.verb);
}

