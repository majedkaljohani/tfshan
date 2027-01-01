'use strict';

// =============================================================================
// طفشان — خادم المطابقة والترحيل (WebSocket)
// - لا يرى الخادم أي رسالة مقروءة: الرسائل مشفرة طرف-لطرف (ECDH + AES-GCM) في المتصفح.
// - طابور لكل دولة، غرف ثنائية معزولة، نبض (heartbeat) لطرد الاتصالات الميتة،
//   مهلة لتبادل المفاتيح، حد لمعدل الرسائل، فحص Origin، وإغلاق نظيف عند إعادة النشر.
// =============================================================================

const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');

const PORT = parseInt(process.env.PORT || '3000', 10);
const MAX_CLIENTS = parseInt(process.env.MAX_CLIENTS || '20000', 10);
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map(s => s.trim().toLowerCase())
  .filter(Boolean);

const HEARTBEAT_MS = parseInt(process.env.HEARTBEAT_MS || '30000', 10);
const HANDSHAKE_TIMEOUT_MS = parseInt(process.env.HANDSHAKE_TIMEOUT_MS || '15000', 10);
const MAX_PAYLOAD = 16 * 1024;
const MAX_BUFFERED = 1024 * 1024;
const RATE_PER_SEC = 10;
const RATE_BURST = 40;
const RATE_MAX_STRIKES = 200;

const COUNTRIES = new Set(['SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'EG', 'JO']);

// -----------------------------------------------------------------------------
// Static page
// -----------------------------------------------------------------------------
const INDEX_HTML = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));
const INDEX_GZIP = zlib.gzipSync(INDEX_HTML, { level: 9 });
const INDEX_ETAG = '"' + crypto.createHash('sha1').update(INDEX_HTML).digest('hex').slice(0, 20) + '"';

const SECURITY_HEADERS = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline' https://unpkg.com https://cdn.jsdelivr.net; " +
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data:; " +
    "connect-src 'self' ws: wss: https:; " +
    "frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
};

const startedAt = Date.now();

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];

  if (url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({
      ok: true,
      service: 'tafshan',
      clients: wss.clients.size,
      waiting: totalWaiting(),
      rooms: rooms.size,
      uptimeSec: Math.round((Date.now() - startedAt) / 1000)
    }));
  }

  if (url === '/favicon.ico') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }

  if (req.headers['if-none-match'] === INDEX_ETAG) {
    res.writeHead(304, { ETag: INDEX_ETAG, ...SECURITY_HEADERS });
    return res.end();
  }

  const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const body = gzip ? INDEX_GZIP : INDEX_HTML;
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
    ETag: INDEX_ETAG,
    Vary: 'Accept-Encoding',
    'Content-Length': body.length,
    ...SECURITY_HEADERS
  };
  if (gzip) headers['Content-Encoding'] = 'gzip';
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
});

// -----------------------------------------------------------------------------
// Matchmaking state
// -----------------------------------------------------------------------------
const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD, perMessageDeflate: false });
const queues = new Map(); // countryCode -> [entry] (FIFO)
const rooms = new Map();  // roomId -> { token, a, b, keyed: Set, established, timer }

function totalWaiting() {
  let n = 0;
  for (const q of queues.values()) n += q.length;
  return n;
}

function send(ws, obj) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  if (ws.bufferedAmount > MAX_BUFFERED) {
    ws.terminate(); // slow / stuck consumer
    return false;
  }
  try {
    ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj));
    return true;
  } catch (_) {
    return false;
  }
}

function scopesMatch(p1, p2) {
  if (p1.countryCode !== p2.countryCode) return false;
  if (p1.scope === 'city' && p2.scope === 'city') return p1.city === p2.city;
  return true;
}

function removeFromQueue(ws) {
  const entry = ws.meta.queueEntry;
  if (!entry) return;
  ws.meta.queueEntry = null;
  const q = queues.get(entry.countryCode);
  if (!q) return;
  const idx = q.indexOf(entry);
  if (idx !== -1) q.splice(idx, 1);
  if (q.length === 0) queues.delete(entry.countryCode);
}

function burnRoom(ws, notifyPeer) {
  const roomId = ws.meta.roomId;
  if (!roomId) return;
  ws.meta.roomId = null;
  const room = rooms.get(roomId);
  if (!room) return;
  rooms.delete(roomId);
  clearTimeout(room.timer);
  const peer = room.a === ws ? room.b : room.a;
  if (peer && peer.meta.roomId === roomId) {
    peer.meta.roomId = null;
    if (notifyPeer !== false) send(peer, { type: 'PEER_LEFT', roomId });
  }
}

function createRoom(ws, partner) {
  const roomId = 'rm_' + crypto.randomBytes(16).toString('hex');
  const token = crypto.randomBytes(24).toString('hex');
  const room = { token, a: ws, b: partner, keyed: new Set(), established: false, timer: null };
  rooms.set(roomId, room);
  ws.meta.roomId = roomId;
  partner.meta.roomId = roomId;

  // If both sides do not finish the key exchange in time, release both (they re-queue automatically)
  room.timer = setTimeout(() => {
    if (rooms.get(roomId) !== room || room.established) return;
    rooms.delete(roomId);
    for (const side of [room.a, room.b]) {
      if (side.meta.roomId === roomId) {
        side.meta.roomId = null;
        send(side, { type: 'PEER_LEFT', roomId });
      }
    }
  }, HANDSHAKE_TIMEOUT_MS);

  const payload = JSON.stringify({ type: 'MATCHED', roomId, roomToken: token });
  send(ws, payload);
  send(partner, payload);
}

function joinQueue(ws, msg) {
  const countryCode = typeof msg.countryCode === 'string' ? msg.countryCode.toUpperCase() : '';
  if (!COUNTRIES.has(countryCode)) {
    send(ws, { type: 'ERROR', code: 'BAD_COUNTRY' });
    return;
  }
  burnRoom(ws);
  removeFromQueue(ws);

  const entry = {
    ws,
    scope: msg.scope === 'country' ? 'country' : 'city',
    countryCode,
    city: typeof msg.city === 'string' ? msg.city.slice(0, 40) : '',
    joinedAt: Date.now()
  };

  let q = queues.get(countryCode);
  if (!q) {
    q = [];
    queues.set(countryCode, q);
  }

  for (let i = 0; i < q.length; i++) {
    const c = q[i];
    if (c.ws === ws) continue;
    if (c.ws.readyState !== WebSocket.OPEN) continue; // dead-but-open sockets are removed by the heartbeat / handshake timeout
    if (!scopesMatch(entry, c)) continue;
    q.splice(i, 1);
    c.ws.meta.queueEntry = null;
    if (q.length === 0) queues.delete(countryCode);
    createRoom(ws, c.ws);
    return;
  }

  q.push(entry);
  ws.meta.queueEntry = entry;
  send(ws, { type: 'QUEUED' });
}

function roomOf(ws, msg) {
  const roomId = ws.meta.roomId;
  if (!roomId || msg.roomId !== roomId) return null;
  const room = rooms.get(roomId);
  if (!room || msg.roomToken !== room.token) return null;
  if (room.a !== ws && room.b !== ws) return null;
  return { roomId, room, peer: room.a === ws ? room.b : room.a };
}

function isValidJwk(j) {
  return j && typeof j === 'object' && j.kty === 'EC' && j.crv === 'P-256' &&
    typeof j.x === 'string' && typeof j.y === 'string' && j.x.length <= 64 && j.y.length <= 64;
}

function isValidPacket(p, roomId) {
  return p && typeof p === 'object' && p.roomId === roomId && Number.isInteger(p.seq) && p.seq > 0 &&
    typeof p.iv === 'string' && p.iv.length <= 32 && typeof p.ct === 'string' && p.ct.length <= 12000;
}

function allowRate(ws) {
  const m = ws.meta;
  const now = Date.now();
  m.tokens = Math.min(RATE_BURST, m.tokens + ((now - m.lastRefill) / 1000) * RATE_PER_SEC);
  m.lastRefill = now;
  if (m.tokens >= 1) {
    m.tokens -= 1;
    return true;
  }
  m.strikes += 1;
  if (m.strikes === 1 || m.strikes % 50 === 0) send(ws, { type: 'ERROR', code: 'RATE_LIMIT' });
  if (m.strikes > RATE_MAX_STRIKES) ws.close(1008, 'rate limit');
  return false;
}

function handleMessage(ws, raw, isBinary) {
  ws.meta.alive = true;
  if (isBinary) return;
  let msg;
  try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

  if (msg.type === 'PING') {
    send(ws, '{"type":"PONG"}');
    return;
  }
  if (!allowRate(ws)) return;

  switch (msg.type) {
    case 'JOIN_QUEUE':
      joinQueue(ws, msg);
      return;

    case 'LEAVE_ROOM':
    case 'LEAVE_QUEUE':
      removeFromQueue(ws);
      burnRoom(ws);
      return;

    case 'KEY_EXCHANGE': {
      const r = roomOf(ws, msg);
      if (!r || !isValidJwk(msg.pubJwk) || r.room.keyed.has(ws)) return;
      r.room.keyed.add(ws);
      send(r.peer, {
        type: 'KEY_EXCHANGE',
        roomId: r.roomId,
        roomToken: r.room.token,
        pubJwk: { kty: 'EC', crv: 'P-256', x: msg.pubJwk.x, y: msg.pubJwk.y },
        alias: typeof msg.alias === 'string' ? msg.alias.slice(0, 24) : '',
        place: typeof msg.place === 'string' ? msg.place.slice(0, 80) : ''
      });
      if (r.room.keyed.size === 2) {
        r.room.established = true;
        clearTimeout(r.room.timer);
      }
      return;
    }

    case 'CIPHER_PACKET': {
      const r = roomOf(ws, msg);
      if (!r || !r.room.established || !isValidPacket(msg.packet, r.roomId)) return;
      send(r.peer, {
        type: 'CIPHER_PACKET',
        roomId: r.roomId,
        roomToken: r.room.token,
        packet: { roomId: r.roomId, seq: msg.packet.seq, iv: msg.packet.iv, ct: msg.packet.ct }
      });
      return;
    }

    case 'TYPING': {
      const r = roomOf(ws, msg);
      if (!r || !r.room.established) return;
      send(r.peer, { type: 'TYPING', roomId: r.roomId });
      return;
    }

    default:
      return;
  }
}

// -----------------------------------------------------------------------------
// Upgrade / connection handling
// -----------------------------------------------------------------------------
function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // non-browser clients
  let host;
  try { host = new URL(origin).host.toLowerCase(); } catch (_) { return false; }
  if (host === String(req.headers.host || '').toLowerCase()) return true;
  return ALLOWED_ORIGINS.includes(origin.toLowerCase()) || ALLOWED_ORIGINS.includes(host);
}

function rejectUpgrade(socket, code, text) {
  try {
    socket.write('HTTP/1.1 ' + code + ' ' + text + '\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  } catch (_) {}
  socket.destroy();
}

let shuttingDown = false;

server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => {});
  const pathname = (req.url || '').split('?')[0];
  if (pathname !== '/ws') return rejectUpgrade(socket, 404, 'Not Found');
  if (shuttingDown) return rejectUpgrade(socket, 503, 'Service Unavailable');
  if (!originAllowed(req)) return rejectUpgrade(socket, 403, 'Forbidden');
  if (wss.clients.size >= MAX_CLIENTS) return rejectUpgrade(socket, 503, 'Service Unavailable');
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws) => {
  ws.meta = {
    alive: true,
    roomId: null,
    queueEntry: null,
    tokens: RATE_BURST,
    lastRefill: Date.now(),
    strikes: 0
  };

  ws.on('pong', () => { ws.meta.alive = true; });
  ws.on('message', (raw, isBinary) => {
    try {
      handleMessage(ws, raw, isBinary);
    } catch (err) {
      console.error('message handler error:', err && err.message);
    }
  });
  // Without an 'error' listener, a bad frame or an oversized message would crash the whole server
  ws.on('error', () => {});
  ws.on('close', () => {
    removeFromQueue(ws);
    burnRoom(ws);
  });
});

// Heartbeat: drop dead connections (phones that lost network, closed laptops...)
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.meta.alive) {
      ws.terminate();
      continue;
    }
    ws.meta.alive = false;
    try { ws.ping(); } catch (_) {}
  }
}, HEARTBEAT_MS);

// -----------------------------------------------------------------------------
// Lifecycle
// -----------------------------------------------------------------------------
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(signal + ' received — closing connections gracefully');
  clearInterval(heartbeat);
  server.close();
  for (const ws of wss.clients) {
    try { ws.close(1012, 'server restart'); } catch (_) {}
  }
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('uncaughtException', (err) => {
  console.error('uncaughtException:', err);
});
process.on('unhandledRejection', (err) => {
  console.error('unhandledRejection:', err);
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

server.listen(PORT, () => {
  console.log('Tafshan Real-Humans-Only Isolated Server running on port ' + PORT);
});
