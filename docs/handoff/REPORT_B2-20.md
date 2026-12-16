# REPORT B2-20 · 键盘＋手柄＋触控三套输入（Wave 3 可丢弃原型）

> **原型，未过 G1，不得计入验收通过。**

- 分支：`deliver/B2-20`（基于 `deliver/B2-03` @ `46edbcfd3232ba25482642132f4fb0eddb338a62`）
- 推送：BLOCKED_AUTH（无凭据）；交付方式为 git bundle，路径 / 大小 / sha256 / ref 见交付回执
- 运行时代码提交：`2e5c672416689c0ba7f4b871519ed29196bbcfe0`
- 基线：`28244a074c7b9d66eeaa8784973392cf43709bac`
- 入口卡：[`B2/README.md`](B2/README.md) Wave 3 区 · 交付目录 [`B2/W3-B2-20/`](B2/W3-B2-20/README.md)
- 生成日期：2026-12-16（CST）

## 结论口径

本项按 Wave 3「可丢弃原型」交付：三套输入都能在桌面 Chrome 里走通主菜单 → 海图 → 局内 →
三选一 → 暂停 → 结算 → 重开；但**不宣称最终验收通过**，也不计入 G1。手柄证据使用注入的
`navigator.getGamepads` 假设备，抖音真机与真实手柄均未验证。

## 三套输入完成度

| 项 | 键盘 | 手柄 | 触控 |
|---|---|---|---|
| 移动 | 完成（WASD / 方向键） | 完成（左摇杆 / 十字键） | 原有虚拟摇杆保持可用 |
| 冲刺 | 完成（空格 / Shift） | 完成（RB / RT） | 原有双击冲刺保持可用 |
| 技能 | 完成（J / K） | 完成（LB / LT） | 原点右下大招 |
| 暂停 | 完成（Esc / P，原型暂停层） | 完成（Start） | **未做**（限制） |
| 返回 / UI | 完成（Q / Backspace + 焦点） | 完成（B + 十字键） | 原点按 UI |
| 设备提示 | 完成（菜单三套图例 + 局内单套提示） | 完成（含未连接 / 断开提示） | 完成（切到触摸时提示跟随） |
| 互斥仲裁 | 完成：触摸占用时键盘/手柄让位 | 同左 | 同左 |

## 门禁原始输出

| 命令 | 结果 | 文件 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | EXIT=0，104 文件 / 239 import / 缺失 0 | `B2/W3-B2-20/logs/10-build-gate.txt` |
| `npm run check:text` | EXIT=0，33 项 / 失败 0 | `B2/W3-B2-20/logs/20-check-text.txt` |
| `PYTHONUNBUFFERED=1 python tools/regress/run.py` | EXIT=1，326 通过 / 1 失败 | `B2/W3-B2-20/logs/30-regress.txt`（`31-` 为二次复跑） |
| 基线 `28244a0` 同一回归 | EXIT=1，326/1（同一项） | `B2/W3-B2-20/logs/32-regress-baseline-main-28244a0.txt` |
| `node server/package-check.mjs`（附） | EXIT=1，预存在 `.gitignore` 混入 | `B2/W3-B2-20/logs/40-pack-check-pre-existing.txt` |

回归未达 327/0：唯一失败为 Monkey「页面仍可交互」结束在 `scene='world'`，基线未打补丁同样失败，
非本批引入；未修改测试或门禁绕过。B2-03 文档中的 327/0 在本沙箱不可复现。

## 证据

- 真 Chrome 157.0.8103.38 headless，960×540 DPR 1。
- 键盘 8 张、手柄 6 张、触控 2 张分步截图，见 `B2/W3-B2-20/screenshots/`。
- `console error=0`、`pageerror=0`；复现脚本 `B2/W3-B2-20/artifacts/b220_e2e.py`，
  结构化结果 `artifacts/e2e-report.json`，运行记录 `logs/60-e2e-console.txt`。
- 关键断言：键盘 `dash_cd=3.15 / skill_cd=29.99 / levelup_focus=card-0 / paused=true / restarted_scene=game`；
  手柄 `device=gamepad / move.dx=3.58 / after_unplug.device=keyboard`；
  触控 `touch_vs_keyboard.dy=0`（触摸优先）、`double_dash.ok=1`、松手 `active=false`。

## 边界

- 未改硬约束文件：`js/seagl.js`、`js/seabed.js`、`js/mapstyle.js`、`js/mapgen.js`、`js/audio.js`、`js.bak-20261202/`。
- 未改平衡数值文件：`js/config.js`、`js/actionconfig.js`、`js/statusConfig.js`、`js/islesgold.js`、`js/biomegold.js`。
- 未改 `tools/**`、`server/**` 门禁；未放宽阈值 / 白名单；未写任何密钥。
- 主要改动：`js/input.js`（键盘 / Gamepad / 设备仲裁）、`js/game.js`（焦点导航 / 原型暂停 / 提示条）、
  `js/worldgame.js`（海图焦点）、`js/menu.js`（航行须知键位两行）、`preview.html`（pointer identifier 复用修正）。
