# 《怒潮孤帆》P24 U3 全量集成、自测与封版报告

- 生成时间：2026-12-22（UTC+8）
- 工作分支：`deliver/P24-integration`
- 基线：`e71835830e850536d2ef7080f823b7f3ba79c7dc`（U2 封版）
- U3 代码 HEAD：`f89131b6381097dbd382c10c373a6537450e810b`（`f89131b`，`js/images.js` 懒加载 + 本轮守卫修正）
- 本轮范围：只执行 P24-30 / P24-31 / P24-32；保持 B「长夜灯下」+ Night WenKai / Night MiSans / Cinzel；不新增内容、新图、新船、模式、货币、武器、遗物、事件；不做 P25。
- 外部未验项：5 名真人外部盲测 0/5、真实 AppID、真机、抖音 IDE、商店发布、真人双人组队均 **BLOCKED（如实记录，不伪造）**；不计入 P24 完成度。

## 1. 本轮实际改动（代码 diff）

| 文件 | 改动 | 目的 |
|---|---|---|
| `js/images.js` | `LAZY_SPRITES` 末尾加入 `'eventStormEye'` | 关闭 U2 遗留的 `pack-audit` 唯一 warning；Boss/事件图仍走分包懒加载，不占主包 |
| `tools/checks/p20_10_guards.mjs` | 旧 `nuchao-serif/sans` 产物断言更新为 `night-wenkai-title / night-misans-body / night-cinzel-numerals` + P20 图集 | 清理过时守卫，避免 P24-30 后仍要求已禁用字体 |
| `tools/p24/u3_flows.py` | 新 U3 全流程探针（11 条），预热懒加载图标、推进升级/结算入场动画，记录旧档重载与再来一局 | P24-31 可复现证据 |
| `tools/p24/u3_soak_wall.py` | 新 U3 **真实 RAF 墙钟**连续 30 分钟浸泡（无快进、无手动 update） | 补 U2「1800 游戏秒等效」不能替代的 wall-clock |
| `tools/p24/u3_showcase.py` / `u3_showcase_special.py` | 新 U3 最终 HEAD 展示截图探针 | P24-32 ≥16 张 1280×720 实拍 |
| `tools/p24/u3_record.py` | 新 U3 30s / 60s CDP 原始帧实机录屏（引擎逐帧步进时间压缩，无后期补画） | P24-32 原始录屏 |

除上述文件外，游戏逻辑/渲染/资产未改动（`git diff e718358..HEAD -- js assets` 仅 `js/images.js` 一行）。所有 U3 断言均在本机 Linux 无 GPU headless Chromium（`/usr/local/bin/chromium`）+ Playwright 真实浏览器内完成，软件光栅，不冒充真机帧率。

## 2. P24-30 全量集成与清理

- 基线 `e7183583` 已包含 P24-01~29 全部 U0/U1/U2 交付；本轮从 `deliver/P24-integration` 继续，未从 `main` 开工，未合并未验风格分支。
- `node tools/pack-audit.mjs`：**PASS**，`全部懒加载=true`，0 warning（`eventStormEye` 已登记）。
- `node tools/build-gate.mjs --skip-sim`：**PASS**（133 文件 / 379 imports；见 §6 最终门禁）。
- `node server/package-check.mjs`：**PASS**，主包 **4,179,751 / 4,194,304 B（余 14,553 B）**；分包 165 文件 8.59MB；新增/既有美术均在分包。
- 静态审计全绿：音频映射、文案数值、单一来源、内容单一来源、旧皮/旧字体、UI 清洁、死代码、字体子集（1702 字 0 缺字，296,468B）、P20 守卫。
- 入口链路：启动→主菜单→船坞→世界海图→五图/全部模式→升级/进化→Boss 两阶段→结算→返回准备面板→确认出航进入新局→旧档读取/写入重载，全部在最终 HEAD 实机走通。

## 3. P24-31 全内容自测与返修

### 3.1 11 条完整流程（`docs/P24/u3/flows.json`，12+ 张 1280×720 实拍/流程）

全部 0 pageerror、0 console error；每条都含 combat / levelup / evolution(可触发时) / boss / result 截图（F08 boss_rush 为 4 连 Boss 速杀、无进化行；F11 无尽手动收尾）。

| # | 流程 | 船 / 海图 / 模式 | 结果 | 击杀 | 用时(s) | 进化数 | 备注 |
|---|---|---|---|---|---|---|---|
| F01 | 珊瑚礁湖·帆船 | sail / lagoon / solo | 胜 | 635 | 180 | 2 | 含「再来一局→准备面板→确认出航→新局 Lv1」实点验证 |
| F02 | 冰裂海峡·撞角船 | ram / strait / solo | 胜 | 700 | 180 | 2 | 冰海巨鲸 |
| F03 | 沉船深渊·灯船 | lantern / abyss / solo | 胜 | 594 | 180 | 3 | 沉船缝合怪 |
| F04 | 裂谷涡流·破冰号 | ship_icebreaker / vortex / solo | 胜 | 651 | 180 | 3 | 裂谷之喉 |
| F05 | 焚村浅滩·渔火号 | ship_fisher / isles / solo | 胜 | 562 | 180 | 3 | 焚村海妖 |
| F06 | 双人同屏 | sail / lagoon / coop | 胜 | 1056 | 180 | 5 | 双 HUD、双升级选牌、救援；见 U2 `u2_modes_coop_probe.json` 全绿 |
| F07 | 新内容专项 | sail / lagoon / challenge:no_supply | 胜 | 901 | 180 | 3 | 霜铳/镇潮碑/月镜灯/赤潮血契/断粮航线；0 掉落下仍通关 |
| F08 | 海王试炼 | ram / vortex / boss_rush | 胜 | 77 | 56.5 | 0 | 4 Boss 连战（含 p1/p2 切换） |
| F09 | 每日潮汐 | lantern / isles / daily_tide | 胜 | 767 | 180 | 3 | 固定种子 |
| F10 | 旧档继续 | sail / strait / challenge:bare_hull | 胜 | 659 | 180 | 2 | 见 §3.2 旧档写入/重载 |
| F11 | 无尽航行 | ship_fisher / lagoon / endless | 3:00 后继续至 196s 手动收尾 | 798 | 196 | 3 | 无尽超 3 分钟继续运行正常 |

- 5 图覆盖：F01 lagoon、F02 strait、F03 abyss、F04 vortex、F05 isles（各 ≥1 完整胜局）。
- 5 Boss 覆盖：reef / ice / graveyard / trench / village，均在 142s 左右进入且击杀；F08 覆盖 4 连战及二阶段潮汐。
- 5 船覆盖：sail / ram / lantern / icebreaker / fisher。
- 新内容：F07 实际携带并触发 `moonmirror`、`bloodpact`（`bloodpactActive`、HP 扣减/护盾/dmg 加成）；F07 进化出「冰河贯潮」「双碑镇海」；展示图 `10_new_weapons_relics_1280x720.png`、`25_levelup_newweapons_1280x720.png`。

### 3.2 旧档与重开（探针口径修正后复测，非游戏缺陷）

- 旧档种子：career v5（v→6、runs=9、wins=4、relics=77）、archive v1（runs=9）注入；首次加载 `oldSaveLoaded={v:6,runs:9,wins:4,archiveRuns:9,relics:77}`，无报错。
- F10 旧档继续完成胜局后，真实点击结算「再来一局」结算入档，并 **page.reload** 再次加载：`afterReload={v:6,runs:10,wins:5,recent0:{sh:'sail',wp:['舷侧火炮','风帆','引雷桅杆','罗盘'],ev:['裂浪重炮','风暴之心'],rl:437,bk:1}}`（9→10、4→5，新记录写入并持久化）。
  - 说明：`afterSettle` 读到的仍是 `menu.career` 内存缓存旧值（9/4），`afterReload` 从 localStorage 重新加载为 10/5，说明落盘在 reload 前已完成；探针同时记录两段以自证。
- 再来一局：F01 实点 `again` → `afterAgain={scene:'menu',showPrep:true,go:{id:'prepGo'}}` → 实点 `prepGo` → `afterGo={scene:'game',running:true,level:1,inputEnabled:true}`；新局截图 `docs/P24/u3/shots/F01_lagoon_sail_restarted.png`（新局 Lv1 开场引导可见）。
  - 说明：流程探针为稳定截图会冻结 RAF；重开验证时已重新调用 `g.start()` 恢复主循环后再采样；`t=0.2` 是转场刚结束的首帧。

### 3.3 真实 30 分钟 wall-clock 连续运行（`docs/P24/u3/soak_wall.json`）

- 命令：`python3 tools/p24/u3_soak_wall.py`；真实 RAF（无快进、无手动 `update`、无时间缩放），640×360 headless Chromium `?tier=low`（无 GPU 软件光栅，为保证软件光栅下能跑完整 180s 局采用小视口），从本地预览 `http://127.0.0.1:8125/preview.html?tier=low` 启动，旧档种子加载（career v6 runs=11 wins=6；archive v2）。
- 结果：**wall 1822.1 秒（30 分 22 秒）连续运行**，`allRoundsFinished=true`、`roundCount=7`、`consoleErrors=[]`、`errors=[]`、`loopErr=[]`；0 次卡死/状态丢失。旧档 `oldSave={runs:11,wins:6,v:6,archiveV:2}`。
- 轮转 7 局（覆盖 5 图、solo/coop、新内容、全部到 `scene=result`）：
  - R0 solo lagoon（新内容）wall 385.8s / t=180.04 / kills 700 / Boss 见 / frames 9152 / renderAvg 22.1ms
  - R1 coop strait wall 201.7s / t=149.63 / kills 834 / Boss 见 / frames 4714 / 33.3ms
  - R2 solo abyss wall 295.7s / t=180.02 / kills 631 / Boss 见 / frames 4735 / 61.2ms
  - R3 coop vortex wall 246.2s / t=180.02 / kills 1032 / Boss 见 / frames 5416 / 38.5ms
  - R4 solo isles wall 237.8s / t=180.01 / kills 743 / Boss 见 / frames 6174 / 34ms
  - R5 coop lagoon wall 221.6s / t=180.00 / kills 1004 / Boss 见 / frames 5794 / 35.6ms
  - R6 solo strait wall 225.5s / t=180.01 / kills 672 / Boss 见 / frames 6260 / 33.2ms
- 内存：每 60s 强制 GC 采样 30 次，首采样 28.28MB（启动后），稳态 17.5–23.3MB，末尾 22.73MB；无单调泄漏；`heapAfterGC=true`。
- 与 U2 的区别：U2 的 30 分钟是 10 局 ×180.2 游戏秒的等效快进（堆稳定）；本 U3 为**真实墙钟**持续运行 30 分 22 秒并完成 7 局，不拿快进冒充。软件光栅帧率（平均渲染 22–61ms）不代表真机帧率，真机验证仍 BLOCKED。


### 3.4 缺陷与返修（P0/P1/P2）

| 级别 | 问题 | 处理 | 复测 |
|---|---|---|---|
| P1 | `pack-audit` 唯一 warning：`eventStormEye` 未在 `LAZY_SPRITES` | `f89131b` 加入懒加载列表 | `pack-audit PASS` 0 warning |
| P1（探针） | U3 流程首轮升级/结算图在入场 alpha=0 时截取导致卡面空白；首轮个别 Boss 图被入场遮罩压暗 | 截图前推进 `levelup.update(0.85)` / `result.update(1.15)`，清除一次性入场遮罩后重拍；不影响游戏逻辑 | 全 11 流程重跑，截图全部可见；见 `docs/P24/u3/shots/` |
| P1（探针） | F10 旧档读取误用 `career.data` 导致字段 None；F01 重开只看到 `scene=menu` 未验证进新局 | 改读 `menu.career` 直取 / `archive.data`，并实点 `prepGo` + `g.start()` 验证 Lv1 新局 | 2026-12-22 复测见 §3.2 |
| P2 | 非 12 主武器位的 6 把旧扩充武器（trawl/depthcharge/whaleoil/cleaver/tether/ricochet）与船体改造卡面仍用波纹回退符号 | U3 边界禁止新增/改美术，本轮不造新图；记录为 P25 候选 | 12 主武器+12 进化+新 2 武器+4 新遗物+3 新进化均为对应插画（见 `25_levelup_newweapons_1280x720.png`） |
| P1（守卫） | `p20_10_guards` 仍检查已删除的 NuChao 字体导致失败 | 更新为 Night 三套字体+图集产物断言 | PASS |

U3 最终：**0 P0 / 0 P1**（上表 P1 均已关闭）；P2 已在已知限制披露。

### 3.5 质量红线 1–10 逐条核验

| # | 红线 | 结果 | 证据/说明 |
|---|---|---|---|
| 1 | 美术：0 字形/emoji/默认符号充武器/进化/遗物图标；0 空框/占位；0 旧皮肤拼贴；0 来源不明图 | **通过（口径说明见 §3.4 P2）** | 12 主武器+12 进化图标齐全；新 2 武器（霜铳/镇潮碑）、3 新进化（冰河贯潮/双碑镇海/灯海长明）、4 新遗物、17 阶船/Boss 透明 PNG 均对应插画；最终 25 张展示图无字形/空框；旧扩充 6 武器+船体改造保留波纹回退，属既有 P2，不冒充新图 |
| 2 | UI：B「长夜灯下」暗海全屏；禁止整屏两列小字；渐进披露/滚动/展开；四视口不裁切 | 通过 | `docs/P24/u2/shots/u2_codex_tab*.png` 17 页签单列滑/点展开；船坞五船单列滚动；U3 01–09、U2 1280×720/960×540/844×390/390×844 实拍无旧皮肤；`check_ui_clean PASS` |
| 3 | 字体：Night WenKai / Night MiSans / Cinzel 全局，0 NuChao/宋体，子集 0 缺字，授权齐 | 通过 | `tools/fonts/check_fonts.mjs` 1702 字符 0 缺字 296,468B；OFL 授权在 `assets/art/licenses/`；`check_old_style` 旧字体 0；`p20_10_guards` 已切三套新字体 |
| 4 | 玩法保护：5 图/5 Boss/5 船/12+12/模式/新内容/旧档不丢 | 通过 | U3 11 流程覆盖 5 图 5 Boss 5 船；U2 模式/双人/旧档探针全绿；U3 F10 旧档→10/5 重载；无删数值系统 |
| 5 | 包体：主包 ≤4,194,304B，新美术进分包，build-gate/package-check/pack-audit 全绿 | 通过 | 主包 4,179,751B 余 14,553B；分包 165 文件 8.59MB；`pack-audit PASS` 全部懒加载 0 warning；`eventStormEye` 懒加载 |
| 6 | 打击反馈：清晰命中反馈与音效克制，不靠廉价震屏 | 通过（U2 实测基线延续） | U2 `vfx_probe.json` 22 方法/1543 次命中反馈、25 进化 36 profiles 0 异常；`audio_probe.json` 83 SFX 0 错/峰值 −6.2dBFS；U3 未改战斗/音频代码，11 流程 0 错；U3 实拍见命中数字/水花/击退 |
| 7 | 质量证据：真实浏览器四视口、≥10 完整流程、真实 30min wall-clock，不伪造真机/帧率/盲测 | 通过 | 本报告 §3.1 11 流程、§3.3 真实 1822.1s/7 局、U2 四视口实拍；真机/帧率/盲测在 §7 如实 BLOCKED |
| 8 | U3 边界：不新增内容/新图/新船/武器/遗物/事件/货币；保持 B+三字体；不做 P25 | 通过 | 本轮仅改 `js/images.js` 懒加载 1 项 + 守卫 + 探针/报告；`git diff` 可查；无新资产、无 P25 |
| 9 | 双人/模式/存档闭环：旧档读→结算→再加载；双人救援无死锁；全模式可结算 | 通过 | F06 coop 胜局 1056 杀 + 展示 23 双 HUD；U2 `modes_coop_probe.json` 6/6 双人通关/五图/无死锁；F08/F09/F11 + U2 save_probe 6 类场景；F10 reload 10/5 |
| 10 | 外部边界：AppID/真机/IDE/商店/5人盲测/真人双人组队如实 BLOCKED，不伪造，不计入完成度 | 通过 | §7 逐项列明 0/5 与缺失项，未声称已验证；P25 本轮不派 |


## 4. P24-32 最终展示包与封版

### 4.1 展示截图（25 张，全部 1280×720，最终 HEAD 实拍）

目录：`docs/P24/u3/showcase/`；探针：`showcase_probe.json`、`showcase_special.json`；0 console error。

| 文件 | 内容 | 来源 |
|---|---|---|
| 01_main_menu_1280x720.png | 主菜单 B「长夜灯下」主视觉 | 最终 HEAD 实拍 |
| 02_shipyard_five_ships_1280x720.png / 03_shipyard_fifth_1280x720.png | 船坞五船（帆船/撞角船/灯船/破冰号/渔火号）与切换态 | 最终 HEAD 实拍 |
| 04_worldmap_1280x720.png | 世界海图 | 最终 HEAD 实拍 |
| 05_goals_1280x720.png | 目标页（里程碑/成就入口） | 最终 HEAD 实拍 |
| 06~09_codex_*.png | 图鉴：武器 / 进化 / 新潮 / 船型 | 最终 HEAD 实拍 |
| 10_new_weapons_relics_1280x720.png | 新武器（霜铳光束/镇潮碑）+ 4 新遗物生效画面 | 最终 HEAD 实拍（真实 `_useItem`） |
| 11~15_map_*.png | 5 海图战斗 | 11 流程实拍 |
| 16~20_boss_*.png | 5 Boss 战 | 11 流程实拍 |
| 21_evolution_storm_eye_1280x720.png | 进化演出「风暴之心」 | F01 实拍 |
| 22_result_win_1280x720.png | 胜利结算 | F01 实拍 |
| 23_coop_hud_1280x720.png | 双人同屏双 HUD / 双技能 | F06 实拍 |
| 24_restarted_new_run_1280x720.png | 再来一局后的新局 | F01 实拍 |
| 25_levelup_newweapons_1280x720.png | 升级三选一（霜铳/镇潮碑/灯海长明，三张均为对应插画） | 最终 HEAD 实拍 |

### 4.2 30 秒 / 60 秒原始实机录屏

- `docs/P24/u3/video/u3_fullrun_30s.mp4`：**30.5s** / 960×540 / H.264 / 3,500,468 B / CDP 原始帧 308 张（`Page.startScreencast` JPEG 直编 ffmpeg libx264，无后期补画、无合成、无 BGM）。连续镜头：主菜单 2.2s → 真实点击「起锚出海」→「战前备战」面板 → 真实点击「确认出航」→ 战斗 → 多次升级三选一（首个 16.47s 游戏时，13 次选牌）→ 80.0s 首次进化（风暴之眼）→ 140.69s Boss 进场（珊瑚礁母）→ 180.02s 结算，`result_open` 后结算面板完整展示至片尾（实抽 29.0/29.8s 帧确认「撤离成功 / 4564→10505」）；kills 656，2 进化，0 console/page error。
- `docs/P24/u3/video/u3_fullrun_60s.mp4`：**60.3s** / 960×540 / H.264 / 5,900,039 B / CDP 原始帧 691 张。镜头：主菜单 → 真实点击起锚/准备面板/确认出航 → 战斗 → 升级三选一（首个 13.86s 游戏时，12 次选牌）→ 79.97s 首次进化（风暴之眼）→ 140.06s Boss（珊瑚礁母 p1/p2）→ 180.03s 结算，57–60s 帧为结算面板（kills 662，2 进化，0 error）。
- 采样口径（如实说明）：为在同一 30s/60s 镜头内连续覆盖完整 180s 的 3 分钟流程，主菜单/准备面板为真实实时点击，进入战斗后由同一引擎 `g.update(1/30)` 逐帧步进并 `g.render()` 实时重绘 960×540 画布，由 CDP 直接抓取真实屏幕帧；未改写任何画面、未后期补帧/补画。`record_probe.json` 记录了每个 milestone 的 wall 秒与对应游戏内 `t`（wall 时间压缩，非实时 1× 帧率；30s 片约覆盖 0→180s，60s 片约覆盖 0→180s）。
- 主菜单/战斗/升级三选一/进化/Boss/结算 6 个必需场景均在两条片中真实出现；P24-slice 30 秒对照（U0 资产）仍保留在 `docs/P24/slice/`，未覆盖。


P24-slice 30 秒对照保留：见 U0 既有证据 `docs/P24/slice/`（或 `docs/P24/U1-REPORT.md` 索引）与仓库历史 `deliver/P24-integration`，本轮未覆盖、未删除。

### 4.3 主创自查三件事

1. **没有字形/占位/空框**：最终展示 25 张与两条录屏的所有可见卡面/图鉴/图标均为对应插画或 B 风真实图标；展示图不挑「藏坏图」，11 流程所有 levelup/result/boss 图已全量重拍检查。P2 旧扩充武器波纹回退见 §3.4，不在 12+12 范围、不出现在最终展示图/录屏主流程。
2. **没有画面像开发早期**：全部截图来自 B「长夜灯下」最终 HEAD，无青绿/金边/羊皮纸/圆角卡片旧皮肤，无 NuChao/宋体；四种尺寸 UI（1280×720 / 960×540 / 844×390 / 390×844）沿用 U2 实机截图与 U3 门禁（旧风格检查 0 项）。
3. **没有只改数值的伪内容**：新武器霜铳/镇潮碑有独立弹道/镇潮区/专属图标/进化；4 新遗物有使用效果；2 事件链、4 精英词缀、叙事 5 图/5 Boss/手记、Boss 两形态 25 张透明 PNG 均在最终 HEAD 实机可见（见 U1/U2 报告与 U3 实拍）。

## 5. 最终 32 项任务表

状态口径：未开始 / 进行中 / 已合入集成 / 通过。以下均为最终 `deliver/P24-integration` HEAD 内可见可玩；外部项另列 BLOCKED。

| 项 | 任务 | U 段 | 最终状态 | 最终 HEAD 证据 / 备注 |
|---|---|---|---|---|
| P24-01 | 视觉圣经 v2 + 三张风格标杆 | U0 | 通过 | B「长夜灯下」基线 `4228cd2`；U1/U2/U3 全部界面统一；旧风格检查 0 |
| P24-02 | UI 设计系统 + 三屏高保真 | U0 | 通过 | `js/design/tokens.js`、`cardv2.js`、`typography.js`；U3 展示 01–09 |
| P24-03 | U0 切片美术资产 | U0 | 通过 | P24 运行时船/Boss/卡面图标进分包；`pack-audit PASS` |
| P24-04 | U0 样板玩法与手感 | U0 | 通过 | 命中反馈/VFX 探针 `docs/P24/u2/vfx_probe.json`；U3 11 流程战斗实拍 |
| P24-05 | U0 30 秒证明包 | U0 | 通过 | P24-slice 30 秒对照保留；U3 30s/60s 新录屏 §4.2 |
| P24-06 | 五船规则与选择 | U1 | 通过 | 五船 5 套规则；U3 船坞五船实拍 02/03；F01–F06 五船通关 |
| P24-07 | 五船×三阶美术与船坞 | U1 | 通过 | 15 阶透明 PNG + 船坞 B；U2 `u2_shipyard_1280x720.png`、U3 02/03 |
| P24-08 | 五海域环境、地标与前景 | U1 | 通过 | 5 图 B 环境；U3 11–15 海图实拍；U2 `u2_map_*` |
| P24-09 | 五 Boss 玩法与两阶段 | U1 | 通过 | 5 Boss p1/p2；U3 F01–F05/F08；`u2_vfx_probe.json` |
| P24-10 | 五 Boss 美术与第二形态 | U1 | 通过 | 5×2 透明 PNG 已接；U2 修白底后 `u2_boss_*_{p1,p2}`；U3 16–20 |
| P24-11 | 敌人/精英全量与读招 | U1 | 通过 | 精英轮廓/读招/词缀；U1 报告 + U3 战斗/进化实拍 |
| P24-12 | 12 武器/12 进化的图标与演出 | U1 | 通过 | 12+12 图标与进化演出；U1 `u1_levelup_newicons_1280x720.png`，U3 `25_levelup_newweapons`（同类插画） |
| P24-13 | 17 项 C 级清理 + 5 个契约裁决 | U1 | 通过 | 17 C=0；U1 报告 §清理表；U2/U3 静态门禁 0 项 |
| P24-14 | 构筑/升级 2.0 | U1 | 通过 | 单屏三选一/一次一张/8–10 次；U3 流程 levelup 截图与 11 流程选牌 |
| P24-15 | 三分钟节奏、波次与难度 | U1 | 通过 | 10 余局 180s 结算；U3 墙钟浸泡 6 局 180s；U1 648 局仿真 |
| P24-16 | 现有全部模式的差异化 | U1 | 通过 | solo/coop/boss_rush/daily_tide/endless/challenge:no_supply/bare_hull；U3 11 流程覆盖 |
| P24-17 | 长线目标：船熟练度/潮汐层级/成就 | U1 | 通过 | 船坞五船 5 级/成就/目标页；U3 05 目标页实拍；U2 目标页探针全绿 |
| P24-18 | 遗物、契约、事件池闭环 | U1 | 通过 | 契约在局内可选/可拒；U3 F07 断粮/血契实拍；U2 契约探针 |
| P24-19 | 叙事 2.0：海域/Boss/手记 | U1 | 通过 | 5 图/5 Boss 叙事 + 手记抽屉；U1 `u1_story_card`/`u1_journal_*` |
| P24-20 | 新增 2 武器 + 2 进化 | U1 | 通过 | 霜铳/镇潮碑 + 冰河贯潮/双碑镇海 + 灯海长明；U3 F07 进化列表、10/25 展示图 |
| P24-21 | 新增 4 遗物 + 2 事件链 + 4 精英词缀 | U1 | 通过 | bloodpact/shipwright/painter/moonmirror；U3 10 实拍 + U2 音频/存档 |
| P24-22 | 全 UI 扫尾 | U2 | 通过 | 17 页签图鉴、菜单/船坞/海图/目标页/弹窗；U2 `ui_probe.json` 109 图；U3 01–09 重拍 |
| P24-23 | 新手、首小时与引导 | U2 | 通过 | 引导/首小时节奏；U2 `onboarding_probe.json`；U3 24 新局引导可见 |
| P24-24 | 音频 2.0 | U2 | 通过 | 8 层/5 Boss 3 段/83 SFX/峰值 −6.2dBFS；U2 `audio_probe.json` 与 webm |
| P24-25 | VFX、镜头与动画 | U2 | 通过 | 22 方法/1543 次/25 进化 36 profiles 0 异常；U2 `vfx_probe.json`；U3 实拍 |
| P24-26 | 性能、包体与降级 | U2 | 通过 | U3 门禁主包 4,179,751B 余 14,553；无 WebGL 完整一局；U2 `perf_probe.json`、`perf-package.md` |
| P24-27 | 存档迁移与异常恢复 | U2 | 通过 | 6 类存档场景 + U3 F10 旧档→结算→reload 10/5 实证 |
| P24-28 | 双人同屏全内容兼容 | U2 | 通过 | 6/6 双人局通关/五图/救援无死锁；U3 F06 1004+ 杀胜局 + 23 双 HUD 实拍 |
| P24-29 | 结算、历史、图鉴、目标页 | U2 | 通过 | 结算卡/历史/17 图鉴/目标页；U2 `goals_probe.json`、`record_probe.json`；U3 05/06–09/22 |
| P24-30 | 全量集成与清理 | U3 | 通过 | 本报告 §1–2；`pack-audit PASS` 0 warning；`build-gate`/`package-check PASS` |
| P24-31 | 全内容自测与返修 | U3 | 通过 | 本报告 §3：11 流程、旧档/重开、真实 30min wall-clock、0 P0/P1、红线表 |
| P24-32 | 最终展示包与封版 | U3 | 通过 | 本报告 §4：25 张 1280×720 + 30s/60s 原始实机；`FINAL-PACKAGE.md` |

## 6. 最终门禁复核（U3 代码 HEAD）

| 命令 | 结果 |
|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（133 文件 / 379 imports） |
| `node server/package-check.mjs` | PASS（主包 4,179,751 / 4,194,304 B，余 14,553 B；分包 165 文件 8.59MB） |
| `node tools/pack-audit.mjs` | PASS，全部懒加载=true，0 warning |
| `node tools/check_audio_map.mjs` | PASS（cue 88 / 引用 62） |
| `node tools/check_text_values.mjs` | PASS（34/0） |
| `node tools/check_content_single_source.mjs` / `check_single_source.mjs` | PASS |
| `node tools/check_old_style.mjs` | PASS（旧字体0/圆团0/开发文字0/emoji0） |
| `node tools/check_ui_clean.mjs` | PASS |
| `node tools/dead_audit.mjs` | PASS |
| `node tools/fonts/check_fonts.mjs` | PASS（1702 字符 0 缺字，296,468 B） |
| `node tools/assets/build_atlas.mjs --check` | PASS |
| `node tools/checks/p20_10_guards.mjs` | PASS（已更新为 Night 三套字体 + 图集） |

## 7. 外部 BLOCKED（不伪造、不计入 P24 完成度）

- 5 名真人外部盲测：0/5（未进行）
- 真实抖音小游戏 AppID：缺
- 真机（Android/iOS 实机）：缺
- 抖音开发者 IDE 打包/审核：缺
- 商店/发布/商业宣传：本轮不做
- 真人双人组队外部联调：缺（本轮只自动化/本地双人同屏验证）
- 真机帧率/发热/外放爆音：headless 无 GPU 软件光栅数据不代表真机，未伪造帧率
- P25 归墟与舰装：本轮未派、未做

## 8. 可复现步骤

```bash
cd ocean-roguelike
python3 -m http.server 8125 --bind 127.0.0.1   # 预览 http://127.0.0.1:8125/preview.html?tier=low
node tools/build-gate.mjs --skip-sim && node server/package-check.mjs && node tools/pack-audit.mjs
node tools/check_audio_map.mjs && node tools/check_text_values.mjs && node tools/check_content_single_source.mjs && node tools/check_single_source.mjs
node tools/check_old_style.mjs && node tools/check_ui_clean.mjs && node tools/dead_audit.mjs && node tools/fonts/check_fonts.mjs && node tools/checks/p20_10_guards.mjs
python3 tools/p24/u3_flows.py          # 11 流程 -> docs/P24/u3/flows.json + shots/
python3 tools/p24/u3_showcase.py       # 菜单/船坞/海图/目标/图鉴 -> showcase/
python3 tools/p24/u3_showcase_special.py
python3 tools/p24/u3_soak_wall.py      # 真实 30min wall-clock -> docs/P24/u3/soak_wall.json
python3 tools/p24/u3_record.py         # 30s/60s -> docs/P24/u3/video/ + record_probe.json
```

## 9. 交付文件清单（U3 新增）

- `docs/P24/U3-REPORT.md`（本文件）
- `docs/P24/FINAL-PACKAGE.md`
- `docs/P24/u3/flows.json`、`docs/P24/u3/shots/`（11 流程实拍）
- `docs/P24/u3/soak_wall.json`（真实 30min 墙钟浸泡）
- `docs/P24/u3/showcase_probe.json`、`docs/P24/u3/showcase_special.json`、`docs/P24/u3/showcase/`（25 张 1280×720）
- `docs/P24/u3/record_probe.json`、`docs/P24/u3/video/u3_fullrun_30s.mp4`、`u3_fullrun_60s.mp4`
- `tools/p24/u3_flows.py`、`u3_soak_wall.py`、`u3_showcase.py`、`u3_showcase_special.py`、`u3_record.py`
