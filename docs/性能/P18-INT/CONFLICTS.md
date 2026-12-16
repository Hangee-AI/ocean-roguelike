# P18-INT 合流冲突与语义修复清单

> 基线：`main @ 28244a0`；集成分支：`p18/integration`；合入顺序按依赖：
> D2 → B6 → E5 → D3 → D4 → E4 → A1 → E3 → A2 → A5 → A3 → B3 → D5。
> 所有冲突均按**文件边界**处理；玩法判定与数值冲突不由本卡改写（除门禁用例适配，见文末）。

## 逐次合流冲突

### 1) D2 `ce61a79`（clean）
- 合并提交：`ecfd675`
- 无冲突；只新增 `tools/sim/**`、`tools/p18_gate.py`、`docs/性能/P18-D2/**`。

### 2) B6 `416ed8c`（父 D2，clean）
- 合并提交：`84988e9`
- 无冲突；改 `js/config.js`、`js/game.js`、`js/mapbiome.js`、`js/runEvents.js`、`js/ship.js`、`tools/sim/report648.py`。

### 3) E5 `19b4105`（clean）
- 合并提交：`95d0182`
- 无冲突；画质三档/降震动降特效/无 WebGL 兜底/演出跳过。

### 4) D3 `ae2cf50`（父 E5，clean）
- 合并提交：`7a2faad`
- 无冲突；包体门禁收口、海图重烘优化、`p18_d3` 回归段。

### 5) D4 `0cc24d8`（3 个冲突）
- 合并提交：`ee03a3f`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/menu.js` | E5 `_unlockToast` vs D4 `saveNoticeText` | 构造函数相邻两行 | 两行都保留（解锁横幅 + 存档降级提示） |
| `project.config.json` | D3 ignore（`.git/.gitignore/.venv` + 旧死文件）vs D4 死系统清理 | `packOptions.ignore` 整行 | 保留 D3 必需的 `.git/.gitignore/.venv`；保留 D4 对已删模块/旧 `_rim` 图/不存在开发页的清理条目 |
| `tools/regress/run.py` | E5/D3 与 D4 对 Monkey 终态 `world` 的注释 | 注释文字 | 统一为一条注释，断言不变 |

- 合后：build-gate 99 文件 / 224 import PASS；check:text 33/0；check:pack PASS（255 文件 / 3.19 MB）。
- 语义检查：D4 删除 `js/boot.js` / `js/anchor.js` / `js/net/dev-page.js` / `js/net/index.js` / `js/pvp/render.js` 后模块图无缺失。

### 6) E4 `8eccf0d`（4 个冲突）
- 合并提交：`5a7539d`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/actions.js` | E5 `snapText` 像素吸附 + `actionButtons` vs E4 `controlLayout` 新操作 B 几何 | 文件头函数定义 + 冲刺按钮提示 | 保留 `snapText`；采用 E4 `controlLayout` 几何（`actionButtons` 保留兼容包装）；提示改用 `snapText(this.legacy ? '点按/双击' : '点按', …)` |
| `js/game.js` | E5/D4 `storage` 导入 vs E4 `controlLayout` 导入 | import 行 | 采用 `controlLayout` 并保留 storage 导入；`actionButtons` 引用已无残留 |
| `js/menu.js` | E5 与 E4 各自补 1280×720 `gap/ch` 解阻 | `gap = 10` vs `gap = 8` | 取 E5 布局口径 `gap = 10, ch = 56` |
| `js/settings.js` | E5 画质/降震动/降特效 vs E4 `controlScheme` | 默认值、校验/查询参数、getter 三处 | 合并两套字段、校验、`?controls=` 会话覆盖与 getter |

- 合后：build-gate 100 文件 / 225 import PASS；check:text 33/0；check:pack PASS（256 文件 / 3.21 MB）。

### 7) A1（交付包无 bundle，由 `p18a1.patch` 重建分支 `deliver/P18-A1 @ 5e364b0`，3 个冲突）
- 原报告代码提交 `2bd310566edf4ea5657b2cc6829181ad6b67c5ff`；共享盘只有 `p18a1.patch`，已在 `main` 上 `git apply` 干净重建并记录为 `5e364b0`。
- 合并提交：`9daf096`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/game.js` | E4/B6/E5/D3/D4 的旧 `_openChoices` vs A1 权重抽样 + 单面板双选重写 | 整段旧抽卡/进化卡逻辑 | 采用 A1 新抽卡系统；清掉旧逻辑尾段；保留 E4 的 `input.reset`/`_cancelCharges`（面板即暂停） |
| `js/menu.js` | E4 冲刺/穿甲说明 + A1 双选升级文案 vs 旧行 | `_renderHelp` 行；`gap/ch` | 合并为「冲刺/穿甲/双选升级」三行；`gap=10` |
| `tools/regress/run.py` | E5/D3 `e5/d3` 用例 + A1 `levelup` 用例 | `--only` 列表、调度分支、Monkey 注释 | 合并 `--only` 为 `saves,flow,env,levelup,e5,d3,runs,monkey`，调度同时包含 levelup/e5/d3 |

- 合后：build-gate 100/225 PASS；check:text 33/0；`regress --only levelup` **54/0**。
- 归因：此步 `p18_gate` 出现 2 个 FAIL，均为 **D2 门禁用例仍按旧语义写**（重复点 0 号卡、假定进化卡强制置顶），不是 A1 玩法回归；已在 `6bbb2e3` 适配门禁（见文末）。

### 8) E3 `c82bfaf`（UI 基线，5 个冲突）
- 合并提交：`69e9fae`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/actions.js` | E5 `snapText` vs E3 E1/theme 按钮令牌 | 两个按钮文字块 | 采用 E3 颜色/字体令牌，并保留 `snapText` 像素吸附 |
| `js/game.js` | D4 storage 导入 vs E3 ui/theme 导入；A1 双选尾段（E4 清输入位置） | import 行；`_openChoices` 尾 | 两套 import 都保留；尾段取 E3 侧（A1 逻辑一致，清输入在开面板内） |
| `js/levelup.js` | E5/A1 旧色值 vs E3 E1 令牌 | 4 处纯视觉（行高、补给分类色、副标题色、已选遮罩） | 全取 E3 令牌与排版 |
| `js/menu.js` | E5 3 行视觉设置 + 主题行 vs E3 UI 重构（删主题行/新布局） | 7 处：分组、竖/横屏设置布局、values/labels/tap、玩法说明、船型 `gap` | 保留 E5 的 `quality/reduceShake/reduceFx`；按 E3 决定移除「界面主题」行（10 行）；布局沿用 E5 动态行高公式以容纳 10 行；玩法说明取 E3 精简版；船型 `gap=10` |
| `tools/regress/run.py` | E5/D3 用例与 E3 侧合并 | `--only`、调度、Monkey 注释 | 同 A1 合并口径，保留 e5/d3/levelup 全部 |

- 合后：build-gate 100/231 PASS；check:text 33/0。
- `regress --quick` 421/4：4 项全是 E5 旧断言写死「设置面板 11 行（含主题）」。E3 明确移除主题行，故在 `e22f846` 将断言改为 10 行（保留质量/降震动/降特效 3 行校验）。

### 9) A2 `93d6746`（父 E3，clean）
- 合并提交：`9d486f3`
- 无文本冲突；自动合入 `js/config.js`、`js/content.js`、`js/game.js`、`js/hud.js`、`js/levelup.js`、`js/onboarding.js`。
- 合后：build-gate 100/231 PASS；check:text 33/0。

### 10) A5 `616dcf6`（父 E3，1 个冲突）
- 合并提交：`4a39267`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/game.js` | D4 storage 导入 vs A5 shipRules 导入 | import 行 | 两套都保留 |

- 合后：build-gate 101/236 PASS；check:text 33/0。

### 11) A3 `dfc9c37`（父 main，2 个冲突）
- 合并提交：`99ff19b`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/game.js` | A1/A2 新权重抽卡 vs A3（基于旧 `_openChoices`）新增 3 武器/进化 | 旧抽卡整段冲突 | 保留 A1/A2 权重抽卡与双选；A3 的 3 个新武器池、`_evoPathList`、`_pickChoice`、`_evolve`、`_sync`、`update/render` 均自动合并成功；手工把 A3 的 3 张进化卡（拖网/深水炸弹/鲸油）补进 A1 的 `_evoCardChoices` |
| `js/hud.js` | E3 统一色板 vs A3 新进化条目 | `EVO_INFO` | 保留 E3 配色（鲸歌 `#8fc4b0`），新增 3 条按 E3 色板取值 |

- 合后：build-gate 101/236 PASS；check:text 33/0。

### 12) B3 `e9af377`（父 main，5 个冲突）
- 合并提交：`8077acc`
| 文件 | 谁的改动 | 冲突内容 | 解决 |
|---|---|---|---|
| `js/content.js` | B3 追加 `isTrialMode/bossMoveMeta/LEGACY_BOSS` | 追加块 | 采用 B3 追加块（后续语义修复见下） |
| `js/fish.js` | B3 `shipHit` 新增精英归因 vs A5 的 `else` 闭合块 | 撞船事件块 | 采用 B3 事件字段（`source:'elite'`/`eliteAffix`），保留 A5 的 `else` 闭合括号 |
| `js/game.js` | B3 死亡归因/精英字段 vs 已有 eel/poison/… 归因 | 3 处：玩家字段、死因文案、重置字段 | 合并两套：保留既有 eel/poison/coral/ice/fire/salvage/stormEye，并加入 B3 `elite` 与 4 个 BOSS/精英字段 |
| `js/hud.js` | E5 缩短 BOSS 演出 vs B3 五海域上涌 2.0s/phaseName | 时长/颜色 | 时长合并为 `isRage ? 1.4 : (biomeBoss ? 2.0 : 2.4)`；颜色取 E3 令牌，保留 B3 `phaseName` |
| `js/result.js` | E3 E1 令牌配色 vs B3 新增 elite 死因 | `_causeMeta` | 保留 E3 侧所有颜色，补 B3 `elite` 分支（`E1.note`） |

- 合后：build-gate 101/236 PASS；check:text 33/0。

### 13) D5 `3d354d8`（clean）
- 合并提交：`5395ca2`
- 文本无冲突；但新增根目录 `blockers.json` 被 `check:pack` 判为「混入非运行时文件」。修复见下。

## 合流后语义修复（`6bbb2e3`）

| 问题 | 来源 | 修复 |
|---|---|---|
| `ReferenceError: CONFIG is not defined`（`js/content.js:545`） | D4 清理了未使用的 `import { CONFIG }`，而 B3 新增的 `LEGACY_BOSS` 在模块求值时引用 `CONFIG.boss.at` | 在 `js/content.js` 顶部恢复 `import { CONFIG } from './config.js'` |
| `check:pack` FAIL：`blockers.json` 混入发布包 | D5 纯文档分支在根目录新增 `blockers.json` | `project.config.json` 忽略 `blockers.json`；`server/package-check.mjs` 的 `required` 清单同步要求忽略它（防止回归） |
| A1 `_openChoices` 合并后 A3 新进化卡缺失 | A3 的进化卡定义加在旧抽卡函数中，被 A1 新系统冲突块丢弃 | 在 `js/game.js::_evoCardChoices` 补入 A3 的 3 张进化卡 |

## 门禁用例适配（不是玩法改动；均在 tools/ 内）

1. `tools/regress/run.py`（`e22f846`）：E5 设置面板断言 11 行 → 10 行（E3 按 UI 规范移除「界面主题」行）。
2. `tools/p18_gate.py`（`6bbb2e3`）：
   - 升级「两次选择/面板收口」：A1 单面板双选下第二张不能重复点 0 号，改为选下一张未选且合法卡。
   - 武器/进化矩阵：A1 改为权重抽样（不再强制置顶进化卡），改为最多 300 次有界重抽直到进化卡出现，再验证进化生效。
   - 船型开局套件：A5 蓝图船需解锁并在船型页「设为在用」，用例先授予蓝图再验证 `ship.shipId/rule` 与套件、菜单、有限值。
   - 蓝图效果：A5 明确船型蓝图不再「解锁即全局加属性」，改为「设为在用才走路规则」；用例改为校验船型蓝图不全局生效、武器/遗物 3 图纸仍叠加（船型规则由船型套件用例覆盖）。
   - BLOCKED 依赖标签由已合入的 A1/E4/E3/B3 更新为「待合入(A4/B1/B4/C1/C4)」。
3. `tools/sim/harness.html`（`6bbb2e3`）：648 bot 选卡适配 A1 单面板双选——跳过已选/不合法卡、重抽仅在未选卡时触发，与 `_sim_harness.html` 同口径。
