// 房主权威会话（契约 v1）
// 房主跑引擎、序列化广播 state_sync；客人只 applyState，操作封装成 action 发回房主。
// 本层不直接碰 React，状态变更通过 hooks.patch 上报；引擎能力经 bridge 接口调用，
// 便于在 Node 下用假 bridge 自测握手 / 同步 / 拒绝 / 重连流程。

import { Transport } from './transport.js';
import { encode } from './protocol.js';

const SESSION_KEY = 'xfw_net_session';
const MAX_HUMANS = 4;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const HELLO_TIMEOUT_MS = 8000;
const SYNC_DEBOUNCE_MS = 150;
const ACTION_ERROR_CLEAR_MS = 3000;
const ADVANCE_INTERVAL_MS = 400;

export const ERROR_MESSAGES = {
  no_room: '房间不存在或已关闭',
  room_full: '房间已满，最多 4 名真人玩家',
  in_game: '对局已开始，无法加入',
  signal_unreachable: '信令服务连不上，建议改用同机模式：同一台电脑开两个标签页',
  host_left: '房主已离开，房间结束',
  timeout: '连接超时，请重试',
  version: '客户端版本不一致',
  transport: '连接出现错误，请重试'
};

function genRoomCode() {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

function readSavedSession() {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    return obj && obj.roomCode ? obj : null;
  } catch (e) { return null; }
}

function writeSavedSession(obj) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (obj) sessionStorage.setItem(SESSION_KEY, JSON.stringify(obj));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch (e) {}
}

export class Session {
  constructor({ bridge, hooks }) {
    this.bridge = bridge;
    this.hooks = hooks;
    this.transport = null;
    this.role = null;
    this.mode = null;
    this.roomCode = null;
    this.self = null;
    this.seats = [];
    this.config = { totalRounds: 20, aiCount: 1, aiDifficulty: 'medium' };
    this.inGame = false;
    this.seq = 0;
    this.closed = false;

    this.helloResolve = null;
    this.helloTimer = null;
    this.syncTimer = null;
    this.advanceTimer = null;
    this.actionErrorTimer = null;
    this.bridgeUnsubscribe = null;
    this.netEventOff = null;
  }

  // ---- 状态上报 ----

  patch(patch) { this.hooks.patch(patch); }
  fail(code, message) {
    writeSavedSession(null);
    this.patch({ status: 'error', error: { code, message: message || ERROR_MESSAGES[code] || ERROR_MESSAGES.transport } });
  }

  publicSeats() {
    return this.seats.map(s => ({
      seat: s.seat,
      playerId: s.playerId,
      name: s.name,
      isHost: !!s.isHost,
      connected: !!s.connected,
      isAI: !!s.isAI
    }));
  }

  // ---- 建房 / 加入 ----

  async host({ name, mode, signaling, totalRounds, aiCount, aiDifficulty }) {
    this.role = 'host';
    this.mode = mode === 'p2p' ? 'p2p' : 'local';
    this.signaling = signaling || null;
    this.roomCode = genRoomCode();
    this.config = {
      totalRounds: totalRounds != null ? totalRounds : this.config.totalRounds,
      aiCount: aiCount != null ? aiCount : this.config.aiCount,
      aiDifficulty: aiDifficulty || this.config.aiDifficulty
    };

    this.bridge.setMode('master');
    this.self = { seat: 0, playerId: 0, name: name || '房主' };
    this.seats = [{ seat: 0, playerId: 0, name: this.self.name, isHost: true, connected: true, isAI: false, peerId: 'host' }];

    this.patch({
      status: 'connecting',
      mode: this.mode,
      roomCode: this.roomCode,
      isHost: true,
      self: this.self,
      seats: this.publicSeats(),
      config: { ...this.config },
      error: null,
      actionError: null,
      transport: this.mode === 'local' ? 'broadcast' : 'peerjs',
      latency: null,
      myTurn: false
    });

    await this.setupTransport('host');
    if (this.closed || !this.transport || this.transport.closed) return;

    this.bridge.setSelf({ playerId: 0, name: this.self.name });
    this.bridge.setSeats(this.publicSeats());
    this.patch({ status: 'in_room', seats: this.publicSeats() });
    this.startHostSubscriptions();
  }

  async join({ name, code, mode, playerId }) {
    this.role = 'guest';
    this.mode = mode === 'p2p' ? 'p2p' : 'local';
    this.roomCode = String(code || '').trim().toUpperCase();
    this.guestName = name || '玩家';
    this.savedPlayerId = playerId != null ? Number(playerId) : null;

    this.bridge.setMode('player');
    this.patch({
      status: 'connecting',
      mode: this.mode,
      roomCode: this.roomCode,
      isHost: false,
      self: null,
      seats: [],
      error: null,
      actionError: null,
      transport: this.mode === 'local' ? 'broadcast' : 'peerjs',
      latency: null,
      myTurn: false
    });

    await this.setupTransport('guest');
    if (this.closed) return;

    await new Promise((resolve) => {
      this.helloResolve = resolve;
      this.helloTimer = setTimeout(() => {
        this.helloTimer = null;
        this.fail('timeout', ERROR_MESSAGES.timeout);
        resolve();
      }, HELLO_TIMEOUT_MS);
    });
  }

  async rejoinSaved() {
    const saved = readSavedSession();
    if (!saved) return;
    try {
      await this.join({
        name: saved.name,
        code: saved.roomCode,
        mode: saved.mode,
        playerId: saved.playerId
      });
    } catch (e) {
      this.fail('transport', e && e.message);
    }
  }

  async setupTransport(role) {
    this.transport = new Transport({
      mode: this.mode,
      roomCode: this.roomCode,
      signaling: this.signaling,
      role,
      onMessage: (from, env) => this.onMessage(from, env),
      onPeerOpen: (peerId) => this.onPeerOpen(peerId),
      onPeerClose: (peerId) => this.onPeerClose(peerId),
      onLatency: (ms) => this.patch({ latency: Math.round(ms) }),
      onReady: () => {},
      onError: (code, message) => this.fail(code, message)
    });
    await this.transport.setup();
    if (role === 'guest') {
      const hello = encode('hello', {
        name: this.guestName,
        playerId: this.savedPlayerId,
        sessionId: Date.now()
      });
      this.transport.send('host', hello);
    }
  }

  // ---- 消息分发 ----

  onMessage(from, env) {
    if (this.closed) return;
    if (this.transport.handleHeartbeat(env, (r) => this.transport.send(from, r))) return;

    switch (env.type) {
      case 'hello':
        if (this.role === 'host') this.hostOnHello(from, env);
        break;
      case 'hello_ack':
        if (this.role === 'guest') this.guestOnAck(env);
        break;
      case 'seats':
        if (this.role === 'guest') this.guestOnSeats(env);
        break;
      case 'game_start':
        if (this.role === 'guest') this.guestOnGameStart(env);
        break;
      case 'state_sync':
        if (this.role === 'guest') this.guestOnStateSync(env);
        break;
      case 'action':
        if (this.role === 'host') this.hostOnAction(from, env);
        break;
      case 'action_result':
        if (this.role === 'guest') this.guestOnActionResult(env);
        break;
      case 'info':
        if (this.role === 'guest') this.bridge.showRemoteInfo(env.title, env.body);
        break;
      case 'banner':
        if (this.role === 'guest') this.bridge.showRemoteBanner(env.text, env.type, env.title);
        break;
      case 'event':
        if (this.role === 'guest') this.bridge.showRemoteEvent(env.event);
        break;
      case 'host_left':
        this.fail('host_left', ERROR_MESSAGES.host_left);
        break;
      case 'error':
        this.fail(env.code || 'transport', env.message);
        break;
      case 'leave':
        if (this.role === 'host') this.hostOnLeave(from);
        break;
      default:
        break;
    }
  }

  // ---- 房主侧：加入 / 座位 ----

  hostOnHello(peerId, msg) {
    let seat = null;
    if (msg.playerId != null) {
      seat = this.seats.find(s => !s.isHost && s.playerId === Number(msg.playerId));
    }

    if (seat) {
      // 重连：按 playerId 匹配座位
      seat.peerId = peerId;
      seat.connected = true;
      if (msg.name) seat.name = msg.name;
      this.replyAck(peerId, seat);
      this.broadcastSeats();
      if (this.inGame) this.broadcastStateSync();
      this.patch({ seats: this.publicSeats() });
      return;
    }

    if (this.inGame) {
      this.transport.send(peerId, encode('error', { code: 'in_game', message: ERROR_MESSAGES.in_game }));
      return;
    }
    const humans = this.seats.filter(s => !s.isHost);
    if (humans.length >= MAX_HUMANS) {
      this.transport.send(peerId, encode('error', { code: 'room_full', message: ERROR_MESSAGES.room_full }));
      return;
    }

    const seatNo = humans.length + 1;
    seat = {
      seat: seatNo,
      playerId: seatNo,
      name: msg.name || ('玩家' + (seatNo + 1)),
      isHost: false,
      connected: true,
      isAI: false,
      peerId
    };
    this.seats.push(seat);
    this.replyAck(peerId, seat);
    this.broadcastSeats();
    this.patch({ seats: this.publicSeats() });
  }

  replyAck(peerId, seat) {
    this.transport.send(peerId, encode('hello_ack', {
      seat: seat.seat,
      playerId: seat.playerId,
      seats: this.publicSeats(),
      config: { ...this.config },
      inGame: this.inGame
    }));
  }

  broadcastSeats() {
    this.transport.broadcast(encode('seats', { seats: this.publicSeats(), config: { ...this.config } }));
  }

  hostOnLeave(peerId) {
    const seat = this.seats.find(s => s.peerId === peerId);
    if (!seat) return;
    seat.connected = false;
    seat.peerId = null;
    this.broadcastSeats();
    this.patch({ seats: this.publicSeats() });
  }

  // ---- 房主侧：动作校验与执行 ----

  hostOnAction(peerId, env) {
    const seat = this.seats.find(s => s.peerId === peerId);
    if (!seat) {
      this.transport.send(peerId, encode('action_result', { ok: false, reason: '连接已失效，请重新加入' }));
      return;
    }
    const data = env.data || {};
    const pid = Number(data.playerId);
    if (pid !== seat.playerId) {
      this.transport.send(peerId, encode('action_result', { ok: false, reason: '操作的不是你的座位' }));
      return;
    }
    if (!this.inGame) {
      this.transport.send(peerId, encode('action_result', { ok: false, reason: '对局尚未开始' }));
      return;
    }

    const res = this.bridge.applyAction(pid, env.actionType, data);
    this.transport.send(peerId, encode('action_result', { ok: !!res.ok, reason: res.reason }));
    if (res.ok) this.scheduleSync();
  }

  // ---- 房主侧：开局 ----

  startGame() {
    if (this.role !== 'host') return;
    const humanNames = this.seats.map(s => s.name);
    this.bridge.configureOnlineGame({
      humanNames,
      aiCount: this.config.aiCount,
      aiDifficulty: this.config.aiDifficulty,
      totalRounds: this.config.totalRounds
    });

    // AI 座位在开局后追加，seat >= 100
    const snap = this.bridge.getSnapshot();
    if (snap && Array.isArray(snap.players)) {
      const humanIds = new Set(this.seats.map(s => s.playerId));
      const aiSeats = snap.players
        .filter(p => p.isAI || p.isExternal)
        .map((p, i) => ({
          seat: 100 + i,
          playerId: p.id,
          name: p.name,
          isHost: false,
          connected: true,
          isAI: true
        }));
      this.seats = this.seats.filter(s => !s.isAI).concat(aiSeats);
      void humanIds;
    }

    this.inGame = true;
    this.transport.broadcast(encode('game_start', { config: { ...this.config } }));
    this.bridge.setSeats(this.publicSeats());
    this.patch({ status: 'playing', inGame: true, seats: this.publicSeats(), config: { ...this.config } });
    this.broadcastStateSync();
  }

  updateConfig(patch) {
    if (this.role !== 'host' || this.inGame) return;
    this.config = { ...this.config, ...patch };
    this.broadcastSeats();
    this.patch({ config: { ...this.config }, seats: this.publicSeats() });
  }

  skipTurn() {
    if (this.role !== 'host') return;
    const snap = this.bridge.getSnapshot();
    if (!snap || !snap.gameActive) return;
    const pid = snap.decidingPlayerId;
    if (pid == null) return;
    const seat = this.seats.find(s => s.playerId === pid);
    if (seat && seat.connected) return; // 在线真人不跳过
    const res = this.bridge.applyAction(pid, 'completeDecision', { playerId: pid });
    if (res.ok) this.scheduleSync();
  }

  sendAction(actionType, data) {
    if (this.role !== 'guest' || !this.transport) return;
    this.transport.send('host', encode('action', { actionType, data }));
  }

  // ---- 客人侧：状态接收 ----

  guestOnAck(msg) {
    if (this.helloTimer) { clearTimeout(this.helloTimer); this.helloTimer = null; }
    if (this.helloResolve) { this.helloResolve(); this.helloResolve = null; }

    this.self = { seat: msg.seat, playerId: msg.playerId, name: this.guestName };
    this.seats = (msg.seats || []).map(s => ({ ...s }));
    this.config = msg.config ? { ...msg.config } : { ...this.config };
    this.inGame = !!msg.inGame;

    this.bridge.setSelf({ playerId: msg.playerId, name: this.guestName });
    this.bridge.setSeats(this.seats);
    writeSavedSession({ mode: this.mode, roomCode: this.roomCode, name: this.guestName, playerId: msg.playerId });

    this.patch({
      status: this.inGame ? 'playing' : 'in_room',
      self: this.self,
      seats: this.seats,
      config: this.config,
      error: null
    });
  }

  guestOnSeats(msg) {
    this.seats = (msg.seats || []).map(s => ({ ...s }));
    if (msg.config) this.config = { ...msg.config };
    this.bridge.setSeats(this.seats);
    this.patch({ seats: this.seats, config: this.config });
  }

  guestOnGameStart(msg) {
    this.inGame = true;
    if (msg.config) this.config = { ...msg.config };
    this.patch({ status: 'starting', inGame: true, config: this.config });
  }

  guestOnStateSync(msg) {
    this.bridge.applyState(msg.state);
    this.inGame = true;
    const snap = this.bridge.getSnapshot();
    const myTurn = !!(snap && snap.decisionState === 'deciding' && snap.decidingPlayerId != null &&
      this.self && snap.decidingPlayerId === this.self.playerId);
    this.patch({ status: 'playing', inGame: true, myTurn });
  }

  guestOnActionResult(msg) {
    if (msg.ok) { this.patch({ actionError: null }); return; }
    this.patch({ actionError: msg.reason || '操作未生效' });
    if (this.actionErrorTimer) clearTimeout(this.actionErrorTimer);
    this.actionErrorTimer = setTimeout(() => this.patch({ actionError: null }), ACTION_ERROR_CLEAR_MS);
  }

  // ---- 断线 / 关闭 ----

  onPeerOpen(peerId) {
    this.transport.notePeerAlive(peerId);
  }

  onPeerClose(peerId) {
    if (this.closed) return;
    if (this.role === 'host') {
      this.hostOnLeave(peerId);
    } else {
      this.fail('host_left', ERROR_MESSAGES.host_left);
    }
  }

  leave() {
    if (this.closed) return;
    this.closed = true;
    if (this.role === 'host' && this.transport) {
      try { this.transport.broadcast(encode('host_left', {})); } catch (e) {}
    }
    if (this.role === 'guest' && this.transport) {
      try { this.transport.send('host', encode('leave', {})); } catch (e) {}
    }
    this.cleanup();
    writeSavedSession(null);
    this.patch({
      status: 'idle',
      mode: null,
      roomCode: null,
      isHost: false,
      self: null,
      seats: [],
      error: null,
      actionError: null,
      transport: null,
      latency: null,
      myTurn: false
    });
  }

  cleanup() {
    if (this.helloTimer) { clearTimeout(this.helloTimer); this.helloTimer = null; }
    if (this.syncTimer) { clearTimeout(this.syncTimer); this.syncTimer = null; }
    if (this.advanceTimer) { clearInterval(this.advanceTimer); this.advanceTimer = null; }
    if (this.actionErrorTimer) { clearTimeout(this.actionErrorTimer); this.actionErrorTimer = null; }
    if (this.bridgeUnsubscribe) { try { this.bridgeUnsubscribe(); } catch (e) {} this.bridgeUnsubscribe = null; }
    if (this.netEventOff) { try { this.netEventOff(); } catch (e) {} this.netEventOff = null; }
    if (this.transport) { this.transport.close(); this.transport = null; }
  }

  // ---- 房主侧：状态广播与 AutoAdvance ----

  startHostSubscriptions() {
    // 引擎状态变化后去抖广播 state_sync
    if (typeof this.bridge.subscribe === 'function') {
      this.bridgeUnsubscribe = this.bridge.subscribe(() => this.scheduleSync());
    }
    if (typeof this.bridge.onEvent === 'function') {
      this.netEventOff = this.bridge.onEvent((type, payload) => {
        if (this.role !== 'host' || this.closed) return;
        this.transport.broadcast(encode(type, payload));
      });
    }
    // AutoAdvance 仅房主侧：idle 时取 id 最小的未破产未完成玩家直接发起决策
    this.advanceTimer = setInterval(() => this.autoAdvance(), ADVANCE_INTERVAL_MS);
  }

  scheduleSync() {
    if (this.role !== 'host' || this.closed || !this.inGame) return;
    if (this.syncTimer) clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => this.broadcastStateSync(), SYNC_DEBOUNCE_MS);
  }

  broadcastStateSync() {
    if (this.role !== 'host' || this.closed) return;
    const state = this.bridge.serializeState();
    this.seq += 1;
    this.transport.broadcast(encode('state_sync', { state, seq: this.seq }));
  }

  autoAdvance() {
    if (this.role !== 'host' || this.closed || !this.inGame) return;
    const snap = this.bridge.getSnapshot();
    if (!snap || !snap.gameActive) return;
    if (snap.decisionState !== 'idle') return;
    const pending = (snap.players || [])
      .filter(p => !p.bankrupt && p.decisionStatus !== 'done')
      .sort((a, b) => a.id - b.id);
    if (!pending.length) return;
    this.bridge.startDecision(pending[0].id);
  }
}
