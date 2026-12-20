# P22-Q03 战斗可读性 · 交付报告

> **碰热文件**：`js/game.js`（只改战斗可读性表现段：`_renderOrbs`、护盾/治疗渲染、`_renderThreatMarkers`/`_renderEdgeCues`、`_readabilityThreats`、Boss 预警期鱼群停手开关、暂停页战况摘要）；未改 `js/levelup.js`、`js/menu.js`、`js/config.js` 的 XP/节奏段，未改数值平衡。
>
> 结论：**PASS**（7 类颜色语义 + 形状/描边/闪烁第二编码落地；三视口 0 裁切、0 按钮互压；灰度/色弱模拟下敌我弹幕与危险区仍可区分；鱼/精英/Boss 预警最小 0.36s≥0.3s、屏幕外有边缘方向提示、Boss 预警期暂停新起手弹幕；HUD 精简为生命/等级/冷却/连杀潮涌/Boss 血阶段，其余进暂停/结算；门禁与 737 项回归全绿）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24`（P21-INT2+CAL）
- 分支：`deliver/P22Q-03`（不 force、不推 main / `p20/integration`）
- 证据目录：`docs/review/p22q/03/`
- 颜色语义表：[color_semantics.md](../review/p22q/03/color_semantics.md)
- 不可读问题清单：[issues.md](../review/p22q/03/issues.md)

## 1. 改动清单

| 文件 | 改动 |
|---|---|
| `js/readability.js`（新） | `SEMANTICS` 七类语义（我方弹幕/敌方弹幕/可拾取/危险区/护盾/治疗/Boss 预警）含色值、亮度、形状、描边、闪烁、第二编码说明；`lumOf`/`contrastOf`/`semanticSummary`；绘制器 `drawPickupRing` / `drawShieldRing` / `drawHealPlus` / `drawThreatWarning` / `drawOffscreenCue` |
| `js/design/worldkit.js` | `playerBullet` 强化为高亮实心箭头 + 深墨描边 + 菱形核心；`enemyBullet` water 弹改为暗色圆核 + 四向刺 + 2.6Hz 外环脉冲 + 亮红描边，ink 弹统一暗心红边星形；灰度/色弱下形状与亮度均分开 |
| `js/game.js`（热） | XP/补给球加呼吸环+菱形（`drawPickupRing`）；寒潮护盾/无敌圈统一 `drawShieldRing`、救生筏统一 `drawHealPlus`；新增 `_readabilityThreats` / `_renderThreatMarkers`（鱼/精英蓄力虚线警戒环+`!`）与 `_renderEdgeCues`（屏幕外方向楔形+文字标签，最多 6 个）；Boss telegraph/strike 期间 `fishSchool._holdNewAttacks=true`；暂停页新增 4 行战况（击杀/计时/等级/进化/连杀/道具/构筑/撤离），结算页原有完整战报 |
| `js/hud.js`（战斗 HUD 段） | 新增 `_renderMinimalCombatHud`：战斗只留生命（含状态小签）、等级+细经验、冲刺/技能冷却、连杀/潮涌、Boss 血/阶段、撤离阶段倒计时；移出小地图、击杀/计时面板、击杀滚动条、构筑图标、Buff 条、阶段签、异常徽章；`hudObstacles` 同步收敛为 4 块；`_renderModalHud` 只留生命/等级/经验/提示；`renderCoop` 去掉小地图/击杀条/构筑条/Buff；受击/低血改外缘提示（中心透明）；Banner 按左右 HUD 间隙居中限宽 |
| `js/fish.js` | 仅加 2 行：`_holdNewAttacks` 字段 + 预算置零（Boss 预警期暂停新起手鱼群攻击）；不改鱼种数值/行为 |
| `tools/ui_snapshots/baseline/hud_*.png` | 仅更新 `hud` 3 视口基线（Q03 最小 HUD 为预期改动）；其余 15 张未动 |
| `docs/review/p22q/03/**` | 三视口普通/密集弹幕/5 Boss 截图、Boss 二阶段、预警/边缘提示、暂停页、语义图例与灰度/色弱模拟、before/after 对照、3 分钟实录、指标 JSON、采集脚本 |

## 2. 对照任务卡逐条

1. **颜色语义 + 第二编码**：`color_semantics.md` 给出 7 类语义表与亮度/对比度（我方 0.928、治疗 0.664、护盾 0.586、Boss 0.460、可拾取 0.430、敌方 0.272、危险区 0.189）；我方=高亮实心箭头+菱形，敌方=暗色圆核+四向刺+亮环脉冲/暗心星形，可拾取=菱形+呼吸环，危险区=斜线 hatch+流动虚线边，护盾=双实线弧+刻度+旋转虚线环，治疗=十字+上升十字，Boss 预警=hatch+双线边+方向楔形+文字+倒计时。证据：`semantic_legend.jpg`、`semantic_simulations.jpg`、`scenes/after_dense_1280x720.jpg` 及灰度/色弱模拟图。
2. **预警/屏幕外/Boss 组合**：全量扫描 `metrics_after.json#telegraphs` 最小预警 0.36s（游鱼冲刺），`under03=[]`；精英/Boss 0.6–1.1s；`_readabilityThreats` 统一兜底（实测 5 个标签：电鳗蓄电/河豚引爆/裂礁冲刺/精英·雷躯/精英·唤潮）；`_renderEdgeCues` 屏幕外边缘提示（实测 3 个标签：裂礁冲刺/精英·断潮猎手/电鳗蓄电）；Boss telegraph/strike 期间 `_holdNewAttacks=true`、鱼群新起手预算 0（`bossGuard` 实测），避免 Boss 预警期再叠一套无提示起手弹幕。
3. **层级**：`color_semantics.md §3` 列出 render 顺序；`vfx` 粒子在敌我弹幕之下，玩家炮弹在 Boss/特效之上，HUD 在弹幕之上但最小 HUD 只占边角；预警环/边缘提示不压操作区；地标为静态低饱和手绘并有墨线轮廓，与高亮运动弹幕区分（见三视口截图）。
4. **HUD 精简**：`_renderMinimalCombatHud` 仅保留生命/等级/冲刺技能冷却/连杀潮涌/Boss 血阶段（+撤离阶段倒计时、状态小签）；暂停页新增 4 行战况（`scenes/after_pause_*.jpg`），结算页保留完整战报。
5. **触屏安全区与热区**：`metrics_after.json#viewports.*.layout` 三视口 `inBounds=true`、`overlaps=[]`、`hudObstacles=4`；冲刺/技能中心距 ≥74px（半径和 52px）；暂停按钮 `max(44,24)` 热区；`controlLayout(sw,sh)` 继续按 `game.safe` 计算，regress「极端安全区」「双指操作」通过。

## 3. Before / After 数据

| 指标 | before | after |
|---|---:|---:|
| HUD 障碍块（`hudObstacles`） | 6（小地图/击杀面板/击杀条/构筑/Buff/状态） | 4（生命+等级+状态 / 右上连杀潮涌 / Boss 条 / 按钮） |
| 战斗 HUD 信息面板数 | 7 类（小地图、击杀、计时、击杀条、构筑、Buff、异常徽章） | 0（全部移入暂停/结算） |
| 敌方弹幕轮廓 | 箭头/菱形（近似玩家弹） | 暗色圆核+四向刺+外环脉冲；墨弹暗心红边 7 尖星 |
| 玩家弹幕 | 亮箭头+菱形（较细） | 高亮实心长箭头+菱形核心+深墨 1.9px 描边 |
| 鱼/精英统一警戒标记 | 无（仅鱼种自绘） | 虚线环+旋转刻度+`!`，实测 5 类同时可读 |
| 屏幕外攻击边缘提示 | 仅 Boss（生物无） | 鱼/精英方向楔形+文字标签，实测 3 个屏幕外标签 |
| 最低预警时长 | 0.36s（未核对） | 0.36s（`under03=[]`，Boss 0.6–1.1s） |
| Boss 预警期新起手鱼群攻击 | 可叠加 | 暂停（`hold=true, budget=0`） |
| 三视口 HUD/按钮越界/互压 | 旧面板存在拥挤 | 0 越界、0 互压、0 裁切 |
| 三视口 HUD 基线差异 | — | 仅有意图的 `hud_*` 3 张更新（changed 4.9%–11.9%） |

对照图：`docs/review/p22q/03/before_after_sheet.jpg`；密集弹幕灰度/色弱中心图：`scenes/dense_1280x720_{gray,deuteranopia,protanopia}_center.jpg`。

## 4. 验收证据（`docs/review/p22q/03/`）

- **三视口普通战斗**：`scenes/after_normal_{1280x720,960x540,844x390}.jpg`；**密集弹幕**：`scenes/after_dense_*.jpg`；**5 Boss**：`scenes/after_boss_{reef,ice,village,graveyard,trench}_telegraph_{1280x720,960x540,844x390}.jpg`（15 张）+ `after_boss_*_phase2_1280x720.jpg`（5 张，Boss 血条显示二阶段/狂潮相位）。
- **预警/边缘提示**：`scenes/after_telegraph_1280x720.jpg`、`after_edge_cue_1280x720.jpg`；指标 `metrics_after.json#special`、`#telegraphs`。
- **颜色/形状语义**：`semantic_legend.jpg`、`semantic_simulations.jpg`、`color_semantics.md`；密集弹幕灰度/红绿色弱全图 `scenes/dense_1280x720_{gray,deuteranopia,protanopia}.jpg`。
- **HUD 精简/暂停页**：`scenes/after_normal_*.jpg`、`scenes/after_pause_{1280x720,960x540,844x390}.jpg`、`issues.md`。
- **问题清单与修复**：`issues.md`（9 项 before/after + 边界说明）。
- **3 分钟实录**：`recording_3min.mp4`（180.12s 实时连续；自动走位/自动选卡驾驶，非摆拍；65s 首次进化、末期 Boss 出现并存活，游戏内时间推进 147.6s），关键帧 `scenes/rec_3min_{006,060,120,172}s.jpg`，日志 `recording_3min.json`（`frame_ms`：p50 20.1 / p95 25.2 / p99 29.1 / max 78.9ms，>33ms 13 帧 / 4760 帧）。
  - 同 Q02 口径：无头 SwiftShader 下 WebGL 海面单帧约 170ms，实录采用游戏自带 2D 海面降级 + quality=mid（960×540）驱动 30Hz；战斗/弹幕/特效/HUD 均真实渲染，未改数值。
- **before**：`scenes/before_{normal,dense}_*.jpg`、`metrics_before.json`。

## 5. 门禁结果

| 门禁 | 结果 |
|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（128 文件语法 / 363 条本地 import） |
| `npm run check:text` | PASS（33 项，失败 0） |
| `npm run check:pack` | PASS（225 文件 · 3.75 MB / 上限 4.00 MB；忽略规则 24/24） |
| `python3 tools/p18_gate.py` | PASS 22 / FAIL 0 / BLOCKED 0 |
| `python3 tools/regress/run.py`（完整，非 quick） | PASS 737 / FAIL 0 |
| `python3 tools/ui_snapshots/run.py` | PASS 18/18（仅 `hud_*` 3 张按最小 HUD 预期改动重定基线） |

## 6. 未验证 / 如实标注

- 模拟器重编译与 console 扫描：环境无 `douyinide`，按指定命令 `--skip-sim` 跳过，**未验证**；真机/抖音端**未验证**。
- 3 分钟实录使用自动走位/自动选卡驾驶与 2D 海面降级路径（无头环境限制），非人工实录；未改数值。
- 未跑 648（Q03 不改数值/卡池/敌人；按纪律 A 类才要求）。
- 地标未重画（属 Q06/美术），本轮只做层级/对比度隔离。

## 7. 跨 owner / 交接

- 新 `js/readability.js` 为可读性单一语义源；Q11 统一视觉时可直接改 `SEMANTICS` 色值/字形，不需改绘制接入点。
- `js/fish.js` 仅加 Boss 预警期停手开关 2 行；Q07 若重做敌人/Boss，保留 `_holdNewAttacks` 字段即可。
- `tools/ui_snapshots/baseline/hud_*.png` 更新为最小 HUD 基线；Q02 分支各自独立重定，不合流冲突时以最终合并树为准重拍。

## 8. 提交与推送

- 分支：`deliver/P22Q-03`（基于 `0a5ed24`）。
- 代码/证据提交：`d526eb067e42979e0408e735ab957970c7dfb73c`
- 报告提交：本报告提交（分支 HEAD）
- 推送：不 force、不推 `main` / `p20/integration`；token 仅通过进程环境变量 + 临时 `GIT_ASKPASS` 使用，推送后删除脚本，未落盘/未写入 remote/commit/报告/日志。

## 9. 推送确认

- 首次推送成功，0 次重试，无 403：`deliver/P22Q-03 -> origin/deliver/P22Q-03`（`ded82253d0535c1c74c534cdc591e9b91c1e0b71`）。
- 远端 `main` 保持 `28244a074c7b9d66eeaa8784973392cf43709bac` 未变；未推 `p20/integration`；未 force。
- 推送使用进程环境变量 + 临时 `GIT_ASKPASS`，脚本已删除；仓库/提交/报告/日志无 token 残留。
