结论：PASS（5 张现有海图质量卡齐备；最弱 2 图珊瑚礁湖/沉船墓场完成实质返修；每图 1:30 时刻与 3 局节奏记录齐全；海流/落石可见性与碰撞一致；选择页写清规则/解锁/首次奖励；门禁全绿）

# P22-Q06 现有 5 张海图重做 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24`
- 分支：`deliver/P22Q-06`（从基线拉出；不 force、不推 `main` / `p20/integration`）
- 证据目录：`docs/review/p22q/06/`
  - `QUALITY_CARDS.md` 5 张质量卡
  - `before/` 返修前截图/录屏（5 图、海图选择页、珊瑚孢子、残骸打捞）
  - `after/` 返修后截图/录屏（5 图、5 图 1:30 时刻、海图选择页、珊瑚采下/洋流、慢速拖网、`mechanic_checks.json`）
  - `rhythm_before_15runs.json` / `rhythm_after_15runs.json` 每图 3 局节奏原始记录
  - `gate_*.txt` 门禁原始输出
- 边界：只改现有 5 图；**未新增第 6 图、未新增 Boss/敌人/货币/操作键**；未改 `js/levelup.js`、`js/menu.js`、`js/hud.js`、`js/config.js` 的 XP 与进化段。

## 1. 碰热文件（共享文件）

| 文件 | 改动段落 | 说明 |
|---|---|---|
| `js/game.js` | 仅 `_renderCurrents(ctx, cam)` | 洋流绘制边界改为与碰撞半宽一致（±`L.width` 边缘线 + 内带宽度）；**未动**主循环、输入、战斗、XP、Boss、暂停逻辑 |
| `js/sea.js` | 仅 `currentAt` 末尾 | 读取 `map._currentBoost`（1:30 时刻洋流加速 1.4×），无其他改动 |
| `js/worlddata.js` | 5 个 `REGIONS` 各加 `rule` 一行 | 海图选择页规则文案 |
| `js/worldmap.js` | `_drawRouteCard` / `_renderDetail` | 选择页展示规则、解锁状态、首次奖励（首通图纸+首通遗物）；不新增入口/不改布局结构 |

其余改动均在 Q06 所有权内：`js/mapbiome.js`、`js/biomegold.js`、新增 `js/biomemoments.js`。

## 2. 改动文件

- 新增：`js/biomemoments.js`（5 图 1:30 时刻表：88/90/92/90/94s）、`tools/p22q_06_evidence.py`、`tools/p22q_06_probe.py`
- 修改：`js/mapbiome.js`（珊瑚礁湖/沉船墓场返修、5 图 1:30 时刻、海况可见性与碰撞一致）、`js/biomegold.js`（珊瑚/浅滩/缺口洋流、打捞/深捞/浮货、落石半径参数）、`js/game.js`（洋流绘制）、`js/sea.js`（洋流加速读取）、`js/worlddata.js` / `js/worldmap.js`（海图选择页）
- 未改：`js/config.js`、`js/levelup.js`、`js/menu.js`、`js/hud.js`、`js/fish.js`、`js/biomeBoss.js`、`js/content.js`

## 3. 5 张海图质量卡（摘要，完整见 `QUALITY_CARDS.md`）

| 图 | 一句话规则 | 招牌海况/物件 | 敌人编队 | 1:30 时刻 | 路线选择 |
|---|---|---|---|---|---|
| 珊瑚礁湖 | 珊瑚是掩体也是陷阱：贴住花园采珊瑚开缺口洋流，浅滩会拖慢船 | 珊瑚花园/浅滩/单缺口单向洋流 | 鲱鱼环合围 | 88s 万珊瑚齐鸣 | 采珊瑚开洋流 vs 留掩体；顺缺口洋流 vs 内圈；浅滩直穿 vs 绕行 |
| 冰裂海峡 | 冰盖与浮冰可撞可打碎：碎冰开道并震鱼，冰流会推船改道 | 双海峡冰墙/漂移浮冰/可碎冰盖/冰流 | 梭鱼破冰冲锋 | 90s 冰峡回潮 | 撞冰开道 vs 绕冰墙；顺冰流 vs 逆流；贴冰盖抢补给 vs 先清鱼 |
| 渔村浅滩 | 浅滩拖船、渔屋可点燃：烧屋得补给并引鱼，1:30 退潮更好走 | 浅滩/可点燃渔屋/渔船目标 | 河豚电鳗交替 | 92s 渔火回潮 | 浅滩抄近路 vs 绕外圈；烧屋换补给 vs 留屋；救渔船 vs 清鱼 |
| 沉船墓场 | 残骸挡弹也挡路：慢速拖网打捞，深捞有怨气，洋流会带浮货 | 残骸掩体/慢速拖网/深捞预警/洋流浮货 | 铁甲护航鮟鱇 | 90s 沉船翻身 | 借残骸挡弹 vs 绕开；慢速拖网 vs 全速冲过；深捞 vs 收手；顺流捡浮货 |
| 深渊裂谷 | 沟心吸船、沟缘落石：贴沟缘采晶借上浮，换气时吸力倒转 | 同心断崖/向心吸力/落石(半径96)/裂谷晶 | 裂谷重压合围 | 94s 裂谷换气 | 贴沟缘采晶 vs 外圈；换气抢晶 vs 硬顶吸力；落石残骸做掩体 |

每图 40s 奇观 + 1:30 主时刻 = 不超过 2 个记忆点；时刻按 88/90/92/90/94s 错开。

## 4. 最弱 2 图判定与 before/after

按 3 局实跑数据选最弱 2 图：

| 图 | 返修前实测（`rhythm_before_15runs.json`） | 返修后实测（`rhythm_after_15runs.json` + `after/mechanic_checks.json`） |
|---|---|---|
| 珊瑚礁湖 | 采珊瑚 0/3；我方炮弹被珊瑚挡下并触发孢子，3 局事件伤害 40/43/49；缺口洋流无收益 | 炮弹穿珊瑚（`sporeFromBullet=0`）；鱼触珊瑚爆孢子（`sporeFromFish=1`）；停住 1.5s 采下并点亮缺口洋流（`doneT=1.5`，缺口 10 帧加速 6.3→15.6）；浅滩减速 `shallowVx=92`（初速 100）；88s 花潮退潮+缺口洋流加力+落 2 补给 |
| 沉船墓场 | 打捞 0/3（原速度阈值 65 < 船极速 150）；残骸仅被动挡弹；洋流无专属收益 | 慢速 vx=40 贴住 1.8s 完成第一网（`doneT=1.8, salvaged=1`）；全速 vx=172 立即清零（`holdAtFull=0`）；洋流浮货 1–3 件；90s 残骸挪位 + 12s 打捞双份免怨气；3 局中 `grave_c`/`grave_a` 分别在 74.0s / 124.5s 完成打捞目标（2/3） |

证据：
- 珊瑚礁湖 before：`before/map_lagoon.png`、`before/reef_coral_spore_before.webm`；after：`after/map_lagoon.png`、`after/reef_after_harvest.webm`、`after/moment_lagoon.png`。
- 沉船墓场 before：`before/map_abyss.png`、`before/graveyard_salvage_before.webm`（移动绕残骸 2.33s，`maxHold=0.47 < 1.8`、`salvaged=0`）；after：`after/map_abyss.png`、`after/graveyard_after_salvage.webm`、`after/moment_abyss.png`。

返修改动的决策（均非调伤害）：
1. 珊瑚礁湖：珊瑚由“挡我方炮弹+罚自己”改为“挡敌方弹幕 + 鱼触爆孢子伤鱼”；采珊瑚解锁缺口洋流加力（26→54、弧 0.5→0.72）；浅滩减速；88s 退潮/推鱼/落补给。
2. 沉船墓场：打捞由“停船 ≤65”改为“慢速 ≤132 拖网”；深捞前预警 + 1:30 双份免怨气；洋流带浮货；1:30 残骸挪位改写掩体位置。
3. 全图：1:30 时刻；海流绘制边界与碰撞半宽一致；裂谷落石绘制半径 96 与碰撞一致；裂谷吸力边界画环；选择页补规则/解锁/首次奖励。

## 5. 每图 3 局节奏记录（`rhythm_after_15runs.json`）

种子：珊瑚礁湖 scan0/3/6、冰裂海峡 scan29/77/89、渔村浅滩 scan2/7/10、沉船墓场 scan1/5/12、深渊裂谷 scan11/17/39。

| 图 | 局 | 结果/时长 | 击杀 | 目标完成 | 1:30 时刻 | 编队(s) | 存活段 10s 空档 |
|---|---|---|---|---|---|---|---|
| 珊瑚礁湖 | reef_a | 胜 180.0s | 736 | 未停住（受控 1.5s 可采） | 88.03 | 27/62/98/126 | 0 |
| | reef_b | 胜 180.0s | 734 | 133.01s | 88.02 | 28/62/98/126 | 0 |
| | reef_c | 胜 180.0s | 763 | 未停住 | 88.03 | 25/62/98/126 | 0 |
| 冰裂海峡 | ice_a | 胜 180.0s | 693 | 24.51s | 90.03 | 25/63/98/126 | 0 |
| | ice_b | 败 134.4s | 511 | 3.51s | 90.03 | 24/62/98/126 | 0 |
| | ice_c | 败 106.0s | 289 | 9.01s | 90.03 | 29/65/98 | 0 |
| 渔村浅滩 | village_a | 胜 180.0s | 695 | 46.52s | 92.03 | 25/64/98/126 | 0 |
| | village_b | 胜 180.0s | 748 | — | 92.03 | 24/62/98/126 | 0 |
| | village_c | 败 104.9s | 304 | — | 92.03 | 26/62/98 | 0 |
| 沉船墓场 | grave_a | 胜 180.0s | 650 | 124.53s | 90.02 | 24/68/98/126 | 0 |
| | grave_b | 胜 180.0s | 741 | — | 90.03 | 24/62/98/126 | 0 |
| | grave_c | 胜 180.0s | 760 | 74.02s | 90.03 | 26/62/98/126 | 0 |
| 深渊裂谷 | trench_a | 胜 180.0s | 717 | — | 94.03 | 27/62/98/126 | 0 |
| | trench_b | 胜 180.0s | 762 | 66.02s | 94.03 | 24/62/98/126 | 0 |
| | trench_c | 败 52.5s | 99 | — | — | 25 | 0 |

> 注：失败 3 局与基线同种子一致（ice_c/village_c/trench_c 基线也败），非本轮引入；存活段每 10s 击杀均 >0，无整段赶路。节奏结构为：0–24s 起、24–62s 压（首编队）、62–98s 爆（40s 奇观+62s 编队+1:30 时刻）、98–140s 压（第三/第四编队）、140–180s Boss 收尾。

## 6. 可见性与碰撞一致

`after/mechanic_checks.json`：

```json
{
  "reef": { "doneT": 1.5, "harvested": true, "gapSpeed": 15.6, "sporeFromBullet": 0, "sporeFromFish": 1, "shallows": 2, "shallowVx": 92.5 },
  "grave": { "doneT": 1.8, "salvaged": 1, "maxHold": 1.77, "moveMax": 132, "holdAtFull": 0, "drift": 1 },
  "visibility": { "fallRadius": 96, "fallUsesRadius": true, "currentEdgeHalfWidth": true, "currentCollisionHalfWidth": true, "trenchPullRing": true }
}
```

## 7. 海图选择页

`after/worldmap.png`：每张航路卡显示解锁状态与「首通图纸」；右侧详情显示「规则 / 奇观 / 异象池 / 首次奖励（首通图纸+首通遗物）/ 巨兽与修正」；未解锁显示解锁条件与进度；无“新图/困难”这类无解释标签。

## 8. 门禁

- `node tools/build-gate.mjs --skip-sim`：PASS（128 文件语法通过 / 360 条本地 import 缺失 0）— `gate_build.txt`
- `node tools/check_text_values.mjs`：PASS（33 项失败 0）— `gate_text.txt`
- `node server/package-check.mjs`：PASS（主包 225 文件 3.75MB ≤4.00MB；忽略规则 24/24）— `gate_pack.txt`
- `python3 tools/regress/run.py --quick`：PASS（608 项失败 0）— `gate_regress.txt`
- 648 复跑：见 §9（`gate_648.txt`）

## 9. 648 复跑（81 种子 × 4 流派 × 2 臂 = 648 局）

- 命令：`python3 tools/sim/run_sim.py --tag p22q06d --out docs/review/p22q/06/results_648.json --workers 4`
- 结果（`results_648.json` / `gate_648.txt`）：`errors=0`，`uniqueCoreBuildsAll=101`
  - items：**92.0%**（298/324）→ 落在 89–93 PASS
  - noitems：**63.0%**（204/324）→ 落在 59–63 PASS
  - 依赖差：**29.0pp** → ≤30 PASS
  - 流派极差：items 3.7pp / noitems 11.1pp；首进化中位 65.02s / 65.02s
- 对照基线（`docs/review/p21/INT2/summary-cal648.json`）：90.1% / 63.0% / 27.1pp → 变化 +1.9pp / 0.0pp / +1.9pp，均在门禁窗内。
