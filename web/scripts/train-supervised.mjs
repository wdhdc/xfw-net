// 监督预训练：让神经网络模仿「困难」规则 AI 的决策，再交给 RL 微调/评估
// 运行：node scripts/train-supervised.mjs [--games 80] [--rounds 30] [--epochs 15]
// 产物：public/ai-model.json 与 src/game/ai-model.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const web = resolve(__dirname, '..');
const repo = resolve(web, '..');

const argv = process.argv.slice(2);
function arg(name, dflt) {
  const i = argv.indexOf('--' + name);
  return i >= 0 ? argv[i + 1] : dflt;
}
const GAMES = parseInt(arg('games', '80'), 10);
const ROUNDS = parseInt(arg('rounds', '30'), 10);
const EPOCHS = parseInt(arg('epochs', '15'), 10);
const LR = parseFloat(arg('lr', '0.03'));
const SEED = parseInt(arg('seed', '20261124'), 10);
const BASE_SEED = parseInt(arg('game-seed', '777'), 10);

const engineFiles = [
  'src/core/01-state.js',
  'src/utils/02-utils.js',
  'src/core/05-stock-algorithm.js',
  'src/modules/06-lottery.js',
  'src/modules/07-custom-stock.js',
  'src/core/08-stock-trading.js',
  'src/ai/09-internal-ai.js',
  'src/ai/11-qlearning.js',
  'src/modules/11-prediction.js',
  'src/modules/12-achievements.js',
  'src/modules/13-portfolio-rating.js',
  'src/modules/14-dark-horse.js',
  'src/core/15-looting.js',
  'src/core/16-decision.js',
  'src/core/17-market-close.js',
  'src/core/24-save-load.js',
  'src/core/29-game-lifecycle.js'
];

function makeClassList() {
  const s = {};
  return { add: c => { s[c] = 1; }, remove: c => { delete s[c]; }, contains: c => !!s[c] };
}
function makeEl() {
  return {
    style: {}, classList: makeClassList(), className: '', id: '', value: '', checked: false,
    textContent: '', innerHTML: '', dataset: {}, title: '', disabled: false, children: [],
    querySelector: () => null, querySelectorAll: () => [],
    appendChild: c => c, append: c => c, remove: () => {},
    setAttribute: () => {}, getAttribute: () => undefined, addEventListener: () => {}
  };
}
function makeDoc() {
  const els = {};
  const getEl = id => { if (!els[id]) { const e = makeEl(); e.id = id; els[id] = e; } return els[id]; };
  return {
    getEl,
    doc: {
      readyState: 'complete', title: '',
      body: { classList: makeClassList(), style: {}, appendChild: () => {} },
      head: { appendChild: () => {} },
      getElementById: getEl,
      createElement: () => makeEl(),
      querySelectorAll: () => [], querySelector: () => null,
      addEventListener: () => {}, createTextNode: () => ({})
    }
  };
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const INPUTS = {
  'human-players': '1', 'ai-players': '3', 'total-rounds': '30',
  'admin-ai-difficulty': 'hard', 'admin-ai-think-min': '1', 'admin-ai-think-max': '2',
  'admin-banner-duration': '4', 'admin-init-money': '5000', 'admin-bank-money': '200000',
  'admin-loot-threshold': '8000', 'admin-loot-ratio': '15', 'admin-volatility-scale': '1.0',
  'admin-algo-mode': '标准', 'admin-share-price': '100', 'admin-chart-type': 'line',
  'admin-lottery-win-scale': '1.0', 'admin-darkhorse-multiplier': '2.0',
  'admin-darkhorse-prob': '0.35', 'admin-bankruptcy-threshold': '100', 'admin-bankruptcy-fund': '1000'
};

function createWorld(seed) {
  const { doc, getEl } = makeDoc();
  for (const [id, v] of Object.entries(INPUTS)) getEl(id).value = v;
  const sandbox = {
    console: { log() {}, info() {}, warn() {}, error() {} },
    setTimeout, clearTimeout, setInterval, clearInterval,
    navigator: { clipboard: {} },
    localStorage: {
      _m: {},
      getItem(k) { return Object.prototype.hasOwnProperty.call(this._m, k) ? this._m[k] : null; },
      setItem(k, v) { this._m[k] = String(v); },
      removeItem(k) { delete this._m[k]; }
    },
    document: doc
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.__rng = mulberry32(seed);
  const noop = () => {};
  ['showBanner', 'clearAllBanners', 'updateUI', 'updatePlayersDisplay',
    'updateLeaderboard', 'updateStockStatus', 'updateDarkHorseDisplay', 'initCharts', 'updateCharts',
    'recordChartData', 'rebuildLogs', 'showLogPanel', 'hideLogPanel', 'updateGameRulesDisplay',
    'renderExternalAIConfigs', 'createExternalAIPlayers', 'handleExternalAITurn', 'renderPlayerMiniCharts',
    'renderStockMiniCharts', 'renderAdminStockGrid', 'renderAdminAchievements', 'enableAdminSettings',
    'applyAdminSettings', 'setPlayerControlsEnabled'].forEach(n => { sandbox[n] = noop; });
  sandbox.__logs = [];
  sandbox.addLog = msg => sandbox.__logs.push(String(msg || ''));
  sandbox.showEventModal = () => Promise.resolve();
  sandbox.showInfoModal = (title, body, cb) => { if (cb) cb(); };
  sandbox.showConfirmBanner = (msg, ok) => { if (ok) ok(); };

  let src = '"use strict";\n';
  for (const f of engineFiles) src += `\n/* ${f} */\n` + readFileSync(resolve(repo, f), 'utf8');
  src += `\n/* neural-ai */\n` + readFileSync(resolve(web, 'src/game/neural-ai.js'), 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'engine.supervised.js' });
  vm.runInContext('Math.random = __rng;', sandbox);
  return { run: expr => vm.runInContext(expr, sandbox), sandbox };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitUntil(fn, timeout) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (fn()) return true; await sleep(3); }
  return fn();
}
function json(v) { return JSON.parse(JSON.stringify(v)); }

function readPlayer(run, id) {
  return json(run(`(function(){
    var p = players[${id}];
    var inv = {};
    for (var k in (p.customStockInvestments || {})) inv[k] = p.customStockInvestments[k] || 0;
    return {
      id: p.id, name: p.name, cash: p.cash,
      shares: { A: p.sharesA||0, B: p.sharesB||0, C: p.sharesC||0, D: p.sharesD||0 },
      customInvest: inv,
      customIds: (typeof customStocks !== 'undefined' ? customStocks : []).map(function(cs){ return { id: cs.id, creatorId: cs.creatorId }; })
    };
  })()`));
}

function inferAction(before, after, playerId, logs) {
  // 只从本次决策产生的交易日志取动作；自建股市值会随行情波动，不能按仓位差判断
  let action = 'hold';
  for (const msg of logs) {
    if (msg.indexOf('创办自建股') >= 0 || msg.indexOf('创建自建股') >= 0) { action = 'create_custom'; continue; }
    if (msg.indexOf('投资自建股') >= 0) { action = 'invest_custom'; continue; }
    if (msg.indexOf('模仿领先者') >= 0) {
      const m = msg.match(/加仓\s*([ABCD])股/);
      action = m ? 'buy_' + m[1] : 'copy_leader';
      continue;
    }
    if (msg.indexOf('卖出') >= 0) {
      const m = msg.match(/卖出\s*([ABCD])股/);
      if (m) action = 'sell_' + m[1];
      continue;
    }
    if (msg.indexOf('买入') >= 0 || msg.indexOf('加仓') >= 0) {
      const m = msg.match(/(?:买入|加仓)\s*([ABCD])股/);
      if (m) action = 'buy_' + m[1];
      continue;
    }
  }
  return action;
}

async function collectGame(world, seed) {
  const { run } = world;
  const samples = [];
  try { run('QLearner.reset()'); } catch (e) {}
  run('initGame(false)');
  run(`AI_THINK_MIN=0.0001; AI_THINK_MAX=0.0002; totalRounds=${ROUNDS};`);
  run("players.forEach(function(p){ p.isAI=true; p.isHuman=false; p.isExternal=false; p.aiDifficulty='hard'; });");

  let guard = 0;
  while (run('gameActive') === true && run('round') <= ROUNDS && guard < ROUNDS * 8) {
    guard++;
    const ids = json(run("players.filter(function(p){ return !p.bankrupt; }).map(function(p){ return p.id; })"));
    let okAll = true;
    for (const id of ids) {
      const before = readPlayer(run, id);
      const features = json(run(`NeuralAI.computeFeatures(players[${id}])`));
      run('__logs.length = 0');
      run(`startDecision(${id})`);
      await sleep(2);
      const ok = await waitUntil(() =>
        run(`playerDecisionStatus[${id}]`) === 'done' ||
        run('decisionState') === 'all_done' ||
        run('gameActive') === false, 700);
      if (!ok) { okAll = false; break; }
      const after = readPlayer(run, id);
      const logs = json(run('__logs.slice()'));
      const action = inferAction(before, after, id, logs);
      const label = json(run('NeuralAI.ACTION_NAMES')).indexOf(action);
      // 卖出样本很少但对局必需，给它更高权重；自建股样本过多，适当压低
      let weight = 1;
      if (action.indexOf('sell_') === 0) weight = 6;
      else if (action === 'hold') weight = 2;
      else if (action === 'invest_custom') weight = 0.5;
      if (label >= 0) samples.push({ features, label, action, weight });
    }
    if (!okAll || run('gameActive') === false) break;
    await run('closeMarket()');
    await sleep(1);
  }
  return samples;
}

// 训练
const world = createWorld(BASE_SEED);
const all = [];
const t0 = Date.now();
for (let g = 0; g < GAMES; g++) {
  const s = await collectGame(world, BASE_SEED + g);
  all.push(...s);
  if ((g + 1) % 10 === 0) {
    const counts = {};
    s.forEach(x => { counts[x.action] = (counts[x.action] || 0) + 1; });
    console.log(`[data] ${g + 1}/${GAMES} 局 · 累计样本 ${all.length} · 本局 ${JSON.stringify(counts)} · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
}

const labelCounts = {};
for (const s of all) labelCounts[s.action] = (labelCounts[s.action] || 0) + 1;
console.log('[data] 动作分布：', JSON.stringify(labelCounts));

// 特征体检：NaN / 方差过小会直接让网络学不动
const featStats = [];
for (let d = 0; d < all[0].features.length; d++) {
  let sum = 0, sum2 = 0, nan = 0;
  for (const s of all) {
    const v = s.features[d];
    if (typeof v !== 'number' || Number.isNaN(v)) { nan++; continue; }
    sum += v; sum2 += v * v;
  }
  const n = all.length - nan;
  const mean = sum / Math.max(1, n);
  const std = Math.sqrt(Math.max(0, sum2 / Math.max(1, n) - mean * mean));
  featStats.push({ d, mean: +mean.toFixed(3), std: +std.toFixed(3), nan });
}
console.log('[data] 特征体检：', JSON.stringify(featStats));

// 按局切分：最后 10% 作留出集（这里按样本尾部切，简单可用）
const split = Math.floor(all.length * 0.9);
const trainSet = all.slice(0, split);
const holdout = all.slice(split);

world.run(`NeuralAI.initRandom(${SEED})`);
function shuffle(arr, seed) {
  const rnd = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
shuffle(trainSet, SEED + 1);

function evaluate(set) {
  let correct = 0, loss = 0;
  for (const s of set) {
    const probs = json(world.run(`(function(){ var p=NeuralAI.forward(${JSON.stringify(s.features)}); var m=-Infinity; for(var i=0;i<p.length;i++) if(p[i]>m)m=p[i]; var sum=0; var e=[]; for(var i=0;i<p.length;i++){e[i]=Math.exp(p[i]-m);sum+=e[i];} for(var i=0;i<e.length;i++)e[i]/=sum; return e; })()`));
    let best = 0;
    for (let i = 1; i < probs.length; i++) if (probs[i] > probs[best]) best = i;
    if (best === s.label) correct++;
    loss += -Math.log(Math.max(probs[s.label], 1e-9));
  }
  return { acc: correct / Math.max(1, set.length), loss: loss / Math.max(1, set.length) };
}

let bestAcc = -1, bestWeights = null;
for (let ep = 0; ep < EPOCHS; ep++) {
  shuffle(trainSet, SEED + ep * 13);
  let lossSum = 0, batches = 0;
  for (let i = 0; i < trainSet.length; i += 64) {
    const batch = trainSet.slice(i, i + 64);
    const loss = world.run(`NeuralAI.trainSupervisedBatch(${JSON.stringify(batch)}, ${LR})`);
    lossSum += loss; batches++;
  }
  const ho = evaluate(holdout);
  console.log(`[train] epoch ${ep + 1}/${EPOCHS} · loss=${(lossSum / Math.max(1, batches)).toFixed(3)} · 留出准确率=${(ho.acc * 100).toFixed(1)}% · 留出loss=${ho.loss.toFixed(3)}`);
  if (ho.acc > bestAcc) {
    bestAcc = ho.acc;
    bestWeights = json(world.run('NeuralAI.exportWeights()'));
  }
}

mkdirSync(resolve(web, 'public'), { recursive: true });
writeFileSync(resolve(web, 'public/ai-model.json'), JSON.stringify(bestWeights));
writeFileSync(resolve(web, 'src/game/ai-model.json'), JSON.stringify(bestWeights));
console.log(`[train] 完成 · 最佳留出准确率 ${(bestAcc * 100).toFixed(1)}% · 样本 ${all.length} · 用时 ${((Date.now() - t0) / 1000).toFixed(0)}s`);
