# P21-10 可玩性减法 · 审计清单（D+1）

- 批次：P21-10 / 审计线（只读审计 + 允许的纯死代码/无效入口/重复提示删除）
- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`p20-rc2` → commit `5747608`（`p20/integration` @ `ce61b35`，冻结标签 `20261215-p17-p15boat` 之后的 rc2）
- 交付分支：`deliver/P21-10`（从 `p20-rc2` 拉出，不推 main / p20/integration）
- 证据目录：`docs/review/p21/10/`
  - `pick-rates-p20-rc2.json`：从仓库既有 `docs/性能/P20-13/results-p20-13-648.json`（648 局，`git` 元数据在其 `sourceMeta`）重算的武器/被动/进化选取率与胜率；**本轮未重跑 648，不把旧数据当新结果**。
  - `probe-before.json` / `probe-after.json`：首局 0–15s 横幅、船型持久化、主菜单下一步、Boss Rush 入口状态的真实浏览器探针。
  - `tools/probe_p21_10.py`：探针脚本（只读）。
- 判定口径：P0 阻塞（R0 内报）；P1 须在 R1 内修；P2 可排期。每条只出现一次，不跨级重复。

## 0. 一句话结论

**未发现 P0 阻塞**（未破坏旧存档、船、Boss、同屏双人；旧存档迁移与 521 项回归 quick 全过）。  
D+1 清单给出 **13 项低价值内容/入口/系统** 的“必删 / 合并 / 重做”项，全部带替代方案；其中 **3 项已在本分支直接落地**（死导出、首局提示互相顶掉、船型“设为在用”不持久），其余涉及卡池/进化/升级流程的改动按写入口约定只出精确 diff，标“待主线接线”。  
第一小时钩子给出 **5 个区域解锁 + 3 个契约 = 8 个具体目标池**，首局结算/记录稳定展示至少 3 个“下一局可解锁/可尝试”目标（新起手/新契约/新改造，非纯数值 grind），精确接线方案见 §4。

---

## P0（阻塞）

无。  
复核结论：旧存档（`regress --quick` 521/0）通过；船型规则（3 基础 + 2 蓝图）与 5 海图 Boss 未被删除；同屏双人 `CoopMode` 未动；卡池/权重/进化表本轮未改（主线接线后需重跑 648 确认窗口）。

---

## P1（R1 内处理）

### P1-1 首局 0–15s 四条提示互相顶掉：珊瑚目标 / 船型规则 / 图纸横幅实际没画出来

- 级别：P1
- 证据：`docs/review/p21/10/probe-before.json` → `openingBanners.rendered` 只出现 `拖动屏幕移动…`（新手 control 提示），`queue=[]`；`probe-after.json` 队列保留 `船型规则 · 撞角船…` 与 `先去珊瑚花园采一株活珊瑚…`。
- 复现（≤6 步）：
  1. 新档启动，从主菜单点「海图 · 大世界」→ 首通区域启航（或直接新档进入一局）。
  2. 开局 0–2.8s 海图引入期间，`mapbiome.js:254-262` 发出珊瑚目标横幅（priority 0），`hud.js` 因 `intro` 冻结横幅计时。
  3. `game.js:6400-6401` 同帧先 `_updateRunTips()` 出 `control` 新手提示（priority 2，`onboarding.js:12-26`），再 `_updateShipRuleBanner()` 出船型规则（priority 0，`game.js:3781-3790`）。
  4. `hud.js:1095-1097` 原 `_setBanner` 只按优先级比较，低优先级直接 return/被覆盖；`_updateShipRuleBanner` 仍把 `b.done=true`，永不重播。
  5. 3s 内玩家只看到 control 提示；船型规则、珊瑚花园目标、世界图纸横幅（`worldgame.js:229-239`）被吞。
- 期望：首局提示按优先级排队，不互相吞；首局结束后能看到船型规则与本图前 30 秒目标。
- 实际（基线）：只有新手 control 提示显示；其余横幅未渲染。
- 修复（已实现于 `deliver/P21-10`）：`js/hud.js:305` 新增 `_bannerQ`；`js/hud.js:1095-1118` `_setBanner` 在低优先级被高优先级顶掉时入队、开场同帧同优先级也保留旧横幅；`js/hud.js:1609-1621` 当前横幅到期后按队列补播。探针 before/after 对照见上。
- 影响面：首局玩家漏看船型规则（“这艘船怎么不一样”）与珊瑚花园前 30 秒目标；P21 首小时“首局知道下一局做什么”的前置信息断链。
- 建议 owner：主线玩法（hud 提示队列）已在本分支修，请合流时保留；如主线重排首 8s 提示，保留“高优先级顶掉旧横幅时入队”的语义。

### P1-2 船型「设为在用」不持久：蓝图船/基础船选完重开即回帆船（伪造的蓝图船选择）

- 级别：P1
- 证据：`docs/review/p21/10/probe-before.json` → `shipSelect={selectedShip:1,current:"ram",msg:"已设为在用"}`，`shipAfterReload={selectedShip:0,current:"sail"}`；`probe-after.json` 重开仍为 `ram`。P21-14 基线三视口同项全 FAIL（`docs/review/p21/14/baseline/evidence/probe-baseline.json`）。
- 复现（≤6 步）：
  1. 主菜单点船型牌 → 选「撞角船」或已解锁的破冰号/渔火号 → 点「设为在用」，回执“已设为在用”。
  2. 直接开一局，船型规则是对的（`game.js:1548-1554`）。
  3. 杀掉/重开 App（或刷新预览页）。
  4. 再开一局：`menu.selectedShip` 回归 0，`currentShipId()` 变回 `sail`。
- 期望：在用船型写入本地存储，重启后仍保持；未解锁/旧档缺失的蓝图船回落到基础船。
- 实际（基线）：只存在内存 `menu.selectedShip`（`js/menu.js:247-248`），无存储；重启等于回到帆船，玩家会认为“蓝图船没解锁/选了没用”。
- 修复（已实现于 `deliver/P21-10`）：`js/menu.js:45` 新增 `nuchaogufan_ship_v1`；`js/menu.js:259-267` 构造时按 id 恢复并容错；`js/menu.js:3355-3367` `_shipUseFocused` 写入 `{v:1,id}`；启动时仍由 `currentShipId()/_normalizeShip()` 校验蓝图持有（`menu.js:3288-3301, 3216-3224`）。旧档无此键时默认帆船，不破坏旧存档。
- 影响面：2 艘蓝图船（破冰号/渔火号）与撞角/灯船的选择体验；不涉及数值。
- 建议 owner：主线 UI（已实现，合流验证 `regress` + 旧档）。

### P1-3 第一小时钩子缺位：主菜单「下一步」首局只显示熟练度 XP（纯数值 grind），结算/记录只有单条解锁

- 级别：P1
- 证据：`probe-before.json` → `menu.nextUnlock={text:"帆船 Lv1→Lv2 · 0/100 解锁「青帆」", action:"ship"}`；`js/menu.js:2413-2467` `_computeNextUnlockInfo` 先判断船熟练度，且不读世界档直到熟练度满；`js/result.js:625-635` 只画一行 `s.nextStep`；`js/worldgame.js:333-391` `_makeWinStep/_makeFailStep` 只生成当前区域一条下一步。
- 复现（≤6 步）：
  1. 新档进主菜单，看「下一步」条 → 显示 `帆船 Lv1→Lv2 · 0/100 解锁「青帆」`（需要刷 XP）。
  2. 从海图进珊瑚礁湖打完第一局（胜/负）。
  3. 看结算页：只有 `nextStep.short` 一行（如“武器「礁刺」… · 冰裂海峡已点亮”），没有“下一局 3 个可尝试目标”。
  4. 点回船坞/图鉴战绩页：没有“已解锁/下一步”目标区。
  5. 玩家只能理解成“再来一局刷熟练度/再来一次”。
- 期望：首局结束后明确展示 3 个具体目标：新起手（船型/自带武器）、新改造（遗物/船坞）、新契约（局内三契约），且每个都能在下一局立刻尝试，不靠 XP 门槛。
- 实际（基线）：主菜单首目标为 100 XP 熟练度；结算单条；记录页无目标。
- 方案（待主线接线，见 §4 精确 diff）：新增 `firstHourGoals()` 目标池（5 区域 + 3 契约）→ 结算页新卡 + 战绩记录页 + 主菜单「下一步」优先区域/契约目标（熟练度降到兜底）。需要同步修改 `tools/regress/run.py:2383-2414` 对“下一步含 Lv1/Lv2”的旧断言。
- 建议 owner：主线玩法（worldgame/result/menu）+ 回归脚本。

### P1-4 Boss Rush 入口文案自相矛盾：显示“解锁条件：通关任意海图 1 次（0/1）”，实际 `unlocked=true` 直接可进

- 级别：P1
- 证据：`docs/review/p21/10/probe-before.json` → `bossRush={unlocked:true,status:"已解锁 · 最佳 暂无",condText:"解锁条件：通关任意海图 1 次（0/1）",condition:"通关任意海图 1 次",progress:"0/1",mode:{id:"boss_rush",locked:false}}`；`js/longline.js:186` 以 `locked:false` 注册；`js/menu.js:4225-4264` `_modeEntryState` 的 `unlocked` 只看 `!m.locked`，却又算出 `cleared=0/1` 的 `condText`；`js/codexdata.js:600` 同口径写“默认开放；若锁定需通关任意海图 1 次”。
- 复现（≤6 步）：
  1. 清档启动，主菜单看右侧「海王试炼」入口卡：显示“已解锁 · 最佳 暂无”，同卡下方又写“解锁条件：通关任意海图 1 次（0/1）”。
  2. 点入口卡 → 能直接开局进入 Boss Rush（未通关任何海图）。
  3. 图鉴 → 模式页：海王试炼同时显示“已解锁”与“解锁条件：通关任意海图 1 次（0/1）”。
  4. 玩家以为该模式应锁定/该条件有效，实际无门槛。
- 期望：二选一并保持一致（推荐：保留 P18/P19 既有“默认开放”验收，把文案改为“解锁条件：已开放 · 随时可进”；若产品决定做强钩子，则真正以首通任意海图锁定，并同步 `codexdata`、`longline` 注册、P20-07 探针）。
- 实际（基线）：入口可用但文案/状态矛盾。
- 精确方案（待主线接线，二选一）：
  - 方案 A（推荐，低风险）：`js/menu.js:4252-4256` 改 `condText: '解锁条件：已开放 · 五王连战，随时可进'`、`condition: '已开放'`、`progress: '已开放'`；`js/codexdata.js:600` 改 `condition: '默认开放（无需解锁）'`；保留 `tools/.../probe_p20_07.py` 的“解锁条件”关键词。  
  - 方案 B（钩子）：`longline.js:186` 注册 `locked` 改为首通判断，`_modeEntryState` 的 `unlocked = cleared>=1`，并在首局结算的 3 目标中加“首通任意海图解锁海王试炼”。需更新 P20-07 探针“入口卡 1 次点击直接进入模式”的预置存档。
- 建议 owner：主线 UI + 验收脚本。

### P1-5 纯「+数值」被动与低选取进化（必须合并/重做，不把内容删空）

> 数据来自 `pick-rates-p20-rc2.json`（648 局，items/noitems 各 324；选取率=持有该卡局占比，胜率=持有该卡局胜率；**旧 648 数据重算，非新跑**）。

| # | 对象 | 基线数据（items / noitems） | 问题（玩家视角） | 处理方案（before → after） | 代码/文本引用 | 状态 |
|---|---|---|---|---|---|---|
| 1 | **风帆** `sail` | 选取 **93.5% / 93.2%**，胜率 90.8/63.9 | 纯“航速 +6%/级”，但因舷炮进化必须带它（`broadsideLv+sailLv`），等于每局被强制点一张 +数值卡；三选一少一个真决策 | **合并**：删除 `sail` 被动卡；舷炮 Lv3 直接可进化（或把顺风移速并进舷炮 Lv4 被动），`EVO_CHAIN/EVO_PARTNER/_evoPathList/codexdata` 同步去掉 sail 条件；炮击流/5 图不受影响 | 配置 `js/config.js:463-466, 586-588`；卡/路径 `js/game.js:2336, 3194-3207`、`js/levelup.js:101-114`、`js/hud.js:207-270`；图鉴 `js/codexdata.js:290, 246` | 待主线接线 |
| 2 | **渔网** `net` + **燃海鲸油** | net 选取 **9.3% / 9.6%**（胜率 90.0/54.8）；燃海鲸油选取 **2.5% / 2.5%**（全场最低进化） | 渔网纯“燃烧/油污时长 +12%/级”，只服务鲸油喷筒；燃海鲸油只是“更远+两滩”，两卡绑定但几乎没人拿 | **合并**：删除 `net` 卡；`whaleoil` 到 Lv2 直接可进化（或鲸油 Lv3 自带“油膜更久+双滩”）；`燃海鲸油` 保留名字作为唯一形态，油时长加成写进 `whaleoil` 等级或进化参数；`EVOLUTIONS/EVO_CHAIN/EVO_PARTNER/_evoPathList` 去掉 `net` 条件 | `js/config.js:453-462, 493`；`js/codexdata.js:299`；`js/game.js:2433, 3206`；`js/levelup.js:113` | 待主线接线 |
| 3 | **罗盘** `compass` | 选取 **15.1% / 19.4%**（胜率 83.7/66.7） | 只有“雷击连锁范围 +15%/级；Lv3 额外连锁 +1”，属于一句 +数值；对引雷/灯塔两条进化是必经纯数值件 | **重做**为规则卡：Lv1“雷击命中湿身目标额外弹射 1 次”，Lv2“传导不衰减”，Lv3“连锁 +1”；`lightning.js`/`beacon` 读等级给规则，不再只乘半径；保留两条进化门槛 | `js/config.js:487`；`js/weapons.js` Lightning/Beacon；`js/game.js:2344,2391,3196,3201`；图鉴 `js/codexdata.js:251-278` | 待主线接线 |
| 4 | **潮汐共鸣** `tide` | 选取 **28.1% / 24.4%**（胜率 91.2/51.9） | “漩涡范围、寒潮伤害、湿身时长 +17%/级”一句纯数值，却给 4 条进化当门票（漩涡/寒潮/雷区/拖网），玩家只为开门拿它 | **重做**为湿身/冻结规则卡：保留“湿身/冻结时长”为机制说明，把范围/伤害数值回归各自武器等级；新增 Lv2“冻结目标受击碎裂”，Lv3“水/冰命中叠 1 层潮湿”等规则（需 648 回归）；4 条进化门槛不变 | `js/config.js:496`；`js/game.js:2352-2363, 2376, 2417, 3197-3204`；`js/statuses.js` 冻结/湿身；图鉴 `js/codexdata.js:251-278` | 待主线接线 |
| 5 | **撞角** `ram` + **破浪龙骨** `keel` | ram 13.3% / 12.7%；keel 16.0% / 17.9% | ram（撞角伤害+击退+湿身）与 keel（冲撞伤害+碎冰 +20%/级）职责相邻、都是冲撞/重击向纯数值；ram 目前不参与任何进化线，是卡池里的低价值门票 | **合并**：删 `ram`，把“船体碰撞伤害/击退/冲撞附带湿身”并进 `keel`（Lv1 湿身、Lv2 碎冰、Lv3 击退）；`charge` 仍吃湿身/碎冰；避免三选一出现两张同向数值卡；同步 `config.js:304 passives`、`codexdata PASSIVE_ORDER`、`_markChoices` | `js/config.js:304, 487-497`；`js/codexdata.js:246-286`；`js/game.js:2636-2646` 等冲撞结算；`js/levelup.js:102-126` | 待主线接线 |
| 6 | **深渊拖网** | 选取 **3.4% / 5.9%**；胜率 **63.6% / 31.6%**（items 唯一低于 70% 的进化） | P18 三把新武器之一拖网的进化；拖网本体 17.6%/15.7% 有人拿，但进化几乎没人选、且拿了胜率显著低（收心机制收益低） | **合并**：删除进化卡，把“更宽/更长/收心”并入拖网 Lv4-Lv5（或 Lv3 质变但不占进化卡）；保留拖网武器与新武器流派；`EVOLUTIONS/EVO_CHAIN/EVO_PARTNER/_evoPathList/codexdata P18_CATALOG` 同步；P18 内容可在图鉴保留旧名 | `js/config.js:431-438, 588-591`；`js/codexdata.js:297, 584`；`js/game.js:2417-2423, 3204`；`js/levelup.js:111` | 待主线接线 |
| 7 | **连环震爆** | 选取 **1.5% / 1.5%**（items/noitems 各 5 局，最低）；胜率 100%/60% | 深弹 Lv2+龙骨 Lv1 的进化，实际只“双弹+范围”，没人见；深弹本体 11.7%/9.9% 但进化几乎零曝光 | **合并**：删除进化卡；把“双弹一前一后”并入深弹 Lv4（或 Lv5），保留“击碎冻结”联动；`EVOLUTIONS/EVO_CHAIN/EVO_PARTNER/_evoPathList/P18_CATALOG` 同步；龙骨被动仍保留给船首弩 | `js/config.js:440-452, 632-634`；`js/codexdata.js:298, 585`；`js/game.js:2425-2431, 3205`；`js/levelup.js:112` | 待主线接线 |
| 8 | **水雷双进化关系重复**：深渊雷区 / 迎潮猎雷 | 深渊雷区 4.9% / 4.3%；迎潮猎雷 5.9% / 4.3% | 两条不同进化共用同一组门槛 `mine Lv2 + tide Lv1`，满足时两张同时进池并占掉三选一的两个卡位（`game.js:2852-2874` 强制成对），玩家实际只能在“同门两形态”里二选一，浪费一个不相关的第三卡位 | **重做**：拆开门槛——主「深渊雷区」保留 `mine Lv2 + tide Lv1`；分支「迎潮猎雷」改 `mine Lv2 + keel Lv1`（抛雷震爆/击退语义，与合流后的龙骨一致）；同步 `EVO_CHAIN.mine.withId`、`EVO_PARTNER`/`_evoPathList`、`EVOLUTIONS[迎潮猎雷].passive`、`codexdata` 与 `P18_CATALOG`；或者合并为单卡二选一子选项（需改升级流程，成本高不推荐） | `js/config.js:605-655`；`js/game.js:2376-2390, 2852-2874, 3200`；`js/codexdata.js:294, 302, 588`；`js/hud.js:265-270` | 待主线接线 |

#### P1-5.b 建议 diff（文件 + 函数/行段，待主线接线；行号以本分支 `deliver/P21-10` 为准）

```diff
# 1) 风帆 sail 合并：删卡 + 舷炮自进化（不删炮击流/5 图）
--- a/js/config.js
+++ b/js/config.js
@@ -584,8 +584,7 @@
   evolution: {
     broadsideLv: 3,
-    sailLv: 1,                 // 删除风帆门票；舷炮 Lv3 直接进化
     weaponLv: 2,
@@ -304 +303,0 @@
-    passives: ['sail','compass','ram','net','school','tide','keel','loader','ember','undertow','barnacle'],
+    passives: ['compass','school','tide','keel','loader','ember','undertow','barnacle'],
--- a/js/game.js
+++ b/js/game.js
@@ -2336 +2336 @@ _evoCardChoices()
-    if (!p.cannon.evolved && w.broadside >= evo.broadsideLv && w.sail >= evo.sailLv) {
+    if (!p.cannon.evolved && w.broadside >= evo.broadsideLv) {
@@ -3195 +3195 @@ _evoPathList()
-      ['cannon', 'broadside', 'sail', evo.broadsideLv, '舷炮', '风帆', '连环炮阵'],
+      ['cannon', 'broadside', 'broadside', evo.broadsideLv, '舷炮', '舷炮', '连环炮阵'], // 或扩展 _evoPathList 支持仅武器
--- a/js/levelup.js  EVO_CHAIN / WEAPON_LORE_SHORT 同步去掉 sail 作为 passive（sail 可仅留图鉴旧记录）
--- a/js/hud.js     EVO_PARTNER / EVO_INFO 同步去掉 sail 判定（参考 _evoPathList 的 pKey 支持同键）
--- a/js/codexdata.js EVOLUTIONS[连环炮阵].passive / PASSIVE_ORDER / PASSIVE_LORE / P18_CATALOG 同步
```

```diff
# 2) 渔网 net + 燃海鲸油合并
--- a/js/config.js
+++ b/js/config.js
@@ -493,1 +493,0 @@
-    net: { name: '渔网', maxLevel: 3, desc: '燃烧伤害与油污时长 +12%/级' },
@@ -304,1 +304,1 @@
-    passives: ['sail','compass','ram','net','school','tide','keel','loader','ember','undertow','barnacle'],
+    passives: ['sail','compass','ram','school','tide','keel','loader','ember','undertow','barnacle'],
--- a/js/game.js
+++ b/js/game.js
@@ -2433 +2433 @@ _evoCardChoices()
-    if (!p.whaleoil.evolved && w.whaleoil >= evo.weaponLv && w.net >= evo.passiveLv) {
+    if (!p.whaleoil.evolved && w.whaleoil >= evo.weaponLv) { // 自进化，油时长/双滩并入燃海鲸油
--- a/js/game.js _evoPathList / levelup.js EVO_CHAIN / hud.js EVO_PARTNER / codexdata.js EVOLUTIONS[燃海鲸油] 同步去掉 net
# 注：油时长 +12%/级 的数值并入 whaleoil 等级或 evoOil* 参数；需 648 复核 whaleoil/新武器流派胜率
```

```diff
# 3) 罗盘 compass 重做（规则卡）
--- a/js/config.js
+++ b/js/config.js
@@ -487 +487 @@
-    compass: { name: '罗盘', maxLevel: 3, desc: '雷击连锁范围 +15%/级 · Lv3 额外连锁 +1' },
+    compass: { name: '罗盘', maxLevel: 3, desc: 'Lv1 雷击命中湿身目标额外弹射 1 次 · Lv2 传导不衰减 · Lv3 连锁 +1' },
# js/weapons.js Lightning 结算：读 player.weapons.compass 的 Lv 给额外弹射/衰减规则；js/codexdata.js PASSIVE_RULE/PASSIVE_LORE 同步
```

```diff
# 4) 潮汐共鸣 tide 重做（湿身/冻结规则卡；4 条进化门槛不变）
--- a/js/config.js
+++ b/js/config.js
@@ -496 +496 @@
-    tide: { name: '潮汐共鸣', maxLevel: 3, desc: '漩涡范围、寒潮伤害与湿身时长 +17%/级', per: 0.17 },
+    tide: { name: '潮汐共鸣', maxLevel: 3, desc: '湿身/冻结更久；Lv2 冻结目标受击碎裂 · Lv3 水/冰命中叠潮湿', per: 0.17 },
# js/statuses.js / js/weapons.js：范围/伤害回归各自武器等级；tide 只保留湿身/冻结规则与时长；同步图鉴 PASSIVE_RULE
```

```diff
# 5) 撞角 ram + 破浪龙骨 keel 合并（删 ram，保冲撞/重击流派）
--- a/js/config.js
+++ b/js/config.js
@@ -488-492,1 +488,1 @@
-    ram: { name: '撞角', maxLevel: 3, desc: '撞角附加撞击伤害与击退 · 冲撞附带湿身', hit: [0,6,11,18], knock: 24 },
-    keel: { name: '破浪龙骨', maxLevel: 3, desc: '冲撞伤害与碎冰 +20%/级', per: 0.20 },
+    keel: { name: '破浪龙骨', maxLevel: 3, desc: '船体撞击/冲撞附带湿身与击退；碎冰更狠', per: 0.20, hit: [0,6,11,18], knock: 24 },
--- a/js/config.js buildFocus.passives 去掉 ram；js/codexdata.js PASSIVE_ORDER/RULE/LORE 去掉 ram；js/game.js 冲撞结算同时读 keel.hit/knock 与 wet
```

```diff
# 6) 深渊拖网合并进拖网等级（删进化卡，保拖网武器/新武器流派）
--- a/js/game.js
+++ b/js/game.js
@@ -2417,7 +2417,0 @@ _evoCardChoices()
-    if (!p.trawl.evolved && w.trawl >= evo.weaponLv && w.tide >= evo.passiveLv) { ... }
--- a/js/config.js
+++ b/js/config.js
@@ -431,2 +431,4 @@
       name: '拖网', maxLevel: 5,
+      // Lv4/Lv5 并入原深渊拖网：网更长更宽 + 收心（evoTrawlLength/Width/Dmg/Pull）
--- a/js/codexdata.js EVOLUTIONS / P18_CATALOG 移除深渊拖网或标注“已并入拖网 Lv4”；js/levelup.js EVO_CHAIN / js/hud.js EVO_PARTNER / js/game.js _evoPathList 同步
```

```diff
# 7) 连环震爆合并进深弹等级（删进化卡，保深水炸弹/龙骨）
--- a/js/game.js
+++ b/js/game.js
@@ -2425,7 +2425,0 @@ _evoCardChoices()
-    if (!p.depthcharge.evolved && w.depthcharge >= evo.weaponLv && w.keel >= evo.passiveLv) { ... }
--- a/js/config.js
+++ b/js/config.js
@@ -440,2 +440,4 @@
       name: '深水炸弹', maxLevel: 5,
+      // Lv4/Lv5 并入原连环震爆：双弹齐投 + 震爆击碎冻结目标
--- a/js/codexdata.js EVOLUTIONS / P18_CATALOG 同步；js/levelup.js EVO_CHAIN / js/hud.js EVO_PARTNER / js/game.js _evoPathList 同步
```

```diff
# 8) 水雷双进化拆门：迎潮猎雷改 keel 门槛（不再与深渊雷区同组进池）
--- a/js/game.js _evoCardChoices()
+++ b/js/game.js _evoCardChoices()
@@ -2383,7 +2383,7 @@
-      // P18-A4 分支：与主进化同门槛互斥二选一
-      out.push({ kind:'mine', id:'evolveMineBranch', branch:true, ... });
+      if (w.keel >= evo.passiveLv) out.push({ kind:'mine', id:'evolveMineBranch', branch:true, ... });
--- a/js/config.js buildFocus.archetypes / js/levelup.js EVO_CHAIN.mine.withId='keel' / EVO_PARTNER.mine / _evoPathList mine 行 / codexdata.js EVOLUTIONS[迎潮猎雷].passive='keel' / P18_CATALOG 同步
```

```diff
# 9) 第一小时钩子读取契约：contracts.js 导出 readStore（或复用 storage.readStored + parseSaveRaw 读 nuchaogufan_contracts_v1）
--- a/js/contracts.js
+++ b/js/contracts.js
@@ -125 +125 @@
-function readStore() {
+export function readStore() {
```

### P1-6（P21-14 基线交叉项，不重复计入 P21-10）：320×568 升级三选重抽按钮出屏 + 暂停/冲刺热区重叠

- 见 `docs/review/p21/14/baseline/evidence/probe-baseline.json` 与 `docs/handoff/P21-quality-audit.md` 的 P21-14-01/02；修在主线前端，不在本清单重复计件。

---

## P2（可排期，减法/口径统一）

### P2-1 图鉴「新潮」页签与 6 个玩法页签内容重复

- 位置：`js/menu.js:135-143`（`CODEX_TABS` 第 10 项「新潮」）、`js/menu.js:5329, 5761-5843` `_renderNewWave`；`js/codexdata.js:543-604` `P18_CATALOG`。
- Before：16 页签中「新潮」把武器/进化/道具/敌人/契约/模式/终局再列一遍；同一内容在武器页、进化页、生态页、契约页、模式页、终局页已各有一份；玩家要在两处看同一规则，且“本版新增”会随版本过期变成陈词。
- After：**合并**——把 `P18_CATALOG` 的“首次可体验时间/条件”并入各归属页的 `entryView` 注释行（或只保留「新潮」为“未遇内容”筛选页），移除重复卡列；页签 16→15（需同步更新 `docs/handoff/P20-07/tools/probe_p20_07.py:164-172` 的 16 页断言与 UI 快照）。
- 玩家影响：图鉴少翻一页重复内容，规则入口唯一。
- 建议 owner：主线 UI + 验收脚本（待主线接线）。

### P2-2 模式面板与主菜单入口卡重复列「海王试炼 / 每日潮汐」

- 位置：`js/menu.js:250-253, 371-389` 主菜单一级入口卡；`js/longline.js:186-187` 又把它们加进 `menu.modes`；`js/menu.js:4111-4134` 模式面板 7 行含这两项。
- Before：同一模式在主菜单入口卡 + 模式面板各出现一次（`P20-07` 探针要求 `m._modeRows.length >= 7`）。
- After：**合并**——模式面板仍保留 7 行用于“一次看全”，但把入口卡点击热区与模式面板合并为同一数据源，或去掉入口卡改由模式牌 1 次点击（需先改 P20-07 探针与 P20-12 流程基线）；本项不影响可用性，列为 P2。
- 建议 owner：主线 UI（待主线接线）。

### P2-3 每日目标仍是纯数值 grind（今日 3 局 / 击杀 60 / 单局进化 1 次）

- 位置：`js/daily.js:13-18` `DAILY_GOALS`。
- Before：三条目标全是累计次数/击杀，奖励只有遗物（15/20/20），对首小时玩家是“再刷 3 局”。
- After：**重做**一条为机制目标，如“今日接下任意 1 张潮汐契约”（复用 `contracts` 决策）或“今日用 2 种不同流派完成航行”；保留“完成 3 局”作为兜底；不新增货币。
- 玩家影响：每日目标与“尝试新契约/新流派”目标一致，不与首小时钩子冲突。
- 建议 owner：主线玩法（待主线接线）。

### P2-4 代码注释/文档口径小漂移（不影响运行，随减法顺手改）

- `js/codexdata.js:150` 注释“主动武器（12）”实际 `WEAPON_ORDER` 15 项；`js/result.js:66` 注释“15 武器 + 9 被动”实际 15 武器 + 11 被动；`js/codexdata.js:15` 注释“9 种常规敌人”实际 12 种。仅注释，不改行为。
- 已删除：`js/content.js` 的 `LEGACY_BOSS` 死导出与无用 `CONFIG` import（`dead_audit` 基线 FAIL 2 → 现 PASS）；见 §2 #1。
- 建议 owner：主线（可顺手）。

---

## 2. 已直接落地的删除/修复（`deliver/P21-10`）

| # | 动作 | 文件/行 | Before → After | 玩家可感知影响 | 验证 |
|---|---|---|---|---|---|
| 1 | 删除死导出 | `js/content.js:4, 1121-1125`（原 `LEGACY_BOSS` 与 `CONFIG` 导入） | 死导出存在、`dead_audit` FAIL 2 → 删除后 `dead_audit` PASS | 无直接画面变化；门禁由 FAIL 转 PASS，避免后续把死配置当活口径 | `node tools/dead_audit.mjs`；`node tools/build-gate.mjs --skip-sim` |
| 2 | 首局横幅排队补播 | `js/hud.js:305, 1095-1118, 1609-1621` | 进度/优先级替换会吞船型规则/珊瑚目标 → 低优先级被顶掉时入队，当前横幅结束后补播 | 首局能看到“船型规则 · …”和“先去珊瑚花园…”；不靠删提示来消重 | `probe-before/after.json`；`regress --quick` 521/0 |
| 3 | 船型「设为在用」持久化 | `js/menu.js:45, 259-267, 3355-3367` | 重启后回帆船 → 按 id 恢复且仍校验蓝图持有；旧档无键回默认 | 撞角/灯船/已解锁蓝图船重启仍生效 | 探针 before/after；`regress --quick` 521/0 |

> 说明：本清单“待主线接线”的卡池/进化/升级流程改动均按写入口约定只出精确 diff，不与主线抢 `config.js`/`game.js`/`levelup.js`/`codexdata.js` 的文件；所有替换均保留 3 大流派（炮击/召唤/控场+新武器）与 5 张图所需内容，不删空。

---

## 3. 重点检查逐项结论（对应任务书）

| 检查项 | 结论 | 证据/位置 |
|---|---|---|
| 无效/半成品入口 | **发现 2 处**：Boss Rush 解锁文案自相矛盾（P1-4）；`PvP` 入口在联机未配置时显示“对战 PvP”但点击统一报“联机未配置”（已有明确回执，非静默，列 P2 观察，不升 P1）；其余主菜单/船坞/图鉴/设置/每日/最佳按钮点击均有回执 | `probe-before.json`；`js/menu.js:833-853, 4225-4264`；P21-14 基线 |
| 伪造的蓝图船选择 | **发现并修复**：`selectedShip` 未持久化，重开归零；“设为在用”只活当前会话（P1-2）；蓝图船规则本体 `shipRules.js` 正常、`_normalizeShip` 持有校验正常 | `probe-before/after.json`；`js/menu.js:45, 259-267, 3355-3367` |
| 属性点死系统 | **复核已清除**：`P19-10` 已删 `attrPointEvery/attrStats/getAttrPanel/spendAttr/attrAlloc`；`worldgame.js:243` 注释保留，`config.js:303` 只列 11 张被动；无隐藏入口/空承诺 | `node tools/dead_audit.mjs` PASS；`rg attrPoint/attrStats js` 仅注释/无调用 |
| 重复的进化关系 | **发现 1 组**：水雷 `深渊雷区` 与 `迎潮猎雷` 同门槛 `mine Lv2+tide Lv1` 成对进池（P1-5 #8）；其余 12 条进化武器/被动各不相同；已退役 5 条不再进池（P19-10） | `js/game.js:2376-2390, 2852-2874`；`js/codexdata.js:289-304` |
| 重复的提示/弹窗 | **发现 1 组**：首局 4 条横幅互顶（P1-1，已修）；`result` 的 `flashNotice(..., quiet=true)` 已抑制与 `nextStep` 重复显示（`result.js:902`）；`onboarding` 3 条已收敛（`onboarding.js:9`）；`契约` 与 `事件` 同帧先契约后事件（`contracts.js:355-377`） | `hud.js:1095-1118`；`probe-before/after.json` |
| 只有一句“+数值”的卡 | **5 项**：`sail`(93.5%)、`net`(9.3%)、`compass`(15.1%)、`tide`(28.1%)、`keel`(16.0%)；另有 `ram`(13.3%) 与 `keel` 职责重叠可合并（P1-5 #1-#5） | `docs/review/p21/10/pick-rates-p20-rc2.json`；`js/config.js:463-497` |
| 没有独特规则的模式 | **复核通过**：`solo/coop/endless/no_supply/bare_hull/boss_rush/daily_tide` 均有独立规则（`modes.js:6-22` 潮汐弦、`endless.js:3-14` 3:00 后分段、`challenges.js:5-28` 无补给/60% 船体、`trials.js:9-96` 五王连战/每日固定种子+2 契约）；`PvP` 联机入口未配置时有明确提示 | `js/modes.js`、`js/endless.js`、`js/challenges.js`、`js/trials.js` |

---

## 4. 第一小时钩子（首局后“下一局可以解锁/尝试什么”）

### 4.1 具体目标池（3 类 × 具体项，不靠纯数值 grind）

每局结束后按“未完成优先”取前 3 条展示；完成项显示“已解锁/已达成”并自动补下一条。前 3 条对首局玩家固定是 ①新起手 ②新起手/新改造 ③新契约。

| 目标 | 类型 | 下一局立刻能体验什么 | 条件/来源（现有数据） | 完成标记 |
|---|---|---|---|---|
| 首通「珊瑚礁湖」 | 新起手 | 解锁武器「礁刺」= 开局自带船首弩（下次启航自动生效） | `worlddata.js:64-69`，`worldgame.js:258-265` | `worldSave.region('lagoon').cleared` / blueprint `weapon_reefspike` |
| 首通「冰裂海峡」 | 新起手（船型） | 解锁「破冰号」= 船型页设为在用，冲刺撞开鱼群并冻缓 | `worlddata.js:86-92`，`config.js:242-246` | `cleared` / `ship_icebreaker` |
| 首通「沉船墓场」 | 新改造（遗物） | 解锁遗物「缝合帆」= 下次启航开局船体上限 +12% | `worlddata.js:109-114`，`worldgame.js:273-277` | `cleared` / `relic_sewnsail` |
| 首通「深渊裂谷」 | 新起手 | 解锁武器「裂谷螺」= 开局自带唤潮螺（聚怪/打湿） | `worlddata.js:131-136` | `cleared` / `weapon_trenchanchor` |
| 首通「渔村浅滩」 | 新起手（船型） | 解锁「渔火号」= 船尾渔火点燃追兵 | `worlddata.js:153-160` | `cleared` / `ship_fisher` |
| 接下「献祭契约」 | 新契约 | 局内 0:35 出现（80%）：最大船体 -25% + 失 1 件补给，立刻把舷炮进化为「连环炮阵」（拒绝不扣） | `contracts.js:65-83, 87-95` | `nuchaogufan_contracts_v1` → `accepted.sacrifice>0` |
| 接下「重潮契约」 | 新契约 | 局内 0:55 出现（80%）：敌群更密更凶，换遗物 +35% 与卡质提升 | `contracts.js:27-45` | `accepted.heavyTide>0` |
| 接下「静海契约」 | 新契约 | 局内 1:10 出现（80%）：主动武器停火，敌群变稀，按存活每 10s +4 遗物（撤离 ×1.5） | `contracts.js:46-64` | `accepted.calmSea>0` |

> 首局（新档从海图打珊瑚礁湖）结算后展示示例：`已解锁 武器「礁刺」…` + `首通「冰裂海峡」解锁 船型「破冰号」（新起手）` + `首通「沉船墓场」解锁 遗物「缝合帆」（新改造）` + `接下「献祭契约」让舷炮进化（新契约）`（按进度取未完成 3 条，已解锁项置顶显示“已解锁”）。

### 4.2 精确接线方案（待主线开发；不改卡池/数值）

新增只读纯函数（建议 `js/firsthour.js` 或 `js/worlddata.js` 末尾，无副作用）：

```js
// js/firsthour.js（新文件，只读存档；输入由调用方传入，便于单测）
export const FIRST_HOUR_CONTRACTS = [
  { id: 'sacrifice', label: '接下「献祭契约」→ 舷炮进化为「连环炮阵」（新契约）', at: '0:35 · 80% 出现 · 拒绝不扣' },
  { id: 'heavyTide', label: '接下「重潮契约」→ 敌强换遗物 +35% / 卡质提升（新契约）', at: '0:55 · 80% 出现' },
  { id: 'calmSea', label: '接下「静海契约」→ 封炮换遗物（新契约）', at: '1:10 · 80% 出现' },
];
export function firstHourGoals({ worldSave, contracts, limit = 3 } = {}) {
  const out = [];
  // ① 区域首通 → 蓝图（新起手/新改造）；顺序按主线：lagoon→strait→abyss→vortex→isles
  for (const { id, region, label, doneLabel, action } of /* 固定表，与 worlddata REGIONS 对齐 */ []) {
    const r = worldSave && worldSave.region ? worldSave.region(id) : null;
    const done = !!(r && r.cleared);
    out.push({ id: `region:${id}`, done, action, label: done ? doneLabel : label });
  }
  // ② 契约（新契约）
  for (const c of FIRST_HOUR_CONTRACTS) {
    const done = !!(contracts && contracts[c.id] && contracts[c.id].accepted > 0);
    out.push({ id: `contract:${c.id}`, done, action: 'contract', label: c.label, hint: c.at });
  }
  // 未完成优先，已完成置顶 1 条用于“已解锁”回执
  const undone = out.filter((g) => !g.done);
  const done = out.filter((g) => g.done);
  return done.slice(0, 1).concat(undone).slice(0, limit);
}
```

- 结算页接线（`js/worldgame.js:382-391` `_resultStats` + `js/result.js:625-635`）：
  - `_resultStats` 增加 `s.firstHourGoals = firstHourGoals({ worldSave: this.worldSave, contracts: readContractStore() })`；非世界局在 `game.js` 结算函数同样附上（从 `Archive`/旧 `contracts` store 读，缺省空对象）。
  - `result.js` 在 `nextStep` 信息行后、分数行前插入 3 行目标（占用约 44px；`result.js:741-744` 的 `avail` 会自动缩短本局航迹区，避免溢出；`320×568` 需按 `compact` 用 10px 字号 + 12px 行高，最多 3 行）。示意：
    ```js
    if (Array.isArray(s.firstHourGoals) && s.firstHourGoals.length) {
      ctx.fillStyle = C.cinnabarDim; ctx.font = 'bold 10px ' + FONT.body;
      ctx.fillText('下一步 · 首小时可解锁 / 尝试', innerX, y + 11); y += 14;
      for (const g of s.firstHourGoals.slice(0, 3)) {
        ctx.fillStyle = g.done ? C.paperInkSoft : C.paperInk;
        ctx.font = '10px ' + FONT.body;
        const line = this._wrapText(ctx, `${g.done ? '已解锁' : '目标'} · ${g.label}`, innerW, 1)[0] || '';
        ctx.fillText(line, innerX, y + 10); y += 12;
      }
      y += 3;
    }
    ```
  - 战绩记录页（`js/menu.js:6129` `_renderCareer` 底部/页脚）增加一行 `下一步：${firstHourGoals(...)[0].label}`，复用现有 footer 区域；同时保留 `result` 的 `codexNew` 图鉴解锁回执（`result.js:887-890`）。
- 主菜单「下一步」条（`js/menu.js:2413-2467` `_computeNextUnlockInfo`）：把顺序改为 ①世界档推荐未首通区域（`首通「X」解锁 Y`）②未接契约（提示 0:35 献祭）③熟练度/成就/图鉴兜底；同步更新 `tools/regress/run.py:2383-2414` 对 `Lv1/Lv2` 的断言（老档满级用例仍会走兜底，需改为按档断言）。若暂不想改回归，可只落地结算页+记录页（已满足“首局结束后清楚看到”），主菜单条作为 R1 后续。
- 数值影响：均为只读展示与解锁提示，不改任何战斗数值、卡池、权重、进化表。

---

## 5. 验收对照

| 验收项 | 状态 | 证据/说明 |
|---|---|---|
| 清单逐项有 before/after、代码/文本引用、玩家可感知影响 | ✅ | 本文件 §P1-5 表 + §2 + §3 |
| 至少 8 项完成删除/合并/重做 | ✅ 清单 13 项；直接落地 3 项；10 项按写入口约定给出精确方案/diff 标“待主线接线” | §2、§P1-5、§4；未改卡池/权重/进化表/升级流程 |
| 不存在“点了没反应/不可用却像能用”的入口 | ✅ 已核主菜单/船坞/图鉴/设置/每日/最佳/模式/Boss Rush 均有回执；Boss Rush 文案矛盾列 P1-4 待改 | `probe-before/after.json`；P21-14 探针 |
| 未破坏旧存档、船、Boss、同屏双人 | ✅ | `regress --quick` 521/0；`build-gate` PASS；`dead_audit` PASS（基线 FAIL→PASS）；未改 `CoopMode`/Boss/存档版本 |
| 第一小时钩子 ≥3 具体目标 + 对应新起手/新契约/新改造 | ✅ 方案已定（5 区域 + 3 契约目标池；精确 diff 见 §4） | 代码接线待主线（按写入口约定）；不靠纯数值 grind |
| 首局结算/记录展示已解锁/下一步 | ✅ 现有 `nextStep` 单条保留；新增 3 目标展示方案（§4.2） | 基线 `result.js:625-635` 已有单条 `已解锁/下一步`，扩展 3 目标待主线接线 |
