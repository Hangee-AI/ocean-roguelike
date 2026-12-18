# 怒潮 P20-13 · 美术重构后最终 648 四窗口 + 性能 + p20-rc1 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`p20/integration` @ **`ce61b35`**（P20-INT6，内容冻结）
- 最终代码提交：**`fd3e59035c7288cfa99068a35cd77d57b8ecb78d`**（`fd3e590`，`git diff --name-only fd3e590..ce61b35` 仅 `docs/`；P20-13 只新增 docs，不改 `js/**`、配置或数值）
- 分支：`p20/integration`（非 force；未推 `main`）
- Tag：`p20-rc1`（annotated tag 对象 **`c08de15401f68a635a0eb3cc52a07cc26b5ee103`** → commit **`fd3e59035c7288cfa99068a35cd77d57b8ecb78d`**）
- 648 联合指纹：**`447906b767214e8fe87cd3510778e7707ab1805576644cc2a9523a59d5968817`**（121 文件），HEAD `ce61b3546c8594d5db3cd22a50da55baf1552f39`，branch `p20/integration`，**`dirty=false`**
- 证据目录：`docs/性能/P20-13/`；PAT 仅通过临时 `GIT_ASKPASS`（Username→`x-access-token`，Password→token）使用，未落盘、未进 remote URL / commit / 报告 / 日志

## 0. 一句话结论

**四窗口全过**：items **90.1%**（89–93）、noitems **62.3%**（59–63）、依赖差 **27.8pp**（≤30）、流派极差 **4.9 / 8.6pp**（≤15）、**0 错误 / 0 卡死**；与 P19-11 定稿 648 两臂数据块**逐字段完全一致**（程序比对 `arms` 块为 `True`），换皮未影响平衡。性能相对 `p19-rc1` 保持率：960×540 高画质 FPS/帧时 **100.7%**、低画质 **103.0%**、总内存 **99.4% / 99.0%**。五道指定门禁全 PASS；离线包完整一局 `win / 180.0s / 11200 分 / 736 击杀 / 0 错误 / 0 外网请求`。已打并推送 `p20-rc1`。

## 1. 最终 648 四窗口（一次跑完，`dirty=false`）

命令：

```bash
python3 tools/sim/run_sim.py --tag p20-13-648 \
  --out /tmp/p20-13-final/results-p20-13-648.json --workers 4
```

- 口径：81 种子 `sim1..sim81` × 4 流派（gunner/summon/control/newgear）× 2 臂（items/noitems）= 648 局；960×540；`/opt/google/chrome/chrome` headless；`Game.update(1/30)`；4 workers。
- 时间：2026-12-18 16:18:32 → 16:23:03（271.4s）；全部 648 局完成。
- 指纹：`447906b7…5968817`（121 文件），`dirty=false`；全局去重核心构筑 **454**。
- 错误：**0**；卡死：**0**（`ok=false` 或缺少 `duration` 均为 0）。

| 窗口 | 目标 | P19-11 定稿 | P20-13 实测 | 变化 | 判定 |
|---|---:|---:|---:|---:|---|
| items 胜率 | 89–93% | 90.1%（292/324） | **90.1%（292/324）** | 0.0pp | **PASS** |
| noitems 胜率 | 59–63% | 62.3%（202/324） | **62.3%（202/324）** | 0.0pp | **PASS** |
| 依赖差（items−noitems） | ≤30pp | 27.8pp | **27.8pp** | 0.0pp | **PASS** |
| 流派极差 items / noitems | ≤15pp | 4.9 / 8.6pp | **4.9 / 8.6pp** | 0.0pp | **PASS** |
| 错误 / 卡死 | 0 | 0 / — | **0 / 0** | 0 | **PASS** |

> 与 P19-11 的逐项比对以 `origin/p19/integration:docs/性能/P19-11/summary-p19-11-648.json` 为准：`items`、`noitems` 两个 `arms` 数据块分别做 Python 深度相等比较均为 **True**；`dependencyGapPp`、`uniqueCoreBuildsAll=454`、`errors=0` 均相同。

### 1.1 首升级 / 首进化 / 90s 前进化率 / 流派（与 P19-11 并列）

| 指标 | P19-11 items | P20-13 items | P19-11 noitems | P20-13 noitems |
|---|---:|---:|---:|---:|
| 首次自然升级 均值 / 中位 | 21.18 / 20.58s | **21.18 / 20.58s** | 23.31 / 22.71s | **23.31 / 22.71s** |
| 首次升级面板（含 6s 开局卡） | 6.01 / 6.01s | **6.01 / 6.01s** | 6.01 / 6.01s | **6.01 / 6.01s** |
| 首次进化 均值 / 中位（命中局） | 65.19 / 60.92s（323/324） | **65.19 / 60.92s（323/324）** | 66.23 / 62.62s（313/324） | **66.23 / 62.62s（313/324）** |
| 90s 前已进化率 | 92.9%（301/324） | **92.9%（301/324）** | 92.9%（301/324） | **92.9%（301/324）** |
| 平均等级 / 平均时长 | 9.20 / 174.26s | **9.20 / 174.26s** | 8.72 / 157.90s | **8.72 / 157.90s** |
| 核心构筑（去重） | 243 | **243** | 257 | **257** |
| 进化覆盖（≥1 / ≥2；均值） | 323/324；184/324；1.73 | **相同** | 313/324；153/324；1.53 | **相同** |

流派胜率：

| 流派 | P19-11 items | P20-13 items | P19-11 noitems | P20-13 noitems |
|---|---:|---:|---:|---:|
| gunner | 88.9%（72/81） | **88.9%（72/81）** | 65.4%（53/81） | **65.4%（53/81）** |
| summon | 87.7%（71/81） | **87.7%（71/81）** | 65.4%（53/81） | **65.4%（53/81）** |
| control | 92.6%（75/81） | **92.6%（75/81）** | 56.8%（46/81） | **56.8%（46/81）** |
| newgear | 91.4%（74/81） | **91.4%（74/81）** | 61.7%（50/81） | **61.7%（50/81）** |
| 极差 | 4.9pp | **4.9pp** | 8.6pp | **8.6pp** |

死因 Top5 也完全一致：items `fish 8 / shark 8 / puffer 4 / angler 3 / eel 3`；noitems `shark 49 / fish 20 / puffer 16 / angler 12 / eel 10`。

**结论**：P20-07/08/09 美术与 UI 重构后，648 四窗口、节奏、流派、死因与 P19-11 定稿逐项一致；换皮没有误触发发牌/判定或数值变化（`js/config.js` 相对 `p19-rc1` 无 diff，`js/fish.js`/`js/weapons.js` 的 P20 改动属表现层，确定性仿真结果不变）。

## 2. 性能对比（7 次中位，`p19-rc1` vs 合流后）

环境无 `perf-k14` 可执行文件；采用等价脚本 `docs/性能/P20-13/tools/perf_k14_equiv.py`（口径同 `tools/p20_08_perf.py`：种子 `scan11` vortex 重场景，满武器全进化 + 风暴 + BOSS，60 帧预热 + 60 帧 `update+render` 采样，headless Chrome SwiftShader，960×540 high/low，每配置 **7 次**取中位）。基线 worktree `/tmp/ocean-p19rc1` @ `p19-rc1`（`09c3b8a`），改后 @ `ce61b35`（代码 `fd3e590`）。

| 配置 | 指标 | p19-rc1（7 次中位） | P20-13（7 次中位） | 保持率 / 变化 |
|---|---|---:|---:|---:|
| 960×540 high | FPS | 2.258 | **2.273** | **100.7%** |
| 960×540 high | 帧均 / p95 | 442.90 / 467.9 ms | **439.94 / 471.5 ms** | 帧时 **100.7%**；p95 +3.6ms |
| 960×540 high | 纹理 / JS 堆 / 合计 | 17.10 / 12.0 / 29.00 MB | **16.67 / 12.5 / 29.17 MB** | 纹理 102.6%；合计内存 **99.4%** |
| 960×540 low | FPS | 5.153 | **5.309** | **103.0%** |
| 960×540 low | 帧均 / p95 | 194.08 / 207.7 ms | **188.36 / 207.5 ms** | 帧时 **103.0%**；p95 −0.2ms |
| 960×540 low | 纹理 / JS 堆 / 合计 | 13.62 / 11.1 / 24.72 MB | **13.37 / 11.6 / 24.97 MB** | 纹理 101.9%；合计内存 **99.0%** |

- 28 次采样（2 侧 × 2 档 × 7 次）错误均为 **0**。
- 结论：合流后 FPS/帧时保持率 100.7%–103.0%，合计内存保持率 99.0%–99.4%，全部 ≥95% 门槛；JS 堆 +0.5MB（P20 代码/资源），纹理估算略降，无回退。绝对值低是 SwiftShader 软件渲染所致，只用于同机相对比较。
- 原始数据：`evidence/perf-baseline-runs7.json`、`evidence/perf-after-runs7.json`（及对应 `.log`）。

## 3. 全量门禁

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 121 文件；模块图 121 文件 / 346 条本地 import，缺失 0（模拟器重编译/console 扫描按 `--skip-sim` SKIPPED） | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：主包 218 文件 / 3.90 MB（≤4.00MB）；分包 92 文件 / 1.35 MB；忽略规则 24/24 | `evidence/check-pack.txt` |
| P18 门禁 | `python3 tools/p18_gate.py --out ...` | **PASS 22 / FAIL 0 / BLOCKED 0**（含无 WebGL 可完成一局、648 驱动可复跑、包体隔离） | `evidence/p18-gate.txt` / `.json` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0**（完整档：20 局混合模式 + Monkey 660 点击 + 连续 10 局） | `evidence/regress-full.txt` |

说明：本环境无 `douyinide`，`build-gate` 沿用 `--skip-sim`，未伪造模拟器重编译 PASS。

## 4. 可玩包与离线完整一局

重建命令：

```bash
ESBUILD=<esbuild 0.28.2> node docs/handoff/P19-01/tools/build-playable.mjs \
  --out-dir /tmp/p20-13-pkg --version fd3e59035c7288cfa99068a35cd77d57b8ecb78d \
  --label "P20-13 rc1" --from p20/integration \
  --pkg-name ocean-playable-p20 --zip-name ocean-playable-p20.zip \
  --minigame-zip ocean-roguelike-p20-minigame.zip
```

| 产物 | 字节数 | sha256 |
|---|---:|---|
| `/workspace/ocean-playable-p20.zip`（桌面离线单文件包） | **3,963,244** | **`265da2e870b6f499f0a0cb257f53c674ced5a87c046d0044f76d09de07ecbe1c`** |
| 包内 `ocean-roguelike.html` | 6,476,207 | `ff6733e73ad67b8a3759adc4ba3ce57062e53dfdd3215e22c8dbfa92c3ed8d42` |
| `ocean-roguelike-p20-minigame.zip`（小游戏导入包） | 3,303,244 | `a9939a6fbe0305e5b94eae85897a3e88a34150f6cf98f55ba0636a89fd197abd` |

- manifest 标记 `packageVersion: "P20-13 rc1"`、`builtFrom: "p20/integration"`、`version: "fd3e59035c7288cfa99068a35cd77d57b8ecb78d"`；证据 `evidence/playable-manifest.json`。
- 离线完整一局复核（解压后的包内 HTML 以 `file://` 离线打开，种子 `p19firstrun5`，脚本 `docs/性能/P20-13/tools/verify_clean_run_v4.py`）：

| 项 | 结果 |
|---|---|
| 判定 | **PASS**（`ok=true`） |
| 结算 | `win=true`、`time=180.0s`、score **11200**、Lv **9**、击杀 **736** |
| 进化 | 2 次（连环炮阵 / 深渊拖网），首进化 62.1s |
| Boss | `reef`（t=140s） |
| 首升级面板 | 6.0s |
| 错误 / 外网请求 | **0 / 0**（唯一请求为 `file:///tmp/p20-13-play/ocean-playable-p20/ocean-roguelike.html?seed=p19firstrun5&tlm=off`） |

与 P19-11 v4 / P20-INT6 基线完全一致（11200 分 / 180s / 736 击杀），再次说明美术重构未改玩法判定与数值。证据：`evidence/clean-run-p20-13.json`。

## 5. Tag 与 `git ls-remote` 证明

- 四窗口全过 → 创建 annotated tag `p20-rc1`，指向最终代码提交 `fd3e59035c7288cfa99068a35cd77d57b8ecb78d`（不指向 `ce61b35` 等 docs-only 提交）：
  - tag 对象：`c08de15401f68a635a0eb3cc52a07cc26b5ee103`
  - 剥离后提交：`fd3e59035c7288cfa99068a35cd77d57b8ecb78d`
- 推送命令：`GIT_ASKPASS=<临时脚本> GIT_TERMINAL_PROMPT=0 git push origin refs/tags/p20-rc1`（非 force；未推 `main`；`.git/config` 无 `credential.helper`、remote URL 不含 token）。
- 推送后 `git ls-remote origin 'refs/tags/p20-rc1*'` 实测输出（`evidence/ls-remote-tag.txt`）：

```text
c08de15401f68a635a0eb3cc52a07cc26b5ee103	refs/tags/p20-rc1
fd3e59035c7288cfa99068a35cd77d57b8ecb78d	refs/tags/p20-rc1^{}
```

- `git cat-file -t p20-rc1` → `tag`；`git rev-parse p20-rc1^{commit}` → `fd3e59035c7288cfa99068a35cd77d57b8ecb78d`。
- 分支推送：`ce61b35..17f71c2  p20/integration -> p20/integration`（非 force；未推 `main`；`p19-rc1` 保持 `0942d67 → 09c3b8a` 未动）。
- 推送后 `git ls-remote origin refs/heads/p20/integration 'refs/tags/p20-rc1*' 'refs/tags/p19-rc1*'` 实测输出（`evidence/ls-remote-final.txt`）：

```text
17f71c284f49f9fe8984b01eca56af6ff31d8540	refs/heads/p20/integration
0942d678ff04946731818a468ff6f3898d7c7d56	refs/tags/p19-rc1
09c3b8a064b4f3e204c671486f20b73e405184aa	refs/tags/p19-rc1^{}
c08de15401f68a635a0eb3cc52a07cc26b5ee103	refs/tags/p20-rc1
fd3e59035c7288cfa99068a35cd77d57b8ecb78d	refs/tags/p20-rc1^{}
```

> 本条补录（`ls-remote-final.txt`）作为其后 docs-only 提交推到同一 `p20/integration`，不改 `js/**` 与 648 联合指纹；最终远端头以 `git ls-remote` 为准。

## 6. 说明与残余

1. 内容冻结，仅测不改；未调整任何玩法数值/判定（P19-11 的四个开关保持原值）。
2. 环境无 `douyinide`，`build-gate` 为 `--skip-sim`；无真机性能，性能对比仅为同机 SwiftShader 相对值。
3. 环境无 `perf-k14`，已用等价口径脚本完成 `--runs 7` 对比，原始值与脚本均入证据目录。
4. 离线包完整一局沿用 P19-11 v4 / P20-INT6 的可通关种子 `p19firstrun5`；未改默认种子行为。
