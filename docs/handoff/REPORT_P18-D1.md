# P18-D1 交付报告 · 武器×进化单一数据源、新内容数据化

- 任务卡：P18-D1（《怒潮孤帆》P18 总攻任务书 §5）
- 分支：`deliver/P18-D1`
- 基线：`main @ 28244a0`（在 `deliver/B2-15 @ d38391c` 之上扩展，未重写）
- 主责：核心工程；协作：主线开发、质量审计

## 1. 结论

在 B2-15 的 `js/evochain.js` 单一数据源基础上扩展，没有推倒重来：

1. **18 条结构预留**：同一把武器（同 `id` / `instance`）现在允许多条互斥进化；
   `key` 区分形态，`branchOf` 指向主形态，`groupId` 缺省即 `instance`；
   运行时 `applyEvolution` 写入 `instance.evolved` + `instance.evoKey` 并调用武器类 `evolve(entry)`，
   同组已选后其余分支在同一局永久不可再出，且拒绝覆盖。
   旧档只有 `evolved=true` 时回落主形态，所有消费者按互斥组只计 1 条。
2. **字段补齐**：每条进化覆盖 名称 `name`、一句话规则 `rule`、卡面 `desc`、
   数值 `valueKeys`（只存键路径不复制数值）、前置 `needWeaponKey/needPassiveKey`、
   获取 `acquire`、进化目标 `EVOS_BY_WEAPON / EVO_TARGETS / evolutionTargets()`、图鉴 `lore / synergy`。
3. **新内容数据化**：武器卡面与卡池顺序迁入 `WEAPON_CARDS` / `CARD_POOL_ORDER`；
   `js/game.js` 删除 12 段手写卡池块、12 段 `ch.id === '...'` 选卡链、手写进化卡构造与
   `_evoPathList` 元组；`js/codexdata.js` 不再存第二份 `WEAPON_DESC`，`js/menu.js` 不再手写
   `CODEX_WEAPON_DESC`。A3 新武器 / A4 分支进化只需加数据表（加武器还需在主线加武器类机制），
   `game.js` 不再需要写第二份。
4. **检查器扩充**：`tools/check_evo_consistency.mjs` 从 4 组扩到 5 组，
   新增「分支互斥与可达路径」：对真实表每个互斥组模拟每条形态可出卡、选中后同组分支消失、
   互斥不可覆盖、旧档回落主形态；另有 9 组合成自测（缺 `branchOf` / `branchOf` 指错 /
   门槛不可达 / 重名 / 规则重复 / key 复用 / 缺 `valueKeys` / 双主形态等必须失败）与
   合成双分支运行时互斥自测。检查器已接入 `tools/release-check.mjs` 门禁。
5. **回归**：`tools/regress/run.py` 新增 `[3.5] 武器×进化单一数据源（P18-D1）` 段共 12 项
   （基础数据 9 项 + 页面清洁 3 项），含实机三选一给出「进化 · 连环炮阵」并应用形态的联动验证。

玩法数值、概率、节奏未改；旧存档字段（`weapons` 等级表、`instance.evolved`、`run.evoNames`、
存档 `evolutions` 键）全部保持兼容。

## 2. 变更文件清单

| 文件 | 变更 |
| --- | --- |
| `js/evochain.js` | 唯一数据源扩展：`key/rule/acquire/valueKeys/branchOf/icon`、`WEAPON_ORDER/WEAPON_DESC/WEAPON_COST/WEAPON_LORE/WEAPON_LORE_SHORT/WEAPON_CARDS/CARD_POOL_ORDER/weaponCard()`、`EVOS_BY_WEAPON/EVO_TARGETS/EVO_GROUPS/EVO_BY_KEY/evolutionTargets/evoEligible/evolutionCard/evolutionCardChoices/applyEvolution/evolvedEntryOf/evolvedEntriesOf` |
| `js/codexdata.js` | 武器图鉴文案改为再导出；`EVOLUTIONS` 投影补 `key/rule`；`evolutionStats` 按 `key`/名称查表 |
| `js/game.js` | 卡池改遍历 `CARD_POOL_ORDER`+`weaponCard`；选卡按主形态实例键驱动；进化卡/应用/计数/名称/差一张/失败复盘全部走 helper；删除手写武器池与 `WEAPON_DESC` 直拼 |
| `js/levelup.js` | `EVO_CHAIN` 按进化 `key` 派生（含 `weaponId/rule`）；`_need()` 接受 key/条目；`_synergy()` 支持同武器多分支 |
| `js/hud.js` | `EVO_INFO`/`EVO_PARTNER` 按 `key` 派生；`EVO_STATES` 去重实例；就绪/演出按 `evoKey` |
| `js/menu.js` | `CODEX_EVOLVE` 增第 4 列 key；图鉴武器文案由 `WEAPON_LORE` 派生；图鉴进化行遍历 `EVOLUTIONS` |
| `_sim_harness.html` | bot 搭档/门槛改遍历 `EVOLUTIONS`；进化计数用 `evolvedEntriesOf` |
| `tools/check_evo_consistency.mjs` | 5 组检查（新增分支结构/数据表/分支互斥可达/合成自测） |
| `tools/check_text_values.mjs` | 3 项武器文案检查目标从 `menu/game` 迁到唯一数据源 `js/evochain.js` |
| `tools/release-check.mjs` | 新增「武器×进化一致性门禁」步骤 |
| `tools/regress/run.py` | 新增 `[3.5]` D1 回归段与 `--only evo`；沿用其他分支已有的 Monkey `world` 场景白名单（见 §5） |
| `docs/武器进化单一数据源.md` | 更新为 P18-D1 口径（字段、分支接入、新武器接入、5 组检查、验收） |
| `docs/handoff/REPORT_P18-D1.md` | 本报告 |

## 3. 复现命令与原始输出

### 3.1 `npm run check:evo`（扩充后全绿）

```text
$ npm run check:evo
[ OK ] ① 表结构：12 条进化 / 12 件主动武器全覆盖；分支组由表结构校验
[ OK ] ② 卡面文案：无写死数字，占位符/数值键全部可解析且与机制同键
[ OK ] ③ 派生视图：图鉴 / 升级卡 / HUD / 菜单与表逐项一致（12 条）
[ OK ] ④ 无第二份手写表：消费者只 import + 派生，卡池/选卡/图鉴/名称/门槛/卡面均无手写副本
[ OK ] ⑤ 分支互斥与可达路径：12 组 / 12 条全部可达且互斥；当前分支组 0（A4 接入后自动校验）；自测 9/9

武器×进化一致性检查：5 组，失败 0 项。
全部与 js/evochain.js 一致。
```

### 3.2 `node tools/build-gate.mjs --skip-sim`

```text
[1/4] 语法解析 105 个文件 通过
[2/4] 模块图 105 个文件 / 246 条本地 import，缺失 0
[3/4] 重编译 SKIPPED（--skip-sim，模拟器未验证）
[4/4] console 扫描 SKIPPED（--skip-sim）
BUILD GATE: PASS
```

说明：本环境无 `douyinide` 可执行文件，模拟器重编译按既有 ci 口径 `--skip-sim` 跳过，未做真机/模拟器验证。

### 3.3 `npm run check:text`

```text
文案数值检查：33 项，失败 0 项。
全部与 config 一致。
```

### 3.4 `npm run test:regress` 完整档

```text
[3.5] 武器×进化单一数据源（P18-D1）
  PASS  D1: 进化表字段完整（规则/卡面/数值/前置/获取/图鉴）
  PASS  D1: 真实表每条进化都能生成卡且互斥
  PASS  D1: 选中进化后同组分支被互斥拦截
  PASS  D1: 合成双分支同时可达、选中后另一条消失
  PASS  D1: 旧档 evolved=true 回落主形态且计数 1
  PASS  D1: 武器/被动卡面全部可从数据表生成
  PASS  D1: 玩法规则句覆盖门槛
  PASS  D1: 实机三选一通过单一数据源给出连环炮阵进化卡
  PASS  D1: 选中进化卡后形态状态与结算名同步
  PASS  D1 数据源: 无 console/page/HTTP 错误
  PASS  D1 数据源: 无致命错误浮层
  PASS  D1 数据源: 主循环未因异常停止
...
通过 339 项，失败 0 项
```

（完整原始日志：`docs/handoff/p18-d1/regress-full.txt`；其余门禁原始输出同目录）

### 3.5 故意制造失败验证检查器可证伪（探针已复原，原始输出在 `docs/handoff/p18-d1/fail-probe-*.txt`）

- 探针 1：在 `js/evochain.js` 的 `broadside.desc` 临时写回「每舷扇形 7 连发」→
  `[FAIL] ② 卡面文案 · broadside：卡面模板写死了数字…`，退出码 1（见 `fail-probe-1.txt`）；
- 探针 2：在 `js/game.js` 临时加回 `if (w.lightning < W.lightning.maxLevel) { ... }` →
  `[FAIL] ④ 第二份手写表 · js/game.js 仍有手写卡池块 w.lightning < ...`，退出码 1（见 `fail-probe-2.txt`）；
- 两次探针还原后重跑 `check:evo` → 5 组 0 失败（`RESTORE_EXIT:0`）。
- 分支坏数据由 `⑤` 的 9 组合成自测覆盖（缺 `branchOf`、`branchOf` 指错、门槛不可达、重名、规则重复、
  key 复用、缺 `valueKeys`、双主形态等均必须判失败；上一轮开发中 `needWeaponKey` 指向不存在键
  且兜底 99 时自测按预期报「期望失败」失败过，修正用例键名后 9/9）。

## 4. 任务验收线逐条自评

| 验收项 | 结果 | 依据 |
| --- | --- | --- |
| 1. 武器×进化关系收敛到单一模块；消费者改为派生或读取 | PASS | `④` 六个消费者均 import `evochain`；去掉 12 段手写卡池、12 段 `ch.id` 链、第二份 `CODEX_WEAPON_DESC` |
| 2. 覆盖旧 12 条 + 预留 A3 3 条新进化 + A4 3 条分支共 18 条结构；字段含 名称/一句话规则/卡面/数值/前置/获取/进化目标/图鉴 | PASS（结构就绪，A3/A4 内容未接入） | 当前真实表 12 条全部字段完整；分支结构（`key/branchOf/互斥组`）与 5 组检查已就绪；A3 接入后 `①` 自动要求 15 件主动武器全覆盖、`③` 自动比对 15/18 条 |
| 3. 修复已知漂移；新增/改名/改数值后未同步处失败 | PASS | 7 连发→5、海豚+2→+1、三连弩→2 连、舷炮门槛 Lv3、图鉴双份文案；`check:evo` 5 组均可证伪 |
| 4. `_sim_harness`/测试/图鉴使用同一数据；文本检查纳入门禁；旧存档字段不丢 | PASS | harness 改派生；`check:text` 33/0；`release-check` 纳入 `check:evo`；旧档 `evolved=true` 回落主形态（用例覆盖） |
| 验收线：仓库不存在第二份手写关系表；D2 数据可从该来源生成；本轮新内容全部落在单源 | PASS | `④` 扫描无第二份；数据表即 D2 可消费来源；A3/A4 接入路径见 `docs/武器进化单一数据源.md` |

**未做/限制（如实）**：

- A3 的 3 把新武器与 3 条新进化、A4 的 3 条分支进化是**内容任务**，不在 D1 写数值；
  本卡只交付结构、字段、检查器与数据化接入位，当前表仍是 12/12、分支组 0。
- 无 `douyinide`，`build-gate` 仅跑 `--skip-sim`；未做抖音模拟器重编译与真机验证。
- `node tools/release-check.mjs --skip-sim` 中「打包裁剪门禁」在本基线因 `.gitignore` 混入发布包失败
  （基线 `main @ 28244a0` 即存在的旧问题，B2-22 分支 `8aef4e1` 已单独修复，不在本卡范围）；
  其余步骤（语法/文案/武器×进化一致性/server 测试/断言）均 PASS。
- `tools/regress/run.py` 的 Monkey 场景白名单补充 `world`：Monkey 随机点击可进入世界航次并在结算后
  合法回到 `world` 场景，B1-2（`6cbc986`）与 B1-3（`bb36898`）已在各自分支采用同一修正；
  本卡仅同步该测试白名单，不改游戏逻辑。

## 5. 提交与产物

- 分支：`deliver/P18-D1`（基于 `main @ 28244a0` + `deliver/B2-15 @ d38391c`）
- 提交：见分支 HEAD（`git log -1`）；提交信息含 `P18-D1`
- 报告：`docs/handoff/REPORT_P18-D1.md`
- 说明文档：`docs/武器进化单一数据源.md`
- 原始门禁日志：`docs/handoff/p18-d1/`（`check-evo.txt`、`check-text.txt`、`build-gate.txt`、`regress-full.txt`、`release-check.txt`、`fail-probe-1.txt`、`fail-probe-2.txt`）
- 远端推送：`git push -u origin deliver/P18-D1` 被凭据拦截（`could not read Username for 'https://github.com': terminal prompts disabled`），
  标 `BLOCKED_AUTH`；分支已提交在本地 `deliver/P18-D1`，以共享盘 bundle 为准。
- 共享盘 bundle：`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-D1/P18-D1.bundle`
  （`deliver/P18-D1 ^main`，前置 `28244a0`，内含 B2-15 三个提交 + 本卡提交）；
  同目录 `P18-D1.bundle.sha256` 记录 SHA256（交付消息同步回路径与 SHA）。
