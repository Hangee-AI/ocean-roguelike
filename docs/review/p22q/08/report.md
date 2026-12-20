# P22-Q08 现有武器与进化质量返修 · 报告

- 基线：`deliver/P21-INT1` @ `0a5ed24`
- 分支：`deliver/P22Q-08`
- 证据目录：`docs/review/p22q/08/`
- 结论：**通过**（武器/进化质量矩阵、最弱 3 把重做、单源一致性检查、3 套流派通关、门禁全绿）

## 碰热文件

- `js/game.js`：删除 `_evoCardChoices` 中手写的 `evolveCleaver/evolveTether/evolveRicochet` 第二份进化卡；回血卡改读 `cards3.CARD_HEAL`；升级卡描述改读 `cardRule`。
- `js/content.js`：`fishDamageMul` 增加缚潮索钉身易伤倍率（保持原有硬壳/精英/撞鱼分支语义不变）。
- `tools/check_text_values.mjs`：修理包升级卡检查从“读 CONFIG.items.repair（90%）”改为“升级回血读 CARD_HEAL，道具回血读 config”。
- `package.json`：`check:text` 追加 `node tools/check_content_single_source.mjs`。

未触碰：`js/hud.js`、`js/menu.js` 视觉呈现、`js/levelup.js`、`js/config.js` 的 XP/进度段、`js/biomeBoss.js`、`js/biomes*`。

## 交付物

| 验收项 | 证据 |
|---|---|
| 武器/进化质量矩阵（18 武器 / 22 进化：身份、关键决策、2 配合、最少可用等级） | `weapons_quality.md` |
| 最弱 3 把 before/after（鲸油喷筒 / 缚潮索 / 拖网） | `weakest3_before_after.md`、`verify_before.json`、`verify_after.json`、`tools/verify_weapons.py` |
| 单源一致性检查（卡面/升级/图鉴/HUD/模拟器） | `tools/check_content_single_source.mjs`、`gates/check-text.txt` |
| 3 套流派通关 / 648 窗口 | `archetype_clears.md`、`results-p22q08-648.json`、`summary-p22q08-648.json` |
| 门禁 | `gates/build-gate.txt`、`gates/check-text.txt`、`gates/check-pack.txt`、`gates/p18_gate.txt`、`gates/regress-full.txt` |

## 关键改动

1. **三把最弱武器重做（规则变化，不是 +数值）**
   - 鲸油喷筒：Lv2 起每 2 喷回火点燃油膜与扇形内鱼；进化后每喷回火 + 双油池。
   - 缚潮索：把最硬目标钉到船头弧内并施加 +18% 钉身易伤（统一伤害结算生效）。
   - 拖网：Lv2 起单次兜住 ≥3 条触发收网爆发，额外伤害并拉向网心，带收网环与事件。
2. **卡面/图鉴/升级/模拟器单源**
   - `cards3.cardRule` 为全部 18 把武器（含此前遗漏的斩浪斧/缚潮索/回潮刃）提供从 `CONFIG.weapons` 读取的规则；被动卡面改读 `config.weapons[*].desc`。
   - 回血卡 `repair/repair2/repair3` 统一从 `CARD_HEAL` 读取（30/20/10%），不再与消耗品修理包 90% 混写。
   - `game.js` 不再手写三条新进化卡，全部从 `EVOLUTIONS` 循环派生。
   - 新增 `tools/check_content_single_source.mjs` 并接入 `npm run check:text`，自动校验卡面数字、回血表、进化文案、重做机制字段与 HUD/菜单/模拟器单源引用。
3. **旧占位/漂移清理**
   - 修复“获得 拖网/鲸油/缚潮索”卡面此前落到默认“拿取后立刻生效”的问题；`WEAPON_DESC/COST/LORE_SHORT/EVOLUTIONS` 与新机制同步。

## 门禁结果

- `node tools/build-gate.mjs --skip-sim`：PASS（127 文件语法 / 359 import / 缺失 0）
- `npm run check:text`：PASS（原 33 项 + 新增武器/进化单源一致性全过）
- `npm run check:pack`：PASS（发布包 224 文件 3.74MB / 上限 4MB）
- `python3 tools/p18_gate.py`：PASS 22 / FAIL 0 / BLOCKED 0（`gates/p18_gate.txt`）
- `python3 tools/regress/run.py`：全量 736 通过 / 1 失败（`gates/regress-full.txt`）；唯一失败项为 `P21-17 性能 p95≤4ms`，发生在与 648 仿真/其它回归并发运行时（p95 21.2ms，p50 0.6ms）；随后无并发单独重跑 `--only perf` 为 18 通过 / 0 失败（`gates/regress-perf-rerun.txt`，p50/p95 恢复阈值内）。本轮未改渲染/性能路径。
- 648：items 90.1% / noitems 63.0% / 依赖差 27.1pp / 0 错误（`results-p22q08-648.json` / `summary-p22q08-648.json`）

## 未解决 / 下一轮观察

- `depthcharge`（0.6%）与 `lantern`（0.3%）样本过少但已有独立身份，保留观察。
- `cleaver/ricochet` 未进入 648 bot 偏好表，本轮未改其数值；下一轮如需纳入 648 覆盖，应把新武器加入仿真偏好表（不在本轮改 648 口径）。
