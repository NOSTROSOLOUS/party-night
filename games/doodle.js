// Doodle Dash: classic draw-and-guess. One player types what they're about to draw (🎲 suggests something if
// they're stuck; a random word if the timer runs out) and draws it on their phone; every stroke shows up
// live on the TV (and the other phones) while everyone else races to type the answer. Letters get revealed as hints
// along the way. Faster guesses score more, and the artist scores for everyone who gets it.
const WORDS = require('../doodlewords');
const { shuffle, timing, clean, picker, ranked } = require('./util');
const fuzzy = require('./fuzzy');
const nextWord = picker(WORDS);
const COLOR = /^#[0-9a-f]{6}$/i;

module.exports = {
  id: 'doodle', name: 'Doodle Dash', emoji: '🖍️',
  tagline: 'One player draws live on the TV, everyone else races to guess it',
  minPlayers: 3, maxPlayers: 16,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 15, rounds: n <= 5 ? 2 : 1, pick: 25, draw: n <= 8 ? 80 : 70, reveal: 7, standings: 8,
      hints: [0.4, 0.65, 0.85], base: 100, speed: 200, first: 50, perSolver: 60, allBonus: 50,
      feed: 8, minGap: 500, maxPoints: 40000 };
    const g = { round: 0, order: [], t: -1, drawer: null, choices: [], word: null, turnId: 0, ink: [], points: 0,
      revealed: new Set(), hintOrder: [], hintTimers: [], solved: new Map(), feed: [], closeCount: 0,
      lastGuess: new Map(), drawerPts: 0, scores: ctx.carried() };
    const add = (pid, pts) => g.scores.set(pid, g.scores.get(pid) + pts);
    let soon = null; // throttle broadcasts while people spam wrong guesses
    const soonBroadcast = () => { if (!soon) soon = ctx.after(0.25, () => { soon = null; ctx.broadcast(); }); };
    const alnum = ch => /[a-z0-9]/i.test(ch || '');

    function startRound() {
      g.round++;
      g.order = shuffle([...ctx.pids]);
      g.t = -1;
      nextTurn();
    }
    function nextTurn() {
      g.t++;
      if (g.t >= g.order.length) {
        if (g.round >= S.rounds) return ctx.gameOver(g, 40);
        return ctx.phase(g, 'standings', S.standings, startRound);
      }
      g.drawer = g.order[g.t];
      g.word = null;
      g.custom = false;
      ctx.phase(g, 'pick', S.pick, () => choose(nextWord())); // nothing typed in time: a random word
    }
    // what the artist typed: letters, numbers, spaces, ' and - only, with at least 2 letters/numbers
    const typed = raw => {
      const w = clean(String(raw || '').replace(/[^\p{L}\p{N}' -]/gu, ''), 30).replace(/^[-' ]+|[-' ]+$/g, '');
      return [...w].filter(alnum).length >= 2 ? w : null;
    };
    function choose(word) {
      g.word = word;
      g.turnId++;
      g.ink = []; g.points = 0;
      g.revealed = new Set();
      g.hintOrder = shuffle([...word].map((ch, i) => (alnum(ch) ? i : -1)).filter(i => i >= 0));
      g.solved = new Map(); g.feed = []; g.closeCount = 0; g.lastGuess = new Map();
      ctx.stream({ turn: g.turnId, from: 0, ops: [], reset: true });
      ctx.phase(g, 'draw', S.draw, endTurn);
      g.hintTimers = ctx.evil ? [] : S.hints.map(f => ctx.after(S.draw * f, hint)); // Evil: no letter hints
    }
    // each hint shows a few more letters, but never more than half the word
    function hint() {
      if (g.phase !== 'draw') return;
      const letters = g.hintOrder.length, cap = Math.floor(letters / 2);
      const count = Math.max(1, Math.round(letters / 7));
      for (let i = 0; i < count && g.revealed.size < cap; i++) g.revealed.add(g.hintOrder[g.revealed.size]);
      ctx.broadcast();
    }
    function endTurn() {
      g.hintTimers.forEach(t => ctx.cancel(t)); g.hintTimers = [];
      g.drawerPts = g.solved.size * S.perSolver + (g.solved.size && g.solved.size >= n - 1 ? S.allBonus : 0);
      if (ctx.evil && !g.solved.size && n > 1) g.drawerPts = -200; // Evil: nobody got it? The artist pays.
      add(g.drawer, g.drawerPts);
      ctx.phase(g, 'reveal', S.reveal, nextTurn);
    }

    // "_ _ _ _   _ _ _" with any revealed letters filled in, one entry per word
    const pattern = () => {
      if (!g.word) return [];
      const all = g.phase === 'reveal';
      let i = 0;
      return g.word.split(' ').map(w => {
        const out = [...w].map(ch => { const k = i++; return alnum(ch) ? (all || g.revealed.has(k) ? ch.toUpperCase() : '_') : ch; }).join(' ');
        i++; // the space
        return out;
      });
    };
    const lengths = () => (g.word ? g.word.split(' ').map(w => [...w].filter(alnum).length) : []);

    // pen strokes from the artist's phone: checked, kept for screens that reconnect, and streamed to everyone
    function cleanOps(raw) {
      const out = [];
      const pt = p => (Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
        ? [Math.max(-20, Math.min(500, Math.round(p[0] * 10) / 10)), Math.max(-20, Math.min(380, Math.round(p[1] * 10) / 10))] : null);
      const pts = list => (Array.isArray(list) ? list.slice(0, 400).map(pt).filter(Boolean) : []);
      for (const o of (Array.isArray(raw) ? raw.slice(0, 200) : [])) {
        if (!o || typeof o !== 'object') continue;
        if (o.t === 's') {
          const p = pts(o.p), w = Number(o.w);
          if (!p.length || !COLOR.test(o.c) || !(w >= 1 && w <= 40)) continue;
          out.push({ t: 's', c: o.c, w, e: !!o.e, p });
        } else if (o.t === 'p') {
          const p = pts(o.p);
          if (p.length) out.push({ t: 'p', p });
        } else if (o.t === 'f') {
          const p = pt([o.x, o.y]);
          if (p && COLOR.test(o.c)) out.push({ t: 'f', x: p[0], y: p[1], c: o.c });
        } else if (o.t === 'u' || o.t === 'c') out.push({ t: o.t });
      }
      return out;
    }

    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, turnNo: g.t + 1, turns: g.order.length, turnId: g.turnId,
      drawer: g.drawer ? ctx.who(g.drawer) : null,
      pattern: ['draw', 'reveal'].includes(g.phase) ? pattern() : [],
      lengths: ['draw', 'reveal'].includes(g.phase) ? lengths() : [],
      hints: g.revealed.size,
      solvers: ['draw', 'reveal'].includes(g.phase) ? [...g.solved.entries()].map(([p, pts]) => ({ ...ctx.who(p), pts })) : [],
      feed: g.phase === 'draw' ? g.feed : [], closeCount: g.closeCount,
      word: g.phase === 'reveal' ? g.word : null,
      drawerPts: g.phase === 'reveal' ? g.drawerPts : null,
      guessers: n - 1,
      scoreboard: ['reveal', 'standings', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => common(),
      playerView(pid) {
        const drawing = pid === g.drawer;
        return {
          ...common(),
          isDrawer: drawing,
          myWord: drawing && g.phase === 'draw' ? g.word : null,
          solved: g.solved.has(pid) ? g.solved.get(pid) : null,
          score: g.scores.get(pid),
          rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1,
        };
      },
      streamSync: () => (['draw', 'reveal'].includes(g.phase) ? { turn: g.turnId, from: 0, ops: g.ink, reset: true } : null),
      action(pid, type, data) {
        if (type === 'idea') return pid === g.drawer && g.phase === 'pick' ? { ok: true, text: nextWord() } : { error: 'Not your turn' };
        if (type === 'choose') {
          if (g.phase !== 'pick' || pid !== g.drawer) return { error: 'Not your turn to pick' };
          const w = typed(data.text);
          if (!w) return { error: 'Type what you\'re going to draw (at least 2 letters)' };
          g.custom = true;
          return choose(w);
        }
        if (type === 'ink') {
          if (g.phase !== 'draw' || pid !== g.drawer || Number(data.turn) !== g.turnId) return { error: 'Not drawing now' };
          const ops = cleanOps(data.ops);
          const pts = ops.reduce((s, o) => s + (o.p ? o.p.length : 1), 0);
          if (!ops.length || g.points + pts > S.maxPoints) return { ok: true, n: g.ink.length };
          g.points += pts;
          const from = g.ink.length;
          g.ink.push(...ops);
          ctx.stream({ turn: g.turnId, from, ops });
          return { ok: true, n: g.ink.length };
        }
        if (type === 'guess') {
          if (g.phase !== 'draw') return { error: 'Too late!' };
          if (pid === g.drawer) return { error: "You're the one drawing!" };
          if (g.solved.has(pid)) return { error: 'You already got it' };
          const now = Date.now();
          if (now - (g.lastGuess.get(pid) || 0) < S.minGap) return { error: 'Slow down!' };
          g.lastGuess.set(pid, now);
          const text = clean(data.text, 50);
          if (!text) return { error: 'Type a guess' };
          const r = fuzzy.check(text, g.word);
          if (r.ok) {
            const left = g.total ? Math.max(0, Math.min(1, (g.deadline - now) / (g.total * 1000))) : 0;
            const pts = S.base + Math.round(S.speed * left) + (g.solved.size === 0 ? S.first : 0);
            g.solved.set(pid, pts);
            add(pid, pts);
            if (g.solved.size >= n - 1) endTurn(); else ctx.broadcast();
            return { ok: true, correct: true, pts, typo: !r.exact };
          }
          // wrong guesses pop up on the TV for laughs; near misses and guesses containing part of the answer
          // ("paper" for "Toilet paper") stay secret so they don't give it away ("someone is close…")
          const gn = fuzzy.norm(text);
          const partial = g.word.split(/[\s-]+/).map(w => fuzzy.norm(w)).some(w => w.length >= 3 && gn.includes(w));
          if (r.close || partial) { g.closeCount++; soonBroadcast(); return { ok: true, correct: false, close: true }; }
          else { g.feed.push({ name: ctx.name(pid), color: ctx.color(pid), text }); g.feed = g.feed.slice(-S.feed); }
          soonBroadcast();
          return { ok: true, correct: false, close: r.close };
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
