# 画面质量、动效与镜头降级方案（P18-E5）

> 适用范围：`js/settings.js`、`js/menu.js`、`js/game.js`（表现层）、`js/camera.js`、`js/gl` 相关 `js/seagl.js`、`js/hud.js`、`js/result.js`、`js/fish.js` 之外的纯表现文件（`js/sealife.js`、`js/ship.js` 帆装、`js/worldmap.js` 文字吸附）。
> 不改玩法数值、判定、config/content、既有存档结构；不引入任何引擎依赖或外部素材。

## 1. 三档画质 + 两个独立降级选项

设置面板 →「视觉显示」新增三行：`画面质量`（自动/高/中/低）、`降低震动`、`降低特效`（持久化在 `nuchaogufan_settings_v1`）。

| 档位 | 世界层分辨率 `renderScale` | DPR 上限 | 特效档 `_fxTier` | 后处理 | 海面 shader `u_low` | 尾迹上限 |
|---|---|---|---|---|---|---|
| 高 high | 1.0 | 2.5 | 2 | high | 关 | 400 |
| 中 mid | 0.8 | 2.0 | 1 | mid | 关 | 400 |
| 低 low | 0.62 | 1.5 | 0 | 关 | 开 | 180 |

- **UI 始终按主画布 DPR 原生绘制**，世界层在降级档先画到 `worldCanvas` 再放大合成（`render()` 中 `lowRes` 分支）。
- **自动**：沿用入口的 `benchmarkLevel / memorySize` 设备分级（高/中/低），并允许 `?tier=` / `globalThis.__RENDER_TIER` 强制覆盖（测试/回归口径）。
- **降低震动**（`reduceShake`）：`Camera.setShakeScale(0)` → `addShake/addKick/punch` 全部为 0；BOSS 登场标题的 3px 微震也一并关闭。不影响命中顿帧/慢动作/音频。
- **降低特效**（`reduceFx`）：特效 0 档、像素特效 0 档、后处理关闭、`vfx.autoQuality=false`（禁止帧预算自动升档）、关闭水面碎光/体积光/海洋雪、尾迹上限 180 且发射间隔 ×1.7、海面 shader 走 `u_low`。
- **运行中切换**：`_applyPresentationSettings()` 同步重建/调整 `worldCanvas`、`glCanvas`、DPR 上限（需要时走 `_resizeViewport()`），无需重开一局。

## 2. 无 WebGL 兜底

- `SeaGL` 取不到 WebGL 上下文（或 shader 编译失败）时不再抛异常：`ok=false` 空壳返回；`Game` 捕获后置 `_seaFallback=true` 并 `seaGL=null`。
- `_renderSea2D()` 复用已烘焙海床贴图（按相机裁剪映射）+ 地图群系水色 + 低开销动态浪线/主光柔光；菜单与局内共用同一路径。
- 开局横幅提示一次「当前设备不支持 WebGL · 已切换 2D 海面」；HUD/武器/结算全走原 2D 主画布，可完整打完一局（回归 `test_presentation` 覆盖）。
- 正常有 WebGL 路径的调用与视觉不变（零回退开销）。

## 3. 关键演出时长与可跳过契约

| 演出 | 时长（旧→新） | 可跳过 | 备注 |
|---|---|---|---|
| 开局海图引入 | 4.2s → **2.8s** | 点击任意处 | 单次全屏遮挡上限 |
| 进化定格 | 2.4s → **1.8s** | 点击任意处 | 暗场中心/边缘 alpha 0.52/0.94 → 0.36/0.80 |
| BOSS 上涌登场 | 3.4s → **2.4s** | 点击任意处 | 暗场 0.26/0.86 → 0.16/0.68，扇形预警仍可读 |
| BOSS 暴怒 | 1.7s → **1.4s** | 点击任意处 | 不压屏（撤离最后 10 秒） |

- `Hud.skipCutscene()` 由 `Input.onTap` 在局内最先消费（升级面板之后、道具/技能之前）。
- 演出叠层底部统一给「点击任意处跳过」轻提示；不接管摇杆/按钮输入，不暂停世界（BOSS 登场仍保留既有 0.22s 慢动作，属于 `FEEL` 表现时间）。
- 场景切换：新增进局 `0.36s` 黑场淡入（仅 `scene==='game'`，不覆盖结算）；结算「本局收获/解锁」细字 0.2s 浮入；船坞购买/解锁新增底部 `解锁/升级` 横幅（0.2s ease-out 进场、2.1s 后淡出）。

## 4. 环境动效与可读性

- **海面**：沿用 GL 三档法线/吸收/泡沫/Sun 高光；无 WebGL 时有 2D 浪线兜底；`降低特效/低档` 减少水面碎光/体积光/海洋雪层数。
- **灯塔**：旋转光柱随呼吸明暗伸缩（±20%）、塔基加两圈扩散水纹（贴图/矢量两条路径同步）。
- **鱼群（氛围）**：`SeaLife` 鱼群成员绕群心缓慢打旋，个体尾摆与体型呼吸加强，不再是静态贴片。
- **帆**：`Ship` 读取 `sea.gust` 驱动帆腹鼓起与帆缘/桅旗抖动（只读海面风场，不改航速/浪推）。
- **尾流**：船头白沫改成带方向的扁水花 + 内层高光，船尾泡沫改为扁椭圆泡沫环 + 淡填充；低档/降低特效时尾迹粒子隔轮生成。
- **文字清晰度**：HUD/结算/菜单既有整像素吸附保留；`worldmap.js` 51 处、`actions.js` 9 处、`hud.js` 残留 2 处 `fillText` 统一切到整像素吸附包装；主画布 DPR 上限提高（见 §1）。

## 5. 性能与分包口径

- 性能探针：`python3 tools/perf/p18_e5_probe.py --root <repo> --label <before|after> --out <json>`，三视口 + 三档 + DPR3 检查；详见 `docs/handoff/REPORT_P18-E5.md` 与 `docs/handoff/p18-e5/perf-*.json`。
- 清晰度探针：`python3 tools/perf/p18_e5_clarity.py`（390×844 @ DPR3，主菜单标题固定裁切，有效 DPR 2.0→2.5，Laplacian 方差 +52.6%）。
- 录屏/截图矩阵：`python3 tools/perf/p18_e5_capture.py`（12fps 逐帧采样→webm，避免无头 SwiftShader 低帧率把 2s 片段拖成 60s；真机录屏仍需 AppID，见 REPORT BLOCKED 项）。
- **分包决定**：E5 不新增图片/音频/字体，不新增运行时依赖；JS 代码增约 20KB（主包 256 文件 / 3.18MB，P17 基线 `.gitignore` 混入失败不变）。E5 侧结论：**无需因本卡分包**；是否整体分包以 D3 / 发布门禁统一裁定。
