# 648 复跑对比（P21-04-CODE 契约接入 + 潮涌阈值实验）

## 口径

- 模拟器：`p18-d2-sim-1`，81 种子 × 4 流派 × 2 臂 = 648 局，0 错误。
- 基线：CAL 发布值 `docs/review/p21/cal/648-final-summary.json`（90.1% / 63.0% / 27.1pp / 65.02s）。
- 本分支最终树：`docs/review/p21/04code/results-648.json` / `summary-648.json` / `648-final-run.log`；manifest `aa93e44bc12051c8496f3039b0ec5f8449b85abeb1a7cab1bb698f5a9cffb958`（127 文件）。
- 潮涌阈值 10 实验：`docs/review/p21/04code/648-threshold10-summary.json` / `648-threshold10-run.log`（同树仅 `CONFIG.surge.threshold` 9→10，manifest `b698b8a6119019332602697446209fb35a82d28d453f1c51b4773d35427686fc`）。
- 说明：最终 648 跑完后，后续仅调整了 `js/contracts.js` 的契约图鉴解锁写入（`_unlockCodex` 先 reload 再 save，修复双开合并）与 `tools/regress/run.py` 用例；648 无头驱动只 import `js/game.js` 的 `Game`，不触达 `js/contracts.js`，因此不改变 648 结果。

## 对比表

| 指标 | CAL 发布基线（阈值 9） | 本分支最终（阈值 9） | 差值 | 阈值 10 实验 | 阈值 10 相对 CAL |
|---|---:|---:|---:|---:|---:|
| items 胜率（目标 89–93%） | 90.1%（292/324） | **90.1%（292/324）** | 0 | 86.4%（280/324） | **-3.7pp（破窗）** |
| noitems 胜率（目标 59–63%） | 63.0%（204/324） | **63.0%（204/324）** | 0 | 58.6%（190/324） | **-4.4pp（破窗）** |
| 依赖差（≤30pp） | 27.1pp | **27.1pp** | 0 | 27.8pp | +0.7pp |
| items 流派极差 | 3.7pp | 3.7pp | 0 | 4.9pp | +1.2pp |
| noitems 流派极差 | 8.6pp | 8.6pp | 0 | 19.7pp | +11.1pp |
| 首进化中位 items | 65.02s | 65.02s | 0 | 65.02s | 0 |
| 首进化中位 noitems | 65.02s | 65.02s | 0 | 65.02s | 0 |
| 648 错误 | 0 | 0 | 0 | 0 | 0 |

## 结论（待 parent 拍板）

1. **契约接入不扰动 648**：最终树在阈值保持 9 时，648 与 CAL 发布值逐项一致（90.1 / 63.0 / 27.1pp / 3.7 / 8.6pp / 65.02 / 65.02s，0 错误）。
2. **仅把潮涌阈值改回 10 会打破 CAL 区间**：实测 items 86.4%（低于 89%）、noitems 58.6%（低于 59%），且 noitems 流派极差扩大到 19.7pp（首进化 65.02s 与依赖差 27.8pp 仍在要求内）。按任务纪律未自行补偿其他数值，当前分支保留 `CONFIG.surge.threshold = 9`，等待 parent 决定：接受阈值 10 并重新校准，或维持 9。
