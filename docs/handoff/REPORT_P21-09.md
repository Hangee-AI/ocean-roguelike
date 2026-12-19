结论：PASS

# P21-09 · 新玩法 Boss Rush「海王试炼」（交付报告）

- **分支**：`deliver/P21-09`（从 `p20-rc2` `5747608` 拉出）
- **代码/证据提交**：`93bbb1db80845712d92064309aa382c710b0b16f`（`93bbb1d`）
- **报告提交**：本报告为 docs-only 增补，分支头以 `git ls-remote` 为准
- **口径**：对外数字只用 R-19-01 那套；本卡不改已定对外数字
- **说明**：5 名真人玩家实测由主线组织；本报告只交本地无头自测/模拟记录，未伪造任何玩家数据

## 改动文件

- `js/trials.js`：`BOSS_RUSH` 规则/顺序名/本地记录与评级函数（`bossRushSummary` / `recordBossRushResult` / `bossRushGrade` / 本地 key `nuchaogufan_bossrush_v1`）、`readBossPhase()`（P21-07 只读接口适配）
- `js/longline.js`：Boss Rush 运行时改造——开战规则横幅、出征整备、逐王记录（阶段/招式/用时/血线/承伤）、二阶段事件+状态双通道读取、节点三选一提示、失败原因与复盘（为什么死/差在哪/下次试什么）、通关评级、结算展示、本地记录（含 pending 恢复补记）、HUD 当前王与阶段
- `js/menu.js`：模式入口规则/条件/最佳成绩展示；修复入口「已解锁但写着解锁条件 0/1」文案矛盾（P21-14-05 相关）；面板规则行接入 `BOSS_RUSH.rulesShort`
- `js/result.js`：海王试炼使用本地试炼评级（S/A/B/C）而非分数档；结算追加 3 行复盘；重开按钮使用模式标签「再战一轮」（保留「回船坞」）
- `js/codexdata.js`：更新 `P18_CATALOG` 的 `boss_rush` 模式规则与解锁条件文案（默认开放，失败可重来）
- `docs/review/p21/09/**`：自测探针、5 局记录、三视口截图、门禁输出

**是否碰共享文件**：碰了。
- `js/codexdata.js`：仅改 `P18_CATALOG` 中 `boss_rush` 一条文案/condition
- `js/menu.js`：仅改 `_modeRuleFoot` / `_modeEntryDef` / `_modeEntryState` 的 boss_rush 分支（入口规则、条件、最佳成绩）
- `js/result.js`：仅改评级取值（`_gradeOf`/`_gradeGoal`/`refresh`）、结算 info 行追加复盘、重开按钮文案
- `js/trials.js` / `js/longline.js`：Boss Rush 自身实现与共享结算/模式钩子（daily_tide 与普通局逻辑未改）
- 未碰：`docs/**`（除本任务证据与报告）、`_sim/**`、`project.config.json`、任何 Boss 文件（`js/biomeBoss.js` / `js/boss.js` 零改动）、任何地图/音频/数值表

## 1. 入口 + 规则说明

- 入口：主菜单一级入口卡片「海王试炼」（保持 1 次点击直达）；入口状态文案统一为「默认开放 · 五王连战（船沉/遁走可重来）」，`condition=默认开放 / progress=已解锁`，不再出现「已解锁却写解锁条件 0/1」的矛盾。
- 规则说明（单源 `BOSS_RUSH.rules`）：
  1. 五王按序连战：珊瑚礁母 → 冰海巨鲸 → 焚村海妖 → 沉船缝合怪 → 裂谷之喉
  2. 每斩一王：回复 30% 船体并在三选一强化/改造中选 1 项
  3. 无道具、无撤离倒计时；船体耗尽或海王遁走即试炼中断
  4. 按击破数、用时、余血、进化评 S/A/B/C；最佳记录保存在本地
- 呈现位置：入口卡片/模式面板规则行、入局规则横幅、出征整备面板提示、失败/通关结算复盘、图鉴「模式」条目。

## 2. 与主循环不同的试炼循环

- 连续 5 王（固定顺序，HUD 与结算可读当前第几王/阶段）；无地图事件、无道具、无 0:30 潮汐与撤离倒计时（沿用并强化 B1 的上毒 5 王节奏）。
- 每关之间：**出征整备（3 选 2，开局一次）+ 每斩一王回血 30% + 等级+1 + 三选一强化/改造（选 1 项，3 张卡）**；节点面板标题/提示明确「第 N 王补给 · 三选一强化」。
- 终点与失败：五王全斩 → 通关结算；船体耗尽或海王遁走 → 失败结算；两种结算都有「再战一轮」与「回船坞」，失败可原模式重开。
- 分数/评级：沿用分数与遗物奖励；新增 Boss Rush 专属评级 `S/A/B/C`（通关 + 用时 + 余血 + 进化；失败最高 C），写入本地存储 `nuchaogufan_bossrush_v1`（不依赖服务器、不加货币/广告）：`runs/wins/bestScore/bestGrade/bestCleared/bestTime/bestHpPct/perBoss{clears,phase2,bestTime}/last`；入口卡与结算显示本地最佳。
- 不丢进度：结算走既有 pending/结转流程，并在 pending 中保存 `bossRush` 摘要；若结算页被杀/重开，`_recoverPending` 会补记本地成绩（不重复记账）。

## 3. P21-07 阶段复用接口（未改 Boss 文件）

- `trials.js#readBossPhase(boss)` 只读适配：优先 `boss.phase` / `boss.phaseIndex` / `boss.stage`（数值，≥2 视为二阶段），退化读 `boss.enraged` / `boss.tide`；招式读 `boss.attack` / `boss.curMove` / `boss.move`；状态读 `boss.state`、`boss.cycleIdx`、`boss.tideReason`。
- 事件双通道：监听 `bossRage`（`phase===2` / `newMove` / `newMoveName` / `phaseName`）与 `bossRise`（`phase`），逐帧再用 `readBossPhase` 兜底；当前 Boss 文件（`biomeBoss.js`）已能提供 `enraged/tide/attack/state/cycleIdx`，因此本模式内 5 王均能正常切阶段。
- 需要 `deliver/P21-07` 暴露/保持的接口：二阶段布尔或阶段序号（`phase` 或 `enraged/tide`）、当前招式键（`attack` 枚举字符串，或 `bossRage` 事件的 `newMove`）、状态枚举（`state`：`telegraph/sweep/recover/...`）。若 P21-07 改用别的字段名，只需在 `readBossPhase()` 增加一行读取，不需要动 Boss 文件。

## 4. 3 种以上流派通关 + 5 局自测记录

完整记录：[probe.md](file:///workspace/ocean-p21-09/docs/review/p21/09/evidence/probe.md) / `probe.json`（脚本 `docs/review/p21/09/tools/p21_09_probe.py`，真实 `Game.update(1/30)` 无头 Chrome，960×540）。

**5 局自测（不伪造玩家数据，全部本地无头 bot）**

| 局 | 种子 | 船/流派 | 结果 | 击破 | 评级 | 用时 | 二阶段覆盖 |
|---|---|---|---|---:|---|---:|---|
| selftest-1 | sim1 | sail/gunner | 通关 | 5/5 | A | 57.2s | 5/5 |
| selftest-2 | sim3 | lantern/lantern | 通关 | 5/5 | S | 61.6s | 5/5 |
| selftest-3 | sim5 | sail/summon | 通关 | 5/5 | S | 54.5s | 5/5 |
| selftest-4 | sim7 | sail/control | 通关 | 5/5 | S | 63.3s | 5/5 |
| selftest-5 | sim11 | sail/gunner | 通关 | 5/5 | A | 50.6s | 5/5 |

- **5 局自测**：5/5 正常结束，通关 5/5，0 运行错误 / 0 页面错误。
- **3 流派固定构筑复核**：gunner（sim17，S，68.8s）、control（sim22，S，63.9s）、summon（sim23，A，61.7s）→ **3/3 通关**，均击破 5/5 且 5 王均出现二阶段。
- **5 王二阶段**：所有通关局 5/5 Boss 均切二阶段（`phaseMax=2`，事件 `bossRage` 与 `readBossPhase` 双证）。
- **失败复演**：`fail-1`（sim9，强制低血）0/5，C 级，15.8s；`fail-restart-1`（sim10）0/5，C 级，7.1s；均正确给出三行复盘并记录本地成绩。
- **重开/返回**：
  - 通关后点「再战一轮」→ `scene=game`，新局 `phase=intro`、`cleared=0`、`levelupActive=False`，本地记录已落盘（runs=1 / wins=1）。
  - 失败后点「再战一轮」→ `scene=game`，新局 `phase=intro`、`cleared=0`，无卡死；本地记录已落盘（runs=1 / wins=0）。
  - 失败后点「回船坞」→ `scene=menu`，本地记录已落盘。

**结算复盘展示（为什么死 / 差在哪 / 下次试什么）** —— 失败实例如下（`fail-1`）：
- 为什么死：船体耗尽 · 止步第 1 王「珊瑚礁母」二阶段【扇形礁刺】 · 用时 15.8s
- 差在哪：已斩 0/5 王 · 本局进化 0 个 · 见二阶段 1/5 王 · 构筑尚未进化
- 下次试试：见红扇区就沿径向退出，或贴近礁母躲进内圈；出征整备优先武器 Lv2 + 配套被动 Lv1，在第 2 王前完成 1 次进化

## 5. 门禁输出（与代码提交同一工作树，全部通过）

- `node tools/build-gate.mjs --skip-sim`：`BUILD GATE: PASS`（语法 121 文件通过；模块图 121 文件 / 346 条本地 import，缺失 0；skip-sim 跳过模拟器重编译/console 扫描）
- `node tools/check_text_values.mjs`：`文案数值检查：33 项，失败 0 项。全部与 config 一致。`
- `node server/package-check.mjs`：`发布包：218 文件 · 3.92 MB（主包，上限 4.00 MB）`；`PACK CHECK: PASS`
- `node tools/check_single_source.mjs`：`单一数据源检查：全部通过`
- `python3 tools/p18_gate.py`：`P18 门禁汇总：PASS 22 / FAIL 0 / BLOCKED 0`
- `python3 tools/regress/run.py --quick`：`通过 521 项，失败 0 项`

门禁原文件：`docs/review/p21/09/evidence/gates/{build-gate,check-text,check-pack,check-single-source,p18-gate,regress-quick}.*`

## 6. 验收逐条对照

| 验收项 | 结果 | 证据 |
|---|---|---|
| 新模式入口 + 规则说明 | PASS | 主菜单一级入口卡片（1 次点击直达）+ `BOSS_RUSH.rules` 横幅/面板/整备提示/图鉴；`probe.md#入口 / 规则说明`；入口条件矛盾已修 |
| 连续挑战 5 个 Boss，每王后三选一强化/改造 | PASS | `BOSS_RUSH.order` 5 王顺序；`_b1OnEvent` 每斩回血 30% + `nodePicks=1` 三选一；`node_choice_960x540.png`、`probe.md` 每局 5/5 击破 |
| 模式与主循环不同；每关间选择/成长/分数/评级（本地） | PASS | 无道具/无撤离倒计时/无地图事件；出征整备 + 每王节点 + 本地 `S/A/B/C` 与最佳成绩存储；`trials.js` 本地记录（JSON，无网络） |
| 5 个 Boss 二阶段复用 P21-07（只读阶段状态，不改 Boss 文件） | PASS | `readBossPhase()` + `bossRage/bossRise` 事件；`js/biomeBoss.js` 零改动；所有通关局 5/5 王二阶段；接口需求已在本报告第 3 节列明 |
| 支持 3 种以上流派通关 | PASS | 3 流派复核 3/3 通关（gunner / control / summon），5 局自测覆盖 gunner / lantern / summon / control，全部 5/5 击破 |
| 有自己结算/重开/返回，不丢进度、不卡死 | PASS | 结算页「再战一轮」/「回船坞」；`probe` 重开与返回验证；pending 恢复补记本地成绩；0 运行/页面错误；`regress 521/0` |
| 5 名玩家实测由主线组织；先交 5 局自测/模拟记录，不伪造 | PASS | 5 局自测记录见 `probe.md`；全部无头模拟，无任何伪造玩家数据 |
| 模式完整可玩至结算、无 P0/P1 | PASS | 5 局自测 + 3 流派复核均可玩至结算；p18_gate 22/0；regress 521/0；`p21_09_probe` 0 错误 |
| 结算清楚展示「为什么死/差在哪/下次试什么」 | PASS | `result.js` 3 行复盘 + 原因卡；`result_fail_960x540.png` / `result_fail_390x844.png`；`probe.md` fail-1/fail-restart-1 三行原文 |
| 不新做地图/新 Boss、无排行榜后端、无新增货币/广告 | PASS | 复用 5 个既有 `BIOME_BOSSES` 与当前地图；仅本地 storage 记录；未新增货币/广告/网络接口 |

## 7. 证据与复现

- 截图（960×540 / 390×844 / 320×568）：`docs/review/p21/09/screens/`
  - 入口：`entry_menu_960x540.png`、`entry_menu_390x844.png`、`entry_menu_320x568.png`
  - 出征整备：`opening_prep_960x540.png`、`opening_prep_390x844.png`、`opening_prep_320x568.png`
  - 二阶段战斗：`boss_phase2_960x540.png`
  - 节点三选一：`node_choice_960x540.png`
  - 结算：`result_win_960x540.png` / `result_win_390x844.png` / `result_win_320x568.png`、`result_fail_960x540.png` / `result_fail_390x844.png`
- 复现：
  - `python3 docs/review/p21/09/tools/p21_09_probe.py --out docs/review/p21/09/evidence/probe.json --report docs/review/p21/09/evidence/probe.md`
  - `python3 docs/review/p21/09/tools/p21_09_shots.py`
  - 门禁命令见第 5 节。

## 8. 已知边界

- 海王遁走（王战轮次耗尽未击杀）会判试炼中断并进入失败结算；复盘会优先给出遁走提示（若已有招式 tip 则同时给招式提示）。
- `bossRushGrade` 的 S 级需要通关 + 用时/余血/进化综合 ≥7.5 分；零进化即使快也可能只到 A/B，复盘会明确提示先补 1 条进化。
- 未改 Boss 文件；若 P21-07 后续把阶段字段改名为其它名称，仅需调整 `trials.js#readBossPhase` 的字段映射。
- 发布包 3.92MB < 4.00MB 上限；合入时注意包体。
