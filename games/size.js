// Size Matters: a category appears ("An animal that lives in the water") and everyone types ONE real thing that
// fits. The longer the answer, the more it's worth: "humpback whale" beats "krill". Every letter = 10 points,
// the longest valid answer of the round gets a bonus. Then everyone judges: flag answers that don't fit, aren't
// real, or are padded ("a really big wet fish" is still just a fish). Majority of the other players flags it =
// it scores 0. Same answer as someone else = you split the points.
const { shuffle, timing, clean, picker, ranked } = require('./util');
const PROMPTS = require('../sizeprompts');

const nextPrompt = picker(PROMPTS);
const letters = s => (String(s).match(/\p{L}/gu) || []).length;
const key = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');

module.exports = {
  id: 'size', name: 'Size Matters', emoji: '📏',
  tagline: 'Name something that fits. The LONGEST real answer wins',
  minPlayers: 2, maxPlayers: 16,
  letters,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 15, rounds: n > 10 ? 5 : 6, write: 40, judge: 30, result: 10, maxLen: 50, perLetter: 10, longest: 150 };
    const g = { round: 0, prompt: '', answers: new Map(), flags: new Map(), doneJudging: new Set(), result: null,
      scores: ctx.carried(), gained: new Map(), best: null, order: [] };
    const add = (pid, pts) => { g.scores.set(pid, g.scores.get(pid) + pts); g.gained.set(pid, (g.gained.get(pid) || 0) + pts); };

    function startRound() {
      g.round++;
      g.prompt = nextPrompt();
      g.answers = new Map(); g.flags = new Map(); g.doneJudging = new Set(); g.result = null; g.gained = new Map();
      ctx.phase(g, 'write', S.write, startJudge, 2);
    }
    function startJudge() {
      // anonymous, longest first: each answer gets a number, nobody sees who wrote what
      g.order = shuffle([...g.answers.keys()]).sort((a, b) => letters(g.answers.get(b)) - letters(g.answers.get(a)));
      g.order.forEach(p => g.flags.set(p, new Set()));
      if (g.order.length < 1) return finishRound();
      if (n < 2) return finishRound(); // nobody to judge you in test mode
      ctx.phase(g, 'judge', S.judge, finishRound);
    }
    function finishRound() {
      const judges = p => ctx.pids.filter(q => q !== p).length;
      const rows = g.order.map(p => {
        const text = g.answers.get(p), flags = (g.flags.get(p) || new Set()).size;
        return { pid: p, text, len: letters(text), flags, ok: flags * 2 <= judges(p) || judges(p) === 0 };
      });
      // the same answer twice: they split it
      const same = new Map();
      rows.filter(r => r.ok).forEach(r => same.set(key(r.text), (same.get(key(r.text)) || 0) + 1));
      rows.forEach(r => {
        r.split = r.ok ? same.get(key(r.text)) : 1;
        r.pts = r.ok ? Math.round((r.len * S.perLetter) / r.split) : 0;
        if (ctx.evil && !r.ok) r.pts = -r.len * S.perLetter; // Evil: a flagged answer costs what it would have earned
      });
      const top = Math.max(0, ...rows.filter(r => r.ok).map(r => r.len));
      rows.forEach(r => { if (r.ok && r.len === top && top > 0) { r.longest = true; r.pts += S.longest; } });
      rows.forEach(r => add(r.pid, r.pts));
      const longest = rows.find(r => r.longest);
      if (longest && (!g.best || longest.len > g.best.len)) g.best = { pid: longest.pid, text: longest.text, len: longest.len };
      g.result = rows.map(({ pid, ...r }) => ({ ...ctx.who(pid), ...r }));
      ctx.phase(g, 'result', S.result, () => (g.round >= S.rounds ? ctx.gameOver(g, 35) : startRound()));
    }

    const entries = () => g.order.map((p, i) => ({ i, text: g.answers.get(p), len: letters(g.answers.get(p)), flags: (g.flags.get(p) || new Set()).size }));
    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, prompt: g.prompt, maxLen: S.maxLen, perLetter: S.perLetter, longestBonus: S.longest,
      entries: g.phase === 'judge' ? entries() : [],
      result: g.phase === 'result' ? g.result : null,
      best: g.phase === 'over' && g.best ? { ...ctx.who(g.best.pid), text: g.best.text, len: g.best.len } : null,
      scoreboard: ['result', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
    });
    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({ ...common(),
        players: g.phase === 'write' ? ctx.pids.map(p => ({ ...ctx.who(p), done: g.answers.has(p) }))
          : g.phase === 'judge' ? ctx.pids.map(p => ({ ...ctx.who(p), done: g.doneJudging.has(p) })) : [] }),
      playerView(pid) {
        return { ...common(), answered: g.answers.has(pid), myAnswer: g.answers.get(pid) || '', myIndex: g.order.indexOf(pid),
          myFlags: g.phase === 'judge' ? g.order.map(p => (g.flags.get(p) || new Set()).has(pid)) : [],
          doneJudging: g.doneJudging.has(pid), gained: g.gained.get(pid) || 0,
          score: g.scores.get(pid), rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (type === 'answer') {
          if (g.phase !== 'write' || Number(data.round) !== g.round) return { error: 'Too late!' };
          const text = clean(data.text, S.maxLen);
          if (!letters(text)) return { error: 'Type an answer first' };
          g.answers.set(pid, text);
          if (ctx.pids.every(p => g.answers.has(p))) startJudge(); else ctx.broadcast();
          return;
        }
        if (type === 'unlock') { // change your answer while there's still time
          if (g.phase !== 'write') return { error: 'Too late!' };
          g.answers.delete(pid);
          return ctx.broadcast();
        }
        if (type === 'flag') {
          if (g.phase !== 'judge') return { error: 'Judging is over' };
          const target = g.order[Number(data.i)];
          if (!target) return { error: 'Pick an answer' };
          if (target === pid) return { error: 'You can\'t flag your own answer' };
          const f = g.flags.get(target);
          if (data.on) f.add(pid); else f.delete(pid);
          return ctx.broadcast();
        }
        if (type === 'doneJudging') {
          if (g.phase !== 'judge') return { error: 'Judging is over' };
          g.doneJudging.add(pid);
          if (ctx.pids.every(p => g.doneJudging.has(p))) finishRound(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
