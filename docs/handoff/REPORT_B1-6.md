# REPORT · B1-6 WebGL 不可用降级（P0）

- 基线：`28244a0`（2026-12-15）
- 分支：`deliver/B1-6`
- patch：`out/B1-6/webgl-fallback.patch`（unified diff，仅代码 + 回归用例）
- 影响文件：`js/seagl.js`、`js/game.js`、`tools/regress/run.py`
- 玩法判定/数值：未改；`js/pixelfx/**`、`assets/`、`project.config.json`：未碰

## 1. 改动点

### 1.1 `js/seagl.js`

1. `constructor`：`getContext('webgl')` 拿不到上下文时**不再 throw**，改为返回空壳实例：
   ```js
   if (!gl) {
     this.gl = null;
     this.canvas = canvas;
     this.ok = false;
     this.reason = 'no-webgl-context';
     return;
   }
   ```
   成功路径补 `this.ok = true`。着色器编译/链接失败仍由 `_program` 抛出，交给调用方捕获。
2. `render(cam, sea, ship)`：`this.gl` 为空直接 `return false`；成功走完两趟后 `return true`。不会解引用空上下文。

### 1.2 `js/game.js`

1. 新增 `_initSeaRenderer()`：`try/catch` 包住 `new SeaGL(this.glCanvas)`；`ok!==false` 才赋值 `this.seaGL`，否则 `seaGL=null` 并记 `_seaFallback`（`no-webgl-context` / `init-error`，附 `_seaFallbackMsg`）。
2. `_finishWorldFromAssets()`：`new SeaGL` 一行替换为 `_initSeaRenderer()`，`setTier/setSeabed/setWaterTile` 收进 `if (this.seaGL)`。该函数在分帧烘焙（`_pumpBake` 最后阶段）和同步装配（`_initWorld`）共用，两路都不会再抛。
3. 新增 `_renderSea(ctx, cam, ship)`：唯一海面入口。有 GL → 原来的 `seaGL.render` + `ctx.drawImage(glCanvas)`；无 GL → `_renderSea2D`。菜单行与局内行两处调用点都改为走它。
4. 新增 `_renderSea2D(ctx, cam)`：复用已烘焙的 `seabed.canvas`（1/4 分辨率世界贴图），按与 GL 相同的相机映射（左上角 `cam.x/cam.y` + `viewW/cam.viewW` 缩放）绘制，再叠地图 `palette.water` 水色/吸收系数色罩。水面碎光、体积光、逐图水体、洋流、海雪等既有 2D 层保持原调用顺序与参数。
5. `_startRunNow()`：首次进局且 `_seaFallback` 置位时，HUD 横幅一次「未检测到 WebGL，已切换 2D 海面」。

### 1.3 `tools/regress/run.py`

新增 `test_no_webgl(browser, base, checker)`：

- 用 `browser.browser_type.launch(..., args=['--disable-webgl','--disable-webgl2','--disable-3d-apis','--disable-gpu'])` 起独立浏览器实例；
- 断言浏览器确实没有 WebGL、`seaGL` 为空且 `_seaFallback` 有值；
- 跑 2×30s（每 30 帧渲染一次），校验 T+30s / T+60s 帧推进、船位移、出现弹丸、升级面板打开并选择、渲染非空、中心像素非黑；
- 强制沉船 → 校验进入结算 → 校验可返回菜单；
- 复用 `page_clean` 校验无 console/page/HTTP 错误、无致命浮层、主循环未因异常停止。

`main()` 增加 `--only nogl`，默认全量/`--quick` 均会执行。

## 2. 验证命令与原始输出

### 2.1 基线复现（改动前，独立 worktree `28244a0`）

```text
$ python .b16/probe.py --disable-webgl
webgl probe: {'webgl': False, 'webgl2': False}
worldReady: TIMEOUT Page.wait_for_function: Timeout 30000ms exceeded.
state: {'running': True, 'worldReady': False, 'bake': 'rest', 'seaGL': False, 'seaFallback': None,
        'fatal': "[error] Uncaught Error: WebGL unavailable @ .../js/seagl.js:337
                  at new SeaGL (.../js/seagl.js:337:20)
                  at WorldGame._finishWorldFromAssets (.../js/game.js:786:35)
                  at WorldGame._pumpBake (.../js/game.js:731:14)
                  at loop (.../js/game.js:4443:35)"}
```

`running=true` 但 30s 内 `_worldReady` 始终为 false，烘焙停在 `rest` 阶段：确认 rAF 已不再排程。

### 2.2 patch 干净 apply + 临时副本语法检查

```text
$ cd /tmp/base-28244a0 && git apply --check --verbose out/B1-6/webgl-fallback.patch
正在检查补丁 js/game.js...
正在检查补丁 js/seagl.js...
正在检查补丁 tools/regress/run.py...
$ git apply out/B1-6/webgl-fallback.patch
$ node --input-type=module --check < js/game.js
$ node --input-type=module --check < js/seagl.js
NODE_CHECK_OK
```

apply 后两份文件与交付工作区逐字节一致（`diff -q` 无输出）。

### 2.3 无 WebGL：60s 推进 + 移动/开火/升级/结算

```text
$ python .b16/probe.py --disable-webgl
webgl probe: {'webgl': False, 'webgl2': False}
worldReady: true
state: {'running': True, 'worldReady': True, 'bake': None, 'seaGL': False,
        'seaFallback': 'no-webgl-context', 'fatal': ''}
sim: {"t": 53, "frames": 1794, "movedFrames": 1586, "dx": -810.4, "dy": 392.8,
      "maxBullets": 8, "level": 4, "kills": 118, "hp": 66.2,
      "seaGL": false, "fallback": "no-webgl-context", "scene": "game", "finished": false, "fatal": ""}
pixel: [177, 147, 123, 255]
chain: {"levelupActive": false, "levelupOpened": true, "levelupPicked": true,
        "beforeFinish": {"scene": "game", "t": 53},
        "afterDeath": {"scene": "result", "finished": true, "result": true}}
```

- `t=53` 是 director 时间（升级面板打开时暂停推进，因此小于 1794×1/30≈59.8s 的更新量）；
- 1794 帧中 1586 帧有位移，位移 (-810, 393)；
- 弹丸峰值为 8（自动开火正常）；
- 升级面板能打开并完成选择；
- 沉船后 `scene=result / finished=true / result.active=true`；
- `pixel=[177,147,123,255]`：主画布中心像素为海面颜色，不是黑屏；
- `fatal` 为空，`pageerror` 为空。

### 2.4 实时 rAF 存活（T+62s 帧仍在推进）

无 WebGL、960×540、headless Chrome，页面跑真实 `requestAnimationFrame`，第 2s / 30s / 64s 采样：

```text
nogl init: {"seaGL": false, "fallback": "no-webgl-context", "scene": "game"}
nogl samples: [{"t": 1.9,  "frames": 76,   "renders": 76,   "scene": "game", "running": true},
               {"t": 28.83,"frames": 1235, "renders": 1235, "scene": "game", "running": true},
               {"t": 62.03,"frames": 2532, "renders": 2532, "scene": "game", "running": true, "hp": 114.1}]
nogl pageerrors: [] fatal:
```

对照组（有 WebGL，同一探针）：

```text
gl init: {"seaGL": true, "fallback": null, "scene": "game"}
gl samples: [{"t": 0.25, "frames": 5,   "renders": 5},
             {"t": 3.1,  "frames": 65,  "renders": 65},
             {"t": 6.5,  "frames": 137, "renders": 137, "hp": 100.1}]
gl pageerrors: [] fatal:
```

headless Chrome 无 GPU 时 WebGL 走软件光栅，64s 只到 `t≈6.5 / 137 帧`；用同一探针跑**未打补丁的 `28244a0`** 得到 `t=6.55 / 138 帧`，与打补丁后一致 → 正常路径无回退。该低帧率是无 GPU 环境既有现象，不是本次引入。

### 2.5 五张地图无 WebGL 冒烟

```text
lagoon  seed=scan0  style=lagoon  t=9.4 seaGL=False fallback=no-webgl-context uri_err=None fatal='' pageerrors=[]
strait  seed=scan29 style=strait  t=9.3 seaGL=False fallback=no-webgl-context uri_err=None fatal='' pageerrors=[]
isles   seed=scan2  style=isles   t=9.2 seaGL=False fallback=no-webgl-context uri_err=None fatal='' pageerrors=[]
abyss   seed=scan1  style=abyss   t=9.2 seaGL=False fallback=no-webgl-context uri_err=None fatal='' pageerrors=[]
vortex  seed=scan11 style=vortex  t=9.3 seaGL=False fallback=no-webgl-context uri_err=None fatal='' pageerrors=[]
```

### 2.6 回归用例

```text
$ python tools/regress/run.py --only nogl
[6] 无 WebGL 降级（B1-6）
  PASS  无 WebGL: 浏览器确已关闭 WebGL
  PASS  无 WebGL: 海面渲染器降级为 2D 兜底
  PASS  无 WebGL: T+30s 帧仍在推进
  PASS  无 WebGL: T+60s 帧仍在推进
  PASS  无 WebGL: 船在移动
  PASS  无 WebGL: 炮在开火（出现弹丸）
  PASS  无 WebGL: 升级面板可打开并选择
  PASS  无 WebGL: 2D 海面已渲染出非空画面
  PASS  无 WebGL: 画面中心不是全黑
  PASS  无 WebGL: 船沉后进入结算
  PASS  无 WebGL: 结算页可返回菜单
  PASS  无 WebGL: 无 console/page/HTTP 错误
  PASS  无 WebGL: 无致命错误浮层
  PASS  无 WebGL: 主循环未因异常停止

通过 14 项，失败 0 项
```

全量快捷回归（存档/边界/环境 + 新增无 WebGL）：

```text
$ python tools/regress/run.py --quick
...
通过 212 项，失败 0 项
```

> 未跑 `--quick` 之外的 20 局与 monkey（耗时长）；本次改动只在渲染层与回归脚本，玩法更新路径未动。

### 2.7 门禁

```text
$ node tools/build-gate.mjs --skip-sim
[1/4] 语法解析 104 个文件 通过
[2/4] 模块图 104 个文件 / 239 条本地 import，缺失 0
[3/4] 重编译 SKIPPED（--skip-sim，模拟器未验证）
[4/4] console 扫描 SKIPPED（--skip-sim）
BUILD GATE: PASS

$ node tools/check_text_values.mjs
文案数值检查：33 项，失败 0 项。

$ node tools/release-check.mjs --skip-sim
[PASS] 语法门禁（模拟器跳过）
[PASS] 文案数值门禁
[PASS] server 测试
[FAIL] 打包裁剪门禁
[FAIL] 发布包混入非运行时文件：.gitignore
[PASS] 降级/注入断言（5 项）
RELEASE CHECK: FAIL（1/5 失败）
```

`pack` 失败在**未改动的 `28244a0` worktree 上同样复现**（同一行 `.gitignore`、同样 256 文件 3.16MB），属基线既有问题，与本次 patch 无关。

## 3. 人工待验

1. **抖音宿主 / 真机**：本沙箱无法强制真机或开发者工具关闭 WebGL。需在真机（或可关 GPU 的容器）确认：首帧、进局、60s 内移动/开火/升级/结算，以及 HUD 降级横幅只出现一次。
2. **视觉验收**：2D 兜底与 GL 的观感差异（更平、更亮）需策划/美术在目标机型上确认可接受。
3. **低端机 low 档 + 无 WebGL**：本次只验证了 `low`（有 GL）与 `high`（无 GL），组合未单独跑。
4. **WebGL 上下文丢失**：本轮未实现自动切 2D，需真机切后台/GPU 回收场景复测是否出现黑海面。

## 4. 已知风险

- 初始化成功后运行中 `webglcontextlost` 不会自动降级（见上）。
- `_seaFallback` 一旦置位不重试，进程内无法恢复 GL。
- 2D 兜底没有逐像素高光/反射/焦散/距离雾，视觉不等价。
- 仅 WebGL1；若设备只有 WebGL2，会按无 WebGL 处理走 2D（可用但不最优，可视需要后续补 webgl2 回退）。
- `init-error`（着色器编译失败）分支有代码保护但无稳定自动化样本。

## 5. 交付清单

- `out/B1-6/webgl-fallback.patch`：可干净 apply 到 `28244a0`
- `docs/perf/webgl-fallback.md`：影响面、兼容矩阵、回滚方式
- `docs/handoff/REPORT_B1-6.md`：本文件
