/* Checks for the iPhone widgets (PRD 1.7.0 §19, decisions 191, 192, 195):
   what the app hands them, the ticks it takes in, where a tap leads, and
   that the Swift side reads the same names. The Swift itself is compiled and
   drawn on GitHub's Mac ("widget pictures" in ios-testflight.yml). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sample } from './ios/widget-sample.mjs';

const made = await sample();
const store = await import('../src/store.js');
const widgets = await import('../src/widgets.js');
const { S } = store;
const { markShapes, MARK_INK, MARK_SHIFT, MARK_LIFT, BRAND_RED } = await import('../src/brandmark.js');
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const swift = read('widgets/ios/Model.swift'), views = read('widgets/ios/Views.swift'), all = swift + views + read('widgets/ios/Widgets.swift') + read('widgets/ios/TickIntent.swift');
const plugin = read('plugins/widgets/ios/Sources/WidgetsPlugin/WidgetsPlugin.swift');

/* ── what is handed over ────────────────────────────────────────────── */
const { full, hidden } = made;
assert.deepEqual(full.tasks.slice(0, 4).map((t) => t.title), ['Send the invoice', 'Email vendor about contract', 'Call the dentist', 'Buy milk'], 'overdue, then today by time, then without one');
assert.deepEqual(full.boards.map((b) => [b.name, b.open]), [['Work', 6], ['Shopping', 5], ['Family', 1], ['Home', 1]]);
assert.equal(Object.values(full.done).reduce((a, b) => a + b, 0), 17, 'finished this week');
assert.ok(hidden.tasks.length === full.tasks.length && hidden.tasks.every((t) => t.title === ''), 'no title leaves the app while the names are hidden');
assert.ok(!JSON.stringify(hidden).includes('dentist'));
/* every field the Swift side needs is there, and nothing it does not know */
const itemFields = [...(/struct Item[^{]*\{([\s\S]*?)\}/.exec(swift)[1]).matchAll(/let (\w+): (\w+\??)/g)].map((m) => [m[1], m[2]]);
for (const t of full.tasks) {
  for (const [f, type] of itemFields) assert.ok(type.endsWith('?') || f in t, `a task has ${f}`);
  for (const f of Object.keys(t)) assert.ok(itemFields.some(([x]) => x === f), `the widgets know a task's ${f}`);
}
const boardFields = [...(/struct Board[^{]*\{(.*?)\}/.exec(swift)[1]).matchAll(/let (\w+)/g)].map((m) => m[1]);
assert.deepEqual(Object.keys(full.boards[0]).sort(), boardFields.sort());
const top = [...swift.slice(swift.indexOf('    let v: Int'), swift.indexOf('static let none')).matchAll(/^    let (\w+)/gm)].map((m) => m[1]);
assert.deepEqual(Object.keys(full).sort(), top.sort());
S.onboarded = false;
assert.deepEqual(Object.keys(widgets.snapshot()).sort(), top.sort(), 'also before the app was set up');
assert.equal(widgets.snapshot().tasks.length, 0);
S.onboarded = true;

/* ── ticks taken in ─────────────────────────────────────────────────── */
const add = (over = {}) => store.addTask({ listId: S.lists[0].id, title: 'T', due: null, priority: 'none', tags: [], ...over });
let t = add(); const at = Date.now() - 3600_000;
assert.equal(store.tickedInWidget({ id: t.id, at }), true);
assert.deepEqual([t.done, t.lane, t.doneAt], [true, 'done', at], 'finished when it was tapped, not when the app opened');
assert.equal(store.tickedInWidget({ id: t.id, at }), false, 'only once');
assert.equal(store.tickedInWidget({ id: 'gone', at }), false);
t = add(); assert.ok(store.tickedInWidget({ id: t.id, at: Date.now() + 9e9 }) && t.doneAt <= Date.now(), 'a clock that was ahead');
t = add({ due: '2026-12-31', recur: 'daily' });
assert.equal(store.tickedInWidget({ id: t.id, at, due: '2026-12-30' }), false, 'a round already finished elsewhere');
assert.equal(store.tickedInWidget({ id: t.id, at, due: '2026-12-31' }), true);
assert.deepEqual([t.done, t.completions.at(-1).at, t.due > '2026-12-31'], [false, at, true], 'a repeating task goes on to its next day');
/* ticked on its day, the app opened days later: the next round is the day after the tick, not the day after today */
{
  const day = (n) => { const d = new Date(Date.now() + n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  t = add({ due: day(-3), recur: 'daily' }); assert.ok(store.tickedInWidget({ id: t.id, at: Date.now() - 3 * 86400000, due: day(-3) })); assert.equal(t.due, day(-2));
  t = add({ due: day(-3), recur: 'daily' }); store.toggleDone(t.id); assert.equal(t.due, day(1), 'ticked in the app today: as before');
}
t = add(); t.status = 'deleted'; assert.equal(store.tickedInWidget({ id: t.id, at }), false, 'a deleted task stays deleted');

/* ── the bridge: the new snapshot is written before the ticks go ─────── */
t = add({ title: 'Ticked in the widget' });
const calls = []; let queue = [{ id: t.id, at }];
globalThis.Capacitor = { isNativePlatform: () => true, Plugins: { Widgets: {
  write: async ({ json }) => { calls.push(['write', JSON.parse(json)]); }, ticks: async () => ({ ticks: queue }),
  clear: async ({ ids }) => { calls.push(['clear', ids]); queue = []; }, opened: async () => ({ path: '/task/' + t.id }), addListener() {},
} } };
const went = [];
await widgets.initWidgets({ ready: () => true, go: Object.fromEntries(['task', 'board', 'add', 'voice', 'stats', 'home'].map((k) => [k, (id) => went.push([k, id])])) });
assert.deepEqual(calls.map((c) => c[0]).slice(0, 2), ['write', 'clear']);
assert.ok(t.done && !calls[0][1].tasks.some((x) => x.id === t.id));
assert.deepEqual(went, [['task', t.id]], 'and the tap opens its task');
delete globalThis.Capacitor;

/* ── the names, with the app lock (decision 192) ─────────────────────── */
assert.equal(widgets.namesShown(), true, 'shown without a lock');
globalThis.Capacitor = { isNativePlatform: () => true, Plugins: { DeviceAuth: { ask: async () => ({ result: 'ok' }), status: async () => ({ ready: true, kind: 'face' }) } } };
localStorage.setItem('stackd-lock', JSON.stringify({ after: '5m', lastActiveAt: Date.now() }));
assert.equal(widgets.namesShown(), false, 'hidden once the lock is on');
widgets.showNames(true); assert.equal(widgets.namesShown(), true, 'until switched on');
widgets.showNames(false); localStorage.removeItem('stackd-lock'); delete globalThis.Capacitor;

/* ── where a tap leads ──────────────────────────────────────────────── */
const open = S.tasks.find((x) => !x.done && x.status === 'active');
assert.deepEqual(widgets.readPath(`/task/${open.id}`), { kind: 'task', id: open.id });
assert.deepEqual(widgets.readPath(`/board/${S.lists[0].id}`), { kind: 'board', id: S.lists[0].id });
for (const [p, kind] of [['/add', 'add'], ['/voice', 'voice'], ['/stats', 'stats'], ['/', 'home'], ['/task/none', 'home'], ['/board/none', 'home'], ['/task/<b>', 'home'], ['/constructor', 'home'], [undefined, 'home']]) assert.equal(widgets.readPath(p).kind, kind, p);
for (const m of all.matchAll(/Shared\.url\((?:[^"()]*)"(\/\w*)/g)) assert.ok(['/', '/task', '/board', '/add', '/voice', '/stats'].some((p) => m[1].startsWith(p)), m[1]);

/* ── the two Swift sides, and the build ─────────────────────────────── */
const val = (src, name) => new RegExp(`static let ${name} = "([^"]+)"`).exec(src)?.[1];
for (const name of ['group', 'file', 'tickPrefix', 'scheme']) { assert.ok(val(swift, name)); assert.equal(val(plugin, name), val(swift, name), name); }
for (const f of ['widgets/ios/Widgets.entitlements', 'scripts/ios/add-widgets.rb']) assert.ok(read(f).includes(f.endsWith('rb') ? 'group.#{APP_ID}' : `<string>${val(swift, 'group')}</string>`), f);
assert.ok(read('scripts/ios/add-widgets.rb').includes(`APP_ID = '${JSON.parse(read('capacitor.config.json')).appId}'`));
for (const m of ['write', 'ticks', 'clear', 'opened']) assert.ok(plugin.includes(`CAPPluginMethod(name: "${m}"`) && plugin.includes(`@objc func ${m}(`), m);
assert.ok(!/\b(print|NSLog|os_log|Logger)\s*\(|URLSession|URLRequest/.test(all + plugin), 'nothing is logged or sent');
assert.equal(JSON.parse(read('package.json')).dependencies['stackd-widgets'], 'file:plugins/widgets');

/* ── one drawing of the mark (src/brandmark.js) ──────────────────────── */
const svg = markShapes('#000', '#fff');
const swiftPoints = (src) => [...src.matchAll(/x: ([\d.]+), y: ([\d.]+)/g)].map((m) => `${m[1]},${m[2]}`).join(' ');
const want = [...svg.matchAll(/points="([^"]+)"/g)].map((m) => m[1]);
const layers = /static let layers[^=]*= \[([\s\S]*?)\n    \]/.exec(views)[1].split('\n').filter((l) => l.trim()).map(swiftPoints);
assert.deepEqual(layers, want.slice(0, 3));
assert.deepEqual([swiftPoints(/static let band.*/.exec(views)[0]), swiftPoints(/static let check.*/.exec(views)[0])], want.slice(3));
assert.ok(views.includes(`x: ${MARK_INK[0]}, y: ${MARK_INK[1]}, width: ${MARK_INK[2]}, height: ${MARK_INK[3]}`) && views.includes(`CGPoint(x: ${MARK_SHIFT}, y: ${MARK_LIFT})`));
assert.equal(views.split(`hex(0x${BRAND_RED.slice(1)})`).length - 1, 2);
/* the colours are the app's own */
const css = read('styles/variables.css'), dark = css.slice(css.indexOf('--bg-surface: #161e2e') - 400);
for (const [src, names] of [[css, { surface: 'bg-surface', text: 'text-primary', soft: 'text-secondary', primary: 'color-primary', onPrimary: 'text-on-primary', late: 'color-danger-text' }], [dark, { surface: 'bg-surface', text: 'text-primary', soft: 'text-secondary', primary: 'color-primary', onPrimary: 'text-on-primary', late: 'color-danger-text' }]]) {
  const line = [...views.matchAll(/[?:] Palette\((.*)\)$/gm)][src === dark ? 0 : 1][1];
  for (const [k, v] of Object.entries(names)) assert.equal(new RegExp(`\\b${k}: hex\\(0x(\\w+)\\)`).exec(line)[1], new RegExp(`--${v}: #(\\w+)`).exec(src)[1], `${k} is --${v}`);
}
console.log(`check-widgets: ok (${full.tasks.length} tasks handed over; ticks, taps, names, both Swift sides)`);
