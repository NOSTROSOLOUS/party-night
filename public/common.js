// Shared helpers for the host screen and the phones.
/* eslint-disable no-unused-vars */

const Games = {}; // each public/games/*.js registers Games[id] = { intro, host: {...}, player: {...} }

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
// Profile picture: uploaded photo, starter emoji on the player's color, or just a color dot.
function avatarHTML(p, cls = '') {
  const a = p && p.avatar;
  if (a && a.img) return `<img class="av ${cls}" src="${esc(a.img)}" alt="" style="border-color:${p.color}">`;
  if (a && a.emoji) return `<span class="av ${cls}" style="background:${p.color}">${esc(a.emoji)}</span>`;
  return `<span class="av none ${cls}" style="background:${p ? p.color : '#888'}"></span>`;
}
function chip(p, cls = '') {
  return `<span class="chip ${cls}">${avatarHTML(p)}${esc(p.name)}</span>`;
}

// Starter profile pictures to pick from (or upload your own photo).
const STARTER_AVATARS = ['🐶', '🐱', '🦊', '🐼', '🐸', '🐵', '🦄', '🐙', '🦖', '🐧', '🦉', '🐝', '👽', '🤖', '👻', '🎃',
  '🤠', '🥷', '🧙', '🧛', '🦸', '🧜', '🍕', '🌮', '🍩', '🥑', '🔥', '⚡', '🌈', '🎸', '👑', '💎'];

// Square-crops a photo file to a small JPEG data URL for a profile picture.
function photoToAvatar(file, size = 192) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}
function plural(n, word) { return `${n} ${word}${n === 1 ? '' : 's'}`; }

async function post(url, body) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return await r.json();
  } catch {
    return { error: 'Connection problem, try again' };
  }
}

// ---------- countdown ----------
// Any element with class "timer" shows seconds left; ".timebar > i" shrinks.
const Clock = {
  deadline: 0, total: 0, lastSec: null, onSecond: null,
  set(v) {
    this.deadline = v && v.timeLeft ? Date.now() + v.timeLeft : 0;
    this.total = (v && v.total) || 0;
  },
  left() { return this.deadline ? Math.max(0, this.deadline - Date.now()) : 0; },
};
setInterval(() => {
  const ms = Clock.left();
  const sec = Clock.deadline ? Math.ceil(ms / 1000) : null;
  document.querySelectorAll('.timer').forEach(t => {
    t.textContent = sec == null ? '' : `${sec}s`;
    t.classList.toggle('urgent', sec != null && sec <= 5);
  });
  document.querySelectorAll('.timebar > i').forEach(b => {
    b.style.width = Clock.total && Clock.deadline ? `${Math.min(100, (ms / (Clock.total * 1000)) * 100)}%` : '0%';
    b.classList.toggle('urgent', sec != null && sec <= 5);
  });
  if (sec !== Clock.lastSec) { Clock.lastSec = sec; if (Clock.onSecond) Clock.onSecond(sec); }
}, 100);
const timebar = () => '<div class="timebar"><i></i></div>';

// ---------- sound (synthesized, no files needed) ----------
const Sfx = (() => {
  let ac = null;
  let muted = false;
  try { muted = localStorage.getItem('muted') === '1'; } catch {}
  function ctx() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }
  function tone(freq, at, dur, type = 'sine', vol = 0.2, slideTo = 0, out = null) {
    const t0 = ac.currentTime + at;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(out || ac.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }
  function noise(at, dur, vol = 0.15, from = 400, to = 3000, out = null) {
    const t0 = ac.currentTime + at;
    const buf = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf;
    f.type = 'bandpass';
    f.frequency.setValueAtTime(from, t0);
    f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(out || ac.destination);
    src.start(t0);
  }
  const SOUNDS = {
    pop: () => tone(520, 0, 0.09, 'triangle', 0.25, 880),
    tap: () => tone(700, 0, 0.05, 'triangle', 0.15),
    place: () => { tone(260, 0, 0.07, 'square', 0.08); tone(390, 0.03, 0.06, 'triangle', 0.12); },
    join: () => { tone(523, 0, 0.12, 'triangle'); tone(784, 0.1, 0.2, 'triangle'); },
    tick: () => tone(1200, 0, 0.04, 'square', 0.06),
    whoosh: () => noise(0, 0.35, 0.12, 300, 4000),
    ding: () => { tone(880, 0, 0.3, 'sine', 0.22); tone(1320, 0.02, 0.35, 'sine', 0.08); },
    good: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.22, 'triangle', 0.2)),
    buzz: () => { tone(150, 0, 0.4, 'sawtooth', 0.15, 90); tone(155, 0, 0.4, 'square', 0.06, 95); },
    reveal: () => { tone(392, 0, 0.1, 'triangle'); tone(587, 0.08, 0.25, 'triangle'); },
    drum: () => { for (let i = 0; i < 10; i++) tone(120 + Math.random() * 30, i * 0.07, 0.06, 'triangle', 0.18); },
    fanfare: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.13, i === 5 ? 0.6 : 0.18, 'triangle', 0.22)),
    fire: () => { noise(0, 0.18, 0.08, 2000, 6000); tone(900, 0, 0.08, 'triangle', 0.08, 1500); },
    boo: () => tone(220, 0, 0.25, 'sawtooth', 0.06, 140),
    airhorn: () => [0, 0.22, 0.44].forEach(at => { tone(466, at, 0.18, 'sawtooth', 0.12); tone(470, at, 0.18, 'square', 0.06); }),
    scratch: () => { noise(0, 0.12, 0.2, 800, 3000); noise(0.13, 0.15, 0.2, 3000, 600); },
    gavel: () => [0, 0.16, 0.42].forEach((at, i) => { tone(i === 2 ? 140 : 190, at, 0.12, 'triangle', 0.5, 70); noise(at, 0.05, 0.4, 2500, 900); }),
    cash: () => { tone(1568, 0, 0.08, 'square', 0.07); tone(2093, 0.07, 0.25, 'square', 0.07); noise(0, 0.12, 0.06, 5000, 9000); },
    sus: () => [311, 294, 277, 262].forEach((f, i) => tone(f, i * 0.18, 0.2, 'sawtooth', 0.08)),
    // 😈 a cackle: falling "ha"s through a growl, over a low drone
    evil: () => {
      tone(55, 0, 1.6, 'sawtooth', 0.12, 41);
      [0, 0.17, 0.34, 0.51, 0.7].forEach((at, i) => { tone(330 - i * 25, at, 0.13, 'sawtooth', 0.14, 220 - i * 20); tone(165 - i * 12, at, 0.13, 'square', 0.06); });
    },
    // the Devil's Deal stinger: a tritone stab and a gong-ish rumble
    devil: () => { [0, 0.02].forEach(at => { tone(146.8, at, 0.9, 'sawtooth', 0.12); tone(207.7, at, 0.9, 'sawtooth', 0.1); }); noise(0, 1.1, 0.18, 200, 60); },
  };
  // An original hard-hitting boom-bap loop (92 BPM) for Bar Fight: punchy kick, fat snare, closed + open hats,
  // a sub bass line and minor chord stabs (Am, F, G, E), all glued together by a compressor.
  function beat(seconds) {
    const bus = ac.createGain(), comp = ac.createDynamicsCompressor();
    bus.gain.value = 1.1;
    comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    bus.connect(comp).connect(ac.destination);
    const step = 60 / 92 / 4;
    const roots = [55, 43.65, 49, 41.2];                                       // A, F, G, E (bass)
    const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [196, 246.94, 293.66], [164.81, 207.65, 246.94]];
    const total = Math.ceil(seconds / step);
    for (let i = 0; i < total; i++) {
      const at = i * step, s = i % 16, bar = Math.floor(i / 16) % 4;
      if (s === 0 || s === 7 || s === 10) {                                    // kick: pitch drop + click
        tone(170, at, 0.38, 'sine', s === 7 ? 0.7 : 1, 40, bus);
        noise(at, 0.02, 0.35, 4000, 1500, bus);
      }
      if (s === 4 || s === 12) {                                               // snare: body + crack
        tone(200, at, 0.14, 'triangle', 0.5, 150, bus);
        noise(at, 0.25, 0.55, 3000, 1800, bus);
      }
      if (s === 15 && bar === 3) noise(at, 0.12, 0.3, 2500, 1500, bus);       // ghost snare into the next loop
      if (s % 2 === 0 && s !== 14) noise(at, 0.04, 0.12, 8000, 11000, bus);   // closed hat
      if (s === 14) noise(at, 0.22, 0.14, 7000, 10000, bus);                  // open hat
      if (s === 0 || s === 3 || s === 7 || s === 10) {                         // bass: sub + growl
        const f = roots[bar] * (s === 10 ? 1.5 : 1);
        tone(f, at, step * 2.6, 'sine', 0.75, 0, bus);
        tone(f * 2, at, step * 2.2, 'sawtooth', 0.12, 0, bus);
      }
      if (s === 0 || s === 6) chords[bar].forEach(f => tone(f, at, 0.35, 'triangle', 0.12, 0, bus)); // stabs
      if (s === 8 && bar % 2) tone(chords[bar][2] * 2, at, 0.25, 'square', 0.05, 0, bus);            // little lead blip
    }
  }
  return {
    // plays a beat for about `seconds`
    beat(seconds) { if (muted) return; const a = ctx(); if (a && a.state === 'running') try { beat(seconds); } catch {} },
    play(name) {
      if (muted) return;
      const a = ctx();
      if (!a || a.state !== 'running' || !SOUNDS[name]) return;
      try { SOUNDS[name](); } catch {}
    },
    unlock() { ctx(); },
    get ready() { return !!ac && ac.state === 'running'; },
    get muted() { return muted; },
    toggle() { muted = !muted; try { localStorage.setItem('muted', muted ? '1' : '0'); } catch {} return muted; },
  };
})();
document.addEventListener('pointerdown', () => Sfx.unlock(), { capture: true });
document.addEventListener('keydown', () => Sfx.unlock(), { capture: true });

function buzz(ms = 40) { try { navigator.vibrate && navigator.vibrate(ms); } catch {} }

// ---------- confetti ----------
function confetti(count = 140) {
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#ffcc00', '#ff5d8f', '#4cc9f0', '#3ddc97', '#b388ff', '#ff7b3a'];
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = Math.random() * 0.8 + 's';
    p.style.animationDuration = 2.2 + Math.random() * 2 + 's';
    p.style.setProperty('--spin', (Math.random() * 1000 - 500) + 'deg');
    p.style.setProperty('--drift', (Math.random() * 30 - 15) + 'vw');
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 5500);
}

// ---------- drawing pad (phones) ----------
const PAD_COLORS = [
  '#111111', '#555555', '#9a9a9a', '#ffffff', '#7a1020', '#e63946', '#ff7b00', '#ffb703', '#ffd60a', '#fff3b0', '#b5e61d', '#2dc653',
  '#0b6e4f', '#00c2a8', '#8fd3ff', '#00b4d8', '#1d4ed8', '#3a0ca3', '#7b2cbf', '#c77dff', '#b5179e', '#ff8fab', '#ffd6c9', '#8d5524',
];

// Drawing pad with brush, fill bucket, eraser, sizes, undo and clear.
// transparent: true exports a PNG with no background (used for T-shirt art).
// Live drawing (Doodle Dash): onOp(op) reports every change as a small op, initial = ops to start from,
// viewOnly: true shows just the canvas (k = sharper pixels for the TV) and returns { op, load } to replay ops.
//   ops: { t:'s', c, w, e, p:[[x,y]] } new stroke · { t:'p', p:[[x,y]...] } more points · { t:'f', x, y, c } fill
//        { t:'u' } undo · { t:'c' } clear
function padOpsToActions(ops) {
  let actions = [];
  for (const o of ops || []) {
    if (o.t === 's') actions.push({ type: 'stroke', color: o.c, size: o.w, erase: !!o.e, pts: o.p.slice() });
    else if (o.t === 'p') { const a = actions[actions.length - 1]; if (a && a.type === 'stroke') a.pts.push(...o.p); }
    else if (o.t === 'f') actions.push({ type: 'fill', x: o.x, y: o.y, color: o.c });
    else if (o.t === 'u') actions.pop();
    else if (o.t === 'c') actions = [];
  }
  return actions;
}
// guide: a CSS background shown behind the canvas (never exported), e.g. a mannequin to draw clothes on.
// base: strokes [{ color, size, pts }] that are always drawn on top and can't be undone, cleared or erased
//       (Squiggle Struggle's shared starting lines).
function DrawPad(container, { transparent = false, onOp = null, initial = null, viewOnly = false, k = 1, guide = null, base = null } = {}) {
  const W = 480, H = 360;
  const r1 = v => Math.round(v * 10) / 10;
  container.innerHTML = viewOnly ? `<div class="pad view"><canvas width="${W * k}" height="${H * k}"></canvas></div>` : `<div class="pad">
    <canvas width="${W * k}" height="${H * k}"></canvas>
    <div class="pad-row tools">
      <button type="button" class="tool on" data-t="brush">✏️ Brush</button>
      <button type="button" class="tool" data-t="fill">🪣 Fill</button>
      <button type="button" class="tool" data-t="erase">🧽 Eraser</button>
    </div>
    <div class="swatches">${PAD_COLORS.map((c, i) => `<button type="button" class="sw${i === 0 ? ' on' : ''}" data-c="${c}" style="background:${c}" aria-label="color ${c}"></button>`).join('')}
      <label class="sw custom" title="Pick any color"><input type="color" value="#ff00aa" aria-label="custom color"></label></div>
    <div class="pad-row">
      <button type="button" class="sz" data-s="4">S</button><button type="button" class="sz on" data-s="10">M</button><button type="button" class="sz" data-s="26">L</button>
      <button type="button" class="ghost" data-a="undo">↶ Undo</button><button type="button" class="ghost" data-a="clear">🗑 Clear</button>
    </div></div>`;
  const cv = container.querySelector('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  if (guide) { cv.style.background = guide; cv.style.backgroundSize = '100% auto'; }
  const baseStrokes = (base || []).map(b => ({ type: 'stroke', color: b.color || '#111111', size: b.size || 8, erase: false, pts: b.pts }));
  const drawBase = () => baseStrokes.forEach(b => drawStroke(b));
  cx.setTransform(k, 0, 0, k, 0, 0); // draw in 480x360 units whatever the pixel size
  let color = PAD_COLORS[0], size = 10, tool = 'brush', actions = initial ? padOpsToActions(initial) : [], cur = null;
  const emit = o => { if (onOp) onOp(o); };

  function strokeStyle(a) {
    cx.globalCompositeOperation = a.erase && transparent ? 'destination-out' : 'source-over';
    cx.strokeStyle = cx.fillStyle = a.erase ? '#ffffff' : a.color;
    cx.lineWidth = a.size; cx.lineCap = 'round'; cx.lineJoin = 'round';
  }
  function drawStroke(a) {
    strokeStyle(a);
    if (a.pts.length === 1) { cx.beginPath(); cx.arc(a.pts[0][0], a.pts[0][1], a.size / 2, 0, Math.PI * 2); cx.fill(); }
    else {
      cx.beginPath(); cx.moveTo(a.pts[0][0], a.pts[0][1]);
      for (let i = 1; i < a.pts.length; i++) cx.lineTo(a.pts[i][0], a.pts[i][1]);
      cx.stroke();
    }
    cx.globalCompositeOperation = 'source-over';
  }
  function floodFill(x0, y0, hex) {
    const W = cv.width, H = cv.height; // works on real pixels
    x0 = Math.floor(x0 * k); y0 = Math.floor(y0 * k);
    if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H) return;
    const img = cx.getImageData(0, 0, W, H), d = img.data;
    const fr = parseInt(hex.slice(1, 3), 16), fg = parseInt(hex.slice(3, 5), 16), fb = parseInt(hex.slice(5, 7), 16);
    const s = (y0 * W + x0) * 4;
    const tr = d[s], tg = d[s + 1], tb = d[s + 2], ta = d[s + 3];
    if (tr === fr && tg === fg && tb === fb && ta === 255) return;
    const TOL = 36; // a little give for soft stroke edges, but similar colors (purple vs pink) still count as a wall
    // on a see-through area only the transparency matters (the hidden color of clear pixels is meaningless)
    const match = ta === 0
      ? i => d[i + 3] <= TOL
      : i => Math.abs(d[i] - tr) <= TOL && Math.abs(d[i + 1] - tg) <= TOL && Math.abs(d[i + 2] - tb) <= TOL && Math.abs(d[i + 3] - ta) <= TOL;
    const N = W * H, open = new Uint8Array(N);
    for (let p = 0; p < N; p++) open[p] = match(p * 4) ? 1 : 0;
    // Gap closing: hand-drawn outlines often miss closing by a pixel or two. Thicken every wall by R pixels,
    // fill inside the thickened walls, then grow the fill back out to the real walls (it can't escape through
    // a gap narrower than about 2R+1 pixels).
    const R = Math.max(1, Math.round(2 * k));
    let wall = new Uint8Array(N);
    for (let p = 0; p < N; p++) wall[p] = open[p] ? 0 : 1;
    for (let r = 0; r < R; r++) {
      const next = wall.slice();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const p = y * W + x;
        if (wall[p]) continue;
        if ((x > 0 && wall[p - 1]) || (x < W - 1 && wall[p + 1]) || (y > 0 && wall[p - W]) || (y < H - 1 && wall[p + W])) next[p] = 1;
      }
      wall = next;
    }
    // clicked right next to a line (inside the thickened wall)? then fill without gap closing
    const seed = y0 * W + x0;
    const passable = wall[seed] ? (p => open[p] === 1) : (p => open[p] === 1 && !wall[p]);
    const seen = new Uint8Array(N);
    const stack = [x0, y0];
    while (stack.length) {
      const y = stack.pop(), x = stack.pop();
      let lx = x;
      while (lx >= 0 && !seen[y * W + lx] && passable(y * W + lx)) lx--;
      lx++;
      let up = false, down = false;
      for (let cxp = lx; cxp < W; cxp++) {
        const p = y * W + cxp;
        if (seen[p] || !passable(p)) break;
        seen[p] = 1;
        if (y > 0) { const q = p - W; const m = !seen[q] && passable(q); if (m && !up) { stack.push(cxp, y - 1); up = true; } else if (!m) up = false; }
        if (y < H - 1) { const q = p + W; const m = !seen[q] && passable(q); if (m && !down) { stack.push(cxp, y + 1); down = true; } else if (!m) down = false; }
      }
    }
    // grow back out over the thickened band, up to the real walls
    if (!wall[seed]) {
      for (let r = 0; r <= R; r++) {
        const add = [];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          const p = y * W + x;
          if (seen[p] || !open[p]) continue;
          if ((x > 0 && seen[p - 1]) || (x < W - 1 && seen[p + 1]) || (y > 0 && seen[p - W]) || (y < H - 1 && seen[p + W])) add.push(p);
        }
        if (!add.length) break;
        for (const p of add) seen[p] = 1;
      }
    }
    for (let p = 0; p < N; p++) if (seen[p]) { d[p * 4] = fr; d[p * 4 + 1] = fg; d[p * 4 + 2] = fb; d[p * 4 + 3] = 255; }
    // Close the gap: the soft (anti-aliased) pixels along the outline keep a thin halo of the old color.
    // Grow the fill into them, swapping out only the share of each pixel that was background.
    const rings = ta === 0 ? 2 : 1;
    for (let ring = 0; ring < rings; ring++) {
      const edge = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const p = y * W + x;
        if (seen[p]) continue;
        if ((x > 0 && seen[p - 1] === 1) || (x < W - 1 && seen[p + 1] === 1) || (y > 0 && seen[p - W] === 1) || (y < H - 1 && seen[p + W] === 1)) edge.push(p);
      }
      for (const p of edge) {
        const i = p * 4;
        if (ta === 0) {
          // see-through background: put the fill color underneath the soft pixel
          const a = d[i + 3] / 255;
          d[i] = d[i] * a + fr * (1 - a); d[i + 1] = d[i + 1] * a + fg * (1 - a); d[i + 2] = d[i + 2] * a + fb * (1 - a); d[i + 3] = 255;
        } else {
          // solid background: the closer the pixel is to the old color, the more of the fill it takes
          const dist = Math.max(Math.abs(d[i] - tr), Math.abs(d[i + 1] - tg), Math.abs(d[i + 2] - tb), Math.abs(d[i + 3] - ta));
          const t = Math.max(0, Math.min(1, 1 - dist / 200));
          d[i] += t * (fr - tr); d[i + 1] += t * (fg - tg); d[i + 2] += t * (fb - tb); d[i + 3] += t * (255 - ta);
        }
        seen[p] = 2; // part of the fill, but don't grow from it again this ring
      }
      for (const p of edge) seen[p] = 1;
    }
    cx.putImageData(img, 0, 0);
  }
  function apply(a) { if (a.type === 'fill') floodFill(a.x, a.y, a.color); else drawStroke(a); }
  function redraw() {
    cx.globalCompositeOperation = 'source-over';
    if (transparent) cx.clearRect(0, 0, W, H); else { cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H); }
    // replay exactly like it was drawn: the locked lines are there from the start (so old fills stay inside
    // them after an undo) and go back on top after every stroke and fill
    drawBase();
    actions.forEach(a => { apply(a); if (baseStrokes.length) drawBase(); });
  }
  // draws the newest points of a stroke (from index `from` on)
  function segment(a, from) {
    if (from < 1) return drawStroke(a);
    strokeStyle(a);
    cx.beginPath(); cx.moveTo(a.pts[from - 1][0], a.pts[from - 1][1]);
    for (let i = from; i < a.pts.length; i++) cx.lineTo(a.pts[i][0], a.pts[i][1]);
    cx.stroke();
    cx.globalCompositeOperation = 'source-over';
  }
  if (viewOnly) {
    redraw();
    const op = o => {
      if (o.t === 's') { const a = { type: 'stroke', color: o.c, size: o.w, erase: !!o.e, pts: o.p.slice() }; actions.push(a); drawStroke(a); }
      else if (o.t === 'p') { const a = actions[actions.length - 1]; if (!a || a.type !== 'stroke') return; const from = a.pts.length; a.pts.push(...o.p); segment(a, from); }
      else if (o.t === 'f') { const a = { type: 'fill', x: o.x, y: o.y, color: o.c }; actions.push(a); apply(a); }
      else if (o.t === 'u') { actions.pop(); redraw(); }
      else if (o.t === 'c') { actions = []; redraw(); }
    };
    return { op, load(ops) { actions = padOpsToActions(ops); redraw(); }, toDataURL: () => cv.toDataURL('image/png') };
  }
  const pos = e => { const r = cv.getBoundingClientRect(); return [r1((e.clientX - r.left) * W / r.width), r1((e.clientY - r.top) * H / r.height)]; };
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    const [x, y] = pos(e);
    if (tool === 'fill') { const a = { type: 'fill', x, y, color }; actions.push(a); apply(a); drawBase(); emit({ t: 'f', x, y, c: color }); Sfx.play('pop'); return; }
    cv.setPointerCapture(e.pointerId);
    cur = { type: 'stroke', color, size, erase: tool === 'erase', pts: [[x, y]] };
    actions.push(cur);
    drawStroke(cur);
    emit({ t: 's', c: color, w: size, e: tool === 'erase', p: [[x, y]] });
  });
  cv.addEventListener('pointermove', e => {
    if (!cur) return;
    const [x, y] = pos(e), [px, py] = cur.pts[cur.pts.length - 1];
    if (x === px && y === py) return;
    cur.pts.push([x, y]);
    strokeStyle(cur);
    cx.beginPath(); cx.moveTo(px, py); cx.lineTo(x, y); cx.stroke();
    cx.globalCompositeOperation = 'source-over';
    emit({ t: 'p', p: [[x, y]] });
  });
  const end = () => { if (cur && baseStrokes.length) drawBase(); cur = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

  const pickColor = (c, el) => {
    color = c;
    container.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === el));
    if (tool === 'erase') setTool('brush');
  };
  const setTool = t => { tool = t; container.querySelectorAll('.tool').forEach(x => x.classList.toggle('on', x.dataset.t === t)); };
  container.querySelectorAll('.sw[data-c]').forEach(b => b.onclick = () => pickColor(b.dataset.c, b));
  const custom = container.querySelector('.sw.custom');
  custom.querySelector('input').addEventListener('input', e => { custom.style.background = e.target.value; pickColor(e.target.value, custom); });
  container.querySelectorAll('.tool').forEach(b => b.onclick = () => setTool(b.dataset.t));
  container.querySelectorAll('.sz').forEach(b => b.onclick = () => {
    size = Number(b.dataset.s); container.querySelectorAll('.sz').forEach(x => x.classList.toggle('on', x === b));
  });
  container.querySelector('[data-a=undo]').onclick = () => { if (!actions.length) return; actions.pop(); redraw(); emit({ t: 'u' }); };
  container.querySelector('[data-a=clear]').onclick = () => { actions = []; redraw(); emit({ t: 'c' }); };
  redraw();
  return {
    isEmpty: () => !actions.length,
    toDataURL: () => cv.toDataURL('image/png'),
    clear: () => { actions = []; redraw(); },
  };
}

// ---------- T-shirt (Shirt Happens) ----------
function shirtHTML(s, cls = '') {
  if (!s) return '';
  const dark = ['#222222', '#3a0ca3'].includes(s.color);
  return `<div class="shirt ${cls}">
    <svg viewBox="0 0 200 210" class="shirt-bg" aria-hidden="true"><path d="M60 8 L20 28 L2 74 L36 86 L40 66 L40 204 L160 204 L160 66 L164 86 L198 74 L180 28 L140 8 Q100 36 60 8 Z" fill="${s.color}" stroke="rgba(0,0,0,.25)" stroke-width="3"/></svg>
    <div class="shirt-print">
      ${s.img ? `<img src="${s.img}" alt="">` : ''}
      <div class="shirt-slogan" style="color:${dark ? '#fff' : '#111'}">${esc(s.slogan)}</div>
    </div>
  </div>`;
}

// ---------- fit to screen ----------
// Every screen is rendered as box > .fit > content. If the content is taller than the box, .fit is scaled down
// (and widened by the same factor, so text re-wraps into the extra room) until it fits: no scrolling needed.
// Below `min` it stops shrinking and lets the box scroll instead (phones: so text never gets unreadably small).
function fitScreen(box, min = 0.5, force = false) {
  const el = box && box.firstElementChild;
  if (!el || !el.classList.contains('fit')) return;
  const avail = box.clientHeight;
  if (!avail) return;
  const ae = document.activeElement;
  if (!force && el.dataset.s && ae && box.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return; // no jumping while typing
  // natural content height at scale s, in layout pixels (ignores the scale and entrance animations).
  // All of this happens in one go before the browser paints, so nothing flickers.
  const natural = s => { el.style.width = `${100 / s}%`; el.style.height = 'auto'; return el.offsetHeight; };
  const fits = s => natural(s) <= avail / s + 1;
  const cur = Number(el.dataset.s || 0);
  let s = 1;
  if (cur && !force && Math.abs(parseFloat(el.style.height) - avail / cur) < 1) {
    // still fitting, and not wasting more than a few % of the screen? then leave it alone
    const h = natural(cur);
    if (h <= avail / cur + 1 && (cur >= 1 || h > avail / Math.min(1, cur * 1.05))) s = cur;
    else s = 0;
  } else s = 0;
  if (!s) {
    if (fits(1)) s = 1;
    else if (!fits(min)) s = min;
    else {
      let lo = min, hi = 1;
      for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
      s = lo;
    }
  }
  const h = natural(s);
  el.style.height = `${Math.max(h, avail / s)}px`;
  el.style.transform = s < 1 ? `scale(${s})` : '';
  el.dataset.s = s;
  box.style.overflowY = h > avail / s + 1 ? 'auto' : 'hidden';
}
// Keeps box fitted: after renders (call fit()), when images load, on resize, and a regular check for late changes.
function autoFit(box, min) {
  const fit = force => fitScreen(box, min, force);
  box.addEventListener('load', () => fit(true), true);
  window.addEventListener('resize', () => fit(true));
  setInterval(() => fit(false), 800);
  return fit;
}

// ---------- intro screen (shared rules card) ----------
function introHTML(G, big) {
  const i = G.intro;
  return `<div class="intro ${big ? 'big' : ''}">
    <div class="intro-emoji pop-in">${i.emoji}</div>
    <h1 class="pop-in">${esc(i.title)}</h1>
    ${big ? `<ol class="rules">${i.rules.map((r, n) => `<li class="slide-in" style="animation-delay:${0.3 + n * 0.35}s">${r}</li>`).join('')}</ol>${timebar()}` : '<p class="muted">Read the rules on the big screen!</p>'}
  </div>`;
}

// small shared screen pieces
const statusChips = list => (list || []).map(p => chip(p, p.done ? 'done' : 'waiting')).join('');
function overHTML(v, line, label = 'points') {
  const w = v.scoreboard[0];
  return `<div class="center">${avatarHTML(w, 'xl')}</div><div class="winner pop-in">${line(w)}</div>${scoreList(v.scoreboard, null, label)}
    <div class="center muted">Back to the lobby in <span class="timer"></span></div>`;
}
const phoneRankHTML = (v, unit = 'points') => `<div class="big pop-in">${v.rank === 1 ? '🏆 You\'re in the lead!' : `You're #${v.rank}`}</div><p class="center muted">${v.score} ${unit}</p>`;
// taunt bubbles that float up on the TV
function tauntBubble(el, t) {
  const box = el.querySelector('.taunts');
  if (!box) return;
  const b = document.createElement('div');
  b.className = 'taunt';
  b.innerHTML = `${avatarHTML(t)} <b style="color:${t.color}">${esc(t.name)}:</b> ${esc(t.text)}`;
  box.appendChild(b);
  setTimeout(() => b.remove(), 4200);
}

// signed points: +100 / −100 (evil twists can take points away)
const pts = n => (n < 0 ? `−${-n}` : `+${n}`);

// ---------- 😈 Evil mode ----------
// Called on every state update by the TV and the phones: switches the hellish theme on/off and pops up the
// Devil's announcements (score heists, rule changes...).
const Evil = (() => {
  let on = null, seen = 0;
  const TAUNTS = ['Mwahaha.', 'Nobody is safe.', 'Trust no one.', 'The Devil is watching.', 'Pain is just fun with consequences.',
    'Your soul looks delicious.', 'Rules? Cute.', 'Suffer beautifully.'];
  return {
    sync(S, big) {
      const now = !!S.evil;
      if (now !== on) {
        document.body.classList.toggle('evil', now);
        if (on !== null && now) Sfx.play('evil');
        on = now;
      }
      const d = S.devil;
      if (d && d.id !== seen) {
        const first = seen === 0 && !big; // a phone that (re)connects shouldn't replay an old announcement
        seen = d.id;
        if (!first) this.pop(d, big);
      }
    },
    pop(d, big) {
      document.querySelectorAll('.devil-pop').forEach(x => x.remove());
      const el = document.createElement('div');
      el.className = `devil-pop ${big ? 'big' : ''}`;
      el.innerHTML = `<div class="devil-emoji">${d.emoji}</div><b>${esc(d.title)}</b><p>${esc(d.text)}</p>`;
      document.body.appendChild(el);
      Sfx.play('devil'); buzz([60, 40, 120]);
      setTimeout(() => el.classList.add('out'), big ? 6000 : 4500);
      setTimeout(() => el.remove(), big ? 6800 : 5300);
    },
    // the twist banner on the rules screen
    twistHTML(S) {
      if (!S.evilTwist) return '';
      return `<div class="evil-twist pop-in"><span>😈 EVIL TWIST</span>${S.evilTwist}<small>${TAUNTS[Math.floor(Math.random() * TAUNTS.length)]}</small></div>`;
    },
    title: (S, name) => (S.evil ? `Evil ${name}` : name),
  };
})();

function scoreList(list, highlight) {
  return `<div class="scores">${list.map((p, i) => `<div class="row slide-in ${highlight === p.name ? 'me' : ''}" style="animation-delay:${i * 0.08}s">
    <span class="rank">${i + 1}</span>${avatarHTML(p)}<span class="nm">${esc(p.name)}</span><span class="pts">${p.score}</span></div>`).join('')}</div>`;
}
