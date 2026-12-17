# P19-08 · 战斗可读性 交付报告

- 任务：P19-08「战斗可读性」（《怒潮孤帆》P19 可感知升级）
- 仓库：`Hangee-AI/ocean-roguelike`
- 基线：`p18/integration4 @ ed41ebe`（远端无 `p19/integration`，按任务约定从该基线切出）
- 交付分支：`deliver/P19-08`（交付 HEAD 以 `git log -1 --oneline deliver/P19-08` 为准）
- 状态：**PASS**（截图/色弱灰度/重叠检测 JSON/三视口与门禁全绿；未改玩法数值与判定）

---

## 1. 改了什么

| 文件 | 改动 |
|---|---|
| `js/hud.js` | ① 新增关键状态徽章（减速/中毒/护免/护盾/低血）：图标形状 + 线型边框 + 文字 + 剩余秒数，固定预留两行（竖屏）/一行（横屏）状态位；② 新增 `_leftLayout()` / `hudObstacles()` 统一左侧竖列与屏幕障碍布局；③ 新增 `floaterLayout()`：伤害数字最终屏幕几何 = 船体净空 → HUD/摇杆/Boss 预警/撤离/操作键避让 → 屏幕边界 → 飘字互不压字；④ 新增只读 `overlapReport()` 输出重叠清单；⑤ 竖屏 Boss 血条改右对齐上移（`h - 160`）、去掉窄屏头像，避开左下摇杆与右下技能键；竖屏撤离倒计时排到左列下方、击杀流再下移；顶部横幅按实际文字宽/行数计算障碍；低血血条叠斜纹 + 三角警示 + 可读「船体危急」；⑥ 触控/绘制/热区沿用原 `controlLayout`，未改输入逻辑。 |
| `js/game.js` | ① 新增 `_drawFriendlyZone()`：玩家友方/自伤琥珀区统一「实线双环 + 同心涟漪 + 8 向实线刻线 + 中心菱形」，无移动虚线、无斜纹；应用于水雷爆破范围、深弹落点与跳浪落点预览（`_renderPlayerFriendlyZones()`）；② 新增 `_bossWarningObstacles()`（把 Boss 扇形/冲锋/火圈/火墙/舷炮/环击/火场/落石/招式名换算成屏幕障碍）；③ 新增 `_collectHudAvoid()` 汇总 HUD/摇杆/道具槽/操作键/Boss 预警障碍，`renderWorld()` 使用同一份障碍；④ 船体世界状态非颜色线索：中毒加点状虚线环、减速加缺口弧+船尾双回退箭头、护盾加三段实线弧、护免改双环+4 菱形刻度；⑤ 跳浪落点预览由移动虚线改为玩家区语言。**只改绘制层，未改 `js/config.js`、武器/鱼/Boss 数值与判定。** |
| `tools/p19_08_overlap.py` | 重叠检测脚本（三视口实跑 → JSON，失败退出码 1） |
| `tools/p19_08_capture.py` | 三视口 × 5 场景截图 + 4 种色弱模拟 + 灰度对比图 + 实测灰度对比度 JSON |
| `docs/handoff/P19-08/evidence/` | 截图/色弱对比/对比度 JSON/重叠 JSON/门禁日志 |
| `REPORT_P19-08.md` | 本报告 |

**未改动**：`js/config.js`、任何玩法数值/判定/掉落/节奏、`js/result.js`、`js/feedback.js`、`js/artstyle.js`、`js/weapons.js`、`js/fish.js`、`js/biomeBoss.js`、`js/settings.js`、存档/联机逻辑、`assets/**`、依赖（0 新增）。

---

## 2. 危险 vs 安全：敌方危险区 vs 玩家友方/自伤区

### 2.1 双层线索（颜色 + 纹样/形状）

| 语义 | 颜色 | 纹样 / 形状线索（灰度与色弱下仍可分） |
|---|---|---|
| 敌方危险区（已有，未改 `artstyle.js`） | 红 `#D24A3C` / 深红 `#5A1713` / 纸色斜纹 `#F2D8C4` | 45° 斜纹填充 + **移动虚线**描边 + 约 1.4s 呼吸 + 墨底粗边 |
| 玩家友方/自伤区（本卡新增语言） | 琥珀亮 `#F6D79C` / 琥珀 `#E8B36A` | **实线双环** + 同心涟漪（0.62R / 0.36R）+ **8 向实线刻线** + 中心菱形；**无斜纹、无移动虚线** |

应用范围：已上膛水雷爆破范围、深水炸弹落点圈、跳浪落点预览（均走 `_drawFriendlyZone()`）；原有敌方五 Boss 前摇/火圈/河豚引信等继续走 `dangerPath/dangerDisc`。

### 2.2 实测灰度/色弱对比度（`evidence/grayscale-contrast.json`）

口径：1280×720 同帧、同场景左右各放一枚同半径区域（左=焚村海妖火圈 `R=90×0.95=85.5px`，右=玩家水雷区），Machado 2009 线性 RGB 模拟；`环带 P95` = 区域外环 `R±7px` 内像素线性相对亮度第 95 百分位（代表描边/纹样亮部），`语义描边` = 敌方红 `#D24A3C` vs 玩家琥珀亮 `#F6D79C` 的相对亮度对比（WCAG 公式）。

| 变体 | 渲染环带 P95 对比度 | 语义描边对比度 | 敌方环带 P95 亮度 | 友方环带 P95 亮度 |
|---|---|---|---|---|
| 正常色觉 | **3.64:1** | 3.16:1 | 0.1040 | 0.5099 |
| 红色盲 Protanopia | **3.61:1** | 3.97:1 | 0.0968 | 0.4806 |
| 绿色盲 Deuteranopia | **3.64:1** | 2.81:1 | 0.1087 | 0.5271 |
| 蓝黄色盲 Tritanopia | **3.62:1** | 3.15:1 | 0.1036 | 0.5052 |
| 全色弱 Achromatomaly 60% | **3.64:1** | 3.16:1 | 0.1040 | 0.5099 |
| 全色盲 / 灰度 | **3.64:1** | 3.16:1 | 0.1040 | 0.5099 |

结论：全部色弱档与灰度下，玩家友方区环带亮部相对敌方危险区环带亮部均保持 **≥3.6:1** 的亮度对比，同时纹样方向不同（斜纹 vs 同心环/刻线）与描边线型不同（移动虚线 vs 实线双环），不依赖颜色单一维度。

证据图：`evidence/colorblind_zones_compare.png`（6 行：正常 + 4 种色弱 + 灰度；含两区域等比放大）；
单图：`evidence/colorblind/zone-{normal,protanopia,deuteranopia,tritanopia,achromatomaly,gray}.jpg`。

---

## 3. 同屏信息不打架（重叠目标 0）

### 3.1 做法

- **单一布局源**：`hud._leftLayout()` / `hud.hudObstacles()` 同时供绘制、飘字避让、重叠统计使用；`game._collectHudAvoid()` 把 HUD 血条/经验/状态/构筑/buff 块、右上信息板/小地图/击杀流/连杀、顶部真实横幅、撤离倒计时、Boss 血条、操作键、道具槽、激活摇杆、Boss 世界危险区（含招式名）统一成 `rect / circle / obb` 障碍。
- **飘字最终布局**：`hud.floaterLayout()` 先做船体净空，再按 SAT/圆-盒最小分离推出所有障碍，再做屏幕边界夹取与飘字间互不压字；本帧确实无空位的数字暂不绘制（不制造重叠，帧后继续移动/合并）。
- **HUD 布局收口**：竖屏 Boss 血条右对齐上移且不画头像（避开左下摇杆、右下冲刺/大招键）；竖屏撤离倒计时排到左列下方、击杀流顺延；顶部横幅按实际文本宽度/行数算矩形（不再整条按满宽误判）；状态行固定预留 2 行（竖屏）/1 行（横屏），避免状态消长抖布局。
- **不改触控/判定**：摇杆与按钮绘制仍走 `Input.render` / `controlLayout`，仅把「避让包络」和「实际绘制几何」分别用于避让与统计。

### 3.2 实测重叠数（`tools/p19_08_overlap.py`）

同一混战场景：16 条鱼 + 20 个飘字落点（近邻合并后活跃 13 条）+ 焚村海妖火圈 3 枚预警 + 火场 1 枚 + 横幅 + Boss 血条 + 撤离倒计时 + 激活摇杆 + 五状态。

| 视口 | 重叠数（目标 0） | 伤害数字 绘制/活跃 | 参与检测元素 | 浏览器错误 |
|---|---|---|---|---|
| 390×844 | **0** | 11 / 13 | 伤害数字 11、血条块 1、Boss 预警 2、撤离 1、摇杆 2（底盘+杆头）、Boss 危险区 5 | 0 |
| 1280×800 | **0** | 9 / 13 | 伤害数字 9、血条块 1、Boss 预警 2、撤离 1、摇杆 2、Boss 危险区 5 | 0 |
| 960×540（附加） | **0** | 7 / 13 | 伤害数字 7、血条块 1、Boss 预警 2、撤离 1、摇杆 2、Boss 危险区 5 | 0 |

JSON：`evidence/overlap-390x844.json`、`evidence/overlap-1280x800.json`、`evidence/overlap-960x540.json`、`evidence/overlap-summary.json`。

复跑：
```bash
python3 tools/p19_08_overlap.py
python3 tools/p19_08_overlap.py --viewports 390x844,1280x800 --out-dir docs/handoff/P19-08/evidence
```

---

## 4. 关键状态的稳定视觉语言（不靠颜色单一维度）

每个状态同时具备「图标形状 + 边框线型 + 文字/秒数 + 世界层标记」：

| 状态 | 触发（只读现有状态） | 徽章图标 / 边框线型 / 文案 | 世界层非颜色线索 |
|---|---|---|---|
| 被减速 | `ship.inFog` / `ship.shock>0` / 缆绳减速 `speedMul<0.999` | 双下箭头 / 虚线边框 / `减速` | 缺口实线环 + 船尾两枚回退箭头（电麻/迷雾保留原电弧/雾压暗） |
| 中毒 | `ship.poison>0` | 三滴毒泡+尾滴 / 点状边框 / `中毒 Ns` | 船周点状虚线环 + 原绿色毒雾泡 |
| 护免 | `ship.invincible>0` / `airborne>0` / `buffs.light>0` | 双同心环 / 双线边框 / `护免 Ns`（灯塔免伤无秒数时为 `护免`） | 淡蓝双环 + 4 枚菱形刻度 |
| 护盾 | 持有寒潮领域（`weapons.frost>0`，寒潮护体减伤） | 盾牌剪影 / 粗实线边框 / `护盾` | 船周旋转三段厚实弧 |
| 低血 | `hp/maxHp ≤ 30%` | 三角叹号 / 斜纹边框 / `低血 NN%` | 血条上覆 45° 暗斜纹 + 三角叹号 + `船体危急` + 原低血暗角呼吸 |

色弱开关（`settings.colorblind`）继续通过既有 `palette()` 影响语义色值；徽章的形状/线型/文字与所有世界线索不受开关影响。

---

## 5. 验收件

### 5.1 三视口 × 混战场景截图（15 张 ≥ 12）

`evidence/screens/{390x844,1280x800,960x540}-{scene}.png`：

| 场景 | 内容 |
|---|---|
| `mixed-core` | 混战核心：15 鱼群 + 12 伤害数字 + 5 状态低血 + 摇杆 + 撤离倒计时 + 预警横幅 + 击杀流 + 水雷友方区 |
| `boss-telegraph` | Boss 预警：焚村海妖火圈前摇/火场/招式名 + Boss 血条 + 横幅 + 撤离 + 摇杆 + 伤害数字 + 状态 |
| `statuses` | 五状态同时展示（减速/中毒/护免/护盾/低血）+ 世界状态环/护盾弧/友方区 |
| `zones` | 敌我区域同屏对照：左=爆裂河豚引信危险区（红虚线+斜纹），右=玩家水雷琥珀区（实线双环+涟漪+刻线） |
| `lowhp-evac` | 低血 12% + 撤离倒计时 + 摇杆 + 毒/减速 + 混战伤害数字 |

### 5.2 色弱 + 灰度对比与实测数字

- `evidence/colorblind_zones_compare.png`
- `evidence/colorblind/zone-*.jpg`（6 变体）
- `evidence/colorblind/zone_pair_raw.png`（原始同帧）
- `evidence/grayscale-contrast.json`

### 5.3 重叠检测 JSON

- `evidence/overlap-390x844.json`
- `evidence/overlap-1280x800.json`
- `evidence/overlap-960x540.json`
- `evidence/overlap-summary.json`

---

## 6. 门禁结果

| 门禁 | 命令 | 结果 |
|---|---|---|
| 构建 | `node tools/build-gate.mjs --skip-sim` | **BUILD GATE: PASS**（语法 108 文件通过；模块图 108 文件 / 278 条本地 import，缺失 0；重编译/console 按 `--skip-sim` SKIPPED） |
| 文案数值 | `node tools/check_text_values.mjs` | **33 项，失败 0 项**（全部与 config 一致） |
| 包体 | `node server/package-check.mjs` | **PACK CHECK: PASS**（266 文件 · 3.57 MB，上限 4.00 MB；`.js 2.60MB/108 .png 0.74MB/150 .jpg 0.23MB/3 .json 0.00MB/3`） |
| P18 门禁 | `python3 tools/p18_gate.py --out docs/handoff/P19-08/evidence/p18-gate.json` | **PASS 22 / FAIL 0 / BLOCKED 0** |
| 回归 | `python3 tools/regress/run.py` | **通过 650 项，失败 0 项**（与 P18-INT4 基线 650/0 一致；日志：`evidence/regress-full.txt`） |
| 重叠 | `python3 tools/p19_08_overlap.py` | **OVERLAP CHECK: PASS**（390/1280/960 均为 0） |
| 截图/色弱 | `python3 tools/p19_08_capture.py` | 15 张截图 + 6 变体对比图 + 对比度 JSON，全程 0 pageerror/console error/HTTP 错 |

日志：`evidence/{build-gate,check-text,check-pack,p18-gate,regress-full}.txt`、`evidence/p18-gate.json`。

---

## 7. 说明与残留

- **伤害数字密度**：重叠检测中活跃 13 条，其中 390 视口落位 11 条、1280 落位 9 条、960 落位 7 条；其余在本帧无「不压 HUD/预警/摇杆/其他数字」的合法位置时按设计暂不绘制，下一帧随飘字上移/合并继续出现，不制造重叠。
- **未改玩法**：本卡只改绘制层与工具；`js/config.js` 数值、武器/鱼/Boss 判定、掉落/节奏、存档、联机逻辑均未改；`result.js`/`feedback.js` 本卡无需改。
- **包体**：基线 3.54MB → 3.57MB（+约 30KB JS），仍低于 4MB 上限；无新增素材/依赖。
- **真机/抖音模拟器**：本环境无 `douyinide`/真机，`build-gate --skip-sim` 按 CI 口径执行；截图与门禁为同机 Chrome 实拍。
