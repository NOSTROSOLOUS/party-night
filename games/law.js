// Hidden Law: an inductive card game. The game secretly picks a LAW that decides which card may follow which
// ("colors alternate", "after a red card go higher"...). Players take turns playing a card from their hand onto
// the line: right cards join the main line, wrong cards drop below it and cost 2 penalty cards. Everyone watches
// the pattern grow and tries to crack the law.
//   - No play: if you think nothing in your hand fits, say so. Right = new hand with one card fewer. Wrong = the
//     game plays a fitting card for you and you draw 2.
//   - The Prophet: right after a correct play you may declare yourself Prophet (once per game, 3+ players). You
//     stop playing and judge everyone else's cards instead: +1 for every right call, +4 if you're still Prophet at
//     the end. Call one wrong and you're overthrown (3 penalty cards) and back in the game.
//   - Prove it: on your turn you can claim you know the law. You get 5 test cards and must say which would be
//     accepted next. All 5 right = you crack it, the round ends with a big bonus. Any wrong = 3 penalty cards.
// A round ends when someone empties their hand, cracks the law, or the line gets long. Fewest cards wins.
// Difficulty is voted at the start: Easy, Medium, Hard, or Escalating (one round of each).
const { shuffle, timing, ranked } = require('./util');

const SUITS = ['S', 'H', 'D', 'C'];
const red = c => c.s === 'H' || c.s === 'D';
const odd = c => c.r % 2 === 1;
const face = c => c.r >= 11;
const PRIMES = [2, 3, 5, 7, 11, 13];
// every law: ok(line, card) where line = accepted cards so far (last = previous card)
const LAWS = [
  // ---- easy: one simple property, or the last card only ----
  { id: 'altcolor', diff: 'easy', text: 'Colors alternate: red, black, red, black…', ok: (l, c) => red(c) !== red(l.at(-1)) },
  { id: 'samecolor', diff: 'easy', text: 'Same color as the last card', ok: (l, c) => red(c) === red(l.at(-1)) },
  { id: 'diffsuit', diff: 'easy', text: 'Any suit except the last card\'s suit', ok: (l, c) => c.s !== l.at(-1).s },
  { id: 'suitrank', diff: 'easy', text: 'Same suit OR same rank as the last card', ok: (l, c) => c.s === l.at(-1).s || c.r === l.at(-1).r },
  { id: 'altparity', diff: 'easy', text: 'Odd and even alternate (A=1, J=11, Q=12, K=13)', ok: (l, c) => odd(c) !== odd(l.at(-1)) },
  { id: 'close', diff: 'easy', text: 'Within 3 of the last card\'s rank (A is 1, K is 13, no wrapping)', ok: (l, c) => Math.abs(c.r - l.at(-1).r) <= 3 },
  { id: 'numbers', diff: 'easy', text: 'Number cards only (2–10). No aces, no faces', ok: (l, c) => c.r >= 2 && c.r <= 10 },
  { id: 'higher', diff: 'easy', text: 'Higher than the last card. After a Q or K, anything goes', ok: (l, c) => l.at(-1).r >= 12 || c.r > l.at(-1).r },
  // ---- medium: two properties or a conditional ----
  { id: 'redup', diff: 'medium', text: 'After a red card play higher or equal; after a black card play lower or equal', ok: (l, c) => (red(l.at(-1)) ? c.r >= l.at(-1).r : c.r <= l.at(-1).r) },
  { id: 'suitcycle', diff: 'medium', text: 'Suits go in a circle: ♠ → ♥ → ♦ → ♣ → ♠', ok: (l, c) => c.s === SUITS[(SUITS.indexOf(l.at(-1).s) + 1) % 4] },
  { id: 'paritycolor', diff: 'medium', text: 'After an odd card play red; after an even card play black', ok: (l, c) => red(c) === odd(l.at(-1)) },
  { id: 'altcolorrank', diff: 'medium', text: 'Colors alternate AND the rank must change', ok: (l, c) => red(c) !== red(l.at(-1)) && c.r !== l.at(-1).r },
  { id: 'primes', diff: 'medium', text: 'Prime ranks only: 2, 3, 5, 7, J (11), K (13)', ok: (l, c) => PRIMES.includes(c.r) },
  { id: 'sum14', diff: 'medium', text: 'This card + the last card add up to 14 or more', ok: (l, c) => c.r + l.at(-1).r >= 14 },
  { id: 'faceswitch', diff: 'medium', text: 'After a face card (J, Q, K) play a number card; otherwise any suit except the last one', ok: (l, c) => (face(l.at(-1)) ? c.r >= 2 && c.r <= 10 : c.s !== l.at(-1).s) },
  { id: 'lowhigh', diff: 'medium', text: 'Low (A–7) and high (8–K) cards alternate', ok: (l, c) => (c.r >= 8) !== (l.at(-1).r >= 8) },
  // ---- hard: looks further back or mixes rules ----
  { id: 'trend', diff: 'hard', text: 'Keep the trend: if the last card went up, go up again; if it went down, go down. After a tie (or at the top/bottom), anything',
    ok: (l, c) => {
      if (l.length < 2) return true;
      const a = l.at(-2).r, b = l.at(-1).r;
      if (a === b) return true;
      if (b > a) return b === 13 || c.r > b;
      return b === 1 || c.r < b;
    } },
  { id: 'twoback', diff: 'hard', text: 'Same color as the card TWO before it', ok: (l, c) => (l.length < 2 ? true : red(c) === red(l.at(-2))) },
  { id: 'oddswitch', diff: 'hard', text: 'After an odd card change color; after an even card keep the same color', ok: (l, c) => (odd(l.at(-1)) ? red(c) !== red(l.at(-1)) : red(c) === red(l.at(-1))) },
  { id: 'mult3', diff: 'hard', text: 'This card + the last card add up to a multiple of 3', ok: (l, c) => (c.r + l.at(-1).r) % 3 === 0 },
  { id: 'blackhigher', diff: 'hard', text: 'After ♠ or ♣ play higher (after a K anything); after ♥ or ♦ play a different suit', ok: (l, c) => (red(l.at(-1)) ? c.s !== l.at(-1).s : l.at(-1).r === 13 || c.r > l.at(-1).r) },
  { id: 'nothree', diff: 'hard', text: 'Never two of the same suit in a row, and never three of the same color in a row',
    ok: (l, c) => c.s !== l.at(-1).s && !(l.length >= 2 && red(l.at(-1)) === red(l.at(-2)) && red(c) === red(l.at(-1))) },
  { id: 'rankgap', diff: 'hard', text: 'The gap from the last card\'s rank must be 2, 3 or 4 (up or down)', ok: (l, c) => [2, 3, 4].includes(Math.abs(c.r - l.at(-1).r)) },
];
const DIFFS = ['easy', 'medium', 'hard'];

module.exports = {
  id: 'law', name: 'Hidden Law', emoji: '🔮',
  tagline: 'The game made up a secret rule for which card can come next. Crack it',
  minPlayers: 2, maxPlayers: 8,
  LAWS,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 20, vote: 15, turn: 30, judge: 15, result: 3.5, prophetOffer: 6, test: 40, testResult: 7, reveal: 14,
      hand: n <= 4 ? 8 : n <= 6 ? 7 : 6, maxHand: 16, penalty: 2, noPlayPenalty: 2, prophetPenalty: 3, testPenalty: 3,
      testCards: 5, minLineForTest: 5, outBonus: 6, solveBonus: 10, prophetKeep: 4, cap: 20 + 2 * n };
    let cardNo = 0;
    const draw = () => ({ id: 'k' + ++cardNo, r: 1 + Math.floor(Math.random() * 13), s: SUITS[Math.floor(Math.random() * 4)] });
    const g = {
      votes: new Map(), plan: [], round: 0, rounds: 0, law: null, used: new Set(),
      line: [], hands: new Map(), order: shuffle([...ctx.pids]), turnIdx: -1, cur: null, plays: 0,
      prophet: null, wasProphet: new Set(), rp: new Map(), pending: null, result: null, test: null,
      solver: null, out: null, roundRows: null, scores: ctx.carried(),
    };
    const accepted = () => g.line.map(x => x.c);
    const fits = c => g.law.ok(accepted(), c);
    const give = (pid, k) => { const h = g.hands.get(pid); for (let i = 0; i < k && h.length < S.maxHand; i++) h.push(draw()); };
    const canProphet = pid => n >= 3 && !g.prophet && !g.wasProphet.has(pid) && g.hands.get(pid).length > 0
      && g.order.filter(p => p !== pid && g.hands.get(p).length).length >= 2;

    // ---- difficulty vote ----
    function startVote() { ctx.phase(g, 'vote', S.vote, decideDifficulty); }
    function decideDifficulty() {
      const count = k => [...g.votes.values()].filter(v => v === k).length;
      const best = ['medium', 'easy', 'hard', 'escalate'].sort((a, b) => count(b) - count(a))[0];
      g.choice = count(best) ? best : 'medium';
      g.plan = g.choice === 'escalate' ? [...DIFFS] : [g.choice, g.choice];
      g.rounds = g.plan.length;
      startRound();
    }

    function startRound() {
      g.round++;
      const diff = g.plan[g.round - 1];
      let pool = LAWS.filter(l => l.diff === diff && !g.used.has(l.id));
      if (!pool.length) pool = LAWS.filter(l => l.diff === diff);
      g.law = pool[Math.floor(Math.random() * pool.length)];
      g.used.add(g.law.id);
      g.line = [{ c: draw(), side: [] }];
      g.hands = new Map(ctx.pids.map(p => [p, Array.from({ length: S.hand }, draw)]));
      g.prophet = null; g.wasProphet = new Set(); g.rp = new Map(ctx.pids.map(p => [p, 0]));
      g.plays = 0; g.solver = null; g.oldLaw = null; g.out = null; g.result = null; g.test = null; g.pending = null; g.roundRows = null;
      g.turnIdx = (g.round - 1) % n - 1;
      nextTurn();
    }
    function nextTurn() {
      for (let i = 0; i < n; i++) {
        g.turnIdx = (g.turnIdx + 1) % n;
        const p = g.order[g.turnIdx];
        if (p !== g.prophet) { g.cur = p; break; }
      }
      g.pending = null; g.result = null; g.test = null;
      ctx.phase(g, 'turn', S.turn, () => {
        const h = g.hands.get(g.cur);
        play(g.cur, h[Math.floor(Math.random() * h.length)], true);
      });
    }
    function play(pid, card, timedOut) {
      g.pending = { pid, kind: 'play', card, timedOut: !!timedOut };
      g.hands.set(pid, g.hands.get(pid).filter(c => c.id !== card.id));
      judgeOrResolve();
    }
    function noPlay(pid) {
      g.pending = { pid, kind: 'noplay', hand: [...g.hands.get(pid)] };
      judgeOrResolve();
    }
    function judgeOrResolve() {
      if (g.prophet && g.prophet !== g.pending.pid) return ctx.phase(g, 'judge', S.judge, () => resolve(null));
      resolve(null);
    }
    function resolve(prophetSaid) {
      const p = g.pending, pid = p.pid;
      g.plays++;
      const r = { pid, kind: p.kind, prophetSaid, overthrown: false, timedOut: p.timedOut };
      if (p.kind === 'play') {
        r.card = p.card;
        r.correct = fits(p.card);
        if (r.correct) g.line.push({ c: p.card, side: [] });
        else { g.line.at(-1).side.push(p.card); give(pid, S.penalty); r.drew = S.penalty; }
      } else {
        const good = p.hand.filter(fits);
        r.correct = !good.length;
        r.hand = p.hand;
        if (r.correct) {
          // right: hand is swapped for a new one with one card fewer
          g.hands.set(pid, []);
          give(pid, Math.max(0, p.hand.length - 1));
        } else {
          const c = good[Math.floor(Math.random() * good.length)];
          g.hands.set(pid, g.hands.get(pid).filter(x => x.id !== c.id));
          g.line.push({ c, side: [] });
          r.card = c;
          give(pid, S.noPlayPenalty); r.drew = S.noPlayPenalty;
        }
      }
      if (g.prophet && g.prophet !== pid) {
        if (prophetSaid === null) r.prophetSilent = true;
        else if (prophetSaid === r.correct) g.rp.set(g.prophet, g.rp.get(g.prophet) + 1);
        else { r.overthrown = ctx.who(g.prophet); give(g.prophet, S.prophetPenalty); g.prophet = null; }
      }
      g.pending = null;
      g.result = r;
      const offer = r.correct && p.kind === 'play' && canProphet(pid);
      r.offer = offer;
      ctx.phase(g, 'result', offer ? S.prophetOffer : S.result, afterResult);
    }
    function afterResult() {
      const empty = ctx.pids.find(p => p !== g.prophet && !g.hands.get(p).length);
      if (empty) { g.out = empty; return endRound(); }
      if (g.plays >= S.cap) return endRound();
      // Evil: halfway through the round the law CHANGES (same difficulty). Everything you learned is a lie now.
      if (ctx.evil && !g.oldLaw && g.plays >= Math.floor(S.cap / 2)) {
        const pool = LAWS.filter(l => l.diff === g.law.diff && l.id !== g.law.id);
        g.oldLaw = g.law;
        g.law = pool[Math.floor(Math.random() * pool.length)];
        ctx.announce('⚡', 'THE LAW HAS CHANGED', 'Everything you figured out? Worthless now. Mwahaha.');
      }
      nextTurn();
    }

    // ---- prove it ----
    function startTest(pid) {
      const line = accepted();
      let cards;
      for (let tries = 0; tries < 40; tries++) {
        cards = Array.from({ length: S.testCards }, draw);
        const yes = cards.filter(c => g.law.ok(line, c)).length;
        if (yes >= 1 && yes <= S.testCards - 1) break; // a mix of right and wrong
      }
      g.test = { pid, cards: cards.map(c => ({ ...c, truth: g.law.ok(line, c) })), marks: null, passed: null };
      ctx.phase(g, 'test', S.test, () => answer([]));
    }
    function answer(marks) {
      const t = g.test;
      t.marks = t.cards.map((_, i) => marks[i] === true);
      t.passed = t.cards.every((c, i) => c.truth === t.marks[i]);
      g.plays++;
      if (t.passed) { g.solver = t.pid; return ctx.phase(g, 'testResult', S.testResult, endRound); }
      give(t.pid, S.testPenalty);
      ctx.phase(g, 'testResult', S.testResult, afterResult);
    }

    function endRound() {
      const others = ctx.pids;
      const maxH = Math.max(...others.map(p => g.hands.get(p).length));
      g.roundRows = others.map(p => {
        const hand = g.hands.get(p).length;
        const parts = [];
        let pts = maxH - hand;
        if (pts) parts.push(`${pts} for cards`);
        if (p === g.out) { pts += S.outBonus; parts.push(`+${S.outBonus} went out`); }
        if (p === g.solver) { pts += S.solveBonus; parts.push(`+${S.solveBonus} cracked it`); }
        if (g.rp.get(p)) { pts += g.rp.get(p); parts.push(`+${g.rp.get(p)} prophecy`); }
        if (p === g.prophet) { pts += S.prophetKeep; parts.push(`+${S.prophetKeep} still Prophet`); }
        g.scores.set(p, g.scores.get(p) + pts);
        return { ...ctx.who(p), hand, pts, parts };
      }).sort((a, b) => b.pts - a.pts);
      ctx.phase(g, 'reveal', S.reveal, () => (g.round >= g.rounds ? ctx.gameOver(g, 40) : startRound()));
    }

    // ---- views ----
    const lineView = () => g.line.map(x => ({ c: x.c, side: x.side }));
    const handSizes = () => g.order.map(p => ({ ...ctx.who(p), cards: g.hands.size ? g.hands.get(p).length : 0, prophet: p === g.prophet,
      turn: p === g.cur && ['turn', 'judge', 'test'].includes(g.phase), voted: g.votes.has(p) }));
    const resultView = () => (g.result ? { ...g.result, ...ctx.who(g.result.pid), pid: undefined } : null);
    const testView = reveal => (g.test ? { ...ctx.who(g.test.pid), cards: g.test.cards.map((c, i) => ({ r: c.r, s: c.s,
      truth: reveal ? c.truth : undefined, mark: reveal ? g.test.marks[i] : undefined })), passed: reveal ? g.test.passed : null } : null);
    const common = () => ({
      ...timing(g), round: g.round, rounds: g.rounds, diff: g.plan[g.round - 1] || null, choice: g.choice || null,
      line: g.round ? lineView() : [], players: handSizes(), cur: g.cur ? ctx.who(g.cur) : null,
      prophet: g.prophet ? ctx.who(g.prophet) : null, plays: g.plays, cap: S.cap, canTest: g.line.length >= S.minLineForTest,
      pending: g.pending ? { ...ctx.who(g.pending.pid), kind: g.pending.kind, card: g.pending.card || null } : null,
      result: g.phase === 'result' ? resultView() : null,
      test: g.phase === 'test' ? testView(false) : g.phase === 'testResult' ? testView(true) : null,
      law: g.phase === 'reveal' ? { text: g.law.text, diff: g.law.diff, old: g.oldLaw ? g.oldLaw.text : null } : null,
      roundRows: g.phase === 'reveal' ? g.roundRows : null,
      out: g.out ? ctx.who(g.out) : null, solver: g.solver ? ctx.who(g.solver) : null,
      votes: g.phase === 'vote' ? Object.fromEntries(['easy', 'medium', 'hard', 'escalate'].map(k => [k, [...g.votes.values()].filter(v => v === k).length])) : null,
      scoreboard: ['reveal', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
    });
    return {
      start: () => ctx.phase(g, 'intro', S.intro, startVote),
      hostView: () => common(),
      playerView(pid) {
        return { ...common(), myTurn: g.cur === pid && g.phase === 'turn', isProphet: g.prophet === pid,
          hand: g.hands.get(pid) || [], myVote: g.votes.get(pid) || null,
          myTest: g.phase === 'test' && g.test.pid === pid, canBeProphet: g.phase === 'result' && g.result.offer && g.result.pid === pid,
          mustJudge: g.phase === 'judge' && g.prophet === pid,
          // the Prophet gets to see the hand of someone who says "no play"
          judgeHand: g.phase === 'judge' && g.prophet === pid && g.pending.kind === 'noplay' ? g.pending.hand : null,
          score: g.scores.get(pid), rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (type === 'vote') {
          if (g.phase !== 'vote') return { error: 'Voting is over' };
          if (!['easy', 'medium', 'hard', 'escalate'].includes(data.choice)) return { error: 'Pick a difficulty' };
          g.votes.set(pid, data.choice);
          if (ctx.pids.every(p => g.votes.has(p))) decideDifficulty(); else ctx.broadcast();
          return;
        }
        if (type === 'play' || type === 'noplay' || type === 'test') {
          if (g.phase !== 'turn' || g.cur !== pid) return { error: 'Not your turn' };
          if (type === 'play') {
            const card = g.hands.get(pid).find(c => c.id === String(data.id));
            if (!card) return { error: 'That card isn\'t in your hand' };
            play(pid, card);
          } else if (type === 'noplay') noPlay(pid);
          else {
            if (g.line.length < S.minLineForTest) return { error: `Wait until the line has ${S.minLineForTest} cards` };
            startTest(pid);
          }
          return;
        }
        if (type === 'answer') {
          if (g.phase !== 'test' || g.test.pid !== pid) return { error: 'No test right now' };
          answer(Array.isArray(data.marks) ? data.marks.map(Boolean) : []);
          return;
        }
        if (type === 'judge') {
          if (g.phase !== 'judge' || g.prophet !== pid) return { error: 'Only the Prophet judges' };
          resolve(!!data.ok);
          return;
        }
        if (type === 'prophet') {
          if (g.phase !== 'result' || !g.result || g.result.pid !== pid || !g.result.offer) return { error: 'Too late' };
          if (!canProphet(pid)) return { error: 'You can\'t be the Prophet now' };
          g.prophet = pid; g.wasProphet.add(pid); g.result.offer = false; g.result.newProphet = true;
          ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
