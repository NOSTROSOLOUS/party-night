(() => {
  const count = s => (String(s).match(/\p{L}/gu) || []).length;
  const ruler = (len, max) => `<span class="sz-bar"><i style="width:${Math.min(100, (len / Math.max(1, max)) * 100)}%"></i></span>`;
  const judgeList = v => {
    const max = Math.max(1, ...v.entries.map(e => e.len));
    return `<div class="sz-list">${v.entries.map(e => `<div class="sz-row ${e.flags ? 'flagged' : ''}"><b class="sz-n">${e.i + 1}</b><span class="sz-text">${esc(e.text)}</span>
      ${ruler(e.len, max)}<span class="sz-len">${e.len}</span><span class="sz-flags">${e.flags ? `🚩×${e.flags}` : ''}</span></div>`).join('')}</div>`;
  };

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.round}`,
    html(v) {
      const head = `<div class="center muted">Round ${v.round} of ${v.rounds} · ${v.perLetter} points per letter · longest real answer +${v.longestBonus}</div>`;
      switch (v.phase) {
        case 'write':
          return `${head}<div class="prompt sz-prompt pop-in">📏 ${esc(v.prompt)}</div>
            <p class="center">Name ONE real thing. <b>The longer, the better.</b> <span class="timer"></span></p>${timebar()}
            <div id="status" class="center">${statusChips(v.players)}</div>`;
        case 'judge':
          return `${head}<div class="prompt sz-prompt">📏 ${esc(v.prompt)}</div>
            <p class="center">🚩 Flag anything that doesn't fit, isn't real, or is padded. Majority flags = 0 points. <span class="timer"></span></p>
            <div id="list">${judgeList(v)}</div><div id="status" class="center">${statusChips(v.players)}</div>`;
        case 'result': {
          const max = Math.max(1, ...v.result.map(r => r.len));
          return `${head}<div class="prompt sz-prompt">📏 ${esc(v.prompt)}</div>
            <div class="sz-list">${v.result.map((r, i) => `<div class="sz-row slide-in ${r.ok ? '' : 'flagged dead'} ${r.longest ? 'longest' : ''}" style="animation-delay:${i * 0.12}s">
              ${avatarHTML(r)}<span class="sz-text">${esc(r.text)}${r.longest ? ' 👑' : ''}</span>${ruler(r.len, max)}<span class="sz-len">${r.len}</span>
              <span class="sz-pts">${r.ok ? `+${r.pts}${r.split > 1 ? ` <small>(split ÷${r.split})</small>` : ''}` : `🚩 flagged out${r.pts < 0 ? ` ${pts(r.pts)}` : ''}`}</span></div>`).join('') || '<p class="center muted">Nobody answered 🦗</p>'}</div>
            <div class="center">${scoreList(v.scoreboard.slice(0, 5))}</div>`;
        }
        case 'over':
          return overHTML(v, w => `📏 ${esc(w.name)} has the biggest… vocabulary.`)
            + (v.best ? `<div class="center muted">Longest answer of the night: <b>“${esc(v.best.text)}”</b> (${v.best.len} letters) by ${chip(v.best)}</div>` : '');
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'write') Sfx.play('whoosh');
      if (v.phase === 'judge') Sfx.play('sus');
      if (v.phase === 'result') { Sfx.play('drum'); setTimeout(() => Sfx.play('cash'), 700); }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = statusChips(v.players); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
      const l = el.querySelector('#list');
      if (l) { const h = judgeList(v); if (l.innerHTML !== h) { l.innerHTML = h; Sfx.play('tap'); } }
    },
  };

  // ---------- phone ----------
  let draft = { round: 0, text: '' };
  const player = {
    key: v => `${v.phase}|${v.round}|${v.answered}|${v.doneJudging}`,
    html(v) {
      switch (v.phase) {
        case 'write':
          if (v.answered) return `<div class="big pop-in">“${esc(v.myAnswer)}”</div><p class="center">${count(v.myAnswer)} letters, locked in 🔒</p>
            <div class="btns"><button class="ghost" id="change">✏️ Change it</button></div><p class="center muted small"><span class="timer"></span></p>`;
          return `<div class="muted small">Round ${v.round} of ${v.rounds} · <span class="timer"></span></div>
            <div class="prompt">📏 ${esc(v.prompt)}</div>
            <form id="szForm"><input id="szIn" maxlength="${v.maxLen}" autocomplete="off" placeholder="One real thing. Longer = better."><div class="sz-count" id="szCount">0 letters</div>
            <button>Lock it in</button></form>
            <p class="center muted small">No padding: "a really big wet fish" still counts as just a fish, and people will flag it.</p>`;
        case 'judge':
          if (v.doneJudging) return '<div class="big pop-in">⚖️ Done judging</div><p class="center muted">Waiting for the others…</p>';
          return `<div class="muted small">Tap to 🚩 flag answers that don't fit · <span class="timer"></span></div>
            <div class="prompt">📏 ${esc(v.prompt)}</div>
            <div class="sz-judge">${v.entries.map(e => e.i === v.myIndex
              ? `<button class="ghost" disabled><b>${e.i + 1}</b> ${esc(e.text)} <small>(yours)</small></button>`
              : `<button class="ghost ${v.myFlags[e.i] ? 'flagged' : ''}" data-i="${e.i}"><b>${e.i + 1}</b> ${esc(e.text)} <small>${e.len}</small> <span class="sz-flag">${v.myFlags[e.i] ? '🚩' : '👍'}</span></button>`).join('')}</div>
            <button id="doneJ" class="wide">Done judging ✅</button>`;
        case 'result':
          return `<div class="big pop-in">${v.gained > 0 ? `+${v.gained} 📏` : v.gained < 0 ? `🚩 Flagged out! ${pts(v.gained)}` : v.myIndex >= 0 ? '🚩 Flagged out!' : 'No answer 😶'}</div><p class="center muted">#${v.rank} with ${v.score}</p>`;
        case 'over':
          return phoneRankHTML(v);
      }
      return '';
    },
    mount(el, v) {
      const f = el.querySelector('#szForm');
      if (f) {
        const inp = el.querySelector('#szIn'), c = el.querySelector('#szCount');
        if (draft.round !== v.round) draft = { round: v.round, text: '' };
        inp.value = draft.text;
        const sync = () => { draft.text = inp.value; const k = count(inp.value); c.textContent = `${k} letter${k === 1 ? '' : 's'} = ${k * v.perLetter} points`; };
        inp.oninput = sync; sync(); inp.focus();
        f.onsubmit = async e => {
          e.preventDefault();
          if (!count(inp.value)) return toast('Type an answer first');
          const r = await send('answer', { round: v.round, text: inp.value });
          if (!r.error) { Sfx.play('ding'); buzz(30); }
        };
      }
      const ch = el.querySelector('#change');
      if (ch) ch.onclick = () => { draft = { round: v.round, text: v.myAnswer }; send('unlock'); };
      el.querySelectorAll('.sz-judge [data-i]').forEach(b => b.onclick = async () => {
        const i = Number(b.dataset.i), on = !b.classList.contains('flagged');
        const r = await send('flag', { i, on });
        if (!r.error) { b.classList.toggle('flagged', on); b.querySelector('.sz-flag').textContent = on ? '🚩' : '👍'; Sfx.play(on ? 'buzz' : 'tap'); }
      });
      const dj = el.querySelector('#doneJ');
      if (dj) dj.onclick = () => { send('doneJudging'); Sfx.play('ding'); };
      if (v.phase === 'result' && v.gained) Sfx.play('cash');
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.size = {
    intro: {
      emoji: '📏', title: 'Size Matters',
      rules: [
        'A category appears, like <i>"An animal that lives in the water"</i>. Type <b>one real thing</b> that fits.',
        '<b>Longer is better:</b> every letter is worth 10 points. "Humpback whale" crushes "krill".',
        'The longest real answer of the round gets a <b>+150 bonus</b>. 👑',
        'Then everyone judges: 🚩 flag answers that don\'t fit, aren\'t real, or are padded with fluff. If most of the other players flag it, it scores <b>0</b>.',
        'Same answer as someone else? You split the points.',
      ],
    },
    host,
    player,
  };
})();
