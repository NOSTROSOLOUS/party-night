// Party Prompts: everyone answers the same prompt, then votes for the funniest answer.
const PROMPTS = require('../prompts');
const { shuffle, id, timing, clean, picker, ranked } = require('./util');
const nextPrompt = picker(PROMPTS);

module.exports = {
  id: 'prompts', name: 'Party Prompts', emoji: '💬',
  tagline: 'Answer silly prompts, vote for the funniest',
  minPlayers: 2, maxPlayers: 16,  create(ctx) {
    const S = { intro: 8, rounds: 3, answer: 75, vote: 30, results: 12 };
    const POINTS = 100, SWEEP = 250;
    const n = ctx.pids.length;
    const g = { round: 0, prompt: '', answers: new Map(), votes: new Map(), options: [], results: [],
      scores: ctx.carried() };

    function startRound() {
      g.round++;
      g.prompt = nextPrompt();
      g.answers = new Map(); g.votes = new Map(); g.options = []; g.results = [];
      ctx.phase(g, 'answering', S.answer, startVoting, 1);
    }
    function startVoting() {
      g.options = shuffle([...g.answers].map(([pid, text]) => ({ id: id(), pid, text })));
      if (g.options.length < 2) return showResults();
      ctx.phase(g, 'voting', S.vote, showResults);
    }
    function showResults() {
      const tally = new Map(g.options.map(o => [o.id, 0]));
      for (const v of g.votes.values()) if (tally.has(v)) tally.set(v, tally.get(v) + 1);
      const voters = [...g.votes.keys()];
      g.results = g.options.map(o => {
        const votes = tally.get(o.id);
        const sweep = votes >= 2 && votes === voters.filter(v => v !== o.pid).length;
        let points = votes * POINTS + (sweep ? SWEEP : 0);
        if (ctx.evil && !votes && g.options.length >= 2) points = -150;
        if (ctx.evil && sweep) ctx.pids.filter(p => p !== o.pid).forEach(p => { g.scores.set(p, g.scores.get(p) - 50); points += 50; });
        g.scores.set(o.pid, g.scores.get(o.pid) + points);
        // no name or color: answers stay anonymous on every screen
        return { text: o.text, votes, points, sweep, pid: o.pid };
      }).sort((a, b) => b.votes - a.votes);
      ctx.phase(g, 'results', S.results, () => (g.round >= S.rounds ? ctx.gameOver(g) : startRound()));
    }
    function check() {
      if (g.phase === 'answering' && g.answers.size >= n) startVoting();
      else if (g.phase === 'voting' && g.votes.size >= n) showResults();
      else ctx.broadcast();
    }
    const results = () => g.results.map(({ pid, ...r }) => r);

    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({
        ...timing(g), round: g.round, rounds: S.rounds, prompt: g.prompt,
        options: g.options.map(o => ({ id: o.id, text: o.text })),
        results: results(), scoreboard: ranked(ctx, g.scores),
        players: ctx.pids.map(pid => ({ ...ctx.who(pid), answered: g.answers.has(pid), voted: g.votes.has(pid) })),
      }),
      playerView: pid => {
        const board = ranked(ctx, g.scores);
        return {
          ...timing(g), round: g.round, rounds: S.rounds, prompt: g.prompt,
          answered: g.answers.has(pid), myAnswer: g.answers.get(pid) || '', voted: g.votes.has(pid),
          options: g.options.filter(o => o.pid !== pid).map(o => ({ id: o.id, text: o.text })),
          mine: g.results.find(r => r.pid === pid) ? (({ pid: _, ...r }) => r)(g.results.find(r => r.pid === pid)) : null,
          score: g.scores.get(pid), rank: board.findIndex(b => b.name === ctx.name(pid)) + 1,
        };
      },
      action(pid, type, data) {
        if (type === 'answer') {
          if (g.phase !== 'answering') return { error: 'Not accepting answers right now' };
          if (g.answers.has(pid)) return { error: 'Already answered' };
          const text = clean(data.text, 90);
          if (!text) return { error: 'Type something!' };
          g.answers.set(pid, text);
          return check();
        }
        if (type === 'vote') {
          if (g.phase !== 'voting') return { error: 'Voting is closed' };
          if (g.votes.has(pid)) return { error: 'Already voted' };
          const o = g.options.find(x => x.id === data.id);
          if (!o) return { error: 'Unknown answer' };
          if (o.pid === pid) return { error: "You can't vote for yourself!" };
          g.votes.set(pid, o.id);
          return check();
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
