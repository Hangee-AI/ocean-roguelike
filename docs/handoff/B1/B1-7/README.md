# B1-7 交接单 · 五海域事件与航记首批文本

- 任务：P17-B1-7
- Owner：叙事打磨
- 基线：`28244a074c7b9d66eeaa8784973392cf43709bac`
- 分支：`deliver/B1-7`
- 改动级别：D 类（文档／文案交付）；未改 `js/**`、`assets/**`、`tools/**` 或配置。
- 交付状态：文本与静态检查完成，待主线审阅、按键落库并做运行时 UI 复核。

## 1. 交付文件

| 文件 | 内容 | 覆盖 |
|---|---|---:|
| `docs/叙事/五海域事件-首批.md` | `appear / hint / options[].brief / options[].line` | 5 个事件、10 个选项、30 个字段 |
| `docs/叙事/航记图鉴-首批.md` | 鱼/精英、BOSS、海图 `bio` | 19 条；首批要求不少于 10 条 |
| `docs/叙事/剧情卡修订-前两区及五区.md` | 现有 10 个 `STORY` 节点的 `lines` | 引子 5 张、收束 5 张；前两区 4 张优先 |
| `docs/handoff/B1/B1-7/length-check.txt` | 逐键字符数、节点行数、键覆盖与边界扫描结果 | 104 行；失败 0 |

`text/` 另存上述三份叙事正文的同文副本，便于只收 `docs/handoff/B1/B1-7/`；副本与 `docs/叙事/` 原件经 `cmp` 及 SHA-256 核对一致。

本目录不包含检查脚本或游戏代码补丁。检查时通过一次性 Node 命令导入只读数据模块并解析 Markdown；检查脚本未纳入交付，避免在 `tools/**` 留下与任务无关的改动。

## 2. 长度与键位结果

计数方式：Unicode code point，包含中文标点、顿号与间隔号；不把 Markdown 反引号计入正文。

| 类型 | 限制 | 实测 | 结果 |
|---|---|---|---|
| 事件 `hint` | ≤14 字 | 10–12 字 | 5/5 PASS |
| 剧情卡行数 | ≤3 行 | 引子各 2 行，收束各 3 行 | 10/10 PASS |
| 剧情卡单行 | ≤38 字 | 13–33 字 | 30/30 PASS |
| 图鉴 `bio` | ≤60 字 | 31–43 字 | 19/19 PASS |
| 事件键路径 | 仅现有键 | 30/30 对齐，无新增或缺失 | PASS |
| 图鉴键路径 | 仅 `FISH_ORDER / BOSS_ORDER / MAP_ORDER` | 19/19 对齐 | PASS |
| 剧情节点 | 仅 `STORY_ORDER` | 10/10 对齐 | PASS |

完整逐句数据见 `length-check.txt`。其中事件的 `appear / brief / line` 没有单独长度门槛，也一并列出字符数供 UI 复核。

## 3. 键位与事实源

- 事件：`BIOME_EVENTS`，键为 `reef / ice / graveyard / trench / village`；选项分别使用代码中的 `harvest / keep`、`smash / answer`、`deep / shallow`、`grab / skim`、`rush / douse`。
- 鱼与精英：`FISH`，键为 `common / swift / armored / poison / puffer / eel / angler / herring / elite`。
- BOSS：`BOSS`，键为 `reef / ice / village / graveyard / trench`。
- 海图：`MAPS`，键为 `lagoon / strait / isles / abyss / vortex`。
- 剧情：`STORY`，键为 `lagoon_intro / lagoon_clear / strait_intro / strait_clear / abyss_intro / abyss_clear / vortex_intro / vortex_clear / isles_intro / isles_clear`。
- 区域映射：事件 `reef / ice / graveyard / trench / village` 分别对应剧情区域 `lagoon / strait / abyss / vortex / isles`，两套键名不可混用。

机制描述还核对了 `js/runEvents.js`、`js/mapbiome.js`、`js/biomeBoss.js`、`js/fish.js` 与 `js/config.js` 中的现有行为，未把设计稿中未实现的设想写成事实。

## 4. 需主线注意的口径

1. **只替换字符串**：事件不改 `name / label / timeoutLine`、数值或触发；剧情不改 `id / region / kind / title / footer / ending`。
2. **浅捞与深捞不能互换**：专属事件中，深捞有更多补给、船体损伤与引鱼；浅捞只写补给。普通残骸点的持续打捞另有“停船引鱼”机制，二者不要混写。
3. **珊瑚掩体**：保留珊瑚与留下选项都会影响弹道；采下只会缩小附近珊瑚，不写成永久移除全部掩体。
4. **巨鲸僵直**：代码为冲锋撞上任意未沉没浮冰后增加 recover，不只有“厚冰”。
5. **残图旧冲突**：`docs/剧情线.md` 与 `js/worlddata.js` 的旧 `strait_clear` 曾写“缺两角／还剩两角”，但 `CLUES.frag_abyss` 与首通逻辑为一次补齐。本包改为“图角拼齐”，没有修改线索数据。
6. **结局数值**：旧结局卡写了渔火号具体加成比例，本包改为“加成随每次启航生效”；数值仍以代码和最终界面为准。
7. **docs/剧情线.md 未改**：该文仍保留早期两区流程与旧台词，其中残图描述与当前首通逻辑的差异已在上面标注。为避免跨任务改动既有主线文档，本次只新增独立修订包；主线采用后可由 owner 决定是否同步该文。

## 5. 门禁与限制

- 按 §8.2，D 类文档不要求运行 `build-gate / check:text / regress`；本次未运行，也不宣称这些门禁通过。
- 静态检查覆盖：键存在、覆盖完整、行数与字符数、交付正文中的具体数值表达、绝对化用语和明显越界词。
- 静态检查不覆盖：实际字体宽度、小屏自动换行、剧情卡按钮遮挡、真机显示、文本替换后的语法。主线落库后应运行 `npm run check:text`、`node tools/build-gate.mjs --skip-sim`，并在三视口抽查剧情卡与事件横幅。
- 未写未实现的第六海域、新敌人、新模式、联机或后续剧情，未写收益承诺。

## 6. 回滚与下一步

- 回滚点：本任务提交；或直接删除上述三份 `docs/叙事/` 文本与 `docs/handoff/B1/B1-7/`。
- 下一步：主线按文本包逐项粘贴，复跑文案与构建检查；验收人以本目录 `length-check.txt` 和源文件键路径复核。
