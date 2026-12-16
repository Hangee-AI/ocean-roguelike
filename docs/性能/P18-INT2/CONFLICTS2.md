# P18-INT2 合流冲突与接线清单

> 基线：共享盘 `P18-INT.bundle` → `p18/integration`（`e056ca2`，含 `6bbb2e3` 的 13 条线集成）。
> 集成分支：`p18/integration2`。
> 合并顺序：A4 `a086054` → C1 `3316eb2` → B4 `fd724f7` → B1 `1a5e87f`（含 B3 `e9af377`，基线已含 B3）→ C4 `f860ec5` → B2R `27c9e46` → A6 `3284b54`。
> 所有冲突均按文件边界处理；**无跳过项、无「需 owner 返工」**。每条合后即时跑 `build-gate --skip-sim` 均 PASS。

## 1. 逐次合流冲突

### 1) A4 `a086054`（父 A3 `dfc9c37`，2 个冲突）
合并提交：`6fce4c5`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/game.js` | 基线 A1/A2 加权抽卡/双选 vs A4 基于 A3 旧确定性抽卡 + 分支进化 | `_openChoices` 两段整块冲突（旧抽卡重写 vs 加权抽样 + 双选） | **保留基线 A1/A2 加权抽样与双选**；把 A4 分支能力迁入新体系：`_evoCardChoices` 增加 3 张分支卡、成对保底 `branchKinds/pair`、`_pickChoice` 分支卡映射、`_evolve(…, variant)` 互斥与分支名/事件、`_evolveNames` 分支名、分支武器权重 1.25、`mineThrow/ballistaRoot` 表现事件 |
| `js/levelup.js` | 基线 A1 进化卡文案/双选 vs A4 分支双名/分支协同话术 | 6 处协同文案与窄卡截断函数 | 保留基线「条件已满足 / 需武器被动」口径，并入分支双名与「与主进化二选一」；`EVO_CHAIN` 去重为 3 条带 `branchName` 的单条定义；窄卡 `clean()` 去括号/双名截断 |

- 合后：`build-gate --skip-sim` PASS（101 文件 / 237 import）；`check:text` 33/0。

### 2) C1 `3316eb2`（父 A3 `dfc9c37`，6 个冲突）
合并提交：`99607c8`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/camera.js` | 基线 E5 `shakeScale` 早退 vs C1 反馈硬上限 | `addShake/addKick/punch` 三处 | 取 C1 硬上限版（`CONFIG.feedback.caps`），保留 E5 `setShakeScale(0)` 关震语义 |
| `js/game.js` | 基线 E5/D3/E4/A4/导入/展示设置 vs C1 反馈导入/顿帧/设置应用/选卡回执/演出 | 8 处：import、`_fxTier` 初值、设置订阅、`_applyPresentationSettings` 整块、`_pickChoice` 尾部、`_evolve` 爆发、`update` 前缀、自动降级调用 | 两套 import 都保留（`controlLayout` + feedback）；`_applyPresentationSettings` 与 `_applyFeedbackSettings` 并存并合并特效档逻辑（`fxPref` 显式档/E5 画质/降低特效/自动降级）；`_pickChoice` 保留 A1 双选不关面板，前插 C1 选卡形体回执；`_evolve` 保留分支配色 + C1 `evolveSignature(kind,x,y,variant)`；`update` 合并 `_hitstopLock` 与升级暂停早退；自动降级统一走 `_applyPresentationSettings` |
| `js/hud.js` | 基线 E4/A4 控件/分支信息 vs C1 冲击形/飘字档位 | import、`_addHit` 字号/颜色、`_renderImpact` 整块 | import 保留 `controlLayout` + 新增 `hitProfile`；字号/寿命取 C1 防刷屏，暴击色保留 E3 色板 `#d8c7a4`；冲击形整块取 C1 12 种形状 |
| `js/menu.js` | 基线 E5/E3 设置分组与动态行高 vs C1「战斗反馈」二级面板 | 分组 keys、竖/横屏行高公式、标签表 | 分组并入 `feedback` 行（共 11 行）；行高继续用基线动态公式（`totalRows` 自适应）；标签合并 `feedback:'战斗反馈'` + E5 三行，不恢复 E3 移除的界面主题行 |
| `js/settings.js` | 基线 E5 画质/降震动/降特效 + E4 操作方案 vs C1 战斗反馈选项 | 头部注释、常量表、默认值、校验、getter 注释 | 合并 `QUALITIES` 与 `FEEDBACK_OPTIONS`；默认值同时含 E5/E4 字段与 6 个反馈字段；校验两套都跑；getter 同时保留 `quality/reduceShake/reduceFx/controlScheme` 与 `shakeMode…feedbackSummary` |
| `js/weapons.js` | 基线 A4 分支机制 vs C1 `knockScale` 击退倍率 | 水雷击退、鲸歌推/吸两处 | 保留 A4 分支逻辑（迎潮猎雷 `evoMineCastKnock`、引潮鲸歌 `wv.pull` 区分危险鱼），叠加 C1 `ship.knockScale` |

- 合后：`build-gate --skip-sim` PASS（102 文件 / 243 import）；`check:text` 33/0；`check:pack` PASS。

### 3) B4 `fd724f7`（父 B6 `416ed8c`，5 个冲突）
合并提交：`fd25c1e`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/codexdata.js` | 基线 A3 `loader` 文案 vs B4 复用文案 | `PASSIVE_LORE.loader` 一行 | 取基线 A3 pass-2 口径 |
| `js/config.js` | 基线 A3 pass-2 注释 vs B4 复用注释 | `loader` 注释一行 | 取基线 A3 pass-2 注释，逻辑与数值未改 |
| `js/fish.js` | 基线 A5 船型规则（船头/灯船） vs B4 裂礁鱼冲撞/藤壶易伤 | 接触伤害段 | 先结算 A5 `bowRule/wardRule`，再结算 B4 `rammer.hitMul` 与 `barnacle` 拖慢/易伤 |
| `js/game.js` | 基线 A1/A2 加权抽卡 vs B4 旧确定性抽卡 + 每 4 级新被动位 | `_openChoices` 两段 + 注释两处 | 保留基线加权抽样；把 B4「每 4 级新被动」迁为每 4 级保底一张未持有 `ember/undertow/barnacle/loader` 进候选；保留 A5 `renderShipRules` + B4 `_renderItemFields` 同时渲染 |
| `js/menu.js` | 基线 E3 图鉴描述 vs B4 新被动条目 | 被动描述表、状态协同表 | 保留基线 loader 文案 + B4 三条新被动（ember/undertow/barnacle） |

- 合后：`build-gate --skip-sim` PASS（102 文件 / 243 import）；`check:text` 33/0。

### 4) B1 `1a5e87f`（父 `fa864c7` 含 B3 `e9af377`，基线已含 B3，3 个冲突）
合并提交：`7a02a1f`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/game.js` | 基线 A2 开局补给/首次自然升级台账 vs B1 `opts.hint` 与 `picks` 透传 | `_openChoices` 尾部 2 处 | 保留 A2 `opening/firstNatural` 判定与 A1 `opts.kind/eyebrow/title`，并支持 B1 `opts.hint`（出征整备/潮汐补给）；`opening` 优先写「开局补给不计入首次升级」 |
| `js/hud.js` | 基线 E3 色板 `#b4655a` vs B1 `E1.danger` | BOSS 配色一行 | 取基线 E3 色板（与 E1.danger 同值） |
| `js/result.js` | 基线 E3 细字进场动画 vs B1 窄屏 B1 结算短句 | 结算备注分支 | 两者并存：先算 `noteIn`，`b1 && !showB1Top` 短句优先，其后走 quiet/inlineNext |

- 合后：`build-gate --skip-sim` PASS（103 文件 / 249 import）；`check:text` 33/0。

### 5) C4 `f860ec5`（父 D3 `ae2cf50`，2 个冲突）
合并提交：`337a8aa`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/actions.js` | 基线 E4 统计字段 `stats` vs C4 `dashAt/dashCount` | 构造函数尾部 | 两组字段并存 |
| `tools/regress/run.py` | 基线 `--only` 含 levelup vs C4 含 c4；调度分支二选一 | 2 处 | `--only` 合并为 `saves,flow,env,levelup,e5,d3,c4,runs,monkey`；调度同时执行 `test_levelup` 与 `test_p18_c4` |

- 合后：`build-gate --skip-sim` PASS（103 文件 / 250 import）；`check:text` 33/0。

### 6) B2R `27c9e46`（父 main `28244a0`，clean）
合并提交：`a4ae15f`
- 无冲突；自动合入 `js/content.js`（事件 5→8 类 + 15 条变体）与 `js/runEvents.js`（3 类新事件接线）。
- 合后：`build-gate --skip-sim` PASS（103 文件 / 250 import）；`check:text` 33/0。

### 7) A6 `3284b54`（父 B2R `27c9e46`，clean）
合并提交：`686eea7`
- 无冲突；新增 `js/contracts.js`，root `game.js` 改 `ContractGame as WorldGame` 一行；B2R 文档/代码与已合入版本同源无重复冲突。
- 合后：`build-gate --skip-sim` PASS（104 文件 / 256 import）；`check:text` 33/0；`check:pack` PASS（260 文件 / 3.52 MB）。
- `p18_gate.py` 原两项 BLOCKED（15 武器/18 进化、分支进化）已转 PASS，新增「契约入口探测」PASS；BLOCKED 3→0。

## 2. 合后接线补齐（`413159c`）

| 项 | 改动 | 验证 |
|---|---|---|
| A4 分支进化 × C1 反馈表 | `js/feedback.js` 新增 `BRANCH_SRC`（`mine→mineBranch / ballista→harpoonBranch / whalesong→sonicBranch`）与 3 条 `HIT_PROFILES`（独立冲击形/识别色）；`evolveProfile(kind, variant)` 支持分支；`js/vfx.js` `evolveSignature(kind,x,y,variant)`；`js/game.js` `_evolve` 传分支 variant；`feedbackSpec()` 增列 `branches`（3 条） | 探针 `a4_feedback`：3/3 分支 `evolveProfile` 与主进化不同源，`specBranches=3` |
| B1 B3 预警 × E5 降级 | 预警仍走世界层 `BiomeBoss.renderOver`（不受 `vfx/fx` 档位跳过）；修正 `js/game.js` `_applyFeedbackSettings` 使 `reduceFx` 时 `seaGL.setLowQuality(true)` 与 E5 口径一致；`_makeCamera` 的 `shakeScale` 改取 C1 `settings.shakeScale`（`reduceShake` 仍强制 0） | 探针 `b3_e5_lowfx`：`quality=low + reduceFx + reduceShake` 下 `fxTier=0 / seaLow=true / autoQ=false`，激励 `sector` 预警与静默帧像素差 **14,188 px** |
| B1 开局面板 × A2 6 秒开局补给 | Boss Rush `_resetRun` 的 `_openingCard=true` 已抑制 A2 6 秒「开局补给」；出征整备仍走 `opts.hint='海王试炼 · 出征整备'` 真实双选；三视口点击两张卡后正常进第一王 | 探针三视口：面板 hint 含「出征整备」、卡片全在屏内可点、6.2s 处 `_openingCard=true` 且不弹「开局补给」 |
| A6 契约 × B2R 事件同帧 | 明确优先级：`ContractGame.update` 先 `super.update`（B2R 事件先落到世界），再由 `Contracts.afterUpdate` 开契约卡；契约卡绘制在整个世界/事件圈之上；下一帧 `isBlocking()` 直接返回，事件 age 与导演时间一起冻结；契约解决后事件原样继续。**结论：同帧时契约先弹** | 探针 `a6_b2r_sameframe`：同帧契约 `heavyTide` + 事件 `tideBell` 同时存在，契约卡在上、`dirSame=true / evAgeSame=true`，拒绝后事件继续 |
| A6 契约 × B1 模式隔离 | `Contracts.eligible` 排除 `g._b1`（海王试炼/每日潮汐独立规则，每日自带契约池），避免局内再叠 A6 契约卡/暂停 Boss 连战 | 探针 `a6_b1_modes`：每日潮汐 `eligible=false / activeOffer=null` |
| A6 × A1 回归门禁适配 | `tools/p18_gate.py` B4 段 `pickOne` 补齐 A1 单面板双选字段（`picksRequired/picksLeft/pickedSet/pickedList`），不改游戏逻辑 | `p18_gate` PASS 22 / FAIL 0 / BLOCKED 0 |
| 回归断言适配（语义口径） | 设置面板 10→11 行（C1 战斗反馈行）；E5 恢复震屏按 C1 硬上限 16 判定；E5 低画质长跑 1800→2100 帧（A6 契约 5s 暂停 + A1 双选）；C4 用例适配 A1 双选（按未选合法卡点击）、B3 每局重置 `_biome`（用例关闭海域目标横幅避免同帧覆盖）、E4 双键 `zones=['dash','skill']` | 全量 `test:regress` 见 REPORT_INT2 |

## 3. 需 owner 返工

无（20 分钟解不了/跳过的冲突项：0）。
