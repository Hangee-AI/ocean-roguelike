# P18-INT3 集成分支交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（远端 401，全程走共享盘 bundle，未把 token 写入任何文件）
- 基线：`/trae/shared/agv2_61d84177bf03fe6348c895adf254f045a8a97687/P18-INT2/P18-INT2.bundle` → `p18/integration2` @ `f7cefb4`；切出 `p18/integration3`
- 合并顺序：**E2R `e85e4c1` → B5 `8ae6770` → A7 `9161f0e` → B6R `f45769e`（只取 diff，cherry-pick `6bbb2e3..f45769e`）**
- 交付目录：`/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-INT3/`
- 仓内同文：`docs/性能/P18-INT3/REPORT_INT3.md`、`docs/性能/P18-INT3/CONFLICTS3.md`

## 0. 一句话结论

四条线已按指定顺序全部合入 `p18/integration3`，逐条合后即时 `build-gate --skip-sim` 均 PASS，无跳过项、无返工项。合后补齐两处隐藏接线冲突：`ContractBoard` 属性名覆盖 A6 `Contracts`（`49c6f3b`）、A7 终局与 B1 的 `_resultStats` 同名覆盖（`56add9a`）。全量门禁：`build-gate` PASS、`check:text 33/0`、`check:pack` PASS（266 文件 / 3.54 MB）、`p18_gate` **PASS 22 / FAIL 0 / BLOCKED 0**、三视口探针 **51/51 检查 + 4/4 接线 PASS**（含新模式与终局三层真实点击）、`test:regress` **PASS 650 / 0**。648 复跑 **648/648、0 错误**：items **88.0%**（目标 89–93）、noitems **67.0%**（目标 59–63）、依赖差 **21.0pp**（≤30）、首进化 **106.02 / 103.34s**（80–110s）；已定位漂移来自 B6R 校准基线与 INT2 基线不一致，**未自行再调数值**。

## 1. 合流结果（按指定顺序）

| # | 分支 | 分支头 | 集成提交 | 冲突文件 | 合后即时门禁 |
|---|---|---|---|---|---|
| 1 | E2R 危险区/剪影/地标/图鉴 | `e85e4c1` | `9a0a895` | `js/biomeBoss.js`、`js/fauna.js`、`js/fish.js`、`js/game.js`、`js/menu.js`、`js/seabed.js`、`js/seagl.js`、`js/ship.js`、`js/weapons.js`；还原 `.gitignore` | `build-gate --skip-sim` PASS（105 文件 / 267 import） |
| 2 | B5 熟练度/潮汐/成就/下一步 | `8ae6770` | `6a11ed5` | `js/contracts.js`（add/add）、`js/fish.js`、`js/game.js`、`js/longline.js`、`js/menu.js`、`tools/regress/run.py` | `build-gate --skip-sim` PASS（107 文件 / 275 import） |
| 3 | A7 三层终局 | `9161f0e` | `af8e752` | `js/achievements.js`、`js/archive.js`、`js/longline.js`、`js/menu.js`、`js/result.js` | `build-gate --skip-sim` PASS（108 文件 / 278 import） |
| 4 | B6R 难度校准 | `f45769e`（基于 `6bbb2e3`） | `98d6ec6` + `4f8b2b2` + `ad63edf` | `js/config.js`（`waveEvery` 与 B4 新道具相邻） | `build-gate --skip-sim` PASS（108 文件 / 278 import） |
| — | 合后接线 | — | `49c6f3b`、`56add9a` | 属性名/方法名冲突 | 见 §2 / `CONFLICTS3.md` |

冲突逐文件说明见 [CONFLICTS3.md](CONFLICTS3.md)。B6R 采用 cherry-pick 只取其 diff，未回退 INT2 的 `js/config.js`（B4 新道具）、`js/content.js`、`js/game.js` 等文件。

## 2. 合后接线补齐（合完才看得见，逐条确认）

| 接线 | 处理 | 验证 |
|---|---|---|
| B5 `ContractBoard` × A6 `Contracts` | 两套类都在 `js/contracts.js`；B5 实例属性由 `this.contracts` 改名 `this.contractBoard`（`game.js`/`longline.js`/B5 回归用例），A6 `ContractGame.this.contracts` 保持原语义 | `p18_gate` 契约入口 PASS；三视口探针 A6 契约卡接受/拒绝 PASS；B5 回归用例通过 |
| A7 终局 × B1 `_resultStats` | 合并同名重载：保留 B1 海王试炼/每日潮汐字段，并在尾部挂 A7 `s.endgame` 视图 | 三视口探针：第一层结算出现「深渊续行」、第二层出现「海眼挑战」、第三层独立记录（9/9 PASS） |
| B5 `ContractBoard` 属性名 | `js/game.js` 4 处、`js/longline.js` 1 处、`tools/regress/run.py` 2 处同步改名；`_llRun.contracts` 计数字段不改 | 648 平潮路径不启用（`_makeContracts` 需世界图+潮位），无漂移 |
| E2R 蓝图船贴图 | `CONFIG.ships` 中 `ship_icebreaker/ship_fisher` 的 `art` 指向 E2R 新增 `shipIcebreakerHull/shipFisherHull` | `build-gate`/`check:pack` PASS，资产均在包内 |
| E2R `.gitignore` 误删 | E2 提交删除 `.gitignore`，合并时还原 HEAD `.gitignore` | `git status` 无该删除 |

## 3. 全量门禁（`p18/integration3`）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 108 文件；模块图 108 文件 / 278 条本地 import，缺失 0；模拟器重编译/console 扫描按 CI 口径 SKIPPED | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS**：33 项，失败 0 | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：266 文件 / 3.54 MB（上限 4.00 MB；docs/tools/server 已排除） | `evidence/check-pack.txt` |
| P18 新内容门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0** | `evidence/regress-full.txt` |
| 648 全量 | `python3 tools/sim/run_sim.py --tag int3-648-final --out docs/性能/P18-INT3/results-int3-648.json --workers 4` | **648/648，0 错误** | `results-int3-648.json` / `summary-int3-648.json` / `REPORT-648-int3.md` |
| 三视口入口实测 | `python3 docs/性能/P18-INT3/probes/int3_probe.py` | **PASS 51/51 检查 + 4/4 接线**（320×568 / 390×844 / 1280×720） | `evidence/int3-probe.json` + `evidence/shots/*.png` |

注：本环境无抖音开发者工具 `douyinide`，`build-gate` 的模拟器重编译/console 扫描为 SKIPPED（未伪造 PASS）；真实 AppID/真机帧率触控/真人双人仍为环境 BLOCKED。

## 4. 648 复跑结果与漂移定位（只报数值，不调参）

口径：81 种子 `sim1..sim81` × 4 流派（gunner/summon/control/newgear）× 有/无道具 = 648 局；headless `/opt/google/chrome/chrome`、960×540、4 workers、`Game.update(1/30)`；`errors=0`。

| 指标 | 目标 | 本批实测（INT3 items / noitems） | 基线 INT2（`f7cefb4`） | 合 B6R 前（`af8e752`+接线修正） |
|---|---|---|---|---|
| 胜率 | 89–93% / 59–63% | **88.0%（285/324） / 67.0%（217/324）** | 93.2% / 81.2% | 93.2% / 81.2% |
| 依赖差 | ≤30pp | **21.0pp** | 12.0pp | 12.0pp |
| 流派极差 | — | 8.6pp / 16.1pp | 6.2pp / 17.3pp | 6.2pp / 17.3pp |
| 首次自然升级（均值/中位） | 25–40s | 32.64 / 30.62s；35.13 / 34.08s | 27.91 / 28.26s；30.55 / 29.84s | 27.91 / 28.26s；30.55 / 29.84s |
| 首次进化均值（命中局） | 80–110s | **106.02s（258/324）；103.34s（227/324）** | 107.0s；101.7s | 107.0s；101.7s |
| 单级面板 / 选择次数 | 1 面板 / 2 选择 | 1.0 / 2.0；1.0 / 2.0 | 1.0 / 2.0 | 1.0 / 2.0 |
| 平均等级 / 时长 | — | 9.23 / 172.30s；8.71 / 157.91s | 9.73 / 176.48s；9.46 / 168.38s | — |
| 160s 前死亡占比 | — | 89.7%（35/39）；86.9%（93/107） | 72.7%；82.0% | — |
| 核心构筑（去重） | — | 500（items 273 / noitems 257） | 519（265 / 280） | 519 |
| 错误 | 0 | **0** | 0 | 0 |

### 4.1 漂移定位

为定位四条线各自的贡献，对「E2R + B5 + A7 合完、尚未合 B6R」的代码树（`af8e752` + 同样的 `49c6f3b` 属性名接线修正）复跑同口径全量 648（`evidence/summary-preB6R-648.json`）：

- **E2R / B5 / A7：0.0pp 漂移**——pre-B6R 实测 items **93.2%** / noitems **81.2%** / 依赖差 **12.0pp** / 首升级 27.91、30.55s / 首进化 107.0、101.7s，与 INT2 基线 `f7cefb4` 逐项完全一致。E2R 仅视觉/图鉴，B5 Lv1/平潮不参与普通局，A7 终局只在结算页主动点选后生效，均未改变普通局。
- **B6R：唯一改变数值的线**，且漂移来自「校准基线不一致」而非合错：B6R 报告的目标值（89.5% / 62.3% / 27.2pp）是在 `6bbb2e3`（P18-INT 基线，101 文件，不含 INT2 的 A4/C1/B4/B1/C4/B2R/A6 七条线）上校准的；把同一份 B6R diff 应用到 INT2 基线（`f7cefb4`，104 文件）后，得到本批 88.0% / 67.0% / 21.0pp。
- 因此：**四条合并线中 E2R/B5/A7 漂移 0；数值变化全部来自 B6R 的 diff；其落点超出目标区间的原因是其校准基线为旧 `6bbb2e3`、不是 `integration2`。** 按要求只定位并报告，**未修改任何数值**。

## 5. 320/390/1280 三档真实点击（新模式 + 终局三层）

探针用真实坐标点击（鼠标事件，非直接调状态），每档 17 项检查全部 PASS（51/51），接线专项 4/4 PASS：

| 入口 | 320×568 | 390×844 | 1280×720 | 关键断言 |
|---|---|---|---|---|
| 模式面板 | PASS | PASS | PASS | 含 `boss_rush` / `daily_tide`，7 行均在面板内 |
| 每日潮汐 | PASS | PASS | PASS | 真实点击模式行 → 起锚 → `scene=game / mode=daily_tide / seed=20261217 / boss.trial` |
| 海王试炼 | PASS | PASS | PASS | 出征整备 3 张卡在屏内真实点选，进入 Boss `trial=true`，6.2s 不叠 A2 开局补给 |
| 分支进化卡 | PASS | PASS | PASS | 船首弩原进化与分支进化同屏，点分支后 `ballista.evolved=true / variant='branch'` |
| 契约卡（A6） | PASS | PASS | PASS | 三视口卡面/接受/拒绝在屏内，真实点拒绝关闭且不扣项 |
| 终局第一层 → 深渊续行 | PASS | PASS | PASS | 结算页「深渊续行」按钮在屏内；真实点击后 `scene=game / _eg.layer=2` |
| 终局第二层 → 海眼挑战 | PASS | PASS | PASS | 第二层结算「海眼挑战」按钮在屏内；真实点击后 `scene=game / _eg.layer=3` |
| 终局第三层 | PASS | PASS | PASS | 第三层结算标题「海眼吞没/已平」、副标题含「独立记录」、无下一层按钮 |
| 页面健康 | PASS | PASS | PASS | 三视口 console/page/HTTP 错误均为 0 |

接线专项：A4 分支反馈 `3/3`、B3 预警在 E5 低画质/降特效下仍可见、A6 契约与 B2R 事件同帧契约优先且事件冻结、B1 模式不叠 A6 契约，全部 PASS（`evidence/int3-probe.json`）。

截图证据：`docs/性能/P18-INT3/evidence/shots/{modes,daily,bossrush_open,branch_cards,contract_card,endgame_l1,endgame_l2,endgame_l3}_{320x568,390x844,1280x720}.png`。

## 6. Bundle 与交付文件

- `P18-INT3.bundle`：包含 `p18/integration3` 与全部引用（基线 `p18/integration2`、`deliver/P18-E2R`、`deliver/P18-B5`、`deliver/P18-A7`、`deliver/P18-B6R` 及基线已含 `deliver/P18-A1/A2/A3/A4/A5/A6/B1/B2R/B3/B4/B6/C1/C4/D2/D3/D4/D5`）。
- `REPORT_INT3.md`（本文件）、`CONFLICTS3.md`、`results-int3-648.json`、`summary-int3-648.json`、`REPORT-648-int3.md`、`SHA256SUMS`。
- 残余未验证（非合流失败）：`douyinide` 模拟器重编译/console 扫描、真实 AppID/真机触控与录屏、真人双人；B6R 目标区间因基线不一致待 owner 拍板是否另行校准（本轮未改数值）。
