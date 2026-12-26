# 怒潮孤帆 · P27.2 返修交付

> 分支：`deliver/P27`（基线 `de42b86`，本轮提交见文末）  
> 试玩入口：`https://hangee-ai.github.io/ocean-roguelike/`（全解锁档 `?p27=all`）  
> 结论：**P27.2 未通过，P27 仍不通过，不进入 P28，不宣布可发售。** 阻塞项见 P27.2-04 / 05 / 06，以及 3 种纯新流派中的第 3 种未完全达成。

## 0. 规则确认（用户本轮）

- 局内允许弹窗/浮层；**未开游戏的外界面一律不弹窗、整页切换**。
- 外界面复核：`home / chart / dock / prep / codex / journal / settings / daily / lobby / help / modes` 均为整页切换；无原生 `alert/confirm/prompt`；唯一浮层是底部提示条 `drawToast`（不遮挡、不阻断操作），本轮未改 P26 页面结构。
- 改动前已确认 `p27game.js / p27core.js / p26ui.js` 无任何屏幕震动/相机抖动代码；设置页写明“攻击抖动屏幕：已关闭（永久）”。

## 1. 一项一行状态

| 任务 | 状态 | 说明 |
|---|---|---|
| P27.2-01 真实键鼠平衡通关 | **已完成（记录满足）/ 存疑点见 §4** | 镜潮海 3 局：3 胜、2 局进 Boss 二阶段并击杀；熔潮海沟 3 局：3 胜、1 局进 Boss 二阶段并击杀；每图 1 条 3 分钟不剪实时录屏（640×360 采集升采样 1280×720，如实披露） |
| P27.2-02 全量内容逐项验收 | **已完成（54 项内容 + 4 精英 + 蒸汽柱 = 59/59 实机探针）** | 逐项表/时间码/截图见 §3；8 武器、12 进化、6 被动、8 遗物、4 契约、4 事件链×3 幕、6 异象、6 词缀全部实机触发；3 种流派：2 种纯新武器进化 + 1 种混搭（未完全达成） |
| P27.2-03 最后一公里美术实物 | **已完成** | 蒸汽柱 PNG 接入 + 预警/喷发实机图；4 精英 960×540 战斗截图；3 把新武器各 9 帧时序帧；27 张 P27 PNG 实物清单；武器/遗物图标仍为 Canvas 手绘矢量（非成品 PNG，见 §4） |
| P27.2-04 音效真人小音量试听 | **BLOCKED** | 当前环境无真人耳机/外放试听条件，未用 `check:audio` 冒充 |
| P27.2-05 平台与外部验证 | **BLOCKED** | 真机 / 正式 AppID / 抖音 IDE / 真实外部玩家均拿不到；前置清单见 §5 |
| P27.2-06 最终门禁 | **未完成** | 等待 04/05 解锁 + 用户本人试玩确认 |

## 2. P27.2-01 真实键鼠试玩

输入脚本 `/tmp/p27_real.py`：640×360、游戏内合法低画质 + 减少动效（约 20–31fps ≈ 1× 时间流速）；真实 `keyboard` 方向键/Space、真实 `mouse` 点选升级卡与契约拒绝；不步进、不锁血、不改伤害、不脚本瞄准、不固定种子（种子由游戏生成）；全部使用 `?p27=all` 全解锁档。

| 局 | 区域 | 结果 | 用时 | 终局船体 | Boss | 构筑 / 关键进化 | 证据 |
|---|---|---|---|---|---|---|---|
| mirror_1 | 镜潮海 | 胜 | 180.0s | 82/116 | 二阶段 154.8s，击杀 158.8s | 镜光炮5 + 镜面谐振 + 倒映刃4 → 镜海双映 | `evidence/p272/mirror_1.json`、`mirror_1_1280x720.mp4`、`shots/p272/mirror_1_boss_p2/boss_kill/result.png` |
| mirror_2 | 镜潮海 | 胜（撑满航程） | 180.0s | 37/116 | 未击杀（Boss 离场） | 镜光炮5 + 倒映刃5 + 镜面谐振 → 镜海双映 | `mirror_2.json`、`mirror_2_result.png` |
| mirror_3 | 镜潮海 | 胜 | 180.0s | 87/116 | 二阶段 157.7s，击杀 163.0s | 镜光炮5 + 倒映刃5 + 折光矛2 → 镜海双映 | `mirror_3.json`、`mirror_3_boss_p2/boss_kill/result.png` |
| ember_1 | 熔潮海沟 | 胜 | 180.0s | 97/116 | 二阶段 150.3s，击杀 154.4s | 熔流炮5 + 蓄热膛 + 油囊炮5 + 蒸云铃2 → 熔海裂谷 | `ember_1.json`、`ember_1_1280x720.mp4`、`shots/p272/ember_1_boss_p2/boss_kill/result.png` |
| ember_2 | 熔潮海沟 | 胜（撑满航程） | 180.0s | 95/116 | 未击杀（Boss 离场） | 熔流炮5 + 油囊炮5 + 蒸云铃3 → 熔海裂谷 | `ember_2.json`、`ember_2_result.png` |
| ember_3 | 熔潮海沟 | 胜（撑满航程） | 180.0s | 24/116 | 未击杀（Boss 离场） | 熔流炮5 + 引潮钩/刻潮弩/藤壶敷甲 → 归墟涡眼（旧武器进化，混搭） | `ember_3.json`、`ember_3_result.png` |
| （加测）mirror_4_alt | 镜潮海 | 负 | 119.7s | -2/116 | 未出现 | 定向折光/双镜失败局，仅证明非脚本化构筑会阵亡 | `mirror_4_alt.json` |
| （加测）mirror_5_alt | 镜潮海 | 胜（撑满航程） | 180.0s | 54/116 | 未击杀 | 镜光炮5 + 倒映刃5 + 折光矛2 → 镜海双映 | `mirror_5_alt.json` |

正式记录：镜潮海 3 局（3 胜 / 2 局打完 Boss 二阶段），熔潮海沟 3 局（3 胜 / 1 局打完 Boss 二阶段）。

**录屏（不剪实时）**
- `docs/P27/evidence/p272/mirror_1_1280x720.mp4`：1280×720、H.264、30fps、189.167s、36.8 MB（镜潮海第 1 局整局）。
- `docs/P27/evidence/p272/ember_1_1280x720.mp4`：1280×720、H.264、30fps、189.434s、49 MB（熔潮海沟第 1 局整局）。
- **如实披露**：本机 2 核无 GPU，原生 720p 全画质仅 3–6fps（时间流速 0.3×）；录屏是 CDP `Page.startScreencast` 在 640×360 低画质+减少动效下逐帧采集（约 25fps），再用 ffmpeg 等比升采样到 1280×720，不是原生 720p 渲染。若验收要求原生 960×540 以上实时录屏，本机无法产出，需换有 GPU 的机器。

**平衡修改（P27.2-01，全部只改数值/机制）**

| 项 | 修改前 | 修改后 | 理由 |
|---|---|---|---|
| 镜潮母 hp / telegraph / enrageTelegraph / recover / damage | 340 / 1.15 / 1.00 / 1.9 / 9 | 300 / 1.25 / 1.10 / 2.6 / 7 | 给近身输出窗口，降低秒沉 |
| 镜潮母 cycles / enrageCycles | 3 / 2 | 5 / 3 | 玩家远距离出生时能赶到力竭窗口 |
| 镜潮母 exhaustedDps / exhaustedRadius | 缺失（力竭期 0 伤害） | 72 / 280 | 修复 Boss 力竭期完全无法输出的根因 |
| 熔心鲸 hp / telegraph / enrageTelegraph / recover / damage | 360 / 1.20 / 1.05 / 2.0 / 10 | 300 / 1.30 / 1.15 / 2.6 / 8 | 同上 |
| 熔心鲸 cycles / enrageCycles / exhausted | 3 / 2 / 缺失 | 5 / 3 / 72, 280 | 同上 |
| P27 开局船体 | maxHp | maxHp×1.15 并回满 | 提升容错 |
| 承伤 / 无敌帧 | ×1.0 / 0.45s | ×0.85 / 0.65s | 提升容错 |
| 击杀回复 | 无 | 每 12 杀回 8% maxHp，精英回 14% | 长局续航 |
| P27 武器伤害 | ×1.0 | ×1.15 | 缩短战斗时长 |
| 熔潮喷口 | warn 1.2s、idle 7–9s、二阶段加热 1.7s、伤 11 / 油爆 10 | warn 1.6s、idle 9.5–11.7s、加热 1.35s、伤 7 / 油爆 6 | 降环境秒伤 |
| 镜潮母弹幕 / 潮涌 / 危险区 | 0.72s / 伤7 / 2.8s / 5 个 | 0.85s / 伤6 / 3.2s / 4 个 | 降弹幕密度 |
| 熔心鲸技能 / 喷口预警伤害 | 4.2s / 伤10 | 5.0s / 伤7 | 降技能压力 |

## 3. P27.2-02 / 03 逐项证据

**逐项机制探针**：`docs/P27/evidence/p272/probe_content.json` + `probe_retest.json`，真实 `preview.html` 页面 rAF 实机运行，960×540，逐项截图在 `docs/P27/shots/p272/probe/`（73 张）。探针仅用 `__P27` 调试入口指定武器/遗物/异象/词缀/精英/事件链并临时锁船体血量做机制验证；平衡与通关以第 2 节真实试玩为准。

| 类别 | 数量 | 结果 | 证据目录 / 代表截图 |
|---|---|---|---|
| 新武器 | 8/8（镜光炮、倒映刃、折光矛、双镜匣、熔流炮、油囊炮、蒸云铃、烬星灯） | 全部实机触发弹体/区/伤害 | `probe/weapon_{mirror,ember}_*.png` |
| 新进化 | 12/12（8 新武器进化 + 4 支线进化） | evolve 返回成功且 `p27Evolved` 记录一致 | `probe/evo_*.png` |
| 新被动 | 6/6 | 全部领取生效 | `probe/passive_*.png` |
| 新遗物 | 8/8 | `_useItem` 后进入 `p27Relics` 且无异常 | `probe/relic_*.png` |
| 新契约 | 4/4 | accept 后 `accepted`/`contractSeen` 落盘，试玩中真实鼠标拒绝 5 类契约 | `probe/contract_*.png`、`mirror_1.json` |
| 事件链 | 4/4（每条 3 幕走完） | mirrorFleet / mirrorLamp / forgeWreck / whaleMarket 三幕后 `st.chains` 记录 | `probe/chain_*.png` |
| 异象 | 6/6 | 双镜/镜雨/低月/油潮/烬雨/蒸汽墙均出现对应区与计数 | `probe/anomaly_*.png` |
| 词缀 | 6/6 | 护盾/反射/分裂/延迟爆/点燃/狂暴逐项验证 | `probe/affix_*.png` |
| 4 精英 | 4/4 | 镜潮祭司、倒影猎手、熔炉蟹、熔炉守卫 960×540 实机战斗图 | `probe/elite_*.png` |
| 蒸汽柱 | 1/1 | PNG 已注册进 `P27_PNG` 并运行时加载 256×384 | `shots/p272/steam_pillar_ember.png`、`steam_pillar_ember_erupt.png` |

- 初次探针 51/59，8 项 FAIL 均为取样时机问题（回旋刃/光矛 2.3s 后才采已消散、雨异常 fallWarn 1.05s 已转 shard/fire、敌鱼 `frozenT=0.95` 未初始化词缀、`probeKill` 区无处理器）；复测脚本修正取样后 8/8 通过，**未改产品逻辑**。
- **3 种流派通关**：① 镜潮海·镜海双映（镜光炮+镜面谐振+倒映刃，mirror_1/3/5）；② 熔潮海沟·熔海裂谷（熔流炮+蓄热膛+油囊炮，ember_1/2）；③ 熔潮海沟·熔流炮+归墟涡眼（ember_3，混搭旧武器进化）。严格意义“第 3 种纯新武器进化流派”**未完成**（定向折光矛/双镜匣两局未能拿到进化，1 负 1 沿用镜海双映）。

**武器时序帧（P27.2-03）**
- `docs/P27/evidence/p272/weapon_sequences.json`：镜光炮、熔流炮、蒸云铃各 9 帧，960×540，间隔约 110ms，覆盖出弹/命中/击杀；原帧在 `shots/p272/seq_<weapon>/f0..f8.png`，九宫格速览 `shots/p272/seq_<weapon>_sheet.png`。

**美术资产清单（P27.2-03）**
- `docs/P27/evidence/p272/art_inventory_p272.json`：`assets/art/p27/` 共 27 张 RGBA PNG，合计 3.13 MB（2 Boss、2 精英、10 敌鱼、3 环境物件含 `env_steam.png`、6 船图、4 其它），无占位、无水印。
- 新增 `assets/art/p27/env/env_steam.png`（256×384 RGBA，92,755 bytes）：image_gen 透明底青灰水墨蒸汽柱，裁透明边后入库；仅在喷口预警/喷发局部绘制，不铺全屏雾。
- 已知：新武器/遗物图标仍由 `p27art.js` Canvas 手绘矢量生成（未换成品 PNG），是否算“Canvas 应急线条”需用户/验收裁定。

## 4. 已知问题（未关闭，如实列出）

1. **Boss 漏战**：Boss 固定在 140s 地图中心上涌，远距离走位（mirror_2、ember_2、ember_3）可在 Boss 5 个力竭周期内赶不到，Boss 离场后按撑满 180s 判胜；出现“满载归港但未斩 Boss”。建议下轮把 Boss 出生点改为玩家朝向 400–500px 或延长力竭周期。
2. **结算统计未计 P27 进化**：`js/game.js` 的 `_evolvedCount/_evolveNames` 只统计旧 `EVO_STATES`，P27 进化（`p.p27Evolved`）不进 `evoNames`，导致结算“本局构筑”不显示 P27 进化名、`nextTip` 仍提示“1:20 前完成进化”。本轮未改 `js/game.js` 核心逻辑。
3. **结算文案**：已在 `p26ui.js` 渲染层修正——胜利且斩 Boss 显示“击退终局海兽「XXX」，这一片海重新亮起，满载归港”；胜利未斩 Boss 显示“XX航程撑到潮汐退去，满载归港”。`mirror_3_result.png` 可见修正后效果；`mirror_1/2`、`ember_1` 截图是修正前采集，仍显示旧的“被风暴吞没”。
4. **录屏非原生 720p**（见第 2 节）。
5. 外界面底部 `drawToast` 提示条未改成页内静态提示（不弹窗、不阻断）。
6. 全解锁档 `?p27=all`：所有真实试玩均用该档，按任务单允许但必须写明。
7. 结算“航行小结”对未斩 Boss 胜利仍用旧叙事句，已由第 3 条替换为区域航程文案。

## 5. P27.2-04 / 05 / 06 阻塞与解锁前置

- **P27.2-04 BLOCKED**：需要真人用耳机 + 外放各听一遍 3 把新武器与 2 个 Boss 的命中/击杀/技能声，记录是否刺耳/嗡鸣/压过战斗，并给响度/频谱数据。`check:audio` 仅静态 PASS（88 cue / 62 引用 / 7 家族），不能代替真人试听。
- **P27.2-05 BLOCKED**，待用户提供：
  1. 真机（Android/iOS 手机）与可远程调试环境；
  2. 抖音小游戏正式 AppID 及开发者权限；
  3. 本机可运行抖音开发者工具（抖音 IDE）的环境；
  4. 至少 2 名真实外部玩家进行盲测与反馈回收。
- **P27.2-06 未完成**：需 P27.2-04、P27.2-05 通过，并由用户本人试玩确认后，才能关闭 P27；当前不得宣称 P27 通过/可发售。

## 6. 门禁与交付

- `node tools/build-gate.mjs --skip-sim`：PASS（133 文件语法/模块图 0 缺失）
- `npm run release:check:ci`：PASS（5 项；模拟器重编译与 console 扫描跳过）
- `npm run check:pack`：PASS（主包 227 文件 3.99 MB，余量 6,281 B；分包 18.48 MB）
- `npm run check:audio`：PASS（静态）
- 分支提交：`deliver/P27` @ `f48f7ea`（基线 `de42b86`）
- 部署提交：`gh-pages` @ `57c60bd`（基线 `f3b0e9f`）
- 线上 verify-live：`p27data.js`（含 exhaustedRadius ×2）、`p27core.js`（p27Env_steam）、`p27game.js`（P27.2-01 平衡块）、`p26ui.js`（击退终局海兽文案）、`assets/art/p27/env/env_steam.png`（PNG 256×384，HTTP 200）、`preview.html` 全部 6/6 在线核对通过；首次线上冒烟曾遇 GitHub Pages 偶发 2 个 js 503，重试后 0 个 ≥400 响应、0 pageerror。
- 试玩入口：`https://hangee-ai.github.io/ocean-roguelike/`，在地址后加 `?p27=all` 为全解锁档。