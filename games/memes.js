// Meme Lab: first everyone writes meme prompts (a 🎲 button suggests one when you're out of ideas). Each round
// one of those prompts is the direction for everyone (built-in ones only if the players' pile runs dry).
// Everyone makes a meme on their phone (their own photo or a plain background, plus captions, stickers and
// filters), then the memes are shown one by one and everyone votes for their favorite (not their own).
// Fully anonymous until the final scoreboard. 3 rounds.
const PROMPTS = require('../memeprompts');
const { shuffle, id, timing, clean, picker, ranked } = require('./util');
const nextPrompt = picker(PROMPTS);
const nextIdea = picker(PROMPTS); // suggestions for the writing screen (separate, so they don't use up round prompts)

module.exports = {
  id: 'memes', name: 'Meme Lab', emoji: '🖼️',
  tagline: 'Upload a photo, caption it, best meme wins',
  minPlayers: 3, maxPlayers: 16,
  create(ctx) {
    const S = { intro: 12, write: 45, rounds: 3, make: 150, show: 4.5, vote: 30, results: 12 };
    const POINTS = 100, ROUND_WIN = 250;
    const n = ctx.pids.length;
    const g = { round: 0, prompt: '', source: 'random', memes: new Map(), order: [], show: 0, votes: new Map(), results: [],
      scores: ctx.carried(), best: null, pool: [], doneWriting: new Set(), lastBy: null };
    const key = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '');
    // Continue: prompts nobody got to play stay in the pile
    if (ctx.prev && ctx.prev.prompts) ctx.prev.prompts.forEach(p => g.pool.push({ ...p, used: false }));
    ctx.keep('prompts', () => g.pool.filter(p => !p.used));

    function startWrite() {
      ctx.phase(g, 'write', S.write, startRound, 1);
    }
    // a player's prompt (a different author than last round when possible), or a built-in one
    function pickPrompt() {
      const left = shuffle(g.pool.filter(p => !p.used));
      const p = left.find(x => x.pid !== g.lastBy) || left[0];
      if (!p) return { text: nextPrompt(), source: 'random' };
      p.used = true;
      g.lastBy = p.pid;
      return { text: p.text, source: 'player' };
    }

    function startRound() {
      g.round++;
      const p = pickPrompt();
      g.prompt = p.text;
      g.source = p.source;
      g.memes = new Map(); g.order = []; g.votes = new Map(); g.results = []; g.show = 0;
      ctx.phase(g, 'make', S.make, startShowcase, 3); // 3s grace for phones sending at the buzzer
    }
    function startShowcase() {
      g.order = shuffle([...g.memes.values()]);
      if (!g.order.length) return endRound();
      g.show = 0;
      ctx.phase(g, 'showcase', S.show, nextShow);
    }
    function nextShow() {
      g.show++;
      if (g.show < g.order.length) return ctx.phase(g, 'showcase', S.show, nextShow);
      if (g.order.length < 2) return showResults();
      ctx.phase(g, 'vote', S.vote, showResults);
    }
    // everyone with at least one meme that isn't theirs gets to vote
    const voters = () => ctx.pids.filter(p => g.order.some(m => m.pid !== p));
    function showResults() {
      const tally = new Map(g.order.map(m => [m.id, 0]));
      for (const v of g.votes.values()) if (tally.has(v)) tally.set(v, tally.get(v) + 1);
      const top = Math.max(0, ...tally.values());
      g.results = g.order.map(m => {
        const votes = tally.get(m.id);
        const winner = top > 0 && votes === top;
        let points = votes * POINTS + (winner ? ROUND_WIN : 0);
        // Evil: a meme nobody voted for gets the maker publicly fined −100, paid to the round's winners
        if (ctx.evil && !votes && g.order.length >= 2) points = -100;
        if (ctx.evil && winner) points += 100 * g.order.filter(o => !tally.get(o.id)).length;
        g.scores.set(m.pid, g.scores.get(m.pid) + points);
        if (!g.best || votes > g.best.votes) g.best = { img: m.img, votes, prompt: g.prompt };
        return { id: m.id, img: m.img, votes, points, winner, pid: m.pid };
      }).sort((a, b) => b.votes - a.votes);
      ctx.phase(g, 'results', S.results, endRound);
    }
    function endRound() {
      if (g.round >= S.rounds) return ctx.gameOver(g, 40);
      startRound();
    }

    const memeView = m => ({ id: m.id, img: '/img/' + m.img });
    // anonymous: no names, colors or authors in any results list
    const resultsView = () => g.results.map(({ pid, img, ...r }) => ({ ...r, img: '/img/' + img }));
    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, prompt: g.prompt, source: g.source,
      pile: g.pool.filter(p => !p.used).length,
      showing: g.phase === 'showcase' && g.order[g.show] ? memeView(g.order[g.show]) : null,
      showNo: g.show + 1, showTotal: g.order.length,
      results: g.phase === 'results' ? resultsView() : [],
      best: g.phase === 'over' && g.best ? { ...g.best, img: '/img/' + g.best.img } : null,
      scoreboard: g.phase === 'over' ? ranked(ctx, g.scores) : [],
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, startWrite),
      hostView: () => ({
        ...common(),
        gallery: g.phase === 'vote' ? g.order.map(memeView) : [],
        players: ctx.pids.map(pid => ({ ...ctx.who(pid), made: g.memes.has(pid), voted: g.votes.has(pid),
          wrote: g.pool.filter(p => p.pid === pid && !p.used).length, doneWriting: g.doneWriting.has(pid) })),
        votesCast: g.votes.size, votesNeeded: voters().length,
      }),
      playerView: pid => {
        const mine = g.memes.get(pid);
        const myResult = g.results.find(r => r.pid === pid);
        return {
          ...common(),
          made: !!mine, myMeme: mine ? '/img/' + mine.img : null,
          myPrompts: g.pool.filter(p => p.pid === pid && !p.used).map(p => p.text), myDone: g.doneWriting.has(pid),
          canVote: g.phase === 'vote' && voters().includes(pid) && !g.votes.has(pid),
          voted: g.votes.has(pid),
          options: g.phase === 'vote' ? g.order.filter(m => m.pid !== pid).map(memeView) : [],
          mine: myResult ? { votes: myResult.votes, points: myResult.points, winner: myResult.winner } : null,
          score: g.scores.get(pid),
        };
      },
      action(pid, type, data) {
        if (type === 'idea') return { ok: true, text: nextIdea() };
        if (type === 'prompt') {
          if (g.phase !== 'write') return { error: 'Prompt writing is over' };
          const text = clean(data.text, 90);
          if (text.length < 3) return { error: 'Write a bit more' };
          if (g.pool.filter(p => p.pid === pid && !p.used).length >= 6) return { error: 'That\'s plenty from you (6 max)' };
          if (g.pool.some(p => key(p.text) === key(text))) return { error: 'Someone already wrote that one' };
          g.pool.push({ text, pid, used: false });
          g.doneWriting.delete(pid);
          ctx.broadcast();
          return;
        }
        if (type === 'moreWriting') {
          if (g.phase === 'write') { g.doneWriting.delete(pid); ctx.broadcast(); }
          return;
        }
        if (type === 'doneWriting') {
          if (g.phase !== 'write') return;
          g.doneWriting.add(pid);
          if (ctx.pids.every(p => g.doneWriting.has(p))) startRound(); else ctx.broadcast();
          return;
        }
        if (type === 'meme') {
          if (g.phase !== 'make' || Number(data.round) !== g.round) return { error: 'Time is up for this round' };
          if (g.memes.has(pid)) return { error: 'You already sent your meme' };
          const img = ctx.saveImage(data.img);
          if (!img) return { error: 'Could not save that image. Try a smaller photo.' };
          g.memes.set(pid, { id: id(), img, pid });
          if (g.memes.size >= n) startShowcase(); else ctx.broadcast();
          return;
        }
        if (type === 'vote') {
          if (g.phase !== 'vote') return { error: 'Voting is closed' };
          if (g.votes.has(pid)) return { error: 'Already voted' };
          const m = g.order.find(x => x.id === data.id);
          if (!m) return { error: 'Unknown meme' };
          if (m.pid === pid) return { error: "You can't vote for your own meme!" };
          g.votes.set(pid, m.id);
          if (g.votes.size >= voters().length) showResults(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
