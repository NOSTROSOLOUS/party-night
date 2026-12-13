// Bar Fight: fill-in-the-blank rap showcase. Every round, everyone writes a 4-line verse roasting a random
// player: your phone asks for a word without showing the line it goes into, then shows the finished line and
// you write a second line that rhymes. Twice. Then every verse is performed on the TV (anonymously, read aloud
// over a beat, one line at a time) while everyone else mashes 🔥 / 👎. Finally everyone votes for the best
// verse (not their own). Cash = share of the votes + a bonus for the most 🔥, bigger every round. 3 rounds.
const BARS = require('../rapbars');
const { shuffle, timing, clean, picker, ranked } = require('./util');
const nextTemplate = picker(BARS.templates);

module.exports = {
  id: 'rap', name: 'Bar Fight', emoji: '🎤',
  tagline: 'Fill-in-the-blank rap verses. Everyone raps, the crowd crowns the best',
  minPlayers: 3, maxPlayers: 16,
  create(ctx) {
    const S = { intro: 14, rounds: 3, write: 160, introBar: 2.6, vote: 30, results: 14, standings: 9, maxReactPerSec: 6 };
    const POT = [1000, 1500, 2000], CHEER = [250, 375, 500]; // per round: vote-share pot, most-🔥 bonus
    const n = ctx.pids.length;
    const roasted = new Map(ctx.pids.map(p => [p, new Set()])); // who each player has already roasted
    const g = { round: 0, verses: new Map(), order: [], p: -1, votes: new Map(), results: [],
      cash: ctx.carried('cash'), lastReact: new Map() };

    // Roast targets: everyone roasts someone else and everyone gets roasted once, new targets each round if possible.
    function pickTargets() {
      let best = null, bestCost = Infinity;
      for (let t = 0; t < 300 && bestCost > 0; t++) {
        const s = shuffle([...ctx.pids]);
        if (s.some((p, i) => p === ctx.pids[i])) continue;
        const cost = ctx.pids.reduce((c, p, i) => c + (roasted.get(p).has(s[i]) ? 1 : 0), 0);
        if (cost < bestCost) { best = s; bestCost = cost; }
      }
      if (!best) best = ctx.pids.map((p, i) => ctx.pids[(i + 1) % n]);
      ctx.pids.forEach((p, i) => roasted.get(p).add(best[i]));
      return new Map(ctx.pids.map((p, i) => [p, best[i]]));
    }

    // ---- writing ----
    function startRound() {
      g.round++;
      const targets = pickTargets();
      g.verses = new Map(ctx.pids.map(p => [p, {
        pid: p, opp: targets.get(p), t: [nextTemplate(), nextTemplate()], words: ['', ''], lines: ['', ''], step: 0,
        fire: 0, boo: 0, votes: 0,
      }]));
      ctx.phase(g, 'write', S.write, startShow, 3); // 3s grace for phones sending at the buzzer
    }
    const pickFrom = list => list[Math.floor(Math.random() * list.length)];
    const filled = (v, i) => v.t[i].line.replace(/\{opp\}/g, ctx.name(v.opp)).replace('___', v.words[i]);
    const verseLines = v => [filled(v, 0), v.lines[0], filled(v, 1), v.lines[1]];
    const done = pid => g.verses.get(pid).step >= 4;

    // ---- performances ----
    function startShow() {
      for (const v of g.verses.values()) { // anyone who ran out of time
        for (const i of [0, 1]) {
          if (!v.words[i]) v.words[i] = pickFrom(BARS.fillWords);
          if (!v.lines[i]) v.lines[i] = pickFrom(BARS.fillLines);
        }
        v.step = 4;
      }
      g.order = shuffle([...g.verses.values()]);
      g.p = -1;
      nextPerformance();
    }
    // a one-bar beat intro, then about 13 characters a second for the voice, plus small pauses between lines
    const verseSeconds = v => S.introBar + Math.max(9, Math.min(24, 2 + verseLines(v).join(' ').length / 13));
    function nextPerformance() {
      g.p++;
      g.lastReact = new Map();
      if (g.p >= g.order.length) return startVote();
      ctx.phase(g, 'perform', verseSeconds(g.order[g.p]), nextPerformance);
    }

    // ---- voting and payouts ----
    function startVote() {
      g.votes = new Map();
      ctx.phase(g, 'vote', S.vote, showResults);
    }
    function showResults() {
      const r = g.round - 1;
      const total = [...g.order].reduce((s, v) => s + v.votes, 0);
      const topVotes = Math.max(...g.order.map(v => v.votes));
      const topFire = Math.max(...g.order.map(v => v.fire));
      const fireLeaders = g.order.filter(v => v.fire === topFire && topFire > 0);
      g.results = g.order.map((v, i) => {
        const cheer = fireLeaders.length === 1 && fireLeaders[0] === v;
        let pay = (total ? Math.round(POT[r] * v.votes / total) : 0) + (cheer ? CHEER[r] : 0);
        // Evil: every 👎 costs the rapper $20, and the most-booed verse pays its victim damages
        if (ctx.evil) {
          pay -= v.boo * 20;
          const topBoo = Math.max(...g.order.map(x => x.boo));
          if (v.boo && v.boo === topBoo && g.order.filter(x => x.boo === topBoo).length === 1 && v.opp !== v.pid && g.cash.has(v.opp)) {
            pay -= CHEER[r];
            g.cash.set(v.opp, g.cash.get(v.opp) + CHEER[r]);
          }
        }
        g.cash.set(v.pid, g.cash.get(v.pid) + pay);
        return { no: i + 1, pid: v.pid, votes: v.votes, fire: v.fire, boo: v.boo, cheer, pay, winner: topVotes > 0 && v.votes === topVotes };
      }).sort((a, b) => b.votes - a.votes || b.fire - a.fire);
      ctx.phase(g, 'results', S.results, () => ctx.phase(g, 'standings', S.standings,
        () => (g.round >= S.rounds ? ctx.gameOver(g, 40) : startRound())));
    }

    // throttle broadcasts while people are mashing the reaction buttons
    let reactTimer = null;
    const soonBroadcast = () => { if (!reactTimer) reactTimer = ctx.after(0.25, () => { reactTimer = null; ctx.broadcast(); }); };

    // ---- views (verses stay anonymous until the results) ----
    const performView = () => {
      const v = g.order[g.p];
      return v && { no: g.p + 1, of: g.order.length, lines: verseLines(v), target: ctx.who(v.opp), fire: v.fire, boo: v.boo, introBar: S.introBar };
    };
    const optionsView = () => g.order.map((v, i) => ({ no: i + 1, lines: verseLines(v), target: ctx.name(v.opp) }));
    const resultsView = () => g.results.map(r => {
      const v = g.verses.get(r.pid);
      return { ...r, pid: undefined, by: ctx.who(r.pid), target: ctx.name(v.opp), lines: verseLines(v) };
    });
    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, pots: { share: POT[g.round - 1] || 0, cheer: CHEER[g.round - 1] || 0 },
      perform: g.phase === 'perform' ? performView() : null,
      results: g.phase === 'results' ? resultsView() : [],
      scoreboard: ['standings', 'over'].includes(g.phase)
        ? ranked(ctx, g.cash).map(s => ({ ...s, score: '$' + s.score.toLocaleString('en-US') })) : [],
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({
        ...common(),
        players: ctx.pids.map(pid => ({ ...ctx.who(pid), done: g.verses.has(pid) && done(pid), voted: g.votes.has(pid) })),
        options: g.phase === 'vote' ? optionsView() : [],
        votesCast: g.votes.size, votesNeeded: n,
      }),
      playerView(pid) {
        const v = g.verses.get(pid);
        let write = null;
        if (g.phase === 'write' && v) {
          // only what this player is allowed to see so far: the line stays hidden until the word is in
          write = {
            opp: ctx.who(v.opp), step: v.step,
            hint: v.step === 0 ? v.t[0].hint : v.step === 2 ? v.t[1].hint : null,
            lines: [v.step >= 1 ? filled(v, 0) : null, v.step >= 2 ? v.lines[0] : null, v.step >= 3 ? filled(v, 1) : null, v.step >= 4 ? v.lines[1] : null],
            rhyme: v.step === 1 ? v.words[0] : v.step === 3 ? v.words[1] : null,
          };
        }
        const performing = g.phase === 'perform' && g.order[g.p];
        const myNo = g.order.indexOf(v) + 1;
        const mine = g.results.find(r => r.pid === pid);
        return {
          ...common(), write,
          myVerse: performing ? performing.pid === pid : false,
          canReact: performing ? performing.pid !== pid : false,
          options: g.phase === 'vote' ? optionsView().filter(o => o.no !== myNo) : [],
          canVote: g.phase === 'vote' && !g.votes.has(pid),
          voted: g.votes.has(pid),
          mine: mine ? { votes: mine.votes, pay: mine.pay, cheer: mine.cheer, winner: mine.winner, rank: g.results.indexOf(mine) + 1 } : null,
          cash: g.cash.get(pid),
        };
      },
      action(pid, type, data) {
        if (type === 'word' || type === 'line') {
          if (g.phase !== 'write' || Number(data.round) !== g.round) return { error: 'Writing time is over' };
          const v = g.verses.get(pid);
          const want = type === 'word' ? [0, 2] : [1, 3];
          if (!want.includes(v.step)) return { error: 'Not that step' };
          const text = clean(data.text, type === 'word' ? 30 : 80);
          if (!text) return { error: type === 'word' ? 'Type a word first' : 'Write your line first' };
          if (type === 'word') v.words[v.step / 2] = text.replace(/[.!?,;:]+$/, '');
          else v.lines[(v.step - 1) / 2] = text;
          v.step++;
          if (ctx.pids.every(done)) startShow(); else ctx.broadcast();
          return;
        }
        if (type === 'react') {
          if (g.phase !== 'perform') return;
          const v = g.order[g.p];
          if (v.pid === pid) return { error: 'No cheering for yourself!' };
          const now = Date.now(), times = (g.lastReact.get(pid) || []).filter(t => now - t < 1000);
          if (times.length >= S.maxReactPerSec) return; // mashing limit
          times.push(now);
          g.lastReact.set(pid, times);
          if (data.kind === 'boo') v.boo++; else v.fire++;
          soonBroadcast();
          return;
        }
        if (type === 'vote') {
          if (g.phase !== 'vote') return { error: 'Voting is closed' };
          if (g.votes.has(pid)) return { error: 'Already voted' };
          const v = g.order[Number(data.no) - 1];
          if (!v) return { error: 'Pick a verse' };
          if (v.pid === pid) return { error: "You can't vote for your own verse" };
          g.votes.set(pid, v.pid);
          v.votes++;
          if (g.votes.size >= n) showResults(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
