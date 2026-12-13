// Scribble Chain: drawing telephone. Everyone writes a prompt, passes it on to be drawn, the drawing is
// passed on to be described, and so on. At the end every chain is replayed on the big screen. No points.
const { timing, clean, shuffle } = require('./util');
// 😈 Evil mode: tacked onto every starting prompt
const DEVIL_EDITS = [', but it\'s on fire', ', but haunted', ' in hell', ', but evil', ', with too many teeth', ', at a funeral',
  ', but it\'s a crime scene', ' who sold their soul', ', screaming', ', but cursed', ' with glowing red eyes', ', in a dumpster fire'];

module.exports = {
  id: 'scribble', name: 'Scribble Chain', emoji: '✏️',
  tagline: 'Write, draw, guess, repeat. Watch the chaos unfold',
  minPlayers: 3, maxPlayers: 16,
  create(ctx) {
    const S = { intro: 10, write: 45, draw: ctx.evil ? 50 : 90, guess: ctx.evil ? 30 : 45, grace: 3, chainIntro: 3, showText: 4, showImage: 5.5 };
    const n = ctx.pids.length;
    // An even number of steps so every chain ends on a drawing, and never more steps than players,
    // so no chain ever comes back to someone who has already seen it (odd player counts: n - 1 steps).
    const steps = Math.min(n % 2 ? n - 1 : n, 10);

    // schedule[step] maps chain index -> player. Step 0: everyone writes their own chain (chains are in a
    // random order, which is also the replay order). Every later step is a random pairing of players and
    // chains where nobody gets a chain they've worked on before, so passing never follows a fixed circle.
    const order = shuffle([...ctx.pids]);
    const schedule = [order.slice()];
    const seen = order.map(p => new Set([p]));
    for (let s = 1; s < steps; s++) {
      const row = Array(n).fill(null), holds = new Map(); // holds: player -> chain index
      const place = (c, tried) => { // augmenting path (Kuhn's algorithm) with random choices
        for (const p of shuffle([...ctx.pids])) {
          if (seen[c].has(p) || tried.has(p)) continue;
          tried.add(p);
          if (!holds.has(p) || place(holds.get(p), tried)) { row[c] = p; holds.set(p, c); return true; }
        }
        return false;
      };
      for (const c of shuffle([...Array(n).keys()])) place(c, new Set());
      row.forEach((p, c) => seen[c].add(p));
      schedule.push(row);
    }
    const chainOf = schedule.map(row => new Map(row.map((p, c) => [p, c])));

    const g = { step: -1, chains: order.map(owner => ({ owner, entries: [] })), submitted: new Set(),
      show: { chain: 0, shown: 0 } };

    const kind = step => (step === 0 ? 'write' : step % 2 ? 'draw' : 'guess');
    const chainFor = (pid, step) => chainOf[step].get(pid); // the chain this player works on

    function nextStep() {
      // anyone who didn't submit in time
      if (g.step >= 0) {
        g.chains.forEach((ch, i) => {
          if (ch.entries[g.step]) return;
          const pid = schedule[g.step][i];
          ch.entries[g.step] = kind(g.step) === 'draw' ? { type: 'draw', pid, img: null } : { type: 'text', pid, text: '(ran out of time)' };
        });
      }
      g.step++;
      g.submitted = new Set();
      if (g.step >= steps) return startReveal();
      const k = kind(g.step);
      ctx.phase(g, k, S[k], nextStep, S.grace);
    }

    function startReveal() {
      g.show = { chain: 0, shown: 0 };
      ctx.phase(g, 'reveal');
      ctx.after(S.chainIntro, revealNext);
    }
    function revealNext() {
      const ch = g.chains[g.show.chain];
      if (g.show.shown < ch.entries.length) {
        g.show.shown++;
        ctx.broadcast();
        const e = ch.entries[g.show.shown - 1];
        ctx.after(e.type === 'draw' ? S.showImage : S.showText, revealNext);
      } else if (g.show.chain + 1 < g.chains.length) {
        g.show = { chain: g.show.chain + 1, shown: 0 };
        ctx.broadcast();
        ctx.after(S.chainIntro, revealNext);
      } else {
        ctx.gameOver(g, 25);
      }
    }

    const entryView = e => ({ type: e.type, text: e.text, img: e.img ? '/img/' + e.img : null, by: ctx.who(e.pid) });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, nextStep),
      hostView: () => {
        const ch = g.chains[g.show.chain];
        return {
          ...timing(g), step: g.step, steps,
          players: ctx.pids.map(pid => ({ ...ctx.who(pid), done: g.submitted.has(pid) })),
          reveal: g.phase === 'reveal' ? {
            chain: g.show.chain, chains: n, owner: ctx.who(ch.owner), shown: g.show.shown, total: ch.entries.length,
            entries: ch.entries.slice(0, g.show.shown).map(entryView),
          } : null,
        };
      },
      playerView(pid) {
        const k = g.step >= 0 && g.step < steps ? kind(g.step) : null;
        let given = null;
        if (k && k !== 'write') {
          const prev = g.chains[chainFor(pid, g.step)].entries[g.step - 1];
          given = prev ? entryView(prev) : null;
        }
        return { ...timing(g), step: g.step, steps, given, submitted: g.submitted.has(pid) };
      },
      action(pid, type, data) {
        if (type !== 'submit') return { error: 'Unknown action' };
        const k = kind(g.step);
        if (g.phase !== k || Number(data.step) !== g.step) return { error: 'Too late — that step is over' };
        if (g.submitted.has(pid)) return { error: 'Already submitted' };
        const chain = g.chains[chainFor(pid, g.step)];
        if (k === 'draw') {
          chain.entries[g.step] = { type: 'draw', pid, img: ctx.saveImage(data.img) };
        } else {
          let text = clean(data.text, 80);
          if (!text && !data.auto) return { error: 'Type something first' };
          // Evil: the Devil secretly edits every starting prompt before it's passed on
          if (ctx.evil && k === 'write' && text) text += DEVIL_EDITS[Math.floor(Math.random() * DEVIL_EDITS.length)];
          chain.entries[g.step] = { type: 'text', pid, text: text || '(ran out of time)' };
        }
        g.submitted.add(pid);
        if (g.submitted.size >= n) nextStep(); else ctx.broadcast();
      },
    };
  },
};
