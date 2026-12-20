# P22Q-13 性能、存档与长时稳定 · 交付报告

> **碰热文件**：`js/game.js`（仅移除主循环里的 `__frames_half` 调试写盘 + 构造尾部写 `nuchaogufan_build_v1` 版本戳）、`js/settings.js`、`js/meta.js`、`js/archive.js`、`js/career.js`、`js/daily.js`、`js/leaderboard.js`、`js/worldsave.js`、`js/trials.js`、`js/onboarding.js`（持久存档统一走 `writeStored`）、`js/legal.js`（同步移除 `__frames_half` 调试项说明）、`tools/regress/run.py`（新增 P22Q-13 用例）。未动 `js/codexdata.js` 武器段、`js/contracts.js`、`js/biomeBoss.js`、`js/hud.js`。
>
> 结论：**PASS（桌面无头同机口径；GPU/真机帧率与抖音模拟器 BLOCKED，见 §6）**：固定环境冷启动/首帧/15s 实时 + 20 游戏分钟/5 局长跑完成，0 崩溃/0 白屏/0 丢档；异常路径、无 WebGL/图片失败/无 WebAudio 降级、低端分辨率、写入中断恢复、4 份旧档迁移均通过；包体 224 文件 3.736MB、0 违规/0 未用素材、调试写盘已清。

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24`（P21-INT2+CAL）
- 分支：`deliver/P22Q-13`（不 force、不推 main / `p20/integration`）
- 证据目录：`docs/review/p22q/13/`
- 环境/版本/存档号：`version.json`、`perf.json → env`
- 复跑脚本：`docs/review/p22q/13/tools/run_q13_perf.py`、`docs/review/p22q/13/tools/run_q13_resilience.py`

## 1. 改动清单

| 文件 | 改动 |
|---|---|
| `js/storage.js` | 新增 `writeStored(key, value)`：写主档前把上一份可读档存为 `key__prev`，主档写入后回读校验；`readStored` 发现主档损坏/空但 `__prev` 可读时自动恢复并提示“检测到存档写入中断，已从上次完好存档恢复”（不改既有坏档备份/未来档只读/旧键迁移行为）；新增 `BUILD_ID='p22q-13'`、`APP_VERSION`、`SAVE_SCHEMA`（13 个存档键/版本号清单）、`stampSaveInfo()`/`readSaveInfo()` 写 `nuchaogufan_build_v1` |
| `js/meta.js` `js/archive.js` `js/career.js` `js/daily.js` `js/leaderboard.js` `js/worldsave.js` `js/settings.js` `js/trials.js` `js/onboarding.js`（热） | 持久存档写入改走 `writeStored`；`trials` 读取改走 `readStored` 以获得写入中断恢复；一次性 `pending` 快照保持原语义（不写 `__prev`，避免重复领取） |
| `js/game.js`（热） | 删除主循环 `__frames_half` 调试写盘（此前每局首次 worldReady 写 localStorage）；构造完成写 `stampSaveInfo({viewport,tier,seed})` |
| `js/legal.js`（热） | 同步删除隐私清单中的 `__frames_half` 调试项 |
| `tools/regress/run.py` | 新增 `test_p22q_13_resilience`（`--only q13`，自动进全量）：图片失败/无 WebAudio 降级、844×390 与 960×540 低端操作区、连续快速重开 8 次、升级中退出、结算中退出、Boss 死亡同时暂停+技能、写入中断与 `__prev` 恢复、版本戳 |
| `docs/review/p22q/13/**` | 性能/长跑 JSON、异常与降级 JSON、旧档样本与迁移结果、包体清单、截图、版本清单、复跑脚本 |

## 2. 环境 / 版本 / 命令

- 参考环境：Linux 6.18.5 x86_64 · INTEL XEON PLATINUM 8582C ×5 · 10.3GB RAM · Node v22.23.4 · Python 3.13.5 · Google Chrome 157.0.8103.38（headless，SwiftShader 软件光栅）· 1280×720 · seed `scan0` · `low` 画质 + 2D 海面兜底（同 p21-17 口径）。
- 版本/存档号：`appVersion 0.5.0`、`buildId p22q-13`、`packageVersion 0.5.0`；`SAVE_SCHEMA`：archive v2 / career v5 / meta v1 / daily v1 / leaderboard v1 / world v2 / settings v1 / tide v1 / bossrush v1 / onboarding v4 / pending v1 / theme v1 / ship v1；启动写入 `nuchaogufan_build_v1`（`version.json`、`resilience.json → writeInterruption` 实测）。
- 复跑命令：
  - `python3 docs/review/p22q/13/tools/run_q13_perf.py`（冷启动 ×3 + 实时 15s + 5×240s 固定 60Hz）
  - `python3 docs/review/p22q/13/tools/run_q13_resilience.py`（降级/异常/旧档/版本）
  - `node tools/pack-audit.mjs --json docs/review/p22q/13/pack_manifest.json --quiet`
  - `python3 tools/regress/run.py`（全量）、`python3 tools/regress/run.py --only q13`、`node tools/build-gate.mjs --skip-sim`、`npm run check:text`、`npm run check:pack`

## 3. 性能与长时稳定（`perf.json`）

### 3.1 冷启动（新 context ×3，1280×720）
| 次 | 导航→世界就绪 | 首帧 | DOMContentLoaded | load |
|---|---:|---:|---:|---:|
| 1 | 2462.6 ms | 293.7 ms | 192.7 ms | 328.2 ms |
| 2 | 2408.1 ms | 270.4 ms | 171.8 ms | 294.5 ms |
| 3 | 2408.1 ms | 281.2 ms | 176.1 ms | 302.0 ms |

首屏图片 40 张就绪，3 次均无 pageerror/致命浮层。

### 3.2 实时 rAF 15s（1280×720 low + 2D 兜底）
- 帧数 475 / 31.6fps；帧间隔 p50 33.3ms / p95 33.4ms / p99 50.0ms / max 66.7ms（over33 410、over50 1、over100 0）。
- update：p50 0.5ms / p95 1.1ms / p99 2.1ms / max 18.8ms；render：p50 20.1ms / p95 23.9ms / p99 28.3ms / max 45.9ms（无头 SwiftShader 软件 Canvas 的光栅开销占主导）。
- LongTask 1 次（max 79ms）；heap max 23.4MB / last 16.8MB；游戏时钟 24.5s（含加速推进）。

### 3.3 连续 5 局 × 240s 固定 60Hz（共 **20 游戏分钟 / 72,000 帧**）
每局流程：主菜单/船坞/图鉴 10s → 出航 180s（自动走位/自动选卡 17–18 次、Boss 出现并结算）→ 结算 20s → 回菜单待机 30s → 下一局；`update` 逐帧，`render` 每 10 帧一次（1440 次/局），sound 调度打桩避免离线假快进堆积节点。

| 局 | wall | 加速比 | 游戏时间 | 结算 | Boss | 选卡 | update p95 | render p95 | >33ms 帧 | heap 峰值 / 末值 | 局数 |
|---:|---:|---:|---:|---|---|---:|---:|---:|---:|---:|---|
| 1 | 50.1s | 4.79× | 180s | ✓ | ✓(二阶段✓) | 18 | 0.4ms | 36.2ms | 92 | 51.5 / 34.1 MB | 0→1 |
| 2 | 52.1s | 4.61× | 180s | ✓ | ✓ | 18 | 0.4ms | 36.8ms | 207 | 54.1 / 42.8 MB | 1→2 |
| 3 | 50.0s | 4.80× | 180s | ✓ | ✓ | 18 | 0.3ms | 36.2ms | 99 | 55.3 / 23.9 MB | 2→3 |
| 4 | 49.0s | 4.90× | 180s | ✓ | ✓ | 18 | 0.3ms | 35.0ms | 81 | 56.4 / 40.3 MB | 3→4 |
| 5 | 53.5s | 4.49× | 180s | ✓ | ✓ | 17 | 0.3ms | 40.8ms | 327 | 57.1 / 35.3 MB | 4→5 |

- 合计 20 游戏分钟 / 72,000 帧；`archive.runs 0→5`，5/5 到结算并重开，0 异常、0 pageerror、0 致命浮层；对象峰值 fish ≤43 / vfxParts 260 / fxItems 3，受对象池上限约束。
- 内存在第 1 局后稳定在 51.5→57.1MB 峰值（+约 5.6MB / 5 局，末值随 GC 在 24–43MB 波动），无逐局翻倍/泄漏症状。
- 说明：20 分钟为**游戏时钟固定 60Hz 步长加速跑**（约 4.5–4.9×，实际墙钟约 4.2 分钟/5 局），不是 20 分钟墙钟实时挂机；墙钟实时覆盖由 15s rAF 与 Q12 的 180s 实录提供。Boss 5/5 出现并结算；二阶段仅脚本局 1/5 触发（自动脚本未持续压血），5 Boss 转阶段音画/机制由 P22Q-02/Q12 单独验证。

## 4. 异常路径与降级（`resilience.json`）

| 场景 | 结果 |
|---|---|
| 无 WebGL | `_seaFallback=true / seaGL=null`，2D 海面推进 2.87s，渲染截图非单一色，0 pageerror/致命浮层（`screens/no_webgl_960x540.png`） |
| 图片全部失败（sprites/keyart/art 资源 abort） | `ship/fish/keyart=null` 仍进入战斗并推进 2.87s、可结算；截图 std 24.8 非白屏；0 pageerror（仅预期的资源加载失败 console） |
| 无 WebAudio | `sound.ok=false`，设置/播放/update/开局均不抛错，战斗推进 1.9s |
| 低端分辨率 844×390 / 960×540 / 320×568 | `renderTier=low, renderScale 0.62`；冲刺/技能/暂停区全部在视口内、暂停可命中；截图均非单一色（`screens/lowres_*.png`） |
| 连续快速重开 10 轮（+末端 1 局） | 每轮结算→回菜单→再开局成功，`archive.runs 0→11`，无 pending 残留/异常 |
| 暂停 / 失焦 / 返回菜单 | 暂停期间世界推进 0s；`__emitHide` 隐藏期间 0s（音效 suspend）；`__emitShow` 恢复推进 0.97s；回菜单再开局正常 0.93s |
| 升级中退出 | 面板打开→`_toMenu` 关闭面板；再开新局无残留面板，推进 1.43s |
| 结算中退出（进程被杀） | `nuchaogufan_pending_v1` 已写快照（pendingRelics 30）；同 context 新页启动补记 archive.runs +1、遗物 +30、pending 清除，不重复/不丢档 |
| Boss 死亡 + 同时暂停 + 技能 | 暂停/技能调用/恢复均无异常；恢复后 `bossKilled=true / state=dead`，可正常结算 |
| 存档写入中断（meta 截断+抛错） | 主档截断前 `__prev` 保留 relics 55；重载自动恢复 55，提示「检测到存档写入中断，已从上次完好存档恢复」，无致命错误 |
| 存档写入中断（archive 截断+抛错） | 重载从 `__prev` 恢复 runs=3，不清零不丢档 |
| `__frames_half` 调试写盘 | 已删除；`js/legal.js` 隐私清单同步移除 |

## 5. 旧存档迁移（`resilience.json → oldSaveMigration`，样本 `old_saves/`）

| 样本 | 迁移后 archive | career | meta / 船坞 | 设置实效 | 世界档（读取/保存后） | 报错 |
|---|---|---|---|---|---|---|
| era-a 旧 `ocean_*` v3 + meta v1 | v2, runs 8 / wins 4 / bestKills 180 / bestScore 24000 / bestTime 175.2 / bossKills 2 | v3, 同值 | v1, relics 120, hull 3, ballistaUnlock 1, loadout [ballista] | 默认（旧无设置） | v2, lagoon located | 无 |
| era-b career v5（无 archive） | v2, runs 5 / wins 2 / bestKills 90 / bestScore 11000 / bestTime 150 / bossKills 1 | v5, 同值 | v1, relics 60, hull 1, loadout [lightning] | 默认 | v2, lagoon located | 无 |
| era-c archive v1 + career v5 冲突 | v2, runs 8 / wins 4 / bestKills 99 / bestScore 13000 / bestTime 170 / bossKills 3, fish common 9, maps lagoon 3, ach 2 | v5, 同 archive 并集 | 样本未提供船坞档（不覆盖） | 默认 | v2, lagoon located | 无 |
| era-d 混用 ocean_* + 旧设置布尔 + world v1 | v2, runs 6 / wins 3 / bestKills 140 / bestScore 18000 / bestTime 165.5 / bossKills 2 | v3, 同值 | v1, relics 77, hull 2, ballistaUnlock 1, loadout [ballista] | musicVol 0 / sfxVol 3 / colorblind true / textScale 1.15 / quality mid / vibrate off | v2（v1→v2 生效）, lagoon surveyed, isles 保留 | 无 |

现有 `tools/regress/run.py` 的三份 era 样本迁移/重载/冲突/损坏/未来版本仅读测试全部保持通过。

## 6. 资源与包体（`pack_manifest.json`）

- 主包 **224 文件 · 3.736 MB**（上限 4.00MB，占比 93.4%，余量 0.264MB），分包 `assets/art` 92 文件 1.35MB。
- `pack-audit`：`violations=0`、`unusedInPack=0`；`server/`、`tools/`、`docs/`、`_sim/`、根点文件、`preview.html`、`_sim_harness.html`、`package-check` 白名单回归 24/24 通过。
- 运行包调试残留清理：删除 `__frames_half` 写盘；本次新增的 perf/resilience 脚本、旧档样本、JSON/截图全部在 `docs/`（不进包）；`js/` 仅新增 `storage.js` 的存档健壮性/版本戳运行时代码。
- 版本/存档号可追溯：`version.json`（app 0.5.0 / build p22q-13 / 13 个存档键与版本）与运行时 `nuchaogufan_build_v1` 对齐。

## 7. 门禁与回归

| 门禁 | 结果 |
|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（127 文件语法/模块图；模拟器重编译按 `--skip-sim` 未验证） |
| `npm run check:text` | PASS（33 项，失败 0） |
| `npm run check:pack` | PASS（224 文件 · 3.76MB；忽略规则 24/24） |
| `node tools/checks/p20_10_guards.mjs` | PASS |
| `node tools/check_single_source.mjs` | PASS（全部通过） |
| `node tools/pack-audit.mjs` | PASS（0 violations / 0 unused） |
| `python3 tools/regress/run.py --only q13` | PASS 27 / FAIL 0（`gates/regress-q13.txt`） |
| `python3 tools/regress/run.py`（完整，含新增 q13 用例） | PASS **764 / FAIL 0**（`gates/regress-full.txt`） |
| `python3 tools/ui_snapshots/run.py` | PASS 18/18（`gates/ui_snapshots.txt`） |
| 门禁原始输出 | `docs/review/p22q/13/gates/` |

## 8. 如实标注 / 未验证（BLOCKED）

- **GPU / 真机帧率 BLOCKED**：本机无真实 GPU，Chromium 使用 SwiftShader 软件光栅；1280×720 low + 2D 兜底实时 15s 为 ~31.6fps（render p50 20.1ms），该数字是软件 Canvas 渲染开销，**不能代表手机/真机 60Hz**；真机帧率与手感需在真机/抖音环境按 Q01 口径复核。
- **抖音模拟器/真机 BLOCKED**：环境无 `douyinide`，构建门禁按 `--skip-sim` 跳过模拟器重编译与 console 扫描；无真机/商店/AppID 验证。
- **20 分钟口径**：20 游戏分钟为固定 60Hz 步长加速持续跑（5 局共 72,000 帧，墙钟约 4.2 分钟）+ 实时 15s rAF；未做 20 分钟墙钟实时挂机。长时稳定性证据覆盖 5 局连续内存/对象/异常/存档，不冒充 20 分钟真人挂机。
- 5 局长跑使用自动走位/自动选卡脚本与无敌船体以确保完整 3 分钟流程；Boss 二阶段脚本局仅 1/5 触发（其余局由于自动脚本未持续压血未到二阶段阈值），不代表 Boss 机制缺失（Q02/Q12/Q21 已有独立 Boss 阶段验证）。
- 旧档样本 era-c 未包含船坞档，因此 meta 显示为未提供；不是迁移失败。设置主音量字段为 Q12 分支新增，Q13 基线不包含 masterVol，表中仅列基线已有音量/画面设置。
- 音频加载失败证据为禁用 `AudioContext/webkitAudioContext` 场景；`js/audio.js` 在 Q12 分支修复 `tt.createWebAudioContext()` 返回 null 静默问题，Q13 与 Q12 合并后可见。

## 9. 提交与推送

- 分支：`deliver/P22Q-13`（基于 `0a5ed24`）。
- 代码/证据提交：`9c9bcb5`（`feat(P22Q-13): 存档写入中断恢复、版本追溯、调试清理与降级回归`）。
- 本报告提交：`docs(P22Q-13)`（分支 HEAD，含最终 `version.json`）。
- 推送：不 force、不推 `main` / `p20/integration`；token 仅通过进程环境变量 + 临时 `GIT_ASKPASS` 使用，推送后删除，未落盘/未写入 remote/commit/报告/日志。
