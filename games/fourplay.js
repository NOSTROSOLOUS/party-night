// Four Play: drop discs, get four in a row (across, down or diagonal) before anyone else. First to win 2 boards
// takes the match. Strictly 1 vs 1 on the classic 7x6 board.
// Playing alone (test mode) pits you against a not-very-bright robot. Everyone can trash-talk from their phone.
const { taunter } = require('./util');

const DISCS = ['#ff4d6d', '#ffcc00', '#4cc9f0', '#3ddc97'];
const TAUNTS = ['Is that your final answer? 😂', 'My grandma plays faster', 'I see EVERYTHING 👀', 'You fell right into my trap',
  'Oops, did I do that?', 'Calculated. 🧠', 'Pray. 🙏', 'Bold strategy, let\'s see if it pays off', 'Skill issue', 'GG EZ'];
const CPU = { name: 'Clanker 🤖', color: '#9a9a9a', avatar: { emoji: '🤖' } };

module.exports = {
  id: 'fourplay', name: 'Four Play', emoji: '🔴',
  tagline: 'Connect four discs in a row. First to win 2 boards takes the match',
  minPlayers: 2, maxPlayers: 2,
  create(ctx) {
    const solo = ctx.pids.length === 1;
    const seats = solo ? [ctx.pids[0], 'cpu'] : [...ctx.pids];
    const n = seats.length;
    const S = { intro: 12, turn: 20, cpuDelay: 1.3, between: 6, winsNeeded: 2, maxBoards: 5,
      cols: 7, rows: 6 };
    const g = { board: [], turn: 0, starter: 0, boardNo: 0, moves: 0, last: null, winLine: null, winner: null,
      wins: new Map(seats.map(s => [s, 0])), cpuTimer: null };
    const tt = taunter(ctx, TAUNTS);
    const who = s => (s === 'cpu' ? CPU : ctx.who(s));
    const cur = () => seats[g.turn];

    function newBoard() {
      g.boardNo++;
      g.board = Array.from({ length: S.rows }, () => Array(S.cols).fill(-1));
      g.turn = g.starter; g.starter = (g.starter + 1) % n;
      g.moves = 0; g.last = null; g.winLine = null; g.winner = null;
      startTurn();
    }
    const legal = () => [...Array(S.cols).keys()].filter(c => g.board[0][c] === -1);
    function startTurn() {
      ctx.cancel(g.cpuTimer);
      ctx.phase(g, 'turn', S.turn, () => drop(legal()[Math.floor(Math.random() * legal().length)], true));
      if (cur() === 'cpu') g.cpuTimer = ctx.after(S.cpuDelay, () => { if (g.phase === 'turn' && cur() === 'cpu') drop(cpuMove()); });
    }
    const rowFor = c => { for (let r = S.rows - 1; r >= 0; r--) if (g.board[r][c] === -1) return r; return -1; };
    // the four (or more) discs in a line through (r,c), if any
    function lineAt(board, r, c) {
      const me = board[r][c];
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const cells = [[r, c]];
        for (const s of [1, -1]) {
          let rr = r + dr * s, cc = c + dc * s;
          while (rr >= 0 && rr < S.rows && cc >= 0 && cc < S.cols && board[rr][cc] === me) { cells.push([rr, cc]); rr += dr * s; cc += dc * s; }
        }
        if (cells.length >= 4) return cells;
      }
      return null;
    }
    function drop(c, panic = false) {
      if (g.phase !== 'turn') return;
      const r = rowFor(c);
      if (r < 0) return;
      g.board[r][c] = g.turn;
      g.moves++;
      g.last = { r, c, panic, by: g.turn };
      const line = lineAt(g.board, r, c);
      if (line) { g.winLine = line; g.winner = g.turn; g.wins.set(cur(), g.wins.get(cur()) + 1); return endBoard(); }
      if (ctx.evil && g.moves % 4 === 0 && explode()) return;
      if (!legal().length) { g.winner = -1; return endBoard(); }
      g.turn = (g.turn + 1) % n;
      startTurn();
    }
    // Evil: every 4th disc, a random disc on the board EXPLODES and everything above it falls down.
    // If the falling discs make four in a row, that player wins (yes, even on someone else's turn).
    function explode() {
      const filled = [];
      for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) if (g.board[r][c] !== -1) filled.push([r, c]);
      if (filled.length < 3) return false;
      const [r0, c0] = filled[Math.floor(Math.random() * filled.length)];
      for (let r = r0; r > 0; r--) g.board[r][c0] = g.board[r - 1][c0];
      g.board[0][c0] = -1;
      g.last = { r: r0, c: c0, boom: true, by: g.turn };
      ctx.announce('💣', 'KABOOM!', `A disc in column ${c0 + 1} exploded. Everything above it falls…`);
      for (const order of [[(g.turn + 1) % n, g.turn], [g.turn]]) {
        for (const who_ of order) for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) {
          if (g.board[r][c] !== who_) continue;
          const line = lineAt(g.board, r, c);
          if (line) { g.winLine = line; g.winner = who_; g.wins.set(seats[who_], g.wins.get(seats[who_]) + 1); endBoard(); return true; }
        }
      }
      return false;
    }
    function endBoard() {
      ctx.cancel(g.cpuTimer);
      const champ = seats.find(s => g.wins.get(s) >= S.winsNeeded);
      ctx.phase(g, 'boardOver', S.between, () => (champ || g.boardNo >= S.maxBoards ? ctx.gameOver(g, 30) : newBoard()));
    }
    // the robot: win if it can, block if it must, avoid handing over a win, like the middle
    function cpuMove() {
      const me = g.turn, cols = legal();
      const test = (c, who) => { const r = rowFor(c); g.board[r][c] = who; const w = !!lineAt(g.board, r, c); g.board[r][c] = -1; return w; };
      for (const c of cols) if (test(c, me)) return c;
      for (let o = 0; o < n; o++) if (o !== me) for (const c of cols) if (test(c, o)) return c;
      const safe = cols.filter(c => {
        const r = rowFor(c); if (r === 0) return true;
        g.board[r][c] = me;
        const bad = [...Array(n).keys()].some(o => o !== me && (() => { g.board[r - 1][c] = o; const w = !!lineAt(g.board, r - 1, c); g.board[r - 1][c] = -1; return w; })());
        g.board[r][c] = -1;
        return !bad;
      });
      const pool = safe.length ? safe : cols, mid = (S.cols - 1) / 2;
      const best = Math.min(...pool.map(c => Math.abs(c - mid)));
      const near = pool.filter(c => Math.abs(c - mid) <= best + (Math.random() < 0.5 ? 1 : 0));
      return near[Math.floor(Math.random() * near.length)];
    }

    const scoreboard = () => seats.map((s, i) => ({ ...who(s), disc: DISCS[i], score: g.wins.get(s) })).sort((a, b) => b.score - a.score);
    const common = () => ({
      phase: g.phase, deadline: g.deadline, total: g.total, board: g.board, cols: S.cols, rows: S.rows, boardNo: g.boardNo,
      winsNeeded: S.winsNeeded, moves: g.moves, last: g.last, winLine: g.winLine, winner: g.winner,
      seats: seats.map((s, i) => ({ ...who(s), disc: DISCS[i], wins: g.wins.get(s), turn: g.phase === 'turn' && i === g.turn })),
      turnName: g.phase === 'turn' ? who(cur()).name : null,
      winnerName: g.winner >= 0 && g.winner != null ? who(seats[g.winner]).name : null,
      taunts: TAUNTS,
      scoreboard: g.phase === 'over' ? scoreboard() : [],
    });

    return {
      start: () => ctx.phase(g, 'intro', S.intro, newBoard),
      hostView: () => common(),
      playerView(pid) {
        const me = seats.indexOf(pid);
        const sb = scoreboard();
        return { ...common(), me, myDisc: DISCS[me], myTurn: g.phase === 'turn' && cur() === pid, legal: g.phase === 'turn' ? legal() : [],
          score: g.wins.get(pid), rank: sb.findIndex(x => x.name === ctx.name(pid)) + 1 };
      },
      action(pid, type, data) {
        if (type === 'taunt') return tt.send(pid, data.i);
        if (type === 'drop') {
          if (g.phase !== 'turn' || cur() !== pid) return { error: 'Not your turn' };
          const c = Number(data.c);
          if (!legal().includes(c)) return { error: 'That column is full' };
          drop(c);
          return;
        }
        return { error: 'Unknown action' };
      },
    };
  },
};
