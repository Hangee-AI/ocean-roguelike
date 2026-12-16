# P18-INT2 集成分支交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（远端 401，全程走共享盘 bundle，token 未写入任何文件）
- 基线：`P18-INT.bundle` → `p18/integration`（`e056ca2`，含 `6bbb2e3` 的 13 条线集成）→ 新建 `p18/integration2`
- 合并顺序：**A4 `a086054` → C1 `3316eb2` → B4 `fd724f7` → B1 `1a5e87f`（内含 B3 `e9af377`）→ C4 `f860ec5` → B2R `27c9e46` → A6 `3284b54`**
- 交付目录：`/trae/shared/agv2_61d84177bf03fe6348c895adf254f045a8a97687/P18-INT2/`
- 仓内同文：`docs/性能/P18-INT2/REPORT_INT2.md`、`docs/性能/P18-INT2/CONFLICTS2.md`

## 0. 一句话结论

7 条线已按指定顺序全部合入 `p18/integration2`，逐条合后即时 `build-gate --skip-sim` 均 PASS，**无跳过项、无「需 owner 返工」**。四组已知接线已补齐并实测：A4 分支进化已挂 C1 反馈表；B3 预警在 E5 低画质/降特效下仍可见；B1 出征整备不叠 A2 6 秒开局补给；A6 契约与 B2R 同帧时**契约先弹并冻结事件，解决后事件继续**。全量门禁：`build-gate` PASS、`check:text 33/0`、`check:pack` PASS（260 文件 / 3.52 MB）、`release:check:ci` 5/5、`test:regress` **601/0**、`p18_gate` **PASS 22 / FAIL 0 / BLOCKED 0**、648 全量 **648/648、0 错误**（有道具 93.2% / 无道具 81.2%）。320/390/1280 三档真实点击 Boss Rush、每日潮汐、契约卡、分支进化卡均通过（36/36）。

## 1. 合流结果（按指定顺序）

| # | 分支 | 分支头 | 合并提交 | 冲突文件 | 合后即时门禁 |
|---|---|---|---|---|---|
| 1 | A4 分支进化 | `a086054` | `6fce4c5` | `js/game.js`、`js/levelup.js` | build-gate PASS（101 文件/237 import）；text 33/0 |
| 2 | C1 战斗反馈 | `3316eb2` | `99607c8` | `js/camera.js`、`js/game.js`、`js/hud.js`、`js/menu.js`、`js/settings.js`、`js/weapons.js` | build-gate PASS（102/243）；text 33/0；pack PASS |
| 3 | B4 被动/道具/敌人 | `fd724f7` | `fd25c1e` | `js/codexdata.js`、`js/config.js`、`js/fish.js`、`js/game.js`、`js/menu.js` | build-gate PASS（102/243）；text 33/0 |
| 4 | B1 海王试炼/每日潮汐（含 B3） | `1a5e87f` | `7a02a1f` | `js/game.js`、`js/hud.js`、`js/result.js` | build-gate PASS（103/249）；text 33/0 |
| 5 | C4 同屏双人 2.0 | `f860ec5` | `337a8aa` | `js/actions.js`、`tools/regress/run.py` | build-gate PASS（103/250）；text 33/0 |
| 6 | B2R 事件扩容 | `27c9e46` | `a4ae15f` | 无 | build-gate PASS（103/250）；text 33/0 |
| 7 | A6 三个潮汐契约 | `3284b54` | `686eea7` | 无 | build-gate PASS（104/256）；text 33/0；pack PASS（260/3.52MB） |
| — | 合后接线与门禁适配 | — | `413159c` | — | 见 §2 / `CONFLICTS2.md` |

冲突逐文件说明（谁的改动、怎么解）见 [CONFLICTS2.md](CONFLICTS2.md)。所有冲突均在文件边界内解决，未跳过任何合并。

## 2. 已知接线补齐（合完才看得见，逐条确认）

| 接线 | 处理 | 实测证据（`evidence/int2-probe.json`） |
|---|---|---|
| A4 分支进化 × C1 反馈表 | `js/feedback.js` 加 `BRANCH_SRC`（`mine→mineBranch` / `ballista→harpoonBranch` / `whalesong→sonicBranch`）与 3 条 `HIT_PROFILES`（独立冲击形/识别色）；`evolveProfile(kind, variant)`、`vfx.evolveSignature(..., variant)`、`game._evolve` 传入分支；`feedbackSpec()` 增列 `branches` | `a4_feedback.evolves = {mine:true, ballista:true, whalesong:true}`；`specBranches=3`：迎潮猎雷 `#8fe8ff/ring`、猎首重弩 `#ffe0b0/spike`、引潮鲸歌 `#c8a8ff/spiral` |
| B1 的 B3 预警 × E5 降级 | 预警保持走世界层 `BiomeBoss.renderOver`（不受 `vfx/fx` 档位跳过）；修正 `game._applyFeedbackSettings` 让 `reduceFx` 时 `seaGL.setLowQuality(true)`（此前会被反馈设置覆盖回 false）；`_makeCamera` 震屏倍率改读 C1 墩 `settings.shakeScale`（`reduceShake` 仍强制 0） | `b3_e5_lowfx`：`quality=low + reduceFx + reduceShake` 下 `fxTier=0 / seaLow=true / autoQ=false`，Boss `reef sector` 预警与静默帧像素差 **14,188 px**（低画质仍清晰可见） |
| B1 开局 × A2 开局同屏 | Boss Rush `_resetRun` 的 `_openingCard=true` 继续抑制 A2 6 秒「开局补给」；出征整备仍为 `opts.hint='海王试炼 · 出征整备'` 的真实双选，不与 A2 面板叠屏；每日潮汐维持原有开局与 bonusPicks | 三视口均：开局仅弹「出征整备」双选、卡片在屏内可点、点到进入 Boss `trial=true`；6.2s 处 `_openingCard=true` 且不弹「开局补给」 |
| A6 契约 × B2R 事件同帧 | `ContractGame.update` 先 `super.update` 让 B2R 事件落到世界，再由 `Contracts.afterUpdate` 开契约卡；契约卡盖在世界/事件圈之上，下一帧 `isBlocking()` 返回，事件 `age` 与导演时间一起冻结；解决后事件继续。**结论：同帧时契约先弹**。另：`Contracts.eligible` 排除 `g._b1`，B1 海王试炼/每日潮汐不叠 A6 契约（每日自带契约池） | `a6_b2r_sameframe`：同帧 `heavyTide` 契约 + `tideBell` 事件同时存在，契约卡在上、`dirSame=true / evAgeSame=true`、拒绝后事件继续；`a6_b1_modes`：每日潮汐 `eligible=false / active=null` |

### 门禁适配（不改玩法逻辑）

- `tools/p18_gate.py`：B4 段 `pickOne` 补齐 A1 单面板双选字段（`picksRequired/picksLeft/pickedSet/pickedList`），B4 项由 FAIL 转 PASS。
- `tools/regress/run.py`：设置面板 10→11 行（C1 战斗反馈行）；E5 恢复震屏按 C1 硬上限 16 判定；E5 低画质长跑由 1800→2100 帧（A6 契约 5s 暂停 + A1 双选吃帧）；C4 用例适配 A1 双选（每次点未选合法卡）、B3 每局重置 `_biome`（用例先关海域目标横幅）、E4 新操作双键 `zones=['dash','skill']`。断言总数只升不降。

## 3. 全量门禁（`p18/integration2`）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 104 文件；模块图 104 文件 / 256 条本地 import，缺失 0；模拟器重编译/console 扫描按 CI 口径 SKIPPED | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS**：33 项，失败 0 | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：260 文件 / 3.52 MB（上限 4.00 MB） | `evidence/check-pack.txt` |
| 发布检查 CI | `node tools/release-check.mjs --skip-sim` | **PASS 5/5** | `evidence/release-check-ci.txt` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 601/0**（EXIT=0，含 20 局混合模式、Monkey 500+ 点击、连续 10 局、C4 47 项、E5/D3/levelup/存档/边界/环境） | `evidence/regress-full.txt` |
| P18 新内容门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0**（原有 2 项 BLOCKED：15 武器/18 进化、分支进化 → PASS；新增契约入口探测 PASS） | `evidence/p18-gate.txt` |
| 648 全量 | `python3 tools/sim/run_sim.py --tag int2-648 --out docs/性能/P18-INT2/results-int2-648.json --workers 4` | **648/648，0 错误**（见 §5） | `results-int2-648.json` / `summary-int2-648.json` / `REPORT-648-int2.md` |
| 三视口入口实测 | `python3 docs/性能/P18-INT2/probes/int2_probe.py` | **PASS 36/36 检查 + 4/4 接线**（320×568 / 390×844 / 1280×720） | `evidence/int2-probe.json` + `evidence/shots/*.png` |

注：本环境无抖音开发者工具 `douyinide`，`build-gate` 模拟器重编译/console 扫描、真实 AppID/真机帧率触控/真人双人仍为 BLOCKED（未伪造 PASS，与各分支报告口径一致）。

## 4. 320/390/1280 三档新模式入口（逐条真实点击）

探针用真实坐标点击（非直接调状态接口），每档 12 项检查全部 PASS（36/36）：

| 入口 | 320×568 | 390×844 | 1280×720 | 关键断言 |
|---|---|---|---|---|
| 模式面板 | PASS | PASS | PASS | 含 `boss_rush` / `daily_tide`，7 行全部在面板内 |
| 每日潮汐 | PASS | PASS | PASS | 点模式行 → 点起锚 → `scene=game / mode=daily_tide / seed=20261217 / boss.trial` |
| 海王试炼 | PASS | PASS | PASS | 点行 → 起锚 → 开局「出征整备」双选，3 张卡在屏内；真实点卡后进 Boss `trial=true`；6.2s 不叠 A2 开局补给 |
| 分支进化卡 | PASS | PASS | PASS | 船首弩达标时原进化 `evolution` 与 `evolveBallistaBranch` 同屏；3 张卡在屏内；点分支卡后 `ballista.evolved=true / variant='branch'`（猎首重弩） |
| 契约卡 | PASS | PASS | PASS | 三视口卡面与接受/拒绝按钮均在屏内；真实点拒绝 → 契约关闭且不扣项 |

截图证据：`docs/性能/P18-INT2/evidence/shots/{modes,daily,bossrush_open,branch_cards,contract_card}_{320x568,390x844,1280x720}.png`。

## 5. 648 全量结果（只报数值不调参）

口径：81 种子 `sim1..sim81` × 4 流派（gunner/summon/control/newgear）× 有/无道具 = 648 局；headless Chrome、960×540、4 workers；`errors=0`；联合指纹 `9b5605bb...`（104 文件）。

| 指标 | 目标 | 本批实测（items / noitems） | 基线 INT（items / noitems） |
|---|---|---|---|
| 胜率 | 89–93% / 59–63% | **93.2%（302/324） / 81.2%（263/324）** | 96.6% / 82.1% |
| 依赖差 | ≤30pp | **12.0pp** | 14.5pp |
| 流派极差 | ≤15pp | 6.2pp / 17.3pp | 6.2pp / 14.8pp |
| 首次自然升级（均值/中位） | 25–40s | 27.91 / 28.26s；30.55 / 29.84s | 27.01 / 26.88s；28.63 / 27.01s |
| 首次进化（均值，命中局） | 80–100s | 107.0s（275/324）；101.7s（256/324） | 104.96s（297/324）；103.55s（293/324） |
| 单级面板 / 选择次数 | 1 面板 / 2 选择 | 1.0 / 2.0；1.0 / 2.0 | 1.0 / 2.0 |
| 平均等级 / 时长 | — | 9.73 / 176.48s；9.46 / 168.38s | 9.61 / 178.13s；9.40 / 168.91s |
| 死亡 Top5 | 可反制 | items: fish 8 / shark 6 / boss 2 / puffer 2 / rammer 2；noitems: fish 18 / shark 15 / eel 12 / angler 6 / boss 3 | — |
| 160s 前死亡占比 | 偏低 | 72.7%（16/22）；82.0%（50/61） | 81.8%；91.4% |
| 核心构筑（去重） | — | 519（items 265 / noitems 280） | 526 |

结论：**新合入内容没有把胜率带飞**——有道具 96.6%→93.2%（−3.4pp）、无道具 82.1%→81.2%（−0.9pp），依赖差 14.5→12.0pp；仍高于目标区间是已知的 B6R/B5 不在本线及其他既有内容叠加所致，按要求只报数值不调参。

## 6. Bundle 与交付文件

- `P18-INT2.bundle`：包含 `refs/heads/p18/integration2` 与全部被合分支引用（`deliver/P18-A4`、`C1`、`B4`、`B1`、`C4`、`B2R`、`A6`，以及基线已含 `deliver/P18-A1/A2/A3/A5/B3/B6/D2/D3/D4/D5`）。
- `REPORT_INT2.md`（本文件）、`CONFLICTS2.md`、`results-int2-648.json`、`summary-int2-648.json`、`REPORT-648-int2.md`、`SHA256SUMS`。
- 残余未验证（非合流失败）：`douyinide` 模拟器重编译/console 扫描、真实 AppID/真机触控与录屏、真人双人 3×2（内部脚本会话已在 C4 报告标注）、A6 残留待拍板项（卡面 5s/数值初值/图鉴口径/存档位置）与 B2R 初值平衡仍待 owner 拍板。
