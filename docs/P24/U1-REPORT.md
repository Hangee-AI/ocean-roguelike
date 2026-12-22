# 《怒潮孤帆》P24 U1 交付报告（P24-06 ~ P24-21）

> 基线：`deliver/P24-night-lamp @ 4228cd2a3768e0beb3d5348c10d802e3bc979d93` 已合入 `deliver/P24-integration`（并入前 HEAD `1074ab9`）。
> 本轮只做 P24 U1（16 项）；P25 未派、未做。本文件所有数据来自本轮真实构建与真实浏览器探针，未运行或缺失的验证在「缺口」中如实列出。

## 1. 交付摘要

- 分支：`deliver/P24-integration`；代码与实测数据提交：`e460eda8ecc1408743fb231c50800ca8eb29a1df`（`e460eda`）；本报告随后单独提交，最终分支 HEAD 以 `git log -1` 为准。
- 视觉：统一方案 B「长夜灯下」——暗海写实主视觉、竖排/大字标题、无框极简主操作、字幕式导航与留白；冷暗海色 + 少量暖灯/朱红警示。旧「青绿+金边+羊皮纸+圆角卡片」皮肤已从 UI 范围清除（`check_old_style` PASS：旧字体 0 命中、UI 范围旧色 0 命中）。
- 字体系统：标题 `LXGW WenKai`（霞鹜文楷）、正文 `MiSans`、数字/西文 `Cinzel`，均为 OFL 商用授权，许可证存于 `assets/art/licenses/`；字体子集覆盖检查 PASS（缺字 0）；`js/typography.js` 已移除 Kaiti 等系统回退。
- 交互：船坞单列手风琴（拖动/惯性/滚轮/展开购买）、图鉴 7 类大字分类 + 单列大号滚动列表 + 底部抽屉、手记锁定条目 `？？？`+解锁条件、更多面板分组折叠；4 视口实测通过。
- 主包：`4,179,212 / 4,194,304 B`（余 `15,092 B`）；分包 `assets/art` 157 文件 `5.81 MB`；新图标全部入分包。
- 门禁：`build-gate --skip-sim` PASS（133 文件）；`package-check` PASS；`check_audio_map` / `check_text_values` / `dead_audit` / `check_old_style` / `check_ui_clean` / `fonts/check_fonts` 均 PASS。

## 2. 门禁与包体实测

| 检查 | 命令 | 结果 |
|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | PASS，133 文件 |
| 包体 | `node server/package-check.mjs` | PASS，主包 4,179,212 / 4,194,304 B（余 15,092 B）；分包 157 文件 5.81 MB |
| 音频映射 | `node tools/check_audio_map.mjs` | PASS |
| 文案数值 | `node tools/check_text_values.mjs` | PASS |
| 死代码 | `node tools/dead_audit.mjs` | PASS |
| 旧风格 | `node tools/check_old_style.mjs` | PASS（UI 范围旧色 0；旧字体 0；全 js 历史色值 66 项为既有遗留，不在 UI 皮肤范围） |
| 玩家可见英文 | `node tools/check_ui_clean.mjs` | PASS（0） |
| 字体覆盖 | `node tools/fonts/check_fonts.mjs` | PASS（缺字 0） |
| 分包枚举审计 | `node tools/pack-audit.mjs` | FAIL 95 条（既有类别：`assets/art/**` 未逐项列入 `LAZY_SPRITES` 的既有口径，含 p20 atlas/ships/bosses 与 p24 cardui icons）。本轮 6 个新图标按既有方式登记于 `P24_CARDUI_SPRITES` → `ICONS`，随 `ensureIcons` 按需预热，未进主包。 |

## 3. P24-06 ~ P24-21 逐项对照

| 项 | 交付 | 实测/证据 |
|---|---|---|
| P24-06 五船规则与选择 | 5 船各一条影响决策的规则：`sail` 顺浪追射、`ram` 船首撞角/侧后受撞加重、`lantern` 灯域庇护、`ship_icebreaker` 冲刺撞开冻缓、`ship_fisher` 渔火尾迹；蓝图船可选；船坞显示解锁/可用/初始武器/特性；结算新增「船规」行 | `u1_probe.json` result：`帆船·顺浪追射 14 次`、`撞角船·船首撞角 8 次`、`灯船·灯域庇护 11 次`、`破冰号·冲刺撞开 11 次/撞沉 4`、`渔火号·余烬引燃 17 次/烧沉 5`；截图 `s_result_1280x720.png`、`s_result_390x844.png` |
| P24-07 五船×三阶美术与船坞 | 船坞按 B 重做（单列手风琴，3 阶贴图切换、锁定/解锁/特性/购买）；15 张阶段贴图现存于 `assets/art/p20/runtime/ships`（5 船×s1/s2/s3），`ship.js` 优先 `p24Ship_` 其次 `p20Ship_` | 截图 `s_shipyard_*.png`（4 视口）；`night_interact_probe.json` 覆盖选中/展开/购买。注意：`p24art.js P24_ART_SLOTS.ships` 多数仍 `pending`，当前实际走 p20 runtime 贴图，非 P24 新绘 15 阶成品（缺口见 §7） |
| P24-08 五海域环境、地标与前景 | 4 套场景素材 `assets/art/p24/bg`（ink-tide-home / lantern-cove / leviathan-night / reef-ring-moon，每套 10 文件），局内按图 style 渲染；海图/菜单 B 风格 | 截图 `s_worldmap_*.png`、`s_menu_*.png`、`u1_elite_affixes_1280x720.png`（局内地形/预警）。缺口见 §7 |
| P24-09 五 Boss 玩法与两阶段 | 5 Boss 两阶段由 `bossPhase2.js` 阶段名/招式 + 舞台特效区分；Boss 2:15–2:45 窗口、2:50 撤离；5 图通关数据见 §5 | `sim-u1.json` bossLog 窗口统计；`run_runs` 5 图通关记录；无「五王两阶段独立录屏」见 §7 |
| P24-10 五 Boss 美术与第二形态 | `biomeBoss.js` 优先 `p24Boss_` 其次 `p20Boss_`；5 张 Boss 立绘现存于 `assets/art/p20/runtime/bosses`；二阶段以体貌/光效/舞台变化（`bossPhase2.js`）区分 | 缺口见 §7：无 5×2 独立第二形态立绘 |
| P24-11 敌人/精英全量与读招 | 4 个新精英词缀具可读蓄力圈与专属行为：`hooker` 拖钩蓄力拉拽（实测玩家受伤 4、`pullV=345`、`tells=1`）、`venomer` 落毒雾区（`zone=venom`）、`sniper` 蓄力狙射（`proj=1`）、`trapper` 压笼区（`zone=press`）；`enemyFormations/enemyRoles/fish` 接线 | `u1_probe.json` affixes 全 `spawned/newElite/sawCharge=true`；截图 `u1_elite_affixes_1280x720.png` |
| P24-12 12 武器/12 进化图标与演出 | 图标统一经 `P24_CARDUI_SPRITES` → `ICONS` 同源加载（图鉴/卡面/选择一致）；武器轮廓与命中反馈保留并增强霜铳贯穿线；灯笼补出缺失进化 `evolveLantern`（灯海长明） | `u1_probe.json` weapons.icons 6/6 可加载（含 `evo_lantern`）；`night_combat_probe.json` 命中：volley impacts 3/floaters 6，heavy 暴击 46/88/22，kill impacts 1/floaters 2；截图 `u1_levelup_newicons_1280x720.png`、`u1_combat_newweapons_1280x720.png` |
| P24-13 17 项 C 级清理 + 5 契约裁决 | 单源决策表 `js/codexdata.js CARD_AUDIT`：`net` 改为油网缠鱼减速+燃烧/爆燃(+12%/级)；`depthcharge` 定船头远投身份；`trawl/whaleoil/tether` 保留 Q08 重做并入新武器池；分支进化（broadside/mine/beacon/charge/dolphin）由「二选一」同台复选展示；`evolveDepthcharge/evolveCleaver/evolveRicochet` 保留并计入定向样本；5 个悬空契约（leakTide/bountyTide/lootTide/ripenTide/squallTide）彻底删除（js grep 0 命中），`CONTRACT_ORDER` 仅剩 `heavyTide/calmSea/sacrifice` 3 张且全部生效 | 契约源 `js/contracts.js:25`；决策表 `js/codexdata.js CARD_AUDIT`；历史记录 `docs/叙事/P21-04-潮汐契约.md`、`docs/handoff/REPORT_P22Q-INT.md`。最终卡池/图鉴截图见 §6 |
| P24-14 构筑/升级 2.0 | 保持单屏三选一/一次一张/每局 8–10 次；去掉系统配对保送；卡面信息层级（图标/名称/一句话规则/进化路径/等级变化）；新武器/进化接入 `FOCUS_BUILD` 与卡池；5 图各 ≥2 构筑通关见 §5 | 首升级/首进化/选牌次数/胜率见 §5 sim 表；截图 `u1_levelup_newicons_1280x720.png`、`u1_levelup_newicons_844x390.png`（单列滑动） |
| P24-15 三分钟节奏、波次与难度 | 5 图主线 3 分钟结构：Boss 2:15–2:45、2:50 撤离；`sim-u1` 统计首升级、首进化、最大空档、Boss 窗口、胜率/构筑 | §5 表格（648 局：首升级/首进化中位、8–10 次选牌占比、>10s 空档、Boss 窗口、2:50 撤离） |
| P24-16 全部模式差异化 | 七模式：`solo` 单人清图、`coop` 同屏双人、`famine` 断粮航线（无补给/每日种子）、`wreck` 残躯试航（60% 船体/每日种子）、`endless` 无尽航行（3:00 后继续、5 海况轮换）、`trial` 海王试炼（五王连战+斩后三选一+本地评级）、`daily` 每日潮汐（固定种子/同潮竞速/6 词缀）；入口与一句话规则在模式选择/更多面板；`js/modes.js/challenges.js/endless.js/trials.js` | 入口与分组折叠见 `docs/P24/night/shots/interact_more_default/expanded/scrolled_*.png`、`night_interact_probe.json`；模式实测记录见 §5/历史 P22Q 报告。缺口：本轮未逐模式重跑 7 条全流程录屏 |
| P24-17 长线目标 | 5 船各 5 档熟练度（`MASTERY_MAX=5`，高于要求 3 档），通过该船对局累积，奖励为规则强化/外观口径而非纯数值；每图 `tideTier 0..2`（基础 + 2 额外层级，`tide.js/worldsave.js`）；`ACHIEVEMENTS` 40 个（≥30）；日常目标保留且与每日潮汐不冲突 | 源 `js/config.js`、`js/tide.js`、`js/worldsave.js`、`js/achievements.js`；目标/成就入口见主菜单与图鉴页签（截图 `docs/P24/night/shots/s_menu_*.png`、`s_codex_*.png`） |
| P24-18 遗物、契约、事件池闭环 | 保留 3 契约（`heavyTide/calmSea/sacrifice`）局内出现、可选可拒绝、有收益代价；事件池去重并按海域接入；结算/图鉴显示本局遗物/契约；`ITEM_ORDER` 19 件（旧 15 + 新 4，`sonar` 退役） | `u1_probe.json` items；`js/contracts.js`；结算截图 `s_result_1280x720.png`；图鉴抽屉 `u1_journal_drawer_1280x720.png` |
| P24-19 叙事 2.0 | `js/narrative.js`：`OPENINGS` 5（每图 2 行短开场，5.4s 可点击跳过）、`BOSS_ENTRIES` 5、`STORY_CARDS` 12（每图 ≥2）、`JOURNAL` 32（≥30）；手记页签（tab 16）单列滚动列表，未解锁条目 `？？？`+解锁条件，可开抽屉/回看 | `u1_probe.json` narrative：`OPENINGS 5 / BOSS_ENTRIES 5 / STORY_CARDS 12 / JOURNAL 32`；`introShown {name:'灯下 · 退潮线', story:true, lines:[...]}`；截图 `u1_story_card_1280x720.png`、`u1_journal_tab_1280x720.png`、`u1_journal_drawer_1280x720.png`、`u1_journal_tab_844x390.png`；`night_interact_probe.json` 手记滚动/抽屉 4 视口通过 |
| P24-20 新增 2 武器 + 2 进化 | 新主动：`frostlance` 霜铳（单体穿透+挂霜，1 发贯穿 4 鱼各 40 伤害；进化 `evolveFrostlance` 冰河贯潮：2 发/多目标贯穿）与 `tidestele` 镇潮碑（控制区域：落碑聚怪/减速，进化 `evolveTidestele` 双碑镇海：3 碑）；另因 P24-13 清理补出既有灯笼的进化 `evolveLantern` 灯海长明（非第 3 把新武器） | `u1_probe.json` weapons：`hpAfterFrost [40,40,40,40,0,0,0,0]`、`steleDrop:true`、`tidestele` 事件 14、`evoShots:2`、`evoSteles:3`、`evoSteleDrop:true`；6 图标可加载；截图 `u1_combat_newweapons_1280x720.png`、`u1_levelup_newicons_1280x720.png`；定向通关记录见 §5 |
| P24-21 新增 4 遗物 + 2 事件链 + 4 精英词缀 | 遗物：`bloodpact` 赤潮血契（风险/收益：扣 20% 当前血换 10s 伤害×1.55 并降 guard）、`shipwright` 船匠铃（船/构筑：回复 20% 船体、清冲刺 CD、本局船规强化/顺浪追射 +1）、`painter` 拾荒秤（经济取舍：背包空位折遗物币+免费重抽）、`moonmirror` 月镜灯（双人/生存：自身+14% 队友护盾，队友清控+冲刺就绪）；事件链：`lanternFleet1..3` 引航灯索（lagoon）、`whaleFall1..3` 鲸落（对应海域），每步 `used:true`、可拒绝、记录 `_chainLog` chosen/from/step/done；4 精英词缀见 P24-11 | `u1_probe.json`：bloodpact hp93→73/dmgMul1.55/guard0.6→10s 后 dmgMul1 buff0；shipwright hp0.6/guard1.2/sailFollow 0→1；painter `_bonusRelics=22`/relics25/免费重抽 `_freeReroll=2`（探针累计）；moonmirror hp0.64/guard2.2；两链每步 `used:true`、`_chainLog` 含 done，解锁手记 `ev_lantern/ev_whale/map_chains`；截图 `u1_chain_event_1280x720.png`、`u1_items_after_use_1280x720.png`（探针产出，未逐项目视） |

## 4. 新内容规格边界说明

- 主动/被动总数：`CONFIG.weapons` 31 键 = 18 主动（12 原主动 + 既有扩展 + 新 `frostlance/tidestele`）+ 13 被动；`EVOLUTIONS` 25 条（7 条 branch）；`ITEM_ORDER` 19 件（含 4 新遗物）；`ACHIEVEMENTS` 40；`MASTERY_MAX=5`；每图 `tideTier 0..2`；契约 3 张。
- 规格差异：派单写「只加 2 主动+2 进化、4 遗物、2 事件链、4 词缀」。本轮实际新增主动恰好 2（霜铳、镇潮碑）、新增遗物 4、事件链 2、词缀 4；进化新增 3 条中 2 条属新武器（`evolveFrostlance/evolveTidestele`），第 3 条 `evolveLantern` 是 P24-13 对既有「灯笼」缺失进化的 C 级补清（未新增武器/船/图/模式/货币）。未新增第 6 图、第 6 船、第 6 模式或新货币。
- 已删除：5 个悬空契约及其入口/文案/图鉴/存档引用；`sonar` 遗物退役。

## 5. 自测数据

### 5.1 648 局全量仿真（`tools/sim/run_sim.py --tag u1`）

命令：`python3 tools/sim/run_sim.py --tag u1 --out docs/P24/u1/sim-u1.json --workers 6`（81 种子 × 4 构筑 × 2 臂，共 648 局；977.1s；`errors=0`；覆盖 5 图 `lagoon/strait/abyss/vortex/isles`；原始汇总 `docs/P24/u1/sim-u1.json`）。

| 指标 | `items`（正常遗物臂，324 局） | `noitems`（无遗物对照臂，324 局） | 判定口径 |
|---|---|---|---|
| 胜率 | **85.8%**（278 胜）；gunner 88.9 / newgear 91.4 / control 81.5 / summon 81.5 | 47.2%（153 胜）；54.3 / 46.9 / 48.1 / 39.5 | 构筑胜率极差 9.9pp（对照臂 14.8pp）；遗物依赖差 38.6pp |
| 首升级时间 | 中位 **21.18s**，均值 22.04s | 中位 24.14s，均值 25.09s | 目标 ≤25s：正常臂中位/均值均达标；无遗物对照臂中位达标、均值 25.09s 压线 |
| 首进化时间 | 中位 **79.03s**，均值 75.15s，324 局中 306 局触发进化 | 中位 69.42s，均值 71.66s，299 局触发 | 目标中位 ≤80s：达标（79.03s，余量 0.97s） |
| 选牌次数 | 均值 **8.67 次/局**（8.68 面板）；`panelHist` 每级 1 选 2484 次、2 选 164 次；`panelChoicesHist` 三选 2567、二选 245；**无一次四选/双选** | 均值 7.71 次/局；三选 2272、二选 226 | 正常臂均值落在 8–10；无遗物对照臂 7.71 略低于 8（对照臂不计入正常构筑口径，如实列出） |
| 进化/构筑多样性 | 进化局 306、双进化 10、平均进化 0.98；核心构筑 76 种、完整构筑 112 种；遗物组合 159 局 | 进化局 299、双进化 4、平均 0.94；35 种核心 / 63 种完整 | 5 图均出现在样本中，无单一构筑垄断 |
| 平均时长 | **169.07s（2:49）**；平均等级 9.17 | 143.7s；平均等级 8.37 | 2:50 撤离窗口内；失败多为 160s 前（对照臂 91.2%） |

说明：648 局汇总未暴露逐局 `maxGap` 指标；「无 >10s 空转」改由下方 15 局定向通关的逐局 `maxGap` 实测（最大 7.93s，全部 ≤10s）佐证。

### 5.2 五图各 ≥2 构筑通关（`tools/p24/run_runs.py`，证据 harness）

命令（每图 3 个构筑：`sim11:gunner:items:sail`、`sim22:control:items:sail`、`sim24:newgear:items:sail`）：

```bash
for st in lagoon strait abyss vortex isles; do
  python3 tools/p24/run_runs.py --runs sim11:gunner:items:sail,sim22:control:items:sail,sim24:newgear:items:sail --style $st --out docs/P24/u1/map-$st.json
done
```

汇总 `docs/P24/u1/map-builds.json`（逐局 `map-<style>.json`）；**5/5 图均 ≥2 种不同构筑通关（实际 2–3 种）**：

| 海图 | 通关构筑（种子/构筑/核心武器/进化） | 选牌 | 首升级 | 首进化 | maxGap | Boss 活跃→击杀 |
|---|---|---|---|---|---|---|
| 珊瑚礁湖 lagoon | 3/3：gunner sim11 舷侧炮3+回澜斩1 → 连环炮阵；control sim22 舷侧炮4+灯笼1 → 连环炮阵；newgear sim24 舷侧炮2+镇潮碑2+鲸歌1 → 裂浪重炮 + **双碑镇海（新武器进化）** | 8–9 | 14.44–33.72 | 67.32 / 70.36 / 79.96 | ≤6.50 | 140.01→148.07 |
| 冰裂海峡 strait | 2/3：control sim22 舷侧炮4+水雷3 → 迎潮猎雷；newgear sim24 舷侧炮2+镇潮碑3 → 连环炮阵 + 双碑镇海；gunner 101.57s 阵亡（未通关，如实保留） | 10 | 17.24–25.11 | 78.72 / 79.96 | ≤4.70 | 140.02→147.95 |
| 沉船墓场 abyss | 3/3：gunner sim11 舷侧炮4+回澜斩2 → 连环炮阵+回澜斩；control sim22 舷侧炮3+双索2 → 绞海双索；newgear sim24 舷侧炮2+深水炸弹2+霜铳1 → 连环炮阵（含新武器霜铳） | 10 | 21.94–34.72 | 71.89 / 79.96 | ≤5.30 | 140.01→155.18 |
| 深渊裂谷 vortex | 2/3：control sim22 舷侧炮2+灯笼2+双索3 → 连环炮阵+绞海双索；newgear sim24 舷侧炮2+拖网1+双索2 → 绞海双索；gunner 118.74s 阵亡 | 10 | 18.04–27.31 | 79.96 | ≤4.53 | 140.01→148.17 |
| 渔村浅滩 isles | 3/3：gunner sim11 舷侧炮4+双索1 → 连环炮阵；control sim22 舷侧炮4+双索2 → 绞海双索；newgear sim24 舷侧炮4+深水炸弹1 → 裂浪重炮 | 9 | 17.84–25.61 | 63.96 / 66.96 / 78.69 | ≤7.93 | 140.01→148.58 |

补充：
- 新武器定向通关记录：`--focus evolveFrostlance` 在 lagoon（sim24:newgear，`/tmp/f_frost_lagoon.json`，未入库）`win=True`，首进化 140.90s（该局 180.03s 通关；迟进化如实记录）；`evolveLantern` focus（sim24:control）`win=True` 但该局未触发进化；`evolveTidestele` focus sim24 lagoon 94.2s 阵亡，但正常路径 newgear sim24 在 lagoon/strait 均以「双碑镇海」通关（首进化 79.96s）。
- 2:50 撤离口径：所有通关局 `duration≥180.02s`（180s 结算点），Boss 活跃 140.01–140.02s（2:20）、击杀 147.95–155.18s（2:28–2:35），处于 2:15–2:45 窗口；15 局定向样本 `maxGap` 最大 7.93s（≤10s）。
- 单局首升级存在个别 >25s（gunner sim11 在 lagoon 33.72s / abyss 34.72s）；全量 648 局中位 21.18s 达标，差异如实保留。

### 5.3 浏览器交互与战斗探针（真实 Chromium，0 控制台/页面错误）

- `python3 tools/p24/u1_probe.py` → `docs/P24/u1/u1_probe.json`，`errors: []`；覆盖新武器/进化/6 图标、4 遗物、2 链、4 词缀、叙事 5/5/12/32、手记锁定行/抽屉、船规结算行、10 张截图。
- `python3 tools/p24/night_screens.py` → 7 屏×4 视口 28 张 `docs/P24/night/shots/s_*.png`，`with-errors=0`。
- `python3 tools/p24/night_interact_probe.py` → 4 视口（1280×720、960×540、844×390、390×844），`errors=0`：船坞拖动/惯性/滚轮/手风琴/购买、图鉴滚动/抽屉/切换/下拉关闭、更多面板分组折叠展开。
- `python3 tools/p24/night_combat_probe.py` → `errs=0`；volley impacts 3/floaters 6；heavy impacts 3/floaters 3，tiers `[1,1,0]`，暴击 46/88/22；kill impacts 1/floaters 2。
- 字体、旧皮肤、玩家可见英文、文案数值、音频映射、死代码检查全部 PASS（见 §2）。

## 6. 截图与产物索引

- 全屏 B 风格 28 张：`docs/P24/night/shots/s_<screen>_<vp>.png`（`screen` ∈ menu / shipyard / worldmap / codex / result / levelup / hud；`vp` ∈ 1280x720 / 960x540 / 844x390 / 390x844）。
- 交互探针：`docs/P24/night/shots/interact_*.png`、`docs/P24/night/interact_probe.json`。
- 战斗探针：`docs/P24/night/shots/combat_*.png`、`docs/P24/night/combat_probe.json`。
- U1 探针 10 张：`docs/P24/u1/shots/u1_*.png`（`u1_combat_newweapons_1280x720`、`u1_levelup_newicons_1280x720`、`u1_levelup_newicons_844x390`、`u1_chain_event_1280x720`、`u1_story_card_1280x720`、`u1_journal_tab_1280x720`、`u1_journal_drawer_1280x720`、`u1_journal_tab_844x390`、`u1_elite_affixes_1280x720`、`u1_items_after_use_1280x720`）。
- 探针原始数据：`docs/P24/u1/u1_probe.json`、`docs/P24/u1/sim-u1*.json`、`docs/P24/u1/map-builds.json`。

## 7. 缺口与未验证（如实）

1. **外部真人试玩仍缺**：5 名真人外部试玩 0/5（本环境无法组织真人）；真实抖音 AppID、真机、抖音 IDE 均缺失，未在抖音小游戏真机/IDE 内验证；仅做 Web 预览 + 真实 Chromium 自动化与内部仿真。
2. **Boss 两阶段美术缺口**：`js/p24art.js P24_ART_SLOTS` 的 ships/boss/enemies/evolutions 多数仍 `status:'pending'`；当前 15 阶船与 5 Boss 立绘实际走 `assets/art/p20/runtime/*` 既有成品；Boss 第二形态通过 `bossPhase2.js` 阶段名/招式/舞台特效区分，**没有 5×2 两套独立第二形态立绘**。若硬验收要求独立第二形态立绘，该条未闭合。
3. **五海域环境独立辨识度**：现有 4 套 p24 背景 + 5 图 style 渲染，未达到「5 图各一张独立完整环境（含招牌地标/前景层）」的成品资产口径；当前属于 B 风格重做后的过渡态。
4. **模式实测**：七模式代码与入口存在、更多面板交互通过，但本轮未逐一录屏 7 模式全流程；历史 P22Q 报告有部分模式实测，不能替代本轮全量复核。
5. **pack-audit 95 条**：`assets/art/**` 未逐项列入 `LAZY_SPRITES` 的既有口径失败（含 p20 既有资源与新 6 图标）；新图标按现有 `P24_CARDUI_SPRITES` → `ICONS` 按需预热，不占主包，但该审计口径尚未清零。
6. **`u1_items_after_use_1280x720.png`** 为探针产出，本轮未逐项目视；其数据由 `u1_probe.json` 数值断言覆盖。
7. **性能/真机降级** 未在真机测；仅 4 视口桌面 Chromium 实测。
8. **P25** 归墟与舰装扩展未开始（派单明确本轮不派）。

## 8. 复现命令

```bash
cd ocean-roguelike
python3 -m http.server 8125 --bind 127.0.0.1 &
node tools/build-gate.mjs --skip-sim
node server/package-check.mjs
node tools/check_audio_map.mjs && node tools/check_text_values.mjs && node tools/dead_audit.mjs
node tools/check_old_style.mjs && node tools/check_ui_clean.mjs && node tools/fonts/check_fonts.mjs
python3 tools/p24/night_screens.py
python3 tools/p24/night_interact_probe.py
python3 tools/p24/night_combat_probe.py
python3 tools/p24/u1_probe.py
python3 tools/sim/run_sim.py --tag u1 --out docs/P24/u1/sim-u1.json --workers 6
# 5 图定向通关见 docs/P24/u1/map-builds.json 生成命令（§5.2）
```