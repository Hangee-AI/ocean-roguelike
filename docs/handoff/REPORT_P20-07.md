# P20-07「海图选择 / 船坞 / 图鉴 / 模式选择」界面重构 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`p20/integration` @ `99870a3`（P20-INT5，已含 01/03/04/05/06/10）
- 分支：`deliver/P20-07`
- 代码提交：`b4b7f800d3eae267b30c5af012ed6aedd2fb98cf`（`feat(P20-07)`；本报告、截图、证据与探针脚本为后续 docs 提交）
- 证据目录：`docs/handoff/P20-07/evidence/`
- 截图目录：`docs/handoff/P20-07/screenshots/{before,after,compare}/`（三视口 1280×720 / 960×540 / 390×844）
- 工具：`docs/handoff/P20-07/tools/{capture_p20_07.py,probe_p20_07.py}`
- PAT 仅通过临时 `GIT_ASKPASS` 注入（Username→`x-access-token`，Password→token）；推送前确认本地 `.git/config` 无残留 `credential.helper`，remote URL 不含 token

## 0. 结论

在 P20-01 的 `tokens/components`、P20-04 的 `CardFrame` 稀有度体系与 P20-10/INT5 的图集/字体/分包管线上，完成四块界面重构：**海图选择**统一为五图航路图（朱砂「启」印 + 黄铜铜钉选中态、奇观名与异象池、未解锁条件/进度/点击反馈）；**船坞/船型**接入 P20-06 五船 × 三阶 15 张永久外观（当前阶/下一阶/解锁进度可视，切换船只只改外观预览）；**图鉴**扩为旧册 10 类 + 新玩法 6 类共 16 个页签，统一纸面卡框与 P20-04 四档稀有度边饰，保留 P19-11「已退役」徽标；**模式选择**入口卡与模式面板重做，含最佳记录与解锁条件，入口卡 1 次点击、模式牌→行 2 次点击直接进入。

新增的 P20-06 图标/插画图集全部放入 **assets/art 分包**（按需加载），主包 `check:pack` PASS：248 文件 / **3.9131 MiB**（上限 4 MiB，余量 91,155 B）；分包 36 文件 / **1.1996 MiB**。未改任何战斗数值、卡池、发牌权重；**未改 `js/game.js`**（P20-08 尚未合入，本卡世界层改动仅落在 `js/worldmap.js` / `js/worldgame.js` 构造参数，未触碰 08 相关文件）。

## 1. 改前 → 改后

| 模块 | 改前（99870a3） | 改后（deliver/P20-07） | 证据 |
|---|---|---|---|
| 海图选择（`js/worldmap.js`，`worldgame.js` 传图集） | 旧深绿/铜绿面板与散色（`rgba(...)` 61 处旧色值），地图节点仅已定位可点、未定位/未解锁点按无反馈；详情不显示奇观名/异象池；详情/潮汐/启航按钮非统一组件 | 「海图 · 航路图」纸面航路图：五张统一航路卡（P20-06 海图徽章 + 名称 + 危险度 + 奇观名 + 状态/条件）；选中态 **朱砂「启」印 + 四角黄铜铜钉** + 朱砂描边；未定位/未解锁显示条件与进度并给选中/提示反馈（不吞点击）；详情显示 **奇观名/规则 + 异象池 6 种**、潮汐三档、启航主按钮；快速模式复用同一五图航路并与随机启航同屏；旧色值 61→0 | `screenshots/{before,after,compare}/worldmap_*`、`after/worldmap_locked_*`、`after/worldmap_quick_*`、`after/worldmap_colorblind_960x540.png` |
| 船坞 / 船型（`js/menu.js`） | 船型页用旧分层船壳 + 矢量构件；当前阶/下一阶/解锁进度散落文字；船坞页当前船型仅在部分尺寸显示旧剪影 | 接入 P20-06 **5 船 × 3 阶 15 张**（分包图集 `ships/ship_<kind>_s<1..3>`），船型页 3 阶卡与主立绘切换外观；当前阶/下一阶/材料或局内成长进度/图纸船解锁条件与进度条可视；点击名单只改预览（不改在用船，须点「设为在用」）；船坞页显示当前船高阶外观与当前阶 | `screenshots/{before,after,compare}/shipyard_*`、`shipviewer_*`、`after/shipviewer_locked_390x844.png` |
| 图鉴（`js/menu.js`、`js/design/card.js` 导出 `drawRarityEdge`） | 旧册 10 页签，左栏竖排/竖屏 2×5；条目为旧深底卡，无 P20-04 稀有度边饰；新玩法内容分散在「新潮」 | **16 页签 = 旧册 10 类 + 新玩法 6 类**（契约/异象/奇观/终局/模式/船型），横屏 8×2 / 竖屏 4×4，页签高 44px、选中纸面朱砂态；条目统一旧纸 `PaperCard` + **P20-04 同源四档稀有度边饰**（普通/稀有/史诗/传说，形状+点数双线索）；图标优先 P20-06 图集（武器/被动/道具/进化/契约/异象/地图/模式/船型），旧图鉴图仅兜底；退役条目保留「已退役」朱砂徽标（旧档解锁才出现） | `screenshots/{before,after,compare}/codex_*`、`after/codex_retired_960x540.png`、`after/codex_new_*` |
| 模式选择（`js/menu.js`） | 主菜单两张入口卡只有状态行，未常驻最佳记录与解锁条件；模式面板为旧深色行样式；点模式行只选中不进入 | 入口卡重做：海王试炼/每日潮汐各含 **最佳记录** 与 **解锁条件/进度** + 模式图标（P20-06 图集）；入口卡点击 **1 次**直接进入；模式面板改纸面卡行（图标/难度签/规则/最佳/解锁条件），点行 **2 次点击**（模式牌→行）直接启航；含单人/同屏双人/海王试炼/每日潮汐/无尽/断粮/残躯 | `screenshots/{before,after,compare}/menu_*`、`modes_*` |
| 图集/分包/包体（`tools/assets/build_atlas.mjs`、`js/images.js`、`assets/art/p20/`） | 仅 main 8 张图集（38 帧）；P20-06 全量图标/船阶/海图/异象/Boss 未接入运行时 | 新增 5 个分包图集组：`p20icons`（108 帧）、`ships`（15）、`maps`（5）、`anomalies`（6）、`bosses`（5），源在 `assets/p20/export`（不进包），产物落 `assets/art/p20/atlas`；`Images.ensureP20Group` 对分包组先等 `ensureArtPackage()` 再按需拉图集；`assets/p20/manifest.json` 紧凑序列化省主包体积。主包 248 文件 / 3.9131 MiB，分包 36 文件 / 1.1996 MiB | `evidence/assets-check.txt`、`pack-size.txt`、`atlas-runtime.json`、`check-pack.txt` |

## 2. 关键实现说明

- **海图选择**：五张航路卡始终可点；未知/未解锁点击后选中并写入 `world.notice`（含条件与进度），详情面板同步显示解锁条件与进度条，底部为不可启航的墨线禁用按钮位（点按仍给提示）。潮汐三档仍用原 `tideRects`/`setTide` 存档接口，回归探针通过。奇观数据来自 `SPECTACLES[region.bossId]`（P19-05 单一来源），异象池展示 6 种潮汐异象（名称与 `ANOMALY_ORDER` 同序）。
- **船坞/船型**：`SHIP_KIND` 映射 `CONFIG.ships` 5 个 id 到 P20-06 的 15 张 `ships_stages` 图集帧；未加载/缺失时回退旧船体+矢量构件。`_shipUnlockInfo` 输出条件/进度/比例（线索定位→首通 0/3→首通奖励），在立绘底栏与数值卡显示；`_shipStageProgress` 输出下一阶材料/遗物/局内成长条件与进度。
- **图鉴**：`CODEX_TABS` 16 项；`_codexCard` 复用 `js/design/card.js` 新导出的 `drawRarityEdge`（P20-04 同一函数），旧册 0/1/2/3 页签与生态/海图/成就/新玩法全部切纸面卡；`_renderNewGameplay` 覆盖 6 新页；退役条目逻辑保持原样（`RETIRED_*` + `drawTag('已退役', tone:'danger')`），960×540 紧凑高度下调整行高公式避免末行被裁。
- **模式选择**：`_modeEntryState` 增加 `bestText`/`condText`；`_modeBestText`/`_modeCondText` 覆盖全部模式（海王试炼/每日潮汐/无尽/挑战/双人）；`_entryCardTap` 仍 1 次点击直达；`_modeTap` 行点击返回 `'start'`，实现 2 次点击进入。

## 3. 门禁与证据（全部在最终代码上重跑）

| 检查 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**（语法 120 文件；模块图 120 文件 / 338 条本地 import，缺失 0；模拟器重编译按环境 SKIPPED） | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：主包 248 文件 / 3.91 MB（3.9131 MiB，4,103,149 B，余量 91,155 B）；分包 36 文件 / 1.20 MB（`assets/art`，1,199,610 B） | `evidence/check-pack.txt`、`evidence/pack-size.txt` |
| P20-10 资产图集 | `node tools/assets/build_atlas.mjs --check` | **PASS**（177 帧 / 13 图集 / 7 个 9-slice；新增 5 个分包图集组） | `evidence/assets-check.txt` |
| 图集运行时 | `python3 tools/assets/verify_runtime.py` | **PASS**（`preload/frameOk/nineOk/centerAlpha` 全通过） | `evidence/atlas-runtime.json` |
| 字体缺字 | `node tools/fonts/check_fonts.mjs` | **PASS**（0 缺字；title 56,312B / body 235,212B） | `evidence/check-fonts.txt` |
| 旧样式机检 | `node tools/check_old_style.mjs` | **PASS**：UI 范围旧色值/旧字体/圆团/开发文字/emoji **0**；手写色值 0；全 js 历史 46 处（非本卡范围，较基线 49 减少 3 处 contracts 旧值，worldmap 61→0） | `evidence/check-old-style.txt` |
| P18 门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt` |
| 稳定性回归（完整） | `python3 tools/regress/run.py` | **PASS 650 / 0**（20 局混合模式 + Monkey + 连续 10 局） | `evidence/regress-full.txt` |
| P20-01 探针 | `python3 docs/handoff/P20-01/tools/probe_p20.py` | **PASS 39 / 39** | `evidence/p20-01-probe.txt` |
| P20-04 卡牌探针 | `python3 docs/handoff/P20-04/tools/probe_p20_04.py` | **PASS 81 / 81** | `evidence/p20-04-probe.txt` |
| P20-05 HUD 探针 | `python3 docs/handoff/P20-05/tools/probe_p20_05.py` | **PASS 39 / 39** + 随机 10 帧 | `evidence/p20-05-probe.txt` |
| P20-07 功能探针 | `python3 docs/handoff/P20-07/tools/probe_p20_07.py` | **PASS 138 / 138**（三视口：五图航路/锁定点击反馈/奇观异象池/船型 15 帧与解锁进度/图鉴 16 页签+退役徽标/模式 ≤2 次点击/触控 ≥44/无横向溢出/色弱可辨） | `evidence/p20-07-probe.json`、`p20-07-probe.txt` |
| P20-10 快照回归 | `python3 tools/ui_snapshots/run.py` | **PASS 18 / 18**（6 屏 × 3 视口，changed=0.0000% mean=0.000，字体 serif/sans 均 true） | `evidence/snapshots.txt`、`snapshots-result.json` |
| P20-10 快照自测 | `python3 tools/ui_snapshots/run.py --self-test` | **PASS**（正常 0 差异；注入标题右移 48px 判定失败 3.6462%） | `evidence/snapshots-selftest.txt` |
| 648 | 未跑 | 未改战斗数值/卡池/发牌权重，按卡面约束留给 P20-13 | — |

### 3.1 P20-10 快照基线重定说明

本轮按卡面要求改了 3 屏外观：**主菜单**（模式入口卡新增最佳/解锁条件）、**船坞**（当前船 P20 外观/阶段）、**海图**（航路图重做）。因此 `tools/ui_snapshots/baseline/` 重定这 3 屏 × 3 视口共 9 张基线（`menu_*`、`shipyard_*`、`worldmap_*`）；`levelup_*`、`hud_*`、`result_*` 9 张保持逐像素不变。重定后回归 18/18 零差异，`--self-test` 注入回退仍被判定失败（未放宽阈值）。

### 3.2 三视口与触控/色弱

- `docs/handoff/P20-07/screenshots/before/`：基线 `99870a3` 独立 worktree 同脚本拍摄；`after/`：本分支同脚本拍摄；`compare/`：24 张左右并排对照（8 个屏幕 × 3 视口）。
- 8 个屏幕：`menu`（主菜单入口卡）、`worldmap`、`worldmap_locked`、`shipyard`、`shipviewer`、`codex_old`（旧册武器页）、`codex_new`（新玩法船型页）、`modes`（模式面板）。
- 额外：`after/worldmap_quick_*`、`after/worldmap_colorblind_960x540.png`、`after/shipviewer_locked_390x844.png`、`after/codex_retired_960x540.png`。
- 探针实测（三视口）：页签/航路卡/入口卡/模式行触控高均 ≥44；所有面板/页签/内容区均在视口内无横向溢出；色弱档 `danger != safe`，选中/未解锁仍保留「启」印 /「未解锁」/「解锁条件」文字与形状线索。

## 4. 残留待拍板 / 未做

1. **图鉴新玩法 6 类命名**：当前落为 契约 / 异象 / 奇观 / 终局 / 模式 / 船型（基于 P20-06 资产分类 + P19-05/P19-06 新玩法）；如产品预期是其它 6 类（如 事件/状态 等），待 lead 定。
2. **船坞与船型页入口**：现有主菜单「船坞」管永久改造+熟练度，五船 × 三阶外观在「船型」查看层展示，船坞内同步显示当前船外观；是否把「船型」改名/并入「船坞」或做二级页签，待 lead 定。
3. **manifest 紧凑序列化**：为保主包 4 MiB 余量（91 KB）把 `assets/p20/manifest.json` 从 pretty 改紧凑；若要求可读性可回退但会占回约 23 KB。
4. **旧样式历史残留**：全 js 仍有 46 处非本卡范围旧色值（artstyle/content/postfx/runEvents 等），未跨 owner 改动。
5. **P19/P20 其他探针产物**：运行 P20-04/05 探针会写回其自身 evidence/截图，已在本分支还原，避免混入本卡提交。
6. **P20-08（@84b6dfb，基于 p19-rc1）未合入**：本卡未改 `js/game.js` 世界层，仅在 `js/worldmap.js` / `js/worldgame.js` 构造参数与 UI 层改动，待 08 合入时如涉及世界层请以本分支 `worldmap.js` 航路图为准再核。
7. **648 未跑**：按卡面留给 P20-13；未改数值/卡池/发牌权重。
8. **视觉手感与文案**：最终由 lead/用户拍板。

## 5. 分支与远端

- 本地分支：`deliver/P20-07`（基于 `p20/integration` @ `99870a3`）。
- 代码提交：`b4b7f800d3eae267b30c5af012ed6aedd2fb98cf`。
- 推送：`GIT_ASKPASS=<临时脚本> GIT_TERMINAL_PROMPT=0 git push -u origin deliver/P20-07`（非 force）成功；`evidence/ls-remote.txt` 保留 `git ls-remote origin refs/heads/deliver/P20-07` 原始输出。
