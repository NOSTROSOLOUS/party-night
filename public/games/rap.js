(() => {
  const money = n => '$' + Number(n || 0).toLocaleString('en-US');
  const verseHTML = (lines, cls = '') => `<div class="rap-verse ${cls}">${lines.map(l => `<div class="bar">${esc(l)}</div>`).join('')}</div>`;

  // ---------- TV voice: the browser reads each line aloud (Windows has built-in voices) ----------
  let voices = [];
  const loadVoices = () => { try { voices = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); } catch { voices = []; } };
  if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  function speak(lines, no, onLine) {
    if (!('speechSynthesis' in window) || Sfx.muted) return false;
    speechSynthesis.cancel();
    const pitch = [0.7, 1.1, 0.5, 1.35, 0.9][no % 5]; // a different "rapper" voice for each verse
    lines.forEach((l, i) => {
      const u = new SpeechSynthesisUtterance(l.replace(/[()]/g, ''));
      if (voices.length) u.voice = voices[no % voices.length];
      u.rate = 1.1; u.pitch = pitch; u.volume = 1;
      u.onstart = () => onLine(i);
      speechSynthesis.speak(u);
    });
    return true;
  }
  const stopVoice = () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); };

  // ---------- host (TV) ----------
  let lastFire = 0, lastBoo = 0, timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const host = {
    // leaving a performance (or the game ending mid-verse) stops the line timers and the voice
    unmount() { timers.forEach(clearTimeout); timers = []; stopVoice(); },
    key: v => `${v.phase}|${v.round}|${v.perform ? v.perform.no : 0}`,
    html(v) {
      const head = `<div class="center muted">Round ${v.round} of ${v.rounds}</div>`;
      switch (v.phase) {
        case 'write':
          return `${head}<div class="prompt big-prompt pop-in">✍️ Write your verses!</div>
            <p class="center muted">Everyone writes a 4-line roast of the player on their phone. Fill in the blank, then make the next line rhyme.<br>
              This round pays <b>${money(v.pots.share)}</b> split by votes, plus <b>${money(v.pots.cheer)}</b> for the most 🔥.</p>
            <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${this.status(v)}</div>`;
        case 'perform': {
          const p = v.perform;
          return `<div class="center muted">Round ${v.round} · Verse ${p.no} of ${p.of} · roasting ${chip(p.target)}</div>
            <div class="rap-mic">🎤</div>
            <div class="now-line" id="nowLine"></div>
            <div class="line-dots">${p.lines.map((_, i) => `<i data-d="${i}"></i>`).join('')}</div>
            <div class="react-bar"><span id="fireN">🔥 ${p.fire}</span><span id="booN">👎 ${p.boo}</span></div>
            <div class="center muted small">Who wrote it? Find out after the vote. Mash 🔥 or 👎 on your phone!</div><div id="floaters"></div>`;
        }
        case 'vote':
          return `${head}<div class="center"><b>Which verse was the best?</b> Vote on your phone! <span class="timer"></span></div>${timebar()}
            <div class="verse-grid">${v.options.map((o, i) => `<div class="verse-card pop-in" style="animation-delay:${i * 0.05}s">
              <span class="num">${o.no}</span><div class="muted small">roasting ${esc(o.target)}</div>${verseHTML(o.lines)}</div>`).join('')}</div>
            <div id="status" class="center muted">${this.status(v)}</div>`;
        case 'results':
          return `${head}<h2 class="center">And the verses were written by…</h2>
            <div class="verse-results">${v.results.map((r, i) => `<div class="verse-card result slide-in ${r.winner ? 'won' : ''}" style="animation-delay:${0.3 + i * 0.25}s">
              ${r.winner ? '<span class="crown">👑</span>' : ''}
              <div class="by">${avatarHTML(r.by, 'lg')}<div><b>${esc(r.by.name)}</b><div class="muted small">roasting ${esc(r.target)}</div></div></div>
              ${verseHTML(r.lines)}
              <div class="stats"><span>${plural(r.votes, 'vote')}</span><span>🔥 ${r.fire}</span>${r.cheer ? '<span class="badge">🔥 bonus</span>' : ''}<b class="cash">${r.pay < 0 ? '−' + money(-r.pay) : '+' + money(r.pay)}</b></div>
            </div>`).join('')}</div>`;
        case 'standings':
          return `<h2 class="center">${v.round >= v.rounds ? 'Final round done!' : `After round ${v.round}`}</h2>${scoreList(v.scoreboard)}
            <div class="center muted">${v.round >= v.rounds ? 'Results' : `Round ${v.round + 1} (bigger payouts!)`} in <span class="timer"></span></div>`;
        case 'over': {
          const w = v.scoreboard[0];
          return `<div class="center">${avatarHTML(w, 'xl')}</div><div class="winner pop-in">🎤 ${esc(w.name)} runs this town!</div>${scoreList(v.scoreboard)}
            <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
        }
      }
      return '';
    },
    status(v) {
      if (v.phase === 'write') return v.players.map(p => chip(p, p.done ? 'done' : 'waiting')).join('');
      if (v.phase === 'vote') return `${v.votesCast} / ${v.votesNeeded} voted`;
      return '';
    },
    mount(el, v) {
      timers.forEach(clearTimeout); timers = [];
      stopVoice();
      if (v.phase === 'perform') {
        const p = v.perform;
        lastFire = p.fire; lastBoo = p.boo;
        const totalMs = v.timeLeft || 12000;
        const introMs = Math.min(p.introBar * 1000, totalMs * 0.2);
        Sfx.beat(totalMs / 1000 + 0.5);
        Sfx.play('scratch');
        // only the line being said is on screen
        let cur = -1;
        const showLine = i => {
          if (i <= cur) return;
          cur = i;
          el.querySelector('#nowLine').innerHTML = `<span class="line-pop">${esc(p.lines[i])}</span>`;
          el.querySelectorAll('[data-d]').forEach(d => d.classList.toggle('on', Number(d.dataset.d) <= i));
        };
        // no voice (or it never starts): show each line for a share of the time, weighted by its length
        const mountedAt = Date.now();
        const byTimer = () => {
          const left = Math.max(1000, totalMs - (Date.now() - mountedAt) - 500);
          const lens = p.lines.map(l => Math.max(12, l.length)), sum = lens.reduce((a, b) => a + b, 0);
          let at = 0;
          p.lines.forEach((l, i) => { const t = at; later(t, () => showLine(i)); at += left * lens[i] / sum; });
        };
        later(introMs, () => {
          if (!speak(p.lines, p.no, showLine)) return byTimer();
          later(2500, () => { if (cur < 0) { stopVoice(); byTimer(); } });
        });
      }
      if (v.phase === 'vote') Sfx.play('drum');
      if (v.phase === 'results') { Sfx.play('fanfare'); later(800, () => confetti(70)); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = this.status(v); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
      if (v.phase === 'perform' && el.querySelector('#fireN')) {
        const f = v.perform.fire, b = v.perform.boo;
        const box = el.querySelector('#floaters');
        const burst = (emoji, count) => {
          for (let i = 0; i < Math.min(count, 12); i++) {
            const e = document.createElement('span');
            e.className = 'floater'; e.textContent = emoji;
            e.style.left = (8 + Math.random() * 84) + 'vw';
            e.style.animationDelay = (i * 0.05) + 's';
            box.appendChild(e);
            setTimeout(() => e.remove(), 2200);
          }
        };
        if (f > lastFire) { burst('🔥', f - lastFire); Sfx.play('fire'); }
        if (b > lastBoo) { burst('👎', b - lastBoo); Sfx.play('boo'); }
        lastFire = f; lastBoo = b;
        el.querySelector('#fireN').textContent = `🔥 ${f}`;
        el.querySelector('#booN').textContent = `👎 ${b}`;
      }
    },
  };

  // ---------- phone ----------
  let autoTimer = null;
  const player = {
    unmount() { clearInterval(autoTimer); },
    key: v => `${v.phase}|${v.round}|${v.write ? v.write.step : ''}|${v.perform ? v.perform.no : ''}|${v.canVote}|${v.voted}`,
    html(v) {
      switch (v.phase) {
        case 'write': {
          const w = v.write;
          if (!w) return '';
          const sofar = w.lines.filter(l => l != null);
          const target = `<div class="rival">${avatarHTML(w.opp, 'lg')}<div><div class="muted small">Your roast target this round</div><b>${esc(w.opp.name)}</b></div></div>`;
          const verse = sofar.length ? verseHTML(sofar, 'mine') : '';
          if (w.step >= 4) return `${target}<div class="big pop-in">Verse locked in 🔒</div>${verse}<p class="center muted">Waiting for the others…</p>`;
          if (w.step === 0 || w.step === 2) {
            return `${target}<div class="muted small">Line ${w.step + 1} of 4 · <span class="timer"></span></div>${verse}
              <form id="rf" class="card rap-form"><div class="prompt">${esc(w.hint)}</div>
                <div class="muted small">You won't see the line until you lock it in. Pick something fun to rhyme with!</div>
                <input id="rt" maxlength="30" autocomplete="off" placeholder="Type a word or phrase"><button>Lock it in 🔒</button></form>`;
          }
          return `${target}<div class="muted small">Line ${w.step + 1} of 4 · <span class="timer"></span></div>${verse}
            <form id="rf" class="card rap-form"><div class="prompt">Now write a line that rhymes with <span class="rhyme">${esc(w.rhyme)}</span></div>
              <div class="muted small">Roast ${esc(w.opp.name)}!</div>
              <textarea id="rt" maxlength="80" rows="2" autocomplete="off" placeholder="Your line…"></textarea><button>Drop it 🎤</button></form>`;
        }
        case 'perform': {
          const p = v.perform;
          if (v.myVerse) return `<div class="big pop-in">That's YOUR verse! 🤫</div><p class="center muted">Keep a straight face. Nobody knows it's you… yet.</p>`;
          return `<div class="center muted">Verse ${p.no} of ${p.of} · roasting <b>${esc(p.target.name)}</b></div>
            <p class="center muted small">Mash the buttons!</p>
            <div class="react-btns"><button data-r="fire">🔥<small>Fire</small></button><button class="danger" data-r="boo">👎<small>Boo</small></button></div>`;
        }
        case 'vote':
          if (!v.canVote) return '<div class="big pop-in">Vote in! 🗳️</div><p class="center muted">Waiting for the others…</p>';
          return `<div class="prompt center">Tap the best verse</div><div class="muted small center">(yours isn't here)</div>
            <div class="verse-pick">${v.options.map(o => `<button data-no="${o.no}"><span class="num">${o.no}</span>${verseHTML(o.lines)}</button>`).join('')}</div>`;
        case 'results': {
          const m = v.mine;
          if (!m) return '<div class="big">Results on the big screen!</div>';
          return `<div class="big pop-in">${m.winner ? '👑 Best verse!' : `Your verse placed #${m.rank}`}</div>
            <p class="center">${plural(m.votes, 'vote')} · ${m.pay < 0 ? '−' + money(-m.pay) : '+' + money(m.pay)}${m.cheer ? ' (with the 🔥 bonus)' : ''}</p>`;
        }
        case 'standings':
        case 'over': {
          const rank = v.scoreboard.findIndex(p => p.name === S.me.name) + 1;
          return `<div class="big pop-in">${v.phase === 'over' ? (rank === 1 ? '🏆 You won!' : `You placed #${rank}`) : `You're #${rank}`}</div>
            <p class="center">${money(v.cash)}</p>`;
        }
      }
      return '';
    },
    mount(el, v) {
      clearInterval(autoTimer);
      const form = el.querySelector('#rf');
      if (form) {
        const w = v.write, type = w.step === 0 || w.step === 2 ? 'word' : 'line';
        const input = el.querySelector('#rt');
        let busy = false;
        const go = async () => {
          if (busy || !input.value.trim()) return;
          busy = true;
          const r = await send(type, { round: v.round, text: input.value });
          busy = false;
          if (!r.error) { Sfx.play(type === 'word' ? 'ding' : 'scratch'); buzz(20); }
        };
        form.onsubmit = e => { e.preventDefault(); go(); };
        if (type === 'line') input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
        input.focus();
        // at the buzzer, send whatever is typed (the game fills in the rest)
        autoTimer = setInterval(() => { if (Clock.deadline && Clock.left() < 1500) { clearInterval(autoTimer); go(); } }, 250);
      }
      el.querySelectorAll('[data-r]').forEach(b => {
        b.onpointerdown = e => {
          e.preventDefault();
          send('react', { kind: b.dataset.r });
          Sfx.play(b.dataset.r === 'boo' ? 'boo' : 'fire'); buzz(10);
          b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
        };
      });
      el.querySelectorAll('[data-no]').forEach(b => b.onclick = async () => {
        el.querySelectorAll('[data-no]').forEach(x => { x.disabled = true; x.classList.toggle('on', x === b); });
        const r = await send('vote', { no: Number(b.dataset.no) });
        if (r.error) el.querySelectorAll('[data-no]').forEach(x => x.disabled = false); else Sfx.play('ding');
      });
      if (v.phase === 'results' && v.mine && v.mine.winner) { Sfx.play('fanfare'); confetti(60); }
    },
    update() {},
  };

  Games.rap = {
    intro: {
      emoji: '🎤', title: 'Bar Fight',
      rules: [
        'Every round, your phone gives you someone to <b>roast</b>.',
        'Fill in a blank (like "a food") without seeing the line it goes into. Then the full line appears and you write the next line: make it <b>rhyme</b>.',
        'Do it twice for a 4-line verse. Then every verse is performed here, one line at a time, with no names.',
        'Mash <b>🔥 Fire</b> or <b>👎 Boo</b> on your phone during each verse, then vote for the best one. The authors are revealed at the end of the round!',
        'Cash = your share of the votes + a bonus for the most 🔥. Payouts grow every round. 3 rounds.',
      ],
    },
    host,
    player,
  };
})();
