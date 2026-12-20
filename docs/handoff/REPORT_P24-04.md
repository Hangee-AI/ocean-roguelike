# P24-04 / P24-05 交付报告（U0 样板玩法·手感 + 30 秒证明包）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P22Q-INT` @ `93987f2`
- 工作分支：`deliver/P24-gameplay`（代码提交 `99024a0`；本报告与证据随后合入 `deliver/P24-integration`）
- 日期：2026-12-20
- 环境：Linux / Chrome headless / 无 GPU；视频使用游戏内置 2D 海面降级渲染（`_seaFallback`，见 §5 说明），仍为 1280×720 真实渲染输出。
- 文档边界：不改 `docs/**` 既有文件（仅新增本报告与 `docs/review/p24/**` 证据）；不改版本号；未 force、未推 main / p20/integration。

## 0. 热文件改动段（先看这里）

| 文件 | 改动段（行号/说明） |
|---|---|
| `js/game.js` | ① `_winNextTip()`（L3816-3823）：通关建议改为按本局是否斩杀巨兽/进化数给出；② 巨兽上涌提示（L7343）：`撑到 3:00 撤离`→`撑到 2:50 撤离`；③ `_resultStats().evoListFor`（L8475-8497）：按 `variant` 取分支进化名/图标（修复分支结算误显示基础进化）。未改战斗数值/掉落/卡池/刷怪。 |
| `js/config.js` | `run.rhythm.evacAt` L591 165→170、`run.evacuateAt` L600 165→170（2:50 撤离、3:00 结算）；未改其他数值。 |
| `js/result.js` | 新增 `_buildLine()`（L390-411）并在 `_simpleSummary` 增加 `build`（L429）；`_renderSimpleSummary` 增加「构筑」行（L433-455）。单人结算 4 行：战果/死因、亮点、**构筑**、下局；分数/印章沿用原布局。 |
| `js/menu.js` / `js/onboarding.js` / `js/worldgame.js` / `js/achievements.js` | 仅把 2:45 撤离文案同步为 2:50（倒计时 15 秒→10 秒；巨兽提示 2:20 上涌）；不改逻辑。 |
| `js/p24art.js`（新增） | P24 视觉线资产接入总表：船三阶/渊源礁母/敌人/武器进化全槽位 `pending`（待接），`P24_RUNTIME_SPRITES` 只注入 `ready` 槽位，`p24EvolutionForPlayer()` 供船体进化贴图使用。 |
| `js/images.js` | L4/L84：把 `P24_RUNTIME_SPRITES` 合并进 `SPRITES`（当前为空表，不发请求）。 |
| `js/ship.js` | L784 调用 `_drawP24EvoArt`；L820-827 优先 `p24Ship_${kind}_s${stage}` 全身贴图（待接）；L1489 `_drawP24EvoArt` 进化贴图覆层（待接）。 |
| `js/biomeBoss.js` | L978-979、L1431：优先 `p24Boss_${type}`，回退现有 `p20Boss_*` / `_drawBody`（待接）。 |
| `js/fish.js` | L2242-2247：优先 `p24Enemy_${kind}`，回退旧贴图/程序绘制（待接）。 |
| `tools/ui_snapshots/baseline/result_*.png` | 仅 3 张 result 基线因新增「构筑」行有意更新（hud 基线未动）。 |
| `tools/p24/*`（新增） | `evidence_harness.html`（真实 `Game.update` 5 局/规则证据）、`run_runs.py`、`probe_rules.py`、`capture_p24.py`（三视口截图）、`record_video.py`（30s 录屏）。 |

## 1. 交付结论（对照验收）

| 验收项 | 结果 | 证据 |
|---|---|---|
| 珊瑚礁湖三分钟跑通（lagoon） | PASS：5/5 局 `style=lagoon`/`template=礁湖之眼`，3:00 结算 | `evidence/runs5.json` |
| 首升级 ≤25s | PASS：5 局 15.61 / 15.87 / 16.24 / 24.08 / 21.44s，中位 **16.24s** | 同上 `milestones.firstUpgradePanel` |
| 首进化中位 ≤80s | PASS：5 局 79.96 / 61.82 / 79.96 / 79.96 / 79.96s，中位 **79.96s** | 同上 |
| Boss 2:15–2:45 出现 | PASS：5/5 局 **140.01s（2:20）**；击杀 147.0–152.1s | 同上 `bossActive/bossKilled` |
| 2:50 撤离 | PASS：5/5 局 **170.02s**；结算 180.02–180.03s | 同上 `evacAt/settledAt`；`config.js` L591/600 |
| 无 >10s 空转 | PASS：5 局最大反馈/动作间隔 2.97 / 3.97 / 4.57 / 5.90 / 3.77s | 同上 `maxGap` |
| 单屏三选一、一次一张、每局 8–10 次 | PASS：升级面板全 3 张、`picksRequired=1`、`panelViolations=0`；5 局总单张选择 10/9/9/10/10（失败局 8）；P24 级升级面板无 2 张（非 3 张的仅 2 分支奇遇） | `runs5.json` `panelLog/pickLog`、`rules_probe.json` |
| 无双选面板 | PASS：`panelsWithPicksNot1=0`、`pickChoice` 选 1 后关闭；探针 `closedAfterPick=true` | `runs5.json`、`rules_probe.json` |
| 无系统自动保送固定进化路线 | PASS：`autoGiftCount=0`、`evolveFromNonPick=0`；拒绝 1:20 进化选项整局 0 进化仍通关；5 局路线各异 | `runs5.json`、`no_evolve_choice.json` |
| 保留一次免费重抽 | PASS：开局 `_freeReroll=1`；重抽换牌后=0、二次被拒 | `rules_probe.json` |
| 至少两种构筑通关 | PASS：冲撞流（sim2 破城冲角）与重炮流（sim3 裂浪重炮）；另 sim11 双进化（连环炮阵+连环震爆） | `runs5.json` `pickLog` |
| 视觉线新资产接入 | **待接**（视觉线未交付）：已留船三阶/渊源礁母/敌人/3 武器进化接入点与空槽表，未画占位图 | §4、`js/p24art.js` |
| 因果可读 + 镜头不抖 | PASS（数据+画面）：移动/冲刺/开火/受击/击杀/进化/Boss 二阶段均可见；镜头残差 RMS 1.76–1.82px/帧、步进抖动 RMS 1.33–1.38px/帧 | `runs5.json` `p24`、视频/截图 |
| 失败与胜利两条路径完整 | PASS：胜利 5 局；失败 sim2 ram 无道具 153.49s 被鱼群撞沉，结算有真实构筑与下局建议 | `fail_run.json`、`views/*_result_fail_*` |
| 结算真实构筑与下一步建议 | PASS：结算新增「构筑」行（真实武器/被动等级+进化名）+ 数据驱动下局建议 | `05_result`、`views/*`、`result.js` |
| 三档视口不裁切 | PASS：1280×720 / 960×540 / 844×390 的菜单/战斗/升级/Boss/胜利/失败结算逐张目检无裁切；`errors=[]` | `evidence/views/` 与 `views.json` |
| 0 P0/P1、控制台 0 未处理错误 | PASS：采集与探针 `pageerror/console.error` 0；无 P0/P1 缺陷单 | `record.json`、`views.json`、`rules_probe.json` |
| 30 秒 1280×720 实机录屏 | PASS：`P24-05_0.5.0_99024a0_30s_1280x720.mp4`（1280×720 / 30fps / 31.03s / 连续单次） | `docs/review/p24/P24-05/` |
| 5 张截图 + 一页自查表 | PASS：01 menu / 02 combat / 03 levelup / 04 evolution / 05 result（另附 prep/boss/phase2）+ `SELFCHECK_0.5.0_99024a0.md` | 同上 |

## 2. 珊瑚礁湖 5 局原始时间轴（`docs/review/p24/evidence/runs5.json`）

原始数据字段：`milestones`、`panelLog`、`pickLog`、`secLog`、`kills10`、`p24.camera/p24.result`。5 局均强制 `style=lagoon`，30Hz 真实 `Game.update`。

| 局 | 流派/船 | 胜/负 | 击杀/等级 | 面板/选择 | 首升级 | 次选择 | 首进化 | Boss 出现/击杀 | 撤离/结算 | 最大空转 | 构筑/进化 |
|---|---|---|---:|---:|---:|---:|---:|---|---:|---:|---|
| sim2 | ram/ram | 胜 180.03s | 645 / Lv10 | 10/10 | 15.61s | 30.05s | 79.96s | 140.01 / 152.12s | 170.02 / 180.03s | 2.97s | 炮3·冲4·刃2·角1 · 破城冲角 |
| sim3 | newgear/sail | 胜 180.02s | 761 / Lv10 | 9/9 | 15.87s | 30.05s | 61.82s | 140.01 / 151.65s | 170.02 / 180.02s | 3.97s | 炮★5·帆2 · 裂浪重炮 |
| sim5 | control/sail | 胜 180.03s | 740 / Lv9 | 9/9 | 16.24s | 30.12s | 79.96s | 140.01 / 148.85s | 170.02 / 180.03s | 4.57s | 炮4·油1·藤2 · 连环炮阵 |
| sim11 | gunner/sail | 胜 180.03s | 742 / Lv10 | 10/10 | 24.08s | 31.18s | 79.96s | 140.01 / 147.02s | 170.02 / 180.03s | 5.90s | 炮3·弹3·骨1·烬1 · 连环炮阵+连环震爆 |
| sim16 | summon/sail | 胜 180.02s | 766 / Lv10 | 10/10 | 21.44s | 33.85s | 79.96s | 140.01 / 148.71s | 170.02 / 180.02s | 3.77s | 炮4·豚2·拖1·群1 · 连环炮阵 |

- 失败局（`fail_run.json`）：sim2 ram 无道具，153.49s 被鱼群撞沉，8 次单张选择，构筑 `炮2·冲4·角2·进化 回旋冲角`，下局建议 `补风帆，就能进化连环炮阵`。
- 原始数据文件：`runs5.json`（5 局全量）、`fail_run.json`（失败局）、`no_evolve_choice.json`（拒绝进化）、`rules_probe.json`（重抽/单选）。

### 2.1 两种构筑通关记录（逐次选牌）

**A. 冲撞流 · sim2 ram/撞角船（胜 180.03s，斩杀珊瑚礁母 152.12s）**
`15.61s charge（突进冲角） → 30.05s broadside → 41.45s charge → 55.26s broadside → 63.56s 奇遇 → 79.96s 保底选 破城冲角［进化］ → 86.42s ricochet → 102.97s 奇遇 → 136.51s ricochet → 171.86s charge`
升级面板 8 次，全 3 张、全单选；构筑 `炮3·冲4·刃2·角1·进化 破城冲角`。

**B. 重炮流 · sim3 newgear/帆船（胜 180.02s，斩杀珊瑚礁母 151.65s）**
`15.87s broadside → 30.05s sail → 45.95s broadside → 61.82s 分支选 裂浪重炮［进化］ → 74.66s 奇遇 → 88.86s broadside → 111.67s 奇遇 → 141.63s broadside → 176.16s sail`
升级面板 7 次，全 3 张、全单选；构筑 `炮★5·帆2·进化 裂浪重炮`。

**C. 附加双进化 · sim11 gunner/帆船（胜 180.03s）**：`连环炮阵` 79.96s + `连环震爆` 112.33s；构筑 `炮3·弹3·骨1·烬1`。

### 2.2 规则探针（`rules_probe.json` / `no_evolve_choice.json`）

- 单屏单选：`opened.picksRequired=1`、`openedAfterReroll.picksRequired=1`、`doublePanelViolation=false`、`closedAfterPick=true`。
- 免费重抽：`startFree=1`；首抽 `cleaver/broadside/sail` → 重抽 `trawl/broadside/ricochet`（`rerollChanged=true`）、`freeAfter=0`、`secondBlocked=true`。
- 无保送：1:20 保底面板为 `['pityEvolve:broadside:branch','pityEvolve:broadside','tether']`；拒绝进化选 `tether` 后 `evoNames=[]`、`firstEvolve=null`、`autoGiftCount=0`、`evolveFromNonPick=0`，仍通关（10 次单张）。

## 3. 玩法/手感/因果可读性

- **移动**：船体三阶剪影（scale 0.56/0.84/1.12；碰撞半径 16/19/22 未改）；尾流/浪花/侧倾；见 `02_combat` 与视频 6–10s。
- **冲刺**：每局 51–55 次；残影+冲刺水花+按钮冷却环；`dashLog` 记录时间点。
- **自动开火**：每局 478–697 发；炮口火光/后坐/双舷弹道；`firstShotAt`。
- **受击/击杀**：受击 1764–2352 次、击杀 645–766；闪白/船体受伤抖动/飘字/经验荧光/连杀提示。
- **进化**：`_flushEvoFx` 慢动作+震屏+冲击环+进化读条与船体形态；`04_evolution` 与视频 18–20s。
- **Boss 两阶段**：140s 上涌（`04b_boss` / 视频 24s），144–148s 转二阶段（`bossPhaseLog: enrage`、`04c_boss_phase2` 的 WARNING/珊瑚狂潮/狂暴阶段横幅 + 新礁柱/礁刺预警）。
- **镜头**：`p24.camera` 记录每帧相机中心位移/残差/二阶差；5 局 `rmsResidual=1.76–1.82px`、`rmsStepJerk=1.33–1.38px/帧`、`maxShipCenterOffset` 与镜头边界钳制内；瞬时最大 26–28px 仅出现在冲刺位移相位（指数阻尼跟随），视频无抖动/回弹。
- **结算**：`result.js` 新增真实「构筑」行与数据驱动「下局」建议：胜利 `给主武器再留一张配套被动…` / `换个流派或换艘船…` / 未斩杀时 `2:20 巨兽上涌后绕到力竭窗口…`；失败按死因/近失给出 `补风帆，就能进化连环炮阵` 等。修复 `evoListFor` 分支名（裂浪重炮/回旋冲角/连环震爆不再误显示基础名）。

## 4. 视觉线资产接入（**全部待接**，未画占位图）

视觉线本轮尚未交付新资产；已按「总表 + 空槽 + 真实渲染接入点」留好，交付后只需在 `js/p24art.js` 把对应槽位改为 `status:'ready'` + `src`（或调用 `registerP24Ready`），无需改业务逻辑：

| 资产 | 槽位 | 代码接入点 | 当前状态 |
|---|---|---|---|
| 帆船三阶 `s1/s2/s3` | `P24_ART_SLOTS.ships.*`（含全船型） | `js/ship.js` L820-827 全身贴图优先；保留现 `ship_*` / 程序绘制回退 | **待接**（视觉线未交） |
| 珊瑚礁母 | `P24_ART_SLOTS.boss.reef` → `p24Boss_reef` | `js/biomeBoss.js` L978-979、L1431（回退 p20） | **待接** |
| 3 敌人 | `P24_ART_SLOTS.enemies.<kind>` → `p24Enemy_<kind>` | `js/fish.js` L2242-2247（回退旧贴图/程序绘制） | **待接**（3 张未交；按实际 kind 填 3 槽） |
| 3 武器进化 | `P24_ART_SLOTS.evolutions.*` → `p24Evo_evo_<weapon>[_branch]` | `js/ship.js` L784/L1489 `_drawP24EvoArt` + `p24EvolutionForPlayer` | **待接**（3 张未交） |

- 集成方式：`P24_RUNTIME_SPRITES` 仅含 `ready` 槽位；未 ready 不会请求 404，也不会绘制任何占位图。
- 当前 `p24ArtStatus()` 返回 4 组全 pending；交付后可在报告/验收里用该函数核对。

## 5. P24-05 30 秒证明包（`docs/review/p24/P24-05/`）

- 录屏：`P24-05_0.5.0_99024a0_30s_1280x720.mp4` — 1280×720、30fps、931 帧、**31.03s**；preview.html 真实渲染连续单次录制，无剪辑/无拼接；流程：主菜单 → 战前船坞确认 → 战斗（含冲刺/开火/受击/击杀）→ 3 选 1 单卡 → 1:20 保底进化（连环炮阵）→ Boss 两阶段（144s 转阶段）→ 2:50 撤离 → 3:00 结算（真实构筑+下局建议）。
- 节奏说明：为在 30 秒内覆盖 3 分钟一局，普通战斗段按自适应倍速推进真实 `Game.update`；升级面板/进化/ Boss 转阶段/结算降至 1x 展示（关键节点时间见 `record.json` `beats`）。
- 渲染说明：本沙箱无 GPU，SwiftShader WebGL 仅 ~2fps；故录制时触发游戏内置「无 WebGL → 2D 海面」降级路径（`_seaFallback`，真实支持路径）并把 `renderTier=mid`，使 1280×720 录制达到可读帧率（~25–30fps）；未改逻辑/界面/文案，未后期处理。
- 5 张核心截图：`01_menu`、`02_combat`、`03_levelup`、`04_evolution`、`05_result`（1280×720）；附加 `00_prep`、`04b_boss`、`04c_boss_phase2`。
- 一页自查表：`docs/review/p24/P24-05/SELFCHECK_0.5.0_99024a0.md`。
- 三视口布局：`docs/review/p24/evidence/views/`（1280×720 / 960×540 / 844×390 × menu/combat/levelup/boss/result/result_fail），`views.json` 记录 `errors=[]`。

## 6. 门禁与回归（最终树）

| 项 | 结果 | 证据 |
|---|---|---|
| build-gate --skip-sim | PASS（130 文件 / 373 import 缺失 0） | `evidence/gates/build-gate.txt` |
| check:text | 34/0 PASS | `evidence/gates/check-text.txt` |
| check:card_rules | 0 失败 / 62 卡 | `evidence/gates/check-card-rules.txt` |
| check:pack | PASS（主包 3.89MB/227 文件；分包 1.35MB） | `evidence/gates/check-pack.txt` |
| p18_gate | PASS 23 / FAIL 0 / BLOCKED 0 | `evidence/gates/p18-gate.txt` |
| ui_snapshots | 18/18 PASS（result ×3 有意更新基线） | `evidence/gates/ui-snapshots.txt` |
| regress quick | 680/0 PASS | `evidence/gates/regress-quick.txt` |
| regress runs+monkey | 129/0 PASS（合计 809/0） | `evidence/gates/regress-runs-monkey.txt` |
| 648 | PASS：errors 0；items **90.4%**（293/324）、noitems **61.7%**（200/324）、依赖差 **28.7pp**（≤30）、流派极差 2.5/12.3pp；首升级中位 20.98/23.64s；首进化中位 76.49/71.06s；核心构筑 85 | `evidence/648.json`、`648_report.md` |

## 7. 残余与说明

1. **视觉线新资产未交付**：船三阶/渊源礁母/3 敌人/3 武器进化均**待接**；接入点与空槽已留好，未画占位图。
2. **无 GPU 帧率**：视频使用内置 2D 海面降级路径 + mid 档，不代表真机 GPU 帧率；真机性能需另行测试。
3. **视频时长 31.03s**（约 30 秒，含开头菜单/船坞与结尾结算停留），文件名按约定带版本与提交 HEAD `99024a0`（证据提交在其后，不改文件名指向的代码提交）。
4. **非 3 张面板**：仅 2 分支奇遇（tideBell/fogWhisper 等）为 2 项；升级面板 100% 3 张、`picksRequired=1`，无 2 张升级面板、无双选。
5. **平衡**：只改 2:50 撤离（evacAt 165→170）与结算/文案/视觉接入位；未改武器/敌人/卡池数值；648 作为回归护栏见 §6。
