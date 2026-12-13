(() => {
  const itemsHTML = (v, reveal) => `<div class="pf-items">${v.items.map((t, i) => {
    const lie = reveal && v.result.lie === i;
    return `<div class="pf-item ${reveal ? (lie ? 'lie flip' : 'truth') : 'pop-in'}" style="animation-delay:${i * 0.15}s">
      <span class="pf-n">${lie ? '🔥' : reveal ? '✅' : i + 1}</span><span class="pf-t">${esc(t)}</span>
      ${reveal ? `<span class="pf-picks">${v.result.picks[i].map(p => avatarHTML(p)).join('')}</span>` : ''}</div>`;
  }).join('')}</div>`;

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.turnNo}`,
    html(v) {
      switch (v.phase) {
        case 'write':
          return `<h2 class="center">✍️ Write two truths and one lie about yourself</h2>
            <p class="center muted">Make the lie believable… and the truths unbelievable. <span class="timer"></span></p>${timebar()}
            <div id="status" class="center">${statusChips(v.players)}</div>`;
        case 'guess':
          return `<div class="center muted">${v.turnNo} of ${v.turns}</div>
            <h2 class="center">${avatarHTML(v.author, 'lg')} ${esc(v.author.name)}: which one is the lie? <span class="timer"></span></h2>
            ${itemsHTML(v, false)}<div id="status" class="center">${statusChips(v.players)}</div>`;
        case 'reveal':
          return `<h2 class="center">${avatarHTML(v.author, 'lg')} ${esc(v.author.name)}'s pants are on fire! 🔥👖</h2>${itemsHTML(v, true)}
            ${v.result.fooledAll ? '<div class="winner pop-in small">🤥 Fooled EVERYONE! +100 bonus</div>' : ''}
            <div class="center">${scoreList(v.scoreboard.slice(0, 6))}</div>`;
        case 'over':
          return overHTML(v, w => `🔥 ${esc(w.name)} is the greatest liar in the room!`);
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'guess') Sfx.play('sus');
      if (v.phase === 'reveal') { Sfx.play('drum'); setTimeout(() => Sfx.play(v.result.fooledAll ? 'airhorn' : 'fire'), 600); }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = statusChips(v.players); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
    },
  };

  // ---------- phone ----------
  const draft = { t1: '', t2: '', lie: '' };
  const player = {
    key: v => `${v.phase}|${v.turnNo}|${v.wrote}|${v.myGuess}`,
    html(v) {
      switch (v.phase) {
        case 'write': {
          if (v.wrote) return `<div class="big pop-in">Locked in 🔒</div><p class="center muted">Keep a straight face… <span class="timer"></span></p>`;
          const idea = v.ideas[Math.floor(Math.random() * v.ideas.length)];
          return `<div class="muted small">About YOU · <span class="timer"></span></div>
            <form id="pfForm" class="pf-form">
              <label>✅ Truth #1<input name="t1" maxlength="${v.maxLen}" placeholder="e.g. ${esc(idea)}…"></label>
              <label>✅ Truth #2<input name="t2" maxlength="${v.maxLen}" placeholder="Something surprising but real"></label>
              <label class="pf-lie">🔥 The LIE<input name="lie" maxlength="${v.maxLen}" placeholder="Something believable but fake"></label>
              <button>Lock it in</button></form>
            <p class="center muted small">We shuffle them, so the order doesn't give it away.</p>`;
        }
        case 'guess':
          if (v.isAuthor) return `<div class="big">😐 Poker face!</div><p class="center">Everyone is trying to find your lie.</p>`;
          if (v.myGuess != null) return `<div class="big pop-in">You picked #${v.myGuess + 1}</div><p class="center muted">Waiting for the others…</p>`;
          return `<div class="center">Which of <b>${esc(v.author.name)}</b>'s is the lie? <span class="timer"></span></div>
            <div class="pf-pick">${v.items.map((t, i) => `<button class="ghost" data-i="${i}"><b>${i + 1}</b> ${esc(t)}</button>`).join('')}</div>`;
        case 'reveal':
          return `<div class="big pop-in">${v.isAuthor ? (v.gained > 0 ? `🤥 You fooled them! ${pts(v.gained)}` : `😬 Everyone saw through you${v.gained ? ` ${pts(v.gained)}` : ''}`) : v.myGuess === v.result.lie ? `🎯 Spotted it! ${S.evil ? '+150' : '+100'}` : `🤡 Fooled!${S.evil ? ' −50' : ''}`}</div>
            <p class="center muted">#${v.rank} with ${v.score}</p>`;
        case 'over':
          return phoneRankHTML(v);
      }
      return '';
    },
    mount(el, v) {
      const f = el.querySelector('#pfForm');
      if (f) {
        ['t1', 't2', 'lie'].forEach(k => { const i = f.elements[k]; i.value = draft[k]; i.oninput = () => { draft[k] = i.value; }; });
        f.onsubmit = async e => {
          e.preventDefault();
          if (!draft.t1.trim() || !draft.t2.trim() || !draft.lie.trim()) return toast('Fill in all three');
          const r = await send('write', draft);
          if (!r.error) { draft.t1 = draft.t2 = draft.lie = ''; Sfx.play('ding'); buzz(30); }
        };
      }
      el.querySelectorAll('.pf-pick [data-i]').forEach(b => b.onclick = async () => {
        const r = await send('guess', { i: Number(b.dataset.i) });
        if (!r.error) { Sfx.play('tap'); buzz(30); }
      });
      if (v.phase === 'reveal' && (v.gained || 0) > 0) Sfx.play('good');
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.pants = {
    intro: {
      emoji: '🔥', title: 'Pants on Fire',
      rules: [
        'Write <b>two true things</b> about yourself and <b>one lie</b>.',
        'One by one, everyone\'s three statements go up on the TV (shuffled).',
        'Everybody else picks which one is the lie. Spot it: <b>+100</b>.',
        'Every person your lie fools: <b>+100</b> for you. Fool everyone: <b>+100 bonus</b>.',
        'Pro tip: the weirdest true stories make the best camouflage. 🔥👖',
      ],
    },
    host,
    player,
  };
})();
