# P21-04-CODE 潮汐契约 8 张接入 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24`（CAL 合入后的最终树）
- 分支：`deliver/P21-04-CODE`（不 force、不推 `main` / `p20/integration`）
- 证据目录：`docs/review/p21/04code/`

## ⚠ 碰热文件（共享文件改动段）

本任务按最小接线原则改动以下共享文件；`docs/**` 仅新增本任务报告/证据，`assets/**`、`project.config.json`、主菜单/联机逻辑未改：

| 文件 | 改动段 |
|---|---|
| `js/config.js` | 新增 `contracts` 数值段；`surge.threshold` **实验后保持 9**（见 §6 待拍板） |
| `js/game.js` | `_resetRun`（lootChests 初始化）、`_updateMapEvents`（禁自修/风暴参数）、`_fireStorm`、`stormRadius`、`_useItem`（残船禁修理/救生筏回血）、`_updateItems`（残船道具替换与献祭补给折损）、`_spawnItemWave`、`_dropXp`（小数经验）、`_evoCardChoices`/`_choiceLegal`/`_openChoices`/`_markChoices`/`_evolutionGap`（速成免被动/被动槽/静海降主动卡权重）、`_syncWeaponMods`、击杀事件分支（悬赏/赶潮）、`hudExtra`、`render`（契约世界层/模态判定） |
| `js/levelup.js` | `open`/`constructor`/`_need`/`_evoHintFor`/`_synergy`/`render` 槽位显示：接收 `passiveSlots`/`noPassiveNeed` |
| `js/hud.js` | `_evoReadyIds`/`_checkEvoReady` 速成免被动；`stormAt` 读契约；新增 `_renderContractBadge` 并在 `renderScreen` 调用 |
| `js/result.js` | 本局航迹 infoLines 增加一行 `s.contract.recall` |
| `js/ship.js` | `update` 中 `c.regen` 读取 `ship.noHeal` |
| `js/weapons.js` | 伤害出口叠乘 `ship.contractDmgMul`；`hurt()` 增加倍率参数；各武器伤害公式/弹体接入 |
| `js/cannon.js` | `damage` getter 与精英燃烧伤害叠乘 `contractDmgMul` |
| `js/statuses.js` | `_hitFish` 读取 `ctx.mods.contractDmgMul` |
| `js/fish.js` | `_makeKind` 读取 `contractWeights`（悬赏精英/普通权重）；撞伤叠乘 `contractDmgMul` |
| `js/hullmods.js` | `counterPlating`/`anchorPulse` 回血在 `p._noHeal` 时失效（残船） |
| `tools/regress/run.py` | `__R.start` 旧用例自动清理契约面板；新增 `p21_04` 回归用例（30 项） |
| `tools/p18_gate.py` | `PAGE_HELPER.start` 及两处直接开局用例清理契约面板，保持原断言不变 |

## 0. 结论先行

- `js/contracts.js` 已从 3 张扩到 **8 张**（新增 `leakTide` 残船、`bountyTide` 悬赏、`lootTide` 贪潮、`ripenTide` 速成、`squallTide` 赶潮），沿用现有 `CONTRACTS` / `CONTRACT_ORDER` / `CardFrame` / `store` 体系，不另起系统。
- 开局改为 **8 秒三选一**（首局 3 张入门，其余按完成局数 1–5 逐张解锁，一局只签 1 张，超时不签不扣），取消 35/55/70 秒定时弹卡；不新增按钮、货币、暂停。
- 8/8 契约各改变 ≥2 个决策；10 局实跑实选 **7 张不同契约**；HUD 8 张契约标识、结算回述、双人与海王试炼兼容均已出图/出测。
- 门禁：`build-gate --skip-sim` PASS；`check:text` 33/0；`check:pack` PASS（3.77MB/224 文件 ≤4MB）；`p18_gate` PASS 22/0；`test:regress` 完整 **767/0**（含新增 `p21_04` 30/0）。
- 648 最终树（阈值 9）**逐项复现 CAL**：90.1% / 63.0% / 27.1pp / 3.7 / 8.6pp / 65.02s，0 错误。
- **待拍板**：潮涌阈值单独改 10 的完整 648 为 items 86.4%（破 89–93）、noitems 58.6%（破 59–63）；已按纪律未自行补偿/未擅自落地，分支暂保持 9，详见 §6。

## 1. 改动内容

### 1.1 `js/contracts.js`
- `CONTRACT_ORDER` 扩为 8：`heavyTide / calmSea / sacrifice / leakTide / bountyTide / lootTide / ripenTide / squallTide`。
- 8 张契约补齐：`starter`、`unlockAtRuns`（0/0/0/1/2/3/4/5）、`rarity`、`ruleShort`、`risk`、`openHint`、`hudShort`、`recall`、`icon`；现有 `codex` 由 `installCodex()` 自动挂入 `MAPS/MAP_ORDER`。
- 存档 `nuchaogufan_contracts_v1`：每个契约增加 `picked`；顶层增加 `drafts[]`（最近 20 次，含 offered/picked/skipped/seconds/reason/shipId/biome/win/at）；旧 v1 缺字段自动补 0/空数组。
- `Contracts.resetRun()`：首局从 `store.runs` 过滤候选池（首局恰 3 张入门），`_rng` 确定性抽 3 张；`plans=[]` 不再定时弹卡；非标准模式（双人/联机/海王试炼/每日/终章 2 层+）不弹不写。
- 新增 `updateDraft/pickDraft/skipDraft/onDraftTap/_layoutDraft/renderDraft`：8 秒倒计时、点卡即签、点「不签 · 直接出海」、卡外点击吞掉、超时 `reason:'timeout'` 不扣东西。
- 新增效果钩子与状态：`_applyContract`、`_applySacrifice(atStart)`（开局无补给改记 `_supplyDebt=1`，不叠扣 10% 船体）、`_updateLeakTide`、`_spawnLootChests/_updateLoot/_openLootChest/_spawnLootAmbush`、`mapItemKind`、`hudBadge`、`passiveSlots`、`evoPassiveNeed`、`runParam`、`onKillEvent/onEliteKill/eliteDropChance`、`renderWorld`。
- `onFinishRun/summary`：按契约结算加成；`summary` 增加 `recall`、`draft`、各契约计数；`resultCard` 始终可回述；`drawMapStamp` 改 `已遇 N/8`；`_recordStoreFinish` 仅标准单人（`!g._b1 && !g.online && players.length===1`）递增 `store.runs` 与写 `history/drafts.win`。
- `ContractGame`：`startOnline` 守卫不弹契约；`hudExtra` 注入 `contract`/`stormAt`；`update/render/input` 接三选一面板；`_resultStats` 注入 `s.contract`。

### 1.2 `js/config.js` 契约数值段（最终值，可调）
```js
contracts: {
  draftSeconds: 8,
  heavyTide: { spawn:1.28, cap:1.15, speed:1.10, dmg:1.12, relicMul:1.35 },
  calmSea: { spawn:0.65, cap:0.75, speed:0.85, dmg:0.85, weaponRate:0, interval:12, relicStep:4, winMul:1.50 },
  sacrifice: { hullCut:0.25, noItemCut:0.10, evolve:'broadside', supplyDebt:1 },
  leakTide: { regen:0, hullPatchHeal:0, repairHeal:0, raftHeal:0,
    dmgPer10:0.018, dmgMax:0.18, speedPer10:0.008, speedMax:0.08,
    itemSwap:{ repair:'powder', raft:'sail' }, itemSwapPool:['powder','sail','tar','ghost'] },
  bountyTide: { eliteWeight:2.6, normalWeight:0.70, normalXpMul:0.65, eliteXpMul:1.75, eliteRelic:3, eliteDropChance:0.65 },
  lootTide: { extraChests:3, warnTime:1.6, guardMin:2, guardMax:4, relicPerChest:2, maxCounted:6 },
  ripenTide: { passiveSlotDelta:-1, minPassives:1, passiveNeed:0 },
  squallTide: { stormAt:135, stormRadius:350, stormOffset:220, stormDps:8, insideKillScore:2, insideRelicMul:1.20 },
}
```
- 现有 `surge.threshold` 最终保持 **9**（实验 10 的数据与风险见 §6）。

## 2. 8 契约决策变化与最终数值

| 契约 | 决策点 1 | 决策点 2 | 最终数值（`CONFIG.contracts`） |
|---|---|---|---|
| `heavyTide` 重潮 | 升级保底高质卡：拿武器/进化线还是修理稳血 | 敌群变密下的绕圈/抢资源路线 | spawn 1.28 / cap 1.15 / speed 1.10 / dmg 1.12 / relicMul 1.35 |
| `calmSea` 静海 | 主动武器停火，改拿被动/改造/道具；主动卡权重×0.15 | 撑时长换遗物 vs 冒险开箱 | spawn 0.65 / cap 0.75 / speed 0.85 / dmg 0.85 / interval 12s / relicStep 4 / winMul 1.5 |
| `sacrifice` 献祭 | 立刻舷炮进化「连环炮阵」，后续押炮击流 | 船体 -25%；无补给转首件补给折损 | hullCut 0.25 / noItemCut 0.10（仅局中）/ supplyDebt 1（开局） |
| `leakTide` 残船 | 自修/修补/修理/救生筏/回血改装失效；道具池修船→控场/输出 | 残血增伤增速，卡血线还是保血 | 每缺 10% 血：伤害 +1.8%（封顶 18%）、航速 +0.8%（封顶 8%）；修理→火药、救生筏→顺风旗 |
| `bountyTide` 悬赏 | 找精英还是绕开；普通鱼经验×0.65 且不计遗物 | 单体/破甲构筑优先，精英经验×1.75、掉落概率 65% | 精英权重×2.6 / 普通×0.70；精英结算 3 遗物/只 |
| `lootTide` 贪潮 | 绕路开箱 vs 走安全线/撤离 | 开箱前清场留控 vs 开完就跑 | 3 个独立货箱 / 预警 1.6s / 伏兵 2–4 条 / 每箱 +2 遗物（计入上限 6） |
| `ripenTide` 速成 | 进化只卡武器等级，免配套被动 | 被动槽 3→2（最低 1），放弃被动还是留保命被动 | passiveSlotDelta -1 / minPassives 1 / passiveNeed 0；分支仍成对二选一 |
| `squallTide` 赶潮 | 风暴提前并缩圈，早进圈还是贪外围 | 圈内击杀 +2 分、结算遗物×1.20；位移/控场 vs 纯输出 | stormAt 135s / radius 350 / offset 220 / dps 8 / insideRelicMul 1.2 |

## 3. 新增字段清单

- `CONTRACTS[id]` 新字段：`starter`、`unlockAtRuns`、`rarity`、`ruleShort`、`risk`、`openHint`、`hudShort`、`recall`、`icon`；原有 `id/name/short/tag/color/rule/cost/benefit/refuse/offerAt/chance/codex/effect` 全部保留。
- `CONFIG.contracts`：`draftSeconds` + 8 张契约数值（见 §1.2）。
- 存档 `nuchaogufan_contracts_v1`：`contract[id].picked`、`drafts[]`；`last` 增加 `picked/skipped`；仍 `v=1`，只增不删。
- 运行态 `Contracts.snapshot()` 新增：`activeDraft`、`draft{offered,picked,skipped,seconds,elapsed,reason,unlockedAtStart}`、`bountyKills`、`lootOpened`、`squallKills`、`lootChests`。
- 结算 `summary()` 新增：`recall`、`draft`、`bonus.bountyKills/lootOpened/squallKills`；`resultCard()` 在超时不签时也返回回述。

## 4. 验收对照

| 验收项 | 结果 | 证据 |
|---|---|---|
| 8/8 可实现可读、每张 ≥2 决策 | PASS | `docs/review/p21/04code/capture-summary.json`；`shots/panel-01..05` 覆盖 8/8；`tools/regress/run.py::test_p21_04_contracts` 30/0 |
| 开局三选一：首局 3 入门 / 1–5 局解锁 / 一局 1 张 / ≤10 秒 / 超时不扣 | PASS | 8 秒倒计时、`timeout`、解锁池实测、旧 35/55/70 弹卡已取消 |
| HUD/结算可读当前契约 | PASS | `shots/hud-<8 张>.png`；`shots/result-sacrifice.png`、`shots/result-lootTide.png` |
| 10 局至少 4 张被实选 | PASS（7 张） | 实选：heavyTide / calmSea / sacrifice / leakTide / ripenTide / lootTide / squallTide；`capture-summary.json.tenRuns` |
| 5 船 / 进化分支 / 改造 / 海王试炼 / 双人 / 旧存档 | PASS | `p21_04` 30 项；`shots/compat-coop.png`、`shots/compat-bossrush.png` |
| 三视口卡面规范 | 0 违规 | 960x540、390x844、1280x800、320x568 均 `violations=[]`（320 窄屏风险行去掉「风险 · 」前缀） |
| 门禁 build-gate / check:text / check:pack | PASS | `gate-build-gate.txt`（127 文件）、`gate-check-text.txt`（33/0）、`gate-check-pack.txt`（224 文件 3.77MB ≤4MB） |
| `p18_gate` | PASS 22 / FAIL 0 / BLOCKED 0 | `gate-p18-gate.txt` |
| `test:regress` 完整 | PASS 767 / FAIL 0 | `gate-regress-full.txt`（含 `p21_04` 30/0，20 局 + Monkey + 连续 10 局） |
| 648 复跑（≥324 双臂） | 已跑完整 648 | 最终树 90.1/63.0/27.1pp/65.02s，0 错误；阈值 10 实验见 §6 |

## 5. 证据目录 `docs/review/p21/04code/`

- 面板：`shots/panel-01-heavyTide-calmSea-leakTide.png`、`panel-02-calmSea-sacrifice-bountyTide.png`、`panel-03-heavyTide-sacrifice-squallTide.png`、`panel-04-calmSea-leakTide-ripenTide.png`、`panel-05-calmSea-sacrifice-lootTide.png`（5 张覆盖 8/8）
- 视口：`shots/panel-390x844.png`、`panel-1280x800.png`、`panel-320x568.png`
- HUD：`shots/hud-{heavyTide,calmSea,sacrifice,leakTide,bountyTide,lootTide,ripenTide,squallTide}.png`
- 结算：`shots/result-sacrifice.png`（船体 116→87）、`shots/result-lootTide.png`（开了 1 只箱）
- 兼容：`shots/compat-coop.png`、`shots/compat-bossrush.png`；`capture-summary.json.compat`
- 10 局实选：`capture-summary.json.tenRuns`
- 门禁：`gate-build-gate.txt`、`gate-check-text.txt`、`gate-check-pack.txt`、`gate-p18-gate.txt`、`gate-regress-full.txt`
- 648：`results-648.json`、`summary-648.json`、`648-final-run.log`、`648-threshold10-summary.json`、`648-threshold10-run.log`、`648-compare.md`
- 采集脚本：`tools/capture_contracts.py`

## 6. 潮涌阈值 9→10（按纪律先报，未自行拍板）

- 任务书 v1.1 要求 10 杀，`js/config.js` 基线为 9。实验仅改 `CONFIG.surge.threshold: 9→10` 后跑满 648（`648-threshold10-summary.json`）：
  - **items 86.4%（280/324）**：低于 CAL 校准区间 89–93%，相对 CAL 90.1% 为 −3.7pp；
  - **noitems 58.6%（190/324）**：低于 59–63%，相对 CAL 63.0% 为 −4.4pp；
  - 依赖差 27.8pp（≤30 通过）、首进化中位 65.02 / 65.02s（≤80 通过）、错误 0；
  - noitems 流派极差扩大到 19.7pp。
- 因会打破 CAL 刚校准的 items/noitems 两项窗口，按任务纪律**没有自行补偿其他数值、也没有擅自把 10 留在最终树**；当前分支 `surge.threshold` 保持 9。对照本分支阈值 9 的完整 648 与 CAL 逐项一致（`648-compare.md`）。
- 请 parent 拍板二选一：① 接受阈值 10 并按新阈值重新校准 648；② 维持阈值 9，仅调整任务书口径。

## 7. 与文档规格的差异

1. **新 5 张契约 SVG 图标未补**：`assets/**` 属视觉资产未动，`contract_<id>` 无图时由 `CardFrame` 使用名称首字 monogram 回退（截图可见「残/悬/贪/速/赶」），不影响可读与布局。
2. **`bountyTide` 的“悬赏环”**：沿用现有精英词缀环显示，未额外绘制第二套悬赏环；收益/权重/经验/补给掉落均已生效。
3. **`leakTide` 的船体改造卡面置灰**：运行期回血类改造（反震护舷/锚脉冲）已禁用回血；卡面文案未置灰（未改设计卡组件）。
4. **`calmSea` 主动武器卡处理**：采用三选一权重压低（×0.15）而非彻底过滤/替换，避免死卡同时保留少量构筑自由度；被动/修理卡不被压低。
5. **`lootTide` 货箱外观**：使用契约层简易木箱/金环与开箱水纹警告（`renderWorld`），未制作新美术资源。
6. **`sacrifice` 开局无补给**：按文档改记 1 件“首件补给折损”（不叠扣 10% 船体），实测 116→87；局中旧路径仍保留 `noItemCut 0.10`。
7. **旧契约 `calmSea` 计息间隔**：由旧 10s 调为文档建议区间 12s（relicStep 4 / winMul 1.5 不变），避免 0:00 起算过肥。
8. **`bountyTide` 普通鱼经验**：`_dropXp` 支持小数经验（0.65），不再被 `Math.max(1)` 吞掉；仅悬赏生效，基础局仍为整数经验。

## 8. 未做 / 已知边界

- 未改 `assets/**`（新契约图标待美术）、未改 `docs/**` 既有文件、未改 `project.config.json`、未动 3 分钟主结构与船型/进化/改造数值。
- 未新增货币、广告入口、每日刷新契约、新按钮或暂停系统。
- 真人盲测（≥3/5 换契约重开等）未做，按任务约定由父级执行。
- 648 无头驱动不 import `js/contracts.js`，因此契约本身在 648 贡献为 0；契约效果由 `p21_04` 回归（30 项）与 10 局实选证据覆盖。
- 抖音真机/模拟器重编译未验证（`--skip-sim` 按环境跳过）。

## 9. 推送记录

- 本地提交：`65bc67dc59abf4136ba1149af8807f24a313d911`（`feat(P21-04-CODE): 潮汐契约 8 张接入与开局三选一`）。
- 推送：`deliver/P21-04-CODE` 首次推送成功（`PUSH_EXIT=0`，无 403、未 force）：
  - `git push -u origin deliver/P21-04-CODE` → `* [new branch] deliver/P21-04-CODE -> deliver/P21-04-CODE`。
- `git ls-remote`（`docs/review/p21/04code/ls-remote.txt`）：
  - `65bc67dc59abf4136ba1149af8807f24a313d911 refs/heads/deliver/P21-04-CODE`
  - `28244a074c7b9d66eeaa8784973392cf43709bac refs/heads/main`（未动）
  - `18e60419d5fd2376e642ae8be492ae32bde9933f refs/heads/p20/integration`（未动）
- 凭据：仅用进程环境变量 `GH_TOKEN` + 临时 `/tmp/gitcred/askpass.sh`（Username→`x-access-token`，Password→token），推送前 `git config --unset-all credential.helper`；remote URL 未写入 token；脚本与 `/tmp/gitcred` 已删除。本报告补录提交为同一分支 fast-forward docs-only 提交。
