/* Stack'd Meetings proxy — Cloudflare Worker (docs/architecture.md §20).
   Routes, CORS, the app-token check, then entitlement → pool → provider.
   Keeps nothing but the counters. */

import { allowance, periodKey, isTier } from './plans.js';
import { getUsed, reserve, release } from './pool.js';
import { resolve, webhook } from './entitlement.js';
import { summarise, SummariseError } from './summarise.js';
import { toModelText, isTranscript } from './transcript.js';
import { provider } from './stt/index.js';
import { createJob, getJob, updateJob, deleteJob } from './jobs.js';
import { AuthError, clock, later } from './auth/http.js';
import { identify, carried, clearCookie } from './auth/sessions.js';
import { secretsReady } from './auth/crypto.js';
import { mailReady, devLastMessage } from './mail/index.js';
import { authRoute } from './auth/routes.js';
import { accountRoute } from './account.js';
import { syncRoute } from './sync.js';
import { spacesRoute } from './spaces.js';
import { retention } from './retention.js';

const SUB_ID = /^[a-z0-9]{8,64}$/;
const MAX_TRANSCRIPT_CHARS = 300_000;
const MAX_AUDIO_BYTES = 40 * 1024 * 1024;
const MAX_AUDIO_MS = 31 * 60 * 1000;          // the app caps at 30:00; a little slack
const JOB_ID = /^job_[a-z0-9]{6,40}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const origins = (env) => String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const h = {
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Stackd-App, X-Stackd-Subscriber, X-Stackd-Client, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
  /* the shells and curl send no Origin; the web app's must be on the list.
     Credentials let the web app's session cookie travel (1.6.0). */
  if (origin && origins(env).includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Credentials'] = 'true';
  }
  return h;
}

const ACCOUNT_ROUTE = /^\/v1\/(auth\/|account(\/|$)|sync(\/|$)|spaces(\/|$)|invites\/)/;

/** Accounts need the database, both peppers, the document versions and mail. */
const accountsReady = (env) => !!env.DB && secretsReady(env) && !!env.TERMS_VERSION && !!env.PRIVACY_VERSION && mailReady(env);

const json = (body, status, headers) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
});
const fail = (code, message, status, headers, extra = {}) => json({ ok: false, code, message, ...extra }, status, headers);

export default {
  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname === '/v1/health') return json({ ok: true }, 200, cors);
    /* local development of sign-in: read the stub's last message (never deployed: needs DEV_MAIL and localhost) */
    if (url.pathname === '/v1/dev/mail' && env.DEV_MAIL === '1' && ['localhost', '127.0.0.1'].includes(url.hostname) && env.MAIL_PROVIDER === 'stub') {
      return json({ ok: true, message: devLastMessage(env, String(url.searchParams.get('to') || '').toLowerCase()) }, 200, cors);
    }
    /* RevenueCat's webhook carries its own Authorization value, not the app token */
    if (request.method === 'POST' && url.pathname === '/v1/rc-webhook') {
      const { status } = await webhook(request, env);
      return new Response(null, { status });
    }
    if (request.headers.get('Origin') && !cors['Access-Control-Allow-Origin']) return fail('unauthorized', 'Origin not allowed.', 403, cors);

    if (!env.APP_TOKEN || request.headers.get('X-Stackd-App') !== env.APP_TOKEN) return fail('unauthorized', 'Unknown app.', 401, cors);

    /* Who is asking (architecture §30): a session when the request carries
       one, else the anonymous subscriber id of 1.5.0. A session ignores
       X-Stackd-Subscriber for identity (AC-08.3). */
    const now = clock(env);
    const isAccountRoute = ACCOUNT_ROUTE.test(url.pathname);
    let ident;
    try {
      if (isAccountRoute && !accountsReady(env)) throw new AuthError('misconfigured', 'Accounts are not set up on this server.', 503);
      /* asking for a code and signing in need no session: a browser that still
         carries a dead one must be able to start again (1.7.0 review) */
      const c = { later: (p) => later(ctx, p) };
      if (url.pathname.startsWith('/v1/auth/')) return await authRoute(request, env, c, { path: url.pathname, method: request.method, now, cors });
      ident = await identify(request, env, now);
      /* a cookie travels by itself, so a request carrying one must say where it comes from */
      if (ident.kind === 'account' && ident.via === 'cookie' && !cors['Access-Control-Allow-Origin']) {
        throw new AuthError('unauthorized', 'Origin required.', 403);
      }
      if (isAccountRoute) {
        const route = { path: url.pathname, method: request.method, ident, now, cors };
        if (url.pathname.startsWith('/v1/account')) return await accountRoute(request, env, c, route);
        if (url.pathname.startsWith('/v1/spaces') || url.pathname.startsWith('/v1/invites/')) return await spacesRoute(request, env, c, route);
        return await syncRoute(request, env, c, route);
      }
    } catch (e) {
      if (e instanceof AuthError) {
        /* a browser cannot drop its cookie itself (HttpOnly): a session that is over takes it along */
        const over = e.code === 'signed_out' && carried(request)?.via === 'cookie';
        return fail(e.code, e.message, e.status, over ? { ...cors, 'Set-Cookie': clearCookie() } : cors, e.extra);
      }
      console.error('unhandled', e?.stack || e);
      return fail('provider_unavailable', 'Something went wrong. Try again.', 500, cors);
    }

    const sub = ident.kind === 'account' ? ident.userId : request.headers.get('X-Stackd-Subscriber') || '';
    if (!SUB_ID.test(sub)) return fail('bad_request', 'Missing subscriber id.', 400, cors);
    /* An account's plan and counters are reached with its session only. The
       app always sends the device's own id here, never the account's, so an
       account id without a session is someone else's (security review of
       2026-11-16, docs/qa-report.md). */
    if (ident.kind === 'anon' && env.DB) {
      let taken;
      try { taken = await env.DB.prepare('SELECT 1 FROM users WHERE id = ?').bind(sub).first(); }
      catch (e) { console.error('unhandled', e?.stack || e); return fail('provider_unavailable', 'Something went wrong. Try again.', 500, cors); }
      if (taken) return fail('signed_out', 'Sign in to use this plan.', 401, cors);
    }
    /* an account the owner flagged as tester in the database counts as if its
       id were on the TESTERS list, so no tester's email is in this repository (AC-08.6) */
    if (ident.kind === 'account' && ident.tester) env = { ...env, TESTERS: `${env.TESTERS || ''},${sub}` };
    /* the device ids linked at sign-in: this period's usage under them still counts (AC-08.2) */
    if (ident.kind === 'account') {
      const { results } = await env.DB.prepare('SELECT subscriber_id FROM legacy_ids WHERE user_id = ?').bind(sub).all();
      env = { ...env, LEGACY_IDS: results.map((r) => r.subscriber_id) };
    }

    try {
      if (request.method === 'GET' && url.pathname === '/v1/allowance') return await handleAllowance(env, sub, cors);
      if (request.method === 'POST' && url.pathname === '/v1/summarise') return await handleSummarise(request, env, sub, cors);
      if (request.method === 'POST' && url.pathname === '/v1/transcribe') return await handleTranscribe(request, env, sub, cors, ctx);
      const poll = /^\/v1\/transcribe\/([^/]+)$/.exec(url.pathname);
      if (request.method === 'GET' && poll) return await handlePoll(decodeURIComponent(poll[1]), env, sub, cors);
      if (request.method === 'DELETE' && poll) return await handleForget(decodeURIComponent(poll[1]), env, sub, cors, ctx);
      return fail('bad_request', 'No such route.', 404, cors);
    } catch (e) {
      if (e instanceof SummariseError) return fail(e.code, e.message, e.status, cors);
      console.error('unhandled', e?.stack || e);
      return fail('provider_unavailable', 'Something went wrong. Try again.', 500, cors);
    }
  },

  /* the daily clean-up ([triggers] in wrangler.toml) */
  async scheduled(event, env, ctx) {
    ctx.waitUntil(retention(env, event?.scheduledTime || Date.now()));
  },
};

async function currentAllowance(env, sub) {
  const ent = await resolve(env, sub);
  const tier = isTier(ent.tier) ? ent.tier : 'free';
  const key = periodKey(tier, ent.renewsAt);
  const used = tier === 'free' ? { audioSeconds: 0, summaries: 0 } : await getUsed(env.POOL, sub, key, env.LEGACY_IDS);
  return { ent: { ...ent, tier }, key, allowance: allowance(tier, used, ent.renewsAt) };
}

async function handleAllowance(env, sub, cors) {
  const { allowance: a } = await currentAllowance(env, sub);
  /* are plans on sale yet (PRD 1.7.0 decision 162)? Until then the web and the
     Windows app show no plans and no AI buttons to somebody without one. */
  return json({ ok: true, allowance: { ...a, onSale: env.PLANS_ON_SALE === '1' } }, 200, cors);
}

async function handleSummarise(request, env, sub, cors) {
  let body;
  try { body = await request.json(); } catch { return fail('bad_request', 'The request body is not JSON.', 400, cors); }
  const { transcript, meetingDate, priorities } = body || {};
  if (!isTranscript(transcript) || !transcript.segments.length) return fail('bad_request', 'A transcript is required.', 400, cors);
  if (typeof meetingDate !== 'string' || !ISO_DATE.test(meetingDate)) return fail('bad_request', 'meetingDate must be YYYY-MM-DD.', 400, cors);
  const names = Array.isArray(priorities) ? priorities.map((p) => String(p).trim()).filter(Boolean).slice(0, 12) : [];
  const transcriptText = toModelText(transcript);
  if (!transcriptText.trim()) return fail('bad_request', 'The transcript is empty.', 400, cors);
  if (transcriptText.length > MAX_TRANSCRIPT_CHARS) return fail('too_large', 'This transcript is too long to summarise.', 413, cors);

  const { ent, key, allowance: before } = await currentAllowance(env, sub);
  if (ent.tier === 'free') return fail('plan_required', 'Summarising needs a plan.', 403, cors, { allowance: before });
  const exhausted = () => fail('allowance_exhausted', "You've used this period's summaries.", 429, cors, { resetsAt: before.renewsAt, allowance: before });
  /* 1.7.0 (BUG-48): the summary is taken from the pool only once the model has
     answered. A Worker stopped mid-call (the app gave up, the connection
     dropped) has then taken nothing, and a failed step is never charged
     (AC-09.3) with no give-back to miss. A used-up pool is refused first. */
  if (before.summariesLeft < 1) return exhausted();
  const out = await summarise(env, { transcriptText, meetingDate, priorities: names });
  const r = await reserve(env.POOL, sub, key, ent.tier, { summaries: 1 }, env.LEGACY_IDS);
  if (!r.ok) return exhausted();                              // used up meanwhile, by another request
  return json({ ok: true, minutes: out.minutes, actions: out.actions, model: out.model, allowance: allowance(ent.tier, r.used, ent.renewsAt) }, 200, cors);
}

/* ── Transcription (PRD-meetings US-05, AC-09.3) ─────────────────────── */

async function handleTranscribe(request, env, sub, cors, ctx) {
  let form;
  try { form = await request.formData(); } catch { return fail('bad_request', 'Send the recording as multipart form data.', 400, cors); }
  const audio = form.get('audio');
  const durationMs = Number(form.get('durationMs'));
  if (!audio || typeof audio === 'string' || !audio.size) return fail('bad_request', 'A recording is required.', 400, cors);
  if (!Number.isFinite(durationMs) || durationMs <= 0 || durationMs > MAX_AUDIO_MS) return fail('bad_request', 'durationMs must be the recording length in milliseconds.', 400, cors);
  if (audio.size > MAX_AUDIO_BYTES) return fail('too_large', 'This recording is too large to transcribe.', 413, cors);

  const { ent, key, allowance: before } = await currentAllowance(env, sub);
  if (ent.tier === 'free') return fail('plan_required', 'Transcribing needs a plan.', 403, cors, { allowance: before });
  const reservedSeconds = Math.ceil(durationMs / 60000) * 60;     // charged by the minute, rounded up
  const exhausted = () => fail('allowance_exhausted', "You've used this period's audio minutes.", 429, cors, { resetsAt: before.renewsAt, allowance: before });
  /* 1.7.0 (BUG-48): the minutes are taken only once the provider has the
     recording: Cancel at "Uploading 100 %" stops the Worker while it hands
     the audio on, and then nothing was taken. One that does not fit is
     refused before it is sent on. */
  if (before.audioSecondsLeft < reservedSeconds) return exhausted();

  let p, providerId;
  try {
    p = provider(env);
    providerId = await p.start(audio, audio.type || 'application/octet-stream');
  } catch (e) {
    console.error('transcribe start', e?.message || e);
    return fail(/not set/.test(String(e?.message)) ? 'misconfigured' : 'provider_unavailable', 'The transcription service is unavailable. Try again in a minute.', 503, cors);
  }
  const r = await reserve(env.POOL, sub, key, ent.tier, { audioSeconds: reservedSeconds }, env.LEGACY_IDS);
  if (!r.ok) {                                                // used up meanwhile, by another request: nobody will ask for this recording
    later(ctx, (async () => p.remove(providerId))());
    return exhausted();
  }
  const job = await createJob(env.POOL, { subscriberId: sub, tier: ent.tier, periodKey: key, reservedSeconds, providerName: p.name, providerId });
  return json({ ok: true, jobId: job.id, allowance: allowance(ent.tier, r.used, ent.renewsAt) }, 200, cors);
}

/** The app has the answer: the transcript goes here, and the recording and the
    text at the provider (PRD 1.7.0 decision 168). Not sooner: a poll that
    reads a stale row would ask the provider for something it has deleted. */
async function handleForget(jobId, env, sub, cors, ctx) {
  if (!JOB_ID.test(jobId)) return fail('bad_request', 'No such job.', 404, cors);
  const job = await getJob(env.POOL, jobId);
  if (!job || job.subscriberId !== sub) return fail('bad_request', 'No such job.', 404, cors);
  if (job.state !== 'done' && job.state !== 'error') return fail('bad_request', 'This job is not finished.', 409, cors);
  await deleteJob(env.POOL, jobId);
  later(ctx, (async () => provider(env).remove(job.providerId))());   // a failure is logged, by status only
  return json({ ok: true }, 200, cors);
}

async function handlePoll(jobId, env, sub, cors) {
  if (!JOB_ID.test(jobId)) return fail('bad_request', 'No such job.', 404, cors);
  const job = await getJob(env.POOL, jobId);
  if (!job || job.subscriberId !== sub) return fail('bad_request', 'No such job.', 404, cors);
  if (job.state === 'done') return json({ ok: true, state: 'done', transcript: job.result }, 200, cors);
  if (job.state === 'error') return fail(job.code || 'provider_unavailable', job.message || 'Transcription failed.', job.code === 'too_quiet' ? 422 : 502, cors, { state: 'error' });
  let r;
  try { r = await provider(env).poll(job.providerId); }
  catch (e) { console.error('transcribe poll', e?.message || e); return json({ ok: true, state: 'processing' }, 200, cors); }   // a transient provider error: keep waiting
  if (r.state === 'done') {
    const empty = !r.segments?.length;
    if (empty) {
      await release(env.POOL, sub, job.periodKey, { audioSeconds: job.reservedSeconds });
      await updateJob(env.POOL, { ...job, state: 'error', code: 'too_quiet', message: 'No speech was found in the recording.' });
      return fail('too_quiet', 'No speech was found in the recording.', 422, cors, { state: 'error' });
    }
    const result = { segments: r.segments, speakers: r.speakers || {} };
    await updateJob(env.POOL, { ...job, state: 'done', result });
    const { ent } = await currentAllowance(env, sub);
    return json({ ok: true, state: 'done', transcript: result, allowance: allowance(ent.tier, await getUsed(env.POOL, sub, job.periodKey, env.LEGACY_IDS), ent.renewsAt) }, 200, cors);
  }
  if (r.state === 'error') {
    await release(env.POOL, sub, job.periodKey, { audioSeconds: job.reservedSeconds });   // a failed step is not charged
    const code = r.code === 'too_quiet' ? 'too_quiet' : 'provider_unavailable';
    const message = code === 'too_quiet' ? 'The recording was too quiet to transcribe.' : 'Transcription failed. Try again.';
    await updateJob(env.POOL, { ...job, state: 'error', code, message });
    return fail(code, message, code === 'too_quiet' ? 422 : 502, cors, { state: 'error' });
  }
  if (job.state !== r.state) await updateJob(env.POOL, { ...job, state: r.state });
  return json({ ok: true, state: r.state }, 200, cors);
}
