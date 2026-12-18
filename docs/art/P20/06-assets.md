# P20-06 · 全套图标、卡图与关键插画（墨海手记）

> 角色：P20 美术/UI 主持（拥有视觉否决权）。
> 基线：`p19-rc1`（annotated tag `0942d67` → commit `09c3b8a`）；分支：`deliver/P20-06`。
> 范围：只交付资产与规格，放在 `assets/p20/`；**不改 `js/**`**。主线是唯一 UI 代码写入口。
> 48h 先行包说明见 `docs/art/P20/06-first48h.md`；交付报告见 `docs/handoff/REPORT_P20-06.md`。

---

## 0. 一眼看懂

- **方向**：「墨海手记」——风暴墨海 + 船长航海手记。图标统一木刻/铜版画线描：粗墨轮廓 + 限色平涂 + 左上受光 + 右下斜排线。
- **限色**：只用 6 个令牌 `ink #06161B`、`tide #123B3B`、`wave #4A9E93`、`brass #D9A441`、`bone #F0E6D2`、`cinnabar #C94B3A`。无渐变、无纯白、无 emoji。
- **图标**：**108 枚**（按 p19-rc1 基线内容）；每枚有 128px（细节）与 32px（剪影）PNG/WebP 及 SVG 源。
- **关键插画**：5 艘船 × 三阶（15 张）、5 张海图徽章、5 个 Boss 肖像、6 个异象徽记、卡牌 9-slice 4 档框 + 卡底。
- **可复现**：全部为 Python 几何 SVG 生成（`assets/p20/tools/build_assets.py`）→ 无头 Chrome 栅格化 → PNG/WebP。**没有 AI 位图、没有外部素材**。
- **清单**：`assets/p20/manifest.json`（机器可读，含每项 `src` / `png128` / `png32` / `webp` 路径与代码键）。

---

## 1. 视觉规范（硬规则）

### 1.1 色板（唯一允许的 6 色）

| 令牌 | 色值 | 用途 |
|---|---|---|
| `ink` | `#06161B` | 墨线轮廓、深底、刻痕、排线 |
| `tide` | `#123B3B` | 暗部块面、铜牌底托、船壳暗面 |
| `wave` | `#4A9E93` | 主青绿体块（低饱和） |
| `brass` | `#D9A441` | 黄铜暖光、铜件、受光边 |
| `bone` | `#F0E6D2` | 旧纸骨白、帆面、高光、刻线 |
| `cinnabar` | `#C94B3A` | 朱砂点缀：火、危险、进化宝石、警戒 |

禁止：emoji、浅色圆团、无身份剪影、不同笔触混用、渐变、彩色小画、位图冒充线描。

### 1.2 线宽与光照

| 项 | 图标（viewBox 128） | 插画（viewBox 512） |
|---|---|---|
| 主轮廓 | 5.5 | 13 |
| 细节/内部结构 | 2.6 | 6.5 |
| 高光 | 2.4 | 5 |
| 排线 | 斜 45°（`hI` / `hW` / `hB`） | 同比例放大 |

- **唯一主光**：屏幕左上 45°；受光只发生在上缘/左缘，下缘/右缘只留暗部与排线。
- **透视**：图标一律正侧或正视符号；船为统一右向侧 3/4；Boss 为正面肖像/关键帧。
- **统一识别**：所有进化图标带顶部朱砂菱形 + 两侧断弧铜环（`evo_ring`）；所有状态/模式/异象带切角深色铜牌；海图徽章共用八角铜环 + 12 铆钉 + 顶部罗盘星；船共用三层浪基座与同一套船体/帆/索具语言。

### 1.3 尺寸与导出

- 图标：`32×32` 与 `128×128` 均按目标像素**直接栅格化**（不是只缩 128）；另出 WebP 与 SVG 源。
- 海图/Boss/异象/船：512 源，导出 `512 / 256 / 128` PNG，`512 / 256` WebP；另出 SVG 源。
- 卡牌：SVG 源 viewBox `384`；导出 `_384`（边距 96）与 `_192`（边距 48）；PNG + WebP。
- 所有资产**透明底**（PNG/WebP 带 alpha），可叠在 `ink` 面板上。

---

## 2. 目录与命名规范

```
assets/p20/
  manifest.json                 # 总清单（路径 / 键 / 名称 / 覆盖 / 规格 / 来源）
  tools/
    p20lib.py                   # 限色 / 线宽 / 排线 / SVG 构件
    icons_weapons.py            # 武器 15 / 进化 12 / 被动 11
    icons_content.py            # 道具 15 / 契约 3 / 终局 5 / 异象 6 / 地图 5 / 模式 8 / 导航 12 / 状态 16
    art_ships.py                # 5 船 × 3 阶
    art_emblems.py              # 5 海图徽章 + 5 Boss 肖像
    art_cards.py                # 6 异象徽记 + 卡底 + 4 档卡框
    build_assets.py             # 一键重建（SVG → PNG/WebP → 预览 → manifest → first48h）
    verify_assets.py            # 自检（键位 / 尺寸 / 透明 / 限色 / 无位图 / 9-slice）
  src/
    icons/<category>/<key>.svg
    illustrations/ships/ship_<kind>_s<1|2|3>.svg
    illustrations/maps/map_<key>_badge.svg
    illustrations/bosses/boss_<key>_portrait.svg
    illustrations/anomalies/anomaly_<key>_emblem.svg
    ui/card_bg.svg
    ui/card_frame_<rarity>.svg
  export/
    icons/png128/<category>/<key>.png
    icons/png32/<category>/<key>.png
    icons/webp128/<category>/<key>.webp
    icons/webp32/<category>/<key>.webp
    illustrations/{ships,maps,bosses,anomalies}/...
    ui/card_*_{384,192}.{png,webp}
  preview/                      # 只用于评审的对照图（不进包）
  first48h/                     # 48h 先行包（6 图标 + 卡框 + 9-slice 规格 + 对照图）
```

**命名规范**

- 一律小写 `snake_case` 或代码既有大小写 id（契约/异象保留代码原始 camelCase）；不用空格、中文、版本后缀。
- 图标按「类别目录 + 代码键」：`<category>/<key>`；进化键固定 `evo_<武器键>`；契约键直接用 `CONTRACT_ORDER` 键；异象键直接用 `ANOMALY_ORDER` 键；终局键直接用 `BIOME_BOSSES` 键；地图键直接用 `MAP_ORDER` 键；模式键用 `menu/trials/challenges` 的 mode id。
- 唯一同名冲突：被动 `sail`（风帆）与道具 `sail`（顺风旗）共用代码键，用目录区分：`passives/sail` 与 `items/sail`；图标 id 分别为 `passive:sail`、`item:sail`。
- 插画前缀：`ship_` / `map_` / `boss_` / `anomaly_` / `card_`。
- 导出尺寸后缀：`_32` / `_128` / `_192` / `_256` / `_384` / `_512`。

---

## 3. 图标总表（108 枚，覆盖 p19-rc1 全部可枚举内容）

> 每枚均存在以下 4 份导出 + 1 份源：
> `src/icons/<cat>/<key>.svg`、`export/icons/png128/<cat>/<key>.png`、`export/icons/png32/<cat>/<key>.png`、`export/icons/webp128/<cat>/<key>.webp`、`export/icons/webp32/<cat>/<key>.webp`。
> 下表键位与大小写均与 `js/` 基线代码完全一致（导航/部分状态为标注「提案键」的 UI 语义补充）。

| 类别 | 数量 | 键位 | 代码对应 |
|---|---:|---|---|
| 武器 `weapons` | 15 | `broadside` `lightning` `lantern` `dolphin` `whirlpool` `charge` `frost` `mine` `beacon` `ballista` `whalesong` `tentacle` `trawl` `depthcharge` `whaleoil` | `CONFIG.weapons` / `codexdata.WEAPON_ORDER` |
| 进化 `evolutions` | 12 | `evo_broadside` `evo_lightning` `evo_whirlpool` `evo_frost` `evo_mine` `evo_beacon` `evo_tentacle` `evo_trawl` `evo_depthcharge` `evo_whaleoil` `evo_ballista` `evo_whalesong` | `EVO_INFO` 12 把可进化武器；`codexdata.EVOLUTIONS` 13 条中「迎潮猎雷」为 `mine` 分支，按 `game.js` 复用 `evo_mine` |
| 被动 `passives` | 11 | `sail` `compass` `ram` `net` `school` `tide` `keel` `loader` `ember` `undertow` `barnacle` | `codexdata.PASSIVE_ORDER` / `CONFIG.weapons` |
| 道具 `items` | 15 | `repair` `raft` `ghost` `sail` `powder` `vortex` `horn` `stasis` `recon` `light` `cloak` `tar` `bell` `grapple` `moor` | `codexdata.ITEM_ORDER` / `CONFIG.items` |
| 契约 `contracts` | 3 | `heavyTide` `calmSea` `sacrifice` | `js/contracts.js` `CONTRACT_ORDER` / `CONTRACTS` |
| 终局 `endgames` | 5 | `reef` `ice` `village` `graveyard` `trench` | `content.BIOME_BOSSES` / `codexdata.BOSS_ORDER` |
| 异象 `anomalies` | 6 | `reverseTide` `thunderstorm` `bloodMoon` `fishRun` `driftFog` `goldTide` | `js/anomalies.js` `ANOMALY_ORDER`；图鉴键 `anomaly_<id>`（已写入 manifest `codexKey`） |
| 地图 `maps` | 5 | `lagoon` `strait` `isles` `abyss` `vortex` | `codexdata.MAP_ORDER` |
| 模式 `modes` | 8 | `story` `coop` `endless` `no_supply` `bare_hull` `boss_rush` `daily_tide` `pvp` | `menu.js` / `worlddata.REGION_ORDER` / `CoopMode` / `EndlessMode` / `CHALLENGES` / `trials.js` `BOSS_RUSH` `DAILY_TIDE` / `pvp` |
| 导航 `nav` | 12 | `home` `back` `close` `settings` `codex` `dock` `map` `start` `pause` `retry` `share` `sound` | **提案键**（UI 导航；中文名见 manifest） |
| 状态 `status` | 16 | `hull` `burn` `wet` `shock` `chill` `freeze` `oil` `shatter` `poison` `speed` `combo` `boss` `timer` `score` `guard` `ultimate` | `burn/wet/shock/chill/oil/shatter` 对应 `statusConfig.STATUS`；`poison` 对应 `CONFIG.fish.kinds.poison`；`ultimate` 对应 `hud.ULTIMATE`；其余为 HUD 语义 **提案键** |

**合计：108 枚**（15+12+11+15+3+5+6+5+8+12+16）。每个条目的中文名、代码来源、完整路径见 `manifest.json` 的 `icons[]`。

> 已退役条目不重绘：5 条退役进化（深渊诱灯/破城冲角/鲸骨巨弩/鲸群/深渊鲸歌）、退役被动 `draught`、退役道具 `sonar`、5 把旧武器（anchor/harpoon/thunderhead/seagull/vortexAnchor）只保留在旧 `assets/icons/*` 与图鉴「已退役」旧档位，不进本套 active 图标集。

**抽检总览**：`preview/icons_128_sheet.png`、`preview/icons_32_check.png`；10 枚逐条辨认说明见 `docs/handoff/REPORT_P20-06.md`。

---

## 4. 关键插画清单

### 4.1 五艘船（含 P19 三阶外观，15 张）

| 船 | 文件 kind | `CONFIG.ships` id | 三阶外观要点 |
|---|---|---|---|
| 帆船 | `sail` | `sail` | s1 单面小三角帆 + 红顶旗；s2 主帆 + 前帆；s3 三帆 + 索具 + 舷炮位 + 舵轮 |
| 撞角船 | `ram` | `ram` | 不张帆；s1 短撞角；s2 加长撞角 + 铁甲条；s3 重撞角 + 倒刺 + 两舷桨列 |
| 灯船 | `lantern` | `lantern` | s1 船尾大灯；s2 加船头小灯；s3 加两舷渔网 + 小帆 |
| 破冰号 | `icebreaker` | `ship_icebreaker` | s1 单帆 + 破冰船首；s2 双帆 + 加强梁；s3 三帆 + 冰刀 + 冰排 |
| 渔火号 | `fisher` | `ship_fisher` | s1 单三角帆 + 船尾渔火灯；s2 加渔网架；s3 加船头渔火盆 + 网具 |

文件：`src/illustrations/ships/ship_<kind>_s<stage>.svg`；导出 `export/illustrations/ships/ship_<kind>_s<stage>_{128,256,512}.png` 与 `_{256,512}.webp`（s3 为主视觉）。Manifest 内带 `codeId` 与 `CONFIG.ships` 对应。评审：`preview/ships_stages.png`。

### 4.2 五张海图徽章（5 张，512）

`map_lagoon_badge`（环礁缺口 + 珊瑚枝 + 小舟）、`map_strait_badge`（冰崖峡道 + 浮冰 + 冰下灯）、`map_isles_badge`（高脚渔屋 + 火 + 渔网架）、`map_abyss_badge`（断桅沉船 + 肋骨 + 铁链）、`map_vortex_badge`（同心断崖 + 涡眼 + 落石）。
统一规格：八角铜环 + 12 铆钉 + 顶部罗盘星 + 圆形场景。文件：`src/illustrations/maps/map_<key>_badge.svg`；导出 `export/illustrations/maps/map_<key>_badge_{128,256,512}.{png}` + `_{256,512}.webp`。

### 4.3 五个 Boss 肖像 / 关键帧（5 张，512）

`boss_reef_portrait` 珊瑚礁母（珊瑚冠 + 巨眼 + 齿口）、`boss_ice_portrait` 冰海巨鲸（冰冠 + 喷气 + 碎冰）、`boss_village_portrait` 焚村海妖（火发 + 空眼面具 + 燃烧屋顶）、`boss_graveyard_portrait` 沉船缝合怪（破帆翼 + 桅角 + 舷窗眼 + 铁链）、`boss_trench_portrait` 裂谷之喉（同心齿环 + 咽喉眼 + 落石 + 小舟）。
文件：`src/illustrations/bosses/boss_<key>_portrait.svg`；导出 `export/illustrations/bosses/boss_<key>_portrait_{128,256,512}.{png}` + `_{256,512}.webp`。

### 4.4 六个异象徽记（6 张，512）

与 `js/anomalies.js` 六种潮汐异象一一对应：
`anomaly_reverseTide_emblem` 逆潮（单向流 + 单向箭头 + 被推小船）、`anomaly_thunderstorm_emblem` 雷暴（雷云 + 预警圈 + 落雷 + 圈中鱼）、`anomaly_bloodMoon_emblem` 血月（赤月 + 海面 + 被划掉的治疗十字）、`anomaly_fishRun_emblem` 鱼汛（六条鲱鱼成群压来）、`anomaly_driftFog_emblem` 沉雾（层叠雾带 + 灯塔与宝箱高亮）、`anomaly_goldTide_emblem` 金潮（金箱 + 宝藏鱼 + 碎金闪光）。
徽记 = 128 图标纹章放大 3.25× + 切角墨黑牌 + 铜环 + 四角铆钉 + 四向朱砂卡口。文件：`src/illustrations/anomalies/anomaly_<key>_emblem.svg`；导出 `export/illustrations/anomalies/anomaly_<key>_emblem_{128,256,512}.{png}` + `_{256,512}.webp`。

### 4.5 卡牌（9-slice 边框 4 档 + 背景）

- 源：`src/ui/card_bg.svg`、`src/ui/card_frame_{common,rare,epic,legendary}.svg`（viewBox 384）。
- 导出：`export/ui/card_*_384.png/.webp`（边距 96）、`export/ui/card_*_192.png/.webp`（边距 48，线上推荐）。
- 稀有度映射：`numeric→common`、`synergy→rare`、`newWeapon→epic`、`evolve→legendary`（对应 `content.FEEL.rarity`）。
- 四档差异：common = tide 边 + wave 细线 + 铜钉；rare = wave 边 + brass 角盖；epic = brass 边 + 朱砂角宝石；legendary = brass 双线 + cinnabar 内线 + 骨白/朱砂角饰。

---

## 5. 卡牌 9-slice 规格与接入

| 项 | 384 源 | 192 导出（推荐） |
|---|---|---|
| 画布 | 384×384 | 192×192 |
| 上/右/下/左边距 | 96 | **48** |
| 中心区 | 96..288 | 48..144 |
| 角饰安全区 | 0..96 | 0..48 |
| 内容内边距 | ≥ 32 | ≥ 16 |
| 拉伸规则 | 四角固定；四边与中心拉伸 | 同左 |
| 叠放 | `card_bg` → `card_frame_<rarity>` → 文本/图标 | 同左 |

- 规格文件：`assets/p20/first48h/9slice-spec.json`。
- 实测图：`preview/card_9slice_guide.png`（384 源导线 + 440×320 拉伸实测 + 四档 + 色板/线宽）；`preview/card_frames.png`。
- Canvas 9 次 `drawImage` 的切片口径见 `docs/art/P20/06-first48h.md` §2；CSS `border-image-slice: 48 fill` 同理。
- 9-slice 正确性：所有装饰（角盖、宝石、铆钉、角刻度）都落在四角 48px 区；边条仅保留圆角主线/内细线/底部潮线，拉伸不断裂；中心区纯墨底不抢文字。

---

## 6. 主线接入建议（只给映射，不写 JS）

主线可直接读取 `assets/p20/manifest.json`：

- **升级三选一卡面**：`card_bg_192` + `card_frame_<rarity>_192`（按 §4.5 映射），图标取 `icons[]` 中 `category ∈ {weapons,evolutions,passives,items}` 的 `png128` / `webp128`；小尺寸 HUD 用 `png32`。进化图标键沿用 `evo_<weapon>`，`mine` 分支「迎潮猎雷」按 `game.js` 继续共用 `evo_mine`。
- **契约卡 / 图鉴 08 海图页**：契约取 `icons/contracts/{heavyTide,calmSea,sacrifice}`；六异象取 `icons/anomalies/<ANOMALY_ORDER id>`，图鉴键用 `anomaly_<id>`（manifest 已给 `codexKey`）。大徽记取 `illustrations.anomalyEmblems[]`。
- **图鉴 07 生态 / 08 海图**：鱼与 BOSS 的旧立绘暂保持不动（本包不含鱼图）；五个 Boss 可换 `illustrations.bossPortraits[].png.256/512`；海图换 `illustrations.mapBadges[].png.256` 或图标版 `icons/maps/<key>`。
- **船坞 / 开场船型**：`illustrations.ships[]` 以 `kind + stage` 索引，`stage` 1/2/3 直接对应 `CONFIG.ship.growth.stages` 的胚船/加固/成型；`codeId` 对齐 `CONFIG.ships`（`sail/ram/lantern/ship_icebreaker/ship_fisher`）。
- **模式选择层 / 主菜单入口**：`icons/modes/<key>` 覆盖剧情、同屏双人、无尽、断粮、残躯、海王试炼（`boss_rush`）、每日潮汐（`daily_tide`）、竞技场（`pvp`）。
- **HUD 状态**：`icons/status/<key>`（32px），`burn/wet/shock/chill/oil/shatter/freeze` 直接对应 `STATUS` 键；`poison` 对应毒刺鱼中毒；`ultimate` 对应风暴之眼；`speed/combo/boss/timer/score/guard/hull` 为 HUD 语义补充。
- **导航**：`icons/nav/<key>` 对应回港/返回/关闭/设置/图鉴/船坞/海图/起锚/暂停/再来/分享/声音。
- **顺风旗 vs 风帆**：程序里两者都叫 `sail`；取图时用目录区分 `items/sail`（顺风旗）与 `passives/sail`（风帆），不要混用。

本包**没有修改任何 `js/**`**；上述接入由主线在合并分支后完成。旧 `assets/icons/*`（Meowa 位图）与旧 `assets/codex/*` 保持原样，不混入本包的图标集。

---

## 7. 复现与自检

```bash
python3 assets/p20/tools/build_assets.py     # 重建全部 SVG/PNG/WebP/预览/manifest/first48h
python3 assets/p20/tools/verify_assets.py    # 自检，期望 checks 全过、errors=0
```

- 依赖：Python 3 + Pillow、本机 `/opt/google/chrome/chrome`（无头栅格化）；不使用 npm 包。
- 构建确定性：SVG 为纯 path/几何指令；无时间戳写进资产内容；同一脚本重复运行得到同一套路径与结构。
- 自检覆盖：108 图标键位与基线代码交叉核对、PNG 尺寸 128/32、透明底（alpha 含 0）、SVG XML 可解析、全资产颜色仅 6 令牌、SVG 内无 `<image>`/`data:image`/`<text>`、插画 512/256/128 与卡牌 384/192 尺寸、first48h 6 图标与 9-slice 48px 边距、来源声明为空外部素材/空 AI 位图。

---

## 8. 授权与来源清单

| 资产族 | 数量 | 来源 | 绘制方式 | 授权 / 凭证 |
|---|---:|---|---|---|
| 图标（11 类） | 108 | 本任务自绘 | Python 生成 SVG path / 几何构图，Chromium 栅格化 | 本项目原创（随仓库交付）；无外部素材 |
| 船只插画（5 船 × 3 阶） | 15 | 本任务自绘 | 同上（`art_ships.py`） | 同上 |
| 海图徽章 | 5 | 本任务自绘 | 同上（`art_emblems.py`） | 同上 |
| Boss 肖像 | 5 | 本任务自绘 | 同上（`art_emblems.py`） | 同上 |
| 异象徽记 | 6 | 本任务自绘 | 同上（`art_cards.py`） | 同上 |
| 卡牌 9-slice 框 + 底 | 5 | 本任务自绘 | 同上（`art_cards.py`） | 同上 |
| 预览/对照图 | 6 + 1 | 本任务自绘 + PIL 排版 | 仅评审用，不进游戏包 | 预览图文字使用系统 Noto CJK（SIL OFL 1.1）渲染，**未嵌入**任何资产文件 |

- **外部素材**：无（`manifest.json` `source.externalAssets = []`）。
- **AI 位图**：无（`source.aiBitmap = []`）；没有把 AI 位图混进图标集。
- **字体**：SVG 内无 `<text>`、无字体嵌入；图标与插画是纯矢量形状。
- **旧素材**：`assets/icons/*`、`assets/codex/*`、`assets/sprites/*` 等既有 Meowa 位图未被修改，也不属于本包来源。若后续要引用外部素材，须单独提供可商用授权凭证并从本包清单外另立条目。

---

## 9. 假设、缺项与边界（请主线知悉）

1. **契约 / 异象已对齐基线代码**：契约 3 枚对应 `js/contracts.js` 的 `heavyTide/calmSea/sacrifice`；异象 6 枚对应 `js/anomalies.js` 的 `reverseTide/thunderstorm/bloodMoon/fishRun/driftFog/goldTide`，图鉴键 `anomaly_<id>` 已写入 manifest。没有自造键。
2. **进化覆盖口径**：`codexdata.EVOLUTIONS` 有 13 条（含分支「迎潮猎雷」）；`game.js` 的分支进化仍复用 `evo_mine` 图标，因此本包交付 12 枚进化图标（12 把可进化武器各一），并已在 §3 标注。
3. **退役条目不重绘**：5 条退役进化、退役被动 `draught`、退役道具 `sonar`、5 把旧武器只在旧图鉴「已退役」位保留原 `assets/icons`，不在 active 图标集；如需旧档专属徽标，另开任务补。
4. **导航 / 部分状态**：`nav/*` 与 `status/{hull,speed,combo,boss,timer,score,guard}` 为 UI 语义提案键，代码尚无统一映射；合并时由主线在 UI 层建映射表。状态中的 8 个异常状态与 `poison`/`ultimate` 已对齐代码。
5. **没有做**：鱼群图标/立绘、音频、特效序列帧、任何 `js/**` 改动、真机/模拟器联调；未替换旧 `assets/icons` 路径，避免破坏现有构建。
6. **Boss 肖像**：按木刻线描交付正面肖像/关键帧，不含厚涂/AI 位图版本；如需写实厚涂立绘应另开任务并单独标注来源与生成记录。
7. **包体**：`assets/p20/` 不自动进小游戏主包；主线接入时建议只引 `export/icons/png32`、`card_*_192` 与所需的 512/256 插画，SVG 源与预览留仓库，避免顶破包体。
8. **预览图**：`preview/*.png` 与 `first48h/first48h_sheet.png` 含排版文字，仅用于评审与接入说明，不属于图标/插画资产本体。
