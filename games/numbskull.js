// Numbskull: everyone secretly picks a number. Each round has a different twisted rule for who wins,
// so you have to out-think everybody else's thinking. Mind games, but with math.
// 16 rules; a game uses 8 different ones, and the next game prefers rules you haven't seen yet.
const { timing, shuffle, ranked } = require('./util');

const avg = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const r1 = x => Math.round(x * 10) / 10;
// helpers for rules: who picked closest to / farthest from t
const closest = (P, t) => { const d = Math.min(...P.map(([, x]) => Math.abs(x - t))); return P.filter(([, x]) => Math.abs(x - t) === d).map(([p]) => p); };
const counts = P => { const m = new Map(); P.forEach(([, x]) => m.set(x, (m.get(x) || 0) + 1)); return m; };
const lonely = P => { const c = counts(P); return [...c.keys()].filter(x => c.get(x) === 1); };
const pay = (pids, pts) => new Map(pids.map(p => [p, pts]));
const who = (P, x) => P.filter(([, y]) => y === x).map(([p]) => p);

// Each rule: range, how it's explained, and score(picks) -> { pts: Map(pid -> points), target?, note }
const RULES = {
  twothirds: { title: '⅔ of the Average', min: 0, max: 100, simple: true, desc: 'Closest to <b>two-thirds of the average</b> of all picks wins 100.',
    score(P) { const a = avg(P.map(e => e[1])), t = r1(a * 2 / 3); return { pts: pay(closest(P, t), 100), target: t, note: `Average ${r1(a)} → ⅔ of it = ${t}` }; } },
  average: { title: 'Average Joe', min: 0, max: 100, simple: true, desc: 'Closest to the <b>average</b> of all picks wins 100.',
    score(P) { const t = r1(avg(P.map(e => e[1]))); return { pts: pay(closest(P, t), 100), target: t, note: `The average was ${t}` }; } },
  median: { title: 'Middle Child', min: 1, max: 50, desc: 'Closest to the <b>middle pick</b> (half the picks are above it, half below) wins 100.',
    score(P) { const s = P.map(e => e[1]).sort((a, b) => a - b), m = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
      return { pts: pay(closest(P, m), 100), target: m, note: `The middle pick was ${m}` }; } },
  farthest: { title: 'Black Sheep', min: 0, max: 100, desc: 'The pick <b>farthest from the average</b> wins 100. Be weird. But the right kind of weird.',
    score(P) { const t = r1(avg(P.map(e => e[1]))), d = Math.max(...P.map(([, x]) => Math.abs(x - t)));
      return { pts: pay(P.filter(([, x]) => Math.abs(x - t) === d).map(([p]) => p), 100), target: t, note: `Average ${t}: the farthest pick wins` }; } },
  lowest: { title: 'Lowest Lonely', min: 1, max: 20, simple: true, desc: 'The <b>lowest number nobody else picked</b> wins 100.',
    score(P) { const l = lonely(P); if (!l.length) return { pts: new Map(), note: 'Every number was taken twice. Nobody wins! 🤦' };
      const t = Math.min(...l); return { pts: pay(who(P, t), 100), target: t, note: `Lonely numbers: ${l.sort((a, b) => a - b).join(', ')}` }; } },
  highest: { title: 'Highest Lonely', min: 1, max: 20, desc: 'The <b>highest number nobody else picked</b> wins 100.',
    score(P) { const l = lonely(P); if (!l.length) return { pts: new Map(), note: 'Every number was taken twice. Nobody wins! 🤦' };
      const t = Math.max(...l); return { pts: pay(who(P, t), 100), target: t, note: `Lonely numbers: ${l.sort((a, b) => a - b).join(', ')}` }; } },
  silver: { title: 'Silver Medal', min: 1, max: 20, desc: 'The <b>second-highest number</b> picked wins 100 (everyone who picked it). The top number gets nothing.',
    score(P) { const d = [...new Set(P.map(e => e[1]))].sort((a, b) => b - a); if (d.length < 2) return { pts: new Map(), note: 'Everybody picked the same number. No silver today.' };
      return { pts: pay(who(P, d[1]), 100), target: d[1], note: `${d[0]} was too greedy; ${d[1]} takes silver 🥈` }; } },
  lonewolf: { title: 'Lone Wolf', min: 1, max: 5, simple: true, desc: 'Score <b>your number × 30</b>… unless someone else picked the same number. Then you both get 0.',
    score(P) { const c = counts(P); return { pts: new Map(P.filter(([, x]) => c.get(x) === 1).map(([p, x]) => [p, x * 30])), note: 'Lone wolves score their number × 30 🐺' }; } },
  pigpile: { title: 'Pig Pile', min: 1, max: 30, desc: 'Everyone scores <b>their number × 3</b>. But if the table total goes over the limit, the <b>biggest pig</b> (highest pick) gets nothing.',
    score(P, n) { const sum = P.reduce((a, [, x]) => a + x, 0), limit = pigLimit(n), top = Math.max(...P.map(e => e[1]));
      const over = sum > limit, pigs = over ? who(P, top) : [];
      return { pts: new Map(P.filter(([p]) => !pigs.includes(p)).map(([p, x]) => [p, x * 3])), target: limit,
        note: `Table total ${sum} / limit ${limit}: ${over ? `too greedy! The ${top}${pigs.length > 1 ? 's' : ''} get nothing 🐷` : 'everybody gets paid 💰'}` }; } },
  oddone: { title: 'Odd One Out', min: 1, max: 10, desc: 'The number <b>picked by the fewest people</b> wins 100 for each of them. Ties: the higher number wins.',
    score(P) { const c = counts(P), f = Math.min(...c.values()), t = Math.max(...[...c.keys()].filter(x => c.get(x) === f));
      return { pts: pay(who(P, t), 100), target: t, note: `${t} was picked the fewest times` }; } },
  undercut: { title: 'Undercut', min: 1, max: 10, desc: 'Score <b>your number × 15</b>… unless someone picked <b>exactly one less</b> than you. Then THEY steal your points.',
    score(P) { const pts = new Map(); const has = x => P.some(([, y]) => y === x);
      for (const [p, x] of P) {
        if (has(x - 1)) for (const q of who(P, x - 1)) pts.set(q, (pts.get(q) || 0) + x * 15);
        else pts.set(p, (pts.get(p) || 0) + x * 15);
      }
      return { pts, note: 'Picked one below someone? You stole their points 🔪' }; } },
  auction: { title: 'Blind Auction', min: 0, max: 100, desc: 'Bid for a <b>250-point</b> prize. Highest bid wins it… but <b>everyone pays their bid</b>, winners and losers.',
    score(P) { const top = Math.max(...P.map(e => e[1])), w = who(P, top), pts = new Map(P.map(([p, x]) => [p, -x]));
      if (top > 0) w.forEach(p => pts.set(p, pts.get(p) + Math.floor(250 / w.length)));
      return { pts, target: top, note: `Top bid ${top}${w.length > 1 ? ' (tied: prize split)' : ''}. Everyone paid up 💸` }; } },
  oddsevens: { title: 'Odds vs Evens', min: 1, max: 10, desc: 'Whichever side has <b>fewer people</b> (odd numbers or even numbers) wins: each of them scores <b>their number × 15</b>.',
    score(P) { const odd = P.filter(([, x]) => x % 2), even = P.filter(([, x]) => !(x % 2));
      if (odd.length === even.length || !odd.length || !even.length) return { pts: new Map(), note: odd.length === even.length ? 'Perfect tie. Nobody wins ⚖️' : 'Everyone picked the same side. Nobody wins 🐑' };
      const win = odd.length < even.length ? odd : even;
      return { pts: new Map(win.map(([p, x]) => [p, x * 15])), note: `${odd.length} odd vs ${even.length} even: the ${win === odd ? 'odds' : 'evens'} win` }; } },
  buddy: { title: 'Buddy System', min: 1, max: 10, desc: 'Score <b>+50 for every other person</b> who picked the same number as you. Great minds think alike.',
    score(P) { const c = counts(P); return { pts: new Map(P.filter(([, x]) => c.get(x) > 1).map(([p, x]) => [p, (c.get(x) - 1) * 50])), note: 'Matching numbers paid out 🤝' }; } },
  double: { title: 'Double Trouble', min: 1, max: 40, desc: 'Closest to <b>double the lowest pick</b> wins 100.',
    score(P) { const t = 2 * Math.min(...P.map(e => e[1])); return { pts: pay(closest(P, t), 100), target: t, note: `Lowest pick ×2 = ${t}` }; } },
  justabove: { title: 'Just Above Average', min: 1, max: 100, desc: 'The <b>lowest pick that is above the average</b> wins 100.',
    score(P) { const a = r1(avg(P.map(e => e[1]))), above = P.map(e => e[1]).filter(x => x > a);
      if (!above.length) return { pts: new Map(), target: a, note: `Average ${a}: nobody was above it` };
      const t = Math.min(...above); return { pts: pay(who(P, t), 100), target: a, note: `Average ${a}: ${t} was the lowest pick above it` }; } },
};
const pigLimit = n => Math.max(20, n * 12);
// across games: prefer rules not played yet
const seen = new Set();
function chooseRules(k) {
  let fresh = shuffle(Object.keys(RULES).filter(r => !seen.has(r)));
  if (fresh.length < k) { seen.clear(); fresh = [...fresh, ...shuffle(Object.keys(RULES).filter(r => !fresh.includes(r)))]; }
  // take a fair share of the easy rules (so the next game has some left too) and open with one of them
  const simple = fresh.filter(r => RULES[r].simple), hard = fresh.filter(r => !RULES[r].simple);
  const ns = Math.min(simple.length, Math.max(1, k - hard.length, Math.round((k * simple.length) / fresh.length)));
  let pick = [...simple.slice(0, ns), ...hard.slice(0, k - ns)];
  pick = ns ? [pick[0], ...shuffle(pick.slice(1))] : shuffle(pick);
  if (!ns) pick[0] = shuffle(Object.keys(RULES).filter(r => RULES[r].simple))[0];
  pick.forEach(r => seen.add(r));
  return pick;
}
const TAUNT = ['Big brain time 🧠', 'Galaxy brain 🌌', 'Numbskull 💀', 'Did you even read the rule?', 'Calculated 📐'];

module.exports = {
  id: 'numbskull', name: 'Numbskull', emoji: '🔢',
  tagline: 'Pick a number. The rule changes every round. Outthink your friends',
  minPlayers: 2, maxPlayers: 16,
  RULES,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 15, rounds: 8, pick: 25, reveal: 10 };
    const order = chooseRules(S.rounds);
    const g = { round: 0, rule: null, picks: new Map(), result: null, scores: ctx.carried(), gained: new Map() };

    function startRound() {
      g.round++;
      g.rule = order[g.round - 1];
      g.picks = new Map(); g.result = null; g.gained = new Map();
      ctx.phase(g, 'pick', S.pick, reveal, 1);
    }
    function reveal() {
      const P = [...g.picks.entries()];
      const r = P.length ? RULES[g.rule].score(P, n) : { pts: new Map(), note: 'Nobody picked anything 😴' };
      for (const [p, pts] of r.pts) { g.scores.set(p, g.scores.get(p) + pts); g.gained.set(p, pts); }
      const c = counts(P);
      g.result = { target: r.target == null ? null : r.target, note: r.note,
        winners: [...r.pts.entries()].filter(([, v]) => v > 0).map(([p, v]) => ({ ...ctx.who(p), pts: v })),
        losers: [...r.pts.entries()].filter(([, v]) => v < 0).map(([p, v]) => ({ ...ctx.who(p), pts: v })),
        picks: [...c.keys()].sort((a, b) => a - b).map(x => ({ x, people: who(P, x).map(ctx.who), win: who(P, x).some(p => (r.pts.get(p) || 0) > 0) })),
        missing: ctx.pids.filter(p => !g.picks.has(p)).map(ctx.who) };
      ctx.phase(g, 'reveal', S.reveal, () => (g.round >= S.rounds ? ctx.gameOver(g, 30) : startRound()));
    }

    const common = () => {
      const r = g.rule && RULES[g.rule];
      // Evil: you pick blind. The round's rule stays secret until the reveal.
      if (ctx.evil && r && g.phase === 'pick') {
        return { ...timing(g), round: g.round, rounds: S.rounds, rule: 'secret', ruleTitle: '❓ Secret rule',
          ruleDesc: 'The Devil won\'t say what wins this round until it\'s too late. 😈',
          min: r.min, max: r.max, result: null, taunt: TAUNT[g.round % TAUNT.length], scoreboard: [] };
      }
      return {
        ...timing(g), round: g.round, rounds: S.rounds, rule: g.rule,
        ruleTitle: r ? r.title : '', ruleDesc: r ? r.desc + (g.rule === 'pigpile' ? ` The limit is <b>${pigLimit(n)}</b>.` : '') : '',
        min: r ? r.min : 0, max: r ? r.max : 0,
        result: g.phase === 'reveal' ? g.result : null, taunt: TAUNT[g.round % TAUNT.length],
        scoreboard: ['reveal', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
      };
    };
    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({ ...common(), players: ctx.pids.map(p => ({ ...ctx.who(p), done: g.picks.has(p) })) }),
      playerView(pid) {
        return { ...common(), myPick: g.picks.has(pid) ? g.picks.get(pid) : null, gained: g.gained.get(pid) || 0,
          score: g.scores.get(pid), rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (type !== 'pick') return { error: 'Unknown action' };
        if (g.phase !== 'pick' || Number(data.round) !== g.round) return { error: 'Too late!' };
        if (g.picks.has(pid)) return { error: 'Already picked' };
        const r = RULES[g.rule], x = Number(data.n);
        if (!Number.isInteger(x) || x < r.min || x > r.max) return { error: `Pick a whole number from ${r.min} to ${r.max}` };
        g.picks.set(pid, x);
        if (ctx.pids.every(p => g.picks.has(p))) reveal(); else ctx.broadcast();
        return;
      },
    };
  },
};
