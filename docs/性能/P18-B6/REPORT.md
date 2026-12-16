# P18-B6 交付报告 · 难度、胜率与死亡反制

> 分支：`deliver/P18-B6`（基线 = D2 bundle 的 `d2/deliver/P18-D2` = `ce61a79`）
> 提交：`c15cefd`（死亡归因 + 裂谷确定性修复）、`57f1605`（可反制死亡与难度回调）及本报告提交
> 合入顺序：**D2 → B6**（B6 的父提交是 D2 的最终提交 `ce61a79`）
> 范围：只改难度/数值/死亡归因相关代码与配置；未动 UI 层（`js/result.js` 等），未动 Boss 预警逻辑，未改玩法判定之外的系统。

## 0. 结论与交付方式

- 648 局（81 种子 × 4 流派 × 有/无道具，`p18-d2-sim-1`，同一台机器 / 同 960×540 逻辑视口 / 同 `solo` 标准换图路径）：
  - **无道具胜率 68.8% → 62.7%**（59–63 ✓）
  - **有道具胜率 90.4% → 90.4%**（89–93 ✓）
  - **依赖差 21.6pp → 27.7pp**（≤30 ✓）
  - 错误 0；首次进化 90.61s / 89.90s（80–100 ✓）；单级面板 2.0；核心构筑 36 / 36。
- 死亡归因已修正：`eel / coral / ice / fire / salvage / poison / stormEye` 不再落“船体耗尽”，单人局按玩家自身 `lastCause` 归因；`surge / corrosion` 不再直接击沉（最低留 1 点船体），死亡 Top5 全部回到有前摇/可躲避的攻击来源。
- 裂谷落石改用 `game.eventRand()`；修复后全量 648 连跑两次 **648/648 逐局完全一致（含裂谷 56/56）**；最终改后状态 `after-1/after-2` 同样 **648/648 逐局一致**。
- 自动门禁：`p18_gate.py` **PASS 16 / FAIL 0 / BLOCKED 6**（与 D2 基线一致，无退化）；`build-gate --skip-sim` **104 文件 / 239 import PASS**；`check:text` **33/0**；`test:regress` **327/0**（完整档，见 §6）。
- **实际交付方式**：GitHub push 因认证不可用返回失败（见 §10），按约定走 **bundle 回退**，已写入
  `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6/`（bundle + REPORT + SHA256SUMS + 前后 648 数据/证据）；
  仓内证据包在 `docs/性能/P18-B6/`。

## 1. 改了什么

| 文件 | 改动 |
| --- | --- |
| `js/game.js` | ① 涌流（2:04 预警/2:06 结算）与深海腐蚀（55s 起衰减）改为**不直接击沉（最低留 1 点船体）**，无敌/腾空帧可免/暂停；横幅/TIPS/下一局建议同步改为准确反制说明；② 单人局 `_finishRun` 改用玩家自身 `lastCause/lastKind` 归因（旧逻辑只读全局 `this.lastCause`，涌流/腐蚀/冰/火/孢子等无 `shipHit` 帧的死因被上一击覆盖）；③ 补齐 `eel/poison/coral/ice/fire/salvage/stormEye` 死因文案、TIPS、`_nextRunTip`；④ 暴风圈致死在直扣血处直接写 `lastCause='storm'`；⑤ 顺带让风暴眼/中毒/残骸/冰/火等来源都能落到 `p.lastCause`。 |
| `js/config.js` | 透明上调**可躲避攻击**伤害（见 §4）：`shark.damage 10→12`、`fish.kinds.puffer.puff.damage 7→9`、`fish.touchDamage 4→5`；有道具侧续航补偿 `items.waveEvery 23→20`（每 20 秒刷物资波）。未隐藏任何伤害上调。 |
| `js/mapbiome.js` | 裂谷落石角度/半径由 `Math.random()` 改为 `game.eventRand()`（同种子确定性）。 |
| `js/ship.js` | 中毒致死的船体标记 `_killedByPoison`，供 `game.js` 精确归因为 `poison`。 |
| `js/runEvents.js` | 风暴眼持续伤害致死写入 `lastCause='stormEye'`。 |
| `tools/sim/report648.py` | 死因标签去掉“游戏内文案当前落船体耗尽”，补齐 `eel/poison/coral/ice/fire/salvage/stormEye`。 |
| `docs/性能/P18-B6/` | 本报告、前后 648 原始/汇总/可读报告、对比表、门禁/定向验证/确定性证据。 |

> 未改 `js/result.js`（UI 层，避免与 E3 冲突）；新增死因 key 在结算页走默认图标（`_causeMeta` 的 `沉` 兜底），文案/建议/数值由 `game.js` 正确给出。

## 2. 改前 → 改后指标（同机 648，`compare648.py` 校验口径一致）

- 改前：`b6-before-1`（manifest `cc00d2e5…`，提交 `c15cefd`，归因/确定性修复后、数值改动前）；同代码另跑 `b6-before-2` 验证 648 逐局一致。
- 改后：`b6-after-1`（manifest `1d50938f…`，提交 `57f1605`）。
- 环境：Linux / Python 3.13.5 / `/opt/google/chrome/chrome` headless / 960×540 / 4 worker；两批均 0 错误。
- 口径：81 种子 `sim1..sim81` × 4 流派（gunner/summon/control/newgear）× 2 臂（items `maxCarry=2` / noitems `maxCarry=0`）；不筛种子、不删失败批次。

| 指标 | 改前 | 改后 | delta | 目标 |
| --- | --- | --- | --- | --- |
| 有道具胜率 | 90.4%（293/324） | **90.4%**（293/324） | +0% | 89–93 ✓ |
| 无道具胜率 | 68.8%（223/324） | **62.7%**（203/324） | −6.1pp | 59–63 ✓ |
| 依赖差 | 21.6pp | **27.7pp** | +6.1pp | ≤30 ✓ |
| items 流派极差 | 6.1pp | 12.3pp | +6.2pp | ≤15 ✓ |
| noitems 流派极差 | 14.8pp | 19.7pp | +4.9pp | ≤15 ✗（既有问题加重，见 §9） |
| 首次进化均值（items/noitems） | 90.52 / 90.08s | 90.61 / 89.90s | +0.09 / −0.18s | 80–100 ✓ |
| 首次自然升级均值 | 35.83 / 42.96s | 35.83 / 42.97s | 0 / +0.01s | — |
| 单级面板 / 选择均值 | 2.0 / 2.0 | 2.0 / 2.0 | 0 | 2.0 |
| 核心构筑数 | 35 / 35 | 36 / 36 | +1 / +1 | — |
| 160s 前死亡占比 | 96.8% / 89.1% | 90.3% / 89.3% | −6.5 / +0.2pp | 既有偏高 |

### 2.1 分图胜率（items / noitems）

| 地图 | 改前 items | 改后 items | 改前 noitems | 改后 noitems |
| --- | --- | --- | --- | --- |
| abyss | 94.4% | 94.4% | 47.2% | 52.8% |
| isles | 98.3% | 96.7% | 78.3% | 65.0% |
| lagoon | 96.7% | 95.6% | 83.3% | 75.6% |
| strait | 75.0% | 70.0% | 5.0% | 15.0% |
| vortex | 39.3% | 53.6% | 28.6% | 21.4% |

### 2.2  amplifiers / 数据锚点（`summary-*.json`）

- 改前死亡构成（失败局）：
  - items 31 败：`fish 9`、`shark 6`、`corrosion 5`、`surge 5`、`eel 3`、`angler 1`、`puffer 1`、`storm 1`
  - noitems 101 败：`surge 22`、`fish 20`、`shark 20`、`corrosion 15`、`puffer 10`、`ice 4`、`angler 3`、`eel 3`、`boss 3`、`storm 1`
- 改后死亡构成（失败局）：
  - items 31 败：`fish 12`、`eel 8`、`shark 4`、`angler 2`、`ice 2`、`puffer 2`、`boss 1`
  - noitems 121 败：`fish 32`、`shark 29`、`puffer 26`、`eel 19`、`angler 6`、`boss 4`、`ice 2`、`poison 2`、`coral 1`

## 3. 死亡原因 Top5 反制审计（改后 648）

> 目标：Top5 每项给出触发条件、预警/避免方式、配置/代码改动记录；不得有“完全无法反制”的高频死法。

### 无道具 Top5（失败 121 局）

| # | 死因 | 触发条件 | 预警 / 避免方式 | 改动记录 |
| --- | --- | --- | --- | --- |
| 1 | `fish` 32（26.4%） | 鱼群接触/冲刺撞船（`fish.touchDamage`、冲刺前摇）；含游鱼/梭鱼/铁甲/鲱鱼/精英等 | `FISH_AI.common.dashWindup=0.36s`、`swift.chargeWindup=0.46s`（后段锁向）、`armored.pressTime=0.42s`、`herring` 先围圈 `pressAt` 再压上；保持移动/横切可躲，大招清场；HUD 有受击与冲刺预警纹 | 伤害上调已公开：`touchDamage 4→5`；归因修正（不再落入“船体耗尽”）；其余前摇未动 |
| 2 | `shark` 29（24.0%） | 鲨鱼三段：水下逼近 2.2s → 加速突进 0.95s → 破水撕咬（锁定落点，不追踪） | 水下暗影/泥沙/气泡 + 收紧警告环；破水点固定，离开落点圈（`hitRadius=54`）即免伤；`spawnDist 420–620` 有接近时间 | `config.shark.damage 10→12`（公开）；前摇/冷却/curve 未动；归因修正 |
| 3 | `puffer` 26（21.5%） | 靠近至 `puff.range=205` 后 2.2s 鼓胀引爆 `radius=96`、伤害 9；被鲸歌吹到 `fuseLock` 可停引信 | 鼓胀发光/环 + 2.2s 引信；看到鼓胀横切拉出 205px；`鲸歌` 可解引信；爆炸也伤鱼（可反用） | `puffer.puff.damage 7→9`（公开）；引信/半径未动；归因修正 |
| 4 | `eel` 19（15.7%） | 电鳗蓄电 0.72s 后直线电弧/水弹（`boltDamage=4`，命中电麻），近身接触也带 `zap` | 水面电弧预警线 + 蓄电前摇；横切离开直线；`引雷桅杆` 对电鳗 +60% 导电、寒潮/灯塔减速；修理包解电麻 | 归因修正：接触电击也归 `eel`，文案“被电鳗电麻击沉”+ TIPS/下一局建议；数值未改 |
| 5 | `angler` 6（5.0%） | 诱灯蓄力 0.7s 后脉冲拉船 + 3 伤害（半径 190），另有墨汁与召幼鱼 | 红圈收拢预警；脉冲结束前冲出半径即免拉；墨汁落点可见；慢速逼近可读 | 归因修正（仍保留 `angler` 细类）；文案/TIPS 已补；数值未改 |

> 改后 noitems 第 6 名 `boss` 4（3.3%）、`ice` 2、`poison` 2、`coral` 1；`surge/corrosion` 因改为不直接击沉，已不在死因榜。
> items 侧 Top5：`fish 12`、`eel 8`、`shark 4`、`angler 2`、`ice 2`，同样都有前摇/预警与躲避方式。

### 原 Top5 中的全局伤害（已处理）

| 原死因 | 原触发 | 改后处理 | 反制 |
| --- | --- | --- | --- |
| `surge`（改前 noitems 22 / items 5） | 126s 全图固定扣 16% 最大生命，无 `shipHit` 事件帧，旧归因被上一击覆盖 | 结算保留 16% 压力但**最低留 1 点船体，不再直接击沉**；无敌/腾空帧免这一下；横幅明确“不会直接击沉” | 2:04 预警 2s：开大招(1.2s)/跳浪腾空(0.85s)/冲刺(0.28s)无敌帧躲过；或提前靠 2:00 船体自修/补给抬血线；结算后补血 |
| `corrosion`（改前 noitems 15 / items 5） | 55s 起每秒扣最大生命比例并随秒衰减，无法走位躲 | 同样**最低留 1 点船体**；无敌/腾空帧暂停结算；横幅/TIPS 说明 | 2:00 自修/目标点 5–6% 回复/修理包留到中段；无敌帧可暂停；保持高血线 |

> 说明：这两项仍会压血线（保留中段压力），但不再能成为“无法反制的死因”；最后一击全部来自可读前摇/可躲避的敌人攻击。

## 4. 数值改动记录（全部留前后 648；显式公开伤害上调）

| 配置 | 改前 | 改后 | 说明 |
| --- | --- | --- | --- |
| `config.shark.damage` | 10 | **12** | 可躲三段攻击的撕咬伤害 +20%（公开上调） |
| `config.fish.kinds.puffer.puff.damage` | 7 | **9** | 2.2s 引信河豚爆炸伤害 +29%（公开上调） |
| `config.fish.touchDamage` | 4 | **5** | 鱼群接触基础伤害 +25%（公开上调） |
| `config.items.waveEvery` | 23 | **20** | 有道具臂物资波提前（补偿可躲伤害上调，保持 89–93） |
| `game.js` 涌流/腐蚀 | `Math.max(0, …)` 可击沉 | `Math.max(1, …)` 不直接击沉 + 无敌/腾空免/暂停 | 反制性改造（非隐藏伤害） |
| `mapbiome.js` 落石 | `Math.random()` | `game.eventRand()` | 确定性修复 |

- 未隐藏提高伤害：以上 3 项伤害上调即是本次难度主要来源，全部显式列出并附前后 648。
- 未改种子/口径/视口/换图路径；前后数据同一台机器、同一 Playwright/Chrome、同一 `harness.html`；未只报最好批次（before-1/2 与 after-1 全部留档）。
- 试过但**未采用**的改动（pass-2 丢弃）：`ship.regen` 下调、`run.hullPatchHeal` 下调、涌流/腐蚀改浅滩安全区；原因见 §7。

## 5. 裂谷落石确定性修复（`js/mapbiome.js:1106-1107`）

- 改前：`updateTrench` 生成落石角度/半径使用 `Math.random()`，导致 56 个裂谷局跨批漂移（D2 实测 53/56 差异）。
- 改后：`const rnd = game.eventRand || Math.random; const a = ... rnd(); const rr = ... rnd();`，走局内种子随机流。
- 证据：`b6-before-1` 与 `b6-before-2` 为同一代码（`c15cefd`）两次全量 648：**648/648 局逐字段完全一致，其中裂谷 56/56 一致**；最终状态 `b6-after-1` 与 `after-2` 也 **648/648 一致（裂谷 56/56）**（`evidence/determinism-648.txt`）。
- 注：`js/mapbiome.js` 其余 `Math.random()` 仅为燃烧/落石碎石视觉相位等纯表现字段，未参与伤害/位置/刷新判定。

## 6. 门禁结果（全部保留原始输出）

| 门禁 | 命令 | 结果 | 证据 |
| --- | --- | --- | --- |
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS · 104 文件 / 239 import / 缺失 0** | `evidence/build-gate.txt` |
| 文案数值 | `npm run check:text` | **PASS · 33 项 / 0 失败** | `evidence/check-text.txt` |
| P18 门禁 | `python3 tools/p18_gate.py --out docs/性能/P18-B6/p18-gate-after.json` | **PASS 16 / FAIL 0 / BLOCKED 6**（与 D2 基线相同，BLOCKED 仍为 A1/E4/E3/B3/B1-6 未合入依赖） | `evidence/p18-gate-after.txt`、`p18-gate-after.json` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS · 327 项 / 0 失败**（完整档） | `evidence/regress.txt` |
| B6 定向验证 | `python3 docs/性能/P18-B6/evidence/verify_b6.py`（浏览器实跑） | **PASS**：13 个 causeKey 文案/建议正确、单人按 `p.lastCause` 归因、涌流/腐蚀最低留 1 点不直接击沉、无敌帧免伤 | `evidence/verify-b6.txt` |
| 648 确定性 | before-1 vs before-2；after-1 vs after-2 | **均 648/648 逐局一致（含裂谷 56/56）** | `evidence/determinism-648.txt` |

## 7. pass-2 改了什么 / 还差什么

### 改了什么（用改后 648 对照改前逐条复查）

1. **丢弃“涌流/腐蚀改浅滩安全区”的初稿**：实测把无道具抬到 88.6%、有道具 93.5%、依赖差只剩 4.9pp——机器人不会主动用“退回浅滩”规则，难度塌了且与“有道具 89–93、无道具 59–63、依赖差 ≤30”不兼容；改回“保留压血线、但不直接击沉 + 无敌帧可免/暂停”，把最后一击交还可躲攻击。
2. **丢弃“靠不可躲全局伤害压无道具胜率”的初稿**：曾用“涌流/腐蚀仍可击沉 + 船体自修 10.5%→5%”把胜率做到 61.4/90.4/29.0，但改后 Top5 变成 `surge 41 + corrosion 29`（两项都是无法走位躲的全局伤害），不符合“不能有完全无法反制的高频死法”；pass-2 改为本轮最终方案（不直接击沉 + 公开上调可躲攻击伤害）。
3. **丢弃“玩家感觉不到”的纯隐数调整**：测试过的 `ship.regen 0.365→0.33/0.30/0.27`、`hullPatchHeal 0.105→0.06/0.05/0.04`、`lastStand` 等不可见/弱感知调参全部撤回，不作为交付改动；最终只保留有明确反馈的改动（伤害飘字/受击、物资刷新横幅、死因文案与建议、HP 最低留 1 与横幅提示）。
4. **归因补漏**：pass-2 发现 D2 只补文案映射仍不够——单人无 `wreck` 时所有无 `shipHit` 帧的致死（涌流/腐蚀/孢子/冰/火/残骸/风暴眼/毒）都会被上一击覆盖；补 `causePlayer`、`storm`、`poison`、`stormEye` 直接写 `p.lastCause`，并由 `verify-b6.txt` 在浏览器中逐 key 断言。
5. **重查 Top5 反制**：改后 noitems Top5（fish/shark/puffer/eel/angler）逐项对照 `js/content.js`/`js/config.js` 的前摇、预警与躲避方式；`surge/corrosion` 已不在死因榜。

### 还差什么

- **真人 20 局：BLOCKED**。自动化沙箱无法进行真人测试；可用的替代证据是 648 无头实跑（含 648×2 确定性对照）、定向死因/非致命断言、全门禁。未伪造真人结论。
- **无道具流派极差 19.7pp >15pp**（改前 14.8 已超，改后加重）：新武器流 71.6 / 召唤 71.6，而炮击 55.6 / 控制 51.9；可躲伤害上调对低生存流派更痛，需单独做武器/流派平衡（不在本卡“只改难度/数值/死亡归因”的收口范围，留给数值线拍板）。
- **无道具胜率 62.7% 接近上限 63%**：本批固定种子下合规；后续任何改动（尤其合并 A1/E3/E4/B3）需重跑 648 复核，避免回冲出区间。
- **双海峡/裂谷之心低胜率**：无道具 strait 15.0%（3/20）、vortex 21.4%（6/28），仍偏低；属地图模板布局问题（D2/手册已记录），本卡未动 `mapgen.js`。
- **160s 前死亡占比 90.3% / 89.3%**：相对 AC-PACE-04 的 15–20% 仍偏高（改前既有的 96.8% / 89.1% 问题），需节奏/波次结构改动，不在本卡数值范围内。
- **Boss 火圈/燃烧渔屋直扣血未单独写 lastCause**（`js/biomeBoss.js` 两处 `s.hp -=`）：为避免与 B3 分支在 Boss 文件重叠未改；若发生该类致死可能归到上一击来源，建议后续在 Boss 线统一补 `lastCause='boss'`。
- **`result.js` 死因图标**未新增 `eel/coral/ice/fire/salvage/...` 的专属图标（UI/E3 边界），当前走默认“沉”字/色；文案与建议已正确。
- **旧死因 key 兼容**：`_causeMeta` 仍保留 `surge/corrosion` 旧 key；`report648.py` 已补齐全部新标签，旧数据/旧档可正常读取。

## 8. 复跑命令

```bash
# 依赖：node >=22、python3、playwright + chrome/edge（同 D2）
cd ocean-roguelike

# 改前/改后 648（同机同口径）
python3 tools/sim/run_sim.py --tag b6-before-1 --out docs/性能/P18-B6/results-b6-before-1.json --workers 4
python3 tools/sim/run_sim.py --tag b6-after-1  --out docs/性能/P18-B6/results-b6-after-1.json  --workers 4
python3 tools/sim/compare648.py \
  --before docs/性能/P18-B6/summary-b6-before-1.json \
  --after  docs/性能/P18-B6/summary-b6-after-1.json \
  --out    docs/性能/P18-B6/COMPARE-b6-before-vs-after.md
python3 tools/sim/report648.py --summary docs/性能/P18-B6/summary-b6-after-1.json --out docs/性能/P18-B6/REPORT-648-after.md

# 既有 / P18 门禁
node tools/build-gate.mjs --skip-sim
npm run check:text
python3 tools/p18_gate.py --out docs/性能/P18-B6/p18-gate-after.json
python3 tools/regress/run.py
# B6 定向验证（浏览器实跑：死因文案/单人归因/非致命 DOT/无敌帧）
python3 docs/性能/P18-B6/evidence/verify_b6.py
```

## 9. 残留待拍板 / 边界 / 冲突点

1. **合入顺序**：D2（`ce61a79`）→ B6（本分支）。B6 以 `d2/deliver/P18-D2` 为父切出。
2. **文件重叠与冲突点（供主线 review）**：
   - `js/game.js`：本卡改 `_updateMapEvents`（涌流/腐蚀）、`_finishRun`（死因归因/文案/TIPS）、`_nextRunTip`、暴风圈/中毒归因、`_revive` 重置字段；未触碰 Boss 预警（B3）与 UI。若 B3 改 `_updateMapEvents` 附近，保留其 Boss 预警改动、保留本卡涌流/腐蚀最低 1 血与归因改动。
   - `js/config.js`：本卡改 `shark.damage`、`fish.touchDamage`、`puffer.puff.damage`、`items.waveEvery`；未动 Boss/船型/契约配置。E3 若改 `ships`/UI 相关不冲突；A1 若改武器不冲突。
   - `js/mapbiome.js`：只改 `updateTrench` 落石随机源（1107 行附近）；其余地图机制未动。
   - `js/ship.js`：只加中毒致死标记；`js/runEvents.js`：只加风暴眼归因；两处均为非玩法数值的归因修正。
   - 未改 `js/result.js`（E3 UI 边界）、`js/boss.js`、`js/biomeBoss.js`（B3 边界）、`js/pixelfx/**`。
3. **check:pack**：P17 既有 FAIL（`.gitignore` 混入，256 文件 / 3.16MB）未在本卡处理；P18 门禁包体隔离仍 PASS（256 文件/泄漏 0）。
4. **真人 20 局**：BLOCKED（无真人测试者）；替代证据见 §0/§6，未伪造。

## 10. 交付与证据（bundle / push）

- 分支：`deliver/P18-B6`；提交：`c15cefd`、`57f1605`、本报告提交（见 `git log -1`）。
- **push 结果：BLOCKED_AUTH**（按约定只尝试一次：`GIT_TERMINAL_PROMPT=0 git push https://github.com/Hangee-AI/ocean-roguelike.git deliver/P18-B6:deliver/P18-B6` → rc=128，`could not read Username for 'https://github.com': terminal prompts disabled`；未重试、未换方式、未推 main、未 force；未写入任何凭据/token 到文件、报告、git config 或日志）。实际交付走 bundle：
  - `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6/ocean-roguelike-deliver-P18-B6.bundle`
  - `REPORT.md`（副本）、`SHA256SUMS`
  - `results-b6-before-1.json` / `results-b6-before-2.json` / `results-b6-after-1.json` 与对应 `summary-*.json`、`REPORT-648-*.md`、`COMPARE-b6-before-vs-after.md`
  - `evidence/`（build-gate、check-text、p18-gate、regress、verify-b6、determinism-648）
- 仓内证据同步在 `docs/性能/P18-B6/`（`tools/**`、`docs/**` 不进小游戏发布包，P18 门禁包体隔离已验证）。
