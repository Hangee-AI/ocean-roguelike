# 怒潮孤帆 P27.1 收口记录（2026-12-26）

**结论：P27.1 未通过，不能宣称 P27 完成，不进入 P28。** 代码与成品美术在本轮已收口到可运行构建，但实时试玩在 Boss 二阶段/通关上未达标，音频试听与平台项阻塞；按任务单「用户本人试玩确认才算过」继续留在 P27.1 返修。

- 代码/美术/证据提交：`0b88574`（本文件在其后单独提交）
- 公开试玩地址：https://hangee-ai.github.io/ocean-roguelike/ （全解锁测试入口加 `?p27=all`）
- 本地验证服务：`http://127.0.0.1:8125/preview.html`

## 逐项状态（P27.1-01 ~ 07）

| 项 | 状态 | 说明 |
|---|---|---|
| P27.1-01 两图 3 分钟实时录屏与逐项内容验收 | **未完成（阻塞）** | 已录两段真实键鼠、有头 Chromium 480×270 实时不剪录屏（无步进/无固定种子/无锁血）。镜潮海：181s 录屏（游戏内 t=172.9s，62.6s 进化镜光炮，存活到 Boss 出现阶段后阵亡，`scene=result`，Boss `hp=340/tide=false`，**未进二阶段**）；熔潮海沟：194s 录屏（游戏内 t=100.8s 阵亡结算）。两局都未通关、未覆盖 Boss 二阶段，也未逐项拿全 8 新武器/12 进化/6 被动/8 遗物/4 契约/4 事件链/6 异象/6 词缀的实机时间码；不拿旧步进（含 god 锁血）数据冒充。3 种新流派通关未验证。 |
| P27.1-02 新敌鱼/精英/环境成品美术 | **部分完成** | 成品 PNG 已生成并接入运行时：16 张敌鱼/精英（`assets/art/p27/enemy/`）、2 张 Boss（`boss/boss_{mirror,ember}.png`）、2 张环境（`env/env_{vent,oil}.png`，折光礁复用 `enemy/reefCrystal.png`），共 20 张 256×256 RGBA 透明底 + 6 张 512×512 新船，全部无文字无水印；`p27data.js` 已给 12 种 P27 敌鱼注册 `KIND_LOOK`（`p27Fish_<id>` 走真图，提亮 + 微光轮廓），精英经 `_drawFishArt` 包装用 `p27Elite_<id>`，Boss 叠加/镜像船用真图，折光礁/油池/喷口改用 PNG 并保留状态叠层（证据：`evidence/art_assets.json`、`evidence/art_runtime_probe.json`、`shots/p271/*_battle_mirror.png`）。新武器弹体/命中/死亡表现已补（碎镜弹/余烬弹、飞刃残影、命中碎屑、击杀碎镜/余烬爆散，0.42s、无震屏）。**未完成**：蒸汽柱仍为矢量；新武器时序帧未单独录制归档；两局实时录屏 `eliteKills=0`，精英战斗中实际出图未截到；逐张人工目检无占位未全量归档。 |
| P27.1-03 契约持久化与计数口径 | **已完成** | `js/contracts.js` 的 `readStore` 保留扩展契约（`mirrorPact/echoDebt/emberPact/ashOath` 等），旧档可读可存；实测见 `evidence/contracts_persist.txt`（mirrorPact 1/1/0 跨 reload；旧档 `heavyTide 3/2/1`、`calmSea 1/1/0`、`runs:5` reload 后保留，接 `ashOath` 后仍保留）。运行时计数统一：`relics:37`（旧 29+新 8；方案表 25→33 为旧口径错误）、`eventChains:4`（mirrorFleet/mirrorLamp/forgeWreck/whaleMarket 各 3 幕）、`eventKinds:15`（旧 3+新 12）；`docs/P27/01-playable-delivery.md` 已加口径修正。 |
| P27.1-04 解锁节奏、冷启动与五视口 | **已完成** | 默认恢复：新档 3 图/3 船/4 模式；runs≥3 加 strait/isles + ram/lantern/ship_icebreaker + 其余模式；runs≥5/7/9 依次加船、图；全解锁仅测试开关 `?p27=all`/`?unlock=all`/`sessionStorage.p27_test_all=1`。实测见 `evidence/unlock_rhythm.txt`（FRESH/RUNS_3/5/7/9/TEST_ALL 无报错）。干净浏览器五视口（390×844/452×506/844×390/960×540/1440×900）逐页截图 45 张（`shots/p271/`）：`overflow=0`、`hits=0` 页面 0、pageerror 0（`evidence/five_viewports.json`）。 |
| P27.1-05 新音效与命中反馈复验 | **未完成（阻塞）** | 静态门禁通过：`npm run check:audio` PASS（88 cue / 62 调用点）；`p27game.js` 无 `pendingShake/shake(` 调用（不震屏）；P27 音效为低/中频合成（如 `p27_mirror` 520→880Hz 正弦 + 1040→1320Hz 三角 vol .05、`p27_oil` 90→55Hz、`p27_steam` 260→180Hz），命中碎屑只在 `p27OnHit` 真命中时触发。**未完成**：3 把新武器对比录屏、频谱/响度量化、手机小音量真人试听记录（本环境无音频输出/真机，无法替代人耳试听）；返修清单：真机试听后再定。 |
| P27.1-06 平台状态 | **BLOCKED** | 真实手机真机：0；正式抖音 AppID：无；抖音开发者工具/抖音 IDE：本环境不可用；模拟器重编译：`--skip-sim`（未验证）；真实外部玩家试玩：0。均不得用内部测试代替。 |
| P27.1-07 最终交付与试玩确认 | **未完成** | 公开地址与提交已给（见上）；两图 3 分钟录屏有了但卡在「Boss 二阶段/通关」不达标；逐项证据不齐；用户本人试玩确认未做。 |

## 返修清单（下一轮 P27.1 继续）
1. 平衡/生存返修：镜潮海在 Boss 上涌（约 2:20）前后，真实键鼠试玩 172.9s 阵亡；需查 Boss 前伤害/弹幕密度或玩家生存手段，使真实操作能进 Boss 二阶段并结算，再补两图 3 分钟+Boss 二阶段+结算的不剪录屏。
2. 补蒸汽柱成品图并接入；实机截到 4 种精英成品图；补 3 把新武器弹体/命中/死亡时序帧（逐帧 6 张以上）归档。
3. 实时两局逐项拿到 8 新武器/12 进化/6 被动/8 遗物/4 契约/4 事件链/6 异象/6 词缀 ID 与时间码；至少 3 种新流派通关。
4. 手机/外放小音量真人试听 3 把新武器，记录响度与刺耳/循环嗡鸣返修项。
5. 真机/正式 AppID/抖音 IDE/真实外部玩家仍标 BLOCKED，待用户提供。

## 证据索引
- `docs/P27/evidence/p27_realtime_mirror.mp4`（181s，真实键鼠，镜潮海；原 252s 录屏去掉浏览器关闭后尾部空屏 72s，未剪游戏段）
- `docs/P27/evidence/p27_realtime_ember.mp4`（194s，真实键鼠，熔潮海沟）
- `docs/P27/evidence/p27_rec_mirror.json` / `p27_rec_ember.json`：逐 10s 采样、升级选卡、契约交互、死亡与最终状态
- `docs/P27/evidence/five_viewports.json` + `docs/P27/shots/p271/`（45 张）
- `docs/P27/evidence/art_assets.json` / `art_runtime_probe.json`
- `docs/P27/evidence/contracts_persist.txt` / `unlock_rhythm.txt`
