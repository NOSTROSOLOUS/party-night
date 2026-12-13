// Groupthink: everyone answers the same question, and the goal is to say what EVERYONE ELSE says.
// Matching answers (spelling, capitals and plurals don't matter) are grouped; you score for every other
// person who said the same thing as you, the biggest group (the Herd) gets a bonus, and if exactly one
// person ends up alone they're the Black Sheep and lose points.
const PROMPTS = require('../herdprompts');
const { timing, clean, picker, ranked } = require('./util');
const fuzzy = require('./fuzzy');
const nextPrompt = picker(PROMPTS);

module.exports = {
  id: 'herd', name: 'Groupthink', emoji: '🐑',
  tagline: 'Don\'t be original. Say what everyone else says',
  minPlayers: 3, maxPlayers: 16,
  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 15, rounds: 8, answer: 30, reveal: 10, standings: 7, maxLen: 40, perMatch: 100, herdBonus: 100, sheep: 100 };
    const g = { round: 0, prompt: '', answers: new Map(), groups: [], gained: new Map(), sheep: null, scores: ctx.carried() };
    const add = (pid, pts) => { g.scores.set(pid, g.scores.get(pid) + pts); g.gained.set(pid, (g.gained.get(pid) || 0) + pts); };

    function startRound() {
      g.round++;
      g.prompt = nextPrompt();
      g.answers = new Map(); g.groups = []; g.gained = new Map(); g.sheep = null;
      ctx.phase(g, 'answer', S.answer, reveal, 2);
    }
    // groups answers that are the same apart from spelling slips, capitals, plurals and "a/the"
    function group(answers) {
      const groups = [];
      for (const [pid, text] of answers) {
        const k = fuzzy.norm(text);
        const same = groups.find(gr => gr.keys.some(key => key === k || fuzzy.check(text, gr.label).ok || fuzzy.check(gr.label, text).ok));
        if (same) { same.pids.push(pid); same.keys.push(k); } else groups.push({ label: text, keys: [k], pids: [pid] });
      }
      return groups;
    }
    function reveal() {
      g.groups = group(g.answers);
      g.groups.forEach(gr => gr.pids.forEach(p => add(p, S.perMatch * (gr.pids.length - 1))));
      const sizes = g.groups.map(gr => gr.pids.length), top = Math.max(0, ...sizes);
      const herds = g.groups.filter(gr => gr.pids.length === top);
      // a herd needs 2+ people and has to be the single biggest group
      if (top >= 2 && herds.length === 1) { herds[0].herd = true; herds[0].pids.forEach(p => add(p, S.herdBonus)); }
      const loners = g.groups.filter(gr => gr.pids.length === 1);
      if (ctx.evil && g.groups.length > 1) {
        // Evil: EVERY loner is a black sheep, and they pay double
        loners.forEach(gr => add(gr.pids[0], -S.sheep * 2));
        if (loners.length) g.sheep = loners[0].pids[0];
      } else if (loners.length === 1 && g.groups.length > 1) { g.sheep = loners[0].pids[0]; add(g.sheep, -S.sheep); }
      ctx.phase(g, 'reveal', S.reveal, () => {
        if (g.round >= S.rounds) return ctx.gameOver(g, 40);
        if (g.round % 4 === 0) return ctx.phase(g, 'standings', S.standings, startRound);
        startRound();
      });
    }

    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, prompt: g.prompt, maxLen: S.maxLen,
      perMatch: S.perMatch, herdBonus: S.herdBonus, sheepPenalty: ctx.evil ? S.sheep * 2 : S.sheep,
      groups: g.phase === 'reveal' ? g.groups.slice().sort((a, b) => a.pids.length - b.pids.length)
        .map(gr => ({ label: gr.label, size: gr.pids.length, herd: !!gr.herd, people: gr.pids.map(ctx.who) })) : [],
      sheep: g.phase === 'reveal' && g.sheep ? ctx.who(g.sheep) : null,
      scoreboard: ['reveal', 'standings', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({ ...common(), players: ctx.pids.map(p => ({ ...ctx.who(p), done: g.answers.has(p) })) }),
      playerView(pid) {
        const mine = g.groups.find(gr => gr.pids.includes(pid));
        return {
          ...common(),
          myAnswer: g.answers.get(pid) || null,
          matched: g.phase === 'reveal' && mine ? mine.pids.length - 1 : null,
          inHerd: g.phase === 'reveal' && mine ? !!mine.herd : false,
          isSheep: g.phase === 'reveal' && (g.sheep === pid || (ctx.evil && g.groups.length > 1 && g.groups.some(gr => gr.pids.length === 1 && gr.pids[0] === pid))),
          gained: g.phase === 'reveal' ? g.gained.get(pid) || 0 : null,
          score: g.scores.get(pid),
          rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1,
        };
      },
      action(pid, type, data) {
        if (type === 'answer') {
          if (g.phase !== 'answer' || Number(data.round) !== g.round) return { error: 'Time is up' };
          if (g.answers.has(pid)) return { error: 'Already answered' };
          const text = clean(data.text, S.maxLen);
          if (!text || !fuzzy.norm(text)) return { error: 'Type an answer' };
          g.answers.set(pid, text);
          if (ctx.pids.every(p => g.answers.has(p))) reveal(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
