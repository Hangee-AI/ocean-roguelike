结论：部分 PASS（代码、门禁、三视口布局、局内首帧一致性、旧存档读取、再战/双人回归均通过；「5 秒内真人完成」项按任务书由用户组织真人测试，本轮仅交付流程录屏，真人结果未出，故不代判该项 PASS）

# P21-18 战前备战 2.0：船坞选船 + 初始武器 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：tag `p20-rc2`（annotated tag `47c4d8c`，解引用 commit **`57476088a9e6a3a97fd50ac9813ec3e106ff8cab`**，即任务书 `5747608`）
- 交付分支：`deliver/P21-18`（从 `p20-rc2` 拉出；未推 `main`、未推 `p20/integration`、非 force）
- 代码提交 SHA：**`c8b488cb9dcb6646bff4b6f866a0e517cef4a914`**（`feat(P21-18): 恢复战前备战（船坞选船 + 初始武器）`）
- 改动文件（代码 4 个 + 文档/证据）：
  - `js/menu.js`：新增战前备战层（模式 / 5 船 / 6 个初始武器位 / 本局携带预览 / 返回 / X / 确认出航）；主菜单 `起锚出海`、模式面板选行、两张模式入口卡全部改为先进备战；船型查看层「设为在用」与备战共用 `meta.ship` 并持久化。
  - `js/meta.js`：`nuchaogufan_meta_v1` 新增向后兼容字段 `ship`（旧档缺省帆船）；`setShip()` / `shipId()` / `weaponPool()`；`loadout` 读写逻辑沿用原有上限 2。
  - `js/game.js`：结算页离线「再来一局」改为回菜单并打开战前备战（复用上次模式/船/初始武器，可查看/修改，确认后才出航）；`_toMenu` 关闭备战后残留。
  - `js/worldgame.js`：海图剧情局结算「再来一局」保留本次海域上下文并同样先进备战确认。
  - `docs/review/p21/18/**`（新增证据目录：流程录屏、三视口截图、局内首帧 HUD 对照、旧存档记录、门禁输出、复跑脚本）。
  - `docs/handoff/REPORT_P21-18.md`（本报告）。
- 碰没碰共享文件：
  - **碰了 4 个共享运行时文件**：`js/menu.js`、`js/meta.js`、`js/game.js`、`js/worldgame.js`（均为本任务必需：备战 UI/路由、船与 loadout 落盘、再战入口、海图再战上下文）。
  - **未碰**：`js/config.js`、`js/content.js`、`js/levelup.js`、`js/hud.js`、`js/result.js`、`js/ship.js`、`js/mapGen.js`、`js/fauna.js`、`js/weapons.js`、`assets/**`、`project.config.json`、`docs/release/**`、打包白名单、`tools/**`（证据脚本只放在 `docs/review/p21/18/tools/`）。
  - 无新增货币、无新增船只、无第三个操作按钮（备战页操作仅「返回」「确认出航」+ 通用关闭 X）；未改卡池/抽卡/数值/进化表/平衡。

## 1. 改动说明

### 1.1 出航流程（不再跳过备战）

- 主菜单 `起锚出海` → `Menu.openPrep()`（不再返回 `'start'` 直接进局）。
- 主菜单模式牌打开模式面板选行 / 海王试炼·每日潮汐入口卡 → 都进入 `openPrep()`；在备战页点「模式」行可复用同一模式面板切换模式，选完回到备战（X/点外只关模式面板，仍留在备战）。
- 备战页「确认出航」才返回 `'start'` 交给 `Game.startRun()`；「返回」/ 右上 X 关闭回主菜单，无死路。
- 结算页 `再来一局`（离线）→ `Game._prepareAgain()` → 回菜单并打开备战，沿用上次模式/船/初始武器，确认前可修改；`回船坞` 行为不变。海图剧情局同样保留海域上下文后进备战。
- 联机大厅同房重开分支未改（仍走 `room/rematch` 协议）。

### 1.2 船坞选船

- 备战页展示 5 艘船（帆船 / 撞角船 / 灯船 / 破冰号 / 渔火号），沿用现有 `CONFIG.ships` id 与现有 P20 船体图集/旧船体贴图（`_drawShipStage`，完整模型，锁定态仅压暗+锁标+「未解锁」标签，不改剪影、不重画美术）。
- 图纸船按 `WorldSave.hasBlueprint()` 判定；点击锁定船只切换详情焦点并给出「未解锁 · 解锁条件 · 进度」，不会修改在用船。
- 点击可选船即「设为在用」并写 `meta.ship`；船型查看层 `设为在用` 也写同一字段，主菜单船型牌、船坞预览、备战页三处一致。
- 选中船详情展示特性 / 开局套件 / 航速·转向·船体 / 未解锁条件。

### 1.3 初始武器（接通已有 `loadout`）

- 备战页展示 6 个船坞解锁初始武器位（船首弩 / 引雷桅杆 / 海豚伙伴 / 章鱼幼体 / 寒潮领域 / 唤潮螺）：
  - 未解锁：卡片压暗 +「未解锁 · 船坞」，点击给「未解锁 · 在船坞解锁「节点名」」回执，不伪造成可选。
  - 已解锁：点击 `meta.toggleEquip()` 装上/卸下，上限沿用 `CONFIG.buildFocus.loadoutMax = 2`；满 2 件再点给「本局最多携带 2 把初始武器 · 先卸下一把」回执。
- 「本局携带」预览与 `Game._makePlayer` 完全同口径：舷侧火炮（基础）+ 当前船 `kit` 起步套件 + `meta.loadout`（已解锁）。确认后局内首帧武器与该预览一致。
- 不选额外初始武器也能用默认配置出航（舷侧火炮 + 船型套件）。

### 1.4 存档兼容

- `Meta._save()` 在原 `v/relics/upgrades/loadout` 基础上新增 `ship`，`SAVE_VERSION` 仍为 1；旧档缺 `ship` 字段回落 `'sail'`，不丢遗物/改造/`loadout`。
- 旧键 `ocean_meta_v1` 只读迁移逻辑保留；退役节点 `anchorUnlock → ballistaUnlock` 补发、缺 `loadout` 时按已解锁前 2 件补齐逻辑保留。
- 蓝图船在用但世界档不再持有图纸时，`_normalizeShip()` 回落帆船并同步闭合，避免「看得到选不了 / 选了不生效」。

## 2. 门禁输出（本分支实测）

| 门禁 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**（语法 121 文件；模块图 121 文件 / 346 条本地 import，缺失 0；模拟器重编译因环境无 `douyinide` 标注 SKIPPED） | `docs/review/p21/18/gates/build-gate.txt` |
| `node tools/check_text_values.mjs` | **PASS**（33 项，失败 0） | `docs/review/p21/18/gates/build-gate.txt` |
| `python3 tools/regress/run.py --quick` | **PASS**（521 项，失败 0，含存档/旧档迁移/流程边界/环境/演示层/双人/长线） | `docs/review/p21/18/gates/regress.txt` |
| `python3 tools/ui_snapshots/run.py` | **PASS**（18/18；主菜单抗锯齿级差异 0.0026–0.0039%，在阈值内；其余 0 差异） | `docs/review/p21/18/gates/ui-snapshots.txt` |
| `node server/package-check.mjs` | **PASS**（主包 218 文件 / 3.92 MB，上限 4.00 MB；分包 92 文件 / 1.35 MB） | `docs/review/p21/18/gates/build-gate.txt` |
| `node tools/release-check.mjs --skip-sim` | **PASS**（5/5；模拟器重编译项标注未验证） | `docs/review/p21/18/gates/release-check.txt` |
| `node tools/check_single_source.mjs` | **PASS**（单一数据源全部通过） | `docs/review/p21/18/gates/build-gate.txt` |
| `node tools/check_old_style.mjs` | UI 范围旧色值/旧字体/圆团/开发字/emoji 0 命中 | `docs/review/p21/18/gates/build-gate.txt` |
| `python3 tools/sim/run_sim.py --tag p21-18-648 --out /tmp/p21_18_648.json --workers 4` | **PASS**（648 局：有道具 **90.1%**（89–93）、无道具 **62.3%**（59–63）、依赖差 **27.8pp**（≤30）、errors 0、uniqueCoreBuildsAll 454；与 P20-13 定稿 648 两臂完全一致；流派极差 4.9/8.6pp） | `docs/review/p21/18/gates/648.txt`、`gates/648-results.json` |

> 说明：本环境无 `douyinide`（抖音 IDE），`build-gate` 的模拟器重编译与 console 扫描无法执行，按要求使用 `--skip-sim` 并在证据与上表如实标注；未伪称模拟器已验证。

## 3. 必须验收逐条对照

| # | 验收项 | 结果 | 证据/说明 |
|---|---|---|---|
| 1 | 恢复出航流程：主菜单 `起锚出海` → 战前备战（模式/船/初始武器）→ 确认出航 → 进局；禁止点一次直接跳过备战 | **PASS（自动化+录屏）** | `flow/flow_1280x720.mp4`、`flow/flow_390x844.mp4`；`probe_extra.json` 记录点 `起锚` 后 `showPrep=true`、`scene=menu`，确认后才 `scene=game`；`_entryCardTap`/`_modeTap` 同样先进备战 |
| 2 | `再战` 可复用上次配置，但仍要能看到和修改 | **PASS** | `probe_extra.json.again`：撞角船+船首弩+引雷桅杆结算后点再来一局 → `scene=menu, showPrep=true`，保留 `ship=ram, loadout=[ballista,lightning]`；改灯船后确认进局 `ship=lantern` 且武器按灯船套件+loadout 生效 |
| 3 | 船坞接入：5 艘船（含图纸解锁）可查看、可选择、`设为在用` 与备选用船一致；未解锁态清楚；船体用上一版完整模型，不用剪影 | **PASS** | 三视口截图 `screens/prep_*.png`；`probe_extra.json.shipSync`：船型页设为撞角船 → 备战显示撞角船在用；备战选灯船 → 船型页在用灯船；刷新后仍为灯船。锁定船显示「未解锁」+ 锁标 + 解锁条件/进度；船体走现有 `_drawShipStage` 完整模型（图集/旧贴图），未改 `assets/**`、未用剪影、未重画 |
| 4 | 初始武器：展示已解锁池；接通 `loadout`（上限 2）选 1–2 把；显示「本局携带」预览；确认后局内初始武器完全一致；无只能看不能选的假入口 | **PASS** | `screens/prep_*.png`（锁/可选/已携带三态）、`hud/compare_prep_vs_ingame_1280x720.png`、`hud/verify_firstframe.json`：备战携带 `[broadside, ballista, dolphin]`，局内首帧 `weapons={broadside:1, ballista:1, dolphin:1}`，HUD 构筑条顺序 `broadside/dolphin/ballista` 显示 `炮1 豚1 弩1`；锁定卡点击有回执不改 loadout；满 2 给上限回执 |
| 5 | 正确读取/修改/保存当前 meta 存档中的船与 loadout；旧存档不丢；不选也能用默认配置出航 | **PASS** | `hud/verify_firstframe.json.storage` 含 `loadout` 与 `ship: ship_icebreaker`，刷新后保留；`old-save/old_save_load.json`：`ocean_meta_v1`（无 ship/loadout、含 `anchorUnlock`）迁移后 120 遗物 / 船肋2 / 风帆1 / ballista+lightning 全保留，旧键保留，选撞角船后旧进度仍在；`screens/prep_fresh_390x844.png` 清档默认帆船+舷侧火炮可确认出航 |
| 6 | 320×568 / 390×844 / 1280×720 均可用；返回、关闭、确认无死路；不新增货币和第三操作按钮 | **PASS** | `screens/layout_probe.json`：4 视口（含 960×540）`overlaps=[]`、`out=[]`；`probe_extra.json.lockedAndClose`：模式面板关闭回备战、X 关闭回菜单、返回回菜单；备战页仅返回/确认出航两个操作按钮 + 通用 X；无新货币入口 |
| 7 | 选定船与初始武器在局内真实生效；重开、重启后保留 | **PASS** | `hud/verify_firstframe.json`：`ship=ship_icebreaker, art=shipIcebreakerHull, rule=icebreaker_dash`，武器三项一致；`persistedAfterReload` 保留船与 loadout；`capture_result.json` 桌面/竖屏录屏进局均一致 |
| 8 | 同屏双人流程不破坏 | **PASS** | `probe_extra.json.coop`：备战内切模式到同屏双人并确认 → `players=2`，两船均 `ram`，两套武器均 `broadside/charge/ballista/ram`；`regress --quick` 含 C4 同屏双人 2.0 套件全过 |
| 9 | 旧存档可读 | **PASS** | `old-save/old_save_load.json` + `old-save/old_save_prep_390x844.png`；`regress --quick` 存档门禁 244 项全过（旧档 A/B/C、双开、损坏/未来档等） |
| 10 | 明确点名回归：不再出现「船坞选了但开局没用 / 备战不见了」 | **PASS** | 船：`meta.ship` 持久化 + `Menu` 构造读取 + `currentShipId()` 进 `Game._resetRun`；备战：所有入口转 `openPrep()`，`_toMenu`/结算再战均先经过备战；`probe_extra.json.shipSync` 与 `hud/verify_firstframe.json` 覆盖 |
| 11 | 5 秒内能找到并完成「选船 + 初始武器 → 出航」（真人由用户组织；先交流程录屏） | **待用户真人验证** | 已交 `flow/flow_1280x720.mp4` 与 `flow/flow_390x844.mp4`（起锚 → 点船 → 点初始武器 → 确认出航，共 4 次点击，页面无需滚动/翻页即可见三区与预览）；未伪造真人 5 秒结果，待用户组织真人测试后回填 |
| 12 | 边界：不新增货币、操作按钮、船只；`船坞` 可复用原选船面板但必须接入出航；不把船池做成抽卡 | **PASS** | 未改 `CONFIG.meta.upgrades`/`CONFIG.ships`/货币/卡池；复用现有 `CONFIG.ships` 5 船与船型查看逻辑；初始武器为固定已解锁池点选，无随机抽卡 |

## 4. 不实报与未完成项

- 真人 5 秒实测未在本轮执行：按任务书由用户组织；本轮只交流程录屏与自动化证据，报告首行因此为「部分 PASS」。
- 模拟器重编译/console 扫描未执行：本环境无 `douyinide`，只用 `build-gate --skip-sim` 验证语法与模块图，已在门禁表与证据中标明。
- 船体模型未做美术回归：本任务按要求只按现有船 id 接 `_drawShipStage`（P20 完整模型图集/旧贴图），未改 `assets/**`；模型资产回归由画面线负责。
- 648：已重跑 648 局（见上表），有/无道具胜率、依赖差与 P20-13 定稿一致；本轮未改数值/卡池/发牌，结果未漂移。

## 5. 复跑

```bash
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
python3 tools/regress/run.py --quick
python3 tools/ui_snapshots/run.py
node server/package-check.mjs
python3 docs/review/p21/18/tools/capture_18.py      # 三视口/录屏/HUD 对照/旧档
python3 docs/review/p21/18/tools/probe_extra_18.py  # 船型同步/再战/双人/锁定/关闭
```

- 推送：已推送 `origin/deliver/P21-18`（非 force；未推 `main` / `p20/integration`）；PAT 仅经临时 `GIT_ASKPASS` 注入，未落盘、未进 remote URL / commit message / 本报告 / 日志，脚本用后已删除。远程证明见 `docs/review/p21/18/ls-remote.txt`（记录代码+证据提交 `d6db582` 已上远端；本报告补录提交见 `git log -1`）。
