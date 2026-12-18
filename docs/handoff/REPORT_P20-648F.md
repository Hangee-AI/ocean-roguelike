# 怒潮 P20-648F · p20-rc2 最终 648 平衡钉死与交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：tag **`p20-rc2`** → commit **`57476088a9e6a3a97fd50ac9813ec3e106ff8cab`**（`5747608`，P20-INT7 / P20-14 合流后）
- 交付分支：`deliver/P20-648F`（从 `p20-rc2` 切出；仅新增本报告与 `docs/review/p20/P20-648F/` 证据，不改 `js/**`、`assets/**`、`tools/**`、`project.config.json`）
- 648 运行时代码：HEAD `57476088a9e6a3a97fd50ac9813ec3e106ff8cab`，branch `deliver/P20-648F`，**`dirty=false`**
- 648 联合指纹：**`fa16bfa923d453c262f8610a37e827504b5c5c5db52ecb5cecc29857432cf2ed`**（121 文件）
- 证据目录：`docs/review/p20/P20-648F/`
- PAT 仅通过临时 `GIT_ASKPASS` 使用（Username→`x-access-token`，Password→token），未落盘、未进 remote URL / commit / 报告 / 日志；未 push `main`、未 force、未动任何 tag。

## 0. 一句话结论

**P20-rc2 四窗口全过**：items **90.1%**（89–93）、noitems **62.3%**（59–63）、依赖差 **27.8pp**（≤30）、流派极差 **4.9 / 8.6pp**（≤15）、**0 错误 / 0 卡死**。与 P19-11 定稿 648 **逐局逐字段完全一致（648/648 局 0 差异）**；`js/config.js` blob 相同、851 个叶字段 0 差异，其余玩法数据模块逐文件一致，P20 全套美术/UI 与 P20-14 热区修复未改玩法数值与判定。五道指定门禁全部 PASS。因结果全在窗口内，**未做任何数值调整、未改任何代码**。

## 1. rc2 与 P19-11 玩法数值逐字段 diff 结论

对比对象：`p19-rc1`（P19-11 定稿 `09c3b8a064b4f3e204c671486f20b73e405184aa`）↔ `p20-rc2`（`57476088a9e6a3a97fd50ac9813ec3e106ff8cab`）。

| 检查项 | 方法 | 结论 |
|---|---|---|
| `js/config.js` | `git rev-parse <rev>:js/config.js` + `git diff` | **完全一致**：两侧 blob 均为 `c410e63271ff17b09892f29331d48fd6bc2f75a0`，diff 0 行 |
| `js/config.js` 逐字段 | Node ESM 导入后 851 个叶字段 JSON 逐项比较 | **851 / 851 一致，diffs = 0**（含 P19-11 定稿 `shark.cooldown=16`、`shark.damage=16`、`ship.regen=0.26`、`ship.lastStand`、`items.ghostInvincible=12` 及经验/进化/武器/道具/鱼/BOSS 全部数值） |
| 玩法数据/规则模块 | `git diff --quiet p19-rc1 p20-rc2 -- <file>` | **36 个模块全部字节一致**：`content/codexdata/fauna/statuses/statusConfig/mapgen/modes/shipdefs/shipRules/rng/director/achievements/career/mastery/challenges/daily/anomalies/endgame/longline/spectacles/tide/trials/shark/seabed/sea/seagl/sealife/worlddata/worldsave/meta/endless/islesgold/biomegold/pvp/rules/pvp/sim` 等 |
| 其余 `js/**` 改动 | 逐文件 diff 复核（42 个既有文件 + 10 个新增） | 均为**表现/UI 层**：设计系统与字体（`design/*`、`fonts.js`、`p20atlas.js`、`uikit.js`、`transition.js`）、绘制/版式/音效（`hud/menu/result/worldmap/artstyle/audio/...`），以及 `game.js` 暂停/转场/音效/拾取物绘制、`levelup.js` 卡面布局、`ship.js` 五船外观、`fish/weapons/cannon` 弹道木刻、`boss/biomeBoss/mapbiome/mapstyle` 预警与肖像绘制；`CONFIG.*` 引用变更只取显示颜色/名称，未改读取数值 |
| P20-14（`p20-rc1` → `p20-rc2`） | `git diff p20-rc1 p20-rc2 -- js` | 仅 `game.js` 竖屏暂停热区 1 行 + `hud.js`/`menu.js`/`result.js` 热区/重叠修复 + 5 张 UI 快照；无玩法改动 |
| 仿真驱动 | `git diff --stat p19-rc1 p20-rc2 -- tools/sim` | 空（`run_sim.py` / `harness.html` 无改动） |

**结论：rc2 与 P19-11 的玩法数值逐字段一致。** 本次 648 的作用是「验证 P20 全套美术与 UI（含 P20-14）未影响平衡」；实测 648 局原始结果与 P19-11 逐局逐字段一致（见 §4），该结论已被运行结果二次坐实。证据：`diff-check-p19-11-vs-rc2.txt`。

## 2. 完整 648（一次跑完，`dirty=false`）

命令：

```bash
python3 tools/sim/run_sim.py --tag p20-648f \
  --out /tmp/p20-648f/results-p20-648f-648.json --workers 4
```

- 口径：81 种子 `sim1..sim81` × 4 流派（gunner/summon/control/newgear）× 2 臂（items/noitems）= **648 局**；960×540；`/opt/google/chrome/chrome` headless；`Game.update(1/30)`；4 workers。
- 时间：2026-12-19 04:00:09 → 04:04:04（**235.2s**）；648 局全部完成。
- 指纹：`fa16bfa923d453c262f8610a37e827504b5c5c5db52ecb5cecc29857432cf2ed`（121 文件）；git HEAD `57476088a9e6a3a97fd50ac9813ec3e106ff8cab`，branch `deliver/P20-648F`，**`dirty=false`**。
- 错误 / 卡死：**0 / 0**（`ok=false` 0 局、缺 `duration` 0 局、`errs` 总数 0）；全局去重核心构筑 **454**。

| 窗口 | 目标 | P19-11 定稿 | P20-rc2 实测 | 变化 | 判定 |
|---|---:|---:|---:|---:|---|
| items 胜率 | 89–93% | 90.1%（292/324） | **90.1%（292/324）** | 0.0pp | **PASS** |
| noitems 胜率 | 59–63% | 62.3%（202/324） | **62.3%（202/324）** | 0.0pp | **PASS** |
| 依赖差（items−noitems） | ≤30pp | 27.8pp | **27.8pp** | 0.0pp | **PASS** |
| 流派极差 items / noitems | ≤15pp | 4.9 / 8.6pp | **4.9 / 8.6pp** | 0.0pp | **PASS** |
| 错误 / 卡死 | 0 | 0 / — | **0 / 0** | 0 | **PASS** |

流派胜率：

| 流派 | items | noitems |
|---|---:|---:|
| gunner | 88.9%（72/81） | 65.4%（53/81） |
| summon | 87.7%（71/81） | 65.4%（53/81） |
| control | 92.6%（75/81） | 56.8%（46/81） |
| newgear | 91.4%（74/81） | 61.7%（50/81） |
| 极差 | 4.9pp | 8.6pp |

## 3. 首升级 / 首进化 / 90s 前进化率 / 错误数

| 指标 | items（n=324） | noitems（n=324） |
|---|---:|---:|
| 首次自然升级 中位（均值） | **20.58s**（21.18s） | **22.71s**（23.31s） |
| 首次升级面板（含 6s 开局卡）中位 | 6.01s | 6.01s |
| 首次进化 中位（均值，命中局） | **60.92s**（65.19s，323/324） | **62.62s**（66.23s，313/324） |
| **90s 前已进化率** | **92.9%（301/324）** | **92.9%（301/324）** |
| 平均等级 / 平均时长 | 9.20 / 174.26s | 8.72 / 157.90s |
| 核心构筑（去重） | 243 | 257 |
| 进化覆盖（≥1 / ≥2；均值） | 323/324；184/324；1.73 | 313/324；153/324；1.53 |
| 错误数 | **0** | **0** |

死因 Top5（与 P19-11 一致）：items `fish 8 / shark 8 / puffer 4 / angler 3 / eel 3`；noitems `shark 49 / fish 20 / puffer 16 / angler 12 / eel 10`。

> 90s 前已进化率口径：`firstEvoAt != null && firstEvoAt <= 90` 的局数 / 该臂总局数（324）；与 P20-13 报告口径一致。明细见 `metrics.json`。

## 4. 与 P19-11 / P20-13 的逐局比对

| 对比 | 结果 |
|---|---|
| P20-rc2 648 vs P19-11 定稿 648（`09c3b8a`） | **648/648 局逐字段 0 差异**；`arms` 汇总块深度相等 `True`；依赖差 27.8 vs 27.8；错误 0 vs 0 |
| P20-rc2 648 vs P20-13 648（`ce61b35`，code `fd3e590`） | 四项窗口、流派、节奏、死因逐项一致（P20-13 的 `arms` 块与 P19-11 深度相等） |
| 指纹差异说明 | P19-11 指纹 `4bc74fa2…5be59f3`（111 文件）→ rc2 `fa16bfa9…2cf2ed`（121 文件）：仅因 P20 新增 10 个 UI/设计系统文件及既有表现层文件内容变化；玩法数值与仿真驱动未变 |

证据：`compare-p19-11.txt`、`metrics.json`、`results-p20-648f-648.json`、`summary-p20-648f-648.json`、`REPORT-648-p20-648f.md`、`sim-648.log`。

## 5. 门禁（全部在 rc2 代码树上复跑）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 121 文件；模块图 121 文件 / 346 条本地 import，缺失 0 | `build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：主包 218 文件 / 3.90 MB（≤4.00MB）；分包 92 文件 / 1.35 MB；忽略规则 24/24 | `check-pack.txt` |
| P18 门禁 | `python3 tools/p18_gate.py --out ...` | **PASS 22 / FAIL 0 / BLOCKED 0**（含无 WebGL 降级可完成一局、648 驱动同种子复现、包体隔离） | `p18-gate.txt` / `p18-gate.json` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0**（完整档：20 局混合模式 + Monkey 660 点击 + 连续 10 局） | `regress-full.txt` |

说明：本环境无 `douyinide`，`build-gate` 按指定口径使用 `--skip-sim`，未伪造模拟器重编译 PASS。

## 6. 说明与残余

1. **四窗口全过，未触发数值调整**：未改 `js/config.js` 或任何玩法代码，无需交回拍板项。
2. 本次为验证性 648：rc2 与 P19-11 玩法数值逐字段一致，实测逐局一致；P20 美术/UI/热区修复不影响平衡。
3. 未 push `main`、未 force、未动 `p19-rc1` / `p20-rc1` / `p20-rc2` 任何 tag；仅推送交付分支 `deliver/P20-648F`（推送证明见 `ls-remote.txt`）。
4. 交付物：分支 `deliver/P20-648F` + 本报告 + 证据目录 `docs/review/p20/P20-648F/`。
