碰共享文件：改了 `js/hud.js`（新增开局 0.3–5.4s 操作提示 `_renderOpeningCue`，仅屏幕层绘制）、`js/game.js`（`hudExtra()` 增加只读字段 `runT`，不改主循环/数值/抽卡/升级/进化逻辑）；`js/menu.js`、`js/menubg.js` 为主菜单 UI/壁纸。必须改的原因：首屏 3 秒操作提示需要读局时并绘制在 HUD 层；主菜单主视觉动态化在菜单壁纸层完成。

# P21-11 第一眼工程 · 交付报告（图标 / 主菜单 / 开场 / 首屏）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：tag `p20-rc2`（commit `5747608`）
- 分支：`deliver/P21-11`
- 代码提交 SHA：`d882ef568e769ff108b88146c64da600148c3d67`（`feat(P21-11): 第一眼工程——主视觉主菜单、唯一「出发」、首屏操作提示与应用图标`）
- 推送：已推送 `deliver/P21-11`（非 force；未推 `main`/`p20/integration`）；`git ls-remote` 见 `docs/review/p21/11/ls-remote.txt`；PAT 仅经临时 `GIT_ASKPASS` 使用，未落 remote URL / commit / 报告 / 日志。
- 证据：`docs/review/p21/11/`（`screens/` 三视口+两桌面、`compare/` 新旧对比、`icons/` 图标集、`verify_11.json` 自证、`gates/` 门禁输出、`tools/` 复跑脚本）

## v1.1 口径变更（用户实机反馈：画风要暗黑系 / 背景要之前那个 / 旧船模型没用上）

- 追加代码提交 SHA：`4c0d131c275826ab5b91beb7a6df9a6582c786ca`（`feat(P21-11 v1.1): 视觉回归P19暗黑电影感主视觉/黑金墨面板/复用旧完整船体模型`），已推送 `deliver/P21-11`。
- 视觉回归：主菜单壁纸改回 **P19 暗黑电影感** 的 `assets/keyart.jpg` 全屏英雄船主视觉（`menubg._drawA/_keyart/_buildScrim`：焦点裁切 + 体积光 + 水面光斑 + 浪线 + 鱼群/斜雨），保留低频镜头漂移，不做提亮；不使用任何浅色纸卡当主视觉。
- 主菜单 UI 改黑金/墨海：标题直接压在左侧墨色渐变上（骨白衬线 + 朱砂印 + 黄铜刻度），控制台为深墨面板 + 黄铜描边（`design/tokens.js` 的 `paper*` 语义整体映射到深墨/黄铜/骨白，不再输出米白纸面）；「手记」抽屉同步暗色。
- 旧资产复用：`assets/keyart.jpg` / `keyart_1024.jpg` 均保留未覆盖；主菜单英雄船使用旧 keyart 完整船体；`_drawShipStage` 改为**优先绘制上一版完整船体模型** `assets/sprites/ship_{main,ram,lantern,icebreaker,fisher}_hull.png`（原色完整模型 + 矢量帆/索具/阶位构件），P20 128px 扁平阶位图降为兜底；主菜单控制台、船坞、选船均出现上一版完整船体模型（船坞预览放大到 144px；不再用单色剪影 `_iconSprite`）。
- 证据更新：`docs/review/p21/11/screens/` 全部由 v1.1 重新实跑采集；新增 `compare/v11_menu_vs_p19_1280x720.png`（对比 P19 暗黑基线）与更新后的 `compare/menu_before_after_*.png`；`verify_11.json` 复核 5 视口：主按钮 1、次入口 2、按钮在屏内、1 次点击进局。
- 门禁：build-gate PASS、check:text 33/0 PASS、check:pack PASS（主包 3.91MB/218 文件 ≤4MB）、ui_snapshots 18/18 PASS（按 v1.1 暗色重定基线）。
- 未做/边界：不伪造盲测；应用图标沿用 dark keyart 船体（`docs/review/p21/11/icons/`）；主菜单不含未实装玩法。

## 0. 一句话结论（v1.0 记录，v1.1 见上）

主菜单换为 keyart 主视觉（船/风暴/海面/灯塔）+ 动态海面/灯火/扫光/鱼群/雨丝/镜头漂移；唯一首要按钮「出发」+ 2 个次要入口（海图/船坞），其余收进「手记」抽屉；首屏 1 秒内可见船、鱼群与「拖动转向 · 自动开炮 · 冲撞/技能」纸签；应用图标 10 尺寸成套交付；门禁全 PASS，18/18 UI 快照通过。

## 1. 交付逐条对照

| 任务要求 | 交付 | 证据 | 判定 |
|---|---|---|---|
| 应用图标 1 套（多尺寸适配） | `docs/review/p21/11/icons/icon_{1024,512,256,192,180,128,96,64,48,32}.png` + `icons-manifest.json` + `preview_sheet.png`，由 `tools/build_app_icons.py` 从 keyart/孤帆+铜环+朱砂印生成 | `docs/review/p21/11/icons/` | 完成（应用图标用于平台后台上传，本轮不做 AppID/商店；未打进小游戏主包，包体零增长） |
| 主菜单主视觉：船/海/风暴/灯塔视觉中心 | `js/menubg.js` `_heroRect/_drawInkSea` 使用 keyart 满屏裁切（横屏满高、竖屏以船为中心裁切），叠右上海面灯塔塔身/扫光/远雾 | `screens/menu_1280x720.png`、`menu_390x844.png` | 完成 |
| 清晰游戏名 + 唯一首要按钮「出发」+ 最多 2 个次要入口 | 标题纸签「怒潮孤帆 / 三分钟一潮 · 活着回港，才算赢」；主按钮 id=`start` 文案「出发」；次要入口仅「海图」「船坞」；旧两张模式入口卡、下一步提示条、右上 4 个低频入口全部收进「手记 · 图鉴 / 联机 / 设置」抽屉，功能不丢 | `verify_11.json`（5 视口 `primaryCount=1, secondaryCount=2, buttonsInView=true`）；`screens/more_*.png` | 完成 |
| 主菜单音乐 / 环境动效 | 既有 `js/audio.js` 菜单分层 BGM（menu 段）+ 环境海鸣/钟声；新增壁纸逐帧动效：镜头缩放/漂移、3 层浪线、灯焰呼吸、灯塔扫光、鱼群剪影、雨丝、海雾、live 灯塔剪影 | `js/menubg.js`；`compare/menu_before_after_*.png` | 完成 |
| 首屏 3 秒内出现船、鱼群/海浪、可操作提示 | 实测进局 0.93s 帧：`fish=24`、船可见、操作纸签已显示（`拖动转向 · 自动开炮 · 冲撞 / 技能`）；`opening_*.png` | `verify_11.json`、`screens/opening_1280x720.png`、`opening_390x844.png` | 完成 |
| 取消满屏说明字 / 开发提示 | 主菜单移除英文 kicker `DEEP SEA ROGUELIKE · 第二章`→「墨海手记 · 第二章」、移除 `ENTER THE SEA` 英文副标、移除「下一步」等级提示条与开发向状态条；首屏只在底部给单行纸签提示，不铺满屏说明 | `screens/menu_*.png`、`screens/opening_*.png` | 完成 |
| 第一次看到知道「左右转、自动开炮、冲撞/技能」 | 操作纸签三条明示；既有点击/摇杆/动作轴按钮保留 | `screens/opening_*.png` | 完成 |
| 主菜单/海图/选船至少 3 屏连贯视觉语言 | 主菜单（纸签+墨海+黄铜）/ 海图（旧纸航海图+朱砂印）/ 船坞·船型（深墨+黄铜细框）沿用 P20「墨海手记」令牌，无第三套画风；未加入未实装玩法 | `screens/menu_*`、`worldmap_*`、`shipyard_*` | 完成（细节统一与英文 kicker 清理在 P21-13 继续） |
| 可直接拿给人看的战斗截图 | `screens/battle_1280x720.png`、`battle_320x568.png`（相机聚焦 1.3×、玩家船居中、鱼群/弹丸/UI 同屏） | `screens/battle_*.png`、`compare/battle_before_after_1280x720.png` | 完成（“加粒子/层级重构”在 P21-12 做） |
| 首屏/主菜单动态化，不能是静态贴图 | 见上，壁纸逐帧绘制动态层；非静态贴图 | `js/menubg.js`；`compare/menu_before_after_*.png` | 完成 |
| 主菜单到开局 ≤2 次点击 | 实测 1 次真实点击「出发」即 `scene=game` | `verify_11.json`（5 视口 `clicksToStart=1`） | 完成 |
| 3 种手机视口不裁切不留黑边 | 390×844 / 375×667 / 320×568：canvas 与视口等大、`scrollWidth/scrollHeight` 等于视口、按钮全在视口内；横屏 1280×720 / 960×540 同样 | `verify_11.json`、`compare/menu_three_phone_viewports.png` | 完成 |
| 5 人盲测（≥4/5 想试/像成品/选新 UI） | **未造玩家数据**：真人盲测由主责约人；本卡只提供截图与视口自证 | `docs/review/p21/11/` | 待真人盲测（BLOCKED-外部） |

## 2. 改动文件

| 文件 | 改动 |
|---|---|
| `js/menubg.js` | `_heroRect()` 新增：横屏满高裁切（无黑边）以船为焦点；竖屏以船为中心裁切；`_drawInkSea()` 改为 keyart + 动态灯塔/扫光/灯焰/海雾/浪线/鱼群/雨丝/暗角；保留无图时旧墨海兜底 |
| `js/menu.js` | 新主菜单布局：`_menuDeck()` 统一横竖屏纸面控制台；唯一主按钮「出发」+ 次要「海图」「船坞」+「手记」；`_layoutMore/_renderMore/_moreTap` 收纳图鉴/联机/海王试炼/每日潮汐/船型/模式/今日/最佳/须知/设置；旧入口卡/下一步条/首屏低频工具行不再常驻；`_secondaryPlate()` 用 `SecondaryButton`；标题中去英文 kicker；`_renderDeck/_floatingDeck` 绘配置行 |
| `js/hud.js` | 新增 `_renderOpeningCue()`（0.35s 淡入 / 5.4s 淡出，单行纸签，横竖屏自动居中避让） |
| `js/game.js` | `hudExtra()` 只增加只读字段 `runT: this.director.time`，供首屏提示计时；不改主循环/数值/抽卡/升级/进化逻辑 |
| `tools/p21_capture.py` | 新增验收截图采集脚本（11/13/12 可复用） |
| `tools/ui_snapshots/baseline/*.png` | 按新主菜单/首屏重定 18 张 UI 快照基线（`run.py --update`）后 `run.py` 18/18 PASS、`--self-test` PASS |
| `docs/review/p21/11/**` | 截图、对比、图标、自证 JSON、门禁输出、复跑脚本 |
| `docs/handoff/REPORT_P21-11.md` | 本报告 |

未改 `js/config.js`、`js/content.js`、`js/levelup.js`、`js/result.js`、数值/碰撞/发牌/掉落/联机逻辑。

## 3. 门禁输出

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 121 文件；模块图 121/346，缺失 0 | `docs/review/p21/11/gates/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `docs/review/p21/11/gates/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：忽略规则 24/24；主包 218 文件 / **3.91 MB**（≤4.00 MB）；分包 92 文件 / 1.35 MB | `docs/review/p21/11/gates/check-pack.txt` |
| UI 快照 | `python3 tools/ui_snapshots/run.py` | **PASS 18/18**（6 屏 × 3 视口）；`--self-test` PASS（注入标题右移可触发失败） | `docs/review/p21/11/gates/ui-snapshots.txt` |
| 首屏/视口自证 | `python3 docs/review/p21/11/tools/verify_11.py` | 5 视口全过：canvas 满屏、scroll 无溢出、按钮在屏内、主按钮 1、次入口 2、点击 1 次进局、0.93s 有船/24 鱼/提示 | `docs/review/p21/11/verify_11.json` |

## 4. 残余与说明

- 真人盲测（5 名未接触者）按分工由主责约人，本卡不伪造数据。
- 应用图标交付在 `docs/review/p21/11/icons/`（不进入小游戏运行时包，避免占用 4MB 主包；平台图标后台上传不在本轮范围）。
- 首屏仍有 P20 已有海图引入标题（珊瑚礁湖）与 3s 新手纸签；非满屏说明，P21-13 统一动效/清理开发痕迹时一并复核。
- 旧截图仅在 `compare/` 作为 before 对照使用，当前版本截图全部由本次 `tools/p21_capture.py` 重新采集。
