# 《怒潮孤帆》P21 全屏质量审计 · 初版（基线 p20-rc2）

- 状态：**初版 / 基线已扫**（待 P21 可玩包出来后正式复扫）
- 分支：`deliver/P21-14`（从 `p20-rc2` @ `5747608` 单独拉出；未改 `js/**`、`assets/**`、`tools/**`、`project.config.json`）
- 矩阵与脚本：`docs/review/p21/14/matrix.md`、`docs/review/p21/14/tools/probe_p21_14.py`、`docs/review/p21/14/issue-template.md`
- 基线证据：`docs/review/p21/14/baseline/evidence/`、`docs/review/p21/14/baseline/screens/`
- 口径：P0 阻塞（R0 内报）；P1 须在 R1 内修；P2 可排期；同一条不跨级别重复；测不了写 BLOCKED，不用“看起来正常”代替。

## 0. 一句话结论

**未发现 P0 阻塞**；三视口全流程（启动→主菜单→海图/剧情卡→选船→图鉴/设置→一局→暂停/继续→契约→升级→进化→船体成长→Boss→结算→重试→模式/Boss Rush）可走通，0 console/page 错误、0 请求失败、0 占位文字、153 张运行图全 ready、包体 PASS、性能与 P20 基线同量级。  
**基线发现 5 条 P1**（其中 2 条 320×568 必需视口布局/热区问题、1 条 320 HUD 重叠、以及 P21-10 已在审计线定位并部分修复的 2 条跨批问题）和 **3 条 P2**。P0/P1 尚未清零，按任务书 **不做 5 人盲测**。

---

## P0（阻塞）

无。未发现白屏、崩溃、主循环停止、存档丢失、无法开始/结算/返回主流程。

---

## P1（R1 内修）

### P21-14-01 [P1] 320×568 升级三选：重抽按钮出屏（y=574 > 568），不可点

- 状态：**OPEN**（基线 p20-rc2；待主线前端修）
- 视口：**320×568**（390×844 / 1280×720 通过）
- 复现（≤6 步）：
  1. 320×568 视口启动，进入任意一局。
  2. 触发升级三选（或直接打开升级面板：`g._openChoices(p)`）。
  3. 看三张卡下方：重抽按钮不在屏幕内（实际 y=574，高 34，视口高 568）。
  4. 尝试点击屏幕底部：无命中（`hits` 全为 `null`，`elementFromPoint` 无 canvas 命中）。
- 期望：重抽按钮（或卡内重抽入口）在 320×568 屏内，有效热区 ≥44px，三张卡与按钮均不越界。
- 实际（基线）：`reroll={x:80,y:574,w:160,h:34}`；`inBounds=false`，`blocked=true`；截图第三张卡贴底（card2 y=440,h=126→566/568，仅 2px 余量）。
- 证据：
  - `docs/review/p21/14/baseline/screens/320x568_11_levelup.png`
  - `docs/review/p21/14/baseline/evidence/probe-baseline.json` → `views[0].screens["升级三选"]`
  - 代码：`js/levelup.js:286-311`（`_layout()` stacked 分支：`rowH = Math.max(126, ...)` 下限把总高顶出 `320×568`，`_rerollBtn.y` 落在屏外）；`js/levelup.js:509-525`（命中区）
- 玩家影响：小屏（320×568 是目标视口）无法使用每局唯一一次免费重抽；第三张卡贴边易误触。
- 建议修法（无新功能）：`stacked` 分支按 `room` 计算 `rowH` 下限从 126 改 `Math.max(112, ...)` 或 `top` 上移/`bottomGap` 收紧，保证 `_rerollBtn.y + _rerollBtn.h <= h - 6`；同时 card2 底部留 ≥6px。需补 320×568 回归（本探针已覆盖）。
- 建议 owner：主线前端（levelup/UI）

### P21-14-02 [P1] 320×568 局内 HUD：暂停键与冲刺热区重叠（28×24），点按暗示冲突

- 状态：**OPEN**（基线 p20-rc2；待主线前端修）
- 视口：**320×568**（390×844 / 1280×720 通过）
- 复现（≤6 步）：
  1. 320×568 视口进入一局。
  2. 看屏幕下方中央：暂停纸签（52×24 视觉，44 有效高）位于 x=120..172, y=506..530。
  3. 右侧冲刺圆按钮命中框（48×48）位于 x=144..192, y=492..540；两者在 x=144..172 / y=506..530 重叠。
  4. 点击重叠区域：UI 上暂停与冲刺叠在一起；`onTap` 先判暂停（`game.js:336`），冲刺区在该处点不到但视觉仍像可点。
- 期望：320×568 下暂停、冲刺、技能、摇杆互不遮挡且热区 ≥44。
- 实际（基线）：`overlaps=[["pause","zone:dash"]]`；截图可见暂停纸签压在冲刺键左侧。
- 证据：
  - `docs/review/p21/14/baseline/screens/320x568_08_game_start.png`
  - `docs/review/p21/14/baseline/evidence/probe-baseline.json` → `views[0].screens["局内HUD"]`
  - 代码：`js/game.js:815-821`（竖屏暂停 `x = sw/2 - 26 - 14`，在 390 宽时为 155..207；在 320 宽时为 120..172）；`js/actions.js:109-113`（窄屏冲刺 `x=w-152, y=h-52, r=24`，320 宽时中心 168，左缘 144）；P20-14 只修了 390 宽。
- 玩家影响：小屏上冲刺键左侧被暂停覆盖，战斗中容易误触暂停；视觉层级混淆。
- 建议修法：暂停键在 `sw <= 340` 时左移/下移（如 `x = 14` 左侧，或 `y = sh - 100` 上方），保证与 dash `r+6` 包络至少 4px 间隔；绘制与 `_pauseBtnRect` 共用同一几何。
- 建议 owner：主线前端（game/hud/actions）

### P21-14-03 [P1] 320×568 混合战斗 HUD：Boss 预警与摇杆热区重叠 3 处

- 状态：**OPEN**（基线 p20-12 → p20-rc2 复跑；待主线前端修）
- 视口：**320×568**（390×844 / 1280×720 overlap=0）
- 复现（≤6 步）：
  1. 320×568 视口进入一局，构造混合战斗场景（满武器/状态/Boss 预警/撤离倒计时/摇杆）。
  2. 运行 `python3 tools/p19_08_overlap.py --viewports 320x568,390x844,1280x720 --out-dir docs/review/p21/14/baseline/evidence/overlap`。
  3. 320×568 报 `overlap=3`，`byPair={"boss_warning×joystick":3}`；390/1280 为 0。
  4. 截图可见 Boss 预警/血条区压到左侧摇杆包络。
- 期望：三视口 overlap=0（与 P19-08 / P20-14 同口径）。
- 实际（基线）：320×568 3 处 `boss_warning×joystick`。
- 证据：
  - `docs/review/p21/14/baseline/evidence/overlap/overlap-summary.json`
  - `docs/review/p21/14/baseline/evidence/overlap/overlap-320x568.json` 及同目录截图
  - 代码：Boss 预警/血条与摇杆布局（`js/hud.js` 的 `_topBannerY`/Boss 条定位与 `js/actions.js` 竖屏摇杆/按钮几何）；P20-12 只覆盖 390/960/1280，320 是 P21 新增必需视口。
- 玩家影响：小屏躲 Boss 预警时摇杆/预警视觉互压，降低可读性。
- 建议修法：把 P21 三视口（含 320×568）纳入 `p19_08_overlap.py` 常规回归；320 竖屏 Boss 条/预警上移或缩宽，避让左下摇杆包络（与 P20-14 的 390 方案同源，按 320 的 `safe`/按钮几何重算）。
- 建议 owner：主线前端（hud/actions）

### P21-14-04 [P1] 船型「设为在用」重开页面后回退帆船（与 P21-10 P1-2 同一问题）

- 状态：**P21-10 分支已修（待合流复验）**；P21-14 基线复现三视口全 FAIL
- 视口：320×568 / 390×844 / 1280×720
- 复现（≤6 步）：见 `docs/audit/P21-10-audit.md` P1-2（选撞角船「设为在用」→ 刷新/重开 → `currentShipId()` 变回 `sail`）。
- 证据：`docs/review/p21/14/baseline/evidence/probe-baseline.json` → 三视口 `shipPersistenceAfterReload={selectedShip:0,current:"sail"}`；修复分支 `deliver/P21-10` 探针 `shipAfterReload.current=ram`。
- 建议 owner：主线前端（P21-10 已实现，合流后复验三视口）。

### P21-14-05 [P1] Boss Rush 解锁文案自相矛盾 + 首小时主菜单「下一步」为熟练度 XP（与 P21-10 P1-3/P1-4 同项）

- 状态：**OPEN**（P21-10 已出精确方案，待主线接线）
- 视口：三视口一致（基线探针均记录）
- 复现（≤6 步）：
  1. 清档启动，主菜单看「下一步」条：`帆船 Lv1→Lv2 · 0/100 解锁「青帆」`。
  2. 看「海王试炼」入口卡：状态 `已解锁`，同卡 `condText=解锁条件：通关任意海图 1 次（0/1）`，点击可直接进入。
  3. 首局结算只显示 `nextStep` 单条；没有 3 个“下一局可解锁/尝试”目标。
- 期望：Boss Rush 文案与真实门槛一致；首局后展示 ≥3 具体目标（新起手/新契约/新改造）。
- 证据：`docs/review/p21/14/baseline/evidence/probe-baseline.json` → 每视口 `notes.nextUnlock` / `notes.bossRushEntry` / `screens["结算按钮"].nextStep`；`js/menu.js:2413-2467, 4225-4264`；`js/codexdata.js:600`。
- 建议 owner：主线 UI/玩法；方案与精确 diff 见 `docs/audit/P21-10-audit.md` P1-3/P1-4/§4.2。

---

## P2（可排期）

### P21-14-06 [P2] 图鉴「新潮」页签与武器/进化/道具/生态/契约/模式等页重复；模式面板与主菜单入口卡重复列海王试炼/每日潮汐

- 状态：OPEN（待主线，减法项）
- 证据：基线图鉴截图 `*_03_codex_tab9.png` 与 `*_03_codex_tab0/3/11.png` 内容重复；`js/menu.js:135-143, 371-389, 4111-4134, 5761-5843`。
- 建议：见 `docs/audit/P21-10-audit.md` P2-1/P2-2（合并页签/去重入口，需同步 P20-07 探针的 16 页与 7 行断言）。

### P21-14-07 [P2] 每日目标三条均为累计次数/击杀（纯数值 grind），奖励仅遗物

- 状态：OPEN（待主线）
- 证据：`js/daily.js:13-18`（今日 3 局 / 击杀 60 / 单局进化 1 次）。
- 建议：见 `docs/audit/P21-10-audit.md` P2-3（换一条机制目标：接任意契约/用 2 种流派）。

### P21-14-08 [P2] 联机未配置时大厅仍显示「对战 PvP」可切换，点击动作才提示「联机未配置」

- 状态：OPEN（基线观察；有明确回执，非静默，列 P2）
- 证据：`js/menu.js:833-853, 4765-4768`；`probe-baseline.json` 未报 blocked/死点击，离线回归 quick 通过。
- 建议：未配置 `wss` 时把 PvP 开关灰显并统一提示，避免玩家先切模式再被拒。

### 说明：已复核无问题的项

- **占位/开发文字**：逐屏 `fillText` 扫描（`TODO/FIXME/占位/未实现/敬请/开发中/测试版/undefined/NaN/[object ]/null/待补`）**0 命中**；旧版首页版本号/种子已移除（`menu.js:2521`）。法律页【】主体信息属合规上线前替换项，本轮按任务书不做合规，不列入。
- **坏图缺图**：153 张运行图全部 `__ready`，0 请求失败；`assets:check` / `assets:verify_runtime` PASS。
- **缺字**：`npm run check:fonts` → 0 缺字（全字符表 + 标题硬样本）。
- **无法返回页面**：剧情卡按钮、船型关闭、图鉴关闭、设置关闭、暂停继续、Boss Rush 回菜单、结算「再来一局」均真实点击通过。
- **安全区**：模拟 top=47/bottom=34 后主菜单按钮无越界（坐标为安全区局部坐标）。
- **无独特规则模式**：solo/coop/endless/no_supply/bare_hull/boss_rush/daily_tide 均有独立规则（P21-10 audit §3）。

---

## 基线门禁 / 性能 / 包体 / 稳定性（p20-rc2 实跑）

| 项 | 结果 | 证据 |
|---|---|---|
| 构建门禁 `--skip-sim` | PASS（121 文件 / 346 import，缺失 0；重编译/console 扫描 SKIPPED：本环境无 douyinide） | `baseline/evidence/build-gate.txt` |
| 文案数值 | PASS 33 / 0 | `baseline/evidence/check-text.txt` |
| 包体 | PASS（主包 218 文件 / 3.90 MB ≤4.00 MB；分包 92 文件 / 1.35 MB；忽略 24/24） | `baseline/evidence/check-pack.txt` |
| 资源图集 | PASS（177 帧 / 13 图集 / 7 九宫格） | `baseline/evidence/assets-check.txt` |
| 字体缺字 | PASS（0 缺字） | `baseline/evidence/check-fonts.txt` |
| P20 守护 | PASS | `baseline/evidence/p20-guards.txt` |
| 三视口全流程探针 | 234/240 检查通过；6 FAIL 归并为 P1-01/02/04（三视口持久化） | `baseline/evidence/probe-baseline.json` |
| HUD 重叠 | 320×568 FAIL 3（boss_warning×joystick）；390/1280 PASS 0 | `baseline/evidence/overlap/overlap-summary.json` |
| 性能（同机 SwiftShader 960×540，scan11 满武器+Boss+风暴） | high FPS 2.32 / avg 431.58ms / tex 16.95MB / heap 12.5MB；low FPS 5.43 / avg 184.09ms / tex 13.37MB / heap 11.6MB；0 errors | `baseline/evidence/perf-baseline.json`（P20-13 定稿 high 2.273 FPS/low 5.309 FPS 同量级；正式扫用同机复跑比保持率 ≥95%） |
| 稳定性 quick | regress --quick **521/0**（含旧档迁移/损坏档/切后台/断网入口） | `baseline/evidence/regress-quick.txt` |
| 稳定性 5 局烟测 | 连续 5 局（每局 15s、暂停/后台回调）**5/5**，career runs 1→5，errors 0 | `baseline/evidence/stability-5runs.json` |
| 稳定性 full | **未跑完（如实）**：环境时间内停在 `[4] 20 局混合模式` 第 2 局，已中止；不冒充 650/0，正式扫重跑 | — |
| 5人盲测 | **未做 / 不开始**：P0/P1 未清零（任务书要求 P0/P1 清零后） | 本条 |

## BLOCKED / 未测项（如实）

1. **模拟器重编译 / console 扫描**：BLOCKED（本环境无 `douyinide`；`build-gate --skip-sim` 如实 SKIPPED）。
2. **正式 P21 可玩包全流程/性能/包体**：BLOCKED 于 P21 可玩包（当前仅 p20-rc2 基线；等包出来后按 `matrix.md §6` 复扫并回填本文件）。
3. **真机安全区/触控**：本轮不做 AppID/真机/商店/合规；以 3 视口浏览器 + 模拟 safe top/bottom 代替，真机待后续任务。
4. **连续 5 局/强杀恢复**：连续 5 局烟测 5/5 通过（`stability-5runs.json`）；强杀恢复/旧档由 regress --quick 521/0 覆盖；完整 650 项基线未跑完（中止于 [4] 第 2 局），正式包需重跑完整档。

## 修复状态汇总

| 编号 | 级别 | 问题 | owner | 状态 |
|---|---|---|---|---|
| P21-14-01 | P1 | 320×568 升级三选重抽出屏 | 主线前端 | OPEN（基线） |
| P21-14-02 | P1 | 320×568 暂停×冲刺重叠 | 主线前端 | OPEN（基线） |
| P21-14-03 | P1 | 320×568 Boss 预警×摇杆重叠 3 处 | 主线前端 | OPEN（基线） |
| P21-14-04 | P1 | 船型选择重开不持久 | 主线前端 | P21-10 已修，待合流复验 |
| P21-14-05 | P1 | Boss Rush 文案矛盾 + 首小时下一步单条/刷 XP | 主线 UI/玩法 | OPEN（P21-10 方案待接线） |
| P21-14-06 | P2 | 新潮页/模式入口重复 | 主线 UI | OPEN |
| P21-14-07 | P2 | 每日目标纯 grind | 主线玩法 | OPEN |
| P21-14-08 | P2 | 联机未配置仍显示 PvP 可切 | 主线 UI | OPEN |

> 本文件为初版；正式 P21 包扫完后按同一编号更新状态，P0/P1 清零后才进入 5 人盲测。
