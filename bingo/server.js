// Bingo caller server. Zero dependencies.
// The server owns the game (shuffle, timer, calls). The TV display (/) and the phone remote (/control)
// are both clients: they receive state over Server-Sent Events and send commands with POST /api/cmd.
//   PORT       provided by Railway (default 3000)
//   BINGO_PIN  optional but recommended: PIN required to use the phone remote
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PIN = String(process.env.BINGO_PIN || '');
const ROOT = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const SLOTS = ['f1', 'f2', 'm1', 'm2'];

/* ---------- Game ---------- */
const shuffle = () => { // Fisher-Yates driven by crypto randomness
  const a = Array.from({ length: 75 }, (_, i) => i + 1);
  for (let i = 74; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const G = { order: shuffle(), n: 0, pattern: 'standard', speed: 8, running: false, elapsed: 0,
            voiceOn: false, voiceSlot: 'f1', testSeq: 0, nick: false, fx: { seq: 0, kind: '', text: '', name: '' } };
const CELEBRATE = ['bingo', 'house', 'winner'];
const SOUNDS = ['fanfare', 'drumroll', 'applause', 'airhorn', 'tada', 'ding', 'quack', 'sad'];
const clean = (t, max) => String(t || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);
const view = () => ({ called: G.order.slice(0, G.n), pattern: G.pattern, speed: G.speed, running: G.running,
  elapsed: G.elapsed, voiceOn: G.voiceOn, voiceSlot: G.voiceSlot, testSeq: G.testSeq, nick: G.nick, fx: G.fx, pinRequired: !!PIN, serverTime: Date.now() });

const clients = new Set();
const broadcast = () => { const msg = `data: ${JSON.stringify(view())}\n\n`; for (const c of clients) c.write(msg); };

let last = Date.now();
setInterval(() => {
  const now = Date.now(), dt = now - last; last = now;
  if (!G.running) return;
  G.elapsed += dt;
  if (G.elapsed >= G.speed * 1000) callNext();
}, 200);
setInterval(() => { for (const c of clients) c.write(': keepalive\n\n'); }, 15000); // keeps proxies from closing idle streams

function callNext() {
  if (G.n >= 75) return;
  G.n++; G.elapsed = 0;
  if (G.n >= 75) G.running = false;
  broadcast();
}

/* ---------- Commands from the phone remote ---------- */
function apply(cmd, v) {
  switch (cmd) {
    case 'auth': return true;
    case 'play': if (G.n < 75) { G.running = true; G.elapsed = 0; } break;
    case 'pause': G.running = false; break;
    case 'next': callNext(); return true;
    case 'speed': G.speed = Math.max(2, Math.min(30, Math.round(+v) || 8)); break;
    case 'pattern': if (/^[a-z0-9]{1,24}$/.test(String(v))) G.pattern = String(v); break;
    case 'voiceOn': G.voiceOn = !!v; break;
    case 'voiceSlot': if (SLOTS.includes(v)) G.voiceSlot = v; break;
    case 'test': G.testSeq++; break;
    case 'nick': G.nick = !!v; break;
    case 'fx': { // celebration / sound effect / spoken saying, played on the TV
      const kind = String(v && v.kind), text = clean(v && v.text, 90), name = clean(v && v.name, 40);
      if (![...CELEBRATE, ...SOUNDS, 'say', 'clear'].includes(kind)) return false;
      if (CELEBRATE.includes(kind)) G.running = false; // pause calling while the card is checked
      G.fx = { seq: G.fx.seq + 1, kind, text: kind === 'say' ? text : '', name: CELEBRATE.includes(kind) ? name : '' };
      break;
    }
    case 'new': Object.assign(G, { order: shuffle(), n: 0, running: false, elapsed: 0 }); G.fx = { seq: G.fx.seq + 1, kind: 'clear', text: '', name: '' }; break;
    default: return false;
  }
  broadcast(); return true;
}

// Light brute-force guard on the PIN: 10 wrong tries per minute per client.
const fails = new Map();
const ipOf = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const pinOk = p => { const a = crypto.createHash('sha256').update(String(p || '')).digest(), b = crypto.createHash('sha256').update(PIN).digest(); return crypto.timingSafeEqual(a, b); };

function handleCmd(req, res) {
  let body = '';
  req.on('data', d => { body += d; if (body.length > 2048) req.destroy(); });
  req.on('end', () => {
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    let m; try { m = JSON.parse(body || '{}'); } catch { return send(400, { error: 'bad json' }); }
    if (PIN) {
      const ip = ipOf(req), f = (fails.get(ip) || []).filter(t => Date.now() - t < 60000);
      if (f.length >= 10) return send(429, { error: 'Too many attempts. Wait a minute.' });
      if (!pinOk(m.pin)) { f.push(Date.now()); fails.set(ip, f); return send(401, { error: 'Wrong PIN' }); }
    }
    if (!apply(m.cmd, m.value)) return send(400, { error: 'unknown command' });
    send(200, view());
  });
}

/* ---------- HTTP ---------- */
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/healthz') { res.writeHead(200); return res.end('ok'); }
  if (url.pathname === '/api/state') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(view())); }
  if (url.pathname === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(`data: ${JSON.stringify(view())}\n\n`);
    clients.add(res); req.on('close', () => clients.delete(res)); return;
  }
  if (url.pathname === '/api/cmd' && req.method === 'POST') return handleCmd(req, res);

  let rel = url.pathname === '/' ? 'index.html' : url.pathname === '/control' ? 'control.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).listen(PORT, '0.0.0.0', () => console.log(`Bingo caller on ${PORT}; remote PIN ${PIN ? 'enabled' : 'NOT set (anyone with /control can run the game)'}`));
