/* Checks for the app lock (PRD 1.7.0 decision 155), sign-in's age step and
   the device's own check, Face ID or Windows Hello (`npm run check`): the
   timing, one prompt per lock, who can turn it on and off, a device whose
   passcode is gone, both native sides against what src/deviceauth.js calls,
   and what the PIN left behind being cleared (decision 154). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};
const on = { document: {}, window: {} };
const hears = (who) => (t, fn) => { (on[who][t] ||= []).push(fn); };
const fire = (who, t) => (on[who][t] || []).forEach((fn) => fn());
globalThis.document = { getElementById: () => null, activeElement: null, addEventListener: hears('document'), visibilityState: 'visible' };
globalThis.window = { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener: hears('window') };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true, userAgent: 'Mozilla/5.0 (Windows NT 10.0)' }, configurable: true });

const lock = await import('../src/lock.js');
const deviceauth = await import('../src/deviceauth.js');
const account = await import('../src/account.js');

/* ── timing ─────────────────────────────────────────────────────────── */
const M = 60_000;
assert.equal(lock.shouldLock({ after: 'off', booting: true }), false, 'off never locks');
assert.equal(lock.shouldLock({ booting: true }), false, 'and off is what a device starts with');
assert.equal(lock.shouldLock({ after: '5m', lastActiveAt: M, now: 6 * M - 1 }), false);
assert.equal(lock.shouldLock({ after: '5m', lastActiveAt: M, now: 6 * M }), true);
assert.equal(lock.shouldLock({ after: '5m', lastActiveAt: M, now: 2 * M, booting: true }), false, 'closed and opened within the delay');
assert.equal(lock.shouldLock({ after: '5m', lastActiveAt: 0, now: 60 * M, booting: true }), true, 'opened the next morning');
assert.equal(lock.shouldLock({ after: '1h', lastActiveAt: 0, now: 59 * M }), false);
assert.equal(lock.shouldLock({ after: '1h', lastActiveAt: 0, now: 60 * M }), true);
assert.equal(lock.shouldLock({ after: 'immediately', lastActiveAt: 10, now: 10 }), true);
assert.equal(lock.shouldLock({ after: '1h', lastActiveAt: 10 * M, now: 5 * M }), true, 'turning the clock back does not keep it open');

/* ── a browser has no lock ──────────────────────────────────────────── */
assert.equal(deviceauth.possible(), false);
mem.set(lock.LOCK_KEY, JSON.stringify({ after: 'immediately', lastActiveAt: 0 }));
assert.equal(lock.setting(), 'off', 'whatever is stored: nothing could open it');
lock.lock(); assert.equal(lock.locked(), false);
mem.clear();

/* ── the iPhone, with a stand-in for the plugin ─────────────────────── */
let answer = 'ok', asked = [], during = null;
const phone = { ready: true, kind: 'face' };
globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { DeviceAuth: {
  status: async () => phone,
  ask: async ({ reason }) => { asked.push(reason); during?.(); return { result: answer }; },
} } };
assert.equal(deviceauth.possible(), true);
assert.deepEqual(await deviceauth.status(), { ready: true, kind: 'face' });
assert.equal(deviceauth.nameOf('face'), 'Face ID');
lock.init();
assert.equal(lock.setting(), 'off'); lock.lock(); assert.equal(lock.locked(), false, 'off until it is turned on');
answer = 'cancelled';
assert.equal(await lock.change('5m'), 'cancelled'); assert.equal(lock.setting(), 'off', 'only the person turns it on');
answer = 'unavailable';
assert.equal(await lock.change('5m'), 'unavailable'); assert.equal(lock.setting(), 'off', 'no passcode: a lock nobody could open is never set');
answer = 'ok';
assert.equal(await lock.change('immediately'), 'ok'); assert.equal(lock.setting(), 'immediately');
assert.deepEqual(asked, ['Turn on the app lock', 'Turn on the app lock', 'Turn on the app lock']);

const leave = () => { document.visibilityState = 'hidden'; fire('document', 'visibilitychange'); };
const back = () => { document.visibilityState = 'visible'; fire('document', 'visibilitychange'); };
leave(); back();
assert.equal(lock.locked(), true, 'left and came back');
assert.deepEqual([lock.askByItself(), lock.askByItself()], [true, false], 'the prompt comes up by itself once, not at every redraw');
answer = 'cancelled';
assert.equal(await lock.unlock(), 'cancelled'); assert.equal(lock.locked(), true);
answer = 'ok'; asked = [];
during = () => { leave(); };              // the system's prompt can hide the app...
assert.equal(await lock.unlock(), 'ok'); during = null; back();
assert.equal(lock.locked(), false, '...which is not leaving it: no second prompt');
assert.deepEqual(asked, ['Unlock Minimalist']);
/* 1.7.0 review: left while the prompt was up, and it was not answered with a yes: that is leaving */
answer = 'cancelled'; during = () => { leave(); };
assert.equal(await lock.change('1h'), 'cancelled'); during = null; assert.equal(lock.locked(), false, 'nothing to see yet'); back();
assert.equal(lock.locked(), true, 'away while the prompt was up: locked on coming back');
answer = 'ok'; assert.equal(await lock.unlock(), 'ok');
/* the page is back on screen before the prompt's yes arrives */
answer = 'ok'; during = () => { leave(); back(); };
assert.equal(await lock.change('immediately'), 'ok'); during = null; assert.equal(lock.locked(), false, 'a yes is not leaving, in either order');
/* two taps ask once */
leave(); back(); asked = [];
const both = await Promise.all([lock.unlock(), lock.unlock()]);
assert.deepEqual([both, asked.length], [['ok', 'cancelled'], 1]);
/* someone else can't turn it off, or make it slower */
answer = 'cancelled';
for (const v of ['off', '1h']) assert.equal(await lock.change(v), 'cancelled');
assert.equal(lock.setting(), 'immediately');
/* the passcode was taken off the phone (which asks for it): nobody is shut out */
leave(); back(); assert.equal(lock.locked(), true);
answer = 'unavailable';
assert.equal(await lock.unlock(), 'gone');
assert.deepEqual([lock.locked(), lock.setting(), mem.has(lock.LOCK_KEY)], [false, 'off', false]);
/* a fault in the plugin never opens it */
answer = 'ok'; await lock.change('immediately'); leave(); back();
const plugin = globalThis.Capacitor.Plugins.DeviceAuth;
globalThis.Capacitor.Plugins.DeviceAuth = { ...plugin, ask: async () => { throw new Error('broken'); } };
assert.equal(await lock.unlock(), 'cancelled'); assert.equal(lock.locked(), true);
globalThis.Capacitor.Plugins.DeviceAuth = { ...plugin, ask: async () => ({ result: 'odd' }) };
assert.equal(await lock.unlock(), 'cancelled');
globalThis.Capacitor.Plugins.DeviceAuth = plugin;
/* a restart while locked is still locked */
const again = await import('../src/lock.js?restart'); again.init();
assert.equal(again.locked(), true);
await lock.unlock(); assert.equal(await lock.change('off'), 'ok'); assert.equal(mem.has(lock.LOCK_KEY), false);
delete globalThis.Capacitor;

/* ── Windows, with a stand-in for the Rust side ─────────────────────── */
const calls = []; let small = false, focused = false, hasHello = 'hello';
document.hasFocus = () => focused;
globalThis.__TAURI__ = { core: { invoke: async (cmd, a) => { if (cmd === 'plugin:window|is_minimized') return small; calls.push([cmd, a?.reason]); return cmd === 'auth_status' ? hasHello : 'ok'; } } };
assert.deepEqual([deviceauth.possible(), deviceauth.nameOf(null), await deviceauth.status()], [true, 'Windows Hello', { ready: true, kind: 'hello' }]);
on.window = {}; on.document = {};
hasHello = null; assert.deepEqual(await deviceauth.status(), { ready: false, kind: null }, 'nothing to unlock with'); hasHello = 'hello';
const pc = await import('../src/lock.js?pc'); pc.init();
await pc.change('5m');
const realNow = Date.now; let t = realNow(); Date.now = () => t;
fire('window', 'blur'); t += 4 * M; fire('window', 'focus');
assert.equal(pc.locked(), false, 'four minutes in another window');
fire('window', 'blur'); t += 5 * M; fire('window', 'focus');
assert.equal(pc.locked(), true, 'five minutes in another window');
assert.equal(await pc.unlock(), 'ok');
assert.deepEqual(calls.at(-1), ['auth_ask', "Unlock Stack'd Minimalist"]);
await pc.change('immediately');
fire('window', 'blur'); fire('window', 'focus');
assert.equal(pc.locked(), false, 'Immediately does not lock at every Alt+Tab');
/* 1.7.0 review: a minimised window stays "visible" to its page, so the window itself is asked */
const settled = () => new Promise((r) => setImmediate(r));
fire('window', 'blur'); await settled(); fire('window', 'focus'); assert.equal(pc.locked(), false, 'another window in front');
small = true; fire('window', 'blur'); await settled(); fire('window', 'focus'); assert.equal(pc.locked(), true, 'minimised and opened again');
assert.equal(await pc.unlock(), 'ok');
fire('window', 'blur'); focused = true; await settled(); small = focused = false; fire('window', 'focus'); assert.equal(pc.locked(), false, 'back before the answer came: not left');
Date.now = realNow; await pc.change('off');

/* ── the Mac, the same way (part I, decision 182) ───────────────────── */
globalThis.navigator.userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
let onScreen = true, macKind = 'touch'; small = false; calls.length = 0;
globalThis.__TAURI__ = { core: { invoke: async (cmd, a) => {
  if (cmd === 'plugin:window|is_minimized') return small;
  if (cmd === 'plugin:window|is_visible') return onScreen;
  calls.push([cmd, a?.reason]); return cmd === 'auth_status' ? macKind : 'ok';
} } };
assert.deepEqual([deviceauth.possible(), deviceauth.nameOf(null)], [true, 'your Mac’s password'], 'named before the Mac has answered');
assert.deepEqual([await deviceauth.status(), deviceauth.nameOf('touch')], [{ ready: true, kind: 'touch' }, 'Touch ID']);
macKind = 'password'; assert.deepEqual(await deviceauth.status(), { ready: true, kind: 'password' }, 'a Mac without Touch ID');
macKind = null; assert.equal((await deviceauth.status()).ready, false, 'a Mac without a password');
on.window = {}; on.document = {};
const mac = await import('../src/lock.js?mac'); mac.init();
assert.equal(await mac.change('immediately'), 'ok');
assert.deepEqual(calls.at(-1), ['auth_ask', 'turn on the app lock'], 'macOS writes "… is trying to" before it');
leave(); await settled(); back();
assert.equal(mac.locked(), false, 'only covered by another window, or on another desktop');
onScreen = false; leave(); await settled(); onScreen = true; back();
assert.equal(mac.locked(), true, 'closed to the Dock, or hidden with Cmd+H');
assert.equal(await mac.unlock(), 'ok');
small = true; leave(); await settled(); small = false; back();
assert.equal(mac.locked(), true, 'minimised');
assert.equal(await mac.unlock(), 'ok');
onScreen = false; leave(); back(); await settled(); onScreen = true; fire('window', 'focus');
assert.equal(mac.locked(), false, 'back before the answer came: not left');
await mac.change('5m'); t = realNow(); Date.now = () => t;
leave(); t += 4 * M; back(); assert.equal(mac.locked(), false, 'covered for four minutes');
leave(); t += 5 * M; back(); assert.equal(mac.locked(), true, 'covered for five minutes counts as away, as on the PC');
Date.now = realNow; await mac.unlock(); await mac.change('off');
globalThis.navigator.userAgent = 'Mozilla/5.0 (Windows NT 10.0)';
delete globalThis.__TAURI__;

/* ── the two native sides, read: they only run on their own device ───── */
const swift = readFileSync('plugins/device-auth/ios/Sources/DeviceAuthPlugin/DeviceAuthPlugin.swift', 'utf8');
const rs = readFileSync('desktop/src/lib.rs', 'utf8'), mrs = readFileSync('desktop/src/mac.rs', 'utf8');
const wf = readFileSync('.github/workflows/ios-testflight.yml', 'utf8');
assert.match(swift, /jsName = "DeviceAuth"/);
for (const m of ['status', 'ask']) { assert.ok(swift.includes(`CAPPluginMethod(name: "${m}"`) && swift.includes(`@objc func ${m}(`), m); }
assert.match(swift, /evaluatePolicy\(\.deviceOwnerAuthentication,/, 'Face ID with the passcode as the way round it');
assert.match(swift, /passcodeNotSet[\s\S]*"unavailable" : "cancelled"/, 'only a phone without a passcode opens unasked');
assert.ok(!/\b(print|NSLog|os_log|Logger|URLSession)\b/.test(swift));
assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).dependencies['stackd-device-auth'], 'file:plugins/device-auth');
assert.match(readFileSync('plugins/device-auth/StackdDeviceAuth.podspec', 'utf8'), /s\.name = 'StackdDeviceAuth'/);
assert.match(wf, /grep -q "StackdDeviceAuth" ios\/App\/Podfile/, 'the TestFlight build stops without the plugin');
assert.match(wf, /Add :NSFaceIDUsageDescription string/); assert.match(wf, /Print NSFaceIDUsageDescription/, 'without the text iOS stops the app');
assert.match(rs, /Ok\(Answer::Verified\)\) \{ "ok" \} else \{ "cancelled" \}/, 'only a yes from Windows opens');
assert.match(mrs, /const OWNER: LAPolicy = LAPolicy::DeviceOwnerAuthentication;/, 'Touch ID with the password as the way round it');
assert.match(mrs, /PasscodeNotSet\.0 \{ "unavailable" \} else \{ "cancelled" \}/, 'only a Mac without a password opens unasked');
assert.match(mrs, /recv\(\)\.unwrap_or\(false\) \{ "ok" \} else \{ "cancelled" \}/, 'only a yes from macOS opens');
assert.match(rs, /DeviceNotPresent \| State::NotConfiguredForUser \| State::DisabledByPolicy/);

/* ── age (AC-02.2, AC-02.3): younger than 18 on 1 January of this year is refused, for 24 hours ── */
const jan = new Date(2026, 5, 1);
assert.equal(account.checkAge(2007, jan), true, '19 this year, so 18 on 1 January');
assert.equal(account.ageRefusedUntil(jan.getTime()), 0);
assert.equal(account.checkAge(2008, jan), false, 'may still be 17 on 1 January');
assert.ok(account.ageRefusedUntil(jan.getTime() + 1000) > jan.getTime());
assert.equal(account.ageRefusedUntil(jan.getTime() + 24 * 3600_000 + 1), 0, 'the refusal lasts a day');
assert.equal(account.checkAge('', jan), false);

/* labels (AC-04.3) */
assert.equal(account.deviceLabel('Mozilla/5.0 (Windows NT 10.0)', 'web'), 'Browser on Windows');
assert.equal(account.deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)', 'web'), 'Browser on macOS');
assert.equal(account.deviceLabel('', 'ios'), 'iPhone');

/* ── a device that had the PIN: updated, it is open, signed in, and holds nothing about it ── */
mem.clear();
const vault = new Map([['stackd-session', 'tok'], ['stackd-verifier', '{"salt":"x"}']]);
globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { SecureStorage: {
  get: async ({ key }) => ({ value: vault.get(key) ?? null }), set: async ({ key, value }) => { vault.set(key, value); }, remove: async ({ key }) => { vault.delete(key); } } } };
mem.set('stackd-lockout', '{}');
mem.set(account.ACCOUNT_KEY, JSON.stringify({ userId: 'u'.repeat(24), email: 'x@example.com', sessionId: 's', pinVersion: 1, lock: { after: '5m', biometrics: false }, verifier: { h: 'x' }, lastActiveAt: 1, offlineFails: 5, offlineWaitUntil: 9e15 }));
account.init(); await account.ready;
const later = await import('../src/lock.js?updated'); later.init();
assert.deepEqual([account.signedIn(), later.locked()], [true, false]);
assert.deepEqual(JSON.parse(mem.get(account.ACCOUNT_KEY)), { userId: 'u'.repeat(24), email: 'x@example.com', sessionId: 's' });
assert.deepEqual([[...vault.keys()], mem.has('stackd-lockout')], [['stackd-session'], false]);
/* and no screen or text speaks of one any more */
for (const f of ['src/ui/signin.js', 'src/ui/account.js', 'src/ui/lockscreen.js', 'src/account.js', 'privacy.html', 'terms.html', 'account-deletion.html', 'support.html']) {
  const said = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/A face, a fingerprint or a PIN for Windows/i, '');
  assert.ok(!/\bPIN\b/.test(said), `${f} still speaks of a PIN`);
}

console.log('check-lock: timing, one prompt, Face ID, Windows Hello and Touch ID, the age step and the PIN cleared away pass');
