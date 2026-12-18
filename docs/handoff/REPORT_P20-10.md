# P20-10 资源管线、字体、三视口 UI 快照与包体性能 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：tag `p19-rc1`（`09c3b8a`）
- 分支：`deliver/P20-10`
- 代码/证据提交：`5b44925`（本报告与证明为后续 docs 提交）
- 约束：未改玩法数值/判定；未改 `js/menu.js`、`js/hud.js`、`js/levelup.js`（git diff 可核）
- PAT 仅通过临时 `GIT_ASKPASS` 使用，未落盘、未进 remote URL/日志/报告

## 0. 一句话结论

已完成 **资源图集管线 + 9-slice 运行时 + 双可商用中文字体子集 + 6 屏×3 视口快照回归 + 冷启/战斗/切页性能探针 + 低画质模糊降级 + 旧素材清理**：图集/字体/快照/脚本全部入库，干净 clone 下 `npm test` 与 `release:check:ci` 全通过；发布包 **3.916 MB（267 文件）≤ 4 MB**；18 张快照对比 **0 差异**，注入故意回退 **被判定失败**；性能同机对比无回退（冷启中位 470.6→417.5ms，战斗帧耗时差在噪声内）；旧素材删除/压缩释放 **165,146 B**。推送因 GitHub 鉴权 **401 Bad credentials** 被拒（按约定立即停手），已生成可应用的 git bundle。

## 1. 必须交付对照

| # | 卡面要求 | 落地 | 证据 |
|---|---|---|---|
| 1 | 图标/插画图集化（`assets/p20/` 约定，扫描目录自动生成图集与 manifest）、9-slice 边距说明落地、压缩与缓存策略；新增资源后 `check:pack` ≤4MB | `tools/assets/build_atlas.mjs`（纯 Node PNG 编解码，零依赖）扫描 `assets/p20/{icons,illustrations,ui9}` 生成内容寻址图集 + `assets/p20/manifest.json`；`ui9/insets.json` 四边距校验并进入 manifest `nineSlice`；`js/p20atlas.js` 提供 `drawFrame/draw9Slice`；源目录不进包、图集哈希文件名永久缓存 | `evidence/atlas-check.json`、`evidence/atlas-runtime.json`、`evidence/add-asset-pack.txt`、`docs/art/P20/资源管线与9-slice.md` |
| 2 | 最多 2 个可商用中文字体家族（标题+正文）、子集化脚本、常用/生僻字覆盖、体积目标与缺字检测命令 | 标题 `NuChao Serif`（Noto Serif CJK SC Bold 子集，SIL OFL 1.1）+ 正文 `NuChao Sans`（Noto Sans CJK SC Regular 子集）；`tools/fonts/extract_charset.mjs` 抽字表、`build_fonts.py` 子集化、`check_fonts.mjs` 缺字检测（Node 零依赖） | `evidence/fonts-check.txt`、`evidence/fonts-check.json`、`evidence/missing-glyph-demo.txt` |
| 3 | 冷启动/首屏/战斗 FPS 内存/切页耗时；新增全屏模糊/多层叠加有低画质降级；P19 rc1 基线对比表 | `tools/perf/p20_10_perf.py` 同机同视口同种子复跑基线与改后；`js/postfx.js` 新增 `BackdropFX`（low 1 层无模糊 / mid 2 层无模糊 / high 预烘焙模糊快照；`reduceFx` 强制 low）；`tools/checks/p20_10_guards.mjs` 守卫 | `evidence/perf-baseline.json`、`evidence/perf-after.json`、`evidence/release-check-ci.txt` |
| 4 | 6 屏×3 视口截图对比 + ≥1 故意回退触发失败；写进 `npm test` 或独立脚本 | `tools/ui_snapshots/run.py` + 18 张基线入库；固定种子/字体/图片就绪/PRNG 后 18/18 逐像素 0 差异；`--self-test` 注入标题右移 48px 触发失败；`npm test` 已串联 | `evidence/snapshots-result.json`、`evidence/snapshots-selftest.txt` |
| 5 | 旧资源清理：列出并删除未使用旧素材、废弃 UI、开发文件；删除前后包体对比 | 删除 11 个未使用/退役图标（32,179 B，同步从 `js/images.js` 移除）；压缩 7 张旧图释放 132,967 B；删除 6 份根目录旧报告（不在包内）；`dead_audit`/`pack-audit` 同步更新 | `evidence/pack-after.json`、§6 表 |
| 6 | 干净 clone 可完整构建；无「只在作者机器上」的字体/图集 | 字体、图集、manifest、基线全部入库；从提交 `5b44925` 干净 clone 后 `npm test`、`release:check:ci` 均 PASS | §7、`evidence/release-check-ci.txt` |

## 2. 资源管线用法

```bash
npm run assets:build      # 扫描 assets/p20 自动生成图集与 manifest（清理旧哈希图集）
npm run assets:check      # CI 校验源素材/manifest/图集字节一致（当前 6 帧 / 3 图集 / 3 个 9-slice）
npm run assets:runtime    # 浏览器实测 drawFrame / draw9Slice 与未知帧回退
```

约定（详见 `docs/art/P20/资源管线与9-slice.md`）：
- `assets/p20/icons/*.png` → 帧 `icons/<name>`；`illustrations/*.png` → `illustrations/<name>`；`ui9/*.png` → `ui9/<name>`。
- 9-slice：`assets/p20/ui9/insets.json` 为 `{"<name>":[left,top,right,bottom]}`，脚本强制 `left+right < w`、`top+bottom < h` 并写入 manifest 的 `nineSlice`（含 `minWidth/minHeight`）；运行时 `atlas.draw9Slice(ctx, id, x, y, w, h)` 四角固定、四边/中心拉伸。
- 压缩/缓存：源图标 PNG8-256 ≤4KB、插画 ≤20KB；图集 PNG 8-bit RGBA + zlib level 9 + 2px padding；图集文件名 `atlas_<group>.<sha8>.png` 内容寻址，可 `Cache-Control: public, max-age=31536000, immutable`；manifest 短缓存；运行时 `Images.ensureP20()` 按需加载，失败 no-op 回退，不阻塞首帧。
- 源目录 `assets/p20/{icons,illustrations,ui9}` 已从发布包排除，包内仅 `manifest.json` + 3 张哈希图集（共 1.6KB）；新增资源经 `assets:build` 自动入图集。`evidence/add-asset-pack.txt` 记录了新增 1 个图标后：帧 6→7、`ATLAS CHECK: PASS`、`PACK CHECK: PASS`（3.92 MB ≤4 MB），已回退为交付状态。

## 3. 字体与缺字结果

| 用途 | 家族 | 来源/许可 | 文件 | 实际/目标 |
|---|---|---|---|---:|
| 标题 | `NuChao Serif` | Noto Serif CJK SC Bold 子集 / SIL OFL 1.1 | `assets/fonts/nuchao-serif-title.woff2` | 56,312 B / ≤120KB |
| 正文 | `NuChao Sans` | Noto Sans CJK SC Regular 子集 / SIL OFL 1.1 | `assets/fonts/nuchao-sans-body.woff2` | 235,212 B / ≤250KB |
| 合计 | — | 许可见 `assets/fonts/OFL.txt` | — | **291,524 B / ≤360KB** |

- 字表：`tools/fonts/extract_charset.mjs` 扫 `game.js + js/**/*.js` 字符串字面量（data/config/图鉴/文案，跳过注释），得 **1,634 字符（CJK 1,493）**。
- 常用/生僻：按 GB2312 与 CJK 范围分类，常用 **1,614**、生僻/二级及扩展 **20**（样本：`孢弩掰昵洇渲漩瞭簌艉艏豚鮟鱇鲈鲨鲱鳍鳗黏`）。
- 覆盖结果：正文子集覆盖全字表，标题子集覆盖 ASCII/标点 + 高频 200 字 + 标题硬样本（379 字）；**并集缺字 0，标题硬样本缺字 0**；标题缺字自动回退正文家族（`js/fonts.js` 栈），不出现方框。
- 集成：`preview.html` 加两段 `@font-face`；`js/theme.js` 使用 `js/fonts.js` 的标题/正文字体栈；`ensureFonts()` 仅在平台存在 `tt.loadFont` 时尝试，失败/不支持静默回退系统字体栈。
- 命令与演示：`npm run check:fonts` → **FONT CHECK: PASS**；`node tools/fonts/check_fonts.mjs --text "新文案：鱼群与演化"` 实测报 `缺字 1：演`（`evidence/missing-glyph-demo.txt`，证明检测可抓到未入表新字）；`npm run fonts:build` 重新抽表+子集（需本机 Noto CJK；已入库产物不需要重跑）。

## 4. 性能基线对比（P19 rc1 vs P20-10）

口径：同机 headless Chrome + SwiftShader（软件渲染，绝对 FPS 低是环境所致，只用于同机相对对比），同 seed（冷启 `scan0`、战斗 `scan11`），同视口/同 tier=high；脚本 `tools/perf/p20_10_perf.py`。

### 4.1 冷启动与首屏（960×540，2 次取中位）

| 指标 | P19 rc1 基线 | P20-10 | 变化 |
|---|---:|---:|---:|
| DOMContentLoaded | 221.0 ms | 203.0 ms | -8.1% |
| 主菜单可交互 | 470.6 ms | 417.5 ms | -11.3% |
| 首帧（2×rAF） | 506.5 ms | 458.8 ms | -9.4% |
| 世界烘焙完成 | 1921.5 ms | 1851.9 ms | -3.6% |

### 4.2 战斗 FPS / 内存（满武器满进化 + 风暴 + BOSS，120 帧 update+render，单位 FPS）

| 视口 | 基线 fps / frame p50 / p95 / heap | P20-10 fps / frame p50 / p95 / heap | 结论 |
|---|---|---|---|
| 1280×720 | 1.2 / 811.2 / 888.1 ms / 12.2 MB | 1.2 / 812.1 / 859.3 ms / 12.2 MB | 持平（p95 降 28.8ms） |
| 960×540 | 2.3 / 430.5 / 457.7 ms / 12.1 MB | 2.3 / 434.0 / 460.9 ms / 12.2 MB | 持平（噪声内） |
| 390×844 | 3.6 / 275.9 / 301.3 ms / 12.1 MB | 3.6 / 279.1 / 297.2 ms / 12.1 MB | 持平（噪声内） |

### 4.3 切页 render 耗时（960×540，各 30 次 render，avg ms）

| 屏幕 | 基线 | P20-10 | 变化 |
|---|---:|---:|---:|
| 主菜单 menu | 430.01 | 435.64 | +1.3% |
| 升级三选 levelup | 428.96 | 434.57 | +1.3% |
| 战斗 HUD hud | 433.56 | 437.20 | +0.8% |
| 结算 result | 436.67 | 435.18 | -0.3% |
| 船坞 shipyard | 426.52 | 429.61 | +0.7% |
| 海图 worldmap | 0.93 | 1.15 | +0.22ms |

> 基线工作树（`p19-rc1`）未跑 P20-10 回归脚本时切页约 430ms 主要由软件渲染 `render()` 决定；改后偏差 ≤1.3%，属同机抖动。

### 4.4 全屏模糊/多层叠加降级

`js/postfx.js` 新增 `BackdropFX` + `BACKDROP_TIERS` / `resolveBackdropTier`：

| 档位 | 层数 | 模糊 | 实现 |
|---|---:|---|---|
| low（含 `reduceFx`） | 1 | 否 | 仅纯色遮罩，无渐变/无 filter/无快照 |
| mid | 2 | 否 | 纯色 + 1 层渐变压暗 |
| high | 3（有缓存时） | 是（缓存） | 打开面板时 `prepare()` 一次 1/4 降采样模糊快照；不支持 `ctx.filter` 或无快照自动退回 ≤2 层无模糊 |

- 浏览器实测（`evidence/perf-after.json.backdrop_guard`）：`low={layers:1,blur:false}`、`mid={layers:2,blur:false}`、`high={layers:3,blur:true,cached:true}`、`reduceFxTier=low`；基线无此入口（`present:false`）。
- 守卫 `tools/checks/p20_10_guards.mjs`：静态扫描 `js/**/*.js` 禁止在 `postfx.js` 之外出现 `ctx.filter='blur(...)'`，并断言 low/mid 层数与无 canvas 时 high 回退；已进 `npm test`。

## 5. 三视口 UI 快照回归

- 覆盖：**6 屏**（主菜单、升级三选、HUD、结算、船坞、海图）× **3 视口**（1280×720 / 960×540 / 390×844）= **18 张**。
- 脚本：`tools/ui_snapshots/run.py`；基线 `tools/ui_snapshots/baseline/*.png`；确定性措施：等待 `document.fonts.ready`/两套字体加载、图片全部 ready、停止主循环、固定 `Math.random` 种子、固定时间/武器/三选卡/结算/海图状态。
- 判定阈值：差异像素（通道差>16）占比 ≤0.15%，平均通道差 ≤0.8。
- 结果：`npm run test:snapshots` → **18/18 PASS，changed=0.0000% mean=0.000**（`evidence/snapshots-result.json`），clean clone 复跑一致。
- 故意回退：`--self-test` 先确认正常 960×540 菜单 PASS，再注入「标题右移 48px」→ **changed=1.5093% mean=1.829 → 判定失败**；`--inject-regression` 同注入按回归流程返回退出码 1（`evidence/snapshots-selftest.txt`）。
- 已写入 `npm test`（`build-gate --skip-sim` + `check:text` + `assets:check` + `check:fonts` + `check:p20-guards` + `check:pack` + `test:snapshots` + `test:snapshots:self`）。

## 6. 旧资源清理与包体前后

### 6.1 删除的未使用旧素材/废弃 UI（同步从 `js/images.js` 移除登记）

| 文件 | 字节 | 原因 |
|---|---:|---|
| `assets/icons/evo_harpoon.png` | 2,137 | 退役进化卡面（无卡片/图鉴引用） |
| `assets/icons/evo_lantern.png` | 2,417 | 同上 |
| `assets/icons/evo_dolphin.png` | 2,645 | 同上 |
| `assets/icons/evo_seagull.png` | 2,222 | 同上 |
| `assets/icons/evo_thunderhead.png` | 2,318 | 同上 |
| `assets/icons/evo_charge.png` | 2,275 | 同上 |
| `assets/icons/evo_vortexAnchor.png` | 2,272 | 同上 |
| `assets/icons/rarity_common.png` | 3,616 | 稀有度边框未被任何绘制路径使用 |
| `assets/icons/rarity_rare.png` | 3,674 | 同上 |
| `assets/icons/rarity_epic.png` | 4,157 | 同上 |
| `assets/icons/rarity_legendary.png` | 4,446 | 同上 |
| **合计** | **32,179** | |

另删除 6 份根目录旧报告开发文件：`REPORT_P18-D5.md`、`REPORT_P19-04.md`、`REPORT_P19-05.md`、`REPORT_P19-07.md`、`REPORT_P19-08.md`、`REPORT_P19-09.md`（均为 `.md`，原本被 `*.md` 排除、不影响包体；保留 git 历史）。`assets/sprites/fx_hit_1~3.png` 按 P18-D4 既有记录（`?fxtest` 对照用且已被打包忽略）保留，未计入包体。

### 6.2 旧图有损压缩（体积/视觉平衡）

| 文件 | 前 | 后 | 节省 |
|---|---:|---:|---:|
| `assets/keyart.jpg` | 129,711 | 87,813 | 41,898 |
| `assets/keyart_1024.jpg` | 60,911 | 35,448 | 25,463 |
| `assets/icons/evacuate.png` | 27,138 | 6,729 | 20,409 |
| `assets/covers/cover_coop.png` | 26,336 | 12,358 | 13,978 |
| `assets/covers/cover_endless.png` | 25,108 | 11,793 | 13,315 |
| `assets/covers/cover_story.png` | 22,859 | 9,023 | 13,836 |
| `assets/tex/sand_ground.jpg` | 48,049 | 43,981 | 4,068 |
| **合计** | — | — | **132,967** |

### 6.3 包体前后（`check:pack` 实算 + `tools/pack-audit.mjs`）

| 口径 | 文件数 | 字节 | MiB | 说明 |
|---|---:|---:|---:|---|
| P19 rc1 基线 | 269 | 3,955,077 | 3.772 | 上限 4 MiB |
| 仅旧资源删除+压缩（计算值） | 258 | 3,789,931 | 3.614 | 释放 165,146 B（32,179 + 132,967） |
| **P20-10 最终（含字体+图集+脚本运行时）** | **267** | **4,106,680** | **3.916** | **PASS，余量 87,624 B（0.084 MiB），gzip 1.984 MiB** |

最终包体积构成：`.js 2.81MB/113`、`.png 0.66MB/142`、`.woff2 0.28MB/2`、`.jpg 0.16MB/3`、`.json 0.01MB/4`。`pack-audit` 未用素材 0、无违规。

## 7. 干净 clone 可构建

从提交 `5b44925` 用 `git clone -b deliver/P20-10 --single-branch` 克隆到 `/tmp/clean-p20-10` 后：

```text
$ npm test
PASS 语法门禁(113 文件/290 import) · 文案 33/0 · ATLAS CHECK PASS(6 帧/3 图集/3 9-slice)
FONT CHECK PASS(0 缺字) · P20 GUARDS PASS · PACK CHECK PASS(267 文件/3.92MB)
SNAPSHOT REGRESSION PASS(18 张) · SNAPSHOT SELF-TEST PASS
exit=0

$ npm run release:check:ci
[PASS] 语法门禁 · [PASS] 文案数值门禁 · [PASS] server 测试 · [PASS] 打包裁剪门禁 · [PASS] 降级/注入断言(5 项)
RELEASE CHECK: PASS(5 项)  （模拟器重编译与 console 扫描按 --skip-sim 未验证，与既有环境一致）
```

- 字体（`assets/fonts/*.woff2`、`OFL.txt`）、图集（`assets/p20/atlas/*.png`）、`manifest.json`、18 张快照基线均已入库；干净 clone 不需要作者机器的系统字体或图集缓存即可校验/运行。重新跑 `fonts:build` 才需要系统 Noto CJK（命令与前提已写入文档）。
- 说明：`tools/checks/p20_10_guards.mjs` 已进 `npm test`；`tools/dead_audit.mjs` 中 `LEGACY_BOSS` 两处为 p19-rc1 基线既有问题（本次未改 `js/content.js`），本次新增模块可达性 PASS。

## 8. 推送状态与 `git ls-remote` 证明

- 本地分支：`deliver/P20-10`（含提交 `5b44925` 及后续报告提交）。
- 推送尝试：`git push -u origin deliver/P20-10` 返回 **`remote: Invalid username or token. Password authentication is not supported for Git operations.`**；GitHub API 校验同一 PAT 返回 **401 `Bad credentials`**。按“403/鉴权失败立刻停手走 bundle”约定，未继续重试/未改远端。
- `git ls-remote origin refs/heads/deliver/P20-10`（公开仓库读取，未使用鉴权）：**无输出**（远端尚无该分支），退出码 0，见 `evidence/git-ls-remote.txt`。
- 交付 bundle：见任务工作区根 `deliver-P20-10.bundle`（增量 bundle，先决条件 tag `p19-rc1`；含 `refs/heads/deliver/P20-10` 全部提交与证据），主线可直接：

```bash
git fetch /path/to/deliver-P20-10.bundle deliver/P20-10:deliver/P20-10
```

## 9. 复跑命令

```bash
npm test                                  # 全量：门禁+字体+图集+守卫+包体+18 张快照+自测
npm run assets:build && npm run assets:check && npm run assets:runtime
npm run fonts:build && npm run check:fonts
python3 tools/ui_snapshots/run.py --self-test
node tools/fonts/check_fonts.mjs --text "任意新文案"
npm run perf:p20-10                       # 与 perf-baseline.json 对照（同机）
node tools/pack-audit.mjs --json docs/handoff/P20-10/evidence/pack-after.json
```
