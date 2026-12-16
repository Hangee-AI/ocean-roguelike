# REPORT B2-22 · 包体／性能／真机开局

> 本报告只陈述实测事实与复现命令，**不代签验收结论**；最终验收等 G1。

- 分支：`deliver/B2-22`（基于 `deliver/B2-03` @ `46edbcfd3232ba25482642132f4fb0eddb338a62`，其父为 `main` @ `28244a074c7b9d66eeaa8784973392cf43709bac`）
- 推送：见交付回执（无凭据即 `BLOCKED_AUTH`，改交 git bundle：绝对路径 / 大小 / sha256 / ref 随回执）
- 配置修正提交：`<见交付回执 / git log --grep=B2-22>`（只含 `project.config.json`）；分支 tip 为本文档提交
- 入口卡：[`B2/W3-B2-22/README.md`](B2/W3-B2-22/README.md) · 交付目录 [`B2/W3-B2-22/`](B2/W3-B2-22/README.md)
- 生成日期：2026-12-16（CST）

## 结论口径

1. 本任务**不改任何 `js/**`**、不改玩法数值与判定；唯一运行时代码外的改动是 `project.config.json` 的 `packOptions.ignore`。
2. 「60 fps」在本沙箱**无法成立**（无 GPU，SwiftShader 软件合成占帧时 95.7–99.2%）。本报告给出实测分布，同时给出**为什么不能外推**；不写「达标」。
3. 真机项（AppID / 抖音 IDE / UI 真机开局）**BLOCKED**，条件写在第 4 节。

## 一、包体阻断（release blocker）：已修

干净 `main` 上 `node server/package-check.mjs` 失败，原因是 `.gitignore` 被追踪且不在 `packOptions.ignore`，
而门禁白名单只允许 `js/`、`assets/` 与 `game.js`、`game.json`、`project.config.json`、`package.json`。

**改动**：`project.config.json` → `packOptions.ignore` 新增 4 条
（`folder .git`、`file .git`、`file .gitignore`、`folder .venv`）。
`.git` 两种形态都挡（普通 clone 是目录、`git worktree` 是文件）；`.venv` 是
[`environment.md`](B2/environment.md) §2 要求的仓库内临时环境，不挡会让人「照文档做」再触发同一 FAIL。

| 状态 | 文件数 | 原始字节 | MiB | gzip 估算 | 门禁 | 证据 |
|---|---:|---:|---:|---:|---|---|
| 修前 `main@28244a0` | 256 | 3,312,346 | 3.159 | 1.754 | FAIL | `W3-B2-22/logs/10-pack-before.txt`、`artifacts/pack-size-before.json` |
| 修后 本分支 | 255 | 3,311,942 | 3.159 | 1.754 | **PASS** | `W3-B2-22/logs/11-pack-after.txt`、`artifacts/pack-size.json` |

- 净变化 −1 文件 / −404 B：`.gitignore` 539 B 移出，`project.config.json` 自身 +135 B。
- 脏目录验证：临时造出 `.shots/x.png` 与 `.venv/lib/a.py` 后仍 `PASS`（`logs/12-pack-ignore-sim.txt`，跑完即删）。
- 包内仍留 `js/pixelfx/LICENSE`（1,093 B）与 `js/pixelfx/NOTICE.txt`（423 B）：**第三方许可，故意保留**。
- 体积构成：`.js` 2.06 MB / 99、`.png` 0.87 MB / 148、`.jpg` 0.23 MB / 3；Top3 `js/game.js` 332 KB、`js/menu.js` 230 KB、`assets/keyart.jpg` 130 KB。
- 未改门禁脚本、未放宽白名单、未改 `--max-mb` 阈值。

## 二、B1-5 冷切换探针复跑

探针原样取自 `origin/deliver/B1-5:tools/b15_perf_probe.py`（sha256 `e8699ea6ad242a8084b4cade8d495cd7d9066d5f8a55bf24af2efcfdd0b83831`），未改。
基线 = `main` 的 `js/`；优化 = `origin/deliver/B1-5` 的 `js/game.js` + `js/seabed.js`（其余文件同 `main`，两分支只有这两个文件差异）。
960×540 / DPR 1 / high / `scan0` / `tlm=off`；`rounds=2`（第二轮是热命中，不与冷烘焙混算）；每档跑两遍（r1 / r2）以观察漂移。

| 条件 | 指标 | 基线 main | 优化 B1-5 | B1-5 自述 | 偏差 |
|---|---|---:|---:|---|---|
| 4× CPU 节流 | 冷切换中位 | **3559.2 ms**（3524.9 / 3593.6） | **833.4 ms**（835.5 / 831.2） | 3440.9 → 779.5 | 基线 +3.4%、优化 +6.9% |
| 4× CPU 节流 | 冷切换区间 | 3399.5–3830.4 | 750.1–904.2 | 3222.4–3635.0 → 728.4–907.1 | — |
| 4× CPU 节流 | 热命中中位 / 最大 | 无缓存（warm=0） | 11.6–14.2 / 18.8–24.8 | 14.4 / 24.0 | — |
| 无节流 | 冷切换中位 | **496.4 ms** | **140.3 ms** | 499.5 → 133.5 | 基线 −0.6%、优化 +5.1% |
| 无节流 | 热命中中位 / 最大 | 无缓存 | 3.5 / 11.9 | 3.3 / 7.2 | — |

- 冷切换降幅：4× **−76.6%**（自述 −77.3%），桌面 **−71.7%**（自述 −73.3%）。
- 结论只到这一步：**同机同浏览器同口径复跑，落在 B1-5 自述值 ±10% 内**。不据此改写 B1-5 的验收状态。
- 4× 是桌面 CPU 节流，不是低端真机；SwiftShader 首帧提交尖峰仍在（各 JSON `frameMax` 566–600 ms、`longtaskMax` 550–594 ms），
  这部分**不是**海床算法收益，不能被 `wallMs` 中位掩盖。

## 三、首屏加载与首局 60 秒帧时间

路径全部真实指针：主菜单「起锚出海」→ 关自动弹出的区域引子卡 → 海图「启航」→ 局内；**未**用 `_pumpBake` 快进。
Chrome 157.0.8103.38 headless / `--enable-unsafe-swiftshader`（**无 GPU**）/ DPR 1 / seed `scan0`（lagoon）。

| 视口 · 档位 | 菜单可交互 | 海图 | 局内可操作 | 60 s 帧 / fps | p50 | p95 | p99 | max | >100 ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 960×540 · high | 155 ms | 572 ms | 7615 ms | 127 / 2.1 | 466.7 | **500.0** | 533.3 | 549.9 | 127 |
| 960×540 · high（第二次独立运行） | 151 ms | 567 ms | 7652 ms | 129 / 2.1 | 466.6 | **500.0** | 516.6 | 516.7 | 129 |
| 960×540 · mid | 173 ms | 573 ms | 6031 ms | 199 / 3.3 | 300.0 | **333.3** | 350.0 | 350.0 | 199 |
| 960×540 · low | 160 ms | 527 ms | 5124 ms | 326 / 5.4 | 183.3 | **200.1** | 216.7 | 250.0 | 326 |
| 390×844 · auto(high) | 180 ms | 796 ms | 6064 ms | 199 / 3.3 | 300.0 | **333.3** | 366.7 | 383.4 | 199 |

- 「局内可操作」= 真实点击右下**冲刺热区**后 `players[0].actions.dashCd > 0`（四次运行全部成立，`dashCd≈3.05`）。
  它比「局内进场」（2.96–3.30 s）多出 2–4 s，是**软件渲染下输入事件排队**的延迟（主线程每帧 200–470 ms），不是游戏在等数据。
- 首屏本身很快：主菜单 155–180 ms 可交互，海图 527–796 ms，海图重烘 860–946 ms。
- 帧时归因（游戏自带 `profStop()`）：`composite` 占 **95.7% / 95.7% / 99.2% / 99%**（low/mid/high/390），
  high 档 composite p95 **469.7 ms**；而纯 CPU 侧 `update + entity + ai + hud + sea` 的 p95 合计只有 **≈8 ms**。
  也就是说：**逻辑侧 60 fps 预算充足，软件光栅合成是唯一瓶颈**。
- 空页 rAF 基准 16.7 ms（60 Hz），说明打点链路没有被容器限频。
- 结论：本沙箱**不能**验证「首局 60 fps」。它只能证明：① 首屏到可操作的真实时序；② 帧时间分布与归因；③ 档位（low/mid/high）与视口确实在改变合成成本。

## 四、真机项：BLOCKED

| 项 | 状态 | 为什么 | 解锁条件 |
|---|---|---|---|
| 真实 AppID | BLOCKED | `project.config.json` 仍是占位 `tt0000000000000000`，未从开放平台取得 | 提供真实 AppID（不得入库/入日志） |
| 抖音开发者工具 | BLOCKED | 沙箱 `douyinide` / IDE CLI 未安装 | 安装 IDE 并登录后导入本仓库 |
| 真机冷启动到可操作 | BLOCKED | 无 USB / 云真机 / `adb` 通道；桌面 Chrome 不能冒充 | 目标低端机（如 4 GB RAM 档）+ 真机调试通道 |
| 真机 60 秒帧时间 / 内存峰值 | BLOCKED | 同上；且桌面是 SwiftShader 软件渲染 | 同上；用同一探针在真机取 p50/p95 与 `memStats` |
| 主包体积上限真值 | BLOCKED | 4 MB 是门禁默认值，非后台读到的当期上限 | 开放平台文档 / 后台上传实测 |

桌面浏览器证据（960×540 / 390×844）**只作为开发期对照**，不替代真机。

## 五、自检门禁（本分支，2026-12-16 CST）

| 命令 | 结果 | 用时 | 原始输出 |
|---|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**，104 文件 / 239 import / 缺失 0 | ≈8.9 s | `W3-B2-22/logs/20-build-gate.txt` |
| `npm run check:text` | **PASS**，33 项 / 失败 0 | <1 s | `W3-B2-22/logs/21-check-text.txt` |
| `node server/package-check.mjs` | **PASS**，255 文件 / 3.16 MB | <1 s | `W3-B2-22/logs/11-pack-after.txt` |
| `PYTHONUNBUFFERED=1 python tools/regress/run.py` | **326 通过 / 1 失败** | ≈15 min | `W3-B2-22/logs/22-regress.txt` |
| 独立干净 clone 复跑（build-gate + check:text + check:pack） | 三项全部 **EXIT=0** | — | `W3-B2-22/logs/40-clean-clone.txt` |
| `python tools/regress/run.py --only monkey` | **22 通过 / 1 失败**（同一项，Monkey 组 + 连续 10 局） | ≈6 min | `W3-B2-22/logs/23-regress-monkey-r2.txt` |

唯一失败：`Monkey: 页面仍可交互 {'scene': 'world', 'running': True, 'frames': 1425, ...}`（Monkey 组单独复跑为 `frames: 1192`，同一项）。
- 根因是**断言白名单缺口**：`tools/regress/run.py:985` 只接受 `menu / game / result`，而 `world`（海图）是正常场景。
  失败时 `running: True`、`frames` 仍在增长、`errs: None`，说明不是卡死。
- 本沙箱 **2/2 次复现**（全量 326/1 + Monkey 组 22/1），属确定性复现而非随机偶发；`deliver/B2-20` 在**同一基线 `28244a0`** 上同样得到 326/1。
- 本分支**没有**改 `js/**`，运行时行为与 `main` 相同；**未**改测试、未放宽断言、未加白名单。
  解锁条件：由维护方裁决 `tools/regress/run.py:985` 是否把 `world` 纳入合法场景（B2-03 R-6 已挂账）。

## 六、边界

- 未改：`js/**`、`assets/**`、`tools/**`、`server/**`、`preview.html`、`tools/regress/run.py`。
- 未碰：`js/seagl.js`、`js/seabed.js`、`js/mapstyle.js`、`js/mapgen.js`、`js/audio.js`、`js.bak-20261202/`。
- 未改玩法数值与判定（`js/config.js`、`js/actionconfig.js`、`js/statusConfig.js` 等全部未动）。
- 新增文件只在 `docs/handoff/**`（被 `packOptions.ignore` 的 `docs` 覆盖，不进包）：

```text
docs/handoff/B2/W3-B2-22/
├── README.md              # 入口卡
├── MANIFEST.txt
├── logs/                  # 00 env / 10-13 pack / 20-21 gate / 22-23 regress / 30-31 perf / 70 secret
├── artifacts/             # b22_boot_fps.py、pack-size.mjs、pack-size*.json、perf-summary.json、perf/*.json、boot-*.json
└── screenshots/           # high-960x540 / mid-960x540 / auto-390x844 各 4 张
```

## 七、复现命令（干净 clone，仓库根目录）

```bash
# 0) 临时 venv（仓库内，已被 packOptions.ignore 的 .venv 覆盖）
python3 -m venv .venv && . .venv/bin/activate
python -m pip install -q playwright==1.61.0

# 1) 四条门禁
node tools/build-gate.mjs --skip-sim
npm run check:text
node server/package-check.mjs
PYTHONUNBUFFERED=1 python tools/regress/run.py

# 2) 包体明细（精确字节 / gzip 估算 / Top10）
node docs/handoff/B2/W3-B2-22/artifacts/pack-size.mjs

# 3) B1-5 冷切换探针复跑（基线 vs 优化，同一台机器、同一个 Chrome）
git show origin/deliver/B1-5:tools/b15_perf_probe.py > tools/b15_perf_probe.py
python3 -m http.server 8765 --bind 127.0.0.1 &
python tools/b15_perf_probe.py --rounds 2 --cpu-throttle 4 --viewport 960x540 \
  --out docs/handoff/B2/W3-B2-22/artifacts/main-cpu4.json        # 基线：js/ 用 main
git checkout origin/deliver/B1-5 -- js/game.js js/seabed.js
python tools/b15_perf_probe.py --rounds 2 --cpu-throttle 4 --viewport 960x540 \
  --out docs/handoff/B2/W3-B2-22/artifacts/b15-cpu4.json         # 优化
git checkout HEAD -- js/game.js js/seabed.js                              # 还原

# 4) 首屏与 60 秒帧时间（真实指针；自动开关区域引子卡）
python docs/handoff/B2/W3-B2-22/artifacts/b22_boot_fps.py --seconds 60 \
  --out docs/handoff/B2/W3-B2-22/artifacts/boot-high.json --screenshots screenshots/high-960x540
python docs/handoff/B2/W3-B2-22/artifacts/b22_boot_fps.py --seconds 60 --tier low \
  --out docs/handoff/B2/W3-B2-22/artifacts/boot-low.json
python docs/handoff/B2/W3-B2-22/artifacts/b22_boot_fps.py --seconds 60 --viewport 390x844 \
  --out docs/handoff/B2/W3-B2-22/artifacts/boot-390x844.json
```

说明：`b15_perf_probe.py` 从 `deliver/B1-5` 取出后是**未跟踪**文件（`tools/` 不进包），本分支不提交它。
`b22_boot_fps.py` 自己起临时静态服务（随机端口），不需要另起 server；`--tier` 为空时按视口自动选档。

## 八、已知偏差与解释

1. **B1-5 数字 +5%～+7%**：同机同浏览器，但两次测量间隔约 25 分钟，容器负载（另一次 60 秒探针）不同；基线同向偏移 +3.4%，说明是整体漂移而非优化失效。
2. **可操作时间 5–7.6 s 偏大**：主线程被软件合成占满（200–470 ms/帧），指针事件要排队；同一台机器上 low 档 5.1 s、high 档 7.6 s，与该帧时同比。
3. **拖动摇杆 `mag=0`**：`preview.html` 的 pointer 垫片对第 2 次以后的按下发 `identifier=uid++`，`pointermove` 固定回落 `1`，匹配不上（B2-20 已修，本任务未改）。故「可操作」改用冲刺热区判定，同时把拖动结果原样记录在 `artifacts/boot-*.json` 的 `stickAfterDrag`。
4. **gzip 估算 1.754 MiB** 只是对包内文件逐个 `gzip -9` 求和，用于看压缩后量级，不等于抖音后台的实际包体口径。
