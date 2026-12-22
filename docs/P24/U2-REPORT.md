# 怒潮孤帆 · P24 U2 下一轮交付报告（P24-22~29）

日期：2026-12-22
分支：`deliver/P24-integration`
基线：`9a790d2e`（U1 集成头；唯一集成分支，未开并行分支）
最终提交：`deliver/P24-integration` HEAD（功能与证据提交 `cad9654a708d3ec3c451be1decaa5f3242c4679c`，随后一条 docs 提交回填本 SHA）
外部阻塞：5 名真人外部盲测 0/5、真实抖音 AppID、真机、抖音 IDE、商店/发布均缺，如实标 **BLOCKED**，未伪造；P25 按要求未启动。
本轮边界：不新增地图/船/模式/货币/武器/遗物/事件；保持 B「长夜灯下」、Night WenKai / Night MiSans / Cinzel、命中反馈与收敛音效。

## 0. 本轮结论

P24-22~29 八项内部质量收口均已完成并可玩可回，U1 报告里的内部缺口已逐条关闭（见 §2）。最终树通过 `build-gate --skip-sim`、`package-check`、字体/旧皮肤/音频/死代码/单源审计。主包 **4,179,734 B（余 14,570 B）**，分包 8.59 MB。真实浏览器/真实游戏循环产出 UI 三档截图、五图五 Boss p1/p2 实拍、VFX/性能/存储/双人/音频/录屏证据；外部 BLOCKED 单列 §6。

## 1. P24-22~29 逐项状态

| ID | 状态 | 交付与实测证据 |
|---|---|---|
| P24-22 全 UI 扫尾 | ✅ 内部通过 | `tools/p24/u2_ui_probe.py` → `docs/P24/u2/ui_probe.json`：主菜单、准备、海图、船坞（双 Tab）、图鉴（17 页签）、每日、今日、更多、设置全部能进能回，导航错误 0；1280×720/960×540/844×390 截图 109 张于 `docs/P24/u2/shots/u2_*.png`（`u2_menu/worldmap/shipyard/codex/settings/modes/daily/history/board/more/prep/hud/levelup/result_<vp>.png`）；图鉴 17 页签逐页实拍 `u2_codex_tab00..16_1280x720.png`，单列滚动、无两列小字罗列。目视复查 1280/960/844/390 无裁切/重叠/空框；`check_ui_clean` PASS（0 开发文字/英文，7 关键界面全接 tokens+components）。 |
| P24-23 新手、首小时与引导 | ✅ 内部通过 | `tools/p24/u2_onboarding_probe.py` → `docs/P24/u2/onboarding_probe.json`：首局 onboarding active=true；3s 面板内可见船/鱼群/摇杆；6.05s 一条操作提示（拖动/侧舷自动开炮/冲撞免伤/大招无敌），18.02s 一条目标提示（2:50 撤离），不挡操作；首升级 **17.52s ≤25s**；首局完整到结算（152.3s，负，575 杀，Lv10）；第二局 firstRun=false、不重复 6s/18s 提示、换船生效、27.65s 首升级、180s 通关；第三局继续保留 `novice` 长线提示；无强制长文/CG。 |
| P24-24 音频 2.0 | ✅ 内部通过 | `tools/p24/u2_audio_probe.py` → `docs/P24/u2/audio_probe.json`，`errors=[]`。8 层实测均触达（menu/calm/rise/clash/boss/boss2/danger/result，峰值 0.472–0.991）；5 Boss×识别/阶段/击杀齐（`bossRise_* / bossPhase_* / bossKill_*`）；进化短乐句 `evolve/evolveSting`；83 次 SFX 触发 0 error，UI 主按钮/升级/结算/失败/升级卡成品音色；音量 100%/50%/关闭、警告 duck、失焦 suspend/恢复均验证；无静音段、无削波（最高峰值 −6.2 dBFS）。实录音频：`docs/P24/u2/audio/u2_{menu_theme,music_layers,boss_cues,evolve_phrase,sfx_set}.webm`（时长 3.96/14.34/16.26/3.84/51.42s）。`check_audio_map` PASS（cue 88 / 引用 62）。 |
| P24-25 VFX、镜头与动画 | ✅ 内部通过 | `tools/p24/u2_vfx_probe.py` → `docs/P24/u2/vfx_probe.json`，`errors=[]`：72s 战斗 217 杀，22 个公开 VFX 方法共调用 **1543 次**（splash352/shock71/ultBurst1/afterimage270/hit292/fire175/tetherBind28/familyMuzzle191/dash23/oilSpray26/ricochetThrow24/blood26/depthBoom20/surgeStart3/levelUp4/shipImpact7/wood8/boom15/pierce1/ricochetHit2/markBurst3/cleaverSlash1）；低/中/高档命中计数与击杀 225；8 个低频入口直接补测；18 kind×base/branch=36 profiles / 25 EVOLUTIONS / 260 active 粒子 0 异常。镜头上限实测 shakeCap16 / kickCap4 / punchCap0.08、camClamped=true、关闭震屏归零。低配演化粒子 127→26（降 79.5%），低配继续推进无异常。五图实拍 `u2_map_*_1280x720.png`；五 Boss 两形态实拍 `u2_boss_{lagoon,strait,abyss,vortex,isles}_{p1,p2}_1280x720.png`（p1 常态、强制压到 50% 阈值线内侧触发真实 `_enrage` 得 p2，tide 均 true，p2 用独立立绘；已清理过场遮幅，完整 Boss 战斗与 HUD 可见）。 |
| P24-26 性能、包体与降级 | ✅ 内部通过（wall-clock 限制见下） | `tools/p24/u2_perf_probe.py` → `docs/P24/u2/perf_probe.json`；详见 **`docs/P24/perf-package.md`**。主包 4,179,734/4,194,304 B（余 14,570 B）；分包 8.59 MB；首屏 1270.8ms（无 GPU）；五图预烘 57.3–83ms；真实 RAF 高/低档因 headless 软件光栅为 3.5/8.9 fps，但 update 仅 0.5–3.6ms，低档 renderScale0.62/fxTier0 相对高 +2.5×；无 WebGL 完整一局 180.02s/608 杀到结算并真实出图 `u2_nowebgl_result_960x540.png`；30 分钟等效浸泡 10 局×180s=1800.2 游戏秒、全 finished、0 错误，强制 GC 后堆 14.29→23.05 MB 稳定。**口径限制：30 分钟为游戏内 1800.2s 模拟等效，不是真实 wall-clock；帧数为无 GPU headless，不作真机帧率。** |
| P24-27 存档迁移与异常恢复 | ✅ 内部通过 | `js/career.js` SAVE_VERSION 5→6（recent 新增船/武器/进化/遗物/Boss/事件字段，旧记录缺省为空不丢），`js/storage.js` schema 同步；`tools/p24/u2_save_probe.py` → `docs/P24/u2/save_probe.json`，`errors=[]`。A：旧 `ocean_*` v3+meta v1 可读（runs8/wins4/meta relics120），再记录保留旧数据并写 v6 新字段；B：career v5 无 archive → 迁移后 runs5→6、wins2→3；C：archive v1 与 career v5 冲突 → 保留旧武器/进化并合并新增（runs8→9，霜铳/镇潮碑/冰河贯潮保留）；D：截断且有 prev → 自动恢复并提示 recovered；E：无 prev 坏档 → 备份保留、红色通知、不崩，菜单可见 `u2_corrupt_notice_1280x720.png`；F：新武器/遗物/图鉴/熟练度/潮汐/成就/长期存档跨 reload 保留；升级/结算/双人中退可回菜单重开，无不可恢复态。 |
| P24-28 双人同屏全内容兼容 | ✅ 内部通过（真人组队 BLOCKED） | `tools/p24/u2_modes_coop_probe.py` → `docs/P24/u2/modes_coop_probe.json`（`errors=[]`，44.6s），`tools/p24/u2_record_probe.py` → `docs/P24/u2/record_probe.json`。七模式全跑：solo 180.03s 胜/632 杀，coop 180.01s 胜/1010 杀/16 选，boss_rush 60.7s 胜/79 杀，daily_tide 180.02s 胜，endless 184.92s 仍 active 后手动收尾，challenge:no_supply 180.03s 胜，challenge:bare_hull 180.02s 胜。双人 3 组会话（S1 lagoon+strait、S2 abyss+vortex、S3 isles+lagoon）共 **6/6 完成并胜**、覆盖 5 图、每局双方均有升级选牌、0 死锁、0 error；新内容隔离 `contentIsolated=true`（P1 仅霜铳、P2 仅镇潮碑；血契 P2 使用后 HP116→90、镇潮碑 dmgMul 1→1.55、P1 HP116 与霜铳 dmgMul 1 不变；P1 持有月镜灯不串）；绳索 520 距离双船互拉（speed 0.42 双方）；P2 沉船 91 tick 救援成功 HP58/116 并出事件；双沉船判负；双人升级先 P2 后自动 P1 无死锁。双人 HUD/救援/选牌截图 `u2_coop_{hud,rescue,levelup}_1280x720.png`；录屏 `docs/P24/u2/video/u2_coop_demo.mp4`（22.667s/315 帧/960×540）与 `u2_ui_flow.mp4`（25.934s/219 帧/960×540，菜单→目标→领取→成就→滚动→船坞→图鉴滚动→每日）。 |
| P24-29 结算、历史、图鉴、目标页 | ✅ 内部通过 | 真实数据链路：`js/game.js` 结算向 Career.record 写船/武器/进化/遗物/Boss/事件；`js/career.js` recent v6 保存；`js/result.js` 新增「航迹」行（遗物/手记/异象/奇观/峰值 DPS）；`js/menu.js` 历史页显示最近 5 局摘要。`tools/p24/u2_goals_probe.py` → `docs/P24/u2/goals_probe.json`：1280×720/960×540/844×390/390×844 四视口真实点击页脚「目标」打开、panelInView、0 error；点击领取 `+55 遗物`、二次点击不重复领、`查看成就 →` 直达图鉴成就页、X/点外均关闭、重开后点「每日」切每日页。截图 `u2_goals_<vp>.png`、`u2_menu_goals_<vp>.png`、`u2_goals_claimed_1280x720.png`、`u2_goals_to_achievements_1280x720.png`。图鉴 17 页签（含 12 武器/12 进化与 U1 新增霜铳/镇潮碑/冰河贯潮/双碑镇海、5 图 5 Boss 5 船/装备）从真实 `codexdata` 数据取数，空档显示未收录与条件，无假条目。 |

## 2. U1 报告内部缺口关闭表

| U1 §7 缺口 | U2 关闭情况 | 证据 |
|---|---|---|
| #2 Boss 两阶段 / 15 阶船 P24 新美术未接入 | **已关闭**。15 阶船（5×s1/s2/s3）与 5 Boss×2 形态（p1/p2）新透明 PNG 已落在 `assets/art/p24/runtime/{ships,bosses}` 并写入 `P24_RUNTIME_READY`（`status='ready'`）；`biomeBoss.js` 二阶段优先 `p24Boss_<type>_p2`、`ship.js` 优先 `p24Ship_<kind>_s<stage>`、图鉴 Boss 图标改用 p1/p2 新图。实拍发现 10 Boss + 6 船体 PNG 原为不透明白底（仅外框 alpha0），新写 `tools/p24/fix_boss_alpha.py` 确定性泛洪去白底，全部重拍。 | `js/p24art.js`、`js/biomeBoss.js`、`js/images.js`、`assets/art/p24/runtime/**`；`u2_boss_*_{p1,p2}_1280x720.png`、`u2_map_*_1280x720.png`、`u2_shipyard_1280x720.png`、`/tmp/boss_fixed_sheet.png`、`/tmp/ship_fixed_sheet.png` |
| #3 五海域环境辨识度过渡态 | **已关闭（按 B 方案现行口径）**。五图各自独立海面风格/地标/前景层经 5 张真局实拍验证：lagoon 浮标/沉船、strait 冰排/冰晶、abyss 鬼船残骸/海墓纹、vortex 涡流环线/漩涡、isles 村墟火堆/残舟，配色与地标可一眼区分；不额外新增第 5 套整图插画。 | `docs/P24/u2/shots/u2_map_{lagoon,strait,abyss,vortex,isles}_1280x720.png` |
| #4 七模式未逐条全流程 | **已关闭**。七模式 bot 实跑全部到终止/结算，`u2_modes_coop_probe.py` 记录每模式 meta/杀/选/结果。 | `docs/P24/u2/modes_coop_probe.json` §modes |
| #5 pack-audit 95 条失败 | **已关闭**。`tools/pack-audit.mjs` 纳入 `p24art.js/menubgmanifest.js/images.js` 懒加载路径与许可文本例外，PASS（仅余 1 条 eventStormEye warning，不影响包体/分包）。 | `node tools/pack-audit.mjs` 输出；`docs/P24/perf-package.md` §5 |
| #6 `u1_items_after_use` 未目视 | **已关闭**。已目视，画面显示护龟 3s/护盾状态及冰霜新武器弹道特效，无空框/破图。 | `docs/P24/u1/shots/u1_items_after_use_1280x720.png` |
| #7 性能/降级无实测 | **已关闭（Web 无 GPU 口径）**。首屏/预烘/真实 RAF/低配/无 WebGL/30 分钟等效浸泡均有 JSON 与截图。 | `docs/P24/u2/perf_probe.json`、`docs/P24/perf-package.md` |
| #1 外部真人/AppID/真机/IDE；#8 P25 未开始 | **仍 BLOCKED / 未派**（见 §6）；不阻塞本轮内部验收。 | — |

## 3. 跨任务硬验收对照

- 8 项全部合入 `deliver/P24-integration`，实机可进可回；无 P0/P1。
- 门禁最终结果：`node tools/build-gate.mjs --skip-sim` PASS（133 文件 / 379 imports）；`node server/package-check.mjs` PASS（主包 4,179,734 / 4,194,304 B，余 14,570 B；分包 165 文件 8.59 MB）；`pack-audit` PASS；`check_audio_map` PASS；`check_text_values` 34/34；`dead_audit` PASS；`check_old_style` 旧字体0/圆团0/开发文字0/emoji0；`check_ui_clean` PASS；`check_content_single_source` / `check_single_source` 全通过；`tools/fonts/check_fonts.mjs` PASS（1702 字符 0 缺字，字体 296,468 B，title/body/num 三套均 woff2 内嵌）。
- 三档分辨率：1280×720、960×540、844×390 全部实拍；目标页额外覆盖 390×844 竖屏；0 空框/占位/死按钮/文本溢出。
- 美术修复：Boss 10 张 + 船体 6 张白底透明化，修复后 alpha0：Boss≈0.50–0.65、船体≈0.66–0.79，近白不透明像素≈0–0.002；全 p24/codex PNG 扫描无其他不透明白底嫌疑。
- 历史/存档/双人/音频/图鉴 17 页签/目标页点击流均通过；录屏与音频样本落盘于 `docs/P24/u2/{video,audio}/`。

## 4. 证据索引

- 探针 JSON：`docs/P24/u2/{ui,onboarding,audio,vfx,perf,save,modes_coop,goals,record}_probe.json`
- 截图：`docs/P24/u2/shots/`（109 张；UI 全屏 4 视口、图鉴 17 页签、目标页 4 视口+点击态、五图/五 Boss p1 p2、战斗/进化/低配/无 WebGL 结算、坏档通知、双人 HUD/救援/选牌）
- 录屏：`docs/P24/u2/video/u2_coop_demo.mp4`（22.667s，2.81MB，960×540，共 315 帧）、`u2_ui_flow.mp4`（25.934s，349KB，960×540，共 219 帧）
- 音频：`docs/P24/u2/audio/u2_{menu_theme,music_layers,boss_cues,evolve_phrase,sfx_set}.webm`
- 探针脚本：`tools/p24/u2_*.py`、`tools/p24/fix_boss_alpha.py`
- 性能专报：`docs/P24/perf-package.md`

## 5. 复现命令

```bash
cd ocean-roguelike && python3 -m http.server 8125 --bind 127.0.0.1 &
node tools/build-gate.mjs --skip-sim && node server/package-check.mjs
node tools/check_audio_map.mjs && node tools/check_text_values.mjs && node tools/dead_audit.mjs
node tools/check_old_style.mjs && node tools/check_ui_clean.mjs && node tools/pack-audit.mjs
node tools/fonts/check_fonts.mjs && node tools/check_content_single_source.mjs && node tools/check_single_source.mjs
python3 tools/p24/u2_ui_probe.py && python3 tools/p24/u2_goals_probe.py && python3 tools/p24/u2_onboarding_probe.py
python3 tools/p24/u2_audio_probe.py && python3 tools/p24/u2_save_probe.py
python3 tools/p24/u2_vfx_probe.py && python3 tools/p24/u2_perf_probe.py && python3 tools/p24/u2_modes_coop_probe.py
python3 tools/p24/u2_record_probe.py
```

## 6. 外部 BLOCKED（如实列出）

1. 5 名真人外部试玩：0/5，本环境无法组织真人；未伪造主观反馈。
2. 真实抖音小游戏 AppID、真机、抖音 IDE 内验证：均缺；仅 Web 预览 + Chromium 自动化 + 模拟器验证。
3. 商店/发布/合规上架：未执行。
4. 真实 30 分钟 wall-clock 长跑与真机帧率：未做；现有为 1800.2 游戏秒等效浸泡与无 GPU headless 相对数据。
5. P25「归墟」与 U3（P24-30~32）：按派单未启动/未派。

## 7. 遗留风险与后续（U3/U2 收尾注意）

- `pack-audit` 仅剩 1 条历史 warning：`assets/art/p24/legacy/eventStormEye.png` 未进 `LAZY_SPRITES` 且命中首屏表，建议 U3 归并懒加载表。
- 无 GPU headless 的 RAF fps 不代表真机；真机验收时需重测高/低档帧率与触控手感。
- 双人真人组队与外部盲测仍需业务侧补；自动脚本已提供可复现流程。