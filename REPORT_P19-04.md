# P19-04 进化质变演出 · 交付报告

- 基线：`p18/integration4` @ `ed41ebe`（2026-12-15 快照）
- 分支：`deliver/P19-04`（从 `ed41ebe` 切出，不 force、不碰 `main`）
- 基线说明：**P19-03（`deliver/P19-03` @ `88d076f`）尚未合入 `p18/integration4`**，集成分支 HEAD 仍为 `ed41ebe`，因此本分支按任务要求在 `ed41ebe` 上实现，未擅自合并 P19-03，也未改动进化/节奏门槛数值。
- 改动文件：`js/ship.js`、`js/weapons.js`、`js/hud.js`、`js/game.js`、`js/content.js`、`js/settings.js`（仅表现/演出/计时与层级；未改 docs（本任务证据除外）、`_sim/**`、`project.config.json`、`js/menu.js`）
- 探针：`docs/性能/P19-04/probe/p19_04_probe.py`；证据：`docs/性能/P19-04/evidence/`

## 0. 一句话结论

**达标**：15 条基础进化（+3 条分支进化）全部有**持续可见**的船体形变/武器外观变化（进化前/后船体 ROI 变化像素占比 2.08%–25.62%）；确认后演出 **1.350s（单次确认）/ 1.383s（真实双选第二次确认）**，减少动效 **0.433s**、低特效档 **1.117s**，全部 ≤1.8s；演出改为紧凑标题条，无全屏遮罩：**不遮挡 BOSS 预警/弹幕**（预警/弹幕绘制在演出之上，预警红像素 896 枚穿入标题条区域，弹幕亮像素保持可见），**击杀计数/撤离倒计时像素裁切差 0.0**；低特效档与 reduce-motion 均各验一遍且持久形变保留。

## 1. 验收对照

| 验收项 | 目标 | 本分支结果 | 判定 |
|---|---|---|---|
| 15 条进化各有可辨形变/武器外观变化 | 15/15，持续非一次性 | **15/15**（另 3 条分支也具备）船体常驻形变层 + 武器持续形态；逐条 before/after ROI changedFrac 2.08%–25.62% | PASS |
| 选卡→确认→演出→回到局内 | ≤1.8s | 单次确认 **1.350s**（81 帧@60fps）；真实双选第二次确认 **1.383s**（83 帧）；减少动效 **0.433s**（26 帧）；低特效档 **1.117s**（67 帧） | PASS |
| 可被「减少动效」降级 | 有降级路径 | `settings.reduceFx / reduceShake / reduceMotion`：演出 1.35→**0.42s**；`slowmo=0`、无震屏、无镜头 punch/kick、无粒子/水墙；持久形变保留（ROI 差异 6.2 / changedFrac 7.86%） | PASS |
| 不遮挡 BOSS 预警与弹幕 | 预警/弹幕可见 | 卡面绘制顺序改为：船体 → 进化标题条 → `boss.renderOver`（预警/弹幕）→ `cannon.render`（炮弹）→ HUD；压测红像素 896 枚、弹幕亮像素 (221,200,153) 可见 | PASS |
| 击杀计数/撤离倒计时不被覆盖 | 无覆盖 | 标题条与击杀信息板/撤离板/ Boss 血条几何均不重叠；遮挡开/关两帧裁切差 **0.0 / 0.0** | PASS |
| 低特效档 | 验一遍 | `quality=low`：演出 1.1s、无报错、持久形变保留（ROI 8.174 / 16.53%），before/during/after 截图齐全 | PASS |
| 三视口 | 320/390/1280 | 320×568、390×844、1280×720 标题条均不与击杀板/撤离板重叠、无报错 | PASS |
| 门禁 | 全过 | build-gate --skip-sim PASS；check:text 33/0；test:regress 650/0；check:pack PASS（3.57MB/266 文件）；p18_gate PASS 22 / FAIL 0 / BLOCKED 0 | PASS |

## 2. 15 条进化的持续形变（逐条）

实现集中在 `js/ship.js::_drawEvoForms()`（船体常驻形变，不依赖粒子）与 `js/weapons.js` 各武器 `render()` 的 `evolved` 常驻形态；所有改动只读 `evolved/variant`，不改碰撞/数值/判定。

| 进化 | 形态（副标题） | 持续可见变化 | 船体 ROI 差异（meanAbsDiff / changedFrac） | 证据 |
|---|---|---|---:|---|
| 连环炮阵 | 舷炮展开 · 铜甲炮廊 | 两舷铜甲炮廊 + 三排双管炮口；燃烧海面持续火膜 | 2.267 / 4.23% | `evidence/shots/broadside_{before,during,after}.png` |
| 风暴之心 | 桅顶双叉 · 常驻电弧 | 船尾双叉引雷高桅 + 线圈环 + 常驻小电弧；武器桅顶持续双叉电环 | 2.716 / 3.60% | `evidence/shots/lightning_*.png` |
| 深渊诱灯 | 船尾巨灯 · 眼瞳灯域 | 船尾吊架巨型铜绿灯体（眼形灯芯）+ 两舷副灯；灯域内圈灯瞳六刻度 | 10.269 / 11.47% | `evidence/shots/lantern_*.png` |
| 鲸群 | 双豚领航 · 鲸群成形 | 船头双豚领航像 + 水弧；海豚体型放大 1.16 + 琥珀背脊/双水环 | 2.335 / 2.12% | `evidence/shots/dolphin_*.png` |
| 深渊潮汐 | 旋螺绕船 · 四臂深涡 | 船周旋螺水环 + 船首海螺 + 两舷涡鳍；漩涡四臂 + 内圈暗涡环 | 1.649 / 2.72% | `evidence/shots/whirlpool_*.png` |
| 破城冲角 | 铁甲船首 · 双刺破城 | 巨型铁甲船首 + 双倒刺 + 铆钉/铁箍；冲刺四道航迹 | 2.579 / 4.07% | `evidence/shots/charge_*.png` |
| 深渊寒潮 | 霜甲覆舷 · 八棱寒潮 | 两舷霜甲 + 船首冰冠 + 四枚常驻冰棱；领域八冰晶 + 内圈霜环 | 2.938 / 3.41% | `evidence/shots/frost_*.png` |
| 深渊触须 | 两舷盘触 · 深渊眼纹 | 两舷盘卷触手 + 吸盘 + 船首眼纹；触手增至更多且尖端琥珀钩环 | 16.839 / 22.18% | `evidence/shots/tentacle_*.png` |
| 深渊雷区 | 双联链雷 · 八刺雷体 | 船尾双联链雷架 + 两枚大雷体；雷体 11.2 半径 + 八触角 | 16.813 / 25.62% | `evidence/shots/mine_*.png` |
| 焚天灯塔 | 船首双塔 · 双灯同照 | 船首高灯塔（条纹塔身 + 顶冠 + 双灯头）；双光束 + 双灯芯 | 4.171 / 6.15% | `evidence/shots/beacon_*.png` |
| 鲸骨巨弩 | 巨弩张臂 · 三矢待发 | 船首巨弩臂 + 三矢待发；弩矢带骨白尾羽 | 2.901 / 2.65% | `evidence/shots/ballista_*.png` |
| 深渊鲸歌 | 双角鲸歌 · 常驻声环 | 船首双鲸骨号角 + 常驻声波弧；船周常驻双声环 | 3.826 / 5.20% | `evidence/shots/whalesong_*.png` |
| 深渊拖网 | 双绞金网 · 停船不瘪 | 船尾双绞盘 + 常驻金线网架/网兜；武器双层斜网眼 + 四浮子 | 3.733 / 4.12% | `evidence/shots/trawl_*.png` |
| 连环震爆 | 四筒抛架 · 连环震爆 | 船首两舷双联深弹抛射架（四弹筒）；落点副圈 + 四角斜刻线 | 1.608 / 2.08% | `evidence/shots/depthcharge_*.png` |
| 燃海鲸油 | 双罐双管 · 双扇燃海 | 两舷铜箍油罐 + 双管喷口；双喷口双扇面 + 七股油流 | 2.573 / 3.68% | `evidence/shots/whaleoil_*.png` |

分支进化亦覆盖：`evidence/branches/{mine,ballista,whalesong}_branch_{before,during,after}.png`（ROI 变化 4.69% / 3.17% / 5.58%）。

> 截图口径：960×540、种子 `p1904`、船台 3 阶、镜头居中 2× 近景（便于看清形变）；during 截在演出 t≈0.32s（标题 + 形变副标题均可见），after 在演出结束并清掉瞬时粒子后截取，只留持续形态。逐条指标见 `evidence/metrics.json`。

## 3. 演出节奏与确认链路

- 选卡仍沿用既有单面板双选：点中进化卡时**玩法状态立即生效**（`evolved` 写入、面板第二张卡/后续面板可见新形态），视觉演出先入队，等升级面板真正关闭且没有下一张面板时触发：避免进化演出被面板遮住或计时冻结。
- 真实点击计时（`evidence/metrics.json` → `timing`）：

| 场景 | 帧数（60fps 模拟） | 确认→演出结束 | 演出时长 | 备注 |
|---|---:|---:|---:|---|
| 单张确认（picks=1） | 81 | **1.350s** | 1.35s | 面板 `active=false` 立即生效，世界恢复 |
| 真实双选：先进化后补选第二张 | 83 | **1.383s** | 1.35s | 从第二次点击（最终确认）计；第一次点击时等待面板关闭，不提前播放 |
| 减少动效（reduce-motion） | 26 | **0.433s** | 0.42s | `slowmo=0`、无震屏/镜头/水墙 |
| 低特效档（quality=low） | 67 | **1.117s** | 1.10s | 粒子降档，标题与形变保留 |

- 演出计时改为读取真实 `dt`（`Hud.update(dt, realDt)`），不随慢动作/顿帧延长；单次确认总时长 1.35s，低于 1.8s 契约。
- 保留点击任意处跳过（既有 E5 契约）；`hud.evo.dur` 仍可在探针读取。

## 4. 遮挡与层级（BOSS 预警 / 弹幕 / HUD）

- 去掉旧版全屏暗幕（原先 0.36–0.80 径向压暗会盖住 BOSS 预警、弹幕与计数）。
- 新演出为紧凑标题条（横屏 420×90，竖屏 ≤72% 宽×70，无全屏填充）；层级顺序调整为：
  1. 船体与近景形变
  2. 进化标题条（含形变副标题）
  3. `boss.renderOver`（红色预警扇区/触手/弹幕）与 `cannon.render`（舷炮弹道）
  4. 屏幕 HUD（击杀信息板、小地图、撤离倒计时、BOSS 血条、技能按钮）
- 遮挡对照（`evidence/occlusion/{base,evo,boss_bullet}.png`）：
  - 标题条矩形 `{x:270,y:104,w:420,h:90}`，与击杀信息板/撤离板/BOSS 血条：**False / False / False**；
  - 开/关进化演出时，击杀信息板与撤离倒计时裁切像素差：**0.0 / 0.0**；
  - 在标题条区域压入 BOSS telegraph：标题条内红色预警像素 **896**（预警在演出之上，未被遮）；
  - 在标题条区域压入舷炮炮弹：采样像素 (221,200,153)，亮弹体可见（弹幕在演出之上）。
- 三视口（`evidence/viewport/`）：320×568、390×844、1280×720 均无报错，标题条不与击杀板/撤离板重叠。

## 5. 低特效档与 reduce-motion

| 档位 | 切换方式 | 演出时长 | 动效表现 | 持久形变 |
|---|---|---:|---|---|
| 正常 | `quality=high / fxPref=auto / reduceFx=false` | 1.35s | 慢动作 0.5s + 镜头震/推 + 水墙/本系签名爆发 | ROI 2.08%–25.62% |
| 低特效档 | `quality=low`（或 `fxPref=low`） | 1.10s | 粒子/像素特效随既有 0 档收紧，标题与形变保留 | ROI 7.763 / changedFrac 16.11%（charge） |
| 减少动效 | `reduceFx=true`（`settings.reduceMotion` 亦兼容 `reduceShake`） | 0.42s | 无慢动作、无震屏、无镜头 punch/kick、无粒子水墙，静态短标题条 | ROI 6.2 / changedFrac 7.86%（charge） |

证据：`evidence/lowfx/charge_{before,during,after}.png`、`evidence/reduced/charge_{before,during,after}.png`。

## 6. 改动清单

| 文件 | 改动 |
|---|---|
| `js/ship.js` | 新增 `_drawEvoForms()`：15 条进化（+3 分支）的船体常驻形变；在 `_drawRig` 之后绘制，只读 `evolved/variant` |
| `js/weapons.js` | 15 条进化的武器持续外观：闪电常驻双叉电弧、灯域灯瞳刻度、鲸群背脊放大、四臂深涡、四道冲角、八棱寒潮内环、触须加粗/钩环、雷体八刺、双灯头灯塔、三矢尾羽、常驻双声环、双层金网、连环落点刻线、双扇燃海 |
| `js/hud.js` | 移除全屏暗幕 `_renderEvolve`；新增紧凑 `renderEvolveBanner()`/`evolveBannerRect()`；`EVO_MORPH` 副标题；按低特效/减少动效决定 1.35/1.1/0.42s；`update(dt, realDt)` 真实时间计时 |
| `js/game.js` | 进化演出入队（等升级面板关闭/解决连选遮挡）；`_flushEvoFx()` 正常/减少动效分支；`_evoPerf` 计时；渲染层序调整为「船→标题条→BOSS 预警/弹幕→HUD」；`rawDt` 传入 HUD |
| `js/content.js` | `FEEL.evolveFx` 新增 `dur:1.35 / durLowFx:1.1 / durReduced:0.42 / bannerDelay` |
| `js/settings.js` | 新增 `reduceMotion` getter（兼容 `reduceFx / reduceShake / 显式 reduceMotion`） |
| `docs/性能/P19-04/` | 探针脚本、metrics.json、66 张截图与门禁日志（不进入小游戏包） |

## 7. 门禁证据

| 门禁 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS（108 文件语法/278 import 缺失 0） | `evidence/gates/build-gate.txt` |
| `node tools/check_text_values.mjs` | 33 项 / 失败 0 | `evidence/gates/check-text.txt` |
| `python tools/regress/run.py` | 650/0 | `evidence/gates/regress-full.txt` |
| `node server/package-check.mjs` | PASS（266 文件 / 3.57MB ≤ 4MB） | `evidence/gates/check-pack.txt` |
| `python tools/p18_gate.py` | PASS 22 / FAIL 0 / BLOCKED 0 | `evidence/gates/p18-gate.txt` |

## 8. 说明与边界

- 本任务为表现/演出改动（B 类），未改武器/敌人/进化门槛数值，未跑 648；若后续与 P19-03 合入，仅需注意 `FEEL.growth.evoCardGate` 由 P19-03 接管为 `CONFIG.evolution.cardGate`，本分支不依赖该值。
- 视觉最终口径仍以用户实机观感为准；同机位 before/after 截图与像素指标已给出，便于拍板是否需要加强某条进化的形变幅度。
