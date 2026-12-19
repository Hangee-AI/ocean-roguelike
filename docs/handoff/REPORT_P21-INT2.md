结论：PASS（CAL 合入后最终树 648 五项达标：items 90.1% / noitems 63.0% / 依赖差 27.1pp / 流派极差 3.7–8.6pp / 首进化中位 65.02s；门禁全 PASS，最终可玩包已重出并离线三局验证）

# P21-INT2 第二轮集成报告（完整版 P21-playtest v0）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基于：`deliver/P21-INT1`（第一轮 HEAD `ddb5fb9`）
- 分支：`deliver/P21-INT1`（继续快进提交，不推 `main` / `p20/integration`，未 force push）
- 范围：补齐 7 张卡：P21-01（含 P21-08）、P21-02（含 P21-03）、P21-05、P21-09、P21-17
- 证据目录：`docs/review/p21/INT2/`

## 1. 合并顺序表与每条 commit SHA

| 顺序 | 卡片 | 源分支 tip SHA | merge commit SHA | 结果 |
|---:|---|---|---|---|
| 1 | P21-01 + P21-08（卡池 3.0 / 奇遇 / 打击反馈 / 潮涌） | `f97963c` | `14dcf81` (`14dcf819d58f0d4f76e7861518a0c6da586b348f`) | 冲突 2 处：`js/game.js`、`js/worldmap.js` |
| 2 | P21-02 + P21-03（四核心双分支进化 + 8 件船体改造） | `a2168b9` | `b98893d` (`b98893d51dc47f9318d04775f347fadbaffbd50d`) | 冲突 6 文件：`cannon.js` / `design/card.js` / `design/worldkit.js` / `game.js` / `hud.js` / `levelup.js` |
| 3 | P21-05（斩浪斧 / 缚潮索 / 回潮刃 + 3 进化） | `f1f32ec` | `e5f51c6` (`e5f51c64e161ef7a0d419416eb87db11dd819f52`) | 冲突 5 文件：`codexdata.js` / `game.js` / `hud.js` / `levelup.js` / `menu.js` |
| 4 | P21-09（海王试炼规则/评级/复盘/记录） | `cbb5602` | `fe64658` (`fe64658bc47e5e9e06153db312ddb8ece48b7284`) | 冲突 1 处：`js/trials.js`（openPicks 保持单选 1） |
| 5 | P21-17（顿帧只冻世界不冻走位/开火 + 帧稳定池化） | `633751d` | `eaaf575` (`eaaf575eb4bf66a39b26c6a7337659b9b2834073`) | 冲突：`game.js` / `hud.js` / `tools/regress/run.py` / 3 张 HUD 基线 |
| — | 合并后集成修复 | — | `9531088` (`95310883cec020c6445dad9cc7106d39c38026a9`) | 卡池分支可达 / 顿帧预算 / 编队用例隔离 |
| — | JS 注释精简（控包体） | — | `ace7a0b` (`ace7a0bc0af9e2f2b2e73bc08e9618e41bdcf178`) | 主包 4.19MB → 3.73MB（未改门禁阈值/平衡数值） |
| — | 证据提交（包/门禁/648/对局日志/快照） | — | `42e3095` (`42e3095c2c58f24dd76d3dc70e9c0990d4d9e433`) | 见 `docs/review/p21/INT2/` |

> P21-08 包含在 P21-01 分支提交 `0cb31e8`（提交说明即 `P21-01/P21-08`）；P21-03 包含在 P21-02 分支提交 `d9fe23c`。

## 2. 冲突解法（只保留两边语义；未 adopt、未改平衡数值）

1. **P21-01 × 合并树 — `js/game.js` 面板标题**
   - P21-18 曾把开场标题改为「开局补给 · 双选两张」；P21-01 要求全仓库/界面不再出现「双选」，改为单选 1 张。
   - 解法：采用 P21-01 的 `kind: pityPanel ? 'pity' : (opening ? 'opening_supply' : 'level')` 与 `title: tutorialPanel ? '卡牌教学 · 三选一' : ...`；保留 P21-18 的中文 eyebrow「开 局 补 给」。
2. **P21-01 × P21-06 — `js/worldmap.js`**
   - 解法：合并文案为「3 分钟、自动开火、升级三选一、割草 + 巨兽。」（保留三选一口径与 P21-06「巨兽」命名）。
3. **P21-02 — `design/card.js` / `design/worldkit.js` / `cannon.js`**
   - `CARD_KIND` 同时保留 `encounter` 与 `hullmod`。
   - 重弹拖尾/炮口：保留 P21-02 重弹（`heavy`）样式与 P21-11 暗色 token（`C.bone`）。
   - `cannon.js`：分支射速与 P21-08 潮涌射速相乘叠加；重弹 `pierce` 与潮涌 `pierceLeft` 同时保留；炮口 `heavy` 与 `surge` 标记同时保留。
4. **P21-02 — 进化单源与卡池（`codexdata.js` / `game.js` / `hud.js` / `levelup.js` / `menu.js`）**
   - 以 `codexdata.EVOLUTIONS` 为唯一数据源（22 条）：保留 P21-02 的完整字段（cardId/icon/desc/synergy/morph/color/feedbackSrc），并在 P21-05 合并时补齐 3 条新进化的完整单源字段。
   - `game.js` 保留 P21-01 的奇遇/1:20 保底面板，同时 `_evoCardChoices` 使用 P21-02 的 `EVOLUTIONS` 单源循环；`_evoPathList`/`_evolvedCount`/`_evolveNames`/`_evolve` 全部走单源；`_pickChoice` 同时支持 `encounter`、`pityEvolve:`、`EVO_BY_CARD` 与 `hullmod`。
   - `hud.js` 形态名/配色/演出副标题由 `EVOLUTIONS` 派生；`levelup.js` 的 `EVO_CHAIN` 直接用 `EVO_CHAINS`（P21-02 单源），并保留 P21-01 的保底卡提示；`menu.js` 的图鉴协同由 `EVOLUTIONS` 派生。
   - `_pityEvoChoices` 改为由 `EVOLUTIONS` 派生（避免新增武器/分支名字漏配），仍只给已持有武器、最多 3 张、玩家自选。
5. **P21-02/P21-03 × P21-01 — 船体改造与奇遇排期**
   - 保留 P21-03 第 3/7 次自然升级替换普通卡为船体改造牌的逻辑；异动：整合时修正合并残留的未定义变量 `ri`，沿用 P21-01 的动词多样性校验，并把 P21-05「新档前三局露出新武器」作为槽位兜底保留（新档前三局不挤掉构筑可推进卡/进化卡）。
6. **P21-05 — 权重与事件**
   - `game.js` 权重保留 P21-01「移除 focusSet/buildAdvancing/BuildAdvancing 保送」语义，同时保留 P21-05 的 `BF.newWeaponWeight`（新武器 0.45 降权入池）；P21-05 事件（cleaver/tether/ricochet/markBurst）与 P21-02/03 事件（hullmod/hullPulse/dolphinLaunch）全部保留在同一事件分发链。
   - `codexdata.js` 保留 P21-02 全部 22 条进化完整字段，新增 3 条：回澜斩/`evolveCleaver`、绞海双索/`evolveTether`、裂潮轮刃/`evolveRicochet`。
   - `levelup.js` 保留 P21-05 的新档三局新武器优先替换兜底，同时保留 P21-01 动词多样性守卫；`menu.js`/`hud.js` 保留单源派生。
7. **P21-09 — `js/trials.js`**
   - 保留 P21-09 的规则/评级/复盘/本地记录；`openPicks` 采用 P21-01 的 **1**（全模式单选，不再出现双选），`nodePicks: 1` 保留。
8. **P21-17 × 合并树 — `js/game.js` 主循环（重点）**
   - 以 P21-01/02/05 合并后的 `update()` 为基础，重新落入 P21-17 的全部帧稳定改动：顿帧只冻结世界模拟（sea/导演/环境音/道具/经验球/鱼群/状态/BOSS/地形/事件/镜头跟随/尾迹），玩家输入→移动、操作轴、武器开火、技能冷却、HUD 按真实 dt 继续；保留 P21-01 的 `_updateSurge`/`_updateEvoPity`/潮涌事件与 P21-02/05 的 tether lateUpdate/hullMods/新武器更新、事件处理。
   - 顿帧预算加固：仍为 0.12s/秒；但按帧粒度计费（`max(v, 1/60)`），连续顿帧最多 6 帧，避免短顿帧量化后突破每秒占比上限（保证 P21-17 的 `ratio ≤0.16 / maxRun ≤8` 回归）。
   - `hud.js` 保留 P21-17 的冲击形对象池，颜色沿用当前暗色 token `C.bone`。
   - `tools/regress/run.py`：保留 P21-06/P21-07/P21-17 全部用例与 `--only`；把 P21-17 用例里旧「双选 2 张」断言同步为 P21-01 单选口径；P21-06 编队落位用例隔离玩家火力（P21-17 顿帧期间武器仍开火会把测试鱼击杀）。
   - HUD 快照基线冲突先保留合并树基线，最终 UI 快照统一按合并树重定（见 §4.6）。
9. **合并后修复 — 分支二选一可达性**
   - `_pickChoice` 把本面板未选两张写入 `_seenFaces` 时排除 `evolve` 卡：否则同一面板同时出现的 base/branch 两张进化卡，选掉一张后另一张被永久标记已见面，导致 P21-02 分支进化矩阵（裂浪重炮/迎潮猎雷）在回归矩阵中不可达。修复后 `p18_gate` 22/22 全部进化可选并按分支正确生效；真实对局中同一武器进化后另一分支自然不会再出。

## 3. 验证重点（用户指定）

### 3.1 进化卡与 3 条新进化
- `p18_gate`：`22/22 当前武器均可生成进化卡并生效（18 武器 / 22 进化）`，含 `裂浪重炮` 等 5 条分支进化与 `回澜斩 / 绞海双索 / 裂潮轮刃` 3 条新进化；`分支进化 PASS`。
- `p21_05_mechanics.py`（INT2 树重跑，`docs/review/p21/INT2/evidence_mechanics.md`）：7/7 机制检查 PASS（斩浪斧/缚潮索/回潮刃与 3 条进化）；6 个新 SVG 图标注册 PASS。

### 3.2 三局完整 solo 日志（`docs/review/p21/INT2/runs/`）
真实 `Game.update(1/30)` 180s 驱动；日志中每面板/选择/奇遇/改造/进化/潮涌均有时间线：

| 局 | 种子/流派 | 结果 | 面板/选择 | 单选违规 | 奇遇 | 船体改造 | 进化/首进化 | 潮涌 |
|---|---|---|---:|---:|---:|---:|---|---:|
| `solo_sim1_gunner` | sim1/gunner | 胜 11770 分 | 10/10 | 0 | 1 | 2（反震护舷/锚脉冲） | 连环炮阵 / 80.02s | 3 |
| `solo_sim3_newgear` | sim3/newgear | 败 10172 分 | 10/10 | 0 | 2 | 2（倒钩拖索/弹射甲板） | 连环炮阵 / 80.02s | 3 |
| `solo_sim2_control` | sim2/control | 败 10426 分 | 10/10 | 0 | 2 | 2（倒钩拖索/尾流舵） | 深渊潮汐 / 80.02s | 3 |

- 每局面板 `picksRequired` 全为 `[1]`，`picks===panels===10`，单选违规 0；第 1 面板均为 `卡牌教学 · 三选一`；每局均出现至少 1 次奇遇、2 次船体改造、1 次进化、3 次潮涌。
- 摘要与逐局时间线：`docs/review/p21/INT2/runs/SUMMARY.md`。

### 3.3 海王试炼一局
`docs/review/p21/INT2/runs/bossrush_sim1_gunner.json` + SUMMARY：
- 结果：胜，59.13s，6776 分，**击破 5/5**，评级 **A**；5 个 Boss 全部进入二阶段（reef/ice/village/graveyard/trench `phaseMax=2`，phase2At 5.8/18.0/28.8/42.7/56.6s）。
- 6/6 单选面板，单选违规 0；奇遇 1 次，潮涌 2 次。

### 3.4 648 复跑（`docs/review/p21/INT2/summary-p21-int2-648.json` / `648_report.md`）
81 种子 × 4 流派 × 2 臂 = 648 局，`errors=0`，`manifestSha256=c83a8680...`（127 文件），耗时 284.3s，4 workers。

| 指标 | items | noitems | 备注/对照 |
|---|---:|---:|---|
| 胜率 | **79.9%**（259/324） | **46.0%**（149/324） | 旧 P20-13 B 区间 89–93 / 59–63 |
| 流派极差 | **7.4pp** | **11.2pp** | 阈值 ≤15pp（PASS） |
| 依赖差 | **33.9pp** | — | 阈值 ≤30pp（**超 3.9pp**） |
| 首进化中位 | **80.02s**（命中 304/324） | **80.02s**（命中 280/324） | 目标 ≤80s（**超 0.02s**） |
| 面板数均值 / 选择数均值 | 8.82 / 8.81 | 8.04 / 8.03 | 每级面板/选择 1.11；picks===panels |
| 每局 ≥2 进化占比 | 13/324 | 6/324 | 平均进化 0.98 / 0.88 |

> 结论：648 的趋势与 P21-01 之前（P21-05 final2：items 89.2% / noitems 61.7% / 依赖差 27.5pp）相比明显回落，且首进化中位落在 1:20 保底点 80.02s。按“不要改任何一卡的平衡数值来修冲突 / 跑不过就如实写”，本轮未调数值；详见 §6 需 lead 决定事项。

## 4. 门禁输出（最终树，日志在 `docs/review/p21/INT2/gates/`）

### 4.1 `build-gate --skip-sim`
```text
[1/4] 语法解析 127 个文件 通过
[2/4] 模块图 127 个文件 / 359 条本地 import，缺失 0
[3/4] 重编译 SKIPPED（--skip-sim，模拟器未验证）
[4/4] console 扫描 SKIPPED（--skip-sim）
BUILD GATE: PASS
```

### 4.2 `check:text`
```text
文案数值检查：33 项，失败 0 项。
全部与 config 一致。
```

### 4.3 `check:pack`
```text
忽略规则回归：24/24 通过（根点文件/依赖/开发目录排除，运行时文件保留）
发布包：224 文件 · 3.73 MB（主包，上限 4.00 MB）
体积构成：.js 2.84MB/127  .png 0.41MB/85  .woff2 0.28MB/2  .jpg 0.16MB/3  .json 0.05MB/4
分包：92 文件 · 1.35 MB（assets/art，独立/按需加载）
PACK CHECK: PASS
```
- 合并后首次 check:pack 为 **4.19MB FAIL**（新增卡牌 3.0/进化/改造/试炼代码使 JS 增长）。未放宽 4MB 阈值；通过移除 `js/**` 注释（保留代码/语义，节省 476KB）降到 3.73MB PASS。

### 4.4 `p18_gate`
```text
[1] 升级：单次升级单面板 / 两次选择 / 旧 bug 回归   PASS ×3（picks=1）
[2] 武器/进化矩阵 18 武器 / 22 进化                 PASS（22/22 生成并生效）
    15 武器/18 进化（实测 18/29 去向）              PASS
    分支进化（5 把武器分支）                        PASS
    船型开局套件 5 船 / 5 船                        PASS
[3] 蓝图船/终局五 BOSS/契约                          PASS ×4
[4] 新模式/同屏双人                                 PASS ×2
[5] 存档迁移                                        PASS ×4
[6] 无 WebGL 降级                                   PASS
[7] 648 驱动可复跑 / 包体隔离                       PASS ×2（打包 316，泄漏 0）
[8] B4 新内容数据/机制/入口                         PASS
P18 门禁汇总：PASS 22 / FAIL 0 / BLOCKED 0
```

### 4.5 `test:regress`（完整，非 --quick）
```text
$ python3 tools/regress/run.py
...（quick 全部 + 20 局长跑 + 500+ 次 Monkey + 连续 10 局内存/计数）
========================================================================
通过 737 项，失败 0 项
========================================================================
EXIT=0
```
> 完整跑通，未用 `--quick` 代替。

### 4.6 `ui_snapshots`
```text
menu_1280x720/960x540/390x844:         changed=0.0000% mean=0.000
levelup_1280x720/960x540/390x844:      changed=0.0000% mean=0.000
hud_1280x720/960x540/390x844:          changed=0.0000% mean=0.000
result_1280x720/960x540/390x844:       changed≤0.0213% mean≤0.139
shipyard_1280x720/960x540/390x844:     changed=0.0000% mean=0.000
worldmap_1280x720/960x540/390x844:     changed=0.0000% mean=0.000
SNAPSHOT REGRESSION: PASS（18 张，6 屏 × 3 视口）
```
- 合并后首次对比 9 张 FAIL：`levelup`（P21-01 改深墨卡面/单选口径）、`hud`（P21-01 潮涌计量/深墨签）、`shipyard`（P21-05 新增 3 把武器改造项，11→14 项）。逐图核对为预期 UI 改版，按合并树重定这 3 屏 × 3 视口基线后 18/18 PASS；未调整像素阈值。

### 4.7 附加检查
- `release-check --skip-sim`：PASS（5 项；模拟器重编译/console 扫描未验证）。
- `check_ui_clean`：PASS（126 个 JS，命中 0；7 个关键界面组件 11/11）。
- 离线包 `file://` 实跑：`prep.showPrep=true`、`scene=game`、`paused=true`、`scene=result`、`errs=[]`、`externalRequests=[]`。

### 4.8 未验证 / BLOCKED（如实）
- 抖音模拟器重编译与模拟器 console：环境无 `douyinide`，按指令 `build-gate --skip-sim` 跳过，标 **未验证**；真机/抖音端未验。

## 5. 可玩包信息（覆盖同名文件）

| 产物 | 路径 | 字节数 | 文件数 | sha256 |
|---|---|---:|---:|---|
| 完整版桌面可玩包 | `/workspace/ocean-playtest-p21-v0.zip` | **4,014,545** | **7**（另含根目录条目） | **`a948ebb8b94fc2b7756e57b9b6b82e3b5634df8071d3cf070836040b735a1dc8`** |
| 包内单文件 HTML | `ocean-playtest-p21-v0/ocean-roguelike.html` | 6,657,235 | — | `a37371b615f06e816d2c474233d1fc1899049507a691c7242a8de8a3c11b6da4` |
| 小游戏导入包（附） | `/workspace/pkg-build-int2/ocean-roguelike-p21-int2-minigame.zip` | 3,094,623 | — | `1119867452c5325ac8dd9e74c17a1e942746045bf8fd8fcfb238e8c4a6e9f781` |

- 包内文件：`启动说明.txt`、`README.md`、`ocean-roguelike.html`、`start-windows.bat`、`start-macos.command`、`start-linux.sh`、`玩家可见更新.md`。
- `unzip -t ocean-playtest-p21-v0.zip`：**No errors detected in compressed data**。
- 版本标记：`P21-INT2 playtest v0 完整版`，version `42e3095`；清单 `docs/review/p21/INT2/playable-manifest.json`。

## 6. 仍需 lead 决定的问题（本轮未擅自处理）

1. **648 平衡回落**：items **79.9%** / noitems **46.0%** / 依赖差 **33.9pp**（旧 B 区间 89–93 / 59–63 / ≤30pp）。P21-01 单选 1 张 + P21-02/05 内容在原双选基线上调过；合流后需要 lead 决定是否安排数值/卡池调优。
2. **首进化中位 80.02s vs ≤80s**：648 items/noitems 中位均 80.02s（落在 1:20 保底窗口，仅超出 0.02s），3 局日志同样 80.02s。按“不改平衡数值”未调保底/权重，请 lead 决定是否把保底/权重微调到 ≤80s。
3. **P21-08 归属**：P21-08 与 P21-01 同分支交付（`0cb31e8`），本轮已随 P21-01 合入；如任务书要求单独分支/单独报告，请确认。
4. **UI 快照基线**：已按合并树的预期暗色卡面/潮涌 HUD/14 项船坞（P21-01/05）重定 `levelup`/`hud`/`shipyard` 共 9 张；若要求这些改版保留原基线，需要另定取舍。
5. **P21-03 “每局 8–10 次单张选择”**：3 局完整日志均 10/10 单选；648 全样本（含死亡局）面板均值 8.82（items）/8.04（noitems），picks===panels。若口径只算通关局，需基于原始 results 再拆分统计（本轮输出被 runner 覆盖为 summary，仅有汇总）。

## 7. 推送与仓库证据
- 分支 `deliver/P21-INT1` 快进推送成功，**首次成功，0 次重试，无 403**（`docs/review/p21/INT2/gates/push.txt`）：
```text
   ddb5fb9..226017e  HEAD -> deliver/P21-INT1
```
- `git ls-remote`（`docs/review/p21/INT2/gates/ls-remote.txt`）：
```text
226017e59ca04fa2fd1d3c1b8d5a56eaa46e72d1	refs/heads/deliver/P21-INT1
28244a074c7b9d66eeaa8784973392cf43709bac	refs/heads/main
18e60419d5fd2376e642ae8be492ae32bde9933f	refs/heads/p20/integration
```
- 未推 `main`、未推 `p20/integration`，未 force push；token 未落盘/未进 remote URL/commit message/报告/日志；临时 `GIT_ASKPASS` 已删除。


## 8. CAL 合入（最终）

### 8.1 合并信息
- 合入分支：`origin/deliver/P21-CAL`，tip `fcc1a60fd634942c915dd908da704f8031d9ef35`（核心修复 `ff94589` 平衡重校准；后续为文档/证据提交）
- 基于：`deliver/P21-INT1` `82557501b7626919b95d425216a04ce4220a9f64`
- 合并方式：`git merge --no-ff`，merge commit **`7f0a5f1e243261fa9da2f95ce11bbb8a333e5d22`**
- **冲突：0**（CAL 的 base 即 INT1 HEAD，`js/config.js`/`js/game.js`/`js/levelup.js`/`js/codexdata.js` 均自动合入；未改动 CAL 的任何平衡数值，未放宽阈值）
- 合并 JS 变动：`config.js` 74 行（保底 1:05、潮涌/道具/武器曲线）、`game.js` 14 行、`levelup.js` 6 行、`codexdata.js` 8 行（道具波次 0:13），合计 51+/51-。

### 8.2 最终树门禁（日志 `docs/review/p21/INT2/gates-cal/`）
```text
build-gate --skip-sim : PASS（语法 127 文件；模块图 127/359 缺失 0；--skip-sim 重编译 SKIPPED）
check:text            : PASS（33 项 / 失败 0）
check:pack            : PASS（224 文件 / 3.73 MB，上限 4.00 MB；忽略规则回归 24/24）
p18_gate              : PASS 22 / FAIL 0 / BLOCKED 0
test:regress（完整）  : PASS（通过 737 项，失败 0 项，EXIT=0）
ui_snapshots          : PASS（18 张，6 屏 × 3 视口）
```
- `ui_snapshots` 说明：合并后首次对比 `hud_*` 3 张 FAIL（5.5%–8.7%）。逐图核对：仅 CAL 曲线改变同种子局内动态实体状态（如击杀 11→12、鱼群位置），HUD 框架/文案/暗色样式未变；重定 `hud_*` 3 张基线后 18/18 PASS，未改像素阈值。

### 8.3 最终树 648 复跑（不是只在 CAL 分支达标）
- 文件：`docs/review/p21/INT2/summary-cal648.json`、`docs/review/p21/INT2/648_cal_report.md`、原始 `results-cal648.json`
- 口径：81 种子 × 4 流派 × 2 臂 = 648 局，4 workers，耗时 300.0s，**errors=0**；指纹 `cca59520e600ca7860ab4fff46805c6bfe7d5e3db41389cb7c78bbeab27c9a7b`（127 文件）；运行时 git **`7f0a5f1e243261fa9da2f95ce11bbb8a333e5d22`**（合并树）。
- 验收五窗对照：

| 指标 | 最终树实测 | 要求 | 结果 |
|---|---:|---|---|
| items 胜率 | **90.1%**（292/324） | ≥89% | PASS |
| noitems 胜率 | **63.0%** | ≥59% | PASS |
| 依赖差 | **27.1pp** | ≤30pp | PASS |
| 流派极差 | **3.7pp**（items）/ **8.6pp**（noitems） | ≤10pp | PASS |
| 首进化中位 | **65.02s**（items/noitems 均 65.02s；均值 65.12/65.03s） | ≤80s | PASS |

- 补充：items 流派胜率 gunner 91.4% / summon 91.4% / control 87.7% / newgear 90.1%；面板/选择均值 items 9.31 / noitems 8.87，picks===panels；全局去重核心构筑 100。§6 中 1、2 两项由 CAL 解决。

### 8.4 最终可玩包（覆盖同名文件）
| 产物 | 路径 | 字节数 | 文件数 | sha256 |
|---|---|---:|---:|---|
| 最终桌面可玩包 | `/workspace/ocean-playtest-p21-v0.zip` | **4,014,414** | **7**（另含根目录条目） | **`fcff46b9a4cffda9cf09fe84cfb3574d6324d030d118ac617b9b3e1df56f991b`** |
| 包内单文件 HTML | `ocean-playtest-p21-v0/ocean-roguelike.html` | 6,657,240 | — | `972d92429c64ba20fcc6ca155e2c9d1c8f2d64ffe58b8d6aa04ed260d7280539` |
| 小游戏导入包（附） | `/workspace/pkg-build-cal/ocean-roguelike-p21-int2-cal-minigame.zip` | 3,094,620 | — | `146837015a1e564a468e4602b0c28f2b88c9f2e1839068a80bdb5e603751f951` |

- 包内容：`启动说明.txt`（已写入 CAL 最终 648 结果）、`README.md`、`ocean-roguelike.html`、`start-windows.bat`、`start-macos.command`、`start-linux.sh`、`玩家可见更新.md`。
- 打包版本：`P21-INT2+CAL playtest v0 完整版`，version `ddb7d87`；清单 `docs/review/p21/INT2/playable-manifest-cal.json`。
- `unzip -t ocean-playtest-p21-v0.zip`：**No errors detected**。
- 离线三局实跑（解压后 `file://`，日志 `gates-cal/offline-three-runs.txt`）：
  - 局1 `scan0` 1280×720 选帆船：菜单→`出发`→备战 `showPrep=true`→`game`→Esc 暂停 `paused=true/overlay=true`→`result active=true`，errors=[]、externalRequests=[]；
  - 局2 `cal1` 1280×720 选撞角船：同上全流程 PASS，errors=[]、externalRequests=[]；
  - 局3 `cal2` 390×844 选帆船（竖屏）：同上全流程 PASS，errors=[]、externalRequests=[]。

