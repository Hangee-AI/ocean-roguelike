结论：PASS（5 Boss 打法卡齐备；最弱 2 Boss 珊瑚礁母/焚村海妖完成返修，移除“贴内圈站桩无敌”与“无预警渔屋扣血”；敌人池 12 类逐类审计并重做最弱 5 类；屏外/同屏组合/出生点/暂停恢复公平性落地；3 局死亡原因可追溯；门禁全绿）

# P22-Q07 现有 5 个 Boss 与敌人重做 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24`
- 分支：`deliver/P22Q-07`（从基线拉出；不 force、不推 `main` / `p20/integration`）
- 证据目录：`docs/review/p22q/07/`
  - `BOSS_CARDS.md` 5 Boss 打法卡 + 3 局死亡追溯
  - `ENEMY_AUDIT.md` 敌人角色表、淘汰/重做清单、公平性
  - `before/` `boss_probe.json`、`reef_before.png`、`village_before.png`
  - `after/` `boss_probe.json`、`mechanic_checks.json`、`boss_rush.json`、`reef_after.png`、`village_after.png`、`boss_{reef,ice,village,graveyard,trench}.webm`
- 边界：只修现有 5 Boss / 现有 12 类敌人；**未新增第 6 Boss、未新增敌人**；未改 `js/levelup.js`、`js/menu.js`、`js/hud.js`、`js/config.js` 的 XP 与进化段。

## 1. 碰热文件（共享文件）

| 文件 | 改动段落 | 说明 |
|---|---|---|
| `js/game.js` | `onShow`（0.6s 恢复缓冲）、`closePause`（0.6s 恢复缓冲）、`_startRunNow`（清缓冲）、主循环 `phaseParams.bossBusy` + grace 期间跳过鱼群/Boss/鲨鱼更新 | 仅暂停恢复公平性与 Boss 同屏组合上限；**未动**输入、移动、武器、XP、升级、海图 |
| `js/content.js` | `FISH_BEHAVIOR.armored`、`FISH_AI.angler/poison/siphon/herald`、`fishDamageMul`、`BIOME_BOSSES.reef/village` 文案与 `fire.hutWarn` | 敌人/ Boss 定义；未改任何武器/鱼/道具/经济数值 |

其余改动均在 Q07 所有权内：`js/biomeBoss.js`、`js/bossPhase2.js`、`js/fish.js`、`js/enemyRoles.js`、`js/enemyFormations.js`。

## 2. 改动文件

- 修改：`js/biomeBoss.js`（reef 内圈震击 + 红色预警；village 渔屋 1.2s 红圈预警/清重复扣血/力竭清火；`_drawHazards` 渔屋预警圈）、`js/bossPhase2.js`（reef/village 二阶段规则/文案）、`js/content.js`（Boss 文案/参数、敌人重做参数、`fishDamageMul` 易伤窗）、`js/fish.js`（5 类敌人重做、屏外攻击门控、安全出生点、Boss 期间攻击预算上限）、`js/enemyRoles.js`（poison 归远程、`KIND_AUDIT` 审计表）、`js/enemyFormations.js`（编队纳入重做敌人）、`js/game.js`（暂停恢复缓冲 + bossBusy）
- 证据脚本：`tools/p22q_07_evidence.py`

## 3. 5 Boss 打法卡（摘要，完整见 `BOSS_CARDS.md`）

| Boss | 一句话身份 | 一阶段规则/攻击 | 二阶段新规则/攻击 | 安全窗口 | 反制 | 转阶段演出 |
|---|---|---|---|---|---|---|
| 珊瑚礁母 reef | 把整片环礁活过来的守门者 | 内圈震击；扇形/对向礁刺 | 三向礁刺轮转+礁柱再生；三向/对向/扇形 | 每轮力竭 1.9s（+0.30s），力竭才贴核心 | 红扇区/内圈红环退出，柱后掩体，力竭贴核心 | bossRage + bossPhase_reef + 0.75s 震动/推镜 + 新柱舞台提示 |
| 冰海巨鲸 ice | 浮冰下的旧神 | 直线冲锋+冰棱落点 | 冰川奔涌（冲锋+沿路落冰）+新浮冰；冲锋/落冰轮转 | 撞浮冰僵直 1.1s + 力竭 2.0s | 横切冲锋线，引撞浮冰换僵直 | bossRage + bossPhase_ice + 新浮冰舞台提示 |
| 焚村海妖 village | 回来点第二次火的灰烬哭腔 | 火圈落点+火墙推进；燃屋 96 红圈 | 十字火墙+密火圈+1.2s 预警燃屋；十字/火圈/火墙 | 力竭 1.9s（+0.30s）且火势回落清火区 | 离火圈/墙线/渔屋红圈，退斜角象限，力竭贴核心 | bossRage + bossPhase_village + 渔村二次烧起提示 |
| 沉船缝合怪 graveyard | 万船的缝合者 | 三线舷炮+铁锚落区；残骸挡弹 | 五线齐射+锚落+1+残骸挪位；五线/锚/三线 | 力竭 1.95s（+0.30s）；残骸背后/炮线射缝 | 借残骸挡弹/穿射缝，锚落圈先出再移 | bossRage + bossPhase_graveyard + 残骸拖移提示 |
| 裂谷之喉 trench | 沟底的咽喉 | 持续吸力+环形冲击(72–280)+吐石 | 狂潮吸噬（吸力×1.35+环击落石）+塌岩；环击/落石 | 力竭 1.9s（+0.30s）；贴喉口/退外圈 | 别停环带；吸力强先外切/贴喉口；落石引空处 | bossRage + bossPhase_trench + 沟缘再塌提示 |

## 4. 最弱 2 Boss 判定与 before/after

按实跑探针（`before/boss_probe.json`）选最弱 2 个：

| Boss | 返修前问题 | 返修后实测（`after/boss_probe.json`） |
|---|---|---|
| 珊瑚礁母 reef | 贴内圈 40px 全程 0 伤害（hug hits=0 hp=116）→ 纯站桩输出；三招都是同一扇形几何 | 贴内圈吃内圈震击（hug hits=2 hp=103.4，`innerShocks=2`）；躲招样本仍 0 伤（light hp=116）；`after/reef_after.png` 可见内圈红色震击预警 |
| 焚村海妖 village | 轻伤躲招脚本 0 次命中却掉 10 HP（116→106）：BOSS 在 `_updateTerrain` 无预警/无来源直接扣燃屋伤害，且与地图海况重复 | light hits=0 hp=116；3 次 `hutWarn` 先于 3 次 `hutIgnite`（1.2s 预警）；`after/village_after.png` 可见 96 半径红圈+进度弧；力竭清火区（hug hp=105.5） |

证据：`before/reef_before.png`、`before/village_before.png`、`before/boss_probe.json`；`after/reef_after.png`、`after/village_after.png`、`after/boss_probe.json`、`after/mechanic_checks.json`。

返修改动（均非调伤害）：
- reef：`_sectorStrike` 内圈由“跳过”改为“内圈震击”并推 `bossInnerShock`；`_drawTelegraph` 内圈由绿色安全圈改为红色危险圈+进度；文案/二阶段规则同步“力竭才贴核心”。
- village：删除 BOSS `_updateTerrain` 燃屋直接扣血（避免无来源/重复结算）；燃屋改 `_warnHut` 1.2s 红圈预警后 `hutIgnite`；`_drawHazards` 绘制 96 半径危险圈+进度弧；`_endStrike` 清空 BOSS 火区给力竭安全窗。

## 5. 敌人池审计与淘汰/重做（完整见 `ENEMY_AUDIT.md`）

- 12 类敌人逐类列出 6 个职责标签（追击/远程/冲撞/支援/区域/自爆）与运行时 4 大类映射；保留 7 类、**重做 5 类**（armored / poison / angler / siphon / herald），淘汰 0 类（保留图鉴/编队/成就链），淘汰旧 angler 墨水弹招式。
- 5 类重做验证（`after/mechanic_checks.json`）：
  - armored：`exposeMax=1.57`，`mulBrace=0.35` / `mulExpose=1.35`
  - poison：`tell=true`、`pool=true`、`maxZone=1`、`exposeMax=1.4`、`mulExpose=1.35`、`deathPool=0`（淘汰贴脸挂毒/死亡毒池）
  - angler：`ink=0`、`exposeMax=2.0`、`mulExpose=1.35`
  - siphon：`zone=true`、`exposeMax=2.0`、`mulExpose=1.4`
  - herald：`exposeMax=1.8`、`exposeEvent=true`、`mulExpose=1.35`（脉冲后核心暴露）
- 编队：五图 `signature`/`kindBoost`/`kindsByFormation` 纳入重做敌人，仍保持 4 类编队、4 个时间点、五图构成两两不同（P21-06 回归通过）。

## 6. 刷怪公平性

| 要求 | 落地 | 实测 |
|---|---|---|
| 屏外攻击有预警 | 远程/冲撞/自爆/区域起手前 `_inView`（视野+40px）；编队入场 1.1s `spawnTell`；Boss `_drawOffscreenCue` + `bossTelegraph` | `eelOffscreen=0` / `eelOnscreen=0.09` |
| 同屏不可躲组合上限 | Boss rise/telegraph/strike 时 `phaseParams.bossBusy=true`，鱼群攻击预算上限压到 1；编队最晚 126s < Boss 140s | `bossBusy: free=4 / capped=1` |
| 出生点不在脚下 | `_safeSpawnPoint` 边缘/爆发 ≥150/170px，编队 300–420px，召唤 ≥90px | `minDistEdge=415` |
| 暂停恢复不偷袭 | `closePause`/`onShow` 0.6s `_resumeGrace`，冻结鱼群/Boss/鲨鱼 | `grace=0.60 / graceAfter=0.57` |
| 精英词缀可见提示/解法 | 8 词缀环色 + `eliteTell` + tip + 伤害窗；3 新精英独立形体 | P21-06 回归通过 |
| Boss Rush 复用现有 5 Boss | `boss_rush.json`：5 Boss `trial:true` 复用同一 `BiomeBoss`，5/5 击杀、5/5 进入二阶段、轻伤 0 命中；P21-07 trial 复用用例通过 | `after/boss_rush.json`：`allKilled=true` |

## 7. 3 局死亡原因追溯（真实 `BiomeBoss.update`，站桩不躲招）

| # | Boss | 用时 | 预警 → 命中 → 死亡 | 失误原因 |
|---|---|---|---|---|
| 1 | reef | 6.5s | `bossTelegraph(sector)` → `shipHit(sector,7)` → `bossTelegraph(cross)` → `shipHit(cross,7)` | 站内圈/扇区不挪位 |
| 2 | village | 9.97s | `hutWarn`×2→`hutIgnite`×2 → `bossTelegraph(fireWall)` → `shipHit(fireWall,6)` → `bossRage(pyreCross)`+`hutWarn` → `hutIgnite` → `bossTelegraph(pyreCross)` → `shipHit(pyreCross,6)` | 站火墙/渔屋 96 红圈内 |
| 3 | trench | 6.6s | `bossTelegraph(ring)` → `shipHit(ring,7)` → `bossTelegraph(voidFalls)` → `shipHit(voidFalls,7)` | 站 72–280 环带/落石圈内 |

原始日志：`after/boss_probe.json.deathTraces`。

## 8. 门禁

- `node tools/build-gate.mjs --skip-sim`：PASS（127 文件语法通过 / 359 条本地 import 缺失 0）— `gates/build.txt`
- `node tools/check_text_values.mjs`：PASS（33 项失败 0）— `gates/text.txt`
- `node server/package-check.mjs`：PASS（主包 224 文件 3.75MB ≤4.00MB）— `gates/pack.txt`
- `python3 tools/regress/run.py --quick`：PASS（608 项失败 0，含 P21-06 29 项 / P21-07 40 项）— `gates/regress.txt`
- 648 复跑：见 §9（`gates/648.txt` / `gates/results_648.json`）

## 9. 648 复跑（81 种子 × 4 流派 × 2 臂 = 648 局）

- 命令：`python3 tools/sim/run_sim.py --tag p22q07f --out docs/review/p22q/07/gates/results_648.json --workers 4`
- 结果：`errors=0`，`uniqueCoreBuildsAll=107`
  - items：**89.2%**（289/324）→ 89–93 PASS
  - noitems：**62.3%**（202/324）→ 59–63 PASS
  - 依赖差：**26.9pp** → ≤30 PASS
  - 首进化中位：65.02s / 65.02s；流派极差：items 5.0pp / noitems 17.3pp（noitems control 50.6% 偏低，为本轮已记录的残余波动；不阻塞 89–93 / 59–63 / ≤30 三项硬窗）
- 对照基线（`docs/review/p21/INT2/summary-cal648.json`）：90.1% / 63.0% / 27.1pp → 变化 −0.9pp / −0.7pp / −0.2pp。
