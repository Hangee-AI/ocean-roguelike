结论：PASS（items 90.1% / noitems 63.0% / 依赖差 27.1pp / 流派极差 3.7、8.6pp / 首进化中位 65.02、65.02s / 648 局 0 错误；四窗与首进化均落在要求内）

# P21-CAL 平衡重校准报告（内容并流后 648 回区间）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`origin/deliver/P21-INT1` @ `8255750`（P21-INT2 完成态）
- 交付分支：`deliver/P21-CAL`（从基线 tip 拉出；不 force、不推 `main` / `p20/integration`）
- 证据目录：`docs/review/p21/cal/`
- 最终树 648：`docs/review/p21/cal/648-final-summary.json` / `648-final-report.md` / `648-final.log`；基线 648：`648-before-summary.json` / `648-before-report.md`；前后对比：`648-compare.md`

## 1. 最终结果（同树 648，81 种子 × 4 流派 × 2 臂）

| 指标 | 目标 | 基线（INT2 同树） | 最终 | 判定 |
|---|---:|---:|---:|---|
| items 胜率 | 89–93% | 79.9%（259/324） | **90.1%（292/324）** | PASS |
| noitems 胜率 | 59–63%（目标 ≥59%） | 46.0%（149/324） | **63.0%（204/324）** | PASS（区间上沿，含上界） |
| 依赖差 | ≤30pp | 33.9pp | **27.1pp** | PASS |
| 流派极差 items / noitems | ≤10pp | 7.4 / 11.2pp | **3.7 / 8.6pp** | PASS |
| 首进化中位 items / noitems | ≤80s（目标 ≤78s） | 80.02 / 80.02s | **65.02 / 65.02s** | PASS |
| 首进化命中 | — | 304 / 280（共 324） | **321 / 319** | — |
| 648 局错误 | 0 | 0 | **0** | PASS |

最终流派胜率：items `gunner 91.4% / summon 91.4% / control 87.7% / newgear 90.1%`；noitems `gunner 59.3% / summon 67.9% / control 63.0% / newgear 61.7%`。
最终节奏：首次自然升级均值 21.17 / 22.76s；单级面板/选择均值 1.12 / 1.13（picks===panels，单选违规 0）；平均等级 9.32 / 8.89；平均时长 174.17 / 157.38s；核心构筑去重 100；死亡 Top5（items）`fish 13 / shark 5 / rammer 4 / angler 3 / eel 3`，（noitems）`shark 34 / puffer 24 / fish 22 / eel 11 / rammer 9`。

10 局抽样日志（`docs/review/p21/cal/tenruns/runs10.md` / `runs10.json`）：10/10 局 `ok=true`、0 页面错误；每局 `picks===panels` 且全为单选 1 张；每局 1 次进化（65s 左右 1:05 保底自选）、3 次潮涌、1–2 次奇遇；抽样 6 胜 4 负与 648 通道一致。

## 2. 二分归因（先逐项开关，再定权重与数值）

方法：在基线树上用临时 `globalThis.__calFlags` 逐项关闭一层（新武器 / 新进化 / 船体改造 / 潮涌 / 契约 / 敌人编队 / Boss 二阶段），每项各跑完整 648 局（0 错误）；归因表与原始汇总、日志见 `docs/review/p21/cal/attribution/`（`attribution-table.md`、`summary-*.json`、`*.log`、`contracts_probe.txt`、`hullmod_pick_probe.txt`）。临时开关代码已在提交前移除。

| 关闭项 | items | noitems | 依赖差 | 流派差 i/n | 首进化中位 i/n | off − base（items / noitems / gap） |
|---|---:|---:|---:|---|---|---|
| 基线（全开） | 79.9% | 46.0% | 33.9pp | 7.4/11.2pp | 80.02/80.02s | — |
| 关闭新武器（斩浪斧/缚潮索/回潮刃） | 81.2% | 45.1% | 36.1pp | 5.0/21.0pp | 80.02/80.02s | +1.3 / −0.9 / +2.2pp |
| 关闭新进化（4 分支 + 2 恢复 + 3 新武器进化，共 9 条） | 80.6% | 48.8% | 31.8pp | 9.9/17.3pp | 80.02/80.02s | +0.7 / +2.8 / −2.1pp |
| 关闭船体改造（8 件） | 81.2% | 52.5% | 28.7pp | 8.6/13.6pp | 80.02/80.02s | +1.3 / +6.5 / −5.2pp |
| 关闭潮涌 | 80.2% | 39.5% | 40.7pp | 4.9/5.0pp | 80.02/80.02s | +0.3 / −6.5 / +6.8pp |
| 关闭敌人编队/海域配比/新精英 | 82.4% | 31.8% | 50.6pp | 3.8/8.6pp | 80.02/80.02s | +2.5 / −14.2 / +16.7pp |
| 关闭 Boss 二阶段 | 79.9% | 47.2% | 32.7pp | 6.2/14.9pp | 80.02/80.02s | 0.0 / +0.8 / −1.2pp |
| 契约 | 648 标准单人 `Game` 不可达：`contracts` 字段不存在、`contractBoard=null`、`_makeContracts=undefined`（`contracts_probe.txt`） | — | — | — | — | 0 |

归因结论（数据说话）：
1. **新牌不是差距主因**：648 官方 bot 几乎不选新武器（基线 324 局/臂：`cleaver` 1/1、`tether` 0/0、`ricochet` 0/0）；关闭 3 把新武器只让 items +1.3pp、noitems −0.9pp（卡池抽样扰动级别）。9 条新/恢复/分支进化中，关闭后 noitems +2.8pp（`鲸群` 等被保底选中后 noitems 7 局 0 胜、`裂浪重炮` 1 局 0 胜），说明新进化层并未收窄差距，反而在 noitems 侧偏负（含小样本与抽样扰动）；这是靠后续**把进化从 1:20 提前到 1:05 的免费保底**、并保留全部 22 条进化来修复的。
2. **内容层里真正拉大差距的是船体改造（+5.2pp gap：noitems −6.5pp、items −1.3pp）**：8 件改造数值本身不弱，但槽位 3/7 固定时改造卡会占掉三选一面板的一个位置（`hullmod_pick_probe.txt`：40 局抽样仅 1 次被 bot 选中），对缺乏道具续航的 noitems 更伤；未删 8 件改造、未改槽位 [3,7]（按任务约束保持固定），最终靠潮涌/新武器曲线与道具侧补足。
3. **潮涌强烈收窄差距（关闭后 noitems −6.5pp、gap +6.8pp）**：无道具臂依赖潮涌的清场/射速/穿透保命；最终保留并小幅增强潮涌（阈值 10→9、时长 3.8→4.0s、清场 52→60）。
4. **敌人编队/海域配比/新精英当前反而强烈利好无道具臂（关闭后 noitems −14.2pp、gap +16.7pp）**：编队里的新精英（令旗官/礁甲卫/断潮猎手）击杀回血/经验与海域配比降低了无道具臂的中期死亡率；未削弱该层，保留全部 4 类编队、3 个新精英与 5 图配比。
5. **Boss 二阶段影响很小（关闭 noitems +0.8pp）**；**契约在 648 solo 不可达（贡献 0）**。
6. **补充：1:20 保底时机是 P21-01 合流后最大单一落差来源**：只改 `evolution.pityAt 80→65`（R3 vs R0）即让 items +2.2pp、noitems +12.6pp、首进化中位 80.02→65.02s；说明「单选 1 张后自然进化难达标，保底被钉在 80s」是无道具臂中期崩盘主因，而非某几张新牌。

> 说明：固定种子 648 中，任何卡池/数值改动都会改变击杀与升级时序，进而让后续 `lrand()` 抽牌序列偏移，小层开关带有 ±1–3pp 抽样扰动；上表同时给出方向与幅度，用于定位主因，最终以多轮全量 648 收敛（§4）。

## 3. 改动文件与字段（只调允许项；未删内容）

改动仅 4 个运行文件（`git diff --stat`：`js/config.js`、`js/game.js`、`js/levelup.js`、`js/codexdata.js`）：

### 3.1 `js/config.js`（数值/曲线）
- `evolution.pityAt`: `80 → 65`（1:05 保底；**门槛 `broadsideLv=3 / weaponLv=2 / passiveLv=1` 保持原样**，未改单张三选一、未改奇遇机制、未改改造槽位 `[3,7]`）。
- 新武器/旧武器只做**数值曲线**（保留全部 3 把新武器及 3 条新进化；未新增/删除武器）：
  - `weapons.mine`: `interval [2.1,1.85,1.65,1.45,1.25]→[1.15,1.05,0.95,0.85,0.75]`、`damage [44,56,69,85,104]→[72,88,104,122,146]`、`radius [96..140]→[118..162]`、`arm [0.28..0.16]→[0.16..0.11]`、`maxMines [3,4,5,7,8]→[5,6,7,8,10]`（补无道具新芽流）。
  - `weapons.beacon`: `damage [15,20,25,32,40]→[19,25,32,40,50]`、`length [300..460]→[320..500]`、`tick [0.30..0.22]→[0.27..0.19]`、`slow 0.50→0.45`。
  - `weapons.ballista`: `interval [1.75..1.05]→[1.35..0.86]`、`damage [67,90,116,144,176]→[92,118,146,176,212]`。
  - `weapons.whalesong`: `interval [3.8..2.4]→[2.8..1.8]`、`damage [22,31,40,51,64]→[36,50,64,80,100]`。
  - `weapons.lightning`: `interval [2.45..1.3]→[2.0..1.15]`、`damage [10,13,17,21,27]→[13,17,22,27,34]`、`radius 34→38`。
- 道具侧（只影响 items 臂，用于把 items 抬回 89–93 而不把 noitems 推离 59–63）：
  - `items.vortexRadius 190→260`、`vortexPull 250→300`、`hornRadius 400→520`、`raft.time 4.5→3.6`、`stasis.slow 3.4→5.0`、`lightRadius 330→400`、`tar.burnTime 3.0→3.5` / `burnDps 5.5→9.0`、`bell.pulseRadius 210→280`、`grapple.max 3→5` / `stun 1.2→1.8`、`moor.time 2.2→2.6` / `pull 150→230`、`waveEvery 16→13`、`maxWaves 6→8`。
  - `items.combo`: `fireVortex.dps 6→11 / tick 0.4→0.35`、`iceVortex.slow 0.6→0.8 / freeze 0.35→0.58`、`windVortex.pull 1.5→2.4 / radius 1.12→1.28`、`tideVortex.push 210→320 / scare 1.2→1.8 / radius 1.1→1.22`、`firstAid.minRaft 0.15→0.30`。
- 潮涌（保留全部机制，仅小幅增强；归因显示它收窄依赖差）：`surge.threshold 10→9`、`duration 3.8→4.0`、`clearDamage 52→60`。
- 未改：`progression.picksPerLevel=1`、`encounters`、`hullmods`（8 件数值与 `slots:[3,7]` 原样）、`ship`/`shark`/`pressure`/`fish`（最终版均回基线）、`evolution` 门槛、`COOP`、Boss 阈值/招式、UI 阈值、`js/game.js` 主循环。

### 3.2 文案同步
- `js/game.js`（7 处）与 `js/levelup.js`（3 处）：`1:20 保底` → `1:05 保底` 文案（无逻辑改动）。
- `js/codexdata.js`（4 处）：道具图鉴 `0:16 起道具波（每 16 秒一波）` → `0:13 起道具波（每 13 秒一波）`，与 `items.waveEvery=13` 一致。

### 3.3 约束核对
- 未调：单张三选一规则、奇遇机制/排期、船坞备战线、顿帧修复、`js/game.js` 主循环结构、UI 阈值。
- 未删内容：3 把新武器（`cleaver/tether/ricochet`）、3 条新进化（`回澜斩/绞海双索/裂潮轮刃`）、8 件船体改造、8 个进化分支路径（`EVOLUTIONS` 22 条全保留）、潮涌、海王试炼均保留且可用（见 §6）。

## 4. 每轮 648 数据（before / after）

完整表格与逐轮日志：`docs/review/p21/cal/rounds/rounds-table.md`、`summary-r*.json`、`r*.log`。

| 轮次 | 摘要 | items | noitems | 依赖差 | 流派差 i/n | 首进化中位 i/n | 错误 |
|---|---|---:|---:|---:|---|---|---:|
| R0 | 基线 INT2 | 79.9% | 46.0% | 33.9pp | 7.4/11.2pp | 80.02/80.02s | 0 |
| R1（弃用） | 门槛降到 Lv1/Lv2 + 强 buildAdvancing 权重（过集中/占选牌，胜率反降） | 76.9% | 41.4% | 35.5pp | 4.9/8.7pp | 80.02/80.02s | 0 |
| R2（过冲，回退） | pityAt 65 + 船体/敌人曲线较大放宽 + 8 改造强化 | 95.7% | 84.0% | 11.7pp | 5.0/6.2pp | 65.02/65.02s | 0 |
| R3 | 只留 pityAt=65，其余回基线 | 82.1% | 58.6% | 23.5pp | 8.7/16.1pp | 65.02/65.02s | 0 |
| R4 | 道具侧强化 + 水雷/灯塔/鲸歌强化 | 87.0% | 60.2% | 26.8pp | 6.1/14.8pp | 65.02/65.02s | 0 |
| R5 | R4 + 道具组合/波次/水雷/船首弩/鲸歌/引雷再调 | 87.7% | 58.0% | 29.7pp | 2.5/16.1pp | 65.02/65.02s | 0 |
| R6（过冲，回退） | R5 + 轻微船体/敌人放宽 + 12s 道具波 | 89.5% | 73.8% | 15.7pp | 7.4/13.6pp | 65.02/65.02s | 0 |
| **R7 / 最终** | R5 + 潮涌小幅增强 + 道具组合再增强（最终树复跑一致） | **90.1%** | **63.0%** | **27.1pp** | **3.7/8.6pp** | **65.02/65.02s** | **0** |

最终树复跑（移除临时归因开关后的干净树）与 R7 逐项一致：`90.1/63.0/27.1pp/3.7/8.6/65.02/65.02/0 错误`。

## 5. 归因与调参要点（回答「哪几张新牌/机制拉大差距」）

- **新牌**：3 把新武器在 648 官方 bot 中几乎不被选择（1/0/0 局/臂），不是差距主因；新进化层关闭反而让 noitems +2.8pp（分支/恢复进化在被保底选中时 noitems 侧偏弱），主因是 **1:20 保底过晚**而非新牌本身 → 改为 **1:05 保底**（免费自选，不占普通选牌），首进化中位降到 65.02s，noitems 单独 +12.6pp。
- **机制**：船体改造层（槽位 3/7 固定、改造卡占三选位）+5.2pp 依赖差（noitems −6.5pp，最大内容层拉大项）；潮涌 −6.8pp、敌人编队/新精英 −16.7pp（显著收窄差距）；Boss 二阶段 +1.2pp（极小）；契约在 648 solo 不可达（0）。
- **调参路径**：不砍内容；先修保底时机（R3），再用新武器/道具侧曲线把 items 抬回 89–93、潮涌小幅增强稳住 noitems 上沿，最终同时满足四窗/流派差/首进化（R7）。

## 6. 内容保留与可用性核验

- 3 把新武器：`cleaver / tether / ricochet` 均在 `CONFIG.weapons`、`WEAPON_ORDER`、卡池与 `P18_CATALOG` 中（未删）；本轮数值曲线上调后仍可用。
- 3 条新进化：`回澜斩 / 绞海双索 / 裂潮轮刃` 保留在 `EVOLUTIONS`（22 条）与 `_evoCardChoices`；`p18_gate` 武器/进化矩阵 **22/22** 全部生成并生效（18 武器 / 22 进化），分支进化 5 把武器定义通过。
- 8 件船体改造：`HULL_MOD_ORDER` 8 条与 `CONFIG.hullmods` 原样保留；`slots:[3,7]` 固定未改；10 局抽样与 648 机器人极少主动选择（40 局抽样 1 次），但内容/槽位/合法卡池均在（回归与 p18_gate 通过）。
- 潮涌：保留并小幅增强（阈值/时长/清场）；10 局抽样每局 3 次触发（`tenruns/runs10.md`）。
- 海王试炼：未改 `js/trials.js`；`p18_gate` 模式入口/规则相关 PASS；`test:regress` 全量通过（见 §7）。

## 7. 门禁（最终树，日志在 `docs/review/p21/cal/gates/`）

| 门禁 | 命令 | 结果 |
|---|---|---|
|构建门禁|`node tools/build-gate.mjs --skip-sim`|**PASS**：语法 127 文件 / 模块图 127 文件 359 条本地 import，缺失 0（模拟器重编译/console 按 `--skip-sim` 未验证）|
|文案数值|`node tools/check_text_values.mjs`|**PASS**：33 项，失败 0|
|打包裁剪|`node server/package-check.mjs`|**PASS**：忽略规则 24/24；主包 224 文件 · 3.73 MB（≤4.00 MB）；分包 92 文件 1.35 MB|
|P18 门禁|`python3 tools/p18_gate.py`|**PASS 22 / FAIL 0 / BLOCKED 0**（22/22 进化矩阵、5 把武器分支、5 船、648 可复跑等）|
|完整回归|`python3 tools/regress/run.py`|**PASS**：通过 737 项，失败 0 项；EXIT=0（完整档：20 局混合模式 + Monkey + 连续 10 局，未用 `--quick`）（完整档，未用 `--quick`）|
|648 复跑|`python3 tools/sim/run_sim.py`（本轮用同口径 `run_cal.py` 注入空 flags）|**90.1 / 63.0 / 27.1pp / 3.7 / 8.6pp / 65.02 / 65.02s / 0 errors**|

## 8. 未达标项 / 说明

- 四窗与首进化全部达标；无未达标项。`noitems 63.0%` 位于 59–63% 区间上沿（含上界，且满足任务目标 ≥59%）；未改阈值/口径。
- `build-gate --skip-sim` 按环境/指令跳过抖音模拟器重编译与 console 扫描（标未验证，未伪造）；真机未验。
- 648 官方 bot 几乎不主动选新武器/船体改造（已用 40 局 `hullmod_pick_probe.txt` 与 648 选取统计佐证），它们的手感/可用性由 `p18_gate`（22/22 进化矩阵、分支定义）、`test:regress` 全量与代码保留核验；未以「砍内容」换指标。
- 契约层在 648 标准单人 `Game` 不可达（`contracts_probe.txt`），归因贡献 0，未改契约实现。

## 9. 证据清单（`docs/review/p21/cal/`）

- `648-before-summary.json` / `648-before-report.md`、`648-final-summary.json` / `648-final-report.md`、`648-compare.md`、`648-final.log`
- `attribution/`：`attribution-table.md`、`summary-{base,noNewWeapons,noNewEvolutions,noHullmods,noSurge,noFormations,noBossPhase2}.json`、同名 `.log`、`contracts_probe.txt`、`hullmod_pick_probe.txt`
- `rounds/`：`rounds-table.md`、`summary-r1..r7.json`、`r1..r7.log`
- `tenruns/`：`runs10.md`、`runs10.json`（10 局抽样日志）
- `gates/`：`build-gate.txt`、`check-text.txt`、`check-pack.txt`、`p18-gate.txt`、`regress-full.txt`
- `tools/`：`run_cal.py`（带 flags 注入的 648 驱动）、`analyze_attr.py`、`gen10.py`、`harness_10run.html`（仅抽样日志用，不改官方 `tools/sim/harness.html`）、`probe_contracts.py`、`probe_hullmods.py`

## 10. 推送与仓库证据

- 分支 `deliver/P21-CAL` 首次推送成功（**0 次重试、无 403**；`docs/review/p21/cal/push.txt`）：

```text
 * [new branch]      deliver/P21-CAL -> deliver/P21-CAL
   ff94589  fix(P21-CAL): 平衡重校准（1:05 保底/潮涌/道具与武器曲线，648 回到四窗）
```

- `git ls-remote`（`docs/review/p21/cal/ls-remote.txt`）：

```text
ff945897890d90894687fd53b95390749c6bf77c	refs/heads/deliver/P21-CAL
28244a074c7b9d66eeaa8784973392cf43709bac	refs/heads/main
18e60419d5fd2376e642ae8be492ae32bde9933f	refs/heads/p20/integration
```

- 报告/证据补录（docs-only）继续在同一分支 fast-forward 推送；未推 `main`、未推 `p20/integration`、未 force push、未动任何 tag/既有分支。PAT 仅经临时 `GIT_ASKPASS`（Username→`x-access-token`，Password→token）使用，未落盘、未进 remote URL / commit message / 报告 / 日志；临时脚本已删除。
