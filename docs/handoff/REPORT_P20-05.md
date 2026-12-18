# P20-05 战斗 HUD 与局内可读性重生 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P20-01` @ `372a0e9`（任务约定：若 `deliver/P20-04` 未推则回退到 01。推送前 `git ls-remote --heads origin` 只有 `deliver/P20-01`（`372a0e9`）与 `deliver/P20-03`（`da88dde`），不存在 `deliver/P20-04`；因此本分支基于 **`deliver/P20-01` @ `372a0e9`**）
- 分支：`deliver/P20-05`
- 对照基线：`p19-rc1`（tag `0942d67` / commit `09c3b8a`）——仅用于旧版截图与性能 95% 门槛
- 证据目录：`docs/handoff/P20-05/evidence/`
- 截图目录：`docs/handoff/P20-05/screenshots/`（`before/` = P20-01 基线；`after_*` = 本分支；`compare/` = 同机位并排）
- 工具：`docs/handoff/P20-05/tools/{probe_p20_05.py,capture_p20_05.py,perf_mem_p20_05.py}`
- PAT 仅通过临时 `GIT_ASKPASS` 注入（Username→`x-access-token`，Password→token）；推送前已确认本地 `.git/config` 无残留 `credential.helper`，remote URL 不含 token

## 0. 结论

在 P20-01 的令牌（`js/design/tokens.js`）与组件（`js/design/components.js`）上完成战斗 HUD 重生与局内可读性统一：左上船徽/血条/等级、底部 Boss 区 Boss 条、右上精简计时/击杀、底部左摇杆提示/右动作键、安全区适配与镜头缩放隔离；HUD 旧黑矩形/黑底小字全部换成「墨海手记」黄铜刻度牌 + 旧纸签；局内拾取物/敌弹/玩家子弹/可互动物/预警统一形状与描边语言，并接上 P19-08 的色弱冗余（形状 + 线型 + 文字，不只靠颜色）；低画质保留全部危险预警与可拾取物且不引入全屏模糊/压暗遮罩。

门禁：`build-gate --skip-sim` PASS（117 文件 / 325 import）、`check:text` 33/0、`check:pack` 281 文件 **3.89MB**（≤4MB）、`p18_gate` 22/0/0、`regress` **650/0**、P20-01 探针 39/39、P20-05 探针 **39/39 + 安全区 1/1**；性能三视口高画质 FPS 100.0–100.9%、低画质 98.1%，公平预热口径内存保持率 98.6–99.3%（均 ≥95%）。

## 1. 新版式说明

### 1.1 四区版式（安全区内，`renderScreen` 接收扣除安全区后的 `sw × sh`）

| 区域 | 内容与规格 | 交互/安全 |
|---|---|---|
| 左上：船徽/血条/等级 | 船徽：黄铜切角方牌 + 帆船剪影 + 8 向罗盘刻度 + 3 阶铜点（`ship.stage`），低血外圈朱砂呼吸；船徽右侧血条（`Bar` 黄铜刻度 10 格）+ 经验条（黄铜）；下一行 `Lv N` 纸签（小标题 + 大数值）与阶段纸签；状态徽章行（P19-08 形状/线型/文字）；道具纸签槽；构筑纸签条（2 行内）；buff 纸签；异象卡下移到左侧列之下 | 道具槽保留 44px 命中（`_tapItem` 上下补热区）；`lvTag` / 状态 / 构筑均在安全区内；不再与异象卡叠字 |
| Boss 区：Boss 条 | **统一放底部**：横屏底部中央（宽 300 / 高 48，左摇杆与右动作键之间）；竖屏底部通栏（`w-24 × 46`，操作键上方）。黄铜切角牌 + 头像切角框 + Boss 名纸签 + 百分比 + 4 段血条 + 黄铜刻度 + 暴怒阈值标线 + 力竭/新招式文案；顶部留给 Boss 预警与事件横幅 | 竖屏 y=`h-162`（底边 `h-116`，摇杆提示顶 `h-110`，动作键顶 `h-98` 不重叠）；横屏 y=`h-72`，不压动作键/摇杆；与进化标题、撤离倒计时、横幅互斥避让 |
| 右上：精简信息 | 只留「击杀 / 计时」两列，中间黄铜竖线；小标题 9px + 等宽数值（击杀 18–20px、计时 15–16px）；小地图缩为 132px（短屏 82 / 竖屏 88）并紧跟其下；临时事件只在 ≤10s 时出一枚纸签；击杀流/连杀/横幅全部纸签 | 纸签右对齐到安全区右缘 14px；击杀流自动在 Boss/演出期间隐藏 |
| 底部操作 | 左下常驻黄铜罗盘摇杆提示（真正拖动仍为全屏浮动摇杆，输入几何不变）；右下动作按钮：黄铜盘 + 12 刻度 + 径向冷却 + 状态纸签（`就绪 / 冷却 Ns / 沉船`）；旧操作保留蓄力键与三态纸签 | 触控热区与 `controlLayout` 同源：冲刺 Ø48、大招 Ø56、蓄力 Ø56，均 ≥44；安全区偏移由 `_updateActionZones` 同步 |

### 1.2 安全区与镜头稳定性

- 安全区：Game 仍在 UI 阶段 `ctx.translate(sa.left, sa.top)` 并以 `sw = viewW - left - right`、`sh = viewH - top - bottom` 重设 `viewW/viewH`；HUD 所有布局/绘制/触控都基于 `sw×sh`。专项探针以 `?safe=44,0,34,0`（390×844）实跑：`sw=390 / sh=766`，无越界/互压，渲染变换 `e=0, f=44`（`dpr=1`）。
- 镜头缩放/震屏：HUD 在 `ctx.restore()` 之后的主画布屏幕层绘制，不乘 `cam.zoom * (1 + cam.punchK)`。探针把 `camera.zoom` 从 1 切到 1.35、`punchK=0.04`、`shake=8` 后两次拦截 `hud.renderScreen` 的 `ctx.getTransform()`：两次均为 `a=d=1, b=c=0`，`_leftLayout` 的 `bx/by/bw/bh/labelY/leftBottom/cy0` 完全一致（`transOk=true, layoutStable=true`）。

### 1.3 进化 / Boss 演出避让

- `evolveBannerRect`：竖屏最小顶 `282`（避开左侧构筑/道具 + 小地图），有撤离倒计时让到 `344`；横屏最小顶 `72`（顶栏 + 信息板之下），有撤离倒计时让到 `100`；Boss 条在底部不再占用顶部。`hudObstacles` 使用同一几何。
- `_renderBanner`：横屏贴顶 12，竖屏让到 282；进化期间横幅本身隐藏（`_renderBanner` 早退），不叠字；`_renderAnomalyBadge` 在进化/横幅期间让位。
- Boss 预警：`boss.js` 横扫扇区改用 P19-08 的 `dangerPath`（红虚线 + 45° 斜纹 + 呼吸 + 收缩外弧）；`biomeBoss` 原有 `dangerPath`/`dangerDisc` 保持；探针实跑「Boss telegraph + 进化标题 + 撤离/动作键」三视口：`warnCount>0`、Boss 本体不被任何 HUD 矩形覆盖、进化标题不压任何精确 HUD 区域与动作键。

## 2. 旧黑框清理清单（HUD / 局内标签）

| 旧问题（P20-01 基线可见） | 清理结果 | 代码位置 |
|---|---|---|
| 道具槽是黑底矩形 + 小字「道具」标题/「空」字 | 改为旧纸签槽：纸底 + 纸墨图标/名称 + 黄铜切角框 + 四角铜码 + 底缘刻度 + 铜钉；移除「道具」「空」标签；满包改朱砂「满」小印；连携提示改朱砂小字 | `js/game.js::_drawItems`、`itemSlots`、`_hudItemIcon` 调用色 |
| 构筑徽章是 27px 黑方块 | 改旧纸签方章（满级纸面更亮 + 朱砂边/角章；等级角标改朱砂/潮青方章 + 等宽数字） | `js/hud.js::_chip`、`renderScreen` 构筑段 |
| 状态徽章是深底黑块 | 改纸签（纸墨图标/文字 + 原线型边框：dash/dot/double/solid/hatch 保留） | `js/hud.js::_renderStatusBadges` |
| buff 条是深色条 + 白字 | 改纸签（左侧色条 + 纸墨字 + 深墨进度槽） | `js/hud.js::_renderBuffBars` |
| 击杀流/连杀结算/顶部横幅是黑底字块 | 改纸签（左侧色条标类别，文字纸墨/朱砂；横幅竖排让到 282） | `js/hud.js::_renderKillFeed/_renderStreakEnd/_renderBanner` |
| 右上信息板黑块 + 常驻小字「距风暴前锋 130s」 | 黄铜刻度牌 + 「击杀/计时」两列；删掉常驻倒计时小字，仅在 ≤10s 出单枚纸签 | `js/hud.js::renderScreen` 右上段、`_rightColumn` |
| 血条/经验条裸条 + 文字直接压亮水；低血重复写「船体危急」 | 血条/经验条保留 `GaugeBar` 黄铜刻度；新增船徽；`Lv`/阶段/状态提示改纸签分层；低血只保留朱砂暗角 + 船徽/低血徽章，不重复文案 | `js/hud.js::_renderShipBadge`、`renderScreen` 左上段 |
| 动作键下方是黑底小字「点按/点按·双击/按住」 | 改状态纸签（就绪/冷却/沉船/穿甲就绪），删除操作提示小字；冷却中明确写「冷却 Ns」 | `js/actions.js::statePaper/_renderDashButton/_renderChargeButton` |
| 异象卡（x16,y114）与道具槽（y124）叠字 | 异象卡移到左侧列 `leftBottom+8`，并在进化/横幅期间隐藏 | `js/hud.js::_anomalyGeometry/_renderAnomalyBadge` |
| 旧字体 `sans-serif` / `Microsoft YaHei`（局内标签/事件/Boss/摇杆） | 全部换成 `FONT.display/data`；事件名/虚拟摇杆/Boss 招式名同步 | `js/game.js`、`js/runEvents.js`、`js/biomeBoss.js`、`js/input.js`、`js/actions.js`、`js/hud.js` |
| 世界标签黑底小字（道具名/事件名/Boss 招式） | 统一 `worldTag` 纸签 | `js/design/worldkit.js::worldTag` 接 `game.js` / `runEvents.js` / `biomeBoss.js` |
| 旧 `_plate` 仅平涂墨底 | 改为黄铜刻度牌：切角 + 上潮下墨渐变 + 斜向铜版刻线 + 双线黄铜框 + 四角铜码 + 双钉 + 底缘黄铜刻度 | `js/hud.js::_plate` |
| 暂停/设置/冷却状态 | 升级暂停态左上角加「暂停」纸签（不压标题）；设置面板保持 P20-01 纸墨分组；冷却/就绪/沉船三态纸签明确 | `js/levelup.js::render`、设置面板现状、`actions.js` / `hud.js::_renderSkill` |

旧样式机检：`node tools/check_old_style.mjs` → UI 范围旧色值/旧深绿面板 **0**、旧字体 **0**、圆团图标 **0**、开发文字 **0**、emoji **0**、UI 手写色值 **0**；全 js 历史遗留 120 处（三屏之外模块，逐文件披露见 `evidence/check-old-style.txt`）。

## 3. 世界内统一风格编码（消灭「圆光球」）

新增 `js/design/worldkit.js`（只读 `tokens.js` + `components.js::cutPath`，无第二套色板）：

| 类别 | 旧形态 | 新形态 / 描边 / 颜色 | 色弱替代编码（接 P19-08） |
|---|---|---|---|
| 经验拾取物 | 多层圆形光晕 + 白色高光圆 | 四角罗盘星：墨边垫底 + 浪青星体 + 骨白菱形芯；金值更大并加四向铜码；磁吸拖尾改小菱形 | 星形 vs 敌方锯齿/虚线；不靠青/红区分 |
| 可拾取道具 | 位图图标 + 三层圆光晕 + 旋转弧 | 黄铜切角方牌 + 旧纸内牌 + 四角铜码 + 底部地图签尖角 + 旋转四向刻线；图标画在纸面上；缺图退菱形 | 纸签方牌 + 尖角（拾取/互物专属形状） |
| 玩家子弹 | 纸白圆光球 + 柔晕 | 黄铜/骨白尖梭（长梭形弹体 + 墨边 + 黄铜菱形芯 + 双折尾），进化/追射有颜色区分；穿甲弹原本已是长梭 | 尖梭形 + 实线（友方语言） |
| 敌方弹道 | 椭圆亮核 + 冷/红柔晕 | 水弹：朱砂描边三角尖刺 + 双实线尾 + 朱砂芯；墨弹：七角锯齿墨团 + 朱砂粗边 + 纸白刻线 + 虚线尾 | 三角/锯齿 + 朱砂边 + 虚线尾（敌方语言，与 P19-08 `dangerPath` 同族） |
| 危险预警 | Boss 横扫为红色扇区实填 + 射线 | Boss 横扫改 `dangerPath` 扇区：红虚线 + 45° 斜纹 + 呼吸 + 收缩外弧；河豚/墨区/沸水/落石沿用 P19-08 `dangerDisc/dangerPath` | 形状（扇/环/矩形）+ 斜纹 + 虚线 + 呼吸；灰度/色弱仍可读 |
| 可互动物/事件 | 大圆环 + 外扩脉冲 + 黑底字 | `interactRing`：双线圆 + 四向菱形铜码（旋转相位）+ 纸签名；Boss 招式名/事件选项改纸签 | 菱形铜码 + 双线 + 文字标签 |
| 拾取飞入/反馈 | 圆光晕 + 圆形火花 | 小方牌沿贝塞尔弧飞行 + 菱形拖尾/收束；拾取反馈改菱形扩散 + 菱形火花 | 方牌/菱形轨迹，不用圆点 |

低画质开关（`quality=low` / `renderTier=low`）：`postfx.tier=0`（无色彩分级/暗角后处理层）、画布 `filter=none`、未加任何全屏模糊/压暗遮罩；`_renderOrbs`、`_drawItemNodes`、`fishSchool` 弹道、Boss `dangerPath`、`biomeBoss` 危险区、`runEvents` 交互圈均不按 `_fx` 跳过（只有光晕/粒子层降档）。探针在低画质+色弱档实测像素：危险预警 14649–15166 px、道具纸牌 557–648 px、经验星 78–89 px、船体 1760–1803 px；三视口截图 `after_low_cb_*.png`。

## 4. 验证与门禁

| 检查 | 命令 / 位置 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**（117 文件 / 325 条本地 import，缺失 0） | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS 281 文件 / 3.89 MB**（≤4.00MB；`.js` 2.91MB/117、`.png` 0.74MB/150、`.svg` 6） | `evidence/check-pack.txt` |
| 单一数据源 | `node tools/check_single_source.mjs` | **PASS 全部** | `evidence/check-single-source.txt` |
| 旧样式机检 | `node tools/check_old_style.mjs` | **PASS**（UI 范围 0；全 js 历史 120 披露） | `evidence/check-old-style.txt` |
| P18 门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt` |
| 浏览器回归（完整） | `python3 tools/regress/run.py` | **PASS 650 / 0**（20 局混合模式 + Monkey + 连续 10 局） | `evidence/regress-full.txt` |
| P20-01 组件探针 | `python3 docs/handoff/P20-01/tools/probe_p20.py` | **PASS 39 / 39**（组件页/触控/键盘/模态/低画质色弱） | `evidence/p20-01-probe.txt` |
| P20-05 新版式探针 | `python3 docs/handoff/P20-05/tools/probe_p20_05.py` | **PASS 39 / 39** + 安全区 1/1 + 随机 10 帧抽检 10/10 | `evidence/p20-05-probe.json` |
| 648 | 未重跑 | 未改战斗数值/平衡/发牌/胜率目标；仅 HUD/世界视觉表现层 | — |

说明：本环境无 `douyinide` 窗口，`build-gate` 全量模拟器编译沿用 `--skip-sim` 语法/模块图 + 真实构建浏览器回归/探针覆盖（与 P20-01 既有环境限制一致）。

### 4.1 P20-05 探针覆盖点（三视口）

- HUD 无越界（`boundsFail=[]`）、HUD 模块互不遮挡（`overlaps=[]`）、动作键触控直径 ≥44。
- 进化标题在安全区内且不压 HUD/Boss 条/动作键（`evOverlap=[]`）。
- Boss 预警存在且 Boss 本体不被 HUD 覆盖（`warnCount>0`、`bossCovered=false`）。
- 镜头缩放/震屏时 HUD 变换与布局不变（`transOk=true`、`layoutStable=true`）。
- 新 HUD 纸签/铜牌组件在用（`_paperTag` ≥3、`_plate` ≥2）。
- 低画质+色弱：`tier=low`、`postfx=0`、`filter=none`、危险/拾取/船体像素检出；`danger != safe`。
- 安全区 `?safe=44,0,34,0`：`sw=390 / sh=766`，无越界/互压，变换 `e=0, f=44`。
- 静态扫描：改动文件 `sans-serif/YaHei/PingFang=0`，旧深绿面板色值=0，`worldkit` 接入 game/cannon/fish/biomeBoss/runEvents，`boss.js` 使用 `dangerPath(`。

### 4.2 随机 10 张战斗帧可读性抽检（seed=20261218，960×540，真实模拟 5s）

| # | 种子 | 地图 | 时刻 | 玩家区亮像素 / 亮度标准差 | 可见敌鱼 | 最近可捡物（检出像素） | 全帧红/斜纹预警像素 |
|---|---|---|---|---|---|---|---|
| 1 | scan11 | vortex | 175.1s | 2362 / 36.6 | 35 | xp 206 | 67022 |
| 2 | scan11 | vortex | 161.2s | 4308 / 36.1 | 29 | xp 94 | 81757 |
| 3 | scan2 | isles | 87.4s | 3587 / 34.8 | 15 | xp 26 | 51101 |
| 4 | scan0 | lagoon | 107.2s | 1779 / 29.0 | 22 | xp 47 | 35879 |
| 5 | scan0 | lagoon | 87.6s | 2312 / 32.3 | 18 | xp 315 | 16112 |
| 6 | scan1 | abyss | 175.1s | 3743 / 40.1 | 36 | xp 39 | 63461 |
| 7 | scan29 | strait | 151.1s | 2779 / 38.4 | 28 | xp 48 | 81397 |
| 8 | scan1 | abyss | 73.6s | 1885 / 40.5 | 18 | xp 50 | 35611 |
| 9 | scan2 | isles | 73.4s | 4158 / 36.0 | 14 | xp 207 | 46872 |
| 10 | scan29 | strait | 135.2s | 3023 / 39.5 | 28 | xp 519 | 68973 |

- 帧文件：`screenshots/random10/rand_XX_*.png`；联系表：`screenshots/random10/contact_sheet.png`（10 帧 2×5，含种子/时刻/敌鱼数/拾取物标注）。
- 抽检标准：玩家船体区有足够亮/暖像素与对比度（`shipPixels>120` 且 `shipStd>12`），可见敌鱼 >0，最近可捡物存在且符号/色块可检出（`pickPixels≥25`），无页面错误。10/10 全部通过。

## 5. 性能对比（vs p19-rc1 基线 95%）

同机 Chrome headless SwiftShader、同种子 `scan11`（vortex 166s + 风暴 + BOSS + 满武器满进化，240 帧预热 + 120 帧真实 `update+render`），脚本 `tools/perf/p18_e5_probe.py`：

| 配置 | p19-rc1 帧均值 → P20-05 | 按帧时保持率 | FPS（前→后 / 比） | p95 ms（前→后） | 纹理 MB（前→后） | JS 堆 MB（前→后） | 合计内存保持率 |
|---|---|---|---|---|---|---|---|
| 1280×720 high | 820.46 → 812.42 ms | **101.0%** | 1.2 → 1.2 / **100.0%** | 889.5 → 843.4 | 21.89 → 21.52 | 12.2 → 12.8 | 99.3% |
| 960×540 high | 436.80 → 439.08 ms | **99.5%** | 2.3 → 2.3 / **100.0%** | 473.5 → 488.6 | 17.83 → 17.33 | 12.1 → 12.8 | 99.3% |
| 390×844 high | 280.07 → 277.67 ms | **100.9%** | 3.6 → 3.6 / **100.0%** | 298.7 → 297.3 | 15.72 → 17.58 | 12.1 → 12.7 | 91.9%* |
| 960×540 mid | 309.98 → 309.90 ms | **100.0%** | 3.2 → 3.2 / **100.0%** | 355.8 → 335.1 | 18.00 → 17.46 | 11.7 → 12.3 | 99.8% |
| 960×540 low | 190.43 → 192.46 ms | **98.9%** | 5.3 → 5.2 / **98.1%** | 198.5 → 199.6 | 13.63 → 13.58 | 11.2 → 11.8 | 97.8% |
| 390×844 high dpr3 | 1698.67 → 1693.86 ms | **100.3%** | 0.6 → 0.6 / **100.0%** | 1753.5 → 1732.3 | 30.49 → 30.18 | 12.1 → 12.7 | 99.3% |

- 原始数据：`evidence/perf-before-p19rc1.json`、`evidence/perf-after-p20-05.json`。
- `*` **390×844 high 原始内存 91.9% 的口径说明与公平复测**：该次原始采样中 P20-05 恰好在 `loadAll` 的 1200ms 图标预热定时器之后进入 `HEAVY_JS`，多加载了 45 张延迟图标（`ballista/compass/.../evo_*` 等共 2011KB），p19-rc1 同次采样未包含这部分；不是逐帧泄漏（`regress` 连续 10 局与池水位均稳定）。为公平比较，新增 `tools/perf_mem_p20_05.py`：两侧都等 `_iconsLoaded && _extraLoaded && ready≥100` 后再进入同一重场景，`memStats(true)` 实测：

| 配置（公平预热后） | p19-rc1 纹理 / 堆 / 合计 MB | P20-05 纹理 / 堆 / 合计 MB | 内存保持率 |
|---|---|---|---|
| 1280×720 high | 23.60 / 9.6 / 33.20 | 23.55 / 9.9 / 33.45 | **99.3%** |
| 960×540 high | 20.53 / 9.6 / 30.13 | 20.66 / 9.9 / 30.56 | **98.6%** |
| 390×844 high | 18.93 / 9.5 / 28.43 | 18.92 / 9.9 / 28.82 | **98.6%** |

- 结论：FPS / 帧时全部 ≥95%（最低 98.1% low 档），公平口径内存保持率 98.6%–99.3%（≥95%）；新增 JS 堆约 +0.3MB（新 HUD/世界编码代码与布局对象），无逐帧增长。
- 环境声明：无 GPU 的 SwiftShader 绝对帧率 0.6–5.3fps 仅用于同机相对比较，不代表真机 ≥55fps；真机性能仍 BLOCKED。

## 6. 前后对比截图

- 并排对比（before = `deliver/P20-01 @ 372a0e9`，after = `deliver/P20-05`）：
  - 常规战斗：`screenshots/compare/compare_hud_{1280x720,960x540,390x844}.png`
  - Boss + 预警 + 进化：`screenshots/compare/compare_boss_evo_{...}.png`
  - 低画质 + 色弱：`screenshots/compare/compare_low_cb_{...}.png`
  - 暂停态：`screenshots/compare/compare_pause_{...}.png`
- 原始截图：`screenshots/before/before_*`、`screenshots/after_*`（1280×720 / 960×540 / 390×844）
- 安全区专项：`screenshots/after_hud_390x844_safe.png`（`?safe=44,0,34,0`）
- 随机 10 帧联系表：`screenshots/random10/contact_sheet.png`

## 7. 分支与远端证明

- 本地分支：`deliver/P20-05`（基于 `deliver/P20-01` @ `372a0e9`）
- 代码提交：`eae0e77701e3561037f4fd3e76a6cc05e6c1879b`（feat(P20-05)；本报告与证据/截图为后续 docs 提交）
- 推送状态：已推送 `deliver/P20-05` 到 origin（非 force，RC 0；`* [new branch] deliver/P20-05 -> deliver/P20-05`）
- 推送时远端 HEAD：`01b75136ee7aa1de1a2953b8e19136dee3a7def3`（本报告与证据/截图的 docs 提交；其后另有 docs-only 远端证明提交）
- 推送命令环境：无 token remote；临时 `GIT_ASKPASS`（Username→`x-access-token`，Password→PAT）；`GIT_TERMINAL_PROMPT=0`；非 force 推送 `deliver/P20-05`。
- 推送后 `git ls-remote --heads origin refs/heads/deliver/P20-05` 原始输出：见下文补录 / `evidence/ls-remote.txt`。

```
01b75136ee7aa1de1a2953b8e19136dee3a7def3	refs/heads/deliver/P20-05
```

- 推送后 `git rev-parse HEAD`：`01b75136ee7aa1de1a2953b8e19136dee3a7def3`
- `git remote -v`：`origin https://github.com/Hangee-AI/ocean-roguelike.git`（fetch/push 均不含 token）
- 原始输出同时存于 `evidence/ls-remote.txt`

## 8. 已知限制 / 未做

- 无 `douyinide` 模拟器窗口：`build-gate` 全量重编译沿用 `--skip-sim`；已用真实构建浏览器回归/探针覆盖运行路径（P20-01 同环境限制）。
- 未跑 648：未改任何武器/鱼/道具/BOSS/发牌/胜率数值，仅表现层；若后续要重跑 648 需另行排期。
- 真机 ≥55fps / 内存峰值 / 发热 / 冷启动仍 BLOCKED（无 GPU/真机/AppID）；本文性能仅同机相对比较。
- 全 js 历史旧色值 120 处仍在三屏外模块（worldmap/artstyle/content/contracts/postfx 等），已由旧样式机检披露，未跨 owner 改动。
- 视觉与手感最终由用户拍板：本报告只给同机位前后截图与门禁数据。
