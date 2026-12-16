# P18-D2 交付报告 · 648 局数据管线、仿真与自动门禁

> 分支：`deliver/P18-D2`（基于 `origin/main` = `28244a074c7b9d66eeaa8784973392cf43709bac`）
> 范围：只写工具/仿真/门禁脚本与文档；**未改 `js/**` 游戏逻辑、未改玩法判定与数值、未动 `js/pixelfx/**`、未新增引擎依赖**。

## 0. 结论与交付方式

- 648 局已接进仓库可运行路径：`tools/sim/harness.html` + `tools/sim/run_sim.py`，不依赖验收人本机的 `..\_sim` / `driver2.mjs` / `report648.mjs`。
- 648 基线（HEAD `28244a0`，81 种子 × 4 流派 × 有/无道具）：**有道具 91.4%、无道具 68.8%、依赖差 22.6pp**，0 错误；首升级（自然 XP）35.85 / 43.02s，首次进化 90.57 / 89.85s；单级面板 2.0 次；全局核心构筑 39 种。
- P18 新内容门禁：`tools/p18_gate.py` → **PASS 16 / FAIL 0 / BLOCKED 6**；BLOCKED 全部是尚未合入 HEAD 的分支依赖（A1 / E4 / E3 / B3 / B1-6），不伪造通过；含 1 个旧 bug 变异自证用例。
- 既有门禁：`build-gate --skip-sim` **104 文件 / 239 import PASS**；`check:text` **33/0**；`test:regress` **327/0**（完整档）；`check:pack` 仍为 P17 既有 **FAIL（256 文件 / 3.16MB，`.gitignore` 混入；task 卡面约 257/3.18MB）**，非本轮引入，未改动。
- 交付方式：见文末「交付与证据」。

## 1. 改了什么

| 文件 | 内容 |
| --- | --- |
| `tools/sim/harness.html` | 无头仿真页：直接 import 真实 `js/game.js` / `config.js` / `codexdata.js`，30Hz `Game.update`，不渲染、不落盘；内置 4 流派 bot（按 `EVOLUTIONS` 派生进化搭档、进化优先、反单押）、指标采集与 `SIM_VERSION=p18-d2-sim-1` |
| `tools/sim/run_sim.py` | 648 局驱动：81 种子 × 4 流派 × 2 臂；多进程 worker + Playwright 真实浏览器；输出原始 `results-*.json`、`summary-*.json`、`manifestSha256`（`js/**` + 仿真驱动联合指纹）、`git.head`、浏览器/平台/命令/口径快照；同种子可复现 |
| `tools/sim/report648.py` | 汇总转 Markdown：胜率/依赖差/首升级/首进化/死亡 Top5/单级面板/构筑组合/道具组合/B 区间对照 |
| `tools/sim/compare648.py` | 改前/改后对比：先校验种子/流派/臂一致（不一致拒绝出 delta，跨环境告警），再输出 delta 表 |
| `tools/p18_gate.py` | P18 新内容自动门禁（浏览器实跑，PASS/FAIL/BLOCKED；`--only`、`--strict`、`--out`）；覆盖升级面板/两次选择/武器进化矩阵/分支进化/船型/蓝图/契约/终局/新模式/存档迁移/无 WebGL/同屏双人/旧 bug 变异/包体隔离/648 驱动可复现 |
| `docs/性能/P18-D2/运行手册.md` | 口径、种子、样本、模拟器版本、指标定义、648 与门禁复跑命令、前后对比流程、覆盖矩阵与依赖、干净环境复跑步骤 |
| `docs/性能/P18-D2/REPORT.md` | 本报告 |
| `docs/性能/P18-D2/results-base-648.json` / `summary-base-648.json` / `REPORT-648-base.md` | 当前 HEAD 的 648 原始结果 / 汇总 / 可读报告（后续所有 P18 改动的「改前」锚点） |
| `docs/性能/P18-D2/evidence/` | 门禁、回归、648、打包裁剪的原始命令输出与 JSON 证据 |

测试专用代码只在 `tools/`、`docs/`；`project.config.json` 已排除，门禁 `包体.测试/仿真逻辑不进入游戏包` 实测打包文件 256 个、测试泄漏 0。

## 2. 648 口径、种子、样本与模拟器版本

- **种子**：`sim1`–`sim81`；**流派**：`gunner` / `summon` / `control` / `newgear`；**两臂**：`items`（`maxCarry=2`）/ `noitems`（`maxCarry=0`）；合计 **648 局**（每臂 324）。
- **模拟器版本**：`p18-d2-sim-1`；**联合指纹**：`95793231dbeda9c271e5ee6faa8912197774d2ee4024b5ea460be7cd9857355e`（104 个文件：`js/**/*.js` 103 + `tools/sim/harness.html`）；`git.head=28244a0`。
- **运行环境（本批）**：Linux / Python 3.13.5 / `/opt/google/chrome/chrome`（headless，SwiftShader WebGL）/ 960×540 逻辑视口 / 4 worker；耗时 250.1s。
- **入口**：`python3 tools/sim/run_sim.py --tag base-648 --out docs/性能/P18-D2/results-base-648.json --workers 4`。
- **可复现**：门禁 `仿真.648 驱动可运行且同种子可复现` 校验同一 seed/arch/arm 两次结果一致；pass-2 干净副本再跑全量 648 与基线对比（见 §7）。

## 3. 改前 → 改后指标

### 3.1 管线能力（本次交付本体）

| 指标 | 改前 | 改后 |
| --- | --- | --- |
| 648 驱动/汇总入口 | 仅外部 `..\_sim`（仓库内无脚本，验收人本机才有） | `tools/sim/harness.html` + `run_sim.py` + `report648.py` + `compare648.py`，仓库内可独立复跑 |
| 版本可追溯 | 依赖目录名/冻结目录，无联合指纹 | 每份结果带 `simVersion` + `manifestSha256`（js+驱动）+ `git.head` + 浏览器/平台/命令 |
| P18 新内容门禁 | 无 | `tools/p18_gate.py` 22 个用例：PASS 16 / FAIL 0 / BLOCKED 6（依赖分支） |
| 旧 bug 回归灵敏度 | 无变异自证 | `回归.旧 bug 变异可被用例捕获`：运行期把 `levelup.close` 置空重演旧 bug，断言必须失败（实测捕获） |
| 测试逻辑隔离 | 依赖人工检查 | `包体.测试/仿真逻辑不进入游戏包`：按 packOptions 实算 256 包文件、泄漏 0 |

### 3.2 648 实测（HEAD `28244a0`，本批 vs 文档上一批）

| 指标 | 文档上一批（2026-12-15，外部脚本） | 本批（仓库内管线） | 说明 |
| --- | --- | --- | --- |
| 有道具胜率 | 90.7%（89–93 区间内） | **91.4%**（296/324） | +0.7pp，噪声内；本轮不改玩法 |
| 无道具胜率 | 66.4%（高于 59–63） | **68.8%**（223/324） | +2.4pp；偏易为既有基线与 bot 差异，非本轮引入 |
| 依赖差 | 24.3pp | **22.6pp** | 均在 ≤30 / 20–30 B 区间 |
| 流派极差 | 有道具 / 无道具未在上一行单列 | **6.1pp / 17.3pp** | 无道具 >15pp（newgear 79.0 vs control 61.7），既有问题记录 |
| 首次自然升级（XP） | 未入库 | **35.85s / 43.02s**（中位 35.40 / 42.43） | 首次面板（含 6s 开局卡）6.01s |
| 首次进化 | 90.1 / 89.9s（2026-12-12 基线） | **90.57s / 89.85s**（命中 322/324、316/324） | 落在 80–100s 目标区间 |
| 死亡 Top5 | 未入库 | 有道具：`eel` 8 / `fish` 8 / `shark` 5 / `angler` 4 / `coral` 2；无道具：`shark` 29 / `fish` 26 / `puffer` 12 / `eel` 10 / `ice` 8 | 见 §3.3；160s 前死亡占比 96.4% / 88.1% |
| 单级面板次数 | 未入库 | **2.0 次/级**（面板分布 2×2601、1×2；选择 2.0 次/级；每面板 3 选项 5160、2 选项 44） | 当前 HEAD 每级 2 个面板（A1 目标单面板，门禁 BLOCKED dep:A1） |
| 构筑组合数 | 未入库 | 核心构筑（武器集合+进化）**39**（每臂 34）；完整构筑（含等级）**95 / 111** | 有进化局 322/324、316/324；≥2 进化 264 / 241 |
| 道具组合触发 | 未入库 | 138/324 局；烈焰漩涡 74、疾风漩涡 48、惊涛漩涡 38、冰封漩涡 29、急救 15 | 无道具臂 0 |
| 平均等级 / 平均时长 | 未入库 | 9.03 / 174.66s（有道具）；8.52 / 162.63s（无道具） | — |
| 错误数 | — | **0** | 648/648 完成 |

> pass-2 干净副本复跑（§7）：有道具 **91.0%**、无道具 **68.8%**、依赖差 **22.2pp**；非裂谷四张图 592/592 局逐局与基线完全一致，裂谷图 53/56 局有差异（定位到 `js/mapbiome.js:1106-1107` 落石用 `Math.random()` 的逻辑 RNG 泄漏，见 §6.7）。

> 本批使用新写的无头 bot（与 `_sim_harness.html` 同思路：真实 `Game.update`、自动走位/选卡/道具/大招；按 `EVOLUTIONS` 派生搭档），绝对胜率与文档历史值不可逐点对比；同机同口径的前后对比请用 `compare648.py`。

### 3.3 死亡 Top5（按失败局计数）

- **有道具（28 败）**：`eel` 8（28.6%）→ `fish` 8（28.6%）→ `shark` 5（17.9%）→ `angler` 4（14.3%）→ `coral` 2（7.1%）。
- **无道具（101 败）**：`shark` 29（28.7%）→ `fish` 26（25.7%）→ `puffer` 12（11.9%）→ `eel` 10（9.9%）→ `ice` 8（7.9%）。
- 数据保留原始 `causeKey`；`eel / coral / ice / fire / salvage` 目前在结算文案里会落到「船体耗尽」（`js/game.js` 的 `causeKey→文案` 未覆盖这些来源），已记录为缺陷，本轮不改游戏逻辑。

### 3.4 P18 新内容门禁覆盖（`tools/p18_gate.py`）

| 卡面项 | 用例 | 结果 | 依赖 |
| --- | --- | --- | --- |
| 单次升级单面板 | `升级.单次升级单面板` | BLOCKED（实测 2 面板/级） | A1 |
| 两次选择 | `升级.两次选择` | PASS（2/2，pending 收口） | — |
| 15 武器 / 18 进化 | `内容.15 武器 / 18 进化` + `内容.武器/进化矩阵` | 目标 BLOCKED（HEAD 12/12）；当前 12/12 矩阵 PASS | A1 |
| 分支进化 | `内容.分支进化` | BLOCKED（每武器仅 1 条） | E4 |
| 5 船 | `内容.5 船` + `内容.船型开局套件` | 目标 BLOCKED（HEAD 3 船）；当前 3 船套件 PASS | E3 |
| 蓝图船效果 | `世界.蓝图船/武器/遗物效果` | PASS（5 图纸 7 断言，含破冰号/渔火号） | — |
| 契约 | `内容.契约` | BLOCKED（无模块/配置/模式入口） | B3 |
| 终局 | `终局.五海域专属 BOSS 上涌` + `终局.大世界结局收束` | PASS（5 图 BOSS + 航线收束/渔火号解锁） | — |
| 新模式 | `模式.无尽/断粮/残躯入口与规则` | PASS | — |
| 存档迁移 | `存档.*` 4 项 | PASS（旧键 / archive-career 合并不重复 / 世界档 v1→v2 / 坏档） | — |
| 无 WebGL | `环境.无 WebGL 可完成一局` | BLOCKED（`new SeaGL` 抛 `WebGL unavailable`，无 2D 兜底） | B1-6 |
| 同屏双人关键流程 | `双人.同屏双人关键流程` | PASS（双生/缆绳/沉船救援/双沉结算） | — |
| 旧 bug 回归可失败 | `回归.面板中结束本局不叠面板` + `回归.旧 bug 变异可被用例捕获` | PASS（变异后断言 FAIL） | — |
| 测试不进包 | `包体.测试/仿真逻辑不进入游戏包` | PASS（256 文件 / 泄漏 0） | — |
| 648 驱动复跑 | `仿真.648 驱动可运行且同种子可复现` | PASS | — |

### 3.5 既有门禁（未下降）

| 门禁 | 命令 | 结果 | 证据 |
| --- | --- | --- | --- |
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS · 104 文件 / 239 import / 缺失 0** | `evidence/build-gate.txt` |
| 文案数值 | `npm run check:text` | **PASS · 33 项 / 0 失败** | `evidence/check-text.txt` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS · 327 项 / 0 失败** | `evidence/regress-head.txt` |
| 打包裁剪 | `npm run check:pack` | **FAIL（P17 既有基线）· 256 文件 / 3.16MB，`.gitignore` 混入** | `evidence/check-pack.txt` |
| P18 门禁 | `python3 tools/p18_gate.py --out ...` | **PASS 16 / FAIL 0 / BLOCKED 6** | `evidence/p18-gate-head.txt` + `p18-gate-head.json` |
| 648 基线 | `python3 tools/sim/run_sim.py ...` | **648/648，0 错误** | `results-base-648.json` / `summary-base-648.json` / `REPORT-648-base.md` |

> `tools/regress/run.py` 未改动，完整回归项数保持 **327/0**；P18 新内容用例独立放在 `tools/p18_gate.py`（22 个，含 6 个依赖 BLOCKED），这样既不改动既有回归基线，也不会让 A1/E4/E3/B3/B1-6 未合入的依赖把既有完整回归染红。

## 4. 复跑命令

```bash
# 依赖（与 README 一致）
pip install playwright && python -m playwright install msedge

# 既有门禁
node tools/build-gate.mjs --skip-sim
npm run check:text
python3 tools/regress/run.py                 # 完整档 327/0（软件渲染环境 monkey 段较慢）
npm run check:pack                           # 记录 P17 既有 FAIL

# P18 新内容门禁
python3 tools/p18_gate.py --out docs/性能/P18-D2/p18-gate.json
python3 tools/p18_gate.py --only levelup,weapons,blueprint,modes,save,nowebgl,sim
# 分支合入收口时：BLOCKED 也按失败退出
python3 tools/p18_gate.py --strict

# 648 基线 / 改前改后
python3 tools/sim/run_sim.py --tag base-648 --out docs/性能/P18-D2/results-base-648.json --workers 4
python3 tools/sim/report648.py --summary docs/性能/P18-D2/summary-base-648.json --out docs/性能/P18-D2/REPORT-648-base.md
python3 tools/sim/compare648.py --before docs/性能/P18-D2/summary-<before>.json --after docs/性能/P18-D2/summary-<after>.json
```

## 5. 证据包清单

- `docs/性能/P18-D2/evidence/build-gate.txt`
- `docs/性能/P18-D2/evidence/check-text.txt`
- `docs/性能/P18-D2/evidence/check-pack.txt`
- `docs/性能/P18-D2/evidence/regress-head.txt`
- `docs/性能/P18-D2/evidence/p18-gate-head.txt` + `p18-gate-head.json`
- `docs/性能/P18-D2/results-base-648.json`（每局原始数据）
- `docs/性能/P18-D2/summary-base-648.json`（汇总）
- `docs/性能/P18-D2/REPORT-648-base.md`（可读报告）
- `docs/性能/P18-D2/summary-pass2-648.json` + `COMPARE-pass2-vs-base.md`（pass-2 两批对比）
- `docs/性能/P18-D2/evidence/pass2-*.txt` / `pass2-p18-gate.json` / `pass2-648.txt` / `pass2-regress.txt`
- `docs/性能/P18-D2/运行手册.md`

## 6. 残留待拍板 / 缺陷 / 依赖（不改游戏逻辑，只记录）

1. **依赖分支未合入**：A1（单次升级单面板 1.0 次/级、15 武器/18 进化）、E4（分支进化）、E3（5 船）、B3（契约）、B1-6（无 WebGL 2D 海面兜底）。门禁对应用例已就位，当前为 BLOCKED，`--strict` 可做合入收口。
2. **无 WebGL 缺陷**：HEAD `SeaGL` 构造直接 `throw Error('WebGL unavailable')`（`js/seagl.js:337`），`_pumpBake→_finishWorldFromAssets` 抛错，随后 `render()` 二次报错；无 WebGL 不能完成一局。交 B1-6/主线修，D2 只记录。
3. **死亡归因文案缺口**：`eel/coral/ice/fire/salvage` 等 `causeKey` 在 `_finishRun` 文案映射未覆盖，结算显示「船体耗尽」；数据管线保留原始 key。交主线决定是否补文案。
4. **基线偏易与流派差**：无道具 68.8% 高于 B 区间 59–63（既有偏易，非本轮引入）；无道具流派极差 17.3pp >15（newgear 高、control 低）。交数值线，本轮不动。
5. **check:pack 既有 FAIL**：`.gitignore` 被算入发布包（256 文件 / 3.16MB；卡面约 257 / 3.18MB），属于 P17 基线；根因在 `project.config.json` 缺 `.gitignore` 忽略或 package-check 白名单，未在本轮 D2 范围改。
6. **软件渲染环境回归耗时**：本机无硬件 GPU，monkey 段真实 rAF 渲染慢，完整 `test:regress` 实测耗时见 §7；不影响结果 327/0。
7. **裂谷落石随机源泄漏（本次 pass-2 发现）**：`js/mapbiome.js:1106-1107` 在 `updateTrenchBiome` 生成落石角度/半径时使用 `Math.random()` 而非 `game.eventRand` / `lrand()`；落石会命中船体并影响走位，导致同机、同种子、同口径两批 648 中，非裂谷四张图 **592/592 局完全一致**、裂谷图 **53/56 局结果漂移**（整批 items 91.4→91.0、noitems 68.8→68.8、gap 22.6→22.2，属裂谷单图噪声）。交主线开发修为种子随机；D2 未改游戏逻辑，仅记录并把两批数据都留档。

## 7. pass-2（干净环境从零复跑）

**环境**：`git clone --branch deliver/P18-D2 --single-branch /workspace/repo /tmp/ocean-p18-d2-pass2`，干净工作树，commit `46020a0`（无本机 `..\_sim`、无临时脚本、无缓存）；按 `运行手册.md` 从零执行。

**结果**：

| 门禁 | pass-2 结果 | 证据 |
| --- | --- | --- |
| `build-gate --skip-sim` | **PASS · 104 文件 / 239 import** | `evidence/pass2-build-gate.txt` |
| `check:text` | **PASS · 33/0** | `evidence/pass2-check-text.txt` |
| `test:server` | **PASS**（Node test 全过） | 本次 shell 输出 |
| `p18_gate.py` | **PASS 16 / FAIL 0 / BLOCKED 6**（与主工作区一致） | `evidence/pass2-p18-gate.txt` / `.json` |
| 648 全量 | **648/648，0 错误，3m15s**；items **91.0%**（295/324）、noitems **68.8%**（223/324）、gap **22.2pp** | `evidence/pass2-648.txt` / `summary-pass2-648.json` / `COMPARE-pass2-vs-base.md` |
| `test:regress` 完整档 | **PASS · 327 项 / 0 失败** | `evidence/pass2-regress.txt` |

**pass-2 改了什么**：

1. 工具脚本 0 阻断：干净 clone 直接按文档跑通 `build-gate` / `check:text` / `p18_gate` / `648` / `test:regress`，无需修脚本（浏览器路径解析、manifest 指纹、包体隔离、服务静默均在干净环境成立）。
2. 数据对账定位到游戏内随机源泄漏：两批 648（同 manifest `9579…`、同浏览器/平台/口径）差异只在裂谷图（53/56 局漂移），其余四图 592/592 局逐局一致；定位 `js/mapbiome.js:1106-1107` 落石用 `Math.random()`。已在 `运行手册.md` 的「可复现」口径与 REPORT §6.7 记录，未改 `js/**`。
3. 文档补记：新增 pass-2 证据、`COMPARE-pass2-vs-base.md`，并在 REPORT/运行手册写清两批数据（91.4/68.8/22.6 vs 91.0/68.8/22.2）与差异归因；补充「既有 `test:regress` 327/0；P18 新用例独立门禁」的口径说明。
4. 两批实测耗时：本环境（软件渲染 SwiftShader）648 全量约 3m15s–4m10s；完整 `test:regress` 约 10min（其中 monkey 真实 rAF 段约 8.5min）。

**还差什么**：

- 依赖分支未合入：A1 / E4 / E3 / B3 / B1-6（6 个 BLOCKED 用例；合并后跑 `python3 tools/p18_gate.py --strict` 收口）。
- 上述裂谷 `Math.random()` 逻辑随机源缺陷、无 WebGL 兜底、死亡归因文案缺口、`check:pack` `.gitignore` 基线、无道具偏易/流派差，均交对应主线处理。
- 本轮无游戏 UI/玩法改动，未新增录屏；648 为无头玩法层数据，录制类验收仍按原发布流程（真机/模拟器）另行完成。

## 8. 交付与证据（bundle / push）

- 分支：`deliver/P18-D2`（基线 `origin/main` = `28244a0`；提交 `46020a0` 工具/门禁/初版报告，`9282e7c` pass-2 文档与证据；最终提交见 bundle 内 `git log -1`）。
- **push 结果：BLOCKED_AUTH**。使用提供的写权限 token 执行 `git push https://github.com/Hangee-AI/ocean-roguelike.git deliver/P18-D2:deliver/P18-D2` 返回 `remote: Invalid username or token` / rc=128；GitHub API 校验 token 返回 401 Bad credentials。未重试、未推 main、未 force。
- **实际交付方式（bundle 回退）**：已写到共享目录
  `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-D2/`：
  - `ocean-roguelike-deliver-P18-D2.bundle`（包含 `deliver/P18-D2` 全部提交，可直接 `git clone`/`git fetch`）
  - `REPORT.md`（本报告副本）、`运行手册.md`
  - `SHA256SUMS`（bundle + 报告 + 证据包校验）
  - `evidence/`（`docs/性能/P18-D2/` 的证据包，含 base/pass2 648 结果与汇总、COMPARE、门禁/回归/打包原始输出）
- 仓库内证据包：`docs/性能/P18-D2/`（与共享目录一致；`tools/**`、`docs/**` 均不进小游戏发布包）。
