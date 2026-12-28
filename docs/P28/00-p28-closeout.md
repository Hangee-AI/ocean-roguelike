# 《怒潮孤帆》P28 发售候选收口报告

> 日期：2026-12-28
> 源码分支：`deliver/P27.3` @ `1f8f274278c7a5ab24f544b9b29e5a332dd32260`（已 push）
> 部署分支：`gh-pages` @ `c7cb8a52677f1ab5f0cb02e33e4332c5f1ee7028`（已 push）
> 运行时清单：1394 文件（`game.js`、`preview.html`、`index.html`、`js/**`、`assets/**`）SHA-256 = `8939c57d1e278f3523b6350bb77569c190ad010751fa1237cde1317cbc6afab6`
> 主包：`4,194,158 / 4,194,304 B`（余量 **146 B**）；分包 302 文件 19.50 MB
> 结论：**P0/P1 已清零（自动化/代码层），但 P28-08 RC 门禁 BLOCKED，不可宣称 RC 或可发售。**

## 1. 逐项状态

| 项 | 状态 | 说明 / 证据 |
|---|---|---|
| P28-01 源码分支与 P27.3 报告回正 | **PASS（自动化）** | `deliver/P27.3 @ 1f8f274` 已含 P27.3 四个提交改动与 P28-06 修复；`gh-pages @ c7cb8a5` 与源码 `game.js`/`preview.html`/`js/**`/`assets/**` 共 1388 文件 0 差异；`docs/P27/05-p273-closeout.md` 已更新到最终 SHA/门禁；线上双视口干净页 7/7 PASS（`p28_live_verify.json`）；线上 `forgeWarden.png` 200/10737 B；关键 6 文件线上 SHA-1 与 gh-pages 6/6 一致。 |
| P28-02 无 `p27=all` 正常档首小时 | **PASS（自动化）** | 全新上下文/全新存档（`freshContext=true`，无 `?p27=all`）：首页→起锚出海→首局→升级→结算→船坞改造/舰装→海图/备战换武器→下一张图。点击到进战斗 **0.23s**（≤10s），首次三选一 **8.85s**（≤25s），首局 wall **183.71s（约 3.06 分）**；首局胜、Boss 珊瑚礁母 `bossKill`、score 11980、Lv10、748 杀、`evoNames=[裂浪重炮,镜海双映]`、archive `runs=1,wins=1,bossKills=1,ach=9`；船坞改造 hull **818→788** toast「强化成功」；舰装装备 `trailLantern` toast「已装备 · 航迹灯」；初始武器池 28/28、真实点击切 `ballista` 成功且锁定保护不越权；正常档 07 镜潮海/08 熔潮海沟 0.30/0.31s 进入且初见卡标题正确（`p28_02_normal_full.json`、`p28_02_normal_reach_07_08.json`、`p28_normal_*.png`）。 |
| P28-03 全量整局 QA | **PASS（代码层/自动化）** | 8/8 图真实整局、8/8 Boss 真实入场且击杀；9/9 模式入口可用；9/9 船船坞→局内俯视图一致；初始武器可选/锁定保护通过；结算原因单源；0 P0/P1。详见 `docs/P28/QA-MATRIX.md`、`docs/P28/EXCEPTIONS.md`。 |
| P28-04 真机/安装包/触控 | **BLOCKED** | 无真实 AppID、无抖音开发者工具可用实例、无真机；未生成安装包；未做真机启动/触控/安全区/前后台/音频/发热/性能；桌面无头不替代真机 PASS。 |
| P28-05 真人听音 + 5 名外部玩家 | **BLOCKED** | 未完成耳机/外放真人听音记录；未组织 5 名未看过本游戏的外部新玩家正常档试玩；无逐人记录；不伪造数据。 |
| P28-06 观察到的问题修复 | **PASS（已修并回归）** | 修复 5 类观察缺陷：超时假通关、旧海图胜利原因错误、07/08 错误初见卡、4 艘船局内俯视图错/未挂、海图启航强制单人模式；每项复现/根因/修复/回归见 `docs/P28/EXCEPTIONS.md` 第 2 节；提交 `1f8f274`。 |
| P28-07 发售物料与清单 | **PARTIAL（自动物料已出，正式平台规格待补）** | 用部署构建 `c7cb8a5` 实机重截：横屏 6 张 1280×720、竖屏 3 张 390×844、512 图标候选（实机裁切）、30 秒实机剪辑 1280×720（镜潮海开局/升级带 + 镜潮母 Boss 登场 + 熔潮海沟战斗；非连续单局、无音轨）；文案/标签/版本/更新说明/隐私/年龄/健康提示/图标与商店图清单见 `docs/P28/STORE-LISTING.md`。未伪造 AI 图/效果图；仍标“可试玩版 Demo”，不是正式版；平台各尺寸图标/宣传长图/正式隐私政策链接/版号备案待补。 |
| P28-08 RC 门禁 | **BLOCKED** | P28-04、P28-05、用户本人试玩确认未完成；P28-07 正式商店规格物料未齐；不得宣称 RC/可发售，不开启 P29 新内容。 |

## 2. P28-02 时间表（正常档，全新存档）

| 事件 | 实测 | 备注 |
|---|---:|---|
| 首页点击「起锚出海」→ 实际战斗 | 0.23s | ≤10s 要求通过 |
| 首次升级三选一 | 8.85s | ≤25s 要求通过；不遮战场（`p28_normal_02_first_upgrade.png`） |
| 首局结算（wall） | 183.71s | 约 3.06 分，≤60 分钟要求通过 |
| 首局结算结果 | win=true / bossKill | 珊瑚礁母，cause「击退终局海兽『珊瑚礁母』，满载归港。」 |
| 第一项改造 | 结算后立即 | 船坞 hull 818→788，toast「强化成功」（`p28_normal_07_dock_upgrade.png`） |
| 第一项舰装 | 同上 | trailLantern 已装备（`p28_normal_08_dock_refit.png`） |
| 下一张图目标/条件 | 海图/备战可见 | 海图 8 节点与下一目标提示（`p28_normal_09_chart_after.png`、`p28_normal_09b_chart_next.png`）；正常档 07/08 直接可进（`p28_normal_reach_mirror.png`、`p28_normal_reach_ember.png`） |

- 说明：`p28_02_normal_full.json` 的 `worldAfter.lagoon` 未标 cleared，是因为该局从首页「起锚出海」走 `home-start` 单局、不走世界结算；用 chart-go 进入后 `bossKilled` 探针确认结算当下 `worldSave.region('lagoon')={state:'surveyed',progress:3,cleared:true,boss:true,firstClear:true,clears:1}`，点返回标题后保持 cleared。`localStorage` 值经 `writeStored` 二次 JSON 序列化，直接 `JSON.parse(...).regions` 为空是脚本解析问题，不是存档丢失。
- 正常档 `weaponPoolFresh 28/28` 为游戏设计“初始武器全开放可选”；锁定守护为测试用非法/锁定状态，当前正常池无锁定项。

## 3. 门禁与构建（2026-12-28 最终态）

| 检查 | 结果 |
|---|---|
| `node --check`（5 个修改运行时文件） | PASS |
| `node tools/build-gate.mjs --skip-sim` | PASS（注明跳过 sim 编译/console 扫描） |
| `npm run check:pack` | PASS：主包 4,194,158 / 4,194,304 B（余 146 B）；分包 302 文件 19.50 MB |
| `node tools/pack-audit.mjs` | PASS：未用素材 0、violations 0（`≤3.2MB=false` 为既有提示） |
| `npm run check:text` | PASS |
| `npm run check:audio` | PASS：88 静态 cue / 62 调用点 / 7 家族 / 5 Boss×3 段 / 5 环境层 |
| `node tools/checks/p273_guards.mjs` | PASS（含 P27_PNG 显式路径） |
| `npm run release:check:ci` | PASS（5 项，`--skip-sim`） |
| 线上复验 `verify-live` | **7/7 PASS**（全新上下文桌面 1440×900 + 移动 390×844；桌面第 3 次尝试成功、移动第 1 次成功；最终尝试 0 个 ≥400、0 JS/console error；`p28_live_verify.json`） |
| 部署提交本地精确干净页（8126） | PASS：455 请求 / 0 个 ≥400 / 0 JS error / 0 console error；`forgeWarden.png` 200/10737 B（`p28_clean_page_ghpages.json`） |
| 线上哈希核对 | 6/6 文件与 `gh-pages c7cb8a5` SHA-1 一致（`p28_live_hash_check.json`） |

门禁日志：`/tmp/p28_final_build.log`、`/tmp/p28_final_pack.log`、`/tmp/p28_final_packaudit.log`、`/tmp/p28_final_text.log`、`/tmp/p28_final_audio.log`、`/tmp/p28_final_p273.log`、`/tmp/p28_final_release.log`。
线上曾遇 GitHub Pages 连续新建上下文高并发时偶发 envoy 503（非 404/JS error）；最终重试复验通过，保留 P2 记录。

## 4. 未完成 / BLOCKED 与后续

1. **P28-04 BLOCKED**：真实 AppID、抖音开发者工具、真机、安装包、触控/横竖屏/安全区/前后台/音频输出/发热耗电/崩溃、真机性能数据。
2. **P28-05 BLOCKED**：至少 1 名测试者耳机+外放听音记录；5 名外部新玩家正常档试玩逐人记录；不能以内部人员或映射检查替代。
3. **用户本人试玩确认 BLOCKED**：需用户本人实际试玩后确认。
4. **P28-07 尾部**：平台各尺寸图标/宣传长图、正式隐私政策链接、备案/版号等正式上架材料待补齐；当前物料只支持“可试玩 Demo”。
5. **P2 技术债**：主包余量 146 B；旧 `meta.shipId()` 兼容 mark、旧 `evoList` 漏项、历史缺陷对照截图、GitHub Pages 偶发 503；详见 `docs/P28/EXCEPTIONS.md`。

## 5. 证据路径索引

- 验收矩阵：`docs/P28/QA-MATRIX.md`
- 异常/P2/BLOCKED：`docs/P28/EXCEPTIONS.md`
- 商店物料：`docs/P28/STORE-LISTING.md`
- 截图：`docs/P28/shots/`（`store_*`、`p28_normal_*`、`p28_map_*`、`p28_ship_*`、`p28_mode_*`、`live_home_*`）
- 视频：`docs/P28/video/store_30s_gameplay_1280x720.mp4`
- 运行证据：`docs/P28/evidence/`（`p28_02_normal_full.json`、`p28_02_normal_reach_07_08.json`、`p28_timeout_rule_probe.json`、`p28_map_*.json`、`p28_ships_modes_weapons.json`、`p28_mode_pause_fix.json`、`p28_live_verify.json`、`p28_live_hash_check.json`、`p28_clean_page_ghpages.json`、`p28_abyss_storm_loss.json`、`p28_vortex_fisher_death.json`）
- P27.3 报告：`docs/P27/05-p273-closeout.md`
- P27.3 既有证据/截图已随本轮归档：`docs/P27/evidence/p273/`、`docs/P27/shots/p273/`