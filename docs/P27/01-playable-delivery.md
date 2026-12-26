> **P27.1 口径修正（2026-12-26）**：遗物统一为 **37**（旧基线 29 + P27 新 8；方案表 25→33 为旧口径错误）；P27 事件链统一为 **4 条**（mirrorFleet / mirrorLamp / forgeWreck / whaleMarket，各 3 幕共 12 个事件 kind），运行时 `eventKinds: 15` 是旧 3 + 新 12 的事件种类数，不是事件链数。默认解锁节奏已恢复（新档 3 图/3 船/4 模式，按局数逐步解锁）；全解锁只作测试开关 `?p27=all` / `?unlock=all`。P27.1 收口与未完成项见 `docs/P27/02-p271-closeout.md`。

# P27 可试玩交付（第一版，2026-12-26）

## 现在可直接玩

- 主入口：<https://hangee-ai.github.io/ocean-roguelike/>（自动跳 `preview.html`）
- 线上部署：`gh-pages @ 536203a`；代码分支 `deliver/P27 @ 9632e18`
- 打开即全解锁 8 海域、9 船、9 模式；「起锚出海」走原有流程，从海图可选 07 镜潮海 / 08 熔潮海沟

## 本版接入内容

- 8 海域（新增 07 镜潮海、08 熔潮海沟）、9 船（新增 08 照影号、09 铸潮号，成品立绘）
- 30 主动武器 / 17 被动 / 39 进化 / 28 敌鱼 / 4 精英 / 12 异象 / 81 成就（运行时 `__P27.data.counts`）
- 船坞 / 备战沿用 P26 全屏整页：左侧大船箭头轮换，右侧分页签选项；不弹窗、不密排
- 战斗内升级沿用底部三选一带，不遮战场；攻击无抖屏；P27 音效走低中频合成，不用旧高频音
- 新海域开局不再被旧「初见」大卡阻塞

## 已做验证

| 项目 | 结果 | 证据 |
|---|---|---|
| 构建门禁 `build-gate --skip-sim` | PASS | 语法 133 文件 / 模块图缺失 0 |
| `release-check --skip-sim` | PASS（5 项；模拟器重编译未验证） | 语法/文案/server/裁剪/降级断言 |
| `check:pack` | PASS（主包 4,187,460 / 4,194,304 B，余 6,844 B） | 新船图在 `assets/art` 分包 |
| `check:text` / `check:audio` | PASS | 文案单源、88 cue 映射 |
| 线上 URL 实机 | 通过（重试一次绕过 CDN 503） | `p27=true`, `version=P27.0`, counts 全量, 无 console/page error；可进船坞看照影号；可进镜潮海到 `scene=game` |
| 镜潮海 185s 步进 | 结算 `result`；首次进化 74.0s；9 次选择；Boss 二阶段 | `mirrorcannon → evolveMirrorcannon` |
| 熔潮海沟 185s 步进 | 结算 `result`；首次进化 66.8s；8 次选择；Boss 二阶段 | `moltencannon → evolveMoltencannon` |
| 1440×900 整页截图 | 12 张 | `docs/P27/shots/` |

## 未完成 / 未验证（不能当作 P27 终验）

- 没有 3 分钟不剪实时录屏；185s 对局用逐帧步进验证，不是实时游玩录像
- 8 把新武器、12 条进化、6 被动、8 遗物、4 契约、4 事件链、6 异象、6 词缀未逐项人工过一遍
- 新契约 `resolve` 目前只写内存，未落盘持久化
- P27 新敌鱼 / 精英 / 环境物件使用 Canvas 矢量绘制（新船已是成品立绘）；与旧图精细度仍有差距
- 390×844 等移动视口本轮未做 P27 逐页截图
- 遗物口径 37（旧基线 29+8）与方案表 25→33 不一致；事件计数 15 不等于 4 条事件链
- 没有真机 / 抖音 IDE 验证；模拟器重编译被跳过

## 截图索引

- `docs/P27/shots/home_1440x900.png`、`chart_8regions_1440x900.png`、`dock_9ships_1440x900.png`、`prep_1440x900.png`
- `dock_mirror_ship_1440x900.png`、`dock_ember_ship_1440x900.png`
- `battle_mirror_1440x900.png`、`battle_ember_1440x900.png`、`upgrade_belt_1440x900.png`
- `live_home_1440x900.png`、`live_dock_mirror_1440x900.png`、`live_battle_mirror_1440x900.png`