// Letter Rush: classic category game.
// A letter is rolled, everyone fills in a list of 12 categories with answers starting with that letter
// before the timer runs out. Matching answers cancel out. Each remaining answer scores 1 point per word
// that starts with the letter (alliteration bonus). No dictionary: players vote answers invalid
// (majority of the other players rules), and every answer is judged only once. 3 rounds, 3 lists.
const CATEGORIES = require('../categories');
const { shuffle, timing, clean, picker, ranked } = require('./util');
const { singular } = require('./dictionary');

const LETTERS = 'ABCDEFGHIJKLMNOPRSTW'.split(''); // 20-sided die: no Q, U, V, X, Y, Z
const nextCategory = picker([...new Set(CATEGORIES)]);

const norm = t => String(t || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/^(the|a|an) /, '');
// Two answers are "the same" if they match ignoring capitals, punctuation, spaces and plurals
// ("Dollar" = "dollars", "Ice cream" = "icecream", "Berries" = "berry").
const dupKey = t => norm(t).split(' ').filter(Boolean).map(singular).join('');

module.exports = {
  id: 'letterrush', name: 'Letter Rush', emoji: '🅰️',
  tagline: 'One letter, 12 categories, 3 minutes. Unique answers score',
  minPlayers: 2, maxPlayers: 16,
  create(ctx) {
    const S = { intro: 12, rounds: 3, size: 12, roll: 5, write: 180, review: 30, reveal: 5, roundEnd: 10 };
    const n = ctx.pids.length;
    const idx = new Map(ctx.pids.map((p, i) => [p, i]));
    const letters = shuffle([...LETTERS]);
    const g = { round: 0, letter: '', list: [], answers: new Map(), done: new Set(), cat: -1, entries: [],
      judged: new Map(), scores: ctx.carried(), roundScores: new Map() };

    function startRound() {
      g.round++;
      g.letter = letters[g.round - 1];
      g.list = Array.from({ length: S.size }, nextCategory);
      g.answers = new Map(ctx.pids.map(p => [p, Array(S.size).fill('')]));
      g.done = new Set();
      g.roundScores = new Map(ctx.pids.map(p => [p, 0]));
      ctx.phase(g, 'roll', S.roll, () => ctx.phase(g, 'write', S.write, startReview, 2));
    }

    function startReview() { g.cat = -1; nextCat(); }

    function nextCat() {
      g.cat++;
      if (g.cat >= S.size) return ctx.phase(g, 'roundEnd', S.roundEnd, () => (g.round >= S.rounds ? ctx.gameOver(g) : startRound()));
      const L = g.letter.toLowerCase();
      g.entries = ctx.pids.map(pid => {
        const list = g.answers.get(pid);
        const text = list[g.cat];
        const key = norm(text);
        let status = 'ok';
        if (!key) status = 'empty';
        else if (key[0] !== L) status = 'letter';
        // the same answer used for an earlier category this round only counts the first time
        else if (list.slice(0, g.cat).some(t => norm(t) && dupKey(t) === dupKey(text))) status = 'repeat';
        return { pid, text, status, dup: dupKey(text), points: 0, against: 0 };
      });
      const counts = new Map();
      g.entries.filter(e => e.status === 'ok').forEach(e => counts.set(e.dup, (counts.get(e.dup) || 0) + 1));
      g.entries.forEach(e => { if (e.status === 'ok' && counts.get(e.dup) > 1) e.status = 'dup'; });
      g.judged = new Map();
      if (g.entries.some(e => e.status === 'ok')) ctx.phase(g, 'review', S.review, reveal);
      else reveal();
    }

    function reveal() {
      const L = g.letter.toLowerCase();
      for (const e of g.entries) {
        // Evil: matching answers don't just cancel, they cost both players a point; rejected ones cost 2
        if (ctx.evil && e.status === 'dup') { e.points = -1; g.scores.set(e.pid, g.scores.get(e.pid) - 1); g.roundScores.set(e.pid, g.roundScores.get(e.pid) - 1); }
        if (e.status !== 'ok') continue;
        e.against = [...g.judged.entries()].filter(([voter, set]) => voter !== e.pid && set.has(e.pid)).length;
        if (e.against > (n - 1) / 2) {
          e.status = 'invalid';
          if (ctx.evil) { e.points = -2; g.scores.set(e.pid, g.scores.get(e.pid) - 2); g.roundScores.set(e.pid, g.roundScores.get(e.pid) - 2); }
          continue;
        }
        e.status = 'valid';
        // one point per word starting with the letter ("Peter Pan" for P = 2)
        e.points = Math.max(1, norm(e.text).split(' ').filter(w => w[0] === L).length);
        g.scores.set(e.pid, g.scores.get(e.pid) + e.points);
        g.roundScores.set(e.pid, g.roundScores.get(e.pid) + e.points);
      }
      ctx.phase(g, 'reveal', S.reveal, nextCat);
    }

    const entriesView = () => g.entries.map(e => ({
      ...ctx.who(e.pid), key: idx.get(e.pid), text: e.text, status: e.status, points: e.points, against: e.against,
    }));
    const common = () => ({
      ...timing(g), round: g.round, rounds: S.rounds, letter: g.letter, list: g.list, cat: g.cat,
      category: g.list[g.cat] || '', scoreboard: ranked(ctx, g.scores),
      roundScores: ranked(ctx, g.roundScores),
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, startRound),
      hostView: () => ({
        ...common(),
        entries: ['review', 'reveal'].includes(g.phase) ? entriesView() : [],
        players: ctx.pids.map(pid => ({
          ...ctx.who(pid),
          done: g.phase === 'write' ? g.done.has(pid) : g.judged.has(pid),
          filled: (g.answers.get(pid) || []).filter(Boolean).length,
        })),
      }),
      playerView: pid => ({
        ...common(),
        answers: g.answers.get(pid) || [],
        done: g.done.has(pid),
        judged: g.judged.has(pid),
        entries: ['review', 'reveal'].includes(g.phase) ? entriesView().filter(e => e.key !== idx.get(pid)) : [],
        mine: ['review', 'reveal'].includes(g.phase) ? entriesView().find(e => e.key === idx.get(pid)) : null,
        score: g.scores.get(pid),
      }),
      action(pid, type, data) {
        if (type === 'answers') {
          if (g.phase !== 'write') return { error: 'Time is up!' };
          if (Number(data.round) !== g.round) return { error: 'Old round' };
          const list = Array.isArray(data.answers) ? data.answers : [];
          const answers = Array.from({ length: S.size }, (_, i) => clean(list[i], 40));
          // no using the same answer twice in one list: later copies are dropped
          const seen = new Set(), dropped = [];
          answers.forEach((t, i) => {
            if (!norm(t)) return;
            const k = dupKey(t);
            if (seen.has(k)) { answers[i] = ''; dropped.push(i); } else seen.add(k);
          });
          g.answers.set(pid, answers);
          if (data.done && !g.done.has(pid)) {
            g.done.add(pid);
            if (g.done.size >= n) startReview(); else ctx.broadcast();
          }
          return { ok: true, dropped };
        }
        if (type === 'judge') {
          if (g.phase !== 'review' || Number(data.cat) !== g.cat) return { error: 'Voting for that category is closed' };
          if (g.judged.has(pid)) return { error: 'Already submitted' };
          const set = new Set();
          for (const k of data.invalid || []) {
            const target = ctx.pids[Number(k)];
            if (target && target !== pid) set.add(target);
          }
          g.judged.set(pid, set);
          if (g.judged.size >= n) reveal(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
