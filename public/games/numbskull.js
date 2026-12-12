(() => {
  // number line: each picked number is a stack of avatars at its spot
  function lineHTML(v) {
    const r = v.result, span = Math.max(1, v.max - v.min), pos = x => ((x - v.min) / span) * 100;
    return `<div class="nb-line">
      <span class="nb-end" style="left:0">${v.min}</span><span class="nb-end" style="left:100%">${v.max}</span>
      ${r.target != null && v.rule !== 'pigpile' ?`<span class="nb-target pop-in" style="left:${pos(Math.min(v.max, Math.max(v.min, r.target)))}%">🎯 ${r.target}</span>` : ''}
      ${r.picks.map((p, i) => `<div class="nb-stack slide-in ${p.win ? 'win' : ''}" style="left:${pos(p.x)}%;animation-delay:${i * 0.1}s">
        ${p.people.map(x => avatarHTML(x)).join('')}<b>${p.x}</b></div>`).join('')}
    </div>`;
  }

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.round}`,
    html(v) {
      switch (v.phase) {
        case 'pick':
          return `<div class="center muted">Round ${v.round} of ${v.rounds}</div>
            <div class="nb-rule pop-in"><div class="nb-title">${esc(v.ruleTitle)}</div><div>${v.ruleDesc}</div>
            <div class="muted">Pick a number from <b>${v.min}</b> to <b>${v.max}</b></div></div>
            <div class="center">🤔 Pick on your phones… <span class="timer"></span></div>${timebar()}
            <div id="status" class="center">${statusChips(v.players)}</div>`;
        case 'reveal': {
          const r = v.result;
          return `<div class="center muted">Round ${v.round}: <b>${esc(v.ruleTitle)}</b></div>${lineHTML(v)}
            <div class="center nb-note">${esc(r.note)}</div>
            <div class="winner pop-in small">${r.winners.length ? `🏆 ${r.winners.map(w => `${esc(w.name)} <span class="gold">+${w.pts}</span>`).join(', ')}` : '💀 Nobody wins this one. Numbskulls, all of you.'}</div>
            ${r.losers.length ? `<div class="center muted">Paid up: ${r.losers.map(w => `${esc(w.name)} ${w.pts}`).join(', ')}</div>` : ''}
            ${r.missing.length ? `<div class="center muted small">Forgot to pick: ${r.missing.map(m => esc(m.name)).join(', ')} 😴</div>` : ''}
            <div class="center">${scoreList(v.scoreboard.slice(0, 6))}</div>`;
        }
        case 'over':
          return overHTML(v, w => `🔢 ${esc(w.name)} has the biggest brain in the room 🧠`);
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'pick') Sfx.play('whoosh');
      if (v.phase === 'reveal') { Sfx.play('drum'); setTimeout(() => Sfx.play(v.result.winners.length ? 'reveal' : 'boo'), 700); }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = statusChips(v.players); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
    },
  };

  // ---------- phone ----------
  let draft = { round: 0, n: 0 };
  const player = {
    key: v => `${v.phase}|${v.round}|${v.myPick != null}`,
    html(v) {
      switch (v.phase) {
        case 'pick':
          if (v.myPick != null) return `<div class="big pop-in">You picked ${v.myPick}</div><p class="center muted">${esc(v.taunt)} · <span class="timer"></span></p>`;
          return `<div class="muted small">Round ${v.round} · <span class="timer"></span></div>
            <div class="nb-rule small"><div class="nb-title">${esc(v.ruleTitle)}</div><div>${v.ruleDesc}</div></div>
            <div class="nb-pick"><button class="ghost" data-d="-1">−</button><div id="nbN" class="nb-n">0</div><button class="ghost" data-d="1">+</button></div>
            <input id="nbR" type="range" min="${v.min}" max="${v.max}" step="1">
            <button id="nbGo" class="wide">Lock it in 🔒</button>`;
        case 'reveal':
          return `<div class="big pop-in">${v.gained > 0 ? `+${v.gained} 🧠` : v.gained < 0 ? `${v.gained} 💸` : v.myPick == null ? '😴 No pick' : '💀 Numbskull'}</div>
            <p class="center muted">You picked ${v.myPick == null ? 'nothing' : v.myPick} · #${v.rank} with ${v.score}</p>`;
        case 'over':
          return phoneRankHTML(v);
      }
      return '';
    },
    mount(el, v) {
      const go = el.querySelector('#nbGo');
      if (go) {
        if (draft.round !== v.round) draft = { round: v.round, n: Math.round((v.min + v.max) / 2) };
        const r = el.querySelector('#nbR'), show = el.querySelector('#nbN');
        const set = x => { draft.n = Math.max(v.min, Math.min(v.max, x)); r.value = draft.n; show.textContent = draft.n; };
        r.oninput = () => set(Number(r.value));
        el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { set(draft.n + Number(b.dataset.d)); Sfx.play('tap'); });
        go.onclick = async () => { const res = await send('pick', { round: v.round, n: draft.n }); if (!res.error) { Sfx.play('ding'); buzz(30); } };
        set(draft.n);
      }
      if (v.phase === 'reveal' && v.gained > 0) Sfx.play('good');
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.numbskull = {
    intro: {
      emoji: '🔢', title: 'Numbskull',
      rules: [
        'Every round, everyone secretly picks a number.',
        'But every round has a <b>different twisted rule</b> for who wins. Read it carefully!',
        'Like: closest to <b>⅔ of the average</b>, the <b>lowest number nobody else picked</b>, a blind auction…',
        '…or undercutting someone by exactly one to steal their points. 🔪 16 rules, 8 per game, no repeats.',
        'You\'re not playing the numbers. You\'re playing your friends\' brains.',
      ],
    },
    host,
    player,
  };
})();
