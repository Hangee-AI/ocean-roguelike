# P28-03 全量整局 QA 矩阵

> 日期：2026-12-28　基线：`gh-pages @ c7cb8a5` / `deliver/P27.3 @ 1f8f274`
> 输入：除线上复验外，整局 QA 为 Chromium headless 640×360、low / reduceFx，真实鼠标点击 + 真实 WASD/Space 键盘输入；无锁血、无改伤害、无 step 调试；8 图整局使用 `?p27=all` 仅作解锁入口以覆盖全地图，正常档证据另见 `p28_02_normal_full.json` 与 `p28_02_normal_reach_07_08.json`。
> 结论：代码层已观察 P0/P1 = 0；8/8 图真实整局、8/8 Boss 真实遭遇且可击杀、9/9 模式入口可用、9/9 船俯视图与局内一致、初始武器可选/锁定保护均通过。外部真机/真人听音/外部玩家仍 BLOCKED，详见 `EXCEPTIONS.md`。

## 1. 8 图整局记录

| 图 | 船 | 点击→进战斗 | 首次升级 | 整局 wall | 结果/原因 | Boss 时间（enter / p2 / kill） | 结算关键项 | 异常 | 证据 / 截图 |
|---|---|---:|---:|---:|---|---|---|---|---|
| 01 珊瑚海 `lagoon`（正常档） | 帆船 `sail` | 0.23s | 8.85s | 183.71s | **胜**；`bossKill`；击退终局海兽「珊瑚礁母」，满载归港。 | 140.05 /（见左列旧局 148.25）/ 击杀 | score 11980、Lv10、748 杀、遗物 818、`evoNames=[裂浪重炮,镜海双映]` | errs=[]、bad=[] | `p28_02_normal_full.json`、`p28_normal_03_boss.png`、`p28_normal_04_result.png`；超时未斩 Boss 回归 `p28_timeout_rule_probe.json`（win=false、cause=未斩…/storm）；旧缺陷对照 `p28_map_lagoon.json`（修复前 cause=被风暴吞没） |
| 02 冰海 `strait` | 撞角船 `ram` | 0.33s | 8.89s | 176.33s | **负**（Boss 已击杀，随后被鱼群撞沉）；`fish`；被鱼群撞沉 | 140.12 / 148.08 / 155.85 | score 10030、Lv11、641 杀、`evoNames=[连环炮阵,回旋冲角]`、archive runs=1 | errs=[]、bad=[] | `p28_map_strait.json`、`p28_map_strait_{00_start,02_boss,03_boss_p2,04_boss_kill,05_result}.png` |
| 03 深渊 `abyss`（P28-06 后重跑） | 帆船 `sail` | 0.22s | 8.85s | 184.93s | **胜**；`bossKill`；击退终局海兽「沉船缝合怪」，满载归港。 | 140.11 / 144.53 / 149.13 | score 11650、Lv12、724 杀、遗物 794、`evoNames=[裂浪重炮]`、archive runs=1 | errs=[]、bad=[] | `p28_map_abyss.json`、`p28_map_abyss_{02_boss,03_boss_p2,04_boss_kill,05_result}.png`；另存修复后超时未杀负局 `p28_abyss_storm_loss.json`（win=false、cause=未斩终局海兽「沉船缝合怪」…/storm） |
| 04 漩涡 `vortex`（P28-06 后重跑） | 帆船 `sail` | 0.21s | 8.23s | 177.07s | **负**（Boss 已击杀，173.28s 被电鳗击沉）；`eel`；被电鳗电麻击沉 | 140.09 / 148.13 / 151.71 | score 9906、Lv13、670 杀、`evoNames=[镜海双映]`、archive runs=1 | errs=[]、bad=[] | `p28_map_vortex.json`、`p28_map_vortex_{02_boss,03_boss_p2,04_boss_kill,05_result}.png`；另存渔火号中途死亡 `p28_vortex_fisher_death.json`（95.22s、被鲨鱼撕咬） |
| 05 群岛 `isles` | 潮鸣号 `ship_tidesong` | 0.37s | 8.85s | 191.29s | **胜**；`bossKill`；击退终局海兽「焚村海妖」，满载归港。 | 140.09 / 147.99 / 149.15 | score 11240、Lv13、700 杀、`evoNames=[镜海双映]`（旧 `evoList=[]`，P2） | errs=[]、bad=[] | `p28_map_isles.json`、`p28_map_isles_{02_boss,04_boss_kill,05_result}.png` |
| 06 归墟 `guixu` | 鲸骨号 `ship_whalebone` | 0.34s | 8.96s | 191.62s | **胜**；`bossKill`；击退终局海兽「渊眼·归墟之瞳」，满载归港。 | 140.07 / 152.50 / 159.70 | score 11270、Lv14、695 杀、`evoNames=[镜海双映]`（旧 `evoList=[]`，P2） | errs=[]、bad=[] | `p28_map_guixu.json`、`p28_map_guixu_{02_boss,04_boss_kill,05_result}.png` |
| 07 镜潮海 `mirror` | 照影号 `ship_mirror` | 0.44s | 8.01s | 191.12s | **胜**；`bossKill`；击退终局海兽「镜潮母」，这一片海重新亮起，满载归港。 | 140.19 / 148.58 / 153.05 | score 15410、Lv17、1073 杀、`evoNames=[裂浪重炮]` | errs=[]、bad=[] | `p28_map_mirror.json`；初见卡正确证据 `p28_02_normal_reach_07_08.json` + `p28_normal_reach_mirror.png`（旧 `p28_map_mirror_00_start.png` 为修复前错卡对照） |
| 08 熔潮海沟 `ember` | 铸潮号 `ship_ember` | 0.44s | 2.64s | 196.27s | **胜**；`bossKill`；击退终局海兽「熔心鲸」，这一片海重新亮起，满载归港。 | 140.05 / 146.34 / 149.39 | score 18760、Lv16、1378 杀、`evoNames=[裂浪重炮,熔海裂谷]`（旧 `evoList` 仅裂浪重炮，P2；`p28_map_ember_05_result.png` 可见两新进化） | errs=[]、bad=[] | `p28_map_ember.json`、`p28_map_ember_05_result.png`；初见卡正确证据 `p28_02_normal_reach_ember.png`（旧 `00_start` 为修复前对照） |

- 8/8 图均有完整局记录；8/8 Boss 真实入场（`boss_enter` 140.02–140.19s）且 `bossKilled=true`；0 个漏战。
- 结算一致性：胜局统一 `causeKey=bossKill`；负局（strait 鱼群、vortex 电鳗）均为 Boss 击杀后仍能被后续敌群击杀，原因与死亡事件一致；超时未斩 Boss 为 `win=false` / `storm`（`p28_timeout_rule_probe.json`、`p28_abyss_storm_loss.json`）。无“Boss 没死撑满 3 分钟判胜”组合。
- 证据时点：`lagoon` 取正常档新局 + 超时探针；`abyss`、`vortex` 为 `1f8f274` 后重跑；`strait/isles/guixu/mirror/ember` 采于 P28-03 前一轮同构建内容，关键改动路径由 9 船/9 模式/超时探针/初见卡正常档补测覆盖（见 `EXCEPTIONS.md` P2-07）。

## 2. 9 模式入口

| 模式 | 状态 | 实测结果 | 证据 / 截图 |
|---|---|---|---|
| 单人清图 `solo` | 可用 | `mapEntry:true`，海图直接出航；8 图整局均经 chart-go 进入，`mode.id=solo` | 8 图证据 + `p28_modes_page_top/bottom.png` |
| 同屏双人 `coop` | 可用 | effective=`coop`、players=2、map=lagoon；进入战斗、暂停、退出 menu | `p28_ships_modes_weapons.json`、`p28_mode_coop*.png` |
| 远征 `expedition` | 可用 | effective=`expedition`、players=1、map=abyss；进入、暂停、退出 menu | `p28_ships_modes_weapons.json`、`p28_mode_expedition*.png` |
| 双人海王试炼 `coop_kraken` | 可用 | engine=`boss_rush`、effective=`coop_kraken`、players=2、map=guixu；开局三选一跳过 3 次后暂停→退出 menu | `p28_ships_modes_weapons.json` + `p28_mode_pause_fix.json`、`p28_mode_coop_kraken_pause_fixed.png` |
| 海王试炼 `boss_rush` | 可用 | engine=`boss_rush`、effective=`boss_rush`、players=1；开场三选一跳过 1 次后暂停→退出 menu | `p28_ships_modes_weapons.json` + `p28_mode_pause_fix.json`、`p28_mode_boss_rush_pause_fixed.png` |
| 每日潮汐 `daily_tide` | 可用 | effective=`daily_tide`；进入、暂停、退出 menu | `p28_ships_modes_weapons.json`、`p28_mode_daily_tide*.png` |
| 无尽航行 `endless` | 可用 | effective=`endless`；进入、暂停、退出 menu | `p28_ships_modes_weapons.json`、`p28_mode_endless*.png` |
| 断粮航线 `challenge:no_supply` | 可用 | effective=`challenge:no_supply`；进入、暂停、退出 menu | `p28_ships_modes_weapons.json`、`p28_mode_challenge_no_supply*.png` |
| 残躯试航 `challenge:bare_hull` | 可用 | effective=`challenge:bare_hull`；进入、暂停、退出 menu | `p28_ships_modes_weapons.json`、`p28_mode_challenge_bare_hull*.png` |

- 9/9 入口可用；无不可用模式被写成“已检查通过”。另：`boss_rush`/`coop_kraken` 首轮 `paused:false` 是开局三选一面板激活导致暂停点击无效，已由 `p28_mode_pause_fix.json` 真实跳过三选一后复测为 `pausedAfterClick:true`、`afterExitScene:'menu'`。
- 首页“联机”为本地同屏双人说明入口，游戏按固定边界不提供在线 PvP（不把本地同屏冒充在线联机）。

## 3. 9 船与初始武器

| 船 id | 设为在用 toast | currentShipId=id | 局内 shipId=id | topImageLoaded | 局内 kind | 点击→战斗 | 证据 |
|---|---|---:|---:|---:|---|---:|---|
| `sail` | 已设为在用 | ✓ | ✓ | true | sail | 0.30s | `p28_ships_modes_weapons.json`、`p28_ship_sail_{dock,ingame}.png` |
| `ram` | 已设为在用 | ✓ | ✓ | true | ram | 0.14s | 同上 |
| `lantern` | 已设为在用 | ✓ | ✓ | true | lantern | 0.14s | 同上 |
| `ship_icebreaker` | 已设为在用 | ✓ | ✓ | true | icebreaker | 0.27s | 同上；旧 `metaShipId=lantern` 为 P2 兼容字段 |
| `ship_fisher` | 已设为在用 | ✓ | ✓ | true | fisher | 0.14s | 同上；旧 `metaShipId=lantern` 为 P2 兼容字段 |
| `ship_tidesong` | 已设为在用 | ✓ | ✓ | true | tidesong | 0.14s | 同上 |
| `ship_whalebone` | 已设为在用 | ✓ | ✓ | true | whalebone | 0.15s | 同上 |
| `ship_mirror` | 已设为在用 | ✓ | ✓ | true | mirrorship | 0.14s | 同上 |
| `ship_ember` | 已设为在用 | ✓ | ✓ | true | embership | 0.14s | 同上 |

- 9/9 船 `errsAny=0`；船坞模型与局内俯视贴图均加载成功。
- 初始武器（以 `p28_02_normal_full.json` 为准，640×360 下 `chart-prep` 隐藏导致 `p28_ships_modes_weapons.json` 的 weapons 段无列表）：正常档全新存档 `weaponPoolFresh = 28/28 unlocked, 0 locked, equipped=broadside`；真实点击切换 `ballista` → `starterAfterSwitch='ballista'`；`weaponLockedGuard={cur:'ballista',returned:false,after:'ballista'}`；无效/锁定 id 保护 `invalidIdGuard` 保持 broadside（`p28_ships_modes_weapons.json`）。截图 `p28_normal_10_prep_weapons.png`、`p28_normal_11_prep_after_switch.png`。

## 4. 结算、资源与线上复验

- 结算实构筑/进化/遗物：`p28_02_normal_full.json` 正常档 `weapons={broadside:4, mirrorcannon:5, refractlance:1, mirrorRes:1}`，`p27Evolved={mirrorcannon:evolveMirrorcannon}`，`evoNames=[裂浪重炮,镜海双映]`，结算 UI 显示匹配；`p28_map_ember_05_result.png` 显示两新进化。旧 `evoList` 漏项列 P2-02，不影响当前 UI（用 evoNames）。
- 资源/启动：主包 4,194,158 / 4,194,304 B（余 146 B）；分包 302 文件 19.50 MB；`npm run check:pack` PASS、`pack-audit` PASS（未用素材 0、violations 0）；整局 8 图 `errs=[]`、`bad=[]`。
- 干净页：线上 `preview.html` 全新上下文桌面 1440×900 + 移动 390×844 复验 **7/7 PASS**（桌面第 3 次重试成功、移动第 1 次成功；最终尝试 0 个 ≥400、0 JS/console error；`forgeWarden.png` 200/10737 B）；部署提交 `c7cb8a5` 本地精确服务 8126 复验 455 请求 / 0 个 ≥400 / 0 JS error / 0 console error；关键 6 文件线上 SHA-1 与 gh-pages 6/6 一致。证据：`p28_live_verify.json`、`p28_live_hash_check.json`、`p28_clean_page_ghpages.json`、`live_home_1440x900.png`、`live_home_390x844.png`。
- 线上 CDN 在连续新建上下文高并发时曾偶发 envoy 503（不是 404/JS error），已通过整页重试取得干净通过；列为 P2-05。

## 5. 异常清单

见 `docs/P28/EXCEPTIONS.md`：P0=0、P1=0；P2 清单 7 项；BLOCKED 外部项 P28-04/P28-05/用户本人确认/P27.2-04~06。**P28-08 BLOCKED，不得宣称 RC/可发售。**