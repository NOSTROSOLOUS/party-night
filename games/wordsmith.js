// Wordsmith: a classic crossword tile game.
// 15x15 board, 100 tiles, 7-tile racks, premium squares, 50-point bonus for using all 7 tiles,
// swaps, passes, end-of-game rack penalties, and the game ends after 6 scoreless turns in a row.
// There is no dictionary: after every play, the other players may vote it invalid (majority rules).
// Each play is judged exactly once. With more than 4 players, people are split into up to 4 teams.
const { shuffle, timing } = require('./util');

// Word list used to fact-check "invalid" votes: if a majority votes a play out but every word is in this
// list, the dictionary overrules them. words.txt (ENABLE list, public domain) sits in the game folder.
// Without the file, voting alone decides.
const { DICT } = require('./dictionary');

const SIZE = 15, CENTER = 7, RACK = 7, BINGO = 50;
const TEAM_LABELS = ['Red', 'Blue', 'Green', 'Gold'];
const TEAM_COLORS = ['#ff4d6d', '#4cc9f0', '#3ddc97', '#ffcc00'];
const DIST = 'A9 B2 C2 D4 E12 F2 G3 H2 I9 J1 K1 L4 M2 N6 O8 P2 Q1 R6 S4 T6 U4 V2 W2 X1 Y2 Z1 _2';
const VALUES = { A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3,
  Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10, _: 0 };

// Premium squares (our own layout, 8-way symmetric). TW/DW = triple/double word, TL/DL = triple/double letter.
const PREMIUM = (() => {
  const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(''));
  const sym = (r, c) => {
    const out = [];
    for (const x of [r, SIZE - 1 - r]) for (const y of [c, SIZE - 1 - c]) out.push([x, y], [y, x]);
    return out;
  };
  const put = (type, cells) => cells.forEach(([r, c]) => sym(r, c).forEach(([x, y]) => { if (!grid[x][y]) grid[x][y] = type; }));
  grid[CENTER][CENTER] = 'ST'; // start square, doubles the first word
  put('TW', [[0, 4]]);
  put('DW', [[1, 1], [2, 6], [4, 4]]);
  put('TL', [[3, 7], [2, 3], [5, 5]]);
  put('DL', [[0, 7], [1, 4], [4, 6], [3, 0]]);
  return grid;
})();

module.exports = {
  id: 'wordsmith', name: 'Wordsmith', emoji: '🔤',
  tagline: 'Classic crossword tile game. 2–4 players, or teams for bigger groups',
  minPlayers: 2, maxPlayers: 16,
  PREMIUM,
  dictionarySize: DICT ? DICT.size : 0,
  create(ctx) {
    // Evil: crying wolf costs 15, and a play that gets voted out costs the team the points it tried to score
    const S = { intro: 12, teams: 60, turn: 150, challenge: 20, verdict: 4, wrongVote: ctx.evil ? 15 : 5 };
    let tileId = 0;
    const bag = shuffle(DIST.split(' ').flatMap(s => {
      const letter = s[0], count = Number(s.slice(1));
      return Array.from({ length: count }, () => ({ id: ++tileId, letter: letter === '_' ? '' : letter, value: VALUES[letter] }));
    }));

    // Teams are picked by the players on their phones after the intro (see formTeams).
    let teams = [];
    const teamOf = new Map();
    const pick = { choice: new Map(), ready: new Set() };
    const solo = t => t.pids.length === 1;
    const teamName = t => (solo(t) ? ctx.name(t.pids[0]) : `${t.label} team`);
    const teamColor = t => t.color;
    const draw = t => { while (t.rack.length < RACK && bag.length) t.rack.push(bag.pop()); };

    // Turn the picks into teams. Nobody picked → old default (everyone solo for 2–4 players,
    // otherwise dealt into 4 teams). Unpicked players join the smallest team; a single team is split.
    function formTeams() {
      if (teams.length) return;
      let groups = TEAM_LABELS.map(() => []);
      const unpicked = [];
      for (const pid of ctx.pids) {
        const c = pick.choice.get(pid);
        if (c == null) unpicked.push(pid); else groups[c].push(pid);
      }
      if (!pick.choice.size) {
        const order = shuffle([...ctx.pids]);
        const n = Math.min(4, order.length);
        groups = TEAM_LABELS.map(() => []);
        order.forEach((pid, i) => groups[i % n].push(pid));
      } else {
        for (const pid of shuffle(unpicked)) {
          const used = groups.map((m, i) => i).filter(i => groups[i].length);
          const target = used.sort((a, b) => groups[a].length - groups[b].length)[0];
          groups[target].push(pid);
        }
        const used = groups.filter(m => m.length);
        if (used.length === 1) { // everyone on one team: split it in two
          const all = shuffle(used[0].slice());
          const i = groups.indexOf(used[0]);
          const j = i === 0 ? 1 : 0;
          groups[i] = all.slice(0, Math.ceil(all.length / 2));
          groups[j] = all.slice(Math.ceil(all.length / 2));
        }
      }
      teams = shuffle(groups.map((pids, i) => ({ pids, label: TEAM_LABELS[i], color: TEAM_COLORS[i], rack: [], score: 0 }))
        .filter(t => t.pids.length));
      teams.forEach((t, i) => t.pids.forEach(pid => teamOf.set(pid, i)));
      teams.forEach(draw);
      g.turn = 0;
      startTurn();
    }
    function pickReady() {
      const used = new Set(pick.choice.values());
      return ctx.pids.every(p => pick.ready.has(p)) && used.size >= 2;
    }

    const g = {
      board: Array.from({ length: SIZE }, () => Array(SIZE).fill(null)),
      turn: 0, turnNo: 0, scoreless: 0, pending: null, votes: new Map(), verdict: null, last: null, final: null,
    };

    function startTurn() {
      g.turnNo++;
      g.pending = null;
      g.votes = new Map();
      ctx.phase(g, 'turn', S.turn, () => {
        g.last = { type: 'timeout', team: g.turn };
        scoreless();
      });
    }
    function nextTurn() { g.turn = (g.turn + 1) % teams.length; startTurn(); }
    function scoreless() {
      g.scoreless++;
      if (g.scoreless >= 6) return finish(null);
      nextTurn();
    }

    // ---- placement rules and scoring ----
    function wordThrough(grid, r, c, dr, dc, isNew) {
      while (r - dr >= 0 && c - dc >= 0 && grid[r - dr][c - dc]) { r -= dr; c -= dc; }
      const cells = [];
      while (r < SIZE && c < SIZE && grid[r][c]) { cells.push({ r, c, ...grid[r][c] }); r += dr; c += dc; }
      if (cells.length < 2) return null;
      let sum = 0, mult = 1;
      for (const cell of cells) {
        let v = cell.blank ? 0 : cell.value;
        if (isNew(cell.r, cell.c)) {
          const p = PREMIUM[cell.r][cell.c];
          if (p === 'DL') v *= 2;
          if (p === 'TL') v *= 3;
          if (p === 'DW' || p === 'ST') mult *= 2;
          if (p === 'TW') mult *= 3;
        }
        sum += v;
      }
      return { word: cells.map(x => x.letter).join(''), score: sum * mult };
    }

    function evaluate(team, input) {
      if (!Array.isArray(input) || !input.length || input.length > RACK) return { error: 'Place some tiles first' };
      const used = new Set();
      const placed = [];
      for (const t of input) {
        const tile = team.rack.find(x => x.id === t.id);
        if (!tile || used.has(t.id)) return { error: "Those tiles aren't on your rack" };
        used.add(t.id);
        const r = Number(t.r), c = Number(t.c);
        if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= SIZE || c >= SIZE) return { error: 'Off the board' };
        if (g.board[r][c]) return { error: 'That square is already taken' };
        let letter = tile.letter;
        if (!letter) {
          letter = String(t.letter || '').toUpperCase();
          if (!/^[A-Z]$/.test(letter)) return { error: 'Choose a letter for your blank tile' };
        }
        placed.push({ tile, r, c, letter, blank: !tile.letter, value: tile.value });
      }
      const keys = new Set(placed.map(p => p.r * SIZE + p.c));
      if (keys.size !== placed.length) return { error: 'Two tiles on one square' };
      const rows = new Set(placed.map(p => p.r)), cols = new Set(placed.map(p => p.c));
      if (rows.size > 1 && cols.size > 1) return { error: 'All tiles must be in one row or one column' };

      const grid = g.board.map(row => row.slice());
      placed.forEach(p => { grid[p.r][p.c] = { letter: p.letter, value: p.value, blank: p.blank }; });
      const horizontal = rows.size === 1;
      const line = placed.map(p => (horizontal ? p.c : p.r));
      const fixed = horizontal ? placed[0].r : placed[0].c;
      for (let i = Math.min(...line); i <= Math.max(...line); i++) {
        if (!(horizontal ? grid[fixed][i] : grid[i][fixed])) return { error: 'Your tiles must form one connected line (no gaps)' };
      }
      const boardEmpty = g.board.every(row => row.every(x => !x));
      if (boardEmpty) {
        if (!keys.has(CENTER * SIZE + CENTER)) return { error: 'The first word must cover the center ★ square' };
        if (placed.length < 2) return { error: 'The first word needs at least 2 letters' };
      } else {
        const touches = placed.some(p => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => {
          const r = p.r + dr, c = p.c + dc;
          return r >= 0 && c >= 0 && r < SIZE && c < SIZE && g.board[r][c];
        }));
        if (!touches) return { error: 'Your word must connect to tiles already on the board' };
      }
      const isNew = (r, c) => keys.has(r * SIZE + c);
      const [dr, dc] = horizontal ? [0, 1] : [1, 0];
      const words = [];
      const main = wordThrough(grid, placed[0].r, placed[0].c, dr, dc, isNew);
      if (main) words.push(main);
      for (const p of placed) {
        const cross = wordThrough(grid, p.r, p.c, dc, dr, isNew);
        if (cross) words.push(cross);
      }
      if (!words.length) return { error: 'That doesn\'t make a word of 2+ letters' };
      const bingo = placed.length === RACK;
      const score = words.reduce((s, w) => s + w.score, 0) + (bingo ? BINGO : 0);
      return { placed, words, score, bingo };
    }

    // ---- challenge vote ----
    const eligible = () => (g.pending ? ctx.pids.filter(p => teamOf.get(p) !== g.pending.team) : []);
    function resolve() {
      const p = g.pending;
      const voters = eligible();
      const against = [...g.votes.values()].filter(Boolean).length;
      const team = teams[p.team];
      const votedOut = against > voters.length / 2;
      const missing = DICT ? p.words.map(w => w.word).filter(w => !DICT.has(w.toLowerCase())) : null;
      const real = !!DICT && missing.length === 0;
      const overruled = votedOut && real; // every word is real: the vote doesn't stand
      // crying wolf: everyone who voted "invalid" on a play the dictionary confirms loses points (their team does)
      const penalized = real ? [...g.votes.entries()].filter(([, inv]) => inv).map(([pid]) => pid) : [];
      penalized.forEach(pid => { teams[teamOf.get(pid)].score -= S.wrongVote; });
      if (votedOut && !overruled) {
        team.rack.push(...p.placed.map(x => x.tile));
        if (ctx.evil) team.score -= p.score;
        g.verdict = { ok: false, against, voters: voters.length, words: p.words.map(w => w.word), missing, lost: ctx.evil ? p.score : 0 };
        g.last = { type: 'invalid', team: p.team, words: p.words };
        g.scoreless++;
      } else {
        p.placed.forEach(x => { g.board[x.r][x.c] = { letter: x.letter, value: x.value, blank: x.blank, team: p.team }; });
        team.score += p.score;
        draw(team);
        g.scoreless = 0;
        g.verdict = { ok: true, overruled, against, voters: voters.length, words: p.words.map(w => w.word), score: p.score,
          penalized: penalized.map(ctx.who), penalty: S.wrongVote };
        g.last = { type: 'play', team: p.team, words: p.words, score: p.score, bingo: p.bingo };
      }
      ctx.phase(g, 'verdict', S.verdict, () => {
        if (g.verdict.ok && !team.rack.length && !bag.length) return finish(team);
        if (!g.verdict.ok && g.scoreless >= 6) return finish(null);
        nextTurn();
      });
    }

    function finish(outTeam) {
      const left = teams.map(t => t.rack.reduce((s, x) => s + x.value, 0));
      const changes = teams.map((t, i) => {
        let delta = -left[i];
        if (t === outTeam) delta = left.reduce((a, b) => a + b, 0);
        t.score += delta;
        return { team: i, delta, left: t.rack.map(x => x.letter || '?').join('') };
      });
      g.pending = null;
      g.final = { out: outTeam ? teams.indexOf(outTeam) : null, changes };
      ctx.gameOver(g, 45);
    }

    // ---- views ----
    const boardView = () => g.board.map(row => row.map(c => (c ? { l: c.letter, v: c.blank ? 0 : c.value, b: c.blank } : null)));
    const teamsView = () => teams.map((t, i) => ({
      name: teamName(t), color: teamColor(t), score: t.score, tiles: t.rack.length,
      members: t.pids.map(ctx.who), active: i === g.turn,
    }));
    const pendingView = () => g.pending && {
      team: g.pending.team, score: g.pending.score, bingo: g.pending.bingo, words: g.pending.words,
      tiles: g.pending.placed.map(p => ({ r: p.r, c: p.c, l: p.letter, v: p.blank ? 0 : p.value, b: p.blank })),
    };
    const common = () => ({
      ...timing(g), board: boardView(), premium: PREMIUM, teams: teamsView(), turn: g.turn, turnNo: g.turnNo,
      bag: bag.length, pending: pendingView(), last: g.last, verdict: g.phase === 'verdict' ? g.verdict : null,
      final: g.final, scoreless: g.scoreless, teamMode: teams.some(t => t.pids.length > 1), dictionary: !!DICT,
      votes: { cast: g.votes.size, needed: eligible().length },
      pick: g.phase === 'teams' ? pickView() : null,
    });
    const pickView = () => ({
      teams: TEAM_LABELS.map((label, i) => ({
        label, color: TEAM_COLORS[i],
        members: ctx.pids.filter(p => pick.choice.get(p) === i).map(p => ({ ...ctx.who(p), ready: pick.ready.has(p) })),
      })),
      unpicked: ctx.pids.filter(p => !pick.choice.has(p)).map(ctx.who),
    });

    return {
      start() {
        ctx.phase(g, 'intro', S.intro, () => ctx.phase(g, 'teams', S.teams, formTeams));
      },
      hostView: common,
      playerView(pid) {
        const mine = teamOf.get(pid);
        const myTeam = mine == null ? null : teams[mine];
        return {
          ...common(), myTeam: mine,
          myPick: pick.choice.has(pid) ? pick.choice.get(pid) : null, ready: pick.ready.has(pid),
          rack: myTeam ? myTeam.rack.map(t => ({ id: t.id, l: t.letter, v: t.value })) : [],
          myTurn: g.phase === 'turn' && g.turn === mine,
          canVote: g.phase === 'challenge' && g.pending && g.pending.team !== mine && !g.votes.has(pid),
          voted: g.votes.has(pid),
        };
      },
      action(pid, type, data) {
        if (type === 'team' || type === 'ready') {
          if (g.phase !== 'teams') return { error: 'Teams are already set' };
          if (type === 'team') {
            const t = Number(data.team);
            if (!Number.isInteger(t) || t < 0 || t >= TEAM_LABELS.length) return { error: 'Pick a team' };
            if (pick.choice.get(pid) !== t) pick.ready.delete(pid);
            pick.choice.set(pid, t);
          } else {
            if (!pick.choice.has(pid)) return { error: 'Pick a team first' };
            pick.ready.add(pid);
          }
          if (pickReady()) { ctx.cancel(g._timer); g._timer = null; formTeams(); } else ctx.broadcast();
          return;
        }
        const mine = teamOf.get(pid), team = teams[mine];
        if (mine == null) return { error: "You're not on a team" };
        if (type === 'vote') {
          if (g.phase !== 'challenge') return { error: 'Voting is closed' };
          if (g.pending.team === mine) return { error: "You can't vote on your own play" };
          if (g.votes.has(pid)) return { error: 'You already voted' };
          g.votes.set(pid, data.invalid === true);
          if (g.votes.size >= eligible().length) resolve(); else ctx.broadcast();
          return;
        }
        if (g.phase !== 'turn' || g.turn !== mine) return { error: "It's not your turn" };
        if (Number(data.turnNo) !== g.turnNo) return { error: 'That turn already ended' };
        if (type === 'play') {
          const r = evaluate(team, data.tiles);
          if (r.error) return r;
          const ids = new Set(r.placed.map(p => p.tile.id));
          team.rack = team.rack.filter(t => !ids.has(t.id));
          g.pending = { team: mine, ...r };
          g.votes = new Map();
          ctx.phase(g, 'challenge', S.challenge, resolve);
          return;
        }
        if (type === 'swap') {
          if (bag.length < RACK) return { error: 'You can only swap while 7 or more tiles are in the bag' };
          const ids = new Set((data.ids || []).map(Number));
          const out = team.rack.filter(t => ids.has(t.id));
          if (!out.length) return { error: 'Pick tiles to swap' };
          team.rack = team.rack.filter(t => !ids.has(t.id));
          draw(team);
          bag.push(...out);
          shuffle(bag);
          g.last = { type: 'swap', team: mine, count: out.length };
          return scoreless();
        }
        if (type === 'pass') {
          g.last = { type: 'pass', team: mine };
          return scoreless();
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
