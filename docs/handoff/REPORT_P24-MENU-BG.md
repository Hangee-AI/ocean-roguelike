# P24 主菜单暗黑基调恢复 + 轮换动态背景交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P24-integration` @ `ad412e2`
- 工作分支：`deliver/P24-gameplay`（本报告与其证据随后提交；未 force、未推 main / p20 / integration、未删旧资产、未改版本号）
- 日期：2026-12-20
- 环境：Linux / Chrome headless / **无 GPU**（SwiftShader 口径；录屏与 60s 长跑见 §4 口径说明）

## 0. 热文件改动段（先看这里）

| 文件 | 改动段（行号/说明） |
|---|---|
| `js/menubg.js` | ① L4-14：接入 `js/menubgmanifest.js` 清单；② L115-166 `MenuBackdrop` 构造：manifest/轮换时钟/场景缓存/debugState；③ L170-217 `resize/setTier/setPaused/setManifest`；④ L219-383 时钟、reduced-motion、图片加载与 ≤2 张缓存淘汰、轮换计划 `_scenePlan`；⑤ L386-415 `_updateDebug`；⑥ L791-1224 主题 A 改为轮换背景渲染（`_drawRotating` / `_drawSceneContent` / `_drawFlatSceneImage` / 分层 `_drawLayeredScene` / 雾 `_drawFog` / 近景 `_drawNear` / 灯火 `_drawLamps`），并保留 `_drawKeyartA` 兜底；⑦ L1250-1305 暗角/整体墨青压暗。主题 B/C 原逻辑未动。 |
| `js/menu.js` | L178-180：先赋 `this.settings`，再把 `settings` 传给 `new MenuBackdrop(...)`（仅此 3 行，菜单布局/按钮/配色/文案未改）。 |
| `js/game.js` | L448 / L456：`platform.onHide/onShow` 同步 `menu.bg.setPaused(true/false)`；L545 / L548：`visibilitychange` 同步暂停/恢复。未改战斗/循环逻辑。 |
| `js/menubgmanifest.js`（新增） | 31 行，运行时轮换背景清单（4 场景 + 10s/1.8s + hi/lo 两档路径 + 灯火/光束/构图焦点）。 |
| `assets/art/p24/bg/*.webp`（新增） | 视觉线已生成的 4 张暗黑海面图（`bg_menu / bg_lagoon / bg_combat / bg_result`，源于 `deliver/P24-visual` 的 `docs/P24/runtime-pack/backgrounds/`），并生成 960×540 低档版 4 张；放在 `assets/art/` 分包内，主包体积不增；未删/未覆盖任何旧资产。 |
| `tools/p24/sync_menu_bg.mjs`（新增） | 美术线 `docs/P24/bg/manifest.json` 交付后的同步脚本（复制 `docs/P24/bg/<scene-id>/` 分层素材 → `assets/art/p24/bg/`，重写 `js/menubgmanifest.js`）；当前未交付时直接 skip 不中断。 |
| `tools/p24/menu_bg_evidence.py`（新增） | 三视口实机截图、30s 录屏、低端/减动效/切后台验证、60s 内存与帧耗时、层位移与轮换间隔采样。 |
| `tools/ui_snapshots/baseline/menu_*.png` | 仅 3 张 menu 基线因主菜单背景有意更换而更新；其余 15 张未动。 |

## 1. 定位：主菜单背景由谁决定，「暗黑系被换走」的真正原因

### 1.1 基线运行时的真实链路

- `js/images.js:315`：主视觉只加载 `keyart`（高/中档 `assets/keyart.jpg` 1600×720，低档 `assets/keyart_1024.jpg`）。
- `js/menu.js:178-179`：`new MenuBackdrop(images, null, { tier })`；`js/menubg.js:22-24 / theme.js:88` 默认主题 `A`。
- `js/menubg.js` 的 `_drawA → _keyart()`：画 `assets/keyart.jpg`（暗黑海面 + 老木帆船 + 暖橙船灯 + 骨白标题文字 + 墨青面板/琥珀主按钮），叠加月光束、浪线、鱼群、雨丝、左侧墨青 scrim 和暗角。
- 基线实测截图（已提交在仓库）：`docs/review/p24/evidence/views/P24-04_0.5.0_99024a0_menu_1280x720.png`，即当前暗黑主菜单。

### 1.2 用户截图与 P24 视觉线交付的关系（不猜，查 git 与文档）

- 用户给的「现状截图」在版式、米白纸质题签、右侧目标/船型卡、右上角「本机最佳 9910 / 遗物 128」、页脚「12+ 适龄提示」上，与 **P24 视觉线高保真设计稿 `docs/P24/screens/main-menu-1280x720.png`（以及 `docs/P24/benchmarks/01-main-menu-1280x720.png`）一致**；该稿使用的是 `docs/P24/assets/backgrounds/bg_menu.png`（海兽图）+ 米白纸质题签，不是运行时画面。
- `origin/deliver/P24-visual` 的 `docs/P24/integration-guide.md` 开头明确写：「**本包只出图与规范，未改游戏代码**。`js/**`、`assets/**`、`project.config.json`、版本号均未改动；所有新资产放在 `docs/P24/` 下，不进入打包白名单。」
- `git diff --stat 93987f2 origin/deliver/P24-visual -- js assets` 为空；视觉线两个提交（`e0087bc`、`5c328bc`）只新增/修改 `docs/P24/**`。
- 全部分支（含 `deliver/P24-visual` @ `5c328bc`）均 **不存在** `docs/P24/bg/manifest.json`，也没有 `docs/P24/bg/<scene-id>/`；`deliver/P24-visual` 只有 `docs/P24/runtime-pack/backgrounds/` 下 5 张 1280×720 平铺 WebP（menu/lagoon/combat/result/upgrade）。
- 结论：**「暗黑系被换走」来自 P24 视觉线的高保真设计稿/风格标杆（纸面题签 + 换背景），而非已合入运行时的代码；`deliver/P24-integration` 运行时代码并未被视觉线改过。** 本任务因此明确不采用设计稿的浅色纸面题签/浅色面板，只把视觉线已生成的暗黑海面图作为轮换素材接进现有暗黑主菜单。

## 2. 恢复/保持暗黑基调

- 未引入任何浅色纸面面板/题签：标题仍为骨白题字 + 朱印，面板/按钮/文字层级沿用 `theme.js` 的墨青底 + 琥珀主按钮 + 骨白文字，未改 `js/menu.js` 任何绘制样式。
- 新增背景统一叠加深海墨青压暗层：`_buildScrim`（L1250-1305）整体 `inkWash 0.18` + 顶部 `0.34` + 左侧 `0.62→0.12` + 底部 `0.34` + 径向暗角 `0.60`，保证 4 张生成图的亮部（月光/礁心/海面）不会把画面提亮成浅色。
- 暖灯火：每个场景配置灯位（帆船灯/环礁船灯/礁心/归帆船灯），用 `C.brassHi/C.brass` 加色径向呼吸光（L1060-1128），并保留 `bg_menu` 灯塔的缓摆光束。
- 雾流动：按 `h/720` 缩放的中速墨青雾带（`C.waveHi/C.wave` 软渐变，无硬边/无扁平剪影），不使用 P20 扁平纸面/纯色几何块；近景只保留细浪线与泡沫点，不引入 P20 剪影。

## 3. 轮换背景实现

- 运行时清单 `js/menubgmanifest.js`：4 张暗黑海面图（`menu / lagoon / combat / result`），每张 hi（1280×720）与 lo（960×540）两档；`rotation = { hold: 10s, fade: 1.8s }`，整周期 40s；3–4 张要求满足。
- 交叉淡入：`_scenePlan()` 按 `clock` 计算 `from/to/fadeAlpha`（smoothstep）；边界前 2s 预取下一张，淡入期间最多同时 2 张。
- 单张内分层视差：
  - 远层：整图 cover 缩放（1.065±0.015）+ 低频正弦平移（`w*1.35%` / `h*0.95%` 幅度，约 `0.16/0.12 rad/s`，期号随场景错开）。
  - 中层：雾带横向流动 `14px/s × (h/720)`（两层带 `1× / 1.55×` 速度）。
  - 近层：浪线相位 + 泡沫点 `34px/s × (h/720)` 横向漂移。
  - 灯火呼吸：`0.74±0.26` 强度 + `±8%` 半径脉动；灯塔光束 ±0.10rad 缓摆。
- 分层 manifest 预留：`setManifest()` / `globalThis.__P24_MENU_BG_MANIFEST__` 支持 `best/hi/lo` 与 `layers:[{src|hi|lo, depth, fog, light, x,y,w,h}]`；`tools/p24/sync_menu_bg.mjs` 在 `docs/P24/bg/manifest.json` 到位后自动复制素材并重写 `js/menubgmanifest.js`（当前运行输出 `[skip] ... 尚未交付；保留现有 4 张视觉线生成图`）。
- 兜底：所有场景图均未就绪或加载失败时，自动走原 `keyart` 单图缓推 `_drawKeyartA()`，不会黑屏/占位图；不因素材缺失停摆。

## 4. 降级与资源边界（实测）

| 条件 | 行为 | 实测（`docs/review/p24/menu-bg/evidence.json`） |
|---|---|---|
| 高/中档 | 轮换 + 视差 + 雾 + 灯火 | t=4 基准：far `dx=14.45 dy=4.04 zoom=1.0728`；mid `14px/s`；near `34px/s`；breath `0.859` |
| 低端档 `tier=low` | 只轮换不做视差；载入 960×540 低档图 | t=4：`parallax=false`，far/mid/near 位移全 0，`img=960×540 bg_menu_960.webp`；t=11 `transitioning=true fadeAlpha=0.583` |
| `prefers-reduced-motion: reduce`（同时尊重设置里 reduceMotion） | 直接静态首图，不轮换/无动效 | t=4/11/22 场景恒为 `menu`，far `0,0`，mid/near 全 0，常驻 1 张 |
| 切后台 `tt.onHide` / `visibilitychange` | `bg.setPaused(true)` 冻结时钟；回前台恢复 | 隐藏前 clock=4；隐藏期间把原始 t 推到 9 仍 clock=4、paused=true；恢复后 t=9.1 → clock=9.1 |
| 内存常驻 | 仅保留当前 + 预取/过渡下一张，其余 `src=''` 释放 | 60s 采样 `residentImagesMax=2`、`residentScenesMax=2`；录屏采样最大 2 |

## 5. 验收证据（`docs/review/p24/menu-bg/`）

### 5.1 三视口实机截图（无 GPU headless，真实 `preview.html`）

- `docs/review/p24/menu-bg/menu_1920x1080.png`（1920×1080）
- `docs/review/p24/menu-bg/menu_1280x720.png`（1280×720）
- `docs/review/p24/menu-bg/menu_844x390.png`（844×390）
- 另：`ui_snapshots` 的 390×844 竖屏基线图已同步更新并通过（见 5.4）；三档截图控制台 0 错误。

### 5.2 30 秒录屏（必须项）

- 文件：`docs/review/p24/menu-bg/menu_bg_30s_1280x720.mp4`
- `ffprobe`：1280×720 / 30fps / 923 帧 / **30.77s** / 3.36MB（连续单次 Playwright 录制，仅转码，无剪辑/无拼接）。
- 内容：启动预热约 8.37s 后进入主菜单动画 21.5s；录屏内可见 `menu → lagoon`（t=10.21s）、`lagoon → combat`（t=20.01s）两次交叉淡入，以及同场景内远/中/近层位移与雾/灯火呼吸。
- 成片抽帧核对（按预热偏移换算到动画时间）：
  - 同场景 t=2 vs t=8：`mean_abs=4.42`（视差/雾/灯火运动）
  - 跨场景 t=8（menu）vs t=12（lagoon）：`mean_abs=14.592`
  - 同场景 t=12 vs t=16（lagoon）：`mean_abs=3.395`
  - 跨场景 t=16（lagoon）vs t=20（combat 淡入起点）：`mean_abs=4.798`
- 录制期间 rAF 帧数 1279、`maxDt=28.3ms`（`long33=0, long50=0`）。

### 5.3 轮换间隔与每层位移实测

- 配置：`hold=10s`，`fade=1.8s`，4 张整周期 40s。
- 录屏采样到的场景切换：`t=0 menu → t=10.21 lagoon → t=20.01 combat`，间隔实测 **10.21s / 9.80s**（采样 250ms 粒度；设计间隔 10s，淡入 1.8s）。
- 同场景内分层位移（1280×720，取同场景最早/最晚非过渡样本）：
  - 场景 `menu`（dt=7.91s）：远层 `dx +5.26px / dy -5.78px`（正弦幅度约 ±17.28px / ±6.84px，最大速度约 2.8px/s）；中层雾 `travel 110.83px`（**14.0px/s**）；近层 `travel 269.15px`（**34.0px/s**）；灯火呼吸 `0.697 → 0.493`。
  - 场景 `lagoon`（dt=7.70s）：远层 `dx -1.78px / dy +6.08px`；中层雾 `travel 107.80px`（**14.0px/s**）；近层 `travel 261.81px`（**34.0px/s**）；灯火呼吸 `0.988 → 0.859`。
  - 1920×1080 按 `h/720` 放大：中速 `21px/s`、近层 `51px/s`；844×390：中速 `7.6px/s`、近层 `18.4px/s`。
- 结论：远慢（≤2.8px/s，幅度约 ±17px）＜中速（14px/s）＜近快（34px/s）。

### 5.4 门禁（最终树）

| 门禁 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（131 文件 / 374 本地 import 缺失 0） | `docs/review/p24/menu-bg/gates/build-gate.txt` |
| `npm run check:text` | PASS（全部通过） | `docs/review/p24/menu-bg/gates/check-text.txt` |
| `npm run check:pack` | PASS（主包 3.92MB / 228 文件，分包 `assets/art` 1.99MB / 100 文件） | `docs/review/p24/menu-bg/gates/check-pack.txt` |
| `ui_snapshots` | PASS 18/18（6 屏 × 3 视口；menu×3 基线有意更新，其余 15 张像素差 0/在阈值内） | 本次运行输出；基线已写入 `tools/ui_snapshots/baseline/` |
| `test:regress --quick` | PASS **680 / 0** | `docs/review/p24/menu-bg/gates/regress-quick.txt` |
| `check_old_style` / `check_ui_clean` | PASS（UI 范围旧色 0 / 英文开发痕迹 0） | `docs/review/p24/menu-bg/gates/check-old-style.txt`、`check-ui-clean.txt` |
| 控制台错误 | **0**（三视口截图、录屏、模式验证、60s 长跑全部 `errors=[]`） | `docs/review/p24/menu-bg/evidence.json` |

### 5.5 主菜单 60 秒长跑（无 GPU 口径）

- 文件：`docs/review/p24/menu-bg/soak_60s.json`
- 口径：Linux / Chrome headless / **无 GPU**；主菜单全屏背景不透明，跳过被其完全遮挡的海面渲染，只跑真实 `Game.render → menu.render` 路径；内存为 `performance.memory.usedJSHeapSize`（同机相对数据）。
- 结果：60.06s / 3589 帧 / **59.8fps 平均**（p50 16.7ms、p95 17.1ms、p99 20.6ms、max 30.1ms、>33ms 0 帧、>50ms 0 帧）；`usedJSHeapSize` 14.62MB → 9.64MB（delta -4.98MB，无增长趋势）；常驻整图最大 **2 张**；60s 内 4 个场景全部轮换经过。

## 6. 残余与说明

1. **`docs/P24/bg/manifest.json` 仍未交付**（全分支不存在）；本次已按用户允许的降级方式使用视觉线已生成的 4 张暗黑海面图做轮换，并保留分层 manifest 接入路径与 `tools/p24/sync_menu_bg.mjs`。交付分层素材后运行该脚本即可切到真正的多图层素材，无需改 `js/menubg.js`。
2. **录屏时长 30.77s**：含约 8.37s 启动预热（headless 无 GPU 烘焙）+ 21.5s 菜单动画（覆盖 t=10 / t=20 两次轮换）。未做剪辑。
3. **无 GPU 口径**：截图为真实 `preview.html` Canvas 2D 渲染；录屏/60s 长跑在 headless 无 GPU 下跳过被主菜单全屏背景遮挡的海面渲染，不代表真机 GPU 帧率；真机性能需另行验证。
4. 低端档保留静态灯火叠加光晕（不随时间变化），不产生视差/雾/近景位移；如需极致省电可后续再关闭。
5. 未改版本号（仍 `0.5.0`）；未删旧资产（`assets/keyart*.jpg` 与旧 `assets/art/p20/**` 全部保留并作为兜底）。
