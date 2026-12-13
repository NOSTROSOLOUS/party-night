// Pants on Fire: everyone writes two true things about themselves and one lie. One by one, the TV shows each
// player's three statements (shuffled) and everybody else tries to spot the lie.
// Spot it: +100. Fool someone with your lie: +100 for each person fooled. Fool EVERYONE: +100 bonus.
const { timing, clean, shuffle, ranked } = require('./util');

const IDEAS = ['a weird food you love', 'a celebrity you met', 'a bone you broke', 'a job you had', 'a talent nobody knows about',
  'the worst date you went on', 'something you got in trouble for', 'a country you visited', 'a phobia', 'an embarrassing nickname',
  'a famous person you look like', 'a crime you (almost) committed', 'something you collect', 'your first concert'];

module.exports = {
  id: 'pants', name: 'Pants on Fire', emoji: '🔥',
  tagline: 'Two truths and a lie. Spot everyone else\'s lies, sell your own',
  minPlayers: 3, maxPlayers: 12,
  create(ctx) {
    const S = { intro: 15, write: 100, guess: 20, reveal: 8, maxLen: 90, spot: 100, fool: 100, fooledAll: 100 };
    const g = { sets: new Map(), order: shuffle([...ctx.pids]), idx: -1, guesses: new Map(), result: null,
      scores: ctx.carried(), gained: new Map() };
    const add = (pid, pts) => { g.scores.set(pid, g.scores.get(pid) + pts); g.gained.set(pid, (g.gained.get(pid) || 0) + pts); };
    const author = () => g.order[g.idx];
    const guessers = () => ctx.pids.filter(p => p !== author());

    function nextUp() {
      g.idx++;
      while (g.idx < g.order.length && !g.sets.has(g.order[g.idx])) g.idx++; // didn't write anything: skipped
      if (g.idx >= g.order.length) return ctx.gameOver(g, 35);
      g.guesses = new Map(); g.result = null; g.gained = new Map();
      ctx.phase(g, 'guess', S.guess, reveal, 1);
      if (!guessers().length) reveal();
    }
    function reveal() {
      const set = g.sets.get(author()), gs = guessers();
      const right = gs.filter(p => g.guesses.get(p) === set.lie), fooled = gs.filter(p => g.guesses.has(p) && g.guesses.get(p) !== set.lie);
      right.forEach(p => add(p, S.spot));
      add(author(), fooled.length * S.fool + (gs.length > 1 && fooled.length === gs.length ? S.fooledAll : 0));
      if (ctx.evil) {
        // Evil: every fooled guesser PAYS the liar 50, and everyone who caught the lie takes 50 from the liar
        fooled.forEach(p => { add(p, -50); add(author(), 50); });
        right.forEach(p => { add(p, 50); add(author(), -50); });
      }
      g.result = { lie: set.lie, fooledAll: gs.length > 1 && fooled.length === gs.length,
        picks: set.items.map((_, i) => gs.filter(p => g.guesses.get(p) === i).map(ctx.who)) };
      ctx.phase(g, 'reveal', S.reveal, nextUp);
    }

    const common = () => {
      const a = author(), set = a && g.sets.get(a);
      return {
        ...timing(g), maxLen: S.maxLen, ideas: IDEAS, turnNo: g.idx + 1, turns: g.order.length,
        author: set && ['guess', 'reveal'].includes(g.phase) ? ctx.who(a) : null,
        items: set && ['guess', 'reveal'].includes(g.phase) ? set.items : [],
        result: g.phase === 'reveal' ? g.result : null,
        scoreboard: ['reveal', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
      };
    };
    return {
      start: () => ctx.phase(g, 'intro', S.intro, () => ctx.phase(g, 'write', S.write, nextUp, 2)),
      hostView: () => ({ ...common(),
        players: g.phase === 'write' ? ctx.pids.map(p => ({ ...ctx.who(p), done: g.sets.has(p) }))
          : g.phase === 'guess' ? guessers().map(p => ({ ...ctx.who(p), done: g.guesses.has(p) })) : [] }),
      playerView(pid) {
        return { ...common(), wrote: g.sets.has(pid), isAuthor: author() === pid && g.phase !== 'write',
          myGuess: g.guesses.has(pid) ? g.guesses.get(pid) : null, gained: g.gained.get(pid) || 0,
          score: g.scores.get(pid), rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (type === 'write') {
          if (g.phase !== 'write') return { error: 'Too late!' };
          if (g.sets.has(pid)) return { error: 'Already submitted' };
          const truths = [clean(data.t1, S.maxLen), clean(data.t2, S.maxLen)], lie = clean(data.lie, S.maxLen);
          if (!truths[0] || !truths[1] || !lie) return { error: 'Fill in all three' };
          const items = shuffle([...truths.map(text => ({ text })), { text: lie, lie: true }]);
          g.sets.set(pid, { items: items.map(x => x.text), lie: items.findIndex(x => x.lie) });
          if (ctx.pids.every(p => g.sets.has(p))) nextUp(); else ctx.broadcast();
          return;
        }
        if (type === 'guess') {
          if (g.phase !== 'guess') return { error: 'No guessing right now' };
          if (pid === author()) return { error: 'You know your own lie 😏' };
          if (g.guesses.has(pid)) return { error: 'Already guessed' };
          const i = Number(data.i);
          if (![0, 1, 2].includes(i)) return { error: 'Pick one' };
          g.guesses.set(pid, i);
          if (guessers().every(p => g.guesses.has(p))) reveal(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
