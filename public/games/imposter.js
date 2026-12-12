(() => {
  let autoTimer = null;
  const impWord = v => (v.imposterCount > 1 ? 'two imposters' : 'one imposter');

  function card(p, v, i) {
    const cls = p.imposter ? (p.caught ? 'imp caught' : 'imp escaped') : p.imposter === false ? 'crew' : '';
    return `<div class="imp-card pop-in ${cls}" style="animation-delay:${i * 0.06}s">
      <span class="num">${p.no}</span>
      ${p.img ? `<img src="${p.img}" alt="">` : '<div class="nodraw">(drew nothing… suspicious)</div>'}
      <div class="imp-name">${chip(p)}${p.votes != null ? `<span class="imp-votes">${plural(p.votes, 'vote')}</span>` : ''}</div>
      ${p.imposter ? `<div class="stamp">${p.caught ? 'CAUGHT' : 'ESCAPED'}</div>` : ''}
      ${p.gained ? `<div class="gain">+${p.gained}</div>` : ''}
    </div>`;
  }
  const grid = v => `<div class="imp-grid n${Math.min(v.gallery.length, 16)}">${v.gallery.map((p, i) => card(p, v, i)).join('')}</div>`;
  const head = v => `<div class="center muted">Round ${v.round} of ${v.rounds} · Category: <b>${esc(v.category)}</b></div>`;

  const host = {
    key: v => `${v.phase}|${v.round}`,
    html(v) {
      switch (v.phase) {
        case 'role':
          return `${head(v)}<div class="prompt big-prompt pop-in">🤫 Check your phone. Secretly.</div>
            <div class="center"><span class="bounce" style="font-size:7em">🕵️</span></div>
            <p class="center muted">Everyone got the secret word, except ${impWord(v)}, who only knows the category: <b>${esc(v.category)}</b>.</p>`;
        case 'draw':
          return `${head(v)}<div class="prompt big-prompt pop-in">🖍️ Draw the secret word!</div>
            <p class="center muted">Crew: prove you know it, without making it too easy. Imposter: fake it till you make it.</p>
            <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${this.status(v)}</div>`;
        case 'vote':
          return `${head(v)}<div class="center"><b>Who's faking it?</b> Argue it out, then vote on your phone. <span class="timer"></span></div>${timebar()}
            ${grid(v)}<div id="status" class="center muted">${this.status(v)}</div>`;
        case 'reveal': {
          const caught = v.caughtNames;
          const imps = v.gallery.filter(p => p.imposter).map(p => esc(p.name));
          return `${head(v)}<div class="winner pop-in">${caught.length
            ? `🚨 Caught: ${caught.map(esc).join(' & ')}!`
            : `😈 ${imps.join(' & ')} got away!`}</div>
            ${caught.length ? '' : `<div class="center reveal-word pop-in">The word was <b>${esc(v.word)}</b></div>`}
            ${grid(v)}`;
        }
        case 'guess':
          return `${head(v)}<div class="winner small pop-in">🕵️ ${v.caughtNames.map(esc).join(' & ')} gets one shot at the secret word…</div>
            <div class="center muted">They have to <b>type it</b>. Get it right and they steal the round! <span class="timer"></span></div>${timebar()}
            <div class="center"><span class="bounce" style="font-size:6em">⌨️</span></div>
            <div id="status" class="center">${this.status(v)}</div>`;
        case 'result':
          return `${head(v)}<div class="center reveal-word pop-in">The word was <b>${esc(v.word)}</b></div>
            ${v.guesses.map(g => `<div class="center guess-line">${esc(g.name)} typed ${g.guess ? `<b>“${esc(g.guess)}”</b>` : 'nothing'}
              ${g.ok ? `✅ ${g.typo ? '<span class="muted">(close enough!)</span> ' : ''}<b class="gold">STOLE THE ROUND!</b>` : '❌'}</div>`).join('')}
            <div class="imp-result">${grid(v)}<div>${scoreList(v.scoreboard)}
              <div class="center muted">${v.round >= v.rounds ? 'Final results' : 'Next round'} in <span class="timer"></span></div></div></div>`;
        case 'over': {
          const w = v.scoreboard[0];
          return `<div class="center">${avatarHTML(w, 'xl')}</div><div class="winner pop-in">🕵️ ${esc(w.name)} wins!</div>${scoreList(v.scoreboard)}
            <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
        }
      }
      return '';
    },
    status(v) {
      if (v.phase === 'draw') return v.gallery.map(p => chip(p, p.done ? 'done' : 'waiting')).join('');
      if (v.phase === 'vote') return `${v.votesCast} / ${v.votesNeeded} voted`;
      if (v.phase === 'guess') return v.guessing.map(p => chip(p, p.done ? 'done' : 'waiting')).join('');
      return '';
    },
    mount(el, v) {
      if (v.phase === 'role') Sfx.play('sus');
      if (v.phase === 'vote') Sfx.play('reveal');
      if (v.phase === 'reveal') { Sfx.play(v.caughtNames.length ? 'airhorn' : 'boo'); if (v.caughtNames.length) confetti(70); }
      if (v.phase === 'result') Sfx.play(v.stole.length ? 'fanfare' : 'good');
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = this.status(v); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
    },
  };

  // After the role screen, everyone's phone looks exactly the same (so nobody can tell from a glance at
  // a neighbour's screen). Holding the peek button shows your role again for as long as you hold it.
  const roleLine = v => `<div class="peek-bar"><span>Category: <b>${esc(v.category)}</b></span>
      <button type="button" class="peek" id="peek">👁 Hold to peek</button></div>
    <div class="peek-show" id="peekShow" hidden>${v.role.imposter ? 'You are the <b>imposter</b> 🤫' : `The word is <b>${esc(v.role.word)}</b>`}</div>`;

  const player = {
    unmount() { clearInterval(autoTimer); },
    key: v => `${v.phase}|${v.round}|${v.drawn}|${v.myVote}|${v.canGuess}`,
    html(v) {
      switch (v.phase) {
        case 'role':
          // both cards look the same from across the room: same colors, same layout, same buzz
          if (v.role.imposter) return `<div class="role-card pop-in"><div class="muted">You are the</div><div class="secret-word">IMPOSTER</div>
              <p class="muted small">You don't know the word, only the category: <b>${esc(v.category)}</b>. Draw something vague that fits.
              ${v.imposterCount > 1 ? 'There is one other imposter, and you don\'t know who.' : ''}</p>
              <p class="muted small">This screen hides in a moment. Keep a straight face!</p></div>`;
          return `<div class="role-card pop-in"><div class="muted">The secret word is</div><div class="secret-word">${esc(v.role.word)}</div>
            <p class="muted small">Category: <b>${esc(v.category)}</b>. ${v.imposterCount > 1 ? 'Two players don\'t' : 'One player doesn\'t'} know this word. Don't say it out loud!</p>
            <p class="muted small">This screen hides in a moment. Keep a straight face!</p></div>`;
        case 'draw':
          if (v.drawn) return `${roleLine(v)}<div class="big pop-in">Sent! ✅</div><p class="center muted">Waiting for the others… <span class="timer"></span></p>`;
          return `${roleLine(v)}<div class="prompt">Draw the secret word! <span class="timer"></span></div>
            ${timebar()}<div id="pad"></div><button id="sendDraw" class="wide">Send drawing</button>`;
        case 'vote': {
          if (v.myVote) return `${roleLine(v)}<div class="big pop-in">You voted #${v.myVote} 🗳️</div><p class="center muted">Keep arguing!</p>`;
          return `${roleLine(v)}<div class="prompt">Who's the imposter? <span class="timer"></span></div>
            <div class="imp-vote">${v.gallery.filter(p => p.no !== v.myNo).map(p => `<button data-no="${p.no}">
              ${p.img ? `<img src="${p.img}" alt="">` : '<span class="nodraw">∅</span>'}<span>${avatarHTML(p)} ${esc(p.name)}</span></button>`).join('')}</div>`;
        }
        case 'reveal': {
          const me = v.gallery.find(p => p.no === v.myNo);
          if (v.role.imposter) return `<div class="big pop-in">${me.caught ? '🚨 You got caught!' : '😈 You got away with it!'}</div>
            <p class="center muted">${me.caught ? 'Get ready: you get one guess at the word.' : '+400 points'}</p>`;
          return '<div class="big pop-in">👀 Look at the TV!</div>';
        }
        case 'guess':
          if (v.canGuess) return `<div class="prompt">Steal it! Type the secret word. <span class="timer"></span></div>
            <p class="muted small">Category: <b>${esc(v.category)}</b>. One shot. Small typos are forgiven.</p>
            <form id="guessForm"><input id="guessTxt" maxlength="40" autocomplete="off" autocapitalize="off" placeholder="The word was…" required>
            <button>Lock it in 🔒</button></form>`;
          if (v.guessed) return `<div class="big pop-in">You typed “${esc(v.guessed)}”</div><p class="center muted">Fingers crossed…</p>`;
          return '<div class="big pop-in">The imposter is guessing… 😬</div>';
        case 'result':
          return `<div class="big pop-in">${v.gained ? `+${v.gained} points!` : 'No points this round'}</div>
            <p class="center muted">The word was <b>${esc(v.word)}</b> · You're #${v.rank} with ${v.score}</p>`;
        case 'over':
          return `<div class="big pop-in">${v.rank === 1 ? '🏆 You won!' : `You placed #${v.rank}`}</div><p class="center muted">${v.score} points</p>`;
      }
      return '';
    },
    mount(el, v) {
      clearInterval(autoTimer);
      if (v.phase === 'role') { Sfx.play('ding'); buzz(60); } // identical for everyone: no tell-tale buzz
      const peek = el.querySelector('#peek'), show = el.querySelector('#peekShow');
      if (peek) {
        const on = e => { e.preventDefault(); show.hidden = false; }, off = () => { show.hidden = true; };
        peek.addEventListener('pointerdown', on);
        ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(ev => peek.addEventListener(ev, off));
        peek.addEventListener('contextmenu', e => e.preventDefault());
      }
      const gf = el.querySelector('#guessForm');
      if (gf) {
        gf.querySelector('input').focus();
        gf.onsubmit = async e => {
          e.preventDefault();
          gf.querySelector('button').disabled = true;
          const r = await send('guess', { text: el.querySelector('#guessTxt').value });
          if (r.error) gf.querySelector('button').disabled = false; else Sfx.play('ding');
        };
      }
      if (v.phase === 'draw' && !v.drawn) {
        const pad = DrawPad(el.querySelector('#pad'));
        const round = v.round;
        let sent = false;
        const submit = async () => {
          if (sent) return;
          sent = true;
          const r = await send('drawing', { round, img: pad.isEmpty() ? null : pad.toDataURL() });
          if (r.error) sent = false; else Sfx.play('ding');
        };
        el.querySelector('#sendDraw').onclick = () => (pad.isEmpty() ? toast('Draw something first!') : submit());
        autoTimer = setInterval(() => { if (Clock.deadline && Clock.left() < 1200) { clearInterval(autoTimer); submit(); } }, 200);
      }
      el.querySelectorAll('.imp-vote button').forEach(b => b.onclick = async () => {
        el.querySelectorAll('.imp-vote button').forEach(x => x.disabled = true);
        const r = await send('vote', { no: Number(b.dataset.no) });
        if (r.error) el.querySelectorAll('.imp-vote button').forEach(x => x.disabled = false); else Sfx.play('ding');
      });
      if (v.phase === 'result' && v.gained) Sfx.play('good');
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.imposter = {
    intro: {
      emoji: '🕵️', title: 'Imposter Ink',
      rules: [
        'Everyone gets the same <b>secret word</b> on their phone, except the <b>imposter</b> (two with 8+ players), who only sees the category. Imposters are picked at random every round: it could be you again!',
        'Everyone draws the word. Crew: show you know it, but don\'t make it too obvious. Imposter: blend in!',
        'All drawings go up here with names. Argue out loud, then vote for who you think faked it.',
        'Crew: +100 for voting for an imposter, +100 each if the imposter gets the most votes. Imposter: +400 for escaping.',
        'A caught imposter gets one shot at <b>typing</b> the secret word (small typos are OK). Get it right to <b>steal the round</b> (+300).',
        'Your role only shows once. After that every phone looks the same: hold 👁 to peek.',
      ],
    },
    host,
    player,
  };
})();
