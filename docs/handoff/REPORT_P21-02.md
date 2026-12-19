# P21-02 交付报告：4 把核心武器两条进化分支 + 进化演出

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`p20-rc2`（`5747608`）
- 分支：`deliver/P21-02`（同一分支内同时交付 P21-02 与 P21-03）
- 依据：《怒潮孤帆_P21_可玩性总攻任务书.md》§4 P21-02 卡面
- 证据目录：`docs/review/p21/02/`（对照图、选择卡、进化名字牌、验证 JSON、首进化模拟）

## 0. 一句话结论

4 把核心武器（炮击 / 撞击·近战 / 灯塔·区域 / 海豚·召唤）各保留原进化并新增一条**机制不同**的分支，进化时成对出现在同一个三选一面板里二选一；分支数据全部进入 `codexdata.EVOLUTIONS` 唯一数据源，卡面 / 图标 / 文案 / 进化门槛 / 分支反馈 / HUD 演出 / 战斗 VFX 全部由该源派生，不再新增手写关系表。每条分支都有独立卡面（分支图标带分叉刻记）、独立描述、独立命中反馈与船体持续形变；旧路径、旧存档、同屏双人、海王试炼流程验证通过。

## 1. 四把核心 × 两条分支

| 核心武器（方向） | 原进化（保留可选） | 新分支（机制不同） | 条件 | 机制差异（不是 +X%） | 船体持续形变 |
|---|---|---|---|---|---|
| 舷侧火炮 `broadside`（炮击） | 连环炮阵：两舷扇形 5 连发 + 燃烧海面 | **裂浪重炮** | 舷炮 Lv3 + 风帆 Lv1 | 只朝鱼多的一舷齐射 **5 发重炮**（伤害 ×2.25），贯穿 4 条、震退、打湿并拖慢，落点再掀半径 60 的小范围震爆（35% 伤害）；放弃两舷扇面与火墙；两舷同多时左右轮换 | 每舷超长裂浪重炮 + 青色瞄准鳍（不再铺炮廊） |
| 突进冲角 `charge`（撞击/近战） | 破城冲角：更长更重冲刺，碾碎冻结目标 | **回旋冲角** | 冲角 Lv2 + 撞角 Lv1 | 冲出撞到鱼就反向回旋再冲一段（两段各 0.95×时长/1.45×伤害），可把同一批鱼连撞两次；没撞到鱼只冲一截；结束落回起点附近 | 双月回旋弧刃 + 船尾回旋鳍 + 折返箭纹 |
| 灯塔光束 `beacon`（灯塔/区域） | 焚天灯塔：双光束反向旋转，照射更长 | **猎潮灯塔** | 灯塔 Lv2 + 罗盘 Lv1 | 不再双束旋转；单束自动锁定最密鱼群（平滑追踪），更长 ×1.4、更窄 ×0.84、伤害 ×2.0、频率 ×0.8；背后成为盲区 | 船首独塔单眼大镜 + 追踪刻线（不再双灯头） |
| 海豚伙伴 `dolphin`（海豚/召唤） | 鲸群：海豚 +1、更壮、继续自动追咬 | **破浪箭豚** | 海豚 Lv2 + 群游 Lv1 | 不再绕船追咬；伏在船头弩轨上沿船头直线弹射穿刺整列鱼（贯穿多目标、命中打湿、轻微击退），只打船头方向，回头要等装填 | 船头双弩轨 + 待发箭豚剪影 + 青色前向箭纹 |

**原进化恢复说明**：P19-10 曾将「破城冲角」「鲸群」归档退役；P21-02 卡面要求这 4 把核心各自保留原进化并新增分支，因此将这两条从 `RETIRED_EVOLUTIONS` 恢复为活跃进化（原实现代码与形变仍在，HUD 补充单源配置）；其余退役进化仍保持退役。

## 2. 卡面 / 演出 / 反馈

- **二选一**：条件满足时 `_evoCardChoices` 从 `EVOLUTIONS` 一次生成同武器的 base + branch 两张卡；`_openChoices` 的分支对规则把两张卡成对放入同一个三选一面板，玩家只选一张，另一张随该组互斥失效。
- **卡面**：每张分支卡有独立 `cardId`（`evolve*Branch`）、名称、一句规则描述、独立图标（`evo_*_branch` 在武器图标右上叠「分叉」刻记）、`分支进化 · …` 标题、`由 X 分支·二选一` 进化提示；主进化提示 `由 X · 二选一`。CardFrame 实测 0 违规。
- **音效**：`audio.js` `evolve` 支持 `branch` 变体（更高音色 + 额外和音）；新增 `cannonBranch / chargeBranch / beaconBranch / dolphinBranch` 命中音色；分支选择仍走 `evolve` 事件音。
- **短暂演出 / 名字牌**：复用现有 ≤1.35s（减少动效 0.42s）进化紧凑横幅，但名字 / 配色 / 形变副标题全部来自 `EVOLUTIONS`（`morph/color`）；分支额外在 `vfx.evolveSignature` 叠一圈识别色更锐利的形体爆发（4 条分支色不同）。
- **战斗中一眼可辨**：4 条分支各有持续船体形变 + 独立 VFX / 命中冲击色 / 弹道或召唤形态；对照图见 `docs/review/p21/02/{weapon}_compare.png`。
- **新分支独立 VFX**：重炮青白长弹体 + 贯穿水花；回旋青色月弧去回箭纹；猎潮灯塔单束追踪长束 + 末端锁定框；破浪箭豚青白箭豚直线水线 + 待发充能环。

## 3. 唯一数据源与旧逻辑兼容

- `js/codexdata.js` 的 `EVOLUTIONS` 增补字段：`cardId / icon / desc / branch / feedbackSrc / color / morph / synergy`；派生导出：`EVO_BY_CARD / EVO_BY_WEAPON / EVO_STATES / EVO_PARTNER / EVO_CHAINS`。
- 以下旧手写表全部删除或改为从 `EVOLUTIONS` 派生：
  - `game.js`：`_evoCardChoices` 手写 13 段、`_evolve` 的 `baseName/branchName`、`_evolveNames`、`_evoPathList`、`_pickChoice` 手写 `evolveXxx` 分支；
  - `levelup.js`：`EVO_CHAIN` 手写 12 项 → `EVO_CHAINS`；
  - `hud.js`：`EVO_INFO / EVO_BRANCH_INFO / EVO_MORPH / EVO_MORPH_BRANCH / EVO_PARTNER` 手写表 → 派生；
  - `feedback.js`：`BRANCH_SRC` 手写 3 项 → 从分支条目 `feedbackSrc` 派生；
  - `menu.js`：`EVO_SYNERGY` 手写表 → 从 `EVOLUTIONS.synergy` 派生；图鉴列表 id 用 `cardId` 避免同武器双条目撞 id。
- 旧路径 / 兼容验证：
  - 4 把核心的原进化（连环炮阵 / 破城冲角 / 焚天灯塔 / 鲸群）仍可选、可生效；迎潮猎雷 / 猎首重弩 / 引潮鲸歌 / 其余进化保持可用（p18_gate 19/19 进化矩阵通过）。
  - 旧存档：`archive` 仍接受 `EVOLUTIONS` + `RETIRED_EVOLUTIONS` 历史 key；p18_gate 存档迁移 4 项通过。
  - 同屏双人：本分支双人局可各自进化分支并推进 45 帧无报错（`verify_p21_02.json → coexist.coopOk=true`）。
  - 海王试炼（Boss Rush）：可启动、升级面板可完成（`coexist.bossRushOk=true`）。
  - 仅在 `contracts` 的「重潮契约」保底判断中补 `c.hullmod` 视为高质卡，避免把船体改造卡替换掉（P21-03 接入所需）。

## 4. 验收数据

### 4.1 4/4 实现 + 每条分支至少选出 2 次

- `verify_p21_02.json → selectionCoverage.counts`：通过真实 `_openChoices` 面板 + `_pickChoice` 选择，8 张进化卡（4 原进化 + 4 分支）各选中 2 次，全部生效且 `_evolveNames` 名称正确。
- `verify_p21_02.json → mechanics`：分支机制逐项断言（节选）
  - 裂浪重炮：`shots=5, firedRightOnly=true, heavy=true, pierce=4, dmg=18.0, interval=0.45`，右侧 3 条鱼全部命中/震湿/击退，左侧 0 命中，无燃烧池。
  - 回旋冲角：`sawReturn=true, returnFinished=true, hitsOnSameFish=2, endX=438.9 < 400+maxForward*0.85`。
  - 猎潮灯塔：`aimDeg=9.5° vs targetDeg=9.5°`（误差 0°），最密 3 条全命中/点燃，背后鱼 0 命中。
  - 破浪箭豚：`sawOut=true, sawReturn=true, lineHit=3, behindHit=false, lineWet=3`。
  - 原进化：连环炮阵 10 发（2×5）、破城冲角 variant=base、焚天灯塔双束、鲸群 3 只海豚（2+1）。
- 4 张分支选择卡 CardFrame 违规均为 `[]`。

### 4.2 首进化中位 ≤80s（单测数据）

- `docs/review/p21/02/first_evo_sim.json`：用仓库既有 `tools/sim/harness.html` 无头实跑 12 局（4 流派 × 3，道具/无道具交替，种子 sim1..sim12）：
  - 首进化命中 12/12；首次进化时间列表 `[47.82, 78.12, 74.36, 57.65, 49.68, 57.72, 58.65, 89.02, 49.58, 56.28, 65.39, 49.18]`
  - **中位 57.69s（≤80s）**，均值 61.12s；自然局中出现了 `裂浪重炮`、`回旋冲角`、`破浪箭豚`、`破城冲角` 等新/恢复路径。

### 4.3 648 四窗口（A 类平衡复跑，同树最终值）

- `docs/review/p21/02/648_results.json` / `648_summary.json`：81 种子 × 4 流派 × items/noitems = 648 局，`errors=0`：
  - **items 90.7%**（窗口 89–93，PASS）
  - **noitems 60.8%**（窗口 59–63，PASS）
  - **依赖差 29.9pp**（≤30，PASS）
  - 流派极差 **8.7 / 9.9pp**（≤15，PASS）；`firstEvo` 中位 62.04 / 62.31s（≤80s）
- 说明：完整 648 四窗口按任务书仍由 P21-15 在最终合流树复跑确认；本数据为本分支内容冻结后的同树实测。

## 5. 证据文件

- `docs/review/p21/02/verify_p21_02.json`：卡面生成、二选一面板、分支机制、覆盖选择、旧路径/双人/BossRush、卡面违规检查原始数据。
- `docs/review/p21/02/broadside_compare.png` / `charge_compare.png` / `beacon_compare.png` / `dolphin_compare.png`：4 把核心 × 2 分支同机位对照图（左原进化、右新分支，截图用 1.5× 船体检视放大，不改判定/数值）。
- `docs/review/p21/02/{weapon}_base.png`、`{weapon}_branch.png`：单分支战斗画面。
- `docs/review/p21/02/{weapon}_choice.png`：可进化时同一三选一面板里两张卡并排（含分支图标分叉刻记）。
- `docs/review/p21/02/{weapon}_branch_fx.png`：分支进化瞬间名字牌/演出。
- `docs/review/p21/02/first_evo_sim.json`：首进化 12 局原始数据。
- `docs/review/p21/02/648_results.json` / `648_summary.json`：648 四窗口同树复跑原始数据与汇总。
- 复现脚本（仓库外临时目录，不随包发布）：`/workspace/p21_tests/verify_02.py`。

## 6. 门禁

| 门禁 | 结果 |
|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（122 文件语法/模块图通过） |
| `npm run check:text` | 33/0 PASS |
| `node tools/check_single_source.mjs` | 全部通过 PASS |
| `node server/package-check.mjs` | PASS（219 文件 · 3.96 MB ≤ 4.00 MB） |
| `python3 tools/p18_gate.py` | PASS 22 / FAIL 0 / BLOCKED 0（19/19 进化矩阵、5 把武器分支定义） |
| `python tools/regress/run.py` | 650 通过 / 0 失败 |
| 648 同树复跑 | items 90.7% · noitems 60.8% · 依赖差 29.9pp · 流派极差 8.7/9.9pp · 0 错误 |
