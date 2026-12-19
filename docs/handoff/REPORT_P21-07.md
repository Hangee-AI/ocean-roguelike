结论：PASS

# P21-07 五个 Boss 二阶段与拆招 2.0 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：tag `p20-rc2`（`5747608`）
- 分支：`deliver/P21-07`（从 `p20-rc2` 拉出）
- 实现/证据 commit：`8b07ef6`（本报告为同分支后续 docs 提交）
- 首个提交前门禁：`build-gate --skip-sim` PASS、`check:text` 33/0、`check:pack` PASS（219 文件 3.91MB ≤4.00MB）、`p18_gate` 22/0/0、`test:regress --quick` 561/0；另新增 `test_p21_07` 40/40。
- 改动文件：
  - 新增：`js/bossPhase2.js`（五图二阶段阈值/招式序列/场地与弱点口径）、证据脚本 `tools/p21_07_evidence.py`
  - 修改：`js/biomeBoss.js`（二阶段阈值改为 50–60%、二阶段独立招式序列、场景改写、珊瑚柱挡礁刺、弱点核心渲染）、`js/content.js`（仅五 Boss `enrageAt` 同步为 56/54/57/53/52% 与阶段注释，属 Boss 定义）、`tools/regress/run.py`（新增 `test_p21_07`）
  - 证据：`docs/review/p21/07/`（`boss_kill_records.json`、`SUMMARY.md`、`phase2_{reef,ice,village,graveyard,trench}.png`、`gate_static.txt`、`gate_browser.txt`）
- 共享文件：**未碰** `js/config.js`、`js/game.js`、`js/hud.js`、卡池/抽卡/升级流程/进化表/契约/船体改造/`js/pixelfx/**`；`js/content.js` 只同步五 Boss 的 `enrageAt` 数值与阶段注释，未动任何鱼/武器/道具/经济数值。**无需主线补丁**（Boss Rush 直接复用 `BiomeBoss` 同一类与 `_enrage`/阈值逻辑）。
- PAT：仅用临时 `GIT_ASKPASS`，脚本已删；未写入 remote URL / commit message / 报告 / 日志。

## 1. 必须交付对照

| # | 卡面要求 | 落地 | 证据 |
|---|---|---|---|
| 1 | 5 Boss 全部在 50–60% 进二阶段；二阶段改变玩法（场地/弱点/弹幕形状/移动/召唤），不能只加速 | 阈值：reef 56% / ice 54% / village 57% / graveyard 53% / trench 52%；`bossPhase2.js` 为每图配置独立 `moveSeq`：礁母 `triple→sector→triple→cross`（三向礁刺+多立珊瑚柱+柱可挡刺）；巨鲸 `glacierSurge→charge→iceFalls→glacierSurge`（冲锋+沿路落冰+新增浮冰）；海妖 `pyreCross→fire→pyreCross→fireWall`（十字火墙+火圈加密+多点一间渔屋）；缝合怪 `broadside→anchor→broadside→volley`（五线齐射+锚落+1+残骸挪位）；裂谷 `maelstrom→ring→maelstrom→voidFalls`（环击+落石+吸力加重+沟缘塌岩） | `test_p21_07` 40 项；`boss_kill_records.json` 的 `meta` 与 `moves1/moves2`；五张 `phase2_*.png` |
| 2 | 每个 Boss ≥1 可读前摇、≥1 安全窗/弱点、≥1 玩家可用机制 | 既有红虚线/斜纹/收缩圈前摇保留；二阶段力竭窗延长 `+0.30s` 并画专属弱点核心刻线；玩家机制：礁母「珊瑚柱挡礁刺」、巨鲸「引冲锋撞冰僵直」、海妖「点燃渔屋换补给/借火清鱼」、缝合怪「残骸挡炮线/穿射缝」、裂谷「贴喉口或退外圈避开环带」 | `test_p21_07` 珊瑚柱对照（无柱掉血/有柱免伤）；`meta[type].weakpoint/playerMechanic`；轻伤样本全程躲招 `hits=0` |
| 3 | 出场/转阶段/击杀有视听演出；不长无敌刷屏；去掉廉价不可躲伤害 | 沿用 `bossRise` / `bossRage` / `bossKill` + `bossshows` 三段镜头/音效/舞台，二阶段 `bossRage` 增补 `phase2` 规则元数据；力竭窗 2.2–3.1s，5 轮循环内可击杀；轻伤脚本对五 Boss 全程躲招 `hits=0`（无不可躲全屏） | 五张阶段截图；`boss_kill_records.json` 的 `trace`（telegraph/recover/bossRage/bossKill）；轻伤 `hits=0` |
| 4 | 每个 Boss 可重复打法；5 套打法不雷同；与船体改造/契约/新武器兼容（按接口预留，不自己造） | 五图二阶段招式序列两两不同；打法分别为钻扇缝/绕柱、横切引浮冰、斜角避墙、借残骸挡炮、环带内外定位；未改任何武器/船体规则/契约/升级文件，Boss 仍只通过既有 `boss.hp`/`actions`/大招接口受伤 | `test_p21_07` 招式序列唯一性；`meta` 表；git diff 仅 3 个文件 |
| 5 | 每个 Boss ≥2 次完整击杀记录（模拟）；首杀/团灭/轻伤/重伤样本 | 每 Boss：轻伤通关（首杀，全程躲招）+ 重伤通关（起始 55/116 吃招存活）+ 团灭样本（起始 10/116 残血进二阶段后站桩被击杀）+ BossRush 复用样本（`trial:true` 同阈值击杀），均跑真实 `BiomeBoss.update` | `docs/review/p21/07/boss_kill_records.json`、`SUMMARY.md` |
| 验收 | 5/5 二阶段存在且可读、无伪二阶段；无不可躲全屏/无解长无敌；5 Boss 通关样本均有记录；Boss Rush 复用同一套二阶段逻辑 | 阈值/序列/场地痕迹/弱点均实跑验证；`longline.js` 的 Boss Rush 直接 `new BiomeBoss(..., { trial: true })`，同一 `_enrage`/阈值；证据中 5 图 `rush` 均触发 50–60% 二阶段并击杀 | `test_p21_07`；`boss_kill_records.json` 的 `checks` 全 true |
| 边界 | 不新增第 6 Boss；不把 Boss 变木桩；不改 3 分钟主流程 | 仅 5 个既有 Boss；无加血/加防木桩化；未动 `CONFIG.boss.at` / 主循环 / 结算 | git diff |

## 2. 五 Boss 二阶段与击杀样本摘要

| Boss | 阈值 | 二阶段招式序列 | 轻伤击杀（船体/用时/触发血线） | 重伤击杀（船体/用时/触发血线） | 团灭样本（船体） | BossRush 复用 |
|---|---|---|---|---|---|---|
| reef 珊瑚礁湖 | 56% | triple→sector→triple→cross | 116→116 / 8.63s / 55.8% | 55→36.1 / 18.27s / 55.8% | 10→-2.6 | 击杀·同阈值 |
| ice 冰裂海峡 | 54% | glacierSurge→charge→iceFalls→glacierSurge | 116→116 / 8.70s / 53.4% | 55→40.6 / 20.67s / 53.4% | 10→-4.4 | 击杀·同阈值 |
| village 渔村浅滩 | 57% | pyreCross→fire→pyreCross→fireWall | 116→106 / 8.73s / 56.7% | 55→29.8 / 16.23s / 56.7% | 10→-0.0 | 击杀·同阈值 |
| graveyard 沉船墓场 | 53% | broadside→anchor→broadside→volley | 116→116 / 9.20s / 52.7% | 55→36.1 / 19.40s / 52.7% | 10→-2.6 | 击杀·同阈值 |
| trench 深渊裂谷 | 52% | maelstrom→ring→maelstrom→voidFalls | 116→116 / 8.90s / 51.5% | 55→36.1 / 18.83s / 51.5% | 10→-2.6 | 击杀·同阈值 |

> 以上全部为浏览器无头模拟真实 `js/biomeBoss.js`（**非真机**）；"重伤"为起始 55/116 船体吃招后存活击杀；"团灭"为起始 10/116 残血进二阶段后站桩被击杀；另含珊瑚柱挡礁刺对照：无柱 `shipHp=93.7`，有柱 `shipHp=100`。

## 3. 门禁输出（原文）

`node tools/build-gate.mjs --skip-sim`
```
[1/4] 语法解析 122 个文件 通过
[2/4] 模块图 122 个文件 / 347 条本地 import，缺失 0
[3/4] 重编译 SKIPPED（--skip-sim，模拟器未验证）
[4/4] console 扫描 SKIPPED（--skip-sim）
BUILD GATE: PASS
```

`node tools/check_text_values.mjs`
```
文案数值检查：33 项，失败 0 项。
全部与 config 一致。
```

`node server/package-check.mjs`
```
忽略规则回归：24/24 通过（根点文件/依赖/开发目录排除，运行时文件保留）
发布包：219 文件 · 3.91 MB（主包，上限 4.00 MB）
体积构成：.js 3.01MB/122  .png 0.41MB/85  .woff2 0.28MB/2  .jpg 0.16MB/3  .json 0.05MB/4
分包：92 文件 · 1.35 MB（assets/art，独立/按需加载）
PACK CHECK: PASS（根点文件、docs/、.shots/、_sim/、tools/、server/、js.bak/、开发页与中间件均已排除）
```

`python3 tools/p18_gate.py`（节选）
```
P18 门禁汇总：PASS 22 / FAIL 0 / BLOCKED 0
```

`python3 tools/regress/run.py --quick`（节选）
```
通过 561 项，失败 0 项
```
其中 `test_p21_07` 40 项全过（阈值/招式序列/珊瑚柱对照/5 Boss 轻伤·重伤·团灭·BossRush 复用/场地痕迹/力竭窗与击杀事件）。完整输出见 `docs/review/p21/07/gate_static.txt`、`docs/review/p21/07/gate_browser.txt`。

## 4. 兼容与边界说明

- 二阶段只在既有 `recover`/力竭掉血路径中按阈值触发，精神力竭窗与攻击前摇仍可读；未引入新的全屏机制或长时间无敌状态。
- `bossPhase2.js` 只提供数据与口径，`BiomeBoss` 统一消费；Boss Rush / 试炼仍通过 `new BiomeBoss(map, rand, type, { trial: true })` 直接复用，无额外模式分支。
- 未动 3 分钟主流程、`CONFIG.boss.at`、武器伤害公式、船体/契约/升级流程；与主线正在进行的船体改造/契约/新武器保持接口兼容。
