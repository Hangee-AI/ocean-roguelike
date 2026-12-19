# P21-01 升级/卡池 3.0 + P21-08 连杀潮涌与手感包 · 交付报告（v1.1 §0.1 修订版）

- 仓库：`Hangee-AI/ocean-roguelike`
- 基线：`p20-rc2`（tag → 提交 `5747608`）
- 交付分支：`deliver/P21-01`
- 依据：《怒潮孤帆_P21 可玩性总攻任务书》v1.1 §0.1（用户 2026-12-19 实机反馈，优先级最高）覆盖冲突条款；其余按 §1.1–1.5、§4 的 P21-01 / P21-08。
- 写入边界：只改 `js/**`、`tools/regress/run.py`（把旧「双选」断言同步为单选口径 + 卡池隔离测试跳过奇遇排期，断言总数保持 650）与本任务报告/证据；未改 `project.config.json`、路由、存档 key、`assets/**`、既有 `docs/**`。
- 说明：5 人盲测与「升级有没有意义 / 想不想再玩 / 潮涌更爽」等主观项**未编造**，按任务书归 P21-16、由用户组织；本报告只给内部可复现证据与截图/录屏。

---

## 0. v1.1 §0.1 逐条落实（最高优先级）

| v1.1 要求 | 本单落实 | 内部证据 |
|---|---|---|
| P21-01：每次升级**只选 1 张**；禁止双选/选两张/两张一起发；删掉同一等级选两次流程 | `picksPerLevel 2→1`；开局补给/自然升级/保底/奇遇全部 `picks=1`（`picksRequired=picksLeft=1`）；Boss Rush 开战整备 `openPicks 2→1`；`levelup` 点击 1 张立即收口；连开面板下一面板 `gate ≥ 0.42s` 防 0.4s 双面板 | `p21_probe`「单选流程」「连开面板」「连续升级10次」；`regress` levelup/c4 全绿；3 局日志 `picks==panels==10`，`onePickViolations=0` |
| 界面上不存在「双选」 | 删除 `levelup` 的「双选 n/2」分支；菜单/新手/图鉴/海图/BossRush 文案改「升级三选一 / 单选 1 张」；全仓库 `js/` 已无「双选」字样；探针用 `CanvasRenderingContext2D.fillText` 实测 4 视口渲染文本均不含「双选」且含「单选」 | `p21_probe` 4 视口「界面不存在『双选』字样」；`grep -rn 双选 js/` 为空 |
| 每局 1–2 次「奇遇」**替换该次升级卡** | 新增 `js/encounters.js` + `_maybeOpenEncounter`：成长第 3 次必出、第 7 次 60% 再出（1:20 保底优先时顺延），每局 1–2 次、不每次升级都出；奇遇面板 `kind='encounter'`、无重抽、只拿 1 个 | 3 局日志每局 **2 次奇遇**，均为 10 次成长选择中的第 3/7 次；`p21_probe` 9 次成长实测 1–2 次奇遇；3/3 局有奇遇（≥2/3 验收） |
| 第 1 次升级固定给**卡牌教学** | 成长第 1/2 个面板不出奇遇；抬头/提示固定「卡牌教学 · 三选一 / 三张牌动词不同，只拿 1 张」；3 局第一面板均为 `opening_supply` + `title='卡牌教学 · 三选一'` | 3 局 `firstPanel` 日志；`p21_probe`「v1.1 第 1 次升级固定卡牌教学」 |
| 奇遇给 2–3 个**后果不同**的选择（风险/代价/未知/资源），不是再发两张牌、不是纯数值 | 4 个奇遇共 10 个后果：撬开暗格[风险：得道具+6 鱼围船]、拆铜板[代价：回 25%+本局潮涌上限 -1]、记下位置[资源：免费重抽 +1+回 10%]、敲钟聚鱼[未知：刷 12 鱼]、拆钟带走[资源：本局潮涌阈值 -2]、劈开酒桶[未知：50% 道具/50% 掉 15% 血+追鱼]、点火烧桶[风险：清船周普通鱼+招 1 精英]、推回海里[资源：回 12%+护免 1.5s]、循声深入[未知：50% 道具/50% 掉 15% 血]、守灯不动[资源：护免 2s+免费重抽 +1] | `p21_probe`「奇遇给 2–3 个后果不同的选择」「10 条奇遇后果 effect 均真实改变玩法状态」 |
| 验收：每局确实 8–10 次成长选择、每次只拿 1 张 | 3 局完整通关均 **10 次成长选择 / 10 次单选**（含 6s 开局补给、2 次奇遇、1 次 1:20 保底；奇遇替换其中 2 次升级），无面板重复、无坏动词面板 | `evidence/runs/summary.json` |
| 验收：连续 3 局至少 2 局有奇遇 | 3 局均有奇遇（每局 2 次）→ 3/3 ≥ 2/3 | `evidence/runs/summary.json`；`p21_probe`「连续 3 局至少 2 局出现奇遇」 |
| P21-08：打击反馈升为 P0；每种武器命中至少 2 种（闪白/火花/伤害数字/击退/短促音效） | 15/15 武器实测命中同时具备 **6/6**：受击闪白 `hitFlash` + 白剪影、`vfx.hit` 火花、HUD 伤害数字、击退、`sound.play('hit')`、命中事件 | `p21_probe`「15/15 武器命中 ≥2 种反馈」（summary 每把 6/6） |
| 击杀有明确爆点与连杀提示 | 每次完整击杀 `vfx.hitSpark` 白芯爆点+碎屑；HUD 击杀流/连杀徽章/潮涌计量，8 杀测试实测 sparks=4（同帧 4 帧完整版+轻量）combo=8 | `p21_probe`「击杀有明确爆点与连杀提示」 |
| Boss 有受击条 | `_updateBossHurt` 记录 `hpLag`（0.32s 衰减）与 `hurtK`（0.3s）；Boss 分段血条先画骨白拖尾再被主色追上 + 受击白框 | `p21_probe`「Boss 受击条」；`p21_08_boss_hurt_960x540.png` / `rec_p21_08_boss_hurt.png` |
| 重击约 30–60ms 停顿，总时长受控、不叠加成卡顿 | `FEEL.hit`：mid 32ms、heavy 45ms、killExtra 8ms、critExtra 6ms、`maxStop=0.06`、`caps.hitstop=0.06`；`_applyHitstop` 用 `max` 不累加，保留轻击冷却 280ms；实测重击 59ms、连续两次 0.06s 调用仍为 60ms（不叠加） | `p21_probe`「重击顿帧 30–60ms 且不叠加」 |
| 进化/转阶段有慢动作与强音 | 进化沿用 `slowmo 0.26/0.5` + 强音；Boss `_bossPhase` 加 0.16s 慢动作 + 0.06s 顿帧（减动效档取消）；强音沿用 `bossPhase_*` / `bossRage` | `p21_probe`「进化慢动作 / Boss 转阶段慢动作」 |
| 性能以 P21-17 门槛为准（1280×720 p95 ≤20ms、p99 ≤33ms），不能把卡顿加回来 | 新增逐帧代码全部轻量：`_updateSurge` 240 次 p95=0ms/p99=0.1ms；HUD 潮涌计量 120 次 p95=0.1ms/p99=0.2ms；边缘反馈 p95=0.1ms/p99=0.1ms（1280×720）；无新增全屏层/逐帧粒子；潮涌浪冠 ≤2 圆环+12 泡沫（低端 1 环+4 泡沫），击杀爆点走既有粒子池与同帧 >4 杀轻量 | `p21_probe.json > perf_micro`。P21-17 是最终真机门槛 owner；本环境为 headless SwiftShader（P20-10 同口径 1280×720 p95≈859ms），无法直接代表真机 20/33ms，本单以此为增量回归依据 |
| 整体视觉回 P18/P19 暗黑电影感，HUD 与潮涌反馈配色跟暗黑基调，不要米白纸卡 | `CardFrame` 新增 `dark` 模式：升级/奇遇卡改深墨 InkCard（墨青底+黄铜/朱砂细边+骨白字），不再米白纸卡；HUD 标签 `_paperTag` 全部改深墨底+黄铜边+骨白字（状态徽章/增益条/大招标签/Boss 条/击杀流/横幅/等级/构筑徽章/撤离提示）；`actions.js` 操作键状态签改深墨；潮涌计量与「潮涌！」小签改深墨；构筑徽章 `_chip` 改深墨底；等级 `暂停` 签改深墨 | 4 视口截图：`p21_01_upgrade_*.png`、`p21_01_encounter_*.png`、`p21_08_surge_*.png`、`rec_p21_08_surge_after.png`；录屏 `p21_01_upgrade_flow.webm`、`p21_08_surge_feel.webm` |

---

## 1. P21-01 设计文档（升级/卡池 3.0 + 奇遇）

### 1.1 一局 8–10 次成长选择、单选

- `CONFIG.progression.picksPerLevel: 2 → 1`；每级 1 张；6 秒开局补给 1 张；`levelup` 单选后立即关闭；删除同等级选两次流程。
- 8–10 pacing：`levelXpMul[0..8]` 首升级节奏不动，只把 `Lv10→11` 设为 `3.0x`；40 局抽样（4 流派×10 种子、有道具）通关局 9/10 面板分布 **29/29 落在 9–10 面板**（无 11 面板）。3 局正式日志均 **10 次成长选择**（6s 开局补给 + 自然升级 + 2 次奇遇替换 + 1 次 1:20 保底），每面板单选 1 张。
- **0.4s 双面板防护**：连开时下一面板 `gate≥0.42s` 才可点；3 局日志每面板 1 张、`picks==panels`、无同帧双开；`regress` 验证面板暂停期间世界时间/倒计时不动。
- Boss Rush 开战整备 `openPicks 2→1`，全模式不再出现「双选」。

### 1.2 卡牌教学 + 奇遇（每局 1–2 次替换升级卡）

- **第 1 次升级固定卡牌教学**：成长第 1/2 面板不出奇遇；`title='卡牌教学 · 三选一'`、`hint='三张牌动词不同，只拿 1 张'`（开局补给提示注明「开局补给 · 卡牌教学」）。
- **奇遇排期**：成长第 3 次必出，第 7 次 60% 再出（`seq===3` / `seq===7 && lrand()<0.6`），1:20 保底优先时顺延到下一面板；每局 1–2 次、绝不每次升级都出。
- **奇遇选项**（`js/encounters.js`，4 个奇遇共 10 个后果，标签=风险/代价/未知/资源，2–3 个选择，只拿 1 个，无重抽）：

| 奇遇 | 选项（标签/动词/后果） |
|---|---|
| 沉船暗格 | 撬开暗格（风险/赌：得 1 道具+6 鱼围船）；拆铜板（代价/修：回 25% 但本局潮涌上限 -1）；记下位置（资源/记：免费重抽 +1+回 10%） |
| 潮钟浮标 | 敲钟聚鱼（未知/引：12 鱼绕船现身）；拆钟带走（资源/取：本局潮涌阈值 -2） |
| 漂来酒桶 | 劈开酒桶（未知/赌：50% 道具 / 50% 船体 -15%+3 追鱼）；点火烧桶（风险/烧：清船周普通鱼但招 1 精英）；推回海里（资源/稳：回 12%+护免 1.5s） |
| 海雾低语 | 循声深入（未知/探：50% 道具 / 50% 船体 -15%）；守灯不动（资源/守：护免 2s+免费重抽 +1） |

- 10 条 `effect` 均在 `game._applyEncounter` 有真实状态变更（道具/刷鱼/精英/回血/护免/免费重抽/潮涌阈值/上限），非纯数值；`p21_probe` 逐条验证 changed=true。

### 1.3 取消自动保送配对 + 1:20 一次保底

- 删除：`focusSet` 流派倾向加权、`buildAdvancing` 缺件 ×8/×12、分支进化强制成对入面板、`_isEvoMissingPassive` 被动槽绕过；进化卡权重 24/7 → 8/5，条件自然满足且 ≥45s 才进入普通权重抽样。
- 1:20 一次保底（`_updateEvoPity`/`_pityEvoChoices`）：`time≥80s`、等级≥4、仍未进化 → 下一个面板把**已持有武器**的进化线各给 1 张（最多 3 张，条件豁免，卡面「1:20 保底 · 自选一次」），玩家自己选；`_evoPityUsed` 保证只一次；已进化不触发。

### 1.4 动词卡池 / 一句话规则 / 去重 / 上限 / 流派与站位

- `js/cards3.js`：`VERBS` + `cardRule(id,nextLv)` 一句话动词开头规则（带真实下一级数值，≤2 行）；抽样 `_sampleOffer` 对同动词降权 + `_ensureVerbDiversity` 硬兜底 → 每次三选 ≥2 个不同动词（日志实测每面板 3 个）；卡面规范 4 视口 0 违规（名称≤6/规则≤2行/进化1行）。
- 去重：同面板按 id+卡面严格去重；`_pickChoice` 提交本面板三张牌的面（含未选两张）到 `_seenFaces`，后续面板池子够时不再发同面卡；3 局日志 `dupInPanel=0 / dupIds=0 / crossPanelDup=0`。
- 上限：武器 maxLevel 5、被动 maxLevel 3、抢修 `repairCap=3`/局；规则全部动词化（抢修 30%/20%/10% 文字已修正与结算一致）。
- **3 流派**：`PILLARS` = 侧舷炮击 / 撞角冲撞 / 区域·召唤控制；**15 把武器**均有 ≥1 张改变站位的配合牌（`POSITION_PARTNERS`，probe 与 config 对齐校验）。
- 进化卡规则也改为动词开头短句（如「贴舷齐射 5 连发，炮弹引燃油污」）；修复了 P18 新武器曝光守卫替换卡后丢失 `verb/rule` 的问题，并增加「替换后仍保持 ≥2 动词」。

### 1.5 视觉（§0.1 暗黑电影感）

- `js/design/card.js` 新增 `CARD_KIND.encounter` 与 `CardFrame(opts.dark)`：深墨 `InkCard` 底 + 墨青/潮青层次 + 黄铜/朱砂稀有度边 + 骨白/暗骨文字；dark 模式不走 P20 米白纸卡图集框（避免粗金底条/纸框盖掉深墨），改用矢量黄铜细边；升级/奇遇面板统一 `dark:true`；`暂停` 小签改深墨。
- `js/hud.js` / `js/actions.js`：`_paperTag` 改深墨底+黄铜边+左侧色条，全部文字调用改骨白/高亮；状态徽章、增益条、大招签、Boss 血条标题、击杀流、Banner、等级/构筑/撤离签、操作键状态签、构筑徽章 `_chip` 全部去米白；潮涌计量与「潮涌！」小签同为深墨。

---

## 2. P21-01 实现清单

| 文件 | 改动 |
|---|---|
| `js/cards3.js`（新增） | `PILLARS`/`POSITION_PARTNERS`/`VERBS`/`cardVerb`/`cardRule`/`card3Signature`；修复抢修卡百分比（30/20/10） |
| `js/encounters.js`（新增） | 4 奇遇 10 后果数据 + `buildEncounterChoices`（kind='encounter'） |
| `js/config.js` | `picksPerLevel 2→1`、`repairCap=3`、`levelXpMul[9]=3.0`、`evolution.cardWeight 24→8 / after 7→5`、`pityAt=80`、新增 `CONFIG.surge`、`caps.hitstop 0.11→0.06` |
| `js/game.js` | 单选/开局 1 张/连开 gate 0.42；`_sampleOffer`+`_ensureVerbDiversity`；`_seenFaces` 去重；`_pityEvoChoices`+`_updateEvoPity`；**v1.1 `_maybeOpenEncounter`/`_pickEncounter`/`_applyEncounter`/`_spawnEncounterFish`/`_grantEncounterItem`、成长序与卡牌教学**；去 `focusSet`/`buildAdvancing`/成对/`_isEvoMissingPassive`；潮涌状态机、清场、Boss 受击、转阶段慢动作、`hudExtra` surge/boss hurt |
| `js/levelup.js` | 规则优先 `ch.rule`；奇遇 kind/提示/`hideReroll`/无重抽；`pickTag` 去「双选」；P18 新武器替换补 `verb/rule` 且保留动词多样性；`dark:true` 卡面；暂停签深墨 |
| `js/design/card.js` | `CARD_KIND.encounter`；`CardFrame` dark 主题（深墨底/文字/边/页脚/选中/禁用/按压；dark 跳过 P20 纸卡图集框） |
| `js/hud.js` `js/actions.js` | `_renderSurge`/`_renderSurgeEdge`、Boss `hpLag/hurtK` 受击条、去 `clearFx` 全屏暗角；HUD 全面去米白改深墨；`_chip` 深墨；操作键状态签深墨 |
| `js/cannon.js` | 潮涌射速 ×0.72、穿透 +1（穿身继续飞）、炮口潮涌水线/放大焰 |
| `js/vfx.js` `js/fish.js` `js/audio.js` `js/content.js` | `surgeStart` 浪冠；fire surge 泡沫；击杀 `hitSpark`；敌鱼统一受击白剪影+贴图白闪；`surgeStart/surgeEnd` 状态音；重击顿帧 45ms/上限 60ms；`FEEL.combo.window 2.8` |
| `js/menu.js` `js/onboarding.js` `js/worldmap.js` `js/codexdata.js` `js/trials.js` | 「升级双选」→「三选一/单选 1 张」；BossRush `openPicks 1` |
| `tools/regress/run.py` | 旧双选断言改单选口径（断言数不变）；补位/可达性 120 次抽样测试设 `_growthSeq=90` 隔离奇遇排期（仍测卡池本身） |

---

## 3. P21-01 内部验收证据

### 3.1 3 局完整日志（真实 `js/game.js` 30Hz 驱动，180s 通关）

原始：`docs/review/p21/01/evidence/runs/run_{1,2,3}.json`、`summary.json`；工具：`docs/review/p21/01/tools/p21_probe.py --only logs`。

| 局 | 种子/流派 | 结果 | 时长 | 等级 | 成长选择(单选) | 奇遇（次/时间/标题/标签） | 首面板教学 | 首进化 | 潮涌次数(时间) | 重复牌 | 坏动词 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | sim1 / gunner | 胜 | 180.02s | 10 | **10** | 2：47.35s 漂来酒桶[未知/风险/资源]；126.94s 沉船暗格[风险/代价/资源] | `卡牌教学 · 三选一` | 80.02s | 3（14.34/30.18/50.55） | 0 | 0 |
| 2 | sim3 / gunner | 胜 | 180.02s | 10 | **10** | 2：51.42s 潮钟浮标[未知/资源]；107.77s 沉船暗格[风险/代价/资源] | `卡牌教学 · 三选一` | 80.02s | 3（15.51/53.02/82.12） | 0 | 0 |
| 3 | sim2 / control | 胜 | 180.02s | 10 | **10** | 2：42.45s 潮钟浮标[未知/资源]；126.11s 沉船暗格[风险/代价/资源] | `卡牌教学 · 三选一` | 80.02s | 3（15.01/30.45/49.35） | 0 | 0 |

- 每局 10 次成长选择均单选 1 张；奇遇替换其中 2 次升级（第 3、第 7 次成长）；第 1 面板固定卡牌教学；3/3 局有奇遇（≥2/3）；`crossPanelDup=0`、`badVerbOffers=0`、1:20 保底每局仅 1 次（无重复保底/自动配对）。
- 截图：`p21_01_upgrade_{1280x720,960x540,390x844,320x568}.png`、`p21_01_encounter_{...}.png`；录屏：`evidence/p21_01_upgrade_flow.webm`（含卡牌教学升级→单选盖章→奇遇出现→选后果）。
- **5 名玩家对比记录**：**BLOCKED（外部）** —— 由 P21-16 由用户组织，不编造；内部证据如上。

---

## 4. P21-08 设计文档：打击反馈 P0 + 连杀潮涌

### 4.1 潮涌规则（`CONFIG.surge`，无新按钮）

- 2.8s 窗口连杀累积（Elite +2），开局 8s 后起算；首次阈值 10，第 2/3 次 22/34（奇遇「拆钟拿走」可 -2）；达阈值自动进入 **3.8s** 潮涌；每局上限 3 次；结束 3s 退潮冷却。
- 收益：舷炮装填 ×0.72（射速 +39%）、穿透 +1、航速 +12%、触发瞬间 150px 清场水波（普通鱼 52 伤+26 推；Elite 35% 伤不推；Boss 不受影响、无眩晕/硬控）；形成「主动冲进鱼群」而非挂机收益。
- 反馈：HUD 10 格计量条（累积/激活倒计时/退潮读秒/×n/3）深墨风格；触发小签「潮涌！」；四边渐隐带+贴边潮线；海面 `waveTarget≥1.62` 抬浪；炮口硝烟/贴浪水线/泡沫；`surgeStart/surgeEnd` 状态音；低端降级（`vfx quality=0`/`effectsLevel=low`）仍保留计量与边缘。
- 日志实测每局潮涌 3 次，落在 14–82s，uptime ≈ 6.4%，不是全程常驻。

### 4.2 打击反馈（P0）

- **逐武器反馈**：15/15 武器命中实测 6/6 种反馈（受击白闪 `hitFlash`+白剪影 / `vfx.hit` 火花 / HUD 伤害数字 / 击退 / 短促 `hit` 音 / 命中事件）；见 `p21_probe.json` 的 `summary`。
- **击杀爆点与连杀**：每次完整击杀 `hitSpark` 白芯爆点+碎屑（同帧 >4 轻量，低端 1 粒）；HUD 击杀流深墨签 + 连杀/潮涌计量；8 杀实测 sparks=4、combo=8。
- **重击停顿**：mid 32ms / heavy 45ms + kill 8ms + crit 6ms，硬上限 60ms；不累加（实测连续 2 次调用仍 60ms）；轻击冷却 280ms。
- **受击闪白**：所有敌鱼统一叠白剪影（60ms 衰减），贴图鱼闪白改纯白；玩家船保留受击红闪。
- **Boss 受击条**：`hpLag` 骨白拖尾（0.32s 衰减）+ `hurtK` 白框（0.3s）；不改 Boss 数值/阶段/预警。
- **进化/转阶段**：进化 `slowmo 0.26/0.5`+强音；Boss `_bossPhase` 0.16s 慢动作+0.06s 顿帧+强音；减动效/降震动档取消慢动作。
- **删冗余全屏圆环/噪声**：删除 8 杀全屏 `clearFx` 暗角；进化双 shock 合并为单圈 220px；潮涌/击杀反馈改贴边/贴水局部。

### 4.3 性能与低端

- 新增逐帧代码增量（1280×720，headless 实测 120–240 次）：`_updateSurge` p95 0ms / p99 0.1ms；HUD 潮涌计量 p95 0.1ms / p99 0.2ms；边缘反馈 p95 0.1ms / p99 0.1ms（`evidence/p21_probe.json > perf_micro`）。无新增逐帧分配/全屏叠层；粒子受既有池与同帧上限控制。
- P21-17 的 1280×720 p95 ≤20ms / p99 ≤33ms 为最终真机门槛（本沙箱 headless SwiftShader 同口径 P20-10 基线 p95≈859ms，不能代表真机；需 P21-17 硬件口径验收）。

---

## 5. P21-08 内部验收（`p21_probe.json`：19/19 PASS）

- 潮涌触发/增益/清场/冷却/阈值/上限/窗口超时/开局 8s 前不计/状态音；重击顿帧 30–60ms 且不叠加；进化/Boss 转阶段慢动作。
- 15/15 武器反馈 ≥2（实测 6/6）；击杀 hitSpark + combo 提示；Boss 受击条 hpLag/hurtK。
- 三视口 HUD 计量条屏内几何有效；低端降级仍保留；`perf_micro` 增量达标。
- 截图：`p21_08_meter_*.png`、`p21_08_surge_*.png`、`p21_08_surge_low_960x540.png`、`p21_08_boss_hurt_960x540.png`、`rec_p21_08_*.png`；录屏：`evidence/p21_08_surge_feel.webm`。
- 5 人主观反馈（5/5 注意到潮涌等）：**BLOCKED（P21-16 外部）**。

---

## 6. 对 648 的影响面（648 交 P21-15 统一重跑）

| 改动 | 影响 | 方向 |
|---|---|---|
| 单选 1 张/次（16→10 卡） | 构筑强度下降，进化/被动更稀 | 主因，胜率/流派分布需重定标 |
| 取消自动保送 + 进化权重 24→8 | 普通局首进化固定在 1:20 保底，二进化少 | 进化强度下降 |
| 奇遇每局 1–2 次（10 种后果） | 道具/刷鱼/回血/护免/免费重抽/潮涌阈值/上限的变化 | 方差增大、总体小幅正向；点火烧桶/撬开暗格含风险 |
| `levelXpMul[9]=3.0` | 只压 Lv10→11 | 面板 8–10 稳定，前段不变 |
| 潮涌（3 次/局 ×3.8s，射速/穿透/移速/小清场） | uptime≈6.4% | 小幅正向，无硬控/无敌 |
| 抢修上限 3；重击顿帧 45ms/上限 60ms | 回复受限；表现冻结上限下调 | 回复偏负；顿帧仅表现 |
| Boss 受击条/HUD 暗黑换色/奇遇面板 | 表现层 | 不影响结算数值 |

- 小样本 40 局（4 流派×10 种子、有道具）通关局均 9–10 面板（29 胜）；仅结构 sanity，不作为 648 结论；648 需 P21-15 在最终树跑。

---

## 7. 门禁与回归（证据 `docs/review/p21/01/evidence/gates/`）

| 门禁 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**（122 文件 / 349 import 缺失 0） | `gates/build-gate.txt` |
| `node tools/check_text_values.mjs` | **PASS 33 / 0** | `gates/check-text.txt` |
| `node server/package-check.mjs` | **PASS**（主包 220 文件 3.95MB ≤4MB；分包 92 文件 1.35MB；忽略规则 24/24） | `gates/check-pack.txt` |
| `node tools/check_single_source.mjs` | **PASS** | `gates/check-single-source.txt` |
| `python3 tools/p18_gate.py` | **PASS 22 / 0 / 0** | `gates/p18-gate.txt` |
| `python3 tools/regress/run.py` | **650 / 0 PASS**（`--quick` 最终树复跑 **521 / 0**） | `gates/regress-full.txt`、`gates/regress-quick-final.txt` |

### 7.1 Regression full 运行备注

- 最终树 `--quick`（不含 20 局/ Monkey）复跑：**521 / 0 PASS**（`gates/regress-quick-final.txt`）；`--only levelup,c4` 全绿。
- 全量（含 `[4] 20 局`、`[5] Monkey 500+ 次随机点击`、`[6] 连续 10 局`）：**通过 650 项，失败 0 项，EXIT:0**（`gates/regress-full.txt`）。本沙箱为 headless SwiftShader（单帧渲染 ~0.8s），Monkey 660 次真实鼠标事件耗时约 15+ 分钟，已以长超时跑完。
- `tools/regress/run.py` 修改仅两处口径：①旧「双选 2 张」断言改单选（条数不变：C4 开局 +2→+1 / pids [0,0,1,1]→[0,1]、补位 2→3 张、槽位满单选关面板）；②卡池隔离抽样测试（补位/可达性 120 次）设 `_growthSeq=90` 跳过奇遇排期以专测卡池本身；仍保留 650 条断言。
- 与 P19/P20 修复：`p18_gate 22/0/0`、`check:text 33/0`、`check_single_source` 全绿；未改存档 key/路由/`project.config.json`/`assets/**`。P20-04 历史探针的「保留双选」断言已被 v1.1 取代，未改其历史文件；卡面规范由 `p21_probe` 4 视口 0 违规覆盖。

---

## 8. 已知遗留 / 待 P21 后续

- 5 人盲测与主观项：BLOCKED，归 P21-16（用户组织）。
- 648 四窗口与变化度：归 P21-15 在最终树统一跑（§6 影响面）。
- P21-17 性能门槛：本单只给新增代码增量（p95≈0–0.1ms）与无新增重型逐帧负载的证据；1280×720 p95≤20ms/p99≤33ms 以 P21-17 硬件口径为准。
- 奇遇排期目前按成长序 3/7 固定（第 2 次 60% 概率），3 局日志均出 2 次；如需更强随机可调 `_maybeOpenEncounter` 的 seq 配置。
- 观察项：`_p17`/P20-04 旧探针仍按旧双选口径，不作为 P21 门禁；`p20_10_perf.py` 三视口全跑在本沙箱超时（无 GPU），性能改用 `perf_micro` 增量证据。

---

## 9. 交付物清单

- 代码：`js/cards3.js`（新）、`js/encounters.js`（新）、`js/config.js`、`js/content.js`、`js/game.js`、`js/levelup.js`、`js/cannon.js`、`js/hud.js`、`js/vfx.js`、`js/fish.js`、`js/audio.js`、`js/actions.js`、`js/design/card.js`、`js/menu.js`、`js/onboarding.js`、`js/worldmap.js`、`js/codexdata.js`、`js/trials.js`、`tools/regress/run.py`。
- 报告：`docs/handoff/REPORT_P21-01.md`。
- 工具：`docs/review/p21/01/tools/p21_probe.py`、`docs/review/p21/01/tools/p21_record.py`。
- 证据：
  - `docs/review/p21/01/evidence/p21_probe.json`（P21-01 47/47 + P21-08 19/19 + runs 17/17 + perf_micro）
  - `docs/review/p21/01/evidence/runs/run_{1,2,3}.json`、`summary.json`
  - `docs/review/p21/01/evidence/p21_01_upgrade_flow.webm`、`p21_08_surge_feel.webm`
  - `docs/review/p21/01/screenshots/`（暗黑升级卡 4 视口、奇遇卡 4 视口、潮涌计量/激活/低端、Boss 受击条、录屏关键帧）
  - `docs/review/p21/01/evidence/gates/`（build-gate / check-text / check-pack / single-source / p18-gate / regress-full）
