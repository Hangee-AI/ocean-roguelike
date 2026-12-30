# P29 内容返修 · 阶段一：8 海域 Boss「狂潮变体」

> 日期：2026-12-30　分支：`deliver/P27.3`　范围：只做局内内容，不碰平台/真机/商店/外部试玩。

## 这轮加了什么

通关或已有通关记录的海域，Boss 会以「狂潮变体」再次登场：不是单纯加血，而是换一套出招循环、狂潮首招后强制追加一轮连携招式、二阶段序列重排，并带专属名字、登场预警、阶段规则、提示、得分和遗物奖励（+300 分 / +4 遗物，击杀与结算沿用原 Boss 流程）。

| 海域 | 变体名 | 一阶段循环 | 狂潮招式 | 狂潮连携 | 二阶段变化 |
|---|---|---|---|---|---|
| 珊瑚礁湖 lagoon | 珊瑚礁母·回廊 | 十字潮 → 三叉礁刺 → 扇刺 | 三叉礁刺 | 回廊十字 | 珊瑚柱每轮多立一根，狂潮首招后追加十字礁刺 |
| 冰裂海峡 strait | 冰海巨鲸·回响 | 冲锋 → 冰川奔涌 → 冰棱坠落 | 冰川奔涌 | 回响冰棱坠落 | 浮冰增至 4 块，狂潮首招后追冰棱坠落，撞冰仍可断招 |
| 渔村浅滩 isles | 焚村海妖·双火 | 火墙 → 十字火墙 → 密火圈 | 十字火墙 | 双火密圈 | 火圈增至 4 个，点燃渔屋 +2 |
| 沉船墓场 abyss | 沉船缝合怪·万舰 | 四线舷炮 → 五线齐射 → 铁锚落区 | 五线齐射 | 万舰铁锚落区 | 三艘残骸拖成移动掩体，狂潮首招后追四连铁锚 |
| 深渊裂谷 vortex | 裂谷之喉·双涡 | 狂潮吸噬 → 环形冲击 → 沟底吐石 | 狂潮吸噬 | 双涡环击 | 吸力加重、落石增至 5 枚 |
| 归墟 guixu | 渊眼·归墟之瞳·双瞳 | 十字潮 → 归墟凝视 → 潮眼扇击 | 归墟坍缩 | 双瞳凝视 | 凝视/十字潮/扇击轮转更快，坍缩后追一道凝视 |
| 镜潮海 mirror | 镜潮母·万镜 | 六道对称弹幕 → 十字潮 → 扇击 | 三叉礁刺 | 万镜对称弹幕 | 分裂后追七道对称弹幕，环击外圈扩大 |
| 熔潮海沟 ember | 熔心鲸·倒灌 | 下潜破水 → 六道熔心齐射 → 熔潮喷吐 | 十字潮 | 倒灌齐射 | 八道齐射并点燃油池，所有喷口轮流倒灌 |

新增/修改的专属文案：

- 每只变体的 `name / epithet / hint / cue / tideName / tideLine / p2.phaseName / p2.changes` 全部独立改写，不再复用原 Boss 台词。
- 变体启用时 `BOSS_ENTRIES` 的巨兽条目替换为 `巨兽 · <变体名>`，并写入变体规则说明；登场演出、二阶段、击杀阶段的舞台说明同步换成变体文案。
- 新三海域（归墟 / 镜潮 / 熔潮）原本 `BOSS_SHOW_SPECS` 缺项会回退到礁母舞台文案，本轮在变体安装层按当前 Boss 临时替换对应舞台 spec，不新增 `bossRise_*` 音效键，避免未知音效。

## 启用规则

- URL `?p29=variant` / `?p29=1` 或 `variant=1`：强制开启。
- URL `?p29=off` / `?p29=0` 或 `variant=0`：强制关闭，保留原版 Boss。
- 无参数：世界存档中该海域已 `cleared` / `firstClear` / `clears>0` 时必定开启；否则按 Boss 随机种子 35% 概率开启。
- 变体不新增独立 Boss 种类，不改变原版海图、敌群、掉落和存档结构；旧版 Boss 仍然可以完整遇到。

## 文件

- 新增：`assets/art/code/p29variants.js`（8 个变体数据、`BiomeBoss.spawn/update/_selectAttack/_enrage/_endStrike` 安装包装、`window.__P29` 调试口）
- 修改：`assets/art/code/p27.js`（仅新增 import 与 `installP29Variants()` 调用一行）
- 证据：`docs/P29/evidence/p29_variants_probe.json`、`docs/P29/shots/p29_reef_rise_1440x900.png`、`p29_reef_tide_1440x900.png`、`p29_ember_rise_1440x900.png`、`p29_ember_tide_1440x900.png`、`p29_mirror_rise_390x844.png`、`p29_reef_rise_390x844.png`

## 验证结果

- `node --check assets/art/code/p29variants.js`、`node --check assets/art/code/p27.js` 通过。
- 8 海域强制变体实机探针（Playwright Chromium，`preview.html?p27=all&p29=variant`）：
  - 8/8 输出 `variant=true`，各自一阶段 `pattern` / `tideMove` / 二阶段 `p2seq` 与配置一致；
  - 8/8 二阶段进入狂潮后 `comboDone=true`，并出现 `狂潮连携 · <招式名>` banner 与追加预警；
  - 8/8 `pageerror = 0`；结果见 `evidence/p29_variants_probe.json`。
- 开关回归：`?p29=off` 下珊瑚礁湖仍为「珊瑚礁母」、原序列 `sector → cross → sector`、`variant=false`；清除状态下无参数启动自动变为「珊瑚礁母·回廊」、变体序列、`variant=true`。
- 截图检查：1440×900 与 390×844 下变体名、狂潮标签、舞台文案排版可读；熔潮海沟与镜潮海登场舞台不再显示礁母文案。
- 主包 JS / 根 `game.js` 未改；新增模块只入 `assets/art` 分包。

## 未做 / 下一步（仍然只管内容）

1. 变体的实际难度曲线与操作手感还需完整实机打一把校准（本轮为自动推进到二阶段与狂潮连携的探针验证，没有伪装成真人试玩）。
2. 阶段二「旧 5 图专属生态」（专属敌鱼/精英/环境机关）尚未开始。
3. 阶段三「构筑质变」（冷门武器进化 / 遗物联动）尚未开始。
4. 此前用户点名的局内反复弹契约、拾取/命中难听音效、局内俯视船模与开局武器选择仍属于待返修内容，未在本轮改动。

## 交付记录

- 内容分支：`deliver/P27.3` @ `411ca00`（已 push；文档补记在后续提交）。
- 预览部署：`gh-pages` @ `1530e62`，仅同步 `assets/art/code/p27.js` 与新增 `assets/art/code/p29variants.js` 两个运行时文件。
- 线上校验：`https://hangee-ai.github.io/ocean-roguelike/assets/art/code/p29variants.js` HTTP 200（重试一次后），SHA-1 `1b1ffa1178582cc4abf43a6b122feb96bb8c89c3` 与本地一致；线上 `p27.js` 已含 `import { installP29Variants } from './p29variants.js'`。
- 线上地址：`https://hangee-ai.github.io/ocean-roguelike/?p27=all`；强制看变体可加 `&p29=variant`。

