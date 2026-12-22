# 《怒潮孤帆》P24 U3 最终封版包（版本：v1.0.0-p24u3）

- **封版日期**：2026-12-22（UTC+8）
- **分支**：`deliver/P24-integration`
- **U2 基线**：`e71835830e850536d2ef7080f823b7f3ba79c7dc`（`e718358`）
- **U3 代码 HEAD**：`f89131b6381097dbd382c10c373a6537450e810b`（`f89131b`，唯一运行时改动：`js/images.js` 的 `LAZY_SPRITES` 加入 `eventStormEye`；另 `tools/checks/p20_10_guards.mjs` 切到 Night 三套字体）
- **封版提交**：本轮 U3 证据/报告/探针全部提交后 `deliver/P24-integration` 的最新 HEAD 即最终封版提交（见 `git log -1 --oneline`；本次推送前为 `f89131b` + 本提交）。
- **形态**：抖音小游戏 + Web 预览（`preview.html`），3 分钟一局深海 roguelike；5 海图 / 5 Boss（各两阶段）/ 5 船（各 5 阶）/ 12 主武器 + 12 进化 + 新 2 武器 + 3 新进化 / 4 新遗物 / 7 模式 / 同屏双人。
- **视觉与字体**：方案 B「长夜灯下」全量界面；字体 Night WenKai（标题）/ Night MiSans（正文）/ Cinzel（数字西文），OFL 授权，子集 0 缺字；无旧青绿/金边/羊皮纸/圆角卡片，无 NuChao/宋体。

## 1. 包体与门禁（最终 U3 代码 HEAD 实测）

| 项 | 结果 |
|---|---|
| 主包 | **4,179,751 / 4,194,304 B**，余 **14,553 B**（`server/package-check.mjs` PASS） |
| 分包 | 165 文件 / 8.59 MB |
| `node tools/build-gate.mjs --skip-sim` | PASS（133 文件 / 379 imports） |
| `node tools/pack-audit.mjs` | PASS，全部懒加载=true，0 warning（`eventStormEye` 已关闭） |
| 静态审计 | 音频映射（cue88/引用62）、文本数值 34/0、单一来源、内容单一来源、旧风格 0/旧字体 0/圆团 0/开发文字 0/emoji 0、UI 清洁、死代码、字体 1702 字 0 缺字、P20 守卫 全部 PASS |

## 2. 启动说明（Web 预览 / 本地可玩）

环境：Node 22、Python 3.12、Edge/Chromium + Playwright、ffmpeg（仅复跑录屏探针需要）。

```bash
cd ocean-roguelike
python -m http.server 8125 --bind 127.0.0.1
# 浏览器打开（低配/无 GPU 软件光栅用 tier=low）
# http://127.0.0.1:8125/preview.html
# http://127.0.0.1:8125/preview.html?tier=low
```

- 入口文件：`preview.html`（游戏 bootstrap `js/game.js` → `js/menu.js`/`js/worldmap.js`/`js/hud.js`/`js/levelup.js`/`js/result.js`）。
- 抖音小游戏入口：`game.js` + `game.json` + `project.config.json`（真实 AppID/真机/抖音 IDE 仍缺，见 §5）。
- 本机 Windows 工作副本可用 Edge/Chromium 打开同 URL；本轮封版构建与证据在 Linux 2 核无 GPU headless Chromium 完成。

## 3. 最终交付物清单

| 类别 | 路径 | 说明 |
|---|---|---|
| 报告 | `docs/P24/U3-REPORT.md` | U3 集成/自测/红线/32 项表/门禁/复现步骤 |
| 封版说明 | `docs/P24/FINAL-PACKAGE.md` | 本文件（版本、SHA、启动、清单、限制） |
| 前两轮报告 | `docs/P24/U1-REPORT.md`、`docs/P24/U2-REPORT.md`、`docs/P24/perf-package.md` | U1/U2 完整数据、截图、音频、性能基线 |
| 11 流程 | `docs/P24/u3/flows.json` + `docs/P24/u3/shots/`（63 张） | 5 图/双人/新内容/BossRush/每日/旧档/无尽；0 错 |
| 真实 30min | `docs/P24/u3/soak_wall.json` | 真实 RAF 墙钟 1822.1s，7 局全部 finished，0 错 |
| 成品截图 | `docs/P24/u3/showcase/`（25 张 1280×720） | 5 图/5 Boss/船坞五船/图鉴/升级/结算/目标页/新武器遗物/双人/重开 |
| 展示探针 | `docs/P24/u3/showcase_probe.json`、`showcase_special.json` | 0 console error；图标预热/生效态数据 |
| 实机录屏 | `docs/P24/u3/video/u3_fullrun_30s.mp4`（30.5s / 3.5MB）、`u3_fullrun_60s.mp4`（60.3s / 5.9MB） | 960×540 H.264，CDP 原始帧直编，覆盖菜单→战斗→升级→进化→Boss→结算 |
| 录屏探针 | `docs/P24/u3/record_probe.json` | 每条片 milestone wall/t、帧数、错误数 |
| 新探针 | `tools/p24/u3_flows.py`、`u3_soak_wall.py`、`u3_showcase.py`、`u3_showcase_special.py`、`u3_record.py` | 可复现 §4 命令 |
| 代码改动 | `js/images.js`（+1 lazy id）、`tools/checks/p20_10_guards.mjs`（新字体断言） | 无玩法/数值/美术新增 |
| P24-slice 对照 | `docs/P24/slice/`（U0 30 秒证明包） | 保留，未覆盖 |

## 4. 复现命令

```bash
python -m http.server 8125 --bind 127.0.0.1 &
node tools/build-gate.mjs --skip-sim
node server/package-check.mjs
node tools/pack-audit.mjs
python3 tools/p24/u3_flows.py
python3 tools/p24/u3_showcase.py && python3 tools/p24/u3_showcase_special.py
python3 tools/p24/u3_soak_wall.py
python3 tools/p24/u3_record.py
```

## 5. 已知限制与外部 BLOCKED（如实，不伪造）

1. **5 名真人外部试玩盲测 0/5**：未进行，不计入 P24 完成度。
2. **真实抖音小游戏 AppID / 真机 / 抖音开发者 IDE**：缺失，未做真机打包与提审；CDP/Web 预览可玩，不等于真机通过。
3. **商店/发布/商业宣传片**：P24 明确不做；`docs/P24/u3/video/` 为内部验收原始录屏，不是商店素材。
4. **真人双人组队外部联调**：缺失；本轮验证为同屏双人（coop）本地/自动化 6/6 通关与 F06 实拍。
5. **无 GPU 软件光栅性能**：640×360 软件光栅平均 render 22–61ms/帧，不代表真机帧率/发热；真机性能未验证、不伪造。
6. **录屏时间压缩**：30s/60s 片为了在片长内覆盖完整 180s 流程，主菜单/准备面板为实时点击，战斗由引擎逐帧步进并实时重绘 960×540 画布、CDP 原始帧直编；里程碑 wall 与游戏内 t 全量记录在 `record_probe.json`，无后期补画。
7. **旧扩充武器/船体改造卡面回退符号（P2，前轮遗留）**：6 把旧扩充武器（trawl/depthcharge/whaleoil/cleaver/tether/ricochet）与船体改造卡面沿用波纹回退；不属 12 主武器+12 进化/新 2 武器验收范围，U3 边界禁止新增美术故未造新图，列为 P25 候选。
8. **P25 归墟与舰装**：本轮未派、未做。
9. **抖音小游戏平台限制**：包体门槛按 `server/package-check.mjs`（主包 4,194,304B）本地校验通过；未做抖音后台实际上传校验。

## 6. 32 项最终任务表

P24-01~29 见 `docs/P24/U1-REPORT.md` / `docs/P24/U2-REPORT.md` 与 `docs/P24/U3-REPORT.md §5`；P24-30（全量集成与清理）、P24-31（全内容自测与返修）、P24-32（最终展示包与封版）均在本轮最终 HEAD 复核 **通过**；32 项汇总表见 `docs/P24/U3-REPORT.md §5`。

## 7. 最终判定摘要

- 32 项：全部已合入 `deliver/P24-integration` 且在最终构建可见可玩；详表见 U3-REPORT §5。
- 11 条完整流程（含 5 图各 ≥1 局、双人、新内容、旧档、BossRush、每日、无尽）+ 真实 30 分 22 秒墙钟 7 局：0 控制台错误、0 P0/P1、旧档 9/4→10/5 重载持久化。
- 成品展示：25 张 1280×720（≥16 张硬要求）+ 30s/60s 两条原始实机录屏；画面/字体/音频一致，无旧皮肤/无空框/无后期补画。
