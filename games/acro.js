// Last Acro Standing: one random acronym (3-6 letters) for the whole game. Players take turns, in order,
// filling it in with a phrase (one word per letter). Every accepted word is BURNED: nobody can use it again,
// and you can't use a word twice in one answer. Everyone else votes on each answer; it's only thrown out if
// the vote is UNANIMOUS. Run out of time (1:30) and you're out. Last player standing wins.
const { shuffle, timing, clean, ranked } = require('./util');
const { singular } = require('./fuzzy');

// how often each letter starts English words (roughly); X never shows up
const WEIGHTS = { S: 11, C: 9, P: 8, D: 6, B: 6, M: 6, A: 6, T: 6, R: 5, F: 5, H: 5, G: 4, L: 4, W: 4, E: 3, N: 3, I: 3, O: 3,
  U: 1.5, K: 1.5, V: 1.5, J: 1, Y: 1, Q: 0.4, Z: 0.4 };
function randomLetter() {
  const total = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (const [l, w] of Object.entries(WEIGHTS)) { if ((r -= w) < 0) return l; }
  return 'S';
}
function makeAcronym() {
  const len = 3 + Math.floor(Math.random() * 4);
  let s;
  do {
    s = Array.from({ length: len }, randomLetter).join('');
  } while (/(.)\1\1/.test(s) || s.replace(/[A-Z]/g, c => (WEIGHTS[c] < 2 ? '!' : '')).length > 1); // no triples, max 1 hard letter
  return s;
}
// "Dogs!" and "dog" are the same word
const wordKey = w => singular(String(w).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''));
const firstLetter = w => (String(w).normalize('NFD').match(/[a-z0-9]/i) || [''])[0].toUpperCase();

module.exports = {
  id: 'acro', name: 'Last Acro Standing', emoji: '🔠',
  tagline: 'Fill in the acronym with words nobody has used. Stall and you\'re out',
  minPlayers: 3, maxPlayers: 16,
  evilKeepsTime: true, // its own evil clock (the shared 15% Evil time cut would desync the turn timer it shows)
  makeAcronym, wordKey,
  create(ctx) {
    // turns start at 60s and get 5s shorter every round (never below 15s)
    // Evil: the clock shrinks twice as fast, down to 10 seconds
    const S = { intro: 15, turn: 60, shrink: ctx.evil ? 10 : 5, minTurn: ctx.evil ? 10 : 15, vote: 20, verdict: 4, out: 6, perAnswer: 100, winBonus: 500 };
    const g = {
      acronym: makeAcronym(), order: shuffle([...ctx.pids]), alive: [], idx: 0, rotation: 1,
      burned: new Map(), history: [], out: [], answer: null, votes: new Map(), verdict: null,
      turnLen: S.turn, turnEnd: 0, turnTotal: 0,
      scores: ctx.carried(), lastOut: null, tries: 0,
    };
    g.alive = [...g.order];
    const current = () => g.alive[g.idx];
    const voters = () => (g.answer ? ctx.pids.filter(p => p !== g.answer.pid) : []);
    const turnLength = () => Math.max(S.minTurn, S.turn - S.shrink * (g.rotation - 1));

    // ---- turns ----
    // Each turn has ONE deadline. It keeps running through the vote and the verdict, so a rejected answer
    // never buys extra time: you come back to whatever is left (or you're out if it ran out meanwhile).
    function startTurn() {
      // solo test games keep going until the one player runs out of time
      if (g.alive.length <= (ctx.pids.length === 1 ? 0 : 1)) return finish();
      g.answer = null; g.votes = new Map(); g.verdict = null;
      g.turnLen = turnLength();
      ctx.phase(g, 'turn', g.turnLen, timeUp, 1); // 1s grace so a last-second answer still lands
      g.turnEnd = g.deadline; g.turnTotal = g.total;
    }
    function resumeTurn() {
      const left = g.turnEnd - Date.now();
      if (left <= 0) return timeUp();
      g.answer = null; g.votes = new Map(); g.verdict = null;
      ctx.phase(g, 'turn', g.turnLen * left / (g.turnTotal * 1000), timeUp, 1);
      g.deadline = g.turnEnd; g.total = g.turnTotal; // same clock as before: the bar picks up where it was
    }
    function timeUp() {
      const pid = current();
      g.out.push(pid);
      g.lastOut = { ...ctx.who(pid), place: g.alive.length };
      g.alive.splice(g.idx, 1);
      if (g.idx >= g.alive.length) { g.idx = 0; g.rotation++; }
      g.tries = 0;
      ctx.phase(g, 'out', S.out, () => startTurn());
    }
    function advance() {
      g.tries = 0;
      g.idx++;
      if (g.idx >= g.alive.length) { g.idx = 0; g.rotation++; }
      startTurn();
    }
    function finish() {
      const w = g.alive[0];
      if (w) g.scores.set(w, g.scores.get(w) + S.winBonus);
      g.answer = null;
      ctx.gameOver(g, 40);
    }

    // ---- the vote: thrown out only if EVERY voter says invalid ----
    function resolve() {
      const n = voters().length;
      const invalid = [...g.votes.values()].filter(x => x).length;
      const ok = !(n > 0 && invalid === n);
      const a = g.answer;
      g.verdict = { ok, invalid, voters: n, words: a.words, who: ctx.who(a.pid) };
      if (ok) {
        a.words.forEach(w => g.burned.set(wordKey(w), { word: w, letter: firstLetter(w), by: a.pid }));
        g.history.push({ pid: a.pid, words: a.words, rotation: g.rotation });
        g.scores.set(a.pid, g.scores.get(a.pid) + S.perAnswer);
        ctx.phase(g, 'verdict', S.verdict, advance);
      } else {
        g.tries++;
        ctx.phase(g, 'verdict', S.verdict, resumeTurn);
      }
    }

    function check(words) {
      const letters = [...g.acronym];
      if (words.length !== letters.length) return `Needs exactly ${letters.length} words, one per letter (you have ${words.length})`;
      const seen = new Set();
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        if (!/[a-z]/i.test(w)) return `Word ${i + 1} has to be a word`;
        if (firstLetter(w) !== letters[i]) return `Word ${i + 1} has to start with ${letters[i]}`;
        const k = wordKey(w);
        if (seen.has(k)) return `You can't use “${w}” twice`;
        seen.add(k);
        const b = g.burned.get(k);
        if (b) return `“${w}” is burned (${b.by === current() ? 'you' : ctx.name(b.by)} used it)`;
      }
      return null;
    }

    // ---- views ----
    const burnedView = () => {
      const by = {};
      [...g.acronym].forEach(l => { by[l] = []; });
      for (const b of g.burned.values()) (by[b.letter] = by[b.letter] || []).push(b.word);
      return by;
    };
    const common = () => ({
      ...timing(g), acronym: g.acronym, rotation: g.rotation, turnSecs: g.phase === 'over' ? null : turnLength(),
      // the answerer's own clock while everyone votes (it doesn't stop)
      clockLeftMs: ['vote', 'verdict'].includes(g.phase) ? Math.max(0, g.turnEnd - Date.now()) : null,
      players: g.order.map(p => ({ ...ctx.who(p), out: !g.alive.includes(p), turn: ['turn', 'vote', 'verdict'].includes(g.phase) && p === current() })),
      left: g.alive.length,
      current: ['turn', 'vote', 'verdict'].includes(g.phase) && current() ? ctx.who(current()) : null,
      retry: g.phase === 'turn' && g.tries > 0,
      answer: g.phase === 'vote' && g.answer ? { words: g.answer.words, who: ctx.who(g.answer.pid) } : null,
      votes: g.phase === 'vote' ? { cast: g.votes.size, needed: voters().length } : null,
      verdict: g.phase === 'verdict' ? g.verdict : null,
      lastOut: g.phase === 'out' ? g.lastOut : null,
      burned: burnedView(), burnedCount: g.burned.size,
      history: g.history.slice(-5).reverse().map(h => ({ ...ctx.who(h.pid), words: h.words })),
      winner: g.phase === 'over' && g.alive[0] ? ctx.who(g.alive[0]) : null,
      scoreboard: g.phase === 'over' ? ranked(ctx, g.scores) : [],
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, () => startTurn()),
      hostView: common,
      playerView(pid) {
        const outAt = g.out.indexOf(pid);
        return {
          ...common(),
          myTurn: g.phase === 'turn' && current() === pid,
          upNext: g.phase !== 'over' && g.alive.length > 1 && g.alive[(g.idx + 1) % g.alive.length] === pid && current() !== pid,
          alive: g.alive.includes(pid),
          place: outAt >= 0 ? ctx.pids.length - outAt : null,
          canVote: g.phase === 'vote' && g.answer && g.answer.pid !== pid && !g.votes.has(pid),
          voted: g.votes.has(pid),
          score: g.scores.get(pid),
          rank: g.phase === 'over' ? ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1 : null,
        };
      },
      action(pid, type, data) {
        if (type === 'answer') {
          if (g.phase !== 'turn' || current() !== pid) return { error: "It's not your turn" };
          const raw = Array.isArray(data.words) ? data.words : String(data.text || '').split(/\s+/);
          const words = raw.map(w => clean(w, 30).replace(/\s+/g, '')).filter(Boolean);
          const err = check(words);
          if (err) return { error: err };
          g.answer = { pid, words };
          g.votes = new Map();
          ctx.phase(g, 'vote', S.vote, resolve);
          return;
        }
        if (type === 'vote') {
          if (g.phase !== 'vote') return { error: 'Voting is closed' };
          if (g.answer.pid === pid) return { error: "You can't vote on your own answer" };
          if (g.votes.has(pid)) return { error: 'You already voted' };
          g.votes.set(pid, data.invalid === true);
          // one "valid" vote is enough to keep it: no need to wait for the rest
          if (data.invalid !== true || g.votes.size >= voters().length) resolve(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
