# P18-C3 新手、界面可读性与无障碍 2.0 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P18-INT3`（`p18/integration3`，INT3 6 条线合流头）
- 分支：`deliver/P18-C3`
- 交付目录：`/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-C3/`
- 仓内同文：`docs/性能/P18-C3/REPORT_P18-C3.md`、探针 `probes/`、证据 `evidence/`；截图矩阵随交付目录 `P18-C3/shots/` 提供（仓库内不重复存大图）
- 边界：不改武器/Boss 数值、不改 A1 抽卡、不改 B6R2 平衡、不重画 E2 资产；改动仅 `js/hud.js`、`js/game.js`、`js/actions.js`、`js/onboarding.js`、`js/settings.js`、`js/menu.js`、`js/artstyle.js`、`js/legal.js` 与门禁用例。

## 0. 一句话结论

第一次玩的人现在能在不读教程的情况下看懂三件事：**我在哪（船体/血条/道具/武器）、我在打谁（Boss 40px 剪影 + 灰度可读的红虚线斜纹预警）、我该按什么（3 条可跳过引导：移动→开火→选卡）**。三视口 HUD 关键正文全部 ≥12px、对比度 token 最低 6.85:1、零遮挡；「高对比文字」「减弱特效」开关真实生效；三档色弱模拟下关键信息对比度 ≥6.82:1、灰度下 Boss 预警斜纹边缘密度较改前 +10.2%～+17.4%。

## 1. 改前 → 改后总表（对应 5 项必须交付）

| 项 | 改前（P18-INT3） | 改后（P18-C3） | 证据 |
|---|---|---|---|
| 1. HUD 字号 | 三视口最小关键文字 **10px**；<12px 文本 **13 处**（血条 72%、武器等级角标、下个事件、道具名/提示、技能名、冲刺点按等） | 三视口最小关键文字 **12px**；<12px 文本 **0 处**（`audit` 全量扫描） | `evidence/probe_after.json`、`evidence/baseline_hud_audit.json` |
| 1. HUD 血条 | 高 12px；百分比 10px | 高 16px；百分比 **bold 12px**；低血「船体危急」10→12px 并提高对亮水对比 | `shots/compare_hud_320x568.png` 等 |
| 1. HUD 遗物/道具 | 标题「道具」10px；道具名 10px；提示 10px；满/连携 9px；竖屏槽位 72×36 | 标题「遗物 · 道具」**bold 12px**；道具名/空槽 12px；提示行 12px/行高 16；满/连携 12px；竖屏槽位 96×44 | `shots/hud_after_*_normal.png` |
| 1. HUD 武器栏 | 无标题；徽章 27px；角标 10px；「+N」10px | 新增「武器」**12px** 标题；徽章 30px；角标 **bold 12px**（半径 8 深底）；「+N」12px；条带位置与道具槽错开 | `shots/compare_hud_*.png` |
| 1. HUD 计时 | `1:05` 12px；下个事件 10px 且危险色 #b4655a 在面板上仅 3.59–4.0:1 | 计时 **bold 15px**；下个事件 **bold 12px**；危险文字改 `#FFB4A0`（≥9.9:1）；信息板加高 58/64→70/76 | `evidence/probe_after.json` |
| 1. HUD 对比度 | E1.danger 文本 3.59–4.0:1 不达标；面板半透明 0.68–0.78 | 正文 token 全底色最低 **6.85:1**（bright 12.61+、inkSoft 8.85+、accent 7.75+、note 6.85+、dangerText 9.93+、white 15.23+）；面板最低 0.84 | `evidence/probe_after.json` `contrast` |
| 1. HUD 零遮挡 | 320：Boss 条与技能/冲刺键重叠；道具槽与武器栏贴边；摇杆可压到 HUD 面板；飘字只避让摇杆 | HUD 互不重叠（3 视口 `overlaps=[]`）；摇杆左下安全区不被 HUD 覆盖；伤害数字避让摇杆 + HUD 面板/技能键/道具槽（`floaterHits=[]`）；Boss 条上移（竖屏 y=h-128）且 Boss 前摇时小地图让位，**预警区不被 HUD 遮挡**（`warnOverlap=[]`） | `evidence/probe_after.json` |
| 2. 威胁灰度可读 | E2R 红虚线 + 45°斜纹（线宽 2.2 / alpha 0.34 / 红虚 alpha .72 / 墨底 +2.2） | 斜纹 **2.6px / alpha 0.48**；墨底 +2.8 / alpha .94；红虚 alpha .82；三视口 Boss 预警与普通鱼群区域灰度边缘密度比 **3.1× / 3.4× / 13.6×**；较改前边缘密度 320 **0.149→0.175**、390 **0.136→0.151**、1280 **0.112→0.122**；形状线索（斜纹+虚线+呼吸）不靠色相 | `evidence/matrix_metrics.json`、`shots/matrix/compare_boss_gray_*.png` |
| 3. 新手引导 | 前 3 局 6 条提示（intro/control/target/levelup/dash/event），无跳过按钮 | 首次进局前 60 秒**仅 3 条**：`move`(1.6s) / `fire`(8s) / `choice`(20s，若先升级则在升级面板 hint 出现一次)；逐条存档 `run_tips_v5`，每条只出现一次；顶部提示条带「跳过」按钮（46×22 视觉、44px 热区），一键跳过全部；**不新增模态**；提示条 y=2..42，不遮摇杆/操作键/顶部 HUD；旧 v2–v4 视为已看 | `evidence/probe_after.json` `tips/skip`、`shots/tip_after_*_choice.png` |
| 4. 无障碍开关 | 已有 reduceFx（低特效）但未逐项验证；无高对比文字 | 新增「**高对比文字**」：默认关，设置面板可点行切换并持久化；开启后文字 `#f2faf7`/白、描边 2.8→**4.2px** 近黑、面板 0.88→**0.96+ 近黑**、描边白 1.6px；已有「**减弱特效**」验真生效：`_fxTier 2→0`、`hud.effectsLevel high→low`、`vfx/fx quality 2→0`、`_maxWakes 400→180`、`seaGL._low=true` | `evidence/probe_after.json` `fx`、`shots/hud_after_*_highcontrast.png` |
| 4. 色弱三档 | 未做模拟矩阵；关键危险色红色盲下与背景接近 | 红/绿/蓝黄三档色弱 + 灰度模拟矩阵；HUD 关键文字对比度最低：正常 **6.85**、红色盲 **6.82**、绿色盲 **6.92**、蓝黄色盲 **6.82**、灰度 **7.00**（全部 ≥4.5:1）；危险区靠斜纹+虚线不丢 | `evidence/matrix_metrics.json`、`shots/matrix/matrix_hud_*.png` |
| 5. 截图矩阵 | — | 三视口 × 正常/红/绿/蓝黄色盲/灰度 HUD 与 Boss 预警矩阵；改前→改后 HUD 拼图 + Boss 灰度拼图 + 引导条截图 | `shots/matrix/`、`shots/compare_hud_*.png`、`shots/compare_boss_gray_*.png`、`shots/tip_*` |

## 2. 实现细节

### 2.1 HUD 可读性与零遮挡（`js/hud.js`、`js/game.js`、`js/actions.js`）
- 统一 `HUD_BRIGHT` token 与 `_readable/_plate` 高对比分支；新增 `hud.layoutRects()` / `hud.avoidRects()` 让探针与飘字避让共用同一套布局常量，避免「改代码不验布局」。
- 血条 16px 高、百分比 12px；经验/Lv/阶段/状态行全部 ≥12px；武器栏新增标题并 30px 徽章 + 12px 角标；信息板 70/76 高，计时 15px、下个事件 12px + 对比度安全色；道具/遗物槽 44px 高并写全「遗物 · 道具」+ 12px 名称/提示；Boss 条竖屏上移避开操作键；Boss 前摇隐藏小地图让出预警。
- 伤害数字避让从「仅摇杆」扩展到「摇杆 + HUD 面板/技能键/道具槽/引导条」；`blocked()` 同时支持圆与矩形。
- 操作按钮（冲刺/蓄力/技能）文字全部 10→12px；技能名底衬加高到 22px。

### 2.2 威胁可读（`js/artstyle.js`）
- 保留 E2R 的 `dangerPath/dangerDisc` 统一语言（深红底 + 斜纹 + 墨底/红虚线 + 呼吸），只提高斜纹/虚线/墨底在灰度下的对比与线宽；不影响玩法时长/几何。
- 5 Boss 剪影、地标让位、退役武器图鉴过滤沿用 E2R，未重画资产。

### 2.3 新手引导（`js/onboarding.js`、`js/hud.js`、`js/game.js`）
- 存档键 `nuchaogufan_run_tips_v5 = { v:5, seen:{move,fire,choice}, skipped }`；旧 v2–v4 视为全部看过（老玩家不重播）；`legal.js` 已登记新键。
- 提示顺序固定：`move` 1.6s → `fire` 8s → `choice` 20s；逐条写档，`poll` 去重；`guide('levelup')` 只在选卡未看时复用 `choice` 文案，不增加第 4 条。
- 顶部提示条：320/390 宽度 `w-32`、1280 居中 `660`，y=2，最多 2 行，右侧「跳过」按钮；点击走 `hud.hitTipSkip` → `onboarding.skipAll()` + `hud.dismissTip()`，不产生摇杆原点、不穿透到道具/技能。
- 不新增模态：提示条是既有 banner 层；`levelup` 仍是原有双选面板。

### 2.4 无障碍（`js/settings.js`、`js/menu.js`、`js/hud.js`）
- `settings.highContrast` 默认 false；菜单「视觉显示」分组新增「高对比文字」，真实点击行切换且持久化；「降低特效」文案统一为「减弱特效」，并复核 `reduceFx` 的 5 个生效点（fxTier/hud/vfx/fx/wakes/seaGL）。
- 设置面板行数 15：重算三视口行高（320/960x540 压缩到 17–21px）并修复 44px 热区重叠导致点错行（改为行内最近中心命中）。

## 3. 门禁与实测

| 门禁 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（108 文件 / 278 import / 缺失 0） | `evidence/build-gate.txt` |
| `node tools/check_text_values.mjs` | PASS 33 / 0 | `evidence/check-text.txt` |
| `node server/package-check.mjs` | PASS（266 文件 / 3.58 MB ≤ 4.00） | `evidence/check-pack.txt` |
| `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt` |
| `python3 tools/regress/run.py` | **PASS 692 / FAIL 0**（EXIT=0，含 20 局、Monkey 660 点击、连续 10 局、C4、B5、音频 30s 等） | `evidence/regress-full.txt` |
| `python3 docs/性能/P18-C3/probes/p18c3_probe.py` | **PASS**（3 视口全部检查，见 `probe_after.json`） | `evidence/probe_after.json` |
| `python3 docs/性能/P18-C3/probes/p18c3_matrix.py` | 33 张矩阵图 + 指标 | `evidence/matrix_metrics.json` |
| 648 全量 | **648/648，0 错误**；items 84.3% / noitems 70.1% / 依赖差 14.2pp（与 INT3 逐项一致，证明 C3 纯 UI/导航改动零平衡影响） | `evidence/results-c3-648.json` / `summary-c3-648.json` |

## 4. 截图与复跑

- 矩阵：`shots/matrix/matrix_hud_{320x568,390x844,1280x720}.png`、`matrix_boss_*.png`、`compare_boss_gray_*.png`。
- 改前/改后：`shots/compare_hud_*.png`、`shots/hud_{before,after}_*`、`shots/boss_{before,after}_*`、`shots/tip_{before,after}_*`。
- 复跑：
  ```bash
  python3 docs/性能/P18-C3/probes/p18c3_probe.py
  python3 docs/性能/P18-C3/probes/p18c3_matrix.py
  # 改前基线（在 P18-INT3 树上）
  python3 docs/性能/P18-C3/probes/capture_baseline.py --root /workspace/ocean
  ```

## 5. 未验证/残留

- 无 `douyinide`：模拟器重编译/console 扫描按口径 SKIPPED；无真实 AppID/真机触控。
- 色弱/灰度矩阵为离线模拟（Machado 2009 三档 + 亮度灰度），非真机系统级滤镜；形状线索（斜纹/虚线）经像素级边缘密度确认。
- INT3 合流后 648 胜率偏离目标的问题属于 B6R2 基线与 INT2 叠加的平衡问题，C3 按边界未改数值。
