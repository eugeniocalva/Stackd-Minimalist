/* The iPhone's widgets (PRD 1.7.0 §19, decisions 191, 192 and 195). They are
   a small native program beside the app (widgets/ios) and cannot run any of
   this code, so the app hands them what they show: one snapshot, written to
   the App Group both can read, through our own plugin (plugins/widgets) as
   Capacitor.Plugins.Widgets:
     write({ json })            the snapshot; iOS then redraws the widgets
     ticks() → { ticks }        circles tapped in a widget: [{ id, at, due }]
     clear({ ids })             those the app has taken in
     opened() → { path }        what a tap on a widget opened the app with
     'open' { path }            the same, while the app is running
   Everywhere else this file does nothing. The snapshot stays on the phone. */

import { S, taskById, listById, activeLists, sortedTasks, agendaGroups, tickedInWidget, commit, me } from './store.js';
import { completions } from './stats.js';
import { addDays, todayISO } from './dates.js';
import * as lock from './lock.js';

const plugin = () => {
  const cap = globalThis.Capacitor;
  const p = cap?.isNativePlatform?.() ? cap.Plugins?.Widgets : null;
  return typeof p?.write === 'function' ? p : null;
};
export const possible = () => !!plugin();

/* ── task names (decision 192): with the app lock on they are left out,
   unless switched on; on this device only, as the lock itself ─────────── */
export const NAMES_KEY = 'stackd-widget-names';
export const namesShown = () => lock.setting() === 'off' || localStorage.getItem(NAMES_KEY) === '1';
export function showNames(on) {
  if (on) localStorage.setItem(NAMES_KEY, '1'); else localStorage.removeItem(NAMES_KEY);
  syncWidgets({ now: true });
}

/* ── the snapshot ────────────────────────────────────────────────────── */
export const MAX_TASKS = 1000, MAX_TITLE = 140;

/** What the widgets show, for today and for the days after it until the app
    is opened again. Tasks come in the order of All open tasks; `n` is a
    task's place on its own board. Without names, no title leaves the app. */
export function snapshot({ names = namesShown(), today = todayISO() } = {}) {
  if (!S.onboarded) return { v: 1, ready: false, names: true, dayFirst: true, boards: [], tasks: [], done: {} };
  const lists = activeLists(), place = new Map(), open = new Map();
  for (const l of lists) {
    const mine = sortedTasks(l.id).filter((t) => !t.done);
    open.set(l.id, mine.length);
    mine.forEach((t, i) => place.set(t.id, i));
  }
  const done = {}, from = addDays(today, -7);
  for (const c of completions({ tasks: S.tasks, lists: S.lists, me: me() })) if (c.day >= from) done[c.day] = (done[c.day] || 0) + 1;
  return {
    v: 1, ready: true, names, dayFirst: S.dateFormat === 'dmy',
    /* counted: does a tick here count in "Done this week", as in Statistics */
    boards: lists.map((l) => ({ id: l.id, name: l.name, open: open.get(l.id), counted: !l.share || !!me() })),
    tasks: agendaGroups({ today, sort: 'soonest' }).flatMap((g) => g.tasks).slice(0, MAX_TASKS).map((t) => ({
      id: t.id, board: t.listId, n: place.get(t.id) ?? 0,
      title: names ? [...String(t.title)].slice(0, MAX_TITLE).join('') : '',
      ...(t.due ? { due: t.due } : {}), ...(t.due && t.dueTime ? { time: t.dueTime } : {}),
    })),
    done,
  };
}

/* ── writing it: a moment after the last change, at once when leaving ── */
let sent = null, timer = null;
export function syncWidgets({ now = false } = {}) {
  if (!plugin()) return;
  clearTimeout(timer);
  timer = now ? (send(), null) : setTimeout(send, 800);
}
function send() {
  timer = null;
  const json = JSON.stringify(snapshot());
  if (json === sent) return Promise.resolve();
  sent = json;
  return Promise.resolve(plugin()?.write({ json })).catch(() => { sent = null; });   // the next change tries again
}

/* ── ticks: saved by the widget at once, taken in when the app opens ──── */
let taking = null;
export function takeTicks() {
  const p = plugin();
  if (!p) return Promise.resolve(0);
  return taking ||= (async () => {
    let n = 0;
    try {
      const ticks = (await p.ticks())?.ticks || [];
      for (const t of ticks) if (tickedInWidget(t)) n++;
      if (n) commit();
      /* the new snapshot first, then the ticks go: the other way round, a
         finished task would stand open in the widget for a moment */
      if (ticks.length) { clearTimeout(timer); await send(); await p.clear({ ids: ticks.map((t) => t.id) }); }
    } catch { /* the ticks stay where they are, for the next time */ }
    taking = null;
    return n;
  })();
}

/* ── a tap on a widget opens the app at: ──────────────────────────────── */
/** '/task/<id>' | '/board/<id>' | '/add' | '/voice' | '/stats' | '/' → { kind, id } */
export function readPath(path) {
  const m = /^\/(task|board)\/([\w-]{1,80})$/.exec(String(path || ''));
  if (m) return m[1] === 'task' ? (taskById(m[2]) ? { kind: 'task', id: m[2] } : { kind: 'home' })
    : listById(m[2])?.status === 'active' ? { kind: 'board', id: m[2] } : { kind: 'home' };
  return { kind: { '/add': 'add', '/voice': 'voice', '/stats': 'stats' }[path] || 'home' };
}

/** go: { task(id), board(id), add(), voice(), stats(), home() }; ready(): may the app
    move now (not locked, not in the middle of something)? Else it waits for retry(). */
let wanted = null, goTo = null, mayGo = () => true;
export function retry() {
  if (!wanted || !goTo || !mayGo()) return;
  const { kind, id } = readPath(wanted);
  wanted = null;
  goTo[kind](id);
}
export async function initWidgets({ go, ready }) {
  const p = plugin();
  if (!p) return;
  goTo = go; mayGo = ready;
  const want = (path) => { if (path) { wanted = path; retry(); } };
  p.addListener?.('open', (e) => want(e?.path));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') takeTicks();
    else syncWidgets({ now: true });
  });
  await takeTicks();
  syncWidgets({ now: true });
  try { want((await p.opened())?.path); } catch { /* opened from its icon */ }
}
