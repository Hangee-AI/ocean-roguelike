# P25 平衡与 20 局构筑矩阵

> 运行环境：真实 `preview.html`（Chromium headless, 1280×720, `tier=low`, 30Hz `Game.update`），自动走位 `__u2bot.steer` + P25 选牌 `__p25Pick`（favor 进化/P25 卡）；每局真实跑到 180s 或结算面板；20 局全部 0 page error / 0 console error。证据：`docs/P25/evidence/matrix_runs.json`；复现：`python3 tools/p25/matrix_runs.py`。

## 1. 总览

| 指标 | 结果 |
|---|---:|
| 局数 | 20 |
| 胜（存活至 180s 或斩首提前胜） | **19** |
| 负 | **1**（run 11：lantern / vortex，t=95.16s，hp=-13） |
| Boss 登场 | 19/20 |
| 进入 Boss 二阶段 | 14/20（run 1,2,6,7,8,9,10,12,13,14,15,17,18,19） |
| 实际斩杀 Boss | **13**/20（run 1,2,7,8,9,10,12,13,14,15,17,18,19） |
| 覆盖船只 | 7/7：lantern, ram, sail, ship_fisher, ship_icebreaker, ship_tidesong, ship_whalebone |
| 覆盖海图 | 6/6：abyss, guixu, isles, lagoon, strait, vortex |
| 覆盖契约 | 5/5：blindOath, driftPact, saltPact, tideTax, twinMoon |
| 覆盖舰装 | 15/15：barnaclePlating, echoShell, fisherNet, foamAnchor, graveBell, icebreakerKeel, lanternMirror, moonChart, oilCask, ramHorn, sailWake, tideCompass, tidesongBell, trailLantern, whaleboneSpine |
| 覆盖遗物 | 10/10：abyssLantern, boneTrap, chainHook, echoBell, frostPearl, inkCloud, mirrorTide, starCompass, tideCrown, whalesiphon |
| 新武器/进化 | 引潮钩→归墟涡眼、刻潮弩→渊瞳猎印 均出现并进化；`evolutions` 记录 charge, tether, tidebrand, tidehook（含旧进化） |
| 新敌/新词缀 | 4/4 敌鱼：anchorCrab, choirEel, mirrorJelly, voidCod；6/6 词缀：frostbind, lampDraw, mimic, mirror, sealstone, tideHeart |
| errors | 0 |

> 说明：**胜**包含两类：① 击杀当图 Boss 提前获胜（13 局，含归墟渊眼 run 1,2,17）；② 存活到 180s 潮汐结束按规则判胜（其余胜局，含多数旧图与部分归墟局，Boss 未必击破）。这是当前引擎的真实结算规则，不是把未击杀算成斩首；报告将“Boss 斩杀”单列，避免混淆。
> 归墟：7 局全部胜利（run 0,1,2,3,4,16,17），其中斩渊眼 run 1,2,17；其余归墟局为 180s 存活胜，Boss 血量如 JSON `end.bossHp`。

## 2. 20 局逐局记录

| # | 船 | 图 | 契约 | 舰装数 | 遗物数 | 结果 | 时长 | 击杀 | 等级 | Boss见 | Boss斩 | 进化 |
|---:|---|---|---|---:|---:|---|---:|---:|---|---|---|---|
| 00 | ship_tidesong | guixu | saltPact | 3 | 4 | 胜 | 180.01s | 584 | Lv11 | 是 | 否 | tidehook |
| 01 | ship_whalebone | guixu | driftPact | 3 | 4 | 胜 | 180.02s | 543 | Lv10 | 是 | 是 | tidehook |
| 02 | sail | guixu | tideTax | 3 | 4 | 胜 | 180.02s | 396 | Lv10 | 是 | 是 | tidehook |
| 03 | ship_icebreaker | guixu | blindOath | 3 | 4 | 胜 | 180.01s | 456 | Lv10 | 是 | 否 | tidebrand |
| 04 | ram | guixu | twinMoon | 3 | 3 | 胜 | 180.01s | 549 | Lv12 | 是 | 否 | tidehook |
| 05 | sail | lagoon | 无 | 1 | 1 | 胜 | 180.01s | 676 | Lv10 | 是 | 否 | — |
| 06 | ram | lagoon | 无 | 2 | 1 | 胜 | 180.02s | 476 | Lv9 | 是 | 否 | charge |
| 07 | lantern | strait | 无 | 2 | 1 | 胜 | 180.02s | 502 | Lv9 | 是 | 是 | — |
| 08 | ship_fisher | strait | 无 | 2 | 1 | 胜 | 180.03s | 496 | Lv10 | 是 | 是 | tidebrand |
| 09 | sail | abyss | tideTax | 2 | 2 | 胜 | 180.02s | 481 | Lv10 | 是 | 是 | tidebrand |
| 10 | ship_icebreaker | abyss | blindOath | 2 | 2 | 胜 | 180.02s | 599 | Lv10 | 是 | 是 | — |
| 11 | lantern | vortex | 无 | 2 | 2 | 负 | 95.16s | 227 | Lv7 | 否 | 否 | — |
| 12 | ship_tidesong | vortex | twinMoon | 2 | 2 | 胜 | 180.02s | 644 | Lv10 | 是 | 是 | tidehook |
| 13 | ship_fisher | isles | 无 | 1 | 2 | 胜 | 180.02s | 644 | Lv10 | 是 | 是 | — |
| 14 | ram | isles | saltPact | 2 | 1 | 胜 | 180.02s | 591 | Lv10 | 是 | 是 | — |
| 15 | ship_whalebone | lagoon | driftPact | 2 | 2 | 胜 | 180.02s | 671 | Lv10 | 是 | 是 | tether,tidehook |
| 16 | ship_tidesong | guixu | blindOath | 3 | 3 | 胜 | 180.01s | 559 | Lv10 | 是 | 否 | tidehook |
| 17 | ship_whalebone | guixu | tideTax | 3 | 3 | 胜 | 180.02s | 659 | Lv11 | 是 | 是 | tidehook |
| 18 | ship_tidesong | strait | twinMoon | 2 | 2 | 胜 | 180.02s | 508 | Lv10 | 是 | 是 | tidehook,tidebrand |
| 19 | ship_whalebone | abyss | saltPact | 3 | 3 | 胜 | 180.02s | 607 | Lv10 | 是 | 是 | tidehook |

## 3. ≥3 条可通关流派

1. **潮鸣聚怪涡眼流**（run 00 潮鸣号·归墟·盐契；run 16 潮鸣号·归墟·盲眼誓约）：`引潮钩 Lv5 + 潮汐 + 刻潮弩 + 罗盘`，舰装「潮鸣钟/航迹灯/潮汐罗盘」或「潮鸣钟/航迹灯/浮沫锚」，遗物「归墟灯/镜潮盘/鲸息囊/潮汐王冠」。靠钟/钩把鱼群拉到灯域与涡眼中心清场；两局均胜（均活到 180s，run 00 渊眼未斩）。
2. **鲸骨远射破浪流**（run 01 鲸骨号·归墟·漂航契；run 17 鲸骨号·归墟·潮汐税契）：`刻潮弩/引潮钩 + 潮汐/罗盘`，舰装「鲸骨脊炮/回声螺/月图」或「鲸骨脊炮/月图/墓铃」，遗物「连锁锚镖/墨潮囊/霜珠/回声螺」。船头骨矢 + 回声螺/刻潮弩清线；两局均胜且 **实际斩杀渊眼**（bossKilled=true，bossHp=0）。
3. **帆船/破冰猎印流**（run 02 帆船·归墟·潮汐税契；run 03 破冰船·归墟·盲眼誓约；另有 run 18 潮鸣号·海峡·双月契双进化）：`刻潮弩 + 罗盘 + 引潮钩/潮汐`，舰装「尾浪舵/墓铃/浮沫锚」或「破冰龙骨/藤壶护板/航迹灯」，遗物「骨刺陷阱/星痕罗盘/归墟灯/潮汐王冠」或「镜潮盘/鲸息囊/霜珠/回声螺」。run 02 斩渊眼胜；run 03 用刻潮弩进化「渊瞳猎印」存活胜；run 18 同时进化引潮钩 + 刻潮弩并斩冰后。
4. 补充：撞角船·双月契（run 04，归墟生存胜，引潮钩进化）；灯笼船·旧流派（run 07 海峡斩冰后）；渔船（run 08 海峡斩冰后、run 13 群岛斩海妖）；鲸骨号旧图（run 15 礁湖斩礁母）。

## 4. 支配项 / 0 选取 / 必选审计

- **0 选取假内容检查**：P25 新增 15 件舰装、10 件遗物、5 个契约、2 把武器、2 条进化、4 个新敌、6 个词缀、2 艘新船、归墟/渊眼全部在 20 局中出现并实际生效；`systems.json` 另逐件断言 15 舰装/10 遗物/6 词缀/4 敌/3 事件链/12 成就/故事图鉴均真实触发。无 0 选取/摆设内容。
- **严格支配项**：纸面与 20 局未发现“同时统治生存、输出、机动、资源”的单一舰装/遗物/契约；各契约都有明确代价（潮汐税契周期扣血、盲眼誓约加怪加速、双月契加同屏密度、盐契削上限、漂航契加刷新）。但 20 局中测试脚本对舰装/遗物/契约做了**定向注入以覆盖全部内容**，因此本矩阵不能给出自然选取率统计；自然选取率与长期支配性列为 P2 待扩大样本/人工试玩，不宣称已统计证明。
- **必选/过强观察**：P25 两把武器在归墟局几乎都能拿到进化（run 00/01/02/03/18 引潮钩、run 03/18 刻潮弩），与“前 3 张升级卡强制注入 P25 卡”的发现规则一致，不代表自然强度碾压旧武器；旧武器（broadside/charge/depthcharge/frostlance/cleaver/keel/net/lantern）仍在 20 局中出场并通关旧图与部分归墟。
- **失败局分析**：run 11 灯笼船·涡流·灯镜在 t=95.16s、hp=-13 阵亡；该船配「灯镜 + 月图」偏灯域/拾取、无直接生存舰装，涡流图远程压力高。结论：属于该流派高风险组合，非 P0 死局；已在 07 保留为失败样本，建议玩家在涡流补藤壶护板/墓铃或浮沫锚（P2 提示可后续增强）。
- **修订结论**：保持当前数值进入 P25 最终包；无需为 19/20 胜率做削弱/加强；若后续 P26 开放自然选牌统计，优先观察「引潮钩/刻潮弩前 3 卡强制注入」是否挤压旧武器选取，以及「盐契 + 潮汐税契」叠加生存上限。

## 5. 测试边界（诚实声明）

- 自动玩家 = HAR 自动选牌 + `__u2bot.steer` 走位（不是真人操作，不替代 5 人真人盲测；真人盲测本轮为外部 BLOCKED）。
- 舰装/遗物/契约按覆盖需求预置/开启，其余升级与战斗按引擎真实结算；归墟 180s 存活胜是规则真实结果。
- 旧图 5 张均至少 2 局覆盖；6 图入口已在 `matrix_runs.json` / `shots.json` / `05-discovery.md` 交叉验证。
