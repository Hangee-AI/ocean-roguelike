# P19-INT4 怒潮 P19 内容冻结集成交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（PAT 仅走临时 `GIT_ASKPASS`，未落盘、未进 remote URL / commit / 报告 / 日志）
- 目标分支：`p19/integration`，合入前 tip `aa9e8eb`（P19-INT3）
- 合入：`deliver/P19-10` @ `0896de6`（基线 `1852c31`）
- 合流提交：`2e6e19a`（`merge: P19-10 删减与统一 into p19/integration`，非 force）
- 代码/仿真联合指纹（648）：`d9b64ae8ea984a9f3025d4b4e10e008e89d8365e698a47f9c963d97e1b8bc3f9`（111 文件，`dirty=false`，HEAD `2e6e19a`）
- 仓内报告：`docs/handoff/REPORT_INT4.md`；证据：`docs/性能/P19-INT4/`
- 共享盘交付目录：`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P19-INT4/`

## 0. 一句话结论

P19-10 已合入 `p19/integration`，仅 `js/hud.js` 1 处内容冲突（进化形变副标题表 vs 构筑条注释），已手工解并去掉 5 条退役进化。全部门禁 PASS（build-gate 111 文件 / 288 import、check:text 33/0、check:pack 269 文件 **3.77MB**、单一数据源 95/95、p18_gate 22/0/0、test:regress 完整档 **650/0**、P19-10 三视口探针 44/44、P19 扩展探针 36/36、退役残留探针 14/14）。**唯一一次 648 四窗口：items 92.0%（PASS，89–93）、noitems 75.3%（FAIL，高于上界 63% 共 12.3pp）、依赖差 16.7pp（PASS ≤30）、流派极差 7.4 / 12.3pp（PASS ≤15）、错误 0**。按任务约定**未调任何数值**；因存在窗口未过，**未创建、未推送 tag `p19-rc1`**，仅推送 `p19/integration` 分支并报告。可玩包 v3 已重打并完成离线完整一局与 5 段×三视口截图。

## 1. 合并与冲突处理

### 1.1 合并结果

- `git merge --no-ff origin/deliver/P19-10` → `2e6e19a`；未 force、未重写历史。
- 自动合并：`js/game.js`、`js/hud.js`（随后 1 处冲突）、`js/ship.js`、`js/weapons.js` 及 P19-10 其余 17 个源文件与工具/文档。
- 合入改动（相对 `aa9e8eb`，非 docs）：21 个文件，+380 / −457 行；新增 `tools/check_single_source.mjs`。

### 1.2 唯一冲突：`js/hud.js` 进化形变表

- 冲突位置：`js/hud.js` 原 L224–252。
- HEAD（INT3，含 P19-04）：新增 `EVO_MORPH` / `EVO_MORPH_BRANCH`，包含 15 条（含已退役的深渊诱灯、鲸群、破城冲角；ballista/whalesong 基态入口为鲸骨巨弩/深渊鲸歌）。
- P19-10：删除 5 条退役进化，`EVO_INFO` 中 `ballista` 改为 `猎首重弩`、`whalesong` 改为 `引潮鲸歌`，并移除 `EVO_BRANCH_INFO` 的这两项；同时把构筑条注释改为「15 武器 + 11 被动」。
- 解法：保留 P19-04 的 `EVO_MORPH` / `EVO_MORPH_BRANCH` 结构；删除 `lantern` / `dolphin` / `charge` 三个已退役键；`ballista` / `whalesong` 的形变副标题改为在用分支形态（`独矢重弩 · 猎首钉身` / `双角聚潮 · 内吸声环`）；采用 P19-10 的构筑条注释（15 武器 + 11 被动）。
- 合并后核对：`js/game.js` 中 P19-10 的 `_evoPathList()` 单一来源、`ITEM_POOL` 去 `sonar`、初始武器去 `draught`、退役进化卡池移除均生效；P19-04 紧凑进化标题条（1.35s/1.1s/0.42s）与 P19-08 避让/徽章链路保留。未改玩法判定与数值。

### 1.3 `tools/p18_gate.py` 口径修改审查结论（任务要求明确结论）

P19-10 把两处检查从「活跃数量」改为「活跃 + 退役档案」合计：

1. `test_weapons_and_evolutions`：`evo_total = EVOLUTIONS.length + RETIRED_EVOLUTIONS.length`，要求 `武器 ≥15 && evo_total ≥18`；活跃矩阵仍逐条对 `EVOLUTIONS` 生成进化卡并验证生效。
2. `test_b4_content`：`PASSIVE_ORDER + RETIRED_PASSIVE_ORDER ≥12`、`buildFocus.passives + RETIRED_PASSIVE_ORDER ≥12`、`ITEM_ORDER + RETIRED_ITEM_ORDER ≥16`。

实测合流树：武器 15；活跃进化 **13** + 退役档案 9 = **22**（≥18）；活跃矩阵 **13/13** 通过；分支结构检测 1 把（水雷·迎潮猎雷）通过；被动 11+1=12、道具 15+1=16。

**结论：该口径存在有限的回归漏检面，但不会掩盖本次合并的真实退化；建议后续收紧。**

- **明确漏检面（进化计数）**：活跃 13 + 退役 9 = 22 对门槛 18 有 **4 条冗余**。若未来某次改动误删 1–4 条**活跃**进化，`EVOLUTIONS` 仍非空且矩阵只遍历现存条目，数量检查仍会 PASS；矩阵不会发现「应有但消失」的进化。`RETIRED_EVOLUTIONS` 条目只参与计数，不校验字段完备性、重名、是否与活跃表重叠，也不校验 weapon/passive 有效性。检查文案也从「18 进化」变为「18 进化去向」。
- **被动/道具计数无冗余**：11+1=12、15+1=16 恰好压线，任何活跃项被删都会低于门槛而 FAIL；但若把活跃项移到 `RETIRED_*` 同样可掩盖，属同类口径风险（当前退役表仅 draught/sonar 两项，与单一数据源检查一致）。
- **本次未漏检的佐证**：矩阵 13/13 全过；`check_single_source` 全过（活跃表无退役项、卡池无退役残留、菜单无第二份表）；`probe_p19_10` 44/44 与退役残留探针 14/14（450 次卡池抽样 1350 张卡无退役内容；旧档含 5 条退役进化可开局、不计入活跃进度）。
- **建议最小收紧（未在本轮私改，交 lead/P19-11）**：在 `p18_gate.py` 增加活跃底线断言（如 `EVOLUTIONS.length >= 13` 或按武器覆盖/必含名单校验），并校验 `RETIRED_EVOLUTIONS` 与活跃表无重叠、名称唯一、每条含 `name/from/lore`；`check_single_source.mjs` 已覆盖大部分活跃表一致性，可同步补退役表字段校验。

## 2. 门禁逐项（合流树 @ `2e6e19a`）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 111 文件；模块图 111 文件 / 288 条本地 import，缺失 0（模拟器重编译/console 扫描按 `--skip-sim` SKIPPED） | `docs/性能/P19-INT4/evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS**：33 项，失败 0 | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：269 文件 / **3.77 MB**（上限 4.00 MB）；忽略规则回归 24/24 | `evidence/check-pack.txt` |
| 单一数据源 | `node tools/check_single_source.mjs` | **PASS**：95/95 项（活跃/退役表、被动规则、菜单无第二份表、卡池无退役残留、提示≤3、单模态） | `evidence/check-single-source.txt` |
| P18 新内容门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0**（武器 15 / 进化去向 22 = 在用 13 + 退役 9；矩阵 13/13；分支 1；B4 被动 11 / 道具 15） | `evidence/p18-gate.txt`、`p18-gate.json` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0**（完整档：含 20 局混合模式、660 点击 Monkey、连续 10 局） | `evidence/regress-full.txt` |
| P19-10 三视口探针 | `python3 docs/handoff/P19-10/tools/probe_p19_10.py` | **PASS 44/44**（320/390/1280 各 14 项 + 旧档兼容 2 项；含 1 次点击开局、单模态、提示、声呐合并、旧档含退役内容） | `evidence/p19-10-probe.json` |
| P19 扩展探针 | `python3 docs/性能/P19-INT2/probes/p19_ext_probe.py` | **PASS 36/36**（P19-02/09 入口未回归） | `evidence/p19-ext-probe.txt` |
| 退役残留探针 | `python3 /tmp/.../verify_int4_retired.py`（临时脚本，未入包） | **PASS 14/14**（详见 §2.1） | `evidence/retired-probe.json` |
| INT3 旧三视口探针（参考） | `python3 docs/性能/P19-INT3/probes/int3_probe.py` | 51 项中 48 PASS / **3 FAIL**：三视口均断言「分支进化卡与原进化同屏（船首弩）」但 P19-10 已退役鲸骨巨弩主形态，只保留分支「猎首重弩」，卡池为 `['keel','evolveBallistaBranch','trawl']`。属**旧探针预期与 P19-10 内容卡冲突**，非产品回归；P19-10 探针与 `p19_gate` 活跃矩阵均通过 | `evidence/int3-probe-legacy.json` |

> 环境无 `douyinide`：build-gate 的模拟器重编译/console 扫描为 SKIPPED（未伪造 PASS）。

### 2.1 退役内容残留核查

- 活跃内容：15 武器 / 11 被动 / 15 道具 / 13 进化；`draught`、`sonar`、5 条退役进化均不在 `CONFIG`/活跃表/卡池。
- 卡池抽样：450 次 `_openChoices`（15 种构筑状态）= 1350 张卡，**无**深渊诱灯/破城冲角/鲸骨巨弩/鲸群/深渊鲸歌/吃水线改装/声呐浮标残留。
- 图鉴：页签 0–3（武器/被动/道具/进化）实际绘制文本（132–171 条/页）中退役命中 **0**；`海鸟侦察` 规则显示「资源高亮 6s · 威胁透视 10s」。
- 存档迁移：旧档含全部 5 条退役进化 + 旧 `鲸骨巨叉` + `draught`/`sonar`/`harpoon`，可正常开图鉴 10 页签、船坞、开局；进度仅计活跃项 **15/11/15/13**；旧档 5 条退役进化历史记录仍保留在白名单，不报错；开局不把退役被动/道具塞入构筑；全程 0 console/page 错误。
- **图鉴“已退役”标注现状（如实记录）**：P19-10 菜单将退役条目从活跃页签完全隐藏（`menu.js` 的 `retiredRows` 恒为空，未渲染“已退役”徽标）。数据层 `codexdata.entryView` 对退役被动 `draught`、道具 `sonar`、武器 `harpoon` 返回 `cat='已退役'`，但对退役进化 `深渊诱灯` 因不在 `EVOLUTIONS` 只返回 `cat='进化'`、`lore=''`。即：**“退役内容不再出现在卡池/图鉴活跃页签”已满足；“图鉴可见标注为已退役”在当前 UI 中并未实现**，本轮未在冻结后私改 UI，交 lead 决策是否需要补“旧船坞/已退役”可见分组。

## 3. 唯一一次 648 四窗口（内容冻结后，HEAD `2e6e19a`，`dirty=false`）

命令：
```bash
python3 tools/sim/run_sim.py --tag int4-648 --out /tmp/int4/results-int4-648.json --workers 4
```

- 口径：81 种子 `sim1..sim81` × 4 流派（gunner/summon/control/newgear）× 2 臂（items/noitems）= 648 局；960×540；`/opt/google/chrome/chrome` headless；`Game.update(1/30)`；4 workers；耗时 260.0s（03:27:21→03:31:41）。
- 联合指纹：`d9b64ae8…b8bc3f9`（111 文件）；git：`2e6e19a…fded9`，branch `p19/integration`，`dirty=false`。
- 错误：**0**；全部 648 局完成；核心构筑全局去重 460。

| 窗口 | 目标 | 本批 items | 本批 noitems | 判定 |
|---|---:|---:|---:|---|
| 胜率 | 89–93% / 59–63% | **92.0%（298/324）** | **75.3%（244/324）** | items PASS；noitems **FAIL**（高于上界 **+12.3pp**） |
| 依赖差（items − noitems） | ≤30pp | **16.7pp** | — | PASS |
| 流派极差 | ≤15pp | **7.4pp** | **12.3pp** | PASS |

### 3.1 首升级 / 首进化 / 90s 前进化率 / 流派

| 指标 | items | noitems |
|---|---|---|
| 首次自然升级（中位 / 均值） | **20.83s / 21.49s** | **22.64s / 23.23s** |
| 首次升级面板（含 6s 开局卡） | 6.01s / 6.01s | 6.01s / 6.01s |
| 首次进化（中位 / 均值，命中局） | **61.38s / 65.84s**（323/324） | **62.11s / 65.30s**（322/324） |
| 90s 前已进化率（≤90s 局数） | **92.6%（300/324）** | **94.1%（305/324）** |
| 单级面板 / 选择次数 | 1.0 / 2.0 | 1.0 / 2.0 |
| 平均等级 / 平均时长 | 9.26 / 175.2s | 8.97 / 165.5s |
| 核心构筑（去重） | 242 | 267 |
| 进化覆盖（≥1 / ≥2 次；均值） | 323/324；177/324；1.75 | 322/324；162/324；1.65 |
| 错误（console/page/HTTP） | 0 | 0 |

流派胜率：

| 流派 | items | noitems | noitems 距上界 63% |
|---|---:|---:|---:|
| gunner | 88.9%（72/81） | **71.6%（58/81）** | +8.6pp |
| summon | 96.3%（78/81） | **76.5%（62/81）** | +13.5pp |
| control | 93.8%（76/81） | **82.7%（67/81）** | +19.7pp |
| newgear | 88.9%（72/81） | **70.4%（57/81）** | +7.4pp |

### 3.2 noitems 偏高偏差说明（未调数值，仅报数 + 建议）

- **偏差量**：noitems 75.3% vs 目标 59–63%，**超上界 12.3pp**（相对 84 局折算约多赢 40 局）。对照组参考：INT2 为 80.6%，P19-10 退役 5 条进化 + 删 `draught` + 合并 `sonar` 后降至 75.3%（−5.3pp），方向有效但仍未入窗。
- **受影响流派**：**四个流派全部高于上界**（control 82.7 最高 +19.7pp；summon 76.5；gunner 71.6；newgear 70.4）。说明不是单流派问题，而是无道具臂整体生存/续航偏易。
- **死因结构**：noitems 失败 80 局中 shark 35 局（43.8%，items 失败 26 局中 shark 仅 7 局 26.9%），fish/puffer 各 11（13.8%），eel 7；160s 前死亡 92.5%（74/80）。分图：lagoon 86.7%、isles 78.3%、abyss 55.6%、strait 45.0%、vortex 42.9%（items 分别为 96.7/90.0/94.4/75.0/75.0）。
- **为何不建议直接全局加难**：items 92.0% 距上界 93% 仅 1pp、距下界 89% 仅 3pp 余量；全局提高鱼/鲨伤害会同时压低 items，单项全局改动很难只让 noitems 降 12.3pp 而保持 items 在 89–93。
- **建议的最小改动（交 lead 拍板，未落地）**：
  1. **首选：只作用于无道具臂的生存削减**——`CONFIG.ship.lastStand` 当前对两臂都生效（注释却写「只给没有道具兜底的船」），可将无道具臂的 `lastStand.hp`（0.32）/`from`（135）/`invincible`（0.9）下调或跳过、或将无道具臂自修幅度下调；只动 noitems 判定条件，items 保持 92.0%，依赖差从 16.7pp 向 20–30pp B 口径靠拢。预计需在 P19-11 授权后按 648 复验一次定档。
  2. **备选（若 lead 接受 items 余量风险）**：`CONFIG.shark.damage 16→17`（对应 noitems 43.8% 的首要死因，四流派通用），或 `CONFIG.fish.touchDamage 6→7`（历史注释称 7 会过冲）；两者都必须与 items 下界 89% 一并复核，不建议在冻结树直接改。
  3. 不建议按单流派调数值（四个流派均超窗，削弱单一流派无法落到 59–63，且会扩大流派极差）。

## 4. 可玩包 v3 与离线验证、5 段截图

构建命令：
```bash
ESBUILD=<esbuild 0.28.2> node docs/handoff/P19-01/tools/build-playable.mjs \
  --out-dir /tmp/int4/pkg --version 2e6e19a17e364901e815d59bf829a0f8641fded9 \
  --label "P19-INT4 v3" --from p19/integration
```

| 产物 | 字节数 | sha256 |
|---|---:|---|
| `ocean-playable-p19.zip`（v3，桌面离线单文件包） | **2,065,579 B** | **`4c73d3d6bde22fcec33d812a59f74d017120310a3654377656890590d2ad702b`** |
| 包内 `ocean-roguelike.html` | 3,726,333 B | `9e655a8e7cdfc0010baa37a7a129b7bdc0e5966ddabaf6f1a8c0382493fd61ce` |
| `ocean-roguelike-p19-minigame.zip` | 1,961,372 B | `128cff5411b3fc61428ad903e631878df6dbc921f92714065cba6494628b4e66` |

- 包内容：`ocean-roguelike.html`、`README.md`、`玩家可见更新.md`、`start-windows.bat`、`start-macos.command`（755）、`start-linux.sh`（755）；manifest 标记 `packageVersion: "P19-INT4 v3"`、`builtFrom: "p19/integration"`、版本 `2e6e19a…`。证据：`evidence/playable-manifest.json`。
- 已覆盖更新到工作区 `/workspace/ocean-playable-p19.zip` 与共享盘交付目录。

### 4.1 包内离线完整一局

`python3 verify_clean_run_v3.py --html /tmp/int4/clean/ocean-playable-p19/ocean-roguelike.html --out-json /tmp/int4/clean-run-v3.json`（由解压后的 zip 包内 HTML 以 `file://` 离线打开，修正旧校验脚本中已退役进化名映射后执行）

- **PASS**：`ok=true`、`win=true`、`time=180.0s`、score 10480、Lv 10、击杀 678、进化 2 次（深渊拖网 / 连环震爆）、Boss `trench`（t=140s）、首次自然升级面板 6s、首次进化 89.9s（深渊拖网）；**0 错误、0 外网请求**（唯一请求为 `file://…/ocean-roguelike.html`）。证据：`evidence/clean-run-v3.json`。

### 4.2 5 段截图（解压后的包内 HTML，5 场景 × 三视口 = 15 张，0 报错）

- 场景：`menu`（主菜单）、`levelup`（升级卡池）、`codex`（图鉴·进化页签，全收录）、`first-evolve`（首次进化「连环炮阵」）、`result`（结算）。
- 视口：320×568 / 390×844 / 1280×720；文件名 `P19-INT4_2e6e19a_<scene>_<WxH>.png`，位于 `docs/性能/P19-INT4/evidence/package-shots/`，manifest 见 `screenshots-manifest.json`。
- 验证结论：`levelup` 40 次连开卡池抽样无任何退役卡（`retiredHits=[]`）；`codex` 0–3 页签实际绘制文本无退役内容、无错；图鉴进化页仅见 **13 条活跃进化**（连环炮阵/风暴之心/深渊潮汐/深渊寒潮/深渊雷区/焚天灯塔/深渊触须/深渊拖网/连环震爆/燃海鲸油/猎首重弩/迎潮猎雷/引潮鲸歌），5 条退役进化不再出现；`first-evolve` 显示当前在用形态「连环炮阵」+ 形变副标题「舷炮展开 · 铜甲炮廊」；全部 15 张 0 console/page 报错、0 错误浮层。
- 关于「图鉴标注为已退役」：如上 §2.1，P19-10 菜单完全隐藏退役分组，截图中不会出现“已退役”徽标；仅数据层 `entryView` 对退役被动/道具/武器返回 `cat='已退役'`。此项与验收措辞存在偏差，已保留探针证据 `evidence/retired-probe.json` 供 lead 决策。

## 5. Tag 决策与 `git ls-remote` 证明

- 四窗口判定：items PASS、noitems **FAIL（+12.3pp）**、依赖差 PASS、流派极差 PASS → **未满足「四窗口全过」条件，未打 `p19-rc1`，未推任何 tag**。
- 仅以非 force 方式推送 `p19/integration` 分支（未推 `main`）；token 未进 remote URL/commit/报告/日志。
- 推送后 `git ls-remote --heads origin p19/integration` 实际输出（详见 `evidence/ls-remote.txt`）：

```
b2ffeffa69c8d52812728f3e1be263b6caae52ae	refs/heads/p19/integration
```

- tag 复核：`git ls-remote --tags origin p19-rc1` 输出为空（未打、未推 tag）。

### 5.1 推送记录

- 分支推送：`git push origin p19/integration`（非 force，无 403），随后补录 `evidence/ls-remote.txt` 的 docs-only 复核提交并再次非 force 推送；最终远端头见共享盘 `/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P19-INT4/ls-remote-final.txt`。
- 未打 tag：`git tag -l p19-rc1` 为空；未推送 tag；未推 `main`。

## 6. 残余 / 待 lead 决策

1. **noitems 75.3% 超上界 12.3pp**：不调数值，建议见 §3.2；需 lead 拍板是否按无道具臂专属生存削减或在 P19-11 统一校准后授权复跑 648。
2. **图鉴「已退役」可见标注**：当前 P19-10 为完全隐藏（更严格），与验收措辞「图鉴标注为已退役」不一致；若必须可见标注，需追加小卡补“旧船坞/已退役”分组并重跑门禁/截图（本轮内容冻结后未私改）。
3. **p18_gate 口径**：见 §1.3，建议补活跃进化底线断言与退役档案结构校验，本轮仅审查未改门禁。
4. **INT3 旧探针 3 项失败**：旧断言要求船首弩基态与分支进化同屏，P19-10 已退役基态；主探针已替换为 P19-10 三视口探针（44/44），旧探针结果保留在证据目录。
5. **环境**：无 `douyinide`，模拟器重编译/console 扫描 SKIPPED；无真机。

## 7. 交付物索引

- 仓内：`docs/handoff/REPORT_INT4.md`；`docs/性能/P19-INT4/`（`results-int4-648.json`、`summary-int4-648.json`、`REPORT-648-int4.md`、`sim-648.log`、`evidence/`、`evidence/package-shots/`）
- 工作区：`/workspace/ocean-playable-p19.zip`（v3 覆盖更新）
- 共享盘：`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P19-INT4/`（含 zip、报告、648 结果、证据、15 张包内截图、`ls-remote-final.txt`）
