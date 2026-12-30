# Stack'd proxy

A Cloudflare Worker, the only thing in Stack'd that spends money
(`docs/architecture.md` §18–§20, `docs/prd-meetings.md` US-09). The app
sends it a transcript or a recording; it checks who is asking and what
their plan allows, calls the provider, charges the allowance, and returns
the result. It keeps no audio, transcript or minutes.

## Endpoints

Every request carries `X-Stackd-App: <app token>` and
`X-Stackd-Subscriber: <subscriber id>`. Answers are JSON:
`{ ok: true, …, allowance }` or `{ ok: false, code, message }`.

| Method, path | Body | Returns |
|---|---|---|
| `GET /v1/allowance` | — | the plan and this period's remaining audio seconds and summaries |
| `POST /v1/summarise` | `{ transcript: { segments, speakers }, meetingDate: 'YYYY-MM-DD', priorities: ['High', …] }` | `{ minutes: { summary, decisions, openQuestions }, actions: [{ title, due, priority, excerpt }] }` |
| `POST /v1/transcribe` | multipart: `audio` (≤ 40 MB, the recording), `durationMs` | `{ jobId }` once the provider accepted the upload; audio minutes (rounded up) are reserved |
| `GET /v1/transcribe/:id` | — | `{ state: 'queued' \| 'processing' }`, or `{ state: 'done', transcript: { segments, speakers } }`; on failure the error code with `state: 'error'` and the reservation released; `too_quiet` when no speech was found |
| `DELETE /v1/transcribe/:id` | — | the app has the transcript: our copy goes, and the recording and the text at the provider; 409 while the job runs |
| `POST /v1/rc-webhook` | RevenueCat event (its own `Authorization` value) | drops that subscriber's cached entitlement; 204 |

Error codes (`code`): `unauthorized`, `bad_request`, `plan_required`,
`allowance_exhausted` (with `resetsAt`), `too_large`, `refused`,
`provider_unavailable`, `bad_output`, `misconfigured`, `not_implemented`.

## Plans and pools

`src/plans.js` holds the tier limits from the PRD (Plus 8 h / 20, Pro 16 h /
50, Max 24 h / 100 per month; testers 60 min / 10 per day). Pools are
counters in KV keyed by subscriber id and period; a summary is charged
when it succeeds, audio minutes are reserved before the provider call and
released on failure. KV writes are not transactional: two requests racing
on the last unit of a pool can both pass. Accepted at this scale (the cost
is one extra summary), noted here so nobody is surprised.

Entitlement, in order: subscriber ids listed in the `TESTERS` secret get
the tester tier; then RevenueCat's subscriber record (`GET
/v1/subscribers/{id}` with the secret key, cached in KV for five minutes,
dropped by the webhook on any event for that subscriber) gives the highest
active paid entitlement (`plus` / `pro` / `max`) and its expiry as the
renewal date; everyone else is `free`. Without `RC_SECRET_KEY` set, only
testers get an allowance.

## Secrets and setup (once)

```bash
cd proxy
npm ci
npx wrangler login
npx wrangler kv namespace create POOL      # paste the id into wrangler.toml
npx wrangler secret put ANTHROPIC_API_KEY  # the Anthropic key for the minutes (a workspace-scoped Console key)
npx wrangler secret put ANTHROPIC_WORKSPACE_ID  # only for a user-level key not scoped to a workspace: the workspace id (wrkspc_…)
npx wrangler secret put ASSEMBLYAI_API_KEY # the speech-to-text key (STT_PROVIDER in wrangler.toml)
npx wrangler secret put APP_TOKEN          # any long random string; the same value goes into src/store.js APP_TOKEN
npx wrangler secret put RC_SECRET_KEY      # RevenueCat › Project › API keys › secret key (sk_…)
npx wrangler secret put RC_WEBHOOK_AUTH    # any long random string; paste the same into RevenueCat › Integrations › Webhooks › Authorization header
npx wrangler deploy
```

Testers: their subscriber ids (Settings › Meetings & AI › Subscriber id,
with a Copy button), comma-separated, are the Worker secret `TESTERS`
(Cloudflare dashboard › Workers › stackd-proxy › Settings › Variables and
Secrets › Add › Secret, or `npx wrangler secret put TESTERS`). Never put
them in `wrangler.toml`: the repository is public, and an id there gives
anyone the tester plan. A secret takes effect at once, with no redeploy.

The GitHub workflow (`.github/workflows/proxy.yml`, manual) runs the tests
and `wrangler deploy` with `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` from the repository secrets; it never touches the
Worker secrets above.

### The store reviewers' account

Apple's and Microsoft's reviewers cannot receive an emailed code, so one
address signs in with a fixed one (`src/auth/review.js`). In the dashboard,
Settings › Variables and Secrets, add two **secrets**:

- `REVIEW_EMAIL`: an address at our own domain with no mailbox. No email is
  ever sent to it.
- `REVIEW_CODE`: six digits, a new one for each review.

Put both only in the stores' review notes, never in this repository. When the
review is over, delete `REVIEW_CODE`: nobody can sign in with that address and
its open sessions end. Leave `REVIEW_EMAIL` where it is: with it the daily
clean-up signs out what is left of a review. The account has the tester
allowance.

### Are plans on sale?

`PLANS_ON_SALE` in `wrangler.toml`: "0" until the iPhone app is on the App
Store, then "1". While it is "0", the web and the Windows app show no plans and
no AI buttons, except to testers and subscribers.

## Local run

```bash
npm run dev
```

reads secrets from a `.dev.vars` file (git-ignored):

```
ANTHROPIC_API_KEY=sk-ant-…
ASSEMBLYAI_API_KEY=…
APP_TOKEN=dev-token
RC_SECRET_KEY=sk_…          # optional: without it only TESTERS get an allowance
RC_WEBHOOK_AUTH=dev-hook
```

and the app's Settings › Meetings & AI › Developer field points at
`http://localhost:8787`.

## RevenueCat setup (once, in its dashboard)

One project with the iOS app (Stack'd Minimalist is iPhone-only); products `plus_monthly`,
`pro_monthly`, `max_monthly` imported from the stores; entitlements `plus`,
`pro`, `max`, each attached to its product; one offering (current) with
three packages identified `plus`, `pro`, `max`; the webhook pointed at
`https://<worker>/v1/rc-webhook` with the `RC_WEBHOOK_AUTH` value as its
Authorization header. The two public SDK keys go into `src/purchases.js`
(`RC_KEYS`).

## Benchmark (PRD-meetings Q15)

`npm run benchmark` runs every `benchmark/transcripts/*.txt` (pasted-shape
transcripts, git-ignored) through the small and the mid model tier and
writes `benchmark/out/<name>.A.json` and `.B.json` with the model names
hidden in `benchmark/out/key.json`, so they can be rated blind on: actions
found vs missed, actions invented, summary accuracy. The winner goes into
`SUMMARY_MODEL`. Needs `ANTHROPIC_API_KEY` in the environment.

## STT benchmark (PRD-meetings Q13)

`benchmark/stt.mjs` runs every `benchmark/recordings/*` (git-ignored; the
architecture asks for a headset recording, a phone-on-table one and one
with two speakers overlapping) through the provider named by
`STT_PROVIDER` and writes `out/<name>.<provider>.txt` plus a log. Adding a
provider is one file in `src/stt/` with `start(blob, mimeType)` and
`poll(id)`, registered in `src/stt/index.js`.

## Tests

`npm test` covers `plans.js` (limits, periods), `pool.js` (reserve, charge,
release on an in-memory KV) and `schema.js` (validation, date and priority
rules). No network.

## Accounts and sync (1.6.0)

`/v1/auth/*`, `/v1/account*` and `/v1/sync*` (docs/architecture.md §30, §45)
answer `503 misconfigured` until the database, the two peppers, the
document versions and a mail provider are set; the routes above are not
affected. Setup is listed at the top of `wrangler.toml`. Mail goes through
Brevo (`src/mail/index.js`): the secret `BREVO_API_KEY` and the `MAIL_FROM`
sender, an address at stackdplatform.com, whose domain Brevo has checked
(SPF, DKIM, DMARC). `test/mail.mjs` checks the request without sending. Tests:
`npm test` runs `test/accounts.mjs` on `node:sqlite` with the real SQL.

Local run of sign-in and sync, with a local database and the mail stub:

```bash
npx wrangler d1 migrations apply DB --local --config wrangler.dev.toml
npx wrangler dev --config wrangler.dev.toml --port 8787 --ip 127.0.0.1
```

The sign-in code is at `http://localhost:8787/v1/dev/mail?to=<email>`
(localhost and `DEV_MAIL=1` only). Never deploy `wrangler.dev.toml`.
