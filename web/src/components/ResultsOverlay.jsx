import { fmt } from '../game/format';

export default function ResultsOverlay({ results, onMenu, onNewGame }) {
  const { active, bankrupt } = results;
  const winner = active[0];

  return (
    <div className="overlay results-overlay">
      <div className="results-card">
        <div className="results-hero">
          <span className="kicker">对局结束 · 结算</span>
          <h2>{winner ? `${winner.name} 排在第一` : '所有人都破产了'}</h2>
          {winner && <p>总资产 {fmt(winner.totalAssets)}</p>}
        </div>

        <div className="rank-list">
          {active.map((p, i) => (
            <div className={`rank-row ${i === 0 ? 'champion' : ''}`} key={p.id} style={{ '--i': i }}>
              <span className="rank-no">{String(i + 1).padStart(2, '0')}</span>
              <span className="rank-name">
                {p.name}
                {p.isAI && <em>AI</em>}
                <span className={`rating rating-${p.rating}`}>{p.rating}</span>
                {p.achieveCount > 0 && <span className="rank-ach">成就 {p.achieveCount}</span>}
              </span>
              <span className="rank-assets">{fmt(p.totalAssets)}</span>
            </div>
          ))}
          {bankrupt.map(p => (
            <div className="rank-row bankrupt" key={p.id} style={{ '--i': active.length }}>
              <span className="rank-no">—</span>
              <span className="rank-name">{p.name}<em>破产</em></span>
              <span className="rank-assets">¥0</span>
            </div>
          ))}
        </div>

        <div className="modal-actions">
          <button className="btn" onClick={onMenu}>回主页</button>
          <button className="btn btn-primary" onClick={onNewGame}>再来一局</button>
        </div>
      </div>
    </div>
  );
}
