// Squiggle Struggle: every round, everyone gets the SAME random squiggle (a few freeform abstract lines locked
// onto the canvas). Turn it into anything you like: there's no theme. Then all drawings hang in the gallery
// (anonymous) and everybody votes for the best drawing (not their own).
// +100 per vote, the round's top drawing +200. 3 rounds.
const { shuffle, timing, ranked } = require('./util');

// ---- random squiggles: freeform, hand-drawn-looking strokes inside the 480 x 360 canvas ----
const rnd = (a, b) => a + Math.random() * (b - a);
const clampPt = ([x, y]) => [Math.round(Math.max(40, Math.min(440, x)) * 10) / 10, Math.round(Math.max(35, Math.min(325, y)) * 10) / 10];
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from)); // shortest signed angle
// A wandering pen: the bend keeps drifting at random (and keeps getting pulled back toward straight, so it never
// settles into a circle or spiral), the pace wobbles, and now and then the pen kinks a little. Near the edges it
// steers back toward the middle.
function wander(steps, start) {
  let [x, y] = start || [rnd(120, 360), rnd(95, 265)];
  let h = rnd(0, Math.PI * 2), bend = rnd(-0.09, 0.09), wound = 0;
  const pts = [clampPt([x, y])];
  for (let i = 0; i < steps; i++) {
    bend = bend * 0.9 + rnd(-0.04, 0.04);
    if (Math.abs(wound) > 3.2) bend -= Math.sign(wound) * 0.03; // curled most of a turn one way: unwind (no spirals)
    if (Math.random() < 0.05) bend += rnd(-0.3, 0.3); // a little kink
    h += bend;
    wound += bend;
    if (x < 80 || x > 400 || y < 70 || y > 290) h += turnTo(h, Math.atan2(180 - y, 240 - x)) * 0.18;
    const step = rnd(6.5, 11);
    x += Math.cos(h) * step; y += Math.sin(h) * step;
    pts.push(clampPt([x, y]));
  }
  return pts;
}
// one long line, two medium ones, or a few short ones; sometimes a couple of blobs on the side
function makeSquiggle() {
  const r = Math.random();
  const lines = r < 0.45 ? [wander(Math.round(rnd(48, 72)))]
    : r < 0.8 ? [wander(Math.round(rnd(30, 48))), wander(Math.round(rnd(24, 44)))]
      : [wander(Math.round(rnd(18, 30))), wander(Math.round(rnd(16, 30))), wander(Math.round(rnd(14, 26)))];
  const out = lines.map(pts => ({ color: '#111111', size: Math.round(rnd(6, 10)), pts }));
  if (Math.random() < 0.18) for (let i = Math.random() < 0.5 ? 1 : 2; i > 0; i--) out.push({ color: '#111111', size: Math.round(rnd(16, 28)), pts: [clampPt([rnd(70, 410), rnd(60, 300)])] });
  return out;
}

module.exports = {
  id: 'squiggle', name: 'Squiggle Struggle', emoji: '〰️',
  tagline: 'Everyone gets the same weird squiggle. Finish the drawing. Best one wins',
  minPlayers: 2, maxPlayers: 16,
  makeSquiggle,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 14, rounds: 3, draw: 80, vote: 25, result: 10, perVote: 100, top: 200 };
    const g = { round: 0, squiggle: [], drawings: new Map(), order: [], votes: new Map(), result: null,
      scores: ctx.carried(), gained: new Map(), best: null };
    const add = (pid, pts) => { g.scores.set(pid, g.scores.get(pid) + pts); g.gained.set(pid, (g.gained.get(pid) || 0) + pts); };

    function startRound() {
      g.round++;
      g.squiggle = makeSquiggle();
      g.drawings = new Map(); g.votes = new Map(); g.result = null; g.gained = new Map(); g.order = [];
      ctx.phase(g, 'draw', S.draw, startVote, 2);
    }
    const voters = () => ctx.pids.filter(p => g.order.some(q => q !== p)); // anyone with something to vote for
    function startVote() {
      g.order = shuffle([...g.drawings.keys()]);
      if (!g.order.length || n < 2 || !voters().length) return finish();
      ctx.phase(g, 'vote', S.vote, finish);
    }
    function finish() {
      const tally = new Map(g.order.map(p => [p, 0]));
      g.votes.forEach(i => { const p = g.order[i]; tally.set(p, tally.get(p) + 1); });
      const top = Math.max(0, ...tally.values());
      const rows = g.order.map((p, i) => ({ pid: p, i, votes: tally.get(p), top: top > 0 && tally.get(p) === top }));
      // Evil: a drawing with ZERO votes gets torn up (−150) and the top artist steals 50 from each of those losers
      rows.forEach(r => { r.pts = r.votes * S.perVote + (r.top ? S.top : 0); if (ctx.evil && !r.votes && rows.length > 1) r.pts = -150; });
      if (ctx.evil) rows.filter(r => r.top).forEach(t => rows.filter(r => !r.votes && rows.length > 1).forEach(l => { l.pts -= 50; t.pts += 50; }));
      rows.forEach(r => add(r.pid, r.pts));
      rows.filter(r => r.top).forEach(r => { if (!g.best || r.votes > g.best.votes) g.best = { pid: r.pid, img: g.drawings.get(r.pid), votes: r.votes }; });
      g.result = rows.map(({ pid, ...r }) => ({ ...ctx.who(pid), ...r, img: '/img/' + g.drawings.get(pid) }));
      ctx.phase(g, 'result', S.result, () => (g.round >= S.rounds ? ctx.gameOver(g, 35) : startRound()));
    }

    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, squiggle: g.squiggle,
      gallery: g.phase === 'vote' ? g.order.map((p, i) => ({ i, img: '/img/' + g.drawings.get(p) })) : [],
      result: g.phase === 'result' ? g.result : null,
      best: g.phase === 'over' && g.best ? { ...ctx.who(g.best.pid), img: '/img/' + g.best.img, votes: g.best.votes } : null,
      scoreboard: ['result', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
    });
    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({ ...common(),
        players: g.phase === 'draw' ? ctx.pids.map(p => ({ ...ctx.who(p), done: g.drawings.has(p) }))
          : g.phase === 'vote' ? voters().map(p => ({ ...ctx.who(p), done: g.votes.has(p) })) : [] }),
      playerView(pid) {
        return { ...common(), drew: g.drawings.has(pid), myIndex: g.order.indexOf(pid), myVote: g.votes.has(pid) ? g.votes.get(pid) : null,
          gained: g.gained.get(pid) || 0, score: g.scores.get(pid), rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (type === 'drawing') {
          if (g.phase !== 'draw' || Number(data.round) !== g.round) return { error: 'Time is up!' };
          if (g.drawings.has(pid)) return { error: 'Already sent' };
          const file = ctx.saveImage(data.img);
          if (!file) return { error: 'Could not save that drawing' };
          g.drawings.set(pid, file);
          if (ctx.pids.every(p => g.drawings.has(p))) startVote(); else ctx.broadcast();
          return;
        }
        if (type === 'vote') {
          if (g.phase !== 'vote') return { error: 'Voting is closed' };
          if (g.votes.has(pid)) return { error: 'Already voted' };
          const i = Number(data.i);
          if (!Number.isInteger(i) || !g.order[i]) return { error: 'Pick a drawing' };
          if (g.order[i] === pid) return { error: 'Nice try. Not your own 😏' };
          g.votes.set(pid, i);
          if (voters().every(p => g.votes.has(p))) finish(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
