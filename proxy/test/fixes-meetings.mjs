/* Server checks for the meetings fixes of the 1.7.0 deep test
   (docs/deep-test-fixes-1.7.0-plan.md): BUG-48 (allowance used by a request
   the app gave up on) and the server half of BUG-76 (the provider's own
   text in an error). Run: node test/fixes-meetings.mjs in proxy/.
   No network: globalThis.fetch is replaced, so the Anthropic SDK and the
   AssemblyAI adapter talk to the stand-ins below and nowhere else. */
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import * as summariseMod from '../src/summarise.js';
import { getUsed } from '../src/pool.js';
import { periodKey } from '../src/plans.js';

/* ── stand-ins ─────────────────────────────────────────────────────── */
const mem = new Map();
const kv = { get: async (k) => mem.get(k) ?? null, put: async (k, v) => { mem.set(k, v); }, delete: async (k) => { mem.delete(k); } };
const SUB = 'tester00000001';
const env = { APP_TOKEN: 'tok', TESTERS: SUB, POOL: kv, ANTHROPIC_API_KEY: 'test-key', STT_PROVIDER: 'assemblyai', ASSEMBLYAI_API_KEY: 'aai-test' };
const ctx = { waits: [], waitUntil(p) { this.waits.push(p); } };

/* every outgoing call lands here; a test decides the answer per host */
const outgoing = [];
let answer = {};
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  const host = new URL(url).host;
  outgoing.push({ host, url, init });
  if (!answer[host]) throw new Error(`no stand-in for ${host}`);
  return answer[host](url, init);
};
const held = () => { let release; const p = new Promise((r) => { release = r; }); return { p, release }; };
const until = async (fn, ms = 2000) => { const end = Date.now() + ms; while (!fn()) { if (Date.now() > end) throw new Error('timed out waiting'); await new Promise((r) => setTimeout(r, 2)); } };
const jsonRes = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'request-id': 'req_test' } });
const message = (out) => jsonRes(200, {
  id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', stop_reason: 'end_turn', stop_sequence: null,
  content: [{ type: 'text', text: JSON.stringify(out) }], usage: { input_tokens: 10, output_tokens: 10 },
});
const MINUTES = { summary: 'We cut travel.', decisions: ['Cut travel'], openQuestions: [], actions: [] };
const used = async () => getUsed(kv, SUB, periodKey('tester'));
const post = (path, body, headers = {}) => worker.fetch(new Request(`https://proxy.test${path}`, {
  method: 'POST', headers: { 'X-Stackd-App': 'tok', 'X-Stackd-Subscriber': SUB, ...headers }, body,
}), env, ctx);
const summariseBody = () => JSON.stringify({ transcript: { segments: [{ speaker: 'S1', startMs: 0, text: 'We cut travel.' }], speakers: { S1: 'Marco' } }, meetingDate: '2026-12-24', priorities: ['High'] });
const upload = (bytes, durationMs) => {
  const fd = new FormData();
  fd.append('audio', new Blob([new Uint8Array(bytes)], { type: 'audio/webm' }), 'rec.webm');
  fd.append('durationMs', String(durationMs));
  return post('/v1/transcribe', fd);
};

const failures = [];
async function test(name, fn) {
  try { await fn(); console.log(`  ok   ${name}`); }
  catch (e) { failures.push(name); console.log(`  FAIL ${name}\n       ${String(e?.message || e).split('\n').slice(0, 6).join('\n       ')}`); }
}

/* ── BUG-48: summarise ─────────────────────────────────────────────── */
await test('BUG-48 nothing is charged while the model is still answering (a Worker stopped then costs nothing)', async () => {
  const before = (await used()).summaries;
  const h = held();
  answer = { 'api.anthropic.com': () => h.p };
  const n = outgoing.length;
  const res = post('/v1/summarise', summariseBody(), { 'Content-Type': 'application/json' });
  await until(() => outgoing.length > n);                    // the model call is out
  await new Promise((r) => setTimeout(r, 10));
  assert.equal((await used()).summaries, before, 'no summary taken before the model answered');
  h.release(message(MINUTES));
  const r = await res;
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.minutes.summary, 'We cut travel.');
  assert.equal((await used()).summaries, before + 1, 'taken once the minutes are there');
  assert.equal(body.allowance.summariesLeft, 10 - before - 1);
});
await test('BUG-48 a used-up pool is refused before the model is called', async () => {
  const left = 10 - (await used()).summaries;
  answer = { 'api.anthropic.com': () => message(MINUTES) };
  for (let i = 0; i < left; i++) assert.equal((await post('/v1/summarise', summariseBody(), { 'Content-Type': 'application/json' })).status, 200);
  const n = outgoing.length;
  const r = await post('/v1/summarise', summariseBody(), { 'Content-Type': 'application/json' });
  assert.equal(r.status, 429);
  assert.equal((await r.json()).code, 'allowance_exhausted');
  assert.equal(outgoing.length, n, 'no model call for a refused summary');
  mem.clear();                                                 // a fresh day for the rest
});
await test('BUG-48 the whole model call, retries included, ends by the deadline', async () => {
  assert.ok(summariseMod.DEADLINE_MS <= 120_000, `deadline ${summariseMod.DEADLINE_MS}`);
  let saw = null;
  const client = { beta: { messages: { create: (body, opts) => { saw = opts?.signal; return new Promise((_, reject) => opts?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))); } } } };
  const run = summariseMod.summarise(env, { transcriptText: 'x', meetingDate: '2026-12-24', priorities: [] }, { client, deadlineMs: 30 });
  const out = await Promise.race([run.then(() => 'resolved', (e) => e), new Promise((r) => setTimeout(() => r('still waiting'), 1000))]);
  assert.ok(saw, 'the call carries a signal');
  assert.equal(out?.code, 'timeout', `got ${out?.code ?? out}`);
});
await test('BUG-48 the app waits longer than the server can take', async () => {
  const lsMem = new Map();
  globalThis.localStorage = { getItem: (k) => lsMem.get(k) ?? null, setItem: (k, v) => lsMem.set(k, String(v)), removeItem: (k) => lsMem.delete(k) };
  globalThis.document ??= { getElementById: () => null };
  globalThis.window ??= { matchMedia: () => ({ matches: false, addEventListener() {} }) };
  const app = await import('../../src/ai.js');
  assert.ok(app.REQUEST_TIMEOUT_MS >= summariseMod.DEADLINE_MS + 20_000, `app ${app.REQUEST_TIMEOUT_MS} ms, server ${summariseMod.DEADLINE_MS} ms`);
});

/* ── BUG-48: transcribe ────────────────────────────────────────────── */
await test('BUG-48 no audio minutes are taken while the recording is still going to the provider', async () => {
  const before = (await used()).audioSeconds;
  const h = held();
  answer = {
    'api.eu.assemblyai.com': (url) => (url.endsWith('/upload') ? h.p : jsonRes(200, { id: 'aai_test_1' })),
  };
  const n = outgoing.length;
  const res = upload(5000, 754000);
  await until(() => outgoing.length > n);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal((await used()).audioSeconds, before, 'nothing taken before the provider accepted (Cancel at 100 % costs nothing)');
  h.release(jsonRes(200, { upload_url: 'https://cdn.assemblyai.test/u1' }));
  const r = await res;
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.match(body.jobId, /^job_/);
  assert.equal((await used()).audioSeconds, before + 13 * 60, '12:34 is taken as 13 minutes once the provider has it');
  assert.equal(body.allowance.audioSecondsLeft, 3600 - before - 13 * 60);
});
await test('BUG-48 a recording that does not fit is refused before it is sent on', async () => {
  answer = { 'api.eu.assemblyai.com': (url) => (url.endsWith('/upload') ? jsonRes(200, { upload_url: 'https://cdn.assemblyai.test/u' }) : jsonRes(200, { id: 'aai_x' })) };
  const n = outgoing.length;
  const r = await upload(5000, 30 * 60000);                   // 13 min used of 60: 30 fits
  assert.equal(r.status, 200);
  const m = outgoing.length;
  const r2 = await upload(5000, 30 * 60000);                  // 43 used: the next 30 does not
  assert.equal(r2.status, 429);
  assert.equal((await r2.json()).code, 'allowance_exhausted');
  assert.equal(outgoing.length, m, 'the provider never saw it');
  assert.ok(m > n);
});
await test('decision 168 the recording and its text are deleted at the provider once the app has them, not before', async () => {
  mem.clear();
  answer = { 'api.eu.assemblyai.com': (url, o) => (url.endsWith('/upload') ? jsonRes(200, { upload_url: 'https://cdn.assemblyai.test/u' })
    : o?.method === 'POST' ? jsonRes(200, { id: 'aai_done' }) : o?.method === 'DELETE' ? jsonRes(500, { error: 'secret detail' })
      : jsonRes(200, { status: 'completed', text: 'Hello', utterances: [{ speaker: 'A', start: 0, text: 'Hello' }] })) };
  const { jobId } = await (await upload(5000, 60000)).json();
  const job = (method) => worker.fetch(new Request(`https://proxy.test/v1/transcribe/${jobId}`, { method, headers: { 'X-Stackd-App': 'tok', 'X-Stackd-Subscriber': SUB } }), env, ctx);
  const deleted = () => outgoing.filter((o) => o.init?.method === 'DELETE').map((o) => o.url);
  assert.equal((await (await job('GET')).json()).state, 'done');
  assert.equal((await (await job('GET')).json()).transcript.segments[0].text, 'Hello', 'an answer lost on the way can be asked again');
  assert.deepEqual(deleted(), []);
  const errs = []; const orig = console.error; console.error = (...a) => errs.push(a.join(' '));
  try { assert.equal((await job('DELETE')).status, 200, 'the provider failing is not the app\'s problem'); await Promise.all(ctx.waits); } finally { console.error = orig; }
  assert.deepEqual(deleted(), ['https://api.eu.assemblyai.com/v2/transcript/aai_done']);
  assert.deepEqual(errs, ['background remove 500'], 'the status, nothing else');
  assert.ok(![...mem.keys()].some((k) => k.startsWith('job:')), 'nothing left here');
});
await test('BUG-48 a provider that refuses the upload charges nothing', async () => {
  mem.clear();
  answer = { 'api.eu.assemblyai.com': () => jsonRes(500, { error: 'down' }) };
  const r = await upload(5000, 60000);
  assert.equal(r.status, 503);
  assert.equal((await used()).audioSeconds, 0);
});

/* ── BUG-76: the provider's reason stays in the log ─────────────────── */
await test('BUG-76 a provider rejection does not pass the provider\'s text to the app', async () => {
  answer = { 'api.anthropic.com': () => jsonRes(400, { type: 'error', error: { type: 'invalid_request_error', message: 'messages.0.content: secret provider detail' } }) };
  const errs = []; const orig = console.error; console.error = (...a) => errs.push(a.join(' '));
  let r;
  try { r = await post('/v1/summarise', summariseBody(), { 'Content-Type': 'application/json' }); } finally { console.error = orig; }
  const body = await r.json();
  assert.equal(body.code, 'bad_request');
  assert.doesNotMatch(body.message, /secret provider detail|messages\.0/);
  assert.ok(errs.some((e) => /secret provider detail/.test(e)), 'the reason is in the Worker log');
  assert.equal((await used()).summaries, 0, 'and nothing is charged');
});
await test('review: a recording that no longer fits once the provider has it is deleted there', async () => {
  mem.clear();
  const h = held(), removed = [], half = 30 * 60000; let uploads = 0, jobs = 0;
  answer = { 'api.eu.assemblyai.com': (url, init) => (init?.method === 'DELETE' ? (removed.push(url), jsonRes(200, {})) : url.endsWith('/upload') ? (++uploads === 2 ? h.p : jsonRes(200, { upload_url: 'https://cdn.assemblyai.test/u' })) : jsonRes(200, { id: `aai_race${++jobs}` })) };
  assert.equal((await upload(5000, half)).status, 200);
  const n = outgoing.length, slow = upload(5000, half);          // each of the next two fits alone
  await until(() => outgoing.length > n);
  assert.equal((await upload(5000, half)).status, 200, 'a quicker one overtakes it');
  h.release(jsonRes(200, { upload_url: 'https://cdn.assemblyai.test/u' }));
  assert.equal((await slow).status, 429);
  await until(() => removed.length);
  assert.equal(removed.length, 1); assert.match(removed[0], /\/transcript\/aai_race3$/, 'the one that came late, not the one that counts');
});

console.log(failures.length ? `proxy fixes-meetings: ${failures.length} failing` : 'proxy fixes-meetings: ok');
process.exit(failures.length ? 1 : 0);
