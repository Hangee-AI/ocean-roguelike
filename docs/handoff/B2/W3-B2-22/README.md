# B2-22 · 包体／性能／真机开局（Wave 3 实测）

> **本目录只登记事实**（分支 / SHA / 命令 / 退出码 / 原始 JSON）。不给 PASS / 不通过判定；B2 未过 G1，不计入验收通过。
> 本任务**不改任何 `js/**`、不改玩法数值**；唯一运行时外的改动是 `project.config.json` 的 `packOptions.ignore`（打包裁剪）。

## 入口卡片

- **任务号**：B2-22（P17-B2 / Wave 3）
- **分支**：`deliver/B2-22`（基于 `deliver/B2-03` @ `46edbcfd3232ba25482642132f4fb0eddb338a62`，其父为 `main` @ `28244a074c7b9d66eeaa8784973392cf43709bac`）
- **推送**：见交付回执（沙箱无 GitHub 凭据时为 `BLOCKED_AUTH`，以 git bundle 交付，路径 / 大小 / sha256 / ref 随回执给出）
- **commit SHA**：
  - 配置修正提交：`<见交付回执 / git log --grep=B2-22>`（只含 `project.config.json`）
  - 分支 tip：本文档提交（`git rev-parse HEAD`，随回执给出）
- **基线**：`28244a074c7b9d66eeaa8784973392cf43709bac`（2026-12-15）
- **产物路径**：
  - `project.config.json`（唯一运行时代码之外的改动：`packOptions.ignore` 增加 4 条）
  - `docs/handoff/B2/W3-B2-22/`（README + logs + artifacts + screenshots + MANIFEST）
  - `docs/handoff/REPORT_B2-22.md`
- **文件清单**：见 `MANIFEST.txt`
- **测试命令**（干净 clone，仓库根目录）：
  ```bash
  node tools/build-gate.mjs --skip-sim
  npm run check:text
  node server/package-check.mjs
  PYTHONUNBUFFERED=1 python tools/regress/run.py
  ```
- **原始输出**：
  - `logs/10-pack-before.txt`（EXIT=1，256 文件 / 3.16 MB，混入 `.gitignore`）
  - `logs/11-pack-after.txt`（EXIT=0，255 文件 / 3.16 MB）
  - `logs/12-pack-ignore-sim.txt`（本地存在 `.shots/`、`.venv/` 时仍 EXIT=0）
  - `logs/13-pack-bytes.txt` + `artifacts/pack-size.json`、`artifacts/pack-size-before.json`（精确字节、gzip 估算、Top10）
  - `logs/20-build-gate.txt`（EXIT=0，104 文件 / 239 import / 缺失 0，≈8.9 s）
  - `logs/21-check-text.txt`（EXIT=0，33 项 / 失败 0）
  - `logs/22-regress.txt`（EXIT=1，326 通过 / 1 失败：Monkey 落在 `scene='world'`）
  - `logs/23-regress-monkey-r2.txt`（Monkey 组单独复跑：22 通过 / 1 失败，同一项）
  - `logs/30-perf-summary.txt` + `artifacts/perf/*.json`（B1-5 冷切换探针复跑）
  - `logs/31-boot-fps-summary.txt` + `artifacts/boot-*.json`（首屏与 60 秒帧时间）
  - `logs/40-clean-clone.txt`（独立 clone 后复跑 build-gate / check:text / check:pack，全部 EXIT=0）
  - `logs/70-secret-scan.txt`（密钥 / 私钥 / 手机号 / AppID 自检）
- **截图**：
  - `screenshots/high-960x540/`（10 菜单 / 20 海图 / 30 首局 / 40 60 秒后；2026-12-16）
  - `screenshots/mid-960x540/`、`screenshots/auto-390x844/`（同上四张；2026-12-16）
- **打包 / 生成日期**：2026-12-16（CST）

## 1. 包体阻断：修什么

`node server/package-check.mjs` 在干净 `main` 上就失败：默认白名单只允许 `js/`、`assets/` 与 4 个根文件，
而 `.gitignore` 被追踪、又不在 `packOptions.ignore` 里，于是被判「发布包混入非运行时文件」。

改的是 **`project.config.json` → `packOptions.ignore`**，新增 4 条：

```json
{"type":"folder","value":".git"}
{"type":"file","value":".git"}
{"type":"file","value":".gitignore"}
{"type":"folder","value":".venv"}
```

- `.git` 同时写 folder 与 file：普通 clone 里 `.git` 是目录，`git worktree` 里 `.git` 是**文件**，两种形态都要挡。
- `.venv`：`docs/handoff/B2/environment.md` §2 要求在 clone 内建 venv 跑 Playwright，不加这条会让「照文档做」的人再次触发同一个 FAIL。
- `.shots/`、`log/`、`js.bak-20261202/`、`docs/`、`tools/`、`server/`、开发页原本就在 ignore 里，未改。

未改门禁脚本（`server/package-check.mjs`）、未放宽白名单、未改阈值。

实测（同机、同视口无关）：

| 状态 | 文件数 | 原始字节 | MiB | gzip 估算 | 门禁 |
|---|---:|---:|---:|---:|---|
| 修前（main@28244a0） | 256 | 3,312,346 | 3.159 | 1.754 | **FAIL**：`.gitignore` 混入 |
| 修后（本分支） | 255 | 3,311,942 | 3.159 | 1.754 | **PASS** |

差异 = −1 文件 / −404 B（`.gitignore` 539 B 移出，`project.config.json` 自身 +135 B）。
包内仍保留 1 个无扩展名文件 `js/pixelfx/LICENSE`（1,093 B）与 `js/pixelfx/NOTICE.txt`（423 B）：**第三方许可文件，故意保留**。
体积构成：`.js` 2.06 MB / 99 个，`.png` 0.87 MB / 148 个，`.jpg` 0.23 MB / 3 个；Top3 为 `js/game.js` 332 KB、`js/menu.js` 230 KB、`assets/keyart.jpg` 130 KB。

## 2. B1-5 冷切换探针复跑（同机 / 同浏览器 / 同口径）

探针脚本取自 `origin/deliver/B1-5:tools/b15_perf_probe.py`（sha256 `e8699ea6ad24…`，未改一行）；
基线 = `main` 的 `js/`，优化 = `origin/deliver/B1-5` 的 `js/game.js` + `js/seabed.js`（其余文件同 `main`）。
960×540 / DPR 1 / high / `scan0` / `tlm=off`；区域顺序 `strait → abyss → vortex → isles`，均从菜单经 `_doLaunchRegion(region, true)` 进入；`rounds=2`（第二轮为热命中，单列）。

| 条件 | 指标 | 基线 main（本次复跑） | 优化 B1-5（本次复跑） | B1-5 自述 |
|---|---|---:|---:|---|
| 4× CPU 节流 | 冷切换中位 | **3559.2 ms**（两次 3524.9 / 3593.6） | **833.4 ms**（835.5 / 831.2） | 3440.9 → 779.5 |
| 4× CPU 节流 | 冷切换区间 | 3399.5–3830.4 | 750.1–904.2 | 3222.4–3635.0 → 728.4–907.1 |
| 4× CPU 节流 | 热命中中位 / 最大 | 无缓存 | 11.6–14.2 / 18.8–24.8 | 14.4 / 24.0 |
| 无节流 | 冷切换中位 | **496.4 ms** | **140.3 ms** | 499.5 → 133.5 |
| 无节流 | 热命中中位 / 最大 | 无缓存 | 3.5 / 11.9 | 3.3 / 7.2 |

变化：4× 冷切换 **−76.6%**（自述 −77.3%），桌面 **−71.7%**（自述 −73.3%）。本次复跑落在自述值 **+3.4% / +6.9%** 以内，属同机不同时刻的漂移；**不据此改写 B1-5 结论**。
4× 是桌面 CPU 节流，**不是低端真机**；SwiftShader 下首帧 GPU 提交尖峰仍在（各 JSON 的 `frameMax` 约 566–600 ms）。

## 3. 首屏加载与首局帧时间

路径全部用**真实指针**：主菜单「起锚出海」→ 关区域引子卡 → 海图「启航」→ 局内；**没有** `_pumpBake` 快进。
Chrome 157.0.8103.38 headless，`--enable-unsafe-swiftshader`（**无 GPU，软件光栅**），DPR 1。

| 视口 / 档位 | 菜单可交互 | 海图 | 局内可操作 | 60 s 帧数 / fps | p50 | p95 | p99 | max |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 960×540 · high | 155 ms | 572 ms | 7615 ms（navToRun 3288 ms） | 127 / 2.1 | 466.7 | 500.0 | 533.3 | 549.9 |
| 960×540 · mid | 173 ms | 573 ms | 6031 ms（3206 ms） | 199 / 3.3 | 300.0 | 333.3 | 350.0 | 350.0 |
| 960×540 · low | 160 ms | 527 ms | 5124 ms（2960 ms） | 326 / 5.4 | 183.3 | 200.1 | 216.7 | 250.0 |
| 390×844 · auto(high) | 180 ms | 796 ms | 6064 ms（3296 ms） | 199 / 3.3 | 300.0 | 333.3 | 366.7 | 383.4 |

- 「局内可操作」用**真实点击右下冲刺热区**后 `players[0].actions.dashCd > 0` 判定（四次运行均成立，`dashCd≈3.05`）。
  它比 navToRun 多出的 2–4 s 是**软件渲染下输入事件排队**的延迟（主线程每帧 200–470 ms），不是游戏逻辑等待。
- 「60 fps 是否达标」在本环境**不成立**：游戏自带剖面显示 `composite` 占帧时 **95.7–99.2%**（high 446 ms / mid 302 ms / low 188 ms），
  纯 CPU 逻辑（update + entity + ai + hud + sea）p95 合计仅 **≈8 ms**。瓶颈是 SwiftShader 的软件合成，**不能当成真机 GPU 结论**。
- 空页 rAF 基准 16.7 ms（60 Hz 上限），证明打点链路本身没被限频。

## 4. 限制（未验项 + 解锁条件）

1. **真机开局 BLOCKED**：无真实 AppID（`project.config.json` 仍是占位 `tt0000000000000000`）、无抖音开发者工具、无 USB/云真机。
   解锁条件：提供真实 AppID + 抖音 IDE 登录 + 目标低端机；届时用同一探针在真机跑冷启动到可操作 + 60 s 帧时间。
2. **60 fps 未验**：本沙箱无 GPU，`composite` 走 SwiftShader。桌面浏览器数字**不能**替代真机；不写「达标」。
3. **包体上限未核真值**：4 MB 是 `server/package-check.mjs` 默认 `--max-mb`，不是从抖音后台读到的当期上限。解锁条件：开放平台文档 / 后台实测。
4. **回归 326/1，且在本沙箱可确定性复现**：唯一失败是 `Monkey: 页面仍可交互`，结束时 `scene='world'`。
   断言只接受 `menu / game / result`（`tools/regress/run.py:985`），而 `world`（海图）是本作正常场景 —— 属**断言白名单缺口**，不是卡死：
   两次运行都是 `running: True`、`frames` 持续增长、`errs: None`。`deliver/B2-20` 在**同一基线 `28244a0`** 上同样 326/1。
   本分支未改 `js/**`、未改测试或白名单绕过；Monkey 组单独复跑记录在 `logs/23-regress-monkey-r2.txt`（22/1，同一项）。
5. **拖动摇杆自动化受 preview 垫片限制**：`preview.html` 的 pointer 垫片对第 2 次以后的按下发 `identifier=uid++`，而 `pointermove` 固定回落 `1`，两者对不上，导致脚本拖动摇杆 `mag=0`。
   因此「可操作」改用冲刺热区（按下即触发，不依赖 identifier 匹配）。该缺陷已在 `deliver/B2-20` 修复，本任务**未改** `preview.html`。
6. **未验证低端真机内存**：B1-5 的 high 档海床缓存约 7.3 MiB 仅桌面入账（`memStats` 纹理 21.5 MB 估算），真机峰值未测。

## 5. 边界

- 未改 `js/**`、`assets/**`、`tools/**`、`server/**`、`preview.html`；未改玩法数值与判定。
- 未改 `js/seagl.js`、`js/seabed.js`、`js/mapstyle.js`、`js/mapgen.js`、`js/audio.js`、`js.bak-20261202/`。
- 探针脚本 `artifacts/b22_boot_fps.py`、`artifacts/pack-size.mjs` 只在 `docs/**`（被 `packOptions.ignore` 的 `docs` 覆盖），不进小游戏包。
- `tools/b15_perf_probe.py` 是从 `deliver/B1-5` 取出的**未跟踪**开发工具，不入本分支；复现命令见 §2 与报告。
