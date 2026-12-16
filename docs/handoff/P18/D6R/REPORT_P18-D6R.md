# REPORT_P18-D6R · 素材实拍补全（DRAFT）

> 任务：**P18-D6R 素材实拍补全**（把 D6 分镜里「待录」的五船规则特写、五王连拍、每日潮汐竖屏帧录掉）  
> 基线：`deliver/P18-D6 @ f66a8a9`（DRAFT 商店页与短视频素材）  
> 分支：`deliver/P18-D6R`（基于 D6 基线，仅新增 `docs/handoff/P18/D6R/**` 与 `docs/handoff/P18/D6/manifest.json`）  
> 素材源：`deliver/P18-A5 @ 616dcf6f1fcf9c882a35e79bb8020cfe25d2a568`（五船）、`deliver/P18-B1 @ 1a5e87fab812a6e1e1e2d5ae751b4637192021a4`（Boss Rush / 每日潮汐，含 B3）  
> 日期：2026-12-17（每日潮汐真实日期种子 `20261217`）  
> 状态：**DRAFT（P18 未验收）** — 所有产出均为候选分支实机素材；最终必须换成验收通过构建 + 完整 SHA 重录。  
> 边界：未改 `js/**`、`assets/**`、`game.js`、`game.json`、`project.config.json`、`tools/**`、`server/**`；未跑 build-* / vite / release-check / publish.sh；未 push；未写入 token；未把 `docs` 加入打包白名单。

---

## 0. 结论

三样「待录」全部在无头 Chromium 中用固定种子/固定输入驱动真实游戏循环录出，并配齐 8 份 SRT（每句 ≤10 字）、3 条连拍预览视频、3 份台帐与更新后的 D6 manifest（44 assets / 13 项「待录→已录（DRAFT）」状态变更，每项带 commit 与 SHA256）：

- **五船规则特写 ×5**：每条 7.0s / 1080×1920 / 30fps / H.264 High yuv420p ~10Mbps，录制窗口内规则计数均 ≥2（实测 sailFollow 2、ramFront 2+ramFlank 1、wardRepel 4、dashHits 3、emberHits 8），另各出 1 张原生 1080×1920 规则触发海报帧。
- **五王连拍 ×20 帧**：Boss Rush **一局内**五王（珊瑚礁母→冰海巨鲸→焚村海妖→沉船缝合怪→裂谷之喉）各 1 帧登场 + 1 帧狂潮相位，1920×1080 与 1080×1920 各一套；两套均一局通关 5/5（t≈49.4s / 49.3s）。
- **每日潮汐 ×3 帧竖屏**：模式面板真实日期种子（今日 20261217 · 未挑战 · 词缀「分裂」）、局内契约 HUD（`种子 20261217 · 重浪/丰潮`）、结算页（潮汐完成 / 首次结果已记录 / 180.03s / 击杀 822 / Lv11 / 11610 分）。
- **如实缺口**：P18-B1 没有交互式「契约选择」界面（契约按日期固定），已改拍「局内契约 HUD 帧」并在 manifest 标 `contract_selection_ui=false`；全部素材仍为 DRAFT，需验收构建重录。

---

## 1. 录制做法（固定种子 / 固定输入 / 可复现）

| 项 | 取值 |
|---|---|
| 驱动方式 | 无头 Chromium（Playwright）+ 本地静态服务加载 `preview.html`；**不改游戏代码**，直接读 `window.__game` 真实循环并取 `<canvas>` 像素 |
| 固定种子 | 地图种子 `scan0`；每日潮汐不注入 `__TIDE_DAY`，使用系统当天真实日期（Asia/Shanghai）= `20261217` |
| 固定随机 | 页面加载前用固定种子 LCG 覆盖 `Math.random`（仅表现层抖动；玩法随机流仍走游戏自身 seeded RNG）；Boss 截帧渲染前后保存/恢复 PRNG 状态，避免截帧消耗影响后续玩法流 |
| 固定输入 | 逐船/逐模式固定脚本走位（帆船冲浪下坡、撞角/灯船贴最近鱼、破冰近身冲刺、渔火绕圈拖尾、Boss 径向保持 + 狂潮后强攻）；升级自动选卡、不暂停画面 |
| 帧推进 | 固定 `dt = 1/30s`，30fps CFR；每条五船片段 210 帧 = 7.0s（6–8s 内） |
| 视口 / 画布 | 1080×1920 = 540×960 CSS + dsf2；1920×1080 = 960×540 CSS + dsf2；直接 canvas 取图，不含浏览器地址栏 |
| 去调试 UI | 仅注入 CSS 隐藏 `preview.html` 的 `#hud` 开发水印；其他均为游戏内真实 HUD/横幅；无 `?debug` 叠层 |
| 视频编码 | H.264 High / yuv420p / 30fps CFR / 目标 10 Mbps（max 12M, buf 20M）2-pass；AAC 48kHz 立体声 192k（静音占位，无头无法录 WebAudio） |
| 海报/帧 | 渲染后 `canvas.toBlob('image/png')` 原尺寸写出（1080×1920 或 1920×1080） |
| 无头性能处理 | 五船视频录制时仅**程序化海面 GL 离屏层**以 540×960 渲染后 2× 合成到 1080×1920（船/鱼/礁石/HUD 仍原生 1080×1920；海报帧临时切回 1080×1920 GL）；Boss/每日静帧为原生分辨率渲染。DRAFT 最终版应真机/硬件 GL 重录。 |
| 每日结算拍摄辅助 | 为跑到完整 180s 结算，运行时保持玩家 `invincible>0`（等同 preview `?god=1`）；不改种子/契约/词缀/结算文案，画面无调试标记；已在 manifest 如实注明。 |
| Boss 横幅避让 | P18-B1 第 38s pacing 事件横幅「海面躁动 · 援军入湾」恰好覆盖第 4 王狂潮横幅；录制时仅忽略这一条无关 pacing 横幅（不改玩法/刷鱼/数值），使「狂潮相位 · 五线舷炮与锚落…」完整入画。 |

脚本头注释含完整录制参数与复跑命令：`scripts/capture_five_ship_clips.py`、`scripts/capture_bossrush_frames.py`、`scripts/capture_daily_tide_frames.py`。

---

## 2. 素材清单与规则触发证据

### 2.1 五船规则特写（`deliver/P18-A5 @ 616dcf6`）

目录：`videos/` + `srt/` + `frames/ship_rules/`｜台账：`videos/ship_clips_manifest.json`

| 镜号 | 船型 / 规则 | 文件内容名 | 时长/规格 | 备注 | 窗口内规则触发（实测） |
|---|---|---|---|---|---|
| V30-03 | 帆船 · 顺浪追射 | `sail-follow` | 7.0s / 1080×1920 / 30fps / ~9.97Mbps | 含「顺浪 +26%」HUD、规则横幅、主齐射+追射 | `sailFollow` 2 次（8.10s、9.17s） |
| V30-04 | 撞角船 · 船首撞角 | `ram-bow` | 7.0s / ~9.96Mbps | 船首正对鱼群，撞角击退 | `ramFront` 2 次 + `ramFlank` 1 次（6.97s、7.83s） |
| V30-05 | 灯船 · 灯域庇护 | `lantern-ward` | 7.0s / ~9.95Mbps | 灯域内饵鱼贴船被弹开灼烧 | `wardRepel` 4 次（26.73s、27.53s、30.67s、31.07s） |
| V30-06 | 破冰号 · 冲刺撞鱼 | `icebreaker-dash` | 7.0s / ~10.00Mbps | 冲刺路径撞鱼并冻缓，冲刺冷却键可见 | `dashHits` 3 次（10.20s、13.43s、13.60s） |
| V30-07 | 渔火号 · 尾迹点燃 | `fisher-trail` | 7.0s / ~10.05Mbps | 船尾橙色渔火带 + 追兵进圈点燃 | `emberHits` 8 次（5.93–8.13s） |

每船另出 1 张 1080×1920 PNG 海报帧（规则首次触发帧），文件名 `*_poster_1080x1920_616dcf6_20261217_v01_DRAFT.png`。海报帧中帆船/撞角/渔火可见局内船型规则横幅；冰船/灯船为局内真实触发瞬间。

### 2.2 五王连拍（`deliver/P18-B1 @ 1a5e87f`，含 B3）

目录：`frames/bossrush/{1920x1080,1080x1920}/`｜台账：`frames/bossrush/bossrush_frames_manifest.json`

- **同一局**依次打 5 王：`reef → ice → village → graveyard → trench`；两套分辨率各跑一局，均击败 5/5（`cleared=5`，`win=true`）。
- 每王 2 帧：**登场**（`state=rise, spawnT=0.512`，HUD 登场演出卡：Boss 名 + 绰号 + cue + WARNING 横带 + 满血 Boss 条）与**狂潮相位**（`tide=true, state=telegraph, attack=def.tideMove, timer 0.68–0.85×telegraphDur`，含顶部狂潮横幅、Boss 条「狂潮相位」+「暴怒·狂潮相位」、招式名与真实预警形状）：

| 顺序 | Boss | 狂潮招式（实际 `attack` / 名称） | 登场帧 | 狂潮帧 |
|---:|---|---|---|---|
| 1/5 | 珊瑚礁母 | `triple` / 三向礁刺 | ✓ | ✓ |
| 2/5 | 冰海巨鲸 | `glacierSurge` / 冰川奔涌 | ✓ | ✓ |
| 3/5 | 焚村海妖 | `pyreCross` / 十字火墙 | ✓ | ✓ |
| 4/5 | 沉船缝合怪 | `broadside` / 五线齐射 | ✓ | ✓ |
| 5/5 | 裂谷之喉 | `maelstrom` / 狂潮吸噬 | ✓ | ✓ |

- 连拍预览视频（DRAFT）：`videos/ncgf_p18d6r_dyvid_V15-02_bossrush-sequence_{1920x1080,1080x1920}_...mp4`（10 帧 × 2s = 20.0s）+ 同名 SRT。
- 说明：首王登场距离较远（出生点距中心 900px），登场帧以 HUD 登场演出卡完整呈现（名字/绰号/cue）；其余四王同帧可见 Boss 本体。狂潮帧均对准各自 `tideMove` 预警帧。

### 2.3 每日潮汐（`deliver/P18-B1 @ 1a5e87f`，真实日期 20261217）

目录：`frames/daily/1080x1920/`｜台账：`frames/daily/daily_frames_manifest.json`

| 帧 | 文件内容名 | 画面内容 | 实测状态 |
|---|---|---|---|
| SC-09 种子 | `daily-seed` | 模式面板选中「每日潮汐」：行内 `今日 20261217 · 未挑战`，底部 `今日种子 20261217 · 未挑战 · 词缀「分裂」` | 真实日期种子 `20261217`；契约 `重浪 + 丰潮`；词缀 `分裂` |
| SC-10 契约（HUD） | `daily-contract` | 局内战斗画面，右上 HUD `种子 20261217 · 重浪/丰潮` | t=14.01s，击杀 14，Lv2，附近 7 条鱼；**无交互式契约选择 UI**（如实记录） |
| SC-10 结算 | `daily-result` | 结算页：`潮汐完成` / `今日种子 20261217 · 词缀「分裂」` / 顶部 `首次结果已记录 · 契约 重浪/丰潮 · 今日重玩不计奖励` | 180.03s，击杀 822，Lv11，11610 分，遗物 1022（拍摄辅助 invincible 已注明） |

- 连拍预览视频（DRAFT）：`videos/ncgf_p18d6r_dyvid_V60-06_daily-tide-sequence_1080x1920_...mp4`（3 帧 × 3s = 9.0s）+ SRT。

### 2.4 SRT 字幕（8 份，每句 ≤10 字）

目录：`srt/`（与视频同名 `.srt`）：

- 五船：`帆船 · 顺浪连射` / `撞角船 · 船首顶鱼` / `灯船 · 灯域庇护` / `破冰号 · 冲刺犁海` / `渔火号 · 尾迹点燃`（各 3 句，最长为 9 字）。
- 五王连拍：`1/5 珊瑚礁母` → `狂潮 · 三向礁刺` → … → `5/5 裂谷之喉` → `狂潮 · 狂潮吸噬`（10 句，每句 ≤9 字）。
- 每日潮汐：`今日种子 / 20261217`、`当日契约 / 重浪 · 丰潮`、`首次结果已记录`（每行 ≤8 字）。

---

## 3. 更新 D6 manifest（`docs/handoff/P18/D6/manifest.json`）

新增文件（D6 基线原无根 manifest，仅有 `screenshots/main-28244a0/capture-manifest.json`）；字段遵循 D6 08 §5.3 并补充 `status_before/status_after/source_commit/sha256`。

**13 项「待录 → 已录（DRAFT）」状态变更：**

| # | 项目 | 状态前 | 状态后 | 源 commit | 主要产物（完整 SHA256 见 manifest/sha256.txt） |
|---:|---|---|---|---|---|
| 1 | SC-03/V30-03 帆船顺浪追射 | 待录 | 已录（DRAFT） | `616dcf6…` | mp4 + srt + poster |
| 2 | SC-03/V30-04 撞角船船首撞角 | 待录 | 已录（DRAFT） | `616dcf6…` | mp4 + srt + poster |
| 3 | SC-03/V30-05 灯船灯域庇护 | 待录 | 已录（DRAFT） | `616dcf6…` | mp4 + srt + poster |
| 4 | SC-03/V30-06 破冰号冲刺冻缓 | 待录 | 已录（DRAFT） | `616dcf6…` | mp4 + srt + poster |
| 5 | SC-03/V30-07 渔火号尾迹点燃 | 待录 | 已录（DRAFT） | `616dcf6…` | mp4 + srt + poster |
| 6 | SC-04 五王登场（横+竖 10 帧） | 待录（仅候选单帧） | 已录（DRAFT） | `1a5e87f…` | 10 PNG |
| 7 | SC-05 五王狂潮相位（横+竖 10 帧） | 待录（仅珊瑚母 1 帧横屏） | 已录（DRAFT） | `1a5e87f…` | 10 PNG |
| 8 | SC-09 每日潮汐真实日期种子 | 待录（假日期候选图） | 已录（DRAFT） | `1a5e87f…` | 1 PNG（20261217） |
| 9 | SC-10 每日潮汐契约（局内 HUD） | 待录 | 已录（DRAFT；无交互式选择 UI） | `1a5e87f…` | 1 PNG |
| 10 | SC-10 每日潮汐结算页 | 待录 | 已录（DRAFT） | `1a5e87f…` | 1 PNG（潮汐完成） |
| 11 | V15-02 五王连拍序列（1920×1080） | 待录 | 已录（DRAFT） | `1a5e87f…` | mp4 20s + srt |
| 12 | V15-02 五王连拍序列（1080×1920） | 待录 | 已录（DRAFT） | `1a5e87f…` | mp4 20s + srt |
| 13 | V60-06 每日潮汐序列（1080×1920） | 待录 | 已录（DRAFT） | `1a5e87f…` | mp4 9s + srt |

全部 44 项 assets 均含 `sha256`、`source_commit`、`status=已录（DRAFT）` 与来源/设备/许可说明；`remaining_pending` 保留未解决合规与验收重录项。

---

## 4. 复跑与校验

```bash
git worktree add --detach /tmp/wt_a5 616dcf6f1fcf9c882a35e79bb8020cfe25d2a568
git worktree add --detach /tmp/wt_b1 1a5e87fab812a6e1e1e2d5ae751b4637192021a4
python3 docs/handoff/P18/D6R/scripts/capture_five_ship_clips.py --repo /tmp/wt_a5
python3 docs/handoff/P18/D6R/scripts/capture_bossrush_frames.py --repo /tmp/wt_b1
python3 docs/handoff/P18/D6R/scripts/capture_daily_tide_frames.py --repo /tmp/wt_b1
python3 docs/handoff/P18/D6R/scripts/build_deliverables.py
python3 docs/handoff/P18/D6R/scripts/validate_p18d6r.py
```

自检结果（`evidence/validation.json`）：见本报告 §6。

---

## 5. 残留 / 未解决

1. **P18 验收构建与完整 SHA（P0）**：A5/B1 仍未合入 main；全部素材为 DRAFT 候选构建实机，验收后必须重拍并替换 manifest 中 SHA/文件名。
2. **每日潮汐「契约选择」UI 不存在**：B1 契约按日期固定（当天 重浪/丰潮），无选择界面；本卡如实交付契约 HUD 帧并标 `contract_selection_ui=false`；若产品要求「契约选择」交互，需要研发加功能后重录。
3. **无头录制限制**：五船视频海面 GL 层 540×960 渲染后 2× 合成（实体/UI 原生），音频为静音占位；Boss/每日为软件 GL 原生渲染。最终成片需真机/硬件 GL 录屏 + 原声 + 验收版美术/UI token。
4. **合规缺口（未变）**：`boot.js` 12+ 与 8 句健康忠告未接入启动路径；`legal.js` 占位未替换；AppID 占位；官方 12+ 标识未补；美术/keyart/字体授权与 AI 生成台账未归档。
5. **五船特写的剪辑使用**：本卡产出的是每条 7s 连续原片 + 海报帧 + SRT（供 D6 30s 分镜 V30-03~07 直接剪用）；不含最终 15/30/60s 成片混剪、配乐与封面成稿。

---

## 6. 验证结果

| 检查 | 结果 | 证据 |
|---|---|---|
| `python3 docs/handoff/P18/D6R/scripts/validate_p18d6r.py` | **PASS**（`ok:true` / `fails:[]`） | `docs/handoff/P18/D6R/evidence/validation.json` |
| 五船视频规格 | 5/5：1080×1920、H.264 High、yuv420p、30fps CFR、7.00s、码率 9.95–10.05 Mbps、AAC 48k 立体声；每条规则窗口内触发 ≥2 次 | `videos/ship_clips_manifest.json` |
| 五王连拍帧 | 20/20 PNG（横 10 + 竖 10），每套同一局 5/5 通关；入场帧 `state=rise, spawnT≈0.512`；狂潮帧 `tide=true, attack=tideMove` 且顶部横幅均为 `狂潮相位…` | `frames/bossrush/bossrush_frames_manifest.json` |
| 每日潮汐帧 | 3/3 PNG 1080×1920；真实日期种子 `20261217`；契约 `重浪/丰潮`；结算 `潮汐完成 / 首次结果已记录` | `frames/daily/daily_frames_manifest.json` |
| SRT | 8 份，逐句 ≤10 字、时间轴无重叠、无禁用词 | `srt/*.srt` |
| D6 manifest | 44 assets 文件与 SHA256 全部匹配；13 项「待录→已录（DRAFT）」状态变更均含 40 位 commit | `docs/handoff/P18/D6/manifest.json` |
| 写入边界 | 仅 `docs/handoff/P18/D6R/**` 与 `docs/handoff/P18/D6/manifest.json`；两个游戏 worktree `git status` 干净 | 见交付说明 / git diff |
| 未跑项 | 验收构建重录、真机/抖音 IDE、build-* / release-check / publish.sh 均未跑（按边界或 P18 未验收） | — |

---

## 7. 交付与安全

- 共享盘交付目录：`/trae/shared/agv2_4a8081682cb806de953e8e2c5438934cd79482c5/P18-D6R/`
  - `P18-D6R.bundle`（分支 `deliver/P18-D6R`）+ `BUNDLE.txt` + `P18-D6R.bundle.sha256`
  - `REPORT_P18-D6R.md`、`manifest.json`（更新后的 D6 manifest）、`sha256.txt`
  - `videos/`（5 条五船规则 + 3 条连拍序列 + 台账）、`frames/`（海报 5 + 五王 20 + 每日 3 + 台账）、`srt/`（8 份）
- 未写入任何 token / PAT / 密钥；未 push；未改动游戏代码/素材/配置；所有产出标记 **DRAFT**。
