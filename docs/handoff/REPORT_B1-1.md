# B1-1 第 1 阶「很小的帆船」可辨性重做 · 交接报告

## 0. 任务与分支

| 项 | 值 |
|---|---|
| 任务号 | B1-1（第 1 阶小帆船可辨性重做） |
| 分支 | `deliver/B1-1` |
| 基线 | `main` @ `28244a0`（干净 clone） |
| 本次提交 | `e5fd10c8a01a6169d52e9959bab43609cb71759d`（短 `e5fd10c`） |
| 改动文件 | `js/ship.js`、`js/menu.js`、`docs/handoff/REPORT_B1-1.md`、`docs/screenshots/B1-1/**` |
| 未改 | `js/config.js`、`tools/regress/run.py`、`project.config.json`、`docs/` 下既有文档 |

## 1. 硬性要求：1280×720 冷启动崩溃

main 上 `js/menu.js:3017` 的常规横屏分支引用了未声明的 `gap`/`ch`：

```text
ReferenceError: gap is not defined
    at Menu._layoutShipViewer (js/menu.js:3017:35)
    at Menu._layout (js/menu.js:310:10)
    at new Menu (js/menu.js:248:10)
    at new Game (js/game.js:211:17)
```

复现：Chrome 1280×720 打开 `preview.html`，`window.__game` 未创建，页面顶部红字即上述堆栈。

修复：在常规横屏分支补齐与矮横屏同源的间距常量（`js/menu.js:3018`）：

```js
// 常规横屏：5 张船型卡一行，gap/ch 与矮横屏、竖屏保持同一套间距
const gap = 8, ch = 44;
```

修复后同条件：`scene='menu'`、`__game` 正常创建、`pageerror=0`、船型查看层可打开。

## 2. 三阶数值：从代码里读出来

数值没有在本次改动里重写，`ship.js` 只读取 `CONFIG.ship.growth.stages`：

- `js/config.js:215-218`
  - 第 1 阶：`scale: 0.56`，`radius: 16`
  - 第 2 阶：`scale: 0.84`，`radius: 19`
  - 第 3 阶：`scale: 1.12`，`radius: 22`
- `js/ship.js:95-96`（`setStage`）：

```js
this.stageScale = cfg.scale;
this.radius = cfg.radius;
```

- `js/ship.js` 渲染：`ctx.scale(sscale, sscale)`，`sscale = this.stageScale`。
- 实测（Playwright `evaluate` 读取运行中对象，804×360）：

| 阶 | `ship.stage` | `ship.stageScale` | `ship.radius` |
|---|---|---|---|
| 1 | 1 | 0.56 | 16 |
| 2 | 2 | 0.84 | 19 |
| 3 | 3 | 1.12 | 22 |

## 3. 三阶外形重做（不是等比放大）

### 3.1 局内 `js/ship.js`

- 第 1 阶：只保留一面斜挂三角帆（`_lateenSail`）+ 短艏斜桅；无炮位、无撞角、无舵轮。
- 第 2 阶：前/主两面宽方帆（两段白带）+ 两排舷侧炮位 + 船首撞角。
- 第 3 阶：
  - 前/主/后三段方帆（主帆前移、缩窄，三带分离）+ 艏三角帆；
  - 三排舷侧炮位、帆索、舵轮、甲板灯；
  - 船尾新增旗杆 + 三角旗 + 艉灯，越过船尾一截，给纯剪影也留一个“尾巴”。
- 炮口从 `hw*0.86` 收到 `hw*0.80`，贴住船帮但不越出剪影：缩略图 bbox 只由体型与帆装决定，不被炮管撑大。
- 第 1 阶补一根短艏斜桅（`artHullSrc` 时），让最小船也有明确船头朝向，并让三阶长度基准一致。

### 3.2 查看层 `js/menu.js`

- `_drawShipStage` 按 `stageScale / maxScale` 收放缩略图：第 1 阶约为第 3 阶的一半，不再三阶同尺寸。
- 第 3 阶帆装标记补第三段帆 + 艉旗；第 1 阶仍是小三角帆，第 2 阶两段方帆。
- 1280×720 / 804×360 查看层均已打开验证，无重叠、无报错。

## 4. 40px 可辨性与 bbox

### 4.1 40px 缩略

三阶按同一 40px 画框渲染，超采样后缩小，裁到实际船体：

| 阶 | 40px 实际尺寸 | 视觉读法 |
|---|---|---|
| 1 | 8×19 px | 单面斜三角帆 |
| 2 | 12×27 px | 两段方帆 |
| 3 | 16×38 px | 三段方帆 + 艉旗点 |

对比图：`docs/screenshots/B1-1/b1-1-thumb40-sheet.png`（40px 原图 + 最近邻放大），单阶原图 `b1-1-thumb40-stage{1,2,3}.png`。目视 3/3 可分辨。

纯 alpha 剪影对比：`docs/screenshots/B1-1/b1-1-alpha40-sheet.png`。

### 4.2 bbox 数据

测量方法：`Ship.render` 画到透明画布，取 alpha>8 的像素包围盒；按阶除以 `stageScale` 归一化，再与第 1 阶比较。`big=480px`、`mid=120px`；`40px` 由 480px alpha 图按 Lanczos 缩到 40px 后取 bbox，避免直接 40px 绘制的抗锯齿量化误差。

| 采样 | 阶 | scale | bbox w×h (px) | 归一化 w/h (÷scale) | 宽偏差 | 高偏差 |
|---|---|---|---|---|---|---|
| big | 1 | 0.56 | 94×225 | 167.86 / 401.79 | +0.0% | +0.0% |
| big | 2 | 0.84 | 141×323 | 167.86 / 384.52 | +0.0% | -4.3% |
| big | 3 | 1.12 | 188×454 | 167.86 / 405.36 | +0.0% | +0.9% |
| mid | 1 | 0.56 | 24×57 | 42.86 / 101.79 | +0.0% | +0.0% |
| mid | 2 | 0.84 | 36×81 | 42.86 / 96.43 | +0.0% | -5.3% |
| mid | 3 | 1.12 | 47×114 | 41.96 / 101.79 | -2.1% | +0.0% |
| 40px | 1 | 0.56 | 8×19 | 14.29 / 33.93 | +0.0% | +0.0% |
| 40px | 2 | 0.84 | 12×27 | 14.29 / 32.14 | +0.0% | -5.3% |
| 40px | 3 | 1.12 | 16×38 | 14.29 / 33.93 | +0.0% | +0.0% |

全部 |偏差| ≤ 5.3%，满足 ≤8%。原始表：`docs/screenshots/B1-1/b1-1-bbox.csv`、`b1-1-bbox.md`。

## 5. 验收命令与原始输出

### 5.1 `node tools/build-gate.mjs --skip-sim`

```text
[1/4] 语法解析 104 个文件 通过
[2/4] 模块图 104 个文件 / 239 条本地 import，缺失 0
[3/4] 重编译 SKIPPED（--skip-sim，模拟器未验证）
[4/4] console 扫描 SKIPPED（--skip-sim）
BUILD GATE: PASS
```

### 5.2 `npm run check:text`

```text
文案数值检查：33 项，失败 0 项。
全部与 config 一致。
```

### 5.3 `npm run test:regress`

**结果：327 项通过，0 项失败（327/0），退出码 0。**

```text
浏览器: chrome
[1] 存档 ... 全部 PASS
[2] 极端操作与边界条件 ... 全部 PASS
[3] 环境 ... 全部 PASS
[4] 20 局混合模式 + 五张地图 ... 全部 PASS
[5] Monkey：500+ 次随机点击 ... 全部 PASS
========================================================================
通过 327 项，失败 0 项
========================================================================
EXIT=0
```

说明：干净 main 的已知基线为 326/1，唯一失败项是 `Monkey: 页面仍可交互`，因为 main 的 `tools/regress/run.py:985` 白名单只有 `menu/game/result`，Monkey 停在 `scene='world'`。白名单修复在 `deliver/B1-3`。本次没有改测试；本分支实跑得到 327/0（Monkey 本次停在白名单内场景），没有新增失败。原始输出：`docs/screenshots/B1-1/raw-regress.txt`。

### 5.4 真浏览器冷启动 + 32 秒局内

Playwright `channel=chrome`，1280×720：

- 冷启动菜单：`scene='menu'`、`pageerror=0`、`console error=0`。
- 32 秒局内：固定 30Hz 步长推进 960 次 `update`，局内时间 `director.time=32.13s`，`scene='game'`，玩家存活（HP 116/116）；截图前手动停 rAF（`running=false`）只为定格画面。
- 同时另做 32 秒墙钟持续运行，`pageerror=0`、`console error=0`；无头 SwiftShader 只有约 1.4fps，所以墙钟 32 秒只推进了约 2 秒局内时间，故以固定步长补齐 30 秒以上局内逻辑覆盖。
- console 仅 4 条 Chrome WebGL 性能 warning（`GPU stall due to ReadPixels`，截图读回导致，非游戏错误）。

原始 console 记录：`docs/screenshots/B1-1/b1-1-run32-console.json`。

## 6. 产物路径

- 报告：`docs/handoff/REPORT_B1-1.md`
- 804×360 三阶：
  - `docs/screenshots/B1-1/b1-1-stage1-804x360.png`
  - `docs/screenshots/B1-1/b1-1-stage2-804x360.png`
  - `docs/screenshots/B1-1/b1-1-stage3-804x360.png`
  - `docs/screenshots/B1-1/b1-1-stage123-804x360.png`（三阶竖排对比）
  - `docs/screenshots/B1-1/b1-1-stage{1,2,3}-crop.png`（2.2× 局部）
- 40px 剪影：`docs/screenshots/B1-1/b1-1-thumb40-sheet.png`、`b1-1-thumb40-stage{1,2,3}.png`、`b1-1-alpha40-sheet.png`
- bbox：`docs/screenshots/B1-1/b1-1-bbox.csv`、`b1-1-bbox.md`
- 冷启动 / 32 秒：`docs/screenshots/B1-1/b1-1-coldstart-1280x720-menu.png`、`b1-1-run-1280x720-32s.png`
- 查看层：`docs/screenshots/B1-1/b1-1-shipviewer-1280x720.png`

## 7. 已知限制

1. 无头 SwiftShader 渲染约 1.4fps，30 秒局内逻辑用固定 30Hz 步长推进；真机帧率需实机复核。
2. 纯 alpha 黑色剪影下，第 2/3 阶主要差别是艉旗“尾巴”和长度；三阶可辨主要依赖实际渲染中的白帆带（40px 彩色缩略已 3/3 可辨）。
3. 第 1 阶查看层缩略按真实 `stageScale` 只有第 3 阶一半大，小屏上会更小；这是为了不在查看层制造“假体型”。
4. 视觉与手感最终需用户拍板；本次只给同机位截图、40px 对比与 bbox 数据。
5. 包体门禁（3.16MB/256 文件、混入 `.gitignore`、上限 4MB）不在本任务范围，未改动。

## 8. 提交信息

- Branch: `deliver/B1-1`
- Base: `28244a0`
- Commit: `e5fd10c8a01a6169d52e9959bab43609cb71759d`（短 `e5fd10c`）
