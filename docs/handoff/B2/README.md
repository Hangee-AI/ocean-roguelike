# B2 验收入口（P17-B2 · B2-03）

> **这是 B2 的唯一验收入口。** B1 八项交付、B2 Wave 0–3 的登记与入口卡片都从这里进。
> 基线：`Hangee-AI/ocean-roguelike` @ `28244a074c7b9d66eeaa8784973392cf43709bac`（2026-12-15）
> 本批：分支 `deliver/B2-03`，只新增 `docs/handoff/B2/**`；未改 `js/**`、`assets/**`、`tools/**`、`project.config.json`，未改任何 B1 分支。
> **本文件不写「通过 / 不通过」。** 状态列只回答两件事：交付物在不在、命令能不能在干净 clone 上复跑。判定归验收人。
> 相关附件：[交付包模板](TEMPLATE.md) · [验收环境与复现命令](environment.md) · [B1 交接索引](../B1/README.md) · [B1 验收对应表](../B1-acceptance.md)
>
> **链接可用性说明**：`../B1/README.md` 与 `../B1-acceptance.md` 目前只在 `deliver/B2-01` 分支，尚未合入 `main`；
> 在 `deliver/B2-03` 单分支上这两条相对链接会 404，验收时可先 `git show origin/deliver/B2-01:docs/handoff/B1/README.md` 取内容，
> 或先合并 B2-01。本文件**不复制**这两份的结论，只引用其路径。

## 0. 怎么用这个入口（4 步）

1. 先读 §2.1 总表，按任务号跳到对应卡片，卡片里有分支 / SHA / 文件清单 / 测试命令 / 原始输出位置。
2. 想复跑：照 [environment.md](environment.md) §2 建一个仓库内的临时 venv，再执行 §3 的四条门禁与 §4 的回归。
3. 想核对证据真实性：每张卡片的「原始输出」指向**交付分支内**的日志；本批独立复跑的结果在 [`evidence/`](evidence/)。
4. B2 各波次交付后，把卡片填进 §3 的 Wave 表；**不要**另开第二份入口文档。

## 1. 入口卡片字段（每个入口都必须齐全）

| 字段 | 说明 |
|---|---|
| 任务 ID | 与任务书一致 |
| 分支 | `deliver/<任务号>`；未推远端写「bundle（未推）」+ 路径 |
| commit SHA | 40 位；运行时代码提交与分支 tip 不同时两个都写 |
| 文件清单 | 数量 + 关键路径（逐文件清单放交付目录内） |
| 测试命令 | 可复制执行、无本机私有路径 |
| 测试原始输出 | 仓库内路径 + 退出码 + 用时 |
| 打包 / 生成日期 | 实际执行日 `YYYY-MM-DD` |
| 已知限制 | 未验项 + 原因 + 解锁条件 |
| 验收状态 | 待验收 / 待交付 / 缺失 / BLOCKED（不写结论） |

模板与硬性规则见 [TEMPLATE.md](TEMPLATE.md)。

## 2. B1 交付包（8 项）

### 2.1 总表

| 任务 ID | 分支 | commit SHA | 证据路径（分支内） | 交付状态 |
|---|---|---|---|---|
| B1-1 | **无** | — | 无本项证据（旁证见卡内） | **缺失（无交付物）** |
| B1-2 | **无** | — | 无本项证据（旁证见卡内） | **缺失（无交付物）** |
| B1-3 | `deliver/B1-3` | `a84b18a2fff050a40fd7bcb3bf6b28860bced8c4` | `docs/handoff/B1/B1-3/`（70 文件）、`docs/handoff/REPORT_B1-3.md` | 待验收 |
| B1-4 | `deliver/B1-4` | `f3879a95c7c02292f94aa8803435ac9fbb11dc86` | `docs/audit/P17-audit-20261215.md`、`docs/handoff/B1/B1-4/evidence/p17-20261215.zip` | 待验收 |
| B1-5 | `deliver/B1-5` | `d6d770d8bfee4b647f4b17975913693ca3d0978b` | `docs/handoff/B1/B1-5/`（58 文件）、`docs/handoff/REPORT_B1-5.md` | 待验收（远端已存在，见卡内） |
| B1-6 | `deliver/B1-6` | `960f9195fb6f9c75e70c24e19710ac51c8275310` | `docs/handoff/REPORT_B1-6.md`、`docs/perf/webgl-fallback.md`、`out/B1-6/webgl-fallback.patch` | 待验收 |
| B1-7 | `deliver/B1-7` | `6d71935520363d900105f9393c6e4e9d8946ae8d` | `docs/handoff/B1/B1-7/`（5 文件）、`docs/叙事/**`、`docs/handoff/REPORT_B1-7.md` | 待验收 |
| B1-8 | `deliver/B1-8` | `bbe27c9ddce455439f6fb2f0c690e44116f85bdb` | `docs/handoff/B1/B1-8/`（50 文件）、`docs/handoff/REPORT_B1-8.md` | 待验收 |

远端实际存在的分支（`git ls-remote --heads origin`，2026-12-16 13:27 CST 复核）：
`main`、`deliver/B1-3`、`deliver/B1-4`、`deliver/B1-5`、`deliver/B1-6`、`deliver/B1-7`、`deliver/B1-8`、`deliver/B2-01`。
**没有 `deliver/B1-1`、`deliver/B1-2`。**

> 与 [B1 交接索引](../B1/README.md) 的差异只有一处事实更新：B2-01 记录「B1-5 未推远端、bundle 在共享盘且已被清理」；
> B2-03 于 2026-12-16 13:27 复核，`refs/heads/deliver/B1-5` 已在远端且指向 `d6d770d`。B1-5 的验收结论仍由验收人给，不在本文件。

### 2.2 B1-1 · 菜单/启动前置 P0（横屏 ≥568 高冷启动黑屏）

- **分支**：无。**commit SHA**：无。
- **文件清单**：无。远端无 `deliver/B1-1`，仓库内无补丁、无报告、无证据目录。
- **测试命令**：无交付物，无法复跑。
- **原始输出**：无本项输出。间接旁证：`deliver/B1-3` 的 `docs/handoff/B1/B1-3/logs/cold-boot-main-vs-b13.json`（main 与本分支同栈崩溃对照）；`deliver/B1-4` 的 zip 内 `boot-1280x720.png`、`boot-1024x600.png`。
- **打包/生成日期**：—（无产物）。
- **已知限制**：职责口径转述自他项报告与审计（仓库内无 B1 任务书），需 parent 确认。它是 B1-3、B1-8 的 1280×720 档前置，未落地前这两项的 1280 结论均不成立。
- **验收状态**：**缺失（无交付物）**。

### 2.3 B1-2 · 开局 30 秒节奏（首升级 / 首条操作提示）

- **分支**：无。**commit SHA**：无。
- **文件清单**：无。远端无 `deliver/B1-2`，无补丁、无报告、无证据目录。
- **测试命令**：无交付物，无法复跑。
- **原始输出**：无本项输出。现状旁证：`deliver/B1-4` 审计 P2-2（6 s 三选一面板与首条提示同帧，提示被推迟到约 9 s），截图 `open30-06s.png`、`open30-10s.png` 在 B1-4 的 zip 内。
- **打包/生成日期**：—（无产物）。
- **已知限制**：职责口径（「首升级 25–40 秒」）转述自 B1-8 报告，需 parent 确认；本项没有任何可复跑交付物。
- **验收状态**：**缺失（无交付物）**。

### 2.4 B1-3 · 剧情卡点击可靠性 + 启航重入

- **分支**：`deliver/B1-3`　**commit SHA**：`a84b18a2fff050a40fd7bcb3bf6b28860bced8c4`（tip，2026-12-16 01:30 CST）
- **文件清单**：75 文件（+6795 / −13）。运行时代码 `js/input.js`、`js/worldmap.js`、`js/worldgame.js`；测试改动 `tools/regress/run.py`；补丁 `docs/handoff/B1/B1-3/patches/B1-3-runtime.patch`；证据 `docs/handoff/B1/B1-3/`（70 文件 = `logs/` 27 + `screenshots/` 28 + `videos/` 8 + `patches/` 1 + 根部 6：`README.md`、`click-results.json|csv`、`cold-click-results.json`、`verify_click.py`、`verify_cold_click.py`）；汇总 `docs/handoff/REPORT_B1-3.md`。
- **测试命令**：
  ```bash
  node tools/build-gate.mjs --skip-sim
  node tools/check_text_values.mjs
  node server/package-check.mjs
  python tools/regress/run.py
  python docs/handoff/B1/B1-3/verify_cold_click.py    # 冷启动点击验收，写回本目录
  python docs/handoff/B1/B1-3/verify_click.py         # 旧夹具轮次（含 1280 响应垫片）
  ```
- **原始输出**：分支内 `docs/handoff/B1/B1-3/logs/`（如 `regress-full-327.log`、`check-text-final.log`、`build-gate-final.log`、`check-pack.log`）与 `click-results.json`、`cold-click-results.json`；本批复跑见 [`evidence/50-branch-gates.txt`](evidence/50-branch-gates.txt) 与 [`evidence/90-b1-3-cold-click.txt`](evidence/90-b1-3-cold-click.txt)（`verify_cold_click.py` 独立复跑：320×568 / 390×844 各 10/10 卡外关闭、10/10 不穿透、10/10「继续」首点，console/pageerror = 0/0；1280×720 记 BLOCKED；退出码 2 = 脚本约定的外部阻塞语义）。
- **打包/生成日期**：2026-12-16。
- **已知限制**：`1280×720` 真实冷启动 BLOCKED（依赖 B1-1）；`tools/regress/run.py:985` 的 `world` 白名单改动待裁决（同上表 R-6）；无抖音真机 / IDE 验证。补丁 `B1-3-runtime.patch` **只含 3 个运行时 JS**，不含 `tools/regress/run.py`，故 apply 后该文件与分支不一致（见 §2.11 D-2）。`verify_click.py`（旧夹具轮次、1280 含响应垫片）本批**未复跑**，只复跑了 `verify_cold_click.py`。
- **验收状态**：待验收。

### 2.5 B1-4 · P17 全量可玩性审计

- **分支**：`deliver/B1-4`　**commit SHA**：`f3879a95c7c02292f94aa8803435ac9fbb11dc86`（tip，2026-12-15 23:36 CST）
- **文件清单**：3 文件（+373）。`docs/audit/P17-audit-20261215.md`（336 行）、`docs/handoff/B1/B1-4/evidence/p17-20261215.zip`（62,892,474 字节）、`docs/handoff/B1/README.md`（37 行索引雏形）。
- **测试命令**：
  ```bash
  sha256sum docs/handoff/B1/B1-4/evidence/p17-20261215.zip
  unzip -t docs/handoff/B1/B1-4/evidence/p17-20261215.zip
  node tools/build-gate.mjs --skip-sim && node tools/check_text_values.mjs && node server/package-check.mjs
  ```
- **原始输出**：zip 自身 + [`evidence/60-evidence-integrity.txt`](evidence/60-evidence-integrity.txt)。本批复核：`sha256=122becdc2e6e196c8d69b790ebbc66a116a27c87fdadcc08b7e265875827d2d8`，`unzip -t` 无错误，109 entries = 107 文件 + 2 目录。
- **打包/生成日期**：2026-12-15。
- **已知限制**：审计环境无真实 AppID / 真机 / 包体上限真值；P0-1、P0-2 的真机命中率与 648 局平衡未覆盖；其 `docs/handoff/B1/README.md` 与 B2-01 汇总版同路径，合并时需指定保留方（见 B1 验收表 R-3）。
- **验收状态**：待验收。

### 2.6 B1-5 · 海图重烘性能（海床缓存 + 分帧预算）

- **分支**：`deliver/B1-5`　**commit SHA**：`d6d770d8bfee4b647f4b17975913693ca3d0978b`（tip，2026-12-16 02:54 CST）；运行时代码提交 `c38a6f18b2c31a5626cf2e9b0ff883b42c42b461`，回归修复提交 `b06aee3b05f60b2f707588b30e697b16cebcf691`。
- **文件清单**：64 文件（+8489 / −26）。运行时 `js/game.js`、`js/seabed.js`；工具 `tools/b15_perf_probe.py`；补丁 `docs/handoff/B1/B1-5/patch/B1-5-runtime.patch`；方案 `docs/性能/B1-5-海图重烘性能方案.md`；证据 `docs/handoff/B1/B1-5/`（58 文件 = `json/` 16 + `logs/` 35 + `screenshots/` 6 + `patch/` 1）；报告 `docs/handoff/REPORT_B1-5.md`。
- **测试命令**：
  ```bash
  node tools/build-gate.mjs --skip-sim
  node tools/check_text_values.mjs
  node server/package-check.mjs
  python tools/regress/run.py --quick
  python tools/regress/run.py --only runs
  python tools/regress/run.py
  python tools/b15_perf_probe.py          # 需自带 Chrome/Playwright 与静态服务，见方案 §1
  ```
- **原始输出**：分支内 `docs/handoff/B1/B1-5/logs/`（`final3-regress-327-pass.log`、`final4-gate-*.log`、`final-gate-pack-fail.log` 等）与 `json/`（`final-before|after-*.json`）；本批复跑见 [`evidence/50-branch-gates.txt`](evidence/50-branch-gates.txt)。
- **打包/生成日期**：2026-12-16。
- **已知限制**：性能数字（4× CPU 节流冷切换中位 3440.9 ms → 779.5 ms）为分支自述，本批未复跑探针；真机 / 抖音 IDE 未验；未 Worker 化；`high` 档海床缓存约 7.3 MiB 需真机看峰值内存。B2-01 记录的「未推远端 / bundle 已被清理」已不适用（分支现在在远端）。
- **验收状态**：待验收。

### 2.7 B1-6 · WebGL 不可用 → 2D 海面降级

- **分支**：`deliver/B1-6`　**commit SHA**：`960f9195fb6f9c75e70c24e19710ac51c8275310`（tip，2026-12-15 16:47 CST，单提交）
- **文件清单**：6 文件（+843 / −14）。`js/game.js`、`js/seagl.js`、`tools/regress/run.py`（新增 `--only nogl` 与 14 项用例）、补丁 `out/B1-6/webgl-fallback.patch`、说明 `docs/perf/webgl-fallback.md`、报告 `docs/handoff/REPORT_B1-6.md`。
- **测试命令**：
  ```bash
  node tools/build-gate.mjs --skip-sim
  node tools/check_text_values.mjs
  node tools/release-check.mjs --skip-sim
  python tools/regress/run.py --only nogl
  python tools/regress/run.py --quick
  ```
- **原始输出**：报告内嵌原始片段（`docs/handoff/REPORT_B1-6.md` §2.6–§2.7）；本批复跑见 [`evidence/80-b1-6-nogl.txt`](evidence/80-b1-6-nogl.txt) 与 [`evidence/50-branch-gates.txt`](evidence/50-branch-gates.txt)。
- **打包/生成日期**：2026-12-15。
- **已知限制**：运行中 `webglcontextlost` 不自动降级；补丁落在包根 `out/` 使 `check:pack` 多一条 FAIL（257 文件 / 3.18 MB，本批复现）；仅验 `low`（有 GL）与 `high`（无 GL），2D 兜底与 GL 不等价需美术确认。
- **验收状态**：待验收。

### 2.8 B1-7 · 事件 / 航记 / 剧情卡首批文案

- **分支**：`deliver/B1-7`　**commit SHA**：`6d71935520363d900105f9393c6e4e9d8946ae8d`（tip，2026-12-16 00:07 CST）
- **文件清单**：9 文件（+732）。`docs/叙事/{五海域事件-首批,航记图鉴-首批,剧情卡修订-前两区及五区}.md`、`docs/handoff/B1/B1-7/{README.md,length-check.txt}`、`docs/handoff/B1/B1-7/text/`（3 份同文副本）、`docs/handoff/REPORT_B1-7.md`。**不含检查脚本、不含代码补丁。**
- **测试命令**：本项为 D 类（纯文档），交付方未跑门禁；可复跑的是文件一致性与静态检查结果：
  ```bash
  cd docs/handoff/B1/B1-7 && sha256sum text/*.md
  cat docs/handoff/B1/B1-7/length-check.txt    # SUMMARY events=30/30 bios=19/19 stories=10/10 failures=0
  node tools/check_text_values.mjs             # 文本未落库，此项只证明未破坏现有 33 项
  ```
- **原始输出**：`docs/handoff/B1/B1-7/length-check.txt`（104 行，`RESULT PASS`）；本批复核 3/3 副本与 `docs/叙事/` 正文 sha256 相同，见 [`evidence/60-evidence-integrity.txt`](evidence/60-evidence-integrity.txt)。
- **打包/生成日期**：2026-12-16。
- **已知限制**：文本未落库到 `js/**`，落库后必须重跑 `check:text` 与 `build-gate`，并做窄屏剧情卡 / 事件横幅复核；`docs/剧情线.md` 未改写，新旧文本并存；长度检查脚本未入库，第三方无法独立复算。
- **验收状态**：待验收（文档类）。

### 2.9 B1-8 · 抖音首轮素材包

- **分支**：`deliver/B1-8`　**commit SHA**：`bbe27c9ddce455439f6fb2f0c690e44116f85bdb`（tip，2026-12-16 00:57 CST）
- **文件清单**：52 文件（+3338）。`docs/handoff/B1/B1-8/`（50 文件 = `evidence/` 10 + `screenshots/` 17 + `covers/` 9 + `animatics/` 2 + 根部 12：`README.md`、`SHA256SUMS.txt`、分镜/卖点/合规/素材/封面/标题/尺寸等文案）+ `docs/marketing/抖音首轮素材包.md` + `docs/handoff/REPORT_B1-8.md`。
- **测试命令**：
  ```bash
  node tools/build-gate.mjs --skip-sim
  node tools/check_text_values.mjs
  node server/package-check.mjs
  cd docs/handoff/B1/B1-8 && sha256sum -c SHA256SUMS.txt
  # 探针：先在工作区装 Node 版 Playwright，再起静态服务（两者须在同一 shell 内）
  PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm i playwright@1.61.0
  python3 -m http.server 8123 --bind 127.0.0.1 &
  B18_BASE_URL=http://127.0.0.1:8123 B18_CHROME=/opt/google/chrome/chrome \
    B18_OUT=/tmp/b18-reprobe node docs/handoff/B1/B1-8/evidence/capture-probe.mjs
  ```
  > `B18_CHROME` 必须指向**真实浏览器二进制**；若 `command -v google-chrome` 返回的是启动器 shim，探针会报 `Cannot open managed browser`（本批实测）。
- **原始输出**：分支内 `docs/handoff/B1/B1-8/evidence/`（`validation.json`、`probe-run.json`、`probe-run-02.json`、`map-captures.json`、`build-gate.txt`、`check-text.txt`、`package-check.txt`）；本批复核 `sha256sum -c` = **49 OK / 1 无法读取**（清单含未入库的 `evidence/__pycache__/render_previews.cpython-313.pyc`），见 [`evidence/60-evidence-integrity.txt`](evidence/60-evidence-integrity.txt)；探针独立复跑 `EXIT=0`，产出 11 张 `960×540` PNG + `probe-run-reproduced.json`（seed `marketing008` / `isles` / `sail` / `gunner` / `win=true` / `time=180` / `level=9`，与分支声明一致），见 [`evidence/90-b1-8-probe.txt`](evidence/90-b1-8-probe.txt)。
- **打包/生成日期**：2026-12-16。
- **已知限制**：封面 / 任务图均为 `_PREVIEW` 内部样稿；关键帧为 `960×540` 桌面探针（1280 档受 B1-1 阻断），无真机连续录屏；真实 AppID、主体资质、适龄标识、平台隐私授权仍 BLOCKED。探针脚本已由本批独立跑通，但**不代表**素材可投放，也不替代真机录屏。
- **验收状态**：待验收。

### 2.10 共同门禁：B2-03 独立复跑（干净 clone @ `28244a0`）

命令与原始输出：[`evidence/10`–`12`、`20`、`30`、`40`、`50`、`60`、`80`、`90`](evidence/)。

| 命令 | 结果 | EXIT | 原始输出 |
|---|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS：104 文件 / 239 import / 缺失 0 | 0 | [`10-build-gate-skip-sim.txt`](evidence/10-build-gate-skip-sim.txt) |
| `node tools/build-gate.mjs` | **BLOCKED**：`[FAIL] 找不到项目窗口：先在 IDE 打开该项目，或传 --window-id` | 1 | [`11-build-gate-full.txt`](evidence/11-build-gate-full.txt) |
| `node tools/release-check.mjs --skip-sim` | FAIL（1/5）：打包裁剪门禁 | 1 | [`12-release-check-skip-sim.txt`](evidence/12-release-check-skip-sim.txt) |
| `node tools/check_text_values.mjs` | PASS：33 项，失败 0 项 | 0 | [`20-check-text.txt`](evidence/20-check-text.txt) |
| `node server/package-check.mjs` | FAIL：`.gitignore` 混入；256 文件 / 3.16 MB（上限 4.00 MB） | 1 | [`30-check-pack.txt`](evidence/30-check-pack.txt) |
| `python tools/regress/run.py` | **PASS：327 项，失败 0 项**（Chrome 157 / `960×540` / ≈11 分 30 秒，13:28:29→13:39:56） | 0 | [`40-test-regress-327.txt`](evidence/40-test-regress-327.txt) |

回归分节计数（与 `28244a0` 基线的 327 项一致）：

| 节 | 内容 | PASS |
|---|---|---|
| [1] | 存档与结算 | 149 |
| [2] | 极端操作与边界条件 | 24 |
| [3] | 环境异常 | 25 |
| [4] | 20 局混合模式 × 五张地图 | 106 |
| [5] | Monkey 500+ 次随机点击 | 7 |
| [6] | 连续 10 局不重启 | 16 |
| 合计 | | **327** |

单分支定点复跑（按分支）：

| 命令 | 结果 | EXIT | 原始输出 |
|---|---|---|---|
| `python tools/regress/run.py --only nogl`（`deliver/B1-6`） | **PASS：14 项，失败 0 项** | 0 | [`80-b1-6-nogl.txt`](evidence/80-b1-6-nogl.txt) |
| `python docs/handoff/B1/B1-3/verify_cold_click.py`（`deliver/B1-3`） | 320×568 / 390×844 各 **10/10 卡外关闭、10/10 不穿透、10/10 继续首点**，console/pageerror 0/0；1280×720 **BLOCKED** | 2（外部阻塞） | [`90-b1-3-cold-click.txt`](evidence/90-b1-3-cold-click.txt) |
| `node docs/handoff/B1/B1-8/evidence/capture-probe.mjs`（`deliver/B1-8`） | 产出 11 张 PNG + `probe-run-reproduced.json`，`seed=marketing008 / win=true / time=180 / level=9` | 0 | [`90-b1-8-probe.txt`](evidence/90-b1-8-probe.txt) |

分支级三快门槛（`--skip-sim` / `check_text_values` / `package-check`，逐个 worktree 实跑，原始输出 [`50-branch-gates.txt`](evidence/50-branch-gates.txt)）：

| 分支 | build-gate | check:text | check:pack |
|---|---|---|---|
| `deliver/B1-3` `a84b18a` | PASS 104/239 | PASS 33/0 | FAIL：`.gitignore`（256 / 3.16 MB） |
| `deliver/B1-4` `f3879a9` | PASS 104/239 | PASS 33/0 | FAIL：`.gitignore`（256 / 3.16 MB） |
| `deliver/B1-5` `d6d770d` | PASS 104/239 | PASS 33/0 | FAIL：`.gitignore`（256 / 3.16 MB） |
| `deliver/B1-6` `960f919` | PASS 104/239 | PASS 33/0 | **FAIL ×2**：`.gitignore` + `out/B1-6/webgl-fallback.patch`（257 / 3.18 MB） |
| `deliver/B1-7` `6d71935` | PASS 104/239 | PASS 33/0 | FAIL：`.gitignore`（256 / 3.16 MB） |
| `deliver/B1-8` `bbe27c9` | PASS 104/239 | PASS 33/0 | FAIL：`.gitignore`（256 / 3.16 MB） |

> `package-check` 的 FAIL 在 `28244a0` 基线即存在（根 `.gitignore` 不在根文件白名单），不是某个分支引入；B1-6 另加一条自身引入的 FAIL。
> 本批**没有**修改 `project.config.json` 或 `server/package-check.mjs` 去让它变绿——那属于构建/门禁线的处置，不在 B2-03 范围。

本批实跑命令计数：**27 条可复跑命令**（基线门禁 6 + 6 个分支 × 3 = 18 + `--only nogl` 1 + B1-3 冷启动点击 1 + B1-8 探针 1），
另有 2 条环境准备（`npm i playwright@1.61.0`、`playwright install ffmpeg`）、4 组证据核验（B1-4 zip 摘要与结构、B1-7 副本一致性、B1-8 校验清单、3 个补丁 apply + 逐字节比对）与 7 条敏感信息检索（§6）。

### 2.11 本批复核中与既有记录不一致的 4 处事实

只登记差异，不判定谁对谁错；原始命令输出见 [`60-evidence-integrity.txt`](evidence/60-evidence-integrity.txt)、[`50-branch-gates.txt`](evidence/50-branch-gates.txt)。

| # | 既有记录 | B2-03 实测 | 影响面 |
|---|---|---|---|
| D-1 | [B1 交接索引](../B1/README.md) §2.6：B1-5「bundle 未推远端，共享盘已清理」 | `git ls-remote` 2026-12-16 13:27 显示 `refs/heads/deliver/B1-5 = d6d770d`，**分支已在远端** | 验收人可直接 `git fetch`，无需 bundle |
| D-2 | B1-3 报告：补丁「可在 `28244a0` 干净 apply」 | `git apply --check` 通过；apply 后 3 个 JS 与分支**逐字节一致**，但补丁只含 `js/input.js`、`js/worldgame.js`、`js/worldmap.js`（`grep -c '^diff --git'` = 3），**不含** `tools/regress/run.py` 的 `world` 白名单改动 → 该文件与分支不一致 | 只用补丁重建分支会丢掉那条测试断言；裁决仍走 B1 验收表 R-6 |
| D-3 | B1-8 报告：`SHA256SUMS.txt` 50/50 通过 | `sha256sum -c` = **49 OK / 1 无法读取**（`evidence/__pycache__/render_previews.cpython-313.pyc` 未入库） | 与 B1 验收表 R-5 一致，B2-03 复现同一结果 |
| D-4 | 无记录（环境问题） | 在待测 clone **内部**建 git worktree 后跑 `check:pack`，包体从 `256 文件 / 3.16 MB` 变为 **794 文件 / 83.18 MB**（worktree 目录被算进包） | 复现步骤见 [environment.md](environment.md) §6 第 1 条；本批已把 worktree 移出 clone 后重跑 |

### 2.12 BLOCKED 与未实测清单

| 项 | 状态 | 原因 / 解锁条件 |
|---|---|---|
| `node tools/build-gate.mjs`（完整 4 步） | **BLOCKED** | 无 `douyinide`，`[FAIL] 找不到项目窗口`；需装有抖音开发者工具且已打开本项目的机器（或 `--window-id` + 可用 CLI） |
| 真实打包 / 预览码 | **BLOCKED** | `project.config.json` 为占位 AppID `tt0000000000000000`，服务端会拒绝 |
| 抖音真机（触控 / 性能 / 断网 / GPU 黑名单） | **BLOCKED** | 无真机、无真实 AppID；B1-3 / B1-5 / B1-6 / B1-8 的真机结论均待此项 |
| `1280×720` 桌面档的菜单/启动类验收 | **BLOCKED** | 依赖 B1-1（`js/menu.js` 构造期 `gap is not defined`，main 既有）；B1-3 已撤回该档「垫片通过」效力 |
| B1-5 性能数字（3440.9 → 779.5 ms） | **未复跑** | 需按 `docs/性能/B1-5-海图重烘性能方案.md` §1 跑 `tools/b15_perf_probe.py`；本批只跑了门禁与回归 |
| B1-7 长度检查 | **无法独立复算** | 检查脚本未入库，仅有 `length-check.txt` 结果；只复核了 3 份副本与正文 sha256 相同 |
| B1-8 素材正式投放 | **BLOCKED** | 现为 `_PREVIEW` 内部样稿；缺真机录屏、授权音乐/字体、主体资质与合规材料 |

## 3. B2 波次入口（Wave 0–3）

**Wave 0–2 目前均无交付物；Wave 3 已登记 B2-20（三套输入原型，未过 G1）。** 下表是登记位；每波交付后把「任务 ID / 分支 / SHA / 文件清单 / 测试命令 / 原始输出 / 日期」补齐，
并按 [TEMPLATE.md](TEMPLATE.md) 建 `docs/handoff/B2/W<N>-<任务号>/README.md`。

### 3.1 总表

| 波次 | 任务 ID | 分支 | commit SHA | 交付目录 | 状态 |
|---|---|---|---|---|---|
| Wave 0 | 待派发 | — | — | `docs/handoff/B2/W0-<任务号>/` | **待交付** |
| Wave 1 | 待派发 | — | — | `docs/handoff/B2/W1-<任务号>/` | **待交付** |
| Wave 2 | 待派发 | — | — | `docs/handoff/B2/W2-<任务号>/` | **待交付** |
| Wave 3 | B2-20 | `deliver/B2-20` | `2e5c672416689c0ba7f4b871519ed29196bbcfe0` | `docs/handoff/B2/W3-B2-20/` | **待验收（原型，未过 G1，不得计入验收通过）** |

> 「待派发」= 仓库内没有对应的 B2 任务书或分支，本批不臆造任务 ID。

### 3.2 占位卡片（交付时替换）

#### Wave 0 —— 待交付

- **任务 ID**：待派发
- **分支**：—（推送后写 `deliver/B2-W0-<任务号>`；未推远端则写 bundle 路径与 SHA）
- **commit SHA**：—
- **文件清单**：—
- **测试命令**：—
- **测试原始输出**：—
- **打包 / 生成日期**：—
- **已知限制**：—
- **验收状态**：**待交付**

#### Wave 1 —— 待交付

- **任务 ID**：待派发　**分支**：—　**commit SHA**：—　**文件清单**：—
- **测试命令**：—　**测试原始输出**：—　**打包 / 生成日期**：—
- **已知限制**：—　**验收状态**：**待交付**

#### Wave 2 —— 待交付

- **任务 ID**：待派发　**分支**：—　**commit SHA**：—　**文件清单**：—
- **测试命令**：—　**测试原始输出**：—　**打包 / 生成日期**：—
- **已知限制**：—　**验收状态**：**待交付**

#### Wave 3 —— B2-20 键盘＋手柄＋触控三套输入（原型）

> **原型，未过 G1，不得计入验收通过。**

- **任务 ID**：B2-20
- **分支**：`deliver/B2-20`（基于 `deliver/B2-03` @ `46edbcfd3232ba25482642132f4fb0eddb338a62`）
- **推送**：BLOCKED_AUTH（无凭据）；交付方式为 git bundle，绝对路径 / sha256 / ref 见交付回执
- **commit SHA**：`2e5c672416689c0ba7f4b871519ed29196bbcfe0`（运行时代码）；分支 tip 为本文档提交（见交付回执）
- **基线**：`28244a074c7b9d66eeaa8784973392cf43709bac`
- **产物路径**：`js/input.js`、`js/game.js`、`js/worldgame.js`、`js/menu.js`、`preview.html`、
  `docs/handoff/B2/W3-B2-20/`（README / logs / screenshots / artifacts / MANIFEST）
- **文件清单**：`docs/handoff/B2/W3-B2-20/MANIFEST.txt`
- **测试命令**：
  ```bash
  node tools/build-gate.mjs --skip-sim
  npm run check:text
  PYTHONUNBUFFERED=1 python tools/regress/run.py
  ```
- **测试原始输出**：
  - `W3-B2-20/logs/10-build-gate.txt`（EXIT=0）
  - `W3-B2-20/logs/20-check-text.txt`（EXIT=0，33/0）
  - `W3-B2-20/logs/30-regress.txt`（EXIT=1，326/1；`31-regress-r2.txt` 同结果）
  - `W3-B2-20/logs/32-regress-baseline-main-28244a0.txt`（基线同样 326/1）
  - `W3-B2-20/logs/60-e2e-console.txt`（console error 0 / pageerror 0）
- **截图 / 录屏**：`W3-B2-20/screenshots/`（960×540，键盘 8 张 / 手柄 6 张 / 触控 2 张，2026-12-16）
- **打包 / 生成日期**：2026-12-16
- **已知限制**：
  1. 手柄证据为注入 `navigator.getGamepads` 假设备，沙箱无真实手柄；真机 / 桌面容器未验。
  2. Gamepad API 只在浏览器/桌面容器可用，抖音真机仍走触控（真机 BLOCKED，同 B2 其他项）。
  3. 暂停为原型：联机局不支持；触控端没有暂停按钮。
  4. 键盘/手柄只驱动 1P；键位写死，无自定义/布局切换。
  5. `1280×720` 桌面档 BLOCKED（沿用 B1-1）。
  6. 回归 326/1：Monkey「页面仍可交互」落在 `scene='world'`，基线 `28244a0` 同样失败，
     非本批引入；B2-03 记录的 327/0 在本沙箱不可复现，未改测试绕过。
- **验收状态**：**待验收（原型，未过 G1，不得计入验收通过）**

### 3.3 每波交付时的登记流程

1. 按 [TEMPLATE.md](TEMPLATE.md) 建 `W<N>-<任务号>/` 并跑完四条门禁，原始输出存 `logs/*.txt`。
2. 用模板 §3 的骨架写该目录的 `README.md`，字段齐全、命令不含本机私有路径。
3. 回填本文件 §3.1 的 Wave 表与该波占位卡片，状态从「待交付」改为「待验收」。
4. 自检 §6 的检索命令，把结果存 `logs/70-secret-scan.txt`。
5. 不改 §2（B1 已交付部分）的任何事实行；B1 结论变更只在 [B1 验收对应表](../B1-acceptance.md) 里更新。

## 4. 交付包模板

见 [TEMPLATE.md](TEMPLATE.md)：目录结构、每项必填字段、入口卡片骨架、8 条硬性规则（不进包 / 不放私有路径 / 补丁位置 / 不写密钥 / 大文件 / bundle 摘要 / 不代签结论）。

要点速记：

- 目录：`docs/handoff/B2/W<N>-<任务号>/{README.md,logs/,screenshots/,videos/,patch/,artifacts/}`
- 原始输出一律 `.txt`（`.log` 被 `.gitignore` 忽略）
- 必填：任务号 / 分支 / SHA / 产物路径 / 测试命令与原始输出 / 截图或录屏 / 已知限制 / 日期 / 状态
- 补丁只能放 `docs/handoff/**`（被 `docs` 忽略规则覆盖），禁止 `out/`、仓库根

## 5. 验收环境

完整说明与陷阱清单：[environment.md](environment.md)。摘要：

| 项 | 值 |
|---|---|
| Node / npm | v22.23.4 / 10.9.9 |
| Python / Playwright | 3.13.5 / 1.61.0（仓库内临时 `.venv`） |
| 浏览器 | Chrome 157.0.8103.38 headless（`channel="chrome"`）；无 msedge |
| 屏幕方向 / 视口 | 横屏 `960×540` DPR 1 为主；竖屏 `320×568`、`390×844`；`1280×720` BLOCKED |
| 设备 | 桌面容器，**无抖音真机、无 IDE、无真实 AppID** |

三条最容易踩的坑：不要在待测 clone 内建 worktree（会把包体算成 794 文件 / 83.18 MB）；回归必须加 `PYTHONUNBUFFERED=1`；`build-gate` 不加 `--skip-sim` 在本环境必然 FAIL。

## 6. 无 token / 无私钥 / 无玩家实名信息的自检

### 6.1 检索命令

在仓库根目录执行（只读，不改任何文件）：

```bash
# ① 凭据类：GitHub / 云厂商 / 通用形式 / PEM 私钥头
git grep -nIE "gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----" -- .

# ② 私钥与证书文件
git ls-files | grep -Ei '\.(pem|key|p12|pfx|jks|keystore)$'

# ③ 账号口令字面量
git grep -nIE '(password|passwd|secret|api[_-]?key|access[_-]?token)[[:space:]]*[:=][[:space:]]*["'"'"'][^"'"'"']{8,}["'"'"']' -- .

# ④ 真实联系方式：11 位手机号 / 私人邮箱（PCRE 边界，避免命中 SHA 里的数字串）
git grep -nIP '(?<![0-9a-fA-F])1[3-9][0-9]{9}(?![0-9a-fA-F])|[A-Za-z0-9._%+-]+@(qq|163|126|gmail|outlook)\.com' -- .

# ④b 实名类中文关键词（占位符与「不收集手机号」类合规声明属预期命中，需人工看成因）
git grep -nIE "身份证|真实姓名|实名认证|手机号|联系电话" -- .

# ⑤ AppID 真值（本项目应为占位 tt0000000000000000）
git grep -oE '"appid":"[^"]+"' -- project.config.json

# ⑥ 未跟踪 / 未提交残留（只应剩本批的 A 状态文档）
git status --porcelain

# ⑦ 全历史检索
git log -p --all | grep -cIE "gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----"
```

### 6.2 本批结果（2026-12-16 13:33 CST，原始输出 [`evidence/70-secret-scan.txt`](evidence/70-secret-scan.txt)）

| 检索 | 结果 |
|---|---|
| ① 凭据类（GitHub PAT / AWS / OpenAI / Slack / PEM） | **0 命中**（退出码 1） |
| ② 私钥 / 证书文件 | **0 个** |
| ③ 口令字面量 | **0 命中** |
| ④ 11 位手机号 / 私人邮箱 | **0 命中**（PCRE 边界已排除 SHA 内数字串） |
| ④b 实名类中文关键词 | 28 行，全部为 `【联系电话】` 占位符、隐私政策「不收集手机号」陈述、法务文案 |
| ④c ④b 剔除占位与否定式陈述后的剩余 | 1 行，是本文件 §6.1 的检索命令自身（自指），不是真实值 |
| ⑤ AppID | `"appid":"tt0000000000000000"` = 占位值，非真实 AppID |
| ⑥ 未跟踪残留 | 只有本批 3 个 `A  docs/handoff/B2/*` 文档 |
| ⑦ 全历史（`git log -p --all`） | **0 命中** |

边界：

- 上述是**字面量检索**，不能证明「不存在凭据泄露」的所有形式（例如编码、分段拼接、外部 URL 内的查询串、二进制文件内嵌文本）。
- 检索覆盖 git 索引内已跟踪文件（含本批 `git add` 的文档），不含 `.git` 内部；⑥ 证明工作区无其它未提交残留。
- 二进制证据（B1-8 的 png / mp4、B1-4 的 zip）未被文本检索覆盖：这些文件由各交付分支自带 `SHA256SUMS.txt` / 复核记录约束，本批只核对了校验和，未做二进制内嵌文本扫描。
- 本批未写入任何 token / 私钥 / 真实 AppID / 玩家信息；推送因无凭据 BLOCKED（§7），bundle 与文档中均不含凭据。

## 7. 推送状态与交付方式

- 本批分支 `deliver/B2-03`，基于 `28244a0` 的**单提交**，只新增 `docs/handoff/B2/**`。
- **远端推送 BLOCKED_AUTH**：`git push --dry-run` 返回 `致命错误：could not read Username for 'https://github.com': terminal prompts disabled`；本沙箱无 credential helper、无 CLI 登录、无 SSH agent。**不把任何 token 写入命令、remote 或凭证存储。**
- 按约定改为 **bundle 交付**，落盘位置与 sha256 见交付回执（bundle 内含 `refs/heads/deliver/B2-03`，前置 commit 为 `28244a0`）。
- 解锁条件：任一具备写权限的凭据即可 `git push origin deliver/B2-03`；或 `git fetch ./<bundle> refs/heads/deliver/B2-03` 后推送同一 SHA。

## 8. 边界与免责

- 本文件只做索引与事实登记：分支 / SHA / 文件数 / 命令 / 退出码 / 路径。**不含 PASS / 不通过判定**，不给返修优先级排序（那在 [B1 验收对应表](../B1-acceptance.md)）。
- 所有「复跑结果」均为本沙箱 2026-12-16 一次实测；换机、换 Node / 浏览器版本后数值可能不同。
- 未改 `js/**`、`assets/**`、`tools/**`、`project.config.json`；未改任何 B1 分支；未向他人分支推送。
- 未复核（各分支自述）：B1-5 性能探针数字、B1-7 长度检查脚本（未入库）、B1-3 的 `verify_click.py`（本批只跑了冷启动版）、各分支自报的 327/0 明细（本批已独立实跑全量 327/0 与 B1-6 `--only nogl` 14/0，B1-8 探针已跑通但未逐字段 diff 其 `probe-run-02.json`）。
- 全文不含 token、私钥、账号口令、玩家实名信息。
