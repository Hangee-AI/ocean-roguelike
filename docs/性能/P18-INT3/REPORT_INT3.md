# P18-INT3 集成分支交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`P18-INT2.bundle` → `p18/integration2` @ `f7cefb4`
- 集成分支：`p18/integration3`
- 交付目录：`/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-INT3/`
- 本报告与证据同步存档：`docs/性能/P18-INT3/`
- 交付方式：共享盘 bundle（远端 push 未重试，不写入 token）

## 0. 一句话结论

剩余 6 条线（E2/E2R、A7、B5、B6R2、C2、D6）已按依赖顺序全部合入 `p18/integration3`，**build-gate / check:text / check:pack / p18_gate 全绿**；`648` 全量 **648/648、0 错误**，但胜率偏离目标区间（有道具 **84.3%** / 无道具 **70.1%**，依赖差 14.2pp）。原因：**B6R2 是在未含 INT2 内容的 B6R 基线上校准的**，叠到 INT2 的 A4/C1/B1/C4/A6/B2R 后再叠加 B5/A7 配置，出现“回撤过头”。本线按边界未擅自改平衡，只报数值与归因。

## 1. 合流结果（按依赖顺序）

| # | 分支 | 分支头 | 合并提交 | 冲突文件 | 合后即时门禁 |
|---|---|---|---|---|---|
| 1 | E2/E2R 美术与敌方危险区语言 | `e85e4c1` | `c979e58` | `js/biomeBoss.js`、`js/fauna.js`、`js/fish.js`、`js/game.js`、`js/menu.js`、`js/seabed.js`、`js/seagl.js`、`js/ship.js`、`js/weapons.js` | build-gate PASS（108/278） |
| 2 | A7 三层终局 | `9ac7ad0` | `4338557` | `js/longline.js`、`js/result.js` | build-gate PASS |
| 3 | B5 熟练度/潮汐/46 成就 | `8ae6770` | `9349d1c` | `js/achievements.js`、`js/archive.js`、`js/contracts.js`、`js/fish.js`、`js/game.js`、`js/longline.js`、`js/menu.js`、`tools/regress/run.py` | build-gate PASS |
| 4 | B6R2 流派平衡 | `9abc815` | `b1b13a0` | `js/config.js` | build-gate PASS |
| 5 | C2 音频系统扩容 | `39a10ad` | `71be3fc` | `js/audio.js`、`js/game.js`、`js/menu.js`、`js/settings.js`、`tools/regress/run.py` | build-gate PASS |
| 6 | D6 商店页与短视频素材 | `f66a8a9` | `bd0fe66` | 无（纯 docs） | build-gate PASS |

### 关键冲突/接线处理（逐项确认）

1. **E2/E2R × 现有系统**：保留 INT2 新增内容（B4 三类新敌人、C1 战斗反馈 import、A4 分支武器外观），同时采用 E2/E2R 的「暗潮绘本」色板与危险区语言。`biomeBoss._drawTelegraph` 按 B1 的扩展招式（`glacierSurge/pyreCross/fireWall/maelstrom/tideVolley`）重写，统一走 `dangerPath/dangerDisc`（红虚线+45°斜纹+呼吸+安全内圈/进度圈）；`_drawBody` 5 Boss 剪影保留 E2R 版本；`_renderLandmarks` 地标让位保留。
2. **A7 × B1**：`hudExtra` 同时保留海王试炼/每日潮汐行与三层终局倒计时；`result.js` 顶部卡片保留 B1 模式卡与 A7 终局卡，结算按钮合并为「终局下潜（3 列）/再闯/回港」；`_onPendingReady/_finishRun/_settleRun` 保留第 2/3 层独立落库与 B1 结算。
3. **A6 契约 × B5 深海契约（同名 `js/contracts.js`）**：合并为同一模块导出 `Contracts/ContractGame`（A6 潮汐契约）与 `ContractBoard`（B5 深海契约）；**A6 实例改挂 `this.tideContracts`**，`this.contracts` 留给 B5 契约台与 B5 回归断言；`game.update/render` 分别驱动两者，避免互相覆盖。
4. **B5 × 现有**：`archive` 扩展字段向后兼容（v2 不变）；`achievements` 合并 endgame 3 条与世界档 2 条；`menu` 成就页用 B5 分页（46 条）并保留 endgame 记录摘要；设置面板新增 B5/C2 行后重算布局。
5. **C2 × C1/E5**：`audio.js` 合并 C1 的 `HIT_VOICES`（保留 17 键 superset）与 C2 的 `_playHit/_playKill`；保留 C1 新增音效 case（`net/depthDrop/depthBoom/oil`）；升级面板暂停已有 A1/INT2 块，**删除 C2 重复块**；`settings.js/menu.js` 合并音量档位/主题行与 C1 反馈开关。
6. **门禁适配（不改玩法逻辑）**：设置面板行数因 C2 音量/主题从 11→14，`regress` 的 E5 行数断言更新为 14；设置行命中改为「行内最近中心」修复 14 行压缩后 44px 热区互相重叠导致点错行；音频 30 秒真实浏览器用例墙钟上限 38→75s（软件渲染下防误杀；仍要求局内时间 ≥30s）。

## 2. 门禁结果（集成后）

| 门禁 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**：108 文件 / 278 import / 缺失 0 | `evidence/build-gate.txt` |
| `node tools/check_text_values.mjs` | **PASS 33 / 失败 0** | `evidence/check-text.txt` |
| `node server/package-check.mjs` | **PASS**：266 文件 / 3.57 MB（上限 4.00） | `evidence/check-pack.txt` |
| `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt` |
| `python3 tools/regress/run.py` | **PASS 692 / FAIL 0**（EXIT=0；含 20 局混合、Monkey 660 点击、连续 10 局、C4/B5/音频 30s 等） | `evidence/regress-full.txt` |
| `python3 tools/sim/run_sim.py`（648） | **648/648，0 错误**；items 84.3% / noitems 70.1% / 依赖差 14.2pp | `results-int3-648.json` / `summary-int3-648.json` |

> 648 口径：81 种子 × 4 流派 × 有/无道具；HEAD `bd0fe66`，manifest 108 文件，指纹 `883895da…`；items 流派极差 8.7pp，noitems 11.1pp；首次自然升级 32.69/34.96s；首次进化 106.47/104.54s；单级面板 1.0 / 选择 2.0。

### 648 偏离说明（只报不调）

- 目标：items 89–93% / noitems 59–63% / 依赖差 ≤30pp。
- 实测：items **84.3%**（−5.7~−8.7pp）/ noitems **70.1%**（+7.1~+11.1pp）/ 依赖差 **14.2pp**（达标）。
- 归因：B6R2 的 648 校准基线是 `deliver/P18-B6R @ f45769e`（基于 `p18/integration @ 6bbb2e3`，不含 INT2 的 A4/C1/B1/C4/A6/B2R 以及本轮的 B5/A7）。合入 INT2 后 B6R/B6R2 的难度回调叠加了 B5 的船型熟练度/潮汐档配置（默认 Lv1/平潮仍有规则字段参与）与 E2R/A7 等，形成过度回撤。按「不改 B6R2 平衡」边界未做调参，交 owner 决定是否另开平衡线。

## 3. 遗留与未验证

- 远端 GitHub push 未重试（按约定，bundle 交付）。
- 无 `douyinide`：模拟器重编译/console 扫描按口径 SKIPPED。
- 648 结果偏离目标区间（见上）；B6R2 数值需要 owner 决定是否在新基线上重校。
- C3（新手/界面可读性与无障碍 2.0）另见 `deliver/P18-C3` 报告，基于本分支头。

## 4. Bundle

- `P18-INT3.bundle`：包含 `refs/heads/p18/integration3`（含本轮 6 条线全部合并与门禁适配）。
- 恢复：`git fetch P18-INT3.bundle 'refs/heads/*:refs/heads/*'` → `git checkout p18/integration3`。
