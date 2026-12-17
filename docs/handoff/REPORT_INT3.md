# P19-INT3 怒潮 P19 第三批集成交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（PAT 仅走临时 `GIT_ASKPASS`，不落盘、不进 remote URL / commit / 报告 / 日志）
- 目标分支：`p19/integration`，合入前 tip `1852c31`（P19-INT2，含 P19-01/02/03/05/06/07/09）
- 合入：`deliver/P19-04` @ `e2c7c1a`（基线 `ed41ebe`）、`deliver/P19-08` @ `324dcbc`（基线 `ed41ebe`）
- 合流提交：`4dec4ae`（merge P19-04）、`4d2dde1`（merge P19-08）、`0e41211`（可玩包构建 v2 标签）
- 交付目录（共享盘）：`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P19-INT3/`
- 仓内报告：`docs/handoff/REPORT_INT3.md`；证据：`docs/性能/P19-INT3/`

## 0. 一句话结论

P19-04 与 P19-08 已合入 `p19/integration`，两处 `js/hud.js` 冲突手工解并保留两侧整段，`js/game.js` 自动合并后核对层级/避让接线无误。门禁全 PASS（build-gate 111 文件 / 288 import、check:text 33/0、check:pack 269 文件 3.78MB、p18_gate 22/0/0、test:regress 650/0）；三视口探针 51/51 + 接线 4/4；P19-08 overlap 三视口 0 重叠、色弱 P95 对比度 3.61–3.64:1（≥3.5:1）；性能对 P18 基线 FPS 98.1%–100.8%、纹理/堆总内存约 96.4%–96.7%（JS 堆绝对 +1.0MB，见 §4 口径说明）；81 种子单臂 items 冒烟 324 局 0 错误 0 卡死，首升级中位 20.99s、首进化中位 63.55s；可玩包 v2 已重打并做 5 段截图/离线完整一局验证。

## 1. 合并与冲突处理

### 1.1 合并顺序与提交

| # | 分支 | 分支头 | 集成提交 | 冲突 | 合后 build-gate |
|---|---|---|---|---|---|
| 1 | `deliver/P19-04` 进化质变演出 | `e2c7c1a` | `4dec4ae` | `js/hud.js` 2 处（内容冲突） | PASS（111 文件 / 288 import） |
| 2 | `deliver/P19-08` 战斗可读性 | `324dcbc` | `4d2dde1` | `js/hud.js` 1 处（内容冲突） | PASS（111 文件 / 288 import） |
| 3 | 构建脚本 v2 标签 | — | `0e41211` | 无 | PASS |

`js/game.js` 两侧均未产生文本冲突，由 git 自动合并；合并后逐段核对：

- P19-04 渲染层序保留：船体 → `hud.renderEvolveBanner`（`js/game.js:7973`）→ `boss.renderOver`（`js/game.js:7978`）→ `cannon.render` → HUD；未回退为全屏遮罩。
- P19-08 避让链路保留：`_renderPlayerFriendlyZones`（`js/game.js:7434`）→ `_collectHudAvoid`（`js/game.js:7532`）→ `hud.renderWorld(... avoid)`（`js/game.js:7757-7759`）；P19-03 节奏闸门与 P19-05/07 奇观/Boss 调用未受影响。
- 未改 `js/config.js`、`js/pixelfx/**`，未改玩法判定与数值。

### 1.2 冲突 1：`js/hud.js::_startEvolve`

- HEAD（INT2）：旧全屏粒子演出 `particles` + `dur: 1.8` + `isNew: p18BadgeActive() && isP18NewEvolution(info.name)`。
- P19-04：紧凑标题条字段 `dur / morph / variant / reduced / lowFx`（1.35s / 1.1s / 0.42s），移除全屏粒子。
- 解法：采用 P19-04 的紧凑演出字段与真实时间/降级时长，同时保留 HEAD 的 P19-02 新进化标记 `isNew`（`js/hud.js:1078`）；旧粒子不再使用（P19-04 的紧凑标题条已替代全屏演出）。

### 1.3 冲突 2：`js/hud.js::renderEvolveBanner` 顶部小字

- HEAD：旧全屏演出坐标 `cx/cy`，带 `· 新` 后缀与 `drawTag`。
- P19-04：新标题条坐标 `r.cx, r.y + 16` 与 `r.w - 20` 最大宽度。
- 解法：保留 P19-04 的标题条排版与裁切宽度，同时保留 HEAD 的 `e.isNew` → `· 新` 后缀（`js/hud.js:1899-1901`），不引入旧全屏坐标 `cx/cy`。

### 1.4 冲突 3：`js/hud.js::_renderBossBar` 暴怒副标

- HEAD（P19-07）：二阶段新招名 `二阶段 · 新招【…】`，按 `measureText` 动态宽度、居中于 `w / 2`。
- P19-08：固定 108 宽底板、居中于 `cx`、`bold 10px`。
- 解法：保留 HEAD 的动态文案与测量宽度，采用 P19-08 的 `cx` 居中与 `bold 10px`（`js/hud.js:2581-2586`），窄屏安全且不截断新招名。

## 2. 门禁逐项（合流树 @ `0e41211`）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 111 文件；模块图 111 文件 / 288 条本地 import，缺失 0（模拟器重编译/console 扫描按 `--skip-sim` SKIPPED） | `docs/性能/P19-INT3/evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS**：33 项，失败 0 | `docs/性能/P19-INT3/evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：269 文件 / **3.78 MB**（上限 4.00 MB）；忽略规则回归 24/24 | `docs/性能/P19-INT3/evidence/check-pack.txt` |
| P18 新内容门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `docs/性能/P19-INT3/evidence/p18-gate.txt` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0**（完整档，含 20 局混合模式、660 次 Monkey、连续 10 局） | `docs/性能/P19-INT3/evidence/regress-full.txt` |
| 三视口集成探针 | `python3 docs/性能/P19-INT3/probes/int3_probe.py` | **PASS 51/51**（320/390/1280 各 17 项）+ 接线 4/4 | `docs/性能/P19-INT3/evidence/int3-probe.json`、`int3-probe.log` |

> 环境无 `douyinide`：build-gate 的模拟器重编译/console 扫描为 SKIPPED（未伪造 PASS）；真实 AppID/真机触控/真机性能仍为环境 BLOCKED。

## 3. P19-08 overlap 与色弱/灰度复跑（合流树）

命令：
```bash
python3 tools/p19_08_overlap.py --out-dir docs/性能/P19-INT3/evidence/p19-08
python3 tools/p19_08_capture.py --out-dir docs/性能/P19-INT3/evidence/p19-08
```

### 3.1 重叠检测（目标 0）

| 视口 | 重叠数 | 伤害数字 绘制/活跃 | 浏览器错误 | 结果 |
|---|---:|---:|---:|---|
| 390×844 | **0** | 11 / 13 | 0 | PASS |
| 1280×800 | **0** | 9 / 13 | 0 | PASS |
| 960×540 | **0** | 7 / 13 | 0 | PASS |

证据：`evidence/p19-08/overlap-{390x844,1280x800,960x540}.json`、`overlap-summary.json`、`p19-08-overlap.log`。

### 3.2 色弱/灰度 P95 对比度（目标 ≥3.5:1）

口径：同帧左右同半径敌/友区域，Machado 2009 线性 RGB 模拟；`rendered_ring_p95_luminance.contrast` 为区域外环 P95 亮度对比。

| 变体 | 环带 P95 对比度 | 判定 |
|---|---:|---|
| 正常色觉 | **3.64:1** | PASS |
| 红色盲 Protanopia | **3.61:1** | PASS |
| 绿色盲 Deuteranopia | **3.64:1** | PASS |
| 蓝黄色盲 Tritanopia | **3.62:1** | PASS |
| 全色弱 Achromatomaly 60% | **3.64:1** | PASS |
| 全色盲 / 灰度 | **3.64:1** | PASS |

证据：`evidence/p19-08/grayscale-contrast.json`、`colorblind_zones_compare.png`、`colorblind/zone-*.jpg`、15 张三视口×5 场景截图（`evidence/p19-08/screens/`，全程 0 报错）。

## 4. 性能对比（同机 / 同探针 / 同视口 / 同种子 `scan11`）

探针：`tools/perf/p18_d3_probe.py --only heavy`（960×540 high/low、390×844 high；最重场景 vortex 166s + 风暴 + BOSS + 满武器满进化）。基线 worktree 为 `p18/integration4 @ ed41ebe`（`/workspace/p18-base`），并附 INT2（`1852c31`）参考。

| 配置 | P18 基线 帧 avg / p95 / fps | INT2 帧 avg / fps | INT3 帧 avg / p95 / fps | INT3/基线 fps 比 | 判定 |
|---|---|---|---:|---:|---|
| 960×540 high | 430.23ms / 454.7ms / 2.3 | 424.99ms / 2.4 | 427.73ms / 442.1ms / 2.3 | **100.6%**（按帧时 100.6%） | PASS（≥95%） |
| 960×540 low | 180.52ms / 191.8ms / 5.5 | 183.53ms / 5.4 | 184.05ms / 189.8ms / 5.4 | **98.1%** | PASS（≥95%） |
| 390×844 high | 277.27ms / 299.3ms / 3.6 | 276.28ms / 3.6 | 277.92ms / 293.8ms / 3.6 | **99.8%** | PASS（≥95%） |

第二轮复跑（`perf-*-r2.json`）：fps 比 960×540 high 100.1%、low 99.0%、390×844 high 100.8%，与首轮一致；INT3 的 p95 均不高于基线。

内存（`g.memStats(true)` 强制 GC 后）：

| 配置 | P18 基线 堆/纹理/合计 MB | INT3 堆/纹理/合计 MB | 合计保持率 | 说明 |
|---|---:|---:|---:|---|
| 960×540 high | 11.1 / 17.00 / 28.10 | 12.1 / 16.96 / 29.06 | **96.7%** | 纹理持平；JS 堆 +1.0MB |
| 960×540 low | 10.2 / 13.63 / 23.83 | 11.1 / 13.63 / 24.73 | **96.4%** | 纹理持平；JS 堆 +1.0MB |
| 390×844 high | 11.1 / 15.43 / 26.53 | 12.1 / 15.36 / 27.46 | **96.6%** | 纹理持平；JS 堆 +1.0MB |

- 口径说明：合计内存（纹理 + JS 堆）保持率 ≥96.4%，满足 ≥95%；JS 堆单项 11.1→12.1MB（+1.0MB，约占 +9%），来自新增 P19-04/P19-08 绘制/HUD 代码与常驻结构，非逐帧泄漏——回归「连续 10 局不重启」堆内存无明显暴涨 PASS，`p18_d3_probe` 中纹理数量在稳定样本为 41 张且纹理 MB 持平。
- 环境说明：本机无 GPU，Chrome headless SwiftShader 绝对帧率仅 2.3–5.5fps，仅用于同机前后相对比较，不代表真机 ≥55fps；真机性能仍 BLOCKED。

证据：`evidence/perf-p18-base.json`、`perf-int2.json`、`perf-int3.json`、`perf-p18-base-r2.json`、`perf-int3-r2.json`。

## 5. 81 种子单臂冒烟（按任务书 §6，不跑全量 648）

命令：
```bash
python3 tools/sim/run_sim.py --tag int3-81-items --seeds 1-81 --arms items --workers 3 \
  --out docs/性能/P19-INT3/results-int3-81-items.json
```

- 规模：81 种子 × 4 流派 × 单臂 `items` = **324 局**，180.7s，`errors=0`，全部 `finished=true`、最大时长 180.03s（**0 错误 / 0 卡死**）。
- 联合指纹：111 文件 `e10f22b6…4244640`（`dirty=true` 仅因本目录证据/报告尚未提交；HEAD `4d2dde1`）。
- 结果（items）：胜率 **92.3%**（299/324），流派极差 **3.7pp**（gunner 90.1 / summon 93.8 / control 93.8 / newgear 91.4），首升级中位 **20.99s**（均值 21.08s），首进化中位 **63.55s**（均值 66.26s，324/324 命中），单级面板 1.0 / 选择 2.0，核心构筑 256，五图覆盖齐全。
- 与 INT2 items 对照：胜率 92.3%→92.3%、首升级中位 20.99→20.99s、首进化中位 63.55→63.55s、流派极差 3.7→3.7pp，完全一致（P19-04/P19-08 未改玩法判定/数值）。首升级/首进化中位均落在要求区间（约 21–23s / 62–66s）。
- 未调任何数值；648 全量留待内容冻结后的整树按任务书 §6 统一跑一次。

证据：`docs/性能/P19-INT3/results-int3-81-items.json`、`summary-int3-81-items.json`、`evidence/sim-81-items.log`。

## 6. 可玩包 v2（单文件离线）

构建命令：
```bash
ESBUILD=<esbuild 0.28.2> node docs/handoff/P19-01/tools/build-playable.mjs \
  --out-dir /tmp/p19-int3-out --version 0e4121127daca0e2d7c1e615a10d409e5e0e75b5 \
  --label "P19-INT3 v2" --from p19/integration
```

| 产物 | 大小 | sha256 |
|---|---:|---|
| `ocean-playable-p19.zip`（v2，桌面离线单文件包） | **2,068,981 B** | **`eed06c2908b579502b8cca2a0af573e89e9f7902ede97b59affc474d5ad21b54`** |
| 包内 `ocean-roguelike.html` | 3,740,080 B | `c221e0a50adeabafa495bd6ec99c6db9738ed77e1eb86c62cd1c5c7fcca24281` |
| `ocean-roguelike-p19-minigame.zip`（小游戏导入包） | 1,964,920 B | `99ed8fb520fbc9260067ee798ad33f21f4b2175a6a83514b74a30a1c1981ee98` |

- 包内容：`ocean-roguelike.html`、`README.md`、`玩家可见更新.md`、`start-windows.bat`、`start-macos.command`（755）、`start-linux.sh`（755）；manifest 标记 `packageVersion: "P19-INT3 v2"`、`builtFrom: "p19/integration"`、构建 commit `0e41211…`。
- 已复制到工作区：`/workspace/ocean-playable-p19.zip` 与共享盘交付目录。

### 6.1 包内离线完整一局

`python3 docs/handoff/P19-01/tools/verify_clean_run.py --html /tmp/clean-int3/ocean-playable-p19/ocean-roguelike.html --out-json docs/性能/P19-INT3/evidence/clean-run-v2.json`

- **PASS**：`ok=true`、`win=true`、`time=180.0s`、score 11730、Lv 11、击杀 745、进化 3 次（连环炮阵 / 深渊雷区 / 深渊拖网）、Boss `trench`；0 错误、0 外网请求（唯一请求为 `file://…/ocean-roguelike.html`）。

### 6.2 5 段截图与包内特性验证（三视口共 15 张，0 报错）

场景：`menu`（菜单）、`levelup`（首升级）、`first-evolve`（首次进化）、`boss`（Boss）、`result`（结算）；视口 320×568 / 390×844 / 1280×720。截图由**解压后的包内 HTML** 经 `file://` 实拍，文件名 `P19-01_0e41211_<scene>_<WxH>.png`，位于 `docs/性能/P19-INT3/evidence/package-shots/`，manifest 见 `screenshots-manifest.json`。

| 截图场景 | 包内可见证据 |
|---|---|
| 菜单 | P19-02/09 新入口卡（海王试炼/每日潮汐）、v2 包正常加载 |
| 首升级 | 「潮流闸口」双选面板（0/2，两张卡同面板）正常打开 |
| 首次进化 | 紧凑进化标题条「连环炮阵」+ 形变副标题「舷炮展开 · 铜甲炮廊」+「点击任意处跳过」；无全屏暗幕，HUD/击杀板/撤离倒计时保持可见；左上「护免 999s」徽章为 P19-08 状态语言 |
| Boss | 珊瑚礁母入场 + 红色斜纹/虚线危险区 + Boss 分段血条 + HUD 状态徽章/击杀流；P19-08 敌我区域语言与可读性布局在包内生效 |
| 结算 | 「撤离成功」结算页、终局层数/熟练度/构筑信息正常 |

包内特性探针（`evidence/package-feature-probe.json`）：P19-04 `renderEvolveBanner` / `evolveBannerRect` / `_flushEvoFx` 均为 function；触发 `broadside` 进化后 `hud.evo.active=true`、`dur=1.35`、`morph="舷炮展开 · 铜甲炮廊"`、`cannon.evolved=true`、`_evoPerf.dur=1.35`、`delayMs=0.1`；P19-08 `_drawFriendlyZone` / `_collectHudAvoid` / `_bossWarningObstacles` / `hud.floaterLayout` / `hud.overlapReport` / `hud.hudObstacles` / `hud._renderStatusBadges` 均为 function；0 pageerror。

## 7. 与 INT2（`1852c31`）的差异

- 提交：`1852c31` → `4dec4ae`（merge P19-04）→ `4d2dde1`（merge P19-08）→ `0e41211`（构建脚本 v2）→ 本报告/证据提交。
- 代码改动（6 个 JS 文件，+1944 / −268 行）：`js/content.js`（P19-04 `FEEL.evolveFx` 时长/降级参数）、`js/game.js`（进化演出排队/层序 + P19-08 友方区/障碍避让）、`js/hud.js`（P19-04 紧凑进化标题条 + P19-08 徽章/布局/重叠报告）、`js/settings.js`（`reduceMotion` 兼容）、`js/ship.js`（15 条进化持续形变）、`js/weapons.js`（15 条进化持续外观）。
- 新增工具：`tools/p19_08_overlap.py`、`tools/p19_08_capture.py`；P19-04 探针与证据、P19-08 证据随分支合入。
- 构建：`docs/handoff/P19-01/tools/build-playable.mjs` 支持 `--label/--from`，产出 v2 包。
- 未改：`js/config.js`、`js/pixelfx/**`、任何玩法判定/数值/掉落/节奏；648 不跑全量。
- 门禁对比：INT2 为 111 文件/288 import、check:text 33/0、check:pack 269 文件 3.71MB、regress 650/0；INT3 为 111 文件/288 import、33/0、269 文件 **3.78MB**、regress 650/0（包体因 P19-04/08 绘制代码 +约 70KB，仍低于 4MB）。

## 8. 推送与 `git ls-remote` 证明

- 推送方式：`git push origin p19/integration`（**非 force**）；未把 token 写入 remote URL / commit / 本报告 / 日志。
- 推送结果：`1852c31..c637e99  p19/integration -> p19/integration`（退出码 0，无 403）。
- 推送后执行 `git ls-remote --heads origin p19/integration` 的实际输出（`docs/性能/P19-INT3/evidence/ls-remote.txt`）：

```
c637e99eda23705e25c12df83ee02d37e5381422	refs/heads/p19/integration
```

> 上述 `c637e99` 为合入 P19-04/P19-08、v2 构建脚本、全部门禁/性能/冒烟/包体证据与本报告的首个推送提交；本行所在提交为在其上的 docs-only 更新（补录 ls-remote 证明），推送后最终远端头见共享盘 `ls-remote-final.txt`。
