// 传输层（契约 v1）
// mode='local'：BroadcastChannel，频道 xfw-net-room:<code>，外层 {from, to, msg}
// mode='p2p'：peerjs@1.5.4，房主 peer id xfw-net-<code 小写>，云信令可被 signaling 覆盖
// 心跳 2s，判死 6s；信令连不上 / unavailable-id / 超时一律落 signal_unreachable，不静默挂起。

import { encode, decode } from './protocol.js';

export const HEARTBEAT_MS = 2000;
export const DEAD_MS = 6000;
const SIGNAL_TIMEOUT_MS = 8000;

const DEFAULT_SIGNAL = { host: '0.peerjs.com', port: 443, secure: true, path: '/' };

export const SIGNAL_UNREACHABLE_MESSAGE = '信令服务连不上，建议改用同机模式：同一台电脑开两个标签页';

function randomId() {
  return 'g-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function channelName(code) {
  return 'xfw-net-room:' + String(code || '').toUpperCase();
}

// unreachable 类错误类型（peerjs 错误 type）统一映射到 signal_unreachable
const UNREACHABLE_TYPES = new Set([
  'unavailable-id',
  'peer-unavailable',
  'network',
  'server-unavailable',
  'socket-error',
  'socket-closed',
  'socket-staterror',
  'invalid-id',
  'invalid-key',
  'browser-incompatible',
  'webrtc',
  'timeout'
]);

export class Transport {
  constructor(options) {
    this.mode = options.mode;
    this.roomCode = options.roomCode;
    this.role = options.role; // 'host' | 'guest'
    this.signaling = { ...DEFAULT_SIGNAL, ...(options.signaling || {}) };
    this.cb = {
      onMessage: options.onMessage || (() => {}),
      onPeerOpen: options.onPeerOpen || (() => {}),
      onPeerClose: options.onPeerClose || (() => {}),
      onLatency: options.onLatency || (() => {}),
      onReady: options.onReady || (() => {}),
      onError: options.onError || (() => {})
    };

    this.myId = this.role === 'host' ? 'host' : randomId();
    this.closed = false;
    this.ready = false;
    this.peer = null;
    this.conns = new Map();
    this.masterConn = null;
    this.lastSeen = new Map();
    this.lastSeenHost = 0;
    this.hbTimer = null;
    this.watchTimer = null;
    this.openTimer = null;
    this.channel = null;
  }

  // ---- 生命周期 ----

  async setup() {
    if (this.mode === 'local') {
      this.channel = new BroadcastChannel(channelName(this.roomCode));
      this.channel.onmessage = (ev) => this.handleLocalRaw(ev.data);
      this.ready = true;
      this.startHeartbeat();
      this.cb.onReady();
      return;
    }
    await this.setupPeer();
  }

  async setupPeer() {
    const PeerModule = await import('peerjs');
    const Peer = PeerModule.default || PeerModule;
    const opts = {
      host: this.signaling.host,
      port: this.signaling.port,
      secure: !!this.signaling.secure,
      path: this.signaling.path || '/',
      key: this.signaling.key || 'peerjs'
    };

    this.openTimer = setTimeout(() => {
      if (this.ready || this.closed) return;
      this.failSignal(new Error('信令连接超时'));
    }, SIGNAL_TIMEOUT_MS);

    if (this.role === 'host') {
      const hostId = 'xfw-net-' + String(this.roomCode || '').toLowerCase();
      this.peer = new Peer(hostId, opts);
    } else {
      this.peer = new Peer(opts);
    }

    this.peer.on('open', () => {
      if (this.closed) return;
      if (this.role === 'host') {
        this.markReady();
      } else {
        const hostId = 'xfw-net-' + String(this.roomCode || '').toLowerCase();
        const conn = this.peer.connect(hostId, { reliable: true });
        this.masterConn = conn;
        conn.on('open', () => {
          if (this.closed) return;
          this.lastSeenHost = Date.now();
          this.markReady();
        });
        conn.on('data', (data) => this.handlePeerRaw(hostId, data));
        conn.on('close', () => { if (!this.ready) this.failSignal(new Error('连接已关闭')); else this.cb.onPeerClose(hostId); });
        conn.on('error', (err) => { if (!this.ready) this.failSignal(err); else this.cb.onPeerClose(hostId); });
      }
    });

    this.peer.on('connection', (conn) => {
      conn.on('open', () => {
        if (this.closed) return;
        this.conns.set(conn.peer, conn);
        this.lastSeen.set(conn.peer, Date.now());
        this.cb.onPeerOpen(conn.peer, conn);
      });
      conn.on('data', (data) => this.handlePeerRaw(conn.peer, data));
      conn.on('close', () => this.handlePeerDisconnect(conn.peer));
      conn.on('error', () => this.handlePeerDisconnect(conn.peer));
    });

    this.peer.on('error', (err) => {
      const type = err && err.type;
      if (!this.ready) {
        this.failSignal(err);
        return;
      }
      // 已就绪后的连接级错误：交由判死与断线回调处理
      console.warn('[transport] peer error after open:', type, err && err.message);
      if (this.role === 'guest') {
        this.cb.onPeerClose('host');
      } else if (type && UNREACHABLE_TYPES.has(type)) {
        // 房主端收到对端不可达，按断线处理
      }
    });
  }

  markReady() {
    if (this.ready) return;
    this.ready = true;
    if (this.openTimer) { clearTimeout(this.openTimer); this.openTimer = null; }
    this.startHeartbeat();
    this.cb.onReady();
  }

  failSignal(err) {
    if (this.closed) return;
    this.close();
    this.cb.onError('signal_unreachable', SIGNAL_UNREACHABLE_MESSAGE, err);
  }

  // ---- 消息收发 ----

  send(to, envelope) {
    if (this.closed) return false;
    if (this.mode === 'local') {
      this.channel.postMessage({ from: this.myId, to, msg: envelope });
      return true;
    }
    if (this.role === 'host') {
      const conn = this.conns.get(to);
      return this.sendConn(conn, envelope);
    }
    return this.sendConn(this.masterConn, envelope);
  }

  broadcast(envelope) {
    if (this.closed) return;
    if (this.mode === 'local') {
      this.channel.postMessage({ from: this.myId, to: 'all', msg: envelope });
      return;
    }
    if (this.role === 'host') {
      this.conns.forEach((conn) => this.sendConn(conn, envelope));
    } else if (this.masterConn) {
      this.sendConn(this.masterConn, envelope);
    }
  }

  sendConn(conn, envelope) {
    if (!conn || !conn.open) return false;
    try { conn.send(envelope); return true; } catch (e) {
      console.error('[transport] send error', e);
      return false;
    }
  }

  handleLocalRaw(raw) {
    if (!raw || typeof raw !== 'object') return;
    if (raw.from === this.myId) return;
    if (raw.to !== this.myId && raw.to !== 'all') return;
    const env = decode(raw.msg);
    if (!env) return;
    this.cb.onMessage(raw.from, env);
  }

  handlePeerRaw(peerId, data) {
    const env = decode(data);
    if (!env) return;
    const now = Date.now();
    this.lastSeen.set(peerId, now);
    if (this.role === 'guest') this.lastSeenHost = now;
    this.cb.onMessage(peerId, env);
  }

  handlePeerDisconnect(peerId) {
    if (!this.conns.has(peerId)) return;
    this.conns.delete(peerId);
    this.lastSeen.delete(peerId);
    this.cb.onPeerClose(peerId);
  }

  // ---- 心跳与判死 ----

  startHeartbeat() {
    if (this.hbTimer) clearInterval(this.hbTimer);
    this.hbTimer = setInterval(() => {
      if (this.closed) return;
      const ping = encode('ping', { t: Date.now() });
      if (this.role === 'host') this.broadcast(ping);
      else this.send('host', ping);
    }, HEARTBEAT_MS);

    if (this.watchTimer) clearInterval(this.watchTimer);
    this.watchTimer = setInterval(() => {
      if (this.closed) return;
      const now = Date.now();
      if (this.role === 'host') {
        this.conns.forEach((conn, peerId) => {
          const seen = this.lastSeen.get(peerId) || 0;
          if (now - seen > DEAD_MS) this.handlePeerDisconnect(peerId);
        });
      } else {
        if (this.masterConn && this.masterConn.open && now - this.lastSeenHost > DEAD_MS) {
          this.cb.onPeerClose('host');
        }
      }
    }, 1000);
  }

  // 供会话层回包心跳：收到 ping 回 pong，收到 pong 记延迟
  handleHeartbeat(envelope, reply) {
    if (envelope.type === 'ping') {
      reply(encode('pong', { t: envelope.t }));
      return true;
    }
    if (envelope.type === 'pong') {
      const latency = Date.now() - Number(envelope.t || Date.now());
      this.cb.onLatency(latency);
      return true;
    }
    return false;
  }

  notePeerAlive(peerId) {
    this.lastSeen.set(peerId, Date.now());
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    if (this.hbTimer) { clearInterval(this.hbTimer); this.hbTimer = null; }
    if (this.watchTimer) { clearInterval(this.watchTimer); this.watchTimer = null; }
    if (this.openTimer) { clearTimeout(this.openTimer); this.openTimer = null; }
    try { this.conns.forEach((c) => c.close()); } catch (e) {}
    try { if (this.masterConn) this.masterConn.close(); } catch (e) {}
    try { if (this.peer) this.peer.destroy(); } catch (e) {}
    this.conns.clear();
    this.masterConn = null;
    this.peer = null;
    if (this.channel) { try { this.channel.close(); } catch (e) {} this.channel = null; }
  }
}
