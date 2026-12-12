// Mutiny!: pirates split a treasure chest. The captain proposes who gets what, then the crew votes Aye or Nay.
// At least half the votes Aye (the captain votes Aye too) and the gold is paid out. Otherwise: MUTINY.
// The captain walks the plank (losing a quarter of their saved gold, it sinks with them) and the FIRST pirate
// who voted Nay grabs the hat and proposes next. Every voyage has a random event that bends the rules,
// and every pirate has one Black Spot per game: a vote that counts double.
const { shuffle, clean } = require('./util');

const EVENTS = [
  { id: 'wreck', emoji: '⚓', name: 'Sunken wreck', chest: 100, text: 'A plain old chest of 100 gold.' },
  { id: 'merchant', emoji: '🚢', name: 'Fat merchant ship', chest: 150, text: 'A juicy 150 gold.' },
  { id: 'galleon', emoji: '👑', name: 'Royal galleon', chest: 200, text: '200 gold! Greed levels rising.' },
  { id: 'rowboat', emoji: '🛶', name: 'Leaky rowboat', chest: 60, text: 'Only 60 gold. Slim pickings.' },
  { id: 'cursed', emoji: '☠️', name: 'Cursed gold', chest: 120, text: '120 gold, but walking the plank costs <b>half</b> your gold instead of a quarter.' },
  { id: 'rum', emoji: '🍺', name: 'Rum night', chest: 100, text: 'Everyone\'s grumpy: <b>not voting counts as NAY</b> this voyage.' },
  { id: 'storm', emoji: '⛈️', name: 'Storm', chest: 100, text: 'No time to think: proposals and votes are <b>twice as fast</b>.' },
  { id: 'parrot', emoji: '🦜', name: 'Parrot snitch', chest: 110, text: 'The parrot squawks: <b>votes show on the TV live</b> as they come in.' },
  { id: 'kraken', emoji: '🐙', name: 'Kraken waters', chest: 140, text: 'Every mutiny, the Kraken <b>eats half the chest</b>.' },
  { id: 'double', emoji: '🎲', name: 'Double or nothing', chest: 100, text: 'If the <b>first</b> captain\'s deal passes, everyone\'s share is <b>doubled</b>.' },
];
const PLANK = ['was fed to the sharks 🦈', 'walked the plank, singing badly 🎶', 'was keelhauled with extreme prejudice',
  'got marooned on a rock with one coconut 🥥', 'was launched out of the cannon 💥', 'was traded to a passing ship for a parrot 🦜',
  'was voted off the island. The boat island.', 'had a little swim, forever 🌊'];
const PASSED = ['The crew grumbles but agrees 🍻', 'Democracy! Sort of. 🏴‍☠️', 'Aye aye, cap\'n 🫡', 'A fair deal… for pirates'];

module.exports = {
  id: 'mutiny', name: 'Mutiny!', emoji: '🏴‍☠️',
  tagline: 'Split the loot as captain. Be too greedy and the crew throws you overboard',
  minPlayers: 3, maxPlayers: 10,
  EVENTS,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 18, event: 6, propose: 45, vote: 16, result: 7, voyages: Math.min(6, Math.max(4, n)), plank: 0.25, cursedPlank: 0.5 };
    const events = [EVENTS[0], ...shuffle(EVENTS.slice(1))];
    const g = { order: shuffle([...ctx.pids]), voyage: 0, event: null, chest: 0, crew: [], proposal: null, pitch: '', votes: new Map(),
      voteNo: 0, capSpot: false, gold: new Map(ctx.pids.map(p => [p, 0])), planks: new Map(ctx.pids.map(p => [p, 0])),
      spotUsed: new Set(), sunk: new Map(ctx.pids.map(p => [p, 0])), result: null, attempt: 0, live: [] };
    const cap = () => g.crew[0];
    const fast = () => (g.event && g.event.id === 'storm' ? 0.5 : 1);

    function startVoyage() {
      g.voyage++;
      g.event = events[(g.voyage - 1) % events.length];
      g.chest = g.event.chest;
      const k = (g.voyage - 1) % n;
      g.crew = [...g.order.slice(k), ...g.order.slice(0, k)];
      g.attempt = 0;
      ctx.phase(g, 'event', S.event, propose);
    }
    function propose() {
      g.attempt++;
      g.proposal = null; g.pitch = ''; g.votes = new Map(); g.voteNo = 0; g.capSpot = false; g.result = null; g.live = [];
      if (g.crew.length === 1) return submit(cap(), [g.chest], 'Last pirate standing. It\'s all mine! 💰', false);
      ctx.phase(g, 'propose', Math.round(S.propose * fast()), () => submit(cap(), evenSplit(), 'Uh… even split? 😅', false));
    }
    function evenSplit() {
      const each = Math.floor(g.chest / g.crew.length);
      return g.crew.map((_, i) => each + (i === 0 ? g.chest - each * g.crew.length : 0));
    }
    function submit(pid, split, pitch, spot) {
      g.proposal = g.crew.map((p, i) => ({ pid: p, gold: split[i] || 0 }));
      g.pitch = pitch || '';
      g.capSpot = !!spot;
      if (spot) g.spotUsed.add(pid);
      if (g.crew.length === 1) return tally();
      ctx.phase(g, 'vote', Math.round(S.vote * fast()), tally);
    }
    const voters = () => g.crew.slice(1);
    function tally() {
      const silentAye = g.event.id !== 'rum';
      const aye = p => (p === cap() ? true : g.votes.has(p) ? g.votes.get(p).aye : silentAye);
      const weight = p => (p === cap() ? (g.capSpot ? 2 : 1) : g.votes.has(p) && g.votes.get(p).spot ? 2 : 1);
      const ayes = g.crew.filter(aye).reduce((s, p) => s + weight(p), 0), total = g.crew.reduce((s, p) => s + weight(p), 0);
      const passed = ayes * 2 >= total;
      const votes = g.crew.map(p => ({ ...ctx.who(p), aye: aye(p), silent: p !== cap() && !g.votes.has(p), captain: p === cap(), spot: weight(p) === 2 }));
      if (passed) {
        const mult = g.event.id === 'double' && g.attempt === 1 ? 2 : 1;
        g.proposal.forEach(x => g.gold.set(x.pid, g.gold.get(x.pid) + x.gold * mult));
        g.result = { passed, ayes, total, votes, mult, line: mult > 1 ? '🎲 First deal passed: DOUBLE payout!' : PASSED[Math.floor(Math.random() * PASSED.length)] };
        return ctx.phase(g, 'result', S.result, () => (g.voyage >= S.voyages ? ctx.gameOver(g, 30) : startVoyage()));
      }
      // mutiny: the captain walks the plank and loses part of their gold; the first Nay voter takes over
      const walker = cap();
      const lost = Math.floor(g.gold.get(walker) * (g.event.id === 'cursed' ? S.cursedPlank : S.plank));
      g.gold.set(walker, g.gold.get(walker) - lost);
      g.sunk.set(walker, g.sunk.get(walker) + lost);
      g.planks.set(walker, g.planks.get(walker) + 1);
      const nays = voters().filter(p => !aye(p));
      const firstNay = nays.filter(p => g.votes.has(p)).sort((a, b) => g.votes.get(a).at - g.votes.get(b).at)[0] || nays[0];
      const kraken = g.event.id === 'kraken' ? Math.floor(g.chest / 2) : 0;
      g.result = { passed, ayes, total, votes, walker: ctx.who(walker), lost, leader: firstNay ? ctx.who(firstNay) : null, kraken,
        line: PLANK[Math.floor(Math.random() * PLANK.length)] };
      ctx.phase(g, 'result', S.result, () => {
        const rest = g.crew.slice(1);
        g.crew = firstNay ? [firstNay, ...rest.filter(p => p !== firstNay)] : rest;
        g.chest -= kraken;
        propose();
      });
    }

    const board = () => ctx.pids.map(p => ({ ...ctx.who(p), score: g.gold.get(p) })).sort((a, b) => b.score - a.score);
    const showVotes = () => g.phase === 'vote' && g.event && g.event.id === 'parrot';
    const common = () => ({
      phase: g.phase, deadline: g.deadline, total: g.total, voyage: g.voyage, voyages: S.voyages, chest: g.chest, attempt: g.attempt,
      event: g.event, captain: cap() ? ctx.who(cap()) : null,
      crew: g.crew.map(p => ({ ...ctx.who(p), done: p === cap() || g.votes.has(p),
        vote: showVotes() && g.votes.has(p) ? (g.votes.get(p).aye ? 'aye' : 'nay') : null, spot: !g.spotUsed.has(p) })),
      overboard: g.order.filter(p => !g.crew.includes(p) && !['intro', 'event'].includes(g.phase)).map(p => ctx.who(p)),
      proposal: g.proposal && g.phase !== 'propose' ? g.proposal.map(x => ({ ...ctx.who(x.pid), gold: x.gold })) : null,
      pitch: g.phase !== 'propose' ? g.pitch : '', capSpot: g.capSpot,
      result: g.phase === 'result' ? g.result : null,
      scoreboard: ['event', 'propose', 'result', 'over'].includes(g.phase) ? board() : [],
      planks: g.phase === 'over' ? ctx.pids.map(p => ({ ...ctx.who(p), v: g.planks.get(p), sunk: g.sunk.get(p) })).filter(x => x.v).sort((a, b) => b.v - a.v) : [],
    });
    return {
      start: () => ctx.phase(g, 'intro', S.intro, startVoyage),
      hostView: () => common(),
      playerView(pid) {
        const isCap = cap() === pid && g.phase === 'propose';
        const v = g.votes.get(pid);
        return { ...common(), isCap, inCrew: g.crew.includes(pid), myVote: v ? v.aye : null, mySpotUsed: g.spotUsed.has(pid),
          myIndex: g.crew.indexOf(pid), myShare: g.proposal && g.phase !== 'propose' ? (g.proposal.find(x => x.pid === pid) || {}).gold : null,
          score: g.gold.get(pid), rank: board().findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (type === 'propose') {
          if (g.phase !== 'propose' || cap() !== pid) return { error: 'You are not the captain' };
          const arr = Array.isArray(data.split) ? data.split : []; // gold per crew member, in crew order
          let sum = 0;
          for (let i = 0; i < g.crew.length; i++) {
            const v = Number(arr[i]);
            if (!Number.isInteger(v) || v < 0 || v > g.chest) return { error: 'Whole coins only' };
            sum += v;
          }
          if (sum !== g.chest) return { error: `Hand out exactly ${g.chest} gold (you have ${sum})` };
          if (data.spot && g.spotUsed.has(pid)) return { error: 'You already used your Black Spot' };
          submit(pid, arr.slice(0, g.crew.length).map(Number), clean(data.pitch, 80), !!data.spot);
          return;
        }
        if (type === 'vote') {
          if (g.phase !== 'vote') return { error: 'No vote right now' };
          if (!g.crew.includes(pid)) return { error: 'Dead pirates don\'t vote 💀' };
          if (pid === cap()) return { error: 'The captain always votes Aye' };
          if (g.votes.has(pid)) return { error: 'Already voted' };
          const spot = !!data.spot;
          if (spot && g.spotUsed.has(pid)) return { error: 'You already used your Black Spot' };
          if (spot) g.spotUsed.add(pid);
          g.votes.set(pid, { aye: !!data.aye, spot, at: ++g.voteNo });
          if (voters().every(p => g.votes.has(p))) tally(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
