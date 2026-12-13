(() => {
  const card = (c, cls = '', attrs = '') => `<span class="bs-card ${c.joker || c.r === '🃏' ? 'joker' : ''} ${cls}" ${attrs}><b>${esc(c.r)}</b><i>${c.s}</i></span>`;
  const seatsHTML = v => v.seats.map(s => `<div class="bs-seat ${s.turn ? 'turn' : ''} ${s.dead ? 'dead' : ''}">${avatarHTML(s, 'lg')}<b>${esc(s.name)}</b>
    <span class="bs-count">${s.dead ? '💀 dead' : `🂠 ${s.cards}`}</span>${s.dead ? '' : `<small class="bs-odds">🔫 ${s.pulls}/6 · ${s.odds}%</small>`}</div>`).join('');
  // the revolver's cylinder: used chambers are greyed out, the bullet is somewhere in the dark ones
  const cylHTML = (g, spinning) => `<div class="bs-cyl ${spinning ? 'spin' : ''}">${Array.from({ length: g.chambers || 6 }, (_, i) =>
    `<span class="bs-ch ${i < (6 - g.left) ? 'spent' : ''}" style="--i:${i}"></span>`).join('')}</div>`;
  const gunHTML = v => {
    const g = v.gun;
    if (v.phase === 'roulette') return `<div class="bs-roulette">${cylHTML({ ...g, chambers: v.chambers }, true)}
      <div class="bs-claim">🔫 ${chip(g)} has to <b>pull the trigger</b>… <span class="timer"></span></div>
      <div class="muted">${g.left} chamber${g.left === 1 ? '' : 's'} left · a ${g.odds}% chance of BANG</div></div>`;
    return `<div class="bs-roulette">${g.bang ? '<div class="bs-bang">💥 BANG!</div>' : `${cylHTML({ ...g, left: g.left - 1 }, false)}<div class="bs-click">*click*</div>`}
      <div class="winner small pop-in">${g.bang ? `💀 ${esc(g.name)} is dead.` : `😮‍💨 ${esc(g.name)} lives… for now.`}${g.auto ? ' <span class="muted">(chickened out, so we pulled it for them)</span>' : ''}</div></div>`;
  };
  const tableHTML = v => `<div class="bs-pile bs-tablecard"><div class="bs-tc">${v.table}</div><div class="bs-pile-n">Table: <b>${esc(v.tableName)}</b><br><small>🃏 Jokers are wild</small></div></div>`;
  const tauntRow = v => `<div class="taunt-row">${v.taunts.map((t, i) => `<button class="ghost small" data-taunt="${i}">${esc(t)}</button>`).join('')}</div>`;

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.plays}|${v.round}`,
    html(v) {
      if (v.phase === 'over') {
        return `<div class="center">${v.winner ? avatarHTML(v.winner, 'xl') : ''}</div><div class="winner pop-in">🃏 ${v.winner ? `${esc(v.winner.name)} is the last one alive!` : 'Nobody made it out alive.'}</div>
          <div class="bs-awards">${v.awards.map(a => `<div class="card">${a.label}<br>${chip(a)} ×${a.v}</div>`).join('')}</div>
          <div class="center">${v.scoreboard.slice(1).map((p, i) => chip({ ...p, name: `#${i + 2} ${p.name}${p.dead ? ' 💀' : ''}` })).join('')}</div>
          <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
      }
      let mid = '';
      if (v.phase === 'deal') mid = `<div class="bs-claim pop-in">Round ${v.round}: new hands, new table card.</div><div class="bs-big pop-in">Everyone plays <b class="gold">${esc(v.tableName)}</b></div>`;
      if (v.phase === 'turn') {
        const lastLine = v.last ? `<div class="bs-claim pop-in">${chip(v.last)} played <b class="bs-big">${v.last.count} × ${esc(v.tableName)}</b>${v.last.auto ? ' <span class="muted">(panicked at the buzzer)</span>' : ''}</div>` : '';
        mid = `${lastLine}<div class="bs-callout">${chip(v.turn)} ${v.forced ? '<b>has to call LIAR</b> (nobody else has cards)' : v.last ? 'plays on… or calls <b>LIAR</b>?' : 'opens the round'} <span class="timer"></span></div>${timebar()}`;
      }
      if (v.phase === 'reveal') {
        const d = v.verdict;
        mid = `<div class="bs-claim">${chip(d.caller)} called LIAR on ${chip(d.claimant)}'s ${d.count} × ${esc(d.table)}!</div>
          <div class="bs-reveal">${d.cards.map((c, i) => card(c, `flip ${c.ok ? 'ok' : 'bad'}`, `style="animation-delay:${0.3 + i * 0.25}s"`)).join('')}</div>
          <div class="winner small pop-in" style="animation-delay:${0.5 + d.cards.length * 0.25}s">${d.lie ? `🔥 LIAR! ${esc(d.loser.name)} grabs the revolver 🔫` : `😇 It was the truth! ${esc(d.loser.name)} called it wrong and grabs the revolver 🔫`}</div>`;
      }
      if (v.phase === 'roulette' || v.phase === 'shot') mid = gunHTML(v);
      return `<div class="bs-table">${tableHTML(v)}<div class="bs-mid">${mid}</div></div>
        <div class="bs-seats">${seatsHTML(v)}</div><div class="taunts"></div>`;
    },
    mount(el, v) {
      if (v.phase === 'deal') Sfx.play('whoosh');
      if (v.phase === 'turn' && v.last) Sfx.play('place');
      if (v.phase === 'reveal') { Sfx.play('drum'); setTimeout(() => Sfx.play(v.verdict.lie ? 'airhorn' : 'boo'), 900); }
      if (v.phase === 'roulette') Sfx.play('sus');
      if (v.phase === 'shot') {
        if (v.gun.bang) { Sfx.play('airhorn'); Sfx.play('boo'); el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 600); }
        else { Sfx.play('tap'); setTimeout(() => Sfx.play('good'), 500); }
      }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
  };

  // ---------- phone ----------
  let selected = new Set();
  const player = {
    key: v => `${v.phase}|${v.plays}|${v.round}|${v.myTurn}`,
    html(v) {
      if (v.phase === 'over') return `<div class="big pop-in">${v.rank === 1 ? '🏆 Last one alive. You win!' : v.dead ? `💀 #${v.rank}: you died` : `#${v.rank}`}</div>`;
      if (v.phase === 'shot') {
        const mine = v.gun.name === S.me.name;
        return `<div class="big pop-in">${v.gun.bang ? (mine ? '💥 BANG. You\'re dead. 💀' : `💥 ${esc(v.gun.name)} is dead!`) : (mine ? '*click* 😮‍💨 You live!' : `*click* ${esc(v.gun.name)} survives`)}</div>`;
      }
      if (v.dead) return `<div class="big">💀 You're dead</div><p class="center">Ghosts can still trash-talk.</p>${tauntRow(v)}`;
      if (v.phase === 'roulette') {
        if (v.myGun) return `<div class="big shake">🔫 Your turn with the revolver</div><p class="center"><b>${v.gun.left}</b> chamber${v.gun.left === 1 ? '' : 's'} left · ${v.gun.odds}% chance of BANG</p>
          <button id="pullBtn" class="bs-call">🔫 PULL THE TRIGGER</button><p class="center muted small">Wait too long and we pull it for you. <span class="timer"></span></p>`;
        return `<div class="big">😬 ${esc(v.gun.name)} has the revolver…</div><p class="center muted">${v.gun.odds}% chance of BANG</p>${tauntRow(v)}`;
      }
      let top = '';
      if (v.phase === 'deal') top = `<div class="big pop-in">Table card: <span class="gold">${esc(v.tableName)}</span></div><p class="center muted">🃏 Jokers count as anything.</p>`;
      if (v.phase === 'turn') {
        if (!v.myTurn) top = `<div class="bs-ptop">Table: <b>${esc(v.tableName)}</b> · ${esc(v.turn.name)}'s turn…</div>`;
        else if (v.mustCall) top = `<div class="bs-ptop mine">Nobody else has cards. ${esc(v.last.name)} says <b>${v.last.count} × ${esc(v.tableName)}</b> <span class="timer"></span></div><button id="callBtn" class="bs-call">🤥 LIAR!</button>`;
        else top = `<div class="bs-ptop mine">${v.last ? `${esc(v.last.name)} says <b>${v.last.count} × ${esc(v.tableName)}</b>.` : 'You open the round.'} Play 1–${v.maxPlay} as <b>${esc(v.tableName)}</b>${v.canCall ? ', or call LIAR' : ''} <span class="timer"></span></div>
          ${v.canCall ? '<button id="callBtn" class="bs-call">🤥 LIAR!</button>' : ''}`;
      }
      if (v.phase === 'reveal') {
        const d = v.verdict;
        top = `<div class="big pop-in">${d.loser.name === S.me.name ? '🔫 Uh oh. That\'s you on the revolver.' : d.lie ? `🔥 ${esc(d.claimant.name)} lied!` : `😇 It was true! ${esc(d.caller.name)} called wrong.`}</div>`;
      }
      return `${top}
        <div class="bs-hand ${v.canPlay ? 'pick' : ''}" id="hand">${v.hand.map(c => card(c, selected.has(c.id) ? 'sel' : '', `data-id="${c.id}"`)).join('')}</div>
        ${v.canPlay ? `<button id="playBtn" class="wide" disabled>Pick 1–${v.maxPlay} cards</button>` : ''}
        <div class="center muted small">${v.hand.length} card${v.hand.length === 1 ? '' : 's'} · your revolver: ${v.myOdds}% chance of BANG next pull</div>${tauntRow(v)}`;
    },
    mount(el, v) {
      if (!v.canPlay) selected = new Set();
      const pb = el.querySelector('#pullBtn');
      if (pb) {
        buzz([100, 60, 100]);
        pb.onclick = async () => { pb.disabled = true; const r = await send('pull'); if (r.error) pb.disabled = false; };
      }
      if (v.phase === 'shot' && v.gun.name === S.me.name) { if (v.gun.bang) { buzz(600); Sfx.play('airhorn'); } else { buzz(30); Sfx.play('good'); } }
      el.querySelectorAll('[data-taunt]').forEach(b => b.onclick = () => { send('taunt', { i: Number(b.dataset.taunt) }); Sfx.play('tap'); });
      const playBtn = el.querySelector('#playBtn');
      const sync = () => {
        el.querySelectorAll('#hand [data-id]').forEach(c => c.classList.toggle('sel', selected.has(c.dataset.id)));
        if (playBtn) {
          playBtn.disabled = !selected.size;
          playBtn.textContent = selected.size ? `Play ${selected.size} as ${v.tableName} 🤫` : `Pick 1–${v.maxPlay} cards`;
        }
      };
      if (v.myTurn) { Sfx.play('ding'); buzz(60); }
      if (v.canPlay) {
        el.querySelector('#hand').onclick = e => {
          const c = e.target.closest('[data-id]');
          if (!c) return;
          const id = c.dataset.id;
          if (selected.has(id)) selected.delete(id);
          else if (selected.size >= v.maxPlay) return toast(`${v.maxPlay} cards max`);
          else selected.add(id);
          Sfx.play('tap'); sync();
        };
        playBtn.onclick = async () => {
          const r = await send('play', { ids: [...selected] });
          if (!r.error) { selected = new Set(); Sfx.play('place'); buzz(30); }
        };
        sync();
      }
      const cb = el.querySelector('#callBtn');
      if (cb) cb.onclick = async () => { const r = await send('call'); if (!r.error) { Sfx.play('airhorn'); buzz(100); } };
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.bullspit = {
    onStream(d) { if (d.taunt && document.querySelector('.host')) { tauntBubble(document, d.taunt); Sfx.play('pop'); } },
    intro: {
      emoji: '🃏', title: 'Bull Spit',
      rules: [
        'The deck: 6 Kings, 6 Queens, 6 Aces and 2 <b>Jokers</b> (wild). Every round you get <b>5 cards</b> and the TV picks a <b>table card</b>.',
        'On your turn, play <b>1–3 cards</b> face down and claim they\'re all the table card. Don\'t have any? <b>Lie.</b>',
        'The <b>next player</b> either plays on, or calls <b>LIAR!</b> on you. Cards flip over.',
        'Any card that isn\'t the table card or a Joker? The liar pulls the trigger 🔫. All good? The <b>caller</b> was wrong and pulls the trigger instead.',
        'Your revolver has 6 chambers and 1 bullet, and every pull you survive makes the next one deadlier. Then everyone gets a fresh hand.',
        'Out of cards? You\'re skipped. If nobody else has cards, you <b>must</b> call. Last one alive wins.',
      ],
    },
    host,
    player,
  };
})();
