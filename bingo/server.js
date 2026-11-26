// Bingo caller server. Zero runtime dependencies. Everything is held in memory (nothing is written to disk).
//   PORT       provided by Railway (default 3000)
//   BINGO_PIN  PIN for the host phone remote. REQUIRED to see player emails.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { winCheck } = require('./public/shared.js');

const PORT = process.env.PORT || 3000;
const PIN = String(process.env.BINGO_PIN || '');
const ROOT = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const SLOTS = ['f1', 'f2', 'm1', 'm2'];
const CELEBRATE = ['bingo', 'house', 'winner'];
const SOUNDS = ['fanfare', 'drumroll', 'applause', 'airhorn', 'tada', 'ding', 'quack', 'sad'];
const MAX_PLAYERS = 100;
const clean = (t, max) => String(t || '').replace(/[\u0000-\u001f<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const rid = n => crypto.randomBytes(n).toString('hex');

/* ---------- Game ---------- */
const shuffle = () => { const a = Array.from({ length: 75 }, (_, i) => i + 1); for (let i = 74; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const genCard = () => {
  const cols = [0, 1, 2, 3, 4].map(c => { const p = Array.from({ length: 15 }, (_, i) => c * 15 + i + 1); for (let i = 14; i > 0; i--) { const j = crypto.randomInt(i + 1); [p[i], p[j]] = [p[j], p[i]]; } return p.slice(0, 5); });
  const card = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) card[r * 5 + c] = cols[c][r]; card[12] = 0; return card;
};
const G = { order: shuffle(), n: 0, pattern: 'standard', speed: 8, running: false, elapsed: 0, voiceOn: false, voiceSlot: 'f1', testSeq: 0, nick: false,
  fx: { seq: 0, kind: '', text: '', name: '', pid: '' }, gameId: 1, joinOpen: true, claims: [], winners: [] };
const players = new Map();   // id -> { id, token, name, email, photo:Buffer|null, pv, card, marks:Set, lastBad }

const view = () => ({ called: G.order.slice(0, G.n), pattern: G.pattern, speed: G.speed, running: G.running, elapsed: G.elapsed, voiceOn: G.voiceOn,
  voiceSlot: G.voiceSlot, testSeq: G.testSeq, nick: G.nick, fx: G.fx, gameId: G.gameId, joinOpen: G.joinOpen, claims: G.claims, winners: G.winners,
  players: [...players.values()].map(p => ({ id: p.id, name: p.name, photo: p.photo ? p.pv : 0 })), pinRequired: !!PIN, serverTime: Date.now() });   // no emails/tokens here
const clients = new Set();
const broadcast = () => { const msg = `data: ${JSON.stringify(view())}\n\n`; for (const c of clients) c.write(msg); };

let last = Date.now();
setInterval(() => { const now = Date.now(), dt = now - last; last = now; if (!G.running) return; G.elapsed += dt; if (G.elapsed >= G.speed * 1000) callNext(); }, 200);
setInterval(() => { for (const c of clients) c.write(': keepalive\n\n'); }, 15000);
function callNext() { if (G.n >= 75) return; G.n++; G.elapsed = 0; if (G.n >= 75) G.running = false; broadcast(); }
const setFx = (kind, o = {}) => { G.fx = { seq: G.fx.seq + 1, kind, text: o.text || '', name: o.name || '', pid: o.pid || '' }; };

/* ---------- Host commands ---------- */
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
    case 'joinOpen': G.joinOpen = !!v; break;
    case 'fx': {
      const kind = String(v && v.kind), text = clean(v && v.text, 90), name = clean(v && v.name, 40);
      if (![...CELEBRATE, ...SOUNDS, 'say', 'clear'].includes(kind)) return false;
      if (CELEBRATE.includes(kind)) G.running = false;
      setFx(kind, { text: kind === 'say' ? text : '', name: CELEBRATE.includes(kind) ? name : '' }); break;
    }
    case 'confirmWinner': { const c = G.claims.find(x => x.pid === v); if (c) { G.winners.push({ name: c.name, pattern: G.pattern, game: G.gameId }); G.claims = G.claims.filter(x => x !== c); } break; }
    case 'dismissClaim': G.claims = G.claims.filter(x => x.pid !== v); if (!G.claims.length) setFx('clear'); break;
    case 'kick': players.delete(String(v)); G.claims = G.claims.filter(x => x.pid !== v); break;
    case 'removePhoto': { const p = players.get(String(v)); if (p) { p.photo = null; p.pv++; } break; }
    case 'clearPlayers': players.clear(); G.claims = []; G.winners = []; setFx('clear'); break;   // end of event: delete all personal data
    case 'new':
      Object.assign(G, { order: shuffle(), n: 0, running: false, elapsed: 0, gameId: G.gameId + 1, claims: [] });
      for (const p of players.values()) { p.card = genCard(); p.marks = new Set(); }
      setFx('clear'); break;
    default: return false;
  }
  broadcast(); return true;
}

/* ---------- HTTP helpers ---------- */
const fails = new Map(), joins = new Map();
const ipOf = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const pinOk = p => { const a = crypto.createHash('sha256').update(String(p || '')).digest(), b = crypto.createHash('sha256').update(PIN).digest(); return crypto.timingSafeEqual(a, b); };
const limited = (map, key, max, ms) => { const f = (map.get(key) || []).filter(t => Date.now() - t < ms); const over = f.length >= max; if (!over) { f.push(Date.now()); } map.set(key, f); return over; };
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
function body(req, res, limit, cb) {
  let b = '', dead = false;
  req.on('data', d => { b += d; if (b.length > limit && !dead) { dead = true; json(res, 413, { error: 'Too large' }); req.destroy(); } });
  req.on('end', () => { if (dead) return; let m; try { m = JSON.parse(b || '{}'); } catch { return json(res, 400, { error: 'bad json' }); } cb(m); });
}
function hostAuth(m, res) {
  if (!PIN) return true;
  const ip = ipOf(res.req), recent = (fails.get(ip) || []).filter(t => Date.now() - t < 60000);   // 10 wrong PINs per minute per client
  if (recent.length >= 10) { json(res, 429, { error: 'Too many attempts. Wait a minute.' }); return false; }
  if (!pinOk(m.pin)) { recent.push(Date.now()); fails.set(ip, recent); json(res, 401, { error: 'Wrong PIN' }); return false; }
  return true;
}
const byToken = t => { for (const p of players.values()) if (typeof t === 'string' && t.length === 32 && p.token === t) return p; return null; };
const me = p => ({ id: p.id, name: p.name, card: p.card, marks: [...p.marks], gameId: G.gameId, hasPhoto: !!p.photo, pv: p.pv });

/* ---------- Routes ---------- */
http.createServer((req, res) => {
  res.req = req;
  const url = new URL(req.url, 'http://localhost'), p = url.pathname;
  if (p === '/healthz') { res.writeHead(200); return res.end('ok'); }
  if (p === '/api/state') return json(res, 200, view());
  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(`data: ${JSON.stringify(view())}\n\n`); clients.add(res); req.on('close', () => clients.delete(res)); return;
  }
  if (p === '/api/cmd' && req.method === 'POST') return body(req, res, 2048, m => { if (!hostAuth(m, res)) return; if (!apply(m.cmd, m.value)) return json(res, 400, { error: 'unknown command' }); json(res, 200, view()); });
  if (p === '/api/host' && req.method === 'POST') return body(req, res, 2048, m => {   // host-only: player emails
    if (!PIN) return json(res, 403, { error: 'Set the BINGO_PIN variable on the server to view player emails.' });
    if (!hostAuth(m, res)) return;
    json(res, 200, { players: [...players.values()].map(x => ({ id: x.id, name: x.name, email: x.email, photo: x.photo ? x.pv : 0 })) });
  });
  if (p === '/api/join' && req.method === 'POST') return body(req, res, 220000, m => {
    if (!G.joinOpen) return json(res, 403, { error: 'Joining is closed for this game.' });
    if (players.size >= MAX_PLAYERS) return json(res, 403, { error: 'This game is full.' });
    if (limited(joins, ipOf(req), 12, 60000)) return json(res, 429, { error: 'Too many sign-ups from this connection. Wait a minute.' });
    const name = clean(m.name, 24), email = clean(m.email, 120);
    if (!name) return json(res, 400, { error: 'Please enter your name.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 400, { error: 'Please enter a valid email address.' });
    let photo = null;
    if (m.photo) {
      const mm = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(m.photo));
      const buf = mm && Buffer.from(mm[1], 'base64');
      if (!buf || buf.length > 150000 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return json(res, 400, { error: 'That photo could not be used. Try again or skip it.' });
      photo = buf;
    }
    const pl = { id: rid(4), token: rid(16), name, email, photo, pv: 1, card: genCard(), marks: new Set() };
    players.set(pl.id, pl); broadcast();
    json(res, 200, { token: pl.token, ...me(pl) });
  });
  if (p === '/api/me') { const pl = byToken(url.searchParams.get('token')); return pl ? json(res, 200, me(pl)) : json(res, 404, { error: 'not found' }); }
  if (p === '/api/mark' && req.method === 'POST') return body(req, res, 1024, m => {
    const pl = byToken(m.token); if (!pl) return json(res, 404, { error: 'not found' });
    const n = +m.n; if (!pl.card.includes(n) || n === 0) return json(res, 400, { error: 'not on your card' });
    if (m.on) pl.marks.add(n); else pl.marks.delete(n);
    json(res, 200, { ok: true });
  });
  if (p === '/api/claim' && req.method === 'POST') return body(req, res, 1024, m => {   // the server, not the phone, decides whether it is a real bingo
    const pl = byToken(m.token); if (!pl) return json(res, 404, { error: 'not found' });
    if (G.claims.some(c => c.pid === pl.id)) return json(res, 200, { ok: true, msg: 'Your BINGO is already waiting for the host to confirm.' });
    if (Date.now() - (pl.lastBad || 0) < 5000) return json(res, 200, { ok: false, msg: 'Hold on a few seconds before trying again.' });
    const called = new Set(G.order.slice(0, G.n)), covered = new Set([...pl.marks].filter(x => called.has(x)));
    if (!G.n || !winCheck(pl.card, covered, G.pattern)) { pl.lastBad = Date.now(); return json(res, 200, { ok: false, msg: 'Not yet! Your card does not match the pattern with the numbers called so far. Keep playing.' }); }
    G.running = false; G.claims.push({ pid: pl.id, name: pl.name, at: Date.now() }); setFx('bingo', { name: pl.name, pid: pl.id }); broadcast();
    json(res, 200, { ok: true, msg: 'BINGO verified! The game is paused for the host to confirm.' });
  });
  const ph = /^\/api\/photo\/([0-9a-f]{8})$/.exec(p);
  if (ph) { const pl = players.get(ph[1]); if (!pl || !pl.photo) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=3600' }); return res.end(pl.photo); }

  const rel = p === '/' ? 'index.html' : p === '/control' ? 'control.html' : p === '/play' ? 'play.html' : decodeURIComponent(p).replace(/^\/+/, '');
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(data);
  });
}).listen(PORT, '0.0.0.0', () => console.log(`Bingo caller on ${PORT}; host PIN ${PIN ? 'enabled' : 'NOT set (anyone with /control can run the game; emails hidden)'}`));
