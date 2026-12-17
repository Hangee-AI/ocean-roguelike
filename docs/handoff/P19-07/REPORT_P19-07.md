# REPORT P19-07 · 五海域 BOSS 入场 / 二阶段转场 / 击杀高潮

- 日期：2026-12-18
- 分支：`deliver/P19-07`
- 基线：`p18/integration4` @ `ed41ebe`（无更新的 `p19/integration`）
- 范围：5 个海域 BOSS × 3 段（入场 / 二阶段转场 / 击杀高潮）的可感知演出；不改伤害、预警时长、招式池数值、掉落、计分与 3 分钟节奏。
- 证据目录：`docs/handoff/P19-07/evidence/`；探针：`docs/handoff/P19-07/artifacts/probe_p19_07.py`。

## 1. 结论

- **5/5 BOSS × 3/3 段全部落地**：每段都有独立镜头（shake/punch/kick）、专属音效（15 个 `bossRise_* / bossPhase_* / bossKill_*` 音色）、舞台变化（地形/叠层）与 HUD 信息，不是只加一行字。
- **演出不抢预警**：5/5 BOSS 二阶段后的首个高危招前摇都实际读出为解锁新招（`tideMove`），前摇期间 HUD 演出已结束/主动让位，红虚线+斜纹扇区完整可读（`evidence/telegraph/` 5 张实机图）。
- **可降级**：`reduceFx`（低特效）与 `reduceShake`（降低镜头震动）各 15/15 段实测；`reduceShake` 镜头峰值 0/0/0，`reduceFx` 镜头约 25–35%、舞台叠层数 11→5 / 20→9 / 24→10，规则信号与预警保留。
- **遮输入实测 0ms（15/15 段）**：五海域 BOSS 演出全部非模态；真实指针按下当帧即接管摇杆，`input.enabled` 始终为 true。
- **击杀高潮不挡撤离倒计时**：撤离开始后击杀不触发 hitstop/slowmo，倒计时 1 秒实测走满 1.000s；击杀卡改为下移紧凑版，顶部「撤离 N」完整可见（`evidence/evac/` 5 张图）。
- **二阶段有规则层信号**：事件 `bossRage.ruleSignal` 携带 `movePoolSwitch`（旧招式池→新池、解锁新招名/提示）；HUD 转场面板写明「二阶段 · 招式池切换：解锁【…】」，血条副标常驻「二阶段 · 新招【…】」。

## 2. 改动文件

| 文件 | 改动要点 |
|---|---|
| `js/bossshows.js`（新建） | 5 海域 × 3 段演出规格（镜头/音效/舞台标签）、降级倍率、舞台叠层生成/更新/绘制、演出观测日志 `_bossShowLog` |
| `js/biomeBoss.js` | 仅补事件信息：`bossRise` 带 `phase/epithet/cue/color`；`bossRage` 带 `phase:2`、`ruleSignal`（`movePoolSwitch`、from/to/added/newMove/newMoveName/newMoveTip/text）、`newMove/newMoveName/stageText`；`bossKill` 带 `killName/killLine`。未改任何数值/判定/时序/招式循环 |
| `js/game.js` | `_bossEntrance` / `_bossPhase` / `_bossKillClimax` 三段接线；镜头/音效/舞台降级；`bossRise/Rage/Kill` 专属音效映射；`pendingShake` 低特效/降震收敛；`renderBossStageFx` 世界层叠层；`hudExtra.boss` 增加 `phase/tideMove/tideMoveName`；撤离期间击杀跳过 hitstop/slowmo、紧凑 HUD |
| `js/hud.js` | BOSS 演出 0.75s 二阶段转场（入场/副标题/规则面板提前到位）；规则面板 + 舞台小字；`telegraph` 时主动让位；五海域 BOSS 演出点击跳过但不吞输入；血条副标常驻新招名；击杀高潮卡按 BOSS 独立文案/配色，撤离时下移不压倒计时；`reduceFx` 降气泡/虚影/压场、`reduceShake` 关标题抖动 |
| `js/audio.js` | 新增 15 个 BOSS 三段专属音色（5 海域 × 入场/转场/击杀），不同根音/波形/噪声频段/走向；低端机自动少一层 |
| `js/camera.js` | 支持负向 `punch` 的上下限与衰减（击杀高潮拉远镜头）；正向开火行为不变 |
| `docs/handoff/P19-07/**` | 探针脚本、验收 JSON、90 张 1440/390 截图、30 张降级图、5 张预警图、5 张撤离击杀图、门禁原始日志 |

未改：`js/config.js`、`js/content.js`（数值/招式表）、`js/levelup.js`、`js/pixelfx/**`；未改任何 3 分钟节奏/BOSS 血量/伤害/命中判定。

## 3. 五 Boss × 三段演出表

| 海域 BOSS | 入场（2.0s，非阻塞；慢动作 0.22s，可降级） | 二阶段转场（0.75s 信息层 + 舞台/镜头；无慢动作） | 击杀高潮（0.75s 紧凑卡；常规慢动作/顿帧保留） |
|---|---|---|---|
| 珊瑚礁母 `reef` | 音效 `bossRise_reef`；震 12 / 推近 0.055 / 后坐 2.4；珊瑚礁柱从水底立起（0→1 柱）+ 珊瑚枝舞台环；文案「珊瑚礁柱从水底立起 · 环礁封口」 | 音效 `bossPhase_reef`；震 9 / 推近 0.040 / 后坐 1.8；新礁柱再立（1→2）+ 舞台环；规则：解锁【三向礁刺】· 三向扇区留两道缝 | 音效 `bossKill_reef`；震 15 / 拉远 -0.045 / 后坐 2.4；礁母碎成珊瑚沙舞台环 + 躯体沉没；击杀标题「礁母碎成珊瑚沙 · 环礁重新让开了路」 |
| 冰海巨鲸 `ice` | `bossRise_ice`；震 16 / 推近 0.060 / 后坐 3.0 + 1.8s 余震；浮冰群聚（0→3）+ 冰棱舞台环；文案「冰面震颤 · 浮冰群聚成掩体」 | `bossPhase_ice`；震 12 / 推近 0.046 / 后坐 2.2；新浮冰裂出（3→4）+ 冰棱环；规则：解锁【冰川奔涌】· 横切冲锋再绕开落点 | `bossKill_ice`；震 18 / 拉远 -0.050 / 后坐 3.0；冰晶碎裂/霜环 + 躯体沉没；「它沉回冰下 · 这条海峡终于肯放船过去」 |
| 焚村海妖 `village` | `bossRise_village`；震 10 / 推近 0.048 / 后坐 2.0；最近 2 间渔屋被余波点燃（0→2）+ 火焰舞台环；文案「渔屋被余波点燃 · 灰烬升空」 | `bossPhase_village`；震 8 / 推近 0.036 / 后坐 1.6；再点燃 2 间渔屋（2→4）+ 火星环；规则：解锁【十字火墙】· 退到斜角安全象限 | `bossKill_village`；震 12 / 拉远 -0.040 / 后坐 2.0；灰烬舞台环 + 躯体沉没；「她沉回灰里 · 渔村这一夜的火烧到头了」 |
| 沉船缝合怪 `graveyard` | `bossRise_graveyard`；震 14 / 推近 0.055 / 后坐 2.8；残骸木板/铁链舞台环 + 残骸木板松脱；文案「铁链绷紧 · 残骸木板松脱」 | `bossPhase_graveyard`；震 10 / 推近 0.042 / 后坐 2.2；2 块残骸被拖离原位（wreckMoves 0→2）+ 铁链/木板舞台环；规则：解锁【五线齐射】· 借残骸挡弹或找射缝 | `bossKill_graveyard`；震 16 / 拉远 -0.046 / 后坐 2.6；铁链/木板散落舞台环 + 躯体沉没；「缝合散开 · 墓场这一回真的沉了底」 |
| 裂谷之喉 `trench` | `bossRise_trench`；震 13 / 推近 0.060 / 后坐 3.4；额外 1.8s 吸力压迫 + 沟缘压力环；文案「裂谷吸力加重 · 沟缘落石」 | `bossPhase_trench`；震 11 / 推近 0.046 / 后坐 2.6；沟缘塌下 2 块岩体（rocksAdded 0→2）+ 内收/落石舞台环；规则：解锁【狂潮吸噬】· 贴喉口或远离沟缘 | `bossKill_trench`；震 17 / 拉远 -0.050 / 后坐 3.2；咽喉合上内收环 + 躯体沉没；「咽喉合上 · 你从裂谷的呼吸里挣了出来」 |

规则层信号实测（`p19-07-results.json` → `segments[phase].events`）：

| BOSS | `ruleSignal.kind` | 解锁新招 | 下一前摇实际出招 |
|---|---|---|---|
| 珊瑚礁母 | `movePoolSwitch` | 三向礁刺 `triple` | `triple`（1.0s 前摇） |
| 冰海巨鲸 | `movePoolSwitch` | 冰川奔涌 `glacierSurge` | `glacierSurge`（1.0s 前摇） |
| 焚村海妖 | `movePoolSwitch` | 十字火墙 `pyreCross` | `pyreCross`（1.0s 前摇） |
| 沉船缝合怪 | `movePoolSwitch` | 五线齐射 `broadside` | `broadside`（1.0s 前摇） |
| 裂谷之喉 | `movePoolSwitch` | 狂潮吸噬 `maelstrom` | `maelstrom`（1.0s 前摇） |

## 4. 验收对照

### 4.1 5×3 三段截图（1440×900 与 390×844 各 3 张）

- `evidence/shots_1440/`：45 张（5 BOSS × 3 段 × 3 张，1440×900 JPEG）
- `evidence/shots_390/`：45 张（5 BOSS × 3 段 × 3 张，390×844 JPEG）
- 文件名：`P19-07_<biome>_<entrance|phase|kill>_<1|2|3>_<1440|390>.jpg`
- 探针逐张校验尺寸与存在性：缺失 0 / 尺寸错误 0；`console/page/http` 错误 0（`p19-07-results.json.errors=[]`）。
- 另有：`evidence/degraded/` 30 张（低特效/reduce-motion 各 15 段中段图）、`evidence/telegraph/` 5 张（二阶段新招前摇）、`evidence/evac/` 5 张（撤离中击杀）。

### 4.2 每段遮输入实测（960×540，真实 PointerEvent 按下 → 看摇杆通道是否当帧接管）

- 方法：每帧发起一次全新触摸按下+拖动，记录 `input.channels[0].active` 首次为真的时间；并核对 `hud.bossIntro.blocking=false`。
- 结果：**15/15 段 `blockMs = 0`**（`firstActiveMs = 0`），`inputEnabled = true`，`overlayBlocking = false`。
- 说明：玩家视觉演出入口 2.0s / 转场 0.75s / 击杀 0.75s；入口沿用 P18 的 2.0s 展示时长，但**不拦截/不吞输入**（点击可跳过，且同一次触摸仍落到摇杆/按钮），转场与击杀信息层均 ≤0.8s。全程无 `input.enabled=false`、无暂停、无模态锁。

### 4.3 演出不许抢预警

- 二阶段转场结束后走上真实 `_beginTelegraph` 流程；5/5 BOSS 首个前摇招均为解锁新招，`telegraphDur=1.0s`（≥0.8s 可读窗口）。
- 进入 `telegraph` 时 `hud.bossIntro = null`、`_bossShowState = null`（5/5）；HUD `_renderBossIntro` 另加 `extra.boss.state === 'telegraph'` 主动让位保护。
- 实机图：`evidence/telegraph/P19-07_<biome>_phase_telegraph_1440.jpg`（5 张），红虚线/斜纹扇区完整可见，血条副标同时显示「二阶段 · 新招【…】」。

### 4.4 低特效（`reduceFx`）与减少动效/镜头震动（`reduceShake`）各 15 段

| 降级项 | 镜头峰值（震/推拉/后坐） | 舞台叠层数（入场/转场/击杀） | 规则信号/预警 | 结果 |
|---|---|---|---|---|
| 默认 | 震 10–18 / 推近 0.046–0.08 / 后坐 2.0–4.0 | 11 / 20 / 24 | 完整 | — |
| `reduceFx` 低特效（15/15 段） | 约默认 25–35%（如 reef 震 3.0 / 推 0.0138 / 后坐 0.6；phase 4.43；kill 4.43） | **5 / 9 / 10**（×0.35 粒子、低特效 HUD 气泡 22→6、虚影/压场减淡、标题抖动 0.35） | `ruleSignal` 与 HUD 规则面板保留；预警扇区不受影响 | PASS 15/15 |
| `reduceShake` 降低镜头震动（15/15 段） | **0 / 0 / 0**（5/5 BOSS × 3 段全部归零） | 保留舞台形体与规则信息（粒子不砍，仅镜头不动、标题不抖） | `ruleSignal` 与预警保留 | PASS 15/15 |

原始逐段数据：`evidence/p19-07-results.json` → `degrade`（30 条）；降级截图：`evidence/degraded/`（30 张）。

### 4.5 击杀高潮与撤离倒计时

- 撤离开始（`director.time >= 170`）后击杀：`_bossKillClimax` 跳过 `_applyHitstop` 与 `slowmo`；HUD 击杀卡以 `evacCompact=true` 下移到 `0.64h` 紧凑显示，不压顶部 `撤离 N` 面板。
- 5/5 实测：`afterKill.evacuating=true`、`slowmo=0`、`hitstop=0`、`killCue.evacuating=true`；击杀后继续 1 秒，`timeDelta=1.000s`，`evacuating=true`，倒计时 remain 正常递减（8.91s）。
- 实机图：`evidence/evac/P19-07_<biome>_evac_kill_960x540.jpg`（5 张，顶部撤离倒计时完整可见）。

### 4.6 门禁

| 命令 | 结果 | 原始输出 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（语法 109 文件 / 模块图 109 文件 / 279 条本地 import 缺失 0；模拟器 SKIPPED，无 douyinide） | `evidence/gates/build-gate.txt` |
| `npm run check:text` | PASS 33 项 / 失败 0 | `evidence/gates/check-text.txt` |
| `npm run check:pack` | PASS 267 文件 3.56 MB（上限 4.00 MB） | `evidence/gates/check-pack.txt` |
| `python3 tools/p18_gate.py` | PASS 22 / FAIL 0 / BLOCKED 0 | `evidence/gates/p18-gate.txt` |
| `taskset -c 0,1 python3 tools/regress/run.py` | PASS 650 项 / 失败 0（EXIT=0） | `evidence/gates/regress-full.txt` |
| `python3 docs/handoff/P19-07/artifacts/probe_p19_07.py --out docs/handoff/P19-07/evidence` | PASS（30 段 / 90 主截图 / 0 错误 / 15 遮输入 0ms / 5 预警 / 5 撤离 / 30 降级） | `evidence/p19-07-results.json` |

### 4.7 复跑

```bash
node tools/build-gate.mjs --skip-sim
npm run check:text
npm run check:pack
python3 tools/p18_gate.py
taskset -c 0,1 python3 tools/regress/run.py
python3 docs/handoff/P19-07/artifacts/probe_p19_07.py --out docs/handoff/P19-07/evidence
```

## 5. 残余 / 说明

- 模拟器重编译/真机：当前环境无 `douyinide` / AppID，`build-gate --skip-sim` 如实标注模拟器未验证。
- 探针为隔离演出镜头/音效观测，在测试夹具内关闭了玩家自动舷炮开火与开局外事件（不改产品代码、不改数值）；BOSS 触发、二阶段 `_enrage`、击杀、前摇出招均走真实 `update`/事件路径。
- 入口视觉展示沿用 P18 五海域 2.0s 时长（与 `riseTime` 对齐），但输入不拦截；若后续要求「视觉遮挡」也 ≤0.8s，可只缩短 HUD 展示时长而不影响舞台/镜头。
- 镜头拉远依赖 `camera.punch` 对负向脉冲的衰减修复；正向后坐/推近与既有开火反馈行为一致。
