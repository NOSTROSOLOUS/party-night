(() => {
  // ---------- live ink: every pen stroke from the artist's phone arrives here as small ops ----------
  const ink = { turn: -1, ops: [] };
  let viewers = []; // canvases currently showing the drawing
  function onStream(d) {
    if (d.reset || d.turn !== ink.turn) {
      ink.turn = d.turn; ink.ops = d.reset ? d.ops.slice() : [];
      viewers.forEach(v => v.load(ink.ops));
      if (d.reset) return;
    }
    if (d.from > ink.ops.length) return; // missed a piece: a reconnect sends the whole drawing again
    const fresh = d.ops.slice(ink.ops.length - d.from);
    ink.ops.push(...fresh);
    viewers.forEach(v => fresh.forEach(o => v.op(o)));
  }
  function mountViewer(el, turnId, k) {
    const box = el.querySelector('.doodle-canvas');
    if (!box) return;
    const v = DrawPad(box, { viewOnly: true, k });
    v.load(ink.turn === turnId ? ink.ops : []);
    viewers = [v];
  }

  const patternHTML = (words, lengths) => `<div class="emoji-pattern doodle-pattern">${words.map(w => `<span>${esc(w)}</span>`).join('')}</div>
    <div class="center muted small">${lengths.length > 1 ? `${lengths.length} words · ` : ''}${lengths.join(' + ')} letters</div>`;
  const solversHTML = v => (v.solvers.length
    ? v.solvers.map(s => chip({ ...s, name: `${s.name} ✅` }, 'done pop-in')).join('')
    : '<span class="muted">Nobody has it yet…</span>');
  const feedHTML = v => v.feed.map(f => `<span class="bubble"><b style="color:${f.color}">${esc(f.name)}:</b> ${esc(f.text)}?</span>`).join('')
    + (v.closeCount ? `<span class="bubble close">🔥 ${plural(v.closeCount, 'guess')} ${v.closeCount === 1 ? 'was' : 'were'} SO close…</span>` : '');

  // ---------- host (TV) ----------
  let seen = {};
  const host = {
    key: v => `${v.phase}|${v.round}|${v.turnNo}`,
    unmount() { viewers = []; },
    html(v) {
      const head = `<div class="center muted">${v.rounds > 1 ? `Round ${v.round} of ${v.rounds} · ` : ''}Artist ${v.turnNo} of ${v.turns}</div>`;
      switch (v.phase) {
        case 'pick':
          return `${head}<div class="center">${avatarHTML(v.drawer, 'xl')}</div>
            <div class="prompt big-prompt pop-in">${esc(v.drawer.name)} is thinking of something to draw…</div>
            <div class="center"><span class="bounce" style="font-size:4em">🖍️</span></div>
            <div class="center timer huge"></div>`;
        case 'draw':
          return `<div class="doodle-main">
            <div class="doodle-canvas tv"></div>
            <div class="doodle-side">
              ${head}
              <div class="center">${chip(v.drawer, 'xl')} is drawing</div>
              <div id="pattern">${patternHTML(v.pattern, v.lengths)}</div>
              <div class="center timer huge"></div>${timebar()}
              <div class="center muted">Type your guess on your phone!</div>
              <div id="solvers" class="center">${solversHTML(v)}</div>
              <div id="feed" class="emoji-feed">${feedHTML(v)}</div>
            </div></div>`;
        case 'reveal':
          return `<div class="doodle-main">
            <div class="doodle-canvas tv"></div>
            <div class="doodle-side">
              ${head}
              <div class="center muted">It was…</div>
              <div class="winner pop-in">${esc(v.word)}</div>
              <div class="center">${v.solvers.length ? `${v.solvers.length} of ${v.guessers} got it` : 'Nobody got it 💀'}</div>
              <div class="center">${chip(v.drawer)} <b class="gold">${pts(v.drawerPts)}</b></div>
              <div class="center">${v.solvers.map(s => chip({ ...s, name: `${s.name} +${s.pts}` }, 'done')).join('')}</div>
            </div></div>`;
        case 'standings':
          return `<h2 class="center">After round ${v.round}</h2>${scoreList(v.scoreboard)}
            <div class="center muted">Round ${v.round + 1} in <span class="timer"></span></div>`;
        case 'over': {
          const w = v.scoreboard[0];
          return `<div class="center">${avatarHTML(w, 'xl')}</div><div class="winner pop-in">🖍️ ${esc(w.name)} wins Doodle Dash!</div>${scoreList(v.scoreboard)}
            <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
        }
      }
      return '';
    },
    mount(el, v) {
      viewers = [];
      if (v.phase === 'draw' || v.phase === 'reveal') mountViewer(el, v.turnId, 2);
      seen = { solvers: v.solvers.length, feed: JSON.stringify(v.feed) + v.closeCount, hints: v.hints };
      if (v.phase === 'pick') Sfx.play('drum');
      if (v.phase === 'draw') Sfx.play('whoosh');
      if (v.phase === 'reveal') { Sfx.play(v.solvers.length ? 'reveal' : 'boo'); if (v.solvers.length && v.solvers.length === v.guessers) confetti(60); }
      if (v.phase === 'standings') Sfx.play('drum');
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      if (v.phase !== 'draw') return;
      if (v.solvers.length !== seen.solvers) { seen.solvers = v.solvers.length; el.querySelector('#solvers').innerHTML = solversHTML(v); Sfx.play('ding'); }
      const f = JSON.stringify(v.feed) + v.closeCount;
      if (f !== seen.feed) { seen.feed = f; el.querySelector('#feed').innerHTML = feedHTML(v); Sfx.play('tap'); }
      if (v.hints !== seen.hints) { seen.hints = v.hints; el.querySelector('#pattern').innerHTML = patternHTML(v.pattern, v.lengths); Sfx.play('reveal'); }
    },
  };

  // ---------- phone ----------
  let queue = [], inflight = false, sendTimer = null;
  function queueOp(o) {
    const last = queue[queue.length - 1];
    if (o.t === 'p' && last && (last.t === 'p' || last.t === 's')) last.p.push(...o.p); else queue.push(o);
  }
  function flush(turn) {
    if (inflight || !queue.length) return;
    const ops = queue;
    queue = [];
    inflight = true;
    post('/api/action', { pid, type: 'ink', data: { turn, ops } }).then(r => {
      inflight = false;
      if (r && r.error && /Connection/.test(r.error)) queue = ops.concat(queue); // try again
    });
  }
  let lastHints = 0;
  const player = {
    key: v => `${v.phase}|${v.round}|${v.turnNo}|${v.isDrawer}|${v.solved}`,
    unmount() { clearInterval(sendTimer); sendTimer = null; viewers = []; },
    html(v) {
      switch (v.phase) {
        case 'pick':
          if (v.isDrawer) return `<div class="big pop-in">🖍️ Your turn to draw!</div>
            <p class="center muted">What are you going to draw? Keep it secret! <span class="timer"></span></p>
            <form id="wordForm"><input id="word" maxlength="30" autocomplete="off" placeholder="A thing, an animal, a movie…">
            <div class="btns"><button type="button" class="ghost" id="idea">🎲 Give me an idea</button><button>Draw it ✏️</button></div></form>
            <p class="muted small center">Nothing typed when time runs out = a random word.</p>`;
          return `<div class="big pop-in">${esc(v.drawer.name)} is picking…</div><p class="center muted">Get ready to guess!</p>`;
        case 'draw':
          if (v.isDrawer) return `<div class="doodle-word">Draw: <b>${esc(v.myWord)}</b> <span class="timer"></span></div>
            <div class="muted small center">No letters or numbers! <span id="dstatus">${v.solvers.length}/${v.guessers} got it</span></div>
            <div id="pad"></div>`;
          if (v.solved) return `<div class="big pop-in">Got it! ✅ +${v.solved}</div>
            <div class="doodle-canvas"></div><p class="center muted">Enjoy watching the others struggle.</p>`;
          return `<div class="doodle-canvas"></div>
            <div id="ppattern">${patternHTML(v.pattern, v.lengths)}</div>
            <form id="guessForm"><input id="g" maxlength="50" autocomplete="off" autocapitalize="off" placeholder="Type a guess, as many as you like">
            <button>Guess!</button></form><div id="fb" class="emoji-fb"></div>`;
        case 'reveal':
          return `<div class="big pop-in">${v.isDrawer ? `Your drawing earned ${pts(v.drawerPts)}` : v.solved ? `+${v.solved}!` : 'Missed it 😩'}</div>
            <p class="center muted">It was <b>${esc(v.word)}</b></p><div class="doodle-canvas"></div>`;
        case 'standings':
        case 'over':
          return `<div class="big pop-in">${v.rank === 1 ? '🏆 You\'re in the lead!' : `You're #${v.rank}`}</div><p class="center muted">${v.score} points</p>`;
      }
      return '';
    },
    mount(el, v) {
      viewers = [];
      clearInterval(sendTimer); sendTimer = null;
      lastHints = v.hints;
      if (v.phase === 'pick' && v.isDrawer) {
        Sfx.play('ding'); buzz(80);
        const inp = el.querySelector('#word');
        el.querySelector('#idea').onclick = async () => {
          const r = await send('idea');
          if (r.text) { inp.value = r.text; Sfx.play('tap'); }
        };
        el.querySelector('#wordForm').onsubmit = e => {
          e.preventDefault();
          if (!inp.value.trim()) return toast('Type what you\'ll draw (or tap 🎲)');
          Sfx.play('pop');
          send('choose', { text: inp.value });
        };
      }
      if (v.phase === 'draw' && v.isDrawer) {
        queue = []; inflight = false;
        const turn = v.turnId;
        DrawPad(el.querySelector('#pad'), { onOp: queueOp, initial: ink.turn === turn ? ink.ops : null });
        sendTimer = setInterval(() => flush(turn), 80);
      } else if (['draw', 'reveal'].includes(v.phase)) mountViewer(el, v.turnId, 1);
      const f = el.querySelector('#guessForm');
      if (f) {
        const inp = f.querySelector('input'), fb = el.querySelector('#fb');
        f.onsubmit = async e => {
          e.preventDefault();
          const text = inp.value.trim();
          if (!text) return;
          inp.value = '';
          inp.focus();
          const r = await send('guess', { text });
          if (r.error) { fb.textContent = r.error; return; }
          if (!r.correct) {
            fb.innerHTML = r.close ? `🔥 <b>“${esc(text)}”</b> is SO close!` : `❌ Not “${esc(text)}”`;
            fb.className = 'emoji-fb ' + (r.close ? 'close' : 'wrong');
            Sfx.play(r.close ? 'pop' : 'tap'); buzz(r.close ? 40 : 15);
          } else { Sfx.play('good'); buzz(60); }
        };
      }
      if (v.phase === 'reveal' && (v.solved || (v.isDrawer && v.drawerPts))) Sfx.play('good');
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
    update(el, v) {
      const ds = el.querySelector('#dstatus');
      if (ds) { const t = `${v.solvers.length}/${v.guessers} got it`; if (ds.textContent !== t) { ds.textContent = t; Sfx.play('ding'); buzz(30); } }
      const pp = el.querySelector('#ppattern');
      if (pp && v.hints !== lastHints) { lastHints = v.hints; pp.innerHTML = patternHTML(v.pattern, v.lengths); }
    },
  };

  Games.doodle = {
    onStream,
    intro: {
      emoji: '🖍️', title: 'Doodle Dash',
      rules: [
        'Each turn one player is the <b>artist</b>: secretly type what you\'re going to draw (or tap 🎲 for an idea), then draw it on your phone.',
        'Every stroke shows up <b>live</b> on the TV. No letters, no numbers, no talking!',
        'Everyone else races to <b>type the answer</b> on their phone. Guess as often as you like; small typos are fine.',
        'Letters get revealed as hints while the clock runs down. Wrong guesses pop up here for everyone to laugh at.',
        'Faster = more points (first one gets a bonus). The artist scores for everyone who gets it.',
      ],
    },
    host,
    player,
  };
})();
