(() => {
  const TAG = { dup: 'same answer', repeat: 'used twice', letter: 'wrong letter', empty: 'no answer', invalid: 'voted out' };
  let flushTimer = null;
  // quick phone-side version of the server's "same answer" check (capitals, spaces, punctuation, plurals)
  const simple = t => String(t || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9 ]+/g, ' ').trim().replace(/^(the|a|an) /, '')
    .split(/\s+/).filter(Boolean).map(w => (w.length < 4 || w.endsWith('ss') ? w : w.replace(/ies$/, 'y').replace(/(s|x|z|ch|sh)es$/, '$1').replace(/([^su])s$/, '$1'))).join('');

  function entryRow(e, phase, i) {
    const out = ['dup', 'repeat', 'letter', 'empty', 'invalid'].includes(e.status);
    const tag = e.status === 'valid' ? `<span class="pts-tag pop-in" style="animation-delay:${0.2 + i * 0.12}s">+${e.points}</span>`
      : TAG[e.status] ? `<span class="tag ${e.status}">${TAG[e.status]}${e.status === 'invalid' ? ` (${e.against})` : ''}${e.points < 0 ? ` ${pts(e.points)}` : ''}</span>` : '';
    return `<div class="entry slide-in ${out ? 'out' : ''} ${phase === 'reveal' && e.status === 'invalid' ? 'shake' : ''}" style="animation-delay:${i * 0.06}s">
      ${chip(e)}<span class="txt">${e.text ? esc(e.text) : '—'}</span>${tag}</div>`;
  }
  const letterBox = (l, cls = '') => `<div class="letter-die ${cls}"><span>${esc(l)}</span></div>`;

  const host = {
    key: v => `${v.phase}|${v.round}|${v.cat}`,
    html(v) {
      switch (v.phase) {
        case 'roll':
          return `<div class="center muted">Round ${v.round} of ${v.rounds}</div><div class="center">${letterBox('?', 'rolling')}</div>
            <div class="center muted big-note">Rolling the letter…</div>`;
        case 'write':
          return `<div class="lr-write">
            <div class="center">${letterBox(v.letter)}<div class="muted">Round ${v.round} of ${v.rounds}</div><div class="timer huge"></div></div>
            <div><ol class="cat-list">${v.list.map((c, i) => `<li class="slide-in" style="animation-delay:${i * 0.05}s">${esc(c)}</li>`).join('')}</ol></div>
          </div>${timebar()}<div id="status" class="center">${this.status(v)}</div>`;
        case 'review':
        case 'reveal':
          return `<div class="lr-head">${letterBox(v.letter, 'small')}<div><div class="muted">Category ${v.cat + 1} of ${v.list.length}</div>
              <div class="prompt left">${esc(v.category)}</div></div></div>
            <div class="entries">${v.entries.map((e, i) => entryRow(e, v.phase, i)).join('')}</div>
            ${v.phase === 'review' ? `<div class="center muted">Does an answer not fit? Tap it on your phone to vote it out. Majority rules. <span class="timer"></span></div>${timebar()}<div id="status" class="center">${this.status(v)}</div>` : ''}`;
        case 'roundEnd':
          return `<h2 class="center">Round ${v.round} results</h2><div class="two-col">
            <div><h3 class="center muted">This round</h3>${scoreList(v.roundScores)}</div>
            <div><h3 class="center muted">Total</h3>${scoreList(v.scoreboard)}</div></div>
            <div class="center muted">${v.round >= v.rounds ? 'Final results' : 'Next round'} in <span class="timer"></span></div>`;
        case 'over': {
          const w = v.scoreboard[0];
          return `<div class="winner pop-in">🏆 <span style="color:${w.color}">${esc(w.name)}</span> wins!</div>${scoreList(v.scoreboard)}
            <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
        }
      }
      return '';
    },
    status(v) {
      if (v.phase === 'write') return v.players.map(p => chip({ ...p, name: `${p.name} ${p.done ? '✓' : `${p.filled}/12`}` }, p.done ? 'done' : 'waiting')).join('');
      if (v.phase === 'review') return v.players.map(p => chip(p, p.done ? 'done' : 'waiting')).join('');
      return '';
    },
    mount(el, v) {
      if (v.phase === 'roll') {
        Sfx.play('drum');
        const die = el.querySelector('.letter-die span');
        const letters = 'ABCDEFGHIJKLMNOPRSTW';
        const spin = setInterval(() => { die.textContent = letters[Math.floor(Math.random() * letters.length)]; }, 80);
        setTimeout(() => {
          clearInterval(spin);
          die.textContent = v.letter;
          die.parentElement.classList.remove('rolling');
          die.parentElement.classList.add('landed');
          el.querySelector('.big-note').innerHTML = `The letter is <b>${esc(v.letter)}</b>!`;
          Sfx.play('ding');
        }, 2200);
      }
      if (v.phase === 'reveal') Sfx.play(v.entries.some(e => e.status === 'invalid') ? 'buzz' : 'reveal');
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = this.status(v); if (s.innerHTML !== h) { s.innerHTML = h; } }
    },
  };

  // ---------- phone ----------
  let V = null, voteSet = new Set();
  const player = {
    unmount() { clearInterval(flushTimer); },
    key: v => `${v.phase}|${v.round}|${v.cat}|${v.done}|${v.judged}`,
    html(v) {
      V = v;
      switch (v.phase) {
        case 'roll': return `<div class="big">Round ${v.round}</div><div class="center">${letterBox('?', 'rolling')}</div><p class="center muted">Watch the big screen!</p>`;
        case 'write':
          if (v.done) return `<div class="big">Done ✅</div><p class="center muted">Waiting for the others…</p>
            <ol class="cat-list small">${v.list.map((c, i) => `<li>${esc(c)}: <b>${esc(v.answers[i] || '—')}</b></li>`).join('')}</ol>`;
          return `<div class="lr-phone-head">${letterBox(v.letter, 'small')}<div class="muted">Everything must start with <b>${esc(v.letter)}</b>. Saved automatically.</div></div>
            <form id="lr" class="lr-form">${v.list.map((c, i) => `<label><span>${i + 1}. ${esc(c)}</span><input data-i="${i}" maxlength="40" autocomplete="off" autocapitalize="words" value="${esc(v.answers[i] || '')}"></label>`).join('')}
            <button>I'm done</button></form>`;
        case 'review': {
          if (v.judged) return '<div class="big">Votes in 🗳️</div><p class="center muted">Watch the big screen!</p>';
          const voteable = v.entries.filter(e => e.status === 'ok');
          return `<div class="lr-phone-head">${letterBox(v.letter, 'small')}<div class="prompt left">${esc(v.category)}</div></div>
            ${v.mine ? `<p class="muted small">Your answer: <b>${esc(v.mine.text || '—')}</b>${v.mine.status !== 'ok' ? ` (${TAG[v.mine.status]})` : ''}</p>` : ''}
            <p class="muted small">${voteable.length ? 'Tap any answer that should NOT count:' : 'Nothing to vote on here.'}</p>
            <div class="options judge">${v.entries.map(e => e.status === 'ok'
              ? `<button type="button" data-k="${e.key}">${esc(e.text)}<small>${esc(e.name)}</small></button>`
              : `<div class="entry out">${esc(e.text || '—')} <span class="tag ${e.status}">${TAG[e.status]}</span></div>`).join('')}</div>
            <button id="submitVotes">Submit</button>`;
        }
        case 'reveal': {
          const m = v.mine;
          if (!m) return '';
          return `<div class="prompt">${esc(v.category)}</div><div class="big pop-in">${m.status === 'valid' ? `+${m.points} ✅` : m.status === 'invalid' ? 'Voted out ❌' : TAG[m.status] || ''}</div>
            <p class="center card">${esc(m.text || '—')}</p>`;
        }
        case 'roundEnd':
          return `<div class="big">Round ${v.round} done</div><p class="center">You have <b>${v.score}</b> points</p>${scoreList(v.scoreboard, S.me.name)}`;
        case 'over': {
          const rank = v.scoreboard.findIndex(p => p.name === S.me.name) + 1;
          return `<div class="big pop-in">${rank === 1 ? '🏆 You won!' : `You placed #${rank}`}</div><p class="center muted">${v.score} points</p>`;
        }
      }
      return '';
    },
    mount(el, v) {
      V = v;
      clearInterval(flushTimer);
      const form = el.querySelector('#lr');
      if (form) {
        let saveT = null, sent = false, serverDropped = new Set();
        const inputs = [...form.querySelectorAll('input')];
        const collect = () => inputs.map(i => i.value);
        // flag answers already used in another category (they won't count)
        const markRepeats = () => {
          const seen = new Map();
          inputs.forEach((inp, i) => {
            const k = simple(inp.value);
            let first = k ? seen.get(k) : undefined;
            if (k && first === undefined) seen.set(k, i);
            if (first === undefined && serverDropped.has(i) && inp.value.trim()) first = -1;
            inp.classList.toggle('repeat', first !== undefined);
            const lab = inp.parentElement.querySelector('.rep');
            if (lab) lab.remove();
            if (first !== undefined) inp.insertAdjacentHTML('afterend', `<em class="rep">Already used${first >= 0 ? ` for #${first + 1}` : ''}, won't count. Pick something else!</em>`);
          });
        };
        const save = async (done = false) => {
          const r = await send('answers', { round: v.round, answers: collect(), done });
          if (r && r.dropped) { serverDropped = new Set(r.dropped); markRepeats(); }
          return r;
        };
        form.addEventListener('input', e => {
          serverDropped.delete(inputs.indexOf(e.target));
          markRepeats();
          clearTimeout(saveT); saveT = setTimeout(save, 600);
        });
        markRepeats();
        form.onsubmit = e => { e.preventDefault(); clearTimeout(saveT); Sfx.play('ding'); save(true); };
        // make sure the latest answers reach the server before time runs out
        flushTimer = setInterval(() => {
          if (!sent && Clock.deadline && Clock.left() < 1500) { sent = true; clearTimeout(saveT); save(); }
        }, 250);
      }
      if (v.phase === 'review' && !v.judged) {
        voteSet = new Set();
        const ok = v.entries.some(e => e.status === 'ok');
        if (!ok) { send('judge', { cat: v.cat, invalid: [] }); return; }
        el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
          const k = Number(b.dataset.k);
          voteSet.has(k) ? voteSet.delete(k) : voteSet.add(k);
          b.classList.toggle('struck', voteSet.has(k));
          Sfx.play('tap');
        });
        el.querySelector('#submitVotes').onclick = async e => {
          e.target.disabled = true;
          const r = await send('judge', { cat: v.cat, invalid: [...voteSet] });
          if (r.error) e.target.disabled = false; else Sfx.play('ding');
        };
      }
      if (v.phase === 'reveal' && v.mine) Sfx.play(v.mine.status === 'valid' ? 'good' : v.mine.status === 'invalid' ? 'buzz' : 'tap');    },
    update(el, v) { V = v; },
  };

  Games.letterrush = {
    intro: {
      emoji: '🅰️', title: 'Letter Rush',
      rules: [
        'A letter is rolled. Your phone shows 12 categories.',
        'Fill in an answer for each one that starts with that letter, before the 3-minute timer runs out.',
        'Matching answers cancel out, so be original! Each answer scores 1 point, +1 for every extra word starting with the letter.',
        'Capitals and plurals don\'t make an answer different ("Dollar" = "dollars"), and you can\'t use the same answer twice in one list.',
        'No dictionary: you vote on each other\'s answers. If the majority votes an answer out, it scores 0. Each answer is judged once.',
        '3 rounds, a new letter and a new list each time.',
      ],
    },
    host,
    player,
  };
})();
