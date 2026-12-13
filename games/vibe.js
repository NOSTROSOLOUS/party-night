// Vibe Check: everyone secretly gets a scale (e.g. "Wholesome ↔ Unhinged") with a hidden target spot on it, and
// writes a clue that belongs right there ("a puppy" = far left, "a clown at 3 a.m." = far right).
// Then each clue goes up on the TV and everyone else drags a slider to where they think the target is.
// The closer you land, the more points. The clue writer gets the average of what their guessers scored.
const SPECTRUMS = require('../spectrums');
const { shuffle, timing, clean, picker, ranked } = require('./util');
const nextSpectrum = picker(SPECTRUMS);

module.exports = {
  id: 'vibe', name: 'Vibe Check', emoji: '🎚️',
  tagline: 'Give a clue for a secret spot on a scale. Can everyone read your vibe?',
  minPlayers: 3, maxPlayers: 16,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 15, rounds: n <= 5 ? 3 : n <= 9 ? 2 : 1, write: 50, guess: 22, reveal: 8, standings: 8, maxLen: 40,
      bands: [[3, 100], [8, 70], [15, 40], [25, 10]] };
    const g = { round: 0, cards: new Map(), list: [], c: -1, guesses: new Map(), result: null, scores: ctx.carried() };
    const add = (pid, pts) => g.scores.set(pid, g.scores.get(pid) + pts);
    const ptsFor = diff => (S.bands.find(([d]) => diff <= d) || [0, 0])[1];

    function startRound() {
      g.round++;
      const used = new Set();
      g.cards = new Map(ctx.pids.map(p => {
        let s = nextSpectrum();
        for (let tries = 0; used.has(s) && tries < 20; tries++) s = nextSpectrum();
        used.add(s);
        return [p, { left: s[0], right: s[1], target: 5 + Math.floor(Math.random() * 91), clue: null }];
      }));
      ctx.phase(g, 'write', S.write, startGuessing, 2);
    }
    function startGuessing() {
      g.list = shuffle(ctx.pids.filter(p => g.cards.get(p).clue));
      g.c = -1;
      next();
    }
    function next() {
      g.c++;
      if (g.c >= g.list.length) return ctx.phase(g, 'standings', S.standings, () => (g.round >= S.rounds ? ctx.gameOver(g, 40) : startRound()));
      g.guesses = new Map(); g.result = null;
      ctx.phase(g, 'guess', S.guess, reveal);
    }
    function reveal() {
      const author = g.list[g.c], card = g.cards.get(author);
      const rows = [...g.guesses.entries()].map(([p, value]) => {
        const pts = ptsFor(Math.abs(value - card.target)) || (ctx.evil ? -50 : 0); // Evil: way off = −50
        add(p, pts);
        return { pid: p, value, pts };
      });
      const authorPts = rows.length ? Math.round(rows.reduce((s, r) => s + r.pts, 0) / rows.length) : 0;
      add(author, authorPts);
      g.result = { rows, authorPts };
      ctx.phase(g, 'reveal', S.reveal, next);
    }

    const current = () => {
      if (!['guess', 'reveal'].includes(g.phase)) return null;
      const author = g.list[g.c], card = g.cards.get(author), reveal = g.phase === 'reveal';
      return {
        no: g.c + 1, of: g.list.length, left: card.left, right: card.right, clue: card.clue, author: ctx.who(author),
        target: reveal ? card.target : null,
        guessed: g.guesses.size, guessers: n - 1,
        guessedBy: ctx.pids.filter(p => p !== author).map(p => ({ ...ctx.who(p), done: g.guesses.has(p) })),
        rows: reveal ? g.result.rows.map(r => ({ ...ctx.who(r.pid), value: r.value, pts: r.pts })).sort((a, b) => b.pts - a.pts) : [],
        authorPts: reveal ? g.result.authorPts : null,
      };
    };
    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, maxLen: S.maxLen, bands: S.bands,
      current: current(),
      scoreboard: ['standings', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({ ...common(), players: ctx.pids.map(p => ({ ...ctx.who(p), done: !!(g.cards.get(p) || {}).clue })) }),
      playerView(pid) {
        const card = g.cards.get(pid), cur = current();
        const mine = cur && g.list[g.c] === pid;
        const row = cur && g.phase === 'reveal' ? g.result.rows.find(r => r.pid === pid) : null;
        return {
          ...common(),
          card: g.phase === 'write' && card ? card : null,
          mine: !!mine,
          myGuess: g.guesses.has(pid) ? g.guesses.get(pid) : null,
          myPts: row ? row.pts : null,
          score: g.scores.get(pid),
          rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1,
        };
      },
      action(pid, type, data) {
        if (type === 'clue') {
          if (g.phase !== 'write' || Number(data.round) !== g.round) return { error: 'Clue time is over' };
          const card = g.cards.get(pid);
          if (card.clue) return { error: 'Already sent' };
          const text = clean(data.text, S.maxLen);
          if (!text) return { error: 'Write a clue first' };
          if (/\d/.test(text)) return { error: 'No numbers! Name a thing, not a position 😉' };
          const low = text.toLowerCase().replace(/[^a-z ]/g, '').trim();
          const end = s => s.toLowerCase().replace(/[^a-z ]/g, '').trim();
          if (low === end(card.left) || low === end(card.right)) return { error: "Don't just repeat the ends of the scale!" };
          card.clue = text;
          if (ctx.pids.every(p => g.cards.get(p).clue)) startGuessing(); else ctx.broadcast();
          return;
        }
        if (type === 'guess') {
          if (g.phase !== 'guess') return { error: 'Too late!' };
          if (g.list[g.c] === pid) return { error: "That's your own clue!" };
          if (g.guesses.has(pid)) return { error: 'Already locked in' };
          const value = Math.round(Number(data.value));
          if (!(value >= 0 && value <= 100)) return { error: 'Drag the slider first' };
          g.guesses.set(pid, value);
          if (g.guesses.size >= n - 1) reveal(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
