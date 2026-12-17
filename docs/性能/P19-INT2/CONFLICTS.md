# P19-INT2 合流冲突与文件边界清单

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`p18/integration4` @ `ed41ebe`（2026-12-17），切出 `p19/integration`
- 合入顺序：`deliver/P19-02` → `P19-03` → `P19-06` → `P19-05` → `P19-07` → `P19-09` → `P19-01`
- 方式：逐分支 `git merge --no-ff`，每合一条立即跑 `node tools/build-gate.mjs --skip-sim`
- **冲突数：0**（无冲突标记、无手工改码、无返工；5 个共享文件由 ort 自动合并，合并后经探针与回归验证接线）

| # | 线 | 分支头 | 集成提交 | 冲突文件 | 合后 build-gate |
|---|---|---|---|---|---|
| 1 | P19-02 首屏露出新内容 | `47e8aa1` | `a46d33f` | 无 | PASS（108 文件 / 280 import） |
| 2 | P19-03 三分钟节奏 | `88d076f` | `f368571` | 无 | PASS（108 文件 / 280 import） |
| 3 | P19-06 六种潮汐异象 | `3239c8e`（含 `2b72129`） | `d4b8108` | 无（`js/hud.js` 自动合并） | PASS（109 文件 / 285 import） |
| 4 | P19-05 五海奇观 | `bab6662`（含 `576bb3a`） | `55a02ae` | 无（`js/game.js` 自动合并） | PASS（110 文件 / 287 import） |
| 5 | P19-07 Boss 三段演出 | `ff5d007` | `abc5d18` | 无（`js/audio.js`、`js/game.js`、`js/hud.js` 自动合并） | PASS（111 文件 / 288 import） |
| 6 | P19-09 船坞成长 | `0b85aa9` | `6e9919c` | 无（`js/game.js`、`js/menu.js` 自动合并） | PASS（111 文件 / 288 import） |
| 7 | P19-01 可玩包/对比片 | `06af9fb`（含 `ac07c7d`） | `04cf16b` | 无 | PASS（111 文件 / 288 import） |

## 1. 文件边界与自动合并检查

所有交付分支均以 `p18/integration4 @ ed41ebe` 为 merge-base。共享文件的自动合并逐文件边界如下：

| 文件 | 涉及分支 | 合并后核查 |
|---|---|---|
| `js/codexdata.js` | P19-02 | 仅 P19-02 改动；P18 新内容清单/新标记导出正常 |
| `js/levelup.js` | P19-02 | 仅 P19-02 改动；新档前三局新武器保底与首局新事件保护在存档可用时启用，648 无头壳 `setStorageSync` 空实现时自动关闭 |
| `js/menu.js` | P19-02 + P19-09 | 自动合并。P19-02 入口卡/10 号「新潮」页签与 P19-09 船坞熟练度矩阵/解锁进度/回执共存；补充探针 3 视口 36/36 PASS |
| `js/hud.js` | P19-02 + P19-06 + P19-07 | 自动合并。异象 HUD/暂停卡/雾层、BOSS 三段 HUD、进化「新」标记均保留；无重复方法名；P19-06 探针 69/0、P19-07 探针 0 错误 |
| `js/game.js` | P19-03 + P19-05 + P19-07 + P19-09 | 自动合并。节奏闸门/奇观生命周期/BOSS 三段调用/`Menu` 注入 `sound` 全部保留；渲染层级 `spectacle under(7370) < runEvents(7385/7396) < boss stageFx(7475) < spectacle over(7482) < boss.renderOver(7501) < ship.render(7635)`，屏外指向在 HUD/摇杆前(7664)；无重复方法名 |
| `js/audio.js` | P19-05 + P19-07 | 自动合并。奇观 `spectacle` 音色与 15 个 `bossRise_* / bossPhase_* / bossKill_*` 音色均保留，无同名覆盖 |
| `js/runEvents.js` + `js/anomalies.js` | P19-06 | 仅 P19-06 改动，异象运行时挂接正常 |
| `js/biomeBoss.js`、`js/bossshows.js`、`js/camera.js` | P19-07 | 仅 P19-07 改动 |
| `js/longline.js` | P19-09 | 仅 P19-09 改动；结算熟练度回执保留 |
| `tools/sim/harness.html` | P19-05 | 仅追加 `spectacle` 快照字段，不改变 648 选卡/驾驶口径 |
| `project.config.json`、`server/package-check.mjs` | P19-01 | 仅 P19-01 改动；忽略规则回归 24/24、发布包 269 文件 3.71MB PASS |

## 2. 未合入（待下一轮）

- `deliver/P19-04`：**未合**，待下一轮。
- `deliver/P19-08`：**未合**，待下一轮。
- 本轮克隆时远端 `ls-remote --heads` 尚无这两个分支（仅列到 P19-01/02/03/05/06/07/09，且 `p19/integration` 尚未创建）。

## 3. 合后验证

- 逐条 build-gate 原始输出：`docs/性能/P19-INT2/evidence/merge-gates/01..07-*.txt`
- 全量门禁与回归：`build-gate` PASS、`check:text` 33/0、`check:pack` PASS、`p18_gate` 22/0/0、`test:regress` 650/0
- 三视口 17 项集成探针 51/51 + 4/4 接线（`evidence/int2-probe.json`）
- 交付能力探针（合流树复跑）：P19-05 35/0、P19-06 69/0、P19-05×P19-06 共存 11/0、P19-07 30 段/0 错误、P19-02+09 补充 36/36
