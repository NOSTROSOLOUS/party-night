// Bull Spit: a lying card game with Russian roulette (the classic "liar's deck" bar-game rules).
// Deck: 6 Kings, 6 Queens, 6 Aces and 2 Jokers (wild). Every round everyone is dealt 5 cards and a random
// TABLE CARD is picked (Kings, Queens or Aces). On your turn, play 1-3 cards face down and claim they are all
// the table card. You can lie. The NEXT player either plays on, or calls LIAR on your play:
//   - any card that isn't the table card or a Joker = it was a lie, and the liar pulls the trigger;
//   - all good = the caller was wrong and the caller pulls the trigger.
// Calling is a real risk: being wrong costs you a pull, exactly like lying does. After every call the cards
// are reshuffled and re-dealt with a new table card. Players with no cards left are skipped; if nobody else
// has cards, the next player is FORCED to call. Each player has their own revolver: 6 chambers, 1 bullet,
// and every pull you survive makes the next one more likely to fire. Last one alive wins.
// Alone (test mode) you play against a robot.
const { shuffle, taunter } = require('./util');

const TABLE = ['K', 'Q', 'A'];
const NAMES = { K: 'Kings', Q: 'Queens', A: 'Aces' };
const SUITS = ['🍑', '🍆', '🌮', '💩'];
const TAUNTS = ['Trust me 😇', 'I would NEVER lie', 'Call it. I dare you.', 'Sweating? 💦', 'Read \'em and weep',
  'Your face says it all', 'Liar liar 🔥👖', 'Poker face 😐', 'Spin that cylinder 🔫', '🤫'];
const CPU = { name: 'Dealer Dan 🤖', color: '#9a9a9a', avatar: { emoji: '🤖' } };

module.exports = {
  id: 'bullspit', name: 'Bull Spit', emoji: '🃏',
  tagline: 'Lie about your cards. Get caught, or call a liar wrong, and you play Russian roulette',
  minPlayers: 2, maxPlayers: 4,
  TABLE,
  create(ctx) {
    const solo = ctx.pids.length === 1;
    const seats = solo ? [ctx.pids[0], 'cpu'] : [...ctx.pids];
    const who = s => (s === 'cpu' ? CPU : ctx.who(s));
    const S = { intro: 15, hand: 5, turn: 30, reveal: 5, pull: 10, shot: 4.5, deal: 4, maxPlay: 3, over: 30, chambers: 6, cpuDelay: 1.6 };
    const g = { order: shuffle([...seats]), t: 0, table: 'K', round: 0, hands: new Map(), last: null, verdict: null, plays: 0,
      lies: new Map(seats.map(p => [p, 0])), caught: new Map(seats.map(p => [p, 0])), badCalls: new Map(seats.map(p => [p, 0])),
      goodCalls: new Map(seats.map(p => [p, 0])),
      // every revolver has one bullet in a random chamber; each survived pull moves the cylinder on
      // (Evil: TWO bullets in every revolver)
      bullet: new Map(seats.map(p => [p, shuffle([0, 1, 2, 3, 4, 5]).slice(0, ctx.evil ? 2 : 1)])), shots: new Map(seats.map(p => [p, 0])),
      dead: [], gun: null, winner: null, cpuTimer: null };
    // chance (%) that the next pull fires
    const oddsOf = p => { const left = S.chambers - g.shots.get(p); return Math.round(100 * g.bullet.get(p).filter(b => b >= g.shots.get(p)).length / left); };
    const isDead = p => g.dead.includes(p);
    const alive = () => g.order.filter(p => !isDead(p));
    const cur = () => g.order[g.t];
    const cards = p => (g.hands.get(p) || []).length;
    const tt = taunter(ctx, TAUNTS);
    const ORDER = ['K', 'Q', 'A', 'JOKER'];
    const sortHand = h => h.sort((a, b) => ORDER.indexOf(a.r) - ORDER.indexOf(b.r) || a.id.localeCompare(b.id));
    const good = c => c.r === g.table || c.r === 'JOKER';

    // ---- rounds ----
    function deal(starter) {
      g.round++;
      g.table = TABLE[Math.floor(Math.random() * TABLE.length)];
      const deck = shuffle([
        ...TABLE.flatMap(r => Array.from({ length: 6 }, (_, i) => ({ id: `${g.round}-${r}${i}`, r, s: SUITS[i % 4] }))),
        { id: `${g.round}-J0`, r: 'JOKER', s: '🃏' }, { id: `${g.round}-J1`, r: 'JOKER', s: '🃏' },
      ]);
      g.hands = new Map();
      alive().forEach((p, i) => g.hands.set(p, sortHand(deck.slice(i * S.hand, (i + 1) * S.hand))));
      g.last = null; g.verdict = null; g.gun = null;
      g.t = g.order.indexOf(starter);
      ctx.phase(g, 'deal', S.deal, startTurn);
    }
    // only players who still hold cards get a turn; if nobody else does, the next player must call
    const mustCall = p => !!g.last && g.last.pid !== p && alive().every(q => q === p || !cards(q));
    function startTurn() {
      ctx.cancel(g.cpuTimer);
      ctx.phase(g, 'turn', S.turn, autoMove);
      if (cur() === 'cpu') g.cpuTimer = ctx.after(S.cpuDelay, () => { if (g.phase === 'turn' && cur() === 'cpu') cpuMove(); });
    }
    function advance() {
      const a = alive();
      let i = a.indexOf(cur());
      for (let k = 0; k < a.length; k++) {
        i = (i + 1) % a.length;
        if (cards(a[i]) || mustCall(a[i])) { g.t = g.order.indexOf(a[i]); return startTurn(); }
      }
      // nobody holds cards at all: the player after the last play has to call it
      g.t = g.order.indexOf(a[(a.indexOf(g.last.pid) + 1) % a.length]);
      startTurn();
    }
    // out of time: forced callers call, everyone else throws one random card down
    function autoMove() {
      const p = cur();
      if (mustCall(p) || !cards(p)) return call(p, true);
      const h = g.hands.get(p);
      play(p, [h[Math.floor(Math.random() * h.length)]], true);
    }
    function play(pid, list, auto = false) {
      ctx.cancel(g.cpuTimer);
      const ids = new Set(list.map(c => c.id));
      g.hands.set(pid, g.hands.get(pid).filter(c => !ids.has(c.id)));
      // the previous play stood (nobody called it): if it was a lie, it got away
      if (g.last && g.last.lie) g.lies.set(g.last.pid, g.lies.get(g.last.pid) + 1);
      g.last = { pid, cards: list, count: list.length, lie: list.some(c => !good(c)), auto };
      g.plays++;
      advance();
    }
    function call(pid, auto = false) {
      ctx.cancel(g.cpuTimer);
      const c = g.last;
      const loser = c.lie ? c.pid : pid;
      if (c.lie) { g.caught.set(c.pid, g.caught.get(c.pid) + 1); g.goodCalls.set(pid, g.goodCalls.get(pid) + 1); }
      else g.badCalls.set(pid, g.badCalls.get(pid) + 1);
      g.verdict = { caller: who(pid), claimant: who(c.pid), lie: c.lie, loser: who(loser), auto, count: c.count, table: NAMES[g.table],
        cards: c.cards.map(x => ({ r: x.r === 'JOKER' ? '🃏' : x.r, s: x.s, ok: good(x) })) };
      g.plays++;
      ctx.phase(g, 'reveal', S.reveal, () => roulette(loser));
    }
    function roulette(pid) {
      const left = S.chambers - g.shots.get(pid);
      g.gun = { pid, left, odds: oddsOf(pid) };
      ctx.phase(g, 'roulette', S.pull, () => pull(pid, true));
      if (pid === 'cpu') g.cpuTimer = ctx.after(S.cpuDelay, () => { if (g.phase === 'roulette' && g.gun.pid === 'cpu') pull('cpu'); });
    }
    function pull(pid, auto = false) {
      ctx.cancel(g.cpuTimer);
      const bang = g.bullet.get(pid).includes(g.shots.get(pid));
      if (bang) { g.dead.push(pid); g.hands.set(pid, []); } else g.shots.set(pid, g.shots.get(pid) + 1);
      g.gun = { ...g.gun, bang, auto };
      ctx.phase(g, 'shot', S.shot, () => {
        const a = alive();
        if (a.length <= 1) { g.winner = a[0] || null; return ctx.gameOver(g, S.over); }
        // whoever pulled starts the next round (or the next living player, if they died)
        let s = pid;
        if (bang) { const i = g.order.indexOf(pid); for (let k = 1; k <= g.order.length; k++) { s = g.order[(i + k) % g.order.length]; if (!isDead(s)) break; } }
        deal(s);
      });
    }

    // ---- the robot (test mode) ----
    function cpuMove() {
      const h = g.hands.get('cpu') || [];
      if (mustCall('cpu') || !h.length) return call('cpu');
      if (g.last) {
        // 8 good cards exist (6 + 2 Jokers); the robot counts the ones in its own hand
        const mine = h.filter(good).length;
        const risk = g.last.count > 8 - mine ? 1 : 0.12 + 0.13 * g.last.count + (mine >= 3 ? 0.2 : 0);
        if (Math.random() < risk) return call('cpu');
      }
      const goods = h.filter(good);
      play('cpu', goods.length ? goods.slice(0, 1 + Math.floor(Math.random() * Math.min(2, goods.length))) : [h[Math.floor(Math.random() * h.length)]]);
    }

    // winner, then the living, then the dead (the last to die ranks highest)
    const scoreboard = () => {
      const key = p => (p === g.winner ? -1 : isDead(p) ? 100 - g.dead.indexOf(p) : 0);
      return [...seats].sort((a, b) => key(a) - key(b)).map(p => ({ ...who(p), score: g.shots.get(p), dead: isDead(p) }));
    };
    const awards = () => {
      const top = (m, label) => { const [p, v] = [...m.entries()].sort((a, b) => b[1] - a[1])[0] || []; return p && v ? { ...who(p), label, v } : null; };
      return [top(g.lies, '🤥 Got away with the most lies'), top(g.goodCalls, '🕵️ Caught the most liars'), top(g.caught, '🚨 Caught red-handed most'),
        top(g.badCalls, '🤡 Worst false alarms'), top(g.shots, '🔫 Survived the most trigger pulls')].filter(Boolean);
    };
    const common = () => ({
      phase: g.phase, deadline: g.deadline, total: g.total, round: g.round, plays: g.plays,
      table: g.table, tableName: NAMES[g.table],
      turn: g.phase === 'turn' && cur() ? who(cur()) : null, forced: g.phase === 'turn' && mustCall(cur()),
      last: g.last && g.phase === 'turn' ? { ...who(g.last.pid), count: g.last.count, auto: g.last.auto } : null,
      verdict: g.phase === 'reveal' ? g.verdict : null,
      seats: g.order.map(p => ({ ...who(p), cards: cards(p), turn: g.phase === 'turn' && p === cur(), dead: isDead(p), pulls: g.shots.get(p),
        odds: isDead(p) ? 0 : oddsOf(p) })),
      gun: g.gun && ['roulette', 'shot'].includes(g.phase) ? { ...who(g.gun.pid), left: g.gun.left, odds: g.gun.odds, bang: g.phase === 'shot' ? g.gun.bang : null, auto: !!g.gun.auto } : null,
      chambers: S.chambers, taunts: TAUNTS,
      scoreboard: g.phase === 'over' ? scoreboard() : [],
      winner: g.winner ? who(g.winner) : null,
      awards: g.phase === 'over' ? awards() : [],
    });
    return {
      start: () => ctx.phase(g, 'intro', S.intro, () => deal(g.order[0])),
      hostView: () => common(),
      playerView(pid) {
        const sb = scoreboard(), myTurn = g.phase === 'turn' && cur() === pid;
        return { ...common(), hand: (g.hands.get(pid) || []).map(c => ({ id: c.id, r: c.r === 'JOKER' ? '🃏' : c.r, s: c.s, joker: c.r === 'JOKER' })),
          myTurn, canCall: myTurn && !!g.last && g.last.pid !== pid, mustCall: myTurn && mustCall(pid), canPlay: myTurn && !mustCall(pid) && cards(pid) > 0,
          dead: isDead(pid), myGun: g.phase === 'roulette' && !!g.gun && g.gun.pid === pid, maxPlay: S.maxPlay,
          myOdds: isDead(pid) ? 0 : oddsOf(pid),
          score: g.shots.get(pid), rank: sb.findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (type === 'taunt') return tt.send(pid, data.i);
        if (type === 'play') {
          if (g.phase !== 'turn' || cur() !== pid) return { error: 'Not your turn' };
          if (mustCall(pid)) return { error: 'Nobody else has cards: you have to call LIAR' };
          const ids = Array.isArray(data.ids) ? [...new Set(data.ids.map(String))] : [];
          const hand = g.hands.get(pid) || [], list = ids.map(id => hand.find(c => c.id === id));
          if (!ids.length || list.some(c => !c)) return { error: `Pick 1 to ${S.maxPlay} of your cards` };
          if (list.length > S.maxPlay) return { error: `${S.maxPlay} cards max` };
          play(pid, list);
          return;
        }
        if (type === 'call') {
          if (g.phase !== 'turn' || cur() !== pid) return { error: 'Only the next player can call LIAR' };
          if (!g.last || g.last.pid === pid) return { error: 'Nothing to call yet' };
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
