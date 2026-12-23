# 06 · P25 集成验证报告

> 口径：本报告只记录本轮真实执行过的验证与真实观察到的结果，不把自动 bot、接口驱动或未执行项写成真人/真机结论。数据来自 `docs/P25/evidence/*.json`、`tools/p25/verify_*.py`、`tools/p25/matrix_runs.py`、`tools/p25/soak_wall.py`、`tools/p25/shots_p25.py`、`tools/p25/record_p25.py` 的最终一次运行。

## 1. 基线、分支与集成范围

- 基线：`deliver/P25-integration` @ `e41f73084186518422ad51b4b5daddfb4d514509`（已含 P24 U3 三个提交 `e718358`、`f89131b`、`e41f730`；P25 从该提交直接开工，未从 `main` 开工）。
- 交付分支：`deliver/P25-integration`；远端 `origin`（`https://github.com/Hangee-AI/ocean-roguelike.git`）。最终提交 SHA 见交付回复与 `git log -1`。
- 本轮范围：P25-01 ~ P25-28，共 28 项；不派 P25 之后内容。P24 旧内容/资产全部保留，不删不改名旧 ID；旧 UI 不恢复，继续使用 B「长夜灯下」冷暗海 + 暖灯金/朱红与 Night 字体。
- 主包边界：新 P25 代码全部放 `assets/art/code/`（分包），入口只做极小接线；主包最终精确 4,186,596 B / 4,194,304 B，余 7,708 B；任何主包 JS 再改必须重跑 `package-check`。

## 2. 验证矩阵（真实工具、真实结果）

| 编号 | 验证对象 | 工具 / 证据 | 结果（实测摘要） |
|---|---|---|---|
| V1 | 远征三图连航 | `tools/p25/verify_expedition.py` → `expedition_flow.json` | PASS。stage0 `abyss` → 胜后营地 `stage1`，携带 `broadside:1,tidehook:2,tidebrand:2`、遗物 `[grapple]`，`saved=true`；营地选随机遗物（本次 `补给遗物 · frostPearl`，不再写死 `abyssLantern`）；继续进入 `vortex`；中途退出入菜单并保留存档；`resumeExpedition` 进入 `guixu` stage2；通关结算 `resultActive=true,camp=false,savedCamp=null,ach_expedition_clear=true`。 |
| V2 | 渊眼 Boss | `verify_boss.py` → `boss_guixu.json` | PASS。`abysseye` HP 310，`moves=[gaze,cross,sector,abyssCollapse]`，`pattern=[gaze,cross,sector]`，`tideMove=abyssCollapse`，`p2thr=0.55`。P1 三招全部出现；P2 `sawRage/gotTelegraph/gotCollapse/tide/enraged` 全 true（hp=64）；击杀 `killed/state=dead/bossKilled`；结算记录 `p25_abysseye_slay`、`p25_guixu_clear`；首次发现卡 `map_guixu` 为阻塞卡（`blocking=true`）。 |
| V3 | 双人海王六王 | `verify_kraken.py` → `coop_kraken.json` | PASS。初始化 2 玩家；六王顺序 `reef→ice→village→graveyard→trench→abysseye`（珊瑚礁母/冰海巨鲸/焚村海妖/沉船缝合怪/裂谷之喉/渊眼·归墟之瞳）；救援验证 `wrecked=true,rescue=true,steps=191,p2Hp=58,p2Wreck=false`；六王全斩 `win=true,cleared=6,total=6`，逐王横幅含「斩王回血 30% / 三选一强化 / 六王通过」；最终 `resultActive=true,p25_kraken_clear=true,p25_abysseye_slay=true,players=2`。 |
| V4 | P25 系统全量 | `verify_systems.py` → `systems.json` | PASS。`summary` 七项全 true；15 舰装逐件 `equipped/applied/triggered` 全 true；10 遗物 effect true；3 条事件链（`tideBell`/`inkMarket`/`boneChart`）各 3 幕×2 选项、终幕 `chainDone` 写入且 `ok=true`；12 成就全部 exists/name；故事 p25 journal 15 条、海图图片 loaded；`images p25_ready=64`。 |
| V5 | 存档迁移与异常恢复 | `verify_saves.py` → `saves.json` | PASS。A：旧世界档补 `guixu`，保留 `lagoon cleared/clears=3/tide=2`；B：三个 P25 键写入坏 JSON 后回落默认并能开 solo 跑 60 帧进入 game；C：截断 world 档由 `__prev` 自动恢复 `recovered=true`；D：舰装 `tideCompass`、进度 `clears=8/wins=5`、成就跨 reload 保持；`errors=[]`。 |
| V6 | 20 局平衡矩阵 | `matrix_runs.py` → `matrix_runs.json`、`07-balance-matrix.md` | 完成。20 局 19 胜 1 负（run 11 `lantern/vortex` t=95.16s hp=-13 保留为高风险负样本）；覆盖 7 船 6 图 5 契约 15 舰装 10 遗物 4 敌 6 词缀；P25 两进化 `tidehook`/`tidebrand` 均出现；Boss 登场 19/20、二阶段 14/20、斩杀 13/20；归墟 7 局全胜，斩渊眼 3 局（run 1,2,17）。`summary.errors=0`。 |
| V7 | P24 遗留 20 图标补完 | `verify_icons.py` → `icons.json` | PASS。`p25ImgCount=64,imagesReady=64`；20 项旧图标（6 武器 + 6 evo + 8 hull）全部 `inP25_IMG=true` 且 `loaded=true`；`ok=true,errors=[]`。 |
| V8 | 最终多分辨率实机截图 | `shots_p25.py` → `shots.json` + `shots/` | PASS `ok=true,n=24,errors=[]`。4 分辨率 `1280x720 / 960x540 / 844x390 / 390x844` × 6 场景（主菜单、模式大卡、模式大卡底部、舰装坞装配页、舰装坞归墟页、归墟战斗）。 |
| V9 | 60 秒实机录屏 | `record_p25.py` → `record.json`、`video/p25_60s_gameplay.mp4` | 完成（打击手感追补后重录）。61.1s、960×540、20fps H.264、3,660,880 B、706 帧、`ffmpegError=""`；覆盖主菜单→模式大卡滚动/展开→舰装坞滚动/展开/装备→潮鸣号启航归墟→初见卡→归墟战斗（新武器/4 新敌/新词缀/渊眼 Boss/进化）→结算→远征营地大卡+选遗物；`battle` 统计 `kills=611,picks=13,evos=1,bossSeen=true,resultSeen=true,win=true,enemies=[choirEel,mirrorJelly,voidCod,anchorCrab],affixes=[lampDraw,hooker,mimic,sealstone,mirror],evolved=[tether]`；`camp={camp:true,stage:1,style:'abyss'}`，`errors=[]`。 |
| V10 | 30 分钟墙钟 soak | `soak_wall.py` → `soak_wall.json` + `soak_round_*.png` | 完成。`wallSec=1891.9`（31m32s），`roundCount=11`（rounds 0~9 完整，round 10 由 `cutAtTarget` 在 123.7s 主动截断，`allRoundsFinished=false`）；顶层 `errors=[]`、`consoleErrors=[]`、`loopErr=[]`；heap `24.75→24.33 MB`（32 采样）；`frames=75466,renders=75468,p25Sfx=1780`；renderMsAvg 均值约 24.5ms、p95 均值 34.2ms、p95 最大 56.3ms、峰值最大 158.7ms。**须如实区分**：round 0 的 `state.errors` 有 2 条 `g.xpOrbs is not iterable`，来自 soak wrapper 首次调用 `__u2bot.steer(g,q)` 时 `g.xpOrbs` 尚未初始化；后续 10 轮 0 条，顶层 0 条，不是游戏循环/控制台错误。 |
| V12 | 打击手感/命中音/屏幕稳定 | `tools/p25/verify_hit_feel.py` → `hit_feel.json`、`shots/p25_hit_feedback_fix.png` | PASS。实时路由 hit→normal、heavy、kill；离线同链路峰值 0.0964/0.1218/0.0966；实时战斗 maxShake=0/maxPunch=0/maxKick=0，hitSfxDelta=4、killSfxDelta=5、命中环渲染 51 帧；详见 `10-hit-feel-fix.md`。 |
| V11 | 静态门禁 | `/tmp/p25_final_gates.log` 全量重跑 | 见 `08-perf-package.md`：全部 PASS；`check:old_style` 在 UI 范围为 0 命中（全 js 历史命中 66 处，非本轮 UI 新增），`check_ui_clean` 132 JS 0 命中。 |

## 3. 本轮实际修复的集成问题（不是纸面完成）

1. **舰装船型匹配 bug**：`p25ApplyLoadout` 早期按 `shipIdx` 判断槽位，导致帆船/撞角专属件在 7 船切换后未正确回填/生效；改为按 `shipId` 的 `sail` / `ram` / `lantern` / `ice` / `trawl` / `ship_tidesong` / `ship_whalebone` 匹配，V4 15 件全部 `applied/triggered=true`，`evidence/systems.json → refits` 可复查。
2. **归墟海图图片缺失**：`P25_IMG` 中 `mapGuixu` 指向的 `assets/art/p25/boss/mapGuixu.png` 曾未落盘，导致 `imagesReady` 缺 1；补齐 1 张图片后 `p25ImgCount=64,imagesReady=64`（V7）。
3. **模式计数包含空槽**：`window.__P25.counts().modes` 曾把 9 个真实模式算进 11 个槽位（含空项），修正为 `menu.modes.filter(m=>m&&m.id).length`，界面 9 张大卡与账本一致。
4. **截图脚本两个错误（仅测试工具，不影响游戏）**：① `__P25.ui.hub` 才是舰装坞状态对象；② 战斗截图前必须关掉 levelup 面板/淡出层并清零 `pendingLevels/xp`，否则战斗图被「卡牌教学·三选一」遮住。修复后 24 张全部干净。
5. **录屏脚本两处回退（测试工具，已如实记录）**：`hub_startGuixu` 的点击坐标未命中，脚本回退调用接口 `_launchGuixu`；远征营地段由真实 `_startMode(g,'expedition',true)` 启动后调用 `_finishRun(true)` 进入营地展示。录屏为实机连续帧、无后期补画；战斗段用引擎逐帧时间压缩在 60s 内跑完 180s 流程，UI 段为真实滚轮与点击。该口径不冒充纯手动完整 60 秒。
6. **文档与运行时对账**：以 `tools/p25/matrix_runs.py` 与 `verify_*.py` 导出的真实数据校对前六份文档，把事件链三幕名、12 成就名称、16 音效 ID 修正为运行时精确 ID（见 `00-content-bible.md`、`02-content-ledger.md`）。历史派单的 18 主动+13 被动/40 成就与基线实际（20 主动+11 被动/49 成就）不一致，按派单「真实账本为准、不删旧内容」写成 22 主动+11 被动=33 键、61 成就，并保留差异说明。

## 4. P0 追加质量（本轮实装与验证）

| 项 | 实现 | 证据 |
|---|---|---|
| 攻击不卡帧 | `hitstop` 恒 0（P25 路径不再叠加冻结帧），命中改即时伤害数字/火花/低通音；渲染合并与对象池限制同屏分配 | `05-discovery.md`、soak V10（renderMs p95 均值 34.2ms）；`p25game.js` hitstop 分支 |
| 特效光圈/光线 | 归墟涡眼、刻潮猎印、渊眼凝视/十字/扇面/渊塌、潮鸣钟、鲸骨齐射、词缀触发、遗物激活均有预警圈+实体光效；低饱和冷暗海配色、克制加色 | V2/V3/V9；`p25core.js`、`p25game.js` |
| 怪物逻辑与辨识度 | 4 新敌各有角色（反射/拖拽/增幅/吞光）与独立轮廓、读招前摇、颜色/运动差异；渊眼 4 招明确阶段与潮汐技；新词缀/E 精英有独立标记 | `00-content-bible.md §7`、V2、V4 |
| 首次出现说明 | `p25_seen_v1` 去重；海图阻塞卡（必须点确认）、敌/词缀/Boss 非阻塞卡 6 秒自动收卡；前 3 次升级至少 1 张 P25 卡 | `05-discovery.md`；V2 `discovery_first`；V8 `p25_guixu_intro_card.png` |
| UI 不密铺 | B 长夜灯大卡：模式 9 张单列大卡（滚动条+翻页指示+大按钮「启航」）；舰装坞单列大卡滚动、点击展开装备；图鉴/手记沿用 B 滚动与点击展开；字号/留白/行距加大 | V8 24 张 4 分辨率（含 844×390 与竖屏 390×844）目检无密铺/无裁切；`p25_menu_*.png`、`p25_modes_*.png`、`p25_hub_refit_*.png` |
| 音效不吵有压迫感 | 2 首低频氛围乐句 `p25_music_guixu`（gap 8.6s，36.71Hz 持续音+龙骨心跳+远钟）与 `p25_music_expedition`（gap 7.4s）；全局 highshelf 3000Hz -6.5dB；旧音乐/环境层在 P25 音乐激活时压低 duck；16 个音效全正弦/三角+低通噪声、带 throttle、峰值 ≤0.105、无 saw/square | `p25core.js` `P25_SFX/GRAPH/PHRASES/installAudio`；V10 `p25Sfx=1780`；静音/循环/duck 实机检查见 08 |

## 5. B「长夜灯下」保留核查

- 旧 UI 不恢复：`check_old_style.mjs` UI 范围 0 命中；菜单/模式/船坞/图鉴/升级卡/结算均为 B 暗海+暖灯金/朱红+Night 字体。
- 现有命中反馈与音效保留：旧武器与旧音效调用点未删；P25 只在其上追加新 cue 并统一低频总线；`check:audio` 88 cue/62 调用点 PASS。
- P24 内容/资产不删：`02-content-ledger.md` 对账 33 键/27 进化/29 遗物/61 成就/7 船等；P24 20 项旧图标在 `P25_IMG` 内补齐（V7）。
- 字体：`check:fonts` 1702 字符、0 缺字、字体合计 296,468 B，未改选型。

## 6. 已知内部口径与限制（必须随交付保留）

1. `coop_kraken` 底层 `g.mode.id` 仍返回 `boss_rush`（底包 BossRushMode 包装 CoopMode 的硬编码）；游戏内模式名、入口、UI、成就与记录均由 `_p25ModeOverride` 标识正确。未为本字符串改底包以免影响主包余量，列为已知内部口径。
2. 远征为固定三图 `沉船深渊 abyss → 裂谷涡流 vortex → 归墟 guixu`，不是自由选三图；`03-modes-rules.md` 已写死。
3. 20 局矩阵由自动 bot 执行，定向注入舰装/遗物/契约以覆盖全部内容，**不能**当真人自然选取率/长期支配证明；`07-balance-matrix.md` 已列为 P2 后续真人试玩项。run 11 失败作为高风险负样本保留，未剔除。
4. soak round 0 的 2 条 `state.errors` 来自测试 wrapper 首次 `steer` 的 `xpOrbs` 初始化，不是游戏报错；顶层错误为 0。soak 第 11 轮由目标时长主动截断（`allRoundsFinished=false`），不是崩溃。
5. 外部未执行项：5 人真人盲测、真实抖音 AppID、真机、抖音 IDE、商店/发布、真人双人组队均 BLOCKED（缺少对应外部环境/账号/真人），不在本轮伪造完成。
6. 录屏中的接口回退与时间压缩见 §3-5；真实操作截图与录屏均已交付路径，不用生成图冒充实机。