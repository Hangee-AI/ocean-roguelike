# P22-Q02 打击反馈与镜头语言 · 交付报告

> **碰热文件**：`js/game.js`（只改战斗表现段：命中反馈 `_applyHitFeel` / `_knockFish` / `_soundEvent` / 事件表现分支、玩家冲刺残影、无敌闪烁、进化与 Boss 转阶段 `_cine`/`_cinePause`、镜头色调渲染）；未改 `js/levelup.js`、`js/menu.js`、`js/config.js` 的 XP/节奏/数值段。
>
> 结论：**PASS**（5 家族反馈表与分层落地；闪白 2 帧、撞角/重击击退可见、同帧多杀 1 层、精英/Boss 独立受击音；玩家冲刺残影/无敌闪烁/蓄力环/受击暗角/残血外缘提示；进化与 5 Boss 转阶段均有 140ms 停顿 + 镜头拉近 + 色调 + 音效 + 文字；数字减量与震动封顶；全部门禁与 737 项回归通过）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24`（P21-INT2+CAL）
- 分支：`deliver/P22Q-02`（不 force、不推 main / `p20/integration`）
- 证据目录：`docs/review/p22q/02/`
- 反馈对照表：[feedback_table.md](../review/p22q/02/feedback_table.md)

## 1. 改动清单（commit 见 §8）

| 文件 | 改动 |
|---|---|
| `js/feedback.js` | 新增 5 家族元数据 `WEAPON_FAMILIES`、`familyOf`、`feedbackTable`；给全部 `HIT_PROFILES` 注入 `family/familyName/layer`；`feedbackSpec` 导出 `families` 与每武器家族归属 |
| `js/vfx.js` | 新增 `afterimage` 固定 40 槽残影（击杀 / 冲刺）、`familyMuzzle` 五家族起手粒子；击杀加水花/残影；同帧多杀全量特效 `<=4` 层改为 `<=1` 层；精英/Boss 走 `fxKind` 重反馈 |
| `js/audio.js` | 新增 `FAMILY_VOICES`（5 家族基频/波形/滤波/增益）；`hit` 支持 `opts.family` 与 `opts.target`（`elite` / `boss` 独立音色）；新增 `charge` 撞击起手音 |
| `js/game.js`（热） | `_applyHitFeel` 轻/重分层（轻层普通命中不震屏/不停顿；撞角重击 ×1.18 停顿、×2 击退、kick ×1.5；暴击/击杀/精英/Boss 分级）；`_hitTargetKind` 识别精英/Boss；`_knockFish` 击退上限改用 42 并加位移水花；受击闪白 `1/0.032`（60fps 约 2 帧）；`_soundEvent` 传家族/目标；新增 `charge` 音与武器家族起手表现；玩家冲刺残影；无敌闪烁增强；进化/Boss 转阶段 `_cinePause=0.14` + `_cine.zoom` + 按 Boss 类型 tint；渲染层应用镜头拉近与色调 wash |
| `js/hud.js`（战斗 HUD/反馈段） | 伤害数字减量（轻击不飘字，暴击/重击/精英 Boss/撞角保留，合并显示；击杀分数 1.05s 合并）；受击暗角改外缘（中心透明）；残血提示改外缘（内半径 0.52、最高 0.13）+ 边框脉冲；进化横幅加色调 wash；Boss 转阶段在 telegraph 期间改顶部紧凑条，避免文字被预警吞掉 |
| `tools/ui_snapshots/baseline/hud_*.png` | 仅更新 `hud` 3 视口基线（无敌闪烁视觉为 Q02 预期改动）；其余 15 张未动 |
| `docs/review/p22q/02/**` | 反馈表、before/after 同机位截图、3 分钟实录、音频样本/频谱、指标 JSON、采集脚本 |

未改数值平衡、未加武器/技能/模式；未动 `js/levelup.js`、`js/menu.js`、`js/config.js`。

## 2. 对照任务卡逐条

1. **反馈表 + 专属反馈 + 轻重分层**：`feedback_table.md` 给出 5 家族（侧舷/撞角/区域召唤/控制拖拽/连锁清群）的炮口/后坐/拖尾/命中粒子/音色/停顿/震屏层；全部 18 把武器（含分支/profile）归入 5 家族。轻层普通命中实测震屏 `0.406 → 0`、停顿 `0.014s → 0`；重击 `charge` 停顿 `0.032 → 0.0378s`、击退 `8 → 16px`、kick `0.56 → 0.84`。
2. **受击/击杀/多杀/精英 Boss**：闪白 `1/0.06 → 1/0.032`（约 4 帧 → 2 帧）；撞角与重击有可见击退（16px + 水花）；击杀有碎裂 + 水花 + 残影；同帧 6 连杀 `hitSpark` `4 → 1` 层；精英/Boss 独立受击音与更重震屏/粒子（`hitSoundCalls` 实证 `target=elite`）。
3. **玩家侧**：冲刺残影（`dashGhosts 0 → 3`）、无敌闪烁（22Hz 方波闪烁 + 旋转虚线 + 弧光）、蓄力环（既有自动蓄力环保留）、受击红色暗角外缘化（中心透明）、残血提示外缘化（中心 0 遮罩，不挡弹幕）。
4. **进化/Boss 转阶段演出**：进化 `_cinePause=0.14s` + 镜头 zoom 0.08 + 进化色 wash + `evolve` 音 + `hud.evo` 文字（`evolve_after.json`）；5 个 Boss 转阶段 `_cinePause=0.14s` + zoom 0.07 + 按 Boss 类型 tint（reef `#ff9a9a` 等）+ `bossPhase_<biome>` 音 + 顶部 `WARNING · 二阶段` 条/全屏演出（`bosses_after.json`）。
5. **数字减量**：普通轻击不飘字；暴击/重击/精英 Boss/撞角保留并合并；击杀分数 1.05s 合并。同场景飘字 `20 → 2`（`numbers_before/after.json`）；4 次 80 重击合并为 `暴击 80×4`。飘字布局继续避让 HUD/Boss 预警区。
6. **震屏封顶/可关闭/不遮预警**：单次 ≤6.5、世界 ≤16（`addShake(9999) → 16`）；`settings` 支持 `shake/hitstop/flash/dmgNum/knock` 的 `std/low/off`，`shake=off` 实测 0；轻击不震屏；shake 仅世界层偏移并在渲染后恢复，Boss 预警/HUD/边缘提示在 shake 之后绘制；转阶段文字在 telegraph 期间改用顶部条，不盖预警。

## 3. Before / After 数据（同机位、同脚本）

| 指标 | before | after |
|---|---:|---:|
| 家族数 / 武器归属 | 0 / 无 | 5 / 18 把全覆盖 |
| 受击闪白（60fps 帧数） | 4 | 2 |
| 轻武器普通命中震屏 / 停顿 | 0.406 / 0.014s | 0 / 0 |
| 重击（charge）击退 / 停顿 / kick | 8px / 0.032s / 0.56 | 16px / 0.0378s / 0.84 |
| 同帧 6 杀全量 `hitSpark` 层数 | 4 | 1 |
| 30 次轻击飘字 | 1（`8×30`） | 0 |
| 同场景 48 次混合命中+击杀飘字 | 20 | 2（`+5×12`、`暴击 86`） |
| 冲刺残影同屏数 | 0 | 3 |
| 进化停顿 / 镜头 zoom / 色调 | 0 / 0 / 无 | 0.14s / 0.08 / `#e8ddd0` |
| Boss 转阶段停顿 / zoom / tint | 0 / 0 / 无 | 0.14s / 0.07 / `#ff9a9a`（按 Boss） |
| 震屏上限 / 关闭震屏 | 16 / 0 | 16 / 0 |

对照图：`docs/review/p22q/02/before_after_sheet.jpg`；家族对照：`families_sheet_before.jpg` / `families_sheet_after.jpg`。

## 4. 验收证据（`docs/review/p22q/02/`）

- **反馈表**：`feedback_table.md`（含 5 家族、音频参数、盲听/画面区分方法）。
- **5 家族截图**：`scenes/after_family_{broadside,ram,area,control,chain}_1280x720.jpg`；接触表 `families_sheet_after.jpg`；两两裁剪帧平均差 6.96–11.74（`families_after.json`）。
- **盲听/音色**：`audio/family_{broadside,ram,area,control,chain}.wav`、`audio/families.wav`、`audio/families_sheet.png`、`audio_metrics.json`（主频 520/128/780/340/1480Hz，波形/滤波/过零率均不同）。
- **5 Boss**：每个 Boss 的 telegraph 与二阶段演出各 1 张（`scenes/after_boss_{reef,ice,village,graveyard,trench}_{telegraph,phase2}_1280x720.jpg`）；指标 `bosses_after.json`（5/5 `hud.bossIntro.mode=rage` + cine+Pause）。
- **进化瞬间**：`scenes/after_evolve_1280x720.jpg`、`evolve_after.json`。
- **玩家侧**：`scenes/after_player_{dash_ghost,charge_ring,invincible,hurt_vignette,lowhp}_1280x720.jpg`、`player_after.json`。
- **3 分钟连续实录**：`recording_3min.mp4`（180.09s 实时连续，自动走位/自动选卡驾驶；含 65s 首次进化、141s Boss 出现、149.4s 游戏时间点），关键帧 `scenes/rec_3min_{006,060,120,172}s.png`，日志 `recording_3min.json`。
  - 无头 SwiftShader 下 WebGL 海面单帧渲染约 170ms，无法实测 30Hz；实录使用游戏自带 **2D 海面降级路径 + quality=mid（960×540）** 驱动 30Hz（指标 `frame_ms`：p50 19.6ms / p95 24.5ms / p99 27.8ms / max 74.3ms / >33ms 10 帧，共 5471 帧）；其余战斗/特效/HUD 未降级。
- **before/after**：`metrics_before.json` / `metrics_after.json`、`numbers_*.json`、`evolve_*.json`、`bosses_*.json`、`player_*.json`、`scenes/before_*.jpg`。

## 5. 门禁结果

| 门禁 | 结果 |
|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（127 文件语法/模块图，模拟器重编译按 `--skip-sim` 未验证） |
| `npm run check:text` | PASS（33 项，失败 0） |
| `npm run check:pack` | PASS（224 文件 · 3.75 MB / 上限 4.00 MB；忽略规则 24/24） |
| `python3 tools/p18_gate.py` | PASS 22 / FAIL 0 / BLOCKED 0 |
| `python3 tools/regress/run.py`（完整，非 quick） | PASS 737 / FAIL 0 |
| `python3 tools/ui_snapshots/run.py` | PASS 18/18（`hud_*` 3 张因 Q02 无敌闪烁视觉预期改动重定基线） |

## 6. 未验证 / 如实标注

- 模拟器重编译与 console 扫描：环境无 `douyinide`，按指定命令 `--skip-sim` 跳过，**未验证**。
- 真机/抖音端手感与音频实际播放：本轮为桌面无头浏览器与离线合成证据，**未做真机**。
- 音频证据为按 `FAMILY_VOICES` 源码参数离线合成（Q12 协助音效资源口径），而非录音棚实录；实际游戏音效路径仍经 `audio.play` 调用（`hitSoundCalls` 验证参数传递）。
- 3 分钟实录为自动走位/自动选卡驾驶（非人工），并使用 2D 海面降级路径；未改任何数值。
- 未跑 648（Q02 不改数值/卡池/敌人；按纪律 A 类才要求）。

## 7. 跨 owner / 交接

- 改 `js/audio.js` 仅追加 `FAMILY_VOICES`、`hit` 的 `family/target` 分支与 `charge` case，与 Q12 音频映射兼容；若 Q12 后续替换音色表，保持 `opts.family` / `opts.target` 两个键即可。
- 改 `tools/ui_snapshots/baseline/hud_*.png` 为预期玩家无敌闪烁视觉；Q03 若进一步精简 HUD，会在各自分支另行重定基线。

## 8. 提交与推送

- 分支：`deliver/P22Q-02`（基于 `0a5ed24`）。
- 代码/证据提交：`b96316f10aa6622c97072950abc4976995eac2f6`
- 报告提交：`本报告提交（分支 HEAD）`
- 推送：不 force、不推 `main` / `p20/integration`；token 仅通过进程环境变量 + 临时 `GIT_ASKPASS` 使用，推送后删除脚本，未落盘/未写入 remote/commit/报告/日志。

## 9. 推送确认

- 首次推送成功，0 次重试，无 403：`deliver/P22Q-02 -> origin/deliver/P22Q-02`（代码/证据 `b96316f10aa6622c97072950abc4976995eac2f6`，报告 `564b26b6b77071a40d6e1aceb4388d09ce0a2705`；推送后仅追加本确认提交）。
- 远端 `main` 保持 `28244a074c7b9d66eeaa8784973392cf43709bac` 未变；未推 `p20/integration`；未 force。
- 推送使用进程环境变量 + 临时 `GIT_ASKPASS`，脚本已删除；仓库/提交/报告/日志无 token 残留。
