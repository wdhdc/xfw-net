import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame, XFW } from './game/client';
import { stripEmoji } from './game/format';
import { Online, useOnline, isOnline } from './net';
import HomeScreen from './components/HomeScreen.jsx';
import SetupScreen from './components/SetupScreen.jsx';
import GameScreen from './components/GameScreen.jsx';
import LobbyScreen from './components/LobbyScreen.jsx';
import OnlineBar from './components/OnlineBar.jsx';
import ResultsOverlay from './components/ResultsOverlay.jsx';
import { HelpIcon, MegaphoneIcon, CloseIcon } from './components/icons.jsx';

const BANNER_LABEL = {
  success: '完成',
  info: '提示',
  warning: '注意',
  error: '错误',
  achievement: '成就'
};

export default function App() {
  const game = useGame();
  const online = useOnline();
  const [view, setView] = useState('home');
  const [started, setStarted] = useState(false);
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [modelState, setModelState] = useState('loading');

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('./ai-model.json');
        if (!res.ok) throw new Error('no model');
        const json = await res.json();
        if (XFW.loadAIModel(json)) { setModelState('ready'); return; }
      } catch (e) { /* 模型缺失就走规则策略 */ }
      setModelState('fallback');
    })();
    const seen = localStorage.getItem('xfw_announce_seen');
    if (seen !== '11.2') setAnnounceOpen(true);
  }, []);

  // 启动时尝试恢复存续的客人会话
  useEffect(() => {
    Online.rejoinSaved();
  }, []);

  // 进入对局后标记 started，结算 overlay 仍按现有快照判定
  useEffect(() => {
    if (online.status === 'playing') setStarted(true);
  }, [online.status]);

  const results = useMemo(() => {
    if (!started || game.gameActive || !game.players.length) return null;
    return {
      active: game.players.filter(p => !p.bankrupt).sort((a, b) => b.totalAssets - a.totalAssets),
      bankrupt: game.players.filter(p => p.bankrupt)
    };
  }, [started, game.gameActive, game.players]);

  function startGame(cfg) {
    XFW.startGame(cfg);
    setStarted(true);
    setView('game');
  }
  function backToMenu() {
    XFW.backToMenu();
    setStarted(false);
    setView('home');
  }
  function newGame() {
    Online.leave();
    setStarted(false);
    setView('setup');
  }
  function exitOnlineToHome() {
    Online.leave();
    XFW.backToMenu();
    setStarted(false);
    setView('home');
  }
  function lobbyBack() {
    if (isOnline() || online.status === 'error') exitOnlineToHome();
    else setView('home');
  }
  function backFromGame() {
    if (isOnline()) { exitOnlineToHome(); return; }
    if (view === 'game') {
      if (confirm('回主页会丢掉当前进度，确定吗？')) backToMenu();
    } else {
      backToMenu();
    }
  }
  function goHome() {
    if (isOnline()) { exitOnlineToHome(); return; }
    if (view === 'game') {
      if (confirm('回主页会丢掉当前进度，确定吗？')) backToMenu();
    } else {
      setView('home');
    }
  }

  const onlineActive = isOnline();
  let route = view;
  if (onlineActive) route = online.status === 'playing' ? 'game' : 'lobby';
  else if (online.status === 'error' && online.self) route = 'lobby';

  return (
    <div className="app">
      <TopBar
        modelState={modelState}
        onOpenAnnounce={() => setAnnounceOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        onHome={goHome}
      />

      <OnlineBar onExit={exitOnlineToHome} />

      <main className="app-main">
        {route === 'home' && (
          <HomeScreen
            hasSave={game.hasSave}
            onStart={() => setView('setup')}
            onLoad={() => { XFW.loadGame(); setStarted(true); setView('game'); }}
            onOnline={() => setView('lobby')}
          />
        )}
        {route === 'setup' && <SetupScreen onStart={startGame} onBack={() => setView('home')} />}
        {route === 'lobby' && <LobbyScreen onHome={lobbyBack} />}
        {route === 'game' && (
          <GameScreen snapshot={game} modelState={modelState} onBackToMenu={backFromGame} onNewGame={newGame} />
        )}
      </main>

      {announceOpen && (
        <AnnouncementModal onClose={() => { setAnnounceOpen(false); localStorage.setItem('xfw_announce_seen', '11.2'); }} />
      )}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
      <BannerStack banners={game.banners} onDismiss={id => XFW.dismissBanner(id)} />
      {game.pendingInfo && <InfoModal info={game.pendingInfo} onOk={() => XFW.resolveInfo()} />}
      {game.pendingConfirm && (
        <ConfirmModal msg={game.pendingConfirm} onOk={() => XFW.resolveConfirm(true)} onCancel={() => XFW.resolveConfirm(false)} />
      )}
      {game.pendingEvent && <EventModal evt={game.pendingEvent} onClose={() => XFW.resolveEvent()} />}
      {results && <ResultsOverlay results={results} onMenu={backFromGame} onNewGame={newGame} />}
    </div>
  );
}

function TopBar({ modelState, onOpenAnnounce, onOpenHelp, onHome }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand" onClick={onHome} title="回主页">
          <img className="brand-mark" src="./favicon.svg" alt="" width="30" height="30" />
          <span className="brand-name">
            <b>小富翁</b>
            <small>股票投资游戏 · v11.2</small>
          </span>
        </button>
        <div className="topbar-actions">
          <span className={`model-chip ${modelState === 'ready' ? 'is-ready' : ''}`} title="场内 AI 模型状态" aria-label={modelState === 'ready' ? '神经网络就绪' : modelState === 'loading' ? '模型载入中' : '模型未载入'}>
            <i />
            <span className="model-chip-text">
              {modelState === 'ready' ? '神经网络就绪' : modelState === 'loading' ? '模型载入中' : '模型未载入'}
            </span>
          </span>
          <button className="topbar-btn" onClick={onOpenHelp} aria-label="帮助">
            <HelpIcon />
            <span>帮助</span>
          </button>
          <button className="topbar-btn" onClick={onOpenAnnounce} aria-label="公告">
            <MegaphoneIcon />
            <span>公告</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function HelpModal({ onClose }) {
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="help-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        onClick={e => e.stopPropagation()}
      >
        <div className="help-head">
          <div>
            <span className="kicker">玩法说明</span>
            <h2 id="help-title">小富翁怎么玩</h2>
          </div>
          <button className="help-close" onClick={onClose} aria-label="关闭帮助">
            <CloseIcon />
          </button>
        </div>

        <p className="help-lead">
          目标是攒到最多的总资产：现金、股票市值和自建股投资都会算进去。下面是对局里会用到的规则。
        </p>

        <div className="help-grid">
          <section className="help-section">
            <h3>目标与总资产</h3>
            <ul>
              <li>总轮数结束时，总资产最高的玩家获胜。</li>
              <li>总资产 = 现金 + 股票市值（持股数 × 现价）+ 自建股投资。</li>
              <li>收盘时总资产低于 100 元会清空持仓，并获得 1,000 元破产救助金继续游戏。</li>
            </ul>
          </section>

          <section className="help-section">
            <h3>每轮怎么操作</h3>
            <ul>
              <li>点玩家卡片上的「决策」进入交易面板，可以买卖股票、买彩票、操作自建股和做预测。</li>
              <li>操作完成后点「完成决策」；所有玩家都完成后，点「收盘结算」进入下一轮。</li>
              <li>每轮每人只决策一次；取消决策只撤销本轮预测，已经完成的买卖不会回滚。</li>
            </ul>
          </section>

          <section className="help-section">
            <h3>股票与黑马</h3>
            <ul>
              <li>基础股票有 A、B、C、D 四只：A 股只涨不跌，B/C/D 的波动和涨跌空间各不相同。</li>
              <li>每轮有 35% 概率随机抽中一只黑马（基础股或自建股），它的涨跌幅按 2 倍计算。</li>
              <li>市场事件会额外影响对应股票；事件和黑马都会在收盘时结算。</li>
            </ul>
          </section>

          <section className="help-section">
            <h3>股神预测</h3>
            <ul>
              <li>每轮限一次，押注上限为总资产的 5%，只能使用现金。</li>
              <li>预测方向正确，获得押注金额的 2.5 倍作为奖金；预测错误则押金全部没收。</li>
              <li>股价变化在 ±1.5% 以内视为持平；A 股不能预测下跌。</li>
              <li>在自己决策回合结束前可以撤销本轮预测，押金原路退回。</li>
            </ul>
          </section>

          <section className="help-section">
            <h3>自建股</h3>
            <ul>
              <li>初始投入至少 100 元，全场最多同时存在 4 只自建股。</li>
              <li>风险等级和波动系数决定它的涨跌幅度与波动区间。</li>
              <li>其他玩家可以追加投资，同样共享涨跌；创办者在本轮决策内可以撤销，所有持有人按当前价值退回现金。</li>
            </ul>
          </section>

          <section className="help-section">
            <h3>彩票</h3>
            <ul>
              <li>不同彩票的价格、中奖率和诈骗率不同。</li>
              <li>中奖会拿到奖金；遇到诈骗可能被罚款，严重时会直接破产。</li>
              <li>彩票属于高风险玩法，不要一次押上全部现金。</li>
            </ul>
          </section>

          <section className="help-section">
            <h3>评级、成就与银行</h3>
            <ul>
              <li>每次收盘按持仓分散度和总资产给出组合评级：S / A / B / C / D，分别奖励总资产的 15% / 10% / 6% / 3% / 0。</li>
              <li>游戏里有 9 项成就，达成后会按当前总资产比例发放奖励。</li>
              <li>银行资产低于 8,000 元会触发掠夺税；银行仍然告急时，每轮开始有 50% 概率随机封禁一只基础股。</li>
              <li>被封股票持仓清零且无法买卖、预测，4 轮后重新上市，价格重置为 100 元，之前持仓不恢复。</li>
            </ul>
          </section>

          <section className="help-section">
            <h3>联机与 AI</h3>
            <ul>
              <li>联机对战基于浏览器 P2P 直连；房主维护权威状态，玩家操作发给房主后统一下发。</li>
              <li>所有难度的场内 AI 都使用同一个神经网络模型（34→48→24→5），简单、普通、困难只通过融合比例、温度和噪声区分强度。</li>
              <li>AI 和真人遵守同样的初始资金、交易与结算规则；外接大模型功能已移除。</li>
            </ul>
          </section>
        </div>

        <div className="help-foot">
          <span>行情、公司、彩票均为虚构，不构成投资建议。</span>
          <button className="btn btn-primary" onClick={onClose}>知道了</button>
        </div>
      </div>
    </div>
  );
}

function AnnouncementModal({ onClose }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="announce-card" onClick={e => e.stopPropagation()}>
        <span className="kicker">公告 · 版本 11.2</span>
        <h2>这一版改了什么</h2>
        <div className="announce-body">
          <p>恢复了顶部「帮助」入口，随时可以查看完整玩法、评级、联机与 AI 规则。</p>
          <p>修复手机端交易面板撑宽页面的问题，「完成决策」按钮和交易行在窄屏下都能完整显示。</p>
          <p>品牌图标与 favicon 统一换成新的 SVG 上涨曲线图标，所有难度的场内 AI 继续由同一个神经网络驱动。</p>
          <p className="announce-warning">游戏里的行情、公司、彩票全是虚构的，不构成投资建议。</p>
        </div>
        <div className="modal-actions">
          <button className="btn btn-primary btn-block" onClick={onClose}>知道了</button>
        </div>
      </div>
    </div>
  );
}

function BannerStack({ banners, onDismiss }) {
  const timers = useRef(new Map());

  useEffect(() => {
    const current = new Map(timers.current);
    banners.forEach(b => {
      if (current.has(b.id)) return;
      const ms = (b.duration && b.duration > 0) ? b.duration * 1000 : 4200;
      current.set(b.id, setTimeout(() => onDismiss(b.id), ms));
    });
    timers.current.forEach((t, id) => {
      if (!banners.some(b => b.id === id)) { clearTimeout(t); current.delete(id); }
    });
    timers.current = current;
  }, [banners, onDismiss]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  if (!banners.length) return null;
  return (
    <div className="banner-stack">
      {banners.slice(-4).map(b => (
        <div key={b.id} className={`banner banner-${b.type || 'info'}`} onClick={() => onDismiss(b.id)}>
          <span className="banner-label">{BANNER_LABEL[b.type] || '提示'}</span>
          <div className="banner-body">
            {b.title && <b>{stripEmoji(b.title)}</b>}
            <span>{stripEmoji(b.message)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function InfoModal({ info, onOk }) {
  return (
    <div className="overlay">
      <div className="modal-card">
        <span className="kicker">收盘 · 结算</span>
        <h3>{stripEmoji(info.title)}</h3>
        <div className="modal-body preline">{stripEmoji(info.body)}</div>
        <div className="modal-actions">
          <button className="btn btn-primary btn-block" onClick={onOk}>
            {info.hasCallback ? '继续下一轮' : '知道了'}
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfirmModal({ msg, onOk, onCancel }) {
  return (
    <div className="overlay">
      <div className="modal-card">
        <span className="kicker">请确认</span>
        <h3>{msg.title || '这一步需要你确认'}</h3>
        <div className="modal-body">{msg.message}</div>
        <div className="modal-actions">
          <button className="btn" onClick={onCancel}>取消</button>
          <button className="btn btn-primary" onClick={onOk}>确定</button>
        </div>
      </div>
    </div>
  );
}

function EventModal({ evt, onClose }) {
  const good = evt.type === 'positive';
  return (
    <div className="overlay" onClick={onClose}>
      <div className={`modal-card event-card ${good ? 'good' : 'bad'}`} onClick={e => e.stopPropagation()}>
        <span className="kicker">{good ? '利好 · 市场事件' : '利空 · 市场事件'}</span>
        <h3>{stripEmoji(evt.name)}</h3>
        <div className="modal-body">{stripEmoji(String(evt.desc || '').replace('{stock}', evt.stockName || '市场'))}</div>
        <div className="modal-actions">
          <button className="btn btn-primary btn-block" onClick={onClose}>知道了</button>
        </div>
      </div>
    </div>
  );
}
