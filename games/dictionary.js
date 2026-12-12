// Shared word list (words.txt, the ENABLE list, in the game folder). null if the file is missing.
// Used by Wordsmith to fact-check votes and by Letter Rush to recognize plurals.
const fs = require('fs');
const path = require('path');

const DICT = (() => {
  try {
    const words = fs.readFileSync(path.join(__dirname, '..', 'words.txt'), 'utf8').split(/\r?\n/);
    const set = new Set(words.map(w => w.trim().toLowerCase()).filter(Boolean));
    // newer common words missing from the ENABLE list
    ['qi', 'qis', 'za', 'zas', 'ew', 'ok', 'oi', 'te', 'tes', 'ki', 'kis', 'zen', 'zens', 'emoji', 'emojis'].forEach(w => set.add(w));
    return set;
  } catch {
    return null;
  }
})();

// Singular form of one lowercase word: "dollars" → "dollar", "boxes" → "box", "berries" → "berry".
// With the word list, the first candidate that is a real word wins; without it, simple rules.
const memo = new Map();
function singular(w) {
  if (w.length < 4 || !w.endsWith('s') || w.endsWith('ss')) return w;
  if (memo.has(w)) return memo.get(w);
  const cands = [w.slice(0, -1)];
  if (w.endsWith('es')) cands.push(w.slice(0, -2));
  if (w.endsWith('ies')) cands.push(w.slice(0, -3) + 'y');
  // real word list first; names and brands ("Doritos") aren't in it, so those fall through to the rules
  let out = DICT ? cands.find(c => DICT.has(c)) || (DICT.has(w) ? w : null) : null;
  if (out) { /* found */ }
  else if (w.endsWith('ies') && w.length > 4) out = w.slice(0, -3) + 'y';
  else if (/(s|x|z|ch|sh)es$/.test(w)) out = w.slice(0, -2);
  else if (/(us|is)$/.test(w)) out = w;
  else out = w.slice(0, -1);
  if (memo.size > 50000) memo.clear();
  memo.set(w, out);
  return out;
}

module.exports = { DICT, singular };
