# P18-INT 集成分支交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`main @ 28244a0`（`git fetch` 后实际 HEAD）
- 集成分支：`p18/integration`
- 交付方式：共享盘 bundle（远端 push 仍按约定不重试）
- 交付目录：`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-INT/`
- 本报告与冲突清单同步存档：`docs/性能/P18-INT/REPORT_INT.md`、`docs/性能/P18-INT/CONFLICTS.md`

## 0. 一句话结论

指定 13 条分支已按依赖顺序全部合入 `p18/integration`（含 A1 由 patch 重建分支）；**代码门禁全绿**：`build-gate --skip-sim` PASS（101 文件 / 237 import）、`check:text` 33/0、`check:pack` PASS（257 文件 / 3.30 MB）、`release:check:ci` 5/5、`test:regress` **554/0**、`p18_gate.py` **PASS 18 / FAIL 0 / BLOCKED 3**（3 项为未合入分支内容占位）。**648 全量 648/648、0 错误，但无道具胜率 82.1%（目标 59–63），有道具 96.6%（目标 89–93）——偏离目标，已定位主因（A2 +12.1pp，其次 E4/A1 +4.3pp；B6 −6.1pp）并给出 3 个最小调参区间，未擅自大改数值。**

## 1. 合流结果（按依赖顺序）

| # | 分支 | 分支头 | 合并提交 | 冲突文件 | 合后即时门禁 |
|---|---|---|---|---|---|
| 1 | D2 | `ce61a79` | `ecfd675` | 无 | build-gate 104/239 PASS；text 33/0 |
| 2 | B6 | `416ed8c` | `84988e9` | 无 | build-gate 104/239 PASS；text 33/0；p18_gate 16/0/6（当时基线） |
| 3 | E5 | `19b4105` | `95d0182` | 无 | 随 D3 一起验证 |
| 4 | D3 | `ae2cf50` | `7a2faad` | 无 | build-gate 104/240 PASS；text 33/0；check:pack PASS（255/3.19MB） |
| 5 | D4 | `0cc24d8` | `ee03a3f` | `js/menu.js`、`project.config.json`、`tools/regress/run.py` | build-gate 99/224 PASS；text 33/0；check:pack PASS（255/3.19MB） |
| 6 | E4 | `8eccf0d` | `5a7539d` | `js/actions.js`、`js/game.js`、`js/menu.js`、`js/settings.js` | build-gate 100/225 PASS；text 33/0；check:pack PASS（256/3.21MB） |
| 7 | A1（patch 重建 `5e364b0`） | `5e364b0` | `9daf096` | `js/game.js`、`js/menu.js`、`tools/regress/run.py` | build-gate 100/225 PASS；text 33/0；`regress --only levelup` 54/0 |
| 8 | E3 | `c82bfaf` | `69e9fae` | `js/actions.js`、`js/game.js`、`js/levelup.js`、`js/menu.js`、`tools/regress/run.py` | build-gate 100/231 PASS；text 33/0；`regress --quick` 421/4（4 项为 E5 旧 11 行断言，已适配为 10 行） |
| 9 | A2 | `93d6746` | `9d486f3` | 无 | build-gate 100/231 PASS；text 33/0 |
| 10 | A5 | `616dcf6` | `4a39267` | `js/game.js` | build-gate 101/236 PASS；text 33/0 |
| 11 | A3 | `dfc9c37` | `99ff19b` | `js/game.js`、`js/hud.js` | build-gate 101/236 PASS；text 33/0 |
| 12 | B3 | `e9af377` | `8077acc` | `js/content.js`、`js/fish.js`、`js/game.js`、`js/hud.js`、`js/result.js` | build-gate 101/236 PASS；text 33/0 |
| 13 | D5 | `3d354d8` | `5395ca2` | 无（纯文档） | 合后 `blockers.json` 混入包体 → `6bbb2e3` 加忽略 |
| — | 合流修复 | — | `e22f846`、`6bbb2e3` | — | 见 `CONFLICTS.md` |

说明：
- **A1 交付包只有 `p18a1.patch` + 报告/证据（无 git bundle）**；已用 `git apply` 在 `main@28244a0` 上干净重建 `deliver/P18-A1`（`5e364b0`，对应原报告代码提交 `2bd3105`）后合入。
- 冲突全部按文件边界解决，逐文件说明见 [CONFLICTS.md](CONFLICTS.md)。
- 合流后修掉 3 处跨分支语义问题：D4 删除的 `content.js` `CONFIG` 导入被 B3 `LEGACY_BOSS` 重新需要；D5 `blockers.json` 进包；A3 的 3 张进化卡补进 A1 `_evoCardChoices`。

## 2. 最终全量门禁（p18/integration @ `6bbb2e3`）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 101 文件；模块图 101 文件 / 237 条本地 import，缺失 0；模拟器重编译/console 扫描按 CI 口径 SKIPPED（无 `douyinide`） | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS**：33 项，失败 0 | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：257 文件 / 3.30 MB（上限 4.00 MB）；`.js 2.20MB/101`、`.png 0.87MB/148`、`.jpg 0.23MB/3` | `evidence/check-pack.txt` |
| 发布检查（CI） | `node tools/release-check.mjs --skip-sim` | **PASS 5/5**（跳过模拟器；打包裁剪已由基线 FAIL 转 PASS） | `evidence/release-check-ci.txt` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 554 / FAIL 0**（EXIT=0，含 20 局、Monkey 500+ 点击、连续 10 局、E5/D3/levelup/存档/边界/环境） | `evidence/regress-full.txt` |
| P18 新内容门禁 | `python3 tools/p18_gate.py` | **PASS 18 / FAIL 0 / BLOCKED 3**（BLOCKED：15 武器/18 进化、分支进化、契约，均等未合入分支） | `evidence/p18-gate.txt` + `p18-gate.json` |
| 648 全量 | `python3 tools/sim/run_sim.py --tag int-648 --out docs/性能/P18-INT/results-int-648.json --workers 4` | **648/648，0 错误**（见 §3） | `results-int-648.json` / `summary-int-648.json` / `REPORT-648-int.md` |

基线对照：main@28244a0 原始 `check:pack` 为 P17 既有 FAIL（`.gitignore` 混入 256 文件/3.16MB）；D3/D4 已收口为 PASS。`p18_gate` 在 main/D2 为 PASS 16 / FAIL 0 / BLOCKED 6；合流后 BLOCKED 降到 3。

注：本环境无抖音开发者工具 `douyinide`，`build-gate` 的模拟器重编译与 console 扫描、真实 AppID/真机录屏仍为 BLOCKED（未伪造 PASS），与各分支报告口径一致。

## 3. 648 全量结果与归因

口径：81 种子 `sim1..sim81` × 4 流派（gunner/summon/control/newgear）× 有/无道具 = 648 局；同机 `/opt/google/chrome/chrome` headless、960×540 逻辑视口、4 workers、`Game.update(1/30)`；联合指纹 `9a6ac6ac1fbc163ce65848503620520799fccfc0782ba428e5ef21871afacb58`（101 文件）。

| 指标 | 目标 | 本批实测（items / noitems） |
|---|---|---|
| 胜率 | 89–93% / 59–63% | **96.6%（313/324） / 82.1%（266/324）** |
| 依赖差 | ≤30pp（B 口径 20–30） | **14.5pp** |
| 流派极差 | ≤15pp | 6.2pp / 14.8pp |
| 首次自然升级（均值/中位） | 25–40s | 27.01 / 26.88s；28.63 / 27.01s |
| 首次进化（均值，命中局） | 80–100s | 104.96s（297/324）；103.55s（293/324） |
| 单级面板 / 选择次数 | 1 面板 / 2 选择 | 1.0 面板、2.0 选择（分布均为 1×/3 选项） |
| 平均等级 / 时长 | — | 9.61 / 178.13s；9.40 / 168.91s |
| 死亡 Top5 | 可反制 | items: eel 4 / shark 3 / puffer 2 / angler 1 / elite 1；noitems: fish 19 / puffer 12 / shark 11 / angler 8 / eel 6 |
| 160s 前死亡占比 | 目标偏低 | 81.8%（9/11）；91.4%（53/58） |
| 核心构筑（去重） | — | 总 526（items 278 / noitems 267） |

### 3.1 偏离归因（哪条分支引入）

- 合流前基准链（均为各自报告的同口径 648）：
  - `main @28244a0`：items 91.4% / noitems 68.8%。
  - `D2 → B6`：noitems **68.8% → 62.7%**（B6 难度回调把它拉回 59–63，−6.1pp）。
  - `E4 → A1`（E3 父提交 `c82bfaf` 同驱动复跑）：items 92.9% / noitems **73.1%**（相对 D2 基线 noitems +4.3pp，主要来自 E4 自动充能穿甲炮 + A1 权重卡池）。
  - `A2`：E3 父提交 → A2 实测 items 92.9→96.6%（+3.7pp）、noitems **73.1→85.2%（+12.1pp）**，首次自然升级 45.86→30.08s、首次进化 118.33→102.67s。
- 本次集成（A2+A5+A3+B3 叠加）：noitems 82.1%，相对 A2 父提交的 85.2% 回落 3.1pp（B3 精英/狂潮回收部分抵消，A5/A3 新内容再抬升）。
- **结论：主因是 A2（+12.1pp 无道具胜率，显著前移成长曲线）；次因是 E4/A1（+4.3pp）；B6 的难度回调被淹没。** 不是合并冲突或某条分支门禁退绿；所有合流冲突均为 UI/系统缝合，未改玩法数值。

### 3.2 建议调整的 3 个最小调参区间（未擅自大改，交 owner 拍板）

> 原则：当前 `items` 也只比目标高 3.6pp，`noitems` 高约 19–23pp；应优先动「对所有臂生效、但无道具更吃亏」的敌人压力，避免再改 A2 0–90s 节奏（当前首次进化 103.5s 已略慢于 80–100s 目标）。每次只调一档并重跑同 81 种子 648，先取区间下界。

1. **B6 可躲攻击伤害三件套（`js/config.js`）**
   - `CONFIG.shark.damage`: `12 → 14–16`
   - `CONFIG.fish.touchDamage`: `5 → 6–8`
   - `CONFIG.fish.kinds.puffer.puff.damage`: `9 → 11–13`
   - 依据：无道具失败 58 局中 fish 19 / puffer 12 / shark 11 合计 72.4%，且都是可走位/预警反制攻击；有道具臂可用修理包/道具缓释，受影响更小，利于同时把 noitems 拉回 59–63、items 压回 89–93。
2. **中后段压力曲线（`js/config.js CONFIG.pressure[2..4]`）**
   - `dmg`: `1.08 / 1.12 / 1.18 → 1.16–1.26 / 1.24–1.36 / 1.32–1.46`（可选同时 `spawnRate` +8–15% 或 `cap` +2–6）
   - 依据：91.4% 无道具失败发生在 160s 前、平均时长 168.9s，中后段压力是覆盖全流的最大杠杆；若第 1 项先拉到上界仍偏高，再叠加本项下界。
3. **B3 精英/狂潮强度回收（`js/config.js` + `js/content.js`）**
   - `CONFIG.fish.eliteAffixChance`: `0.85 → 0.92–1.0`
   - `FISH_BEHAVIOR.elite.staticDamage`: `4 → 6–8`；`venomDps`: `1.8 → 2.4–3.0`
   - 若仍偏高，再动 `BIOME_BOSSES[*].damage`: 当前 `6–8 → 8–10`（约 +25%）
   - 依据：B3 为了可躲性放宽了 BOSS 扇区/落点并新增精英词缀，但当前整体过易；这一组只回收强度、不撤预警，不破坏 B3 的公平性验收。

> 不建议直接回退 A2 的 `xpTable/xpBase/xpGrowth`：会把首次进化进一步推离 80–100s；如确需回收，仅建议 `FEEL.growth.earlyMagnetBonus 80→50–65` 或 `earlyLevelMul[1] 0.81→0.84–0.90`，而且要先用上面三项把胜率拉回区间再微调。

## 4. 未合入分支与遗留占位

按要求以下分支仍在运行，本次**未合入**，在 `p18_gate` / 本报告留位：
- **A4**、**B1**、**B4**、**C1**、**C4**（待交付后按同样流程续合）。
- `p18_gate.py` 3 项 BLOCKED 对应内容缺口（待上述分支补齐，不是合流失败）：
  1. 15 武器 / **18 进化**：当前 15 武器 / 15 进化。
  2. **分支进化**：当前 `EVOLUTIONS` 每把武器 1 条进化，无分支定义。
  3. **契约**：当前无契约模块/配置/模式入口。
- 其它仍 BLOCKED 的外部条件：真实 AppID、`douyinide` 模拟器重编译/console 扫描、真机帧率/触控/录屏、真人试玩（D5 已列）。

## 5. Bundle 交付

- 产出：`P18-INT.bundle`（位于共享盘 `P18-INT/`）
- 包含引用：
  - `refs/heads/p18/integration`（最终集成提交，含全部合流）
  - `refs/heads/deliver/P18-D2` `ce61a79`
  - `refs/heads/deliver/P18-B6` `416ed8c`
  - `refs/heads/deliver/P18-E5` `19b4105`
  - `refs/heads/deliver/P18-D3` `ae2cf50`
  - `refs/heads/deliver/P18-D4` `0cc24d8`
  - `refs/heads/deliver/P18-E4` `8eccf0d`
  - `refs/heads/deliver/P18-A1` `5e364b0`（由 `p18a1.patch` 重建）
  - `refs/heads/deliver/P18-E3` `c82bfaf`
  - `refs/heads/deliver/P18-A2` `93d6746`
  - `refs/heads/deliver/P18-A5` `616dcf6`
  - `refs/heads/deliver/P18-A3` `dfc9c37`
  - `refs/heads/deliver/P18-B3` `e9af377`
  - `refs/heads/deliver/P18-D5` `3d354d8`
- 恢复：`git fetch P18-INT.bundle 'refs/heads/*:refs/heads/*'` 后 `git checkout p18/integration`。

## 6. Pass-2（干净 clone 复跑）

- 方式：`git clone --branch p18/integration /workspace/ocean-roguelike /tmp/pass2`（全新目录，无未跟踪文件/缓存/本机工作区残留），`HEAD = 6bbb2e3`，按发布流程顺序串行复跑。
- 结果（全部 **EXIT=0**，与工作区逐项一致）：
  - `node tools/build-gate.mjs --skip-sim`：**PASS**（语法 101 文件；模块图 101 文件 / 237 import / 缺失 0）
  - `node tools/check_text_values.mjs`：**33 项 / 失败 0**
  - `node server/package-check.mjs`：**PASS**（257 文件 / 3.30 MB）
  - `node tools/release-check.mjs --skip-sim`：**PASS 5/5**
  - `python3 tools/p18_gate.py`：**PASS 18 / FAIL 0 / BLOCKED 3**（与工作区相同，均为待合入分支占位）
  - `python3 tools/regress/run.py`（完整档）：**554 通过 / 0 失败**
  - `python3 tools/sim/run_sim.py --tag pass2 --out ... --workers 4`：**648/648、0 错误**；items **96.6%** / noitems **82.1%** / 依赖差 **14.5pp**；首次进化 104.96s / 103.55s；单级面板 1.0、选择 2.0；核心构筑 526——与工作区结果一致。
- 证据：`docs/性能/P18-INT/evidence/pass2-clean-clone.txt`、`evidence/pass2-p18-gate.json`、`evidence/pass2-summary-648.json`。
- 说明：Pass-2 克隆的提交 `6bbb2e3` 为集成代码最终态；其后仅追加本报告/冲突清单/证据到 `docs/性能/P18-INT/`（`docs/**` 被 `check:pack` 排除、不参与运行时与门禁结果），代码树不变。`test:regress` 完整档在本环境软件渲染下约需 20+ 分钟，属正常耗时。模拟器重编译/真实 AppID/真机仍为 BLOCKED（无 `douyinide`），与主报告口径一致。
