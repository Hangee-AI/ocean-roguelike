# P24 主菜单暗黑基调恢复 + 四层 manifest 轮换背景交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P24-integration` @ `ad412e2`；工作分支：`deliver/P24-gameplay`
- 第一轮：恢复暗黑基调 + 视觉线生成图轮换（已合入 `deliver/P24-integration` @ `cb607c0`）
- 第二轮（本轮）：接入 `deliver/P24-visual` @ `4b2f8ad` 的四层 manifest（`docs/P24/bg/**`），切分层版并完成四件验收
- 日期：2026-12-20
- 环境：Linux / Chrome headless / **无 GPU**（SwiftShader 口径；帧率/内存为同机相对数据）

## 0. 本轮热文件改动段（先看这里）

| 文件 | 改动段（行号/说明） |
|---|---|
| `js/menubg.js` | ① L49-140 `normalizeScene/normalizeManifest`：兼容四层 manifest（layers+composite+motion+lantern+compositing）；② L144-238 构造/档位模式/`setTier/setPaused/setManifest`；③ L241-292 `_effectiveMode`（high/mid→layered、low→composite 844、reduced→composite 静态）、`_syncMode`、`_fadeForMode`（1.8/1.4/0.8s）；④ L362-424 按模式加载 flat/layered/composite 与 ≤2 场景缓存淘汰；⑤ L483-549 `_scenePlan` + debugState（含逐层 dx/dy/振幅/周期/雾速/灯火透明度/decodedMB）；⑥ L918-1155 `_drawRotating` / `_drawCompositeScene` / `_drawLayeredManifestScene`（四层按规格正弦视差、light lighter 叠加+3.8s 呼吸、near 雾带 14/7px/s 右→左、高 1920 按宽比缩放）；⑦ L1477-1522 暗黑 scrim 调轻以适配新分层素材；主题 B/C 未动。 |
| `js/menubgmanifest.js` | **重写**（由 `tools/p24/sync_menu_bg.mjs` 从 `docs/P24/bg/manifest.json` 生成）：4 场景 `ink-tide-home / leviathan-night / reef-ring-moon / lantern-cove` × `far/mid/near/light` + `composite`，每项 hi=`1280x720` / lo=`844x390`，带 motion 参数与 lantern/compositing 配置。 |
| `tools/p24/sync_menu_bg.mjs` | 升级为真实接入脚本：校验 40 个素材、复制到 `assets/art/p24/bg/<scene-id>/`（分包）、生成运行时清单（两档路径 + motion + rotation/top-level 配置）；可重复执行。 |
| `assets/art/p24/bg/<scene-id>/*.webp` | 新增 40 个分层/合成素材（2.36MB），位于 `assets/art` 分包；旧 8 张整图 `bg_*.webp` 保留未删。 |
| `js/menu.js` / `js/game.js` | 沿用第一轮改动（menu.js L178-180 传 settings；game.js onHide/onShow + visibilitychange 暂停 bg 时钟），本轮未再改。 |
| `tools/p24/menu_bg_evidence.py` | 升级为分层版证据脚本：三视口图、30s 录屏、逐层位移/速度与 MOTION_SPEC 对照、低/中/减动效/切后台、分层 vs 整图 60s 并排采集。 |
| `tools/ui_snapshots/baseline/menu_*.png` | 仅 menu 3 张基线随主菜单背景更换再次更新；其余 15 张未动。 |

## 1. 定位结论（保留）

- 第一轮已查明：用户截图对应视觉线设计稿 `docs/P24/screens/main-menu-1280x720.png`（纸面题签 + `bg_menu`），**不是运行时画面**；`deliver/P24-visual` 不改 `js/**`、`assets/**`。运行时原本一直用 `assets/keyart.jpg` + 暗黑主题 A。
- 第一轮恢复/保持了暗黑基调：骨白题字+朱印、墨青面板、琥珀主按钮，无浅色纸面面板，无 P20 扁平剪影；本轮新分层素材同样统一叠加深海墨青 scrim（`_buildScrim` 轻量版：整体 0.06 + 顶 0.20 + 左 0.50→0.05 + 底 0.26 + 暗角 0.46），实测三视口均为暗海+暖灯+冷月光。
- 第一轮运行时清单空档期曾用视觉线 4 张生成图兜底；本轮四层 manifest 已交付（`deliver/P24-visual` @ `4b2f8ad`，已 cherry-pick 到工作分支），按用户要求跑 `node tools/p24/sync_menu_bg.mjs` 切到分层版。

## 2. 分层素材接入与分包体积

`node tools/p24/sync_menu_bg.mjs` 输出：

```
[ok] 已同步 4 个场景 / 40 个素材到 assets/art/p24/bg（2.36 MB）
     分层=far+mid+near+light；轮换 hold=10s / fade=1.8s / lowFade=0.8s
     已重写 js/menubgmanifest.js
```

- 分层素材全部落在 `assets/art/p24/bg/` → `check:pack` 分包（`assets/art`），**主包仍 3.95MB / 228 文件（<4.00MB 上限）**；分包 140 文件 / 4.34MB（含旧整图 0.66MB + 分层 2.36MB）。
- 运行时按档位只加载所需：high/mid 加载当前场景 + 下一场景的 4 层（预载在切换前 2s，切换后释放旧场景）；low 只加载 `composite-844x390` 1 张；reduced 只加载当前档 `composite` 1 张。

## 3. 分层渲染实现与 MOTION_SPEC 对照

| 项 | 规格 | 实现 |
|---|---|---|
| 场景顺序 | ink-tide-home → leviathan-night → reef-ring-moon → lantern-cove | 一致（manifest rotation.order） |
| 轮换 / 淡入 | 10s / 1.8s smoothstep；旧 1→0、新 0→1 | 高 10s / 1.8s；中 10s / 1.4s；低 10s / 0.8s；跨场景两组 `_scenePlan` 连续相位；light 旧 `×(1-k)`、新 `×k` 防双重叠加 |
| 分层合成 | 底 `#06161B` → far → mid → near → light(`screen`/`lighter`) | 一致；light 用兼容性更好的 `lighter`（规格允许） |
| 统一缩放 | cover × 1.06 过扫描 | 一致，`overscan_scale=1.06`；844×390 为满宽上下裁切 |
| 视差公式 | `x=A_x sin(2πt/T_x+φ)`，`y=A_y cos(2πt/T_y+φ)`，全局时钟 t 不重置 | 一致；幅度按 `w/1280` 缩放（1280 原生、844 宽比 0.659、1920 放大 1.5×） |
| far | ±6 / ±3，T 26/31，φ=0 | 一致（实测 ax/ay/T/φ 与 manifest 偏差 0） |
| mid | ±14 / ±5，T 19/23，φ=0.8 | 一致 |
| near | ±26 / ±9，T 13/17，φ=1.7 | 一致 |
| light 视差 | ±3 / ±2，T 7.6/9.2，φ=0/1.3/2.4/3.1 | 一致；相位按场景取 manifest |
| 灯火呼吸 | 3.8s，0.82–1.00，二次谐波 6.1s/权重 0.3，≥0.82 | `0.82+0.18*(0.5+0.5sin(…)) + 0.04*0.3*sin(2πt/6.1+φ)`，clamp `[0.82,1.0]`；中端 clamp `[0.86,1.0]`；低/减动效固定 0.90 |
| 雾流动 | 14px/s 右→左 @1280；844≈9.2；高 ±2px/9s 起伏；中 7px/s 或关；低/减动效静止 | 速度/方向/带位（`fog_band_y`）按规格；中 7px/s；高 ±2px/9s 起伏；低/减动效 0 |
| 预载/释放 | 切换前 2s 预载下一场景当前档贴图，切换后释放旧场景 | 一致；`cache` 最多当前+下一场景，切换完成 `_trimCache` 释放旧场景 |

**实现偏差（如实列出）**：
1. **雾带平铺改为软雾叠加**：按规格把 `near` 的烘焙雾带整条做两份水平平铺时，实拍发现雾带内含有不透明珊瑚/侧柱/浪花（`reef-ring-moon` 雾带内 21% 不透明、`lantern-cove` 56%），横向平铺会在雾带上下沿出现矩形硬接缝。改为：`near` 整层保持规格视差（±26/9）+ 在原 `fog_band_y` 位置叠加墨青软雾两带按 **14px/s（中 7px/s）右→左** 流动；速度/方向/带位与规格一致，无硬边。
2. **light 叠加用 `lighter`**（规格允许 `screen` 或 `lighter`）；二次谐波按 `0.04×0.3=±0.012` 叠加后 clamp，实测透明度 0.820–1.000，满足 0.82–1.0。
3. 未加可选独立雨丝粒子（雨丝已在 `near` 烘焙）；低端整体 ±4px/24s 漂移按规格“可关”关闭（沿用上一轮“低端只轮换不做视差”要求）。
4. 844×390 视口若设备档为 high/mid，仍取 1280 档分层图缩放以保持清晰；低端档才取 844×390 `composite`。

## 4. 验收 1：三档截图 + 30 秒录屏

- 实机截图（`preview.html` 真实渲染，无 GPU headless，控制台 0 错误）：
  - `docs/review/p24/menu-bg/menu_1920x1080.png`
  - `docs/review/p24/menu-bg/menu_1280x720.png`
  - `docs/review/p24/menu-bg/menu_844x390.png`
- 30 秒录屏：`docs/review/p24/menu-bg/menu_bg_30s_1280x720.mp4`
  - `ffprobe`：1280×720 / 30fps / **948 帧 / 31.60s** / 3.11MB（单次连续录制，仅转码无剪辑；含启动预热 9.19s + 菜单动画 21.5s）。
  - 录屏采样到的轮换：`t=0 ink-tide-home → t=10.23 leviathan-night → t=20.26 reef-ring-moon`（实测间隔 10.23s / 10.03s；配置 10s）；淡入连续区间实测 1.65s（250ms 采样粒度，配置 1.8s）。
  - 成片抽帧核对：同场景 `t2 vs t8` mean_abs=4.024（视差/雾/呼吸运动）；跨场景 `t8 vs t12` mean_abs=12.611（明显换景）；同场景 `t12 vs t16` mean_abs=3.580；`t16 vs t20` mean_abs=3.616（进入下一次淡入）。
  - 录屏期间 rAF 帧数 1042 / 21.5s（≈48.5fps；高负载集中在 1.8s 淡入，见 §8），`long33/long50` 见 soak。

## 5. 验收 2：逐层实测位移/速度 vs MOTION_SPEC

数据来自录屏样本（1280×720，同一非过渡场景段首尾/相邻 250ms 差分；`docs/review/p24/menu-bg/evidence.json`）：

| 层 | 规格幅度/周期/相位 | 实测参数（ax/ay/Tx/Ty/φ） | 实测位移 Δ（场景段） | 实测最大速度 vs 规格理论最大 | 偏差 |
|---|---|---|---|---|---|
| far | 6/3 px；26/31 s；φ0 | 6/3；26/31；0 | ink 9.95s：Δdx +4.03，Δdy -4.30；leviathan 8.11s：Δdx -7.56，Δdy +0.39 | 1.46 / 1.48 px/s vs `6·2π/26=1.45` | +0.7%~+2.1%（采样粒度） |
| mid | 14/5 px；19/23 s；φ0.8 | 14/5；19/23；0.8 | ink：Δdx -21.43，Δdy -8.13；leviathan：Δdx +26.64，Δdy +8.09 | 4.69 / 4.65 px/s vs `14·2π/19=4.63` | +0.4%~+1.3% |
| near | 26/9 px；13/17 s；φ1.7 | 26/9；13/17；1.7 | ink：Δdx -19.90，Δdy +6.73；leviathan：Δdx -48.11，Δdy -17.32 | 12.73 / 12.77 px/s vs `26·2π/13=12.56` | +1.4%~+1.7% |
| near 雾 | 14 px/s 右→左 | fogSpeed=14（中 7） | ink：fog_travel 139.37px/9.95s；leviathan：113.49px/8.11s；方向右→左 | 14.01 / 13.99 px/s vs 14 | +0.07% / -0.07% |
| near 起伏 | ±2px / 9s（高） | bob 实测峰值采样 1.24~1.97px | — | 周期 9s | 采样未正好落在波峰，公式一致 |
| light | ±3/±2；7.6/9.2s；φ 0/1.3/2.4/3.1 | 3/2；7.6/9.2；φ 0 / 1.3（录屏覆盖前两场景；2.4/3.1 由 manifest 注入） | ink：Δdx +2.79；leviathan：Δdx +0.41 | 2.56 / 2.54 px/s vs `3·2π/7.6=2.48` | +2.4%~+3.2% |
| light 呼吸 | 3.8s；0.82–1.00 | 实测 opacity min 0.820/0.823，max 1.000 | ink 0.91→0.84；leviathan 0.999→0.920 | 范围/周期与规格一致 | 下界 0（clamp）；二次谐波 ±0.012（见偏差 2） |
| 轮换/淡入 | 10s / 1.8s | 切换 10.23s / 10.03s；淡入实测 1.65s（采样） | — | — | 间隔 +2.3%/-0.3%；淡入 -8%（采样粒度） |

**非整图平移的直接证据**：同一 8.11s 场景段内，far Δdx=-7.56px、mid Δdx=+26.64px、near Δdx=-48.11px（远中近幅度/方向均不同），且雾带额外右→左 113.49px；三视口截图中 1920 档按宽比放大到 far ±9 / mid ±21 / near ±39px。录屏可肉眼看到前景雨/浪（near）、船/海面（mid）、远山/月（far）错相移动。

## 6. 验收 3：分层版下的三种降级

| 条件 | 实测（`evidence.json` → `modes`） |
|---|---|
| 低端 `tier=low` | `renderMode=composite`；加载 `ink-tide-home/composite-844x390.webp`（844×390）；`parallax=false`，far/mid/near 位移全 0；t=10.4 淡入中段 `fadeProgress=0.5, fadeAlpha=0.5`（0.8s 淡入）；常驻 1 张 / 1.26MB；淡入峰值 2 张 / 2.51MB；light 固定 0.90；无粒子/雾流动 |
| 中端 `tier=mid` | `renderMode=layered`；四层加载；`activeFade=1.4`；`fogSpeed=7px/s`；light 范围 clamp `[0.86,1.0]`；视差全量 |
| `prefers-reduced-motion: reduce` | `renderMode=composite`；静态 `composite-1280x720.webp`（1 张 / 3.52MB）；t=4/11/22 场景恒为 `ink-tide-home`（`static=true, transitioning=false`）；parallax/雾/呼吸全 0；无自动轮换 |
| 切后台 `__emitHide` / `__emitShow` + `visibilitychange` | 隐藏前 clock=4 → 隐藏期间把原始 t 推到 9，clock 仍=4、`paused=true` → 恢复后 t=9.1 → clock=9.1；不空转 |

## 7. 验收 4：门禁重跑（最终树）

| 门禁 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**（语法 131 文件；本地 import 374 条缺失 0） | `docs/review/p24/menu-bg/gates/build-gate.txt` |
| `npm run check:text` | **PASS** | `docs/review/p24/menu-bg/gates/check-text.txt` |
| `npm run check:pack` | **PASS**：主包 **3.95MB / 228 文件（<4.00MB）**；分包 `assets/art` 140 文件 / 4.34MB；忽略规则 24/24 | `docs/review/p24/menu-bg/gates/check-pack.txt` |
| `ui_snapshots` | **PASS 18/18**（menu×3 基线因背景换分层版再次更新；其余 15 张 0 差异/阈值内） | 本次运行输出；基线已更新 |
| `test:regress --quick` | **PASS 680 / 0** | `docs/review/p24/menu-bg/gates/regress-quick.txt` |
| `check_old_style` / `check_ui_clean` | **PASS** | `docs/review/p24/menu-bg/gates/check-old-style.txt`、`check-ui-clean.txt` |
| 控制台错误 | **0**（截图/录屏/降级/长跑全部 `errors=[]`） | `docs/review/p24/menu-bg/evidence.json` |

## 8. 分层版 vs 整图版：60 秒同机对比与选型（重点）

两版同机同脚本各跑 60s（1280×720，无 GPU headless，主菜单全屏背景遮挡海面，仅跑真实 `Game.render → menu.render` 路径；`performance.memory` + 图片宽高×4 估算解码内存）：

| 指标（60s） | 分层版（high，四层） | 整图版（旧 4 张 flat） | 差值 / 倍数 |
|---|---:|---:|---:|
| 平均帧率 | **49.4 fps**（2970 帧） | **60.0 fps**（3603 帧） | -10.6 fps（-17.7%） |
| 帧间隔 mean / max / >33ms 帧 | 20.23ms / 92.4ms / **245 帧** | 16.67ms / 29.1ms / **0 帧** | +3.56ms / +63.3ms / +245 |
| `render_work_ms` avg / p95 / p99 / max | 3.12 / **30.1** / 34.6 / 88.8 ms | 0.48 / **0.6** / 0.9 / 3.2 ms | avg 6.5×，p95 50×（慢帧集中在 1.8s 交叉淡入） |
| 常驻图片数（峰值） | **8 张**（当前+下一场景×4 层） | **2 张**（当前+下一整图） | +6 张 |
| 解码内存估算峰值 | **28.13 MB**（稳态 14.06MB） | **7.03 MB**（稳态 3.52MB） | **4.0×**（+21.10MB） |
| JS 堆 60s 变化 | 14.67→13.84MB（-0.84MB，无增长） | 15.43→11.26MB（-4.17MB，GC 后无增长） | 均无泄漏趋势 |
| 背景素材体积 | 40 文件 / **2.47MB** | 8 文件 / **0.66MB** | **3.7×**（+1.81MB） |
| 主包体积 | 3.95MB（素材走分包） | 3.95MB | 0（分包各 ±） |
| 真分层视差 / MOTION_SPEC | 是（far/mid/near/light 实测吻合） | 否（单图缓推 + 程序雾/浪） | — |

**分析**：
- 慢帧并非渲染指令本身：单场景稳态分层版 `work p50=0.4ms`，与整图版 `0.5ms` 接近；**49.4fps 与 245 个 >33ms 帧集中在每个 10s 周期末尾的 1.8s 交叉淡入**——此时同时画旧 4 层 + 新 4 层（8 次全屏 alpha 合成），无 GPU 软件光栅下单帧约 30ms。预载后切换瞬间另有一次约 90ms 解码尖峰（`max=92.4ms`）。
- 内存放大 4× 是四层全分辨率贴图 + 预载下一场景的固有成本（8 张解码图 28MB），不是泄漏（JS 堆下降）。分包体积 4.34MB 仍在限额内，主包不涨。

**选型结论（明确）**：
- **我选「分层版用于 high / mid，低端与减动效走 composite 单图」**（即当前交付路径）。
  - 理由：本轮验收明确要求录屏可见 **真实 far/mid/near 三层位移差（不是整图一起平移）**，并且逐层幅度/周期/相位与 `MOTION_SPEC` 对齐；整图版只能单图缓推，无法满足该核心要求。
  - 同时把成本最高的低端/减动效降级到 **composite-844×390 / composite-1280×720 单图**：实测低端 1.26MB 解码（比整图版稳态 3.52MB 还省），减动效 3.52MB；这两档 60fps 无压力。
- **不选「全量分层」也不选「全量整图」**：全量分层会让低端/减动效承受 28MB 峰值和无 GPU 掉帧；全量整图虽 60fps/7MB，但牺牲真分层视差。
- **风险与回退**：49.4fps / 30ms 淡入是无 GPU headless 的最坏口径，真机 GPU 预期明显更轻，但本轮没有真机 GPU 数据；若真机低端/中端实测不能稳定 45fps 以上，把 `_effectiveMode` 的 high/mid 分支改为 `composite`（或滑到 low 档）即可秒切整图/composite，manifest 与 40 个素材均已保留，无需回滚代码。

**补充（已尝试但放弃的优化）**：曾尝试在交叉淡入时把新场景先合成到离屏画布再整体 alpha 混合（期望把 8 次 alpha 合成降为 1 次），实测 rAF 帧数无改善（仍 ~31fps/秒），还多占 3.7–14.7MB 离屏画布，已回退未保留。

## 9. 残余与说明

1. **分层版实测在无 GPU headless 下比整图版重**（-10.6fps / 解码内存 4× / 素材 3.7× / 淡入 p95 30ms vs 0.6ms），选型与回退策略见 §8。
2. **雾带平铺的偏差**：因烘焙雾带含不透明前景，平铺会产生矩形接缝；改为同带位/同速度（14/7px/s 右→左）的软雾叠加，速度实测 14.01/13.99px/s，视觉无接缝。若美术线把 `near` 雾带单独拆成纯雾层，可无痛切回严格平铺。
3. 录屏含 9.19s 启动预热，总 31.60s（覆盖 t=10.23 / t=20.26 两次轮换）；未剪辑。
4. `docs/P24/bg/**` 通过 cherry-pick `4b2f8ad` 从 `deliver/P24-visual` 引入工作分支（不改视觉线文档内容），同步脚本可在美术线更新后重复执行；旧整图资产/上一轮代码兜底保留，未删旧资产、未改版本号。
5. 低端整体 ±4px/24s 漂移按规格“可关”关闭；未加可选独立雨丝粒子。
