(() => {
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const RANK = r => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
  const isRed = c => c.s === 'H' || c.s === 'D';
  const card = (c, cls = '', attrs = '') => `<span class="lw-card ${isRed(c) ? 'red' : ''} ${cls}" ${attrs}><b>${RANK(c.r)}</b><i>${SUIT[c.s]}</i></span>`;
  const DIFF = { easy: '🟢 Easy', medium: '🟡 Medium', hard: '🔴 Hard' };
  const CHOICES = [['easy', '🟢 Easy'], ['medium', '🟡 Medium'], ['hard', '🔴 Hard'], ['escalate', '🎢 One of each']];
  // the main line with rejected cards hanging under the card they were tried after
  const lineHTML = (v, max) => {
    const cols = v.line.slice(-max), hidden = v.line.length - cols.length;
    return `<div class="lw-line">${hidden ? `<span class="lw-more">+${hidden}</span>` : ''}${cols.map((x, i) => `<div class="lw-col">${card(x.c, i === cols.length - 1 ? 'last' : '')}
      ${x.side.map(s => card(s, 'side')).join('')}</div>`).join('')}</div>`;
  };
  const seats = v => `<div class="lw-seats">${v.players.map(p => `<span class="lw-seat ${p.turn ? 'turn' : ''} ${p.prophet ? 'prophet' : ''}">${avatarHTML(p)}<b>${esc(p.name)}</b>
      <small>${p.prophet ? '🔮 Prophet' : `🂠 ${p.cards}`}</small></span>`).join('')}</div>`;
  const resultText = (r, me) => {
    const who = me ? 'You' : esc(r.name);
    let t;
    if (r.kind === 'noplay') t = r.correct ? `🙅 ${who} said "no play"… and was RIGHT! New hand, one card smaller.` : `🙅 ${who} said "no play"… WRONG. A card fit. +${r.drew} cards`;
    else t = r.correct ? `✅ ${who} played it. Accepted!` : `❌ Rejected! ${who} draw${me ? '' : 's'} ${r.drew}`;
    if (r.timedOut) t = `⏰ Too slow, a random card was played. ${t}`;
    if (r.overthrown) t += ` · 💥 Prophet ${esc(r.overthrown.name)} called it wrong and is OVERTHROWN!`;
    else if (r.prophetSaid != null) t += ` · 🔮 The Prophet called it right.`;
    if (r.newProphet) t += ` · 🔮 ${who} ${me ? 'are' : 'is'} now the PROPHET!`;
    return t;
  };
  const testHTML = (t, reveal) => `<div class="lw-test">${t.cards.map((c, i) => `<div class="lw-testcard ${reveal ? (c.truth === c.mark ? 'good' : 'bad') : ''} flip" style="animation-delay:${i * 0.15}s">
      ${card(c)}${reveal ? `<small>said ${c.mark ? '✅' : '❌'}<br>really ${c.truth ? '✅' : '❌'}</small>` : ''}</div>`).join('')}</div>`;

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.round}|${v.plays}|${v.prophet ? v.prophet.name : ''}|${v.result && v.result.newProphet}`,
    html(v) {
      if (v.phase === 'vote') return `<h1 class="center">🔮 How hard should the law be?</h1>
        <div id="votes" class="lw-votes">${CHOICES.map(([k, l]) => `<div class="lw-vote"><b>${l}</b><span class="gold">${v.votes[k]}</span></div>`).join('')}</div>
        <p class="center muted">Vote on your phones <span class="timer"></span></p><div id="status" class="center">${v.players.map(p => chip(p, p.voted ? 'done' : 'waiting')).join('')}</div>`;
      if (v.phase === 'over') return overHTML(v, w => `🔮 ${esc(w.name)} reads the universe like a book!`);
      const head = `<div class="center muted">Round ${v.round} of ${v.rounds} · ${DIFF[v.diff]} law · card ${v.plays} of ${v.cap}${v.prophet ? ` · <span class="lw-proph">🔮 Prophet: ${esc(v.prophet.name)}</span>` : ''}</div>`;
      if (v.phase === 'reveal') return `${head}<div class="lw-law pop-in">${v.law.old ? `<small>First the law was…</small><div><s>📜 ${esc(v.law.old)}</s></div><small>…then it became</small>` : '<small>The hidden law was…</small>'}<h2>📜 ${esc(v.law.text)}</h2></div>
        ${v.solver ? `<div class="center">🧠 ${chip(v.solver)} cracked it!</div>` : v.out ? `<div class="center">🏁 ${chip(v.out)} emptied their hand!</div>` : '<div class="center muted">The line got too long. Nobody cracked it.</div>'}
        ${lineHTML(v, 16)}
        <div class="lw-rows">${v.roundRows.map((r, i) => `<span class="chip slide-in" style="animation-delay:${i * 0.1}s">${avatarHTML(r)}${esc(r.name)} <b class="gold">+${r.pts}</b> <small>${r.parts.join(', ')}</small></span>`).join('')}</div>`;
      let mid = '';
      if (v.phase === 'turn') mid = `<h2 class="center">${chip(v.cur, 'big-chip')}'s turn <span class="timer"></span></h2>`;
      if (v.phase === 'judge') mid = `<h2 class="center">🔮 Prophet ${esc(v.prophet.name)} is judging ${esc(v.pending.name)}'s ${v.pending.kind === 'noplay' ? '"no play"' : 'card'}… <span class="timer"></span></h2>
        ${v.pending.card ? `<div class="center lw-pending">${card(v.pending.card, 'pop-in')}</div>` : ''}`;
      if (v.phase === 'result') mid = `<div class="winner small pop-in">${resultText(v.result)}</div>`;
      if (v.phase === 'test') mid = `<h2 class="center">🧠 ${esc(v.test.name)} claims to know the law! Which of these would be accepted next? <span class="timer"></span></h2>${testHTML(v.test, false)}`;
      if (v.phase === 'testResult') mid = `<div class="winner small pop-in">${v.test.passed ? `🧠 ${esc(v.test.name)} CRACKED THE LAW!` : `🤡 ${esc(v.test.name)} got it wrong. +3 cards`}</div>${testHTML(v.test, true)}`;
      return `${head}${lineHTML(v, 14)}${mid}${seats(v)}`;
    },
    mount(el, v) {
      if (v.phase === 'vote' || v.phase === 'turn') Sfx.play('tick');
      if (v.phase === 'judge') Sfx.play('sus');
      if (v.phase === 'result') Sfx.play(v.result.overthrown ? 'airhorn' : v.result.newProphet ? 'fanfare' : v.result.correct ? 'good' : 'buzz');
      if (v.phase === 'test') Sfx.play('drum');
      if (v.phase === 'testResult') { Sfx.play(v.test.passed ? 'fanfare' : 'boo'); if (v.test.passed) confetti(); }
      if (v.phase === 'reveal') { Sfx.play('reveal'); }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = v.players.map(p => chip(p, p.voted ? 'done' : 'waiting')).join(''); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
      const vs = el.querySelector('#votes');
      if (vs && v.votes) vs.innerHTML = CHOICES.map(([k, l]) => `<div class="lw-vote"><b>${l}</b><span class="gold">${v.votes[k]}</span></div>`).join('');
    },
  };

  // ---------- phone ----------
  let sel = { k: '', id: null, marks: [] };
  const player = {
    key: v => `${v.phase}|${v.round}|${v.plays}|${v.myTurn}|${v.mustJudge}|${v.canBeProphet}|${v.isProphet}|${v.myVote}|${v.hand.map(c => c.id).join(',')}`,
    html(v) {
      const tail = `<div class="lw-tail">${v.line.slice(-5).map((x, i, a) => card(x.c, i === a.length - 1 ? 'last' : '')).join('<span class="muted">›</span>')}</div>`;
      const handRow = (pick) => `<div class="lw-hand ${pick ? 'pick' : ''}" id="hand">${v.hand.map(c => card(c, sel.id === c.id ? 'sel' : '', `data-id="${c.id}"`)).join('')}</div>`;
      switch (v.phase) {
        case 'vote':
          return `<div class="center">How hard should the hidden law be? <span class="timer"></span></div>
            <div class="lw-choices">${CHOICES.map(([k, l]) => `<button class="${v.myVote === k ? '' : 'ghost'}" data-c="${k}">${l}</button>`).join('')}</div>`;
        case 'turn':
          if (v.myTurn) return `<div class="center">🫵 Your turn! The line ends with… <span class="timer"></span></div>${tail}
            ${handRow(true)}
            <button id="play" class="wide" disabled>▶ Play this card</button>
            <div class="lw-btns"><button id="noplay" class="ghost small">🙅 Nothing fits</button>${v.canTest ? '<button id="test" class="ghost small">🧠 I know the law</button>' : ''}</div>
            <p class="center muted small">Wrong card: +2. "Nothing fits" when something does: +2. Test: 5 cards, all right = big bonus, any wrong = +3.</p>`;
          return `<div class="center">${v.isProphet ? '🔮 You are the Prophet. Get ready to judge.' : `${esc(v.cur.name)} is playing…`}</div>${tail}${handRow(false)}`;
        case 'judge':
          if (v.mustJudge) return `<div class="center">🔮 Prophet, judge ${esc(v.pending.name)}! <span class="timer"></span></div>${tail}
            <div class="center">${v.pending.kind === 'noplay' ? `They say nothing in this hand fits:<div class="lw-hand">${(v.judgeHand || []).map(c => card(c)).join('')}</div>` : `They play: <div class="lw-pending">${card(v.pending.card)}</div>`}</div>
            <div class="lw-btns"><button id="yes">✅ ${v.pending.kind === 'noplay' ? 'True, nothing fits' : 'Allowed'}</button><button id="no" class="danger">❌ ${v.pending.kind === 'noplay' ? 'Liar, one fits' : 'Wrong'}</button></div>
            <p class="center muted small">Right call = +1. Wrong call = overthrown and +3 cards.</p>`;
          return `<div class="center">🔮 The Prophet is judging ${esc(v.pending.name)}…</div>${tail}${handRow(false)}`;
        case 'result':
          if (v.canBeProphet) return `<div class="big pop-in">✅ Accepted!</div>
            <button id="prophet" class="wide">🔮 Become the Prophet</button>
            <p class="center small">You stop playing and judge everyone else's cards instead: +1 per right call, +4 if you're still Prophet at the end. One wrong call = overthrown and +3 cards. Once per game.</p>`;
          return `<div class="big pop-in">${resultText(v.result, v.result.name === S.me.name)}</div>${tail}`;
        case 'test':
          if (!v.myTest) return `<div class="big">🧠 ${esc(v.test.name)} is taking the test…</div>${tail}`;
          return `<div class="center">Which of these would be accepted <b>next</b> on this line? <span class="timer"></span></div>${tail}
            <div class="lw-test phone">${v.test.cards.map((c, i) => `<div class="lw-testcard">${card(c)}<div class="lw-yn"><button class="small ${sel.marks[i] === true ? '' : 'ghost'}" data-i="${i}" data-m="1">✅</button><button class="small ${sel.marks[i] === false ? 'danger' : 'ghost'}" data-i="${i}" data-m="0">❌</button></div></div>`).join('')}</div>
            <button id="answer" class="wide" disabled>🧠 Lock in</button>`;
        case 'testResult':
          return `<div class="big pop-in">${v.test.passed ? `🧠 ${esc(v.test.name)} cracked it!` : `🤡 Wrong! ${esc(v.test.name)} draws 3`}</div>`;
        case 'reveal': {
          const me = v.roundRows.find(r => r.name === S.me.name);
          return `<div class="center">The law was:</div><div class="big">📜 ${esc(v.law.text)}</div><p class="center">+${me ? me.pts : 0} points · #${v.rank}</p>`;
        }
        case 'over':
          return phoneRankHTML(v);
      }
      return '';
    },
    mount(el, v) {
      const k = `${v.round}|${v.plays}|${v.phase}`;
      if (sel.k !== k) sel = { k, id: null, marks: [] };
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = async () => { const r = await send('vote', { choice: b.dataset.c }); if (!r.error) Sfx.play('tap'); });
      const hand = el.querySelector('#hand.pick');
      if (hand) {
        hand.querySelectorAll('[data-id]').forEach(c => c.onclick = () => {
          sel.id = c.dataset.id;
          hand.querySelectorAll('[data-id]').forEach(x => x.classList.toggle('sel', x.dataset.id === sel.id));
          el.querySelector('#play').disabled = false; Sfx.play('tap');
        });
        el.querySelector('#play').onclick = async () => { if (!sel.id) return; const r = await send('play', { id: sel.id }); if (!r.error) { Sfx.play('place'); buzz(30); } };
        el.querySelector('#noplay').onclick = async () => { const r = await send('noplay'); if (!r.error) Sfx.play('whoosh'); };
        const t = el.querySelector('#test');
        if (t) t.onclick = async () => { const r = await send('test'); if (!r.error) Sfx.play('drum'); };
        buzz(60); Sfx.play('ding');
      }
      if (el.querySelector('#yes')) {
        el.querySelector('#yes').onclick = () => send('judge', { ok: true });
        el.querySelector('#no').onclick = () => send('judge', { ok: false });
        buzz(60); Sfx.play('ding');
      }
      const pr = el.querySelector('#prophet');
      if (pr) pr.onclick = async () => { const r = await send('prophet'); if (!r.error) { Sfx.play('fanfare'); buzz(80); } };
      if (el.querySelector('#answer')) {
        const sync = () => {
          el.querySelectorAll('[data-m]').forEach(b => {
            const m = sel.marks[Number(b.dataset.i)], on = m === (b.dataset.m === '1');
            b.className = `small ${on ? (b.dataset.m === '1' ? '' : 'danger') : 'ghost'}`;
          });
          el.querySelector('#answer').disabled = v.test.cards.some((_, i) => typeof sel.marks[i] !== 'boolean');
        };
        el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { sel.marks[Number(b.dataset.i)] = b.dataset.m === '1'; Sfx.play('tap'); sync(); });
        el.querySelector('#answer').onclick = () => send('answer', { marks: v.test.cards.map((_, i) => sel.marks[i] === true) });
        sync();
      }
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.law = {
    intro: {
      emoji: '🔮', title: 'Hidden Law',
      rules: [
        'The game secretly made up a <b>law</b> for which card may come next ("colors alternate", "after a red card go higher"…).',
        'On your turn, play a card. Fits the law: it joins the line. Doesn\'t fit: it drops below and you draw <b>2</b>. Watch the pattern. Empty your hand to win the round.',
        'Think nothing fits? Say <b>🙅 Nothing fits</b>. Right = smaller new hand. Wrong = +2.',
        '<b>🔮 Prophet:</b> right after a good play you can become the Prophet and judge everyone else\'s cards. +1 per right call, but one wrong call and you\'re overthrown.',
        '<b>🧠 I know the law:</b> pass a 5-card test to crack it and end the round with a big bonus. Fail = +3 cards.',
      ],
    },
    host,
    player,
  };
})();
