# P18-INT4 合流冲突与接线清单

- 基线：`/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-INT3/P18-INT3.bundle` → `p18/integration3` @ `a5b8737`，切 `p18/integration4`。
- 合入：`deliver/P18-B6R2` @ `9abc815`（来源 `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R2/P18-B6R2.bundle`，含 `deliver/P18-B6R` @ `f45769e` 与 `p18/integration` @ `e056ca2`）。
- 方式：`git cherry-pick -x 9abc815`，只取 B6R2 相对其父 `f45769e` 的 diff（B6R 已在 `integration3` 以 `98d6ec6` 合入）。**无冲突、无需手工接线**，一次应用成功。
- 集成提交：`baf77a6`（`fix(P18-B6R2): 校准四流派强度，无道具流派极差 19.8→9.9pp`）。

| # | 线 | 分支头 | 集成提交 | 冲突文件 |
|---|---|---|---|---|
| 1 | B6R2 | `9abc815`（父 `f45769e`） | `baf77a6`（cherry-pick） | 无（代码仅 `js/config.js`、`js/menu.js`；另带 `docs/性能/P18-B6R2/**` 证据） |
| — | 合后接线 | — | — | 无；未改任何新代码/接线逻辑 |

## 1. 应用内容核对

代码 diff 相对 `p18/integration3` 仅 2 文件（`git diff a5b8737 baf77a6 --stat -- . ':(exclude)docs'`）：

| 文件 | 配置 | 改前（integration3） | 改后（integration4） |
|---|---|---|---|
| `js/config.js` | `weapons.lightning.interval` | `[3.0, 2.6, 2.2, 1.8, 1.4]` | `[2.45, 2.1, 1.8, 1.55, 1.3]` |
| `js/config.js` | `weapons.lightning.damage` | `[7, 9, 12, 15, 18]` | `[10, 13, 17, 21, 27]` |
| `js/config.js` | `weapons.lightning.extra` | `[0, 0, 1, 1, 2]` | `[0, 1, 1, 2, 2]` |
| `js/config.js` | `weapons.dolphin.damage` | `[19, 28, 37, 48, 62]` | `[16, 23, 31, 41, 53]` |
| `js/config.js` | `weapons.tentacle.damage` | `[13, 20, 28, 36, 46]` | `[11, 17, 24, 31, 40]` |
| `js/config.js` | `weapons.school.per` / `desc` | `0.34` / `+34%` | `0.26` / `+26%` |
| `js/config.js` | `weapons.whalesong.damage` | `[26, 36, 47, 59, 74]` | `[22, 31, 40, 51, 64]` |
| `js/config.js` | `weapons.mine.damage` | `[58, 73, 90, 111, 136]` | `[44, 56, 69, 85, 104]` |
| `js/menu.js` | `CODEX_PASSIVE_DESC.school` | `'召唤物伤害 +24%'` | `'召唤物伤害 +26%'` |

同时核对 `integration3` 已合入的 B6R 数值全部保留（`shark.damage=16`、`earlyMagnetBonus=40`、`puffer.damage=11`、`waveEvery=16`、`earlyLevelMul` 中段 `0.83/0.85`、开局鱼群 8 条）；B6R2 未回退 B6R 或 INT2 任何文件。

## 2. 合后接线与门禁

- 无同名方法/属性冲突，无合后接线补齐项；`build-gate --skip-sim`、`check:text`、`check:pack`、`p18_gate` 直接 PASS。
- 证据：`docs/性能/P18-INT4/evidence/`（`build-gate.txt`、`check-text.txt`、`check-pack.txt`、`p18-gate.txt`、`regress-full.txt`、`int4-probe.json`、`shots/*.png`）。
