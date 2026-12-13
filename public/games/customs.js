(() => {
  // keep in sync with games/customs.js
  const GOODS = {
    apple: { name: 'Apples', emoji: '🍎', value: 2, fine: 2, legal: true },
    cheese: { name: 'Cheese', emoji: '🧀', value: 3, fine: 2, legal: true },
    bread: { name: 'Bread', emoji: '🍞', value: 3, fine: 2, legal: true },
    chicken: { name: 'Chickens', emoji: '🐔', value: 4, fine: 2, legal: true },
    moonshine: { name: 'Moonshine', emoji: '🍾', value: 6, fine: 4 },
    fireworks: { name: 'Fireworks', emoji: '🎆', value: 7, fine: 4 },
    croc: { name: 'Baby crocodile', emoji: '🐊', value: 8, fine: 5 },
    watch: { name: 'Knockoff watches', emoji: '⌚', value: 9, fine: 5 },
  };
  const LEGAL = ['apple', 'cheese', 'bread', 'chicken'];
  const coins = n => `<b class="gold">${n}</b> 🪙`;
  const card = (t, cls = '', attrs = '') => `<span class="cu-card ${GOODS[t].legal ? '' : 'contra'} ${cls}" ${attrs}><i>${GOODS[t].emoji}</i><small>${GOODS[t].value}🪙</small></span>`;
  const declared = s => `${s.count} ${GOODS[s.declared].emoji} ${esc(GOODS[s.declared].name)}`;
  const stallHTML = v => `<div class="cu-stalls">${v.table.map(p => `<div class="cu-stall">${avatarHTML(p)}<b>${esc(p.name)}</b>
      <span>${LEGAL.map(t => (p.legal[t] ? `${GOODS[t].emoji}${p.legal[t]}` : '')).join(' ')}${p.hidden ? ` 🧺×${p.hidden}` : ''}</span><span>${coins(p.coins)}</span></div>`).join('')}</div>`;
  const officerTag = v => `<span class="cu-officer">👮 ${avatarHTML(v.officer)} Officer ${esc(v.officer.name)}</span>`;
  const bagsHTML = v => `<div class="cu-bags">${v.smugglers.map((s, i) => `<div class="cu-bag slide-in ${s.decision || ''}" style="animation-delay:${i * 0.08}s">
      ${avatarHTML(s, 'lg')}<b>${esc(s.name)}</b><div class="cu-sack">💼<span>${s.count}</span></div>
      <div>"${declared(s)}"</div>
      ${s.bribe ? `<div class="cu-bribe pop-in">💰 offers ${coins(s.bribe)}</div>` : '<div class="muted small">no bribe</div>'}
      <div class="cu-dec">${s.decision === 'pass' ? '✅ waved through' : s.decision === 'open' ? '🔍 OPENING' : '…'}</div></div>`).join('')}</div>`;
  const resultLine = r => (r.decision === 'pass'
    ? `✅ Waved through${r.bribe ? ` (paid ${r.bribe} 🪙 bribe)` : ''}. ${esc(r.line)}`
    : (r.honest ? `😇 Honest! The officer pays ${-r.fine} 🪙` : `🚨 CAUGHT! ${r.lost} confiscated, fined ${r.fine} 🪙`)
      + (r.kept_bribe ? ` · 😈 The officer pockets your ${r.bribe} 🪙 bribe anyway` : ''));

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.round}`,
    html(v) {
      const head = `<div class="center muted">Round ${v.round} of ${v.rounds} · ${v.officer ? officerTag(v) : ''}</div>`;
      switch (v.phase) {
        case 'market':
          return `${head}<h2 class="center">🧳 Smugglers are packing their bags… <span class="timer"></span></h2>
            <p class="center muted">Pack 1–5 cards, declare ONE legal good. The <b>number</b> must be true. The <b>kind</b>… doesn't.</p>
            <div id="status" class="center">${v.smugglers.map(s => chip(s, s.sealed ? 'done' : 'waiting')).join('')}</div>${stallHTML(v)}`;
        case 'inspect':
          return `${head}<h2 class="center">🛃 ${v.robot ? 'Officer Bot is scanning…' : `Officer ${esc(v.officer.name)}: let them in, or open the bag?`} <span class="timer"></span></h2>
            <div id="bags">${bagsHTML(v)}</div>
            <p class="center muted">Smugglers: beg, bribe, swear on your mother. Honest bags that get opened <b>pay you</b> a fine. Lying bags get confiscated.</p>`;
        case 'reveal':
          return `${head}<div class="cu-results">${v.results.map((r, i) => `<div class="cu-res flip ${r.decision === 'pass' ? 'pass' : r.honest ? 'honest' : 'caught'}" style="animation-delay:${i * 0.7}s">
              ${avatarHTML(r, 'lg')}<div><b>${esc(r.name)}</b> declared "${declared(r)}"<br>
              ${r.cards ? `<span class="cu-hand">${r.cards.map(c => card(c.t, c.ok ? 'ok' : 'bad')).join('')}</span>` : '<span class="cu-hand">💼 <span class="muted">stays shut. Who knows what was in there 👀</span></span>'}
              <div class="cu-line">${resultLine(r)}</div></div></div>`).join('')}</div>`;
        case 'over':
          return `<div class="winner pop-in">🛃 ${esc(v.final[0].name)} runs the richest market!</div>
            <table class="cu-final"><tr><th></th><th>🪙 Coins</th><th>📦 Goods</th><th>👑 Bonus</th><th>Total</th><th>Contraband</th></tr>
            ${v.final.map((r, i) => `<tr class="slide-in" style="animation-delay:${i * 0.12}s"><td>${avatarHTML(r)} ${esc(r.name)}</td><td>${r.coins}</td><td>${r.goods}</td>
              <td>${r.bonus}${r.awards.length ? `<br><small>${r.awards.join(' ')}</small>` : ''}</td><td><b class="gold">${r.total}</b></td>
              <td>${Object.keys(GOODS).filter(t => !GOODS[t].legal && r.counts[t]).map(t => `${GOODS[t].emoji}${r.counts[t]}`).join(' ') || '😇'}</td></tr>`).join('')}</table>
            ${v.scoreboard.length && v.scoreboard[0].score !== v.final[0].total ? `<div class="center">${scoreList(v.scoreboard.slice(0, 5))}</div>` : ''}
            <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'market') Sfx.play('whoosh');
      if (v.phase === 'inspect') Sfx.play('sus');
      if (v.phase === 'reveal') v.results.forEach((r, i) => setTimeout(() => Sfx.play(r.decision === 'pass' ? 'pop' : r.honest ? 'good' : 'airhorn'), i * 700 + 200));
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = v.smugglers.map(x => chip(x, x.sealed ? 'done' : 'waiting')).join(''); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
      const b = el.querySelector('#bags');
      if (b) { const h = bagsHTML(v); if (b.innerHTML !== h) { b.innerHTML = h; Sfx.play('cash'); } }
    },
  };

  // ---------- phone ----------
  let pick = { k: '', ids: new Set(), declared: null, bribe: 0 };
  const myStall = v => (v.myStall.length ? v.myStall.map(t => GOODS[t].emoji).join('') : 'empty');
  const player = {
    key: v => `${v.phase}|${v.round}|${v.myBag ? v.myBag.decision + v.myBag.bribe : '-'}|${v.hand.map(c => c.id).join(',')}|${v.isOfficer && v.phase === 'inspect' ? v.smugglers.map(s => s.bribe + (s.decision || '')).join() : ''}`,
    html(v) {
      const foot = `<p class="center muted small">You: ${coins(v.myCoins)} · stall: ${myStall(v)}</p>`;
      switch (v.phase) {
        case 'market':
          if (v.isOfficer) return `<div class="big">👮 You're the officer this round</div><p class="center">The smugglers are packing. Watch their faces. Who's sweating?</p>${foot}`;
          if (v.myBag) return `<div class="big pop-in">💼 Bag sealed</div><p class="center">You packed ${v.myBag.cards.map(c => card(c.t)).join('')}<br>and you'll say: "${v.myBag.cards.length} ${GOODS[v.myBag.declared].emoji} ${GOODS[v.myBag.declared].name}"</p>${foot}`;
          return `<div class="center">Tap 1–5 cards to pack <span class="timer"></span></div>
            <div class="cu-handpick" id="hand">${v.hand.map(c => card(c.t, pick.ids.has(c.id) ? 'sel' : '', `data-id="${c.id}"`)).join('')}</div>
            <div class="center small muted">Legal: 🍎2 🧀3 🍞3 🐔4 · Contraband (worth more, risky): 🍾6 🎆7 🐊8 ⌚9</div>
            <div class="center">I declare <b id="cnt">0</b> of…</div>
            <div class="cu-declare">${LEGAL.map(t => `<button class="ghost ${pick.declared === t ? 'on' : ''}" data-t="${t}">${GOODS[t].emoji} ${GOODS[t].name}</button>`).join('')}</div>
            <button id="seal" class="wide">💼 Seal my bag</button>
            ${v.canSwap ? '<button id="swap" class="ghost small wide">♻️ Swap the selected cards for new ones (once)</button>' : ''}${foot}`;
        case 'inspect': {
          if (v.isOfficer) return `<div class="center">👮 Decide each bag <span class="timer"></span></div>
            <div class="cu-desk">${v.smugglers.map(s => `<div class="cu-deskrow ${s.decision || ''}">${avatarHTML(s)}<div><b>${esc(s.name)}</b><br>"${declared(s)}"${s.bribe ? `<br><span class="cu-bribe">💰 ${coins(s.bribe)}</span>` : ''}</div>
              ${s.decision ? `<span>${s.decision === 'pass' ? '✅' : '🔍'}</span>` : `<button class="small" data-pass="${esc(s.name)}">✅ Pass</button><button class="small danger" data-open="${esc(s.name)}">🔍 Open</button>`}</div>`).join('')}</div>
            <p class="center muted small">Open an honest bag and YOU pay them. Unopened bags pay you their bribe.</p>`;
          const b = v.myBag;
          if (!b) return `<div class="big">🛃 Inspection time</div>${foot}`;
          if (b.decision) return `<div class="big pop-in">${b.decision === 'pass' ? '✅ Waved through!' : '🔍 They\'re opening your bag…'}</div>${foot}`;
          return `<div class="center">Your bag: ${b.cards.map(c => card(c.t)).join('')}<br>You said "${b.cards.length} ${GOODS[b.declared].emoji}" <span class="timer"></span></div>
            <div class="center">Bribe the officer (paid only if they let you through):</div>
            <div class="cu-bribebox"><button class="ghost" data-b="-5">−5</button><button class="ghost" data-b="-1">−1</button><b id="bribe" class="gold">${pick.bribe}</b><button class="ghost" data-b="1">+1</button><button class="ghost" data-b="5">+5</button></div>
            <button id="offer" class="wide">💰 Offer bribe</button>
            <p class="center muted small">Current offer: ${coins(b.bribe)}. Talk them into it out loud!</p>${foot}`;
        }
        case 'reveal': {
          const r = v.results.find(x => x.name === S.me.name);
          return r ? `<div class="big pop-in">${resultLine(r)}</div>${foot}` : `<div class="big">🛃 The bags are being judged…</div>${foot}`;
        }
        case 'over': {
          const r = v.final.find(x => x.name === S.me.name);
          return `${phoneRankHTML({ rank: v.final.indexOf(r) + 1, score: r.total }, 'points')}<p class="center small">${r.coins} coins + ${r.goods} goods + ${r.bonus} bonus</p>`;
        }
      }
      return '';
    },
    mount(el, v) {
      const k = `${v.round}`;
      if (pick.k !== k) pick = { k, ids: new Set(), declared: null, bribe: 0 };
      const hand = el.querySelector('#hand');
      if (hand) {
        const ids = new Set(v.hand.map(c => c.id));
        pick.ids.forEach(id => { if (!ids.has(id)) pick.ids.delete(id); });
        const sync = () => {
          hand.querySelectorAll('[data-id]').forEach(c => c.classList.toggle('sel', pick.ids.has(c.dataset.id)));
          el.querySelector('#cnt').textContent = pick.ids.size;
          el.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === pick.declared));
          el.querySelector('#seal').disabled = !pick.ids.size || pick.ids.size > 5 || !pick.declared;
        };
        hand.querySelectorAll('[data-id]').forEach(c => c.onclick = () => {
          const id = c.dataset.id;
          if (pick.ids.has(id)) pick.ids.delete(id); else if (pick.ids.size < 5) pick.ids.add(id); else return Sfx.play('buzz');
          Sfx.play('tap'); sync();
        });
        el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { pick.declared = b.dataset.t; Sfx.play('tap'); sync(); });
        el.querySelector('#seal').onclick = async () => {
          const r = await send('pack', { ids: [...pick.ids], declared: pick.declared });
          if (!r.error) { Sfx.play('place'); buzz(40); }
        };
        const sw = el.querySelector('#swap');
        if (sw) sw.onclick = async () => {
          if (!pick.ids.size) return Sfx.play('buzz');
          const r = await send('swap', { ids: [...pick.ids] });
          if (!r.error) { pick.ids.clear(); Sfx.play('whoosh'); }
        };
        sync();
      }
      if (el.querySelector('#offer')) {
        const max = v.myCoins;
        el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => {
          pick.bribe = Math.max(0, Math.min(max, pick.bribe + Number(b.dataset.b)));
          el.querySelector('#bribe').textContent = pick.bribe; Sfx.play('tap');
        });
        el.querySelector('#offer').onclick = async () => { const r = await send('bribe', { amount: pick.bribe }); if (!r.error) Sfx.play('cash'); };
      }
      const pidOf = name => (v.smugglers.find(s => s.name === name) || {}).name;
      el.querySelectorAll('[data-pass],[data-open]').forEach(b => b.onclick = async () => {
        const name = b.dataset.pass || b.dataset.open;
        const r = await send('decide', { name: pidOf(name), how: b.dataset.pass ? 'pass' : 'open' });
        if (!r.error) Sfx.play(b.dataset.pass ? 'good' : 'sus');
      });
      if (v.phase === 'market' && !v.myBag && !v.isOfficer) buzz(40);
      if (v.phase === 'over' && v.final[0].name === S.me.name) confetti(60);
    },
  };

  Games.customs = {
    intro: {
      emoji: '🛃', title: 'Nothing to Declare',
      rules: [
        'Each round one player is the <b>👮 Customs Officer</b>. Everyone else is a smuggler.',
        'Secretly pack <b>1–5 cards</b> in your bag and declare ONE legal good: "3 cheese, officer." The <b>number</b> must be true, the <b>kind</b> doesn\'t. 🐊 Contraband is worth way more.',
        'Offer bribes from your phone and <b>argue out loud</b>. The officer waves each bag through (pocketing the bribe) or <b>opens</b> it.',
        'Opened and honest? <b>The officer pays you.</b> Opened and lying? Contraband is confiscated and you pay the fine.',
        'At the end: coins + goods in your stall + 👑 bonuses for having the most of each legal good.',
      ],
    },
    host,
    player,
  };
})();
