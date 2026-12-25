/* 1.7.0 deep test, group "sync" (docs/deep-test-fixes-1.7.0-plan.md): the
   app lock, sync, shared boards and the server's sync and invitations.
   BUG-20 to BUG-26, 28, 35, 40, 43 to 45, 73, 78 to 80.

   Each case runs in a process of its own (the app's modules keep their state
   in the module), against the real Worker on an in-memory SQL database, with
   other devices speaking HTTP, as check-sync.mjs does. Made-up data only.
   node --disable-warning=ExperimentalWarning scripts/check-fixes-sync.mjs [BUG-NN] */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DAY = 86400_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const E2E = existsSync(new URL('../proxy/node_modules', import.meta.url));

/* ── one device: the app's modules with browser stand-ins, and the Worker ── */

async function setup({ server = true } = {}) {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const keydown = new Set();
  globalThis.document = {
    getElementById: () => null, activeElement: null, visibilityState: 'visible',
    layers: [],                                   // what querySelectorAll('.overlay') finds
    querySelectorAll: (s) => (s === '.overlay' ? globalThis.document.layers : []),
    addEventListener: (t, fn) => { if (t === 'keydown') keydown.add(fn); },
    removeEventListener: (t, fn) => { if (t === 'keydown') keydown.delete(fn); },
  };
  globalThis.window = { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} };
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'node' }, configurable: true });
  const vault = new Map();
  globalThis.Capacitor = {
    isNativePlatform: () => true, getPlatform: () => 'ios',
    Plugins: { SecureStorage: { get: async ({ key }) => ({ value: vault.get(key) ?? null }), set: async ({ key, value }) => { vault.set(key, value); }, remove: async ({ key }) => { vault.delete(key); } } },
  };
  const store = await import('../src/store.js');
  const h = {
    mem, store, S: () => store.S,
    key: (k) => [...keydown].forEach((fn) => fn({ key: k, target: { closest: () => null }, preventDefault() {} })),
    sync: await import('../src/sync.js'),
    account: await import('../src/account.js'),
    net: await import('../src/net.js'),
    lock: await import('../src/lock.js'),
  };
  if (!server) return h;
  const { default: worker } = await import('../proxy/src/index.js');
  const { d1 } = await import('../proxy/test/d1.mjs');
  const legal = await import('../src/legal.js');
  const db = d1();
  db.migrate(new URL('../proxy/migrations/', import.meta.url));
  const outbox = [];
  const env = {
    APP_TOKEN: store.APP_TOKEN, DB: db, POOL: { get: async () => null, put: async () => {}, delete: async () => {} },
    PIN_PEPPER: 'p'.repeat(40), CODE_PEPPER: 'c'.repeat(40),
    TERMS_VERSION: legal.TERMS_VERSION, PRIVACY_VERSION: legal.PRIVACY_VERSION,
    MAIL_PROVIDER: 'stub', MAIL_OUTBOX: outbox, ALLOWED_ORIGINS: '',
  };
  console.log = () => {};                         // the Worker's own lines
  const toWorker = async (url, init = {}) => worker.fetch(new Request(url, { method: init.method, headers: { ...init.headers, 'CF-Connecting-IP': '198.51.100.1' }, body: init.body }), env);
  h.net.setFetch(toWorker);
  const code = (email) => /code is (\d{6})/.exec([...outbox].reverse().find((m) => m.to === email).text)[1];
  let ip = 10;
  /** another device, over HTTP */
  const B = async (path, body, token, method) => {
    const res = await worker.fetch(new Request(`https://proxy.test${path}`, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { 'X-Stackd-App': store.APP_TOKEN, 'X-Stackd-Client': 'ios', 'CF-Connecting-IP': `198.51.100.${ip}`, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), env);
    return res.status === 204 ? null : res.json();
  };
  const uid = (email) => db.raw.prepare('SELECT id FROM users WHERE email = ?').get(email)?.id;
  Object.assign(h, {
    db, toWorker, code, B, uid,
    /** a record in the account: { deleted, data } or null */
    row: (email, kind, id) => {
      const r = db.raw.prepare('SELECT deleted, data FROM records WHERE user_id = ? AND kind = ? AND id = ?').get(uid(email), kind, id);
      return r ? { deleted: !!r.deleted, data: r.data ? JSON.parse(r.data) : null } : null;
    },
    spaceRow: (space, id) => JSON.parse(db.raw.prepare('SELECT data FROM space_records WHERE space_id = ? AND id = ?').get(space, id).data),
    async signInB(email, pin, label = 'iPad') {
      ip++;
      await B('/v1/auth/start', { email });
      const t = (await B('/v1/auth/verify', { email, code: code(email) })).ticket;
      return (await B('/v1/auth/signin', { email, ticket: t, pin, label })).token;
    },
    async registerB(email, pin, label = 'iPad') {
      ip++;
      await B('/v1/auth/start', { email });
      const t = (await B('/v1/auth/verify', { email, code: code(email) })).ticket;
      return (await B('/v1/auth/register', { email, ticket: t, pin, adult: true, termsVersion: legal.TERMS_VERSION, privacyVersion: legal.PRIVACY_VERSION, label })).token;
    },
    /** this app registers and runs its first sync */
    async registerApp(email, pin) {
      await h.account.start(email);
      const { ticket } = await h.account.verify(email, code(email));
      await h.account.register(email, ticket, pin);
      await h.sync.firstSync((await h.sync.firstPlan()).plan);
    },
    async signInApp(email, pin) {
      await h.account.start(email);
      const { ticket } = await h.account.verify(email, code(email));
      return h.account.signIn(email, ticket, pin);
    },
    /** another person accepts their invitation to `space` and pulls it */
    async joins(token, space) {
      let s = await B('/v1/sync', { cursor: 0, changes: [] }, token);
      await B(`/v1/invites/${s.shared.invites.find((i) => i.id).id}/accept`, {}, token);
      s = await B('/v1/sync', { cursor: 0, changes: [], spaces: { [space]: { cursor: 0, changes: [] } } }, token);
      return s.spaces[space];
    },
  });
  return h;
}

/** A PIN pad's elements, enough for bindPinpad. */
function fakePad() {
  const count = { textContent: '' };
  const dots = Array.from({ length: 4 }, () => { const d = { on: false }; d.classList = { toggle: (_c, on) => { d.on = on; } }; return d; });
  let onClick = () => {};
  const pad = {
    isConnected: true,
    classList: { contains: () => false, toggle() {}, add() {}, remove() {} },
    querySelectorAll: (s) => (s === '.pin-dot' ? dots : []),
    querySelector: (s) => (s === '[data-pin-count]' ? count : { textContent: '', setAttribute() {}, focus() {} }),
    addEventListener: (t, fn) => { if (t === 'click') onClick = fn; },
  };
  return { root: { querySelector: () => pad }, pad, count, dots, tap: (k) => onClick({ target: { closest: () => ({ dataset: { key: k } }) } }) };
}

/* ── the cases ──────────────────────────────────────────────────────── */

const CASES = {
  /* A locked phone signed out from another device opens with any PIN */
  async 'BUG-20'(h) {
    const { account, lock, store, sync, net } = h;
    const EMAIL = 'lost20@example.com';
    account.init(); lock.init();
    await h.registerApp(EMAIL, '2580');
    store.addTask({ listId: 'work', title: 'Secret plan', priority: 'none', tags: [] });
    await sync.now();
    lock.lock();
    const pc = await h.signInB(EMAIL, '2580', 'PC');
    await h.B('/v1/account/signout', { sessionId: account.current().sessionId }, pc);   // Devices › Sign out
    const r = await lock.unlockWithPin('0000');
    assert.deepEqual([r.ok, r.code], [false, 'signed_out'], 'any PIN does not open it');
    assert.deepEqual([lock.locked(), account.signedIn(), lock.lockedOut()?.email], [true, false, EMAIL], 'it stays locked, to that account');
    assert.equal((await lock.unlockWithPin('2580')).ok, false, 'nor the right PIN: nothing can check it any more');
    assert.equal(await lock.unlockWithBiometrics(), false);
    /* a restart: still locked */
    const again = await import('../src/lock.js?restart');
    again.init();
    assert.deepEqual([again.locked(), again.lockedOut()?.email], [true, EMAIL], 'still locked after a restart');
    /* the lock screen: no PIN pad, only signing in again or removing the data */
    const { lockHTML } = await import('../src/ui/lockscreen.js');
    const screen = lockHTML();
    assert.ok(!screen.includes('data-pinpad') && screen.includes('data-signin-again') && screen.includes('data-remove-here'));
    /* the same account signs in again: open, everything kept */
    await h.signInApp(EMAIL, '2580');
    assert.deepEqual([lock.locked(), lock.lockedOut(), h.mem.has(lock.LOCKOUT_KEY)], [false, null, false]);
    assert.ok(h.S().tasks.some((t) => t.title === 'Secret plan'));
    /* in the browser too a sign-out from the server keeps the data, unsynced changes included (review) */
    const told = [];
    account.onForget((x) => told.push(x));
    globalThis.Capacitor.isNativePlatform = () => false;
    net.signedOut();
    assert.deepEqual(told.map((x) => [x.reason, x.keepData]), [['signed_out', true]]);
  },

  /* "Forgot your PIN?" on the lock screen signs in another account */
  async 'BUG-21'(h) {
    const { account, lock, store, sync } = h;
    const OWNER = 'owner21@example.com', NEW = 'finder21@example.com', OTHER = 'other21@example.com';
    const refused = (e) => e.code === 'not_allowed';
    account.init(); lock.init();
    await h.registerApp(OWNER, '2580');
    store.addTask({ listId: 'work', title: 'Secret plan', priority: 'none', tags: [] });
    await sync.now();
    lock.lock();
    await account.start(NEW);
    const v = await account.verify(NEW, h.code(NEW));
    await assert.rejects(account.register(NEW, v.ticket, '1357'), refused, 'a new account cannot be made from the lock screen');
    assert.equal(h.uid(NEW), undefined);
    await h.registerB(OTHER, '1357');
    await account.start(OTHER);
    const v2 = await account.verify(OTHER, h.code(OTHER));
    await assert.rejects(account.signIn(OTHER, v2.ticket, '1357'), refused, 'nor another account signed in');
    await assert.rejects(account.resetPin(OTHER, v2.ticket, '1593'), refused);
    assert.deepEqual([lock.locked(), account.current().email], [true, OWNER]);
    assert.equal(h.db.raw.prepare('SELECT COUNT(*) AS n FROM records WHERE user_id = ?').get(h.uid(OTHER)).n, 0, 'and nothing went to it');
    /* the owner's own reset opens it */
    await account.start(OWNER);
    const v3 = await account.verify(OWNER, h.code(OWNER));
    await account.resetPin(OWNER, v3.ticket, '1593');
    assert.equal(lock.locked(), false);
    /* deleted elsewhere, then a new account with the same email: not the one this device is locked to */
    lock.lock();
    const pc = await h.signInB(OWNER, '1593', 'PC');
    await h.B('/v1/account/delete', { pin: '1593' }, pc);
    assert.equal((await lock.unlockWithPin('1593')).code, 'signed_out');
    await account.start(OWNER);
    const v4 = await account.verify(OWNER, h.code(OWNER));
    assert.equal(v4.account, 'new');
    await assert.rejects(account.register(OWNER, v4.ticket, '1593'), refused);
    assert.deepEqual([lock.locked(), account.signedIn(), lock.lockedOut()?.email], [true, false, OWNER]);
  },

  /* Signing back in with Merge overwrites newer edits from another device */
  async 'BUG-22'(h) {
    const { account, lock, store, sync } = h;
    const EMAIL = 'merge22@example.com';
    account.init(); lock.init();
    await h.registerApp(EMAIL, '2580');
    const S = h.S();
    const dentist = S.tasks.find((x) => x.title === 'Call the dentist');
    const trip = S.tasks.find((x) => x.title === 'Plan weekend trip');
    const pc = await h.signInB(EMAIL, '2580', 'PC');
    await account.signOut({ keepData: true });
    assert.ok(h.mem.get(sync.KEPT_KEY), 'what was synced is kept aside');
    /* the PC: edits two tasks, renames Work, adds a lane to Shopping, changes the date format */
    const pull = await h.B('/v1/sync', { cursor: 0, changes: [] }, pc);
    const get = (kind, id) => pull.changes.find((c) => c.kind === kind && c.id === id);
    await sleep(5);
    const at = Date.now();
    const edit = (kind, id, data) => ({ ...get(kind, id), changedAt: at, data: { ...get(kind, id).data, ...data } });
    const shop = get('list', 'shopping').data.lanes;
    await h.B('/v1/sync', { cursor: pull.cursor, changes: [
      edit('task', dentist.id, { title: 'Dentist booked Tuesday 9:00 (PC)' }),
      edit('task', trip.id, { title: 'Weekend trip (PC)' }),
      edit('list', 'work', { name: 'Job' }),
      edit('list', 'shopping', { lanes: [...shop.slice(0, -1), { id: 'pclane', name: 'From the PC' }, shop.at(-1)] }),
      edit('settings', 'settings', { dateFormat: 'ymd' }),
    ] }, pc);
    /* this device, signed out, later: a note, a later edit of one of those tasks, lanes, a priority */
    await sleep(5);
    store.addNote({ title: 'Groceries', body: 'eggs' });
    store.setTitle(trip.id, 'Weekend trip (here, later)');
    store.addLane('personal', 'Waiting');
    store.addLane('shopping', 'Here');
    store.addPriority('Someday');
    await h.signInApp(EMAIL, '2580');
    assert.equal((await sync.firstPlan()).plan, 'ask');
    await sync.firstSync('merge');
    await sync.now();
    const acct = (kind, id) => h.row(EMAIL, kind, id).data;
    assert.equal(acct('task', dentist.id).title, 'Dentist booked Tuesday 9:00 (PC)', "the PC's newer edit stays in the account");
    assert.equal(store.taskById(dentist.id).title, 'Dentist booked Tuesday 9:00 (PC)', 'and comes here');
    assert.deepEqual([acct('list', 'work').name, store.listById('work').name], ['Job', 'Job']);
    assert.deepEqual([acct('task', trip.id).title, store.taskById(trip.id).title], ['Weekend trip (here, later)', 'Weekend trip (here, later)'], 'the later edit wins');
    assert.ok(acct('list', 'personal').lanes.some((l) => l.name === 'Waiting'), 'a change only this device made goes up');
    const lanes = (l) => l.lanes.map((x) => x.name);
    assert.ok(['From the PC', 'Here'].every((n) => lanes(acct('list', 'shopping')).includes(n) && lanes(store.listById('shopping')).includes(n)), 'a board changed on both keeps both lanes');
    assert.equal(acct('list', 'shopping').lanes.at(-1).id, 'done');
    assert.deepEqual([acct('settings', 'settings').dateFormat, S.dateFormat], ['ymd', 'ymd']);
    assert.ok(acct('settings', 'settings').priorities.some((p) => p.name === 'Someday') && S.priorities.some((p) => p.name === 'Someday'), 'settings changed on both keep both');
    assert.ok(h.db.raw.prepare("SELECT data FROM records WHERE kind = 'note'").all().some((r) => JSON.parse(r.data).title === 'Groceries'));
    assert.equal(h.mem.get(sync.KEPT_KEY), undefined, 'used once');
    /* the pure rule */
    const kept = (x) => [sync.hash(sync.canonical(x)), 100];
    const t = { id: 't', title: 'a', updatedAt: 50 };
    assert.equal(sync.mergeWinner('task', t, { changedAt: 200 }, kept(t)), 'server', 'unchanged here: the account');
    assert.equal(sync.mergeWinner('task', { ...t, updatedAt: 300 }, { changedAt: 200 }, kept(t)), 'local');
    assert.equal(sync.mergeWinner('task', { ...t, title: 'b' }, { changedAt: 200 }, kept(t)), 'server', 'an older copy here (a restored backup) loses');
    assert.equal(sync.mergeWinner('list', { id: 'l', name: 'b' }, { changedAt: 100 }, kept({ id: 'l', name: 'a' })), 'local', 'changed only here');
    assert.equal(sync.mergeWinner('list', { id: 'l', name: 'b' }, { changedAt: 200 }, null), 'union');
  },

  /* …and on a shared board, other people's newer edits */
  async 'BUG-22 shared'(h) {
    const { account, lock, store, sync } = h;
    const EMAIL = 'a22s@example.com', PAL = 'pal22s@example.com';
    account.init(); lock.init();
    await h.registerApp(EMAIL, '2580');
    const pal = await h.registerB(PAL, '7531');
    const share = await import('../src/share.js');
    const trip = await share.createShared('Trip', [PAL]);
    const pack = store.addTask({ listId: trip.id, title: 'Pack', priority: 'none', tags: [] });
    const map = store.addTask({ listId: trip.id, title: 'Map', priority: 'none', tags: [] });
    await sync.now();
    const sp = await h.joins(pal, trip.id);
    account.forget({ keepData: true, reason: 'signed_out' });
    await sleep(5);
    const palPack = sp.changes.find((c) => c.id === pack.id);
    await h.B('/v1/sync', { cursor: 0, changes: [], spaces: { [trip.id]: { cursor: sp.cursor, changes: [
      { kind: 'task', id: pack.id, changedAt: Date.now(), deleted: false, data: { ...palPack.data, title: 'Pack (done by pal)', done: true, lane: 'done' } },
    ] } } }, pal);
    await sleep(5);
    store.setTitle(map.id, 'Map (printed here)');
    await h.signInApp(EMAIL, '2580');
    await sync.firstSync('merge');
    await sync.now(); await sync.now();
    assert.deepEqual([h.spaceRow(trip.id, pack.id).title, store.taskById(pack.id).title], ['Pack (done by pal)', 'Pack (done by pal)'], "the other person's newer edit stays, and comes here");
    assert.equal(h.spaceRow(trip.id, map.id).title, 'Map (printed here)', 'what this device changed later goes up');
  },

  /* An edit made while a sync request is out is undone by the answer */
  async 'BUG-23'(h) {
    const { account, lock, store, sync, net } = h;
    const EMAIL = 'edit23@example.com';
    account.init(); lock.init();
    await h.registerApp(EMAIL, '2580');
    const t = h.S().tasks.find((x) => x.title === 'Pick up dry cleaning');
    store.moveToLane(t.id, 'inprogress');
    let once = true;
    net.setFetch(async (url, init) => {
      const res = await h.toWorker(url, init);
      if (once && url.endsWith('/v1/sync')) { once = false; store.moveToLane(t.id, 'done'); }   // dragged again meanwhile
      return res;
    });
    await sync.now();
    assert.equal(store.taskById(t.id).lane, 'done', 'the edit made while the request was out stays');
    await sync.now();
    assert.equal(h.row(EMAIL, 'task', t.id).data.lane, 'done', 'and is sent');
  },

  /* Two devices syncing at the same moment: one skips the other's change */
  async 'BUG-24'(h) {
    const { account, lock, store, sync } = h;
    const EMAIL = 'race24@example.com';
    account.init(); lock.init();
    await h.registerApp(EMAIL, '2580');
    const pc = await h.signInB(EMAIL, '2580', 'PC');
    const pull = await h.B('/v1/sync', { cursor: 0, changes: [] }, pc);
    const bt = pull.changes.find((c) => c.kind === 'task' && c.data.title === 'Plan weekend trip');
    /* the PC's write lands just after this device's pull has read its rows */
    let hook = null;
    const prepare = h.db.prepare;
    h.db.prepare = (sql) => {
      const st = prepare(sql);
      if (!/FROM records WHERE user_id = \? AND rev > \?/.test(sql)) return st;
      return { bind: (...a) => { const b = st.bind(...a); return { all: async () => { const r = await b.all(); if (hook) { const f = hook; hook = null; await f(); } return r; }, first: (c) => b.first(c), run: () => b.run() }; } };
    };
    hook = () => h.B('/v1/sync', { cursor: pull.cursor, changes: [{ ...bt, changedAt: Date.now(), data: { ...bt.data, title: 'Weekend trip: Lisbon (PC)' } }] }, pc);
    await sync.now();
    assert.equal(hook, null);
    await sync.now();
    assert.equal(store.taskById(bt.id).title, 'Weekend trip: Lisbon (PC)', 'the change written meanwhile arrives at the next sync');
  },

  /* If the first download fails once, the next sync uploads the samples */
  async 'BUG-25'(h) {
    const { account, lock, store, sync, net } = h;
    const EMAIL = 'new25@example.com';
    account.init(); lock.init();
    const pc = await h.registerB(EMAIL, '2580', 'PC');
    const now = Date.now();
    await h.B('/v1/sync', { cursor: 0, changes: [
      { kind: 'list', id: 'work', changedAt: now, deleted: false, data: { id: 'work', name: 'Job', lanes: store.defaultLanes(), status: 'active', archivedAt: null, deletedAt: null } },
      { kind: 'task', id: 'realtask1', changedAt: now, deleted: false, data: { ...sync.toWire('task', store.blankTask('work', 'Quarterly taxes')), id: 'realtask1' } },
    ] }, pc);
    await h.signInApp(EMAIL, '2580');
    const p = await sync.firstPlan();
    assert.equal(p.plan, 'download');
    let drop = true;
    net.setFetch(async (url, init) => { if (drop && url.endsWith('/v1/sync')) { drop = false; throw new TypeError('Failed to fetch'); } return h.toWorker(url, init); });
    await assert.rejects(sync.firstSync(p.plan));
    assert.equal(sync.started(), false, 'a first sync that failed leaves nothing to carry on with');
    await sync.now();                               // the poll, a focus, an edit
    const tasks = h.db.raw.prepare("SELECT COUNT(*) AS n FROM records WHERE user_id = ? AND kind = 'task'").get(h.uid(EMAIL)).n;
    assert.deepEqual([tasks, h.row(EMAIL, 'list', 'work').data.name], [1, 'Job'], 'nothing of this device went up');
    await sync.firstSync((await sync.firstPlan()).plan);   // the next try plans again
    assert.deepEqual([store.listById('work').name, !!store.taskById('realtask1')], ['Job', true]);
  },

  /* Another device's 30-day clean-up, run at launch before sync, deletes for good an item restored elsewhere */
  async 'BUG-26'(h) {
    const { account, lock, store, sync } = h;
    const EMAIL = 'purge26@example.com';
    account.init(); lock.init();
    await h.registerApp(EMAIL, '2580');
    const pc = await h.signInB(EMAIL, '2580', 'PC');
    const kept = store.addNote({ title: 'Passport numbers', body: 'keep this' });
    const old = store.addNote({ title: 'Old list', body: 'gone' });
    store.softDeleteNote(kept.id); store.softDeleteNote(old.id);
    await sync.now();
    /* the PC restores one from Deleted */
    const pull = await h.B('/v1/sync', { cursor: 0, changes: [] }, pc);
    const bn = pull.changes.find((c) => c.kind === 'note' && c.id === kept.id);
    await h.B('/v1/sync', { cursor: pull.cursor, changes: [{ ...bn, changedAt: Date.now(), data: { ...bn.data, status: 'active', deletedAt: null } }] }, pc);
    /* 31 days later this device opens: the clean-up at launch waits for the pull */
    const real = Date.now;
    Date.now = () => real() + 31 * DAY;
    assert.equal(sync.cleanUpDeleted(), 0, 'signed in, nothing goes before the pull');
    assert.ok(store.noteById(kept.id) && store.noteById(old.id));
    await sync.now();
    assert.equal(store.noteById(kept.id)?.status, 'active', 'the copy restored on the PC comes back');
    assert.deepEqual([h.row(EMAIL, 'note', kept.id).deleted, h.row(EMAIL, 'note', kept.id).data.status], [false, 'active'], 'and stays in the account');
    assert.equal(store.noteById(old.id), undefined, 'one the account still holds as deleted goes after the pull');
    assert.equal(h.row(EMAIL, 'note', old.id).deleted, true, 'for good, in the account too');
    /* signed out it runs at once, as before */
    await account.signOut({ keepData: true });
    const gone = store.addNote({ title: 'Signed out', body: 'x' });
    store.softDeleteNote(gone.id);
    store.noteById(gone.id).deletedAt = Date.now() - 31 * DAY;
    assert.equal(sync.cleanUpDeleted(), 1);
  },

  /* Leaving or losing the only live board (a shared one) throws */
  async 'BUG-28'(h) {
    const { store } = h;
    const S = h.S();
    store.addList('Family trip', { id: 'space1', share: { role: 'member', ownerEmail: 'owner@example.test', members: [] } });
    store.addTask({ listId: 'space1', title: 'Book the cabin', priority: 'none', tags: [] });
    for (const id of ['work', 'personal', 'shopping', 'family']) store.archiveList(id);
    assert.deepEqual(store.activeLists().map((l) => l.id), ['space1']);
    assert.equal(store.removeSharedBoard('space1'), true);
    assert.equal(store.listById(S.currentList)?.name, 'Board', 'a new empty board, not an archived one brought back (review)');
    assert.equal(store.listById('work').status, 'archived');
    assert.ok(!JSON.parse(h.mem.get(store.STORE_KEY)).lists.some((l) => l.id === 'space1'), 'and it is saved');
    /* the same with every other board deleted */
    store.addList('Shared two', { id: 'space2', share: { role: 'member', ownerEmail: 'owner@example.test', members: [] } });
    S.lists.filter((l) => l.id !== 'space2').forEach((l) => store.softDeleteList(l.id));
    assert.deepEqual(store.activeLists().map((l) => l.id), ['space2']);
    store.removeSharedBoard('space2');
    assert.equal(store.activeLists().length, 1);
    assert.equal(store.listById(S.currentList)?.status, 'active');
  },

  /* My priority and label changes rewrite cards on boards shared with me */
  async 'BUG-35'(h) {
    const { store } = h;
    const S = h.S();
    S.lists.push({ id: 'space1', name: 'Family trip', lanes: store.defaultLanes(), status: 'active', archivedAt: null, deletedAt: null, share: { role: 'member', ownerEmail: 'owner@example.com', members: [] } });
    const card = store.blankTask('space1', 'Book flights', { priority: 'low', tags: ['urgent'] });
    S.tasks.push(card);
    const mine = store.addTask({ listId: 'work', title: 'Mine', priority: 'low', tags: ['urgent'] });
    const ownLow = S.tasks.filter((t) => t.listId !== 'space1' && t.priority === 'low').length;
    assert.equal(store.priorityUseCount('low'), ownLow, 'the delete dialog does not count shared cards');
    assert.deepEqual([store.tagUseCount('urgent'), store.tagUseCounts('urgent').tasks], [1, 1]);
    store.deletePriority('low');
    store.renameLabel('urgent', 'later');
    assert.deepEqual([card.priority, card.tags], ['low', ['urgent']], 'the card on the shared board keeps them (AC-12.10)');
    assert.deepEqual([mine.priority, mine.tags], ['none', ['later']]);
    store.deleteLabel('urgent');
    assert.deepEqual(card.tags, ['urgent']);
  },

  /* Dragging one card renumbers every card, over a teammate's newer change */
  async 'BUG-40'(h) {
    const { account, lock, store, sync } = h;
    const EMAIL = 'drag40@example.com', PAL = 'pal40@example.com';
    account.init(); lock.init();
    await h.registerApp(EMAIL, '2580');
    const pal = await h.registerB(PAL, '7531');
    const share = await import('../src/share.js');
    const trip = await share.createShared('Trip', [PAL]);
    const [c1, , c3] = ['Pack', 'Book train', 'Buy sunscreen'].map((title) => store.addTask({ listId: trip.id, title, priority: 'none', tags: [] }));
    await sync.now();
    const sp = await h.joins(pal, trip.id);
    const p3 = sp.changes.find((c) => c.id === c3.id);
    await h.B('/v1/sync', { cursor: 0, changes: [], spaces: { [trip.id]: { cursor: sp.cursor, changes: [
      { kind: 'task', id: c3.id, changedAt: Date.now(), deleted: false, data: { ...p3.data, done: true, lane: 'done' } },
    ] } } }, pal);
    /* before this device pulls, Pack is dragged below Book train */
    const S = h.S();
    S.sort = 'manual';
    const before = new Map(S.tasks.map((t) => [t.id, t.order]));
    store.reorderTask(c1.id, c3.id);
    assert.deepEqual(S.tasks.filter((t) => t.order !== before.get(t.id)).map((t) => t.id), [c1.id], 'only the dragged card changes');
    assert.deepEqual(store.sortedTasks(trip.id).map((t) => t.title), ['Book train', 'Pack', 'Buy sunscreen']);
    await sync.now();
    assert.deepEqual([h.spaceRow(trip.id, c3.id).done, store.taskById(c3.id).done], [true, true], "the teammate's newer tick stays");
    /* no room between two cards: the board is renumbered, in the order shown */
    const [a, b, c] = store.sortedTasks('work').filter((t) => !t.done);
    b.order = a.order;
    store.reorderTask(c.id, b.id);
    assert.deepEqual(store.sortedTasks('work').filter((t) => !t.done).slice(0, 3).map((t) => t.id), [a.id, c.id, b.id]);
  },

  /* "Delete for everyone" on one of the owner's devices deletes the copy in Deleted for good through the other */
  async 'BUG-43'(h) {
    const { account, lock, store, sync } = h;
    const OWNER = 'owner43@example.com', PAL = 'pal43@example.com';
    account.init(); lock.init();
    const pcTok = await h.registerB(OWNER, '2580', 'PC');
    await h.registerB(PAL, '7531');
    const sid = (await h.B('/v1/spaces', { boardName: 'Trip', emails: [PAL] }, pcTok)).id;
    const board = { kind: 'list', id: sid, changedAt: Date.now(), deleted: false, data: { id: sid, name: 'Trip', lanes: store.defaultLanes(), status: 'active', archivedAt: null, deletedAt: null } };
    const card = { kind: 'task', id: 'tripcard1', changedAt: Date.now(), deleted: false, data: { ...sync.toWire('task', store.blankTask(sid, 'Book the ferry')), id: 'tripcard1' } };
    await h.B('/v1/sync', { cursor: 0, changes: [], spaces: { [sid]: { cursor: 0, changes: [board, card] } } }, pcTok);
    await h.signInApp(OWNER, '2580');
    await sync.firstSync((await sync.firstPlan()).plan);
    await sync.now();
    assert.deepEqual([store.listById(sid)?.share?.role, store.taskById('tripcard1')?.title], ['owner', 'Book the ferry']);
    /* the PC: Delete for everyone, then the board and its card sync as personal, in Deleted */
    await h.B(`/v1/spaces/${sid}`, undefined, pcTok, 'DELETE');
    const pc = await h.B('/v1/sync', { cursor: 0, changes: [] }, pcTok);
    await sleep(5);
    await h.B('/v1/sync', { cursor: pc.cursor, changes: [
      { ...board, changedAt: Date.now(), data: { ...board.data, status: 'deleted', deletedAt: Date.now() } },
      { ...card, changedAt: Date.now() },
    ] }, pcTok);
    await sync.now(); await sync.now();
    assert.deepEqual([h.row(OWNER, 'list', sid).deleted, h.row(OWNER, 'task', 'tripcard1').deleted], [false, false], 'the 30-day copy is still in the account');
    assert.deepEqual([store.listById(sid)?.status, store.listById(sid)?.share, !!store.taskById('tripcard1')], ['deleted', undefined, true], 'and in Deleted here');
  },

  /* Cards of a board whose record comes on a later page land on the first board */
  async 'BUG-44'(h) {
    const { account, lock, store, sync } = h;
    const EMAIL = 'pages44@example.com';
    account.init(); lock.init();
    await h.registerApp(EMAIL, '2580');
    const pc = await h.signInB(EMAIL, '2580', 'PC');
    let cursor = (await h.B('/v1/sync', { cursor: 0, changes: [] }, pc)).cursor;
    const push = async (changes) => { cursor = (await h.B('/v1/sync', { cursor, changes }, pc)).cursor; };
    const X = 'boardx01', now = Date.now();
    const boardRec = (name, at) => ({ kind: 'list', id: X, changedAt: at, deleted: false, data: { id: X, name, lanes: store.defaultLanes(), status: 'active', archivedAt: null, deletedAt: null } });
    const cardRec = (id, listId, extra = {}) => ({ kind: 'task', id, changedAt: now + 1, deleted: false, data: { ...sync.toWire('task', store.blankTask(listId, id)), id, ...extra } });
    await push([boardRec('Move house', now)]);
    const cards = Array.from({ length: 520 }, (_, i) => cardRec(`mv${String(i).padStart(4, '0')}`, X));
    for (let i = 0; i < cards.length; i += 200) await push(cards.slice(i, i + 200));
    await push([boardRec('Move house (June)', now + 2)]);             // the board record moves past its cards
    await push([cardRec('oldcard1', 'goneboard', { status: 'archived', archivedAt: now })]);   // its board deleted for good long ago
    await sync.now();
    const mv = h.S().tasks.filter((t) => t.id.startsWith('mv'));
    assert.deepEqual([mv.length, mv.filter((t) => t.listId === X).length], [520, 520], 'every card on its own board, none on Work');
    assert.equal(store.taskById('oldcard1')?.listId, 'goneboard', 'an archived card keeps its board, never re-homed');
    store.setTitle(mv[0].id, 'Box 0 (edited)');
    await sync.now();
    assert.equal(h.row(EMAIL, 'task', mv[0].id).data.listId, X);
  },

  /* Delete account can't be done when the PIN is locked: the email-code route the sheet now offers */
  async 'BUG-45'(h) {
    const { account, lock } = h;
    const EMAIL = 'del45@example.com';
    account.init(); lock.init();
    await h.registerApp(EMAIL, '2580');
    let last = null;
    for (let i = 0; i < 5; i++) last = await account.checkPin('1111').catch((e) => e);
    assert.equal(last.code, 'pin_locked');
    await account.start(EMAIL);
    const { ticket } = await account.verify(EMAIL, h.code(EMAIL));
    await account.deleteAccount({ ticket, keepData: true });
    assert.deepEqual([account.signedIn(), h.uid(EMAIL)], [false, undefined]);
  },

  /* Board order does not sync */
  async 'BUG-73'(h) {
    const { account, lock, store, sync } = h;
    const EMAIL = 'order73@example.com', PAL = 'pal73@example.com';
    account.init(); lock.init();
    await h.registerApp(EMAIL, '2580');
    const pc = await h.signInB(EMAIL, '2580', 'PC');
    const ids = () => h.S().lists.filter((l) => l.status === 'active').map((l) => l.id);
    store.reorderList('family', 'work');
    await sync.now();
    let pull = await h.B('/v1/sync', { cursor: 0, changes: [] }, pc);
    const lists = pull.changes.filter((c) => c.kind === 'list');
    const at = (id) => lists.find((c) => c.id === id).data.position;
    assert.ok(at('family') < at('work'), 'the order is in the account');
    /* the PC puts Shopping first */
    await h.B('/v1/sync', { cursor: pull.cursor, changes: [{ ...lists.find((c) => c.id === 'shopping'), changedAt: Date.now(), data: { ...lists.find((c) => c.id === 'shopping').data, position: -1 } }] }, pc);
    await sync.now();
    assert.deepEqual(ids(), ['shopping', 'family', 'work', 'personal'], "the other device's order arrives");
    /* a device on 1.6.0 renames a board: it knows no position; the order here stays, and goes back */
    pull = await h.B('/v1/sync', { cursor: 0, changes: [] }, pc);
    const { position: _p, ...oldFamily } = pull.changes.find((c) => c.kind === 'list' && c.id === 'family').data;
    await h.B('/v1/sync', { cursor: pull.cursor, changes: [{ kind: 'list', id: 'family', changedAt: Date.now(), deleted: false, data: { ...oldFamily, name: 'Family (old phone)' } }] }, pc);
    await sync.now();
    assert.deepEqual([store.listById('family').name, ids()], ['Family (old phone)', ['shopping', 'family', 'work', 'personal']]);
    assert.ok(Number.isFinite(h.row(EMAIL, 'list', 'family').data.position));
    /* a shared board's place is this person's own: it never goes into the space */
    await h.registerB(PAL, '7531');
    const share = await import('../src/share.js');
    const trip = await share.createShared('Trip', [PAL]);
    store.reorderList(trip.id, 'shopping');
    await sync.now(); await sync.now();
    assert.ok(!('position' in h.spaceRow(trip.id, trip.id)));
    assert.equal(ids()[0], trip.id);
    /* a device that takes the account's data gets its order */
    await account.signOut({ keepData: true });
    store.reorderList('personal', 'shopping');
    await h.signInApp(EMAIL, '2580');
    await sync.firstSync('replace');
    assert.deepEqual(h.S().lists.filter((l) => !l.share).map((l) => l.id), ['shopping', 'family', 'work', 'personal']);
  },

  /* Screen readers don't hear how many PIN digits are entered */
  async 'BUG-78'() {
    const { pinpadHTML, bindPinpad } = await import('../src/ui/pinpad.js');
    const html = pinpadHTML();
    const live = /<div[^>]*role="status"[^>]*>([\s\S]*?)<\/div>/.exec(html);
    assert.ok(live && !/aria-label=/.test(live[0].slice(0, live[0].indexOf('>'))), 'the count is not an aria-label, which is not read when it changes');
    assert.match(live[1], /<span class="sr-only" data-pin-count>0 of 4 digits entered<\/span>/, 'but text inside the live region');
    const p = fakePad();
    bindPinpad(p.root, { onComplete() {} });
    p.tap('1'); p.tap('2');
    assert.equal(p.count.textContent, '2 of 4 digits entered');
    assert.deepEqual(p.dots.map((d) => d.on), [true, true, false, false]);
  },

  /* With a keyboard, digits typed in the reset sheet also go into the lock screen's pad */
  async 'BUG-79'(h) {
    const { bindPinpad } = await import('../src/ui/pinpad.js');
    const screen = fakePad(), sheet = fakePad();
    const got = { screen: 0, sheet: 0 };
    bindPinpad(screen.root, { onComplete() {}, onChange: () => got.screen++ });
    bindPinpad(sheet.root, { onComplete() {}, onChange: () => got.sheet++ });
    globalThis.document.layers = [{ contains: (n) => n === sheet.pad }];   // the sheet is open over the lock screen
    h.key('5');
    assert.deepEqual(got, { screen: 0, sheet: 1 }, 'only the pad on top takes the digit');
    globalThis.document.layers = []; sheet.pad.isConnected = false;      // the sheet closed
    h.key('6');
    assert.deepEqual(got, { screen: 1, sheet: 1 });
  },

  /* Re-inviting someone already invited or on the board is refused as "at most 10 people" */
  async 'BUG-80'(h) {
    const own = await h.registerB('own80@example.com', '2580');
    const pal = await h.registerB('pal80@example.com', '7531');
    const others = Array.from({ length: 8 }, (_, i) => `p${i}x80@example.com`);
    const sp = await h.B('/v1/spaces', { boardName: 'Big', emails: ['pal80@example.com', ...others] }, own);   // ten people with the owner
    assert.ok(sp.id);
    await h.joins(pal, sp.id);
    const again = await h.B(`/v1/spaces/${sp.id}/invite`, { emails: ['pal80@example.com', others[0]] }, own);
    assert.equal(again.ok, true, 'someone on the board, or invited already, is nobody new');
    const more = await h.B(`/v1/spaces/${sp.id}/invite`, { emails: [others[1], 'new80@example.com'] }, own);
    assert.equal(more.code, 'quota', 'a new address is still refused at ten');
  },
};
const PURE = new Set(['BUG-28', 'BUG-35', 'BUG-78', 'BUG-79']);

/* ── run: each case in a process of its own ─────────────────────────── */

const only = process.argv[2];
if (only && CASES[only]) {
  const say = console.log;
  const h = await setup({ server: !PURE.has(only) });
  await CASES[only](h);
  say(`ok ${only}`);
  process.exit(0);
}
const names = Object.keys(CASES).filter((n) => (!only || n.startsWith(only)) && (E2E || PURE.has(n)));
const self = fileURLToPath(import.meta.url);
const runOne = (name) => new Promise((resolve) => {
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', self, name], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  p.on('close', (code) => resolve({ name, ok: code === 0, out }));
});
const results = [];
for (let i = 0; i < names.length; i += 6) results.push(...await Promise.all(names.slice(i, i + 6).map(runOne)));
const failed = results.filter((r) => !r.ok);
failed.forEach((r) => console.error(`✗ ${r.name}\n${r.out.trim()}\n`));
if (failed.length) { console.error(`check-fixes-sync: ${failed.length} of ${results.length} failed`); process.exit(1); }
console.log(`check-fixes-sync: ${results.length} cases pass${E2E ? '' : ' (end to end skipped: run npm ci in proxy/)'}`);
