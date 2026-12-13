(() => {
  const LABEL = { TW: 'TRIPLE<br>WORD', DW: 'DOUBLE<br>WORD', TL: 'TRIPLE<br>LETTER', DL: 'DOUBLE<br>LETTER', ST: '★' };
  const SHORT = { TW: '3W', DW: '2W', TL: '3L', DL: '2L', ST: '★' };

  function boardHTML(v, extra = [], short = false) {
    const over = new Map(extra.map(t => [t.r * 15 + t.c, t]));
    let html = '<div class="board">';
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const t = v.board[r][c] || over.get(r * 15 + c);
        const p = v.premium[r][c];
        if (t) {
          html += `<div class="cell tile ${t.cls || ''} ${t.b ? 'blank' : ''}" data-r="${r}" data-c="${c}" style="${t.delay != null ? `animation-delay:${t.delay}s` : ''}"><b>${t.l}</b><i>${t.v || ''}</i></div>`;
        } else {
          html += `<div class="cell p-${p || 'n'}" data-r="${r}" data-c="${c}">${p ? `<span>${(short ? SHORT : LABEL)[p]}</span>` : ''}</div>`;
        }
      }
    }
    return html + '</div>';
  }
  const pendingTiles = (v, cls) => (v.pending ? v.pending.tiles.map((t, i) => ({ ...t, cls, delay: i * 0.12 })) : []);

  function teamsHTML(v, mine) {
    return `<div class="teams">${v.teams.map((t, i) => `<div class="team ${t.active && v.phase !== 'over' ? 'active' : ''} ${i === mine ? 'mine' : ''}">
      ${t.members.length === 1 ? avatarHTML({ ...t.members[0], color: t.color }) : `<span class="dot" style="background:${t.color}"></span>`}<span class="nm">${esc(t.name)}</span>
      <span class="tc" title="tiles on rack">${t.tiles}▢</span><span class="pts">${t.score}</span></div>`).join('')}</div>`;
  }
  function lastText(v) {
    const l = v.last;
    if (!l) return '';
    const n = `<b>${esc(v.teams[l.team].name)}</b>`;
    switch (l.type) {
      case 'play': return `${n} played ${l.words.map(w => `<b>${esc(w.word)}</b> (${w.score})`).join(', ')}${l.bingo ? ' + 50 all-tiles bonus' : ''} = <b>${l.score}</b>`;
      case 'invalid': return `${n}'s play (${l.words.map(w => esc(w.word)).join(', ')}) was voted invalid`;
      case 'swap': return `${n} swapped ${plural(l.count, 'tile')}`;
      case 'pass': return `${n} passed`;
      case 'timeout': return `${n} ran out of time`;
    }
    return '';
  }
  const wordsHTML = p => `<div class="words">${p.words.map((w, i) => `<span class="word pop-in" style="animation-delay:${0.3 + i * 0.2}s">${esc(w.word)} <i>${w.score}</i></span>`).join('')}</div>${p.bingo ? '<div class="bingo pop-in">ALL 7 TILES! +50</div>' : ''}`;
  function finalHTML(v) {
    const order = v.teams.map((t, i) => ({ ...t, i })).sort((a, b) => b.score - a.score);
    const ch = v.final ? v.final.changes : [];
    return `<div class="scores">${order.map((t, n) => {
      const c = ch.find(x => x.team === t.i);
      return `<div class="row slide-in" style="animation-delay:${n * 0.15}s"><span class="rank">${n + 1}</span><span class="dot" style="background:${t.color}"></span>
        <span class="nm">${esc(t.name)}</span><span class="muted small">${c ? `${c.delta >= 0 ? '+' : ''}${c.delta}${c.left ? ` (left: ${esc(c.left)})` : ''}` : ''}</span><span class="pts">${t.score}</span></div>`;
    }).join('')}</div>`;
  }
  const votesText = v => `${v.votes.cast} / ${v.votes.needed} voted`;

  // ---- team picking (before the first turn) ----
  function pickHTML(v, mine) {
    const p = v.pick;
    return `<div class="team-pick">${p.teams.map((t, i) => `<div class="tp-col ${i === mine ? 'mine' : ''}" style="--c:${t.color}" ${mine !== undefined ? `data-team="${i}"` : ''}>
      <div class="tp-name">${esc(t.label)}</div>
      <div class="tp-members">${t.members.map(m => `<span class="chip pop-in">${avatarHTML(m)}${esc(m.name)}${m.ready ? ' ✓' : ''}</span>`).join('') || '<span class="muted small">empty</span>'}</div>
    </div>`).join('')}</div>
    ${p.unpicked.length ? `<div class="muted center small">Still choosing: ${p.unpicked.map(m => esc(m.name)).join(', ')}</div>` : ''}`;
  }
  const pickSig = v => JSON.stringify(v.pick);

  // ---------------- host ----------------
  const host = {
    key: v => `${v.phase}|${v.turnNo}`,
    html(v) {
      if (v.phase === 'teams') {
        return `<div class="prompt big-prompt pop-in">Pick your teams!</div>
          <p class="muted center">Tap a color on your phone, then <b>Ready</b>. Play solo or team up (up to 4 teams).
          Starts when everyone is ready, or in <span class="timer"></span>. Anyone who doesn't choose joins the smallest team.</p>
          ${timebar()}<div id="teamPick">${pickHTML(v)}</div>`;
      }
      const t = v.teams[v.turn];
      let side = '', extra = [];
      if (v.phase === 'turn') {
        side = `<div class="turn-banner pop-in" style="--c:${t.color}"><b>${esc(t.name)}</b><br>it's your turn!</div>
          <div class="muted center">Place tiles on your phone · <span class="timer"></span></div>${timebar()}`;
      } else if (v.phase === 'challenge') {
        extra = pendingTiles(v, 'pending pop-in');
        side = `<div class="challenge"><div class="muted">${esc(t.name)} played</div>${wordsHTML(v.pending)}
          <div class="big-score pop-in">${v.pending.score} pts</div>
          <p>Real words? Everyone else votes on their phone.<br>Majority says <b>invalid</b> → the play is cancelled.</p>
          <div id="votes" class="muted">${votesText(v)}</div><span class="timer"></span>${timebar()}</div>`;
      } else if (v.phase === 'verdict') {
        const ok = v.verdict.ok;
        if (!ok) extra = pendingTiles(v, 'pending rejected');
        const vd = v.verdict;
        const wolf = vd.penalized && vd.penalized.length ? `<div class="verdict bad pop-in small-verdict">🐺 Cried wolf: ${vd.penalized.map(p => esc(p.name)).join(', ')} <b>−${vd.penalty}</b> each</div>` : '';
        side = wolf + (vd.overruled
          ? `<div class="verdict ok pop-in">📖 Overruled!<br><span>${vd.against} of ${vd.voters} voted no, but the dictionary says ${vd.words.map(esc).join(', ')} ${vd.words.length > 1 ? 'are real words' : 'is a real word'}. +${vd.score}</span></div>`
          : ok
            ? `<div class="verdict ok pop-in">✅ Accepted!<br><span>+${vd.score}</span></div>`
            : `<div class="verdict bad shake">❌ Invalid!<br><span>${vd.against} of ${vd.voters} voted no${vd.missing && vd.missing.length ? `. Not in the dictionary: ${vd.missing.map(esc).join(', ')}` : ''}${vd.lost ? `. 😈 −${vd.lost}` : ''}</span></div>`);
      } else if (v.phase === 'over') {
        const out = v.final && v.final.out != null ? v.teams[v.final.out].name : null;
        side = `<div class="winner small pop-in">🏆 ${esc(v.teams.slice().sort((a, b) => b.score - a.score)[0].name)} wins!</div>
          <p class="muted center">${out ? `${esc(out)} used all their tiles and gets everyone's leftover points.` : 'Six scoreless turns in a row: game over. Leftover tiles are subtracted.'}</p>
          ${finalHTML(v)}<div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
      }
      return `<div class="ws-host">
        <div class="ws-board">${boardHTML(v, extra)}</div>
        <aside class="ws-side">
          ${v.phase === 'over' ? '' : teamsHTML(v)}
          ${side}
          <div class="ws-info"><span>🎒 ${v.bag} tiles in the bag</span>${v.scoreless ? `<span>${v.scoreless}/6 scoreless turns</span>` : ''}</div>
          ${v.last && v.phase !== 'over' ? `<div class="last">${lastText(v)}</div>` : ''}
        </aside></div>`;
    },
    mount(el, v) {
      const tp = el.querySelector('#teamPick');
      if (tp) tp.dataset.sig = pickSig(v);
      if (v.phase === 'challenge') Sfx.play('place');
      if (v.phase === 'verdict') Sfx.play(v.verdict.ok ? 'good' : 'buzz');
    },
    update(el, v) {
      const tp = el.querySelector('#teamPick');
      if (tp && tp.dataset.sig !== pickSig(v)) { tp.dataset.sig = pickSig(v); tp.innerHTML = pickHTML(v); Sfx.play('pop'); }
      const n = el.querySelector('#votes');
      if (n && n.textContent !== votesText(v)) { n.textContent = votesText(v); Sfx.play('pop'); }
    },
  };

  // ---------------- phone ----------------
  let V = null, L = null;
  const rackTile = (t, cls = '') => `<div class="rtile ${cls} ${t.l ? '' : 'blank'}" data-id="${t.id}"><b>${t.l || ' '}</b><i>${t.v || ''}</i></div>`;

  function ensureLocal(v) {
    if (!L || L.turnNo !== v.turnNo) L = { turnNo: v.turnNo, placed: [], sel: null, swap: false, swapSel: new Set(), order: [] };
    L.order = L.order.filter(id => v.rack.some(t => t.id === id));
    v.rack.forEach(t => { if (!L.order.includes(t.id)) L.order.push(t.id); });
  }
  function drawTurn(el) {
    const v = V;
    const placedIds = new Set(L.placed.map(p => p.id));
    const local = L.placed.map(p => ({ r: p.r, c: p.c, l: p.letter, v: p.v, b: p.blank, cls: 'local' }));
    el.querySelector('#board').innerHTML = boardHTML(v, local, true);
    el.querySelector('#rack').innerHTML = L.order.map(id => v.rack.find(t => t.id === id))
      .filter(t => t && !placedIds.has(t.id))
      .map(t => rackTile(t, (L.sel === t.id ? 'sel ' : '') + (L.swapSel.has(t.id) ? 'swapsel' : ''))).join('');
    el.querySelector('#btns').innerHTML = L.swap
      ? `<button data-act="doswap" ${L.swapSel.size ? '' : 'disabled'}>Swap ${plural(L.swapSel.size, 'tile')}</button><button class="ghost" data-act="swap">Cancel</button>`
      : `<button data-act="play" ${L.placed.length ? '' : 'disabled'}>Play word</button>
         <button class="ghost" data-act="recall">Recall</button><button class="ghost" data-act="shuffle">Shuffle</button>
         <button class="ghost" data-act="swap" ${v.bag >= 7 ? '' : 'disabled'}>Swap</button><button class="ghost" data-act="pass">Pass</button>`;
    el.querySelector('#hint').textContent = L.swap ? 'Tap the tiles you want to swap.' : L.sel ? 'Now tap a square on the board.' : L.placed.length ? 'Tap a placed tile to take it back.' : 'Tap a tile, then tap a square.';
  }
  function pickLetter() {
    return new Promise(resolve => {
      const o = document.createElement('div');
      o.className = 'overlay';
      o.innerHTML = `<div class="card pop-in"><h3>Blank tile: choose a letter</h3><div class="letters">${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l => `<button data-l="${l}">${l}</button>`).join('')}</div><button class="ghost" data-l="">Cancel</button></div>`;
      o.onclick = e => { const b = e.target.closest('button'); if (!b) return; o.remove(); resolve(b.dataset.l || null); };
      document.body.appendChild(o);
    });
  }
  async function onTurnClick(e, el) {
    const v = V;
    const rt = e.target.closest('.rtile');
    if (rt) {
      const id = Number(rt.dataset.id);
      if (L.swap) { L.swapSel.has(id) ? L.swapSel.delete(id) : L.swapSel.add(id); }
      else L.sel = L.sel === id ? null : id;
      Sfx.play('tap'); return drawTurn(el);
    }
    const cell = e.target.closest('.cell');
    if (cell && !L.swap) {
      const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
      const i = L.placed.findIndex(p => p.r === r && p.c === c);
      if (i >= 0) { L.placed.splice(i, 1); Sfx.play('tap'); return drawTurn(el); }
      if (v.board[r][c] || L.sel == null) return;
      const tile = v.rack.find(t => t.id === L.sel);
      let letter = tile.l;
      if (!letter) { letter = await pickLetter(); if (!letter) return; }
      L.placed.push({ id: tile.id, r, c, letter, v: tile.v, blank: !tile.l });
      L.sel = null;
      Sfx.play('place'); buzz(15);
      return drawTurn(el);
    }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    switch (b.dataset.act) {
      case 'play': {
        b.disabled = true;
        const r = await send('play', { turnNo: L.turnNo, tiles: L.placed.map(p => ({ id: p.id, r: p.r, c: p.c, letter: p.letter })) });
        if (!r.error) { Sfx.play('ding'); L.placed = []; } else b.disabled = false;
        return;
      }
      case 'recall': L.placed = []; L.sel = null; break;
      case 'shuffle': for (let i = L.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L.order[i], L.order[j]] = [L.order[j], L.order[i]]; } break;
      case 'swap': L.swap = !L.swap; L.swapSel.clear(); L.placed = []; L.sel = null; break;
      case 'doswap': await send('swap', { turnNo: L.turnNo, ids: [...L.swapSel] }); return;
      case 'pass': if (confirm('Pass your turn?')) await send('pass', { turnNo: L.turnNo }); return;
    }
    Sfx.play('tap');
    drawTurn(el);
  }

  const player = {
    key: v => `${v.phase}|${v.turnNo}|${v.myTurn}|${v.canVote}|${v.voted}|${v.myPick}|${v.ready}`,
    html(v, S) {
      V = v;
      if (v.phase === 'teams') {
        const mine = v.myPick == null ? null : v.myPick;
        return `<div class="status">Pick a team <span class="timer"></span></div>
          <div id="teamPick">${pickHTML(v, mine)}</div>
          <div class="btns">${v.ready ? '<div class="status mine">Ready! Waiting for the others… (tap another color to switch)</div>'
            : `<button data-act="ready" ${mine == null ? 'disabled' : ''}>Ready ✓</button>`}</div>`;
      }
      const t = v.teams[v.turn];
      const top = teamsHTML(v, v.myTeam);
      const staticRack = `<div class="rack">${v.rack.map(x => rackTile(x)).join('')}</div>`;
      switch (v.phase) {
        case 'turn':
          if (v.myTurn) return `${top}<div class="status mine pop-in">Your turn! <span class="timer"></span></div>
            <div id="board"></div><div class="muted small center" id="hint"></div><div id="rack" class="rack"></div><div id="btns" class="btns"></div>`;
          return `${top}<div class="status">Waiting for <b>${esc(t.name)}</b>… <span class="timer"></span></div>
            ${boardHTML(v, [], true)}<div class="muted small center">${v.teamMode ? 'Your team\'s tiles' : 'Your tiles'}</div>${staticRack}`;
        case 'challenge': {
          const extra = pendingTiles(v, 'pending');
          let panel;
          if (v.canVote) panel = `<div class="card vote-card pop-in"><div class="muted">${esc(t.name)} played</div>${wordsHTML(v.pending)}
            <div class="big-score">${v.pending.score} pts</div><p class="muted small">Are these all real words?</p>
            <div class="vote-btns"><button data-vote="ok">✓ Valid</button><button class="danger" data-vote="bad">✗ Invalid</button></div></div>`;
          else if (v.pending.team === v.myTeam) panel = '<div class="status">The others are judging your play… 🤞</div>';
          else panel = '<div class="status">Vote in! Waiting for the others…</div>';
          return `${top}${panel}${boardHTML(v, extra, true)}${staticRack}`;
        }
        case 'verdict':
          return `${top}${(v.verdict.penalized || []).some(p => p.name === S.me.name) ? `<div class="verdict bad shake small-verdict">🐺 It was a real word! −${v.verdict.penalty} for voting invalid</div>` : ''}${v.verdict.overruled ? `<div class="verdict ok pop-in">📖 Dictionary says it's real! +${v.verdict.score}</div>`
            : v.verdict.ok ? `<div class="verdict ok pop-in">✅ Accepted! +${v.verdict.score}</div>` : '<div class="verdict bad shake">❌ Voted invalid</div>'}${boardHTML(v, [], true)}${staticRack}`;
        case 'over':
          return `<div class="big pop-in">Game over!</div>${finalHTML(v)}`;
      }
      return '';
    },
    mount(el, v) {
      V = v;
      if (v.phase === 'teams') {
        el.querySelector('#teamPick').dataset.sig = pickSig(v);
        el.onclick = async e => {
          const col = e.target.closest('[data-team]');
          if (col) { Sfx.play('tap'); buzz(15); return send('team', { team: Number(col.dataset.team) }); }
          if (e.target.closest('[data-act="ready"]')) { Sfx.play('ding'); return send('ready'); }
        };
        return;
      }
      if (v.phase === 'turn' && v.myTurn) {
        ensureLocal(v);
        drawTurn(el);
        el.onclick = e => onTurnClick(e, el);
        Sfx.play('ding'); buzz([60, 60, 60]);
      } else {
        el.onclick = async e => {
          const b = e.target.closest('[data-vote]');
          if (!b) return;
          el.querySelectorAll('[data-vote]').forEach(x => x.disabled = true);
          const r = await send('vote', { invalid: b.dataset.vote === 'bad' });
          if (r.error) el.querySelectorAll('[data-vote]').forEach(x => x.disabled = false); else Sfx.play('tap');
        };
      }
      if (v.phase === 'verdict') Sfx.play(v.verdict.ok ? 'good' : 'buzz');
    },
    update(el, v) {
      V = v;
      const tp = el.querySelector('#teamPick');
      if (tp && v.pick && tp.dataset.sig !== pickSig(v)) { tp.dataset.sig = pickSig(v); tp.innerHTML = pickHTML(v, v.myPick); }
    },
  };

  Games.wordsmith = {
    intro: {
      emoji: '🔤', title: 'Wordsmith',
      rules: [
        'First, pick a team color on your phone: play solo or team up (up to 4 teams share racks).',
        'Classic crossword tile game. Your 7 tiles are on your phone. Keep them secret!',
        'On your turn, place tiles in one row or column. They must connect to the board (first word covers ★).',
        'Colored squares multiply letters or words. Use all 7 tiles for a <b>+50 bonus</b>.',
        'After each play, everyone else votes. If the majority says <b>invalid</b>, the play is cancelled, unless the dictionary shows every word is real. Then the play stands. Each play is judged once.',
        'Don\'t cry wolf: vote <b>invalid</b> on a play the dictionary says is real and you lose <b>5 points</b>.',
        'Game ends when the bag is empty and someone uses their last tile, or after 6 scoreless turns in a row.',
      ],
    },
    host,
    player,
  };
})();
