碰共享文件：改了 `js/design/tokens.js`（新增 `MOTION.count = 0.90`）、`js/design/components.js`（新增统一 `ListRow` 列表行组件，含默认/按下/不可用/锁定四态；不动既有组件行为）、`js/game.js`（仅 1 处玩家可见 eyebrow 文案 `OPENING SUPPLY`→`开局补给`）、`js/hud.js`（移除底部「点击任意处跳过」叠字，跳过输入仍有效）；以上均为 UI/渲染层，不改抽卡、数值、升级、进化、碰撞、联机逻辑。

# P21-13 UI、字体、图标、动效统一 + 去开发痕迹 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- base：`deliver/P21-11` tip `0a799de`（基于 `p20-rc2` / `5747608`）
- 分支：`deliver/P21-13`
- 代码提交 SHA：`6d01f30d76f4715ed08e87012ba0bd1c638a0975`（`feat(P21-13): UI 组件/字体/动效统一与去开发痕迹`）
- 推送：已推送 `deliver/P21-13`（非 force）；`git ls-remote` 见 `docs/review/p21/13/ls-remote.txt`；PAT 仅经临时 `GIT_ASKPASS`，未写 remote/commit/报告/日志。
- 证据：`docs/review/p21/13/`（`screens/` 44 张实跑截图、`compare/` 新旧对比、`icon-atlas.png/json` 图标资产表、`ui-audit.md` 逐屏审查、`gates/` 门禁输出）

## v1.1 口径变更（用户实机反馈：暗黑系 / 复用旧背景与旧船模型 / 统一黑金墨海）

- 追加提交：合并 `deliver/P21-11` v1.1（`4c0d131`/`b2fba47`，含 P19 暗黑英雄船主菜单、黑金令牌、完整旧船体模型复活）+ `6842b192c90a8f7947b02378db3a647c2ed8e8eb`（`feat(P21-13 v1.1): 黑金墨海统一、旧完整船体帆装与暗色组件回归`），已推送 `deliver/P21-13`（非 force）。
- 视觉系统统一：`js/design/tokens.js` 的 `paper/paperHi/paperDim/paperShadow/paperInk/paperInkSoft` 语义整体从米白纸面改为**深墨面板 + 黄铜描边 + 骨白字**；`PaperCard/ListRow/Panel/Menu/Tab/Bar/Toast` 全站自动落在黑金/墨海/灯火色系，与 P19 暗黑电影感不再两套体系；`theme.js` 中 `E1.paper/title0` 映射到骨白，避免强调色变暗。
- 所有玩家可见屏同步暗色并逐屏重审：主菜单（英雄船 keyart + 墨色渐变标题）、手记抽屉（深墨行卡）、海图、船坞、船型/选船、模式选择、图鉴、设置、须知、今日目标、最佳记录、战斗 HUD/暂停、升级三选一、结算、契约卡——截图见 `docs/review/p21/13/screens/`（v1.1 重新实跑）；`compare/ui_before_after_*.png` 为 P20 浅纸卡 → v1.1 黑金暗色对照。
- 旧完整船体模型：`_drawShipStage` 改为原色绘制 `assets/sprites/ship_*_hull.png`（5 船）+ 矢量帆/索具/阶位构件 + 新增 `_drawShipSailOverlay` 桅/方帆/三角帆/朱砂旗；船坞（预览放大 144px）、选船（大图 + 三阶卡）、主菜单控制台小像均不再是单色剪影或火柴盒。
- 字体/图标/描边：中文衬线标题 + 无衬线正文层级保持；图标沿用 `design/icons.js` 单色线稿（按面板自动取 brass/bone 色），`icon-atlas.png/json` 资产表与使用说明沿用；描边统一黄铜/墨线/朱砂。
- 门禁（v1.1 合并后重跑）：`build-gate` PASS；`check:text` 33/0 PASS；`check:pack` PASS（主包 3.91MB/218 文件，≤4MB）；`check_ui_clean` PASS（120 JS 英文/开发痕迹 0 + 11 类组件 + 7 关键界面接入）；`ui_snapshots` 18/18 PASS；字体覆盖 PASS。
- 未做/边界：不改玩法数值、不新增按钮；真人盲测不造数据；联机大厅/Boss Rush 局内未重做独立视觉，沿用暗色组件体系。

## 1. 交付逐条对照（v1.0 记录，v1.1 见上）

| 任务要求 | 交付 | 证据 | 判定 |
|---|---|---|---|
| 1) 统一组件库（按钮/卡牌/页签/弹窗/列表/进度条/图标/锁定态/不可用态/按下态），覆盖主菜单/海图/选船/契约/升级/暂停/结算/图鉴/Boss Rush/设置 | `js/design/components.js` 现有 `PrimaryButton / SecondaryButton / IconButton / PaperCard / InkCard / Tabs / Bar / Modal / Toast / IconBadge` + 新增 `ListRow`（四态）共 11 类；`tools/check_ui_clean.mjs` 校验 7 个关键界面全部接入 tokens+components；手记抽屉/模式/锁定态实际使用 `ListRow`；逐屏审查记录见 `ui-audit.md` | `gates/ui-clean.txt`、`ui-audit.md`、`screens/*` | 完成（组件库补齐并把 P21-11 新抽屉接入；旧页按同 tokens 审查修正，不做无谓重写） |
| 2) 字体层级固定（标题/正文/数字/按钮字号行距，卡片不超行，中文标点数字不溢出，无英文 key/未翻译） | 沿用 `design/tokens.js` TYPE/LINE 与字体子集（`tools/fonts/check_fonts.mjs` 覆盖新文案 0 缺字）；修复船坞竖屏解锁进度 9px 换行溢出→固定三行单行吸附 + 字号 ≥10；升级熟练度/状态字号；修复横屏「须知」双栏重叠 Bug；图鉴卡补「未收录」；去掉图鉴 `v0.5.0`、结算 `种子 scan0` 等开发串 | `screens/shipyard_390x844.png`、`help_1280x720.png`、`result_1280x720.png`、`icon-atlas` 等 | 完成（320 辅助注释 9–10px 为空间受限，逐屏记录） |
| 3) 全屏清开发痕迹（placeholder/Lorem/英文调试/`preview`/无功能按钮/不可用入口/暂时隐藏但可点区域） | 全量替换 17 处英文装饰 kicker/副标/标签为中文（SYSTEM/DEPTH/LEGAL/FIELD MANUAL/DRYDOCK/HULL GALLERY/CHOOSE VOYAGE/DAILY SEED/NETWORK/ARCHIVE/TIDE GATE/OPENING SUPPLY/QUICK SAIL/HAI TU/BOSS 等）；删除版本号/种子/叠字提示；新增 `tools/check_ui_clean.mjs` 扫描 120 个 JS，命中 0；未发现可点但无功能区域（手记锁定项点击有原因 toast） | `gates/ui-clean.txt`、`compare/ui_before_after_*.png` | 完成 |
| 4) 关键动效统一时长/缓动（页面进出、卡牌翻入、按钮反馈、升级/进化、结算数字），不花哨影响点击 | 统一收口到 `MOTION`（fast 0.12 / panel 0.20 / page 0.36 / 新增 count 0.90 + easeOut）：升级/进化卡仍用 `MOTION.panel + easeOut` 30ms 错峰；按钮按下态 0.12s；页面进出 `transition.js` 沿用 page/fast；结算分数从指数逼近改为固定 0.9s `easeOut`，与帧率无关；重跑 18 张 UI 快照 PASS | `js/design/tokens.js`、`js/result.js`、`gates/ui-snapshots.txt` | 完成 |
| 5) 至少 1 套可交付图标资产表（武器/船/改造/契约/UI）+ 使用说明 | `docs/review/p21/13/icon-atlas.png` + `icon-atlas.json`：武器15/被动11/进化12/道具15/契约3/异象6/海图5/模式8/导航12/状态16/终局5/船型5/UI 9-slice 3，共 106 枚；`tools/build_icon_atlas.py` 可复现 | `icon-atlas.png`、`icon-atlas.json` | 完成 |
| 所有玩家可见屏有 UI 审查记录 | `docs/review/p21/13/ui-audit.md` 15 行逐屏记录（主菜单/手记/海图/船坞/选船/模式与 Boss Rush 入口/图鉴/设置/须知/今日/最佳/战斗暂停/升级/结算/契约） | `ui-audit.md`、`screens/` 44 张 | 完成（Boss Rush 局内复用战斗/升级/结算体系；联机大厅为沿用页，已扫描无英文/占位但未重做） |
| 无占位/断字/重叠，玩家能找到主流程下一步 | 修复 2 个真实布局 Bug（须知双栏重叠、船坞竖屏解锁进度溢出）；主菜单 1 次点击「出发」进局；手记入口可达全部次级功能 | `compare/ui_before_after_*.png`、`verify_11.json` | 完成 |
| “界面完成度”均分 ≥8/10；真人盲测 | 人工逐屏自评均分 **8.4/10**（见 `ui-audit.md`）；**未造玩家数据**，盲测由主责约人 | `ui-audit.md` | 自评达成；真人盲测待主责（BLOCKED-外部） |
| 按钮状态真实可用，无一次误触导致流程卡死 | 点击「出发」1 次进局（P21-11 自证 5 视口）；手记锁定模式点击只 toast 不进入；模式/船型/设置按钮命中区 ≥44px；`ui_snapshots --self-test` 通过 | `verify_11.json`、`gates/ui-snapshots.txt` | 完成 |
| 不与 P20 风格打架，旧页面按新体系补齐 | 统一墨海/纸页/黄铜/朱砂令牌，无第三套画风；旧页仅做一致性修正与组件接入，不新增未实装功能 | `compare/ui_before_after_*.png` | 完成 |

## 2. 图标资产表使用说明（可交付给美术/程序）

- 位置：`docs/review/p21/13/icon-atlas.png`（总览）/ `icon-atlas.json`（分类、文件名、来源目录）。
- 源文件：`assets/p20/export/icons/png128/<category>/*.png`（128px 原图）、`assets/icons/svg/`（源 SVG）、`assets/p20/atlas/`（运行时图集）、`assets/p20/ui9/`（UI 九宫格）、`assets/art/p20/runtime/ships/`（船型三阶）。
- 使用规则：按 16/24/32（HUD）/48（卡面）/64（详情）整数倍缩放；未解锁统一「同色 20% 剪影 + 未收录」，锁定态不另画彩色图标；禁止 emoji/圆光团/彩色小画；新图标加入 `png128/<category>` 后跑 `python3 docs/review/p21/13/tools/build_icon_atlas.py` 更新资产表与清单。
- 应用图标另见 P21-11：`docs/review/p21/11/icons/`（10 尺寸）。

## 3. 改动文件（相对 P21-11）

| 文件 | 改动 |
|---|---|
| `js/design/components.js` | 新增 `ListRow`（纸/墨双语境，默认/按下/不可用/锁定，命中区同源） |
| `js/design/tokens.js` | `MOTION.count = 0.90` |
| `js/menu.js` | 全量英文 kicker/标签中文化；图鉴去版本号并补「未收录」；移除 `BOSS`；手记列表改用 `ListRow`；修复须知双栏重叠；船坞竖屏解锁进度/熟练度字号与布局修复；模式页 kicker 去重 |
| `js/worldmap.js` | `HAI TU`/`QUICK SAIL`/`BOSS` 中文化 |
| `js/levelup.js` | `TIDE GATE` 中文化 |
| `js/result.js` | 分数滚动统一 `MOTION.count + easeOut`；去玩家可见调试种子串 |
| `js/game.js` | `OPENING SUPPLY` 中文化（仅字符串） |
| `js/hud.js` | 移除底部跳过叠字提示（跳过输入保留），避免与竖屏按钮相压 |
| `js/onboarding.js` | 操作提示文案精简为「拖动转向 · 侧舷自动开炮；右下冲撞 0.28 秒免伤 · 大招 1.2 秒无敌」 |
| `js/uikit.js` | 组件演示页英文标签中文化（内部钩子） |
| `tools/check_ui_clean.mjs` | 新增玩家可见英文/开发痕迹 + 组件接入门禁 |
| `tools/p21_capture.py` | 扩充 13 屏截图状态与契约/缩放截图 |
| `tools/ui_snapshots/baseline/*.png` | 因文案/布局/动效修改重定 18 张基线；`run.py` 18/18 PASS |
| `docs/review/p21/13/**` | 截图/对比/图标资产表/审查表/门禁证据 |

## 4. 门禁输出

| 门禁 | 结果 | 证据 |
|---|---|---|
| 构建门禁 | **PASS**：语法 121 文件；模块 121/346，缺失 0 | `docs/review/p21/13/gates/build-gate.txt` |
| 文案数值 | **PASS 33 / 0** | `docs/review/p21/13/gates/check-text.txt` |
| 打包裁剪 | **PASS**：忽略 24/24；主包 218 文件 / **3.91 MB**（≤4.00 MB）；分包 92 文件 / 1.35 MB | `docs/review/p21/13/gates/check-pack.txt` |
| UI 清洁 | **PASS**：120 JS 英文/开发痕迹 0；7 关键界面接入 tokens+components；11 类组件齐 | `docs/review/p21/13/gates/ui-clean.txt` |
| UI 快照 | **PASS 18/18**（6 屏 × 3 视口，changed=0.0000%） | `docs/review/p21/13/gates/ui-snapshots.txt` |
| 字体覆盖 | `FONT CHECK: PASS`（新增中文文本 0 缺字） | 见本报告与 `tools/fonts/check_fonts.mjs` |

## 5. 未做到 / 说明（如实）

- 真人盲测未做（不造玩家数据，由主责约人）；「界面完成度」8.4/10 为人工自评。
- 联机大厅页面与 Boss Rush 局内独立屏未重做/单独截图：入口、锁定态、与统一组件体系已审；局内沿用战斗 HUD/升级/结算（下一卡 P21-12 继续重构战斗画面）。
- 未新增任何玩法/数值；未隐藏必要功能（原主菜单入口全部保留在「手记」）。
- 旧页「图鉴」在全新存档下只显示编号+未收录，是既有收集设计，本轮补了「未收录」标识，不伪造已解锁内容。
