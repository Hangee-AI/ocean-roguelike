# P18-B1 模式实跑记录（探针原始数据见 evidence/*.json）

## 1. 海王试炼（Boss Rush）连打 3 轮

- 探针：`docs/handoff/P18-B1/scripts/b1_bossrush_probe.py` → `evidence/bossrush_probe.json`（28/28 PASS）
- 入口：真实鼠标 `主菜单 → 模式牌 → 海王试炼行 → 起锚出海`
- 规则核对：`noMapEvents/noTimeout/noEvac/noShark/noAttrition` 均为真；五王顺序 `reef → ice → village → graveyard → trench`

| 轮 | 通关 | 狂潮相位 | 预警招式 | 击破 | 遗物 | 分数 | 选卡节点 | 重开（点击→第 1 王预警） |
|---|---|---|---|---|---|---|---|---|
| 1 | 是 | 5/5 王 `tide=true` | 5/5 王均有招式，379 次 telegraph | 5/5 | 140 | 6160 | 出征整备×2 + 潮汐补给×4 | 99 帧 ≈ 3.3s 模拟 / ~13ms 脚本 |
| 2 | 是 | 5/5 | 5/5，368 次 telegraph | 5/5 | 140 | 5981 | 潮汐补给×4 | 99 帧 ≈ 3.3s |
| 3 | 是 | 5/5 | 5/5，363 次 telegraph | 5/5 | 140 | 5941 | 潮汐补给×4 | 99 帧 ≈ 3.3s |

- 失败路径 1（船沉）：第 3 轮重开后船体归 0 → 结算标题「试炼中断」、副标题「击破 0/5 王 · 船体耗尽」、短句写明「点『再战一轮』从第 1 王重来」、按钮「再战一轮」；真实点击后回到第 1 王新局（cleared=0）。
- 失败路径 2（海王遁走）：`boss._leave` 触发 `state=leave, done=true` → 判负，结算副标题含「海王遁走」。
- 取证截图：`screenshots/bossrush_boss_telegraph_960x540.png`、`bossrush_result_960x540.png`、`bossrush_fail_retry_960x540.png`。

## 2. 每日潮汐（Daily Tide）3 个不同日期

- 探针：`docs/handoff/P18-B1/scripts/b1_dailytide_probe.py` → `evidence/dailytide_probe.json`（35/35 PASS）
- 入口：真实鼠标 `主菜单 → 模式牌 → 每日潮汐行 → 起锚出海`
- 菜单显示：未挑战时为 `今日 <日期> · 未挑战`；结算回菜单后为 `已挑战 · 最佳 <分数>`，规则行同时带 `今日种子 <日期> · 已挑战 · 最佳 N · 词缀「X」`

| 日期 | 种子 | 地图（MapGen seed / 模板 / 群系） | 契约 | 精英词缀 | 首次遗物 | 今日最佳 | HUD 行 |
|---|---|---|---|---|---|---|---|
| 20261217 | 20261217 | 20261217 / 双海峡 / ice | 重浪 + 丰潮 | 分裂 | 41 | 1347 | 种子 20261217 · 重浪/丰潮 |
| 20261218 | 20261218 | 20261218#r2 / 开阔深渊 / graveyard | 密雾 + 重浪 | 唤潮 | 35 | 1247 | 种子 20261218 · 密雾/重浪 |
| 20261219 | 20261219 | 20261219#r1 / 礁湖之眼 / reef | 怒潮 + 静潮 | 迅捷 | 34 | 1237 | 种子 20261219 · 怒潮/静潮 |

- 狂潮相位口径：三日 `boss.trial === true`（`isTrialMode` 含 `daily_tide`/`boss_rush`；Boss 首轮循环后进狂潮相位）。
- 首次结果/防刷：
  - 20261217 首次通关结果写盘；同日重玩（再跑今日潮）`pending.relics=0`，结算短句含「今日已挑战 · 本次为练习不计奖励」，`first.at` 不变，`attempts≥2`。
  - 跑过 20261218/20261219 后把日期改回 20261217 再通关：`pending.relics=0`，`tideTodaySummary.challenged=true`，不重复给奖励。
- 可复现：两个全新浏览器上下文同日（20261217）同输入跑 300 帧，以下字段完全一致：
  `seed/mapSeed/mapTpl/mapBiome/plan/affixOverride/bossTrial/kills/xp/t/shipX/shipY/hp/firstFish/lv`（repro：双海峡/ice，kills=4，t=9.37，hp=99，lv=2）。
- 截图：`screenshots/dailytide_result_960x540.png`。
- 三视口入口/HUD/结算：`scripts/b1_ui_probe.py` → `evidence/ui_probe.json`（3×15 PASS；320/390/1280 模式行高 50/60/46；console/pageerror/HTTP=0）。
