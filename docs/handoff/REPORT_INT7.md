# 怒潮 P20-INT7 集成交付报告（合 P20-14 → rc2）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 集成分支：`p20/integration`（基线 `c69824a`，含任务指定基线 `ce61b35` 及 P20-13 docs 提交；非 force）
- 待合分支：`deliver/P20-14` @ **`17f11b641f867f0adc76d6e8f03513e1b674d251`**
- 合入提交：**`284eb4b109796c8cba63d42ba9725ed7f857082a`**（`--no-ff`，父提交 `c69824a` + `17f11b6`）
- 最终代码提交：**`57476088a9e6a3a97fd50ac9813ec3e106ff8cab`**（合入 + 5 张 UI 快照基线重定；代码树与 `284eb4b` 相同）
- Tag：`p20-rc2`（annotated tag 对象 **`47c4d8caf6a80a12762a90f5cbcd4e4c7785c0e4`** → commit **`57476088a9e6a3a97fd50ac9813ec3e106ff8cab`**）；`p20-rc1` 未移动（仍为 `c08de154...` → `fd3e590`）
- 证据目录：`docs/性能/P20-INT7/evidence/`
- PAT 仅经临时 `GIT_ASKPASS`（Username→`x-access-token`，Password→token）使用，未落盘、未写入 remote URL / commit / 报告 / 日志；未推 `main`、未 force。

## 0. 一句话结论

`deliver/P20-14` 已按 `--no-ff` 合入 `p20/integration`，**实际无文本冲突**（集成侧在共同基线 `ce61b35` 之后仅有 P20-13 docs 提交，四个 `js/` 文件自动干净合并；两侧内容均保留）。合流后 `build-gate --skip-sim`、`check:text`、`check:pack`、`p18_gate`、`test:regress 650/0`、P19-08 三视口重叠 0、P20-04/05/07/09 探针、`ui_snapshots` 18/18 全通过；离线包完整一局仍为 **win / 180.0s / 11200 分 / 736 击杀 / 0 错误 / 0 外网请求**。已打并推送 annotated tag `p20-rc2`。

## 1. 合入与冲突核对

```bash
git merge --no-ff --no-edit origin/deliver/P20-14
```

| 项 | 结果 |
|---|---|
| 基线/合入前 HEAD | `c69824a23f138767b9d80dfb902e31e78a3b50c5`（`p20/integration`） |
| `deliver/P20-14` | `17f11b641f867f0adc76d6e8f03513e1b674d251` |
| merge-base | `ce61b3546c8594d5db3cd22a50da55baf1552f39` |
| 合入提交 | `284eb4b109796c8cba63d42ba9725ed7f857082a`（parents `c69824a` + `17f11b6`） |
| 冲突 | **0**（任务预计的 `js/result.js`、`js/menu.js`、`js/hud.js`、`js/game.js` 均自动合并，无冲突标记） |
| 集成侧保留 | P20-13 文档/648 报告/性能证据（`docs/handoff/REPORT_P20-13.md`、`docs/性能/P20-13/**`）全部保留 |
| P20-14 侧保留 | 4 个 `js/` 修复 + P20-14 报告/证据/截图/探针脚本全部合入 |
| 四个 js 文件与 P20-14 一致性 | `git diff 17f11b6..284eb4b -- js/{game,hud,menu,result}.js` 为空（0 行差异） |

P20-14 合入的修复内容：结算辅助按钮 92×44 且与「深渊续行」重叠归零、图鉴成就页翻页 20→44 并修 tab8 隐藏热区拦点击、390×844 Boss 横幅与 Boss 条避让、暂停纸签左移、960 船坞面板行距；未改玩法判定与数值。

证据：`evidence/merge-info.txt`。

## 2. 全量门禁（最终代码 `5747608`）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 121 文件；模块图 121 文件 / 346 条本地 import，缺失 0 | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：主包 218 文件 / 3.90 MB（≤4.00MB）；分包 92 文件 / 1.35 MB；忽略规则 24/24 | `evidence/check-pack.txt` |
| P18 门禁 | `python3 tools/p18_gate.py --out ...` | **PASS 22 / FAIL 0 / BLOCKED 0**（含无 WebGL 可完成一局、648 驱动可复跑、包体隔离） | `evidence/p18-gate.txt` / `.json` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0**（20 局混合模式 + Monkey 660 点击 + 连续 10 局） | `evidence/regress-full.txt` |
| P19-08 重叠 | `python3 tools/p19_08_overlap.py --viewports 390x844,960x540,1280x720` | **PASS**：三视口 overlap 均为 **0**，错误 0 | `evidence/overlap.txt`、`evidence/overlap/overlap-summary.json` |
| P20-04 探针 | `python3 docs/handoff/P20-04/tools/probe_p20_04.py` | **PASS 81 / 81** | `evidence/p20-04-probe.txt` / `.json` |
| P20-05 探针 | `python3 docs/handoff/P20-05/tools/probe_p20_05.py --out ...` | **PASS 39 / 39** + 随机 10 帧 10/10 | `evidence/p20-05-probe.txt` / `.json` |
| P20-07 探针 | `python3 docs/handoff/P20-07/tools/probe_p20_07.py` | **PASS 138 / 138** | `evidence/p20-07-probe.txt` / `.json` |
| P20-09 探针 | `python3 docs/handoff/P20-09/tools/probe_p20_09.py` | **PASS 65 / 65** | `evidence/p20-09-probe.txt` / `.json` |
| P20-14 探针（补充复核） | `python3 docs/handoff/P20-14/tools/probe_p20_14.py --phase after` | **PASS**：result 三视口重叠 0 / 全 ≥44 / 下缘命中自身；codex 翻页 57×45；pauseDash 0 重叠；yard 0 重叠 | `evidence/p20-14-probe.txt` / `.json` |
| UI 快照回归 | `python3 tools/ui_snapshots/run.py` | **PASS 18 / 18**（6 屏 × 3 视口，全部 changed=0.0000%，字体 serif/sans true） | `evidence/snapshots.txt` / `snapshots-result.json` |
| UI 快照自测 | `python3 tools/ui_snapshots/run.py --self-test` | **PASS**（正常 0 差异；注入标题右移 48px 被判失败 changed=3.6489%） | `evidence/snapshots-selftest.txt` |

> P20-05 说明：首次与其它探针/回归并行负载下，随机帧 #3 拾取像素扫描为 24（阈值 <25），仅 1 帧 1 像素差；未改任何阈值，单独复跑为 **39/39 + 随机 10 帧全过**（`evidence/p20-05-probe.*`）。该帧在 P20-14 交付证据中为 27（接近阈值），属渲染/资源加载时序边界。

## 3. `ui_snapshots` 基线重定说明

重定前先跑对比：18 张中 4 张失败——`hud_390x844`（changed=0.2494%）、`result_960x540`（1.1889%）、`result_390x844`（0.3232%）、`shipyard_960x540`（14.5829%）；`result_1280x720` 为 0.1155%（低于阈值但存在真实 P20-14 布局变化，差异 bbox `(561,529)-(725,551)`，位于辅助按钮行）。

按 P20-14 新 UI 重定 **5 张**（`git show --name-only 5747608`）：

| 重定文件 | 原因 |
|---|---|
| `tools/ui_snapshots/baseline/result_1280x720.png` | 结算辅助行改为 ≥44px 独立占位，按钮视觉 y 变化（亚阈值但真实变化，一并更新） |
| `tools/ui_snapshots/baseline/result_960x540.png` | 同上（changed=1.1889%） |
| `tools/ui_snapshots/baseline/result_390x844.png` | 同上（changed=0.3232%） |
| `tools/ui_snapshots/baseline/hud_390x844.png` | 竖屏暂停纸签左移 8px（bbox x154..215, y781..806） |
| `tools/ui_snapshots/baseline/shipyard_960x540.png` | compact 船坞面板高度 330→440，改造行 30→48 / 行距 38→56（changed=14.5829%） |

未改动其余 13 张（menu 3 张仅 0.0026%–0.0039% 亚阈值抖动，不重定；levelup/worldmap/hud 其余/result 以外 shipyard 均为 0.0000%）。重定后复跑 **18/18 PASS（0 差异）**，`--self-test` 注入回退仍判失败（阈值未放宽）。证据：`evidence/snapshots-rebaseline.txt`、`evidence/snapshots.txt`、`evidence/snapshots-selftest.txt`。

## 4. 可玩包与离线完整一局

重建命令（版本取最终代码提交 `5747608`）：

```bash
ESBUILD=<esbuild 0.28.2> node docs/handoff/P19-01/tools/build-playable.mjs \
  --out-dir /tmp/p20-int7-pkg --version 57476088a9e6a3a97fd50ac9813ec3e106ff8cab \
  --label "P20-INT7 rc2" --from p20/integration \
  --pkg-name ocean-playable-p20 --zip-name ocean-playable-p20.zip \
  --minigame-zip ocean-roguelike-p20-minigame.zip
```

| 产物 | 字节数 | sha256 |
|---|---:|---|
| `/workspace/ocean-playable-p20.zip`（桌面离线单文件包） | **3,964,192** | **`06bfcaf2fed21224ad54bb974209b9b5dafc088c0e076fd1a062ccc2abaec3df`** |
| 包内 `ocean-roguelike.html` | **6,476,503** | **`7fe51da53b0265d570a54211e130e9d2ea7969e842dcf6908fa5c479867037e9`** |
| `/workspace/ocean-roguelike-p20-minigame.zip`（小游戏导入包） | **3,303,751** | **`dd4abce88bbb24c466b1db6b13d07cdf07a7f775a0bfbba5efdb042bd481260d`** |

manifest 标记 `packageVersion: "P20-INT7 rc2"`、`builtFrom: "p20/integration"`、`version: "57476088a9e6a3a97fd50ac9813ec3e106ff8cab"`；证据 `evidence/playable-manifest.json`、`evidence/package-sha256.txt`。

离线完整一局（解压后的包内 HTML 以 `file://` 离线打开，种子 `p19firstrun5`，脚本 `docs/性能/P20-13/tools/verify_clean_run_v4.py`）：

| 项 | 结果 |
|---|---|
| 判定 | **PASS**（`ok=true`） |
| 结算 | `win=true`、`time=180.0s`、score **11200**、Lv **9**、击杀 **736** |
| 进化 | 2 次（连环炮阵 / 深渊拖网），首进化 62.1s |
| Boss | `reef`（t=140s） |
| 错误 / 外网请求 | **0 / 0**（唯一请求为 `file:///tmp/int7-play/ocean-playable-p20/ocean-roguelike.html?seed=p19firstrun5&tlm=off`） |
| 与 P19-11 / P20-13 基线 | 完全一致（11200 分 / 180s / 736 击杀） |

证据：`evidence/clean-run-int7.json`。

## 5. 648 未重跑理由

按任务要求未重跑 648。理由：本次仅合入 P20-14 的 UI 热区/布局修复，`git diff` 只涉及 `js/result.js`、`js/menu.js`、`js/hud.js`、`js/game.js`（`game.js` 仅 `_pauseBtnRect` 竖屏暂停纸签 x 左移 8px）；未改 `js/config.js`、武器/敌人/发牌/伤害/波次/撤离等玩法判定与数值，也未改仿真驱动。合流后 `test:regress` 650/0 通过，离线完整一局结果与 P19-11 / P20-13 基线逐项一致（win / 180.0s / 11200 / 736 / Boss reef），可确认无战斗数值变化。

## 6. 推送与 `git ls-remote` 证明

- 推送命令：`GIT_ASKPASS=<临时脚本> GIT_TERMINAL_PROMPT=0 git -c credential.helper= push origin p20/integration p20-rc2`（非 force；未推 `main`；未移动 `p20-rc1`）。
- 推送结果：**SUCCESS**，`c69824a..5747608  p20/integration -> p20/integration`；`* [new tag] p20-rc2 -> p20-rc2`；未触发 401。
- 推送后 `git ls-remote origin refs/heads/p20/integration refs/tags/p20-rc1 'refs/tags/p20-rc1^{}' refs/tags/p20-rc2 'refs/tags/p20-rc2^{}'` 实测输出（`evidence/ls-remote.txt`）：

```text
57476088a9e6a3a97fd50ac9813ec3e106ff8cab	refs/heads/p20/integration
c08de15401f68a635a0eb3cc52a07cc26b5ee103	refs/tags/p20-rc1
fd3e59035c7288cfa99068a35cd77d57b8ecb78d	refs/tags/p20-rc1^{}
47c4d8caf6a80a12762a90f5cbcd4e4c7785c0e4	refs/tags/p20-rc2
57476088a9e6a3a97fd50ac9813ec3e106ff8cab	refs/tags/p20-rc2^{}
```

- `git cat-file -t p20-rc2` → `tag`；`git rev-parse p20-rc2^{commit}` → `57476088a9e6a3a97fd50ac9813ec3e106ff8cab`。
- `p20-rc1` 未移动：tag 对象仍为 `c08de15401f68a635a0eb3cc52a07cc26b5ee103` → commit `fd3e59035c7288cfa99068a35cd77d57b8ecb78d`。
- `main` 未推：`git ls-remote origin refs/heads/main` 仍为 `28244a074c7b9d66eeaa8784973392cf43709bac`。
- 报告与证据提交：`5747608..eb02091  p20/integration -> p20/integration`（非 force）。推送后 `git ls-remote` 实测（`evidence/ls-remote-final.txt`）：

```text
eb0209166b5f3f2e0a38117a5585641879f8b2f7	refs/heads/p20/integration
c08de15401f68a635a0eb3cc52a07cc26b5ee103	refs/tags/p20-rc1
fd3e59035c7288cfa99068a35cd77d57b8ecb78d	refs/tags/p20-rc1^{}
47c4d8caf6a80a12762a90f5cbcd4e4c7785c0e4	refs/tags/p20-rc2
57476088a9e6a3a97fd50ac9813ec3e106ff8cab	refs/tags/p20-rc2^{}
```

- 本报告与证据作为 `5747608` 之后的 docs-only 提交推送，不改 `js/**` 与最终代码提交；tag `p20-rc2` 保持指向 `5747608`。

## 7. 说明与残留

- 任务预计的 4 个 js 冲突实际未发生：`p20/integration` 在 `ce61b35` 之后仅新增 P20-13 文档/证据，未改 `js/**`；`deliver/P20-14` 基于 `ce61b35`，因此 `--no-ff` 自动干净合并，四个 js 文件与 P20-14 tip 完全一致，集成侧 P20-13 文档同时保留。
- 本环境无 `douyinide`，`build-gate` 沿用 `--skip-sim`，未伪造模拟器重编译 PASS。
- 未改玩法判定/数值、未改探针阈值、未动 `js/pixelfx/**`、未动 `tools/p19_08_overlap.py` 门禁范围。
- 离线包内 `ocean-playable-p20.zip` 与小游戏包位于 `/workspace/`。
