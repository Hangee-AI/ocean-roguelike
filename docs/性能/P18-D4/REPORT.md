# P18-D4 交付报告 · 存档 v2 迁移与死系统清理

> 分支：`deliver/P18-D4`（基于 `origin/main` = `28244a074c7b9d66eeaa8784973392cf43709bac`）
> 范围：只改存档/迁移/兜底与死系统清理相关代码、配置、测试；**未改玩法判定与数值**、未动 `js/pixelfx/**`、未改 UI 视觉（仅在存档异常时复用菜单底部小字提示一行）。

## 0. 结论

- 存档 v2：三份不同年代旧档（改名日前 `ocean_*`、新键 career v5 无 archive、archive v1 与 career v5 冲突）均可无损升级到 v2，进度/解锁/成就/挑战/船坞/出海装备全部保留；新档直接写 v2。
- 降级/损坏兜底：更高版本存档进入**只读保护**（结算也不会覆盖原档）；损坏档先完整备份到 `<key>__backup` 再修复；启动后菜单底部与 `tt.showToast` 给出明确提示；所有路径不白屏、不清档。
- 死系统清理：删除 5 个无入口旧模块 + 4 个未引用 `_rim` 资源 + 12 项死配置/死导出；清理 `project.config.json` 失效 file 忽略项，并把 `.gitignore` 排除出包（`check:pack` 由 P17 遗留 FAIL 转为 PASS）。
- 门禁：`build-gate --skip-sim` PASS（99 文件 / 223 import）；`check:text` 33/0；`test:regress` 完整档 **422/0**；`dead_audit` PASS；`check:pack` PASS；所有存档用例页面错误 0、致命浮层 0、主循环未停。

## 1. 改了什么

| 文件 | 改动 |
| --- | --- |
| `js/storage.js` | 新增存档诊断/保护公共层：`parseSaveRaw`（区分空档/损坏、兼容双重 JSON）、`backupCorruptSave`（损坏原档写 `<key>__backup`）、`isFutureSave`（写前查磁盘版本）、`reportSaveNotice` / `getSaveNotices` / `flushSaveNoticeToast` |
| `js/archive.js` | 损坏档先备份再迁移；未来档只读提示且 `write()`/`record()` 均拒绝覆盖；写盘强制 `v:2`；迁移逻辑保持六项累计并集 + 白名单图鉴/成就/挑战无损 |
| `js/career.js` | 损坏/未来档识别与备份；`write()` 未来档只读保护；保持 v5 派生视图，不改扩展字段结构 |
| `js/meta.js` | 损坏/未来档识别 + 只读锁；修复旧档迁移时提前 `_save()` 把旧 `loadout` 冲成 `[]` 的丢装备 bug（统一在 loadout 解析/补齐后落盘） |
| `js/worldsave.js` | 损坏/未来档识别 + 备份/提示 + 只读锁；v1→v2 五区规则与字段夹取保持不变 |
| `js/daily.js` / `js/leaderboard.js` | 损坏/未来档识别 + 备份/提示 + 只读锁；正常多开合并逻辑不变 |
| `js/game.js` / `js/longline.js` / `js/worldgame.js` | `_syncSaveNotices()` 汇总存档提示暴露为 `__game.saveNotices` / `saveNoticeText`，同步菜单提示并触发一次平台 toast；正常路径文本为空 |
| `js/menu.js` | 新增 `setSaveNotice()`；仅在存在异常提示时于底部小字区绘制一行（不新起面板、不改正常界面布局） |
| `js/legal.js` | 本地存储清单补齐 archive v2 / world / pending / backup / run_tips_v4 |
| `preview.html` | 仅预览垫片：`tt.getStorageSync` 遇到损坏 JSON 时原样返回（与真机一致），让损坏档测试真实走到备份/修复分支 |
| `js/config.js` | 删除整块无引用的旧 `CONFIG.water`（14 字段）；删除 `sea` / `depth` / `seabed` 中 10 个零引用旧视觉字段 |
| `js/content.js` | 删除零引用的 `LEGACY_BOSS` 导出与随之无用的 `CONFIG` import |
| 已删除旧模块 | `js/anchor.js`、`js/boot.js`、`js/net/index.js`、`js/net/dev-page.js`、`js/pvp/render.js` |
| 已删除旧资源 | `assets/sprites/ship_main_hull_rim.png`、`ship_ram_hull_rim.png`、`ship_lantern_hull_rim.png`、`ship_art_rim.png` |
| `project.config.json` | 移除上述已删文件/已不存在开发页的失效 file 忽略项；新增 `.gitignore` 排除项 |
| `server/package-check.mjs` | 同步 required ignore 清单（移除已不存在条目） |
| `tools/dead_audit.mjs` | 新增可复跑死系统审计（模块可达性、已删项无引用、死配置/死导出已移除、pack ignore 无失效 file 项） |
| `tools/regress/run.py` + `tools/regress/save_samples/*.json` | 新增存档 v2 断言：新档 v2、损坏档备份+提示、未来档结算不覆盖、三份旧档样本迁移→续玩一局→重载验证；同步把 Monkey「可交互页面」允许集合补上主线已有 `world` 海图场景（与 B1-2/B1-3 修复一致，原 HEAD 上该断言会误报） |
| `docs/性能/P18-D4/**` | 本报告、证据日志、三份旧档样本副本 |

## 2. 存档迁移字段对照表（迁移前 → v2）

### 2.1 长线档案 `nuchaogufan_archive_v1`（`v:1` 或缺失 / 仅 career → `v:2`）

| 字段 | 迁移前来源 | v2 目标 | 迁移/校验规则 |
| --- | --- | --- | --- |
| `v` | `archive.v`（0/1）或缺失 | `2` | 新档、旧档迁移后写 `v:2`；`write()` 强制写 2 |
| `runs` | archive / `nuchaogufan_career_v1` / `ocean_career_v1` | `runs` | 两处取 `max`，夹取 0..999999 |
| `wins` | 同上 | `wins` | 两处取 `max(archive.wins, min(career.runs, career.wins))`，最终 `≤ runs` |
| `bestKills` | 同上 | `bestKills` | 取 `max`，夹取 |
| `bestScore` | 同上 | `bestScore` | 取 `max`，夹取 |
| `bestTime` | 同上 | `bestTime` | 取 `max`，夹取 0..99999 |
| `bossKills` | 同上 | `bossKills` | 取 `max`，夹取 |
| `fish{}` | `archive.fish` | `fish{}` | 仅保留 `FISH_ORDER` 9 种，计数夹取且丢弃 `<=0` |
| `bosses{}` | `archive.bosses` | `bosses{}` | 仅保留 `BOSS_ORDER` 5 种 |
| `weapons{}` | `archive.weapons` | `weapons{}` | 主收录 12 主动 + 9 被动 + **5 退役 id 保留**（`anchor/harpoon/thunderhead/seagull/vortexAnchor`） |
| `evolutions{}` | `archive.evolutions` | `evolutions{}` | 12 现行进化 + **4 退役进化名保留** |
| `items{}` | `archive.items` | `items{}` | 仅保留 `ITEM_ORDER` 12 种 |
| `maps{}` | `archive.maps` | `maps{}` | 仅保留 `MAP_ORDER` 5 张 |
| `ach{}` | `archive.ach` | `ach{id:{at,run}}` | 保留全部合法成就 id；`at` 夹取非负，`run` 夹取；空值丢弃 |
| `challenge{}` | `archive.challenge` | `challenge{id:{clears,runs,bestTime,bestKills}}` | 保留全部合法挑战 id；四字段夹取 |
| `updatedAt` | `archive.updatedAt` | `updatedAt` | 保留非负时间戳 |
| 未知/非法字段 | 任意 | — | 丢弃（白名单保护，避免坏档污染） |

> `career` v5 不删除：保留死因、最近 5 局、连胜、连击、峰值 DPS、`seenW/seenE/seenAll` 等扩展展示字段；六项累计由 archive 派生覆盖。`v<4 && runs>0` 的旧生涯仍按原规则视为全解锁。

### 2.2 其他存档

| 存档键 | 迁移/兼容规则 |
| --- | --- |
| `ocean_meta_v1` → `nuchaogufan_meta_v1` | 旧键只读复制到新键；`anchorUnlock→ballistaUnlock`、`thunderheadUnlock→whirlpoolUnlock` 补发；旧档无 `loadout` 时按已解锁前 N 件补齐并**修正先落盘丢装备问题** |
| `ocean_career_v1` → `nuchaogufan_career_v1` | 旧键只读复制；六项累计并入 archive v2 |
| `ocean_daily_v1` / `ocean_lb_v1` / `ocean_settings_v1` / `ocean_tutorial_v1` / `ocean_tlm_*` | 仍按 `readStored` 新键优先、旧键只读迁移，不改结构 |
| `nuchaogufan_world_v1` v1 → v2 | 保留已测绘区域/线索/图纸/剧情/pity/daily；`isles` 重置为 unknown（v2 终点），`lagoon` 补 located，`cleared` 旧档补 `clears ≥ 1` |

### 2.3 损坏 / 降级（未来版本）行为

| 场景 | 判定 | 行为 | 提示文案（菜单底部 + toast） |
| --- | --- | --- | --- |
| 空档 | 读取值为 `''` / 缺失 | 默认档；archive 首次读取写 v2 | 无 |
| 损坏档 | `parseSaveRaw` 判定非 JSON / 非对象（含 `[]`、`null`、截断串） | 原始值完整写入 `<key>__backup`（含 `at/key/raw`），再修复为 v2/默认档；不白屏 | `长线存档损坏，原档已备份，进度按可读部分恢复` 等（按存档键） |
| 降级/未来档 | `v > SAVE_VERSION` | 按空档安全运行；`write/record/save` 全部拒绝写盘，连续打完一局也不覆盖磁盘新版本；不改 career 六项累计 | `长线存档来自更高版本，已只读保护，不会覆盖原档` 等 |

## 3. 死系统清理清单

> 复跑总检查：`node tools/dead_audit.mjs`（PASS 输出见 §6）。

| 清理项 | 谁在引用（改前） | 为什么安全 | 处理 |
| --- | --- | --- | --- |
| `js/anchor.js` | 无运行时引用（只出现在 docs 历史记录）；文件内还引用已不存在的 `CONFIG.weapons.anchor`，一旦被加载会抛错 | 从 `game.js` 模块图完全不可达；退役武器展示由 `codexdata.js` / `images.js` 承担 | 删除 |
| `js/boot.js` | 仅 docs/release 文档引用；`game.js` 从未 import | 现启动流程为「首帧先出菜单 + `_renderBakeOverlay` 海图烘焙遮罩」，boot 状态无入口；且已在 pack ignore 中 | 删除 |
| `js/net/index.js` | 无任何 import | 纯 barrel 出口，所有调用方都直接 import `client/protocol/transport/snapshot/storage` | 删除 |
| `js/net/dev-page.js` | 仅 docs 联机说明与 `package-check` ignore | 仓库内无 `net-dev.html` 入口；生产包本来排除 | 删除（同步清理 ignore / required 清单） |
| `js/pvp/render.js` | 仅被已删的 `dev-page.js` 引用 | 主线 PvP 使用 `js/pvp/render-lite.js`；`render.js` 不是生产路径 | 删除 |
| 4 个 `assets/sprites/*_rim.png` | 仅 `project.config.json` ignore 列表 | 不被 `images.js` 加载，`preview.html` 也不引用；生产包本来排除 | 删除 |
| `CONFIG.water` 整块（14 字段） | 0 处引用（`grep -rn "CONFIG.water"` 无命中） | 水体渲染已由 `seagl.js` shader + `CONFIG.ocean` + 各图 `mapgen` palette 提供 | 删除 |
| `CONFIG.sea.{pixelScale,specPower,specStrength,transColor,foamCrest,foamMax}` | 0 处引用 | 海面参数由 seagl/watertile 常量与 shader 控制；保留字段均为实际读取项 | 删除 |
| `CONFIG.depth.{shallowColor,midColor,deepColor}` | 0 处引用 | 各海图颜色改由 `mapgen.js` palette 决定；保留 `ringNoiseAmp`（mapgen 实际使用） | 删除 |
| `CONFIG.seabed.rockPatches` | 0 处引用 | 海床构建只读 resolution/颜色/rippleStrength/grassClusters/shells | 删除 |
| `js/content.js` `LEGACY_BOSS` 导出 | 0 处引用（含 `_sim_harness.html` / preview） | 五海域 BOSS 用 `BIOME_BOSSES`；CFG BOSS 基础表仍在 `CONFIG.boss` | 删除导出及无用 import |
| `project.config.json` 失效 file ignore（已删模块/资源、已不存在 dev 页）+ `.gitignore` | 文件名本身或不存在 | 已删文件无需 ignore；`.gitignore` 混入导致 `check:pack` FAIL，排除后 PASS | 清理/补齐 |
| `tools/regress/save_samples` 之外保留项 | — | `fx_hit_1..3.png` 仅 `preview.html?fxtest` 对照截图使用且不进包；退役武器/进化美术与旧 `ocean_*` 键为旧档兼容所需 | **标注保留**（见 dead_audit INFO） |

## 4. 改前 → 改后

| 项目 | 改前（HEAD `28244a0`） | 改后 |
| --- | --- | --- |
| 新档 archive 版本 | 首次读档写 v2（已有基础迁移） | 保持并新增断言：清档首启直接写 `v:2` |
| 损坏档 | 部分模块静默回落；archive 读坏后直接写新档，**无备份、无提示**；预览垫片把坏 JSON 吞成空档 | 先备份 `<key>__backup` 再修复；菜单/平台 toast 明确提示；预览垫片按真机原样返回坏值 |
| 降级/未来版本 | archive 返回空档但 `Archive.record()` 会写回空档覆盖；career/meta/world/daily/lb 同样可能被后续写入覆盖；无提示 | 全部写路径（`write/record/save/_save`）检查磁盘版本并只读锁定；结算后原档仍逐字节不变；明确只读提示 |
| 旧 `ocean_meta_v1` 迁移 | 迁移 unlock 时提前 `_save()`，把旧 `loadout` 写成 `[]`，下次启动丢出海装备 | 延迟到 loadout 解析/补齐后统一落盘；三份旧档样本重载后装备仍在 |
| 死模块/死资源 | 5 个不可达 JS 仍在 `js/`，4 个 `_rim` 仍在 assets，pack ignore 手工兜底 | 已删除，模块图 98/98 可达，pack ignore 无失效 file 项 |
| 死配置 | `CONFIG.water` 整块 + 10 个旧视觉字段 + `LEGACY_BOSS` 永不触发但仍保留 | 已移除；`dead_audit` 断言不存在 |
| 打包门禁 | P17 遗留 `check:pack` FAIL（`.gitignore` 混入，256 文件/3.17MB） | `PACK CHECK: PASS`（255 文件/3.17MB） |

## 5. 复跑命令与真实输出

```bash
# 1) 语法/模块图
node tools/build-gate.mjs --skip-sim
# 2) 文案数值
node tools/check_text_values.mjs
# 3) 死系统审计
node tools/dead_audit.mjs
# 4) 打包裁剪
node server/package-check.mjs
# 5) 存档专项（含损坏/空档/跨版本/三份旧档 → 续玩一局 → 重载）
python3 tools/regress/run.py --only saves
# 6) 完整回归
python3 tools/regress/run.py
```

真实输出（原始日志见 `docs/性能/P18-D4/evidence/`）：

```text
# build-gate --skip-sim
[1/4] 语法解析 99 个文件 通过
[2/4] 模块图 99 个文件 / 223 条本地 import，缺失 0
BUILD GATE: PASS

# check:text
文案数值检查：33 项，失败 0 项。
全部与 config 一致。

# dead_audit
[PASS] 模块可达性：98 个 js 模块全部从 game.js 可达
[PASS] 已删除旧文件：9 项均不存在
[PASS] 运行时代码/打包配置不再引用已清理的旧模块、旧资源、旧配置
[PASS] 死配置/死导出已移除：12 项
[PASS] packOptions.ignore file 条目均指向存在文件（10 条）
DEAD AUDIT: PASS

# package-check
发布包：255 文件 · 3.17 MB（上限 4.00 MB）
PACK CHECK: PASS

# regress --only saves
通过 244 项，失败 0 项

# regress 完整档
通过 422 项，失败 0 项
EXIT:0

# 存档专项 + Monkey/20 局/连续 10 局均无 console/page/HTTP 错误、无致命错误浮层、主循环未停（探针错误 0）
```

存档专项关键真实输出摘录：

```text
PASS  清档: 新档直接写 archive v2
PASS  清档: 无存档异常提示
PASS  损坏档: 有明确提示
PASS  损坏档: nuchaogufan_archive_v1 原档已备份
PASS  损坏档: nuchaogufan_career_v1 原档已备份
PASS  损坏档: nuchaogufan_world_v1 原档已备份
PASS  损坏档: archive 修复后为 v2
PASS  未来版本: 有明确只读提示
PASS  未来版本: 结算后不覆盖 nuchaogufan_archive_v1
PASS  未来版本: 结算后不覆盖 nuchaogufan_career_v1
PASS  未来版本: 结算后不覆盖 nuchaogufan_meta_v1
PASS  未来版本: 结算后不覆盖 nuchaogufan_daily_v1
PASS  未来版本: 结算后不覆盖 nuchaogufan_lb_v1
PASS  未来版本: 结算后不覆盖 nuchaogufan_world_v1
```

## 6. pass-2：三份旧档 → 迁移 → 续玩一局到结算 → 重载

样本位于 `tools/regress/save_samples/`（交付包 `samples/` 同文件）：

| 样本 | 年代/格式 | 迁移前验证点 | 迁后继续玩一局 | 重载后 |
| --- | --- | --- | --- | --- |
| `era-a-legacy-ocean.json` | 改名日前：`ocean_meta_v1` + `ocean_career_v1` v3 | 6 项累计 8/4/180/24000/175.2/2；120 遗物、等级/涂装、退役解锁补发、loadout `ballista` | 带 `ballista` 开局、涂装 2、胜局结算 runs/wins +1、新成就落库、武器图鉴 + | v2、runs、成就、船坞解锁、loadout 全在 |
| `era-b-career-v5.json` | 新键 career v5（无 archive） | 6 项 5/2/90/11000/150/1；`seenW/seenE/deathsByCause` 保留；`lightning` loadout | 带 `lightning` 开局，胜局结算 +1，成就/武器图鉴落库 | 同上，全部保留 |
| `era-c-archive-v1-conflict.json` | archive v1 + career v5 冲突 | 合并取大 8/4/99/13000/170/3；鱼/退役武器 `anchor`/退役进化/挑战/原成就全保留 | 续玩胜局结算 +1；旧记录仍在，新成就落库 | 同上，全部保留 |

**pass-2 改了什么 / 还差什么**

- 改了什么：
  1. 修复 `meta.js` 迁移时提前落盘把旧 `loadout` 冲成空数组的丢装备 bug（是 pass-2 三份旧档重载验证抓出来的）。
  2. 新增异常存档的只读锁/备份/提示闭环（archive/career/meta/world/daily/lb），并让预览垫片对坏 JSON 不再吞值，损坏档用例走真实修复路径。
  3. 三份旧档样本落成文件并接入 `run.py`，迁移→结算→新页重载全链路自动验证；清档/损坏/未来档/跨版本均有断言。
- 还差什么：
  1. 真机 `tt.showToast` 样式/时长未在抖音真机实测（浏览器用菜单底部提示行验证；toast 为平台补充）。
  2. 武器/难度/反馈配置里仍有零引用旧字段（`CONFIG.cannon.perSide`、`buildFocus.focusChoices`、`progression.levelPause`、`weapons.mine.evoMineChain`、`run.stormTo/stormTime`、`feedback.grainAlpha/hitStop/hitKnock`、`boss.sweepInterval`）——落在 A3/B6 的数值表内，按边界未删，建议其合入后统一清。
  3. 历史文档（`docs/制作手册.md`、`js/net/联机大厅接入说明.md`、`server/部署手册.md`）仍提到已删的 `js/net/dev-page.js` / `boot.js` 等，属历史记录不影响运行与打包，是否回写由文档 owner 拍板。
  4. 保留未删项：`fx_hit_1..3.png` 与 `fx.js#spawnSheet` 仅本地 `preview.html?fxtest` 对照截图使用（不进包）；退役武器/进化美术与 `ocean_*` 旧键为旧档兼容所需。

## 7. 残留待拍板

1. 未来档只读模式目前是「本局进度不落盘」，是否要在结算页再补一条更醒目的说明（当前仅启动菜单提示 + toast）？
2. 损坏档备份键 `<key>__backup` 会保留最近一次损坏值；是否需要多份轮转/在设置页提供导出？当前为避免额外 UI 未做。
3. 上述 A3/B6 数值表内的死字段是否统一删除（不改行为，但会触碰并行分支文件）。
4. 历史文档中已删 dev 文件的引用是否清理（不影响 gate/包体）。

## 8. 交付物

- bundle：`ocean-roguelike-deliver-P18-D4.bundle`（基于 `28244a0` 的增量 bundle，含提交 `deliver/P18-D4`）
- 本报告 `REPORT.md`
- `SHA256SUMS`
- `samples/`：`era-a-legacy-ocean.json`、`era-b-career-v5.json`、`era-c-archive-v1-conflict.json`
