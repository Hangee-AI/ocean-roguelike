# P18-SCORE 证据索引

> 分支：`deliver/P18-SCORE`（基线代码 `6bbb2e3`；集成 HEAD `e056ca2`）。
> 所有路径除特别标注外均相对仓库根 `/workspace/ocean-roguelike`。

## 1. 本报告新生成/复跑的原始证据（`docs/audit/P18-SCORE/evidence/`）

| 文件 | 内容 | 关键结果 |
|---|---|---|
| `baseline.txt` | 基线 commit + P18-INT bundle sha256 | `6bbb2e3…` / `080894a2…` |
| `build-gate.txt` | `node tools/build-gate.mjs --skip-sim` | PASS，101 文件 / 237 import / 缺失 0 |
| `check-text.txt` | `node tools/check_text_values.mjs` | 33 项 / 失败 0 |
| `check-pack.txt` | `node server/package-check.mjs` | PASS，257 文件 / 3.30MB / 上限 4.00MB |
| `release-check.txt` | `node tools/release-check.mjs --skip-sim` | PASS 5/5（模拟器跳过） |
| `p18-gate.txt` | `python3 tools/p18_gate.py` | PASS 18 / FAIL 0 / BLOCKED 3 |
| `results-648.json` | 本次复跑 648 原始结果 | 648/648，0 错误 |
| `summary-648.json` | 本次复跑 648 汇总 | items 96.6% / noitems 82.1% / gap 14.5pp / 首升 27.01/28.63s / 首进化 104.96/103.55s / 核心构筑 526 |
| `sim-648.log` | 648 复跑日志 | 216.4s；四 worker 各 162 局；EXIT=0 |
| `regress-quick.txt` | `python3 tools/regress/run.py --quick` | 通过 425 项 / 失败 0 项，EXIT=0 |
| `p18_score_probe.py` | 当前基线主菜单→开局点击探针脚本 | 可复跑 |
| `probe-score.json` | 探针结果 | 菜单就绪 2.217s；start 按钮 72px；1 次点击进 `game`；console/http 0 |
| `p18_score_world_probe.py` | 当前基线海图/剧情卡/启航点击探针脚本 | 可复跑 |
| `probe-world.json` | 探针结果 | 海图→自动剧情卡「引子 · 环礁在合拢」→点继续成功→启航到 `game` 1.278s；console/http 0 |
| `score.json` | 机器可读评分表与卡片增量预估 | 总分 60；未合入卡乐观上限 +20.0 |

## 2. 本报告新增截图（`docs/audit/P18-SCORE/shots/`）

| 文件 | 内容 |
|---|---|
| `01-menu-390x844.png` | 当前基线主菜单 390×844 |
| `world-02-map-390x844.png` | 进入海图自动弹出区域引子剧情卡 |
| `world-03-story-auto-390x844.png` | 剧情卡（引子 · 环礁在合拢） |
| `world-04-region-390x844.png` | 关闭剧情卡后的海图与区域详情/启航按钮 |

> 局内 HUD / 升级面板 / 结算页 / 三视口既有基线截图：
> `docs/handoff/P18-E3/screenshots/click/390x844/click_5_levelup_before.png`、
> `docs/handoff/P18-E3/screenshots/click/390x844/click_6_result.png`、
> `docs/handoff/P18-E4/evidence/screens/390x844_streamlined_solo_hud.png`、
> `docs/handoff/P18-E3/screenshots/scale13/390x844/menu.png`。

## 3. 集成基线已入库的既有原始证据

| 路径 | 内容 |
|---|---|
| `docs/性能/P18-INT/REPORT_INT.md` | 13 条分支合流、648 归因、Pass-2、未合入占位 |
| `docs/性能/P18-INT/REPORT-648-int.md` | 648 集成指标与验收口径对照 |
| `docs/性能/P18-INT/results-int-648.json` / `summary-int-648.json` | 集成 648 原始/汇总 |
| `docs/性能/P18-INT/evidence/regress-full.txt` | 集成完整回归 554/0（Pass-2 clean clone） |
| `docs/性能/P18-INT/evidence/pass2-clean-clone.txt` | Pass-2 干净 clone 复跑记录 |
| `docs/性能/P18-INT/evidence/p18-gate.txt` / `p18-gate.json` | 集成 p18_gate 18/0/3 |
| `docs/handoff/P18-A2/REPORT_P18-A2.md` + `evidence/` | 首 90 秒节奏 10 局原始数据/截图 |
| `docs/handoff/REPORT_P18-A1.md` | 升级 2.0 规则、20 局/161 面板/322 选择、回归 |
| `docs/handoff/REPORT_P18-E4.md` + `evidence/` | 输入 2.0、三端输入、探针/截图/录屏 |
| `docs/handoff/REPORT_P18-E5.md` | 动效/镜头/清晰度/三档画质/无 WebGL 兜底 |
| `docs/handoff/P18-E3/REPORT_P18-E3.md` + `screenshots/` | UI 重构/三视口/文字缩放/色盲 |
| `docs/handoff/P18-A5/REPORT_P18-A5.md` | 五船规则级差异 |
| `docs/性能/P18-D2/REPORT.md` + `运行手册.md` | 648 管线与 p18_gate |
| `docs/性能/P18-D3/REPORT.md` + `包体预算.md` | 包体/海图重烘/低端与无 WebGL 降级 |
| `docs/性能/P18-D4/REPORT.md` | 存档 v2 迁移/只读兜底/死系统清理 |
| `docs/性能/P18-B6/REPORT.md` | 难度/死亡反制/648 前后 |
| `REPORT_P18-D5.md` + `docs/handoff/P18-D5/` | 真人模板、外部阻塞、内部走查（非真人样本） |
| `blockers.json` / `BLOCKERS.md` | 20 项发布阻塞；human_samples R1/G1 = 0 |
| `project.config.json:1` | `appid: "tt0000000000000000"`（占位） |

## 4. 未合入卡片证据（共享盘只读路径）

| 卡片 | 报告 | Bundle / 结果 | 关键数据 |
|---|---|---|---|
| B5 | `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B5/REPORT.md` | `P18-B5.bundle`、`summary-after-648.json` | 5 船熟练度/5 图 3 档潮汐/46 成就；648 0.0pp 漂移；p18_gate 19/0/2；regress 603/0 |
| B4 | `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B4/REPORT.md` | `ocean-roguelike-deliver-P18-B4.bundle` | +3 被动/+4 道具/+3 敌人；verify 174 局；原分支 648 92.0/60.2 |
| C1 | `/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-C1/REPORT_P18-C1.md` | `P18-C1-deliver-P18-C1.bundle` | 15 武器命中档案/12 冲击形；build PASS、text 33/0、regress 326/1（基线同现 monkey world 断言） |
| E2 | `/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-E2/REPORT_P18-E2.md` | `deliver-P18-E2.bundle` | 统一绘本/5 船 5 BOSS 5 海域/无 WebGL 2D；build 106/256 PASS、381/0、pack 3.08MB |
| E2R | `/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-E2R/REPORT_P18-E2R.md` | `deliver-P18-E2R.bundle` | 敌我危险区分区/40px 剪影/地标让位/图鉴清理；build 106/257 PASS、381/0、pack 3.08MB |
| A6 | `/trae/shared/agv2_61d84177bf03fe6348c895adf254f045a8a97687/P18-A6/REPORT_P18-A6.md` | `P18-A6.bundle`、`verify-contracts.json`、`pass2-10runs.json` | 3 契约；verify 51/51；10 局 pass；基于 B2R |
| B2R | `/trae/shared/agv2_61d84177bf03fe6348c895adf254f045a8a97687/P18-B2R/REPORT_P18-B2R.md` | `P18-B2R.bundle` | 事件 5→8 类 + 15 条变体；verify 15/15、45/45 |
| B1 | `/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-B1/REPORT_P18-B1.md` | `deliver-P18-B1.bundle` | Boss Rush + 每日潮汐；build 106/252、regress 381/0、3 组探针 |
| A7 | `/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-A7/REPORT_P18-A7.md` | `deliver-P18-A7.bundle`、`RECORDS_15.md` | 三层终局；15 局链；build 102/241、p18_gate 18/0/3、regress 554/0 |
| A4 | `/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-A4/REPORT_P18-A4.md` | `P18-A4-deliver-P18-A4.bundle` | 3 条分支进化 15→18；18/18 可达；build PASS、regress 327/0 |
| C4 | `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-C4/REPORT.md` | `P18-C4.bundle` | 同屏双人 2.0；build 104/241、regress 452/0、pack 3.19MB；真人 3×2 BLOCKED |
| B6R | `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R/REPORT.md` | `P18-B6R.bundle`、`REPORT-648-after.md`、`summary-after-648.json` | 648 89.5/62.3/27.2pp；首升 31.80/34.26s；build 101/237、regress 554/0、pack 257/3.30MB |

## 5. 关键代码位置

| 位置 | 事实 |
|---|---|
| `js/config.js:222` | 5 艘船定义 |
| `js/config.js:532` | 11 项局外改造（hull/sail/lookout/powder、5 解锁、paint） |
| `js/codexdata.js:139/228/255/274` | 15 武器 / 9 被动 / 15 进化 / 12 道具 |
| `js/content.js:139/206/381` | 5 类通用事件 / 5 条海域事件 / 5 BOSS |
| `js/content.js:567` | `FEEL.hit` 命中分级与上限 |
| `js/achievements.js:6` | 16 条成就 |
| `js/worlddata.js:50/169/207/218` | 5 区域 / 5 线索 / 5 图纸 / 10 剧情 |
| `js/levelup.js:106-108`、`js/game.js` `_openChoices/_pickChoice` | 单面板双选与权重卡池 |
| `js/game.js:5825-5860`、`js/vfx.js:461` | 基线命中反馈（非 C1 逐武器档案） |
| `js/seagl.js:329`、`js/game.js:1011/7025` | 无 WebGL 不抛错 + 2D 海面兜底 |
| `js/settings.js:35-36` | 画质 / 降震动 / 降特效 / 文字缩放 / 色盲 |
| `js/audio.js:1-21` | 纯程序化 WebAudio 分层 BGM/SFX |
| `js/menu.js:223`、`js/menu.js:4099-4140` | 图鉴 9 页签；退役武器以「档案」展示 |
| `js/archive.js:15-16`、`js/storage.js:72` | D4 存档 v2 / 损坏备份 / 未来档保护 |
| `project.config.json:1` | `appid` 占位 `tt0000000000000000` |
