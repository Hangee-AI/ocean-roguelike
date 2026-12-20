# P24-CARDUI · 升级选卡（三选一）重做交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P24-integration` @ `ad412e2`；工作分支：`deliver/P24-visual`（续 `4b2f8ad`）
- 日期：2026-12-20
- 边界：只出设计与规范。**未改 `js/**`、`assets/**`、`project.config.json`、版本号**；未删旧稿（`docs/P24/screens/upgrade-*.png` 原样保留）；未 force、未推 `main` / `p20` / `integration`。
- 依据：`docs/P24/ui-system-v1.md`（P24-02）+ `docs/P24/cardui-v2.md`（本次专项重做规范）。

---

## 1. 交付文件

| 类别 | 路径 |
|---|---|
| 重做规范 | `docs/P24/cardui-v2.md`（并在 `docs/P24/ui-system-v1.md` 追加 §11 指引） |
| 高保真源 | `docs/P24/src/cardui.html`、`docs/P24/src/cardui.css`、`docs/P24/src/cardui.js` |
| 截图目录 | `docs/P24/cardui/`（1280×720 / 960×540 / 844×390 各自 5 态 + 844 滚到第 2 张 + 减少动效帧 + 六态对照板） |
| 自动检查 | `docs/P24/cardui/layout-check.json` |
| 出图脚本 | `docs/P24/tools/shoot_cardui.py`（Playwright/Chrome；可复现） |
| 本报告 | `docs/handoff/REPORT_P24-CARDUI.md` |

截图清单（PNG，精确尺寸）：

- `upgrade-v2-1280x720-{available,hover,pressed,selected,unavailable}.png`、`upgrade-v2-1280x720-reduced-motion.png`
- `upgrade-v2-960x540-{available,hover,pressed,selected,unavailable}.png`
- `upgrade-v2-844x390-{available,hover,pressed,selected,unavailable}.png`、`upgrade-v2-844x390-scrolled-2.png`
- `state-board-1900x620.png`（可选 / 悬停 / 按下 / 已选 / 未解锁 / 已进化 六帧对照）

---

## 2. 截图现状 vs 改版（逐条）

现状基准：用户提供的实机截图 + `docs/review/p24/evidence/views/P24-04_0.5.0_99024a0_levelup_1280x720.png` / `..._levelup_844x390.png`（`deliver/P24-integration`）。

| # | 维度 | 截图现状（实机） | 改版（P24-CARDUI v2） | 对应证据 |
|---:|---|---|---|---|
| 1 | 整体基调 / 背景 | 纯墨青渐变 + 轻网格，与主菜单新版暗黑轮换背景脱节 | 直接用 `docs/P24/bg/ink-tide-home/composite-1280x720.webp` 作底，叠 `#041013` 暗幕与暗角，海面/船影可辨但不抢卡 | `cardui-1280x720-available.png` |
| 2 | 卡面材质 | 偏平玻璃感，大块空白；无海面纹理/颗粒 | 墨青三段渐变 `#102A2F→#0A1F25→#07181D` + 同源背景以 `luminosity` 13% 叠作卡面纹理 + 木纹细线 + 6–8% 颗粒 | 四态对照板、`upgrade-v2-960x540-available.png` |
| 3 | 图标 | 白色单色线稿 / 字形感剪影（如「海豚伙伴」的鱼形符号），与 P24 插画口径不一致 | 统一 P24 插画 PNG：`icon_evo_chain_battery`（连环炮阵）、`icon_broadside`（裂浪重炮同家族暂代）、`icon_whirlpool`（唤潮螺）、`icon_evo_abyss_tide`（深渊潮汐）；锁 / 勾 / 刷新 / 跳过均为路径 SVG，不用字形 / emoji | `cardui.js` `ICON` / `SVG` |
| 4 | 名称与类型 | 类型、稀有度、名称挤在卡顶，小字分散；信息重心不明 | 顶栏左侧类型标签（进化 / 分支进化 / 武器升级 + 形态质变 / 破甲 / 控场）+ 右侧状态 chip；图标居中；名称 26px Serif + 右侧 `Lv4 → 质变` / `Lv1 → Lv2`；来源行独立 | `upgrade-v2-1280x720-available.png` |
| 5 | 一句话规则 | 说明与数值混排、字号过小，读不出「打什么 / 怎么打」 | 只写行为、不写数值，固定 2 行槽位（`min-height: 2.96em`，2 行截断）：如唤潮螺「在最密处聚怪，船底生涡，把鱼群往涡心拖拽。」 | `cardui-v2.md §2.1 / §7` |
| 6 | 进化路径 | 只有底部一条窄条（`→同潮薪 1/2·0/1` 一类），结构与条件难读 | 独立路径框：标题（`进化路径` / `进化路径 · 分支`）+ 两节点 + 箭头 SVG + 条件尾注；分支写明「与 连环炮阵 二选一」；未解锁写 `未解锁 · 当前 1/2（唤潮螺 Lv1）` | 三档 available / unavailable |
| 7 | 数值变化 | 混在描述里，无 `旧→新` 视觉层级 | 独立 chips：`每舷 4→5 发`、`伤害 10→11`、`每舷 5 发`、`伤害 ×1.15`、`穿透 4`、`射速 ×1.22（更慢）`、`伤害 6→8`、`半径 90→105`、`间隔 3.2→2.85s`、`涡数 1→2`；固定两行槽 | `cardui-v2.md §7` |
| 8 | 三张卡同高 | 卡高相同但中段大片留白，文案长短会顶到按钮区 | 1280/960 三列 `grid stretch` 卡高 100%；规则/路径/数值/按钮固定槽位，CTA `margin-top:auto` 贴底；三档实测同高：1280=520、960=380、844=216；溢出 0 | `layout-check.json` |
| 9 | 四态区分 | 三张卡都以金边为主，状态几乎只靠描边亮度 / 透明度；选中后无明显变化 | ① 可选：琥珀 34% 边 + 角标 + 次按钮<br>② 悬停：上浮 3px + 亮边 + 角标外扩 + 顶部薄光；按下：下沉 2px + 角标内收 + 内阴影 + 实心按钮<br>③ 已选：琥珀外环 4px + 角标收束到 13px + 顶部「✓ 已选 · 待确认」带 + 主按钮；其余卡转「未选」（去饱和 32% + 亮度 76% + 骨白边 + `未选` chip + 禁用按钮）<br>④ 不可选：未解锁 = 朱红斜纹 + 朱红边 + 锁 SVG + `未解锁` chip + 条件尾注 + `未满足条件`；已进化 = 琥珀环 + 勾章 + 顶部「✓ 已进化 · 形态质变」带 + 禁用按钮 | `state-board-1900x620.png`、三档 `{available,hover,pressed,selected,unavailable}.png` |
| 10 | 已选「收束」 | 选中后仍与未选卡同形，只描边微亮 | 选中 140ms 收束：角标从外缘收到内 13px、边框/外环转琥珀、卡片 1.015→1.0、一次 140ms 扫光、顶部高亮带落下；其余卡 120ms 转未选态 | `upgrade-v2-1280x720-selected.png`、`cardui-v2.md §5` |
| 11 | 不可选（未解锁 / 已进化） | 实机未给出清晰不可选卡面；仅靠颜色/透明度不够 | 未解锁与已进化两套形状语言：朱红斜纹 + 锁 vs 琥珀环 + 勾章 + 高亮带；正文仍可读（不整卡 opacity 压暗）；条件与进度写全 | `upgrade-v2-1280x720-unavailable.png`、对照板 ⑤⑥ |
| 12 | 844×390 短屏 | 三列硬挤在 844 宽里，字极小；底部只有「重抽·免费 1 次」；无滑动提示 | 单列纵向可滑（`scroll-snap-type: y mandatory`）：卡 756×216、gap 8、可视区约 278 高，首屏露出下一张卡顶部约 50px；**页脚固定**（底 10、高 46）：左「重抽 1 次」「跳过」拇指按钮（命中区 ≥44px），右「滑动看 3 张牌」+ 圆点 + `1/3`；头部另有一枚「滑动看 3 张牌」琥珀提示；滚到第 3 张时页码变 `3/3`、锁定卡对齐顶部 | `upgrade-v2-844x390-*.png`、`layout-check.json` |
| 13 | 页脚信息 | 实机页脚仅重抽，缺跳过 / 构筑 / 目标 | 1280/960：重抽 1 次（保底不重置）+ 跳过 + 本局构筑（3 武器图标 + 等级 + 被动）+ 本局目标（猎兽人 · 斩杀 珊瑚礁母 1:24/3:00）+ 操作提示；844 只留拇指区重抽 / 跳过 + 滑动提示 / 页码 | `upgrade-v2-1280x720-available.png` 页脚 |
| 14 | 进场动效 | 实机无明确入场节奏（直接出现或统一淡入） | 三张卡 60ms 错峰（delay 0 / 60 / 120ms）、单张 260ms `cubic-bezier(.22,1,.36,1)`、`translateY(12px) scale(.985) + opacity 0 → 0/1`；头/页脚 180ms 淡入；选中 140ms 收束；hover 120–160ms、按下 90ms | `cardui.css` 关键帧、`cardui-v2.md §5` |
| 15 | 减少动效 | 无专门退化 | `prefers-reduced-motion: reduce` 或 `?reduced=1`：三张卡直接显示（无错峰/位移/淡入），取消 hover 抬升/按下位移/扫光/收束动画，仅保留边框颜色切换；背景按 P24-BG 静止；已出验证帧 | `upgrade-v2-1280x720-reduced-motion.png` |
| 16 | 暗黑口径 | 实机偏暗但卡面材质与主菜单背景不同调 | 深海墨青 `#06161B` 底 + 墨青渐变卡面 + 骨白文字 `#F0E6D2` + 琥珀高亮 `#D9A441/#F0C36A` + 朱红仅警示 `#C94B3A`；**无米白纸卡、无浅色面板提亮、无字形/emoji 图标** | 全部截图 |
| 17 | 内容层级完整度 | 规则、路径、数值三项存在但层级混乱 | 固定顺序：顶栏（类型 + 状态）→ 插画图标 → 名称 + 等级 → 一句话规则 → 进化路径 → 数值变化 → 卡内按钮；三张卡与四档状态均不缺项 | `cardui-v2.md §2.1` |

---

## 3. 真实卡牌数据（全部取自仓库现有实现）

| 卡 | 类型 / 状态样例 | 图标 | 一句话规则（做什么，不含数值） | 进化路径 | 数值变化 |
|---|---|---|---|---|---|
| 连环炮阵 | 进化 · 形态质变；已选态样例 | `docs/P24/assets/weapons/icon_evo_chain_battery.png` | 两舷扇形连发，炮弹引燃油污，炸开一整片火墙。 | 舷侧火炮 Lv4 + 风帆 Lv1 → 连环炮阵（分支：裂浪重炮 二选一） | 每舷 4→5 发；伤害 10→11；附燃 6/秒×2.5s；爆燃半径 44 |
| 裂浪重炮 | 分支进化 · 破甲；悬停/按下态样例 | `docs/P24/assets/weapons/icon_broadside.png`（同家族暂代，见 §6） | 压成双舷重炮，重弹贯穿鱼群，震湿点燃并掀开水墙。 | 舷侧火炮 Lv4 + 风帆 Lv1 → 裂浪重炮（与 连环炮阵 二选一） | 每舷 5 发；伤害 ×1.15；穿透 4；射速 ×1.22（更慢） |
| 唤潮螺 | 武器升级 · 控场；可选态样例 | `docs/P24/assets/weapons/icon_whirlpool.png` | 在最密处聚怪，船底生涡，把鱼群往涡心拖拽。 | 唤潮螺 Lv1 → 深渊潮汐（需 唤潮螺 Lv2 + 潮汐共鸣 Lv1 · 当前 1/2） | 伤害 6→8；半径 90→105；间隔 3.2→2.85s；涡数 1→2 |
| 深渊潮汐 | 进化 · 控场；未解锁态样例 | `docs/P24/assets/weapons/icon_evo_abyss_tide.png` | 漩涡不再消失，持续打湿周围鱼群，接雷接冰。 | 唤潮螺 Lv2 + 潮汐共鸣 Lv1 → 深渊潮汐（未解锁 · 当前 1/2） | 漩涡 +1；半径 ×1.18；拉力 ×1.35；持续打湿 接雷 / 冰 |

来源：`js/codexdata.js`（`EVOLUTIONS.broadside` / `branchName` / `EVOLUTIONS.whirlpool`）、`js/config.js`（`weapons.broadside`、`weapons.whirlpool` 等级表与 `evolution`）、`js/cards3.js`（唤潮螺 Lv1→Lv2 的 `cardRule`）。未新增/篡改任何数值与卡名。

**路径格式说明**：按真实 `EVO_CHAINS`，`裂浪重炮` 与 `连环炮阵` 是同源分支（二选一），不存在「连环炮阵 → 裂浪重炮」的父子关系；稿件按真实数据写成「舷侧火炮 + 风帆 → 裂浪重炮（与 连环炮阵 二选一）」，箭头格式由「唤潮螺 Lv1 → 深渊潮汐」与各进化卡覆盖。

---

## 4. 动效规格摘要（完整版见 `cardui-v2.md §5`）

| 动作 | 时长 | 缓动 | 起点 → 终点 |
|---|---:|---|---|
| 三张卡错峰进场 | 单张 260ms；延迟 0 / 60 / 120ms | `cubic-bezier(0.22,1,0.36,1)` both | `translateY(12px) scale(.985)` + opacity 0 → `translateY(0) scale(1)` + opacity 1 |
| 头部 / 页脚 | 180ms | 同上 | 淡入，不做推镜缩放 |
| 悬停 | 120–160ms | 同上 | 上浮 3px、边框 `#F0C36A`、角标 9→5px、顶部薄光 |
| 按下 / 松手 | 90ms / 120ms | `.4,0,.2,1` / `.22,1,.36,1` | 下沉 2px + 内阴影 + 实心按钮 → 回弹 |
| 选中收束（一次性） | **140ms** | `cubic-bezier(0.22,1,0.36,1)` | 角标外缘→内 13px；边框 + 4px 外环；scale 1.015→1.0；一次 120–140ms 扫光；顶部「已选 · 待确认」带落下 4px 淡入 |
| 其余卡转未选 | 120ms | 同上 | 去饱和 32% + 亮度 76% + 骨白 16% 边 + `未选` chip + 禁用按钮 |
| 确认 / 离场 | 200ms | 同上 | 选中卡微亮后整页淡出；不阻塞跳过 |
| 减少动效 | 0ms | — | 直接显示终态；无错峰/位移/淡入/扫光/收束；仅保留 ≤120ms 边框颜色变化 |

---

## 5. 自动检查结果（`docs/P24/cardui/layout-check.json`）

- **同高**：1280×720 三卡 `[520, 520, 520]`；960×540 `[380, 380, 380]`；844×390 `[216, 216, 216]`，全部 `equalHeight: true`。
- **卡内无溢出**：三档 `overflows: []`（卡片内容/CTA 未越过卡底，`scrollHeight ≤ clientHeight + 1`）。
- **视口无越界**：三档 `badCount: 0`（滚动容器内卡片除外，由滚动容器裁剪）。
- **844 短屏**：`hintVisible: true`、`footerFixed: true`、`scrollable: true`；页码 `1/3`（顶部）→ `2/3`（滚到第 2 张）→ `3/3`（滚到锁定卡）；滚动容器 `y=48..326`，页脚固定在底部 10px。
- **对照板**：`state-board-1900x620.png` 六帧同高 `[498×6]`，无溢出。

---

## 6. 素材与缺口

- 背景：`docs/P24/bg/ink-tide-home/composite-1280x720.webp`（P24-BG 暗黑轮换背景）。
- 图标：`docs/P24/assets/weapons/icon_evo_chain_battery.png`、`icon_broadside.png`、`icon_whirlpool.png`、`icon_evo_abyss_tide.png`、`icon_ballista.png`（构筑栏）。
- **已知缺口（不阻塞）**：`裂浪重炮` 暂无独立 P24 512 切片图（现有 `raw_icon_evo_broadside` 对应连环炮阵）。本稿用同家族 `icon_broadside.png` 占住插画槽位，风格一致；主线若补 `icon_evo_broadside_branch.png`，替换 `cardui.js` `ICON.branch` 与运行时图标 key 即可，布局无需改动。
- 未使用任何浅色/骨白纸面素材、未使用新画风；无字形/emoji 图标（印章用波浪路径 SVG）。

---

## 7. 合规与门禁

| 项 | 结果 |
|---|---|
| 是否改 `js/**` / `assets/**` / `project.config.json` / 版本号 | 未改；仅新增 `docs/P24/cardui/**`、`docs/P24/src/cardui.*`、`docs/P24/tools/shoot_cardui.py`、`docs/P24/cardui-v2.md`，并追加 `docs/P24/ui-system-v1.md §11`、本报告 |
| 是否删旧资产 | 未删；旧 `docs/P24/screens/upgrade-*.png` 等原样保留 |
| 是否 force / 推 main / p20 / integration | 未 force；仅提交 `deliver/P24-visual` |
| 禁用词（最/第一/稳赚/必赢）与收益承诺 | 画面与规范均未出现；卡面文案仅为机制与数值 |
| 未上线功能（PvP / 联机）卖点 | 未涉及 |
| 字形 / emoji 顶图标 | 无；所有图标为插画 PNG 或路径 SVG |
| 浅色纸卡 / 提亮 UI 面板 | 无；全部深海墨青底 + 骨白文字 + 琥珀高亮 |
| 适龄提示 / 隐私入口口径 | 本界面不涉及适龄/隐私入口；未改 `docs/release/` 与运行时口径 |
| 截图尺寸校验 | 1280×720 / 960×540 / 844×390 精确匹配，无越界 |

---

## 8. 主线接入要点（本包不改 `js/**`）

详见 `docs/P24/cardui-v2.md §8`：

1. `js/levelup.js` 卡片数据：规则句拆成 `rule`（只写行为）+ `deltas`（旧→新/倍率）；路径用 `EVO_CHAINS` 生成两节点 + 箭头 + 分支/条件尾注；未解锁写 `当前 n/m`。
2. 图标切到 P24 插画资源；保留 key 回退但禁字形/emoji。
3. 状态枚举：`available / hover / pressed / selected / unpicked / locked / evolved`；按 `cardui-v2.md §3` 组合边框/角标/纹理/chip/按钮，不只调 alpha。
4. 布局：1280/960 三列等宽同高；844 单列 `scroll-snap` + 固定页脚（重抽/跳过命中 ≥44px）+「滑动看 3 张牌」提示与页码；页脚补「跳过」。
5. 动效：入场 60ms 错峰 260ms；选中 140ms 收束；`prefers-reduced-motion` 直接显示。
6. 背景：叠在 P24-BG 轮换背景当前帧上（或静态 `ink-tide-home` composite）+ 暗幕。

---

## 9. 复现

```bash
python3 docs/P24/tools/shoot_cardui.py
```

依赖：Playwright + 系统 Chrome（`/opt/google/chrome/chrome`）。生成 `docs/P24/cardui/*.png` 与 `layout-check.json`。
