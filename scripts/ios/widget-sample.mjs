/* Made-up boards for the widgets' pictures, put through the app's own
   snapshot(), so the pictures show what the phone would get. Prints JSON:
   node scripts/ios/widget-sample.mjs > sample.json */
import { pathToFileURL } from 'node:url';

/** Thursday 31 December 2026, 14:20 where the Mac is. */
export const NOW = new Date(2026, 11, 31, 14, 20).getTime();

export async function sample() {
  const mem = new Map();
  globalThis.localStorage ??= { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  globalThis.document ??= { getElementById: () => null, activeElement: null, addEventListener() {}, documentElement: { dataset: {} } };
  globalThis.window ??= { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} };
  const store = await import('../../src/store.js');
  const { snapshot } = await import('../../src/widgets.js');
  const { S } = store;
  const day = (n) => { const d = new Date(NOW); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  S.onboarded = true; S.tasks = []; S.dateFormat = 'dmy'; S.sort = 'manual';
  S.lists = S.lists.slice(0, 1);
  S.lists[0].name = 'Work';
  const work = S.lists[0].id, ids = { Work: work };
  for (const name of ['Shopping', 'Family', 'Home']) { const l = { ...structuredClone(S.lists[0]), id: name.toLowerCase(), name, position: S.lists.length }; S.lists.push(l); ids[name] = l.id; }
  const add = (board, title, due = null, dueTime = null) => store.addTask({ listId: ids[board], title, due, dueTime, priority: 'none', tags: [] });
  add('Work', 'Send the invoice', day(-2));
  add('Work', 'Email vendor about contract', day(0), '11:00');
  add('Work', 'Call the dentist', day(0), '15:00');
  add('Shopping', 'Buy milk', day(0));
  add('Family', 'School pickup rotation', day(1));
  add('Home', 'Water the plants', day(1));
  add('Shopping', 'Birthday card for Sam', day(2));
  add('Work', 'Prepare the slides for the quarterly review with finance', day(4), '09:30');
  add('Work', 'Book flights', day(20));
  add('Shopping', 'Light bulbs'); add('Shopping', 'Coffee'); add('Shopping', 'Dishwasher tablets');
  add('Work', 'Tidy the shared folder');
  for (const [back, n] of [[3, 4], [2, 6], [1, 2], [0, 5]]) for (let i = 0; i < n; i++) {
    const t = add('Work', 'Done'); store.toggleDone(t.id); t.doneAt = NOW - back * 86400000;
  }
  const today = day(0), full = snapshot({ names: true, today }), hidden = snapshot({ names: false, today });
  for (const t of S.tasks) if (t.due === today) t.due = day(1);
  return { now: NOW, full, hidden, quiet: snapshot({ names: true, today }) };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) console.log(JSON.stringify(await sample()));
