/* Checks for the 1.7.0 deep-test fixes in the notes group
   (docs/deep-test-fixes-1.7.0-plan.md): BUG-27, 36, 38, 39, 67, 69, 70.
   The store and the UI modules are browser modules, so this provides just
   enough of the browser to import them in Node, as check-store.mjs does.
   What only a real page shows (keys on a focused row, focus after a redraw,
   the drag itself, the selection kept by Aa: BUG-36, 37, 39, 71) is checked
   by hand in the browser; the markup and the order logic behind it are here. */
import assert from 'node:assert/strict';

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
globalThis.document = {
  getElementById: () => null, activeElement: null, addEventListener() {}, removeEventListener() {},
  createElement: el, querySelector: () => null, querySelectorAll: () => [], body: el(), documentElement: el(),
};
globalThis.window = { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, innerWidth: 400 };

const { sanitize, toText, firstLine, isEmpty } = await import('../src/richtext.js');
const { matches, filterTasks, filterNotes } = await import('../src/search.js');
const store = await import('../src/store.js');
const { S } = store;
const { cleanRemote, cleanRecords } = await import('../src/backup.js');
const notesUI = await import('../src/ui/notes.js');
const settingsUI = await import('../src/ui/settings.js');

const failed = [];
function check(name, fn) {
  try { fn(); } catch (e) { failed.push(name); console.error(`✗ ${name}\n    ${String(e.message).split('\n').join('\n    ')}`); }
}

/* ── BUG-27: a reference to no character must not stop a board or Notes from drawing ── */

const evil = 'Agenda &#x110000; for Monday';
check('BUG-27 toText: a code above U+10FFFF, a surrogate or 0 reads as U+FFFD', () => {
  assert.equal(toText(evil), 'Agenda \uFFFD for Monday');
  assert.equal(toText('a&#xD800;b&#xdfff;c'), 'a\uFFFDb\uFFFDc', 'surrogates');
  assert.equal(toText('&#0;x'), '\uFFFDx', 'zero');
  assert.equal(toText('&#1114112;'), '\uFFFD', 'decimal, just past the end');
  assert.equal(toText(`&#${'9'.repeat(400)};`), '\uFFFD', 'too long to be a number');
  assert.equal(toText('&#x10FFFF; &#x1F600; &#65;'), `${String.fromCodePoint(0x10ffff)} 😀 A`, 'real characters still decode');
});
check('BUG-27 sanitize: such a reference is rewritten to a safe one, idempotently', () => {
  assert.equal(sanitize(evil), 'Agenda &#xFFFD; for Monday');
  assert.equal(sanitize('<b>&#xD800;</b> &#0; &#1114112;'), '<b>&#xFFFD;</b> &#xFFFD; &#xFFFD;');
  assert.equal(sanitize('&#x41; &#128512; &amp;'), '&#x41; &#128512; &amp;', 'real references are left alone');
  for (const s of [evil, '&#xD800;', '<i>&#0;</i>']) assert.equal(sanitize(sanitize(s)), sanitize(s));
});
check('BUG-27 a shared card or a backup note with such a reference: rows, search and Notes draw', () => {
  const t = cleanRemote('task', { id: 'card1', listId: 'work', lane: 'backlog', title: 'Card', description: evil, tags: [], subtasks: [], status: 'active', createdAt: 1, updatedAt: 2 },
    { lists: S.lists, priorities: S.priorities });
  assert.equal(store.hasDescription(t), true);
  assert.equal(filterTasks([t], 'monday').length, 1);
  const recs = cleanRecords({ lists: S.lists, tasks: [], notes: [{ id: 'n1', title: '', body: evil, tags: [], checklist: null, status: 'active', createdAt: 1, updatedAt: 2 }], meetings: [], settings: { priorities: S.priorities, labels: [] } });
  const note = recs.notes[0];
  assert.equal(store.noteTitle(note), 'Agenda \uFFFD for Monday');
  assert.equal(store.noteIsEmpty(note), false);
  assert.equal(filterNotes([note], 'agenda').length, 1);
  /* a body saved before the fix, never sanitised again */
  const old = { title: '', body: evil, tags: [], checklist: null };
  assert.equal(store.noteTitle(old), 'Agenda \uFFFD for Monday');
  assert.equal(firstLine(evil), 'Agenda \uFFFD for Monday');
  assert.equal(isEmpty('&#x110000;'), false);
});

/* ── BUG-38: searching a tag the way it is shown, with its # ── */

check('BUG-38 "#work" finds what is tagged work; a lone "#" narrows nothing', () => {
  const notes = [
    { title: 'Weekly', body: 'x', tags: ['work'], checklist: null },
    { title: 'Groceries', body: '', tags: ['home'], checklist: null },
    { title: 'C# notes', body: '', tags: [], checklist: null },
  ];
  assert.deepEqual(filterNotes(notes, '#work').map((n) => n.title), ['Weekly']);
  assert.deepEqual(filterNotes(notes, '#Work #').map((n) => n.title), ['Weekly'], 'case, and a bare # among the terms');
  assert.deepEqual(filterNotes(notes, '##home').map((n) => n.title), ['Groceries'], 'every leading # goes, as the store does');
  assert.equal(filterNotes(notes, '#').length, 3, 'a term that is only # matches nothing special');
  assert.deepEqual(filterNotes(notes, 'c#').map((n) => n.title), ['C# notes'], 'a # inside a word is still searched');
  assert.deepEqual(filterTasks([{ title: 'Water plants', tags: ['home'], subtasks: [] }, { title: 'Email', tags: [], subtasks: [] }], '#home').map((t) => t.title), ['Water plants']);
  assert.equal(matches('#', ['anything']), true);
});

/* ── BUG-67: a pasted table keeps its cells apart ── */

check('BUG-67 sanitize: a cell boundary is a space, a row a line break', () => {
  assert.equal(sanitize('<table><tr><td>Milk</td><td>2</td></tr><tr><td>Eggs</td><td>12</td></tr></table>'), 'Milk 2<br>Eggs 12');
  assert.equal(sanitize('<table><thead><tr><th>Item</th><th>Qty</th></tr></thead><tbody><tr><td><b>Milk</b></td><td>2</td></tr></tbody></table>'), 'Item Qty<br><b>Milk</b> 2');
  /* Excel and LibreOffice put line breaks and indents between the cells */
  assert.equal(sanitize('<table>\r\n <tr height=20>\r\n  <td class=xl65>Milk</td>\r\n  <td>2</td>\r\n </tr>\r\n <tr>\r\n  <td>Eggs</td>\r\n  <td>12</td>\r\n </tr>\r\n</table>'), 'Milk 2<br>Eggs 12');
  assert.equal(sanitize('<td>a </td><td>b</td>'), 'a b', 'no double space');
  assert.equal(sanitize('<td>a</td><td></td><td>c</td>'), 'a c', 'an empty cell adds nothing');
  for (const s of ['<table><tr><td>Milk</td><td>2</td></tr><tr><td>Eggs</td><td>12</td></tr></table>', '<td>a</td><td>b</td>']) assert.equal(sanitize(sanitize(s)), sanitize(s));
});
check('BUG-67 toText: the same separators', () => {
  assert.equal(toText('<table><tr><td>Milk</td><td>2</td></tr><tr><td>Eggs</td><td>12</td></tr></table>'), 'Milk 2\nEggs 12');
  assert.equal(toText('<tr>\n<td>a</td>\n<td>b</td>\n</tr>'), 'a b');
  assert.equal(toText(sanitize('<td>Milk</td><td>2</td>')), 'Milk 2');
});

/* ── BUG-39: manual note order, by drag and without it ── */

const manual = () => store.sortedNotes('manual').map((n) => n.title);
function withNotes(titles, fn) {
  const keep = { notes: S.notes, sort: S.notesSort };
  S.notes = titles.map((title, i) => ({ id: `n-${title}`, title, body: '', tags: [], checklist: null, color: null, status: 'active', order: i, createdAt: 100 - i, updatedAt: 100 - i, archivedAt: null, deletedAt: null }));
  S.notesSort = 'manual';
  try { fn(); } finally { S.notes = keep.notes; S.notesSort = keep.sort; }
}
check('BUG-39 a drop goes after the row when moving down, before it when moving up', () => withNotes(['A', 'B', 'C', 'D'], () => {
  store.reorderNote('n-A', 'n-B');
  assert.deepEqual(manual(), ['A', 'B', 'C', 'D'], 'what a drop on B did before: "before B", so nothing moved');
  notesUI.dropNote('n-A', 'n-B');
  assert.deepEqual(manual(), ['B', 'A', 'C', 'D'], 'A dropped on the row under it changes places with it');
  notesUI.dropNote('n-B', 'n-D');
  assert.deepEqual(manual(), ['A', 'C', 'D', 'B'], 'dropped on the last row: last');
  notesUI.dropNote('n-B', 'n-A');
  assert.deepEqual(manual(), ['B', 'A', 'C', 'D'], 'dropped on the first row: first');
  notesUI.dropNote('n-C', 'n-C');
  assert.deepEqual(manual(), ['B', 'A', 'C', 'D'], 'onto itself: nothing');
}));
check('BUG-39 Move up / Move down (and Alt+↑ / Alt+↓) one place at a time', () => withNotes(['A', 'B', 'C'], () => {
  notesUI.stepNote('n-C', -1);
  assert.deepEqual(manual(), ['A', 'C', 'B']);
  notesUI.stepNote('n-A', 1);
  assert.deepEqual(manual(), ['C', 'A', 'B']);
  notesUI.stepNote('n-A', 1);
  assert.deepEqual(manual(), ['C', 'B', 'A'], 'to the end');
  notesUI.stepNote('n-A', 1);
  notesUI.stepNote('n-C', -1);
  assert.deepEqual(manual(), ['C', 'B', 'A'], 'nothing past either end');
  S.notesSort = 'created-desc';
  notesUI.stepNote('n-A', -1);
  S.notesSort = 'manual';
  assert.deepEqual(manual(), ['C', 'B', 'A'], 'only in manual order');
}));
check('BUG-36 / BUG-39 rows are list items with their own Open control and a Move button', () => {
  const n = { id: 'n1', title: 'Weekly', body: '', tags: ['work'], checklist: null, color: 'red', createdAt: 1, updatedAt: 1, order: 0, status: 'active' };
  const row = notesUI.noteRowHTML(n, { grip: true });
  assert.match(row, /class="row nrow"[^>]*role="listitem"/, 'the row is a list item');
  assert.doesNotMatch(row, /role="button"/, 'not a button holding other buttons');
  assert.doesNotMatch(row, /class="row nrow"[^>]*tabindex/, 'the row itself is not a tab stop');
  assert.match(row, /<button type="button" class="t-title nrow-open"[^>]*data-open-note[^>]*aria-label="Weekly, Red"/, 'a button opens the note');
  assert.match(row, /data-tagfilter="work"/, 'the tag chip stays its own button');
  assert.match(row, /<button type="button" class="grip"[^>]*aria-label="Move Weekly"/, 'the handle is a button, heard by assistive tech');
  assert.doesNotMatch(notesUI.noteRowHTML(n), /class="grip"/, 'no handle outside manual order');
});

/* ── BUG-69: a task restored while its board is archived ── */

check('BUG-69 restored onto its own archived board, and back with the board', () => {
  const b = store.addList('Trip 69');
  const t = store.addTask({ listId: b.id, title: 'Old ticket 69', priority: 'none', tags: [] });
  store.archiveTask(t.id);
  store.archiveList(b.id);
  const r = store.restoreTask(t.id);
  assert.deepEqual([r.listId, r.fellBack, r.boardArchived], [b.id, false, true], 'it stays with its board');
  assert.equal(t.status, 'active');
  assert.ok(!store.folderTasks('archived').some((x) => x.id === t.id), 'out of Archived › Tasks');
  assert.equal(store.tasksOf(b.id).length, 0, 'not on a live board while the board is archived');
  assert.equal(store.boardCardCount(b.id), 1, 'it travels with the board');
  store.restoreList(b.id);
  assert.deepEqual(store.tasksOf(b.id).map((x) => x.title), ['Old ticket 69'], 'and comes back with it');
  /* a deleted board is gone: the task still falls back to a live board */
  store.archiveTask(t.id);
  store.softDeleteList(b.id);
  const r2 = store.restoreTask(t.id);
  assert.deepEqual([r2.fellBack, r2.boardArchived], [true, false]);
  assert.equal(r2.listId, store.activeLists()[0].id);
  store.deleteListForever(b.id);
  S.tasks = S.tasks.filter((x) => x.id !== t.id);
});

/* ── BUG-70: label dialogs count notes as notes; "#Work" asks before merging ── */

check('BUG-70 the counts say tasks and notes apart', () => {
  assert.equal(settingsUI.labelUseText({ tasks: 2, notes: 3 }), '2 tasks and 3 notes');
  assert.equal(settingsUI.labelUseText({ tasks: 1, notes: 0 }), '1 task');
  assert.equal(settingsUI.labelUseText({ tasks: 0, notes: 1 }), '1 note');
});
check('BUG-70 a new name typed with # is matched like the store will save it', () => {
  const keep = { labels: S.labels, tasks: S.tasks, notes: S.notes };
  S.labels = ['home', 'Work'];
  try {
    assert.equal(store.labelMergeTarget('home', '#Work'), 'Work', 'the Merge question is asked');
    assert.equal(store.labelMergeTarget('home', 'work'), 'Work');
    assert.equal(store.labelMergeTarget('home', '#Home'), null, 'its own name in another case is a rename');
    assert.equal(store.labelMergeTarget('home', 'Garden'), null);
    assert.equal(store.labelMergeTarget('home', '#'), null);
  } finally { Object.assign(S, keep); }
});

if (failed.length) {
  console.error(`check-fixes-notes: ${failed.length} failed`);
  process.exit(1);
}
console.log('check-fixes-notes: all assertions passed');
