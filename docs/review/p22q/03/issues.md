# P22-Q03 「不可读」问题清单与修复

| # | 问题（before） | 现象 / 风险 | 修复（after） | 证据 |
|---|---|---|---|---|
| 1 | HUD 信息过载 | 小地图、击杀/计时面板、击杀滚动条、构筑图标、Buff 条、阶段签、异常徽章同时挤在四角；844×390 下占掉约 1/3 屏宽，容易压住弹幕与操作区 | 新最小战斗 HUD：仅生命/等级、冲刺/技能冷却、连杀/潮涌、Boss 血与阶段、撤离阶段倒计时；其余进暂停（4 行战况）与结算 | `before_after_sheet.jpg`、`scenes/{before,after}_normal_*.jpg`、`scenes/after_pause_*.jpg`；`hudObstacles 6 → 4` |
| 2 | 敌方弹幕与玩家弹幕形状接近 | 旧 water 弹为亮色/红色箭头状，玩家弹也是箭头；暗底密集时靠色相区分，灰度/色弱下危险 | 玩家弹改为高亮实心长箭头 + 菱形；敌方 water 弹改为**暗色圆核 + 四向刺 + 2.6Hz 外环脉冲 + 亮红描边**，墨弹为暗心红边 7 尖星；灰度下仍为暗核亮环 vs 亮实心箭头 | `scenes/after_dense_1280x720.jpg`、`dense_1280x720_gray_center.jpg`、`semantic_legend.jpg`、`semantic_simulations.jpg` |
| 3 | 可拾取物与弹幕混在一起 | 经验球小菱形、无外环，密集弹幕里被当成子弹/被忽略 | 经验球加呼吸虚线外环 + 四角菱形光点（青绿；大球琥珀），补给节点保持环+菱形+图标 | `scenes/after_normal_1280x720.jpg`（船周 5 个呼吸环经验球）、`readability.drawPickupRing` |
| 4 | 护盾/治疗缺少统一第二编码 | 寒潮护盾是 3 段弧，救生筏是细十字，颜色与其它元素混 | 统一 `drawShieldRing`（双实线弧 + 8 刻度 + 旋转虚线环）与 `drawHealPlus`（深墨底 + 绿色十字 + 上升粒子） | `scenes/after_normal_1280x720.jpg`（护盾环/状态签）、`scenes/after_telegraph_1280x720.jpg` |
| 5 | 鱼/精英蓄力不一定“看得见” | 只靠各鱼种自绘小幅提示；不同鱼种表现不一致，难判断 0.3s 预警 | `_readabilityThreats` 统一扫描蓄力/冲撞/电/毒/召唤/affix，屏幕内画虚线警戒环 + 旋转刻度 + `!` 三角；Boss 仍用 dangerPath + 招式文字 | `scenes/after_telegraph_1280x720.jpg`；`metrics_after.json#special.telegraph`（5 个标签） |
| 6 | 屏幕外攻击无方向提示 | 裂礁鱼/电鳗/精英从屏幕外蓄力或冲入时只能挨打后才发现 | `_renderEdgeCues` 在屏幕边缘画方向楔形 + 文字标签（电鳗蓄电/裂礁冲刺/精英·断潮猎手/来袭），按方向分桶最多 6 个 | `scenes/after_edge_cue_1280x720.jpg`；`metrics_after.json#special.edge`（3 个边缘标签） |
| 7 | 预警时长不统一，Boss 与小怪同时起手 | 鱼种 windup 0.36–1.05s、Boss telegraph 0.8–1.1s；Boss 预警窗口可能叠加新起手的鱼群弹幕 | 全量核对最低 0.36s（`under03=[]`）；Boss `telegraph`/`strike` 期间 `fishSchool._holdNewAttacks=true` 暂停新起手远程/冲撞（已起手继续并带预警） | `metrics_after.json#telegraphs`（min=0.36、`bossGuard={hold:true,budget:0}`） |
| 8 | 伤害数字/Boss 预警被 HUD 挡 | 旧 HUD 面板占据避让区，飘字被压缩；Boss 阶段 844×390 下按钮/血条/小地图拥挤 | 最小 HUD 把障碍减为 4 块；`hudObstacles` 与真实可见元素一致；Boss 条移到底部居中，按钮保持在右下角安全区 | `metrics_after.json#viewports.*.layout`（三视口 `overlaps=[]`、`inBounds=true`） |
| 9 | 低血/受击提示遮中心 | 全屏径向红晕从 0.34/0.40 半径起，中心外仍压弹幕 | 改为外缘提示（内半径 0.52/0.54，最高 0.13/0.14）+ 边框脉冲，中心完全透明 | 代码 `js/hud.js` `_renderMinimalCombatHud` / `_renderOverlay` |

## 未做/边界说明

- 未换整套 UI（Q11 负责视觉统一）；未改数值/卡牌/模式；未改 `js/levelup.js`、`js/menu.js`、`js/config.js`。
- `js/fish.js` 只加 2 行 Boss 预警公平性开关（`_holdNewAttacks` 字段与预算置零），不改鱼种数值/行为；若 Q07 重做 Boss/敌人，可保留该开关。
- 地标未重画（属 Q06/美术）；本轮通过层级与既有墨线静态外观验证不与弹幕混淆。
