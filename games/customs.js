// Nothing to Declare: a bluffing border-crossing game. Every round one player is the Customs Officer; everyone
// else is a smuggler. Smugglers secretly pack 1–5 cards from their hand into a bag and declare ONE kind of legal
// good ("3 cheese, officer"). The number has to be true, the kind doesn't. Then the haggling starts: smugglers
// can offer the officer a bribe from their phone (and beg, threaten, flatter out loud), and the officer either
// waves each bag through (pocketing the bribe) or opens it:
//   - honest bag: the officer pays the smuggler a fine for every card (wasted their time)
//   - lying bag: every card that isn't what was declared is confiscated, and the smuggler pays its fine
// Bags that get waved through stay secret, so contraband slips into your stall unseen. Everyone is the officer
// once (twice with 3 or fewer players). At the end: coins + the value of your stall + bonuses for having the
// most / second most of each legal good. With a single player (test mode) a robot officer takes over.
const { shuffle, timing, ranked } = require('./util');

const GOODS = {
  apple: { name: 'Apples', emoji: '🍎', value: 2, fine: 2, legal: true, king: 20, queen: 10, weight: 14 },
  cheese: { name: 'Cheese', emoji: '🧀', value: 3, fine: 2, legal: true, king: 15, queen: 10, weight: 12 },
  bread: { name: 'Bread', emoji: '🍞', value: 3, fine: 2, legal: true, king: 15, queen: 10, weight: 12 },
  chicken: { name: 'Chickens', emoji: '🐔', value: 4, fine: 2, legal: true, king: 10, queen: 5, weight: 10 },
  moonshine: { name: 'Moonshine', emoji: '🍾', value: 6, fine: 4, weight: 6 },
  fireworks: { name: 'Fireworks', emoji: '🎆', value: 7, fine: 4, weight: 5 },
  croc: { name: 'Baby crocodile', emoji: '🐊', value: 8, fine: 5, weight: 4 },
  watch: { name: 'Knockoff watches', emoji: '⌚', value: 9, fine: 5, weight: 3 },
};
const LEGAL = Object.keys(GOODS).filter(k => GOODS[k].legal);
const BAG = Object.keys(GOODS).flatMap(k => Array(GOODS[k].weight).fill(k));
const ROBOT = { name: 'Officer Bot 🤖', color: '#9a9a9a', avatar: { emoji: '👮' } };
const WAVE = ['Have a nice day 🫡', 'Move along, move along', 'Nothing to see here', 'Welcome to the country!', 'Enjoy your stay 😇'];

module.exports = {
  id: 'customs', name: 'Nothing to Declare', emoji: '🛃',
  tagline: 'Smuggle contraband past the customs officer. Lie, bribe, beg',
  minPlayers: 3, maxPlayers: 10,
  GOODS,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 18, market: 50, inspect: 70, reveal: 12, hand: 6, maxBag: 5, coins: 50, robotThink: 4 };
    const robot = n === 1; // test mode: nobody else to be the officer
    const order = shuffle([...ctx.pids]);
    const rounds = robot ? 3 : n <= 3 ? n * 2 : n;
    let cardNo = 0;
    const draw = () => ({ id: 'c' + ++cardNo, t: BAG[Math.floor(Math.random() * BAG.length)] });
    const g = {
      round: 0, officer: null, hands: new Map(), stalls: new Map(ctx.pids.map(p => [p, []])), coins: new Map(ctx.pids.map(p => [p, S.coins])),
      bags: new Map(), swapped: new Set(), results: [], scores: ctx.carried(), final: null, robotTimer: null,
      stats: new Map(ctx.pids.map(p => [p, { caught: 0, smuggled: 0, bribesPaid: 0, bribesTaken: 0, opened: 0 }])),
    };
    for (const p of ctx.pids) g.hands.set(p, Array.from({ length: S.hand }, draw));
    const smugglers = () => (robot ? ctx.pids : ctx.pids.filter(p => p !== g.officer));
    const officerWho = () => (robot ? ROBOT : ctx.who(g.officer));
    const pay = (from, to, amount) => {
      const a = Math.min(amount, from ? g.coins.get(from) : amount);
      if (from) g.coins.set(from, g.coins.get(from) - a);
      if (to) g.coins.set(to, g.coins.get(to) + a);
      return a;
    };

    function startRound() {
      g.round++;
      g.officer = robot ? null : order[(g.round - 1) % n];
      g.bags = new Map(); g.swapped = new Set(); g.results = [];
      for (const p of ctx.pids) { const h = g.hands.get(p); while (h.length < S.hand) h.push(draw()); }
      ctx.phase(g, 'market', S.market, startInspect, 1);
    }
    // nothing packed in time: one random card, declared honestly if legal (otherwise as apples)
    function autoBag(pid) {
      const h = g.hands.get(pid);
      const c = h[Math.floor(Math.random() * h.length)];
      seal(pid, [c.id], GOODS[c.t].legal ? c.t : 'apple', true);
    }
    function seal(pid, ids, declared, auto) {
      const h = g.hands.get(pid);
      const cards = ids.map(id => h.find(c => c.id === id));
      g.hands.set(pid, h.filter(c => !ids.includes(c.id)));
      g.bags.set(pid, { cards, declared, bribe: 0, decision: null, auto: !!auto });
    }
    function startInspect() {
      smugglers().forEach(p => { if (!g.bags.has(p)) autoBag(p); });
      ctx.phase(g, 'inspect', S.inspect, () => { smugglers().forEach(p => { if (!g.bags.get(p).decision) decide(p, 'pass', true); }); resolve(); });
      if (robot) g.robotTimer = ctx.after(S.robotThink, robotDecides);
    }
    function robotDecides() {
      if (g.phase !== 'inspect') return;
      for (const p of smugglers()) {
        const b = g.bags.get(p);
        if (b.decision) continue;
        const suspicion = 0.25 + b.cards.length * 0.1 - b.bribe * 0.04;
        decide(p, Math.random() < suspicion ? 'open' : 'pass');
      }
      if (g.phase === 'inspect') resolve();
    }
    function decide(pid, how, silent) {
      const b = g.bags.get(pid);
      b.decision = how;
      if (!silent && smugglers().every(p => g.bags.get(p).decision)) resolve();
      else if (!silent) ctx.broadcast();
    }
    function resolve() {
      if (g.robotTimer) { ctx.cancel(g.robotTimer); g.robotTimer = null; }
      g.results = smugglers().map(p => {
        const b = g.bags.get(p), st = g.stats.get(p), stall = g.stalls.get(p);
        const r = { pid: p, declared: b.declared, count: b.cards.length, decision: b.decision, bribe: 0, cards: null, fine: 0, kept: 0, lost: 0 };
        if (b.decision === 'pass') {
          r.bribe = pay(p, g.officer, b.bribe);
          st.bribesPaid += r.bribe;
          if (g.officer) g.stats.get(g.officer).bribesTaken += r.bribe;
          stall.push(...b.cards);
          st.smuggled += b.cards.filter(c => !GOODS[c.t].legal).length;
          r.kept = b.cards.length;
          r.line = WAVE[Math.floor(Math.random() * WAVE.length)];
          return r;
        }
        // opened
        if (g.officer) g.stats.get(g.officer).opened++;
        // Evil: a corrupt officer keeps your bribe even when they open the bag, and lying fines are tripled
        if (ctx.evil && b.bribe) { r.bribe = pay(p, g.officer, b.bribe); r.kept_bribe = true; }
        r.cards = b.cards.map(c => ({ t: c.t, ok: c.t === b.declared }));
        const liars = b.cards.filter(c => c.t !== b.declared);
        if (!liars.length) {
          r.honest = true;
          r.fine = -pay(g.officer, p, b.cards.reduce((s, c) => s + GOODS[c.t].fine, 0)); // officer pays the smuggler
          stall.push(...b.cards);
          r.kept = b.cards.length;
        } else {
          r.honest = false;
          st.caught++;
          r.fine = pay(p, g.officer, liars.reduce((s, c) => s + GOODS[c.t].fine, 0) * (ctx.evil ? 3 : 1));
          const good = b.cards.filter(c => c.t === b.declared);
          stall.push(...good);
          r.kept = good.length; r.lost = liars.length;
        }
        return r;
      });
      ctx.phase(g, 'reveal', S.reveal + Math.min(10, g.results.length), () => (g.round >= rounds ? finish() : startRound()));
    }

    // ---- final scoring ----
    function finish() {
      const rows = ctx.pids.map(p => {
        const stall = g.stalls.get(p);
        const count = t => stall.filter(c => c.t === t).length;
        return { pid: p, coins: g.coins.get(p), goods: stall.reduce((s, c) => s + GOODS[c.t].value, 0), bonus: 0, awards: [],
          counts: Object.fromEntries(Object.keys(GOODS).map(t => [t, count(t)])) };
      });
      // most of a legal good = king bonus, second most = queen bonus (ties share)
      for (const t of LEGAL) {
        const have = rows.filter(r => r.counts[t] > 0).sort((a, b) => b.counts[t] - a.counts[t]);
        if (!have.length) continue;
        const top = have.filter(r => r.counts[t] === have[0].counts[t]);
        if (top.length > 1) {
          const each = Math.floor((GOODS[t].king + GOODS[t].queen) / top.length);
          top.forEach(r => { r.bonus += each; r.awards.push(`👑 ${GOODS[t].emoji} (shared)`); });
          continue;
        }
        top[0].bonus += GOODS[t].king; top[0].awards.push(`👑 ${GOODS[t].emoji}`);
        const rest = have.filter(r => r !== top[0]);
        if (!rest.length) continue;
        const second = rest.filter(r => r.counts[t] === rest[0].counts[t]);
        second.forEach(r => { r.bonus += Math.floor(GOODS[t].queen / second.length); r.awards.push(`🥈 ${GOODS[t].emoji}`); });
      }
      rows.forEach(r => { r.total = r.coins + r.goods + r.bonus; g.scores.set(r.pid, g.scores.get(r.pid) + r.total); });
      g.final = rows.sort((a, b) => b.total - a.total).map(({ pid, ...r }) => ({ ...ctx.who(pid), ...r, ...g.stats.get(pid) }));
      ctx.gameOver(g, 45);
    }

    // public stall: legal goods are on display, contraband is hidden under a tarp
    const stallView = p => {
      const stall = g.stalls.get(p);
      return { legal: Object.fromEntries(LEGAL.map(t => [t, stall.filter(c => c.t === t).length])), hidden: stall.filter(c => !GOODS[c.t].legal).length };
    };
    const resultsView = () => g.results.map(({ pid, ...r }) => ({ ...ctx.who(pid), ...r }));
    const common = () => ({
      ...timing(g), round: g.round, rounds, officer: g.officer || robot ? officerWho() : null, robot,
      smugglers: smugglers().map(p => {
        const b = g.bags.get(p);
        return { ...ctx.who(p), sealed: !!b, count: b ? b.cards.length : 0, declared: b ? b.declared : null,
          bribe: b ? b.bribe : 0, decision: b ? b.decision : null };
      }),
      results: g.phase === 'reveal' ? resultsView() : [],
      table: ctx.pids.map(p => ({ ...ctx.who(p), coins: g.coins.get(p), ...stallView(p) })),
      final: g.phase === 'over' ? g.final : null,
      scoreboard: g.phase === 'over' ? ranked(ctx, g.scores) : [],
    });
    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => common(),
      playerView(pid) {
        const b = g.bags.get(pid);
        const officer = pid === g.officer;
        return { ...common(), isOfficer: officer,
          hand: g.hands.get(pid), canSwap: !g.swapped.has(pid) && g.phase === 'market' && !officer && !b,
          myBag: b ? { cards: b.cards, declared: b.declared, bribe: b.bribe, decision: b.decision } : null,
          myCoins: g.coins.get(pid), myStall: g.stalls.get(pid).map(c => c.t),
          score: g.scores.get(pid), rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        const isSmuggler = smugglers().includes(pid);
        if (type === 'swap') {
          if (g.phase !== 'market' || !isSmuggler || g.bags.has(pid)) return { error: 'Not now' };
          if (g.swapped.has(pid)) return { error: 'One swap per round' };
          const ids = Array.isArray(data.ids) ? data.ids.map(String) : [];
          const h = g.hands.get(pid);
          if (!ids.length || ids.some(id => !h.some(c => c.id === id))) return { error: 'Pick cards to swap' };
          g.hands.set(pid, [...h.filter(c => !ids.includes(c.id)), ...ids.map(draw)]);
          g.swapped.add(pid);
          ctx.broadcast();
          return;
        }
        if (type === 'pack') {
          if (g.phase !== 'market' || !isSmuggler) return { error: 'Not now' };
          if (g.bags.has(pid)) return { error: 'Your bag is already sealed' };
          const ids = [...new Set(Array.isArray(data.ids) ? data.ids.map(String) : [])];
          const h = g.hands.get(pid);
          if (ids.length < 1 || ids.length > S.maxBag) return { error: `Put 1 to ${S.maxBag} cards in your bag` };
          if (ids.some(id => !h.some(c => c.id === id))) return { error: 'That card isn\'t in your hand' };
          if (!LEGAL.includes(data.declared)) return { error: 'Declare a legal good' };
          seal(pid, ids, data.declared);
          if (smugglers().every(p => g.bags.has(p))) startInspect(); else ctx.broadcast();
          return;
        }
        if (type === 'bribe') {
          if (g.phase !== 'inspect' || !isSmuggler) return { error: 'Not now' };
          const b = g.bags.get(pid);
          if (b.decision) return { error: 'Too late, the officer already decided' };
          const amount = Number(data.amount);
          if (!Number.isInteger(amount) || amount < 0) return { error: 'Whole coins only' };
          if (amount > g.coins.get(pid)) return { error: 'You don\'t have that much' };
          b.bribe = amount;
          ctx.broadcast();
          return;
        }
        if (type === 'decide') {
          if (g.phase !== 'inspect' || pid !== g.officer) return { error: 'Only the officer decides' };
          const target = smugglers().find(p => p === data.pid || ctx.name(p) === data.name);
          if (!target) return { error: 'Unknown smuggler' };
          if (g.bags.get(target).decision) return { error: 'Already decided' };
          if (!['pass', 'open'].includes(data.how)) return { error: 'Pass or open?' };
          decide(target, data.how);
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
