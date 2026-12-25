/* Finding a spoken name among real ones (PRD 1.7.0 §14.5). Speech mishears
   names, so a spoken name is compared with the person's boards, columns,
   priorities and labels without capitals, accents or punctuation, then by
   how close the letters are, then by how they sound. Pure: no store, no
   DOM; tested in scripts/check-voice.mjs. */

/** "Stack'd  Work!" → "stackd work" */
export function norm(s) {
  return String(s ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Edit distance, with a cap so long strings stay cheap. */
export function distance(a, b, cap = 8) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > cap) return cap + 1;
    prev = cur;
  }
  return prev[b.length];
}

/* A rough sound key: what is left of a word once the letters speech most
   often gets wrong are folded together ("stacked" ~ "stackd", "fone" ~ "phone"). */
function soundKey(s) {
  return norm(s).split(' ').map((w) => w
    .replace(/ph/g, 'f').replace(/ck|q/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
    .replace(/z/g, 's').replace(/(?<=.)[aeiouyhw]+/g, '').replace(/(.)\1+/g, '$1')
    .replace(/(?<=.)(d|t)$/, 'd'))
    .join(' ');
}

/* "works" → "work", "lists" → "list"; only for the comparison */
const singular = (s) => s.split(' ').map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)).join(' ');

/** How well a spoken text matches a name: 1 is the same, 0 is nothing. */
export function score(spoken, name) {
  const a = norm(spoken), b = norm(name);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.replace(/ /g, '') === b.replace(/ /g, '')) return 0.98;          // "to do" ~ "todo"
  if (singular(a) === singular(b)) return 0.96;
  const ka = soundKey(a), kb = soundKey(b);
  const sound = ka && ka === kb ? 0.9 : 0;
  const longest = Math.max(a.length, b.length);
  /* short names must be nearly exact: "Home" is not "Hope" */
  const d = distance(a, b);
  if (d > 8) return sound;                                                   // past the cap: far apart, whatever the length
  const letters = longest <= 3 ? (d === 0 ? 1 : 0) : longest <= 5 ? (d <= 1 ? 0.85 : 0) : 1 - d / longest;
  return Math.max(sound, letters >= 0.75 ? letters : 0);
}

export const GOOD = 0.8;          // taken as that name
const CLOSE = 0.06;               // two names this close are both offered

/** items: [{ id, name, ... }] → { best, candidates } sorted best first.
    best is set only when one name clearly wins; candidates holds every
    name worth offering when it does not. */
export function findName(spoken, items) {
  const scored = items
    .map((it) => ({ item: it, score: score(spoken, it.name) }))
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score);
  const top = scored[0];
  if (!top || top.score < GOOD) return { best: null, candidates: scored.filter((x) => x.score >= 0.6).map((x) => x.item) };
  const rivals = scored.filter((x) => x !== top && top.score - x.score <= CLOSE && x.score >= GOOD);
  if (top.score === 1 && !rivals.some((r) => r.score === 1)) return { best: top.item, candidates: [] };
  if (rivals.length) return { best: null, candidates: [top, ...rivals].map((x) => x.item) };
  return { best: top.item, candidates: [] };
}

/** Items ordered closest first to a spoken name (for the "which board" modal). */
export function closestFirst(spoken, items) {
  return items
    .map((it, i) => ({ it, i, s: spoken ? score(spoken, it.name) : 0 }))
    .sort((x, y) => y.s - x.s || x.i - y.i)
    .map((x) => x.it);
}
