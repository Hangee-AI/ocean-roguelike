# P21-04 潮汐契约 8 张开局三选一 + P21 全轮文案包 · 交付报告

> **历史记录（P22-Q INT 更新）**：本报告的 5 张新契约与“8 张开局三选一”未接入游戏，已在 P22-Q INT 删除；实装口径为 3 张，见 `docs/叙事/P21-04-潮汐契约.md`。

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 分支：`deliver/P21-04`（基于 tag `p20-rc2` / `p20/integration` @ `5747608`）
- 内容/文案提交 SHA：**`ad9feaa913c467918b42fe18978727ac00f58164`**（`docs(P21-04)`；本报告为后续 docs-only 提交）
- 报告路径：`docs/handoff/REPORT_P21-04.md`
- 共享文件：**未改 `js/**`、未改 `docs/剧情线.md`、未改 `js/config.js` 平衡数值、未改其他 P21 卡文件**；只新增本任务文档与证据。
- 改动文件：
  - `docs/叙事/P21-04-潮汐契约.md`（8 契约规则/文案/图标需求/兼容矩阵/验收记录点/接线说明）
  - `docs/handoff/P21-COPY-BANK.md`（P21-02/03/04/05/06/07/09/10 全轮文案，按卡号分节）
  - `docs/review/p21/04/`（走查记录 `CONTRACT-WALKTHROUGH.md`、3 张静态走查截图、3 份 HTML 源稿、`copy-check.txt/json`、校验脚本 `tools/validate_copy.py`、盲测记录模板 `blind-test-record-template.csv`）
- 证据：`docs/review/p21/04/copy-check.txt`（**PASS 339/339**）、`docs/review/p21/04/copy-check.json`、3 张走查截图；另跑 `node tools/check_text_values.mjs` **PASS 33/0**、`node tools/build-gate.mjs --skip-sim` **PASS**。

---

## 0. 一句话结论

在现有 `js/contracts.js` 的 3 契约（`heavyTide` / `calmSea` / `sacrifice`）上扩到 **8 张**，定为开局 **8 秒三选一**（首局 3 张入门契约、其余 5 张按完成局数逐张解锁，一局只签 1 张），每张给到名字/规则/风险/2 个以上决策点/建议数值区间/图标意象/开局提示/结算回述与兼容口径；同时交付 P21-02/03/05/06/07/09/10 全部文案与建议键。**本轮按写入口约定未改 `js/**`**：8 契约的玩法生效、抽卡、存档字段、HUD/结算接线由主线按 `docs/叙事/P21-04-潮汐契约.md` §7 落地；真人盲测未做，已备记录点与模板，不编造反馈。

---

## 1. 差异化对照（与现有 3 契约、每日词条、异象、深海契约）

| 项目 | 机制核心 | 改变的决策 | 区别 |
|---|---|---|---|
| 现有 `heavyTide` 重潮 | 敌群加压换遗物/卡质 | 升级保底卡选择、绕圈路线 | 保留，不重复 |
| 现有 `calmSea` 静海 | 主动武器停火换时间遗物 | 战斗方式/构筑/节奏 | 保留，不重复 |
| 现有 `sacrifice` 献祭 | 扣船体/补给立刻舷炮进化 | 进化承诺/船体与补给管理 | 保留，不重复 |
| 新增 `leakTide` 残船 | 禁自修/修船，残血换火力航速 | 生存/道具池/残血风险线 | 静海是“不能开火”，残船仍可开火，改血线与修船；不是纯减数值 |
| 新增 `bountyTide` 悬赏 | 精英变多、杂鱼不值钱，斩精英掉遗物 | 目标/路线/单体破甲构筑 | 重潮是“全都变强”，悬赏改的是收益来源与经验结构 |
| 新增 `lootTide` 贪潮 | 多货箱、开箱招伏兵换结算 | 路线/开箱时机/伏兵准备 | 与事件“漂流宝箱”单点不同，改整局资源分布与结算 |
| 新增 `ripenTide` 速成 | 免配套被动、被动槽 -1 | 进化条件/卡牌选择/槽位 | 唯一改进化条件的契约 |
| 新增 `squallTide` 赶潮 | 风暴提前缩小、圈内更肥 | 路线/生存/构筑/BOSS 站位 | 唯一改风暴节奏的契约 |
| `js/trials.js` 每日 6 词条 | 每日固定种子 + 纯倍率 | 每日竞速 | 独立模式、不弹三选一；无重名 |
| `js/anomalies.js` 6 异象 | 每局随机环境规则 | 走位/信息/追宝 | 不重名；自动生效，非开局主动选 |
| `js/content.js` 8 类局内事件 | 停船即时取舍 | 单次事件 | 多选一事件，不改整局规则 |
| `js/contracts.js::ContractBoard` 深海契约 | 地图停船付船体换分/补给 | 单次停船 | 单次地图事件，不改整局规则 |

## 2. 8 个各自改哪两个决策（明细）

| 契约 | 决策 1（系统/参数方向） | 决策 2（系统/参数方向） |
|---|---|---|
| `heavyTide` 重潮 | 奖励/构筑：`afterChoices` 保底高质卡，决定拿新武器/进化线还是修理稳血 | 生存/路线：`tunePhase` 抬 spawn/cap/speed/dmg，决定绕圈清群还是先抢资源 |
| `calmSea` 静海 | 战斗/构筑：`weaponRate()=0` 停主动武器，改拿被动/改造/道具/船型规则 | 路线/节奏：按存活时长 +relic、撤离 ×winMul，决定绕开鱼群撑时间还是冒险开箱 |
| `sacrifice` 献祭 | 进化/构筑：立刻舷炮进化「连环炮阵」，后续押炮击流 | 船体/补给：maxHp 降 20–25%、失 1 件补给（开局无补给改扣第一波补给少 1 件），决定先花哪件 |
| `leakTide` 残船 | 生存/道具：禁 `ship.regen`、hullPatch 与 repair/raft 回血，道具池换控场/保命，决定绕战还是硬吃 | 构筑/风险：按失血比例给伤害/航速加成，决定卡残血线还是先保血、拿减伤还是全输出 |
| `bountyTide` 悬赏 | 目标/路线：精英权重 ×2–3.5、普通 ×0.6–0.8，普通不出遗物/经验降，决定找精英队还是绕开 | 构筑：单体/破甲/爆发价值升、清群降，决定堆单点还是补经验/移速贴线 |
| `lootTide` 贪潮 | 路线/时机：额外 2–4 个带锁货箱，每箱结算 +2–3 遗物（封顶计），决定绕路开箱还是走安全线 | 怪群/准备：开箱 1.2–2.0 秒预警召 2–4 条伏兵，决定先清场/留控制还是开完就跑 |
| `ripenTide` 速成 | 进化条件：所有进化只看武器等级、免配套被动，分支仍二选一，决定先冲武器等级还是补被动 | 卡牌/槽位：被动槽 3→2（外部加成后最低 1），决定放弃被动还是留一格保命，独立被动价值上升 |
| `squallTide` 赶潮 | 路线/时机：stormAt 提前到 120–150 秒、stormRadius 320–380、offset 180–260，决定早进圈还是贪外围 | 生存/奖励/构筑：圈内结算 ×1.15–1.25、stormDps 7–9，决定带位移/控场还是纯输出、BOSS 入场先站圈 |

## 3. 接线清单（文件 + 函数/字段 + 期望行为）

> 完整版见 `docs/叙事/P21-04-潮汐契约.md` §7；这里列主线必须动的最小集合。

| 文件 | 函数/字段 | 期望行为 |
|---|---|---|
| `js/contracts.js` | `CONTRACT_ORDER` / `CONTRACTS` | 扩到 8 键；新增 `starter/unlockAtRuns/rarity/ruleShort/risk/openHint/hudShort/recall/icon`；现有 3 键字段保留；`installCodex()` 自动把新 5 张挂进 `MAPS/MAP_ORDER` |
| `js/contracts.js` | `readStore` / `writeStore` | `contract[id].picked`、`drafts[]`（最近 20 次 `{offered,picked,skipped,seconds,reason,shipId,biome,win}`）；兼容旧 v1（只增字段） |
| `js/contracts.js` | `Contracts.resetRun()` / `updateDraft()` / `pickDraft()` / `skipDraft()` / `onDraftTap()` / `renderDraft()` | 开局生成候选（`unlockAtRuns <= store.runs`，取 3 张），8 秒倒计时（≤10 秒），点卡即签/点不签或超时不签且不扣任何东西；一局只签 1 张；取消 35/55/70 秒定时弹卡；`renderDraft` 复用 `CardFrame`，`lastDraftLayouts` 供命中；`CardFrame` 规范 0 违规 |
| `js/contracts.js` | `Contracts.hudBadge()` / `ContractGame.hudExtra()` | 已签返回 `{id, short, hudShort, color}`，未签/非标准局返回 `null`；HUD 用纸签 `契约 · {short}｜{hudShort}`，不压血条/小地图 |
| `js/contracts.js` | `Contracts._applyContract()` / `onFinishRun()` / `summary()` / `drawMapStamp()` | 应用各契约开局效果；结算按 effect 加成并写 `recall`；`summary().title` 改「本局未签」；海图印章 `已遇 N/8` |
| `js/contracts.js` | `_recordStoreFinish()` | 仅标准单人局（`!g._b1 && !g.online && players.length===1`）递增 `store.runs` 与 `history`；Boss Rush/每日/双人/联机不写 |
| `js/game.js` | `_resetRun` / `_updateRunTimeline` / `stormRadius` / 击杀事件 / `_chestLoot` / `_useItem` | 接 `leakTide` 禁回血与残血乘区、`lootTide` 货箱与伏兵/结算、`bountyTide` 精英权重与收益、`squallTide` 风暴参数与圈内计数、`leakTide` 道具池替换（`repair/raft` → `powder/sail/tar/ghost`） |
| `js/game.js` | `_openChoices` / `_evoCardChoices` / `_markChoices` / `_evolutionGap` | `ripenTide` 时 `needP=0`、被动槽 3→2（外部加成后最低 1）；`calmSea` 时三选一压低/替换主动武器卡；分支成对逻辑不变 |
| `js/ship.js` | `update` 中 `c.regen` 行、速度/受击出口 | `leakTide` 时 `regen=0`，按失血比例叠伤害/航速；不动全局 `CONFIG` |
| `js/hud.js` | 左侧纸签区（参考 `_renderAnomalyBadge`） | 画 `ex.contract` 纸签；避开血条/小地图/Boss 条 |
| `js/result.js` | 本局航迹/契约行 | 展示 `s.contract.recall`（与 P21-10 首局钩子不抢位） |
| `js/trials.js` / `js/longline.js` | `BOSS_RUSH.segments` / `grades`、`_b1OnEvent` / `_updateB1` / `_resultStats` | 接 P21-09 分段名、每关三选一标题/提示、S/A/B/C 评级描述（可按 `cleared` 评级） |
| `js/content.js` / `js/biomeBoss.js` / `js/hud.js` | `BIOME_BOSSES[type].phase2Line/phase2Tip/weaknessTip`、`_enrage()`、Boss 条/登场提示 | 接 P21-07 二阶段台词/提示与弱点提示；现有 `tide.line` 可留狂潮相位 |
| `js/config.js` | `weapons` / `fish.kinds` / `items` / meta | 按 P21-02/03/05/06 主线新增内容接入文案；**本轮未改** |

> 兼容守卫：开局三选一在 `g.online`、`players.length !== 1`、`g._b1`（海王试炼/每日潮汐）时不弹、不写档、不残留；`ContractBoard`（深海契约）不改。`5 船 / 3 条现有进化分支 + 4 条新分支 / 8 件船体改造` 的协同与覆盖顺序见契约文档 §4。

## 4. 全轮文案包交付对照（`docs/handoff/P21-COPY-BANK.md`）

| 卡号 | 内容 | 键位口径 |
|---|---|---|
| P21-02 | 4 条新进化分支：名字 + 卡面 + 进化瞬间名字牌 + 图鉴小传 | 建议 `evolveBroadsideBranch` / `evolveLightningBranch` / `evolveBeaconBranch` / `evolveDepthchargeBranch`，键/武器/被动已标 |
| P21-03 | 8 件船体改造：名字 + “拿了以后我要做什么”一句效果句（无 `+X%`） | 建议 `hull_ram` / `hull_sideplate` / `hull_twindder` / `hull_ballast` / `hull_sternramp` / `hull_lens` / `hull_winch` / `hull_patchsail` |
| P21-04 | 8 契约总表 + 决策点/数值区间 + 开局/界面/回述文案 | 现有 3 键与代码一致；新增 5 键 `leakTide` / `bountyTide` / `lootTide` / `ripenTide` / `squallTide` |
| P21-05 | 3 把新武器：名字 + 一句定位 + 3 条进化名 + 图鉴短传 | 建议 `waveblade`（断浪刃→裂海双刃）、`tetherbuoy`（绊索浮标→连环绊索）、`leechhook`（潮蛭钩→潮底蛭王） |
| P21-06 | 3 个新精英：名字 + 出场提示 + 应对提示 | 建议 `driftray` 拖网鳐 / `reefcrab` 礁甲蟹 / `lampjelly` 提灯水母 |
| P21-07 | 5 个 Boss 二阶段转阶段台词/提示 + 弱点提示 | 建议字段 `BIOME_BOSSES[type].phase2Line/phase2Tip/weaknessTip`，Boss 键与现有 `reef/ice/village/graveyard/trench` 一致 |
| P21-09 | 海王试炼 5 段分段名、每关三选一标题/提示、开局整备、S/A/B/C 评级描述 | 建议 `BOSS_RUSH.segments[type]` / `BOSS_RUSH.grades`，顺序沿用 `BOSS_RUSH.order` |
| P21-10 | 首局结算“已解锁 / 下一步”3 个钩子 | 建议 `result.firstRun.hook.nextSea` / `.contract` / `.bossRush`，含触发条件与不虚报口径 |

---

## 5. 验收逐条对照

| 验收项 | 状态 | 证据 / 说明 |
|---|---|---|
| 1) 8 契约在现有体系扩到 8、不另起系统 | **文本/数据规格完成，代码待主线** | `docs/叙事/P21-04-潮汐契约.md` §1/§3/§7；现有 3 键与 `js/contracts.js` 一致，新 5 键不重名；未另建系统 |
| 2) 开局三选一、首局 3 入门、其他逐步解锁 | **流程/文案/记录点完成，代码待主线** | 首局池 = 现有 3；新增 5 按完成局数 1/2/3/4/5 解锁；8 秒倒计时；UI 文案在契约文档 §2 与文案包 P21-04 |
| 3) 每契约 ≥2 个决策、不只加血加伤 | **8/8 通过（设计层）** | §2 决策表 + 契约文档 §3；`validate_copy.py` 断言 8 张各 ≥2 条决策点；无纯数值契约 |
| 4) 与 5 船、进化分支、船体改造、Boss Rush、同屏双人兼容 | **兼容矩阵完成，代码接线待主线** | 契约文档 §4；Boss Rush/双人/每日/联机统一不弹不写档；船型规则不算主动武器；速成/残船/献祭的覆盖顺序已定义 |
| 5) 界面能读懂当前契约 | **开局/HUD/结算文案完成；走查稿截图已出** | 开局三行卡 + `契约 · {short}｜{hudShort}` + 结算 `recall`；`docs/review/p21/04/contract-open-960x540.png`、`contract-open-390x844.png`、`contract-all-1280x800.png`（静态走查稿，非实机） |
| 6) 10 局至少 4 个不同契约被选；玩家能说出特殊在哪 | **记录点已设计，真人测试未做** | `store.drafts[]` / `contract[id].picked` / `snapshot().draft`；盲测模板 `blind-test-record-template.csv`（空表，不编造） |
| 7) 8/8 可实现、可读 | **8/8 可读/规格可实现** | `validate_copy.py` **PASS 339/339**：规则/风险 ≤18 字、提示 ≤14 字、HUD ≤12 字；无数字/禁用词/半角引号/emoji；8 张各有 effect 与接线点 |
| 8) 不引入新货币、不依赖广告 | **通过** | 契约效果只用既有遗物/分数/补给/船体/卡池，无新货币、无广告入口 |
| 9) 与现有模式/契约不重名不重复 | **通过（设计层）** | 新 5 名不与现有 3 契约、每日 6 词条、6 异象、8 事件、深海契约、已退役/现有进化名重名（脚本校验） |
| 10) 开局选择 ≤10 秒、不读长文 | **设计通过** | 8 秒倒计时（超时不签不扣）、每卡 3 行短文（规则 ≤18 / 风险 ≤18 / 提示 ≤14）；无长段数值说明 |
| 11) 真人盲测 ≥3/5 愿意换契约重开、≥3/5 能复述规则 | **未做** | 按任务约定由父级盲测收集；记录点与 CSV 模板已备，报告不填假数据 |
| 12) 全轮文案包（P21-02/03/05/06/07/09/10） | **已交付** | `docs/handoff/P21-COPY-BANK.md` 按卡号分节；每条给建议键；未接线内容已标明建议键 |
| 13) 提交/推送 | **本地提交完成；推送见 §6** | 见文末分支/推送记录 |

---

## 6. 分支与推送状态

- 本地分支：`deliver/P21-04`，基于 `p20-rc2` @ `5747608`，未推 `main` / 未推 `p20/integration` / 未 force push。
- 内容提交：`ad9feaa913c467918b42fe18978727ac00f58164`；本报告随后 docs 提交。
- 推送凭证：PAT 只经临时 `GIT_ASKPASS` 注入（Username → `x-access-token`，Password → token），不落盘、不进 remote URL/commit message/报告/日志；推送前 `git config --unset-all credential.helper` 并删除脚本。
- 推送结果：**已推送成功**（非 force）。
  - `git push -u origin deliver/P21-04` → `* [new branch] deliver/P21-04 -> deliver/P21-04`（`PUSH_EXIT=0`）；
  - `git ls-remote origin refs/heads/deliver/P21-04` → `52e0fc50d83cf4dfb54a4eface23c046f2b00853 refs/heads/deliver/P21-04`（与本报告提交一致）；
  - 临时 `GIT_ASKPASS` 脚本已删除，`credential.helper` 已 unset，remote URL 不含 token。
  - 本报告推送补录提交（仅改 §6）随后追加，分支 HEAD 以 `git ls-remote` 为准；内容提交仍为 `ad9feaa913c467918b42fe18978727ac00f58164`。

---

## 7. 未做到 / 边界如实说明

1. **未改 `js/**`**：8 契约在游戏里尚未生效，开局三选一、抽卡、效果钩子、存档字段、HUD/结算均需主线按契约文档 §7 接线；`docs/叙事/P21-04-潮汐契约.md` 已给到函数/字段级。
2. **未画 5 张新契约 SVG 图标**：只给图标意象、尺寸/风格标准与文件路径，待美术/主线补图；现有 3 张图标已有。
3. **走查截图是静态 HTML 走查稿，不是实机截图**：截图已明确标注“待主线接线，非实机截图”；接线后需用 `CardFrame` 实机复拍。
4. **P21-02/03/05/06/07/09 的“新内容槽位”按任务描述与现有系统推定**：任务书 v1.0 未随仓库提供，若主线 P21-02/03/05/06 实际用的武器/精英/改造 id 与建议键不同，按现有命名表对齐键即可，文案本身可沿用。
5. **真人盲测未做**：≥3/5 愿意换契约重开、≥3/5 能复述规则由父级盲测完成；本包不编造玩家反馈、不预填测试结果。
6. **未跑完整 648/regress**：本包为纯 docs 交付，未改 js；已跑 `check_text_values`（33/0）、`build-gate --skip-sim`（PASS）、`validate_copy.py`（339/339 PASS）；实机 648 与回归由主线合入后执行。
7. **不做每日刷新契约系统、不新增契约货币、不依赖广告**：与边界一致。
