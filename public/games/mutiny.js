(() => {
  const CARDS = { aye: ['👍', 'Aye'], nay: ['👎', 'Nay'], rob: ['🗡️', 'Rob'], guard: ['🛡️', 'Guard'], skim: ['🤏', 'Skim'] };
  const CARD_HELP = { aye: 'vote for this split', nay: 'vote against it. First Nay becomes Captain', rob: 'steal from whoever your dagger points at',
    guard: 'anyone who robs you gets robbed back', skim: 'first skimmer grabs a secret treasure from the hold' };
  const gold = n => `<b class="gold">${n}</b>`;
  const itemHTML = (it, cls = '', attrs = '') => `<span class="mu-item ${cls}" ${attrs}><i>${it.emoji}</i><small>${it.value}</small>${it.to ? avatarHTML(it.to) : ''}</span>`;
  const lootHTML = v => `<div class="mu-loot">${v.loot.map((it, i) => itemHTML(it, 'pop-in', `style="animation-delay:${i * 0.12}s"`)).join('')}</div>`;
  const navyMeter = v => `<div class="mu-navy" title="The Navy is somewhere in the hold">🚢 <span class="mu-meter"><i style="width:${Math.round(v.danger * 100)}%"></i></span></div>`;
  const crewHTML = v => `<div class="mt-ship">${v.crew.map(p => `<span class="mt-pirate ${p.captain ? 'cap' : ''}">${p.captain ? '<span class="hat">🎩</span>' : ''}${avatarHTML(p, 'lg')}
      <small>${esc(p.name)}</small><small class="muted">💰×${p.stash}</small>
      ${v.phase === 'act' ? `<small>${p.locked ? '🂠 locked' : '🤔'}</small>${p.dagger ? `<span class="mu-dagger">🗡️→${avatarHTML(p.dagger)}</span>` : ''}` : ''}</span>`).join('')}</div>`;
  const head = v => `<div class="center muted">Voyage ${v.voyage}${v.attempt > 1 ? ` · deal #${v.attempt}` : ''} · 🎩 Captain ${esc(v.captain.name)} · ${navyMeter(v)}</div>`;

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.voyage}|${v.attempt}|${v.lastCall}`,
    html(v) {
      switch (v.phase) {
        case 'show':
          return `${head(v)}<h2 class="center">⚓ ${v.attempt > 1 ? '2 more treasures hauled up. The pot grows!' : 'Treasure hauled up from the deep!'}</h2>${lootHTML(v)}
            <div class="center">Worth ${gold(v.lootValue)} gold in total</div>${crewHTML(v)}`;
        case 'split':
          return `${head(v)}<h2 class="center">🎩 Captain ${esc(v.captain.name)} is handing out the loot… <span class="timer"></span></h2>${lootHTML(v)}
            <p class="center muted">Beg, bribe, threaten. Promises are not binding. 🏴‍☠️</p>${crewHTML(v)}`;
        case 'act':
          return `${head(v)}<h2 class="center">${v.lastCall ? '⏳ Everyone\'s locked in! Last chance to change…' : '🂠 Pick your card in secret. Point your dagger in public.'} <span class="timer"></span></h2>
            ${lootHTML(v)}<div id="crew">${crewHTML(v)}</div>
            <p class="center muted small">👍 Aye · 👎 Nay · 🗡️ Rob (your dagger's target) · 🛡️ Guard (rob back) · 🤏 Skim (first one sneaks a treasure)</p>`;
        case 'resolve': {
          const t = v.stepTime, end = v.steps.length * t;
          const o = v.outcome;
          return `${head(v)}<div class="mu-steps">${v.steps.map((s, i) => `<div class="mu-step slide-in ${s.bad ? 'bad' : ''}" style="animation-delay:${i * t}s">
              <span class="mu-card flip" style="animation-delay:${i * t}s">${s.card ? CARDS[s.card][0] : '🥶'}</span>${avatarHTML(s)}<b>${esc(s.name)}${s.captain ? ' 🎩' : ''}</b> ${esc(s.text)}</div>`).join('')}</div>
            <div class="winner small pop-in" style="animation-delay:${end + 0.3}s">👍 ${v.vote.ayes} vs 👎 ${v.vote.nays} · ${esc(o.line)}<br>
              <small>${o.result === 'pass' ? `Loot handed out. ${esc(o.newCap.name)} stays Captain.`
                : o.result === 'tie' ? `A tie: loot handed out, and ${esc(o.newCap.name)} takes the hat.`
                : o.result === 'capnay' ? 'Loot goes back. Captain stays. 2 more treasures!'
                : `Loot goes back, 2 more treasures hauled up. 🎩 ${esc(o.newCap.name)} is the new Captain!`}</small></div>`;
        }
        case 'navy':
          return `<div class="mu-navybig pop-in">🚢🚢🚢</div><h1 class="center">THE ROYAL NAVY!</h1>
            <p class="center">${v.navySkimmed ? 'Someone skimmed the hold and found the Navy.' : 'The Navy was in the hold.'} ${v.lost ? `${v.lost} treasures on the table are seized! ` : ''}Open your stashes!</p>
            <div class="mu-final">${v.final.map((r, i) => `<div class="mu-fin slide-in" style="animation-delay:${0.6 + i * 0.4}s">${avatarHTML(r, 'lg')}<b>${esc(r.name)}</b><span class="mu-stashrow">${r.items}</span>${gold(r.total)}</div>`).join('')}</div>`;
        case 'over':
          return overHTML(v, w => `🏴‍☠️ ${esc(w.name)} sails off the richest pirate!`, 'gold')
            + `<div class="center muted small">${v.final.filter(r => r.robbed || r.guarded || r.skimmed).map(r => `${esc(r.name)}: ${r.robbed ? `🗡️${r.robbed} ` : ''}${r.guarded ? `🛡️${r.guarded} ` : ''}${r.skimmed ? `🤏${r.skimmed}` : ''}`).join(' · ')}</div>`;
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'show') Sfx.play('cash');
      if (v.phase === 'split') Sfx.play('whoosh');
      if (v.phase === 'act') Sfx.play(v.lastCall ? 'tick' : 'sus');
      if (v.phase === 'resolve') {
        v.steps.forEach((s, i) => setTimeout(() => Sfx.play(s.card === 'rob' ? 'scratch' : s.card === 'skim' ? 'cash' : s.card === 'guard' ? 'gavel' : 'pop'), i * v.stepTime * 1000));
        setTimeout(() => Sfx.play(v.outcome.result === 'fail' ? 'boo' : 'good'), v.steps.length * v.stepTime * 1000 + 300);
      }
      if (v.phase === 'navy') { Sfx.play('airhorn'); setTimeout(() => Sfx.play('drum'), 600); }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const c = el.querySelector('#crew');
      if (c) { const h = crewHTML(v); if (c.innerHTML !== h) { c.innerHTML = h; Sfx.play('tap'); } }
    },
  };

  // ---------- phone ----------
  let draft = { k: '', split: {}, who: null };
  const stashLine = v => `<p class="center muted small">Your secret stash: ${v.myStash.map(it => it.emoji).join('') || 'empty'} = ${gold(v.myStashValue)}</p>`;
  const player = {
    key: v => `${v.phase}|${v.voyage}|${v.attempt}|${v.myPick}|${v.myDagger}|${v.lastCall}|${v.myStash.length}`,
    html(v) {
      switch (v.phase) {
        case 'show':
          return `<div class="big">⚓ Treasure!</div><div class="mu-loot phone">${v.loot.map(it => itemHTML(it)).join('')}</div>
            <p class="center">${v.isCap ? '🎩 You\'re the Captain. Get ready to hand it out.' : `🎩 ${esc(v.captain.name)} will hand it out.`}</p>${stashLine(v)}`;
        case 'split':
          if (!v.isCap) return `<div class="big">🎩 ${esc(v.captain.name)} is splitting the loot…</div><div class="mu-loot phone">${v.loot.map(it => itemHTML(it)).join('')}</div>
            <p class="center muted">Make your case out loud. Threats welcome.</p>${stashLine(v)}`;
          return `<div class="center">🎩 Tap a pirate, then tap treasures to give them <span class="timer"></span></div>
            <div class="mu-who" id="who">${v.crew.map(p => `<button class="ghost small" data-who="${esc(p.name)}">${avatarHTML(p)}${esc(p.name)}<span class="gold" data-sum="${esc(p.name)}"></span></button>`).join('')}</div>
            <div class="mu-loot phone pick" id="items">${v.loot.map(it => `<span class="mu-item" data-id="${it.id}"><i>${it.emoji}</i><small>${it.value}</small><em></em></span>`).join('')}</div>
            <div class="lw-btns"><button class="ghost small" id="even">⚖️ Spread out</button><button class="ghost small" id="mine">😈 All mine</button></div>
            <button id="go" class="wide">✅ That's the deal</button>`;
        case 'act': {
          const mine = v.myLoot.length ? v.myLoot.map(it => `${it.emoji}${it.value}`).join(' ') : 'nothing 😤';
          return `<div class="center">This deal gives you: <b>${mine}</b> <span class="timer"></span></div>
            <div class="mu-cards">${Object.entries(CARDS).map(([k, [e, nm]]) => `<button class="${v.myPick === k ? 'on' : 'ghost'}" data-card="${k}"><span>${e}</span>${nm}<small>${CARD_HELP[k]}</small></button>`).join('')}</div>
            <div class="center small">🗡️ Dagger points at (everyone sees this):</div>
            <div class="mu-who">${['', ...v.crew.filter(p => p.name !== S.me.name).map(p => p.name)].map(nm => `<button class="small ${v.myDagger === (nm || null) ? '' : 'ghost'}" data-dagger="${esc(nm)}">${nm ? esc(nm) : 'nobody'}</button>`).join('')}</div>
            <p class="center muted small">${v.myPick ? `Locked in: ${CARDS[v.myPick][0]} ${CARDS[v.myPick][1]}. You can still change it.` : 'Pick a card to lock in.'}</p>${stashLine(v)}`;
        }
        case 'resolve':
          return `<div class="big pop-in">${v.outcome.result === 'fail' ? '👎 Deal rejected!' : '👍 Deal done'}</div>
            ${v.news.map(t => `<p class="center bubble">${esc(t)}</p>`).join('')}
            <p class="center">${v.outcome.newCap.name === S.me.name ? '🎩 You\'re Captain next!' : ''}</p>${stashLine(v)}`;
        case 'navy': {
          const me = v.final.find(r => r.name === S.me.name);
          return `<div class="big pop-in">🚢 THE NAVY!</div><p class="center">Your stash: ${me.items} = ${gold(me.total)}</p>`;
        }
        case 'over':
          return phoneRankHTML(v, 'gold');
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'split' && v.isCap) {
        const k = `${v.voyage}|${v.attempt}`;
        const names = v.crew.map(p => p.name);
        const spread = () => Object.fromEntries(v.loot.map((it, i) => [it.id, names[i % names.length]]));
        if (draft.k !== k) draft = { k, split: spread(), who: names[0] };
        const sync = () => {
          el.querySelectorAll('[data-who]').forEach(b => b.className = `small ${b.dataset.who === draft.who ? '' : 'ghost'}`);
          el.querySelectorAll('[data-id]').forEach(t => {
            const to = v.crew.find(p => p.name === draft.split[t.dataset.id]);
            t.querySelector('em').innerHTML = to ? avatarHTML(to) : '';
          });
          el.querySelectorAll('[data-sum]').forEach(s => {
            const sum = v.loot.filter(it => draft.split[it.id] === s.dataset.sum).reduce((a, it) => a + it.value, 0);
            s.textContent = sum ? ` ${sum}` : '';
          });
        };
        el.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { draft.who = b.dataset.who; Sfx.play('tap'); sync(); });
        el.querySelectorAll('[data-id]').forEach(t => t.onclick = () => { draft.split[t.dataset.id] = draft.who; Sfx.play('cash'); sync(); });
        el.querySelector('#even').onclick = () => { draft.split = spread(); sync(); };
        el.querySelector('#mine').onclick = () => { v.loot.forEach(it => (draft.split[it.id] = names[0])); Sfx.play('cash'); sync(); };
        el.querySelector('#go').onclick = async () => { const r = await send('split', { split: draft.split }); if (!r.error) Sfx.play('cash'); };
        sync(); buzz(60); Sfx.play('ding');
      }
      el.querySelectorAll('[data-card]').forEach(b => b.onclick = async () => { const r = await send('pick', { card: b.dataset.card }); if (!r.error) { Sfx.play('place'); buzz(25); } });
      el.querySelectorAll('[data-dagger]').forEach(b => b.onclick = async () => { const r = await send('dagger', { name: b.dataset.dagger }); if (!r.error) Sfx.play('scratch'); });
      if (v.phase === 'act' && !v.myPick) buzz(40);
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
  };

  Games.mutiny = {
    intro: {
      emoji: '🏴‍☠️', title: 'Mutiny!',
      rules: [
        'Each voyage the <b>🎩 Captain</b> hauls up treasure and decides who gets each piece.',
        'Then everyone secretly plays ONE card: <b>👍 Aye</b>, <b>👎 Nay</b>, <b>🗡️ Rob</b> (steal from whoever your dagger points at), <b>🛡️ Guard</b> (rob your robbers back) or <b>🤏 Skim</b> (first one sneaks a treasure from the hold).',
        'Your <b>dagger</b> is public. Point it at someone to threaten them… but it only matters if you actually play Rob.',
        'More Aye: loot is handed out. More Nay: the loot goes back, the pot grows, and the <b>first Nay</b> becomes Captain.',
        'The <b>🚢 Navy</b> is hiding in the hold. When it shows up the game ends instantly. Stashes are secret. Richest pirate wins.',
      ],
    },
    host,
    player,
  };
})();
