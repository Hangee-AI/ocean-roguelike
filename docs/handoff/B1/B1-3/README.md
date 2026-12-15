# B1-3 剧情卡点击可靠性 · 交付证据

- 任务：P17-B1-3（P17 / 世界层输入修复，B/C 类，非 A 类数值改动）
- 基线：`origin/main` = `28244a074c7b9d66eeaa8784973392cf43709bac`
- 分支：`deliver/B1-3`
- 代码范围：仅 `js/input.js`、`js/worldmap.js`、`js/worldgame.js`
- 验证日期：2026-12-16
- 运行环境：Linux / Node 22.23.4 / Python 3.13.5 / Playwright 1.61.0 / Chrome 157.0.8103.38，CSS 像素、DPR 1
- 真机与抖音 IDE：未验；本目录证据均为浏览器触摸/鼠标与真实输入事件路径，不冒充真机结论

> **2026-12-16 第二轮最新口径（优先阅读）**
>
> 1. 真实冷启动证据只认 [`cold-click-results.json`](cold-click-results.json)、`verify_cold_click.py`、`screenshots/cold-start/`、`videos/cold-start/`：320/390 各 10/10 卡外关闭+不穿透、10/10“继续”首点，console/pageerror=0。
> 2. **1280×720 未垫片冷启动崩溃，状态 BLOCKED。** main `28244a0` 与 B1-3 均在 `js/menu.js:3017` 抛 `gap is not defined`，是 main 既有/B1-1 依赖。旧版 1280 响应垫片结果不再作为冷启动验收。
> 3. 下文 §1 的旧表与 `click-results.json` 包含 `enterWorld/openStory` 夹具状态，以及 1280 网络响应垫片；只用于补充启航模式、44px、快速重点和三连点，**不是真实冷启动 10 轮证据**。
> 4. 完整 `npm run test:regress` 已为 **327/0、EXIT=0**，见 `logs/regress-full-327.log`。`tools/regress/run.py:985` 的 `world` 白名单修复在单独 commit `bb36898`，**卡外，待 lead 批**。
> 5. 最终结论以 [`../../REPORT_B1-3.md`](../../REPORT_B1-3.md) 为准。

## 1. 验收结果（旧夹具轮次，非冷启动；1280 含测试垫片）

| 视口 | 卡外关闭 | 不穿透 | 继续首点 | 启航首点 | 完整 10 轮 | console / pageerror |
|---|---:|---:|---:|---:|---:|---:|
| 320×568 | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 | 0 / 0 |
| 390×844 | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 | 0 / 0 |
| 1280×720（测试垫片，见 §5） | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 | 0 / 0 |

附加检查：

- 三视口视觉按钮均为 `100×30`，独立命中框均为 `124×44`；实际上/下扩展带各点击一次均首次关闭。
- 同一位置、抬起后约 20–30ms 再次按下：两次均关闭，第二次 `onTap` 增量为 1；旧基线第二次被吞。
- 同一次按住重复 `touchstart`：仍只派发一次 `onTap`。
- 真实 `Input` 双击语义：第一次抬起 20ms 后第二次按下仍进入 `_tapTrack`，触发 `onDoubleTap` 1 次，结束后无残留 `_activeStarts`。
- 1 秒内对剧情“启航”按钮真实点击 3 次：每视口均 `launchCalls=1`、`runCalls=1`；没有第二次开局请求。实测三连点操作耗时约 0.28–0.38s。
- 卡外落在返回、剧情/快速页签上只关闭卡片，`backCalls=0`、页签模式不变、区域选择不变。390/1280 还验证了区域节点；320 的区域节点被卡片覆盖，未将其伪造为卡外点。
- 未修改 `DUP_TAP_MS`，其值仍为 90；未增加全屏拦截层。卡片内部空白点击保持不关闭，只有卡外遮罩点击或按钮关闭。

原始逐条记录：[`click-results.csv`](click-results.csv)、[`click-results.json`](click-results.json)。运行摘要：[`logs/click-verification.log`](logs/click-verification.log)。

## 2. 根因与修复

### 根因

1. `WorldMap.onTap()` 在 `storyCard` 存在时只处理 100×30 的按钮，其余位置直接 `return null`，所以卡外点击永远不会关闭。
2. `Input._onStart()` 只保存“上一次起点坐标 + 时间”，不区分上一次触摸是否已经结束。即使两次完整点击已经 `start → end`，只要同位置且间隔小于 90ms，第二次仍会被全局丢弃。
3. 原按钮命中高度只有 30px；`inRect(..., 8)` 虽在部分方向提供容差，但没有明确、可测量的 44px 命中框。
4. 世界层在 `beginVoyage` / 重烘 `_pendingStart` 期间缺少统一重入保护，快速重复启航可能留下冻结的航行动画并在回港后延迟执行。

### 改动

- `js/input.js`：用 `_activeStarts` 跟踪尚未结束的按下；`end/cancel` 清理对应触点及同位置记录。90ms 仅用于同位置重复 start 的短窗兜底；完整抬起后的新点击不再被旧记录吞掉。双击冲刺仍由独立的 `_tapEnd` / `doubleTapMs` 判定。
- `js/worldmap.js`：新增 `storyHit`（124×44，视觉按钮与排版不变）；卡外点击关闭并返回 `story-close`，本次事件立即结束，不继续走底层命中；卡内空白返回 `story-swallow`。
- `js/worldgame.js`：世界场景在 `_pendingStart` 或航行中不再接收新动作；`launchRegion()` 拒绝非世界场景、生成中、正在启航、航行中或剧情卡未关闭时的重入。

## 3. 复现步骤

### 自动复跑

在仓库根目录：

```bash
python -m venv .venv-b13
.venv-b13/bin/pip install playwright
.venv-b13/bin/playwright install chromium
# Linux 已有 Chrome 时也可直接使用 /opt/google/chrome/chrome
python docs/handoff/B1/B1-3/verify_click.py
```

脚本自行启动随机端口静态服务，依次跑 320×568、390×844、1280×720，更新本目录 JSON/CSV、截图与录屏。可用 `B13_CHROME` 指定 Chromium/Chrome 可执行文件。若 Playwright 录屏提示缺少 ffmpeg，执行 `playwright install ffmpeg`，或把系统 ffmpeg 放到其期望路径。

脚本为避免首屏烘焙占用时间，将 `_ensureWorld` 置为空操作、`_worldReady=true`；**没有替换 `Input`、`WorldMap.onTap`、`WorldGame.launchRegion` 或 `_worldAction` 的判定**。启航计数保留真实 `launchRegion → beginVoyage → _doLaunchRegion → startRun` 调用链，只在 `startRun` 入口截断实际开局，以隔离点击验收与地图重烘。

### 手工复现（修复后）

1. 启动 `python3 -m http.server 18913 --bind 127.0.0.1`，打开 `http://127.0.0.1:18913/preview.html`。
2. 进入主菜单“海图”，打开任意剧情卡；新档可在控制台执行 `__game.world.openStory('lagoon_intro',{mode:'info'})` 仅用于快速定位。
3. 点击卡片外、但与底层“启航”或“返回”重叠的位置：卡片应关闭，仍停留在原海图，不应启航/回港/切页。
4. 重新打开卡片，直接点击“继续/启航”文字中心：第一次按下即应生效。
5. 在按钮上快速完成两次“按下→抬起”（间隔 <90ms）：两次新点击都应被处理；同一次按住产生的重复 start 不应变成两次动作。
6. 选择“启航”卡，在 1 秒内连点三次：只应出现一次航线/开局请求。

### 旧版对照

独立 checkout `28244a0` 后执行同路径：

- 三视口卡外点击后 `storyOpen()` 仍为 `true`。
- 第一次点击关闭、重开卡片，抬起 20ms 后同位置第二次点击：`tapCalls=1`（第二次未派发），卡片仍打开。

原始结果：[`logs/baseline-repro.json`](logs/baseline-repro.json)。

## 4. 截图与录屏

每视口：

- `screenshots/story-card-<viewport>.png`：剧情卡与底层海图。
- `screenshots/after-outside-close-<viewport>.png`：卡外点击后，区域/页签未变且未启航。
- `screenshots/launch-before-triple-<viewport>.png`、`launch-after-triple-<viewport>.png`：三连点前后。
- `videos/B1-3-<viewport>.webm`：该视口完整自动化操作录屏。

1280 另有未修补启动失败图：`screenshots/baseline-unpatched-1280x720-boot-fail.png`。

## 5. 已知阻塞与口径（不得省略）

1. **1280×720 的既有菜单崩溃不属于 B1-3。** `origin/main` 的 `js/menu.js:3017` 在非 short 横屏分支使用未声明的 `gap/ch`，导致 `new Menu()` 阶段 `ReferenceError: gap is not defined`。本任务只允许改 `js/worldmap.js`、`js/worldgame.js`、`js/input.js`，因此没有修改它。
   - 原始证据：[`logs/baseline-1280-menu-error.json`](logs/baseline-1280-menu-error.json)、上述失败截图。
   - 为取得 1280 的剧情卡数据，自动脚本只在浏览器网络响应中注入 `const gap = 8, ch = 52;`，**不落盘、不进入 commit**：[`logs/test-only-menu-shim.diff`](logs/test-only-menu-shim.diff)。因此 1280 的 10/10 仅指“绕过独立启动阻塞后的 world/input 行为”，不表示该视口冷启动已通过。
2. **`npm run check:pack` 原始命令 FAIL。** 唯一报错为根目录 `.gitignore` 不在发布白名单；输出 256 文件 / 3.16MB，体积未超 4MB。该文件自 `28244a0` 起未改动，修复需动 `project.config.json` 或打包检查，超出本任务三文件边界。原始输出：[`logs/check-pack.log`](logs/check-pack.log)。
3. **完整 `node tools/build-gate.mjs` 在本环境未执行模拟器步骤。** 语法 104 文件、模块图 104/239 缺失 0 后，因没有已打开项目的抖音 IDE 窗口而报“找不到项目窗口”。`--skip-sim` PASS；这不是模拟器编译通过或真机通过。原始输出：[`logs/build-gate-full.log`](logs/build-gate-full.log)。
4. **648 不适用。** 本次没有改玩法数值、经济、敌人、武器、鱼、BOSS、道具或地图生成；仓库无 `_sim` 驱动，未跑 648，也不以少量点击局替代平衡样本。
5. 真机触控、抖音模拟器重复事件、AppID/预览码仍需外部环境复验；浏览器证据不能覆盖这些平台差异。

## 6. 门禁记录

| 命令 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | PASS；104 文件 / 239 imports / 缺失 0 | `logs/build-gate.log` |
| `npm run check:text` | PASS；33 项 / 0 失败 | `logs/check-text.log` |
| `npm run test:regress:quick` | PASS；198 项 / 0 失败（仅冒烟，不替代完整档） | `logs/regress-quick.log` |
| `npm run test:regress` 分组 | **326 PASS / 1 FAIL**：saves 149/0、flow 24/0、env 25/0、runs 106/0、monkey 22/1；唯一失败是 `scene=world` 不在测试白名单，复跑后实际页签/返回可点 | `logs/regress-{saves,flow,env,runs,monkey}.log`、`logs/monkey-world-replay.json`、`logs/world-return-input.json` |
| 单次完整 `npm run test:regress` | 两次在 flow 的“无尽”长段长时间无后续输出后中止；未记为完成或通过。分组独立运行均完成，合计覆盖同一 327 个断言 | `logs/regress-full.log`（最后一次中止时 162 PASS / 0 FAIL） |
| `npm run check:pack` | FAIL（既有 `.gitignore` 白名单问题）；3.16MB / 256 文件 | `logs/check-pack.log` |
| 完整 `build-gate` | BLOCKED/FAIL：无抖音 IDE 项目窗口；前两步 PASS | `logs/build-gate-full.log` |

证据文件哈希见 `logs/evidence-manifest.json`（清单生成后新增/更新的报告与门禁日志以 commit 中实际文件为准）。
