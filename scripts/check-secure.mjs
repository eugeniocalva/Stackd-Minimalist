/* The iPhone's Keychain plugin (PRD 1.7.0 decision 144) matches what
   src/secure.js calls, and keeps its promises: this device only, never in
   iCloud, no logging. A static read: the Swift only runs on a phone. */
import { readFileSync } from 'node:fs';

let failed = 0;
const ok = (cond, msg) => { if (!cond) { failed++; console.error('FAIL', msg); } };

const swift = readFileSync('plugins/secure-storage/ios/Sources/SecureStoragePlugin/SecureStoragePlugin.swift', 'utf8');
const js = readFileSync('src/secure.js', 'utf8');
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const wf = readFileSync('.github/workflows/ios-testflight.yml', 'utf8');
const spec = readFileSync('plugins/secure-storage/StackdSecureStorage.podspec', 'utf8');

ok(/jsName = "SecureStorage"/.test(swift), 'the plugin is SecureStorage on the bridge');
ok(/Plugins\?\.SecureStorage/.test(js), 'secure.js reaches Plugins.SecureStorage');
for (const m of ['get', 'set', 'remove']) {
  ok(new RegExp(`CAPPluginMethod\\(name: "${m}"`).test(swift), `the plugin offers ${m}`);
  ok(new RegExp(`@objc func ${m}\\(`).test(swift), `the plugin implements ${m}`);
  ok(js.includes(`'${m}'`), `secure.js checks for ${m}`);
}
ok(swift.includes('kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly'), 'items stay on this device');
ok(/kSecAttrSynchronizable as String: kCFBooleanFalse/.test(swift), 'items never go to iCloud Keychain');
ok(!/\b(print|NSLog|os_log|Logger)\s*\(/.test(swift), 'nothing is logged');
ok(!/URLSession|URLRequest/.test(swift), 'nothing is sent');
ok(pkg.dependencies['stackd-secure-storage'] === 'file:plugins/secure-storage', 'the plugin is a file: dependency');
ok(/s\.name = 'StackdSecureStorage'/.test(spec), 'the pod is StackdSecureStorage');
ok(/grep -q "StackdSecureStorage" ios\/App\/Podfile/.test(wf), 'the TestFlight build stops without the plugin');

/* ── the desktop apps (PRD 1.7.0 part G, decision 145): Credential Manager ── */
const rs = readFileSync('desktop/src/lib.rs', 'utf8');
const conf = JSON.parse(readFileSync('desktop/tauri.conf.json', 'utf8'));
const mrs = readFileSync('desktop/src/mac.rs', 'utf8');
const mconf = JSON.parse(readFileSync('desktop/tauri.macos.conf.json', 'utf8'));
const caps = JSON.parse(readFileSync('desktop/capabilities/default.json', 'utf8'));
const headers = readFileSync('_headers', 'utf8');
for (const c of ['secure_get', 'secure_set', 'secure_remove']) {
  ok(new RegExp(`fn ${c}\\(`).test(rs), `lib.rs has ${c}`);
  ok(js.includes(`'${c}'`), `secure.js calls ${c}`);
}
const offered = (/generate_handler!\[([\s\S]*?)\n {8}\]\)/.exec(rs) || [])[1]?.replace(/\s+/g, ' ').trim();
ok(offered === 'secure_get, secure_set, secure_remove, auth_status, auth_ask, mic_ask_again, #[cfg(target_os = "macos")] save_file', 'only the three secure, the two app lock and the microphone commands are offered, and on the Mac the Save window');
ok(!/PERMISSION_STATE_ALLOW/.test(rs), 'the app never allows the microphone by itself');
ok(/Entry::new\(&app\.config\(\)\.identifier/.test(rs), "items are kept under the app's own identifier, so a test build never touches the real session");
ok(/fn checked_key/.test(rs) && /MAX_VALUE_BYTES/.test(rs), 'keys and sizes are checked on the Rust side too');
ok(!/\b(println|eprintln|dbg|log::)!?/.test(rs + mrs), 'the Rust side logs nothing');
ok(conf.identifier === 'com.eugeniocalva.stackd.desktop', 'the Windows app has its own id');
ok(conf.productName === "Stack'd Minimalist" && conf.app.windows[0].title === "Stack'd Minimalist", 'the name is Stack\'d Minimalist (decision 143)');
ok(conf.app.windows[0].useHttpsScheme === true, 'Windows serves https://tauri.localhost, the origin the server lets in');
ok(conf.app.windows[0].minWidth === 400 && conf.app.windows[0].minHeight === 600, 'smallest window 400 x 600 (decision 148)');
ok(conf.app.withGlobalTauri === true, 'the bridge is on window.__TAURI__ for src/desktop.js');
ok(conf.bundle.windows.nsis.installMode === 'currentUser', 'installs for the current user, no administrator (decision 148)');
const csp = (txt) => Object.fromEntries(txt.split(';').map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([k, ...v]) => [k, v]));
const site = csp((/Content-Security-Policy: (.*)/.exec(headers) || [])[1] || '');
const app = csp(conf.app.security.csp);
for (const d of ['default-src', 'script-src', 'style-src', 'img-src', 'media-src', 'font-src', 'object-src', 'base-uri', 'form-action']) {
  ok(JSON.stringify(app[d]) === JSON.stringify(site[d]), `the app's ${d} matches the website's`);
}
ok(JSON.stringify(app['connect-src'].filter((x) => !['ipc:', 'http://ipc.localhost'].includes(x))) === JSON.stringify(site['connect-src']), "the app reaches the same server as the website, plus Tauri's own bridge");
const opener = caps.permissions.find((p) => p.identifier === 'opener:allow-open-url');
ok(opener && opener.allow.every((a) => /^(https:\/\/|mailto:)/.test(a.url)), 'links open in the browser only for https and mailto');
ok(!caps.permissions.some((p) => typeof p === 'string' && /^(fs|shell|http|process):/.test(p)), 'the page gets no file, shell, network or process powers');

/* the Mac app (part I): in the Mac App Store, beside the iPhone app */
ok(mconf.identifier === JSON.parse(readFileSync('capacitor.config.json', 'utf8')).appId, "the Mac app has the iPhone app's id: one page in the store, one subscription (decision 178)");
ok(mconf.bundle.macOS.minimumSystemVersion === '13.0', 'macOS 13 and later (decision 181)');
ok(JSON.stringify(mconf.bundle.targets) === '["app"]' && !mconf.app, "on the Mac only the app is made, and its window is Windows' own");
const rights = readFileSync('desktop/' + mconf.bundle.macOS.entitlements, 'utf8'), plist = readFileSync('desktop/' + mconf.bundle.macOS.infoPlist, 'utf8');
ok(JSON.stringify([...rights.matchAll(/<key>com\.apple\.security\.([^<]+)<\/key>\s*<true\/>/g)].map((m) => m[1]))
  === '["app-sandbox","network.client","device.audio-input","files.user-selected.read-write"]' && (rights.match(/<key>/g) || []).length === 4, 'the sandbox, and only the server, the microphone and the files the person picks');
for (const k of ['NSMicrophoneUsageDescription', 'NSSpeechRecognitionUsageDescription']) ok(new RegExp(`<key>${k}</key>\\s*<string>[^<]{40,}</string>`).test(plist), `${k}: without it macOS closes the app`);
ok(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/.test(plist), 'the export question is answered once');
ok(/CloseRequested[\s\S]*prevent_close[\s\S]*\.hide\(\)/.test(mrs) && /Reopen \{ has_visible_windows: false/.test(mrs) && /"Main Window"/.test(mrs), 'closing keeps the app in the Dock; the Dock and the Window menu bring it back');

const vault = new Map(); const calls = [];
globalThis.__TAURI__ = { core: { invoke: async (cmd, a) => {
  calls.push(cmd);
  if (cmd === 'secure_get') return vault.get(a.key) ?? null;
  if (cmd === 'secure_set') { vault.set(a.key, a.value); return null; }
  if (cmd === 'secure_remove') { vault.delete(a.key); return null; }
  throw new Error('unknown command ' + cmd);
} } };
const desk = await import('../src/desktop.js');
const sec = await import('../src/secure.js');
ok(desk.isDesktop(), 'the desktop app is recognised');
ok(desk.desktopOS('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/159') === 'windows', 'Windows is told apart');
ok(desk.desktopOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit') === 'macos', 'the Mac is told apart');
ok(sec.needed() && sec.available(), 'the desktop app needs and has protected storage');
await sec.set('stackd-session', 'tok_0123456789abcdefghij');
ok(await sec.get('stackd-session') === 'tok_0123456789abcdefghij', 'a token is kept and read back');
await sec.remove('stackd-session');
ok(await sec.get('stackd-session') === null, 'and removed');
ok(['secure_set', 'secure_get', 'secure_remove'].every((c) => calls.includes(c)), 'through the Rust commands');
/* saving a file: the Mac's Save window is opened by the app, its bytes and name arrive whole */
const { saveFile } = await import('../src/files.js');
const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit' }, configurable: true });
let given; const answers = ['handed', 'cancelled'];
globalThis.__TAURI__ = { core: { invoke: async (...a) => { given = a; if (!answers.length) throw new Error('disk full'); return answers.shift(); } } };
ok(desk.machine() === 'Mac', 'the Mac is called a Mac');
ok(await saveFile(new Blob(['héllo']), 'Café “plan”.csv') === 'handed', 'saved');
ok(given[0] === 'save_file' && Buffer.from(given[1]).toString() === 'héllo' && given[1] instanceof Uint8Array, 'the bytes are sent as they are');
ok(/^[\x20-\x7e]+$/.test(given[2].headers['x-file-name']) && decodeURIComponent(given[2].headers['x-file-name']) === 'Café “plan”.csv', 'the name survives accents and quotes');
ok(await saveFile(new Blob(['x']), 'a.csv') === 'cancelled', 'closing the Save window is not a save');
ok(await saveFile(new Blob(['x']), 'a.csv').then(() => false, () => true), 'a failed write is said, never called saved');
if (was) Object.defineProperty(globalThis, 'navigator', was); else delete globalThis.navigator;
delete globalThis.__TAURI__;
ok(!desk.isDesktop() && !sec.needed(), 'outside the desktop app nothing changes');

if (failed) { console.error(`check-secure: ${failed} failed`); process.exit(1); }
console.log('check-secure: the iPhone Keychain plugin and the desktop credential store pass');
