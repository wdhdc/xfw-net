// 联机对外入口（契约 v1，B/C 只依赖本文件）
// 单机路径（local）下 game.* 直接转发 XFW，行为与旧版一致；
// 联机路径：master 房主直调引擎，player 客人把动作封装成 action 发回房主。
import { useSyncExternalStore } from 'react';
import { Session, ERROR_MESSAGES } from './session.js';

const initialConfig = { totalRounds: 20, aiCount: 1, aiDifficulty: 'medium' };

function initialState() {
  return {
    status: 'idle',
    mode: null,
    roomCode: null,
    isHost: false,
    self: null,
    seats: [],
    config: { ...initialConfig },
    error: null,
    actionError: null,
    transport: null,
    latency: null,
    myTurn: false
  };
}

let state = initialState();
let listeners = [];
let session = null;

function emit() {
  for (const fn of listeners) { try { fn(); } catch (e) { console.error('[net] listener', e); } }
}

export function setState(patch) {
  state = { ...state, ...patch };
  emit();
}

export function subscribe(fn) {
  listeners.push(fn);
  return () => { listeners = listeners.filter(f => f !== fn); };
}

export function getState() { return state; }

export function useOnline() {
  return useSyncExternalStore(subscribe, getState, getState);
}

function getXFW() {
  return (typeof window !== 'undefined' && window.XFW) || null;
}

// 适配层：把 window.XFW.net 与引擎 api 包装成 session 可用的 bridge 接口
function makeBridge() {
  const xfw = getXFW();
  const net = xfw && xfw.net ? xfw.net : null;
  return {
    setMode: (m) => { if (net) net.setMode(m); },
    getMode: () => (net && typeof net.getMode === 'function') ? net.getMode() : 'local',
    setSelf: (s) => { if (net) net.setSelf(s); },
    setSeats: (s) => { if (net) net.setSeats(s); },
    serializeState: () => (net ? net.serializeState() : null),
    applyState: (s) => { if (net) net.applyState(s); },
    configureOnlineGame: (c) => { if (net) net.configureOnlineGame(c); },
    applyAction: (pid, type, data) => (net ? net.applyAction(pid, type, data) : { ok: false, reason: '桥接未就绪' }),
    showRemoteInfo: (t, b) => { if (net) net.showRemoteInfo(t, b); },
    showRemoteBanner: (t, ty, ti) => { if (net) net.showRemoteBanner(t, ty, ti); },
    showRemoteEvent: (e) => { if (net) net.showRemoteEvent(e); },
    onEvent: (fn) => (net && typeof net.onEvent === 'function') ? net.onEvent(fn) : () => {},
    subscribe: (fn) => (xfw && typeof xfw.subscribe === 'function') ? xfw.subscribe(fn) : () => {},
    getSnapshot: () => (xfw ? xfw.getSnapshot() : null),
    startDecision: (pid) => { if (xfw) xfw.startDecision(pid); }
  };
}

function ensureSession() {
  if (!session) {
    session = new Session({
      bridge: makeBridge(),
      hooks: {
        patch: (patch) => setState(patch),
        fail: (code, message) => setState({
          status: 'error',
          error: { code, message: message || ERROR_MESSAGES[code] || ERROR_MESSAGES.transport }
        })
      }
    });
  }
  return session;
}

function resetSession() {
  if (session) { try { session.cleanup(); } catch (e) {} }
  session = null;
}

export const Online = {
  subscribe,
  getState,

  async host(opts = {}) {
    resetSession();
    const s = ensureSession();
    try {
      await s.host(opts);
    } catch (e) {
      console.error('[net] host failed', e);
      setState({ status: 'error', error: { code: 'transport', message: e && e.message || ERROR_MESSAGES.transport } });
    }
  },

  async join(opts = {}) {
    resetSession();
    const s = ensureSession();
    try {
      await s.join(opts);
    } catch (e) {
      console.error('[net] join failed', e);
      setState({ status: 'error', error: { code: 'transport', message: e && e.message || ERROR_MESSAGES.transport } });
    }
  },

  leave() {
    if (session) session.leave();
    resetSession();
    setState(initialState());
  },

  startGame() {
    if (session) session.startGame();
  },

  updateConfig(patch) {
    if (session) session.updateConfig(patch);
  },

  skipTurn() {
    if (session) session.skipTurn();
  },

  rejoinSaved() {
    if (session) return;
    const s = ensureSession();
    s.rejoinSaved();
  },

  sendAction(actionType, data) {
    if (session) session.sendAction(actionType, data);
  }
};

// ---- 动作统一入口 ----

function currentMode() {
  const xfw = getXFW();
  if (xfw && xfw.net && typeof xfw.net.getMode === 'function') return xfw.net.getMode();
  return 'local';
}

function actionData(type, args) {
  switch (type) {
    case 'invest':
    case 'withdraw':
      return { playerId: args[0], stockType: args[1], shares: args[2] };
    case 'buyLottery':
      return { playerId: args[0], lotteryId: args[1], quantity: args[2] };
    case 'createCustomStock':
      return { playerId: args[0], name: args[1], amount: args[2], risk: args[3], volPercent: args[4] };
    case 'revokeCustomStock':
      return { playerId: args[0], stockId: args[1] };
    case 'investCustomStock':
    case 'withdrawCustomStock':
      return { playerId: args[0], stockId: args[1], amount: args[2] };
    case 'makePrediction':
      return { playerId: args[0], key: args[1], direction: args[2], amount: args[3] };
    case 'undoPrediction':
    case 'completeDecision':
    case 'cancelDecision':
      return { playerId: args[0] };
    default:
      return { playerId: args[0] };
  }
}

function route(type, args) {
  const m = currentMode();
  if (m === 'player') {
    Online.sendAction(type, actionData(type, args));
    return;
  }
  const xfw = getXFW();
  const fn = xfw && xfw[type];
  if (typeof fn === 'function') fn(...args);
}

export const game = {
  invest: (...a) => route('invest', a),
  withdraw: (...a) => route('withdraw', a),
  buyLottery: (...a) => route('buyLottery', a),
  createCustomStock: (...a) => route('createCustomStock', a),
  revokeCustomStock: (...a) => route('revokeCustomStock', a),
  investCustomStock: (...a) => route('investCustomStock', a),
  withdrawCustomStock: (...a) => route('withdrawCustomStock', a),
  makePrediction: (...a) => route('makePrediction', a),
  undoPrediction: (...a) => route('undoPrediction', a),
  // 联机下回合由房主驱动，startDecision 不经过客人/房主手动入口
  startDecision: (pid) => { if (currentMode() === 'local') route('startDecision', [pid]); },
  completeDecision: (...a) => route('completeDecision', a),
  cancelDecision: (...a) => route('cancelDecision', a),
  closeMarket: () => {
    if (currentMode() === 'player') { setState({ actionError: '等待房主收盘' }); return; }
    route('closeMarket', []);
  },
  endGame: () => {
    if (currentMode() === 'player') return;
    route('endGame', []);
  }
};

export function isOnline() {
  return ['in_room', 'starting', 'playing', 'reconnecting'].includes(state.status);
}
