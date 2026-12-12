// Bull Spit: the lying card game. Everyone has a hand on their phone. On your turn you must play the next rank
// (Aces, then 2s, 3s… Kings, then Aces again) face down, 1-4 cards, and SAY how many. You can lie.
// Anyone can shout BULL SPIT! If you lied, you eat the whole pile. If you told the truth, the caller eats it.
// First to empty their hand (and survive the call) wins.
// Caught lying? You also play Russian roulette: one bullet, six chambers, and the odds get worse every time.
// Get shot and you're out (your cards go with you). Last player alive also wins.
const { shuffle, taunter } = require('./util');

const SUITS = ['🍑', '🍆', '🌮', '💩'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const PLURAL = ['Aces', '2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s', '10s', 'Jacks', 'Queens', 'Kings'];
const TAUNTS = ['Trust me 😇', 'I would NEVER lie', 'Call it. I dare you.', 'Sweating? 💦', 'Read \'em and weep',
  'Your face says it all', 'Liar liar 🔥👖', 'Poker face 😐', 'That pile is coming for you', '🤫'];

module.exports = {
  id: 'bullspit', name: 'Bull Spit', emoji: '🃏',
  tagline: 'Lie about your cards. Get caught, eat the pile, and play Russian roulette',
  minPlayers: 2, maxPlayers: 4,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 15, hand: 13, turn: 30, call: n === 1 ? 1.5 : 7, reveal: 5, pull: 10, shot: 4.5, maxPlay: 4, over: 30, chambers: 6 };
    const g = { order: shuffle([...ctx.pids]), t: 0, rank: 0, pile: [], hands: new Map(), claim: null, verdict: null,
      lies: new Map(ctx.pids.map(p => [p, 0])), caught: new Map(ctx.pids.map(p => [p, 0])), badCalls: new Map(ctx.pids.map(p => [p, 0])),
      winner: null, plays: 0,
      // Russian roulette: everyone has their own revolver with one bullet in a random chamber.
      // Each time you're caught lying you pull the trigger; survive and the cylinder moves on (worse odds next time).
      bullet: new Map(ctx.pids.map(p => [p, Math.floor(Math.random() * 6)])), shots: new Map(ctx.pids.map(p => [p, 0])),
      dead: new Set(), gun: null };
    const alive = () => g.order.filter(p => !g.dead.has(p));
    const tt = taunter(ctx, TAUNTS);
    const cur = () => g.order[g.t];
    const sortHand = h => h.sort((a, b) => a.r - b.r || a.s - b.s);

    function deal() {
      const deck = shuffle(RANKS.flatMap((_, r) => SUITS.map((__, s) => ({ id: `${r}-${s}`, r, s }))));
      ctx.pids.forEach((p, i) => g.hands.set(p, sortHand(deck.slice(i * S.hand, (i + 1) * S.hand))));
      startTurn();
    }
    function startTurn() {
      g.claim = null; g.verdict = null;
      ctx.phase(g, 'turn', S.turn, autoPlay);
    }
    // ran out of time: play the right cards if you have them, otherwise one random card (and pray)
    function autoPlay() {
      const h = g.hands.get(cur());
      const right = h.filter(c => c.r === g.rank);
      play(cur(), (right.length ? right : [h[Math.floor(Math.random() * h.length)]]).slice(0, S.maxPlay), true);
    }
    function play(pid, cards, auto = false) {
      const ids = new Set(cards.map(c => c.id));
      g.hands.set(pid, g.hands.get(pid).filter(c => !ids.has(c.id)));
      g.pile.push(...cards);
      g.plays++;
      g.claim = { pid, count: cards.length, rank: g.rank, cards, auto, lie: cards.some(c => c.r !== g.rank) };
      ctx.phase(g, 'call', S.call, () => next(false));
    }
    function call(pid) {
      const c = g.claim;
      const loser = c.lie ? c.pid : pid;
      if (c.lie) g.caught.set(c.pid, g.caught.get(c.pid) + 1); else g.badCalls.set(pid, g.badCalls.get(pid) + 1);
      g.verdict = { caller: ctx.who(pid), claimant: ctx.who(c.pid), lie: c.lie, loser: ctx.who(loser), eaten: g.pile.length, cards: c.cards, rank: c.rank, count: c.count };
      g.hands.set(loser, sortHand([...g.hands.get(loser), ...g.pile]));
      g.pile = [];
      ctx.phase(g, 'reveal', S.reveal, () => (c.lie ? roulette(c.pid) : next(true)));
    }
    // caught lying: spin the cylinder and pull the trigger to stay in the game
    function roulette(pid) {
      const left = S.chambers - g.shots.get(pid);
      g.gun = { pid, left, odds: Math.round(100 / left) };
      ctx.phase(g, 'roulette', S.pull, () => pull(pid, true));
    }
    function pull(pid, auto = false) {
      const bang = g.shots.get(pid) === g.bullet.get(pid);
      if (bang) { g.dead.add(pid); g.hands.set(pid, []); } else g.shots.set(pid, g.shots.get(pid) + 1);
      g.gun = { ...g.gun, bang, auto, pulled: true };
      ctx.phase(g, 'shot', S.shot, () => {
        const a = alive();
        if (bang && a.length <= 1 && n > 1) { g.winner = a[0] || null; return ctx.gameOver(g, S.over); }
        next(true);
      });
    }
    function next(called) {
      const c = g.claim;
      if (!called && c.lie) g.lies.set(c.pid, g.lies.get(c.pid) + 1);
      if (!g.dead.has(c.pid) && !g.hands.get(c.pid).length) { g.winner = c.pid; return ctx.gameOver(g, S.over); }
      g.rank = (g.rank + 1) % RANKS.length;
      do g.t = (g.t + 1) % n; while (g.dead.has(cur()));
      g.gun = null;
      startTurn();
    }

    // winner first, then the living by fewest cards, then the dead
    const scoreboard = () => {
      const key = p => (p === g.winner ? -1 : g.dead.has(p) ? 1000 : (g.hands.get(p) || []).length);
      return [...ctx.pids].sort((a, b) => key(a) - key(b))
        .map(p => ({ ...ctx.who(p), score: (g.hands.get(p) || []).length, dead: g.dead.has(p) }));
    };
    const awards = () => {
      const top = (m, label) => { const [p, v] = [...m.entries()].sort((a, b) => b[1] - a[1])[0] || []; return p && v ? { ...ctx.who(p), label, v } : null; };
      return [top(g.lies, '🤥 Got away with the most lies'), top(g.caught, '🚨 Caught red-handed most'), top(g.badCalls, '🤡 Worst false alarms'),
        top(g.shots, '🔫 Survived the most trigger pulls')].filter(Boolean);
    };
    const common = () => ({
      phase: g.phase, deadline: g.deadline, total: g.total,
      rank: RANKS[g.rank], rankName: PLURAL[g.rank], pile: g.pile.length, plays: g.plays,
      turn: cur() ? ctx.who(cur()) : null,
      claim: g.claim ? { ...ctx.who(g.claim.pid), count: g.claim.count, rankName: PLURAL[g.claim.rank], auto: g.claim.auto } : null,
      verdict: g.phase === 'reveal' ? { ...g.verdict, cards: g.verdict.cards.map(c => ({ r: RANKS[c.r], s: SUITS[c.s], ok: c.r === g.verdict.rank })), rankName: PLURAL[g.verdict.rank] } : null,
      seats: g.order.map(p => ({ ...ctx.who(p), cards: g.hands.get(p) ? g.hands.get(p).length : 0, turn: g.phase === 'turn' && p === cur(),
        dead: g.dead.has(p), pulls: g.shots.get(p) })),
      gun: g.gun && ['roulette', 'shot'].includes(g.phase) ? { ...ctx.who(g.gun.pid), left: g.gun.left, odds: g.gun.odds, bang: g.phase === 'shot' ? g.gun.bang : null, auto: !!g.gun.auto } : null,
      chambers: S.chambers,
      taunts: TAUNTS,
      scoreboard: g.phase === 'over' ? scoreboard() : [],
      winner: g.winner ? ctx.who(g.winner) : null,
      awards: g.phase === 'over' ? awards() : [],
    });
    return {
      start: () => ctx.phase(g, 'intro', S.intro, deal),
      hostView: () => common(),
      playerView(pid) {
        const sb = scoreboard();
        return { ...common(), hand: (g.hands.get(pid) || []).map(c => ({ id: c.id, r: RANKS[c.r], s: SUITS[c.s] })),
          myTurn: g.phase === 'turn' && cur() === pid, canCall: g.phase === 'call' && g.claim.pid !== pid && !g.dead.has(pid),
          dead: g.dead.has(pid), myGun: g.phase === 'roulette' && g.gun && g.gun.pid === pid,
          mine: g.claim && g.claim.pid === pid, maxPlay: S.maxPlay,
          score: g.hands.has(pid) ? g.hands.get(pid).length : 0, rank: sb.findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (type === 'taunt') return tt.send(pid, data.i);
        if (type === 'play') {
          if (g.phase !== 'turn' || cur() !== pid) return { error: 'Not your turn' };
          const ids = Array.isArray(data.ids) ? [...new Set(data.ids.map(String))] : [];
          const hand = g.hands.get(pid), cards = ids.map(id => hand.find(c => c.id === id));
          if (!ids.length || cards.some(c => !c)) return { error: 'Pick 1 to 4 of your cards' };
          if (cards.length > S.maxPlay) return { error: `${S.maxPlay} cards max` };
          play(pid, cards);
          return;
        }
        if (type === 'call') {
          if (g.phase !== 'call') return { error: 'Too late!' };
          if (g.claim.pid === pid) return { error: "You can't call your own bluff" };
          if (g.dead.has(pid)) return { error: 'Dead players don\'t talk 💀' };
          call(pid);
          return;
        }
        if (type === 'pull') {
          if (g.phase !== 'roulette' || g.gun.pid !== pid) return { error: 'Not your revolver' };
          pull(pid);
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
