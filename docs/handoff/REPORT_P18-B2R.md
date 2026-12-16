# REPORT P18-B2R · 事件类型与剧情扩容（P18-B2 剩余部分）

- 日期：2026-12-17
- 分支：`deliver/P18-B2R`
- 基线：`main @ 28244a0`（`git fetch origin && git reset --hard origin/main` 后新切）
- 范围：只补 P18-B2 的剩余部分——通用事件 5 → 8 类、五海域 15 条新增事件文本、事件系统最小接线。
- 未重做：`BIOME_EVENTS` 五条招牌事件（`reef / ice / graveyard / trench / village`）、守海精英、`BIOME_ELITES`、`js/fish.js` / `js/hud.js` 等战斗逻辑；未改 `js/game.js`、`js/config.js`、货币系统、地图/Boss 时间表。
- 先确认记录：远端无 `deliver/P18-B2` 分支；指令指定共享盘路径无 `P18-B2*bundle`；本机共享目录有旧 `P18-B2-handoff.tar.gz`（内含整包 B2 交付物），按指令“没有就基于 main 切 `deliver/P18-B2R`”执行，未把旧包当父提交，也未重做其中已交付的招牌事件/精英。

## 1. 改了什么

| 文件 | 改动 |
|---|---|
| `js/content.js` | `RUN_EVENTS.kinds` 由 5 类扩到 8 类（新增 `tideBell` / `wreckCache` / `fogLamp`）；三个新类型各挂 5 个海域变体（共 15 条），每条含 `id` / `trigger` / `name` / `hint` / `appear` / `timeoutLine` / 3 个选项（`key` / `label` / `brief` / `line` / `gain` / `cost` / `effect`）；新增读取函数 `runEventVariant(kind, biome)`。原有 5 类事件与 5 条招牌事件数据未改。 |
| `js/runEvents.js` | 事件系统接线（唯一改动的逻辑文件，仅事件层）：`_spawn` 按 `map.biome` 读入 15 条变体；`update` 注册 3 类新事件并沿用既有结算接口（分数/补给/船体/推鱼/引鱼/追兵/沟心吸力）；新增选项圈位置、读条结算、浮灯持续引鱼、3 个矢量图形与超时收束。未改战斗、鱼群 AI、地图、Boss。 |
| `docs/叙事/P18-B2R-事件类型与剧情扩容.md` | 可粘贴文本包：3 类决策结构、15 条事件逐条（触发/提示/浮现/选项/结算/代价与收益/超时）、键位与自检。 |
| `docs/handoff/P18-B2R/**` | 校验脚本、15 条清单、事件校验输出、`check:text` / `build-gate` / `test:regress` 原始证据与浏览器冒烟输出。 |
| `docs/handoff/REPORT_P18-B2R.md` | 本报告。 |

## 2. 补了哪些缺口

1. **事件类型 5 → 8 类**：新增 3 类与原有 5 类决策结构不同——
   - `tideBell`（潮钟）：三个停止圈，即时得利换取延后招鱼；轻敲与重敲的代价档位不同，也可割绳空手离场。
   - `wreckCache`（沉船暗格）：同一只箱子分两层撬法，浅撬只擦伤船板，深撬多拿一件但船体受伤并延后招鱼。
   - `fogLamp`（雾中浮灯）：点灯把鱼群引向灯、灯灭后鱼掉头找船；或拆灯换一件补给但当场惊起鱼群。
2. **15 条新剧情/事件文本（3 类 × 5 海域）**：`reef(珊瑚礁湖) / ice(冰裂海峡) / graveyard(沉船墓场) / trench(深渊裂谷) / village(渔村浅滩)` 各有 `tideBell / wreckCache / fogLamp` 一条，逐条写明触发条件（通用事件位 + 本图 `biome`）、3 个选项、明确代价与收益、超时收束。
3. **可被现有事件系统读到**：`trigger` 字段与 `runEventVariant(kind, biome)` 对称；校验脚本用真实 `RunEvents` 实例逐条 `_spawn` 并让 45 个选项逐圈读条结算，证明 15/15 可读、45/45 可停圈、30/45 有结算变化（其余 15 个为明确跳过项）。
4. **边界保持**：没有新增货币、没有改数值系统/配置、没有写未实现海域或敌人；`hint` 15 条均 9 字（≤14），玩家文案不含阿拉伯数字、伤害、秒数、概率、比例或收益承诺。
5. **未覆盖已交付内容**：`BIOME_EVENTS` 五条招牌事件与守海精英未改；`docs/剧情线.md`、`STORY`、图鉴 `bio`、`codexdata.js` 未改（不在本块，避免覆盖 B1-7/B2 已交付口径）。

## 3. pass-2 改了什么 / 还差什么

### pass-2 改了什么

逐条复读 15 条事件后，删掉/改掉了这些“像 AI 写的”或不够具体的句子，并让代价在选项预览里更明确：

- 去重复与抽掉泛化意象：把「鱼群退到圈外」「水面翻起暗涌」「水下的影子聚了过来」「浑水里影子围上来」「鱼影围上来」等套话，改成该海域的具体物：珊瑚枝、退潮声、冰底背脊、断板后头的鱼、沟底气泡、烤焦味、栈桥桩。
- 补足选项的“价钱”：`tideBell/reef`、`tideBell/village`、`tideBell/trench` 的轻/重敲预览补上“延后招鱼/鱼会循声回来/追来的鱼更多”，避免只写好处不写代价。
- 让动作与后果对得上：`tideBell/village` 轻敲改成「火星抖落，钟声还会把鱼引回来」；`fogLamp/village` 拆灯改成「火星落进浅水，滋啦一声；鱼群炸开，随即贴着栈桥朝船挤来」，让“火星烫船 + 惊鱼”都有来源。
- 削掉书面腔和口号腔：`fogLamp/reef` 的「齐刷刷转向船头」改成「掉头往船头游」；`tideBell/reef` 重敲不再写「退潮声里混进别的响动」之外的总结句，保留船舷裂缝、珊瑚枝、退潮声三个实物。
- 检查三个选项真的不同：每条事件的 `浅/重` 或 `点灯/拆灯` 在收益、代价、延后后果上都不同；`cutRope / backOff / leave` 只做空手离场，不暗塞奖励，也不再写“没准也会怎样”的模糊结果。

### 还差什么

- **平衡与胜率**：只做了事件层的收益/代价区分与失败预警沿用，没有跑 648 局或胜率平衡；新事件的分数、掉落、船体损伤、追兵数量均为内容初值，需由平衡线复验。
- **真机/模拟器**：只跑了 `build-gate --skip-sim`（语法与模块图），未做模拟器重编译和真机触控读条手感验证；竖屏选项圈位置已按既有 `offset/ring` 收窄逻辑处理，但未逐机型截图验收。
- **屏外指引**：新增 3 类通用事件与原有通用事件一致，只有场上标记，没有 `_edgePointer` 屏外指针；是否要给新事件加指针待拍板。
- **剧情卡与 `docs/剧情线.md`**：本块只交付 15 条事件文本，未改 `STORY` 剧情卡与 `剧情线.md` 五区文本（视为 B1-7/B2 已交付部分，不在本块重写）。
- **契约/后续系统**：未接任何未实现系统；基线无契约入口，事件计划仍独立，不占用契约位。

## 4. 门禁与验证

| 命令 | 结果 | 原始输出 |
|---|---|---|
| `npm run check:text` | PASS（33 项，失败 0） | `docs/handoff/P18-B2R/check-text.txt` |
| `node tools/build-gate.mjs --skip-sim` | PASS（语法 104 文件、模块图 104/239、缺失 0） | `docs/handoff/P18-B2R/build-gate-skip-sim.txt` |
| `node docs/handoff/P18-B2R/artifacts/verify_p18b2r_events.mjs` | PASS（变体 15/15、选项读入 45/45、有效结算 30/45） | `docs/handoff/P18-B2R/verify-events.json` |
| `python3 docs/handoff/P18-B2R/artifacts/browser_smoke_events.py` | PASS（五图 15/15 变体、45/45 选项圈可停圈结算，console/page 错误 0） | `docs/handoff/P18-B2R/browser-smoke-events.json` |
| `taskset -c 0,1 python3 tools/regress/run.py` | PASS（327 项，失败 0） | `docs/handoff/P18-B2R/regress-full.txt` |
| `python3 tools/regress/run.py --only monkey` | PASS（23 项，失败 0；复核全量跑里 Monkey 偶发进入 `world` 场景的抖动） | `docs/handoff/P18-B2R/regress-monkey.txt` |

> 回归说明：裸跑完整 `python3 tools/regress/run.py` 在本机曾 3 次得到 326/1，唯一失败项是既有 `Monkey: 页面仍可交互`（随机点击点进菜单「海图·大世界」后停在 `world` 场景，`errs=[]`）；单独复跑 `--only monkey` 为 23/0，限 2 核 `taskset -c 0,1` 跑完整回归为 327/0。未改测试脚本，也未为此改战斗/菜单逻辑。

### 复跑命令

```bash
node docs/handoff/P18-B2R/artifacts/verify_p18b2r_events.mjs
npm run check:text
node tools/build-gate.mjs --skip-sim
python3 docs/handoff/P18-B2R/artifacts/browser_smoke_events.py
python3 tools/regress/run.py
# 若本机 Monkey 偶发停在 world 场景，可复跑：
python3 tools/regress/run.py --only monkey
# 本次取得 327/0 为限 2 核跑法：
taskset -c 0,1 python3 tools/regress/run.py
```

## 5. 交付位置

- 分支：`deliver/P18-B2R`（基于 `main @ 28244a0`）
- 共享盘：`/trae/shared/agv2_61d84177bf03fe6348c895adf254f045a8a97687/P18-B2R/`
  - `P18-B2R.bundle`
  - `REPORT_P18-B2R.md`
  - `SHA256SUMS.txt`
  - `清单-15条.md`
- 15 条清单：`docs/handoff/P18-B2R/清单-15条.md`（与共享盘同文）。

## 6. 残留待拍板

1. 新增 3 类事件是否用于全模式/全海域同权重，还是只在常规单人轮换；当前沿用 `RUN_EVENTS.kinds` 的 8 类等权抽取。
2. 15 条变体的初值（分数、掉落件数、船体擦伤/受伤、追兵种类与数量）是否交平衡线统一回调；本轮只保证代价结构成立。
3. 是否要给新增通用事件补屏外指针（当前与原有通用事件一致，不加指针）。
4. 剧情卡/`docs/剧情线.md` 是否需要在后续补丁里把五区文本正式落库；本轮按“只做剩余部分”未动。
5. 守海精英是否要进图鉴槽位（沿用旧 B2 报告未拍板项，本轮未扩图鉴键位）。
