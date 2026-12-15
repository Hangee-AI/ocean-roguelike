# B1-5 交接报告 · 海图重烘性能方案与 patch

- 状态：**代码已提交；完整回归 327/0；桌面验证完成；真机/抖音 IDE BLOCKED；远端推送状态见 §5。**
- 分支：`deliver/B1-5`
- 基线：`28244a074c7b9d66eeaa8784973392cf43709bac`（`origin/main`；远端无 `deliver/B1-2`）
- 运行时代码 commit：`c38a6f18b2c31a5626cf2e9b0ff883b42c42b461`（`js/game.js`、`js/seabed.js`）。
- 回归修复 commit：`b06aee3b05f60b2f707588b30e697b16cebcf691`（cherry-pick B1-3 `bb36898`，仅 `tools/regress/run.py` 的合法 `world` 场景白名单）。
- 早期文档 commit：`21836f6741a0bea5237c4a6d5d2f4833a75ebee9`、`e9df8fc0808f677ec7a84f69a3408dbfac31e403`。
- 主 patch：[B1-5-runtime.patch](B1/B1-5/patch/B1-5-runtime.patch)
- 方案：[B1-5-海图重烘性能方案](../性能/B1-5-海图重烘性能方案.md)
- 证据根目录：`docs/handoff/B1/B1-5/`

## 1. 交付内容

1. `js/seabed.js`：按行/列预计算深度插值所需坐标与权重，保持原浮点运算顺序；不改变噪声、模板、RNG 或颜色公式。
2. `js/game.js` 的 `_startBake` / `_pumpBake` / `_renderBakeOverlay` / `_finishWorldFromAssets`：
   - 水面贴图同一 Game 实例只生成一次；
   - 静态海床有界 Map 缓存（low 1 / mid 2 / high 4，按插入顺序淘汰、命中不刷新顺序），键含实际地图种子、风格、画质、沙纹状态；
   - 等待启航时采用 24 ms 软时间预算，菜单后台仍为原 5 ms；每批至少推进 8 行/8 步，不做一次性同步全量烘焙；
   - 等待提示延迟 250 ms，改为底部轻量进度条，不再全屏压暗；
   - 装配后释放缓存海床对旧 MapGen 的额外引用。
3. `tools/b15_perf_probe.py`：能力探针、同路径切换、CPU 节流、冷/热统计、截图与五风格纹理哈希；只在 `tools/`，不进小游戏包。
4. 原始 JSON、日志、截图、patch 可应用性与门禁记录。

未改 `mapgen.js`、`config.js`、武器/鱼/BOSS/道具、剧情文本、`js/pixelfx/**`、打包配置或 WebGL 失败处理。B1-6 不在本任务 patch 中。

## 2. 同机同视口前后数据

环境：Chrome 157.0.8103.38 / Linux x86_64 / SwiftShader；960×540；DPR 1；high；`scan0`；`tlm=off`；同一区域顺序 `strait → abyss → vortex → isles`，均从菜单经 `_doLaunchRegion(region, true)` 进入。

口径：`_doLaunchRegion` 调用至 `_worldReady` 且 `_startRunNow` 完成。**冷**=本次实际执行 `stepBuild`；**热**=同 key 的缓存命中。两轮中的第二轮用于热命中，不与冷烘焙混算。

| 条件 | 指标 | 基线 28244a0 | 优化后 | 变化 |
|---|---|---:|---:|---:|
| 4× CPU 节流，8 次基线冷 / 4 次优化冷 | 冷切换中位 | **3440.9 ms** | **779.5 ms** | **−77.3%** |
| 同上 | 冷切换范围 | 3222.4–3635.0 ms | 728.4–907.1 ms | 最大 −75.0% |
| 同上，第二轮 4 次 | 热命中中位 / 最大 | 无缓存 | 14.4 / 24.0 ms | 跳过 grid/pixels/details/water |
| 无节流，8 次基线冷 / 4 次优化冷 | 冷切换中位 | **499.5 ms** | **133.5 ms** | **−73.3%** |
| 同上 | 冷切换范围 | 476.4–594.3 ms | 121.9–151.9 ms | 最大值 −74.4% |
| 同上，第二轮 4 次 | 热命中中位 / 最大 | 无缓存 | 3.3 / 7.2 ms | — |

精确 min/max、每次调用与帧数据以以下最终文件为准：

- [4× before JSON](B1/B1-5/json/final-before-cpu4.json)
- [4× after JSON](B1/B1-5/json/final-after-cpu4.json)
- [桌面 before JSON](B1/B1-5/json/final-before-desktop.json)
- [桌面 after JSON](B1/B1-5/json/final-after-desktop.json)
- [4× before 日志](B1/B1-5/logs/final-before-cpu4.log)
- [4× after 日志](B1/B1-5/logs/final-after-cpu4.log)

4× 冷路径达到本方案拟定的 **≤1.0 s** 目标，也处于 **≤1.5 s** 档；这不是真机达标声明。桌面 SwiftShader 下仍有独立的长帧/首帧 GPU 提交尖峰，不能声称“完全无卡顿”或“首个完整画面 ≤1 s”。

### 纹理一致性

五种风格的完整 800×600 海床 RGBA 双哈希、三个深度采样点、256×256 水面 RGBA 哈希均前后一致；最终游戏路径再次验证一致。

- [基线指纹](B1/B1-5/json/texture-before.json)
- [最终指纹（after JSON 的 fingerprints）](B1/B1-5/json/final-after-cpu4.json)

### 截图

- [烘焙中：菜单仍可见，底部轻量进度](B1/B1-5/screenshots/final-bake-progress.png)
- [进入冰海：海面、浮冰、HUD、小地图与操作按钮正常](B1/B1-5/screenshots/final-first-region.png)

截图证明本次桌面路径无黑屏/全屏遮罩，不替代五风格人工视觉验收。

## 3. 能力矩阵与降级

- Chromium：`Worker`、`OffscreenCanvas`、`transferToImageBitmap`、WebGL2 实测可用；预览 `tt.createCanvas` 是 DOM 垫片。
- 抖音 IDE/真机：**BLOCKED**。当前环境没有抖音 IDE，`project.config.json` 仍是占位 AppID `tt0000000000000000`；不能据此承诺 worker 内模块加载、canvas 传递或真机 OffscreenCanvas。
- 本 patch **不依赖 Worker / OffscreenCanvas**，能力缺失时仍走原 2D canvas 分帧路径；沙纹读取失败仍沿用原 try/catch 回退程序化纹理。
- 缓存键包含实际地图 `map.seed`，不会因区域校验重摇种子而误命中；MapGen 与玩法可变地图状态仍每次重建。

详见方案 §1、§4 与 [能力探针 JSON](B1/B1-5/json/capability-chromium.json)。

## 4. 门禁与可应用性

| 命令 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**，104 文件 / 239 import / 缺失 0 | `logs/final-gate-build.log` |
| `npm run check:text` | **PASS**，33 项 / 0 失败 | `logs/final-gate-text.log` |
| `npm run test:regress -- --quick` 或 `python tools/regress/run.py --quick` | 最终记录见 `logs/final-regress-quick.log` | 198 项 |
| `python tools/regress/run.py --only runs` | 最终记录见 `logs/final-regress-runs.log` | 106 项 |
| `python tools/regress/run.py`（合入 B1-3 `world` 白名单后） | **PASS：327 项 / 0 失败，退出码 0** | `logs/final3-regress-327-pass.log` |
| 早期 monkey 对照（已被上方最终结果取代） | 白名单修复前为 22/1；基线与优化版均可复现合法 `world` 终态。B1-3 已在 `bb36898` 修正断言，本分支已 cherry-pick | `logs/final-regress-monkey.log`、`logs/diagnostic-trace-baseline.log`、`logs/diagnostic-trace-optimized.log` |
| 最终 quick / 20 局分组复跑 | **198/0 + 106/0** | `logs/final2-regress-quick198.log`、`logs/final2-regress-runs106.log` |
| `npm run check:pack` | **FAIL（基线既有）**：256 文件 / 3.16 MB，混入 `.gitignore` | `logs/final-gate-pack-fail.log` |
| 干净基线应用 patch 后，临时移走 `.gitignore` 的隔离包检 | **PASS**：255 文件 / 3.16 MB；tools/docs/patch 均排除 | `logs/final-pack-isolated-no-gitignore.log` |

`.gitignore` 在 `28244a0` 已被跟踪，基线原始 `check:pack` 同样失败（`logs/gate-pack-baseline-fail.log`）。本任务未修改 `project.config.json`，避免把无关打包配置混入性能 patch。

patch 已在全新 `28244a0` 归档副本通过 `git apply --check` 与实际 apply，两个 JS 文件 SHA-256 与工作区一致；记录见 `logs/patch-applycheck.txt`（若该文件随提交提供）。主线合并后仍需以合并 SHA 复跑门禁。

## 5. 限制与后续

1. **真机必须重测**：提供真实 AppID、抖音 IDE 和目标低端机后，按方案 §1 探针与同机视口数据验收；当前 4× 只是桌面节流。
2. **Worker 未实施**：未验证前不承诺；若真机仍超目标，再单独立项验证 worker 模块/canvas 传输/GL 上传及超时回退。
3. **首帧 GPU 提交另查**：软件 WebGL 的长帧未被海床缓存消除；需要真机 trace，不能混入纯海床算法收益。
4. **完整回归已达 327/0**：B1-3 的 `bb36898` 已 cherry-pick 为 `b06aee3`，合法 `world` 场景纳入 monkey 终态白名单；完整 `python tools/regress/run.py` 退出码 0。该修改只涉及测试场景断言，不改玩法。
5. **内存上限需真机观察**：high 四份海床的纯 RGBA 约 7.3 MiB，另加 canvas/GL/地图；低端已降为一份，仍需真机峰值内存数据。
6. **推送状态：BLOCKED_AUTH**：环境无 GitHub credential helper / CLI 登录 / SSH agent / 可复用 askpass；匿名 push 返回 `could not read Username`。当前工具没有独立 secret 输入参数，若把用户 PAT 放进 shell 命令或 heredoc 会进入执行记录，因此未使用该 token，也未写入 remote/config/文件。本地代码与测试 commit、最终文档 commit 和已校验 bundle 可由有授权的一方直接推送。

## 6. 产物索引

```text
docs/handoff/B1/B1-5/
├── patch/B1-5-runtime.patch
├── json/       # 最终前后数据、能力、纹理哈希
├── logs/       # 门禁、回归、前后控制台输出、apply check
├── screenshots/# 烘焙中与进局画面
└── probe/      # 预留独立探针说明/补充材料
tools/b15_perf_probe.py
docs/性能/B1-5-海图重烘性能方案.md
```
