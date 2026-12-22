# 修改须知

> [!TIP]
> 当前线上版本是 v11.2，源码在 `web/`（React + Vite）。改完后执行 `cd web && npm run build`，构建产物会输出到根目录 `v11/`，GitHub Pages 直接托管 `v11/`。
>
> 根目录的 `src/`、`assets/` 等是 v10 原生版本引擎/页面，`web/scripts/build-engine.mjs` 仍会按顺序拼接其中的引擎文件，请保持模块加载顺序与原有编号。
>
> 请添加相应注释，方便维护。
>
> 同时更新 Android 版本的内容。
>
> 尽量不使用环境弹窗、输入框等。

## 细节内容

### 关于规则增加

- 请**随时更新 `README`、规则、外接 AI 相关内容**，并同步信息。

### 关于 UI

- 保持 UI 统一。v11.2 界面按 Apple Design 基础规范整理：使用 `web/src/styles/app.css` 的语义 token（系统字体、分组卡片、单一蓝色强调、自动跟随系统明暗），不要改回深色纸墨或手动明暗开关；品牌图标与 favicon 共用 `web/public/favicon.svg`。

### 关于 JS

- 请勿只使用控制台报错。
- 遇到输入错误返回时要弹窗提示，避免用户不知道以为卡了。
- 添加加载页面。

### 关于神经网络 AI

- 推理实现在 `web/src/game/neural-ai.js`，模型权重在 `web/public/ai-model.json`（构建时复制到 `v11/ai-model.json`）。
- 所有难度共用模型；`DIFF_PLAN` 控制 easy/medium/hard 的温度、噪声与融合比例；`planForPlayer` 一次产出目标仓位、现金比例和选股评分，`makeAIDecision` 统一使用。
- 训练：`cd web && npm run train`；评估：`npm run eval`。改 `neural-ai.js` 的特征工程或网络结构后需同步重训并更新模型文件。
