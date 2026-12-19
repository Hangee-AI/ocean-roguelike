结论：PASS

# P21-06 敌人角色化与编队 2.0 + 3 个新精英 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：tag `p20-rc2`（`5747608`）
- 分支：`deliver/P21-06`（从 `p20-rc2` 拉出）
- 实现/证据 commit：`6782550`（本报告为同分支后续 docs 提交）
- 首个提交前门禁：`build-gate --skip-sim` PASS、`check:text` 33/0、`check:pack` PASS（220 文件 3.94MB ≤4.00MB）、`p18_gate` 22/0/0、`test:regress --quick` 550/0；另新增 `test_p21_06` 29/29。
- 改动文件：
  - 新增：`js/enemyRoles.js`（4 类角色 + 3 个新精英定义/伤害窗口）、`js/enemyFormations.js`（4 编队 + 五图配比/招牌组合）
  - 修改：`js/fish.js`（角色/编队/新精英行为/预警/奖励/双人索敌）、`js/content.js`（仅 `fishDamageMul` 接入新精英伤害窗口，属敌人定义口径）、`tools/regress/run.py`（新增 `test_p21_06`）、证据脚本 `tools/p21_06_evidence.py`
  - 证据：`docs/review/p21/06/`（`enemy_composition_10runs.json`、`SUMMARY.md`、`new_elites.png`、`formation_demo.png`、`gate_static.txt`、`gate_browser.txt`）
- 共享文件：**未碰** `js/config.js`、`js/game.js`、`js/hud.js`、卡池/抽卡/升级流程/进化表/契约/船体改造/`js/pixelfx/**`；`js/content.js` 只改 `fishDamageMul` 这一敌人伤害入口（+1 import + 新精英倍率分支），无平衡数值改动。**无需主线补丁**。
- PAT：仅用临时 `GIT_ASKPASS`，脚本已删；未写入 remote URL / commit message / 报告 / 日志。

## 1. 必须交付对照

| # | 卡面要求 | 落地 | 证据 |
|---|---|---|---|
| 1 | 现有敌人整理成 4 类角色：追击、远程/区域、冲撞/蓄力、辅助/核心；每类有读招与应对 | `js/enemyRoles.js` 的 `ENEMY_ROLES` + `ROLE_BY_KIND`（12 种鱼全覆盖）；每类带 `read`/`counter`；运行时每条鱼写 `f.roleClass`，编队与统计按角色记账 | `enemy_roles` 回归 3 项；`enemy_composition_10runs.json` 的 `roles` |
| 2 | ≥4 种编队（包围/交替/护航/冲锋+远程），按海域/时间混入，不是每波同一种 | `enemyFormations.js` 定义 `encircle / alternating / escort / charge_ranged`；每图 4 个时间点 `24/62/98/126s` 轮转不同顺序；`_updateFormations` 按海域轮转 + 同屏上限约束；护航有跟随/连线，交替分两波，冲锋+远程分位 | `test_p21_06` 编队断言；10 局每局 `formations` 均 4 类；`formation_demo.png` |
| 3 | 3 个新精英/变体（至少 1 个改变站位/优先级），有专属提示和奖励，不换皮 | 令旗官 `warden`（外圈立旗、连结 5 条鱼回防加速；先斩旗，旗倒阵散回血 10% + 25 分/5 经验）；礁甲卫 `bulwark`（扎根占位、正面扇形 1s 预警、蓄力核心外露 1.25×、出招后 2s 易伤 1.4×；碎甲慢鱼 1.2s + 回血 6% + 30 分/4 经验）；断潮猎手 `reaver`（外圈换位、0.9s 车道突刺、突刺后 1.8s 易伤 1.45×；20 分/6 经验）。三者各有独立矢量形体与专属预警，不借用旧精英贴图 | `test_p21_06` 行为/伤害窗/奖励断言；`new_elites.png`；10 局均自然出现三类新精英 |
| 4 | 5 张地图不同敌人配比/招牌组合；取消纯“血厚伤高”敌人 | `BIOME_COMPOSITIONS` 五图各自 `signature`、`kindBoost`、`kindsByFormation`：礁湖「鲱鱼环合围」/冰海「梭鱼破冰冲锋」/渔村「河豚电鳗交替」/墓场「铁甲护航鮟鱇」/裂谷「裂谷重压合围」。新精英全部靠行为/弱点而非纯数值；原权重为 0 的鱼种保持 0 | `test_p21_06` 五图招牌/倍率/实际抽样五组各不相同；10 局实录 |
| 5 | 受击前可读预警；无不可躲全屏；死亡/受击明确 | 新精英蓄力有水面圈/扇形/车道虚线 + `eliteTell` 事件；攻击锁定后可走位躲；击杀/受击沿用/追加横幅、震屏与 `eliteBurst/eliteSplit` 提示；无全屏判定 | 回归行为测试；`new_elites.png`；`SUMMARY.md` 横幅日志 |
| 验收 | 5/5 地图各有不同配比；10 局敌群构成记录有差异；3 新精英不换皮；与 Boss/弹幕/机关不互遮；无新按钮；3 分钟节奏不破；双人不跳角色/不丢仇恨 | 10 局（5 图×2 种子）全部 4 编队触发、构成两两不同；编队只落 24/62/98/126s（避开 140s Boss 上涌），不新增按钮；双人索敌加 25% 滞后阈值 | `docs/review/p21/06/enemy_composition_10runs.json`、`SUMMARY.md`；`test_p21_06` 双人 2 项 |
| 边界 | 不新增第 6 Boss；不靠堆数量/血量；不做不可读秒杀 | 未动 Boss 列表；编队受 `cap+2` 约束且每队 3-6 只；新精英伤害均有预警窗与暴露窗 | 代码 diff / 10 局统计 |

## 2. 10 局敌群构成摘要（完整 JSON 见证据）

| # | 种子 | 海域 | 招牌组合 | 编队（4 类/局） | 新精英 |
|---|---|---|---|---|---|
| 1 | scan0 | 珊瑚礁湖 reef | 鲱鱼环合围 | encircle/alternating/escort/charge_ranged | warden, reaver |
| 2 | scan3 | 珊瑚礁湖 reef | 鲱鱼环合围 | encircle/alternating/escort/charge_ranged | warden, reaver |
| 3 | scan29 | 冰裂海峡 ice | 梭鱼破冰冲锋 | alternating/encircle/charge_ranged/escort | reaver, bulwark |
| 4 | scan77 | 冰裂海峡 ice | 梭鱼破冰冲锋 | alternating/encircle/charge_ranged/escort | reaver, bulwark |
| 5 | scan2 | 渔村浅滩 village | 河豚电鳗交替 | encircle/alternating/escort/charge_ranged | warden |
| 6 | scan7 | 渔村浅滩 village | 河豚电鳗交替 | encircle/alternating/escort/charge_ranged | warden |
| 7 | scan1 | 沉船墓场 graveyard | 铁甲护航鮟鱇 | alternating/charge_ranged/escort/encircle | bulwark, warden |
| 8 | scan5 | 沉船墓场 graveyard | 铁甲护航鮟鱇 | alternating/charge_ranged/escort/encircle | bulwark, warden |
| 9 | scan11 | 深渊裂谷 trench | 裂谷重压合围 | encircle/alternating/charge_ranged/escort | warden, bulwark, reaver |
| 10 | scan17 | 深渊裂谷 trench | 裂谷重压合围 | encircle/alternating/charge_ranged/escort | warden, bulwark, reaver |

> 以上为浏览器无头模拟（真实 `js/game.js`/`js/fish.js`，非真机）；10 局 `ok=true`、构成两两不同，5 图招牌/倍率/实际抽样均不同。第 9 局 129.17s 沉船结束（构成记录仍完整），其余 9 局跑满 180s。具体鱼种计数、每队 kinds/roles、Top3 占比见 `enemy_composition_10runs.json` 与 `SUMMARY.md`。

## 3. 门禁输出（原文）

`node tools/build-gate.mjs --skip-sim`
```
[1/4] 语法解析 123 个文件 通过
[2/4] 模块图 123 个文件 / 349 条本地 import，缺失 0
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
发布包：220 文件 · 3.94 MB（主包，上限 4.00 MB）
体积构成：.js 3.04MB/123  .png 0.41MB/85  .woff2 0.28MB/2  .jpg 0.16MB/3  .json 0.05MB/4
分包：92 文件 · 1.35 MB（assets/art，独立/按需加载）
PACK CHECK: PASS（根点文件、docs/、.shots/、_sim/、tools/、server/、js.bak/、开发页与中间件均已排除）
```

`python3 tools/p18_gate.py`（节选）
```
P18 门禁汇总：PASS 22 / FAIL 0 / BLOCKED 0
```

`python3 tools/regress/run.py --quick`（节选）
```
通过 550 项，失败 0 项
```
其中新增 `P21-06` 专属用例 29 项全过（含 4 角色/4 编队/3 新精英行为+伤害窗+奖励/五图抽样差异/双人索敌不跳角色）。完整输出见 `docs/review/p21/06/gate_static.txt`、`docs/review/p21/06/gate_browser.txt`。

## 4. 兼容与回退说明

- 无新操作按钮、无新货币/系统；所有新行为在 `FishSchool` 内按既有 `events`/`ship`/`fish` 接口完成，`config.js` 与 `game.js` 零改动。
- 新精英仍走 `kind='elite'` 路径：既有 `eliteSpawn` 提示、30% 精英掉落、击杀震屏、图鉴/存档统计全部沿用；新精英词缀在运行时并入 `CONFIG.fish.affixes`（不落盘改文件），旧 6 词缀保持原 key 与概率池顺序。奖励采样：`hp 50→61.61`（+10% 最大船体）、`score 0→25`、横幅「令旗官倒下 · 旗阵溃散，船体回复 10%」。
- 新精英攻击均有明确前摇/锁定后走位窗口；不与 Boss 阶段（140s 起）抢占编队时段（编队最晚 126s），不产生全屏不可躲伤害。
