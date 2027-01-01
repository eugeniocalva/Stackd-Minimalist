/* Sync (PRD-accounts US-05, US-06; architecture §29, §30 "Sync protocol").

   Diff against a shadow, not instrument every mutation: after a commit the
   engine takes the wire form of every record, hashes it, and compares with
   the hash it last synced. Changed or new → a change; in the shadow but
   gone → a tombstone. The records' own updatedAt keeps its meaning; sync
   has its own clock (changedAt), corrected by the server's.

   The top half is pure and runs under `npm run check` (check-sync.mjs);
   the runner below it talks to the proxy through net.js and is a no-op on
   a signed-out device (AC-01.2). */

import { S, applyRemote, replaceRecords, isUntouchedSeed, setShares, removeSharedBoard, purgeDeleted, boardOrder } from './store.js';
import { request as call } from './net.js';
import { signedIn, current, onForget, patch } from './account.js';
import { cleanRemote, keep } from './backup.js';

export const KINDS = ['list', 'task', 'note', 'meeting', 'settings'];
export const SYNC_KEY = 'stackd-sync';
/* 1.7.0 (BUG-22): what this device last synced, kept aside at a "Keep a copy" sign-out (architecture §29) */
export const KEPT_KEY = 'stackd-sync-kept';
export const BATCH = 200;
export const DEBOUNCE_MS = 2000;
export const POLL_MS = 30_000;               // while visible (PRD-improvements AC-11.1)

/* ── pure ────────────────────────────────────────────────────────────── */

/** JSON with keys sorted, so equal records always hash the same. */
export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
}

/** 53-bit string hash (cyrb53), hex. Change detection only, not security. */
export function hash(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

/** How a card on a shared board says who finished it (PRD 1.7.0 decision 202):
    a code only that person's own apps recognise. Never the account's id, which
    the others on the board would receive, and which a plan is tied to. */
export const finisherCode = (userId) => (userId ? hash(`finished by ${userId}`) : null);

/** What leaves the device for each kind (AC-05.1, AC-05.2): never a
    recording, a job, an error, or when a reminder last fired. */
export function toWire(kind, x) {
  if (kind === 'task') { const { reminderFiredAt, ...t } = x; return t; }
  if (kind === 'meeting') { const { recording, jobs, lastError, ...m } = x; return m; }
  if (kind === 'settings') return { dateFormat: x.dateFormat, priorities: x.priorities, labels: x.labels, imports: x.importLayouts || [] };
  if (kind === 'list') { const { share, ...l } = x; return l; }   // who it is shared with is the server's to say
  return { ...x };
}

/** Puts back what the device owns. local: the record here now, if any. */
export function fromWire(kind, data, local) {
  if (kind === 'task') return { ...data, reminderFiredAt: local?.reminderFiredAt ?? null };
  if (kind === 'meeting') {
    return { ...data, recording: local?.recording ?? null, jobs: local?.jobs ?? { transcribe: null, summarise: null }, lastError: local?.lastError ?? null };
  }
  return data;
}

const plural = { list: 'lists', task: 'tasks', note: 'notes', meeting: 'meetings' };
const ID = /^[A-Za-z0-9_-]{1,64}$/;
/* 1.7.0 (BUG-73): where a shared board sits among the boards is each person's own: its position stays out of the space */
const wireOf = (kind, x, space = null) => { const d = toWire(kind, x); if (space && kind === 'list') delete d.position; return d; };

/** 'task:a1b2' → { kind, id, data } for everything that syncs. A shared
    board and its cards live in their space, never in the personal records
    (architecture §39): space: that board's records only; without it,
    everything but the shared boards. */
export function collect(state, { space = null } = {}) {
  const out = new Map();
  const shared = new Set((state.lists || []).filter((l) => l.share).map((l) => l.id));
  const inScope = (kind, x) => {
    const board = kind === 'list' ? x.id : kind === 'task' ? x.listId : null;
    /* a space takes its board only once the board here is the shared one:
       a personal board that happens to have that id never goes into it */
    return space ? board === space && shared.has(space) : !shared.has(board);
  };
  for (const kind of space ? ['list', 'task'] : ['list', 'task', 'note', 'meeting']) {
    for (const x of state[plural[kind]] || []) if (inScope(kind, x)) out.set(`${kind}:${x.id}`, { kind, id: x.id, data: wireOf(kind, x, space) });
  }
  if (!space) out.set('settings:settings', { kind: 'settings', id: 'settings', data: toWire('settings', state) });
  return out;
}

/** A changedAt the server can order: server time, and always later than
    the last one this record had, whatever the device clock says. */
export const nextChangedAt = (now, offset, previous = 0) => Math.max(Math.round(now + offset), previous + 1);

/** shadow: key → [hash, changedAt]. Returns the changes, each with its hash.
    seen, when given, gets every record's hash as it is now. */
export function diff(collected, shadow, now, offset = 0, seen = null) {
  const changes = [];
  for (const [key, r] of collected) {
    const h = hash(canonical(r.data));
    seen?.set(key, h);   // 1.7.0 (BUG-23): what each record was when the request left
    const s = shadow[key];
    if (!s || s[0] !== h) changes.push({ key, hash: h, kind: r.kind, id: r.id, changedAt: nextChangedAt(now, offset, s?.[1]), deleted: false, data: r.data });
  }
  for (const key of Object.keys(shadow)) {
    if (collected.has(key) || shadow[key][0] === null) continue;
    const [kind, id] = key.split(':');
    changes.push({ key, hash: null, kind, id, changedAt: nextChangedAt(now, offset, shadow[key][1]), deleted: true, data: null });
  }
  return changes;
}

const countsOf = (s) => ({ list: s.lists?.length || 0, task: s.tasks?.length || 0, note: s.notes?.length || 0, meeting: s.meetings?.length || 0 });
const empty = (c) => !c.task && !c.note && !c.meeting;

/** First sign-in on a device (AC-06.1 to 06.4). local.untouched: only the
    samples. An empty account takes what the device has (samples too, so
    the next device downloads them instead of adding its own: no doubles);
    an empty or untouched device takes the account's; both → ask. */
export function mergePlan(local, remote) {
  if (empty(remote.counts) && !remote.counts.list) return 'upload';
  if (local.untouched || empty(local.counts)) return 'download';
  return 'ask';
}

/** 1.7.0 (BUG-22): Merge, a record both hold and differently: whose copy
    stays. kept: [hash, changedAt] of what this device last synced, if it
    kept it at sign-out. Not changed here since → the account's. A task,
    note or meeting changed here → this device's if the account did not
    change it since, else the later edit (its updatedAt against the
    account's changedAt, both on the server's clock). A board or the
    settings changed here → this device's if the account did not change
    since, else both together (unionOf). */
export function mergeWinner(kind, mine, theirs, kept, offset = 0) {
  if (kept && kept[0] === hash(canonical(mine))) return 'server';
  if (kind === 'list' || kind === 'settings') return kept && theirs.changedAt <= kept[1] ? 'local' : 'union';
  /* review: the account did not change it since → this device's change stands, also one that
     does not move updatedAt (archive, delete, restore, a new order) */
  if (kept && theirs.changedAt <= kept[1]) return 'local';
  return (mine.updatedAt || 0) + offset > theirs.changedAt ? 'local' : 'server';
}

/** 1.7.0 (BUG-22): the account's board with this device's lanes it lacks
    (before Done), or its settings with this device's priority levels,
    labels and remembered imports added. */
export function unionOf(kind, mine, theirs) {
  const add = (a = [], b = []) => [...a, ...b.filter((x) => !a.some((y) => (y?.id ?? y) === (x?.id ?? x)))];
  if (kind === 'list') {
    const lanes = (l) => (l.lanes || []).filter((x) => x.id !== 'done');
    return { ...theirs, lanes: [...add(lanes(theirs), lanes(mine)), ...(theirs.lanes || []).filter((x) => x.id === 'done')] };
  }
  return { ...theirs, priorities: add(theirs.priorities, mine.priorities), labels: add(theirs.labels, mine.labels), imports: add(theirs.imports, mine.imports) };
}

/* ── the runner ──────────────────────────────────────────────────────── */

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(SYNC_KEY));
    return v && v.userId === current()?.userId ? v : null;
  } catch { return null; }
}
let doc = null;          // { userId, cursor, serverOffset, shadow, lastSyncAt, paused, spaces: { [id]: { cursor, shadow } }, shared }
const saveDoc = () => { if (doc) localStorage.setItem(SYNC_KEY, JSON.stringify(doc)); };
export const started = () => !!(signedIn() && (doc || load()));

let status = { state: 'synced', pending: 0, lastSyncAt: null, paused: null };
const listeners = new Set();
export const state = () => status;
export function onState(fn) { listeners.add(fn); }
function setStatus(patchObj) {
  status = { ...status, ...patchObj };
  listeners.forEach((fn) => fn(status));
}

let timer = null, running = null, again = false, blocked = () => false;
/** lock.js: no sync while the app is locked. */
export function setBlocked(fn) { blocked = fn; }

/** The debounced entry point every trigger uses (AC-05.4). */
export function request(reason = 'edit') {
  if (!signedIn() || !(doc || (doc = load()))) return;
  clearTimeout(timer);
  timer = setTimeout(() => { timer = null; run(); }, reason === 'edit' ? DEBOUNCE_MS : 0);
}

/** Sync now (AC-05.4): at once, and the answer says how it went. */
export async function now() {
  if (!signedIn() || !(doc || (doc = load()))) return status;
  clearTimeout(timer); timer = null;
  await run();
  return status;
}

const editing = () => {
  const a = globalThis.document?.activeElement;
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable);
};

async function run() {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do { again = false; await once(); } while (again);
    } finally { running = null; }
  })();
  return running;
}

/* — shared boards (PRD-improvements US-12): one space per shared board — */

const spacesOf = () => (doc.spaces ||= {});
const spaceDiff = (id, seen = null) => diff(collect(S, { space: id }), spacesOf()[id].shadow, Date.now(), doc.serverOffset, seen);
/** Everything waiting: personal and every shared board. */
function pendingNow() {
  if (!doc) return 0;
  return diff(collect(S), doc.shadow, Date.now(), doc.serverOffset).length
    + Object.keys(spacesOf()).reduce((n, id) => n + spaceDiff(id).length, 0);
}

const sharedListeners = new Set();
/** Membership and invitations as the last sync answer gave them. */
export const shared = () => doc?.shared || { spaces: [], invites: [] };
export function onShared(fn) { sharedListeners.add(fn); }
const goneListeners = new Set();
/** A shared board left this device (removed, left, deleted by its owner). */
export function onGone(fn) { goneListeners.add(fn); }

/** Start syncing a board through its space (after creating or accepting it). */
export function addSpace(id) {
  if (!doc) return;
  spacesOf()[id] ||= { cursor: 0, shadow: {}, fresh: true };   // 1.7.0 (BUG-22): pulled before anything is sent
  saveDoc();
}
/** The answer to any /v1/spaces call, or the `shared` part of a sync. */
export function applyShared(sh) {
  if (!doc || !sh) return;
  doc.shared = { spaces: sh.spaces || [], invites: sh.invites || [] };
  for (const s of doc.shared.spaces) spacesOf()[s.id] ||= { cursor: 0, shadow: {}, fresh: true };   // 1.7.0 (BUG-22): as above
  setShares(Object.fromEntries(doc.shared.spaces.map((s) => [s.id, { role: s.role, ownerEmail: s.ownerEmail, members: s.members }])));
  saveDoc();
  sharedListeners.forEach((fn) => fn(doc.shared));
}
function spaceGone(id) {
  const board = S.lists.find((l) => l.id === id);
  delete spacesOf()[id];
  if (doc.shared) doc.shared.spaces = doc.shared.spaces.filter((s) => s.id !== id);
  /* 1.7.0 (BUG-43): only a board still shared here goes. The owner's other
     device may have sent it back in this same sync as a personal board in
     Deleted ("Delete for everyone"): removing that deleted it for good. */
  if (board?.share && removeSharedBoard(id)) goneListeners.forEach((fn) => fn(board.name));
}
/** The owner deleted the space: the board stays here as a personal one (the caller deletes it). */
export function dropSpace(id) {
  if (!doc) return;
  delete spacesOf()[id];
  if (doc.shared) doc.shared.spaces = doc.shared.spaces.filter((s) => s.id !== id);
  saveDoc();
}
export const leaveSpace = (id) => { if (doc) { spaceGone(id); saveDoc(); } };

async function once() {
  if (!signedIn() || !doc || blocked()) return;
  if (globalThis.navigator?.onLine === false) {
    setStatus({ state: 'offline', pending: pendingNow() });
    return;
  }
  /* inbound changes never move a caret: wait for the field to be left */
  if (editing()) { clearTimeout(timer); timer = setTimeout(() => { timer = null; run(); }, DEBOUNCE_MS); return; }
  setStatus({ state: 'syncing' });
  try {
    let more = true;
    const wire = (cs) => cs.map(({ key, hash: _h, ...c }) => c);
    while (more) {
      const seen = new Map(), seenIn = {};   // 1.7.0 (BUG-23): each record as this request found it
      const changes = diff(collect(S), doc.shadow, Date.now(), doc.serverOffset, seen).slice(0, BATCH);
      /* 1.7.0 (BUG-22): a shared board new to this sync sends nothing before it has been pulled */
      const spaceChanges = Object.fromEntries(Object.keys(spacesOf()).map((id) => [id, spacesOf()[id].fresh ? [] : spaceDiff(id, (seenIn[id] = new Map())).slice(0, BATCH)]));
      const spaces = Object.fromEntries(Object.entries(spaceChanges).map(([id, cs]) => [id, { cursor: spacesOf()[id].cursor, changes: wire(cs) }]));
      const sent = performance.now?.() ?? 0;
      const r = await call('/v1/sync', { method: 'POST', body: { cursor: doc.cursor, changes: wire(changes), spaces }, timeout: 60_000 });
      const rtt = (performance.now?.() ?? 0) - sent;
      doc.serverOffset = Math.round(r.serverTime + rtt / 2 - Date.now());
      const refused = new Set((r.rejected || []).map((x) => `${x.kind}:${x.id}`));
      for (const c of changes) if (!refused.has(c.key)) doc.shadow[c.key] = [c.hash, c.changedAt];
      /* refused because the server already deleted it: it goes here too, even if this device missed the tombstone */
      const gone = (r.rejected || []).filter((x) => x.reason === 'deleted')
        .map((x) => ({ kind: x.kind, id: x.id, changedAt: 0, deleted: true, data: null }));
      /* true when something that came in has to go back out (a description an old device left out) */
      const again = applyInbound([...(r.changes || []), ...gone], { seen });
      doc.cursor = r.cursor;
      more = r.more || changes.length === BATCH || !!again;
      for (const [id, res] of Object.entries(r.spaces || {})) {
        if (!spacesOf()[id]) continue;
        if (res.gone) { spaceGone(id); continue; }
        const sp = spacesOf()[id];
        const no = new Set((res.rejected || []).map((x) => `${x.kind}:${x.id}`));
        for (const c of spaceChanges[id] || []) if (!no.has(c.key)) sp.shadow[c.key] = [c.hash, c.changedAt];
        const dead = (res.rejected || []).filter((x) => x.reason === 'deleted').map((x) => ({ kind: x.kind, id: x.id, changedAt: 0, deleted: true, data: null }));
        /* refused for permission: take the server's version back on the next full pull */
        if ((res.rejected || []).some((x) => x.reason === 'not_allowed')) sp.cursor = 0;
        else sp.cursor = res.cursor;
        if (sp.fresh) {
          /* 1.7.0 (BUG-22): its first pull sets the shadow; what this device holds newer goes in the next round */
          seed([...(res.changes || []), ...dead], doc.kept?.[id], { space: id });
          if (!res.more) { delete sp.fresh; if (doc.kept) delete doc.kept[id]; more = true; }
        } else if (applyInbound([...(res.changes || []), ...dead], { space: id, seen: seenIn[id] })) more = true;
        if (res.more || (spaceChanges[id] || []).length === BATCH) more = true;
      }
      applyShared(r.shared);
    }
    if (doc.kept && !Object.values(spacesOf()).some((s) => s.fresh)) delete doc.kept;
    /* 1.7.0 (BUG-26): signed in, the 30-day clean-up of Deleted runs here,
       after a pull, and takes only what the account still holds the same
       (deleted, same deletedAt). A copy restored on another device came
       back in the pull and stays. The removals go in another round. */
    if (purgeDeleted(Date.now(), synced)) again = true;
    doc.lastSyncAt = Date.now(); doc.paused = null;
    saveDoc();
    setStatus({ state: 'synced', pending: 0, lastSyncAt: doc.lastSyncAt, paused: null });
  } catch (e) {
    saveDoc();
    const pending = pendingNow();
    if (e.code === 'offline' || e.code === 'timeout') setStatus({ state: 'offline', pending });
    else setStatus({ state: 'paused', pending, paused: { code: e.code, message: e.message, at: Date.now() } });
    if (e.code === 'accept_required') patch({ needsAccept: true });
  }
}


/** One change per record: the latest by the server's changedAt. */
function latestByKey(changes) {
  const out = new Map();
  for (const c of changes) {
    const key = `${c.kind}:${c.id}`;
    if (!out.has(key) || (c.changedAt || 0) >= (out.get(key).changedAt || 0)) out.set(key, c);
  }
  return [...out.values()];
}

/** Pulled changes → the store, cleaned first; the shadow moves before the
    store does, so applying never looks like a local edit. Returns true when
    a record has to be sent again (see resend below). seen: the hashes the
    request went out with (diff), so an edit made meanwhile is kept. */
function applyInbound(changes, { space = null, seen = null } = {}) {
  /* a space's cards that came before its board wait for it (below) */
  const sp = space ? spacesOf()[space] : null;
  const waiting = space ? sp : doc;      // 1.7.0 (BUG-44): personal cards wait for their board too
  if (waiting?.held) changes = latestByKey([...Object.values(waiting.held), ...changes]);
  if (!changes.length) return;
  /* a space whose id is a personal board here is not that board: ignore it */
  if (space && S.lists.some((l) => l.id === space && !l.share)) return;
  const shadow = space ? sp.shadow : doc.shadow;
  const upserts = [], deletes = [];
  const incomingLists = changes.filter((c) => c.kind === 'list' && !c.deleted).map((c) => c.data);
  const lists = [...S.lists.filter((l) => !incomingLists.some((x) => x?.id === l.id)), ...incomingLists];
  /* Without its board, a card would be cleaned onto the first board here, a
     personal one, and sync from there as personal. It happens when the
     board record is on a later page (renamed after many cards were added)
     or was never sent. Such cards are kept, unapplied and out of the
     shadow, until the board arrives; the space going drops them. */
  const boardHere = !space || lists.some((l) => l?.id === space);
  const held = {};
  const settings = changes.find((c) => c.kind === 'settings' && !c.deleted)?.data;
  const priorities = Array.isArray(settings?.priorities) ? settings.priorities : S.priorities;
  const order = { settings: 0, list: 1, task: 2, note: 3, meeting: 4 };
  const share = space ? S.lists.find((l) => l.id === space)?.share || shared().spaces.find((s) => s.id === space) || { role: 'member' } : null;
  for (const c of [...changes].sort((a, b) => order[a.kind] - order[b.kind])) {
    const key = `${c.kind}:${c.id}`;
    /* a shared board takes only its board and its cards */
    if (space && !(c.kind === 'list' ? c.id === space : c.kind === 'task' && (c.deleted || c.data?.listId === space))) continue;
    /* …and never a board or card this device holds outside that space */
    const mine = space && c.kind !== 'settings' ? (S[plural[c.kind]] || []).find((x) => x.id === c.id) : null;
    const foreign = !!mine && (c.kind === 'list' ? !mine.share : mine.listId !== space);
    if (c.deleted) { shadow[key] = [null, c.changedAt]; if (!foreign) deletes.push({ kind: c.kind, id: c.id }); continue; }
    if (foreign) continue;
    if (!boardHere) { held[key] = c; continue; }
    /* 1.7.0 (BUG-23): changed here while the request was out: the answer
       (often the echo of what was sent) is not put over it; the change goes
       in the next request, later than this one */
    const here = c.kind === 'settings' ? S : (S[plural[c.kind]] || []).find((x) => x.id === c.id);
    if (seen?.has(key) && here && hash(canonical(wireOf(c.kind, here, space))) !== seen.get(key)) {
      /* review: the shadow takes the server's copy, so this device's record, whatever it is by the
         next sync (even a change undone back to the old one), differs from it and is sent: both
         devices end with the same copy, the last one written */
      shadow[key] = [hash(canonical(c.data)), Math.max(shadow[key]?.[1] || 0, c.changedAt || 0)];
      continue;
    }
    /* 1.7.0 (BUG-44): a personal card whose board is not here is never put on
       another board. A live one waits for its board (on a later page), as a
       shared board's cards do; one in Archived or Deleted keeps its board's
       id (the board may be gone for good; Restore then picks one). */
    const homeless = !space && c.kind === 'task' && !lists.some((l) => l?.id === c.data?.listId);
    /* its board was deleted for good: a live card is not brought back onto nothing; one archived or
       deleted still follows the account (review), keeping its board's id like the others below */
    if (homeless && shadow[`list:${c.data?.listId}`]?.[0] === null && (c.data?.status ?? 'active') === 'active') continue;
    if (homeless && (c.data?.status ?? 'active') === 'active') { held[key] = c; continue; }
    /* another person's priority level may not exist here: shown as none, kept as it is (AC-12.10) */
    const prios = space && c.kind === 'task' && typeof c.data?.priority === 'string' && !priorities.some((p) => p.id === c.data.priority)
      ? [...priorities, { id: c.data.priority }] : priorities;
    let clean;
    try { clean = cleanRemote(c.kind, c.data, { lists, priorities: prios }); } catch { continue; }   // unreadable: skip, keep ours
    if (space && c.kind === 'task' && clean.listId !== space) continue;                               // never onto another board
    const isId = (v) => typeof v === 'string' && ID.test(v);
    if (homeless && isId(c.data.listId)) { clean.listId = c.data.listId; if (isId(c.data.lane)) clean.lane = c.data.lane; }   // 1.7.0 (BUG-44)
    const local = c.kind === 'settings' ? null : (S[plural[c.kind]] || []).find((x) => x.id === c.id);
    const record = c.kind === 'settings' ? clean : fromWire(c.kind, clean, local);
    if (space && c.kind === 'list') {
      record.share = { role: share.role, ownerEmail: share.ownerEmail, members: share.members || [] };
      /* 1.7.0 (BUG-73): its place among this person's boards is this device's */
      if (Number.isFinite(local?.position)) record.position = local.position; else delete record.position;
    }
    /* A device still on 1.6.0 does not know descriptions: when it edits a
       task it sends the whole task without one, and the account takes that
       as the newest copy. 1.7.0 always writes the field once a task has had
       a description, even an emptied one, so a task that arrives with no
       such field came from an old device: the description here is kept,
       and the task is sent again so the account has it back (PRD 1.7.0
       §05, decision 29). */
    let resend = false;
    if (c.kind === 'task' && local) {
      for (const field of ['description', 'importKey']) {
        if (!(field in clean) && local[field]) { record[field] = local[field]; resend = true; }
      }
      /* and for when work began and ended (part J). Finished there: that
         device did not say when, so there is no date; opened again: none */
      for (const field of ['startedAt', 'completions', ...(clean.done && local.done ? ['doneAt', 'doneBy'] : [])]) {
        if (!(field in clean) && (Array.isArray(local[field]) ? local[field].length : local[field])) { record[field] = local[field]; resend = true; }
      }
    }
    /* the same for what the import guide remembers, which such a device
       leaves out of the settings: kept here (the store only takes a list
       that was sent) and sent again */
    if (c.kind === 'settings' && !('imports' in clean) && S.importLayouts?.length) resend = true;
    /* 1.7.0 (BUG-73): and for a board's position, which such a device leaves out */
    if (!space && c.kind === 'list' && !('position' in clean) && Number.isFinite(local?.position)) { record.position = local.position; resend = true; }
    upserts.push({ kind: c.kind, record, key, changedAt: c.changedAt, resend });
  }
  if (waiting) { if (Object.keys(held).length) waiting.held = held; else delete waiting.held; }
  applyRemote({ upserts, deletes });
  /* the shadow takes what the store now holds, so the next diff sees no change */
  const now = collect(S, { space });
  for (const u of upserts) {
    const r = now.get(u.key);
    /* a record to send again gets a hash nothing has, so the next diff picks it up */
    if (r) shadow[u.key] = [u.resend ? '' : hash(canonical(r.data)), u.changedAt];
  }
  return upserts.some((u) => u.resend);
}

/** 1.7.0 (BUG-22): a Merge after a sign-in, and a shared board new to this
    sync, start from the account's copies, pulled first. What both hold the
    same counts as synced; where they differ mergeWinner decides, from what
    this device kept when it signed out (kept: key → [hash, changedAt]).
    Only what the account lacks, or holds older, goes up: the shadow takes
    the account's copy, so the next diff sends this device's, later. */
function seed(changes, kept, { space = null } = {}) {
  const shadow = space ? spacesOf()[space].shadow : doc.shadow;
  const mineAll = collect(S, { space });
  const take = [], theirs = {};
  for (const c of latestByKey(changes)) {
    const key = `${c.kind}:${c.id}`;
    const mine = mineAll.get(key);
    if (c.deleted || !mine) { take.push(c); continue; }        // deleted there, or not here: as any pull
    const h = hash(canonical(c.data));
    const win = hash(canonical(mine.data)) === h ? 'same' : mergeWinner(c.kind, mine.data, c, kept?.[key], doc.serverOffset);
    if (win === 'server') { take.push(c); continue; }
    if (win === 'union') take.push({ ...c, data: unionOf(c.kind, mine.data, c.data) });
    theirs[key] = [h, c.changedAt];
  }
  applyInbound(take, { space });
  Object.assign(shadow, theirs);
}

/** 1.7.0 (BUG-26): this device's copy is the one it last synced, unchanged. */
function synced(kind, x) {
  const space = kind === 'task' && S.lists.find((l) => l.id === x.listId)?.share ? x.listId : null;
  const s = (space ? spacesOf()[space]?.shadow : doc.shadow)?.[`${kind}:${x.id}`];
  return !!s && s[0] === hash(canonical(wireOf(kind, x, space)));
}

/** The 30-day clean-up of Deleted at launch and on opening Deleted. 1.7.0
    (BUG-26): signed in, it waits for a sync (see once), so a copy restored
    on another device is pulled before anything is removed for good. */
export const cleanUpDeleted = () => (signedIn() ? 0 : purgeDeleted());

/* — first sign-in (AC-06.1 to 06.5) — */

/** → 'upload' | 'download' | 'ask', with both sides' counts. */
export async function firstPlan() {
  const r = await call('/v1/sync/summary');
  const local = { untouched: isUntouchedSeed(), counts: countsOf(S) };
  return { plan: mergePlan(local, { counts: r.counts }), local: local.counts, remote: r.counts, serverTime: r.serverTime };
}

/** choice: 'upload' (account empty), 'download' (device empty or samples),
    'merge' (keep both) or 'replace' (use the account). */
export async function firstSync(choice) {
  const a = current(); if (!a) return;
  /* 1.7.0 (BUG-25): the new sync state goes in place only once its pulls are
     in. Until then no sync runs with it; if a pull fails there is none, and
     the next try plans again instead of uploading the samples over the account. */
  doc = null; localStorage.removeItem(SYNC_KEY);
  const next = { userId: a.userId, cursor: 0, serverOffset: 0, shadow: {}, lastSyncAt: null, paused: null, spaces: {}, shared: null };
  let kept = null;
  try { kept = JSON.parse(localStorage.getItem(KEPT_KEY)); } catch { /* none */ }
  if (kept?.userId !== a.userId) kept = null;
  if (choice === 'merge' || choice === 'replace') keep(choice);
  const all = [];
  if (choice !== 'upload') {
    /* everything the account has (a Merge starts from it too: BUG-22) */
    let cursor = 0, more = true;
    while (more) {
      const r = await call('/v1/sync', { method: 'POST', body: { cursor, changes: [] }, timeout: 60_000 });
      all.push(...r.changes); cursor = r.cursor; more = r.more;
      next.serverOffset = Math.round(r.serverTime - Date.now());
    }
    next.cursor = cursor;
    if (current()?.userId !== a.userId) return;      // signed out meanwhile
  }
  if (choice === 'upload') doc = next;
  if (choice === 'merge') { doc = next; seed(all, kept?.shadow); doc.kept = kept?.spaces || null; }
  if (choice === 'download' || choice === 'replace') {
    /* everything the account has, installed in place of this device's */
    const live = all.filter((c) => !c.deleted);
    const lists = boardOrder(live.filter((c) => c.kind === 'list').map((c) => cleanRemote('list', c.data, { lists: [], priorities: [] })));   // 1.7.0 (BUG-73): in the account's order
    const set = live.find((c) => c.kind === 'settings');
    const settings = set ? cleanRemote('settings', set.data, { lists, priorities: [] }) : { dateFormat: S.dateFormat, priorities: S.priorities, labels: S.labels };
    const read = (kind) => live.filter((c) => c.kind === kind).flatMap((c) => {
      try { return [cleanRemote(kind, c.data, { lists, priorities: settings.priorities })]; } catch { return []; }
    });
    if (lists.some((l) => l.status === 'active')) {
      replaceRecords({ lists, tasks: read('task'), notes: read('note'), meetings: read('meeting'), settings });
    }
    for (const [key, r] of collect(S)) {
      const c = all.find((x) => `${x.kind}:${x.id}` === key);
      next.shadow[key] = [hash(canonical(r.data)), c?.changedAt || 0];
    }
    all.filter((c) => c.deleted).forEach((c) => { next.shadow[`${c.kind}:${c.id}`] = [null, c.changedAt]; });
    doc = next;
  }
  localStorage.removeItem(KEPT_KEY);
  saveDoc();
  await run();
}

/** Sign-out: the shadow belongs to the account, it goes with it.
    1.7.0 (BUG-22): after "Keep a copy" what this device last synced is kept
    aside (architecture §29), so a later Merge with the same account can tell
    this device's own changes from the account's. It is never resumed as it is. */
export function reset({ keepShadow = false } = {}) {
  clearTimeout(timer); timer = null;
  let d = doc;
  if (!d) try { d = JSON.parse(localStorage.getItem(SYNC_KEY)); } catch { d = null; }
  doc = null;
  localStorage.removeItem(SYNC_KEY);
  localStorage.removeItem(KEPT_KEY);
  if (keepShadow && d?.userId) {
    const spaces = Object.fromEntries(Object.entries(d.spaces || {}).map(([id, sp]) => [id, sp.shadow || {}]));
    try { localStorage.setItem(KEPT_KEY, JSON.stringify({ userId: d.userId, shadow: d.shadow || {}, spaces })); } catch { /* no room: a Merge goes by dates */ }
  }
  setStatus({ state: 'synced', pending: 0, lastSyncAt: null, paused: null });
}
onForget(({ keepData = true, reason } = {}) => reset({ keepShadow: keepData && reason !== 'deleted' }));

/** Unsynced changes, for the sign-out dialog (AC-06.6). */
export const pendingCount = () => pendingNow();
