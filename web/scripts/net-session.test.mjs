// 联机内核 Node 层自测（同机 BroadcastChannel，不依赖浏览器 / PeerJS 信令）
// 运行：node scripts/net-session.test.mjs
// 覆盖：建房/加入握手、座位同步、state_sync 下发、动作校验回包、被拒原因、
//       按 playerId 重连回原座位、房主离开广播 host_left、信封校验。

import { Session, ERROR_MESSAGES } from '../src/net/session.js';
import { encode, decode, MESSAGE_TYPES } from '../src/net/protocol.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function assert(cond, label) {
  if (cond) { console.log('  PASS  ' + label); }
  else { failures++; console.log('  FAIL  ' + label); }
}

function makeBridge() {
  return {
    mode: 'local',
    state: null,
    snapshot: { gameActive: true, decisionState: 'idle', decidingPlayerId: null, players: [] },
    actions: [],
    appliedState: [],
    remote: [],
    eventFns: [],
    subFns: [],
    nextResult: null,
    setMode(m) { this.mode = m; },
    getMode() { return this.mode; },
    setSelf() {},
    setSeats() {},
    serializeState() { return this.state; },
    applyState(s) { this.appliedState.push(s); this.state = JSON.parse(JSON.stringify(s)); },
    configureOnlineGame(c) { this.config = c; },
    applyAction(pid, type, data) {
      this.actions.push({ pid, type, data });
      return this.nextResult || { ok: true };
    },
    showRemoteInfo(t, b) { this.remote.push({ kind: 'info', t, b }); },
    showRemoteBanner(t, ty, ti) { this.remote.push({ kind: 'banner', t, ty, ti }); },
    showRemoteEvent(e) { this.remote.push({ kind: 'event', e }); },
    onEvent(fn) { this.eventFns.push(fn); return () => {}; },
    subscribe(fn) { this.subFns.push(fn); return () => {}; },
    getSnapshot() { return this.snapshot; },
    startDecision(pid) { this.started = pid; }
  };
}

function makeHooks() {
  const state = { status: 'idle', seats: [], self: null, error: null, actionError: null };
  const hooks = {
    patch(p) { Object.assign(state, p); },
    fail(code, message) { state.status = 'error'; state.error = { code, message }; }
  };
  return { state, hooks };
}

async function main() {
  console.log('== 协议信封校验 ==');
  assert(decode({ v: 1, type: 'ping' }) !== null, '合法信封通过');
  assert(decode({ v: 2, type: 'ping' }) === null, '版本不符丢弃');
  assert(decode({ v: 1, type: 'invest' }) === null, '未知类型丢弃');
  assert(decode(null) === null, '空消息丢弃');
  assert(MESSAGE_TYPES.includes('state_sync') && MESSAGE_TYPES.includes('host_left'), '消息类型表完整');

  console.log('== 建房 / 加入握手（同机） ==');
  const hb = makeBridge();
  const h = makeHooks();
  const host = new Session({ bridge: hb, hooks: h.hooks });
  await host.host({ name: '房主', mode: 'local', totalRounds: 5, aiCount: 0, aiDifficulty: 'medium' });
  await sleep(30);
  assert(h.state.status === 'in_room', '房主进入大厅');
  assert(h.state.isHost === true, '房主标记 isHost');
  assert(h.state.seats.length === 1 && h.state.seats[0].seat === 0, '座位 0 恒为房主');
  assert(/^[A-HJKMNP-Z2-9]{4}$/.test(h.state.roomCode), '房号 4 位无歧义大写字符');

  const gb = makeBridge();
  const g = makeHooks();
  const guest = new Session({ bridge: gb, hooks: g.hooks });
  await guest.join({ name: '客人', code: h.state.roomCode, mode: 'local' });
  await sleep(30);
  assert(g.state.status === 'in_room', '客人进入大厅');
  assert(g.state.self && g.state.self.playerId === 1, '客人分配 playerId=1');
  assert(g.state.seats.length === 2, '客人座位表含双方');
  await sleep(30);
  assert(h.state.seats.length === 2, '房主座位表同步到客人');

  console.log('== 开局与 state_sync 下发 ==');
  host.inGame = true;
  hb.state = { round: 2, players: [{ id: 0 }, { id: 1 }], decisionState: 'idle' };
  host.broadcastStateSync();
  await sleep(30);
  assert(gb.appliedState.length === 1, '客人收到并应用全量 state_sync');
  assert(g.state.status === 'playing', '客人状态进入 playing');

  console.log('== 动作校验与回包 ==');
  guest.sendAction('invest', { playerId: 1, stockType: 'A', shares: 5 });
  await sleep(30);
  const acted = hb.actions.find(a => a.type === 'invest' && a.pid === 1);
  assert(!!acted, '房主收到客人动作并按座位校验');
  assert(g.state.actionError == null, '成功动作无错误提示');

  hb.nextResult = { ok: false, reason: '现在不是你的回合' };
  guest.sendAction('makePrediction', { playerId: 1, key: 'A', direction: 'up', amount: 100 });
  await sleep(30);
  assert(g.state.actionError === '现在不是你的回合', '被拒动作回传中文原因');

  console.log('== 客人重连（按 playerId 匹配原座位） ==');
  guest.leave();
  await sleep(20);

  const gb2 = makeBridge();
  const g2 = makeHooks();
  const guest2 = new Session({ bridge: gb2, hooks: g2.hooks });
  await guest2.join({ name: '客人', code: h.state.roomCode, mode: 'local', playerId: 1 });
  await sleep(30);
  assert(g2.state.self && g2.state.self.playerId === 1, '重连回到原 playerId 座位');
  assert(g2.state.seats.length === 2, '重连后座位表完整');

  console.log('== 房主离开 ==');
  host.leave();
  await sleep(30);
  assert(g2.state.status === 'error' && g2.state.error.code === 'host_left', '客人收到 host_left 失败文案');
  assert(ERROR_MESSAGES.host_left && ERROR_MESSAGES.room_full && ERROR_MESSAGES.in_game, '错误码文案齐全');

  guest2.leave();

  console.log(failures === 0 ? '\n全部通过' : `\n${failures} 项失败`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
