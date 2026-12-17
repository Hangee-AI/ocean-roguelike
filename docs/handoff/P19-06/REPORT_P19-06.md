# REPORT P19-06 · 六种「潮汐异象」

- 日期：2026-12-17
- 分支：`deliver/P19-06`
- 基线：`p18/integration4` @ `ed41ebe`
- 实现提交：`2b72129`（`feat(P19-06): 六种潮汐异象规则层与 HUD/图鉴接线`）
- 范围：每局随机 1 种规则层，改变至少一个决策；**不新增第七种异象、不加新货币、不改 `js/config.js` / `js/game.js` / `js/levelup.js` / `js/menu.js`**。

## 1. 文件与接线

| 文件 | 改动 |
|---|---|
| `js/anomalies.js`（新建） | 六种异象的数据/规则/脚本/绘制/暂停与图鉴接线；`AnomalyRuntime`、`ANOMALIES`、`pickAnomaly` |
| `js/runEvents.js` | +11 行：构造 `AnomalyRuntime`，每帧 `update`，世界层 `render/renderOver` 前后调用 |
| `js/hud.js` | +275 行：异象 HUD 图标/入场一句话/暂停卡/沉雾雾层与高亮（仅异象图标相关区块） |
| `js/anomalies.js` 内 `patchCodexRender` | 在海图页渲染时临时挂 6 条异象并同步还原，不改共享 `MAP_ORDER`/存档白名单 |
| `docs/叙事/P19-06-潮汐异象.md` | 规则表 + 图鉴小传 + 边界说明 |
| `docs/handoff/P19-06/**` | 本报告、规则表、探针、证据、片段、截图 |

未触碰：`js/config.js`、`js/game.js`、`js/levelup.js`、`js/menu.js`。

## 2. 六种异象（完整规则表见 `规则表.md`）

| 键 | 名称 | 一句话 | 改的决策 | 世界表现 | 低画质 |
|---|---|---|---|---|---|
| `reverseTide` | 逆潮 | 单向水流推船，顺流快逆流慢 | 走位/冲刺路线；鱼群同向被推 | 流线 + 方向箭头 | 箭头保留 |
| `thunderstorm` | 雷暴 | 雷区可引鱼入圈，站圈内挨劈 | 引怪与躲圈 | 雷云影 + 预警圈/落雷柱 | 预警圈/落雷保留 |
| `bloodMoon` | 血月 | 治疗削弱，精英必掉补给 | 追精英或稳血线 | 血色天光/红月 + 精英红环 | 红月/精英环保留 |
| `fishRun` | 鱼汛 | 大群鱼潮压来，抢清场或绕开 | 目标选择与清场资源 | 成片鲱鱼群压来 | 鱼群保留 |
| `driftFog` | 沉雾 | 远处看不清，灯塔宝箱危险区高亮 | 信息取舍 | 全屏沉雾 + 雾团 | 高亮标记保留 |
| `goldTide` | 金潮 | 金鱼金箱现身，追宝要离安全路 | 追宝与保命冲突 | 碎金反光 + 金箱光柱 + 宝藏鱼金环 | 金环/光柱保留 |

关键实现：
- **逆潮**：确定性单向流（每帧推船 42px/s，带礁石/边界修正；鱼群同向推），方向由本局异象 RNG 决定；水面流线与箭头。
- **雷暴**：约每 4.7–6.4s 在玩家附近生成 1 个落雷区，预警 1.65s 后落雷；伤害圈内鱼群并记击杀/经验（`src='anomalyThunder'`），圈内船体受最大船体 6% 伤害（无敌/腾空可躲）；可在预警期把鱼引进去。
- **血月**：治疗统一 ×0.5（修理道具、急救、救生筏、被动回复、双人模式救援/复活均包一层实例处理），精英击杀必掉 1 件补给（走 `_dropEliteLoot`）并额外掉 1 颗荧光；红月光照 + 精英红环。
- **鱼汛**：约每 20–25s 在船外 520–680px 生成 7 条鲱鱼群压来，最多同时 14 条，记录鱼群中心并画水面涟漪；清场有经验收益，也可能被围。
- **沉雾**：HUD 叠沉雾（径向 + 漂移雾团）；`anomalies.update` 计算屏幕高亮（宝箱/灯塔/漩涡/精英/BOSS，灯塔与宝箱屏外时边缘指示），雾层之后画高亮环与标签，低画质只减雾团数量、不关高亮。
- **金潮**：约每 20–25s 出宝藏鱼（强化鲱鱼，会闪避并掉 1 件补给 + 荧光），约每 30–38s 在远离安全路/靠雾/靠外位置出金箱（靠近开启：1 件补给 + 荧光 + 60 分）；水面碎金、光柱、金环。
- **确定性**：`pickAnomaly(seed, firstRun)` 仅用 `seed` 和 `firstRun` 经 `hashSeed + mulberry32`，同种子同异象；不消耗既有随机流。
- **新手池**：`firstRun` 只抽 `reverseTide / fishRun / driftFog / goldTide`（无致命惩罚），之后六种全开；探针 1200 个种子 0 个越池。
- **开局 0–5s**：HUD 左侧专属图标 + 名称 + 一句话（入场淡入/淡出，5s 后收成图标+名称常驻）；不抢横幅、不双触发。暂停（升级面板）左上显示异象卡（紧凑竖屏用窄卡避免压标题）；图鉴海图页始终可查 6 条异象（开局前也可查）。
- **兼容边界**：世界+契约同局激活；solo/coop/每日潮汐/无尽/断粮/残躯均激活；BossRush（`noRunEvents` 独立试炼）不叠加且重开清空引用；联机 PvP 本地不叠加异象（主机权威，避免状态不一致）。

## 3. 验收证据

### 3.1 三视口探针（浏览器实跑）

命令：`python3 docs/handoff/P19-06/artifacts/probe_p19_06.py --out docs/handoff/P19-06/evidence/probe.json`
结果：**PASS 69 / FAIL 0**（`evidence/probe.json`，`sha=2b72129`）。

- 6 种机制实测通过：逆潮推船/推鱼、雷暴伤鱼+伤船+无敌躲、血月治疗×0.5+精英必掉、鱼汛出 7 条、沉雾高亮宝箱/灯塔、金潮金鱼/金箱掉落与开启。
- 6 种 × 3 视口（320×568 / 390×844 / 1280×720）= 18 组 HUD 检查：入场 `t<5s`、卡片在屏内、不与右上信息板/小地图重叠、一句话 ≤2 行无省略号、图鉴渲染前后 `MAP_ORDER` 长度不变、图鉴可读。
- 暂停可查：`levelup.render` 包装生效，截图 `evidence/screens/P19-06_2b72129_pause_bloodMoon_390x844.png`。
- 图鉴开局前可查：`evidence/screens/P19-06_2b72129_codex_maps_1280x720.png`（以及 6 张异常三视口截图）。
- 低画质：雷暴预警圈/落雷、沉雾高亮仍在（`low_thunderstorm_960x540.png` / `low_driftFog_960x540.png`）。
- 模式：solo / coop / daily_tide / endless / challenge:no_supply / challenge:bare_hull 均带异象且无错误；coop 双船均被逆潮推动；世界+契约同局 `anomaly=reverseTide`、`contractBoard/contracts=true`、`tide=2`；BossRush 残留 `false`。
- 终局兼容：`evidence/endgame-check.json` 实测 `_beginEndgameLayer(2/3)` 后异象仍为 `reverseTide`、HUD 保留、第 3 层 BOSS 上涌正常、console/page 错误 0。

### 3.2 每异象 ≥30 局统计（分支样本，非 P19-11 最终 648）

口径：`sim7..` 中按 `pickAnomaly` 选 5 个种子/异象 × 4 流派 × 2 臂（有/无道具）= **每异象 40 局，共 240 局，0 错误**；同一批 30 个种子在 `ed41ebe` 基线上复跑作对照（`evidence/sim-baseline-same-seeds.json`）。
原始：`evidence/results-p19-06.json`；汇总：`evidence/sim-anomaly-summary.json`。

| 异象 | 局数 | 胜率 | 有道具 | 无道具 | 平均用时(s) | 中位用时(s) | 错误 | 同种子基线胜率 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 逆潮 | 40 | 62.5% | 70.0% | 55.0% | 154.1 | 180.0 | 0 | 67.5% |
| 雷暴 | 40 | 75.0% | 85.0% | 65.0% | 167.8 | 180.0 | 0 | 80.0% |
| 血月 | 40 | 67.5% | 90.0% | 45.0% | 154.7 | 180.0 | 0 | 75.0% |
| 鱼汛 | 40 | 92.5% | 90.0% | 95.0% | 176.8 | 180.0 | 0 | 92.5% |
| 沉雾 | 40 | 72.5% | 75.0% | 70.0% | 157.9 | 180.0 | 0 | 72.5% |
| 金潮 | 40 | 80.0% | 90.0% | 70.0% | 163.6 | 180.0 | 0 | 70.0% |

无 0% / 100% 样本，无无解或必胜；鱼汛与沉雾在同种子基线本就分别 92.5% / 72.5%（对照基线一致，鱼汛未造成“必胜”漂移）；各异常死亡原因见 `sim-anomaly-summary.json`。

### 3.3 实机片段（6/6，5–10 秒）

目录：`docs/handoff/P19-06/clips/`；清单：`evidence/clips-manifest.json`（15fps、960×540、无页错）。

| 异象 | 文件 | 时长 |
|---|---|---:|
| 逆潮 | `P19-06_2b72129_reverseTide_960x540_7s.mp4` | 7s |
| 雷暴 | `P19-06_2b72129_thunderstorm_960x540_8s.mp4` | 8s |
| 血月 | `P19-06_2b72129_bloodMoon_960x540_8s.mp4` | 8s |
| 鱼汛 | `P19-06_2b72129_fishRun_960x540_8s.mp4` | 8s |
| 沉雾 | `P19-06_2b72129_driftFog_960x540_7s.mp4` | 7s |
| 金潮 | `P19-06_2b72129_goldTide_960x540_8s.mp4` | 8s |

### 3.4 门禁（照旧）

| 命令 | 结果 | 原始输出 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（语法 109 文件、模块图 283 条、缺失 0） | `evidence/build-gate-skip-sim.txt` |
| `npm run check:text` | PASS（33 项，失败 0） | `evidence/check-text.txt` |
| `npm run check:pack` | PASS（267 文件 3.59MB / 上限 4.00MB） | `evidence/check-pack.txt` |
| `python3 tools/p18_gate.py` | PASS 22 / FAIL 0 / BLOCKED 0 | `evidence/p18-gate.txt` |
| `npm run test:server` | PASS 26 / FAIL 0 | `evidence/server-tests.txt` |
| `npm run release:check:ci` | PASS 5 项（模拟器未验证） | `evidence/release-check-ci.txt` |
| `taskset -c 0,1 python3 tools/regress/run.py` | PASS 650 项 / 失败 0 项 | `evidence/regress-full.txt` |
| `python3 docs/handoff/P19-06/artifacts/probe_p19_06.py` | PASS 69 / FAIL 0 | `evidence/probe.json` |
| `python3 docs/handoff/P19-06/artifacts/endgame_check.py` | 终局 2/3 层异象保留、错误 0 | `evidence/endgame-check.json` |

> 模拟器重编译/真机：当前环境无 `douyinide`/AppID，`build-gate --skip-sim` 如实标注模拟器未验证。

### 3.5 复跑命令

```bash
node tools/build-gate.mjs --skip-sim
npm run check:text
npm run check:pack
python3 tools/p18_gate.py
taskset -c 0,1 python3 tools/regress/run.py
python3 docs/handoff/P19-06/artifacts/probe_p19_06.py --out docs/handoff/P19-06/evidence/probe.json
python3 docs/handoff/P19-06/artifacts/summarize_anomalies.py \
  --results docs/handoff/P19-06/evidence/results-p19-06.json \
  --baseline docs/handoff/P19-06/evidence/sim-baseline-same-seeds.json \
  --out docs/handoff/P19-06/evidence/sim-anomaly-summary.json
```

## 4. BLOCKED / 待拍板

- **5 名新玩家复述测试**：当前环境没有外部真人样本，按任务书 §7 标 BLOCKED，不用脚本冒充真人（验收线“5 名玩家中至少 4 名能复述 2 种异象”留待 P19-12 真人验证）。
- **最终 648 四窗口**：本轮按分支样本做每异象 ≥30 局对照（240 局）；最终 648 只在内容冻结后的 `p19/final` 跑（P19-11）。
- **真机/模拟器/AppID**：缺失，`build-gate` 仅跑语法与模块图，真机属性和触控提示未验。
- **异象与 BossRush/联机 PvP 的边界**：BossRush 独立试炼不叠加异象；联机 PvP 本地不叠加异象（权威同步），如产品要求两者也带异象需另行拍板。

## 5. 交付

- 分支：`deliver/P19-06`（基线 `ed41ebe`，未 force、未碰 `main`）
- 共享盘：`/trae/shared/agv2_61d84177bf03fe6348c895adf254f045a8a97687/P19-06/`
  - `P19-06.bundle`
  - `REPORT_P19-06.md`
  - `规则表.md`
  - `clips/`（6 段 mp4）
  - `SHA256SUMS.txt`
