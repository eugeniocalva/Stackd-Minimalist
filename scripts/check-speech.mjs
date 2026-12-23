/* The speech adapter (src/speech.js, PRD 1.7.0 §14.7): the pause that ends
   listening, a tap, the first-word wait, errors, and what the phones'
   plugin is asked for, against a stand-in plugin and fake timers. No
   microphone, no network. */
import assert from 'node:assert/strict';

/* fake clock and timers */
let clock = 0;
const pending = new Map(); let nextId = 1;
const timers = {
  setTimeout: (fn, ms) => { const id = nextId++; pending.set(id, { at: clock + ms, fn }); return id; },
  clearTimeout: (id) => { pending.delete(id); },
};
const advance = (ms) => {
  const until = clock + ms;
  for (;;) {
    const due = [...pending.entries()].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
    if (!due) break;
    pending.delete(due[0]); clock = due[1].at; due[1].fn();
  }
  clock = until;
};
const now = () => clock;

const { makeSession, engine, listen, messageFor, LANG } = await import('../src/speech.js');

/* ── the session: pause, tap, first word, errors ── */
{
  const ends = [], words = [];
  let stops = 0;
  const s = makeSession({ pauseMs: 1500, firstWordMs: 5000, now, timers, onWords: (t) => words.push(t), onEnd: (r) => ends.push(r), stopEngine: () => { stops++; } });
  advance(800); s.heard('add buy');
  advance(1000); s.heard('add buy milk');          // a change restarts the pause
  advance(1400); assert.equal(stops, 0, 'not yet: 1.4 s since the last change');
  s.heard('  add buy milk ');                       // the same words again: no restart
  advance(100); assert.equal(stops, 1, 'stopped 1.5 s after the last change');
  s.heard('add buy milk to home');                  // the final result after stop() still counts
  s.ended();
  assert.deepEqual(words, ['add buy', 'add buy milk', 'add buy milk to home']);
  assert.equal(ends.length, 1);
  assert.deepEqual(ends[0], { text: 'add buy milk to home', how: 'pause', firstWordMs: 800, totalMs: 3300 });
  s.ended(); s.failed('x'); assert.equal(ends.length, 1, 'onEnd once');
}
{
  const ends = []; let stops = 0;
  const s = makeSession({ pauseMs: 500, firstWordMs: 5000, now, timers, onEnd: (r) => ends.push(r), stopEngine: () => { stops++; } });
  advance(4999); assert.equal(stops, 0);
  advance(1); assert.equal(stops, 1, 'nothing heard in 5 s: stop');
  s.ended();
  assert.equal(ends[0].how, 'no_words'); assert.equal(ends[0].text, ''); assert.equal(ends[0].firstWordMs, null);
}
{
  const ends = []; let stops = 0;
  const s = makeSession({ now, timers, onEnd: (r) => ends.push(r), stopEngine: () => { stops++; } });
  s.heard('new board garden'); s.tap(); s.tap();
  assert.equal(stops, 1, 'a tap stops once');
  advance(3000);                                    // the engine never ends: the grace timer does
  assert.equal(ends[0].how, 'tap'); assert.equal(ends[0].text, 'new board garden');
}
{
  const ends = [];
  const s = makeSession({ now, timers, onEnd: (r) => ends.push(r), stopEngine: () => {} });
  s.failed('ON_DEVICE_RECOGNITION_UNAVAILABLE', 'On-device speech recognition is not available on this device.');
  assert.equal(ends[0].how, 'error'); assert.equal(ends[0].code, 'ON_DEVICE_RECOGNITION_UNAVAILABLE');
  assert.equal(pending.size, 0, 'no timer left behind');
}
{
  const ends = [];
  const s = makeSession({ now, timers, onEnd: (r) => ends.push(r), stopEngine: () => {} });
  s.heard('delete buy milk'); s.tap();
  s.failed('kAFAssistantErrorDomain', 'benign after stop');   // an error after a stop with words: still a normal end
  assert.equal(ends[0].how, 'tap'); assert.equal(ends[0].text, 'delete buy milk');
}
{
  const ends = [];
  const s = makeSession({ now, timers, onEnd: (r) => ends.push(r), stopEngine: () => {} });
  s.heard('add'); advance(200); s.ended();                     // the device ended it by itself
  assert.equal(ends[0].how, 'device');
  const c = makeSession({ now, timers, onEnd: (r) => ends.push(r), stopEngine: () => {} });
  c.heard('add milk'); c.cancel();
  assert.equal(ends[1].how, 'cancelled');
  assert.equal(pending.size, 0, 'nothing left after cancel');
}

/* ── which engine ── */
assert.equal(engine(), 'none', 'Node: no plugin, no browser speech');
{
  const ends = [];
  listen({ onEnd: (r) => ends.push(r) });
  assert.equal(ends[0].how, 'error'); assert.equal(ends[0].code, 'none');
}
globalThis.webkitSpeechRecognition = function () {};          // a browser that would send audio away
assert.equal(engine(), 'none', 'a browser without processLocally is not used');
delete globalThis.webkitSpeechRecognition;

/* ── the phones' plugin: what it is asked for ── */
const listeners = {}; const calls = [];
const fakePlugin = {
  checkPermissions: async () => ({ speechRecognition: 'granted' }),
  isOnDeviceRecognitionAvailable: async (o) => { calls.push(['available', o]); return { available: true }; },
  addListener: async (name, fn) => { listeners[name] = fn; return { remove: () => { delete listeners[name]; } }; },
  start: async (o) => { calls.push(['start', o]); },
  stop: async () => { calls.push(['stop']); listeners.partialResults?.({ matches: ['add buy milk to Home'] }); listeners.listeningState?.({ state: 'stopped' }); },
  forceStop: async () => { calls.push(['forceStop']); },
};
globalThis.Capacitor = { isNativePlatform: () => true, Plugins: { SpeechRecognition: fakePlugin } };
assert.equal(engine(), 'native');
const { status } = await import('../src/speech.js');
assert.deepEqual(await status(), { engine: 'native', state: 'ready', permission: 'granted' });
assert.deepEqual(calls.shift(), ['available', { language: LANG }]);
{
  const ends = []; const words = [];
  const ctl = listen({ hints: ['Home', 'Home', ' ', 'High'], onWords: (t) => words.push(t), onEnd: (r) => ends.push(r) });
  await new Promise((r) => setImmediate(r));
  const [kind, opts] = calls.shift();
  assert.equal(kind, 'start');
  assert.equal(opts.useOnDeviceRecognition, true, 'always on the device');
  assert.equal(opts.language, 'en-US');
  assert.equal(opts.partialResults, true);
  assert.deepEqual(opts.contextualStrings, ['Home', 'High'], 'hints de-duplicated, blanks dropped');
  listeners.partialResults({ matches: ['add buy milk'] });
  listeners.partialResults({ accumulated: 'add buy milk', matches: ['to Home'] });   // what came before a restart + this part
  assert.deepEqual(words, ['add buy milk', 'add buy milk to Home']);
  ctl.tap();
  await new Promise((r) => setImmediate(r));
  assert.equal(ends.length, 1);
  assert.equal(ends[0].text, 'add buy milk to Home'); assert.equal(ends[0].how, 'tap');
  assert.equal(Object.keys(listeners).length, 0, 'listeners removed at the end');
}
{
  fakePlugin.start = async () => { throw Object.assign(new Error('On-device speech recognition is not available on this device.'), {}); };
  const ends = [];
  listen({ onEnd: (r) => ends.push(r) });
  await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
  assert.equal(ends[0].how, 'error'); assert.equal(ends[0].code, 'ON_DEVICE_RECOGNITION_UNAVAILABLE');
  assert.match(messageFor(ends[0].code), /without the internet/);
}
assert.match(messageFor('not-allowed'), /not allowed/);
assert.match(messageFor('MICROPHONE_PERMISSION_DENIED'), /not allowed/);
delete globalThis.Capacitor;

console.log('speech: pause, tap, first word, errors, on-device only, plugin options pass');
