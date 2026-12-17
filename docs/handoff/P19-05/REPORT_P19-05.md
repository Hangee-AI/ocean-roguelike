# REPORT P19-05 · 五海必见奇观

- 日期：2026-12-18
- 分支：`deliver/P19-05`（基线 `p18/integration4` @ `ed41ebe`）
- 实现提交：`576bb3a`（`feat(P19-05): 五海必见奇观规则层、确定性触发与音画接线`）
- 范围：五张海图（`reef / ice / graveyard / trench / village`）各 1 个必见奇观；确定性触发、画面 + 音效 + 至少一次规则触碰；与 P19-06 六潮汐异象同局共存。
- 未新增货币、未改 `js/config.js` 平衡、未改存档/图鉴口径、未写未实现海域或敌人、文案不写具体数值与收益承诺。

## 1. 文件与接线

| 文件 | 改动 |
|---|---|
| `js/spectacles.js`（新建） | `SPECTACLES` 五图数据与 `SpectacleRuntime`：固定 40s 触发、预警/主体/淡出、五套规则/矢量画面/低画质降级/屏外指向；状态与统计挂在 `game.spectacle` |
| `js/game.js`（+15 行） | 生命周期清空与创建；`update` 中与 `runEvents` 并行推进；世界层 `under`/`over` 与屏幕层 `renderScreen` 三处调用（均不碰异象/HUD 内部） |
| `js/audio.js`（+69 行） | 新增 `play('spectacle', { biome, phase })` 音色：五海域各自独立起势/高峰/命中音色，走既有 `_tone/_noise` 合成器与限频 |
| `tools/sim/harness.html`（+9 行） | 仿真结果附带 `spectacle` 快照（id/state/fired/activated/stats），仅工具口径，不进游戏包 |
| `docs/叙事/P19-05-五海奇观.md` | 五奇观文案、规则表与 P19-06 共存边界 |
| `docs/handoff/P19-05/**` | 本报告、探针、截图、共存证据、240 局样本与门禁日志 |

未触碰：`js/anomalies.js`、`js/runEvents.js`、`js/hud.js`（P19-06 的文件），`js/config.js`。

## 2. 五个奇观

固定时间线：局内 **40.0s** 触发 → 2.4s 预警 → 7.4–7.8s 主体 → 1.2s 淡出；全程在 1:00 潮汐与 2:50 BOSS 预警（157.5s）之前结束。触发时刻与锚点选择不依赖随机数（锚点取该图签名地貌里离玩家最近的一处），不消耗 `eventRand` 或异象随机流。

| 海图 | 奇观（键） | 画面 + 音效 | 规则触碰（非装饰） | 探针实测 |
|---|---|---|---|---|
| 珊瑚礁湖 `reef` | 万珊瑚开 `coralBloom` | 巨型珊瑚花瓣层层绽开、花心暖光、扩散花潮环、上浮光孢；上行花铃 + 高频亮噪 | 花潮把半径内鱼群推开并减速；花心落 5 枚光籽（4 份得分 + 1 个修补包资源） | 推鱼 189.5px、减速 1.3s、5 拾取、得分 +72、掉落修补包 1 |
| 冰裂海峡 `ice` | 冰峡崩雪 `iceCalving` | 冰面放射裂纹、4 处落冰预警圈/倒计时环、头顶冰锥、落冰柱与碎冰；冰裂高频 + 低频闷崩 | 崩掉最近封口冰盖/大冰岩开出新水道（路线改变）；预警后落柱可躲，命中伤船并推开 | `routeOpened=1`、冰岩 `sunk=true`、4 预警圈、命中掉血 8.12、无敌闪开掉血 0 |
| 沉船墓场 `graveyard` | 沉船鸣炮 `ghostBroadside` | 鬼舰剪影（肋骨/破帆/鬼火灯）、两条双齐射带虚线预警与炮火闪光；丧钟低鸣 + 齐射闷炮 | 两条横向齐射带延迟开火：站带内伤船并被推开，可躲；齐射后漂出修补包 + 分数箱 | 2 条齐射带、命中掉血 8.7、打捞箱 2、得分 +152、掉落修补包 1、无敌掉血 0 |
| 深渊裂谷 `trench` | 裂谷喷涌 `abyssGeyser` | 沟心余烬亮起、压力同心环、内环 4 喷口预热环、四道橙蓝喷柱与余烬；低频地鸣 + 蒸汽喷涌 | 4 处热泉依次预警喷发：圈内伤船并从沟心向外推开改道，可躲 | 4 喷口、命中掉血 7.54、推离 72px、无敌掉血 0 |
| 渔村浅滩 `village` | 渔火灯潮 `lanternTide` | 暖金水路弧线、漂灯、3 艘灯船桅灯与暖流指向；暖灯五声音阶 + 柔和高频 | 航道 5 枚灯芯（4 份得分 + 1 个修补包资源）；灯船经过给暖流推力（改道/省路） | 3 灯船、5 灯芯、得分 +126、掉落修补包 1、暖流推力 127.3 |

### 可读性 / 不遮挡 / 低画质

- **层级**：`spectacle` 世界层 `under` 画在通用水面/水体结构之下；`over` 画在鱼群之上、**船体、BOSS 预警、HUD 与摇杆之下**；屏外指向 `renderScreen` 画在 postfx 之后、HUD 与 `input.render` 之前。探针做源码顺序断言（`under < over < boss.renderOver`、`over < ship.render`、`screen < mode.renderUI < input.render`）。
- **固定时段**：奇观 40–51s 结束，与 157.5s 开始的 BOSS 预警天然不重叠。
- **低画质**：`renderTier=low` / `reduceFx` 时减少花瓣、光孢、漂灯、碎冰数量，保留预警圈、落冰柱、齐射带、喷柱、拾取物、世界名牌与屏外指向；5 图低画质实测 `_low=true` 且继续触发、0 报错（`evidence/screens/*_low_960x540_active.png`）。
- **模式边界**：`online`（联机 PvP，主机权威）与 `mode.noRunEvents`（BossRush 独立试炼）不创建/不推进规则与画面；solo / coop / 每日潮汐 / 无尽 / 挑战随 `game.update` 正常生效。

## 3. 与 P19-06 六异象的接口边界

| 维度 | P19-06（六异象） | P19-05（五海奇观） |
|---|---|---|
| 文件 | `js/anomalies.js`（+ `runEvents.js`/`hud.js` 接线） | `js/spectacles.js`（+ `game.js`/`audio.js` 接线） |
| 状态字段 | `runEvents.anomaly`、`__anomalyRuntime`、`hud.anomaly` | `game.spectacle`、`game.spectacles[]` |
| 随机/时间 | 每局 `pickAnomaly(seed)` 抽 1 种，整局生效 | 固定第 40s 触发 1 次，不消耗随机流 |
| 渲染层 | HUD 徽章/沉雾叠层/暂停卡（HUD 层）、雷暴/金潮等世界层 | 世界 `under`/`over`（低于船与 BOSS 预警）、屏外指向（低于 HUD 与摇杆） |
| 关闭条件 | `online` / `noRunEvents`（由 `runEvents` 跳过） | `online` / `noRunEvents` |
| 音效 | 复用既有音源 | 独立 `audio.play('spectacle', {biome, phase})`，不占异象音名 |

- **互不读写**：奇观代码不读取/不修改 `runEvents.anomaly`、`hud.anomaly`、`__anomalyRuntime`；异象代码不读取/不修改 `game.spectacle`。两者可同局同时激活，规则各自结算伤害来源（异象 `anomalyThunder` 等；奇观 `ice`/`cannon`/`surge`）。
- **合并实测**（临时合并树 `e26c667` = `576bb3a` + `origin/deliver/P19-06` `3239c8e`，无冲突）：
  - `node tools/build-gate.mjs --skip-sim` PASS；`check:text` 33/0；`check:pack` 268 文件 3.64MB PASS；`p18_gate` 22/0/0。
  - P19-06 探针复跑 **PASS 69 / FAIL 0**（`evidence/coexist/p19-06-probe-merged.json`）。
  - 共存探针 **PASS 11 / FAIL 0**（`evidence/coexist/coexist-report.json`）：5 图 × 2 视口同局出现异象 HUD + 奇观 active，本轮样本覆盖 `fishRun / bloodMoon / thunderstorm / goldTide / driftFog` 五类异象，0 报错；`noRunEvents` 下两边都不创建、`spectacle.fired=0`（`evidence/coexist/coexist_e26c667_*` 10 张共存截图）。
  - 合并树 240 局同种子样本 0 错误（items 75.0% / noitems 48.3%；`evidence/coexist/merged-240-summary.json`）。

## 4. 验收证据

### 4.1 浏览器探针：35 项通过 / 0 失败

命令：`python3 docs/handoff/P19-05/artifacts/probe_p19_05.py --out docs/handoff/P19-05/evidence/probe.json`
结果：`PASS 35 / FAIL 0`（`evidence/probe.json`，`sha=576bb3a`）。

覆盖：5 图同种子触发时刻/锚点一致（复跑 reef、trench 完全一致）；5 图各调用 `spectacle` start/peak 音色且 biome 对齐；5 图规则触碰与“无敌可躲”断言（见 §2 表格）；5 图低画质仍触发无错；源码层级顺序断言通过；页面/运行时错误 0。

### 4.2 全流程截图（1440 与 390）

目录：`docs/handoff/P19-05/screens/`（40 张 PNG，清单 `evidence/screens-manifest.json`，`sha=576bb3a`，0 报错）：

- **全流程 30 张**：5 海图 × `1440x810` / `390x844` × `1_warn` / `2_active` / `3_fade`。
- **低画质 5 张**：`960x540` + `tier=low` 的 active 画面（`*_low_960x540_active.png`）。
- **屏外指向 5 张**：`390x844` 玩家驶离锚点后的边缘指向（`*_390x844_edge.png`，`offscreen=true`）。

### 4.3 240 局分海图样本（0 错误，无 0% / 100%）

口径：5 图 × 6 个固定种子 × 4 流派（gunner/summon/control/newgear）× 2 臂（有/无道具）= **48 局/图，共 240 局**。
种子与映射：`sim1,sim4,sim8,sim17,sim19,sim20`（village）；`sim2,sim5,sim7,sim9,sim11,sim13`（reef）；`sim3,sim10,sim12,sim21,sim23,sim34`（graveyard）；`sim6,sim30,sim37,sim56,sim57,sim61`（trench）；`sim16,sim18,sim36,sim51,sim81,sim86`（ice）。
原始：`evidence/results-p19-05.json`；汇总：`evidence/summary-p19-05-maps.json`。

| 海图 | 局数 | 胜率 | 有道具 | 无道具 | 奇观 fired | 奇观 activated | 错误 | 平均用时(s) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 珊瑚礁湖 reef | 48 | 91.7% | 87.5% | 95.8% | 48 | 48 | 0 | 173.8 |
| 冰裂海峡 ice | 48 | 47.9% | 70.8% | 25.0% | 48 | 48 | 0 | 140.9 |
| 沉船墓场 graveyard | 48 | 70.8% | 79.2% | 62.5% | 48 | 48 | 0 | 162.5 |
| 深渊裂谷 trench | 48 | 39.6% | 45.8% | 33.3% | 48 | 48 | 0 | 131.7 |
| 渔村浅滩 village | 48 | 85.4% | 87.5% | 83.3% | 48 | 48 | 0 | 171.8 |
| **合计** | **240** | **67.1%** | **74.2%** | **60.0%** | **240** | **240** | **0** | — |

无 0% / 100% 样本；五图 240 局全部奇观 `fired=1`、`activated=1`、终态 `done`，死亡原因见汇总 JSON。

### 4.4 门禁

| 命令 | 结果 | 原始输出 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（语法 109 文件、模块图 280 条、缺失 0） | `evidence/build-gate-skip-sim.txt` |
| `npm run check:text` | PASS（33 项，失败 0） | `evidence/check-text.txt` |
| `npm run check:pack` | PASS（267 文件 3.59MB / 上限 4.00MB） | `evidence/check-pack.txt` |
| `python3 tools/p18_gate.py` | PASS 22 / FAIL 0 / BLOCKED 0 | `evidence/p18-gate.txt` |
| `npm run test:server` | PASS 26 / FAIL 0 | `evidence/server-tests.txt` |
| `npm run release:check:ci` | PASS 5 项（模拟器未验证） | `evidence/release-check-ci.txt` |
| `taskset -c 0,1 python3 tools/regress/run.py` | PASS 650 项 / 失败 0 | `evidence/regress-full.txt` |
| `python3 docs/handoff/P19-05/artifacts/probe_p19_05.py` | PASS 35 / FAIL 0 | `evidence/probe.json` |
| 合并树 `coexist_p19_06.py` / P19-06 探针 | 11/0、69/0 | `evidence/coexist/` |

> 模拟器重编译/真机：当前环境无 `douyinide`/AppID，`build-gate --skip-sim` 如实标注模拟器未验证。

## 5. 复跑命令

```bash
node tools/build-gate.mjs --skip-sim
npm run check:text
npm run check:pack
python3 tools/p18_gate.py
taskset -c 0,1 python3 tools/regress/run.py
python3 docs/handoff/P19-05/artifacts/probe_p19_05.py --out docs/handoff/P19-05/evidence/probe.json
python3 docs/handoff/P19-05/artifacts/capture_p19_05.py
python3 tools/sim/run_sim.py --tag p19-05 \
  --seeds sim1,sim4,sim8,sim17,sim19,sim20,sim2,sim5,sim7,sim9,sim11,sim13,sim3,sim10,sim12,sim21,sim23,sim34,sim6,sim30,sim37,sim56,sim57,sim61,sim16,sim18,sim36,sim51,sim81,sim86 \
  --workers 4 --out docs/handoff/P19-05/evidence/results-p19-05.json
python3 docs/handoff/P19-05/artifacts/summarize_maps.py \
  --results docs/handoff/P19-05/evidence/results-p19-05.json \
  --out docs/handoff/P19-05/evidence/summary-p19-05-maps.json
```

## 6. 限制 / 未验证

- **真机 / 模拟器 / AppID**：环境无 `douyinide` 与有效 AppID，`build-gate --skip-sim` 仅验证语法与模块图；真机触控、实际音量与性能未验。
- **真人“哇”感测试**：无外部真人样本；奇观“必见”由确定性触发 + 240 局 fired/activated 全中保证，主观强度留待 P19-12 真人验证。
- **最终 648 四窗口**：本轮按分海图 240 局做验收样本；最终 648 在 `p19/final` 跑。与 P19-06 合并树另跑 240 局 0 错误，最终 648 仍待内容冻结后执行。
- **共存树推送**：合并验证在临时 worktree 完成，交付分支保持 `p18/integration4` 基线，便于集成方分别合入 `deliver/P19-05` 与 `deliver/P19-06`。

## 7. 交付

- 分支：`deliver/P19-05`（提交 `576bb3a` 实现 + 文档/证据提交；未 force、未碰 `main`）
- 报告：`docs/handoff/P19-05/REPORT_P19-05.md`（根目录同步一份 `REPORT_P19-05.md`）
- 证据：`docs/handoff/P19-05/evidence/`、`docs/handoff/P19-05/screens/`
- 叙事表：`docs/叙事/P19-05-五海奇观.md`
