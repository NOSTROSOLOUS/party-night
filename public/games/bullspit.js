(() => {
  const card = (c, cls = '', attrs = '') => `<span class="bs-card ${cls}" ${attrs}><b>${esc(c.r)}</b><i>${c.s}</i></span>`;
  const seatsHTML = v => v.seats.map(s => `<div class="bs-seat ${s.turn ? 'turn' : ''} ${s.dead ? 'dead' : ''}">${avatarHTML(s, 'lg')}<b>${esc(s.name)}</b>
    <span class="bs-count">${s.dead ? '💀 dead' : `🂠 ${s.cards}`}</span>${s.pulls && !s.dead ? `<small class="muted">🔫 survived ×${s.pulls}</small>` : ''}</div>`).join('');
  // the revolver's cylinder: used chambers are greyed out, the bullet is somewhere in the dark ones
  const cylHTML = (g, spinning) => `<div class="bs-cyl ${spinning ? 'spin' : ''}">${Array.from({ length: g.chambers || 6 }, (_, i) =>
    `<span class="bs-ch ${i < (6 - g.left) ? 'spent' : ''}" style="--i:${i}"></span>`).join('')}</div>`;
  const gunHTML = v => {
    const g = v.gun;
    if (v.phase === 'roulette') return `<div class="bs-roulette">${cylHTML({ ...g, chambers: v.chambers }, true)}
      <div class="bs-claim">🔫 ${chip(g)} got caught lying. <b>Pull the trigger</b> to stay in the game… <span class="timer"></span></div>
      <div class="muted">${g.left} chamber${g.left === 1 ? '' : 's'} left · a ${g.odds}% chance of BANG</div></div>`;
    return `<div class="bs-roulette">${g.bang ? '<div class="bs-bang">💥 BANG!</div>' : `${cylHTML({ ...g, left: g.left - 1 }, false)}<div class="bs-click">*click*</div>`}
      <div class="winner small pop-in">${g.bang ? `💀 ${esc(g.name)} is dead. Their cards go to the grave with them.` : `😮‍💨 ${esc(g.name)} lives… for now.`}${g.auto ? ' <span class="muted">(chickened out, so we pulled it for them)</span>' : ''}</div></div>`;
  };
  const pileHTML = v => `<div class="bs-pile">${Array.from({ length: Math.min(v.pile, 12) }, (_, i) => `<span class="bs-back" style="--i:${i}"></span>`).join('')}
    <div class="bs-pile-n">${v.pile ? `${v.pile} in the pile` : 'Empty pile'}</div></div>`;
  const tauntRow = v => `<div class="taunt-row">${v.taunts.map((t, i) => `<button class="ghost small" data-taunt="${i}">${esc(t)}</button>`).join('')}</div>`;

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.plays}`,
    html(v) {
      if (v.phase === 'over') {
        const w = v.scoreboard[0];
        return `<div class="center">${avatarHTML(v.winner, 'xl')}</div><div class="winner pop-in">🃏 ${esc(v.winner.name)} ${w && w.score ? 'is the last one alive and wins!' : 'ran out of cards and wins!'}</div>
          <div class="bs-awards">${v.awards.map(a => `<div class="card">${a.label}<br>${chip(a)} ×${a.v}</div>`).join('')}</div>
          <div class="center">${v.scoreboard.slice(1).map(p => chip({ ...p, name: p.dead ? `${p.name}: 💀` : `${p.name}: ${p.score} left` })).join('')}</div>
          <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
      }
      let mid = '';
      if (v.phase === 'turn') mid = `<div class="bs-claim">${chip(v.turn)} must play <b class="gold">${esc(v.rankName)}</b>… <span class="timer"></span></div>`;
      if (v.phase === 'call') mid = `<div class="bs-claim pop-in">${chip(v.claim)} played <b class="bs-big">${v.claim.count} × ${esc(v.claim.rankName)}</b>${v.claim.auto ? ' <span class="muted">(panicked at the buzzer)</span>' : ''}</div>
          <div class="bs-callout">Anyone calling <b>BULL SPIT</b>? 🐂💩 <span class="timer"></span></div>${timebar()}`;
      if (v.phase === 'reveal') {
        const d = v.verdict;
        mid = `<div class="bs-claim">${chip(d.caller)} called BULL SPIT on ${chip(d.claimant)}'s ${d.count} × ${esc(d.rankName)}!</div>
          <div class="bs-reveal">${d.cards.map((c, i) => card(c, `flip ${c.ok ? 'ok' : 'bad'}`, `style="animation-delay:${0.3 + i * 0.25}s"`)).join('')}</div>
          <div class="winner small pop-in" style="animation-delay:${0.5 + d.cards.length * 0.25}s">${d.lie ? '🔥 LIAR! ' : '😇 It was the truth! '}${esc(d.loser.name)} eats ${d.eaten} card${d.eaten === 1 ? '' : 's'} 🤮${d.lie ? ' …and grabs the revolver 🔫' : ''}</div>`;
      }
      if (v.phase === 'roulette' || v.phase === 'shot') mid = gunHTML(v);
      return `<div class="bs-table">${pileHTML(v)}<div class="bs-mid">${mid}</div></div>
        <div class="bs-seats">${seatsHTML(v)}</div><div class="taunts"></div>`;
    },
    mount(el, v) {
      if (v.phase === 'call') Sfx.play('place');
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
    key: v => `${v.phase}|${v.plays}|${v.myTurn}`,
    html(v) {
      if (v.phase === 'over') return `<div class="big pop-in">${v.rank === 1 ? '🏆 You win!' : v.dead ? `💀 #${v.rank}: you died` : `#${v.rank}: ${v.score} cards left`}</div>`;
      if (v.phase === 'shot') {
        const mine = v.gun.name === S.me.name;
        return `<div class="big pop-in">${v.gun.bang ? (mine ? '💥 BANG. You\'re dead. 💀' : `💥 ${esc(v.gun.name)} is dead!`) : (mine ? '*click* 😮‍💨 You live!' : `*click* ${esc(v.gun.name)} survives`)}</div>`;
      }
      if (v.dead) return `<div class="big">💀 You're dead</div><p class="center">Ghosts can still trash-talk.</p>${tauntRow(v)}`;
      if (v.phase === 'roulette') {
        if (v.myGun) return `<div class="big shake">🔫 You got caught!</div><p class="center">Pull the trigger to stay in the game.<br><b>${v.gun.left}</b> chamber${v.gun.left === 1 ? '' : 's'} left · ${v.gun.odds}% chance of BANG</p>
          <button id="pullBtn" class="bs-call">🔫 PULL THE TRIGGER</button><p class="center muted small">Wait too long and we pull it for you. <span class="timer"></span></p>`;
        return `<div class="big">😬 ${esc(v.gun.name)} has the revolver…</div><p class="center muted">${v.gun.odds}% chance of BANG</p>${tauntRow(v)}`;
      }
      let top = '';
      if (v.phase === 'turn') top = v.myTurn
        ? `<div class="bs-ptop mine">Your turn: play <b>${esc(v.rankName)}</b> (or lie 😏) <span class="timer"></span></div>`
        : `<div class="bs-ptop">${esc(v.turn.name)} is playing ${esc(v.rankName)}…</div>`;
      if (v.phase === 'call') top = v.canCall
        ? `<div class="bs-ptop">${esc(v.claim.name)} says <b>${v.claim.count} × ${esc(v.claim.rankName)}</b></div><button id="callBtn" class="bs-call">🐂💩 BULL SPIT!</button>`
        : `<div class="bs-ptop mine">Keep a straight face… 😐 <span class="timer"></span></div>`;
      if (v.phase === 'reveal') {
        const d = v.verdict;
        top = `<div class="big pop-in">${d.loser.name === S.me.name ? `🤮 You eat ${d.eaten} card${d.eaten === 1 ? '' : 's'}` : d.lie ? `🔥 ${esc(d.claimant.name)} lied!` : '😇 It was true!'}</div>`;
      }
      return `${top}
        <div class="bs-hand ${v.myTurn ? 'pick' : ''}" id="hand">${v.hand.map(c => card(c, selected.has(c.id) ? 'sel' : '', `data-id="${c.id}"`)).join('')}</div>
        ${v.myTurn ? `<button id="playBtn" class="wide" disabled>Pick 1–${v.maxPlay} cards</button>` : ''}
        <div class="center muted small">${v.hand.length} cards in your hand</div>${tauntRow(v)}`;
    },
    mount(el, v) {
      if (!v.myTurn) selected = new Set();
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
          playBtn.textContent = selected.size ? `Play ${selected.size} as ${v.rankName} 🤫` : `Pick 1–${v.maxPlay} cards`;
        }
      };
      if (v.myTurn) {
        Sfx.play('ding'); buzz(60);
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
        'Everyone gets 13 cards on their phone. Goal: be the first to get rid of them all.',
        'On your turn you must play the next rank: Aces, then 2s, 3s… up to Kings, then Aces again.',
        'Play 1–4 cards face down. Don\'t have the right ones? <b>Lie.</b> Nobody can see them… yet.',
        'After every play, anyone can hit <b>BULL SPIT!</b> If it was a lie, the liar eats the whole pile. If it was true, the caller eats it.',
        'Caught lying? You also play <b>Russian roulette</b> 🔫: 6 chambers, 1 bullet, worse odds every time you get caught. BANG = you\'re out.',
        'Empty your hand (and survive the call) or be the last one alive to win. 😏',
      ],
    },
    host,
    player,
  };
})();
