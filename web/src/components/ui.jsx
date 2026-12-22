import { useEffect, useRef, useState } from 'react';
import { fmt } from '../game/format';

/* 数字滚动：只做一次缓出，时长随变化幅度变化，不做无限动画 */
export function AnimatedNumber({ value, format = fmt, className = '' }) {
  const target = Number(value) || 0;
  const shown = useRef(target);
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    const from = shown.current;
    if (from === target) return;
    let raf = 0;
    const t0 = performance.now();
    const dur = Math.min(640, 180 + (Math.abs(target - from) / Math.max(1, Math.abs(from))) * 320);
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      const v = from + (target - from) * e;
      shown.current = v;
      setDisplay(v);
      if (k < 1) raf = requestAnimationFrame(step);
      else { shown.current = target; setDisplay(target); }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  return <span className={className}>{format(Math.round(display))}</span>;
}

/* 价格变动后闪一下底色，代替浮夸的涨跌光效 */
export function usePriceFlash(value) {
  const prev = useRef(value);
  const [flash, setFlash] = useState('');

  useEffect(() => {
    if (prev.current === value) return;
    setFlash(value > prev.current ? 'flash-up' : 'flash-down');
    prev.current = value;
    const t = setTimeout(() => setFlash(''), 760);
    return () => clearTimeout(t);
  }, [value]);

  return flash;
}

/* 迷你走势：路径一次性描出，数据更新时重播 */
export function Sparkline({ data, tone = 'flat', width = 118, height = 26 }) {
  const pts = (data && data.length >= 2)
    ? data
    : (data && data.length === 1 ? [data[0], data[0]] : [{ value: 100 }, { value: 100 }]);
  const values = pts.map(p => Number(p.value) || 0);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = (max - min) || 1;
  const step = width / Math.max(1, pts.length - 1);
  const coords = values.map((v, i) => {
    const x = i * step;
    const y = height - 2 - ((v - min) / range) * (height - 4);
    return [x, y];
  });
  const d = coords.map((c, i) => (i === 0 ? `M${c[0].toFixed(1)},${c[1].toFixed(1)}` : `L${c[0].toFixed(1)},${c[1].toFixed(1)}`)).join(' ');
  const last = coords[coords.length - 1];

  return (
    <svg className={`spark spark-${tone}`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <path className="spark-line" d={d} pathLength="1" fill="none" strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round" key={pts.length} />
      <circle className="spark-dot" cx={last[0]} cy={last[1]} r="1.6" key={`d${pts.length}`} />
    </svg>
  );
}

/* 面板折叠：用 grid-template-rows 过渡，不需要测高度 */
export function Collapse({ open, children }) {
  return (
    <div className={`collapse ${open ? '' : 'closed'}`}>
      <div>{children}</div>
    </div>
  );
}

export function Kicker({ children }) {
  return <div className="kicker">{children}</div>;
}

export function initials(name) {
  const s = String(name || '?').trim();
  if (!s) return '?';
  const cjk = s.replace(/[^\u3400-\u9fff]/g, '');
  if (cjk) return cjk.slice(0, 2);
  const ascii = s.match(/[A-Za-z0-9]/g);
  if (ascii && ascii.length >= 1) return ascii.slice(0, 2).join('').toUpperCase();
  return s.slice(0, 1);
}
