# P22-Q08 最弱 3 把武器 before / after

## 选型依据（基线 648，`docs/review/p21/INT2/results-cal648.json`）

| 武器 | items 选取率 / 胜率 | noitems 选取率 / 胜率 | 问题 |
|---|---|---|---|
| 鲸油喷筒 `whaleoil` | 0.6% / 100% | 0.3% / 0% | 纯铺油减速，必须再拿火源才成立；单独拿几乎无反馈 |
| 缚潮索 `tether` | 0.3% / 100% | — | 拖拽后只绕船轻撞，缺少“为什么现在要拿它”的规则 |
| 拖网 `trawl` | 0.6% / 100% | — | 低伤持续 tick，兜鱼没有收束反馈；停船即失效 |

> 同批低选取的 `depthcharge`（0.6%）保留观察：它有独立“远投最密点”身份与连环震爆进化，不并入本轮重做。

## 1. 鲸油喷筒：从“等火源”到“两拍回火”

- **身份**：船头扇形喷油减速；Lv2 起每 2 喷回火点燃油膜与扇形内鱼；进化「燃海鲸油」每喷都回火、双油池。
- **关键决策**：第一喷铺油/减速，第二喷把鱼留在油里再回火；扇形朝向与节奏比单纯覆盖更重要。
- **配合**：渔网（油/火更久）、焦油/火药/灯塔（额外火源）。
- **最少可用等级**：Lv1 铺油；Lv2 起自洽。
- **改动**：`js/config.js` 增加 `igniteLevel: 2, igniteEvery: 2`；`js/weapons.js` `WhaleOil` 记录 `shotCount`，达到条件对扇形内鱼挂 `burn` 并调用 `statusSystem.igniteAt` 点油池，发出 `oilIgnite` 事件；`js/codexdata.js` 文案同步。
- **Before/After 实测**（`verify_before.json` / `verify_after.json`，同脚本同场景）：

| 指标 | before | after |
|---|---|---|
| Lv2 第一喷后 burn | false | false（设计：先铺油） |
| Lv2 第二喷后 burn | **false** | **true** |
| Lv1 两喷后 burn | false | false（保留 Lv1 门槛） |
| 进化后第一喷 burn | **false** | **true** |
| `oilIgnite` 事件 | 0 | 1 |

## 2. 缚潮索：从“绕船轻拽”到“船头钉身易伤”

- **身份**：钉住最硬/精英鱼并拖到船头前；被钉目标持续湿身并承受 +18% 钉身易伤，拖撞同伴仍会打湿震退。
- **关键决策**：选最硬目标拖进船头炮线/弩线集火；索太长会崩断；进化后双索绕船绞拽。
- **配合**：船首弩/舷炮（钉身集火）、潮汐共鸣（拖撞/打湿）。
- **最少可用等级**：Lv1。
- **改动**：`js/config.js` 增加 `exposeAmp: 0.18, exposeTime: 0.45, bowSpread: 0.34`；`js/weapons.js` `Tether.lateUpdate` 把未进化目标收束到船头弧内并写入 `tetherT/tetherAmp`；`js/content.js` `fishDamageMul` 统一读取钉身易伤；`js/codexdata.js` 文案同步。
- **Before/After 实测**：

| 指标 | before | after |
|---|---|---|
| 目标被拴住 | true | true |
| 船头夹角（单目标） | 0.000 rad | 0.000 rad（多目标收束到 `bowSpread` 内） |
| `tetherT` / `tetherAmp` | 0 / 0 | 0.45 / 0.18 |
| 其他武器打被钉目标伤害倍率 | 1.00× | **1.18×** |
| 文案 | “拴在船侧拖着走” | “拖到船头前钉住；被钉的鱼吃到的伤害更重” |

## 3. 拖网：从“持续低伤 tick”到“兜够即收网”

- **身份**：船尾拖网兜鱼打湿减速；Lv2 起单次兜住 ≥3 条触发收网爆发，把网中鱼拽向网心并额外造成范围伤害。
- **关键决策**：开船绕鱼群用船尾兜、凑够数量再收网；停船网瘪、船头来鱼管不着。
- **配合**：潮汐共鸣（范围/湿身）、引雷/寒潮（湿身接雷/冰）。
- **最少可用等级**：Lv1 兜鱼；Lv2 收网。
- **改动**：`js/config.js` 增加 `sweepLevel: 2, sweepMin: 3, sweepDmg[5], sweepRadius[5]`；`js/weapons.js` `Trawl.update` 统计同 tick 兜住的鱼，达到阈值对网中鱼追加收网伤害并拉向网心，发出 `netSweep` 事件、绘制收网环；进化「深渊拖网」提高收网范围/伤害；`js/codexdata.js` 文案同步。
- **Before/After 实测**（同场景 5 条鱼、3 个 tick）：

| 指标 | before | after |
|---|---|---|
| 收网事件 `netSweep` | **0** | **3** |
| 5 条鱼总伤害 | 150 | **280** |
| 收网视觉环 `sweepFx` | 无 | 有 |

## 4. 卡面/图鉴同步

- `js/cards3.js` 为三把武器增加/更新升级卡规则，数字从 `CONFIG.weapons` 读取：
  - 拖网 Lv3：「拖网收束：网长 208，兜住 3 条即收网爆一圈」
  - 鲸油 Lv3：「喷油回火：射程 215，每 2 喷点燃油膜」
  - 缚潮索 Lv2：「拖得更久：钉身 3.4s·拖撞 24」
- `js/codexdata.js` 的 `WEAPON_DESC / WEAPON_COST / WEAPON_LORE_SHORT / EVOLUTIONS` 同步为同一规则。
- 自动检查 `tools/check_content_single_source.mjs` 已覆盖以上字段与文案关键词。
