# P18-D3 交付报告 · 性能、包体、分包与降级

- 任务：P18-D3「性能、包体、分包与降级」（《怒潮孤帆》P18 总攻任务书）
- 仓库：`Hangee-AI/ocean-roguelike`
- 基线：`deliver/P18-E5 @ 19b4105`（其父 `main @ 28244a0`）
- 交付分支：`deliver/P18-D3`
- **合入顺序：`main → E5 → D3`**（D3 以 E5 为父切出；共享盘同时提供 E5 bundle）
- 状态：包体门禁 FAIL→PASS、性能前后数据齐、降级/离线/无 WebGL 回归通过；**真机/AppID/抖音 IDE = BLOCKED**（见 §7）；远端 push 凭据 401 按约定不再重试，改以共享盘 bundle 交付。
- 交付目录：`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-D3/`

---

## 0. 结论摘要

1. **包体收口**：`check:pack` 由 P17/E5 既有 `FAIL（混入 .gitignore，256 文件）` 转为 **PASS：255 文件 / 3,182 KiB（3.182 MiB）/ 4 MiB 上限，余量 0.818 MiB，gzip 1.765 MiB**；`.git/.gitignore/.venv` 已进 `packOptions.ignore` 并写入 `package-check.mjs` 的 `required` 防回归。
2. **分包裁定：本交付暂不分包**。当前主包 3.182 MiB ≤ 4 MiB；实测 C2 音频（全程序化，+35,007 B，0 音频文件）后投影 3.216 MiB，仍余 0.784 MiB。已给出 A3/B4 预算规则与**可独立验证**的候选分包方案（`codex+covers+boss` 31 文件 / 0.319 MiB → 主包 2.863 MiB，全部懒加载），命令 `node tools/pack-audit.mjs --split-preview`（见 `包体预算.md` §4）。
3. **性能（同机同视口同路径前后）**：
   - 海图重烘冷切换：桌面 481.4 → **137.8 ms（-71.4%）**；4× CPU 节流 3190.8 → **765.6 ms（-76.0%，≤1.0s 档）**；热命中 4.1 / 18.8 ms。
   - 冷启动到局内开始（含 0.95s 启航动画与烘焙）：2.57–2.89 s → **1.83–2.43 s（-16%~-20%）**；主菜单可交互 0.12–0.16 s。
   - 最重场景固定负载帧时：960×540 high 428.69 → **426.24 ms（-0.6%）**、p95 441.2 → 438.9 ms；low 182.23 → **178.34 ms（-2.1%）**；390×844 high 274.41 → **274.09 ms**；纹理/堆内存无恶化。
4. **降级修复**：修掉 `js/game.js` 里 `scene === 'play'` 导致**局内慢帧自动降级永不触发**的既有缺陷（实际 scene 为 `'game'`），并让自动降级与 `reduceFx` 同口径收掉 vfx/fx/后处理/海面细节/尾迹且不回弹；低端/中端设备自动分级、无 WebGL + 外网全断 + 无 WebAudio 均可完整进局/结算/再开一局，无黑屏（画布非黑比例 86.9%–100%）、无 console/page/HTTP 错误。
5. **发布产物冒烟**：把按 `packOptions.ignore` 实算的 255 个发布文件落到空目录（仅额外附测试垫片 `preview.html`），真实进局：151/151 张注册图包内加载就绪、0 个 404/错误、无开发文件请求；断网+无 WebGL 同样进局非黑。
6. **门禁**：`build-gate --skip-sim` PASS、`check:text` 33/0、`test:regress` **405/0**（E5 364 + 本卡 41）、`check:pack` PASS、`release:check:ci` 5/5。
7. **BLOCKED**：真机 `≥55fps`、低端真机长跑、真机冷启动 `<3s`、抖音 IDE 重编译/真机录屏、`tt.loadSubpackage` 真机验证、真实 AppID；桌面 SwiftShader 数据**不冒充真机**。

---

## 1. 改了什么

| 文件 | 改动 |
|---|---|
| `project.config.json` | `packOptions.ignore` 新增 `folder .git`、`file .git`、`file .gitignore`、`folder .venv`（worktree 下 `.git` 是文件，双形态都挡）；只改打包配置，不改运行时代码路径 |
| `server/package-check.mjs` | `required` 列表补 4 条忽略规则（`.git`/`.gitignore`/`.venv`），防止后续改坏配置再漏入包；白名单/上限不变 |
| `tools/pack-audit.mjs` | 新增包体审计工具：按 ignore 实算主包（可选 `subpackages`）、逐文件清单、扩展名/目录构成、gzip 估算、余量与占比、未引用素材、已排除素材、运行时白名单校验；`--split-preview` 校验候选分包（懒加载/首屏不依赖/主包 ≤3.2MiB）；`--stage` 把真实发布文件集合落盘供冒烟；`--json` 输出证据 |
| `js/seabed.js` | 移植 B1-5 海深网格优化：按列预计算世界坐标/双线性权重，保持原浮点运算顺序与像素哈希；不改噪声/模板/RNG/颜色公式 |
| `js/game.js`（仅 owner 六个 bake 函数 + 表现/降级接线） | ① 移植 B1-5 海图重烘：静态海床按 `map.seed|styleId|renderTier|sandTex` 有界缓存（low 1 / mid 2 / high 4，LRU）、水面贴图同一 Game 实例只烘一次、`_pumpBake` 时间预算（菜单 5ms / 等待启航 24ms，至少推进一批）、`_renderBakeOverlay` 250ms 内不闪且改为底部轻量进度条（不全屏黑底、不阻塞首帧）、装配后清掉缓存海床对旧 MapGen 的引用；与 E5 的 WebGL 2D 兜底/文字像素吸附/设置接线合并。<br>② 修复低端自动降级：`scene === 'play'` → `'game'`，触发后走统一 `_applyPresentationSettings()`（vfx/fx/后处理/海面细节/尾迹上限同步收窄，`vfx.autoQuality=false`），`_applyPresentationSettings` 纳入 `_lowQuality` 保持不回弹；进局重置 2s 采样窗口 |
| `tools/regress/run.py` | 新增 `[3.7] 性能降级、离线与海图重烘（P18-D3）` 41 项 + `--only d3`；Monkey 终态白名单补入合法场景 `world`（B2-22 已知缺口，C2/B1-5 同修复；仅测试断言） |
| `tools/perf/p18_d3_probe.py` | 新增性能/降级前后探针：冷启动到可操作（真实指针路径）、海图重烘（同路径 `_doLaunchRegion`、CPU 1×/4×、冷/热）、最重场景（固定负载，240 预热 + 120 采样）、降级路径（低端自动分级/慢帧自动降级/无 WebGL+断网完整一局/画布亮度） |
| `tools/perf/p18_d3_pack_smoke.py` | 新增发布产物冒烟：对 `pack-audit --stage` 落盘的真实包跑正常进局 + 断网/无 WebGL 进局，检查请求落点、404、错误与画布非黑 |
| `docs/性能/P18-D3/` | `REPORT.md`（本报告）、`包体预算.md`、`运行手册.md`、`evidence/`（包体审计前后与 C2、性能前后 JSON/日志、门禁/回归原始输出、发布产物冒烟、干净 clone 复跑） |

**未改动**：`js/config.js`、玩法数值与判定（武器/敌人/地图生成/掉落/伤害/节奏）、`js/pixelfx/**`、存档结构、联机逻辑、`assets/**`（0 新增素材）、运行时依赖（0 新增 npm 包）；新增 JS 仅 `js/seabed.js` 优化与 `js/game.js` 缓存/降级修复（`js/game.js` 339.3 KiB，主包净 +4,693 B）。

> 说明：B1-5 的运行时优化本次**并入 D3**（同算法、适配 E5 的 WebGL 兜底与像素吸附），所以 `main → E5 → D3` 即含海图重烘优化；后续无需再单独合 `deliver/B1-5` 的 `js/game.js`/`js/seabed.js`（避免重复冲突）。

---

## 2. 改前 → 改后指标

> 环境：同机 Chrome 157 headless / Linux x86_64 / **SwiftShader 软光栅（无 GPU）** / 同脚本 `tools/perf/p18_d3_probe.py`。
> 改前 = `deliver/P18-E5 @ 19b4105` worktree；改后 = `deliver/P18-D3`；种子/视口/路径见各表与 `运行手册.md`。
> 原始数据：`evidence/perf-before.json`、`perf-after.json`、对应 `.log`。**绝对 fps 受软件渲染限制，只用于同机相对比较，不代表真机。**

### 2.1 包体（明细见 `包体预算.md`）

| 项 | 改前（E5） | 改后（D3） | 变化 |
|---|---:|---:|---|
| `check:pack` | FAIL（`.gitignore` 混入） | **PASS** | 收口 |
| 主包文件 / 字节 / MiB | 256 / 3,332,307 / 3.178 | **255 / 3,337,000 / 3.182** | −1 文件；JS +4.0 KiB（B1-5） |
| 占 4 MiB 上限 | 79.45% | **79.56%** | 余量 0.818 MiB |
| gzip 估算 | 1.764 MiB | **1.765 MiB** | — |
| 发布包内未引用素材 | 0 | **0** | 未用素材均已排除 |
| 候选分包（未执行） | — | `codex+covers+boss` 31 文件 0.319 MiB → 主包 **2.863 MiB** | 全部懒加载，`lazyOnly=true` |
| C2 音频实测（独立 worktree） | — | 3.192 MiB，0 音频文件，+35,007 B | D3+C2 投影 **3.216 MiB**（余 0.784 MiB） |

### 2.2 冷启动 / 页面加载到局内可操作（真实指针路径）

路径：页面加载 → 主菜单可交互 → 鼠标点「起锚出海」→ 海图（剧情·海图）→ 关区域引子卡 → 点「启航」→ `scene==='game' && _worldReady` → 真实点击右下冲刺热区至 `dashCd>0`。低端配置通过 `tt.getSystemInfoSync` 注入 `benchmarkLevel=5 / memorySize=1024`（非 `?tier=` 强制）。

| 视口·档位 | 指标 | 改前 E5 | 改后 D3 | 变化 |
|---|---|---:|---:|---:|
| 960×540 high | 主菜单可交互 | 143.8 ms | 161.5 ms | +17.7 ms（噪声） |
| | 点击启航→局内开始（含 0.95s 启航动画） | 2008.5 ms | **1529.7 ms** | **−23.8%** |
| | 页面→局内开始 | 2574.2 ms | **2076.1 ms** | **−19.3%** |
| | 页面→可操作（真实点击冲刺生效） | 12701.5 ms | 12233.9 ms | −3.7% |
| | 纹理 / JS 堆 | 21.54 / 8.7 MB | 21.54 / 8.7 MB | 0 |
| 390×844 high | 主菜单可交互 | 131.0 ms | 131.0 ms | 0 |
| | 点击启航→局内开始 | 1852.4 ms | **1374.2 ms** | **−25.8%** |
| | 页面→局内开始 | 2354.7 ms | **1895.9 ms** | **−19.5%** |
| | 页面→可操作 | 11971.0 ms | 11513.6 ms | −3.8% |
| 960×540 低端自动 | 主菜单可交互 | 125.5 ms | 123.3 ms | −1.8% |
| | 点击启航→局内开始 | 1728.5 ms | **1269.7 ms** | **−26.5%** |
| | 页面→局内开始 | 2263.8 ms | **1830.9 ms** | **−19.1%** |
| | 页面→可操作 | 11327.5 ms | 10987.6 ms | −3.0% |

口径说明：
- 「可操作」比「局内开始」多 ~9–10 s，是软件渲染下每帧 270–430 ms 导致真实输入事件排队（B2-22 已给同类归因）；不是游戏在等数据。游戏侧一进局 `players[0].actions.dashCd` 即在真实点击后 3.05s 起算，三次配置均 `operable=true`。
- **真机冷启动 <3s**：本环境无真机/AppID，**不能声明达成**。桌面代理下「页面→局内开始」1.8–2.4 s 已含 0.95s 启航动画；真机需按 `运行手册.md` 同流程在目标低端机复测（BLOCKED，见 §7）。

### 2.3 海图重烘（同路径 `_doLaunchRegion(region, true)`，`strait→abyss→vortex→isles` × 2 轮）

| 条件 | 指标 | 改前 E5（每轮都冷烘） | 改后 D3 | 变化 |
|---|---|---:|---:|---:|
| 桌面（1× CPU） | 冷切换中位（n=4） | 481.4 ms（459.3–505.6） | **137.8 ms（123.4–139.9）** | **−71.4%** |
| | 热命中中位（n=4） | 无缓存 / 8 次全冷 | **4.1 ms（max 6.5）** | — |
| | `stepBuild` 调用 / 冷 | 300 次（2 行/批） | **75 次（8 行/批）** | −75% |
| 4× CPU 节流 | 冷切换中位（n=4） | 3190.8 ms（3007.8–3250.6） | **765.6 ms（716.1–829.0）** | **−76.0%** |
| | 热命中中位（max） | 无缓存 / 8 次全冷 | **18.8 ms（25.8）** | — |

- 4× 是桌面 CPU 节流，不是低端真机；冷切换达到 B1-5 方案拟定的 **≤1.0 s 档**；未使用 Worker / OffscreenCanvas（未验证的平台能力不承诺），缺失时原 2D canvas 分帧路径可用。
- 纹理一致性：回归用例校验同风格「首次烘 vs 缓存命中」海床 RGBA 抽样哈希一致；B1-5 分支另有五风格全量双哈希证据（`origin/B1-5`），本卡沿用其算法并单测锁定。
- 烘焙遮罩：250 ms 内不显示；超过后仅底部 280×5 进度条小面板，**不铺全屏黑底**（回归断言 `fullScreen=false`），首帧不被同步阻塞。

### 2.4 最重场景（固定负载：vortex 166s + 风暴 + BOSS + 满武器满进化；120 帧 `update+render`）

> `heavy` 小节测量期显式屏蔽运行时慢帧自动降级（`_perfT=-1e9`），保证前后是同一工作量；自动降级效果单列在 §2.5。
> 原始日志：`perf-before.json` / `perf-after.json` 的 `heavy` 段以重跑为准（见 `perf-*-heavy.log`）；`perf-*.log` 为首次全量日志（其中 heavy 行为旧版会触发自动降级的数字，不用于 §2.4 表）。

| 配置 | 帧 avg ms（前→后） | p95 ms（前→后） | fps（前→后） | 纹理 MB（前→后） | JS 堆 MB（前→后） | vfx 活跃 / fx / 尾迹（后） | 画布非黑 |
|---|---:|---:|---:|---:|---:|---|---:|
| 960×540 high | 428.69 → **426.24**（−0.6%） | 441.2 → **438.9**（−0.5%） | 2.3 → 2.3 | 15.64 → 15.92（+1.8% 噪声） | 10.7 → 10.8 | 293 / 7 / 78 | 98.0% |
| 960×540 low | 182.23 → **178.34**（−2.1%） | 195.8 → **184.3**（−5.9%） | 5.5 → 5.6 | 12.31 → 12.31 | 9.7 → 9.7 | 93 / 3 / 19 | 98.5% |
| 390×844 high | 274.41 → **274.09**（−0.1%） | 284.7 → **282.6**（−0.7%） | 3.6 → 3.6 | 20.22 → 20.22 | 11.1 → 10.9 | 303 / 9 / 78 | 98.0% |

- 无致命回退：三组帧 avg/p95 均略降，纹理与 JS 堆持平（±0.3 MB 内）；`lowQ=false` 确认固定负载未被自动降级污染。
- 无头 SwiftShader 绝对帧率只有 2–6 fps，**不能用于验证中端 ≥55fps / 低端真机不崩的最终指标**；只能证明三档/视口在改变合成成本且前后无劣化（见 §7）。

### 2.5 降级与兜底路径实测（`perf-*.json` 的 `degrade` + 41 项回归）

| 场景 | 改前 E5 | 改后 D3 | 证据 |
|---|---|---|---|
| 低端设备自动分级（`benchmarkLevel=5, memorySize=1024`，DPR2） | low / 0.62 / DPR 1.5 / fx 0 / post 0 / 尾迹 180 / 音频 low（`_maxSfx=8`） | 同左；重负载 120 帧渲染正常、画布非黑 86.9%、0 错误 | `degrade.low-end-auto` |
| **局内慢帧自动降级**（连续 2s 平均 <45fps，`director.time>5`） | **不触发（`scene==='play'` 永不成立）**：`_lowQuality=false, fx=2, post=2, wakes=400, autoQ=true` | **触发**：`_lowQuality=true, fx=0, vfx=0, pfx=0, post=0, wakes=180, seaLow=true, autoQ=false`；设置刷新不回弹；5s 前不误触 | `degrade.runtime-auto-downshift` + 回归 4 项 |
| 无 WebGL + 外网全断（低档，60 帧 update+render） | 已兜底（E5/B1-6） | `seaFallback=true`，2D 海面 89.8 fps（avg 11.1ms/p95 10.7ms），画布非黑 100%，可到结算；0 错误 | `degrade.no-webgl-offline` |
| 断网 + 无 WebGL + 低端 + `reduceFx` 完整一局 → 结算 → 再开一局 | — | 全部通过，无黑屏/卡死/报错 | 回归 41 项（3 项 + page_clean） |
| 2D 海面兜底遵守降低特效 | — | 动态浪线 7 → 2 条 | 回归 |
| 无 WebAudio 上下文 | — | 构造/播放/更新静默降级不抛错，仍推进战斗 | 回归 7 项 |

### 2.6 真机目标口径（不冒充）

| 目标 | 本机可验证部分 | 结论 |
|---|---|---|
| 中端 ≥55fps | SwiftShader avg 2.3–5.6fps；逻辑侧相对数据无回退，三档可降 | **BLOCKED**（无真机/GPU；桌面数据不能替代） |
| 低端自动降级不崩 | 设备分级 + 慢帧自动降级 + 无 WebGL/无音频/断网完整局均通过 | 浏览器代理通过；真机仍 BLOCKED |
| 真机冷启动 <3s | 桌面代理页面→局内开始 1.8–2.4s（含 0.95s 动画），主菜单 0.12–0.16s；真机未知 | **未达成声明（BLOCKED）**；解锁条件见 §7 |
| 内存 | 纹理 12.3–20.2MB、JS 堆 8.6–11.1MB，前后无恶化；B1-5 低档海床缓存上限 1 份 | 桌面代理通过；真机峰值 BLOCKED |

---

## 3. 卡面逐条自评

| 条款 | 结论 | 证据 |
|---|---|---|
| 1. 干净 checkout 包体实测；排除 `.gitignore`/开发/文档/未用素材；主包 ≤4MB；超出才分包 | **PASS**：255 文件 / 3.182 MiB，`check:pack` PASS；逐文件明细见 `pack-audit-after.json`；未用素材已排除、包内 0 未引用 | `包体预算.md` §1、§5 |
| 2. 同机同视口前后：冷启动/加载到可操作、海图重烘、最重场景帧率、内存 | **PASS（桌面代理数据完整）**；中端 ≥55fps/低端真机/真机 <3s **BLOCKED**，未伪造 | §2.2–§2.4、§2.6 |
| 3. 无 WebGL/低性能不黑屏不卡死，沿用 B1-5/B1-6 降级与回归；新音频/新视觉不绕开降级 | **PASS**：自动降级 bug 修复 + 无 WebGL/断网/无音频/2D 浪线降级/新视觉层回归；C2 音频兼容性按实测包体与低档预算评估 | §2.5、回归 41 项 |
| 4. 真机/AppID 不可用写 BLOCKED，桌面不冒充，给解锁条件与责任人 | **PASS**（如实标注） | §7 |
| 5. 与 C2 音频、A3/B4 新内容一起评估包体，不顶爆 | **PASS**：C2 实测 +35,007 B → 3.216 MiB；A3/B4 预算规则 + 触发分包余量线 3.60 MiB | `包体预算.md` §2–§3 |
| 验收：包体预算有明细 | **PASS** | `包体预算.md` + `pack-audit-*.json`（255 文件逐条） |
| 验收：冷启动/首局加载有数据 | **PASS**（桌面代理；真机 BLOCKED） | §2.2 |
| 验收：无致命性能回退 | **PASS**（海图重烘 -71%~-76%；重场景 −0.1%~−2.1%；启动 −16%~−20%） | §2.2–§2.4 |
| 验收：分包可独立验证 | **PASS**（本包裁定不分包；候选分包 `--split-preview` 单命令校验文件划分/首屏隔离/懒加载/主包 ≤3.2MiB） | `包体预算.md` §4、`pack-audit-*.json` `splitPreview` |
| 门禁：`build-gate --skip-sim` / `check:text` / `test:regress` ≥364/0 / `check:pack` FAIL→PASS | **PASS** | §5 |

---

## 4. 分包方案与 C2/A3/B4 评估（摘要）

- **裁定**：暂不分包（主包 3.182 MiB，C2 后 3.216 MiB，均远低于 4 MiB；真机/IDE 不可用，未验证的分包配置不进要卖的作品）。
- **触发线**：主包 > 3.60 MiB 或预测 > 4.00 MiB；或 A3/B4 单项超预算（JS >150 KiB / 图片 >400 KiB / 采样音频 >0）。
- **候选方案**：把非战斗重图 `assets/codex`（24 文件 212.8KB）+ `assets/covers`（5 / 99.7KB）+ `assets/boss`（2 / 14.4KB）共 31 文件 334,780 B 移入 `art` 分包；主包降至 **2.863 MiB**。31 个文件全部只在 `js/images.js` 的 `LAZY_SPRITES`/`ICONS` 延后加载表，不在首屏同步表（`lazyOnly=true`）。
- **懒加载与失败降级**：`ensureExtra()/ensureIcons()` 首次取分包资源前 `tt.loadSubpackage({name:'art'})`；失败/超时忽略，`Images.get()` 返回 `null`，UI 沿用现有矢量/简笔兜底，不阻塞主循环；浏览器无 `tt.loadSubpackage` 时直接相对路径加载。**真机分包下载/弱网回退未验证（BLOCKED）**，执行前必须补真机验收。
- 详见 `包体预算.md` §2–§4。

---

## 5. 复跑命令与门禁结果

```bash
# 门禁
node tools/build-gate.mjs --skip-sim
npm run check:text
npm run check:pack
node tools/release-check.mjs --skip-sim
python3 tools/regress/run.py                      # 完整 ~20 分钟
python3 tools/regress/run.py --only d3            # 本卡 41 项

# 包体
node tools/pack-audit.mjs --json docs/性能/P18-D3/evidence/pack-audit-after.json
node tools/pack-audit.mjs --split-preview
node tools/pack-audit.mjs --stage /tmp/pack-stage --with-preview --quiet
python3 tools/perf/p18_d3_pack_smoke.py --root /tmp/pack-stage \
  --out docs/性能/P18-D3/evidence/pack-smoke.json

# 性能前后（先 before 后 after，串行，避免争用）
python3 tools/perf/p18_d3_probe.py --root /tmp/e5-baseline --label before \
  --out docs/性能/P18-D3/evidence/perf-before.json
python3 tools/perf/p18_d3_probe.py --root . --label after \
  --out docs/性能/P18-D3/evidence/perf-after.json
```

### 5.1 门禁原始结果（本分支）

```text
$ node tools/build-gate.mjs --skip-sim
[1/4] 语法解析 104 个文件 通过
[2/4] 模块图 104 个文件 / 240 条本地 import，缺失 0
[3/4] 重编译 SKIPPED（--skip-sim，模拟器未验证）
[4/4] console 扫描 SKIPPED（--skip-sim）
BUILD GATE: PASS

$ npm run check:text
文案数值检查：33 项，失败 0 项。全部与 config 一致。

$ npm run check:pack
发布包：255 文件 · 3.18 MB（上限 4.00 MB）
体积构成：.js 2.08MB/99  .png 0.87MB/148  .jpg 0.23MB/3  .json 0.00MB/3  (none) 0.00MB/1
PACK CHECK: PASS（docs/、.shots/、_sim/、tools/、server/、js.bak/、开发页与中间件均已排除）

$ node tools/release-check.mjs --skip-sim
[PASS] 语法门禁（模拟器跳过）
[PASS] 文案数值门禁
[PASS] server 测试
[PASS] 打包裁剪门禁
[PASS] 降级/注入断言（5 项）
RELEASE CHECK: PASS（5 项）

$ python3 tools/regress/run.py
通过 405 项，失败 0 项        # 基线 327 + E5 37 + D3 41；EXIT=0
# 首轮 404/1（Monkey 终态落 world）复跑后 405/0；原始输出见 evidence/regress-full.txt
```

> 回归首轮说明：本卡第一次完整跑为 **404 通过 / 1 失败**，唯一失败是 `Monkey: 页面仍可交互 {'scene':'world', ...}`——大世界海图是合法场景，但 E5 基线的断言只允许 `menu/game/result`（B2-22 报告已记录该确定性缺口，C2/B1-5 均仅补测试白名单）。本卡按同口径把 `world` 加入 Monkey 终态合法场景（只改测试断言，不改玩法），随后复跑结果见 §5.2。原始首轮日志保留在 `evidence/regress-full-firstrun-404-1.txt`。

### 5.2 复跑结果（本分支，2026-12-17 CST）

| 命令 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**：104 文件 / 240 import / 缺失 0 | `evidence/build-gate.txt` |
| `npm run check:text` | **PASS**：33 项 / 0 失败 | `evidence/check-text.txt` |
| `npm run check:pack` | **PASS**：255 文件 / 3.18 MB | `evidence/check-pack.txt` |
| `node tools/release-check.mjs --skip-sim` | **PASS**：5 项（语法/文案/server 测试/包体/降级断言） | `evidence/release-check.txt` |
| `python3 tools/regress/run.py` | **405 通过 / 0 失败**（EXIT=0） | `evidence/regress-full.txt` |
| 首轮全量（修复 Monkey 白名单前） | 404 通过 / 1 失败（仅 `Monkey: 页面仍可交互` 落 `world`） | `evidence/regress-full-firstrun-404-1.txt` |
| `python3 tools/regress/run.py --only d3` | **41 通过 / 0 失败** | 含在全量输出 `[3.7]` 段 |
| 发布产物冒烟（255 文件 + 测试垫片） | 正常：151/151 图就绪、0 错误、250 请求全在包内；断网+无 WebGL：进局、非黑 100%、0 错误 | `evidence/pack-smoke.json` |

---

## 6. Pass-2：改了什么 / 还差什么

### 6.1 pass-2 主动找差距后改掉的

1. **首轮全量回归 404/1**：唯一失败 `Monkey: 页面仍可交互 {'scene':'world'}` 是 B2-22 已记录的断言白名单缺口（E5 基线 327 项里同样存在，C2/B1-5 均仅补测试白名单）。按同口径把合法场景 `world` 加入 Monkey 终态断言（不改玩法/不改主循环），复跑 **405/0**；首轮日志保留 `evidence/regress-full-firstrun-404-1.txt`。
2. **最重场景前后负载不一致**：修复“局内慢帧自动降级”后，`heavy` 探针第一版在 after 的 240 帧预热期因慢帧触发了自动降级（vfx 308→80），before 不会触发，导致前后不是同一工作量。已在 `heavy` 采样期固定 `_perfT=-1e9`（显式保持请求档位与满特效）串行重跑 before/after，自动降级效果单列到 `degrade.runtime-auto-downshift`；见 §2.4 / §2.5。
3. **stage 目录混入审计清单**：`pack-audit --stage` 初版把 `__pack-manifest.json` 写进 stage 目录，与“stage = 真实发布文件集合”的口径冲突；改为写到 stage 同级 `<stage>.manifest.json`，stage 根严格只剩 255 个发布文件（+ 可选测试垫片 `preview.html`）。
4. **干净 clone 按发布流程实跑**：从 `main@28244a0` 新 clone → 取 E5 bundle（`19b4105`）→ 取 D3 bundle（`c9e7990`）→ `checkout deliver/P18-D3`，依次运行 `build-gate --skip-sim`、`check:text`、`check:pack`、`release-check --skip-sim`、`pack-audit --split-preview`、`pack-audit --stage`、`pack-smoke`、`regress --only d3`：**全部 PASS/EXIT=0**；stage 根 256 文件 = 255 发布文件 + 1 preview 测试垫片、禁止文件 0、`outsidePackRequests=[]`；正常进局 151/151 图就绪/0 错误，断网+无 WebGL 进局非黑 100%/0 错误。完整输出：`evidence/clean-clone.txt`、`evidence/pack-smoke-clean.json`。

### 6.2 还差什么

- **真机/AppID/抖音 IDE 全部 BLOCKED**（§7）：55fps、冷启动 <3s、发热/内存峰值、真实打包 `--pack`、模拟器重编译与真机录屏均未验证；当前只有桌面 SwiftShader 代理数据。
- **真实分包未实施**（裁定暂不分包，主包 3.182 MiB ≤4 MiB）；`tt.loadSubpackage` 首下/弱网失败回退无法在本环境验证。一旦 A3/B4 触发 3.60 MiB 余量线，按 `包体预算.md` §4 实施并补真机验收。
- **C2/A3/B4 合入后的最终整包**：C2 已在其分支实测（+35,007 B，0 音频素材，3.192 MiB）并给出 D3+C2 投影 3.216 MiB；A3/B4 尚未合入，只有预算规则，需合入后复跑 `npm run check:pack` 与 `p18_d3_pack_smoke.py`。
- **生产运行时冒烟**：本地用 `preview.html` 垫片模拟 `tt`（它不进发布包）；真实抖音运行时（`tt.createCanvas`/`tt.createWebAudioContext`/真机 GL 驱动）仍需 IDE/真机复跑同一流程。
- **浏览器无头无法代表真机 GPU**：最重场景帧时绝对值 178–438 ms（2–6fps）只用于同机相对比较；不能据此宣称“中端 ≥55fps 达标”。

---

## 7. BLOCKED 清单（解锁条件与责任人）

| 项 | 状态 | 原因 | 解锁条件 | 责任人 |
|---|---|---|---|---|
| 真机 `≥55fps` 中端 / 低端长跑不崩 / 发热 / 内存峰值 | **BLOCKED** | 本环境无 GPU/真机，只有 Chrome headless SwiftShader；桌面数据不能冒充真机 | 目标中端机 + 低端机（如 4GB 档）各 1 台 + 真机调试通道，按 `运行手册.md` 同流程/同种子复跑 `p18_d3_probe.py` | 主线/发布负责人提供真机；核心工程出探针与验收表 |
| 真机冷启动 `<3s` | **BLOCKED（未声明达成）** | 同上；桌面软件渲染输入排队 11–12s 不可外推 | 真机 + 抖音 IDE/预览包，测「冷启动→主菜单→起锚出海→启航→局内可操作」 | 发布负责人提供设备与 AppID；核心工程复测 |
| 真实 AppID / 抖音 IDE 重编译 / 真机录屏 / 真实打包 `--pack` | **BLOCKED** | `project.config.json` 仍是占位 `tt0000000000000000`；沙箱未安装 `douyinide` | 提供真实 AppID（不入库/不入日志）+ IDE 登录导入仓库 | 发布负责人 |
| `tt.loadSubpackage` 分包真机验证 | **BLOCKED** | 当前裁定不分包（≤4MiB）；且无真机无法验证子包首下/弱网回退 | 主包触发 3.60 MiB 余量线后按 `包体预算.md` §4 实施，并在真机验证成功/失败两条路径 | 核心工程实施；发布负责人提供真机 |
| 远端 push `deliver/P18-D3` | **BLOCKED_AUTH** | 已知凭据 401；按任务约定不重试、不写 token、直接走 bundle | 有权限方用共享盘 bundle 应用/推送 | 任务发起方/主线 |
| C2/A3/B4 合入后的最终整包复测 | **待合入** | C2/A3/B4 为独立分支；本卡已按实测 C2 增量与预算规则评估 | 主线按依赖顺序合入后复跑 `npm run check:pack` 与 `p18_d3_pack_smoke.py` | 主线 |

---

## 8. 交付方式（共享盘 bundle）

- 分支：本地 `deliver/P18-D3`，父 `deliver/P18-E5 @ 19b4105`，祖父 `main @ 28244a0`。
- bundle：`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-D3/P18-D3.bundle`
  - 范围 `deliver/P18-D3 ^deliver/P18-E5`；应用前需先合入 E5（见 `P18-E5/P18-E5.bundle`）：`main → E5 → D3`。
- 报告：同目录 `REPORT_P18-D3.md`；包体明细 `pack-audit-after.json` + `包体预算.md`；性能前后 `perf-before.json` / `perf-after.json` + `.log`；校验 `P18-D3.bundle.sha256`。
- 应用方式：
  ```bash
  git fetch <P18-E5.bundle> deliver/P18-E5:deliver/P18-E5
  git fetch <P18-D3.bundle> deliver/P18-D3:deliver/P18-D3
  git checkout deliver/P18-D3
  ```
- 远端 push：未执行（凭据 401，按约定不重试）；token 未写入任何文件/日志。
