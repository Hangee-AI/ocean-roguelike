# P21-17 操作流畅度与帧稳定 · 交付报告

结论：部分 PASS（核心卡顿来源已复现并修复：命中顿帧把整个世界（含玩家移动/开火/技能冷却）整体冻帧，3 分钟内 27.7% 帧被冻结、单次最长 7 帧、顿帧中按方向 4 帧无位移且炮击不开火；修复后顿帧只冻结世界模拟，玩家输入→移动 1 帧响应、开火节拍连续，冻结占比降至 13.3%，同机前后对比与门禁/回归通过。**桌面 1280×720/60Hz 与低端 30fps 真机帧时间门槛因本环境无 GPU/真机/AppID 标记 BLOCKED**，仅提供同机降级实测，未造假数据）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：tag `p20-rc2`（`5747608`）
- 分支：`deliver/P21-17`（从 `p20-rc2` 拉出）
- 代码/证据 commit：`21efeb4`
- 报告/文档 commit：本报告所在的 docs 提交（`git log -1`，紧随代码/证据提交 `21efeb4`）
- 约束：未改卡池/抽卡/进化表/契约/船体改造；未改玩法判定与数值；未改操作方案、未新增按钮；未改 `FEEL.hit`/`CONFIG.feedback`/震屏/击退/白闪等打击反馈数值（P21-08 边界）；未动 `js/pixelfx/**`
- 凭据：PAT 仅通过一次性临时 `GIT_ASKPASS` 使用，未写入 remote URL/commit message/报告/日志/仓库文件

> **碰共享文件**
> 1. `js/game.js`（主线共享，含 P21-08 反馈段）：仅改主循环 `update()` 的顿帧分支（原早退 return 改为只冻结世界模拟、玩家层继续真实时间；抽取 `hitstopping` 判定与分块）、`_applyHitstop()` 增加不重入 + 每秒预算、以及经验球 `_xpOrbPool`（对象池）。`FEEL.hit`/`CONFIG.feedback`/`_applyHitFeel` 的分级与数值一行未改。
> 2. `tools/ui_snapshots/baseline/hud_{1280x720,960x540,390x844}.png`：HUD 快照的确定性前置脚本会先跑 90 帧局内更新；旧版顿帧早退会让这 90 帧里部分帧世界/武器完全停住，修复后同 90 帧内武器与船按真实时间推进，脚本世界态（鱼/弹道/船位）随之改变。UI 布局/文案/图标未改，故仅重定这 3 张 HUD 基线；其余 15 张逐像素 0 差异（见 §7）。
> 3. `tools/regress/run.py`：按任务要求新增 P21-17 性能/流畅度回归用例（不改既有断言）。

## 0. 一句话结论

用户反馈的「攻击时一卡一卡」「移动不流畅」在 1280×720 同种子同内容量 3 分钟剖析中**被复现**：根因不是逻辑 CPU（更新 p95 仅 0.5ms），而是 `update()` 在命中顿帧期间直接 `return`，把玩家输入→移动、武器冷却/开火、技能冷却、事件反馈全部冻住；满构筑/密集命中时基线 3 分钟有 **4136/14955 帧（27.7%）** 处于冻结，共 **1553 段**、平均 2.7 帧/段、最长 7 帧，累计 **68.9 秒**世界停摆；顿帧中测方向输入 **4 帧仍 dx=0**、主炮 **fired=false**。修复后顿帧只冻结鱼群/Boss/世界模拟，玩家移动/操作轴/武器/技能/反馈全部按真实时间走，并用每秒 0.12s 的顿帧预算防止连续重击反复冻住世界；基线→修复：冻结占比 **27.7%→13.3%**，顿帧中方向输入 **4 帧→1 帧**，顿帧中炮击 **false→true**，180 秒对局所需帧数 **14955→12489**，有效对局速度 **72.2%→86.5%**。命中/击杀特效补齐对象池与同屏上限，并新增回归用例（`regress --quick` 539/0，完整回归见 §7）。

## 1. 必须交付对照

| # | 任务要求 | 落地 | 证据 |
|---|---|---|---|
| 1 | 同一 1280×720 场景 3 分钟性能剖析，覆盖连续移动、连续普攻/技能、密集命中、Boss 弹幕、进化/转阶段；输出帧时间、长任务/GC、对象数、输入到移动响应；先定位再改 | `tools/perf/p21_17_perf.py`：seed `scan1`（沉船墓场，Boss=沉船缝合怪三线舷炮/狂潮相位），维持 36 敌 + Boss 全 3 分钟、4 次进化（含慢动作）、冲刺/大招/穿甲炮持续触发；输出逻辑更新帧耗时、长帧(>16/33/50ms)、堆/GC 回落、对象峰值、输入响应、开火间隔、分段耗时；基线与修复同脚本同机复跑 | `docs/review/p21/17/data/baseline.json`、`after.json`、`frame_time_compare.png`、`profile/{cpuprofile.json,flamegraph.svg,summary.txt}` |
| 2 | 修复：输入→移动 ≤2 帧；连续开火间隔稳定、无起手一次性停顿；移动无粘滞/突兀加速；命中/击杀特效对象池与同屏上限 | `game.js` 顿帧只冻世界、玩家层/武器层/技能冷却走真实时间；`_applyHitstop` 不重入且每秒预算 0.12s（单次时长/分级数值不变）；`cannon.js` 燃烧海面池化+上限128；`hud.js` impacts/eliteMarks 池化；`game.js` xpOrbs 池化；`sealife.js` 回避体缓冲复用；Vfx/FxLayer/HUD 既有硬上限保持并加回归断言 | §2、§3、回归用例 18 条 |
| 3 | 桌面 1280×720 60Hz：3 分钟 p95≤20ms、p99≤33ms、无反复 >50ms；低端 30fps 稳定、无 >100ms 停顿；缺真机/AppID 如实 BLOCKED + 同机降级测试 | **真机/60Hz 门槛 BLOCKED**：本环境无 `/dev/dri` 显卡，Chrome 只能用 ANGLE SwiftShader 软件渲染（WebGL 单帧 ~0.6–0.8s）；无抖音真机与正式 AppID（`project.config.json` 为占位）。逻辑 3 分钟固定步长 p95 0.5ms / p99 1.0ms / max 7.5ms、>16ms 帧 0；另给同机降级实时跑（low 档+2D 海面兜底）30s 前后数据，明确标注软件合成器天花板，不外推真机帧率 | `data/*.json`、`downgraded_realtime.png`、`webgl_probe` 字段 |
| 4 | 可复跑性能工具/数据、前后帧时间图、录屏、修复 commit；现有回归加「持续移动+普攻+N 敌人+技能」性能用例 | `tools/perf/p21_17_perf.py`、`tools/perf/p21_17_chart.py`、数据/图/火焰图/录屏（webm+mp4）；`tools/regress/run.py` 新增 `test_p21_17_perf`（`--only perf` 可单跑） | §6、§7、`docs/review/p21/17/` |

## 2. 剖析：先定位卡顿来源（同机同场景同内容量）

### 2.1 场景与口径

- 视口 1280×720；seed `scan1`（abyss / graveyard）；Boss 为该海专属沉船缝合怪，攻击覆盖 `volley`（三线舷炮弹幕）17 次、`anchor` 16 次、`broadside`（狂潮相位弹幕）1 次，3 分钟内完成 `bossRage` 转阶段。
- 玩家：代表性中后期构筑（14 把武器/被动等级 1–4、4 次脚本进化 `lightning/frost/whirlpool/broadside`、持续冲刺/大招/自动穿甲炮、无敌保证满 3 分钟），持续绕圈 + 每 90 帧急转；持续维持 36 条敌鱼（含精英/河豚等）造成密集命中。
- 逻辑 3 分钟：同固定 1/60 步长、同种子、同脚本路径；基线与修复均用 `tools/perf/p21_17_perf.py --root <worktree>`（基线工作树停在 `p20-rc2`）。
- 渲染：本机无 GPU，WebGL 走 SwiftShader；因此把「逻辑主循环帧耗时」与「渲染耗时」分开测量，并单独记录软件渲染不可用于真机 60Hz 结论。

### 2.2 基线定位结果（同机前后对比）

| 指标（180s 局内时间） | 基线 `p20-rc2` | 修复后 | 说明 |
|---|---:|---:|---|
| 运行总帧数（固定 1/60 步长） | 14955 | 12489 | 顿帧/面板吃掉 70%→13.5% 的挂钟帧 |
| 有效对局速度（180s ÷ 帧数×60） | 72.2% | 86.5% | 玩家不再被反复按暂停 |
| 顿帧冻结帧占比 | **27.7%**（4136 帧） | **13.3%**（1664 帧） | 每次只冻世界模拟，且受 0.12s/s 预算约束 |
| 顿帧段数 / 平均段长 / 最长段 | 1553 / 2.7f / 7f | 842 / 2.0f / 7f | 段数 −46%，平均冻结减半 |
| 累计世界冻结局内秒 | 68.9s | 27.7s | 3 分钟里少了 41 秒世界停摆 |
| 输入→移动响应（常态） | 1 帧 dx=0.102 | 1 帧 dx=0.102 | 常态本就 1 帧 |
| 输入→移动响应（顿帧中） | **4 帧 dx=0（不响应）** | **1 帧 dx=0.102** | 修复核心验收点 |
| 顿帧中主炮是否开火 | **false** | **true** | 武器计时/开火不再被顿帧吞掉 |
| 逻辑更新 p50 / p95 / p99 / max | 0.1 / 0.5 / 0.9 / 8.0 ms | 0.2 / 0.5 / 1.0 / 7.5 ms | 逻辑 CPU 远低于 16.7ms，不是卡顿源 |
| 更新 >16ms / >33ms / >50ms 帧 | 0 / 0 / 0 | 0 / 0 / 0 | 无长任务尖峰 |
| 主炮开火间隔 p95（局内秒，期望 0.296s） | 0.383s | 0.350s | 基线被顿帧拉长；修复更贴近期望 |
| 覆盖事件：hit / kill / bossTelegraph | 9182 / 5211 / 49 | 10650 / 6263 / 49 | 同内容量；修复更快所以事件更多 |
| 对象峰值 fish/bullets/vfxParts/vfxRings/floaters/impacts/burning | 41/54/720/72/24/8/68 | 41/52/720/72/24/8/50 | 固定池/上限生效，无无界增长 |
| 堆高水位 / 1s 采样回落≥2.5MB 次数 | 66.2MB / 33 | 84.3MB / 45 | tight-loop 不主动 GC；无 >16ms 停顿；对象数组均有上限 |
| 3 分钟技能计数 dash / 穿甲炮 / 大招 | 49 / 59 / 6 | 54 / 69 / 7 | 技能读条在顿帧期不再被拖慢 |

分段计时（修复后平均 ms/帧）：`fish.update 0.067`、`cannon.update 0.011`、`sealife.update 0.010`、`vfx.update 0.008`、`fx.update 0.007`、`ballista 0.005`、`ship.update 0.003`、`hud.update 0.002`——主循环逻辑开销极小，进一步证明卡顿来自顿帧机制而非逻辑计算。

### 2.3 根因（代码级）

1. **主因——顿帧早退把玩家一起冻住**：`js/game.js::update()` 原逻辑在 `hitstop > 0` 时执行 `return`，只推进 vfx/fx/postfx/hud/camera，直接跳过 `sea/director/players(操作轴+Ship+全部武器)/events/fish/boss`。手册 AC-HIT-02 明确要求「不把走位冻住」。满构筑/密集命中时中/重击触发极密（基线 3 分钟 1553 段、27.7% 帧冻结），表现为攻击时全世界一卡一卡、船走两步停一下、炮/技能节拍被拉长。
2. **顿帧可反复重叠**：`_applyHitstop` 用 `Math.max` 覆盖、未阻止进行中再次触发；`_applyHitFeel` 的中/重击锁（0.2s/0.36s）与 50–110ms 顿帧组合在高攻速下仍能占走 25–30% 挂钟帧。代码注释本意「连续命中不叠成世界冻住」但在满构筑下未达到。
3. **次要——高频路径仍有逐次分配**：经验球、HUD 冲击形/精英标记、进化炮燃烧海面、sealife 回避体每帧/每次命中 new 对象；虽然 3 分钟逻辑 p99 仍 <1ms，但在低端机/更多命中时会造成 GC 抖动风险。
4. **环境侧（不改游戏代码）**：本机 WebGL 走 SwiftShader，单帧同步渲染 high≈0.6–0.8s、low≈0.6–0.8s（见 §3），无法代表真机 GPU 帧时间；这部分按任务要求如实标 BLOCKED，不混淆成游戏逻辑问题。

### 2.4 修复内容

1. **顿帧只冻结世界模拟（`js/game.js` 主循环）**
   - `const hitstopping = scene==='game' && hitstop>0 && !online`；顿帧期间仅跳过 `sea/director/道具/经验球/鱼群/状态/Boss/地形/事件/镜头跟随/尾迹` 等世界模拟，并继续推进：
     - `input.pollAlt`（原本就在顿帧前）
     - 玩家 `actions.update`（冲刺/蓄力/穿甲炮）、`ship.update`（输入→移动）
     - 全部武器 `update`（冷却、开火、弹道、命中；命中事件当帧进入事件循环并触发反馈/音效/HUD）
     - 主动大招冷却 `skill.cd/castT`
     - `fx/vfx/postfx/hud`（HUD 保持 0.6× 时间、镜头余震 0.35×，与原顿帧观感一致）
   - 鱼群/世界时间仍冻结，保留「一顿」的打击反馈；但玩家走位、开火节拍与输入响应不再被冻结。
2. **顿帧不重入 + 每秒预算（`js/game.js::_applyHitstop`）**
   - 进行中的顿帧期间忽略新触发，不延长/不重入；单次顿帧时长仍完全来自 `FEEL.hit`/`CONFIG.feedback.caps`（未改任何手感数值）。
   - 新增帧稳定预算 `HITSTOP_BUDGET_PER_SEC = 0.12`（1 秒窗口累计顿帧秒数 ≤0.12s）；超预算跳过，避免连续重击把世界反复冻住。正常单人（probe_normal，另一口径自然推进局）冻结占比 7.6% 不受预算影响，手感保留。
   - 重置点：构造函数/`_toMenu`/`startRun`/广告复活均重置预算与对象池。
3. **命中/击杀特效对象池与同屏上限**
   - 既有：`Vfx` 固定容量数组（parts 720/440/260 环写、rings 72、同帧击杀 >4 只降级轻量版）；`FxLayer` 同屏上限 9/6/3、hitSpark 同 id 封顶 2；HUD 飘字池 64 + 上限 24/12（低档 8/4），同一目标短窗合并；尾迹池 + 上限 400/180；炮子弹/火光/爆点池；鱼群 `_free` 池（≤2048）。
   - 本次补齐：`xpOrbs` 对象池（上限 140 + 池 128）；HUD `impacts`/`eliteMarks` 对象池（上限 8/6）；进化炮 `cannon.burning` 对象池 + 同屏上限 128（峰值 50–68）；`sealife` 每帧回避体数组/对象复用。
4. **回归用例**：`tools/regress/run.py::test_p21_17_perf`（1280×720，`--only perf`）：持续移动 + 普攻 + 32 敌人 + 冲刺/大招 + Boss 上涌/转阶段 + 进化慢动作，断言更新耗时、输入/顿帧响应、开火间隔、对象池上限、升级/暂停不卡死。

## 3. 帧时间门槛与 BLOCKED 说明

### 3.1 桌面 1280×720 / 60Hz：**BLOCKED**

- 本环境无 GPU（`/dev/dri` 不存在），Chrome 可用渲染器只有 `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)`；无抖音开发者工具真机与正式 AppID（仓库内为占位）。不能把软件渲染的绝对帧率冒充真机 60Hz 结论。
- 实测同机 WebGL 渲染单帧中位（`webgl_probe`，1280×720，完整构筑战斗态）：基线 high **806.6ms** / low **311.1ms**；修复后 high **792.0ms** / low **314.6ms**（修复未改渲染路径，差异为环境抖动）。
- 因而已达标口径（可复跑）：**逻辑 3 分钟固定步长** update p95 **0.5ms**、p99 **1.0ms**、max **7.5ms**，>16ms 长帧 **0**；无 >50ms 卡顿。**真机 GPU 下的整帧 p95≤20ms / p99≤33ms 需在真机或带 GPU 桌面浏览器补测，当前如实 BLOCKED**。

### 3.2 低端 30fps 档：**真机 BLOCKED；同机降级测试如下**

- 同机降级口径：1280×720 / `quality=low`（renderScale 0.62）/ 2D 海面兜底（绕开无 GPU 的 SwiftShader 着色器），seed `scan1`，脚本持续移动+32 敌+Boss+技能+进化，真实 rAF 跑 30s（`real_downgraded`）。该路径仍受 headless SwiftShader 软件合成器天花板限制：
  - 基线：rAF 帧间隔 p50 **50ms** / p95 **66.7ms** / p99 **83.3ms** / max **100ms**（>50ms 236 帧，>100ms 0 帧），实测 **18.1fps**；JS `update p50 0.3 / p95 1.0 / p99 2.4 / max 14.4ms`，`render p50 19.4 / p95 24.0 / p99 27.4 / max 40.1ms`；LongTask 440 次（max 87ms）；堆最高 24.4MB
  - 修复后：rAF 帧间隔 p50 **50ms** / p95 **66.7ms** / p99 **66.8ms** / max **100.1ms**（>50ms 236 帧，>100ms 1 帧），实测 **17.9fps**；JS `update p50 0.3 / p95 0.8 / p99 1.8 / max 15.7ms`，`render p50 20.2 / p95 22.9 / p99 25.9 / max 40.6ms`；LongTask 479 次（max 90ms）；堆最高 24.6MB
- 诚实结论：同机降级 JS 侧 `update p95≈0.9ms`、`render p95≈22–23ms`（应用侧合计 <33ms），但 headless 合成器让 rAF 间隔 p50=50ms/p95=66.7ms、实际仅约 18fps，**无法据此宣称「低端稳定 30fps」或「无 >100ms 停顿」已达标**；需真机/GPU 复测（同机 2D 兜底与 WebGL 软件渲染均受环境限制）。修复前后相对对比无回退（render/update 在噪声内），且逻辑 3 分钟与回归用例证明操作层流畅度问题已修。

## 4. 必须验收逐条对照

| 验收项 | 结果 | 证据/说明 |
|---|---|---|
| 同设备、同场景、同内容量前后数据可对比 | PASS | 同一脚本 `p21_17_perf.py --root <worktree>`，同一机器、1280×720、seed `scan1`、同构筑/同 36 敌/Boss/4 次进化；`data/baseline.json` vs `after.json`、`frame_time_compare.png`、`downgraded_realtime.png` |
| 用户反馈卡顿被复现并修复 | PASS | 复现：基线顿帧冻结 4136 帧/27.7%、1553 段、68.9s 累计冻结；顿帧中输入 4 帧 dx=0、开火 false。修复：冻结 13.3%、输入 1 帧 dx=0.102、开火 true、对局速度 72.2%→86.5%（§2.2） |
| 达到帧时间门槛（桌面 60Hz / 低端 30fps） | **BLOCKED（真机/GPU）** | 无 GPU/真机/AppID；逻辑帧耗时达标（p95 0.5ms/p99 1.0ms/max 7.5ms，无 >16ms）；WebGL/实时绝对门槛见 §3，不造假 |
| 不丢输入、不吞子弹 | PASS | 常态/顿帧中方向输入均第 1 帧产生位移；顿帧中炮冷却推进并当帧开火；`shipUpdates/cannonUpdates == frames` 断言通过；`regress` 0 失败 |
| 升级/暂停不卡死 | PASS | 回归断言双选面板可完成并关闭、暂停不推进世界；既有 `levelup`/环境回归全通过 |
| 不靠降分辨率/删关键 UI/牺牲弹幕敌人可读性 | PASS | 未改 renderScale/画质档规则、未删 UI、未减压弹幕/敌人上限或可读性；UI 快照 15/18 逐像素 0 差异，3 张 HUD 仅世界态更新（UI 布局不变） |
| 边界：不改操作方案/不新增按钮；打击反馈数值归 P21-08 | PASS | 未改 `input.js`/`actions.js`/`config.js`/`content.js`；`FEEL.hit`/`CONFIG.feedback` 未改动；仅改顿帧执行方式、帧稳定预算、对象池/回归/证据 |
| 文件所有权：不改卡池/抽卡/进化表/契约/船体改造 | PASS | `git diff --name-only` 仅 `js/game.js`（主循环/池）、`js/hud.js`（池）、`js/cannon.js`（池）、`js/sealife.js`（缓冲）、`tools/regress/run.py`、`tools/perf/*`、`tools/ui_snapshots/baseline/hud_*.png`、`docs/**` |

## 5. 改动文件

| 文件 | 改动 | 说明 |
|---|---|---|
| `js/game.js` | 主循环顿帧重构；`_applyHitstop` 不重入+预算；`xpOrbs` 池 | 核心修复 |
| `js/hud.js` | `impacts`/`eliteMarks` 对象池 | 命中反馈高频池化（不改绘制/上限） |
| `js/cannon.js` | `burning` 对象池 + 上限 128 | 进化炮命中持续特效池化 |
| `js/sealife.js` | 回避体缓冲复用 | 消除每帧数组/对象分配 |
| `tools/regress/run.py` | 新增 `test_p21_17_perf` + `--only perf` | 任务要求的性能回归用例 |
| `tools/perf/p21_17_perf.py` | 新增性能剖析/降级实时/WebGL 冒烟/CPU 火焰图/录屏工具 | 可对任意 worktree 复跑 |
| `tools/perf/p21_17_chart.py` | 新增前后帧时间图生成（PIL，中文可读） | 生成 `frame_time_compare.png` / `downgraded_realtime.png` |
| `tools/ui_snapshots/baseline/hud_*.png` | 重定 3 张 HUD 基线 | 仅 90 帧脚本世界态随修复变化；其余 15 张 0 差异 |
| `docs/review/p21/17/**` | 数据/图/火焰图/录屏证据 | 见 §6 |
| `docs/handoff/REPORT_P21-17.md` | 本报告 | — |

## 6. 证据与复跑命令

证据目录 `docs/review/p21/17/`：
- `data/baseline.json`（基线 worktree `p20-rc2` 同脚本数据）、`data/after.json`（修复后数据）
- `frame_time_compare.png`（3 分钟逻辑帧耗时/顿帧冻结占比/关键指标前后图）
- `downgraded_realtime.png`（同机降级实时 rAF 帧间隔与 update/render 前后图）
- `profile/cpuprofile.json`、`profile/flamegraph.svg`、`profile/flamegraph.html`、`profile/summary.txt`（Chrome CPU Profile；6s 降级实时：`drawImage 46.2%`、`(program) 24.8%`、`(idle) 10.6%`、`render game.js 0.7%`、`(garbage collector) 0.6%`，说明软件渲染下瓶颈在原生合成/绘制，不是游戏 JS 逻辑）
- `录屏_降级实时_after.mp4`（/`.webm`）：1280×720 low 档 + 2D 兜底，10 秒连续移动/普攻/密集鱼群/Boss 弹幕/技能

复跑命令：
```bash
# 基线（worktree 停在 p20-rc2）
git worktree add ../ocean-baseline p20-rc2   # 或任意 p20-rc2 检出目录
python3 tools/perf/p21_17_perf.py --root ../ocean-baseline --label baseline \
  --out docs/review/p21/17/data/baseline.json --real-seconds 30

# 修复后（本分支）
python3 tools/perf/p21_17_perf.py --root . --label after \
  --out docs/review/p21/17/data/after.json --real-seconds 30 \
  --profile-out docs/review/p21/17/profile \
  --video-out docs/review/p21/17/录屏_降级实时_after.webm

# 前后帧时间图
python3 tools/perf/p21_17_chart.py \
  --before docs/review/p21/17/data/baseline.json \
  --after docs/review/p21/17/data/after.json \
  --outdir docs/review/p21/17

# 新增性能回归（可单跑）
python3 tools/regress/run.py --only perf
```

## 7. 门禁与回归输出

- `node tools/build-gate.mjs --skip-sim` → `BUILD GATE: PASS`（语法解析 121 文件通过；模块图 121 文件 / 346 条 import 缺失 0）
- `node tools/check_text_values.mjs` → `文案数值检查：33 项，失败 0 项`
- `npm test`（build-gate + text + assets:check + fonts + p20-guards + pack + snapshots + snapshots:self）→ PASS（`npm test` exit 0：BUILD GATE PASS · 文案 33/0 · ATLAS/FONT/P20 GUARDS/PACK 3.90MB PASS · 快照 18/18 PASS · 快照自检 PASS）
- `python3 tools/regress/run.py --quick` → `通过 539 项，失败 0 项`
- `python3 tools/regress/run.py`（完整）→ `通过 668 项，失败 0 项`
- `tools/ui_snapshots`：18/18 PASS；HUD 3 张基线更新后 0 差异，其余 15 张 0 差异（见碰共享文件说明）
- 证据 JSON 关键字段（修复后逻辑 3 分钟）：`frames=12489`、`gameTime=180`、`frameMs={p50:0.2,p95:0.5,p99:1.0,max:7.5}`、`hitstop.ratio=0.133`、`inputLatency.hitstop.frames=1`、`inputLatency.hitstop.fired=true`、`boss.moves={volley:17,anchor:16,broadside:1}`、`evolve=[lightning@28s,frost@62s,whirlpool@96s,broadside@134s]`
