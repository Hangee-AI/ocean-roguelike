# P29 内容返修 · 阶段二：旧 5 图「专属海域生态」

> 日期：2026-12-30　分支：`deliver/P27.3`　范围：只做局内内容；不改根 `game.js`、不改主包 JS。

## 这轮加了什么

给最早通关、也最容易被玩家反复刷的 5 张老海图各补一套**专属海域生态**：1 只专属精英 + 1 个环境机关 + 1 个成就。每张图的精英、机关和成就都按海域主题独立命名、配色和规则，而不是换色复用。

| 海域 | 专属精英 | 精英打法 | 环境机关 | 机关应对 | 成就 |
|---|---|---|---|---|---|
| 珊瑚礁湖 lagoon | 礁冠喷贝 `p29CoralWarden`（吸潮喷贝底） | 珊瑚吸潮 | 珊瑚回春泉 `spring`：青圈停船回 2.6% 船体/秒，持续 7 秒 | 停进青圈回船体 | 珊瑚守门人 `p29_eco_reef` |
| 冰裂海峡 strait | 冰脊猎手 `p29IceStalker`（冲撞鱼底） | 冰裂冲锋 | 冰裂喷流 `fissure`：蓝圈 1.25 秒预警后喷发，9 伤害 + 船减速 2.4 秒 | 裂圈亮起就横切离开 | 破冰猎手 `p29_eco_ice` |
| 渔村浅滩 isles | 渔火蛟 `p29PyreEel`（电鳗底） | 渔火电袭 | 拦潮渔网 `net`：金圈 8 秒，网内敌鱼减速 | 把敌鱼引进金圈，网内减速 | 渔火守夜 `p29_eco_village` |
| 沉船墓场 abyss | 沉船爆骸 `p29WreckShell`（河豚底） | 残骸殉爆 | 沉船炮击 `cannon`：红圈锁定 1.1 秒后落弹，8 伤害 | 红圈锁定 1 秒后落弹，及时离开 | 墓场炮手 `p29_eco_graveyard` |
| 深渊裂谷 vortex | 裂谷潮主 `p29TrenchLord`（先驱鱼底） | 群潮号令 | 裂谷暗流 `maelstrom`：紫涡 6.5 秒，将船往涡心拉；贴涡心每 0.7 秒受 4 伤害 | 逆着涡心拉，别被吸进去 | 裂谷镇潮 `p29_eco_trench` |

## 触发节奏与奖励

- 每张旧图进入局内后，约 13 秒首次出现环境机关；精英首次 20 秒出现，之后每 24–30 秒若场上没有本图精英再召一只。
- Boss 登场期间暂停刷新精英/机关，避免跟 Boss 弹幕叠在一起；同一时间最多 1 只本图精英 + 1 个环境机关。
- 环境机关首次出现时给一条横幅提示具体应对方式（`海域生态 · <机关名>出现：<提示>`），之后进入冷却再出现。
- 精英沿用现有旧鱼/贴图，不新增美术；进入旧图后 P29 接管显示：鱼体下垫一层海域色柔光、外圈加专属色环、头顶标「精英 · <名>」，解决矢量鱼在深海看不清的问题。
- 击破精英：横幅 `精英击破 · <名>`、播放 `p27_evo` 音效、回复 14% 最大船体、闪光，并解锁对应图鉴成就（写入 `g.archive.data.ach`）。
- 精英血量在基础值上 ×1.08；被复用鱼池回收时会清理精英标记，避免普通鱼继承光圈或奖励次数。

## 实现方式（不改主包）

- 新增 `assets/art/code/p29ecosystem.js`（约 23 KB），只挂在 `assets/art` 分包；在 `assets/art/code/p27.js` 中 import 并在 `installP29Variants()` 之后调用 `installP29Ecosystem()`。
- 通过包装 `FishSchool.prototype.update/render/_makeKind`、`Ship.prototype.update`、`Game.prototype.render` 接入：不新增 loop，不改 `game.js`；`Game.prototype.render` 返回后画布变换已恢复，绘制叠加层时按 `viewW/cam.viewW`、`viewH/cam.viewH` 还原坐标，避免旧图 1220→1440 缩放造成圈/名牌错位。
- 状态用 `WeakMap` 按 `runSerial:_worldRegion:biome` 分桶，换局/换图自动重置；旧图精英从 `P27_DEBUG.spawnElite` 生成后转归 P29 管理，删除 `p27Elite` 避免旧图叠加层坐标错位和重影。
- 调试口：`window.__P29.eco = { defs, install, state(g), aura(g), spawnElite(g), spawnEnv(g) }`，错误暂存 `window.__P29_ECO_ERR`。

## 文件

- 新增：`assets/art/code/p29ecosystem.js`
- 修改：`assets/art/code/p27.js`（新增 import 与 `installP29Ecosystem()` 调用）
- 证据：`docs/P29/evidence/p29_eco_probe.json`
- 截图：`docs/P29/shots/p29_eco_{lagoon,strait,isles,abyss,vortex}_{elite,env}_1440x900.png`（共 10 张）

## 验证结果

- `node --check assets/art/code/p29ecosystem.js`、`node --check assets/art/code/p27.js` 通过。
- 实机探针（Playwright Chromium，`preview.html?p27=all&p29=variant`，1440×900）：
  - 5/5 旧图强制生成对应精英，击破后 `eliteKills=1`、回复 14% 船体、追踪表清零、被复用普通鱼 `recycledElite=false`。
  - 5/5 环境机关生效：回春泉 90 帧内船体 58→63；冰裂喷流船体 58→50 且 `slowT=2.15`；渔网内普通鱼 `slowT=0.35`；炮击船体 58→51；暗流将船拉向涡心（距离 74→63）。
  - 25 秒自然计时探针：5/5 图都出现环境机关，5/5 图 20 秒自然刷出对应精英且 25 秒时仍在场（渔火蛟在自动开火下被击杀的回归里也确实结算了 `eliteKills=1`）。
  - 全部 `prep.ecoErr=null`、`page_errors=[]`。
- 截图人工检查：珊瑚回春泉、冰裂喷流、拦潮渔网、沉船炮击、裂谷暗流 5 张环境截图圈位/文案可读；礁冠喷贝等精英截图光圈与名牌对齐、无错位重影。
- 门禁全部通过：`npm run check:pack`（主包 `4,194,158 / 4,194,304 B`，余 146 B；分包 19.54 MB）、`npm run check:text`、`node tools/build-gate.mjs --skip-sim`、`node tools/checks/p273_guards.mjs`。

## 未做 / 下一步（仍然只管内容）

1. 阶段三「构筑质变」（冷门武器进化 / 遗物联动）尚未开始。
2. 旧 5 图生态目前为强制探针 + 25 秒自然计时验证，完整打一局的手感与难度曲线仍需真人实机校准。
3. 精英成就已写入存档 `g.archive.data.ach`，图鉴/成就界面里的展示未单独点开验证。
4. 此前用户点名的局内反复弹契约、拾取/命中难听音效、局内俯视船模与船坞同步、开局武器选择仍属待返修内容，本轮未触碰。

## 交付记录

- 内容分支：`deliver/P27.3` @ `6e62da2`（已 push）。
- 预览部署：`gh-pages` @ `3070166`，同步 `assets/art/code/p27.js` 与 `assets/art/code/p29ecosystem.js` 两个运行时文件。
- 线上校验：`https://hangee-ai.github.io/ocean-roguelike/assets/art/code/p29ecosystem.js` HTTP 200，SHA-1 `6a3a7124201303e4449a9b518a451aaf7c88f76b` 与本地一致；线上 `p27.js` HTTP 200，SHA-1 `ec3cd87570eb948ff0b6a8a61cc28e9e8fc8791e` 与本地一致，已含 `installP29Ecosystem` 调用。（本次线上主页入口直连遇到上游网关 `upstream connect error`，未能完成线上进局实测；本地 8125 端口全量探针与门禁均通过。）
- 线上地址：`https://hangee-ai.github.io/ocean-roguelike/?p27=all`；强制看 Boss 变体可加 `&p29=variant`。
