/* Checks for the data fixes of the 1.7.0 deep test (docs/deep-test-fixes-1.7.0-plan.md,
   group "data": BUG-33, 34, 58 to 66): import, export, backup and Remembered
   imports. Pure Node, with the same minimal browser as check-store.mjs and
   check-backup.mjs, plus a small stand-in page so the import guide itself
   (src/ui/importguide.js) runs: its steps are drawn as HTML, and its buttons,
   menus, dialogs and the toast's Undo are pressed as a person would.
   Every file here is made up: the repository is public. */
import assert from 'node:assert/strict';

/* ── a minimal browser ───────────────────────────────────────────────── */

const mem = new Map();
let failWrites = false;
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { if (failWrites) throw new Error('QuotaExceededError'); mem.set(k, String(v)); },
  removeItem: (k) => mem.delete(k),
};

/* Elements are read from the HTML the app draws: every tag becomes one,
   with its attributes and its text, and a selector of tags, [attributes]
   and .classes finds them. Enough for the guide, its menus and dialogs. */
const unesc = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]));
const created = [];
function element(tag, attrs = {}, text = '') {
  const el = {
    tagName: tag.toUpperCase(), attrs, text, handlers: {}, children: [], style: {}, scrollTop: 0, removed: false, files: null,
    dataset: Object.fromEntries(Object.entries(attrs).filter(([k]) => k.startsWith('data-')).map(([k, v]) => [k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v])),
    value: attrs.value ?? '', disabled: 'disabled' in attrs, className: attrs.class ?? '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener(type, fn) { (el.handlers[type] ||= []).push(fn); },
    removeEventListener() {},
    setAttribute(k, v) { el.attrs[k] = String(v); }, getAttribute: (k) => el.attrs[k] ?? null, removeAttribute(k) { delete el.attrs[k]; },
    hasAttribute: (k) => k in el.attrs,
    focus() { document.activeElement = el; }, blur() {}, select() {}, remove() { el.removed = true; },
    append() {}, appendChild: (x) => x, prepend() {}, contains: () => false, closest: () => null,
    getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    fire(type, extra = {}) { for (const fn of [...(el.handlers[type] || [])]) fn({ type, target: el, currentTarget: el, preventDefault() {}, stopPropagation() {}, ...extra }); },
    click() { el.fire('click'); },
    get innerHTML() { return el._html || ''; },
    set innerHTML(html) { el._html = html; el.children = parseTags(html); },
    querySelectorAll: (sel) => el.children.filter((c) => matches(c, sel)),
    querySelector: (sel) => el.children.find((c) => matches(c, sel)) || null,
  };
  return el;
}
function parseTags(html) {
  const out = [];
  const re = /<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*\/?>/g;
  for (let m; (m = re.exec(html));) {
    const attrs = {};
    for (const a of m[2].matchAll(/([^\s=>/]+)(?:="([^"]*)")?/g)) attrs[a[1]] = a[2] === undefined ? '' : unesc(a[2]);
    const end = html.indexOf(`</${m[1]}>`, re.lastIndex);
    out.push(element(m[1], attrs, end === -1 ? '' : unesc(html.slice(re.lastIndex, end).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()));
  }
  return out;
}
function matches(el, selector) {
  return selector.split(',').some((one) => {
    const m = /^([a-zA-Z]*)((?:\[[\w-]+(?:="[^"]*")?\]|\.[\w-]+)*)$/.exec(one.trim());
    if (!m) return false;
    if (m[1] && el.tagName !== m[1].toUpperCase()) return false;
    for (const p of m[2].matchAll(/\[([\w-]+)(?:="([^"]*)")?\]|\.([\w-]+)/g)) {
      if (p[3] !== undefined) { if (!` ${el.attrs.class ?? el.className} `.includes(` ${p[3]} `)) return false; }
      else if (!(p[1] in el.attrs) || (p[2] !== undefined && el.attrs[p[1]] !== p[2])) return false;
    }
    return true;
  });
}
const page = element('div', { id: 'app' });
globalThis.document = {
  getElementById: (id) => (id === 'app' ? page : null),
  createElement: (tag) => { const el = element(tag); created.push(el); return el; },
  body: { appendChild: (x) => x, append() {}, contains: () => true },
  documentElement: element('html'),
  activeElement: null,
  addEventListener() {}, removeEventListener() {},
  querySelectorAll: () => [], querySelector: () => null,
};
globalThis.window = { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, removeEventListener() {}, innerWidth: 375, innerHeight: 812, scrollTo() {} };

const store = await import('../src/store.js');
const backup = await import('../src/backup.js');
const imp = await import('../src/importer.js');
const ex = await import('../src/exporter.js');
const { parseCSV } = await import('../src/formats/csv.js');
const guide = await import('../src/ui/importguide.js');
const { S } = store;
store.setAfterCommit(() => {}); store.setMediaRemover(() => {});
/* what the app does on every change: draw the step on show and bind it */
store.setRenderer(() => { const html = guide.guideHTML(); page.innerHTML = html || ''; if (html) guide.bindGuide(); });

const tick = () => new Promise((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 5; i++) await tick(); };
const q = (sel) => page.querySelector(sel);
const title = () => q('.sub-title')?.text ?? null;
const live = (x) => !x.removed;
const dialogs = () => created.filter((x) => live(x) && /role="alertdialog"/.test(x.innerHTML)).map((x) => Object.assign(x, { text: x.innerHTML.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() }));
async function openFile(name, text) {
  guide.startImport();
  const input = created.findLast((x) => x.tagName === 'INPUT');
  const bytes = new TextEncoder().encode(text);
  input.files = [{ name, size: bytes.length, arrayBuffer: async () => bytes.buffer }];
  input.fire('change');
  for (let i = 0; i < 50 && !guide.guideOpen() && !dialogs().length; i++) await tick();
  assert.ok(guide.guideOpen(), `${name} opens the guide (${dialogs().map((d) => d.text).join(' ')})`);
}
async function press(sel) { const el = q(sel); assert.ok(el, `${sel} is on the page "${title()}"`); el.click(); await settle(); }
const next = () => press('[data-guide-next]');
/** Opens the menu of a button and picks the item of that label. */
async function choose(sel, label) {
  await press(sel);
  const menu = created.findLast((x) => live(x) && x.querySelectorAll('.menu-item').length);
  const item = menu?.querySelectorAll('.menu-item').find((b) => b.text === label);
  assert.ok(item, `"${label}" is in the menu of ${sel}`);
  item.click(); await settle();
}
/** Continue until the page of that title is on show; the titles passed on the way. */
async function goTo(want) {
  const seen = [];
  for (let i = 0; i < 9 && title() !== want; i++) {
    assert.notEqual(title(), 'Review', `${want} came before Review (passed ${seen.join(', ')})`);   // Continue on Review would import
    seen.push(title()); await next();
    assert.equal(dialogs().length, 0, `no dialog on the way to ${want}: ${dialogs().map((d) => d.text).join(' ')}`);
  }
  assert.equal(title(), want, `reached ${want} after ${seen.join(', ')}`);
  return seen;
}
async function pressUndo() {
  const t = created.findLast((x) => live(x) && x.querySelector('.toast-action'));
  assert.ok(t, 'a toast with Undo');
  t.querySelector('.toast-action').click(); await settle();
}
const closeDialogs = async () => { for (const d of dialogs()) d.querySelector('[data-ok]')?.click(); await settle(); };
const layoutOf = (columns) => S.importLayouts.find((l) => l.signature === imp.signature(columns));
const board = (name) => S.lists.find((l) => l.name === name && (l.status ?? 'active') === 'active');

/* ── BUG-58: a CSV of millions of short rows is refused without building them all ── */
{
  const text = `a,b\n${'x,y\n'.repeat(3_000_000)}`;   // 12 MB
  const rss = process.memoryUsage().rss;
  const t0 = performance.now();
  assert.throws(() => imp.readFile('big.csv', text), (e) => e instanceof imp.GuideError && e.code === 'too_many' && /3,000,000 rows/.test(e.message), 'refused, with the number of rows');
  const grew = (process.memoryUsage().rss - rss) / 2 ** 20;
  assert.ok(grew < 300, `BUG-58: refusing it took ${Math.round(grew)} MB more memory (it was about 1,000 MB)`);
  assert.ok(performance.now() - t0 < 4000, 'and a few seconds at most');
  const rows = parseCSV('n\n1\n2\n\n3\n4\n5\n', { keep: 3 });
  assert.deepEqual([rows.length, rows.dropped], [3, 3], 'rows past the limit are counted, not kept; empty rows are not counted');
  assert.equal(parseCSV('n\n1\n2\n').dropped, undefined, 'no limit, nothing counted');
  /* the limit itself is unchanged */
  assert.equal(imp.readFile('ok.csv', `n\n${'x\n'.repeat(5000)}`).table.rows.length, 5000);
  assert.throws(() => imp.readFile('one.csv', `n\n${'x\n'.repeat(5001)}`), /5,001 rows/);
}

/* ── BUG-34: XML records written as attributes, one of them called name ── */
{
  const attrs = imp.readFile('t.xml', '<tasks>\n  <task name="Buy milk" due="2026-12-01" list="Home"/>\n  <task name="Call the bank" due="2026-12-02" list="Home"/>\n</tasks>');
  assert.equal(attrs.kind, 'table', 'BUG-34: a list of tasks written as attributes is a list');
  assert.deepEqual([attrs.table.columns, attrs.table.rows], [['name', 'due', 'list'], [['Buy milk', '2026-12-01', 'Home'], ['Call the bank', '2026-12-02', 'Home']]]);
  const m = imp.guessMapping(attrs.table);
  assert.deepEqual([m.title, m.due, m.list], ['name', 'due', 'list']);
  const text = imp.readFile('t.xml', '<tasks><task name="Buy milk">The organic one</task><task name="Call the bank">Before Friday</task></tasks>');
  assert.equal(text.kind, 'table', 'BUG-34: <task name="…">text</task> is a list too');
  assert.deepEqual([text.table.columns, text.table.rows], [['name', 'text'], [['Buy milk', 'The organic one'], ['Call the bank', 'Before Friday']]]);
  /* name and value pairs inside a record are still read as fields */
  const pairs = imp.readFile('p.xml', '<resultset><row><field name="title">A</field><field name="due" xsi:nil="true"/></row><row><field name="title">B</field><field name="due">2026-12-01</field></row></resultset>');
  assert.deepEqual([pairs.table.columns, pairs.table.rows], [['title', 'due'], [['A', ''], ['B', '2026-12-01']]]);
  const one = imp.readFile('p.xml', '<resultset><row><field name="title">Only</field><field name="due">2026-12-01</field></row></resultset>');
  assert.deepEqual([one.table.columns, one.table.rows], [['title', 'due'], [['Only', '2026-12-01']]], 'a file of one record of pairs');
}

/* ── BUG-60: a lone label with a comma or a semicolon comes back as one ── */
{
  const state = (tags) => ({
    lists: [{ id: 'b1', name: 'Home', lanes: [{ id: 'backlog', name: 'Backlog' }, { id: 'done', name: 'Done' }] }], priorities: [],
    tasks: tags.map((t, i) => ({ id: `t${i}`, listId: 'b1', lane: 'backlog', title: `T${i}`, done: false, order: i, priority: 'none', tags: t, subtasks: [], description: '', status: 'active', createdAt: 1 })),
  });
  const cases = [['a, b'], ['x;y'], ['"quoted"'], ['say "hi", ok'], ['a, b', 'c'], ['one', 'two'], [], ['plain']];
  for (const format of ['csv', 'json', 'xml', 'xlsx']) {
    for (const set of [cases, [['a, b']], [['x;y'], []]]) {
      const made = ex.makeExport(state(set), { boardIds: ['b1'], fields: ex.DEFAULT_FIELDS, format });
      const read = await imp.readUpload(made.name, made.bytes.buffer.slice(made.bytes.byteOffset, made.bytes.byteOffset + made.bytes.byteLength));
      const mapping = imp.guessMapping(read.table);
      const p = imp.plan(read.table, { mapping, archived: 'leave', repeats: 'skip' }, { lanes: [], existing: [], priorities: [] });
      assert.deepEqual(p.items.map((i) => i.tags), set, `BUG-60: ${format} reads its own labels back: ${JSON.stringify(set)}`);
      const facts = imp.analyse(read.table, mapping);
      assert.deepEqual(facts.labels.map((l) => l.name).sort(), [...new Set(set.flat())].sort(), `${format}: the Labels step lists them as they are`);
    }
  }
  /* other tools' cells are read as before */
  assert.deepEqual(imp.parseLabels('home, work; urgent'), ['home', 'work', 'urgent']);
  assert.deepEqual(imp.parseLabels('"a, b"'), ['a, b'], 'a label in double quotes is one label');
  assert.deepEqual(imp.parseLabels('5" screen, x'), ['5" screen', 'x'], 'a quote inside a label is a quote');
  assert.deepEqual(imp.parseLabels('"a", "b"'), ['"a"', '"b"'], 'two labels in quotes are two');
  const json = imp.readFile('x.json', JSON.stringify([{ name: 'A', labels: 'home, work' }, { name: 'B', labels: ['x, y'] }]));
  assert.deepEqual(imp.plan(json.table, { mapping: imp.guessMapping(json.table), archived: 'leave', repeats: 'skip' }, { lanes: [], existing: [], priorities: [] }).items.map((i) => i.tags),
    [['home', 'work'], ['x', 'y']], 'a column that is not always a list is split as text');
  const t0 = performance.now();
  imp.parseLabels(`"${'x'.repeat(29000)}`); imp.parseLabels(`"${'""'.repeat(14000)}`); imp.parseLabels(` ${' '.repeat(29000)}"`);
  assert.ok(performance.now() - t0 < 500, 'hostile quoted labels are read in a moment');
}

/* ── BUG-33: imported before, by the link, when the file's columns change ── */
{
  const tab = (doc) => imp.readFile('board.json', JSON.stringify(doc)).table;
  const first = tab([{ Name: 'Call the plumber', 'List Name': 'Backlog', 'Short Link': 'ab12CD34xy9z' }, { Name: 'Renew insurance', 'List Name': 'Backlog', 'Short Link': 'cd34EF56xy9z' }]);
  const later = tab([{ Name: 'Call the plumber', 'List Name': 'Backlog', Due: '2026-12-01', 'Short Link': 'ab12CD34xy9z' }, { Name: 'Renew insurance', 'List Name': 'Backlog', 'Short Link': 'cd34EF56xy9z' }, { Name: 'New card', 'List Name': 'Backlog', 'Short Link': 'gh78IJ90xy9z' }]);
  /* as the guide asks: the layout's signature for a short link or number, the column's name for a long one */
  const go = (table, existing) => {
    const mapping = imp.guessMapping(table);
    return imp.plan(table, { mapping, archived: 'leave', repeats: 'skip' }, { lanes: [], keyPrefix: imp.signature(table.columns), linkPrefix: mapping.key ? imp.linkPrefix(mapping.key) : null, existing, priorities: [] });
  };
  assert.notEqual(imp.signature(first.columns), imp.signature(later.columns), 'an empty field left out: other columns');
  assert.deepEqual(go(first, []).items.map((it) => it.key), ['k-shortlink:ab12CD34xy9z', 'k-shortlink:cd34EF56xy9z'], 'a long link is kept with its column');
  const stored = go(first, []).items.map((it) => ({ title: '', lane: 'x', importKey: it.key }));
  const again = go(later, stored);
  assert.deepEqual([again.skipped, again.items.map((i) => i.title)], [2, ['New card']], 'BUG-33: the cards already imported are skipped');
  /* keys kept before this fix carry the whole layout */
  const old = (table, value) => ({ title: '', lane: 'x', importKey: `${imp.signature(table.columns)}:${value}` });
  assert.equal(go(later, [old(first, 'ab12CD34xy9z'), old(first, 'cd34EF56xy9z')]).skipped, 2, 'a link kept the old way, long enough to tell cards apart, is recognised');
  const ids = (rows) => imp.readFile('n.csv', `Name,Id,Owner\n${rows.map(([n, i]) => `${n},${i},`).join('\n')}`).table;
  const nums = ids([['A', 1], ['B', 2], ['C', 3]]);
  assert.deepEqual(go(nums, []).items.map((it) => it.key), ['1', '2', '3'].map((n) => `${imp.signature(nums.columns)}:${n}`), 'a short number is kept with the layout, as before');
  assert.equal(go(nums, [old(nums, '1'), old(nums, '2')]).skipped, 2, 'a number kept, from a file with the same columns, is recognised');
  const otherKind = imp.readFile('o.csv', 'Name,Id,Due\nX,1,\nY,2,').table;
  assert.equal(go(otherKind, [old(nums, '1'), old(nums, '2')]).skipped, 0, 'decision 17: the numbers 1, 2 of another kind of file are other cards, even in a column of the same name');
  const taskIds = imp.readFile('t.csv', 'Name,Task ID\nX,1\nY,2').table;
  assert.equal(go(taskIds, go(nums, []).items.map((it) => ({ title: '', lane: 'x', importKey: it.key }))).skipped, 0, 'and so are numbers of a column with another name');
  /* review: ids like TASK-001 (8 characters) in two unrelated files are other cards; only links of 12 or more match across layouts */
  const jobsA = imp.readFile('a.csv', 'Name,ID,Owner\nA,TASK-001,x\nB,TASK-002,y').table;
  const jobsB = imp.readFile('b.csv', 'Title,ID,Due\nC,TASK-001,\nD,TASK-002,').table;
  assert.equal(go(jobsB, go(jobsA, []).items.map((it) => ({ title: '', lane: 'x', importKey: it.key }))).skipped, 0, 'TASK-001 in another kind of file is another card');
  const wide = imp.readFile('l.csv', `Name,${'Identifier '.repeat(30)}\nA,123456789012`).table;
  const placed = { ...imp.guessMapping(wide), key: wide.columns[1] };
  const [far] = imp.plan(wide, { mapping: placed, archived: 'leave', repeats: 'skip' }, { lanes: [], keyPrefix: imp.signature(wide.columns), linkPrefix: imp.linkPrefix(placed.key), existing: [], priorities: [] }).items;
  assert.ok(far.key.startsWith('k-identifier') && far.key.length < 60 && go(nums, []).items.every((it) => it.key.length < 60), 'a key stays short whatever the column is called');
}

/* ── BUG-59: a restore refused for lack of room leaves Remembered imports as they were ── */
{
  store.rememberImport({ name: 'Mine', signature: 'c3-mine', columns: 3, part: null, mapping: { title: 'Name' }, lists: [], labels: [], dateOrder: null, archived: 'leave' });
  const doc = backup.exportDocument();
  doc.records.settings.imports = [{ id: 'other1', name: 'From the file', signature: 'c5-file', columns: 5, mapping: { title: 'Title' }, lists: [], labels: [] }];
  const before = JSON.stringify(S.importLayouts);
  failWrites = true;
  await assert.rejects(() => backup.importFile(new Blob([JSON.stringify(doc)], { type: 'application/json' })), (e) => e.code === 'storage');
  failWrites = false;
  assert.equal(JSON.stringify(S.importLayouts), before, 'BUG-59: in memory, the layouts are those of before');
  store.addLabel('next action');
  assert.deepEqual(JSON.parse(mem.get(store.STORE_KEY)).importLayouts.map((l) => l.name), ['Mine'], 'and the next save keeps them');
  S.importLayouts = []; store.deleteLabel('next action'); store.commit();
}

/* ── the guide (BUG-33, 61 to 66), on a board tool's made-up export ──── */
const CSV = ['Name,List,Labels,Id', 'Call the plumber,To do,home,ab12cd34', 'Renew insurance,To do,"home, money",ef56gh78', 'Slides for the review,Doing,work,ij90kl12'].join('\n');
const COLUMNS = ['Name', 'List', 'Labels', 'Id'];
{
  /* a first import: every step */
  await openFile('Chores.csv', CSV);
  assert.equal(title(), 'Columns');
  assert.equal(q('[data-guide-back]').getAttribute('aria-label'), 'Back to Settings', 'BUG-66: on the first step the back arrow says where it goes');
  assert.equal(q('[data-guide-close]').getAttribute('aria-label'), 'Close the import');
  await goTo('Where');
  assert.equal(q('[data-where="new"]').getAttribute('aria-checked'), 'true', 'no board of that name yet: a new board');
  assert.equal(q('[data-guide-back]').getAttribute('aria-label'), 'Back to the step before');
  assert.deepEqual(await goTo('Review'), ['Where', 'Lists', 'Labels']);
  assert.equal(q('[data-guide-next]').text, 'Import 3 tasks');
  await next();
  assert.equal(guide.guideOpen(), false);
  const chores = board('Chores');
  assert.equal(S.tasks.filter((t) => t.listId === chores.id).length, 3);
  const layout = layoutOf(COLUMNS);
  assert.deepEqual(layout.labels.map(([n, c]) => [n, c]).sort(), [['home', 'keep'], ['money', 'keep'], ['work', 'keep']], 'BUG-63: every label seen is remembered, kept ones too');
  assert.equal('repeats' in layout && layout.repeats === 'import', false);

  /* the same file again: remembered, and the board of its name is there */
  await openFile('Chores.csv', CSV);
  assert.equal(title(), 'Where');
  assert.equal(q('[data-guide-back]').getAttribute('aria-label'), 'Back to Settings', 'BUG-66: the first step of a remembered file too');
  assert.equal(q('[data-where="board"]')?.getAttribute('aria-checked'), 'true', 'BUG-65: a board of that name exists: one of my boards, chosen');
  assert.equal(q('[data-board-pick]').text, 'Chores');
  assert.deepEqual(await goTo('Review'), ['Where'], 'BUG-65: Continue goes on, with no "That name is taken"; BUG-63: no label new to it, no Labels step');
  assert.equal(q('[data-repeats]').getAttribute('aria-label'), '3 imported before: Skip');
  await choose('[data-repeats]', 'Import anyway');
  assert.equal(q('[data-guide-next]').text, 'Import 3 tasks');
  await next();
  assert.equal(S.tasks.filter((t) => t.listId === chores.id).length, 6);
  assert.notEqual(layoutOf(COLUMNS).repeats, 'import', 'BUG-64: Import anyway is not remembered');

  /* a third time, with a card and a label the file did not have */
  const more = `${CSV}\nCall the garage,To do,urgent,mn34op56`;
  await openFile('Chores.csv', more);
  assert.equal(q('[data-board-pick]').text, 'Chores');
  assert.deepEqual(await goTo('Labels'), ['Where'], 'BUG-63: a label new to the layout brings the Labels step back');
  await choose('[data-label-pick="3"]', 'Leave out');
  await goTo('Review');
  assert.match(q('[data-repeats]').getAttribute('aria-label'), /imported before: Skip$/, 'BUG-64: each import starts at Skip');
  assert.equal(q('[data-guide-next]').text, 'Import 1 task');
  const kept = JSON.stringify(S.importLayouts);
  await next();
  assert.deepEqual(layoutOf(COLUMNS).labels.find(([n]) => n === 'urgent'), ['urgent', 'drop']);
  await pressUndo();
  assert.equal(S.tasks.filter((t) => t.listId === chores.id).length, 6, 'the card is taken back');
  assert.equal(JSON.stringify(S.importLayouts), kept, 'BUG-61: and the answers it taught: the layout is as it was before');

  /* Undo of the first import of a layout forgets it */
  await openFile('Errands.csv', 'Task,Where\nPost the parcel,Town\nBuy stamps,Town');
  await goTo('Review');
  await next();
  assert.ok(layoutOf(['Task', 'Where']));
  await pressUndo();
  assert.equal(layoutOf(['Task', 'Where']), undefined, 'BUG-61: Undo forgets a layout this import made');
  assert.equal(board('Errands'), undefined);
  assert.equal(JSON.stringify(S.importLayouts), kept);

  /* BUG-62: once the board is archived or deleted, its cards are not "imported before" */
  for (const away of [store.archiveList, store.softDeleteList]) {
    const id = board('Chores').id;
    const undo = away(id);
    assert.ok(undo);
    await openFile('Chores.csv', CSV);
    assert.equal(q('[data-where="new"]').getAttribute('aria-checked'), 'true', 'that board is not live: a new board');
    await goTo('Review');
    assert.equal(q('[data-repeats]'), null, `BUG-62: nothing counts as imported before (${away === store.archiveList ? 'archived' : 'deleted'} board)`);
    assert.equal(q('[data-guide-next]').text, 'Import 3 tasks');
    await press('[data-guide-close]');
    assert.equal(guide.guideOpen(), false);
    store.restoreList(id);
  }

  /* BUG-33 end to end: the next export of the same board, an empty field now filled; its links are long */
  const one = [{ Name: 'Pay the rent', 'List Name': 'To do', 'Short Link': 'qr12ST34xy9z' }, { Name: 'Book flights', 'List Name': 'To do', 'Short Link': 'uv56WX78xy9z' }];
  await openFile('Trips.json', JSON.stringify(one));
  await goTo('Review');
  await next();
  assert.deepEqual(S.tasks.filter((t) => t.listId === board('Trips').id).map((t) => t.importKey), ['k-shortlink:qr12ST34xy9z', 'k-shortlink:uv56WX78xy9z'], 'a long link is kept with its column');
  const two = [{ ...one[0], Due: '2026-12-01' }, one[1], { Name: 'Pack', 'List Name': 'To do', 'Short Link': 'yz90AB12xy9z' }];
  await openFile('Trips.json', JSON.stringify(two));
  assert.equal(title(), 'Columns', 'other columns: not the remembered layout, every step');
  await goTo('Where');
  assert.equal(q('[data-board-pick]').text, 'Trips');
  await goTo('Review');
  assert.equal(q('[data-repeats]')?.getAttribute('aria-label'), '2 imported before: Skip', 'BUG-33: the cards already imported are skipped');
  assert.equal(q('[data-guide-next]').text, 'Import 1 task');
  await press('[data-guide-close]');

  /* decision 17: two unrelated spreadsheets numbered 1, 2, 3 in an Id column do not skip each other's cards */
  await openFile('Allotment.csv', 'Name,Id,Owner\nDig the beds,1,Ann\nSow the beans,2,\nMend the fence,3,Ben');
  await goTo('Review');
  assert.equal(q('[data-repeats]'), null);
  await next();
  const allot = S.tasks.filter((t) => t.listId === board('Allotment').id);
  assert.deepEqual(allot.map((t) => t.importKey), ['1', '2', '3'].map((n) => `${imp.signature(['Name', 'Id', 'Owner'])}:${n}`), 'a short number is kept with the layout, as before');
  await openFile('Book club.csv', 'Title,Id,Due\nPick the next book,1,2026-12-01\nBook the room,2,\nSend the reminder,3,');
  await goTo('Review');
  assert.equal(q('[data-repeats]'), null, 'BUG-33 / decision 17: nothing of the other spreadsheet counts as imported before');
  assert.equal(q('[data-guide-next]').text, 'Import 3 tasks');
  await next();
  assert.equal(S.tasks.filter((t) => t.listId === board('Book club').id).length, 3, 'both import fully');
  /* and the same spreadsheet again still skips its own */
  await openFile('Allotment.csv', 'Name,Id,Owner\nDig the beds,1,Ann\nSow the beans,2,\nMend the fence,3,Ben\nWater,4,');
  await goTo('Review');
  assert.equal(q('[data-repeats]').getAttribute('aria-label'), '3 imported before: Skip');
  await press('[data-guide-close]');
  await closeDialogs();
}

console.log('check-fixes-data: import, export, backup and Remembered imports fixes OK');
process.exit(0);   // the toast's timer would keep Node waiting
