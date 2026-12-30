/* Checks for the store age signal (docs/prd-age-signals.md, AC-02, AC-08) —
   `npm run check`: how each store answer is read, what each platform asks
   and when, that nothing is stored or sent, and the web doing nothing. */
import assert from 'node:assert/strict';

const age = await import('../src/agesignal.js');
const { read } = age;

/* reading (§04): ranges, gates, and everything that is no answer. The app is
   iPhone-only (PRD 1.7.0, decision 95); read() keeps reading every shape the
   plugin can return. */
assert.deepEqual(read({ status: 'SHARED', ageRange: { lowerBound: 18, ageRangeSource: 'TIER_C' } }), { age: 'adult', waiting: false }, 'Play 18+');
assert.deepEqual(read({ ageRange: { lowerBound: 18 } }), { age: 'adult', waiting: false }, 'a result without a status');
assert.deepEqual(read({ status: 'SHARED', ageRange: { lowerBound: 13, upperBound: 15 } }), { age: 'minor', waiting: false }, 'Play 13-15');
assert.deepEqual(read({ status: 'SHARED', ageRange: { upperBound: 17 } }), { age: 'minor', waiting: false }, 'iOS under the 18 gate');
assert.deepEqual(read({ status: 'SHARED', ageRange: { lowerBound: 16, upperBound: 17 }, significantChange: { status: 'PENDING' } }), { age: 'minor', waiting: true }, 'parent has not approved');
assert.deepEqual(read({ status: 'SHARED', ageRange: { lowerBound: 0, upperBound: 12 }, significantChange: { status: 'DECLINED' } }), { age: 'minor', waiting: true }, 'parent declined');
assert.deepEqual(read({ status: 'SHARED', ageRange: { lowerBound: 13, upperBound: 15 }, significantChange: { status: 'APPROVED', approvalDate: '2026-12-01T00:00:00.000Z' } }), { age: 'minor', waiting: false }, 'parent approved');
assert.deepEqual(read({ status: 'SHARED', ageRange: { lowerBound: 18 }, significantChange: { status: 'PENDING' } }), { age: 'adult', waiting: false }, 'an adult never waits');
for (const [r, why] of [
  [null, 'no result'],
  [{ status: 'NOT_SHARED' }, 'not shared'],
  [{ status: 'VERIFICATION_REQUIRED' }, 'verification required'],
  [{ status: 'UNSPECIFIED', ageRange: { lowerBound: 18 } }, 'unspecified counts as not shared'],
  [{ status: 'SHARED' }, 'shared without a range'],
  [{ status: 'SHARED', ageRange: { ageRangeSource: 'TIER_A' } }, 'a range without bounds'],
  [{ status: 'SHARED', ageRange: { lowerBound: 16 } }, 'straddles 18'],
]) assert.equal(read(r), null, why);

/* a fake store, the way the plugin answers on iOS */
const calls = [];
let next = {};
const plugin = {
  getRegulatoryRequirements: async () => { calls.push('getRegulatoryRequirements'); return next.req; },
  requestAgeRange: async (o) => { calls.push(`requestAgeRange ${JSON.stringify(o)}`); if (next.err) throw next.err; return next.request; },
};
let os = 'ios';
/* a build that carries Apple's capability: scripts/build-www.mjs marks <html> */
const html = { dataset: { ageRange: 'on' } };
globalThis.document = { documentElement: html };
globalThis.Capacitor = { isNativePlatform: () => os !== 'web', getPlatform: () => os, Plugins: { AgeSignals: plugin } };
const fresh = () => { age.useFake(undefined); calls.length = 0; };

/* at launch: the sheet only where Apple says the law applies */
fresh(); next = { req: { ageAssuranceRequired: false, regulatoryFeatures: [] } };
assert.equal(await age.check(), null);
assert.deepEqual(calls, ['getRegulatoryRequirements'], 'no sheet outside the regulated regions');
fresh(); next = { req: { ageAssuranceRequired: true, regulatoryFeatures: ['DECLARED_AGE_RANGE_REQUIRED'] }, request: { status: 'SHARED', ageRange: { upperBound: 17 } } };
assert.deepEqual(await age.check(), { age: 'minor', waiting: false });
assert.deepEqual(calls, ['getRegulatoryRequirements', 'requestAgeRange {"ageGates":[18]}']);
fresh(); next = { req: { ageAssuranceRequired: true, regulatoryFeatures: ['DECLARED_AGE_RANGE_REQUIRED'] }, request: { status: 'NOT_SHARED' } };
assert.equal(await age.ask(), null, 'a declined sheet is no answer');

/* a minor whose parent has not approved yet waits; the next check (the app comes back) lets the app open, and says so */
const REGULATED = { ageAssuranceRequired: true, regulatoryFeatures: ['DECLARED_AGE_RANGE_REQUIRED'] };
fresh(); next = { req: REGULATED, request: { status: 'SHARED', ageRange: { lowerBound: 13, upperBound: 15 }, significantChange: { status: 'PENDING' } } };
assert.deepEqual(await age.check(), { age: 'minor', waiting: true });
assert.equal(age.waiting(), true); assert.equal(age.isMinor(), true);
let told = null;
const off = age.onChange((a) => { told = a; });
next.request = { status: 'SHARED', ageRange: { lowerBound: 13, upperBound: 15 }, significantChange: { status: 'APPROVED' } };
await age.check();
assert.equal(age.waiting(), false); assert.deepEqual(told, { age: 'minor', waiting: false });
off();

/* when needed, where Apple's age rules apply: may prompt, with the 18 gate; an answer is not asked again */
fresh(); next = { req: REGULATED, request: { status: 'SHARED', ageRange: { lowerBound: 18 } } };
assert.deepEqual(await age.ask(), { age: 'adult', waiting: false });
await age.ask();
assert.deepEqual(calls, ['getRegulatoryRequirements', 'requestAgeRange {"ageGates":[18]}']);

/* elsewhere, no sheet and no answer: the birth year (owner's test of build 30, where the request never answered) */
fresh(); next = { req: { ageAssuranceRequired: false, regulatoryFeatures: [] }, request: { status: 'SHARED', ageRange: { lowerBound: 18 } } };
assert.equal(await age.ask(), null);
assert.deepEqual(calls, ['getRegulatoryRequirements'], 'no sheet outside the regulated regions');

/* a store that never answers is no answer, within the time limit */
const realReq = plugin.requestAgeRange, realRegs = plugin.getRegulatoryRequirements;
plugin.requestAgeRange = () => new Promise(() => {});
fresh(); next = { req: REGULATED };
let t0 = Date.now();
assert.equal(await age.ask({ timeoutMs: 40 }), null, 'a request that never answers');
assert.ok(Date.now() - t0 < 1000, 'and it does not wait long');
plugin.getRegulatoryRequirements = () => new Promise(() => {});
fresh(); t0 = Date.now();
assert.equal(await age.ask({ timeoutMs: 40 }), null, 'a region question that never answers');
assert.equal(await age.check({ timeoutMs: 40 }), null);
assert.ok(Date.now() - t0 < 1000);
plugin.requestAgeRange = realReq; plugin.getRegulatoryRequirements = realRegs;

/* a failing store is no answer, never an error */
fresh(); next = { req: REGULATED, err: new Error('API_NOT_AVAILABLE') };
assert.equal(await age.ask(), null);
fresh(); next = { req: REGULATED, err: new Error('API_NOT_AVAILABLE') };
assert.equal(await age.check(), null);
fresh(); plugin.getRegulatoryRequirements = async () => { throw new Error('NOT_SUPPORTED'); };
assert.equal(await age.check(), null, 'no answer about the region: no sheet, no answer');

/* slow is not lost: what the store says after the limit still counts */
let answerNow;
plugin.getRegulatoryRequirements = async () => REGULATED;
plugin.requestAgeRange = () => new Promise((r) => { answerNow = r; });
fresh();
assert.equal(await age.ask({ timeoutMs: 20 }), null, 'no answer within the limit');
answerNow({ status: 'SHARED', ageRange: { upperBound: 17 } });
await new Promise((r) => setTimeout(r, 5));
assert.equal(age.isMinor(), true, 'a minor told late is still a minor');

/* a build without the capability never asks Apple, whatever Apple would do:
   its request never answers there (owner's test of build 30) */
plugin.getRegulatoryRequirements = () => { calls.push('getRegulatoryRequirements'); return new Promise(() => {}); };
plugin.requestAgeRange = () => { calls.push('requestAgeRange'); return new Promise(() => {}); };
for (const mark of [undefined, 'off', '']) {
  html.dataset = mark === undefined ? {} : { ageRange: mark };
  fresh();
  t0 = Date.now();
  assert.equal(await age.ask(), null); assert.equal(await age.check(), null);
  assert.ok(Date.now() - t0 < 100, 'nothing to wait for');
  assert.deepEqual(calls, [], 'Apple is not asked without the capability');
}
html.dataset = { ageRange: 'on' };

/* the mark and the capability come from one variable, and the signed app is checked for both */
const { readFileSync: readText } = await import('node:fs');
const flow = readText(new URL('../.github/workflows/ios-testflight.yml', import.meta.url), 'utf8');
assert.match(flow, /IOS_DECLARED_AGE_RANGE: \$\{\{ vars\.IOS_DECLARED_AGE_RANGE \}\}\n\s+run: npm run build/, 'the web build gets the variable');
assert.match(flow, /if: \$\{\{ vars\.IOS_DECLARED_AGE_RANGE == 'true' \}\}/, 'the capability is added by the same variable');
assert.match(flow, /\[ "\$carries" = "\$asks" \]/, 'the signed app is checked for both');
assert.equal(/<html[^>]*data-age-range/.test(readText(new URL('../index.html', import.meta.url), 'utf8')), false, 'the page itself is never marked: only a build is');

/* the web: no store, nothing asked, nothing decided (AC-06) */
os = 'web';
fresh();
assert.equal(await age.check(), null); assert.equal(await age.ask(), null);
assert.deepEqual(calls, []);
assert.equal(age.isMinor(), false); assert.equal(age.waiting(), false);

/* never stored, never sent (AC-02): the module has no storage, network or log */
const src = (await import('node:fs')).readFileSync(new URL('../src/agesignal.js', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
for (const word of ['localStorage', 'sessionStorage', 'indexedDB', 'fetch', 'XMLHttpRequest', 'sendBeacon', 'console', 'import ']) {
  assert.equal(src.includes(word), false, `agesignal.js must not use ${word.trim()}`);
}

console.log('check-age: store answers, iOS asks, parent approval, failures, slow answers, no capability, web and no storage pass');
