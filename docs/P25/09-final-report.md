# 09 · P25「归墟与舰装」最终交付报告

> 交付基线：`deliver/P25-integration` @ `e41f73084186518422ad51b4b5daddfb4d514509`（已含 P24 U3 三提交）。本轮在该基线上完成 P25-01 ~ P25-28 共 28 项，全部留在唯一分支 `deliver/P25-integration` 并推送 `origin`。最终提交 SHA 以交付回复和 `git log -1 deliver/P25-integration` 为准；后续文档勘误提交不改变功能内容。
>
> 口径声明：所有“PASS/实测”均有脚本或门禁原始输出支撑；自动 bot、接口驱动、无头 Chromium 的结论不冒充真人、真机或抖音 IDE 验收；未执行项在 §5 如实列 BLOCKED。

## 1. 用户追加 P0 质量项结论

| 用户要求 | 本轮结论 |
|---|---|
| 攻击不要卡帧、要流畅、打击手感好 | P25 路径 `hitstop` 恒 0；**追补修复**：命中/击杀统一低中频冲击音（压缩器后峰值 0.096/0.122/0.097），相机抖动/缩放脉冲全部清零（实时战斗 maxShake=0/maxPunch=0/maxKick=0），改由闪白+局部命中环+小幅受击后挫反馈；详见 `10-hit-feel-fix.md`、`evidence/hit_feel.json`。30 分钟 soak 顶层 0 错误，heap 24.75→24.33 MB，renderMs p95 均值 34.2ms（无头环境，非真机承诺） |
| 升级优化特效、光圈光线；怪物有逻辑、有辨识度 | 4 新敌（反射/拖拽/增幅/吞光）独立轮廓与读招；渊眼 4 招分阶段与潮汐预警圈/光效；新词缀、舰装、遗物均带触发光圈/光线，冷暗海低饱和；V2/V4/V9 实测 |
| 地图里的东西第一次出现要有说明 | `p25_seen_v1` 去重；海图阻塞卡、敌/词缀/Boss 非阻塞 6 秒自动卡、前 3 次升级至少 1 张 P25 卡；V2 `discovery_first`、V8 `p25_guixu_intro_card.png`、`05-discovery.md` |
| 不要密铺小字、要滚动/滑动/点击展开、发售级克制排版 | B「长夜灯下」大卡：模式 9 张单列大卡+滚动条+启航大按钮；舰装坞单列大卡滚动+点击展开+装备；图鉴/手记沿用 B 滚动与展开；4 分辨率（含 844×390 与 390×844 竖屏）24 张实机截图目检无密铺无裁切 |
| 音效太吵、没有压迫感 | 2 首低频暗海氛围曲（36.7Hz/43.65Hz 持续音+心跳+远钟+低通噪声）；全局 highshelf 3000Hz -6.5dB；旧音乐/环境层 duck；16 音效全正弦/三角+低通噪声、带节流、无锯齿方波；**追补**：`hit`/`kill` 改走独立 `HIT_IMPACTS` 冲击音并绕过 sfx 8 声部上限，P25 武器开火补中频泛音，修复实战没打击音；soak `p25Sfx=1780` |
| 保留 B 长夜灯、新字体、现有命中反馈与音效；不恢复旧 UI | 保留；`check:old_style` UI 范围 0 命中，`check:fonts` 0 缺字，`check:audio` 88 cue/62 调用点 PASS；旧内容不删（`02-content-ledger.md`） |

## 2. P25-01 ~ P25-28 逐项状态表

状态说明：**DONE** = 代码/内容落地且有运行或门禁证据；**DONE（口径说明）** = 功能完成但存在如实记录的口径/限制。

| 项 | 内容 | 状态 | 落地位置 | 证据 |
|---|---|---|---|---|
| P25-01 | 总蓝本 | DONE | `docs/P25/00-content-bible.md` | 命名/一句话规则/决策改变/世界观/总表 |
| P25-02 | 舰装规则 | DONE | `docs/P25/01-refit-rules.md`、`p25game.js p25ApplyLoadout` | 15 件逐项触发/反馈/联动/代价；V4 15/15 applied+triggered |
| P25-03 | 远征/双人海王规则与入口 | DONE（口径说明） | `docs/P25/03-modes-rules.md`、`p25ui.js`、`p25game.js` | 模式大卡第 3/4 张 + 舰装坞远征页；V1、V3、V9；远征为固定三图 |
| P25-04 | 账本、去重与范围锁 | DONE | `docs/P25/02-content-ledger.md` | 实际运行口径 6 图/6 Boss/7 船/33 键/27 进化/29 遗物/8 契约/9 模式/61 成就/16 鱼/19 词缀/47 日志/15 舰装/11 事件链入口；解释与派单旧数字差异，不删旧内容 |
| P25-05 | 归墟海图场景 | DONE | `worlddata.js` 运行时加 `guixu`、`MAPS.guixu.img='mapGuixu'`、`assets/art/p25/boss/mapGuixu.png` | V4 `story.guixu_region/map_entry/map_img_loaded=true`；V7 `imagesReady=64`；首次进入阻塞卡 |
| P25-06 | 关卡潮眼 | DONE | `p25core.js ensureGuixuRegion`、UI 发现队列 | V2 `discovery_first={key:map_guixu,kind:map,blocking:true}`；V8 初见卡截图 |
| P25-07 | 渊眼玩法 | DONE | `p25game.js installBoss`、`p25data.js BIOME_BOSSES.abysseye` | V2：HP 310、4 招、P1 三招、P2 渊塌/潮汐/狂暴、击杀与成就 |
| P25-08 | 渊眼美术演出 | DONE | `assets/art/p25/boss/`（2 态）+ 预警圈/光效 | V2 阶段/招式触发；`shots/p25_boss_abysseye_p1.png`、`p25_boss_abysseye_p2.png`、`p25_boss_kill.png`；V8 战斗图 |
| P25-09 | 潮鸣号/鲸骨号规则 | DONE | `p25data.js` 船定义与规则 `tidesong_bell/whalebone_volley`、`p25core/game` | V4 counts.ships=7；V6 矩阵覆盖 7 船；成就 `p25_tidesong_win`/`p25_whalebone_win` 存在 |
| P25-10 | 两船美术与船坞 | DONE | `assets/art/p25/ship/`、准备面板 7 船分页、船坞展示 | V8 `p25_menu_*.png`、`p25_hub_refit_*.png`；`verify_icons` 船体图加载 |
| P25-11 | 引潮钩/刻潮弩与 2 进化 | DONE | `p25data.js P25_WEAPONS/P25_EVOS`、`p25game.js p25WeaponTick` | V6 `evolutions` 含 `tidehook/tidebrand`；V9 `evolved=[tether]`；V4 图鉴条目 |
| P25-12 | 武器美术/特效 + 旧 P2 图标补齐 | DONE | `assets/art/p25/icons|items/`、特效绘制 | V7 `p25ImgCount=64,imagesReady=64`；20 项旧图标（6 武器+6 evo+8 hull）全 `inP25_IMG` 且 loaded |
| P25-13 | 十件遗物 | DONE | `p25data.js P25_ITEMS`、`p25game.js grantRandomRelic/p25UseItem` | V4 `relics_ok=true`，10 件 effect true；V6 10 件均被覆盖生效 |
| P25-14 | 三条事件链 + 五个契约 | DONE | `p25data.js RUN_EVENTS`、`p25game.js installContracts` | V4 3 链各 3 幕×2 选项、终幕 `chainDone`、`ok=true`；5 契约在 V6 覆盖，契约/成就/图鉴注册齐全 |
| P25-15 | 4 新敌 + 6 新词缀 | DONE | `p25data.js P25_ENEMIES/P25_AFFIXES`、`p25game.js/p25core.js` | V4 `enemies_ok/affixes_ok=true`；V6 4 敌/6 词缀全覆盖；V9 `enemies=[choirEel,mirrorJelly,voidCod,anchorCrab]`、`affixes=[hooker,lampDraw,mimic,tideHeart]`（`hooker` 为运行时沿用的引灯 flag 口径）；`05-discovery.md` 有首次说明 |
| P25-16 | 投放与旧图接入 | DONE | `p25game.js p25InjectChoices/p25DiscoveryScan`、旧 5 图 + guixu | `05-discovery.md` 投放表；V6 20 局覆盖 6 图；V10 soak 含旧 `lagoon/abyss` 回退局 |
| P25-17 | 舰装实现与七船适配 | DONE | `p25game.js p25ApplyLoadout`、`p25core.js` | V4 15/15 `equipped/applied/triggered`；修复 `shipId sail/ram` 匹配 bug；V5 舰装持久化 |
| P25-18 | 舰装 UI + 旧 hull 图标 | DONE | `p25ui.js` 舰装坞（单列大卡滚动/点击展开/装备）、8 hull 图标 | V8 `p25_hub_refit_*.png` 4 分辨率 + `p25_hub_guixu_*.png`；V7 8 hull loaded；V9 舰装坞展开/装备实机段 |
| P25-19 | 远征实现 | DONE（口径说明） | `p25game.js onExpeditionWin/p25CampPick/p25CampContinue/p25CampExit/resumeExpedition`、`p25ui.js _paintExped/_campHot` | V1 全流程 PASS；V9 营地三选一大卡+选遗物；固定 `abyss→vortex→guixu` 已写死 |
| P25-20 | 双人海王六王实现 | DONE（口径说明） | `p25game.js`、`coop` 包装 | V3 2 玩家、救援、六王全斩、结算双成就；内部 `mode.id='boss_rush'` 为底包包装口径 |
| P25-21 | 熟练度/层级/成就 | DONE | `p25data.js` 注册 `SHIP_MASTERY` 两船 5 级、12 成就、进度/解锁 | V4 12 成就 exists/name；V5 进度 `clears=8/wins=5`、成就跨 reload 保持；解锁依赖累计通关/胜场 |
| P25-22 | 故事/图鉴/结局 | DONE | `p25data.js` STORY_CARDS、p25 journal 15 条、图鉴注册 | V4 `story.map_entry/wstory_intro/wstory_clear/story_order=true`、`journal_p25=15`、`map_img_loaded=true`；V7 图鉴图片 64/64 |
| P25-23 | 2 新音乐 + 16 新音效 | DONE | `p25core.js P25_MUSIC/P25_SFX/P25_PHRASES/installAudio` | §4 音频总线表；V10 `p25Sfx=1780`；`check:audio` PASS；录屏可播放 |
| P25-24 | 全内容集成入口可达 | DONE | 模式大卡/舰装坞/图鉴/发现队列 | V8 24 张 4 分辨率；V9 连续录屏；V6 20 局覆盖；`dead_audit` 132 模块可达 |
| P25-25 | 平衡矩阵 | DONE（口径说明） | `tools/p25/matrix_runs.py`、`docs/P25/07-balance-matrix.md` | 20 局 19 胜 1 负、errors=0，覆盖 7 船 6 图 5 契约 15 舰装 10 遗物 4 敌 6 词缀；≥3 流派；bot 非真人 |
| P25-26 | 性能包体与分包 | DONE | `server/package-check.mjs`、`tools/pack-audit.mjs`、`docs/P25/08-perf-package.md` | 主包 4,186,596/4,194,304 B（余 7,708 B）；分包 232 文件 15.06 MB；全门禁 PASS；30 分钟 soak PASS（含口径说明） |
| P25-27 | 存档迁移与兼容 | DONE | `p25core.js installWorldSave/readJson/writeJson`、`p25game.js captureCarry/readCamp` | V5 A/B/C/D 全 PASS：旧档补 guixu 保留旧进度、坏 JSON 回落默认可开局、截断档 `__prev` 恢复、舰装/进度/成就跨 reload 保持 |
| P25-28 | 最终包实机展示 | DONE（口径说明） | `docs/P25/shots/` 24 张 + 新旧专项图、`docs/P25/video/p25_60s_gameplay.mp4` | `shots.json` ok true n=24；`record.json` 61.1s/706 帧/errors=[]；见 §3、§6 |

## 3. 自测数据速览

| 项目 | 结果 |
|---|---|
| 远征三图连航 | PASS：abyss→camp→vortex→exit/resume→guixu→result；`p25_expedition_clear=true` |
| 渊眼 Boss | PASS：HP 310；P1 三招、P2 狂暴+渊塌+潮汐；击杀 `p25_abysseye_slay/p25_guixu_clear` |
| 双人海王六王 | PASS：2 玩家、救援 191 步、6/6 王斩、结算 `p25_kraken_clear=true` |
| 系统全量 | PASS：15 舰装/10 遗物/3 链/12 成就/15 日志/64 图全 ready |
| 存档迁移 | PASS：4 场景、errors=[] |
| 20 局平衡矩阵 | 19 胜 1 负（run 11 负保留）；errors=0；归墟 7 局全胜；斩渊眼 3 局 |
| 30 分钟 soak | wall 1891.9s、11 轮、顶层 errors=[]/consoleErrors=[]/loopErr=[]；heap 24.75→24.33MB；frames 75466/renders 75468/p25Sfx 1780；round 0 wrapper steer 的 2 条 `xpOrbs` 已解释 |
| 主包 | 4,186,596 / 4,194,304 B（余 7,708 B）；227 文件 3.99 MB |
| 分包 | 232 文件 15.06 MB；P25 新增 `assets/art/p25/` 62 文件 约 6.5 MB，lazy |
| 静态门禁 | package-check / pack-audit / build-gate(--skip-sim) / check:text / assets:check / check:fonts / check:audio / check:p20-guards / check_ui_clean / check_old_style / dead_audit 全 PASS |
| 截图 | 4 分辨率 × 6 场景 = 24 张；`shots.json ok=true, errors=[]` |
| 录屏 | 61.1s、960×540、20fps H.264、3,660,880 B、706 帧、`errors=[]`；内容见 06 §2 V9 |

## 4. 截图与录屏（真实交付物）

- 最新主展示 24 张：`docs/P25/shots/p25_{menu,modes,modes_bottom,hub_refit,hub_guixu,battle_guixu}_{1280,960,844x390,portrait390}.png`
- 专项图：`p25_guixu_intro_card.png`（初见阻塞卡）、`p25_boss_abysseye_p1.png`、`p25_boss_abysseye_p2.png`、`p25_boss_kill.png`、`p25_exp_camp.png`、`p25_kraken_win.png`、`soak_round_0..10.png`
- 录屏：`docs/P25/video/p25_60s_gameplay.mp4`；证据 `docs/P25/evidence/record.json`
- 说明：截图来自真实 `preview.html?seed=...&tlm=off&tier=low` 实机；录屏为实机连续帧、无后期补画；其中 `hub_startGuixu` 坐标未命中后回退接口 `_launchGuixu`，营地段通过真实 `_startMode('expedition')` 启动后 `_finishRun(true)` 进入展示，战斗段时间压缩，均已在 06 §3/§6 写明。

## 5. 剩余问题与 BLOCKED

### P0 / P1
- **无未关闭的 P0/P1**（代码级、内容级、性能稳定性、包体硬上限、存档兼容、旧 UI 禁止项均通过脚本/门禁/实机截图验证）。

### P2 / 后续
1. 5 人真人盲测与真人双人组队（**BLOCKED**：无真人样本/外部组织）。
2. 真实抖音 AppID、抖音 IDE、真机 Android/iOS、商店/发布流程（**BLOCKED**：无账号/真机/发布环境）。
3. 真机 profiler 与声学仪器测得分贝（**BLOCKED**：当前仅无头 Chromium 数据、代码参数与实机回放判断）。
4. 自动矩阵的定向注入不能证明自然选取率与长期支配；需真人长线试玩统计（`07-balance-matrix.md` 已列）。
5. `coop_kraken` 内部 `g.mode.id='boss_rush'` 口径（底包硬编码；不影响 UI/成就/记录，未改以保主包余量）。
6. 主包余量仅 7,708 B；后续新增任何主包字节需先清理或外移，禁止把 P25 分包代码搬入主包。
7. `build-gate --skip-sim` 的重编译/console 扫描与全量模拟器回归未跑（SKIPPED），语法与模块图已过。
8. round 0 soak wrapper `steer` 的 2 条 `xpOrbs` 报错属测试脚本首帧初始化，不属游戏运行错误；已在报告保留原文以便复查。

## 6. 启动 / 旧档 / 文件清单

### 启动
- 仓库：`https://github.com/Hangee-AI/ocean-roguelike`，分支 `deliver/P25-integration`。
- 本地静态服务：`cd ocean-roguelike && python3 -m http.server 8125 --bind 127.0.0.1`，打开 `http://127.0.0.1:8125/preview.html?seed=20261223&tlm=off&tier=low`。
- 入口：主菜单 →「选择航程」大卡（9 张，滚动/点击展开/启航）；舰装坞入口在菜单/模式内（舰装页与归墟/远征/海王页）；模式大卡第 3/4 张为远征与双人海王试炼。
- 存档：`localStorage`；旧世界档自动补 `guixu` 与 P25 默认键，不覆盖 `lagoon` 等旧进度；坏 JSON 回落默认；截断档从 `__prev` 恢复；清档只清当前存档不影响其他用户文件（本轮未改用户文件）。

### 主要新增/修改文件
- 入口接线（主包极小改动）：`game.js`、`js/game.js`、`js/actions.js`、`js/archive.js`、`js/content.js`、`js/longline.js`、`js/mapgen.js`、`js/menu.js`、`js/modes.js`、`js/result.js`、`js/runEvents.js`、`js/ship.js`、`js/worldgame.js`、`tools/pack-audit.mjs`。
- P25 代码（分包）：`assets/art/code/p25.js`、`p25data.js`、`p25core.js`、`p25game.js`、`p25ui.js`。
- P25 素材（分包）：`assets/art/p25/{boss,ship,enemy,icons,refit,items}/` 共 62 文件。
- 工具：`tools/p25/{verify_expedition,verify_boss,verify_kraken,verify_systems,verify_saves,verify_icons,verify_hit_feel,matrix_runs,shots_p25,record_p25,soak_wall}.py`。
- 文档：`docs/P25/{00-content-bible,01-refit-rules,02-content-ledger,03-modes-rules,05-discovery,06-integration-report,07-balance-matrix,08-perf-package,09-final-report,10-hit-feel-fix}.md`。
- 证据：`docs/P25/evidence/{expedition_flow,boss_guixu,coop_kraken,systems,saves,matrix_runs,soak_wall,shots,record,icons,hit_feel}.json`。
- 截图/录屏：`docs/P25/shots/*.png`、`docs/P25/video/p25_60s_gameplay.mp4`。
- 未提交任何临时脚本、`/tmp` 文件、`__pycache__`、PAT 或凭据；文档不改动主包运行时代码。