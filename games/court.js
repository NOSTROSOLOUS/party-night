// Kangaroo Court: everyone is accused of a ridiculous crime at the same time and writes their defense.
// Then each case goes to trial on the TV: the jury (everyone else) votes GUILTY or NOT GUILTY.
// Get acquitted: +200. Jurors who vote with the majority: +50. The guilty get a ridiculous sentence.
const CRIMES = require('../courtcrimes');
const { timing, clean, shuffle, ranked } = require('./util');

const SENTENCES = ['10 years of listening to a ringtone on loop', 'Community service: high-fiving every pigeon in town',
  'Must wear Crocs to every formal event for a year', 'Banned from all group chats for 6 months',
  'Sentenced to 500 hours of assembling flat-pack furniture without instructions', 'Must say "per my last email" out loud daily',
  'Exiled to the kids\' table at every holiday', 'Forced to watch every unskippable ad ever made',
  'Life in prison. The prison is a Chili\'s.', 'Has to eat cereal with a fork until further notice',
  'Must narrate their own life in third person for a week', 'Sentenced to a lifetime of 1% phone battery',
  'Must reply-all to everything forever', 'Death by a thousand LEGO bricks (barefoot)', 'Stuck on hold with customer service. Forever.'];

module.exports = {
  id: 'court', name: 'Kangaroo Court', emoji: '🦘',
  tagline: 'You\'re accused of something absurd. Talk your way out of it',
  minPlayers: 3, maxPlayers: 12,  create(ctx) {
    const n = ctx.pids.length;
    const S = { intro: 15, write: 70, trial: 18, verdict: 7, maxLen: 140, acquit: 200, juror: 50 };
    const crimes = shuffle([...CRIMES]);
    const g = { cases: shuffle([...ctx.pids]).map((pid, i) => ({ pid, crime: crimes[i % crimes.length], defense: '' })),
      idx: -1, votes: new Map(), verdict: null, scores: ctx.carried(), gained: new Map() };
    const add = (pid, pts) => { g.scores.set(pid, g.scores.get(pid) + pts); g.gained.set(pid, (g.gained.get(pid) || 0) + pts); };
    const curCase = () => g.cases[g.idx];
    const jury = () => ctx.pids.filter(p => p !== curCase().pid);

    function nextTrial() {
      g.idx++;
      if (g.idx >= g.cases.length) return ctx.gameOver(g, 35);
      g.votes = new Map(); g.verdict = null; g.gained = new Map();
      ctx.phase(g, 'trial', S.trial, verdict, 1);
      if (!jury().length) verdict();
    }
    function verdict() {
      const c = curCase(), j = jury();
      const guilty = j.filter(p => g.votes.get(p) === true).length, innocent = j.filter(p => g.votes.get(p) === false).length;
      // ties go to the defendant: innocent until proven hilarious. (Evil: the hanging judge says ties hang you.)
      const acquitted = ctx.evil ? innocent > guilty : innocent >= guilty;
      if (acquitted) add(c.pid, S.acquit);
      else if (ctx.evil) add(c.pid, -150);
      j.forEach(p => { if (g.votes.has(p) && g.votes.get(p) === !acquitted) add(p, S.juror); });
      g.verdict = { acquitted, guilty, innocent, sentence: acquitted ? '' : SENTENCES[Math.floor(Math.random() * SENTENCES.length)],
        votes: j.filter(p => g.votes.has(p)).map(p => ({ ...ctx.who(p), guilty: g.votes.get(p) })) };
      ctx.phase(g, 'verdict', S.verdict, nextTrial);
    }

    const common = () => {
      const c = curCase();
      return {
        ...timing(g), maxLen: S.maxLen, trialNo: g.idx + 1, trials: g.cases.length,
        defendant: c && ['trial', 'verdict'].includes(g.phase) ? { ...ctx.who(c.pid), crime: c.crime, defense: c.defense || '(stayed silent 🤐)' } : null,
        verdict: g.phase === 'verdict' ? g.verdict : null,
        scoreboard: ['verdict', 'over'].includes(g.phase) ? ranked(ctx, g.scores) : [],
      };
    };
    return {
      start: () => ctx.phase(g, 'intro', S.intro, () => ctx.phase(g, 'write', S.write, nextTrial, 2)),
      hostView: () => ({ ...common(),
        players: g.phase === 'write' ? ctx.pids.map(p => ({ ...ctx.who(p), done: !!g.cases.find(c => c.pid === p).defense }))
          : g.phase === 'trial' ? jury().map(p => ({ ...ctx.who(p), done: g.votes.has(p) })) : [] }),
      playerView(pid) {
        const mine = g.cases.find(c => c.pid === pid);
        return { ...common(), myCrime: mine.crime, myDefense: mine.defense, onTrial: !!curCase() && curCase().pid === pid,
          myVote: g.votes.has(pid) ? g.votes.get(pid) : null, gained: g.gained.get(pid) || 0,
          score: g.scores.get(pid), rank: ranked(ctx, g.scores).findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (type === 'defend') {
          if (g.phase !== 'write') return { error: 'Court is in session, too late' };
          const c = g.cases.find(x => x.pid === pid);
          if (c.defense) return { error: 'Already submitted' };
          const text = clean(data.text, S.maxLen);
          if (!text) return { error: 'Say something in your defense!' };
          c.defense = text;
          if (g.cases.every(x => x.defense)) nextTrial(); else ctx.broadcast();
          return;
        }
        if (type === 'vote') {
          if (g.phase !== 'trial') return { error: 'No trial right now' };
          if (pid === curCase().pid) return { error: 'You can\'t judge yourself' };
          if (g.votes.has(pid)) return { error: 'Already voted' };
          g.votes.set(pid, !!data.guilty);
          if (jury().every(p => g.votes.has(p))) verdict(); else ctx.broadcast();
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
