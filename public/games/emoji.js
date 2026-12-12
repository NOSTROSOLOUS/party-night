(() => {
  // the picker: tapping only (no keyboard), so clues can't sneak in letters
  const SETS = {
    '🕘': '', // your recently used emoji (filled in from this phone's memory)
    '😀': '😀 😃 😄 😁 😆 😅 😂 🤣 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🫢 🫣 🤫 🤔 🫡 🤐 🤨 😐 😑 😶 🫥 😶‍🌫️ 😏 😒 🙄 😬 😮‍💨 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 😵‍💫 🤯 🤠 🥳 🥸 😎 🤓 🧐 😕 🫤 😟 🙁 😮 😯 😲 😳 🥺 🥹 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 ☠️ 💩 🤡 👹 👺 👻 👽 👾 🤖 🫠 😺 😸 😹 😻 😼 😽 🙀 😿 😾 🙈 🙉 🙊',
    '🧑': '👶 🧒 👧 👦 🧑 👩 👨 🧔 👱 🧓 👵 👴 👲 👳 🧕 🤰 🤱 👼 🎅 🤶 🧙 🧚 🧛 🧜 🧝 🧞 🧟 🧌 🦸 🦹 🥷 👮 🕵️ 💂 👷 🤴 👸 👰 🤵 💃 🕺 👯 🧖 🧘 🏃 🚶 🧎 🧍 👫 👭 👬 💑 💏 👪 🫂 🗣️ 👤 👥 🙋 🙆 🙅 💁 🙎 🙍 🤷 🤦 🙇 💆 💇 🧏 🤳 💪 🦾 🦵 🦿 🦶 👣 👂 👃 👀 👁️ 👅 👄 💋 🫦 🧠 🦷 🦴 👍 👎 👏 🙌 🙏 🤲 👐 ✌️ 🤞 🫰 🤟 🤘 🤙 👌 🤌 🤏 🫶 ✋ 🤚 🖐️ 👋 🤝 ✍️ 💅 👆 👇 👈 👉 🫵 ☝️ 👊 ✊ 🤛 🤜 🖕',
    '👩‍🍳': '👨‍🍳 👩‍🍳 👨‍⚕️ 👩‍⚕️ 👨‍🚀 👩‍🚀 👨‍🚒 👩‍🚒 👨‍🔬 👩‍🔬 👨‍💻 👩‍💻 👨‍🎤 👩‍🎤 👨‍🎨 👩‍🎨 👨‍✈️ 👩‍✈️ 👨‍🏫 👩‍🏫 👨‍⚖️ 👩‍⚖️ 👨‍🌾 👩‍🌾 👨‍🔧 👩‍🔧 👨‍🏭 👩‍🏭 👨‍💼 👩‍💼 👨‍🎓 👩‍🎓 🧑‍🍼 👮‍♀️ 🕵️‍♀️ 💂‍♀️ 👷‍♀️ 🧙‍♀️ 🧚‍♂️ 🧛‍♀️ 🧜‍♂️ 🧝‍♀️ 🧞‍♀️ 🧟‍♀️ 🦸‍♀️ 🦹‍♂️ 👰‍♂️ 🤵‍♀️ 🙋‍♂️ 🙅‍♂️ 🙆‍♂️ 💁‍♂️ 🤷‍♂️ 🤦‍♀️ 🙇‍♀️ 💆‍♂️ 💇‍♂️ 🧏‍♂️ 🏃‍♀️ 🚶‍♀️ 🧎‍♀️ 🧘‍♂️ 🏋️‍♀️ 🚴‍♀️ 🤸‍♂️ 🤹 🧗‍♀️ 🏄‍♀️ 🏊‍♀️ 🧑‍🤝‍🧑 👨‍👩‍👧 👨‍👩‍👧‍👦 👨‍👨‍👦 👩‍👩‍👧 👨‍👧 👩‍👦 👩‍❤️‍👨 👨‍❤️‍👨 👩‍❤️‍👩 🛀 🛌 🧑‍🦽 🧑‍🦯 🧑‍🦰 🧑‍🦱 🧑‍🦳 🧑‍🦲 👯‍♂️ 🕴️ 🏌️ ⛹️ 🤾 🤽 🚣 🤼‍♀️',
    '🐶': '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐻‍❄️ 🐼 🐨 🐯 🦁 🐮 🐷 🐽 🐸 🐵 🐔 🐧 🐦 🐤 🐣 🐥 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🪱 🐛 🦋 🐌 🐞 🐜 🪰 🪲 🪳 🦟 🦗 🕷️ 🕸️ 🦂 🐢 🐍 🦎 🦖 🦕 🐙 🦑 🦐 🦞 🦀 🐡 🐠 🐟 🐬 🐳 🐋 🦈 🦭 🐊 🐅 🐆 🦓 🦍 🦧 🦣 🐘 🦛 🦏 🐪 🐫 🦒 🦘 🦬 🐃 🐂 🐄 🐎 🐖 🐏 🐑 🦙 🐐 🦌 🐕 🐩 🦮 🐕‍🦺 🐈 🐈‍⬛ 🪶 🐓 🦃 🦤 🦚 🦜 🦢 🦩 🕊️ 🐇 🦝 🦨 🦡 🦫 🦦 🦥 🐁 🐀 🐿️ 🦔 🐾 🐉 🐲 🌵 🎄 🌲 🌳 🌴 🪵 🌱 🌿 ☘️ 🍀 🎍 🪴 🎋 🍃 🍂 🍁 🍄 🐚 🪨 🌾 💐 🌷 🌹 🥀 🪷 🌺 🌸 🌼 🌻',
    '🍕': '🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🍆 🥑 🫒 🥦 🥬 🥒 🌶️ 🫑 🌽 🥕 🧄 🧅 🥔 🍠 🥜 🫘 🌰 🥐 🥯 🍞 🥖 🫓 🥨 🧀 🥚 🍳 🧈 🥞 🧇 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🥪 🥙 🧆 🌮 🌯 🫔 🥗 🥘 🫕 🥫 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🦪 🍤 🍙 🍚 🍘 🍥 🥠 🥮 🍢 🍡 🍧 🍨 🍦 🥧 🧁 🍰 🎂 🍮 🍭 🍬 🍫 🍿 🍩 🍪 🍯 🥛 🍼 🫖 ☕ 🍵 🧃 🥤 🧋 🍶 🍺 🍻 🥂 🍷 🥃 🍸 🍹 🧉 🍾 🧊 🥄 🍴 🍽️ 🥣 🥡 🥢 🧂',
    '⚽': '⚽ 🏀 🏈 ⚾ 🥎 🎾 🏐 🏉 🥏 🎱 🪀 🏓 🏸 🏒 🏑 🥍 🏏 🪃 🥅 ⛳ 🪁 🏹 🎣 🤿 🥊 🥋 🎽 🛹 🛼 🛷 ⛸️ 🥌 🎿 ⛷️ 🏂 🪂 🏋️ 🤼 🤸 🤺 🏄 🏊 🚴 🚵 🧗 🏇 🏆 🥇 🥈 🥉 🏅 🎖️ 🏵️ 🎗️ 🎫 🎟️ 🎪 🎭 🩰 🎨 🎬 🎤 🎧 🎼 🎵 🎶 🎹 🥁 🪘 🎷 🎺 🪗 🎸 🪕 🎻 🎙️ 🎲 ♟️ 🎯 🎳 🎮 🕹️ 🎰 🧩 🃏 🀄 🎴 🎉 🎊 🎈 🎁 🎀 🪅 🪩 🎃 🎆 🎇 🧨 ✨ 🎐 🎑 🧧 🎎 🎏',
    '🚗': '🚗 🚕 🚖 🚙 🚘 🚌 🚍 🚎 🏎️ 🚓 🚔 🚑 🚒 🚐 🛻 🚚 🚛 🚜 🛺 🛵 🏍️ 🚲 🛴 🦼 🚨 🚥 🚦 🛑 🚧 ⛽ 🛞 🚂 🚃 🚄 🚅 🚆 🚇 🚈 🚉 🚊 🚝 🚞 🚋 🚠 🚡 🚟 🚁 ✈️ 🛩️ 🛫 🛬 💺 🚀 🛸 🛰️ 🚢 🛳️ ⛴️ 🛥️ 🚤 ⛵ 🛶 ⚓ 🗺️ 🧭 🗿 🗽 🗼 🏰 🏯 🏟️ 🎡 🎢 🎠 ⛲ ⛱️ 🏖️ 🏝️ 🏜️ 🌋 ⛰️ 🏔️ 🗻 🏕️ ⛺ 🛖 🏠 🏡 🏘️ 🏚️ 🏗️ 🏭 🏢 🏬 🏣 🏤 🏥 🏦 🏨 🏪 🏫 🏩 💒 🏛️ ⛪ 🕌 🕍 🛕 🕋 ⛩️ 🛤️ 🛣️ 🌁 🌃 🏙️ 🌄 🌅 🌆 🌇 🌉 🌌 🌠 🌍 🌎 🌏 🌑 🌓 🌕 🌝 🌛 🌙 🌞 ☀️ ⭐ 🌟 ☁️ ⛅ 🌤️ 🌦️ 🌧️ ⛈️ 🌩️ 🌨️ ❄️ ☃️ ⛄ 🌬️ 💨 🌪️ 🌫️ 🌈 ☔ ⚡ 🔥 💧 🌊 ☄️ 🪐',
    '💡': '⌚ 📱 📲 💻 ⌨️ 🖥️ 🖨️ 🖱️ 💽 💾 💿 📀 📼 📷 📸 📹 🎥 📽️ 🎞️ 📞 ☎️ 📟 📠 📺 📻 ⏱️ ⏲️ ⏰ 🕰️ ⌛ ⏳ 📡 🔋 🪫 🔌 💡 🔦 🕯️ 🪔 🧯 🛢️ 💸 💵 💴 💶 💷 🪙 💰 💳 💎 ⚖️ 🪜 🧰 🪛 🔧 🔨 ⚒️ 🛠️ ⛏️ 🪚 🔩 ⚙️ 🪤 🧱 ⛓️ 🧲 🔫 💣 🪓 🔪 🗡️ ⚔️ 🛡️ 🚬 ⚰️ 🪦 ⚱️ 🏺 🔮 📿 🧿 🪬 💈 ⚗️ 🔭 🔬 🕳️ 🩹 🩺 🩻 🩼 💊 💉 🩸 🧬 🦠 🧫 🧪 🌡️ 🧹 🪠 🧺 🧻 🚽 🚰 🚿 🛁 🧼 🪥 🪒 🧽 🪣 🧴 🛎️ 🔑 🗝️ 🚪 🪑 🛋️ 🛏️ 🧸 🪆 🖼️ 🪞 🪟 🛍️ 🛒 🪄 🧳 🎒 👓 🕶️ 🥽 🥼 🦺 👔 👕 👖 🧣 🧤 🧥 🧦 👗 👘 🥻 🩱 🩲 🩳 👙 👚 👛 👜 👝 🩴 👞 👟 🥾 🥿 👠 👡 👢 👑 👒 🎩 🎓 🧢 🪖 ⛑️ 💄 💍 💼 📦 📫 📮 🗳️ ✉️ 💌 📩 📝 ✏️ 🖊️ 🖍️ 📏 📐 📌 📎 🖇️ ✂️ 📁 📅 📆 📈 📉 📊 📋 🗒️ 📚 📖 🔖 🏷️ 🧾 🗞️ 📰 🔍 🔒 🔓 🔐 🔔 🔕 📣 📢 🗑️ 🧷 🧵 🪡 🧶 🪢',
    '❤️': '❤️ 🧡 💛 💚 💙 💜 🤎 🖤 🤍 ❤️‍🔥 ❤️‍🩹 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 💯 💢 💥 💫 💦 💬 👁️‍🗨️ 🗨️ 🗯️ 💭 💤 🚫 ⛔ 📛 ❌ ⭕ ✅ ☑️ ✔️ ❎ ❓ ❔ ❗ ❕ ‼️ ⁉️ ⚠️ 🚸 ☢️ ☣️ ⬆️ ↗️ ➡️ ↘️ ⬇️ ↙️ ⬅️ ↖️ ↕️ ↔️ ↩️ ↪️ ⤴️ ⤵️ 🔃 🔄 🔙 🔚 🔛 🔜 🔝 ▶️ ⏩ ⏭️ ⏯️ ◀️ ⏪ ⏮️ 🔼 ⏫ 🔽 ⏬ ⏸️ ⏹️ ⏺️ ⏏️ 🔀 🔁 🔂 🎦 🔅 🔆 📶 📳 📴 🔇 🔈 🔉 🔊 🆘 🆗 🆒 🆕 🆓 🔞 📵 🚭 🚯 🚱 🚷 ♻️ 🔱 ⚜️ 🔰 ☮️ ✝️ ☪️ 🕉️ ☸️ ✡️ 🔯 ☯️ ☦️ 🛐 ♈ ♉ ♊ ♋ ♌ ♍ ♎ ♏ ♐ ♑ ♒ ♓ ⛎ ♀️ ♂️ ⚧️ ♾️ ⚕️ 💲 💱 ➕ ➖ ✖️ ➗ 🟰 〰️ ➰ ➿ 〽️ ✳️ ✴️ ❇️ ♠️ ♥️ ♦️ ♣️ 🔺 🔻 🔸 🔹 🔶 🔷 💠 🔘 🔳 🔲 🟥 🟧 🟨 🟩 🟦 🟪 🟫 ⬛ ⬜ 🔴 🟠 🟡 🟢 🔵 🟣 🟤 ⚫ ⚪ 🏁 🚩 🎌 🏴 🏳️ 🏳️‍🌈 🏳️‍⚧️ 🏴‍☠️',
    // no country flags: Windows (the TV) shows them as two letters, which would leak text into clues
  };
  // recently used emoji, remembered on this phone
  const RECENT_KEY = 'recentEmoji';
  const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; } };
  const remember = e => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([e, ...recent().filter(x => x !== e)].slice(0, 40))); } catch {} };
  const split = s => s.split(' ').filter(Boolean);
  const setFor = t => (t === '🕘' ? recent() : split(SETS[t]));
  const clueHTML = (list, cls = '') => `<div class="emoji-clue ${cls}">${list.map((e, i) => `<span style="animation-delay:${i * 0.12}s">${e}</span>`).join('')}</div>`;
  const patternHTML = words => `<div class="emoji-pattern">${words.map(w => `<span>${esc(w)}</span>`).join('')}</div>`;

  // ---------- host (TV) ----------
  let lastSolvers = 0, lastFeed = 0, lastHint = false;
  const host = {
    key: v => `${v.phase}|${v.round}|${v.clue ? v.clue.no : 0}`,
    html(v) {
      const head = `<div class="center muted">Round ${v.round} of ${v.rounds}</div>`;
      switch (v.phase) {
        case 'write':
          return `${head}<div class="prompt big-prompt pop-in">🤐 Clue your secret phrase using <u>only emoji</u></div>
            <p class="center muted">Everyone got a different phrase on their phone. No letters, no numbers. Up to ${v.maxEmoji} emoji.</p>
            <div class="center"><span class="bounce" style="font-size:5em">🤯</span></div>
            <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${this.status(v)}</div>`;
        case 'clue': {
          const c = v.clue;
          return `${head}<div class="center muted">Clue ${c.no} of ${c.of} · <b>${esc(c.category)}</b> · type your guess on your phone! <span class="timer"></span></div>${timebar()}
            ${clueHTML(c.emoji, 'big')}
            <div id="pattern">${patternHTML(c.pattern)}</div>
            <div id="hint" class="center emoji-hint">${c.hint ? '💡 Hint: first letters!' : ''}</div>
            <div class="emoji-live"><div id="solvers" class="center">${this.solvers(c)}</div><div id="feed" class="emoji-feed">${this.feed(c)}</div></div>`;
        }
        case 'answer': {
          const c = v.clue;
          return `<div class="center muted">Clue ${c.no} of ${c.of}</div>${clueHTML(c.emoji)}
            <div class="winner pop-in">${esc(c.phrase)}</div>
            <div class="center">Clue by ${chip(c.author)} <b class="gold">+${c.authorPts}</b> · ${c.solvers.length ? `cracked by ${c.solvers.length} of ${c.guessers}` : 'nobody cracked it 💀'}</div>
            <div class="center">${c.solvers.map(s => chip({ ...s, name: `${s.name} +${s.pts}` }, 'done')).join('')}</div>`;
        }
        case 'standings':
          return `<h2 class="center">${v.round >= v.rounds ? 'Final round done!' : `After round ${v.round}`}</h2>${scoreList(v.scoreboard)}
            <div class="center muted">${v.round >= v.rounds ? 'Results' : `Round ${v.round + 1}`} in <span class="timer"></span></div>`;
        case 'over': {
          const w = v.scoreboard[0];
          return `<div class="center">${avatarHTML(w, 'xl')}</div><div class="winner pop-in">🤯 ${esc(w.name)} speaks fluent emoji!</div>${scoreList(v.scoreboard)}
            <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
        }
      }
      return '';
    },
    status(v) { return v.phase === 'write' ? v.players.map(p => chip(p, p.done ? 'done' : 'waiting')).join('') : ''; },
    solvers(c) {
      return c.solvers.length ? c.solvers.map(s => chip({ ...s, name: `${s.name} ✅` }, 'done pop-in')).join('') : '<span class="muted">Nobody has it yet…</span>';
    },
    feed(c) {
      return c.feed.map(f => `<span class="bubble"><b style="color:${f.color}">${esc(f.name)}:</b> ${esc(f.text)}?</span>`).join('')
        + (c.closeCount ? `<span class="bubble close">🔥 ${plural(c.closeCount, 'guess')} ${c.closeCount === 1 ? 'was' : 'were'} SO close…</span>` : '');
    },
    mount(el, v) {
      if (v.phase === 'clue') { lastSolvers = 0; lastFeed = 0; lastHint = v.clue.hint; Sfx.play('whoosh'); }
      if (v.phase === 'answer') { Sfx.play(v.clue.solvers.length ? 'reveal' : 'boo'); if (v.clue.solvers.length === v.clue.guessers) confetti(60); }
      if (v.phase === 'standings') Sfx.play('drum');
      if (v.phase === 'over') { Sfx.play('fanfare'); confetti(); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = this.status(v); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
      if (v.phase !== 'clue') return;
      const c = v.clue;
      const key = c.feed.length + '|' + c.closeCount + '|' + (c.feed[c.feed.length - 1] || {}).text;
      if (c.solvers.length !== lastSolvers) { lastSolvers = c.solvers.length; el.querySelector('#solvers').innerHTML = this.solvers(c); Sfx.play('ding'); }
      if (key !== lastFeed) { lastFeed = key; el.querySelector('#feed').innerHTML = this.feed(c); Sfx.play('tap'); }
      if (c.hint !== lastHint) {
        lastHint = c.hint;
        el.querySelector('#pattern').innerHTML = patternHTML(c.pattern);
        el.querySelector('#hint').textContent = c.hint ? '💡 Hint: first letters!' : '';
        Sfx.play('reveal');
      }
    },
  };

  // ---------- phone ----------
  let draft = [], tab = '😀', autoTimer = null;
  const player = {
    unmount() { clearInterval(autoTimer); },
    key: v => `${v.phase}|${v.round}|${v.clue ? v.clue.no : 0}|${v.secret ? v.secret.phrase + '|' + (v.secret.emoji || []).join('') : ''}|${v.solved}|${v.mine}`,
    html(v) {
      switch (v.phase) {
        case 'write': {
          const s = v.secret;
          if (s.emoji) return `<div class="big pop-in">Clue sent ✅</div>${clueHTML(s.emoji)}
            <p class="center muted">“${esc(s.phrase)}” · waiting for the others… <span class="timer"></span></p>
            <div class="center"><button class="ghost small" id="editClue">✏️ Change it</button></div>`;
          return `<div class="muted small">Your secret phrase · ${esc(s.category)} · <span class="timer"></span></div>
            <div class="prompt">${esc(s.phrase)}</div>
            <div id="draft" class="emoji-draft"></div>
            <div class="emoji-tabs">${(tab === '🕘' && !recent().length ? (tab = '😀') : tab, Object.keys(SETS)).map(k => `<button type="button" data-tab="${k}" class="${k === tab ? 'on' : ''}">${k}</button>`).join('')}</div>
            <div class="emoji-grid" id="grid"></div>
            <div class="btns"><button id="sendClue">Send clue 🤐</button>${s.canReroll ? '<button class="ghost" id="newPhrase">🔀 New phrase</button>' : ''}</div>`;
        }
        case 'clue': {
          const c = v.clue;
          if (v.mine) return `<div class="big pop-in">That's YOUR clue! 🤐</div><p class="center muted">No hints out loud. Watch them suffer.</p>${clueHTML(c.emoji)}`;
          if (v.solved) return `<div class="big pop-in">Got it! ✅ +${v.solved}</div><p class="center muted">Enjoy watching the others struggle.</p>${clueHTML(c.emoji)}`;
          return `<div class="muted small">${esc(c.category)} · <span class="timer"></span></div>${clueHTML(c.emoji)}
            <div id="ppattern">${patternHTML(c.pattern)}</div>
            <form id="guessForm"><input id="g" maxlength="60" autocomplete="off" autocapitalize="off" placeholder="Type a guess, as many as you like">
            <button>Guess!</button></form><div id="fb" class="emoji-fb"></div>`;
        }
        case 'answer':
          return `<div class="big pop-in">${v.mine ? `Your clue earned +${v.clue.authorPts}` : v.solved ? `+${v.solved}!` : 'Missed it 😩'}</div>
            <p class="center muted">It was <b>${esc(v.clue.phrase)}</b></p>`;
        case 'standings':
        case 'over':
          return `<div class="big pop-in">${v.rank === 1 ? '🏆 You\'re in the lead!' : `You're #${v.rank}`}</div><p class="center muted">${v.score} points</p>`;
      }
      return '';
    },
    mount(el, v) {
      if (v.phase === 'write' && v.secret && !v.secret.emoji) {
        const round = v.round, max = v.maxEmoji;
        const drawDraft = () => {
          el.querySelector('#draft').innerHTML = (draft.length ? draft.map(e => `<span>${e}</span>`).join('') : '<i class="muted">Tap emoji below…</i>')
            + `<span class="emoji-count">${draft.length}/${max}</span><button type="button" id="back">⌫</button>`;
          el.querySelector('#back').onclick = () => { draft.pop(); Sfx.play('tap'); drawDraft(); };
        };
        if (tab === '🕘' && !recent().length) tab = '😀';
        const drawGrid = () => {
          const list = setFor(tab);
          el.querySelector('#grid').innerHTML = list.length ? list.map(e => `<button type="button" data-e="${e}">${e}</button>`).join('')
            : '<i class="muted" style="grid-column:1/-1;padding:1em;text-align:center">Emoji you use show up here.</i>';
        };
        el.querySelector('#grid').onclick = e => {
          const b = e.target.closest('[data-e]');
          if (!b) return;
          if (draft.length >= max) return toast(`${max} emoji max`);
          draft.push(b.dataset.e); remember(b.dataset.e); Sfx.play('tap'); buzz(10); drawDraft();
        };
        el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
          tab = b.dataset.tab; el.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b)); drawGrid();
        });
        el.querySelector('#sendClue').onclick = async () => {
          if (!draft.length) return toast('Pick some emoji first');
          const r = await send('clue', { round, emoji: draft });
          if (!r.error) { Sfx.play('ding'); buzz(30); }
        };
        const np = el.querySelector('#newPhrase');
        if (np) np.onclick = () => { draft = []; send('reroll'); };
        drawDraft(); drawGrid();
      }
      if (v.phase === 'write' && v.secret && v.secret.emoji) {
        el.querySelector('#editClue').onclick = () => { draft = v.secret.emoji.slice(); send('editClue'); };
      }
      if (v.phase !== 'write') draft = [];
      // a clue left unsent at the buzzer is sent automatically
      clearInterval(autoTimer);
      if (v.phase === 'write' && v.secret && !v.secret.emoji) {
        const round = v.round;
        autoTimer = setInterval(() => {
          if (Clock.deadline && Clock.left() < 1500) { clearInterval(autoTimer); if (draft.length) send('clue', { round, emoji: draft }); }
        }, 200);
      }
      const f = el.querySelector('#guessForm');
      if (f) {
        const inp = f.querySelector('input'), fb = el.querySelector('#fb');
        inp.focus();
        f.onsubmit = async e => {
          e.preventDefault();
          const text = inp.value.trim();
          if (!text) return;
          inp.value = '';
          inp.focus();
          const r = await send('guess', { text });
          if (r.error) { fb.textContent = r.error; return; }
          if (!r.correct) {
            fb.innerHTML = r.close ? `🔥 <b>“${esc(text)}”</b> is SO close!` : `❌ Not “${esc(text)}”`;
            fb.className = 'emoji-fb ' + (r.close ? 'close' : 'wrong');
            Sfx.play(r.close ? 'pop' : 'tap'); buzz(r.close ? 40 : 15);
          } else { Sfx.play('good'); buzz(60); }
        };
      }
      if (v.phase === 'answer' && (v.solved || (v.mine && v.clue.authorPts))) Sfx.play('good');
      if (v.phase === 'over' && v.rank === 1) confetti(60);
    },
    update(el, v) {
      if (v.phase === 'clue' && el.querySelector('#ppattern')) el.querySelector('#ppattern').innerHTML = patternHTML(v.clue.pattern);
    },
  };

  Games.emoji = {
    intro: {
      emoji: '🤯', title: 'Emojinal Damage',
      rules: [
        'Everyone gets a secret phrase: a movie, a saying, a life event, something spicy…',
        'Clue it using <b>only emoji</b> (up to 10). No letters, no numbers, no talking!',
        'Each clue goes up here. Race to <b>type the answer</b> on your phone. Guess as many times as you want; small typos are fine.',
        'Halfway through, the first letter of each word appears as a hint. Wrong guesses show up on the TV for everyone to laugh at.',
        'The faster you crack it, the more points (300, 250, 200…). The clue writer gets +100 for everyone who gets it.',
      ],
    },
    host,
    player,
  };
})();
