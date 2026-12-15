# B1-8 证据说明

## 文件

- `probe-run-02.json`：获胜局完整结果、选卡、升级时间、Boss 状态、截图元数据。
- `probe-run.json`：死亡局；含另一组进化卡记录。
- `map-captures.json`：五海域初始画面的种子 / style / 模板。
- `render_previews.py`：封面 / 任务图 / 可选 animatic 帧的排版脚本。
- `capture-probe.mjs`：可复现本局事件捕获的浏览器驱动脚本（Node + Playwright；见下）。
- 仓库 `screenshots/`：上述探针保存的真实 canvas 帧与五海域截图。

## 时间口径（重要）

`shotMeta[].t`、`result.time`、`evoAt`、`bossSpawnT` 等来自 `g.director.time`，单位为固定步长模拟秒。

`hud.time` 在 `g.hud.update(dt)` 中另累计；升级面板开启时游戏世界早退，但 HUD 与面板更新路径不同。因此同一帧可能出现：

- `director.time ≈ 168.21s`
- HUD 显示约 `3:16`

两者**不是同一计时字段**。本包所有“`98.43s` 进化 / `165.52s` Boss / `180.01s` 结算”均指探针逻辑时间，不是视频播放时间或 HUD 时间。拍摄和剪辑请以画面事件、HUD 倒计时和最终版本为准；B1-2 若调整首升级 / 节奏，应重新记录。

## 截图类型

- `opening`、`combat`、`storm`、`boss-*`、`evolve-after`：在事件更新后调用 `g.render()` 保存的当前 canvas。
- `levelup-first`、`evolve-card-first`：事件发生时记录待拍标签；在 `_pickChoice` 前把 `levelup.time/appear` 与卡片 `appear` 推到 1，再调用保存。属于**同局同状态的面板动画清晰化重渲染**，不是连续操作原帧。
- `result`：获胜后将 `result.time=1`、`gradeK=1` 再渲染，属于**同局结算面板清晰化重渲染**。
- 没有修改武器伤害、生命、经验、Boss 血量、刷新概率或地图参数；`render()` 只改变当帧绘制。

## 获胜局关键事实

- seed：`marketing008`；tpl：`isles`；ship：`sail`；arch：`gunner`；engage：2。
- `win=true`、`time=180`、`level=9`、`kills=767`、`evolved=1`、`evolvedIds=["broadside"]`。
- `bossSpawnT=165.5`、`recoverWindows=3`、`bossKilled=false`、`bossState="leave"`。
- 因此只能支持“迎战 Boss / 抓住力竭 / 撑到撤离”，不能支持“击杀 Boss”。
- 这是一次自动策略结果，不是胜率样本，也不是普通玩家成绩。

## 浏览器 / 真机边界

- Chromium + 本地静态服务 + `_sim_harness.html?ui=1`。
- 视口 `960×540`，dpr 1。基线 `1280×720` 的菜单启动 P0 另见 B1-4 审计；本包未修改该问题。
- 不是抖音开发者工具、不是真实 AppID、不是 Android/iOS 真机。
- 本地预览的鼠标 / 触摸事件兼容与软件渲染曾导致交互录制失败；失败尝试未作为游戏缺陷或操作证据，相关中间视频未随包保留。正式操作手感必须在抖音真机重测。

## 复现依赖

本次使用临时安装的 Python Playwright / Pillow（`/tmp/b18-python`）与系统 `/opt/google/chrome/chrome`。这些路径只用于当次生成，不是仓库运行要求。`capture-probe.mjs` 使用 Node 版 Playwright，需自行安装依赖并设置 `B18_CHROME`；不要把 token 写入脚本、远端 URL 或日志。

```bash
# 在仓库根目录、静态服务已启动时示例
B18_BASE_URL=http://127.0.0.1:8123 \
B18_CHROME=/opt/google/chrome/chrome \
node docs/handoff/B1/B1-8/evidence/capture-probe.mjs
```

脚本默认把输出写到 `/tmp/b18-reprobe/`，不会覆盖已提交证据；核对后再决定是否复制到本目录。脚本只在页面运行时包装捕获函数，不改仓库代码。
