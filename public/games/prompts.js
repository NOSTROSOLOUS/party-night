Games.prompts = {
  intro: {
    emoji: '💬', title: 'Party Prompts',
    rules: [
      'Everyone gets the same silly prompt on their phone.',
      'Write the funniest answer you can, secretly.',
      'All answers appear on this screen with no names. Vote for your favorite (not your own!).',
      '100 points per vote. Get every vote for a <b>+250 SWEEP</b> bonus. 3 rounds.',
    ],
  },
  host: {
    key: v => `${v.phase}|${v.round}`,
    html(v) {
      const status = `<div id="status" class="center">${this.status(v)}</div>`;
      switch (v.phase) {
        case 'answering':
          return `<div class="center muted">Round ${v.round} of ${v.rounds} · answer on your phone · <span class="timer"></span></div>${timebar()}
            <div class="prompt big-prompt pop-in">${esc(v.prompt)}</div>${status}`;
        case 'voting':
          return `<div class="center muted">Vote for your favorite! · <span class="timer"></span></div>${timebar()}
            <div class="prompt">${esc(v.prompt)}</div>
            <div class="grid">${v.options.map((o, i) => `<div class="card answer pop-in" style="animation-delay:${i * 0.15}s">${esc(o.text)}</div>`).join('')}</div>${status}`;
        case 'results':
          return `<div class="prompt">${esc(v.prompt)}</div>
            <div class="grid">${v.results.map((r, i) => `<div class="card answer pop-in" style="animation-delay:${0.3 + i * 0.4}s">
              <span class="votes">${plural(r.votes, 'vote')}</span>${esc(r.text)}
              <div class="who"><span class="muted">${pts(r.points)}</span>${r.sweep ? ' <span class="sweep">SWEEP! +250</span>' : ''}</div>
            </div>`).join('') || '<p class="muted">Nobody answered! 🦗</p>'}</div>
            ${scoreList(v.scoreboard)}
            <div class="center muted">${v.round >= v.rounds ? 'Final scores' : 'Next round'} in <span class="timer"></span></div>`;
        case 'over': {
          const w = v.scoreboard[0];
          return `<div class="winner pop-in">🏆 <span style="color:${w.color}">${esc(w.name)}</span> wins!</div>
            ${scoreList(v.scoreboard)}<div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
        }
      }
      return '';
    },
    status(v) {
      if (v.phase === 'answering') return v.players.map(p => chip(p, p.answered ? 'done' : 'waiting')).join('')
        + `<p class="muted">${v.players.filter(p => p.answered).length} / ${v.players.length} answered</p>`;
      if (v.phase === 'voting') return v.players.map(p => chip(p, p.voted ? 'done' : 'waiting')).join('');
      return '';
    },
    mount(el, v) { if (v.phase === 'results') Sfx.play('reveal'); },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const html = this.status(v); if (s.innerHTML !== html) { s.innerHTML = html; Sfx.play('pop'); } }
    },
  },
  player: {
    key: v => `${v.phase}|${v.round}|${v.answered}|${v.voted}`,
    html(v) {
      switch (v.phase) {
        case 'answering':
          if (v.answered) return `<div class="big">Locked in ✅</div><p class="center card">“${esc(v.myAnswer)}”</p><p class="center muted">Waiting for everyone else…</p>`;
          return `<div class="muted">Round ${v.round} of ${v.rounds}</div>
            <div class="prompt">${esc(v.prompt)}</div>
            <form id="answer"><textarea id="text" rows="3" maxlength="90" placeholder="Be funny…" required></textarea><button>Send answer</button></form>`;
        case 'voting':
          if (v.voted) return '<div class="big">Vote cast 🗳️</div><p class="center muted">Watch the big screen!</p>';
          if (!v.options.length) return '<div class="big">Sit tight</div><p class="center muted">Nothing to vote on this time.</p>';
          return `<div class="muted">Pick your favorite</div><div class="prompt">${esc(v.prompt)}</div>
            <div class="options">${v.options.map(o => `<button data-id="${o.id}">${esc(o.text)}</button>`).join('')}</div>`;
        case 'results':
          if (!v.mine) return '<div class="big">No answer this round 😴</div>';
          return `<div class="big pop-in">${v.mine.votes ? `${pts(v.mine.points)} points!` : v.mine.points < 0 ? `No votes 💀 ${pts(v.mine.points)}` : 'No votes 😬'}</div>
            <p class="center card">“${esc(v.mine.text)}”</p><p class="center muted">${plural(v.mine.votes, 'vote')}${v.mine.sweep ? ' · SWEEP BONUS! 🔥' : ''}</p>`;
        case 'over':
          return `<div class="big pop-in">${v.rank === 1 ? '🏆 You won!' : `You placed #${v.rank}`}</div><p class="center muted">${v.score} points</p>`;
      }
      return '';
    },
    mount(el, v) {
      const f = el.querySelector('#answer');
      if (f) f.onsubmit = async e => {
        e.preventDefault();
        f.querySelector('button').disabled = true;
        const r = await send('answer', { text: el.querySelector('#text').value });
        if (r.error) f.querySelector('button').disabled = false; else Sfx.play('ding');
      };
      el.querySelectorAll('.options button').forEach(b => b.onclick = async () => {
        el.querySelectorAll('.options button').forEach(x => x.disabled = true);
        const r = await send('vote', { id: b.dataset.id });
        if (r.error) el.querySelectorAll('.options button').forEach(x => x.disabled = false); else Sfx.play('ding');
      });
      if (v.phase === 'results' && v.mine && v.mine.votes) Sfx.play('good');
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  },
};
