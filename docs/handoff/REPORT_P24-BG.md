# P24 暗黑海面主背景分层与动效 · 交付报告（P24-BG）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P24-integration` @ `ad412e2`（已 fetch 核对）
- 工作分支：`deliver/P24-visual`（在既有 `5c328bc` 基础上续）
- 日期：2026-12-20
- 边界：**只出素材与规范**。未改 `js/**`、`assets/**`、`project.config.json`、版本号；未把 `docs/marketing` 或 `docs/P24/bg` 放进打包白名单；未 force、未推 `main` / `p20` / `integration`；未删旧资产。

---

## 0. 先判现状：截图哪里脱离了暗黑系、背景为什么被换掉

### 0.1 截图是什么

用户截图（`493×322`，含外框）与 `docs/P24/screens/main-menu-1280x720.png`、`docs/P24/benchmarks/01-main-menu-1280x720.png` 是同一版式与同一背景。它由 P24 视觉线的高保真页 `docs/P24/src/app.html` 渲染：

- 背景：`docs/P24/src/app.js:125` 写死 `<img class="bg" src="${A}/backgrounds/bg_menu.png">`（`A = '../assets'`，见 `docs/P24/src/app.js:1`，即 `docs/P24/assets/backgrounds/bg_menu.png`）。
- 前景层：`docs/P24/src/app.js:126-128` 的 `.scrim / .grain / .fog`。
- 封面题签：`docs/P24/src/app.js:141-146` 的 `.title-plaque.bone-plaque`。

### 0.2 背景为什么换掉了

**结论：把一张非暗黑的亮青月夜图（带巨型海怪）当成了主菜单主视觉。**

| 项 | 证据（文件 / 行） | 事实 |
|---|---|---|
| 新背景来源 | `docs/P24/src/raw_bg_menu.jpg`（2560×1440） | 亮青月夜 + 巨型海怪（Kraken）+ 大块高明度帆 |
| 裁切 / 调色 | `docs/P24/tools/prep_assets.py:56` `crop_bg('raw_bg_menu.jpg', bg('bg_menu.png'), sat=0.90, bright=0.92, warm=0.3)` | 只轻微降饱和/降亮，仍是亮青；输出 `docs/P24/assets/backgrounds/bg_menu.png` |
| 页面加载 | `docs/P24/src/app.js:125` | 主菜单直接使用 `backgrounds/bg_menu.png` |
| 运行时压缩包 | `docs/P24/tools/build_runtime_pack.py:22`、`docs/P24/runtime-pack/manifest.json:361` | `backgrounds/bg_menu.webp` 同样由该图生成 |
| 基线暗海图 | `assets/keyart.jpg`；`docs/screenshots/world-00-menu-entry-1280x720.png` | P22Q-INT 的暗黑基准：深海墨青、老木船、暖灯、灯塔 |
| 游戏运行时现状 | `js/images.js:315` 仍加载 `assets/keyart.jpg`；`js/menubg.js:446` `_drawA` 取 `images.get('keyart')`；`js/menubg.js:529-552` `_keyart` 仅有轻微缩放/平移 | 运行时与 P24 视觉稿是两套背景口径；P24 视觉稿用 `raw_bg_menu` 替换了 `keyart` |

亮度实测（同一算法，320×180 缩略后取 Rec.709 亮度）：

| 图 | 平均 RGB | 平均亮度 | 暗部亮度<0.15 占比 | 亮部>0.60 占比 |
|---|---|---:|---:|---:|
| 基线 `assets/keyart.jpg` | (19.4, 28.5, 28.4) | **0.104** | **74.9%** | 0.2% |
| `docs/P24/src/raw_bg_menu.jpg` | (41.7, 75.2, 82.6) | **0.269** | 18.9% | 3.4% |
| `docs/P24/assets/backgrounds/bg_menu.png` | (43.7, 73.6, 76.4) | **0.264** | **15.8%** | 3.3% |

对照 `docs/P24/art-bible-v2.md`：§1 唯一画风口径是「暗黑海面 + 老英雄船 + 暖灯火 + 骨白题签」；§2.1 要求深海墨青占 60–68% 压住画面；§4 要求冷月光做主光、船尾暖灯做焦点。`bg_menu.png` 把 60% 以上的暗部压成了亮青（暗部仅 15.8%），巨型海怪抢走了「老英雄船」主体，暖灯只剩船尾极小一点——这是**换图**，不是调色微偏。

### 0.3 封面哪里脱离了暗黑系

**结论：色板跑偏 + 亮面成块叠加在亮青背景上，不是单点色差。**

| 项 | 证据（文件 / 行） | 事实 |
|---|---|---|
| 题签纸面 | `docs/P24/src/p24.css:183-214` `.bone-plaque`：`#F5EDDC 0% → #E9DEC6 46% → #D5C8AD 100%` | 亮骨白大块纸面 |
| 题签尺寸 | `docs/P24/src/p24.css:465-481` `.title-plaque` `width: 486px`、`padding: 26px 30px 22px 32px` | 1280 宽下约 486×170，占全屏 ≈10% 的亮面 |
| 主按钮 | `docs/P24/src/p24.css:240-258` `.btn-primary` 实心金黄渐变 `#E2B04F → #D9A441 → #B9852D` | 琥珀从「点」变成 308×56 的实心面 |
| 船型卡缩略 | `docs/P24/src/p24.css:519-527` `.ship-thumb`；`docs/P24/assets/ships/ship_sail_tier2.png` 平均亮度 0.252 | 右侧再补一块亮青图 |
| 圣经约束 | `docs/P24/art-bible-v2.md:52-67`（ink 60–68%、bone 18–25%、amber ≤10% 且为「点」、朱红 ≤5%）；`:103` 禁止高饱和大色块 | 截图里骨白题签 + 金色按钮 + 亮青背景各占一大块 |

整屏实测（用户截图对应版式 `docs/P24/screens/main-menu-1280x720.png` vs 基线）：

| 指标 | P22Q-INT 基线菜单位图（`docs/screenshots/world-00-menu-entry-1280x720.png`） | 现状截图（P24 主菜单） | 判定 |
|---|---:|---:|---|
| 平均亮度 | 0.152 | **0.257** | 抬亮 69% |
| 暗部 <0.15 占比 | 58.0% | **35.8%** | 暗部被吃掉 22 个百分点 |
| 亮部 >0.60 占比 | 0.4% | **10.5%** | 亮面从「点」变成「块」 |

### 0.4 诊断结论（指到文件）

1. **背景被换**：`docs/P24/src/raw_bg_menu.jpg` → `docs/P24/assets/backgrounds/bg_menu.png`（`docs/P24/tools/prep_assets.py:56`）→ `docs/P24/src/app.js:125`，替换了基线 `assets/keyart.jpg`（`js/images.js:315`、`js/menubg.js:446`）。新图自带宽青月夜与巨型海怪，暗部仅 15.8%。
2. **封面脱离暗黑**：`docs/P24/src/p24.css:183-214` `.bone-plaque` 与 `:240-258` `.btn-primary`、`:519-527` `.ship-thumb` 把骨白/琥珀做成大亮面；叠在亮青背景上，整屏亮部 10.5%、暗部仅 35.8%。
3. **动效缺失**：运行时 `js/menubg.js:529-552` 只对单张 `keyart` 做轻微缩放/平移，没有轮换、分层视差与独立灯火层；P24 视觉稿是静态单图 `bg_menu.png`。

**修复方向**：按用户要求做「轮换 + 用上已生成的美术图 + 动起来」，同时把主视觉压回暗黑墨青——即本包 4 张暗黑海面分层背景 + 动效规格。

---

## 1. 逐项对照说明（截图 vs P24-01 圣经 vs 本轮素材）

| 项目 | 截图现状 | P24-01 圣经要求 | 本轮交付（`docs/P24/bg/**`） |
|---|---|---|---|
| 背景主视觉 | `bg_menu.png`：亮青月夜 + 巨型海怪，平均亮度 0.264 | 深海墨青底、大面积暗部压住画面（`art-bible-v2.md:33,52`） | 4 场景全部压回墨青：平均亮度 **0.127–0.148**，暗部 **62.5–71.1%** |
| 主体 | 巨型海怪抢焦点 | 老英雄船 / 远山巨构剪影（`:34`） | 每张都有老船或巨构剪影，且巨兽只作为 far 层黑色轮廓 |
| 主光 / 次光 | 亮青月光铺满，暖灯几乎看不见 | 左上冷月主光 + 船尾暖灯焦点（`:35,131-136`） | 冷月压暗偏青；每张保留独立 `light` 层暖灯火（船灯/灯塔/吊灯） |
| 雾 | 烘焙在单图里，不动 | 墨青柔雾 2–3 层、局部浓度差（`:119`） | 雾片进 `near` 层，按 14 px/s 横向流动；低端/减少动效静止 |
| 题签 / UI 面板 | 大块亮骨白纸面 + 实心金按钮 | 暗底 UI 用墨青面板 + 琥珀细边；骨白只做文字/题签（`:36,58-67`） | 本轮只出背景素材，**未把任何 UI 面板提亮成浅色**；接入时请勿沿用 `.bone-plaque` 大亮块（玩法线接入项） |
| 背景形态 | 单张静态图 | 会动的轮换背景（用户原话） | 4 场景、每场景 far/mid/near/light 分层；10 s 轮换 + 1.8 s 交叉淡入 + 树层视差 |
| 画风一致性 | 亮青写实海怪，与暗黑海面断层 | 四场景共享同一色温、材质、光照、噪点（`:40`） | 4 张同一暗黑调色管线（压曝光/降饱和/偏墨青/保暖灯/雾/雨/暗角/颗粒），无每张换风格 |
| 图标 / 字形 | 截图为 SVG 图标，无违规 | 禁字形/emoji 当图标（`:8,223-232`） | 本轮只出背景，无任何字形/emoji 图标；`composite` 不含 UI |
| 合规 | 无违规文案 | 无「最/第一/稳赚/必赢」、无收益承诺、无未上线玩法卖点 | 素材/报告/manifest 均无违规词与收益承诺；未涉及 PvP/联机 |

---

## 2. 本轮交付清单

### 2.1 四张暗黑海面主背景（两档 × 五层）

固定目录与命名：`docs/P24/bg/<scene-id>/{far,mid,near,light,composite}-{1280x720,844x390}.webp`（共 40 个 WebP，实测 2,415.3 KB）。

| 顺序 | scene id | 中文名 | 氛围一句话 | 使用到的已生成美术图 |
|---:|---|---|---|---|
| 1 | `ink-tide-home` | 墨潮归航 | 残月压在墨青海面上，老船提着一盏暖灯往灯塔方向回港。 | `assets/keyart.jpg`（P22Q-INT 暗海基准）；色板参照 `docs/P24/assets/backgrounds/bg_menu.png` |
| 2 | `leviathan-night` | 沉渊巨影 | 巨兽化作远海的黑色轮廓，只剩船尾一点暖灯在雾里走。 | `docs/P24/assets/backgrounds/bg_menu.png`（源 `raw_bg_menu.jpg`，P24 标杆 01 背景，重调至暗黑） |
| 3 | `reef-ring-moon` | 礁环残月 | 环礁像一圈旧骨沉在雾里，月色冷，船灯暖。 | `docs/P24/assets/backgrounds/bg_lagoon.png`（源 `raw_bg_lagoon.jpg`；对照 `docs/P24/scenes/lagoon-scene-1280x720.png`） |
| 4 | `lantern-cove` | 灯窟雾港 | 洞窟深处垂着几盏旧灯，雾里只看得见船的剪影。 | `docs/P24/assets/backgrounds/bg_upgrade.png`（源 `raw_bg_upgrade.jpg`）+ 切片 `docs/P24/assets/ships/ship_sail_tier1.png`（远景船影） |

分层口径：

| 层 | 内容 | 透明度 | 合成方式 |
|---|---|---|---|
| `far` | 远：天空/远山/巨构/星/洞窟纵深 | 不透明铺底（`lantern-cove` 两侧透明给前景柱）；`mid` 船体区域已抹除 | `source-over` |
| `mid` | 中：海面/船/礁 | RGBA，海平线以上透明 | `source-over` |
| `near` | 近：前景浪/雨丝/雾片（`lantern-cove` 含两侧前景珊瑚柱） | RGBA | `source-over` |
| `light` | 光：船灯/灯塔/吊灯/水面光斑（暖灯为主，冷光斑为辅） | RGBA | `screen`（或 `lighter`） |
| `composite` | 合成预览（不含 UI） | RGB | 顺序：`#06161B` → far → mid → near → light → 暗角/颗粒 |

### 2.2 两档尺寸与体积

| 场景 | 文件数 | 体积 | 两档尺寸校验 |
|---|---:|---:|---|
| `ink-tide-home` | 10 | 502.3 KB | 全部 `1280×720` / `844×390` 精确命中 |
| `leviathan-night` | 10 | 527.7 KB | 同上 |
| `reef-ring-moon` | 10 | 629.4 KB | 同上 |
| `lantern-cove` | 10 | 756.0 KB | 同上 |
| **合计** | **40** | **2,415.3 KB** | `far/mid/near/light` 为 RGBA WebP，`composite` 为 RGB WebP |

- `1280×720`：16:9 源图全幅；`keyart`（20:9）居中裁 2560×1440 后再缩放。
- `844×390`：满宽、按 `wide_v0` 上下 cover 裁切（不拉伸、不镜像补边）；`keyart` 居中裁 3116×1440。
- `composite` 与「ink 底 + 四层」重算结果的平均绝对差 ≈ 3.5/255（仅暗角与颗粒差异），证明分层可正确还原合成图。

### 2.3 指标验证（合成图实测）

| 场景 | 平均 RGB | 平均亮度 | 暗部<0.15 | 亮部>0.60 | p90 亮度 |
|---|---|---:|---:|---:|---:|
| 现状截图（P24 主菜单） | — | 0.257 | 35.8% | 10.5% | — |
| `ink-tide-home` | (22.3, 35.0, 34.5) | **0.127** | **69.5%** | 0.90% | 0.250 |
| `leviathan-night` | (25.0, 41.3, 40.9) | **0.148** | **62.5%** | 0.28% | 0.259 |
| `reef-ring-moon` | (17.5, 36.7, 40.7) | **0.129** | **71.1%** | 0.58% | 0.231 |
| `lantern-cove` | (23.7, 37.1, 35.8) | **0.134** | **70.0%** | 1.86% | 0.263 |

- 四张平均亮度 0.127–0.148，接近 `keyart` 基线（0.104）并明显低于截图（0.257）。
- 暗部 62.5–71.1% 回到圣经「60–68%」量级；亮部 0.28–1.86%（仅灯火与灯火高光），远低于截图 10.5%。
- 四张平均色均为 G≈B > R（墨青/海青），无亮青大面与高饱和霓虹。

### 2.4 `manifest.json` 与动效规格

- `docs/P24/bg/manifest.json`：含 `version/baseline/branch`、两档尺寸、五层角色、合成顺序与 `#06161B` 底色、`overscan_scale: 1.06`、轮换顺序与间隔、每场景 `id/name_zh/atmosphere/sources/指标/全部文件路径/每层位移幅度与速度`、灯火呼吸与降级档配置。
- `docs/P24/bg/MOTION_SPEC.md`：完整动效规格（轮换、视差、雾流、灯火呼吸、雨、降级、性能预算、验收）。
- 生成脚本：`docs/P24/tools/build_bg_layers.py`（只读 P24 资产，可复现）。

动效要点摘要：

| 项 | 规格 |
|---|---|
| 轮换 | 4 场景按 1→2→3→4 循环；**10 s** 停留（允许 8–12 s）；**1.8 s** ease-in-out 交叉淡入；切换前 2 s 预载下一场景 |
| far 视差 | **±6 / ±3 px** @1280（比例 0.47%/0.42%），周期 26 s / 31 s，相位 0.0 |
| mid 视差 | **±14 / ±5 px** @1280（1.09%/0.69%），周期 19 s / 23 s，相位 0.8 |
| near 视差 | **±26 / ±9 px** @1280（2.03%/1.25%），周期 13 s / 17 s，相位 1.7 |
| light | 位移 ±3 / ±2 px；**呼吸 3.8 s**，透明度 0.82–1.0（叠 6.1 s 二次谐波，下限 0.82） |
| 雾流动 | **14 px/s** @1280（屏宽 1.09%/s，右→左），周期 ≈91.4 s；844×390 按宽度比 0.659 缩放为 9.2 px/s |
| 减少动效 | 停止自动轮换、固定首屏/手选；无视差/雾流/雨/灯火呼吸；静态 `composite`；改用手动切换时瞬时换图 |
| 低端档 | 用 `844×390` 档；只画 `composite` 或 far+mid；≤30 fps；10 s 轮换 + 0.8 s 淡入；雾/雨静态、灯火固定 0.90；可仅保留整体 ±4 px/24 s 极缓漂移 |

---

## 3. 素材来源与「已生成美术图真正用上」

- 使用的 P24 已生成资产：`docs/P24/assets/backgrounds/bg_menu.png`（含 `raw_bg_menu.jpg` 的船/海怪/灯塔）、`bg_lagoon.png`、`bg_upgrade.png`、`docs/P24/assets/ships/ship_sail_tier1.png`；并引用 `docs/P24/benchmarks/01-main-menu-1280x720.png` / `docs/P24/scenes/lagoon-scene-1280x720.png` 作为构图与暗黑口径对照。
- 沿用同一画风：所有场景走同一条 `regrade()` 管线（曝光/对比/饱和/墨青 tint/阴影 lift/暖灯保护）+ 同一条 `extract_light()` + 同一组雾/雨/暗角/6% 颗粒；没有另起新画风，也没有搬回浅色/骨白纸面。
- 水面、船、海怪、环礁、洞窟与灯火均来自上述生成图；帆船切片用于 `lantern-cove` 远景剪影，保证船型与 P24 切片一致。
- 所有源图均取自已裁除水印的 `docs/P24/assets/**`；未使用带「AI生成」水印的 `raw_*.jpg` 原图直接输出。

---

## 4. 接入边界与玩法线接入建议（本包未改 `js/**`）

1. 运行时接入由玩法线负责：把需要的场景层复制到运行时资源目录并登记（不改本包即可预览）；`docs/P24/bg/**` 不进打包白名单。
2. 主菜单绘制顺序：`#06161B` → `far` → `mid` → `near` → `light(screen)`；各层 cover + `scale=1.06`。
3. 轮换按 `manifest.json` 的 `rotation`：起始 `ink-tide-home`，10 s 间隔、1.8 s 交叉淡入；只预载当前 + 下一场景。
4. 封面 UI 恢复暗黑：主标题与按钮沿用墨青面板 + 琥珀细边 / 骨白文字，**不要把 `.bone-plaque` 大亮纸面与实心金按钮照搬回主菜单**（对应截图里「UI 封面换了暗黑系」的问题）。
5. 「减少动效」与低端档按 `MOTION_SPEC.md §7` 退化；`light` 层单独叠加，便于统一控制呼吸与降级。
6. 与 P24-04 的 `js/p24art.js` 空槽表互不冲突：本包只补主菜单背景，不占船/敌/进化槽位。

---

## 5. 合规检查表

| 检查项 | 结果 | 说明 |
|---|---|---|
| 是否出现「最 / 第一 / 稳赚 / 必赢」 | 通过 | 本包文献、manifest、素材均无该类词 |
| 是否承诺收益 | 通过 | 无任何收益/返利/概率承诺 |
| 是否用未上线功能（含 PvP / 联机）做卖点 | 通过 | 未涉及 |
| 是否把 UI 面板提亮成浅色 | 通过 | 本轮只出背景素材（未被提亮为骨白纸面）；报告已标注接入时勿沿用 `.bone-plaque` 大亮块 |
| 是否用字形或 emoji 顶图标 | 通过 | 背景素材无图标、无字形、无 emoji |
| 是否静态摆一张图不轮换 | 通过 | 4 场景轮换 + 10 s 间隔 + 1.8 s 交叉淡入 |
| 是否每张换风格 | 通过 | 4 张同一暗黑墨青管线与光位规则 |
| 是否改 `js/**` / `assets/**` / `project.config.json` / 版本号 | 通过 | 均未改；仅新增 `docs/P24/bg/**`、`docs/P24/tools/build_bg_layers.py`、本报告 |
| 是否改运行时包体 / 打包白名单 | 通过 | `docs/P24/bg/**` 未进白名单；`docs/P24/runtime-pack/**` 未改 |
| 适龄提示 / 隐私入口口径 | 通过 | 本轮不产 UI 文案，未改动 `docs/release/` 与运行时合规入口 |
| 素材来源可追溯 / 无水印 | 通过 | 来源见 §2.1 与 `manifest.json` 的 `sources`；取自 P24 已裁水印资产 |
| 旧资产是否保留 | 通过 | 未删任何旧图/旧分支资产 |
| 分支与提交 | 通过 | 仅提交到 `deliver/P24-visual`，不 force、不推 `main` / `p20` / `integration` |

---

## 6. 复现与文件索引

- 复现命令：`python3 docs/P24/tools/build_bg_layers.py`（依赖 Python3 + Pillow + numpy；只读 `docs/P24/assets/**` 与 `assets/keyart.jpg`，输出到 `docs/P24/bg/**` 并写 `manifest.json`）。
- 交付文件：
  - `docs/P24/bg/manifest.json`
  - `docs/P24/bg/MOTION_SPEC.md`
  - `docs/P24/bg/{ink-tide-home,leviathan-night,reef-ring-moon,lantern-cove}/{far,mid,near,light,composite}-{1280x720,844x390}.webp`（40 个）
  - `docs/P24/tools/build_bg_layers.py`
  - `docs/handoff/REPORT_P24-BG.md`（本文件）

### 6.1 与截图的逐项对照要点（速查）

- 截图背景 = `docs/P24/assets/backgrounds/bg_menu.png`（亮青海怪，暗部 15.8%）；本轮 `leviathan-night` 用同一张生成图重调为墨青暗海（暗部 62.5%，海怪只留轮廓），并新增 `ink-tide-home`（暗海基准）、`reef-ring-moon`、`lantern-cove` 轮换。
- 截图题签 = `docs/P24/src/p24.css:183-214` 亮骨白纸面；本轮不动 UI 代码，接入侧改回墨青面板（见 §4.4）。
- 截图静态单图无轮换；本轮给出 4 场景分层 + 10 s 轮换 + 1.8 s 交叉淡入 + 视差/雾流/灯火呼吸 + 减少动效/低端档降级。
- 截图亮部 10.5% / 暗部 35.8%；本轮四张合成图亮部 0.28–1.86% / 暗部 62.5–71.1%。
