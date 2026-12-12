// Forgiving answer check for typed guesses: ignores capitals, spaces, punctuation, accents, "a/an/the",
// plurals, and allows a few typos depending on how long the answer is.
const STOP = new Set(['a', 'an', 'the']);

function words(s) {
  return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w));
}
const singular = w => (w.length > 3 && /ies$/.test(w) ? w.slice(0, -3) + 'y'
  : w.length > 3 && /(s|x|z|ch|sh)es$/.test(w) ? w.slice(0, -2)
  : w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w);
const norm = s => words(s).map(singular).join('');

// edit distance where a missing, extra, wrong or swapped ("teh") letter each count as one typo
function distance(a, b) {
  if (Math.abs(a.length - b.length) > 4) return 99;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// typos allowed: short words must be exact (so "sock" doesn't match "rock")
const allowed = len => (len <= 4 ? 0 : len <= 7 ? 1 : len <= 11 ? 2 : 3);

// Returns { ok, exact, close }: ok = counts as right, close = near miss (for a "so close!" hint)
function check(guess, answer) {
  const g = norm(guess), a = norm(answer);
  if (!g || !a) return { ok: false, exact: false, close: false };
  if (g === a) return { ok: true, exact: true, close: false };
  const d = distance(g, a), max = allowed(a.length);
  return { ok: d <= max, exact: false, close: d > max && d <= max + 2 };
}

module.exports = { check, norm, distance, singular };
