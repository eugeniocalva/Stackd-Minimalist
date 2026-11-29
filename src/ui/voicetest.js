/* Voice test: a bare page for phase 9 of 1.7.0 (PRD §10, §14.12). It
   answers two questions on the owner's own phone before anything is built
   on them: does the phone hear well with speech kept on the device, and
   how long a pause should end listening (decision 82). It reads nothing
   from the sentence and saves nothing. It leaves the app before the
   release; the row in Settings that opens it says so. */

import { S, activeLists, lanesOf, allTags } from '../store.js';
import { engine, status, askPermission, installBrowserPack, listen, messageFor, PAUSE_MS } from '../speech.js';
import { buzz } from '../haptics.js';
import { esc } from '../util.js';
import { icon } from './icons.js';
import { overlay, toast } from './primitives.js';

const PAUSES = [500, 1000, 1500];
const SAY = [
  'Add buy milk to Home with high priority for tomorrow',
  'New task call the dentist on Friday at 3 pm',
  'Add pay rent to Work, in Backlog, due the 5th, every month',
  'Add a note about the dentist: ask for the x-ray',
  'Add a board called Garden with columns Ideas, Buying and Planting',
  'Mark buy milk as done',
  'Move call the dentist to In Progress',
  'Rename buy milk to buy oat milk',
  'Remind me about pay rent the day before',
  'Delete the board Garden',
];
const ENGINE_NAME = { native: 'The phone’s own speech recognition', browser: 'This browser’s speech recognition', none: 'None' };
const STATE_LINE = {
  ready: 'English works on this device without the internet.',
  unavailable: 'This device cannot recognise English without the internet. Typing would be used here.',
  downloadable: 'The browser can download its English speech pack (once).',
  downloading: 'The browser is downloading its English speech pack.',
  none: 'No speech recognition that stays on the device. Typing would be used here.',
};
const HOW = { pause: 'pause', tap: 'tap', device: 'ended by the device', no_words: 'no words heard', error: 'error', cancelled: 'cancelled' };
const secs = (ms) => (ms === null || ms === undefined ? '–' : `${(ms / 1000).toFixed(1)} s`);

/* kept while the app is open, so the owner can close the page and come back */
const results = [];
let pauseMs = PAUSE_MS;

export const voiceTestRowHTML = () => `
      <span class="section-title list-label" id="settings-voicetest">Testing</span>
      <div class="card list-card">
        <button type="button" class="set-row set-nav" data-open-voicetest aria-haspopup="dialog">
          <span class="lrow-icon">${icon('mic', 18)}</span>
          <span class="set-text">
            <span class="set-title">Voice test</span>
            <span class="set-sub set-long">For the 1.7.0 test build only. Removed before the release.</span>
          </span>
          ${icon('chevronRight', 18)}
        </button>
      </div>`;

export function bindVoiceTestRow(root) {
  root.querySelector('[data-open-voicetest]')?.addEventListener('click', openVoiceTest);
}

/* names the person uses, so the iPhone hears them better */
const hints = () => [
  ...activeLists().map((l) => l.name),
  ...activeLists().flatMap((l) => lanesOf(l.id).map((x) => x.name)),
  ...S.priorities.map((p) => p.name),
  ...allTags(),
];

export function openVoiceTest() {
  let session = null, st = null, live = '';
  const { ov, close } = overlay(`
    <div class="sheet voicetest" role="dialog" aria-labelledby="vt-title">
      <div class="sheet-handle"></div>
      <div class="sheet-head">
        <span class="section-title" id="vt-title">Voice test</span>
        <button class="icon-btn" data-close aria-label="Close">${icon('x')}</button>
      </div>
      <p class="sheet-text">Say one sentence, wait, and see what the device heard. Nothing is saved or added. Try a few with airplane mode on.</p>
      <div class="vt-status" data-status><span class="hint">Checking this device…</span></div>
      <div class="chip-group">
        <span class="microlabel">Stop after a pause of</span>
        <div class="segmented solid" role="radiogroup" aria-label="Pause" data-pauses>
          ${PAUSES.map((ms) => `<button class="seg" role="radio" data-pause="${ms}">${ms / 1000} s</button>`).join('')}
        </div>
      </div>
      <button class="btn btn-primary btn-block" data-listen disabled>${icon('mic', 18)} <span>Listen</span></button>
      <div class="vt-live" data-live aria-live="polite"></div>
      <details class="vt-say">
        <summary>Ten sentences to say</summary>
        <ol>${SAY.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
        <p class="hint">Use your own board, column and priority names where you can.</p>
      </details>
      <div data-results></div>
    </div>`, { onClose: () => session?.cancel() });
  const q = (s) => ov.querySelector(s);
  q('[data-close]').addEventListener('click', () => close());

  const drawPauses = () => ov.querySelectorAll('[data-pause]').forEach((b) => {
    const on = Number(b.dataset.pause) === pauseMs;
    b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on));
  });
  q('[data-pauses]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pause]'); if (!b || session) return;
    pauseMs = Number(b.dataset.pause); drawPauses();
  });

  const drawStatus = () => {
    const perm = st.permission ? ` · Permission: ${esc(st.permission)}` : '';
    q('[data-status]').innerHTML = `
      <div class="vt-line"><span class="microlabel">Engine</span> ${esc(ENGINE_NAME[st.engine])}${perm}</div>
      <div class="vt-line">${esc(STATE_LINE[st.state] || st.state)}</div>
      ${st.state === 'downloadable' ? '<button class="btn btn-secondary btn-sm" data-install>Download English speech</button>' : ''}`;
    q('[data-install]')?.addEventListener('click', async () => {
      q('[data-install]').disabled = true;
      const ok = await installBrowserPack();
      toast(ok ? 'English speech is on this device' : 'The English speech pack was not installed');
      await refresh();
    });
    q('[data-listen]').disabled = st.state !== 'ready';
  };
  const refresh = async () => { st = await status(); drawStatus(); };

  const drawResults = () => {
    q('[data-results]').innerHTML = results.length ? `
      <span class="microlabel">Heard</span>
      <ol class="vt-results">${results.map((r) => `
        <li><span class="vt-text">${r.text ? `“${esc(r.text)}”` : '<em>nothing</em>'}</span>
          <span class="hint">Ended: ${esc(HOW[r.how] || r.how)}${r.code ? ` (${esc(r.code)})` : ''} · first word ${secs(r.firstWordMs)} · total ${secs(r.totalMs)} · pause ${r.pauseMs / 1000} s</span></li>`).join('')}
      </ol>
      <div class="vt-actions">
        <button class="btn btn-secondary btn-sm" data-copy>Copy results</button>
        <button class="btn btn-secondary btn-sm" data-clear>Clear</button>
      </div>` : '';
    q('[data-copy]')?.addEventListener('click', copyResults);
    q('[data-clear]')?.addEventListener('click', () => { results.length = 0; drawResults(); });
  };

  const setButton = (listening) => {
    const b = q('[data-listen]');
    b.querySelector('span').textContent = listening ? 'Stop' : 'Listen';
    b.classList.toggle('btn-danger', listening);
    ov.querySelectorAll('[data-pause]').forEach((x) => { x.disabled = listening; });
  };

  q('[data-listen]').addEventListener('click', async () => {
    if (session) { session.tap(); return; }
    if (st.engine === 'native' && st.permission !== 'granted') {
      const p = await askPermission();
      await refresh();
      if (p !== 'granted') { q('[data-live]').textContent = messageFor('denied'); return; }
    }
    live = '';
    q('[data-live]').textContent = 'Listening…';
    setButton(true);
    buzz('LIGHT');                                   // listening starts (decision 83)
    const usedPause = pauseMs;
    session = listen({
      pauseMs: usedPause,
      hints: hints(),
      onWords: (t) => { live = t; q('[data-live]').textContent = t; },
      onEnd: (r) => {
        session = null;
        if (!ov.isConnected) return;
        setButton(false);
        if (r.how === 'cancelled') return;
        buzz('MEDIUM');                              // where the item would be saved
        results.unshift({ ...r, pauseMs: usedPause, at: Date.now() });
        q('[data-live]').textContent = r.how === 'error' ? messageFor(r.code) : r.text ? '' : 'Nothing was heard.';
        drawResults();
      },
    });
  });

  async function copyResults() {
    const lines = [
      `Voice test · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
      `Engine: ${ENGINE_NAME[st.engine]} · ${st.state}${st.permission ? ` · permission ${st.permission}` : ''} · ${navigator.userAgent}`,
      ...[...results].reverse().map((r, i) => `${i + 1}. "${r.text}" — ${HOW[r.how] || r.how}${r.code ? ` (${r.code})` : ''}, first word ${secs(r.firstWordMs)}, total ${secs(r.totalMs)}, pause ${r.pauseMs / 1000} s`),
    ];
    try { await navigator.clipboard.writeText(lines.join('\n')); toast('Results copied'); }
    catch { toast('Could not copy here. Take a screenshot instead.'); }
  }

  drawPauses();
  drawResults();
  refresh().catch(() => { st = { engine: engine(), state: 'none', permission: null }; drawStatus(); });
}
