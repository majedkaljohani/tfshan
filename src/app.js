(function () {
  'use strict';

  // ===========================================================================
  // طفشان — عميل اللعبة (ملف واحد يعمل في كل طرق النشر)
  //  • وضع الخادم  (server): عند وجود خادم طفشان على نفس الرابط (Render / Node / Cloudflare)
  //  • وضع P2P     (p2p)   : عند النشر كملف ثابت فقط (Netlify Drop) عبر PeerJS + WebRTC
  // يتم تحديد الوضع مرة واحدة ولا يُخلط بين الوضعين أبداً، حتى لا ينقسم اللاعبون.
  // ===========================================================================

  const GEO_DATA = {
    SA: {
      name: 'السعودية',
      cities: [
        { name: 'الرياض', slug: 'riyadh' },
        { name: 'جدة', slug: 'jeddah' },
        { name: 'الدمام', slug: 'dammam' },
        { name: 'الخبر', slug: 'khobar' },
        { name: 'مكة المكرمة', slug: 'makkah' },
        { name: 'المدينة المنورة', slug: 'madinah' },
        { name: 'أبها', slug: 'abha' },
        { name: 'بريدة', slug: 'buraidah' },
        { name: 'تبوك', slug: 'tabuk' },
        { name: 'حائل', slug: 'hail' },
        { name: 'الطائف', slug: 'taif' },
        { name: 'جازان', slug: 'jazan' }
      ]
    },
    AE: {
      name: 'الإمارات',
      cities: [
        { name: 'دبي', slug: 'dubai' },
        { name: 'أبوظبي', slug: 'abudhabi' },
        { name: 'الشارقة', slug: 'sharjah' },
        { name: 'العين', slug: 'alain' },
        { name: 'عجمان', slug: 'ajman' },
        { name: 'رأس الخيمة', slug: 'rak' }
      ]
    },
    KW: {
      name: 'الكويت',
      cities: [
        { name: 'مدينة الكويت', slug: 'kuwaitcity' },
        { name: 'حولي', slug: 'hawalli' },
        { name: 'السالمية', slug: 'salmiya' },
        { name: 'الفروانية', slug: 'farwaniya' },
        { name: 'الأحمدي', slug: 'ahmadi' },
        { name: 'الجهراء', slug: 'jahra' }
      ]
    },
    QA: {
      name: 'قطر',
      cities: [
        { name: 'الدوحة', slug: 'doha' },
        { name: 'لوسيل', slug: 'lusail' },
        { name: 'الريان', slug: 'rayyan' },
        { name: 'الوكرة', slug: 'wakrah' },
        { name: 'الخور', slug: 'khor' }
      ]
    },
    BH: {
      name: 'البحرين',
      cities: [
        { name: 'المنامة', slug: 'manama' },
        { name: 'المحرق', slug: 'muharraq' },
        { name: 'الرفاع', slug: 'riffa' },
        { name: 'مدينة عيسى', slug: 'isatown' }
      ]
    },
    OM: {
      name: 'عُمان',
      cities: [
        { name: 'مسقط', slug: 'muscat' },
        { name: 'صلالة', slug: 'salalah' },
        { name: 'صحار', slug: 'sohar' },
        { name: 'نزوى', slug: 'nizwa' }
      ]
    },
    EG: {
      name: 'مصر',
      cities: [
        { name: 'القاهرة', slug: 'cairo' },
        { name: 'الإسكندرية', slug: 'alexandria' },
        { name: 'الجيزة', slug: 'giza' },
        { name: 'المنصورة', slug: 'mansoura' },
        { name: 'طنطا', slug: 'tanta' }
      ]
    },
    JO: {
      name: 'الأردن',
      cities: [
        { name: 'عمّان', slug: 'amman' },
        { name: 'إربد', slug: 'irbid' },
        { name: 'الزرقاء', slug: 'zarqa' },
        { name: 'العقبة', slug: 'aqaba' }
      ]
    }
  };

  const ICEBREAKERS = [
    'لو معك تذكرة سفر مفتوحة الحين بدون تخطيط، أي مدينة تطير لها فوراً؟ ✈️',
    'وش أكثر مكان في مدينتك يروّق المزاج آخر الليل؟ 🌙',
    'قهوة سوداء ولا شاي مخدّر في هالوقت؟ ☕',
    'وش الشيء اللي الكل يمدحه وتشوفه عادي جداً؟ 👀',
    'لو تقدر تتقن مهارة وحدة في غمضة عين، وش تختار؟ ⚡',
    'أغرب موقف عفوي صار لك هالأسبوع؟ 😄'
  ];

  const WOULD_YOU_RATHER = [
    { q: 'لو خيروك: شتاء طول السنة 🌧️ ولا صيف مع إجازة مفتوحة 🏖️؟', a: 'شتاء طول السنة 🌧️', b: 'صيف وإجازة مفتوحة 🏖️' },
    { q: 'لو خيروك: تسهر لحالك بهدوء 🌌 ولا جمعة عفوية بدون ترتيب 🔥؟', a: 'سهرة هدوء 🌌', b: 'جمعة عفوية 🔥' },
    { q: 'لو خيروك: تسافر بدون جوال أسبوع 📵 ولا تقعد بالبيت شهر مع كل شيء متوفر 🎮؟', a: 'سفر بدون جوال 📵', b: 'بالبيت شهر كامل 🎮' },
    { q: 'لو خيروك: تعرف وش يفكرون الناس فيك 🧠 ولا تختفي متى ما بغيت 👻؟', a: 'أعرف تفكيرهم 🧠', b: 'أختفي متى ما بغيت 👻' }
  ];

  // لإضافة خادم TURN (يحسّن نجاح اتصال P2P على شبكات الجوال) عرّف قبل هذا السكربت:
  // window.TAFSHAN_TURN_SERVERS = [{ urls: 'turn:...', username: '...', credential: '...' }];
  const PEER_ICE_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ].concat(Array.isArray(window.TAFSHAN_TURN_SERVERS) ? window.TAFSHAN_TURN_SERVERS : [])
  };

  const PEERJS_SOURCES = [
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'
  ];

  // Timings
  const WS_RECONNECT_BASE_MS = 500;
  const WS_RECONNECT_MAX_MS = 8000;
  const WS_HEARTBEAT_MS = 20000;
  const WS_PONG_GRACE_MS = 15000;
  const HANDSHAKE_TIMEOUT_MS = 12000;
  const TYPING_THROTTLE_MS = 1500;
  const P2P_HANDSHAKE_TIMEOUT_MS = 15000;
  const P2P_KNOCK_TIMEOUT_MS = 3500;
  const P2P_ROTATE_MIN_MS = 6000;
  const P2P_ROTATE_JITTER_MS = 4000;
  const P2P_SEATS_PER_QUEUE = 4;
  const MAX_TEXT_LEN = 500;

  // Application State — 100% Real Humans Only (Zero Bots / Zero Simulated Replies)
  const state = {
    mode: 'unknown', // 'unknown' | 'server' | 'p2p'
    soundEnabled: true,
    audioCtx: null,
    scope: 'city',
    countryCode: 'SA',
    city: 'الرياض',
    citySlug: 'riyadh',
    status: 'lobby', // 'lobby' | 'matching' | 'chat'
    sessionNonce: 0,
    myAlias: '',
    peerAlias: '',
    peerPlace: '',
    roomId: null,
    pairToken: null,
    transportMode: 'none', // 'none' | 'live_ws' | 'webrtc'
    myKeyPair: null,
    sharedAesKey: null,
    keyFingerprint: '—',
    seqOut: 0,
    seqInMax: -1,
    blockedCrossTalkCount: 0,
    lastCiphertextPreview: 'لم تُرسل رسائل في هذه الجلسة بعد.',
    waitClockInterval: null,
    waitStartedAt: 0,
    handshakeTimer: null,
    activePollId: null,
    peerDisconnected: false,
    lastTypingSentAt: 0
  };

  // DOM Elements
  const $ = (id) => document.getElementById(id);
  const el = {
    viewLobby: $('viewLobby'),
    viewMatching: $('viewMatching'),
    viewChat: $('viewChat'),
    selectCountry: $('selectCountry'),
    selectCity: $('selectCity'),
    citySelectWrapper: $('citySelectWrapper'),
    btnScopeCity: $('btnScopeCity'),
    btnScopeCountry: $('btnScopeCountry'),
    scopeSummaryText: $('scopeSummaryText'),
    btnStartTafshan: $('btnStartTafshan'),
    btnCancelMatching: $('btnCancelMatching'),
    btnExpandScopeNow: $('btnExpandScopeNow'),
    matchingTimerLabel: $('matchingTimerLabel'),
    matchingTitle: $('matchingTitle'),
    matchingSubtitle: $('matchingSubtitle'),
    stepKeyStatus: $('stepKeyStatus'),
    stepRoomLockStatus: $('stepRoomLockStatus'),
    previewHintCard: $('previewHintCard'),
    peerAvatarBadge: $('peerAvatarBadge'),
    peerOnlineDot: $('peerOnlineDot'),
    peerAliasLabel: $('peerAliasLabel'),
    peerPlaceBadge: $('peerPlaceBadge'),
    roomFingerprintShort: $('roomFingerprintShort'),
    transportBadge: $('transportBadge'),
    messagesContainer: $('messagesContainer'),
    typingIndicator: $('typingIndicator'),
    chatForm: $('chatForm'),
    chatInput: $('chatInput'),
    btnNextPeer: $('btnNextPeer'),
    btnEndChat: $('btnEndChat'),
    btnIcebreaker: $('btnIcebreaker'),
    btnWouldYouRather: $('btnWouldYouRather'),
    btnVerifyShield: $('btnVerifyShield'),
    btnRoomCipherInfo: $('btnRoomCipherInfo'),
    btnOpenSecurity: $('btnOpenSecurity'),
    modalSecurity: $('modalSecurity'),
    btnCloseSecurity: $('btnCloseSecurity'),
    btnDoneSecurity: $('btnDoneSecurity'),
    btnSimulateIntrusion: $('btnSimulateIntrusion'),
    statBlockedCrossTalk: $('statBlockedCrossTalk'),
    statRoomId: $('statRoomId'),
    statKeyFingerprint: $('statKeyFingerprint'),
    statLastCiphertext: $('statLastCiphertext'),
    btnOpenDeploy: $('btnOpenDeploy'),
    modalDeploy: $('modalDeploy'),
    btnCloseDeploy: $('btnCloseDeploy'),
    btnDoneDeploy: $('btnDoneDeploy'),
    btnCopyWrangler: $('btnCopyWrangler'),
    cmdWrangler: $('cmdWrangler'),
    btnToggleSound: $('btnToggleSound'),
    iconSound: $('iconSound'),
    toastBox: $('toastBox')
  };

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------
  function randomHex(byteLen) {
    const arr = new Uint8Array(byteLen);
    crypto.getRandomValues(arr);
    return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
  }

  function cleanText(v, max) {
    return typeof v === 'string' ? v.slice(0, max) : '';
  }

  function jitter(base, spread) {
    return base + Math.floor(Math.random() * spread);
  }

  function bufToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function base64ToBuf(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }

  function myPlaceText() {
    return state.city + ' • ' + GEO_DATA[state.countryCode].name;
  }

  function renderIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      try { window.lucide.createIcons(); } catch (_) {}
    }
  }

  // ---------------------------------------------------------------------------
  // Cryptography (Web Crypto API)
  // ---------------------------------------------------------------------------
  async function generateEphemeralECDH() {
    return crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  }

  async function exportPubJwk(publicKey) {
    const jwk = await crypto.subtle.exportKey('jwk', publicKey);
    return { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y };
  }

  async function importPubJwk(jwk) {
    if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || typeof jwk.x !== 'string' || typeof jwk.y !== 'string') {
      throw new Error('BAD_JWK');
    }
    return crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
  }

  async function deriveRoomAesKey(privateKey, peerPublicKey, roomId) {
    const sharedBits = await crypto.subtle.deriveBits({ name: 'ECDH', public: peerPublicKey }, privateKey, 256);
    const roomBytes = new TextEncoder().encode('TAFSHAN_ROOM_LOCK:' + roomId);
    const combined = new Uint8Array(sharedBits.byteLength + roomBytes.byteLength);
    combined.set(new Uint8Array(sharedBits), 0);
    combined.set(roomBytes, sharedBits.byteLength);

    const digest = await crypto.subtle.digest('SHA-256', combined);
    const fpHash = await crypto.subtle.digest('SHA-256', digest);
    const fpBytes = new Uint8Array(fpHash).slice(0, 6);
    const fingerprint = Array.from(fpBytes, b => b.toString(16).padStart(2, '0').toUpperCase()).join(':');

    const aesKey = await crypto.subtle.importKey('raw', digest, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { aesKey, fingerprint };
  }

  async function encryptRoomPayload(aesKey, roomId, seq, payloadObj) {
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const enc = new TextEncoder();
    const aad = enc.encode(roomId + '|' + String(seq));
    const plaintext = enc.encode(JSON.stringify(payloadObj));
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, aesKey, plaintext);
    return { roomId, seq, iv: bufToBase64(iv.buffer), ct: bufToBase64(cipherBuf) };
  }

  async function decryptRoomPayload(aesKey, expectedRoomId, packet) {
    if (!packet || packet.roomId !== expectedRoomId || !Number.isInteger(packet.seq) ||
        typeof packet.iv !== 'string' || typeof packet.ct !== 'string') {
      throw new Error('BAD_PACKET');
    }
    const aad = new TextEncoder().encode(expectedRoomId + '|' + String(packet.seq));
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(base64ToBuf(packet.iv)), additionalData: aad },
      aesKey,
      base64ToBuf(packet.ct)
    );
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }

  // ---------------------------------------------------------------------------
  // Sound & toast
  // ---------------------------------------------------------------------------
  function playTone(kind) {
    if (!state.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!state.audioCtx) state.audioCtx = new AudioCtx();
      if (state.audioCtx.state === 'suspended') state.audioCtx.resume();

      const now = state.audioCtx.currentTime;
      const osc = state.audioCtx.createOscillator();
      const gain = state.audioCtx.createGain();
      osc.connect(gain);
      gain.connect(state.audioCtx.destination);

      if (kind === 'search') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.14);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.16);
      } else if (kind === 'match') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.08);
        osc.frequency.setValueAtTime(783.99, now + 0.16);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        osc.start(now);
        osc.stop(now + 0.32);
      } else if (kind === 'msg') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(740, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
        gain.gain.setValueAtTime(0.045, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.09);
      } else if (kind === 'block') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.linearRampToValueAtTime(150, now + 0.18);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
      }
    } catch (_) {}
  }

  let toastTimeout = null;
  function showToast(msg) {
    el.toastBox.textContent = msg;
    el.toastBox.classList.remove('opacity-0', 'translate-y-2');
    el.toastBox.classList.add('opacity-100', 'translate-y-0');
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      el.toastBox.classList.add('opacity-0', 'translate-y-2');
      el.toastBox.classList.remove('opacity-100', 'translate-y-0');
    }, 2800);
  }

  function setMatchStatus(text) {
    el.stepRoomLockStatus.textContent = text;
  }

  // ---------------------------------------------------------------------------
  // Lobby UI
  // ---------------------------------------------------------------------------
  function populateCountries() {
    el.selectCountry.innerHTML = '';
    Object.keys(GEO_DATA).forEach(code => {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = GEO_DATA[code].name;
      if (code === state.countryCode) opt.selected = true;
      el.selectCountry.appendChild(opt);
    });
    populateCities();
  }

  function populateCities() {
    const cities = GEO_DATA[state.countryCode].cities;
    el.selectCity.innerHTML = '';
    let found = cities.find(c => c.name === state.city);
    if (!found) {
      found = cities[0];
      state.city = found.name;
    }
    state.citySlug = found.slug;
    cities.forEach(cityObj => {
      const opt = document.createElement('option');
      opt.value = cityObj.name;
      opt.dataset.slug = cityObj.slug;
      opt.textContent = cityObj.name;
      if (cityObj.name === state.city) opt.selected = true;
      el.selectCity.appendChild(opt);
    });
    updateScopeUI();
  }

  function updateScopeUI() {
    const countryName = GEO_DATA[state.countryCode].name;
    if (state.scope === 'city') {
      el.btnScopeCity.className = 'px-3 py-1 rounded-lg text-xs font-bold transition bg-emerald-500 text-slate-950';
      el.btnScopeCountry.className = 'px-3 py-1 rounded-lg text-xs font-bold transition text-slate-400 hover:text-white';
      el.citySelectWrapper.classList.remove('opacity-40', 'pointer-events-none');
      el.scopeSummaryText.textContent = 'المطابقة الحالية: المتاحون في ' + state.city + '، ' + countryName;
    } else {
      el.btnScopeCountry.className = 'px-3 py-1 rounded-lg text-xs font-bold transition bg-emerald-500 text-slate-950';
      el.btnScopeCity.className = 'px-3 py-1 rounded-lg text-xs font-bold transition text-slate-400 hover:text-white';
      el.citySelectWrapper.classList.add('opacity-40', 'pointer-events-none');
      el.scopeSummaryText.textContent = 'المطابقة الحالية: المتاحون في كل ' + countryName;
    }
  }

  function switchView(viewName) {
    state.status = viewName;
    el.viewLobby.classList.toggle('hidden', viewName !== 'lobby');
    el.viewLobby.classList.toggle('flex', viewName === 'lobby');
    el.viewMatching.classList.toggle('hidden', viewName !== 'matching');
    el.viewMatching.classList.toggle('flex', viewName === 'matching');
    el.viewChat.classList.toggle('hidden', viewName !== 'chat');
    el.viewChat.classList.toggle('flex', viewName === 'chat');
    updateSecurityInspector();
  }

  // ---------------------------------------------------------------------------
  // Transport mode detection (server vs p2p) — decided once, never mixed
  // ---------------------------------------------------------------------------
  let detectInFlight = null;
  function detectMode() {
    if (state.mode === 'server') return Promise.resolve('server');
    if (location.protocol !== 'http:' && location.protocol !== 'https:') {
      state.mode = 'p2p';
      return Promise.resolve('p2p');
    }
    if (detectInFlight) return detectInFlight;
    detectInFlight = (async () => {
      let isServer = false;
      try {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const t = setTimeout(() => { if (ctrl) ctrl.abort(); }, 5000);
        const res = await fetch('/health', { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
        clearTimeout(t);
        if (res.ok) {
          const j = await res.json().catch(() => null);
          isServer = !!(j && j.service === 'tafshan');
        }
      } catch (_) {}
      if (isServer) {
        state.mode = 'server';
        connectDedicatedWs();
      } else if (state.mode !== 'server') {
        state.mode = 'p2p';
      }
      detectInFlight = null;
      return state.mode;
    })();
    return detectInFlight;
  }

  // ---------------------------------------------------------------------------
  // SERVER MODE — WebSocket connection manager (auto-reconnect + heartbeat)
  // ---------------------------------------------------------------------------
  let liveWs = null;
  let wsCountry = null;
  let wsReconnectAttempts = 0;
  let wsReconnectTimer = null;
  let wsHeartbeatTimer = null;
  let wsLastMsgAt = 0;
  let wsPingSentAt = 0;
  let inboundChain = Promise.resolve();
  let outboundChain = Promise.resolve();

  function wsIsOpen() {
    return !!liveWs && liveWs.readyState === 1;
  }

  function wsSend(obj) {
    if (!wsIsOpen()) return false;
    try {
      liveWs.send(JSON.stringify(obj));
      return true;
    } catch (_) {
      return false;
    }
  }

  function connectDedicatedWs() {
    if (state.mode !== 'server') return;
    if (wsReconnectTimer) {
      clearTimeout(wsReconnectTimer);
      wsReconnectTimer = null;
    }
    if (liveWs && (liveWs.readyState === 0 || liveWs.readyState === 1) && wsCountry === state.countryCode) return;
    if (liveWs) dropSocket();

    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const cc = state.countryCode;
    let ws;
    try {
      ws = new WebSocket(proto + '//' + location.host + '/ws?cc=' + encodeURIComponent(cc));
    } catch (_) {
      scheduleReconnect();
      return;
    }
    liveWs = ws;
    wsCountry = cc;

    ws.onopen = () => {
      if (ws !== liveWs) return;
      wsReconnectAttempts = 0;
      wsLastMsgAt = Date.now();
      wsPingSentAt = 0;
      startHeartbeat();
      if (state.status === 'matching' && !state.roomId && state.myKeyPair) sendJoinQueue();
    };
    ws.onmessage = (ev) => {
      if (ws !== liveWs) return;
      wsLastMsgAt = Date.now();
      if (typeof ev.data !== 'string') return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (!msg || typeof msg.type !== 'string') return;
      // Process strictly in order (key exchange must finish before the first encrypted packet)
      inboundChain = inboundChain.then(() => handleServerMessage(msg)).catch(() => {});
    };
    ws.onclose = () => {
      if (ws !== liveWs) return;
      handleSocketLost();
    };
    ws.onerror = () => {};
  }

  function dropSocket() {
    const ws = liveWs;
    liveWs = null;
    wsCountry = null;
    stopHeartbeat();
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      try { ws.close(); } catch (_) {}
    }
  }

  function handleSocketLost() {
    dropSocket();
    if (state.status === 'chat' && state.transportMode === 'live_ws' && !state.peerDisconnected) {
      markPeerDisconnected('انقطع اتصالك بالخادم فانتهت المحادثة وتم إتلاف مفاتيحها. اضغط (شخص ثاني) للبحث من جديد.');
    } else if (state.status === 'matching') {
      resetPendingRoom();
      setMatchStatus('انقطع الاتصال — جاري إعادة الاتصال تلقائياً...');
    }
    scheduleReconnect();
  }

  function scheduleReconnect() {
    if (wsReconnectTimer || state.mode !== 'server') return;
    const base = Math.min(WS_RECONNECT_MAX_MS, WS_RECONNECT_BASE_MS * Math.pow(2, wsReconnectAttempts));
    const delay = Math.round(base * (0.7 + Math.random() * 0.6));
    wsReconnectAttempts += 1;
    wsReconnectTimer = setTimeout(() => {
      wsReconnectTimer = null;
      connectDedicatedWs();
    }, delay);
  }

  function reconnectNow() {
    if (state.mode !== 'server') return;
    wsReconnectAttempts = 0;
    if (!liveWs || liveWs.readyState > 1) connectDedicatedWs();
  }

  function startHeartbeat() {
    stopHeartbeat();
    wsHeartbeatTimer = setInterval(() => {
      if (!wsIsOpen()) return;
      const now = Date.now();
      // Dead if a PING got no reply at all (timer throttling in background tabs is tolerated)
      if (wsPingSentAt && wsLastMsgAt < wsPingSentAt && now - wsPingSentAt > WS_PONG_GRACE_MS) {
        handleSocketLost();
        return;
      }
      wsPingSentAt = now;
      wsSend({ type: 'PING' });
    }, WS_HEARTBEAT_MS);
  }

  function stopHeartbeat() {
    if (wsHeartbeatTimer) {
      clearInterval(wsHeartbeatTimer);
      wsHeartbeatTimer = null;
    }
  }

  function sendJoinQueue() {
    if (state.mode !== 'server' || state.status !== 'matching' || !state.myKeyPair) return;
    if (wsIsOpen() && wsCountry === state.countryCode) {
      wsSend({ type: 'JOIN_QUEUE', scope: state.scope, countryCode: state.countryCode, city: state.city });
      setMatchStatus('متصل بالخادم — بانتظار شخص حقيقي...');
    } else {
      setMatchStatus('جاري الاتصال بالخادم...');
      if (wsCountry !== state.countryCode) dropSocket();
      wsReconnectAttempts = 0;
      connectDedicatedWs(); // JOIN_QUEUE is sent from onopen
    }
  }

  function clearHandshakeTimer() {
    if (state.handshakeTimer) {
      clearTimeout(state.handshakeTimer);
      state.handshakeTimer = null;
    }
  }

  function resetPendingRoom() {
    clearHandshakeTimer();
    state.roomId = null;
    state.pairToken = null;
    state.sharedAesKey = null;
    state.transportMode = 'none';
  }

  // Burn the pending (not yet started) room and go back into the queue
  function requeue(note) {
    resetPendingRoom();
    setMatchStatus(note);
    sendJoinQueue(); // the server burns the old room on JOIN_QUEUE and notifies the partner
  }

  async function handleServerMessage(msg) {
    switch (msg.type) {
      case 'PONG':
      case 'HELLO':
        return;
      case 'QUEUED':
        if (state.status === 'matching' && !state.roomId) {
          const placeText = state.scope === 'city' ? state.city : GEO_DATA[state.countryCode].name;
          setMatchStatus('في الطابور (' + placeText + ') — بانتظار شخص حقيقي...');
        }
        return;
      case 'MATCHED':
        return onServerMatched(msg);
      case 'KEY_EXCHANGE':
        return onServerPeerKey(msg);
      case 'CIPHER_PACKET':
        if (state.transportMode !== 'live_ws') return;
        if (msg.roomToken !== state.pairToken) {
          noteBlocked();
          return;
        }
        return processIncomingCipher(msg.packet);
      case 'TYPING':
        if (state.status === 'chat' && state.transportMode === 'live_ws' && !state.peerDisconnected && msg.roomId === state.roomId) {
          showPeerTyping(true);
        }
        return;
      case 'PEER_LEFT':
        if (!state.roomId || msg.roomId !== state.roomId) return;
        if (state.status === 'matching') {
          requeue('الطرف الآخر انسحب قبل بدء المحادثة — نبحث عن شخص آخر...');
        } else if (state.status === 'chat') {
          markPeerDisconnected();
        }
        return;
      case 'ERROR':
        if (msg.code === 'RATE_LIMIT') showToast('أبطئ قليلاً — رسائل كثيرة خلال وقت قصير');
        return;
      default:
        return;
    }
  }

  async function onServerMatched(msg) {
    if (typeof msg.roomId !== 'string' || typeof msg.roomToken !== 'string') return;
    if (state.status !== 'matching' || !state.myKeyPair) {
      // Not looking any more → release the partner immediately (no ghost matches)
      wsSend({ type: 'LEAVE_ROOM', roomId: msg.roomId, roomToken: msg.roomToken });
      return;
    }
    const nonce = state.sessionNonce;
    clearHandshakeTimer();
    state.roomId = msg.roomId;
    state.pairToken = msg.roomToken;
    state.sharedAesKey = null;
    state.transportMode = 'live_ws';
    setMatchStatus('تم العثور على شخص — جاري تبادل المفاتيح المشفرة...');

    const myPubJwk = await exportPubJwk(state.myKeyPair.publicKey);
    if (nonce !== state.sessionNonce || state.roomId !== msg.roomId) return;
    wsSend({
      type: 'KEY_EXCHANGE',
      roomId: state.roomId,
      roomToken: state.pairToken,
      pubJwk: myPubJwk,
      alias: state.myAlias,
      place: myPlaceText()
    });
    const roomId = msg.roomId;
    state.handshakeTimer = setTimeout(() => {
      if (nonce === state.sessionNonce && state.status === 'matching' && state.roomId === roomId) {
        requeue('لم يكتمل الاتصال بالطرف الآخر — نبحث عن شخص آخر...');
      }
    }, HANDSHAKE_TIMEOUT_MS);
  }

  async function onServerPeerKey(msg) {
    if (state.status !== 'matching' || state.transportMode !== 'live_ws' || !state.roomId ||
        msg.roomId !== state.roomId || state.sharedAesKey || !state.myKeyPair) return;
    const nonce = state.sessionNonce;
    const roomId = state.roomId;
    let derived;
    try {
      const peerPub = await importPubJwk(msg.pubJwk);
      derived = await deriveRoomAesKey(state.myKeyPair.privateKey, peerPub, roomId);
    } catch (_) {
      if (nonce === state.sessionNonce && state.roomId === roomId) {
        requeue('تعذر إنشاء مفتاح آمن مع الطرف الآخر — نبحث عن شخص آخر...');
      }
      return;
    }
    if (nonce !== state.sessionNonce || state.roomId !== roomId || state.status !== 'matching') return;
    clearHandshakeTimer();
    state.sharedAesKey = derived.aesKey;
    state.keyFingerprint = derived.fingerprint;
    state.peerAlias = cleanText(msg.alias, 24) || 'غريب';
    state.peerPlace = cleanText(msg.place, 60) || state.city;
    enterEncryptedChatRoom();
  }

  // ---------------------------------------------------------------------------
  // P2P MODE — PeerJS + WebRTC (used only when there is no Tafshan server)
  // ---------------------------------------------------------------------------
  const p2p = {
    chatPeer: null,
    seatPeer: null,
    conn: null,
    expectedInvite: null,
    seatLocked: false,
    lockTimer: null,
    rotateTimer: null,
    retryTimer: null,
    handshakeTimer: null,
    passId: 0,
    failures: 0,
    pendingKnocks: new Map()
  };

  let peerJsPromise = null;
  function loadPeerJs() {
    if (window.Peer) return Promise.resolve(true);
    if (peerJsPromise) return peerJsPromise;
    peerJsPromise = (async () => {
      for (const src of PEERJS_SOURCES) {
        const ok = await new Promise(resolve => {
          const s = document.createElement('script');
          s.src = src;
          s.async = true;
          s.onload = () => resolve(!!window.Peer);
          s.onerror = () => { s.remove(); resolve(false); };
          document.head.appendChild(s);
        });
        if (ok) return true;
      }
      peerJsPromise = null;
      return false;
    })();
    return peerJsPromise;
  }

  function p2pAlive(nonce) {
    return state.mode === 'p2p' && state.sessionNonce === nonce && state.status === 'matching' && !p2p.conn;
  }

  function p2pSeatList() {
    const cc = state.countryCode.toLowerCase();
    const make = (slug, knockOnly) => {
      const arr = [];
      for (let i = 0; i < P2P_SEATS_PER_QUEUE; i++) arr.push({ id: 'tf27-' + cc + '-' + slug + '-s' + i, knockOnly });
      return arr;
    };
    // City seekers also knock on "whole country" seats (same rule as the server),
    // those are probed first so a free city seat never hides a waiting country seeker.
    return state.scope === 'city'
      ? make('allcountry', true).concat(make(state.citySlug, false))
      : make('allcountry', false);
  }

  function p2pReleaseSeat() {
    if (p2p.rotateTimer) { clearTimeout(p2p.rotateTimer); p2p.rotateTimer = null; }
    if (p2p.lockTimer) { clearTimeout(p2p.lockTimer); p2p.lockTimer = null; }
    p2p.seatLocked = false;
    p2p.expectedInvite = null;
    if (p2p.seatPeer) {
      try { p2p.seatPeer.destroy(); } catch (_) {}
      p2p.seatPeer = null;
    }
  }

  function p2pCleanup(sendBurn) {
    p2p.passId += 1;
    if (p2p.retryTimer) { clearTimeout(p2p.retryTimer); p2p.retryTimer = null; }
    if (p2p.handshakeTimer) { clearTimeout(p2p.handshakeTimer); p2p.handshakeTimer = null; }
    p2p.pendingKnocks.forEach(k => k.cancel());
    p2p.pendingKnocks.clear();
    p2pReleaseSeat();
    if (p2p.conn) {
      const c = p2p.conn;
      p2p.conn = null;
      try {
        if (sendBurn && c.open && state.roomId) c.send({ type: 'ROOM_BURN', roomId: state.roomId });
      } catch (_) {}
      setTimeout(() => { try { c.close(); } catch (_) {} }, sendBurn ? 80 : 0);
    }
    if (p2p.chatPeer) {
      const peer = p2p.chatPeer;
      p2p.chatPeer = null;
      setTimeout(() => { try { peer.destroy(); } catch (_) {} }, sendBurn ? 120 : 0);
    }
  }

  function p2pRestart(nonce, note) {
    p2pCleanup(false);
    p2p.failures += 1;
    setMatchStatus(note);
    if (p2p.failures >= 3) el.previewHintCard.classList.remove('hidden');
    p2p.retryTimer = setTimeout(() => {
      p2p.retryTimer = null;
      if (state.sessionNonce === nonce && state.status === 'matching') p2pStart(nonce);
    }, Math.min(15000, jitter(1500 * p2p.failures, 1500)));
  }

  function p2pScheduleProbe(nonce, delay) {
    if (p2p.retryTimer) clearTimeout(p2p.retryTimer);
    p2p.retryTimer = setTimeout(() => {
      p2p.retryTimer = null;
      p2pProbePass(nonce);
    }, delay);
  }

  async function p2pStart(nonce) {
    if (state.sessionNonce !== nonce || state.status !== 'matching') return;
    setMatchStatus('جاري الاتصال بشبكة المطابقة الحية...');
    const ok = await loadPeerJs();
    if (state.sessionNonce !== nonce || state.status !== 'matching') return;
    if (!ok) {
      p2pRestart(nonce, 'تعذر تحميل مكتبة الاتصال — تحقق من الإنترنت، إعادة المحاولة...');
      return;
    }

    let chatPeer;
    try {
      chatPeer = new window.Peer('tfp-' + randomHex(12), { config: PEER_ICE_CONFIG, debug: 0 });
    } catch (_) {
      p2pRestart(nonce, 'تعذر الاتصال بشبكة المطابقة — إعادة المحاولة...');
      return;
    }
    p2p.chatPeer = chatPeer;

    chatPeer.on('open', () => {
      if (p2p.chatPeer !== chatPeer || !p2pAlive(nonce)) return;
      p2p.failures = 0;
      el.previewHintCard.classList.add('hidden');
      setMatchStatus('متصل بالشبكة الحية — نبحث عن شخص حقيقي...');
      p2pProbePass(nonce);
    });

    chatPeer.on('connection', (conn) => p2pOnPrivateIncoming(conn, nonce));

    chatPeer.on('disconnected', () => {
      if (p2p.chatPeer !== chatPeer || chatPeer.destroyed) return;
      try { chatPeer.reconnect(); } catch (_) {}
    });

    chatPeer.on('error', (err) => {
      if (p2p.chatPeer !== chatPeer) return;
      const type = err && err.type;
      if (type === 'peer-unavailable') {
        const m = String((err && err.message) || '');
        p2p.pendingKnocks.forEach((k, id) => { if (m.indexOf(id) !== -1) k.unavailable(); });
        return;
      }
      if (!p2pAlive(nonce)) return;
      if (['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected', 'unavailable-id', 'browser-incompatible', 'ssl-unavailable'].indexOf(type) !== -1) {
        p2pRestart(nonce, 'انقطع الاتصال بشبكة المطابقة — إعادة المحاولة...');
      }
    });
  }

  function p2pClaimSeat(seatId) {
    return new Promise(resolve => {
      let peer = null;
      let done = false;
      const finish = (r) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(r);
      };
      const timer = setTimeout(() => {
        try { if (peer) peer.destroy(); } catch (_) {}
        finish({ error: true });
      }, 8000);
      try {
        peer = new window.Peer(seatId, { config: PEER_ICE_CONFIG, debug: 0 });
      } catch (_) {
        finish({ error: true });
        return;
      }
      peer.on('open', () => finish({ peer }));
      peer.on('error', (err) => {
        if (done) return;
        try { peer.destroy(); } catch (_) {}
        finish(err && err.type === 'unavailable-id' ? { taken: true } : { error: true });
      });
    });
  }

  async function p2pProbePass(nonce) {
    if (!p2pAlive(nonce) || !p2p.chatPeer || !p2p.chatPeer.open) return;
    const pass = ++p2p.passId;
    const ok = () => p2pAlive(nonce) && p2p.passId === pass;
    p2pReleaseSeat();

    const seats = p2pSeatList();
    for (const seat of seats) {
      if (!ok()) return;
      const claim = await p2pClaimSeat(seat.id);
      if (!ok()) {
        if (claim.peer) { try { claim.peer.destroy(); } catch (_) {} }
        return;
      }
      if (claim.peer) {
        if (seat.knockOnly) {
          try { claim.peer.destroy(); } catch (_) {}
          continue;
        }
        p2pOccupySeat(nonce, claim.peer, pass);
        return;
      }
      if (claim.taken) {
        setMatchStatus('تم رصد شخص متاح — جاري قفل الغرفة المشفرة...');
        const r = await p2pKnock(nonce, seat.id);
        if (r === 'matched' || !ok()) return;
        continue;
      }
      // Network error with the signaling server
      p2pRestart(nonce, 'تعذر الوصول لشبكة المطابقة — إعادة المحاولة...');
      return;
    }
    if (!ok()) return;
    setMatchStatus('كل المقاعد مشغولة حالياً — نعيد المحاولة...');
    p2pScheduleProbe(nonce, jitter(700, 900));
  }

  function p2pOccupySeat(nonce, seatPeer, pass) {
    p2p.seatPeer = seatPeer;
    const placeText = state.scope === 'city' ? state.city : GEO_DATA[state.countryCode].name;
    setMatchStatus('في طابور (' + placeText + ') — بانتظار شخص حقيقي');

    seatPeer.on('connection', (doorbellConn) => p2pOnDoorbell(doorbellConn, nonce, seatPeer));
    const lost = () => {
      if (p2p.seatPeer !== seatPeer) return;
      p2pReleaseSeat();
      if (p2pAlive(nonce)) p2pScheduleProbe(nonce, jitter(500, 700));
    };
    seatPeer.on('disconnected', lost);
    seatPeer.on('error', (err) => {
      if (err && err.type === 'peer-unavailable') return;
      lost();
    });

    // Rotation: release the seat periodically and probe again, so two people can never
    // wait forever on two different seats of the same queue.
    const rotate = () => {
      p2p.rotateTimer = null;
      if (p2p.seatPeer !== seatPeer || !p2pAlive(nonce) || p2p.passId !== pass) return;
      if (p2p.seatLocked) {
        p2p.rotateTimer = setTimeout(rotate, 2000);
        return;
      }
      p2pProbePass(nonce);
    };
    p2p.rotateTimer = setTimeout(rotate, jitter(P2P_ROTATE_MIN_MS, P2P_ROTATE_JITTER_MS));
  }

  function p2pOnDoorbell(doorbellConn, nonce, seatPeer) {
    const busy = () => {
      doorbellConn.on('open', () => {
        try { doorbellConn.send({ type: 'SEAT_BUSY' }); } catch (_) {}
        setTimeout(() => { try { doorbellConn.close(); } catch (_) {} }, 150);
      });
    };
    if (!p2pAlive(nonce) || p2p.seatPeer !== seatPeer || p2p.seatLocked || !p2p.chatPeer || !p2p.chatPeer.id) {
      busy();
      return;
    }
    p2p.seatLocked = true;
    const invite = { roomId: 'rm_' + randomHex(16), roomToken: randomHex(20) };
    p2p.expectedInvite = invite;
    const privatePeerId = p2p.chatPeer.id;
    doorbellConn.on('open', () => {
      try {
        doorbellConn.send({ type: 'REDIRECT_PRIVATE', privatePeerId, roomId: invite.roomId, roomToken: invite.roomToken });
      } catch (_) {}
    });
    if (p2p.lockTimer) clearTimeout(p2p.lockTimer);
    p2p.lockTimer = setTimeout(() => {
      p2p.lockTimer = null;
      if (p2p.expectedInvite === invite && !p2p.conn) {
        p2p.seatLocked = false;
        p2p.expectedInvite = null;
      }
    }, 6000);
  }

  function p2pKnock(nonce, seatId) {
    return new Promise(resolve => {
      let done = false;
      let doorbell = null;
      const finish = (r) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        p2p.pendingKnocks.delete(seatId);
        if (r !== 'matched') {
          try { if (doorbell) doorbell.close(); } catch (_) {}
        }
        resolve(r);
      };
      const timer = setTimeout(() => finish('timeout'), P2P_KNOCK_TIMEOUT_MS);
      p2p.pendingKnocks.set(seatId, { unavailable: () => finish('timeout'), cancel: () => finish('cancelled') });

      if (!p2p.chatPeer) { finish('cancelled'); return; }
      try {
        doorbell = p2p.chatPeer.connect(seatId, { reliable: true });
      } catch (_) {
        doorbell = null;
      }
      if (!doorbell) { finish('timeout'); return; }

      doorbell.on('data', (msg) => {
        if (done || !msg || typeof msg.type !== 'string') return;
        if (msg.type === 'SEAT_BUSY') {
          finish('busy');
          return;
        }
        if (msg.type === 'REDIRECT_PRIVATE' && typeof msg.privatePeerId === 'string' &&
            typeof msg.roomId === 'string' && typeof msg.roomToken === 'string') {
          if (!p2pAlive(nonce) || !p2p.chatPeer) { finish('cancelled'); return; }
          try { doorbell.close(); } catch (_) {}
          let privateConn = null;
          try {
            privateConn = p2p.chatPeer.connect(msg.privatePeerId, {
              reliable: true,
              metadata: { roomId: msg.roomId, roomToken: msg.roomToken }
            });
          } catch (_) {}
          if (!privateConn) { finish('timeout'); return; }
          p2pBindPrivate(privateConn, msg.roomId, msg.roomToken, nonce);
          finish('matched');
        }
      });
      doorbell.on('error', () => finish('timeout'));
      doorbell.on('close', () => finish('busy'));
    });
  }

  function p2pOnPrivateIncoming(conn, nonce) {
    const meta = conn.metadata || {};
    const inv = p2p.expectedInvite;
    if (!p2pAlive(nonce) || !inv || meta.roomId !== inv.roomId || meta.roomToken !== inv.roomToken) {
      noteBlocked();
      try { conn.close(); } catch (_) {}
      return;
    }
    p2pBindPrivate(conn, inv.roomId, inv.roomToken, nonce);
  }

  function p2pBindPrivate(conn, roomId, roomToken, nonce) {
    p2p.passId += 1; // stop any running probe pass
    if (p2p.retryTimer) { clearTimeout(p2p.retryTimer); p2p.retryTimer = null; }
    p2pReleaseSeat();
    p2p.conn = conn;
    state.roomId = roomId;
    state.pairToken = roomToken;
    state.sharedAesKey = null;
    state.transportMode = 'webrtc';
    setMatchStatus('تم العثور على شخص — جاري إنشاء قناة مشفرة مباشرة...');

    let helloSent = false;
    let peerReady = false;
    const maybeEnter = () => {
      if (helloSent && peerReady && state.status === 'matching' && p2p.conn === conn && state.sessionNonce === nonce) {
        if (p2p.handshakeTimer) { clearTimeout(p2p.handshakeTimer); p2p.handshakeTimer = null; }
        enterEncryptedChatRoom();
      }
    };

    if (p2p.handshakeTimer) clearTimeout(p2p.handshakeTimer);
    p2p.handshakeTimer = setTimeout(() => {
      p2p.handshakeTimer = null;
      if (state.sessionNonce === nonce && state.status === 'matching' && p2p.conn === conn) {
        p2pAbortHandshake(nonce, 'تعذر الاتصال المباشر بالطرف الآخر (قد تمنعه شبكة الجوال) — نبحث عن شخص آخر...');
      }
    }, P2P_HANDSHAKE_TIMEOUT_MS);

    conn.on('open', async () => {
      if (state.sessionNonce !== nonce || p2p.conn !== conn) return;
      const myPubJwk = await exportPubJwk(state.myKeyPair.publicKey);
      if (state.sessionNonce !== nonce || p2p.conn !== conn) return;
      try {
        conn.send({ type: 'ECDH_HELLO', roomId, roomToken, pubJwk: myPubJwk, alias: state.myAlias, place: myPlaceText() });
        helloSent = true;
      } catch (_) {}
      maybeEnter();
    });

    let chain = Promise.resolve();
    conn.on('data', (msg) => {
      chain = chain.then(async () => {
        if (state.sessionNonce !== nonce || p2p.conn !== conn || !msg || typeof msg !== 'object') return;
        if (msg.roomId !== roomId) {
          noteBlocked();
          return;
        }
        if (msg.type === 'ECDH_HELLO') {
          if (state.status !== 'matching' || msg.roomToken !== roomToken || state.sharedAesKey || peerReady) return;
          try {
            const peerPub = await importPubJwk(msg.pubJwk);
            const derived = await deriveRoomAesKey(state.myKeyPair.privateKey, peerPub, roomId);
            if (state.sessionNonce !== nonce || p2p.conn !== conn) return;
            state.sharedAesKey = derived.aesKey;
            state.keyFingerprint = derived.fingerprint;
            state.peerAlias = cleanText(msg.alias, 24) || 'غريب';
            state.peerPlace = cleanText(msg.place, 60) || GEO_DATA[state.countryCode].name;
            peerReady = true;
            maybeEnter();
          } catch (_) {
            p2pAbortHandshake(nonce, 'تعذر إنشاء مفتاح آمن — نبحث عن شخص آخر...');
          }
          return;
        }
        if (msg.type === 'CIPHER_PACKET') {
          if (msg.roomToken !== roomToken) {
            noteBlocked();
            return;
          }
          await processIncomingCipher(msg.packet);
          return;
        }
        if (msg.type === 'TYPING') {
          if (state.status === 'chat' && !state.peerDisconnected && msg.roomToken === roomToken) showPeerTyping(true);
          return;
        }
        if (msg.type === 'ROOM_BURN') {
          if (state.status === 'chat') markPeerDisconnected();
          else if (state.status === 'matching') p2pAbortHandshake(nonce, 'الطرف الآخر انسحب — نبحث عن شخص آخر...');
        }
      }).catch(() => {});
    });

    const onGone = () => {
      if (state.sessionNonce !== nonce || p2p.conn !== conn) return;
      if (state.status === 'chat') markPeerDisconnected();
      else if (state.status === 'matching') p2pAbortHandshake(nonce, 'انقطع الاتصال بالطرف الآخر — نبحث عن شخص آخر...');
    };
    conn.on('close', onGone);
    conn.on('error', onGone);
  }

  function p2pAbortHandshake(nonce, note) {
    if (p2p.handshakeTimer) { clearTimeout(p2p.handshakeTimer); p2p.handshakeTimer = null; }
    const c = p2p.conn;
    p2p.conn = null;
    try { if (c) c.close(); } catch (_) {}
    state.roomId = null;
    state.pairToken = null;
    state.sharedAesKey = null;
    state.transportMode = 'none';
    setMatchStatus(note);
    if (state.sessionNonce === nonce && state.status === 'matching') {
      if (p2p.chatPeer && p2p.chatPeer.open) p2pScheduleProbe(nonce, jitter(500, 700));
      else p2pRestart(nonce, note);
    }
  }

  // ---------------------------------------------------------------------------
  // Session lifecycle (shared by both modes)
  // ---------------------------------------------------------------------------
  function destroyCurrentSession(silent) {
    const hadSession = state.status === 'matching' || !!state.roomId;
    state.sessionNonce += 1;
    if (state.waitClockInterval) {
      clearInterval(state.waitClockInterval);
      state.waitClockInterval = null;
    }
    clearHandshakeTimer();

    // Always tell the server we left (covers waiting in queue AND an active room)
    if (state.mode === 'server' && hadSession) {
      wsSend({ type: 'LEAVE_ROOM', roomId: state.roomId, roomToken: state.pairToken });
    }
    if (state.mode === 'p2p') p2pCleanup(true);

    state.roomId = null;
    state.pairToken = null;
    state.myKeyPair = null;
    state.sharedAesKey = null;
    state.keyFingerprint = '—';
    state.seqOut = 0;
    state.seqInMax = -1;
    state.transportMode = 'none';
    state.activePollId = null;
    state.peerDisconnected = false;
    state.lastTypingSentAt = 0;
    state.lastCiphertextPreview = 'تم إتلاف مفاتيح الجلسة السابقة بالكامل.';
    el.messagesContainer.innerHTML = '';
    showPeerTyping(false);
    el.previewHintCard.classList.add('hidden');
    updateSecurityInspector();
    if (!silent) showToast('تم إتلاف مفتاح التشفير ومسح المحادثة نهائياً');
  }

  function markPeerDisconnected(customText) {
    if (state.peerDisconnected) return;
    state.peerDisconnected = true;
    state.sharedAesKey = null;
    showPeerTyping(false);
    el.peerOnlineDot.classList.remove('bg-emerald-400');
    el.peerOnlineDot.classList.add('bg-rose-500');
    appendSystemNotice(customText || 'غادر الطرف الحقيقي الآخر المحادثة وتم إتلاف مفاتيح الغرفة تلقائياً. اضغط (شخص ثاني) للبحث عن شخص جديد.', true);
    updateSecurityInspector();
  }

  async function startMatching() {
    destroyCurrentSession(true);
    const nonce = state.sessionNonce;
    playTone('search');

    state.myAlias = 'غريب #' + Math.floor(100 + Math.random() * 900);

    const countryName = GEO_DATA[state.countryCode].name;
    el.matchingTitle.textContent = 'بانتظار دخول شخص حقيقي متاح...';
    el.matchingSubtitle.textContent = state.scope === 'city'
      ? 'نبحث الآن عن شخص حقيقي فاتح اللعبة في ' + state.city + ' (' + countryName + ') — بدون أي ردود آلية'
      : 'نبحث الآن عن شخص حقيقي فاتح اللعبة في كل ' + countryName + ' — بدون أي ردود آلية';
    el.stepKeyStatus.textContent = 'جاري التوليد...';
    setMatchStatus('جاري الاتصال بطابور الانتظار الحي...');
    el.matchingTimerLabel.textContent = '00:00';
    el.btnExpandScopeNow.classList.toggle('hidden', state.scope !== 'city');

    switchView('matching');

    state.waitStartedAt = Date.now();
    state.waitClockInterval = setInterval(() => {
      const sec = Math.floor((Date.now() - state.waitStartedAt) / 1000);
      el.matchingTimerLabel.textContent = String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
    }, 1000);

    let keyPair;
    try {
      keyPair = await generateEphemeralECDH();
    } catch (_) {
      if (state.sessionNonce !== nonce) return;
      el.stepKeyStatus.textContent = 'غير مدعوم ✗';
      setMatchStatus('متصفحك لا يدعم التشفير المطلوب — حدّث المتصفح أو افتح الرابط عبر https');
      return;
    }
    if (state.sessionNonce !== nonce) return;
    state.myKeyPair = keyPair;
    el.stepKeyStatus.textContent = 'تم بالذاكرة ✓';

    const mode = await detectMode();
    if (state.sessionNonce !== nonce || state.status !== 'matching') return;
    if (mode === 'server') {
      sendJoinQueue();
    } else {
      p2pStart(nonce);
    }
  }

  function enterEncryptedChatRoom() {
    if (state.waitClockInterval) {
      clearInterval(state.waitClockInterval);
      state.waitClockInterval = null;
    }
    clearHandshakeTimer();

    playTone('match');
    state.peerDisconnected = false;
    el.peerOnlineDot.classList.add('bg-emerald-400');
    el.peerOnlineDot.classList.remove('bg-rose-500');
    el.messagesContainer.innerHTML = '';
    el.peerAliasLabel.textContent = state.peerAlias;
    el.peerPlaceBadge.textContent = state.peerPlace;
    el.peerAvatarBadge.textContent = state.peerAlias.replace(/\D/g, '').slice(-2) || '؟';
    el.roomFingerprintShort.textContent = 'غرفة مشفرة AES-256 (' + state.keyFingerprint.slice(0, 5) + ')';
    el.transportBadge.textContent = state.transportMode === 'webrtc' ? 'حي P2P E2EE' : 'خادم حي E2EE';

    switchView('chat');

    appendSystemNotice('تم الاتصال بشخص حقيقي (' + state.peerAlias + ') من ' + state.peerPlace + ' في غرفة مشفرة ومعزولة لشخصين فقط. ابدأ السوالف الآن!');
    try { el.chatInput.focus({ preventScroll: true }); } catch (_) {}
  }

  // ---------------------------------------------------------------------------
  // Chat rendering
  // ---------------------------------------------------------------------------
  let typingHideTimer = null;
  function showPeerTyping(visible) {
    if (typingHideTimer) clearTimeout(typingHideTimer);
    typingHideTimer = null;
    if (visible) {
      el.typingIndicator.classList.remove('hidden');
      el.typingIndicator.classList.add('flex');
      typingHideTimer = setTimeout(() => {
        el.typingIndicator.classList.add('hidden');
        el.typingIndicator.classList.remove('flex');
      }, 2200);
    } else {
      el.typingIndicator.classList.add('hidden');
      el.typingIndicator.classList.remove('flex');
    }
  }

  function appendSystemNotice(text, isWarning) {
    const div = document.createElement('div');
    div.className = 'msg-enter mx-auto max-w-md text-center px-3 py-2 rounded-2xl text-[11px] leading-relaxed ' +
      (isWarning
        ? 'bg-amber-500/15 border border-amber-500/30 text-amber-200'
        : 'bg-slate-950/80 border border-slate-800 text-slate-400');
    div.textContent = text;
    el.messagesContainer.appendChild(div);
    scrollToBottom();
  }

  function appendChatBubble(sender, text, tagLabel) {
    const isMe = sender === 'me';
    const row = document.createElement('div');
    row.className = 'msg-enter flex ' + (isMe ? 'justify-start' : 'justify-end');

    const bubble = document.createElement('div');
    bubble.className = 'max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow ' +
      (isMe
        ? 'bg-emerald-500 text-slate-950 font-semibold rounded-tr-sm'
        : 'bg-slate-800 text-slate-100 border border-slate-700/80 rounded-tl-sm');

    if (tagLabel) {
      const badge = document.createElement('div');
      badge.className = 'text-[10px] font-extrabold mb-1 ' + (isMe ? 'text-slate-900/80' : 'text-amber-300');
      badge.textContent = tagLabel;
      bubble.appendChild(badge);
    }

    const p = document.createElement('p');
    p.className = 'break-words';
    p.textContent = text;
    bubble.appendChild(p);

    const meta = document.createElement('div');
    meta.className = 'mt-1 flex items-center justify-end gap-1 text-[10px] ' + (isMe ? 'text-slate-900/70' : 'text-slate-400');
    let timeStr = '';
    try { timeStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }); } catch (_) {}
    meta.textContent = timeStr + ' • مشفر';
    bubble.appendChild(meta);

    row.appendChild(bubble);
    el.messagesContainer.appendChild(row);
    scrollToBottom();
  }

  function appendWouldYouRatherCard(item, pollId) {
    state.activePollId = pollId;
    const card = document.createElement('div');
    card.className = 'msg-enter mx-auto w-full max-w-md bg-slate-950/90 border border-cyan-500/30 rounded-2xl p-3.5 space-y-2.5';

    const title = document.createElement('div');
    title.className = 'text-xs font-extrabold text-cyan-300 flex items-center gap-1.5';
    title.textContent = '⚡ تحدي سريع لكسر الطفش';
    card.appendChild(title);

    const q = document.createElement('p');
    q.className = 'text-sm font-bold text-white leading-relaxed';
    q.textContent = item.q;
    card.appendChild(q);

    const btnWrap = document.createElement('div');
    btnWrap.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2';
    [item.a, item.b].forEach(choiceText => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'px-3 py-2 rounded-xl bg-slate-800 hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-400/50 text-xs font-bold text-slate-100 transition text-right';
      b.textContent = choiceText;
      b.addEventListener('click', () => {
        sendEncryptedUserPayload({ kind: 'poll_answer', text: 'اخترت: ' + choiceText });
      });
      btnWrap.appendChild(b);
    });

    card.appendChild(btnWrap);
    el.messagesContainer.appendChild(card);
    scrollToBottom();
  }

  function scrollToBottom() {
    el.messagesContainer.scrollTop = el.messagesContainer.scrollHeight;
  }

  function noteBlocked() {
    state.blockedCrossTalkCount += 1;
    updateSecurityInspector();
  }

  async function processIncomingCipher(packet) {
    if (state.status !== 'chat' || !state.sharedAesKey || state.peerDisconnected || !state.roomId) return;
    const key = state.sharedAesKey;
    const roomId = state.roomId;
    const nonce = state.sessionNonce;
    let payload;
    try {
      payload = await decryptRoomPayload(key, roomId, packet);
    } catch (_) {
      if (nonce === state.sessionNonce) noteBlocked();
      return;
    }
    if (nonce !== state.sessionNonce || state.roomId !== roomId) return;
    if (packet.seq <= state.seqInMax) return; // replay protection
    state.seqInMax = packet.seq;
    state.lastCiphertextPreview = packet.ct.slice(0, 72) + '... [AAD=' + roomId.slice(0, 11) + ']';
    updateSecurityInspector();
    handleDecryptedPeerPayload(payload);
  }

  function handleDecryptedPeerPayload(payload) {
    if (!payload || typeof payload !== 'object') return;
    showPeerTyping(false);
    if (payload.kind === 'wyr') {
      const item = payload.item || {};
      const safe = { q: cleanText(item.q, 300), a: cleanText(item.a, 120), b: cleanText(item.b, 120) };
      if (!safe.q || !safe.a || !safe.b) return;
      playTone('msg');
      appendWouldYouRatherCard(safe, cleanText(payload.pollId, 32));
      return;
    }
    const text = cleanText(payload.text, MAX_TEXT_LEN);
    if (!text) return;
    playTone('msg');
    if (payload.kind === 'icebreaker') appendChatBubble('peer', text, '🎲 سؤال يكسر الطفش');
    else if (payload.kind === 'poll_answer') appendChatBubble('peer', text, '⚡ إجابة الطرف الثاني');
    else appendChatBubble('peer', text);
  }

  function transportSend(obj) {
    if (state.transportMode === 'live_ws') return wsSend(obj);
    if (state.transportMode === 'webrtc' && p2p.conn && p2p.conn.open) {
      try {
        p2p.conn.send(obj);
        return true;
      } catch (_) {
        return false;
      }
    }
    return false;
  }

  function sendEncryptedUserPayload(payloadObj) {
    if (state.status !== 'chat' || !state.sharedAesKey || !state.roomId || state.peerDisconnected) {
      showToast('الطرف الآخر غادر الغرفة — اضغط (شخص ثاني) للبحث من جديد');
      return;
    }
    const key = state.sharedAesKey;
    const roomId = state.roomId;
    const roomToken = state.pairToken;
    const nonce = state.sessionNonce;
    // Serialize sends so sequence numbers always leave in order
    outboundChain = outboundChain.then(async () => {
      if (nonce !== state.sessionNonce || state.peerDisconnected) return;
      const seq = state.seqOut + 1;
      const packet = await encryptRoomPayload(key, roomId, seq, payloadObj);
      if (nonce !== state.sessionNonce || state.peerDisconnected) return;
      if (!transportSend({ type: 'CIPHER_PACKET', roomId, roomToken, packet })) {
        showToast('تعذر الإرسال — تحقق من اتصالك بالإنترنت');
        return;
      }
      state.seqOut = seq;
      state.lastCiphertextPreview = packet.ct.slice(0, 72) + '... [AAD=' + roomId.slice(0, 11) + ']';
      updateSecurityInspector();
      playTone('msg');
      if (payloadObj.kind === 'icebreaker') appendChatBubble('me', payloadObj.text, '🎲 سؤال يكسر الطفش');
      else if (payloadObj.kind === 'wyr') appendWouldYouRatherCard(payloadObj.item, payloadObj.pollId);
      else if (payloadObj.kind === 'poll_answer') appendChatBubble('me', payloadObj.text, '⚡ إجابتي');
      else appendChatBubble('me', payloadObj.text);
    }).catch(() => {});
  }

  // ---------------------------------------------------------------------------
  // Security inspector & self-test
  // ---------------------------------------------------------------------------
  function updateSecurityInspector() {
    el.statBlockedCrossTalk.textContent = state.blockedCrossTalkCount + ' حزمة دخيلة تم صدّها';
    el.statRoomId.textContent = state.roomId || 'لا توجد غرفة نشطة حالياً (اضغط زر طفشان لانتظار شخص حقيقي)';
    el.statKeyFingerprint.textContent = state.keyFingerprint;
    el.statLastCiphertext.textContent = state.lastCiphertextPreview;
  }

  async function simulateCrossTalkIntrusion() {
    if (state.status !== 'chat' || !state.sharedAesKey || !state.roomId) {
      showToast('ادخل محادثة نشطة أولاً لتجربة صدّ التداخل عملياً');
      return;
    }
    const foreignKeyPairA = await generateEphemeralECDH();
    const foreignKeyPairB = await generateEphemeralECDH();
    const foreignRoomId = 'rm_foreign_' + randomHex(8);
    const foreignDerived = await deriveRoomAesKey(foreignKeyPairA.privateKey, foreignKeyPairB.publicKey, foreignRoomId);
    const roguePacket = await encryptRoomPayload(foreignDerived.aesKey, foreignRoomId, 1, { kind: 'text', text: 'رسالة دخيلة من غرفة أخرى' });

    try {
      await decryptRoomPayload(state.sharedAesKey, state.roomId, roguePacket);
    } catch (_) {
      state.blockedCrossTalkCount += 1;
      playTone('block');
      updateSecurityInspector();
      appendSystemNotice('🛡️ درع السرية: تم رصد ورفض حزمة غريبة من غرفة أخرى (' + foreignRoomId + ') ومنع أي تداخل.', true);
      showToast('تم صدّ الحزمة المتداخلة بنجاح (0% تداخل)');
    }
  }

  function copyTextSafe(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => showToast('تم نسخ الأمر بنجاح')).catch(() => fallbackCopy(txt));
    } else {
      fallbackCopy(txt);
    }
  }

  function fallbackCopy(txt) {
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('تم نسخ الأمر بنجاح');
    } catch (_) {}
    document.body.removeChild(ta);
  }

  // ---------------------------------------------------------------------------
  // Wire controls
  // ---------------------------------------------------------------------------
  el.btnScopeCity.addEventListener('click', () => {
    state.scope = 'city';
    updateScopeUI();
  });

  el.btnScopeCountry.addEventListener('click', () => {
    state.scope = 'country';
    updateScopeUI();
  });

  el.selectCountry.addEventListener('change', (e) => {
    if (!GEO_DATA[e.target.value]) return;
    state.countryCode = e.target.value;
    populateCities();
    if (state.mode === 'server' && state.status === 'lobby') connectDedicatedWs(); // move to the country's hub
  });

  el.selectCity.addEventListener('change', (e) => {
    const selectedOpt = e.target.selectedOptions[0];
    state.city = e.target.value;
    state.citySlug = (selectedOpt && selectedOpt.dataset.slug) || 'city';
    updateScopeUI();
  });

  el.btnStartTafshan.addEventListener('click', () => { startMatching(); });

  el.btnExpandScopeNow.addEventListener('click', () => {
    state.scope = 'country';
    updateScopeUI();
    startMatching();
  });

  el.btnCancelMatching.addEventListener('click', () => {
    destroyCurrentSession(true);
    switchView('lobby');
  });

  el.btnNextPeer.addEventListener('click', () => { startMatching(); });

  el.btnEndChat.addEventListener('click', () => {
    destroyCurrentSession(false);
    switchView('lobby');
  });

  el.chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = el.chatInput.value.trim().slice(0, MAX_TEXT_LEN);
    if (!text) return;
    el.chatInput.value = '';
    sendEncryptedUserPayload({ kind: 'text', text });
  });

  el.chatInput.addEventListener('input', () => {
    if (state.status !== 'chat' || !state.roomId || state.peerDisconnected) return;
    const now = Date.now();
    if (now - state.lastTypingSentAt < TYPING_THROTTLE_MS) return;
    state.lastTypingSentAt = now;
    transportSend({ type: 'TYPING', roomId: state.roomId, roomToken: state.pairToken });
  });

  el.btnIcebreaker.addEventListener('click', () => {
    const q = ICEBREAKERS[Math.floor(Math.random() * ICEBREAKERS.length)];
    sendEncryptedUserPayload({ kind: 'icebreaker', text: q });
  });

  el.btnWouldYouRather.addEventListener('click', () => {
    const item = WOULD_YOU_RATHER[Math.floor(Math.random() * WOULD_YOU_RATHER.length)];
    sendEncryptedUserPayload({ kind: 'wyr', item, pollId: randomHex(6) });
  });

  function openSecurityModal() {
    updateSecurityInspector();
    el.modalSecurity.classList.remove('hidden');
    el.modalSecurity.classList.add('flex');
  }

  function closeSecurityModal() {
    el.modalSecurity.classList.add('hidden');
    el.modalSecurity.classList.remove('flex');
  }

  el.btnOpenSecurity.addEventListener('click', openSecurityModal);
  el.btnVerifyShield.addEventListener('click', openSecurityModal);
  el.btnRoomCipherInfo.addEventListener('click', openSecurityModal);
  el.btnCloseSecurity.addEventListener('click', closeSecurityModal);
  el.btnDoneSecurity.addEventListener('click', closeSecurityModal);
  el.btnSimulateIntrusion.addEventListener('click', simulateCrossTalkIntrusion);

  function openDeployModal() {
    el.modalDeploy.classList.remove('hidden');
    el.modalDeploy.classList.add('flex');
  }

  function closeDeployModal() {
    el.modalDeploy.classList.add('hidden');
    el.modalDeploy.classList.remove('flex');
  }

  el.btnOpenDeploy.addEventListener('click', openDeployModal);
  el.btnCloseDeploy.addEventListener('click', closeDeployModal);
  el.btnDoneDeploy.addEventListener('click', closeDeployModal);
  el.btnCopyWrangler.addEventListener('click', () => copyTextSafe(el.cmdWrangler.textContent.trim()));

  el.btnToggleSound.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    el.iconSound.setAttribute('data-lucide', state.soundEnabled ? 'volume-2' : 'volume-x');
    renderIcons();
    showToast(state.soundEnabled ? 'تم تفعيل المؤثرات الصوتية' : 'تم كتم الصوت');
  });

  // Leaving / backgrounding the page (pagehide works on iOS and keeps bfcache usable)
  window.addEventListener('pagehide', () => {
    if (state.status !== 'lobby') destroyCurrentSession(true);
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      if (state.status !== 'lobby') switchView('lobby');
      reconnectNow();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reconnectNow();
  });
  window.addEventListener('online', reconnectNow);

  // Boot
  populateCountries();
  renderIcons();
  document.addEventListener('DOMContentLoaded', renderIcons);
  window.addEventListener('load', renderIcons);
  detectMode();
})();
