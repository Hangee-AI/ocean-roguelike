# 怒潮孤帆 · P24 U2 性能、包体与降级实测

日期：2026-12-22
基线：`deliver/P24-integration`（U1 集成头 `9a790d2e`）
探针：`tools/p24/u2_perf_probe.py` → `docs/P24/u2/perf_probe.json`
环境：云主机 Linux / Chromium headless / **无 GPU、Canvas2D 软件光栅**；不是真机、不是抖音 IDE。帧耗数字仅作同一环境下的相对回归与降级对比，不能当作真机帧率。

## 1. 包体与首屏（最终树）

| 项 | 实测 | 结论 |
|---|---|---|
| 主包 | **4,179,734 / 4,194,304 B（余 14,570 B）** | PASS，≤上限 |
| 主包文件 | 227 文件 · 3.99 MB；js 3.22MB/133、png 0.39MB/84、woff2 0.28MB/3、json 0.05MB/4、jpg 0.04MB/1 | 无 docs/tools/.shots/开发页混入 |
| 分包 | 165 文件 · **8.59 MB**（`assets/art/`，独立按需加载，上限 20 MB） | 新增 25 张透明美术（15 船体 + 5 Boss×2）全在分包；去白底后由 9.07 MB 降至 8.59 MB |
| 首屏到主菜单 | **1270.8 ms**（无 GPU 环境） | DCL 301.7 ms / load 497.6 ms / 291 请求 / 0 error |
| 海图预烘 | lagoon 83 / strait 62.7 / abyss 57.3 / vortex 75 / isles 69 ms | 无需长卡顿 |

## 2. 真实 RAF 帧耗（1280×720，abyss 全武器，headless 无 GPU）

| 档位 | 时长/帧数 | fpsAvg | frame p50 / p95 / p99 (ms) | update p50 / p95 / max (ms) | render p50 / p95 / max (ms) | 峰值 particles / rings | 结束档位 |
|---|---|---|---|---|---|---|---|
| high（强制不自动降级） | 10.39s / 36 帧 | 3.5 | 283.3 / 350.1 / 383.2 | 0.7 / 1.2 / 1.3 | 277.1 / 338.5 / 383.2 | 175 / 26 | high，fxTier2，scale1，lowQ=false |
| low（`?tier=low` / 降级档） | 8.21s / 73 帧 | 8.9 | 116.6 / 133.3 / 166.7 | 0.5 / 1.8 / 3.6 | 100.9 / 129.6 / 156.2 | 44 / 20 | low，fxTier0，scale0.62，reduceFx=true，稳定 |

结论：**逻辑 update 仅 0.5–3.6 ms**，长帧几乎全部来自无 GPU 的 Canvas2D 软件光栅；低档相对高档约 2.5× 帧率改善，且真实渲染缩放 0.62、FX 档 0 生效、无异常。游戏自身 `_lowQuality` 自动降级（avg>22ms 且 director.time>5，见 `js/game.js`）保留。截图：`docs/P24/u2/shots/u2_perf_combat_1280x720.png`、`u2_perf_low_1280x720.png`。

## 3. 无 WebGL 回落（`--disable-webgl --disable-webgl2 --disable-3d-apis`）

- 实测 `webgl=false`、`webgl2=false`；canvas 使用 2D 上下文。
- 启动 ready 933.8 ms；35s 节点 44 杀无错；继续到 **完整一局 180.02s、608 杀、9 次升级选择、finished=true**，结算场景真实出图。
- 结算页截图 `docs/P24/u2/shots/u2_nowebgl_result_960x540.png`；画布 `toDataURL` 非空（1280×720，1.96MB base64）；`errors=[]`。无黑屏、无卡死。

## 4. 30 分钟连续运行（等效 1800.2 游戏秒）

口径说明：**10 局 × 180s 游戏内模拟 = 1800.2 游戏秒 / 65,273 步 / 13.6s wall（模拟快进，不是 30 分钟真实 wall-clock）**；无 GPU headless 下真实 30 分钟 wall-clock 未跑，若验收必须 wall-clock 需另补真机/桌面长跑。每局奇数位 `coop`（2 人）、偶数位 `solo`，轮转五图 lagoon/strait/abyss/vortex/isles，含升级选牌、Boss（10/10 局 bossActiveSeen=true，8/10 见二阶段 tide，8/10 击杀 Boss）、重开切局与双人。

- 全部 10 局 `finished=true`，0 JS 错误、0 白屏、0 选牌死锁；击杀 816–1115。
- 堆内存（每局结束后强制 GC 采样）：**14.29 → 23.05 MB**，样本 `[14.29, 20.5, 22.63, 21.36, 23.74, 21.99, 24.16, 22.84, 24.17, 23.05]`，无单调增长/失控。
- 粒子峰值样本最高 particles 152 / rings 53 / ghosts 9 / fish 27 / xpOrbs 120。

## 5. 预算与清理

- `node tools/build-gate.mjs --skip-sim`：PASS（133 文件 / 379 imports / 0 缺失）。
- `node server/package-check.mjs`：PASS；主包 4,179,734 B；新美术全部在分包。
- `node tools/pack-audit.mjs`：PASS（1 条既有 warning：`assets/art/p24/legacy/eventStormEye.png` 未进 `LAZY_SPRITES` 且命中首屏表；该文件由 `images.js` 按需引用，属历史事件图，不影响包体上限，建议 U3 归并清理）。
- 字体/文案/音频/旧皮肤/死代码/单源检查全部 PASS（见 `docs/P24/U2-REPORT.md`）。
- 美术去白底：10 张 Boss + 6 张二/三阶船体原先是不透明白底 PNG（仅外框假透明），已用 `tools/p24/fix_boss_alpha.py` 确定性泛洪抠除并重拍全部 Boss/VFX/UI 截图；复核拼图 `/tmp/boss_fixed_sheet.png`、`/tmp/ship_fixed_sheet.png`。