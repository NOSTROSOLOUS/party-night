(() => {
  const status = list => list.map(p => chip(p, p.done ? 'done' : 'waiting')).join('');

  // ---------- host (TV) ----------
  let timers = [];
  const host = {
    key: v => `${v.phase}|${v.round}`,
    unmount() { timers.forEach(clearTimeout); timers = []; },
    html(v) {
      const head = `<div class="center muted">Question ${v.round} of ${v.rounds}</div>`;
      switch (v.phase) {
        case 'answer':
          return `${head}<div class="prompt big-prompt pop-in">${esc(v.prompt)}</div>
            <p class="center">Don't be clever. Type what you think <b>most people</b> will say!</p>
            <div class="center"><span class="bounce" style="font-size:4em">🐑</span></div>
            <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${status(v.players)}</div>`;
        case 'reveal': {
          const max = Math.max(1, ...v.groups.map(gr => gr.size));
          return `${head}<div class="prompt">${esc(v.prompt)}</div>
            <div class="herd-groups">${v.groups.map((gr, i) => `
              <div class="herd-group ${gr.herd ? 'herd' : ''} ${gr.size === 1 ? 'alone' : ''}" style="animation-delay:${i * 0.5}s">
                <div class="herd-bar" style="width:${Math.max(8, (gr.size / max) * 100)}%"></div>
                <div class="herd-label"><b>${esc(gr.label)}</b>${gr.herd ? ' <span class="herd-tag">🐑 THE HERD</span>' : ''}<span class="herd-size">×${gr.size}</span></div>
                <div class="herd-people">${gr.people.map(p => chip(p)).join('')}</div>
              </div>`).join('') || '<p class="center muted">Nobody answered 😴</p>'}</div>
            ${v.sheep ? `<div class="herd-sheep pop-in" style="animation-delay:${v.groups.length * 0.5 + 0.3}s">🖤🐑 Black Sheep: ${chip(v.sheep)} <b>−${v.sheepPenalty}</b></div>` : ''}`;
        }
        case 'standings':
          return `<h2 class="center">Standings after ${v.round} questions</h2>${scoreList(v.scoreboard)}
            <div class="center muted">Next question in <span class="timer"></span></div>`;
        case 'over': {
          const w = v.scoreboard[0];
          return `<div class="center">${avatarHTML(w, 'xl')}</div><div class="winner pop-in">🐑 ${esc(w.name)} is the ultimate sheep!</div>${scoreList(v.scoreboard)}
            <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
        }
      }
      return '';
    },
    mount(el, v) {
      this.unmount();
      if (v.phase === 'answer') Sfx.play('reveal');
      if (v.phase === 'reveal') {
        v.groups.forEach((gr, i) => timers.push(setTimeout(() => Sfx.play(gr.herd ? 'airhorn' : gr.size > 1 ? 'ding' : 'tap'), i * 500 + 150)));
        if (v.sheep) timers.push(setTimeout(() => Sfx.play('boo'), v.groups.length * 500 + 400));
        if (v.groups.length === 1 && v.groups[0].size > 2) timers.push(setTimeout(() => confetti(80), 600));
      }
      if (v.phase === 'standings') Sfx.play('drum');
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s && v.players) { const h = status(v.players); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
    },
  };

  // ---------- phone ----------
  let draft = { round: 0, text: '' };
  const player = {
    key: v => `${v.phase}|${v.round}|${v.myAnswer ? 1 : 0}`,
    html(v) {
      switch (v.phase) {
        case 'answer':
          if (v.myAnswer) return `<div class="big pop-in">Answer locked 🔒</div><div class="card center"><b>${esc(v.myAnswer)}</b></div>
            <p class="center muted">Waiting for the herd… <span class="timer"></span></p>`;
          return `<div class="muted small">Question ${v.round} of ${v.rounds} · <span class="timer"></span></div>
            <div class="prompt">${esc(v.prompt)}</div>
            <form id="ansForm"><input id="ans" maxlength="${v.maxLen}" autocomplete="off" placeholder="What will MOST people say?"><button>Lock it in 🐑</button></form>`;
        case 'reveal': {
          let msg;
          if (!v.myAnswer) msg = 'You didn\'t answer 😴';
          else if (v.isSheep) msg = `🖤🐑 Black Sheep! −${v.sheepPenalty}`;
          else if (!v.matched) msg = 'Nobody agreed with you 😬';
          else msg = `${v.matched} ${v.matched === 1 ? 'person' : 'people'} agreed! ${pts(v.gained)}`;
          return `<div class="big pop-in">${msg}</div>
            ${v.inHerd ? '<p class="center">🐑 You\'re in the herd! (bonus included)</p>' : ''}
            <p class="center muted">You said <b>${esc(v.myAnswer || '…')}</b> · #${v.rank} with ${v.score}</p>`;
        }
        case 'standings':
        case 'over':
          return `<div class="big pop-in">${v.rank === 1 ? '🏆 You\'re in the lead!' : `You're #${v.rank}`}</div><p class="center muted">${v.score} points</p>`;
      }
      return '';
    },
    mount(el, v) {
      const f = el.querySelector('#ansForm');
      if (f) {
        const inp = f.querySelector('input');
        if (draft.round === v.round) inp.value = draft.text; else draft = { round: v.round, text: '' };
        inp.oninput = () => { draft.text = inp.value; };
        f.onsubmit = async e => {
          e.preventDefault();
          if (!inp.value.trim()) return toast('Type an answer');
          const r = await send('answer', { round: v.round, text: inp.value });
          if (!r.error) { Sfx.play('ding'); buzz(30); }
        };
      }
      if (v.phase === 'reveal') { if (v.isSheep) { Sfx.play('boo'); buzz(200); } else if (v.gained > 0) Sfx.play('good'); }
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.herd = {
    intro: {
      emoji: '🐑', title: 'Groupthink',
      rules: [
        'Everyone answers the same question. The goal: say what <b>everyone else</b> says.',
        'Matching answers are grouped (spelling slips, capitals and plurals don\'t matter).',
        'You get <b>+100 for every other person</b> who said the same thing as you.',
        'The biggest group is <b>the Herd</b>: +100 bonus each.',
        'If exactly one person ends up all alone, they\'re the <b>Black Sheep</b>: −100. Be boring. Fit in.',
      ],
    },
    host,
    player,
  };
})();
