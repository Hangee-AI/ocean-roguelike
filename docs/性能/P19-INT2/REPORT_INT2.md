# P19-INT2 怒潮 P19 第二批集成分支交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（token 仅走临时 askpass，不落盘、不进报告/日志/remote URL）
- 基线：`p18/integration4` @ `ed41ebe`（克隆时远端无 `p19/integration`，从基线切出 `p19/integration`）
- 合入：`deliver/P19-02/03/06/05/07/09/01`（均以 `ed41ebe` 为 merge-base）
- 最终代码提交：`04cf16b`（7 个 `--no-ff` merge 提交，无冲突、无手工返工）
- 交付目录（共享盘）：`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P19-INT2/`
- 仓内同文：`docs/性能/P19-INT2/REPORT_INT2.md`、`docs/性能/P19-INT2/CONFLICTS.md`
- **本轮不合**：`deliver/P19-04`、`deliver/P19-08`（还在跑，**待下一轮**）

## 0. 一句话结论

7 条已交付分支全部按序干净合入 `p19/integration`，逐条 `build-gate --skip-sim` PASS；全量门禁全 PASS（build-gate 111 文件/288 import、check:text 33/0、check:pack 269 文件 3.71MB、p18_gate 22/0/0、test:regress 650/0）；三视口 320/390/1280 探针各 17 项共 **51/51**，P19 交付能力探针在合流树全部通过；干净 clone 复跑 build-gate PASS、regress **650/0**。**648 只跑一次做参考、未调任何数值**：items **92.3%**（299/324，落 89–93 目标窗）、noitems **80.6%**（261/324，高于 59–63 上界 17.6pp）、依赖差 11.7pp、流派极差 3.7/11.2pp、0 错误；P19-03 已把胜率推到 items 93.5 / noitems 84.9，本合流树因 P19-05/06 规则层同局生效为 92.3 / 80.6，**如实记录，留给 P19-11 统一校准**。

## 1. 合入结果与逐条门禁

合入顺序与 `CONFLICTS.md` 一致；全部 **0 冲突**（5 个共享文件由 ort 自动合并，合并后经探针/回归验证接线）。

| # | 线 | 分支头 | 集成提交 | 冲突 | 合后 `build-gate --skip-sim` | 证据 |
|---|---|---|---|---|---|---|
| 1 | P19-02 首屏露出新内容 | `47e8aa1` | `a46d33f` | 无 | PASS（108 文件 / 280 import，缺失 0） | `evidence/merge-gates/01-P19-02-build-gate.txt` |
| 2 | P19-03 三分钟节奏 | `88d076f` | `f368571` | 无 | PASS（108 文件 / 280 import，缺失 0） | `evidence/merge-gates/02-P19-03-build-gate.txt` |
| 3 | P19-06 六种潮汐异象 | `3239c8e` | `d4b8108` | 无（`js/hud.js` 自动合并） | PASS（109 文件 / 285 import，缺失 0） | `evidence/merge-gates/03-P19-06-build-gate.txt` |
| 4 | P19-05 五海奇观 | `bab6662` | `55a02ae` | 无（`js/game.js` 自动合并） | PASS（110 文件 / 287 import，缺失 0） | `evidence/merge-gates/04-P19-05-build-gate.txt` |
| 5 | P19-07 Boss 三段演出 | `ff5d007` | `abc5d18` | 无（`audio/game/hud.js` 自动合并） | PASS（111 文件 / 288 import，缺失 0） | `evidence/merge-gates/05-P19-07-build-gate.txt` |
| 6 | P19-09 船坞成长 | `0b85aa9` | `6e9919c` | 无（`game/menu.js` 自动合并） | PASS（111 文件 / 288 import，缺失 0） | `evidence/merge-gates/06-P19-09-build-gate.txt` |
| 7 | P19-01 可玩包/对比片 | `06af9fb` | `04cf16b` | 无 | PASS（111 文件 / 288 import，缺失 0） | `evidence/merge-gates/07-P19-01-build-gate.txt` |

逐文件边界与自动合并后的接线核查见 [CONFLICTS.md](CONFLICTS.md)。合入后未改任何玩法判定/数值，未动 `js/pixelfx/**`。

## 2. 全量门禁（`p19/integration` @ `04cf16b`）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 111 文件；模块图 111 文件 / 288 条本地 import，缺失 0 | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS**：33 项，失败 0 | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：269 文件 / 3.71 MB（上限 4.00 MB）；忽略规则回归 24/24 | `evidence/check-pack.txt` |
| P18 新内容门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0**（含「无 WebGL 可完成一局」PASS） | `evidence/p18-gate.txt` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0**（完整档，含 20 局混合模式与 660 次 Monkey） | `evidence/regress-full.txt` |
| 648 全量（仅参考） | `python3 tools/sim/run_sim.py --tag int2-648 --out docs/性能/P19-INT2/results-int2-648.json --workers 4` | **648/648，0 错误**（317.9s，111 文件联合指纹 `bc98df43…47b8fa`，`dirty=true` 仅因本目录证据文件尚未提交） | `results-int2-648.json` / `summary-int2-648.json` / `REPORT-648-int2.md` / `evidence/sim-648.log` |

> 本环境无抖音开发者工具 `douyinide`，`build-gate` 的模拟器重编译/console 扫描为 SKIPPED（未伪造 PASS）；真实 AppID/真机触控/真人双人仍为环境 BLOCKED。

## 3. 648 全量参考结果（不调数值，交 P19-11）

口径：81 种子 `sim1..sim81` × 4 流派（gunner/summon/control/newgear）× 有/无道具 = 648 局；headless `/opt/google/chrome/chrome`、960×540、4 workers、`Game.update(1/30)`；`errors=0`。

| 指标 | 目标 | 本批 items | 本批 noitems | 判定 |
|---|---:|---:|---:|---|
| 胜率 | 89–93% / 59–63% | **92.3%（299/324）** | **80.6%（261/324）** | items PASS（窗内）；noitems **FAIL**（高于上界 17.6pp） |
| 依赖差 | ≤30pp | **11.7pp** | — | PASS |
| 流派极差 | ≤15pp | **3.7pp**（gunner 90.1 / summon 93.8 / control 93.8 / newgear 91.4） | **11.2pp**（gunner 76.5 / summon 87.7 / control 77.8 / newgear 80.2） | PASS |
| 首次自然升级中位 | ≤25s | 20.99s | 22.51s | PASS |
| 首次进化中位（命中局） | ≤80s | 63.55s（324/324） | 61.56s（319/324） | PASS |
| 单级面板 / 选择次数 | 1 面板 / 2 选择 | 1.0 / 2.0 | 1.0 / 2.0 | PASS |
| 平均等级 / 平均时长 | — | 9.33 / 175.66s | 9.07 / 167.21s | — |
| 160s 前死亡占比 | — | 100.0%（25/25） | 95.2%（60/63） | — |
| 核心构筑（去重） | — | 256 | 261（全局 471） | — |
| 错误 | 0 | **0** | **0** | PASS |

### 3.1 与 P19-03 / P18-INT4 参考对照

| 代码树 | items | noitems | 依赖差 | items 极差 | noitems 极差 | 首升级中位（items/noitems） | 首进化中位（items/noitems） |
|---|---:|---:|---:|---:|---:|---:|---:|
| `p18/integration4 @ ed41ebe`（基线） | 84.3% | 70.1% | 14.2pp | 8.7pp | 11.1pp | 30.72 / 33.92s | 101.8 / 101.23s |
| `deliver/P19-03 @ 88d076f`（节奏分支自测） | 93.5% | 84.9% | 8.6pp | 5.0pp | 8.7pp | 21.76 / 23.11s | 62.49 / 65.82s |
| `p19/integration @ 04cf16b`（本合流树） | **92.3%** | **80.6%** | **11.7pp** | **3.7pp** | **11.2pp** | **20.99 / 22.51s** | **63.55 / 61.56s** |

- P19-03 已把胜率推到 items 93.5 / noitems 84.9；本合流树 648 只跑一次做参考。
- 相对 P19-03 分支：items −1.2pp、noitems −4.3pp、依赖差 +3.1pp；P19-02 的新档保底在 648 无头壳（`tt.setStorageSync` 空实现）自动关闭，不扰动口径；P19-05 奇观与 P19-06 异象的规则层在同局生效（P19-06 分支 240 局样本已实测 5 类异象胜率较同种子基线低约 2–5pp），与本批下降方向一致。
- **判定与处置**：items 落窗、noitems 超上界 17.6pp、节奏与流派极差达标。按任务书**不自行调任何数值**，如实记录本批数据，**留给 P19-11 在内容冻结后的整树统一校准**。

## 4. 三视口探针与 P19 能力探针（合流树复跑）

### 4.1 三视口 320/390/1280 各 17 项（51/51）

命令：`python3 docs/性能/P19-INT2/probes/int2_probe.py`（沿用 P18-INT4 探针，仅输出目录改为 P19-INT2）
结果：**PASS 51/51（17×3 视口）+ 接线 4/4**（`evidence/int2-probe.json`，截图 `evidence/shots/*.png`）。

| 视口 | 检查 | 覆盖 |
|---|---|---|
| 320×568 | **17/17 PASS** | 模式面板、每日潮汐、海王试炼出征整备、分支进化卡、契约卡、终局三层、页面健康 |
| 390×844 | **17/17 PASS** | 同上 |
| 1280×720 | **17/17 PASS** | 同上 |

接线专项：A4 分支反馈挂载、B3 预警在低画质/降特效下可见、A6 契约与 B2R 事件同帧优先且冻结、B1 模式不叠 A6 契约，全部 PASS。

### 4.2 P19 交付能力探针（合流树复跑，补充证据）

| 探针 | 结果 | 证据 |
|---|---|---|
| P19-05 五海奇观 `probe_p19_05.py` | **PASS 35 / FAIL 0** | `evidence/p19-05-probe.json` |
| P19-06 六种潮汐异象 `probe_p19_06.py` | **PASS 69 / FAIL 0**（3 视口 6 异象 HUD/图鉴/暂停/低画质/模式） | `evidence/p19-06-probe.json`、`evidence/p19-06-screens/**` |
| P19-05 × P19-06 共存 `coexist_p19_06.py` | **PASS 11 / FAIL 0**（5 图 × 2 视口同局异象+奇观 active，0 报错） | `evidence/p19-05-06-coexist.json`、`evidence/coexist-shots/**` |
| P19-07 Boss 三段演出 `probe_p19_07.py --no-shots` | **30 段 / 0 错误**；15/15 段遮输入 `blockMs=0`；10/10 前摇 `attack==expected && hudIntroActive=false`；5/5 撤离击杀 `slowmo=0, timeDelta=1`；30/30 降级（`reduceShake` 峰值全 0、`reduceFx` 舞台叠层 5/9/10） | `evidence/p19-07-results.json` |
| P19-02/09 补充 `p19_ext_probe.py` | **PASS 36/36**：首屏入口卡/新标记/「新潮」页签、船坞熟练度矩阵/解锁进度/升级与解锁回执+音效（3 视口） | `evidence/p19-ext-probe.json`、`evidence/p19-ext-shots/**` |

## 5. 干净 clone 复跑（`04cf16b`，代码树与最终文档提交一致）

命令：`git clone --branch p19/integration /workspace/ocean-roguelike /workspace/clean-p19-int2`

| 门禁 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**（111 文件 / 288 import，缺失 0） | `evidence/clean-clone-build-gate.txt` |
| `python3 tools/regress/run.py` | **PASS 650 / 0**（完整档） | `evidence/clean-clone-regress-full.txt` |

## 6. 待下一轮 / 残余风险

- **待下一轮**：`deliver/P19-04`、`deliver/P19-08` 本轮不合（还在跑）；克隆时远端 `ls-remote --heads` 尚无这两个分支。
- **P19-11 校准**：合并树 648 的 items 92.3%（窗内）/ noitems 80.6%（超上界 17.6pp）；本轮未调任何数值，交 P19-11 内容冻结后统一校准。
- **环境限制**：无 `douyinide`（模拟器重编译/console 扫描 SKIPPED）；真实 AppID/真机触控/性能未验；P19-01 的可玩包为 `p18/integration4` 时点产物，本合流树未重建可玩包/对比片（P19-01 分支仅合入打包配置与门禁，`check:pack` PASS）。
- **P19-01 Windows/macOS 双击启动**：Linux 环境未实机验证（沿用 P19-01 报告说明）。

## 7. 交付文件

- `REPORT_INT2.md`（本文件）、`CONFLICTS.md`
- `results-int2-648.json`、`summary-int2-648.json`、`REPORT-648-int2.md`
- `evidence/`：逐条 merge-gate、全量门禁、regress-full、三视口探针 JSON/截图、P19 能力探针 JSON/截图、648 日志、干净 clone 复跑日志
- `probes/`：`int2_probe.py`、`p19_ext_probe.py`
- `P19-INT2.bundle`、`SHA256SUMS`
