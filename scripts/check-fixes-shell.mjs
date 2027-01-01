/* Checks for the 1.7.0 deep-test fixes in the shell group
   (docs/deep-test-fixes-1.7.0-plan.md): BUG-32, 41, 42, 51, 52, 53, 54,
   57, 72, 83, 85, 86. The store and the UI modules are browser modules, so
   this provides just enough of the browser to import them in Node, as
   check-store.mjs does. What only a real page shows (focus held in a sheet
   and given back, Escape, focus after a Settings redraw, the leave step of
   a note or a meeting, swipes, hit areas: BUG-55, 56, 68, 74, 81, 82, 84)
   is checked by hand in the browser; the markup and the logic behind the
   rest are here. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
const el = () => ({
  addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, removeAttribute() {},
  style: {}, dataset: {}, appendChild() {}, append() {}, remove() {},
});
/* the two theme-color metas of index.html, as the page starts */
const metas = [{ media: '(prefers-color-scheme: light)', content: '#f4f7f9' }, { media: '(prefers-color-scheme: dark)', content: '#0b0f19' }];
globalThis.document = {
  getElementById: () => null, activeElement: null, addEventListener() {}, removeEventListener() {},
  createElement: el, querySelector: () => null,
  querySelectorAll: (sel) => (sel === 'meta[name="theme-color"]' ? metas : []),
  body: el(), documentElement: { ...el(), dataset: {} },
};
globalThis.window = { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, innerWidth: 400 };

const read = (f) => readFileSync(f, 'utf8');
const store = await import('../src/store.js');
const { S, UI } = store;
const legal = await import('../src/legal.js');
const { messageFor } = await import('../src/speech.js');
const primitives = await import('../src/ui/primitives.js');
const board = await import('../src/ui/board.js');
const shell = await import('../src/ui/shell.js');
const { approvalHTML } = await import('../src/ui/approval.js');
const { applyTheme } = await import('../src/theme.js');

const failed = [];
function check(name, fn) {
  try { fn(); } catch (e) { failed.push(name); console.error(`✗ ${name}\n    ${String(e.message).split('\n').join('\n    ')}`); }
}
/** WCAG contrast of two #rrggbb colours */
function contrast(a, b) {
  const lum = (h) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/* owner's test of builds 30 and 31: Back and Close in the sign-in sheet were
   switched off with the rest while it waited, because data-keep has no value
   and dataset.keep is then '', which reads as "not set". Such an attribute is
   asked for with hasAttribute. This looks for the same mistake everywhere. */
check('no attribute written without a value is tested as true or false', () => {
  const files = ['app.js', ...readdirSync('src').filter((f) => f.endsWith('.js')).map((f) => `src/${f}`), ...readdirSync('src/ui').map((f) => `src/ui/${f}`)];
  const source = files.map((f) => [f, read(f)]);
  const bare = new Set(), valued = new Set();
  for (const [, s] of source) for (const tag of s.match(/<[a-z][^>]*>/g) || []) for (const m of tag.matchAll(/\sdata-([a-z][a-z-]*)(=)?/g)) (m[2] ? valued : bare).add(m[1]);
  const only = [...bare].filter((n) => !valued.has(n)).map((n) => n.replace(/-([a-z])/g, (_, c) => c.toUpperCase()));
  assert.ok(only.length > 50, 'the attributes were found');
  const wrong = [];
  for (const [f, s] of source) s.split('\n').forEach((line, i) => {
    for (const n of only) if (new RegExp(`(!\\w+(\\.\\w+)*\\.dataset\\.${n}\\b)|(if \\(\\w+(\\.\\w+)*\\.dataset\\.${n}\\))|(\\.dataset\\.${n} (\\?|&&|\\|\\|) )`).test(line)) wrong.push(`${f}:${i + 1} dataset.${n}`);
  });
  assert.deepEqual(wrong, []);
});
check('the sign-in sheet leaves Back and Close on while it waits', () => {
  const s = read('src/ui/signin.js');
  assert.match(s, /if \(!b\.hasAttribute\('data-keep'\)\) b\.disabled = true/);
  assert.match(s, /data-back data-keep/); assert.match(s, /data-close data-keep/);
});

const L = S.lists.find((l) => l.status === 'active');
const work = store.lanesOf(L.id).filter((l) => l.id !== store.DONE_LANE).map((l) => l.id);
/** A board of its own for one check: tasks titled as given, in that manual order, in `lane` or the first lane. */
function withTasks(spec, fn) {
  const keep = { tasks: S.tasks, sort: S.sort, view: S.view, currentList: S.currentList, query: UI.query };
  S.tasks = spec.map(([title, lane], i) => store.blankTask(L.id, title, { lane: lane || work[0], order: i }));
  S.sort = 'manual'; S.currentList = L.id; UI.query = '';
  try { fn(); } finally { Object.assign(S, { tasks: keep.tasks, sort: keep.sort, view: keep.view, currentList: keep.currentList }); UI.query = keep.query; }
}
const order = (lane = null) => store.sortedTasks(L.id).filter((t) => !lane || t.lane === lane).map((t) => t.title);

/* ── BUG-32: "out of space" is said in full, and again while saving keeps failing ── */

check('BUG-32 the warning comes again while saving keeps failing, not at every change', () => {
  const realSet = localStorage.setItem, realNow = Date.now;
  let said = 0, now = realNow();
  store.setSaveFailed(() => { said += 1; });
  localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  Date.now = () => now;
  try {
    for (let i = 0; i < 20; i++) { store.save(); now += 1000; }
    assert.equal(said, 1, 'twenty changes in twenty seconds: said once');
    now += 10 * 60000;
    store.save();
    assert.equal(said, 2, 'still failing ten minutes later: said again');
    store.save();
    assert.equal(said, 2);
    localStorage.setItem = realSet;
    store.save();                        // room again
    localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    store.save();
    assert.equal(said, 2, 'a failure soon after a good save is not said again (near the limit some saves work; review)');
    now += 5 * 60000 + 1;
    store.save();
    assert.equal(said, 3, 'five minutes later it is');
  } finally { localStorage.setItem = realSet; Date.now = realNow; store.setSaveFailed(() => {}); store.save(); }
});
check('BUG-32 it is a dialog with the whole sentence, and a toast can take two lines', () => {
  const app = read('app.js');
  assert.match(app, /setSaveFailed\(\(\) => \{[\s\S]{0,400}?noticeDialog\(/, 'the warning is a noticeDialog, not a toast (decision 42)');
  assert.doesNotMatch(app, /setSaveFailed\(\(\) => toast\(/);
  const msg = [...read('styles/components.css').matchAll(/\.toast-msg \{([^}]*)\}/g)].map((m) => m[1]).join(';');
  assert.notEqual([...msg.matchAll(/white-space: ([a-z-]+)/g)].map((m) => m[1]).at(-1), 'nowrap', 'a toast is no longer cut to one line');
  assert.match(msg, /-webkit-line-clamp: 3/, 'a toast wraps to three lines');
});

/* ── BUG-41: a monthly or yearly repeat made before 1.7.0 keeps its day ── */

check('BUG-41 Jan 31 monthly without recurDay: 28 Feb, then 31 Mar', () => withTasks([['Rent']], () => {
  const t = S.tasks[0];
  Object.assign(t, { due: '2027-01-31', recur: 'monthly' });
  delete t.recurDay;                     // a task from before 1.7.0, an old backup, an older device
  store.rollForward(t.id);
  assert.equal(t.due, '2027-02-28');
  store.rollForward(t.id);
  assert.equal(t.due, '2027-03-31', 'back to its own day after the short month');
  assert.equal(t.recurDay, 31, 'and the day is kept');
}));
check('BUG-41 Feb 29 yearly with recurDay null comes back to the 29th in a leap year', () => withTasks([['Birthday']], () => {
  const t = S.tasks[0];
  Object.assign(t, { due: '2028-02-29', recur: 'yearly', recurDay: null });
  for (let i = 0; i < 4; i++) store.rollForward(t.id);
  assert.equal(t.due, '2032-02-29');
}));

/* ── BUG-42: lanes and tasks move without dragging ── */

check('BUG-42 Alt+↑ / Alt+↓ move a task one place in manual order', () => withTasks([['A'], ['B'], ['C']], () => {
  const id = (title) => S.tasks.find((t) => t.title === title).id;
  board.stepTask(id('C'), -1);
  assert.deepEqual(order(), ['A', 'C', 'B']);
  board.stepTask(id('A'), 1);
  assert.deepEqual(order(), ['C', 'A', 'B']);
  board.stepTask(id('A'), 1);
  assert.deepEqual(order(), ['C', 'B', 'A'], 'to the end');
  board.stepTask(id('A'), 1);
  board.stepTask(id('C'), -1);
  assert.deepEqual(order(), ['C', 'B', 'A'], 'nothing past either end');
  S.sort = 'title-asc';
  board.stepTask(id('A'), 1);
  S.sort = 'manual';
  assert.deepEqual(order(), ['C', 'B', 'A'], 'only in manual order');
}));
check('BUG-42 on Kanban a card moves among the cards of its lane', () => withTasks([['A', work[0]], ['X', work[1]], ['B', work[0]], ['C', work[0]]], () => {
  const id = (title) => S.tasks.find((t) => t.title === title).id;
  board.stepTask(id('A'), 1, { sameLane: true });
  assert.deepEqual(order(work[0]), ['B', 'A', 'C']);
  board.stepTask(id('C'), -1, { sameLane: true });
  assert.deepEqual(order(work[0]), ['B', 'C', 'A']);
  assert.deepEqual(order(work[1]), ['X'], 'the other lane is left alone');
}));
check('BUG-42 a lane moves left and right, Done stays last', () => {
  const keep = L.lanes.map((l) => ({ ...l }));
  try {
    const [a, b] = work;
    assert.equal(store.canMoveLane(L.id, a, -1), false);
    store.moveLane(L.id, a, 1);
    assert.deepEqual(store.lanesOf(L.id).map((l) => l.id).slice(0, 2), [b, a]);
    assert.equal(store.canMoveLane(L.id, store.lanesOf(L.id).at(-2).id, 1), false, 'never past Done');
    const src = read('src/ui/board.js');
    assert.match(src, /label: `Move lane \$\{[^}]+\} left`/, 'the lane\'s hold bar has Move lane left');
    assert.match(src, /label: `Move lane \$\{[^}]+\} right`/, 'and Move lane right');
  } finally { L.lanes = keep; }
});

/* ── Part I, I2: a board row and a Kanban card open for a screen reader ──
   Found on GitHub's Mac: pressing "Work" through accessibility did nothing. */
{
  const { bindHold } = await import('../src/ui/gestures.js');
  const on = {};
  let taps = 0;
  bindHold({ addEventListener: (type, fn) => { on[type] = fn; }, classList: el().classList }, { ignore: '.check', onTap: () => { taps++; } });
  const press = (detail, inside = '') => on.click?.({ detail, target: { closest: (sel) => (inside && sel.includes(inside) ? {} : null) } });
  check('I2 a press without a pointer (VoiceOver, Narrator, Voice Control) opens a board and a card', () => {
    press(0); assert.equal(taps, 1);
  });
  check('I2 the click after a finger or a mouse does not open it a second time', () => {
    taps = 0; press(1); press(2); assert.equal(taps, 0);
  });
  check('I2 nor does a press on the circle or on the buttons a hold shows', () => {
    taps = 0; press(0, '.check'); press(0, '.hold-bar'); assert.equal(taps, 0);
  });
}
check('I2 no part of the app swaps its own scroll bar for the system\'s', () => {
  for (const f of readdirSync('styles')) assert.doesNotMatch(read(`styles/${f}`).replace(/\/\*[\s\S]*?\*\//g, ''), /scrollbar-width:\s*(thin|auto)/, f);
});
check('I2 the desktop window never opens larger than the screen', () => {
  assert.equal(JSON.parse(read('desktop/tauri.conf.json')).app.windows[0].preventOverflow, true);
});

/* ── BUG-51: Notes, Meetings, Archive & Bin and Settings are buttons ── */

check('BUG-51 the menu and the sidebar entries are buttons a keyboard reaches', () => {
  const keep = UI.screen;
  try {
    for (const html of [shell.listsMenuHTML(), shell.desktopHTML()]) {
      for (const attr of ['data-open-notes', 'data-open-meetings', 'data-open-folder="archived"', 'data-open-folder="deleted"', 'data-open-settings']) {
        const tag = html.match(new RegExp(`<div [^>]*${attr}[^>]*>`))?.[0];
        assert.ok(tag, `${attr} is drawn`);
        assert.match(tag, /role="button"/, `${attr} is announced as a button`);
        assert.match(tag, /tabindex="0"/, `${attr} is in the tab order`);
      }
    }
  } finally { UI.screen = keep; }
});

/* ── The bottom bar: Tasks is All open tasks, Boards is lit on a board (PRD 1.7.0 decision 150) ── */

check('the bottom bar lights the page you are on and leads to All open tasks', () => {
  const keep = UI.screen;
  try {
    for (const [screen, lit] of [['all', 'all'], ['list', 'lists'], ['lists', 'lists'], ['notes', 'notes'], ['folders', 'folders'], ['settings', null], ['meetings', null]]) {
      UI.screen = screen;
      const html = shell.mobileNavHTML();
      const on = [...html.matchAll(/<button class="nav-item active" data-nav="(\w+)"[^>]*aria-current="page"/g)].map((m) => m[1]);
      assert.deepEqual(on, lit ? [lit] : [], screen);
      assert.deepEqual([...html.matchAll(/data-nav="(\w+)"/g)].map((m) => m[1]), ['lists', 'all', 'notes', 'folders']);
    }
  } finally { UI.screen = keep; }
});

/* ── BUG-52: "I have an account" opens sign-in, or is not there ── */

check('BUG-52 "I have an account" is its own button where accounts work, and absent where they do not', () => {
  const here = shell.onboardingHTML();
  assert.match(here, /<button [^>]*data-signin[^>]*>I have an account<\/button>/);
  assert.doesNotMatch(here, /data-go>I have an account/, 'it no longer does what Get started does');
  globalThis.location = { protocol: 'file:', hostname: '' };
  try { assert.doesNotMatch(shell.onboardingHTML(), /I have an account/, 'from a file: no accounts, no button'); }
  finally { delete globalThis.location; }
});

/* ── BUG-53: permission help names the iPhone app as the phone does ── */

check('BUG-53 in the iPhone app the help says Minimalist; the web keeps Stack\'d', () => {
  assert.match(messageFor('not-allowed'), /for Stack'd\./, 'web');
  globalThis.Capacitor = { isNativePlatform: () => true };
  try {
    assert.equal(legal.appName(), 'Minimalist');
    assert.match(messageFor('not-allowed'), /for Minimalist\./);
    assert.match(messageFor('MICROPHONE_PERMISSION_DENIED'), /Minimalist/);
    assert.match(approvalHTML(), /approve Minimalist for your account in Screen Time/);
    assert.doesNotMatch(approvalHTML(), /Stack'd/);
  } finally { delete globalThis.Capacitor; }
  assert.equal(legal.appName(), "Stack'd");
});

/* ── BUG-54: a destructive confirmation opens on Cancel ── */

check('BUG-54 confirmDialog focuses Cancel when the button is destructive', () => {
  assert.equal(typeof primitives.confirmFocusTarget, 'function', 'the choice is made in one place');
  assert.equal(primitives.confirmFocusTarget(true), '[data-cancel]');
  assert.equal(primitives.confirmFocusTarget(false), '[data-ok]');
});

/* ── BUG-57: the Privacy Policy covers voice and the age check; links are readable ── */

check('BUG-57 the Privacy Policy covers voice adding and the store age check', () => {
  const html = read('privacy.html');
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(text, /by voice/i, 'voice adding');
  assert.match(text, /recognised on the device/i, 'speech stays on the device');
  assert.match(text, /age range/i, 'the store age check');
  assert.doesNotMatch(text, /only while you are recording, after/, 'the microphone is not only for recording any more');
  assert.notEqual(legal.PRIVACY_VERSION, '2026-11-16', 'a new version for the new text');
  assert.equal((html.match(/effective (\d{4}-\d{2}-\d{2})/) || [])[1], legal.PRIVACY_VERSION);
});
check('BUG-57 the legal pages\' links have 4.5:1 in both themes', () => {
  for (const page of ['privacy.html', 'terms.html', 'account-deletion.html', 'support.html']) {
    const html = read(page);
    const light = Object.fromEntries([...html.match(/:root \{([^}]*)\}/)[1].matchAll(/--([a-z]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
    const darkBlock = html.match(/prefers-color-scheme: dark\) \{ :root \{([^}]*)\}/)[1];
    const dark = { ...light, ...Object.fromEntries([...darkBlock.matchAll(/--([a-z]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]])) };
    const link = (html.match(/\ba \{ color: var\(--([a-z]+)\)/) || [])[1];
    for (const [theme, v] of [['light', light], ['dark', dark]]) {
      const c = contrast(v[link], v.bg);
      assert.ok(c >= 4.5, `${page}, ${theme}: links ${v[link]} on ${v.bg} are ${c.toFixed(2)}:1`);
    }
  }
});

/* ── BUG-72: a card dropped in another lane goes to its end; a row can go after the last one ── */

check('BUG-72 a card moved to another lane lands at the end of it', () => withTasks([['Old', work[0]], ['B1', work[1]], ['B2', work[1]]], () => {
  store.moveToLane(S.tasks.find((t) => t.title === 'Old').id, work[1]);
  assert.deepEqual(order(work[1]), ['B1', 'B2', 'Old']);
}));
check('BUG-72 a row dropped on the lower half of another goes after it, the last row included', () => withTasks([['A'], ['B'], ['C']], () => {
  const id = (title) => S.tasks.find((t) => t.title === title).id;
  board.dropTask(id('A'), id('C'), true);
  assert.deepEqual(order(), ['B', 'C', 'A'], 'after the last row');
  board.dropTask(id('A'), id('B'), false);
  assert.deepEqual(order(), ['A', 'B', 'C'], 'the upper half: before');
  board.dropTask(id('C'), id('A'), true);
  assert.deepEqual(order(), ['A', 'C', 'B']);
}));

/* ── BUG-83: the browser bar follows the saved theme from the start ── */

check('BUG-83 the theme-color metas follow the saved theme when pretheme.js set data-theme first', () => {
  const keep = S.theme;
  try {
    S.theme = 'dark';                                     // the system is light here
    document.documentElement.dataset.theme = 'dark';      // what src/pretheme.js did before app.js ran
    applyTheme();
    assert.deepEqual(metas.map((m) => m.content), ['#0b0f19', '#0b0f19']);
    S.theme = 'light';
    applyTheme();
    assert.deepEqual(metas.map((m) => m.content), ['#f4f7f9', '#f4f7f9']);
  } finally { S.theme = keep; }
});

/* ── BUG-85: an empty table cell is readable and heard as "none" ── */

check('BUG-85 an empty cell in the wide table has 4.5:1 and a name', () => withTasks([['Plain']], () => {
  const html = board.desktopTableHTML();
  assert.doesNotMatch(html, /<span class="cell-muted">—<\/span>/, 'no bare dash read as "em dash"');
  assert.match(html, /<span aria-hidden="true">—<\/span><span class="sr-only">No due date<\/span>/);
  assert.match(html, /<span class="sr-only">No priority<\/span>/);
  assert.match(html, /<span class="sr-only">No subtasks<\/span>/);
  const v = read('styles/variables.css');
  const token = read('styles/screens.css').match(/\.cell-muted \{[^}]*color: var\(--([a-z-]+)\)/)[1];
  const block = (sel) => v.slice(v.indexOf(sel), v.indexOf('}', v.indexOf(sel)));
  for (const sel of [':root {', ':root[data-theme="dark"] {']) {
    const b = block(sel);
    const get = (name) => b.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))[1];
    const c = contrast(get(token), get('bg-surface'));
    assert.ok(c >= 4.5, `${sel} --${token} on --bg-surface: ${c.toFixed(2)}:1`);
  }
}));

/* ── BUG-86: the legal pages open offline ── */

check('BUG-86 the service worker precaches the public pages', () => {
  const shellList = [...read('sw.js').match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const page of ['privacy.html', 'terms.html', 'account-deletion.html', 'support.html']) assert.ok(shellList.includes(page), `${page} is in SHELL`);
});

if (failed.length) {
  console.error(`check-fixes-shell: ${failed.length} failed`);
  process.exit(1);
}
console.log('check-fixes-shell: all assertions passed');
