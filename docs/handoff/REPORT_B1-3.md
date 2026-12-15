# REPORT_B1-3 · 剧情卡点击可靠性

**任务**：P17-B1-3
**分支**：`deliver/B1-3`
**运行时代码 commit**：`54c3dfa35afb2a5bf4f6ec64e44b147a38d5cbca`
**基线**：`origin/main` / `28244a074c7b9d66eeaa8784973392cf43709bac`
**日期**：2026-12-16
**代码范围**：仅 `js/input.js`、`js/worldmap.js`、`js/worldgame.js`。未改数值、文案、资源、打包配置、`project.config.json` 或其他运行时模块。

## 结论

剧情卡点击可靠性的三视口验收已完成：**320×568、390×844、1280×720 各 10/10 卡外关闭、10/10 不穿透、继续/启航首点各 10/10**；按钮命中高度 44px；1 秒内三连点只产生 1 次启航/开局请求；点击脚本 console error、pageerror、致命浮层均为 0。

但不能报告“全部门禁通过”：

- `test:regress` 分组合计 **326 PASS / 1 FAIL**。唯一失败是 Monkey 结束在合法的 `scene='world'`，而仓库测试只接受 `menu/game/result`。同种子复跑结束状态相同，实际点击快速页签与返回均生效，且 `pendingStart=false`、`voyage=false`、无剧情卡、无错误；因此目前定性为**测试场景白名单未覆盖世界航次回港**，不是输入锁死。按任务边界未修改 `tools/regress/run.py`。
- `check:pack` 原始命令 **FAIL**：唯一问题是基线已有的根目录 `.gitignore` 被发布白名单拒绝；256 文件 / 3.16MB，体积未超 4MB。修复需改 `project.config.json` 或打包检查，超出本任务允许的三文件范围。
- 完整 `build-gate` 在语法/模块图通过后，因当前环境没有已打开项目的抖音 IDE 窗口而中止；`--skip-sim` PASS。模拟器编译与真机事件未验证。
- 1280×720 存在独立的 `js/menu.js` 启动崩溃（未声明 `gap/ch`），本任务未越界修改。1280 点击数据使用**仅浏览器网络响应、不落盘**的测试垫片，不代表该视口冷启动已修复。

## 改动摘要

1. **卡外关闭且不穿透**：`WorldMap.onTap()` 在剧情卡打开时区分按钮、卡片内空白、卡外遮罩。卡外点击关闭并返回 `story-close`，本次事件不再进入底层海图；卡内空白返回 `story-swallow`。没有新增全屏 DOM 拦截层。
2. **44px 命中区**：新增 `storyHit = 124×44`，视觉按钮仍为 `100×30`，排版和截图保持不变。
3. **首点不被旧去重吞掉**：`Input` 记录未结束的按下，`end/cancel` 清理；90ms 只兜底同位置重复 start。完整抬起后的新点击不再受上一次坐标/时间影响，`DUP_TAP_MS` 未改。
4. **防重复启航**：世界层在航行或 `_pendingStart` 时拒绝新动作；`launchRegion()` 拒绝非世界场景、生成中、正在启航、航行中及剧情卡未关闭的重入。

关键位置（提交版本）：

- [input.js](file:///workspace/ocean-roguelike/js/input.js)：`_activeStarts`、`_onStart`、`_onEnd`。
- [worldmap.js](file:///workspace/ocean-roguelike/js/worldmap.js)：`_layoutStory` 的 `storyHit`、`onTap` 的模态路由。
- [worldgame.js](file:///workspace/ocean-roguelike/js/worldgame.js)：世界输入守卫与 `launchRegion` 重入保护。

## 验收数据

| 视口 | 卡外关闭 | 不穿透 | 继续首点 | 启航首点 | 10 轮通过 | 三连点 launch/startRun | console/pageerror |
|---|---:|---:|---:|---:|---:|---:|---:|
| 320×568 | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 | 1 / 1 | 0 / 0 |
| 390×844 | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 | 1 / 1 | 0 / 0 |
| 1280×720* | 10/10 | 10/10 | 10/10 | 10/10 | 10/10 | 1 / 1 | 0 / 0 |

\* 1280 使用 test-only 菜单启动垫片，详见下文。

附加：

- 三视口 `storyHit` 高度均为 44px；上/下扩展带实际首点关闭通过。
- 抬起后约 20–30ms 同位置重点：两次均关闭，第二次只触发 1 次 `onTap`；旧基线同路径第二次被吞。
- 同一次按住重复 start：仍只触发 1 次。
- 真实 `Input` 双击冲刺：第二次按下被跟踪、`onDoubleTap=1`、结束后无活动起点残留。
- 卡外点击落在返回/快速页签：只关卡，不返回、不切页、不改区域；390/1280 还覆盖区域节点。320 的区域节点被卡片覆盖，未作为有效卡外点。
- 正常世界航次回港后，390×844 与 960×540 均实测可切快速页签并返回主菜单。

## 基线对照

在独立 worktree 的 `28244a0` 上，三视口均复现：

1. 卡外点击后 `storyOpen()` 仍为 `true`；
2. 首次点击关闭后重开，抬起 20ms 的同位置第二次点击 `tapCalls=1`，卡片仍打开。

原始记录：`docs/handoff/B1/B1-3/logs/baseline-repro.json`。

## 门禁明细

| 检查 | 实际结果 |
|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**：104 JS 文件、239 imports、缺失 0 |
| `npm run check:text` | **PASS**：33 项，0 失败 |
| `npm run test:regress:quick` | **PASS**：198/0（快速冒烟，不替代完整回归） |
| `test:regress --only saves` | **PASS**：149/0 |
| `test:regress --only flow` | **PASS**：24/0 |
| `test:regress --only env` | **PASS**：25/0 |
| `test:regress --only runs` | **PASS**：106/0；五地图、单人/双人/无尽/挑战、20 局 |
| `test:regress --only monkey` | **22 PASS / 1 FAIL**；连续 10 局全过，唯一失败为 `scene=world` 白名单 |
| 单次完整 `test:regress` | 两次在 flow 长段长时间无后续输出后中止，未记通过；最后一次日志停在 162 PASS / 0 FAIL。分组独立执行覆盖同一组 327 个断言 |
| `npm run check:pack` | **FAIL（既有问题）**：`.gitignore` 混入；256 文件 / 3.16MB / 上限 4MB |
| 完整 `build-gate` | **BLOCKED/FAIL（环境）**：找不到抖音 IDE 项目窗口；前两步 PASS |
| 648 | **不适用**：未改 A 类数值/内容；仓库无 `_sim` 驱动，未运行 |

## 产物与复现

证据根目录：`docs/handoff/B1/B1-3/`

- `click-results.csv` / `click-results.json`：30 轮逐条坐标、状态、计数与附加断言。
- `screenshots/`：三视口剧情卡、卡外关闭后、三连点前后；另含 1280 原始启动崩溃图。
- `videos/B1-3-320x568.webm`、`B1-3-390x844.webm`、`B1-3-1280x720.webm`。
- `verify_click.py`：可复跑的浏览器验收脚本，自行启动静态服务并输出证据。
- `logs/`：门禁、基线对照、monkey 复跑、回港输入、测试垫片与文件清单。
- `patches/B1-3-runtime.patch`：仅三个运行时文件的审阅补丁，不含凭据。
- `README.md`：完整复现步骤、测试截断边界、证据索引与限制。

手工复现：启动任意静态服务到仓库根，打开 `preview.html` → 海图 → 剧情卡；点击卡外但与底层启航/返回重叠的位置，应只关卡；重开后点按钮文字应首次生效；快速完成两次完整按下/抬起应都生效；启航卡一秒内连点三次只开一局。自动复跑命令：

```bash
python docs/handoff/B1/B1-3/verify_click.py
```

依赖与 Chrome 路径见证据 README。

## 需要 owner/后续任务处理

1. **B1-4/菜单 owner**：修复 `js/menu.js` 的 `gap/ch` 未声明，否则 1280×720 无法冷启动；本分支未夹带该修复。
2. **构建/发布 owner**：处理根 `.gitignore` 的打包白名单或 `project.config.json` 忽略规则，才能让 `check:pack` 恢复 PASS。
3. **回归维护者**：将 `world` 纳入“页面仍可交互”的合法场景，并最好在该断言中实际点击页签/返回；本次没有越界改测试。
4. **真机验证**：抖音 WebView 的 `touchstart/touchend` identifier、重复事件与 44px 实际触控仍需真机/IDE 复核。
