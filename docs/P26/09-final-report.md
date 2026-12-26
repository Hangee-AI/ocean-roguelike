# 09 · P26 全屏整页 UI 最终交付报告

> 代码分支：`deliver/P26-ui` @ `e6dca13dd6c0a9d9e16d4004d89d7d33a241456c`（基线 `deliver/P25-integration` @ `44fffe88`）
> 线上部署：`gh-pages` @ `356ad5f324631099f1d0693c1eb5af15eb2a7442`
> 线上主入口：<https://hangee-ai.github.io/ocean-roguelike/>（跳 `preview.html`）
> 线上直达试玩：<https://hangee-ai.github.io/ocean-roguelike/preview.html>
> G0 独立内测：<https://hangee-ai.github.io/ocean-roguelike/g0/preview.html>（未覆盖主站）

## 1. 结论

P26-01 ~ P26-08 已完成并上线。当前主入口是完整 P25 内容 + P26 整页 UI 的构建；G0 仅保留在 `/g0/` 独立子路径。核心改动：

- 主菜单单一「起锚出海」直接开战，跳过旧备战弹窗与开场，进战斗即见船/敌/炮火。
- 海图、船坞（船型/舰装/改造）、图鉴、手记、备战、航程模式、每日、联机、设置、航海须知全部是整页页面；船坞左侧大船 + 左右箭头轮换，右侧分页签与选项；不再把五条船和一页装备挤在弹窗里。
- 战斗升级三选一改为贴底「潮涌三选一」升级带（`bandTop`：1280×720=558、844×390=238、390×844=544、452×506=293），战场、船与敌群保持可见；选卡阶段 `0.2×` 低速，点选后恢复战斗。
- 暂停、失败/胜利结算均为整页；结算页大分数、评级、统计、构筑、建议与「再次起航/返回标题/修船复活/留下航记」操作。
- 攻击永久去抖屏：`js/camera.js` 的 `addShake/addKick/punch` 与 `setShakeScale(≤0)` 强制为 0，`Game.update` 每帧清零，设置页写明「攻击抖动屏幕 · 已关闭（永久）」。
- 音效切换到 G0 的低频「湿润炮口」炮声与收敛命中/击杀音；`npm run check:audio` PASS。
- 规则文案改为直白功能句（如“向左右两舷同时开炮，攻击船身两侧的敌人。”），升级带和卡面数值单源门禁保持一致。

## 2. P26-01 ~ P26-08 验收表

| 项 | 状态 | 落地与证据 |
|---|---|---|
| P26-01 整页页面栈 | DONE | `assets/art/code/p26ui.js` 页面栈、整页转场、统一页头/内容/底部操作；13 页巡检 5 视口全部 `_errs:[]`、`overflowX:false`、操作目标≥44px |
| P26-02 主菜单直接开打 | DONE | 点 `home-start` 直接 `scene:'game'`，`hud.intro=false`；线上 1280 实机截图 `liveurl_1280x720_battle.png`，点击回归日志 `click_regression_1280x720.log` |
| P26-03 海图整页 | DONE | 六片海/六王节点、区域详情、底部主 CTA；6 图：`lagoon/strait/abyss/vortex/isles/guixu`；五视口 `*_chart.png` |
| P26-04 船坞/舰装/图鉴/手记整页 | DONE | 7 船左右箭头轮换、15 舰装、15 项船坞改造、图鉴 11 类、手记 47 条；滚动命中已按可见区裁剪，不再误触页头/返回；五视口 `*_dock_ship.png`、`*_codex.png`、`liveurl_1280x720_dock_refit.png`、`liveurl_1280x720_journal.png` |
| P26-05 战斗内升级带 | DONE | 四视口升级带真实点击首卡通过（`lv:false,pick:false,scene:'game'`）；升级带截图 `*_upgrade.png`；452×506 特写 `deploy_452x506_upgrade.png`；录屏含升级带段 |
| P26-06 暂停/结算整页 | DONE | 暂停整页、结算整页、再次起航、返回标题全部打通；五视口 `*_pause.png`、`*_result.png`；结算次级按钮全部 44px |
| P26-07 精修与多分辨率 | DONE | 1280×720 / 960×540 / 844×390 / 390×844 / 452×506 五视口 13 页巡检无报错；快照基线 6 屏×3 视口 18 张更新并 PASS；`p26_pages_flow_29s.mp4` 29.0s |
| P26-08 发布与验收 | DONE | `deliver/P26-ui` 已推；`gh-pages` 主入口 P26，`/g0/` 保留 G0；线上 6 项校验全绿；主包 4,187,264 / 4,194,304 B（余 7,040 B） |

## 3. 真实点击与状态回归（1280×720）

脚本：`/tmp` 下真实鼠标回归（已归档日志 `evidence/click_regression_1280x720.log`），逐项结果：

- 海图选 `strait` → 启航进战斗 → 真实暂停 → 菜单回主页：PASS。
- 船坞箭头切船、设为在用、舰装页装备「航迹灯」、改造页遗物不足提示：PASS。
- 图鉴切页签 → 详情 → 滚轮 → 返回 → 主页：PASS。
- 手记筛「巨兽」→ 详情 → 返回：PASS。
- 备战箭头切船 → 确认出航进战斗 → 暂停菜单回主页：PASS。
- 设置：总音量切换、滚轮后点航海须知、返回、主页：PASS（修复了滚轮后隐藏行命中区拦截固定返回按钮）。
- 模式页选「远征 · 三图连航」并确认：PASS（修复 `modeState` 把模式对象当 id 传给 `_modeEntryState` 导致全部模式误判未解锁）。
- 每日页点「挑战今日」直接开局且 `mode='daily_tide'`：PASS（同上根因）。
- 联机页切双人对战 → 快速匹配 toast「联机服务未就绪 · 稍后再试」：PASS。
- 全程 `ERRORS: []`。

## 4. 多视口与页面截图

- 完整巡检汇总：`evidence/pages_5vp_summary.json`（5 视口 × 13 页，全部 `_errs:[]`、`overflowX:false`、`small:[]`）。
- 最终交付截图 40 张，位于 `docs/P26/shots/`：
  - **线上主站 URL 实抓 1280×720**：`liveurl_1280x720_{home,chart,dock_ship,dock_refit,codex,journal,prep,battle,upgrade,pause,result}.png`。
  - **gh-pages 部署树同构建镜像**（线上 CDN 本环境间歇 503，故其余视口从部署树本地静态服务抓取）：`deploy_960x540_*`、`deploy_844x390_*`、`deploy_390x844_*`、`deploy_452x506_*`，覆盖首页、海图、船坞、图鉴、备战、升级带、暂停、结算。
- 录屏：`docs/P26/video/p26_pages_flow_29s.mp4`，1280×720、29.0s、1,581,157 B；内容：主页 → 海图 → 船坞切船 → 图鉴 → 手记 → 备战 → 开战 → 升级带选卡 → 暂停 → 失败结算 → 再次起航。由部署树真实运行帧编码，无补画。

## 5. P25 内容回归

`evidence/p25_content_counts.json`（从部署构建模块运行时读取）：

| 内容 | 数量 | 状态 |
|---|---|---|
| 海域 | 6（lagoon/strait/abyss/vortex/isles/guixu） | 海图整页可达 |
| 船 | 7 | 船坞/备战可达 |
| 舰装 | 15（另有 10 件 P25 遗物计入 29 遗物） | 船坞整页可达 |
| 图鉴 | 22 武器 / 11 被动 / 27 进化 / 16 鱼 / 6 Boss / 25 遗物 / 49 成就（基础+运行时） | 图鉴 11 类整页可达 |
| 契约 | 8 | 海图/模式可见 |
| 模式 | 9（含远征/每日/无尽/挑战/联机） | 模式整页可达；每日与远征实点开局 PASS |
| 手记 | 47 | 手记整页可达 |
| 成就 | 61 | 图鉴/每日摘要可达 |

## 6. 门禁与包体

| 门禁 | 结果 | 证据 |
|---|---|---|
| `npm test`（build-gate --skip-sim / check:text / assets:check / check:fonts / check:p20-guards / check:pack / test:snapshots / self） | PASS | `evidence/npm-test.log` |
| `release-check --skip-sim` | PASS（5 项） | `evidence/release-check-skip-sim.log` |
| `package-check` | PASS · 主包 4,187,264 / 4,194,304 B（余 7,040 B） | `evidence/package-check.log` |
| `pack-audit` | PASS · 分包 234 文件 15.26 MB，`assets/art/code/p26*.js` 动态懒加载 | `evidence/pack-audit.log` |
| `check:audio` | PASS（88 cue / 62 调用点） | `evidence/check-audio.log` |
| 五视口 13 页巡检 | PASS · 65 页 · `_errs:[]` · `small:[]` | `evidence/pages_5vp_summary.json` |
| 线上 `verify-live` 6/6 | PASS · 见 §7 | `evidence/live_verify.json` |

## 7. 线上部署与验证

- `deliver/P26-ui` 已推送：`e6dca13dd6c0a9d9e16d4004d89d7d33a241456c`。
- `gh-pages` 根目录为 P26 完整构建（`preview.html` / `game.js` / `js/` / `assets/`），新增 `index.html` 跳转到 `preview.html`；原 G0 站整树保留到 `/g0/`，其 `game.js` 不含 `p26.js`。
- `evidence/live_verify.json` 6/6 PASS：主 `preview.html`、`game.js`（含 `assets/art/code/p26.js` 动态 import）、`assets/art/code/p26ui.js`、根 `index.html`、`g0/preview.html`、`g0/game.js`。
- 线上 1280×720 实抓流程：加载 → 11 页截图 → 真实点「起锚出海」→ 战斗 → 升级带 → 真实点首卡 → 暂停 → 失败结算，全部通过（见 `docs/P26/shots/liveurl_1280x720_*.png`）。

## 8. 已知问题与口径说明

1. `build-gate` 的模拟器重编译/console 扫描在本环境无 IDE 窗口，按 `--skip-sim` 跳过；语法解析 133 文件、模块图 381 条 import 缺 0 已通过。
2. GitHub Pages CDN 在本环境对高频请求间歇返回 503；主站已用固定边缘 IP 完成 `verify-live` 6/6 与 1280 线上实抓。其余四视口截图与 29s 录屏来自 `gh-pages` 部署树（与 `356ad5f` 完全一致的静态文件）本地服务；上线内容已发布。
3. `p26ui.js` 只接管主菜单/海图/船坞/图鉴/手记/备战/模式/每日/联机/设置/帮助/升级带/暂停/结算；P25 远征营地 `_renderCamp` 仍沿用旧 P25 营地面板（不在本轮 8 个必改页面主流程内），列作后续 P2。
4. 音效只做了静态音频映射检查与无头回放验收，未做真机声学测量（无真机/声学仪器，沿用 P25 口径）。
5. 主包余量 7,040 B；后续任何主包新增字节需先清理或移入分包，禁止把 P26 分包代码搬回主包。