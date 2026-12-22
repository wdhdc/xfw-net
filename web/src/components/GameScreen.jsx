import { useEffect, useState } from 'react';
import { XFW } from '../game/client';
import { useOnline, game, isOnline } from '../net';
import { fmt, pctSigned, stripEmoji } from '../game/format';
import StockCard from './StockCard.jsx';
import PlayerCard from './PlayerCard.jsx';
import { AnimatedNumber, Collapse } from './ui';

const SERIES = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];

export default function GameScreen({ snapshot, onBackToMenu, onNewGame, modelState }) {
  const online = useOnline();
  const onlineSession = isOnline();
  const isGuest = onlineSession && !online.isHost;
  const selfId = onlineSession && online.self ? online.self.playerId : null;

  const [showLogs, setShowLogs] = useState(true);
  const [showChart, setShowChart] = useState(true);

  const activePlayers = snapshot.players.filter(p => !p.bankrupt);
  const doneCount = activePlayers.filter(p => p.decisionStatus === 'done').length;
  const totalActive = activePlayers.length;

  const sorted = [...snapshot.players].sort((a, b) => {
    if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
    return b.totalAssets - a.totalAssets;
  });

  const allStocks = [
    ...snapshot.stocks,
    ...snapshot.customStocks.filter(cs => !cs.revoked)
  ];

  const humanPending = snapshot.players.some(p => p.isHuman && !p.bankrupt && p.decisionStatus !== 'done');
  const nextAI = snapshot.players.find(p => p.isAI && !p.bankrupt && p.decisionStatus !== 'done');

  /* AI 不会自己开始回合：真人全部决策完，替它按一下「决策」；客人侧不驱动 AI */
  useEffect(() => {
    if (isGuest) return;
    if (snapshot.decisionState !== 'idle' || !nextAI || humanPending) return;
    const id = nextAI.id;
    const t = setTimeout(() => game.startDecision(id), 700);
    return () => clearTimeout(t);
  }, [isGuest, snapshot.decisionState, snapshot.round, humanPending, nextAI && nextAI.id, nextAI && nextAI.decisionStatus]);

  return (
    <div className="game">
      <div className="status-strip reveal" style={{ '--i': 0 }}>
        <div className="status-cell">
          <span className="label">轮次</span>
          <span className="value">
            <span key={snapshot.round} className="round-pop">{snapshot.round}</span>
            <em>/ {snapshot.totalRounds}</em>
          </span>
        </div>
        <div className="status-cell">
          <span className="label">银行资产</span>
          <span className="value"><AnimatedNumber value={snapshot.bankAssets} /></span>
        </div>
        <div className="status-cell">
          <span className="label">已决策</span>
          <span className="value">
            {doneCount}
            <em>/ {totalActive}</em>
          </span>
        </div>
        <div className="status-cell">
          <span className="label">市场情绪</span>
          <span className={`value ${sentimentTone(snapshot.marketSentiment)}`}>
            {sentimentText(snapshot.marketSentiment)}
            <em>{Math.round((snapshot.marketSentiment || 0.5) * 100)}</em>
          </span>
          <span className="meter">
            <i style={{ width: `${Math.round((snapshot.marketSentiment || 0.5) * 100)}%` }} />
          </span>
        </div>
        {snapshot.currentDarkHorse && (
          <div className="status-cell">
            <span className="label">本轮黑马</span>
            <span className="value accent">{snapshot.currentDarkHorse.name}</span>
            <span className="meter"><i style={{ width: '100%' }} /></span>
          </div>
        )}
      </div>

      <div className="ticker" aria-hidden="true">
        <div className="ticker-track">
          {[...allStocks, ...allStocks].map((s, i) => {
            const mult = s.recentMultiplier || 1;
            const tone = mult > 1.0001 ? 'up' : mult < 0.9999 ? 'down' : 'flat';
            return (
              <span className="ticker-item" key={`${s.key || 'c' + s.id}-${i}`}>
                <span className="t-code">{s.key || 'CS' + s.id}</span>
                <span className="t-name">{s.name}</span>
                <span className="t-price">{fmt(s.price)}</span>
                <span className={`t-pct ${tone}`}>{pctSigned(mult)}</span>
              </span>
            );
          })}
        </div>
      </div>

      <div className="game-controls reveal" style={{ '--i': 1 }}>
        {isGuest ? (
          <>
            <button className="btn btn-accent" disabled>收盘结算</button>
            <span className="guest-note">等待房主收盘</span>
          </>
        ) : (
          <button className="btn btn-accent" disabled={!snapshot.allDone} onClick={() => game.closeMarket()}>
            收盘结算
          </button>
        )}
        {!isGuest && <button className="btn" onClick={() => XFW.saveGame()}>保存</button>}
        {!isGuest && (
          <button className="btn btn-quiet" onClick={() => { if (confirm('确定结束当前对局？')) game.endGame(); }}>结束</button>
        )}
        <span className="spacer" />
        <button className="link-btn" onClick={onNewGame}>新游戏</button>
        <button className="link-btn" onClick={onBackToMenu}>主页</button>
      </div>

      <div className="game-layout">
        <div className="game-main">
          <section className="panel reveal" style={{ '--i': 2 }}>
            <div className="panel-head">
              <h3>行情</h3>
              <span className="meta">每轮收盘后跳动 · {allStocks.length} 只</span>
            </div>
            <div className="quote-wrap">
              <table className="quote-table">
                <thead>
                  <tr>
                    <th>代码</th>
                    <th>名称</th>
                    <th className="num">现价</th>
                    <th className="num">本轮</th>
                    <th className="spark-col">走势</th>
                  </tr>
                </thead>
                <tbody>
                  {allStocks.map(s => (
                    <StockCard
                      key={s.key || 'c' + s.id}
                      stock={s}
                      custom={!s.key}
                      darkHorse={snapshot.currentDarkHorse}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel reveal" style={{ '--i': 3 }}>
            <div className="panel-head">
              <h3>玩家</h3>
              <span className="meta">点「决策」进入交易面板</span>
            </div>
            <div className="player-list">
              {snapshot.players.map(p => (
                <PlayerCard
                  key={p.id}
                  player={p}
                  snapshot={snapshot}
                  onlineSession={onlineSession}
                  isGuest={isGuest}
                  selfId={selfId}
                  myTurn={online.myTurn}
                />
              ))}
            </div>
          </section>

          <section className="panel reveal" style={{ '--i': 4 }}>
            <button className="panel-head panel-toggle" onClick={() => setShowChart(v => !v)}>
              <h3>资产走势</h3>
              <span className="meta">{showChart ? '收起' : '展开'}</span>
            </button>
            <Collapse open={showChart}>
              <AssetsChart history={snapshot.roundHistory} />
            </Collapse>
          </section>

          <section className="panel reveal" style={{ '--i': 5 }}>
            <button className="panel-head panel-toggle" onClick={() => setShowLogs(v => !v)}>
              <h3>交易日志</h3>
              <span className="meta">{showLogs ? '收起' : '展开'} · 最新在上</span>
            </button>
            <Collapse open={showLogs}>
              <div className="log-list">
                {snapshot.logs.slice(-90).reverse().map(l => (
                  <div key={l.id} className={`log-line log-${l.type || 'info'}`}>
                    <span className="log-round">R{l.round}</span>
                    <span className="log-msg">{stripEmoji(l.message)}</span>
                  </div>
                ))}
                {snapshot.logs.length === 0 && <div className="log-empty">还没有记录，开盘之后会写在这里。</div>}
              </div>
            </Collapse>
          </section>
        </div>

        <aside className="game-side">
          <section className="panel reveal" style={{ '--i': 3 }}>
            <div className="panel-head">
              <h3>排行榜</h3>
              <span className="meta">按总资产</span>
            </div>
            <table className="rank-table">
              <tbody>
                {sorted.map((p, i) => (
                  <tr key={p.id} className={`${p.bankrupt ? 'bankrupt' : ''} ${i === 0 && !p.bankrupt ? 'leader' : ''}`}>
                    <td className="r-no">{p.bankrupt ? '—' : String(i + 1).padStart(2, '0')}</td>
                    <td className="r-name">{p.name}</td>
                    <td className="r-state">{p.bankrupt ? '破产' : p.decisionStatus === 'done' ? '已决' : '待决'}</td>
                    <td className="r-assets">{p.bankrupt ? '¥0' : fmt(p.totalAssets)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="panel reveal" style={{ '--i': 4 }}>
            <div className="panel-head"><h3>AI</h3></div>
            <div className="side-note">
              <p>
                <span className={`model-dot ${modelState === 'ready' ? 'ready' : ''}`} />
                场内 AI：{modelState === 'ready' ? '神经网络模型已加载' : modelState === 'loading' ? '模型加载中' : '模型未加载，退回规则策略'}
              </p>
              <p>所有难度都会读取 34 项行情与持仓特征，由神经网络给出 A/B/C/D/现金目标仓位和选股评分；简单、普通、困难通过输出噪声与融合比例区分强度。</p>
            </div>
          </section>

          <section className="panel reveal" style={{ '--i': 5 }}>
            <div className="panel-head"><h3>规则备忘</h3></div>
            <ul className="rule-list">
              <li>每人初始现金 5,000，每轮按顺序各决策一次。</li>
              <li>预测单轮结算，押注不超过总资产的 5%。</li>
              <li>自建股最多 4 只，创办者才有权撤销。</li>
              <li>本游戏数据均为虚构。</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

function sentimentText(v = 0.5) {
  if (v > 0.56) return '偏多';
  if (v < 0.44) return '偏空';
  return '中性';
}

function sentimentTone(v = 0.5) {
  if (v > 0.56) return 'up';
  if (v < 0.44) return 'down';
  return '';
}

function AssetsChart({ history }) {
  if (!history || history.length < 2) {
    const r = history && history[0] ? history[0].round : null;
    return (
      <div className="chart-empty">
        {r ? `第 ${r} 轮已记录。至少收盘两轮，曲线才连得起来。` : '收盘一次之后，这里会画出每个人的资产曲线。'}
      </div>
    );
  }

  const W = 680, H = 220, padL = 52, padR = 16, padT = 12, padB = 26;
  const rounds = history.map(h => h.round);
  const names = history[0].players.map(p => p.name);
  const maxTotal = Math.max(1, ...history.flatMap(h => h.players.map(p => p.total)));
  const roundSpan = Math.max(1, rounds[rounds.length - 1] - rounds[0]);
  const x = r => padL + (W - padL - padR) * (r - rounds[0]) / roundSpan;
  const y = v => H - padB - (H - padT - padB) * (v / maxTotal);

  const tickValues = [0.25, 0.5, 0.75, 1].map(f => maxTotal * f);

  return (
    <div className="chart-wrap">
      <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
        {tickValues.map(v => (
          <g key={v}>
            <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth="1" />
            <text x={padL - 8} y={y(v) + 3} textAnchor="end" className="chart-tick">{fmt(v)}</text>
          </g>
        ))}
        <text x={padL} y={H - 6} className="chart-tick">R{rounds[0]}</text>
        <text x={W - padR} y={H - 6} textAnchor="end" className="chart-tick">R{rounds[rounds.length - 1]}</text>

        {names.map((name, ni) => {
          const pts = history.map(h => [x(h.round), y(h.players[ni] ? h.players[ni].total : 0)]);
          const d = pts.map((p, i) => (i === 0 ? `M${p[0].toFixed(1)},${p[1].toFixed(1)}` : `L${p[0].toFixed(1)},${p[1].toFixed(1)}`)).join(' ');
          const last = pts[pts.length - 1];
          return (
            <g key={name}>
              <path
                className="chart-line"
                d={d}
                pathLength="1"
                fill="none"
                stroke={SERIES[ni % SERIES.length]}
                strokeWidth="1.6"
                strokeLinejoin="round"
                strokeLinecap="round"
                key={`${name}-${history.length}`}
              />
              <circle cx={last[0]} cy={last[1]} r="2.2" fill={SERIES[ni % SERIES.length]} className="chart-dot" />
            </g>
          );
        })}
      </svg>

      <div className="chart-legend">
        {names.map((name, ni) => (
          <span key={name} className="legend-item" style={{ color: SERIES[ni % SERIES.length] }}>
            <i style={{ background: SERIES[ni % SERIES.length] }} />
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}
