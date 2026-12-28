# P28-03 / P28-06 异常清单与 P2 台账

> 日期：2026-12-28　基线：`gh-pages @ c7cb8a5`（运行时与 `deliver/P27.3 @ 1f8f274` 1388 文件 0 差异）
> 结论：代码层已观察缺陷 P0/P1 = 0；下列 P2 与 BLOCKED 项不影响“整局能通关/不假通关”的本地证据，但阻止 P28-08 宣称 RC/可发售。

## 1. P0 / P1 计数

- **P0：0**（已发现并修复假通关、错误结算原因、07/08 初见错卡、船型错图、模式被强制改单人；均有回归证据）
- **P1：0**（无漏 Boss 战、无 404/JS error；线上干净页复验 7/7 PASS，详见 `QA-MATRIX.md` 与 `p28_live_verify.json`）

## 2. 已修复缺陷（P28-06，仅修观察到的缺陷）

| 编号 | 观察到的缺陷 | 复现/证据 | 根因 | 修复 | 回归结果 |
|---|---|---|---|---|---|
| P28-06-01 | 3 分钟到点 Boss 未死仍可能判胜 | `p28_map_lagoon.json`（修复前记录，win=true 但 cause=被风暴吞没） | `js/game.js` 超时分支无条件 `this._finishRun(true)`，未把 `bossKilled` 作为胜利条件 | `js/game.js` 超时胜负改 `this._finishRun(!!this.bossKilled || mode.id === 'endless')`；`p27game.js` 补到点未斩 Boss 失败原因 | `p28_timeout_rule_probe.json`：t=180.003、win=false、cause=未斩终局海兽「珊瑚礁母」…；`p28_abyss_storm_loss.json`：Boss 已入场未击杀，到点 win=false、cause=未斩沉船缝合怪…；`p28_02_normal_full.json`：Boss 击杀→win=true、cause=bossKill |
| P28-06-02 | 旧海图击杀 Boss 胜利结算仍写“被风暴吞没” | `p28_map_lagoon.json` 修复前记录 | `_pending.cause` 由超时/死亡原因单源覆盖，未区分 bossKill | 同上 `js/game.js` / `p27game.js` 单源结算原因 | `p28_02_normal_full.json`：win=true、bossKilled=true、cause=击退终局海兽「珊瑚礁母」，满载归港。/bossKill；`p28_timeout_rule_probe.json` 失败原因正确 |
| P28-06-03 | 正常档进入 07 镜潮海/08 熔潮海沟，初见卡弹「归墟·向下的海」 | 修复前 `p28_map_mirror_00_start.png` / `p28_map_ember_00_start.png`（保留作对照） | P25 发现队列用基础 styleId `guixu/vortex` 生成 `map_guixu` 卡 | `p27game.js` `initP27Run` 对 mirror/ember 过滤 `map_guixu`，改排 `map_mirror` / `map_ember` | `p28_02_normal_reach_07_08.json` + `p28_normal_reach_mirror.png` / `_ember.png`：标题「镜潮海 · 另一艘船」/「熔潮海沟 · 海在烧」，正常档 0.30/0.31s 进战斗 |
| P28-06-04 | 9 船中破冰号、渔火号、潮鸣号、鲸骨号局内俯视图错/未挂 | 首轮 9 船实测：破冰号 kind=ram、渔火号 kind=lantern，潮鸣/鲸骨无 `p27ShipTop_*` 键 | `p25core`/`p27core` 先后覆写 `_shipKind` 丢掉原映射；潮鸣/鲸骨已有俯视图未接统一键；p25 渲染仍走旧 `p24Ship_*` | `p27core.js` 恢复四船 `_shipKind` 映射并新增 `p27ShipTop_tidesong/whalebone`；`p25core.js` 优先委托底包俯视渲染；`p273_guards.mjs` 增加显式路径检查 | `p28_ships_modes_weapons.json`：9/9 `topImageLoaded:true`，kind 分别 sail/ram/lantern/icebreaker/fisher/tidesong/whalebone/mirrorship/embership，局内 shipId 与 selected 一致；截图 `p28_ship_*_ingame.png` |
| P28-06-05 | 海图启航后 8 个非单人模式都被强制变 `solo` | 首轮 9 模式脚本：除 solo 外 effective 全为 solo | `js/worldgame.js` `_doLaunchRegion` 无条件 `selectedMode=solo` | 仅当前模式不存在/锁定/mapEntry/solo 时回退 solo，保留显式选择 | `p28_ships_modes_weapons.json`：coop→coop(2人)、expedition→expedition(abyss)、coop_kraken→coop_kraken(2人,guixu)、boss_rush/daily_tide/endless/no_supply/bare_hull 均各自生效；`p28_mode_pause_fix.json` 补证 boss_rush/coop_kraken 跳过开场三选一后暂停→退出 menu |

## 3. 已知 P2（保留清单，未冒充修复）

| 编号 | 现象 | 影响 | 证据/位置 | 负责人/建议窗口 |
|---|---|---|---|---|
| P28-P2-01 | `meta.shipId()` 对 `ship_icebreaker`/`ship_fisher` 仍返回旧 mark `lantern` | 仅旧兼容字段；`menu.currentShipId()` 与局内 `shipId` 均正确，不影响船图与结算 | `p28_ships_modes_weapons.json` ships | 工程 / P29 清理旧兼容字段 |
| P28-P2-02 | 旧结算字段 `evoList` 未同步 P27 新进化：`isles`/`guixu` 为 `[]`，`ember` 只有「裂浪重炮」缺「熔海裂谷」 | 结算 UI 用 `evoNames` 正常显示（`p28_map_ember_05_result.png` 可见两新进化）；旧 `evoList` 仅数据兼容 | `p28_map_{isles,guixu,ember}.json` resultStats | 工程 / P29 统一 evoList 数据源 |
| P28-P2-03 | 历史截图/记录留存：`p28_map_lagoon.json`、`p28_map_mirror_00_start.png`、`p28_map_ember_00_start.png` 为修复前缺陷对照 | 仅文档证据，不影响当前构建；已在 QA-MATRIX 标注以 `p28_02_normal_full.json`、`p28_normal_reach_*` 为准 | `docs/P28/evidence`、`docs/P28/shots` | 文档维护 / 后续归档 |
| P28-P2-04 | 主包 4,194,158 / 4,194,304 B，余量仅 146 B | 不阻断当前版本；后续任何主包代码都可能爆包，需分包或压缩 | `/tmp/p28_final_pack.log` | 工程 / P29 拆包 |
| P28-P2-05 | GitHub Pages 连续新建上下文高并发时偶发 envoy 503（非 404/JS error） | 线上复验桌面第 3 次尝试成功、移动第 1 次成功；最终 0 个 ≥400；哈希核对关键 6 文件 6/6 一致 | `p28_live_verify.json`、`p28_live_hash_check.json` | 平台/发布 / 上线选稳定 CDN 或重试 |
| P28-P2-06 | 商店图标仅 512×512 实机裁切候选；平台各尺寸图标/宣传长图、正式隐私政策链接/备案版号未齐 | 不能直接提交正式商店；Demo 可先试玩 | `STORE-LISTING.md` | 发行 / 正式上架前 |
| P28-P2-07 | 8 图 QA 中 `strait/isles/guixu/mirror/ember` 记录采于 P28-03 前一轮；`lagoon/abyss/vortex` 与 9 船/9 模式/武器/超时规则在 `1f8f274` 后重测或补测 | 旧记录均为真实输入完整局；变更路径有后续回归覆盖；不把旧记录当唯一修复后证据 | `QA-MATRIX.md` 逐行注明 | QA / P29 全量重跑留档 |

## 4. BLOCKED 外部项（不得伪造 PASS）

| 项 | 状态 | 解锁条件 |
|---|---|---|
| P28-04 真机/正式 AppID/抖音开发者工具/安装包/触控/性能/前后台/发热 | **BLOCKED** | 提供真实 AppID、可用抖音开发者工具与至少 1 台真机；当前只有桌面/移动视口无头与本地静态服务器证据 |
| P28-05 真人听音（耳机+外放各一轮） | **BLOCKED** | 至少 1 名真实测试者完成耳机/外放听音并留下文字/录音记录 |
| P28-05 5 名外部新玩家正常档试玩 | **BLOCKED** | 5 名未看过游戏的真实玩家正常档试玩记录；开发/内部人员不计 |
| 用户本人试玩确认 | **BLOCKED** | 用户本人实际试玩后确认 |
| P27.2-04/05/06 | **BLOCKED** | 同上平台/真人/用户确认项，未因 P28 自动转 PASS |

## 5. P28-08 结论

**BLOCKED，不可宣称 RC 或可发售。** 代码与本地/线上自动化证据已清零 P0/P1，但 P28-04 真机、P28-05 真人听音与 5 名外部玩家、用户本人试玩确认均未完成；P28-07 正式商店规格物料仍需补齐。