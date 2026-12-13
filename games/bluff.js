// Bluffionary: a weird real word goes up. Everyone secretly writes a fake meaning that sounds real, then all the
// fakes are mixed in with the real one and everyone votes for the one they think is true.
// Find the truth = points. Every person who falls for YOUR fake = points for you.
const WORDS = require('../bluffwords');
const { shuffle, timing, clean, picker, ranked, id } = require('./util');
const fuzzy = require('./fuzzy');
const nextWord = picker(WORDS);

module.exports = {
  id: 'bluff', name: 'Bluffionary', emoji: '📖',
  tagline: 'Make up fake meanings for real weird words. Fool your friends, find the truth',
  minPlayers: 3, maxPlayers: 16,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 15, rounds: n <= 6 ? 5 : 4, write: 60, vote: n <= 8 ? 35 : 45, revealBase: 4, perFake: 3, truthHold: 6,
      results: 8, truth: 200, fool: 100, maxLen: 90 };
    const g = { round: 0, word: null, fakes: new Map(), options: [], votes: new Map(), order: [], gained: new Map(),
      scores: ctx.carried() };
    const add = (pid, pts) => { g.scores.set(pid, g.scores.get(pid) + pts); g.gained.set(pid, (g.gained.get(pid) || 0) + pts); };

    function startRound() {
      g.round++;
      g.word = nextWord();
      g.fakes = new Map(); g.options = []; g.votes = new Map(); g.order = []; g.gained = new Map();
      ctx.phase(g, 'write', S.write, startVote, 2);
    }
    function startVote() {
      // identical fakes are merged (both authors get the credit)
      const merged = [];
      for (const [pid, text] of g.fakes) {
        const same = merged.find(o => fuzzy.norm(o.text) === fuzzy.norm(text));
        if (same) same.authors.push(pid); else merged.push({ id: id(), text, authors: [pid], real: false });
      }
      if (!merged.length) return reveal();
      g.options = shuffle([...merged, { id: id(), text: g.word.def, authors: [], real: true }]);
      ctx.phase(g, 'vote', S.vote, reveal);
    }
    function reveal() {
      if (!g.options.length) g.options = [{ id: id(), text: g.word.def, authors: [], real: true }];
      const fooled = o => [...g.votes.entries()].filter(([, v]) => v === o.id).map(([p]) => p);
      for (const o of g.options) {
        o.fooled = fooled(o);
        if (o.real) o.fooled.forEach(p => add(p, S.truth));
        else {
          o.authors.forEach(a => add(a, S.fool * o.fooled.length));
          // Evil: falling for a fake costs you half the bounty, paid straight to the liar
          if (ctx.evil) o.fooled.forEach(p => { add(p, -Math.round(S.fool / 2)); o.authors.forEach(a => add(a, Math.round(S.fool / 2 / o.authors.length))); });
        }
      }
      // fakes nobody fell for first (all at once), then the ones that fooled people (fewest first), the truth last
      const fakes = g.options.filter(o => !o.real);
      const duds = fakes.filter(o => !o.fooled.length), hits = fakes.filter(o => o.fooled.length).sort((a, b) => a.fooled.length - b.fooled.length);
      g.order = [...duds.map(o => ({ id: o.id, step: 0 })), ...hits.map((o, i) => ({ id: o.id, step: i + 1 })),
        { id: g.options.find(o => o.real).id, step: hits.length + 1 }];
      const secs = S.revealBase + S.perFake * hits.length + S.truthHold;
      ctx.phase(g, 'reveal', secs, () => ctx.phase(g, 'results', S.results, () => (g.round >= S.rounds ? ctx.gameOver(g, 40) : startRound())));
    }

    const optionView = o => {
      const out = { id: o.id, no: g.options.indexOf(o) + 1, text: o.text };
      if (['reveal', 'results'].includes(g.phase)) {
        const step = (g.order.find(x => x.id === o.id) || {}).step || 0;
        Object.assign(out, { real: o.real, authors: o.authors.map(ctx.who), fooled: o.fooled.map(ctx.who), step });
      }
      return out;
    };
    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, word: g.word ? g.word.word : null, stepSec: S.perFake, firstStep: S.revealBase,
      options: ['vote', 'reveal', 'results'].includes(g.phase) ? g.options.map(optionView) : [],
      truth: ['reveal', 'results'].includes(g.phase) ? g.word.def : null,
      scoreboard: ['results', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
      truthPts: S.truth, foolPts: S.fool, maxLen: S.maxLen,
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({
        ...common(),
        players: ctx.pids.map(p => ({ ...ctx.who(p), done: g.phase === 'write' ? g.fakes.has(p) : g.votes.has(p) })),
      }),
      playerView(pid) {
        const mine = g.options.find(o => o.authors.includes(pid));
        return {
          ...common(),
          myFake: g.fakes.get(pid) || null,
          myOption: mine ? mine.id : null,
          myVote: g.votes.get(pid) || null,
          gained: ['reveal', 'results'].includes(g.phase) ? g.gained.get(pid) || 0 : null,
          foundTruth: ['reveal', 'results'].includes(g.phase) ? !!(g.options.find(o => o.real) || { fooled: [] }).fooled.includes(pid) : null,
          fooledCount: ['reveal', 'results'].includes(g.phase) && mine ? mine.fooled.length : 0,
          score: g.scores.get(pid),
          rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1,
        };
      },
      action(pid, type, data) {
        if (type === 'fake') {
          if (g.phase !== 'write' || Number(data.round) !== g.round) return { error: 'Writing time is over' };
          if (g.fakes.has(pid)) return { error: 'Already sent' };
          const text = clean(data.text, S.maxLen);
          if (text.length < 3) return { error: 'Write a meaning first' };
          const real = g.word.def;
          const nt = fuzzy.norm(text), nr = fuzzy.norm(real);
          if (fuzzy.check(text, real).ok || (nt.length > 8 && nr.includes(nt)) || fuzzy.distance(nt, nr) <= Math.max(2, Math.floor(nr.length * 0.15)))
            return { error: "Whoa, that's basically the real meaning! Make something up 😉" };
          g.fakes.set(pid, text);
          if (ctx.pids.every(p => g.fakes.has(p))) startVote(); else ctx.broadcast();
          return;
        }
        if (type === 'vote') {
          if (g.phase !== 'vote') return { error: 'Voting is closed' };
          if (g.votes.has(pid)) return { error: 'Already voted' };
          const o = g.options.find(x => x.id === data.id);
          if (!o) return { error: 'Pick one' };
          if (o.authors.includes(pid)) return { error: "That's your own fake!" };
          g.votes.set(pid, o.id);
          if (g.votes.size >= n) reveal(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
