import { useState } from 'react';
import { Online, useOnline } from '../net';
import { initials } from './ui';
import '../styles/lobby.css';

const DIFF_OPTIONS = [
  { value: 'easy', label: '简单' },
  { value: 'medium', label: '普通' },
  { value: 'hard', label: '困难' }
];

const DIFF_LABEL = { easy: '简单', medium: '普通', hard: '困难' };

const MODE_LABEL = {
  local: '同机 · 同一台电脑开两个标签页',
  p2p: '跨设备 · 通过网络连接'
};

export default function LobbyScreen({ onHome }) {
  const online = useOnline();

  const [name, setName] = useState(() => localStorage.getItem('xfw_net_name') || '');
  const [mode, setMode] = useState('local');
  const [tab, setTab] = useState('create');
  const [code, setCode] = useState('');
  const [totalRounds, setTotalRounds] = useState(20);
  const [aiCount, setAiCount] = useState(1);
  const [aiDifficulty, setAiDifficulty] = useState('medium');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const inRoom = ['in_room', 'starting'].includes(online.status);
  const connecting = online.status === 'connecting';
  const error = online.error;
  const submitting = busy || connecting;

  function persistName(n) {
    localStorage.setItem('xfw_net_name', n);
  }

  async function host() {
    const n = name.trim() || '玩家';
    persistName(n);
    setBusy(true);
    try {
      await Online.host({
        name: n,
        mode,
        totalRounds,
        aiCount,
        aiDifficulty
      });
    } catch (e) {
      // 连接失败落到 online.error，由下方错误条展示
    } finally {
      setBusy(false);
    }
  }

  async function join() {
    const n = name.trim() || '玩家';
    const c = code.trim().toUpperCase();
    persistName(n);
    if (c.length !== 4) return;
    setBusy(true);
    try {
      await Online.join({ name: n, code: c, mode });
    } catch (e) {
      // 同上
    } finally {
      setBusy(false);
    }
  }

  function leaveToHome() {
    Online.leave();
    onHome();
  }

  async function copyCode() {
    const c = online.roomCode || '';
    if (!c) return;
    try {
      await navigator.clipboard.writeText(c);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = c;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="lobby">
      <div className="page-head reveal" style={{ '--i': 0 }}>
        <button className="back-link" onClick={leaveToHome}>← 主页</button>
        <div className="page-head-main">
          <h2>联机对战</h2>
          <p>{inRoom ? MODE_LABEL[online.mode] || '联机房间' : '建房或凭房号加入'}</p>
        </div>
      </div>

      {!inRoom && (
        <>
          <div className="form-card reveal" style={{ '--i': 1 }}>
            <div className="field">
              <label>昵称</label>
              <input
                className="text-input"
                maxLength={8}
                placeholder="取个名字进房间"
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </div>

            <div className="field">
              <label>联机方式</label>
              <div className="seg">
                <button className={`seg-btn ${mode === 'local' ? 'on' : ''}`} onClick={() => setMode('local')}>同机</button>
                <button className={`seg-btn ${mode === 'p2p' ? 'on' : ''}`} onClick={() => setMode('p2p')}>跨设备</button>
              </div>
              <small>{mode === 'local' ? '同一台电脑、同源的两个标签页即可，不经过网络' : '跨设备通过信令服务器连接，连不上时建议改用同机模式'}</small>
            </div>
          </div>

          <div className="form-card reveal" style={{ '--i': 2 }}>
            <div className="tabs lobby-tabs">
              <button className={`tab ${tab === 'create' ? 'on' : ''}`} onClick={() => setTab('create')}>创建房间</button>
              <button className={`tab ${tab === 'join' ? 'on' : ''}`} onClick={() => setTab('join')}>加入房间</button>
            </div>

            {tab === 'create' ? (
              <>
                <div className="field">
                  <label>总轮数</label>
                  <div className="stepper">
                    <button className="step-btn" onClick={() => setTotalRounds(v => Math.max(5, v - 5))} aria-label="减少轮数">−</button>
                    <span className="stepper-val wide" key={totalRounds}>{totalRounds}</span>
                    <button className="step-btn" onClick={() => setTotalRounds(v => Math.min(60, v + 5))} aria-label="增加轮数">+</button>
                  </div>
                  <small>5 到 60 轮，每轮都要收盘一次</small>
                </div>

                <div className="field">
                  <label>场内 AI</label>
                  <div className="stepper">
                    <button className="step-btn" onClick={() => setAiCount(v => Math.max(0, v - 1))} aria-label="减少 AI">−</button>
                    <span className="stepper-val" key={aiCount}>{aiCount}</span>
                    <button className="step-btn" onClick={() => setAiCount(v => Math.min(3, v + 1))} aria-label="增加 AI">+</button>
                  </div>
                  <small>0 到 3 个，真人不满员时由 AI 补位</small>
                </div>

                <div className="field">
                  <label>AI 难度</label>
                  <div className="seg">
                    {DIFF_OPTIONS.map(o => (
                      <button key={o.value} className={`seg-btn ${aiDifficulty === o.value ? 'on' : ''}`} onClick={() => setAiDifficulty(o.value)}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                  <small>选「困难」会走神经网络模型，模型缺失时退回规则策略</small>
                </div>

                <div className="lobby-actions">
                  <button className="btn btn-primary btn-block" disabled={submitting} onClick={host}>
                    {connecting ? '正在建房…' : '创建房间'}
                    <span className="btn-arrow">→</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="field">
                  <label>房号</label>
                  <input
                    className="text-input lobby-code-input"
                    maxLength={4}
                    placeholder="4 位房号"
                    value={code}
                    onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  />
                  <small>向房主索取 4 位房号，大小写不区分</small>
                </div>

                <div className="lobby-actions">
                  <button className="btn btn-primary btn-block" disabled={submitting || code.trim().length !== 4} onClick={join}>
                    {connecting ? '正在加入…' : '加入房间'}
                    <span className="btn-arrow">→</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {inRoom && (
        <div className="panel reveal" style={{ '--i': 1 }}>
          <div className="room-code-block">
            <div>
              <div className="room-code-label">房号</div>
              <div className="room-code">{online.roomCode || '————'}</div>
            </div>
            <div className="room-code-side">
              <button className="btn btn-sm" onClick={copyCode} disabled={!online.roomCode}>
                {copied ? '已复制' : '复制房号'}
              </button>
              <span className="room-mode-tag">{MODE_LABEL[online.mode] || ''}</span>
            </div>
          </div>

          <div className="seat-list">
            {[...online.seats]
              .sort((a, b) => a.seat - b.seat)
              .map(s => (
                <div
                  key={s.playerId != null ? s.playerId : `seat-${s.seat}`}
                  className={`seat-row ${online.self && s.playerId === online.self.playerId ? 'is-self' : ''}`}
                >
                  <span className={`monogram ${s.isAI ? 'ai' : ''}`}>{initials(s.name)}</span>
                  <span className="seat-name">
                    {s.name}
                    {online.self && s.playerId === online.self.playerId && <em className="seat-self-tag">我</em>}
                  </span>
                  <span className="seat-tags">
                    {s.isHost && <span className="tag-mini">房主</span>}
                    {s.isAI
                      ? <span className="tag-mini ai">AI · {DIFF_LABEL[online.config.aiDifficulty] || '随机'}</span>
                      : <span className="tag-mini human">真人</span>}
                  </span>
                  <span className={`seat-state ${s.isAI ? 'ai' : s.connected ? 'on' : 'off'}`}>
                    {s.isAI ? '席位' : s.connected ? '在线' : '离线'}
                  </span>
                </div>
              ))}
            {online.seats.length === 0 && <div className="seat-empty">还没有人入座</div>}
          </div>

          <div className="lobby-summary">
            <span>{online.config.totalRounds} 轮</span>
            <span className="dot-sep" />
            <span>{online.config.aiCount} 个 AI</span>
            <span className="dot-sep" />
            <span>{DIFF_LABEL[online.config.aiDifficulty] || '普通'}</span>
          </div>

          <div className="lobby-actions">
            {online.isHost ? (
              <button className="btn btn-primary btn-block" disabled={online.status === 'starting'} onClick={() => Online.startGame()}>
                {online.status === 'starting' ? '开局中…' : '开始对局'}
                <span className="btn-arrow">→</span>
              </button>
            ) : (
              <div className="wait-row">
                <span className="status-pill active">等待房主开始</span>
                <span className="wait-note">开局后会自动进入对局页</span>
              </div>
            )}
            <button className="btn btn-quiet btn-block" onClick={leaveToHome}>离开房间</button>
          </div>
        </div>
      )}

      {error && (
        <div className="lobby-error reveal" style={{ '--i': 3 }}>
          <span className="notice-msg">{error.message}</span>
          <button className="btn btn-sm" onClick={leaveToHome}>返回大厅</button>
        </div>
      )}

      <p className="notice reveal" style={{ '--i': 4 }}>
        房间由房主浏览器运行引擎，其他人只操作自己的回合；房主关闭页面，房间随即结束。
      </p>
    </div>
  );
}
