# B2-20 · 键盘＋手柄＋触控三套输入（Wave 3 可丢弃原型）

> **原型，未过 G1，不得计入验收通过。**
> 本目录只登记事实（分支 / SHA / 命令 / 退出码 / 截图），不给 PASS / 不通过判定。

## 入口卡片

- **任务号**：B2-20（P17-B2 / Wave 3）
- **分支**：`deliver/B2-20`（基于 `origin/deliver/B2-03` @ `46edbcfd3232ba25482642132f4fb0eddb338a62`）
- **推送**：**BLOCKED_AUTH**（沙箱无 GitHub 凭据，`git push --dry-run` 返回 128）；
  按约定改交 git bundle，绝对路径 / 大小 / sha256 / ref 见交付回执，未把任何凭据写入仓库或命令。
- **commit SHA**：`2e5c672416689c0ba7f4b871519ed29196bbcfe0`（运行时代码提交）
- **分支 tip**：运行时代码提交之上的 docs 文档提交；本文件写入后 `git rev-parse HEAD` 即为 tip（见交付回执）
- **基线**：`28244a074c7b9d66eeaa8784973392cf43709bac`（2026-12-15）
- **产物路径**：
  - `js/input.js`（键盘 / Gamepad API / 设备检测 / 三套输入仲裁）
  - `js/game.js`（焦点导航、原型暂停层、输入提示条、设备切换提示）
  - `js/worldgame.js`（海图场景接入焦点与提示）
  - `js/menu.js`（「航行须知」补键盘/手柄键位两行）
  - `preview.html`（pointer identifier 复用修正 + 预览页说明文字）
  - `docs/handoff/B2/W3-B2-20/`（本目录：README + logs + screenshots + artifacts + MANIFEST）
- **文件清单**：见 `MANIFEST.txt`（本目录逐文件清单）
- **测试命令**（在干净 clone 上执行；回归需先把 Playwright 装进仓库外 venv）：
  ```bash
  node tools/build-gate.mjs --skip-sim
  npm run check:text
  PYTHONUNBUFFERED=1 python tools/regress/run.py
  node server/package-check.mjs   # 附：与本次范围无关，见「已知限制 8」
  ```
- **原始输出**：
  - `logs/10-build-gate.txt`（EXIT=0，104 文件 / 239 条本地 import）
  - `logs/20-check-text.txt`（EXIT=0，33 项 / 失败 0）
  - `logs/30-regress.txt`（EXIT=1，326 通过 / 1 失败；≈5 min）
  - `logs/31-regress-r2.txt`（EXIT=1，二次复跑同结果，排除偶发）
  - `logs/32-regress-baseline-main-28244a0.txt`（基线对照：未打补丁同样 326/1）
  - `logs/40-pack-check-pre-existing.txt`（EXIT=1；预存在的 `.gitignore` 混入，非本任务门禁）
  - `logs/60-e2e-console.txt`（三套输入分步截图运行记录；console error 0 / pageerror 0）
- **截图 / 录屏**（真 Chrome 157.0.8103.38 headless，960×540 DPR 1，2026-12-16）：
  - 键盘：`screenshots/10-menu-keyboard-960x540.png`、`20-game-keyboard-960x540.png`、
    `21-game-keyboard-action-960x540.png`、`30-levelup-keyboard-960x540.png`、
    `31-game-after-pick-960x540.png`、`40-pause-keyboard-960x540.png`、
    `50-result-keyboard-960x540.png`、`51-restart-keyboard-960x540.png`
  - 手柄：`screenshots/11-menu-gamepad-960x540.png`、`22-game-gamepad-960x540.png`、
    `41-pause-gamepad-960x540.png`、`52-result-gamepad-960x540.png`、
    `53-restart-gamepad-960x540.png`、`54-gamepad-unplugged-960x540.png`
  - 触控：`screenshots/60-game-touch-stick-960x540.png`、`61-game-touch-dash-960x540.png`
  - 复现脚本：`artifacts/b220_e2e.py`（注入假 gamepad；命令见 `logs/60-e2e-console.txt` 头部）
- **打包 / 生成日期**：2026-12-16（CST）
- **已知限制**：
  1. **手柄证据为注入假设备**：沙箱无真实手柄硬件，`navigator.getGamepads` 由脚本注入；
     插拔检测只验证了 `connected=false` 分支。解锁条件：真实 USB/蓝牙手柄或桌面容器实测。
  2. **抖音小游戏真机未验**：Gamepad API 只在浏览器/桌面容器可用；tt 真机仍走触控。
     解锁条件：真机 + IDE（与 B2 其他项同一条 BLOCKED 链）。
  3. **暂停为原型**：`paused` 只冻结单人局；联机局按 Start/Esc 会提示「暂停未接入」。
  4. **触控端没有暂停按钮**：本次只做键盘/手柄暂停入口；触控玩家暂停仍是缺失项。
  5. **键盘/手柄只驱动 1P**：双人/合作模式 2P 仍需触控，未做双设备分通道。
  6. **键位写死在原型层**：无自定义/冲突检测/手柄布局切换；仅标准 mapping。
  7. **1280×720 桌面档 BLOCKED**：沿用 B1-1 的既有菜单构造期问题，本批未解锁。
  8. **回归 326/1（非 327/0）**：唯一失败是 Monkey「页面仍可交互」落在 `scene='world'`；
     基线 `28244a0` 未打补丁同样 326/1（`logs/32-...`），因此不是本批引入。
     B2-03 文档记录的 327/0 在本沙箱不可复现；未改测试绕过。
  9. **`check:pack` 仍 FAIL**：`.gitignore` 被算进发布包（256 文件 / 3.18 MB），属预存在问题；
     本任务未改 `project.config.json`/`packOptions`，也未新增打包内文件。
- **验收状态**：**待验收（原型，未过 G1，不得计入验收通过）**

## 1. 三套输入做了什么

| 输入 | 移动 | 冲刺 | 技能 | 暂停 | 返回 / UI |
|---|---|---|---|---|---|
| 键盘 | WASD / 方向键 | 空格 / Shift | J / K | Esc / P | Q / Backspace |
| 手柄（标准 mapping） | 左摇杆 / 十字键 | RB / RT | LB / LT | Start | B |
| 触控 | 拖动 = 虚拟摇杆（原逻辑） | 双击 | 点右下大招（原逻辑） | 无（见限制 4） | 原点按 UI |

- **设备检测**：最近一次有效输入决定提示；触摸按住时键盘/手柄不抢提示。
- **互斥仲裁**：三套输入共用 0 号摇杆通道；触摸占用时键盘/手柄的位移与冲刺/技能全部让位，
  因此不会同时写入两套位移，也不会把双跳/冲刺叠成两次（截图脚本实测 `double_dash.ok=1`）。
- **手柄插拔**：`gamepadconnected/disconnected` + 每帧 `getGamepads()` 双保险；
  断开时顶部提示「手柄已断开 · 已切回键盘/触控」，菜单图例常驻「未检测到手柄 · 连接后自动识别」。
- **无鼠标路径**：主菜单 Enter → 海图（剧情卡 / 区域 / 启航）→ 局内 → 三选一 → 暂停 → 结算 → Enter 重开；
  海图选中区域后焦点自动跳到「启航」，再按一次确认出发。

## 2. 证据要点（来自 `artifacts/e2e-report.json`）

- 键盘：`move.dx=3.94`、`dash_cd=3.15`、`skill_cd=29.99`、`levelup_focus=card-0`、
  `levelup_closed=true`、`paused=true`、`result_focus=r-again`、`restarted_scene=game`。
- 手柄：`device=gamepad`、`move.dx=3.58`、`dash_cd=3.15`、`skill_cd=29.99`、`paused=true`、
  `after_unplug.device=keyboard`、`unplug_hint=手柄已断开 · 已切回键盘/触控`。
- 触控：拖动 `dx=1,dy=0,mag=1`；同时按 W 仍 `dy=0`（触摸优先）；松手后 `active=false`；
  双击 + 空格只成功冲刺 1 次。
- 全流程 `console error=0`、`pageerror=0`（仅有 headless SwiftShader 的 ReadPixels 性能警告）。

## 3. 边界

- 未改：`js/seagl.js`、`js/seabed.js`、`js/mapstyle.js`、`js/mapgen.js`、`js/audio.js`、`js.bak-20261202/`。
- 未改平衡数值：`js/config.js`、`js/actionconfig.js`、`js/statusConfig.js`、`js/islesgold.js`、`js/biomegold.js` 均未改动。
- 未改 `tools/**`、`server/**` 门禁逻辑；未放宽任何阈值或白名单。
- 本目录与全部证据被 `packOptions.ignore` 的 `docs` 覆盖，不进小游戏包。
