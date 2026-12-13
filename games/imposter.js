// Imposter Ink: social deduction with doodles. Everyone secretly gets the same word, except the imposter
// (two with 8+ players, who don't know about each other), who only knows the category. Everyone draws it,
// the drawings go up on the TV with names, the room argues, and everyone votes for who faked it.
// A caught imposter gets one shot at picking the secret word out of 6 look-alikes from the same category
// to steal the round.
// Phones only show "you're the imposter" once; after that both roles look the same unless you hold to peek.
const WORDS = require('../imposterwords');
const { shuffle, timing, picker, ranked, clean } = require('./util');
const nextWord = picker(WORDS.flatMap(c => c.words.map(word => ({ word, category: c.category }))));

module.exports = {
  id: 'imposter', name: 'Imposter Ink', emoji: '🕵️',
  tagline: 'Everyone draws the secret word. One of you has no idea what it is',
  minPlayers: 3, maxPlayers: 16,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 15, rounds: n <= 4 ? 4 : 5, role: 7, draw: 50, vote: 50, reveal: 7, guess: 25, result: 11,
      voteRight: 100, teamBonus: 100, escape: 400, steal: 300, choices: 6 };
    const impostersPerRound = n >= 8 ? 2 : 1;
    const g = { round: 0, word: null, category: '', imposters: [], order: [], drawings: new Map(), votes: new Map(),
      guesses: new Map(), outcome: null, gained: new Map(), scores: ctx.carried() };
    // fully random every round: anyone can be the imposter again (even several rounds in a row), so
    // "who hasn't had a turn yet" gives nothing away
    const pickImposters = () => shuffle([...ctx.pids]).slice(0, impostersPerRound);
    const isImp = pid => g.imposters.includes(pid);
    const add = (pid, pts) => { g.scores.set(pid, g.scores.get(pid) + pts); g.gained.set(pid, (g.gained.get(pid) || 0) + pts); };

    function startRound() {
      g.round++;
      const w = nextWord();
      g.word = w.word; g.category = w.category;
      g.imposters = pickImposters();
      g.order = shuffle([...ctx.pids]);
      g.drawings = new Map(); g.votes = new Map(); g.guesses = new Map(); g.gained = new Map(); g.outcome = null;
      ctx.phase(g, 'role', S.role, () => ctx.phase(g, 'draw', S.draw, startVote, 2));
    }
    function startVote() {
      ctx.phase(g, 'vote', S.vote, reveal);
    }
    function reveal() {
      const count = pid => [...g.votes.values()].filter(v => v === pid).length;
      const topCrew = Math.max(0, ...ctx.pids.filter(p => !isImp(p)).map(count));
      const caught = g.imposters.filter(p => count(p) > 0 && count(p) > topCrew);
      g.outcome = { caught, counts: new Map(ctx.pids.map(p => [p, count(p)])) };
      g.choices = caught.length ? makeChoices() : [];
      ctx.phase(g, 'reveal', S.reveal, () => (caught.length ? ctx.phase(g, 'guess', S.guess, score) : score()));
    }
    // The steal is multiple choice: the secret word hidden among look-alikes from the SAME category, picking
    // the ones closest in length and look, so the real word doesn't stand out.
    function makeChoices() {
      const pool = (WORDS.find(c => c.category === g.category) || { words: [] }).words.filter(w => w !== g.word);
      const like = w => Math.abs(w.length - g.word.length) + (w.split(' ').length !== g.word.split(' ').length ? 3 : 0)
        + (w[0] === g.word[0] ? -1 : 0) + Math.random() * 3;
      const decoys = pool.map(w => ({ w, d: like(w) })).sort((a, b) => a.d - b.d).slice(0, S.choices - 1).map(x => x.w);
      return shuffle([g.word, ...decoys]);
    }
    function score() {
      const { caught } = g.outcome;
      const crew = ctx.pids.filter(p => !isImp(p));
      // crew who pointed at an imposter
      for (const [voter, target] of g.votes) if (!isImp(voter) && isImp(target)) add(voter, S.voteRight);
      // Evil: every innocent vote that lands on another innocent pays each imposter 75, taken from the voter
      if (ctx.evil) for (const [voter, target] of g.votes) if (!isImp(voter) && !isImp(target)) { add(voter, -75); g.imposters.forEach(i => add(i, 75)); }
      g.outcome.stole = [];
      for (const imp of g.imposters) {
        if (!caught.includes(imp)) { add(imp, S.escape); continue; }
        if (g.guesses.has(imp) && g.guesses.get(imp).ok) { add(imp, S.steal); g.outcome.stole.push(imp); } else crew.forEach(p => add(p, S.teamBonus));
      }
      ctx.phase(g, 'result', S.result, () => (g.round >= S.rounds ? ctx.gameOver(g, 40) : startRound()));
    }

    const revealed = () => ['reveal', 'guess', 'result'].includes(g.phase);
    const gallery = () => g.order.map((pid, i) => ({
      // drawings stay hidden until drawing time is over (otherwise the imposter could copy from the TV)
      no: i + 1, ...ctx.who(pid), img: g.phase !== 'draw' && g.drawings.get(pid) ? '/img/' + g.drawings.get(pid) : null,
      done: g.drawings.has(pid), voted: g.votes.has(pid),
      votes: revealed() ? g.outcome.counts.get(pid) : null,
      imposter: revealed() ? isImp(pid) : null,
      caught: revealed() ? g.outcome.caught.includes(pid) : null,
      gained: g.phase === 'result' ? g.gained.get(pid) || 0 : null,
    }));
    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, category: g.category, imposterCount: impostersPerRound,
      word: g.phase === 'result' || (revealed() && g.outcome && !g.outcome.caught.length) ? g.word : null,
      gallery: ['draw', 'vote', 'reveal', 'guess', 'result'].includes(g.phase) ? gallery() : [],
      caughtNames: revealed() ? g.outcome.caught.map(p => ctx.name(p)) : [],
      stole: g.phase === 'result' ? g.outcome.stole.map(p => ctx.name(p)) : [],
      guesses: g.phase === 'result' ? g.outcome.caught.map(p => {
        const x = g.guesses.get(p);
        return { name: ctx.name(p), guess: x ? x.text : null, ok: x ? x.ok : false, typo: x ? x.ok && !x.exact : false };
      }) : [],
      choices: g.phase === 'guess' ? g.choices : [],
      guessing: g.phase === 'guess' ? g.outcome.caught.map(p => ({ ...ctx.who(p), done: g.guesses.has(p) })) : [],
      scoreboard: ['result', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
      votesCast: g.votes.size, votesNeeded: n,
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => common(),
      playerView(pid) {
        const me = g.order.indexOf(pid) + 1;
        return {
          ...common(),
          role: g.round ? { imposter: isImp(pid), word: isImp(pid) ? null : g.word, category: g.category } : null,
          drawn: g.drawings.has(pid),
          myNo: me,
          myVote: g.votes.has(pid) ? g.order.indexOf(g.votes.get(pid)) + 1 : null,
          canGuess: g.phase === 'guess' && g.outcome.caught.includes(pid) && !g.guesses.has(pid),
          choices: g.phase === 'guess' && g.outcome.caught.includes(pid) ? g.choices : [],
          guessed: g.guesses.has(pid) ? g.guesses.get(pid).text : null,
          gained: g.phase === 'result' ? g.gained.get(pid) || 0 : null,
          score: g.scores.get(pid),
          rank: ranked(ctx, g.scores).findIndex(s => s.name === ctx.name(pid)) + 1,
        };
      },
      action(pid, type, data) {
        if (type === 'drawing') {
          if (g.phase !== 'draw' || Number(data.round) !== g.round) return { error: 'Drawing time is over' };
          if (g.drawings.has(pid)) return { error: 'Already sent' };
          g.drawings.set(pid, data.img ? ctx.saveImage(data.img) : null);
          if (ctx.pids.every(p => g.drawings.has(p))) startVote(); else ctx.broadcast();
          return;
        }
        if (type === 'vote') {
          if (g.phase !== 'vote') return { error: 'Voting is closed' };
          if (g.votes.has(pid)) return { error: 'Already voted' };
          const target = g.order[Number(data.no) - 1];
          if (!target) return { error: 'Pick someone' };
          if (target === pid) return { error: "You can't vote for yourself" };
          g.votes.set(pid, target);
          if (g.votes.size >= n) reveal(); else ctx.broadcast();
          return;
        }
        if (type === 'guess') {
          if (g.phase !== 'guess' || !g.outcome.caught.includes(pid)) return { error: 'Not now' };
          if (g.guesses.has(pid)) return { error: 'Already guessed' };
          const text = clean(data.text, 40);
          if (!g.choices.includes(text)) return { error: 'Pick one of the options' };
          g.guesses.set(pid, { text, ok: text === g.word, exact: true });
          if (g.outcome.caught.every(p => g.guesses.has(p))) score(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
