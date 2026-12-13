// Shirt Happens: everyone draws pictures and writes slogans into a shared pool, then combines pool items
// into T-shirts. Shirts battle head-to-head ("winner stays") and players vote on their phones.
// 3 rounds: anything nobody put on a shirt stays in the pool and is dealt again next round (to someone who
// hasn't seen it yet, if possible), and between rounds everyone restocks the pool with a new picture and
// more slogans. The round champions meet in a Grand Final at the end.
const { shuffle, timing, clean, ranked } = require('./util');

// Built-in slogans top up the pool when players wrote too few (each one is still dealt to only one player).
// Used when the players' own slogan pool runs dry. Tone: profane, surreal, absurd. No slurs, nothing hateful.
const FALLBACK_SLOGANS = ['I survived game night (barely)', 'Emotionally unavailable, physically present', 'Fueled by spite and gas station sushi',
  'Sorry I\'m late, I didn\'t want to come', 'Feral but friendly', 'I peaked in kindergarten', 'Ctrl + Alt + Fuck this',
  'My therapist knows about you', 'Certified dumpster fire', 'Ask me about my restraining order', 'I put the "fun" in funeral',
  'Do not resuscitate (I\'m having a moment)', 'World\'s okayest disappointment', 'Hot girl shit (I\'m a raccoon)',
  'Mentally I\'m in a ditch', 'This shirt has been to court', 'I licked it so it\'s mine', 'Gravity is a government lie',
  'Proud owner of a haunted toaster', 'Ask my sleep paralysis demon', 'Divorced and thriving (in a van)', 'Born to slay, forced to file taxes',
  'I\'m not drunk, I\'m possessed', 'My blood type is ranch', 'Legally I can\'t say', 'Rated E for Eventually Crying',
  'Bitch, I\'m a cryptid', 'Professional bad decision maker', 'I have the body of a god (Buddha)', 'Moist and proud',
  'The voices said wear this', 'Satan\'s favorite intern', 'I ate the evidence', 'Please clap', 'Running on vibes and unresolved trauma',
  'Will trade sibling for nachos', 'Currently buffering. Forever.', 'Sponsored by poor life choices', 'Kiss me, I\'m legally dead',
  'Not a cop (probably)', 'Chaos goblin, certified', 'I came, I saw, I made it awkward'];
const SHIRT_COLORS = ['#ffffff', '#222222', '#ff5d8f', '#4cc9f0', '#3ddc97', '#ffcc00', '#b388ff', '#ff7b3a'];

module.exports = {
  id: 'shirts', name: 'Shirt Happens', emoji: '👕',
  tagline: 'Draw, write slogans, mash them into shirts, battle! 3 rounds + a Grand Final',
  minPlayers: 3, maxPlayers: 16,
  SHIRT_COLORS,
  create(ctx) {
    // draw: seconds per picture. Round 1 has 3 pictures, the restock before rounds 2 and 3 has 1.
    const S = { intro: 12, rounds: 3, draw: 90, firstPictures: 3, restockPictures: 1, write: 30, restockWrite: 30, make: 90,
      vote: 15, result: 5, standings: 10, offer: 4, minSlogans: 3, champBonus: 500, finalBonus: 1000 };
    const perPlayer = 1; // shirts per player per round
    const sloganKey = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '');
    let counter = 0;
    const g = { round: 0, final: false, drawings: [], slogans: [], shirts: [], offers: new Map(), rerolled: new Set(),
      spare: { drawings: [], slogans: [] }, fallback: shuffle([...FALLBACK_SLOGANS]),
      drawRound: 0, drawRounds: S.firstPictures, drawn: new Set(), champs: [], carried: { drawings: 0, slogans: 0 },
      scores: ctx.carried(), champ: null, challenger: null, queue: [], votes: new Map(),
      result: null, matches: 0, totalMatches: 0, champStreak: 0 };

    // Continue: everything nobody put on a shirt stays in the pool, so the pile keeps growing match after match
    const prevPool = ctx.prev && ctx.prev.pool;
    if (prevPool) {
      counter = prevPool.counter;
      prevPool.drawings.forEach(d => g.drawings.push({ ...d, round: 0, used: false }));
      prevPool.slogans.forEach(s => g.slogans.push({ ...s, round: 0, used: false }));
    }
    ctx.keep('keepImages', true);
    ctx.keep('pool', () => ({ counter, drawings: unused(g.drawings), slogans: unused(g.slogans).filter(s => s.pid) }));

    const roundShirts = () => g.shirts.filter(s => s.round === g.round);
    const made = pid => roundShirts().filter(s => s.pid === pid).length;
    const add = (pid, pts) => g.scores.set(pid, g.scores.get(pid) + pts);
    const unused = list => list.filter(x => !x.used);

    // ---- round start: draw (3 pictures in round 1, 1 restock picture later), then slogans ----
    function startRound() {
      g.round++;
      g.rerolled = new Set();
      g.offers = new Map();
      g.matches = 0;
      g.carried = { drawings: unused(g.drawings).length, slogans: unused(g.slogans).filter(s => s.pid).length };
      g.drawRounds = g.round === 1 ? S.firstPictures : S.restockPictures;
      startDraw(1);
    }
    // nobody starts the next picture until everyone finished this one
    function startDraw(n) {
      g.drawRound = n;
      g.drawn = new Set();
      ctx.phase(g, 'draw', S.draw, endDrawRound, 2); // 2s grace for phones auto-submitting at the buzzer
    }
    function endDrawRound() {
      if (g.drawRound < g.drawRounds) startDraw(g.drawRound + 1);
      else ctx.phase(g, 'write', g.round === 1 ? S.write : S.restockWrite, startMake, 1);
    }
    function markDrawn(pid) {
      g.drawn.add(pid);
      if (ctx.pids.every(p => g.drawn.has(p))) endDrawRound(); else ctx.broadcast();
    }

    // ---- dealing: each item is offered to exactly one player per round, never its author, and
    //      preferably to someone who hasn't been offered it in an earlier round ----
    function deal(items, k) {
      const hand = new Map(ctx.pids.map(p => [p, []]));
      const spare = [];
      const byId = new Map(items.map(x => [x.id, x]));
      // fresh items first, then the ones fewest people have seen
      const order = shuffle(items.slice()).sort((a, b) => a.seen.size - b.seen.size);
      for (const item of order) {
        const fits = ctx.pids.filter(p => p !== item.pid && hand.get(p).length < k);
        if (!fits.length) { spare.push(item.id); continue; }
        // fewest items first, then someone who hasn't seen it, then variety of authors
        const rank = p => hand.get(p).length * 100 + (item.seen.has(p) ? 10 : 0)
          + (hand.get(p).some(id => byId.get(id).pid === item.pid) ? 1 : 0) + Math.random() * 0.5;
        fits.sort((a, b) => rank(a) - rank(b));
        hand.get(fits[0]).push(item.id);
      }
      // even things out: move items from the fullest hands to the emptiest (never to the author,
      // preferably something they haven't seen)
      for (let guard = 0; guard < 200; guard++) {
        const byCount = ctx.pids.slice().sort((a, b) => hand.get(a).length - hand.get(b).length);
        const poor = byCount[0];
        let moved = false;
        for (const rich of byCount.slice().reverse()) {
          if (hand.get(rich).length - hand.get(poor).length < 2) break;
          const ok = hand.get(rich).filter(id => byId.get(id).pid !== poor);
          const id = ok.find(x => !byId.get(x).seen.has(poor)) || ok[0];
          if (!id) {
            // everything the rich hand holds was made by the poor player: pass it along through someone else
            const take = (from, to) => hand.get(from).find(x => byId.get(x).pid !== to);
            const mid = byCount.find(m => m !== rich && m !== poor && take(m, poor) && take(rich, m));
            if (!mid) continue;
            const give = take(mid, poor), back = take(rich, mid);
            hand.get(mid).splice(hand.get(mid).indexOf(give), 1, back);
            hand.get(rich).splice(hand.get(rich).indexOf(back), 1);
            hand.get(poor).push(give);
            moved = true;
            break;
          }
          hand.get(rich).splice(hand.get(rich).indexOf(id), 1);
          hand.get(poor).push(id);
          moved = true;
          break;
        }
        if (!moved) break;
      }
      // spare items can still fill anyone who is short
      for (const p of ctx.pids) {
        while (hand.get(p).length < k) {
          const i = spare.findIndex(id => byId.get(id).pid !== p);
          if (i < 0) break;
          hand.get(p).push(spare.splice(i, 1)[0]);
        }
      }
      return { hand, spare };
    }
    function newFallback() {
      while (g.fallback.length) {
        const text = g.fallback.pop();
        if (g.slogans.some(x => sloganKey(x.text) === sloganKey(text))) continue;
        const sl = { id: 's' + ++counter, text, pid: null, seen: new Set(), used: false };
        g.slogans.push(sl);
        return sl.id;
      }
      return null;
    }
    function startMake() {
      const d = deal(unused(g.drawings), S.offer);
      const s = deal(unused(g.slogans), S.offer);
      for (const pid of ctx.pids) {
        const mine = s.hand.get(pid);
        // top up anyone short on slogans: spare player slogans first, then built-in ones
        while (mine.length < S.minSlogans) {
          const i = s.spare.findIndex(id => g.slogans.find(x => x.id === id).pid !== pid);
          const id = i >= 0 ? s.spare.splice(i, 1)[0] : newFallback();
          if (!id) break;
          mine.push(id);
        }
        g.offers.set(pid, { drawings: d.hand.get(pid), slogans: mine });
        markSeen(pid);
      }
      g.spare = { drawings: shuffle(d.spare), slogans: shuffle(s.spare) };
      ctx.phase(g, 'make', S.make, endMake, 1);
    }
    function markSeen(pid) {
      const o = g.offers.get(pid);
      o.drawings.forEach(id => g.drawings.find(x => x.id === id).seen.add(pid));
      o.slogans.forEach(id => g.slogans.find(x => x.id === id).seen.add(pid));
    }
    // "New options": fresh items from the spare pile only (nobody else has them this round). The old ones go back
    // into the pool for later rounds.
    function reroll(pid) {
      const o = g.offers.get(pid);
      const ok = id => (g.drawings.find(x => x.id === id) || g.slogans.find(x => x.id === id)).pid !== pid;
      const take = (pile, old) => {
        const mine = pile.filter(ok);
        if (!mine.length || mine.length < Math.min(old.length, S.offer)) return null;
        const got = mine.slice(0, S.offer);
        got.forEach(id => pile.splice(pile.indexOf(id), 1));
        return got;
      };
      let ns = take(g.spare.slogans, o.slogans);
      if (!ns && o.slogans.length) { // built-in slogans can always refresh the slogan side
        const fresh = [];
        while (fresh.length < Math.min(S.offer, o.slogans.length)) { const id = newFallback(); if (!id) break; fresh.push(id); }
        ns = fresh.length >= Math.min(S.offer, o.slogans.length) ? fresh : null;
      }
      const nd = take(g.spare.drawings, o.drawings);
      if (!nd && !ns) return false;
      if (nd) g.spare.drawings.push(...o.drawings); // returned items can't go to anyone else this round anyway
      g.offers.set(pid, { drawings: nd || o.drawings, slogans: ns || o.slogans });
      markSeen(pid);
      return true;
    }
    function makeShirt(pid, drawing, slogan, color, auto) {
      g.shirts.push({ id: 'shirt' + ++counter, pid, drawing, slogan, color, round: g.round, auto });
      const d = g.drawings.find(x => x.id === drawing), s = g.slogans.find(x => x.id === slogan);
      if (d) d.used = true;
      if (s) s.used = true;
    }
    function endMake() {
      // Anyone who made nothing gets a random shirt from their offer so they still compete.
      for (const pid of ctx.pids) {
        if (made(pid)) continue;
        const o = g.offers.get(pid);
        if (!o || !o.slogans.length) continue;
        makeShirt(pid, o.drawings[0] || null, o.slogans[0], SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)], true);
      }
      g.offers = new Map();
      const shirts = roundShirts();
      if (shirts.length < 2) return endRound(shirts[0] || null);
      startBattles(shirts);
    }

    // ---- battles: winner stays on ----
    function startBattles(list) {
      g.queue = shuffle([...list]);
      g.champ = g.queue.shift();
      g.totalMatches = g.queue.length;
      g.matches = 0;
      g.champStreak = 0;
      nextMatch();
    }
    const voters = () => ctx.pids; // everyone votes, including for their own shirt
    function nextMatch() {
      if (!g.queue.length) return g.final ? endFinal() : endRound(g.champ);
      g.challenger = g.queue.shift();
      g.votes = new Map();
      g.result = null;
      g.matches++;
      ctx.phase(g, 'vote', S.vote, resolveMatch);
    }
    function resolveMatch() {
      const a = [...g.votes.values()].filter(v => v === 0).length;
      const b = [...g.votes.values()].filter(v => v === 1).length;
      const credit = (shirt, votes) => {
        add(shirt.pid, votes * 100);
        const d = g.drawings.find(x => x.id === shirt.drawing), s = g.slogans.find(x => x.id === shirt.slogan);
        if (d && d.pid && d.pid !== shirt.pid) add(d.pid, votes * 50);
        if (s && s.pid && s.pid !== shirt.pid) add(s.pid, votes * 50);
      };
      credit(g.champ, a);
      credit(g.challenger, b);
      const winner = b > a ? 1 : 0; // ties: the champion stays
      // Evil: the losing shirt's maker pays the winning maker 100. Lose without a single vote? Another 100 burns.
      if (ctx.evil && a + b > 0) {
        const win = winner ? g.challenger : g.champ, lose = winner ? g.champ : g.challenger;
        if (win.pid !== lose.pid) { add(lose.pid, -100); add(win.pid, 100); }
        if (!(winner ? a : b)) add(lose.pid, -100);
      }
      g.result = { votes: [a, b], winner };
      ctx.phase(g, 'result', S.result, () => {
        if (winner === 1) { g.champ = g.challenger; g.champStreak = 0; }
        g.champStreak++;
        nextMatch();
      });
    }
    function endRound(champ) {
      if (champ) { add(champ.pid, S.champBonus); g.champs.push(champ); }
      g.champ = champ;
      g.challenger = null;
      ctx.phase(g, 'standings', S.standings, () => {
        if (g.round < S.rounds) return startRound();
        if (g.champs.length < 2) return ctx.gameOver(g, 40);
        g.final = true;
        startBattles(g.champs);
      });
    }
    function endFinal() {
      add(g.champ.pid, S.finalBonus);
      g.challenger = null;
      ctx.gameOver(g, 40);
    }

    // Anonymous: no maker, artist or writer is ever sent to any screen.
    const shirtView = s => {
      if (!s) return null;
      const d = g.drawings.find(x => x.id === s.drawing), sl = g.slogans.find(x => x.id === s.slogan);
      return { id: s.id, color: s.color, img: d ? '/img/' + d.img : null, slogan: sl ? sl.text : '', round: s.round };
    };
    const common = () => ({
      ...timing(g), perPlayer, round: g.round, rounds: S.rounds, final: g.final,
      drawingCount: unused(g.drawings).length, sloganCount: unused(g.slogans).filter(s => s.pid).length, carried: g.carried,
      drawRound: g.drawRound, drawRounds: g.drawRounds, canReroll: g.spare.drawings.length + g.spare.slogans.length + g.fallback.length > 0,
      champ: ['vote', 'result', 'standings', 'over'].includes(g.phase) ? shirtView(g.champ) : null,
      challenger: ['vote', 'result'].includes(g.phase) ? shirtView(g.challenger) : null,
      champs: g.phase === 'standings' || g.phase === 'over' ? g.champs.map(shirtView) : [],
      result: g.result, match: g.matches, matches: g.totalMatches, streak: g.champStreak || 0,
      scoreboard: ranked(ctx, g.scores), shirtColors: SHIRT_COLORS,
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({
        ...common(),
        players: ctx.pids.map(pid => ({
          ...ctx.who(pid),
          drawn: g.drawn.has(pid),
          slogans: g.slogans.filter(s => s.pid === pid && s.round === g.round).length,
          shirts: made(pid), voted: g.votes.has(pid),
        })),
        votesCast: g.votes.size, votesNeeded: g.phase === 'vote' ? voters().length : 0,
      }),
      playerView(pid) {
        const o = g.offers.get(pid);
        return {
          ...common(),
          drawnThisRound: g.drawn.has(pid),
          mySlogans: g.slogans.filter(s => s.pid === pid && s.round === g.round).length,
          made: made(pid), rerolled: g.rerolled.has(pid),
          offer: g.phase === 'make' && o ? {
            drawings: o.drawings.map(id => ({ id, img: '/img/' + g.drawings.find(d => d.id === id).img })),
            slogans: o.slogans.map(id => ({ id, text: g.slogans.find(s => s.id === id).text })),
          } : null,
          myVote: g.votes.has(pid) ? g.votes.get(pid) : null,
          mySide: (g.phase === 'vote' || g.phase === 'result') && g.challenger ? [g.champ.pid === pid, g.challenger.pid === pid] : [false, false],
          myChamp: g.phase === 'standings' && g.champ ? g.champ.pid === pid : false,
          score: g.scores.get(pid),
        };
      },
      action(pid, type, data) {
        if (type === 'drawing') {
          if (g.phase !== 'draw' || Number(data.round) !== g.drawRound) return { error: 'Time is up for that picture' };
          if (g.drawn.has(pid)) return { error: 'Wait for everyone to finish this picture' };
          const img = ctx.saveImage(data.img);
          if (!img) return { error: 'Could not save that drawing' };
          g.drawings.push({ id: 'd' + ++counter, img, pid, round: g.round, seen: new Set(), used: false });
          markDrawn(pid);
          return;
        }
        if (type === 'skipDrawing') {
          if (g.phase !== 'draw' || Number(data.round) !== g.drawRound) return { error: 'Time is up for that picture' };
          if (!g.drawn.has(pid)) markDrawn(pid);
          return;
        }
        if (type === 'slogan') {
          if (g.phase !== 'write') return { error: 'Slogan time is over' };
          const text = clean(data.text, 50);
          if (!text || !sloganKey(text)) return { error: 'Type a slogan first' };
          if (g.slogans.some(s => sloganKey(s.text) === sloganKey(text))) return { error: 'That slogan is already in the pool' };
          g.slogans.push({ id: 's' + ++counter, text, pid, round: g.round, seen: new Set(), used: false });
          return ctx.broadcast();
        }
        if (type === 'reroll') {
          if (g.phase !== 'make') return { error: 'Not now' };
          if (g.rerolled.has(pid)) return { error: 'Only one shuffle per shirt' };
          if (made(pid) >= perPlayer) return { error: 'You already made your shirt' };
          if (!reroll(pid)) return { error: 'No spare options left' };
          g.rerolled.add(pid);
          return ctx.broadcast();
        }
        if (type === 'shirt') {
          if (g.phase !== 'make') return { error: 'Shirt making is over' };
          if (made(pid) >= perPlayer) return { error: 'You already made your shirts' };
          const o = g.offers.get(pid);
          if (!o || !o.slogans.includes(data.slogan)) return { error: 'Pick a slogan' };
          if (o.drawings.length && !o.drawings.includes(data.drawing)) return { error: 'Pick a picture' };
          const color = SHIRT_COLORS.includes(data.color) ? data.color : SHIRT_COLORS[0];
          makeShirt(pid, o.drawings.length ? data.drawing : null, data.slogan, color, false);
          if (ctx.pids.every(p => made(p) >= perPlayer)) endMake(); else ctx.broadcast();
          return;
        }
        if (type === 'vote') {
          if (g.phase !== 'vote') return { error: 'Voting is closed' };
          if (g.votes.has(pid)) return { error: 'Already voted' };
          const side = Number(data.side);
          if (side !== 0 && side !== 1) return { error: 'Pick a shirt' };
          g.votes.set(pid, side);
          if (g.votes.size >= voters().length) resolveMatch(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
