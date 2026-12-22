import { useState } from 'react';
import { game } from '../net';
import { fmt } from '../game/format';
import { AnimatedNumber, initials } from './ui';

const DIFF_LABEL = { easy: '简单', medium: '普通', hard: '困难' };
const STOCK_KEYS = ['A', 'B', 'C', 'D'];
const DIR_LABEL = { up: '上涨', down: '下跌', hold: '持平' };

export default function PlayerCard({
  player,
  snapshot,
  onlineSession = false,
  isGuest = false,
  selfId = null,
  myTurn = false
}) {
  const [tab, setTab] = useState('stock');
  const [qty, setQty] = useState({ A: 1, B: 1, C: 1, D: 1 });
  const [lotId, setLotId] = useState(0);
  const [lotQty, setLotQty] = useState(1);
  const [csName, setCsName] = useState('');
  const [csAmount, setCsAmount] = useState(1000);
  const [csRisk, setCsRisk] = useState('中');
  const [csVol, setCsVol] = useState(12);
  const [invStock, setInvStock] = useState(null);
  const [invAmount, setInvAmount] = useState(500);
  const [predStock, setPredStock] = useState('A');
  const [predDir, setPredDir] = useState('up');
  const [predAmount, setPredAmount] = useState(100);

  const deciding = snapshot.decidingPlayerId === player.id && snapshot.decisionState === 'deciding';
  const isIdle = snapshot.decisionState === 'idle';
  const isHuman = player.isHuman;
  const status = player.decisionStatus;
  const activeCustom = snapshot.customStocks.filter(cs => !cs.revoked);
  const myPred = snapshot.predictions[player.id];

  const isSelf = selfId != null && player.id === selfId;
  // 客人只能在自己的回合操作自己的卡片；其余卡片只读。房主与单机不受此限。
  const canAct = !onlineSession || !isGuest || (isSelf && myTurn);

  function setQ(key, v) { setQty(q => ({ ...q, [key]: v })); }

  const decisionUi = (() => {
    if (player.bankrupt) return <span className="status-pill down">已破产</span>;
    if (status === 'done') return <span className="status-pill done">已完成</span>;
    if (deciding && isHuman) {
      if (!canAct) return <span className="status-pill">等待中</span>;
      return (
        <>
          <button className="btn btn-sm btn-primary" onClick={() => game.completeDecision(player.id)}>完成决策</button>
          <button className="btn btn-sm" onClick={() => game.cancelDecision(player.id)}>取消</button>
        </>
      );
    }
    if (deciding && !isHuman) return <span className="status-pill active">计算中</span>;
    if (snapshot.decisionState === 'deciding') return <span className="status-pill">等待中</span>;
    if (isHuman && isIdle) {
      if (isGuest && !isSelf) return <span className="status-pill">排队中</span>;
      return <button className="btn btn-sm btn-primary" onClick={() => game.startDecision(player.id)}>决策</button>;
    }
    return <span className="status-pill">排队中</span>;
  })();

  return (
    <div className={`player-row ${deciding ? 'is-deciding' : ''}`}>
      <div className="player-head">
        <span className={`monogram ${player.isAI ? 'ai' : ''}`}>{initials(player.name)}</span>
        <div className="player-ident">
          <div className="player-name-row">
            <b>{player.name}</b>
            {player.isAI
              ? <span className="tag-mini ai">AI · {DIFF_LABEL[player.aiDifficulty] || '随机'} · NN</span>
              : <span className="tag-mini human">真人</span>}
            <span className={`rating rating-${player.rating}`}>{player.rating}</span>
            {player.achieveCount > 0 && <span className="tag-mini">成就 {player.achieveCount}</span>}
          </div>
          <Holdings player={player} snapshot={snapshot} />
        </div>
      </div>

      <div className="player-side">
        <div className="player-assets">
          <AnimatedNumber className="total" value={player.totalAssets} />
          <span className="cash">现金 {fmt(player.cash)}</span>
        </div>
        <div className="player-decision">{decisionUi}</div>
      </div>

      {deciding && isHuman && canAct && (
        <div className="action-panel">
          <div className="tabs">
            {[
              ['stock', '股票'],
              ['lottery', '彩票'],
              ['custom', '自建股'],
              ['predict', '预测']
            ].map(([k, label]) => (
              <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>

          {tab === 'stock' && (
            <div className="trade-list">
              {STOCK_KEYS.map(k => {
                const s = snapshot.stocks.find(x => x.key === k);
                const held = player['shares' + k] || 0;
                return (
                  <div className="trade-row trade-row-stock" key={k}>
                    <span className="trade-name">{s ? s.name : k + '股'}</span>
                    <span className="trade-price">{s ? fmt(s.price) : ''}</span>
                    <span className="trade-held">持 {held}</span>
                    <input type="number" min="1" className="qty-input" value={qty[k]} onChange={e => setQ(k, e.target.value)} />
                    <button className="mini-btn" onClick={() => game.invest(player.id, k, parseInt(qty[k], 10))}>买入</button>
                    <button className="mini-btn" onClick={() => game.withdraw(player.id, k, parseInt(qty[k], 10))}>卖出</button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'lottery' && (
            <div className="panel-form">
              <div className="lottery-row">
                <select className="select-input" value={lotId} onChange={e => setLotId(parseInt(e.target.value, 10))}>
                  {snapshot.lotteryTypes.map((lt, i) => (
                    <option key={i} value={i}>{lt.name} · {fmt(lt.price)}/注</option>
                  ))}
                </select>
                <input type="number" min="1" className="qty-input" value={lotQty} onChange={e => setLotQty(e.target.value)} />
                <button className="mini-btn" onClick={() => game.buyLottery(player.id, lotId, parseInt(lotQty, 10))}>购买</button>
              </div>
              <span className="hint">彩票有中奖，也有骗局，别把本金全押上去。</span>
            </div>
          )}

          {tab === 'custom' && (
            <div className="panel-form">
              <div className="subtitle">创办一只自己的股票</div>
              <div className="form-grid">
                <input className="text-input" placeholder="股票名称" maxLength={12} value={csName} onChange={e => setCsName(e.target.value)} />
                <input type="number" min="100" className="text-input" placeholder="投入金额" value={csAmount} onChange={e => setCsAmount(e.target.value)} />
                <select className="select-input" value={csRisk} onChange={e => setCsRisk(e.target.value)}>
                  <option>低</option><option>中</option><option>高</option>
                </select>
                <select className="select-input" value={csVol} onChange={e => setCsVol(parseInt(e.target.value, 10))}>
                  {Array.from({ length: 11 }, (_, i) => 10 + i).map(v => <option key={v} value={v}>{v}%</option>)}
                </select>
              </div>
              <div>
                <button className="mini-btn" onClick={() => game.createCustomStock(player.id, csName, parseInt(csAmount, 10), csRisk, csVol)}>创办上市</button>
              </div>

              {activeCustom.length > 0 && (
                <>
                  <div className="subtitle">投资已有的自建股</div>
                  {activeCustom.map(cs => {
                    const mine = player.customStockInvestments ? player.customStockInvestments[cs.id] || 0 : 0;
                    const isCreator = cs.creatorId === player.id;
                    return (
                      <div className="trade-row trade-row-custom" key={cs.id}>
                        <span className="trade-name">{cs.name}</span>
                        <span className="trade-held">持有 {fmt(mine)}</span>
                        <input
                          type="number"
                          min="100"
                          className="qty-input"
                          value={invStock === cs.id ? invAmount : 500}
                          onChange={e => { setInvStock(cs.id); setInvAmount(e.target.value); }}
                        />
                        <button className="mini-btn" onClick={() => game.investCustomStock(player.id, cs.id, parseInt(invStock === cs.id ? invAmount : 500, 10))}>投入</button>
                        <button className="mini-btn" onClick={() => game.withdrawCustomStock(player.id, cs.id, parseInt(invStock === cs.id ? invAmount : 500, 10))}>撤回</button>
                        {isCreator && <button className="mini-btn danger" onClick={() => game.revokeCustomStock(player.id, cs.id)}>撤销</button>}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          )}

          {tab === 'predict' && (
            <div className="panel-form">
              {myPred ? (
                <div className="pred-current">
                  <span>
                    已押注 {myPred.stock}股 {DIR_LABEL[myPred.direction] || myPred.direction} · {fmt(myPred.amount)}
                  </span>
                  <button className="mini-btn" onClick={() => game.undoPrediction(player.id)}>撤销</button>
                </div>
              ) : (
                <>
                  <div className="form-grid">
                    <select className="select-input" value={predStock} onChange={e => setPredStock(e.target.value)}>
                      {STOCK_KEYS.map(k => <option key={k} value={k}>{k}股</option>)}
                    </select>
                    <select className="select-input" value={predDir} onChange={e => setPredDir(e.target.value)}>
                      <option value="up">上涨</option>
                      <option value="down">下跌</option>
                      <option value="hold">持平</option>
                    </select>
                    <input type="number" min="1" className="text-input" placeholder="押注金额（总资产 5% 以内）" value={predAmount} onChange={e => setPredAmount(e.target.value)} />
                  </div>
                  <div>
                    <button className="mini-btn" onClick={() => game.makePrediction(player.id, predStock, predDir, parseInt(predAmount, 10))}>下注</button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Holdings({ player, snapshot }) {
  const rows = STOCK_KEYS.map(k => {
    const s = snapshot.stocks.find(x => x.key === k);
    const shares = player['shares' + k] || 0;
    const val = shares * (s ? s.price : 100);
    return { key: k, name: s ? s.name : k + '股', shares, val };
  });
  const custom = snapshot.customStocks
    .filter(cs => !cs.revoked)
    .map(cs => ({
      id: cs.id,
      name: cs.name,
      val: player.customStockInvestments ? player.customStockInvestments[cs.id] || 0 : 0
    }))
    .filter(c => c.val > 0);

  const hasAny = rows.some(r => r.shares > 0) || custom.length > 0;

  return (
    <div className="player-holdings">
      {rows.filter(r => r.shares > 0).map(r => (
        <span className="holding" key={r.key}>{r.name} <b>{r.shares}</b></span>
      ))}
      {custom.map(r => (
        <span className="holding custom" key={r.id}>{r.name} <b>{fmt(r.val)}</b></span>
      ))}
      {!hasAny && <span className="holding-empty">空仓</span>}
    </div>
  );
}
