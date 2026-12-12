(() => {
  const hearts = s => '❤️'.repeat(Math.max(0, s.lives)) + '🖤'.repeat(Math.max(0, s.max - s.lives));
  const seatsHTML = v => v.seats.map(s => `<div class="fz-seat ${s.holding ? 'hot' : ''} ${s.lives <= 0 ? 'dead' : ''}">${s.holding ? '<span class="fz-mini">💣</span>' : ''}${avatarHTML(s, 'lg')}
    <b>${esc(s.name)}</b><small>${s.lives <= 0 ? '💀' : hearts(s)}</small></div>`).join('');
  const typed = (text, chunk) => {
    const t = esc(text || ''), c = (chunk || '').toLowerCase();
    if (!c || !text || !text.includes(c)) return t || '<span class="muted">…</span>';
    const i = text.indexOf(c);
    return `${esc(text.slice(0, i))}<mark>${esc(text.slice(i, i + c.length))}</mark>${esc(text.slice(i + c.length))}`;
  };
  const levelHTML = v => `<span class="fz-level l${v.level}">${v.levelEmoji} Level ${v.level + 1}: ${esc(v.levelName)}${v.minLen > 3 ? ` · ${v.minLen}+ letters` : ''}</span>`;
  let chunkNow = '';
  function showTyping(d) {
    const el = document.getElementById('fzTyping');
    if (!el) return;
    el.innerHTML = typed(d.typing, chunkNow);
    el.classList.toggle('bad', !!d.bad);
    const why = document.getElementById('fzWhy');
    if (why) why.textContent = d.bad || '';
    if (d.bad) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); if (document.querySelector('.host')) Sfx.play('buzz'); }
  }

  // ---------- host (TV) ----------
  let lastLevel = 0;
  const host = {
    key: v => `${v.phase}|${v.turns}`,
    html(v) {
      if (v.phase === 'over') return overHTML(v, w => `💣 ${esc(w.name)} survived the Fuse Box!`, 'words')
        + (v.longest ? `<div class="center muted">Longest word: <b>${esc(v.longest.word.toUpperCase())}</b> by ${esc(v.longest.name)}</div>` : '');
      if (v.phase === 'boom') {
        const b = v.boomOn;
        return `<div class="fz-boom">💥</div><div class="winner pop-in">${esc(b.line.replace(/[.!]$/, ''))}! ${esc(b.name)} ${b.out ? 'is OUT 💀' : `loses a life (${b.lives} left)`}</div>
          <div class="center muted">The letters were <b>${esc(b.chunk.toUpperCase())}</b></div><div class="fz-seats">${seatsHTML(v)}</div>`;
      }
      return `<div class="fz-main">
          <div class="center">${levelHTML(v)}</div>
          <div class="fz-bomb"><span class="fz-spark"></span>💣<div class="fz-chunk">${esc(v.chunk)}</div></div>
          <div class="fz-who">${chip(v.holder, 'xl')} <span class="timer huge"></span></div>${timebar()}
          <div class="fz-typing" id="fzTyping">${typed(v.typing, v.chunk)}</div><div class="fz-why" id="fzWhy"></div>
          <div class="fz-last">${v.last ? `✅ ${esc(v.last.name)}: <b>${typed(v.last.word, v.last.chunk)}</b>` : `Type a word containing <b>${esc(v.chunk)}</b> in ${v.turnSec} seconds!`}</div>
        </div><div class="fz-seats" id="fzSeats">${seatsHTML(v)}</div>`;
    },
    mount(el, v) {
      chunkNow = v.chunk;
      if (v.phase === 'live') {
        if (v.level > lastLevel) { Sfx.play('airhorn'); toast(`${v.levelEmoji} Level ${v.level + 1}: ${v.levelName}!`); } else if (v.last) Sfx.play('good');
        lastLevel = v.level;
      }
      if (v.phase === 'boom') { Sfx.play('airhorn'); el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 600); }
      if (v.phase === 'over') { lastLevel = 0; Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#fzSeats');
      if (s) s.innerHTML = seatsHTML(v);
    },
  };

  // ---------- phone ----------
  let sendTimer = null, pending = null;
  const player = {
    key: v => `${v.phase}|${v.turns}|${v.out}`,
    html(v) {
      if (v.phase === 'over') return phoneRankHTML(v, 'words');
      if (v.phase === 'boom') return `<div class="big pop-in">${v.boomOn.name === S.me.name ? (v.boomOn.out ? '💀 You\'re out!' : '💥 You got blown up!') : `💥 ${esc(v.boomOn.name)} blew up!`}</div>
        <p class="center">${v.out ? 'Spectating now 👻' : `Lives: ${'❤️'.repeat(v.lives)}`}</p>`;
      if (v.out) return `<div class="big">👻 You're out</div><p class="center">Watch the TV and enjoy the chaos.</p>`;
      if (!v.myTurn) return `<div class="center">${levelHTML(v)}</div><div class="center">💣 ${esc(v.holder.name)} has the bomb <span class="timer"></span></div>
        <div class="fz-chunk small">${esc(v.chunk)}</div>
        <div class="fz-typing" id="fzTyping">${typed(v.typing, v.chunk)}</div><p class="center muted">Think of a word now, it might be you next! · ${'❤️'.repeat(v.lives)}</p>`;
      return `<div class="center fz-mine">💣 YOUR TURN! <span class="timer"></span></div>${timebar()}<div class="fz-chunk">${esc(v.chunk)}</div>
        <form id="fzForm"><input id="fzIn" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="${v.maxLen}" placeholder="a word with ${esc(v.chunk)}…"><button>Pass it! 💨</button></form>
        <div class="fz-why" id="fzWhy">${v.minLen > 3 ? `${v.minLen}+ letters now!` : ''}</div>`;
    },
    mount(el, v) {
      chunkNow = v.chunk;
      const f = el.querySelector('#fzForm');
      if (f) {
        const inp = f.querySelector('input');
        inp.focus(); setTimeout(() => inp.focus(), 50);
        buzz([60, 40, 60]); Sfx.play('tick');
        inp.oninput = () => {
          pending = inp.value;
          if (!sendTimer) sendTimer = setTimeout(() => { sendTimer = null; send('type', { text: pending }); }, 100);
        };
        f.onsubmit = async e => {
          e.preventDefault();
          const r = await send('word', { text: inp.value });
          if (r.error) { inp.select(); buzz(150); Sfx.play('buzz'); el.querySelector('#fzWhy').textContent = r.error; } else Sfx.play('good');
        };
      }
      if (v.phase === 'boom' && v.boomOn.name === S.me.name) { buzz(400); Sfx.play('airhorn'); }
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.fuse = {
    onStream(d) { if (d.typing != null) showTyping(d); },
    intro: {
      emoji: '💣', title: 'Fuse Box',
      rules: [
        'When the 💣 comes to you, you get a few letters, like <b>ING</b>.',
        'You have <b>5 seconds</b> to type a real word that contains them (<b>singer</b>, <b>kingdom</b>…) and pass it on.',
        'Too slow? It blows up in your hands: you lose a life (3 each). Everyone watches you type on the TV. 😈',
        'The letters get nastier as the game goes on, and later levels need longer words.',
        'No repeats. Places, planets and brands count too. Last one standing wins.',
      ],
    },
    host,
    player,
  };
})();
