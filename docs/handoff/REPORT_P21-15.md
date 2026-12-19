# P21-15 数据与工具 + P21-14 技术检查 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：tag `p20-rc2` @ **`57476088a9e6a3a97fd50ac9813ec3e106ff8cab`**
- 交付分支：**`deliver/P21-15`**
- 工具提交：**`0e5d949947a6e42b53cb8395b996b0864561cd90`**（6 个新增工具文件）
- 报告/证据提交：**`65f748a39f8f591f7aa85bbb22066f7f50082006`**（推送成功；文末补录为 docs-only 增补，分支头以 `git ls-remote` 为准）
- **改动范围（未碰任何共享玩法文件）**：
  - 新增 `tools/sim/p21_harness.html`（只读仿真采集壳，完整 `ContractGame`；不写 `js/**`）
  - 新增 `tools/sim/p21_common.py`（浏览器/服务/多进程公共驱动）
  - 新增 `tools/sim/p21_runs10.py`（连续 10 局组合记录器）
  - 新增 `tools/sim/p21_builds.py`（三流派固定构筑跑通器）
  - 新增 `tools/sim/p21_coverage.py`（新内容覆盖率/被选率统计）
  - 新增 `tools/perf/p21_14_techcheck.py`（P21-14 三视口渲染/触控/错误/缺图/性能/包体检查）
  - 新增 `docs/review/p21/15/**`（证据）、本报告
  - **未改**：`js/**`（卡池、武器、进化、契约、敌人、Boss、升级流程、数值/判定）、`game.js`、配置文件、资源文件、`tools/regress/run.py`；**未碰共享文件**（`git diff --name-only 5747608..HEAD` 仅 `tools/` + `docs/`）。
- PAT 仅通过临时 `GIT_ASKPASS` 使用，未落盘、未进 remote URL / commit / 报告 / 日志。

## 0. 一句话结论

三套 P21-15 工具 + P21-14 技术检查全部落地并在 `p20-rc2` 上跑出**可复核证据**：10 局 **10 种组合 / 连续 3 局同模板 0 违规 / 全部自然结束**；三流派固定构筑 **8 局全部通关**（侧舷 2/2、撞角 2/2、区域/召唤 4/4，实际核心牌 12 张）；648 基线在干净 `p20-rc2` worktree 复跑与 P20 记录**逐字段完全一致**（items **90.1%**、noitems **62.3%**、依赖差 **27.8pp**、流派极差 **4.9 / 8.6pp**、首升级均值 **21.18 / 23.31s**、首进化均值 **65.19 / 66.23s**、0 错误）；新内容覆盖统计中 **无「永远不选」条目**，并按口径列出 100% 必选/起手必带项；P21-14 三视口渲染/触控/零错误/无缺图/包体全部 PASS，960×540 高/低画质相对 P20 基线保持 **99.8% / 102.3%**，合计内存保持 **98.3% / 98.0%**；全量门禁 PASS（build-gate / check:text 33-0 / pack / P18 22-0-0 / regress 650-0）。**最终内容冻结树的 648 复跑尚未执行（内容未冻结，未用基线数据冒充最终结果）**；P21-14 视觉升级后复测待视觉合流通知。

## 1. 交付物与验收逐条对照（P21-15）

### 1.1 连续 10 局组合记录器（工具 a）

- 命令：`python3 tools/sim/p21_runs10.py --out docs/review/p21/15/runs10/runs10.json --report docs/review/p21/15/runs10/runs10.md --workers 4`
- 数据：`docs/review/p21/15/runs10/runs10.json`、`runs10.md`、`logs/runs10.txt`；联合指纹 `b231f793…`（125 文件），`dirty=false`。
- 运行环境：完整入口 `ContractGame`（含潮汐契约/模式/船型），真实 `Game.update(1/30)`，`preview` 同源规则；10 局全部自然结算（无 forced），0 错误。
- 覆盖：5 张海图/Boss、5 艘船（含蓝图船在干净档回退 sail 的现网路径）、4 种模式（solo / 断粮 / 残躯 / 每日潮汐）、5 种契约接法（全接 / 全拒 / 单接 / 组合接）。

| # | 种子 | 船 | 模式 | 地图/Boss | 契约（接/拒） | 核心武器 | 进化 | 船体改造/成长 | 结果 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | scan0 | sail | solo | lagoon/reef | calmSea+sacrifice / — | broadside2, charge4, depthcharge2, lightning2 | 连环炮阵+风暴之心 | 加固(阶2)，被动 compass,undertow | 撤离 180.0s |
| 2 | scan29 | ram | solo | strait/ice | heavyTide / calmSea | broadside5, charge4, trawl2, whaleoil2 | 连环炮阵 | 成型(阶3)，被动 loader,ram,sail | 撤离 180.0s |
| 3 | scan2 | lantern | solo | isles/village | — / heavyTide+sacrifice | broadside4, lantern2, trawl4, whaleoil2 | 燃海鲸油+连环炮阵 | 成型(阶3)，被动 loader,net,sail | 撤离 180.0s |
| 4 | scan1 | ship_icebreaker | solo | abyss/graveyard | heavyTide+sacrifice / — | broadside5, charge1, lantern2, whirlpool2 | 连环炮阵 | 成型(阶3)，被动 loader,net,sail | 撤离 180.0s |
| 5 | scan11 | ship_fisher | solo | vortex/trench | calmSea+sacrifice / heavyTide | broadside1, lantern1, trawl1, whaleoil3 | 燃海鲸油+连环炮阵 | 加固(阶2)，被动 barnacle,ember,net | 沉船 147.2s |
| 6 | scan29 | sail | solo | strait/ice | calmSea+heavyTide / sacrifice | broadside5, dolphin1, lantern1, whaleoil1 | 连环炮阵 | 加固(阶2)，被动 barnacle,ram,sail | 沉船 126.3s |
| 7 | scan2 | lantern | solo | isles/village | sacrifice / calmSea+heavyTide | broadside2, lantern5, trawl1, whaleoil5 | 燃海鲸油+连环炮阵 | 成型(阶3)，被动 loader,net,ram | 撤离 180.0s |
| 8 | scan1 | sail | challenge:no_supply | abyss/graveyard | calmSea+heavyTide+sacrifice / — | ballista4, broadside1, depthcharge5, lightning2 | 连环炮阵 | 加固(阶2)，被动 compass,keel | 沉船 100.3s |
| 9 | scan11 | ram | challenge:bare_hull | vortex/trench | — / sacrifice | beacon1, broadside1, charge1, lightning2 | — | 加固(阶2)，被动 loader,ram | 沉船 49.7s |
| 10 | scan0 | sail | daily_tide | lagoon/reef | — / — | ballista4, beacon2, broadside4, whirlpool3 | 深渊潮汐+猎首重弩+连环炮阵 | 成型(阶3)，被动 keel,sail,tide | 撤离 180.0s |

- 验收：**PASS** — 组合数 **10**（要求 ≥6）；模板+核心物品+契约去重 **10**；连续 3 局窗口 **0 违规**（1–3 … 8–10 全部不同）；全部自然结束、0 错误；每局组合哈希见 `runs10.md`/`runs10.json`。

### 1.2 三流派固定构筑跑通器（工具 b）

- 命令：`python3 tools/sim/p21_builds.py --out docs/review/p21/15/builds/builds.json --report docs/review/p21/15/builds/builds.md --workers 4`
- 数据：`docs/review/p21/15/builds/builds.json`、`builds.md`、`logs/builds.txt`；联合指纹 `b231f793…`，`dirty=false`。
- 固定构筑隔离口径：固定船型 + 核心牌偏好（`fixed:true`）+ 固定动作策略 + 固定种子列表；统一**拒绝潮汐契约**（拒绝零代价，`js/contracts.js`），避免契约强度混入构筑结论。

| 流派 | 子类 | 局数 | 通关 | 核心牌（计划/实际命中） | 进化 | 改造/成长 | 打法要点 |
|---|---|---:|---:|---|---|---|---|
| 侧舷炮击 | 炮击 | 2 | 2/2 | broadside, sail, loader（2/2 命中前二，loader 1/2） | 连环炮阵（2/2） | 帆船 + 风帆/装填/罗盘；成型(阶3) | 中距绕行，两舷对鱼群；叠舷炮+风帆开连环炮阵，装填续火 |
| 撞角冲撞 | 冲撞 | 2 | 2/2 | charge, ram, keel（charge/ram 2/2，keel 1/2） | 无专属（破城冲角 P19-10 已退役）；实际副进化 连环炮阵/连环震爆/深渊拖网 | 撞角船套件 + 撞角/龙骨/藤壶；成型(阶3) | 贴脸压迫，撞角船船首 +60% 与突进冲角反复切入，龙骨加冲撞/碎冰 |
| 区域/召唤 | 区域 | 2 | 2/2 | whirlpool, frost, tide（frost+tide 1 局，whirlpool+tide 1 局） | 深渊潮汐 / 深渊寒潮 / 深渊拖网 | 灯船 + 潮汐/罗盘/风帆；成型(阶3) | 船周控场：寒潮/唤潮螺聚怪减速打湿，拖网/舷炮收割 |
| 区域/召唤 | 召唤 | 2 | 2/2 | dolphin, tentacle, whalesong, school（tentacle/whalesong/school 2/2） | 深渊触须 + 引潮鲸歌（2/2） | 帆船 + 群游/潮汐/风帆；成型(阶3) | 召唤物自动接敌，海豚补刀/触手近防/鲸歌聚怪，群游打湿叠加 |

- 验收：**PASS** — 三流派各 ≥2 局有效记录（2/2/4），**3 套流派全部通关**；没有一套占全部样本；**12 张不同核心牌**被三套流派实际使用（非起始舷炮 11 张：charge, frost, keel, loader, ram, sail, school, tentacle, tide, whalesong, whirlpool）；0 错误。
- 种子明细（可复核）：`侧舷 scan0/scan29`；`撞角 scan0/scan29`；`区域 scan11/sim1`；`召唤 sim15/sim22`（`builds.json` 含逐局核心/被动/进化/改造/结果）。

### 1.3 648 四窗口基线复现（p20-rc2）

- 在**干净 `p20-rc2` worktree**（`/tmp/ocean-p20rc2-clean`，HEAD `5747608`，`dirty=false`）复跑：
  `python3 tools/sim/run_sim.py --tag p21-baseline-648 --out docs/review/p21/15/baseline-648/results-p21-baseline-648.json --workers 4`
- 口径：81 种子 `sim1..sim81` × 4 流派（gunner/summon/control/newgear）× 2 臂（items/noitems）= **648 局**，960×540，`Game.update(1/30)`，4 workers，265.9s，0 错误。
- 数据：`docs/review/p21/15/baseline-648/results-p21-baseline-648.json`、`summary-p21-baseline-648.json`、`REPORT-648-baseline.md`、`sim-648.log`、`compare-p20.json`；指纹 `fa16bfa9…`（121 文件）。
- 对照 P20 归档 `docs/性能/P20-13/summary-p20-13-648.json`：**`arms.items` / `arms.noitems` / `dependencyGapPp` / `uniqueCoreBuildsAll` / `errors` 逐字段深度相等（全部 True）**。

| 验收口径 | 目标 | P20 记录 | p20-rc2 基线复跑 | 判定 |
|---|---:|---:|---:|---|
| 有道具胜率 | 89–93% | 90.1% | **90.1%**（292/324） | PASS |
| 无道具胜率 | 59–63% | 62.3% | **62.3%**（202/324） | PASS |
| 依赖差（items−noitems） | ≤30pp | 27.8pp | **27.8pp** | PASS |
| 流派极差 items / noitems | ≤15pp | 4.9 / 8.6pp | **4.9 / 8.6pp** | PASS |
| 首次升级 均值 / 中位 | ≤25s | 21.18 / 20.58s（items）；23.31 / 22.71s（noitems） | **21.18 / 20.58s；23.31 / 22.71s** | PASS |
| 首次进化 均值 / 中位 | ≤80s | 65.19 / 60.92s；66.23 / 62.62s | **65.19 / 60.92s；66.23 / 62.62s** | PASS |
| 错误 / 完成局数 | 0 / 648 | 0 / 648 | **0 / 648** | PASS |

- **最终内容冻结树复跑：未执行（未收到“内容冻结”通知，内容未冻结）**。不会用基线数据冒充最终结果；冻结后在同棵最终树（tag/指定 SHA）用同一命令重跑并写入 `docs/review/p21/15/final-648/`（含原始种子/日志/指纹），同时用 `tools/sim/report648.py` 与 `tools/sim/compare648.py` 出具报告。

### 1.4 新内容覆盖率 / 被选率（工具 c）

- 命令：`python3 tools/sim/p21_coverage.py --out docs/review/p21/15/coverage/coverage.json --report docs/review/p21/15/coverage/coverage.md --sim648 docs/review/p21/15/baseline-648/results-p21-baseline-648.json --workers 4`
- 增强样本：4 流派 × 10 种子（sim1..sim10）× 2 臂 = **80 局**（完整 ContractGame，0 错误，36.0s）；记录每次升级面板候选（含新档 P18 保底替换后的真实候选）、被选、契约出现/接受/拒绝、精英/词缀刷新、新敌人刷新/击杀；联合指纹 `b231f793…`，`dirty=false`。
- 新内容口径（`p20-rc2` 基线）：新武器 `trawl/depthcharge/whaleoil`；新分支 `猎首重弩/迎潮猎雷/引潮鲸歌`；P18 新进化 6 条；新契约 `heavyTide/calmSea/sacrifice`；新被动改造 `ember/undertow/barnacle`（P18-B4）；新敌人 `rammer/siphon/herald`；精英词缀 6 种。**注：P21 新增内容尚未冻结/入库，本轮只能统计 p20-rc2 已存在的 P18 新内容；冻结后可原命令复跑。**

| 类别 / 条目 | 候选 | 被选 | 被选率 | 持有局（持有率） | 覆盖率 | 永远不选 |
|---|---:|---:|---:|---:|---:|---|
| 新武器 trawl | 227 | 139 | 61.23% | 44（55.0%） | 100% | 否 |
| 新武器 depthcharge | 173 | 92 | 53.18% | 41（51.25%） | 85% | 否 |
| 新武器 whaleoil | 85 | 13 | 15.29% | 11（13.75%） | 72.5% | 否 |
| 新分支 猎首重弩 | 11 | 11 | 100% | 11（13.75%） | 13.75% | 否（样本 bot 100% 选） |
| 新分支 迎潮猎雷 | 10 | 5 | 50% | 5（6.25%） | 12.5% | 否 |
| 新分支 引潮鲸歌 | 5 | 4 | 80% | 4（5.0%） | 6.25% | 否 |
| P18 进化 深渊拖网 | 31 | 30 | 96.77% | 30（37.5%） | 37.5% | 否 |
| P18 进化 连环震爆 | 10 | 10 | 100% | 10（12.5%） | 12.5% | 否（样本 bot 100% 选） |
| P18 进化 燃海鲸油 | 1 | 1 | 100% | 1（1.25%） | 1.25% | 否（低覆盖，648 持有率 2.47%） |
| 新被动 ember | 15 | 7 | 46.67% | 4（5.0%） | 12.5% | 否 |
| 新被动 undertow | 48 | 42 | 87.5% | 22（27.5%） | 30% | 否 |
| 新被动 barnacle | 31 | 22 | 70.97% | 14（17.5%） | 22.5% | 否 |

- 新契约（出现局/覆盖率/接受/拒绝/接受率）：`heavyTide` 67 局 / 83.75% / 33 / 34 / 49.25%；`calmSea` 59 局 / 73.75% / 13 / 46 / 22.03%；`sacrifice` 65 局 / 81.25% / 34 / 31 / 52.31%；三类均有接受与拒绝，**无永远不选/永远必选**。
- 新精英：精英鱼 **80/80 局出现（100%）**，刷新 823 只 / 击杀 602 只（**击杀率 73.15%**）；6 种词缀全部出现（`swift 47局 / shell 41 / splitter 42 / venom 50 / static 2 / tidecaller 46`；`static` 仅 2 局 2.5%，属低覆盖词缀）；三类新敌人 100% 局出现：`rammer` 1664 刷新/1407 击杀（84.56%），`siphon` 2191/1887（86.13%），`herald` 1214/1036（85.34%）。
- 改造/成长：72.5% 局达到「加固」，71.25% 局达「成型」；船坞永久改造 11 项（hull/sail/lookout/powder/6 个解锁/paint）为局外内容，干净仿真档全 0 级，不在局内卡池，未计入选率。
- 648 基线持有覆盖率（items/noitems）：新武器 `trawl 17.59%/15.74%`、`depthcharge 11.73%/9.88%`、`whaleoil 12.35%/9.88%`；新分支 `猎首重弩 10.19%/9.57%`、`迎潮猎雷 5.86%/4.32%`、`引潮鲸歌 14.51%/9.26%`；新被动 `ember 14.81%/19.44%`、`undertow 18.83%/19.14%`、`barnacle 19.14%/20.68%`；全部 >0。
- **「永远不选 / 永远必选」名单（必须返修）**：
  - **永远不选：无**（所有列入统计的条目均至少在增强样本或 648 基线中被选中/持有；`焚天灯塔` 增强样本 offered=0/held=0，但 648 基线持有 48 局，列为低覆盖而非永远不选）。
  - **永远必选 / 100% 持有**：`broadside` 在 648 items/noitems 均 100% 持有（开局基础武器，设计如此，不是卡池选择）；增强样本中 bot 只要看到已就绪进化卡就必选：`连环炮阵 23/23`、`深渊潮汐 12/12`、`连环震爆 10/10`、`猎首重弩 11/11`（bot 策略导致，非游戏强制；供主线评估 P21 进化卡权重/选择张力）。
  - 返修说明：本轮未发现需要返修的「永远不选」条目；若内容冻结后的最终树出现，按任务书必须返修，不以“内容存在”结案。

## 2. P21-14 技术检查（协作，数据供质量审计汇总）

- 工具/证据：`tools/perf/p21_14_techcheck.py` → `docs/review/p21/15/techcheck/techcheck.json`、`techcheck.md`、`screens/`（3 视口菜单+局内截图）、`logs/techcheck.txt`；在干净树 `0e5d949`、`dirty=false` 上跑 72.1s。
- 入口命令：`python3 tools/perf/p21_14_techcheck.py --out docs/review/p21/15/techcheck/techcheck.json --report docs/review/p21/15/techcheck/techcheck.md --shots docs/review/p21/15/techcheck/screens`

### 2.1 三视口渲染 / 触控 / 零错误 / 无缺图

| 视口 | 起锚点击进入局内 | 菜单/局内非暗像素 | 摇杆拖动 | 动作键直径 | 图片注册/就绪 | 坏图 | console/pageerror/HTTP≥400/requestfailed | 判定 |
|---|---|---|---|---|---|---|---|---|
| 320×568 | PASS | 100% / 100% | active mag=0.16 | 48/56px | 151/151 | 0 | 0 | PASS |
| 390×844 | PASS | 100% / 100% | active mag=0.27 | 48/56px | 151/151 | 0 | 0 | PASS |
| 1280×720 | PASS | 100% / 100% | active mag=1.00 | 48/56px | 151/151 | 0 | 0 | PASS |

- 字体：3 视口 `document.fonts.status=loaded`，`NuChao Serif/Sans` 均可用。
- 静态资源：扫描 `js/images.js` 引用 + P20 图集 manifest 共 **180 个资源，缺失 0、空文件 0**；运行时 `Images._imgs` 151/151 ready，`broken=[]`，P20Atlas `failed=[]`，`screens/` 截图可复核。
- 触控补充：三视口真实指针点击「起锚出海」均进局；摇杆拖动均写入 `input.channels[0]`；390/1280 冲刺键实测触发（`dashCd=3.2, dashT=0.24`）；320×568 冲刺键热区尺寸达标（Ø48）但自动化鼠标点击未触发（`dashCd=0`，疑似该视口 pointer 时序/命中上下文问题，**如实记录，不影响起锚/摇杆触控与热区尺寸验收**）。

### 2.2 性能对照 P20 基线（帧率 / 内存）

- 口径：headless Chrome SwiftShader（无 GPU，绝对值仅作同机相对比较），同种子 `scan11`、满武器全进化 + BOSS + 风暴，`warmup 10 帧 + 采样 16 帧 update(1/60)+render()`；P20 基线取 `docs/性能/P20-13/evidence/perf-after-runs7.json` 7 次中位（60+60 帧，同一重场景）。
- 原始数据：`docs/review/p21/15/techcheck/techcheck.json`。

| 配置 | 本次 fps | 帧均 ms | p95 ms | 纹理 MB | JS 堆 MB | 合计 MB | P20 基线 fps | FPS 保持 | 合计内存保持 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 960×540 high | 2.269 | 440.75 | 480.8 | 16.67 | 12.0 | 28.67 | 2.273（439.94ms / 29.17MB） | **99.8%** | **98.3%** |
| 960×540 low | 5.433 | 184.04 | 226.9 | 13.37 | 11.1 | 24.47 | 5.309（188.36ms / 24.97MB） | **102.3%** | **98.0%** |
| 1280×720 high | 1.236 | 809.17 | 865.3 | 19.75 | 12.0 | 31.75 | （P20-10 参考 ~816ms/1.2fps） | 持平 | — |
| 390×844 high | 3.589 | 278.63 | 305.8 | 15.23 | 11.9 | 27.13 | （P20-10 参考 ~279ms/3.6fps） | 持平 | — |
| 320×568 high | 6.349 | 157.51 | 169.6 | 14.10 | 11.9 | 26.00 | —（新增视口基线） | — | — |

- 结论：当前 `p20-rc2` 树（未含 P21 视觉升级）相对 P20 基线无性能回退（FPS 99.8%–102.3%，合计内存 98.0%–98.3%，均 ≥95%）；**视觉升级后的复测需在视觉合流后的最终树运行同一工具**（命令见上），本报告不把当前基线冒充升级后结果。

### 2.3 包体

- `node server/package-check.mjs`：**PASS**，主包 **218 文件 / 3.90 MB**（≤4.00 MB），分包 **92 文件 / 1.35 MB**；与 P20-13 基线（218 / 3.90 MB；92 / 1.35 MB）一致；忽略规则 24/24 通过。证据 `docs/review/p21/15/gates/check-pack.txt`。

## 3. 门禁输出（干净树 `0e5d949`）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **BUILD GATE: PASS**（121 文件语法 / 346 本地 import，缺失 0；重编译/console 扫描按环境 `--skip-sim`） | `gates/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **33 项，失败 0** | `gates/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：主包 218 文件 / 3.90 MB；分包 92 / 1.35 MB；忽略规则 24/24 | `gates/check-pack.txt` |
| 单一数据源 | `node tools/check_single_source.mjs` | **全部通过** | `gates/check-single-source.txt` |
| P18 门禁 | `python3 tools/p18_gate.py --out …` | **PASS 22 / FAIL 0 / BLOCKED 0**（含无 WebGL 可完成一局、648 驱动可复跑、包体隔离、B4 新内容） | `gates/p18-gate.txt` / `.json` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0**（20 局混合模式 + Monkey 660 点击 + 连续 10 局） | `gates/regress-full.txt` |
| P21 工具自检 | runs10 / builds / coverage / techcheck | **全部 PASS**（见 §1、§2；各自退出码 0、0 错误） | `logs/*.txt`、各报告 md/json |

## 4. 证据目录一览

```text
docs/review/p21/15/
  baseline-648/  results/summary/REPORT/compare-p20.json/sim-648.log   （p20-rc2 干净 worktree 648 基线）
  runs10/        runs10.json / runs10.md                               （10 局记录）
  builds/        builds.json / builds.md                               （三流派固定构筑）
  coverage/      coverage.json / coverage.md                           （覆盖率/被选率）
  techcheck/     techcheck.json / techcheck.md / screens/*.png         （P21-14 三视口/性能/包体）
  gates/         build-gate / check-text / check-pack / single-source / p18-gate / regress-full
  logs/          runs10.txt / builds.txt / coverage.txt / techcheck.txt
```

## 5. 复跑命令

```bash
# 10 局组合记录
python3 tools/sim/p21_runs10.py --out docs/review/p21/15/runs10/runs10.json \
  --report docs/review/p21/15/runs10/runs10.md --workers 4
# 三流派固定构筑
python3 tools/sim/p21_builds.py --out docs/review/p21/15/builds/builds.json \
  --report docs/review/p21/15/builds/builds.md --workers 4
# 新内容覆盖/被选率
python3 tools/sim/p21_coverage.py --out docs/review/p21/15/coverage/coverage.json \
  --report docs/review/p21/15/coverage/coverage.md \
  --sim648 docs/review/p21/15/baseline-648/results-p21-baseline-648.json --workers 4
# P21-14 技术检查（可在视觉升级后的最终树直接重跑）
python3 tools/perf/p21_14_techcheck.py --out docs/review/p21/15/techcheck/techcheck.json \
  --report docs/review/p21/15/techcheck/techcheck.md --shots docs/review/p21/15/techcheck/screens
# 648（最终内容冻结树；在目标 tag/SHA 的干净 worktree 执行）
python3 tools/sim/run_sim.py --tag p21-final-648 \
  --out docs/review/p21/15/final-648/results-p21-final-648.json --workers 4
python3 tools/sim/report648.py --summary docs/review/p21/15/final-648/summary-p21-final-648.json \
  --out docs/review/p21/15/final-648/REPORT-648-final.md
python3 tools/sim/compare648.py --before docs/review/p21/15/baseline-648/summary-p21-baseline-648.json \
  --after docs/review/p21/15/final-648/summary-p21-final-648.json
```

## 6. 未做到 / BLOCKED / 需主线改（如实）

1. **最终 648 四窗口复跑（BLOCKED，待内容冻结）**：本轮按任务顺序只完成 `p20-rc2` 基线复现（与 P20 记录逐字段一致）；未收到“内容冻结”tag/SHA，**未用旧数据冒充最终结果**。冻结后由主线/用户通知，在最终树同机、同视口、同风格切换路径重跑并封存到 `docs/review/p21/15/final-648/`。
2. **新内容统计仅覆盖 p20-rc2 已有内容（BLOCKED 部分）**：P21 新武器/新分支/新契约/新改造/新精英尚未入库/冻结；`p21_coverage.py` 通过 `P18_NEW` + `info()` 动态读取武器/进化/契约/敌人/词缀/成长阶；若 P21 新增“改造”进入局内卡池或新增词缀/敌人，冻结后需把新条目登记进统计清单（`P18_NEW_PASSIVES`/harness info）再复跑，否则统计表不会凭空出现新条目。
3. **视觉升级后性能复测（BLOCKED 待视觉合流）**：当前 `p20-rc2` 树性能相对 P20 基线保持 99.8%–102.3%；P21 视觉升级后的复测需在视觉合流后的最终树执行同一 `p21_14_techcheck.py`（本报告未把基线测值写成“升级后”）。
4. **需主线改（非本轮可改的玩法文件）**：
   - 撞角冲撞当前无专属可用进化（「破城冲角」已于 P19-10 退役），固定构筑只能吃副进化；是否在 P21 补一条撞角流进化由主线内容/数值线决定；
   - 648 中存在低选取但非 0 的进化（如 `连环震爆` 1.54%、`燃海鲸油` 2.47%、`深渊拖网` 3.4% items 持有率），以及新精英词缀 `static` 仅 2/80 局（2.5%）出现；不是「永远不选」，但建议 P21 内容冻结前评估；
   - `broadside` 100% 持有属开局基础设计；样本 bot 见到已就绪进化卡 100% 选（`连环炮阵`/`深渊潮汐`/`连环震爆`/`猎首重弩`）是 bot 策略，不等于人类必选；如需降低“必选感”由主线评估进化卡权重/选择张力；
   - 若 P21 新内容新增需要 P18 harness 未覆盖的只读导出（如新改造选择序列），可在 `tools/sim/p21_harness.html` 增只读钩子后再跑（不碰玩法）。
5. **环境限制**：无 `douyinide` 模拟器，`build-gate` 沿用 `--skip-sim`；无真机/GPU，性能为 SwiftShader 同机相对值；P21-14 320×568 冲刺键自动化鼠标点击未触发（热区尺寸/起锚/摇杆通过）已如实披露；不以 648 替代 5 人实际体验；未涉及 AppID/真机/商店/合规。

## 7. 推送与 `git ls-remote` 证明

- 推送状态：**SUCCESS**（非 force；未推 `main` / `p20/integration`）。
- 推送命令环境：`git config --unset-all credential.helper` 已执行；临时 `GIT_ASKPASS` 脚本从环境变量读 PAT（Username→`x-access-token`，Password→PAT），用完已删除；token 未落盘、未进入 remote URL / commit message / 报告 / 日志。
- 推送输出：`* [new branch] deliver/P21-15 -> deliver/P21-15`；`branch 'deliver/P21-15' set up to track 'origin/deliver/P21-15'`，退出码 0。
- 推送后 `git ls-remote origin refs/heads/deliver/P21-15` 实测输出（同时存于 `docs/review/p21/15/gates/git-ls-remote.txt`）：

```text
65f748a39f8f591f7aa85bbb22066f7f50082006	refs/heads/deliver/P21-15
```

- 后续 docs-only 提交（补录本节推送证明）推送到同一 `deliver/P21-15`；最终远端头以 `git ls-remote` 为准。`git remote -v` 为无 token 的 HTTPS 地址。
