/* Note bodies and descriptions are a sanitised HTML subset (PRD-notes §05):
   text, <br>, <b>, <i>, <u>, <s>, and lists: <ul>, <ol>, <li> (PRD 1.7.0
   decision 157). The sanitiser is pure string work with a small
   tokenizer, no DOM, so scripts/check-text.mjs runs it under Node and the
   app never round-trips untrusted markup through innerHTML. Every body
   satisfies sanitize(body) === body. The inline-style commands at the bottom
   are the one DOM-touching part (used by the editor only). */

/** Tags a body may contain (PRD-notes Q10). */
export const ALLOWED_TAGS = ['br', 'b', 'i', 'u', 's', 'ul', 'ol', 'li'];

/* Tag names mapped onto the subset; anything else is dropped (its text stays). */
const INLINE_MAP = Object.assign(Object.create(null), { b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u', s: 's', strike: 's', del: 's' });   // no prototype: <constructor> is not a tag
/** The same rules until they change nothing: taking one thing away can bare another. */
const settle = (html, rules) => { for (let was = null; was !== html;) { was = html; html = rules(html); } return html; };
const noEmpty = (html) => html.replace(/<([bius])><\/\1>/g, '');   // formatting around nothing
/* Block-level boundaries become a line break. */
const BLOCK = new Set(['p', 'div', 'li', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'section', 'article']);
/* 1.7.0 (BUG-67): table cells are kept apart by a space ("Milk 2", not "Milk2") */
const CELL = new Set(['td', 'th']);
/* Whole elements whose content is never text. */
const DROP_CONTENT = /<(script|style|head|title|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\/?([a-zA-Z][a-zA-Z0-9]*)(?:\s[^>]*)?\/?>|<[^>]*>/g;

/* 1.7.0 (BUG-27): a numeric reference to no character (above U+10FFFF, a
   surrogate, 0) made String.fromCodePoint throw, and every row, search and
   Notes list stopped drawing. It reads as U+FFFD, as it does in a browser. */
const numRef = (e) => (e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
const isChar = (c) => Number.isFinite(c) && c > 0 && c <= 0x10ffff && (c < 0xd800 || c > 0xdfff);

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escText = (s) => s.replace(/[<>"']/g, (c) => ESC[c]).replace(/&(?!#?\w+;)/g, '&amp;')
  .replace(/&(#x[0-9a-f]+|#\d+);/gi, (all, e) => (isChar(numRef(e)) ? all : '&#xFFFD;'));   // 1.7.0 (BUG-27)

/** Keep ALLOWED_TAGS, map known synonyms onto them, turn block boundaries
    into <br>, drop attributes and every other tag (text kept), balance the
    result and trim leading/trailing breaks. Idempotent. */
export function sanitize(html) {
  const src = String(html ?? '').replace(DROP_CONTENT, '');
  if (HAS_LIST.test(src)) return linesToHtml(parseLines(src));
  const out = [];
  const open = [];               // stack of allowed inline tags currently open
  let last = 0, atStart = true, boundary = false, cell = false;
  /* a block boundary (</div><div>, </p><p>) is one break, emitted only once
     real content follows; an explicit <br> consumes it. 1.7.0 (BUG-67): a
     cell boundary (</td><td>) is one space, unless a space or break is there */
  const flushBoundary = () => {
    if (boundary && !atStart) out.push('<br>');
    else if (cell && !atStart && !/(?:\s|<br>)$/.test(out[out.length - 1] || '')) out.push(' ');
    boundary = false; cell = false;
  };
  const pushText = (text) => {
    if (!text) return;
    if (!text.trim() && (boundary || cell)) return;   // 1.7.0 (BUG-67): indents between rows and cells (Excel) are not text
    if (text.trim()) { flushBoundary(); atStart = false; }
    out.push(escText(text));
  };
  const closeTo = (name) => {
    const i = open.lastIndexOf(name);
    if (i === -1) return;
    while (open.length > i) out.push(`</${open.pop()}>`);
  };
  for (const m of src.matchAll(TOKEN)) {
    pushText(src.slice(last, m.index));
    last = m.index + m[0].length;
    const raw = m[1] ? m[1].toLowerCase() : null;
    if (!raw) continue;                                   // comment / junk
    const closing = m[0][1] === '/';
    if (raw === 'br') { if (ALLOWED_TAGS.includes('br') && !atStart) out.push('<br>'); boundary = false; cell = false; continue; }
    if (BLOCK.has(raw)) { boundary = true; continue; }    // open or close
    if (CELL.has(raw)) { cell = true; continue; }         // 1.7.0 (BUG-67)
    const mapped = INLINE_MAP[raw];
    if (!mapped || !ALLOWED_TAGS.includes(mapped)) continue;
    if (closing) closeTo(mapped);
    else if (!open.includes(mapped)) { flushBoundary(); out.push(`<${mapped}>`); open.push(mapped); }
  }
  pushText(src.slice(last));
  while (open.length) out.push(`</${open.pop()}>`);
  return settle(out.join(''), (html) => noEmpty(html)
    .replace(/^(?:\s|<br>)+/, '')                         // leading breaks / space
    .replace(/(?:<br>|\s)+((?:<\/[bius]>)*)$/, '$1')      // trailing breaks / space, also inside closing tags
    .replace(/(?:<br>){3,}/g, '<br><br>'));               // at most one blank line
}

/* ── Lists (PRD 1.7.0 decision 157) ──────────────────────────────────────
   Text with a list in it is read as lines: { path, item, html }. path is the
   lists the line is in, from the outside (['ul', 'ol']; [] is plain text);
   item says it starts an item (a second line of an item does not); html is
   its inline markup. Browsers and other apps nest and wrap lists in many
   ways; written back from lines there is one way only, so what is kept is
   always the same markup and sanitize() stays idempotent. */
const HAS_LIST = /<[uo]l[\s>]/i;
const MAX_DEPTH = 5;

function parseLines(src) {
  const lines = [], lists = [], open = [];
  let cur = null, item = false, cell = false, last = 0;
  const finish = () => {
    if (!cur) return;
    cur.html = settle(cur.html + [...open].reverse().map((t) => `</${t}>`).join(''), (html) => noEmpty(html).replace(/\s+((?:<\/[bius]>)*)$/, '$1'));
    if (cur.html) lines.push(cur);
    cur = null; cell = false;
  };
  const text = (t) => {
    if (!t) return;
    t = t.replace(/[\r\n]+/g, ' ');
    if (!cur) {
      if (!t.trim()) return;
      t = t.replace(/^\s+/, '');
      cur = { path: [...lists], item: item && lists.length > 0, html: open.map((x) => `<${x}>`).join('') };
      item = false;
    } else if (cell && t.trim() && !/\s$/.test(cur.html)) cur.html += ' ';
    if (t.trim()) cell = false;
    cur.html += escText(t);
  };
  for (const m of src.matchAll(TOKEN)) {
    text(src.slice(last, m.index));
    last = m.index + m[0].length;
    const raw = m[1] ? m[1].toLowerCase() : null;
    if (!raw) continue;
    const closing = m[0][1] === '/';
    if (raw === 'ul' || raw === 'ol') {
      finish(); item = false;
      if (!closing) lists.push(raw);
      else if (lists.includes(raw)) lists.length = lists.lastIndexOf(raw);
    } else if (raw === 'li') { finish(); item = !closing; }
    else if (raw === 'br') { if (cur) finish(); else if (!lists.length) lines.push({ path: [], item: false, html: '' }); }
    else if (BLOCK.has(raw)) finish();
    else if (CELL.has(raw)) cell = true;
    else if (INLINE_MAP[raw]) {
      const tag = INLINE_MAP[raw];
      if (!closing) { if (!open.includes(tag)) { open.push(tag); if (cur) cur.html += `<${tag}>`; } }
      else if (open.includes(tag)) for (let t; t !== tag;) { t = open.pop(); if (cur) cur.html += `</${t}>`; }
    }
  }
  text(src.slice(last));
  finish();
  return lines;
}

/** Lines → the one way they are written. */
export function linesToHtml(input) {
  const blank = (l) => !l.html && !l.path.length;
  const lines = input.filter((l, i) => l.html || (blank(l) && !(i && blank(input[i - 1]))));
  while (lines.length && blank(lines[0])) lines.shift();
  while (lines.length && blank(lines.at(-1))) lines.pop();
  const out = [], stack = [];
  const closeTo = (n) => { while (stack.length > n) out.push(`</li></${stack.pop()}>`); };
  let prev = null;
  for (const l of lines) {
    let path = l.path.slice(0, MAX_DEPTH);
    let k = 0;
    const same = () => { while (k < path.length && k < stack.length && path[k] === stack[k]) k++; };
    same();
    if (path.length > k + 1) { path = [...path.slice(0, k), path.at(-1)]; same(); }   // no level is skipped
    const d = path.length;
    if (!d) {
      closeTo(0);
      out.push(prev && !prev.path.length ? '<br>' : '', l.html);
    } else if (k === d) {
      const nested = stack.length > d;
      closeTo(d);
      out.push(l.item ? '</li><li>' : nested ? '' : '<br>', l.html);
    } else {
      closeTo(k);
      if (!k && prev && blank(prev)) out.push('<br>');    // the blank line above the list
      out.push(`<${path[k]}><li>`, l.html);
      stack.push(path[k]);
    }
    prev = l;
  }
  closeTo(0);
  return out.join('');
}

/** A body → its lines, each with what an export needs: depth (0 is plain
    text) and marker ('•', '1.', or '' for text and an item's second line). */
export function bodyLines(html) {
  const count = [];
  return parseLines(sanitize(html)).map((l) => {
    const depth = l.path.length;
    count.length = Math.min(count.length, depth);
    if (!depth) return { ...l, depth, marker: '' };
    if (count.length < depth || count[depth - 1].type !== l.path[depth - 1]) count[depth - 1] = { type: l.path[depth - 1], n: 0 };
    if (l.item) count[depth - 1].n += 1;
    return { ...l, depth, marker: !l.item ? '' : l.path[depth - 1] === 'ol' ? `${count[depth - 1].n}.` : '•' };
  });
}

/** Plain text → body: escape and turn newlines into <br>. */
export const fromPlain = (text) => sanitize(escText(String(text ?? '')).replace(/\r?\n/g, '<br>'));

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => {
  if (e[0] === '#') {
    const code = numRef(e);
    return isChar(code) ? String.fromCodePoint(code) : '\uFFFD';   // 1.7.0 (BUG-27): never throws
  }
  return ENTITY[e.toLowerCase()] ?? all;
});

/** Body → plain text for search, previews and the untitled-row fallback:
    <br> and block boundaries → newline, table cells → a space, other tags
    dropped, entities decoded. */
export function toText(html) {
  const src = String(html ?? '').replace(DROP_CONTENT, '');
  let s = '', last = 0, boundary = false, cell = false;
  const text = (t) => {
    if (!t) return;
    if (!t.trim() && (boundary || cell)) return;      // 1.7.0 (BUG-67): as in sanitize()
    if (t.trim() && boundary) s += '\n';
    else if (t.trim() && cell && s && !/\s$/.test(s)) s += ' ';
    if (t.trim()) { boundary = false; cell = false; }
    s += t;
  };
  for (const m of src.matchAll(TOKEN)) {
    text(src.slice(last, m.index));
    last = m.index + m[0].length;
    const raw = m[1] ? m[1].toLowerCase() : null;
    if (raw === 'br') { s += '\n'; boundary = false; cell = false; }
    else if (raw && BLOCK.has(raw)) boundary = true;
    else if (raw && CELL.has(raw)) cell = true;     // 1.7.0 (BUG-67)
  }
  text(src.slice(last));
  return decode(s).replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
}

/** First line of the text, for row titles and previews. */
export const firstLine = (html) => toText(html).split('\n').find((l) => l.trim()) || '';

export const isEmpty = (html) => toText(html).trim() === '';

/* ── Inline styles in the editor (DOM; PRD-notes AC-02.4) ────────────── */

/** [command, label, glyph] in toolbar order. */
export const FORMATS = [
  ['bold', 'Bold', 'B'], ['italic', 'Italic', 'I'], ['underline', 'Underline', 'U'], ['strikeThrough', 'Strikethrough', 'S'],
];

/** [command, label, icon] of the two list buttons, after the styles. */
export const LISTS = [['insertUnorderedList', 'Bulleted list', 'listBullet'], ['insertOrderedList', 'Numbered list', 'listNumber']];

/** Keyboard shortcuts (with Ctrl / ⌘): key → command. */
export const SHORTCUTS = { b: 'bold', i: 'italic', u: 'underline', 'shift+x': 'strikeThrough' };

/** Toggle an inline style on the selection or at the caret. execCommand is
    deprecated but still the only zero-dependency way to do this in every
    browser; this is the single place to swap it for a Range implementation.
    Tags, never CSS, so the sanitiser keeps the result. */
export function exec(cmd) {
  try { document.execCommand('styleWithCSS', false, false); } catch { /* unsupported: tags are the default anyway */ }
  return document.execCommand(cmd, false, null);
}

/** Which styles apply at the caret / selection, for aria-pressed. */
export function stateAt() {
  const q = (c) => { try { return document.queryCommandState(c); } catch { return false; } };
  return { bold: q('bold'), italic: q('italic'), underline: q('underline'), strikeThrough: q('strikeThrough'),
    insertUnorderedList: q('insertUnorderedList'), insertOrderedList: q('insertOrderedList') };
}
