/*
 * 小富翁股票投资游戏 · 引擎 bundle（自动生成，勿手改）
 * 由 scripts/build-engine.mjs 生成，来源为原项目 src/ 引擎层。
 */
"use strict";
/* ===== src/core/01-state.js ===== */
//  1. 全局状态
        // ================================================================

        let players = [];
        let round = 1;
        let totalRounds = 60;
        let bankAssets = 200000;
        let gameActive = true;
        let humanCount = 1;
        let aiCount = 1;
        let playerCount = 2;
        let assetsHistory = [];
        let stocksHistory = [];
        let logsByRound = {};
        let allLogsExpanded = true;
        let logPanelVisible = true;
        // v9.2: 每轮历史快照（用于历史记录面板）
        let roundHistory = [];
        // v9.3: 被封股票（跑路），key -> { sealedRound, recoverRound }
        let sealedStocks = {};

        let externalAIConfigs = [];

        // ---- 股票定义 ----
        let stocks = {
            A: { value: 0, history: [], recentMultiplier: 1, name: 'A股', color: '#81c784', maxUp: 0.18, maxDown: 0,
                trend: 0, netFlow: 0, volatility: 0.08, price: 100 },
            B: { value: 0, history: [], recentMultiplier: 1, name: 'B股', color: '#e57373', maxUp: 0.80, maxDown: -0.40,
                trend: 0, netFlow: 0, volatility: 0.25, price: 100 },
            C: { value: 0, history: [], recentMultiplier: 1, name: 'C股', color: '#ce93d8', maxUp: 1.20, maxDown: -0.60,
                trend: 0, netFlow: 0, volatility: 0.40, price: 100 },
            D: { value: 0, history: [], recentMultiplier: 1, name: 'D股', color: '#4db6ac', maxUp: 0.10, maxDown: -0.05,
                trend: 0, netFlow: 0, volatility: 0.04, price: 100 }
        };
        let customStocks = [];
        let lotteries = [];
        let lotteryJackpot = 0;

        let adminMode = false;
        // 暴露给内联脚本（onAllModulesLoaded 早于 window.onload，无法用 enableAdminSettings）
        window.setAdminMode = function(v) { adminMode = !!v; };
        window.getAdminMode = function() { return adminMode };
        let INIT_PLAYER_MONEY = 5000;
        let INIT_BANK_MONEY = 200000;
        let LOOT_THRESHOLD = 8000;
        let LOOT_RATIO = 15;
        let BANNER_DURATION = 4;
        let AI_THINK_MIN = 4;
        let AI_THINK_MAX = 8;

        // ---- v9.1 特性：破产资助金 ----
        let BANKRUPTCY_THRESHOLD = 100; // 破产阈值（默认100元）
        let BANKRUPTCY_FUND = 1000; // 破产救助金（默认1000元）

        let DARK_HORSE_MULTIPLIER = 2.0;
        let DARK_HORSE_PROB = 0.35;
        let currentDarkHorse = null;
        let marketSentiment = 0.5;
        let predictionsThisRound = {};

        let INIT_SHARE_PRICE = 100;

        // ---- 管理员配置 ----
        let ADMIN_CONFIG = {
            volatilityScale: 1.0,
            aMaxUp: 0.18,
            bMaxDown: -0.40,
            bMaxUp: 0.80,
            cMaxDown: -0.60,
            cMaxUp: 1.20,
            dMaxDown: -0.05,
            dMaxUp: 0.10,
            lotteryWinScale: 1.0,
            algoMode: '标准',
            aiStopLoss: 0.20,
            aiTakeProfit: 0.50,
            aiCashRatio: 0.15,
            darkHorseMultiplier: 2.0,
            darkHorseProb: 0.35,
            initSharePrice: 100,
            bankruptcyThreshold: 100, // v9.1
            bankruptcyFund: 1000, // v9.1
            animations: false, // v10.x 高级动画开关（Beta，默认关闭）
            aiDifficulty: 'random' // v10.2: AI难度 random/easy/medium/hard
        };

        // ---- 成就（v9.1 移除 bankrupt 成就） ----
        const ACHIEVEMENT_DEFS = {
            first_invest: { id: 'first_invest', name: '首次投资', icon: '💎', desc: '完成第一次股票投资', defaultRewardRatio: 0.10 },
            invest_master: { id: 'invest_master', name: '投资达人', icon: '📊', desc: '累计投资金额达到 ¥10,000', defaultRewardRatio: 0.12 },
            stock_god: { id: 'stock_god', name: '股神', icon: '👑', desc: '单只股票持仓超过 ¥5,000', defaultRewardRatio: 0.15 },
            lottery_win: { id: 'lottery_win', name: '彩票幸运儿', icon: '🍀', desc: '中得彩票一次', defaultRewardRatio: 0.08 },
            lottery_scam: { id: 'lottery_scam', name: '彩票倒霉蛋', icon: '💔', desc: '遭遇彩票诈骗', defaultRewardRatio: 0.05 },
            millionaire: { id: 'millionaire', name: '百万富翁', icon: '💰', desc: '总资产超过 ¥100,000', defaultRewardRatio: 0.20 },
            // v9.1: 移除 bankrupt 成就
            trade_freak: { id: 'trade_freak', name: '交易狂', icon: '🔄', desc: '累计交易次数超过 20 次', defaultRewardRatio: 0.10 },
            steady_investor: { id: 'steady_investor', name: '稳健投资者', icon: '🛡️', desc: '只持有A股和D股，总资产>5,000',
                defaultRewardRatio: 0.10 },
            adventurer: { id: 'adventurer', name: '冒险家', icon: '🚀', desc: '持有C股超过 ¥3,000', defaultRewardRatio: 0.12 }
        };
        const ACHIEVEMENT_IDS = Object.keys(ACHIEVEMENT_DEFS);
        let achievementRewardRatios = {};
        ACHIEVEMENT_IDS.forEach(id => {
            achievementRewardRatios[id] = ACHIEVEMENT_DEFS[id].defaultRewardRatio;
        });

        let CHART_TYPE = 'line';

        const LOTTERY_TYPES = [
            { name: '福彩快乐8', price: 200, winProb: 0.12, rewardRatio: 0.20, scamRate: 0.18, fineMin: 0.10,
                fineMax: 0.25 },
            { name: '体彩大乐透', price: 500, winProb: 0.06, rewardRatio: 0.25, scamRate: 0.14, fineMin: 0.12,
                fineMax: 0.30 },
            { name: '幸运刮刮乐', price: 100, winProb: 0.22, rewardRatio: 0.15, scamRate: 0.22, fineMin: 0.08,
                fineMax: 0.20 },
            { name: '超级百万', price: 1000, winProb: 0.025, rewardRatio: 0.30, scamRate: 0.10, fineMin: 0.15,
                fineMax: 0.35 },
            { name: '财富密码', price: 300, winProb: 0.09, rewardRatio: 0.18, scamRate: 0.16, fineMin: 0.10,
                fineMax: 0.22 }
        ];

        const SCAM_EVENTS = [
            '彩票中心被黑客攻击，所有资金被盗！',
            '彩票发行商跑路，您的投资血本无归！',
            '开奖结果被篡改，您的彩票无效！',
            '税务部门介入，彩票奖金被冻结并罚款！',
            '彩票系统故障，您的订单被判定为欺诈！',
            '监管机构查封彩票，投资者血本无归！'
        ];

        const RANDOM_EVENTS = [{
            id: 'policy',
            name: '政策利好',
            icon: '📈',
            type: 'positive',
            desc: '政府出台利好政策，{stock}全线上涨！',
            effect: (s) => ({ stock: s, multiplier: 1.28 })
        }, {
            id: 'blackswan',
            name: '黑天鹅',
            icon: '📉',
            type: 'negative',
            desc: '突发黑天鹅事件，{stock}大幅下跌！',
            effect: (s) => ({ stock: s, multiplier: 0.58 })
        }, {
            id: 'earnings',
            name: '财报超预期',
            icon: '💰',
            type: 'positive',
            desc: '{stock}财报超预期，股价暴涨！',
            effect: (s) => ({ stock: s, multiplier: 1.48 })
        }, {
            id: 'panic',
            name: '市场恐慌',
            icon: '😱',
            type: 'negative',
            desc: '恐慌情绪蔓延，所有股票普跌！',
            effect: () => ({ all: true, multiplier: 0.82 })
        }, {
            id: 'ratecut',
            name: '央行降息',
            icon: '🏦',
            type: 'positive',
            desc: '央行宣布降息，市场整体向好！',
            effect: () => ({ all: true, multiplier: 1.16 })
        }, {
            id: 'techboom',
            name: '科技繁荣',
            icon: '🚀',
            type: 'positive',
            desc: '科技板块迎来爆发，C股飙升！',
            effect: () => ({ stock: 'C', multiplier: 1.55 })
        }, {
            id: 'oilcrash',
            name: '油价暴跌',
            icon: '🛢️',
            type: 'positive',
            desc: '原油价格暴跌，航空、运输股受益！',
            effect: () => ({ all: true, multiplier: 1.08 })
        }, {
            id: 'regulation',
            name: '监管收紧',
            icon: '⚖️',
            type: 'negative',
            desc: '监管政策收紧，市场承压！',
            effect: () => ({ all: true, multiplier: 0.90 })
        }];


        let assetsChart = null;
        let stocksChart = null;

        // ---- AI 异步控制 ----
        let aiThinkTimer = null;
        let aiThinkStartTime = 0;
        let aiThinkPlayerId = null;
        let pendingAITimeout = null;

        // ---- 决策状态 ----
        let decisionState = 'idle';
        let decidingPlayerId = null;
        let playerDecisionStatus = {};

        // ---- 记录每轮事件用于收盘显示 ----
        let roundEvents = {};

        // ================================================================


/* ===== src/utils/02-utils.js ===== */
//  2. 工具函数
        // ================================================================

        /** 格式化金额（整数，带货币符号） */
        function fmt(v) { return '¥' + Math.round(v).toLocaleString(); }

        /** 限制数值范围 */
        function clamp(v, mn, mx) { return Math.max(mn, Math.min(mx, v)); }

        /** 随机浮点数 */
        function rand(mn, mx) { return mn + Math.random() * (mx - mn); }

        /** 随机整数（包含两端） */
        function randInt(mn, mx) { return Math.floor(rand(mn, mx + 1)); }

        /** 四舍五入取整（金额单位） */
        function toInt(v) { return Math.round(v); }

        // ================================================================


/* ===== src/core/05-stock-algorithm.js ===== */
//  5. 股票算法（含黑马股）
        // ================================================================

        function calcStockMultiplier(stockKey, isCustom = false, darkHorseMult = 1) {
            let s = isCustom ? null : stocks[stockKey];
            let volScale = ADMIN_CONFIG.volatilityScale || 1.0;
            let mode = ADMIN_CONFIG.algoMode || '标准';

            if (!isCustom) {
                let trend = s.trend || 0;
                let histLen = s.history ? s.history.length : 0;
                let realizedVol = 0;
                if (histLen > 2) {
                    let recent = s.history.slice(-6);
                    let sumSq = recent.reduce((acc, h) => acc + Math.pow((h.multiplier || h) - 1, 2), 0);
                    realizedVol = Math.sqrt(sumSq / Math.max(recent.length, 1));
                }
                let garchVol = 0.08 + 0.5 * realizedVol + 0.3 * Math.abs(trend);
                let modeMult = 1.0;
                if (mode === '平稳') modeMult = 0.55;
                else if (mode === '剧烈') modeMult = 1.6;
                garchVol *= modeMult * volScale;
                let flowImpact = 0;
                if (s.netFlow !== undefined && s.value > 0) {
                    flowImpact = 0.018 * Math.tanh(s.netFlow / Math.max(s.value, 1000) * 5);
                }
                let meanRevStrength = 0.08 + 0.12 * Math.min(Math.abs(trend) * 5, 0.5);
                let meanReversion = -meanRevStrength * trend;
                let momentumBoost = trend * 0.35 * Math.exp(-Math.abs(trend) * 4);
                let skew = trend < -0.02 ? 1.3 : trend > 0.02 ? 0.85 : 1.0;
                let shock = rand(-garchVol * skew, garchVol);
                let raw = 1 + trend + meanReversion + momentumBoost + flowImpact + shock;
                let capped = clamp(raw, 1 + s.maxDown, 1 + s.maxUp);
                if (stockKey === 'A') capped = Math.max(1, capped);

                if (darkHorseMult > 1) {
                    let base = capped - 1;
                    capped = 1 + base * darkHorseMult;
                    capped = clamp(capped, 1 + s.maxDown * darkHorseMult, 1 + s.maxUp * darkHorseMult);
                    if (stockKey === 'A') capped = Math.max(1, capped);
                }

                s.trend = 0.6 * s.trend + 0.4 * (capped - 1);
                s.netFlow = 0;
                return capped;
            } else {
                // 自建股与普通股共用算法：趋势/均值回归/GARCH波动/资金流/涨跌停
                // 基础波动率由创办者设定的波动系数决定，drift 为长期漂移
                let cs = stockKey;
                // 旧存档字段容错
                if (cs.volatility === undefined) cs.volatility = 0.12;
                if (cs.maxDown === undefined) cs.maxDown = Math.abs(cs.downRatio || 0.2);
                if (cs.drift === undefined) cs.drift = 0;
                if (cs.netFlow === undefined) cs.netFlow = 0;
                let histLen = cs.history ? cs.history.length : 0;
                let realizedVol = 0;
                if (histLen > 2) {
                    let recent = cs.history.slice(-6);
                    let sumSq = recent.reduce((acc, h) => acc + Math.pow((h.multiplier || h) - 1, 2), 0);
                    realizedVol = Math.sqrt(sumSq / Math.max(recent.length, 1));
                }
                let garchVol = cs.volatility * 0.6 + 0.5 * realizedVol + 0.3 * Math.abs(cs.trend || 0);
                let modeMult = 1.0;
                if (mode === '平稳') modeMult = 0.55;
                else if (mode === '剧烈') modeMult = 1.6;
                garchVol *= modeMult * volScale;
                let flowImpact = 0;
                if (cs.netFlow !== undefined && cs.value > 0) {
                    flowImpact = 0.018 * Math.tanh(cs.netFlow / Math.max(cs.value, 1000) * 5);
                }
                let csTrend = cs.trend || 0;
                let meanRevStrength = 0.08 + 0.12 * Math.min(Math.abs(csTrend) * 5, 0.5);
                let meanReversion = -meanRevStrength * csTrend;
                let momentumBoost = csTrend * 0.35 * Math.exp(-Math.abs(csTrend) * 4);
                let skew = csTrend < -0.02 ? 1.3 : csTrend > 0.02 ? 0.85 : 1.0;
                let shock = rand(-garchVol * skew, garchVol);
                let drift = cs.drift || 0;
                let raw = 1 + drift + csTrend + meanReversion + momentumBoost + flowImpact + shock;
                let result = clamp(raw, 1 - cs.maxDown, 1 + cs.maxUp);
                if (darkHorseMult > 1) {
                    let base = result - 1;
                    result = 1 + base * darkHorseMult;
                    result = clamp(result, 1 - cs.maxDown * darkHorseMult, 1 + cs.maxUp * darkHorseMult);
                }
                cs.trend = 0.6 * csTrend + 0.4 * (result - 1);
                return result;
            }
        }

        function calcAllMultipliers(eventMult, darkHorseInfo) {
            eventMult = eventMult || { A: 1, B: 1, C: 1, D: 1 };
            let mults = {};

            let darkHorseKey = null;
            let darkHorseMult = 1;
            if (darkHorseInfo && darkHorseInfo.active) {
                darkHorseKey = darkHorseInfo.key;
                darkHorseMult = darkHorseInfo.multiplier || DARK_HORSE_MULTIPLIER;
            }

            Object.keys(stocks).forEach(k => {
                let isDark = (darkHorseKey === k);
                let dhMult = isDark ? darkHorseMult : 1;
                let base = calcStockMultiplier(k, false, dhMult);
                let combined = base * (eventMult[k] || 1);
                if (k === 'A') combined = Math.max(1, combined);
                mults[k] = combined;
                stocks[k].recentMultiplier = combined;
                stocks[k].price = Math.round(stocks[k].price * combined);
                if (stocks[k].price < 1) stocks[k].price = 1;
            });

            customStocks.forEach((cs, idx) => {
                if (cs.revoked) return;
                let isDark = (darkHorseKey === `custom_${idx}`);
                let dhMult = isDark ? darkHorseMult : 1;
                let mult = calcStockMultiplier(cs, true, dhMult);
                mult = mult * (eventMult[`custom_${idx}`] || 1);
                cs.recentMultiplier = mult;
                mults[`custom_${idx}`] = mult;
            });

            return mults;
        }

        // ================================================================


/* ===== src/modules/06-lottery.js ===== */
//  6. 彩票
        // ================================================================

        function initLotteries() {
            let winScale = ADMIN_CONFIG.lotteryWinScale || 1.0;
            lotteries = LOTTERY_TYPES.map((lt, idx) => ({
                id: idx,
                name: lt.name,
                price: lt.price,
                winProb: clamp(lt.winProb * winScale, 0.001, 0.99),
                rewardRatio: lt.rewardRatio,
                scamRate: lt.scamRate || 0.12,
                fineMin: lt.fineMin || 0.10,
                fineMax: lt.fineMax || 0.25,
                tickets: [],
                jackpot: 0
            }));
            lotteryJackpot = 0;
        }

        function buyLottery(playerId, lotteryId, quantity) {
            let p = players[playerId];
            if (p.bankrupt) return false;
            let lot = lotteries[lotteryId];
            let totalCost = lot.price * quantity;
            if (p.cash < totalCost) return false;
            p.cash -= totalCost;
            let jackpotContribution = Math.round(totalCost * 0.08);
            lot.jackpot = (lot.jackpot || 0) + jackpotContribution;
            lotteryJackpot += jackpotContribution;
            let numbers = [];
            for (let i = 0; i < quantity; i++) {
                let num = randInt(0, 999999);
                lot.tickets.push({ playerId, number: num });
                numbers.push(num);
            }
            addLog(`${p.name} 购买 ${quantity} 张 ${lot.name}，号码 ${numbers.join(', ')}`, 'profit');
            updatePlayersDisplay();
            updateAchievementStats(playerId, 'lottery', totalCost, 'lottery');
            return true;
        }

        function drawLotteries() {
            if (!roundEvents[round]) roundEvents[round] = { lotteryWins: [], lotteryScams: [], predictions: [] };

            lotteries.forEach(lot => {
                if (lot.tickets.length === 0) return;
                let scamTriggered = Math.random() < lot.scamRate;
                if (scamTriggered) {
                    let buyerMap = {};
                    lot.tickets.forEach(t => {
                        if (!buyerMap[t.playerId]) buyerMap[t.playerId] = 0;
                        buyerMap[t.playerId] += 1;
                    });
                    let scamDesc = SCAM_EVENTS[randInt(0, SCAM_EVENTS.length - 1)];
                    addLog(`⚠️ 【${lot.name}】${scamDesc}`, 'loss');
                    Object.keys(buyerMap).forEach(pid => {
                        let p = players[parseInt(pid)];
                        let count = buyerMap[pid];
                        let totalCost = lot.price * count;
                        let fineRatio = rand(lot.fineMin, lot.fineMax);
                        let fine = Math.round(p.cash * fineRatio);
                        fine = Math.max(100, fine);
                        if (p && !p.bankrupt) {
                            if (p.achievementStats) p.achievementStats.hasBeenScammed = true;
                            if (p.cash >= fine) {
                                p.cash -= fine;
                                bankAssets += fine;
                                addLog(`💀 ${p.name} 因彩票诈骗被罚款 ${fmt(fine)}`, 'loss');
                                showBanner(`${p.name} 因彩票诈骗被罚款 ${fmt(fine)}`, 'error', null, '💔 彩票诈骗');
                                roundEvents[round].lotteryScams.push(`${p.name} 被罚款 ${fmt(fine)}`);
                            } else {
                                let remaining = fine - p.cash;
                                p.cash = 0;
                                let totalAssets = p.totalAssets();
                                if (totalAssets > 0) {
                                    let ratio = remaining / totalAssets;
                                    ['A', 'B', 'C', 'D'].forEach(k => {
                                        let shares = p[`shares${k}`] || 0;
                                        if (shares > 0) {
                                            let reduce = Math.floor(shares * ratio);
                                            if (reduce > 0) {
                                                p[`shares${k}`] -= reduce;
                                                let price = stocks[k].price;
                                                bankAssets += reduce * price;
                                                remaining -= reduce * price;
                                            }
                                        }
                                    });
                                    if (remaining > 0) {
                                        p.bankrupt = true;
                                        p.cash = 0;
                                        ['A', 'B', 'C', 'D'].forEach(k => p[`shares${k}`] = 0);
                                        p.customStockInvestments = {};
                                        if (p.achievementStats) p.achievementStats.hasBankrupted = true;
                                        addLog(`💀 ${p.name} 因彩票诈骗破产！`, 'loss');
                                        showBanner(`${p.name} 因彩票诈骗破产！`, 'error', null, '💀 破产');
                                        roundEvents[round].lotteryScams.push(`${p.name} 破产`);
                                    } else {
                                        addLog(`💀 ${p.name} 变卖资产缴付彩票罚款 ${fmt(fine)}`, 'loss');
                                        showBanner(`${p.name} 变卖资产缴付彩票罚款 ${fmt(fine)}`, 'warning', null,
                                            '💔 罚款');
                                        roundEvents[round].lotteryScams.push(`${p.name} 变卖资产缴罚款`);
                                    }
                                } else {
                                    p.bankrupt = true;
                                    p.cash = 0;
                                    if (p.achievementStats) p.achievementStats.hasBankrupted = true;
                                    addLog(`💀 ${p.name} 因彩票诈骗破产！`, 'loss');
                                    showBanner(`${p.name} 因彩票诈骗破产！`, 'error', null, '💀 破产');
                                    roundEvents[round].lotteryScams.push(`${p.name} 破产`);
                                }
                            }
                        }
                    });
                    lot.tickets = [];
                    lot.jackpot = 0;
                    return;
                }
                let winners = [];
                lot.tickets.forEach(ticket => {
                    if (Math.random() < lot.winProb) {
                        winners.push(ticket);
                    }
                });
                if (winners.length > 0) {
                    let jackpotShare = lot.jackpot > 0 ? Math.round(lot.jackpot / winners.length) : 0;
                    let totalReward = 0;
                    winners.forEach(w => {
                        let p = players[w.playerId];
                        if (!p.bankrupt) {
                            let reward = Math.round(p.cash * lot.rewardRatio) + jackpotShare;
                            reward = Math.max(reward, 100);
                            p.cash += reward;
                            totalReward += reward;
                            if (p.achievementStats) p.achievementStats.hasWonLottery = true;
                            addLog(`🎉 彩票开奖：${lot.name}，${p.name} 的号码 ${w.number} 中得 ${fmt(reward)}！`,
                                'profit');
                            showBanner(`${p.name} 中得 ${lot.name} 奖金 ${fmt(reward)}！`, 'success', null,
                                '🍀 彩票中奖');
                            roundEvents[round].lotteryWins.push(`${p.name} 中奖 ${fmt(reward)}`);
                        }
                    });
                    bankAssets -= totalReward;
                    lot.jackpot = 0;
                } else {
                    if (lot.tickets.length > 0) {
                        addLog(`🎫 ${lot.name} 开奖，无人中奖 (奖池累积 ${fmt(lot.jackpot)})`, 'event');
                    }
                }
                lot.tickets = [];
            });
            bankAssets = Math.round(bankAssets);
            if (bankAssets < 0) bankAssets = 0;
            lotteryJackpot = 0;
        }

        // ================================================================


/* ===== src/modules/07-custom-stock.js ===== */
//  7. 自建股

        // 自建股详情弹窗（自定义模态框）
        function showCustomStockDetail(stockId) {
            let cs = customStocks[stockId];
            if (!cs) return;
            let creator = players[cs.creatorId];
            let creatorName = creator ? creator.name : '未知';
            // 持仓统计
            let holderCount = 0, totalHolding = 0;
            for (let p of players) {
                let inv = p.customStockInvestments && p.customStockInvestments[cs.id];
                if (inv && inv > 0) { holderCount++; totalHolding += inv; }
            }
            let riskColor = cs.riskLevel === '高' ? '#f87171' : cs.riskLevel === '中' ? '#facc15' : '#4ade80';
            let riskBg = cs.riskLevel === '高' ? 'rgba(248,113,113,0.15)' : cs.riskLevel === '中' ? 'rgba(250,204,21,0.15)' : 'rgba(74,222,128,0.15)';
            let ratioText = cs.ratio ? cs.ratio.toFixed(2) + ' : 1' : '—';
            let upPct = ((cs.maxUp||0)*100).toFixed(0);
            let downPct = ((cs.maxDown||0)*100).toFixed(0);
            let volPct = cs.volatility ? (cs.volatility*100).toFixed(0) : '—';

            // 动态创建模态框（如果不存在）
            let overlay = document.getElementById('cs-detail-modal');
            if (!overlay) {
                overlay = document.createElement('div');
                overlay.id = 'cs-detail-modal';
                overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.78);z-index:9500;display:none;justify-content:center;align-items:center;backdrop-filter:blur(8px);padding:20px;overflow-y:auto;';
                document.body.appendChild(overlay);
            }
            overlay.innerHTML = `
                <div style="background:var(--bg-card);border-radius:18px;max-width:480px;width:100%;max-height:85vh;overflow-y:auto;border:1px solid rgba(255,183,77,0.3);box-shadow:0 8px 40px rgba(0,0,0,0.5),0 0 30px rgba(255,183,77,0.08);animation:csModalIn 0.25s ease-out;-webkit-overflow-scrolling:touch;">
                    <style>@keyframes csModalIn{from{opacity:0;transform:translateY(16px) scale(0.97)}to{opacity:1;transform:translateY(0) scale(1)}}</style>
                    <!-- 标题栏 -->
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:18px 20px 14px;border-bottom:1px solid rgba(255,255,255,0.08);">
                        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                            <span style="font-size:1.25rem;font-weight:bold;color:var(--accent-gold);">${cs.name}</span>
                            <span style="font-size:0.7rem;padding:2px 8px;border-radius:10px;background:rgba(255,183,77,0.15);color:#ffb74d;border:1px solid rgba(255,183,77,0.3);">自建股</span>
                            <span style="font-size:0.7rem;padding:2px 8px;border-radius:10px;background:${riskBg};color:${riskColor};border:1px solid ${riskColor};">${cs.riskLevel || '—'}风险</span>
                        </div>
                        <button id="cs-detail-close" style="background:none;border:none;color:var(--text-secondary);font-size:1.3rem;cursor:pointer;padding:4px 8px;border-radius:8px;line-height:1;" onmouseover="this.style.background='rgba(255,255,255,0.08)'" onmouseout="this.style.background='none'">✕</button>
                    </div>
                    <!-- 市值大数字 -->
                    <div style="padding:16px 20px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.08);">
                        <div style="font-size:0.75rem;color:var(--text-secondary);margin-bottom:4px;">当前市值</div>
                        <div style="font-size:2rem;font-weight:bold;color:var(--accent-gold);">${fmt(cs.value || 0)}</div>
                        <div style="font-size:0.75rem;color:var(--text-secondary);margin-top:4px;">创建者：${creatorName} · 初始投资 ${fmt(cs.initInvestment || 0)}</div>
                    </div>
                    <!-- 详情网格 -->
                    <div style="padding:16px 20px;display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                        <div style="background:rgba(255,255,255,0.04);border-radius:10px;padding:10px 12px;">
                            <div style="font-size:0.7rem;color:var(--text-secondary);">涨跌比</div>
                            <div style="font-size:1rem;font-weight:bold;color:var(--text-primary);">${ratioText}</div>
                        </div>
                        <div style="background:rgba(255,255,255,0.04);border-radius:10px;padding:10px 12px;">
                            <div style="font-size:0.7rem;color:var(--text-secondary);">波动系数</div>
                            <div style="font-size:1rem;font-weight:bold;color:var(--text-primary);">±${volPct}%</div>
                        </div>
                        <div style="background:rgba(74,222,128,0.08);border-radius:10px;padding:10px 12px;">
                            <div style="font-size:0.7rem;color:var(--text-secondary);">涨停</div>
                            <div style="font-size:1rem;font-weight:bold;color:#4ade80;">+${upPct}%</div>
                        </div>
                        <div style="background:rgba(248,113,113,0.08);border-radius:10px;padding:10px 12px;">
                            <div style="font-size:0.7rem;color:var(--text-secondary);">跌停</div>
                            <div style="font-size:1rem;font-weight:bold;color:#f87171;">−${downPct}%</div>
                        </div>
                        <div style="background:rgba(255,255,255,0.04);border-radius:10px;padding:10px 12px;">
                            <div style="font-size:0.7rem;color:var(--text-secondary);">持仓人数</div>
                            <div style="font-size:1rem;font-weight:bold;color:var(--text-primary);">${holderCount} 人</div>
                        </div>
                        <div style="background:rgba(255,255,255,0.04);border-radius:10px;padding:10px 12px;">
                            <div style="font-size:0.7rem;color:var(--text-secondary);">总持仓额</div>
                            <div style="font-size:1rem;font-weight:bold;color:var(--text-primary);">${fmt(totalHolding)}</div>
                        </div>
                    </div>
                    <!-- 底部 -->
                    <div style="padding:12px 20px 18px;border-top:1px solid rgba(255,255,255,0.08);display:flex;justify-content:space-between;align-items:center;">
                        <span style="font-size:0.7rem;color:var(--text-secondary);">股票ID: #${cs.id}</span>
                        <button id="cs-detail-ok" style="background:var(--accent,#4a9eff);color:#fff;border:none;padding:8px 24px;border-radius:10px;cursor:pointer;font-size:0.9rem;font-weight:bold;">关闭</button>
                    </div>
                </div>`;
            overlay.style.display = 'flex';
            document.body.classList.add('modal-open');
            // 绑定关闭
            function closeCs() { overlay.style.display = 'none'; document.body.classList.remove('modal-open'); }
            overlay.querySelector('#cs-detail-close').onclick = closeCs;
            overlay.querySelector('#cs-detail-ok').onclick = closeCs;
            overlay.onclick = function(e) { if (e.target === overlay) closeCs(); };
        }

        // ================================================================

        // 自建股参数公式（v10.1 新语义）：
        //   - 初始投资金额  → 决定 上涨:下跌 的比例（投资越多，上涨相对下跌越大）
        //   - 风险等级      → 同时决定涨停与跌停的幅度（风险越高，涨跌都越大）
        //   - 波动系数      → 决定每轮实际涨跌的量（标准差）
        // 上涨/下跌/事件与普通股共用同一套 GARCH+均值回归+资金流+涨跌停算法
        function customStockParams(initInvestment, riskLevel, volPercent) {
            const riskBase = ({ '低': 0.10, '中': 0.18, '高': 0.30 })[riskLevel] || 0.18;
            // 涨跌比：投资 8000 元达到 2.0，上限 2.5
            const ratio = 1 + clamp(Number(initInvestment) / 8000, 0, 1.5);
            const maxDown = riskBase;               // 跌停幅度（风险决定）
            const maxUp = riskBase * ratio;          // 涨停幅度（风险×投资比）
            const volatility = clamp(Number(volPercent) / 100, 0.04, 0.35); // 每轮波动标准差
            const band = volatility * 2;             // 常见波动区间（约 ±2σ）
            const riskText = riskLevel === '低' ? '🟢 低风险' : riskLevel === '高' ? '🔴 高风险' : '🟡 中风险';
            return { volatility, maxUp, maxDown, ratio, band, riskText, drift: 0 };
        }

        function createCustomStock(creatorId, name, initInvestment, riskLevel, volPercent) {
            let creator = players[creatorId];
            if (!creator || !name.trim()) return { ok: false };
            name = name.trim().slice(0, 12);

            initInvestment = Math.round(Number(initInvestment));
            if (!isFinite(initInvestment) || initInvestment <= 0) {
                showBanner('请输入有效的初始投资金额（正整数）', 'warning', null, '⚠️ 创建失败');
                return { ok: false };
            }
            if (initInvestment < 100) {
                showBanner('初始投资至少需要 100 元', 'warning', null, '⚠️ 金额过小');
                return { ok: false };
            }
            if (initInvestment > creator.cash) {
                showBanner(`初始投资不能超过现金 ${fmt(creator.cash)}`, 'warning', null, '⚠️ 资金不足');
                return { ok: false };
            }
            let activeCount = customStocks.filter(cs => !cs.revoked).length;
            if (activeCount >= 4) {
                showBanner('最多创建 4 只自建股', 'warning', null, '⚠️ 数量超限');
                return { ok: false };
            }

            let params = customStockParams(initInvestment, riskLevel, volPercent);
            let newStock = {
                id: customStocks.length,
                name: name,
                creatorId: creatorId,
                initInvestment: initInvestment,
                riskLevel: riskLevel,
                volatility: params.volatility,
                maxUp: params.maxUp,
                maxDown: params.maxDown,
                ratio: params.ratio,
                drift: 0,
                keepRatio: 0.5,
                downRatio: -params.maxDown,
                value: initInvestment,
                price: 100,
                history: [],
                recentMultiplier: 1,
                netFlow: 0,
                color: '#ffb74d',
                trend: 0,
                revoked: false
            };
            customStocks.push(newStock);

            // 创办者必须初始投资（投多少自己定）
            creator.cash -= initInvestment;
            if (!creator.customStockInvestments) creator.customStockInvestments = {};
            creator.customStockInvestments[newStock.id] = initInvestment;
            updateAchievementStats(creatorId, 'buy', initInvestment, 'custom');

            addLog(`${creator.name} 创办自建股「${name}」并投入 ${fmt(initInvestment)}（涨跌比 ${params.ratio.toFixed(2)}:1，${params.riskText}，波动 ${(params.volatility*100).toFixed(0)}%）`,
                'highlight');
            showBanner(`${creator.name} 创办「${name}」并投入 ${fmt(initInvestment)}`, 'success', null, '✨ 自建股上市');
            updateUI();
            updatePlayersDisplay();
            updateStockStatus();
            if (window.GAME_MODE === 'master' && typeof window.xfwBroadcastState === 'function') window.xfwBroadcastState();
            return { ok: true, stock: newStock };
        }

        // 创办者撤销自建股：所有持有者按当前持仓价值退回现金，股票标记撤销（id 保持稳定）
        function revokeCustomStock(creatorId, stockId) {
            let cs = customStocks[stockId];
            if (!cs || cs.revoked) return false;
            if (cs.creatorId !== creatorId) {
                showBanner('只有创办者可以撤销该自建股', 'warning', null, '⚠️ 无权撤销');
                return false;
            }
            let creator = players[creatorId];
            let refunded = 0;
            players.forEach(p => {
                let hold = p.customStockInvestments ? p.customStockInvestments[stockId] : 0;
                if (hold) {
                    p.cash += hold;
                    refunded += hold;
                    delete p.customStockInvestments[stockId];
                }
            });
            cs.revoked = true;
            cs.value = 0;
            cs.netFlow = 0;
            addLog(`${creator.name} 撤销自建股「${cs.name}」，共退回 ${fmt(refunded)} 给所有持有者`, 'highlight');
            showBanner(`已撤销「${cs.name}」，退回 ${fmt(refunded)}`, 'info', null, '↩️ 撤销创建');
            updateUI();
            updatePlayersDisplay();
            updateStockStatus();
            updateLeaderboard();
            if (window.GAME_MODE === 'master' && typeof window.xfwBroadcastState === 'function') window.xfwBroadcastState();
            return true;
        }

        function investCustomStock(playerId, stockId, amount) {
            let p = players[playerId];
            let stock = customStocks[stockId];
            if (!stock || stock.revoked || p.bankrupt) return;
            amount = Math.round(Number(amount));
            if (!isFinite(amount) || amount <= 0) {
                showBanner('请输入有效金额（正整数）', 'warning', null, '⚠️ 投资失败');
                return;
            }
            if (amount > p.cash) {
                showBanner(`现金不足，最多可投 ${fmt(p.cash)}`, 'warning', null, '⚠️ 资金不足');
                return;
            }
            p.cash -= amount;
            if (!p.customStockInvestments) p.customStockInvestments = {};
            p.customStockInvestments[stockId] = (p.customStockInvestments[stockId] || 0) + amount;
            stock.value += amount;
            stock.netFlow = (stock.netFlow || 0) + amount;
            addLog(`${p.name} 投资自建股「${stock.name}」${fmt(amount)}`, 'profit');
            showBanner(`${p.name} 投资「${stock.name}」${fmt(amount)}`, 'success', null, '📈 投资');
            updateAchievementStats(playerId, 'buy', amount, 'custom');
            updateUI();
            updatePlayersDisplay();
            updateLeaderboard();
            if (window.GAME_MODE === 'master' && typeof window.xfwBroadcastState === 'function') window.xfwBroadcastState();
        }

        function withdrawCustomStock(playerId, stockId, amount) {
            let p = players[playerId];
            let stock = customStocks[stockId];
            if (!stock || stock.revoked || p.bankrupt) return;
            let inv = p.customStockInvestments?.[stockId] || 0;
            let wd = amount ? Math.min(amount, inv) : inv;
            wd = Math.round(wd);
            if (wd <= 0) {
                showBanner('该自建股没有可取回的份额', 'warning', null, '⚠️ 取回失败');
                return;
            }
            p.cash += wd;
            p.customStockInvestments[stockId] -= wd;
            if (p.customStockInvestments[stockId] <= 0) delete p.customStockInvestments[stockId];
            stock.value -= wd;
            stock.netFlow = (stock.netFlow || 0) - wd;
            addLog(`${p.name} 从「${stock.name}」取回 ${fmt(wd)}`);
            showBanner(`${p.name} 从「${stock.name}」取回 ${fmt(wd)}`, 'info', null, '💰 取回');
            updateAchievementStats(playerId, 'sell', wd, 'custom');
            updateUI();
            updatePlayersDisplay();
            updateLeaderboard();
            if (window.GAME_MODE === 'master' && typeof window.xfwBroadcastState === 'function') window.xfwBroadcastState();
        }

        function updateCustomStockValues(mults) {
            customStocks.forEach((stock, idx) => {
                if (stock.revoked) return;
                let mult = mults[`custom_${idx}`] || 1;
                stock.value = Math.round(stock.value * mult);
                stock.recentMultiplier = mult;
                stock.history.push({ round, value: stock.value, multiplier: mult });
                if (stock.history.length > 25) stock.history.shift();
                stock.trend = 0.5 * (stock.trend || 0) + 0.5 * (mult - 1);
                stock.netFlow = 0;
                players.forEach(p => {
                    if (p.customStockInvestments && p.customStockInvestments[idx]) {
                        p.customStockInvestments[idx] = Math.round(p.customStockInvestments[idx] * mult);
                    }
                });
            });
        }

        // ================================================================


/* ===== src/core/08-stock-trading.js ===== */
//  8. 股票投资（股份投资）
        // ================================================================

        function investStock(playerId, stockType, shares) {
            if (!gameActive) return;
            // v9.3: 被封股票不能买入
            if (isStockSealed(stockType)) {
                showBanner(`${stocks[stockType].name} 已跑路，暂停交易`, 'error', null, '🚫 股票跑路');
                return;
            }
            let p = players[playerId];
            if (p.bankrupt) {
                showBanner(`${p.name} 已破产，无法交易`, 'error', null, '💀 破产');
                return;
            }
            shares = Math.floor(shares);
            if (shares <= 0) {
                showBanner('股份数量必须为正整数', 'warning', null, '⚠️ 操作失败');
                return;
            }
            let price = stocks[stockType].price;
            let amount = Math.round(shares * price);
            if (amount <= 0 || amount > p.cash) {
                showBanner(`金额 ${fmt(amount)} 超出现金 ${fmt(p.cash)}`, 'warning', null, '⚠️ 现金不足');
                return;
            }
            p.cash -= amount;
            if (p[`shares${stockType}`] === undefined) p[`shares${stockType}`] = 0;
            p[`shares${stockType}`] += shares;
            stocks[stockType].value += amount;
            stocks[stockType].netFlow = (stocks[stockType].netFlow || 0) + amount;
            Object.keys(stocks).forEach(k => stocks[k].value = Math.round(stocks[k].value));
            addLog(`${p.name} 买入 ${shares}股 ${stockType}股（${fmt(amount)}）`, 'profit');
            showBanner(`${p.name} 买入 ${shares}股 ${stockType}股（${fmt(amount)}）`, 'success', null, '📈 买入');
            updateAchievementStats(playerId, 'buy', amount, stockType);
            updateUI();
            updatePlayersDisplay();
            updateLeaderboard();
        }

        function withdrawStock(playerId, stockType, shares) {
            if (!gameActive) return;
            // v9.3: 被封股票不能卖出（持仓已在封的时候清零）
            if (isStockSealed(stockType)) {
                showBanner(`${stocks[stockType].name} 已跑路，暂停交易`, 'error', null, '🚫 股票跑路');
                return;
            }
            let p = players[playerId];
            if (p.bankrupt) {
                showBanner(`${p.name} 已破产，无法交易`, 'error', null, '💀 破产');
                return;
            }
            shares = Math.floor(shares);
            if (shares <= 0) {
                showBanner('股份数量必须为正整数', 'warning', null, '⚠️ 操作失败');
                return;
            }
            let key = `shares${stockType}`;
            if (!p[key] || p[key] < shares) {
                showBanner(`持仓不足 ${shares}股，最多 ${p[key]||0}股`, 'warning', null, '⚠️ 持仓不足');
                return;
            }
            let price = stocks[stockType].price;
            let amount = Math.round(shares * price);
            p[key] -= shares;
            p.cash += amount;
            stocks[stockType].value -= amount;
            stocks[stockType].netFlow = (stocks[stockType].netFlow || 0) - amount;
            Object.keys(stocks).forEach(k => stocks[k].value = Math.round(stocks[k].value));
            addLog(`${p.name} 卖出 ${shares}股 ${stockType}股（${fmt(amount)}）`);
            showBanner(`${p.name} 卖出 ${shares}股 ${stockType}股（${fmt(amount)}）`, 'info', null, '💰 卖出');
            updateAchievementStats(playerId, 'sell', amount, stockType);
            updateUI();
            updatePlayersDisplay();
            updateLeaderboard();
        }

        // ================================================================


/* ===== src/ai/09-internal-ai.js ===== */
//  9. 场内AI 决策（v10.2：去策略类型，Q表学习创建/投资自建股、模仿领先者）
// ================================================================

// v10.2: AI 难度配置（易/中/难，游戏开始随机分配）
const AI_DIFFICULTY = {
    easy:   { label:'易', color:'#4ade80', skipChance:0.35, cashMul:1.8,  stopLossMul:2.5,  takeProfitMul:0.5,  investMul:0.4,  randomPick:true,  useDarkHorse:false, useCustom:false, useLottery:false, noise:0.5 },
    medium: { label:'中', color:'#facc15', skipChance:0.08, cashMul:1.0,  stopLossMul:1.0,  takeProfitMul:1.0,  investMul:1.0,  randomPick:false, useDarkHorse:true,  useCustom:true,  useLottery:true,  noise:0.15 },
    hard:   { label:'难', color:'#f87171', skipChance:0,    cashMul:0.6,  stopLossMul:0.8,  takeProfitMul:1.2,  investMul:1.3,  randomPick:false, useDarkHorse:true,  useCustom:true,  useLottery:true,  noise:0 }
};
function getDiffCfg(p){ return AI_DIFFICULTY[p.aiDifficulty] || AI_DIFFICULTY.medium; }

// v10.2: AI 创建自建股时使用的系统名称表（玩家创建的自建股名称由玩家自定，AI 从这里选）
const AI_CUSTOM_STOCK_NAMES = [
    '新能源', '半导体', '人工智能', '生物医药', '光伏', '白酒',
    '军工', '消费电子', '地产', '金融科技', '传媒', '新能源汽车',
    '储能', '芯片', '机器人', '元宇宙', '云计算', '航空航天'
];

// 获取玩家排名（0=第一，返回 'leader'/'middle'/'behind'）
function getPlayerRank(player) {
    if (typeof players === 'undefined' || players.length < 2) return 'middle';
    let sorted = [...players].filter(p => !p.bankrupt).sort((a, b) => b.totalAssets() - a.totalAssets());
    let idx = sorted.findIndex(p => p.id === player.id);
    if (idx <= 0) return 'leader';
    if (idx >= sorted.length - 1) return 'behind';
    return 'middle';
}

// v10.2: 统一自适应配置（替代原来的6种策略类型）
// 基于市场情绪 + 玩家排名动态决定仓位、止损止盈、权重
function getAdaptiveConfig(player, marketData) {
    let sentiment = (marketData && marketData.marketSentiment) || 0.5;
    let rank = getPlayerRank(player);
    let baseStop = ADMIN_CONFIG.aiStopLoss || 0.20;
    let baseTake = ADMIN_CONFIG.aiTakeProfit || 0.50;
    let baseCash = ADMIN_CONFIG.aiCashRatio || 0.15;

    // 市场情绪好→仓位高，差→仓位低
    let cashRatio = baseCash + (1 - sentiment) * 0.15;
    // 落后时更激进（低现金、宽止损），领先时更保守（高现金、紧止损）
    if (rank === 'behind') { cashRatio *= 0.6; baseStop *= 1.4; baseTake *= 1.2; }
    else if (rank === 'leader') { cashRatio *= 1.4; baseStop *= 0.7; baseTake *= 0.8; }

    // 权重：基于市场强度动态分配，不再固定策略
    let weights = {};
    for (let k of ['A','B','C','D']) {
        let d = marketData && marketData[k];
        weights[k] = d ? clamp(d.strength, 0.05, 0.95) : 0.25;
    }
    let sum = Object.values(weights).reduce((a,b)=>a+b,0);
    if (sum > 0) for (let k in weights) weights[k] /= sum;

    return { weights, cashRatio: clamp(cashRatio, 0.05, 0.45), stopLoss: baseStop, takeProfit: baseTake };
}

// AI 创建自建股（v10.2 新增）
function aiCreateCustomStock(player, investBudget) {
    if (typeof customStocks === 'undefined' || typeof createCustomStock !== 'function') return false;
    // 选未使用的系统名称
    let usedNames = customStocks.filter(cs => !cs.revoked).map(cs => cs.name);
    let available = AI_CUSTOM_STOCK_NAMES.filter(n => !usedNames.includes(n));
    if (available.length === 0) return false;
    let name = available[randInt(0, available.length - 1)];
    // 投资金额：现金的15~30%，至少100
    let investAmt = Math.round(player.cash * (0.15 + Math.random() * 0.15));
    investAmt = Math.max(100, Math.min(investAmt, player.cash - 50));
    if (investAmt < 100) return false;
    // 风险等级：落后→高风险博弹性，领先→低风险稳健，中游→中
    let rank = getPlayerRank(player);
    let riskLevel = rank === 'behind' ? '高' : rank === 'leader' ? '低' : '中';
    // 波动系数：10~20
    let volPercent = 10 + Math.floor(Math.random() * 11);
    let result = createCustomStock(player.id, name, investAmt, riskLevel, volPercent);
    if (result && result.ok) {
        addLog(`🤖 ${player.name} 创办自建股「${name}」投入${fmt(investAmt)}（${riskLevel}风险/波动${volPercent}%）`);
        return true;
    }
    return false;
}

// AI 投资自建股（v10.2 新增）
function aiInvestCustomStock(player, investBudget) {
    if (typeof customStocks === 'undefined' || typeof investCustomStock !== 'function') return false;
    let available = customStocks.filter(cs => !cs.revoked && cs.value >= 0);
    if (available.length === 0) return false;
    // 优先投资【他人创建】的自建股（调动AI投资他人自建股的热情）
    let others = available.filter(cs => cs.creatorId !== player.id);
    let pool = others.length > 0 ? others : available;
    // 按近期涨幅排序，从涨幅前2中随机选一个（避免所有AI都挤同一只）
    let sorted = [...pool].sort((a,b) => (b.recentMultiplier||1) - (a.recentMultiplier||1));
    let target = sorted[Math.random() < 0.7 ? 0 : Math.min(1, sorted.length - 1)];
    // 投资金额比例提高到预算的 40%~70%（调动热情）
    let amt = Math.round(investBudget * (0.40 + Math.random() * 0.30));
    amt = Math.max(100, Math.min(amt, player.cash - 50));
    if (amt < 100 || amt > player.cash) return false;
    let cashBefore = player.cash;
    investCustomStock(player.id, target.id, amt);
    if (player.cash < cashBefore) {
        addLog(`🤖 ${player.name} 投资自建股「${target.name}」${fmt(amt)}`);
        return true;
    }
    return false;
}

// AI 模仿领先者（v10.2 新增）：分析领先者持仓，按比例买入差距最大的标的
function aiCopyLeader(player, investBudget) {
    if (typeof players === 'undefined' || players.length < 2) return false;
    // 找总资产最高的非己玩家
    let leader = null, leaderAssets = -Infinity;
    for (let p of players) {
        if (p.id === player.id || p.bankrupt) continue;
        let a = p.totalAssets();
        if (a > leaderAssets) { leaderAssets = a; leader = p; }
    }
    if (!leader) return false;

    // 计算领先者各标的持仓比例
    let leaderTotal = leader.totalAssets() || 1;
    let leaderWeights = {};
    for (let k of ['A','B','C','D']) {
        leaderWeights[k] = ((leader['shares'+k]||0) * (stocks[k].price||100)) / leaderTotal;
    }
    // 计算自己各标的持仓比例
    let myTotal = player.totalAssets() || 1;
    let myWeights = {};
    for (let k of ['A','B','C','D']) {
        myWeights[k] = ((player['shares'+k]||0) * (stocks[k].price||100)) / myTotal;
    }
    // 找差距最大的标的（领先者有而自己少的）
    let bestK = null, maxGap = -Infinity;
    for (let k of ['A','B','C','D']) {
        let gap = leaderWeights[k] - myWeights[k];
        if (gap > maxGap) { maxGap = gap; bestK = k; }
    }
    if (!bestK || maxGap < 0.02) return false; // 差距太小不模仿
    let price = stocks[bestK].price;
    let amt = Math.round(investBudget * (0.3 + Math.random() * 0.3));
    let shares = Math.floor(amt / price);
    if (shares < 1) return false;
    shares = Math.min(shares, Math.floor(player.cash / price));
    if (shares < 1) return false;
    investStock(player.id, bestK, shares);
    addLog(`🤖 ${player.name} 模仿领先者${leader.name}，加仓${bestK}股 ${shares}股`);
    showBanner(`${player.name} 参考${leader.name}的投资，加仓${bestK}股`, 'info', null, '🤖 AI决策');
    return true;
}

function makeAIDecision(player) {
    if (player.bankrupt || !player.isAI) return;
    let diff = getDiffCfg(player);
    if (Math.random() < diff.skipChance) { showBanner(player.name+' 持币观望', 'info', null, '🤖 AI决策'); return; }
    let total = player.totalAssets();
    if (total < 100) {
        showBanner(`${player.name} 资产不足，无法交易`, 'warning', null, '🤖 AI决策');
        return;
    }
    let marketData = analyzeMarket();
    let stockScores = scoreStocks(marketData);

    // 所有难度优先使用神经网络给出的仓位与选股评分；未加载模型时回退到原规则。
    let nnPlan = null;
    if (typeof NeuralAI !== 'undefined' && NeuralAI && NeuralAI.isLoaded && NeuralAI.isLoaded()) {
        try {
            nnPlan = NeuralAI.planForPlayer(player);
            if (nnPlan) player._nnPlan = nnPlan;
        } catch (e) {
            nnPlan = null;
        }
    }
    if (nnPlan && nnPlan.scores) {
        for (let k of ['A','B','C','D']) {
            let baseScore = stockScores[k] === undefined ? 0.5 : stockScores[k];
            let nnScore = nnPlan.scores[k] === undefined ? 0.5 : nnPlan.scores[k];
            stockScores[k] = clamp((1 - nnPlan.blend) * baseScore + nnPlan.blend * nnScore, 0.05, 0.95);
        }
    } else if (diff.randomPick) {
        // 模型未载入时的旧规则回退
        for (let k of ['A','B','C','D']) stockScores[k] = 0.3 + Math.random()*0.4;
    } else if (diff.noise > 0) {
        for (let k of ['A','B','C','D']) stockScores[k] = clamp(stockScores[k] + (Math.random()-0.5)*diff.noise, 0.05, 0.95);
    }

    if (diff.useDarkHorse && currentDarkHorse) {
        let dhKey = currentDarkHorse.key;
        if (dhKey && stockScores[dhKey] !== undefined) {
            stockScores[dhKey] = Math.min(1, (stockScores[dhKey] || 0.5) + 0.25);
        }
    }

    if (diff.useLottery && Math.random() < 0.08 && player.cash >= 200) {
        let available = lotteries.filter(l => l.price <= player.cash * 0.04);
        if (available.length) {
            let lot = available[randInt(0, available.length - 1)];
            let maxQty = Math.floor(player.cash * 0.02 / lot.price);
            if (maxQty >= 1) {
                let qty = randInt(1, Math.min(2, maxQty));
                buyLottery(player.id, lot.id, qty);
            }
        }
    }

    let holdings = {
        A: player.sharesA || 0,
        B: player.sharesB || 0,
        C: player.sharesC || 0,
        D: player.sharesD || 0
    };
    let totalStockVal = 0;
    Object.keys(holdings).forEach(k => {
        totalStockVal += holdings[k] * stocks[k].price;
    });

    // 即将破产时撤资保命（优先级最高）
    let dangerLine = BANKRUPTCY_THRESHOLD * 8;
    if (total < dangerLine && totalStockVal > 0) {
        addLog(`🤖 ${player.name} 资产告急（${fmt(total)}），启动撤资保命`, 'warning');
        let sortedByRisk = ['C', 'B', 'A', 'D'].filter(k => holdings[k] > 0)
            .sort((a, b) => (stockScores[a] || 0) - (stockScores[b] || 0));
        for (let sk of sortedByRisk) {
            let sellShares = holdings[sk];
            if (sellShares > 0) {
                withdrawStock(player.id, sk, sellShares);
                addLog(`🤖 ${player.name} 撤资卖出${sk}股 ${sellShares}股（保命）`, 'loss');
            }
        }
        showBanner(`${player.name} 资产接近破产线，全部撤资保命`, 'warning', null, '🤖 AI决策');
        return;
    }

    // v10.2: 统一自适应配置（替代策略类型）
    let config = getAdaptiveConfig(player, marketData);
    config.cashRatio = clamp(config.cashRatio * diff.cashMul, 0.05, 0.6);
    config.stopLoss *= diff.stopLossMul;
    config.takeProfit *= diff.takeProfitMul;

    // 止损止盈（所有难度共用）
    for (let sk of ['C', 'B', 'A', 'D']) {
        let holding = holdings[sk];
        if (holding < 1) continue;
        let mult = stocks[sk].recentMultiplier || 1;
        let hist = stocks[sk].history || [];
        let estCost = 1;
        if (hist.length > 2) {
            let recentMults = hist.slice(-3).map(h => h.multiplier || 1);
            estCost = recentMults.reduce((a, b) => a + b, 0) / recentMults.length;
        }
        let drawdown = (mult - estCost) / estCost;
        if (drawdown < -config.stopLoss && Math.random() < 0.65) {
            let sellPct = 0.5 + Math.random() * 0.35;
            let sellShares = Math.floor(holding * sellPct);
            if (sellShares > 0) {
                withdrawStock(player.id, sk, sellShares);
                addLog(`🤖 ${player.name} 触发止损 (${sk}股亏损${(drawdown*100).toFixed(1)}%) 卖出 ${sellShares}股`, 'loss');
                holdings[sk] -= sellShares;
                totalStockVal -= sellShares * stocks[sk].price;
            }
        }
        if (drawdown > config.takeProfit && Math.random() < 0.45) {
            let sellPct = 0.3 + Math.random() * 0.25;
            let sellShares = Math.floor(holding * sellPct);
            if (sellShares > 0) {
                withdrawStock(player.id, sk, sellShares);
                addLog(`🤖 ${player.name} 止盈 (${sk}股盈利${(drawdown*100).toFixed(1)}%) 卖出 ${sellShares}股`, 'profit');
                holdings[sk] -= sellShares;
                totalStockVal -= sellShares * stocks[sk].price;
            }
        }
    }

    // 再平衡（神经网络模式下所有难度都执行仓位再平衡）
    let targetWeights = config.weights;
    let targetCashRatio = config.cashRatio;
    let totalWealth = player.totalAssets();
    let targetStockVal = totalWealth * (1 - targetCashRatio);

    if ((!diff.randomPick || nnPlan) && totalStockVal > 500) {
        let rebalanceThreshold = 0.20;
        for (let sk of Object.keys(targetWeights)) {
            if (targetWeights[sk] <= 0) continue;
            let currentVal = holdings[sk] * stocks[sk].price;
            let currentRatio = totalStockVal > 0 ? currentVal / totalStockVal : 0;
            let targetRatio = targetWeights[sk];
            let deviation = targetRatio > 0 ? (currentRatio - targetRatio) / targetRatio : 0;
            if (deviation > rebalanceThreshold && holdings[sk] > 0 && Math.random() < 0.5) {
                let sellShares = Math.floor(holdings[sk] * (deviation * 0.3));
                if (sellShares > 0) {
                    withdrawStock(player.id, sk, sellShares);
                    addLog(`🤖 ${player.name} 再平衡减持${sk}股 ${sellShares}股`);
                    holdings[sk] -= sellShares;
                    totalStockVal -= sellShares * stocks[sk].price;
                }
            }
        }
    }

    let investBudget = Math.round(Math.max(0, targetStockVal - totalStockVal));
    if (player.cash > totalWealth * targetCashRatio * 1.5) {
        let extra = Math.round((player.cash - totalWealth * targetCashRatio) * 0.5);
        investBudget = Math.max(investBudget, extra);
    }

    if (player.cash < totalWealth * targetCashRatio * 0.4 && totalStockVal > 500) {
        let needCash = Math.round(totalWealth * targetCashRatio * 0.6 - player.cash);
        if (needCash > 100) {
            let worst = 'D';
            let worstScore = Infinity;
            for (let sk of ['C', 'B', 'A', 'D']) {
                let score = stockScores[sk] || 0;
                if (holdings[sk] > 0 && score < worstScore) { worstScore = score; worst = sk; }
            }
            let price = stocks[worst].price;
            let maxShares = Math.floor(holdings[worst]);
            let needShares = Math.floor(needCash / price);
            let sellShares = Math.min(maxShares, needShares);
            if (sellShares > 0) {
                withdrawStock(player.id, worst, sellShares);
                addLog(`🤖 ${player.name} 补充现金，卖出${worst}股 ${sellShares}股`);
                holdings[worst] -= sellShares;
                totalStockVal -= sellShares * stocks[worst].price;
                player.cash += sellShares * stocks[worst].price;
            }
        }
        investBudget = 0;
    }

    investBudget = Math.round(investBudget * diff.investMul);

    // ===== 难 AI：Q 表直接决策（v10.2 支持新动作）=====
    if (player.aiDifficulty === 'hard' && typeof QLearner !== 'undefined') {
        let qStateKey = QLearner.getStateKey(player, marketData);
        let qAction = QLearner.chooseAction(qStateKey);
        player._qLastState = qStateKey;
        player._qLastAction = qAction;
        player._qLastAssets = player.totalAssets();

        if (qAction === 'hold') {
            showBanner(player.name+' Q决策：观望', 'info', null, '🤖 AI决策');
            return;
        }
        if (qAction && qAction.startsWith('buy_')) {
            let candidate = qAction.split('_')[1];
            if (stocks[candidate]) {
                let price = stocks[candidate].price;
                let maxShares = Math.floor(player.cash / price);
                let shares = Math.min(maxShares, Math.floor(investBudget / price));
                if (shares > 0) {
                    investStock(player.id, candidate, shares);
                    addLog(`🤖 ${player.name} Q决策买入${candidate}股 ${shares}股`);
                    showBanner(`${player.name} Q决策买入 ${candidate}股 ${shares}股`, 'info', null, '🤖 AI决策');
                    return;
                }
            }
        }
        // v10.2: Q表新动作
        if (qAction === 'create_custom' && diff.useCustom) {
            if (aiCreateCustomStock(player, investBudget)) return;
        }
        if (qAction === 'invest_custom' && diff.useCustom) {
            if (aiInvestCustomStock(player, investBudget)) return;
        }
        if (qAction === 'copy_leader') {
            if (aiCopyLeader(player, investBudget)) return;
        }
        // Q表动作不可行时，继续走规则引擎
    }

    // ===== 易/中：规则引擎 =====
    // v10.2: 中AI有概率创建/投资自建股、落后时模仿领先者
    if (diff.useCustom && !diff.randomPick) {
        let rank = getPlayerRank(player);
        // 落后时优先模仿领先者（30%概率）
        if (rank === 'behind' && Math.random() < 0.30 && investBudget > 200) {
            if (aiCopyLeader(player, investBudget)) return;
        }
        // 有概率创建自建股（10%，且当前自建股<3）
        let customCount = (typeof customStocks !== 'undefined') ? customStocks.filter(cs=>!cs.revoked).length : 0;
        if (customCount < 3 && Math.random() < 0.10 && player.cash > 500) {
            if (aiCreateCustomStock(player, investBudget)) return;
        }
        // 有概率投资他人自建股（45%）：预算取仓位缺口与闲置现金(50%)的较大者，
        // 即使没有股票仓位缺口，也会用闲钱投资，调动热情
        if (customCount > 0 && Math.random() < 0.55) {
            let customBudget = Math.max(investBudget, Math.round(player.cash * 0.5));
            if (customBudget > 100 && aiInvestCustomStock(player, customBudget)) return;
        }
    }

    if (investBudget < 100 || player.cash < 100) {
        if (player.cash > 500 && totalStockVal > 0) {
            let drip = Math.round(player.cash * 0.08);
            if (drip >= 100) {
                let best = pickBestStock(stockScores, holdings);
                if (best) {
                    let price = stocks[best].price;
                    let shares = Math.floor(drip / price);
                    if (shares > 0) {
                        investStock(player.id, best, shares);
                        addLog(`🤖 ${player.name} 定投${best}股 ${shares}股`);
                        showBanner(`${player.name} 定投 ${best}股 ${shares}股`, 'info', null, '🤖 AI决策');
                        return;
                    }
                }
            }
        }
        showBanner(`${player.name} 未进行操作（现金不足或市场观望）`, 'info', null, '🤖 AI决策');
        return;
    }

    let candidate = pickBestStock(stockScores, holdings);
    if (!candidate) {
        showBanner(`${player.name} 未找到合适标的，暂不操作`, 'info', null, '🤖 AI决策');
        return;
    }
    let score = stockScores[candidate] || 0.5;
    let confidence = clamp(score / 0.7, 0.2, 1.0);
    let price = stocks[candidate].price;
    let maxShares = Math.floor(player.cash / price);
    let targetShares = Math.floor(investBudget / price * (0.4 + confidence * 0.5));
    let shares = Math.min(maxShares, targetShares);
    if (shares > 0) {
        investStock(player.id, candidate, shares);
        let action = confidence > 0.7 ? '加仓' : '建仓';
        addLog(`🤖 ${player.name} ${action}${candidate}股 ${shares}股 (评分${(score*100).toFixed(0)})`);
        showBanner(`${player.name} ${action} ${candidate}股 ${shares}股`, 'info', null, '🤖 AI决策');
    } else if (player.cash > 500) {
        let small = Math.round(player.cash * 0.05);
        let sec = pickSecondBest(stockScores, holdings);
        if (sec) {
            let secPrice = stocks[sec].price;
            let secShares = Math.floor(small / secPrice);
            if (secShares > 0) {
                investStock(player.id, sec, secShares);
                addLog(`🤖 ${player.name} 小额分散买入${sec}股 ${secShares}股`);
                showBanner(`${player.name} 小额分散买入 ${sec}股 ${secShares}股`, 'info', null, '🤖 AI决策');
                return;
            }
        }
        showBanner(`${player.name} 未进行操作（资金不足）`, 'info', null, '🤖 AI决策');
    } else {
        showBanner(`${player.name} 未进行操作`, 'info', null, '🤖 AI决策');
    }
}

function analyzeMarket() {
    let data = {};
    let stocksKeys = ['A', 'B', 'C', 'D'];
    for (let k of stocksKeys) {
        let s = stocks[k];
        let hist = s.history || [];
        let mults = hist.map(h => h.multiplier || 1);
        let recent = mults.slice(-5);
        let trend = s.trend || 0;
        let volatility = s.volatility || 0.1;
        let momentum = 0;
        if (recent.length >= 3) {
            momentum = (recent[recent.length - 1] - recent[0]) / Math.max(recent[0], 0.01);
        }
        let strength = 0.5 + trend * 2 + momentum * 1.5;
        strength = clamp(strength, 0, 1);
        data[k] = { trend, momentum, volatility, strength, currentPrice: s.price || 100, recentMultiplier: s.recentMultiplier || 1 };
    }
    let avgStrength = (data.A.strength + data.B.strength + data.C.strength + data.D.strength) / 4;
    data.marketSentiment = avgStrength;
    return data;
}

function scoreStocks(marketData) {
    let scores = {};
    for (let k of ['A', 'B', 'C', 'D']) {
        let d = marketData[k];
        if (!d) { scores[k] = 0.5; continue; }
        let trendScore = clamp(d.trend * 5 + 0.5, 0, 1);
        let momentumScore = clamp(d.momentum * 3 + 0.5, 0, 1);
        let strengthScore = d.strength;
        let volAdj = clamp(1 - d.volatility * 1.2, 0.3, 1);
        let score = trendScore * 0.30 + momentumScore * 0.25 + strengthScore * 0.25 + volAdj * 0.20;
        scores[k] = clamp(score, 0.05, 0.95);
    }
    return scores;
}

function pickBestStock(scores, holdings) {
    let best = null, bestScore = -Infinity;
    for (let k of ['C', 'B', 'A', 'D']) {
        let score = scores[k] || 0;
        let holdingPenalty = Math.min((holdings[k] || 0) / 30, 0.3);
        let adjusted = score * (1 - holdingPenalty);
        if (adjusted > bestScore) { bestScore = adjusted; best = k; }
    }
    return best;
}

function pickSecondBest(scores, holdings) {
    let best = null, bestScore = -Infinity;
    let first = pickBestStock(scores, holdings);
    for (let k of ['C', 'B', 'A', 'D']) {
        if (k === first) continue;
        let score = scores[k] || 0;
        let holdingPenalty = Math.min((holdings[k] || 0) / 30, 0.3);
        let adjusted = score * (1 - holdingPenalty);
        if (adjusted > bestScore) { bestScore = adjusted; best = k; }
    }
    return best;
}

// ================================================================


/* ===== src/ai/11-qlearning.js ===== */
// 11. Q-Learning AI 决策引擎（v10.2：支持创建/投资自建股、模仿领先者）
(function () {
    const ALPHA = 0.12;   // 学习率
    const GAMMA = 0.85;   // 折扣因子
    const EPSILON = 0.10; // 探索率（新动作多，略提高探索）
    const ACTIONS = ['buy_A', 'buy_B', 'buy_C', 'buy_D', 'create_custom', 'invest_custom', 'copy_leader', 'hold'];

    let qTable = {};
    try {
        let raw = localStorage.getItem('xfw_qtable');
        if (raw) qTable = JSON.parse(raw) || {};
    } catch (e) { qTable = {}; }

    // 合并预训练 Q 表，玩家已学习的优先
    if (window.PRETRAINED_QTABLE) {
        for (let k in window.PRETRAINED_QTABLE) {
            if (!qTable[k]) qTable[k] = Object.assign({}, window.PRETRAINED_QTABLE[k]);
            else {
                for (let a in window.PRETRAINED_QTABLE[k]) {
                    if (qTable[k][a] === undefined) qTable[k][a] = window.PRETRAINED_QTABLE[k][a];
                }
            }
        }
    }

    function save() {
        try { localStorage.setItem('xfw_qtable', JSON.stringify(qTable)); } catch (e) {}
    }

    // 离散化状态：市场情绪_仓位_轮次_最强趋势_排名_自建股数
    function getStateKey(player, marketData) {
        let sentiment = (marketData && marketData.marketSentiment) || 0.5;
        let sent = sentiment < 0.35 ? 'L' : sentiment < 0.65 ? 'M' : 'H';

        let total = player.totalAssets ? player.totalAssets() : (player.cash || 0);
        let stockVal = 0;
        for (let k of ['A', 'B', 'C', 'D']) {
            stockVal += (player['shares' + k] || 0) * ((typeof stocks !== 'undefined' && stocks[k] && stocks[k].price) || 100);
        }
        // 自建股持仓也算入仓位
        if (player.customStockInvestments) {
            for (let cid in player.customStockInvestments) {
                stockVal += player.customStockInvestments[cid] || 0;
            }
        }
        let ratio = total > 0 ? stockVal / total : 0;
        let pos = ratio < 0.2 ? 'L' : ratio < 0.6 ? 'M' : 'H';

        let r = (typeof round !== 'undefined') ? round : 1;
        let tr = (typeof totalRounds !== 'undefined') ? totalRounds : 60;
        let rnd = r < tr / 3 ? 'E' : r < tr * 2 / 3 ? 'M' : 'L';

        // 最强趋势股
        let best = 'N', bestMult = -Infinity;
        if (typeof stocks !== 'undefined') {
            for (let k of ['A', 'B', 'C', 'D']) {
                let m = (stocks[k] && stocks[k].recentMultiplier) || 1;
                if (m > bestMult) { bestMult = m; best = k; }
            }
        }

        // 排名维度（v10.2 新增）：领先/中游/落后
        let rank = 'M';
        if (typeof players !== 'undefined' && players.length > 1) {
            let sorted = [...players].filter(p => !p.bankrupt).sort((a, b) => b.totalAssets() - a.totalAssets());
            let idx = sorted.findIndex(p => p.id === player.id);
            if (idx === 0) rank = 'F';          // 领先（第一）
            else if (idx >= sorted.length - 1) rank = 'B'; // 落后（最后）
            else rank = 'M';
        }

        // 自建股数量维度（v10.2 新增）
        let customCount = (typeof customStocks !== 'undefined') ? customStocks.filter(cs => !cs.revoked).length : 0;
        let cust = customCount === 0 ? '0' : customCount === 1 ? '1' : '2';

        return sent + '_' + pos + '_' + rnd + '_' + best + '_' + rank + '_' + cust;
    }

    function randomAction() {
        return ACTIONS[Math.floor(Math.random() * ACTIONS.length)];
    }

    function bestAction(stateKey) {
        let q = qTable[stateKey];
        if (!q) return null;
        let best = null, bestVal = -Infinity;
        for (let a of ACTIONS) {
            let v = q[a] || 0;
            if (v > bestVal) { bestVal = v; best = a; }
        }
        // 如果所有Q值都是0（未学习过），返回null让规则引擎接管
        if (bestVal <= 0 && Object.keys(q).length < 3) return null;
        return best;
    }

    // ε-greedy，Q表无数据时退回null（由规则引擎决策）
    function chooseAction(stateKey) {
        if (Math.random() < EPSILON) return randomAction();
        return bestAction(stateKey);
    }

    // 更新Q值：Q(s,a) += α * (r + γ * max Q(s',a') - Q(s,a))
    function update(stateKey, action, reward, nextStateKey) {
        if (!stateKey || !action) return;
        if (!qTable[stateKey]) qTable[stateKey] = {};
        let oldQ = qTable[stateKey][action] || 0;
        let nextQ = qTable[nextStateKey] || {};
        let nextMax = 0;
        for (let a of ACTIONS) { if ((nextQ[a] || 0) > nextMax) nextMax = nextQ[a]; }
        qTable[stateKey][action] = oldQ + ALPHA * (reward + GAMMA * nextMax - oldQ);
        save();
    }

    function reset() {
        qTable = {};
        save();
    }

    function stats() {
        let states = Object.keys(qTable).length;
        let updates = 0;
        for (let k in qTable) updates += Object.keys(qTable[k]).length;
        return { states, updates };
    }

    window.QLearner = {
        getStateKey, chooseAction, update, reset, stats,
        ACTIONS, save
    };
})();


/* ===== src/modules/11-prediction.js ===== */
//  11. 股神预测（v9.1 修复版）
        //  持平阈值 1.5%，预测上涨/下跌但实际持平时押金没收
        // ================================================================

        // v9.2: 撤销预测（仅限本轮、且该玩家正在决策时），退还押金并清除记录
        function undoPrediction(playerId) {
            let p = players[playerId];
            if (!p || p.bankrupt) {
                showBanner('您已破产，无法撤销预测', 'error', null, '🔮 撤销失败');
                return;
            }
            if (!predictionsThisRound[playerId]) {
                showBanner('本轮没有可撤销的预测', 'warning', null, '🔮 撤销失败');
                return;
            }
            if (decisionState !== 'deciding' || decidingPlayerId !== playerId) {
                showBanner('只有正在决策的玩家可以撤销预测', 'warning', null, '🔮 撤销失败');
                return;
            }
            let pred = predictionsThisRound[playerId];
            p.cash = Math.round(p.cash + pred.amount);
            delete predictionsThisRound[playerId];
            let dirText = pred.direction === 'up' ? '上涨📈' : pred.direction === 'down' ? '下跌📉' : '持平➖';
            addLog(`↩️ ${p.name} 撤销了 ${pred.stock}股 ${dirText} 的预测，押金 ${fmt(pred.amount)} 已退还`, 'event');
            showBanner(`↩️ 已撤销预测，押金 ${fmt(pred.amount)} 已退还`, 'info', null, '🔮 已撤销');
            updateUI();
            updatePlayersDisplay();
        }

        function makePrediction(playerId, stockKey, direction, amount) {
            let p = players[playerId];
            if (!p || p.bankrupt) {
                showBanner('您已破产，无法预测', 'error', null, '🔮 预测失败');
                return;
            }
            // v9.3: 被封股票不能预测
            if (isStockSealed(stockKey)) {
                showBanner(`${stocks[stockKey].name} 已跑路，无法预测`, 'error', null, '🚫 股票跑路');
                return;
            }
            if (predictionsThisRound[playerId]) {
                showBanner('本轮已进行过预测，每轮限一次', 'warning', null, '🔮 预测失败');
                return;
            }
            amount = Math.round(amount);
            if (amount < 1) {
                showBanner('押注金额至少为1元', 'warning', null, '🔮 预测失败');
                return;
            }
            let totalAssets = p.totalAssets();
            let maxBet = Math.floor(totalAssets * 0.05);
            if (amount > maxBet) {
                showBanner(`押注上限为总资产的5%（${fmt(maxBet)}）`, 'warning', null, '🔮 预测失败');
                return;
            }
            if (amount > p.cash) {
                showBanner(`现金不足 ${fmt(amount)}，无法预测`, 'warning', null, '🔮 预测失败');
                return;
            }
            p.cash -= amount;
            predictionsThisRound[playerId] = {
                stock: stockKey,
                direction: direction,
                amount: amount,
                round: round
            };
            let dirText = direction === 'up' ? '上涨📈' : direction === 'down' ? '下跌📉' : '持平➖';
            addLog(`🔮 ${p.name} 预测 ${stockKey}股 ${dirText}，押注 ${fmt(amount)} (上限5%)`, 'event');
            showBanner(`🔮 ${p.name} 预测 ${stockKey}股 ${dirText}，押注 ${fmt(amount)}`, 'info', null, '🔮 预测');
            updateUI();
            updatePlayersDisplay();
        }

        function resolvePredictions() {
            if (!roundEvents[round]) roundEvents[round] = { lotteryWins: [], lotteryScams: [], predictions: [] };
            const HOLD_THRESHOLD = 0.015;

            Object.keys(predictionsThisRound).forEach(pid => {
                let pred = predictionsThisRound[pid];
                let p = players[parseInt(pid)];
                if (!p || p.bankrupt) return;
                let stockKey = pred.stock;
                let mult = stocks[stockKey]?.recentMultiplier || 1;
                let actualDirection = mult > 1 + HOLD_THRESHOLD ? 'up' : mult < 1 - HOLD_THRESHOLD ? 'down' :
                    'neutral';
                let isHold = (actualDirection === 'neutral');

                let reward = 0;
                let resultMsg = '';

                let correct = false;
                if (pred.direction === 'hold' && isHold) {
                    correct = true;
                    reward = Math.round(pred.amount * 2.5);
                    p.cash += reward;
                    resultMsg = `✅ 预测持平正确！获得奖励 ${fmt(reward)}`;
                    addLog(`🔮 ${p.name} 预测 ${stockKey}股 持平正确！奖励 ${fmt(reward)}`, 'profit');
                    showBanner(`✅ ${p.name} 预测持平正确！获得 ${fmt(reward)}`, 'success', null, '🔮 预测成功');
                    roundEvents[round].predictions.push(`${p.name} 预测持平正确，奖励 ${fmt(reward)}`);
                } else if (pred.direction === 'up' && actualDirection === 'up') {
                    correct = true;
                    reward = Math.round(pred.amount * 2.5);
                    p.cash += reward;
                    resultMsg = `✅ 预测上涨正确！获得奖励 ${fmt(reward)}`;
                    addLog(`🔮 ${p.name} 预测 ${stockKey}股 上涨正确！奖励 ${fmt(reward)}`, 'profit');
                    showBanner(`✅ ${p.name} 预测上涨正确！获得 ${fmt(reward)}`, 'success', null, '🔮 预测成功');
                    roundEvents[round].predictions.push(`${p.name} 预测上涨正确，奖励 ${fmt(reward)}`);
                } else if (pred.direction === 'down' && actualDirection === 'down') {
                    correct = true;
                    reward = Math.round(pred.amount * 2.5);
                    p.cash += reward;
                    resultMsg = `✅ 预测下跌正确！获得奖励 ${fmt(reward)}`;
                    addLog(`🔮 ${p.name} 预测 ${stockKey}股 下跌正确！奖励 ${fmt(reward)}`, 'profit');
                    showBanner(`✅ ${p.name} 预测下跌正确！获得 ${fmt(reward)}`, 'success', null, '🔮 预测成功');
                    roundEvents[round].predictions.push(`${p.name} 预测下跌正确，奖励 ${fmt(reward)}`);
                } else {
                    let dirText = pred.direction === 'up' ? '上涨' : pred.direction === 'down' ? '下跌' : '持平';
                    let actualText = actualDirection === 'up' ? '上涨' : actualDirection === 'down' ? '下跌' : '持平';
                    resultMsg = `❌ 预测错误 (预期${dirText}，实际${actualText})，损失押金 ${fmt(pred.amount)}`;
                    addLog(`🔮 ${p.name} 预测 ${stockKey}股 ${dirText}，实际${actualText}，损失 ${fmt(pred.amount)}`, 'loss');
                    showBanner(`❌ ${p.name} 预测错误，损失 ${fmt(pred.amount)}`, 'error', null, '🔮 预测失败');
                    roundEvents[round].predictions.push(`${p.name} 预测${dirText}但实际${actualText}，损失 ${fmt(pred.amount)}`);
                }

                updateUI();
                updatePlayersDisplay();
            });
            predictionsThisRound = {};
        }

        function showPredictionModal(playerId) {
            let p = players[playerId];
            if (!p || p.bankrupt) {
                showBanner('您已破产，无法预测', 'error', null, '🔮 预测失败');
                return;
            }
            if (predictionsThisRound[playerId]) {
                showBanner('本轮已进行过预测，每轮限一次', 'warning', null, '🔮 预测失败');
                return;
            }
            if (p.cash < 1) {
                showBanner('现金不足，无法预测', 'warning', null, '🔮 预测失败');
                return;
            }
            let totalAssets = p.totalAssets();
            let maxBet = Math.floor(totalAssets * 0.05);
            if (maxBet < 1) {
                showBanner('总资产不足，无法预测（需≥20元）', 'warning', null, '🔮 预测失败');
                return;
            }
            // v9.3: 过滤被封股票
            let availableStocks = Object.keys(stocks).filter(k => !isStockSealed(k));
            if (availableStocks.length === 0) {
                showBanner('所有股票均已跑路，无法预测', 'error', null, '🚫 股票跑路');
                return;
            }

            let overlay = document.createElement('div');
            overlay.style.cssText =
                'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.75);z-index:1200;display:flex;justify-content:center;align-items:center;backdrop-filter:blur(4px);';
            let box = document.createElement('div');
            box.style.cssText =
                'background:var(--bg-card);padding:24px 28px;border-radius:16px;max-width:420px;width:92%;border:2px solid var(--tech-purple);text-align:center;';
            box.innerHTML = `
                    <h3 style="color:var(--tech-purple);margin-bottom:10px;">🔮 股神预测</h3>
                    <p style="color:var(--text-secondary);font-size:0.85rem;margin-bottom:4px;">押注金额上限为总资产的5%（${fmt(maxBet)}）</p>
                    <p style="color:var(--text-secondary);font-size:0.8rem;margin-bottom:10px;">持平阈值：股价变化 ±1.5% 以内</p>
                    <div style="margin-bottom:10px;">
                        <label style="color:var(--text-secondary);font-size:0.8rem;">选择股票</label>
                        <select id="pred-stock" style="width:100%;padding:8px 12px;background:var(--bg-dark);border:2px solid var(--border-color);color:var(--text-primary);border-radius:8px;font-size:0.95rem;margin-top:4px;">
                            ${availableStocks.map(k => `<option value="${k}">${stocks[k].name}</option>`).join('')}
                        </select>
                    </div>
                    <div style="margin-bottom:10px;">
                        <label style="color:var(--text-secondary);font-size:0.8rem;">押注金额（元）</label>
                        <input type="number" id="pred-amount" value="${Math.min(100, maxBet)}" min="1" max="${maxBet}" step="1" style="width:100%;padding:8px 12px;background:var(--bg-dark);border:2px solid var(--border-color);color:var(--text-primary);border-radius:8px;font-size:0.95rem;margin-top:4px;">
                        <div style="font-size:0.7rem;color:var(--text-secondary);margin-top:2px;">上限 ${fmt(maxBet)}</div>
                    </div>
                    <div style="margin-bottom:14px;display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
                        <button class="btn btn-success" id="pred-up" style="flex:1;min-width:60px;">📈 上涨</button>
                        <button class="btn btn-cyan" id="pred-hold" style="flex:1;min-width:60px;">➖ 持平</button>
                        <button class="btn btn-danger" id="pred-down" style="flex:1;min-width:60px;">📉 下跌</button>
                    </div>
                    <div style="display:flex;gap:10px;justify-content:center;">
                        <button class="btn btn-warning" id="pred-cancel">取消</button>
                    </div>
                `;
            overlay.appendChild(box);
            document.body.appendChild(overlay);

            let stockSelect = document.getElementById('pred-stock');
            let downBtn = document.getElementById('pred-down');
            let upBtn = document.getElementById('pred-up');
            let holdBtn = document.getElementById('pred-hold');

            function updateButtons() {
                let stockVal = stockSelect.value;
                if (stockVal === 'A') {
                    downBtn.disabled = true;
                    downBtn.style.opacity = '0.4';
                    downBtn.style.cursor = 'not-allowed';
                    downBtn.title = 'A股只涨不跌';
                } else {
                    downBtn.disabled = false;
                    downBtn.style.opacity = '1';
                    downBtn.style.cursor = 'pointer';
                    downBtn.title = '';
                }
            }
            stockSelect.onchange = updateButtons;
            updateButtons();

            let amountInput = document.getElementById('pred-amount');
            amountInput.onchange = function() {
                let v = parseInt(this.value);
                if (!isNaN(v) && v > maxBet) { showBanner(`押注上限为 ${fmt(maxBet)}`, 'warning', null, '🔮 上限'); }
            };

            function getPredAmount() {
                const raw = amountInput.value.trim();
                if (raw === '' || !/^\d+$/.test(raw)) { showBanner('请输入有效押注金额（正整数）', 'warning', null, '🔮 预测失败'); return null; }
                let v = parseInt(raw, 10);
                if (v < 1) { showBanner('押注金额至少 1 元', 'warning', null, '🔮 预测失败'); return null; }
                if (v > maxBet) { showBanner(`押注上限为 ${fmt(maxBet)}`, 'warning', null, '🔮 预测失败'); return null; }
                return v;
            }

            document.getElementById('pred-up').onclick = function() {
                let stockVal = stockSelect.value;
                let amount = getPredAmount();
                if (amount > p.cash) { showBanner(`现金不足 ${fmt(amount)}`, 'warning', null, '🔮 预测失败');
                    overlay.remove(); return; }
                makePrediction(playerId, stockVal, 'up', amount);
                overlay.remove();
            };
            document.getElementById('pred-hold').onclick = function() {
                let stockVal = stockSelect.value;
                let amount = getPredAmount();
                if (amount > p.cash) { showBanner(`现金不足 ${fmt(amount)}`, 'warning', null, '🔮 预测失败');
                    overlay.remove(); return; }
                makePrediction(playerId, stockVal, 'hold', amount);
                overlay.remove();
            };
            document.getElementById('pred-down').onclick = function() {
                let stockVal = stockSelect.value;
                if (stockVal === 'A') { showBanner('A股不会下跌，不能预测下跌', 'warning', null, '🔮 预测失败');
                    overlay.remove(); return; }
                let amount = getPredAmount();
                if (amount > p.cash) { showBanner(`现金不足 ${fmt(amount)}`, 'warning', null, '🔮 预测失败');
                    overlay.remove(); return; }
                makePrediction(playerId, stockVal, 'down', amount);
                overlay.remove();
            };
            document.getElementById('pred-cancel').onclick = function() { overlay.remove(); };
            overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };
        }

        // ================================================================


/* ===== src/modules/12-achievements.js ===== */
//  12. 成就系统（v9.1 移除 bankrupt 成就）
        // ================================================================

        function initPlayerAchievements(player) {
            if (!player.achievements) {
                player.achievements = {};
                ACHIEVEMENT_IDS.forEach(id => {
                    player.achievements[id] = { unlocked: false, unlockedAt: null };
                });
            }
            if (!player.achievementStats) {
                player.achievementStats = {
                    totalInvested: 0,
                    tradeCount: 0,
                    maxHolding: 0,
                    hasWonLottery: false,
                    hasBeenScammed: false,
                    hasBankrupted: false,
                    totalTrades: 0,
                    onlyADHoldings: true,
                    maxCHolding: 0
                };
            }
        }

        function getUnlockedAchievements(player) {
            if (!player.achievements) return [];
            const result = [];
            ACHIEVEMENT_IDS.forEach(id => {
                if (player.achievements[id] && player.achievements[id].unlocked) {
                    result.push({ id, ...ACHIEVEMENT_DEFS[id], rewardRatio: achievementRewardRatios[id] });
                }
            });
            return result;
        }

        function getLockedAchievements(player) {
            if (!player.achievements) return ACHIEVEMENT_IDS.map(id => ({ id, ...ACHIEVEMENT_DEFS[id], rewardRatio: achievementRewardRatios[
                    id] }));
            const result = [];
            ACHIEVEMENT_IDS.forEach(id => {
                if (!player.achievements[id] || !player.achievements[id].unlocked) {
                    result.push({ id, ...ACHIEVEMENT_DEFS[id], rewardRatio: achievementRewardRatios[id] });
                }
            });
            return result;
        }

        function unlockAchievement(playerId, achievementId) {
            const p = players[playerId];
            if (!p || p.bankrupt) return false;
            if (!p.achievements) initPlayerAchievements(p);
            if (p.achievements[achievementId] && p.achievements[achievementId].unlocked) return false;
            const def = ACHIEVEMENT_DEFS[achievementId];
            if (!def) return false;
            const totalAssets = p.totalAssets();
            const reward = Math.round(totalAssets * (achievementRewardRatios[achievementId] || 0.10));
            p.achievements[achievementId] = { unlocked: true, unlockedAt: round };
            p.cash += reward;
            addLog(`🏅 ${p.name} 解锁成就「${def.name}」获得 ${fmt(reward)} 奖励！(总资产 ${fmt(totalAssets)})`, 'achievement');
            showBanner(`「${def.name}」${def.desc} 奖励 ${fmt(reward)}`, 'achievement', null, `🏅 ${p.name} 解锁成就！`);
            updatePlayersDisplay();
            updateLeaderboard();
            return true;
        }

        function checkAchievements(playerId) {
            const p = players[playerId];
            if (!p || p.bankrupt) return;
            if (!p.achievements) initPlayerAchievements(p);
            const stats = p.achievementStats;
            if (!stats) return;

            if (!p.achievements.first_invest?.unlocked && stats.totalInvested > 0) {
                unlockAchievement(playerId, 'first_invest');
            }
            if (!p.achievements.invest_master?.unlocked && stats.totalInvested >= 10000) {
                unlockAchievement(playerId, 'invest_master');
            }
            if (!p.achievements.stock_god?.unlocked) {
                let maxVal = 0;
                ['A', 'B', 'C', 'D'].forEach(k => {
                    let val = (p[`shares${k}`] || 0) * stocks[k].price;
                    if (val > maxVal) maxVal = val;
                });
                if (maxVal >= 5000) {
                    unlockAchievement(playerId, 'stock_god');
                }
            }
            if (!p.achievements.lottery_win?.unlocked && stats.hasWonLottery) {
                unlockAchievement(playerId, 'lottery_win');
            }
            if (!p.achievements.lottery_scam?.unlocked && stats.hasBeenScammed) {
                unlockAchievement(playerId, 'lottery_scam');
            }
            if (!p.achievements.millionaire?.unlocked && p.totalAssets() >= 100000) {
                unlockAchievement(playerId, 'millionaire');
            }
            // v9.1: 移除 bankrupt 成就检测
            if (!p.achievements.trade_freak?.unlocked && stats.totalTrades >= 20) {
                unlockAchievement(playerId, 'trade_freak');
            }
            if (!p.achievements.steady_investor?.unlocked) {
                const hasB = (p.sharesB || 0) > 0;
                const hasC = (p.sharesC || 0) > 0;
                const total = p.totalAssets();
                if (!hasB && !hasC && total > 5000) {
                    unlockAchievement(playerId, 'steady_investor');
                }
            }
            if (!p.achievements.adventurer?.unlocked) {
                let cVal = (p.sharesC || 0) * stocks.C.price;
                if (cVal >= 3000) {
                    unlockAchievement(playerId, 'adventurer');
                }
            }
        }

        function updateAchievementStats(playerId, action, amount, stockType) {
            const p = players[playerId];
            if (!p || p.bankrupt) return;
            if (!p.achievementStats) initPlayerAchievements(p);
            const stats = p.achievementStats;
            if (action === 'buy') {
                stats.totalInvested += amount;
                stats.totalTrades += 1;
            } else if (action === 'sell') {
                stats.totalTrades += 1;
            } else if (action === 'lottery') {
                stats.totalTrades += 1;
            }
        }

        function renderAchievementModal(playerId) {
            const p = players[playerId];
            if (!p) return;
            if (!p.achievements) initPlayerAchievements(p);
            const unlocked = getUnlockedAchievements(p);
            const locked = getLockedAchievements(p);
            const total = ACHIEVEMENT_IDS.length;
            const count = unlocked.length;
            document.getElementById('achievement-stats').textContent =
                `🏅 ${p.name} · 已解锁 ${count} / ${total} 个成就`;
            const grid = document.getElementById('achievement-grid');
            grid.innerHTML = '';
            const all = [...unlocked, ...locked];
            all.forEach(a => {
                const isUnlocked = unlocked.some(u => u.id === a.id);
                const div = document.createElement('div');
                div.className = `achievement-item ${isUnlocked ? 'unlocked' : 'locked'}`;
                div.innerHTML = `
                        <div style="display:flex;align-items:center;gap:4px;">
                            <span class="ach-icon">${a.icon || '🏅'}</span>
                            <span class="ach-name">${a.name} ${isUnlocked ? '<span class="ach-badge">✅</span>' : ''}</span>
                            <span class="ach-status">${isUnlocked ? '✨' : '🔒'}</span>
                        </div>
                        <div class="ach-desc">${a.desc}</div>
                        <div class="ach-reward">🎁 奖励：总资产 × ${((a.rewardRatio||0.10)*100).toFixed(0)}%</div>
                        ${isUnlocked ? `<div class="ach-progress">✅ 第 ${p.achievements[a.id].unlockedAt} 轮解锁</div>` : '<div class="ach-progress">⏳ 未解锁</div>'}
                    `;
                grid.appendChild(div);
            });
            document.querySelector('.achievement-content').dataset.playerId = playerId;
        }

        // ================================================================


/* ===== src/modules/13-portfolio-rating.js ===== */
//  13. 投资组合评级
        // ================================================================

        function calculatePortfolioRating(player) {
            if (player.bankrupt) return { rating: 'D', score: 0, reward: 0 };

            let holdings = [];
            ['A', 'B', 'C', 'D'].forEach(k => {
                let shares = player[`shares${k}`] || 0;
                let value = shares * stocks[k].price;
                if (value > 0) holdings.push({ key: k, value: value });
            });
            if (player.customStockInvestments) {
                Object.entries(player.customStockInvestments).forEach(([cid, val]) => {
                    if (val > 0) {
                        let cs = customStocks[parseInt(cid)];
                        holdings.push({ key: `custom_${cid}`, value: val, name: cs ? cs.name : '自建' });
                    }
                });
            }

            let positive = holdings.filter(h => h.value > 0);
            if (positive.length === 0) {
                return { rating: 'D', score: 0, reward: 0 };
            }

            let total = positive.reduce((s, h) => s + h.value, 0);
            let diversity = positive.length;
            let maxRatio = Math.max(...positive.map(h => h.value / total));

            let score = 0;
            if (diversity >= 4) score += 40;
            else if (diversity >= 3) score += 30;
            else if (diversity >= 2) score += 15;
            else score += 5;

            if (maxRatio < 0.3) score += 30;
            else if (maxRatio < 0.5) score += 20;
            else if (maxRatio < 0.7) score += 10;
            else score += 0;

            let totalAssets = player.totalAssets();
            if (totalAssets > 50000) score += 20;
            else if (totalAssets > 20000) score += 12;
            else if (totalAssets > 10000) score += 6;

            let rating, reward = 0;
            if (score >= 80) { rating = 'S';
                reward = Math.round(totalAssets * 0.15); } else if (score >= 65) { rating = 'A';
                reward = Math.round(totalAssets * 0.10); } else if (score >= 50) { rating = 'B';
                reward = Math.round(totalAssets * 0.06); } else if (score >= 35) { rating = 'C';
                reward = Math.round(totalAssets * 0.03); } else { rating = 'D';
                reward = 0; }

            return { rating, score, reward };
        }

        function calculateAndRewardPortfolioRatings() {
            players.forEach(p => {
                if (p.bankrupt) return;
                let result = calculatePortfolioRating(p);
                if (result.reward > 0) {
                    p.cash += result.reward;
                    addLog(`⭐ ${p.name} 获得投资组合评级 ${result.rating}，奖励 ${fmt(result.reward)} (总资产 ${fmt(p.totalAssets())})`,
                        'profit');
                    showBanner(`⭐ ${p.name} 组合评级 ${result.rating}，奖励 ${fmt(result.reward)}`, 'success', null,
                        '⭐ 评级奖励');
                }
                p._lastRating = result.rating;
            });
            updateUI();
            updatePlayersDisplay();
        }

        // ================================================================


/* ===== src/modules/14-dark-horse.js ===== */
//  14. 黑马股系统
        // ================================================================

        function getDarkHorse() {
            currentDarkHorse = null;
            if (Math.random() > DARK_HORSE_PROB) {
                return { active: false };
            }
            let candidates = [];
            Object.keys(stocks).forEach(k => {
                candidates.push({ key: k, name: stocks[k].name, type: 'stock' });
            });
            customStocks.forEach(cs => {
                candidates.push({ key: `custom_${cs.id}`, name: cs.name, type: 'custom', id: cs.id });
            });
            if (candidates.length === 0) {
                return { active: false };
            }
            let pick = candidates[randInt(0, candidates.length - 1)];
            currentDarkHorse = {
                key: pick.key,
                name: pick.name,
                type: pick.type,
                id: pick.id || null,
                multiplier: DARK_HORSE_MULTIPLIER,
                active: true
            };
            addLog(`🐴 本轮黑马股：${currentDarkHorse.name}（倍率 ${DARK_HORSE_MULTIPLIER}x）`, 'highlight');
            showBanner(`🐴 黑马股出现！${currentDarkHorse.name} 涨跌幅 ${DARK_HORSE_MULTIPLIER}x`, 'info', null, '🐴 黑马来袭');
            return currentDarkHorse;
        }

        function updateMarketSentiment() {
            let avgChange = 0;
            let count = 0;
            Object.keys(stocks).forEach(k => {
                let m = stocks[k].recentMultiplier || 1;
                avgChange += (m - 1);
                count++;
            });
            if (count > 0) {
                avgChange /= count;
            }
            let target = 0.5 + avgChange * 2.5;
            target = clamp(target, 0.1, 0.9);
            marketSentiment = 0.7 * marketSentiment + 0.3 * target;
            marketSentiment = clamp(marketSentiment, 0.1, 0.9);
        }

        function updateDarkHorseDisplay() {
            let el = document.getElementById('dark-horse-display');
            if (!el) return;
            if (currentDarkHorse && currentDarkHorse.active) {
                el.innerHTML = `🐴 黑马股：${currentDarkHorse.name}（倍率 ${currentDarkHorse.multiplier}x）`;
                el.style.color = 'var(--dark-horse-color)';
                el.style.fontWeight = 'bold';
            } else {
                el.innerHTML = '';
            }
        }

        // ================================================================


/* ===== src/core/15-looting.js ===== */
//  15. 掠夺
        // ================================================================

        function checkLooting() {
            if (bankAssets >= LOOT_THRESHOLD) return;
            addLog(`⚡ 银行告急！触发掠夺模式 (银行 ${fmt(bankAssets)})`, 'highlight');
            showBanner(`银行告急！触发掠夺模式`, 'warning', null, '⚡ 掠夺');
            let activePlayers = players.filter(p => !p.bankrupt);
            if (activePlayers.length === 0) return;
            let totalWealth = activePlayers.reduce((s, p) => s + p.totalAssets(), 0);
            if (totalWealth < 100) return;
            let needed = Math.round((LOOT_THRESHOLD - bankAssets) * 1.12);
            let collected = 0;
            let sorted = [...activePlayers].sort((a, b) => b.totalAssets() - a.totalAssets());
            let avgWealth = totalWealth / activePlayers.length;
            for (let p of sorted) {
                if (collected >= needed) break;
                let wealth = p.totalAssets();
                if (wealth < avgWealth * 0.25) {
                    addLog(`${p.name} 资产微薄，免于掠夺`);
                    continue;
                }
                let wealthRatio = wealth / avgWealth;
                let baseRate = 0.10 + 0.07 * Math.min(wealthRatio - 1, 3);
                if (wealthRatio > 3) baseRate += 0.05;
                if (wealthRatio > 5) baseRate += 0.05;
                let maxPay = Math.round(wealth * baseRate);
                let ratio = wealth / totalWealth;
                let amount = Math.round(Math.min(maxPay, needed * ratio * 0.85));
                amount = Math.max(100, amount);
                amount = Math.min(amount, maxPay);
                if (amount < 100) continue;
                if (p.cash >= amount) {
                    p.cash -= amount;
                    bankAssets += amount;
                    collected += amount;
                    addLog(`${p.name} 缴纳掠夺税 ${fmt(amount)} (税率${(baseRate*100).toFixed(0)}%)`);
                    showBanner(`${p.name} 缴纳掠夺税 ${fmt(amount)}`, 'warning', null, '⚡ 掠夺');
                } else {
                    let remaining = amount - p.cash;
                    p.cash = 0;
                    let assets = [];
                    ['C', 'B', 'A', 'D'].forEach(k => {
                        let shares = p[`shares${k}`] || 0;
                        if (shares > 0) {
                            let val = shares * stocks[k].price;
                            assets.push({ key: k, value: val, shares: shares, price: stocks[k].price });
                        }
                    });
                    if (p.customStockInvestments) {
                        Object.entries(p.customStockInvestments).forEach(([cid, val]) => {
                            if (val > 0) assets.push({ key: `custom_${cid}`, value: val, isCustom: true,
                                cid: parseInt(cid) });
                        });
                    }
                    assets.sort((a, b) => (a.key === 'C' ? 1 : 0) - (b.key === 'C' ? 1 : 0));
                    for (let a of assets) {
                        if (remaining <= 0) break;
                        if (a.value <= 0) continue;
                        let sellValue = Math.round(Math.min(a.value, remaining));
                        if (sellValue > 0) {
                            if (a.isCustom) {
                                let cur = p.customStockInvestments[a.cid] || 0;
                                let sellAmount = Math.min(cur, sellValue);
                                p.customStockInvestments[a.cid] -= sellAmount;
                                if (p.customStockInvestments[a.cid] <= 0) delete p.customStockInvestments[a.cid];
                                remaining -= sellAmount;
                                bankAssets += sellAmount;
                                collected += sellAmount;
                            } else {
                                let price = stocks[a.key].price;
                                let sellShares = Math.floor(sellValue / price);
                                if (sellShares > 0) {
                                    p[`shares${a.key}`] -= sellShares;
                                    let actual = Math.round(sellShares * price);
                                    remaining -= actual;
                                    bankAssets += actual;
                                    collected += actual;
                                }
                            }
                        }
                    }
                    if (remaining > 0) {
                        let minSurvival = Math.round(avgWealth * 0.12);
                        if (p.totalAssets() < 100) {
                            p.bankrupt = true;
                            p.cash = 0;
                            ['A', 'B', 'C', 'D'].forEach(k => p[`shares${k}`] = 0);
                            p.customStockInvestments = {};
                            if (p.achievementStats) p.achievementStats.hasBankrupted = true;
                            addLog(`${p.name} 破产！`, 'loss');
                            showBanner(`${p.name} 破产！`, 'error', null, '💀 破产');
                        } else {
                            addLog(`${p.name} 变卖资产缴税 ${fmt(amount - remaining)}（已尽力）`);
                            showBanner(`${p.name} 变卖资产缴税 ${fmt(amount - remaining)}`, 'warning', null, '⚡ 掠夺');
                        }
                    } else {
                        addLog(`${p.name} 变卖资产缴税 ${fmt(amount)} (税率${(baseRate*100).toFixed(0)}%)`);
                        showBanner(`${p.name} 变卖资产缴税 ${fmt(amount)}`, 'warning', null, '⚡ 掠夺');
                    }
                }
            }
            bankAssets = Math.round(bankAssets);
            if (bankAssets < 0) bankAssets = 0;
        }

        // ================================================================
        // v9.3: 掠夺后封股票跑路机制
        // 每轮开始时若银行仍告急，50%概率随机封一只未被封的基础股票；
        // 封股票时清零所有玩家该股票持仓（跑路，不还钱），4轮后恢复（价格重置）。
        // ================================================================

        function isStockSealed(key) {
            return !!sealedStocks[key];
        }

        // 封一只股票：清零所有玩家持仓，记录封禁/恢复轮次
        function sealStock(key) {
            if (sealedStocks[key]) return false;
            if (!stocks[key]) return false;
            sealedStocks[key] = {
                sealedRound: round,
                recoverRound: round + 4
            };
            // 清零所有玩家该股票持仓（跑路，投资不返还）
            let totalLost = 0;
            players.forEach(p => {
                let shares = p[`shares${key}`] || 0;
                if (shares > 0) {
                    totalLost += shares * stocks[key].price;
                    p[`shares${key}`] = 0;
                }
            });
            addLog(`🚫 ${stocks[key].name} 老板跑路！股票暂停交易，所有持仓清零（损失约 ${fmt(totalLost)}），第 ${round + 4} 轮后重新上市`, 'loss');
            showBanner(`🚫 ${stocks[key].name} 老板跑路！持仓清零，第 ${round + 4} 轮恢复`, 'error', null, '🚫 股票跑路');
            return true;
        }

        // 恢复到期的被封股票（价格重置为初始价，可重新交易）
        function recoverExpiredSeals() {
            Object.keys(sealedStocks).forEach(key => {
                let info = sealedStocks[key];
                if (round >= info.recoverRound) {
                    delete sealedStocks[key];
                    if (stocks[key]) {
                        stocks[key].price = INIT_SHARE_PRICE || 100;
                        stocks[key].recentMultiplier = 1;
                        stocks[key].value = 0;
                        stocks[key].history = [];
                    }
                    addLog(`📈 ${stocks[key] ? stocks[key].name : key + '股'} 重新上市！价格重置为 ${fmt(INIT_SHARE_PRICE || 100)}，可重新交易（之前持仓不恢复）`, 'highlight');
                    showBanner(`📈 ${stocks[key] ? stocks[key].name : key + '股'} 重新上市！价格重置，可重新交易`, 'success', null, '📈 恢复上市');
                }
            });
        }

        // 每轮开始时调用：先恢复到期股票，再尝试封新股票
        function processSealsOnNewRound() {
            // 1. 先恢复到期的
            recoverExpiredSeals();
            // 2. 银行仍告急时，50%概率随机封一只未被封的基础股票
            if (bankAssets >= LOOT_THRESHOLD) return;
            let available = ['A', 'B', 'C', 'D'].filter(k => !sealedStocks[k]);
            if (available.length === 0) return;
            if (Math.random() < 0.5) {
                let key = available[randInt(0, available.length - 1)];
                sealStock(key);
            } else {
                addLog(`⚠️ 银行告急，但本轮暂无股票跑路（50%概率未触发）`, 'warning');
            }
        }

        // ================================================================


/* ===== src/core/16-decision.js ===== */
//  16. 决策系统（核心）
        //  v9.1 保留取消决策按钮
        // v10.1: 联机模式下仅本人卡片可发起/完成/取消决策，他人卡片只读
        // ================================================================

        function isOnlineMode() {
            return window.GAME_MODE === 'master' || window.GAME_MODE === 'player';
        }
        // v10.2: 玩家客户端（player）才拦截非本人操作；房主端（master）是权威引擎，
        // 需放行 hostAdvanceTurn 驱动的其他玩家回合与 hostOnAction 处理的玩家动作，
        // 否则轮到玩家2时 startDecision/completeDecision 会被误拦截导致流程卡死
        function isPlayerClient() {
            return window.GAME_MODE === 'player';
        }
        // v10.3: 联机模式下仅「轮到本人决策」时可操作；
        // 房主先决策 → 房主指定下一位决策者 → 轮到谁谁才能操作
        function canOperateCard(p) {
            if (!isOnlineMode()) return true;
            return !!window.Sync && p.id === Sync.myPlayerId
                && decisionState === 'deciding' && decidingPlayerId === p.id;
        }

        function resetDecisionState() {
            decisionState = 'idle';
            decidingPlayerId = null;
            playerDecisionStatus = {};
            players.forEach(p => {
                if (!p.bankrupt) {
                    playerDecisionStatus[p.id] = 'pending';
                } else {
                    playerDecisionStatus[p.id] = 'done';
                }
            });
            players.forEach(p => {
                if (p.bankrupt) playerDecisionStatus[p.id] = 'done';
            });
            updateDecisionUI();
            updateCloseMarketButton();
            updateEndGameButton();
        }

        function checkAllDone() {
            let allDone = true;
            players.forEach(p => {
                if (playerDecisionStatus[p.id] !== 'done') {
                    allDone = false;
                }
            });
            if (allDone) {
                decisionState = 'all_done';
                let overlay = document.getElementById('eai-overlay');
                if (overlay.classList.contains('active')) {
                    overlay.classList.remove('active');
                    document.body.classList.remove('modal-open');
                }
                updateDecisionUI();
                updateCloseMarketButton();
                updateEndGameButton();
                showBanner('📊 所有玩家已完成决策，可以收盘！', 'success', null, '✅ 准备收盘');
                addLog('📊 所有玩家已完成决策，可以收盘', 'highlight');
            }
        }

        function markPlayerDone(playerId) {
            if (playerDecisionStatus[playerId] === 'done') return;
            playerDecisionStatus[playerId] = 'done';
            checkAchievements(playerId);

            if (decidingPlayerId === playerId) {
                decisionState = 'idle';
                decidingPlayerId = null;
                setAllControlsEnabled(false);
            }
            updateDecisionUI();
            checkAllDone();
        }

        function cancelDecision(playerId) {
            // v10.2: 仅玩家客户端拦截非本人回合；房主端为权威，处理所有玩家请求
            if (isPlayerClient() && (!window.Sync || playerId !== Sync.myPlayerId)) {
                showBanner('现在不是你的回合，请等待轮到你', 'warning', null, '⏳ 等待中');
                return;
            }
            if (decisionState !== 'deciding' || decidingPlayerId !== playerId) {
                showBanner('当前没有可取消的决策', 'warning', null, '⚠️ 操作无效');
                return;
            }
            let p = players[playerId];
            if (!p) return;

            if (p.isAI || p.isExternal) {
                if (aiThinkTimer) {
                    clearInterval(aiThinkTimer);
                    aiThinkTimer = null;
                }
                if (pendingAITimeout) {
                    clearTimeout(pendingAITimeout);
                    pendingAITimeout = null;
                }
                aiThinkPlayerId = null;
                let overlay = document.getElementById('eai-overlay');
                if (overlay.classList.contains('active')) {
                    overlay.classList.remove('active');
                    document.body.classList.remove('modal-open');
                }
            }

            decisionState = 'idle';
            decidingPlayerId = null;
            if (playerDecisionStatus[playerId] !== 'done') {
                playerDecisionStatus[playerId] = 'pending';
            }
            // v9.2: 取消决策时回滚本轮已下的预测（退还押金并清除记录），
            // 否则预测记录残留会导致取消后无法再次预测/决策
            if (predictionsThisRound[playerId]) {
                let pred = predictionsThisRound[playerId];
                p.cash = Math.round(p.cash + pred.amount);
                delete predictionsThisRound[playerId];
                addLog(`↩️ ${p.name} 取消决策，预测押金 ${fmt(pred.amount)} 已退还`, 'event');
            }
            setAllControlsEnabled(false);
            updateDecisionUI();
            updateCloseMarketButton();
            updateEndGameButton();
            showBanner(`✅ 已取消 ${p.name} 的决策`, 'info', null, '↩️ 已取消');
            addLog(`↩️ ${p.name} 取消决策`, 'event');
            updatePlayersDisplay();
        }

        function startDecision(playerId) {
            // v10.2: 仅玩家客户端拦截非本人回合；房主端为权威，驱动/处理所有玩家回合
            if (isPlayerClient() && (!window.Sync || playerId !== Sync.myPlayerId)) {
                showBanner('现在不是你的回合，请等待轮到你', 'warning', null, '⏳ 等待中');
                return;
            }
            // v10.3: 允许从 host_select（房主指定中）直接开始指定玩家的回合
            if (decisionState !== 'idle' && decisionState !== 'host_select') {
                showBanner('当前有其他玩家正在决策，请等待', 'warning', null, '⏳ 等待中');
                return;
            }
            let p = players[playerId];
            if (!p || p.bankrupt) {
                showBanner('该玩家已破产，无法决策', 'error', null, '💀 破产');
                return;
            }
            if (playerDecisionStatus[playerId] === 'done') {
                showBanner('该玩家本轮已完成决策', 'warning', null, '✅ 已完成');
                return;
            }

            decisionState = 'deciding';
            decidingPlayerId = playerId;
            setAllControlsEnabled(false);
            setPlayerControlsEnabled(playerId, true);

            if (p.isAI) {
                addLog(`🤖 ${p.name} 开始决策`, 'event');
                showBanner(`🤖 ${p.name} 正在思考...`, 'info', null, '🤖 AI决策');
                let minMs = (AI_THINK_MIN || 4) * 1000;
                let maxMs = (AI_THINK_MAX || 8) * 1000;
                let delay = minMs + Math.random() * (maxMs - minMs);
                aiThinkPlayerId = p.id;
                aiThinkStartTime = Date.now();
                if (aiThinkTimer) clearInterval(aiThinkTimer);
                aiThinkTimer = setInterval(() => {
                    let elapsed = Math.floor((Date.now() - aiThinkStartTime) / 1000);
                    let thinkEl = document.querySelector(`.player-card[data-player-id="${p.id}"] .ai-think`);
                    if (thinkEl) {
                        thinkEl.innerHTML = `🤖 思考中…已思考 <span class="think-timer">${elapsed}</span> 秒`;
                    }
                }, 200);
                updatePlayersDisplay();

                if (pendingAITimeout) clearTimeout(pendingAITimeout);
                pendingAITimeout = setTimeout(() => {
                    if (!gameActive) {
                        pendingAITimeout = null;
                        return;
                    }
                    if (aiThinkTimer) {
                        clearInterval(aiThinkTimer);
                        aiThinkTimer = null;
                    }
                    let thinkEl = document.querySelector(`.player-card[data-player-id="${p.id}"] .ai-think`);
                    if (thinkEl) {
                        thinkEl.textContent = '🤖 决策完成 ✓';
                        setTimeout(() => {
                            if (thinkEl) thinkEl.textContent = '🤖 多因子决策引擎';
                        }, 1500);
                    }
                    makeAIDecision(p);
                    markPlayerDone(p.id);
                    updatePlayersDisplay();
                    pendingAITimeout = null;
                }, delay);
            } else if (p.isExternal) {
                addLog(`🌐 ${p.name} 开始决策`, 'external');
                showBanner(`🌐 ${p.name} 正在通过外接AI决策...`, 'info', null, '🌐 外接AI');
                if (pendingAITimeout) clearTimeout(pendingAITimeout);
                pendingAITimeout = setTimeout(() => {
                    if (!gameActive) {
                        pendingAITimeout = null;
                        return;
                    }
                    handleExternalAITurn(p.id);
                    pendingAITimeout = null;
                }, 300);
            } else {
                showBanner(`${p.name} 请进行操作，完成后点击"完成"`, 'success', null, '🎯 决策中');
                updatePlayersDisplay();
            }
            updateDecisionUI();
        }

        function completeDecision(playerId) {
            // v10.2: 仅玩家客户端拦截非本人回合；房主端为权威，处理所有玩家完成请求
            if (isPlayerClient() && (!window.Sync || playerId !== Sync.myPlayerId)) {
                showBanner('现在不是你的回合，请等待轮到你', 'warning', null, '⏳ 等待中');
                return;
            }
            if (decisionState !== 'deciding' || decidingPlayerId !== playerId) {
                showBanner('当前没有活跃的决策', 'warning', null, '⚠️ 操作无效');
                return;
            }
            let p = players[playerId];
            if (!p || p.bankrupt) {
                showBanner('该玩家已破产', 'error', null, '💀 破产');
                return;
            }
            if (playerDecisionStatus[playerId] === 'done') {
                showBanner('该玩家已完成决策', 'warning', null, '✅ 已完成');
                return;
            }
            markPlayerDone(playerId);
            showBanner(`✅ ${p.name} 完成决策`, 'success', null, '✅ 已完成');
            addLog(`✅ ${p.name} 完成决策`, 'highlight');
            setAllControlsEnabled(false);
            updatePlayersDisplay();
        }

        function setAllControlsEnabled(enabled) {
            document.querySelectorAll('.invest-section input, .invest-section button:not(.btn-decision):not(.achievement-btn):not(.btn-bailout):not(.btn-cancel-decision)')
                .forEach(el => {
                    el.disabled = !enabled;
                });
            document.querySelectorAll('.btn-predict').forEach(el => {
                el.disabled = !enabled;
            });
            document.querySelectorAll('.create-stock-btn, .buy-lottery-btn').forEach(el => {
                el.disabled = !enabled;
            });
        }

        function setPlayerControlsEnabled(playerId, enabled) {
            let card = document.querySelector(`.player-card[data-player-id="${playerId}"]`);
            if (!card) return;
            card.querySelectorAll('.invest-section input, .invest-section button:not(.btn-decision):not(.achievement-btn):not(.btn-bailout):not(.btn-cancel-decision)')
                .forEach(el => {
                    el.disabled = !enabled;
                });
            card.querySelectorAll('.btn-predict').forEach(el => {
                el.disabled = !enabled;
            });
            card.querySelectorAll('.create-stock-btn, .buy-lottery-btn').forEach(el => {
                el.disabled = !enabled;
            });
        }

        function updateDecisionUI() {
            let total = players.filter(p => !p.bankrupt).length;
            let done = players.filter(p => playerDecisionStatus[p.id] === 'done').length;
            document.getElementById('decision-count').textContent = `${done}/${total}`;

            players.forEach(p => {
                let card = document.querySelector(`.player-card[data-player-id="${p.id}"]`);
                if (!card) return;
                let status = playerDecisionStatus[p.id] || 'pending';
                card.classList.remove('decision-done', 'decision-waiting', 'decision-active', 'decision-idle');
                if (status === 'done') {
                    card.classList.add('decision-done');
                } else if (decidingPlayerId === p.id) {
                    card.classList.add('decision-active');
                } else if (decisionState === 'deciding') {
                    card.classList.add('decision-waiting');
                } else if (decisionState === 'idle') {
                    card.classList.add('decision-idle');
                }

                let area = card.querySelector('.decision-area');
                if (area) {
                    area.innerHTML = buildDecisionHTML(p);
                    let btn = area.querySelector('.btn-decision');
                    if (btn) {
                        let action = btn.dataset.action;
                        if (action === 'start') {
                            btn.onclick = () => startDecision(p.id);
                        } else if (action === 'complete') {
                            btn.onclick = () => completeDecision(p.id);
                        }
                    }
                    let cancelBtn = area.querySelector('.btn-cancel-decision');
                    if (cancelBtn) {
                        cancelBtn.onclick = () => cancelDecision(p.id);
                    }
                }
            });
            updateCloseMarketButton();
            updateEndGameButton();

            // v10.3: 房主端「指定下一位决策者」选择器——房主先决策，
            // 完成后由房主点选下一位真人玩家（AI/外接自动决策，无需指定）
            let hostSel = document.getElementById('host-next-selector');
            if (isOnlineMode() && window.GAME_MODE === 'master' && decisionState === 'host_select') {
                if (!hostSel) {
                    hostSel = document.createElement('div');
                    hostSel.id = 'host-next-selector';
                    hostSel.className = 'host-admin-panel';
                    const pc = document.getElementById('players-container');
                    if (pc && pc.parentNode) pc.parentNode.insertBefore(hostSel, pc.nextSibling);
                }
                if (hostSel.parentNode) {
                    // v10.4: 所有未完成决策的玩家都列入（含 AI/外接），由房主决定下一个决策者
                    const pending = players.filter(p => !p.bankrupt && playerDecisionStatus[p.id] !== 'done');
                    hostSel.innerHTML = '<h3>🎯 指定下一位决策者</h3>' +
                        (pending.length
                            ? pending.map(p => `<button class="btn btn-outline" data-host-pick="${p.id}" style="margin:4px;">${p.isAI ? '🤖 ' : p.isExternal ? '🌐 ' : ''}${p.name}</button>`).join('')
                            : `<span style="color:var(--text-secondary);">所有玩家已完成决策，可以收盘</span>`);
                    hostSel.querySelectorAll('[data-host-pick]').forEach(b => {
                        b.onclick = () => { if (window.xfwHostPickNext) window.xfwHostPickNext(parseInt(b.dataset.hostPick, 10)); };
                    });
                }
            } else if (hostSel) {
                hostSel.remove();
            }
        }

        function buildDecisionHTML(p) {
            let status = playerDecisionStatus[p.id] || 'pending';
            let isDeciding = (decidingPlayerId === p.id);
            let isIdle = (decisionState === 'idle');
            const operable = canOperateCard(p);

            if (p.bankrupt) {
                return `<span class="decision-status">💀 已破产</span>`;
            }

            if (status === 'done') {
                return `<span class="decision-status done">✅ 已完成决策</span>`;
            }

            if (isDeciding) {
                // v10.1: 联机模式下，正在决策的不是本人时只读展示
                if (!operable) {
                    return `<span class="decision-status active">⏳ ${p.name} 决策中...</span>`;
                }
                if (p.isAI || p.isExternal) {
                    return `
                            <span class="decision-status active">⏳ 决策中...</span>
                            <button class="btn-cancel-decision" data-action="cancel">✖ 取消</button>
                        `;
                } else {
                    return `
                            <button class="btn-decision btn-done" data-action="complete">✅ 完成决策</button>
                            <button class="btn-cancel-decision" data-action="cancel">✖ 取消</button>
                            <span class="decision-status active">🎯 决策中</span>
                        `;
                }
            }

            if (decisionState === 'deciding') {
                return `<span class="decision-status waiting">⏳ 等待 ${players.find(p2=>p2.id===decidingPlayerId)?.name || '其他玩家'} 决策...</span>`;
            }

            // v10.3: 房主已完成决策、等待房主指定下一位决策者
            if (decisionState === 'host_select') {
                return `<span class="decision-status waiting">⏳ 等待房主指定下一位决策者...</span>`;
            }

            // v10.2: 联机模式下 idle 不渲染「决策」按钮——回合由房主自动推进，
            // 轮到本人时（decidingPlayerId===自己）自动变为「✅ 完成决策」，
            // 避免在未轮到时提前点击造成两端状态冲突
            if (!operable || isOnlineMode()) {
                return `<span class="decision-status waiting">⏳ 等待轮到你...</span>`;
            }

            return `<button class="btn-decision" data-action="start">🎯 决策</button>`;
        }

        function updateCloseMarketButton() {
            let btn = document.getElementById('close-market-btn');
            if (!btn) return;
            // v10.4: 进程按钮仅房主可见，玩家端隐藏（只能等待）
            if (window.GAME_MODE === 'player') {
                btn.style.display = 'none';
                btn.disabled = true;
                return;
            }
            btn.style.display = '';
            if (decisionState === 'all_done') {
                btn.disabled = false;
                btn.title = '所有玩家已完成决策';
            } else {
                btn.disabled = true;
                let total = players.filter(p => !p.bankrupt).length;
                let done = players.filter(p => playerDecisionStatus[p.id] === 'done').length;
                btn.title = `等待玩家决策 (${done}/${total})`;
            }
        }

        // v9.1: 更新"直接结束游戏"按钮状态
        function updateEndGameButton() {
            let btn = document.getElementById('end-game-btn');
            if (!btn) return;
            // v10.4: 进程按钮仅房主可见，玩家端隐藏
            if (window.GAME_MODE === 'player') {
                btn.style.display = 'none';
                btn.disabled = true;
                return;
            }
            btn.style.display = '';
            if (gameActive && players.length > 0) {
                btn.disabled = false;
                btn.title = '立即结束当前游戏';
            } else {
                btn.disabled = true;
                btn.title = '游戏未开始或已结束';
            }
        }

        function setInitialControls() {
            setAllControlsEnabled(false);
        }

        // ================================================================


/* ===== src/core/17-market-close.js ===== */
//  17. 收盘（v9.1 核心改造：统一破产检测 + 资助金）
        // ================================================================

        async function closeMarket() {
            if (!gameActive) return;
            if (decisionState !== 'all_done') {
                showBanner('还有玩家未完成决策', 'warning', null, '⚠️ 无法收盘');
                return;
            }

            // ---- v9.1: 收盘时统一检测破产 ----
            let bankruptcyReport = [];
            for (let p of players) {
                if (p.bankrupt) continue;
                let total = p.totalAssets();
                let threshold = ADMIN_CONFIG.bankruptcyThreshold || BANKRUPTCY_THRESHOLD || 100;
                if (total < threshold) {
                    // 判定破产
                    p.bankrupt = true;
                    p.cash = 0;
                    ['A', 'B', 'C', 'D'].forEach(k => p[`shares${k}`] = 0);
                    p.customStockInvestments = {};
                    if (p.achievementStats) p.achievementStats.hasBankrupted = true;
                    // 发放救助金
                    let fund = ADMIN_CONFIG.bankruptcyFund || BANKRUPTCY_FUND || 1000;
                    p.cash += fund;
                    p.bankrupt = false; // 救助后解除破产状态
                    bankruptcyReport.push(`${p.name} 总资产 ${fmt(total)} 低于阈值 ${fmt(threshold)}，获得救助金 ${fmt(fund)}`);
                    addLog(`💰 ${p.name} 破产救助：总资产 ${fmt(total)} < ${fmt(threshold)}，获得 ${fmt(fund)} 救助金`, 'highlight');
                    showBanner(`💰 ${p.name} 获得 ${fmt(fund)} 破产救助金`, 'success', null, '💰 救助');
                    // 重置决策状态
                    if (playerDecisionStatus[p.id] === 'done') {
                        playerDecisionStatus[p.id] = 'pending';
                    }
                    // 重新初始化成就
                    if (!p.achievements) initPlayerAchievements(p);
                }
            }

            // 如果有破产救助，更新UI
            if (bankruptcyReport.length > 0) {
                updateUI();
                updatePlayersDisplay();
                updateLeaderboard();
                // 重新检查决策状态
                checkAllDone();
                updateDecisionUI();
            }

            // ---- 继续原有收盘逻辑 ----
            let event = null;
            if (Math.random() < 0.28) {
                let evt = RANDOM_EVENTS[randInt(0, RANDOM_EVENTS.length - 1)];
                let stockKeys = Object.keys(stocks);
                let targetStock = stockKeys[randInt(0, stockKeys.length - 1)];
                let evtCopy = { ...evt, stock: targetStock, stockName: targetStock + '股' };
                if (evt.effect({})?.all) {
                    evtCopy.stockName = '市场';
                }
                event = evtCopy;
                await showEventModal(event);
            }

            updateMarketSentiment();

            let darkHorseInfo = getDarkHorse();

            let eventMult = { A: 1, B: 1, C: 1, D: 1 };
            if (event) {
                let effect = event.effect(event.stock || 'A');
                if (effect.all) {
                    Object.keys(eventMult).forEach(k => eventMult[k] = effect.multiplier);
                    // 全市场事件同样作用于自建股（已撤销的跳过）
                    customStocks.forEach((cs, ci) => { if (!cs.revoked) eventMult[`custom_${ci}`] = effect.multiplier; });
                } else {
                    eventMult[effect.stock] = effect.multiplier;
                }
                addLog(`【${event.name}】${event.desc.replace('{stock}', event.stockName)}`, 'event');
                showBanner(`【${event.name}】${event.desc.replace('{stock}', event.stockName)}`, event.type === 'positive' ?
                    'success' : 'warning', null, event.icon + ' ' + event.name);
            }

            let oldPrices = {};
            Object.keys(stocks).forEach(k => { oldPrices[k] = stocks[k].price; });

            let finalMults = calcAllMultipliers(eventMult, darkHorseInfo);

            // v9.3: 被封股票涨跌冻结（价格不变）
            Object.keys(sealedStocks).forEach(k => {
                if (finalMults[k] !== undefined) finalMults[k] = 1;
            });

            Object.keys(stocks).forEach(k => {
                let old = stocks[k].value;
                stocks[k].value = Math.round(stocks[k].value * finalMults[k]);
                bankAssets += old - stocks[k].value;
                stocks[k].history.push({ round, value: stocks[k].value, multiplier: finalMults[k] });
                if (stocks[k].history.length > 25) stocks[k].history.shift();
                let hist = stocks[k].history;
                if (hist.length > 3) {
                    let recent = hist.slice(-6).map(h => h.multiplier || 1);
                    let avg = recent.reduce((a, b) => a + b, 0) / recent.length;
                    let sq = recent.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / recent.length;
                    stocks[k].volatility = clamp(Math.sqrt(sq) * 1.2, 0.01, 0.6);
                }
            });
            // 记录自建股更新前的持仓价值（用于计算本轮盈亏）
            let oldCustomHoldings = {};
            players.forEach(p => {
                oldCustomHoldings[p.id] = {};
                customStocks.forEach(cs => {
                    if (!cs.revoked && p.customStockInvestments && p.customStockInvestments[cs.id]) {
                        oldCustomHoldings[p.id][cs.id] = p.customStockInvestments[cs.id];
                    }
                });
            });
            updateCustomStockValues(finalMults);

            resolvePredictions();
            drawLotteries();
            checkLooting();
            calculateAndRewardPortfolioRatings();

            // 收盘后对所有玩家检查成就
            players.forEach(p => {
                if (!p.bankrupt) {
                    checkAchievements(p.id);
                }
            });

            updateStockStatus();
            recordChartData();
            saveGame(true);

            let playerPL = {};
            players.forEach(p => {
                if (p.bankrupt) return;
                let pl = {};
                ['A', 'B', 'C', 'D'].forEach(k => {
                    let shares = p[`shares${k}`] || 0;
                    let oldPrice = oldPrices[k] || 100;
                    let newPrice = stocks[k].price;
                    let profit = Math.round(shares * (newPrice - oldPrice));
                    pl[k] = profit;
                });
                // 自建股本轮盈亏 = 更新后持仓价值 - 更新前持仓价值（已撤销的跳过）
                customStocks.forEach(cs => {
                    if (cs.revoked) return;
                    let oldH = (oldCustomHoldings[p.id] && oldCustomHoldings[p.id][cs.id]) || 0;
                    let newH = (p.customStockInvestments && p.customStockInvestments[cs.id]) || 0;
                    pl['custom_' + cs.id] = newH - oldH;
                });
                playerPL[p.id] = pl;
            });

            let summary = `📊 第 ${round} 轮收盘总结\n`;
            summary += `🏦 银行资产：${fmt(bankAssets)}\n\n`;

            // v9.1: 在收盘总结中显示破产救助信息
            if (bankruptcyReport.length > 0) {
                summary += '💰 破产救助：\n' + bankruptcyReport.map(s => '  ' + s).join('\n') + '\n\n';
            }

            summary += '📈 个股涨跌：\n';
            let stockKeys = ['A', 'B', 'C', 'D'];
            stockKeys.forEach(k => {
                let m = stocks[k].recentMultiplier || 1;
                let pct = ((m - 1) * 100).toFixed(1);
                let isDark = darkHorseInfo && darkHorseInfo.active && darkHorseInfo.key === k;
                summary += `  ${k}股${isDark ? ' 🐴黑马' : ''}：${pct}%，现价 ${fmt(stocks[k].price)}\n`;
            });
            // 只显示当前仍存在（未撤销）的自建股
            let activeCustom = customStocks.filter(cs => !cs.revoked);
            if (activeCustom.length) {
                summary += '✨ 自建股：\n';
                activeCustom.forEach(cs => {
                    let m = cs.recentMultiplier || 1;
                    let pct = ((m - 1) * 100).toFixed(1);
                    let isDark = darkHorseInfo && darkHorseInfo.active && darkHorseInfo.key === `custom_${cs.id}`;
                    summary += `  ${cs.name}${isDark ? ' 🐴黑马' : ''}：${pct}%\n`;
                });
            }
            if (darkHorseInfo && darkHorseInfo.active) {
                summary += `🐴 本轮黑马股：${darkHorseInfo.name}（倍率 ${darkHorseInfo.multiplier}x）\n`;
            } else {
                summary += `🐴 本轮无黑马股\n`;
            }

            let events = roundEvents[round] || { lotteryWins: [], lotteryScams: [], predictions: [] };
            if (events.lotteryWins.length > 0) {
                summary += '\n🎉 彩票中奖：\n' + events.lotteryWins.map(s => '  ' + s).join('\n');
            }
            if (events.lotteryScams.length > 0) {
                summary += '\n💔 彩票诈骗：\n' + events.lotteryScams.map(s => '  ' + s).join('\n');
            }
            if (events.predictions.length > 0) {
                summary += '\n🔮 预测结果：\n' + events.predictions.map(s => '  ' + s).join('\n');
            }

            summary += '\n👤 玩家资产变化：\n';
            players.forEach(p => {
                let total = p.totalAssets();
                summary += `  ${p.name}：${fmt(total)}${p.bankrupt ? ' 💀破产' : ''}\n`;
                let pl = playerPL[p.id] || {};
                let plStr = ['A', 'B', 'C', 'D'].map(k => {
                    let v = pl[k] || 0;
                    if (v !== 0) return `${k}股 ${v>0?'+':''}${fmt(v)}`;
                    return '';
                }).filter(s => s).join(' ');
                if (plStr) summary += `    盈亏：${plStr}\n`;
                // 自建股本轮盈亏（绿涨红亏，已撤销的不显示）
                let csPlStr = customStocks.filter(cs => !cs.revoked).map(cs => {
                    let v = pl['custom_' + cs.id] || 0;
                    if (v !== 0) return `${cs.name} ${v>0?'+':''}${fmt(v)}`;
                    return '';
                }).filter(s => s).join(' ');
                if (csPlStr) summary += `    自建股：${csPlStr}\n`;
            });
            if (round === totalRounds) {
                summary += '\n🏁 **这是最后一轮！** 游戏即将结束！\n';
            }

            // ---- v9.2: 记录本轮历史快照（供历史记录面板使用） ----
            roundHistory.push({
                round: round,
                bankAssets: bankAssets,
                stocks: Object.keys(stocks).map(k => ({
                    key: k,
                    name: stocks[k].name,
                    price: stocks[k].price,
                    multiplier: stocks[k].recentMultiplier || 1
                })),
                customStocks: customStocks.map(cs => ({
                    id: cs.id,
                    name: cs.name,
                    multiplier: cs.recentMultiplier || 1
                })),
                players: players.map(p => ({
                    id: p.id,
                    name: p.name,
                    total: Math.round(p.totalAssets()),
                    cash: Math.round(p.cash),
                    isAI: !!p.isAI,
                    isExternal: !!p.isExternal,
                    bankrupt: !!p.bankrupt
                })),
                darkHorse: darkHorseInfo ? {
                    active: !!darkHorseInfo.active,
                    key: darkHorseInfo.key || null,
                    name: darkHorseInfo.name || null,
                    multiplier: darkHorseInfo.multiplier || null
                } : null,
                events: roundEvents[round] ? {
                    lotteryWins: (roundEvents[round].lotteryWins || []).slice(),
                    lotteryScams: (roundEvents[round].lotteryScams || []).slice(),
                    predictions: (roundEvents[round].predictions || []).slice()
                } : { lotteryWins: [], lotteryScams: [], predictions: [] }
            });
            if (roundHistory.length > 200) roundHistory.shift();

            roundEvents[round] = { lotteryWins: [], lotteryScams: [], predictions: [] };

            // v10.8: 收盘确认制——所有真人玩家点「确认」后进入下一轮；30 秒未确认自动确认
            const isOnlineClose = window.GAME_MODE === 'master' || window.GAME_MODE === 'player';
            // 推进到下一轮（或结束）的统一函数
            const advanceToNextRound = function() {
                // Q-Learning：轮次结束时更新所有难AI的Q值
                if (typeof QLearner !== 'undefined') {
                    let md = (typeof analyzeMarket === 'function') ? analyzeMarket() : null;
                    for (let p of players) {
                        if (!p.isAI || p.bankrupt) continue;
                        if (p.aiDifficulty !== 'hard') continue;
                        if (!p._qLastState || !p._qLastAction) continue;
                        let nextState = QLearner.getStateKey(p, md);
                        let reward = 0;
                        if (p._qLastAssets && p._qLastAssets > 0) {
                            reward = (p.totalAssets() - p._qLastAssets) / p._qLastAssets;
                        }
                        // v10.2: 排名提升额外正奖励，排名下降额外负奖励
                        if (typeof players !== 'undefined' && players.length > 1) {
                            let sorted = [...players].filter(pp => !pp.bankrupt).sort((a,b)=>b.totalAssets()-a.totalAssets());
                            let curRank = sorted.findIndex(pp => pp.id === p.id);
                            if (p._qLastRank !== undefined && curRank >= 0) {
                                if (curRank < p._qLastRank) reward += 0.05;  // 排名上升
                                else if (curRank > p._qLastRank) reward -= 0.03; // 排名下降
                            }
                            p._qLastRank = curRank;
                        }
                        QLearner.update(p._qLastState, p._qLastAction, reward, nextState);
                        p._qLastAssets = p.totalAssets();
                    }
                }
                round++;
                if (round > totalRounds) {
                    endGame();
                } else {
                    // v9.3: 新轮开始时处理封股票（恢复到期的 + 银行告急时50%概率封新的）
                    processSealsOnNewRound();
                    resetDecisionState();
                    updateUI();
                    updatePlayersDisplay();
                    updateLeaderboard();
                    updateCharts();
                    updateStockStatus();
                    updateCloseMarketButton();
                    updateEndGameButton();
                    setAllControlsEnabled(false);
                    showBanner(`📊 第 ${round} 轮开始，请玩家点击「决策」`, 'info', null, '🔄 新轮次');
                    // Q-Learning：记录AI本轮初始资产
                    if (typeof QLearner !== 'undefined') { for (let p of players) { if (p.isAI && p.aiDifficulty==='hard') p._qLastAssets = p.totalAssets(); } }
                }
            };
            if (isOnlineClose) {
                window._onRoundAdvance = advanceToNextRound;
                const summaryBody = summary + '\n\n⏳ 请点击「✅ 确认继续」进入下一轮（30 秒未确认将自动确认）';
                showInfoModal(`📊 第 ${round} 轮收盘`, summaryBody, null);
                try { if (window.netBroadcastRaw) window.netBroadcastRaw({ type: 'round_summary', round: round, summary: summaryBody }); } catch (e) {}
                // v10.8: 确认按钮与 30 秒倒计时由联机层（38-game-sync）接管
                if (window.GAME_MODE === 'master' && typeof window.hostBeginConfirm === 'function') {
                    window.hostBeginConfirm();
                }
            } else {
                showInfoModal(`📊 第 ${round} 轮收盘`, summary, advanceToNextRound);
            }
        }

        // ================================================================


/* ===== src/core/24-save-load.js ===== */
//  24. 存档
        // ================================================================

        function saveGame(auto = false) {
            try {
                let state = {
                    players,
                    round,
                    totalRounds,
                    bankAssets,
                    stocks,
                    customStocks,
                    lotteries,
                    assetsHistory,
                    stocksHistory,
                    logsByRound,
                    roundHistory,
                    humanCount,
                    aiCount,
                    playerCount,
                    gameActive,
                    lotteryJackpot,
                    externalAIConfigs,
                    achievementRewardRatios,
                    AI_THINK_MIN,
                    AI_THINK_MAX,
                    CHART_TYPE,
                    DARK_HORSE_MULTIPLIER,
                    DARK_HORSE_PROB,
                    currentDarkHorse,
                    marketSentiment,
                    predictionsThisRound,
                    playersRatings: players.map(p => p._lastRating || 'D'),
                    INIT_SHARE_PRICE,
                    roundEvents,
                    playerDecisionStatus,
                    BANKRUPTCY_THRESHOLD,
                    BANKRUPTCY_FUND,
                    sealedStocks
                };
                localStorage.setItem('stockGameSave', JSON.stringify(state));
                if (!auto) showNotification();
            } catch (e) {
                showBanner('保存失败：' + e.message, 'error', null, '💾 保存');
            }
        }

        function loadGame() {
            try {
                let raw = localStorage.getItem('stockGameSave');
                if (!raw) return false;
                let state = JSON.parse(raw);
                players = state.players.map(p => {
                    ['A', 'B', 'C', 'D'].forEach(k => {
                        if (p[`shares${k}`] === undefined) p[`shares${k}`] = 0;
                    });
                    return {
                        ...p,
                        totalAssets: function() {
                            let stockVal = ['A', 'B', 'C', 'D'].reduce((sum, k) => {
                                let shares = this[`shares${k}`] || 0;
                                return sum + shares * (stocks[k]?.price || 100);
                            }, 0);
                            let cust = this.customStockInvestments ? Object.values(this.customStockInvestments)
                                .reduce((a, b) => a + b, 0) : 0;
                            return this.cash + stockVal + cust;
                        }
                    };
                });
                if (state.playersRatings) {
                    state.playersRatings.forEach((rating, idx) => {
                        if (players[idx]) players[idx]._lastRating = rating;
                    });
                }
                round = state.round;
                totalRounds = state.totalRounds;
                bankAssets = state.bankAssets;
                stocks = state.stocks;
                customStocks = state.customStocks || [];
                lotteries = state.lotteries || [];
                assetsHistory = state.assetsHistory || [];
                stocksHistory = state.stocksHistory || [];
                logsByRound = state.logsByRound || {};
                roundHistory = state.roundHistory || [];
                humanCount = state.humanCount;
                aiCount = state.aiCount;
                playerCount = state.playerCount;
                gameActive = state.gameActive;
                lotteryJackpot = state.lotteryJackpot || 0;
                externalAIConfigs = state.externalAIConfigs || [];
                if (state.achievementRewardRatios) {
                    achievementRewardRatios = state.achievementRewardRatios;
                }
                if (state.AI_THINK_MIN !== undefined) AI_THINK_MIN = state.AI_THINK_MIN;
                if (state.AI_THINK_MAX !== undefined) AI_THINK_MAX = state.AI_THINK_MAX;
                if (state.CHART_TYPE) CHART_TYPE = state.CHART_TYPE;
                if (state.DARK_HORSE_MULTIPLIER) DARK_HORSE_MULTIPLIER = state.DARK_HORSE_MULTIPLIER;
                if (state.DARK_HORSE_PROB) DARK_HORSE_PROB = state.DARK_HORSE_PROB;
                if (state.currentDarkHorse) currentDarkHorse = state.currentDarkHorse;
                if (state.marketSentiment !== undefined) marketSentiment = state.marketSentiment;
                if (state.predictionsThisRound) predictionsThisRound = state.predictionsThisRound;
                if (state.INIT_SHARE_PRICE) INIT_SHARE_PRICE = state.INIT_SHARE_PRICE;
                if (state.roundEvents) roundEvents = state.roundEvents;
                if (state.playerDecisionStatus) {
                    playerDecisionStatus = state.playerDecisionStatus;
                } else {
                    resetDecisionState();
                }
                if (state.BANKRUPTCY_THRESHOLD !== undefined) BANKRUPTCY_THRESHOLD = state.BANKRUPTCY_THRESHOLD;
                if (state.BANKRUPTCY_FUND !== undefined) BANKRUPTCY_FUND = state.BANKRUPTCY_FUND;
                sealedStocks = state.sealedStocks || {};
                ADMIN_CONFIG.bankruptcyThreshold = BANKRUPTCY_THRESHOLD;
                ADMIN_CONFIG.bankruptcyFund = BANKRUPTCY_FUND;

                decisionState = 'idle';
                decidingPlayerId = null;
                players.forEach(p => {
                    if (playerDecisionStatus[p.id] !== 'done') {
                        playerDecisionStatus[p.id] = 'pending';
                    }
                    if (p.bankrupt) playerDecisionStatus[p.id] = 'done';
                });
                checkAllDone();
                return true;
            } catch (e) {
                showBanner('读取存档失败：' + e.message, 'error', null, '💾 读取');
                return false;
            }
        }

        function hasSaveData() { return !!localStorage.getItem('stockGameSave'); }

        function showNotification() {
            let el = document.getElementById('save-notification');
            el.style.display = 'block';
            setTimeout(() => el.style.display = 'none', 2000);
        }

        function exportCode() {
            try {
                let state = {
                    players,
                    round,
                    totalRounds,
                    bankAssets,
                    stocks,
                    customStocks,
                    lotteries,
                    assetsHistory,
                    stocksHistory,
                    logsByRound,
                    roundHistory,
                    humanCount,
                    aiCount,
                    playerCount,
                    gameActive,
                    lotteryJackpot,
                    externalAIConfigs,
                    achievementRewardRatios,
                    AI_THINK_MIN,
                    AI_THINK_MAX,
                    CHART_TYPE,
                    DARK_HORSE_MULTIPLIER,
                    DARK_HORSE_PROB,
                    currentDarkHorse,
                    marketSentiment,
                    predictionsThisRound,
                    playersRatings: players.map(p => p._lastRating || 'D'),
                    INIT_SHARE_PRICE,
                    roundEvents,
                    playerDecisionStatus,
                    BANKRUPTCY_THRESHOLD,
                    BANKRUPTCY_FUND,
                    sealedStocks
                };
                let json = JSON.stringify(state);
                let code = btoa(encodeURIComponent(json));
                document.getElementById('code-textarea').value = code;
                document.getElementById('code-modal-title').textContent = '📋 导出存档码';
                document.getElementById('code-import-confirm-btn').style.display = 'none';
                document.getElementById('code-copy-btn').style.display = 'inline-block';
                document.getElementById('code-share-btn').style.display = (window.CapBridge && window.CapBridge.isApp) ? 'inline-block' : 'none';
                document.getElementById('code-modal').style.display = 'flex';
            } catch (e) {
                showBanner('导出失败：' + e.message, 'error', null, '📋 存档码');
            }
        }

        function importCode() {
            document.getElementById('code-modal-title').textContent = '📥 导入存档码';
            document.getElementById('code-import-confirm-btn').style.display = 'inline-block';
            document.getElementById('code-copy-btn').style.display = 'none';
                var _csb=document.getElementById('code-share-btn'); if(_csb)_csb.style.display='none';
            document.getElementById('code-textarea').value = '';
            document.getElementById('code-modal').style.display = 'flex';
        }

        function doImportCode() {
            let code = document.getElementById('code-textarea').value.trim();
            if (!code) { showBanner('请输入存档码', 'warning', null, '📥 导入'); return; }
            try {
                let json = decodeURIComponent(atob(code));
                let state = JSON.parse(json);
                players = state.players.map(p => {
                    ['A', 'B', 'C', 'D'].forEach(k => {
                        if (p[`shares${k}`] === undefined) p[`shares${k}`] = 0;
                    });
                    return {
                        ...p,
                        totalAssets: function() {
                            let stockVal = ['A', 'B', 'C', 'D'].reduce((sum, k) => {
                                let shares = this[`shares${k}`] || 0;
                                return sum + shares * (stocks[k]?.price || 100);
                            }, 0);
                            let cust = this.customStockInvestments ? Object.values(this.customStockInvestments)
                                .reduce((a, b) => a + b, 0) : 0;
                            return this.cash + stockVal + cust;
                        }
                    };
                });
                if (state.playersRatings) {
                    state.playersRatings.forEach((rating, idx) => {
                        if (players[idx]) players[idx]._lastRating = rating;
                    });
                }
                round = state.round;
                totalRounds = state.totalRounds;
                bankAssets = state.bankAssets;
                stocks = state.stocks;
                customStocks = state.customStocks || [];
                lotteries = state.lotteries || [];
                assetsHistory = state.assetsHistory || [];
                stocksHistory = state.stocksHistory || [];
                logsByRound = state.logsByRound || {};
                roundHistory = state.roundHistory || [];
                humanCount = state.humanCount;
                aiCount = state.aiCount;
                playerCount = state.playerCount;
                gameActive = state.gameActive;
                lotteryJackpot = state.lotteryJackpot || 0;
                externalAIConfigs = state.externalAIConfigs || [];
                if (state.achievementRewardRatios) {
                    achievementRewardRatios = state.achievementRewardRatios;
                }
                if (state.AI_THINK_MIN !== undefined) AI_THINK_MIN = state.AI_THINK_MIN;
                if (state.AI_THINK_MAX !== undefined) AI_THINK_MAX = state.AI_THINK_MAX;
                if (state.CHART_TYPE) CHART_TYPE = state.CHART_TYPE;
                if (state.DARK_HORSE_MULTIPLIER) DARK_HORSE_MULTIPLIER = state.DARK_HORSE_MULTIPLIER;
                if (state.DARK_HORSE_PROB) DARK_HORSE_PROB = state.DARK_HORSE_PROB;
                if (state.currentDarkHorse) currentDarkHorse = state.currentDarkHorse;
                if (state.marketSentiment !== undefined) marketSentiment = state.marketSentiment;
                if (state.predictionsThisRound) predictionsThisRound = state.predictionsThisRound;
                if (state.INIT_SHARE_PRICE) INIT_SHARE_PRICE = state.INIT_SHARE_PRICE;
                if (state.roundEvents) roundEvents = state.roundEvents;
                if (state.playerDecisionStatus) {
                    playerDecisionStatus = state.playerDecisionStatus;
                } else {
                    resetDecisionState();
                }
                if (state.BANKRUPTCY_THRESHOLD !== undefined) BANKRUPTCY_THRESHOLD = state.BANKRUPTCY_THRESHOLD;
                if (state.BANKRUPTCY_FUND !== undefined) BANKRUPTCY_FUND = state.BANKRUPTCY_FUND;
                sealedStocks = state.sealedStocks || {};
                ADMIN_CONFIG.bankruptcyThreshold = BANKRUPTCY_THRESHOLD;
                ADMIN_CONFIG.bankruptcyFund = BANKRUPTCY_FUND;

                decisionState = 'idle';
                decidingPlayerId = null;
                players.forEach(p => {
                    if (playerDecisionStatus[p.id] !== 'done') {
                        playerDecisionStatus[p.id] = 'pending';
                    }
                    if (p.bankrupt) playerDecisionStatus[p.id] = 'done';
                });
                checkAllDone();

                document.getElementById('code-modal').style.display = 'none';
                const setup = document.getElementById('game-setup');
                if (setup) setup.style.display = 'none';
                document.getElementById('game-main').style.display = 'block';
                showLogPanel();
                updateUI();
                updatePlayersDisplay();
                updateLeaderboard();
                initCharts();
                updateCharts();
                updateStockStatus();
                rebuildLogs();
                addLog('✅ 成功导入存档码', 'highlight');
                showBanner('存档导入成功！', 'success', null, '📥 导入');
                updateCloseMarketButton();
                updateEndGameButton();
                setAllControlsEnabled(false);
            } catch (e) {
                showBanner('存档码无效：' + e.message, 'error', null, '📥 导入');
            }
        }

        // ================================================================


/* ===== src/core/29-game-lifecycle.js ===== */
//  29. 游戏初始化 & 结束
        function assignAIDifficulty() {
            let mode = (typeof ADMIN_CONFIG !== 'undefined' && ADMIN_CONFIG.aiDifficulty) || 'random';
            if (mode === 'easy') return 'easy';
            if (mode === 'medium') return 'medium';
            if (mode === 'hard') return 'hard';
            // random: 易30% 中45% 难25%
            let r = Math.random();
            if (r < 0.30) return 'easy';
            if (r < 0.75) return 'medium';
            return 'hard';
        }

        // ================================================================

        // 高级设置数值校验：非法/越界横幅提示并返回 false（不使用默认值填充）
        function validateAdminInputs() {
            const numFields = [
                {id:'admin-init-money',label:'初始资金',min:1,max:100000000,int:true},
                {id:'admin-bank-money',label:'银行初始资金',min:1,max:1000000000,int:true},
                {id:'admin-loot-threshold',label:'掠夺阈值',min:0,max:100000000,int:true},
                {id:'admin-loot-ratio',label:'掠夺比例',min:1,max:50,int:true},
                {id:'admin-volatility-scale',label:'波动性缩放',min:0.5,max:2.0,int:false},
                {id:'admin-banner-duration',label:'横幅停留秒数',min:1,max:15,int:false},
                {id:'admin-ai-think-min',label:'AI思考下限',min:1,max:12,int:false},
                {id:'admin-ai-think-max',label:'AI思考上限',min:2,max:15,int:false},
                {id:'admin-share-price',label:'每股初始价格',min:10,max:100000,int:false},
                {id:'admin-lottery-win-scale',label:'彩票中奖率缩放',min:0.1,max:3.0,int:false},
                {id:'admin-darkhorse-multiplier',label:'黑马股倍率',min:1.2,max:4.0,int:false},
                {id:'admin-darkhorse-prob',label:'黑马股出现概率',min:0.05,max:1.0,int:false},
                {id:'admin-bankruptcy-threshold',label:'破产阈值',min:10,max:500,int:true},
                {id:'admin-bankruptcy-fund',label:'破产救助金',min:100,max:5000,int:true}
            ];
            for (const f of numFields) {
                const el = document.getElementById(f.id);
                if (!el) continue;
                const raw = el.value.trim();
                const v = f.int ? parseInt(raw, 10) : parseFloat(raw);
                if (raw === '' || isNaN(v) || (f.int && !/^-?\d+$/.test(raw))) {
                    showBanner('「'+f.label+'」请输入有效数字', 'warning', null, '⚠️ 高级设置'); return false;
                }
                if (v < f.min || v > f.max) {
                    showBanner('「'+f.label+'」需在 '+f.min+'~'+f.max+' 之间（当前 '+raw+'）', 'warning', null, '⚠️ 高级设置'); return false;
                }
            }
            const tMinEl = document.getElementById('admin-ai-think-min');
            const tMaxEl = document.getElementById('admin-ai-think-max');
            if (tMinEl && tMaxEl) {
                const tMin = parseFloat(tMinEl.value), tMax = parseFloat(tMaxEl.value);
                if (!isNaN(tMin) && !isNaN(tMax) && tMin > tMax) {
                    showBanner('AI思考下限不能大于上限', 'warning', null, '⚠️ 高级设置'); return false;
                }
            }
            let bad = false;
            document.querySelectorAll('.stock-up-input').forEach(inp => { const v = parseFloat(inp.value); if (isNaN(v) || v < 0 || v > 200) bad = true; });
            document.querySelectorAll('.stock-down-input').forEach(inp => { const v = parseFloat(inp.value); if (isNaN(v) || v < -90 || v > 0) bad = true; });
            if (bad) { showBanner('个股上涨幅度需 0~200%、下跌幅度需 -90~0%', 'warning', null, '⚠️ 高级设置'); return false; }
            let achBad = false;
            document.querySelectorAll('.ach-reward-input').forEach(inp => { const raw = inp.value.trim(); const v = parseFloat(raw); if (raw === '' || isNaN(v) || v < 0 || v > 100) achBad = true; });
            if (achBad) { showBanner('成就奖励比例需在 0~100 之间', 'warning', null, '⚠️ 高级设置'); return false; }
            return true;
        }

        function initGame(loadSave = false) {
            try {
                if (loadSave && loadGame()) {
                    const setup = document.getElementById('game-setup');
                    if (setup) setup.style.display = 'none';
                    document.getElementById('game-main').style.display = 'block';
                    showLogPanel();
                    updateUI();
                    updatePlayersDisplay();
                    updateLeaderboard();
                    initCharts();
                    updateCharts();
                    updateStockStatus();
                    rebuildLogs();
                    addLog(`📂 读取存档，继续第 ${round} 轮`, 'highlight');
                    showBanner(`读取存档成功，继续第 ${round} 轮`, 'success', null, '📂 读取存档');
                    updateCloseMarketButton();
                    updateEndGameButton();
                    setAllControlsEnabled(false);
                    updateGameRulesDisplay();
                    return;
                }

                // 主设置输入校验：非法/越界时横幅提示并阻止开始，不使用默认值填充
                function readIntInput(id, label) {
                    const el = document.getElementById(id);
                    const raw = el ? el.value.trim() : '';
                    if (raw === '' || !/^-?\d+$/.test(raw)) { showBanner('「'+label+'」请输入有效整数', 'warning', null, '⚠️ 输入无效'); return null; }
                    return parseInt(raw, 10);
                }
                humanCount = readIntInput('human-players', '人类玩家数');
                if (humanCount === null) return;
                aiCount = readIntInput('ai-players', 'AI玩家数');
                if (aiCount === null) return;
                totalRounds = readIntInput('total-rounds', '总轮数');
                if (totalRounds === null) return;
                if (humanCount < 1 || humanCount > 4) { showBanner('人类玩家数需在 1~4 之间（当前 '+humanCount+'）', 'warning', null, '⚠️ 输入超出范围'); return; }
                if (aiCount < 0 || aiCount > 3) { showBanner('AI玩家数需在 0~3 之间（当前 '+aiCount+'）', 'warning', null, '⚠️ 输入超出范围'); return; }
                let totalPlayers = humanCount + aiCount + externalAIConfigs.length;
                if (totalPlayers > 6) {
                    let maxExtra = 6 - humanCount - aiCount;
                    if (maxExtra < 0) maxExtra = 0;
                    if (externalAIConfigs.length > maxExtra) {
                        showBanner(`总玩家数不能超过6，外接AI ${externalAIConfigs.length} 个，最多 ${maxExtra} 个`, 'warning', null,
                            '⚠️ 玩家超限');
                        externalAIConfigs = externalAIConfigs.slice(0, maxExtra);
                        renderExternalAIConfigs();
                    }
                    totalPlayers = humanCount + aiCount + externalAIConfigs.length;
                }
                if (totalRounds < 10 || totalRounds > 200) { showBanner('总轮数需在 10~200 之间（当前 '+totalRounds+'）', 'warning', null, '⚠️ 输入超出范围'); return; }

                if (typeof validateAdminInputs === 'function' && !validateAdminInputs()) return;

                // 读取AI难度（始终生效，不限于adminMode）
                const diffSel = document.getElementById('admin-ai-difficulty');
                ADMIN_CONFIG.aiDifficulty = diffSel ? diffSel.value : 'random';

                const bannerDur = parseFloat(document.getElementById('admin-banner-duration').value);
                if (!isNaN(bannerDur) && bannerDur > 0) BANNER_DURATION = bannerDur;

                const thinkMin = parseFloat(document.getElementById('admin-ai-think-min').value);
                const thinkMax = parseFloat(document.getElementById('admin-ai-think-max').value);
                if (!isNaN(thinkMin) && thinkMin > 0) AI_THINK_MIN = thinkMin;
                if (!isNaN(thinkMax) && thinkMax > 0) AI_THINK_MAX = Math.max(thinkMax, AI_THINK_MIN + 0.5);

                CHART_TYPE = document.getElementById('admin-chart-type').value || 'line';

                const sharePrice = parseFloat(document.getElementById('admin-share-price').value);
                if (!isNaN(sharePrice) && sharePrice >= 10) INIT_SHARE_PRICE = sharePrice;
                else INIT_SHARE_PRICE = 100;

                const dhMult = parseFloat(document.getElementById('admin-darkhorse-multiplier').value);
                if (!isNaN(dhMult) && dhMult >= 1.2) DARK_HORSE_MULTIPLIER = dhMult;
                const dhProb = parseFloat(document.getElementById('admin-darkhorse-prob').value);
                if (!isNaN(dhProb) && dhProb >= 0.05 && dhProb <= 1.0) DARK_HORSE_PROB = dhProb;

                // v9.1: 读取破产设置
                const bThreshold = parseInt(document.getElementById('admin-bankruptcy-threshold').value);
                if (!isNaN(bThreshold) && bThreshold >= 10) BANKRUPTCY_THRESHOLD = bThreshold;
                const bFund = parseInt(document.getElementById('admin-bankruptcy-fund').value);
                if (!isNaN(bFund) && bFund >= 100) BANKRUPTCY_FUND = bFund;

                if (adminMode) {
                    INIT_PLAYER_MONEY = parseInt(document.getElementById('admin-init-money').value) || 5000;
                    INIT_BANK_MONEY = parseInt(document.getElementById('admin-bank-money').value) || 200000;
                    LOOT_THRESHOLD = parseInt(document.getElementById('admin-loot-threshold').value) || 8000;
                    LOOT_RATIO = parseInt(document.getElementById('admin-loot-ratio').value) || 15;
                    ADMIN_CONFIG.volatilityScale = parseFloat(document.getElementById('admin-volatility-scale').value) ||
                        1.0;
                    ADMIN_CONFIG.lotteryWinScale = parseFloat(document.getElementById('admin-lottery-win-scale').value)
                        || 1.0;
                    ADMIN_CONFIG.algoMode = document.getElementById('admin-algo-mode').value || '标准';

                    ADMIN_CONFIG.aMaxUp = stocks.A.maxUp;
                    ADMIN_CONFIG.bMaxDown = stocks.B.maxDown;
                    ADMIN_CONFIG.bMaxUp = stocks.B.maxUp;
                    ADMIN_CONFIG.cMaxDown = stocks.C.maxDown;
                    ADMIN_CONFIG.cMaxUp = stocks.C.maxUp;
                    ADMIN_CONFIG.dMaxDown = stocks.D.maxDown;
                    ADMIN_CONFIG.dMaxUp = stocks.D.maxUp;
                    ADMIN_CONFIG.darkHorseMultiplier = DARK_HORSE_MULTIPLIER;
                    ADMIN_CONFIG.darkHorseProb = DARK_HORSE_PROB;
                    ADMIN_CONFIG.initSharePrice = INIT_SHARE_PRICE;
                    ADMIN_CONFIG.bankruptcyThreshold = BANKRUPTCY_THRESHOLD;
                    ADMIN_CONFIG.bankruptcyFund = BANKRUPTCY_FUND;
                    const animBox = document.getElementById('admin-animations');
                    ADMIN_CONFIG.animations = animBox ? animBox.checked : true;
                    const diffSel = document.getElementById('admin-ai-difficulty');
                    ADMIN_CONFIG.aiDifficulty = diffSel ? diffSel.value : 'random';
                    if (animBox) localStorage.setItem('xfw_animations', animBox.checked ? '1' : '0');

                    document.querySelectorAll('.ach-reward-input').forEach(inp => {
                        const id = inp.dataset.id;
                        const v = parseFloat(inp.value) || 0;
                        if (id && v >= 0) achievementRewardRatios[id] = clamp(v / 100, 0, 1);
                    });

                    document.querySelectorAll('.stock-name-input').forEach(inp => {
                        const key = inp.dataset.key;
                        const val = inp.value.trim() || (key + '股');
                        if (stocks[key]) stocks[key].name = val;
                    });
                    document.querySelectorAll('.stock-up-input').forEach(inp => {
                        const key = inp.dataset.key;
                        let val = parseFloat(inp.value) || 0;
                        val = clamp(val, 0, 200) / 100;
                        if (stocks[key]) stocks[key].maxUp = val;
                        if (key === 'A') ADMIN_CONFIG.aMaxUp = val;
                        else if (key === 'B') ADMIN_CONFIG.bMaxUp = val;
                        else if (key === 'C') ADMIN_CONFIG.cMaxUp = val;
                        else if (key === 'D') ADMIN_CONFIG.dMaxUp = val;
                    });
                    document.querySelectorAll('.stock-down-input').forEach(inp => {
                        const key = inp.dataset.key;
                        let val = parseFloat(inp.value) || 0;
                        val = clamp(val, -90, 0) / 100;
                        if (stocks[key]) stocks[key].maxDown = val;
                        if (key === 'B') ADMIN_CONFIG.bMaxDown = val;
                        else if (key === 'C') ADMIN_CONFIG.cMaxDown = val;
                        else if (key === 'D') ADMIN_CONFIG.dMaxDown = val;
                    });
                } else {
                    INIT_PLAYER_MONEY = 5000;
                    INIT_BANK_MONEY = 200000;
                    LOOT_THRESHOLD = 8000;
                    LOOT_RATIO = 15;
                    ADMIN_CONFIG.volatilityScale = 1.0;
                    ADMIN_CONFIG.aMaxUp = 0.18;
                    ADMIN_CONFIG.bMaxDown = -0.40;
                    ADMIN_CONFIG.bMaxUp = 0.80;
                    ADMIN_CONFIG.cMaxDown = -0.60;
                    ADMIN_CONFIG.cMaxUp = 1.20;
                    ADMIN_CONFIG.dMaxDown = -0.05;
                    ADMIN_CONFIG.dMaxUp = 0.10;
                    ADMIN_CONFIG.lotteryWinScale = 1.0;
                    ADMIN_CONFIG.algoMode = '标准';
                    ADMIN_CONFIG.aiStopLoss = 0.20;
                    ADMIN_CONFIG.aiTakeProfit = 0.50;
                    ADMIN_CONFIG.aiCashRatio = 0.15;
                    ADMIN_CONFIG.darkHorseMultiplier = DARK_HORSE_MULTIPLIER;
                    ADMIN_CONFIG.darkHorseProb = DARK_HORSE_PROB;
                    ADMIN_CONFIG.initSharePrice = INIT_SHARE_PRICE;
                    ADMIN_CONFIG.bankruptcyThreshold = BANKRUPTCY_THRESHOLD;
                    ADMIN_CONFIG.bankruptcyFund = BANKRUPTCY_FUND;
                    ADMIN_CONFIG.animations = (localStorage.getItem('xfw_animations') || '0') !== '0'; // 默认关闭
                    stocks.A.name = 'A股';
                    stocks.B.name = 'B股';
                    stocks.C.name = 'C股';
                    stocks.D.name = 'D股';
                }

                stocks.A.maxUp = ADMIN_CONFIG.aMaxUp;
                stocks.A.maxDown = 0;
                stocks.B.maxDown = ADMIN_CONFIG.bMaxDown;
                stocks.B.maxUp = ADMIN_CONFIG.bMaxUp;
                stocks.C.maxDown = ADMIN_CONFIG.cMaxDown;
                stocks.C.maxUp = ADMIN_CONFIG.cMaxUp;
                stocks.D.maxDown = ADMIN_CONFIG.dMaxDown;
                stocks.D.maxUp = ADMIN_CONFIG.dMaxUp;
                Object.keys(stocks).forEach(k => {
                    stocks[k].price = INIT_SHARE_PRICE;
                });

                players = [];
                round = 1;
                bankAssets = INIT_BANK_MONEY;
                gameActive = true;
                assetsHistory = [];
                stocksHistory = [];
                logsByRound = {};
                roundHistory = [];
                sealedStocks = {};
                lotteryJackpot = 0;
                currentDarkHorse = null;
                marketSentiment = 0.5;
                predictionsThisRound = {};
                roundEvents = {};
                Object.keys(stocks).forEach(k => {
                    stocks[k].value = 0;
                    stocks[k].history = [];
                    stocks[k].recentMultiplier = 1;
                    stocks[k].trend = 0;
                    stocks[k].volatility = 0.08;
                    stocks[k].netFlow = 0;
                });
                customStocks = [];
                initLotteries();

                for (let i = 0; i < humanCount; i++) {
                    const p = {
                        id: i,
                        name: `玩家${i+1}`,
                        cash: INIT_PLAYER_MONEY,
                        sharesA: 0,
                        sharesB: 0,
                        sharesC: 0,
                        sharesD: 0,
                        customStockInvestments: {},
                        bankrupt: false,
                        isAI: false,
                        isExternal: false,
                        isHuman: true,
                        _lastRating: 'D',
                        totalAssets: function() {
                            let stockVal = ['A', 'B', 'C', 'D'].reduce((sum, k) => {
                                let shares = this[`shares${k}`] || 0;
                                return sum + shares * (stocks[k]?.price || 100);
                            }, 0);
                            let cust = this.customStockInvestments ? Object.values(this.customStockInvestments)
                                .reduce((a, b) => a + b, 0) : 0;
                            return this.cash + stockVal + cust;
                        }
                    };
                    initPlayerAchievements(p);
                    players.push(p);
                }
                let aiStart = humanCount;
                for (let i = 0; i < aiCount; i++) {
                    const p = {
                        id: aiStart + i,
                        name: `AI${i+1}`,
                        cash: INIT_PLAYER_MONEY,
                        sharesA: 0,
                        sharesB: 0,
                        sharesC: 0,
                        sharesD: 0,
                        customStockInvestments: {},
                        bankrupt: false,
                        isAI: true,
                        isExternal: false,
                        isHuman: false,
                        aiDifficulty: assignAIDifficulty(),
                        _lastRating: 'D',
                        totalAssets: function() {
                            let stockVal = ['A', 'B', 'C', 'D'].reduce((sum, k) => {
                                let shares = this[`shares${k}`] || 0;
                                return sum + shares * (stocks[k]?.price || 100);
                            }, 0);
                            let cust = this.customStockInvestments ? Object.values(this.customStockInvestments)
                                .reduce((a, b) => a + b, 0) : 0;
                            return this.cash + stockVal + cust;
                        }
                    };
                    initPlayerAchievements(p);
                    players.push(p);
                }
                createExternalAIPlayers();

                resetDecisionState();

                const setup = document.getElementById('game-setup');
                if (setup) setup.style.display = 'none';
                document.getElementById('game-main').style.display = 'block';
                document.getElementById('results-modal').style.display = 'none';

                showLogPanel();
                document.getElementById('history-log').innerHTML = '';
                let playerTypes = [];
                players.forEach(p => {
                    if (p.isAI) playerTypes.push(`${p.name} (场内AI)`);
                    else if (p.isExternal) playerTypes.push(`${p.name} (外接AI)`);
                    else playerTypes.push(`${p.name} (真人)`);
                });
                addLog(`🚀 新游戏开始！${players.length}位玩家：${playerTypes.join('、')}`, 'highlight');
                const safeRun = (fn, label) => { try { fn(); } catch (e) { console.error('[' + label + ']', e); } };
                safeRun(updateUI, 'updateUI');
                safeRun(updatePlayersDisplay, 'updatePlayersDisplay');
                safeRun(updateLeaderboard, 'updateLeaderboard');
                safeRun(initCharts, 'initCharts');
                safeRun(updateStockStatus, 'updateStockStatus');
                showBanner(`🎂 v${window.GAME_VERSION || '11.0'} 新游戏开始！`, 'success', null, '🚀 游戏启动');
                updateCloseMarketButton();
                updateEndGameButton();
                setAllControlsEnabled(false);
                updateGameRulesDisplay();
            } catch (e) {
                showBanner('游戏初始化失败：' + e.message, 'error', null, '❌ 错误');
            }
        }

        // v10.5: forced 标记区分「房主强制结束」与「自然打完最后一轮」
        function endGame(forced) {
            gameActive = false;
            localStorage.removeItem('stockGameSave');
            players.forEach(p => {
                p.cash = Math.round(p.cash);
            });
            let active = players.filter(p => !p.bankrupt);
            let sorted = [...active].sort((a, b) => b.totalAssets() - a.totalAssets());
            let msg = '';
            if (sorted.length > 0) {
                msg =
                    `<div class="winner">🏆 冠军：${sorted[0].name}，总资产 ${fmt(sorted[0].totalAssets())}</div>`;
            } else {
                msg = `<div class="winner">💀 所有玩家破产！</div>`;
            }
            document.getElementById('winner-message').innerHTML = msg;
            let list = document.getElementById('ranking-list');
            list.innerHTML = '';
            sorted.forEach((p, i) => {
                let div = document.createElement('div');
                div.className = 'ranking-item';
                let tag = p.isAI ? ' (🤖AI)' : p.isExternal ? ' 🌐' : '';
                let achieveCount = p.achievements ? Object.values(p.achievements).filter(a => a.unlocked).length : 0;
                let badge = achieveCount > 0 ? `<span class="achieve-badge">🏅${achieveCount}</span>` : '';
                let rating = p._lastRating || 'D';
                div.innerHTML =
                    `<div><span class="rank-number">#${i+1}</span><strong>${p.name}${tag}</strong> ${badge} <span class="rating-badge rating-${rating}">${rating}</span></div><div>${fmt(p.totalAssets())}</div>`;
                list.appendChild(div);
            });
            players.filter(p => p.bankrupt).forEach(p => {
                let div = document.createElement('div');
                div.className = 'ranking-item';
                let tag = p.isAI ? ' (🤖AI)' : p.isExternal ? ' 🌐' : '';
                let achieveCount = p.achievements ? Object.values(p.achievements).filter(a => a.unlocked).length : 0;
                let badge = achieveCount > 0 ? `<span class="achieve-badge">🏅${achieveCount}</span>` : '';
                div.innerHTML =
                    `<div><span class="rank-number">💀</span><strong>${p.name}</strong> 破产 ${badge}</div><div>¥0</div>`;
                list.appendChild(div);
            });
            document.getElementById('results-modal').style.display = 'flex';
            document.body.classList.add('modal-open');

            // v10.5: 联机模式广播结束结果，玩家端同步排名弹窗与横幅
            if (window.GAME_MODE === 'master' && typeof window.netBroadcastRaw === 'function') {
                try {
                    window.netBroadcastRaw({
                        type: 'game_ended',
                        forced: !!forced,
                        winner: msg,
                        rankings: sorted.map(p => ({
                            name: p.name, total: Math.round(p.totalAssets()),
                            isAI: !!p.isAI, isExternal: !!p.isExternal,
                            rating: p._lastRating || 'D',
                            achieveCount: p.achievements ? Object.values(p.achievements).filter(a => a.unlocked).length : 0,
                            bankrupt: false
                        })).concat(players.filter(p => p.bankrupt).map(p => ({
                            name: p.name, total: 0, bankrupt: true,
                            achieveCount: p.achievements ? Object.values(p.achievements).filter(a => a.unlocked).length : 0
                        })))
                    });
                } catch (e) {}
            }
        }

        // v9.1: 直接结束游戏（确认后调用 endGame）
        function directEndGame() {
            if (!gameActive) {
                showBanner('游戏未开始或已结束', 'warning', null, '⏹ 结束');
                return;
            }
            showConfirmBanner('确定要直接结束当前游戏吗？所有进度将丢失！', () => {
                endGame(true);
                // v10.5: 横幅经 wrapHostHooks 广播，玩家端显示「房主已结束本轮游戏」
                showBanner('房主已结束本轮游戏', 'warning', null, '⏹ 游戏结束');
            }, () => {});
        }

        function backToSetup() {
            gameActive = false;
            // v10.1: 联机模式（房主/玩家页）没有设置界面，直接返回大厅主页
            if (window.GAME_MODE === 'master' || window.GAME_MODE === 'player') {
                if (typeof window.xfwReturnHome === 'function') {
                    window.xfwReturnHome();
                } else {
                    try { if (window.netClose) netClose(); } catch(e) {}
                    location.href = 'index.html';
                }
                return;
            }
            // v10.2: 单机游戏页(game_local)的"新游戏/重新开始"统一返回主页 index.html，
            // 与联机页行为一致，避免停在 game_local 的设置界面
            if (window.location.pathname.indexOf('game_local') !== -1) {
                location.href = 'index.html';
                return;
            }
            if (aiThinkTimer) {
                clearInterval(aiThinkTimer);
                aiThinkTimer = null;
            }
            aiThinkPlayerId = null;
            if (pendingAITimeout) {
                clearTimeout(pendingAITimeout);
                pendingAITimeout = null;
            }
            let eaiOverlay = document.getElementById('eai-overlay');
            if (eaiOverlay.classList.contains('active')) {
                eaiOverlay.classList.remove('active');
                document.body.classList.remove('modal-open');
            }
            clearAllBanners();
            const setup = document.getElementById('game-setup');
            if (setup) setup.style.display = 'block';
            document.getElementById('game-main').style.display = 'none';
            document.getElementById('results-modal').style.display = 'none';
            document.body.classList.remove('modal-open');
            hideLogPanel();
            if (hasSaveData()) {
                document.getElementById('load-save-btn').style.display = 'inline-block';
            }
            updateGameRulesDisplay();
            document.getElementById('achievement-modal').classList.remove('active');

            // v10.0 联机返回设置页时清理联机残留，避免聊天框/状态栏挂在页面上
            // 1. 移除聊天面板
            const chatPanel = document.getElementById('chat-panel');
            if (chatPanel) chatPanel.remove();
            if (window.Chat) { window.Chat.panel = null; window.Chat.body = null; window.Chat.history = []; }
            // 2. 关闭 P2P 连接
            if (window.Net && typeof netClose === 'function') {
                try { netClose(); } catch(e) {}
            }
            // 3. 移除联机状态栏
            const netBar = document.querySelector('.net-status-bar');
            if (netBar) netBar.remove();
            // 4. 移除房主管理面板和收盘倒计时浮层
            const reconnectRoot = document.getElementById('net-reconnect-root');
            if (reconnectRoot) reconnectRoot.remove();
            const closeTimer = document.getElementById('close-timer-overlay');
            if (closeTimer) closeTimer.remove();
        }

        // ================================================================


/* ===== src/game/neural-ai.js ===== */
//  13. 神经网络场内 AI（v11.2）
//  组合权重网络：输入 34 维局面特征，输出 A/B/C/D/现金 的目标仓位。
//  训练产物由 scripts/train-alloc.mjs 离线模仿规则 AI 的组合配置生成。
//  实战中与规则引擎 50/50 融合：网络给目标仓位，规则引擎负责止损、止盈、再平衡。
(function () {
    'use strict';

    var OUTPUT_LABELS = ['A', 'B', 'C', 'D', 'cash'];
    var FEATURE_SIZE = 34;
    var HIDDEN1 = 48;
    var HIDDEN2 = 24;

    var W1 = null, b1 = null;
    var W2 = null, b2 = null;
    var W3 = null, b3 = null;
    var loaded = false;
    // 所有难度共用同一个神经网络，通过温度、噪声和融合比例拉开差距。
    var DIFF_PLAN = {
        easy:   { blend: 0.58, temperature: 1.55, noise: 0.55 },
        medium: { blend: 0.78, temperature: 1.15, noise: 0.18 },
        hard:   { blend: 0.90, temperature: 0.95, noise: 0.00 }
    };

    function getPlanConfig(player) {
        var d = player && player.aiDifficulty;
        return DIFF_PLAN[d] || DIFF_PLAN.medium;
    }

    function mulberry32(seed) {
        var a = seed >>> 0;
        return function () {
            a |= 0; a = (a + 0x6D2B79F5) | 0;
            var t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    function makeMatrix(rows, cols, rand) {
        var m = new Array(rows);
        for (var r = 0; r < rows; r++) {
            var row = new Array(cols);
            for (var c = 0; c < cols; c++) row[c] = (rand() * 2 - 1) * 0.2;
            m[r] = row;
        }
        return m;
    }
    function makeVec(n) { return new Array(n).fill(0); }

    function initRandom(seed) {
        var rand = mulberry32(seed == null ? 42 : seed);
        var fan1 = Math.sqrt(2.0 / FEATURE_SIZE);
        var fan2 = Math.sqrt(2.0 / HIDDEN1);
        var fan3 = Math.sqrt(2.0 / HIDDEN2);
        W1 = makeMatrix(HIDDEN1, FEATURE_SIZE, rand).map(function (row) {
            return row.map(function (v) { return v * fan1; });
        });
        b1 = makeVec(HIDDEN1);
        W2 = makeMatrix(HIDDEN2, HIDDEN1, rand).map(function (row) {
            return row.map(function (v) { return v * fan2; });
        });
        b2 = makeVec(HIDDEN2);
        W3 = makeMatrix(OUTPUT_LABELS.length, HIDDEN2, rand).map(function (row) {
            return row.map(function (v) { return v * fan3; });
        });
        b3 = makeVec(OUTPUT_LABELS.length);
        loaded = true;
    }

    function matVec(M, v) {
        var out = new Array(M.length);
        for (var r = 0; r < M.length; r++) {
            var row = M[r], s = 0;
            for (var c = 0; c < v.length; c++) s += row[c] * v[c];
            out[r] = s;
        }
        return out;
    }
    function addVec(a, b) { var o = new Array(a.length); for (var i = 0; i < a.length; i++) o[i] = a[i] + b[i]; return o; }
    function tanhArr(v) { return v.map(function (x) { return Math.tanh(x); }); }
    function zeros(rows, cols) { var m = new Array(rows); for (var r = 0; r < rows; r++) m[r] = new Array(cols).fill(0); return m; }
    function zerosVec(n) { return new Array(n).fill(0); }

    function forward(features) {
        var h1 = tanhArr(addVec(matVec(W1, features), b1));
        var h2 = tanhArr(addVec(matVec(W2, h1), b2));
        return addVec(matVec(W3, h2), b3);
    }
    function softmax(logits) {
        var max = -Infinity;
        for (var i = 0; i < logits.length; i++) if (logits[i] > max) max = logits[i];
        var sum = 0, exp = new Array(logits.length);
        for (var j = 0; j < logits.length; j++) { exp[j] = Math.exp(logits[j] - max); sum += exp[j]; }
        for (var k = 0; k < exp.length; k++) exp[k] /= sum;
        return exp;
    }

    function predictWeights(features, opts) {
        if (!loaded) initRandom(42);
        var logits = forward(features);
        if (opts && opts.temperature && opts.temperature !== 1) {
            for (var li = 0; li < logits.length; li++) logits[li] /= opts.temperature;
        }
        if (opts && opts.noise) {
            for (var nj = 0; nj < logits.length; nj++) {
                logits[nj] += (Math.random() * 2 - 1) * opts.noise;
            }
        }
        var probs = softmax(logits);
        // 现金仓位限制在 5%~60%，防止网络退化成“永远空仓”
        var cash = Math.max(0.05, Math.min(0.60, probs[4]));
        var rem = 1 - cash;
        var stockSum = probs[0] + probs[1] + probs[2] + probs[3];
        var weights = [];
        if (stockSum <= 1e-9) {
            weights = [rem / 4, rem / 4, rem / 4, rem / 4, cash];
        } else {
            for (var i = 0; i < 4; i++) weights.push((probs[i] / stockSum) * rem);
            weights.push(cash);
        }
        // 单只股票上限 55%，超出的部分平均分给其余股票
        for (var k = 0; k < 4; k++) {
            if (weights[k] > 0.55) {
                var excess = weights[k] - 0.55;
                weights[k] = 0.55;
                for (var j = 0; j < 4; j++) {
                    if (j !== k) weights[j] += excess / 3;
                }
            }
        }
        return weights;
    }

    function clamp(v, mn, mx) { return Math.max(mn, Math.min(mx, v)); }

    // ---- 特征工程（训练与运行时完全一致）----
    function computeFeatures(player) {
        var md = (typeof analyzeMarket === 'function') ? analyzeMarket() : { marketSentiment: 0.5 };
        var f = new Array(FEATURE_SIZE);

        var totalAssets = player.totalAssets ? player.totalAssets() : (player.cash || 0);
        var stockVal = 0;
        for (var k = 0; k < 4; k++) {
            var key = ['A', 'B', 'C', 'D'][k];
            stockVal += (player['shares' + key] || 0) * ((stocks[key] && stocks[key].price) || 100);
        }
        var customVal = 0;
        if (player.customStockInvestments) {
            for (var cid in player.customStockInvestments) customVal += player.customStockInvestments[cid] || 0;
        }
        var wealth = totalAssets || 1;
        var maxAssets = 1;
        if (typeof players !== 'undefined' && players.length) {
            for (var p = 0; p < players.length; p++) {
                if (players[p].bankrupt) continue;
                var a = players[p].totalAssets();
                if (a > maxAssets) maxAssets = a;
            }
        }
        var rank = 0, n = 0;
        if (typeof players !== 'undefined' && players.length > 1) {
            var sorted = players.filter(function (pp) { return !pp.bankrupt; })
                .sort(function (a, b) { return b.totalAssets() - a.totalAssets(); });
            n = sorted.length;
            rank = sorted.findIndex(function (pp) { return pp.id === player.id; });
            if (rank < 0) rank = n - 1;
        }

        var sent = (md && typeof md.marketSentiment === 'number') ? md.marketSentiment : 0.5;
        var activeCustom = (typeof customStocks !== 'undefined')
            ? customStocks.filter(function (cs) { return !cs.revoked; }).length : 0;
        var darkHorseActive = (typeof currentDarkHorse !== 'undefined' && currentDarkHorse && currentDarkHorse.active) ? 1 : 0;
        var scoreMap = {};
        try { scoreMap = scoreStocks(analyzeMarket()) || {}; } catch (e) { scoreMap = {}; }

        f[0] = clamp(sent, 0, 1);
        f[1] = (typeof round !== 'undefined' && typeof totalRounds !== 'undefined' && totalRounds > 0)
            ? clamp(round / totalRounds, 0, 1) : 0.5;
        f[2] = clamp((player.cash || 0) / 10000, 0, 1);
        f[3] = clamp((stockVal + customVal) / wealth, 0, 1);
        f[4] = clamp(wealth / maxAssets, 0, 1);
        f[5] = n > 1 ? rank / (n - 1) : 0;

        var keys = ['A', 'B', 'C', 'D'];
        for (var sk = 0; sk < 4; sk++) {
            f[6 + sk] = clamp((scoreMap[keys[sk]] || 0.5), 0, 1);
        }

        var idx = 10;
        for (var kk = 0; kk < 4; kk++) {
            var s = stocks[keys[kk]] || {};
            var mult = (s.recentMultiplier || 1) - 1;
            f[idx++] = clamp(mult * 3, -1, 1);
            f[idx++] = clamp((s.volatility || 0.1) / 0.6, 0, 1);
            var nf = s.netFlow || 0;
            f[idx++] = nf === 0 ? 0 : clamp((Math.sign(nf) * Math.log1p(Math.abs(nf))) / Math.log1p(50000), -1, 1);
            f[idx++] = clamp((player['shares' + keys[kk]] || 0) * (s.price || 100) / wealth, 0, 1);
            f[idx++] = clamp((s.price || 100) / 300, 0, 1);
        }
        f[30] = clamp(activeCustom / 3, 0, 1);
        f[31] = clamp(customVal / wealth, 0, 1);
        f[32] = darkHorseActive;
        f[33] = clamp((player.cash || 0) / wealth, 0, 1);

        return f;
    }

    // 按目标权重再平衡：先卖出超配，再买入低配
    function executeAllocation(player, weights) {
        var keys = ['A', 'B', 'C', 'D'];
        var cash = player.cash || 0;
        var stockVal = 0;
        for (var i = 0; i < 4; i++) stockVal += (player['shares' + keys[i]] || 0) * (stocks[keys[i]].price || 100);
        var base = cash + stockVal;
        if (base < 100) return false;

        var threshold = Math.max(50, base * 0.02);
        var targets = [];
        for (var t = 0; t < 4; t++) targets.push(base * weights[t]);
        var cashTarget = base * weights[4];
        var summary = [];

        // 1) 卖出超出目标的持仓
        for (var s1 = 0; s1 < 4; s1++) {
            var key1 = keys[s1];
            var price1 = stocks[key1].price || 100;
            var holding1 = player['shares' + key1] || 0;
            if (holding1 <= 0) continue;
            var current1 = holding1 * price1;
            var excess = current1 - targets[s1];
            if (excess > threshold) {
                var sellShares = Math.min(holding1, Math.floor(excess / price1));
                if (sellShares > 0) {
                    withdrawStock(player.id, key1, sellShares);
                    summary.push('卖' + key1 + ' ' + sellShares);
                }
            }
        }

        // 2) 买入低于目标的持仓
        for (var b1 = 0; b1 < 4; b1++) {
            var key2 = keys[b1];
            var price2 = stocks[key2].price || 100;
            var holding2 = player['shares' + key2] || 0;
            var current2 = holding2 * price2;
            var deficit = targets[b1] - current2;
            if (deficit > threshold && player.cash >= price2) {
                var buyShares = Math.floor(Math.min(deficit, player.cash) / price2);
                if (buyShares > 0) {
                    investStock(player.id, key2, buyShares);
                    summary.push('买' + key2 + ' ' + buyShares);
                }
            }
        }

        // 3) 现金仍明显低于目标时，卖出评分最低的持仓补现金
        if (player.cash < cashTarget - threshold && stockVal > 0) {
            var worst = null, worstScore = Infinity;
            for (var w1 = 0; w1 < 4; w1++) {
                var kw = keys[w1];
                if ((player['shares' + kw] || 0) <= 0) continue;
                var sc = 0.5;
                try { sc = (scoreStocks(analyzeMarket())[kw] || 0.5); } catch (e) {}
                if (sc < worstScore) { worstScore = sc; worst = kw; }
            }
            if (worst) {
                var need = cashTarget - player.cash;
                var priceW = stocks[worst].price || 100;
                var sharesW = Math.min(player['shares' + worst] || 0, Math.floor(need / priceW));
                if (sharesW > 0) {
                    withdrawStock(player.id, worst, sharesW);
                    summary.push('卖' + worst + ' ' + sharesW);
                }
            }
        }

        if (summary.length) addLog('🤖 ' + player.name + ' 神经网络调仓：' + summary.join(' · '));
        return true;
    }

    // ---- 监督训练：目标是规则 AI 决策后的组合权重 ----
    function trainSupervisedBatch(batch, lr) {
        if (!batch || !batch.length) return 0;
        if (!loaded) initRandom(42);
        var dW1 = zeros(HIDDEN1, FEATURE_SIZE), db1 = zerosVec(HIDDEN1);
        var dW2 = zeros(HIDDEN2, HIDDEN1), db2 = zerosVec(HIDDEN2);
        var dW3 = zeros(OUTPUT_LABELS.length, HIDDEN2), db3 = zerosVec(OUTPUT_LABELS.length);
        var totalLoss = 0;

        for (var bi = 0; bi < batch.length; bi++) {
            var x = batch[bi].features;
            var target = batch[bi].target;
            if (!target || target.length !== OUTPUT_LABELS.length) continue;
            var sampleWeight = batch[bi].weight == null ? 1 : batch[bi].weight;

            var z1 = addVec(matVec(W1, x), b1);
            var a1 = tanhArr(z1);
            var z2 = addVec(matVec(W2, a1), b2);
            var a2 = tanhArr(z2);
            var logits = addVec(matVec(W3, a2), b3);
            var probs = softmax(logits);

            var loss = 0;
            for (var l = 0; l < target.length; l++) {
                if (target[l] > 0) loss += -target[l] * Math.log(Math.max(probs[l], 1e-9));
            }
            totalLoss += sampleWeight * loss;

            // 软标签交叉熵：dL/dlogit = prob - target
            var dlogits = new Array(probs.length);
            for (var d = 0; d < probs.length; d++) dlogits[d] = sampleWeight * (probs[d] - target[d]);

            for (var r3 = 0; r3 < OUTPUT_LABELS.length; r3++) {
                db3[r3] += dlogits[r3];
                for (var c3 = 0; c3 < HIDDEN2; c3++) dW3[r3][c3] += dlogits[r3] * a2[c3];
            }

            var da2 = zerosVec(HIDDEN2);
            for (var r3b = 0; r3b < OUTPUT_LABELS.length; r3b++) {
                for (var c3b = 0; c3b < HIDDEN2; c3b++) da2[c3b] += W3[r3b][c3b] * dlogits[r3b];
            }
            var dz2 = new Array(HIDDEN2);
            for (var i2 = 0; i2 < HIDDEN2; i2++) dz2[i2] = da2[i2] * (1 - a2[i2] * a2[i2]);

            for (var r2 = 0; r2 < HIDDEN2; r2++) {
                db2[r2] += dz2[r2];
                for (var c2 = 0; c2 < HIDDEN1; c2++) dW2[r2][c2] += dz2[r2] * a1[c2];
            }

            var da1 = zerosVec(HIDDEN1);
            for (var r2b = 0; r2b < HIDDEN2; r2b++) {
                for (var c2b = 0; c2b < HIDDEN1; c2b++) da1[c2b] += W2[r2b][c2b] * dz2[r2b];
            }
            var dz1 = new Array(HIDDEN1);
            for (var i1 = 0; i1 < HIDDEN1; i1++) dz1[i1] = da1[i1] * (1 - a1[i1] * a1[i1]);

            for (var r1 = 0; r1 < HIDDEN1; r1++) {
                db1[r1] += dz1[r1];
                for (var c1 = 0; c1 < FEATURE_SIZE; c1++) dW1[r1][c1] += dz1[r1] * x[c1];
            }
        }

        var n = batch.length;
        var scale = lr / n;
        function applyW(M, G) { for (var r = 0; r < M.length; r++) for (var c = 0; c < M[r].length; c++) M[r][c] -= scale * G[r][c]; }
        function applyB(v, g) { for (var i = 0; i < v.length; i++) v[i] -= scale * g[i]; }
        applyW(W1, dW1); applyB(b1, db1);
        applyW(W2, dW2); applyB(b2, db2);
        applyW(W3, dW3); applyB(b3, db3);

        return totalLoss / n;
    }

    function loadWeights(json) {
        if (!json || !json.W1 || !json.W3 || json.W3.length !== OUTPUT_LABELS.length) {
            initRandom(42);
            return false;
        }
        W1 = json.W1; b1 = json.b1;
        W2 = json.W2; b2 = json.b2;
        W3 = json.W3; b3 = json.b3;
        loaded = true;
        return true;
    }
    function exportWeights() {
        return { W1: W1, b1: b1, W2: W2, b2: b2, W3: W3, b3: b3 };
    }
    function isLoaded() { return loaded; }

    // 为指定难度的 AI 生成一次完整的组合计划：目标仓位、现金比例和选股评分。
    // 同一个网络输出在决策开始时只计算一次，后续配置与选股共用。
    function planForPlayer(player) {
        if (!player || !loaded) return null;
        var cfg = getPlanConfig(player);
        var w = predictWeights(computeFeatures(player), {
            temperature: cfg.temperature,
            noise: cfg.noise
        });
        var keys = ['A', 'B', 'C', 'D'];
        var stockSum = w[0] + w[1] + w[2] + w[3];
        if (!(stockSum > 0)) stockSum = 1;
        var maxW = 0.0001;
        for (var mi = 0; mi < 4; mi++) if (w[mi] > maxW) maxW = w[mi];
        var weights = {}, scores = {};
        for (var i = 0; i < 4; i++) {
            weights[keys[i]] = w[i] / stockSum;
            scores[keys[i]] = clamp(0.05 + 0.85 * (w[i] / maxW), 0.05, 0.95);
        }
        return {
            difficulty: player.aiDifficulty || 'medium',
            blend: cfg.blend,
            weights: weights,
            cashRatio: clamp(w[4], 0.05, 0.60),
            scores: scores
        };
    }

    // 混合策略：神经网络为所有难度给出目标仓位和选股评分，
    // 规则引擎负责止损/止盈/再平衡等执行细节，二者按难度比例融合。
    var origGetAdaptiveConfig = (typeof getAdaptiveConfig === 'function') ? getAdaptiveConfig : null;
    if (origGetAdaptiveConfig) {
        getAdaptiveConfig = function (player, marketData) {
            var cfg = origGetAdaptiveConfig(player, marketData);
            if (player && isLoaded()) {
                try {
                    var plan = player._nnPlan || planForPlayer(player);
                    if (plan && cfg && cfg.weights) {
                        player._nnPlan = plan;
                        var blend = clamp(plan.blend, 0, 1);
                        for (var k = 0; k < 4; k++) {
                            var nk = ['A', 'B', 'C', 'D'][k];
                            cfg.weights[nk] = (1 - blend) * (cfg.weights[nk] || 0) + blend * (plan.weights[nk] || 0);
                        }
                        var sumW = 0;
                        for (var kk = 0; kk < 4; kk++) sumW += cfg.weights[['A', 'B', 'C', 'D'][kk]] || 0;
                        if (sumW > 0) for (var k2 = 0; k2 < 4; k2++) cfg.weights[['A', 'B', 'C', 'D'][k2]] /= sumW;
                        cfg.cashRatio = (1 - blend) * (cfg.cashRatio || 0.2) + blend * plan.cashRatio;
                    }
                } catch (e) {
                    // 网络异常时保留规则配置
                }
            }
            return cfg;
        };
    }

    // 覆盖场内 AI 决策：所有难度都由规则骨架 + 神经网络仓位/选股建议驱动
    var origMakeAIDecision = (typeof makeAIDecision === 'function') ? makeAIDecision : null;

    window.makeAIDecision = function (player) {
        if (player) delete player._nnPlan;
        if (origMakeAIDecision) return origMakeAIDecision(player);
    };

    function act(features) {
        if (!loaded) initRandom(42);
        var probs = softmax(forward(features));
        var index = 0;
        for (var i = 1; i < probs.length; i++) if (probs[i] > probs[index]) index = i;
        return { action: OUTPUT_LABELS[index], index: index, logprob: Math.log(Math.max(probs[index], 1e-9)) };
    }

    window.NeuralAI = {
        ACTION_NAMES: OUTPUT_LABELS,
        FEATURE_SIZE: FEATURE_SIZE,
        computeFeatures: computeFeatures,
        forward: forward,
        predictWeights: predictWeights,
        planForPlayer: planForPlayer,
        DIFF_PLAN: DIFF_PLAN,
        act: act,
        initRandom: initRandom,
        loadWeights: loadWeights,
        exportWeights: exportWeights,
        isLoaded: isLoaded,
        setTrainMode: function () {},
        isTrainMode: function () { return false; },
        recordSample: function () {},
        drainSamples: function () { return {}; },
        trainSupervisedBatch: trainSupervisedBatch,
        trainBatch: function () { return 0; },
        setActionMask: function () {}
    };
})();


/* ===== src/game/engine-bridge.js ===== */
//  引擎桥接层（v11.2）
//  在原引擎（全局作用域经典脚本）之上提供：
//   1) 隐藏的真实 DOM 桩（供引擎直接读写）
//   2) UI 钩子（updateUI / addLog / showBanner / 弹窗等）
//   3) 稳定的 window.XFW API 与快照，供 React 订阅渲染
(function () {
    'use strict';
    window.GAME_VERSION = '11.2';
    // 联机模式标记：local 单机 / master 房主（跑引擎）/ player 客人（不跑引擎）
    window.GAME_MODE = window.GAME_MODE || 'local';
    window.Sync = window.Sync || { myPlayerId: null, myName: '', seats: [] };

    // ============ 1. 隐藏 DOM 桩（真实元素，避免污染 React 界面）============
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
            s.version = window.GAME_VERSION || '11.2';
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
        version: '11.2',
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
