# P18 完成度评分报告 · 怒潮孤帆

- 日期：2026-12-17
- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（401，走共享盘 bundle；未写 token）
- 基线：`p18/integration` 代码提交 `6bbb2e3bd97d6772ad4eb50aeb0483f7ae705f8c`；集成分支 HEAD `e056ca2` 只追加了 `docs/性能/P18-INT/` 文档，代码树相同
- 基线 bundle：`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-INT/P18-INT.bundle`（sha256 `080894a272225e47bf9784c41ae768fce7248bbe4f06f9adc4e3cd812bbdcd01`）
- 说明：任务书优先的 `.../P18-INT2/` 在本次评分开始时未生成，已按回退规则使用 `P18-INT`；本报告不等待后续 bundle。
- 交付分支：`deliver/P18-SCORE`（只新增 `docs/audit/P18-SCORE/**`，未改 `js/**`、`assets/**`、`tools/**`、`project.config.json`、`_sim/`）
- 评分原则：**只报不改；证据不足的项宁可低分；外部验证 0/5 记 0 并标 BLOCKED；不用自动对局冒充真人。**

---

## 0. 结论

**当前加权总分：60 / 100（60.0%）。现在不能叫 80% 候选。**

距 80% 还差 **20 分**。把当前已交付未合入的 10 项内容/平衡/美术卡全部合入并按基线口径复验，乐观上限约 **+20.0 → 80.0**；但这是上限估计，且合入后必须重跑门禁与 648（部分卡基于旧基线）、E2/A6/B1/C1/C4 需要 rebase/解决冲突；外部验证仍为 **0/5 BLOCKED**，真机/真实 AppID/douyinide 也仍 BLOCKED。因此即便代码面接近 80，也不能在外部验证补齐前自称“已验证 80% 候选”。

一句话拆解：

| 维度 | 权重 | 当前分 | 占该维 | 主要判据 |
|---|---:|---:|---:|---|
| 前 3 分钟体验 | 20 | **13** | 65% | 首升/双选/操作/开局路径达标；胜率偏离 89–93 / 59–63，首进化 104.96/103.55s 略超 80–100s |
| 构筑深度 | 15 | **11** | 73% | 15 武器/15 进化/5 船规则/单面板双选/权重卡池；缺 A4 分支进化、B4 新被动与道具 |
| 战斗爽感 | 15 | **8** | 53% | E5 镜头/画质、B3 预警、A5 船规、程序化音频在；C1 逐武器命中反馈未合入，E2 美术未合入 |
| 内容量与随机性 | 15 | **10** | 67% | 5 图/5 BOSS/9 鱼/15 武器/5 事件类/10 剧情卡/16 成就；p18_gate 3 项 BLOCKED，A4/B4/B2R/A6/B1/B5/C4 未合入 |
| 长线目标 | 10 | **5** | 50% | 11 项船坞改造、5 区海图/迷雾/线索/结局、16 成就；缺 B5 熟练度/潮汐/46 成就、A7 三层终局、B1 试炼/每日 |
| 美术 UI 音频可读性 | 10 | **6** | 60% | E3 UI 重构、E5 清晰度/三档画质/降震动降特效、808 行程序化 BGM/SFX；E2+E2R 统一绘本美术未合入，原画风混搭 |
| 技术性能包体 | 10 | **7** | 70% | 全部快检 PASS、包体 3.30MB/4MB、550+ 回归全绿、648 0 错误、无 WebGL 兜底 PASS；无真机/真实 AppID/douyinide 重编译 |
| 外部验证 | 5 | **0** | 0% | R1 0/3（目标 0/5）、G1 0/5、真机 0、AppID 占位；BLOCKED，不用自动对局冒充 |
| **合计** | **100** | **60** | **60.0%** | **不是 80% 候选；差 20 分** |

---

## 1. 评分口径与可复现原则

1. 每维按“该维度验收证据是否在当前基线成立”打分，满分即权重；没有证据的项按 0 处理。
2. 复跑证据均来自当前 `deliver/P18-SCORE` 工作树（代码同 `6bbb2e3`），原始输出在 `docs/audit/P18-SCORE/evidence/`。
3. 648 口径与 P18-INT 一致：81 种子 × 4 流派 × 有/无道具，同机 `/opt/google/chrome/chrome` headless，960×540，`Game.update(1/30)`，4 workers；本报告复跑得到与 P18-INT 完全一致的 96.6% / 82.1% / 14.5pp。
4. `check:pack` 以集成基线实测为准：**PASS**（257 文件 / 3.30MB / 上限 4MB）。其它早期分支上的 FAIL 是 D3/D4 之前的既有状态，不记到当前基线。
5. 未把 648、自动对战、脚本点击计入“真人样本”；外部验证独立记 0/5。

---

## 2. 八维逐项评分 + 证据

### 2.1 前 3 分钟体验：13 / 20（65%）

**给分证据（PASS/部分 PASS）**

- 648 复跑（`docs/audit/P18-SCORE/evidence/summary-648.json`、`sim-648.log`）：
  - 首次自然升级：items **27.01s** / noitems **28.63s**，命中 25–40s 目标。
  - 单级面板 **1.0** / 选择 **2.0**，每次 3 个选项（A1 单面板双选生效）。
  - 648/648、0 错误。
- A2 十局采集（`docs/handoff/P18-A2/REPORT_P18-A2.md` §2）：自然首升级 10/10 在 25–40s（中位 29.541s）；0–30s 最长无击杀 5.367s（≤6s）；每局 7 类阶段变化；10/10 保留逐次 kill 事件；3s 镜头内鱼群 10–17 条。
- A1 升级 2.0（`docs/handoff/REPORT_P18-A1.md` §1–§5）：单面板双选、权重抽样、唯一可达性保底、补位；20 局 161 面板/322 选择、0 重开/0 坏面板；`js/levelup.js:106-108`、`js/game.js` 的 `_openChoices/_pickChoice`。
- 操作与开局：E4 收敛为 1 摇杆 + 2 动作键、取消双击（`docs/handoff/REPORT_P18-E4.md` §1–§2）；E3 主菜单 1 次点击进局、命中区 ≥44px（`docs/handoff/P18-E3/REPORT_P18-E3.md` §1）。
- 当前基线实测探针（本报告新增，`docs/audit/P18-SCORE/evidence/probe-score.json`、`probe-world.json`）：
  - 主菜单就绪 **2.217s**；`start` 按钮高 **72px**；点击主按钮 1 次直接进入 `scene='game'`。
  - 海图路径：点「海图 · 大世界」→ 自动弹出剧情卡「引子 · 环礁在合拢」→ 点「继续」关闭成功 → 点「启航 · 3:00 标准幸存者局」→ 到 `scene='game'` **1.278s**（含启航动画）。
  - console / pageerror / HTTP 错误 **0 / 0 / 0**。
  - 截图：`docs/audit/P18-SCORE/shots/01-menu-390x844.png`、`world-03-story-auto-390x844.png`、`world-04-region-390x844.png`。

**扣分/缺口**

- 648 胜率偏离目标（同一次复跑）：items **96.6%**（313/324，目标 89–93）、noitems **82.1%**（266/324，目标 59–63）、依赖差 **14.5pp**（B 口径 20–30）；主因已定位为 A2 +12.1pp，B6R 在修。
- 首次进化：items **104.96s** / noitems **103.55s**（`REPORT-648-int.md` 验收表目标 80–100s），略慢于目标；A2 自测 95.3s 与集成 648 口径存在差异，以 648 为准。
- 160s 前死亡占比：items 81.8%（9/11）、noitems 91.4%（53/58），中后段压力不足/死亡集中在前段。
- 没有真人 R1/G1 验证“30 秒内看懂目标”；该缺口只计入外部验证，不重复扣本维，但本维也不能宣称已验证。

### 2.2 构筑深度：11 / 15（73%）

**给分证据**

- 内容规模：15 把武器（`js/codexdata.js:139`）、15 条进化（`js/codexdata.js:255`）、9 个被动（`js/codexdata.js:228`）、12 个道具（`js/codexdata.js:274`）。
- 5 艘船均为规则级差异（`js/config.js:222`、`js/shipRules.js`）：帆船顺浪连射 / 撞角船船首撞角 / 灯船灯域庇护 / 破冰号冲刺撞鱼 / 渔火号尾迹点燃（`docs/handoff/P18-A5/REPORT_P18-A5.md` §1）。
- 升级选择 2.0：同面板双选、权重抽样（进化卡 5×、已持有 1.6×、流派倾向 1.25×、缺件 1.5+…）、唯一可达性保底、确定性补位；移除自动凑对/强制置顶（`docs/handoff/REPORT_P18-A1.md` §2；`js/levelup.js:106-108`）。
- 构筑多样性：本次 648 复跑全局去重核心构筑 **526** 种（items 278 / noitems 267），4 流派均能成型；道具组合在 items 臂触发 151/324 局（`summary-648.json`）。
- p18_gate：`内容.武器/进化矩阵`（15/15 可进化并生效）、5 船开局套件、蓝图船效果均 PASS（`evidence/p18-gate.txt`）。

**扣分/缺口**

- `python3 tools/p18_gate.py` 有 3 项 BLOCKED：`15 武器 / 18 进化`、`分支进化`、`契约`。当前每把武器只有 1 条进化，无分支定义。
- A4「3 条分支进化」未合入（15→18，报告 `.../P18-A4/REPORT_P18-A4.md`）；B4「+3 被动/+4 道具/+3 敌人」未合入（报告 `.../P18-B4/REPORT.md` §0）。
- 被动仍有偏纯数值/低决策项，B4 对旧死项 `loader` 的重做与新增 3 个机制被动未在基线（B4 报告 §0/§2）。

### 2.3 战斗爽感：8 / 15（53%）

**给分证据**

- 命中反馈分级与硬上限在基线：`js/content.js:567-583`（轻 24ms/中 50ms/重 88ms，上限 110ms；震屏 0.7/1.8/4.6；击退 4/8/14）；`js/game.js:5825-5860` 顿帧、震屏、平台短震动、击退；`js/vfx.js:461` 命中水花/泡沫/鳞片/血雾。
- B3 五 BOSS 前摇/狂潮相位 + 6 精英词缀（`js/biomeBoss.js:29/319`、`js/fish.js:144`；`docs/性能/P18-B3/...` 由集成报告引用）。
- E5 动效、镜头与画面质量：三档画质/降震动/降特效/无 WebGL 兜底/演出可跳过；主菜单标题清晰度 Laplacian **+52.6%**；三视口最重场景帧 p95 不劣于基线（`docs/handoff/REPORT_P18-E5.md` §2）。
- E4 输入 2.0 与三端输入证据（`docs/handoff/REPORT_P18-E4.md` §1–§4）。
- 程序化 WebAudio 808 行：分层 BGM（menu/calm/rise/clash/boss/danger/result）+ 环境层 + SFX + 声部预算（`js/audio.js:1-21`，`docs/handoff/REPORT_P18-E5.md` 提及 C2 预算）。
- A3 新增拖网/深水炸弹/鲸油喷筒与三条进化（`docs/handoff` / 集成 log）。

**扣分/缺口**

- **C1「战斗手感与画面反馈」未合入**：15 把武器逐武器 `HIT_PROFILES`、12 种命中冲击形、进化本系爆发、选卡变强回执都不在基线；当前 15 把武器共用一套命中反馈（`js/vfx.js:461`）。C1 报告 `.../P18-C1/REPORT_P18-C1.md` §一/§三。
- **E2/E2R 美术未合入**：当前仍是旧画风混搭，敌方危险区与玩家暖色区色相重叠风险在 E2 基线仍存在；E2R 的红虚线+45°斜纹+呼吸、5 BOSS 40px 剪影、图鉴退役清理不在基线（`.../P18-E2/REPORT_P18-E2.md` §0/§4；`.../P18-E2R/REPORT_P18-E2R.md` §1）。
- 无真机触感/震动/音频听感，也无真人盲测（BLOCKED）。

### 2.4 内容量与随机性：10 / 15（67%）

**给分证据**

- 基础内容：5 地图（`js/codexdata.js:89`）、9 鱼+精英（`codexdata.js:17`）、5 区域 BOSS（`js/content.js:381`）、15 武器/15 进化、9 被动/12 道具、5 类通用事件（`js/content.js:139`）+ 5 条海域招牌事件（`js/content.js:206`）、10 条剧情卡（`js/worlddata.js:218/316`）、5 区域/5 线索/5 图纸（`worlddata.js:50/169/207`）、16 条成就（`js/achievements.js:6`）。
- 随机性：地图模板/种子、事件 5 类、精英词缀 6 种、道具刷新池与随机事件掉落、4 流派 648 覆盖 5 图且 0 错误；核心构筑 526 种（`summary-648.json`）。
- 648 复跑与 P18-INT 完全一致（`evidence/sim-648.log`）。

**扣分/缺口**

- `p18_gate` 仍 BLOCKED 3 项：15 武器/18 进化、分支进化、契约。
- 已交付未合入的内容卡：A4（+3 分支进化）、B4（+3 被动/+4 道具/+3 敌人）、B2R+A6（事件 5→8 类 + 15 条变体 + 3 契约）、B1（海王试炼 + 每日潮汐）、B5（5 图×3 档潮汐难度）、C4（同屏双人 2.0）。
- 当前通用事件只有 5 类；B2R 补到 8 类后才有“潮钟/沉船暗格/雾中浮灯”的差异化事件（`.../P18-B2R/REPORT_P18-B2R.md` §2）。

### 2.5 长线目标：5 / 10（50%）

**给分证据**

- 局外成长：`CONFIG.meta.upgrades` 11 项（船体/帆/瞭望/火药各 3 级 + 5 个武器解锁 + 涂装 3 级，`js/config.js:532`）；遗物来自结算与每日目标。
- 大世界：5 区域、迷雾/线索/剧情 10 条/结局收束、5 张图纸（`js/worlddata.js:50/169/207/218/316`）；图鉴 9 个页签（武器/被动/道具/进化/新手/战绩/生态/海图/成就，`js/menu.js:223`）。
- 成就 16 条（`js/achievements.js:6-27`），成就页/生涯记录可用；D4 存档 v2 无损迁移与只读保护（`js/archive.js:15-16`，`js/storage.js:72`）。
- 集成 `p18_gate`：大世界结局收束 PASS、五海域 BOSS 上涌 PASS、蓝图船/武器/遗物效果 PASS。

**扣分/缺口**

- 没有船熟练度（5 船×5 级）、没有每图 3 档潮汐难度、没有 46 条成就（当前仅 16）、没有主菜单/船坞/海图「下一步解锁」提示——**B5 未合入**（`.../P18-B5/REPORT.md` §0/§1）。
- 没有第二层「深渊续行」/第三层「海眼」终局——**A7 未合入**（`.../P18-A7/REPORT_P18-A7.md` §0/§1）。
- 没有海王试炼（Boss Rush）与每日潮汐——**B1 未合入**（`.../P18-B1/REPORT_P18-B1.md` §0–§3）。
- 契约、长期任务链、五海高难目标也不在基线（A6/B5 均未合入）。

### 2.6 美术 UI 音频可读性：6 / 10（60%）

**给分证据**

- E3 UI 全面重构：统一 token/组件（`js/ui.js:3`、`js/theme.js:62`、`js/typography.js:9`）、三视口（320×568 / 390×844 / 1280×720）不溢出、文字缩放 1.15/1.3、色盲调色板、≥44px 命中区、主菜单一次点击开局（`js/settings.js:35-36`；`docs/handoff/P18-E3/REPORT_P18-E3.md` §1–§2）。
- E5 可读性/清晰度：有效 DPR 2.0→2.5，主菜单标题 Laplacian +52.6%，非 helper 半像素文字点 0/0/0；三档画质/降震动/降特效/演出跳过（`docs/handoff/REPORT_P18-E5.md` §2.1–§2.2；`js/seagl.js:329`）。
- 音频：纯程序化 WebAudio 808 行，7 段分层 BGM + 环境 + SFX，低端机声部预算与前后台挂起（`js/audio.js:1-21`）。
- 文案数值：`node tools/check_text_values.mjs` **33 项 / 0 失败**（`evidence/check-text.txt`）。
- 本报告实拍：主菜单/海图/剧情卡/区域详情截图可读、无控制台错误（`docs/audit/P18-SCORE/shots/01-menu-390x844.png`、`world-03-story-auto-390x844.png`、`world-04-region-390x844.png`）；升级面板三卡堆叠可读（`docs/handoff/P18-E3/screenshots/click/390x844/click_5_levelup_before.png`）；局内 HUD 简洁（`docs/handoff/P18-E4/evidence/screens/390x844_streamlined_solo_hud.png`）。

**扣分/缺口**

- **E2 未合入**：当前仍是“写实暗金船 + 亮青卡通鱼 + 写实图鉴 + 荧光珊瑚”的混搭，E2 报告 §2 明确列为改前问题；5 船/5 BOSS 40px 剪影、5 海域统一绘本色板、敌方危险区与玩家区彻底分区、无 WebGL 2D 纸本海面降级都未进入基线。
- **E2R 未合入**：敌方危险区 45°斜纹+呼吸、5 BOSS 剪影重塑、Boss 地标让位、图鉴退役武器清理都不在基线（`.../P18-E2R/REPORT_P18-E2R.md` §1）。
- 基线图鉴仍把退役武器/进化作为「档案 · 旧船坞」展示（`js/menu.js:4099-4140`）；口径不冲突，但可读性收口未完成。
- 无真机音频听感、真机色盲/字阅读测；`check:text` 只覆盖数值文案，不覆盖美术可读性。

### 2.7 技术性能包体：7 / 10（70%）

**给分证据**

- 门禁复跑（本报告，`evidence/`）：
  - `build-gate.mjs --skip-sim`：**PASS**，101 文件 / 237 import / 缺失 0（`build-gate.txt`）。
  - `check_text_values.mjs`：**33/0 PASS**（`check-text.txt`）。
  - `server/package-check.mjs`：**PASS**，257 文件 / **3.30MB**（上限 4.00MB）；`.js 2.20MB/101`、`.png 0.87MB/148`、`.jpg 0.23MB/3`（`check-pack.txt`）。
  - `release-check.mjs --skip-sim`：**PASS 5/5**（`release-check.txt`）。
  - `p18_gate.py`：**PASS 18 / FAIL 0 / BLOCKED 3**（`p18-gate.txt`）。
  - `regress/run.py --quick`：**425/0**（`regress-quick.txt`）；完整档 clean-clone 证据 **554/0**（`docs/性能/P18-INT/evidence/regress-full.txt`）。
  - 648 复跑：**648/648，0 错误**，与集成一致（`sim-648.log`）。
- 无 WebGL 降级：`p18_gate` 的 `环境.无 WebGL 可完成一局` **PASS**；`js/seagl.js:329` 失败返回空壳、`js/game.js:1011/7025` 走 `_renderSea2D`。
- 性能/包体工程：D3 海图重烘桌面 481.4→**137.8ms（-71.4%）**、4× CPU 节流 3190.8→**765.6ms（-76.0%，≤1.0s）**（`docs/性能/P18-D3/REPORT.md` §0）；D4 存档 v2 无损迁移/损坏备份/未来档只读（`docs/性能/P18-D4/REPORT.md`）；D2 648 管线可复跑（`tools/sim/run_sim.py`）。
- 本报告实测海图路径：点启航到 `scene='game'` 1.278s（含动画，headless SwiftShader，390×844）。

**扣分/缺口**

- `project.config.json:1` 的 `appid` 仍是 `tt0000000000000000`；真实 AppID / 抖音 IDE / `douyinide` 不存在。
- `build-gate --skip-sim` 的「重编译」「console 扫描」两步 SKIPPED；真机帧率/触控/音频听感 0 台；真实 `--pack` 与平台上传未测；SwiftShader 数据不能代表真机。
- 这些是外部环境阻塞（`blockers.json`：APPID-REAL、DEVICE-ANDROID/DEVICE-DESKTOP、PACK-REAL 等），但在“要卖的作品”口径下不能让本维拿满分。

### 2.8 外部验证：0 / 5（0%）— BLOCKED

**记账证据与结论**

- `blockers.json → summary.human_samples`：R1 `current_valid=0`（required_min 3 / target 5，status `BLOCKED`）；G1 `current_valid=0`（target 5，status `BLOCKED`）。
- `REPORT_P18-D5.md` §1.2 / §2：外部真人样本 **0**，没有真人原话、目标复述、第一次选择、再玩意愿数据；明确“内部人员、脚本、648、AI 模拟一律不计入”。
- 真机/AppID/抖音 IDE/平台包体/合规资质同样 BLOCKED（`REPORT_P18-D5.md` §4；`blockers.json` 20 项中 BLOCKED 17 / NEEDS_DECISION 2 / OPEN 1）。
- 按任务要求：**真人样本 0/5 记 0 分并注明 BLOCKED，未用自动对局冒充。**

---

## 3. 现在能不能叫 80% 候选？

**不能。**

- 当前 60.0 / 100，距 80 差 20 分；且不是“某单一维度差一点”，而是五处实际缺口叠加：平衡偏离（前 3 分钟）、战斗反馈/美术未合入（爽感/可读性）、长线内容未合入（长线目标 50%）、外部验证 0/5。
- 已交付未合入卡全部合入的理论上限约 80.0，但：
  1. 这些增量是**乐观上限估计**，合入后必须按同一命令重跑；一旦 648 或回归不过、或合入冲突引入回归，分数会回落。
  2. B4 的 648（92.0 / 60.2）建立在 B6 基线，不是当前集成；A6（含 B2R）、B1、C1、C4、E2/E2R 的父提交早于集成，需要 rebase/解决冲突后再验。
  3. 外部验证仍是 0/5 BLOCKED；真机/真实 AppID/douyinide/真实包体/合规也仍 BLOCKED。即使在代码面凑到 80，也不能对外称“已验证 80% 候选”。

---

## 4. 还差什么（按能拿分从高到低排序，精确到卡片）

> 状态均为**已交付未合入**（共享盘有报告/证据/bundle）；分值是按本报告八维锚点的**上限增量预估**，同卡已在分项标注落点，合入后以真实复验为准。

| 排序 | 卡片 | 状态 | 预估加分 | 拿分点 | 交付/证据 | 合入前置与风险 |
|---:|---|---|---:|---|---|---|
| 1 | **B5** 长线目标 | 已交付未合入 | **+3.0** | 长线目标 +3.0：5 船×5 级熟练度、5 图×3 档潮汐、46 条成就、下一步解锁；648 前后 0.0pp | `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B5/REPORT.md`、`P18-B5.bundle`；build 104/246 PASS、pack 260/3.36MB PASS、p18_gate 19/0/2、regress 603/0 | 基于 `p18/integration`，先合入冲突小；合后必须重跑 648 与全量回归（新增模式/海图 UI） |
| 2 | **B4** 新被动/道具/敌人 | 已交付未合入 | **+3.0** | 构筑深度 +1.5 / 内容量与随机性 +1.5：+3 被动、+4 道具、+3 基础敌人，`loader` 死项重做 | `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B4/REPORT.md`、`.../P18-B4/*.bundle`；verify 174 局 0 错误；原分支 648 92.0/60.2/gap 31.8 | 基于 B6，不是当前集成；先 rebase 到 `6bbb2e3` 并重跑 648（原 648 不可直接引用） |
| 3 | **C1** 战斗手感与画面反馈 | 已交付未合入 | **+2.5** | 战斗爽感 +2.5：15 武器 `HIT_PROFILES`、12 种冲击形、进化本系爆发、选卡回执 | `.../P18-C1/REPORT_P18-C1.md`、`P18-C1-deliver-P18-C1.bundle`；build PASS、text 33/0；回归 326/1（1 项为基线同现的 monkey `scene='world'` 断言） | 基于 A3；与 E5/B3 的 vfx/hud/camera 有交叠，需合并后重拍/重跑回归 |
| 4 | **E2 + E2R** 美术重构 + 可读性收口 | 已交付未合入 | **+2.5** | 美术 UI 音频可读性 +2.0 / 战斗爽感 +0.5：统一绘本、5 船/5 BOSS 剪影、5 海域色板、敌我危险区分区、Boss 地标让位、图鉴退役清理、无 WebGL 2D 降级 | `.../P18-E2/REPORT_P18-E2.md`、`deliver-P18-E2.bundle`；`.../P18-E2R/REPORT_P18-E2R.md`、`deliver-P18-E2R.bundle`；E2 106 文件/256 import PASS、381/0、pack 259/3.08MB PASS；E2R 同门禁 | 基于 E3；E2→E2R 顺序合入；与 A5/B3/A2/E5 大量绘制文件交叠，冲突与回归成本高；需重跑 5 海域实跑 |
| 5 | **B6R** 难度回归校准 | 已交付未合入 | **+2.0** | 前 3 分钟体验 +2.0：648 回到 items **89.5%** / noitems **62.3%** / gap **27.2pp**；首升 31.80/34.26s；0 错误 | `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R/REPORT.md`、`P18-B6R.bundle`、`summary-after-648.json`；build 101/237、regress 554/0、pack 257/3.30MB | 基于 `6bbb2e3`，可直接合；首进化 107.84/107.66s 仍高于集成报告 80–100s（B6R 报告用 80–110 口径），需产品确认口径 |
| 6 | **A6 + B2R** 三契约 + 事件扩容 | 已交付未合入 | **+2.0** | 内容量与随机性 +2.0：事件 5→8 类（+15 条变体，B2R）+ 3 个潮汐契约（A6：重潮/静海/献祭）+ 海图/结算/图鉴对齐 | `.../agv2_61d84177bf03fe6348c895adf254f045a8a97687/P18-B2R/REPORT_P18-B2R.md`、`P18-B2R.bundle`；`.../P18-A6/REPORT_P18-A6.md`、`P18-A6.bundle`；verify 51/51、10 局 pass、build 105/245、regress 327/0 | A6 基于 B2R（再基于 main `28244a0`），不在集成链上；需先合 B2R→A6 再解决与 B3/content 的冲突，重跑门禁/回归/10 局 |
| 7 | **B1** 海王试炼 + 每日潮汐 | 已交付未合入 | **+1.5** | 内容量与随机性 +1.0 / 长线目标 +0.5：五王连战 Boss Rush、日期锁定种子与防刷每日潮汐 | `.../P18-B1/REPORT_P18-B1.md`、`deliver-P18-B1.bundle`；build 106/252、text 33/0、regress 381/0、3 组探针全过 | 基于 E3（内含 B3）；与集成后续分支冲突需解决；真人入口可发现性/难度仍 BLOCKED |
| 8 | **A7** 三层终局 | 已交付未合入 | **+1.5** | 长线目标 +1.5：潮底→深渊续行→海眼，主动加码/独立记录/不写普通生涯 | `.../P18-A7/REPORT_P18-A7.md`、`deliver-P18-A7.bundle`；build 102/241、p18_gate 18/0/3、regress 554/0、15 局链验证 | 基于 `6bbb2e3`，先合冲突小；需复跑 15 局与全量回归；低层失败不回滚等规则需真人体感确认 |
| 9 | **A4** 3 条分支进化 | 已交付未合入 | **+1.5** | 构筑深度 +1.5：船首弩/水雷/鲸歌三条分支进化，进化 15→18，主进化保留，分支同屏二选一互斥 | `.../P18-A4/REPORT_P18-A4.md`、`P18-A4-deliver-P18-A4.bundle`；build PASS、text 33/0、regress 327/0、一致性 16/16、18/18 可达 | 基于 A3；需 rebase 到集成（含 B3/A5/E5 等）并适配 `levelup.js` 卡池/回归；p18_gate 两项 BLOCKED 可转 PASS |
| 10 | **C4** 同屏双人 2.0 | 已交付未合入 | **+0.5** | 内容量与随机性 +0.5：双帆合流·潮汐弦协作机制（不增伤、控场/截弹） | `.../P18-C4/REPORT.md`、`P18-C4.bundle`；build 104/241、text 33/0、regress 452/0、pack 255/3.19MB PASS | 基于 D3；与集成后续 E4/A1/E3/A2 等需合并；**真人 3 组×2 局 BLOCKED**，不能算已验证 |

**合计预估：+20.0 → 理论总分约 80.0（乐观上限，非已验证结果）。**

非卡片/硬阻塞（不靠合卡解决）：

1. **外部验证 5 分**：R1 0/3（目标 5）、G1 0/5；必须招真实外部玩家，按 D5 模板留痕；这是当前与 80% 候选之间不可省略的 5 分。
2. **真机/真实 AppID/抖音 IDE/真实包体**：`project.config.json:1` 仍是占位；无 `douyinide`；`build-gate` 的模拟器重编译/console 扫描 SKIPPED；无 Android 中端/低端与桌面三浏览器矩阵、无真机帧率/触控/音频听感。
3. **合规/发布**：主体信息占位、适龄 12+/8 句忠告运行时未接入（`js/boot.js` 未 import 且被 `packOptions.ignore`）、资质/备案/类目/防沉迷未确认（D5 报告 §5）。
4. **E2R/卡片之外的真人体感**：C1 手感、B3 预警公平性、A1 双选、E4 操作、B5 熟练度、A7 终局、B1 每日等均无真人结论；D5 的 R1/G1 仍 0 人。

---

## 5. 已知会拉低分/容易误判的事实核对

| 项 | 本次实测/事实 | 结论 |
|---|---|---|
| 648 胜率 | items **96.6%** / noitems **82.1%** / gap **14.5pp**（与 P18-INT 完全一致；`evidence/sim-648.log`） | 偏离 89–93 / 59–63；A2 遗留，B6R 已交付未合入（合入后 89.5/62.3/27.2） |
| 首升级/首进化 | 首升 27.01/28.63s（PASS）；首进化 104.96/103.55s | 首升达标；首进化略超 80–100s（B6R 后 107.84/107.66s，按 80–110 口径 PASS，需确认口径） |
| `check:pack` | 基线 **PASS**：257 文件 / 3.30MB / 上限 4MB | 部分早期分支的 FAIL 是 D3/D4 之前既有项；当前基线以实测为准 |
| `build-gate` | PASS 101 文件/237 import；模拟器重编译/console 扫描 SKIPPED | 非全量真机门禁；不能写成模拟器已验证 |
| `p18_gate` | **PASS 18 / FAIL 0 / BLOCKED 3** | BLOCKED 是未合入内容（15/18 进化、分支进化、契约），不是合流失败 |
| WebGL 兜底 | `环境.无 WebGL 可完成一局` PASS（`js/seagl.js:329`、`js/game.js:1011/7025`） | 基线已有兜底；D5 在 main 上的 WEBGL-FALLBACK OPEN 结论已被 E5/D3 合入修复覆盖 |
| 海图重烘 | D3 桌面 481.4→137.8ms（-71.4%）；4× CPU 3190.8→765.6ms（-76.0%）；本报告点启航到进局 1.278s | 性能达标（headless 代理，不能替代真机） |
| 文案/图鉴口径 | `check:text` 33/0 PASS；图鉴退役条目以「档案」展示（`js/menu.js:4099-4140`） | 数值文案一致；E2R 才移除退役条目的图鉴展示，属可读性收口 |
| 外部真人 | R1 0/3（目标 5）、G1 0/5；自动对局/内部走查/脚本全部不计 | **0/5，BLOCKED**；不冒充 |
| 回归 | 本次 `--quick` **425/0**；集成 clean-clone 完整档 **554/0** | 基线回归全绿（完整档沿用已入库原始证据；复跑命令见下） |

---

## 6. 复现命令（全部只读，不改代码）

```bash
# 0) 取基线
git fetch /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-INT/P18-INT.bundle 'refs/heads/*:refs/heads/*'
git checkout deliver/P18-SCORE   # 或 p18/integration（代码同 6bbb2e3）

# 1) 快速门禁（本报告已复跑，输出在 docs/audit/P18-SCORE/evidence/）
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
node server/package-check.mjs
node tools/release-check.mjs --skip-sim
python3 tools/p18_gate.py

# 2) 648 全量（81 种子 × 4 流派 × 2 臂；约 3.5 分钟）
python3 tools/sim/run_sim.py --tag score-648 --out docs/audit/P18-SCORE/evidence/results-648.json --workers 4

# 3) 回归
python3 tools/regress/run.py --quick          # 本次 425/0
python3 tools/regress/run.py                 # 完整档约 20 分钟；集成原始证据 554/0

# 4) 本报告新增的当前基线与海图/剧情卡探针
python3 docs/audit/P18-SCORE/evidence/p18_score_probe.py
python3 docs/audit/P18-SCORE/evidence/p18_score_world_probe.py

# 5) 未合入卡片复核（在各自 bundle 分支/共享目录）
git bundle list-heads /trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-B6R/P18-B6R.bundle
# B5/B4/C1/E2/E2R/A6/B2R/B1/A7/A4/C4 的报告与 bundle 路径见 §4 表格与 EVIDENCE_INDEX.md
```

---

## 7. 证据索引

见同目录 [EVIDENCE_INDEX.md](EVIDENCE_INDEX.md)；复跑命令单列见 [REPRODUCE.md](REPRODUCE.md)。

---

## 8. 交付清单

- 分支：`deliver/P18-SCORE`（父 `e056ca2`，代码树 `6bbb2e3`）
- 仓内：`docs/audit/P18-SCORE/REPORT_SCORE.md`、`REPRODUCE.md`、`EVIDENCE_INDEX.md`、`evidence/**`、`shots/**`
- 共享盘：`/trae/shared/agv2_5c3302a1257126249853bc5c3ad9e0b23f7a5ca7/P18-SCORE/`
  - `P18-SCORE.bundle`
  - `REPORT_SCORE.md`
  - `REPRODUCE.md`
  - `EVIDENCE_INDEX.md`
  - `SHA256SUMS`
- 未修改任何 `js/**`、`assets/**`、`tools/**`、`project.config.json`、`_sim/`。
