# P21-14 全屏质量扫尾（D+3 前置：矩阵/三视口脚本/问题模板 + p20-rc2 基线） · 交付报告

- 分支：`deliver/P21-14`（从 `p20-rc2` @ `5747608` 单独拉出；未推 `main` / `p20/integration`，非 force）
- commit SHA：**`fde983b16c59c23a5993a2db3ac72076f2ba20af`**（首提交：矩阵/探针/模板/基线证据/质量审计初版；本报告与 5 局稳定性补录为后续 docs-only 提交，见文末）
- 共享文件：**0**（本分支仅新增 `docs/**`；未改 `js/**`、`assets/**`、`tools/**`、`project.config.json`）
- 基线：`p20-rc2` → commit `5747608`（tag `p20-rc2` 剥离后）
- 环境：Linux / Node 22 / Python 3.13 / Playwright + 本机 Chrome headless（SwiftShader 软件渲染）
- 本阶段定位：**先备好矩阵/脚本/模板并在 p20-rc2 上跑基线**；等 P21 可玩包出来后按同一入口正式复扫。

## 0. 一句话结论

三视口（320×568 / 390×844 / 1280×720）全流程基线已跑：启动→主菜单→船型→图鉴→设置→海图/剧情卡→启航→一局→暂停→契约→升级→进化→船体成长→Boss→结算→重试→模式/Boss Rush 全部可走通，**0 console/page 错误、0 请求失败、0 占位/开发文字、153 张图全 ready**；包体/字体/图集/文案/守护门禁全 PASS；性能与 P20-13 基线同量级；`regress --quick` 521/0。  
**基线发现 P0=0、P1=5（其中 P21-14-04/05 与 P21-10 同项，04 已在 P21-10 分支修复）、P2=3**；P0/P1 未清零，按任务书 **不做 5 人盲测**。本分支不改代码，所有修复待主线/已完成项合流。

## 1. 必须交付逐条对照

| # | 必须交付 | 状态 | 证据/说明 |
|---|---|---|---|
| 1 | 全流程走查：启动→主菜单→海图→选船/契约→一局→升级→进化→船体改造→Boss→Boss Rush→结算→重试→暂停/继续→图鉴/设置，每屏记录结果 | ✅ 基线已跑三视口（18 类屏幕 × 3 视口；69 张截图） | `docs/review/p21/14/matrix.md` §1；`baseline/evidence/probe-baseline.json`；`baseline/screens/` |
| 2 | 3 种视口 320×568 / 390×844 / 1280×720，查裁切/溢出/重叠/安全区/缺字/触控目标大小 | ✅ 三视口跑完；发现 320×568 3 条 P1（重抽出屏、暂停×冲刺、Boss 预警×摇杆）；安全区模拟通过；缺字 0；触控热区除 reroll 外均 ≥44 | matrix §1/§3；probe-baseline；`overlap/overlap-summary.json`；`check-fonts.txt` |
| 3 | 全屏去占位（旧 UI、开发文字、未生效按钮、坏图缺图、无法返回页面） | ✅ 占位/开发文字 0 命中（逐屏 `fillText` 扫描）；无坏图/0 请求失败；所有关闭/返回真实点击通过；联机未配置 PvP 文案列 P2-08 | matrix §2；`probe-baseline.json`；P21-quality-audit §P2 |
| 4 | 稳定性（连续 5 局、暂停/切后台/强杀恢复、旧存档） | ✅ 基线：`regress --quick` **521/0**（含旧档迁移/损坏档/切后台/断网/结算页被杀恢复）+ 连续 5 局烟测 **5/5**（每局 15s、暂停/后台回调、career runs 1→5、0 错误）；完整 650 项未在本环境时间内跑完（停在 [4] 20 局第 2 局，已中止，未冒充 PASS），正式扫需重跑 | `regress-quick.txt`、`stability-5runs.json`；P21-quality-audit §稳定性 |
| 5 | 性能对照 P20 基线、控制台无错误、包体不破阈值 | ✅ 性能基线实跑（high 2.32 FPS / low 5.43 FPS；P20-13 定稿 2.273/5.309 同量级）；三视口 0 console/page 错误；包体 3.90 MB ≤4.00 MB PASS | `perf-baseline.json`、`probe-baseline.json`、`check-pack.txt` |
| 6 | 输出 `P21-quality-audit.md`（问题清单、证据、owner、修复状态，P0/P1 清零，P2 列明） | ✅ 初版已出（`docs/handoff/P21-quality-audit.md`）；P0=0、P1=5 OPEN/FIXED 标注、P2=3；正式扫后更新状态 | `docs/handoff/P21-quality-audit.md`；`docs/audit/P21-14-audit.md` |
| 7 | 先做：把走查矩阵、三视口脚本入口、问题模板准备好并在 p20-rc2 跑基线 | ✅ 矩阵 `matrix.md`；脚本 `docs/review/p21/14/tools/probe_p21_14.py`；模板 `issue-template.md`；基线证据全在 `docs/review/p21/14/baseline/` | 本分支 docs |
| 8 | 边界：不为扫尾新增功能；测不了写 BLOCKED，不用“看起来正常”代替 | ✅ 未改任何运行时文件/未新增功能；模拟器重编译、正式 P21 包、真机/合规按 BLOCKED 如实列出 | 本文件 §4；P21-quality-audit BLOCKED |

## 2. 改了哪些文件（本分支）

仅新增 docs（未碰共享代码/配置/工具）：

- `docs/handoff/REPORT_P21-14.md`（本报告）
- `docs/handoff/P21-quality-audit.md`（初版总审计：问题清单/owner/状态/基线数据）
- `docs/audit/P21-14-audit.md`（P0/P1/P2 摘要）
- `docs/review/p21/14/matrix.md`（全流程走查矩阵 + 正式扫命令）
- `docs/review/p21/14/issue-template.md`（问题条目模板）
- `docs/review/p21/14/tools/probe_p21_14.py`（三视口全流程探针，只读）
- `docs/review/p21/14/baseline/evidence/**`（probe-baseline.json、overlap、perf-baseline.json、regress-quick/full、build-gate、check-text、check-pack、assets-check、check-fonts、p20-guards）
- `docs/review/p21/14/baseline/screens/**`（69 张基线截图）
- 共享文件：**0**（`git diff --name-only p20-rc2..HEAD` 仅 docs）

## 3. 基线门禁 / 性能 / 包体 / 稳定性（p20-rc2 实测）

| 项 | 命令 | 结果 |
|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**（121 文件；346 import，缺失 0；重编译/console 扫描 SKIPPED：无 douyinide） |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** |
| 包体 | `node server/package-check.mjs` | **PASS**（主包 218 文件 / 3.90 MB ≤4.00 MB；分包 92 文件 / 1.35 MB；忽略 24/24） |
| 资源图集 | `npm run assets:check` | **PASS**（177 帧 / 13 图集 / 7 九宫格） |
| 字体 | `npm run check:fonts` | **PASS**（0 缺字） |
| P20 守护 | `npm run check:p20-guards` | **PASS** |
| 全流程三视口探针 | `python3 docs/review/p21/14/tools/probe_p21_14.py` | 234/240 检查通过；6 FAIL 归并 P1-01/02/04（见 §4.1）；三视口 console/page 错误 0、请求失败 0、占位 0、153 图 ready |
| HUD 重叠 | `python3 tools/p19_08_overlap.py --viewports 320x568,390x844,1280x720 ...` | 320×568 **FAIL 3**（boss_warning×joystick）；390/1280 **PASS 0** |
| 性能 | `python3 tools/p20_08_perf.py --root . --label p20-rc2-baseline --out ...` | 960×540 high：FPS **2.32** / avg 431.58ms / tex 16.95MB / heap 12.5MB；low：FPS **5.43** / avg 184.09ms / tex 13.37MB / heap 11.6MB；errs 0 |
| 稳定性 quick | `python3 tools/regress/run.py --quick` | **PASS 521 / 0**（含旧档迁移/损坏档/切后台/断网入口） |
| 稳定性 5 局烟测 | `python3 docs/review/p21/14/tools/stability_p21_14.py --out docs/review/p21/14/baseline/evidence/stability-5runs.json` | **5/5** 连续局完成；暂停/后台回调正常；career runs 1→5；errors 0 |
| 稳定性 full | `python3 tools/regress/run.py` | **未跑完（如实）**：环境时间内停在 `[4] 20 局混合模式` 第 2 局（lagoon/coop），已中止；未拿 quick 521/0 冒充 650/0，正式扫重跑 |

## 4. 基线问题与未做到/如实说明

### 4.1 基线问题（P0/P1/P2 详见 P21-quality-audit.md）

- P0：**0**
- P1（5）：
  1. **P21-14-01** 320×568 升级三选重抽按钮出屏（y=574 > 568，hits=null）— OPEN，owner 主线前端
  2. **P21-14-02** 320×568 暂停键 × 冲刺热区重叠 28×24 — OPEN，owner 主线前端
  3. **P21-14-03** 320×568 Boss 预警 × 摇杆重叠 3 处（`p19_08_overlap`）— OPEN，owner 主线前端
  4. **P21-14-04** 船型「设为在用」重开回帆船（与 P21-10 P1-2 同项）— P21-10 分支已修，待合流复验
  5. **P21-14-05** Boss Rush 解锁文案自相矛盾 + 首小时下一步仅熟练度 XP/单条（与 P21-10 P1-3/P1-4 同项）— OPEN，方案待主线接线
- P2（3）：新潮页/模式入口重复；每日目标纯 grind；联机未配置仍显示「对战 PvP」可切。
- 5 人盲测：**未做**（P0/P1 未清零，按任务书不做）。

### 4.2 未做到 / BLOCKED（如实）

1. **模拟器完整重编译/console 扫描**：BLOCKED（本环境无 `douyinide`）；`build-gate` 使用 `--skip-sim` 并如实标 SKIPPED。
2. **正式 P21 可玩包全流程/性能/包体复扫**：BLOCKED 于 P21 可玩包；本报告是 p20-rc2 基线，正式扫按 `matrix.md §6` 执行并回填 `P21-quality-audit.md`。
3. **真机/安全区/触控**：本轮按任务书不做 AppID/真机/商店/合规；安全区用模拟 safe top=47/bottom=34 验证，真机待后续。
4. **完整 regress 650 项**：基线在环境时间内未跑完（停在 `[4] 20 局混合模式` 第 2 局 lagoon/coop，已中止）；已跑 quick 521/0 + 连续 5 局烟测 5/5，不把 quick 冒充完整 650/0；正式扫需重跑完整档。
5. **未修任何 P1**：本分支是审计/基线线，只新增 docs；P1-04 的修复在 `deliver/P21-10`（船型持久化），其余待主线。

## 5. 提交记录

- 首提交（矩阵/探针/模板/基线证据/质量审计初版）：`fde983b16c59c23a5993a2db3ac72076f2ba20af`。
- 后续补录（本报告 commit SHA 回填 + 5 局稳定性烟测 + 完整档未跑完如实说明）：见 `git log --oneline deliver/P21-14` 最新 docs-only 提交。
- 基线：`p20-rc2` @ `5747608`；未推 `main` / `p20/integration`。
