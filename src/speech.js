/* Speech to text, on the device only (PRD 1.7.0 §14.7, decisions 64, 72,
   73 and 82). One adapter for three engines:

   - 'native': the iPhone and Android apps, through Capgo's speech
     recognition plugin (@capgo/capacitor-speech-recognition, pinned),
     reached as Capacitor.Plugins.SpeechRecognition like the app's other
     plugins. It is only ever started with useOnDeviceRecognition: true.
     Its source was read for 8.6.0 (§14.7): with that switch on, iOS 26
     uses SpeechAnalyzer (on the phone by design), older iOS sets
     requiresOnDeviceRecognition or refuses, and Android uses the
     on-device recognizer or refuses. None of them falls back to a server,
     and the plugin has no network code of its own.
   - 'browser': the Web Speech API with processLocally = true (Chrome and
     Edge 139 and later), used only when the browser says English is on
     the device.
   - 'none': everything else. The panel then takes typing.

   The pause that ends listening is kept here, not in the engines, so it is
   the same on every device and can be tuned (decision 82): every change in
   the words heard restarts it; before the first word a longer wait
   applies. A tap stops at once. No audio and no words are kept by this
   module after onEnd. */

export const LANG = 'en-US';
export const PAUSE_MS = 1500;
export const FIRST_WORD_MS = 5000;
const STOP_GRACE_MS = 3000;     // an engine that does not end after stop() is ended here

const cap = () => globalThis.Capacitor;
const plugin = () => cap()?.Plugins?.SpeechRecognition;
const native = () => !!cap()?.isNativePlatform?.();
const BrowserSR = () => globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
const browserOnDevice = (SR) => !!SR && typeof SR.available === 'function' && 'processLocally' in (SR.prototype || {});

/** Which engine this device has: 'native' | 'browser' | 'none'. */
export function engine() {
  if (native()) return typeof plugin()?.start === 'function' ? 'native' : 'none';
  return browserOnDevice(BrowserSR()) ? 'browser' : 'none';
}

/** Where things stand, without asking anything:
    { engine, state, permission }
    state: 'ready' | 'unavailable' (no English on the device) |
           'downloadable' (the browser can fetch its English pack) |
           'downloading' | 'none' (no engine) */
export async function status() {
  const kind = engine();
  if (kind === 'none') return { engine: kind, state: 'none', permission: null };
  if (kind === 'native') {
    const p = plugin();
    let permission = 'prompt', onDevice = false;
    try { permission = (await p.checkPermissions())?.speechRecognition || 'prompt'; } catch { /* asked on start */ }
    try { onDevice = !!(await p.isOnDeviceRecognitionAvailable({ language: LANG }))?.available; } catch { onDevice = false; }
    return { engine: kind, state: onDevice ? 'ready' : 'unavailable', permission };
  }
  let answer = 'unavailable';
  try { answer = await BrowserSR().available({ langs: [LANG], processLocally: true }); } catch { answer = 'unavailable'; }
  const state = answer === 'available' ? 'ready' : ['downloadable', 'downloading'].includes(answer) ? answer : 'unavailable';
  return { engine: kind, state, permission: null };   // the browser asks for the microphone itself, on start
}

/** The phones' permission prompt (speech recognition and the microphone):
    'granted' | 'denied' | 'prompt'. The browser asks on start instead. */
export async function askPermission() {
  if (engine() !== 'native') return 'granted';
  try { return (await plugin().requestPermissions())?.speechRecognition || 'denied'; } catch { return 'denied'; }
}

/** The browser's English pack, on a tap. true when installed. */
export async function installBrowserPack() {
  const SR = BrowserSR();
  if (typeof SR?.install !== 'function') return false;
  try { return !!(await SR.install({ langs: [LANG], processLocally: true })); } catch { return false; }
}

/* ── One listening session (pure; the engines feed it) ───────────────── */

/** how a session ended: 'pause' (the app's timer), 'tap', 'device' (the
    engine ended by itself), 'no_words', 'error', 'cancelled' */
export function makeSession({ pauseMs = PAUSE_MS, firstWordMs = FIRST_WORD_MS, onWords, onEnd, stopEngine, now = () => Date.now(), timers = globalThis }) {
  const startedAt = now();
  let text = '', firstAt = null, how = null, stopping = false, done = false, timer = null, grace = null;
  const clear = () => { if (timer) timers.clearTimeout(timer); timer = null; };
  const stop = (why) => {
    if (done || stopping) return;
    how = why; stopping = true; clear();
    try { stopEngine(); } catch { /* the grace timer ends it */ }
    grace = timers.setTimeout(() => finish(), STOP_GRACE_MS);
  };
  const arm = (ms, why) => { clear(); timer = timers.setTimeout(() => stop(why), ms); };
  const finish = (extra = {}) => {
    if (done) return;
    done = true; clear(); if (grace) timers.clearTimeout(grace);
    const end = now();
    onEnd?.({
      text,
      how: extra.how || how || (text ? 'device' : 'no_words'),
      firstWordMs: firstAt === null ? null : firstAt - startedAt,
      totalMs: end - startedAt,
      ...(extra.code ? { code: extra.code, message: extra.message || '' } : {}),
    });
  };
  arm(firstWordMs, 'no_words');
  return {
    /** the words so far (each engine sends the whole sentence each time) */
    heard(t) {
      if (done) return;
      const s = String(t ?? '').replace(/\s+/g, ' ').trim();
      if (!s || s === text) return;
      text = s;
      if (firstAt === null) firstAt = now();
      onWords?.(text);
      if (!stopping) arm(pauseMs, 'pause');
    },
    tap: () => stop('tap'),
    cancel() { if (!done) { how = 'cancelled'; stop('cancelled'); finish({ how: 'cancelled' }); } },
    ended: () => finish(),
    failed: (code, message) => finish(text && stopping ? {} : { how: 'error', code: String(code || 'unknown'), message }),
    get done() { return done; },
  };
}

/* ── The engines ─────────────────────────────────────────────────────── */

/** Starts listening. Returns { tap(), cancel() }. onEnd is called once:
    { text, how, firstWordMs, totalMs, code?, message? }
    hints: names the person uses (boards, columns, priorities, labels),
    which help the iPhone hear them. */
export function listen({ pauseMs = PAUSE_MS, firstWordMs = FIRST_WORD_MS, hints = [], onWords, onEnd } = {}) {
  const kind = engine();
  let stopEngine = () => {}, cleanup = () => {};
  const session = makeSession({
    pauseMs, firstWordMs, onWords,
    stopEngine: () => stopEngine(),
    onEnd: (r) => { cleanup(); onEnd?.(r); },
  });
  if (kind === 'native') startNative(session, hints, (s, c) => { stopEngine = s; cleanup = c; });
  else if (kind === 'browser') startBrowser(session, (s, c) => { stopEngine = s; cleanup = c; });
  else session.failed('none', 'This device has no speech recognition that stays on the device.');
  return { tap: () => session.tap(), cancel: () => session.cancel() };
}

async function startNative(session, hints, wire) {
  const p = plugin();
  const handles = [];
  wire(() => { p.stop().catch(() => {}); }, () => { handles.forEach((h) => h?.remove?.()); try { p.forceStop?.().catch?.(() => {}); } catch {} });
  try {
    const on = async (name, fn) => { handles.push(await p.addListener(name, fn)); };
    /* the whole sentence so far: earlier segments (Android) and the current one */
    await on('partialResults', (e) => session.heard(e?.accumulatedText || [e?.accumulated, e?.matches?.[0]].filter(Boolean).join(' ')));
    await on('listeningState', (e) => { if (e?.state === 'stopped' || e?.status === 'stopped') session.ended(); });
    await on('error', (e) => session.failed(e?.code, e?.message));
    if (session.done) return;
    await p.start({
      language: LANG,
      partialResults: true,
      useOnDeviceRecognition: true,                       // never anything else (decision 64)
      maxResults: 1,
      addPunctuation: false,
      contextualStrings: [...new Set(hints.map((h) => String(h).trim()).filter(Boolean))].slice(0, 100),
      keepListeningMs: 60000,                             // Android 13+: listen across pauses; the app's timer ends it
    });
  } catch (e) {
    session.failed(e?.code || codeOf(e?.message), e?.message);
  }
}

function startBrowser(session, wire) {
  const SR = BrowserSR();
  let r;
  try {
    r = new SR();
    r.lang = LANG;
    r.processLocally = true;                              // on the device or not at all
    if (r.processLocally !== true) throw Object.assign(new Error('This browser cannot keep speech on the device.'), { code: 'not_local' });
    r.interimResults = true;
    r.continuous = true;
    r.maxAlternatives = 1;
  } catch (e) { session.failed(e?.code || 'unavailable', e?.message); return; }
  r.onresult = (e) => { let t = ''; for (const res of e.results) t += `${res[0]?.transcript || ''} `; session.heard(t); };
  r.onerror = (e) => { if (e.error !== 'aborted' && e.error !== 'no-speech') session.failed(e.error, e.message); };
  r.onend = () => session.ended();
  wire(() => r.stop(), () => { r.onresult = r.onerror = r.onend = null; try { r.abort(); } catch {} });
  try { r.start(); } catch (e) { session.failed('start_failed', e?.message); }
}

const codeOf = (msg = '') => (/permission|denied/i.test(msg) ? 'denied' : /on-device/i.test(msg) ? 'ON_DEVICE_RECOGNITION_UNAVAILABLE' : 'start_failed');

/** A code from any engine → what the panel says. */
export function messageFor(code) {
  const c = String(code || '');
  if (/denied|not-allowed|service-not-allowed|PERMISSION/i.test(c)) return 'Speech or the microphone is not allowed for Stack\'d.';
  if (/ON_DEVICE|UNSUPPORTED_LOCALE|language-not-supported|unavailable|not_local|none/i.test(c)) return 'This device cannot recognise English speech without the internet.';
  if (/audio-capture|AUDIO/i.test(c)) return 'The microphone could not be used. Is another app using it?';
  if (/network/i.test(c)) return 'Speech recognition tried to go online and was stopped.';
  return 'Listening stopped because of an error.';
}
