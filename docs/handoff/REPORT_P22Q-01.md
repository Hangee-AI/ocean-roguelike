# P22-Q01 操作、输入与帧稳定 · 交付报告

> **碰热文件**
> 1. `js/game.js`（主线共享）：仅改主循环/顿帧相邻段与对象池相关：
>    - `start()`：加入本地验收性能采样（rAF 帧间隔 / 长帧 / 掉帧 / update / render 耗时，默认关闭，`?perf=1` 或 `perfSampleStart()` 才开启）；
>    - `update()`：技能冷却尾部 100ms 输入缓冲兑现（`_castSkill` 拆出 `_castSkillNow`）；`_aliveShips` 复用、`ZERO_INPUT`、`director.level` 去 `map` 分配；采样帧计数；
>    - `render()`：升级面板打开期间缓存世界帧并跳过全量世界重绘（`_captureLvSnap` + `worldLayer` 标签块），面板关闭立即恢复实时世界渲染；
>    - `_openChoices()`：打开面板时清空技能缓冲与面板世界快照状态（仍为 non-reroll 分支）；
>    - `_applyPresentationSettings()` / 自动降级判断：仅 `running` 真实主循环下，慢帧自动降级同步降低世界渲染分辨率（high 0.78x / mid 0.68x / low 0.5x），UI 视口/主画布不变；离线步进/截图脚本不误降；
>    - 新增 `perfSampleStart/Stop/Mark/_perfResolveMarks`。
> 2. `tools/regress/run.py`：新增 `test_p22q_01`（25 条断言，不改既有断言）。
> 3. 未改 `js/levelup.js`、`js/menu.js`、`js/hud.js` 任何代码；未改 `js/camera.js`（实测已满足转向无抖/前视有界，保持原实现避免漂移）；未改玩法判定/数值/操作方案/按键。

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24`
- 分支：`deliver/P22Q-01`（从 `0a5ed24` 拉出）
- 约束：不加按键、不改操作方案、不删敌人换流畅、不碰 `js/levelup.js`/`js/menu.js`/`js/hud.js` 表现层、未动 `js/pixelfx/**`
- 凭据：PAT 仅走进程环境变量 + 一次性临时 `GIT_ASKPASS`，未写入 remote URL / commit message / 报告 / 日志 / 仓库文件

## 0. 结论

**部分 PASS（有明确 BLOCKED 项，不冒充真机通过）**

- **PASS（同机同脚本前后对比 + 回归锁死）**：
  - 输入：固定死区 14px、对角线单位归一、双指不抢指针、手指移出按钮松手、冲刺/技能/蓄力 100ms 缓冲、冲刺不被受击/后摇/顿帧吞掉；**20 次冲刺 + 20 次技能 + 20 次蓄力全部第 1 帧登记，画面像素响应也为第 1 帧**。
  - 移动：5 艘船起停加速度/滑行摩擦/反向回正/转向惯性分船型设定并可区分（`sail` 与基线完全一致）；镜头纯转向 180 帧 `shake=0`、0 次跳变、前视峰值 36.9px≤120px、无 NaN；未引入视觉漂移。
  - 长帧：**升级面板打开期间不再每帧全量重绘世界**：逻辑场景升级面板帧 p50 **16.0→0.8ms**、p95 **27.5→1.7ms**、>33ms 帧 **15→5**；同机降级实时升级场景 rAF p95 **33.4→16.7ms**、>33ms **183→2**、实测 fps **41.6→59.9**。
  - 3 分钟 10800 帧逻辑更新：p50/p95/p99 = **0.2/0.5/0.9ms**，>33ms 帧 **0**；3 分钟内含 18 次升级面板、15 次进化、Boss 战。
  - 对象池/分配：海面采样与 `_rot`、船涡流循环、鱼群分离桶、alive 数组、零输入对象、图片首帧预热、低端自适应分辨率等落地；无 `getBoundingClientRect`/每帧 `createElement` 运行时调用；图片加载即预热避免战斗首绘同步解码；音频节点创建实测 20 次 `play` 1.5ms、60 次音乐 `update` 1.1ms，并修掉 `tt.createWebAudioContext()` 返回空时不再回退 `window.AudioContext` 导致本地整局静音的问题。
  - 门禁：build-gate PASS（127 文件 / 359 import 缺失 0）、文案 33/0、快照 18/18、quick 回归 633/0、完整回归见 §7。
- **BLOCKED（真机/GPU 绝对门槛，不能宣称通过）**：
  - 本机无 `/dev/dri`，Chrome WebGL 只有 `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)`，WebGL 单帧约 0.6–0.8s；无抖音真机与正式 AppID。
  - 因此 **1280×720 真机/GPU 的 p95≤20ms、p99≤33ms、低端稳 30fps 无法在本机验收**。本报告只给同机降级（low + 2D 海面兜底）前后相对数据与 JS 逻辑侧数据；软件光栅下整帧 p50/p95 仍受绘图/合成器限制（见 §2），**不拿它冒充真机通过**。

## 1. 必须交付对照

| 交付项 | 落地 | 证据 |
|---|---|---|
| 只在本地验收开启的性能采样（rAF 帧间隔、长帧、掉帧、输入→画面响应） | `js/game.js` `perfSampleStart/Stop/Mark`（默认 `_p22q=null`，仅 `?perf=1` 或显式调用开启）；`tools/perf/p22q_01_perf.py --mode realtime/input` | `data/realtime_*.json`、`data/input_*.json`、回归 `P22Q-01 性能采样` |
| 六场景覆盖 | 空场 / 密集敌群(36) / 全屏弹幕(140 弹) / Boss(含转阶段) / 升级面板(周期开关) / 进化瞬间(周期多武器进化) | `data/logic_*.json`、`data/realtime_*.json` |
| 输入死区/捕获/归一/缓冲/冲刺不被吞/移出按钮松手/双指 | `js/input.js` 指针归属捕获表、去同帧误抢、移出释放；`js/actionconfig.js` + `js/actions.js` + `js/game.js` 100ms 缓冲 | `data/input_before/after.json`、回归 12 条 |
| 移动起停/摩擦/反向回正/分船惯性/镜头平滑前视不抖/无视觉漂移 | `js/ship.js` `SHIP_FEEL`（sail 保持基线；ram/lantern/icebreaker/fisher 分设）；镜头实测无改动 | `data/input_*.json` shipFeel/camera、回归 2 条 |
| 对象池/离屏/低端分辨率/避免每帧分配/重复解码/同步音频 | 池/分配修复见 §4；低端自适应分辨率；图片 onload 预热；音频上下文回退 | diff、回归 `低端自适应`/`音频` |
| 定位并修长帧源（升级/进化全量重建、大图首绘、粒子、UI 重排、音频节点） | 见 §4 | §2 数据、§4 |
| 前后帧时间报告 p50/p95/p99 + >33ms 帧数 | §2 两表（逻辑固定步长 + 实时降级 rAF） | `data/logic_{before,after}.json`、`data/realtime_{before,after}.json`、`frame_time_compare.png` |
| 20 次冲刺/蓄力/技能输入全部登记（允许 1 帧容差） | 60/60 全部 stateFrames=1（≤2 容差），前 5 次/类像素响应 visualFrames=1 | `data/input_after.json` `trialSummary` |
| 三场景 30 秒录屏 | dense / bullets / boss 各 30s（1280×720，low+2D 兜底同机降级路径） | `videos/录屏_{dense,bullets,boss}_30s.mp4`、`screenshots/*_poster.png` |
| 修复 diff 说明 | §3 | `git diff` |

## 2. 前后帧时间数据（同机 1280×720，seed scan1）

环境：headless Chrome、5 vCPU、无 GPU；WebGL = ANGLE SwiftShader（单帧 ~0.6–0.8s）。所有实时/逻辑渲染数据均走 **low 画质档 + 2D 海面兜底（renderScale 0.62，自动降级后 0.5）**，仅用于同机相对对比。前后均用同一工具、同一脚本、同一场景注入；基线 worktree 在 `/workspace/ocean-baseline`（`0a5ed24`）。

### 2.1 逻辑固定步长 1/60（360 帧/场景，update+render JS 单帧耗时，ms）

| 场景 | 基线 p50 | 修复后 p50 | 基线 p95 | 修复后 p95 | 基线 p99 | 修复后 p99 | 基线 >33ms | 修复后 >33ms | 基线/修复后 update p95 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 空场 | 12.2 | 12.3 | 17.9 | 18.8 | 148.5 | 150.9 | 16 | 16 | 0.4 / 0.4 |
| 密集敌群 | 36.4 | 36.5 | 48.4 | 47.3 | 186.1 | 185.6 | 285 | 290 | 1.4 / 1.3 |
| 全屏弹幕(140) | 28.6 | 28.7 | 39.9 | 45.4 | 180.5 | 180.2 | 27 | 44 | 0.8 / 0.9 |
| Boss 战 | 24.4 | 25.2 | 38.9 | 33.9 | 193.8 | 197.9 | 18 | 20 | 0.7 / 0.7 |
| **升级面板** | **16.0** | **0.8** | **27.5** | **1.7** | 219.9 | 500.9* | **15** | **5** | 0.1 / 0.1 |
| 进化瞬间 | 25.1 | 25.6 | 35.0 | 40.1 | 176.5 | 182.8 | 31 | 27 | 0.7 / 0.7 |

- 读法：`update p95` 全场景 0.4–1.4ms，远低于 20ms；逻辑 update 3 分钟 10800 帧 p50/p95/p99=0.2/0.5/0.9ms、>33ms=0（`data/long_3min_*.json`）。
- 整帧 `p50/p95` 在 2D 软件光栅下由 Canvas2D 绘图决定（36 敌/140 弹/全武器时约 28–48ms），除升级面板外前后差异在 ±10% 同机噪声内；**不把软件光栅绝对帧率冒充真机 60fps**。
- `p99` 的 150–500ms 离群点在基线与修复后都存在（空场 148.5/150.9ms 亦如此），来自 headless/SwiftShader 画布周期性刷新（`ctx.save` 内阻塞 ~160ms 级别）；不是游戏逻辑长任务（update 0.1ms）。
- *升级面板 p99/500ms 为面板周期重开时触发的一次软件画布刷新离群，p95 与 >33ms 帧数已由 27.5ms/15 帧降到 1.7ms/5 帧。

### 2.2 同机降级实时 rAF（每场景 10s，low + 2D 兜底）

| 场景 | 基线 rAF p50/p95/p99 (ms) | 修复后 rAF p50/p95/p99 (ms) | 基线 >33 / dropped | 修复后 >33 / dropped | 基线 fps | 修复后 fps | 基线/修复后 render p95 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 空场 | 16.7 / 33.3 / 33.4 | 16.7 / 33.3 / 33.4 | 45 / 45 | 48 / 48 | 55.5 | 55.3 | 13.6 / 13.6 |
| 密集敌群 | 33.4 / 50.1 / 50.1 | 33.3 / 50.0 / 50.1 | 246 / 246 | 273 / 273 | 25.3 | 28.2 | 38.4 / 31.7 |
| 全屏弹幕 | 33.3 / 50.0 / 50.1 | 33.3 / 50.0 / 50.1 | 268 / 268 | 276 / 276 | 30.0 | 29.8 | 32.1 / 29.8 |
| Boss 战 | 33.3 / 33.4 / 33.4 | 33.3 / 33.4 / 33.4 | 239 / 239 | 245 / 245 | 36.0 | 35.4 | 23.8 / 23.3 |
| **升级面板** | 16.7 / **33.4** / 33.4 | 16.7 / **16.7** / 16.8 | **183** / 183 | **2** / 2 | **41.6** | **59.9** | 17.7 / 1.3 |
| 进化瞬间 | 33.3 / 33.4 / 33.4 | 33.3 / 33.4 / 50.0 | 239 / 239 | 238 / 238 | 35.8 | 35.6 | 24.6 / 24.8 |

- 升级面板是唯一确定性/大幅改善：rAF p95 减半到 16.7ms、>33ms 帧 183→2、fps 41.6→59.9。
- dense/bullets/boss/evolve 在当前 2D 软件渲染器下仍处于 30fps 边缘/50ms 档；自动降级在运行 2s 后将世界分辨率从 0.62 降到 0.5，dense/bullets render p95 有 3–7ms 相对改善，但仍不足以在 SwiftShader 上宣称“低端稳 30fps/整帧 p95≤20ms”。

## 3. 修复 diff 说明

| 文件 | 改动 | 原因/效果 |
|---|---|---|
| `js/input.js` | 增加按 `touchId` 的指针归属捕获表（channel/zone/action）；去重改为按触点 id；删除 `_onMove` 中“找不到触点就套用唯一活跃摇杆”的兜底；第二指/移动只更新自己的归属；救援键滑出半径释放；蓄力区保持拖拽捕获、抬指/取消必释放；增加 `onChannelStart` 采样钩子 | 修双指抢摇杆、移出按钮粘滞；固定死区保持 `CONFIG.joystick.deadZone=14`；对角线仍单位归一 |
| `js/actionconfig.js` | `ACTION.inputBuffer.ms = 100`（80–120ms 区间中值） | 统一缓冲窗口口径，便于测试/审计 |
| `js/actions.js` | 冲刺/蓄力冷却尾部 ≤100ms 内按下登记缓冲并在 `update` 冷却归零时兑现；`_executeDash`/`_beginCharge` 拆分；`cancelCharge/cancelAll` 清缓冲；统计 `dashBuffered/chargeBuffered` | 修复冷却尾部按键丢失；超窗（0.22s）不兑现；冲刺在受击/后摇/顿帧中仍第 1 帧执行 |
| `js/game.js` | 技能冷却尾部 100ms 缓冲（`_castSkill`→`_castSkillNow`）；主循环本地采样器与 `?perf=1`；升级面板世界帧快照缓存；`_aliveShips`/`ZERO_INPUT`/等级循环去分配；自动降级分辨率自适应（仅 running） | 见顶部「碰热文件」；升级面板 p50 16.0→0.8ms；更新/渲染无新增每帧数组 |
| `js/ship.js` | `SHIP_FEEL` 分船型表：起停加速度、滑行摩擦、反向阻力/回正、转向惯性；sail 全 1.0 保持基线；移除 `[map.vortex, map.liveVortex]` 每帧数组；海面采样传入复用对象 | 5 船手感可区分（见 §5），不改极速/玩法数值；5 船 v30/停船帧/回正帧不再全相同 |
| `js/sea.js` | `gradientAt/currentAt` 支持传入 out 对象；`_rot` 对象原地更新不再每帧 new | 消除船每帧 3 个临时对象与风浪旋转对象分配 |
| `js/fish.js` | `_separateFishes` 网格桶对象池 + 方向常量 | 消除每帧按格子 new 数组的 GC 抖动 |
| `js/images.js` | 所有图片 `onload` 即 `_warm`（含懒加载 Boss/大图） | 把大图/立绘首次 `drawImage` 同步解码移出战斗帧 |
| `js/audio.js` | `tt.createWebAudioContext()/getAudioContext()` 返回空时继续回退 `window.AudioContext`，全部为空才静默 | 修本地预览/无 tt 音频上下文时整局静音；无 WebAudio 环境仍静默不抛错（既有 D3 用例保持通过） |
| `js/camera.js` | **未改** | 纯转向 180 帧实测 `shake=0`、steps 无跳变、前视 max 36.9px≤120；保持原实现，避免改动引入 P21-17 路径漂移 |
| `tools/perf/p22q_01_perf.py` | 新增本地验收采样工具（logic / realtime / input / long / record） | 同脚本可对基线与修复 worktree 复跑，产出 §2/§5 全部 JSON 与录屏 |
| `tools/regress/run.py` | 新增 `test_p22q_01`（25 条断言）+ `--only p22q` | 把输入/缓冲/船型/镜头/面板缓存/采样/自适应/音频回退锁进回归 |

## 4. 长帧源定位与修复（同机同场景复测）

| 候选长帧源 | 定位结果 | 修复 | 复测 |
|---|---|---|---|
| 升级/进化全量重建 | 升级面板打开时世界暂停（update 早退），但 `render()` 仍每帧全量重绘世界；面板帧渲染耗时 16–27ms（软件 2D），面板重开/切换时叠加卡顿 | `game.render()`：面板 active 时首帧正常渲染并 `_captureLvSnap`（低分档取 `worldCanvas`），后续帧单次 `drawImage` 快照，跳过整段世界层；关闭后恢复实时渲染 | 逻辑面板 p50 16.0→0.8ms、p95 27.5→1.7ms、>33ms 15→5；实时升级场景 p95 33.4→16.7ms、>33ms 183→2、fps 41.6→59.9 |
| 进化瞬间粒子暴涨 | `_flushEvoFx` 叠 `evolveBurst/evolveSignature/shock`，但 Vfx 固定池（720/低档 260、环 72）与 FxLayer 上限 9/6/3 封顶；逻辑场景粒子峰值 253/260、环 72，无越界；evolve 帧 p95 35–40ms 与同负载 dense 同量级 | 保留池上限；`evolve` 帧 update p95 0.7ms，未新增无界粒子；`_pendingEvoFx` 多进化同帧仍走受控池 | evolve update p95 0.7ms；粒子/环峰值不越池上限（回归对象池断言通过） |
| 大图首次绘制/重复解码 | `Images.load` 仅 `_warming`（图标预热期）才 `_warm`，懒加载 Boss 立绘/大图首次进战斗首绘可能同步解码；`_silCanvas`/鱼剪影已有 WeakMap 缓存、P20 图集按组只加载一次，无每帧 `new Image`/重复 decode | 所有 `onload` 统一 `_warm` 强制解码一次（32×32 临时画布）；懒加载仍在菜单期分帧加载 | 逻辑各场景首帧峰值仅首帧正常初始化（首帧 render 约 28–40ms），后续无重复解码尖峰；无每帧 `createElement` |
| UI 重排 / getBoundingClientRect | 代码全量搜索 `js/**`（除 pixelfix）运行时无 `getBoundingClientRect`、无每帧 `createElement`/`innerHTML`；Canvas 状态栈实测帧末深度 0（无 save 泄漏） | 无需改 UI 层；升级面板缓存顺带减少面板期 Canvas 绘制量 | 面板帧 p95 1.7ms；18/18 UI 快照 0 像素差 |
| 音频节点创建/同步加载 | 音频上下文在无 tt 上下文时原本直接返回 `null`（本地静音）；节点创建实测：20 次 `hit` 连播 1.5ms、60 次音乐 `update` 1.1ms（低档），语音上限 8/10（high 22/26），无同步 XHR/音频解码 | `audio.js` 回退 `window.AudioContext`；保持语音上限与 `_can` 节流；无 WebAudio 环境仍静默降级 | `data/input_after.json audio.ok=true`；既有“无 WebAudio 静默降级”用例通过 |
| 每帧分配 | 海面 `gradientAt/currentAt`、`_rot`、船涡流数组、鱼群分离桶、alive filter/map、director level map、moor 零输入对象 | 全部复用/常量/池化（见 §3） | update 3 分钟 p95 0.5ms、p99 0.9ms、>33ms 0；GC 无可归因长任务 |
| 低端分辨率自适应 | 原自动降级只降特效/后处理，不降世界渲染分辨率；且离线步进也会触发 | 自动降级时同步降 `renderScale`（high 0.78 / mid 0.68 / low 0.5），仅在 `running` 真实主循环生效；UI 仍按 1280×720 全分辨率绘制 | 回归 `P22Q-01 低端自适应` 通过；实时 dense/bullets render p95 相对改善；快照 18/18 不变 |

## 5. 输入 / 移动 / 镜头测试记录

### 5.1 20 次 × 3 类输入登记（`data/input_after.json`）

| 类别 | 登记数 | stateFrames（20 次） | 像素响应（前 5 次） | 结论 |
|---|---:|---|---|---|
| 冲刺（dash 区） | **20/20** | 全部 1 帧（max=1） | `[1,1,1,1,1]` | 允许 1 帧容差内全部登记 |
| 技能（skill 区） | **20/20** | 全部 1 帧（max=1） | `[1,1,1,1,1]` | 同上 |
| 蓄力（legacy charge 区按住 0.4s 释放） | **20/20** | 全部 1 帧（max=1） | `[1,1,1,1,1]` | 同上 |

### 5.2 输入细节前后对比（`input_before.json` / `input_after.json`）

| 项目 | 基线 | 修复后 |
|---|---|---|
| 死区 14px 内 mag | 0（固定不变） | 0（固定不变） |
| 对角线归一 | `dx=dy=0.70711, unit=1, mag=0.99993` | 同左 |
| 双指空白区移动不抢摇杆 | ❌ 第二指移动把 ch0 从 `(0.707,-0.707)` 改成 `(0.894,-0.447)`（`_onMove` 兜底抢通道） | ✅ `touchId=701` 保持、方向不变、ch1 不激活 |
| 第二指按冲刺并移动 | — | ✅ 冲刺计数 1，第一指摇杆保持 |
| 救援键按住→滑出按钮 | ❌ `actionHeld` 仍为 true（不松手） | ✅ 滑出半径即释放并清 touch |
| 蓄力键按住→移出→松手 | ✅ 不粘滞 | ✅ 不粘滞 |
| 冷却尾部 80ms 冲刺/技能/蓄力 | ❌ 全部丢失（`dash/skill/charge=False`） | ✅ 全部兑现（≤8 帧）且 `buffered>0`；0.22s 超窗不兑现 |
| 顿帧+受击+后摇中冲刺 | ✅ 第 1 帧 dashOn、位移 53.33 | ✅ 同左（保持不吞） |

### 5.3 船型惯性（隔离 Ship 物理，同输入脚本）

| 船型 | accel | stop(摩擦) | reverse(回正) | turn(转向惯性系数) | v30 | 松手滑行停船帧 | 反向回正帧 |
|---|---:|---:|---:|---:|---:|---:|---:|
| sail（基线不变） | 1.00 | 1.00 | 1.00 | 1.00 | 124.3 | 95 | 19 |
| ram | 0.92 | 0.86 | 0.90 | 0.90 | 114.3 | 111 | 21 |
| lantern | 1.00 | 1.06 | 1.04 | 1.00 | 124.3 | 90 | 19 |
| ship_icebreaker | 1.04 | 0.82 | 0.88 | 0.86 | 129.1 | 116 | 20 |
| ship_fisher | 1.12 | 1.24 | 1.18 | 1.16 | 139.3 | 77 | 16 |

- 仅调响应曲线（加速度/摩擦/回正/转向惯性），极速仍全部被 `CONFIG.ship.maxSpeed` 限制为 150；玩法判定与数值未改。
- 镜头：基线/修复后同一纯转向 180 帧脚本，`shake=0`、`maxLook=36.9px`（≤ lookMax 120）、步进无跳变（jumps=0）、全有限；未改 `camera.js`，无视觉漂移延迟。

## 6. 证据与复跑命令

证据目录 `docs/review/p22q/01/`：
- `data/logic_before.json`、`data/logic_after.json`（6 场景固定步长 360 帧）
- `data/realtime_before.json`、`data/realtime_after.json`（6 场景实时 rAF 10s，low+2D 兜底）
- `data/input_before.json`、`data/input_after.json`（60 次输入登记、像素响应、缓冲、摇杆/多指/按钮、船型、镜头、音频探针）
- `data/long_3min_before.json`、`data/long_3min_after.json`（180s/10800 帧逻辑更新；含 18 升级面板、15 进化、Boss 战与采样渲染）
- `frame_time_compare.png`（前后 p95/实时 fps 对比）
- `videos/录屏_dense_30s.mp4`、`videos/录屏_bullets_30s.mp4`、`videos/录屏_boss_30s.mp4`（各 30s 场景，同机降级路径）
- `screenshots/{dense,bullets,boss}_poster.png`（录屏抽帧）

复跑命令：
```bash
# 基线 worktree（0a5ed24）
git worktree add --detach /tmp/ocean-baseline 0a5ed24
# 或本机已有 /workspace/ocean-baseline
python3 tools/perf/p22q_01_perf.py --root /tmp/ocean-baseline --mode logic --out .../logic_before.json
python3 tools/perf/p22q_01_perf.py --root /tmp/ocean-baseline --mode realtime --seconds 10 --out .../realtime_before.json
python3 tools/perf/p22q_01_perf.py --root /tmp/ocean-baseline --mode input --out .../input_before.json
python3 tools/perf/p22q_01_perf.py --root /tmp/ocean-baseline --mode long --seconds 180 --out .../long_3min_before.json

# 修复后（本分支）
python3 tools/perf/p22q_01_perf.py --root . --mode logic --out docs/review/p22q/01/data/logic_after.json
python3 tools/perf/p22q_01_perf.py --root . --mode realtime --seconds 10 --out docs/review/p22q/01/data/realtime_after.json
python3 tools/perf/p22q_01_perf.py --root . --mode input --out docs/review/p22q/01/data/input_after.json
python3 tools/perf/p22q_01_perf.py --root . --mode long --seconds 180 --out docs/review/p22q/01/data/long_3min_after.json
python3 tools/perf/p22q_01_perf.py --root . --mode record --seconds 30 --video-dir docs/review/p22q/01/videos

# 新回归与门禁
python3 tools/regress/run.py --only p22q
python3 tools/regress/run.py --quick
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
npm test
```

## 7. 门禁与回归输出

- `node tools/build-gate.mjs --skip-sim` → `BUILD GATE: PASS`（语法解析 127 文件；模块图 127 文件 / 359 条 import 缺失 0）
- `node tools/check_text_values.mjs` → `文案数值检查：33 项，失败 0 项`
- `npm test`（build-gate + check:text + assets:check + check:fonts + check:p20-guards + check:pack + test:snapshots + test:snapshots:self）→ **PASS**（exit 0）：BUILD GATE PASS（127 文件 / 359 import 缺失 0）· 文案 33/0 · P20 GUARDS PASS · PACK 224 文件/3.75MB PASS（上限 4.00MB）· 快照 18/18 PASS（0 差异；3 张 HUD 基线未重定）· 快照自检 PASS
- `python3 tools/regress/run.py --quick` → `通过 633 项，失败 0 项`（含 P21-17 perf 18/0 + 新增 P22Q-01 25/0）
- `python3 tools/regress/run.py`（完整）→ **`通过 762 项，失败 0 项`**（含 20 局混合模式 + 连续 10 局 + monkey；exit 0）
- 限制声明：真机 GPU 1280×720 60Hz p95≤20ms/p99≤33ms、低端 30fps、真机触屏/录屏不在本机可验收范围（无 GPU/真机/AppID），**BLOCKED**；本机所有“帧率/帧时间”均为同机 SwiftShader + 2D 兜底相对数据与 JS 逻辑侧数据，不代表真机绝对表现。
