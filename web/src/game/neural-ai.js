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
