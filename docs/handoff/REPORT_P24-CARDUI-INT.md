# P24-CARDUI-INT · 升级选卡（三选一）实机接入报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P24-integration` @ `c97759f`
- 工作分支：`deliver/P24-gameplay`（已汇入 `deliver/P24-integration`）
- 依据：`deliver/P24-visual` 的 `docs/P24/cardui-v2.md`、`docs/P24/src/cardui.*`、`docs/P24/cardui/`、`docs/handoff/REPORT_P24-CARDUI.md`
- 边界：未改 `docs/P24/**` 原稿与 `project.config.json` / 版本号；未删旧资产；未 force、未推 `main` / `p20/integration`。

---

## 0. 热文件改动段（先看这里）

| 文件 | 改动段落 |
|---|---|
| `js/levelup.js`（热文件） | `_layout`（380）：三档几何重写（1280/960 三列等高；844/短屏单列 216 高 + scroll-snap 几何、固定页脚、重抽/跳过按钮命中区）；`open/setChoices/markPicked/close/isFading/update/_appear`（470–670）：入场 60ms 错峰/260ms、选中 140ms、离场 200ms（`active` 立即 false，不延长逻辑停顿）、滚动吸附与 hover/press 状态；`onRawStart/Move/End`、`onTap`（734–870）：844 滑动与点击区分、重抽/跳过命中、锁定/已进化拒绝；`_evoWeaponId/_lockedCard/_cardState/_plainRuleFor/_deltaChipsFor/_iconPlanFor/_pathFor/_cardV2View/_chromeData`（1017–1460）：真实数据视图（行为规则去掉数值、路径两节点+分支/进度、旧→新数值 chips、状态枚举）；`_drawCard/_backdropCanvas/renderBackdrop/render`（1569–1730）：调用 CardUI v2 渲染、离屏背景缓存、页脚/页码/滚动提示；移除旧 `_lineageBadge/_icon/_round` 与 `BUILD_GLYPH`（不再被 v2 使用，节省主包约 18KB）。 |
| `js/design/cardv2.js`（新增，压缩发布） | 新卡面 v2 画布渲染器：固定七段层级、四态、三档尺寸、60ms 错峰/140ms 收束/减少动效、背景/头部/页脚/滚动提示。为守住 4MB 主包，发布文件经 terser 压缩（`-c passes=3 -m --keep-fnames`，24.4KB）；可读源码见 `docs/review/p24/cardui/cardv2.source.js`。 |
| `js/game.js` | `onTap`（342）：新增 `skip` 分支；`input.onRawStart/Move/End`（429–439）：把滑动/悬停透传给 levelup；`_levelupMeta`、`_skipChoice`（3543–3590）：头部元数据与页脚「跳过」（消耗 1 次待选，不重置重抽/保底）；`levelup.open` 传入 `meta`（2558、3518）；`render`（9909、9936）：同步 `reduceMotion/dpr`，升级面板覆盖期间不再绘制 HUD，避免顶栏文字透出。 |
| `js/input.js` | 新增 `onRawStart/onRawMove/onRawEnd` 回调（55–57、185、271、327），供 844 滑动与悬停使用；不改变既有 tap/zone/channel 逻辑。 |
| `js/p24art.js` / `js/images.js` | 新增 `P24_CARDUI_SPRITES`（6 张 P24 卡面图标 + 升级页高低清背景），并入 `ICONS` 随 `ensureIcons` 预热；所有新图片均位于 `assets/art/**` 分包，不占主包。 |
| `assets/art/p24/cardui/icons/*.png` | 从视觉线 `docs/P24/assets/weapons/*.png` 取 6 张 P24 插画，等比缩到 256×256 放入分包（未使用占位图替代）。 |

---

## 1. 接入结果总览

- 卡面层级固定：`类型/状态标签 → 插画图标 → 名称+等级 → 一句话规则（无数字）→ 进化路径（两节点+箭头+分支/进度）→ 数值旧→新 chips → 卡内按钮`。
- 三张同高、文案不撑破卡：1280 三张 524px、960 三张 386px、844 三张 216px；`layout-check.json` 中全部 `equalHeight: true`、`overflows: []`、`violations: []`。
- 四态齐全且不只靠透明度：`available / hover / pressed / selected / unpicked / locked / evolved`；未解锁=朱红斜纹+锁 SVG+条件进度，已进化=琥珀环+勾章+高亮带，选中后其余两张=骨白边+去饱和遮罩+「未选」chip+禁用按钮。
- 844×390：单列滚动（卡 756×216、gap 8、可视区 278、首屏露出下一张 54px），真实拖拽后吸附到 `y=224`；页脚固定 `bottom:10` 高 46，重抽/跳过命中区均 44px；显示「滑动看 3 张牌」+圆点+`1/3` 页码，滚到第 2 张为 `2/3`。
- 动效：三张 `delay i*60ms`、单张 260ms `cubic-bezier(.22,1,.36,1)`、`translateY(12px) + scale(.985) + 淡入`；选中 140ms 收束/扫光/角标内收；离场 200ms，`active` 在 `close()` 立即置 false，世界逻辑不延长停顿；`prefers-reduced-motion`/设置减少动效时 `appear=[1,1,1]`，无位移动画。
- 数据：`picksRequired=1` 保持；三张卡不重复；重抽后仍为单选且三张不重复（重抽状态/保底不重置）。
- 图标：关键 6 张 P24 图已接；`裂浪重炮` 暂用同家族 `icon_broadside.png` 占槽，待补清单见 §7。

---

## 2. 实机截图与录屏（`docs/review/p24/cardui/`）

| 档位 | 可用态 | 已选态 | 备注 |
|---|---|---|---|
| 1280×720 | `levelup-v2-1280x720-available.png` | `levelup-v2-1280x720-selected.png` | 另：`-hover.png`、`-unavailable.png`（未解锁×2+已进化）、`-reduced-motion.png` |
| 960×540 | `levelup-v2-960x540-available.png` | `levelup-v2-960x540-selected.png` | 三列等高 386px |
| 844×390 | `levelup-v2-844x390-available.png` | `levelup-v2-844x390-selected.png` | 另：`-scrolled-2.png`（滚到第 2 张，页码 2/3） |
| 录屏 | `levelup-v2-flow-1280x720.mp4` | — | 27.48s / 25fps / 1280×720：战斗→升级面板弹出→悬停→选一张→其余两张转未选→淡出→回到战斗，并重复一次升级 |

- 截图均为 `preview.html` 实机 Canvas 渲染（同一套游戏代码与资源），非静态 HTML 稿。
- 录屏由实际运行中的 `preview.html` 录制（Playwright video → ffmpeg H.264 mp4）；选卡后 200ms 离场在 25fps 下保留若干帧，可见选中收束与其余两张「未选」。

---

## 3. 布局 / 行为断言（`layout-check.json` / `picks-check.json`）

- 1280×720：`mode=columns, tier=lg, heights=[524,524,524], overflows=[], violations=[], selectedStates=[selected,unpicked,unpicked]`；hover=`[available,hover,available]`；unavailable=`[locked,locked,evolved]`；reducedMotion=`{reduced:true, appear:[1,1,1]}`。
- 960×540：`mode=columns, tier=md, heights=[386,386,386], overflows=[], violations=[], selectedStates=[selected,unpicked,unpicked]`。
- 844×390：`mode=scroll, tier=sm, heights=[216,216,216], overflows=[], violations=[]`；`scroll={cardH:216, viewH:278, viewTop:48, nextVisiblePx:54, snaps:[0,224,448], scrollable:true, rerollHitH:44, skipHitH:44}`；`scroll2={idx:1,y:224,cardY:[-176,48,272]}`；`dragSnap={idx:1,y:224,target:224}`；`scrollTap={active:false,picked:[1],pending:0}`。
- 三档 `rulesHaveDigits: []`：一句话规则统一为行为描述；数值全部进入 chips（`旧→新`/倍率/数量）。
- `picks-check.json`：
  - 打开：`picksRequired=1, picksLeft=1, ids=[evolveBroadside,evolveBroadsideBranch,whirlpool], unique=3`；
  - 重抽后：`used=true, picksRequired=1, picksLeft=1, unique=3`（不重置为多选，重抽状态保留）；
  - 选一张后：`active=false, closing=0.2, picked=[0], pending=0, picksLeft=0, states=[selected,unpicked,unpicked], ctas=[择定此牌,未选,未选], scene=game`；
  - 260ms 后：`active=false, closing=0, choices=0, scene=game`；
  - 跳过：`active=false, pending=0, scene=game`。

---

## 4. 性能前后数据（同一 85% 探针：`tools/p24/cardui_perf.py`）

| 档位 | 指标 | 改前（`perf-before.json`） | 改后（`perf-after.json`） | 结论 |
|---|---|---:|---:|---|
| 1280×720 | 面板期间逻辑帧 p95 | 0.10 ms | 0.10 ms | 持平 |
| 1280×720 | 升级场景 rAF p95 | 16.8 ms | 16.8 ms（3 次 16.8–16.9） | 持平（60Hz 上限，±0.1 噪声） |
| 960×540 | 面板期间逻辑帧 p95 | 0.10 ms | 0.10 ms | 持平 |
| 960×540 | 升级场景 rAF p95 | 16.9 ms | 16.8 ms（3 次 16.8） | 持平/略好 |
| 844×390 | 面板期间逻辑帧 p95 | 0.10 ms | 0.10 ms | 持平 |
| 844×390 | 升级场景 rAF p95 | 16.8 ms | 16.9 ms（3 次 16.8–16.9） | 持平（噪声内） |

- 背景改为离屏缓存后单帧只做一次 `drawImage`；`renderP95` 1280 为 6.6ms（改前 4.8ms），仍在 16.7ms 帧预算内；rAF p95 与逻辑 p95 未变差。
- 探针口径：打开升级面板后 `g.update(1/60)` 连续 400 次取 p95；随后在 rAF 中执行 `levelup.update(1/60)+game.render()` 120 帧，统计 rAF 间隔 p95。原始 JSON 已落盘。
- 动画没有延长面板总停顿：`close()` 里 `active` 立即为 false，世界逻辑立即恢复；200ms 仅用于离场淡出，不接受额外输入 gate。

---

## 5. 门禁结果

| 项 | 结果 |
|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS：语法解析 132 个文件通过；模块图 132 文件 / 375 条本地 import 缺失 0。**说明**：本沙箱无 `douyinide`/IDE 窗口，模拟器重编译与 console 扫描按 `--skip-sim` 跳过（脚本明确标注未验证模拟器）；已额外用 Playwright 实跑 `preview.html` 三档页面无 pageerror。 |
| `node tools/check_text_values.mjs` | PASS：34 项，失败 0 |
| `node server/package-check.mjs` | PASS：主包 229 文件 **3.98 MB**（上限 4.00 MB，余量约 0.02 MB）；分包 146 文件 4.96 MB（上限 20 MB）。主包守住 4MB：图标移入 `assets/art` 分包、移除旧图标绘制代码、压缩新增渲染器。 |
| `python3 tools/ui_snapshots/run.py` | PASS：18 张（6 屏 × 3 视口）。**基线更新说明**：仅有意更新 `levelup_1280x720.png`、`levelup_960x540.png`、`levelup_390x844.png` 三张（旧卡面整体换新稿）；其余 15 张未更新且通过（menu/result/worldmap 0.0000%，hud ≤0.03%）。 |
| `python3 tools/regress/run.py --quick` | PASS：通过 680 项，失败 0 项（含单面板单选、`picksRequired=1`、连续 10 次升级、双人升级串行、面板暂停、重抽/跳过/槽位补位等） |
| 附加 `check_ui_clean` / `check_old_style` | PASS（UI 范围旧色/旧字体/圆团图标/开发文字/emoji 0 命中） |

---

## 6. 设计稿与实机数据对齐说明

- 视觉稿静态样张的 1280 示例写的是「舷侧火炮 Lv4 + 风帆 Lv1」与「伤害 10→11」；仓库真实配置 `CONFIG.evolution.broadsideLv=2`、`sailLv=1`，且进化由 `cannon.evolved` 切换扇形连发（`fan:5`、`burnDps:6`、`burnTime:2.5`、`burnRadius:44`），并不会把 Lv4 伤害 10 变成 11。实机卡面按真实状态生成：路径显示 `舷侧火炮 Lv2 + 风帆 Lv1`，chips 来自 `CONFIG.weapons.broadside` 当前等级 → `fan` 及 `CONFIG.evolution`；裂浪重炮按 `evoBroadsideBranch*` 配置显示 `每舷 5 发 / 伤害 ×1.15 / 穿透 4 / 射速 ×1.22（更慢）`；唤潮螺 Lv1→Lv2 显示 `伤害 6→8 / 半径 90→105 / 间隔 3.2→2.85s / 涡数 1→2`。未手写或伪造任何数值。
- 规则句只写行为：已覆盖 18 把武器、11 个被动、全部 22 条进化、3 张补给、奇遇/船改；兜底文本会剥离数字 token。截图中的三张展示卡规则与视觉稿逐字一致。
- 页脚新增「跳过」：仅普通等级面板可用（奇遇/1:20 保底禁用），跳过会消耗 1 次待选并回到战斗/下一面；不重置重抽状态与保底。

---

## 7. 待补图标清单（不拿占位图当终稿）

已交付并接入的 P24 插画（6 张，位于 `assets/art/p24/cardui/icons/`）：

- `broadside`（舷侧火炮）、`evo_broadside`（连环炮阵）、`whirlpool`（唤潮螺）、`evo_whirlpool`（深渊潮汐）、`ballista`（船首弩）、`evo_ballista_branch`（猎首重弩）。

**待补独立 P24 512 插画（当前占槽方式：同家族/P20 图标或路径 SVG 兜底，不应当作终稿）：**

1. **裂浪重炮（`evo_broadside_branch`）**：当前按稿暂用同家族 `icon_broadside.png` 占槽；需补 `icon_evo_broadside_branch.png` 后替换 `CARD_V2_ICON.evo_broadside_branch` 并重跑证据。
2. 武器（15）：`dolphin`(海豚伙伴)、`charge`(突进冲角)、`tentacle`(章鱼幼体)、`frost`(寒潮领域)、`mine`(水雷)、`beacon`(灯塔光束)、`whalesong`(鲸歌)、`trawl`(拖网)、`depthcharge`(深水炸弹)、`whaleoil`(鲸油喷筒)、`cleaver`(斩浪斧)、`tether`(缚潮索)、`ricochet`(回潮刃)、`lightning`(引雷桅杆)、`lantern`(照明灯笼)。
3. 进化（19）：`evolveBroadsideBranch`(裂浪重炮)、`evolveLightning`(风暴之心)、`evolveFrost`(深渊寒潮)、`evolveTentacle`(深渊触须)、`evolveMine`(深渊雷区)、`evolveMineBranch`(迎潮猎雷)、`evolveBeacon`(焚天灯塔)、`evolveBeaconBranch`(猎潮灯塔)、`evolveCharge`(破城冲角)、`evolveChargeBranch`(回旋冲角)、`evolveDolphin`(鲸群)、`evolveDolphinBranch`(破浪箭豚)、`evolveWhalesongBranch`(引潮鲸歌)、`evolveTrawl`(深渊拖网)、`evolveDepthcharge`(连环震爆)、`evolveWhaleoil`(燃海鲸油)、`evolveCleaver`(回澜斩)、`evolveTether`(绞海双索)、`evolveRicochet`(裂潮轮刃)。
4. 被动 / 补给 / 船改 / 奇遇（11 被动 `sail/compass/ram/net/school/tide/keel/loader/ember/undertow/barnacle`、`repair/repair2/repair3`、8 船改、奇遇选项）：当前走既有 P20 图标或卡面路径 SVG 波浪印兜底；若视觉线要求全插画口径，一并补独立 P24 卡面图。

> 说明：以上 15 武器、19 进化、被动的图标 key 已在 `images.ICONS` 中可加载（P20 版本），不会空白/emoji/字形；但风格仍是 P20 而非 P24 新绘，故列入待补。

---

## 8. 复现

```bash
# 三档截图 + 四态 + 844 滑动/断言 + 27s 录屏
python3 tools/p24/cardui_evidence.py

# 只重跑截图/断言（不录屏）
python3 tools/p24/cardui_evidence.py --skip-video

# 性能前后探针
python3 tools/p24/cardui_perf.py

# 门禁
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
node server/package-check.mjs
python3 tools/ui_snapshots/run.py
python3 tools/regress/run.py --quick
```
