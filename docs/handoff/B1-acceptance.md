# B1 验收对应表（P17-B2 · B2-01）

> 基线 `28244a0`（2026-12-15）。本表由 B2-01 汇总，**只给「通过项 / 返修项 / 无法验证项」的建议，不签 PASS**；最终判定由验收人给。
> 门禁原始输出与分支级复跑记录：[`B1/evidence/gate-rerun/`](B1/evidence/gate-rerun/)。交接索引：[`B1/README.md`](B1/README.md)。

## 1. 逐项对应表

| 任务号 | 交付物 | 证据 | 复跑结果（B2-01 实测） | 结论建议 |
|---|---|---|---|---|
| B1-1 | **缺失：无分支、无补丁、无报告** | 无本项证据 | 无法复跑 | **无法验证（缺失）**。它同时是 B1-3/B1-8 的 1280 档前置 P0，建议优先补齐 |
| B1-2 | **缺失：无分支、无补丁、无报告** | 无本项证据 | 无法复跑 | **无法验证（缺失）** |
| B1-3 | `deliver/B1-3` @ `a84b18a`：`js/input.js`、`js/worldmap.js`、`js/worldgame.js` + 冷启动证据 | `docs/handoff/B1/B1-3/**`（70 文件）、`docs/handoff/REPORT_B1-3.md` | 补丁可在 `28244a0` 干净 `git apply`，apply 后 3 个 JS 与分支**逐字节一致**；分支级 `build-gate --skip-sim` PASS（104/239）、`check_text_values` PASS（33/0）、`package-check` FAIL（基线同因）；作者 `logs/regress-full-327.log` 尾部为 327/0（本批未再复跑该分支全量） | **通过项建议（含条件）**：验收时须裁决 `tools/regress/run.py:985` 的 `world` 白名单改动；`1280×720` 记 BLOCKED 至 B1-1 落地 |
| B1-4 | `deliver/B1-4` @ `f3879a9`：`docs/audit/P17-audit-20261215.md` + 证据 zip | `docs/handoff/B1/B1-4/evidence/p17-20261215.zip` | zip `sha256` 与声明**完全一致**（`122becdc…27d2d8`）、62,892,474 字节、`unzip -t` 无错、109 entries = 107 文件 + 2 目录；其门禁结论（104/239 PASS、33/0 PASS、pack FAIL）与本批独立复跑**一致** | **通过项建议**（审计文档类）；其 P0-1/P0-2 仍在 B1-1/B1-6 处置 |
| B1-5 | **bundle 未推远端**，tip `d6d770d`：`js/game.js`、`js/seabed.js`、`tools/b15_perf_probe.py` + patch/方案/证据 | bundle 原在共享目录（3,431,069 字节；`list-heads` = `d6d770d refs/heads/deliver/B1-5`；`verify` 要求 base `28244a0`）；证据 `docs/handoff/B1/B1-5/**`、`docs/handoff/REPORT_B1-5.md` | 其 patch 可在 `28244a0` 干净 apply；分支级三快门槛与 B1-3 同结果；性能数字（4× 节流 3440.9→779.5 ms）**未复跑**；共享目录已于 13:06 前后被清理，bundle 自身 sha256 无法本批复算 | **无法验证（待推送）+ 返修项**：需要作者把分支推到远端后再验收；性能收益需按方案 §1 探针复测 |
| B1-6 | `deliver/B1-6` @ `960f919`：`js/seagl.js`、`js/game.js`、`tools/regress/run.py` + patch | `docs/handoff/REPORT_B1-6.md`、`docs/perf/webgl-fallback.md`、`out/B1-6/webgl-fallback.patch` | **独立复跑 `--only nogl` = 14 项 / 0 失败 / EXIT=0**（`50-b1-6-nogl.raw.txt`）；补丁可在 `28244a0` 干净 apply；分支级 build-gate PASS、check:text PASS；**`check:pack` 新增一条 FAIL**（`out/B1-6/webgl-fallback.patch`，257 文件 / 3.18 MB） | **通过项建议（P0 修复有效）** + **返修项（打包污染）**：把补丁移出包根（如 `docs/handoff/B1/B1-6/`）或加 `out/` 忽略；`webglcontextlost` 仍无处理 |
| B1-7 | `deliver/B1-7` @ `6d71935`：`docs/叙事/**` 3 份 + 收包副本 + 长度检查 | `docs/handoff/B1/B1-7/{README.md,length-check.txt,text/**}`、`docs/handoff/REPORT_B1-7.md` | 3 份 `text/` 副本与 `docs/叙事/` 正文 **sha256 逐一相同**；作者静态检查 30/19/10 全通过（本批未复跑该脚本）；未落库 `js/`，故未产生门禁影响 | **通过项建议（文档类）**，但**不得**据此认为游戏内文案已验收；落库后须跑 `check:text` + 窄屏复核 |
| B1-8 | `deliver/B1-8` @ `bbe27c9`：素材包 50 文件 + `docs/marketing` 入口 | `docs/handoff/B1/B1-8/**`、`docs/handoff/REPORT_B1-8.md` | `sha256sum -c SHA256SUMS.txt` → **49 OK / 1 无法读取**（清单含未入库的 `evidence/__pycache__/render_previews.cpython-313.pyc`），与报告「50/50 OK」不符；分支级三快门槛与基线同 | **返修项（证据清单）** + **无法验证（投放）**：需真机连续录屏、正式 AppID 与合规材料，均为 BLOCKED |

### 缺项与「缺失」口径

| 任务 | 缺什么 |
|---|---|
| B1-1 | 缺失：分支、补丁、报告、证据——一件都没有；`git ls-remote` 无 `deliver/B1-1`，仓库内只有他项对其崩溃栈的旁证 |
| B1-2 | 缺失：分支、补丁、报告、证据——一件都没有；仓库内只有 B1-4 的现状记录（P2-2）与 B1-8 对「25–40 秒」目标的转述 |
| B1-5 | 未缺失内容，但**缺远端分支**：bundle 在共享盘（现已被清理），任何验收人都无法从 GitHub 拉到 `d6d770d` |

## 2. 门禁复跑（`28244a0`，干净 clone）

环境指纹见 [`B1/evidence/gate-rerun/00-env.txt`](B1/evidence/gate-rerun/00-env.txt)：Linux 6.18.5 x86_64 / Debian 13、Node **v22.23.4**、npm 10.9.9、Python 3.13.5、Playwright(Python) **1.61.0**（本沙箱临时 venv `/workspace/.venv`）、Chrome **157.0.8103.38**（`channel=chrome`）、**无 Edge/msedge**、**无抖音开发者工具 CLI（douyinide）**、**无真实 AppID**（`project.config.json` = `tt0000000000000000`）。

| # | 命令（以 `package.json` / `tools/` 实名为准） | 结果 | 退出码 | 用时 | 原始输出 |
|---|---|---|---|---|---|
| 1 | `node tools/build-gate.mjs` | **FAIL（步骤 3 BLOCKED）**：`[1/4] 语法解析 104 个文件 通过`、`[2/4] 104 文件 / 239 条本地 import，缺失 0`、`[FAIL] 找不到项目窗口`（无 `douyinide`） | 1 | ≈9 s | `10-build-gate.raw.txt` |
| 1b | `node tools/build-gate.mjs --skip-sim`（同脚本，跳过模拟器） | **PASS**：104 文件 / 239 import / 缺失 0 | 0 | ≈9 s | `11-build-gate-skip-sim.raw.txt` |
| 2 | `npm run check:text` → `node tools/check_text_values.mjs` | **PASS**：`文案数值检查：33 项，失败 0 项` | 0 | ≈0.1 s | `20-check-text.raw.txt` |
| 3 | `npm run test:regress` → `python tools/regress/run.py` | 见 §2.1 | 见 §2.1 | 见 §2.1 | `40-test-regress.raw.txt` |
| 4 | `npm run check:pack` → `node server/package-check.mjs` | **FAIL**：`[FAIL] 发布包混入非运行时文件：.gitignore`；`发布包：256 文件 · 3.16 MB（上限 4.00 MB）` | 1 | ≈0.1 s | `30-check-pack.raw.txt` |

对照基线声明：

- `build-gate 104/239` — **复现一致**（语法 + 模块图），但完整脚本因缺 IDE 必然 FAIL，`--skip-sim` 才是本环境可比的形态。
- `text 33/0` — **复现一致**。
- `pack` — 基线声明里没有这一项；实测 **FAIL**，与本批 B1-4 审计 P1-4 一致（`.gitignore` 被 `packOptions.ignore` 漏掉，`package-check.mjs` 根文件白名单不容它）。
- `regress 327/0` — 见 §2.1。

### 2.1 浏览器回归

命令：`npm run test:regress`（= `python tools/regress/run.py`；本沙箱用 `PYTHONUNBUFFERED=1` + venv 的 `python`）。

**结果：`通过 327 项，失败 0 项`，`EXIT=0`，用时 ≈9 分 25 秒（13:13:14 → 13:22:39）。** 与基线声明 `327/0` **复现一致**。

浏览器：脚本按 `msedge → chrome → bundled` 顺序尝试，本环境落到 **`chrome`**（Chrome 157.0.8103.38，headless，服务 `http://127.0.0.1:<随机端口>/preview.html`，视口 960×540）。分节计数：

| 节 | 内容 | PASS |
|---|---|---|
| [1] | 存档与结算 | 149 |
| [2] | 极端操作与边界条件 | 24 |
| [3] | 环境异常（切后台/横竖屏/低画质长跑/极端安全区/断网联机） | 25 |
| [4] | 20 局混合模式 × 五张地图 | 106 |
| [5] | Monkey 660 次随机点击 | 7 |
| [6] | 连续 10 局不重启 | 16 |
| 合计 | | **327** |

关于 B1-3 的断言改动（`tools/regress/run.py:985` 把 Monkey 终态白名单加上 `world`）：本机在**未合入该改动**的 `28244a0` 上跑出 327/0，未复现作者所述「白名单修复前 326/1」。Monkey 虽用固定种子 `random.Random(20261204)`，但点击节奏依赖真实 rAF 与机器速度（`director.time>6` 才强杀、每 90 次才等 30ms），因此**终态落在 `world` 与否是机器相关的**。结论：该测试改动不是复跑必需，但属合理的断言放宽，需验收人裁决是否接受。

> 说明：本沙箱系统 `python3` 没有 Playwright（原始报错见 `38-test-regress-no-playwright.raw.txt`），且 PEP 668 禁止系统级 `pip install`，故在 `/workspace/.venv` 建临时 venv 安装 `playwright 1.61.0` 并用 PATH 前缀让脚本里的 `python` 指向它；未安装 msedge 二进制。首次运行时日志停在 `[3] 环境异常` 且长时间不刷新（默认块缓冲 + `ps` 显示 CPU 时间不增长），已终止并改用 `PYTHONUNBUFFERED=1` 重跑；**该中断日志已被最终复跑写入同一路径覆盖**，故不复存在，仅在此记录经过，其结果不计入 §2.1。

### 2.2 分支级快速门禁（不改分支，逐个 worktree 实跑）

原始输出：[`B1/evidence/gate-rerun/branch-gates/`](B1/evidence/gate-rerun/branch-gates/)。

| 分支 | `build-gate --skip-sim` | `check_text_values` | `package-check` |
|---|---|---|---|
| `deliver/B1-3` `a84b18a` | PASS 104/239 | PASS 33/0 | FAIL：`.gitignore`（256 / 3.16 MB） |
| `deliver/B1-5` `d6d770d` | PASS 104/239 | PASS 33/0 | FAIL：`.gitignore`（256 / 3.16 MB） |
| `deliver/B1-6` `960f919` | PASS 104/239 | PASS 33/0 | **FAIL ×2**：`.gitignore` + `out/B1-6/webgl-fallback.patch`（257 / 3.18 MB） |
| `deliver/B1-7` `6d71935` | PASS 104/239 | PASS 33/0 | FAIL：`.gitignore`（256 / 3.16 MB） |
| `deliver/B1-8` `bbe27c9` | PASS 104/239 | PASS 33/0 | FAIL：`.gitignore`（256 / 3.16 MB） |

## 3. 交叉核验记录（只读，未改任何分支）

| 核验 | 方法 | 结果 |
|---|---|---|
| B1-3 补丁真实性 | `git apply` 到 `28244a0` 后与分支文件 `cmp` | 3/3 逐字节一致 |
| B1-5 补丁可应用性 | `git apply --check` | 2 文件（`js/game.js`、`js/seabed.js`）全部通过 |
| B1-6 补丁可应用性 | `git apply --check` | 3 文件（`js/game.js`、`js/seagl.js`、`tools/regress/run.py`）全部通过 |
| B1-4 证据包完整性 | `sha256sum` + `unzip -t` + entry 计数 | 全部与声明一致 |
| B1-7 正文/收包副本一致性 | `sha256sum` 逐文件对比 | 3/3 相同 |
| B1-8 证据清单 | `sha256sum -c SHA256SUMS.txt` | 49 OK / 1 条目指向未入库 pyc（报告称 50/50） |
| 合并可行性 | `git merge-tree --write-tree`（不落工作区） | `B1-3+B1-6` 干净、`B1-3+B1-5` 干净、`B1-4+B1-3` 干净、**`B1-5+B1-6` 冲突于 `js/game.js`**、**`B2-01+B1-4` 冲突（添加/添加）于 `docs/handoff/B1/README.md`** |
| B1-5 bundle | `git bundle list-heads` / `verify` | `d6d770d` @ `refs/heads/deliver/B1-5`，依赖 base `28244a0` |

## 4. 返修项与建议 owner（按严重度，不含「建议重构」类无验收动作条目）

| # | 严重度 | 问题 | 复现（≤6 步） | 期望 / 实际 | 证据 | file:line | 建议 owner |
|---|---|---|---|---|---|---|---|
| R-1 | P0 | `check:pack` 在基线即 FAIL：`.gitignore` 被算进主包 | 1) 干净 clone `28244a0` 2) `npm run check:pack` 3) 读第一行 FAIL 4) 看 `project.config.json` 的 `packOptions.ignore` 无根 dotfile 规则 5) 看白名单只容 4 个根文件 | 期望 PASS 255 文件 / 3.15 MB；实际 FAIL，256 文件 / 3.16 MB | `30-check-pack.raw.txt` | `project.config.json`（`packOptions.ignore`）、`server/package-check.mjs:76-84` | 构建/门禁线 |
| R-2 | P1 | B1-6 把 319 行补丁放进包根目录 `out/`，合并后 `check:pack` 多一条 FAIL | 1) 检 `deliver/B1-6` 2) `node server/package-check.mjs` 3) 读两条 FAIL 4) 看包体 257 / 3.18 MB 5) `git ls-tree` 确认 `out/B1-6/webgl-fallback.patch` 在版本控制内 | 期望交付物不落在打包白名单根；实际 `out/` 未忽略，真机包会带上该 patch | `branch-gates/b16.txt` | `out/B1-6/webgl-fallback.patch`、`project.config.json` | B1-6 作者 + 构建线 |
| R-3 | P1 | `docs/handoff/B1/README.md` 被 B1-4 与本批（B2-01）同时创建 | 1) `git ls-tree deliver/B1-4 docs/handoff/B1/` 2) 同名文件存在（37 行） 3) `git merge-tree` 模拟与 B2-01 合并 4) 出现 add/add 冲突 | 期望单一索引；实际两处同路径，需人工裁决保留方 | `README.md` §3 | `docs/handoff/B1/README.md` | B1-4 作者 / 验收人 |
| R-4 | P1 | B1-5 与 B1-6 在 `js/game.js` 同函数冲突 | 1) `git merge-tree --write-tree deliver/B1-3 refs/.../B1-5`（干净） 2) 换 `deliver/B1-6` 3) 输出「冲突（内容）：合并冲突于 js/game.js」 4) 两边都改 `_finishWorldFromAssets` | 期望可顺序合并；实际后合一方必须 rebase 并重跑门禁 | `README.md` §3 | `js/game.js`（`_startBake`/`_pumpBake`/`_finishWorldFromAssets`） | B1-5 / B1-6 作者 |
| R-5 | P2 | B1-8 `SHA256SUMS.txt` 含未入库的 `__pycache__/*.pyc`，报告称 50/50 | 1) 检出 `deliver/B1-8` 2) `cd docs/handoff/B1/B1-8` 3) `sha256sum -c SHA256SUMS.txt` 4) 见 1 条无法读取 | 期望清单只列版本控制内文件；实际 49 OK + 1 fail | 本表 §3 | `docs/handoff/B1/B1-8/SHA256SUMS.txt` | B1-8 作者 |
| R-6 | P2 | B1-3/B1-5 的 Monkey 断言放宽（`("menu","game","result")` → 加 `world`）缺验收裁决，且与环境相关 | 1) `git diff 28244a0 origin/deliver/B1-3 -- tools/regress/run.py` 2) 看单行断言 3) 基线上跑全量得 327/0（未复现作者所述 326/1） 4) Monkey 终态依赖真实 rAF 与机器速度 | 期望测试改动有明确批准记录；实际作者标「卡外，待 lead 批」，B1-5 又 cherry-pick 了同一改动 | `40-test-regress.raw.txt`、`README.md` §3 | `tools/regress/run.py:985` | 验收人 / B1-3 作者（裁决是否接受该断言放宽） |

## 5. BLOCKED 清单与解锁条件

| 项 | 状态 | 解锁条件 |
|---|---|---|
| `build-gate` 步骤 3/4（模拟器重编译 + console 扫描） | **BLOCKED**：本沙箱无 `douyinide`，脚本报「找不到项目窗口」 | 有抖音开发者工具并打开本项目窗口（或提供 `--window-id` + 可用 CLI）的机器上重跑 `node tools/build-gate.mjs` |
| 真实打包 / 预览码 | **BLOCKED**：`project.config.json` 为占位 AppID `tt0000000000000000`（`build-gate --pack` 会被服务端以 `appid not valid` 拦下） | 提供真实 AppID + 已登录 IDE |
| Playwright（系统 Python） | **已解除**：系统 `python3` 无 playwright 且 PEP 668 拦截系统级安装；已在 `/workspace/.venv` 装 1.61.0 并让脚本用该解释器 | 若要作为 CI 门禁，需在镜像内固化 `playwright + msedge`，不要依赖临时 venv |
| Edge 通道 | **不可用**：容器内无 msedge；回归脚本 `for channel in ("msedge","chrome",None)` 回退到 `chrome` 并成功 | 若验收要求与 CI 同环境，需在带 msedge 的镜像复跑 |
| 抖音真机（触控 / 性能 / 断网 / GPU 黑名单） | **BLOCKED** | 真机 + 真实 AppID + 可关 WebGL 的测试机 |
| B1-5 性能数字 | **未复跑**（不是 BLOCKED，属本批范围外） | 按 `docs/性能/B1-5-海图重烘性能方案.md` §1 探针执行 |
| B1-8 正式投放素材 | **BLOCKED**：现为 `_PREVIEW` 内部样稿 | 修复后的最终 SHA + 真机录屏 + 授权音乐/字体 + 主体资质 |

## 6. 交付与推送状态

- 交付分支：`deliver/B2-01`，基于 `28244a0` 的**单提交**，只新增本批 16 个文档/证据文件（`git show --name-only` 可查，未触碰 `js/**`、`assets/**`、`tools/**`、`project.config.json`）。
- 提交 SHA 与 bundle sha256 **不写死在本文件内**（本文件属于该提交自身，写了会自指冲突），以 bundle 头与共享目录旁附的 `B2-01-SHA256.txt` 为准。
- **远端推送：BLOCKED_AUTH**。`git push --dry-run origin deliver/B2-01` 返回 `致命错误：could not read Username for 'https://github.com': terminal prompts disabled`；本沙箱无 credential helper / CLI 登录 / SSH agent，且不把任何 token 写入命令、remote 或凭证存储。
- 因此按约定改为 **bundle 交付**：`B2-01-deliver-B2-01.bundle`，`refs/heads/deliver/B2-01`；`git bundle verify` 记录的必要前置为 `28244a074c7b9d66eeaa8784973392cf43709bac`。
- 解锁条件：任一具备写权限的凭据（PAT / SSH key / 已登录 `gh`）即可直接 `git push origin deliver/B2-01`，或用 `git fetch ./B2-01-deliver-B2-01.bundle refs/heads/deliver/B2-01` 后推送同 SHA。

## 7. 免责与边界

- 本表所有「复跑结果」均为本沙箱（2026-12-16）一次实测，环境指纹见 `00-env.txt`；换机、换 Node/浏览器版本后数值可能不同。
- 未改 `js/**`、`assets/**`、`tools/**`、`project.config.json`，未改任何 B1 分支，未 `git push` 到他人分支。
- 不代签 PASS：判「通过」时请以验收人复核为依据；本文只给建议标签。
- 全文不含 token、账号、玩家实名信息。
