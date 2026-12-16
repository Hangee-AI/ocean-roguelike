# P18-INT4 集成分支交付报告（B6R2 合入 `p18/integration3`）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（全程走共享盘 bundle，未把 token 写入任何文件）
- 基线：`/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-INT3/P18-INT3.bundle` → `p18/integration3` @ `a5b8737`；切出 `p18/integration4`
- 合入：`deliver/P18-B6R2` @ `9abc815`（bundle `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R2/P18-B6R2.bundle`，含 `deliver/P18-B6R @ f45769e` 与 `p18/integration @ e056ca2`）
- 集成提交：`baf77a6`（`git cherry-pick -x 9abc815`，只取 B6R2 diff；无冲突、无返工、无接线补齐）
- 交付目录：`/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-INT4/`
- 仓内同文：`docs/性能/P18-INT4/REPORT_INT4.md`、`docs/性能/P18-INT4/CONFLICTS4.md`

## 0. 一句话结论

B6R2 已干净合入 `p18/integration4`，五道门禁与干净 clone 复跑全 PASS（build-gate PASS 108/278、check:text 33/0、check:pack PASS 266 文件/3.54MB、p18_gate 22/0/0、regress 650/0、三视口探针 51/51）。**648 未落窗且偏差 >3pp：items 84.3%（目标 89–93，低于下界 4.7pp）、noitems 70.1%（目标 59–63，高于上界 7.1pp）**；依赖差 14.2pp、流派极差 11.1pp（items 8.7pp）达标。按要求**未自行调整任何数值**，标记：**需 B6R2 owner 在 integration3 基线上重校准**，并随交付附全量 648 数据。

## 1. 合并前先写下的假设（本次先立后验）

- B6R2 是在旧基线 `6bbb2e3` 上、以 `deliver/P18-B6R @ f45769e` 为父校准的（目标 90.4/62.7/27.7pp/9.9pp），其校准代码树（B6R 后 101 文件）**不含** INT2 的 7 条线（A4/C1/B4/B1/C4/B2R/A6）以及 E2R/B5/A7。
- INT3 已定位：同一份 B6R diff 落到 `integration2/3` 基线（108 文件）后，有道具从旧基线的 96.6%→89.5% 变为 93.2%→88.0%，无道具从 82.1%→62.3% 变为 81.2%→67.0%。
- 因此预期 B6R2 的校准增量在 `integration3` 上会二次漂移；先假设「若偏差超窗，根因是校准基线与 integration3 不一致，需 owner 在 integration3 上重校准」，不自行改数值。

## 2. 合流结果

| # | 线 | 分支头 | 集成提交 | 冲突文件 | 合后门禁 |
|---|---|---|---|---|---|
| 1 | B6R2 流派校准 | `9abc815`（父 `f45769e`） | `baf77a6`（cherry-pick `-x 9abc815`） | 无（代码仅 `js/config.js` 8 组配置 + `js/menu.js` 1 处文案；另带 `docs/性能/P18-B6R2/**`） | `build-gate --skip-sim` PASS（108 文件 / 278 import） |

- `integration3` 已合入的 B6R 数值全部保留（`shark.damage=16`、`earlyMagnetBonus=40`、`puffer.damage=11`、`waveEvery=16`、`earlyLevelMul`、开局鱼群 8 条），B6R2 未回退 B6R/INT2 任何内容。
- 无合后接线补齐项。逐文件说明见 [CONFLICTS4.md](CONFLICTS4.md)。

## 3. 全量门禁（`p18/integration4` @ `baf77a6`）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 108 文件；模块图 108 文件 / 278 条本地 import，缺失 0 | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS**：33 项，失败 0 | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：266 文件 / 3.54 MB（上限 4.00 MB） | `evidence/check-pack.txt` |
| P18 新内容门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0** | `evidence/regress-full.txt` |
| 648 全量 | `python3 tools/sim/run_sim.py --tag int4-648 --out docs/性能/P18-INT4/results-int4-648.json --workers 4` | **648/648，0 错误**（254.8s，联合指纹 `2d95e261…970c3`，108 文件） | `results-int4-648.json` / `summary-int4-648.json` / `REPORT-648-int4.md` |
| 三视口入口实测 | `python3 docs/性能/P18-INT4/probes/int4_probe.py` | **PASS 51/51 检查（17×3 视口）+ 4/4 接线** | `evidence/int4-probe.json` + `evidence/shots/*.png` |

注：本环境无抖音开发者工具 `douyinide`，`build-gate` 的模拟器重编译/console 扫描为 SKIPPED（未伪造 PASS）；真实 AppID/真机帧率触控/真人双人仍为环境 BLOCKED。

### 3.1 干净 clone 复跑

在 `git clone --branch p18/integration4 /workspace/ocean-roguelike /workspace/clean-int4`（`c9b3e62`，代码与 `baf77a6` 相同，联合指纹 `2d95e261…970c3` / 108 文件）重跑全部门禁，结果与本仓逐项一致：build-gate PASS（108 文件 / 278 import）、check:text 33/0、check:pack PASS（266 文件 / 3.54 MB）、p18_gate 22/0/0、test:regress **650/0**、三视口探针 **51/51 + 4/4**、648 **648/648 / 0 错误**（逐局与首跑 0 差异，见 §7）。

## 4. 648 全量结果（四窗口判定）

口径：81 种子 `sim1..sim81` × 4 流派（gunner/summon/control/newgear）× 有/无道具 = 648 局；headless `/opt/google/chrome/chrome`、960×540、4 workers、`Game.update(1/30)`；`errors=0`。

| 指标 | 目标 | 本批 items | 本批 noitems | 判定 |
|---|---:|---:|---:|---|
| 胜率 | 89–93% / 59–63% | **84.3%（273/324）** | **70.1%（227/324）** | **FAIL**：items 低于下界 4.7pp；noitems 高于上界 7.1pp |
| 依赖差 | ≤30pp | **14.2pp** | — | PASS |
| 流派极差 | ≤15pp | **8.7pp**（gunner 80.2 / summon 80.2 / control 88.9 / newgear 87.7） | **11.1pp**（gunner 64.2 / summon 75.3 / control 69.1 / newgear 71.6） | PASS |
| 首次自然升级（均值/中位） | 25–40s | 32.69 / 30.72s | 34.96 / 33.92s | PASS |
| 首次进化均值（命中局） | 80–110s | 106.47 / 101.8s（263/324） | 104.54 / 101.23s（233/324） | PASS |
| 单级面板 / 选择次数 | 1 面板 / 2 选择 | 1.0 / 2.0 | 1.0 / 2.0 | PASS |
| 平均等级 / 时长 | — | 9.08 / 170.01s | 8.66 / 157.89s | — |
| 160s 前死亡占比 | — | 92.2%（47/51） | 97.9%（95/97） | — |
| 核心构筑（去重） | — | 276 | 250（全局 495） | — |
| 错误 | 0 | **0** | **0** | PASS |

## 5. 偏差判定与基线差异定位（只报数，不调参）

### 5.1 判定

四窗口：items **FAIL（84.3%，离下界 4.7pp）**、noitems **FAIL（70.1%，离上界 7.1pp）**、依赖差 PASS（14.2pp）、流派极差 PASS（noitems 11.1pp / items 8.7pp）。按约定第 4 条（偏差 >3pp）：

> **需 B6R2 owner 在 integration3 基线上重校准。本轮不自行调数值**；全量 648 数据（`results-int4-648.json`、`summary-int4-648.json`、`REPORT-648-int4.md`）已随交付提交。

### 5.2 三次落点对照（同一口径 648）

| 代码树 | 校准基线 | items | noitems | 依赖差 | noitems 极差 |
|---|---|---:|---:|---:|---:|
| 旧 `p18/integration` + B6R（t0） | `6bbb2e3`（101 文件） | 89.5% | 62.3% | 27.2pp | 19.8pp |
| 旧 `p18/integration` + B6R + B6R2（定稿） | 同上 | **90.4%** | **62.7%** | 27.7pp | 9.9pp |
| `p18/integration3` + B6R（INT3 实测） | INT2 基线（108 文件） | 88.0% | 67.0% | 21.0pp | 16.1pp |
| `p18/integration4` + B6R + B6R2（本批） | integration3 基线（108 文件） | **84.3%** | **70.1%** | 14.2pp | 11.1pp |

B6R2 自身增量对比：

| 施加基线 | Δitems | Δnoitems | Δ依赖差 | Δnoitems 极差 |
|---|---:|---:|---:|---:|
| 旧基线（f45769e → 9abc815） | +0.9pp | +0.4pp | +0.5pp | −9.9pp |
| integration3 基线（INT3 → INT4） | **−3.7pp** | **+3.1pp** | −6.8pp | −5.0pp（16.1→11.1） |

### 5.3 基线差异定位

- **基线内容差异**：B6R2 校准树 = 旧 `6bbb2e3` + B6R（101 文件）；`integration3` = 旧树 + INT2 的 7 条线（A4/C1/B4/B1/C4/B2R/A6）+ E2R/B5/A7（108 文件）。INT3 已实测 E2R/B5/A7 在普通局漂移 0，故可归因的基线差异是 **INT2 七条线**（A4 分支进化、C1 反馈、B4 新道具、B1 模式、C4 双人、B2R 事件、A6 契约）已经存在，而 B6R2 的校准数据不含它们。证据链：B6R 前旧基线 96.6/82.1 vs INT2/3 基线 93.2/81.2；同一份 B6R 旧基线落 89.5/62.3、INT3 落 88.0/67.0；同一份 B6R2 旧基线 +0.9/+0.4、INT3 基线 −3.7/+3.1（方向反转）。
- **逐流派看耦合**：本批相对 INT3 — noitems：gunner 58.0→64.2、summon 74.1→75.3、control 65.4→69.1、newgear 70.4→71.6；items：gunner 84.0→80.2、summon 86.4→80.2、control 88.9→88.9、newgear 92.6→87.7。**B6R2 明确未改控场专属卡，但控场 noitems 仍 +3.7pp（items 0.0pp）**，说明在这套 108 文件池子上，单点数值改动会通过击杀时序/掉落与抽卡流产生级联（1 局 = 0.31pp），校准系数不可从旧基线直接平移。
- 结论：合流代码无误（仅 B6R2 的 8 组 config + 文案），落窗失败来自**校准基线与 integration3 不一致**，按约定退回 owner 在 integration3 基线上重校准；本分支保留 B6R2 原始 diff 不作任何数值手调。

## 6. 三视口真实点击 51/51

`int4_probe.py` 沿用 INT3 探针（仅把证据输出路径改为 `docs/性能/P18-INT4/evidence/`），真实坐标鼠标点击，三视口各 17 项全部 PASS（51/51），接线专项 4/4 PASS：

| 视口 | 检查 | 入口覆盖 |
|---|---|---|
| 320×568 | 17/17 PASS | 模式面板、每日潮汐、海王试炼出征整备、分支进化卡、A6 契约卡、终局三层（深渊续行/海眼挑战/独立记录）、页面健康 |
| 390×844 | 17/17 PASS | 同上 |
| 1280×720 | 17/17 PASS | 同上 |

接线专项：A4 分支反馈 3/3、B3 预警在 E5 低画质/降特效下可见、A6 契约与 B2R 事件同帧契约优先且冻结、B1 模式不叠 A6 契约，全部 PASS（`evidence/int4-probe.json`）。截图：`evidence/shots/*.png`（27 张）。

## 7. 干净 clone 复跑（`c9b3e62` / 代码同 `baf77a6`）

命令：`git clone --branch p18/integration4 /workspace/ocean-roguelike /workspace/clean-int4`，在干净目录重跑全部 6 项门禁。

| 门禁 | 结果 | 证据（`evidence/clean-clone/`） |
|---|---|---|
| `build-gate --skip-sim` | **PASS**（108 文件 / 278 import） | `build-gate.txt` |
| `check_text_values.mjs` | **PASS** 33/0 | `check-text.txt` |
| `package-check.mjs` | **PASS** 266 文件 / 3.54 MB | `check-pack.txt` |
| `p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `p18-gate.txt` |
| `regress/run.py` | **PASS 650 / 0** | `regress-full.txt` |
| 三视口探针 `int4_probe.py` | **PASS 51/51 + 4/4 接线** | `int4-probe.json` |
| 648 全量（`--tag int4-clean-648`） | **648/648，0 错误**；items 84.3% / noitems 70.1% / gap 14.2pp / 极差 8.7、11.1pp；与首跑联合指纹同为 `2d95e261…970c3`，**648 局逐局 0 差异** | `results-clean-648.json`、`summary-clean-648.json`、`REPORT-648-clean.md`、`sim-648-clean.log` |

注：探针在 clone 内另写 `docs/性能/P18-INT4/evidence/shots/`（与首跑同路径同文案，已在交付目录保留首跑 27 张截图）。

## 8. Bundle 与交付文件

- `P18-INT4.bundle`：包含 `p18/integration4` @ `baf77a6` 与 B6R2 引用（`deliver/P18-B6R2` @ `9abc815`、`deliver/P18-B6R` @ `f45769e`、`p18/integration` @ `e056ca2`、`p18/integration3` @ `a5b8737` 及全部基线引用）。
- `REPORT_INT4.md`（本文件）、`CONFLICTS4.md`、`results-int4-648.json`、`summary-int4-648.json`、`REPORT-648-int4.md`、`evidence/**`、`SHA256SUMS`。
- 残余未验证（非合流失败）：`douyinide` 模拟器重编译/console 扫描、真实 AppID/真机触控与录屏、真人双人；**B6R2 平衡数值需 owner 在 integration3 基线上重校准**（本轮未改数值）。
