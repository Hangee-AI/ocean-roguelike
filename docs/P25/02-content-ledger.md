# P25 内容账本、去重与范围锁

> 账本原则：**以运行时实际内容为唯一数字来源**，保留全部 P24 旧内容；不为凑任务书/派单中的旧假设数字删除、隐藏或重命名已有内容。运行计数由 `window.__P25.counts()`（`assets/art/code/p25.js`）读取真实数据表与菜单条目，复现证据 `docs/P25/evidence/systems.json → counts`。

## 1. 数量对账（实际运行口径）

| 类别 | P25 前实际基线 | P25 新增 | P25 后运行计数 | 与派单“预期”差异及处理 |
|---|---:|---:|---:|---|
| 海域 | 5 | +1 | **6** | 一致（`maps: 6`，含归墟） |
| Boss | 5 | +1 | **6** | 一致（`bosses: 6`，含渊眼） |
| 船只 | 5 | +2 | **7** | 一致（`ships: 7`） |
| 武器键（主动+被动） | 31（20 主动 + 11 被动） | +2 主动 | **33（22 主动 + 11 被动）** | 派单写 18+13=31；代码基线实际把两把旧扩充计为主动，故为 20+11=31；总数不变，P25 后 22+11=33，保留全部旧键不删 |
| 进化 | 25 | +2 | **27** | 一致（`evolutions: 27`） |
| 遗物 | 19 | +10 | **29** | 一致（`items: 29`；含 P24 的 4 件与 P25 的 10 件） |
| 契约 | 3 | +5 | **8** | 一致（`contracts: 8`；旧 3 + 新 5） |
| 模式 | 7 | +2 | **9** | 一致（`modes: 9`，含剧情/单人/双人/海王/每日/无尽/无补给/残躯/远征/海王试炼口径） |
| 成就 | 49 | +12 | **61** | 派单按 40 推算 52；代码基线 `js/achievements.js` 实际已有 49 条（含旧扩充/挑战成就）。保留全部旧 49 + 新 12 = 61，不删旧成就 |
| 敌鱼 | 12 | +4 | **16** | 一致（`fish: 16`） |
| 精英词缀 | 13 | +6 | **19** | 一致（`affixes: 19`） |
| 图鉴日志 | 32 | +15 | **47** | 实际 `JOURNAL` 47；P25 新增 15 条（区域/Boss/船×2/武器×2/遗物/事件/舰装/结局） |
| 事件链入口 | 8 | +3 | **11** | `events: 11`（3 条 P25 链各 3 幕，共 9 幕） |
| 舰装 | 0 | +15 | **15** | `refits: 15`（8 通用 + 7 专属） |

> **口径说明**：派单 P25-04 明确“若按账本最终确认为准，必须写清并保留全部旧内容”。本账本选择保留运行时全部 31→33 武器键、49→61 成就、7→9 模式，不把已有内容隐藏或删除来硬凑 52。P25 加法目标 100% 达成：+1 图、+1 Boss、+2 船、+2 主动武器、+2 进化、+10 遗物、+5 契约、+2 模式、+4 敌、+6 词缀、+3 事件链（9 幕）、+15 舰装、+2 音乐、+16 音效、+12 成就、+15 日志。

## 2. P25 新增内容逐项 ID 清单

### 2.1 海域 / Boss / 船 / 武器 / 进化

| ID | 名称 | 归属 | 来源/解锁 | P25新增 | 与 P24 重复 |
|---|---|---|---|---|---|
| `guixu` | 归墟 | 第 6 海域 | 通关任意 1 张旧图（旧档 auto 补算） | 是 | 否 |
| `abysseye` | 渊眼 · 归墟之瞳 | 归墟 Boss | 归墟终局 | 是 | 否 |
| `ship_tidesong` | 潮鸣号 | 新船 | 累计胜利 ≥1（旧档按胜场补） | 是 | 否 |
| `ship_whalebone` | 鲸骨号 | 新船 | 累计胜利 ≥2 | 是 | 否 |
| `tidehook` | 引潮钩 | 主动武器 | 升级三选一 / 图鉴 | 是 | 否 |
| `tidebrand` | 刻潮弩 | 主动武器 | 升级三选一 / 图鉴 | 是 | 否 |
| `evolveTidehook` | 归墟涡眼 | 进化 | 引潮钩 Lv5 + 潮汐被动 | 是 | 否 |
| `evolveTidebrand` | 渊瞳猎印 | 进化 | 刻潮弩 Lv5 + 罗盘被动 | 是 | 否 |

### 2.2 10 遗物

| ID | 名称 | 归属 | 来源 | P25新增 | 与 P24 重复 |
|---|---|---|---|---|---|
| `abyssLantern` | 归墟灯 | P25 | `ITEM_POOL` / 宝箱 / 补给 | 是 | 否 |
| `chainHook` | 连锁锚镖 | P25 | 同上 | 是 | 否 |
| `mirrorTide` | 镜潮盘 | P25 | 同上 | 是 | 否 |
| `whalesiphon` | 鲸息囊 | P25 | 同上 | 是 | 否 |
| `inkCloud` | 墨潮囊 | P25 | 同上 | 是 | 否 |
| `boneTrap` | 骨刺陷阱 | P25 | 同上 | 是 | 否 |
| `starCompass` | 星痕罗盘 | P25 | 同上 | 是 | 否 |
| `tideCrown` | 潮汐王冠 | P25 | 同上 | 是 | 否 |
| `frostPearl` | 霜珠 | P25 | 同上 | 是 | 否 |
| `echoBell` | 回声螺 | P25 | 同上 | 是 | 否 |

### 2.3 5 契约

| ID | 名称 | 触发窗口 | 代价 / 收益摘要 | P25新增 | 与 P24 重复 |
|---|---|---|---|---|---|
| `tideTax` | 潮汐税契 | offerAt 50s | 每 22s -4% 最大船体；立刻 +2 遗物，结算 +35% | 是 | 否 |
| `blindOath` | 盲眼誓约 | 45s | 刷新 +18% / 速度 +15%；结算 +45% | 是 | 否 |
| `twinMoon` | 双月契 | 60s | 同屏 +12% / 刷新 +10%；经验 +30% / 结算 +20% | 是 | 否 |
| `saltPact` | 盐契 | 42s | 上限 -12%；航速 +15% / 每 18s 回 3% / 结算 +22% | 是 | 否 |
| `driftPact` | 漂航契 | 58s | 刷新 +25%；航速 +10% / 上限 +6% / 结算 +25% | 是 | 否 |

### 2.4 3 条事件链（每链 3 幕）

| 链 ID | 幕 ID | 名称 | 选项数 | P25新增 | 与 P24 重复 |
|---|---|---|---:|---|---|
| `tideBell` | `tideBell1` / `tideBell2` / `tideBell3` | 沉钟问路 / 钟下鱼灯 / 钟底归客 | 2 | 是 | 否 |
| `inkMarket` | `inkMarket1` / `inkMarket2` / `inkMarket3` | 墨市开张 / 墨契 / 墨市夜宴 | 2 | 是 | 否 |
| `boneChart` | `boneChart1` / `boneChart2` / `boneChart3` | 骨图残页 / 鲸骨路标 / 鲸落宝坞 | 2 | 是 | 否 |

### 2.5 4 敌人 + 6 词缀

| ID | 名称 | 类型 | 读招 / 行为 | P25新增 |
|---|---|---|---|---|
| `mirrorJelly` | 镜水母 | 敌鱼 | 正面减伤 35% + 镜面反光 | 是 |
| `anchorCrab` | 牵锚蟹 | 敌鱼 | 蓄力甩锚链拖船 | 是 |
| `choirEel` | 鸣潮鳗 | 敌鱼 | 成对/三条齐鸣增幅周围鱼群 | 是 |
| `voidCod` | 吞灯鳕 | 敌鱼 | 靠近时压暗船灯（0.35s 周期刷新） | 是 |
| `frostbind` | 霜缚 | 精英词缀 | 受击留霜圈减速 | 是 |
| `mirror` | 镜影 | 精英词缀 | 首击折返减伤，第二击破镜 | 是 |
| `tideHeart` | 潮心 | 精英词缀 | 死亡潮涌 + 给周围鱼加速 | 是 |
| `lampDraw` | 引灯 | 精英词缀 | 被船灯吸引贴近 | 是 |
| `sealstone` | 镇碑 | 精英词缀 | 免击退 + 留下减速石印 | 是 |
| `mimic` | 拟态 | 精英词缀 | 伪装游鱼，受击现形加速 | 是 |

### 2.6 15 舰装 / 2 模式 / 12 成就 / 2 音乐 / 16 音效

- 舰装 ID（15）：`trailLantern`, `tideCompass`, `barnaclePlating`, `graveBell`, `oilCask`, `moonChart`, `foamAnchor`, `echoShell`, `sailWake`, `ramHorn`, `lanternMirror`, `icebreakerKeel`, `fisherNet`, `tidesongBell`, `whaleboneSpine`。
- 模式 ID（2）：`expedition`（远征·三图连航）、`coop_kraken`（双人海王试炼）。
- 成就 ID（12）：`p25_guixu_clear` 归墟归客、`p25_abysseye_slay` 合上那只眼、`p25_tidesong_win` 潮鸣有信、`p25_whalebone_win` 骨中回响、`p25_expedition_clear` 三图连航、`p25_kraken_clear` 双人斩王、`p25_refit_three` 满装出航、`p25_evolve_tidehook` 归墟涡眼、`p25_evolve_tidebrand` 渊瞳猎印、`p25_abyss_relics` 归墟拾遗、`p25_chain_complete` 听潮到底、`p25_codex_all` 归墟图鉴。
- 音乐 ID（2）：`p25_music_guixu`, `p25_music_expedition`。
- 音效 ID（16）：`p25_hookCast`, `p25_hookLand`, `p25_vortexPulse`, `p25_vortexBurst`, `p25_brandFire`, `p25_brandHit`, `p25_brandMark`, `p25_execute`, `p25_bell`, `p25_shipShield`, `p25_whaleVolley`, `p25_whaleHit`, `p25_refitPulse`, `p25_contractAccept`, `p25_contractReject`, `p25_discover`。
- 日志：`p25_*` 15 条（`JOURNAL.filter(id.startsWith('p25_')).length = 15`，见 `systems.json → story.journal_p25`）。

### 2.7 P24 遗留 P2 补完（不算 P25 新内容）

- 6 把旧扩充武器 + 6 条对应进化图标：`cleaver`, `depthcharge`, `whaleoil`, `tether`, `ricochet`, `trawl` 与 `evo_*` 同名 12 张成品 PNG（`assets/art/p25/icons/`，已注册 `P25_IMG` 并全部加载）。
- 旧船体改造卡面 8 张图标：`hull_anchor`, `hull_counter`, `hull_gate`, `hull_hook`, `hull_launch`, `hull_ram`, `hull_sail`, `hull_wake`（`assets/art/p25/icons/`，驱动 `js/codexdata.js` 的 8 个 hullmod 定义）。
- 结果：常规 UI 不再对上述项目走 `drawCvGlyph('wave')` 波纹回退；由 `P25_IMG` 就绪计数 64/64 与卡面截图验证。

## 3. 关键路径与阻塞

| 阶段 | 内容 | 状态 | 证据 |
|---|---|---|---|
| V0 规格 | 00 蓝本 / 01 舰装规则 / 02 账本 / 03 模式规则 | 完成 | 本仓库 `docs/P25/` |
| V1 内容 | 归墟/渊眼/两船/两武器/两进化/10 遗物/5 契约/3 链/4 敌 6 词缀/15 舰装/新模式 | 完成 | `systems.json`, `boss_guixu.json`, `expedition_flow.json`, `coop_kraken.json` |
| V2 系统 | 舰装、远征、海王、熟练度/层级/成就、故事图鉴、音乐音效、发现队列 | 完成 | `systems.json`, `saves.json` |
| V3 集成 | 20 局矩阵 / 30 分钟墙钟 / 三档+竖屏截图 / 60s 录屏 / 门禁 / 最终包 | 完成 | `matrix_runs.json`, `soak_wall.json`, `shots.json`, `09-final-report.md` |

## 4. 开工检查清单（P25-04 范围锁）

- [x] 分支从 `deliver/P24-integration @ e41f73084186518422ad51b4b5daddfb4d514509` 新建 `deliver/P25-integration`，未从 main 开工。
- [x] P25 新内容全唯一 ID，无重名；P24 新增项未被重新计数/改名。
- [x] 资产入 `assets/art/p25/` 分包（61→64 文件，含 `mapGuixu`），主包 ≤4,194,304 B。
- [x] 旧档可读，新字段有默认值，不静默清空。
- [x] 范围外想法进入下方候选区，未插入 P25 代码。

## 5. 候选区（本轮明确不做）

第 7 海域、第 8 艘船、额外主动武器/进化、额外遗物/事件链/契约、新货币、第二局内养成树、联机/PvP、广告/付费、商店上架、真实 AppID、真机、抖音 IDE、外部 5 人盲测、真人双人组队。
