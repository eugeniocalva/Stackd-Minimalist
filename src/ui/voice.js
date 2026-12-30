/* Add by voice (PRD 1.7.0 §14, phases 11 and 12; decisions 77 to 87 and
   99 to 111). One sheet from the bottom: it listens, shows the words as they are
   heard, then turns into the card of what was understood. Nothing is saved
   until Add; a missing board is asked in a list over it. The sentence is
   read by src/voice/command.js and parse.js, on the device; no audio and no
   text leave it. It adds a task, a note or a board; changes one task; or
   deletes one task, note or board, always after its card, with Undo. */

import {
  S, isDesktop, addTask, addNote, addList, addLane, softDelete, softDeleteNote, softDeleteList,
  activeLists, allTags, nameTaken, DONE_LANE, reminderLabel, activeNotes, laneName,
  toggleDone, rollForward, undoRollForward, setTitle, setTags, setPriority, setSchedule, moveTask, moveToLane,
  taskFields, restoreTaskFields, restoreTask, restoreNote, restoreList, canRemoveList, taskById,
} from '../store.js';
import { todayISO, fmtDue, recurLabel } from '../dates.js';
import { esc } from '../util.js';
import { icon } from './icons.js';
import { overlay, toast } from './primitives.js';
import { openSchedule } from './schedule.js';
import { openTagPicker } from './tagpicker.js';
import { openSheet } from './addsheet.js';
import { buzz } from '../haptics.js';
import { machine, SAY_KEYS } from '../desktop.js';
import { engine, status, askPermission, listen, messageFor } from '../speech.js';
import { read as readSentence, changesFor, closest } from '../voice/command.js';
import { score } from '../voice/match.js';

/* the "What can I say?" list (decision 106) */
export const EXAMPLES = [
  ['Add', ['Add buy milk to Home for tomorrow', 'Add a note about parking: level 3, row B', 'Add a board called Garden with columns Ideas and Planting']],
  ['Change', ['Mark buy milk as done', 'Set call the dentist for Friday at 3 pm']],
  ['Delete', ['Delete buy milk']],
];
const shownExamples = () => EXAMPLES;

const onPhone = () => !!globalThis.Capacitor?.isNativePlatform?.();
const where = () => (onPhone() ? 'phone' : 'device');
const pad = (n) => String(n).padStart(2, '0');

/** What the sentence is read against: the person's own boards, columns, priorities and labels. */
export function voiceContext(now = new Date()) {
  return {
    today: todayISO(), now: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    currentListId: S.currentList,
    lists: activeLists().map((l) => ({ id: l.id, name: l.name, lanes: l.lanes.map((x) => ({ id: x.id, name: x.name })), shared: !!l.share })),
    priorities: S.priorities.map((p) => ({ id: p.id, name: p.name })),
    labels: allTags(),
    /* what a change or a delete can name: open and done tasks on live boards, notes (decision 79) */
    tasks: liveTasks().map((t) => ({ id: t.id, name: t.title, listId: t.listId, lane: t.lane, done: t.done, priority: t.priority,
      due: t.due, dueTime: t.dueTime, recur: t.recur, reminder: t.reminder ?? null, tags: [...(t.tags || [])], start: t.start })),
    notes: activeNotes().map((n) => ({ id: n.id, name: n.title || plainText(n.body).slice(0, 60) })),
  };
}
const liveTasks = () => { const live = new Set(activeLists().map((l) => l.id)); return S.tasks.filter((t) => t.status === 'active' && live.has(t.listId)); };
const plainText = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** The panel. `text` starts it on a typed sentence instead of listening;
    `typing` (a wide window: the sidebar's field and Ctrl+K, decision 156)
    puts the keyboard first and listens only when the microphone is pressed. */
export function openVoice({ text = null, typing = false } = {}) {
  const TITLE = typing ? 'Say or type' : 'Add by voice';
  let session = null, closed = false, heardText = '';
  const { ov, close } = overlay(`<div class="sheet voice-sheet" role="dialog" aria-modal="true" aria-label="${TITLE}"></div>`, {
    onClose: () => { closed = true; session?.cancel(); session = null; },
  });
  const sheet = ov.querySelector('.voice-sheet');
  const q = (s) => sheet.querySelector(s);
  const head = (label) => `
    <div class="sheet-handle"></div>
    <div class="sheet-head"><span class="section-title">${esc(label)}</span>
      <button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>`;
  const bindClose = () => q('[data-close]')?.addEventListener('click', () => close());

  /* ── 1 · listening ─────────────────────────────────────────────────── */
  function drawListen({ note = '', canListen = true } = {}) {
    sheet.innerHTML = `${head(TITLE)}
      <p class="v-privacy">${icon('lock', 14)} Your words stay on this ${where()}.</p>
      ${typing && !canListen ? '' : `<div class="v-heard" data-heard aria-live="polite">${heardText ? esc(heardText) : ''}</div>`}
      ${canListen ? `
      <div class="v-mic-wrap">
        <button class="v-mic" data-mic aria-label="Start listening">${icon('mic', 28)}</button>
        <span class="v-state" data-state>${esc(note || 'Tap to talk')}</span>
      </div>` : note ? `<p class="v-note" data-state>${esc(note)}</p>` : ''}
      <form class="v-type" data-type>
        <input class="input" name="t" aria-label="What to add, change or delete" placeholder="${typing ? 'Add buy milk to Home for tomorrow' : canListen ? 'Or type it here' : 'Type what to add'}" autocomplete="off" enterkeyhint="go" maxlength="400">
        <button class="v-go" aria-label="Read it">${icon('chevronRight')}</button>
      </form>
      <button class="v-link" data-examples>What can I say?</button>`;
    bindClose();
    q('[data-examples]').addEventListener('click', () => { session?.cancel(); openExamples(); });
    q('[data-type]').addEventListener('submit', (e) => {
      e.preventDefault();
      const t = q('[data-type] input').value.trim();
      if (!t) return;
      session?.cancel(); session = null;
      read(t);
    });
    q('[data-mic]')?.addEventListener('click', () => { if (session) session.tap(); else start(); });
  }

  /** The phone listens at once; a wide window waits for the keyboard, with
      the microphone there only when this computer can hear offline. */
  async function begin() {
    if (!typing) { drawListen(); start(); return; }
    drawListen({ canListen: false, note: '' });
    q('[data-type] input').focus();
    const st = await status().catch(() => null);
    if (closed || !q('[data-type]')) return;           // already reading what was typed
    const typed = q('[data-type] input').value;
    drawListen(st?.state === 'ready' ? {} : { canListen: false, note: `This ${machine()} can’t listen without the internet, so type it.` });
    const input = q('[data-type] input'); input.value = typed; input.focus();
  }

  function setListening(on, note) {
    const mic = q('[data-mic]'); if (!mic) return;
    mic.classList.toggle('on', on);
    mic.setAttribute('aria-label', on ? 'Stop listening' : 'Start listening');
    q('[data-state]').textContent = note ?? (on ? 'Listening… pause to finish, or tap' : 'Tap to talk');
  }

  async function start() {
    if (session || closed) return;
    const st = await status().catch(() => ({ engine: engine(), state: 'none', permission: null }));
    if (closed) return;
    if (st.state !== 'ready') {
      drawListen({ canListen: false, note: st.state === 'none'
        ? `This ${where()} can't listen without the internet, so type what to add.`
        : 'English speech is not on this device. Type what to add, or add English in the device\'s settings.' });
      q('[data-type] input').focus();
      return;
    }
    if (st.engine === 'native' && st.permission !== 'granted') {
      const p = await askPermission();
      if (closed) return;
      if (p !== 'granted') { setListening(false, `${messageFor('denied')} You can switch it on in Settings, or type.`); return; }
    }
    heardText = '';
    q('[data-heard]').textContent = '';
    setListening(true);
    buzz('LIGHT');                                   // listening starts (decision 83)
    session = listen({
      hints: hints(),
      onWords: (t) => { heardText = t; const h = q('[data-heard]'); if (h) h.textContent = t; },
      onEnd: (r) => {
        session = null;
        if (closed || r.how === 'cancelled') return;
        if (r.how === 'error') { setListening(false, messageFor(r.code)); return; }
        if (!r.text?.trim()) { setListening(false, 'Nothing was heard. Tap to try again.'); return; }
        read(r.text);
      },
    });
  }

  /* ── 2 · reading ───────────────────────────────────────────────────── */
  function read(sentence) {
    heardText = sentence;
    const ctx = voiceContext();
    const r = readSentence(sentence, ctx);
    if (r.kind === 'change') return changeCard(r, ctx);
    if (r.kind === 'delete') return deleteCard(r, ctx);
    if (r.kind === 'task') return taskCard(r);
    if (r.kind === 'note') return noteCard(r);
    if (r.kind === 'board') return boardCard(r);
    return notUnderstood(sentence);
  }

  function notUnderstood(sentence) {
    sheet.innerHTML = `${head(TITLE)}
      <h3 class="v-title">I didn't understand that</h3>
      <p class="v-said">You said: <q>${esc(sentence)}</q></p>
      <div class="v-actions"><button class="btn btn-secondary" data-form>Open the form</button><button class="btn btn-primary" data-again>Try again</button></div>
      <button class="v-link" data-examples>What can I say?</button>`;
    bindClose();
    q('[data-form]').addEventListener('click', () => { close(); openSheet(); });
    q('[data-again]').addEventListener('click', () => { heardText = ''; begin(); });
    q('[data-examples]').addEventListener('click', openExamples);
  }

  const said = () => `<p class="v-said">You said: <q>${esc(heardText)}</q></p>`;
  const notes = (list) => (list?.length ? `<ul class="v-notes">${list.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '');
  const row = (key, ic, label, value, { muted = false, warn = false } = {}) => `
    <button class="v-row${warn ? ' warn' : ''}" data-row="${key}">
      <span class="k">${icon(ic, 16)}${esc(label)}</span>
      <span class="v${muted ? ' muted' : ''}">${esc(value)}</span>${icon('chevronRight', 18)}
    </button>`;

  /* ── 3 · the task card (decision 101) ──────────────────────────────── */
  function taskCard(r) {
    const d = {
      title: r.title, listId: r.board?.id || null, lane: r.lane?.id || null,
      priority: r.priority?.id || 'none', due: r.due, dueTime: r.dueTime, recur: r.recur || 'none',
      reminder: r.reminder ?? null, start: null,
      tags: (r.labels || []).map((l) => l.name),
      needDate: r.needs.includes('date'), more: false,
    };
    const extraNotes = [...(r.notes || [])];
    if (r.priorityChoices?.length && !r.priority) extraNotes.push(`More than one priority sounds like "${r.prioritySaid}". Pick one.`);

    const list = () => activeLists().find((l) => l.id === d.listId);
    const laneOf = () => list()?.lanes.find((x) => x.id === d.lane) || list()?.lanes.find((x) => x.id !== DONE_LANE);
    const draw = () => {
      const l = list();
      const pr = S.priorities.find((p) => p.id === d.priority);
      const showAll = d.more;
      /* More names only what is not shown yet */
      const hidden = [d.recur === 'none' && 'Repeat', !d.tags.length && 'Labels', d.reminder === null && 'Reminder'].filter(Boolean)
        .map((w, i) => (i ? w.toLowerCase() : w));
      const dueText = d.due ? dueLabel(d.due, d.dueTime) : d.needDate ? 'Pick a date for the reminder' : 'None';
      sheet.innerHTML = `${head('New task')}
        <input class="input sheet-title" data-title value="${esc(d.title)}" placeholder="What needs doing?" maxlength="200" aria-label="Title">
        <div class="v-rows">
          ${row('board', 'board', 'Board', l ? l.name : 'Pick a board', { warn: !l })}
          ${row('lane', 'listDots', 'Column', l ? laneOf()?.name || '' : '—', { muted: !l })}
          ${row('priority', 'flag', 'Priority', pr ? pr.name : 'None', { muted: !pr })}
          ${row('due', 'calendar', 'Due', dueText, { muted: !d.due && !d.needDate, warn: !d.due && d.needDate })}
          ${showAll || d.recur !== 'none' ? row('recur', 'repeat', 'Repeat', recurLabel(d.recur), { muted: d.recur === 'none' }) : ''}
          ${showAll || d.tags.length ? row('tags', 'tag', 'Labels', d.tags.length ? d.tags.map((t) => `#${t}`).join(' ') : 'None', { muted: !d.tags.length }) : ''}
          ${showAll || d.reminder !== null ? row('reminder', 'zap', 'Reminder', reminderLabel(d.reminder), { muted: d.reminder === null }) : ''}
          ${showAll || !hidden.length ? '' : row('more', 'more', 'More', hidden.join(', '), { muted: true })}
        </div>
        ${notes(extraNotes)}
        ${said()}
        <div class="v-actions"><button class="btn btn-secondary" data-cancel>Cancel</button><button class="btn btn-primary" data-add>Add task</button></div>
        <button class="v-link" data-full>Edit in full</button>`;
      bindClose();
      const okAdd = () => { q('[data-add]').disabled = !d.title.trim() || !list() || (d.needDate && !d.due); };
      okAdd();
      q('[data-title]').addEventListener('input', (e) => { d.title = e.target.value; okAdd(); });
      q('[data-cancel]').addEventListener('click', () => close());
      q('[data-full]').addEventListener('click', () => {
        close();
        openSheet({ lane: d.lane || undefined, initial: { title: d.title.trim(), listId: d.listId, due: d.due, dueTime: d.dueTime, recur: d.recur, reminder: d.reminder, priority: d.priority, tags: d.tags } });
      });
      q('[data-add]').addEventListener('click', save);
      sheet.querySelectorAll('[data-row]').forEach((b) => b.addEventListener('click', () => edit(b.dataset.row)));
    };

    async function edit(key) {
      if (key === 'more') { d.more = true; draw(); return; }
      if (key === 'board') {
        const id = await whichBoard({ said: r.boardSaid, choices: r.boardChoices });
        if (id) { d.listId = id; d.lane = r.laneSaid ? (list()?.lanes.find((x) => score(r.laneSaid, x.name) >= 0.8)?.id || null) : null; }
        draw(); return;
      }
      if (key === 'lane') {
        if (!list()) return edit('board');
        const id = await pickFrom('Which column?', '', list().lanes.map((x) => ({ id: x.id, label: x.name, note: x.id === laneOf()?.id ? 'Chosen' : '' })));
        if (id) d.lane = id;
        draw(); return;
      }
      if (key === 'priority') {
        const id = await pickFrom('Which priority?', '', [...S.priorities, { id: 'none', name: 'None' }].map((p) => ({ id: p.id, label: p.name, note: p.id === d.priority ? 'Chosen' : '' })));
        if (id) d.priority = id;
        draw(); return;
      }
      if (key === 'tags') {
        openTagPicker({ tags: [...d.tags], listId: d.listId, onChange: (tags) => { d.tags = [...tags]; }, onClose: draw });
        return;
      }
      /* due, repeat, reminder: the schedule sheet, as on the New task sheet */
      openSchedule({
        schedule: d,
        onSave: (sch) => { Object.assign(d, sch); draw(); },
        onRemove: () => { Object.assign(d, { due: null, dueTime: null, recur: 'none', reminder: null }); draw(); },
      });
    }

    function save() {
      const t = addTask({ listId: d.listId, title: d.title.trim(), priority: d.priority, tags: d.tags, due: d.due, dueTime: d.dueTime, recur: d.recur, reminder: d.reminder, lane: laneOf()?.id });
      if (!t) return;
      const name = list()?.name || '';
      done(`Added “${t.title}” to ${name}`, () => softDelete(t.id));
    }

    draw();
    /* no board said, or one that does not exist: asked at once (decision 76) */
    if (!d.listId) edit('board');
  }

  /* ── the note card ─────────────────────────────────────────────────── */
  function noteCard(r) {
    const d = { title: r.title || '', body: r.body || '' };
    sheet.innerHTML = `${head('New note')}
      <input class="input sheet-title" data-title value="${esc(d.title)}" placeholder="Title" maxlength="200" aria-label="Title">
      <textarea class="input v-body" data-body rows="4" placeholder="Text (optional)" aria-label="Text">${esc(d.body)}</textarea>
      ${notes(r.notes)}
      ${said()}
      <div class="v-actions"><button class="btn btn-secondary" data-cancel>Cancel</button><button class="btn btn-primary" data-add>Add note</button></div>`;
    bindClose();
    const ok = () => { q('[data-add]').disabled = !d.title.trim() && !d.body.trim(); };
    ok();
    q('[data-title]').addEventListener('input', (e) => { d.title = e.target.value; ok(); });
    q('[data-body]').addEventListener('input', (e) => { d.body = e.target.value; ok(); });
    q('[data-cancel]').addEventListener('click', () => close());
    q('[data-add]').addEventListener('click', () => {
      const body = d.body.trim() ? `<p>${esc(d.body.trim())}</p>` : '';
      const n = addNote({ title: d.title.trim(), body });
      if (!n) return;
      done(`Added the note “${n.title || 'Untitled'}”`, () => softDeleteNote(n.id));
    });
  }

  /* ── the board card ────────────────────────────────────────────────── */
  function boardCard(r) {
    const d = { name: r.name || '', columns: [...(r.columns || [])] };
    const cols = () => (d.columns.length ? d.columns : ['Backlog', 'In Progress']);
    const draw = () => {
      const taken = d.name.trim() && nameTaken('board', d.name.trim());
      sheet.innerHTML = `${head('New board')}
        <input class="input sheet-title" data-title value="${esc(d.name)}" placeholder="Board name" maxlength="80" aria-label="Board name">
        <div class="v-rows">
          <div class="v-row static"><span class="k">${icon('listDots', 16)}Columns</span><span class="v">${esc([...cols(), 'Done'].join(' · '))}</span></div>
        </div>
        ${notes([...(r.notes || []).filter((n) => !/^There is already/.test(n)), ...(taken ? [`There is already a board called ${d.name.trim()}.`] : [])])}
        ${said()}
        <div class="v-actions"><button class="btn btn-secondary" data-cancel>Cancel</button><button class="btn btn-primary" data-add ${!d.name.trim() || taken ? 'disabled' : ''}>Add board</button></div>`;
      bindClose();
      q('[data-title]').addEventListener('change', (e) => { d.name = e.target.value; draw(); q('[data-title]').focus(); });
      q('[data-title]').addEventListener('input', (e) => { d.name = e.target.value; q('[data-add]').disabled = !d.name.trim() || nameTaken('board', d.name.trim()); });
      q('[data-cancel]').addEventListener('click', () => close());
      q('[data-add]').addEventListener('click', () => {
        const name = d.name.trim();
        if (!name || nameTaken('board', name)) return;
        const l = addList(name);
        if (!l) return;
        if (d.columns.length) {
          l.lanes = l.lanes.filter((x) => x.id === DONE_LANE);
          d.columns.forEach((c) => addLane(l.id, c));
        }
        done(`Added the board “${name}”`, () => softDeleteList(l.id));
      });
    };
    draw();
  }

  /* ── which one, when the name said is not one clear match (§14.5) ──── */
  async function resolve(target, pool, noun) {
    if (target.item) return target.item;
    const list = target.choices.length ? target.choices : (closest(target.said, pool, 30).length ? closest(target.said, pool, 30) : pool.slice(0, 30));
    const sub = target.choices.length > 1 ? `More than one ${noun} sounds like “${target.said}”.`
      : target.said ? `No ${noun} is called “${target.said}”.` : `Which ${noun}?`;
    const id = await pickFrom(`Which ${noun}?`, sub, list.map((x) => ({ id: x.id, label: x.name, note: x.listId ? (activeLists().find((l) => l.id === x.listId)?.name || '') : '' })));
    return id ? pool.find((x) => x.id === id) : null;
  }

  const preview = (title, tag) => `<div class="v-preview"><span class="circ" aria-hidden="true"></span><div><div class="t">${esc(title)}</div>${tag ? `<span class="tag">${esc(tag)}</span>` : ''}</div></div>`;
  const boardName = (id) => activeLists().find((l) => l.id === id)?.name || '';

  /* ── 4 · a change (decisions 77, 101, 109 to 111) ──────────────────── */
  async function changeCard(r, ctx) {
    sheet.innerHTML = `${head('Change task')}${said()}`; bindClose();
    const task = await resolve(r.target, ctx.tasks, 'task');
    if (closed) return;
    if (!task) { close(); return; }
    const fmt = {
      due: (due, time) => (due ? dueLabel(due, time) : 'None'),
      priority: (id) => S.priorities.find((p) => p.id === id)?.name || 'None',
      recur: (v) => recurLabel(v), reminder: (v) => reminderLabel(v),
      tags: (tags) => (tags.length ? tags.map((t) => `#${t}`).join(' ') : 'None'),
      lane: (listId, lane) => laneName(listId, lane),
      where: (listId, lane) => `${boardName(listId)} · ${laneName(listId, lane)}`,
    };
    let lines = changesFor(task, r, ctx, fmt);
    const LABEL = { done: 'Status', title: 'Title', tags: 'Labels', move: 'Board', lane: 'Column', priority: 'Priority', due: 'Due', recur: 'Repeat', reminder: 'Reminder' };
    const ICON = { done: 'check', title: 'text', tags: 'tag', move: 'board', lane: 'listDots', priority: 'flag', due: 'calendar', recur: 'repeat', reminder: 'zap' };
    const draw = () => {
      const needDate = lines.some((l) => l.needsDate);
      sheet.innerHTML = `${head('Change task')}
        ${preview(task.name, boardName(task.listId))}
        ${lines.length ? `<div class="v-rows">${lines.map((l, i) => `
          <${l.needsDate ? `button data-line="${i}"` : 'div'} class="v-row${l.needsDate ? ' warn' : ' static'}">
            <span class="k">${icon(ICON[l.field], 16)}${LABEL[l.field]}</span>
            <span class="v ba"><span class="old">${esc(l.from)}</span><span aria-label="becomes">→</span><span>${esc(l.needsDate ? 'Pick a date first' : l.to)}</span></span>
          </${l.needsDate ? 'button' : 'div'}>`).join('')}</div>` : `<p class="v-note">Nothing would change: that is how the task is already.</p>`}
        ${notes(r.notes)}
        ${said()}
        <div class="v-actions"><button class="btn btn-secondary" data-cancel>Cancel</button>${lines.length ? `<button class="btn btn-primary" data-ok ${needDate ? 'disabled' : ''}>Change</button>` : ''}</div>`;
      bindClose();
      q('[data-cancel]').addEventListener('click', () => close());
      q('[data-ok]')?.addEventListener('click', apply);
      sheet.querySelectorAll('[data-line]').forEach((b) => b.addEventListener('click', () => {
        const l = lines[Number(b.dataset.line)];
        openSchedule({ schedule: { ...l.value, start: task.start }, onSave: (sch) => { lines = changesFor({ ...task }, { ...r, parts: { ...r.parts, said: ['date', 'time', 'repeat', 'reminder'], due: sch.due, dueTime: sch.dueTime, recur: sch.recur, reminder: sch.reminder } }, ctx, fmt); draw(); } });
      }));
    };
    function apply() {
      const before = taskFields(task.id);
      if (!before) { close(); return; }
      let undo = () => restoreTaskFields(task.id, before), next = null;
      for (const l of lines) {
        if (l.field === 'done') {
          const t = taskById(task.id);
          if (l.value && !t.done && t.recur !== 'none' && t.due) { const rf = rollForward(task.id); if (rf) { undo = () => undoRollForward(task.id, rf.prev); next = rf.next?.due; } }
          else if (l.value !== t.done) toggleDone(task.id);
        } else if (l.field === 'title') setTitle(task.id, l.value);
        else if (l.field === 'tags') setTags(task.id, l.value);
        else if (l.field === 'priority') setPriority(task.id, l.value);
        else if (l.field === 'move') moveTask(task.id, l.value.listId, l.value.lane);
        else if (l.field === 'lane') moveToLane(task.id, l.value);
      }
      const sch = lines.find((l) => ['due', 'recur', 'reminder'].includes(l.field))?.value;
      if (sch) setSchedule(task.id, { start: taskById(task.id)?.start ?? null, ...sch });
      const what = lines.length === 1 && lines[0].field === 'done'
        ? (lines[0].value ? (next ? `Done: “${task.name}” · next ${dueLabel(next)}` : `Done: “${task.name}”`) : `Reopened “${task.name}”`)
        : `Changed “${task.name}”`;   /* a repeating task is never done: it moves to its next date, as by hand */
      done(what, undo);
    }
    draw();
  }

  /* ── 5 · a delete (decisions 78 and 108) ───────────────────────────── */
  async function deleteCard(r, ctx) {
    const noun = r.what;
    const pool = noun === 'note' ? ctx.notes : noun === 'board' ? ctx.lists : ctx.tasks;
    sheet.innerHTML = `${head(`Delete ${noun}`)}${said()}`; bindClose();
    const item = await resolve(r.target, pool, noun);
    if (closed) return;
    if (!item) { close(); return; }
    let body = 'It goes to Deleted, where you can restore it.', blocked = false;
    if (noun === 'board') {
      const count = liveTasks().filter((t) => t.listId === item.id).length;
      if (item.shared) { blocked = true; body = 'Shared boards are deleted or left from the board\'s menu, not by voice.'; }
      else if (!canRemoveList(item.id)) { blocked = true; body = 'It is your only board, so it can\'t be deleted.'; }
      else body = `${count ? `Its ${count} task${count === 1 ? '' : 's'} go${count === 1 ? 'es' : ''} with it. ` : ''}It goes to Deleted, where you can restore it.`;
    }
    sheet.innerHTML = `${head(`Delete ${noun}`)}
      ${preview(item.name, noun === 'task' ? boardName(item.listId) : noun === 'board' && item.shared ? 'Shared' : '')}
      <p class="v-sub">${esc(body)}</p>
      ${notes(r.notes)}
      ${said()}
      <div class="v-actions"><button class="btn btn-secondary" data-cancel>${blocked ? 'OK' : 'Cancel'}</button>${blocked ? '' : '<button class="btn btn-danger" data-ok>Delete</button>'}</div>`;
    bindClose();
    q('[data-cancel]').addEventListener('click', () => close());
    q('[data-cancel]').focus();                       // a misheard word never deletes on Enter (§14.6)
    q('[data-ok]')?.addEventListener('click', () => {
      if (noun === 'task') { if (softDelete(item.id)) done(`Deleted “${item.name}”`, () => restoreTask(item.id, { keepPosition: true })); }
      else if (noun === 'note') { if (softDeleteNote(item.id)) done(`Deleted the note “${item.name}”`, () => restoreNote(item.id)); }
      else if (softDeleteList(item.id)) done(`Deleted the board “${item.name}”`, () => restoreList(item.id));
    });
  }

  /* ── after any of them (decisions 83 and 86) ───────────────────────── */
  function done(message, undo) {
    close();
    buzz('MEDIUM');
    toast(message, { action: { label: 'Undo', onClick: undo } });
  }

  if (text !== null) read(text);
  else begin();
  return { close };
}

/** "Tomorrow · Sat 26 Dec 15:00": the app's own word, then the day itself (the mock-up, decision 101). */
function dueLabel(due, dueTime) {
  const { label, days } = fmtDue(due);
  const day = new Date(`${due}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const words = days >= 0 && days < 7 ? `${label === day.split(' ')[0] ? '' : `${label} · `}${day}` : day;
  return dueTime ? `${words}, ${dueTime}` : words;
}

/** The names that help the phone hear them. */
function hints() {
  const c = voiceContext();
  return [...c.lists.map((l) => l.name), ...c.lists.flatMap((l) => l.lanes.map((x) => x.name)), ...c.priorities.map((p) => p.name), ...c.labels];
}

/** "Which board?" (decision 102): a list in a sheet, the closest names to
    what was said first, or the open board first when none was said. */
export function whichBoard({ said = null, choices = [] } = {}) {
  const boards = activeLists().map((l) => ({ id: l.id, name: l.name, shared: !!l.share }));
  const rank = (b) => (said ? Math.max(score(said, b.name), choices.some((c) => c.id === b.id) ? 0.9 : 0) : b.id === S.currentList ? 2 : 0);
  const ordered = [...boards].sort((a, b) => rank(b) - rank(a));
  const sub = said
    ? (choices.length ? `More than one board sounds like “${said}”.` : `You said “${said}”. No board has that name.`)
    : 'Which board should it go on?';
  return pickFrom('Which board?', sub, ordered.map((b) => ({ id: b.id, label: b.name, note: b.id === S.currentList ? 'Open now' : b.shared ? 'Shared' : '' })));
}

/** One row per choice; resolves with the id, or null when closed. */
function pickFrom(title, sub, items) {
  return new Promise((resolve) => {
    let picked = null;
    const { ov, close } = overlay(`
      <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet-handle"></div>
        <div class="sheet-head"><span class="section-title">${esc(title)}</span><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
        ${sub ? `<p class="v-sub">${esc(sub)}</p>` : ''}
        <div class="pick-list">${items.map((it) => `<button class="pick" data-id="${esc(it.id)}"><span class="dot"></span><span class="pick-name">${esc(it.label)}</span>${it.note ? `<small>${esc(it.note)}</small>` : ''}</button>`).join('')}</div>
        <button class="btn btn-secondary btn-block" data-close>Cancel</button>
      </div>`, { onClose: () => resolve(picked) });
    ov.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => close()));
    ov.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => { picked = b.dataset.id; close(); }));
    ov.querySelector('[data-id]')?.focus();
  });
}

/** "What can I say?" (decisions 84 and 106). */
export function openExamples() {
  const { ov, close } = overlay(`
    <div class="sheet" role="dialog" aria-modal="true" aria-label="What can I say?">
      <div class="sheet-handle"></div>
      <div class="sheet-head"><span class="section-title">What can I say?</span><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
      ${shownExamples().map(([group, lines]) => `<div class="say-group"><span class="microlabel">${esc(group)}</span>${lines.map((l) => `<div class="say">${esc(l)}</div>`).join('')}</div>`).join('')}
      <p class="tip">${isDesktop.matches ? `${SAY_KEYS.replace('Ctrl ', 'Ctrl + ')} opens this from anywhere.` : `${icon('plus', 14)} Press and hold + to start talking straight away.`}</p>
    </div>`);
  ov.querySelector('[data-close]').addEventListener('click', () => close());
  ov.querySelector('[data-close]').focus();
}
