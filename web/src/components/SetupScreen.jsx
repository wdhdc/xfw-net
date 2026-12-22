import { useState } from 'react';

const DIFF_OPTIONS = [
  { value: 'random', label: '随机' },
  { value: 'easy', label: '简单' },
  { value: 'medium', label: '普通' },
  { value: 'hard', label: '困难' }
];

const SPEED_OPTIONS = [
  { value: 'fast', label: '快', min: 1, max: 2 },
  { value: 'normal', label: '中', min: 2, max: 4 },
  { value: 'slow', label: '慢', min: 4, max: 7 }
];

const DIFF_TEXT = { random: '随机', easy: '简单', medium: '普通', hard: '困难 · 神经网络' };

export default function SetupScreen({ onStart, onBack }) {
  const [humanCount, setHumanCount] = useState(1);
  const [aiCount, setAiCount] = useState(1);
  const [totalRounds, setTotalRounds] = useState(60);
  const [difficulty, setDifficulty] = useState('random');
  const [speed, setSpeed] = useState('normal');
  const [names, setNames] = useState(['玩家1', '玩家2', '玩家3', '玩家4']);

  function start() {
    const sp = SPEED_OPTIONS.find(s => s.value === speed) || SPEED_OPTIONS[1];
    onStart({
      humanCount: Math.max(1, Math.min(4, humanCount)),
      aiCount: Math.max(0, Math.min(3, aiCount)),
      totalRounds: Math.max(10, Math.min(200, totalRounds)),
      aiDifficulty: difficulty,
      aiThinkMin: sp.min,
      aiThinkMax: sp.max,
      humanNames: names.slice(0, humanCount).map((n, idx) => n.trim() || ('玩家' + (idx + 1)))
    });
  }

  return (
    <div className="setup">
      <div className="page-head reveal" style={{ '--i': 0 }}>
        <button className="back-link" onClick={onBack}>← 主页</button>
        <div className="page-head-main">
          <h2>开局设置</h2>
          <p>单机对局 · 所有选项随时可以重来</p>
        </div>
      </div>

      <div className="form-card reveal" style={{ '--i': 1 }}>
        <div className="field">
          <label>真人玩家</label>
          <div className="stepper">
            <button className="step-btn" onClick={() => setHumanCount(v => Math.max(1, v - 1))} aria-label="减少真人玩家">−</button>
            <span className="stepper-val" key={humanCount}>{humanCount}</span>
            <button className="step-btn" onClick={() => setHumanCount(v => Math.min(4, v + 1))} aria-label="增加真人玩家">+</button>
          </div>
          <small>1 到 4 人</small>
        </div>

        <div className="field">
          <label>场内 AI</label>
          <div className="stepper">
            <button className="step-btn" onClick={() => setAiCount(v => Math.max(0, v - 1))} aria-label="减少 AI">−</button>
            <span className="stepper-val" key={aiCount}>{aiCount}</span>
            <button className="step-btn" onClick={() => setAiCount(v => Math.min(3, v + 1))} aria-label="增加 AI">+</button>
          </div>
          <small>0 到 3 个，加上真人最多 6 席</small>
        </div>

        <div className="field">
          <label>总轮数</label>
          <div className="stepper">
            <button className="step-btn" onClick={() => setTotalRounds(v => Math.max(10, v - 5))} aria-label="减少轮数">−</button>
            <span className="stepper-val wide" key={totalRounds}>{totalRounds}</span>
            <button className="step-btn" onClick={() => setTotalRounds(v => Math.min(200, v + 5))} aria-label="增加轮数">+</button>
          </div>
          <small>10 到 200 轮，每轮都要收盘一次</small>
        </div>

        <div className="field">
          <label>AI 难度</label>
          <div className="seg">
            {DIFF_OPTIONS.map(o => (
              <button key={o.value} className={`seg-btn ${difficulty === o.value ? 'on' : ''}`} onClick={() => setDifficulty(o.value)}>
                {o.label}
              </button>
            ))}
          </div>
          <small>选“困难”会走神经网络模型；其余走原来的规则策略</small>
        </div>

        <div className="field">
          <label>AI 思考速度</label>
          <div className="seg">
            {SPEED_OPTIONS.map(o => (
              <button key={o.value} className={`seg-btn ${speed === o.value ? 'on' : ''}`} onClick={() => setSpeed(o.value)}>
                {o.label}
              </button>
            ))}
          </div>
          <small>只影响 AI 出手之间的停顿</small>
        </div>
      </div>

      <div className="form-card reveal" style={{ '--i': 2 }}>
        {Array.from({ length: humanCount }).map((_, i) => (
          <div className="field" key={i}>
            <label>玩家 {i + 1} 的名字</label>
            <input
              className="text-input"
              value={names[i]}
              maxLength={8}
              onChange={e => setNames(ns => { const c = ns.slice(); c[i] = e.target.value; return c; })}
            />
          </div>
        ))}
      </div>

      <div className="setup-summary reveal" style={{ '--i': 3 }}>
        <span>{humanCount} 位真人</span>
        <span className="dot-sep" />
        <span>{aiCount} 个 AI</span>
        <span className="dot-sep" />
        <span>{totalRounds} 轮</span>
        <span className="dot-sep" />
        <span>{DIFF_TEXT[difficulty]}</span>
      </div>

      <button className="btn btn-primary btn-block reveal" style={{ '--i': 4 }} onClick={start}>
        开始这局
        <span className="btn-arrow">→</span>
      </button>

      <p className="notice reveal" style={{ '--i': 5 }}>
        场外 AI（外接大模型）在这个版本里已经删除。模型文件读不到时，困难的 AI 会自动退回规则策略，不会卡住对局。
      </p>
    </div>
  );
}
