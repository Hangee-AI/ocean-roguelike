# B1-6 · WebGL 不可用降级（2D 海面兜底）

> 基线：`28244a0`（2026-12-15，冻结 `20261215-p17-p15boat`）
> 范围：`js/seagl.js`、`js/game.js`（`_finishWorldFromAssets` 及其海面渲染一通）、`tools/regress/run.py`
> 不改玩法判定与数值；不触碰 `js/pixelfx/**`、`assets/`、`project.config.json`。

## 1. 问题与触发条件

改动前：

- `js/game.js:786` 直接 `new SeaGL(this.glCanvas)`；
- `js/seagl.js:337` 取不到 `webgl` 上下文就 `throw new Error('WebGL unavailable')`；
- 创建点在 `_pumpBake` 的最后一阶段（`_finishWorldFromAssets`），而 `_pumpBake` 调用位于主循环 `try` 之外。

结果：无 WebGL 的容器里，首帧后烘焙阶段抛异常 → `loop` 未再排 `requestAnimationFrame` → 世界永远 `_worldReady=false`，菜单「起锚出海」停在进度遮罩，整局停摆且页面无提示（只有 `window.onerror` 浮层）。

复现命令（Playwright + Chrome，`--disable-webgl`）：

```bash
python .b16/probe.py --disable-webgl
```

基线原始输出：

```text
webgl probe: {'webgl': False, 'webgl2': False}
worldReady: TIMEOUT Page.wait_for_function: Timeout 30000ms exceeded.
state: {'running': True, 'worldReady': False, 'bake': 'rest', 'seaGL': False, 'seaFallback': None,
        'fatal': "[error] Uncaught Error: WebGL unavailable @ .../js/seagl.js:337\n
                  Error: WebGL unavailable\n
                  at new SeaGL (.../js/seagl.js:337:20)\n
                  at WorldGame._finishWorldFromAssets (.../js/game.js:786:35)\n
                  at WorldGame._pumpBake (.../js/game.js:731:14)\n
                  at loop (.../js/game.js:4443:35)"}
```

## 2. 改动后的行为

| 层 | 行为 |
|---|---|
| `SeaGL` 构造 | 取不到上下文时不再抛异常，返回 `ok=false, gl=null, reason='no-webgl-context'` 的空壳实例；着色器编译/链接失败仍在 `_program` 内抛出，由调用方按可捕获错误处理 |
| `SeaGL.render` | `gl` 为空直接 `return false`，不解引用；正常实例返回 `true` |
| `Game._initSeaRenderer()`（新增） | `try/catch` 包住 `new SeaGL`；`ok!==false` 才挂到 `this.seaGL`，否则置空并记录 `_seaFallback='no-webgl-context'` 或 `'init-error'`（附 `_seaFallbackMsg`） |
| `Game._renderSea()`（新增） | 唯一海面入口：有 GL 就走原来的 `seaGL.render` + `drawImage(glCanvas)`；没有就走 `_renderSea2D`。两条路都输出到同一个 `ctx`（含 `low` 档 worldCanvas） |
| `Game._renderSea2D()`（新增） | 2D 兜底：按同一相机映射绘制**已烘焙的海床世界贴图**（`seabed.canvas`），再叠地图自带 `palette.water` 的水色/吸收系数色罩；后续既有 2D 层（水面碎光、体积光、逐图水体 `renderBiomeWater`、洋流、海雪、实体）照常绘制 |
| 开局提示 | 首次进局若有 `_seaFallback`，HUD 横幅提示一次「未检测到 WebGL，已切换 2D 海面」，不弹窗、不阻塞 |
| 有 WebGL | `_initSeaRenderer` 成功，`_renderSea` 内的两次调用与改动前完全一致，零回退 |

“复用现有 2D 路径”的落点：底图直接用 `Seabed` 烘焙好的世界贴图、水色直接取 `mapGen.map.palette.water`（与 GL 同源），运动/结构全部交给已有的 2D 水面叠加层；没有新增第二套水体渲染器或新的资源烘焙。

## 3. 影响面

| 文件 / 符号 | 改动 | 玩法/数值 | 性能 |
|---|---|---|---|
| `js/seagl.js` `constructor` | 由 `throw` 改为 `ok=false` 返回 | 无 | 无（失败路径不建 GL 资源） |
| `js/seagl.js` `render` | 加空上下文守卫 | 无 | 无（多一次判空） |
| `js/game.js` `_finishWorldFromAssets` | GL 创建下沉到 `_initSeaRenderer`，`setTier/setSeabed/setWaterTile` 仅在 `seaGL` 存在时调用 | 无 | 无 |
| `js/game.js` `_initSeaRenderer` | 新增，try/catch + 原因记录 | 无 | 无 |
| `js/game.js` `_renderSea` | 新增分发层；替换 2 处 `seaGL.render` + `drawImage` | 无 | GL 路径同样两次调用，无额外开销 |
| `js/game.js` `_renderSea2D` | 新增 2D 兜底（1 次世界贴图 `drawImage` + 1 次全屏色罩） | 无 | 兜底路径每帧 1 次 800×600 贴图放大 + 1 次全屏填充 |
| `js/game.js` `_startRunNow` | 降级时 HUD 横幅一次 | 无 | 一次性 |
| `tools/regress/run.py` | 新增 `test_no_webgl`（14 条断言） | 无 | 单次约 60s 模拟（手动步进，不依赖真实时钟） |

不改：`js/pixelfx/**`、`js/postfx.js`、`js/config.js`、`js/seabed.js`、`js/watertile.js`、`js/mapbiome.js`、`assets/**`、`project.config.json`。

## 4. 兼容矩阵

| 环境 / 场景 | WebGL 探测结果 | 预期行为 | 本次验证 |
|---|---|---|---|
| 桌面 Chrome / Edge（默认） | 可用 | GL 路径，零回退 | 已验证：`seaGL=true`、`_seaFallback=null`，GL 实时探针与基线同帧数（见报告 §3.4） |
| Chrome `--disable-webgl --disable-webgl2 --disable-3d-apis --disable-gpu` | `webgl=false / webgl2=false` | `_seaFallback='no-webgl-context'`，2D 海面 | 已验证：60s 模拟 + 实时 T+62s 帧推进 + 结算/回菜单 |
| 系统/驱动黑名单、企业策略关闭 WebGL | `getContext('webgl')` 返回 `null` | 同上（同一代码路径） | 未单独采样；与 `--disable-webgl` 走同一分支 |
| 只在 WebGL2 可用、WebGL1 不可用 | `webgl=null` | 走 2D 兜底（引擎仅用 WebGL1，不会尝试 webgl2） | 未单独构造；属预期降级 |
| 上下文可建但着色器编译/链接失败 | `new SeaGL` 抛错 | `_seaFallback='init-error'`，2D 海面，不崩 | 代码路径已覆盖，未构造真实失败驱动 |
| 运行中 `webglcontextlost`（GPU 进程崩溃/切后台被回收） | 初始化时可用 | **未处理**：不会自动切 2D；表现为海面停在最后一帧或变黑 | 未覆盖（见 §6 已知风险） |
| 五张地图（lagoon/strait/isles/abyss/vortex） | 无 WebGL | 取各自 `palette.water` 水色，均正常 | 已验证：五图各 10s 无异常（报告 §3.5） |
| 三档画质 low/mid/high | 无 WebGL | 兜底与档位无关；`low` 时仍走 worldCanvas 低分辨率合成 | `low` 档在 `--quick` 长跑中通过（有 GL）；无 GL + low 未单独跑 |
| 模式 solo / coop / endless | 无 WebGL | 渲染层降级，不影响模式逻辑 | solo 60s 完整验证；coop/endless 未逐模式跑 60s |
| 抖音开发者工具 / 真机 | 取决于宿主与机型 | 可用则 GL；不可用则 2D | **人工待验**（本沙箱无抖音宿主） |

## 5. 性能

- 正常路径：`_renderSea` 内仍是 `seaGL.render()` + `drawImage(glCanvas)` 两次调用，逐帧开销与基线一致。
- 兜底路径：每帧 1 次 `drawImage(seabed.canvas → 视口)`（源 800×600，2D 加速）+ 1 次全屏半透明填充；无逐像素 JS、无 `getImageData`/`putImageData`。
- 实测（headless Chrome 157，960×540，无 GPU）：无 WebGL 兜底 64s 内推进 2532 帧（约 39fps，含 HUD/实体全量渲染），无 console/pageerror。真机数值需人工复测。

## 6. 已知风险与限制

1. **上下文丢失不接管**：初始化成功后 WebGL 上下文丢失（`webglcontextlost`）不会自动切 2D。要彻底覆盖需监听 `webglcontextlost` 并置 `seaGL=null`；本轮未做，避免在无真机样本时改动运行时状态机。
2. **视觉不等价**：2D 兜底没有逐像素高光、菲涅尔反射、焦散与距离雾；观感更平、更亮（同机同视口平均亮度 84 vs GL 72，中心像素均非黑）。可读性（船/鱼/礁石/HUD）不受影响。
3. **未在抖音宿主验证**：无法在本沙箱强制真机/模拟器关闭 WebGL；`--disable-webgl` 只覆盖浏览器同源路径。
4. **降级不重试**：一旦 `_seaFallback` 置位，本进程不再尝试创建 GL 上下文（避免每局重复失败）；如需恢复必须重开进程。
5. **无自动测试覆盖 `init-error`**：着色器失败分支有代码保护，但没有稳定的构造手段写进回归。

## 7. 回滚方式

代码回滚（在 `28244a0` 上）：

```bash
git apply -R out/B1-6/webgl-fallback.patch
```

或按提交回滚：

```bash
git revert <B1-6 commit>
```

回滚后行为恢复为：无 WebGL → `new SeaGL` 抛错 → 主循环停摆。若只想回滚回归用例、保留降级：单独 checkout `tools/regress/run.py`；此时 `test_no_webgl` 会按预期失败（因为降级代码已回滚）。

无运行时开关：降级是“能力探测 + 代码路径”，不引入配置项/环境变量，回滚即代码回滚。
