# P22Q-12 音频与演出 · 交付报告

> **碰热文件**：`js/game.js`（只改音频更新入参与 `_soundEvent` 事件分发、设置应用顺序、`_mapBiome` 辅助）、`js/menu.js`（设置面板增加「主音量」1 行与对应点击/渲染）、`js/weapons.js`（只在各武器开火/脉冲点追加轻量事件，不改伤害/冷却/判定）、`js/runEvents.js`（只把奇遇 `_cue` 的通用名映射为奇遇专用 cue）。未动 `js/codexdata.js` 武器段、`js/contracts.js`、`js/biomeBoss.js`、`js/hud.js`。
>
> 结论：**PASS**（7 武器家族/5 Boss×入场转阶段击杀/5 图环境层/进化/潮涌奇遇/结算胜负/UI 主操作全部有可辨声音；常态—压力—Boss—二阶段分层连续切换无重置断层；主音量/音乐/音效/静音/暂停/失焦实测生效；最坏叠加 peak 0.149、实录 peak 0.725、0 削波；静态与回归门禁通过）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24`（P21-INT2+CAL）
- 分支：`deliver/P22Q-12`（不 force、不推 main / `p20/integration`）
- 证据目录：`docs/review/p22q/12/`
- 音频映射表：[audio_mapping.md](audio_mapping.md) / [audio_mapping.json](audio_mapping.json)
- 复跑脚本：`docs/review/p22q/12/tools/run_q12_evidence.py`、`docs/review/p22q/12/tools/record_q12_3min.py`

## 1. 改动清单

| 文件 | 改动 |
|---|---|
| `js/audio.js` | 85 个可触发 cue（含 7 武器家族起手+命中、5 Boss×3 段、5 图环境层、精英/Boss 预警、进化/潮涌/奇遇/结算/UI）；新增 `warnGain` 预警优先总线与 `_duckForWarn`；新增 `boss2` 音乐层；`setBiome` + 5 图环境层（低频底噪/高频泛音/带通噪声+偶发环境事件）；主音量 `setMasterVolume`；`AUDIO_MAP` 单一事实源；修复 `_createContext` 在 `tt.createWebAudioContext()` 返回 null 时直接返回导致预览/降级环境静音的问题 |
| `js/game.js`（热） | 音频 update 传入 `biome` / `bossPhase` / 暂停 `scene:'paused'`；`_soundEvent` 补齐 `charge/mineThrow/mineBoom/ballista*/tether*/ricochetHit/pufferBoom/eelZap/sharkBreach/rammer*/elite*/ultimate/weapon launch` 等事件；Boss 预警带 `bossType/phase`；`_applyAudioSettings` 先写音量再写开关并应用 `masterVolume` |
| `js/weapons.js`（热） | 仅在 Lightning/Whirlpool/FrostAura/Tentacle/Beacon/Ballista/Whalesong/Lantern 的开火/脉冲处追加 `*Cast/*Pulse/*Shot` 事件供音频使用；数值与判定零改动 |
| `js/runEvents.js`（热） | 奇遇 `_cue` 映射：`ui→eventPing`、`item→eventReward`、`levelup→eventChoice`、`bossSummon→eventHazard`，避免奇遇与普通 UI 共用声音 |
| `js/settings.js` / `js/menu.js`（热） | 新增「主音量」四档（默认高；旧档缺字段自动补 3），与音乐/音效同档位；设置面板 12 行三视口均在面板内 |
| `tools/check_audio_map.mjs` / `package.json` | 静态音频映射检查（所有 `sound.play` 调用点有实现；7 家族/5 Boss/5 环境层覆盖）；`npm run check:audio` |
| `tools/regress/run.py` | 新增 `test_p22q_12_audio`（`--only audio`，自动进全量）：离线渲染全部核心 cue、7 家族差异、5 Boss 差异、5 环境层差异、最坏叠加、音乐分层/不重置、主音量/静音/预警优先/暂停/失焦 |
| `docs/review/p22q/12/**` | 映射表、74 个 cue 样本 + 5 个环境层样本、音量静音实测、3 分钟实机音频实录与 cues 时间线、复跑脚本 |

未改任何玩法数值、武器伤害/冷却、敌人/Boss 机制、合同/实现文件；未引入音频中间件或外部音频资源。

## 2. 对照任务卡逐条

1. **现有内容音频映射（不缺项）**：`AUDIO_MAP` + `audio_mapping.md` 覆盖 18 把武器（7 家族）、5 Boss 入场/转阶段/击杀/预警/招式、5 图奇观与 5 图环境层、进化（按武器家族根音 + 分支变体）、潮涌起止、8 类奇遇事件、胜利/失败结算、7 类 UI 主操作与卡牌音、9 类敌人/精英音。`node tools/check_audio_map.mjs`：85 个实现 cue、59 个调用点引用全部命中。
2. **战斗音乐分层**：常驻 `calm/rise/clash`（常态→压力）与 `boss`（Boss 入场）交叉淡化；新增 `boss2` 层在 Boss 二阶段（`bossHp/phase2`）叠入更重鼓点与失谐音；`game→boss` 切换**不重置 `musicStep`/节拍**（回归断言 `bossThemeStepAdvanced > 10`），层增益平滑，不切歌、无循环空拍。实录音乐时间线：`menu→game→boss→game→result→game→result` 7 次切换。
3. **武器/敌人差异化**：
   - 轻炮（`cannon`，中心频率 92Hz）/ 重炮（`heavyCannon`+`ballistaShot`，45Hz 长尾+机括）/ 撞角（`charge`，281Hz 上升气流+闷撞）/ 区域（`vortexCast/frostPulse/lanternWave/mineBoom/depthBoom/oilSpray/beaconPulse`）/ 召唤（`dolphinLaunch/tentacleLash/sonicWave`）/ 控制（`tetherBind/tetherSlam/tetherSnap/trawlSnag`）/ 连锁（`lightningCast` 6.3kHz 高频电弧、`ricochetThrow/Hit`）各自独立起手与命中音色，离线样本主频/频谱质心/过零率两两不同。
   - Boss 预警 `bossTell` 走 warn 总线，按 Boss 类型换根音（reef/ice/village/graveyard/trench）且二阶段加三全音紧张音；普通敌人无此音；精英 `eliteSpawn/eliteTell/eliteSplit` 有独立提示（`eliteTell` 双高音 ping，频谱质心 1713Hz，与 Boss 预警 489Hz 明显不同）。
4. **混音**：
   - 主音量/音乐/音效四档（静音/低 0.35/中 0.68/高 1）实测：拉到低档时 `master 0.343 / music 0.682 / sfx 0.35`，高档 `0.979 / 0.998 / 1`。
   - 防爆音/防耳鸣：压缩器 threshold -18dB、ratio 10；74 个样本峰值 0.0128–0.317；最坏 41+ cue 同时叠加离线峰值 **0.1494**、>0.99 样本 0；3 分钟实录峰值 **0.7249**、RMS 0.0587、**clippedSamples 0**。
   - 预警优先：`bossTell/bossRise_*/bossPhase_*/eliteTell` 走 `warnGain`，触发时 `sfxGain` 降到 0.42×（实测 1→0.42），`warnGain` 保持 1；0.65s 后恢复。
   - 静音/暂停/失焦：设置静音后 `musicGain/sfxGain/warnGain` 归零，实测输出峰值从 0.2671 降到 **0.0003**；暂停 `scene:'paused'` 把音乐层压到 0.22×（bass/boss/boss2 均 0.22）；`suspend()→suspended`、`resume()→running`，恢复后增益回到设置值。
5. **环境层/演出**：5 张图环境层频谱质心：reef 239Hz / ice 1558Hz / village 124Hz / graveyard 135Hz（sub 0.66）/ trench 56Hz，各自带专属偶发环境事件；胜利/失败有短乐句 + 结果主题，进化与 Boss 转阶段有短 sting；未引入音频中间件。

## 3. 关键证据

### 3.1 音频映射与样本
- `docs/review/p22q/12/audio_mapping.md` / `.json`：映射表（7 家族、5 Boss×3 段、进化/潮涌/奇遇/结算/UI/敌人、5 图环境层、触发点与 W7 说明）。
- `docs/review/p22q/12/audio/`：74 个关键 cue WAV + 5 个环境层 WAV；`audio_index.json` 给出每个样本的时长、峰值、RMS、过零率、频谱质心、主频与分频带能量。
  - 例：`weapon_light_cannon` 92Hz/centroid 92；`weapon_heavy_cannon` 45Hz/51；`weapon_ram_charge` 281Hz；`weapon_area_vortex` 335Hz；`weapon_summon_sonic` 240Hz 且 RMS 0.019；`weapon_control_tether` 122Hz；`weapon_chain_lightning` centroid 6271Hz；`warn_boss_ice` centroid 489Hz；`enemy_elite_tell` centroid 1714Hz。
  - 5 Boss 入场/转阶段/击杀/预警/招式各 5 个样本齐全（`boss_{reef,ice,village,graveyard,trench}_{rise,phase,kill,warn,sweep}.wav`）。
  - `spectacle_{reef,ice,graveyard,trench,village}_*.wav`、`result_win.wav`、`result_fail.wav`、`evolve.wav`、`evolve_branch.wav`、`surge_start.wav`、`event_*.wav`、`ui_*.wav`。

### 3.2 3 分钟实录（真实 AudioContext 输出 + 全部 cues）
- 文件：`docs/review/p22q/12/three_min_recording.webm`（2.91MB，opus）、`three_min_recording.mp3`（2.17MB）、逐条日志 `three_min_cues.json`。
- 采集：960×540、seed scan0、low 画质 + 2D 海面兜底（无 GPU 环境 30Hz 实时推进），从 compressor 输出接 `MediaStreamDestination` 录制真实 WebAudio 输出；脚本自动走位/选卡并覆盖主菜单 UI→出航（多武器/8 次进化/3 次潮涌/奇遇/精英/暂停恢复）→Boss 入场/转阶段/击杀→胜利结算→再开一局→失败结算。
- 结果：时长 **180.30s**、**25,399 条 cues / 60 个唯一 cue**、`run`：runStarted/secondRun/secondStarted/bossSpawned/bossEnraged/bossDead/pausedOnce/resumedOnce 全 true、errors `[]`；主题切换 7 次（`menu→game→boss→game→result→game→result`）。
- 覆盖到的 cue（按次数）：`hit 12743 / kill 6776 / xp 1772 / cannon 640 / beaconPulse 472 / pufferBoom 438 / eliteSplit 292 / frostPulse 246 / trawlSnag 180 / lanternWave 177 / markBurst 170 / cleaver 162 / tetherSlam 124 / ricochetHit 118 / lightningCast 110 / mineBoom 108 / tetherBind 106 / ballistaShot 94 / tentacleLash 91 / ricochetThrow 64 / bossSweep 50 / ballistaHit 47 / vortexCast 41 / charge 40 / oil 40 / eliteTell 38 / ui 37 / depthBoom 36 / depthDrop 36 / item 25 / levelup 20 / cardFlip 18 / cardStamp 18 / eelZap 7 / evolve 7 / sharkBreach 7 / hurt 5 / surgeStart 5 / eventPing 4 / bossTell 3 / rammerRush 3 / surgeEnd 3 / ui_confirm 3 / eventHazard 2 / eventReward 2 / hullmod 2 / spectacle 2 / ui_btn 2 / ui_toggle 2 / bossKill_reef 1 / bossPhase_reef 1 / bossRise_reef 1 / defeat 1 / eliteSpawn 1 / eventChoice 1 / rammerCrash 1 / ui_cancel 1 / ui_error 1 / ui_primary 1 / victory 1`。
- 说明：单局实录跑 reef 海图；其余 4 个 Boss 与 4 张图环境层由离线样本与回归覆盖（每个都单独校验峰值为非静音且彼此不同）。

### 3.3 音量/静音测试（`volume_mute_test.json`）
| 项 | 实测 |
|---|---|
| 主/音乐/音效低档 | master 0.343 / music 0.682 / sfx 0.35（Settings: 0.35 / 0.68 / 0.35） |
| 高档 | master 0.979 / music 0.998 / sfx 1 |
| 实际输出峰值（正常→静音→取消静音） | 0.2671 → **0.0003** → 0.0516 |
| 预警闪避 | `warn 1.0`，`sfx 0.42`（duck active 0.65s），结束后恢复 `sfx 1.0` |
| 暂停 | boss/boss2/clash 层 1.0 → 0.22 |
| 失焦/返回 | `suspended → running` |
| 最坏叠加（41+ cue） | peak **0.1494** / rms 0.0129 / >0.99 样本 0 |

### 3.4 5 图环境层（`biome_env.json`）
| 海图 | 频谱质心 | 主导频率 | 频带（sub/low/mid/high/air） |
|---|---:|---:|---|
| reef 珊瑚礁湖 | 238.9Hz | 196Hz | 0.34 / 0.43 / 0.21 / 0.02 / 0.002 |
| ice 冰裂海峡 | 1557.9Hz | 55Hz（叠 740/1110Hz） | 0.41 / 0.11 / 0.37 / 0.014 / 0.041 |
| village 渔村浅滩 | 124.4Hz | 55Hz（叠 147/220Hz） | 0.41 / 0.57 / 0.016 / 0 / 0 |
| graveyard 沉船墓场 | 135.2Hz | 55Hz（叠 61.7/123Hz） | 0.66 / 0.29 / 0.045 / 0.007 / 0.002 |
| trench 深渊裂谷 | 55.7Hz | 36.8Hz | 0.88 / 0.11 / 0.004 / 0.001 / 0 |

## 4. 门禁与回归

| 门禁 | 结果 |
|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（127 文件语法/模块图；模拟器重编译按 `--skip-sim` 未验证） |
| `npm run check:text` | PASS（33 项，失败 0） |
| `npm run check:pack` | PASS（224 文件 · 3.76 MB / 上限 4.00 MB；忽略规则 24/24） |
| `node tools/checks/p20_10_guards.mjs` | PASS |
| `npm run check:audio` | PASS（85 cue / 59 调用点全部命中；7 家族、5 Boss×3 段、5 环境层） |
| `python3 tools/regress/run.py --only audio` | PASS 19 / FAIL 0 |
| `python3 tools/regress/run.py`（完整，含新增 audio 用例） | PASS **756 / FAIL 0**（`gates/regress-full.txt`） |
| `python3 tools/ui_snapshots/run.py` | PASS 18/18（`gates/ui_snapshots.txt`；设置屏不在 6 屏快照内） |
| 门禁原始输出 | `docs/review/p22q/12/gates/{build-gate,check-text,check-pack,check-audio,p20-guards,regress-full,ui_snapshots}.txt` |

## 5. 如实标注 / 未验证

- **真机/抖音端音频播放未验证（BLOCKED：本环境无真机/无抖音模拟器）**：所有音频证据来自桌面无头 Chromium 的真实 WebAudio（离线 OfflineAudioContext 渲染 + MediaRecorder 实录）；未在手机扬声器/耳机上做听感验收，也未验证 `tt.createWebAudioContext` 真机行为（代码已对 null/异常做浏览器 AudioContext 回退与 `ok=false` 静默降级）。
- 3 分钟实录使用无 GPU 环境的 low 画质 + 2D 海面兜底以保证实时推进（音频链路未降级）；自动走位/自动选卡由脚本驾驶，非人工操作；游戏内时钟约 0.47× 实时（实录仍为 180.3s 真实时间，cues 与音乐切换齐全）。
- 音频样本为 `js/audio.js` 程序化合成音色的离线渲染，不是录音棚素材；`audio_index.json` 的频谱指标用于证明可辨差异，不等同于主观听感评分。
- **W7 下线 sfx**：本分支未沿用 W7 的 24 条下线 sfx（基线仓库中未找到 W7 清单与音频文件），全部 cue 重新合成并验证；若后续恢复 W7 资源，应按 `audio_mapping.md` 重新做家族/预警去重，不能直接搬回。
- 模拟器重编译（`douyinide`）在本环境不可用，按 `--skip-sim` 跳过，**未验证**。

## 6. 跨 owner / 交接

- `js/audio.js` 与 `deliver/P22Q-02` 的改动有交集：本分支保留并提供 `FAMILY_VOICES`、`hit` 的 `opts.family` / `opts.target`（`elite`/`boss`）与 `charge` 音，Q02 合入时可直接用本文件的 `hit` 分支；若冲突，以本文件为主，保留 Q02 传入的 `family/target` 两个键即可。
- `js/game.js` 热文件只动音频入参/`_soundEvent`/`_applyAudioSettings`；与 Q02 的 `_soundEvent` 改动合入时保留本文件的完整事件映射，并确保 Q02 的 `family/target` 传参保留。
- `js/menu.js` 设置面板 12 行（新增主音量）对应 `tools/regress/run.py` 的 E5 行数断言更新为 12；Q13/其他卡若改设置面板需同步。

## 7. 提交与推送

- 分支：`deliver/P22Q-12`（基于 `0a5ed24`）。
- 代码/证据提交：`2eead2a`（`feat(P22Q-12): 现有内容音频映射、分层音乐与混音深修`）。
- 本报告提交：`docs(P22Q-12)`（分支 HEAD）。
- 推送：不 force、不推 `main` / `p20/integration`；token 仅通过进程环境变量 + 临时 `GIT_ASKPASS` 使用，推送后删除，未落盘/未写入 remote/commit/报告/日志。
