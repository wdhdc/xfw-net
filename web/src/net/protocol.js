// 联机协议信封（契约 v1，冻结）
// 信封结构：{ v: 1, type, ...payload }
// 未知类型、版本不符、结构非法一律丢弃，不抛错。

export const PROTOCOL_VERSION = 1;

export const MESSAGE_TYPES = [
  'hello',
  'hello_ack',
  'seats',
  'game_start',
  'state_sync',
  'action',
  'action_result',
  'info',
  'banner',
  'event',
  'ping',
  'pong',
  'leave',
  'host_left',
  'error'
];

// 封包：type 为协议消息名，payload 为其余字段
export function encode(type, payload = {}) {
  return { v: PROTOCOL_VERSION, type, ...payload };
}

// 解包校验：合法返回信封对象，非法返回 null（调用方直接丢弃）
export function decode(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.v !== PROTOCOL_VERSION) return null;
  if (typeof raw.type !== 'string') return null;
  if (!MESSAGE_TYPES.includes(raw.type)) return null;
  return raw;
}
