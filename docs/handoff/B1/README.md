# B1 交付索引与交接（P17-B2 · B2-01）

> 基线：`Hangee-AI/ocean-roguelike` @ `28244a074c7b9d66eeaa8784973392cf43709bac`（2026-12-15，冻结 `20261215-p17-p15boat`）
> 本文件由 B2-01 汇总，**只做索引与事实登记，不改任何 B1 分支、不替验收人下结论**。
> 现状快照时间：2026-12-16 13:10（CST）。门禁与核验的原始输出见 [`evidence/gate-rerun/`](evidence/gate-rerun/)。

## 0. 一图看清现状

| 任务 | 职责（一句话） | 交付位置 | HEAD | 状态 |
|---|---|---|---|---|
| B1-1 | 菜单/启动前置 P0（横屏 ≥568 高冷启动黑屏） | **无** | — | **缺失：重做中** |
| B1-2 | 开局 30 秒节奏（首升级 / 首条操作提示） | **无** | — | **缺失：重做中** |
| B1-3 | 剧情卡点击可靠性 + 启航重入 | `deliver/B1-3` | `a84b18a` | 待验收 |
| B1-4 | P17 全量可玩性审计（7 范围） | `deliver/B1-4` | `f3879a9` | 待验收 |
| B1-5 | 海图重烘性能（海床缓存 + 分帧预算） | **bundle，未推远端** | `d6d770d` | 待推送 + 待验收 |
| B1-6 | WebGL 不可用 → 2D 海面降级 | `deliver/B1-6` | `960f919` | 待验收 |
| B1-7 | 事件 / 航记 / 剧情卡首批文案 | `deliver/B1-7` | `6d71935` | 待验收 |
| B1-8 | 抖音首轮素材包 | `deliver/B1-8` | `bbe27c9` | 待验收 |

远端实际存在的分支（`git ls-remote --heads origin`，2026-12-16 13:04）：`deliver/B1-3`、`deliver/B1-4`、`deliver/B1-6`、`deliver/B1-7`、`deliver/B1-8`、`main`。
**远端没有 `deliver/B1-1`、`deliver/B1-2`、`deliver/B1-5`。**

## 1. 分支 commit SHA（全部以本地 fetch 结果为准）

| 分支 / 载体 | tip SHA | 相对 `28244a0` 的提交 | 文件数 |
|---|---|---|---|
| `deliver/B1-3` | `a84b18a2fff050a40fd7bcb3bf6b28860bced8c4` | `54c3dfa` → `eab42fe` → `bb36898` → `a84b18a` | 75（+6795 / −13） |
| `deliver/B1-4` | `f3879a95c7c02292f94aa8803435ac9fbb11dc86` | `83837fb` → `0d8ea39` → `f3879a9` | 3（+373 / −0） |
| `deliver/B1-5` | `d6d770d8bfee4b647f4b17975913693ca3d0978b` | `21836f6` → `e9df8fc` → `c38a6f1` → `b06aee3` → `d6d770d` | 64（+8489 / −26） |
| `deliver/B1-6` | `960f9195fb6f9c75e70c24e19710ac51c8275310` | `960f919`（单提交） | 6（+843 / −14） |
| `deliver/B1-7` | `6d71935520363d900105f9393c6e4e9d8946ae8d` | `fd98b68` → `7cd915d` → `6d71935` | 9（+732 / −0） |
| `deliver/B1-8` | `bbe27c9ddce455439f6fb2f0c690e44116f85bdb` | `3014a56` → `e84b3f2` → `bbe27c9` | 52（+3338 / −0） |

## 2. 逐项交接

### B1-1 · 菜单/启动前置 P0 —— 缺失（重做中）

- **职责**：修复 `js/menu.js` 的 `_layoutShipViewer()` 在「非竖屏、非矮横屏」分支引用未声明 `gap` / `ch` 导致的构造期 `ReferenceError`，使 `1280×720` / `1024×768` / `1024×600` 等横屏高度 ≥568 的视口能进主菜单。
- **diff / 文件路径**：**无**。远端无该分支，仓库内无对应补丁或文档。
- **证据路径**：无本项证据；间接旁证散落在他人交付里：
  - `deliver/B1-3`：`docs/handoff/B1/B1-3/logs/cold-boot-main-vs-b13.json`（main 与 B1-3 同栈崩溃对照）
  - `deliver/B1-4`：`docs/handoff/B1/B1-4/evidence/p17-20261215.zip` 内 `boot-1280x720.png`、`boot-1024x600.png`
- **已知限制**：口径以 parent 任务书为准（仓库内无 B1 任务书，本索引的「职责」摘自 `REPORT_B1-3.md` §2 与 P17 审计 P0-1 的交叉引用，**属转述，需 parent 确认**）。B1-3、B1-4、B1-8 都因本项未落地而在 1280 档留下 BLOCKED 或改视口取证。

### B1-2 · 开局 30 秒节奏 —— 缺失（重做中）

- **职责**：开局首个 30 秒的升级/提示节奏（B1-8 报告引用其目标为「首升级 25–40 秒」）。
- **diff / 文件路径**：**无**。远端无该分支；B1-5 报告亦记录「远端无 `deliver/B1-2`」。
- **证据路径**：无本项证据。可用的现状记录只有 P17 审计 P2-2（`deliver/B1-4`）：6s 三选一面板与首条操作提示同帧，提示被推迟到约 9s；探针截图在 B1-4 的 zip 里（`open30-06s.png`、`open30-10s.png`）。
- **已知限制**：同上，职责转述自他项报告，**需 parent 确认**；本项没有任何可复跑的交付物，验收时只能记「缺失」。

### B1-3 · 剧情卡点击可靠性（`deliver/B1-3` @ `a84b18a`）

- **职责**：剧情卡「只认按钮」的模态交互加固——按钮独立 44px 命中区、点卡片空白/遮罩关闭且不穿透、启航动画与重烘遮罩期间世界层拒绝新动作、启航入口防重入；另补冷启动对照证据与 monkey 终态断言。
- **diff / 文件路径**（对 `28244a0`，`git diff --numstat`）：
  - `js/input.js` +27 / −8
  - `js/worldmap.js` +21 / −4（`storyHit` 44px 命中区、`onTap` 模态分支）
  - `js/worldgame.js` +5 / −0（`onTap` / `launchRegion` 重入闸）
  - `tools/regress/run.py` +2 / −1（monkey 终态白名单加 `world`）
  - 交付补丁：`docs/handoff/B1/B1-3/patches/B1-3-runtime.patch`（B2-01 已核验可在 `28244a0` 干净 `git apply`，apply 后三个 JS 与分支逐字节一致）
- **证据路径**（`docs/handoff/B1/B1-3/`）：`click-results.json`、`cold-click-results.json`、`logs/`（含 `regress-full-327.log`、`cold-boot-main-vs-b13.json`）、`screenshots/`（1280×720 / 390×844 / 320×568 与冷启动 before/after）、`videos/`（三档录屏 + 冷启动录屏）、`verify_click.py`、`verify_cold_click.py`；汇总报告 `docs/handoff/REPORT_B1-3.md`。合计 70 个文件。
- **已知限制**：
  1. `1280×720` **真实冷启动点击验收为 BLOCKED**（依赖 B1-1 的菜单 P0），作者已主动撤回早前「垫片 10/10」的验收效力；
  2. 含一处 `tools/regress/run.py:985` 断言修改（Monkey 终态白名单加 `world`），作者自标「卡外，待 lead 批」。**B2-01 在未合入该改动的 `28244a0` 上复跑全量为 327/0**，未复现作者所述「不批则 326/1」，该现象与环境相关（Monkey 终态依赖真实 rAF 与机器速度），需验收人裁决；
  3. 无抖音真机 / IDE 验证。

### B1-4 · P17 全量审计（`deliver/B1-4` @ `f3879a9`）

- **职责**：在 `28244a0` 上按 7 个范围（船型三阶、开局 30 秒、剧情卡点击、海图重烘、WebGL、包体、文案/图鉴口径）出 P0/P1/P2 审计，并附证据包。
- **diff / 文件路径**：
  - `docs/audit/P17-audit-20261215.md`（336 行，P0×2 / P1×5 / P2×5）
  - `docs/handoff/B1/README.md`（37 行，B1 索引雏形；**与本文件同路径，合并时需二选一**）
  - `docs/handoff/B1/B1-4/evidence/p17-20261215.zip`（62,892,474 字节）
- **证据路径**：上述 zip；B2-01 已核验 `sha256 = 122becdc2e6e196c8d69b790ebbc66a116a27c87fdadcc08b7e265875827d2d8`、`unzip -t` 无错误、109 entries = 107 文件 + 2 目录，与 README 声明一致。源目录 `.shots/p17-20261215/` 按仓库约定不入 git。
- **已知限制**：审计环境无真实 AppID / 真机 / 包体上限真值，P0-1、P0-2 的真机命中率与 648 局平衡未覆盖；报告自身声明「regress 327 无法执行（缺 Playwright）」，而 B2-01 在本沙箱补齐 Playwright 后已复跑（见验收表）。

### B1-5 · 海图重烘性能（bundle @ `d6d770d`，**未推远端**）

- **职责**：`js/seabed.js` 深度插值按行列预计算、`js/game.js` 的水面贴图单次生成 + 静态海床有界 Map 缓存（low 1 / mid 2 / high 4）+ 等待启航时 24 ms 软预算 + 底部轻量进度条。
- **diff / 文件路径**：
  - `js/game.js` +81 / −22，`js/seabed.js` +32 / −3
  - `tools/b15_perf_probe.py`（375 行，仅工具目录，不进包）
  - `tools/regress/run.py` +2 / −1（cherry-pick 自 B1-3 `bb36898`，与 B1-3 的同一行改动）
  - 交付补丁：`docs/handoff/B1/B1-5/patch/B1-5-runtime.patch`（B2-01 已核验可在 `28244a0` 干净 `git apply`）
  - 方案：`docs/性能/B1-5-海图重烘性能方案.md`
- **证据路径**：`docs/handoff/B1/B1-5/{json,logs,screenshots}/`、`docs/handoff/REPORT_B1-5.md`。原始 bundle 曾位于共享目录 `.../B1-5/B1-5-deliver-B1-5.bundle`（3,431,069 字节，`git bundle list-heads` → `d6d770d refs/heads/deliver/B1-5`，`bundle verify` 要求 base `28244a0`）；该共享目录在 2026-12-16 13:06 前后被清理，B2-01 已提前 fetch 到本地临时 ref 并保留全部内容，**bundle 自身 sha256 已无法在本批复算**（交付方自述值 `f5a49cb4…53e33`，未复核）。
- **已知限制**：性能数字（4× CPU 节流冷切换中位 3440.9 ms → 779.5 ms）为分支自述，B2-01 未复跑探针；真机/抖音 IDE 未验证；未做 Worker 化；`high` 档海床缓存约 7.3 MiB 需真机观察峰值内存。推送因无凭据 BLOCKED_AUTH。

### B1-6 · WebGL 不可用降级（`deliver/B1-6` @ `960f919`）

- **职责**：`SeaGL` 拿不到 WebGL 上下文时不再 `throw`，改为空壳实例 + `js/game.js` 的 `_initSeaRenderer()` try/catch + `_renderSea2D()` 兜底 + 一次性 HUD 提示，保证主循环不停摆。
- **diff / 文件路径**：`js/game.js` +76 / −11、`js/seagl.js` +13 / −1、`tools/regress/run.py` +109 / −2（新增 `test_no_webgl` 与 `--only nogl`）；补丁 `out/B1-6/webgl-fallback.patch`（319 行，B2-01 已核验可在 `28244a0` 干净 apply）；说明 `docs/perf/webgl-fallback.md`。
- **证据路径**：`docs/handoff/REPORT_B1-6.md`（含基线与修复后探针原始输出）；回归用例在 `tools/regress/run.py` 内（可复跑，见验收表：B2-01 独立复跑 `--only nogl` 14/0）。
- **已知限制**：
  1. 运行中 `webglcontextlost` 不自动降级（B1-4 P1-5 仍未关闭）；
  2. `out/B1-6/webgl-fallback.patch` 落在仓库根新目录 `out/`，而 `project.config.json` 未忽略它 → 合并后 `check:pack` **多一条 FAIL**（257 文件 / 3.18 MB），B2-01 实测；
  3. 仅验证 `low`（有 GL）与 `high`（无 GL），组合未跑；2D 兜底与 GL 不等价，需美术确认观感。

### B1-7 · 文案 / 叙事首批（`deliver/B1-7` @ `6d71935`）

- **职责**：五海域事件（30 字段）、航记图鉴 19 条 bio、10 张现有剧情卡修订，纯文档，不落库到 `js/`。
- **diff / 文件路径**：`docs/叙事/{五海域事件-首批,航记图鉴-首批,剧情卡修订-前两区及五区}.md` + `docs/handoff/B1/B1-7/text/` 三份同文副本 + `docs/handoff/B1/B1-7/{README.md,length-check.txt}` + `docs/handoff/REPORT_B1-7.md`，共 9 个新文件。
- **证据路径**：`docs/handoff/B1/B1-7/length-check.txt`（`SUMMARY events=30/30 bios=19/19 stories=10/10 failures=0`，`RESULT PASS`）。B2-01 已核验三份收包副本与 `docs/叙事/` 正文 sha256 逐一相同。
- **已知限制**：按 D 类文档口径**未跑任何门禁**，作者明确不宣称 `build-gate / check:text / regress` 通过；文本未进代码，未做窄屏/横幅 UI 复核；`docs/剧情线.md` 未改写，存在新旧文本并存。

### B1-8 · 抖音首轮素材包（`deliver/B1-8` @ `bbe27c9`）

- **职责**：3 卖点、15s/30s 竖屏分镜、两套封面文案、封面与任务图样稿、标题/话题、尺寸清单、可拍素材清单 S01–S18、合规检查表、真实游戏关键帧 17 张、动态分镜样片 2 条。
- **diff / 文件路径**：`docs/handoff/B1/B1-8/**`（50 文件，约 16 MB）+ `docs/marketing/抖音首轮素材包.md` 入口。
- **证据路径**：`docs/handoff/B1/B1-8/evidence/{validation.json,SHA256SUMS.txt,probe-run.json,probe-run-02.json,map-captures.json,build-gate.txt,check-text.txt,package-check.txt}`、`screenshots/`、`animatics/`、`covers/`。
- **已知限制**：
  1. 封面/任务图均为 `_PREVIEW` 内部样稿，非最终投放件；无真机连续录屏，关键帧取自 `960×540` 桌面探针（因 1280 档受 B1-1 阻断）；
  2. `SHA256SUMS.txt` 含 1 条 `evidence/__pycache__/render_previews.cpython-313.pyc`，该 pyc 未入库 → B2-01 实测 **49/50 可读、1 条无法校验**，与报告「50/50 OK」不一致（属证据清单整洁度问题，不影响素材本身）；
  3. 真实 AppID / 主体资质 / 适龄标识 / 平台隐私授权仍 BLOCKED。

## 3. 分支之间的关系（B2-01 用 `git merge-tree` 实测，未实际合并）

| 组合 | 结果 |
|---|---|
| `B1-3` + `B1-6` | 干净可并 |
| `B1-3` + `B1-5` | 干净可并（`tools/regress/run.py` 两处改动逐字节相同，不冲突） |
| `B1-4` + `B1-3` | 干净可并 |
| `B1-5` + `B1-6` | **冲突：`js/game.js`**（B1-5 重写 `_startBake`/`_pumpBake`/`_finishWorldFromAssets`，B1-6 同函数加 `_initSeaRenderer()`）→ 后合的一方必须 rebase 后重跑门禁 |

已知合并注意点：

1. **`docs/handoff/B1/README.md` 三处同路径**：B1-4 已提交一版（37 行索引），本文件（B2-01）是扩写版 → 合并 B1-4 时需指定保留方（建议以本文件为基线，把 B1-4 的 zip/清单条目并入）。
2. **回归总数会变**：`28244a0` 基线 327 项 → 合入 B1-6 的 14 项后应为 **341** 项，验收时不要再用 327 作绝对阈值。
3. **打包门禁**：`.gitignore` 在基线即 FAIL；合入 B1-6 后追加 `out/B1-6/webgl-fallback.patch` 一条，共 2 条 FAIL。两条都需构建/门禁线统一处置（B1-4 P1-4、P2-5）。

## 4. 事实来源与未复核项

- 分支 SHA、文件数、diffstat：B2-01 本地 fetch 后 `git rev-parse` / `git diff --numstat`。
- 门禁结果：B2-01 在 `28244a0` 与各分支 worktree 上实跑，原始输出见 [`evidence/gate-rerun/`](evidence/gate-rerun/)。
- 未复核（各分支自述）：B1-5 的性能探针数字、B1-7 的长度检查脚本结果、B1-8 的链接/禁用词/凭据扫描、各分支的 327/0 全量回归（仅 B1-6 的 `--only nogl` 由 B2-01 独立复跑）。
- 本文不含任何 token、账号、玩家实名信息。
