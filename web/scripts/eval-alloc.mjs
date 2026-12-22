// 评估组合权重网络：镜像对局 + 混合桌
// 运行：node scripts/eval-alloc.mjs [--games 30] [--rounds 30]
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const web = resolve(__dirname, '..');
const repo = resolve(web, '..');
const argv = process.argv.slice(2);
function arg(name, dflt) { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : dflt; }
const GAMES = parseInt(arg('games', '30'), 10);
const ROUNDS = parseInt(arg('rounds', '30'), 10);
const BASE_SEED = parseInt(arg('seed', '20261126'), 10);
const BLEND = parseFloat(arg('blend', '0.75'));

const engineFiles = [
  'src/core/01-state.js', 'src/utils/02-utils.js', 'src/core/05-stock-algorithm.js',
  'src/modules/06-lottery.js', 'src/modules/07-custom-stock.js', 'src/core/08-stock-trading.js',
  'src/ai/09-internal-ai.js', 'src/ai/11-qlearning.js', 'src/modules/11-prediction.js',
  'src/modules/12-achievements.js', 'src/modules/13-portfolio-rating.js', 'src/modules/14-dark-horse.js',
  'src/core/15-looting.js', 'src/core/16-decision.js', 'src/core/17-market-close.js',
  'src/core/24-save-load.js', 'src/core/29-game-lifecycle.js'
];
function makeClassList() { const s = {}; return { add: c => { s[c] = 1; }, remove: c => { delete s[c]; }, contains: c => !!s[c] }; }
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
      head: { appendChild: () => {} }, getElementById: getEl,
      createElement: () => makeEl(), querySelectorAll: () => [], querySelector: () => null,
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

function createWorld({ loadModel, model, seed }) {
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
  ['showBanner', 'addLog', 'clearAllBanners', 'updateUI', 'updatePlayersDisplay',
    'updateLeaderboard', 'updateStockStatus', 'updateDarkHorseDisplay', 'initCharts', 'updateCharts',
    'recordChartData', 'rebuildLogs', 'showLogPanel', 'hideLogPanel', 'updateGameRulesDisplay',
    'renderExternalAIConfigs', 'createExternalAIPlayers', 'handleExternalAITurn', 'renderPlayerMiniCharts',
    'renderStockMiniCharts', 'renderAdminStockGrid', 'renderAdminAchievements', 'enableAdminSettings',
    'applyAdminSettings', 'setPlayerControlsEnabled'].forEach(n => { sandbox[n] = noop; });
  sandbox.showEventModal = () => Promise.resolve();
  sandbox.showInfoModal = (title, body, cb) => { if (cb) cb(); };
  sandbox.showConfirmBanner = (msg, ok) => { if (ok) ok(); };

  let src = '"use strict";\n';
  for (const f of engineFiles) src += `\n/* ${f} */\n` + readFileSync(resolve(repo, f), 'utf8');
  src += `\n/* neural-ai */\n` + readFileSync(resolve(web, 'src/game/neural-ai.js'), 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'engine.eval.alloc.js' });
  vm.runInContext('Math.random = __rng;', sandbox);
  if (loadModel) {
    vm.runInContext(`NeuralAI.loadWeights(${JSON.stringify(model)})`, sandbox);
    vm.runInContext(`NeuralAI.setBlend(${BLEND})`, sandbox);
  }
  return { run: expr => vm.runInContext(expr, sandbox), sandbox };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitUntil(fn, timeout) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (fn()) return true; await sleep(3); }
  return fn();
}
function json(v) { return JSON.parse(JSON.stringify(v)); }

async function playGame(world, { rounds, mixed }) {
  const { run } = world;
  try { run('QLearner.reset()'); } catch (e) {}
  run('initGame(false)');
  run(`AI_THINK_MIN=0.0001; AI_THINK_MAX=0.0002; totalRounds=${rounds};`);
  run("players.forEach(function(p){ p.isAI=true; p.isHuman=false; p.isExternal=false; });");
  if (mixed) run("players.forEach(function(p,i){ p.aiDifficulty = (i===0 ? 'hard' : 'medium'); });");
  else run("players.forEach(function(p){ p.aiDifficulty='hard'; });");

  let guard = 0;
  while (run('gameActive') === true && run('round') <= rounds && guard < rounds * 8) {
    guard++;
    const ids = json(run("players.filter(function(p){ return !p.bankrupt; }).map(function(p){ return p.id; })"));
    let okAll = true;
    for (const id of ids) {
      run(`startDecision(${id})`);
      await sleep(3);
      const ok = await waitUntil(() =>
        run(`playerDecisionStatus[${id}]`) === 'done' ||
        run('decisionState') === 'all_done' ||
        run('gameActive') === false, 800);
      if (!ok) { okAll = false; break; }
    }
    if (!okAll || run('gameActive') === false) break;
    await run('closeMarket()');
    await sleep(1);
  }
  return json(run('players.map(function(p){ return p.totalAssets(); })'));
}

function mean(a) { return a.reduce((x, y) => x + y, 0) / Math.max(1, a.length); }
function median(a) { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

const model = JSON.parse(readFileSync(resolve(web, 'public/ai-model.json'), 'utf8'));
console.log(`[eval] 组合权重模型 · games=${GAMES} rounds=${ROUNDS}`);
const mirror = [], mixed = [];
const t0 = Date.now();
for (let g = 0; g < GAMES; g++) {
  const seed = BASE_SEED + g * 97;
  const nnWorld = createWorld({ loadModel: true, model, seed });
  const ruleWorld = createWorld({ loadModel: false, model: null, seed });
  const nn = await playGame(nnWorld, { rounds: ROUNDS, mixed: false });
  const rule = await playGame(ruleWorld, { rounds: ROUNDS, mixed: false });
  mirror.push({ nn: mean(nn), rule: mean(rule) });

  const mixWorld = createWorld({ loadModel: true, model, seed });
  const mix = await playGame(mixWorld, { rounds: ROUNDS, mixed: true });
  const others = mix.slice(1);
  const avgOther = mean(others);
  const excess = (mix[0] - avgOther) / Math.max(avgOther * 0.25, 800);
  const rank = 1 + others.filter(v => v > mix[0]).length;
  mixed.push({ nn: mix[0], avgOther, excess, rank });

  if ((g + 1) % 5 === 0) {
    console.log(`[eval] ${g + 1}/${GAMES} · ${((Date.now() - t0) / 1000).toFixed(0)}s · 镜像NN中位=${median(mirror.map(x => x.nn)).toFixed(0)} 规则中位=${median(mirror.map(x => x.rule)).toFixed(0)} · 混合排名均值=${mean(mixed.map(x => x.rank)).toFixed(2)}`);
  }
}

const nnAvg = mean(mirror.map(x => x.nn));
const ruleAvg = mean(mirror.map(x => x.rule));
console.log('\n===== 镜像对局（同种子，全桌同策略）=====');
console.log(`平均：NN ${nnAvg.toFixed(0)} vs 规则 ${ruleAvg.toFixed(0)} · 中位：NN ${median(mirror.map(x => x.nn)).toFixed(0)} vs 规则 ${median(mirror.map(x => x.rule)).toFixed(0)}`);
console.log(`NN 更高的局数：${mirror.filter(x => x.nn > x.rule).length}/${GAMES}`);

console.log('\n===== 混合桌（1 NN vs 3 规则中 AI）=====');
console.log(`平均：NN ${mean(mixed.map(x => x.nn)).toFixed(0)} vs 同桌均值 ${mean(mixed.map(x => x.avgOther)).toFixed(0)} · 中位：NN ${median(mixed.map(x => x.nn)).toFixed(0)} vs ${median(mixed.map(x => x.avgOther)).toFixed(0)}`);
console.log(`超额中位：${(median(mixed.map(x => x.excess)) * 100).toFixed(1)}% · 排名均值 ${mean(mixed.map(x => x.rank)).toFixed(2)}/4 · 第 1 名 ${mixed.filter(x => x.rank === 1).length}/${GAMES}`);
const rankDist = {};
for (const x of mixed) rankDist[x.rank] = (rankDist[x.rank] || 0) + 1;
console.log(`排名分布：${JSON.stringify(rankDist)} · 用时 ${((Date.now() - t0) / 1000).toFixed(0)}s`);
