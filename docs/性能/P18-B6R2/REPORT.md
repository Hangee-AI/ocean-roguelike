# P18-B6R2 流派平衡（无道具极差 19.8pp → 9.9pp）· 交付报告

- 基线：`deliver/P18-B6R @ f45769e`（来自 `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R/P18-B6R.bundle`）
- 交付分支：`deliver/P18-B6R2`（以 `f45769e` 为父切出）
- 口径：81 种子 `sim1..sim81` × 4 流派（gunner / summon / control / newgear）× 有道具/无道具 = 648 局；同机 `/opt/google/chrome/chrome` headless、960×540、4 workers、`Game.update(1/30)`，`tools/sim/harness.html` 与 `tools/sim/run_sim.py` **未改**。基线复跑（t0）与 P18-B6R 交付结果逐项一致，且归因采集 324/324 局与 648 胜负/时长 0 不一致。
- 逐档留档：`docs/性能/P18-B6R2/iterations/`（t0–t6 各 `results-t*-648.json`、`summary-t*-648.json`、`t*.log`）；逐档表见 [`ITERATIONS.md`](ITERATIONS.md)。
- 归因数据：见 [`ATTRIBUTION.md`](ATTRIBUTION.md)（`attrib-base-noitems.json` / `attrib-final-noitems.json` / `attrib-compare-noitems.json`）。
- 10 局 pass-2：见 [`PASS2-10-GAMES.md`](PASS2-10-GAMES.md)（弱流派 gunner 无道具 10 局，5 胜 5 负）。
- 未改：B3 预警时长/几何、B6「最低留 1 点」、C4 双人、D4 存档、`js/pixelfx/**`、A1 抽卡规则、`js/game.js`（定稿只改 `js/config.js` + `js/menu.js` 文案同步）；**未上调经验门槛**。

---

## 0. 一句话结论

无道具四流派极差 **19.8pp → 9.9pp（≤15 ✓）**；同时总无道具 **62.7%（59–63 ✓）**、总有道具 **90.4%（89–93 ✓）**、依赖差 **27.7pp（≤30 ✓）**。gunner 无道具 48.1% → **56.8%**（+8.7pp），靠的是把「引雷桅杆」从占自身伤害 1.0% 的空卡调到 3.3% 并收回部分 pick 价值；summon/newgear 回调各自过强的专属清群卡；**控场专属卡（whirlpool/frost/tide/beacon）零改动**。逐档 7 批 648，其中 t4（卡池权重）、t5（继续压召唤）无效已回退。

| 指标 | 目标 | 改前（f45769e） | **改后（本分支）** | 判定 |
|---|---:|---:|---:|---|
| 无道具流派极差（max−min） | ≤15pp | **19.8pp**（48.1/66.7/67.9/66.7） | **9.9pp**（56.8/63.0/64.2/66.7） | **PASS** |
| 整体无道具胜率 | 59–63% | 62.3%（202/324） | **62.7%（203/324）** | PASS |
| 整体有道具胜率 | 89–93% | 89.5%（290/324） | **90.4%（293/324）** | PASS |
| 依赖差（有−无道具） | ≤30pp | 27.2pp | **27.7pp** | PASS |
| 有道具流派极差（参考 AC-NUM-04 双臂） | ≤15pp | 5.0pp | **9.8pp**（84.0/92.6/93.8/91.4） | PASS |
| 首次自然升级均值（items/no） | 25–40s | 31.80 / 34.26s | 31.75 / 33.92s | PASS |
| 首次进化均值（items/no） | 80–110s | 107.84 / 107.66s | 108.24 / 107.75s | PASS（未上调 XP 门槛） |
| 单级面板 / 选择 | 1.0 / 2.0 | 1.0 / 2.0 | 1.0 / 2.0 | PASS |
| 648 错误 | 0 | 0 | **0** | PASS |

---

## 1. gunner 弱在哪（数据结论；完整表见 `ATTRIBUTION.md`）

改前基线 `noitems` 324 局只读归因：

1. **首进化太晚 → 不是主因**：gunner 首进化均值 108.5s（中位 102.0s），与 summon 106.8 / control 108.1 / newgear 107.3s 基本同步；问题是首进化覆盖率只有 **69.1%（56/81）**，其他 76.5–82.7%，且首把副武器晚 4–7s（37.7s vs 30.8–35.6s）、均等级 7.90 vs 8.52–8.73。
2. **清群慢 → 根因**：
   - 累计击杀从 60s 起垫底（100s 275 vs 285–288；140s 490 vs 504–511），终局均击杀 529 vs 612–636，每秒击杀低 6–8%。
   - 伤害构成：通用大招 33.8%、舷炮 22.9%、船首弩 12.5%、跳浪 8.4%，**本命武器引雷桅杆只占 1.0%（230/局）**——44% 的局持有、均 2.1 级，却几乎是空卡（7–18 伤 / 3.0–1.4s / 1–3 目标，湿身连锁又需要外源，gunner 仅 15% 局拿到鲸歌）。
   - 三个高频被动（龙骨 46%、罗盘 40%、撞角 38%）对炮击流近似空卡：罗盘只扩湿身连锁范围（无湿身源）、撞角只 +6/11/18 碰撞伤、龙骨只加冲撞/碎冰（仅 22% 局有冲撞）。对照 summon 的 3 把召唤武器合计占 30.0% 伤害、newgear 核心占 32.4%。
3. **生存差 → 清群慢的结果**：鱼群撞击伤害 73.6/局，比 summon/control/newgear 高 15–25%（58.8–63.7）；80s 均血 63.2 vs 70.6–72.0，100–120s 低 3–7 点；失败集中 60–139s（78.6%），死因 fish 50% + shark 21.4%。而鲨鱼/河豚/鮟鱇/珊瑚等可躲伤害量四流派接近（shark 40.3 vs 40.0–46.0），不是环境数值针对 gunner。
4. 结论：**同量级的鱼群，gunner 清得更慢 → 更多鱼贴到船体 → 中后期掉血死亡**。所以本轮先修「本命武器 + 被动/武器卡池性价比」，再回调 summon/newgear 过强的专属清群卡。

---

## 2. 逐档调参（每档整批 648，≤10 档，实际 7 档 t0–t6）

| 档 | 改动摘要 | 有道具 | 无道具 | 无道具极差 | 依赖差 | 决策 |
|---|---|---:|---:|---:|---:|---|
| t0 | 基线 | 89.5% | 62.3% | 19.8pp | 27.2 | 复现一致 |
| t1 | `lightning` 上调（interval 2.4 档 / dmg 11 档 / extra 0,1,1,2,2） | 92.9% | 65.7% | 9.8pp | 27.2 | 极差达标但无道具越上界 → 保留并回调 |
| t2 | `school` 0.34→0.26（文案同步）；`whalesong` / `mine` 首轮回调 | 90.7% | 64.8% | 8.6pp | 25.9 | 有道具回区间，无道具仍高 |
| t3 | `dolphin` / `tentacle` 回调；`mine` 再降 | 91.7% | 63.6% | 7.4pp | 28.1 | 仍差 2 胜，先试卡池权重 |
| t4 | 试按流派 `buildFocus.focusMul`（summon 0.85 / newgear 0.8） | 91.4% | 67.3% | 4.9pp | 24.1 | **无效（无道具反升）→ 回退**（`js/game.js` 还原） |
| t5 | 再压 `whalesong` 22→19、`school` 0.26→0.22 | 91.7% | 63.9% | 7.4pp | 27.8 | **无效 → 回退** |
| **t6** | **t3 上把 `lightning` 收 15%**（interval 2.45 / dmg 10 档） | **90.4%** | **62.7%** | **9.9pp** | **27.7** | **四数全部达标，定稿** |

（每档四流派明细见 [`ITERATIONS.md`](ITERATIONS.md)。每档首升级 31.7–31.8 / 33.9s、首进化 108.2–109.5 / 106.8–108.1s、面板 1.0 / 选择 2.0、错误 0。）

### 最终保留改动（2 文件；全部显式可读）

`js/config.js`：

| 配置 | 改前 | 改后 | 归属 |
|---|---|---|---|
| `weapons.lightning.interval` | `[3.0, 2.6, 2.2, 1.8, 1.4]` | `[2.45, 2.1, 1.8, 1.55, 1.3]` | gunner 本命武器手感 |
| `weapons.lightning.damage` | `[7, 9, 12, 15, 18]` | `[10, 13, 17, 21, 27]` | 同上 |
| `weapons.lightning.extra` | `[0, 0, 1, 1, 2]` | `[0, 1, 1, 2, 2]` | 同上（2 级起 2 目标） |
| `weapons.dolphin.damage` | `[19, 28, 37, 48, 62]` | `[16, 23, 31, 41, 53]` | summon 专属武器回调 |
| `weapons.tentacle.damage` | `[13, 20, 28, 36, 46]` | `[11, 17, 24, 31, 40]` | summon 专属武器回调 |
| `weapons.school.per` / `desc` | `0.34` / `+34%` | `0.26` / `+26%` | summon 专属被动数值 |
| `weapons.whalesong.damage` | `[26, 36, 47, 59, 74]` | `[22, 31, 40, 51, 64]` | summon/newgear 共用清群卡回调 |
| `weapons.mine.damage` | `[58, 73, 90, 111, 136]` | `[44, 56, 69, 85, 104]` | newgear 专属武器回调 |

`js/menu.js`：`CODEX_PASSIVE_DESC.school` `'召唤物伤害 +24%'` → `'召唤物伤害 +26%'`（基线文案与 config 34% 已不一致，本次与 config 同步，`check:text` 33/0）。

- 控场专属 `whirlpool / frost / tide / beacon / trawl` **未改**；`js/game.js` **零改动**；未动 XP 曲线/首进化门槛。
- 改后 648 联合指纹：`2d21dc785f610538df267585d17dc65d8bb779548c5033f51338b0665e113412`；基线：`10e31f9c5272817e3af0d4e9f2b0bf7ad060a7f861876290d8c2dacee1655237`。

---

## 3. 改前 → 改后（648 全量）

- 改前：`results-before-648.json` / `summary-before-648.json`（tag `b6r2-t0`，0 错误）
- 改后：`results-after-648.json` / `summary-after-648.json`（tag `b6r2-t6`，0 错误，192.0s）
- 可读报告：`REPORT-648-before.md` / `REPORT-648-after.md`；对比：`COMPARE-before-vs-after.md`

| 指标 | 改前 | 改后 | delta |
|---|---:|---:|---:|
| 有道具胜率 | 89.5%（290/324） | **90.4%（293/324）** | +0.9pp |
| 无道具胜率 | 62.3%（202/324） | **62.7%（203/324）** | +0.4pp |
| 依赖差 | 27.2pp | **27.7pp** | +0.5pp |
| noitems 流派（g/s/c/n） | 48.1 / 66.7 / 67.9 / 66.7 | **56.8 / 63.0 / 64.2 / 66.7** | 极差 19.8→**9.9pp** |
| items 流派（g/s/c/n） | 86.4 / 91.4 / 90.1 / 90.1 | **84.0 / 92.6 / 93.8 / 91.4** | 极差 5.0→9.8pp（≤15） |
| 首次自然升级均值（items/no） | 31.80 / 34.26s | 31.75 / 33.92s | −0.05 / −0.34s |
| 首次进化均值（items/no） | 107.84 / 107.66s | 108.24 / 107.75s | +0.40 / +0.09s |
| 单级面板 / 选择 | 1.0 / 2.0 | 1.0 / 2.0 | 0 |
| 平均击杀（noitems） | 600.7 | 599.8 | −0.9 |
| 平均时长（noitems） | 155.02s | 154.63s | −0.39s |
| 错误 | 0 | 0 | 0 |

改后 gunner 同口径归因（noitems 81 局）：胜率 48.1%→56.8%、均击杀 529→551、100/120/140s 均血 53.2/42.9/42.5→57.9/49.8/49.6、引雷伤害 230→730/局（占比 1.0%→3.3%）；首进化覆盖率 56→54（未动 XP 门槛，均值持平 108.5s）。

---

## 4. pass-2 弱流派 10 局实打（质量复核）

详见 [`PASS2-10-GAMES.md`](PASS2-10-GAMES.md)，要点：

- 全部取最弱臂 `noitems / gunner`，5 海图各 1 胜 1 败（共 10 局，种子不重）；10/10 复跑与 648 对应种子逐项一致，0 错误；原始 trace 在 `pass2-play10/game-01..10.json`。
- **5 胜 5 负**（648 全量 gunner 无道具 56.8%）：2 次击杀 BOSS + 3 次 3:00 撤离。5 次失败也有 6 级 / 307–761 杀 / 102.6–180.0s，没有一局“打不动/被数值卡死”；最成型的失败局（game-08）是 11 级、双进化（深渊拖网+焚天灯塔）、761 杀，倒在撤离前 0.03s。
- 5 次失败最后一击全部来自有前摇/预警可躲攻击：河豚 2.2s 引信（game-02）、梭鱼冲刺 0.36s（game-04）、鮟鱇红圈 0.7s（game-06）、梭鱼冲刺 0.36s（game-08）、鲨鱼 2.2s+0.95s 破水（game-10）；每次都指出了具体可规避失误（低血才交大招/连续不躲鲨鱼落点/站在鮟鱇灯圈/风暴圈外吃跳伤）。
- 节奏：首自然升级均值 30.08s / 中位 30.25s（8/10 在 25–40s，另 1 局 23.81s 提前、最慢 39.25s）；9/10 有进化（90.4–148.2s）；0–30s 每 10 秒击杀 10–22、最长无击杀 ≤5.70s。
- 结论：**不是被数值卡死，gunner 真的玩得下去**，但仍是最弱流派（56.8% vs 63.0–66.7%），需要靠走位与技能时机取胜。

---

## 5. 禁止项核对

| 约束 | 核对结果 |
|---|---|
| B3 预警时长/招式几何 | 未改 `content.js`、`fish.js`、`shark.js`、`biomeBoss.js`、`FISH_AI` |
| B6「最低留 1 点」 | 未改 `game.js`（定稿 `js/game.js` 零 diff）、`runEvents.js`、`mapbiome.js` |
| C4 双人 | 未改 `modes.js` / 联机相关 |
| D4 存档 | 未改 `storage.js` / 存档键 / 迁移 |
| A1 抽卡规则 | 未改 `game.js` / `levelup.js`（t4 的 focusMul 试验已完整回退）；`buildFocus.slots/focusChoices` 未动 |
| `js/pixelfx/**` | 未改 |
| 不改玩法判定与数值编码 | 只改 `js/config.js` 中 8 项显式配置 + `js/menu.js` 1 处图鉴文案同步；未改概率/随机流/命中判定 |
| 不上调经验门槛 | `progression` / `FEEL.growth` 未改；首进化 108.24 / 107.75s（仍 ≤110） |
| 不靠削 control 拉平 | 控场专属 `whirlpool/frost/tide/beacon/trawl` 零改动；主因是 gunner 引雷 48.1→56.8pp，另回调 summon/newgear 专属卡（共用 `whalesong` 也小幅经过控场 16% 局） |
| 前后同机同口径 | 均本机 `/opt/google/chrome/chrome` headless、960×540、4 workers、同 `run_sim.py`/`harness.html`、81 种子、同 `Game.update(1/30)` |

---

## 6. 门禁（证据在 `evidence/`）

| 门禁 | 命令 | 结果 |
|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 101 文件；模块图 101 文件 / 237 import，缺失 0（重编译/console 扫描 SKIPPED：无 `douyinide`） |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS**：33 项 / 失败 0 |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：257 文件 / 3.30 MB（上限 4.00 MB） |
| P18 新内容门禁 | `python3 tools/p18_gate.py` | **PASS 18 / FAIL 0 / BLOCKED 3**（3 项为未合入分支占位，与基线一致；含「无 WebGL 可完成一局」与「648 驱动同种子可复现 same=True」） |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 554 项 / 失败 0 项**（完整档，EXIT=0；见 `evidence/regress-full.txt`） |
| 648 全量 | `python3 tools/sim/run_sim.py --tag b6r2-t6 --out docs/性能/P18-B6R2/results-after-648.json --workers 4` | **648/648，0 错误**（基线/改后均 0） |

> 模拟器重编译/console 扫描、真实 AppID、真机帧率/触控/真人试玩仍为环境 BLOCKED（无 `douyinide`/外部受试者），未伪造 PASS。

---

## 7. 复跑命令

```bash
# 0) 恢复基线（bundle）
git fetch /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R/P18-B6R.bundle \
  'refs/heads/*:refs/heads/*'
git checkout deliver/P18-B6R2

# 1) 648 改后全量（同机同口径）
python3 tools/sim/run_sim.py --tag b6r2-t6 \
  --out docs/性能/P18-B6R2/results-after-648.json --workers 4
python3 tools/sim/report648.py --summary docs/性能/P18-B6R2/summary-after-648.json \
  --out docs/性能/P18-B6R2/REPORT-648-after.md
python3 tools/sim/compare648.py \
  --before docs/性能/P18-B6R2/summary-before-648.json \
  --after docs/性能/P18-B6R2/summary-after-648.json \
  --out docs/性能/P18-B6R2/COMPARE-before-vs-after.md

# 2) 流派归因（只读包装）
python3 docs/性能/P18-B6R2/tools/attrib648.py --tag attrib-base \
  --arms noitems --out docs/性能/P18-B6R2/attrib-base-noitems.json --workers 4
python3 docs/性能/P18-B6R2/tools/attrib648.py --tag attrib-final \
  --arms noitems --out docs/性能/P18-B6R2/attrib-final-noitems.json --workers 4

# 3) pass-2 弱流派 10 局逐帧实打（只读包装）
python3 docs/性能/P18-B6R2/tools/play10.py \
  --games docs/性能/P18-B6R2/tools/play10-games.json \
  --out docs/性能/P18-B6R2/pass2-play10

# 4) 门禁
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
node server/package-check.mjs
python3 tools/p18_gate.py
python3 tools/regress/run.py
```

---

## 8. 残留与后续建议

1. **有道具臂 gunner 偏低**：t6 有道具 gunner 84.0%（items 极差 9.8pp，仍 ≤15），四流派总有道具 90.4% 在区间。单项低并不违反本轮目标（目标是无道具极差 ≤15 且总量不越界），但若要四流派在有道具臂也压到 <6pp，下一轮应单独评估「引雷/船首弩」在道具臂的收益曲线（不要通过回加 summon/newgear 总量解决）。
2. **gunner 仍是四流派最低**（noitems 56.8% vs 63.0/64.2/66.7）：已进入可玩区间（pass-2 5/5），但被动位（罗盘/撞角/龙骨）对炮击流仍偏弱；后续可考虑给 compass/ram/keel 加“对炮击流可用”的数值（本轮未做，避免叠加因素导致 648 越界）。
3. **首次进化均值 108.24 / 107.75s** 仍贴近 110 上沿；本轮未动 XP 门槛，后续若要留更多余量需从进化卡权重/卡池专项处理，不可再上调 `earlyLevelMul`。
4. **环境 BLOCKED 未变**：`douyinide` 模拟器重编译/console 扫描、真实 AppID、真机帧率/触控/录屏、5 名真人试玩（D5 负责）——本轮未伪造。
5. **远端 push 401**：按约定未重试、未把 token 写入任何文件，交付走共享盘 bundle（`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R2/P18-B6R2.bundle`）。
