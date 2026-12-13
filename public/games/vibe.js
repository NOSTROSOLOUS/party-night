(() => {
  // the scale: a gradient bar with the two ends written under it, optional target zones and player markers
  function scaleHTML({ left, right, target = null, bands = [], marks = [], needle = null, cls = '' }) {
    const zones = target == null ? '' : bands.slice().reverse().map(([d, pts], i) =>
      `<i class="vibe-zone z${bands.length - i}" style="left:${target - d}%;width:${2 * d}%"><b>${pts}</b></i>`).join('')
      + `<i class="vibe-target" style="left:${target}%"></i>`;
    return `<div class="vibe-scale ${cls}">
      <div class="vibe-bar"><div class="vibe-zones">${zones}</div>
        ${marks.map((m, i) => `<span class="vibe-mark" style="left:${m.value}%"><span class="pop-in" style="animation-delay:${0.4 + i * 0.15}s">${avatarHTML(m)}</span></span>`).join('')}
        ${needle == null ? '' : `<span class="vibe-needle" style="left:${needle}%"></span>`}
      </div>
      <div class="vibe-ends"><span>⬅ ${esc(left)}</span><span>${esc(right)} ➡</span></div></div>`;
  }
  const status = list => list.map(p => chip(p, p.done ? 'done' : 'waiting')).join('');

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.round}|${v.current ? v.current.no : 0}`,
    html(v) {
      const head = `<div class="center muted">Round ${v.round} of ${v.rounds}</div>`;
      const c = v.current;
      switch (v.phase) {
        case 'write':
          return `${head}<div class="prompt big-prompt pop-in">🎚️ Everyone got a secret scale and a secret spot on it</div>
            <p class="center">Write a clue that belongs <b>right on that spot</b>. No numbers!</p>
            ${scaleHTML({ left: 'Wholesome', right: 'Unhinged', target: 80, bands: v.bands, cls: 'demo' })}
            <p class="center muted small">Example: target near “Unhinged” → “a clown staring through your window at midnight”</p>
            <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${status(v.players)}</div>`;
        case 'guess':
          return `${head}<div class="center muted">Clue ${c.no} of ${c.of} · by ${chip(c.author)} · <span class="timer"></span></div>${timebar()}
            <div class="vibe-clue pop-in">“${esc(c.clue)}”</div>
            ${scaleHTML({ left: c.left, right: c.right, cls: 'tv' })}
            <p class="center">Where on the scale is it? Drag the slider on your phone!</p>
            <div id="status" class="center">${status(c.guessedBy)}</div>`;
        case 'reveal':
          return `${head}<div class="vibe-clue">“${esc(c.clue)}”</div>
            ${scaleHTML({ left: c.left, right: c.right, target: c.target, bands: v.bands, marks: c.rows, cls: 'tv reveal' })}
            <div class="center">${c.rows.length ? c.rows.map(r => chip({ ...r, name: `${r.name} ${r.pts > 0 ? pts(r.pts) : r.pts < 0 ? `💨 ${pts(r.pts)}` : '💨'}` }, r.pts >= 100 ? 'done' : '')).join('') : '<span class="muted">Nobody guessed</span>'}</div>
            <div class="center">${chip(c.author)} gets the average: <b class="gold">${pts(c.authorPts)}</b></div>`;
        case 'standings':
          return `<h2 class="center">${v.round >= v.rounds ? 'Final round done!' : `After round ${v.round}`}</h2>${scoreList(v.scoreboard)}
            <div class="center muted">${v.round >= v.rounds ? 'Results' : `Round ${v.round + 1}`} in <span class="timer"></span></div>`;
        case 'over': {
          const w = v.scoreboard[0];
          return `<div class="center">${avatarHTML(w, 'xl')}</div><div class="winner pop-in">🎚️ ${esc(w.name)} has the best vibes!</div>${scoreList(v.scoreboard)}
            <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
        }
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'guess') Sfx.play('whoosh');
      if (v.phase === 'reveal') {
        const best = Math.max(0, ...v.current.rows.map(r => r.pts));
        Sfx.play('drum');
        setTimeout(() => Sfx.play(best >= 100 ? 'airhorn' : best ? 'reveal' : 'boo'), 900);
        if (best >= 100) setTimeout(() => confetti(60), 900);
      }
      if (v.phase === 'standings') Sfx.play('drum');
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      const list = v.phase === 'write' ? v.players : v.current ? v.current.guessedBy : null;
      if (s && list) { const h = status(list); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
    },
  };

  // ---------- phone ----------
  let draft = { key: '', text: '' };
  const player = {
    key: v => `${v.phase}|${v.round}|${v.current ? v.current.no : 0}|${v.card ? (v.card.clue ? 1 : 0) : ''}|${v.myGuess != null}|${v.mine}`,
    html(v) {
      const c = v.current;
      switch (v.phase) {
        case 'write': {
          const k = v.card;
          if (k.clue) return `<div class="big pop-in">Clue sent ✅</div>
            ${scaleHTML({ left: k.left, right: k.right, target: k.target, bands: v.bands })}
            <div class="vibe-clue small-clue">“${esc(k.clue)}”</div><p class="center muted">Waiting for the others… <span class="timer"></span></p>`;
          return `<div class="muted small">Your secret scale · <span class="timer"></span></div>
            ${scaleHTML({ left: k.left, right: k.right, target: k.target, bands: v.bands })}
            <p class="muted small">Name something that belongs exactly at the <b>white line</b>. The closer they guess, the more you score.</p>
            <form id="clueForm"><input id="clue" maxlength="${v.maxLen}" autocomplete="off" placeholder="Your clue (no numbers)"><button>Send clue 🎚️</button></form>`;
        }
        case 'guess':
          if (v.mine) return `<div class="big pop-in">That's YOUR clue! 🤐</div><p class="center muted">No hints. Watch them guess.</p>
            <div class="vibe-clue small-clue">“${esc(c.clue)}”</div>`;
          if (v.myGuess != null) return `<div class="big pop-in">Locked in 🔒</div>
            ${scaleHTML({ left: c.left, right: c.right, needle: v.myGuess })}<p class="center muted">${c.guessed}/${c.guessers} guessed · <span class="timer"></span></p>`;
          return `<div class="muted small">Clue by ${esc(c.author.name)} · <span class="timer"></span></div>
            <div class="vibe-clue small-clue">“${esc(c.clue)}”</div>
            <input type="range" min="0" max="100" value="50" id="slider" class="vibe-range">
            <div class="vibe-ends"><span>⬅ ${esc(c.left)}</span><span>${esc(c.right)} ➡</span></div>
            <button id="lock" class="wide">Lock it in 🔒</button>`;
        case 'reveal':
          return `<div class="big pop-in">${v.mine ? `Your clue earned ${pts(c.authorPts)}` : v.myPts == null ? 'You didn\'t guess 😴' : v.myPts > 0 ? `+${v.myPts}!` : v.myPts < 0 ? `Way off 💨 ${pts(v.myPts)}` : 'Way off 💨'}</div>
            ${scaleHTML({ left: c.left, right: c.right, target: c.target, bands: v.bands, needle: v.myGuess })}`;
        case 'standings':
        case 'over':
          return `<div class="big pop-in">${v.rank === 1 ? '🏆 You\'re in the lead!' : `You're #${v.rank}`}</div><p class="center muted">${v.score} points</p>`;
      }
      return '';
    },
    mount(el, v) {
      const f = el.querySelector('#clueForm');
      if (f) {
        const inp = f.querySelector('input'), k = `${v.round}`;
        if (draft.key === k) inp.value = draft.text; else draft = { key: k, text: '' };
        inp.oninput = () => { draft.text = inp.value; };
        f.onsubmit = async e => {
          e.preventDefault();
          if (!inp.value.trim()) return toast('Write a clue first');
          const r = await send('clue', { round: v.round, text: inp.value });
          if (!r.error) { Sfx.play('ding'); buzz(30); }
        };
      }
      const sl = el.querySelector('#slider');
      if (sl) {
        let last = 50;
        sl.oninput = () => { const s = Math.round(sl.value / 10); if (s !== last) { last = s; Sfx.play('tick'); buzz(5); } };
        el.querySelector('#lock').onclick = async () => {
          const r = await send('guess', { value: Number(sl.value) });
          if (!r.error) { Sfx.play('pop'); buzz(30); }
        };
      }
      if (v.phase === 'reveal' && (v.myPts || (v.mine && v.current.authorPts))) Sfx.play('good');
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
    update(el, v) {
      if (v.phase === 'guess' && v.myGuess != null) {
        const p = el.querySelector('p.center.muted');
        if (p) p.innerHTML = `${v.current.guessed}/${v.current.guessers} guessed · <span class="timer"></span>`;
      }
    },
  };

  Games.vibe = {
    intro: {
      emoji: '🎚️', title: 'Vibe Check',
      rules: [
        'Everyone secretly gets a <b>scale</b> (like Wholesome ↔ Unhinged) with a hidden <b>target spot</b> on it.',
        'Write a clue that belongs right on that spot. No numbers, no repeating the ends of the scale.',
        'Each clue goes up here. Everyone else drags a slider on their phone to where they think the target is.',
        'Bullseye: <b>+100</b>. Close: +70, +40, +10. The clue writer gets the <b>average</b> of what their guessers scored.',
        'Then argue loudly about whether a hot dog really is “a little bit unhinged”.',
        // (keep examples free of numbers: clues with digits are rejected)
      ],
    },
    host,
    player,
  };
})();
