(() => {
  // Every model lives in a 600 x 600 box and has its own spot for each body part: [x, y, width] of a 4:3 frame.
  // The drawing pad shows exactly that frame of the (grey) model, so whatever you draw lands right there on the
  // body, and a piece drawn for one model drops into the same spot on any other (a hat drawn for a snake ends up
  // on the giraffe's head, sneakers drawn for a human end up on the snake's tail…).
  const BOX = 600;
  const SPOTS = {
    human: { hat: [220, 20, 160], top: [170, 170, 260], bottom: [180, 340, 240], shoes: [210, 480, 180] },
    cat: { hat: [380, 165, 130], top: [290, 265, 190], bottom: [130, 300, 230], shoes: [170, 420, 280] },
    dog: { hat: [70, 215, 140], top: [120, 300, 200], bottom: [290, 300, 200], shoes: [140, 380, 330] },
    snake: { hat: [280, 120, 140], top: [200, 220, 200], bottom: [200, 390, 240], shoes: [30, 450, 180] },
    octopus: { hat: [210, 40, 180], top: [180, 190, 240], bottom: [140, 320, 320], shoes: [100, 440, 400] },
    giraffe: { hat: [395, 10, 110], top: [140, 280, 230], bottom: [150, 390, 220], shoes: [140, 450, 240] },
    fish: { hat: [340, 150, 150], top: [260, 230, 180], bottom: [160, 250, 170], shoes: [0, 200, 240] },
    trex: { hat: [380, 60, 150], top: [190, 230, 230], bottom: [180, 360, 190], shoes: [190, 460, 190] },
  };
  const LAYERS = ['shoes', 'bottom', 'top', 'hat']; // later = on top
  const SLOT_EMOJI = { hat: '🎩', top: '👕', bottom: '👖', shoes: '👟' };
  // view = [x, y, w, h] to show only part of the model (the drawing pad's guide). guide = faint grey version.
  function modelSVG(model, tone, guide, view) {
    const F = guide ? '#ececec' : tone, L = guide ? '#b8b8b8' : 'rgba(0,0,0,.4)';
    const INK = guide ? '#cfcfcf' : '#222', SHADE = guide ? 'rgba(0,0,0,.05)' : 'rgba(0,0,0,.18)';
    const PINK = guide ? '#e2e2e2' : '#ffb3c6', WHITE = guide ? '#f6f6f6' : '#fff';
    const g = inner => `<g fill="${F}" stroke="${L}" stroke-width="5" stroke-linejoin="round">${inner}</g>`;
    const shade = inner => `<g fill="${SHADE}">${inner}</g>`;
    const cap = 'stroke-linecap="round" stroke-linejoin="round"';
    // a thick rounded limb along a path (tails, tentacles, snake bodies)
    const tube = (d, w) => `<path d="${d}" fill="none" stroke="${L}" stroke-width="${w + 10}" ${cap}/><path d="${d}" fill="none" stroke="${F}" stroke-width="${w}" ${cap}/>`;
    const line = (d, w = 4, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" ${cap}/>`;
    const dot = (x, y, r, c = INK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
    const eye = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${WHITE}" stroke="${L}" stroke-width="3"/>${dot(x + r * 0.25, y, r * 0.5)}`;
    let s;
    switch (model) {
      case 'cat': // on all fours, facing right, tail up
        s = tube('M180 360 Q105 345 112 260 Q116 215 145 200', 26)
          + g(`<rect x="192" y="395" width="32" height="128" rx="15"/><rect x="236" y="400" width="32" height="123" rx="15"/>
            <rect x="352" y="395" width="32" height="128" rx="15"/><rect x="394" y="395" width="32" height="128" rx="15"/>
            <ellipse cx="300" cy="370" rx="135" ry="62"/>
            <polygon points="400,262 410,196 444,244"/><polygon points="452,242 486,200 490,266"/><circle cx="445" cy="296" r="55"/>`)
          + `<g fill="${PINK}"><polygon points="410,250 415,214 434,242"/><polygon points="462,242 482,216 482,254"/></g>`
          + line('M262 314 q12 22 0 44 M300 310 q12 24 0 48 M338 314 q12 22 0 44', 9, SHADE)
          + `<g fill="${INK}"><ellipse cx="428" cy="288" rx="5" ry="9"/><ellipse cx="466" cy="288" rx="5" ry="9"/></g>`
          + `<polygon points="440,306 454,306 447,314" fill="${PINK}"/>` + line('M447 314 Q441 323 433 319 M447 314 Q453 323 461 319', 3)
          + line('M472 312 L522 302 M472 318 L522 324 M422 312 L380 304 M422 318 L382 326', 2);
        break;
      case 'dog': // a long wiener dog, facing left
        s = tube('M468 362 Q515 345 540 302', 14)
          + g(`<rect x="165" y="398" width="30" height="84" rx="13"/><rect x="207" y="398" width="30" height="84" rx="13"/>
            <rect x="378" y="398" width="30" height="84" rx="13"/><rect x="420" y="398" width="30" height="84" rx="13"/>
            <ellipse cx="174" cy="484" rx="22" ry="9"/><ellipse cx="216" cy="484" rx="22" ry="9"/><ellipse cx="387" cy="484" rx="22" ry="9"/><ellipse cx="429" cy="484" rx="22" ry="9"/>
            <ellipse cx="305" cy="375" rx="172" ry="54"/><ellipse cx="88" cy="342" rx="44" ry="25"/><ellipse cx="135" cy="318" rx="50" ry="44"/>
            <ellipse cx="158" cy="338" rx="20" ry="40" transform="rotate(-12 158 338)"/>`)
          + shade('<ellipse cx="158" cy="338" rx="15" ry="35" transform="rotate(-12 158 338)"/><ellipse cx="300" cy="402" rx="140" ry="20"/>')
          + dot(48, 336, 10) + dot(116, 306, 6) + line('M60 356 Q78 364 96 356', 3);
        break;
      case 'snake': { // coiled up, head raised
        const body = 'M70 530 Q300 592 480 522 Q560 482 462 452 Q330 420 250 452 Q170 486 222 382 Q262 302 322 250';
        s = `<path d="M392 214 L428 208 M428 208 L442 196 M428 208 L442 220" fill="none" stroke="${guide ? '#ddd' : '#e0245e'}" stroke-width="4" ${cap}/>`
          + tube(body, 52) + `<path d="${body}" fill="none" stroke="${SHADE}" stroke-width="22" stroke-dasharray="18 34" ${cap}/>`
          + g('<ellipse cx="348" cy="222" rx="54" ry="36" transform="rotate(-18 348 222)"/>')
          + eye(338, 208, 9) + eye(370, 197, 9) + dot(390, 222, 2.5);
        break;
      }
      case 'octopus': {
        const arms = [[222, 300, 96, 520], [244, 312, 150, 560], [268, 318, 215, 578], [290, 322, 275, 585],
          [310, 322, 330, 585], [332, 318, 388, 578], [356, 312, 452, 560], [378, 300, 506, 520]];
        s = arms.map(([x0, y0, x1, y1], i) => {
          const L4 = i < 4;
          return tube(`M${x0} ${y0} Q${(x0 + x1) / 2 + (L4 ? -30 : 30)} ${(y0 + y1) / 2 + 30} ${x1} ${y1} q${L4 ? -6 : 6} 22 ${L4 ? 18 : -18} 20`, 26);
        }).join('')
          + g('<ellipse cx="300" cy="205" rx="115" ry="122"/>')
          + shade('<circle cx="250" cy="140" r="14"/><circle cx="350" cy="120" r="10"/><circle cx="335" cy="170" r="8"/>')
          + eye(262, 240, 20) + eye(338, 240, 20) + line('M286 285 Q300 296 314 285');
        break;
      }
      case 'giraffe': // facing right
        s = tube('M145 345 Q118 380 124 430', 6) + dot(124, 436, 9)
          + g(`<rect x="165" y="385" width="22" height="152" rx="9"/><rect x="200" y="392" width="22" height="145" rx="9"/>
            <rect x="298" y="392" width="22" height="145" rx="9"/><rect x="333" y="385" width="22" height="152" rx="9"/>
            <ellipse cx="255" cy="362" rx="118" ry="56"/><polygon points="318,352 368,338 462,118 430,104"/>
            <ellipse cx="420" cy="86" rx="15" ry="7" transform="rotate(-25 420 86)"/><ellipse cx="452" cy="102" rx="44" ry="25" transform="rotate(18 452 102)"/>`)
          + line('M436 82 L430 52 M454 84 L454 52', 5, L) + dot(430, 50, 7) + dot(454, 50, 7)
          + `<g fill="${INK}"><rect x="163" y="532" width="26" height="12" rx="3"/><rect x="198" y="532" width="26" height="12" rx="3"/><rect x="296" y="532" width="26" height="12" rx="3"/><rect x="331" y="532" width="26" height="12" rx="3"/></g>`
          + shade(`<ellipse cx="200" cy="350" rx="20" ry="14"/><ellipse cx="250" cy="335" rx="16" ry="12"/><ellipse cx="300" cy="365" rx="18" ry="13"/>
            <ellipse cx="225" cy="388" rx="14" ry="10"/><ellipse cx="364" cy="298" rx="12" ry="10"/><ellipse cx="389" cy="240" rx="11" ry="9"/><ellipse cx="415" cy="181" rx="10" ry="8"/>`)
          + dot(446, 94, 5) + dot(490, 113, 2.5);
        break;
      case 'fish': // a goldfish, facing right
        s = g(`<path d="M195 320 L70 230 Q96 320 70 410 Z"/><path d="M250 246 Q300 160 382 240 Z"/><path d="M290 396 Q318 456 352 402 Z"/>
            <ellipse cx="320" cy="320" rx="145" ry="88"/>`)
          + shade('<ellipse cx="318" cy="345" rx="34" ry="18" transform="rotate(25 318 345)"/>')
          + line('M240 290 q14 14 0 28 M270 300 q14 14 0 28 M240 330 q14 14 0 28 M270 340 q14 14 0 28 M90 262 L180 316 M90 378 L180 324', 3, SHADE)
          + eye(410, 298, 20) + line('M462 338 Q452 346 462 352')
          + `<g fill="none" stroke="${L}" stroke-width="3"><circle cx="505" cy="250" r="9"/><circle cx="525" cy="212" r="6"/></g>`;
        break;
      case 'trex': // facing right, tiny arms
        s = g(`<polygon points="205,292 30,432 62,444 215,372"/>
            <path d="M232 352 Q198 440 222 520 L262 520 Q252 444 292 382 Z"/><ellipse cx="246" cy="528" rx="34" ry="12"/>
            <ellipse cx="280" cy="318" rx="112" ry="76" transform="rotate(-20 280 318)"/>
            <path d="M300 370 Q326 444 302 520 L340 520 Q350 444 345 368 Z"/><ellipse cx="326" cy="528" rx="34" ry="12"/>
            <polygon points="338,236 382,190 424,232 384,302"/><rect x="380" y="198" width="130" height="40" rx="18"/>
            <rect x="370" y="138" width="152" height="78" rx="30"/>`)
          + `<path d="M392 216 l8 12 l8 -12 l8 12 l8 -12 l8 12 l8 -12 l8 12 l8 -12 l8 12 l8 -12 l8 12 l8 -12" fill="${WHITE}" stroke="${L}" stroke-width="2"/>`
          + line('M378 318 L404 336 L414 326', 11, L) + line('M378 318 L404 336 L414 326', 6, F)
          + shade('<circle cx="250" cy="290" r="12"/><circle cx="292" cy="270" r="9"/><circle cx="232" cy="330" r="8"/>')
          + eye(425, 166, 9) + dot(508, 158, 4) + line('M440 150 L464 144', 5);
        break;
      default: // human
        s = g(`<path d="M232 192 L198 204 L172 380 L198 385 L224 252 Z"/><path d="M368 192 L402 204 L428 380 L402 385 L376 252 Z"/>
            <circle cx="185" cy="393" r="15"/><circle cx="415" cy="393" r="15"/>
            <polygon points="252,390 296,390 292,540 262,540"/><polygon points="304,390 348,390 338,540 308,540"/>
            <ellipse cx="272" cy="548" rx="30" ry="12"/><ellipse cx="328" cy="548" rx="30" ry="12"/>
            <path d="M250 350 L350 350 L348 402 L252 402 Z"/><path d="M232 192 Q300 176 368 192 L352 362 L248 362 Z"/>
            <rect x="286" y="146" width="28" height="44" rx="8"/><circle cx="300" cy="110" r="46"/>`)
          + dot(284, 104, 5) + dot(316, 104, 5) + line('M286 128 Q300 138 314 128');
    }
    const vb = view ? view.join(' ') : `0 0 ${BOX} ${BOX}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${guide ? '<rect x="-100" y="-100" width="800" height="1000" fill="#fff"/>' : ''}${s}</svg>`;
  }
  const svgURL = s => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
  const spotOf = (model, slot) => (SPOTS[model] || SPOTS.human)[slot];
  // the faint model behind the drawing pad: just this body part's frame
  const guideFor = (slot, model) => {
    const [x, y, w] = spotOf(model, slot);
    return `${svgURL(modelSVG(model, '', true, [x, y, w, w * 0.75]))} 0 0 / 100% 100% no-repeat`;
  };
  function modelHTML(o, cls = '') {
    if (!o) return '';
    const m = SPOTS[o.model] ? o.model : 'human';
    const pct = n => `${(n / BOX) * 100}%`;
    return `<div class="drip-model ${cls}"><div class="drip-body">${modelSVG(m, o.tone, false)}
      ${LAYERS.map(s => {
        if (!o.items[s]) return '';
        const [x, y, w] = SPOTS[m][s];
        return `<img class="drip-piece" src="${o.items[s]}" style="left:${pct(x)};top:${pct(y)};width:${pct(w)};height:${pct(w * 0.75)}" alt="">`;
      }).join('')}</div>
      ${o.theme ? `<div class="drip-theme">${esc(o.theme)}</div>` : ''}</div>`;
  }

  // ---------- host (TV) ----------
  const host = {
    key: v => `${v.phase}|${v.round}|${v.final}|${v.match}`,
    status(v) {
      if (v.phase === 'draw') return v.players.map(p => chip({ ...p, name: `${p.name} · ${p.drew}${p.doneDrawing ? ' ✅' : ' ✏️'}` }, p.drew >= v.goal || p.doneDrawing ? 'done' : 'waiting')).join('');
      const k = { dress: 'dressed', vote: 'voted' }[v.phase];
      if (k) return v.players.map(p => chip(p, p[k] ? 'done' : 'waiting')).join('');
      if (v.phase === 'write') return v.players.map(p => chip({ ...p, name: `${p.name} · ${p.themes}` }, p.themes ? 'done' : 'waiting')).join('');
      return '';
    },
    html(v) {
      const head = `<div class="center muted">${v.final ? '🏆 GRAND FINAL' : `Round ${v.round} of ${v.rounds}`}</div>`;
      switch (v.phase) {
        case 'draw':
          return `${head}<div class="drip-drawhead">${modelHTML({ model: v.model, tone: v.tones[0], items: {} }, 'small pop-in')}
            <div><h2>✏️ This round's model: ${v.modelEmoji} ${esc(v.modelName)}!</h2>
            <p>Draw hats, tops, bottoms and shoes to fit it. Aim for <b class="gold">${v.goal}+</b> pieces each: the bigger the pile, the better the outfits.</p>
            <p class="muted">Pile: <b id="pile">${v.pile}</b> pieces <span class="timer"></span></p></div></div>${timebar()}
            <div id="status" class="center">${this.status(v)}</div>`;
        case 'write':
          return `${head}<h2 class="center">📝 Write runway themes! <span class="timer"></span></h2>
            <p class="center muted">"Court date for something you definitely did" · "Your third wedding"…</p><div id="status" class="center">${this.status(v)}</div>`;
        case 'dress':
          return `${head}<h2 class="center">👗 Dress your model! <span class="timer"></span></h2>${timebar()}
            <p class="center muted">Everyone got random pieces from the pile (never their own) and a few themes.</p><div id="status" class="center">${this.status(v)}</div>`;
        case 'vote':
        case 'result': {
          const r = v.phase === 'result' ? v.result : null;
          const side = (o, i) => `<div class="drip-side ${r ? (r.winner === i ? 'win' : 'lose') : ''}">${modelHTML(o)}${r ? `<div class="drip-votes pop-in">${r.votes[i]} vote${r.votes[i] === 1 ? '' : 's'}</div>` : ''}</div>`;
          return `${head}<div class="center muted">Runway battle ${v.match} of ${v.matches}${v.streak > 1 ? ` · 🔥 champ has won ${v.streak - 1} in a row` : ''}</div>
            <div class="drip-vs">${side(v.champ, 0)}<div class="vs">VS</div>${side(v.challenger, 1)}</div>
            ${r ? (r.votes[0] === r.votes[1] ? '<div class="center muted pop-in">Tie: the champion stays on 👑</div>' : '') : `<div class="center">Vote on your phone! <span class="timer"></span></div><div id="status" class="center">${this.status(v)}</div>`}`;
        }
        case 'standings':
          return `${head}<h2 class="center">${v.champ ? '👑 Round champion' : 'No champion this round'}</h2><div class="drip-vs">${modelHTML(v.champ, 'big')}</div>
            <div class="center">${scoreList(v.scoreboard.slice(0, 6))}</div>`;
        case 'over':
          return `<h2 class="center">🏆 Best dressed of the night</h2><div class="drip-vs">${modelHTML(v.champ, 'big')}</div>`
            + overHTML(v, w => `👗 ${esc(w.name)} has the most drip!`);
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'vote') Sfx.play('whoosh');
      if (v.phase === 'result') { Sfx.play('drum'); setTimeout(() => Sfx.play('good'), 500); }
      if (v.phase === 'standings' && v.champ) { Sfx.play('fanfare'); confetti(80); }
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = this.status(v); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
      const pile = el.querySelector('#pile');
      if (pile) pile.textContent = v.pile;
    },
  };

  // ---------- phone ----------
  let autoTimer = null;
  const player = {
    unmount() { clearInterval(autoTimer); },
    key: v => `${v.phase}|${v.round}|${v.final}|${v.match}|${v.myK}|${v.myDone}|${v.dressed}|${v.myVote}`,
    html(v) {
      switch (v.phase) {
        case 'draw': {
          const count = `${v.myCount} piece${v.myCount === 1 ? '' : 's'} in the pile${v.myCount >= v.goal ? ' 🎉' : ` · goal ${v.goal}`}`;
          if (v.myDone) return `<div class="big pop-in">${v.myCount} piece${v.myCount === 1 ? '' : 's'} in the pile ✅</div>
            <p class="center muted">Waiting for everyone… <span class="timer"></span></p><button id="more" class="wide ghost">✏️ Draw another piece</button>`;
          return `<div class="prompt">${SLOT_EMOJI[v.mySlot]} Draw ${esc(v.slotNames[v.mySlot])} <span class="timer"></span></div>${timebar()}
            <p class="muted small">For ${v.modelEmoji} ${esc(v.modelName)}: draw right on the grey model so it fits (the model won't show). ${count}.
            ${v.myCount ? 'Unsent drawings are lost when time runs out.' : 'Your first piece is sent automatically when time runs out.'}</p>
            <div id="pad"></div><div class="btns"><button id="add">Add to pile ➕</button><button class="ghost" id="other">Different piece 🔄</button></div>
            ${v.myCount ? '<button id="finish" class="wide ghost">I\'m done drawing ✅</button>' : ''}`;
        }
        case 'write':
          return `<div class="prompt">Write runway themes! <span class="muted small" id="mine">(${v.myThemes} so far)</span></div>
            <form id="th"><input id="txt" maxlength="60" autocomplete="off" placeholder="Hiding from a debt collector"><button>Add theme ➕</button></form>`;
        case 'dress': {
          if (v.dressed || !v.offer) return '<div class="big pop-in">Looking good 💅</div><p class="center muted">Waiting for the other stylists…</p>';
          const o = v.offer;
          const slotRow = s => `<div class="drip-row"><span class="drip-slot">${SLOT_EMOJI[s]}</span>
            ${o.slots[s].map((it, i) => `<button type="button" class="pick ${i === 0 ? 'on' : ''}" data-slot="${s}" data-id="${it.id}"><img src="${it.img}" alt=""></button>`).join('') || '<span class="muted small">nothing in the pile 😳</span>'}</div>`;
          return `<div class="drip-dress"><div id="preview"></div><div class="drip-opts">${['hat', 'top', 'bottom', 'shoes'].map(slotRow).join('')}<div class="muted small">Tap a piece again to take it off</div></div></div>
            ${o.themes.length ? `<div class="muted small">Theme</div><div class="pick-slogans">${o.themes.map((t, i) => `<button type="button" class="pick ${i === 0 ? 'on' : ''}" data-theme="${t.id}">${esc(t.text)}</button>`).join('')}</div>` : ''}
            <div class="swatches">${v.tones.map((c, i) => `<button type="button" class="sw ${i === 0 ? 'on' : ''}" data-tone="${c}" style="background:${c}"></button>`).join('')}</div>
            <button id="send" class="wide">Send to the runway 💃 <span class="timer"></span></button>`;
        }
        case 'vote': {
          if (v.myVote != null) return '<div class="big pop-in">Vote in! 🗳️</div><p class="center muted">Watch the runway!</p>';
          return `<div class="prompt">Which look wins?</div><div class="drip-vote">
            <button data-side="0">${modelHTML(v.champ, 'small')}</button><button data-side="1">${modelHTML(v.challenger, 'small')}</button></div>`;
        }
        case 'result': {
          const won = v.mySide[v.result.winner], lost = v.mySide[1 - v.result.winner];
          return `<div class="big pop-in">${won ? 'Your look won! 🎉' : lost ? 'Your look lost 😢' : 'Results on the big screen!'}</div>`;
        }
        case 'standings':
          return `<div class="big pop-in">${v.myChamp ? '👑 Your look is the round champion!' : `You're #${v.rank}`}</div><p class="center muted">${v.score} points</p>`;
        case 'over':
          return phoneRankHTML(v);
      }
      return '';
    },
    mount(el, v) {
      clearInterval(autoTimer);
      if (v.phase === 'draw' && el.querySelector('#pad')) {
        const pad = DrawPad(el.querySelector('#pad'), { transparent: true, guide: guideFor(v.mySlot, v.model) });
        const round = v.round, k = v.myK;
        el.querySelector('#add').onclick = async e => {
          if (pad.isEmpty()) return toast('Draw something first (or pick a different piece)');
          const btn = e.currentTarget; btn.disabled = true;
          clearInterval(autoTimer);
          const r = await send('drawing', { round, k, img: pad.toDataURL() });
          if (r.error) btn.disabled = false; else { Sfx.play('ding'); buzz(20); toast('Added to the pile! Next piece…'); }
        };
        el.querySelector('#other').onclick = () => { if (pad.isEmpty() || confirm('Throw this drawing away?')) send('skipPiece', { round, k }); };
        const fin = el.querySelector('#finish');
        if (fin) fin.onclick = () => { if (pad.isEmpty() || confirm('Throw away the piece you\'re drawing?')) send('doneDrawing'); };
        // only your FIRST piece goes in automatically at the buzzer; after that, unsent drawings are dropped
        if (!v.myCount) autoTimer = setInterval(() => {
          if (Clock.deadline && Clock.left() < 1200) { clearInterval(autoTimer); if (!pad.isEmpty()) send('drawing', { round, k, img: pad.toDataURL() }); }
        }, 200);
      }
      const more = el.querySelector('#more');
      if (more) more.onclick = () => send('moreDrawing');
      if (v.phase === 'write') {
        el.querySelector('#th').onsubmit = async e => {
          e.preventDefault();
          const inp = el.querySelector('#txt');
          if (!inp.value.trim()) return;
          const r = await send('theme', { text: inp.value });
          if (!r.error) { inp.value = ''; inp.focus(); Sfx.play('ding'); }
        };
      }
      if (v.phase === 'dress' && v.offer && !v.dressed) {
        const o = v.offer;
        const pick = { items: {}, theme: o.themes[0] && o.themes[0].id, tone: v.tones[0] };
        ['hat', 'top', 'bottom', 'shoes'].forEach(s => { pick.items[s] = o.slots[s][0] ? o.slots[s][0].id : ''; });
        const preview = () => {
          const items = {};
          ['hat', 'top', 'bottom', 'shoes'].forEach(s => { const it = o.slots[s].find(x => x.id === pick.items[s]); items[s] = it ? it.img : null; });
          const t = o.themes.find(x => x.id === pick.theme);
          el.querySelector('#preview').innerHTML = modelHTML({ model: v.model, tone: pick.tone, items, theme: t ? t.text : '' }, 'small');
        };
        el.querySelectorAll('[data-slot]').forEach(b => b.onclick = () => {
          const off = pick.items[b.dataset.slot] === b.dataset.id; // tap the worn piece again to take it off
          pick.items[b.dataset.slot] = off ? '' : b.dataset.id;
          el.querySelectorAll(`[data-slot="${b.dataset.slot}"]`).forEach(x => x.classList.toggle('on', !off && x === b));
          Sfx.play('tap'); preview();
        });
        el.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => { pick.theme = b.dataset.theme; el.querySelectorAll('[data-theme]').forEach(x => x.classList.toggle('on', x === b)); Sfx.play('tap'); preview(); });
        el.querySelectorAll('[data-tone]').forEach(b => b.onclick = () => { pick.tone = b.dataset.tone; el.querySelectorAll('[data-tone]').forEach(x => x.classList.toggle('on', x === b)); Sfx.play('tap'); preview(); });
        el.querySelector('#send').onclick = async e => {
          e.currentTarget.disabled = true;
          const btn = e.currentTarget;
          const r = await send('outfit', pick);
          if (r.error) btn.disabled = false; else { Sfx.play('good'); buzz(40); }
        };
        preview();
      }
      if (v.phase === 'vote' && v.myVote == null) {
        el.querySelectorAll('[data-side]').forEach(b => b.onclick = async () => {
          el.querySelectorAll('[data-side]').forEach(x => x.disabled = true);
          const r = await send('vote', { side: Number(b.dataset.side) });
          if (r.error) el.querySelectorAll('[data-side]').forEach(x => x.disabled = false); else Sfx.play('ding');
        });
      }
      if (v.phase === 'result' && v.mySide[v.result.winner]) { Sfx.play('fanfare'); confetti(50); }
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
    update(el, v) {
      const m = el.querySelector('#mine');
      if (m) m.textContent = `(${v.myThemes} so far)`;
    },
  };

  Games.drip = {
    intro: {
      emoji: '👗', title: 'Drip Check',
      rules: [
        '<b>Draw:</b> every round has a surprise model (a human, a cat, a wiener dog, a snake, an octopus, a giraffe, a goldfish, a T-rex…). Your phone asks for a hat, a top, bottoms or shoes and shows that part of the model in grey: draw right on it so it fits. (Yes, the snake wears its shoes on its tail.) Then the next piece comes up. Draw as many as you can! Everything goes into one big pile.',
        '<b>Write:</b> 30 seconds of runway themes ("Your third wedding", "Parole hearing"…).',
        '<b>Dress:</b> you get random pieces from the pile (never your own) and a few themes. Pick one piece per body part (or nothing 😳), a theme and a color.',
        '<b>Runway battles:</b> two looks at a time, no names shown, everyone votes. The winner stays on to face the next one!',
        'Points for votes (shared with whoever drew the pieces and wrote the theme). Round champion +500. 2 rounds, then the champions meet in the <b>Grand Final</b> for +1000.',
      ],
    },
    host,
    player,
  };
})();
