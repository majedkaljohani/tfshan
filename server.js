const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const INDEX_HTML = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true }));
  }
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(INDEX_HTML);
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

// Waiting pool & strictly locked 2-peer rooms (in RAM only — zero logs, zero DB)
const waitingPeers = [];
const activeRooms = new Map(); // roomId -> { roomToken, a: ws, b: ws }

function scopesMatch(p1, p2) {
  if (p1.countryCode !== p2.countryCode) return false;
  if (p1.scope === 'city' && p2.scope === 'city') return p1.city === p2.city;
  return true;
}

function removeFromWaiting(ws) {
  const idx = waitingPeers.findIndex(item => item.ws === ws);
  if (idx !== -1) waitingPeers.splice(idx, 1);
}

function burnRoom(ws) {
  const roomId = ws._roomId;
  if (!roomId) return;
  const room = activeRooms.get(roomId);
  activeRooms.delete(roomId);
  ws._roomId = null;
  ws._roomToken = null;
  if (!room) return;
  const peer = room.a === ws ? room.b : room.a;
  if (peer) {
    peer._roomId = null;
    peer._roomToken = null;
    if (peer.readyState === 1) {
      peer.send(JSON.stringify({ type: 'PEER_LEFT', roomId }));
    }
  }
}

wss.on('connection', (ws) => {
  ws._id = crypto.randomBytes(12).toString('hex');
  ws._roomId = null;
  ws._roomToken = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'JOIN_QUEUE') {
      burnRoom(ws);
      removeFromWaiting(ws);
      const entry = {
        ws,
        scope: msg.scope === 'country' ? 'country' : 'city',
        countryCode: String(msg.countryCode || 'SA').slice(0, 4),
        city: String(msg.city || 'الرياض').slice(0, 40)
      };

      const matchIdx = waitingPeers.findIndex(candidate => candidate.ws.readyState === 1 && scopesMatch(entry, candidate));
      if (matchIdx !== -1) {
        const partner = waitingPeers.splice(matchIdx, 1)[0].ws;
        const roomId = 'rm_' + crypto.randomBytes(16).toString('hex');
        const roomToken = crypto.randomBytes(24).toString('hex');

        // Hard 2-socket lock: nobody else can ever join or inject into this roomId
        activeRooms.set(roomId, { roomToken, a: ws, b: partner });
        ws._roomId = roomId;
        ws._roomToken = roomToken;
        partner._roomId = roomId;
        partner._roomToken = roomToken;

        const payload = JSON.stringify({ type: 'MATCHED', roomId, roomToken });
        ws.send(payload);
        partner.send(payload);
      } else {
        waitingPeers.push(entry);
      }
      return;
    }

    if (msg.type === 'LEAVE_ROOM') {
      removeFromWaiting(ws);
      burnRoom(ws);
      return;
    }

    // Strict Isolation Verification: verify socket membership + roomId + roomToken
    if (msg.type === 'KEY_EXCHANGE' || msg.type === 'CIPHER_PACKET' || msg.type === 'TYPING') {
      const roomId = ws._roomId;
      if (!roomId || msg.roomId !== roomId) return;
      const room = activeRooms.get(roomId);
      if (!room || msg.roomToken !== room.roomToken) return;
      if (room.a !== ws && room.b !== ws) return;

      const target = room.a === ws ? room.b : room.a;
      if (target && target.readyState === 1 && target._roomId === roomId) {
        target.send(JSON.stringify(msg));
      }
    }
  });

  ws.on('close', () => {
    removeFromWaiting(ws);
    burnRoom(ws);
  });
});

server.listen(PORT, () => {
  console.log('Tafshan Zero-Knowledge Isolated Server running on port ' + PORT);
});
