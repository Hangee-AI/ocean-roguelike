# P21-14 全屏质量扫尾 · 审计摘要（基线 p20-rc2）

- 完整报告：`docs/handoff/P21-quality-audit.md`（初版）；走查矩阵 `docs/review/p21/14/matrix.md`；问题模板 `docs/review/p21/14/issue-template.md`
- 基线：`p20-rc2` @ `5747608`；分支 `deliver/P21-14`（只新增 docs，未改 js/assets/tools/project.config.json）
- 三视口：320×568 / 390×844 / 1280×720；探针 `docs/review/p21/14/tools/probe_p21_14.py`

## P0（阻塞）

无。

## P1

1. **P21-14-01** 320×568 升级三选重抽按钮出屏（`js/levelup.js:286-311`；`reroll y=574` vs `h=568`）— OPEN
2. **P21-14-02** 320×568 暂停键 × 冲刺热区重叠 28×24（`js/game.js:815-821`、`js/actions.js:109-113`）— OPEN
3. **P21-14-03** 320×568 Boss 预警 × 摇杆重叠 3 处（`p19_08_overlap` 基线）— OPEN
4. **P21-14-04** 船型「设为在用」重开不持久（P21-10 P1-2 同项；P21-10 分支已修，待合流复验）— FIXED on deliver/P21-10
5. **P21-14-05** Boss Rush 解锁文案矛盾 + 首小时下一步仅刷 XP/单条（P21-10 P1-3/P1-4 同项；方案已出）— OPEN

## P2

- **P21-14-06** 图鉴「新潮」页/模式入口重复（P21-10 P2-1/P2-2）
- **P21-14-07** 每日目标纯 grind（P21-10 P2-3）
- **P21-14-08** 联机未配置仍显示「对战 PvP」可切（有明确回执）

## 基线证据

- `docs/review/p21/14/baseline/evidence/probe-baseline.json`（234/240 通过，0 console/page 错误，0 占位文字，0 失败请求）
- `docs/review/p21/14/baseline/evidence/overlap/overlap-summary.json`（320×568 FAIL 3；390/1280 PASS 0）
- `docs/review/p21/14/baseline/evidence/{build-gate,check-text,check-pack,assets-check,check-fonts,p20-guards}.txt`
- `docs/review/p21/14/baseline/evidence/perf-baseline.json`（960×540 high 2.32 FPS / low 5.43 FPS）
- `docs/review/p21/14/baseline/evidence/regress-quick.txt`（521/0）；`stability-5runs.json`（连续 5 局 5/5，0 错误）；完整 650 项未在环境时间内跑完（已中止，不冒充 PASS）
- 截图 69 张：`docs/review/p21/14/baseline/screens/`

## 5 人盲测

**未开始**：P0/P1 未清零，按任务书不做 5 人盲测。
