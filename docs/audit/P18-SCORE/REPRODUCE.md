# P18-SCORE 复现命令

> 基线：`p18/integration` 代码 `6bbb2e3bd97d6772ad4eb50aeb0483f7ae705f8c`（集成分支 HEAD `e056ca2` 仅多 `docs/性能/P18-INT/`）。
> 全部命令在仓库根执行；不改 `js/**`、`assets/**`、`tools/**`、`project.config.json`、`_sim/`。

## 0. 取基线与切分支

```bash
git fetch /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-INT/P18-INT.bundle 'refs/heads/*:refs/heads/*'
git checkout deliver/P18-SCORE   # 或 git checkout p18/integration
git rev-parse HEAD               # deliver/P18-SCORE; 代码基线看 git rev-parse 6bbb2e3
sha256sum /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-INT/P18-INT.bundle
# 期待 080894a272225e47bf9784c41ae768fce7248bbe4f06f9adc4e3cd812bbdcd01
```

## 1. 门禁（本报告已复跑，输出在 evidence/）

```bash
node tools/build-gate.mjs --skip-sim
# 期待：101 文件 / 237 条本地 import / 缺失 0 / BUILD GATE: PASS
node tools/check_text_values.mjs
# 期待：33 项，失败 0 项
node server/package-check.mjs
# 期待：257 文件 · 3.30 MB（上限 4.00 MB）/ PACK CHECK: PASS
node tools/release-check.mjs --skip-sim
# 期待：PASS（5 项），模拟器跳过
python3 tools/p18_gate.py
# 期待：PASS 18 / FAIL 0 / BLOCKED 3（15 武器/18 进化、分支进化、契约）
```

## 2. 648 全量仿真（本次 216.4s）

```bash
python3 tools/sim/run_sim.py \
  --tag score-648 \
  --out docs/audit/P18-SCORE/evidence/results-648.json \
  --workers 4
# 期待（摘要写入 summary-648.json）：
# totalRuns 648 / errors 0 / dependencyGapPp 14.5 / uniqueCoreBuildsAll 526
# items:   win 96.6% / archRange 6.2pp / firstLv 27.01s / firstEvo 104.96s / panels 1.0 / picks 2.0 / builds 278
# noitems: win 82.1% / archRange 14.8pp / firstLv 28.63s / firstEvo 103.55s / panels 1.0 / picks 2.0 / builds 267
```

## 3. 回归

```bash
python3 tools/regress/run.py --quick
# 本次复跑：通过 425 项，失败 0 项（约 1 分钟）
python3 tools/regress/run.py
# 完整档：约 20 分钟；集成 pass-2 原始证据为 docs/性能/P18-INT/evidence/regress-full.txt（通过 554 项，失败 0 项）
```

## 4. 本报告新增的当前基线点击探针

```bash
python3 docs/audit/P18-SCORE/evidence/p18_score_probe.py
# 期待 probe-score.json：menu_ready_s≈2.2；start_button_h=72；after_start_scene='game'；console/http=0
python3 docs/audit/P18-SCORE/evidence/p18_score_world_probe.py
# 期待 probe-world.json：after_world_click='world'；storyTitle='引子 · 环礁在合拢'；
# auto_story_closed=true；launch_to_game_s≈1.3；console/http=0
```

## 5. 未合入卡片复核（只读共享盘）

```bash
# B6R（基于 6bbb2e3，可直接合入验证；648 应为 89.5% / 62.3% / 27.2pp）
git bundle list-heads /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R/P18-B6R.bundle
cat /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R/REPORT-648-after.md

# B5（基于 p18/integration）
git bundle list-heads /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B5/P18-B5.bundle
cat /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B5/REPORT.md

# B4 / C1 / E2 / E2R / A6 / B2R / B1 / A7 / A4 / C4
cat /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B4/REPORT.md
cat /trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-C1/REPORT_P18-C1.md
cat /trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-E2/REPORT_P18-E2.md
cat /trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-E2R/REPORT_P18-E2R.md
cat /trae/shared/agv2_61d84177bf03fe6348c895adf254f045a8a97687/P18-A6/REPORT_P18-A6.md
cat /trae/shared/agv2_61d84177bf03fe6348c895adf254f045a8a97687/P18-B2R/REPORT_P18-B2R.md
cat /trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-B1/REPORT_P18-B1.md
cat /trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-A7/REPORT_P18-A7.md
cat /trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-A4/REPORT_P18-A4.md
cat /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-C4/REPORT.md
```

## 6. 交付校验

```bash
cd /trae/shared/agv2_5c3302a1257126249853bc5c3ad9e0b23f7a5ca7/P18-SCORE
sha256sum -c SHA256SUMS
git clone /trae/shared/agv2_5c3302a1257126249853bc5c3ad9e0b23f7a5ca7/P18-SCORE/P18-SCORE.bundle /tmp/p18-score-check
cd /tmp/p18-score-check && git checkout deliver/P18-SCORE && git log -1 --oneline
```
