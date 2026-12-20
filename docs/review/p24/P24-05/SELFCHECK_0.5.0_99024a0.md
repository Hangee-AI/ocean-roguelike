# P24-05 · 30 秒证明包 一页自查表

- 版本：`0.5.0` · 代码 HEAD：`99024a0`（基线 `deliver/P22Q-INT` @ `93987f2`）
- 分支：`deliver/P24-gameplay` · 日期：2026-12-20
- 录制环境：Linux / Chrome headless / 无 GPU（视频走游戏内置 2D 海面降级渲染，输出仍为 1280×720）

## 1. 珊瑚礁湖（lagoon）5 局原始时间轴（`docs/review/p24/evidence/runs5.json`）

| 局（流派/船） | 首升级 | 次选择 | 首进化 | Boss 出现/击杀 | 撤离/结算 | 单张面板/选择 | 最大空转 | 构筑/结果 |
|---|---:|---:|---:|---|---:|---:|---:|---|
| sim2 ram/撞角船 | 15.61s | 30.05s | 79.96s | 140.01 / 152.12s | 170.02 / 180.03s | 10 / 10 | 2.97s | 炮3·冲4·刃2·角1 · 破城冲角 · 胜 |
| sim3 newgear/帆船 | 15.87s | 30.05s | 61.82s | 140.01 / 151.65s | 170.02 / 180.02s | 9 / 9 | 3.97s | 炮★5·帆2 · 裂浪重炮 · 胜 |
| sim5 control/帆船 | 16.24s | 30.12s | 79.96s | 140.01 / 148.85s | 170.02 / 180.03s | 9 / 9 | 4.57s | 炮4·油1·藤2 · 连环炮阵 · 胜 |
| sim11 gunner/帆船 | 24.08s | 31.18s | 79.96s | 140.01 / 147.02s | 170.02 / 180.03s | 10 / 10 | 5.90s | 炮3·弹3·骨1·烬1 · 连环炮阵+连环震爆 · 胜 |
| sim16 summon/帆船 | 21.44s | 33.85s | 79.96s | 140.01 / 148.71s | 170.02 / 180.02s | 10 / 10 | 3.77s | 炮4·豚2·拖1·群1 · 连环炮阵 · 胜 |

- 首升级中位 **16.24s**（5/5 ≤25s）；首进化中位 **79.96s**（≤80s）；Boss 2:20（要求 2:15–2:45）；2:50 撤离、3:00 结算；无 >10s 空转（最大 5.90s）。
- 失败路径：`fail_run.json`（sim2 ram 无道具，153.49s 被鱼群撞沉，8/8 单张，结算显示 死因/亮点/构筑/下局）。胜利路径：上表 5 局 + 视频 + `05_result`。

## 2. 单屏三选一 / 一次一张 / 免费重抽 / 无保送

- 升级面板全部 3 张、`picksRequired=1`；`panelViolations=0`、`panelsWithPicksNot1=0`；每局总单张选择 8–10 次（5 局：9/9/10/10/10；失败局 8）。
- 免费重抽探针 `rules_probe.json`：开局 `_freeReroll=1`；重抽后三选一换牌（cleaver/broadside/sail → trawl/broadside/ricochet），`_freeReroll=0`、二次重抽被拒；选 1 张后面板关闭；`singleCardOnly/oneFreeReroll/pickClosesPanel` 全 true。
- 无系统保送：`no_evolve_choice.json` 在 1:20 保底面板只给选项（`pityEvolve:broadside:branch`/`pityEvolve:broadside`/`tether`），玩家拒绝进化后整局 `evoNames=[]`、`autoGiftCount=0`、`evolveFromNonPick=0` 仍通关；5 局进化路线各不相同（破城冲角/裂浪重炮/连环炮阵/连环震爆）。

## 3. 两种不同构筑通关记录（原始记录见 `runs5.json` `pickLog`）

1. **冲撞流（sim2 ram/撞角船）**：`charge`→`charge`→`broadside`→`broadside`→保底选 `破城冲角`（79.96s）→`ricochet`×2 → 180.03s 胜；构筑 `炮3·冲4·刃2·角1·进化 破城冲角`。
2. **重炮流（sim3 newgear/帆船）**：`broadside`→`sail`→`broadside`→分支选 `裂浪重炮`（61.82s）→`broadside`×2→`sail` → 180.02s 胜；构筑 `炮★5·帆2·进化 裂浪重炮`。
3. 附加：sim11 gunner 双进化（`连环炮阵` 79.96s + `连环震爆` 112.33s）胜。

## 4. 因果可读与镜头（数据见 `runs5.json` `p24`，画面见 30s 视频与 5 张截图）

- 移动/冲刺：IDLE 外冲 51–55 次/局；冲刺残影+水花+按钮冷却环（HUD）可见；自动开火 478–697 发/局（炮口火光/后坐/弹道）。
- 受击/击杀：受击记录 1764–2352 次/局（闪白/震动/血条/飘字），击杀 645–766（经验荧光/连杀）。
- 进化：`进化` 事件触发慢动作+震屏+冲击环+船体形态（截图 `04_evolution`，视频 18–20s）。
- Boss 两阶段：140.0s 珊瑚礁母上涌，144–148s 血量阈值转二阶段（`bossPhaseLog enrage`，截图 `04c_boss_phase2`，视频 24s）。
- 镜头：残差 RMS 1.76–1.82px/帧、步进抖动 RMS 1.33–1.38px/帧；最大瞬移 26–28px 仅出现在冲刺/瞬移相位（相机指数阻尼跟随），无持续抖动；见视频。
- 结算：真实构筑行（如 `炮★5 · 帆2 · 进化 裂浪重炮` / `炮4 · 豚2 · 拖1 · 群1 · 进化 连环炮阵`）+ 数据驱动下局建议（`_winNextTip` / `_nextRunTip`）。

## 5. 视觉线新资产接入状态（全部「待接」，未画占位图）

总表：`js/p24art.js`（所有槽位 `status='pending'`、`src=null`；未 ready 不发请求、不绘制）。空槽接入点：

| 资产 | 槽位键 | 接入点 | 状态 |
|---|---|---|---|
| 帆船三阶 | `p24Ship_sail_s1/s2/s3`（全船型同槽） | `js/ship.js` render() 全身贴图优先 | **待接**（视觉线未交） |
| 珊瑚礁母 | `p24Boss_reef` | `js/biomeBoss.js` renderUnder()/`_drawPortrait()` | **待接** |
| 3 敌人 | `p24Enemy_<kind>`（12 类槽） | `js/fish.js` render() 贴图优先 | **待接**（3 张未交） |
| 3 武器进化 | `p24Evo_evo_<weapon>[_branch]`（全表） | `js/ship.js` `_drawP24EvoArt` + `p24EvolutionForPlayer` | **待接**（3 张未交） |

## 6. P24-05 交付物（文件名含版本+HEAD）

- 录屏：`P24-05_0.5.0_99024a0_30s_1280x720.mp4`（1280×720 / 30fps / 931 帧 / 31.03s；连续单次录制，无剪辑；普通战斗段倍速、升级/进化/Boss 转阶段/结算 1x 展示）。
- 5 张核心截图（1280×720）：`01_menu`、`02_combat`、`03_levelup`、`04_evolution`、`05_result`；附加 `00_prep`、`04b_boss`、`04c_boss_phase2`。
- 三视口布局留证（1280×720 / 960×540 / 844×390）：`docs/review/p24/evidence/views/P24-04_0.5.0_99024a0_{menu,combat,levelup,boss,result,result_fail}_<vp>.png`；目视无裁切/重叠；`views.json` 三视口 `errors=[]`。
- 控制台：视频/截图/探针记录 pageerror/console.error 均为 **0**。

## 7. 门禁与回归（最终树）

- 见 `docs/review/p24/evidence/gates/`：build-gate PASS、check:text 34/0、check:card_rules 0、check:pack PASS、p18_gate 23/0/0、ui_snapshots 18/18 PASS（3 张 result 基线因新增构筑行有意更新）。
- 回归：quick **680/0** + runs,monkey **129/0** = **809/0**（`evidence/gates/regress-*.txt`）。
- 648：**errors 0；items 90.4%（293/324）、noitems 61.7%（200/324）、依赖差 28.7pp**；本轮不作为交付质量证明，仅作 A 类改动回归护栏（`evidence/648.json` / `648_report.md`）。
