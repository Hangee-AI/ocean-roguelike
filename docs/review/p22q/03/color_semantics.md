# P22-Q03 颜色语义与第二编码

> 唯一代码数据源：`js/readability.js#SEMANTICS`（`semanticSummary()` 可导出）。渲染接入点：`js/design/worldkit.js`、`js/game.js`、`js/hud.js`。模拟对照：`semantic_legend.jpg`、`semantic_simulations.jpg`、`scenes/dense_1280x720_{gray,deuteranopia,protanopia}_*.jpg`。

## 1. 语义表（颜色 + 形状/描边/闪烁第二编码）

| 语义 | 主色 | 亮度 L | 形状 | 描边 / 闪烁（第二编码） | 游戏内实现 |
|---|---|---:|---|---|---|
| 我方弹幕 friendly | `#FFF6E4` / 强调 `#F0C36A` | 0.928 | 亮色长箭头 + 菱形核心 | 深墨 `#06161B` 1.9px 描边；高亮实心；无闪烁 | `worldkit.playerBullet`（重弹/进化仍保留亮芯 + 菱形；与敌方圆形/尖刺轮廓区分） |
| 敌方弹幕 enemy | `#E26A56` / 强调 `#FFE8DC` | 0.272 | 暗色圆核 + 四向短刺 + 外环；墨弹为 7 尖星 | 深墨底 + 2.3px 亮红描边 + 2.6Hz 外环脉冲 + 白粉内箭头；墨弹红描边星形 | `worldkit.enemyBullet`（water/ink 两类） |
| 可拾取 pickup | `#6FBDB1` / 强调 `#F0C36A` | 0.430 | 菱形 + 呼吸环 + 四角菱形光点 | 270° 流线虚线外环（2.6Hz 呼吸）+ 深墨描边 | `game._renderOrbs` + `readability.drawPickupRing`；补给节点已有环+菱形+图标 |
| 危险区 danger | `#D24A3C` / 阴影白 `#F2D8C4` | 0.189 | 红底 + 斜线 hatch 填充 + 内收刻度 | 4.4Hz 呼吸、流动虚线边框、深墨粗底；不依赖色相 | `artstyle.dangerPath/dangerDisc` + `readability.drawThreatWarning`（鱼/精英预警环+`!`） |
| 护盾/护免 shield | `#F0C36A` / 高光 `#FFF6E4` | 0.586 | 双实线弧 + 8 刻度 + 旋转虚线环 | 深墨 5.2px 底描边；与危险区 hatch 相反 | `game.render` → `readability.drawShieldRing`（寒潮护盾/无敌圈） |
| 治疗 heal | `#8FE8A8` / 高光 `#D8FFE0` | 0.664 | 十字 + 上升十字粒子 | 深墨 4.2px 底描边 + 绿芯 | `game.render` → `readability.drawHealPlus`（救生筏） |
| Boss 预警 bossWarn | `#FF9A82`（各 Boss 用自身 `def.color`）/ `#F2D8C4` | 0.460 | 双线边框 + 斜线 hatch + 方向楔形 + 招式文字 | 脉冲描边 + 倒计时条 + 屏幕边缘箭头/标签（`drawOffscreenCue`） | `biomeBoss`/`boss` 既有 dangerPath + `_renderEdgeCues`（鱼/精英）+ Boss 自带 offscreen 提示 |

基础对比度（相对海面/深底 `#06161B`）：我方 `17.18:1`、敌方 `5.65:1`、危险区 `4.21:1`；亮度序 `我方 0.928 > 治疗 0.664 > 护盾 0.586 > Boss 0.460 > 可拾取 0.430 > 敌方 0.272 > 危险区 0.189`（灰度下仍有明显层级）。

## 2. 灰度 / 色弱模拟

`scenes/dense_1280x720_gray.jpg`、`dense_1280x720_deuteranopia.jpg`、`dense_1280x720_protanopia.jpg`（由 `tools/capture_q03.py#simulate_colorblind` 对同一张密集弹幕场景转换）：

- 灰度：我方弹幕仍是高亮实心箭头；敌方普通弹为**暗心亮环圆点**、墨弹为**暗心亮边星形**；危险区是**大面积斜线填充圆**；三者在亮度与形状上都分开。
- 红绿色弱（deuteranopia / protanopia）：敌方与危险区色相接近（黄绿偏暖），但敌方是小尺寸圆环/星点、危险区是大块 hatch + 虚线边，第二编码仍可区分；我方弹幕保持最高亮实心箭头，与敌方圆形/星形不混。
- `semantic_legend.jpg` 与 `semantic_simulations.jpg` 给出 7 类语义在正常/灰度/红绿色弱下的形状对照。

## 3. 层级与地标

`js/game.js#render` 世界层顺序（关键段）：

1. 水面/生物/地标 `under` → 岩石/地标 `over`
2. 武器领域/`fx` → `vfx`（粒子特效）→ `renderBossStageFx`
3. `fishSchool.render`（敌鱼 + 敌方弹幕）→ `_renderThreatMarkers`（预警环/`!`）→ `_renderFishStatus`
4. `hud.renderWorld`（伤害数字/冲击形；避让 HUD 障碍）
5. 船体与船体装饰 → `boss.renderOver`（Boss 本体 + 预警/危险区）→ 玩家炮弹 `cannon.render`（在最上层，压过特效）
6. postfx → `_renderEdgeCues`（屏幕边缘方向提示）→ HUD 屏幕层（`mode.renderUI`）

结论：**弹幕在粒子/特效之上**（敌方弹幕在 `vfx` 之后；我方炮弹在 `vfx`/Boss 之后）；**HUD 在弹幕之上**但最小 HUD 只占四角/顶边；预警文字/边缘提示不压操作区。海图地标为静态低饱和手绘（岩/浮标/沉船/灯屋）带墨线轮廓，与高亮移动的弹幕在颜色、亮度、形状与运动上均不同（见 `scenes/after_*` 与 `after_boss_*`）。

## 4. 预警时长与屏幕外提示

- 配置/运行时预警时长全量扫描（`metrics_after.json#telegraphs`）：最小为游鱼冲刺 `0.36s`，`under03=[]`，全部 ≥0.3s；精英与 Boss：电鳗 `0.72s`、裂礁鱼 `0.95s`、雷躯 `1.05s`、唤潮 `0.95s`、断潮猎手 `0.9s`、礁甲卫 `1.0s`、令旗官 `1.0s`、Boss telegraph `0.8–1.1s`、Boss enrageTelegraph `0.6–1.0s`、落点 warning `1.05–1.1s`。
- 统一失明兜底：`game._readabilityThreats` 扫描所有鱼/精英蓄力与 Boss telegraph，屏幕内用 `drawThreatWarning` 画虚线环 + 旋转刻度 + `!` 三角；屏幕外用 `_renderEdgeCues` 画方向楔形 + 文字标签（实测 `telegraph` 5 个威胁标签：电鳗蓄电/河豚引爆/裂礁冲刺/精英·雷躯/精英·唤潮；`edge` 3 个屏幕外标签：裂礁冲刺/精英·断潮猎手/电鳗蓄电）。Boss 使用自身 `_drawOffscreenCue`（已有方向箭头 + 招式文字 + 进度条）。
- Boss 与另一套弹幕叠加：`fish.js` 新增 `_holdNewAttacks`，`game.js` 在 Boss `telegraph`/`strike` 期间置真，暂停**新起手**的鱼群远程/冲撞蓄力（已在场的攻击继续并带预警）；实测 `telegraphs.bossGuard = { hold: true, budget: 0, bossState: 'telegraph' }`，避免 Boss 预警窗口叠加一套刚起手、来不及反应的弹幕。

## 5. HUD 精简与触屏安全区

- 战斗 HUD 只保留：生命（含护盾/护免/低血/减速/中毒等状态小签）、等级（+细经验条）、冲刺与技能冷却（右下动作环 + 风暴之眼）、连杀/潮涌（右上）、Boss 血/阶段（底部条）、撤离/风暴阶段倒计时（顶中紧凑条）；**移出**：小地图、击杀/计时面板、击杀滚动条、构筑图标条、Buff 条、阶段签、异常徽章。暂停页新增 4 行战况（击杀/鱼获/计时/阶段、等级/进化/连杀/道具、构筑、撤离/提示），结算页保持完整战报；`_renderModalHud` 只留生命/等级/经验/提示。
- 三视口布局检测（`metrics_after.json#viewports.*.layout`）：1280×720 / 960×540 / 844×390 全部 `inBounds=true`、`overlaps=[]`（暂停、Boss 条、冲刺、技能、左/右上 HUD 互不压），`hudObstacles=4`（战斗飘字避让区收敛到真实可见 HUD）。按钮热区：冲刺/技能中心距 ≥ 74px、半径和 52px；暂停按钮 `max(44,24)` 扩展热区；触屏安全区仍通过 `game.safe` + `controlLayout(sw,sh)` 计算（regress「极端安全区」与「双指」用例通过）。
