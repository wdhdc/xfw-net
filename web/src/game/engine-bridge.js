//  引擎桥接层（v11.0）
//  在原引擎（全局作用域经典脚本）之上提供：
//   1) 隐藏的真实 DOM 桩（供引擎直接读写）
//   2) UI 钩子（updateUI / addLog / showBanner / 弹窗等）
//   3) 稳定的 window.XFW API 与快照，供 React 订阅渲染
(function () {
    'use strict';
    window.GAME_VERSION = '11.0';
    // 联机模式标记：local 单机 / master 房主（跑引擎）/ player 客人（不跑引擎）
    window.GAME_MODE = window.GAME_MODE || 'local';
    window.Sync = window.Sync || { myPlayerId: null, myName: '', seats: [] };

    // ============ 1. 隐藏 DOM 桩（真实元素，避免污染 React/MDUI）============
    var legacyRoot = null;
    var elCache = {};

    function ensureLegacyDom() {
        legacyRoot = document.createElement('div');
        legacyRoot.id = 'xfw-legacy-dom';
        legacyRoot.setAttribute('aria-hidden', 'true');
        legacyRoot.style.cssText = 'position:absolute;left:-99999px;top:0;width:1px;height:1px;overflow:hidden;';

        var ids = ['game-setup', 'game-main', 'results-modal', 'eai-overlay', 'info-modal', 'confirm-wait-banner',
            'code-modal', 'cs-detail-modal', 'achievement-modal', 'help-modal', 'history-modal', 'event-modal',
            'event-content', 'event-icon', 'event-title', 'event-description', 'event-close-btn',
            'info-modal-title', 'info-modal-body', 'info-modal-ok', 'winner-message', 'ranking-list',
            'history-log', 'decision-count', 'close-market-btn', 'end-game-btn', 'load-save-btn', 'show-log-btn',
            'save-notification', 'players-container', 'banner-container', 'dark-horse-display', 'custom-stock-status',
            'leaderboard-content', 'game-history', 'achievement-stats', 'achievement-grid', 'pred-stock',
            'pred-up', 'pred-hold', 'pred-down', 'pred-amount', 'pred-cancel', 'external-ai-list',
            'admin-panel', 'tab-basic', 'tab-stock', 'tab-lottery', 'tab-achievement', 'tab-darkhorse',
            'tab-bankruptcy', 'admin-stock-grid', 'admin-achievement-grid', 'admin-reset-qlearning',
            'apply-admin-btn', 'host-admin-panel', 'host-next-selector', 'code-textarea', 'code-copy-btn',
            'code-share-btn', 'code-import-confirm-btn', 'code-close-btn', 'code-modal-title',
            'chat-panel', 'chat-input', 'net-status-text', 'net-status-dot', 'net-home-btn', 'net-reconnect-root',
            'close-timer-overlay', 'history-summary', 'history-list', 'history-close-btn', 'expand-overlay',
            'expand-close-btn', 'expand-grid', 'help-content-body', 'home-mode-menu', 'setup-title',
            'mp-lobby-root', 'mp-username', 'mp-join-code', 'mp-ai', 'mp-custom-host', 'mp-custom-host-wrap',
            'mp-extai', 'mp-maxp', 'mp-rounds', 'mp-room-name', 'mp-guest-list', 'mp-guest-roominfo',
            'mp-game-start-now', 'mp-loading-text', 'mp-page-loading', 'mp-page-loading-text', 'mp-wait-timer',
            'mp-overlay', 'mp-signal', 'restart-btn', 'start-game-btn', 'new-game-btn',
            'history-btn', 'help-btn', 'save-game-btn', 'export-code-btn', 'import-code-btn', 'expand-charts-btn',
            'assets-chart', 'stocks-chart', 'toggle-panel-btn', 'toggle-logs', 'round-display', 'current-round',
            'bank-assets', 'bank-warning', 'stock-a-status', 'stock-b-status', 'stock-c-status', 'stock-d-status',
            'eai-panel-title', 'eai-panel-close', 'eai-tab-prompt', 'eai-prompt-box', 'eai-tab-response',
            'eai-response-text', 'eai-copy-prompt', 'eai-execute-response', 'eai-clear-response', 'eai-panel-close-btn',
            'achievement-close-btn', 'health-modal', 'health-timer', 'main-title', 'feedback-fab', 'decision-progress'
        ];
        ids.forEach(function (id) {
            var el = document.createElement('div');
            el.id = id;
            elCache[id] = el;
            legacyRoot.appendChild(el);
        });

        function input(id, value) {
            var el = document.createElement('input');
            el.id = id;
            el.value = value;
            elCache[id] = el;
            legacyRoot.appendChild(el);
            return el;
        }
        input('human-players', '1');
        input('ai-players', '1');
        input('total-rounds', '60');
        input('admin-init-money', '5000');
        input('admin-bank-money', '200000');
        input('admin-loot-threshold', '8000');
        input('admin-loot-ratio', '15');
        input('admin-volatility-scale', '1.0');
        input('admin-algo-mode', '标准');
        input('admin-banner-duration', '4');
        input('admin-ai-think-min', '2');
        input('admin-ai-think-max', '4');
        input('admin-ai-difficulty', 'random');
        input('admin-share-price', '100');
        input('admin-chart-type', 'line');
        input('admin-lottery-win-scale', '1.0');
        input('admin-darkhorse-multiplier', '2.0');
        input('admin-darkhorse-prob', '0.35');
        input('admin-bankruptcy-threshold', '100');
        input('admin-bankruptcy-fund', '1000');
        var anim = input('admin-animations', ''); anim.type = 'checkbox'; anim.checked = false;
        var eng = input('admin-english', ''); eng.type = 'checkbox'; eng.checked = false;

        document.body.appendChild(legacyRoot);
    }
    ensureLegacyDom();

    // ============ 2. React 通知机制 ============
    var listeners = [];
    function subscribe(fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }
    function notify() { for (var i = 0; i < listeners.length; i++) { try { listeners[i](); } catch (e) {} } }

    // 联机事件订阅：房主侧把 info / banner / event 广播给客人
    var netListeners = [];
    function netEmit(type, payload) {
        if (window.GAME_MODE !== 'master') return;
        for (var i = 0; i < netListeners.length; i++) {
            try { netListeners[i](type, payload); } catch (e) { console.error('[XFW.net] listener', e); }
        }
    }
    function netOnEvent(fn) {
        netListeners.push(fn);
        return function () { netListeners = netListeners.filter(function (f) { return f !== fn; }); };
    }

    var logBuffer = [];
    var logSeq = 0;
    function addLog(message, type) {
        logBuffer.push({ id: ++logSeq, round: (typeof round !== 'undefined') ? round : 0, message: String(message), type: type || 'info' });
        if (logBuffer.length > 500) logBuffer.splice(0, logBuffer.length - 500);
        notify();
    }

    var bannerBuffer = [];
    var bannerSeq = 0;
    function showBanner(message, type, duration, title, icon) {
        bannerBuffer.push({ id: ++bannerSeq, message: String(message), type: type || 'info', title: title || '', icon: icon || '', duration: duration });
        if (bannerBuffer.length > 30) bannerBuffer.shift();
        notify();
        netEmit('banner', { text: String(message || ''), type: type || 'info', title: title || '' });
    }
    function clearAllBanners() { bannerBuffer = []; notify(); }

    var pendingInfo = null;
    var pendingConfirm = null;
    var pendingEvent = null;

    function showInfoModal(title, body, callback) {
        // 联机房主：无 callback 且存在 _onRoundAdvance 时，由它接管收盘确认
        if (window.GAME_MODE === 'master' && !callback && typeof window._onRoundAdvance === 'function') {
            callback = window._onRoundAdvance;
        }
        pendingInfo = { title: String(title || ''), body: String(body || ''), callback: callback || null };
        notify();
        netEmit('info', { title: String(title || ''), body: String(body || '') });
    }
    function showConfirmBanner(message, onConfirm, onCancel) {
        pendingConfirm = { message: String(message || ''), onConfirm: onConfirm || null, onCancel: onCancel || null };
        notify();
    }
    function showEventModal(evt) {
        return new Promise(function (resolve) {
            var resolved = false;
            function done() { if (resolved) return; resolved = true; pendingEvent = null; notify(); resolve(); }
            pendingEvent = { evt: evt, done: done };
            notify();
            netEmit('event', { event: evt });
            setTimeout(done, 8000);
        });
    }

    // ============ 3. UI 钩子 ============
    window.updateUI = function () { notify(); };
    window.updatePlayersDisplay = function () { notify(); };
    window.updateLeaderboard = function () { notify(); };
    window.updateStockStatus = function () { notify(); };
    window.updateDarkHorseDisplay = function () { notify(); };
    window.initCharts = function () { notify(); };
    window.updateCharts = function () { notify(); };
    window.recordChartData = function () { notify(); };
    window.rebuildLogs = function () { notify(); };
    window.showLogPanel = function () { notify(); };
    window.hideLogPanel = function () { notify(); };
    window.updateGameRulesDisplay = function () { notify(); };
    window.renderExternalAIConfigs = function () { notify(); };
    window.renderPlayerMiniCharts = function () { notify(); };
    window.renderStockMiniCharts = function () { notify(); };
    // 场外 AI 已删除，保留空实现避免引擎报错
    window.createExternalAIPlayers = function () {};
    window.handleExternalAITurn = function () {};
    window.renderAdminStockGrid = function () {};
    window.renderAdminAchievements = function () {};
    window.enableAdminSettings = function () {};
    window.applyAdminSettings = function () {};

    window.addLog = addLog;
    window.showBanner = showBanner;
    window.clearAllBanners = clearAllBanners;
    window.showInfoModal = showInfoModal;
    window.showConfirmBanner = showConfirmBanner;
    window.showEventModal = showEventModal;

    // ============ 4. 快照 ============
    function safeStock(k) {
        var s = (typeof stocks !== 'undefined' && stocks[k]) || {};
        return {
            key: k,
            name: s.name || (k + '股'),
            price: Math.round(s.price || 100),
            recentMultiplier: s.recentMultiplier || 1,
            value: Math.round(s.value || 0),
            netFlow: Math.round(s.netFlow || 0),
            volatility: s.volatility || 0.1,
            trend: s.trend || 0,
            maxUp: s.maxUp || 0,
            maxDown: s.maxDown || 0,
            history: (s.history || []).map(function (h) { return { round: h.round, value: Math.round(h.value || 0), multiplier: h.multiplier || 1 }; }),
            sealed: !!(typeof sealedStocks !== 'undefined' && sealedStocks[k]),
            sealInfo: (typeof sealedStocks !== 'undefined' && sealedStocks[k]) || null
        };
    }

    function safePlayer(p) {
        var stockVal = ['A', 'B', 'C', 'D'].reduce(function (sum, k) {
            return sum + (p['shares' + k] || 0) * ((stocks[k] && stocks[k].price) || 100);
        }, 0);
        var customVal = 0;
        if (p.customStockInvestments) {
            Object.keys(p.customStockInvestments).forEach(function (cid) { customVal += p.customStockInvestments[cid] || 0; });
        }
        var total = (p.cash || 0) + stockVal + customVal;
        var achieveCount = (p.achievements) ? Object.keys(p.achievements).filter(function (k) { return p.achievements[k] && p.achievements[k].unlocked; }).length : 0;
        return {
            id: p.id,
            name: p.name,
            cash: Math.round(p.cash || 0),
            totalAssets: Math.round(total),
            stockValue: Math.round(stockVal),
            customValue: Math.round(customVal),
            sharesA: p.sharesA || 0,
            sharesB: p.sharesB || 0,
            sharesC: p.sharesC || 0,
            sharesD: p.sharesD || 0,
            customStockInvestments: p.customStockInvestments ? Object.assign({}, p.customStockInvestments) : {},
            bankrupt: !!p.bankrupt,
            isAI: !!p.isAI,
            isExternal: !!p.isExternal,
            isHuman: !p.isAI && !p.isExternal,
            aiDifficulty: p.aiDifficulty || null,
            rating: p._lastRating || 'D',
            achieveCount: achieveCount,
            achievements: (p.achievements) ? Object.keys(p.achievements).map(function (k) {
                var a = p.achievements[k];
                return { id: a.id || k, name: a.name || k, icon: a.icon || '🏅', desc: a.desc || '', unlocked: !!a.unlocked, rewardRatio: a.rewardRatio || 0 };
            }) : [],
            decisionStatus: (typeof playerDecisionStatus !== 'undefined' && playerDecisionStatus[p.id]) || 'pending'
        };
    }

    function getSnapshot() {
        var s = {};
        try {
            s.version = window.GAME_VERSION || '11.0';
            s.round = (typeof round !== 'undefined') ? round : 1;
            s.totalRounds = (typeof totalRounds !== 'undefined') ? totalRounds : 60;
            s.bankAssets = Math.round(bankAssets || 0);
            s.gameActive = !!gameActive;
            s.inGame = !!gameActive;
            s.decisionState = (typeof decisionState !== 'undefined') ? decisionState : 'idle';
            s.decidingPlayerId = (typeof decidingPlayerId !== 'undefined') ? decidingPlayerId : null;
            s.marketSentiment = (typeof marketSentiment !== 'undefined') ? marketSentiment : 0.5;
            s.lootThreshold = (typeof LOOT_THRESHOLD !== 'undefined') ? LOOT_THRESHOLD : 8000;
            s.currentDarkHorse = (typeof currentDarkHorse !== 'undefined' && currentDarkHorse && currentDarkHorse.active)
                ? { key: currentDarkHorse.key, name: currentDarkHorse.name, multiplier: currentDarkHorse.multiplier } : null;
            s.stocks = ['A', 'B', 'C', 'D'].map(safeStock);
            s.customStocks = (typeof customStocks !== 'undefined') ? customStocks.map(function (cs) {
                return {
                    id: cs.id, name: cs.name, creatorId: cs.creatorId, creatorName: cs.creatorName || '',
                    riskLevel: cs.riskLevel || '中', volPercent: Math.round((cs.volatility || 0.1) * 100),
                    value: Math.round(cs.value || 0), initInvestment: Math.round(cs.initInvestment || 0),
                    price: Math.round(cs.price || 100), volatility: cs.volatility || 0.1,
                    history: (cs.history || []).map(function (h) { return { round: h.round, value: Math.round(h.value || 0), multiplier: h.multiplier || 1 }; }),
                    recentMultiplier: cs.recentMultiplier || 1, revoked: !!cs.revoked
                };
            }) : [];
            s.players = (typeof players !== 'undefined') ? players.map(safePlayer) : [];
            s.logs = logBuffer.slice();
            s.banners = bannerBuffer.slice();
            s.pendingInfo = pendingInfo ? { title: pendingInfo.title, body: pendingInfo.body, hasCallback: !!pendingInfo.callback } : null;
            s.pendingConfirm = pendingConfirm ? { message: pendingConfirm.message } : null;
            s.pendingEvent = pendingEvent ? { name: pendingEvent.evt.name, icon: pendingEvent.evt.icon, desc: pendingEvent.evt.desc, type: pendingEvent.evt.type, stockName: pendingEvent.evt.stockName || '市场' } : null;
            s.hasSave = (typeof hasSaveData === 'function') ? hasSaveData() : false;
            s.lotteryTypes = (typeof LOTTERY_TYPES !== 'undefined') ? LOTTERY_TYPES : [];
            s.achievementDefs = (typeof ACHIEVEMENT_DEFS !== 'undefined') ? ACHIEVEMENT_DEFS : {};
            s.predictions = (typeof predictionsThisRound !== 'undefined') ? Object.assign({}, predictionsThisRound) : {};
            s.roundHistory = (typeof roundHistory !== 'undefined') ? roundHistory.slice() : [];
            s.assetsHistory = (typeof assetsHistory !== 'undefined') ? assetsHistory.slice() : [];
            s.sealedStocks = (typeof sealedStocks !== 'undefined') ? Object.assign({}, sealedStocks) : {};
            s.allDone = (typeof decisionState !== 'undefined') ? decisionState === 'all_done' : false;
        } catch (e) {
            s.error = e.message;
        }
        return s;
    }

    // ============ 5. 动作 API ============
    function inputValue(id, v) { var el = elCache[id]; if (el) el.value = String(v); }

    function setLegacyInputs(cfg) {
        cfg = cfg || {};
        inputValue('human-players', cfg.humanCount != null ? cfg.humanCount : 1);
        inputValue('ai-players', cfg.aiCount != null ? cfg.aiCount : 1);
        inputValue('total-rounds', cfg.totalRounds != null ? cfg.totalRounds : 60);
        inputValue('admin-ai-difficulty', cfg.aiDifficulty || 'random');
        inputValue('admin-ai-think-min', cfg.aiThinkMin != null ? cfg.aiThinkMin : 2);
        inputValue('admin-ai-think-max', cfg.aiThinkMax != null ? cfg.aiThinkMax : 4);
        inputValue('admin-banner-duration', cfg.bannerDuration != null ? cfg.bannerDuration : 4);
        inputValue('admin-init-money', cfg.initMoney != null ? cfg.initMoney : 5000);
        inputValue('admin-bank-money', cfg.bankMoney != null ? cfg.bankMoney : 200000);
    }

    function startGame(cfg) {
        cfg = cfg || {};
        setLegacyInputs(cfg);
        try { if (typeof initGame === 'function') initGame(false); } catch (e) { console.error('[XFW] startGame', e); }
        applyPlayerNames(cfg);
        notify();
    }

    function applyPlayerNames(cfg) {
        if (typeof players === 'undefined') return;
        var humanNames = cfg.humanNames || [];
        var aiNames = cfg.aiNames || [];
        var hi = 0, ai = 0;
        players.forEach(function (p) {
            if (p.isAI) { if (aiNames[ai]) p.name = aiNames[ai]; ai++; }
            else { if (humanNames[hi]) p.name = humanNames[hi]; hi++; }
        });
    }

    function wrap(fn) { try { fn(); } catch (e) { console.error('[XFW]', e); } notify(); }

    var api = {
        version: '11.0',
        subscribe: subscribe,
        getSnapshot: getSnapshot,

        startGame: startGame,
        loadGame: function () { wrap(function () { if (typeof initGame === 'function') initGame(true); }); },
        backToMenu: function () { wrap(function () { if (typeof backToSetup === 'function') backToSetup(); }); },

        startDecision: function (playerId) { wrap(function () { if (typeof startDecision === 'function') startDecision(playerId); }); },
        completeDecision: function (playerId) { wrap(function () { if (typeof completeDecision === 'function') completeDecision(playerId); }); },
        cancelDecision: function (playerId) { wrap(function () { if (typeof cancelDecision === 'function') cancelDecision(playerId); }); },
        closeMarket: function () { wrap(function () { if (typeof closeMarket === 'function') closeMarket(); }); },
        endGame: function () { wrap(function () { if (typeof directEndGame === 'function') directEndGame(); else if (typeof endGame === 'function') endGame(true); }); },

        invest: function (playerId, stockType, shares) { wrap(function () { if (typeof investStock === 'function') investStock(playerId, stockType, shares); }); },
        withdraw: function (playerId, stockType, shares) { wrap(function () { if (typeof withdrawStock === 'function') withdrawStock(playerId, stockType, shares); }); },
        buyLottery: function (playerId, lotteryId, quantity) { wrap(function () { if (typeof buyLottery === 'function') buyLottery(playerId, lotteryId, quantity); }); },
        createCustomStock: function (creatorId, name, initInvestment, riskLevel, volPercent) {
            var r = null;
            try { if (typeof createCustomStock === 'function') r = createCustomStock(creatorId, name, initInvestment, riskLevel, volPercent); } catch (e) { console.error(e); }
            notify();
            return r;
        },
        revokeCustomStock: function (creatorId, stockId) { wrap(function () { if (typeof revokeCustomStock === 'function') revokeCustomStock(creatorId, stockId); }); },
        investCustomStock: function (playerId, stockId, amount) { wrap(function () { if (typeof investCustomStock === 'function') investCustomStock(playerId, stockId, amount); }); },
        withdrawCustomStock: function (playerId, stockId, amount) { wrap(function () { if (typeof withdrawCustomStock === 'function') withdrawCustomStock(playerId, stockId, amount); }); },
        makePrediction: function (playerId, stockKey, direction, amount) { wrap(function () { if (typeof makePrediction === 'function') makePrediction(playerId, stockKey, direction, amount); }); },
        undoPrediction: function (playerId) { wrap(function () { if (typeof undoPrediction === 'function') undoPrediction(playerId); }); },

        saveGame: function () { wrap(function () { if (typeof saveGame === 'function') saveGame(false); }); },
        hasSave: function () { return (typeof hasSaveData === 'function') ? hasSaveData() : false; },
        exportCode: function () { var r = null; try { if (typeof exportCode === 'function') r = exportCode(); } catch (e) {} notify(); return r; },
        importCode: function (code) { wrap(function () { if (typeof importCode === 'function') importCode(code); }); },

        resolveInfo: function () {
            if (pendingInfo) { var cb = pendingInfo.callback; pendingInfo = null; notify(); if (cb) { try { cb(); } catch (e) { console.error(e); } } notify(); }
        },
        resolveConfirm: function (ok) {
            if (pendingConfirm) { var cb = ok ? pendingConfirm.onConfirm : pendingConfirm.onCancel; pendingConfirm = null; notify(); if (cb) { try { cb(); } catch (e) { console.error(e); } } notify(); }
        },
        resolveEvent: function () { if (pendingEvent) pendingEvent.done(); },
        dismissBanner: function (id) { bannerBuffer = bannerBuffer.filter(function (b) { return b.id !== id; }); notify(); },
        clearBanners: function () { clearAllBanners(); },

        neural: function () { return window.NeuralAI || null; },
        loadAIModel: function (json) { if (window.NeuralAI) return window.NeuralAI.loadWeights(json); return false; },
        aiStats: function () { return (typeof QLearner !== 'undefined' && QLearner.stats) ? QLearner.stats() : { states: 0, updates: 0 }; }
    };

    // ============ 6. 联机桥接（XFW.net）============
    // 仅增补联机能力；local 模式下原有 api 行为、存档与推送保持不变。

    function makeTotalAssetsMethod() {
        return function () {
            var stockVal = ['A', 'B', 'C', 'D'].reduce(function (sum, k) {
                var shares = this['shares' + k] || 0;
                return sum + shares * ((stocks[k] && stocks[k].price != null) ? stocks[k].price : 100);
            }, 0);
            var cust = this.customStockInvestments
                ? Object.values(this.customStockInvestments).reduce(function (a, b) { return a + b; }, 0) : 0;
            return this.cash + stockVal + cust;
        };
    }

    function netClone(v) {
        return JSON.parse(JSON.stringify(v == null ? null : v));
    }

    function netSerializeState() {
        return {
            players: (typeof players !== 'undefined' ? players : []).map(function (p) {
                var o = Object.assign({}, p);
                delete o.totalAssets;
                return o;
            }),
            round: round,
            totalRounds: totalRounds,
            bankAssets: bankAssets,
            gameActive: !!gameActive,
            stocks: netClone(stocks),
            customStocks: netClone(typeof customStocks !== 'undefined' ? customStocks : []),
            lotteries: netClone(typeof lotteries !== 'undefined' ? lotteries : []),
            lotteryJackpot: lotteryJackpot || 0,
            decisionState: decisionState,
            decidingPlayerId: decidingPlayerId,
            playerDecisionStatus: Object.assign({}, playerDecisionStatus),
            sealedStocks: Object.assign({}, sealedStocks),
            currentDarkHorse: netClone(currentDarkHorse),
            predictionsThisRound: netClone(predictionsThisRound || {}),
            roundEvents: netClone(roundEvents || {}),
            assetsHistory: (assetsHistory || []).slice(),
            stocksHistory: (stocksHistory || []).slice(),
            roundHistory: (roundHistory || []).slice(-200),
            logsByRound: netClone(logsByRound || {}),
            marketSentiment: marketSentiment,
            logs: logBuffer.slice(),
            banners: bannerBuffer.slice(),
            pendingInfo: pendingInfo ? { title: pendingInfo.title, body: pendingInfo.body } : null,
            pendingEvent: pendingEvent ? {
                name: pendingEvent.evt.name, icon: pendingEvent.evt.icon, desc: pendingEvent.evt.desc,
                type: pendingEvent.evt.type, stockName: pendingEvent.evt.stockName || '市场'
            } : null
        };
    }

    function netApplyState(s) {
        if (!s) return;
        players = (s.players || []).map(function (p) { p.totalAssets = makeTotalAssetsMethod(); return p; });
        round = s.round != null ? s.round : round;
        totalRounds = s.totalRounds != null ? s.totalRounds : totalRounds;
        bankAssets = s.bankAssets != null ? s.bankAssets : bankAssets;
        gameActive = !!s.gameActive;
        customStocks = s.customStocks || [];
        lotteries = s.lotteries || [];
        lotteryJackpot = s.lotteryJackpot || 0;
        decisionState = s.decisionState || 'idle';
        decidingPlayerId = s.decidingPlayerId != null ? s.decidingPlayerId : null;
        playerDecisionStatus = s.playerDecisionStatus || {};
        sealedStocks = s.sealedStocks || {};
        currentDarkHorse = s.currentDarkHorse || null;
        predictionsThisRound = s.predictionsThisRound || {};
        roundEvents = s.roundEvents || {};
        assetsHistory = s.assetsHistory || [];
        stocksHistory = s.stocksHistory || [];
        roundHistory = s.roundHistory || [];
        logsByRound = s.logsByRound || {};
        marketSentiment = s.marketSentiment != null ? s.marketSentiment : 0.5;
        if (s.stocks) {
            Object.keys(s.stocks).forEach(function (k) {
                if (!stocks[k]) return;
                Object.keys(s.stocks[k]).forEach(function (f) { stocks[k][f] = s.stocks[k][f]; });
            });
        }
        if (Array.isArray(s.logs)) logBuffer = s.logs.slice();
        if (Array.isArray(s.banners)) bannerBuffer = s.banners.slice();
        pendingInfo = s.pendingInfo ? { title: s.pendingInfo.title, body: s.pendingInfo.body, callback: null } : null;
        pendingEvent = null;
        if (window.Sync) {
            window.Sync.seats = Array.isArray(s.seats) ? s.seats : (window.Sync.seats || []);
        }
        notify();
    }

    function netConfigureOnlineGame(cfg) {
        cfg = cfg || {};
        var humanNames = cfg.humanNames || [];
        inputValue('human-players', humanNames.length);
        inputValue('ai-players', cfg.aiCount != null ? cfg.aiCount : 1);
        inputValue('total-rounds', cfg.totalRounds != null ? cfg.totalRounds : 60);
        inputValue('admin-ai-difficulty', cfg.aiDifficulty || 'medium');
        try { if (typeof initGame === 'function') initGame(false); } catch (e) { console.error('[XFW] configureOnlineGame', e); }
        var hi = 0;
        if (typeof players !== 'undefined') {
            players.forEach(function (p) {
                if (p.isAI || p.isExternal) return;
                if (humanNames[hi]) p.name = humanNames[hi];
                hi++;
            });
        }
        notify();
    }

    function execNetAction(pid, type, d) {
        try {
            switch (type) {
                case 'invest':
                    if (typeof investStock === 'function') investStock(pid, d.stockType, d.shares);
                    break;
                case 'withdraw':
                    if (typeof withdrawStock === 'function') withdrawStock(pid, d.stockType, d.shares);
                    break;
                case 'buyLottery':
                    if (typeof buyLottery === 'function') buyLottery(pid, d.lotteryId, d.quantity);
                    break;
                case 'createCustomStock': {
                    var r = (typeof createCustomStock === 'function')
                        ? createCustomStock(pid, d.name, d.amount, d.risk, d.volPercent) : null;
                    if (r && r.ok === false) return { ok: false, reason: '创建自建股未生效' };
                    break;
                }
                case 'revokeCustomStock':
                    if (typeof revokeCustomStock === 'function') revokeCustomStock(pid, d.stockId);
                    break;
                case 'investCustomStock':
                    if (typeof investCustomStock === 'function') investCustomStock(pid, d.stockId, d.amount);
                    break;
                case 'withdrawCustomStock':
                    if (typeof withdrawCustomStock === 'function') withdrawCustomStock(pid, d.stockId, d.amount);
                    break;
                case 'makePrediction':
                    if (typeof makePrediction === 'function') makePrediction(pid, d.key || d.stockKey, d.direction, d.amount);
                    break;
                case 'undoPrediction':
                    if (typeof undoPrediction === 'function') undoPrediction(pid);
                    break;
                case 'startDecision':
                    if (typeof startDecision === 'function') startDecision(pid);
                    break;
                case 'completeDecision':
                    if (typeof completeDecision === 'function') completeDecision(pid);
                    break;
                case 'cancelDecision':
                    if (typeof cancelDecision === 'function') cancelDecision(pid);
                    break;
                case 'closeMarket':
                    if (typeof closeMarket === 'function') closeMarket();
                    break;
                case 'endGame':
                    if (typeof directEndGame === 'function') directEndGame();
                    else if (typeof endGame === 'function') endGame(true);
                    break;
                default:
                    return { ok: false, reason: '未知操作' };
            }
        } catch (e) {
            console.error('[XFW.net] applyAction', e);
            return { ok: false, reason: e.message };
        }
        return { ok: true };
    }

    function netApplyAction(pid, type, data) {
        pid = Number(pid);
        data = data || {};
        if (typeof players === 'undefined' || !players[pid]) return { ok: false, reason: '玩家不存在' };
        if (!gameActive) return { ok: false, reason: '对局尚未开始' };
        var p = players[pid];
        if (!p || p.bankrupt) return { ok: false, reason: '该玩家已破产' };
        if (playerDecisionStatus[pid] === 'done') return { ok: false, reason: '你本轮已完成决策' };

        var turnTypes = ['invest', 'withdraw', 'buyLottery', 'createCustomStock', 'revokeCustomStock',
            'investCustomStock', 'withdrawCustomStock', 'makePrediction', 'undoPrediction',
            'completeDecision', 'cancelDecision'];
        if (turnTypes.indexOf(type) >= 0) {
            if (decisionState !== 'deciding' || decidingPlayerId !== pid) {
                return { ok: false, reason: '现在不是你的回合' };
            }
        }
        var r = execNetAction(pid, type, data);
        if (r && r.ok === false) return { ok: false, reason: r.reason || '操作未生效' };
        return { ok: true };
    }

    function netShowRemoteInfo(title, body) {
        pendingInfo = { title: String(title || ''), body: String(body || ''), callback: null };
        notify();
    }

    function netShowRemoteBanner(text, type, title) {
        bannerBuffer.push({
            id: ++bannerSeq, message: String(text || ''), type: type || 'info',
            title: title || '', icon: '', duration: undefined
        });
        if (bannerBuffer.length > 30) bannerBuffer.shift();
        notify();
    }

    function netShowRemoteEvent(evt) {
        pendingEvent = { evt: evt, done: function () { pendingEvent = null; notify(); } };
        notify();
    }

    api.net = {
        setMode: function (m) { window.GAME_MODE = m || 'local'; },
        getMode: function () { return window.GAME_MODE || 'local'; },
        setSelf: function (s) {
            if (!window.Sync) window.Sync = { myPlayerId: null, myName: '', seats: [] };
            if (s) {
                window.Sync.myPlayerId = s.playerId;
                if (s.name != null) window.Sync.myName = s.name;
            }
        },
        setSeats: function (seats) {
            if (!window.Sync) window.Sync = { myPlayerId: null, myName: '', seats: [] };
            window.Sync.seats = seats || [];
        },
        serializeState: netSerializeState,
        applyState: netApplyState,
        configureOnlineGame: netConfigureOnlineGame,
        applyAction: netApplyAction,
        showRemoteInfo: netShowRemoteInfo,
        showRemoteBanner: netShowRemoteBanner,
        showRemoteEvent: netShowRemoteEvent,
        onEvent: netOnEvent
    };

    window.XFW = api;
})();
