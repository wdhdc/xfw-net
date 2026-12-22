export function fmt(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '¥0';
  return '¥' + Math.round(n).toLocaleString('zh-CN');
}

export function fmtSigned(v) {
  const n = Number(v);
  const s = fmt(Math.abs(n));
  if (n > 0) return '+' + s;
  if (n < 0) return '-' + s;
  return s;
}

export function pct(mult) {
  const m = Number(mult) || 1;
  return ((m - 1) * 100).toFixed(1) + '%';
}

export function pctSigned(mult) {
  const m = Number(mult) || 1;
  const v = (m - 1) * 100;
  return (v >= 0 ? '+' : '') + v.toFixed(1) + '%';
}

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{1F1E6}-\u{1F1FF}]/gu;

export function stripEmoji(v) {
  return String(v == null ? '' : v)
    .replace(EMOJI, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
