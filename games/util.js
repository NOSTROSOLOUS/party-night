const crypto = require('crypto');

exports.shuffle = arr => {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

exports.id = () => crypto.randomBytes(4).toString('hex');

// Timing fields every view includes; the server turns deadline into timeLeft.
exports.timing = g => ({ phase: g.phase, deadline: g.deadline, total: g.total });

exports.clean = (text, max) => String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, max);

// Picks a random item not used yet this session (resets when exhausted).
exports.picker = list => {
  const used = new Set();
  return () => {
    let pool = list.filter(x => !used.has(x));
    if (!pool.length) { used.clear(); pool = list; }
    const pick = pool[Math.floor(Math.random() * pool.length)];
    used.add(pick);
    return pick;
  };
};

// Trash talk: players tap a canned taunt, it floats up on the TV (sent as a stream event, no full redraw).
exports.taunter = (ctx, list, cooldown = 2.5) => {
  const last = new Map();
  let n = 0;
  return {
    list,
    send(pid, i) {
      const text = list[Number(i)];
      if (!text) return { error: 'Pick a taunt' };
      const now = Date.now();
      if (now - (last.get(pid) || 0) < cooldown * 1000) return { error: 'Easy there, one at a time' };
      last.set(pid, now);
      ctx.stream({ taunt: { id: ++n, ...ctx.who(pid), text } });
      return { ok: true };
    },
  };
};

exports.ranked = (ctx, scores) => ctx.pids
  .map(pid => ({ pid, ...ctx.who(pid), score: scores.get(pid) || 0 }))
  .sort((a, b) => b.score - a.score)
  .map(({ pid, ...rest }) => rest);
