# P27.3 返修收口验收报告

> 日期：2026-12-28
> 源码分支：`deliver/P27.3` @ `1f8f274278c7a5ab24f544b9b29e5a332dd32260`（含 P28-06 修复提交）
> 线上分支：`gh-pages` @ `c7cb8a52677f1ab5f0cb02e33e4332c5f1ee7028`
> 更新：2026-12-28 P28-01 回正最终态（P28-06 代码与部署同步）
> 线上入口：<https://hangee-ai.github.io/ocean-roguelike/>（`?p27=all` 仅用于全解锁验证，不作为正常档证据）

## 0. P28-01 回正结果

- 已从 `deliver/P27 @ d0596ec` 建立并推送 `deliver/P27.3`；该分支包含 P27.3 全部运行时改动，可独立检出/构建。
- `gh-pages` 上原 P27.3 四个提交 `b50d59a`、`eb13d7b`、`e75bad5`、`bfcfb89` 的运行时改动，已全部收进 `deliver/P27.3`（`5afa3a8`、`77b5785`、`016fda4` 等提交）。
- 哈希比对（最终态）：`deliver/P27.3 @ 1f8f274` 与 `gh-pages @ c7cb8a5` 的 `game.js`、`preview.html`、`js/**`、`assets/**` 共 1388 个运行时文件 **0 差异**；部署目录完整运行时清单（含 `index.html`，共 1394 文件）SHA-256 = `8939c57d1e278f3523b6350bb77569c190ad010751fa1237cde1317cbc6afab6`。`gh-pages:index.html` 为 `preview.html` 的单行压缩版。
- 干净页面检查（最终态）：线上 `preview.html` 用全新上下文桌面 1440×900 + 移动 390×844 复验 **7/7 PASS**（桌面第 3 次重试成功、移动第 1 次成功；最终尝试 0 个 ≥400、0 JS/console error；`forgeWarden.png` HTTP 200 / 10737 B）；对部署提交 `c7cb8a5` 的本地精确服务（8126）复验 455 请求 / 0 个 ≥400 / 0 JS error / 0 console error；关键 6 个运行时文件线上抓取与 gh-pages SHA-1 6/6 一致。说明：GitHub Pages 连续新建上下文高并发时曾偶发 envoy 503（不是 404/JS error），最终复验通过，记录见 `docs/P28/evidence/p28_live_verify.json`、`p28_live_hash_check.json`、`p28_clean_page_ghpages.json`。
- 主包：`4,194,158 / 4,194,304 B`（余量 146 B）；分包 302 文件、约 19.50 MB（`npm run check:pack` PASS，`pack-audit` PASS）。

## 1. P27.3-01~05 逐项状态

| 项 | 状态 | 证据 |
|---|---|---|
| P27.3-01 Boss 真正遭遇 | **PASS（无头实测）** | 镜潮海 `mirror_2.json`、`mirror_3_far.json`、`mirror_4_video.json`，熔潮海沟 `ember_2.json`、`ember_3.json`、`ember_5.json`：6/6 局在 140s 左右 Boss 真实 `boss_active`（入口距 439–441px），6/6 进入二阶段并击杀（`bossKilled=true`）；远端局 `mirror_3_far` 开局在距中心约 1436px 处，Boss 仍在 140.01s 上涌并击杀。无“漏战+胜利”组合。 |
| P27.3-02 结算/构筑/提示单源 | **PASS（P27 内容）** | `probe_evolve.json` 5 项检查全 PASS（镜海双映/千镜回刃/万折光河/双镜天穹/熔海裂谷逐一进 `_evolvedCount/_evolveNames`）；`mirror_2_result.png`、`ember_2_result.png` 等结算页显示 P27 进化名与计数；`p273_guards.mjs` PASS。备注：P28 复测发现旧 6 海图 `_pending.cause` 在胜利局仍写 `被风暴吞没`，已转 P28-06 修复。 |
| P27.3-03 第三纯新流派 + 正常档 | **PASS（无头实测）** | 镜潮海纯新流派：`mirror_2.json` 同局进化「镜海双映」+「万折光河」，`mirror_2_result.png`；熔潮海沟「熔海裂谷」：`ember_2.json`；正常档（无 `?p27=all`，`freshContext=true`，经海图进入镜潮海）`unlock_third.json` + `unlock_third_chart.png`/`unlock_third_result.png`，完成整局并击杀镜潮母。 |
| P27.3-04 成品图标与线上资源 | **PASS** | `art_inventory_p273.json`：`assets/art/p27` 56 张 PNG、28 张武器/遗物/进化图标、`forgeWarden.png` 已补齐；`scan_live.json` 线上扫描 64/64 HTTP 200、0 个 404。P28 补显式资源路径表后 `pack-audit` 也 PASS。 |
| P27.3-05 证据/平台口径 | **PARTIAL / 平台项 BLOCKED** | 完整 3 分钟录屏 `mirror_4_video_1280x720.mp4`（201.5s；注：**640×360 低画质升采样，不是原生 720p**）。P27.2-04 真人听音、P27.2-05 真机/正式 AppID/抖音 IDE/外部玩家、P27.2-06 用户本人确认仍 **BLOCKED**，未冒充通过；P28-07 商店截图与 30 秒实机视频见 `docs/P28/STORE-LISTING.md`（仍为可试玩 Demo 物料，不等于平台过审）。 |

## 2. 门禁结果（2026-12-28，本地）

- 语法检查：`node --check` 所有 `js/*.js`、`assets/art/code/*.js` PASS。
- `node tools/build-gate.mjs --skip-sim`：**PASS**（明确注明跳过 sim）。
- `npm run check:pack` / `node server/package-check.mjs`：**PASS**，主包 4,194,158 B（余量 146 B）。
- `node tools/pack-audit.mjs`：**PASS**（已将 `assets/art/p27/*` 作为动态分包素材纳入懒加载校验，并把 P27 PNG 改为显式路径引用；未放宽阈值/未改坏资产）。
- `npm run check:text`：**PASS**（含武器/进化单源检查）。
- `npm run check:audio`：**PASS**（静态 cue 88 个 / 调用点 62 个；7 家族、5 Boss×3 段、5 环境层）。
- `node tools/checks/p273_guards.mjs`：**PASS**。
- 干净页面：线上双视口 7/7 PASS（`docs/P28/evidence/p28_live_verify.json`）；部署提交本地精确服务 455 请求 / 0 个 ≥400 / 0 JS error / 0 console error（`docs/P28/evidence/p28_clean_page_ghpages.json`）。
- 最终门禁日志：`/tmp/p28_final_build.log`、`/tmp/p28_final_pack.log`、`/tmp/p28_final_packaudit.log`、`/tmp/p28_final_text.log`、`/tmp/p28_final_audio.log`、`/tmp/p28_final_p273.log`、`/tmp/p28_final_release.log`。

## 3. 仍未完成 / 不得宣称

- P27.3 未获用户本人正式验收；P27 仍不能宣称通过。
- 真机、正式 AppID、抖音开发者工具、5 名外部玩家、真人听音均未完成；桌面无头环境不能替代这些 PASS。
- 本报告仅收口 P27.3 代码与可自动化验收项，不改变“未过 P28 RC 门禁、不可宣称可发售”的结论。
