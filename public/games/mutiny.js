(() => {
  const coins = g => `<b class="gold">${g}</b> 🪙`;
  const splitHTML = v => `<div class="mt-split ${v.proposal.length > 6 ? 'many' : ''}">${v.proposal.map((x, i) => `<div class="mt-share slide-in" style="animation-delay:${i * 0.1}s">
      ${avatarHTML(x, 'lg')}<b>${esc(x.name)}${i === 0 ? ' 🎩' : ''}</b><div class="mt-pile" style="height:${Math.max(0.5, (x.gold / Math.max(1, v.chest)) * 22)}vh"></div>${coins(x.gold)}</div>`).join('')}</div>`;
  const shipHTML = v => `<div class="mt-ship">${v.crew.map((p, i) => `<span class="mt-pirate ${i === 0 ? 'cap' : ''}">${i === 0 ? '<span class="hat">🎩</span>' : ''}${avatarHTML(p, 'lg')}<small>${esc(p.name)}${p.spot ? ' ⚫' : ''}</small></span>`).join('')}
    ${v.overboard.length ? `<span class="mt-sea">🌊 ${v.overboard.map(p => avatarHTML(p)).join('')} 🦈</span>` : ''}</div>`;
  const eventTag = v => (v.event ? `<span class="mt-event-tag">${v.event.emoji} ${esc(v.event.name)}</span>` : '');
  const voteChips = v => v.crew.slice(1).map(p => chip(p, p.vote === 'aye' ? 'done' : p.vote === 'nay' ? 'bad' : p.done ? 'done' : 'waiting')).join('');

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.voyage}|${v.attempt}`,
    html(v) {
      const head = `<div class="center muted">Voyage ${v.voyage} of ${v.voyages} · ${eventTag(v)} · chest: ${coins(v.chest)}${v.attempt > 1 ? ` · captain #${v.attempt}` : ''}</div>`;
      switch (v.phase) {
        case 'event':
          return `<div class="center muted">Voyage ${v.voyage} of ${v.voyages}</div>
            <div class="mt-event pop-in"><div class="mt-event-emoji">${v.event.emoji}</div><h2>${esc(v.event.name)}</h2><p>${v.event.text}</p>
            <div class="mt-chest">💰 ${coins(v.chest)}</div></div>
            <div class="center">${scoreList(v.scoreboard.slice(0, 5))}</div>`;
        case 'propose':
          return `${head}${shipHTML(v)}<h2 class="center">🎩 Captain ${esc(v.captain.name)} is dividing ${v.chest} gold… <span class="timer"></span></h2>
            <p class="center muted">Half the votes (captain included) must say Aye, or the captain walks the plank and the <b>first NAY</b> grabs the hat. ⚫ = Black Spot still unused (a double vote).</p>
            <div class="center">${scoreList(v.scoreboard.slice(0, 5))}</div>`;
        case 'vote':
          return `${head}<h2 class="center">Captain ${esc(v.captain.name)} proposes:${v.capSpot ? ' <span class="mt-spot">⚫ Black Spot: captain\'s vote counts double</span>' : ''}</h2>${splitHTML(v)}
            ${v.pitch ? `<div class="bubble mt-pitch pop-in">“${esc(v.pitch)}”</div>` : ''}
            <div class="center">Crew, vote on your phones! First NAY leads the mutiny. <span class="timer"></span></div><div id="status" class="center">${voteChips(v)}</div>`;
        case 'result': {
          const r = v.result;
          return `${head}${splitHTML(v)}
            <div class="mt-votes">${r.votes.map((x, i) => `<span class="chip flip ${x.aye ? 'done' : 'bad'}" style="animation-delay:${i * 0.15}s">${avatarHTML(x)}${esc(x.name)}: ${x.aye ? 'Aye 👍' : 'NAY 👎'}${x.spot ? ' ⚫×2' : ''}${x.silent ? ' 🍺' : ''}</span>`).join('')}</div>
            <div class="winner small pop-in" style="animation-delay:${r.votes.length * 0.15 + 0.2}s">${r.passed
              ? `✅ ${r.ayes}/${r.total} Aye! ${esc(r.line)}`
              : `🦈 MUTINY! Captain ${esc(r.walker.name)} ${esc(r.line)}${r.lost ? ` (${r.lost} gold sank with them)` : ''}`}</div>
            ${!r.passed && r.leader ? `<div class="center">🎩 ${chip(r.leader)} led the mutiny and takes the hat!${r.kraken ? ` 🐙 The Kraken ate ${r.kraken} gold.` : ''}</div>` : ''}`;
        }
        case 'over':
          return overHTML(v, w => `🏴‍☠️ ${esc(w.name)} sails off the richest pirate!`, 'gold')
            + (v.planks.length ? `<div class="center muted">Walked the plank most: ${v.planks.slice(0, 3).map(p => `${esc(p.name)} ×${p.v} (${p.sunk} gold sunk)`).join(', ')}</div>` : '');
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'event') Sfx.play('whoosh');
      if (v.phase === 'vote') Sfx.play('cash');
      if (v.phase === 'result') { Sfx.play('drum'); setTimeout(() => Sfx.play(v.result.passed ? 'good' : 'boo'), v.result.votes.length * 150 + 200); }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = voteChips(v); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
    },
  };

  // ---------- phone ----------
  let draft = { k: '', split: [], step: 5, spot: false };
  const player = {
    key: v => `${v.phase}|${v.voyage}|${v.attempt}|${v.myVote}`,
    html(v) {
      switch (v.phase) {
        case 'event':
          return `<div class="big pop-in">${v.event.emoji} ${esc(v.event.name)}</div><p class="center">${v.event.text}</p><p class="center muted">You have ${v.score} gold · #${v.rank}</p>`;
        case 'propose':
          if (!v.isCap) return `<div class="big">🎩 ${esc(v.captain.name)} is dividing the loot…</div><p class="center">${eventTag(v)}</p>
            <p class="center muted">Get ready to vote. You have ${v.score} gold.${v.mySpotUsed ? '' : ' Your ⚫ Black Spot is unused.'}</p>`;
          return `<div class="center">🎩 Captain! Split <b>${v.chest}</b> gold <span class="timer"></span></div>
            <div id="rows" class="mt-rows">${v.crew.map((p, i) => `<div class="mt-row">${avatarHTML(p)}<b>${esc(p.name)}${i === 0 ? ' (you)' : ''}</b>
              <button class="ghost small" data-i="${i}" data-d="-1">−</button><span class="gold mt-n" id="n${i}">0</span><button class="ghost small" data-i="${i}" data-d="1">+</button></div>`).join('')}</div>
            <div class="mt-tools"><button class="ghost small" id="even">⚖️ Even</button><button class="ghost small" id="greedy">😈 Greedy</button><button class="ghost small" id="step">Step 5</button><span id="left" class="gold"></span></div>
            ${v.mySpotUsed ? '' : '<label class="mt-spotbox"><input type="checkbox" id="spot"> ⚫ Use my Black Spot (my Aye counts double)</label>'}
            <input id="pitch" maxlength="80" placeholder="Your speech to the crew (optional)…">
            <button id="go" class="wide">Propose this split</button>`;
        case 'vote':
          if (!v.inCrew) return `<div class="big">💀 You're sleeping with the fishes.</div><p class="center muted">Watch the living fight over gold.</p>`;
          if (v.myIndex === 0) return `<div class="big">🎩 The crew is voting on your split…</div><p class="center muted">Hope they like you.</p>`;
          if (v.myVote != null) return `<div class="big pop-in">${v.myVote ? 'Aye 👍' : 'NAY 👎'}</div><p class="center muted">Waiting for the rest of the crew…</p>`;
          return `<div class="center">The captain offers you <span class="mt-offer">${coins(v.myShare)}</span></div>
            ${v.pitch ? `<p class="center bubble">“${esc(v.pitch)}”</p>` : ''}
            <div class="mt-vote"><button id="aye">👍 Aye</button><button id="nay" class="danger">👎 NAY</button></div>
            ${v.mySpotUsed ? '' : '<label class="mt-spotbox"><input type="checkbox" id="spot"> ⚫ Black Spot: this vote counts double (once per game)</label>'}
            <p class="center muted small"><span class="timer"></span> · ${v.event.id === 'rum' ? 'Not voting counts as NAY tonight 🍺' : 'Not voting counts as Aye 🍺'} · First NAY becomes captain if it fails</p>`;
        case 'result': {
          const r = v.result;
          const me = S.me.name;
          return `<div class="big pop-in">${r.passed ? (v.myShare != null ? `+${v.myShare * (r.mult || 1)} 🪙` : 'Deal done')
            : r.walker.name === me ? `🦈 You walk the plank!${r.lost ? ` −${r.lost}` : ''}` : r.leader && r.leader.name === me ? '🎩 You lead the mutiny! You\'re captain next.' : '🦈 Overboard with them!'}</div>
            <p class="center muted">You have ${v.score} gold · #${v.rank}</p>`;
        }
        case 'over':
          return phoneRankHTML(v, 'gold');
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'propose' && v.isCap) {
        const k = `${v.voyage}|${v.attempt}`, n = v.crew.length;
        const even = () => { const e = Math.floor(v.chest / n); return v.crew.map((_, i) => e + (i === 0 ? v.chest - e * n : 0)); };
        if (draft.k !== k) draft = { k, split: even(), step: 5, spot: false };
        const sum = () => draft.split.reduce((a, b) => a + b, 0);
        const sync = () => {
          draft.split.forEach((x, i) => (el.querySelector('#n' + i).textContent = x));
          const left = v.chest - sum();
          el.querySelector('#left').textContent = left ? (left > 0 ? `${left} left` : `${-left} too many!`) : '✓ all handed out';
          el.querySelector('#go').disabled = !!left;
          el.querySelector('#step').textContent = `Step ${draft.step}`;
        };
        el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
          const i = Number(b.dataset.i), d = Number(b.dataset.d) * draft.step;
          const before = draft.split[i];
          draft.split[i] = Math.max(0, Math.min(v.chest, draft.split[i] + d));
          // keep the total at the chest size by taking from / giving to the captain when possible
          const moved = draft.split[i] - before;
          if (i !== 0 && moved && draft.split[0] - moved >= 0) draft.split[0] -= moved;
          Sfx.play('tap'); sync();
        });
        el.querySelector('#step').onclick = () => { draft.step = draft.step === 1 ? 5 : draft.step === 5 ? 10 : 1; sync(); };
        el.querySelector('#even').onclick = () => { draft.split = even(); sync(); };
        el.querySelector('#greedy').onclick = () => {
          // the classic pirate math: buy just enough votes with 1 coin each, keep the rest
          const need = Math.ceil(n / 2) - 1;
          draft.split = v.crew.map((_, i) => (i === 0 ? v.chest - need : i <= need ? 1 : 0));
          Sfx.play('cash'); sync();
        };
        const sp = el.querySelector('#spot');
        if (sp) { sp.checked = draft.spot; sp.onchange = () => { draft.spot = sp.checked; }; }
        el.querySelector('#go').onclick = async () => {
          const r = await send('propose', { split: draft.split, pitch: el.querySelector('#pitch').value, spot: draft.spot });
          if (!r.error) Sfx.play('cash');
        };
        sync(); buzz(60); Sfx.play('ding');
      }
      const vote = aye => async () => {
        const sp = el.querySelector('#spot');
        const r = await send('vote', { aye, spot: !!(sp && sp.checked) });
        if (!r.error) { Sfx.play(aye ? 'good' : 'boo'); buzz(30); }
      };
      if (el.querySelector('#aye')) { el.querySelector('#aye').onclick = vote(true); el.querySelector('#nay').onclick = vote(false); buzz(40); }
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.mutiny = {
    intro: {
      emoji: '🏴‍☠️', title: 'Mutiny!',
      rules: [
        'Each voyage brings a treasure chest. The <b>captain</b> decides who gets how much.',
        'The crew votes <b>Aye</b> or <b>Nay</b>. At least half Aye (the captain counts) and the gold is paid out.',
        'Otherwise: <b>MUTINY!</b> The captain walks the plank 🦈 (losing a quarter of their gold) and the <b>first pirate to vote NAY</b> becomes captain.',
        'Every voyage has an event that bends the rules: cursed gold, rum night, the Kraken…',
        'Everyone gets one <b>⚫ Black Spot</b> per game: a vote that counts double. Richest pirate wins.',
      ],
    },
    host,
    player,
  };
})();
