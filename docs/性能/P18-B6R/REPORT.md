# P18-B6R 难度回归校准 · 交付报告

- 基线：`p18/integration @ 6bbb2e3`（来自 `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-INT/P18-INT.bundle`；原 bundle 的 `p18/integration` 在 `6bbb2e3` 后另有一个纯文档提交 `e056ca2`（`docs/性能/P18-INT`），交付 bundle 保留该原引用）
- 交付分支：`deliver/P18-B6R`（以代码提交 `6bbb2e3` 为父切出）
- 口径：81 种子 `sim1..sim81` × 4 流派（gunner / summon / control / newgear）× 有道具/无道具 = 648 局；同机 `/opt/google/chrome/chrome` headless、960×540、4 workers、`Game.update(1/30)`，`tools/sim/harness.html` 与 `tools/sim/run_sim.py` 未改。前后两次全量 648 均同机、同口径、同驱动，且 0 错误；每档改动后立即整批复跑 648，逐档留档在 `docs/性能/P18-B6R/iterations/`。
- 未改：B3 的预警时长/招式几何、B6 的「涌流/腐蚀最低留 1 点不直接击沉」、C4 双人机制、D4 存档；未改 `js/pixelfx/**`；未改任何隐藏概率或注入随机（全部为显式 config/函数数值，逐项列在 §2）。

---

## 0. 一句话结论

基线复跑与 P18-INT 完全一致（有道具 96.6% / 无道具 82.1% / 依赖差 14.5pp / 首升级 27.01s、28.63s / 首进化 104.96s、103.55s / 单级面板 1.0 / 选择 2.0 / 错误 0）。经 10 档逐项校准（每档整批 648），最终：

| 指标 | 目标 | 改前（6bbb2e3） | **改后（本分支）** | 判定 |
|---|---:|---:|---:|---|
| 有道具胜率 | 89–93% | 96.6%（313/324） | **89.5%（290/324）** | PASS |
| 无道具胜率 | 59–63% | 82.1%（266/324） | **62.3%（202/324）** | PASS |
| 依赖差（有道具 − 无道具） | ≤30pp（B 口径 20–30） | 14.5pp | **27.2pp** | PASS |
| 首次自然升级均值（items / noitems） | 25–40s | 27.01 / 28.63s | **31.80 / 34.26s**（中位 30.58 / 31.75s） | PASS |
| 首次进化均值（items / noitems） | 80–110s | 104.96 / 103.55s | **107.84 / 107.66s**（中位 102.77 / 103.47s） | PASS |
| 单级面板 / 选择次数 | 1.0 / 2.0 | 1.0 / 2.0 | **1.0 / 2.0**（分布仅 1 面板 × 3 选项） | PASS |
| 648 错误 | 0 | 0 | **0** | PASS |
| 依赖差以外的残留 | — | 流派差 items 6.2 / noitems 14.8pp | items 5.0pp / **noitems 19.8pp** | 见 §7 残留 |

- 10 局 pass-2 实打：`PASS2-10-GAMES.md`（5 败 + 5 胜；5 次死亡全部按时间线复核，最后一击均为有前摇/预警的可躲攻击；5 次胜利均有可复述的构筑/资源理由）。原始 trace：`pass2-play10/game-01..10.json`。
- 全部门禁：`build-gate --skip-sim` PASS（101 文件 / 237 import）；`check:text` 33/0；`test:regress` **554/0**；`p18_gate` PASS 18 / FAIL 0 / BLOCKED 3（3 项为未合入分支占位，与基线一致）；`check:pack` PASS（257 文件 / 3.30 MB ≤ 4.00）。

---

## 1. 归因与校准路径（每档整批 648）

### 1.1 逐档记录（每次只改一档，改完立刻复跑同 81 种子 648）

| 档 | 改动 | 有道具 | 无道具 | 依赖差 | 首升级（items/no） | 首进化（items/no） | 面板/选择 | 错误 | 决策 |
|---|---|---:|---:|---:|---|---|---|---:|---|
| 基线 | `p18/integration @ 6bbb2e3` | 96.6% | 82.1% | 14.5 | 27.01 / 28.63 | 104.96 / 103.55 | 1.0/2.0 | 0 | 复现一致 |
| t1 | A2 开局鱼群 12→8；前 40s 磁吸 210→170（bonus 80→40） | 91.0% | 84.0% | 7.0 | 30.54 / 34.00 | 106.06 / 101.54 | 1.0/2.0 | 0 | 有道具回区间；无道具仍高 |
| t2 | + 经验曲线前段：Lv2→3 0.81→0.83，Lv6→8 0.65→0.85 | 89.2% | 77.8% | 11.4 | 31.23 / 34.63 | 109.69 / 105.73 | 1.0/2.0 | 0 | 无道具 −6.2pp，首进化贴近 110 上界，停止再压 XP |
| t3 | + B6 可躲伤害：鲨 12→14 / 鱼接触 5→6 / 河豚 9→11 | 85.8% | 66.0% | 19.8 | 31.37 / 34.16 | 108.36 / 107.18 | 1.0/2.0 | 0 | 无道具 −11.8pp；有道具跌破 89，需侧向补偿 |
| t4 | 试 pressure[2..4].dmg 1.08→1.16 / 1.12→1.24 / 1.18→1.32 | 86.4% | 65.7% | 20.7 | 31.37 / 34.16 | 108.48 / 106.83 | 1.0/2.0 | 0 | 仅 +0.6 / −0.3pp，无效；**撤销**（压力 dmg 只乘鱼接触，对当前死因结构不敏感） |
| t5 | + 道具波 `items.waveEvery 20→16`（有道具臂补给） | 90.7% | 65.7% | 25.0 | 31.83 / 34.26 | 107.73 / 107.91 | 1.0/2.0 | 0 | 有道具回到 89–93，无道具不变 |
| t6 | 试 鱼 6→7 / 鲨 14→15 / 豚 11→12 | 86.4% | 52.8% | 33.6 | 31.81 / 34.26 | 108.20 / 107.28 | 1.0/2.0 | 0 | 无道具过冲（−12.9pp）、依赖差 33.6 超标；**撤销鱼 7** |
| t7 | 鱼回到 6；保留鲨 15 / 豚 12 | 90.4% | 58.6% | 31.8 | 31.82 / 34.26 | 108.61 / 105.94 | 1.0/2.0 | 0 | 无道具略低于 59、依赖差 31.8 略超标；**豚 12→11** |
| t8 | 豚回到 11 | 89.2% | 63.9% | 25.3 | 31.82 / 34.26 | 107.66 / 107.77 | 1.0/2.0 | 0 | 两端贴边（89.2 / 63.9），继续微调 |
| t9 | 试 鲨 15→16 + waveEvery 16→15 | 88.0% | 66.7% | 21.3 | 31.78 / 34.23 | 106.17 / 108.50 | 1.0/2.0 | 0 | 物资波时点改变事件随机流导致有道具偏低/无道具偏高；**撤销 wave 15** |
| **t10** | **最终**：鲨 16（保留鱼 6 / 豚 11），waveEvery 16 | **89.5%** | **62.3%** | **27.2** | **31.80 / 34.26** | **107.84 / 107.66** | **1.0/2.0** | **0** | **达标，定稿** |

（每档独立产物：`docs/性能/P18-B6R/iterations/results-t*-648.json`、`summary-t*-648.json`、`t*.log`；基线：`results-before-648.json`、`summary-before-648.json`；定稿另存：`results-after-648.json`、`summary-after-648.json`。）

### 1.2 最终保留的改动（共 3 文件，全部显式可读）

| 文件 | 配置/函数 | 改前 | 改后 | 作用 |
|---|---|---:|---:|---|
| `js/game.js` | `_seedOpeningPack()` 开局鱼群 | 12 条（四弹道 130/165px 各 2 + 前簇 2×2） | **8 条**（四弹道 130px 各 1 + 前簇 2×2） | 回收 A2 前 90s 额外鱼群/经验；仍保留 4 弹道与前方两簇，3s 镜头内有鱼群 |
| `js/config.js` | `progression.orb.earlyMagnetBonus` | 80（前 40s 半径 210） | **40**（前 40s 半径 170） | 回收 A2 前段过宽吸附，仍保留 40px 前段辅助 |
| `js/content.js` | `FEEL.growth.earlyLevelMul` | `[0.72,0.81,0.92,0.85,0.85,0.65,0.65,1.35,1.35]` | **`[0.72,0.83,0.92,0.85,0.85,0.85,0.85,1.35,1.35]`** | 回收 A2 前/中段送经验：Lv2→3 门槛 46→47，Lv6→8 门槛回到 0.85 折扣 |
| `js/config.js` | `shark.damage` | 12（B6 已 10→12） | **16** | 三段前摇 2.2s/0.95s/0.55s、落点固定不追踪的可躲撕咬（P18-INT 区间 14–16 内） |
| `js/config.js` | `fish.touchDamage` | 5（B6 已 4→5） | **6** | 鱼群冲刺前摇 0.36s 可横切（试过 7 会过冲，保留 6） |
| `js/config.js` | `fish.kinds.puffer.puff.damage` | 9（B6 已 7→9） | **11** | 2.2s 鼓胀引信 + 96px 半径未改（试过 12 过冲，保留 11） |
| `js/config.js` | `items.waveEvery` | 20（B6 已 23→20） | **16** | 只补偿有道具臂续航（无道具臂 `maxCarry=0` 不拾取；本轮 89.5 / 62.3） |

说明：
- 以上数值全部是游戏内可见反馈对应的配置（伤害飘字/受击、鱼群/河豚/鲨鱼前摇、道具波），不存在隐藏概率、暗改随机数或未公开的判定改动。
- 未改 `CONFIG.pressure`、`spawnRate`、`cap`、精英词缀与 BOSS 伤害；未改 B3 预警时长；未改 B6「最低留 1 点」；未改 C4/D4；未改 `js/pixelfx`。
- 改动后的 648 联合指纹：`10e31f9c5272817e3af0d4e9f2b0bf7ad060a7f861876290d8c2dacee1655237`（101 文件）；改前：`9a6ac6ac1fbc163ce65848503620520799fccfc0782ba428e5ef21871afacb58`。

### 1.3 为什么优先动 A2 且保住了节奏

- t1 只回收 A2 的开局鱼群与磁吸，首升级从 27.01/28.63s 推到 30.54/34.00s，仍在 25–40s；有道具胜率直接回到 91.0%。说明 A2「前 90 秒送鱼群/送吸附」确实是主要增量来源。
- t2 回收 A2 经验曲线前/中段，首升级 31.23/34.63s、首进化 109.69/105.73s，仍守住 25–40 / 80–110 窗口；再压 XP 会让 items 首进化超过 110s，因此在此停手，改从第二层可躲伤害回收（t3）。
- t1–t10 全部首升级均值都落在 25–40s、首进化均值都落在 80–110s、面板 1.0 / 选择 2.0、错误 0。

---

## 2. 改前 → 改后（648 全量）

- 改前：`results-before-648.json` / `summary-before-648.json`（tag `b6r-before`，219.0s，0 错误）
- 改后：`results-after-648.json` / `summary-after-648.json`（tag `b6r-t10`，210.0s，0 错误）
- 可读报告：`REPORT-648-before.md`、`REPORT-648-after.md`；对比：`COMPARE-before-vs-after.md`

| 指标 | 改前 | 改后 | delta |
|---|---:|---:|---:|
| 有道具胜率 | 96.6%（313/324） | **89.5%（290/324）** | −7.1pp |
| 无道具胜率 | 82.1%（266/324） | **62.3%（202/324）** | −19.8pp |
| 依赖差 | 14.5pp | **27.2pp** | +12.7pp |
| items 流派极差 | 6.2pp | 5.0pp | −1.2pp |
| noitems 流派极差 | 14.8pp | **19.8pp** | +5.0pp（残留，见 §7） |
| 首次自然升级均值（items/no） | 27.01 / 28.63s | 31.80 / 34.26s | +4.79 / +5.63s |
| 首次进化均值（items/no） | 104.96 / 103.55s | 107.84 / 107.66s | +2.88 / +4.11s |
| 单级面板 / 选择 | 1.0 / 2.0 | **1.0 / 2.0** | 0 |
| 平均等级 / 时长（items） | 9.61 / 178.13s | 9.06 / 172.54s | −0.55 / −5.59s |
| 平均等级 / 时长（noitems） | 9.40 / 168.91s | 8.44 / 155.02s | −0.96 / −13.89s |
| 死亡 Top5（noitems，失败 122 局） | fish19 / puffer12 / shark11 / angler8 / eel6 | fish58 / shark24 / puffer16 / angler10 / eel8 | 全部为可躲攻击 |
| 160s 前死亡占比（noitems） | 91.4% | 83.6% | −7.8pp |
| 错误 | 0 | **0** | 0 |

改后无道具死因全部集中在有前摇/预警的可躲攻击：`fish` 鱼群接触/冲刺、`shark` 三段水纹、`puffer` 2.2s 鼓胀、`angler` 0.7s 诱灯红圈、`eel` 0.72s 电弧；`surge/corrosion` 保持 B6 最低留 1 点、不直接击沉，本批无它们致死的记录。

---

## 3. pass-2 10 局实打（质量复核）

详见 [`PASS2-10-GAMES.md`](PASS2-10-GAMES.md)，要点：

- 驱动：`tools/play10.py`（Playwright + 与 648 相同的 `harness.html`/`__sim.run`，只读包装采集逐帧伤害/选卡/道具/技能/结算），10/10 复跑结果与 648 精确一致，0 错误。
- 选局：从最终 648 固定规则取 5 个 noitems 失败（覆盖 fish/shark/puffer/angler/eel 五种死因）+ 5 个胜利（2 items + 3 noitems，覆盖四流派与多张海图）；原始 trace 在 `pass2-play10/`。
- 5 次死亡（game-01..05）：全部给出完整时间线；最后一击分别为梭鱼冲刺 5（前摇 0.36s）、鲨鱼破水 18（逼近 2.2s+突进 0.95s）、河豚引信 11（鼓胀 2.2s/96px）、鮟鱇脉冲 3（红圈 0.7s）、电鳗电击 4（蓄电 0.72s）；每条链路都能指出具体的可规避失误（贴珊瑚、技能冷却卡点、连续吃铁甲/电鳗、涌流后未开无敌等），**死得明白**。
- 5 次胜利（game-06..10）：都有明确构筑/资源理由（双进化+18 次道具拾取/17 次使用；无进化但 3 次修理包稳住；无道具/无进化靠应急浮力+绕行撑到 3:00；三进化召唤流杀 BOSS；鲸歌/水雷流低血反杀 BOSS），**赢得有理由**。
- 10 局节奏：首升级均值 31.92s / 中位 30.54s（9/10 在 25–40s，最慢 42.75s 为孤例）；所有有进化局首进化 80.06–109.70s；0–30s 每 10 秒击杀 6–23 只，8/10 最长无击杀 ≤6s（最长 7.53s，为 harness bot 0s 开大清掉开局鱼群后的下一批到达间隔，见文档说明）。

---

## 4. 禁止项核对

| 约束 | 核对结果 |
|---|---|
| B3 预警时长 | 未改 `js/content.js` 的 `BIOME_BOSSES[*].telegraph/riseTime/enrageTelegraph/warning`、未改 `FISH_AI` 任何前摇、未改 `js/fish.js` 预警逻辑 |
| B6 反制性改造（最低留 1 点船体） | 未改 `js/game.js` 涌流/腐蚀的 `Math.max(1, …)` 与无敌帧免除；未改 `js/runEvents.js`、`js/mapbiome.js` |
| C4 双人机制 | 未改 `js/modes.js` / 联机相关 |
| D4 存档 | 未改 `js/storage.js` / 存档键 / 迁移逻辑 |
| 不改玩法判定与数值编码 | 仅改 §1.2 7 项显式难度/节奏数值与开局鱼群布置；未动 boss 扇区/命中判定/鱼种概率权重/随机流 |
| 隐藏数值/暗改概率 | 无：所有调参显式列在 §1.2 与 `js/config.js`/`js/content.js`/`js/game.js` 注释中；伤害/道具在局内可见，未改 `_spawn*` 概率或注入随机 |
| 前后同机同口径 | 均本机 `/opt/google/chrome/chrome` headless、960×540、4 workers、同 `run_sim.py`/`harness.html`、81 种子、同 `Game.update(1/30)` |

---

## 5. 门禁（证据在 `evidence/`）

| 门禁 | 命令 | 结果 |
|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 101 文件；模块图 101 文件 / 237 import，缺失 0；重编译/console 扫描 SKIPPED（无 `douyinide`） |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS**：33 项 / 失败 0 |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：257 文件 / 3.30 MB（上限 4.00 MB） |
| P18 新内容门禁 | `python3 tools/p18_gate.py` | **PASS 18 / FAIL 0 / BLOCKED 3**（3 项为未合入分支 A4/B1/B4/C1/C4 占位，与基线一致） |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 554 项 / 失败 0 项**（完整档，EXIT=0，21m35s；见 `evidence/regress-full.txt`） |
| 648 全量 | `python3 tools/sim/run_sim.py --tag b6r-t10 --out docs/性能/P18-B6R/results-after-648.json --workers 4` | **648/648，0 错误**（改前/改后均 0） |

> 模拟器重编译/console 扫描、真实 AppID、真机帧率/触控/真人试玩仍为环境 BLOCKED（无 `douyinide`/外部受试者），未伪造 PASS。

---

## 6. 复跑命令

```bash
# 0) 恢复基线（bundle）
git fetch /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R/P18-B6R.bundle \
  'refs/heads/*:refs/heads/*'
git checkout deliver/P18-B6R

# 1) 648 改后全量（同机同口径；约 3.5 分钟）
python3 tools/sim/run_sim.py --tag b6r-t10 \
  --out docs/性能/P18-B6R/results-after-648.json --workers 4
python3 tools/sim/report648.py --summary docs/性能/P18-B6R/summary-after-648.json \
  --out docs/性能/P18-B6R/REPORT-648-after.md
python3 tools/sim/compare648.py \
  --before docs/性能/P18-B6R/summary-before-648.json \
  --after docs/性能/P18-B6R/summary-after-648.json \
  --out docs/性能/P18-B6R/COMPARE-before-vs-after.md

# 2) pass-2 10 局逐帧实打（只读包装）
python3 docs/性能/P18-B6R/tools/play10.py \
  --games docs/性能/P18-B6R/tools/play10-games.json \
  --out docs/性能/P18-B6R/pass2-play10

# 3) 门禁
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
node server/package-check.mjs
python3 tools/p18_gate.py
python3 tools/regress/run.py
```

---

## 7. 残留与后续建议

1. **无道具流派极差 19.8pp**（gunner 48.1% / summon 66.7% / control 67.9% / newgear 66.7%），高于 P18-INT 报告里的 AC-NUM-04 参考线 15pp；基线为 14.8pp，本轮难度上调后 gunner 对伤害更敏感。任务卡目标未列此项，且四人流派胜率都在可玩区间（48–68%）；若需要收进 ≤15pp，建议后续单独专项调 gunner 或船长机（不在本轮硬改，以免破坏已对齐的 648 总量）。
2. **首次进化均值 107.84 / 107.66s**，已贴近 80–110 窗口上沿（中位 102.77 / 103.47s，分布另有尾部 >110 的局）。后续若再压 XP 曲线会越过 110，需要先用进化卡权重/卡池专项评估，不可直接再上调 `earlyLevelMul`。
3. **10 局中有 2 局 0–30s 最长无击杀略超 6s（6.03s、7.53s）**：已定位为 harness bot 在 0s 开大秒清开局鱼群后的等鱼间隔；每 10s 击杀数最少 6，无 10 秒级空窗。若按 A2 专用驱动口径（前 10s 不放技能）复核，建议在 D5 真人试玩时补一次同类采样。
4. **未改的既有环境 BLOCKED**：`douyinide` 模拟器重编译/console 扫描、真实 AppID、真机帧率/触控/录音/录屏、5 名真人/新玩家体验样本（D5 负责）——本轮未伪造。
5. **远端 push 401**：按约定未重试、未把 token 写入任何文件，交付走共享盘 bundle（`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R/P18-B6R.bundle`）。
