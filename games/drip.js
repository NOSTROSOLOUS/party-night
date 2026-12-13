// Drip Check: the dress-up cousin of Shirt Happens.
//  1. Draw: each round has a random model (a human, a cat on all fours, a wiener dog, a snake, an octopus, a giraffe,
//     a goldfish, a T-rex: the same for everyone). Each model has its own spot for every body part.
//     Everyone draws clothing pieces on their phone over a faint copy of it, so every piece lines up on the body.
//     Finish one piece and the next body part comes right up: draw as many as you can before time runs out (only
//     your first piece is sent automatically). Everything goes into one big random pile.
//  2. Write: everyone writes runway themes ("Court date for something you definitely did").
//  3. Dress: each player is dealt random pieces from the pile (never their own) and a few themes, and dresses
//     a model: one piece per body part (or nothing, if you dare), a theme, and a skin tone.
//  4. Runway battles: outfits face off two at a time, anonymous, winner stays on. Everyone votes.
// 2 rounds (the pile carries over and gets restocked), then the round champions meet in the Grand Final.
const { shuffle, timing, clean, ranked } = require('./util');

const SLOTS = ['hat', 'top', 'bottom', 'shoes'];
const SLOT_NAMES = { hat: 'a HAT (or anything for the head)', top: 'a TOP (shirt, jacket, dress…)', bottom: 'BOTTOMS (pants, skirt, shorts…)', shoes: 'SHOES' };
// Each model has its own body shape; the phones know where its hat / top / bottoms / shoes go (so a snake's
// "shoes" sit on its tail tip). A piece drawn for one model still fits into the matching spot on any other.
// Tones = skin / fur / scale colors to pick from.
const MODELS = {
  human: { name: 'a human', emoji: '🧍', tones: ['#f2c7a5', '#d9a07a', '#a86b4a', '#6b4330', '#8fd3ff', '#9be37a', '#c9a0ff'] },
  cat: { name: 'a cat', emoji: '🐈', tones: ['#f4a261', '#7d7d7d', '#2b2b2b', '#f5f0e6', '#d9b38c', '#a0a0c8', '#ff9ecf'] },
  dog: { name: 'a wiener dog', emoji: '🐕', tones: ['#a0522d', '#6b3e26', '#2b1d14', '#d4a373', '#f1d9a8', '#9aa0a6', '#e8e8e8'] },
  snake: { name: 'a snake', emoji: '🐍', tones: ['#5fbf4a', '#9be37a', '#e0c341', '#e05a47', '#3d7bd9', '#8b5cf6', '#3a3a3a'] },
  octopus: { name: 'an octopus', emoji: '🐙', tones: ['#ff7b8a', '#c77dff', '#ff9f43', '#4cc9f0', '#e05a47', '#80ffdb', '#ffd6a5'] },
  giraffe: { name: 'a giraffe', emoji: '🦒', tones: ['#f2c14e', '#e6a83c', '#f7d488', '#d9944a', '#c9a0ff', '#8fd3ff', '#9be37a'] },
  fish: { name: 'a goldfish', emoji: '🐟', tones: ['#ff8c1a', '#ffb000', '#ff5d3a', '#f9f871', '#f5f5f5', '#4cc9f0', '#ff8fab'] },
  trex: { name: 'a T-rex', emoji: '🦖', tones: ['#5a9e4b', '#7bbf5a', '#a3a847', '#8b6f47', '#4c8cbf', '#c0504d', '#9b6bd1'] },
};
const TONES = MODELS.human.tones;
// Built-in themes top up the pool. Tone: profane, absurd. No slurs, nothing hateful.
const FALLBACK_THEMES = ['Court date for something you definitely did', 'Your third wedding', 'Job interview at a strip club',
  'Grandma\'s funeral, but make it fashion', 'First date at a gas station', 'Escaping your own wedding', 'Running from the cops in style',
  'Church the morning after a rave', 'A pirate\'s day off', 'Meeting your ex\'s new partner', 'Dinner with the in-laws who hate you',
  'Testifying against the mob', 'The Met Gala, but you\'re broke', 'Divorce party', 'Hiding from a debt collector', 'Space prom',
  'Getting dumped at a fancy restaurant', 'The apocalypse, day 3', 'Parole hearing', 'A cult recruitment brunch',
  'Haunted Victorian ghost at the club', 'Superhero with no powers', 'Accepting an award you stole', 'Fake doctor convention',
  'Influencer who just got cancelled', 'Cowboy who\'s scared of horses', 'Villain\'s day at the spa', 'Wizard tax audit',
  'Sexy zookeeper (the animals are uncomfortable)', 'Back-alley chess hustler', 'Retired assassin at a PTA meeting'];

module.exports = {
  id: 'drip', name: 'Drip Check', emoji: '👗',
  tagline: 'Draw clothes, toss them in a pile, then dress a model from everyone else\'s junk. Runway battles!',
  minPlayers: 3, maxPlayers: 16,
  SLOTS, TONES, MODELS,
  create(ctx) {
    // draw: one long drawing phase per round; goal = how many pieces each player is asked for (more is welcome)
    const S = { intro: 15, rounds: 2, draw: [240, 150], goal: [4, 2], write: 30, dress: 90, vote: 15, result: 5, standings: 10,
      options: 3, themeOptions: 3, champBonus: 500, finalBonus: 1000 };
    const order = shuffle([...ctx.pids]);
    let counter = 0;
    const themeKey = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const g = { round: 0, final: false, items: [], themes: [], outfits: [], offers: new Map(), fallback: shuffle([...FALLBACK_THEMES]),
      models: [], model: 'human',
      next: new Map(), drew: new Map(), doneDrawing: new Set(), champs: [], scores: ctx.carried(),
      champ: null, challenger: null, queue: [], votes: new Map(), result: null, matches: 0, totalMatches: 0, streak: 0 };

    // Continue: the whole pile stays (it's reusable in Drip Check, and pieces worn least are dealt first, so
    // the new ones come up before old favorites), unused player themes stay too, and the model bag carries
    // on, so you don't see the same models again until every one has had a turn
    const prev = ctx.prev || {};
    if (prev.pool) {
      counter = prev.pool.counter;
      prev.pool.items.forEach(x => g.items.push({ ...x, round: 0, dealt: 0 }));
      prev.pool.themes.forEach(t => g.themes.push({ ...t, round: 0, dealt: 0, used: false }));
    }
    if (prev.models) g.models = prev.models.slice();
    ctx.keep('keepImages', true);
    ctx.keep('pool', () => ({ counter, items: g.items, themes: g.themes.filter(t => t.pid && !t.used) }));
    ctx.keep('models', () => g.models);
    const add = (pid, pts) => { if (g.scores.has(pid)) g.scores.set(pid, g.scores.get(pid) + pts); };
    const roundOutfits = () => g.outfits.filter(o => o.round === g.round);
    const dressed = pid => roundOutfits().some(o => o.pid === pid);
    const goal = () => S.goal[Math.min(g.round, S.goal.length) - 1];
    // which piece each player draws next: everyone cycles hat → top → bottom → shoes from a different starting point,
    // so the pile stays balanced across body parts
    const slotFor = (pid, step) => SLOTS[(order.indexOf(pid) + step + g.round) % SLOTS.length];
    const tones = () => MODELS[g.model].tones;

    function startRound() {
      g.round++;
      g.offers = new Map();
      // a different model every round (the same for everyone), drawn from a bag that refills when empty
      if (!g.models.length) g.models = shuffle(Object.keys(MODELS).filter(m => g.round === 1 || m !== g.model));
      g.model = g.models.shift();
      g.next = new Map(ctx.pids.map(p => [p, 0]));
      g.drew = new Map(ctx.pids.map(p => [p, 0]));
      g.doneDrawing = new Set();
      ctx.phase(g, 'draw', S.draw[Math.min(g.round, S.draw.length) - 1], endDraw, 2);
    }
    function endDraw() {
      ctx.phase(g, 'write', S.write, startDress, 1);
    }

    // ---- dealing: random pieces from the pile, never your own. Pieces nobody has worn yet come first, then
    //      the ones dealt to the fewest people, so players rarely end up with the same pieces ----
    function dealFrom(list, pid, k) {
      let pool = list.filter(x => x.pid !== pid);
      if (!pool.length && ctx.pids.length === 1) pool = list; // test mode: nobody else to borrow from
      // unworn first, then pieces drawn for this round's model (they fit best), then the least dealt
      const off = x => (x.model && x.model !== g.model ? 1 : 0);
      const mine = shuffle(pool).sort((a, b) => (a.worn || 0) - (b.worn || 0) || off(a) - off(b) || a.dealt - b.dealt).slice(0, k);
      mine.forEach(x => x.dealt++);
      return mine.map(x => x.id);
    }
    function newFallbackTheme() {
      while (g.fallback.length) {
        const text = g.fallback.pop();
        if (g.themes.some(t => themeKey(t.text) === themeKey(text))) continue;
        const t = { id: 't' + ++counter, text, pid: null, dealt: 0, used: false };
        g.themes.push(t);
        return t;
      }
      return null;
    }
    function startDress() {
      while (g.themes.filter(t => !t.used).length < S.themeOptions + 2 && newFallbackTheme());
      for (const pid of shuffle([...ctx.pids])) {
        const slots = {};
        SLOTS.forEach(s => { slots[s] = dealFrom(g.items.filter(x => x.slot === s), pid, S.options); });
        let themes = dealFrom(g.themes.filter(t => !t.used), pid, S.themeOptions);
        if (!themes.length) { const t = newFallbackTheme(); if (t) themes = [t.id]; }
        g.offers.set(pid, { slots, themes });
      }
      ctx.phase(g, 'dress', S.dress, endDress, 1);
    }
    function makeOutfit(pid, pick, theme, tone, auto) {
      g.outfits.push({ id: 'o' + ++counter, pid, items: pick, theme, tone, model: g.model, round: g.round, auto });
      SLOTS.forEach(s => { const it = g.items.find(x => x.id === pick[s]); if (it) it.worn = (it.worn || 0) + 1; });
      const t = g.themes.find(x => x.id === theme);
      if (t) t.used = true;
    }
    function endDress() {
      for (const pid of ctx.pids) {
        if (dressed(pid)) continue;
        const o = g.offers.get(pid);
        if (!o) continue;
        const pick = {};
        SLOTS.forEach(s => { pick[s] = o.slots[s][0] || null; });
        makeOutfit(pid, pick, o.themes[0] || null, tones()[Math.floor(Math.random() * 4)], true);
      }
      g.offers = new Map();
      const list = roundOutfits();
      if (list.length < 2) return endRound(list[0] || null);
      startBattles(list);
    }

    // ---- runway battles: winner stays on ----
    function startBattles(list) {
      g.queue = shuffle([...list]);
      g.champ = g.queue.shift();
      g.totalMatches = g.queue.length;
      g.matches = 0;
      g.streak = 0;
      nextMatch();
    }
    function nextMatch() {
      if (!g.queue.length) return g.final ? endFinal() : endRound(g.champ);
      g.challenger = g.queue.shift();
      g.votes = new Map();
      g.result = null;
      g.matches++;
      ctx.phase(g, 'vote', S.vote, resolveMatch);
    }
    function credit(o, votes) {
      add(o.pid, votes * 100);
      // the artists behind the pieces and the theme's writer share in the glory
      SLOTS.forEach(s => { const it = g.items.find(x => x.id === o.items[s]); if (it && it.pid !== o.pid) add(it.pid, votes * 25); });
      const t = g.themes.find(x => x.id === o.theme);
      if (t && t.pid && t.pid !== o.pid) add(t.pid, votes * 50);
    }
    function resolveMatch() {
      const a = [...g.votes.values()].filter(v => v === 0).length, b = [...g.votes.values()].filter(v => v === 1).length;
      credit(g.champ, a);
      credit(g.challenger, b);
      const winner = b > a ? 1 : 0; // ties: the champion stays
      // Evil: the loser's stylist pays the winner's 100, and a model nobody voted for is stripped of another 100
      if (ctx.evil && a + b > 0) {
        const win = winner ? g.challenger : g.champ, lose = winner ? g.champ : g.challenger;
        if (win.pid !== lose.pid) { add(lose.pid, -100); add(win.pid, 100); }
        if (!(winner ? a : b)) add(lose.pid, -100);
      }
      g.result = { votes: [a, b], winner };
      ctx.phase(g, 'result', S.result, () => {
        if (winner === 1) { g.champ = g.challenger; g.streak = 0; }
        g.streak++;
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

    // anonymous: no dresser, artist or writer is ever sent to a screen
    const img = id => { const it = g.items.find(x => x.id === id); return it ? '/img/' + it.img : null; };
    const outfitView = o => {
      if (!o) return null;
      const t = g.themes.find(x => x.id === o.theme), items = {};
      SLOTS.forEach(s => { items[s] = img(o.items[s]); });
      return { id: o.id, tone: o.tone, model: o.model, theme: t ? t.text : '', items };
    };
    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, final: g.final, goal: goal(),
      model: g.model, modelName: MODELS[g.model].name, modelEmoji: MODELS[g.model].emoji,
      pile: g.items.length, slotNames: SLOT_NAMES, tones: tones(),
      champ: ['vote', 'result', 'standings', 'over'].includes(g.phase) ? outfitView(g.champ) : null,
      challenger: ['vote', 'result'].includes(g.phase) ? outfitView(g.challenger) : null,
      champs: ['standings', 'over'].includes(g.phase) ? g.champs.map(outfitView) : [],
      result: g.result, match: g.matches, matches: g.totalMatches, streak: g.streak || 0,
      scoreboard: ranked(ctx, g.scores),
    });
    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({ ...common(),
        players: ctx.pids.map(pid => ({ ...ctx.who(pid), drew: g.drew.get(pid) || 0, doneDrawing: g.doneDrawing.has(pid), themes: g.themes.filter(t => t.pid === pid && t.round === g.round).length,
          dressed: dressed(pid), voted: g.votes.has(pid) })),
        votesCast: g.votes.size, votesNeeded: g.phase === 'vote' ? ctx.pids.length : 0 }),
      playerView(pid) {
        const o = g.offers.get(pid);
        return { ...common(),
          mySlot: g.phase === 'draw' ? slotFor(pid, g.next.get(pid) || 0) : null, myK: g.next.get(pid) || 0,
          myCount: g.drew.get(pid) || 0, myDone: g.doneDrawing.has(pid),
          myThemes: g.themes.filter(t => t.pid === pid && t.round === g.round).length, dressed: dressed(pid),
          offer: g.phase === 'dress' && o && !dressed(pid) ? {
            slots: Object.fromEntries(SLOTS.map(s => [s, o.slots[s].map(id => ({ id, img: img(id) }))])),
            themes: o.themes.map(id => ({ id, text: g.themes.find(t => t.id === id).text })),
          } : null,
          myVote: g.votes.has(pid) ? g.votes.get(pid) : null,
          mySide: ['vote', 'result'].includes(g.phase) && g.challenger ? [g.champ.pid === pid, g.challenger.pid === pid] : [false, false],
          myChamp: g.phase === 'standings' && g.champ ? g.champ.pid === pid : false,
          score: g.scores.get(pid), rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        // k = which piece this is (0, 1, 2…): stops a double tap or a late resend from adding the same piece twice
        const pieceCheck = () => {
          if (g.phase !== 'draw' || Number(data.round) !== g.round) return { error: 'Time is up for drawing' };
          if (Number(data.k) !== g.next.get(pid)) return { error: 'Already got that one' };
          return null;
        };
        if (type === 'drawing') {
          const bad = pieceCheck();
          if (bad) return bad;
          const file = ctx.saveImage(data.img);
          if (!file) return { error: 'Could not save that drawing' };
          g.items.push({ id: 'i' + ++counter, img: file, pid, slot: slotFor(pid, g.next.get(pid)), model: g.model, round: g.round, dealt: 0, worn: 0 });
          g.next.set(pid, g.next.get(pid) + 1);
          g.drew.set(pid, g.drew.get(pid) + 1);
          return ctx.broadcast();
        }
        if (type === 'skipPiece') { // draw a different body part instead
          const bad = pieceCheck();
          if (bad) return bad;
          g.next.set(pid, g.next.get(pid) + 1);
          return ctx.broadcast();
        }
        if (type === 'doneDrawing' || type === 'moreDrawing') {
          if (g.phase !== 'draw') return { error: 'Time is up for drawing' };
          if (type === 'moreDrawing') g.doneDrawing.delete(pid); else g.doneDrawing.add(pid);
          if (ctx.pids.every(p => g.doneDrawing.has(p))) endDraw(); else ctx.broadcast();
          return;
        }
        if (type === 'theme') {
          if (g.phase !== 'write') return { error: 'Theme time is over' };
          const text = clean(data.text, 60);
          if (!text || !themeKey(text)) return { error: 'Type a theme first' };
          if (g.themes.some(t => themeKey(t.text) === themeKey(text))) return { error: 'That theme is already in the pool' };
          g.themes.push({ id: 't' + ++counter, text, pid, round: g.round, dealt: 0, used: false });
          return ctx.broadcast();
        }
        if (type === 'outfit') {
          if (g.phase !== 'dress') return { error: 'Dressing time is over' };
          if (dressed(pid)) return { error: 'You already sent your outfit' };
          const o = g.offers.get(pid);
          if (!o) return { error: 'No pieces for you' };
          const pick = {};
          for (const s of SLOTS) {
            const id = data.items && data.items[s];
            if (id == null || id === '') { pick[s] = null; continue; }
            if (!o.slots[s].includes(id)) return { error: 'Pick from your own pieces' };
            pick[s] = id;
          }
          if (!SLOTS.some(s => pick[s])) return { error: 'Put at least one thing on them!' };
          if (o.themes.length && !o.themes.includes(data.theme)) return { error: 'Pick a theme' };
          makeOutfit(pid, pick, o.themes.length ? data.theme : null, tones().includes(data.tone) ? data.tone : tones()[0], false);
          if (ctx.pids.every(dressed)) endDress(); else ctx.broadcast();
          return;
        }
        if (type === 'vote') {
          if (g.phase !== 'vote') return { error: 'Voting is closed' };
          if (g.votes.has(pid)) return { error: 'Already voted' };
          const side = Number(data.side);
          if (side !== 0 && side !== 1) return { error: 'Pick an outfit' };
          g.votes.set(pid, side);
          if (g.votes.size >= ctx.pids.length) resolveMatch(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
