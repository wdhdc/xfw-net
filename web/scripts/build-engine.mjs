// 生成 engine.bundle.js：把原项目的引擎层（无 UI / 无联机 / 无场外AI）按顺序拼接，
// 再追加神经网络 AI 与 React 桥接层。经典脚本，挂到全局作用域。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const repoRoot = resolve(root, '..');

// 引擎文件（相对仓库根目录），顺序很重要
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

const bridgeFiles = [
  'src/game/neural-ai.js',   // 神经网络策略 + 覆盖 makeAIDecision(hard)
  'src/game/engine-bridge.js' // UI 钩子 + 对外 API + 隐藏 DOM 桩
];

function read(p) {
  return readFileSync(resolve(root, p), 'utf8');
}

const header = [
  '/*',
  ' * 小富翁股票投资游戏 · 引擎 bundle（自动生成，勿手改）',
  ' * 由 scripts/build-engine.mjs 生成，来源为原项目 src/ 引擎层。',
  ' */',
  '"use strict";',
  ''
].join('\n');

const parts = [];
for (const f of engineFiles) {
  parts.push(`/* ===== ${f} ===== */\n` + readFileSync(resolve(repoRoot, f), 'utf8'));
}
for (const f of bridgeFiles) {
  parts.push(`/* ===== ${f} ===== */\n` + read(f));
}

const out = header + parts.join('\n\n');

const outDir = resolve(root, 'public');
mkdirSync(outDir, { recursive: true });
const outFile = resolve(outDir, 'engine.bundle.js');
writeFileSync(outFile, out);
console.log(`[build-engine] 生成 ${outFile} (${(out.length / 1024).toFixed(1)} KB)`);
