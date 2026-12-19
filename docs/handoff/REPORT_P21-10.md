# P21-10 减法：低价值清理 + 首小时钩子（D+1 清单） · 交付报告

- 分支：`deliver/P21-10`（从 `p20-rc2` @ `5747608` 拉出；未推 `main` / `p20/integration`，非 force）
- 代码/证据提交 SHA：**`e157751ff623d426cd17523357009c14a912f206`**（本报告补录提交见 `git log -1`）
- 基线：`p20-rc2` → commit `5747608`（tag 剥离后；`p20/integration` @ `ce61b35`）
- 改了哪些文件：
  - 代码（仅直接允许的 3 类）：
    - `js/content.js`：删除死导出 `LEGACY_BOSS` 与不再使用的 `CONFIG` import（`dead_audit` 基线 FAIL 2 → PASS）
    - `js/hud.js`：首局横幅队列 `_bannerQ`，高优先级新手提示顶掉低优先级横幅时入队补播（不再吞船型规则/珊瑚目标/图纸横幅）
    - `js/menu.js`：在用船型持久化 `nuchaogufan_ship_v1`（按 id 恢复；蓝图船仍校验持有；旧档无键默认帆船）
  - 报告/证据：
    - `docs/audit/P21-10-audit.md`（P0/P1/P2 审计清单 + 13 项减法表 + 第一小时钩子方案与精确 diff）
    - `docs/review/p21/10/pick-rates-p20-rc2.json`、`probe-before.json`、`probe-after.json`、`gates.txt`、`tools/probe_p21_10.py`
  - 本报告：`docs/handoff/REPORT_P21-10.md`
- 碰没碰共享文件：
  - 未碰 `js/config.js`、`js/game.js`、`js/levelup.js`、`js/codexdata.js`、`js/result.js`、`js/worldgame.js`、`tools/**`、`assets/**`、`project.config.json`、`_sim/`。
  - 只改了上述 3 个运行时文件中的死代码/提示队列/船型本地持久化；涉及卡池、权重、进化表、升级流程的内容全部只出精确方案（文件+函数+行段+建议 diff），标“待主线接线”。

## 0. 一句话结论

**未发现 P0 阻塞**。D+1 清单已出全：**13 项低价值卡/被动/进化/入口/系统** 全带 before/after、代码/文本引用与玩家可感知影响；**3 项直接落地**（死导出删除、首局 0–15s 横幅互吞修复、蓝图/船型“设为在用”持久化），其余 10 项按写入口约定给精确 diff 待主线接线。第一小时钩子给出 **5 区域 + 3 契约 = 8 个具体目标池**（新起手/新改造/新契约，非纯数值 grind）与首局结算/记录展示方案。  
不实报：本轮未重跑 648（选取率来自仓库既有 P20-13 648 原始结果重算，已在证据 `sourceMeta` 标明）；首小时钩子/卡池减法代码未自行合入，需主线接线后重跑 648/回归。

## 1. 门禁输出（本分支实测）

| 检查 | 命令 | 结果 |
|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**（语法 121 文件；模块图 121 文件 / 345 本地 import，缺失 0；重编译/console 扫描按 `--skip-sim` SKIPPED） |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** |
| 死代码审计 | `node tools/dead_audit.mjs` | **PASS**（基线 `p20-rc2` 为 FAIL 2：`js/content.js` `LEGACY_BOSS`） |
| 单一数据源 | `node tools/check_single_source.mjs` | **PASS** |
| P20 守护 | `node tools/checks/p20_10_guards.mjs` | **PASS** |
| 打包检查 | `node server/package-check.mjs` | **PASS**（主包 218 文件 / 3.90 MB ≤4 MB；分包 92 文件 / 1.35 MB；忽略规则 24/24） |
| 稳定性回归 | `python3 tools/regress/run.py --quick` | **PASS 521 / 0**（含存档/旧档/切后台等 quick 集；完整 650 项含 20 局+Monkey 本分支未跑，如实标注） |
| UI 快照 | `python3 tools/ui_snapshots/run.py` | **PASS 18/18**（6 屏 × 3 视口；menu 触底容差内 changed 0.0026–0.0039%，其余 0.0000%） |

原始输出见 `docs/review/p21/10/gates.txt`。

## 2. 必须交付逐条对照

| # | 必须交付 | 状态 | 证据/说明 |
|---|---|---|---|
| 1 | 基于现有选择数据/测试/代码审计列出“必删/合并/重做”清单 ≥8 项，每项写原因 | ✅ **13 项**（P1-5 表 8 项卡/进化 + P2 新潮/重复入口/每日目标 + P1-4 Boss Rush 入口；§2 已落地 3 项另计） | `docs/audit/P21-10-audit.md` §P1-5/§2；`pick-rates-p20-rc2.json` |
| 2 | 重点检查：无效/半成品入口、伪造蓝图船选择、属性点死系统、重复进化关系、重复提示/弹窗、+数值卡、无独特规则模式 | ✅ 逐项结论见 audit §3；发现并处理：Boss Rush 解锁文案矛盾（P1-4 待改）、蓝图船选择不持久（P1-2 已修）、水雷双进化同门槛（P1-5 #8 待改）、首局 4 横幅互吞（P1-1 已修）、5 张 +数值被动（P1-5 #1-5）；属性点死系统复核已清除；7 模式均有独立规则 | audit §3；`probe-before/after.json` |
| 3 | 删除前给替代/合并方案，不删空核心；保留 3 大流派与 5 张图所需内容 | ✅ 每项均有替代/合并方案（如 sail→舷炮自进化、ram+keel 合并、拖网/深弹效果并入武器等级、水雷分支改龙骨门槛）；清单不删召唤/炮击/控场核心或 5 图 Boss | audit §P1-5 |
| 4 | 第一小时钩子：首局后清楚看到“下一局可解锁/尝试什么”，≥3 具体目标 + 新起手/新契约/新改造，不靠纯数值 grind | ⚠️ **方案与精确 diff 已出，代码待主线接线**：目标池 5 区域（珊瑚礁湖=礁刺/冰裂海峡=破冰号/沉船墓场=缝合帆/深渊裂谷=裂谷螺/渔村浅滩=渔火号）+ 3 契约（献祭=舷炮进化/重潮/静海），首局后固定展示 3 条，已解锁置顶 | audit §4.1/§4.2 |
| 5 | 首局结算/记录展示“已解锁/下一步”，避免只有“再来一次” | ⚠️ 基线结算已有单条 `nextStep`（`result.js:625-635`）；扩展“3 目标 + 记录页下一步”方案见 §4.2，待主线接线 | audit §4.2；P21-14 基线结果页 `nextStep` 实测非空 |
| 6 | 验收：清单逐项有 before/after、代码/文本引用、玩家可感知影响 | ✅ | audit §P1-5/§2 |
| 7 | 验收：至少 8 项完成删除/合并/重做 | ✅ 清单 13 项；**3 项已直接实现**，10 项按写入口约定给出精确 diff 标“待主线接线”（写入口约定明确要求卡池/进化/升级流程只出方案） | audit §2/§P1-5；REPORT §3 |
| 8 | 验收：不存在“点了没反应/不可用却像能用”的入口 | ✅ 主菜单/船坞/图鉴/设置/每日/最佳/模式/Boss Rush 均有回执；Boss Rush 文案/状态矛盾已列 P1-4（可进但文案自相矛盾，非静默） | `probe-before/after.json`；P21-14 探针 |
| 9 | 验收：不破坏旧存档、船、Boss、同屏双人 | ✅ `regress --quick` 521/0（含旧档/船/存档）；未改 `CoopMode`、`BiomeBoss`、`worldsave/meta/archive` 存档版本；船型持久化缺键默认帆船、非法蓝图回落帆船已测 | `gates.txt`；`probe-after.json` |

## 3. 已实现 / 待主线接线（逐项）

| 项 | 状态 | 说明 |
|---|---|---|
| `js/content.js` 删除 `LEGACY_BOSS` 死导出 + 无用 `CONFIG` 导入 | **已实现** | `dead_audit` FAIL 2 → PASS；无行为变化 |
| 首局横幅互相顶掉（船型规则/珊瑚目标/图纸横幅被吞） | **已实现** | `js/hud.js:305, 1095-1118, 1609-1621`；`probe-before/after.json` 对照 |
| 船型/蓝图船“设为在用”重启回帆船 | **已实现** | `js/menu.js:45, 259-267, 3355-3367`；`probe-after.json` 重开 `ram` 保持，未持有蓝图回落 `sail` 已测 |
| 风帆 `sail` 合并（去强制 +6% 卡） | **待主线接线** | audit P1-5 #1 精确 diff（config/game/levelup/hud/codexdata 同步点已列） |
| 渔网 `net` + 燃海鲸油 合并 | **待主线接线** | audit P1-5 #2 |
| 罗盘 `compass` 重做（规则卡） | **待主线接线** | audit P1-5 #3 |
| 潮汐共鸣 `tide` 重做（湿身/冻结规则卡） | **待主线接线** | audit P1-5 #4 |
| 撞角 `ram` + 破浪龙骨 `keel` 合并 | **待主线接线** | audit P1-5 #5 |
| 深渊拖网 进化合并进拖网等级 | **待主线接线** | audit P1-5 #6 |
| 连环震爆 进化合并进深弹等级 | **待主线接线** | audit P1-5 #7 |
| 水雷双进化同门槛（深渊雷区/迎潮猎雷）拆门 | **待主线接线** | audit P1-5 #8（建议迎潮猎雷改 `mine Lv2 + keel Lv1`） |
| 图鉴「新潮」页合并（16→15 页） | **待主线接线** | audit P2-1；需同步更新 P20-07 探针 16 页断言 |
| Boss Rush 解锁条件文案/状态统一 | **待主线接线** | audit P1-4；方案 A 改文案不改行为（推荐，保留 P20-07 探针关键词），方案 B 真锁定并更新探针 |
| 每日目标纯 grind 重做 | **待主线接线** | audit P2-3 |
| 第一小时钩子（目标池/结算 3 目标/记录页/主菜单下一步） | **待主线接线** | audit §4.2 精确 diff；需更新 `tools/regress/run.py:2383-2414` 对主菜单“下一步含 Lv1”的旧断言 |
| P21-14 基线 320×568 升级重抽出屏、暂停×冲刺重叠 | **待主线前端（P21-14 线）** | 仅记录于 P21-quality-audit，不在 P21-10 重复计件/重复修 |

## 4. 未做到/如实说明

1. **未重跑 648**：卡池/权重/进化表本轮未改，选取率证据由仓库既有 P20-13 648 原始结果重算并标明来源/Git SHA；待主线接线卡池减法后必须重跑 648 验证四窗口与流派差。
2. **第一小时钩子/减法卡池代码未在分支落地**：遵循写入口约定“涉及卡池、权重、进化表、升级流程只出精确方案”；因此验收 #4/#5 为“方案+diff 已出、待主线接线”，不是已上线状态。
3. **`regress --quick` 521/0 而非完整 650**：完整档含 20 局混合模式 + Monkey，本分支只跑 quick（含存档/旧档/切后台）；基线与完整档需主线合流后跑。
4. **未做 5 人盲测**：本轮 P21-14 明确“P0/P1 未清不做 5 人盲测”；基线 P1 未清零，不做。
5. **`build-gate` 为 `--skip-sim`**：本环境无 `douyinide`，重编译/console 扫描如实 SKIPPED，未伪造模拟器 PASS。

## 5. 推送记录

- 首推：`git push origin deliver/P21-10`（非 force；未推 main / p20/integration；临时 GIT_ASKPASS，已删除，token 未落盘/未进 remote URL/commit/报告）。
- 首推后 `git ls-remote origin refs/heads/deliver/P21-10`：`57203d0413c3aab32e9aab6a67b016b01595759c refs/heads/deliver/P21-10`（证据 `docs/review/p21/10/ls-remote.txt`）。
- 本条推送记录/证据补录为后续 docs-only 提交；远端最终头以 `git ls-remote origin refs/heads/deliver/P21-10` 为准。
