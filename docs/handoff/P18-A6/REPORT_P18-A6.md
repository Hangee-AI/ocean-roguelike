# REPORT P18-A6 · 三个潮汐契约

- 日期：2026-12-17
- 分支：`deliver/P18-A6`（父：`deliver/P18-B2R @ 27c9e46`）
- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（本地 401，走共享盘 bundle 基线）
- 范围：P18-A6 三个潮汐契约（重潮 / 静海 / 献祭），含出现时机与概率、卡面文案、接受/拒绝结果、结算/海图/图鉴对齐、校验脚本与 pass-2 10 局记录。
- 边界：只新增 `js/contracts.js` + root `game.js` 一处接线；未改 `js/game.js` 战斗逻辑、未改 `js/levelup.js`、未改现有 UI 布局、未改 `js/config.js`/武器/Boss 数值、未新增货币。

## 1. 改了什么

| 文件 | 改动 |
|---|---|
| `js/contracts.js`（新增） | 三契约数据与文案、出现时机/概率（`offerAt`/`chance`/`trigger`）、卡面模态绘制（沿用主题面板/按钮色，不动既有布局）、接受/拒绝/超时结算、战斗效果包装（`mode.tunePhase` / 武器 `update` 射速 / 升级卡质 / 献祭船体与进化）、结算收益与 `result.stats.contract`、海图印章、08 海图页三张契约收录、独立契约记录档 `nuchaogufan_contracts_v1`（非货币）。 |
| `game.js`（**唯一接线行：第 4 行**） | `import { WorldGame } from './js/worldgame.js';` → `import { ContractGame as WorldGame } from './js/contracts.js';`。入口仍 `new WorldGame(...)`，`ContractGame extends WorldGame`，不影响既有层级。 |
| `docs/handoff/P18-A6/artifacts/verify_p18a6_contracts.py`（新增） | 契约校验脚本：3/3 可触发、可拒绝、拒绝零扣项、接受效果/结算公式/图鉴/海图/结算页对齐。 |
| `docs/handoff/P18-A6/artifacts/pass2_10runs.py`（新增） | pass-2 浏览器实跑 10 局脚本（五图各 2 局，真实 update + 坐标点击 + 自动走位/选卡）。 |
| `docs/handoff/P18-A6/10局记录.md`、`pass2-10runs.json`、`verify-contracts.json`、门禁输出、`screens/*.png` | 证据与截图。 |
| `docs/handoff/P18-A6/REPORT_P18-A6.md` | 本报告。 |

未改文件核对：`git diff --stat` 只有 `game.js | 2 +-`（1 行导入）；`js/game.js`、`js/levelup.js`、`js/config.js`、`js/content.js`、`js/hud.js`、`js/menu.js`、`js/result.js`、`js/worlddata.js`、`js/worldmap.js` 均未改。

## 2. 三契约规则（出现时机与概率 / 卡面 / 结果）

统一规则：每局每契约最多出现 1 次；按 `offerAt` 到点抽取（独立种子流 `seed::contracts::runSerial`，不扰动 `eventRand`/鱼群种子）；**接受/拒绝都走真实卡面按钮**，不点击则倒计时 5 秒自动拒绝；**拒绝不扣任何东西**；仅单人本地局开放（联机/同屏双人自动跳过）。

| 契约（键） | 出现时机与概率 | 类别 |
|---|---|---|
| 重潮契约 `heavyTide` | 局内第 55 秒 · 出现率 80% | 险中求利 |
| 静海契约 `calmSea` | 局内第 70 秒 · 出现率 80% | 封炮换粮 |
| 献祭契约 `sacrifice` | 局内第 35 秒 · 出现率 80%（舷炮未进化才出现） | 断腕换形 |

### 2.1 重潮契约 `heavyTide`

- 卡面文案（与代码 `CONTRACTS.heavyTide` 完全一致）：
  - 规则：接下重潮：整局敌群更密、更凶，换来遗物与卡质提升。
  - 代价：代价：敌群刷新 +28%、同屏上限约 +15%、速度 +10%、伤害 +12%，整局不退潮。
  - 收益：收益：遗物结算 +35%；升级三选一优先补新武器/高质卡。
  - 拒绝：拒绝：潮水照旧，不扣遗物、不扣船体。
- 接受结果：`mode.tunePhase` 出口乘 `spawnRate×1.28 / cap×1.15 / speedMul×1.10 / dmgMul×1.12`（整局生效）；结算 `pending.relics ×1.35`；升级三选一若全是普通卡，则补一张可实战的新武器/高质卡（`afterChoices`）。不改现有武器/Boss 表。
- 拒绝结果：无任何数值/状态变化；只记录"已遇到/已拒绝"与图鉴收录。
- 玩家赌注：现在更险（更密更凶） ↔ 这把更强（遗物 + 卡质）。

### 2.2 静海契约 `calmSea`

- 卡面文案：
  - 规则：封炮静海：本局所有主动武器停火，敌群变稀变慢；撑得越久，结算遗物越多。
  - 代价：代价：主动武器停火，放弃自动火力与击杀成长。
  - 收益：收益：敌群刷新 -35%、同屏上限约 -25%、速度/伤害 -15%；每存活 10 秒 +4 遗物，撤离成功再 ×1.5。
  - 拒绝：拒绝：炮口照常，不扣遗物、不扣船体。
- 接受结果：武器实例 `update` 包一层 `weaponRate()`，接受后为 0（所有主动武器停火）；`mode.tunePhase` 乘 `0.65 / 0.75 / 0.85 / 0.85`；结算 `relics = round((base + floor(存活秒/10)×4) × (撤离成功 ? 1.5 : 1))`。
- 拒绝结果：无任何变化。
- 玩家赌注：放弃输出节奏与击杀/经验成长 ↔ 海面变静、存活越久结算遗物越多（失败也按已存活时间计）。

### 2.3 献祭契约 `sacrifice`

- 卡面文案：
  - 规则：黑潮献祭：以船体与补给为祭，立刻换来一次不可撤销的形态质变。
  - 代价：代价：最大船体 -25%，并失去 1 件已有补给（无补给则再扣 10% 最大船体），不可撤销。
  - 收益：收益：舷侧火炮立刻进化为「连环炮阵」，不可退回。
  - 拒绝：拒绝：船体与补给原样保留，不扣任何东西。
- 接受结果（当场生效、不可逆）：`maxHp = maxHp - round(maxHp×0.25)`、`hp = min(hp, maxHp)`；`p.items` 非空时弹出末位 1 件，否则再扣 `maxHp×0.10`；调用既有 `game._evolve(p,'broadside')` 立即进化「连环炮阵」；记录 `sacrifice` 快照进本局契约摘要，不提供撤销/返还路径。
- 拒绝结果：船体/上限/补给/舷炮进化状态全部原样（校验与 10 局逐次比对均相等）。

### 2.4 地图 / 结算 / 图鉴对齐

- **地图（海图）**：`ContractGame` 构造时包一层 `world.render`，在 `world.mapRect` 右下绘制契约印章「潮汐契约 · 已遇 x/3 · 上局：献祭✓/重潮×」；只读同一份 `CONTRACTS` 与契约记录档。
- **结算**：`_resultStats` 把契约摘要塞进既有 `result.stats.nextStep` 卡（无世界 `nextStep` 时直接显示「潮汐契约 · …」；有世界下一步时并入 `short`/`lines`），同时给出 `result.stats.contract`、`pending.contract`；接受局显示具体收益（静海结算 +N、重潮 +35%、献祭船体 116→87 与进化），全拒绝局显示「已拒绝（不扣东西）」；本局首次收录契约计入 `result.codexNew`。
- **图鉴**：`contracts.js` 启动时把三契约挂入 `codexdata.MAPS` 与 `MAP_ORDER`（复用 08 海图页既有卡片网格，不新增页签/不改布局；`Archive` 的 `ALLOWED.maps` 是 `MAP_ORDER` 同一引用，白名单自动认键）；玩家在局内遇到并作出选择后写入 `archive.data.maps[id]`（图鉴收录），条目显示名称、规则代价收益 `mechanic`、`bio`，与卡面/结算同源。
- **存续**：契约计数/最近局/历史写独立键 `nuchaogufan_contracts_v1`（有版本号、白名单键、try/catch，坏档回空档）；**不新增货币**，`CONFIG.meta` 字段保持 `upgrades/relicPerKill/relicWin/score` 四项。

## 3. 门禁与验证

| 命令 | 结果 | 原始输出 |
|---|---|---|
| `python3 docs/handoff/P18-A6/artifacts/verify_p18a6_contracts.py` | PASS（51/51 检查；3/3 可触发、3/3 可拒绝、拒绝零扣项、三契约效果/结算/图鉴对齐） | `docs/handoff/P18-A6/verify-contracts.json` |
| `python3 docs/handoff/P18-A6/artifacts/pass2_10runs.py` | PASS（10 局自然结束；重潮 3 选/6 拒、静海 3 选/4 拒、献祭 3 选/6 拒；9/9 卡面兑现、16/16 拒绝零扣项、无报错） | `docs/handoff/P18-A6/pass2-10runs.json`、`10局记录.md` |
| `npm run check:text` | PASS（33 项，失败 0） | `docs/handoff/P18-A6/check-text.txt` |
| `node tools/build-gate.mjs --skip-sim` | PASS（语法 105 文件通过；模块图 105 文件 / 245 条 import，缺失 0） | `docs/handoff/P18-A6/build-gate-skip-sim.txt` |
| `taskset -c 0,1 python3 tools/regress/run.py` | PASS（327 项，失败 0） | `docs/handoff/P18-A6/regress-full.txt` |
| `python3 tools/regress/run.py --only env` | PASS（25 项，失败 0；复核低画质 60 秒长跑） | `docs/handoff/P18-A6/regress-env.txt` |

> 说明：低画质 60 秒长跑最初因契约卡 8 秒自动拒绝暂停导致 `t=48.6` 失败；将卡面犹豫时间收敛到 5 秒（卡面同步显示倒计时）后，环境子集与全量回归均通过（`327/0`）。

## 4. 10 局记录（摘要）

详见 [10局记录.md](10局记录.md) 与 `pass2-10runs.json`：

- 10 局覆盖五图（礁湖/海峡/浅滩/墓场/裂谷）各 2 局，全部自然结算，无 console/page/HTTP 错误。
- 重潮：9 见 / 3 选 / 6 拒；静海：7 见 / 3 选 / 4 拒；献祭：9 见 / 3 选 / 6 拒。
- 选了会疼：接受局 #1–#4 仅 #4 撤离（1/4）；全拒绝局 #5–#10 撤离 3/6。直接代价逐次记录（重潮 3.6→4.608 刷新、静海 weaponRate 1→0、献祭 116→87 且丢 1 补给 + 进化）。
- 拒了不亏：16/16 次拒绝前后 10 项状态（船体/上限/补给/进化/射速/压力/击杀/时间/遗物/pending）完全相等。
- 卡面没骗人：9/9 接受 `claimMatch=true`；校验脚本另核对固定算例（重潮 40→54 遗物；静海 100s 撤离 30→105 遗物；献祭有/无补给两种船体结果）。

## 5. 复跑命令

```bash
python3 docs/handoff/P18-A6/artifacts/verify_p18a6_contracts.py
python3 docs/handoff/P18-A6/artifacts/pass2_10runs.py
npm run check:text
node tools/build-gate.mjs --skip-sim
taskset -c 0,1 python3 tools/regress/run.py
python3 tools/regress/run.py --only env
```

## 6. 残留待拍板

1. **卡面阅读时长**：自动拒绝倒计时 5 秒（为回归 60 秒长跑不被暂停拖到 50 秒以下收敛）；是否接受，或产品希望改 8–10 秒并允许回归脚本/模式单独处理。
2. **静海契约的"不打"口径**：当前接受即全主动武器停火（强制放弃自动火力），大招/冲刺/蓄力动作仍可用；是否需要把大招也一起封，或改成"只降低射速、玩家可主动停手"的软约束。
3. **重潮卡质保底**：当前仅在"三张全普通卡"时补一张新武器/高质卡；是否要改成每次升级固定保底/额外一次免费重抽（会更强）。
4. **数值初值与出现率**：80% 出现率、重潮 1.28/1.15/1.10/1.12 + 遗物 ×1.35、静海 0.65/0.75/0.85/0.85 + 每 10 秒 +4 遗物 ×1.5、献祭 -25%/+10% 均为内容初值，待平衡线统一复验；另：重潮/静海/献祭当前在无尽与挑战模式也可出现，是否限定标准单人模式待拍板。
5. **图鉴口径**：三契约复用 08 海图页卡片，`MAP_ORDER` 5→8、总收录 64→67；若 E3/图鉴要求契约独立页签或独立进度条，需要另行给布局口子（本轮遵守"不动 UI 布局"未新增页签）。
6. **契约存档位置**：计数/最近局目前独立键 `nuchaogufan_contracts_v1`（图鉴收录走 archive.maps）；是否并入主档/成就体系待拍板。
7. **海图印章与常驻 HUD**：海图页右下已有契约印章；局内只有接受/拒绝横幅与卡面，没有新增常驻 HUD 状态条（避免动 E3 布局）；是否要给局内补常驻契约状态条待定。
