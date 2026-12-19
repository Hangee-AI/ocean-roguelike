# P21-14 全屏质量走查矩阵（基线：p20-rc2 @ 5747608）

> 状态：**基线已跑**（2026-12-19，`deliver/P21-14` 从 `p20-rc2` 拉出，未改 `js/**`/`assets/**`/`tools/**`）。  
> 等 P21 可玩包出来后再按同一矩阵正式扫；本矩阵的记录直接回填到 `docs/handoff/P21-quality-audit.md`。
> 视口：320×568 / 390×844 / 1280×720；工具：`docs/review/p21/14/tools/probe_p21_14.py`（只读浏览器探针，真实点击 + 状态构造）。

## 1. 全流程屏幕清单与基线结果

图例：PASS=本屏检查全过；FAIL=有 P1/P2 问题（见 `P21-quality-audit.md`）；BLOCKED=环境/版本未到。

| # | 屏幕/动作 | 检查点 | 320×568 | 390×844 | 1280×720 | 基线证据 |
|---|---|---|---|---|---|---|
| 01 | 启动 → 主菜单 | 首屏非白屏；按钮/模式牌/入口卡/下一步条在屏内、热区 ≥44、无互压、elementFromPoint 命中主 canvas | PASS | PASS | PASS | `screens/*_00_boot.png` `*_01_menu.png`；probe checks |
| 02 | 主菜单 → 船型查看（5 船 × 3 阶） | 点船型牌打开；名称/三阶卡/上一/下一/设为在用热区 ≥44；关闭可返回；切换在用生效 | PASS* | PASS* | PASS* | `*_02_shipviewer.png`；*P1-03 重开不持久（全视口） |
| 03 | 主菜单 → 图鉴（16 页签） | 点图鉴打开；16 页签可渲染；页签/关闭/动作热区 ≥44；无越界/重叠；关闭可返回 | PASS | PASS | PASS | `*_03_codex_tab0/3/8/9/11/15.png` |
| 04 | 主菜单 → 设置 | 点设置打开；行热区 ≥44（有效）；无越界/重叠；关闭可返回 | PASS | PASS | PASS | `*_04_settings.png` |
| 05 | 主菜单 → 海图 + 剧情卡 | 点海图进 scene=world；自动弹剧情卡；按钮热区 ≥44；点按钮关闭落档 | PASS | PASS | PASS | `*_05_world_story.png` |
| 06 | 海图主界面 | 5 张航路卡；返回/页签/航路/启航/潮汐热区 ≥44；无互压/越界 | PASS | PASS | PASS | `*_06_worldmap.png` |
| 07 | 海图选区域 → 启航 + 启航剧情卡 | 选珊瑚礁湖出现启航；首次启航剧情卡按钮可点；航线动画→开局 | PASS | PASS | PASS | `*_07_world_launch_story.png`（有引子时） |
| 08 | 选船 + 进入一局（局内 HUD） | 世界启航进入 lagoon；在用船型=撞角船；暂停/动作区/道具槽在屏内、热区 ≥44、互不遮挡 | **FAIL**（pause×dash 重叠） | PASS | PASS | `*_08_game_start.png`；P1-01 |
| 09 | 暂停 / 继续 | 暂停面板两按钮热区 ≥44；点继续恢复游戏 | PASS | PASS | PASS | `*_09_pause.png` |
| 10 | 契约卡（局内 0:35 重潮） | 打开契约卡；接受/拒绝热区 ≥44；点拒绝关闭且不扣东西 | PASS | PASS | PASS | `*_10_contract.png` |
| 11 | 升级三选 | 3 卡 + 重抽在屏内、热区 ≥44、不越界/不重叠；点卡可选中 | **FAIL**（reroll y=574 出屏） | PASS | PASS | `*_11_levelup.png`；P1-02 |
| 12 | 首次进化（连环炮阵） | 进化演出/形态生效、不阻塞 | PASS | PASS | PASS | `*_12_evolve.png` |
| 13 | 船体成长（局内 1→3 阶） | level 9 触发 3 阶，横幅/外观阶生效 | PASS | PASS | PASS | `*_13_hull_growth.png` |
| 14 | Boss（上涌/预警/血条） | Boss 激活、血条存在；血条与暂停不互压 | PASS | PASS | PASS | `*_14_boss.png`；P19-08 基线见 §3 |
| 15 | 结算 | 结算打开；有 `nextStep`（首局/世界局已解锁/下一步）；按钮有效热区 ≥44、不重叠 | PASS | PASS | PASS | `*_15_result.png` |
| 16 | 重试（再来一局） | 点重开进入新局、result 关闭、时间归零 | PASS | PASS | PASS | `*_16_restart.png` |
| 17 | 模式面板 | 模式牌打开；行/关闭热区 ≥44；无越界/重叠 | PASS | PASS | PASS | `*_17_modes.png` |
| 18 | Boss Rush（海王试炼） | 模式面板点海王试炼直接开局；`_b1.id=boss_rush`；HUD/横幅可渲染 | PASS | PASS | PASS | `*_18_bossrush.png` |
| 19 | 返回/回船坞 | 暂停继续、图鉴/设置/船型/剧情卡关闭、结算「再来一局/回船坞」可返回 | PASS | PASS | PASS | probe checks |

> `*` 船型查看本身交互通过，但“设为在用”重开不保持是跨屏问题 P1-03（3 视口均 FAIL）。

## 2. 基线探针统计（p20-rc2）

- 探针原始结果：`docs/review/p21/14/baseline/evidence/probe-baseline.json`
- 检查项：320×568 **76/80**，390×844 **79/80**，1280×720 **79/80**（共 234/240）
- console/page 错误：三视口均 **0**；请求失败：**0**；图片资源 153 个全部 ready（`notReady=0`）
- 占位/开发文字扫描（`TODO/FIXME/placeholder/占位/未实现/敬请/开发中/测试版/undefined/NaN/[object ]/null/待补/待接入/coming soon`，逐屏 `fillText` 采集）：**0 命中**
- 缺字：`npm run check:fonts` → **0 缺字**（全字符表 + 标题硬样本）；UI 文案 `check:text` 33/0
- 安全区模拟（top=47/bottom=34）：主菜单按钮无越界（修正了探针早期坐标误判：菜单坐标是安全区局部坐标）
- 包体：主包 218 文件 / 3.90 MB（≤4.00 MB）；分包 92 文件 / 1.35 MB；`check:pack` PASS
- 性能基线（同机 SwiftShader，960×540，scan11 满武器+Boss+风暴，60 帧预热+60 帧采样）：
  - high：FPS **2.32**，avg **431.58ms**，p95 457.4ms，纹理 16.95MB / JS 堆 12.5MB
  - low：FPS **5.43**，avg **184.09ms**，p95 214.1ms，纹理 13.37MB / JS 堆 11.6MB
  - 原始值：`docs/review/p21/14/baseline/evidence/perf-baseline.json`；P20-13 定稿基线（960×540 high 2.273 fps / low 5.309 fps）同量级，正式扫需同机复跑并对比保持率 ≥95%。
- 稳定性基线（quick）：`regress --quick` **521/0**（含旧档/存档/切后台/断网入口）；5 局连续烟测 5/5；完整 650 项基线未跑完，见 §4。

## 3. HUD 重叠专项（`tools/p19_08_overlap.py`，基线 p20-rc2）

| 视口 | overlap | 明细 | 结果 |
|---|---:|---|---|
| 320×568 | **3** | `boss_warning×joystick` ×3 | **FAIL**（P1-04） |
| 390×844 | 0 | — | PASS |
| 1280×720 | 0 | — | PASS |

原始：`docs/review/p21/14/baseline/evidence/overlap/overlap-summary.json`；320 截图 `overlap/`。

## 4. 稳定性 / 恢复 / 旧存档基线

| 项 | 命令/工具 | 基线结果 | 证据 |
|---|---|---|---|
| 存档/旧档迁移/损坏档/双开/结算页被杀恢复 | `regress --quick` | PASS 521/0 | `evidence/regress-quick.txt` |
| 连续 5 局（每局 15s 模拟+渲染、暂停/后台回调、career 累加） | `stability_p21_14.py` | **PASS 5/5**，errors 0，career runs 1→5 | `evidence/stability-5runs.json` |
| 连续 20 局 + Monkey 660 点击 + 连续 10 局不重启 | `regress` 完整档 | **未跑完**（环境时间内停在 `[4]` 第 2 局，已中止；不冒充 PASS，正式扫重跑） | — |
| 切后台/回前台、运行中横竖屏、低画质长跑、断网联机入口 | `regress --quick` 环境组 | PASS（521 项内） | `evidence/regress-quick.txt` |
| 旧存档（0.2.0/0.3.0/0.4.0） | 既有 `P20-12` 基线（`probe_oldsaves.py`）在当前 rc2 上不重造；本轮以 regress 存档用例 + 后续正式扫复跑 | PASS（P20-12 基线）；正式扫待 P21 包 | P20-12 report §1.3 |

## 5. 问题模板（回填用）

见 `docs/review/p21/14/issue-template.md`；问题清单回填到 `docs/handoff/P21-quality-audit.md`，按 P0/P1/P2 分节，每条 owner/修复状态/证据/复现≤6 步。

## 6. 正式扫（等 P21 可玩包）

```bash
git fetch origin --tags
git switch deliver/P21-14   # 或从最新 P21 集成分支拉 worktree
python3 docs/review/p21/14/tools/probe_p21_14.py --out docs/review/p21/14/after
python3 tools/p19_08_overlap.py --viewports 320x568,390x844,1280x720 --out-dir docs/review/p21/14/after/evidence/overlap
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
node server/package-check.mjs
python3 tools/regress/run.py
```

## 7. 探针入口说明

- 脚本：`docs/review/p21/14/tools/probe_p21_14.py`（只读，不修改游戏状态落库；`window.__game` 仅做只读/构造测试状态与截图）。
- 输出：默认 `docs/review/p21/14/baseline/evidence/probe-baseline.json` 与 `screens/{tag}_{序号}_{屏名}.png`。
- 三视口：`VIEWS = [(320,568),(390,844),(1280,720)]`。
- 检查：触控有效热区 ≥44、视口内、DOM 遮挡（elementFromPoint）、两两重叠、安全区、占位文案扫描、console/pageerror、requestfailed、图片 ready、关闭/返回。
- 说明：`probe_p21_14.py` 的 `refs` 以当前 p20-rc2 DOM/游戏钩子为基准；如果 P21 主线改字段名，探针只更新读取钩子，不改变检查口径。
