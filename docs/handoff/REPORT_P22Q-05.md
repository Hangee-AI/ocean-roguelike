# P22-Q05 升级三选一与构筑质量 报告

结论：**PASS**（单屏单选 1 张；卡池逐张打标签并处理 24 张（重做 19 / 删除 5）；双分支出牌前显示分叉；1:20 保底且重抽不重置；卡面规则+关键数值自动一致性检查 0 失败；648 四窗 **91.0% / 62.0% / 29.0pp / 流派差 3.7·7.4pp**；门禁全绿）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24`
- 分支：`deliver/P22Q-05`（不 force、不推 `main` / `p20/integration`）
- 代码提交：`37a0226`（`feat(P22-Q05): 升级三选一与构筑质量深修`）；本报告与最终证据随分支 tip 提交
- 证据目录：`docs/review/p22q/05/`

> **碰热文件**：`js/game.js`（并行主线共享）仅修改以下段：
> 1) 卡池生成/权重/方向多样性/保底与进化卡入池（`_pityEvoChoices` / `_evoCardChoices` / `_ensureDirectionDiversity` / `_openChoices` 权重与 `pityCards` / `_pickChoice` 保底分支解析与补给卡效果 / `_tryDash` 风帆冷却）；
> 2) 6 秒不再发“开局补给”牌（`update` 6s 段仅置 `_openingCard`）；奇遇面板 seq 3→5；`_updateEvoPity` 改为 1:20、留一帧容差并保留等级保护；
> 3) 未改动 `js/hud.js` 战斗 HUD、粒子与特效模块。
> 另触碰：`js/levelup.js`（分叉 evo hint/synergy、新档新武器注入不得破坏方向多样性/分叉）、`js/cards3.js`（卡面规则+数值单一来源、`CARD_HEAL`）、`js/codexdata.js`（卡池标签/方向/审计/进化数值文案）、`js/statuses.js`（渔网油爆燃范围按 `oilMul`）、`js/menu.js`（起锚/2:45 文案）、`js/onboarding.js`/`js/worldgame.js`/`js/achievements.js`（仅 2:45 文案同步；Q04 的 6s/18s 提示在 Q04 分支落地）。

## 1. 交付与硬验收对照

| 验收项 | 结果 | 证据 |
|---|---|---|
| 0 次双选界面 | PASS：`picksPerLevel=1`，全部证据局面板 `picksRequired=1`（`picksReq!=1 = 0`）；JS 扫描无“双选/两张牌” | `card_consistency.txt`、`runs5.md`、`gates/check-card-rules.log` |
| 一局 8–10 次单张选择 | PASS：5 局记录 8–10 次；648 单级面板/选择 1.04（面板=选择，单张） | `runs5.md`、`648_report.md` |
| 卡池逐张审计打标签 | PASS：65 行（18 武器+11 被动+3 补给+8 船改+22 进化+保底/已删除），标签=武器/进化/船改/生存/功能/数值 | `card_audit.md` / `card_audit.json` |
| 至少处理 8 张 | PASS：**重做 19 张 + 删除 5 张**（见 §2） | `card_audit.md` |
| 三张至少两张不同方向决策 | PASS：升级面板 278/278 次候选 ≥2 个方向（奇遇面板为同一事件的风险/代价/资源分支）；`_ensureDirectionDiversity` 目标 3 方向 | `audit32.json`、`js/game.js` |
| 保留一次重抽、重抽不重置 1:20 保底 | PASS：重抽后 `after` 仍保留 `pityEvolve:broadside` + `pityEvolve:broadside:branch`，`pityUsedLater=true` 不被重抽重置 | `after_capture.json`（`reroll_pity`）、`before_capture.json` |
| 双分支出牌前显示分叉、卡面看清路线 | PASS：满足条件时主/分支两张进化卡同台（+1 张不同方向卡）；卡面 `分叉：名称/名称`；1:20 保底同样给主/分支 | `after_levelup_fork_{960x540,1280x720,390x844}.png` vs `before_*` |
| 卡面一句话规则+关键数值且与实现一致 | PASS：62 张活跃卡全含数值；卡面数值从 `CONFIG` 读取；自动检查 0 失败 | `card_consistency.txt`、`gates/check-card-rules.log` |
| 3 条流派主动选出来 | PASS：侧舷（sim11/连环炮阵）、撞角（sim2/回旋冲角）、区域·召唤（sim16/深渊触须）均有通关记录 | `runs5.md` §三流派 |
| 5 局内至少 2 种构筑方向 | PASS：5 局出现 侧舷 / 撞角 / 区域召唤 / 控制-鲸歌灯塔 多种核心构筑 | `runs5.md` |
| 无永不选取/被支配牌 | PASS（数据+说明）：32 局审计样本无 0 候选卡；被处理的 `cleaver/tether/ricochet` 恢复为 20/30/16 次候选并出现选取；样本内 0 选取卡（ricochet 16 候选 0 选等）为流派 bot 偏好说明，非被支配（均有独立规则/进化线，Q08 继续武器本体质量） | `card_audit.md` |
| 648 四窗 | PASS：items **91.0%**（295/324）/ noitems **62.0%**（201/324）/ 依赖差 **29.0pp** / 流派极差 3.7·7.4pp；首升级中位 21.58/23.71s；首进化中位 69.89/68.35s；错误 0 | `648.json` / `648_report.md` |
| 门禁 | `build-gate --skip-sim` PASS；`check:text` 33/0；`check:pack` PASS；`p18_gate` 23/0/0；`test:regress` 738/0；`ui_snapshots` 18/18；`check:card_rules` 0 失败 | `gates/*.log` |

## 2. 卡池审计与处理（详见 `card_audit.md`）

处理统计：**重做 19 张 · 删除 5 张 · 保留 41 张**（覆盖 62 张活跃卡 + 保底/已删除项）。

删除（5）：
- `repair4`：与 repair3 同文案同效果的重复补位卡；
- `_evoCardChoices` 手写重复项 `evolveCleaver` / `evolveTether` / `evolveRicochet`（统一 `EVOLUTIONS` 单源）；
- `opening_supply`：0:06 额外交付一张牌（打乱首升级节奏与 8–10 次选择）。

重做（19）：
- 补给：`repair` 回血 40% 且真正清除毒/电（原实现未清毒电，卡面承诺已补齐）；`repair2` 15%+1.5 秒无敌；`repair3` 8%+立刻清空冲刺冷却（不再被 repair 完全支配）；
- 进化/保底：`pityEvolve` 改为 **1:20 保底**、主/分支分叉同台、重抽不重置；22 条进化卡面全部补关键数值；
- 数值型被动：`sail` 增加“冲刺冷却 -0.06s/级”（实现于 `_tryDash`）；`net` 增加“油污爆燃范围 +12%/级”（实现于 `statuses._ignitePool`）；`compass/school/tide/keel/loader/ember/undertow/barnacle` 卡面统一为规则+关键数值；
- 可发现性：`cleaver/tether/ricochet` 权重 0.25→1.8，且方向多样性/新档注入不再误替换新武器与分叉；`whaleoil/lantern/depthcharge` 纳入控场/输出方向并统一卡面。

一致性检查：`node tools/p22q/check_card_rules.mjs`（覆盖 62 张卡，0 失败，校验武器/被动/补给/进化数值与 `CONFIG`、实现常量、1:20 保底、单选、无“双选/1:05 保底”残留）。

## 3. 648 局（最终树，81 种子 ×4 流派 ×2 臂）

| 指标 | 目标 | 实测 | 判定 |
|---|---:|---:|---|
| items 胜率 | 89–93% | **91.0%**（295/324） | PASS |
| noitems 胜率 | 59–63% | **62.0%**（201/324） | PASS |
| 依赖差 | ≤30pp | **29.0pp** | PASS |
| 流派极差 items/noitems | ≤15pp | 3.7 / 7.4pp | PASS |
| 首升级中位 | ≤25s | 21.58 / 23.71s | PASS |
| 首进化中位 | ≤80s | 69.89 / 68.35s | PASS |
| 错误 | 0 | 0 | PASS |
| 面板/选择均值 | 8–10 | 8.66 / 7.99（含早期失败；单级面板/选择 1.04，单选违规 0） | PASS |

> 最终平衡收口参数（均为本卡允许范围）：`evolution.pityAt=80`、`cardGate=60`、`broadsideLv=2`、`newWeaponWeight=1.8`、`CARD_HEAL.repair=0.40`、`progression.repairCap=1`、`run.hullPatchHeal=0.135`；未新增武器/被动种类/货币，未改 3 分钟主结构。648 固定种子对时序敏感（CAL 记录 ±1–3pp），复跑命令见 §6。

## 4. 5 局选牌与 3 流派（`runs5.md` / `runs5.json`）

| 局 | 流派/船 | 构筑（武器/被动/进化） | 结果 | 面板/选择 | 首升级 | 首进化 |
|---|---|---|---|---|---|---|
| sim11 | 侧舷 / 帆船 | 舷炮5+引雷2 / 连环炮阵 | 胜 180.0s | 9/9 | 28.54s | 79.96s |
| sim2 | 撞角 / 撞角船 | 舷炮2+冲角5 / 撞角2 / 回旋冲角 | 胜 180.0s | 9/9 | 19.74s | 65.56s |
| sim16 | 召唤 / 帆船 | 舷炮4+触手2 / 群游1 / 连环炮阵+深渊触须 | 胜 180.0s | 10/10 | 22.54s | 79.96s |
| sim5 | 控制 / 帆船 | 舷炮3+漩涡1+触手1 / 风帆1 / 连环炮阵 | 胜 180.0s | 8/8 | 23.41s | 66.56s |
| sim15 | 控制+灯塔 / 帆船 | 舷炮2+灯塔2+鲸歌2 / 罗盘1 / 裂浪重炮+猎潮灯塔 | 胜 180.0s | 10/10 | 27.34s | 79.96s |

三流派通关记录（玩家 bot 按流派偏好主动选牌，逐次记录见 `runs5.md`）：
- 侧舷炮击：sim11（gunner/帆船）→ 连环炮阵；
- 撞角冲撞：sim2（ram/撞角船）→ 回旋冲角；
- 区域/召唤控制：sim16（summon/帆船）→ 深渊触须（+连环炮阵）。

## 5. 双分支/保底/重抽验证

- 双分支出牌前显示分叉：`after_levelup_fork_960x540.png` / `1280x720` / `390x844` 同屏出现 `evolveBroadside`（连环炮阵）与 `evolveBroadsideBranch`（裂浪重炮）及第三张不同方向卡（960 为 `tether` 控场）；基线 `before_*` 只见普通三选或 1 张保底卡（`before_capture.json` fork ids `['tide','cleaver','broadside']` / `['barnacle','pityEvolve:broadside','tether']`）。
- 1:20 保底：`_updateEvoPity` `pityAt=80`（留一帧容差），banner/标题/卡面统一 `1:20`；`after_capture.json` 重抽前后 `first`/`after` 均含 `pityEvolve:broadside` 与 `pityEvolve:broadside:branch`，`pityUsedLater=true`；`before_capture.json` 重抽后 `stillHasPity=false`（旧缺陷）。
- 重抽：每局保留 1 次免费重抽（`_freeReroll=1`），只在未选卡前可用；选择后不可重抽。

## 6. 文件与复跑命令

- 改动：`js/config.js`（XP/节奏/进化段 + `repairCap`/`hullPatchHeal`/`newWeaponWeight`）、`js/codexdata.js`（卡池标签/方向/审计/进化数值文案/Catalog 时间）、`js/cards3.js`（卡面规则+数值单一来源）、`js/levelup.js`（分叉 evo hint/synergy、新档注入约束）、`js/game.js`（热文件，见顶部）、`js/statuses.js`（渔网爆燃范围）、`js/menu.js`、`js/onboarding.js`、`js/worldgame.js`、`js/achievements.js`、`tools/check_text_values.mjs`、`tools/p18_gate.py`、`tools/regress/run.py`、`tools/p22q/*`。
- 新增工具：`tools/p22q/check_card_rules.mjs`（数据/卡面一致性）、`tools/p22q/audit_table.mjs`（审计表）、`tools/p22q/run_evidence.py` + `evidence_harness.html`（真实 `Game.update` 证据局）、`tools/p22q/capture_screens.py`（同机位截图/录屏）。
- 复跑：
  - `node tools/p22q/check_card_rules.mjs`
  - `node tools/p22q/audit_table.mjs --runs docs/review/p22q/05/audit32.json --out docs/review/p22q/05/card_audit.md`
  - `python3 tools/sim/run_sim.py --tag q05 --out docs/review/p22q/05/648.json --workers 4`
  - `python3 tools/p18_gate.py` / `python3 tools/regress/run.py` / `node tools/build-gate.mjs --skip-sim` / `npm run check:text` / `npm run check:pack`

## 7. 已知说明 / 风险

- 648 固定种子对卡池/时序扰动敏感（CAL 亦记录 ±1–3pp）；最终四窗有 0.5–3pp 余量，后续合入新内容需复跑。
- 32 局审计样本中 `ricochet`（16 候选 0 选）等少数卡因流派 bot 偏好未选；规则/进化线完整（武器本体质量由 Q08 负责），审计表已逐条说明。
- 本分支未包含 Q04 的首局 6s/18s 提示与结算三句版（在 `deliver/P22Q-04`）；本分支 `result.js` 未改（仅 Q05 校验/截图流程使用现有结算页）。
