(() => {
  // the board: one cell per slot, the newest disc falls in, the winning line glows
  function boardHTML(v, clickable = false) {
    const win = new Set((v.winLine || []).map(([r, c]) => r + ',' + c));
    let cells = '';
    for (let r = 0; r < v.rows; r++) {
      for (let c = 0; c < v.cols; c++) {
        const who = v.board[r][c];
        const isLast = v.last && v.last.r === r && v.last.c === c;
        const disc = who >= 0 ? `<i class="disc ${isLast ? 'drop' : ''} ${win.has(r + ',' + c) ? 'win' : ''}" style="background:${v.seats[who].disc};--fall:${r + 1}"></i>` : '';
        cells += `<div class="c4-cell" data-c="${c}">${disc}</div>`;
      }
    }
    return `<div class="c4 ${clickable ? 'clickable' : ''}" style="--cols:${v.cols};--rows:${v.rows}">${cells}</div>`;
  }
  const seatsHTML = v => v.seats.map(s => `<div class="c4-seat ${s.turn ? 'turn' : ''}">
      <i class="disc-dot" style="background:${s.disc}"></i>${avatarHTML(s)}<b>${esc(s.name)}</b>
      <span class="c4-wins">${'⭐'.repeat(s.wins)}${'☆'.repeat(Math.max(0, v.winsNeeded - s.wins))}</span>
      ${s.turn ? '<span class="timer"></span>' : ''}</div>`).join('');

  // ---------- host (TV) ----------
  let lastMoves = -1;
  const host = {
    key: v => `${v.phase}|${v.boardNo}`,
    html(v) {
      if (v.phase === 'over') return overHTML(v, w => `🔴 ${esc(w.name)} is the Four Play champion!`, 'wins');
      const banner = v.phase === 'boardOver'
        ? `<div class="winner pop-in small">${v.winnerName ? `🏆 ${esc(v.winnerName)} wins board ${v.boardNo}!` : '🤝 Board full: a draw!'}</div>`
        : `<div id="turnLine" class="center c4-turn">${esc(v.turnName)}'s move</div>`;
      return `<div class="c4-main">
        <div id="board">${boardHTML(v)}</div>
        <div class="c4-side">
          <div class="center muted">Board ${v.boardNo} · first to ${v.winsNeeded} wins takes it</div>
          ${banner}
          <div id="seats">${seatsHTML(v)}</div>
          <div class="taunts"></div>
        </div></div>`;
    },
    mount(el, v) {
      lastMoves = v.moves;
      if (v.phase === 'boardOver') { Sfx.play(v.winnerName ? 'fanfare' : 'boo'); if (v.winnerName) confetti(70); }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      if (v.moves !== lastMoves) {
        lastMoves = v.moves;
        el.querySelector('#board').innerHTML = boardHTML(v);
        Sfx.play(v.last && v.last.panic ? 'buzz' : 'place');
      }
      const s = el.querySelector('#seats');
      if (s) s.innerHTML = seatsHTML(v);
      const t = el.querySelector('#turnLine');
      if (t && v.turnName) t.textContent = `${v.turnName}'s move${v.last && v.last.panic ? ' (the last one panicked 😬)' : ''}`;
    },
  };

  // ---------- phone ----------
  let lastPhoneMoves = -1;
  const tauntRow = v => `<div class="taunt-row">${v.taunts.map((t, i) => `<button class="ghost small" data-taunt="${i}">${esc(t)}</button>`).join('')}</div>`;
  const player = {
    key: v => `${v.phase}|${v.boardNo}`,
    html(v) {
      if (v.phase === 'over') return phoneRankHTML(v, 'board wins');
      const head = v.phase === 'boardOver'
        ? `<div class="big pop-in">${v.winnerName ? (v.winner === v.me ? '🏆 You won this board!' : `${esc(v.winnerName)} won it`) : 'Draw!'}</div>`
        : `<div id="phead" class="c4-phead"></div>`;
      return `${head}<div id="pboard">${boardHTML(v, v.myTurn)}</div>
        <div class="center small muted">You are <i class="disc-dot" style="background:${v.myDisc}"></i></div>${tauntRow(v)}`;
    },
    mount(el, v) {
      lastPhoneMoves = -1;
      el.querySelectorAll('[data-taunt]').forEach(b => b.onclick = () => { send('taunt', { i: Number(b.dataset.taunt) }); Sfx.play('tap'); });
      el.querySelector('#pboard').onclick = e => {
        // any tap on the board counts, even in the gaps between holes: the column comes from where you tapped
        const board = el.querySelector('.c4');
        if (!board || !S.view.myTurn) return;
        const r = board.getBoundingClientRect();
        const c = Math.max(0, Math.min(S.view.cols - 1, Math.floor(((e.clientX - r.left) / r.width) * S.view.cols)));
        send('drop', { c }).then(r => { if (!r.error) { Sfx.play('place'); buzz(20); } });
      };
      this.update(el, v);
      if (v.phase === 'boardOver' && v.winner === v.me) Sfx.play('good');
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
    update(el, v) {
      const h = el.querySelector('#phead');
      if (h) {
        const t = v.myTurn ? '👇 Your move! Tap a column <span class="timer"></span>' : `Waiting for ${esc(v.turnName || '…')}…`;
        if (h.innerHTML !== t) { h.innerHTML = t; h.classList.toggle('mine', v.myTurn); if (v.myTurn) { buzz(60); Sfx.play('ding'); } }
      }
      if (v.moves !== lastPhoneMoves || el.querySelector('.c4').classList.contains('clickable') !== v.myTurn) {
        lastPhoneMoves = v.moves;
        el.querySelector('#pboard').innerHTML = boardHTML(v, v.myTurn);
      }
    },
  };

  Games.fourplay = {
    onStream(d) { if (d.taunt && document.querySelector('.host')) { tauntBubble(document, d.taunt); Sfx.play('pop'); } },
    intro: {
      emoji: '🔴', title: 'Four Play',
      rules: [
        'Take turns dropping discs into the board from your phone.',
        'Get <b>four in a row</b> (across, up-and-down or diagonal) to win the board.',
        'It\'s a 1-on-1 duel. First to win <b>2 boards</b> takes the match.',
        'You get 20 seconds per move. Run out and your disc drops somewhere random. 😬',
        'Tap the trash-talk buttons on your phone to roast your opponents on the big screen.',
      ],
    },
    host,
    player,
  };
})();
