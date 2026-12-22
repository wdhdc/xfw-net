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
    if (seen !== '11.1') setAnnounceOpen(true);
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
        <AnnouncementModal onClose={() => { setAnnounceOpen(false); localStorage.setItem('xfw_announce_seen', '11.1'); }} />
      )}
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

function TopBar({ modelState, onOpenAnnounce, onHome }) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button className="brand" onClick={onHome} title="回主页">
          <span className="brand-mark">富</span>
          <span className="brand-name">
            <b>小富翁</b>
            <small>股票投资游戏 · v11.1</small>
          </span>
        </button>
        <div className="topbar-actions">
          <span className={`model-chip ${modelState === 'ready' ? 'is-ready' : ''}`} title="场内 AI 模型状态">
            <i />
            {modelState === 'ready' ? '神经网络就绪' : modelState === 'loading' ? '模型载入中' : '模型未载入'}
          </span>
          <button className="topbar-btn" onClick={onOpenAnnounce}>公告</button>
        </div>
      </div>
    </header>
  );
}

function AnnouncementModal({ onClose }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="announce-card" onClick={e => e.stopPropagation()}>
        <span className="kicker">公告 · 版本 11.1</span>
        <h2>这一版改了什么</h2>
        <div className="announce-body">
          <p>界面按 Apple 设计规范重新整理：系统字体、分组卡片、克制的蓝色强调，自动跟随系统明暗外观，不再需要手动切换。</p>
          <p>所有难度的场内 AI 都改为神经网络驱动。三档共用同一个 34→48→24→5 网络模型，简单、普通、困难通过输出噪声与融合比例区分强度。</p>
          <p>原来的规则引擎只负责止损、止盈与调仓执行；场外 AI（外接大模型）保持移除。</p>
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
