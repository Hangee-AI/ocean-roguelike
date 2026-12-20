# P22-Q14 去芜存菁 + 质量矩阵 + P22-Q 包 · 交付报告

> 结论：**未通过整轮验收（P22-Q 部分合入质量候选）**。已合入 11/13 张质量卡（Q01/02/03/06/07/08/09/10/11/12/13），**Q04 三分钟节奏、Q05 升级构筑未回传**；质量矩阵仍有 **17 个 C 级未解决**（其中 5 张契约仍未落地）。本包离线可启动、可完整跑一局、7 模式/5 船 3 阶/5 图可进、3 份旧档可读，全部门禁绿；但**不能称为发售级或 P22-Q 全部完成**。

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24`
- 收口分支：`deliver/P22Q-14`（不 force、不推 `main` / `p20/integration`）
- 证据目录：`docs/review/p22q/14/`
  - 质量矩阵：[matrix.md](../review/p22q/14/matrix.md)
  - C 级清单：[c-list.md](../review/p22q/14/c-list.md)
  - before/after 总表：[before-after.md](../review/p22q/14/before-after.md)
  - 基线矩阵骨架：[matrix-v0-baseline.md](../review/p22q/14/matrix-v0-baseline.md)
  - 门禁日志：[evidence/gates/](../review/p22q/14/evidence/gates/)
  - 单包验收：[evidence/package-verify.json](../review/p22q/14/evidence/package-verify.json)

## 1. 合入记录

按到达顺序合入 `deliver/P22Q-14`，每次合并后跑静态门禁与 quick 回归，最终合并树跑全量回归。

| 卡片 | 源分支 tip | merge commit | 关键交付 |
|---|---|---|---|
| P22-Q01 | `1291ccc` | `2615c62` | 100ms 输入缓冲/多指归属/5 船惯性/升级面板帧缓存/本地采样 |
| P22-Q02 | `0de3e48` | `a84a2c4` `736898b` | 5 家族反馈、进化/Boss 转阶段演出、飘字减量、震屏封顶 |
| P22-Q03 | `aa2d4db` | `5a8a409` | 7 类可读性语义+形状编码、预警 ≥0.36s、屏外提示、最小 HUD |
| P22-Q06 | `1fdaae6` | `c13c34d` | 5 图质量卡、珊瑚礁湖/沉船墓场返修、5 图 1:30 时刻、选择页规则 |
| P22-Q07 | `3a38f6b` | `601c1ab` | 珊瑚礁母/焚村海妖返修、12 敌人审计+5 类重做、公平刷怪 |
| P22-Q08 | `4604f34` | `c1b6e29` `c6cb3da` `2df1bb1` | 鲸油/缚潮索/拖网重做、卡面/图鉴单源一致性 |
| P22-Q09 | `eb73b1c` | `707b633` | 蓝图船真锁、静海封全部 18 武器、10 道具重做、3 事件补分支、剧情压短 |
| P22-Q10 | `326fd96` | `f606a04` `29fbe3b` | 无尽海况轮换、每日可读、Boss Rush 口径、结算下一局提示 |
| P22-Q11 | `8cef776` | `9c97fa6` | 暗黑主视觉/主菜单唯一主按钮、HUD/升级/船坞/船型/模式/图鉴三档重排 |
| P22-Q12 | `c52117b` | `6d322d6` | 85 cue 音频映射、7 家族/5 Boss/5 环境层、音乐分层、主音量/预警优先 |
| P22-Q13 | `2719d1c` | `0b03443` | 写中断 `__prev` 恢复、版本戳、异常/降级/低端分辨率、20 游戏分钟/5 局长跑 |

- **冲突解法**（只保留两边语义）：
  - Q03 × Q01/Q02（`js/game.js`/`js/hud.js`）：保留 `_captureLvSnap` 与 `_readabilityThreats/_renderThreatMarkers/_renderEdgeCues`、保留 `_cine.tint` 与 `_renderEdgeCues`；受击暗角取 Q03 外缘参数；HUD 基线取 Q03 后统一重拍。
  - Q12 × Q02（`js/audio.js`/`js/game.js`/`tools/regress/run.py`）：`FAMILY_VOICES` 取 Q12 全量（含 7 家族），`hit` 保留 Q02 `family/hitKind/crit` 传参，音乐/环境/预警总线取 Q12；`test_p22q_01` 与 `test_p22q_12_audio` 并存。
  - Q07 × Q03/Q08（`js/content.js`/`js/fish.js`/`js/game.js`）：`fishDamageMul` 合并 Q07 暴露窗与 Q08 钉身易伤/藤壶；鱼群攻击预算同时受 Q03 `_holdNewAttacks` 与 Q07 `bossBusy` 限制；暂停恢复 grace 保留。
  - Q13 × Q01/Q12（`tools/regress/run.py`）：`test_p22q_01/12/13` 三个用例并存，`--only` 同时列出 `p22q,audio,q13`。
  - Q08 × Q09 单源检查：Q09 将道具修理包改为 100%，同步 `tools/check_content_single_source.mjs` 断言（升级回血 30% ≠ 道具 100%），`check:text` 恢复 PASS。
- 未回传：**P22-Q04、P22-Q05**。

## 2. P0（阻塞）

**无 P0。** 无白屏/崩溃/丢档/无法开局；收口包离线 file:// 可启动、可完整跑完一局、7 模式可进、3 份旧档可读；全量门禁绿（见 §5）。  
但整轮**不通过**：Q04/Q05 未回传、17 个 C 级未解决，属于“质量目标未完成”，不是“工程阻塞”。

## 3. P1（R1 内处理）

### P1-1 未回传的 Q04/Q05：三分钟节奏与升级构筑没有本轮质量证据

- 复现：1 `git ls-remote origin 'refs/heads/deliver/P22Q*'` 只看到 01/02/03/06/07/08/09/10/11/12/13；2 `docs/review/p22q/14/matrix.md` 对照任务卡；3 查 `docs/review/p22q/04`、`05` 不存在；4 收口树只有 P21 的 `test_p22q_01/12/13` 用例，无 Q04/Q05 的节奏/构筑用例。
- 期望：Q04 5 局节奏（首升级中位 ≤25s、首进化 ≤80s、无 >10s 空转）与 Q05 卡池审计（8–10 次单张、3 流派、无永不选/被支配牌）有分支与证据。
- 实际：两项只有基线判定（Q04 首升级约 19.9s/首进 65.0s 来自 P21 648；Q05 单体三选一/单选已有，但卡池未逐张审计，sail/compass/tide 仍纯数值门票）。
- 证据：`docs/review/p22q/14/matrix.md` §11、`docs/review/p21/INT2/648_cal_report.md`；建议 owner：主线玩法 + 质量审计。

### P1-2 5 张契约仍未落地（C-01..C-05）

- 复现：1 主菜单「起锚出海」→「确认出航」进单人局；2 等 0:35/0:55/1:10 契约卡；3 只出现重潮/静海/献祭；4 打开图鉴→契约，只计 3 类；5 查 `docs/叙事/P21-04-潮汐契约.md` 存在 `leakTide/bountyTide/lootTide/ripenTide/squallTide`。
- 期望：8 张契约按规格可选、各自改变 ≥2 决策；或从“8 契约”口径删除。
- 实际：`js/contracts.js:25-85` 仅 3 键；Q09 只审现有 3 张（`docs/review/p22q/09/content_quality.md`），5 张玩家不可见。
- 证据：`docs/review/p22q/14/c-list.md` C-01..C-05、`evidence/package-verify.json`（契约只出现 3 个 id）；建议 owner：主线 + 叙事。

### P1-3 低选取武器/进化与纯数值被动仍是 C 级（C-06..C-17）

- 复现：1 按 `docs/review/p21/INT2/results-cal648.json` 统计选取率；2 items/noitems 各 324 局；3 `net` 2.5%/1.2%、`depthcharge` 0.6%/0.6%、分支进化 0–0.9%、`迎潮猎雷/连环震爆` 0%；4 对照 `docs/review/p22q/08/weapons_quality.md`；5 实玩三选一仍难见到这些牌。
- 期望：每张能一句话说清身份、可被主动选出；无永不选/被支配牌。
- 实际：Q08 只重做 `whaleoil/tether/trawl`（规则返修，但 648 选取仍 0.6/0.3/0.6%）；`net` 仍纯数值；`depthcharge` 仅观察；`裂浪重炮/风暴之心/猎潮灯塔/破城冲角/回旋冲角/破浪箭豚/迎潮猎雷/连环震爆/回澜斩/裂潮轮刃` 仍 0–0.9%。
- 证据：`docs/review/p22q/14/c-list.md` C-06..C-17、`docs/review/p22q/08/results-p22q08-648.json`；建议 owner：主线 Q05/Q08（Q05 未回传）。

### P1-4 Q08 三把返修武器的选取率没有改善（保留意见）

- 复现：1 打开 `docs/review/p22q/08/results-p22q08-648.json`；2 统计 `weapons` 字段；3 `whaleoil` 0.6%/0.3%、`tether` 0.3%/0%、`trawl` 0.6%/0%；4 对照基线 `results-cal648.json` 同值；5 看 `weakest3_before_after.md` 只有机制专项断言。
- 期望：重做后 648 或实战选取率有可测提升；否则按 Q08 边界砍掉。
- 实际：规则/反馈/单源已修（`burnAfterSecond false→true`、`tetherAmp 0.18`、`netSweep 0→3`），但选取率未动，不能证明“玩家愿选”。
- 证据：`docs/review/p22q/08/results-p22q08-648.json`、`docs/review/p22q/08/weapons_quality.md`；建议 owner：主线 Q05/Q08。

### P1-5 真机 GPU/触屏/音频/模拟器仍未验证（BLOCKED，不计通过）

- 复现：1 查 Q01/Q02/Q03/Q12 报告“未验证/BLOCKED”；2 环境无 `/dev/dri`，Chrome 为 SwiftShader；3 无 `douyinide`、无真机/AppID；4 本机帧时间为同机降级（low+2D 海面）相对值；5 音频为离线合成/无头 WebAudio 实录，非手机扬声器。
- 期望：1280×720 参考机 3 分钟 p95≤20ms、真机触屏/音频/安全区验收。
- 实际：Q01 逻辑 p95 0.5ms 达标，但整帧/真机不可验；Q13 20 游戏分钟为 60Hz 加速跑（约 4.5×）非墙钟实时；Q12 仅谱面/离线样本。
- 证据：`docs/handoff/REPORT_P22Q-01.md`、`REPORT_P22Q-03.md`、`../review/p22q/12/REPORT.md`、`../review/p22q/13/REPORT.md`；建议 owner：核心工程 + 桌面/真机环境。

### P1-6 合并树 648 已补跑并通过（不再列为缺口）

- 复现：1 `python3 tools/sim/run_sim.py --tag p22q14 --out docs/review/p22q/14/evidence/648-final.json --workers 8`；2 648 局 / 81 种子 × 4 流派 × 2 臂；3 `errors=0`；4 items 91.0% / noitems 61.4% / 依赖差 29.6pp；5 首自然升级 20.06/22.38s、首进化中位 65.03/65.02s；6 核心构筑 100。
- 期望：89–93% / 59–63% / ≤30pp。
- 实际：全部落窗（`evidence/648-final.json`、`evidence/gates/648-final.txt`）。

## 4. P2（可排期）

1. **图鉴标题/副标同线偏挤**：1280/844 下「航海图鉴」与「旧册 10 类…」间距小但无重叠（`evidence/final/codex_1280x720.png`）；owner：美术/UI。
2. **契约弹层背景 HUD 外沿可见**：Q11 明确 `js/contracts.js` 属禁改，844 下弹层外沿仍见旧 HUD（`evidence/final/contract_1280x720.png`）；owner：契约/UI。
3. **船型页长说明尾部紧凑**：844×390 下一行“下一级…规则…”较长但不再重叠（`evidence/final/shipviewer_844x390.png`）；owner：美术/UI。
4. **事件同名双入口**：`RUN_EVENTS` 与 `ENCOUNTERS` 都有 `tideBell/wreckCache`（`js/content.js`、`js/encounters.js:4`），Q09 未合并口径；owner：主线/叙事。
5. **文档口径同步**：Q11 新主菜单「起锚出海」/2×2 入口与旧手册/P21 截图不一致；以当前构建为准更新制作手册（owner：叙事/助理）。

## 5. 门禁（收口树，日志 `docs/review/p22q/14/evidence/gates/`）

| 门禁 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（129 文件 / 370 import 缺失 0） | `build-gate.txt` |
| `npm run check:text` | PASS（33 项 + 武器/进化单源一致性） | `check-text.txt` |
| `npm run check:audio` | PASS（85 cue / 59 调用点） | `check-audio.txt` |
| `node tools/check_single_source.mjs` | PASS | 本报告 §1 |
| `node tools/dead_audit.mjs` | PASS | 本报告 §1 |
| `node tools/check_ui_clean.mjs` | PASS（128 JS 命中 0） | 本报告 §1 |
| `npm run check:pack` | PASS（226 文件 / 3.84MB ≤4.00MB） | `check-pack.txt` |
| `python3 tools/p18_gate.py` | PASS 22 / FAIL 0 / BLOCKED 0 | `p18-gate.txt` / `.json` |
| `python3 tools/regress/run.py --quick` | PASS 679 / 0 | `regress-quick.txt` |
| `python3 tools/regress/run.py`（全量） | **PASS 808 / 0（EXIT=0）** | `regress-full.txt` |
| `python3 tools/sim/run_sim.py`（合并树 648） | **0 错误；items 91.0% / noitems 61.4% / 差 29.6pp；首升级 20.06/22.38s；首进化 65.03/65.02s；核心构筑 100** | `648-final.json`、`gates/648-final.txt` |
| `python3 tools/ui_snapshots/run.py` | PASS 18/18（hud/result/worldmap 按预期改动重定） | `ui-snapshots.txt` |
| Q08/Q09/Q10 专项验证 | 合流树复跑通过 | `q08-verify-after.json`、`q09-verify.json`、`q10-verify.json` |

## 6. P22-Q 单包

- 产物：`/workspace/pkg-p22q-14/ocean-playtest-p22q.zip`（10,778,421 B，sha256 `6b30e0e4…`）+ 解压目录 `/workspace/pkg-p22q-14/ocean-playtest-p22q/`
- 包内：`ocean-roguelike.html`（6,750,866 B，sha256 `fe8c4ace…`）、`启动说明.txt`、`README.md`、`玩家可见更新.md`、`start-windows.bat` / `start-macos.command` / `start-linux.sh`、`screenshots/` 10 张 + `MANIFEST.json`。
- 小游戏导入包：`/workspace/pkg-p22q-14/ocean-roguelike-p22q-minigame.zip`（3,131,036 B）。
- 清单：`/workspace/pkg-p22q-14/playable-manifest.json`。
- 启动：解压 → 双击 `start-*.bat/command/sh` 或直接打开 HTML → 主菜单点「起锚出海」→ 出征准备点「确认出航」（2 次确认）。
- 离线验收（`evidence/package-verify.json`）：`ok=true`，`externalRequests=[]`，`errs=[]`；完整一局 180s 胜（10575 分 / 733 杀 / Lv10 / 65s 首进化 / 140s Boss / 2 次奇遇 / 3 契约卡）；7/7 模式进入 `scene=game`；5/5 船进入且 stage 1→2→3（0.56/0.84/1.12）；5/5 海图种子生成对应 styleId；3/3 旧档 scene=menu、遗物/生涯值正确（A 120/8、B 60/5、C 冲突合并 8）。
- 10 张代表截图：`screenshots/01_main_menu.png`、`02_ships_3tiers.png`、`03_worldmap.png`、`04_levelup.png`、`05_battle_hud.png`、`06_boss_telegraph.png`、`07_boss_phase2.png`、`08_evolve.png`、`09_result.png`、`10_contract.png`（详见包内 `screenshots/MANIFEST.json`）。

## 7. 去芜存菁 / before-after

- 详见 `docs/review/p22q/14/before-after.md`：
  - **删除**：无现有海图/船/武器/Boss/模式/货币被删；删除输入误抢兜底、轻击飘字、同帧多杀多层特效、无尽单调累乘、旧打捞/珊瑚罚己逻辑、燃屋无预警扣血、旧鮟鱇墨水弹、蓝图船假可选、剧情文本墙、`__frames_half` 调试写盘、旧 P19 误导性包说明。
  - **重做**：Q01 输入/帧、Q02 反馈/镜头、Q03 可读性/HUD、Q06 2 图+5 图 1:30、Q07 2 Boss+5 敌人、Q08 3 武器、Q09 10 道具+3 事件+剧情、Q10 无尽/每日、Q11 视觉/UI 三档、Q12 音频、Q13 存档健壮性。
  - **保留**：5 图/5 Boss/18 武器/22 进化/11 被动/5 船/8 改造/3 契约/15 道具/事件/异象/7 模式/全部 UI；理由与判定见矩阵。
  - **未加任何新内容**：无第 6 图/新船/新武器/新模式/新货币。

## 8. 最终结论（只给结论）

- **通过（已验证）**：Q01 输入/逻辑帧、Q02 反馈/演出、Q03 可读性、Q06 5 图质量卡与 2 图返修、Q07 2 Boss 返修与 5 敌人重做、Q08 3 武器规则与单源、Q09 蓝图锁/静海全武器/10 道具/3 事件/剧情、Q10 模式返修、Q11 视觉/UI 三档、Q12 音频映射/分层、Q13 存档健壮性/降级/加速长跑；收口树 build-gate/check:text/check:audio/check:pack/p18_gate/ui_snapshots/quick+全量回归全绿；离线单包完整一局/7 模式/5 船 3 阶/5 图/3 旧档验证通过。
- **C 级未解决（17 项，见 `c-list.md`）**：C-01..05 五张契约未落地；C-06 渔网纯数值；C-07 深水炸弹 0.6%；C-08 迎潮猎雷 0%；C-09 连环震爆 0%；C-10 裂浪重炮/风暴之心/猎潮灯塔/破城冲角/回旋冲角/破浪箭豚 0–0.9%；C-11 回澜斩/裂潮轮刃无覆盖 0%；以及 Q08 三把返修武器选取率仍 0.3–0.6%（保留意见）。
- **仍未验证（不计通过）**：Q04/Q05 未回传；真机 GPU/触屏/音频/抖音模拟器/AppID/商店/5 人盲测未做；20 分钟长跑为 60Hz 加速非墙钟。合并树 648 已补跑并在窗内（items 91.0 / noitems 61.4 / 差 29.6pp / 首升级 20.06–22.38s / 首进化 65.03s）。
- **下一轮唯一该做什么**：**先回收并合入 Q04（三分钟节奏/首局）与 Q05（升级三选一/构筑），再把本矩阵 17 个 C 级逐项返修或删除（含 5 契约落地/删口径、低选取进化与纯数值被动）、补跑合并树 648，再重出 P22-Q 包；在此之前不新增任何海图/船/武器/模式/货币，不宣称发售级。**

## 9. 推送与仓库证据

- 分支：`deliver/P22Q-14`，已推送 `origin`（新分支，未 force；未推 `main` / `p20/integration`）。
- 推送日志：`docs/review/p22q/14/evidence/gates/push.txt`；远端 SHA 复核：`docs/review/p22q/14/evidence/gates/ls-remote.txt`。
- 凭据只走进程环境变量 + 临时 `GIT_ASKPASS`，未落盘/未进 commit message/remote URL/报告/日志；推送后已删除临时脚本。
