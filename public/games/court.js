(() => {
  const caseHTML = d => `<div class="ct-case">
      <div class="ct-dock">${avatarHTML(d, 'xl')}<b>${esc(d.name)}</b><small>the accused</small></div>
      <div class="ct-file">
        <div class="ct-charge"><span class="muted small">CHARGED WITH</span><br>${esc(d.crime)}</div>
        <div class="ct-defense bubble pop-in">“${esc(d.defense)}”</div>
      </div></div>`;

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.trialNo}`,
    html(v) {
      switch (v.phase) {
        case 'write':
          return `<h2 class="center">⚖️ Everyone has been charged with a crime!</h2>
            <p class="center">Check your phone, then write your defense. <span class="timer"></span></p>${timebar()}
            <div id="status" class="center">${statusChips(v.players)}</div>`;
        case 'trial':
          return `<div class="center muted">Case ${v.trialNo} of ${v.trials} · <b>The People vs. ${esc(v.defendant.name)}</b></div>
            ${caseHTML(v.defendant)}
            <div class="center">Jury, vote on your phones: <b class="bad-text">GUILTY</b> or <b class="good-text">NOT GUILTY</b> <span class="timer"></span></div>
            <div id="status" class="center">${statusChips(v.players)}</div>`;
        case 'verdict': {
          const r = v.verdict;
          return `<div class="center muted">Case ${v.trialNo} of ${v.trials}</div>${caseHTML(v.defendant)}
            <div class="ct-gavel">🔨</div>
            <div class="winner pop-in">${r.acquitted ? `🕊️ NOT GUILTY! ${esc(v.defendant.name)} walks free (+200)` : `⛓️ GUILTY! Sentenced to: ${esc(r.sentence)}${S.evil ? ' (and −150)' : ''}`}</div>
            <div class="center">${r.votes.map(x => chip(x, x.guilty ? 'bad' : 'done')).join('')}</div>
            <p class="center muted small">${r.guilty} guilty · ${r.innocent} not guilty · jurors in the majority +50</p>`;
        }
        case 'over':
          return overHTML(v, w => `🦘 ${esc(w.name)} is the slickest lawyer in Kangaroo Court!`);
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'trial') Sfx.play('gavel');
      if (v.phase === 'verdict') { Sfx.play('drum'); setTimeout(() => { Sfx.play('gavel'); Sfx.play(v.verdict.acquitted ? 'good' : 'boo'); }, 700); }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = statusChips(v.players); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
    },
  };

  // ---------- phone ----------
  let draft = '';
  const player = {
    key: v => `${v.phase}|${v.trialNo}|${!!v.myDefense}|${v.myVote}`,
    html(v) {
      switch (v.phase) {
        case 'write':
          if (v.myDefense) return `<div class="big pop-in">Defense filed 📂</div><p class="center muted">Waiting for the other criminals… <span class="timer"></span></p>`;
          return `<div class="muted small">You are charged with <span class="timer"></span></div>
            <div class="prompt">🚨 ${esc(v.myCrime)}</div>
            <form id="defForm"><textarea id="def" rows="4" maxlength="${v.maxLen}" placeholder="Your Honor, I can explain…"></textarea><button>Submit my defense ⚖️</button></form>`;
        case 'trial':
          if (v.onTrial) return `<div class="big">😰 You're on trial!</div><p class="center">Look innocent. Make puppy eyes at the jury. 🥺</p>`;
          if (v.myVote != null) return `<div class="big pop-in">${v.myVote ? '⛓️ Guilty' : '🕊️ Not guilty'}</div><p class="center muted">Waiting for the rest of the jury…</p>`;
          return `<div class="center muted small">Case ${v.trialNo} · ${esc(v.defendant.name)}</div>
            <div class="card"><b>${esc(v.defendant.crime)}</b><p>“${esc(v.defendant.defense)}”</p></div>
            <div class="mt-vote"><button id="guilty" class="danger">⛓️ GUILTY</button><button id="free">🕊️ NOT GUILTY</button></div>
            <p class="center muted small"><span class="timer"></span></p>`;
        case 'verdict':
          return `<div class="big pop-in">${v.onTrial ? (v.verdict.acquitted ? '🕊️ You walk free! +200' : (S.evil ? '⛓️ Guilty. −150. The judge smiles.' : '⛓️ Guilty. Ouch.')) : v.gained ? `+${v.gained} ✓ with the majority` : 'The jury disagreed with you'}</div>
            <p class="center muted">#${v.rank} with ${v.score}</p>`;
        case 'over':
          return phoneRankHTML(v);
      }
      return '';
    },
    mount(el, v) {
      const f = el.querySelector('#defForm');
      if (f) {
        const t = f.querySelector('textarea');
        t.value = draft;
        t.oninput = () => { draft = t.value; };
        f.onsubmit = async e => {
          e.preventDefault();
          if (!t.value.trim()) return toast('Say something in your defense!');
          const r = await send('defend', { text: t.value });
          if (!r.error) { draft = ''; Sfx.play('ding'); buzz(30); }
        };
      }
      const vote = guilty => async () => { const r = await send('vote', { guilty }); if (!r.error) { Sfx.play('gavel'); buzz(40); } };
      if (el.querySelector('#guilty')) { el.querySelector('#guilty').onclick = vote(true); el.querySelector('#free').onclick = vote(false); }
      if (v.phase === 'verdict' && v.onTrial && v.verdict.acquitted) confetti(50);
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.court = {
    intro: {
      emoji: '🦘', title: 'Kangaroo Court',
      rules: [
        'Everyone gets charged with a ridiculous crime on their phone.',
        'Write your <b>defense</b>. Lie, deflect, blame the dog. Anything goes.',
        'Each case goes to trial on the TV. The jury (everyone else) votes <b>Guilty</b> or <b>Not guilty</b>.',
        'Walk free: <b>+200</b>. Vote with the majority of the jury: <b>+50</b>. Ties go to the defendant.',
        'The guilty get a sentence they will never live down. ⛓️',
      ],
    },
    host,
    player,
  };
})();
