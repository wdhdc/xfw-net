// 训练脚本：离线自对弈训练场内 AI 的神经网络策略（REINFORCE 策略梯度）
// 运行：npm run train
// 产物：public/ai-model.json（同时回写 src/game/ai-model.json 便于备份）
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const web = resolve(__dirname, '..');
const repo = resolve(web, '..');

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
    appendChild: c => { this?.children && this.children.push(c); return c; },
    append: c => { this?.children && this.children.push(c); }, remove: () => {},
    setAttribute: (k, v) => { this[k] = v; }, getAttribute: k => this[k], addEventListener: () => {}
  };
}

const els = {};
function getEl(id) {
  if (!els[id]) { const e = makeEl(); e.id = id; els[id] = e; }
  return els[id];
}
function input(id, value) { const e = getEl(id); e.value = value; return e; }

// 训练用输入默认值
input('human-players', '1');
input('ai-players', '2');
input('total-rounds', '30');
input('admin-ai-difficulty', 'hard');
input('admin-ai-think-min', '1');
input('admin-ai-think-max', '2');
input('admin-banner-duration', '4');
input('admin-init-money', '5000');
input('admin-bank-money', '200000');
input('admin-loot-threshold', '8000');
input('admin-loot-ratio', '15');
input('admin-volatility-scale', '1.0');
input('admin-algo-mode', '标准');
input('admin-share-price', '100');
input('admin-chart-type', 'line');
input('admin-lottery-win-scale', '1.0');
input('admin-darkhorse-multiplier', '2.0');
input('admin-darkhorse-prob', '0.35');
input('admin-bankruptcy-threshold', '100');
input('admin-bankruptcy-fund', '1000');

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
  document: {
    readyState: 'complete',
    title: '',
    body: { classList: makeClassList(), style: {}, appendChild: () => {} },
    head: { appendChild: () => {} },
    getElementById: getEl,
    createElement: () => makeEl(),
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {},
    createTextNode: () => ({})
  }
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;

// UI 桩（引擎调用的展示函数）
const noop = () => {};
const uiStubs = ['showBanner', 'addLog', 'clearAllBanners', 'updateUI', 'updatePlayersDisplay',
  'updateLeaderboard', 'updateStockStatus', 'updateDarkHorseDisplay', 'initCharts', 'updateCharts',
  'recordChartData', 'rebuildLogs', 'showLogPanel', 'hideLogPanel', 'updateGameRulesDisplay',
  'renderExternalAIConfigs', 'createExternalAIPlayers', 'handleExternalAITurn', 'renderPlayerMiniCharts',
  'renderStockMiniCharts', 'renderAdminStockGrid', 'renderAdminAchievements', 'enableAdminSettings',
  'applyAdminSettings', 'setPlayerControlsEnabled'];
uiStubs.forEach(n => { if (!(n in sandbox)) sandbox[n] = noop; });
sandbox.showEventModal = () => Promise.resolve();
sandbox.showInfoModal = (title, body, cb) => { if (cb) cb(); };
sandbox.showConfirmBanner = (msg, ok) => { if (ok) ok(); };

let src = '"use strict";\n';
for (const f of engineFiles) src += `\n/* ${f} */\n` + readFileSync(resolve(repo, f), 'utf8');
src += `\n/* neural-ai */\n` + readFileSync(resolve(web, 'src/game/neural-ai.js'), 'utf8');

vm.createContext(sandbox);
vm.runInContext(src, sandbox, { filename: 'engine.bundle.training.js' });

function run(expr) { return vm.runInContext(expr, sandbox); }
function json(v) { return JSON.parse(JSON.stringify(v)); }
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
async function waitUntil(fn, timeout) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (fn()) return true; await sleep(5); }
  return fn();
}

function clamp(v, mn, mx) { return Math.max(mn, Math.min(mx, v)); }

async function playEpisode(rounds) {
  run('initGame(false)');
  run('AI_THINK_MIN=0.001; AI_THINK_MAX=0.002;');
  run("players.forEach(function(p){ p.isAI=true; p.isHuman=false; p.isExternal=false; p.aiDifficulty='hard'; });");
  run('NeuralAI.setTrainMode(true)');
  const initAssets = json(run('players.map(function(p){ return p.totalAssets(); })'));

  let guard = 0;
  while (run('gameActive') === true && guard < 600) {
    guard++;
    const ids = json(run("players.filter(function(p){ return !p.bankrupt; }).map(function(p){ return p.id; })"));
    let allDone = true;
    for (const id of ids) {
      run(`startDecision(${id})`);
      await sleep(8);
      const ok = await waitUntil(() => {
        return run(`playerDecisionStatus[${id}]`) === 'done' || run('decisionState') === 'all_done' || run('gameActive') === false;
      }, 2000);
      if (!ok) { allDone = false; break; }
    }
    if (!allDone || run('gameActive') === false) break;
    await run('closeMarket()');
    await sleep(2);
  }

  const finalAssets = json(run('players.map(function(p){ return p.totalAssets(); })'));
  const samples = json(run('NeuralAI.drainSamples()'));
  return { initAssets, finalAssets, samples };
}

const EPISODES = parseInt(process.env.EPISODES || '300', 10);const LR = parseFloat(process.env.LR || '0.03');
const SEED = parseInt(process.env.SEED || '1', 10);

run(`NeuralAI.initRandom(${SEED})`);

let baseline = 0;
let totalLoss = 0;
console.log(`[train] 开始自对弈训练：${EPISODES} 局，LR=${LR}`);

for (let ep = 0; ep < EPISODES; ep++) {
  const { initAssets, finalAssets, samples } = await playEpisode();
  const batch = [];
  let meanReward = 0, cnt = 0;
  const pids = Object.keys(samples);
  const allFinal = pids.map(pid => finalAssets[pid] || 0);
  const avgFinal = allFinal.reduce((a, b) => a + b, 0) / Math.max(1, allFinal.length);
  for (const pid of pids) {
    const fin = finalAssets[pid] || 0;
    // 相对同局平均的超额收益，避免“所有人都赚钱”时奖励一起饱和
    const reward = clamp((fin - avgFinal) / Math.max(avgFinal * 0.25, 800), -2, 2);
    meanReward += reward; cnt++;
    for (const s of samples[pid]) batch.push({ features: s.features, index: s.index, weight: reward - baseline });
  }
  if (cnt > 0) meanReward /= cnt;
  if (batch.length) {
    const loss = run(`NeuralAI.trainBatch(${JSON.stringify(batch)}, ${LR})`);
    totalLoss = typeof loss === 'number' ? loss : totalLoss;
  }
  baseline = 0.9 * baseline + 0.1 * meanReward;

  if ((ep + 1) % 25 === 0 || ep === 0) {
    const weights = json(run('NeuralAI.exportWeights()'));
    const outDir = resolve(web, 'public');
    mkdirSync(outDir, { recursive: true });
    writeFileSync(resolve(outDir, 'ai-model.json'), JSON.stringify(weights));
    console.log(`[train] 第 ${ep + 1}/${EPISODES} 局 · baseline=${baseline.toFixed(4)} · meanReward=${meanReward.toFixed(4)} · loss=${totalLoss.toFixed(4)} · 样本=${batch.length}`);
  }
}

const weights = json(run('NeuralAI.exportWeights()'));
writeFileSync(resolve(web, 'public/ai-model.json'), JSON.stringify(weights));
writeFileSync(resolve(web, 'src/game/ai-model.json'), JSON.stringify(weights));
console.log('[train] 完成，模型已保存到 public/ai-model.json');
