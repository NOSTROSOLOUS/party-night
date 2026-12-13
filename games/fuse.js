// Fuse Box: hot-potato word bomb. Whoever holds the bomb gets a few letters (like "ING") and has 5 SECONDS to type
// a real word that contains them. Get it right and the bomb passes to the next player; run out of time and it blows
// up in your hands (you lose a life). The letters get nastier as the game goes on. Last one standing wins.
// What the holder types shows live on the TV.
const { DICT } = require('./dictionary');
const EXTRA = new Set(require('../extrawords'));
const { shuffle, clean } = require('./util');

const KABOOM = ['💥 KABOOM!', '💥 BLAM!', '💥 Kaboom-shakalaka', '💥 Well, that happened', '💥 RIP eyebrows', '💥 Toast.', '💥 Too slow!'];
const LEVELS = [
  { name: 'Warm-up', emoji: '🙂', minLen: 3 },
  { name: 'Spicy', emoji: '🌶️', minLen: 3 },
  { name: 'Nasty', emoji: '😈', minLen: 4 },
  { name: 'Brutal', emoji: '☠️', minLen: 4 },
];
// letter chunks that spell something hateful are never used
const BLOCK = new Set(['fag', 'nig', 'jap', 'kkk', 'cum']);
const isWord = w => (DICT ? DICT.has(w) : true) || EXTRA.has(w);

// Every 2-3 letter chunk, sorted into difficulty tiers by how many words contain it (built once, on first use).
let POOLS = null;
function pools() {
  if (POOLS) return POOLS;
  if (!DICT) {
    POOLS = [['er', 'in', 'an', 'on', 'at', 'st', 'ar', 'en', 're', 'or'], ['ing', 'ter', 'ent', 'and', 'ion', 'ck', 'sh', 'ch'],
      ['ack', 'ump', 'ink', 'ash', 'ell', 'oke', 'ust', 'ize'], ['awn', 'oot', 'urn', 'arm', 'ape', 'ail', 'ock', 'ide']];
    return POOLS;
  }
  const c = new Map();
  for (const w of [...DICT, ...EXTRA]) {
    if (!/^[a-z]+$/.test(w)) continue;
    const seen = new Set();
    for (let L = 2; L <= 3; L++) for (let i = 0; i + L <= w.length; i++) seen.add(w.slice(i, i + L));
    for (const s of seen) c.set(s, (c.get(s) || 0) + 1);
  }
  const tier = (lo, hi) => [...c].filter(([s, n]) => n >= lo && n < hi && !BLOCK.has(s)).map(([s]) => s);
  POOLS = [tier(4000, 1e9), tier(1200, 4000), tier(400, 1200), tier(120, 400)];
  return POOLS;
}

module.exports = {
  id: 'fuse', name: 'Fuse Box', emoji: '💣',
  tagline: '5 seconds to type a word with the letters, or it blows up in your hands',
  minPlayers: 2, maxPlayers: 16,
  isWord, pools, LEVELS,
  create(ctx) {
    const n = ctx.pids.length;
    // Evil: a 3.5-second fuse and only 2 lives
    const S = { intro: 15, turn: ctx.evil ? 3.5 : 5, boom: 2.5, lives: ctx.evil ? 2 : 3, perLevel: Math.max(4, n * 2), maxLen: 30, maxTurns: 400 };
    const P = pools();
    const g = { order: shuffle([...ctx.pids]), t: 0, chunk: '', usedChunks: new Set(), used: new Set(), turns: 0, words: 0, level: 0,
      lives: new Map(ctx.pids.map(p => [p, S.lives])), wordsBy: new Map(ctx.pids.map(p => [p, 0])), out: [], last: null,
      longest: null, boomOn: null, typing: '' };
    const alive = () => g.order.filter(p => g.lives.get(p) > 0);
    const holder = () => g.order[g.t];
    const lvl = () => LEVELS[g.level];
    function pick() {
      const pool = P[g.level].filter(c => !g.usedChunks.has(c));
      const c = (pool.length ? pool : P[g.level])[Math.floor(Math.random() * (pool.length || P[g.level].length))];
      g.usedChunks.add(c);
      return c;
    }
    // each turn: a fresh chunk and 5 seconds
    function turn() {
      g.turns++;
      g.level = Math.min(LEVELS.length - 1, Math.floor((g.turns - 1) / S.perLevel));
      g.chunk = pick(); g.typing = ''; g.boomOn = null;
      ctx.phase(g, 'live', S.turn, boom);
    }
    function pass() { do g.t = (g.t + 1) % g.order.length; while (g.lives.get(holder()) <= 0); }
    function boom() {
      const p = holder();
      g.lives.set(p, g.lives.get(p) - 1);
      g.boomOn = { ...ctx.who(p), line: KABOOM[Math.floor(Math.random() * KABOOM.length)], chunk: g.chunk, out: g.lives.get(p) <= 0, lives: g.lives.get(p) };
      if (g.lives.get(p) <= 0) g.out.push(p);
      g.typing = '';
      const left = alive();
      ctx.phase(g, 'boom', S.boom, () => {
        if (left.length <= (n === 1 ? 0 : 1) || g.turns >= S.maxTurns) return ctx.gameOver(g, 30);
        pass();
        turn();
      });
    }

    // winner = last alive, then by who lasted longest, then words typed
    const board = () => {
      const outRank = p => (g.lives.get(p) > 0 ? 1000 + g.lives.get(p) : g.out.indexOf(p));
      return [...ctx.pids].sort((a, b) => outRank(b) - outRank(a) || g.wordsBy.get(b) - g.wordsBy.get(a))
        .map(p => ({ ...ctx.who(p), score: g.wordsBy.get(p), lives: g.lives.get(p) }));
    };
    const common = () => ({
      phase: g.phase, deadline: g.deadline, total: g.total, chunk: g.chunk.toUpperCase(), turns: g.turns, words: g.words,
      level: g.level, levelName: lvl().name, levelEmoji: lvl().emoji, minLen: lvl().minLen, levels: LEVELS.length,
      holder: holder() ? ctx.who(holder()) : null, last: g.last, boomOn: g.phase === 'boom' ? g.boomOn : null, typing: g.typing,
      seats: g.order.map(p => ({ ...ctx.who(p), lives: g.lives.get(p), max: S.lives, holding: p === holder() && g.phase === 'live' })),
      longest: g.longest, maxLen: S.maxLen, turnSec: S.turn,
      scoreboard: g.phase === 'over' ? board() : [],
    });
    return {
      start: () => ctx.phase(g, 'intro', S.intro, turn),
      hostView: () => common(),
      streamSync: () => (g.phase === 'live' ? { typing: g.typing, turns: g.turns } : null),
      playerView(pid) {
        const b = board();
        return { ...common(), myTurn: g.phase === 'live' && holder() === pid, lives: g.lives.get(pid), out: g.lives.get(pid) <= 0,
          score: g.wordsBy.get(pid), rank: b.findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (g.phase !== 'live' || holder() !== pid) return { error: 'Not holding the bomb' };
        if (type === 'type') {
          g.typing = clean(data.text, S.maxLen).toLowerCase();
          ctx.stream({ typing: g.typing, turns: g.turns });
          return { ok: true };
        }
        if (type === 'word') {
          const w = String(data.text || '').toLowerCase().replace(/[^a-z]/g, '');
          const bad = msg => { ctx.stream({ typing: w, bad: msg, turns: g.turns }); return { error: msg }; };
          if (w.length < lvl().minLen) return bad(`At least ${lvl().minLen} letters`);
          if (!w.includes(g.chunk)) return bad(`Needs "${g.chunk.toUpperCase()}" in it`);
          if (g.used.has(w)) return bad('Already used! 🙅');
          if (!isWord(w)) return bad('Not a word (in our dictionary) 📕');
          g.used.add(w); g.words++;
          g.wordsBy.set(pid, g.wordsBy.get(pid) + 1);
          if (!g.longest || w.length > g.longest.word.length) g.longest = { ...ctx.who(pid), word: w };
          g.last = { ...ctx.who(pid), word: w, chunk: g.chunk };
          pass();
          turn();
          return { ok: true };
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
