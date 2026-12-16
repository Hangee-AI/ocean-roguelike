# P18-E5 · 动效、镜头与画面质量 交付报告

- 任务：P18-E5「动效、镜头与画面质量」（《怒潮孤帆》P18 总攻任务书）
- 仓库：`Hangee-AI/ocean-roguelike`
- 基线：`main @ 28244a0`（本卡实际 fetch 后 HEAD；任务书写的 28244a0 未变）
- 交付分支：`deliver/P18-E5`
- 交付 HEAD：以 `git log -1 --oneline deliver/P18-E5` 为准（报告随最终提交入库）
- 状态：功能/门禁/浏览器实拍全绿；真机、抖音模拟器重编译、5 人盲测 = **BLOCKED**（无 AppID / `douyinide` / 真人，见 §6）；远端 push 凭据 401 = **BLOCKED_AUTH**，按约定以共享盘 bundle 交付（见 §7）

---

## 1. 改了什么

| 文件 | 改动 |
|---|---|
| `js/settings.js` | 新增持久化设置：`quality`（`auto/high/mid/low`）、`reduceShake`（降低震动）、`reduceFx`（降低特效）；旧档缺字段自动补默认值/夹取；`cycleQuality()` / `qualityLabel()` |
| `js/menu.js` | 设置面板「视觉显示」新增 3 行（共 11 行），排版改为按分组/行数动态计算，960×540 / 390×844 / 320×568 不溢出、不压「完成」；点行循环/开关即时生效；船坞购买成功新增底部 `解锁/升级` 滑入横幅（0.2s ease-out，2.1s 淡出）；修复 `main` 既有 S0：`_layoutShipViewer` 宽横屏分支缺 `gap/ch` 导致 1280×720 启动 `ReferenceError` 白屏 |
| `js/game.js` | 构造顺序调整：先建 `Settings` 再定档位；`_scaleForTier/_dprCapForTier/_setRenderScale/_applyPresentationSettings` 统一三档运行时切换（分辨率缩放、DPR 上限、特效/粒子/后处理/海面档、尾迹上限、镜头震动）；`降低特效` 锁定 `vfx.autoQuality=false` 防止帧预算自动升档；设置订阅即时应用；无 WebGL 时 `SeaGL` 失败不抛错并走 `_renderSea2D`；关键演出点击跳过入口；进局 0.36s 淡入（仅局内）；雾中灯塔/海鸟/海洋雪/水面碎光随档位/降低特效降级；尾迹渲染升级；`_showRunIntro` / `_bossEntrance` 演出时长收口 |
| `js/seagl.js` | 取不到 WebGL / shader 编译失败返回 `ok=false` 空壳（兼容 B1-6），`render/_setup/_uploadOnce` 空上下文安全返回；`setTier` 由 low 升回 high 时重置 `_low`（此前只置 true 不回落） |
| `js/camera.js` | 新增 `setShakeScale(scale)`：`降低震动` 时震屏/后坐/缩放脉冲归零（定时衰减逻辑不变，零回退路径开销） |
| `js/hud.js` | 演出时长契约：开局引入 4.2→2.8s、进化 2.4→1.8s、BOSS 上涌 3.4→2.4s、暴怒 1.7→1.4s；暗场压暗减一档（BOSS 扇形预警/战斗更可读）；底部「点击任意处跳过」提示；`skipCutscene()`；BOSS 标题微震受「降低震动」控制；残留 2 处 `fillText` 改整像素吸附 |
| `js/result.js` | 「本局收获/解锁」细字 0.2s 自下浮入（旧只有淡出）；`_noticeAge` 随 `open/close/flashNotice` 重置 |
| `js/ship.js` | 帆受风：读 `sea.gust` 驱动帆腹鼓起与帆缘/桅旗抖动（纯表现，不改航速/浪推） |
| `js/sealife.js` | 氛围鱼群绕群心缓慢打旋（成员偏移随 spin 旋转）、尾摆/体型呼吸增强；水母/巨影保留 |
| `js/worldmap.js` | 51 处 `ctx.fillText` 统一走整像素吸附 `snapText()`，消除半像素重影 |
| `js/actions.js` | 9 处 `ctx.fillText` 同样改 `snapText()` |
| `js/menubg.js` | 新增 `setTier()`：运行时切换画质即时重建菜单预烘焙层 |
| `preview.html` | 开发垫片 `pixelRatio` 上限 2→3，用于本地 DPR3 清晰度实拍（`preview.html` 不进发布包） |
| `tools/regress/run.py` | 新增 `[3.6] 画面质量与演出（P18-E5）` 共 37 项 + `--only e5`；`open_page` 支持 `context_kwargs`（DPR3 上下文） |
| `tools/perf/p18_e5_probe.py` | 三视口 + 三档 + DPR3 最重场景（vortex 166s + 风暴 + BOSS + 满武器满进化 + 120 帧）帧时间/粒子/内存/启动探针 |
| `tools/perf/p18_e5_clarity.py` | 同机同视口 DPR3 主菜单标题固定裁切锐度（Laplacian 方差）前后对比 |
| `tools/perf/p18_e5_capture.py` | 逐帧采样（12fps × 2.0~2.2s）→ VP8 webm + JPG 静帧矩阵，新旧同脚本同视口同路径 |
| `docs/perf/presentation-quality.md` | 三档画质表、降级选项、无 WebGL 兜底、演出契约、性能/分包口径 |

**未改动**：`js/config.js`、`js/content.js`、武器/敌人/地图生成/掉落/伤害判定、`js/pixelfx/**`、存档结构、联机逻辑、`assets/**`（0 新增素材）、运行时依赖（0 新增）。

---

## 2. 改前 → 改后指标

> 环境：同机 Chrome 157 无头（SwiftShader 软光栅），同种子 `scan11`（vortex 图），同风格切换路径（`_worldStyle` 强制模板 → 重烘 → 开局），同探针脚本 `tools/perf/p18_e5_probe.py`。原始 JSON：`docs/handoff/p18-e5/perf-before.json` / `perf-after.json`。
> **基线说明**：`main @ 28244a0` 在 1280×720 下因 `_layoutShipViewer` 缺 `gap/ch` 启动即抛异常（本卡已修）；为取得 1280×720 可比数据，基线 worktree 仅应用了这 1 行启动修复，其余代码保持 main 原样（不影响 960×540/390×844 路径，后者基线未走该分支）。

### 2.1 清晰度（可量化）

| 项 | 改前 | 改后 | 变化 |
|---|---|---|---|
| 390×844 @ DPR3 高画质有效 DPR | 2.0（画布 780×1688） | **2.5**（画布 975×2110） | 线性 +25%，像素 +56% |
| 主菜单标题固定裁切 Laplacian 方差（同 1170×2532 实拍） | 161.55 | **246.52** | **+52.6%** |
| 裁切区灰度标准差 | 41.72 | 41.97 | 同内容对照 |
| 半像素文字绘制点（非 helper） | worldmap 51 / actions 9 / hud 2 | **0 / 0 / 0** | 全部整像素吸附 |

证据：`docs/handoff/p18-e5/clarity-before.json`、`clarity-after.json`、`matrix/clarity/{before,after}-menu-dpr3.jpg`。

### 2.2 三视口最重场景帧时间 / 粒子 / 内存 / 启动

| 配置 | 帧 avg ms (前→后) | 帧 p95 ms (前→后) | fps (前→后) | 启动 worldReady ms (前→后) | 纹理内存 MB (前→后) | vfx 活跃 / fx 项 / 尾迹 (后) |
|---|---|---|---|---|---|---|
| 1280×720 high | 811.7 → **798.2** (-1.7%) | 848.8 → **814.8** (-4.0%) | 1.2 → 1.3 | 2550.8 → 1739.8 | 20.09 → 19.00 (-5.4%) | 178 / 9 / 40 |
| 960×540 high | 431.6 → **431.2** (-0.1%) | 452.7 → **448.7** (-0.9%) | 2.3 → 2.3 | 1785.7 → 1270.0 | 16.17 → 15.64 (-3.3%) | 295 / 7 / 78 |
| 390×844 high | 283.2 → **276.7** (-2.3%) | 308.6 → **288.1** (-6.6%) | 3.5 → 3.6 | 1510.7 → 1161.3 | 20.22 → 20.22 (0%) | 310 / 9 / 78 |
| 960×540 mid | 304.7 → **303.4** (-0.4%) | 349.8 → **324.7** (-7.2%) | 3.3 → 3.3 | 1478.9 → 1158.3 | 17.42 → 16.05 (-7.9%) | 205 / 5 / 76 |
| 960×540 low | 185.3 → **181.5** (-2.1%) | 197.8 → **189.3** (-4.3%) | 5.4 → 5.5 | 1190.6 → 1033.1 | 12.31 → 12.31 (0%) | 82 / 3 / 19 |
| 390×844 high @DPR3 | 1075.7 → 1683.1 (+56.5%) | 1105.7 → 1711.5 (+54.8%) | 0.9 → 0.6 | 2566.2 → 3637.2 | 27.76 → 33.41 (+20.4%) | 226 / 7 / 78 |

口径说明：
- 无头 SwiftShader 帧率极低（绝对 fps 1.2~5.5 仅用于同环境相对比较，不代表真机）；三视口/三档全部 **不劣于基线**（帧 avg ±2% 内、p95 下降 0.9~7.2%）。
- 启动绝对值受本地静态服务/OS 缓存影响有波动，六组均未高于本卡旧值；DPR3 组因像素数 +56% 启动/内存同比例上升（+41.7% / +20.4%），这是“更清晰一档”的代价。
- 粒子：新场景加入了环境动效与尾迹升级，vfx 活跃数在 960×540 high 由 201→295（在 720 上限 / 260 低档上限内；`降低特效` 后锁 0 档、尾迹上限 180）。
- 内存：探针 `memStats()` 的纹理/离屏画布估算（含 main/gl/world/seabed/watertile/fx/minimap）；JS 堆 10.2~11.0MB 前后一致（±0.2MB）。
- **D3 目标**：本环境无法跑真机 55fps/5 分钟/冷启动 <3s 验收；浏览器代理下三档无可测回退，**真机 D3 门禁仍 BLOCKED**（见 §7）。`390×844@DPR3` 属于“清晰优先”，如真机高画质发热/掉帧，设置面板可即时切「中/低」或勾「降低特效」。

### 2.3 包体与分包

| 项 | 改前（main 实测） | 改后（deliver/P18-E5） |
|---|---|---|
| `check:pack` 打包文件/体积 | 256 文件 / 3.16MB（P17 基线 `FAIL: 混入 .gitignore`） | 256 文件 / **3.18MB**（同一基线 FAIL 不变） |
| `.js` 体积 | 2.06MB / 99 | 2.07MB / 99 |
| 新增素材/依赖 | — | 0 图片 / 0 音频 / 0 npm 依赖 |

**与 D3 的分包决定（E5 侧）**：本卡只增约 20KB JS，无新增素材/依赖，主包余量仍按 P17 基线记录；**不建议因 E5 单独分包**，整包是否拆包由 D3 根据最终包体统一裁定。

---

## 3. 任务卡逐条自评

| 条款 | 结论 | 证据 |
|---|---|---|
| 1. 画面质量：DPR/分辨率与字体清晰度 | **PASS** | 高画质 DPR 2.5 / 中 2 / 低 1.5；UI 始终原生 DPR、世界层独立降采样；整像素吸附补齐；Laplacian 锐度 +52.6% |
| 1. 海面/灯塔/鱼群/帆/尾流环境动效 | **PASS**（浏览器实拍；真机主观待测） | 海面 GL/2D 兜底；灯塔光束呼吸+塔基水纹；SeaLife 鱼群打旋/尾摆；Ship 帆吃 gust；船头/船尾泡沫重绘；5 图矩阵 + 新旧对比 |
| 1. Boss 入场 / 进化变形 / 升级 / 结算 / 解锁转场 | **PASS** | BOSS 5 图入场矩阵；进化/升级/结算/解锁各 1 段+静帧；结算解锁细字浮入、船坞解锁横幅、进局淡入 |
| 1. 关键演出可跳过，单次遮挡 ≤ 约定时长 | **PASS** | 引入 2.8s / 进化 1.8s / BOSS 2.4s / 暴怒 1.4s；`Hud.skipCutscene()` + 点击任意处；暗场减淡；回归 4 项覆盖 |
| 2. 质量档高/中/低三档 + 降级项 | **PASS** | 见 §1/§2.2；特效/粒子/镜头震动/分辨率缩放/后处理/海面细节全可降 |
| 2. 低端/无 WebGL 路径可玩 | **PASS**（浏览器免 WebGL 上下文实跑至结算） | `SeaGL ok=false` 空壳 + `_renderSea2D`；回归 `E5 无 WebGL` 4 项 |
| 2. 提供「降低震动 / 降低特效」选项 | **PASS** | 设置面板视觉显示组 2 行；持久化；即时生效；回归覆盖 |
| 3. 三视口最重场景帧时间/粒子/内存/启动前后对比 | **PASS**（浏览器代理；真机 BLOCKED） | §2.2 表 + `perf-before/after.json` |
| 3. 不能跌破 D3 目标；与 D3 决定分包 | **部分 BLOCKED**（真机 D3 无设备）；浏览器代理三档无回退，分包结论“本卡不需要分包” | §2.2/§2.3 |
| 4. 录屏矩阵：5 图 / 5 BOSS / 进化+升级+结算各 1 段；新旧对比；色弱 + 低特效各 1 份 | **PASS**（浏览器实拍 16 项 × 新旧；真机录屏 BLOCKED） | `docs/handoff/p18-e5/matrix/`：clips/ 32 个 webm、stills/ 32 jpg、compare/ 16 张并排、manifest-new/old.json |
| 验收：画质提升可量化（清晰度、帧率、内存、加载） | **PASS**（清晰度 +52.6%；帧/内存/加载不劣于基线；DPR3 代价如实列明） | §2.1/§2.2 |
| 验收：不影响 BOSS 预警和弹幕可读性 | **PASS**（暗场压暗降低、时长缩短、可跳过；BOSS 扇形预警绘制未改） | 新旧 BOSS 静帧对比；BOSS 入场暗场 alpha 0.26/0.62/0.86 → 0.16/0.44/0.68 |
| 验收：不新增引擎依赖 | **PASS** | 无 npm 依赖、无外部库、无新素材；仅 Canvas/WebGL/既有模块 |

---

## 4. 复跑命令与门禁结果

```bash
cd ocean-roguelike
npm run check:text
node tools/build-gate.mjs --skip-sim
npm run test:regress          # 或 python3 tools/regress/run.py --only e5
npm run check:pack
node tools/release-check.mjs --skip-sim   # 可选
# 性能/清晰度/矩阵复跑
python3 tools/perf/p18_e5_probe.py --root . --label after --out docs/handoff/p18-e5/perf-after.json
python3 tools/perf/p18_e5_probe.py --root /workspace/baseline-e5 --label before --out docs/handoff/p18-e5/perf-before.json
python3 tools/perf/p18_e5_clarity.py --root . --tag after --out docs/handoff/p18-e5/clarity-after.json
python3 tools/perf/p18_e5_capture.py --root . --tag new --out-dir docs/handoff/p18-e5/matrix
```

### 4.1 门禁原始结果

```text
$ npm run check:text
文案数值检查：33 项，失败 0 项。全部与 config 一致。

$ node tools/build-gate.mjs --skip-sim
[1/4] 语法解析 104 个文件 通过
[2/4] 模块图 104 个文件 / 240 条本地 import，缺失 0
[3/4] 重编译 SKIPPED（--skip-sim，模拟器未验证）
[4/4] console 扫描 SKIPPED（--skip-sim）
BUILD GATE: PASS

$ python3 tools/regress/run.py
通过 364 项，失败 0 项      # 基线 327/0 + 本卡 37 项；详细见 regress-full.txt

$ python3 tools/regress/run.py --only e5
通过 37 项，失败 0 项

$ npm run check:pack
[FAIL] 发布包混入非运行时文件：.gitignore
发布包：256 文件 · 3.18 MB（上限 4.00 MB）
体积构成：.js 2.07MB/99  .png 0.87MB/148  .jpg 0.23MB/3  .json 0.00MB/3  (none) 0.00MB/2
```

说明：`check:pack` 的 `.gitignore` 混入失败是 P17 既有基线（主包 256 文件/3.18MB，仍 <4MB 上限），不计回退；本卡未改 `project.config.json` 打包裁剪规则。`build-gate` 无 `douyinide` 环境按 CI 口径 `--skip-sim`，模拟器/真机重编译标注 BLOCKED。日志：`docs/handoff/p18-e5/{check-text,build-gate,regress-full,regress-e5}.txt`。

### 4.2 证据目录

```
docs/handoff/REPORT_P18-E5.md
docs/perf/presentation-quality.md
docs/handoff/p18-e5/
  check-text.txt / build-gate.txt / regress-full.txt
  perf-before.json / perf-after.json
  clarity-before.json / clarity-after.json
  matrix/
    clips/{old,new}-<item>.webm   # 16 项 × 新旧
    stills/{old,new}-<item>.jpg
    compare/compare-<item>.jpg     # 旧|新 并排
    clarity/{before,after}-menu-dpr3.jpg
    manifest-old.json / manifest-new.json / compare-index.json
```

矩阵 16 项：`map-lagoon/strait/isles/abyss/vortex`、`boss-reef/ice/village/graveyard/trench`、`evolve`、`levelup`、`result`、`colorblind`、`lowfx`、`unlock`。
说明：片段由真实游戏 `update()/render()` 逐帧输出（12fps×2.0~2.2s）再用 ffmpeg 合成为 webm，避免无头 SwiftShader 只有 1~4fps 时把 2 秒片段录成 60 秒；新旧使用同一脚本同一视口（960×540）同一模板路径。`old-lowfx` 因旧版没有 `reduceFx` 设置，按旧版既有 `?tier=low` 低画质档做对照（manifest 已记录）。

---

## 5. Pass-2：改了什么 / 还差什么

### 5.1 Pass-2 主动找差距后修掉的

1. **S0 启动白屏（1280×720）**：对照三视口实拍时发现 `main` 在宽横屏 `_layoutShipViewer()` 的 `else` 分支引用未定义的 `gap/ch`，页面 `ReferenceError` 直接启动失败；已补 `const gap = 10, ch = 56`，并把设置面板改成按行数动态排版（11 行在 960×540 / 390×844 / 320×568 实拍无溢出）。
2. **结算页被进局淡入盖黑**：第一版把 0.36s 淡入画在所有场景，实测 `result` 静帧整屏发黑（开局 0.36s 内结算/测试直结时触发）；改为 `scene === 'game'` 才绘制，重拍结算静帧正常。
3. **DPR3 性能/内存代价过高**：第一版高画质 DPR 上限 3.0，探针实测 390×844@DPR3 纹理由 27.76→40.31MB、帧耗 +126%；回调为 **2.5**（清晰度仍 +52.6%，内存 +20.4%、帧耗 +56.5%），并在报告中如实列出代价与切档方式。
4. **降低特效会被自动升档**：`vfx._adaptBudget` 4 秒快帧后会自动把 quality 升回去；`_applyPresentationSettings` 现在在 `reduceFx`/显式档位下锁 `autoQuality=false`，仅「自动」档允许自适应。
5. **旧版 `seagl.setTier` 回不到高档**：原实现只 `if (low) _low=true`，低→高会残留降级；改为 `_low = tier === 'low'`，保证三档运行时切换可逆。
6. **截图矩阵质量**：第一版 levelup 静帧取在点击之后（拍到空场）、result 拍到黑场、unlock 拍到“遗物不足”（购买走 `_load()` 从磁盘重读）；分别改为按项取帧时机、修淡入场景、用 `addRelics()` 落盘，并补了 `unlock` 第 16 项与 BOSS/进化/色弱/低特效提示。
7. **清晰度指标口径**：第一次 Laplacian 对比用了不同行数的设置面板（新 11 行 vs 旧 8 行），不公平；改为两边完全相同布局的主菜单标题固定裁切（1170×2532 同尺寸截图），得到 +52.6%。
8. **可读性再平衡**：BOSS/进化暗场压暗下调一档，避免遮住 BOSS 扇形预警/弹幕；演出缩时并加常驻「点击任意处跳过」提示，底部不压战斗中心。

### 5.2 还差什么 / 残留

- **真机 D1~D4 性能矩阵**（55fps/5 分钟/冷启动 <3s/发热/内存曲线 + DPR3 高画质真机表现）：无真机、无 AppID，**BLOCKED**；当前只有同机 Chrome 无头代理数据，不能替代真机。
- **抖音模拟器重编译与真机录屏**：本环境无 `douyinide`、`project.config.json` AppID 为占位；`build-gate` 按 CI 口径 `--skip-sim`。矩阵中的 webm 为浏览器逐帧实拍，**不是平台录屏**。
- **5 人盲测/主观画质验收**（是否愿意给玩家看、动效是否过度、色弱模式实际可辨）：需真人，**BLOCKED**。
- **D3 整体分包方案**：E5 侧数据已给（无新素材、+20KB JS、主包 3.18MB，P17 `.gitignore` 基线 FAIL 不变）；最终是否拆包由 D3/发布门禁拍板。
- **既有已知项不在本卡**：`check:pack` 因 `.gitignore` 混入失败属 P17 基线（B2-22 分支已另行修复）；`release:check` 的打包裁剪步骤同样会报该基线项。
- 浏览器无头 SwiftShader 无法代表真机 GPU 的 `watertile/seabed` 上传与 GL 帧耗时；真机若在 `high` 档发热，优先用设置「中」或「降低特效」。

---

## 6. BLOCKED 清单

| 项 | 原因 | 处理 |
|---|---|---|
| 远端 push `deliver/P18-E5` | 提供凭据经 GitHub API 为 401 Bad credentials | 标 BLOCKED_AUTH；以共享盘 bundle + REPORT + sha256 交付，未推 main/未 force |
| 真机三档性能/内存/冷启动/发热 | 无测试机/无 AppID | 标 BLOCKED；提供浏览器代理探针与复跑命令 |
| 抖音模拟器重编译/真机录屏 | 本环境无 `douyinide`，AppID 占位 | `build-gate --skip-sim` 已跑；录屏矩阵以浏览器逐帧实拍交付，标明非平台录屏 |
| 5 名陌生玩家/画质主观验收 | 无真人资源 | 标 BLOCKED，不伪造数据 |
| 生产分包拍板 | 与 D3 协调 | 本卡给出结论：E5 不需要单独分包 |

---

## 7. 交付方式（实际结果）

- **远端 push：BLOCKED_AUTH / 未交付到远端。**
  `git push -u origin deliver/P18-E5` 返回 `remote: Invalid username or token. Password authentication is not supported for Git operations.`；随后用同一凭据请求 `GET https://api.github.com/user` 与 `/repos/Hangee-AI/ocean-roguelike` 均为 **401 Bad credentials**（凭据无效/已失效）。未推 `main`、未 `push -f`、未改 `.git/config` 远端地址；token 未写入任何仓库文件/报告/提交。
- **实际交付（共享盘 bundle）：**
  - 分支：本地 `deliver/P18-E5`，交付 HEAD 以 `git log -1 --oneline deliver/P18-E5` 为准（本报告随最终提交入库）。
  - bundle：`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-E5/P18-E5.bundle`
    （范围 `deliver/P18-E5 ^main`，前置 `28244a0`，内含代码、报告、矩阵与证据）
  - 报告副本：`/trae/shared/agv2_470c4ec83f3ee052e6ac079033d33f92da03013b/P18-E5/REPORT_P18-E5.md`
  - 校验：同目录 `P18-E5.bundle.sha256`（`sha256sum P18-E5.bundle`）。
  - 应用方式：`git fetch <bundle> deliver/P18-E5:deliver/P18-E5` 或 `git bundle unbundle <bundle>`。
