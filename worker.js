import HTML_PAGE from './index.html';

export class TafshanMatchmaker {
  constructor(state) {
    this.state = state;
    this.waiting = [];
    this.rooms = new Map();
  }

  scopesMatch(p1, p2) {
    if (p1.countryCode !== p2.countryCode) return false;
    if (p1.scope === 'city' && p2.scope === 'city') return p1.city === p2.city;
    return true;
  }

  removeWaiting(ws) {
    const idx = this.waiting.findIndex(x => x.ws === ws);
    if (idx !== -1) this.waiting.splice(idx, 1);
  }

  burnRoom(ws) {
    const roomId = ws._roomId;
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    this.rooms.delete(roomId);
    ws._roomId = null;
    ws._roomToken = null;
    if (!room) return;
    const peer = room.a === ws ? room.b : room.a;
    if (peer) {
      peer._roomId = null;
      peer._roomToken = null;
      try { peer.send(JSON.stringify({ type: 'PEER_LEFT', roomId })); } catch (_) {}
    }
  }

  randomHex(bytes) {
    const arr = new Uint8Array(bytes);
    crypto.getRandomValues(arr);
    return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
  }

  async fetch(request) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    server._roomId = null;
    server._roomToken = null;

    server.addEventListener('message', (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch (_) { return; }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'JOIN_QUEUE') {
        this.burnRoom(server);
        this.removeWaiting(server);
        const entry = {
          ws: server,
          scope: msg.scope === 'country' ? 'country' : 'city',
          countryCode: String(msg.countryCode || 'SA').slice(0, 4),
          city: String(msg.city || 'الرياض').slice(0, 40)
        };
        const idx = this.waiting.findIndex(c => this.scopesMatch(entry, c));
        if (idx !== -1) {
          const partner = this.waiting.splice(idx, 1)[0].ws;
          const roomId = 'rm_' + this.randomHex(16);
          const roomToken = this.randomHex(24);
          this.rooms.set(roomId, { roomToken, a: server, b: partner });
          server._roomId = roomId;
          server._roomToken = roomToken;
          partner._roomId = roomId;
          partner._roomToken = roomToken;
          const payload = JSON.stringify({ type: 'MATCHED', roomId, roomToken });
          server.send(payload);
          partner.send(payload);
        } else {
          this.waiting.push(entry);
        }
        return;
      }

      if (msg.type === 'LEAVE_ROOM') {
        this.removeWaiting(server);
        this.burnRoom(server);
        return;
      }

      if (msg.type === 'KEY_EXCHANGE' || msg.type === 'CIPHER_PACKET' || msg.type === 'TYPING') {
        const roomId = server._roomId;
        if (!roomId || msg.roomId !== roomId) return;
        const room = this.rooms.get(roomId);
        if (!room || msg.roomToken !== room.roomToken) return;
        if (room.a !== server && room.b !== server) return;
        const target = room.a === server ? room.b : room.a;
        if (target && target._roomId === roomId) {
          try { target.send(JSON.stringify(msg)); } catch (_) {}
        }
      }
    });

    const cleanup = () => {
      this.removeWaiting(server);
      this.burnRoom(server);
    };
    server.addEventListener('close', cleanup);
    server.addEventListener('error', cleanup);

    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected WebSocket', { status: 426 });
      }
      const id = env.TAFSHAN_HUB.idFromName('global-hub-v1');
      const stub = env.TAFSHAN_HUB.get(id);
      return stub.fetch(request);
    }
    return new Response(HTML_PAGE, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    });
  }
};
