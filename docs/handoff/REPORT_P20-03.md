# P20-03「主菜单与标题 Logo 重做」· 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P20-01` @ `372a0e9`（三屏已换「墨海手记」，组件库在 `js/design/`）
- 分支：`deliver/P20-03`
- 交付范围：**资产 + 版式规格**（未改 `js/**`，UI 代码由主线落）
- 规格全文：`docs/art/P20-03/02-主菜单版式规格.md`
- 标注稿：`docs/art/P20-03/mockups/`
- 证据目录：`docs/handoff/P20-03/evidence/`
- 复现工具：`docs/handoff/P20-03/tools/`
- 推送状态：**未推送（401，已按规则停手交 bundle）**，见 §8（PAT 仅通过临时 `GIT_ASKPASS` 注入，未落盘、未写入 remote URL、未写入日志/报告）

## 0. 一句话结论

把主菜单从「纸卡碎片 + 小远帆」改成「**风暴海与主视觉船占主画面；木刻标题 Logo 第一层；「起锚出海」唯一黄铜主按钮；其余入口收成一组安静的手记导航**」：交付 4 类标题 Logo 资产（彩色/单色 × SVG/4096 PNG，透明底）、32px/64px 缩略可辨性检查、1280×720 / 960×540 / 390×844 三视口 clean + annotated 标注稿、菜单音效需求表与 0.2–0.4s 转场描述、5 处旧新版「丑点被实质消灭」的具体位置；`assets/ui/logo/` 仅增 2 个 SVG（56.4 KB），发布包实测 **282 文件 / 3.92 MB（≤4.00 MB）PASS**。

## 1. 资产清单与路径

### 1.1 标题 Logo（「怒潮孤帆」木刻/航海/墨迹）

| 版本 | 路径 | 规格 |
|---|---|---|
| 彩色 · 透明底 SVG | `assets/ui/logo/logo_title_color.svg` | viewBox 4800×1320，29.3 KB，透明底，骨白字 + 黄铜浪线/帆船 + 朱砂「怒潮」印 |
| 单色 · 透明底 SVG（骨白） | `assets/ui/logo/logo_title_mono.svg` | viewBox 4800×1320，27.1 KB，单色负形，深底用 |
| 单色 · 透明底 SVG（墨色） | `docs/art/P20-03/logo/logo_title_mono_ink.svg` | viewBox 4800×1320，27.1 KB，单色负形，纸面/浅底用 |
| 彩色 · 高分辨率 PNG | `docs/art/P20-03/logo/logo_title_color_4096.png` | 4096×1126 RGBA，透明底，390 KB，四角 alpha=0 |
| 单色 · 高分辨率 PNG（骨白） | `docs/art/P20-03/logo/logo_title_mono_4096.png` | 4096×1126 RGBA，透明底，325 KB，四角 alpha=0 |
| 单色 · 高分辨率 PNG（墨色） | `docs/art/P20-03/logo/logo_title_mono_ink_4096.png` | 4096×1126 RGBA，透明底，309 KB，四角 alpha=0 |
| 标准/备用 PNG | `docs/art/P20-03/logo/logo_title_{color,mono}_{1024,512}.png` | 1024×282 / 512×141 RGBA，透明底 |
| 缩略 PNG | `docs/art/P20-03/logo/logo_title_{color,mono,mono_ink}_{64,32}.png` | 64px 高 233×64；32px 高 116×32 |
| 可辨性检查表 | `docs/art/P20-03/logo/logo_legibility_check.png` | 1200×860；32px/64px 实际尺寸 + 2× 放大；深底/纸底对照 |
| 设计源/可复现 | `docs/handoff/P20-03/tools/build_logo.py`、`render_svg_transparent.py` | 从 Noto Serif CJK SC Bold 取字形骨架 + 木刻负形/浪线/帆船/印章；Chromium 透明截图 |

> 同步副本：`docs/art/P20-03/logo/` 下保留同名 SVG/PNG 母版；`assets/ui/logo/` 仅放运行时 2 个 SVG（包体积余量约 82 KB）。若运行时图片加载器不支持 SVG，可从 `docs/art/P20-03/logo/logo_title_color_512.png`（67 KB）/ `logo_title_mono_512.png`（62 KB）评估取用，接入前先跑 `node server/package-check.mjs`。

### 1.2 三视口标注稿

| 文件 | 尺寸 | 内容 |
|---|---|---|
| `docs/art/P20-03/mockups/menu_1280x720.png` | 1280×720 | 主菜单 clean 版式 |
| `docs/art/P20-03/mockups/menu_1280x720_annotated.png` | 1280×720 | 安全区 40 / 触控热区 ≥44 / 层级 L0–L5 / 8px 栅格 / 图例卡 |
| `docs/art/P20-03/mockups/menu_960x540.png` | 960×540 | 主菜单 clean 版式（紧凑横屏） |
| `docs/art/P20-03/mockups/menu_960x540_annotated.png` | 960×540 | 安全区 32/24 / 触控热区 ≥44 / 层级 / 8px 栅格 |
| `docs/art/P20-03/mockups/menu_390x844.png` | 390×844 | 主菜单 clean 版式（竖屏） |
| `docs/art/P20-03/mockups/menu_390x844_annotated.png` | 390×844 | 安全区 16/顶64/底44 / 触控热区 ≥44 / 层级 / 8px 栅格 |
| `docs/art/P20-03/mockups/old_vs_new_menu.png` | 1600×800 | 旧版（P20-01 截图）vs 新版 5 处对比标注 |

> 标注稿背景构图参考 `docs/handoff/P20-03/tools/bg_{1280,960,390}.png`（由 `assets/keyart.jpg` 镜像裁出，仅作 mockup 参考；主线可复用现有 `MenuBackdrop`/`keyart` 或等质新绘）。

## 2. 版式规格（摘要，全文见 `docs/art/P20-03/02-主菜单版式规格.md`）

### 2.1 层级

- **L0 主视觉**：风暴海 + 主视觉船满屏；横屏船占右 58–92% 宽、竖屏占上中 16–78% 高；左侧/顶部/底部墨色渐变压暗。
- **L1 标题**：标题 Logo + 副题，横屏左上 / 竖屏顶部；**不放纸卡**；第一层。
- **L2 主行动**：**「起锚出海」唯一黄铜实底按钮**。
- **L3 导航组**：模式 / 船型 / 海图 / 船坞 / 图鉴 / 联机 / 设置，一组清晰但不抢戏（横屏一条导航轨，竖屏一块两行面板）。
- **L4 手记与次级入口**：单张旧纸手记签（今日/最佳/下一步）+ 海王试炼/每日潮汐两条文字链（无纸卡/无「新」章/无「进入」按钮，热区仍 ≥44）。
- **L5 氛围**：雨丝/纸纹/暗角/呼吸（≤2px、0.4–0.8Hz，一屏最多 1 个）。

### 2.2 三视口坐标表（8px 栅格；热区均 ≥44）

| 元素 | 1280×720 | 960×540 | 390×844 |
|---|---|---|---|
| 安全区 | 四边 40（x40 y40 1200×640） | 左右 32 / 上下 24（x32 y24 896×492） | 系统 top44/bottom24；内容 x16 y64 w358 bottom800 |
| 标题 Logo（L1） | x40 y40 **528×144** | x32 y24 **384×104** | x16 y64 **328×88** |
| 副题 / kicker | kicker x46 y198 10px；副题 x46 y224 15px | kicker x38 y142 10px；副题 x38 y162 13px | 副题 x20 y170 12px（省略 kicker） |
| 手记签（L4） | x920 y40 **320×88** | x664 y24 **264×72** | x16 y192 **358×56** |
| 主视觉船（L0） | x600–1240 / y120–680，≥60% 画面 | 约 x440–928 / y104–460，≥60% | 约 y240–552 可见 + 底部透出，≥55% |
| 主按钮（L2） | x40 y544 **344×72** | x32 y396 **280×64** | x16 y608 **358×64** |
| 次级入口（L4） | x424 y552 **176×56 ×2**（gap16） | x328 y400 **152×56 ×2**（gap8） | x16 y552 **179×48 ×2** |
| 导航组（L3） | x40 y632 **1200×48**；7 项 256/224/136×5，gap4 pad8 | x32 y468 **896×48**；7 项 216/160/96×5，gap4 pad8 | x16 y680 **358×120**；上行 167×48×2 gap8；下行 5 格约 65×48 gap4；行高 48 |
| 关键间距 | CTA→导航 16；导航底距 40；手记签右距 40 | CTA→导航 8；安全底 516 | 次级→CTA 8；CTA→导航 8；导航底 800 |

### 2.3 视觉与交互规则

- 颜色只用 `js/design/tokens.js`：墨 `#06161B`、浪 `#4A9E93`、黄铜 `#D9A441`、骨白 `#F0E6D2`、旧纸 `#E8DCC3`、朱砂 `#C94B3A`；禁止纯白、霓虹青、深绿半透明面板、黑框堆叠。
- 主按钮：黄铜实底 + 顶部 3px `brassHi` 受光 + 底部 3px `brassDim` 压暗 + 切角 12 + 1.5px `brassDeep` 内描边 + 0 4px 0 硬投影；按下/禁用/聚焦状态齐全。
- 导航：墨色渐变底 + 顶部 1px 黄铜 0.38 发丝线 + 1px `inkLine` 竖分隔；当前项 4×4 黄铜小方点；不画盒子/圆角底。
- 手记签：全屏唯一旧纸面；纸签 + 黄铜钉 + 短绳 + 朱砂「记」小印；不堆黑框。
- 键盘 Tab/方向键 + 焦点环（骨白 2px + 黄铜 1px）；Enter/Space 触发；Esc 返回；低画质/`reduceFx` 关闭雨丝/视差/位移，仅保留 0.12s 透明度切换。

## 3. 缩略可辨性检查（32px / 64px）

- 检查表：`docs/art/P20-03/logo/logo_legibility_check.png`；机检：`docs/handoff/P20-03/evidence/asset-check.txt`。
- **32px**（116×32）：四字「怒潮孤帆」轮廓与字序可读；木刻切痕退为笔画质感；朱砂印保留为红色识别点；黄铜浪线/帆船收成底部金线。
- **64px**（233×64）：木刻切痕、黄铜浪线、浪花卷、小帆船与「怒潮」朱砂印均可辨；单色版以负形保留全部特征。
- **透明底**：三份 4096×1126 PNG 四角 alpha=0；彩色版主色 `#F0E6D2` / `#D9A441` / `#C94B3A` / `#06161B`；单色版仅一个主色 + 抗锯齿 alpha。
- **SVG**：`viewBox="0 0 4800 1320"`，可无损缩放；单色版可改 `fill` 复用（另附墨色单色版用于纸面）。

## 4. 音效需求与 0.2–0.4s 转场（交给主线实现）

### 4.1 音效需求表

| ID | 触发 | 材质/听感 | 规则 |
|---|---|---|---|
| `menu_start` | 按下/释放「起锚出海」 | 铁锚绞盘 + 粗绳绷紧 + 木质甲板轻震 + 低沉海号/浪涌；短 attack、尾音渐收 | 最高优先级；不可连点叠加；BGM 短暂 duck；与 0.36s 起锚转场同步 |
| `menu_switch` | 模式/船型切换、导航项切换、次级入口 hover/焦点 | 干木片轻碰 + 黄铜拨片短响 + 纸页/绳结滑动；干、短 | 中优先级；高频操作节流（同帧/连续切换只响一次） |
| `menu_back` | 关闭模态、返回主菜单、取消选择 | 绳索回收/木盖合上 + 低频回落；比 switch 更闷、更短 | 中优先级；与 0.20s 返回转场同步 |
| `menu_focus`（可选） | 键盘/手柄焦点移动 | 极轻骨瓷/木片点触，几乎无尾音 | 低；触控端不播 |
| `menu_deny`（可选） | 点击禁用/未解锁入口 | 闷木块短促轻碰，不用刺耳错误音 | 低；与 switch 音色区分 |

接口：复用 `Menu` 构造已注入的 `opts.sound`（船坞升级在用）或新增 `opts.sfx(name)`；资源缺失静默降级。

### 4.2 转场（沿用 `MOTION`：fast 0.12 / panel 0.20 / page 0.36 / easeOutCubic，无弹跳/线性）

| 转场 | 时长 | 描述 |
|---|---|---|
| 主菜单入场 | **0.36s** 总 | 背景淡入 + 微推近 1.03→1.00；Logo 上浮 8px + 淡入 0.20s（delay 0.06s）；手记签右上滑入 8px（0.20s）；主按钮/导航自下 8px 淡入（0.20s，delay 0.08s） |
| 导航/面板切换 | **0.20s** | 内容层淡入 + 8px 横移（方向跟随切换）；`inkWash` 遮罩 0.20s 淡入；不缩放弹跳 |
| 返回/关闭 | **0.20s** | 内容反向淡出 + 下移 8px；遮罩淡出；背景视差回位 0.36s |
| 起锚出海 | **0.36s** | 按下先 0.12s 下压 2px；释放后底部墨色遮罩上涌 + Logo/UI 0.20s 淡出 + 背景船微推近 1.00→1.06；0.36s 内交接 |
| 持续氛围 | — | 全屏最多 1 个：Logo 浪线微光/灯笼暖光呼吸（0.4–0.8Hz、位移 ≤2px）；低画质关闭 |

## 5. 旧新版对比：5 处「丑点被实质消灭」的具体位置

对应图：`docs/art/P20-03/mockups/old_vs_new_menu.png`。

1. **标题纸卡 → 独立木刻标题 Logo（左上）**：旧 `js/menu.js:2199-2241` `_renderTitle` 画 `PaperCard` 360×~150 + 纸墨字 + 右上小印，标题只是纸卡里的一行字体字；新版去纸卡底，528×144 透明木刻 Logo 直接压风暴海暗部，成为第一层。
2. **54px 小远帆 → 整屏主视觉船（画面中部）**：旧 `js/menubg.js:146-148` 只画 `ss=min(w,h)*0.075`（1280 下约 54px 高）的远帆剪影，船占画面不足 1%，中间大片空海；新版主视觉船占横屏右 58–92% / 竖屏上中 16–78%，船帆/桅杆/灯笼成为焦点。
3. **两张高亮入口纸卡 + 残留黄铜圆盘 → 两条低权重文字链（右上/左下）**：旧 `js/menu.js:325-360` / `4023` 右上并排两张 220×112 纸卡（朱砂「新」章 + 「进入」按钮），背后露半只黄铜大圆盘；新版移除纸卡/新章/按钮/圆盘，海王试炼/每日潮汐降为 CTA 右侧文字链（176×56 热区），仍可直达。
4. **356×190 大纸面控制台 → 唯一黄铜主按钮 + 单组导航（左下）**：旧 `js/menu.js:413-460` / `2166-2197` `_floatingDeck` 大纸卡内再塞模式/船型纸卡 + 主按钮 + 四个平级小字；新版取消纸卡控制台，主按钮独立唯一黄铜实底（344×72），7 个入口收成一条 48px 导航轨。
5. **顶栏 9px 小图标 + 贯穿亮纸「下一步」→ 一张手记签（右上）**：旧版今日/最佳混在右上顶栏，下面还有 `js/menu.js:2322-2349` `_renderNextUnlock` 亮纸横条；新版合成一张 320×88（竖屏 358×56）手记纸签，纸签 + 黄铜钉 + 朱砂「记」印，不堆黑框。

## 6. 待主线接入的接口（本分支未改 `js/**`）

1. **Logo 资产**：接入 `assets/ui/logo/logo_title_color.svg` / `logo_title_mono.svg` 到 `js/images.js`（或 `Menu` 注入 `logoTitle`）；若 `tt.createImage()` 不吃 SVG，可从 `docs/art/P20-03/logo/logo_title_color_512.png` 评估取用（注意包体积余量约 82 KB）。
2. **布局（`js/menu.js`）**：`_layoutLandscape` / `_layoutPortrait` 新增 `this._logoRect` 与导航项 rect；替换 `_chips` + `_floatingDeck`；`_layoutEntryCards` 改为两条文字链 rect（`boss_rush` / `daily_tide`）；移除 `_nextRect` 与 `_utilRow` 顶栏（今日/最佳并入 `_noteRect`；须知移入设置面板或保留 `help` 次级入口）。
3. **绘制（`js/menu.js`）**：`_renderTitle` 优先画 Logo，不再 `PaperCard`；`_renderNextUnlock` 不再单独画亮纸条；`_renderDeck`/`_floatingDeck` 替换为单张手记签 `_renderNote`（数据仍取 `this.daily`/`this.trials`/`this.lb`/`this._nextUnlockInfo()`）；`_renderEntryCards` 改两条 `_renderQuiet` 文字链；仅「起锚出海」用 `PrimaryButton`。
4. **主视觉船（`js/menubg.js`）**：`_drawInkSea` / `_keyart` 接入主视觉船层；建议复用 `assets/keyart.jpg`（横屏镜像裁剪，焦点 `x≈0.74–0.78w, y≈0.58h`；竖屏 `x≈0.56w, y≈0.46h`），保留月轮/雨丝/浪线；左/顶/底加墨色渐变 scrim。参考 `docs/handoff/P20-03/tools/bg_{1280,960,390}.png`。
5. **动效**：按 §4 用 `MOTION.panel` / `MOTION.page` / `MOTION.easeOut`；尊重 `settings.reduceFx` 与 `quality === 'low'`。
6. **音效**：`_primaryPlate` 按下/释放、导航切换、模态关闭处调用 `opts.sound` / `opts.sfx`（`menu_start` / `menu_switch` / `menu_back`）；资源缺失静默。
7. **焦点/键盘**：新增导航轨/文字链焦点顺序与焦点环（骨白 2px + 黄铜 1px），Tab/方向键可走完 7 项导航 + 次级入口 + 手记签。
8. **门禁**：接入后重跑 `build-gate --skip-sim`、`package-check`、`check_old_style`、`check_text_values`，并用 `docs/handoff/P20-03/tools/shot_mockups.py` 同视口截图核对。

## 7. 门禁与证据

| 检查 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁（语法/模块图） | `node tools/build-gate.mjs --skip-sim` | **PASS**（116 文件 / 315 import，缺失 0） | `evidence/build-gate.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**（282 文件 / 3.92 MB ≤4.00 MB；.svg 0.06MB/8） | `evidence/pack-check.txt` |
| 资产校验 | Python（PIL/re） | **PASS**（SVG viewBox；PNG 尺寸/四角 alpha=0；标注稿尺寸；触控热区 min side=48 ≥44；8px 栅格） | `evidence/asset-check.txt` |
| 旧样式/文案门禁 | 未改 `js/**`，不适用 | 未重跑（无 js 变更） | — |
| 推送结果 | `git push -u origin deliver/P20-03` | **失败（401）**：`Invalid username or token`；已停手交 bundle，未报假 push | `evidence/push-result.txt` |
| 远端证明 | `git ls-remote origin refs/heads/deliver/P20-03` | 远端无此分支（输出为空）；基线 `deliver/P20-01` 仍在 `372a0e9` | `evidence/ls-remote.txt` |

说明：`assets/ui/logo/` 仅增 2 个 SVG（29.3 + 27.1 KB），发布包从 3.86 MB 变为 3.92 MB，仍 PASS；高分辨率 PNG/标注稿/工具都在 `docs/`（打包已忽略）。

## 8. 分支与远端证明

- 本地分支：`deliver/P20-03`（基线 `deliver/P20-01` @ `372a0e9`）
- 本地提交：`47ad79cd84cbbf47e66db9fc5f07983ba7734ff6`（资产/规格/标注稿/报告）；本报告与 `evidence/` 的补录为后续 docs-only 提交
- 远端 URL：`https://github.com/Hangee-AI/ocean-roguelike.git`（fetch/push 均不含 token）
- `.git/config` 检查：无残留 `credential.helper`（`git config --local --list` 仅 core/remote/branch）
- 推送方式：PAT 仅通过临时 `GIT_ASKPASS`（Python `memfd_create`，Username → `x-access-token`，Password → token）注入，`GIT_TERMINAL_PROMPT=0`，非 force；未落盘、未写入 remote URL、未写入日志/报告
- **推送结果（如实记录）**：
  - `git push -u origin deliver/P20-03` 返回 `RC 128`：`remote: Invalid username or token. Password authentication is not supported for Git operations.`
  - 用同一 PAT 调 `GET https://api.github.com/user` 返回 **HTTP 401 `Bad credentials`**，确认是 token 本身无效（非本地配置问题）。
  - 按 P20-03 规则「401/403 立刻停手交 bundle，不报假 push」：已停止推送，未重试、未 force、未改写历史。
  - `git ls-remote origin refs/heads/deliver/P20-03` 输出为空（远端无此分支）；`deliver/P20-01` 仍为 `372a0e95f17037bd2fb277ceecfb4155e84cb8ec`。原始输出见 `evidence/ls-remote.txt`；推送失败证据见 `evidence/push-result.txt`。
- **交付 bundle（备用，已校验）**：
  - 路径：`/trae/shared/agv2_61d84177bf03fe6348c895adf254f045a8a97687/P20-03/p20-03-deliver.bundle`
  - 大小：7.7 MB（相对基线 `372a0e9` 的增量 bundle，含 `refs/heads/deliver/P20-03`）
  - `git bundle verify`：可；需要基线 `372a0e95f17037bd2fb277ceecfb4155e84cb8ec`（`deliver/P20-01`）
  - 应用方式：在基线 `deliver/P20-01` 仓库执行 `git fetch /path/to/p20-03-deliver.bundle deliver/P20-03:deliver/P20-03` 后 checkout 即可

## 9. 已知限制 / 未做

- 按任务边界未改 `js/menu.js` / `js/menubg.js` / `js/images.js` 等结构代码；版式落地与接口接线由主线完成（见 §6）。
- 标注稿背景用 `assets/keyart.jpg` 镜像裁剪作为主视觉船/风暴海参考；正式运行时可复用现有 `MenuBackdrop`/`keyart` 或等质新绘，构图锚点见 §2/§6。
- 390×844 标注稿的图例卡覆盖船帆中部（clean 版无遮挡），用于标注尺寸；clean 版可见完整主视觉。
- 音效为需求表，不含音频文件；由主线按 §4 接入/制作。
- 高分辨率 PNG 放在 `docs/`（不打包）；运行时优先用 `assets/ui/logo/` 的 2 个 SVG，如加载器不支持需主线评估 512 PNG 与包体积。
