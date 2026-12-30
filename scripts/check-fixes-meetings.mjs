/* Checks for the meetings fixes of the 1.7.0 deep test (docs/deep-test-fixes-1.7.0-plan.md):
   BUG-29, 30, 31, 46, 47, 49, 50, 53 (recorder wording), 75, 76, 77. BUG-48
   is the server's: proxy/test/fixes-meetings.mjs.
   Pure Node: the browser stand-ins of check-ai, a small fake DOM for the
   click handlers, a fake IndexedDB for media.js and fake MediaRecorder /
   getUserMedia / AudioContext for the recorder. No network. */
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';

/* ── browser stand-ins ─────────────────────────────────────────────── */
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

/* A fake element: querySelector hands back one child per selector (or null
   for selectors a test leaves out), listeners are kept so a test can fire them. */
class El {
  constructor(sel = null, only = null) {
    Object.assign(this, { sel, only, kids: new Map(), listeners: {}, dataset: {}, style: {}, attrs: {}, children: [], innerHTML: '', textContent: '', className: '', disabled: false, value: '0', removed: false });
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
    this.firstChild = { textContent: '' };
  }
  querySelector(sel) {
    if (this.only && !this.only.includes(sel)) return null;
    if (!this.kids.has(sel)) this.kids.set(sel, new El(sel));
    return this.kids.get(sel);
  }
  querySelectorAll() { return []; }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  removeEventListener() {}
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { this.children.push(c); return c; }
  append(...c) { this.children.push(...c); }
  remove() { this.removed = true; }
  focus() {} blur() {}
  closest() { return null; }
  matches() { return false; }
  contains() { return false; }
  getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  /** Runs the listeners; resolves when they have (an async handler waiting on a dialog keeps it open). */
  fire(type) { return Promise.all((this.listeners[type] || []).map((fn) => fn({ type, currentTarget: this, target: this, preventDefault() {}, stopPropagation() {} }))); }
}
const body = new El('body');
globalThis.document = {
  body, documentElement: new El('html'),
  getElementById: () => null, createElement: (tag) => new El(tag),
  querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {},
};
const shown = () => body.children.filter((c) => !c.removed && /overlay/.test(c.className));
const lastOverlay = () => shown().at(-1) || null;
const toastTexts = () => body.children.filter((c) => /toast/.test(c.className)).map((c) => c.innerHTML);

/* MediaRecorder, the microphone and the level meter */
const recorders = [];
class FakeRecorder {
  static isTypeSupported(t) { return t === 'audio/mp4'; }
  constructor(stream, opts) { this.stream = stream; this.mimeType = opts?.mimeType || 'audio/mp4'; this.listeners = {}; recorders.push(this); }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  emit(t, e = {}) { (this.listeners[t] || []).forEach((fn) => fn(e)); }
  start() {}
  stop() { setTimeout(() => this.emit('stop'), 0); }
}
globalThis.MediaRecorder = FakeRecorder;
class FakeAudioContext {
  createAnalyser() { return { fftSize: 1024, getByteTimeDomainData() {} }; }
  createMediaStreamSource() { return { connect() {} }; }
  async close() {}
}
globalThis.window = { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, AudioContext: FakeAudioContext, innerHeight: 800 };
globalThis.cancelAnimationFrame = () => {};
globalThis.requestAnimationFrame = () => 0;
Object.defineProperty(globalThis, 'navigator', {
  value: { onLine: true, language: 'en-US', mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } },
  configurable: true, writable: true,
});

/* A small in-memory IndexedDB, enough for src/media.js (the reviewer's fake-idb idea) */
{
  const cmp = (a, b) => {
    if (Array.isArray(a) && Array.isArray(b)) {
      for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = cmp(a[i], b[i]); if (c) return c; }
      return a.length - b.length;
    }
    if (typeof a === typeof b) return a < b ? -1 : a > b ? 1 : 0;
    const rank = (x) => (typeof x === 'number' ? 1 : typeof x === 'string' ? 2 : 3);
    return rank(a) - rank(b);
  };
  class KeyRange { constructor(lo, hi) { this.lo = lo; this.hi = hi; } includes(k) { return cmp(this.lo, k) <= 0 && cmp(k, this.hi) <= 0; } }
  globalThis.IDBKeyRange = { bound: (lo, hi) => new KeyRange(lo, hi) };
  const dbs = new Map();
  const keyOf = (keyPath, v) => (Array.isArray(keyPath) ? keyPath.map((k) => v[k]) : v[keyPath]);
  const req = () => ({ onsuccess: null, onerror: null, result: undefined, error: null });
  const makeTx = (db) => {
    const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
    let pending = 0;
    const finish = () => { if (pending === 0) setTimeout(() => tx.oncomplete?.(), 0); };
    const run = (fn) => { const r = req(); pending++; queueMicrotask(() => { try { r.result = fn(); r.onsuccess?.({ target: r }); } catch (e) { r.error = e; r.onerror?.(e); } pending--; finish(); }); return r; };
    tx.objectStore = (name) => {
      const st = db.stores.get(name);
      return {
        get: (k) => run(() => structuredClone(st.rows.get(JSON.stringify(k)))),
        put: (v) => run(() => { st.rows.set(JSON.stringify(keyOf(st.keyPath, v)), v); }),
        delete: (k) => run(() => {
          if (k instanceof KeyRange) { for (const [kk] of [...st.rows]) if (k.includes(JSON.parse(kk))) st.rows.delete(kk); } else st.rows.delete(JSON.stringify(k));
        }),
        getAll: (k) => run(() => [...st.rows].filter(([kk]) => !k || (k instanceof KeyRange ? k.includes(JSON.parse(kk)) : kk === JSON.stringify(k))).map(([, v]) => v)),
      };
    };
    setTimeout(finish, 0);
    return tx;
  };
  globalThis.indexedDB = {
    open(name, version) {
      const r = req();
      setTimeout(() => {
        let d = dbs.get(name);
        const upgrade = !d || d.version < version;
        if (!d) { d = { version, stores: new Map() }; dbs.set(name, d); }
        r.result = {
          objectStoreNames: { contains: (n) => d.stores.has(n) },
          createObjectStore: (n, { keyPath }) => { d.stores.set(n, { keyPath, rows: new Map() }); },
          transaction: () => makeTx(d),
          close() {},
        };
        if (upgrade) { d.version = version; r.onupgradeneeded?.(); }
        r.onsuccess?.();
      }, 0);
      return r;
    },
  };
}

const store = await import('../src/store.js');
const ai = await import('../src/ai.js');
const media = await import('../src/media.js');
const paywall = await import('../src/ui/paywall.js');
const recorder = await import('../src/ui/recorder.js');
const minutesview = await import('../src/ui/minutesview.js');
const { parsePasted, parseDocxXml } = await import('../src/transcript.js');
const docx = await import('../src/docx.js');
const { S, UI } = store;
store.setMediaRemover((keys) => keys.forEach((k) => media.remove(k).catch(() => {})));

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 2000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('timed out waiting'); await wait(2); } };
const TESTER = { tier: 'tester', renewsAt: Date.now() + 3600e3, audioSecondsLeft: 2820, audioSecondsTotal: 3600, summariesLeft: 9, summariesTotal: 10 };
const recOf = (id, key = `rec-${id}`) => ({ key, mimeType: 'audio/webm', durationMs: 754000, sizeBytes: 5000, recordedAt: 1 });
const segs = (text, speakers = { S1: null }) => ({ segments: [{ speaker: 'S1', startMs: 0, text }], speakers });

/* every request the app makes, routed by path */
const requests = [];
let routes = {};
ai.setFetch(async (url, init) => {
  const path = url.replace(/^https?:\/\/[^/]+/, '');
  requests.push({ path, init });
  const key = Object.keys(routes).find((k) => path.startsWith(k));
  if (!key) throw new TypeError(`no fake route for ${path}`);
  return routes[key](path, init);
});
ai.setBlob(async () => new Blob([new Uint8Array(5000)], { type: 'audio/webm' }));
const asked = (prefix) => requests.filter((r) => r.path.startsWith(prefix)).length;

const failures = [];
async function test(name, fn) {
  try { await fn(); console.log(`  ok   ${name}`); }
  catch (e) { failures.push(name); console.log(`  FAIL ${name}\n       ${String(e?.message || e).split("\n").slice(0, 6).join("\n       ")}`); }
}
S.ai.disclosed = true; S.ai.disclosedAudio = true; S.ai.consented = true;
store.setPlanCache(TESTER);

/* ── BUG-29: archive or delete while transcribing keeps the paid transcript ── */
for (const how of ['archive', 'delete']) {
  await test(`BUG-29 ${how} while the transcription is waited on: the transcript is kept`, async () => {
    const m = store.newMeeting();
    store.setRecording(m.id, recOf(m.id));
    ai.setUpload(async () => {
      if (how === 'archive') store.archiveMeeting(m.id); else store.softDeleteMeeting(m.id);   // the user leaves it while the upload ends
      return reply(200, { ok: true, jobId: 'job_bug29' + how, allowance: TESTER });
    });
    routes = { '/v1/transcribe/': () => reply(200, { ok: true, state: 'done', transcript: segs('Paid-for words') }) };
    let toastFor = null;
    ai.setTranscribedHandler((id) => { toastFor = id; });
    await ai.transcribe(m.id);
    assert.equal(m.jobs.transcribe, null, 'the job is closed');
    assert.equal(m.transcript?.segments[0]?.text, 'Paid-for words', 'the transcript is stored on the archived / deleted meeting');
    assert.equal(m.transcript.source, 'recording');
    assert.equal(toastFor, null, 'no "delete the recording?" toast for a meeting that is not open');
    store.restoreMeeting(m.id);
    assert.equal(m.transcript?.segments[0]?.text, 'Paid-for words', 'and it is there after Restore');
  });
}
ai.setTranscribedHandler(() => {});

/* ── BUG-30: a waiting transcription is asked about until the server says it is gone ── */
await test('BUG-30 the app keeps a waiting job as long as the server does (24 h)', () => {
  assert.equal(ai.JOB_TTL_MS, 24 * 3600 * 1000);
});
await test('BUG-30 a job that finished while the app was closed for 3 h is collected', async () => {
  const m = store.newMeeting();
  store.setRecording(m.id, recOf(m.id));
  m.jobs.transcribe = { id: 'job_finishedlongago', startedAt: Date.now() - 3 * 3600e3, phase: 'wait' };
  const n = asked('/v1/transcribe/job_finishedlongago');
  routes = { '/v1/transcribe/': () => reply(200, { ok: true, state: 'done', transcript: segs('ready on the server') }) };
  ai.resumeJobs();
  await until(() => !m.jobs.transcribe);
  const sent = requests.filter((r) => r.path.startsWith('/v1/transcribe/job_finishedlongago')).slice(n).map((r) => r.init?.method || 'GET');
  assert.deepEqual(sent, ['GET', 'DELETE'], 'the server was asked once, then told to drop the text');
  assert.equal(m.transcript?.segments[0]?.text, 'ready on the server');
  assert.equal(m.lastError, null);
});
await test('BUG-30 even an old job is asked about once; "gone" becomes a clear message', async () => {
  const m = store.newMeeting();
  store.setRecording(m.id, recOf(m.id));
  m.jobs.transcribe = { id: 'job_threedaysold', startedAt: Date.now() - 3 * 86400e3, phase: 'wait' };
  routes = { '/v1/transcribe/': () => reply(404, { ok: false, code: 'bad_request', message: 'No such job.' }) };
  ai.resumeJobs();
  await until(() => !m.jobs.transcribe);
  assert.equal(asked('/v1/transcribe/job_threedaysold'), 1, 'asked, not dropped by the app clock');
  assert.equal(m.lastError?.code, 'job_gone');
  assert.equal(m.lastError.message, ai.MESSAGES.job_gone);
  assert.doesNotMatch(m.lastError.message, /No such job/);
});
await test('BUG-30 a job still "processing" a day after it started is given up', async () => {
  const m = store.newMeeting();
  store.setRecording(m.id, recOf(m.id));
  m.jobs.transcribe = { id: 'job_stuckforaday', startedAt: Date.now() - ai.JOB_TTL_MS - 1000, phase: 'wait' };
  routes = { '/v1/transcribe/': () => reply(200, { ok: true, state: 'processing' }) };
  ai.resumeJobs();
  await until(() => !m.jobs.transcribe);
  assert.equal(m.lastError?.code, 'timeout');
});

/* ── BUG-31: Record again records under a new key; an empty or crashed take keeps the old recording ── */
async function recordTake(m, chunks, { stop = true } = {}) {
  const root = new El('root', m.recording ? ['[data-saved]'] : ['[data-source]']);
  recorder.bindRecorder(root, m);
  const n = recorders.length;
  const btn = m.recording ? root.querySelector('[data-saved]').querySelector('[data-rerecord]') : root.querySelector('[data-source]').querySelector('[data-record]');
  const click = btn.fire('click');
  if (m.recording) {                       // "Record again?" → Record
    await until(() => lastOverlay()?.innerHTML.includes('Record again?'));
    await lastOverlay().querySelector('[data-ok]').fire('click');
  }
  await click;
  await until(() => recorders.length > n && recorder.isRecording());
  const rec = recorders.at(-1);
  for (let i = 0; i < chunks; i++) { rec.emit('dataavailable', { data: new Blob([new Uint8Array(1000)]) }); await wait(1); }
  if (stop) { await recorder.stopRecording(); await until(() => !recorder.isRecording()); await wait(20); }
  return rec;
}
/* what app.js does at launch with recordings no meeting points to (app.js, "recordings on disk") */
async function bootRecovery() {
  const rows = await media.orphans(S.meetings.map((x) => x.recording?.key).filter(Boolean));
  for (const row of rows) {
    const m = store.meetingById(row.meetingId);
    if (m && m.status === 'active' && !m.recording && row.sizeBytes > 0 && row.durationMs > 0) {
      store.setRecording(m.id, { key: row.key, mimeType: row.mimeType, durationMs: row.durationMs, sizeBytes: row.sizeBytes, recordedAt: row.updatedAt - row.durationMs });
    } else await media.remove(row.key);
  }
}
{
  const m = store.newMeeting();
  await test('BUG-31 a first recording is saved (the test rig works)', async () => {
    await recordTake(m, 4);
    assert.equal(m.recording?.sizeBytes, 4000);
    assert.equal((await media.blob(m.recording.key)).size, 4000);
    store.setTranscript(m.id, { source: 'recording', ...segs('old meeting, minute ten') });
  });
  await test('BUG-31 an empty "Record again" keeps the old recording', async () => {
    const old = m.recording.key;
    await recordTake(m, 0);
    assert.equal(m.recording?.key, old, 'the meeting still points at the first take');
    assert.equal((await media.blob(old))?.size, 4000, 'and its audio is still there');
    assert.equal(m.transcript?.segments[0].text, 'old meeting, minute ten');
  });
  await test('BUG-31 a crash during "Record again" keeps the old recording', async () => {
    const old = m.recording.key;
    await recordTake(m, 2, { stop: false });                // app killed two chunks in
    try {
      assert.equal((await media.blob(old))?.size, 4000, 'the old audio is untouched while the new take is written');
      await bootRecovery();
      assert.equal(m.recording.key, old);
      assert.equal((await media.blob(old))?.size, 4000, 'after the next launch the old audio still matches its transcript');
    } finally {
      await recorder.stopRecording(); await until(() => !recorder.isRecording()); await wait(20);   // tidy the rig
    }
  });
  await test('BUG-31 a saved "Record again" replaces the old take and removes its audio', async () => {
    const old = m.recording.key;
    await recordTake(m, 3);
    assert.notEqual(m.recording.key, old, 'a new key');
    assert.equal(m.recording.sizeBytes, 3000);
    assert.equal((await media.blob(m.recording.key)).size, 3000);
    await wait(20);
    assert.equal(await media.blob(old), null, 'the old take is gone once the new one is saved');
    assert.equal(m.transcript, null, 'its transcript went with it (AC-04.9)');
  });
}

/* ── BUG-53 (recorder wording): the iPhone app is "Minimalist" ── */
await test('BUG-53 microphone help names Minimalist in the iPhone app', () => {
  const m = store.newMeeting();
  UI.recorderDenied = true;
  globalThis.Capacitor = { isNativePlatform: () => true };
  try {
    const html = recorder.recorderHTML(m);
    assert.match(html, /Allow the microphone for Minimalist/);
    assert.doesNotMatch(html, /Stack’d|Stack'd/);
  } finally { delete globalThis.Capacitor; }
  assert.match(recorder.recorderHTML(m), /for this site in the browser’s address bar/, 'the web wording stays');
  UI.recorderDenied = false;
});

/* ── BUG-46: the tester plan survives a launch; an old Free answer is asked again ── */
await test('BUG-46 a tester stays a tester after the app is opened again', async () => {
  store.setPlanCache(TESTER);
  const again = await import('../src/store.js?relaunch=1');
  assert.equal(again.S.plan.tier, 'tester');
  assert.equal(paywall.aiButtonState('summarise').locked, false);
});
await test('BUG-46 a locked Summarise with an old Free answer asks the server first', async () => {
  const m = store.newMeeting();
  store.setTranscript(m.id, { source: 'pasted', ...segs('We cut travel.') });
  Object.assign(S.plan, { tier: 'free', checkedAt: Date.now() - ai.ALLOWANCE_TTL_MS - 1000 });
  routes = {
    '/v1/allowance': () => reply(200, { ok: true, allowance: TESTER }),
    '/v1/summarise': () => reply(200, { ok: true, minutes: { summary: 's', decisions: [], openQuestions: [] }, actions: [], allowance: TESTER }),
  };
  const n = asked('/v1/allowance');
  const root = new El('root', ['[data-summarise]', '[data-plan-sheet]']);
  root.querySelector('[data-summarise]').dataset.locked = '1';        // drawn locked from the old answer
  minutesview.bindSummariseCta(root, m);
  const opened = shown().length;
  await root.querySelector('[data-summarise]').fire('click');
  await until(() => !ai.isRunning(m.id, 'summarise'));
  assert.equal(asked('/v1/allowance'), n + 1, 'the allowance was asked for');
  assert.equal(S.plan.tier, 'tester');
  assert.equal(shown().length, opened, 'no plan sheet for a tester');
  assert.equal(m.minutes?.summary, 's', 'and the summary went ahead');
});
await test('BUG-46 a locked button drawn from an old Free answer refreshes it', async () => {
  Object.assign(S.plan, { tier: 'free', checkedAt: Date.now() - ai.ALLOWANCE_TTL_MS - 1000 });
  routes = { '/v1/allowance': () => reply(200, { ok: true, allowance: TESTER }) };
  const n = asked('/v1/allowance');
  assert.equal(paywall.aiButtonState('transcribe').locked, true, 'drawn from what is known');
  await until(() => S.plan.tier === 'tester');
  assert.equal(asked('/v1/allowance'), n + 1);
  paywall.aiButtonState('transcribe');
  assert.equal(asked('/v1/allowance'), n + 1, 'a fresh answer is not asked again');
});
store.setPlanCache(TESTER);

/* ── BUG-47: changing the transcript while Summarise runs ── */
const MINUTES = { ok: true, minutes: { summary: 'Budget meeting with Marco.', decisions: ['Cut travel'], openQuestions: [] }, actions: [{ title: 'Speaker 1 to send the budget deck', due: null, priority: null, excerpt: 'I will send the budget deck.' }], allowance: TESTER };
function heldSummary(answer = MINUTES) {
  let release;
  routes = { '/v1/summarise': () => new Promise((r) => { release = () => r(reply(200, answer)); }) };
  return () => release();
}
await test('BUG-47 a transcript replaced while summarising keeps the paid minutes, marked out of date', async () => {
  const m = store.newMeeting();
  store.setTranscript(m.id, { source: 'pasted', ...segs('Budget talk: I will send the budget deck.') });
  const release = heldSummary();
  const p = ai.summarise(m.id); await wait();
  await wait(2);
  store.setTranscript(m.id, { source: 'file', fileName: 'hiring.vtt', ...segs('A different meeting about hiring.', { S1: 'Ana' }) });
  release(); await p;
  assert.ok(m.minutes, 'the summary is paid for: kept');
  assert.equal(store.minutesStale(m), true, '"Transcript edited since" shows');
  assert.equal(m.jobs.summarise, null);
});
await test('BUG-47 a transcript edited while summarising shows "Transcript edited since"', async () => {
  const m = store.newMeeting();
  store.setTranscript(m.id, { source: 'pasted', segments: [{ speaker: 'S1', startMs: null, text: 'I will send the budget deck.' }, { speaker: 'S2', startMs: null, text: 'Thanks.' }], speakers: { S1: null, S2: null } });
  const release = heldSummary();
  const p = ai.summarise(m.id); await wait();
  await wait(2);
  store.renameSpeaker(m.id, 'S1', 'Marco');
  release(); await p;
  assert.equal(m.minutes?.summary, 'Budget meeting with Marco.', 'the minutes are kept');
  assert.equal(store.minutesStale(m), true, 'and marked as made from an older version');
});

/* ── BUG-49, BUG-75: Regenerate keeps action ids, skips added and deleted ones ── */
const lane = () => store.firstLane(S.currentList);
const draftFor = (a) => ({ title: a.title, listId: S.currentList, lane: lane(), due: '2026-12-31', priority: 'high', tags: [] });
await test('BUG-49 Regenerate landing while an action\'s sheet is open: Save still makes the task', async () => {
  const m = store.newMeeting();
  store.setTranscript(m.id, { source: 'pasted', ...segs('x', { S1: 'Marco' }) });
  routes = { '/v1/summarise': () => reply(200, MINUTES) };
  await ai.summarise(m.id);
  const card = m.actions[0];
  await ai.summarise(m.id);                      // Regenerate lands while the sheet for `card` is open
  assert.ok(m.actions.find((a) => a.id === card.id), 'the same action keeps its id');
  const before = S.tasks.length;
  const t = store.addActionToBoard(m.id, card.id, draftFor(card), card);
  assert.ok(t, 'Save made a task');
  assert.equal(S.tasks.length, before + 1);
  assert.equal(m.actions.find((a) => a.id === card.id)?.status, 'added');
});
await test('BUG-49 an action Regenerate dropped still becomes a task on Save', async () => {
  const m = store.newMeeting();
  store.setTranscript(m.id, { source: 'pasted', ...segs('x', { S1: 'Marco' }) });
  routes = { '/v1/summarise': () => reply(200, MINUTES) };
  await ai.summarise(m.id);
  const card = m.actions[0];
  routes = { '/v1/summarise': () => reply(200, { ...MINUTES, actions: [{ title: 'Something else entirely', due: null, priority: null, excerpt: 'other words' }] }) };
  await ai.summarise(m.id);
  assert.equal(m.actions.find((a) => a.id === card.id), undefined, 'the card is gone from the new minutes');
  const before = S.tasks.length;
  const t = store.addActionToBoard(m.id, card.id, draftFor(card), card);
  assert.ok(t, 'the task is made anyway');
  assert.equal(S.tasks.length, before + 1);
  assert.equal(t.from?.meetingId, m.id);
  const kept = m.actions.find((a) => a.id === card.id);
  assert.equal(kept?.status, 'added', 'and the meeting lists it as added');
  assert.equal(kept.taskId, t.id);
  assert.equal(store.addActionToBoard(m.id, card.id, draftFor(card), card), null, 'a second Save makes no second task');
});
await test('BUG-75 Regenerate does not bring back actions already added or deleted', async () => {
  const same = { ok: true, minutes: { summary: 's', decisions: [], openQuestions: [] }, allowance: TESTER, actions: [
    { title: 'Marco to send the deck', due: null, priority: null, excerpt: "I'll send the deck." },
    { title: 'Book the room', due: null, priority: null, excerpt: 'Can someone book the room?' },
    { title: 'Ask finance', due: null, priority: null, excerpt: 'Finance should know.' }] };
  routes = { '/v1/summarise': () => reply(200, same) };
  const m = store.newMeeting();
  store.setTranscript(m.id, { source: 'pasted', ...segs('x', { S1: 'Marco' }) });
  await ai.summarise(m.id);
  const [deck, room] = m.actions;
  store.addActionToBoard(m.id, deck.id, { ...draftFor(deck), title: 'Send the deck to Marco' }, deck);   // retitled in the sheet
  store.dismissAction(m.id, room.id);
  routes = { '/v1/summarise': () => reply(200, { ...same, actions: same.actions.map((a, i) => (i === 1 ? { ...a, title: 'book the room ' } : a)) }) };
  await ai.summarise(m.id);
  const cards = m.actions.filter((a) => a.status !== 'dismissed').map((a) => `${a.title} [${a.status}]`);
  assert.deepEqual(cards, ['Send the deck to Marco [added]', 'Ask finance [proposed]']);
});

/* ── BUG-50: Delete recording while transcribing ── */
await test('BUG-50 a meeting with a transcription running is not empty', () => {
  const m = store.newMeeting();
  m.jobs.transcribe = { id: 'job_x', startedAt: Date.now(), phase: 'wait' };
  assert.equal(store.meetingIsEmpty(m), false);
  assert.equal(store.finalizeMeeting(m.id), false, 'Back keeps it');
  assert.ok(store.meetingById(m.id));
  m.jobs.transcribe = null;
});
await test('BUG-50 Delete recording is refused while transcribing', async () => {
  const m = store.newMeeting();
  store.setRecording(m.id, recOf(m.id));
  m.jobs.transcribe = { id: 'job_y', startedAt: Date.now(), phase: 'wait' };
  const root = new El('root', ['[data-saved]']);
  recorder.bindRecorder(root, m);
  const click = root.querySelector('[data-saved]').querySelector('[data-delete-rec]').fire('click');
  await wait(5);
  const dlg = lastOverlay();
  if (dlg?.innerHTML.includes('Delete the recording?')) await dlg.querySelector('[data-ok]').fire('click');   // as the user would
  await click;
  assert.ok(m.recording, 'the recording stays');
  assert.ok(toastTexts().some((t) => /Wait for the transcription to finish/.test(t)), 'and the user is told why');
  m.jobs.transcribe = null;
});

/* ── plans hidden until they are on sale (PRD 1.7.0 decision 162) ── */
await test('decision 162 the web and Windows show no plans and no AI buttons before the launch; the iPhone always does', () => {
  const m = store.newMeeting(); store.setRecording(m.id, recOf(m.id)); store.setTranscript(m.id, { source: 'pasted', ...segs('We cut travel.') });
  const seen = () => [!!paywall.planSectionHTML(), /data-transcribe/.test(recorder.recorderHTML(m)), /data-summarise/.test(minutesview.summariseCtaHTML(m))];
  const free = { tier: 'free', renewsAt: null, audioSecondsLeft: 0, audioSecondsTotal: 0, summariesLeft: 0, summariesTotal: 0 };
  store.setPlanCache({ ...free, onSale: false }); assert.deepEqual(seen(), [false, false, false]);
  assert.match(recorder.recorderHTML(m), /data-play/, 'a recording still plays');
  store.setPlanCache({ ...free, onSale: true }); assert.deepEqual(seen(), [true, true, true]);
  store.setPlanCache(TESTER); store.forgetPlan(); assert.equal(S.plan.tier, 'free'); assert.equal(S.plan.checkedAt, 0);
  store.setPlanCache({ ...free, onSale: false });
  store.setPlanCache(TESTER); assert.deepEqual(seen(), [true, true, true], 'somebody with a plan');
  store.setPlanCache(free); assert.deepEqual(seen(), [false, false, false], 'an answer that does not say keeps the last word');
  globalThis.Capacitor = { isNativePlatform: () => true };
  try { assert.deepEqual(seen(), [true, true, true]); } finally { delete globalThis.Capacitor; }
  store.setPlanCache(TESTER);
});

/* ── BUG-76: limit hints and messages ── */
await test('BUG-76 no "1 of 0 summaries left": a used-up state', () => {
  store.setPlanCache({ ...TESTER, tier: 'plus', summariesLeft: 0, summariesTotal: 20 });
  const s = paywall.aiButtonState('summarise');
  assert.doesNotMatch(s.hint, /of 0/);
  assert.match(s.hint, /No summaries left/);
  store.setPlanCache({ ...TESTER, tier: 'plus', summariesLeft: 1, summariesTotal: 20 });
  assert.equal(paywall.aiButtonState('summarise').hint, '1 of 1 summary left');
});
await test('BUG-76 audio in hours and minutes ("7 h 50 min of 8 h")', () => {
  store.setPlanCache({ tier: 'plus', renewsAt: null, audioSecondsLeft: 7 * 3600 + 50 * 60, audioSecondsTotal: 8 * 3600, summariesLeft: 5, summariesTotal: 20 });
  assert.match(paywall.planSectionHTML(), /7 h 50 min of 8 h/);
  assert.equal(paywall.fmtHours(45 * 60), '45 min');
  assert.equal(paywall.fmtHours(3600), '1 h');
  assert.equal(paywall.fmtHours(0), '0 min');
  const m = store.newMeeting();
  store.setRecording(m.id, recOf(m.id));                                   // 12:34 → uses 13 min
  assert.match(recorder.recorderHTML(m), /uses 13 min of 7 h 50 min left/);
  store.setPlanCache({ tier: 'plus', renewsAt: null, audioSecondsLeft: 0, audioSecondsTotal: 8 * 3600, summariesLeft: 5, summariesTotal: 20 });
  const html = recorder.recorderHTML(m);
  assert.match(html, /No audio left/);
  assert.doesNotMatch(html, /uses 13 min of No/);
});
await test('BUG-76 the app says server refusals in its own words', () => {
  for (const [code, message] of [['unauthorized', 'Unknown app.'], ['unauthorized', 'Origin not allowed.'], ['bad_request', 'The service rejected the request: messages.0: bad'], ['provider_unavailable', 'The service failed. Try again in a minute.'], ['misconfigured', 'Accounts are not set up on this server.']]) {
    assert.equal(ai.errorFor({ code, message }).message, ai.MESSAGES[code], `${code}: ${message}`);
  }
  assert.equal(ai.errorFor({ code: 'too_large', message: 'This transcript is too long to summarise.' }).message, 'This transcript is too long to summarise.', 'specific server wording still wins');
});
store.setPlanCache(TESTER);

/* ── BUG-77: a Tab between name and time; a .docx with a size limit ── */
const who = (r) => r.segments.map((s) => `${r.speakers[s.speaker]}@${s.startMs}:${s.text}`);
await test('BUG-77 a Tab between a name and its time gives speakers', () => {
  assert.deepEqual(who(parsePasted('Marco Rossi\t0:03\nHello everyone.\n\nAnna Bianchi\t0:10\nHi Marco.')), ['Marco Rossi@3000:Hello everyone.', 'Anna Bianchi@10000:Hi Marco.']);
  const xml = '<w:document><w:body><w:p><w:r><w:t>Marco Rossi</w:t></w:r><w:r><w:tab/><w:t>0:03</w:t></w:r></w:p><w:p><w:r><w:t>Hello everyone.</w:t></w:r></w:p><w:p><w:r><w:t>Anna Bianchi</w:t></w:r><w:r><w:tab/><w:t>0:10</w:t></w:r></w:p><w:p><w:r><w:t>Hi Marco.</w:t></w:r></w:p></w:body></w:document>';
  assert.deepEqual(who(parsePasted(parseDocxXml(xml))), ['Marco Rossi@3000:Hello everyone.', 'Anna Bianchi@10000:Hi Marco.']);
  assert.deepEqual(who(parsePasted('Marco Rossi  0:03\nHello.')), ['Marco Rossi@3000:Hello.'], 'two spaces still work');
  assert.equal(parsePasted('Total\t12:30 today').segments.length, 1, 'a line with text after the time is not a header');
});
function zip(files) {   // minimal writer, as in check-transcript
  const enc = new TextEncoder(); const parts = []; const central = []; let offset = 0;
  const u16 = (n) => [n & 255, (n >> 8) & 255], u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  for (const [name, data, method] of files) {
    const nameB = enc.encode(name);
    const bodyB = method === 8 ? deflateRawSync(data) : data;
    const local = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(method), ...u16(0), ...u16(0), ...u32(0), ...u32(bodyB.length), ...u32(data.length), ...u16(nameB.length), ...u16(0), ...nameB]);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(method), ...u16(0), ...u16(0), ...u32(0), ...u32(bodyB.length), ...u32(data.length), ...u16(nameB.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...nameB]));
    parts.push(local, bodyB); offset += local.length + bodyB.length;
  }
  const cdStart = offset; const cd = central.reduce((n, c) => n + c.length, 0);
  const eocd = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cd), ...u32(cdStart), ...u16(0)]);
  const all = new Uint8Array(offset + cd + eocd.length); let p = 0;
  for (const b of [...parts, ...central, eocd]) { all.set(b, p); p += b.length; }
  return all.buffer;
}
await test('BUG-77 a .docx that unpacks to too much is refused', async () => {
  const limit = docx.MAX_DOCUMENT_XML_BYTES;
  assert.ok(limit >= 8 * 1024 * 1024 && limit <= 64 * 1024 * 1024, `a sensible limit (${limit})`);
  const bomb = new Uint8Array(limit + 1024).fill(0x61);                     // a few kB of zip, more than the limit unpacked
  const z = zip([['word/document.xml', bomb, 8]]);
  assert.ok(z.byteLength < 200 * 1024);
  await assert.rejects(() => docx.readDocumentXml(z), /too large/);
  const fine = zip([['word/document.xml', new TextEncoder().encode('<w:document/>'), 8]]);
  assert.equal(await docx.readDocumentXml(fine), '<w:document/>', 'a normal one still reads');
});

console.log(failures.length ? `check-fixes-meetings: ${failures.length} failing` : 'check-fixes-meetings: ok');
process.exit(failures.length ? 1 : 0);
