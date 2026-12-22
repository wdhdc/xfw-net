# 修改须知

> [!TIP]
> 当前线上版本是 v11.0，源码在 `web/`（React + Vite）。改完后执行 `cd web && npm run build`，构建产物会输出到根目录 `v11/`，GitHub Pages 直接托管 `v11/`。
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

- 保持 UI 统一。v11 界面使用 `web/src/styles/app.css` 的 token 与组件（细线、单一琥珀色、思源宋体标题、等宽数字），不要重做单机页面视觉。

### 关于 JS

- 请勿只使用控制台报错。
- 遇到输入错误返回时要弹窗提示，避免用户不知道以为卡了。
- 添加加载页面。

### 关于神经网络 AI

- 推理实现在 `web/src/game/neural-ai.js`，模型权重在 `web/public/ai-model.json`（构建时复制到 `v11/ai-model.json`）。
- 训练：`cd web && npm run train`；评估：`npm run eval`。改 `neural-ai.js` 的特征工程或网络结构后需同步重训并更新模型文件。
