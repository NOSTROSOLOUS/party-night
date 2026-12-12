(() => {
  const status = v => (v.players || []).map(p => chip(p, p.done ? 'done' : 'waiting')).join('');
  // when each card flips over during the reveal (seconds after the reveal starts)
  const at = (v, step) => (step === 0 ? 0.6 : v.firstStep + (step - 1) * v.stepSec);

  // ---------- host (TV) ----------
  let timers = [];
  const host = {
    key: v => `${v.phase}|${v.round}`,
    unmount() { timers.forEach(clearTimeout); timers = []; },
    html(v) {
      const head = `<div class="center muted">Round ${v.round} of ${v.rounds}</div>`;
      const word = `<div class="bluff-word pop-in">${esc(v.word)}</div>`;
      switch (v.phase) {
        case 'write':
          return `${head}<div class="center muted">What on earth does this mean?</div>${word}
            <p class="center">Write a <b>fake meaning</b> on your phone that sounds real enough to fool everyone.</p>
            <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${status(v)}</div>`;
        case 'vote':
          return `${head}${word}<p class="center">Which one is the <b>REAL</b> meaning? Vote on your phone! <span class="timer"></span></p>${timebar()}
            <div class="bluff-list">${v.options.map((o, i) => `<div class="bluff-card slide-in" style="animation-delay:${i * 0.12}s"><b class="bluff-no">${o.no}</b>${esc(o.text)}</div>`).join('')}</div>
            <div id="status" class="center">${status(v)}</div>`;
        case 'reveal':
        case 'results': {
          const sorted = v.options.slice().sort((a, b) => a.step - b.step || a.no - b.no);
          const cards = sorted.map(o => {
            const delay = v.phase === 'reveal' ? at(v, o.step) : 0;
            if (o.real) {
              return `<div class="bluff-card truth flip" style="animation-delay:${delay}s"><b class="bluff-no">✅</b><div>
                <div class="bluff-tag">THE REAL MEANING</div>${esc(o.text)}
                <div class="small">${o.fooled.length ? `Found by ${o.fooled.map(p => chip(p)).join('')} <b class="gold">+${v.truthPts}</b>` : 'Nobody found it! 🤯'}</div></div></div>`;
            }
            return `<div class="bluff-card fake flip ${o.fooled.length ? '' : 'dud'}" style="animation-delay:${delay}s"><b class="bluff-no">🤥</b><div>
              <div class="bluff-tag">Fake by ${o.authors.map(p => chip(p)).join('')}</div>${esc(o.text)}
              <div class="small">${o.fooled.length ? `Fooled ${o.fooled.map(p => chip(p)).join('')} <b class="gold">+${v.foolPts * o.fooled.length}</b>` : 'Fooled nobody'}</div></div></div>`;
          }).join('');
          return `${head}${word}<div class="bluff-list">${cards}</div>
            ${v.phase === 'results' ? `<div class="center muted">${v.round >= v.rounds ? 'Final results' : `Round ${v.round + 1}`} in <span class="timer"></span></div>${scoreList(v.scoreboard.slice(0, 8))}` : ''}`;
        }
        case 'over': {
          const w = v.scoreboard[0];
          return `<div class="center">${avatarHTML(w, 'xl')}</div><div class="winner pop-in">📖 ${esc(w.name)} is the Bluffionary champion!</div>${scoreList(v.scoreboard)}
            <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
        }
      }
      return '';
    },
    mount(el, v) {
      this.unmount();
      if (v.phase === 'write') Sfx.play('reveal');
      if (v.phase === 'vote') Sfx.play('whoosh');
      if (v.phase === 'reveal') {
        const steps = [...new Set(v.options.map(o => o.step))].sort((a, b) => a - b);
        steps.forEach(s => {
          const opts = v.options.filter(o => o.step === s);
          const real = opts.some(o => o.real);
          timers.push(setTimeout(() => {
            if (real) { Sfx.play(opts[0].fooled.length ? 'fanfare' : 'boo'); if (opts[0].fooled.length) confetti(50); }
            else Sfx.play(opts.some(o => o.fooled.length) ? 'scratch' : 'pop');
          }, at(v, s) * 1000));
        });
      }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = status(v); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
    },
  };

  // ---------- phone ----------
  let draftText = '', draftRound = 0;
  const player = {
    key: v => `${v.phase}|${v.round}|${v.myFake ? 1 : 0}|${v.myVote ? 1 : 0}`,
    html(v) {
      switch (v.phase) {
        case 'write':
          if (v.myFake) return `<div class="big pop-in">Fake sent ✅</div><div class="card center">“${esc(v.myFake)}”</div>
            <p class="center muted">Waiting for the others… <span class="timer"></span></p>`;
          return `<div class="muted small">Round ${v.round} · <span class="timer"></span></div>
            <div class="bluff-word phone">${esc(v.word)}</div>
            <p class="muted small">Write a fake meaning that sounds real. The more believable, the more people you fool.</p>
            <form id="fakeForm"><textarea id="fake" rows="3" maxlength="${v.maxLen}" placeholder="e.g. A small Scottish cheese knife"></textarea>
            <button>Send fake 🤥</button></form>`;
        case 'vote':
          if (v.myVote) return `<div class="big pop-in">Vote locked 🔒</div><p class="center muted">Watch the big screen… <span class="timer"></span></p>`;
          return `<div class="muted small">Which is the REAL meaning of <b>${esc(v.word)}</b>? <span class="timer"></span></div>
            <div class="options bluff-options">${v.options.map(o => (o.id === v.myOption
              ? `<button disabled>${o.no}. ${esc(o.text)} <i>(yours)</i></button>`
              : `<button data-id="${o.id}">${o.no}. ${esc(o.text)}</button>`)).join('')}</div>`;
        case 'reveal':
        case 'results': {
          const lines = [];
          if (v.foundTruth) lines.push(`✅ You found the truth! +${v.truthPts}`);
          else if (v.myVote) lines.push('🤡 You got fooled');
          if (v.fooledCount) lines.push(`🤥 Your fake fooled ${plural(v.fooledCount, 'person')}! +${v.fooledCount * v.foolPts}`);
          else if (v.myFake) lines.push('Your fake fooled nobody');
          return `<div class="big pop-in">${v.gained ? `+${v.gained}` : 'No points this round'}</div>
            <div class="card">${lines.map(l => `<div>${l}</div>`).join('')}</div>
            <p class="center muted">${v.phase === 'results' ? `You're #${v.rank} with ${v.score}` : 'Watch the big screen!'}</p>`;
        }
        case 'over':
          return `<div class="big pop-in">${v.rank === 1 ? '🏆 You win!' : `You finished #${v.rank}`}</div><p class="center muted">${v.score} points</p>`;
      }
      return '';
    },
    mount(el, v) {
      const f = el.querySelector('#fakeForm');
      if (f) {
        const ta = f.querySelector('textarea');
        if (draftRound === v.round) ta.value = draftText; else { draftRound = v.round; draftText = ''; }
        ta.oninput = () => { draftText = ta.value; };
        f.onsubmit = async e => {
          e.preventDefault();
          if (!ta.value.trim()) return toast('Write something first');
          const r = await send('fake', { round: v.round, text: ta.value });
          if (!r.error) { Sfx.play('ding'); buzz(30); }
        };
      }
      el.querySelectorAll('[data-id]').forEach(b => b.onclick = async () => {
        const r = await send('vote', { id: b.dataset.id });
        if (!r.error) { Sfx.play('pop'); buzz(30); }
      });
      if (v.phase === 'reveal' && v.gained) Sfx.play('good');
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.bluff = {
    intro: {
      emoji: '📖', title: 'Bluffionary',
      rules: [
        'A real but <b>very weird word</b> goes up on the screen.',
        'Everyone secretly writes a <b>fake meaning</b> that sounds believable (or just hilarious).',
        'All the fakes get mixed in with the real meaning. Vote for the one you think is <b>real</b>.',
        'Find the truth: <b>+200</b>. Every person who falls for your fake: <b>+100</b>.',
        'Write exactly the same fake as someone else? You share the credit.',
      ],
    },
    host,
    player,
  };
})();
