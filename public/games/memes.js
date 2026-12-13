(() => {
  // ================= meme editor (phone) =================
  const FONTS = [
    { id: 'impact', label: 'Classic', css: '900 {px}px Impact, "Anton", "Arial Black", "Helvetica Neue", sans-serif' },
    { id: 'round', label: 'Bubbly', css: '700 {px}px "Comic Sans MS", "Chalkboard SE", "Comic Neue", "Marker Felt", cursive' },
    { id: 'serif', label: 'Fancy', css: 'italic 700 {px}px Georgia, "Times New Roman", serif' },
    { id: 'mono', label: 'Typewriter', css: '700 {px}px "Courier New", Courier, monospace' },
    { id: 'clean', label: 'Clean', css: '700 {px}px "Helvetica Neue", Arial, Roboto, sans-serif' },
    { id: 'hand', label: 'Scribble', css: '700 {px}px "Bradley Hand", "Segoe Print", "Brush Script MT", cursive' },
  ];
  const TEXT_COLORS = ['#ffffff', '#111111', '#ffd60a', '#ff4d6d', '#4cc9f0', '#3ddc97', '#ff8fab', '#b388ff', '#ff7b00'];
  const BG_COLORS = ['#ffffff', '#111111', '#ffd60a', '#ff4d6d', '#4cc9f0', '#3ddc97', '#b388ff', '#ff7b00', '#8d5524', '#1d4ed8'];
  const STICKERS = ['😂', '🤣', '💀', '😭', '🔥', '👀', '😎', '🤡', '💯', '✨', '❤️', '🙃', '🤔', '😱', '🥲', '😤', '🤯', '🥳',
    '👑', '🍕', '🐸', '🐶', '🐱', '🦆', '🚀', '💸', '🧠', '🗿', '🎉', '⚠️', '❌', '✅', '👉', '👍', '🙏', '💩', '🌈', '⭐', '🍔', '☕'];
  const FILTERS = [
    { id: 'none', label: 'None' }, { id: 'bw', label: 'B&W' }, { id: 'sepia', label: 'Old timey' }, { id: 'fried', label: 'Deep fried' },
    { id: 'invert', label: 'Invert' }, { id: 'warm', label: 'Warm' }, { id: 'cool', label: 'Cool' }, { id: 'pixel', label: 'Pixel' },
    { id: 'vignette', label: 'Dramatic' }, { id: 'neon', label: 'Neon' },
  ];
  const LONG = 720; // longest side of the finished meme, in pixels

  const fontCss = (id, px) => (FONTS.find(f => f.id === id) || FONTS[0]).css.replace('{px}', Math.round(px));
  const textLayer = (text, y) => ({ kind: 'text', text, x: 0.5, y, size: 0.1, font: 'impact', color: '#ffffff', outline: true, upper: true, box: false, rot: 0 });

  function MemeEditor(root, { onSend }) {
    const st = {
      base: { type: 'color', color: '#ffffff', shape: 'square', src: null },
      filter: 'none', flip: false, bar: '',
      layers: [textLayer('', 0.1), textLayer('', 0.9)],
      sel: 0, tab: 'pic', dirty: false,
    };
    let filtered = null; // base picture after filter/flip (canvas), or null for a plain color
    let boxes = [];       // hit boxes of the layers from the last render

    root.innerHTML = `<div class="meme-ed">
      <div class="meme-stage"><canvas id="mc"></canvas></div>
      <div class="muted small center">Drag text and stickers on the picture to move them.</div>
      <div class="meme-tabs">
        <button type="button" data-tab="pic">🖼️ Picture</button><button type="button" data-tab="text">🔤 Text</button>
        <button type="button" data-tab="stk">😀 Stickers</button><button type="button" data-tab="fx">✨ Effects</button>
      </div>
      <div id="panel" class="meme-panel"></div>
      <button id="sendMeme" class="wide">Send my meme 🚀</button>
      <input id="file" type="file" accept="image/*" hidden>
    </div>`;
    const cv = root.querySelector('#mc'), cx = cv.getContext('2d');
    const panel = root.querySelector('#panel'), file = root.querySelector('#file');

    // ---------- picture ----------
    function loadFile(f) {
      if (!f) return;
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        // keep a downscaled copy (phones take huge photos)
        let w = img.naturalWidth, h = img.naturalHeight;
        const k = Math.min(1, 1440 / Math.max(w, h));
        w = Math.round(w * k); h = Math.round(h * k);
        // very tall or very wide photos are cropped to at most 2:1
        const ar = Math.max(0.5, Math.min(2, w / h));
        let sw = w, sh = h;
        if (w / h > ar) sw = Math.round(h * ar); else if (w / h < ar) sh = Math.round(w / ar);
        const c = document.createElement('canvas');
        c.width = sw; c.height = sh;
        c.getContext('2d').drawImage(img, (img.naturalWidth - sw / k) / 2, (img.naturalHeight - sh / k) / 2, sw / k, sh / k, 0, 0, sw, sh);
        URL.revokeObjectURL(url);
        st.base = { type: 'image', src: c };
        st.dirty = true;
        refilter().then(() => { Sfx.play('ding'); draw(); showPanel(); });
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast("Couldn't open that picture. Try another one."); };
      img.src = url;
    }
    file.onchange = () => { loadFile(file.files[0]); file.value = ''; };

    // size of the picture area (without the caption bar)
    function picSize() {
      if (st.base.type === 'image') {
        const { width: w, height: h } = st.base.src;
        const k = LONG / Math.max(w, h);
        return [Math.round(w * k), Math.round(h * k)];
      }
      return { square: [LONG, LONG], tall: [Math.round(LONG * 0.75), LONG], wide: [LONG, Math.round(LONG * 0.5625)] }[st.base.shape];
    }

    // ---------- filters (pixel math, works on every phone browser) ----------
    async function refilter() {
      if (st.base.type !== 'image') { filtered = null; return; }
      const [w, h] = picSize();
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d');
      if (st.flip) { x.translate(w, 0); x.scale(-1, 1); }
      if (st.filter === 'pixel') {
        x.imageSmoothingEnabled = false;
        const s = document.createElement('canvas');
        s.width = Math.max(1, Math.round(w / 14)); s.height = Math.max(1, Math.round(h / 14));
        s.getContext('2d').drawImage(st.base.src, 0, 0, s.width, s.height);
        x.drawImage(s, 0, 0, w, h);
      } else x.drawImage(st.base.src, 0, 0, w, h);
      x.setTransform(1, 0, 0, 1, 0, 0);
      const f = st.filter;
      if (!['none', 'pixel', 'vignette'].includes(f)) {
        const img = x.getImageData(0, 0, w, h), d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          let r = d[i], g = d[i + 1], b = d[i + 2];
          const l = 0.299 * r + 0.587 * g + 0.114 * b;
          if (f === 'bw') { r = g = b = (l - 128) * 1.15 + 128; }
          else if (f === 'sepia') { r = l * 1.07 + 30; g = l * 0.9 + 15; b = l * 0.7; }
          else if (f === 'invert') { r = 255 - r; g = 255 - g; b = 255 - b; }
          else if (f === 'warm') { r = r * 1.12 + 12; g = g * 1.03 + 4; b = b * 0.85; }
          else if (f === 'cool') { r = r * 0.85; g = g * 1.02; b = b * 1.15 + 15; }
          else if (f === 'fried') {
            const s = 2.6; // saturation, then harsh contrast and noise
            r = l + (r - l) * s; g = l + (g - l) * s; b = l + (b - l) * s;
            r = (r - 128) * 1.9 + 150; g = (g - 128) * 1.9 + 128; b = (b - 128) * 1.9 + 100;
            const nz = (Math.random() - 0.5) * 60; r += nz; g += nz; b += nz;
          } else if (f === 'neon') {
            r = r < 128 ? r * 0.4 : 255 - (255 - r) * 0.3; g = g < 128 ? g * 0.2 : g; b = b < 128 ? b * 0.8 + 60 : 255;
          }
          d[i] = r; d[i + 1] = g; d[i + 2] = b;
        }
        x.putImageData(img, 0, 0);
      }
      if (f === 'vignette') {
        const grd = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
        grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.85)');
        x.fillStyle = grd; x.fillRect(0, 0, w, h);
        const img = x.getImageData(0, 0, w, h), d = img.data;
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = (d[i + k] - 128) * 1.35 + 128;
        x.putImageData(img, 0, 0);
      }
      if (f === 'fried') { // crunchy low-quality JPEG look
        const im = new Image();
        await new Promise(res => { im.onload = res; im.onerror = res; im.src = c.toDataURL('image/jpeg', 0.12); });
        x.drawImage(im, 0, 0);
      }
      filtered = c;
    }

    // ---------- drawing ----------
    function wrap(text, maxW) {
      const out = [];
      for (const para of text.split('\n')) {
        let line = '';
        for (const word of para.split(' ')) {
          const t = line ? line + ' ' + word : word;
          if (cx.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t;
        }
        out.push(line);
      }
      return out;
    }
    function barLayout(W) {
      if (!st.bar.trim()) return null;
      const px = W * 0.06;
      cx.font = fontCss('clean', px);
      const lines = wrap(st.bar.trim(), W * 0.9);
      return { px, lines, h: Math.round(lines.length * px * 1.25 + px * 1.1) };
    }
    function draw() {
      const [W, PH] = picSize();
      cx.font = fontCss('clean', W * 0.06);
      const bar = barLayout(W);
      const top = bar ? bar.h : 0;
      if (cv.width !== W || cv.height !== PH + top) { cv.width = W; cv.height = PH + top; }
      cx.setTransform(1, 0, 0, 1, 0, 0);
      cx.textAlign = 'center'; cx.textBaseline = 'middle';
      // caption bar
      if (bar) {
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, top);
        cx.fillStyle = '#111'; cx.font = fontCss('clean', bar.px);
        bar.lines.forEach((l, i) => cx.fillText(l, W / 2, bar.px * 0.55 + bar.px * 1.25 * (i + 0.5)));
      }
      // picture
      if (filtered) cx.drawImage(filtered, 0, top);
      else { cx.fillStyle = st.base.color; cx.fillRect(0, top, W, PH); }
      // layers
      boxes = [];
      st.layers.forEach((L, i) => {
        const px = L.size * W, x = L.x * W;
        let y = top + L.y * PH;
        if (L.kind === 'text' && L.text) {
          // captions near the top grow downward, near the bottom grow upward, so they stay on the picture
          cx.font = fontCss(L.font, px);
          const extra = (wrap(L.upper ? L.text.toUpperCase() : L.text, W * 0.92).length - 1) * px * 1.12 / 2;
          if (L.y < 0.3) y += extra; else if (L.y > 0.7) y -= extra;
        }
        cx.save();
        cx.translate(x, y);
        cx.rotate(L.rot * Math.PI / 180);
        let bw, bh;
        if (L.kind === 'sticker') {
          cx.font = `${Math.round(px)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
          cx.fillText(L.emoji, 0, px * 0.05);
          bw = bh = px * 1.1;
        } else {
          const text = L.upper ? L.text.toUpperCase() : L.text;
          cx.font = fontCss(L.font, px);
          const lines = text ? wrap(text, W * 0.92) : [];
          const lh = px * 1.12;
          bw = Math.max(px * 2, ...lines.map(l => cx.measureText(l).width)) + px * 0.4;
          bh = Math.max(1, lines.length) * lh + px * 0.2;
          const dark = parseInt(L.color.slice(1, 3), 16) + parseInt(L.color.slice(3, 5), 16) + parseInt(L.color.slice(5, 7), 16) < 300;
          if (L.box && lines.length) {
            cx.fillStyle = dark ? 'rgba(255,255,255,.88)' : 'rgba(0,0,0,.72)';
            cx.fillRect(-bw / 2, -bh / 2, bw, bh);
          }
          lines.forEach((l, k) => {
            const ly = (k - (lines.length - 1) / 2) * lh;
            if (L.outline) {
              cx.lineJoin = 'round'; cx.miterLimit = 2;
              cx.lineWidth = Math.max(2, px * 0.14);
              cx.strokeStyle = dark ? '#fff' : '#000';
              cx.strokeText(l, 0, ly);
            }
            cx.fillStyle = L.color;
            cx.fillText(l, 0, ly);
          });
        }
        cx.restore();
        boxes.push({ i, x, y, ry: top + L.y * PH, w: bw, h: bh });
        // dashed outline around the selected layer (preview only)
        if (i === st.sel && !draw.exporting) {
          cx.save(); cx.translate(x, y); cx.rotate(L.rot * Math.PI / 180);
          cx.setLineDash([10, 8]); cx.lineWidth = 3; cx.strokeStyle = 'rgba(255,0,170,.9)';
          cx.strokeRect(-bw / 2 - 4, -bh / 2 - 4, bw + 8, bh + 8);
          cx.restore();
        }
      });
      cv.dataset.top = top;
    }

    // ---------- dragging ----------
    let drag = null;
    const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener('pointerdown', e => {
      const [x, y] = pos(e);
      const hit = boxes.slice().reverse().find(b => Math.abs(x - b.x) <= Math.max(b.w / 2, 40) && Math.abs(y - b.y) <= Math.max(b.h / 2, 40));
      if (!hit) return;
      e.preventDefault();
      cv.setPointerCapture(e.pointerId);
      st.sel = hit.i;
      drag = { dx: x - hit.x, dy: y - hit.ry };
      st.tab = st.layers[hit.i].kind === 'sticker' ? 'stk' : 'text';
      showPanel(); draw();
    });
    cv.addEventListener('pointermove', e => {
      if (!drag) return;
      const [x, y] = pos(e);
      const [W, PH] = picSize(), top = Number(cv.dataset.top || 0);
      const L = st.layers[st.sel];
      L.x = Math.max(0, Math.min(1, (x - drag.dx) / W));
      L.y = Math.max(-0.05, Math.min(1.05, (y - drag.dy - top) / PH));
      st.dirty = true;
      draw();
    });
    const endDrag = () => { drag = null; };
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', endDrag);

    // ---------- panels ----------
    const sel = () => st.layers[st.sel];
    const btn = (attr, label, on) => `<button type="button" class="mbtn ${on ? 'on' : ''}" ${attr}>${label}</button>`;
    function showPanel() {
      root.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === st.tab));
      const L = sel();
      if (st.tab === 'pic') {
        panel.innerHTML = `
          <button type="button" class="wide" data-a="upload">📷 ${st.base.type === 'image' ? 'Use a different photo' : 'Upload a photo'}</button>
          <div class="muted small">…or a plain background</div>
          <div class="mrow">${BG_COLORS.map(c => `<button type="button" class="sw ${st.base.type === 'color' && st.base.color === c ? 'on' : ''}" data-bg="${c}" style="background:${c}"></button>`).join('')}</div>
          <div class="mrow">${[['square', '⬛ Square'], ['tall', '▯ Tall'], ['wide', '▭ Wide']].map(([s, l]) => btn(`data-shape="${s}"`, l, st.base.type === 'color' && st.base.shape === s)).join('')}</div>
          <div class="muted small">Caption bar (white strip above the picture)</div>
          <input id="barTxt" maxlength="120" placeholder="e.g. Nobody: … Me at 3 a.m.:" value="${esc(st.bar)}">`;
      } else if (st.tab === 'text') {
        const texts = st.layers.map((x, i) => [x, i]).filter(([x]) => x.kind === 'text');
        panel.innerHTML = `
          <div class="mrow">${texts.map(([x, i], n) => btn(`data-pick="${i}"`, esc((x.text || `Text ${n + 1}`).slice(0, 12)), i === st.sel)).join('')}${btn('data-a="addText"', '➕ Text')}</div>
          ${L && L.kind === 'text' ? `
            <textarea id="txt" rows="2" maxlength="120" placeholder="Type your caption">${esc(L.text)}</textarea>
            <div class="mrow">${FONTS.map(f => btn(`data-font="${f.id}"`, f.label, L.font === f.id)).join('')}</div>
            <div class="mrow">${TEXT_COLORS.map(c => `<button type="button" class="sw ${L.color === c ? 'on' : ''}" data-col="${c}" style="background:${c}"></button>`).join('')}</div>
            <div class="mrow">${btn('data-tog="outline"', 'Outline', L.outline)}${btn('data-tog="upper"', 'ALL CAPS', L.upper)}${btn('data-tog="box"', 'Box', L.box)}</div>
            <label class="mslide">Size <input type="range" id="size" min="0.04" max="0.24" step="0.005" value="${L.size}"></label>
            <label class="mslide">Tilt <input type="range" id="rot" min="-45" max="45" step="1" value="${L.rot}"></label>
            <div class="mrow">${btn('data-a="center"', '↔ Center')}${btn('data-a="del"', '🗑 Delete')}</div>`
            : '<div class="muted small">Add a text box, then type your caption.</div>'}`;
      } else if (st.tab === 'stk') {
        panel.innerHTML = `
          <div class="muted small">Tap to add, then drag it on the picture.</div>
          <div class="stickers">${STICKERS.map(s => `<button type="button" data-stk="${s}">${s}</button>`).join('')}</div>
          ${L && L.kind === 'sticker' ? `
            <label class="mslide">Size <input type="range" id="size" min="0.06" max="0.6" step="0.01" value="${L.size}"></label>
            <label class="mslide">Tilt <input type="range" id="rot" min="-180" max="180" step="1" value="${L.rot}"></label>
            <div class="mrow">${btn('data-a="del"', '🗑 Delete sticker')}</div>` : ''}`;
      } else {
        panel.innerHTML = `
          ${st.base.type === 'image' ? `<div class="mrow">${FILTERS.map(f => btn(`data-fx="${f.id}"`, f.label, st.filter === f.id)).join('')}</div>
            <div class="mrow">${btn('data-a="flip"', '⇋ Mirror', st.flip)}</div>` : '<div class="muted small">Upload a photo to use filters.</div>'}
          <div class="muted small">Quick styles for the selected text</div>
          <div class="mrow">${btn('data-style="classic"', 'Classic meme')}${btn('data-style="subtitle"', 'Movie subtitle')}${btn('data-style="sticky"', 'Label')}${btn('data-style="whisper"', 'Tiny whisper')}</div>`;
      }
      const t = panel.querySelector('#txt');
      if (t) t.oninput = () => { sel().text = t.value; st.dirty = true; draw(); };
      const b = panel.querySelector('#barTxt');
      if (b) b.oninput = () => { st.bar = b.value; st.dirty = true; draw(); };
      const sz = panel.querySelector('#size');
      if (sz) sz.oninput = () => { sel().size = Number(sz.value); draw(); };
      const rt = panel.querySelector('#rot');
      if (rt) rt.oninput = () => { sel().rot = Number(rt.value); draw(); };
    }

    root.querySelector('.meme-tabs').onclick = e => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      st.tab = b.dataset.tab;
      if (st.tab === 'text' && (!sel() || sel().kind !== 'text')) st.sel = st.layers.findIndex(x => x.kind === 'text');
      if (st.tab === 'stk' && (!sel() || sel().kind !== 'sticker')) st.sel = st.layers.findIndex(x => x.kind === 'sticker');
      Sfx.play('tap'); showPanel(); draw();
    };
    panel.onclick = async e => {
      const b = e.target.closest('button');
      if (!b) return;
      const L = sel(), d = b.dataset;
      Sfx.play('tap');
      if (d.a === 'upload') return file.click();
      if (d.bg) { st.base = { type: 'color', color: d.bg, shape: st.base.shape || 'square' }; filtered = null; }
      if (d.shape) { st.base = { type: 'color', color: st.base.color || '#ffffff', shape: d.shape }; filtered = null; }
      if (d.pick) st.sel = Number(d.pick);
      if (d.a === 'addText') { st.layers.push(textLayer('', 0.5)); st.sel = st.layers.length - 1; }
      if (d.a === 'del' && L) { st.layers.splice(st.sel, 1); st.sel = -1; }
      if (d.a === 'center' && L) { L.x = 0.5; L.rot = 0; }
      if (d.font && L) L.font = d.font;
      if (d.col && L) L.color = d.col;
      if (d.tog && L) L[d.tog] = !L[d.tog];
      if (d.stk) { st.layers.push({ kind: 'sticker', emoji: d.stk, x: 0.3 + Math.random() * 0.4, y: 0.3 + Math.random() * 0.4, size: 0.18, rot: 0 }); st.sel = st.layers.length - 1; }
      if (d.fx) { st.filter = d.fx; await refilter(); }
      if (d.a === 'flip') { st.flip = !st.flip; await refilter(); }
      if (d.style) {
        let T = L && L.kind === 'text' ? L : null;
        if (!T) { T = textLayer('', 0.5); st.layers.push(T); st.sel = st.layers.length - 1; }
        Object.assign(T, {
          classic: { font: 'impact', color: '#ffffff', outline: true, upper: true, box: false, size: 0.1 },
          subtitle: { font: 'clean', color: '#ffd60a', outline: true, upper: false, box: false, size: 0.055, y: 0.9, x: 0.5, rot: 0 },
          sticky: { font: 'clean', color: '#111111', outline: false, upper: false, box: true, size: 0.06 },
          whisper: { font: 'serif', color: '#ffffff', outline: true, upper: false, box: false, size: 0.04 },
        }[d.style]);
        st.tab = 'text';
      }
      st.dirty = true;
      showPanel(); draw();
      const t = panel.querySelector('#txt');
      if (t && (d.a === 'addText' || d.pick)) t.focus();
    };

    // ---------- export ----------
    function exportImage() {
      draw.exporting = true;
      draw();
      let q = 0.88, url = cv.toDataURL('image/jpeg', q);
      while (url.length > 1.9e6 && q > 0.4) { q -= 0.15; url = cv.toDataURL('image/jpeg', q); }
      draw.exporting = false;
      draw();
      return url;
    }
    root.querySelector('#sendMeme').onclick = async e => {
      const hasText = st.bar.trim() || st.layers.some(x => (x.kind === 'text' && x.text.trim()) || x.kind === 'sticker');
      if (!hasText && st.base.type !== 'image') return toast('Add a photo, a caption or a sticker first!');
      if (!hasText && !confirm('Send it without any caption?')) return;
      e.target.disabled = true;
      const r = await onSend(exportImage());
      if (r && r.error) e.target.disabled = false;
    };

    showPanel();
    draw();
    return {
      // used at the buzzer: send whatever was made, if anything
      autoSend() { if (st.dirty) return onSend(exportImage()); },
    };
  }

  // ================= host (TV) =================
  const host = {
    key: v => `${v.phase}|${v.round}|${v.showNo}`,
    html(v) {
      const head = `<div class="center muted">Round ${v.round} of ${v.rounds}</div>`;
      const prompt = cls => `<div class="prompt ${cls}">${esc(v.prompt)}</div>`;
      switch (v.phase) {
        case 'write':
          return `<h2 class="center">✍️ Write meme prompts! <span class="timer"></span></h2>${timebar()}
            <p class="center muted">Each round, one of your prompts becomes everyone's meme challenge (nobody sees who wrote it).<br>
            Stuck? Tap 🎲 on your phone for an idea. Prompts in the pile: <b class="gold" id="pile">${v.pile}</b></p>
            <div id="status" class="center">${this.status(v)}</div>`;
        case 'make':
          return `${head}${prompt('big-prompt pop-in')}<div class="center muted small">${v.source === 'player' ? '✍️ written by one of you' : '🎲 random prompt'}</div>
            <p class="center muted">Make a meme for this on your phone: upload a photo (or pick a plain background), add captions, stickers and effects.<br>No names are shown, ever.</p>
            <div class="center timer huge"></div>${timebar()}<div id="status" class="center">${this.status(v)}</div>`;
        case 'showcase':
          return `${prompt('small-prompt')}<div class="center muted">Meme ${v.showNo} of ${v.showTotal}</div>
            <div class="meme-show"><img class="meme-img zoom-in" src="${v.showing.img}" alt=""></div>`;
        case 'vote':
          return `${prompt('small-prompt')}<div class="center muted">Vote for your favorite on your phone! <span class="timer"></span></div>${timebar()}
            <div class="meme-grid n${Math.min(v.gallery.length, 16)}">${v.gallery.map((m, i) => `<div class="meme-cell pop-in" style="animation-delay:${i * 0.06}s"><span class="num">${i + 1}</span><img src="${m.img}" alt=""></div>`).join('')}</div>
            <div id="status" class="center muted">${this.status(v)}</div>`;
        case 'results':
          return `${prompt('small-prompt')}
            <div class="meme-grid results n${Math.min(v.results.length, 16)}">${v.results.map((r, i) => `<div class="meme-cell ${r.winner ? 'winner-meme' : ''} slide-in" style="animation-delay:${i * 0.15}s">
              ${r.winner ? '<span class="crown">👑</span>' : ''}<img src="${r.img}" alt=""><span class="votes">${plural(r.votes, 'vote')}</span></div>`).join('')}</div>
            <div class="center muted">${v.round >= v.rounds ? 'Final scores' : 'Next round'} in <span class="timer"></span></div>`;
        case 'over':
          return `<div class="over-shirts">
            ${v.best ? `<div><div class="winner small pop-in">🏆 Meme of the night</div><div class="muted center small">${esc(v.best.prompt)}</div><img class="meme-img best" src="${v.best.img}" alt=""></div>` : ''}
            <div>${scoreList(v.scoreboard)}<div class="center muted">Back to the lobby in <span class="timer"></span></div></div></div>`;
      }
      return '';
    },
    status(v) {
      if (v.phase === 'write') return v.players.map(p => chip({ ...p, name: `${p.name} · ${p.wrote}${p.doneWriting ? ' ✅' : ''}` }, p.doneWriting ? 'done' : 'waiting')).join('');
      if (v.phase === 'make') return v.players.map(p => chip(p, p.made ? 'done' : 'waiting')).join('');
      if (v.phase === 'vote') return `${v.votesCast} / ${v.votesNeeded} voted`;
      return '';
    },
    mount(el, v) {
      if (v.phase === 'showcase') Sfx.play('whoosh');
      if (v.phase === 'vote') Sfx.play('drum');
      if (v.phase === 'results') { Sfx.play('reveal'); setTimeout(() => Sfx.play('good'), 600); }
    },
    update(el, v) {
      const s = el.querySelector('#status');
      if (s) { const h = this.status(v); if (s.innerHTML !== h) { s.innerHTML = h; Sfx.play('pop'); } }
      const pile = el.querySelector('#pile');
      if (pile) pile.textContent = v.pile;
    },
  };

  // ================= phone =================
  let editor = null, autoTimer = null;
  const player = {
    unmount() { clearInterval(autoTimer); },
    key: v => `${v.phase}|${v.round}|${v.made}|${v.voted}|${v.canVote}|${v.myDone}|${(v.myPrompts || []).length}`,
    html(v) {
      const prompt = `<div class="prompt">${esc(v.prompt)}</div>`;
      switch (v.phase) {
        case 'write': {
          const mine = v.myPrompts.length ? `<div class="muted small">Yours so far:</div><ul class="meme-mine">${v.myPrompts.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
          if (v.myDone) return `<div class="big pop-in">Prompts in ✅</div>${mine}<p class="center muted">Waiting for the others… <span class="timer"></span></p>
            <button id="more" class="wide ghost">✍️ Write another</button>`;
          return `<div class="prompt">Write a meme prompt <span class="timer"></span></div>
            <p class="muted small">Something everyone has to make a meme about: "When the group chat goes silent after your joke"…</p>
            <form id="pf"><input id="txt" maxlength="90" autocomplete="off" placeholder="When you…"><div class="btns">
            <button type="button" class="ghost" id="idea">🎲 Give me an idea</button><button>Add ➕</button></div></form>${mine}
            ${v.myPrompts.length ? '<button id="done" class="wide ghost">I\'m done ✅</button>' : ''}`;
        }
        case 'make':
          if (v.made) return `<div class="big pop-in">Meme sent! 🚀</div><img class="meme-img mine" src="${v.myMeme}" alt=""><p class="center muted">Waiting for the others…</p>`;
          return `<div class="muted small">Round ${v.round} of ${v.rounds} · <span class="timer"></span></div>${prompt}<div id="editor"></div>`;
        case 'showcase':
          return `${prompt}<div class="big">👀 Watch the big screen!</div><p class="center muted">Meme ${v.showNo} of ${v.showTotal}</p>`;
        case 'vote':
          if (!v.canVote) return `<div class="big pop-in">${v.voted ? 'Vote in! 🗳️' : 'Watch the big screen!'}</div><p class="center muted">Waiting for the others…</p>`;
          return `${prompt}<div class="muted small">Tap your favorite (yours isn't here):</div>
            <div class="meme-pick">${v.options.map(o => `<button type="button" data-id="${o.id}"><img src="${o.img}" alt=""></button>`).join('')}</div>`;
        case 'results': {
          const m = v.mine;
          if (!m) return '<div class="big">Results on the big screen!</div>';
          return `<div class="big pop-in">${m.winner ? '👑 Your meme won the round!' : `Your meme got ${plural(m.votes, 'vote')}`}</div>
            <p class="center muted">${pts(m.points)} points (only you can see this)</p>`;
        }
        case 'over': {
          const rank = v.scoreboard.findIndex(p => p.name === S.me.name) + 1;
          return `<div class="big pop-in">${rank === 1 ? '🏆 You won!' : `You placed #${rank}`}</div><p class="center muted">${v.score} points</p>`;
        }
      }
      return '';
    },
    mount(el, v) {
      clearInterval(autoTimer);
      editor = null;
      if (v.phase === 'write') {
        const more = el.querySelector('#more');
        if (more) more.onclick = () => send('moreWriting');
        const form = el.querySelector('#pf');
        if (form) {
          const inp = el.querySelector('#txt');
          el.querySelector('#idea').onclick = async () => {
            const r = await send('idea');
            if (r.text) { inp.value = r.text; inp.focus(); Sfx.play('tap'); }
          };
          form.onsubmit = async e => {
            e.preventDefault();
            if (!inp.value.trim()) return toast('Type a prompt (or tap 🎲 for an idea)');
            const r = await send('prompt', { text: inp.value });
            if (!r.error) { Sfx.play('ding'); buzz(20); }
          };
          const done = el.querySelector('#done');
          if (done) done.onclick = () => send('doneWriting');
          if (window.matchMedia('(pointer: fine)').matches) inp.focus();
        }
      }
      if (v.phase === 'make' && !v.made) {
        const round = v.round;
        editor = MemeEditor(el.querySelector('#editor'), { onSend: async img => {
          const r = await send('meme', { round, img });
          if (!r.error) { Sfx.play('good'); buzz(40); }
          return r;
        } });
        // at the buzzer, send what's on the editor (only if something was made)
        autoTimer = setInterval(() => {
          if (Clock.deadline && Clock.left() < 2000) { clearInterval(autoTimer); if (editor) editor.autoSend(); }
        }, 250);
      }
      if (v.phase === 'vote' && v.canVote) {
        el.querySelectorAll('[data-id]').forEach(b => b.onclick = async () => {
          el.querySelectorAll('[data-id]').forEach(x => { x.disabled = true; x.classList.toggle('on', x === b); });
          const r = await send('vote', { id: b.dataset.id });
          if (r.error) el.querySelectorAll('[data-id]').forEach(x => x.disabled = false); else Sfx.play('ding');
        });
      }
      if (v.phase === 'results' && v.mine && v.mine.winner) { Sfx.play('fanfare'); confetti(60); }
    },
    update() {},
  };

  Games.memes = {
    intro: {
      emoji: '🖼️', title: 'Meme Lab',
      rules: [
        'First, everyone writes <b>meme prompts</b> ("Monday morning energy"…). Out of ideas? Tap 🎲 for one.',
        'Each round, one of those prompts (nobody knows whose) is everyone\'s challenge.',
        'On your phone, upload a photo (or pick a plain background), then add captions, stickers, filters and a caption bar.',
        'Every meme is shown on the big screen with <b>no names</b>. Then vote for your favorite. You can\'t vote for your own.',
        '100 points per vote, +250 for the round\'s top meme. 3 rounds, a new direction each time.',
        'Photos stay on this PC only while the game runs.',
      ],
    },
    host,
    player,
  };
})();
