(() => {
  const money = n => '$' + Number(n || 0).toLocaleString('en-US');

  // ---------- the auctioneer's voice (browser text-to-speech on the TV) ----------
  let voices = [];
  const loadVoices = () => { try { voices = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); } catch { voices = []; } };
  if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.addEventListener('voiceschanged', loadVoices); }
  function say(text, { cut = true, rate = 1.15, pitch = 0.8 } = {}) {
    if (!('speechSynthesis' in window) || Sfx.muted) return;
    if (cut) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = voices.find(x => /david|mark|guy|male/i.test(x.name)) || voices[0];
    if (v) u.voice = v;
    u.rate = rate; u.pitch = pitch;
    speechSynthesis.speak(u);
  }
  const hush = () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); };

  const itemCard = (i, cls = '') => `<div class="lot-card ${cls}">
      ${i.img ? `<img src="${i.img}" alt="">` : '<div class="nodraw">(no picture… trust me)</div>'}
      <div class="lot-name">${esc(i.name)}</div>${i.pitch ? `<div class="lot-pitch">“${esc(i.pitch)}”</div>` : ''}</div>`;
  const wallets = v => `<div class="wallets">${v.scoreboard.map(s => `<span>${avatarHTML(s)} ${esc(s.name)} <b>${s.score}</b></span>`).join('')}</div>`;

  // ---------- host (TV) ----------
  let tick = null, lastBids = 0;
  const host = {
    unmount() { clearInterval(tick); },
    key: v => `${v.phase}|${v.lot ? v.lot.no : 0}`,
    html(v) {
      switch (v.phase) {
        case 'create':
          return `<div class="prompt big-prompt pop-in">🛠️ Invent ${v.per > 1 ? `${v.per} cursed products` : 'a cursed product'}!</div>
            <p class="center muted">Your phone gives you a listing. Draw it, name it, write a sales pitch. Then it all goes up for auction, with no names attached.</p>
            <div class="center"><span class="bounce" style="font-size:5em">🔨</span></div>
            <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${this.status(v)}</div>`;
        case 'lot':
        case 'sold': {
          const l = v.lot;
          return `<div class="center muted">Lot ${l.no} of ${l.of} · listed under “${esc(l.listing)}”</div>
            <div class="auction">
              ${itemCard(l, 'pop-in')}
              <div class="bid-panel">
                <div class="muted">Current bid</div>
                <div class="bid-amt" id="bidAmt">${l.bid ? money(l.bid.amount) : '$0'}</div>
                <div id="bidBy" class="bid-by">${l.bid ? chip(l.bid.by) : '<span class="muted">No bids yet</span>'}</div>
                <div id="going" class="going">${v.phase === 'sold' ? '' : 'Bid on your phone!'}</div>
                ${v.phase === 'sold' ? `<div class="sold-stamp">${l.soldTo ? 'SOLD!' : 'NO SALE'}</div>
                  <div class="center">${l.soldTo ? `to ${chip(l.soldTo)} for <b>${money(l.bid.amount)}</b>` : 'Back to the maker\'s garage 🏚️'}</div>
                  ${l.stung ? `<div class="center">😈 Runner-up ${chip(l.stung)} pays <b>${money(l.stung.paid)}</b> anyway. Nothing for you!</div>` : ''}` : ''}
              </div>
            </div>${wallets(v)}`;
        }
        case 'appraise':
          return `<div class="prompt pop-in">🧐 Appraisal time: vote for the best item on your phone (not one you made)</div>
            <div class="center muted">Every vote adds ${money(200)} to the item's owner. The favorite is <b>PRICELESS</b> (+${money(400)} more). <span class="timer"></span></div>${timebar()}
            <div class="haul">${v.items.map((i, k) => `<div class="haul-item pop-in" style="animation-delay:${k * 0.05}s">${i.img ? `<img src="${i.img}" alt="">` : '<div class="nodraw">?</div>'}
              <b>${esc(i.name)}</b><span class="muted small">${i.unsold ? 'unsold' : `${money(i.price)} · ${esc(i.owner.name)}`}</span></div>`).join('')}</div>
            <div id="status" class="center muted">${this.status(v)}</div>`;
        case 'reveal':
          return `<h2 class="center">The appraisal is in…</h2>
            <div class="appraisals">${v.appraisals.map((a, k) => `<div class="appraisal slide-in ${a.priceless ? 'priceless' : ''}" style="animation-delay:${0.3 + k * 0.2}s">
              ${a.img ? `<img src="${a.img}" alt="">` : '<div class="nodraw">?</div>'}
              <div><b>${esc(a.name)}</b>${a.priceless ? ' <span class="badge">💎 PRICELESS</span>' : ''}
                <div class="muted small">made by ${esc(a.maker.name)} · ${a.unsold ? 'never sold' : `bought by ${esc(a.owner.name)} for ${money(a.price)}`}</div></div>
              <div class="cash">+${money(a.value)}</div></div>`).join('')}</div>
            <div class="center muted">Final standings in <span class="timer"></span></div>`;
        case 'over': {
          const w = v.scoreboard[0];
          return `<div class="center">${avatarHTML(w, 'xl')}</div><div class="winner pop-in">🔨 ${esc(w.name)} is the tycoon of trash!</div>${scoreList(v.scoreboard)}
            <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
        }
      }
      return '';
    },
    status(v) {
      if (v.phase === 'create') return v.players.map(p => chip({ ...p, name: `${p.name} ${p.made}/${v.per}` }, p.made >= v.per ? 'done' : 'waiting')).join('');
      if (v.phase === 'appraise') return `${v.votesCast} / ${v.votesNeeded} voted`;
      return '';
    },
    mount(el, v) {
      clearInterval(tick);
      if (v.phase === 'lot') {
        const l = v.lot;
        lastBids = l.bids;
        Sfx.play('gavel');
        say(`Lot ${l.no}! ${l.name}. ${l.pitch || ''} Who'll start me at ten dollars?`);
        let said = '';
        tick = setInterval(() => {
          const g = el.querySelector('#going');
          if (!g) return clearInterval(tick);
          const s = Clock.left() / 1000;
          const text = !lastBids ? 'Bid on your phone!' : s <= 2.2 ? 'Going twice…' : s <= 4.4 ? 'Going once…' : '';
          if (text !== g.textContent) {
            g.textContent = text;
            g.classList.toggle('hot', /Going/.test(text));
            if (/Going/.test(text) && text !== said) { said = text; Sfx.play('tick'); say(text.replace('…', '!'), { cut: false }); }
            if (!/Going/.test(text)) said = '';
          }
        }, 150);
      }
      if (v.phase === 'sold') {
        Sfx.play('gavel');
        const l = v.lot;
        say(l.soldTo ? `Sold! To ${l.soldTo.name}, for ${l.bid.amount} dollars!` : 'No bids? Nobody? Tough crowd.');
        if (l.soldTo) setTimeout(() => Sfx.play('cash'), 450);
      }
      if (v.phase === 'appraise') { hush(); Sfx.play('reveal'); }
      if (v.phase === 'reveal') { Sfx.play('drum'); setTimeout(() => { Sfx.play('fanfare'); confetti(80); }, 1200); }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = this.status(v); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
      if (v.phase === 'lot' && v.lot.bids !== lastBids) {
        lastBids = v.lot.bids;
        const amt = el.querySelector('#bidAmt');
        amt.textContent = money(v.lot.bid.amount);
        amt.classList.remove('bump'); void amt.offsetWidth; amt.classList.add('bump');
        el.querySelector('#bidBy').innerHTML = chip(v.lot.bid.by);
        const w = el.querySelector('.wallets');
        if (w) w.outerHTML = wallets(v);
        Sfx.play('cash');
        say(`${v.lot.bid.amount}! ${v.lot.bid.by.name}!`, { rate: 1.35 });
      }
    },
  };

  // ---------- phone ----------
  let autoTimer = null;
  const player = {
    unmount() { clearInterval(autoTimer); },
    key: v => `${v.phase}|${v.lot ? v.lot.no : 0}|${v.made}|${v.myVote}`,
    html(v) {
      switch (v.phase) {
        case 'create':
          if (!v.listing) return '<div class="big pop-in">Your junk is ready ✅</div><p class="center muted">Waiting for the other inventors…</p>';
          return `<div class="muted small">Item ${v.made + 1} of ${v.per} · <span class="timer"></span></div>
            <div class="muted small">Your listing:</div><div class="prompt">${esc(v.listing)}</div>
            <div id="pad"></div>
            <form id="itemForm" class="item-form">
              <input id="iname" maxlength="40" autocomplete="off" placeholder="Product name (The Toast-Inator 3000)">
              <input id="ipitch" maxlength="100" autocomplete="off" placeholder="Sales pitch (optional, the auctioneer reads it)">
              <button>List it for auction 🔨</button></form>`;
        case 'lot': {
          const l = v.lot;
          if (v.myItem) return `<div class="big pop-in">That's YOUR item! 🤫</div>
            <p class="center muted">Hype it up out loud, without admitting it's yours. Whatever it sells for goes to you.</p>`;
          return `<div class="center muted small">Lot ${l.no} of ${l.of}</div><div class="prompt center">${esc(l.name)}</div>
            <div class="bid-box"><div class="muted small">Current bid</div><div class="bid-amt" id="pbid">${l.bid ? money(l.bid.amount) : '$0'}</div>
            <div id="plead" class="lead">${v.leading ? "🙌 You're winning!" : ''}</div></div>
            <div class="bid-btns">${v.steps.map(s => `<button data-step="${s}">+${money(s)}<small></small></button>`).join('')}</div>
            <div class="center muted">Your wallet: <b id="pcash">${money(v.cash)}</b></div>`;
        }
        case 'sold': {
          const l = v.lot;
          if (v.won) return `<div class="big pop-in">You bought it! 🎉</div><p class="center muted">${esc(l.name)} · −${money(l.bid.amount)}</p>`;
          if (v.myItem) return `<div class="big pop-in">${l.soldTo ? `Sold for ${money(l.bid.amount)}! 💰` : 'Nobody bid on it 😢'}</div>
            <p class="center muted">${l.soldTo ? 'Cha-ching.' : "It's still yours. Maybe it'll be appraised as a masterpiece."}</p>`;
          return `<div class="big pop-in">${l.soldTo ? `Sold to ${esc(l.soldTo.name)}!` : 'No sale!'}</div>`;
        }
        case 'appraise':
          if (v.myVote) return '<div class="big pop-in">Appraised 🧐</div><p class="center muted">Waiting for the others…</p>';
          return `<div class="prompt">Which item is the best? <span class="timer"></span></div>
            <div class="muted small">Not one you made. Every vote makes it worth more to whoever owns it.</div>
            <div class="haul-pick">${v.items.filter(i => !v.myItemIds.includes(i.id)).map(i => `<button data-id="${i.id}">
              ${i.img ? `<img src="${i.img}" alt="">` : '<span class="nodraw">?</span>'}<span>${esc(i.name)}</span></button>`).join('')}</div>`;
        case 'reveal':
        case 'over':
          return `<div class="big pop-in">${v.rank === 1 ? '🏆 Richest in the room!' : `You're #${v.rank}`}</div>
            <p class="center muted">${money(v.cash)}${v.owned.length ? ` · You own: ${v.owned.map(esc).join(', ')}` : ''}</p>`;
      }
      return '';
    },
    mount(el, v) {
      clearInterval(autoTimer);
      if (v.phase === 'create' && v.listing) {
        const pad = DrawPad(el.querySelector('#pad'));
        let sent = false;
        const submit = async auto => {
          if (sent) return;
          const name = el.querySelector('#iname').value, pitch = el.querySelector('#ipitch').value;
          if (!name.trim() && pad.isEmpty()) { if (!auto) toast('Draw it or name it first!'); return; }
          sent = true;
          const r = await send('item', { name, pitch, img: pad.isEmpty() ? null : pad.toDataURL() });
          if (r.error) sent = false; else { Sfx.play('ding'); buzz(30); }
        };
        el.querySelector('#itemForm').onsubmit = e => { e.preventDefault(); submit(false); };
        autoTimer = setInterval(() => { if (Clock.deadline && Clock.left() < 1500) { clearInterval(autoTimer); submit(true); } }, 200);
      }
      if (v.phase === 'lot' && !v.myItem) {
        el.querySelectorAll('[data-step]').forEach(b => b.onclick = async () => {
          const r = await send('bid', { lot: v.lot.no, step: Number(b.dataset.step) });
          if (!r.error) { Sfx.play('cash'); buzz(25); }
        });
        this.update(el, v);
      }
      if (v.phase === 'sold' && (v.won || (v.myItem && v.lot.soldTo))) { Sfx.play('cash'); confetti(40); }
      el.querySelectorAll('.haul-pick button').forEach(b => b.onclick = async () => {
        el.querySelectorAll('.haul-pick button').forEach(x => x.disabled = true);
        const r = await send('appraise', { id: b.dataset.id });
        if (r.error) el.querySelectorAll('.haul-pick button').forEach(x => x.disabled = false); else Sfx.play('ding');
      });
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
    update(el, v) {
      if (v.phase !== 'lot' || v.myItem) return;
      const cur = v.lot.bid ? v.lot.bid.amount : 0;
      const pb = el.querySelector('#pbid');
      if (pb) pb.textContent = money(cur);
      const pl = el.querySelector('#plead');
      if (pl) pl.textContent = v.leading ? "🙌 You're winning!" : v.lot.bid ? 'Outbid! Go higher?' : '';
      const pc = el.querySelector('#pcash');
      if (pc) pc.textContent = money(v.cash);
      el.querySelectorAll('[data-step]').forEach(b => {
        const amt = cur + Number(b.dataset.step);
        b.querySelector('small').textContent = `bid ${money(amt)}`;
        b.disabled = v.leading || amt > v.cash;
      });
    },
  };

  Games.auction = {
    intro: {
      emoji: '🔨', title: 'Going, Going, Gone!',
      rules: [
        'Your phone gives you a listing like “A cursed household appliance”. <b>Draw it, name it, pitch it.</b>',
        'Everything is auctioned off here, one lot at a time, with no names. Everyone starts with <b>$1,000</b>.',
        'Bid from your phone. A bid in the last few seconds puts the clock back up. Going once, going twice…',
        'The money goes to whoever made the item, so hype up your own junk (without admitting it\'s yours).',
        'At the end, everyone votes for the best item. Each vote adds $200 to its owner, and the favorite is <b>PRICELESS</b> (+$400). Richest player wins!',
      ],
    },
    host,
    player,
  };
})();
