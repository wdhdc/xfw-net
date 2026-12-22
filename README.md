# 小富翁股票投资游戏

原生引擎 + React 界面的股票投资模拟游戏，当前版本 **v11.2**。

在线游玩：<https://wdhdc.github.io/xfw-net/>（入口页会跳转到 `v11/`）。

## v11.2 的主要变化

- **恢复帮助入口**：顶部导航重新加入「帮助」按钮，弹层列出目标、每轮流程、股票与黑马、预测、自建股、彩票、评级、掠夺封股、破产救助、联机与神经网络 AI 规则。
- **修复手机端决策面板**：交易行的最小宽度不再把玩家区域撑出屏幕，「完成决策」与「取消」按钮在 390px 窄屏下完整可见；股票交易行在手机端改为两行布局，自建股行自动换行。
- **统一 SVG 图标**：新增 `web/public/favicon.svg`（蓝色圆角底 + 白色上涨曲线箭头），同时作为页面 favicon 与顶部品牌图标，移除旧的 `favicon.ico` 奖杯图标。

## v11.1 的主要变化

- **界面改为 React + Apple Design 风格**：按 `dickwu/apple-design-skill` 的规范整理为系统字体、分组卡片、语义色与自动明暗外观，源码在 `web/`，Vite 构建产物输出到仓库根目录的 `v11/`，GitHub Pages 直接托管。
- **所有难度的场内 AI 都改用神经网络**：`web/src/game/neural-ai.js` 是一个 34 → 48 → 24 → 5 的小型全连接网络（tanh 隐层 + softmax 输出），根据市场情绪、轮次、现金/仓位、排名、个股评分/近期涨跌/波动/资金流、自建股和黑马状态，输出 A/B/C/D 与现金的目标配置权重和选股评分。简单 / 普通 / 困难共用同一个模型，通过输出温度、噪声和与规则执行层的融合比例（58% / 78% / 90%）区分强度；规则引擎只负责止损、止盈、再平衡等执行细节。模型文件读不到时自动退回规则策略。
- **移除场外 AI（外接大模型）**，保留版本公告；界面自动跟随系统明暗外观，不再提供应用内主题开关。
- **P2P 联机**：保留并重写为 React 版联机层，支持同机多标签页（BroadcastChannel）和跨设备（PeerJS）。

## 运行

> 浏览器对 `file://` 有脚本限制，请通过本地 HTTP 服务访问。

```bash
# 开发（热更新）
cd web
npm install
npm run dev

# 构建：生成 v11/ 目录（engine.bundle.js、ai-model.json、assets 等）
npm run build
```

根目录 `index.html` 只负责跳转到 `v11/`；旧的 v10.2 原生页面仍保留在根目录（`classic.html`、`game_local.html`、`game_connect_*.html`、`old_edition.html`）以便对照。

## 目录结构

```text
/
├── index.html                  # v11 入口，跳转到 v11/
├── v11/                        # v11 构建产物（GitHub Pages 实际托管目录）
├── web/                        # v11 源码（React + Vite + 神经网络）
│   ├── src/
│   │   ├── game/neural-ai.js   # 神经网络推理 + 训练用反向传播
│   │   ├── game/engine-bridge.js
│   │   ├── game/ai-model.json  # 模型权重备份
│   │   ├── net/                # 联机传输、协议、会话
│   │   ├── styles/             # Apple 风格设计 token 与组件样式
│   │   └── components/         # 首页、设置、对局、大厅等界面
│   ├── scripts/
│   │   ├── build-engine.mjs    # 拼接原生引擎 + 神经 AI + 桥接层
│   │   ├── train-alloc.mjs     # 监督训练（模仿困难规则 AI 的仓位配置）
│   │   ├── eval-alloc.mjs      # 镜像对局 / 混合桌评估
│   │   └── net-session.test.mjs
│   └── public/                 # ai-model.json、favicon.svg（engine.bundle.js 构建生成）
├── src/                        # 原生游戏引擎（core / modules / ai / ui / net …）
├── assets/                     # 旧版 v10 样式与 Chart.js
└── classic.html 等             # 旧版 v10 页面
```

## 神经网络 AI

- 输入特征（34 维）：市场情绪、轮次进度、现金、股票+自建股仓位、相对最大资产、排名、四只股票的评分/近期涨跌/波动/资金流/持仓占比/价格、自建股数量与仓位、黑马状态、现金占比。
- 输出：A/B/C/D/现金五类权重；现金限制在 5%~60%，单只股票上限 55%，按目标权重再平衡持仓。
- 难度：三档都走同一个网络。简单为 `temperature=1.55 / noise=0.55 / blend=0.58`，普通为 `1.15 / 0.18 / 0.78`，困难为 `0.95 / 0 / 0.90`（`DIFF_PLAN` 定义在 `neural-ai.js`），随机难度逐局从三档中分配。
- 训练：`web/scripts/train-alloc.mjs` 让困难规则 AI 对局 80 局 × 30 轮，采集状态→目标仓位样本，用带 softmax 的交叉熵反向传播训练，按留出集损失保存最佳权重到 `web/public/ai-model.json` 和 `web/src/game/ai-model.json`。
- 评估：`web/scripts/eval-alloc.mjs` 用相同随机种子对比神经网络 AI 与纯规则 AI（镜像对局与 1 NN vs 3 规则混合桌）。

```bash
cd web
npm run train
npm run eval
node scripts/net-session.test.mjs
```

## 联机说明

- 同机模式：同一浏览器、同源的两个标签页通过 BroadcastChannel 通信，不依赖网络。
- 跨设备模式：PeerJS（npm 打包 `peerjs@1.5.4`）通过公共信令服务器建立 WebRTC 数据通道；连不上时界面会提示并提供同机模式说明。
- 房主端运行完整引擎并广播 `state_sync`，玩家端只发送操作并渲染快照；断线/刷新后按 playerId 尝试回到原座位。

## 版本历史

- v11.2：恢复「帮助」弹层；修复手机端「完成决策」与交易面板溢出；品牌图标与 favicon 改用统一 SVG。
- v11.1：按 `apple-design-skill` 重新设计界面（系统字体、分组卡片、自动明暗、移除 MDUI 运行时）；所有难度的场内 AI 统一由神经网络驱动（简单/普通/困难按噪声与融合比例区分）；移除手动明暗开关。
- v11.0：React 重写界面；场内困难 AI 改为神经网络（34-48-24-5 MLP，监督模仿困难规则配置，75% 融合）；移除场外 AI；新增公告、明暗主题、联机大厅。
- v10.2：设置记忆；AI 大改造（Q 表学会创建/投资自建股、模仿领先者）；调动 AI 投资他人自建股热情。
- v10.1：自建股规则重做；输入校验；Chart.js 本地化；Capacitor Android App。
- v10.0：P2P 联机（房间号、广场、聊天、房主权限、状态同步、断线检测）；拆分单机/联机页面。
- v9.3：掠夺模式封股票跑路；AI 撤资保命；补全存档/读档/预测拦截。
- v9.2：修复预测押金回滚；历史记录、展开图表、预测撤销。
- v9.1：统一破产检测、破产救助金、模块化目录。

游戏内行情、公司、彩票均为虚构，不构成投资建议。
