结论：PASS

# P21-05 · 三把新武器 + 三条进化（交付报告）

- **分支**：`deliver/P21-05`（从 `p20-rc2` / `5747608` 拉出）
- **代码/证据提交**：`3b04c609fabcecd9cf11244a40d6d8ef9017ac1a`（`3b04c60`）
- **报告提交**：本报告为 docs-only 增补，分支头以 `git ls-remote` 为准
- **口径**：对外数字只用 R-19-01 那套；本次新内容不改变已定对外数字

## 改动文件

**运行时代码（js/**）**
- `js/config.js`：新增 `weapons.cleaver/tether/ricochet`、`meta.upgrades.cleaverUnlock/tetherUnlock/ricochetUnlock`、`evolution.evoCleaver*/evoTether*/evoRicochet*`、`buildFocus.newWeaponWeight/newWeapons`
- `js/weapons.js`：追加 `Cleaver`、`Tether`、`Ricochet` 三个新武器类（未改既有武器类）
- `js/game.js`：新武器组件装配/升级/进化、卡池、`_picked`/图标/渲染/事件音效/权重、`_makePlayer` 开局装配解锁
- `js/levelup.js`：卡面标签/图标/进化链/说明、新档前三局新卡保底优先轮换三把 P21 新武器
- `js/codexdata.js`：`WEAPON_ORDER`、`WEAPON_DESC/COST/LORE_SHORT`、`EVOLUTIONS`、`P18_NEW`、`P18_CATALOG` 登记
- `js/hud.js` / `js/result.js`：进化名、构筑条、结果武器名登记
- `js/menu.js`：协同文案、图鉴矢量图标回退（新武器/新进化不再是遗物占位符）、船坞 14 项改造在 320 宽下的紧凑布局
- `js/meta.js`：新解锁节点映射与 `unlockedWeapons()` 补发
- `js/feedback.js` / `js/vfx.js` / `js/audio.js` / `js/artstyle.js` / `js/ship.js` / `js/fish.js`：命中档案、战斗回执/音效、船体构件/进化构件、鱼对象池新字段复位
- `js/design/icon-data.js`：由 `tools/build_icons.mjs` 重新生成
- `assets/icons/svg/{cleaver,tether,ricochet,evo_cleaver,evo_tether,evo_ricochet}.svg`：6 个新矢量图标源

**文档/证据**：`docs/review/p21/05/**`（审计、648 数据、机制验证、10 局记录、脚本、三视口截图、门禁输出）

**是否碰共享文件**：碰了。
- `js/codexdata.js`：只追加三把武器/三条进化/新潮目录条目，未改旧条目数值与顺序（旧 15 把保持在前）
- `js/config.js`：只追加新武器/新进化/新解锁节点/新卡权重字段，未改任何旧武器/旧被动/旧进化数值
- `js/levelup.js`：只新增新卡标签与 `_p18EnsureNewWeapon` 的新档保底（优先轮换三把 P21 新武器；不改既有选卡概率与 `picksPerLevel`）
- `js/game.js` / `js/menu.js` / `js/result.js` / `js/hud.js` / `js/meta.js`：只做新武器/新进化/新解锁登记与局部渲染回退，不改主循环节奏、旧模式与旧 UI 结构
- `js/weapons.js` / `js/fish.js` / `js/ship.js` / `js/vfx.js` / `js/feedback.js` / `js/audio.js` / `js/artstyle.js`：既有文件仅追加新类/新分支/新字段复位
- 未碰：`docs/**`（除本任务证据与报告）、`_sim/**`、`project.config.json`、任何 Boss 文件、任何地图生成文件

## 1. 武器定位审计（先审计再接新动词）

审计表见 [01-weapon-audit.md](file:///workspace/ocean/docs/review/p21/05/01-weapon-audit.md)。现有 15 把主动武器覆盖：两舷齐射、点名感电、诱鱼灼烧、召唤补刀、聚怪漩涡、突进冲撞、船周减速、船尾水雷、旋转光柱、船首破甲、环波推场、近身触手、船尾拖网、远投震爆、喷油待燃。

补齐的三个现有池没有的动词（不是换皮）：

| id | 名称 | 新动词 | 真实代价 | 进化（配套被动） |
|---|---|---|---|---|
| `cleaver` | 斩浪斧 | **航速蓄势→满势重斩；冲刺/撞角追加回斩**（近战/冲撞协同） | 停船蓄不起势；只覆盖船头弧；船尾空挥 | 回澜斩（+ 撞角 `ram` Lv1） |
| `tether` | 缚潮索 | **系留拖拽**：钩住最硬的鱼拴在船侧拖走，把鱼体当拖撞武器；被系留鱼遭压制无法扑船 | 同时只拴少数；拉远断索；不提供额外生存数值 | 绞海双索（+ 潮汐共鸣 `tide` Lv1） |
| `ricochet` | 回潮刃 | **弹射烙潮印→带印鱼死亡潮爆并传印连锁**（清群/连锁） | 只认最近；无鱼可弹白飞一趟；回手间隔 | 裂潮轮刃（+ 余烬引线 `ember` Lv1） |

## 2. 三条进化（进实际可玩树）

- `EVO_CHAIN` / `_evoCardChoices` / `_evolve` / `EVOLUTIONS` / `P18_CATALOG` 均已登记；条件为武器 Lv2 + 配套被动 Lv1，二选一/三选一卡池实际可出。
- 回澜斩：满势重斩变 360° 环斩并放出前方回澜波（`evoCleaverWave/Range`）。
- 绞海双索：额外一条索、双索绕船绞拽，拖撞倍率提高并带 `impact` 重击（可拖碎冻结目标）。
- 裂潮轮刃：双刃齐发、弹射 +2、潮爆倍率/范围提高，潮爆给周围挂燃烧并点燃油污。
- 新流派组合：斩浪斧+撞角+冲角（近战冲撞流）、缚潮索+潮汐+寒潮/引雷（拖拽控场流）、回潮刃+余烬+鲸油/舷炮（潮印连锁引爆流）；均可与既有被动/船体改造组合。

## 3. 非数值协同（每把 ≥2 个现有武器/船体改造）

机器验证见 [mechanics.md](file:///workspace/ocean/docs/review/p21/05/evidence/mechanics.md)（`mechanics.json`，7/7 PASS + 6 图标注册 PASS）：
- 斩浪斧：`+ 寒潮/静滞` 满势重斩走 `impact` 触发碎冰（PASS）；`+ 突进冲角` `ship.ramming` 追加回斩（PASS）；`+ 撞角被动` 重斩附带湿身（PASS）。
- 缚潮索：系留拖拽/拖撞并打湿目标与拖撞鱼（接 `引雷桅杆`/`寒潮`，PASS）；`+ 冻结` 进化拖撞碎冰（PASS）。
- 回潮刃：带印鱼燃烧死亡当火种引爆油池（接 `鲸油喷筒`/`灯笼`，PASS）；带印死亡潮爆传印连锁清群（接 `舷侧火炮`/`深水炸弹` 范围收割，PASS）。

## 4. 获取/解锁入口（无付费/无广告）

- 三把新武器均在普通升级三选一卡池中可直接获得/升级（`CONFIG.weapons` + `_openChoices`），不进付费/广告。
- 新档前三局 `_p18EnsureNewWeapon` 保底轮换露出三把 P21 新武器（`P18_NEW.weapons` / 优先级列表），并在「新潮」图鉴 `P18_CATALOG` 有条目与获取时机说明。
- 船坞新增 3 个可解锁/装配节点：`斩浪斧架`/`缚潮绞盘`/`回潮刃匣`（遗物解锁，出海可选，`meta.js` + `_makePlayer` loadout）；320/390 船坞布局已适配 14 项。
- P21-15 统计工具可读：新武器与进化已登记在 `WEAPON_ORDER` / `EVOLUTIONS` / `P18_NEW` / `P18_CATALOG` / `CONFIG.weapons`，没有另造一套；P21-15 分支的 `p21_coverage.py` 读取这些结构即可覆盖。

## 5. 独立测试：10 局（被选、被用于通关）

记录：[weapons10.md](file:///workspace/ocean/docs/review/p21/05/evidence/weapons10.md) / `weapons10.json`（脚本 `docs/review/p21/05/tools/p21_05_weapons10.py`，真实 `Game.update(1/30)` 无头 Chrome，960×540；有道具 maxCarry=2）。
- 10/10 局至少 1 把新武器被选入实战；**9/10 局带新武器通关**（1 局 `sim7` 缚潮索偏守构筑 128.9s 沉船，非卡死）。
- 焦点武器命中 9/10（1 局焦点斩浪斧未出、改选回潮刃）；带焦点武器通关 8/10。
- 三把各自「被选/通关」：回澜斩 4/3、绞海双索 3/2、裂潮轮刃 4/4。
- 10/10 局发生进化；`cleaverSlash`/`tetherBind`/`tetherSlam`/`ricochetThrow`/`ricochetHit`/`markBurst` 战斗事件均有真实触发（非只拿不用）。
- 页面错误 0；运行错误 0。

## 6. 648 平衡（对比 P21-15 基线）

详见 [02-balance-648.md](file:///workspace/ocean/docs/review/p21/05/02-balance-648.md)，原始数据 `docs/review/p21/05/evidence/results-p21-05-648-final2.json` / `summary-p21-05-648-final2.json`（648 局，`--workers 8`）：
- 有道具：**89.2%**（289/324） vs 基线 90.1%（-0.9pp，验收 89–93% PASS）
- 无道具：**61.7%**（200/324） vs 基线 62.3%（-0.6pp，验收 59–63% PASS）
- 依赖差：**27.5pp** vs 基线 27.8pp（验收 ≤30pp PASS）
- 流派极差 7.4 / 12.4pp（基线 4.9 / 8.6；≤15pp）；错误局 0；首个升级 21.15/22.97s、首次进化 66.48/65.35s（与基线同量级）；不重复核心构筑 484。
- 新武器露出：有道具 cleaver 17 局/88.2%、tether 7/71.4%、ricochet 18/94.4%；无道具 cleaver 5/100%、tether 11/63.6%、ricochet 10/80.0%。
- 旧武器：两臂各 14 把旧武器均有被选入实战（≥3 要求），未出现旧武器全面淘汰。
- 定版参数：新卡未持有权重 0.25（`buildFocus.newWeaponWeight`），外加数值/系留压制（`stunT`）调整。

## 7. 门禁输出（与代码提交同一工作树，全部通过）

- `node tools/build-gate.mjs --skip-sim`：`BUILD GATE: PASS`（模块图 121 文件 / 346 条本地 import，缺失 0；skip-sim 跳过模拟器重编译/console 扫描）
- `node tools/check_text_values.mjs`：`文案数值检查：33 项，失败 0 项。全部与 config 一致。`
- `node server/package-check.mjs`：`发布包：218 文件 · 3.96 MB（主包，上限 4.00 MB）`；`PACK CHECK: PASS`
- `node tools/check_single_source.mjs`：`单一数据源检查：全部通过`
- `python3 tools/p18_gate.py`：`P18 门禁汇总：PASS 22 / FAIL 0 / BLOCKED 0`
- `python3 tools/regress/run.py --quick`：`通过 521 项，失败 0 项`

门禁原文件：`docs/review/p21/05/evidence/gates/{build-gate,check-text,check-pack,check-single-source,p18-gate,regress-quick}.*`

## 8. 验收逐条对照

| 验收项 | 结果 | 证据 |
|---|---|---|
| 3/3 有可辨识独立机制（近战冲撞 / 拖拽控制 / 清群连锁） | PASS | 审计表、`mechanics.md` 7/7、`weapons.js` 三个新类 |
| 3 条进化都进实际可玩树并形成 ≥1 个新流派组合 | PASS | `config.js#evolution`、`codexdata.js#EVOLUTIONS`、`_evoCardChoices`、10 局 10/10 进化 |
| 每把与 ≥2 现有武器/船体改造产生不同配合（非数值） | PASS | `mechanics.md`：碎冰/冲刺回斩/撞角湿身/打湿接雷冰/拖碎冻结/燃烧引爆/死亡连锁 |
| 有 3 把新武器获取/解锁入口，无付费/广告 | PASS | 普通卡池 + 新档前三局保底露出 + 船坞 3 个遗物解锁/装配 + 新潮图鉴条目 |
| 10 局里被选、被用于通关 | PASS | `weapons10.md`：10/10 含新武器，9/10 带新武器通关；三把均被选且用于通关；0 错误 |
| 648 不因它们失衡（对比基线 90.1 / 62.3 / 27.8pp） | PASS | 89.2% / 61.7% / 27.5pp，errors 0，旧武器 14/14 仍被选 |
| 不出现旧武器全面淘汰（旧武器仍有 ≥3 被选） | PASS | 两臂 14 把旧武器均被选 |
| 美术不是占位图/文字按钮（图标、卡面、战斗反馈） | PASS | 6 个新 SVG 图标注册；卡面截图、图鉴截图、局内战斗截图（矢量图标 + 专属 VFX/音效 + 船体构件/进化构件）；图鉴不再退化成遗物占位符 |
| 移动端触控与低端表现正常 | PASS | 390×844 真实 `touchscreen.tap` 选中回潮刃（`shots.json#touch_390x844`）；390/320 卡面/战斗截图无遮挡；320 船坞 14 项可点布局；`build-gate`/`regress` 无 console/page 错误 |
| 不新增第 4 把以上、不新做第六张地图、不做付费获取 | PASS | 仅 3 把武器/3 条进化；未改地图与付费 |

## 9. 边界与说明

- 未改任何 Boss 文件与地图生成文件；未触碰 `docs/**` 除本任务证据与报告外的内容；未触碰 `_sim/**`、`project.config.json`。
- 648 迭代过程（84.0/53.1 → 87.0/56.5 → 89.2/60.2 → 88.9/59.9 → 定版 89.2/61.7）已记录在 `02-balance-648.md`；最终证据以 `*-final2.*` 为准。
- 发布包 3.96MB 仍在 4.00MB 上限内（0.04MB 余量），后续合入新内容需注意包体。
