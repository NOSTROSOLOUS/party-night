// Party Night - a local party game server. No dependencies: run `node server.js` (or start.bat).
// The PC shows the host (TV) screen at http://localhost:3000/host, phones join on the same network.

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { exec, execFile } = require('child_process');

const PORT = Number(process.env.PORT) || 3000;
const TIME_SCALE = Number(process.env.TIME_SCALE) || 1; // testing only: 0.05 makes every timer 20x faster
const MAX_PLAYERS = 16;
const COLORS = ['#ff5d8f', '#ffb000', '#3ddc97', '#4cc9f0', '#b388ff', '#ff7b3a', '#f9f871', '#00c2a8',
  '#ff8fab', '#90be6d', '#a0c4ff', '#e76f51', '#c77dff', '#80ffdb', '#ffd6a5', '#f15bb5'];
const GAMES = ['prompts', 'wordsmith', 'letterrush', 'scribble', 'shirts', 'memes', 'rap', 'imposter', 'auction', 'emoji', 'acro', 'doodle', 'bluff', 'vibe', 'herd',
  'court', 'pants', 'fuse', 'numbskull', 'fourplay', 'bullspit', 'mutiny'].map(n => require('./games/' + n));
// lobby sections (a game can also set its own `group`)
const GROUPS = {
  draw: ['doodle', 'scribble', 'imposter', 'shirts', 'auction', 'memes'],
  words: ['prompts', 'letterrush', 'acro', 'emoji', 'bluff', 'rap', 'fuse', 'wordsmith'],
  social: ['court', 'pants', 'mutiny', 'herd', 'vibe', 'numbskull'],
  small: ['fourplay', 'bullspit'],
};
const groupOf = g => g.group || Object.keys(GROUPS).find(k => GROUPS[k].includes(g.id)) || 'social';
const PUBLIC = path.join(__dirname, 'public');

const players = new Map(); // pid -> { name, color, avatar }   (in join order)
const clients = new Set(); // { res, pid }  pid null = host screen
const images = new Map();  // id -> { type, buf }  drawings for the current game
const avatarImgs = new Map(); // id -> { type, buf }  profile pictures (kept while the server runs)

// Public profile: what other screens may show. avatar is { emoji } or { img: url } or null.
const profile = p => ({ name: p.name, color: p.color, avatar: p.avatar || null });
let selected = GAMES[0].id;
let current = null;        // { def, inst, pids:Set, timers:Set }

// ---------- game sessions ----------

function startGame() {
  if (current) return { error: 'A game is already running' };
  const def = GAMES.find(g => g.id === selected);
  const pids = [...players.keys()];
  // fewer players than the game is made for = test mode (lets the host try any game alone)
  if (!pids.length) return { error: 'At least one player has to join first' };
  if (pids.length > def.maxPlayers) return { error: `${def.name} allows at most ${def.maxPlayers} players` };
  const session = { def, pids: new Set(pids), timers: new Set() };
  current = session;
  session.inst = def.create(makeCtx(session, pids));
  session.inst.start();
  broadcast();
  return { ok: true };
}

function endGame() {
  if (!current) return;
  for (const t of current.timers) clearTimeout(t);
  current = null;
  images.clear();
  broadcast();
}

function makeCtx(session, pids) {
  const live = () => current === session;
  const ctx = {
    pids,
    name: pid => (players.get(pid) || {}).name || '(left)',
    color: pid => (players.get(pid) || {}).color || '#888',
    avatar: pid => (players.get(pid) || {}).avatar || null,
    who: pid => ({ name: ctx.name(pid), color: ctx.color(pid), avatar: ctx.avatar(pid) }),
    broadcast: () => { if (live()) broadcast(); },
    // Small live updates (e.g. pen strokes) sent to every screen in this game WITHOUT resending whole views.
    // Pages hand them to Games[id].onStream(data). A game can offer streamSync() for screens that (re)connect.
    stream(data) {
      if (!live()) return;
      const msg = `event: stream\ndata: ${JSON.stringify({ game: session.def.id, ...data })}\n\n`;
      for (const c of clients) if (!c.pid || session.pids.has(c.pid)) c.res.write(msg);
    },
    after(seconds, fn) {
      const t = setTimeout(() => {
        session.timers.delete(t);
        if (live()) { try { fn(); } catch (e) { console.error(e); } }
      }, seconds * 1000 * TIME_SCALE);
      session.timers.add(t);
      return t;
    },
    cancel(t) { clearTimeout(t); session.timers.delete(t); },
    // Moves state object g into a phase. Shows a countdown of `seconds`; runs onEnd after seconds + grace.
    phase(g, name, seconds, onEnd, grace = 0) {
      if (g._timer) ctx.cancel(g._timer);
      g._timer = null;
      g.phase = name;
      g.total = (seconds || 0) * TIME_SCALE;
      g.deadline = seconds ? Date.now() + seconds * 1000 * TIME_SCALE : 0;
      if (seconds && onEnd) g._timer = ctx.after(seconds + grace, onEnd);
      // the host's "Skip intro" button ends the rules screen early
      session.skipIntro = name === 'intro' && onEnd ? () => { ctx.cancel(g._timer); g._timer = null; onEnd(); } : null;
      ctx.broadcast();
    },
    // Final screen: shows results, then returns everyone to the lobby automatically.
    gameOver(g, seconds = 35) { ctx.phase(g, 'over', seconds, endGame); },
    saveImage(dataUrl) {
      const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
      if (!m) return null;
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > 1500000) return null;
      const id = crypto.randomBytes(6).toString('hex');
      images.set(id, { type: 'image/' + m[1], buf });
      return id;
    },
  };
  return ctx;
}

// ---------- lobby actions ----------

const cleanName = raw => String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 14);
const nameTaken = (name, exceptPid) => [...players].some(([pid, p]) => pid !== exceptPid && p.name.toLowerCase() === name.toLowerCase());

// Avatar from the phone: { emoji: '🐸' } or { img: 'data:image/jpeg;base64,...' } (a small square photo).
// Returns the stored avatar, null for none, or { error }.
function makeAvatar(a, old) {
  if (!a) return null;
  if (a.keep) return old || null;
  if (typeof a.emoji === 'string') {
    const e = a.emoji.replace(/[<>&"'\s]/g, '').slice(0, 16);
    return e ? { emoji: e } : null;
  }
  if (typeof a.img === 'string') {
    const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(a.img);
    if (!m) return { error: "That picture didn't work. Try another one." };
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 400000) return { error: 'That picture is too big' };
    const id = crypto.randomBytes(8).toString('hex');
    avatarImgs.set(id, { type: 'image/' + m[1], buf });
    return { img: '/av/' + id };
  }
  return null;
}
function dropAvatarImg(av) { if (av && av.img) avatarImgs.delete(av.img.slice(4)); }

function join(rawName, rawAvatar) {
  const name = cleanName(rawName);
  if (!name) return { error: 'Enter a name' };
  if (players.size >= MAX_PLAYERS) return { error: `Game is full (${MAX_PLAYERS} players max)` };
  if (nameTaken(name)) return { error: 'That name is taken' };
  const avatar = makeAvatar(rawAvatar);
  if (avatar && avatar.error) return avatar;
  const pid = crypto.randomUUID();
  const used = new Set([...players.values()].map(p => p.color));
  const color = COLORS.find(c => !used.has(c)) || COLORS[players.size % COLORS.length];
  players.set(pid, { name, color, avatar });
  broadcast();
  return { pid };
}

// Change name and/or picture (lobby only, so names don't shift mid-game).
function updateProfile(pid, rawName, rawAvatar) {
  const p = players.get(pid);
  if (!p) return { error: 'Unknown player — refresh the page' };
  if (current && current.pids.has(pid)) return { error: 'You can edit your profile after this game' };
  const name = cleanName(rawName);
  if (!name) return { error: 'Enter a name' };
  if (nameTaken(name, pid)) return { error: 'That name is taken' };
  const avatar = makeAvatar(rawAvatar, p.avatar);
  if (avatar && avatar.error) return avatar;
  if (avatar !== p.avatar) dropAvatarImg(p.avatar);
  p.name = name;
  p.avatar = avatar;
  broadcast();
  return { ok: true };
}

function hostAction({ action, game, pid }) {
  switch (action) {
    case 'select':
      if (current) return { error: 'Game running' };
      if (!GAMES.some(g => g.id === game)) return { error: 'Unknown game' };
      selected = game;
      broadcast();
      return { ok: true };
    case 'start': return startGame();
    case 'end': endGame(); return { ok: true };
    case 'skipIntro':
      if (current && current.skipIntro) { const skip = current.skipIntro; current.skipIntro = null; skip(); }
      return { ok: true };
    case 'kick':
      if (current && current.pids.has(pid)) return { error: 'Players can only be removed between games' };
      if (players.has(pid)) dropAvatarImg(players.get(pid).avatar);
      players.delete(pid);
      for (const c of clients) if (c.pid === pid) send(c);
      broadcast();
      return { ok: true };
  }
  return { error: 'Unknown action' };
}

// ---------- views ----------

function timed(fn) {
  try {
    const v = fn();
    if (v && v.deadline) v.timeLeft = Math.max(0, v.deadline - Date.now());
    if (v) delete v.deadline;
    return v;
  } catch (e) {
    console.error(e);
    return { phase: 'error' };
  }
}

function gameList() {
  return GAMES.map(g => ({ id: g.id, name: g.name, emoji: g.emoji, tagline: g.tagline, minPlayers: g.minPlayers, maxPlayers: g.maxPlayers, group: groupOf(g) }));
}

function hostView() {
  return {
    screen: current ? 'game' : 'lobby',
    game: current ? current.def.id : null,
    selected,
    games: gameList(),
    joinUrl: joinUrl(),
    altUrls: lanAddresses().slice(1).map(a => `http://${a.address}:${PORT}`),
    players: [...players].map(([pid, p]) => ({
      pid, ...profile(p),
      connected: [...clients].some(c => c.pid === pid),
      inGame: !!(current && current.pids.has(pid)),
    })),
    view: current ? timed(() => current.inst.hostView()) : null,
  };
}

function playerView(pid) {
  const me = players.get(pid);
  if (!me) return { screen: 'unknown' };
  const sel = GAMES.find(g => g.id === selected);
  return {
    screen: current ? 'game' : 'lobby',
    game: current ? current.def.id : null,
    gameName: current ? current.def.name : sel.name,
    gameEmoji: current ? current.def.emoji : sel.emoji,
    me: { pid, ...profile(me) },
    inGame: !!(current && current.pids.has(pid)),
    lobby: [...players.values()].map(profile),
    view: current && current.pids.has(pid) ? timed(() => current.inst.playerView(pid)) : null,
  };
}

function send(c) {
  c.res.write(`data: ${JSON.stringify(c.pid ? playerView(c.pid) : hostView())}\n\n`);
}
function broadcast() { for (const c of clients) send(c); }
setInterval(() => { for (const c of clients) c.res.write(': ping\n\n'); }, 15000);

// ---------- network helpers ----------

function lanAddresses() {
  const out = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      const virtual = /vEthernet|WSL|VirtualBox|VMware|Hyper-V|Loopback|Tailscale|ZeroTier|VPN/i.test(name)
        || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(a.address);
      const homeLan = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address);
      out.push({ name, address: a.address, score: (virtual ? 0 : 4) + (homeLan ? 2 : 0) + (/wi-?fi|wlan|wireless/i.test(name) ? 1 : 0) });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}
function joinUrl() {
  const best = lanAddresses()[0];
  return `http://${best ? best.address : 'localhost'}:${PORT}`;
}

// ---------- http ----------

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
function serveFile(res, file) {
  fs.readFile(path.join(PUBLIC, file), (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}
function json(res, obj) {
  res.writeHead(obj && obj.error ? 400 : 200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj || { ok: true }));
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => { size += c.length; if (size > 3e6) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { const s = Buffer.concat(chunks).toString(); resolve(s ? JSON.parse(s) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  // Only the PC itself can open the host screen or use host controls.
  const isLocal = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  try {
    if (req.method === 'GET') {
      if (p === '/') return serveFile(res, 'player.html');
      if (p === '/host') return isLocal ? serveFile(res, 'host.html') : json(res, { error: 'The host screen only opens on the PC running the game' });
      if (p === '/style.css' || p === '/common.js') return serveFile(res, p.slice(1));
      if (/^\/games\/[a-z]+\.js$/.test(p)) return serveFile(res, p.slice(1));
      if (p.startsWith('/img/')) {
        const img = images.get(p.slice(5));
        if (!img) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': img.type, 'Cache-Control': 'max-age=3600' });
        return res.end(img.buf);
      }
      if (p.startsWith('/av/')) {
        const img = avatarImgs.get(p.slice(4));
        if (!img) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': img.type, 'Cache-Control': 'max-age=86400' });
        return res.end(img.buf);
      }
      if (p === '/events') {
        const pid = url.searchParams.get('pid');
        if (!pid && !isLocal) return json(res, { error: 'Missing player id' });
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
        res.write('retry: 2000\n\n');
        const client = { res, pid: pid || null };
        clients.add(client);
        if (client.pid) broadcast(); else send(client);
        if (current && current.inst.streamSync && (!client.pid || current.pids.has(client.pid))) {
          const d = current.inst.streamSync();
          if (d) res.write(`event: stream\ndata: ${JSON.stringify({ game: current.def.id, ...d })}\n\n`);
        }
        req.on('close', () => { clients.delete(client); if (client.pid) broadcast(); });
        return;
      }
      res.writeHead(404); return res.end('Not found');
    }
    if (req.method === 'POST') {
      const body = await readJson(req);
      if (p === '/api/join') return json(res, join(body.name, body.avatar));
      if (p === '/api/profile') return json(res, updateProfile(body.pid, body.name, body.avatar));
      if (p === '/api/host') return json(res, isLocal ? hostAction(body) : { error: 'Host only' });
      if (p === '/api/action') {
        if (!players.has(body.pid)) return json(res, { error: 'Unknown player — refresh the page' });
        if (!current || !current.pids.has(body.pid)) return json(res, { error: 'You are not in this game' });
        return json(res, current.inst.action(body.pid, String(body.type || ''), body.data || {}) || { ok: true });
      }
    }
    res.writeHead(404); res.end('Not found');
  } catch (e) {
    console.error(e);
    json(res, { error: 'Bad request' });
  }
});

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.log(`\n  The game is already running (port ${PORT} is busy). Opening the host screen...\n`);
    openBrowser();
    setTimeout(() => process.exit(0), 1500);
  } else {
    console.error(err);
    process.exit(1);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  Party Night is running!\n');
  console.log(`  Host screen (open on this PC):  http://localhost:${PORT}/host`);
  console.log(`  Players join on their phones:   ${joinUrl()}`);
  const others = lanAddresses().slice(1);
  if (others.length) console.log(`  (other addresses if that one doesn't work: ${others.map(a => `http://${a.address}:${PORT}`).join(', ')})`);
  const ws = GAMES.find(g => g.id === 'wordsmith');
  console.log(ws.dictionarySize
    ? `\n  Wordsmith word list loaded (${ws.dictionarySize.toLocaleString()} words).`
    : '\n  ! Wordsmith word list (words.txt) not found in this folder: "invalid" votes won\'t be fact-checked.');
  console.log('\n  Keep this window open while you play. Close it (or press Ctrl+C) to stop.\n');
  if (process.argv.includes('--open')) openBrowser();
  checkWindowsNetwork();
});

function openBrowser() {
  const url = `http://localhost:${PORT}/host`;
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd);
}

// On Windows, warn about the two things that usually stop phones from connecting at a new place.
function checkWindowsNetwork() {
  if (process.platform !== 'win32') return;
  const ps = `$p = Get-NetConnectionProfile | Where-Object { $_.InterfaceAlias -notmatch 'vEthernet|Tailscale|ZeroTier|VPN' } | Select-Object -ExpandProperty NetworkCategory; ` +
    `$r = Get-NetFirewallRule -DisplayName 'Party Prompts' -ErrorAction SilentlyContinue; ` +
    `Write-Output ("PROFILE=" + ($p -join ',')); Write-Output ("RULE=" + [bool]$r)`;
  execFile('powershell', ['-NoProfile', '-Command', ps], { timeout: 15000, windowsHide: true }, (err, out) => {
    if (err || !out) return;
    const profile = (out.match(/PROFILE=(.*)/) || [])[1] || '';
    const hasRule = /RULE=True/.test(out);
    if (!hasRule) {
      console.log('  ! Phones may be blocked by Windows Firewall.');
      console.log('    Fix (one time): right-click "allow-firewall.bat" in this folder > Run as administrator.\n');
    }
    if (/Public/.test(profile) && !hasRule) {
      console.log('  ! This Wi-Fi is marked "Public" in Windows, which blocks incoming connections.');
      console.log('    allow-firewall.bat fixes that too.\n');
    }
    if (!lanAddresses().length) {
      console.log('  ! No network found. Connect this PC to the Wi-Fi (or a phone hotspot) and restart.\n');
    }
  });
}
