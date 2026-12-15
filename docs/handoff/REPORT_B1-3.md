# REPORT_B1-3 · 剧情卡点击可靠性

**任务**：P17-B1-3（第二轮补证）
**分支**：`deliver/B1-3`
**运行时代码 commit**：`54c3dfa35afb2a5bf4f6ec64e44b147a38d5cbca`
**回归测试单独 commit**：`bb36898f567f64e50a71af5e4acba989caff6dd0`（**卡外，待 lead 批**）
**基线**：`origin/main` / `28244a074c7b9d66eeaa8784973392cf43709bac`
**日期**：2026-12-16
**运行时范围**：仅 `js/input.js`、`js/worldmap.js`、`js/worldgame.js`。测试范围另只有 `tools/regress/run.py` 的一行场景白名单（外加一行说明注释）。

## 本轮结论

1. **`test:regress` 已复跑为 327 PASS / 0 FAIL，`EXIT=0`。** 原始单条完整命令输出：`docs/handoff/B1/B1-3/logs/regress-full-327.log`。
2. **1280×720 是 main 既有启动崩溃，不是 B1-3 引入。** `28244a0` 与 B1-3 在无垫片真实冷启动下同栈失败：`ReferenceError: gap is not defined` at `Menu._layoutShipViewer (js/menu.js:3017:35)`。它是 B1-1/菜单 owner 的前置依赖；本分支未越界改 `js/menu.js`。
3. **点击数据来源**：320×568、390×844 的本轮数据来自**真实冷启动**：全新浏览器 context → 直接打开 `preview.html` → 真实点击主菜单“海图” → 自动出现新档 `lagoon_intro` 信息卡。没有路由/响应垫片，没有 `enterWorld()`、`openStory()`、`localStorage` 预置或清理，也没有截断开局。两视口各 10/10 卡外关闭且不穿透、10/10“继续”首点生效，console error / pageerror 均为 **0**。
4. **1280×720 没有真实冷启动点击验收数据，状态为 BLOCKED。** 上一版使用响应垫片得到的 1280“10/10”已撤回其冷启动验收效力，只保留为历史夹具测试，不得用于声称该视口通过。
5. `check:pack` 仍是基线已有的 `.gitignore` 白名单 FAIL；完整 `build-gate` 的模拟器步骤仍因无抖音 IDE 项目窗口未执行。二者均未伪报通过。

## 1. Monkey 唯一 FAIL 的行号、最小修法与复跑

### 判定

`tools/regress/run.py` 的 Monkey 末尾把合法结束场景硬编码为 `menu/game/result`。但世界剧情航次结算后，`WorldGame._toMenu()` 会保留 `_worldRegion` 并调用 `enterWorld()`，因此结束在 `scene='world'` 是合法流程，不等于页面不可交互。

同种子复跑结束状态为 `world`，且：

- `running=true`、rAF 持续增长、`errs=null`；
- `pendingStart=false`、`launching=false`、`worldReady=true`、`voyage=false`、`storyCard=null`；
- 随后真实点击“快速”页签，`world.mode` 从 `story` 变为 `quick`；
- 再真实点击“收帆回港”，`scene` 变为 `menu`；
- console/page error 为 0。

证据：`logs/monkey-world-replay.json`、`logs/monkey-world-replay.log`、`logs/world-return-input.json`。

### 最小修法

原行号（`28244a0` 与本轮修改前）：**`tools/regress/run.py:985`**。

```diff
- checker.ok("Monkey: 页面仍可交互", st["scene"] in ("menu", "game", "result"), str(st)[:200])
+ # 世界航次结算后由 WorldGame._toMenu() 合法回到 world；能否操作另由点击用例覆盖。
+ checker.ok("Monkey: 页面仍可交互", st["scene"] in ("menu", "game", "result", "world"), str(st)[:200])
```

没有改 Monkey 的 660 次事件、随机种子、等待时间、其他断言或游戏代码。该测试改动在独立 commit `bb36898`，报告标记：**卡外，待 lead 批**。若 lead 不批准，应回退该测试 commit；游戏运行时修复仍在 `54c3dfa`，但完整回归会恢复 326/1。

### 完整复跑原始尾部

```text
[6] 连续 10 局不重启（内存/计数）
  PASS  连续 10 局 #1: 数组有界
  ...
  PASS  连续 10 局: 生涯 +10
  PASS  连续 10 局: 图鉴 +10
  PASS  连续 10 局: 堆内存无明显暴涨
  PASS  连续 10 局: 无 console/page/HTTP 错误
  PASS  连续 10 局: 无致命错误浮层
  PASS  连续 10 局: 主循环未因异常停止

========================================================================
通过 327 项，失败 0 项
========================================================================

EXIT=0
```

运行命令：

```bash
PYTHONUNBUFFERED=1 PATH=/workspace/.venv-b13/bin:$PATH \
  PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
  npm run test:regress
```

此前两次“日志长时间停在 flow”与 Python 重定向后的块缓冲有关；本轮使用 `PYTHONUNBUFFERED=1` 后观察到持续推进并正常结束。不能再把该现象直接定性为游戏卡死。

## 2. 1280×720 未垫片真实冷启动崩溃

### 结论与归因

**main `28244a0` 既有；B1-3 未引入。** 对照在独立的 `28244a0` worktree 与当前 B1-3 上执行，均无响应改写、无状态注入、无 localStorage 清理。两边的首个 pageerror、文件、行号和调用栈一致；B1-3 的三个运行时文件不在构造栈中。

这是 **B1-1 依赖 / 菜单 owner 前置 P0**：1280×720 落入 `_layoutShipViewer()` 的非 portrait、非 short 分支，而 `gap` 与 `ch` 只在 `portrait` 和 `short` 分支声明。修复应由 B1-1/菜单 owner 在 `js/menu.js` 对应分支补齐并验证，不在本任务中夹带。

### Stack（B1-3，原始）

```text
ReferenceError: gap is not defined
    at Menu._layoutShipViewer (http://127.0.0.1:55673/js/menu.js:3017:35)
    at Menu._layout (http://127.0.0.1:55673/js/menu.js:310:10)
    at new Menu (http://127.0.0.1:55673/js/menu.js:248:10)
    at new Game (http://127.0.0.1:55673/js/game.js:211:17)
    at new LonglineGame (http://127.0.0.1:55673/js/longline.js:57:5)
    at new WorldGame (http://127.0.0.1:55673/js/worldgame.js:14:5)
    at http://127.0.0.1:55673/game.js:16:21
```

main 对照仅有本地端口不同，栈相同。

### 复现步骤

1. 在仓库根启动任意静态服务，例如 `python3 -m http.server 18913 --bind 127.0.0.1`。
2. 使用全新 Chrome/Chromium context，视口 **1280×720**，打开 `http://127.0.0.1:18913/preview.html`。
3. 不注入脚本、不改响应、不清存档，等待约 3 秒。
4. 主菜单不出现，`window.__game` 不存在；预览错误层显示上述 `gap is not defined`。
5. 同服务切换到 390×844 或 320×568 的全新 context，可正常进入主菜单，证明与视口分支相关。

### 证据

- `logs/cold-boot-main-vs-b13.json`：main/B1-3 × 三视口的完整 stack、启动状态与 console。
- `logs/cold-boot-main-vs-b13.log`：同内容摘要。
- `screenshots/cold-boot-main-28244a0-1280x720.png`：main 原始崩溃。
- `screenshots/cold-boot-b1-3-head-1280x720.png`：B1-3 原始崩溃。
- `screenshots/cold-start/cold-1280x720-unpatched-boot-fail.png`：本轮 B1-3 未垫片截图。
- `videos/cold-start/cold-1280x720-boot-fail.webm`：本轮启动录屏。

## 3. 真实冷启动三视口结果

| 视口 | 是否真实冷启动 | 卡外关闭 | 不穿透 | “继续”首点 | console error | pageerror | 结论 |
|---|---|---:|---:|---:|---:|---:|---|
| 320×568 | **是** | 10/10 | 10/10 | 10/10 | 0 | 0 | PASS |
| 390×844 | **是** | 10/10 | 10/10 | 10/10 | 0 | 0 | PASS |
| 1280×720 | **否：启动即崩，未能进入剧情卡** | — | — | — | 0 | 1（既有 gap） | **BLOCKED：main 既有菜单 P0** |

补充说明：

- 每轮都是独立 context，因此 10 轮不是“同一个页面反复 `openStory()`”。
- 卡外点选在底层“启航”按钮中心，且断言该点在剧情卡外；关闭后 `launchDelta=0`、`backDelta=0`、选中区域与模式不变。
- “继续”点击视觉按钮中心，首次触摸只增加 1 次 `input.onTap`，动作类型为 `story-close`，无启航。
- 计数器仅包装观察，不修改路由、状态或开局流程。
- 新档自然自动出现的是 `mode='info'` 的“继续”卡。`mode='launch'` 的“启航”卡无法在同一个全新档首次进海图时自然出现（进图自动补看会先标记唯一已定位区域的引子），因此**启航首点、44px 扩展带、快速重点、三连点仍来自旧脚本的夹具路径**，见 `click-results.json`；这些不是本轮冷启动 10/10 的组成部分，也不冒充自然冷启动。
- 旧夹具结果中：三视口命中框 124×44；抬起后约 20–30ms 同位置重点第二次可关闭；同一次按住重复 start 只派发一次；双击冲刺未回退；三连点只产生 1 次 launch/startRun。1280 的这些旧数据使用过响应垫片，只说明 world/input 行为，不说明该视口能冷启动。

原始冷启动数据：`cold-click-results.json`。逐轮截图与录屏：`screenshots/cold-start/`、`videos/cold-start/`。复跑：

```bash
PLAYWRIGHT_BROWSERS_PATH=/workspace/.pw-browsers \
  python docs/handoff/B1/B1-3/verify_cold_click.py
```

退出码：0 = 三视口全部可接受（当前不会出现）；2 = 320/390 全过但 1280 被既有启动崩溃阻塞；1 = 320/390 有实际失败。

## 4. 运行时修复摘要

1. `js/worldmap.js`：剧情卡打开时区分按钮、卡内空白、卡外；卡外只关闭并返回 `story-close`，不把本次事件传给底层海图。新增 124×44 `storyHit`，视觉按钮仍为 100×30。
2. `js/input.js`：以“未结束的同一次按下”识别重复 start，`end/cancel` 清理；90ms 仅作同位置重复起点兜底。`DUP_TAP_MS` 未调大调小。
3. `js/worldgame.js`：航行/生成期间拒绝世界层新动作；`launchRegion()` 防止非世界场景、生成中、航行中、剧情卡未关闭时重入。

## 5. 其他门禁与限制

| 检查 | 实际结果 |
|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**：104 文件 / 239 imports / 缺失 0；`logs/build-gate-final.log` |
| `npm run check:text` | **PASS**：33 项 / 0 失败；`logs/check-text-final.log` |
| `npm run test:regress` | **PASS：327 / 0，EXIT=0**；含 Monkey 与连续 10 局 |
| `npm run check:pack` | **FAIL（既有）**：根 `.gitignore` 不在白名单；256 文件 / 3.16MB / 4MB 上限；`logs/check-pack.log` |
| 完整 `build-gate` | **BLOCKED/FAIL（环境）**：无抖音 IDE 项目窗口，模拟器重编译/console 扫描未执行 |
| 648 | 不适用：未改 A 类数值/内容，也没有 `_sim` 驱动 |
| 真机/抖音 IDE | 未验证；浏览器 pointer/touch 不能覆盖全部 WebView identifier 与平台重复事件差异 |

## 6. 待 lead / 其他 owner

1. **lead**：审批 `bb36898` 的测试白名单改动（**卡外，待 lead 批**）。最小修法与回退方式见 §1。
2. **B1-1 / 菜单 owner**：修复 `js/menu.js` 非 portrait、非 short 分支的 `gap/ch`，随后重跑 1280×720 冷启动与同一套剧情卡 10 轮；在该修复落库前，B1-3 的三视口验收不能算全绿。
3. **构建/发布 owner**：处理 `.gitignore` 打包白名单或 `project.config.json` 忽略规则，才能关闭 `check:pack`。
4. **真机 owner**：补抖音 WebView/IDE 的首点、重复 start 与 44px 触控验证。
