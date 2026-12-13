// Mutiny!: a pirate crew splits loot, votes, and stabs each other in the back.
// Every voyage the Captain hauls up some treasure (players + 2 pieces) and hands every piece to someone.
// Then everyone secretly picks one action card, while pointing their dagger (publicly) at whoever they like:
//   👍 Aye / 👎 Nay  vote on the split
//   🗡️ Rob   steal a random treasure from the stash of whoever your dagger points at (no dagger = no robbery)
//   🛡️ Guard if anyone robs you, you rob THEM instead
//   🤏 Skim  the first skimmer (in reveal order) sneaks the next treasure from the hold into their stash
// Cards are revealed in order starting with the Captain. Then the vote:
//   more Aye: everyone takes their loot and the Captain stays. Tie: loot is taken, the next pirate becomes Captain.
//   more Nay: the loot goes back, 2 more pieces are hauled up and the FIRST pirate who said Nay is the new Captain.
// The Royal Navy 🚢 is hidden somewhere in the hold. When it's hauled up the game ends on the spot and the loot on
// the table is lost. (If it's skimmed, the voyage finishes first.) Stashes are secret; richest pirate wins.
const { shuffle, timing } = require('./util');

const TREASURE = [
  { k: 'parrot', emoji: '🦜', name: 'Parrot', value: 100, w: 8 },
  { k: 'rum', emoji: '🍾', name: 'Rum', value: 200, w: 10 },
  { k: 'compass', emoji: '🧭', name: 'Compass', value: 200, w: 8 },
  { k: 'vase', emoji: '🏺', name: 'Vase', value: 300, w: 9 },
  { k: 'sabre', emoji: '⚔️', name: 'Silver sabre', value: 300, w: 8 },
  { k: 'coins', emoji: '🪙', name: 'Doubloons', value: 400, w: 7 },
  { k: 'pearl', emoji: '🦪', name: 'Pearl', value: 500, w: 5 },
  { k: 'gem', emoji: '💎', name: 'Gem', value: 600, w: 3 },
  { k: 'crown', emoji: '👑', name: 'Crown', value: 800, w: 2 },
];
const BAG = TREASURE.flatMap(t => Array(t.w).fill(t));
const START = ['rum', 'vase', 'coins', 'pearl']; // everyone starts with one of each of these
const CARDS = {
  aye: { emoji: '👍', name: 'Aye' }, nay: { emoji: '👎', name: 'Nay' }, rob: { emoji: '🗡️', name: 'Rob' },
  guard: { emoji: '🛡️', name: 'Guard' }, skim: { emoji: '🤏', name: 'Skim' },
};
const PASSED = ['The crew grumbles but agrees 🍻', 'Democracy! Sort of. 🏴‍☠️', 'Aye aye, cap\'n 🫡', 'A fair deal… for pirates'];
const FAILED = ['MUTINY! 🦈', 'The crew says NO 🏴‍☠️', 'Overboard with that deal 🌊', 'The hat changes heads 🎩'];

module.exports = {
  id: 'mutiny', name: 'Mutiny!', emoji: '🏴‍☠️',
  tagline: 'Split the loot as Captain, then vote, rob, guard and skim. The Navy could show up any minute',
  minPlayers: 3, maxPlayers: 8,
  TREASURE, CARDS,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 22, show: 5, split: 45, act: 35, lastCall: 4, stepTime: 1.4, after: 6, navy: 9, extra: 2 };
    let itemNo = 0;
    const item = t => ({ id: 'i' + ++itemNo, k: t.k, emoji: t.emoji, name: t.name, value: t.value });
    const drawItem = () => item(BAG[Math.floor(Math.random() * BAG.length)]);
    const voyagesOf = k => (n + 2) * k; // pieces hauled in k plain voyages
    const g = {
      order: shuffle([...ctx.pids]), capIdx: 0, voyage: 0, attempt: 0,
      // the Navy hides somewhere around voyage 5 to 8
      navyAt: voyagesOf(4) + 1 + Math.floor(Math.random() * voyagesOf(3)), drawn: 0, navySkimmed: false, lastCall: false,
      loot: [], split: new Map(), stash: new Map(ctx.pids.map(p => [p, START.map(k => item(TREASURE.find(t => t.k === k)))])),
      picks: new Map(), daggers: new Map(), steps: [], vote: null, outcome: null, gold: ctx.carried('gold'), final: null, lost: 0,
      stats: new Map(ctx.pids.map(p => [p, { robbed: 0, guarded: 0, skimmed: 0, captain: 0 }])),
    };
    const cap = () => g.order[g.capIdx];
    const fromCap = () => [...g.order.slice(g.capIdx), ...g.order.slice(0, g.capIdx)];
    // haul up k pieces. Returns false if the Navy showed up.
    function haul(k) {
      for (let i = 0; i < k; i++) {
        g.drawn++;
        if (g.drawn >= g.navyAt) return false;
        g.loot.push(drawItem());
      }
      return true;
    }

    function newVoyage() {
      g.voyage++;
      g.attempt = 1;
      g.loot = [];
      g.stats.get(cap()).captain++;
      if (!haul(n + 2)) return navy();
      ctx.phase(g, 'show', S.show, startSplit);
    }
    function startSplit() {
      g.split = new Map(); g.picks = new Map(); g.daggers = new Map(); g.steps = []; g.vote = null; g.outcome = null; g.lastCall = false;
      ctx.phase(g, 'split', S.split, () => submitSplit(roundRobin()));
    }
    const roundRobin = () => { const o = fromCap(); return Object.fromEntries(g.loot.map((it, i) => [it.id, o[i % o.length]])); };
    function submitSplit(map) {
      g.split = new Map(g.loot.map(it => [it.id, map[it.id]]));
      ctx.phase(g, 'act', S.act, resolve);
    }

    // ---- reveal cards in order, starting with the Captain ----
    function resolve() {
      const order = fromCap();
      // Evil: a robbery takes TWO treasures (the shown one is the first)
      const steal = (thief, victim) => {
        const st = g.stash.get(victim);
        if (!st.length) return null;
        let first = null;
        for (let k = 0; k < (ctx.evil ? 2 : 1) && st.length; k++) {
          const it = st.splice(Math.floor(Math.random() * st.length), 1)[0];
          g.stash.get(thief).push(it);
          first = first || it;
        }
        return first;
      };
      const guarded = new Set(order.filter(p => g.picks.get(p) === 'guard'));
      let skimmer = null, ayes = 0, nays = 0, firstNay = null;
      g.steps = [];
      for (const p of order) {
        const card = g.picks.get(p) || null;
        const target = g.daggers.get(p) || null;
        const step = { ...ctx.who(p), card, target: target ? ctx.who(target) : null, captain: p === cap(), text: '' };
        if (!card) step.text = 'froze up and played nothing 🥶';
        else if (card === 'aye') { ayes++; step.text = 'votes Aye'; }
        else if (card === 'nay') { nays++; if (!firstNay) firstNay = p; step.text = 'votes NAY'; }
        else if (card === 'guard') step.text = 'stands guard';
        else if (card === 'skim') {
          if (skimmer) step.text = 'tries to skim, but someone beat them to it';
          else {
            skimmer = p;
            g.drawn++;
            if (g.drawn >= g.navyAt) { g.navySkimmed = true; step.text = 'skims the hold and finds… THE NAVY 🚢 Last voyage!'; step.bad = true; }
            else { const it = drawItem(); g.stash.get(p).push(it); step.text = 'sneaks a treasure out of the hold'; step.private = { [p]: `You skimmed ${it.emoji} ${it.name} (${it.value})` }; }
            g.stats.get(p).skimmed++;
          }
        } else if (card === 'rob') {
          if (!target) step.text = 'swings a dagger at nobody. No target, no robbery 🤡';
          else if (guarded.has(target)) {
            const it = steal(target, p);
            step.text = it ? `tries to rob ${ctx.name(target)}, who was GUARDING and robs them back! 🛡️` : `tries to rob ${ctx.name(target)}, who was guarding. Lucky they had nothing`;
            if (it) { g.stats.get(target).guarded++; step.private = { [target]: `You took ${it.emoji} ${it.name} (${it.value}) from ${ctx.name(p)}`, [p]: `You lost ${it.emoji} ${it.name} (${it.value})` }; }
            step.bad = true;
          } else {
            const it = steal(p, target);
            step.text = it ? `robs ${ctx.name(target)}! 🗡️` : `robs ${ctx.name(target)}, whose stash is empty`;
            if (it) { g.stats.get(p).robbed++; step.private = { [p]: `You stole ${it.emoji} ${it.name} (${it.value})`, [target]: `${ctx.name(p)} stole your ${it.emoji} ${it.name} (${it.value})` }; }
          }
        }
        g.steps.push(step);
      }
      // the vote
      let result;
      if (ayes > nays) result = 'pass';
      else if (ayes === nays) result = 'tie';
      else result = nays === 1 && ayes === 0 && firstNay === cap() ? 'capnay' : 'fail';
      g.vote = { ayes, nays, result };
      g.outcome = { result, line: result === 'fail' ? FAILED[Math.floor(Math.random() * FAILED.length)]
        : result === 'capnay' ? 'The Captain voted against their own deal?! 🤔' : PASSED[Math.floor(Math.random() * PASSED.length)] };
      if (result === 'pass' || result === 'tie') {
        for (const it of g.loot) { const to = g.split.get(it.id); if (g.stash.has(to)) g.stash.get(to).push(it); }
        g.loot = [];
        if (result === 'tie') g.capIdx = (g.capIdx + 1) % n;
      } else if (result === 'fail' && firstNay) {
        // Evil: a captain whose deal is rejected throws their most valuable treasure to the sharks
        if (ctx.evil) {
          const st = g.stash.get(cap());
          if (st.length) {
            const best = st.reduce((a, b) => (b.value > a.value ? b : a));
            st.splice(st.indexOf(best), 1);
            g.outcome.line += ` Captain ${ctx.name(cap())} throws their ${best.emoji} to the sharks 🦈`;
          }
        }
        g.capIdx = g.order.indexOf(firstNay);
      }
      g.outcome.newCap = ctx.who(cap());
      ctx.phase(g, 'resolve', S.stepTime * g.steps.length + S.after, () => {
        if (g.navySkimmed) return navy();
        if (result === 'pass' || result === 'tie') return newVoyage();
        g.attempt++;
        if (result === 'fail') g.stats.get(cap()).captain++;
        if (!haul(S.extra)) return navy();
        ctx.phase(g, 'show', S.show, startSplit);
      });
    }

    function navy() {
      g.lost = g.loot.length;
      g.loot = [];
      g.final = ctx.pids.map(p => {
        const st = g.stash.get(p);
        const total = st.reduce((s, it) => s + it.value, 0);
        g.gold.set(p, g.gold.get(p) + total);
        return { ...ctx.who(p), total, items: st.map(it => it.emoji).sort().join(''), ...g.stats.get(p) };
      }).sort((a, b) => b.total - a.total);
      ctx.phase(g, 'navy', S.navy, () => ctx.gameOver(g, 45));
    }

    const board = () => ctx.pids.map(p => ({ ...ctx.who(p), score: g.gold.get(p) })).sort((a, b) => b.score - a.score);
    const common = () => ({
      ...timing(g), voyage: g.voyage, attempt: g.attempt, captain: ctx.who(cap()), lastCall: g.lastCall,
      loot: g.loot.map(it => ({ ...it, to: g.split.has(it.id) && g.phase !== 'split' ? ctx.who(g.split.get(it.id)) : null })),
      lootValue: g.loot.reduce((s, it) => s + it.value, 0),
      danger: Math.min(1, g.drawn / voyagesOf(7)),
      crew: fromCap().map(p => ({ ...ctx.who(p), stash: g.stash.get(p).length, locked: g.picks.has(p),
        dagger: g.daggers.has(p) ? ctx.who(g.daggers.get(p)) : null, captain: p === cap() })),
      steps: g.phase === 'resolve' ? g.steps.map(({ private: _, ...s }) => s) : [],
      vote: g.phase === 'resolve' ? g.vote : null, outcome: g.phase === 'resolve' ? g.outcome : null,
      stepTime: S.stepTime, lost: g.lost, navySkimmed: g.navySkimmed,
      final: ['navy', 'over'].includes(g.phase) ? g.final : null,
      scoreboard: g.phase === 'over' ? board() : [],
    });
    return {
      start: () => ctx.phase(g, 'intro', S.intro, newVoyage),
      hostView: () => common(),
      playerView(pid) {
        const news = g.phase === 'resolve' ? g.steps.map(s => s.private && s.private[pid]).filter(Boolean) : [];
        return { ...common(), isCap: cap() === pid, myPick: g.picks.get(pid) || null, myDagger: g.daggers.has(pid) ? ctx.name(g.daggers.get(pid)) : null,
          myStash: g.stash.get(pid), myStashValue: g.stash.get(pid).reduce((s, it) => s + it.value, 0),
          myLoot: g.phase === 'split' ? [] : g.loot.filter(it => g.split.get(it.id) === pid), news,
          score: g.gold.get(pid), rank: board().findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (type === 'split') {
          if (g.phase !== 'split' || pid !== cap()) return { error: 'Only the Captain splits the loot' };
          const byName = new Map(ctx.pids.map(p => [ctx.name(p), p]));
          const map = {};
          for (const it of g.loot) {
            const to = byName.get(data.split && data.split[it.id]);
            if (!to) return { error: 'Give every piece to someone' };
            map[it.id] = to;
          }
          submitSplit(map);
          return;
        }
        if (type === 'pick') {
          if (g.phase !== 'act') return { error: 'Not now' };
          if (!CARDS[data.card]) return { error: 'Pick a card' };
          g.picks.set(pid, data.card);
          // everyone's locked in: a few seconds of last call to change your mind (or your dagger)
          if (!g.lastCall && ctx.pids.every(p => g.picks.has(p))) { g.lastCall = true; ctx.phase(g, 'act', S.lastCall, resolve); } else ctx.broadcast();
          return;
        }
        if (type === 'dagger') {
          if (g.phase !== 'act') return { error: 'Not now' };
          if (!data.name) { g.daggers.delete(pid); ctx.broadcast(); return; }
          const t = ctx.pids.find(p => p !== pid && ctx.name(p) === data.name);
          if (!t) return { error: 'Point at another pirate' };
          g.daggers.set(pid, t);
          ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
