# P22-Q09 船 / 改造 / 契约 / 遗物道具 / 事件 / 剧情质量返修 · 报告

- 基线：`deliver/P21-INT1` @ `0a5ed24`
- 分支：`deliver/P22Q-09`
- 证据目录：`docs/review/p22q/09/`
- 结论：**通过**（5 船规则各异且蓝图锁真实、8 改造 + 3 契约逐项过审、10 件道具重做、事件补齐分支、剧情压成一屏短传记、旧档可读、门禁全绿）

## 碰热文件

- `js/game.js`：`_useItem` / `_updateItems` / `_updateItemFields` / `_updateLastStand` / `_updateGhostRevives` / `_renderItemFields`（10 件道具重做与可见反馈；未改 XP/升级/视觉主结构）。
- `js/content.js`：事件数据 `RUN_EVENTS.defs`（漂流宝箱/沉没祭坛/商船补给补 2 选项与一句话文案）；未改鱼/Boss 数值。
- `js/runEvents.js`：通用事件统一走 `_updateChoice`；新增事件与 Boss/升级/契约互斥顺延 4 秒；`_applyAltarBoon` 提取复用。
- `js/worlddata.js`：`STORY` 10 段压成一屏短传记（名词统一）。
- `js/codexdata.js`：`ITEM_RULE` / `ITEM_LORE`（道具段，非武器/进化段）。
- `js/config.js`：`items` 段新增可见触发字段（并把顺风旗/火药/幽灵帆/静滞/修理护盾微调到可感知档）；`pressure` 中后段小幅补偿（起浪 1.05/1.03、加压 1.09/1.11、神化 1.13/1.15、收尾 1.17/1.21）把事件分支改造后的 648 收回 89–93 / 59–63 窗口（未改 XP/进度段）。
- `js/meta.js`：`shipBlueprintOwned` / `shipId` / `setShip` 蓝图船真锁。

未触碰：`js/hud.js`、`js/menu.js` 视觉呈现、`js/levelup.js`、`js/config.js` 的 XP/进度段、`js/biomeBoss.js`、`js/biomes*`。

## 5 条关键改动 before / after

| # | 改动 | Before | After | 证据 |
|---|---|---|---|---|
| 1 | 蓝图船假可选 | `meta.setShip('ship_icebreaker')` 无图纸也返回 true；旧档可把蓝图船设成在用 | 无图纸返回 false，`shipId()` 回落 `sail`；持图纸后才可设 | `verify_q09.json`：`lockedSetFalse=true`、`lockedFallback=true`、`unlockedSetTrue=true` |
| 2 | 静海契约漏封新武器 | `_wrapWeapons` 手写 12 个旧武器键；trawl/depthcharge/whaleoil/cleaver/tether/ricochet 仍开火 | 从 `WEAPON_ORDER` 派生全部 18 个主动武器实例；`wrappedWeapons()` 可核 | `verify_q09.json`：`contracts.allWeaponsWrapped=true`、`wrapped` 18 项 |
| 3 | 漂流宝箱/祭坛/商船无分支 | 只有停船自动触发（宝箱/商船）或单一献祭（祭坛），无二选一 | 三者各 2 个显式选项：撬开/放走、献祭/不碰、领补给/不接货；结果不同且可拒绝 | `verify_q09.json`：`events.branches`（+60 分/2 补给 vs 0；-30 血+永久强化 vs 0；2 补给+追兵 vs 0） |
| 4 | 10 件道具纯数值/无反馈 | 修理包/顺风旗/火药/幽灵帆/灯塔/斗篷/号角/侦察/静滞/救生筏只有 buff 或单一效果 | 全部有规则变化 + 可见触发：护盾 1.5s、顺风尾流、回火脉冲、幽灵震开、灯塔减速、藻屑惊鱼、号角减速、侦察惊鱼、静滞碎冰 20、救生筏脉冲 + 保底浮起 | `verify_q09.json`：`items` 10 项实测数值 |
| 5 | 剧情文本墙 | 10 段剧情共 917 字，最长单段 174 字；多段 3 行说明文 | 压成一屏短传记共 572 字（-37.6%），最长 103 字；五海/五船/武器名词统一 | `story_before.json` / `story_after.json` |

## 事件分支测试

- 静态：8 个通用事件中 3 个补显式 2 选项（driftChest/altar/merchant），3 个每海 3 选项（tideBell/wreckCache/fogLamp × 5 海），5 个海图事件各 2 选项；stormEye 为“驶入抢分/离开”区域二择，survivor 为“挂钩护送/放弃”二结果。
- 运行：`verify_q09.json` 的 `events.branches` 验证三个新分支选项的分数/船体/补给/延迟追兵/永久强化差异；`events.defs` 列出每个事件与每海变体的选项数（均 ≥2，除区域/护送二择事件）。
- 触发保护：`RunEvents.update` 在 Boss 战、升级面板、契约卡占用时把事件顺延 4 秒，不再互相吞掉。

## 旧存档迁移

- 未改任何存档版本号/键名：`nuchaogufan_meta_v1`（v1）、`nuchaogufan_contracts_v1`（v1）、`nuchaogufan_world_v1`（v2）保持兼容。
- `meta._load` 对缺失/非法/未持图纸的船型回落 `sail`，不丢遗物/改造/装备。
- `tools/regress/run.py` 的三份年代旧档（era-a/b/c）迁移、继续一局、重载保留用例见 `gates/regress-full.txt`。

## 门禁结果

- `node tools/build-gate.mjs --skip-sim`：PASS
- `npm run check:text`：PASS（33 项）
- `npm run check:pack`：PASS
- `python3 tools/p18_gate.py`：PASS 22 / FAIL 0 / BLOCKED 0（`gates/p18_gate.txt`）
- `python3 tools/regress/run.py`：通过 737 项 / 失败 0 项（`gates/regress-full.txt`，单独运行）
- 648（`results-p22q09-648.json` / `summary-p22q09-648.json`）：items **89.5%**（89–93 窗口）/ noitems **61.1%**（59–63 窗口）/ 依赖差 **28.4pp**（≤30）/ 0 错误；全局去重核心构筑 101。
  - 事件分支改造曾把 noitems 抬到 65.1%；经事件风险/持续收益收紧 + `pressure` 中后段小幅补偿 + 道具重做强度校准后收回窗口。items 89.5 / noitems 61.1 / gap 28.4 全部落窗。

## 逐项质量表

见 `content_quality.md`（船 5 / 改造 8 / 契约 3 / 道具 15 / 事件 13 / 剧情 10）。
