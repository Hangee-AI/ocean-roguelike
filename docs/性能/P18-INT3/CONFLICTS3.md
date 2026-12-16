# P18-INT3 合流冲突与接线清单

- 基线：`/trae/shared/agv2_61d84177bf03fe6348c895adf254f045a8a97687/P18-INT2/P18-INT2.bundle` → `p18/integration2` @ `f7cefb4`，切 `p18/integration3`。
- 合并顺序：**E2R `e85e4c1` → B5 `8ae6770` → A7 `9161f0e` → B6R `f45769e`（只取 diff）**。
- 所有冲突均在文件边界解决，未跳过任何一条；每条合后即时 `node tools/build-gate.mjs --skip-sim` 均 PASS。

| # | 线 | 分支头 | 集成提交 | 冲突文件 |
|---|---|---|---|---|
| 1 | E2R | `e85e4c1` | `9a0a895` | `js/biomeBoss.js`、`js/fauna.js`、`js/fish.js`、`js/game.js`、`js/menu.js`、`js/seabed.js`、`js/seagl.js`、`js/ship.js`、`js/weapons.js`；另 `.gitignore` 被分支删除需还原 |
| 2 | B5 | `8ae6770` | `6a11ed5` | `js/contracts.js`（add/add）、`js/fish.js`、`js/game.js`、`js/longline.js`、`js/menu.js`、`tools/regress/run.py` |
| 3 | A7 | `9161f0e` | `af8e752` | `js/achievements.js`、`js/archive.js`、`js/longline.js`、`js/menu.js`、`js/result.js` |
| 4 | B6R | `f45769e`（父 `6bbb2e3`） | `98d6ec6` + `4f8b2b2` + `ad63edf`（cherry-pick 只取 diff） | `js/config.js`（与 B4 新道具插入位置相邻） |
| — | 合后接线 | — | `49c6f3b`、`56add9a` | B5 `ContractBoard` 与 A6 `Contracts` 属性名冲突；A7 终局与 B1 `_resultStats` 重名方法 |

## 1. E2R `e85e4c1`（父 `7464c63` @ E3 `c82bfaf`）

合并提交：`9a0a895`。E2R 基于 E3，较 `integration2` 缺少 INT2 之后的 7 条线；按「保留 INT2 玩法/功能 + 并入 E2R 视觉语言」逐文件解决。

| 文件 | 冲突内容 | 解决 |
|---|---|---|
| `js/game.js` | import 二选一 | 同时保留 `feedback.js`（C1）与 `artstyle.js`（E2R）导入 |
| `js/fauna.js` | `KIND_LOOK` 9 鱼识别色 vs B4 3 新鱼 | 9 鱼取 E2R「暗潮绘本」色板；保留 `rammer/siphon/herald` 三条 B4 新鱼 |
| `js/fish.js` | import；受击闪色 | 同时保留 `fishDamageMul/applyStatus` 与 `artstyle` 导入；闪色取 E2R `#F2C0A6` |
| `js/menu.js` | `_buildShipRoster`：HEAD 5 船含蓝图船 vs E2R 3 船 + 手动 push 蓝图船 | 取 HEAD 5 船/蓝图船/`_shipDefOwned`/`_normalizeShip`/`currentShipId`；另把 `CONFIG.ships` 中 `ship_icebreaker/ship_fisher` 的 `art` 接到 E2R 新增 `shipIcebreakerHull/shipFisherHull` |
| `js/seabed.js` | 分帧海床预计算 vs E2 色板覆盖 | 保留 HEAD 列插值预计算；海床色取 `art.* || pal.* || cfg.*` 兼容两层 |
| `js/seagl.js` | 无 WebGL 兜底（HEAD `ok=false` 空壳 vs E2R `_2d` 纸本海面） | 合并：保留 `this.ok` 与 try/catch；取不到 GL 时同时初始化 `_2d` 纸本海面后返回；成功路径末尾维持 `this.ok=true` |
| `js/ship.js` | HEAD 新武器（trawl/depthcharge/whaleoil）绘制 vs E2R 灯船注释 | 保留 HEAD 三件新武器绘制，注释取 E2R「铜绿大光晕」 |
| `js/weapons.js` | 14 处：引雷/鲸歌/船首弩配色与 A4 分支形态 | 引雷与鲸歌取 E2R 色板/透明度但保留 A4 分支色（`hunt/wcol`）；保留 HEAD 猎首重弩锁定框/锚链/重矢渲染，普通弩矢取 E2R 墨线+纸芯风格；补 `const wa = WEAPON_ART.ballista` |
| `js/biomeBoss.js` | 5 处：B3 多招式前摇 vs E2R 危险区统一语言；火圈/落石/齐射 | `_drawTelegraph` 以 HEAD 的全招式分派（sector/cross/triple/charge/glacierSurge/fire/fireWall/pyreCross/volley/broadside/ring/maelstrom）为骨架，全部改用 E2R `dangerPath/dangerDisc` 红虚线+斜纹+呼吸，并保留进度/收缩/安全圈提示；`_drawVolley`/火圈/落石取 E2R 警示红并保留 HEAD 的冰晶/锚/落石中心符（改为 `WARN.hatch`） |
| `.gitignore` | E2 提交 `7464c63` 删除了 `.gitignore` | 还原 HEAD `.gitignore`，不随分支回退 |

合后：`build-gate --skip-sim` PASS（105 文件 / 267 import）。

## 2. B5 `8ae6770`（父 `e056ca2`）

合并提交：`6a11ed5`。

| 文件 | 冲突内容 | 解决 |
|---|---|---|
| `js/contracts.js` | add/add：HEAD 为 A6 潮汐契约（`Contracts`/`ContractGame`，910 行），B5 为深海契约（`CONTRACT_DEF`/`ContractBoard`，211 行） | 两套实现均保留：HEAD 全文在前，B5 `CONTRACT_DEF/ContractBoard` 附在后（去重重复 `rng` import）；入口分别经 `ContractGame`（A6）与 `longline._makeContracts`（B5） |
| `js/fish.js` | B4 裂礁鱼冲撞/藤壶 vs B5 灯船 Lv5 减伤 | 两者都保留（B5 减伤先结算，再走 B4 冲撞/藤壶） |
| `js/game.js` | 事件更新守卫 vs B5 契约板更新 | 合并为 `runEvents` 守卫保持不变 + `contractBoard.update(dt, this)` |
| `js/longline.js` | imports；状态显示（B1 模式 / B5 潮位后缀）；结算（B1 模式 / B5 潮位倍率）；pending 快照字段 | imports 合并；状态显示先走 B1 再拼潮位后缀；`_finishRun` 保留 HEAD B1 结算分支，其后独立应用 B5 潮位遗物/分数倍率与提示；pending 同时写入 B1/B5 字段 |
| `js/menu.js` | 设置/船坞按钮 | 保留 `showFeedback=false`（C1）与船坞打开时 `archive.reload()` |
| `tools/regress/run.py` | `--only` 列表与调度 | 合并为 `...,b5,e5,d3,c4,...`，同时执行 `test_p18_c4` 与 `test_b5_longline` |

合后：`build-gate --skip-sim` PASS（107 文件 / 275 import）。

### 2.1 合后接线（`49c6f3b`）

B5 `Game` 把 `ContractBoard` 存在 `this.contracts`，与 A6 `ContractGame` 的 `this.contracts = new Contracts(this)` 同名；`ContractGame._resetRun` 调 `this.contracts.resetRun()` 在合并后命中 `ContractBoard` 导致 `TypeError`（p18_gate 捕获）。
处理：把 B5 的实例属性改名为 `this.contractBoard`（`js/game.js` 4 处、`js/longline.js` 1 处、`tools/regress/run.py` B5 用例 2 处），A6 `this.contracts` 保持原语义；B5 的 `_llRun.contracts` 计数字段不变。未改任何玩法数值。

## 3. A7 `9161f0e`（父 `e056ca2`）

合并提交：`af8e752`。

| 文件 | 冲突内容 | 解决 |
|---|---|---|
| `js/achievements.js` | B5 世界长线 2 条 vs A7 终局 3 条；B5 判定块 vs A7 终局判定 | 两批成就定义与判定全部保留（共 49 条） |
| `js/archive.js` | B5 `mastery/tide/contracts` 字段/迁移/查询 vs A7 `endgame` 字段/迁移/`recordEndgame`/`endgameRecord` | `blank`/`normalize` 同时包含两组字段；类方法同时保留 `masteryXp/masteryLevel/tideClears` 与 `recordEndgame/endgameRecord` |
| `js/longline.js` | imports；`_b1` vs `_eg` 初值；状态显示；`run.endgameLayer`；pending 快照；`_settleRun` 终局独立结算 | 全部并存：imports 合并；`_b1` 与 `_eg` 同时初始化/重置；状态显示先 B1/潮位再终局第 2/3 层；`run.endgameLayer` 与 B1 字段同写；pending 含 B1/B5/A7 全部字段；`_settleRun` 终局第 2/3 层独立落库早退在 `const b1` 之前，普通局/B1 走原路径 |
| `js/menu.js` | 成就页数据、行字段、分页 vs 19 条紧凑布局 | 取 B5 分页版（支持 49 条，几何复用 `_renderCodexCards`）；行数据同时带 B5「条件：…」与 A7 `rec=endgameRecordSummary(...)`；保留 A7 `_renderAchievementsCompact` 函数备用 |
| `js/result.js` | 6 处：按钮行、顶栏卡片、标题、副标题、底部细字 | 按钮行合并 B5 `againLabel` 覆盖与 A7 三列终局按钮；B1 模式卡与 A7 终局卡两个独立块并存；标题/副标题按 `b1` 优先，其次 `eg`；底部细字 `b1 && !showB1Top` 优先，其次 `quiet && !inlineNext && !egInline` |

合后：`build-gate --skip-sim` PASS（108 文件 / 278 import）。

### 3.1 合后接线（`56add9a`）

冲突解决后 `js/longline.js` 中同时存在 A7 终局的 `_resultStats` 与 B1 海王试炼/每日潮汐的 `_resultStats`（同一类内后定义覆盖前者），三视口探针首次运行时发现第一层结算 `stats.endgame === null`、终局按钮不出现。
处理：删除重复定义，把 A7 的 `endgame` 视图合并进 B1 的 `_resultStats` 尾部（先算 B1 字段，再挂 `s.endgame`）。未改任何玩法判定/数值。

## 4. B6R `f45769e`（父 `6bbb2e3`，只取 diff）

B6R 基于旧 `6bbb2e3`（INT 基线），直接 merge 会带回旧文件。处理：`git cherry-pick 6bbb2e3..f45769e`，只应用 3 个提交的 diff（`4e8b345` 数值校准 + `c547f0a`/`f45769e` 文档证据），未回退任何旧文件。

| 文件 | 冲突内容 | 解决 |
|---|---|---|
| `js/config.js` | `items.waveEvery` 行：HEAD 在其前插入了 B4 四件新道具；B6R 仅把 `waveEvery 20→16` | 保留 B4 新道具全部配置，仅应用 `waveEvery: 16` |

已核对 B6R 数值全部落到最终树：`shark.damage 16`、`fish.touchDamage 6`、`puffer.puff.damage 11`、`items.waveEvery 16`、`orb.earlyMagnetBonus 40`、`FEEL.growth.earlyLevelMul [0.72,0.83,0.92,0.85,0.85,0.85,0.85,1.35,1.35]`、`_seedOpeningPack` 8 条（四弹道 130px 各 1 + 前簇 2×2）。

合后：`build-gate --skip-sim` PASS（108 文件 / 278 import）。

## 5. 需 owner 返工

无（无跳过项、无未解决的语义冲突）。
