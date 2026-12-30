/* The formatting buttons under a description and a note, and what makes
   lists easy to write (PRD 1.7.0 decision 157): "- " or "1. " at the start of
   a line starts one, Tab and Shift+Tab move an item in and out. Enter in an
   item, and Enter in an empty one to leave the list, are the browser's own. */

import { FORMATS, LISTS, exec } from '../richtext.js';
import { icon } from './icons.js';

export const formatButtonsHTML = () => FORMATS.map(([cmd, label, glyph]) =>
  `<button type="button" class="ne-tool ne-fmt" data-fmt="${cmd}" aria-pressed="false" aria-label="${label}" title="${label}"><span class="fmt-glyph fmt-${cmd}">${glyph}</span></button>`).join('')
  + '<span class="fmt-gap" aria-hidden="true"></span>'
  + LISTS.map(([cmd, label, name]) =>
    `<button type="button" class="ne-tool ne-fmt" data-fmt="${cmd}" aria-pressed="false" aria-label="${label}" title="${label}">${icon(name, 20)}</button>`).join('');

/** What is before the caret when it starts a list, else null. */
export const listMark = (before) => (/^[-*•][ \u00a0]$/.test(before) ? 'insertUnorderedList' : /^1[.)][ \u00a0]$/.test(before) ? 'insertOrderedList' : null);

const itemAt = (body) => {
  const n = getSelection()?.anchorNode;
  const li = (n?.nodeType === 1 ? n : n?.parentElement)?.closest('li');
  return li && body.contains(li) ? li : null;
};

/** changed() is called after an edit made here, as after typing. */
export function bindLists(body, changed = () => {}) {
  body.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
    const li = itemAt(body);
    if (!li) return;                                  // outside a list Tab moves on, as everywhere
    e.preventDefault();
    /* the first item has nothing above it to go under */
    if (!e.shiftKey && !li.previousElementSibling) return;
    exec(e.shiftKey ? 'outdent' : 'indent');
    changed();
  });
  body.addEventListener('input', (e) => {
    if (e.inputType !== 'insertText' || !/^[ \u00a0]$/.test(e.data || '') || itemAt(body)) return;
    const s = getSelection(), n = s.anchorNode;
    if (!s.isCollapsed || n?.nodeType !== 3) return;
    const cmd = listMark(n.data.slice(0, s.anchorOffset));
    /* only at the start of a line: nothing, a break or a block before it */
    const before = n.previousSibling;
    const starts = (!before || ['BR', 'DIV', 'P', 'UL', 'OL'].includes(before.nodeName)) && (n.parentNode === body || ['DIV', 'P'].includes(n.parentNode.nodeName));
    if (!cmd || !starts) return;
    const r = document.createRange();
    r.setStart(n, 0); r.setEnd(n, s.anchorOffset);
    s.removeAllRanges(); s.addRange(r);
    document.execCommand('delete');
    exec(cmd);
    changed();
  });
}
