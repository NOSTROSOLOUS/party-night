// Emojinal Damage: everyone gets a secret phrase and has to clue it using ONLY emoji. Then every clue goes up
// on the TV and the race is on: type the answer as fast as you can (typos forgiven, unlimited tries).
// Halfway through, the first letter of each word shows up as a hint. Fast guessers score more, and the clue
// writer earns points for every person who cracks it.
const PHRASES = require('../emojiphrases');
const { shuffle, timing, clean, picker, ranked } = require('./util');
const fuzzy = require('./fuzzy');
const nextPhrase = picker(PHRASES.flatMap(c => c.phrases.map(phrase => ({ phrase, category: c.category }))));
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const LETTERS = /[\p{L}\p{N}]/u;

module.exports = {
  id: 'emoji', name: 'Emojinal Damage', emoji: '🤯',
  tagline: 'Clue a secret phrase with only emoji, then race to crack everyone else\'s',
  minPlayers: 3, maxPlayers: 16,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 15, rounds: n <= 4 ? 3 : n <= 8 ? 2 : 1, write: 75, clue: 32, hintAt: 0.5, answer: 7, standings: 9,
      maxEmoji: 10, speed: [300, 250, 200], late: 150, hintPenalty: 50, perSolver: 100, feed: 8, minGap: 600 };
    const g = { round: 0, secrets: new Map(), clues: [], c: -1, hint: false, hintTimer: null, solved: new Map(), feed: [], closeCount: 0,
      lastGuess: new Map(), scores: ctx.carried(), rerolled: new Set() };
    const add = (pid, pts) => g.scores.set(pid, g.scores.get(pid) + pts);
    let soon = null; // throttle broadcasts while people spam wrong guesses
    const soonBroadcast = () => { if (!soon) soon = ctx.after(0.25, () => { soon = null; ctx.broadcast(); }); };

    // ---- writing ----
    function startRound() {
      g.round++;
      g.rerolled = new Set();
      g.secrets = new Map(ctx.pids.map(p => [p, { ...nextPhrase(), emoji: null }]));
      ctx.phase(g, 'write', S.write, startClues, 2);
    }
    const written = p => !!g.secrets.get(p).emoji;

    // ---- guessing, one clue at a time ----
    function startClues() {
      g.clues = shuffle(ctx.pids.filter(written).map(p => ({ pid: p, ...g.secrets.get(p) })));
      g.c = -1;
      nextClue();
    }
    function nextClue() {
      ctx.cancel(g.hintTimer);
      g.c++;
      if (g.c >= g.clues.length) return ctx.phase(g, 'standings', S.standings, () => (g.round >= S.rounds ? ctx.gameOver(g, 40) : startRound()));
      g.hint = false; g.solved = new Map(); g.feed = []; g.closeCount = 0; g.lastGuess = new Map();
      ctx.phase(g, 'clue', S.clue, endClue);
      if (!ctx.evil) g.hintTimer = ctx.after(S.clue * S.hintAt, () => { g.hintTimer = null; if (g.phase === 'clue') { g.hint = true; ctx.broadcast(); } });
    }
    function endClue() {
      ctx.cancel(g.hintTimer); g.hintTimer = null;
      const clue = g.clues[g.c];
      g.authorPts = g.solved.size * S.perSolver;
      add(clue.pid, g.authorPts);
      ctx.phase(g, 'answer', S.answer, nextClue);
    }

    // the answer as blanks: "_ _ _ _  _ _" (first letters show after the hint)
    const alnum = ch => /[a-z0-9]/i.test(ch || '');
    const pattern = (phrase, hint) => phrase.split(/\s+/).map(w => [...w].map((ch, i, a) => (alnum(ch) ? (hint && !alnum(a[i - 1]) ? ch.toUpperCase() : '_') : ch)).join(' '));
    const clueView = () => {
      const c = g.clues[g.c];
      if (!c) return null;
      const reveal = g.phase === 'answer';
      return {
        no: g.c + 1, of: g.clues.length, emoji: c.emoji, category: c.category, hint: g.hint, pattern: pattern(c.phrase, g.hint || reveal),
        solvers: [...g.solved.entries()].map(([p, pts]) => ({ ...ctx.who(p), pts })), feed: g.feed, closeCount: g.closeCount,
        phrase: reveal ? c.phrase : null, author: reveal ? ctx.who(c.pid) : null, authorPts: reveal ? g.authorPts : null,
        guessers: n - 1,
      };
    };
    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, maxEmoji: S.maxEmoji,
      clue: ['clue', 'answer'].includes(g.phase) ? clueView() : null,
      scoreboard: ['answer', 'standings', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({ ...common(), players: ctx.pids.map(p => ({ ...ctx.who(p), done: g.secrets.has(p) && written(p) })) }),
      playerView(pid) {
        const s = g.secrets.get(pid), c = g.clues[g.c];
        return {
          ...common(),
          secret: g.phase === 'write' && s ? { phrase: s.phrase, category: s.category, emoji: s.emoji, canReroll: !g.rerolled.has(pid) && !s.emoji } : null,
          mine: ['clue', 'answer'].includes(g.phase) && c ? c.pid === pid : false,
          solved: g.solved.has(pid) ? g.solved.get(pid) : null,
          score: g.scores.get(pid),
          rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1,
        };
      },
      action(pid, type, data) {
        if (type === 'reroll') {
          if (g.phase !== 'write') return { error: 'Not now' };
          const s = g.secrets.get(pid);
          if (g.rerolled.has(pid) || s.emoji) return { error: 'Only one new phrase per round' };
          g.rerolled.add(pid);
          g.secrets.set(pid, { ...nextPhrase(), emoji: null });
          return ctx.broadcast();
        }
        if (type === 'editClue') {
          if (g.phase !== 'write') return { error: 'Clue time is over' };
          g.secrets.get(pid).emoji = null;
          return ctx.broadcast();
        }
        if (type === 'clue') {
          if (g.phase !== 'write' || Number(data.round) !== g.round) return { error: 'Clue time is over' };
          const list = Array.isArray(data.emoji) ? data.emoji.map(String).filter(Boolean) : [];
          if (!list.length) return { error: 'Pick at least one emoji' };
          if (list.length > S.maxEmoji) return { error: `${S.maxEmoji} emoji max` };
          if (list.some(e => e.length > 20 || LETTERS.test(e) || !EMOJI.test(e))) return { error: 'Emoji only, no letters or numbers!' };
          g.secrets.get(pid).emoji = list;
          if (ctx.pids.every(written)) startClues(); else ctx.broadcast();
          return;
        }
        if (type === 'guess') {
          if (g.phase !== 'clue') return { error: 'Too late!' };
          const c = g.clues[g.c];
          if (c.pid === pid) return { error: "That's your own clue!" };
          if (g.solved.has(pid)) return { error: 'You already got it' };
          const now = Date.now();
          if (now - (g.lastGuess.get(pid) || 0) < S.minGap) return { error: 'Slow down!' };
          g.lastGuess.set(pid, now);
          const text = clean(data.text, 60);
          if (!text) return { error: 'Type a guess' };
          const r = fuzzy.check(text, c.phrase);
          if (r.ok) {
            const k = g.solved.size;
            const pts = Math.max(100, (k < S.speed.length ? S.speed[k] : S.late) - (g.hint ? S.hintPenalty : 0));
            g.solved.set(pid, pts);
            add(pid, pts);
            if (g.solved.size >= n - 1) endClue(); else ctx.broadcast();
            return { ok: true, correct: true, pts, typo: !r.exact };
          }
          // wrong guesses show up on the TV for laughs, near misses are kept secret ("someone is close…")
          if (ctx.evil && !r.close) add(pid, -10); // Evil: every wrong guess costs 10 (no hints, either)
          if (r.close) g.closeCount++;
          else { g.feed.push({ name: ctx.name(pid), color: ctx.color(pid), text }); g.feed = g.feed.slice(-S.feed); }
          soonBroadcast();
          return { ok: true, correct: false, close: r.close };
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
