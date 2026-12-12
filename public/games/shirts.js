(() => {

  const host = {
    key: v => `${v.phase}|${v.round}|${v.final}|${v.match}|${v.drawRound}`,
    html(v) {
      const roundTag = `<div class="center muted">${v.final ? '🏆 Grand Final' : `Round ${v.round} of ${v.rounds}`}</div>`;
      const restock = v.round > 1;
      switch (v.phase) {
        case 'draw':
          return `${roundTag}<div class="prompt big-prompt pop-in">${restock ? '📦 Restock! Draw a new picture for the pool' : `🎨 Picture ${v.drawRound} of ${v.drawRounds}: draw anything!`}</div>
            <p class="center muted">${restock
              ? `${plural(v.carried.drawings, 'unused picture')} and ${plural(v.carried.slogans, 'slogan')} carried over from last round. Top the pool back up!`
              : 'Every picture goes into a shared pool and ends up on someone else\'s T-shirt. Everyone moves on to the next picture together.'}</p>
            <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${this.status(v)}</div>`;
        case 'write':
          return `${roundTag}<div class="prompt big-prompt pop-in">✍️ ${restock ? 'Restock the slogans!' : 'Write slogans!'}</div>
            <p class="center muted">Short, punchy T-shirt slogans, as many as you can (no repeats). They go into the pool too.</p>
            <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${this.status(v)}</div>`;
        case 'make':
          return `${roundTag}<div class="prompt big-prompt pop-in">👕 Make your shirt!</div>
            <p class="center muted">Pick a picture and a slogan from other players' work on your phone.${restock ? ' Leftovers nobody used last round are back in the mix.' : ''}</p>
            <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${this.status(v)}</div>`;
        case 'standings': {
          const last = v.round >= v.rounds;
          return `<div class="over-shirts"><div>
              <div class="winner small pop-in">👑 Round ${v.round} champion</div>${v.champ ? shirtHTML(v.champ, 'champion') : '<p class="muted center">No champion this round</p>'}</div>
              <div>${scoreList(v.scoreboard)}<div class="center muted">${last ? (v.champs.length > 1 ? '🏆 Grand Final: the round champions face off' : 'Final results') : `Round ${v.round + 1}: restock the pool`} in <span class="timer"></span></div></div></div>`;
        }
        case 'vote':
        case 'result': {
          const r = v.result;
          const side = (s, i) => `<div class="battle-side ${r ? (r.winner === i ? 'won' : 'lost') : ''}">
              ${i === 0 && v.streak ? `<div class="streak">👑 Champion · ${plural(v.streak, 'win')}</div>` : i === 1 ? '<div class="streak new">Challenger</div>' : '<div class="streak">&nbsp;</div>'}
              ${shirtHTML(s, i === 0 ? 'enter-left' : 'enter-right')}
              ${r ? `<div class="vote-count pop-in">${plural(r.votes[i], 'vote')}</div>` : ''}</div>`;
          return `<div class="center muted">${v.final ? '<b class="gold">🏆 GRAND FINAL</b>' : `Round ${v.round}`} · Match ${v.match} of ${v.matches} · ${v.phase === 'vote' ? 'vote on your phone!' : 'winner stays on'} ${v.phase === 'vote' ? '<span class="timer"></span>' : ''}</div>
            ${v.phase === 'vote' ? timebar() : ''}
            <div class="battle">${side(v.champ, 0)}<div class="vs pop-in">VS</div>${side(v.challenger, 1)}</div>
            ${v.phase === 'vote' ? `<div id="status" class="center muted">${this.status(v)}</div>` : ''}`;
        }
        case 'over':
          if (!v.champ) return '<div class="winner">Not enough shirts to battle 😅</div>';
          return `<div class="over-shirts"><div>
              <div class="winner small pop-in">🏆 Shirt of the Night</div>${shirtHTML(v.champ, 'champion')}</div>
              <div>${scoreList(v.scoreboard)}<div class="center muted">Back to the lobby in <span class="timer"></span></div></div></div>`;
      }
      return '';
    },
    status(v) {
      if (v.phase === 'draw') return `<div class="counter">${v.drawingCount} drawings in the pool</div>` + v.players.map(p => chip(p, p.drawn ? 'done' : 'waiting')).join('');
      if (v.phase === 'write') return `<div class="counter">${v.sloganCount} slogans</div>` + v.players.map(p => chip({ ...p, name: `${p.name} · ${p.slogans}` })).join('');
      if (v.phase === 'make') return v.players.map(p => chip({ ...p, name: `${p.name} ${p.shirts}/${v.perPlayer}` }, p.shirts >= v.perPlayer ? 'done' : 'waiting')).join('');
      if (v.phase === 'vote') return `${v.votesCast} / ${v.votesNeeded} voted`;
      return '';
    },
    mount(el, v) {
      if (v.phase === 'vote') Sfx.play('drum');
      if (v.phase === 'result') Sfx.play('good');
      if (v.phase === 'standings') { Sfx.play('fanfare'); confetti(60); }
      if (v.phase === 'over' && v.champ) { Sfx.play('fanfare'); confetti(140); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = this.status(v); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
    },
  };

  let autoTimer = null;
  const player = {
    unmount() { clearInterval(autoTimer); },
    key: v => `${v.phase}|${v.round}|${v.final}|${v.match}|${v.made}|${v.rerolled}|${v.myVote}|${v.drawRound}|${v.drawnThisRound}`,
    html(v) {
      switch (v.phase) {
        case 'draw':
          if (v.drawnThisRound) return `<div class="big pop-in">${v.round > 1 ? 'Restocked' : `Picture ${v.drawRound}`} done ✅</div>
            <p class="center muted">${v.drawRound < v.drawRounds ? `Picture ${v.drawRound + 1} starts when everyone is finished` : 'Slogans are next, once everyone is finished'}… <span class="timer"></span></p>`;
          return `<div class="prompt">${v.round > 1 ? `📦 Round ${v.round} restock: draw a new picture!` : `Picture ${v.drawRound} of ${v.drawRounds}: draw anything!`} <span class="timer"></span></div>
            ${timebar()}
            <p class="muted small">The background stays see-through, so your drawing sits right on the shirt. It's sent automatically when time runs out.</p>
            <div id="pad"></div><div class="btns"><button id="add">Done ✅</button><button class="ghost" id="skipDraw">Skip this one</button></div>`;
        case 'write':
          return `<div class="prompt">Write T-shirt slogans! <span class="muted small" id="mine">(${v.mySlogans} so far)</span></div>
            <form id="sl"><input id="txt" maxlength="50" autocomplete="off" placeholder="Professional couch tester"><button>Add slogan ➕</button></form>`;
        case 'make': {
          if (v.made >= v.perPlayer || !v.offer) return '<div class="big pop-in">Shirts done! 👕</div><p class="center muted">Waiting for the others…</p>';
          const o = v.offer;
          return `<div id="preview" class="center"></div>
            ${o.drawings.length ? `<div class="muted small">Pick a picture</div><div class="pick-imgs">${o.drawings.map((d, i) => `<button type="button" class="pick ${i === 0 ? 'on' : ''}" data-d="${d.id}"><img src="${d.img}" alt=""></button>`).join('')}</div>` : ''}
            <div class="muted small">Pick a slogan</div><div class="pick-slogans">${o.slogans.map((s, i) => `<button type="button" class="pick ${i === 0 ? 'on' : ''}" data-s="${s.id}">${esc(s.text)}</button>`).join('')}</div>
            <div class="muted small">Shirt color</div><div class="swatches">${v.shirtColors.map((c, i) => `<button type="button" class="sw ${i === 0 ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div>
            <div class="btns"><button id="makeShirt">Make this shirt 👕</button>${v.rerolled || !v.canReroll ? '' : '<button class="ghost" id="reroll">🔀 New options</button>'}</div>`;
        }
        case 'vote': {
          if (v.myVote != null) return '<div class="big pop-in">Vote in! 🗳️</div><p class="center muted">Watch the big screen!</p>';
          const btn = (s, i) => `<button class="shirt-vote" data-side="${i}">${shirtHTML(s)}</button>`;
          return `<div class="prompt">Which shirt is better?</div><div class="vote-shirts">${btn(v.champ, 0)}${btn(v.challenger, 1)}</div>`;
        }
        case 'result': {
          const mineWon = v.mySide[v.result.winner], mineLost = v.mySide[1 - v.result.winner];
          return `<div class="big pop-in">${mineWon ? 'Your shirt won! 🎉' : mineLost ? 'Your shirt lost 😢' : 'Results on the big screen!'}</div>`;
        }
        case 'standings': {
          const rank = v.scoreboard.findIndex(p => p.name === S.me.name) + 1;
          return `<div class="big pop-in">${v.myChamp ? '👑 Your shirt is the round champion!' : `You're #${rank}`}</div>
            <p class="center muted">${v.score} points · ${v.round < v.rounds ? 'get ready to restock the pool' : 'Grand Final next'}</p>`;
        }
        case 'over': {
          const rank = v.scoreboard.findIndex(p => p.name === S.me.name) + 1;
          return `<div class="big pop-in">${rank === 1 ? '🏆 You won!' : `You placed #${rank}`}</div><p class="center muted">${v.score} points</p>`;
        }
      }
      return '';
    },
    mount(el, v) {
      clearInterval(autoTimer);
      if (v.phase === 'draw') {
        if (!el.querySelector('#pad')) return;
        const pad = DrawPad(el.querySelector('#pad'), { transparent: true });
        const round = v.drawRound;
        const add = async () => {
          if (pad.isEmpty()) return toast('Draw something first (or skip)');
          clearInterval(autoTimer);
          const r = await send('drawing', { round, img: pad.toDataURL() });
          if (!r.error) { Sfx.play('ding'); buzz(20); }
        };
        el.querySelector('#add').onclick = add;
        el.querySelector('#skipDraw').onclick = () => { if (pad.isEmpty() || confirm('Throw this drawing away?')) send('skipDrawing', { round }); };
        // at the buzzer, send whatever is on the pad
        autoTimer = setInterval(() => {
          if (Clock.deadline && Clock.left() < 1200) { clearInterval(autoTimer); if (!pad.isEmpty()) send('drawing', { round, img: pad.toDataURL() }); }
        }, 200);
      }
      if (v.phase === 'write') {
        el.querySelector('#sl').onsubmit = async e => {
          e.preventDefault();
          const inp = el.querySelector('#txt');
          if (!inp.value.trim()) return;
          const r = await send('slogan', { text: inp.value });
          if (!r.error) { inp.value = ''; inp.focus(); Sfx.play('ding'); }
        };
      }
      if (v.phase === 'make' && v.offer && v.made < v.perPlayer) {
        const o = v.offer;
        const pick = { d: o.drawings[0] && o.drawings[0].id, s: o.slogans[0] && o.slogans[0].id, c: v.shirtColors[0] };
        const preview = () => {
          const d = o.drawings.find(x => x.id === pick.d), s = o.slogans.find(x => x.id === pick.s);
          el.querySelector('#preview').innerHTML = shirtHTML({ color: pick.c, img: d && d.img, slogan: s ? s.text : '' }, 'small');
        };
        el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { pick.d = b.dataset.d; el.querySelectorAll('[data-d]').forEach(x => x.classList.toggle('on', x === b)); Sfx.play('tap'); preview(); });
        el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { pick.s = b.dataset.s; el.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); Sfx.play('tap'); preview(); });
        el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { pick.c = b.dataset.c; el.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === b)); Sfx.play('tap'); preview(); });
        el.querySelector('#makeShirt').onclick = async e => {
          e.target.disabled = true;
          const r = await send('shirt', { drawing: pick.d, slogan: pick.s, color: pick.c });
          if (r.error) e.target.disabled = false; else { Sfx.play('good'); buzz(40); }
        };
        const rr = el.querySelector('#reroll');
        if (rr) rr.onclick = () => send('reroll');
        preview();
      }
      if (v.phase === 'vote' && v.myVote == null) {
        el.querySelectorAll('[data-side]').forEach(b => b.onclick = async () => {
          el.querySelectorAll('[data-side]').forEach(x => x.disabled = true);
          const r = await send('vote', { side: Number(b.dataset.side) });
          if (r.error) el.querySelectorAll('[data-side]').forEach(x => x.disabled = false); else Sfx.play('ding');
        });
      }
      if (v.phase === 'result' && v.mySide[v.result.winner]) { Sfx.play('fanfare'); confetti(50); }
      if (v.phase === 'standings' && v.myChamp) { Sfx.play('fanfare'); confetti(80); }
    },
    update(el, v) {
      const m = el.querySelector('#mine');
      if (m) m.textContent = `(${v.mySlogans} so far)`;
    },
  };

  Games.shirts = {
    intro: {
      emoji: '👕', title: 'Shirt Happens',
      rules: [
        '<b>Draw:</b> 3 pictures, 1:30 each. Everyone finishes picture 1 before anyone starts picture 2.',
        '<b>Write:</b> 30 seconds to come up with T-shirt slogans (no repeats). Those go into the pool too.',
        '<b>Make:</b> your phone deals you pictures and slogans from the <i>other</i> players. Nobody else gets the same ones! Combine them into one shirt.',
        '<b>Battle:</b> shirts face off two at a time, with no names shown, and everyone votes. The winner stays on to face the next challenger!',
        '<b>3 rounds:</b> pictures and slogans nobody used stay in the pool for the next round, and before each new round everyone <b>restocks</b> it with a new picture and more slogans.',
        'Points for votes (shared with whoever drew the art and wrote the slogan). Round champion +500. The champions meet in the <b>Grand Final</b> for +1000.',
      ],
    },
    host,
    player,
  };
})();
