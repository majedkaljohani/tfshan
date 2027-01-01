import HTML_PAGE from './index.html';

// =============================================================================
// طفشان — Cloudflare Worker + Durable Objects
// - Durable Object لكل دولة (المطابقة لا تتجاوز حدود الدولة أصلاً) → توزيع الحمل.
// - WebSocket Hibernation API: لا تُحتسب مدة تشغيل أثناء الخمول، والحالة تُحفظ في
//   attachments وتُستعاد بعد الاستيقاظ.
// - PING/PONG يُرد عليه تلقائياً بدون إيقاظ الـ DO.
// =============================================================================

const COUNTRIES = ['SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'EG', 'JO'];
const HANDSHAKE_TIMEOUT_MS = 15000;
const MAX_MESSAGE_CHARS = 16 * 1024;
const RATE_PER_SEC = 10;
const RATE_BURST = 40;
const RATE_MAX_STRIKES = 200;

function randomHex(bytes) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

function isValidJwk(j) {
  return j && typeof j === 'object' && j.kty === 'EC' && j.crv === 'P-256' &&
    typeof j.x === 'string' && typeof j.y === 'string' && j.x.length <= 64 && j.y.length <= 64;
}

function isValidPacket(p, roomId) {
  return p && typeof p === 'object' && p.roomId === roomId && Number.isInteger(p.seq) && p.seq > 0 &&
    typeof p.iv === 'string' && p.iv.length <= 32 && typeof p.ct === 'string' && p.ct.length <= 12000;
}

export class TafshanMatchmaker {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.waiting = [];        // [ws] FIFO
    this.rooms = new Map();   // roomId -> { token, a, b, createdAt }
    this.rate = new Map();    // ws -> { tokens, last, strikes }

    this.state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"PING"}', '{"type":"PONG"}'));

    // Rebuild in-memory state after hibernation from the per-socket attachments
    const pending = [];
    for (const ws of this.state.getWebSockets()) {
      const a = this.att(ws);
      if (a.waiting) pending.push({ ws, at: a.joinedAt || 0 });
      if (a.roomId) {
        let room = this.rooms.get(a.roomId);
        if (!room) {
          room = { token: a.roomToken, a: null, b: null, createdAt: a.roomCreatedAt || Date.now() };
          this.rooms.set(a.roomId, room);
        }
        if (!room.a) room.a = ws; else room.b = ws;
      }
    }
    pending.sort((x, y) => x.at - y.at);
    this.waiting = pending.map(p => p.ws);
    // A room with a single surviving member is dead → notify it
    for (const [roomId, room] of this.rooms) {
      if (!room.a || !room.b) {
        const alive = room.a || room.b;
        this.rooms.delete(roomId);
        if (alive) {
          this.setAtt(alive, { roomId: null, roomToken: null, keyed: false, established: false });
          this.send(alive, { type: 'PEER_LEFT', roomId });
        }
      }
    }
  }

  att(ws) {
    try { return ws.deserializeAttachment() || {}; } catch (_) { return {}; }
  }

  setAtt(ws, patch) {
    const next = Object.assign(this.att(ws), patch);
    try { ws.serializeAttachment(next); } catch (_) {}
    return next;
  }

  send(ws, obj) {
    try {
      ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj));
      return true;
    } catch (_) {
      return false;
    }
  }

  allowRate(ws) {
    const now = Date.now();
    let r = this.rate.get(ws);
    if (!r) {
      r = { tokens: RATE_BURST, last: now, strikes: 0 };
      this.rate.set(ws, r);
    }
    r.tokens = Math.min(RATE_BURST, r.tokens + ((now - r.last) / 1000) * RATE_PER_SEC);
    r.last = now;
    if (r.tokens >= 1) {
      r.tokens -= 1;
      return true;
    }
    r.strikes += 1;
    if (r.strikes === 1 || r.strikes % 50 === 0) this.send(ws, { type: 'ERROR', code: 'RATE_LIMIT' });
    if (r.strikes > RATE_MAX_STRIKES) {
      try { ws.close(1008, 'rate limit'); } catch (_) {}
    }
    return false;
  }

  scopesMatch(p1, p2) {
    if (p1.countryCode !== p2.countryCode) return false;
    if (p1.scope === 'city' && p2.scope === 'city') return p1.city === p2.city;
    return true;
  }

  removeWaiting(ws) {
    const idx = this.waiting.indexOf(ws);
    if (idx !== -1) this.waiting.splice(idx, 1);
    const a = this.att(ws);
    if (a.waiting) this.setAtt(ws, { waiting: false });
  }

  burnRoom(ws, notifyPeer = true) {
    const a = this.att(ws);
    const roomId = a.roomId;
    if (!roomId) return;
    this.setAtt(ws, { roomId: null, roomToken: null, keyed: false, established: false });
    const room = this.rooms.get(roomId);
    if (!room) return;
    this.rooms.delete(roomId);
    const peer = room.a === ws ? room.b : room.a;
    if (peer && this.att(peer).roomId === roomId) {
      this.setAtt(peer, { roomId: null, roomToken: null, keyed: false, established: false });
      if (notifyPeer) this.send(peer, { type: 'PEER_LEFT', roomId });
    }
  }

  async ensureAlarm() {
    const current = await this.state.storage.getAlarm();
    if (current == null) await this.state.storage.setAlarm(Date.now() + HANDSHAKE_TIMEOUT_MS + 500);
  }

  // Sweep rooms whose key exchange never completed
  async alarm() {
    const now = Date.now();
    let pendingLeft = false;
    for (const [roomId, room] of this.rooms) {
      const est = room.a && room.b && this.att(room.a).established && this.att(room.b).established;
      if (est) continue;
      if (now - room.createdAt >= HANDSHAKE_TIMEOUT_MS) {
        this.rooms.delete(roomId);
        for (const side of [room.a, room.b]) {
          if (side && this.att(side).roomId === roomId) {
            this.setAtt(side, { roomId: null, roomToken: null, keyed: false, established: false });
            this.send(side, { type: 'PEER_LEFT', roomId });
          }
        }
      } else {
        pendingLeft = true;
      }
    }
    if (pendingLeft) await this.state.storage.setAlarm(Date.now() + 5000);
  }

  async joinQueue(ws, msg) {
    const countryCode = typeof msg.countryCode === 'string' ? msg.countryCode.toUpperCase() : '';
    if (!COUNTRIES.includes(countryCode)) {
      this.send(ws, { type: 'ERROR', code: 'BAD_COUNTRY' });
      return;
    }
    this.burnRoom(ws);
    this.removeWaiting(ws);
    const entry = {
      scope: msg.scope === 'country' ? 'country' : 'city',
      countryCode,
      city: typeof msg.city === 'string' ? msg.city.slice(0, 40) : ''
    };

    for (let i = 0; i < this.waiting.length; i++) {
      const cws = this.waiting[i];
      if (cws === ws) continue;
      if (cws.readyState !== 1) continue;
      const ca = this.att(cws);
      if (!this.scopesMatch(entry, ca)) continue;

      this.waiting.splice(i, 1);
      const roomId = 'rm_' + randomHex(16);
      const roomToken = randomHex(24);
      const createdAt = Date.now();
      this.rooms.set(roomId, { token: roomToken, a: ws, b: cws, createdAt });
      const roomPatch = { waiting: false, roomId, roomToken, roomCreatedAt: createdAt, keyed: false, established: false };
      this.setAtt(ws, Object.assign({}, entry, roomPatch));
      this.setAtt(cws, roomPatch);
      const payload = JSON.stringify({ type: 'MATCHED', roomId, roomToken });
      this.send(ws, payload);
      this.send(cws, payload);
      await this.ensureAlarm();
      return;
    }

    this.waiting.push(ws);
    this.setAtt(ws, Object.assign({}, entry, { waiting: true, joinedAt: Date.now() }));
    this.send(ws, { type: 'QUEUED' });
  }

  roomOf(ws, msg) {
    const a = this.att(ws);
    const roomId = a.roomId;
    if (!roomId || msg.roomId !== roomId) return null;
    const room = this.rooms.get(roomId);
    if (!room || msg.roomToken !== room.token) return null;
    if (room.a !== ws && room.b !== ws) return null;
    return { roomId, room, peer: room.a === ws ? room.b : room.a, me: a };
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ waiting: false, roomId: null });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== 'string' || message.length > MAX_MESSAGE_CHARS) return;
    let msg;
    try { msg = JSON.parse(message); } catch (_) { return; }
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

    if (msg.type === 'PING') {
      this.send(ws, '{"type":"PONG"}');
      return;
    }
    if (!this.allowRate(ws)) return;

    switch (msg.type) {
      case 'JOIN_QUEUE':
        await this.joinQueue(ws, msg);
        return;

      case 'LEAVE_ROOM':
      case 'LEAVE_QUEUE':
        this.removeWaiting(ws);
        this.burnRoom(ws);
        return;

      case 'KEY_EXCHANGE': {
        const r = this.roomOf(ws, msg);
        if (!r || !isValidJwk(msg.pubJwk) || r.me.keyed) return;
        this.setAtt(ws, { keyed: true });
        this.send(r.peer, {
          type: 'KEY_EXCHANGE',
          roomId: r.roomId,
          roomToken: r.room.token,
          pubJwk: { kty: 'EC', crv: 'P-256', x: msg.pubJwk.x, y: msg.pubJwk.y },
          alias: typeof msg.alias === 'string' ? msg.alias.slice(0, 24) : '',
          place: typeof msg.place === 'string' ? msg.place.slice(0, 80) : ''
        });
        if (this.att(r.peer).keyed) {
          this.setAtt(ws, { established: true });
          this.setAtt(r.peer, { established: true });
        }
        return;
      }

      case 'CIPHER_PACKET': {
        const r = this.roomOf(ws, msg);
        if (!r || !r.me.established || !isValidPacket(msg.packet, r.roomId)) return;
        this.send(r.peer, {
          type: 'CIPHER_PACKET',
          roomId: r.roomId,
          roomToken: r.room.token,
          packet: { roomId: r.roomId, seq: msg.packet.seq, iv: msg.packet.iv, ct: msg.packet.ct }
        });
        return;
      }

      case 'TYPING': {
        const r = this.roomOf(ws, msg);
        if (!r || !r.me.established) return;
        this.send(r.peer, { type: 'TYPING', roomId: r.roomId });
        return;
      }

      default:
        return;
    }
  }

  cleanup(ws) {
    this.removeWaiting(ws);
    this.burnRoom(ws);
    this.rate.delete(ws);
  }

  async webSocketClose(ws, code) {
    this.cleanup(ws);
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch (_) {}
  }

  async webSocketError(ws) {
    this.cleanup(ws);
  }
}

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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, service: 'tafshan' }), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      });
    }

    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected WebSocket', { status: 426 });
      }
      const origin = request.headers.get('Origin');
      if (origin) {
        let originHost = '';
        try { originHost = new URL(origin).host; } catch (_) {}
        if (originHost !== url.host) return new Response('Forbidden', { status: 403 });
      }
      const cc = (url.searchParams.get('cc') || 'SA').toUpperCase();
      if (!COUNTRIES.includes(cc)) return new Response('Bad country', { status: 400 });
      // One hub per country: matching never crosses countries, so this shards the load safely
      const id = env.TAFSHAN_HUB.idFromName('tafshan-hub-' + cc);
      return env.TAFSHAN_HUB.get(id).fetch(request);
    }

    if (url.pathname === '/favicon.ico') return new Response(null, { status: 204 });

    return new Response(HTML_PAGE, {
      headers: Object.assign({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }, SECURITY_HEADERS)
    });
  }
};
