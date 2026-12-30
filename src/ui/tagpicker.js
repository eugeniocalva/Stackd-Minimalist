/* Tag picker sheet: type a new tag or toggle one already used. Every change
   is saved immediately through onChange(tags). With a listId (a card), the
   board's own tags show first and "Other tags ›" shows the rest in place, as
   in New task (PRD 1.7.0 decisions 132 and 161); a note has no board and
   shows them all. */

import { allTags, boardTags, normalizeTags } from '../store.js';
import { esc } from '../util.js';
import { icon } from './icons.js';

/* onClose (optional): runs once the sheet is gone, to give focus back. 1.7.0 (BUG-37) */
export function openTagPicker({ tags, listId = null, onChange, onClose = null }) {
  let selected = [...tags];
  const has = (name) => selected.some((s) => s.toLowerCase() === name.toLowerCase());
  const pool = normalizeTags([...selected, ...allTags()]), own = listId ? boardTags(listId) : null;
  const first = own ? pool.filter((t) => own.has(t.toLowerCase()) || has(t)) : pool;   // fixed while open: a tag switched off stays where it was
  const rest = pool.filter((t) => !first.includes(t));
  let showAll = false;
  const shown = () => [...first, ...rest.filter((t) => showAll || has(t))];
  const hintText = () => (shown().length ? 'Tap to toggle' : rest.length ? 'No tags on this board yet' : 'No tags yet');
  const moreHTML = () => {
    const more = rest.filter((t) => !has(t)).length;
    return showAll ? '<button type="button" class="tag-more" data-tags-more aria-expanded="true">Fewer tags</button>'
      : more ? `<button type="button" class="tag-more" data-tags-more aria-expanded="false">Other tags (${more}) ${icon('chevronRight', 14)}</button>` : '';
  };
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `
  <div class="sheet" role="dialog" aria-label="Tags">
    <div class="sheet-handle"></div>
    <div class="sheet-head">
      <span class="section-title">Tags</span>
      <button class="icon-btn" data-close aria-label="Done">${icon('x')}</button>
    </div>
    <div class="quickadd">
      <input class="input" placeholder="New tag" data-tag-input autocapitalize="none" maxlength="30">
      <button class="btn btn-primary" data-tag-add>Add</button>
    </div>
    <div class="chip-group">
      <span class="microlabel" data-pool-hint></span>
      <div class="chip-row" data-pool></div>
      <div data-tags-more-wrap></div>
    </div>
  </div>`;
  document.body.appendChild(ov);
  const q = (s) => ov.querySelector(s);
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  q('[data-close]').addEventListener('click', close);
  const input = q('[data-tag-input]');
  const draw = () => {
    q('[data-pool-hint]').textContent = hintText();
    q('[data-pool]').innerHTML = shown().map((t) => chipHTML(t, has(t))).join('');
    q('[data-tags-more-wrap]').innerHTML = moreHTML();
  };
  draw();
  input.focus();
  q('[data-tags-more-wrap]').addEventListener('click', (e) => {
    if (!e.target.closest('[data-tags-more]')) return;
    showAll = !showAll; draw();
    q('[data-tags-more]')?.focus();
  });

  const emit = () => { selected = normalizeTags(selected); onChange(selected); };

  q('[data-pool]').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip'); if (!chip) return;
    const name = chip.dataset.val;
    if (has(name)) selected = selected.filter((s) => s.toLowerCase() !== name.toLowerCase());
    else selected.push(name);
    chip.classList.toggle('on', has(name));
    emit();
  });
  const add = () => {
    const [typed] = normalizeTags([input.value]);
    input.value = '';
    if (!typed) return;
    const name = [...first, ...rest].find((t) => t.toLowerCase() === typed.toLowerCase()) || typed;   // the spelling already in use
    if (!has(name)) { selected.push(name); emit(); }
    if (![...first, ...rest].includes(name)) first.unshift(name);
    draw();
    input.focus();
  };
  q('[data-tag-add]').addEventListener('click', add);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
}

const chipHTML = (name, on) => `<button class="chip ${on ? 'on' : ''}" data-val="${esc(name)}">#${esc(name)}</button>`;
