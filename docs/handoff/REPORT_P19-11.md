# 怒潮 P19-11 · 648 四窗口校准与稳定候选交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（PAT 仅走临时 `GIT_ASKPASS`，未落盘、未进 remote URL / commit / 报告 / 日志）
- 基线：`p19/integration` @ `5c6d1a4`（P19-INT4，内容冻结）
- 交付分支：`deliver/P19-11`，最终代码提交 `09c3b8a`（`09c3b8a064b4f3e204c671486f20b73e405184aa`）
- 代码/仿真联合指纹（最终 648）：`4bc74fa28429268a96ddf1d3cabd502ce8de6b7f72e4296fc2415c49b5be59f3`（111 文件，`dirty=false`，HEAD `09c3b8a`）
- 仓内证据：`docs/性能/P19-11/`（`results-p19-11-648.json`、`summary-p19-11-648.json`、`REPORT-648-p19-11.md`、`evidence/`）
- 可玩包：`/workspace/ocean-playable-p19.zip`（v4）

## 0. 一句话结论

**最终 648 四窗口全过**：items **90.1%**（89–93）、noitems **62.3%**（59–63）、依赖差 **27.8pp**（≤30）、流派极差 **4.9 / 8.6pp**（≤15），0 错误；首升级 **21.18 / 23.31s**（≤25s）、首进化 **65.19 / 66.23s**（≤80s）、90s 前进化率 **92.9% / 92.9%**（≥70%）均未退。仅改动 4 个既有生存/容错开关（`shark.cooldown`、`ship.regen`、`ship.lastStand`、有道具臂补偿 `items.ghostInvincible`），未新增系统、未加货币、未改 P19 演出/异象/奇观。图鉴旧档退役条目已补可见「已退役」徽标。可玩包 v4 已重打并完成离线完整一局与 5 段 × 三视口截图。

## 1. 改动表（每项含设计意图与预期位移）

### 1.1 数值校准（`js/config.js`）

| 变量 | 改前 | 改后 | 设计意图 | 预期位移 |
|---|---:|---:|---|---|
| `shark.cooldown` | 19 | **16** | 鲨鱼是无道具臂首要死因（INT4 noitems 失败 43.8%，最终 40.2%）。缩短两次可躲三段袭击的间隔，提高精英/早期压力，主要作用于无道具臂。 | noitems 明显下降；items 小幅下降，由幽灵帆补偿对冲。 |
| `ship.regen` | 0.365 | **0.26** | 基础被动回复是两臂共享的「无道具续航」。180s 累计少回约 19 点船体，无道具臂没有修理/救生筏兜底，受此影响更大。 | noitems 明显下降；items 小幅下降。 |
| `ship.lastStand.hp` / `invincible` | 0.32 / 0.9 | **0.26 / 0.8** | 收窄 2:15 后每局一次的免费保命（回血与无敌帧），压低无道具臂末段容错；不改触发时刻 `from:135`，保留末段可读救场。 | 两臂小幅下降，noitems 略多。 |
| `items.ghostInvincible` | 7.0 | **12.0** | **有道具臂专属补偿**：幽灵帆只在宝箱区定点刷新且需拾取，无道具臂 `maxCarry=0` 永不触发；延长虚影脱离窗口，把 items 从 89.2 抬回 90.1。 | items +约 1pp；noitems 0（确定性不变）。 |

- 未改动：`shark.damage`（保持 16）、`run.hullPatchAt/Heal`（保持 `[60,120]` / 10.5%）、`ship.attrition`（保持 1.35 / -0.48）、`weapons.frost.guard`、经验/进化门槛、武器/鱼/BOSS/道具数值表、P19 演出/异象/奇观。
- 文案同步：`js/codexdata.js` 幽灵帆规则 `7 秒虚影 → 12 秒虚影`；`js/game.js` 仅更新过期注释。`check:text` 33/0。

### 1.2 图鉴退役条目「已退役」徽标（补 P19-10 留口）

| 文件 | 改动 |
|---|---|
| `js/menu.js` | 图鉴 0–3 页签在旧档确实拥有退役条目时，填充「档案 · 旧船坞（历史内容）」分组；用 `drawTag(..., { tone:'danger' })` 画清晰红色「已退役」徽标；新档无退役记录时不展示任何退役卡。窄屏旧档旧船坞行数增多时优先收紧行距（2px）保住 28px 行高，320×568 也不截断徽标。 |
| `js/archive.js` | `ALLOWED.weapons` 补 `RETIRED_PASSIVE_ORDER`、`ALLOWED.items` 补 `RETIRED_ITEM_ORDER`，旧档历史 key（`draught` / `sonar`）读档不再被规范化丢弃，可进入旧船坞并显示徽标；`progressOf` 仍只统计活跃项（11 被动 / 15 道具 / 13 进化）。 |
| `js/codexdata.js` | `entryView('evolutions', id)` 对退役进化返回 `cat='已退役'`、`stats='<from> · 已退役'` 与原 lore（此前误返回 `cat='进化'`、空 lore）。 |

## 2. 324 迭代记录（每轮一次 1–2 变量）

> 口径说明：
> - `t1–t13`：**324 = 81 种子 × 2 流派（control/newgear，覆盖无道具最高/最低）× 2 臂**，用于快速同时看双臂方向；基线同子集为 items 91.4%（148/162）、noitems 76.5%（124/162）。
> - `t14–t22`：**324 = 81 种子 × 4 流派 × 单臂**（先 noitems 全流派校准，再 items 全流派复核）；t8/t10 为 items 单臂 162 补充探针。
> - 全部 0 错误。

| 轮 | 改动 | items | noitems | 备注 / 判定 |
|---|---|---:|---:|---|
| 基线 | INT4 子集（control/newgear） | 91.4% | 76.5% | 参考 |
| t1 | 去掉 2:00 自修（`hullPatchAt [60,120]→[60]`） | 87.0% | 69.8% | items 掉出下界，回退 |
| t2 | 鲨鱼伤害 16→18 | 92.0% | 72.2% | 有效但幅度不足 |
| t3 | 鲨鱼伤害 18→20 | 92.0% | 72.2% | 18→20 平台，回退伤害 |
| t4 | t3 + 鲨鱼冷却 19→16 | 88.3% | 63.0% | noitems 方向强；items 略低 |
| t5 | 回退鲨鱼；regen 0.365→0.25 | 92.0% | 72.2% | 有效且不伤 items |
| t6 | regen 0.25→0.15 | 86.4% | 59.9% | 过强、流派差 21.0pp |
| t7 | 鲨鱼 20/16 + regen 0.30 | 88.9% | 62.3% | 接近，items 差 1 胜 |
| t8 | t7 + 修理包 0.9→1.0（items 162） | 88.9% | — | 无位移，回退 |
| t9 | t7 + 鲨鱼冷却 16→17 | 85.2% | 67.9% | 非单调，回退 |
| t10 | t7 + 幽灵帆 7→10s（items 162） | 91.4% | — | 有道具臂 +2.5pp |
| t11 | t10 + lastStand 0.20/0.7 | 90.7% | 59.9% | gap 30.8 略超 |
| t12 | t10 + lastStand 0.26/0.8 + 幽灵帆 9s | 90.1% | 61.1% | 子集四窗口全过 |
| t13 | t12 同代码跑 gunner/summon | 87.0% | 52.5% | 合并四流派仅 88.6/56.8，**发现子集偏乐观** |
| t14 | 回退鲨鱼至 16/19；regen 0.18 + lastStand 0.26/0.8 + 幽灵帆 10s（noitems 324） | — | 64.5%（极差 16.1） | 过易、极差略宽 |
| t15 | t14 + 鲨鱼冷却 18 | — | 64.5%（16.0） | 无位移 |
| t16 | t14 + lastStand 0.20/0.7 | — | 60.5%（18.5） | 过易解决但极差超 |
| t17 | t14 + 腐蚀 dps 1.35→1.70 | — | 44.4%（16.0） | 过强，回退 |
| t18 | t14 + 寒潮 guard→0 | — | 64.8%（17.3） | 无有效位移，回退 |
| t19 | t14 + 鲨鱼冷却 19→16 | — | 51.9%（13.6） | 极差收窄，需回调 regen |
| t20 | t19 + regen 0.18→0.26 | — | **62.3%（8.6）** | noitems 入窗、极差达标 |
| t21 | t20 配置跑 items 324（幽灵帆 10s） | **89.2%（7.4）** | — | items 压线下界 |
| t22 | t20 + 幽灵帆 10→12s（items 324） | **90.1%（4.9）** | — | **定稿**（noitems 不受影响） |

定稿配置（`t22`）：`shark.cooldown 16`、`shark.damage 16`、`regen 0.26`、`lastStand {from:135,hp:0.26,invincible:0.8}`、`items.ghostInvincible 12.0`。

## 3. 最终 648 四窗口（内容冻结后唯一一次全量，`dirty=false`）

命令：

```bash
python3 tools/sim/run_sim.py --tag p19-11-final --out /tmp/p19-11/final2/results-final-648.json --workers 4
```

- 口径：81 种子 `sim1..sim81` × 4 流派 × 2 臂 = 648 局；960×540；`/opt/google/chrome/chrome` headless；`Game.update(1/30)`；4 workers；耗时 262.3s；0 错误。
- git：`09c3b8a064b4f3e204c671486f20b73e405184aa`，branch `deliver/P19-11`，**`dirty=false`**；联合指纹 `4bc74fa2…5be59f3`（111 文件）。
- 全局去重核心构筑：454。

| 窗口 | 目标 | items | noitems | 判定 |
|---|---:|---:|---:|---|
| 胜率 | 89–93% / 59–63% | **90.1%（292/324）** | **62.3%（202/324）** | **PASS / PASS** |
| 依赖差（items − noitems） | ≤30pp | **27.8pp** | — | **PASS** |
| 流派极差 | ≤15pp | **4.9pp** | **8.6pp** | **PASS / PASS** |

### 3.1 节奏与流派

| 指标 | items | noitems |
|---|---|---|
| 首次自然升级（均值 / 中位） | 21.18s / 20.58s | 23.31s / 22.71s |
| 首次升级面板（含 6s 开局卡） | 6.01s / 6.01s | 6.01s / 6.01s |
| 首次进化（均值 / 中位，命中局） | 65.19s / 60.92s（323/324） | 66.23s / 62.62s（313/324） |
| 90s 前已进化率 | **92.9%（301/324）** | **92.9%（301/324）** |
| 单级面板 / 选择次数 | 1.0 / 2.0 | 1.0 / 2.0 |
| 平均等级 / 平均时长 | 9.20 / 174.26s | 8.72 / 157.90s |
| 核心构筑（去重） | 243 | 257 |
| 进化覆盖（≥1 / ≥2 次；均值） | 323/324；184/324；1.73 | 313/324；153/324；1.53 |
| 错误（console/page/HTTP） | 0 | 0 |

流派胜率：

| 流派 | items | noitems |
|---|---:|---:|
| gunner | 88.9%（72/81） | 65.4%（53/81） |
| summon | 87.7%（71/81） | 65.4%（53/81） |
| control | 92.6%（75/81） | 56.8%（46/81） |
| newgear | 91.4%（74/81） | 61.7%（50/81） |
| 极差 | 4.9pp | 8.6pp |

死因 Top5：items `fish 8 / shark 8 / puffer 4 / angler 3 / eel 3`；noitems `shark 49 / fish 20 / puffer 16 / angler 12 / eel 10`。

## 4. 门禁

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 111 文件；模块图 111 文件 / 288 import，缺失 0 | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS**：33 项 / 0 失败 | `evidence/check-text.txt` |
| 单一数据源 | `node tools/check_single_source.mjs` | **PASS**：全部通过 | `evidence/check-single-source.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：269 文件 / 3.77 MB（≤4.00 MB） | `evidence/check-pack.txt` |
| P18 门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt`、`p18-gate.json` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0**（完整档，含 20 局混合模式、Monkey、连续 10 局） | `evidence/regress-full.txt` |
| P19-10 三视口探针 | `python3 docs/handoff/P19-10/tools/probe_p19_10.py` | **PASS 44/44** | `evidence/p19-10-probe.json` |
| P19 扩展探针 | `python3 docs/性能/P19-INT2/probes/p19_ext_probe.py` | **PASS 36/36** | `evidence/p19-ext-probe.json` |
| 退役徽标探针 | `python3 docs/handoff/P19-11/tools/verify_retired_badge.py` | 新档 0 退役卡；旧档 0–3 页签均出现「已退役」徽标与旧船坞分组 | `evidence/retired-badge-probe.txt` |

## 5. 可玩包 v4、离线完整一局、5 段截图

构建命令：

```bash
ESBUILD=<esbuild 0.28.2> node docs/handoff/P19-01/tools/build-playable.mjs \
  --out-dir /tmp/p19-11/pkg2 --version 09c3b8a064b4f3e204c671486f20b73e405184aa \
  --label "P19-11 v4" --from deliver/P19-11
```

| 产物 | 字节数 | sha256 |
|---|---:|---|
| `/workspace/ocean-playable-p19.zip`（v4，桌面离线单文件包） | **2,065,858 B** | **`ed8ab1e2003378a5c72a7bde415392f5e1259298f65743672402ec29cae152c0`** |
| 包内 `ocean-roguelike.html` | 3,727,606 B | `25ba8224a950cf95ef7e131ec309fbcaa8e87f41a231165a93df4e6cfdfc9668` |
| `ocean-roguelike-p19-minigame.zip` | 1,961,952 B | `ae7be9fc49a8846d000fd735092b9e7266c397f02b20bf48152b5eb686eddddd` |

- 包内容：`ocean-roguelike.html`、`README.md`、`玩家可见更新.md`、`start-windows.bat`、`start-macos.command`（755）、`start-linux.sh`（755）；manifest 标记 `packageVersion: "P19-11 v4"`、`builtFrom: "deliver/P19-11"`、版本 `09c3b8a…`。证据：`evidence/playable-manifest.json`。

### 5.1 离线完整一局（解压后的包内 HTML，`file://` 离线）

`python3 docs/handoff/P19-11/tools/verify_clean_run_v4.py --html /tmp/p19-11/clean2/ocean-playable-p19/ocean-roguelike.html --out-json docs/性能/P19-11/evidence/clean-run-v4.json`（种子 `p19firstrun5`；默认 `p19firstrun` 在 145.1s 败于 Boss 窗口，同样 0 错误，本证据取可通关种子证明完整闭环）

- **PASS**：`ok=true`、`win=true`、`time=180.0s`、score 11200、Lv 9、击杀 736、进化 2 次（连环炮阵 / 深渊拖网）、Boss `reef`（t=140s）、首次自然升级面板 6s、首次进化 62.1s（深渊拖网）；**0 错误、0 外网请求**（唯一请求为 `file://…/ocean-roguelike.html`）。证据：`evidence/clean-run-v4.json`。

### 5.2 5 段截图（解压后的包内 HTML，5 场景 × 三视口 = 15 张，0 报错）

- 场景：`menu`（主菜单）、`levelup`（升级卡池）、`codex`（图鉴·进化页签，旧档显示「档案 · 旧船坞（历史内容）」与红色「已退役」徽标）、`first-evolve`（首次进化「连环炮阵」）、`result`（结算）。
- 视口：320×568 / 390×844 / 1280×720；文件名 `P19-11_09c3b8a_<scene>_<WxH>.png`，位于 `docs/性能/P19-11/evidence/package-shots/`，manifest 见 `screenshots-manifest.json`（15/15 无 console/page 错误与错误浮层）。
- 320 窄屏旧船坞 3 条退役进化全部可见，徽标未被底部截断（`codex_320x568.png`）。

## 6. Tag 与推送证明

- 四窗口全过 → 创建并推送 tag `p19-rc1`（annotated tag 对象 `0942d67`，剥离后指向最终代码提交 `09c3b8a`）；`deliver/P19-11` 与 `p19/integration` 均非 force 推送，未推 `main`。
- `git ls-remote` 证明（代码提交 `09c3b8a` 推送后采集；随后仅追加本报告与证据的 docs-only 提交，不改 `js/**` 与联合指纹）：

```text
09c3b8a064b4f3e204c671486f20b73e405184aa	refs/heads/deliver/P19-11
09c3b8a064b4f3e204c671486f20b73e405184aa	refs/heads/p19/integration
0942d678ff04946731818a468ff6f3898d7c7d56	refs/tags/p19-rc1
```

- tag 剥离验证：`git rev-parse p19-rc1^{commit}` → `09c3b8a064b4f3e204c671486f20b73e405184aa`。

## 7. 残余 / 说明

1. 无 `douyinide`：build-gate 模拟器重编译/console 扫描按 `--skip-sim` SKIPPED；无真机触控与真人试玩，未伪造 PASS。
2. 离线完整一局默认种子 `p19firstrun` 在 145.1s 败于 Boss 窗口（0 错误）；v4 证据改用可通关种子 `p19firstrun5`（180s 胜利）。两者均为完整结算。
3. 旧档图鉴旧船坞在 320 窄屏最多稳定展示当前 3 条退役进化；若旧档同时含全部 9 条退役进化，仍受无滚动列表高度限制（P19-10 既有结构，未新增滚动系统）。
4. 图鉴新档不展示退役卡；旧档仅在确有历史记录时展示并标「已退役」，避免玩家找不存在的卡。
