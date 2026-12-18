# REPORT P20-06 · 全套图标、卡图与关键插画（墨海手记）

> 任务：P20-06 全套图标、卡图与关键插画（P20 美术/UI 主持，拥有视觉否决权）。
> 分支：`deliver/P20-06`。
> 基线：`p19-rc1`（annotated tag 对象 `0942d67` → commit `09c3b8a064b4f3e204c671486f20b73e405184aa`）。
> 写入范围：只新增 `assets/p20/**`、`docs/art/P20/**`、`docs/handoff/REPORT_P20-06.md`；**未改 `js/**`**。

---

## 0. 结论摘要

- **48h 先行包**：6 图标（2 武器 + 2 进化 + 2 被动）+ 9-slice 卡框 + 1 张对照说明，已放入 `assets/p20/first48h/`，主线可直接接入升级面板，不阻塞 P20-01。
- **全量资产**：**108 枚图标**（15 武器 / 12 进化 / 11 被动 / 15 道具 / 3 契约 / 5 终局 / 6 异象 / 5 地图 / 8 模式 / 12 导航 / 16 状态）、**5 船 × 3 阶（15 张）**、**5 海图徽章**、**5 Boss 肖像**、**6 异象徽记**、**卡牌 9-slice 4 档框 + 卡底**。
- **制作方式**：100% 自绘矢量（Python 几何 SVG path → 无头 Chromium 栅格化 → PNG/WebP）；**0 AI 位图、0 外部素材、0 字体嵌入**。
- **自检**：`python3 assets/p20/tools/verify_assets.py` → **checks=1703 / errors=0**。
- **视觉约束**：仅 6 令牌色、统一线宽（128 viewBox: 5.5/2.6/2.4）、唯一左上 45° 光、无 emoji / 浅色圆团 / 混合笔触；旧 `assets/icons/*` Meowa 位图未改动、未混入本包。
- **远端推送**：`BLOCKED_AUTH`（提供的 PAT 经 GitHub API 为 **401 Bad credentials**），按约定立即停手改走 **bundle 交付**，未推 main、未 force、未伪造 push 证明（见 §8）。

---

## 1. 基线核对与内容口径

任务给的基线 tag `p19-rc1` 为 annotated tag，`git rev-parse p19-rc1` 是 tag 对象 `0942d67`，`git rev-parse p19-rc1^{}` 才是 commit `09c3b8a064b4f3e204c671486f20b73e405184aa`，与任务括号里的 `09c3b8a` 一致；本分支从 `p19-rc1` 切出。

按基线代码（`js/`，09c3b8a）核对后的实际内容口径：

| 类别 | 基线事实源 | 基线数量 | 本包图标数 |
|---|---|---:|---:|
| 武器 | `CONFIG.weapons` / `codexdata.WEAPON_ORDER` | 15（含 `trawl` / `depthcharge` / `whaleoil`） | 15 |
| 进化 | `codexdata.EVOLUTIONS` / `hud.js EVO_INFO` | 13 条（含分支「迎潮猎雷」，沿用 `evo_mine` 图标） | 12 |
| 被动 | `codexdata.PASSIVE_ORDER` / `CONFIG.weapons` | 11（含 `ember` / `undertow` / `barnacle`；`draught` 已退役） | 11 |
| 道具 | `codexdata.ITEM_ORDER` / `CONFIG.items` | 15（含 `tar` / `bell` / `grapple` / `moor`；`sonar` 已退役） | 15 |
| 契约 | `js/contracts.js` `CONTRACT_ORDER` | 3（`heavyTide` / `calmSea` / `sacrifice`） | 3 |
| 终局 | `content.BIOME_BOSSES` / `codexdata.BOSS_ORDER` | 5 | 5 |
| 异象 | `js/anomalies.js` `ANOMALY_ORDER` | 6（`reverseTide` / `thunderstorm` / `bloodMoon` / `fishRun` / `driftFog` / `goldTide`） | 6 |
| 地图 | `codexdata.MAP_ORDER` | 5 | 5 |
| 模式 | `menu.js` / `worlddata` / `modes.js` / `endless.js` / `challenges.js` / `trials.js` / `pvp` | 8（剧情 / 同屏双人 / 无尽 / 断粮 / 残躯 / 海王试炼 / 每日潮汐 / 竞技场） | 8 |
| 导航 | UI 导航（提案键） | 12 | 12 |
| 状态 | `statusConfig.STATUS` + `poison` + `ULTIMATE` + HUD 语义 | 16 | 16 |
| **合计** | | | **108** |

船：`CONFIG.ships` 为 3 基础船（`sail` / `ram` / `lantern`）+ 2 蓝图船（`ship_icebreaker` / `ship_fisher`），本包交付 5 艘 × 3 阶，manifest 里以 `codeId` 对齐。

> 重要：本分支基于 `p19-rc1`，内容比仓库 main 快照（28244a0）更新（例如 15 武器/15 道具/3 契约/6 异象/8 模式）。本包按 `p19-rc1` 代码键位制作；`verify_assets.py` 已与基线 `js/` 交叉核对 45 个以上键位。

---

## 2. 资产清单与文件统计

| 目录 | 内容 | 文件数 |
|---|---|---:|
| `assets/p20/src/` | 144 个 SVG 源（108 图标 + 15 船 + 5 海图徽章 + 5 Boss + 6 异象徽记 + 5 卡牌） | 144 |
| `assets/p20/export/` | 图标 432（108×4：png128/png32/webp128/webp32）+ 插画 155（船 75、海图 25、Boss 25、异象 30）+ 卡牌 20 = 607 | 607 |
| `assets/p20/preview/` | 6 张评审对照图 | 6 |
| `assets/p20/first48h/` | 6 图标源/导出 + 卡框/卡底（SVG/PNG/WebP）+ 9-slice 规格 + 对照图 | 47 |
| `assets/p20/tools/` | 8 个 Python 脚本（lib / 图标 / 插画 / 卡牌 / 构建 / 自检等） | 8 |
| `assets/p20/manifest.json` | 总清单（路径 / 键 / 名称 / 覆盖 / 9-slice / 来源） | 1 |
| **合计** | | **813** |

大小：`assets/p20` 约 13 MB（含 SVG 源、两档 PNG/WebP、512 插画与预览；预览与 SVG 源不必进主包）。

### 2.1 图标覆盖率明细

| 类别 | 数量 | 键位 | 代码对应 |
|---|---:|---|---|
| `weapons` | 15 | `broadside` `lightning` `lantern` `dolphin` `whirlpool` `charge` `frost` `mine` `beacon` `ballista` `whalesong` `tentacle` `trawl` `depthcharge` `whaleoil` | `CONFIG.weapons` / `WEAPON_ORDER` 全覆盖 |
| `evolutions` | 12 | `evo_broadside` `evo_lightning` `evo_whirlpool` `evo_frost` `evo_mine` `evo_beacon` `evo_tentacle` `evo_trawl` `evo_depthcharge` `evo_whaleoil` `evo_ballista` `evo_whalesong` | `EVO_INFO` 12 把可进化武器全覆盖；13 条图鉴项中分支「迎潮猎雷」按 `game.js` 复用 `evo_mine` |
| `passives` | 11 | `sail` `compass` `ram` `net` `school` `tide` `keel` `loader` `ember` `undertow` `barnacle` | `PASSIVE_ORDER` 全覆盖 |
| `items` | 15 | `repair` `raft` `ghost` `sail` `powder` `vortex` `horn` `stasis` `recon` `light` `cloak` `tar` `bell` `grapple` `moor` | `ITEM_ORDER` 全覆盖（`items/sail` 与 `passives/sail` 分目录） |
| `contracts` | 3 | `heavyTide` `calmSea` `sacrifice` | `CONTRACT_ORDER` 全覆盖 |
| `endgames` | 5 | `reef` `ice` `village` `graveyard` `trench` | `BIOME_BOSSES` 全覆盖 |
| `anomalies` | 6 | `reverseTide` `thunderstorm` `bloodMoon` `fishRun` `driftFog` `goldTide` | `ANOMALY_ORDER` 全覆盖（图鉴键 `anomaly_<id>` 已写入 manifest） |
| `maps` | 5 | `lagoon` `strait` `isles` `abyss` `vortex` | `MAP_ORDER` 全覆盖 |
| `modes` | 8 | `story` `coop` `endless` `no_supply` `bare_hull` `boss_rush` `daily_tide` `pvp` | 8 个现有模式全覆盖 |
| `nav` | 12 | `home` `back` `close` `settings` `codex` `dock` `map` `start` `pause` `retry` `share` `sound` | UI 导航提案键（manifest 标注） |
| `status` | 16 | `hull` `burn` `wet` `shock` `chill` `freeze` `oil` `shatter` `poison` `speed` `combo` `boss` `timer` `score` `guard` `ultimate` | 8 异常状态 + `poison` + `ultimate` 对齐代码；其余 HUD 语义提案键 |
| **合计** | **108** | | |

每个图标均有：`src/icons/<cat>/<key>.svg`、`export/icons/png128/<cat>/<key>.png`、`export/icons/png32/<cat>/<key>.png`、`export/icons/webp128/<cat>/<key>.webp`、`export/icons/webp32/<cat>/<key>.webp`。

### 2.2 关键插画明细

| 族 | 数量 | 文件 | 尺寸/导出 |
|---|---:|---|---|
| 五艘船（5 × 3 阶） | 15 | `src/illustrations/ships/ship_<kind>_s<1..3>.svg`（kind: sail/ram/lantern/icebreaker/fisher；manifest `codeId`: sail/ram/lantern/ship_icebreaker/ship_fisher） | SVG + PNG 512/256/128 + WebP 512/256 |
| 海图徽章 | 5 | `src/illustrations/maps/map_<key>_badge.svg` | 同上 |
| Boss 肖像/关键帧 | 5 | `src/illustrations/bosses/boss_<key>_portrait.svg` | 同上 |
| 异象徽记 | 6 | `src/illustrations/anomalies/anomaly_<key>_emblem.svg`（key 同 `ANOMALY_ORDER`） | 同上 |
| 卡牌 9-slice | 5 | `src/ui/card_bg.svg` + `card_frame_{common,rare,epic,legendary}.svg` | 384 源（边距 96）+ 192 导出（边距 48），PNG/WebP |

### 2.3 48h 先行包（不阻塞 P20-01）

- 6 图标：`weapons/broadside`（舷侧火炮）、`weapons/lightning`（引雷桅杆）、`evolutions/evo_broadside`（连环炮阵）、`evolutions/evo_lightning`（风暴之心）、`passives/sail`（风帆）、`passives/compass`（罗盘）。
- 位置：`assets/p20/first48h/icons/<cat>/<key>_{png128,png32,webp128,webp32}.{png,webp}` + `.svg`。
- 卡框/卡底：`assets/p20/first48h/card_frame_*_{192,384}.png`、`card_bg_*`、SVG。
- 规格：`assets/p20/first48h/9slice-spec.json`（source 384/margin 96 → export 192/margin 48；slice 上右下左 48；四角固定、边与中心拉伸；稀有度映射 numeric→common / synergy→rare / newWeapon→epic / evolve→legendary）。
- 对照说明：`assets/p20/first48h/first48h_sheet.png` 与 `docs/art/P20/06-first48h.md`。

---

## 3. 抽检 10 个图标（32px 辨轮廓 / 128px 有细节）

依据：`preview/icons_32_check.png`（实际 32px + 2× 最近邻放大）与 `preview/icons_128_sheet.png`。

| # | 键 / 名称 | 32px 辨认依据（剪影 + 一点高亮） | 128px 细节 | 判定 |
|---|---|---|---|---|
| 1 | `weapons/broadside` 舷侧火炮 | 横向深色船体 + 左右两截黄铜炮管 + 两朵朱砂炮口焰；一横两点的轮廓独占 | 甲板灯、舷窗、小帆、船板斜排线、底部四峰浪 | 可辨 |
| 2 | `weapons/trawl` 拖网 | 左边小艇 + 右边大三角网袋 + 网中亮青鱼，整体呈向右张开的“口袋” | 骨白网线网格、网口铜环、两尾鱼、船尾小桅与帆 | 可辨 |
| 3 | `evolutions/evo_lightning` 风暴之心 | 顶部朱砂菱形 + 深色心形云 + 骨白独眼 + 两条金黄折线雷，独有“心+眼+双雷”轮廓 | 断弧铜环、云内斜排线、多叉落雷、云外碎雷 | 可辨（与基础 `lightning` 不混：基础为云+桅杆+单折线） |
| 4 | `evolutions/evo_trawl` 深渊拖网 | 整格黄铜大网 + 底部浪线 + 中央一点朱砂（网心鱼眼） | 五条纵向网线、三道弧形横网、网中青鱼与深色鱼、四角铜坠 | 可辨（与基础 `trawl` 不混：基础有小艇且网为骨白，进化整网黄铜占满） |
| 5 | `passives/compass` 罗盘 | 圆环 + 骨白盘面 + 上朱砂下黄铜的指针轴，独有圆盘十字针 | 8 方位刻度、斜排线盘面、顶环、中心轴孔 | 可辨 |
| 6 | `items/tar` 焦油罐 | 倾斜黄铜罐 + 右侧墨色油滩 + 朱砂火星，独有“罐倒黑滩”剪影 | 罐盖、箍带、油面骨白反光、油泡、底部浪线 | 可辨（与 `powder` 桶不混：桶直立带骷髅，罐倾斜出油） |
| 7 | `contracts/heavyTide` 重潮契约 | 左侧高浪卷顶 + 浪尖铜冠（三尖）+ 浪下小船 + 右下铜币星 | 浪体排线、骨白浪脊、朱砂警示星、铜币星纹、船帆 | 可辨（三契约分别以巨浪王冠 / 静海封炮月 / 船肋献火区分） |
| 8 | `anomalies/bloodMoon` 异象·血月 | 深色铜牌中央一枚大朱砂圆月 + 下方青绿浪线 + 右下被划掉的骨白十字 | 月面暗部斜线、云带、三层浪、海面倒影、斜杠封治疗 | 可辨（铜牌切角+四角铆钉统一异象身份） |
| 9 | `maps/vortex` 海图·深渊裂谷 | 深色切角牌上同心青绿弧环 + 中心朱砂点 + 四周骨白落石 | 三圈断崖弧（含黄铜内环）、中心骨白涡线、四角岩块、左上折页角 | 可辨（五海图靠环礁/冰崖/高脚屋/沉船/涡眼区分） |
| 10 | `status/poison` 状态·中毒 | 青绿毒滴剪影 + 滴内骨白骷髅（两个墨眼点）+ 朱砂小獠牙线 | 毒滴斜排线、骷髅轮廓、上升三点气泡、底部朱砂齿痕 | 可辨（与 `wet` 水滴不混：毒滴内有骷髅与气泡） |

补充抽检：`evolutions/evo_whalesong`（鲸身+向内双箭头声环+断弧环）与 `evo_ballista`（鲸骨弓+独矢贯穿双环）已在 128 重绘为基线「引潮鲸歌 / 猎首重弩」；`modes/boss_rush`（朱砂底牌+五尖王冠+獠牙）与 `modes/daily_tide`（半日半月+潮线）在 32px 下也可区分。

---

## 4. 9-slice 卡框规格与实测

| 项 | 值 |
|---|---|
| 源图 | 384×384，四边边距 96 |
| 导出图 | 192×192，四边边距 48 |
| slice (192 口径) | top 48 / right 48 / bottom 48 / left 48 |
| 拉伸规则 | 四角固定，四边与中心拉伸 |
| 叠放顺序 | `card_bg` → `card_frame_<rarity>` → 文本/图标 |
| 内容内边距 | 建议 x/y ≥ 16（192 口径） |
| 稀有度映射 | `numeric→common` / `synergy→rare` / `newWeapon→epic` / `evolve→legendary` |
| 实测 | `preview/card_9slice_guide.png`：384 源导线 + 440×320 真实切片重排 + 四档预览；`first48h_sheet.png`：196×250 拉伸例。四角角饰完整、边条连续、中心纯墨底不抢字 |
| 接入规格 | `docs/art/P20/06-first48h.md` §2（CSS border-image 与 Canvas 9 次 drawImage 口径） |

---

## 5. 复现与验证记录

```text
$ python3 assets/p20/tools/build_assets.py
icons weapons: 15 / evolutions: 12 / passives: 11 / items: 15 / contracts: 3
icons endgames: 5 / anomalies: 6 / maps: 5 / modes: 8 / nav: 12 / status: 16
icon grids rendered: 11 8
ships: 15 / maps: 5 / bosses: 5 / anomaly emblems: 6 / cards: 5
manifest written; icons = 108
done -> /workspace/ocean-roguelike/assets/p20

$ python3 assets/p20/tools/verify_assets.py
checks=1703 errors=0
```

自检覆盖（`verify_assets.py`）：

- 108 图标键位与基线代码交叉核对（`config.js` 武器/被动、`codexdata.js` 道具/地图、`contracts.js` 契约、`anomalies.js` 异象、`content.js` 终局、`trials.js` 模式、`config.ships` 船只）。
- 每枚图标 PNG 128×128 / 32×32 尺寸、RGBA 透明底（alpha 存在 0）、WebP 存在、SVG XML 可解析。
- 全资产颜色仅含 6 令牌；SVG 中无 `<image>` / `data:image`；无 `<text>`（图标/插画均纯矢量形状）。
- 插画 512/256/128 PNG + 512/256 WebP 尺寸；卡牌 384/192 尺寸与 slice 96/48 规格；first48h 6 图标与 9-slice JSON 校验。
- 来源声明：`externalAssets=[]`、`aiBitmap=[]`、`reproduce` 命令存在。

其他检查：

- `git status` 仅新增 `assets/p20/`、`docs/art/P20/`（以及本报告）；`js/**` 无任何改动（`git diff -- p19-rc1 -- js/` 为空）。
- 未使用外部图片 / 字体文件 / AI 生成位图；未生成或修改 `assets/icons/*` 等旧素材。
- 旧 `assets/p20` 目录大小约 13 MB（含 144 个 SVG 源、607 个导出、预览与先行包）；主线接入时建议只挑 `export/icons/png32`、`card_*_192` 与所需 256/512 插画。

---

## 6. 缺项与风险（如实列出）

1. **退役条目不重绘**：5 条 P19-10 退役进化、退役被动 `draught`、退役道具 `sonar`、5 把旧武器（anchor 等）只保留旧 `assets/icons/*` 的图鉴「已退役」位，不在本套 108 枚 active 图标内。
2. **鱼群图标/立绘不在本次 P20-06 清单**：任务列出的是武器/进化/被动/道具/契约/终局/异象/地图/模式/导航/状态 + 5 船/5 海图/5 Boss/6 异象/卡框，未要求 12 种鱼；旧鱼图保持不动。
3. **提案键（非缺漏但需主线映射）**：`nav/*` 12 个键与 `status` 中 `hull/speed/combo/boss/timer/score/guard` 在基线代码里没有统一图标映射表；manifest 已标注 `status: proposed-key`。`status` 的 8 个异常状态、`poison`、`ultimate` 已对齐代码。
4. **无 JS 接入**：按协作约定只交资产与规格，未改 `js/**`、未接图鉴/升级面板/HUD、未跑模拟器截图；9-slice 用 PIL 真实切片验证而非游戏内 Canvas 实测。
5. **Boss 肖像为木刻线描正面肖像/关键帧**，未做厚涂或 AI 位图版本；如需写实厚涂立绘需另立任务并单独标注来源/生成记录，不得混入本图标集。
6. **包体**：未评估把 512/256 插画全部打进小游戏主包后的体积；建议按需引入（见 `docs/art/P20/06-assets.md` §9.7）。
7. **预览图含排版文字**（非资产本体）：`preview/*.png` 与 `first48h_sheet.png` 仅评审用；生成预览时使用系统 Noto CJK 字体渲染文字，未嵌入任何交付 SVG。

---

## 7. 授权与来源清单（摘要）

| 资产族 | 数量 | 来源 | 授权 / 凭证 |
|---|---:|---|---|
| 图标 11 类 | 108 | 本任务自绘（程序化 SVG） | 本项目原创，随仓库交付；无外部素材 |
| 船只 5×3 阶 | 15 | 本任务自绘（`art_ships.py`） | 同上 |
| 海图徽章 / Boss 肖像 | 5 / 5 | 本任务自绘（`art_emblems.py`） | 同上 |
| 异象徽记 / 卡牌框底 | 6 / 5 | 本任务自绘（`art_cards.py`） | 同上 |
| 预览对照图 | 6 + 1 | 自绘 + PIL 排版 | 仅评审用，不进游戏包 |

- 外部素材：**无**（无外部图片、无外部字体文件、无第三方插画）。
- AI 位图：**无**；未用 AI 位图冒充线描美术。
- 详细逐类来源与复现说明见 `docs/art/P20/06-assets.md` §8。

---

## 8. git ls-remote 证明

- **远端推送：BLOCKED_AUTH / 未交付到远端。**
  - `git push -u origin deliver/P20-06` 返回：`remote: Invalid username or token. Password authentication is not supported for Git operations.`（退出码 128）。
  - 同一凭据请求 `GET https://api.github.com/user` → **HTTP 401**，响应 `{"message": "Bad credentials", ...}`（凭据无效/已失效）。
  - 按任务约定「403 立刻停手走 bundle，不报假 push」立即停手；未推 `main`、未 `push -f`、未改远端 URL；token 未写入任何仓库文件、报告或 git 提交（仅临时 `/tmp/askpass.sh`）。
- **`git ls-remote` 实际输出（匿名可读，证明远端无本分支）：**

```text
$ git ls-remote https://github.com/Hangee-AI/ocean-roguelike.git refs/heads/deliver/P20-06
(无输出；远端不存在 deliver/P20-06)

$ git ls-remote --heads https://github.com/Hangee-AI/ocean-roguelike.git | wc -l
72

$ git ls-remote --tags https://github.com/Hangee-AI/ocean-roguelike.git p19-rc1
0942d678ff04946731818a468ff6f3898d7c7d56	refs/tags/p19-rc1
```

- **实际交付（bundle，替代推送）：**
  - 本地分支：`deliver/P20-06`（基线 `p19-rc1` = `09c3b8a`）；交付 HEAD 以 `git log -1 --oneline deliver/P20-06` 为准（本报告随最终提交入库）。
  - 共享盘 bundle：`/trae/shared/agv2_61d84177bf03fe6348c895adf254f045a8a97687/P20-06/P20-06.bundle`
  - 工作区副本：`/workspace/P20-06.bundle`（便于直接取用）
  - 范围：`deliver/P20-06 ^p19-rc1`（仅含本任务 2 个提交；前置 `p19-rc1` tag → `09c3b8a`，远端 tag 可匿名读取，接收方先 `git fetch origin tag p19-rc1` 即可；不重复携带 P19 历史大包）。
  - 校验：同目录 `P20-06.bundle.sha256`（`sha256sum P20-06.bundle`）；共享盘另附本报告副本 `REPORT_P20-06.md`。
  - 应用方式：`git fetch <bundle> deliver/P20-06:deliver/P20-06` 或 `git bundle unbundle <bundle>`；随后 `git checkout deliver/P20-06` 即可看到 `assets/p20/` 与三份文档。
- **补推方式（凭据恢复后）**：在仓库根执行 `git push -u origin deliver/P20-06`（非 force）；无需重做资产。
