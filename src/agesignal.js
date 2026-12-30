/* The store's age signal (docs/prd-age-signals.md): Apple's Declared Age
   Range, through @capawesome/capacitor-age-signals (the app is iPhone-only:
   PRD 1.7.0, decision 95). On the web there is no store, and
   nothing here does anything.

   The answer is kept in memory for this run of the app and never leaves the
   phone: not to our server, not to local storage, not to a log (AC-02).
   What it decides:
   - creating an account: a store-reported adult skips the birth year, a
     minor is refused (§04, 2);
   - buying a plan: a minor is not offered Buy (§04, 3);
   - a minor whose parent has not approved the app (the latest
     significant change pending or declined) sees only the approval screen
     until the store says approved (§04, 4).

   read() is pure, so scripts/check-age.mjs checks it without a store. */

export const ADULT = 18;

/** The longest the app waits for the store, in case Apple's side stalls even
    in a build that carries the capability. After this, no answer yet: the
    birth year, as everywhere the store says nothing. */
export const ASK_TIMEOUT_MS = 10_000;
const LATE = Symbol('late');
/** The plugin's promise, or LATE when it takes longer than `ms`; what it says
    after that goes to `onLate`, so a slow answer still counts. */
const within = (promise, ms, onLate = () => {}) => new Promise((resolve, reject) => {
  let late = false;
  const t = setTimeout(() => { late = true; resolve(LATE); }, ms);
  Promise.resolve(promise).then(
    (v) => { if (late) onLate(v); else { clearTimeout(t); resolve(v); } },
    (e) => { if (!late) { clearTimeout(t); reject(e); } });
});
const takeLate = (r) => { const a = read(r); if (a) set(a); };
/** Apple says its age rules apply here (the regulated regions). Only there is
    the system sheet asked for, at launch and when the app needs the answer. */
const applies = async (p, ms) => {
  const req = await within(p.getRegulatoryRequirements(), ms).catch(() => null);
  return req !== LATE && !!req?.ageAssuranceRequired;
};

/** Does this build carry Apple's Declared Age Range capability? It is added
    by the TestFlight workflow once the owner has turned it on for the App ID
    (docs/prd-age-signals.md D-7), and the web build then says so on <html>
    (data-age-range="on", scripts/build-www.mjs). In an app without it
    Apple's request never answers: Create an account waited for ever (owner's
    test of build 30). So without it the store is not asked at all. */
const carried = () => globalThis.document?.documentElement?.dataset?.ageRange === 'on';
const plugin = () => {
  const cap = globalThis.Capacitor;
  return cap?.isNativePlatform?.() && carried() ? cap.Plugins?.AgeSignals || null : null;
};

/** The plugin's result → { age: 'adult' | 'minor', waiting } or null when the
    store has not told us (not shared, verification required, a range that
    straddles 18). */
export function read(r) {
  if (!r || (r.status && r.status !== 'SHARED') || !r.ageRange) return null;
  const { lowerBound: lo, upperBound: hi } = r.ageRange;
  const age = Number.isFinite(lo) && lo >= ADULT ? 'adult'
    : Number.isFinite(hi) && hi < ADULT ? 'minor'
    : null;
  if (!age) return null;
  const sc = r.significantChange?.status;
  return { age, waiting: age === 'minor' && (sc === 'PENDING' || sc === 'DECLINED') };
}

let answer;              // undefined: not asked yet; null: asked, no answer
let fake;                // set by useFake() only (the preview, the checks)
const listeners = new Set();

const set = (next) => {
  const was = JSON.stringify(answer ?? null);
  answer = next;
  if (JSON.stringify(next) !== was) listeners.forEach((fn) => fn(next));
  return next;
};

/** The last answer, without asking: null when there is none. */
export const current = () => answer ?? null;
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** At launch and when the app comes back (California AB 1043: on download
    and launch). The sheet only where Apple says the law applies, where the
    system shares without a prompt. */
export async function check({ timeoutMs = ASK_TIMEOUT_MS } = {}) {
  if (fake !== undefined) return set(fake);
  const p = plugin();
  if (!p) return set(null);
  try {
    if (!(await applies(p, timeoutMs))) return set(answer ?? null);
    const r = await within(p.requestAgeRange({ ageGates: [ADULT] }), timeoutMs, takeLate);
    return set(r === LATE ? answer ?? null : read(r));
  } catch { return set(answer ?? null); }
}

/** When the app needs the answer (creating an account, buying a plan): where
    Apple says its age rules apply, may show the store's prompt once (the
    store remembers the user's choice); elsewhere, no answer, so the birth
    year as before (PRD age signals §04, 2). Never longer than timeoutMs. */
export async function ask({ timeoutMs = ASK_TIMEOUT_MS } = {}) {
  if (fake !== undefined) return set(fake);
  if (answer) return answer;
  const p = plugin();
  if (!p) return set(null);
  try {
    if (!(await applies(p, timeoutMs))) return set(null);
    const r = await within(p.requestAgeRange({ ageGates: [ADULT] }), timeoutMs, takeLate);
    return set(r === LATE ? null : read(r));
  } catch { return set(null); }
}

/** The store says a minor: no account, no Buy. */
export const isMinor = () => current()?.age === 'minor';
/** The store says a minor whose parent has not approved the app yet. */
export const waiting = () => current()?.waiting === true;

/** Tests and the preview only: an answer as the store would give it, or
    undefined to go back to the store. Nothing in the app calls it. */
export function useFake(r) { fake = r === undefined ? undefined : read(r); answer = undefined; }
