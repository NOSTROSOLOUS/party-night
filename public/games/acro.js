(() => {
  // same word rules as the server: capitals, punctuation and plurals don't make a word "new"
  const singular = w => (w.length > 3 && /ies$/.test(w) ? w.slice(0, -3) + 'y'
    : w.length > 3 && /(s|x|z|ch|sh)es$/.test(w) ? w.slice(0, -2)
    : w.length > 3 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w);
  const wordKey = w => singular(String(w).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''));
  const firstLetter = w => (String(w).normalize('NFD').match(/[a-z0-9]/i) || [''])[0].toUpperCase();

  const tiles = (acr, cls = '') => `<div class="acro-tiles ${cls}">${[...acr].map((l, i) => `<span class="acro-tile" style="animation-delay:${i * 0.08}s">${l}</span>`).join('')}</div>`;
  const answerHTML = (words, cls = '') => `<div class="acro-answer ${cls}">${words.map((w, i) => `<span style="animation-delay:${i * 0.18}s"><b>${esc(w.slice(0, 1))}</b>${esc(w.slice(1))}</span>`).join(' ')}</div>`;
  const burnedHTML = v => `<div class="acro-burn">${Object.entries(v.burned).map(([l, ws]) => `<div><h4>${l} <small>${ws.length}</small></h4>${ws.slice().reverse().map(w => `<s>${esc(w)}</s>`).join('')}</div>`).join('')}</div>`;
  const playersHTML = v => `<div class="acro-players">${v.players.map(p => chip(p, p.out ? 'offline acro-dead' : p.turn ? 'acro-now' : '')).join('')}</div>`;
  // the answerer's turn clock keeps running during the vote: count it down locally
  const clockHTML = v => (v.clockLeftMs != null ? `<b class="acro-clock" data-end="${Date.now() + v.clockLeftMs}">${Math.ceil(v.clockLeftMs / 1000)}s</b>` : '');
  const tickClocks = el => el.querySelectorAll('.acro-clock').forEach(c => {
    const s = Math.max(0, Math.ceil((Number(c.dataset.end) - Date.now()) / 1000));
    c.textContent = `${s}s`;
    c.classList.toggle('urgent', s <= 5);
  });
  let hostTick = null;
  const historyHTML = v => v.history.length ? `<div class="acro-history">${v.history.map(h => `<div>${chip(h)}${answerHTML(h.words, 'small')}</div>`).join('')}</div>` : '<p class="muted center">No answers yet. Every word you use gets burned!</p>';

  const host = {
    key: v => `${v.phase}|${v.rotation}|${v.current ? v.current.name : ''}|${v.retry}`,
    html(v) {
      const head = `<div class="center muted">Round ${v.rotation} · <b>${v.turnSecs}s</b> turns · ${plural(v.left, 'player')} left · ${plural(v.burnedCount, 'word')} burned <span class="timer"></span></div>`;
      switch (v.phase) {
        case 'turn':
          return `${head}${tiles(v.acronym, 'big')}
            <div class="acro-main">
              <div class="acro-stage pop-in">${avatarHTML(v.current, 'xl')}
                <div class="acro-who" style="color:${v.current.color}">${esc(v.current.name)}</div>
                <div class="muted">${v.retry ? '❌ Rejected! Try again, the clock is still running…' : 'is on the clock… ⏳'}</div>${timebar()}</div>
              <div class="acro-side"><h3>Recent answers</h3>${historyHTML(v)}</div>
            </div>
            <h3 class="center">🔥 Burned words: nobody can use these again</h3>${burnedHTML(v)}${playersHTML(v)}`;
        case 'vote':
          return `${head}${tiles(v.acronym)}
            <div class="center">${chip(v.answer.who)} says ${v.acronym} stands for…</div>
            ${answerHTML(v.answer.words, 'huge')}
            <div class="center acro-q">Is that legit? Vote on your phone. <b>Everyone</b> has to say ❌ to throw it out.</div>
            <div class="center">⏳ ${esc(v.answer.who.name)}'s clock is still running: ${clockHTML(v)}</div>
            <div class="center muted" id="votes">${v.votes.cast} / ${v.votes.needed} voted</div>${timebar()}${playersHTML(v)}`;
        case 'verdict': {
          const d = v.verdict;
          return `${head}${tiles(v.acronym)}${answerHTML(d.words, `huge ${d.ok ? 'burning' : 'rejected'}`)}
            ${d.ok ? `<div class="verdict ok pop-in">✅ Accepted!<br><span>${d.words.length} more words burned 🔥</span></div>`
              : `<div class="verdict bad shake">❌ Unanimously rejected!<br><span>Back to ${esc(d.who.name)} with ${clockHTML(v)} left on the clock…</span></div>`}`;
        }
        case 'out':
          return `${head}${tiles(v.acronym)}
            <div class="acro-out pop-in">${avatarHTML(v.lastOut, 'xl')}<div class="winner" style="color:${v.lastOut.color}">💀 ${esc(v.lastOut.name)} is OUT!</div>
            <div class="muted">Couldn't fill in ${v.acronym} in time. Finishes #${v.lastOut.place}.</div></div>${playersHTML(v)}`;
        case 'over':
          return `${tiles(v.acronym)}<div class="winner pop-in">👑 ${v.winner ? `<span style="color:${v.winner.color}">${esc(v.winner.name)}</span> is the Last Acro Standing!` : 'Game over'}</div>
            <div class="center muted">${plural(v.burnedCount, 'word')} burned over ${plural(v.rotation, 'round')}</div>
            ${scoreList(v.scoreboard)}<div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
      }
      return '';
    },
    mount(el, v) {
      clearInterval(hostTick);
      if (v.clockLeftMs != null) hostTick = setInterval(() => tickClocks(el), 200);
      if (v.phase === 'out') { Sfx.play('boo'); setTimeout(() => Sfx.play('buzz'), 300); }
      if (v.phase === 'verdict') Sfx.play(v.verdict.ok ? 'fire' : 'buzz');
      if (v.phase === 'vote') Sfx.play('drum');
    },
    update(el, v) {
      const s = el.querySelector('#votes');
      if (s && v.votes) { const t = `${v.votes.cast} / ${v.votes.needed} voted`; if (s.textContent !== t) { s.textContent = t; Sfx.play('pop'); } }
    },
    unmount() { clearInterval(hostTick); },
  };

  let draft = { id: null, words: [] }, autoTimer = null, sending = false;
  const player = {
    key: v => `${v.phase}|${v.rotation}|${v.current ? v.current.name : ''}|${v.myTurn}|${v.canVote}|${v.voted}|${v.alive}|${v.retry}`,
    html(v, S) {
      const me = v.alive ? '' : `<div class="status">💀 You're out (#${v.place}), but you still vote!</div>`;
      switch (v.phase) {
        case 'turn': {
          if (!v.myTurn) return `${me}${tiles(v.acronym)}
            <div class="big">${v.upNext ? "You're up next! 😬" : `${esc(v.current.name)} is thinking…`}</div>
            <p class="center muted">${v.upNext ? 'Start planning your words now.' : 'Watch the big screen.'} <span class="timer"></span></p>
            <details class="acro-details"><summary>🔥 Burned words (${v.burnedCount})</summary>${burnedHTML(v)}</details>`;
          const id = `${v.acronym}|${v.rotation}`;
          if (draft.id !== id) draft = { id, words: [] };
          return `<div class="center"><b>Your turn!</b> ${v.retry ? '❌ They rejected it. Try again!' : 'One word per letter.'} <span class="timer"></span></div>${timebar()}
            <form id="acroForm" class="acro-inputs" autocomplete="off">
              ${[...v.acronym].map((l, i) => `<label><span>${l}</span><input data-i="${i}" maxlength="30" placeholder="${l}…" value="${esc(draft.words[i] || '')}" autocapitalize="words" spellcheck="false"><em></em></label>`).join('')}
              <button id="acroSend">Lock it in 🔒</button>
            </form>
            <p class="muted small center">No burned words, no word twice. If you run out of time you're OUT.</p>
            <details class="acro-details" open><summary>🔥 Burned words (${v.burnedCount})</summary>${burnedHTML(v)}</details>`;
        }
        case 'vote':
          if (v.canVote) return `${me}<div class="muted center">${esc(v.answer.who.name)} says ${v.acronym} stands for:</div>${answerHTML(v.answer.words)}
            <p class="center muted small">It's only thrown out if <b>everyone</b> says no.</p>
            <div class="vote-btns"><button data-vote="ok">✓ Legit</button><button class="danger" data-vote="bad">✗ Not legit</button></div>`;
          if (v.answer.who.name === S.me.name) return `${answerHTML(v.answer.words)}<div class="big">They're judging you… 🤞</div><p class="center">Your clock is still running: ${clockHTML(v)}<br><span class="muted small">If they reject it, you get only what's left. Start thinking of a backup!</span></p>`;
          return `${me}<div class="big">Vote in 🗳️</div><p class="center muted">Waiting for the others…</p>`;
        case 'verdict':
          return `${me}${answerHTML(v.verdict.words, v.verdict.ok ? '' : 'rejected')}<div class="verdict ${v.verdict.ok ? 'ok pop-in">✅ Accepted' : 'bad shake">❌ Rejected'}</div>`;
        case 'out':
          if (!v.alive && v.lastOut.name === S.me.name) return `<div class="big shake">💀 You're out!</div><p class="center muted">You finished #${v.place}. You still get to vote on everyone else.</p>`;
          return `${me}<div class="big">💀 ${esc(v.lastOut.name)} is out!</div><p class="center muted">${plural(v.left, 'player')} left.</p>`;
        case 'over':
          return `<div class="big pop-in">${v.rank === 1 ? '👑 You won!' : `You placed #${v.place || v.rank}`}</div><p class="center muted">${v.score} points</p>`;
      }
      return '';
    },
    mount(el, v, S) {
      clearInterval(autoTimer);
      sending = false;
      if (v.clockLeftMs != null) autoTimer = setInterval(() => tickClocks(el), 200);
      el.onclick = async e => {
        const b = e.target.closest('[data-vote]');
        if (!b) return;
        el.querySelectorAll('[data-vote]').forEach(x => x.disabled = true);
        const r = await send('vote', { invalid: b.dataset.vote === 'bad' });
        if (r.error) el.querySelectorAll('[data-vote]').forEach(x => x.disabled = false); else Sfx.play('tap');
      };
      if (v.phase === 'out' && !v.alive && v.lastOut.name === S.me.name) { Sfx.play('boo'); buzz([200, 100, 400]); }
      const f = el.querySelector('#acroForm');
      if (!f) return;
      Sfx.play('ding'); buzz([60, 60, 60]);
      const burned = new Set(Object.values(v.burned).flat().map(wordKey));
      const inputs = [...f.querySelectorAll('input')];
      const letters = [...v.acronym];
      const problems = () => {
        const seen = new Set();
        return inputs.map((inp, i) => {
          const w = inp.value.trim();
          if (!w) return 'empty';
          if (/\s/.test(w)) return 'One word only';
          if (firstLetter(w) !== letters[i]) return `Starts with ${letters[i]}`;
          const k = wordKey(w);
          if (burned.has(k)) return '🔥 Burned';
          if (seen.has(k)) return 'Used twice';
          seen.add(k);
          return null;
        });
      };
      const paint = () => {
        const p = problems();
        inputs.forEach((inp, i) => {
          const bad = p[i] && p[i] !== 'empty';
          inp.parentElement.classList.toggle('bad', !!bad);
          inp.parentElement.classList.toggle('good', !p[i]);
          inp.nextElementSibling.textContent = bad ? p[i] : '';
        });
        return p.every(x => !x);
      };
      const submit = async () => {
        if (sending) return;
        sending = true;
        const r = await send('answer', { words: inputs.map(i => i.value.trim()) });
        sending = false;
        if (!r.error) Sfx.play('whoosh');
      };
      inputs.forEach((inp, i) => {
        inp.oninput = () => { draft.words[i] = inp.value; paint(); };
        inp.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && i < inputs.length - 1 && inp.value.trim()) { e.preventDefault(); inputs[i + 1].focus(); } };
      });
      f.onsubmit = e => { e.preventDefault(); if (paint()) submit(); else toast('Fix the red words first'); };
      paint();
      (inputs.find(i => !i.value) || inputs[0]).focus();
      // buzzer beater: a complete, clean answer gets sent automatically before time runs out
      autoTimer = setInterval(() => { if (Clock.left() && Clock.left() < 1200 && problems().every(x => !x)) { clearInterval(autoTimer); submit(); } }, 200);
    },
    unmount() { clearInterval(autoTimer); },
  };

  Games.acro = {
    intro: {
      emoji: '🔠', title: 'Last Acro Standing',
      rules: [
        'One random acronym for the whole game. Take turns (in order) saying what it stands for: <b>one word per letter</b>.',
        'Every word you use is <b>burned</b>: nobody can use it again, and you can\'t use a word twice in your answer.',
        'Everyone else votes on each answer. It\'s only thrown out if the vote is <b>unanimous</b>, and then you try again with whatever time is left. Your clock <b>doesn\'t stop</b> during the vote.',
        'Turns start at <b>1:00</b> and get <b>5 seconds shorter</b> every round. Run out of time and you\'re <b>OUT</b>. Last one standing wins!',
      ],
    },
    host,
    player,
  };
})();
