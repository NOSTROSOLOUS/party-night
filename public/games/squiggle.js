(() => {
  // the round's squiggle as an SVG (for the TV), in the pad's 480 x 360 space
  const squiggleSVG = (strokes, cls = '') => `<svg class="sq-svg ${cls}" viewBox="0 0 480 360"><rect width="480" height="360" fill="#fff"/>${strokes.map(s => s.pts.length === 1
    ? `<circle cx="${s.pts[0][0]}" cy="${s.pts[0][1]}" r="${s.size / 2}" fill="${s.color}"/>`
    : `<polyline points="${s.pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${s.color}" stroke-width="${s.size}" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`;
  const cols = k => (k <= 4 ? Math.max(k, 2) : k <= 8 ? 4 : k <= 15 ? 5 : 6); // wide rows: the TV is 16:9

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.round}`,
    html(v) {
      const head = `<div class="center muted">Round ${v.round} of ${v.rounds}</div>`;
      switch (v.phase) {
        case 'draw':
          return `${head}<div class="sq-draw"><div class="sq-frame pop-in">${squiggleSVG(v.squiggle)}</div>
            <div><h2>Turn this into… anything!</h2><div class="prompt sq-dir">Best drawing wins</div><p><span class="timer"></span></p>${timebar()}</div></div>
            <div id="status" class="center">${statusChips(v.players)}</div>`;
        case 'vote':
          return `${head}<h2 class="center">🖼️ The gallery. Vote for the best drawing! <span class="timer"></span></h2>
            <div class="sq-gallery" style="--cols:${cols(v.gallery.length)}">${v.gallery.map((d, i) => `<figure class="sq-art pop-in" style="animation-delay:${i * 0.08}s"><img src="${d.img}" alt=""><figcaption>${d.i + 1}</figcaption></figure>`).join('')}</div>
            <div id="status" class="center">${statusChips(v.players)}</div>`;
        case 'result': {
          const rows = [...v.result].sort((a, b) => b.votes - a.votes);
          return `${head}<h2 class="center">🖼️ And the votes are in…</h2>
            <div class="sq-gallery" style="--cols:${cols(rows.length)}">${rows.map((r, i) => `<figure class="sq-art ${r.top ? 'top' : ''} pop-in" style="animation-delay:${i * 0.1}s">
              <img src="${r.img}" alt=""><figcaption>${r.top ? '👑 ' : ''}${esc(r.name)} · ${r.votes} vote${r.votes === 1 ? '' : 's'}</figcaption></figure>`).join('') || '<p class="center muted">Nobody drew anything 🦗</p>'}</div>
            <div class="center">${scoreList(v.scoreboard.slice(0, 5))}</div>`;
        }
        case 'over':
          return (v.best ? `<div class="center"><figure class="sq-art top big"><img src="${v.best.img}" alt=""><figcaption>👑 Masterpiece of the night by ${esc(v.best.name)}</figcaption></figure></div>` : '')
            + overHTML(v, w => `〰️ ${esc(w.name)} won the Squiggle Struggle!`);
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'draw') Sfx.play('whoosh');
      if (v.phase === 'vote') Sfx.play('reveal');
      if (v.phase === 'result') { Sfx.play('drum'); setTimeout(() => Sfx.play('good'), 600); }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = statusChips(v.players); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
    },
  };

  // ---------- phone ----------
  let autoTimer = null;
  const player = {
    unmount() { clearInterval(autoTimer); },
    key: v => `${v.phase}|${v.round}|${v.drew}|${v.myVote}`,
    html(v) {
      switch (v.phase) {
        case 'draw':
          if (v.drew) return '<div class="big pop-in">Masterpiece sent 🖼️</div><p class="center muted">Waiting for the other artists… <span class="timer"></span></p>';
          return `<div class="prompt">Turn it into anything! <span class="timer"></span></div>${timebar()}
            <p class="muted small">The black lines are locked in. Draw around, over and through them. Sent automatically when time runs out.</p>
            <div id="pad"></div><button id="sendArt" class="wide">Done 🖼️</button>`;
        case 'vote':
          if (v.myVote != null) return `<div class="big pop-in">You voted for #${v.myVote + 1} 🗳️</div><p class="center muted">Waiting for the others…</p>`;
          return `<div class="prompt">Which drawing is best? <span class="timer"></span></div>
            <div class="sq-pick">${v.gallery.map(d => d.i === v.myIndex
              ? `<button disabled class="mine"><img src="${d.img}" alt=""><span>${d.i + 1} (yours)</span></button>`
              : `<button data-i="${d.i}"><img src="${d.img}" alt=""><span>${d.i + 1}</span></button>`).join('')}</div>`;
        case 'result':
          return `<div class="big pop-in">${v.gained > 0 ? `+${v.gained} 🎨` : v.gained < 0 ? `🗑️ Torn up! ${pts(v.gained)}` : v.myIndex >= 0 ? 'No votes this time 😢' : 'No drawing 😶'}</div><p class="center muted">#${v.rank} with ${v.score}</p>`;
        case 'over':
          return phoneRankHTML(v);
      }
      return '';
    },
    mount(el, v) {
      clearInterval(autoTimer);
      if (v.phase === 'draw' && el.querySelector('#pad')) {
        const pad = DrawPad(el.querySelector('#pad'), { base: v.squiggle });
        const round = v.round;
        el.querySelector('#sendArt').onclick = async () => {
          if (pad.isEmpty() && !confirm('Send just the squiggle? Bold move.')) return;
          clearInterval(autoTimer);
          const r = await send('drawing', { round, img: pad.toDataURL() });
          if (!r.error) { Sfx.play('ding'); buzz(30); }
        };
        autoTimer = setInterval(() => {
          if (Clock.deadline && Clock.left() < 1200) { clearInterval(autoTimer); send('drawing', { round, img: pad.toDataURL() }); }
        }, 200);
      }
      el.querySelectorAll('.sq-pick [data-i]').forEach(b => b.onclick = async () => {
        const r = await send('vote', { i: Number(b.dataset.i) });
        if (!r.error) { Sfx.play('ding'); buzz(30); }
      });
      if (v.phase === 'result' && v.gained) Sfx.play('cash');
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.squiggle = {
    intro: {
      emoji: '〰️', title: 'Squiggle Struggle',
      rules: [
        'Everyone gets the <b>same</b> random squiggle, locked onto their canvas. No theme: turn it into anything you want.',
        'Finish the drawing however you like. You can\'t erase the squiggle, so you have to use it. 80 seconds.',
        'All the drawings hang in the gallery with no names. Vote for the best drawing (not your own).',
        '<b>+100 per vote</b>, and the round\'s top drawing gets <b>+200</b>. 3 rounds.',
      ],
    },
    host,
    player,
  };
})();
