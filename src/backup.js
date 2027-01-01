/* The Stack'd backup file (PRD-accounts AC-12.2, architecture §32; PRD
   1.7.0 §06.3): a JSON file with everything a person made, written by
   Settings › Backup › "Back up now" (and by "Download my data" on the old
   address) and read by "Restore a backup", which puts it in place of what
   is on the device.

   An imported file is untrusted input. Nothing in it is copied as it is:
   cleanRecords() rebuilds every record from the fields the app knows, with
   the type each one must have, so a field the views print without escaping
   (an id, a colour, a status, a number) can only hold what the app itself
   would have written. Text goes through the same sanitising as typed text.

   Recordings are not in the file: they are binary, large, and live in
   IndexedDB. Transcripts, minutes and actions are.

   Two different things are called a backup here. The FILE is the one a
   person makes and restores (makeBackup, importFile). The SLOT further
   down (keep, info, backupRecords, dropBackup) is one copy in this
   device's storage, made before a first sign-in and kept 30 days. Neither
   reads or writes the other. */

import {
  S, DONE_LANE, PRIORITY_COLORS, NOTE_COLORS, REMINDER_OPTIONS,
  defaultLanes, normalizeTags, exportRecords, replaceRecords, DESCRIPTION_MAX,
} from './store.js';
import { RECUR_OPTIONS, isDateFormat, toISO } from './dates.js';
import { sanitize } from './richtext.js';
import { uid } from './util.js';
import { FIELD_KEYS } from './importer.js';

export const FILE_APP = 'stackd';
export const FILE_FORMAT = 1;
export const MAX_FILE_BYTES = 12 * 1024 * 1024;   // well above what localStorage can hold
export const MAX_RECORDS = 20000;                 // tasks + notes + meetings; the sync quota (§32 LIMITS)

/* Owned by src/account.js once sign-in exists; absent ⇔ signed out. */
const ACCOUNT_KEY = 'stackd-account';

/** code: 'signed_in' | 'too_large' | 'not_stackd' | 'newer' | 'bad_file' | 'storage', and from makeBackup 'nothing' */
export class ImportError extends Error {
  constructor(code, message) { super(message); this.name = 'ImportError'; this.code = code; }
}

/** Restoring a file is for a signed-out device: with an account, the account is the copy. */
export function canImport() {
  try { return localStorage.getItem(ACCOUNT_KEY) === null; } catch { return true; }
}

export const countsOf = (r) => ({ boards: r.lists.length, tasks: r.tasks.length, notes: r.notes.length, meetings: r.meetings.length });

/* ── Export ──────────────────────────────────────────────────────────── */

/** The records as they go into the file: a meeting leaves its recording,
    open jobs and last error behind, they belong to the device. */
export function exportDocument(now = Date.now()) {
  const records = exportRecords();
  records.meetings = records.meetings.map(({ recording, jobs, lastError, ...m }) => m);
  return { app: FILE_APP, format: FILE_FORMAT, exportedAt: now, records };
}

/** How many meetings have a recording that the file cannot carry. */
export const recordingsLeftBehind = () => S.meetings.filter((m) => m.recording).length;

/* ── The backup file (PRD 1.7.0 §06.3) ───────────────────────────────── */

/** Boards shared with other people. They are not in a backup file
    (decision 34): the file would carry those people's e-mail addresses,
    and a restored copy would come back as a personal board with the shared
    board's id. They stay what they are, boards in their owner's account. */
export const sharedBoards = () => S.lists.filter((l) => l.share).length;

/** What goes into a backup file: everything in exportDocument() except the
    shared boards and their cards. The slot kept before a first sign-in
    still takes the whole document (keep, below). */
export function backupDocument(now = Date.now()) {
  const doc = exportDocument(now);
  const shared = new Set(S.lists.filter((l) => l.share).map((l) => l.id));
  if (shared.size) {
    doc.records.lists = doc.records.lists.filter((l) => !shared.has(l.id));
    doc.records.tasks = doc.records.tasks.filter((t) => !shared.has(t.listId));
  }
  return doc;
}

const two = (n) => String(n).padStart(2, '0');
/** stackd-backup-2026-11-26-1405.json, in local time: two backups on one day keep apart (decision 38). */
export function backupFileName(now = Date.now()) {
  const d = new Date(now);
  return `stackd-backup-${toISO(d)}-${two(d.getHours())}${two(d.getMinutes())}.json`;
}

/** The file for "Back up now" and for "Download my data" on the old
    address. A backup that could not be restored is worse than none, so the
    file is checked against everything a restore will check before it is
    handed over: an ImportError says why none was made ('nothing', 'too_large'
    or 'bad_file').
    @returns {{ blob: Blob, name: string, at: number, counts: { boards, tasks, notes, meetings } }} */
export function makeBackup(now = Date.now()) {
  const doc = backupDocument(now);
  const r = doc.records;
  if (!r.lists.some((l) => (l.status ?? 'active') === 'active')) {
    /* no board of the person's own is in use: the boards in use are shared ones, which stay out */
    if (!r.lists.length && !r.tasks.length && !r.notes.length && !r.meetings.length) {
      throw new ImportError('nothing', sharedBoards()
        ? 'Only shared boards are on this device, and shared boards are not in a backup.'
        : 'There is nothing on this device to back up.');
    }
    /* notes, meetings or archived boards are still worth a file. A restore
       needs one board in use, as the app always has one: an empty one stands in. */
    r.lists.unshift({ id: uid(), name: 'Board', lanes: defaultLanes(), status: 'active', archivedAt: null, deletedAt: null });
  }
  if (r.tasks.length + r.notes.length + r.meetings.length > MAX_RECORDS) {
    throw new ImportError('too_large', `There are more than ${MAX_RECORDS.toLocaleString('en-GB')} tasks, notes and meetings on this device, which is more than a backup can hold. Empty Deleted, then try again.`);
  }
  const blob = new Blob([JSON.stringify(doc)], { type: 'application/json' });
  if (blob.size > MAX_FILE_BYTES) {
    throw new ImportError('too_large', 'What is on this device makes a file too large to restore. Empty Deleted or remove old meetings, then try again.');
  }
  try { readDocument(JSON.parse(JSON.stringify(doc)), now); } catch (e) {   // what a restore would refuse
    throw new ImportError('bad_file', `A file made from what is on this device would not restore, so none was made${e?.message ? ` (${e.message.replace(/ ?Nothing was changed\.$/, '').replace(/\.$/, '')})` : ''}.`);
  }
  return { blob, name: backupFileName(now), at: now, counts: countsOf(r) };
}

/* ── Validation ──────────────────────────────────────────────────────── */

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const SPEAKER = /^[A-Za-z0-9][\w .-]{0,39}$/;       // 'S1'; never '__proto__'
const ISO_DATE = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const STATUSES = ['active', 'archived', 'deleted'];
const RECURS = RECUR_OPTIONS.map(([v]) => v);
const REMINDERS = REMINDER_OPTIONS.map(([v]) => v);
const SOURCES = ['recording', 'pasted', 'file'];
const ACTION_STATUSES = ['proposed', 'added', 'dismissed'];
const LONG = 2_000_000;                             // a transcript or a note body

const bad = (what) => { throw new ImportError('bad_file', `This file is damaged (${what}). Nothing was changed.`); };
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const obj = (v, what) => (isObj(v) ? v : bad(what));
const list = (v, what) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : bad(what));
const idOf = (v, what) => (typeof v === 'string' && ID.test(v) ? v : bad(`${what} without a valid id`));
const text = (v, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');
const flag = (v) => v === true;
const time = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : null);
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);
const count = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
const date = (v) => (typeof v === 'string' && ISO_DATE.test(v) ? v : null);
const pick = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);
const tagsOf = (v) => normalizeTags(list(v, 'labels that are not a list').filter((x) => typeof x === 'string').map((x) => x.slice(0, 64)));
function unique(items, what) {
  const seen = new Set();
  items.forEach((x) => { if (seen.has(x.id)) bad(`two ${what} with the same id`); seen.add(x.id); });
  return items;
}

/** status, archivedAt, deletedAt in the combinations the store writes. */
function lifecycle(r, now) {
  const status = pick(r.status, STATUSES, 'active');
  return {
    status,
    archivedAt: status === 'archived' ? time(r.archivedAt) ?? now : null,
    deletedAt: status === 'deleted' ? time(r.deletedAt) ?? now : null,   // never null: purgeDeleted() would drop it at once
  };
}

function stamps(r, now) {
  const createdAt = time(r.createdAt) ?? now;
  return { createdAt, updatedAt: Math.max(createdAt, time(r.updatedAt) ?? createdAt) };
}

const checkItems = (v, field, what) => list(v, what).map((c) => {
  obj(c, what);
  return { id: idOf(c.id, what), [field]: text(c[field]), done: flag(c.done) };
});

function cleanBoard(r, now) {
  obj(r, 'a board that is not a record');
  let lanes = unique(list(r.lanes, 'lanes that are not a list').map((l) => {
    obj(l, 'a lane that is not a record');
    return { id: idOf(l.id, 'a lane'), name: text(l.name, 80).trim() || 'Lane' };
  }), 'lanes');
  if (!lanes.length) lanes = defaultLanes();
  if (!lanes.some((l) => l.id === DONE_LANE)) lanes.push({ id: DONE_LANE, name: 'Done' });
  if (lanes.length === 1) lanes.unshift({ id: 'backlog', name: 'Backlog' });   // a board always has a lane beside Done
  lanes = [...lanes.filter((l) => l.id !== DONE_LANE), lanes.find((l) => l.id === DONE_LANE)];   // Done is always last
  return {
    id: idOf(r.id, 'a board'), name: text(r.name, 80).trim() || 'Board', lanes,
    ...(Number.isFinite(r.position) ? { position: r.position } : {}),   // 1.7.0 (BUG-73): its place among the boards; absent before 1.7.0
    ...lifecycle(r, now),
  };
}

function cleanPriority(r) {
  obj(r, 'a priority that is not a record');
  const id = idOf(r.id, 'a priority');
  if (id === 'none') bad('a priority called none');
  return { id, name: text(r.name, 24).trim() || 'Priority', color: pick(r.color, PRIORITY_COLORS, 'gray') };
}

const who = (v) => (typeof v === 'string' && ID.test(v) ? v : null);   // a person's code (sync.js, finisherCode)
function cleanTask(r, i, ctx) {
  obj(r, 'a task that is not a record');
  const board = ctx.boards.get(r.listId) || ctx.firstBoard;
  const lane = board.lanes.some((l) => l.id === r.lane) ? r.lane : (board.lanes.find((l) => l.id !== DONE_LANE) || board.lanes[0]).id;
  const due = date(r.due);
  const start = date(r.start);
  const o = r.origin;
  const origin = isObj(o) && typeof o.listId === 'string' && ID.test(o.listId)
    ? { listId: o.listId, lane: typeof o.lane === 'string' && ID.test(o.lane) ? o.lane : lane, order: num(o.order, 0) }
    : null;
  const f = r.from;
  const from = isObj(f) && typeof f.meetingId === 'string' && ID.test(f.meetingId) && typeof f.actionId === 'string' && ID.test(f.actionId)
    ? { meetingId: f.meetingId, actionId: f.actionId }
    : null;
  const life = lifecycle(r, ctx.now);
  return {
    id: idOf(r.id, 'a task'), listId: board.id, lane,
    title: text(r.title).trim() || 'Untitled', done: flag(r.done), order: num(r.order, i),
    priority: ctx.priorities.has(r.priority) ? r.priority : 'none',
    tags: tagsOf(r.tags), subtasks: checkItems(r.subtasks, 'title', 'a subtask'),
    ...(typeof r.importKey === 'string' && r.importKey ? { importKey: r.importKey.slice(0, 200) } : {}),
    /* kept absent when absent: that is how a record written before 1.7.0 is told apart (src/sync.js) */
    ...(typeof r.description === 'string' ? { description: sanitize(r.description.slice(0, DESCRIPTION_MAX)) } : {}),
    start: start && (!due || start <= due) ? start : null, due,
    dueTime: due && typeof r.dueTime === 'string' && HHMM.test(r.dueTime) ? r.dueTime : null,
    recur: due ? pick(r.recur, RECURS, 'none') : 'none',
    reminder: due ? pick(r.reminder, REMINDERS, null) : null,
    reminderFiredAt: time(r.reminderFiredAt),
    recurDay: due && Number.isInteger(r.recurDay) && r.recurDay >= 1 && r.recurDay <= 31 ? r.recurDay : null,
    completedCount: count(r.completedCount), lastCompletedAt: time(r.lastCompletedAt),
    /* 1.7.0 part J: absent stays absent, as with the description above */
    ...('startedAt' in r ? { startedAt: time(r.startedAt) } : {}),
    ...('doneAt' in r ? { doneAt: flag(r.done) ? time(r.doneAt) : null } : {}),
    ...('doneBy' in r ? { doneBy: flag(r.done) ? who(r.doneBy) : null } : {}),
    ...(Array.isArray(r.completions) ? { completions: r.completions.filter((c) => isObj(c) && time(c.at)).slice(-400).map((c) => ({ at: time(c.at), ...(who(c.by) ? { by: c.by } : {}) })) } : {}),
    ...life, origin: life.status === 'active' ? null : origin, from,
    ...stamps(r, ctx.now),
  };
}

function cleanNote(r, i, ctx) {
  obj(r, 'a note that is not a record');
  return {
    id: idOf(r.id, 'a note'), order: num(r.order, i),
    title: text(r.title), body: sanitize(text(r.body, LONG)),
    color: pick(r.color, NOTE_COLORS, null), tags: tagsOf(r.tags),
    checklist: r.checklist === null || r.checklist === undefined ? null : checkItems(r.checklist, 'text', 'a checklist item'),
    ...lifecycle(r, ctx.now), ...stamps(r, ctx.now),
  };
}

function cleanTranscript(r, now) {
  const speakers = {};
  Object.entries(isObj(r.speakers) ? r.speakers : {}).forEach(([label, name]) => {
    if (!SPEAKER.test(label)) bad('a speaker label');
    speakers[label] = typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : null;
  });
  const segments = list(r.segments, 'a transcript that is not a list').map((s) => {
    obj(s, 'a transcript line that is not a record');
    if (typeof s.speaker !== 'string' || !SPEAKER.test(s.speaker)) bad('a speaker label');
    if (!Object.hasOwn(speakers, s.speaker)) speakers[s.speaker] = null;
    return { id: idOf(s.id, 'a transcript line'), speaker: s.speaker, startMs: Number.isFinite(s.startMs) && s.startMs >= 0 ? s.startMs : null, text: text(s.text, LONG).trim() };
  }).filter((s) => s.text);
  return {
    source: pick(r.source, SOURCES, 'pasted'),
    fileName: typeof r.fileName === 'string' && r.fileName ? r.fileName.slice(0, 200) : null,
    segments, speakers, ...stamps(r, now),
  };
}

const lines = (v) => list(v, 'minutes that are not a list').filter((x) => typeof x === 'string').map((x) => x.slice(0, 4000));

function cleanMeeting(r, i, ctx) {
  obj(r, 'a meeting that is not a record');
  const transcript = isObj(r.transcript) ? cleanTranscript(r.transcript, ctx.now) : null;
  const m = r.minutes;
  const minutes = transcript && isObj(m) ? {
    summary: text(m.summary, 20000), decisions: lines(m.decisions), openQuestions: lines(m.openQuestions),
    generatedAt: time(m.generatedAt) ?? ctx.now,
    transcriptUpdatedAt: time(m.transcriptUpdatedAt) ?? 0,   // unknown ⇒ shown as out of date
  } : null;
  const actions = unique(list(r.actions, 'actions that are not a list').map((a) => {
    obj(a, 'an action that is not a record');
    return {
      id: idOf(a.id, 'an action'), title: text(a.title).trim(), due: date(a.due),
      priority: ctx.priorities.has(a.priority) ? a.priority : 'none',
      excerpt: text(a.excerpt, 4000), status: pick(a.status, ACTION_STATUSES, 'proposed'),
      taskId: typeof a.taskId === 'string' && ID.test(a.taskId) ? a.taskId : null,
      ...(typeof a.proposedTitle === 'string' && a.proposedTitle.trim() ? { proposedTitle: text(a.proposedTitle).trim() } : {}),   // 1.7.0 (BUG-75)
    };
  }).filter((a) => a.title), 'actions');
  return {
    id: idOf(r.id, 'a meeting'), title: text(r.title), ...stamps(r, ctx.now),
    recording: null, transcript, minutes, actions,
    jobs: { transcribe: null, summarise: null }, lastError: null,
    ...lifecycle(r, ctx.now),
  };
}

/* What the import guide remembers (PRD 1.7.0 §06.4), from a file or from
   sync: rebuilt field by field like everything else. An entry that cannot
   be read is dropped; the rest stay. */
const laneChoice = (v) => (!isObj(v) ? null
  : v.kind === 'done' ? { kind: 'done' }
  : (v.kind === 'new' || v.kind === 'lane') && text(v.name, 80).trim() ? { kind: v.kind, name: text(v.name, 80).trim() }
  : null);
const labelChoice = (v) => (v === 'drop' ? 'drop'
  : isObj(v) && typeof v.priority === 'string' && ID.test(v.priority) ? { priority: v.priority }
  : 'keep');
const pairs = (v, max, clean) => (Array.isArray(v) ? v : []).slice(0, max)
  .filter((p) => Array.isArray(p) && typeof p[0] === 'string' && p[0].trim())
  .map((p) => [p[0].slice(0, 200), clean(p[1])]).filter((p) => p[1] !== null);
export function cleanLayouts(v) {
  const seen = new Set();
  return (Array.isArray(v) ? v : []).slice(0, 50).flatMap((r) => {
    if (!isObj(r) || typeof r.id !== 'string' || !ID.test(r.id) || seen.has(r.id) || typeof r.signature !== 'string' || !r.signature) return [];
    seen.add(r.id);
    const m = isObj(r.mapping) ? r.mapping : {};
    return [{
      id: r.id, name: text(r.name, 80).trim() || 'Import', signature: r.signature.slice(0, 80),
      columns: count(r.columns), part: typeof r.part === 'string' && r.part ? r.part.slice(0, 200) : null,
      mapping: Object.fromEntries(FIELD_KEYS.map((k) => [k, typeof m[k] === 'string' && m[k] ? m[k].slice(0, 200) : null])),
      lists: pairs(r.lists, 200, laneChoice), labels: pairs(r.labels, 500, labelChoice),
      dateOrder: pick(r.dateOrder, ['dmy', 'mdy'], null),
      archived: pick(r.archived, ['leave', 'archive', 'active'], 'leave'),
      repeats: pick(r.repeats, ['skip', 'import'], 'skip'),
      used: count(r.used), lastUsedAt: time(r.lastUsedAt),
    }];
  });
}

/** Untrusted → { lists, tasks, notes, meetings, settings } in the store's
    shape, or an ImportError('bad_file'). Pure: reads nothing, changes nothing. */
export function cleanRecords(raw, now = Date.now()) {
  obj(raw, 'no records');
  const settings = obj(raw.settings, 'no settings');
  const lists = unique(list(raw.lists, 'boards that are not a list').map((r) => cleanBoard(r, now)), 'boards');
  if (!lists.some((l) => l.status === 'active')) bad('no boards');   // archived and deleted ones do not count
  const rawTasks = list(raw.tasks, 'tasks that are not a list');
  const rawNotes = list(raw.notes, 'notes that are not a list');
  const rawMeetings = list(raw.meetings, 'meetings that are not a list');
  if (rawTasks.length + rawNotes.length + rawMeetings.length > MAX_RECORDS) bad('too many records');
  const priorities = unique(list(settings.priorities, 'priorities that are not a list').map(cleanPriority), 'priorities');
  const ctx = {
    now, firstBoard: lists.find((l) => l.status === 'active'),
    boards: new Map(lists.map((l) => [l.id, l])),
    priorities: new Set(priorities.map((p) => p.id)),
  };
  return {
    lists,
    tasks: unique(rawTasks.map((r, i) => cleanTask(r, i, ctx)), 'tasks'),
    notes: unique(rawNotes.map((r, i) => cleanNote(r, i, ctx)), 'notes'),
    meetings: unique(rawMeetings.map((r, i) => cleanMeeting(r, i, ctx)), 'meetings'),
    settings: {
      dateFormat: isDateFormat(settings.dateFormat) ? settings.dateFormat : null,   // null: keep this device's
      priorities,
      labels: tagsOf(settings.labels),
      ...(settings.imports !== undefined ? { imports: cleanLayouts(settings.imports) } : {}),
    },
  };
}

/** One record arriving by sync, cleaned like a record in a file (sync is
    untrusted input too). `around`: the boards and priorities it is read
    against. Throws an ImportError for a record that cannot be read. */
export function cleanRemote(kind, data, { lists, priorities, now = Date.now() }) {
  obj(data, 'a record that is not a record');
  const ctx = {
    now, firstBoard: lists.find((l) => (l.status ?? 'active') === 'active') || lists[0],
    boards: new Map(lists.map((l) => [l.id, l])),
    priorities: new Set(priorities.map((p) => p.id)),
  };
  if (kind === 'list') return cleanBoard(data, now);
  if (kind === 'task') { if (!ctx.firstBoard) bad('a task with no board'); return cleanTask(data, 0, ctx); }
  if (kind === 'note') return cleanNote(data, 0, ctx);
  if (kind === 'meeting') return cleanMeeting(data, 0, ctx);
  if (kind === 'settings') {
    return {
      dateFormat: isDateFormat(data.dateFormat) ? data.dateFormat : null,
      priorities: unique(list(data.priorities, 'priorities that are not a list').map(cleanPriority), 'priorities'),
      labels: tagsOf(data.labels),
      ...(data.imports !== undefined ? { imports: cleanLayouts(data.imports) } : {}),
    };
  }
  return bad('an unknown kind');
}

/* ── The copy kept before a first sign-in (PRD-accounts AC-06.5) ─────── */

export const BACKUP_KEY = 'stackd-v2-backup';
export const BACKUP_DAYS = 30;

/** Writes the slot before Merge or Use my account changes anything. */
export function keep(reason, now = Date.now()) {
  localStorage.setItem(BACKUP_KEY, JSON.stringify({ savedAt: now, reason, doc: exportDocument(now) }));
}
function slot() {
  try { const v = JSON.parse(localStorage.getItem(BACKUP_KEY)); return isObj(v) && isObj(v.doc) ? v : null; } catch { return null; }
}
export function info(now = Date.now()) {
  const v = slot();
  if (!v || now - v.savedAt > BACKUP_DAYS * 86400_000) return null;
  return { savedAt: v.savedAt, reason: v.reason, counts: countsOf(v.doc.records) };
}
export function purgeOld(now = Date.now()) { if (slot() && !info(now)) localStorage.removeItem(BACKUP_KEY); }
/** The kept document's records (validated again), for the caller to install signed out. */
export function backupRecords(now = Date.now()) { const v = slot(); return v ? readDocument(v.doc, now) : null; }
export const dropBackup = () => localStorage.removeItem(BACKUP_KEY);

const NOT_A_BACKUP = "This is not a Stack'd Minimalist backup. Nothing was changed.";

/** The parsed file → clean records, or an ImportError. Two other files that
    an app called Stack'd writes look like a backup to a person and are not
    one: each gets its own sentence. */
export function readDocument(doc, now = Date.now()) {
  if (isObj(doc) && doc.app === 'stackd-account-export') {
    throw new ImportError('not_stackd', 'This is the file from Export my data. It holds the account as the server keeps it and cannot be restored here. Nothing was changed.');
  }
  if (isObj(doc) && doc.format === 'stackd-backup') {
    throw new ImportError('not_stackd', "This is a backup of Stack'd Finance, not of Stack'd Minimalist. Nothing was changed.");
  }
  if (!isObj(doc) || doc.app !== FILE_APP || !Number.isInteger(doc.format)) {
    throw new ImportError('not_stackd', NOT_A_BACKUP);
  }
  if (doc.format > FILE_FORMAT) {
    throw new ImportError('newer', "This backup comes from a newer version of Stack'd. Update the app, then restore it. Nothing was changed.");
  }
  return cleanRecords(doc.records, now);
}

/* ── Restore ─────────────────────────────────────────────────────────── */

/** "Restore a backup": reads, validates and installs a backup file in
    place of what is on this device. `confirm`, when given, is asked first
    with what would happen and may resolve false to stop: nothing changes
    then and the result is null.
    @param {Blob} file
    @param {{ confirm?: (info: { counts, current, recordingsLost: number, exportedAt: number|null }) => boolean|Promise<boolean> }} [options]
    @returns {Promise<{ counts: { boards, tasks, notes, meetings } } | null>} */
export async function importFile(file, { confirm } = {}) {
  if (!canImport()) throw new ImportError('signed_in', 'Sign out on this device before restoring a backup. Nothing was changed.');
  if (file.size > MAX_FILE_BYTES) throw new ImportError('too_large', "This file is too large to be a Stack'd Minimalist backup. Nothing was changed.");
  let doc;
  try { doc = JSON.parse(await file.text()); } catch { throw new ImportError('not_stackd', NOT_A_BACKUP); }
  const records = readDocument(doc);
  const counts = countsOf(records);
  if (confirm) {
    const incoming = new Set(records.meetings.map((m) => m.id));
    const ok = await confirm({
      counts,
      current: countsOf(S),
      recordingsLost: S.meetings.filter((m) => m.recording && !incoming.has(m.id)).length,
      exportedAt: time(doc.exportedAt),
    });
    if (!ok) return null;
    /* the question can stay open a long time: another tab may have signed in meanwhile */
    if (!canImport()) throw new ImportError('signed_in', 'Sign out on this device before restoring a backup. Nothing was changed.');
  }
  try { replaceRecords(records); } catch {
    throw new ImportError('storage', 'There is not enough room on this device for the backup. Nothing was changed.');
  }
  return { counts };
}
