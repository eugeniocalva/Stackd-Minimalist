/* State, persistence, migration, selectors and mutations. Every mutation
   ends in commit() (save + re-render); UI-only changes use rerender(). The
   renderer is injected by app.js so this module never imports the view
   layer. Schema: docs/architecture.md §3. */

import { uid } from './util.js';
import {
  toISO, daysFrom, nextOccurrence, addDays, daysBetween, reminderInstant, isOverdue,
  defaultDateFormat, isDateFormat, setDefaultDateFormat, fmtDate, fmtClock, anchorDayOf } from './dates.js';
import { reminderKey } from './reminders.js';
import { sanitize, toText, isEmpty } from './richtext.js';

export const STORE_KEY = 'stackd-v2';
const LEGACY_KEY = 'stackd-v1';
export const RETENTION_DAYS = 30;
const RETENTION_MS = RETENTION_DAYS * 86400000;

/* Lanes are per board (1.4.3): list.lanes = [{ id, name }], in column
   order. The lane whose id is DONE_LANE is the board's Done lane: it is
   always the last column and cannot be renamed, moved or deleted, because
   completing a task means moving it there (PRD-improvements US-02). Other
   lanes are free. */
export const DONE_LANE = 'done';
export const defaultLanes = () => [
  { id: 'backlog', name: 'Backlog' },
  { id: 'inprogress', name: 'In Progress' },
  { id: DONE_LANE, name: 'Done' },
];
export const lanesOf = (listId) => listById(listId)?.lanes || defaultLanes();
export const laneName = (listId, laneId) => lanesOf(listId).find((l) => l.id === laneId)?.name || laneId;
/** Where new and reopened tasks land: the board's first lane that is not Done. */
export const firstLane = (listId) => (lanesOf(listId).find((l) => l.id !== DONE_LANE) || lanesOf(listId)[0]).id;
/** Where a card that is not done goes: the board's first lane that is not
    Done. A board left with only Done (its other lanes all removed,
    PRD-improvements US-02) gets a Backlog back first. The caller commits. */
export function workLane(listId) {
  const list = listById(listId);
  if (!list) return firstLane(listId);
  const lane = list.lanes.find((l) => l.id !== DONE_LANE);
  if (lane) return lane.id;
  const id = list.lanes.some((l) => l.id === 'backlog') ? uid() : 'backlog';
  list.lanes.unshift({ id, name: 'Backlog' });
  return id;
}
/** The given lane if the board has it, else the work lane (see above). */
const laneOr = (listId, laneId) => (lanesOf(listId).some((l) => l.id === laneId) ? laneId : workLane(listId));
/** A lane id the board has: the given one, else its first lane. */
export const validLane = (listId, laneId) => (lanesOf(listId).some((l) => l.id === laneId) ? laneId : firstLane(listId));
/** Active tasks in a lane. */
export const laneTaskCount = (listId, laneId) =>
  S.tasks.filter((t) => t.status === 'active' && t.listId === listId && t.lane === laneId).length;
/* Task sort: manual order, or a field with a direction. [value, menu label, button label] */
export const TASK_SORTS = [
  ['manual', 'Manual', 'Sort'],
  ['due-asc', 'Due date · soonest first', 'Due · soonest'], ['due-desc', 'Due date · latest first', 'Due · latest'],
  ['priority-desc', 'Priority · high first', 'High first'], ['priority-asc', 'Priority · low first', 'Low first'],
];
export const isManualSort = () => S.sort === 'manual';
/* All open tasks (decisions 117 to 125): the order of the days. [value, label] */
export const AGENDA_SORTS = [['soonest', 'Soonest first'], ['latest', 'Latest first']];
/* Priority levels are user-configurable (Settings): S.priorities, highest
   first. 'none' is implicit and always sorts last. */
export const PRIORITY_COLORS = ['red', 'amber', 'green', 'blue', 'violet', 'gray'];
const defaultPriorities = () => [
  { id: 'high', name: 'High', color: 'red' },
  { id: 'medium', name: 'Medium', color: 'amber' },
  { id: 'low', name: 'Low', color: 'blue' },   // 1.7.0 (decision 133): grey looked like an unselected chip
];
export const THEMES = ['light', 'dark', 'system'];
/* Notes (docs/prd-notes.md): list order and the composer draft's own key. */
export const NOTES_SORTS = [
  ['manual', 'Manual'],
  ['created-desc', 'Created · newest first'], ['created-asc', 'Created · oldest first'],
  ['updated-desc', 'Edited · newest first'], ['updated-asc', 'Edited · oldest first'],
];
export const NOTE_COLORS = PRIORITY_COLORS;
export const NOTE_DRAFT_KEY = 'stackd-note-draft';
/* Meetings (docs/prd-meetings.md, architecture §19): list order, the
   recording cap, the plan tiers and the proxy the AI steps talk to. */
export const MEETINGS_SORTS = [
  ['created-desc', 'Newest first'], ['created-asc', 'Oldest first'], ['title-asc', 'Title A–Z'],
];
export const MAX_RECORDING_MS = 30 * 60 * 1000;
export const PLAN_TIERS = ['free', 'plus', 'pro', 'max'];
/* The PRD's plan table (AC-12.1); the proxy's plans.js is the one that counts,
   this is what the cards show. Prices are the fallback when the store has
   not answered (and on the web). */
export const PLAN_POOLS = { plus: { hours: 8, summaries: 20 }, pro: { hours: 16, summaries: 50 }, max: { hours: 24, summaries: 100 } };
export const PLAN_PRICES = { plus: '€9.99', pro: '€19.99', max: '€29.99' };
export const planName = (tier) => ({ free: 'Free', plus: 'Plus', pro: 'Pro', max: 'Max', tester: 'Tester' }[tier] || 'Free');
export const PROXY_URL = 'https://minimalist-api.stackdplatform.com';
/** Which version of the two notices about where a meeting's data is sent a device has shown. */
const NOTICES = 2;
/* A low-value constant that stops drive-by use of the proxy; the subscriber
   entitlement is the real gate (architecture §20). Must equal the Worker's
   APP_TOKEN secret. */
export const APP_TOKEN = 'stackd-app-2026-10';
export const proxyUrl = () => S.ai.proxyUrl || PROXY_URL;
/* reminder = minutes before the due time; null = none */
export const REMINDER_OPTIONS = [
  [null, 'None'], [0, 'At time of due'], [10, '10 minutes before'],
  [60, '1 hour before'], [1440, '1 day before'], [2880, '2 days before'],
];
export const reminderLabel = (m) => (REMINDER_OPTIONS.find(([v]) => v === m) || REMINDER_OPTIONS[0])[1];

/* ── State ───────────────────────────────────────────────────────────── */

/* v1 reminder presets were time-of-day labels with no date behind them. */
const V1_REMINDER_TIME = { 'Morning · 9:00 AM': '09:00', 'Noon · 12:00 PM': '12:00', 'Evening · 6:00 PM': '18:00' };

/* S is built at module load; everything migrate() touches must be declared above. */
export let S = migrate();

/* transient UI state (not persisted) */
/** The page the app opens on, on every device: All open tasks (PRD 1.7.0
    decision 149). It was the last open board until build 31. */
export const HOME = 'all';
/** Coming back after this long opens HOME again (decision 151); sooner, the
    app is where it was left. */
export const AWAY_MS = 30 * 60_000;
export const UI = {
  screen: HOME,          // 'all' | 'stats' | 'lists' | 'list' | 'detail' | 'folders' | 'settings' | 'notes' | 'note' | 'meetings' | 'meeting'
  folder: 'archived',    // which tab the folders screen shows
  folderKind: 'tasks',   // 'tasks' | 'notes' | 'meetings' | 'boards' — segment inside a folder
  menuSlide: false,      // the next render of the main menu slides in from the left (swipe)
  settingsPage: null,    // a page under Settings: 'backup' | 'remembered' (ui/data.js); null is Settings itself
  settingsScroll: null,  // { area, main }: where Settings was scrolled when such a page was opened, to come back to
  detailId: null,        // task id on 'detail', note id on 'note', meeting id on 'meeting'
  transcriptAll: false,  // meeting detail: the transcript is expanded past its first lines
  recorder: null,        // { meetingId } while a recording runs (ui/recorder.js owns the session)
  recorderDenied: false, // the microphone permission was refused on the last attempt
  sortMenu: false,
  detailFrom: null,      // 'all' or 'stats' when a card was opened from All open tasks or Statistics, so Back returns there
  lastPage: HOME,        // the last top-level page shown: the menu marks All open tasks when it is 'all' (decision 130)
  refocusAddsub: false,
  composer: { expanded: false, formatOpen: false, focus: null },   // Notes composer; focus = field to refocus after a render
  query: '',             // search text of the current screen; cleared on screen / board change
  queryKey: null,        // which screen / board the query belongs to (ui/search.js queryFor)
  tagFilter: null,       // Notes: tag chip filter
  searchOpen: false,     // mobile: search field expanded from its icon
  searchFocus: false,    // refocus the search field after the next render
  searchCaret: null,     // [start, end] to restore with it
};
export const isDesktop = window.matchMedia('(min-width: 900px)');

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
/* A full storage (about 5 MB, some 10,000 tasks) must not stop the app
   without a word (testing report BUG-18): the change stays in memory, and
   the hook says once that it could not be saved. */
let saveFailed = () => {};
let saidAt = 0;
/* 1.7.0 (BUG-32): said again while saving keeps failing, at most every 5 minutes, never at every change */
const SAY_AGAIN_MS = 5 * 60000;
export function setSaveFailed(fn) { saveFailed = fn; }
const write = () => localStorage.setItem(STORE_KEY, JSON.stringify(S));   // throws when storage refuses
/** → true when it is on the device. */
export function save() {
  try { write(); return true; }
  catch (e) {
    /* review: at most every 5 minutes, even when a save worked in between (near the limit some do) */
    if (Date.now() - saidAt >= SAY_AGAIN_MS) { saidAt = Date.now(); saveFailed(e); }
    return false;
  }
}
/** A meeting as it is on the device now: another tab of the website may have written it. */
export const storedMeeting = (id) => read(STORE_KEY)?.meetings?.find((m) => m.id === id) || null;

let renderer = () => {};
let afterCommit = () => {};
export function setRenderer(fn) { renderer = fn; }
/** Runs after every commit (app.js wires native reminder sync here). The
    hook must never commit or re-render itself. */
export function setAfterCommit(fn) { afterCommit = fn; }
export function rerender() { renderer(); }
export function commit() { const kept = save(); renderer(); afterCommit(); return kept; }

/* ── Migration ───────────────────────────────────────────────────────── */

function migrate() {
  const v2 = read(STORE_KEY);
  if (v2) return withSettings(v2);
  const v1 = read(LEGACY_KEY);
  const state = withSettings(v1 ? upgradeV1(v1) : seed());
  localStorage.setItem(STORE_KEY, JSON.stringify(state)); // v1 key is left for rollback
  return state;
}

/** Settings fields added after v2 shipped, at their defaults. */
function withSettings(state) {
  state.theme ??= 'system';
  state.priorities ??= defaultPriorities();
  /* 1.7.0 (decision 133): the default Low turns from grey to blue, once; a colour chosen after that stays */
  if (!state.lowBlue) {
    const low = state.priorities.find((p) => p.id === 'low');
    if (low?.color === 'gray') low.color = 'blue';
    state.lowBlue = true;
  }
  state.labels ??= [];   // labels created in Settings; tags on tasks count too
  /* 1.7.0: when a backup file was last made here. It belongs to this device:
     not in the file, not synced, and a restore leaves it alone. */
  state.lastFileBackupAt ??= null;
  /* 1.7.0: what the import guide remembers, one entry per file layout
     (PRD §06.4). It travels with priorities and labels: synced, and in a
     backup. */
  if (!Array.isArray(state.importLayouts)) state.importLayouts = [];
  /* Notes (1.4.0): no migration, just defaults */
  state.notes ??= [];
  state.notesSort ??= 'created-desc';
  /* 1.7.0: All open tasks opens soonest first; this device's own choice, not synced */
  if (!AGENDA_SORTS.some(([v]) => v === state.agendaSort)) state.agendaSort = 'soonest';
  /* 1.4.2: task sorts carry a direction; the old field-only values map to their old order */
  if (state.sort === 'due') state.sort = 'due-asc';
  else if (state.sort === 'priority') state.sort = 'priority-desc';
  else if (!TASK_SORTS.some(([v]) => v === state.sort)) state.sort = 'manual';
  /* 1.4.3: lanes per board; boards from before carry the three built-in lanes.
     1.6.0: Done is pinned last (a board that moved it gets it back there),
     and a board has a status of its own, so it can be archived or deleted
     with its cards inside (PRD-improvements US-02, US-10). */
  state.lists.forEach((l) => {
    l.lanes ??= defaultLanes();
    const i = l.lanes.findIndex((x) => x.id === DONE_LANE);
    if (i !== -1 && i !== l.lanes.length - 1) l.lanes.push(...l.lanes.splice(i, 1));
    if (l.status !== 'archived' && l.status !== 'deleted') l.status = 'active';
    l.archivedAt = l.status === 'archived' ? (l.archivedAt ?? Date.now()) : null;
    l.deletedAt = l.status === 'deleted' ? (l.deletedAt ?? Date.now()) : null;
  });
  if (state.lists.length && !state.lists.some((l) => l.status === 'active')) {
    Object.assign(state.lists[0], { status: 'active', archivedAt: null, deletedAt: null });
  }
  if (state.lists.length && state.lists.find((l) => l.id === state.currentList)?.status !== 'active') {
    state.currentList = state.lists.find((l) => l.status === 'active').id;
  }
  /* Meetings (1.5.0): defaults only. The plan cache keeps its subscriber id
     across loads; everything else in it is overwritten by the proxy. */
  state.meetings ??= [];
  if (!MEETINGS_SORTS.some(([v]) => v === state.meetingsSort)) state.meetingsSort = 'created-desc';
  state.ai = { proxyUrl: null, disclosed: false, disclosedAudio: false, consented: false, notices: 0, ...(state.ai || {}) };
  /* the notices before the first Transcribe and Summarise changed (PRD 1.7.0
     decision 168): whoever saw the old ones sees each of the new ones once */
  if (state.ai.notices !== NOTICES) Object.assign(state.ai, { disclosed: false, disclosedAudio: false, notices: NOTICES });
  state.plan = {
    tier: 'free', subscriberId: randomSubscriberId(), renewsAt: null,
    audioSecondsLeft: 0, audioSecondsTotal: 0, summariesLeft: 0, summariesTotal: 0, checkedAt: 0,
    onSale: false,                       // are plans on sale, as the server last said (PRD 1.7.0 decision 162)
    ...(state.plan || {}),
  };
  if (!PLAN_TIERS.includes(state.plan.tier) && state.plan.tier !== 'tester') state.plan.tier = 'free';   // 1.7.0 (BUG-46): a tester stays one across launches
  if (!isDateFormat(state.dateFormat)) state.dateFormat = defaultDateFormat();
  setDefaultDateFormat(state.dateFormat);   // every date the app writes follows it
  return state;
}

function upgradeV1(v1) {
  const now = Date.now();
  return {
    ...v1,
    version: 2,
    tasks: (v1.tasks || []).map((t) => {
      const time = V1_REMINDER_TIME[t.reminder];
      const hasSchedule = !!(t.due && time);
      const task = {
        ...blankTask(t.listId, t.title),
        ...t,
        dueTime: hasSchedule ? time : null,
        reminder: hasSchedule ? 0 : null,
        createdAt: now, updatedAt: now,
      };
      armReminder(task, now);
      return task;
    }),
  };
}

/** A task with every v2 field at its default. */
export function blankTask(listId, title, extra = {}) {
  const now = Date.now();
  return {
    id: uid(), listId, lane: 'backlog', title, done: false, order: 0,
    priority: 'none', tags: [], subtasks: [],
    description: '',                         // sanitised like a note body (1.7.0); a task from before has no such field
    start: null, due: null, dueTime: null, recur: 'none', reminder: null, reminderFiredAt: null,
    recurDay: null,                          // day of the month a monthly / yearly series is set for (BUG-06)
    completedCount: 0, lastCompletedAt: null,
    startedAt: null, doneAt: null, doneBy: null,   // when work on it began and ended (1.7.0 part J, stampWork); a card from before has neither
    status: 'active', archivedAt: null, deletedAt: null, origin: null,
    from: null,                              // { meetingId, actionId } when made from an action card (1.5.0)
    createdAt: now, updatedAt: now,
    ...extra,
  };
}

/** A note with every field at its default (schema: docs/architecture.md §10). */
export function blankNote(extra = {}) {
  const now = Date.now();
  return {
    id: uid(), order: 0, title: '', body: '', color: null, tags: [], checklist: null,
    status: 'active', archivedAt: null, deletedAt: null,
    createdAt: now, updatedAt: now,
    ...extra,
  };
}

/** A meeting with every field at its default (schema: docs/architecture.md
    §19). The title is '' until the user types one; meetingTitle() shows the
    dated default meanwhile, so it follows the Date format setting live. */
export function blankMeeting(extra = {}) {
  const now = Date.now();
  return {
    id: uid(), title: '', createdAt: now, updatedAt: now,
    recording: null, transcript: null, minutes: null, actions: [],
    jobs: { transcribe: null, summarise: null }, lastError: null,
    status: 'active', archivedAt: null, deletedAt: null,
    ...extra,
  };
}
export const defaultMeetingTitle = (ts) => `Meeting · ${fmtDate(ts)} ${fmtClock(ts)}`;
export const meetingTitle = (m) => m.title.trim() || defaultMeetingTitle(m.createdAt);

/* — composer draft: its own key, no commit, no render — */

export const blankDraft = () => ({ title: '', body: '', color: null, tags: [], checklist: null });

export function loadDraft() {
  const d = read(NOTE_DRAFT_KEY);
  if (!d || typeof d !== 'object') return null;
  const draft = { ...blankDraft(), ...d, body: sanitize(d.body), tags: normalizeTags(d.tags || []) };
  if (!NOTE_COLORS.includes(draft.color)) draft.color = null;
  if (draft.checklist !== null && !Array.isArray(draft.checklist)) draft.checklist = null;
  return draft;
}
export function saveDraft(draft) {
  try { localStorage.setItem(NOTE_DRAFT_KEY, JSON.stringify({ ...draft, savedAt: Date.now() })); } catch { /* storage full or unavailable: the in-memory draft still works */ }
}
export function clearDraft() { localStorage.removeItem(NOTE_DRAFT_KEY); }

function seed() {
  const work = 'work', personal = 'personal', shopping = 'shopping', family = 'family';
  let o = 0;
  const t = (listId, title, extra = {}) => blankTask(listId, title, { order: o++, ...extra });
  return {
    version: 2,
    onboarded: false,
    currentList: work,
    view: 'list',
    sort: 'manual',
    lastAuto: null,
    lists: [
      { id: work, name: 'Work', lanes: defaultLanes() },
      { id: personal, name: 'Personal', lanes: defaultLanes() },
      { id: shopping, name: 'Shopping' },
      { id: family, name: 'Family' },
    ],
    tasks: [
      t(work, 'Prepare Q3 review deck', {
        due: daysFrom(7), dueTime: '09:00', reminder: 0, priority: 'high', tags: ['q3'], lane: 'inprogress',
        subtasks: [
          { id: uid(), title: 'Pull revenue numbers', done: true },
          { id: uid(), title: 'Outline the narrative', done: true },
          { id: uid(), title: 'Design summary slides', done: false },
          { id: uid(), title: 'Dry-run with team', done: false },
        ],
      }),
      t(work, 'Email vendor about contract renewal', { due: daysFrom(0), tags: ['vendor'], lane: 'inprogress' }),
      t(work, 'Book 1:1s for next sprint', { priority: 'medium', tags: ['team'] }),
      t(work, 'Draft launch announcement', { due: daysFrom(9), tags: ['launch', 'comms'] }),
      t(work, 'Research analytics tools', { priority: 'low', tags: ['tooling'] }),
      t(work, 'Send weekly status update', { done: true, lane: 'done' }),
      t(personal, 'Call the dentist', { due: daysFrom(0), tags: ['health'] }),
      t(personal, 'Pick up dry cleaning', { tags: ['errand'] }),
      t(personal, 'Plan weekend trip', {}),
      t(personal, 'Water the plants', { done: true, lane: 'done' }),
      t(shopping, 'Milk and eggs', {}),
      t(shopping, 'Birthday card for Sam', { due: daysFrom(2) }),
      t(shopping, 'Replace desk lamp', { priority: 'low' }),
      t(family, 'Schedule school pickup rotation', { due: daysFrom(1) }),
      t(family, 'Fix the bike tire', {}),
    ],
  };
}

/* ── Selectors (active tasks only unless named otherwise) ────────────── */

export const listById = (id) => S.lists.find((l) => l.id === id);        // any status
export const taskById = (id) => S.tasks.find((t) => t.id === id);      // any status
/* A board is live unless it was archived or deleted; its cards go with it
   (PRD-improvements US-10), so "active" for a task also means a live board. */
const isLive = (l) => !!l && (l.status ?? 'active') === 'active';
export const activeLists = () => S.lists.filter(isLive);
export const folderBoards = (status) => {
  const key = status === 'archived' ? 'archivedAt' : 'deletedAt';
  return S.lists.filter((l) => l.status === status).sort((a, b) => b[key] - a[key]);
};
/** Cards that travel with the board: the ones on it when it left (or now). */
export const boardCardCount = (listId) => S.tasks.filter((t) => t.listId === listId && t.status === 'active').length;
const active = () => {
  const away = new Set(S.lists.filter((l) => !isLive(l)).map((l) => l.id));
  return S.tasks.filter((t) => t.status === 'active' && !away.has(t.listId));
};
export const tasksOf = (listId) => active().filter((t) => t.listId === listId);
export const openCount = (listId) => tasksOf(listId).filter((t) => !t.done).length;
/** The colour of a count (decision 131): 'overdue' when one of these open
    cards is past its day, or past its time today; else 'today' when one is
    due today; else ''. */
export function dueTone(tasks, now = new Date()) {
  const today = daysFrom(0);
  let tone = '';
  for (const t of tasks) {
    if (t.done || !t.due || t.due > today) continue;
    if (t.due < today || isOverdue(t.due, t.dueTime, now)) return 'overdue';
    tone = 'today';
  }
  return tone;
}
export const boardDueTone = (listId) => dueTone(tasksOf(listId));
/** Deleted itself, or sitting on a deleted board. */
const isGone = (x) => x.status === 'deleted' || (x.listId !== undefined && listById(x.listId)?.status === 'deleted');

export function folderTasks(status) {
  const key = status === 'archived' ? 'archivedAt' : 'deletedAt';
  return S.tasks.filter((t) => t.status === status).sort((a, b) => b[key] - a[key]);
}

/* tags and notes share one pool (PRD-notes Q3) */
const tagged = () => [...S.tasks, ...S.notes].filter((x) => !isGone(x));
export const allTags = () => normalizeTags([...S.labels, ...tagged().flatMap((x) => x.tags)]);

/** A board's own tags, in small letters: any tag on one of its active cards
    (PRD 1.7.0 decisions 132 and 161). */
export const boardTags = (listId) => new Set(S.tasks.filter((t) => t.status === 'active' && t.listId === listId).flatMap((t) => t.tags.map((x) => x.toLowerCase())));

const sameTag = (a, b) => a.toLowerCase() === b.toLowerCase();
/** Non-deleted tasks and notes carrying the tag (case-insensitive). */
export const tagUseCount = (name) => tagged().filter((x) => own(x) && x.tags.some((t) => sameTag(t, name))).length;
/* 1.7.0 (BUG-35): my priority levels and labels are mine: cards on a board
   shared with me keep theirs, are not counted and are not changed (AC-12.10) */
const own = (x) => !listById(x.listId)?.share;
/** 1.7.0 (BUG-35, review): the labels Settings lists: mine, not those only cards on a shared board carry */
export const ownTags = () => normalizeTags([...S.labels, ...tagged().filter(own).flatMap((x) => x.tags)]);

/* — notes — */

export const noteById = (id) => S.notes.find((n) => n.id === id);   // any status
export const activeNotes = () => S.notes.filter((n) => n.status === 'active');

/** Manual: by order. Date sorts: by the field, ties by order. */
export function sortedNotes(sort = S.notesSort) {
  const ns = activeNotes();
  const [field, dir] = sort === 'manual' ? [null, 1]
    : [sort.startsWith('updated') ? 'updatedAt' : 'createdAt', sort.endsWith('asc') ? 1 : -1];
  ns.sort((a, b) => {
    if (field && a[field] !== b[field]) return (a[field] - b[field]) * dir;
    if (a.order !== b.order) return a.order - b.order;
    return b.createdAt - a.createdAt;          // equal positions (a restored note): newer first
  });
  return ns;
}

export const checklistProgress = (n) => (n.checklist && n.checklist.length
  ? { done: n.checklist.filter((c) => c.done).length, total: n.checklist.length } : null);

/** Open items first, then ticked ones, each in authoring order (PRD-notes Q14). */
export const sortedChecklist = (items) => [...items.filter((c) => !c.done), ...items.filter((c) => c.done)];

export const noteIsEmpty = (n) =>
  !n.title.trim() && toText(n.body).trim() === '' && !(n.checklist || []).some((c) => c.text.trim());

/** Row / detail title: the title, else the body's first line, else the first
    checklist item, else 'Untitled'. */
export function noteTitle(n) {
  return n.title.trim() || toText(n.body).split('\n').find((l) => l.trim())?.trim()
    || (n.checklist || []).map((c) => c.text.trim()).find(Boolean) || 'Untitled';
}

export function folderNotes(status) {
  const key = status === 'archived' ? 'archivedAt' : 'deletedAt';
  return S.notes.filter((n) => n.status === status).sort((a, b) => b[key] - a[key]);
}
/* — meetings — */

export const meetingById = (id) => S.meetings.find((m) => m.id === id);   // any status
export const activeMeetings = () => S.meetings.filter((m) => m.status === 'active');

/** Date sorts by createdAt; title sort is case-insensitive, ties newest first. */
export function sortedMeetings(sort = S.meetingsSort) {
  const ms = activeMeetings();
  if (sort === 'title-asc') {
    ms.sort((a, b) => meetingTitle(a).localeCompare(meetingTitle(b), undefined, { sensitivity: 'base' }) || b.createdAt - a.createdAt);
  } else {
    ms.sort((a, b) => (sort === 'created-asc' ? a.createdAt - b.createdAt : b.createdAt - a.createdAt));
  }
  return ms;
}

export function folderMeetings(status) {
  const key = status === 'archived' ? 'archivedAt' : 'deletedAt';
  return S.meetings.filter((m) => m.status === status).sort((a, b) => b[key] - a[key]);
}

/** Proposed vs added action cards (row chip, Actions heading). */
export const actionCounts = (m) => ({
  proposed: m.actions.filter((a) => a.status === 'proposed').length,
  added: m.actions.filter((a) => a.status === 'added').length,
});
/** The transcript changed after the minutes were made (AC-07.5). */
export const minutesStale = (m) => !!(m.minutes && m.transcript && m.transcript.updatedAt > m.minutes.transcriptUpdatedAt);
/** Nothing in it and no title of its own: dropped silently on back (AC-03.5). */
export const meetingIsEmpty = (m) => !m.recording && !m.transcript && !m.title.trim()
  && !m.jobs?.transcribe && !m.jobs?.summarise;   // 1.7.0 (BUG-50): a job still running counts as content

/** Tasks + notes + meetings in a folder (sidebar and Boards-menu counts). */
export const folderCount = (status) => folderTasks(status).length + folderNotes(status).length + folderMeetings(status).length + folderBoards(status).length;

/** Label usage split by kind, for Settings › Labels. */
export const tagUseCounts = (name) => ({
  tasks: S.tasks.filter((t) => !isGone(t) && own(t) && t.tags.some((x) => sameTag(x, name))).length,   // 1.7.0 (BUG-35)
  notes: S.notes.filter((n) => n.status !== 'deleted' && n.tags.some((x) => sameTag(x, name))).length,
});

export const priorityById = (id) => S.priorities.find((p) => p.id === id);
/** The id of the priority whose name matches (case-insensitive), else 'none'. */
export const priorityIdByName = (name) => S.priorities.find((p) => p.name.toLowerCase() === String(name ?? '').trim().toLowerCase())?.id || 'none';
export const priorityName = (id) => priorityById(id)?.name || 'None';
export const priorityUseCount = (id) =>
  S.tasks.filter((t) => !isGone(t) && own(t) && t.priority === id).length;   // 1.7.0 (BUG-35)

/** Manual: by order. Field sorts: by the field in S.sort's direction, ties by order. */
export function sortedTasks(listId) {
  const n = S.priorities.length;
  const rank = (p) => { const i = S.priorities.findIndex((x) => x.id === p); return i === -1 ? 0 : n - i; };
  const when = (t) => `${t.due} ${t.dueTime || '24:00'}`; // untimed tasks sort after timed ones that day
  const [field, dir] = S.sort === 'manual' ? [null, 1] : [S.sort.split('-')[0], S.sort.endsWith('asc') ? 1 : -1];
  const ts = tasksOf(listId).slice();
  ts.sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1; // completed sink to the bottom
    if (field === 'due') {
      if (!!a.due !== !!b.due) return a.due ? -1 : 1;  // undated tasks last, whichever direction
      if (a.due && when(a) !== when(b)) return (when(a) < when(b) ? -1 : 1) * dir;
    } else if (field === 'priority') {
      const ra = rank(a.priority), rb = rank(b.priority);
      if (!!ra !== !!rb) return ra ? -1 : 1;              // no priority last, whichever direction
      if (ra !== rb) return (ra - rb) * dir;
    }
    return a.order - b.order;
  });
  return ts;
}

/* — All open tasks (PRD 1.7.0 part G, decisions 117 to 125) —
   Every open card on every board in Boards (shared ones too; archived and
   deleted boards are left out), under the day it is due. Overdue cards are
   one group, today always shows, cards with no due date come last. Soonest
   first: Overdue, Today, Tomorrow, later days; latest first: the furthest
   day first, down to Today, then Overdue. Inside a day, as a board sorted
   by due date: timed cards by time, then the rest; then priority, high
   first; then the boards' order; then the card's own order. */

/** Open cards on live boards. */
export function openAcrossBoards() {
  const live = new Set(activeLists().map((l) => l.id));
  return S.tasks.filter((t) => t.status === 'active' && !t.done && live.has(t.listId));
}

/** [{ key: 'overdue' | 'today' | 'YYYY-MM-DD' | 'nodate', date, tasks }] */
export function agendaGroups({ today = daysFrom(0), sort = S.agendaSort } = {}) {
  const boardAt = new Map(activeLists().map((l, i) => [l.id, i]));
  const n = S.priorities.length;
  const rank = (t) => { const i = S.priorities.findIndex((x) => x.id === t.priority); return i === -1 ? n : i; };
  const inDay = (a, b) => {
    const ta = a.dueTime || '24:00', tb = b.dueTime || '24:00';   // untimed after the timed ones that day
    return ta.localeCompare(tb) || rank(a) - rank(b) || boardAt.get(a.listId) - boardAt.get(b.listId) || a.order - b.order;
  };
  const latest = sort === 'latest';
  const overdue = [], days = new Map(), nodate = [];
  for (const t of openAcrossBoards()) {
    if (!t.due) nodate.push(t);
    else if (t.due < today) overdue.push(t);
    else { if (!days.has(t.due)) days.set(t.due, []); days.get(t.due).push(t); }
  }
  if (!days.has(today)) days.set(today, []);
  const dated = [...days.keys()].sort();
  if (latest) dated.reverse();
  overdue.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : inDay(a, b)) * (latest ? -1 : 1));
  nodate.sort((a, b) => rank(a) - rank(b) || boardAt.get(a.listId) - boardAt.get(b.listId) || a.order - b.order);
  const dayGroups = dated.map((d) => ({ key: d === today ? 'today' : d, date: d, tasks: days.get(d).sort(inDay) }));
  const late = overdue.length ? [{ key: 'overdue', date: null, tasks: overdue }] : [];
  return [
    ...(latest ? [] : late), ...dayGroups, ...(latest ? late : []),
    ...(nodate.length ? [{ key: 'nodate', date: null, tasks: nodate }] : []),
  ];
}

export function setAgendaSort(sort) {
  if (!AGENDA_SORTS.some(([v]) => v === sort) || S.agendaSort === sort) return;
  S.agendaSort = sort; commit();
}

/* ── Mutations ───────────────────────────────────────────────────────── */

const touch = (t) => { t.updatedAt = Date.now(); };
const nextOrder = () => Math.max(0, ...S.tasks.map((t) => t.order + 1));
/* an open card that is archived or deleted leads back to the page it was opened from: All open tasks or its board */
/** The page an open card goes back to: the one it was opened from, else its board. */
export const cardPage = () => UI.detailFrom || 'list';
const leaveDetail = (id) => { if (UI.detailId === id) { UI.detailId = null; UI.screen = cardPage(); } };

/* When work on a card began and ended (PRD 1.7.0 §19, decisions 184 to 194).
   startedAt: it left the board's first lane. Kept when a finished card is
   opened again; cleared when a card is put back in the first lane. A card
   that was past the first lane before 1.7.0 has none, and none is made up.
   (Its Start date counts too, but that is worked out when it is read.)
   doneAt: it went to Done. doneBy: who finished it, on a shared board only.
   completions: [{ at, by? }], a repeating card's own, newest last. */
const MAX_COMPLETIONS = 400;                 // a daily card's last year and a bit
let whoAmI = () => null;
/** app.js: the signed-in person's code (sync.js, finisherCode), or null. */
export function setWho(fn) { whoAmI = fn; }
export const me = () => whoAmI();
const byOn = (listId) => (listById(listId)?.share ? whoAmI() : null);
const placeOf = (t) => ({ listId: t.listId, lane: t.lane, done: !!t.done });
/** After a card changed place or state; was: placeOf() before.
    moved: the person put it in this lane (else it only landed there). */
function stampWork(t, was, { moved = true } = {}) {
  const now = Date.now();
  if (t.done) {
    if (!was?.done) { t.doneAt = now; t.doneBy = byOn(t.listId); }
    return;
  }
  if (was?.done) { t.doneAt = null; t.doneBy = null; }
  if (!moved) return;
  const first = t.lane === firstLane(t.listId);
  if (first) t.startedAt = null;
  else if (!t.startedAt && (!was || was.done || was.lane === firstLane(was.listId))) t.startedAt = now;
}

/* The lane a card was in when it went to Done, for this session only
   (PRD-improvements AC-01.2 to 01.4): never saved, exported or synced, so
   after a restart a reopened card lands in the board's first lane. */
const doneOrigin = new Map();
const rememberOrigin = (t) => { if (t.lane !== DONE_LANE) doneOrigin.set(t.id, { listId: t.listId, lane: t.lane }); };
function reopenLane(t) {
  const o = doneOrigin.get(t.id);
  doneOrigin.delete(t.id);
  return o && o.listId === t.listId && o.lane !== DONE_LANE && lanesOf(t.listId).some((l) => l.id === o.lane) ? o.lane : workLane(t.listId);
}
/** Test hook: what a restart does to the remembered lanes. */
export const forgetDoneOrigins = () => doneOrigin.clear();

export function toggleDone(id) {
  const t = taskById(id); if (!t) return;
  if (!t.done && t.recur !== 'none' && t.due) { rollForward(id); return; } // recurring: never "done"
  const was = placeOf(t);
  if (!t.done) { rememberOrigin(t); t.done = true; t.lane = DONE_LANE; S.lastAuto = Date.now(); }
  else { t.done = false; if (t.lane === DONE_LANE) t.lane = reopenLane(t); armReminder(t); }
  stampWork(t, was, { moved: false });
  touch(t); commit();
}

/** A circle tapped in an iPhone widget (PRD 1.7.0 decision 195), taken in when
    the app opens: { id, at, due }. at: when it was tapped, which is when it was
    finished. due: the round of a repeating card that was ticked, so a round
    already finished on another device is not finished twice. Does not commit;
    true when the card changed. */
export function tickedInWidget({ id, at, due = null }) {
  const t = taskById(id);
  if (!t || t.status !== 'active' || t.done || !isLive(listById(t.listId))) return false;
  const now = Date.now(), when = Number.isFinite(at) && at > 0 ? Math.min(at, now) : now;
  const repeats = t.recur !== 'none' && !!t.due;
  if (repeats && due && due !== t.due) return false;
  if (repeats) rollForward(id, { at: when });
  else { toggleDone(id); t.doneAt = Math.max(when, t.startedAt || 0); }
  return true;
}

export function reorderTask(id, beforeId) {
  const ordered = sortedTasks(taskById(id).listId).filter((t) => t.id !== id);
  const idx = ordered.findIndex((t) => t.id === beforeId);
  ordered.splice(idx === -1 ? ordered.length : idx, 0, taskById(id));
  /* 1.7.0 (BUG-40): only the moved card changes, to a value between its
     neighbours among the cards it sorts with (open or done); renumbering
     every card sent them all again, over a teammate's newer change. The
     board is renumbered only when there is no room left between the two. */
  const t = taskById(id), group = ordered.filter((x) => x.done === t.done), k = group.indexOf(t);
  const prev = group[k - 1], next = group[k + 1];
  const order = !prev && !next ? t.order : !prev ? next.order - 1 : !next ? prev.order + 1 : (prev.order + next.order) / 2;
  if ((!prev || order > prev.order) && (!next || order < next.order)) t.order = order;
  else ordered.forEach((x, i) => { x.order = i; });
  commit();
}

export function moveToLane(id, lane) {
  const t = taskById(id); if (!t || !lane) return;
  if (!lanesOf(t.listId).some((l) => l.id === lane)) lane = workLane(t.listId);
  if (lane === DONE_LANE && t.recur !== 'none' && t.due) { rollForward(id); return; }
  const wasDone = t.done, was = placeOf(t);
  if (lane === DONE_LANE) rememberOrigin(t); else doneOrigin.delete(t.id);
  if (t.lane !== lane) t.order = nextOrder();   // 1.7.0 (BUG-72): the end of the lane it is dropped in, as the Move sheet does
  t.lane = lane;
  t.done = lane === 'done';
  if (was.lane !== lane) stampWork(t, was);
  if (wasDone && !t.done) armReminder(t);
  touch(t); commit();
}

export function addTask(draft) {
  const t = blankTask(draft.listId, draft.title, {
    priority: draft.priority, tags: normalizeTags(draft.tags || []),
    start: draft.start || null, due: draft.due || null, dueTime: draft.dueTime || null,
    recur: draft.recur || 'none', reminder: draft.reminder ?? null,
    lane: draft.lane && lanesOf(draft.listId).some((l) => l.id === draft.lane) ? draft.lane : workLane(draft.listId), order: nextOrder(),
    from: draft.from || null,
  });
  t.recurDay = anchorDayOf(t.due, t.recur);
  t.done = t.lane === DONE_LANE;
  stampWork(t, null);
  armReminder(t);
  S.tasks.push(t);
  commit();
  return t;
}

export function setPriority(id, priority) {
  const t = taskById(id); if (!t) return;
  t.priority = priority; touch(t); commit();
}

/* — notes — */

/** Normalised checklist: trimmed text, empty items dropped; null stays null. */
const cleanChecklist = (items) => (items === null || items === undefined ? null
  : items.map((c) => ({ id: c.id || uid(), text: String(c.text ?? '').trim(), done: !!c.done })).filter((c) => c.text));

/** The composer's Add: a new note goes first in manual order; the draft is cleared. */
export function addNote(draft) {
  const n = blankNote({
    title: String(draft.title ?? '').trim(),
    body: sanitize(draft.body),
    color: NOTE_COLORS.includes(draft.color) ? draft.color : null,
    tags: normalizeTags(draft.tags || []),
    checklist: cleanChecklist(draft.checklist),
    order: Math.min(0, ...activeNotes().map((x) => x.order)) - 1,
  });
  if (noteIsEmpty(n)) return null;
  S.notes.push(n);
  clearDraft();
  commit();
  return n;
}

/* Detail edits save without a re-render (the editor keeps its caret); the
   post-commit hook still runs. Lifecycle changes below use commit(). */
const touchNote = (n) => { n.updatedAt = Date.now(); };
const persistQuiet = () => { save(); afterCommit(); };
const leaveNote = (id) => { if (UI.screen === 'note' && UI.detailId === id) { UI.detailId = null; UI.screen = 'notes'; } };

/** Autosave from the detail: title, body, color, tags, checklist (items kept
    as typed; finalizeNote() tidies them when the note is left). */
export function updateNote(id, patch) {
  const n = noteById(id); if (!n || n.status !== 'active') return;
  if (patch.title !== undefined) n.title = String(patch.title);
  if (patch.body !== undefined) n.body = sanitize(patch.body);
  if (patch.color !== undefined) n.color = NOTE_COLORS.includes(patch.color) ? patch.color : null;
  if (patch.tags !== undefined) n.tags = normalizeTags(patch.tags);
  if (patch.checklist !== undefined) {
    n.checklist = patch.checklist === null ? null
      : patch.checklist.map((c) => ({ id: c.id || uid(), text: String(c.text ?? ''), done: !!c.done }));
  }
  touchNote(n); persistQuiet();
}

export function toggleCheckItem(id, itemId) {
  const n = noteById(id); const c = n?.checklist?.find((x) => x.id === itemId); if (!c) return;
  c.done = !c.done; touchNote(n); persistQuiet();      // ticking is an edit (PRD-notes Q15)
}

/** Leaving the detail: trim the title, drop empty checklist items (an empty
    section becomes none), and delete a note left completely empty (AC-04.6). */
export function finalizeNote(id) {
  const n = noteById(id); if (!n || n.status !== 'active') return false;
  const title = n.title.trim();
  const checklist = cleanChecklist(n.checklist);
  const changed = title !== n.title || JSON.stringify(checklist) !== JSON.stringify(n.checklist);
  n.title = title; n.checklist = checklist && checklist.length ? checklist : null;
  if (noteIsEmpty(n)) { S.notes = S.notes.filter((x) => x.id !== id); leaveNote(id); commit(); return true; }
  if (changed) touchNote(n);
  commit();
  return false;
}

/** "Copy of …" with the checklist unticked, fresh dates and ids, first in manual order. */
export function copyNote(id) {
  const n = noteById(id); if (!n) return null;
  const copy = blankNote({
    title: n.title.trim() ? `Copy of ${n.title.trim()}` : '',
    body: n.body, color: n.color, tags: [...n.tags],
    checklist: n.checklist ? n.checklist.map((c) => ({ id: uid(), text: c.text, done: false })) : null,
    order: Math.min(0, ...activeNotes().map((x) => x.order)) - 1,
  });
  S.notes.push(copy);
  commit();
  return copy;
}

export function archiveNote(id) {
  const n = noteById(id); if (!n || n.status !== 'active') return;
  n.status = 'archived'; n.archivedAt = Date.now();
  leaveNote(id); commit();
}

/** Returns the status and archivedAt it had, so Undo can put it back. */
export function softDeleteNote(id) {
  const n = noteById(id); if (!n || n.status === 'deleted') return null;
  const prev = { status: n.status, archivedAt: n.archivedAt };
  n.status = 'deleted'; n.deletedAt = Date.now(); n.archivedAt = null;
  leaveNote(id); commit();
  return prev;
}

export function returnNoteToArchive(id, archivedAt) {
  const n = noteById(id); if (!n || n.status !== 'deleted') return;
  n.status = 'archived'; n.archivedAt = archivedAt; n.deletedAt = null;
  commit();
}

/** Back to the Notes list at its stored manual position. */
export function restoreNote(id) {
  const n = noteById(id); if (!n || n.status === 'active') return;
  n.status = 'active'; n.archivedAt = null; n.deletedAt = null;
  commit();
}

export function deleteNoteForever(id) {
  S.notes = S.notes.filter((n) => n.id !== id);
  commit();
}

/* — notes: sort and manual order (PRD-notes US-07) — */

export function setNotesSort(sort) {
  if (!NOTES_SORTS.some(([v]) => v === sort) || S.notesSort === sort) return;
  S.notesSort = sort; commit();
}

/** Drop the note before `beforeId` (or last when null); manual sort only.
    Renumbers the active notes 0…n−1, so the next new note (min − 1) stays first. */
export function reorderNote(id, beforeId) {
  const n = noteById(id);
  if (!n || n.status !== 'active' || S.notesSort !== 'manual') return;
  const ordered = sortedNotes('manual').filter((x) => x.id !== id);
  const idx = ordered.findIndex((x) => x.id === beforeId);
  ordered.splice(idx === -1 ? ordered.length : idx, 0, n);
  ordered.forEach((x, i) => { x.order = i; });
  commit();
}

/* — meetings (PRD-meetings US-03, US-06, US-10) — */

/* Recordings live outside this document (media.js). The store only knows
   their keys; app.js injects the function that deletes the blobs, so the
   store stays free of IndexedDB and the Node checks can stub it. */
let mediaRemover = () => {};
export function setMediaRemover(fn) { mediaRemover = fn; }
const dropMedia = (ms) => { const keys = ms.map((m) => m.recording?.key).filter(Boolean); if (keys.length) mediaRemover(keys); };

/** The recorder saved (or deleted) this meeting's recording (AC-04.5, AC-04.8). */
export function setRecording(id, rec) {
  const m = meetingById(id); if (!m || m.status !== 'active') return;
  if (!rec && m.recording) mediaRemover([m.recording.key]);
  m.recording = rec ? { key: rec.key, mimeType: rec.mimeType, durationMs: rec.durationMs, sizeBytes: rec.sizeBytes, recordedAt: rec.recordedAt } : null;
  touchMeeting(m); commit();
}

/** Recording again (AC-04.9): the new recording replaces the old one, and the
    transcript, minutes and proposed actions go with it; added ones stay. */
export function replaceRecording(id, rec) {
  const m = meetingById(id); if (!m || m.status !== 'active') return;
  if (m.recording && m.recording.key !== rec.key) mediaRemover([m.recording.key]);
  m.recording = { key: rec.key, mimeType: rec.mimeType, durationMs: rec.durationMs, sizeBytes: rec.sizeBytes, recordedAt: rec.recordedAt };
  m.transcript = null; m.minutes = null;
  m.actions = m.actions.filter((a) => a.status === 'added');
  m.jobs = { transcribe: null, summarise: null }; m.lastError = null;
  touchMeeting(m); commit();
}

const touchMeeting = (m) => { m.updatedAt = Date.now(); };
const leaveMeeting = (id) => { if (UI.screen === 'meeting' && UI.detailId === id) { UI.detailId = null; UI.screen = 'meetings'; } };

/** The + on the Meetings screen: a blank meeting, opened at once. */
/** 1.7.0 (BUG-31, review): a "Record again" take cut off by a crash, for a
    meeting that kept its old recording, is kept as a meeting of its own
    (AC-04.4: what was captured is kept) instead of being thrown away. */
export function recoverTake(fromId, rec) {
  const from = meetingById(fromId);
  const m = blankMeeting({ title: `${from ? meetingTitle(from) : defaultMeetingTitle(rec.recordedAt)} · recovered take` });
  m.recording = { key: rec.key, mimeType: rec.mimeType, durationMs: rec.durationMs, sizeBytes: rec.sizeBytes, recordedAt: rec.recordedAt };
  S.meetings.push(m);
  commit();
  return m;
}

export function newMeeting() {
  const m = blankMeeting();
  S.meetings.push(m);
  UI.detailId = m.id; UI.screen = 'meeting'; UI.transcriptAll = false;
  commit();
  return m;
}

/** Title autosave from the detail (quiet: the input keeps its caret). */
export function updateMeeting(id, patch) {
  const m = meetingById(id); if (!m || m.status !== 'active') return;
  if (patch.title !== undefined) m.title = String(patch.title);
  touchMeeting(m); persistQuiet();
}

/** Leaving the detail: trim the title; an untouched meeting is dropped (AC-03.5). */
export function finalizeMeeting(id) {
  const m = meetingById(id); if (!m || m.status !== 'active') return false;
  m.title = m.title.trim();
  if (meetingIsEmpty(m)) { S.meetings = S.meetings.filter((x) => x.id !== id); leaveMeeting(id); commit(); return true; }
  commit();
  return false;
}

/** A transcript from any source replaces the old one; the minutes and the
    proposed actions go with it, added actions keep their tasks (AC-04.9). */
/** → true when it is on the device too. */
export function setTranscript(id, { source, fileName = null, segments, speakers }) {
  const m = meetingById(id); if (!m) return false;   // 1.7.0 (BUG-29): any status: a transcription that lands after Archive or Delete is kept
  const now = Date.now();
  m.transcript = {
    source, fileName,
    segments: segments
      .map((s) => ({ id: s.id || uid(), speaker: s.speaker, startMs: s.startMs ?? null, text: String(s.text ?? '').trim() }))
      .filter((s) => s.text),
    speakers: { ...speakers },
    createdAt: now, updatedAt: now,
  };
  m.minutes = null;
  m.actions = m.actions.filter((a) => a.status === 'added');
  m.lastError = null;
  touchMeeting(m); return commit();
}

/** A name for a speaker label, for every segment of this meeting; null or
    '' returns the default label (AC-06.2). Counts as a transcript edit. */
export function renameSpeaker(id, label, name) {
  const m = meetingById(id); const t = m?.transcript;
  if (!t || !Object.hasOwn(t.speakers, label)) return;
  const n = String(name ?? '').trim();
  t.speakers[label] = n || null;
  t.updatedAt = Date.now();
  touchMeeting(m); commit();
}

/** The proxy's answer to Summarise (AC-07.1): the minutes, stamped with the
    transcript version they were made from, and the proposed actions, which
    replace the previous proposed ones (added and dismissed ones stay).
    transcriptUpdatedAt: the transcript version sent (default: the current one). */
export function setMinutes(id, minutes, actions = [], { transcriptUpdatedAt = null } = {}) {
  const m = meetingById(id); if (!m || !m.transcript) return;
  const now = Date.now();
  m.minutes = {
    summary: String(minutes?.summary ?? '').trim(),
    decisions: (minutes?.decisions || []).map((x) => String(x).trim()).filter(Boolean),
    openQuestions: (minutes?.openQuestions || []).map((x) => String(x).trim()).filter(Boolean),
    generatedAt: now, transcriptUpdatedAt: transcriptUpdatedAt ?? m.transcript.updatedAt,   // 1.7.0 (BUG-47)
  };
  const kept = m.actions.filter((a) => a.status !== 'proposed');
  const before = m.actions.filter((a) => a.status === 'proposed');
  const taken = new Set();
  m.actions = [
    ...kept,
    ...actions.map((a) => ({
      id: uid(), title: String(a.title ?? '').trim(), due: a.due || null, priority: priorityIdByName(a.priority),
      excerpt: String(a.excerpt ?? '').trim(), status: 'proposed', taskId: null,
    })).filter((a) => a.title)
      .map((a) => ({ ...a, proposedTitle: a.title }))         // 1.7.0 (BUG-75, review): what was proposed, kept when the title is edited
      .filter((a) => !kept.some((k) => sameAction(k, a)))   // 1.7.0 (BUG-75): one already added or deleted does not come back
      .map((a) => {                                           // 1.7.0 (BUG-49): a card still proposed keeps its id, so a sheet open on it still saves
        const old = before.find((b) => !taken.has(b.id) && sameAction(b, a));
        if (old) { taken.add(old.id); a.id = old.id; a.proposedTitle = old.proposedTitle || a.proposedTitle; }
        return a;
      }),
  ];
  m.lastError = null;
  touchMeeting(m); commit();
}

/* 1.7.0 (BUG-49, BUG-75): two actions are the same when the title, or the
   title first proposed (an added action is often retitled in its sheet),
   matches, case and spacing aside. Not by excerpt: two actions often come
   from one sentence, and matching them dropped or swapped one (review) */
const actionText = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const sameAction = (k, a) => {
  const t = actionText(a.title);
  return !!t && (t === actionText(k.title) || t === actionText(k.proposedTitle));
};

/** In-place edits of the minutes text (AC-07.4); quiet, like a note body. */
export function editMinutes(id, patch) {
  const m = meetingById(id); if (!m?.minutes || m.status !== 'active') return;
  if (patch.summary !== undefined) m.minutes.summary = String(patch.summary);
  if (patch.decisions !== undefined) m.minutes.decisions = patch.decisions.map((x) => String(x));
  if (patch.openQuestions !== undefined) m.minutes.openQuestions = patch.openQuestions.map((x) => String(x));
  touchMeeting(m); persistQuiet();
}

/** Job and error state from ai.js (jobs, lastError); re-renders so buttons follow. */
export function setJobState(id, patch) {
  const m = meetingById(id); if (!m) return;
  if (patch.jobs !== undefined) m.jobs = patch.jobs;
  if (patch.lastError !== undefined) m.lastError = patch.lastError;
  commit();
}

/* — plan cache and AI settings (PRD-meetings US-09, US-11) — */

/** Somebody signed in or out: the plan shown was the other one's. Unknown until asked again. */
export function forgetPlan() {
  Object.assign(S.plan, { tier: 'free', renewsAt: null, audioSecondsLeft: 0, audioSecondsTotal: 0, summariesLeft: 0, summariesTotal: 0, checkedAt: 0 });
  persistQuiet();
}

/** The proxy's allowance answer → S.plan (the proxy is the truth; the app only copies). */
export function setPlanCache(a) {
  const tier = PLAN_TIERS.includes(a?.tier) || a?.tier === 'tester' ? a.tier : S.plan.tier;
  const onSale = typeof a?.onSale === 'boolean' ? a.onSale : !!S.plan.onSale;
  const changed = tier !== S.plan.tier || onSale !== !!S.plan.onSale;
  Object.assign(S.plan, {
    tier, onSale, renewsAt: a?.renewsAt ?? null,
    audioSecondsLeft: a?.audioSecondsLeft ?? 0, audioSecondsTotal: a?.audioSecondsTotal ?? 0,
    summariesLeft: a?.summariesLeft ?? 0, summariesTotal: a?.summariesTotal ?? 0,
    checkedAt: Date.now(),
  });
  if (changed) commit(); else persistQuiet();
}

/** Settings › Developer: https only (http for localhost); '' clears. Returns false when rejected. */
export function setProxyUrl(url) {
  const u = String(url ?? '').trim().replace(/\/+$/, '');
  if (u && !/^https:\/\/[^\s]+$|^http:\/\/localhost(:\d+)?$/.test(u)) return false;
  S.ai.proxyUrl = u || null; S.plan.checkedAt = 0;
  commit();
  return true;
}
/** The notice before the first Transcribe and the one before the first Summarise: two companies, so each is shown (PRD 1.7.0 decision 168). */
export function markDisclosed(step) { S.ai[step === 'transcribe' ? 'disclosedAudio' : 'disclosed'] = true; persistQuiet(); }
export function markConsented() { S.ai.consented = true; persistQuiet(); }
/* — the subscriber id (security review of 1.7.0, decisions 112 to 114) —
   The id is what the server knows a signed-out phone by, and a tester's id
   is what gets the tester plan, so it comes from the secure random source,
   never Math.random. Two tester ids were published in the repository;
   "New id" in Settings › Developer replaces a phone's id. */

/** 16 characters a-z0-9, evenly random (bytes of 252 and above are drawn again).
    A function declaration with no module-level constants: the store calls it while loading. */
export function randomSubscriberId() {
  let out = '';
  while (out.length < 16) {
    for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 252 && out.length < 16) out += '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36];
  }
  return out;
}

/** Why the id can't be replaced now, or '' when it can. */
export function subscriberIdLock() {
  if (PLAN_TIERS.includes(S.plan.tier) && S.plan.tier !== 'free') return 'Your plan is tied to this id';
  if (S.meetings.some((m) => m.jobs?.transcribe || m.jobs?.summarise)) return 'Wait until the meeting being transcribed or summarised is done';
  return '';
}

/** A fresh id for this phone, with the free allowance until the server says otherwise. The id, or null. */
export function newSubscriberId() {
  if (subscriberIdLock()) return null;
  Object.assign(S.plan, {
    subscriberId: randomSubscriberId(), tier: 'free', renewsAt: null,
    audioSecondsLeft: 0, audioSecondsTotal: 0, summariesLeft: 0, summariesTotal: 0, checkedAt: 0,
  });
  commit();
  return S.plan.subscriberId;
}

export function resetNotices() { S.ai.disclosed = false; S.ai.disclosedAudio = false; S.ai.consented = false; commit(); }

/* — action cards (PRD-meetings US-08) — */

const actionOf = (m, actionId) => m?.actions.find((a) => a.id === actionId);

/** Inline edits on a proposed card (title, due, priority); quiet. */
export function editAction(id, actionId, patch) {
  const m = meetingById(id); const a = actionOf(m, actionId);
  if (!a || a.status !== 'proposed') return;
  if (patch.title !== undefined) a.title = String(patch.title);
  if (patch.due !== undefined) a.due = patch.due || null;
  if (patch.priority !== undefined) a.priority = priorityById(patch.priority) ? patch.priority : 'none';
  touchMeeting(m); persistQuiet();
}

/** Swipe-left Delete, or ✕ on an added card (its task stays). Returns the
    status it had, so Undo can put it back, or null. */
export function dismissAction(id, actionId) {
  const m = meetingById(id); const a = actionOf(m, actionId);
  if (!a || a.status === 'dismissed') return null;
  const prev = a.status;
  a.status = 'dismissed';
  touchMeeting(m); commit();
  return prev;
}

export function restoreAction(id, actionId, status = 'proposed') {
  const m = meetingById(id); const a = actionOf(m, actionId);
  if (!a || a.status !== 'dismissed') return;
  a.status = status === 'added' && a.taskId ? 'added' : 'proposed';
  touchMeeting(m); commit();
}

/** Save from the prefilled task sheet (AC-08.5): the task is created on the
    chosen board and lane with a pointer back here; the card becomes added.
    card: the card the sheet was opened from. */
export function addActionToBoard(id, actionId, draft, card = null) {
  const m = meetingById(id); let a = actionOf(m, actionId);
  if (!m || !isLive(listById(draft.listId))) return null;
  /* 1.7.0 (BUG-49): Regenerate replaced the card while its sheet was open:
     the task is still made, and the meeting keeps the card as added */
  if (!a && card) {
    a = { id: actionId, title: String(card.title ?? ''), due: card.due || null, priority: card.priority || 'none', excerpt: String(card.excerpt ?? ''), status: 'proposed', taskId: null };
    m.actions.push(a);
  }
  if (!a || a.status !== 'proposed') return null;
  a.title = String(draft.title ?? a.title).trim() || a.title;
  const t = addTask({ ...draft, title: a.title, from: { meetingId: id, actionId } });
  a.status = 'added'; a.taskId = t.id;
  a.due = t.due; a.priority = t.priority;
  touchMeeting(m); commit();
  return t;
}

/** Inline edit of one segment's text (AC-06.4); quiet, counts as a transcript edit. */
export function editSegment(id, segmentId, text) {
  const m = meetingById(id); const seg = m?.transcript?.segments.find((s) => s.id === segmentId);
  if (!seg || m.status !== 'active') return;
  const t = String(text ?? '').trim();
  if (!t || t === seg.text) return;
  seg.text = t; m.transcript.updatedAt = Date.now();
  touchMeeting(m); persistQuiet();
}

export function setMeetingsSort(sort) {
  if (!MEETINGS_SORTS.some(([v]) => v === sort) || S.meetingsSort === sort) return;
  S.meetingsSort = sort; commit();
}

export function archiveMeeting(id) {
  const m = meetingById(id); if (!m || m.status !== 'active') return;
  m.status = 'archived'; m.archivedAt = Date.now();
  leaveMeeting(id); commit();
}

/** Returns the status and archivedAt it had, so Undo can put it back. */
export function softDeleteMeeting(id) {
  const m = meetingById(id); if (!m || m.status === 'deleted') return null;
  const prev = { status: m.status, archivedAt: m.archivedAt };
  m.status = 'deleted'; m.deletedAt = Date.now(); m.archivedAt = null;
  leaveMeeting(id); commit();
  return prev;
}

export function returnMeetingToArchive(id, archivedAt) {
  const m = meetingById(id); if (!m || m.status !== 'deleted') return;
  m.status = 'archived'; m.archivedAt = archivedAt; m.deletedAt = null;
  commit();
}

export function restoreMeeting(id) {
  const m = meetingById(id); if (!m || m.status === 'active') return;
  m.status = 'active'; m.archivedAt = null; m.deletedAt = null;
  commit();
}

export function deleteMeetingForever(id) {
  dropMedia(S.meetings.filter((m) => m.id === id));
  S.meetings = S.meetings.filter((m) => m.id !== id);
  commit();
}

/** A backup file was handed over just now (ui/data.js): the Backup page shows when. */
export function noteFileBackup(at = Date.now()) { S.lastFileBackupAt = at; save(); }

/* ── Import (PRD 1.7.0 §06.1) ────────────────────────────────────────── */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/, CLOCK = /^\d{2}:\d{2}$/;

/** Adds the tasks of an import plan (src/importer.js) in one commit: to a
    board of the person's own, or to a new board whose lanes are the lists
    the tasks ask for. Nothing that exists is changed. Every value is built
    here from the plan's text, as for a task typed by hand. Returns what
    undoImport needs, or { error } with nothing changed: 'board' when the
    board cannot take them, 'too_many' when the device would hold more than
    an account can (importRoom), 'storage' when the device has no room.
    show: open that board afterwards. */
export const RECORDS_MAX = 20000;   // tasks, notes and meetings together: what an account holds (the sync quota)
export const importRoom = () => Math.max(0, RECORDS_MAX - S.tasks.length - S.notes.length - S.meetings.length);
export function importTasks({ boardId = null, newBoard = null, items = [], show = false }) {
  const made = { listId: null, boardMade: false, laneIds: [], taskIds: [] };
  let list = boardId ? listById(boardId) : null;
  if (boardId && (!isLive(list) || list.share)) return { error: 'board' };
  if (items.length > importRoom()) return { error: 'too_many' };
  /* everything an import touches, to put back if the device has no room for it */
  const before = { lists: S.lists, lanes: list ? list.lanes.slice() : null, tasks: S.tasks.length, currentList: S.currentList };
  const ui = { screen: UI.screen, settingsPage: UI.settingsPage, detailId: UI.detailId };
  if (!list) {
    const names = [];
    items.forEach((it) => { const n = String(it.lane?.name ?? '').trim().slice(0, 80); if (n && n.toLowerCase() !== 'done' && !names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n); });
    list = {
      id: uid(), name: String(newBoard ?? '').trim().slice(0, 80) || 'Imported',
      lanes: names.length ? [...names.map((name) => ({ id: uid(), name })), { id: DONE_LANE, name: 'Done' }] : defaultLanes(),
      status: 'active', archivedAt: null, deletedAt: null,
    };
    S.lists = [...S.lists, list];
    made.boardMade = true;
  }
  made.listId = list.id;
  const laneFor = (ref) => {
    if (ref?.id && list.lanes.some((l) => l.id === ref.id)) return ref.id;
    const name = String(ref?.name ?? '').trim().slice(0, 80);
    if (!name) return workLane(list.id);
    const found = list.lanes.find((l) => l.name.trim().toLowerCase() === name.toLowerCase());
    if (found) return found.id;
    const lane = { id: uid(), name };
    const i = list.lanes.findIndex((l) => l.id === DONE_LANE);
    list.lanes.splice(i === -1 ? list.lanes.length : i, 0, lane);
    if (!made.boardMade) made.laneIds.push(lane.id);
    return lane.id;
  };
  const now = Date.now();
  let order = nextOrder();
  for (const it of items) {
    const title = String(it.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 2000);
    if (!title) continue;
    let lane = laneFor(it.lane);
    const done = !!it.done || lane === DONE_LANE;
    if (done) lane = DONE_LANE;
    const due = ISO_DAY.test(it.due) ? it.due : null;
    const start = ISO_DAY.test(it.start) && (!due || it.start <= due) ? it.start : null;
    const t = blankTask(list.id, title, {
      lane, done, order: order++,
      priority: priorityById(it.priority) ? it.priority : 'none',
      tags: normalizeTags((it.tags || []).map((x) => String(x).slice(0, 64))),
      subtasks: (it.subtasks || []).slice(0, 200).map((s) => ({ id: uid(), title: String(s.title ?? '').slice(0, 500), done: !!s.done })).filter((s) => s.title),
      description: sanitize(String(it.description ?? '').slice(0, DESCRIPTION_MAX)),
      start, due, dueTime: due && CLOCK.test(it.dueTime) ? it.dueTime : null,
      ...(it.key ? { importKey: String(it.key).slice(0, 200) } : {}),   // not shown anywhere: it tells a second import this card is here
    });
    if (it.archived) { t.status = 'archived'; t.archivedAt = now; t.origin = { listId: t.listId, lane: t.lane, order: t.order }; }
    S.tasks.push(t);
    made.taskIds.push(t.id);
  }
  if (show) { S.currentList = list.id; UI.screen = 'list'; UI.settingsPage = null; UI.detailId = null; }
  /* written before anything is shown: an import that does not fit must not
     look like one that did, and must leave the device as it was */
  try { write(); } catch {
    S.lists = before.lists;
    if (before.lanes) list.lanes = before.lanes;
    S.tasks.length = before.tasks;
    S.currentList = before.currentList;
    Object.assign(UI, ui);
    return { error: 'storage' };
  }
  renderer(); afterCommit();
  return made;
}

/** Takes back exactly what an import added: its tasks, the lanes it made if
    nothing else is in them now, and the board it made if it is empty. */
export function undoImport(made) {
  if (!made) return;
  const gone = new Set(made.taskIds);
  S.tasks = S.tasks.filter((t) => !gone.has(t.id));
  const list = listById(made.listId);
  if (list) {
    const inUse = new Set(S.tasks.filter((t) => t.listId === list.id).map((t) => t.lane));
    list.lanes = list.lanes.filter((l) => !made.laneIds.includes(l.id) || inUse.has(l.id));
    if (made.boardMade && !S.tasks.some((t) => t.listId === list.id) && S.lists.some((l) => l.id !== list.id && isLive(l))) {
      S.lists = S.lists.filter((l) => l.id !== list.id);
      if (S.currentList === list.id) S.currentList = activeLists()[0].id;
    }
  }
  /* 1.7.0 (BUG-61): and the answers it taught (made.remembered, from rememberImport): its
     layout as it was before this import, or no layout if this import made it */
  const r = made.remembered;
  if (r) {
    const i = S.importLayouts.findIndex((l) => l.id === r.id);
    if (i !== -1) { if (r.was) S.importLayouts[i] = r.was; else S.importLayouts.splice(i, 1); }
    if (r.dropped && !S.importLayouts.some((l) => l.id === r.dropped.id)) S.importLayouts.push(r.dropped);
  }
  commit();
}

/** What the guide learned from an import, kept per file layout: the next
    file with the same columns arrives with these answers (PRD §06.4).
    Returns what undoImport needs to put it back: { id, was, dropped }. */
export function rememberImport(layout) {
  const i = S.importLayouts.findIndex((l) => l.signature === layout.signature);
  const was = i === -1 ? null : S.importLayouts[i];
  /* the same limits as for what arrives from the account or a backup (backup.js cleanLayouts) */
  const next = {
    ...layout, id: was?.id || uid(), name: String(was?.name || layout.name || 'Import').slice(0, 80),
    lists: (layout.lists || []).slice(0, 200).map(([n, c]) => [String(n).slice(0, 200), c]),
    labels: (layout.labels || []).slice(0, 500).map(([n, c]) => [String(n).slice(0, 200), c]),
    used: (was?.used || 0) + 1, lastUsedAt: Date.now(),
  };
  if (was) S.importLayouts[i] = next; else S.importLayouts.unshift(next);
  const dropped = S.importLayouts[50] || null;   // one past the limit goes, and comes back on Undo
  S.importLayouts = S.importLayouts.slice(0, 50);
  commit();
  return { id: next.id, was, dropped };   // 1.7.0 (BUG-61)
}
export function renameImportLayout(id, name) {
  const l = S.importLayouts.find((x) => x.id === id); const n = String(name ?? '').trim().slice(0, 80);
  if (!l || !n || l.name === n) return;
  l.name = n; commit();
}
/** Returns the layout, so Undo can put it back. */
export function deleteImportLayout(id) {
  const i = S.importLayouts.findIndex((x) => x.id === id);
  if (i === -1) return null;
  const [gone] = S.importLayouts.splice(i, 1);
  commit();
  return { layout: gone, index: i };
}
export function restoreImportLayout({ layout, index }) {
  if (S.importLayouts.some((x) => x.id === layout.id)) return;
  S.importLayouts.splice(Math.min(index, S.importLayouts.length), 0, layout);
  commit();
}

export function setTitle(id, title) {
  const t = taskById(id); if (!t || !title.trim()) return;
  t.title = title.trim(); touch(t); commit();
}

/** A subtask's text, edited in place (PRD 1.7.0 decision 160). Quiet: its row
    shows it already. Emptied, it keeps the text it had, like a title. */
export function setSubtaskTitle(id, subId, title) {
  const t = taskById(id), s = t?.status === 'active' ? t.subtasks.find((x) => x.id === subId) : null;
  const next = String(title ?? '').replace(/\s+/g, ' ').trim();
  if (!s || !next || next === s.title) return;
  s.title = next; touch(t); persistQuiet();
}

/* A task's description (PRD 1.7.0 §05): the same sanitised subset as a note
   body. Tasks made before 1.7.0 have no such field, which reads as empty;
   it is not added to them on load, or every task of an account would be
   sent again on the first sync after the update. */
export const DESCRIPTION_MAX = 20000;
export const hasDescription = (t) => !!t.description && !isEmpty(t.description);
/** quiet: saved without a redraw, so the caret stays while typing. */
export function setDescription(id, html, { quiet = false } = {}) {
  const t = taskById(id); if (!t || t.status !== 'active') return;
  const next = sanitize(String(html ?? '').slice(0, DESCRIPTION_MAX));
  if (next === (t.description || '')) return;
  t.description = next; touch(t);
  if (quiet) persistQuiet(); else commit();
}

/** Trimmed, no leading #, de-duplicated case-insensitively, empties dropped. */
export function normalizeTags(tags) {
  const seen = new Set();
  return tags.map((x) => String(x).trim().replace(/^#+/, '')).filter((x) => {
    const k = x.toLowerCase();
    if (!x || seen.has(k)) return false;
    seen.add(k); return true;
  });
}

export function setTags(id, tags) {
  const t = taskById(id); if (!t) return;
  t.tags = normalizeTags(tags); touch(t); commit();
}

/* Undo of a change made by voice (PRD 1.7.0 §14.6): the fields a card can
   change, as they were before it. */
const VOICE_FIELDS = ['title', 'listId', 'lane', 'done', 'order', 'priority', 'tags', 'start', 'due', 'dueTime', 'recur', 'recurDay', 'reminder', 'reminderFiredAt', 'startedAt', 'doneAt', 'doneBy', 'completions'];
export function taskFields(id) {
  const t = taskById(id); if (!t) return null;
  return Object.fromEntries(VOICE_FIELDS.map((k) => [k, Array.isArray(t[k]) ? [...t[k]] : t[k]]));
}
export function restoreTaskFields(id, snap) {
  const t = taskById(id); if (!t || !snap) return;
  Object.assign(t, snap, { tags: [...(snap.tags || [])] });
  VOICE_FIELDS.forEach((k) => { if (t[k] === undefined) delete t[k]; });   // a card from before 1.7.0 has not all of them
  armReminder(t); touch(t); commit();
}

/* — schedule — */

/** Arm a task's reminder: null while its moment is still ahead, or "used"
    (now) when that moment has already passed — so saving, restoring or
    reopening a task never fires a stale reminder on the spot. */
export function armReminder(t, now = Date.now()) {
  const at = reminderInstant(t.due, t.dueTime, t.reminder);
  t.reminderFiredAt = at !== null && at <= now ? now : null;
}

/** Record that a reminder fired. Updates this tab's state and the stored
    document in place (read-modify-write), and does NOT save this tab's whole
    state: a background tab must never overwrite edits another tab made. */
export function markReminderFired(id, at = Date.now()) {
  const t = taskById(id);
  if (t) t.reminderFiredAt = at;
  try {
    const doc = JSON.parse(localStorage.getItem(STORE_KEY));
    const stored = doc?.tasks?.find((x) => x.id === id);
    if (stored && stored.reminderFiredAt !== at) {
      stored.reminderFiredAt = at;
      localStorage.setItem(STORE_KEY, JSON.stringify(doc));
    }
  } catch { /* storage unavailable: notify.js keeps its own per-tab record, so it still won't repeat */ }
}

/** Normalise and store the five schedule fields in one go. Repeat and
    reminder need a due date; a start date after the due date is dropped. */
export function setSchedule(id, { start = null, due = null, dueTime = null, recur = 'none', reminder = null }) {
  const t = taskById(id); if (!t) return;
  const before = reminderKey(t);
  const was = { due: t.due, recur: t.recur };
  t.due = due || null;
  t.dueTime = t.due ? (dueTime || null) : null;
  t.start = start && (!t.due || start <= t.due) ? start : null;
  t.recur = t.due ? recur : 'none';
  /* a new date or rule sets the day again; saving the same ones keeps it */
  if (t.due !== was.due || t.recur !== was.recur || !t.recurDay) t.recurDay = anchorDayOf(t.due, t.recur);
  t.reminder = t.due ? reminder : null;
  /* saving unchanged dates must not re-fire a reminder that already went off */
  if (reminderKey(t) !== before) armReminder(t);
  touch(t); commit();
}

export const clearSchedule = (id) => setSchedule(id, {});

/** Completing a recurring task: advance due (and start by the same number
    of days), reset subtasks, count the completion. Lane and done state are
    untouched. at: when it was finished, for a circle tapped in a widget some
    days before the app opens: the round after that day is next, not skipped.
    Returns what Undo needs, or null when not applicable. */
export function rollForward(id, { at = Date.now() } = {}) {
  const t = taskById(id);
  if (!t || t.status !== 'active' || t.recur === 'none' || !t.due) return null;
  const prev = {
    start: t.start, due: t.due, subtasks: t.subtasks.map((s) => s.done),
    completedCount: t.completedCount, lastCompletedAt: t.lastCompletedAt, reminderFiredAt: t.reminderFiredAt,
    startedAt: t.startedAt ?? null, completions: [...(t.completions || [])],
  };
  /* 1.7.0 (BUG-41): a series from before 1.7.0 (an old backup, an older
     device) has no recurDay: its due date is the day it was set for, kept */
  t.recurDay = t.recurDay ?? anchorDayOf(t.due, t.recur);
  const nextDue = nextOccurrence(t.due, t.recur, toISO(new Date(at)), t.recurDay);
  if (t.start) t.start = addDays(t.start, daysBetween(t.due, nextDue));
  t.due = nextDue;
  armReminder(t);
  t.subtasks.forEach((s) => { s.done = false; });
  t.completedCount += 1;
  t.lastCompletedAt = at;
  const by = byOn(t.listId);
  t.completions = [...(t.completions || []), { at: t.lastCompletedAt, ...(by ? { by } : {}) }].slice(-MAX_COMPLETIONS);
  t.startedAt = null;                                  // the next round has not begun
  touch(t); commit();
  return { prev, next: { due: t.due, start: t.start } };
}

export function undoRollForward(id, prev) {
  const t = taskById(id); if (!t) return;
  t.start = prev.start; t.due = prev.due; t.reminderFiredAt = prev.reminderFiredAt;
  t.subtasks.forEach((s, i) => { s.done = !!prev.subtasks[i]; });
  t.completedCount = prev.completedCount; t.lastCompletedAt = prev.lastCompletedAt;
  t.startedAt = prev.startedAt ?? null; t.completions = [...(prev.completions || [])];
  touch(t); commit();
}

/** Move to another board and/or lane; the task lands at the end of the
    target lane and the moved-to board becomes the current one. A recurring
    task never enters Done: it keeps its lane (callers roll it forward). */
export function moveTask(id, listId, lane) {
  const t = taskById(id); if (!t || !isLive(listById(listId))) return;
  lane = laneOr(listId, lane);
  if (lane === DONE_LANE && t.recur !== 'none' && t.due) { lane = laneOr(listId, t.lane); if (lane === DONE_LANE) lane = workLane(listId); }
  if (t.listId === listId && t.lane === lane) return;
  const wasDone = t.done, was = placeOf(t);
  if (lane === DONE_LANE && t.listId === listId) rememberOrigin(t); else doneOrigin.delete(t.id);
  t.listId = listId; t.lane = lane; t.order = nextOrder();
  t.done = lane === 'done';
  const by = listById(was.listId)?.share ? null : byOn(listId);
  if (by) {                                                // what I finished on my own board, now on a shared one
    if (wasDone && t.done && t.doneAt && !t.doneBy) t.doneBy = by;
    if (t.completions?.length) t.completions = t.completions.map((c) => (c.by ? c : { ...c, by }));
  }
  stampWork(t, was);
  if (wasDone && !t.done) armReminder(t);
  S.currentList = listId;
  touch(t); commit();
}

/** Duplicate into a board/lane: same fields and schedule, subtasks reset,
    fresh ids and timestamps. Returns the copy. */
export function copyTask(id, listId, lane) {
  const t = taskById(id); if (!t || !isLive(listById(listId))) return null;
  lane = laneOr(listId, lane);
  const copy = blankTask(listId, t.title, {
    lane, done: lane === DONE_LANE, order: nextOrder(),
    priority: t.priority, tags: [...t.tags],
    subtasks: t.subtasks.map((s) => ({ id: uid(), title: s.title, done: false })),
    description: t.description || '',
    start: t.start, due: t.due, dueTime: t.dueTime, recur: t.recur, reminder: t.reminder,
    recurDay: t.recurDay ?? null,
  });
  if (!copy.done) stampWork(copy, null);               // a copy in Done was not finished now: no date
  armReminder(copy);
  S.tasks.push(copy);
  commit();
  return copy;
}

/* — boards: add, reorder, archive, delete, restore (PRD-improvements US-10) — */

/** A new board, opened at once. Returns it, or null for an empty name.
    id / share: a shared board, made on the server first (PRD-improvements US-12). */
/** Is there already a board, a lane of this board or a priority with this
    name, whatever the capitals (testing report BUG-11)? except: the id of
    the one being renamed. */
export function nameTaken(kind, name, { listId = null, except = null } = {}) {
  const n = String(name ?? '').trim().toLowerCase();
  const pool = kind === 'board' ? S.lists.filter((l) => l.status === 'active')
    : kind === 'lane' ? (listById(listId)?.lanes || [])
    : S.priorities;
  return !!n && pool.some((x) => x.id !== except && x.name.trim().toLowerCase() === n);
}

export function addList(name, { id = uid(), share = null } = {}) {
  const n = String(name ?? '').trim();
  if (!n) return null;
  const list = { id, name: n, lanes: defaultLanes(), status: 'active', archivedAt: null, deletedAt: null, ...(share ? { share } : {}) };
  /* 1.7.0 (BUG-73, review): a new board goes after every other, positions included */
  const last = Math.max(S.lists.length - 1, ...S.lists.map((l) => (Number.isFinite(l.position) ? l.position : -1)));
  list.position = last + 1;
  S.lists.push(list);
  S.currentList = list.id;
  UI.screen = 'list';
  commit();
  return list;
}

/** Drop the board before `beforeId`, or last when null. */
export function reorderList(id, beforeId = null) {
  const i = S.lists.findIndex((l) => l.id === id);
  if (i === -1 || id === beforeId) return;
  const [l] = S.lists.splice(i, 1);
  const j = beforeId ? S.lists.findIndex((x) => x.id === beforeId) : -1;
  S.lists.splice(j === -1 ? S.lists.length : j, 0, l);
  S.lists.forEach((x, n) => { x.position = n; });   // 1.7.0 (BUG-73): the order is on the boards, so it syncs
  commit();
}

/** 1.7.0 (BUG-73): boards by their position; one without (from before 1.7.0) keeps its place. */
export const boardOrder = (lists) => lists.map((l, i) => [l, Number.isFinite(l.position) ? l.position : i])
  .sort((a, b) => a[1] - b[1]).map(([l]) => l);

/* — shared boards: who a board is shared with is the server's answer,
   copied onto the board as `share` (never synced as part of it) — */

/** shares: { [boardId]: { role, ownerEmail, members } }. Redraws only on a
    change. Updates boards that are shared already (made by createShared or
    pulled from their space); never turns a personal board into a shared one,
    which would move its cards into someone else's space. */
export function setShares(shares) {
  let changed = false;
  for (const l of S.lists) {
    const next = shares[l.id];
    if (l.share && next && JSON.stringify(next) !== JSON.stringify(l.share)) { l.share = next; changed = true; }
  }
  if (changed) commit();
}

/** The board and its cards leave this device: removed from the board, left,
    or deleted by its owner (AC-12.9). Returns whether there was one. */
export function removeSharedBoard(id) {
  const l = listById(id); if (!l) return false;
  S.tasks = S.tasks.filter((t) => t.listId !== id);
  S.lists = S.lists.filter((x) => x.id !== id);
  /* 1.7.0 (BUG-28): it was the only live board: a new empty one, not an archived one brought back on
     every device (review) */
  if (!activeLists().length) {
    const last = Math.max(S.lists.length - 1, ...S.lists.map((l) => (Number.isFinite(l.position) ? l.position : -1)));
    S.lists.push({ id: uid(), name: 'Board', lanes: defaultLanes(), status: 'active', archivedAt: null, deletedAt: null, position: last + 1 });
  }
  if (S.currentList === id) S.currentList = activeLists()[0].id;
  if (UI.screen === 'detail' && !taskById(UI.detailId)) { UI.detailId = null; UI.screen = 'list'; }
  commit();
  return true;
}

/** The owner stopped sharing: the board is personal again on this device. */
export function unshare(id) {
  const l = listById(id); if (!l?.share) return;
  delete l.share;
  commit();
}

/** The last live board stays: the app always has one to show. */
export const canRemoveList = (id) => activeLists().some((l) => l.id !== id);

/* Archiving or deleting a board changes the board only. Its cards keep
   their own status and simply stop being live (see `active`), so Restore
   brings every card back exactly where it was. */
function binList(id, status) {
  const l = listById(id);
  if (!l || l.status === status || (isLive(l) && !canRemoveList(id))) return null;
  const prev = { status: l.status ?? 'active', archivedAt: l.archivedAt ?? null };
  const now = Date.now();
  l.status = status;
  l.archivedAt = status === 'archived' ? now : null;
  l.deletedAt = status === 'deleted' ? now : null;
  if (S.currentList === id) S.currentList = activeLists()[0].id;
  if (UI.screen === 'detail' && taskById(UI.detailId)?.listId === id) { UI.detailId = null; UI.screen = 'list'; }
  commit();
  return prev;
}
/** Both return the status and archivedAt the board had (for Undo), or null. */
export const archiveList = (id) => binList(id, 'archived');
export const softDeleteList = (id) => binList(id, 'deleted');

/** Back among the boards, or (Undo of a delete made from Archived) back
    into Archived. Reminders that came due meanwhile are marked used. */
export function restoreList(id, { toArchive = null } = {}) {
  const l = listById(id); if (!l || isLive(l)) return;
  if (toArchive !== null && l.status === 'deleted') {
    l.status = 'archived'; l.archivedAt = toArchive; l.deletedAt = null;
  } else {
    l.status = 'active'; l.archivedAt = null; l.deletedAt = null;
    S.tasks.forEach((t) => { if (t.listId === id && t.status === 'active' && t.reminderFiredAt === null) armReminder(t); });
  }
  commit();
}

/* The board and the cards that travelled with it. Cards archived or deleted
   one by one before the board went stay in their folder; restoring one of
   them falls back to the first board, as for any board that no longer exists. */
function dropList(id) {
  S.tasks = S.tasks.filter((t) => !(t.listId === id && t.status === 'active'));
  S.lists = S.lists.filter((l) => l.id !== id);
}
export function deleteListForever(id) {
  const l = listById(id); if (!l || isLive(l)) return;
  dropList(id);
  commit();
}

/* — lanes (1.4.3) — */

/** A new lane goes just before Done. Returns the lane, or null for an empty name. */
export function addLane(listId, name) {
  const list = listById(listId); const n = (name || '').trim();
  if (!list || !n) return null;
  const lane = { id: uid(), name: n };
  const i = list.lanes.findIndex((l) => l.id === DONE_LANE);
  list.lanes.splice(i === -1 ? list.lanes.length : i, 0, lane);
  commit();
  return lane;
}

/** Any lane but Done, whose name is fixed (PRD-improvements AC-02.1). */
export function renameLane(listId, laneId, name) {
  const lane = listById(listId)?.lanes.find((l) => l.id === laneId); const n = (name || '').trim();
  if (!lane || laneId === DONE_LANE || !n || lane.name === n) return;
  lane.name = n; commit();
}

/** dir -1 moves the lane one column left, +1 one right. Done stays last:
    it does not move, and no lane moves past it (AC-02.3). */
export const canMoveLane = (listId, laneId, dir) => {
  const lanes = lanesOf(listId); const i = lanes.findIndex((l) => l.id === laneId), j = i + dir;
  return i !== -1 && laneId !== DONE_LANE && j >= 0 && j < lanes.length && lanes[j].id !== DONE_LANE;
};
export function moveLane(listId, laneId, dir) {
  const lanes = listById(listId)?.lanes; if (!lanes || !canMoveLane(listId, laneId, dir)) return;
  const i = lanes.findIndex((l) => l.id === laneId), j = i + dir;
  [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
  commit();
}

/** Can the lane go? Any lane but Done (PRD-improvements US-02). */
export const canDeleteLane = (listId, laneId) =>
  laneId !== DONE_LANE && lanesOf(listId).some((l) => l.id === laneId);

/** Where removing the lane sends its cards: the leftmost other lane that
    is not Done, or null when there is none (they go to Deleted). */
export const laneHeir = (listId, laneId) =>
  lanesOf(listId).find((l) => l.id !== DONE_LANE && l.id !== laneId)?.id || null;

/** Removes a lane. Its tasks of every status move to the leftmost other
    lane, and so do archive / delete origins that point at it, so Restore
    still has somewhere to go. With no other lane beside Done, its active
    tasks go to Deleted instead (Restore brings a Backlog back). Returns
    { moved, binned, to }, or null when the lane cannot be deleted. */
export function deleteLane(listId, laneId) {
  const list = listById(listId);
  if (!list || !canDeleteLane(listId, laneId)) return null;
  const to = laneHeir(listId, laneId);
  /* what Undo needs: the lane and its place, and every task it touches as it was */
  const undo = { lane: { ...list.lanes.find((l) => l.id === laneId) }, index: list.lanes.findIndex((l) => l.id === laneId), tasks: [] };
  list.lanes = list.lanes.filter((l) => l.id !== laneId);
  let moved = 0, binned = 0;
  const now = Date.now();
  S.tasks.forEach((t) => {
    if (t.listId === listId && (t.lane === laneId || (t.origin?.listId === listId && t.origin.lane === laneId))) {
      undo.tasks.push({ id: t.id, lane: t.lane, status: t.status, deletedAt: t.deletedAt, archivedAt: t.archivedAt, origin: t.origin ? { ...t.origin } : null });
    }
    if (t.listId === listId && t.lane === laneId) {
      if (to) { t.lane = to; if (t.status === 'active') moved += 1; }
      else if (t.status === 'active') {
        snapshotOrigin(t);
        t.status = 'deleted'; t.deletedAt = now; t.archivedAt = null;
        leaveDetail(t.id); touch(t); binned += 1;
      }
    }
    if (to && t.origin?.listId === listId && t.origin.lane === laneId) t.origin.lane = to;
  });
  commit();
  return { moved, binned, to, undo };
}

/** Undo of deleteLane: the lane back in its place (Done stays last) and its
    tasks as they were. A task changed since (moved on, restored, purged) is
    left alone. False when the board or the lane's name is gone or taken. */
export function restoreLane(listId, undo) {
  const list = listById(listId);
  if (!list || !undo?.lane || list.lanes.some((l) => l.id === undo.lane.id)) return false;
  const done = list.lanes.findIndex((l) => l.id === DONE_LANE);
  const at = Math.min(undo.index, done === -1 ? list.lanes.length : done);
  list.lanes.splice(Math.max(0, at), 0, { ...undo.lane });
  undo.tasks.forEach((u) => {
    const t = taskById(u.id);
    if (!t || t.listId !== listId) return;
    Object.assign(t, { lane: u.lane, status: u.status, deletedAt: u.deletedAt, archivedAt: u.archivedAt, origin: u.origin ? { ...u.origin } : null });
    touch(t);
  });
  commit();
  return true;
}

/** Drag and drop: the lane goes to position `index` among the board's
    lanes (Done stays last whatever the index). */
export function reorderLane(listId, laneId, index) {
  const list = listById(listId);
  if (!list || laneId === DONE_LANE) return;
  const lane = list.lanes.find((l) => l.id === laneId); if (!lane) return;
  const others = list.lanes.filter((l) => l.id !== laneId && l.id !== DONE_LANE);
  const done = list.lanes.find((l) => l.id === DONE_LANE);
  const i = Math.max(0, Math.min(others.length, index));
  others.splice(i, 0, lane);
  const next = done ? [...others, done] : others;
  if (next.every((l, k) => l === list.lanes[k])) return;
  list.lanes = next;
  commit();
}

/* — settings: theme, priority levels, labels — */

export function setTheme(theme) {
  if (!THEMES.includes(theme) || S.theme === theme) return;
  S.theme = theme; commit();
}

/** Settings › Dates (PRD-notes US-09): app-wide, re-renders at once. */
export function setDateFormat(format) {
  if (!isDateFormat(format) || S.dateFormat === format) return;
  S.dateFormat = format; setDefaultDateFormat(format); commit();
}

export function addPriority(name) {
  name = name.trim(); if (!name) return;
  S.priorities.push({ id: uid(), name, color: 'gray' });
  commit();
}

export function updatePriority(id, { name, color }) {
  const p = priorityById(id); if (!p) return;
  if (name !== undefined && name.trim()) p.name = name.trim();
  if (color !== undefined && PRIORITY_COLORS.includes(color)) p.color = color;
  commit();
}

/** dir -1 = up (higher), +1 = down (lower). */
export function movePriority(id, dir) {
  const i = S.priorities.findIndex((p) => p.id === id), j = i + dir;
  if (i === -1 || j < 0 || j >= S.priorities.length) return;
  [S.priorities[i], S.priorities[j]] = [S.priorities[j], S.priorities[i]];
  commit();
}

/** Tasks at this level (any status) drop to no priority. */
export function deletePriority(id) {
  S.priorities = S.priorities.filter((p) => p.id !== id);
  S.tasks.forEach((t) => { if (t.priority === id && own(t)) { t.priority = 'none'; touch(t); } });   // 1.7.0 (BUG-35)
  commit();
}

export function addLabel(name) {
  const [label] = normalizeTags([name]);
  if (!label || allTags().some((x) => sameTag(x, label))) return;
  S.labels.push(label);
  commit();
}

/** Renames the tag on every task (any status); renaming onto an existing
    label merges the two. */
export function renameLabel(from, to) {
  const [label] = normalizeTags([to]);
  if (!label || label === from) return;
  const swap = (tags) => normalizeTags(tags.map((x) => (sameTag(x, from) ? label : x)));
  S.labels = swap(S.labels);
  [...S.tasks.filter(own), ...S.notes].forEach((t) => {   // 1.7.0 (BUG-35)
    if (t.tags.some((x) => sameTag(x, from))) { t.tags = swap(t.tags); touch(t); }
  });
  commit();
}

/** The other label that renaming `from` to `to` would merge into, or null.
    1.7.0 (BUG-70): `to` is read the way renameLabel saves it ("#Work" is
    "Work"), so Settings asks before merging. */
export function labelMergeTarget(from, to) {
  const [label] = normalizeTags([to]);
  return (label && ownTags().find((x) => sameTag(x, label) && !sameTag(x, from))) || null;
}

export function deleteLabel(name) {
  S.labels = S.labels.filter((x) => !sameTag(x, name));
  [...S.tasks.filter(own), ...S.notes].forEach((t) => {   // 1.7.0 (BUG-35)
    if (t.tags.some((x) => sameTag(x, name))) { t.tags = t.tags.filter((x) => !sameTag(x, name)); touch(t); }
  });
  commit();
}

/* — lifecycle: archive / soft delete / restore / purge — */

function snapshotOrigin(t) {
  if (!t.origin) t.origin = { listId: t.listId, lane: t.lane, order: t.order };
}

export function archiveTask(id) {
  const t = taskById(id); if (!t || t.status !== 'active') return;
  snapshotOrigin(t);
  t.status = 'archived'; t.archivedAt = Date.now();
  leaveDetail(id); touch(t); commit();
}

/** Returns the status and archivedAt it had, so Undo can put it back. */
export function softDelete(id) {
  const t = taskById(id); if (!t || t.status === 'deleted') return null;
  const prev = { status: t.status, archivedAt: t.archivedAt };
  snapshotOrigin(t);
  t.status = 'deleted'; t.deletedAt = Date.now(); t.archivedAt = null;
  leaveDetail(id); touch(t); commit();
  return prev;
}

/** Undo for a task deleted from the Archived folder: back into Archived. */
export function returnToArchive(id, archivedAt) {
  const t = taskById(id); if (!t || t.status !== 'deleted') return;
  t.status = 'archived'; t.archivedAt = archivedAt; t.deletedAt = null;
  touch(t); commit();
}

/** Back to the origin board + lane. keepPosition restores the old order
    (Undo); otherwise the task goes to the end. Falls back to the first
    board's Backlog when the origin board is gone. */
export function restoreTask(id, { keepPosition = false } = {}) {
  const t = taskById(id); if (!t || t.status === 'active') return null;
  const o = t.origin || { listId: t.listId, lane: t.lane, order: t.order };
  /* 1.7.0 (BUG-69): an archived board still exists. The task goes back onto
     it, travels with it and comes back when the board is restored. */
  const boardArchived = listById(o.listId)?.status === 'archived';
  const fellBack = !boardArchived && !isLive(listById(o.listId));   // gone, or deleted itself
  t.listId = fellBack ? activeLists()[0].id : o.listId;
  t.lane = !fellBack && lanesOf(t.listId).some((l) => l.id === o.lane) ? o.lane : workLane(t.listId);   // a deleted lane falls back too
  t.order = keepPosition ? o.order : nextOrder();
  const was = placeOf(t);
  t.done = t.lane === DONE_LANE;
  if (was.done !== t.done) stampWork(t, was, { moved: false });
  t.status = 'active'; t.archivedAt = null; t.deletedAt = null; t.origin = null;
  armReminder(t);
  touch(t); commit();
  return { listId: t.listId, lane: t.lane, fellBack, boardArchived };
}

export function deleteForever(id) {
  S.tasks = S.tasks.filter((t) => t.id !== id);
  commit();
}

/** Tasks, notes, meetings and boards alike. */
export function emptyDeleted() {
  folderBoards('deleted').forEach((l) => dropList(l.id));
  S.tasks = S.tasks.filter((t) => t.status !== 'deleted');
  S.notes = S.notes.filter((n) => n.status !== 'deleted');
  dropMedia(S.meetings.filter((m) => m.status === 'deleted'));
  S.meetings = S.meetings.filter((m) => m.status !== 'deleted');
  commit();
}

/** Drops deleted tasks, notes, meetings and boards (with their cards) older
    than RETENTION_DAYS. Returns how many records went. may(kind, x): may
    this one go (1.7.0, BUG-26: signed in, sync.js lets go only what the
    account holds the same). */
export function purgeDeleted(now = Date.now(), may = () => true) {
  const keep = (kind) => (x) => x.status !== 'deleted' || now - x.deletedAt < RETENTION_MS || !may(kind, x);
  const before = S.tasks.length + S.notes.length + S.meetings.length + S.lists.length;
  S.lists.filter((l) => !keep('list')(l)).forEach((l) => dropList(l.id));
  S.tasks = S.tasks.filter(keep('task'));
  S.notes = S.notes.filter(keep('note'));
  dropMedia(S.meetings.filter((m) => !keep('meeting')(m)));
  S.meetings = S.meetings.filter(keep('meeting'));
  const removed = before - S.tasks.length - S.notes.length - S.meetings.length - S.lists.length;
  if (removed) save();
  return removed;
}

/* ── Records in and out (1.6.0: the export file and sync) ────────────── */

/** Only the sample boards and tasks a fresh install shows, never changed:
    such a device counts as empty on a first sign-in (PRD-accounts AC-06.1). */
export function isUntouchedSeed(state = S) {
  const s = seed();
  const titles = new Set(s.tasks.map((t) => t.title));
  const boards = new Set(s.lists.map((l) => l.id));
  return !state.notes.length && !state.meetings.length && !state.labels.length
    && state.lists.length === s.lists.length && state.lists.every((l) => boards.has(l.id) && (l.status ?? 'active') === 'active')
    && state.tasks.length === s.tasks.length
    && state.tasks.every((t) => titles.has(t.title) && t.status === 'active' && t.updatedAt === t.createdAt);
}

const KIND_LIST = { list: 'lists', task: 'tasks', note: 'notes', meeting: 'meetings' };

/** Changes from another device (sync.js has cleaned them and put back what
    this device owns). No touch(): a record keeps the updatedAt it arrived
    with. A task whose schedule changed is re-armed; a meeting deleted
    elsewhere takes its local recording with it. */
export function applyRemote({ upserts = [], deletes = [] }) {
  if (!upserts.length && !deletes.length) return;
  const now = Date.now();
  for (const { kind, record } of upserts) {
    if (kind === 'settings') {
      if (isDateFormat(record.dateFormat)) { S.dateFormat = record.dateFormat; setDefaultDateFormat(record.dateFormat); }
      if (record.priorities?.length || !S.priorities.length) S.priorities = record.priorities;
      S.labels = record.labels || [];
      if (Array.isArray(record.imports)) S.importLayouts = record.imports;   // absent: sent by a device that does not know them
      continue;
    }
    const arr = S[KIND_LIST[kind]]; if (!arr) continue;
    const i = arr.findIndex((x) => x.id === record.id);
    if (kind === 'task') {
      const old = i === -1 ? null : arr[i];
      if (!old || reminderKey(old) !== reminderKey(record)) armReminder(record, now);
      doneOrigin.delete(record.id);
    }
    if (i === -1) arr.push(record); else arr[i] = record;
  }
  for (const { kind, id } of deletes) {
    const key = KIND_LIST[kind]; if (!key) continue;
    if (kind === 'meeting') dropMedia(S.meetings.filter((m) => m.id === id));
    S[key] = S[key].filter((x) => x.id !== id);
  }
  if (upserts.some((u) => u.kind === 'list')) S.lists = boardOrder(S.lists);   // 1.7.0 (BUG-73): the order from the other device
  if (!S.lists.length) S.lists.push({ id: uid(), name: 'Board', lanes: defaultLanes() });   // the app always has a board
  withSettings(S);
  const gone = (id) => !taskById(id) && !noteById(id) && !meetingById(id);
  if (['detail', 'note', 'meeting'].includes(UI.screen) && gone(UI.detailId)) {
    UI.screen = UI.screen === 'note' ? 'notes' : UI.screen === 'meeting' ? 'meetings' : 'list';
    UI.detailId = null;
  }
  save(); renderer(); afterCommit();
}

/** A deep copy of what the person made: boards, tasks, notes, meetings and
    the settings that travel with them. Nothing that belongs to the device
    (theme, sorts, the plan cache, the AI switches) is in it. */
export function exportRecords() {
  return JSON.parse(JSON.stringify({
    lists: S.lists, tasks: S.tasks, notes: S.notes, meetings: S.meetings,
    settings: { dateFormat: S.dateFormat, priorities: S.priorities, labels: S.labels, imports: S.importLayouts },
  }));
}

/** Puts a set of records in place of the ones on this device. The caller
    has validated them (backup.js cleanRecords). What the device owns stays:
    a meeting that is already here keeps its recording, open jobs and last
    error; recordings of meetings that go are removed, but only once the
    new document is saved. A reminder whose moment has passed is marked
    used rather than fired on the spot. Throws when storage refuses the
    document, leaving everything as it was. */
export function replaceRecords({ lists, tasks, notes, meetings, settings }) {
  const before = {
    lists: S.lists, tasks: S.tasks, notes: S.notes, meetings: S.meetings,
    dateFormat: S.dateFormat, priorities: S.priorities, labels: S.labels, currentList: S.currentList,
    importLayouts: S.importLayouts,   // 1.7.0 (BUG-59): a refused restore left them replaced, and the next save kept them
  };
  const mine = new Map(S.meetings.map((m) => [m.id, m]));
  const now = Date.now();
  S.lists = lists;
  S.tasks = tasks;
  S.tasks.forEach((t) => { if (t.reminderFiredAt === null) armReminder(t, now); });
  S.notes = notes;
  S.meetings = meetings.map((m) => {
    const local = mine.get(m.id);
    return {
      ...m,
      recording: local?.recording ?? null,
      jobs: local?.jobs ?? { transcribe: null, summarise: null },
      lastError: local?.lastError ?? null,
    };
  });
  if (isDateFormat(settings.dateFormat)) S.dateFormat = settings.dateFormat;   // else this device keeps its own
  S.priorities = settings.priorities; S.labels = settings.labels;
  if (Array.isArray(settings.imports)) S.importLayouts = settings.imports;   // a file from before 1.7.0 has none: this device keeps its own
  withSettings(S);
  if (!isLive(listById(S.currentList))) S.currentList = activeLists()[0].id;
  doneOrigin.clear();
  try { write(); } catch (e) {
    Object.assign(S, before);
    withSettings(S);
    throw e;
  }
  const kept = new Set(S.meetings.map((m) => m.id));
  dropMedia(before.meetings.filter((m) => !kept.has(m.id)));
  if (['detail', 'note', 'meeting'].includes(UI.screen)) UI.screen = 'list';
  UI.detailId = null; UI.query = ''; UI.queryKey = null; UI.tagFilter = null;
  renderer(); afterCommit();
}
