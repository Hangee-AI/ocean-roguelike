# P22Q-12 现有内容音频映射表

> 来源：`js/audio.js` 的 `AUDIO_MAP`（单一事实源）+ 触发点核对；样本见 `audio/`，静态检查 `node tools/check_audio_map.mjs`。

## 1. 武器家族（7 类，互不共用起手/命中音色）

| 家族 | 武器 | 起手 cue | 命中 cue | 音色特征 |
|---|---|---|---|---|
| **轻炮** (lightCannon) | broadside | cannon | hit:src=cannon | 高频短促炮口 + 快速收束 |
| **重炮** (heavyCannon) | broadside(裂浪重炮), ballista | heavyCannon, cannonBranch, ballistaShot | hit:src=cannonBranch, hit:src=harpoon, ballistaHit | 低频长尾炮身 + 金属机括 |
| **撞角** (ram) | charge, cleaver | charge, chargeBranch, cleaver, hullRam | hit:src=charge, hit:src=cleaver, rammerCrash | 上升气流 + 低频木壳闷撞 |
| **区域** (area) | whirlpool, frost, lantern, mine, depthcharge, whaleoil, beacon | vortexCast, frostPulse, lanternWave, mineThrow, mineBoom, depthDrop, depthBoom, oilSpray, beaconPulse | hit:src=vortex, hit:src=frost, hit:src=fire, hit:src=mine, hit:src=depth, hit:src=oilspray, hit:src=beacon | 水涡、冰晶、火焰、深爆、油雾、光束各自独立 |
| **召唤** (summon) | dolphin, tentacle, whalesong | dolphinLaunch, tentacleLash, sonicWave | hit:src=dolphin, hit:src=tentacle, hit:src=sonic, hit:src=dolphinBranch | 海豚哨啸、触手拍水、鲸歌低频共鸣 |
| **控制/拖拽** (control) | tether, trawl, net | tetherBind, tetherSlam, tetherSnap, net, trawlSnag | hit:src=tether, hit:src=trawl | 绞盘棘轮 + 绳索张紧 + 拖网摩擦 |
| **连锁/清群** (chain) | lightning, ricochet | lightningCast, ricochetThrow, ricochetHit, markBurst | hit:src=lightning, hit:src=ricochet | 高频电弧 + 金属弹射回响 |

## 2. 5 个 Boss（入场 / 转阶段 / 击杀各不同）

| Boss | 入场 | 转阶段 | 击杀 | 预警（warn 总线） | 招式 |
|---|---|---|---|---|---|
| reef | `bossRise_reef` | `bossPhase_reef` | `bossKill_reef` | `bossTell` | `bossSweep` |
| ice | `bossRise_ice` | `bossPhase_ice` | `bossKill_ice` | `bossTell` | `bossSweep` |
| village | `bossRise_village` | `bossPhase_village` | `bossKill_village` | `bossTell` | `bossSweep` |
| graveyard | `bossRise_graveyard` | `bossPhase_graveyard` | `bossKill_graveyard` | `bossTell` | `bossSweep` |
| trench | `bossRise_trench` | `bossPhase_trench` | `bossKill_trench` | `bossTell` | `bossSweep` |

## 3. 进化 / 潮涌 / 奇遇 / 结算 / UI / 敌人

| 类别 | Cues | 触发 |
|---|---|---|
| 进化 sting | evolve, evolveSting | game._evolve 发 event'evolve'（武器/分支决定根音） |
| 潮涌与奇遇 | surgeStart, surgeEnd, eventPing, eventChoice, eventReward, eventHazard, spectacle | RunEvents 奇遇 _cue 映射：ui→eventPing, item→eventReward, levelup→eventChoice, bossSummon→eventHazard；5 图奇观 SpectacleRuntime 'start'/'peak'/'hit' 按 biome 区分 |
| 结算/失败 | victory, defeat, resultWin, resultFail | game._finishRun → victory/defeat（别名 resultWin/resultFail）+ result 主题短乐句 |
| UI 主操作 | ui_btn, ui_toggle, ui_confirm, ui_cancel, ui_error, ui_primary, cardFlip, cardStamp, cardDeny | Menu/Result/LevelUp/Pause 主操作：ui_btn/ui_toggle/ui_confirm/ui_primary/ui_cancel/ui_error/cardFlip/cardStamp/cardDeny |
| 敌人/精英 | eliteSpawn, eliteTell, eliteSplit, pufferBoom, eelZap, sharkBreach, rammerRush, rammerCrash, pufferDefuse | FishSchool eliteSpawn/eliteTell/eliteSplit + pufferBoom/eelZap/sharkBreach/rammerRush/rammerCrash |

## 4. 5 张海图环境层

| 海图 | 环境层 | 基调 Hz | 主要构成 |
|---|---|---|---|
| 珊瑚礁湖 (reef) | `env:reef` | 196 | 珊瑚礁湖：196Hz 暖底 + 294Hz 三角泛音 + 1.2k 带通气泡噪声；偶发上滑气泡音 |
| 冰裂海峡 (ice) | `env:ice` | 740 | 冰裂海峡：740/1110Hz 玻璃正弦泛音 + 3.6k 高通冰屑；偶发 1174Hz 冰晶叮声 |
| 渔村浅滩 (village) | `env:village` | 147 | 渔村浅滩：147/220Hz 暖三角 + 620Hz 低通集市底噪；偶发 262Hz 木铃/钟 |
| 沉船墓场 (graveyard) | `env:graveyard` | 62 | 沉船墓场：61.7/65.2Hz 失谐锯齿/方波 + 240Hz 带通铁链；偶发铁链刮擦 + 73Hz 闷响 |
| 深渊裂谷 (trench) | `env:trench` | 37 | 深渊裂谷：36.7Hz 次低频 + 49Hz 锯齿 + 90Hz 低通暗流；偶发 32Hz 次声脉冲 |

## 5. 混音与优先级

- 总线：master, music, sfx, warn（主音量/音乐/音效/预警）
- 预警优先：bossTell / bossRise_* / bossPhase_* / eliteTell 走 warn 总线并短暂压低 sfxGain
- 限幅：DynamicsCompressor threshold=-18dB ratio=10

## 6. 触发点核对

| 键 | 触发/说明 |
|---|---|
| `broadside` | Ship.cannon 开火 event.type='cannon'（分支 branch=true → 重炮） |
| `charge` | Charge 武器 back=false/true 或 hullRam；action 蓄力炮走 cannon |
| `cleaver` | Cleaver 横扫 event.type='cleaverSlash'（heavy=true 加低频） |
| `ballista` | Ballista 发射 event.type='ballistaShot'；命中 pierce/ballistaRoot → ballistaHit |
| `lightning` | Lightning 落雷 event.type='lightningCast' + hit:src=lightning |
| `ricochet` | Ricochet 投掷/弹射/潮爆 event'ricochetThrow'/'ricochetHit'/'markBurst' |
| `vortex` | Whirlpool 生成水池 event'vortexCast' |
| `frost` | FrostAura 脉冲 event'frostPulse' |
| `lantern` | Lantern 灼烧脉冲 event'lanternWave' |
| `mine` | Mine 投掷/爆炸 event'mineThrow'/'mineBoom' |
| `depthcharge` | DepthCharge 投放/爆炸 event'depthLaunch'/'depthBoom' |
| `whaleoil` | WhaleOil 喷射 event'oilSpray' |
| `beacon` | Beacon 脉冲 event'beaconPulse' |
| `dolphin` | Dolphin 冲刺 event'dolphinLaunch' |
| `tentacle` | Tentacle 拍击 event'tentacleLash' |
| `whalesong` | Whalesong 起波 event'sonicWave' |
| `tether` | Tether 绑定/拖撞/崩断 event'tetherBind'/'tetherSlam'/'tetherSnap' |
| `trawl` | Trawl 收网 event'netSnag' → trawlSnag |
| `net` | netSnag（同拖网） |
| `evolve` | game._evolve 发 event'evolve'（武器/分支决定根音） |
| `surge` | 潮涌触发/结束 _activateSurge/_endSurge |
| `events` | RunEvents 奇遇 _cue 映射：ui→eventPing, item→eventReward, levelup→eventChoice, bossSummon→eventHazard |
| `spectacle` | 5 图奇观 SpectacleRuntime 'start'/'peak'/'hit' 按 biome 区分 |
| `boss` | BiomeBoss spawn/_enrage/_die → bossRise_/bossPhase_/bossKill_<biome>; bossTelegraph/bossSweep 带 bossType/phase |
| `elite` | FishSchool eliteSpawn/eliteTell/eliteSplit + pufferBoom/eelZap/sharkBreach/rammerRush/rammerCrash |
| `ui` | Menu/Result/LevelUp/Pause 主操作：ui_btn/ui_toggle/ui_confirm/ui_primary/ui_cancel/ui_error/cardFlip/cardStamp/cardDeny |
| `result` | game._finishRun → victory/defeat（别名 resultWin/resultFail）+ result 主题短乐句 |

## 7. W7 下线 sfx 说明

- 本分支**未沿用** W7 的 24 条下线 sfx（基线仓库中未找到 W7 清单与音频文件）；全部 cue 由 `js/audio.js` 程序化合成重新编写并用离线渲染/实录验证，未直接搬运任何旧资源。若后续要恢复 W7 条目，需要按本表重新做音色区分与频谱去重，不能直接搬回。
