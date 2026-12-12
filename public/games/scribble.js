(() => {
  const TITLES = { write: '✍️ Everyone: write something weird to draw', draw: '🎨 Everyone is drawing!', guess: '🤔 Everyone: describe the drawing' };
  let autoTimer = null;

  function entryCard(e, cls = '') {
    const body = e.type === 'draw'
      ? (e.img ? `<img src="${e.img}" alt="drawing">` : '<div class="nodraw">(nothing drawn)</div>')
      : `<div class="said">“${esc(e.text)}”</div>`;
    return `<div class="sc-card ${e.type} ${cls}">${body}<div class="by">${chip(e.by)} ${e.type === 'draw' ? 'drew' : 'wrote'}</div></div>`;
  }

  const host = {
    key: v => (v.phase === 'reveal' ? `reveal|${v.reveal.chain}|${v.reveal.shown}` : `${v.phase}|${v.step}`),
    html(v) {
      if (['write', 'draw', 'guess'].includes(v.phase)) {
        return `<div class="center muted">Step ${v.step + 1} of ${v.steps}</div>
          <div class="prompt big-prompt pop-in">${TITLES[v.phase]}</div>
          <div class="center"><span class="bounce" style="font-size:4em">${v.phase === 'draw' ? '🖍️' : '📝'}</span></div>
          <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${this.status(v)}</div>`;
      }
      if (v.phase === 'reveal') {
        const r = v.reveal;
        if (!r.shown) {
          return `<div class="center muted">Chain ${r.chain + 1} of ${r.chains}</div>
            <div class="winner pop-in">${chip(r.owner, 'xl')}'s chain</div>`;
        }
        const cur = r.entries[r.shown - 1], prev = r.entries[r.shown - 2];
        return `<div class="center muted">${chip(r.owner)}'s chain · ${r.shown} / ${r.total}</div>
          <div class="sc-stage">${prev ? entryCard(prev, 'prev') + '<div class="arrow">➜</div>' : ''}${entryCard(cur, 'pop-in')}</div>
          <div class="sc-strip">${r.entries.map((e, i) => `<div class="mini ${i === r.shown - 1 ? 'on' : ''}">${e.type === 'draw' ? (e.img ? `<img src="${e.img}" alt="">` : '∅') : `<span>${esc(e.text)}</span>`}</div>`).join('')}</div>`;
      }
      if (v.phase === 'over') {
        return `<div class="winner pop-in">🎉 That's a wrap!</div><p class="center muted">Hope you laughed. Back to the lobby in <span class="timer"></span></p>`;
      }
      return '';
    },
    status(v) { return (v.players || []).map(p => chip(p, p.done ? 'done' : 'waiting')).join(''); },
    mount(el, v) { if (v.phase === 'reveal') Sfx.play(v.reveal.shown ? 'reveal' : 'drum'); },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = this.status(v); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
    },
  };

  const player = {
    unmount() { clearInterval(autoTimer); },
    key: v => `${v.phase}|${v.step}|${v.submitted}`,
    html(v) {
      if (v.submitted) return '<div class="big pop-in">Sent! ✅</div><p class="center muted">Waiting for the others…</p>';
      const step = `<div class="muted small">Step ${v.step + 1} of ${v.steps}</div>`;
      switch (v.phase) {
        case 'write':
          return `${step}<div class="prompt">Write something for the next person to draw</div>
            <form id="sc"><input id="txt" maxlength="80" autocomplete="off" placeholder="A cat running for president"><button>Send</button></form>`;
        case 'draw':
          return `${step}<div class="muted small">Draw this:</div><div class="prompt">${esc(v.given ? v.given.text : '')}</div>
            <div id="pad"></div><button id="sendDraw" class="wide">Send drawing</button>`;
        case 'guess':
          return `${step}<div class="prompt">What is this?</div>
            ${v.given && v.given.img ? `<img class="given" src="${v.given.img}" alt="drawing">` : '<div class="nodraw">(they didn\'t draw anything, make something up!)</div>'}
            <form id="sc"><input id="txt" maxlength="80" autocomplete="off" placeholder="Describe it"><button>Send</button></form>`;
        case 'reveal':
        case 'over':
          return '<div class="big">👀 Watch the big screen!</div>';
      }
      return '';
    },
    mount(el, v) {
      clearInterval(autoTimer);
      if (v.submitted || !['write', 'draw', 'guess'].includes(v.phase)) return;
      let sent = false;
      let pad = null;
      const submit = async auto => {
        if (sent) return;
        sent = true;
        const data = { step: v.step, auto };
        if (pad) data.img = pad.isEmpty() ? null : pad.toDataURL();
        else data.text = el.querySelector('#txt').value;
        const r = await send('submit', data);
        if (r.error) sent = false; else Sfx.play('ding');
      };
      if (v.phase === 'draw') {
        pad = DrawPad(el.querySelector('#pad'));
        el.querySelector('#sendDraw').onclick = () => submit(false);
      } else {
        const f = el.querySelector('#sc');
        f.onsubmit = e => { e.preventDefault(); if (el.querySelector('#txt').value.trim()) submit(false); };
      }
      autoTimer = setInterval(() => { if (Clock.deadline && Clock.left() < 1200) { clearInterval(autoTimer); submit(true); } }, 200);
    },
  };

  Games.scribble = {
    intro: {
      emoji: '✏️', title: 'Scribble Chain',
      rules: [
        'Everyone secretly writes something silly to draw.',
        'It gets passed to a random player who draws it, then to another who describes the drawing, and so on.',
        'You only ever see the one thing right before you, and a chain never comes back to you. Every chain ends on a drawing.',
        'At the end, every chain is replayed here on the big screen. No points, just chaos!',
      ],
    },
    host,
    player,
  };
})();
