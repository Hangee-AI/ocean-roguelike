# REPORT · P19-13 30 秒卖点片 + 对外 Demo

> 基线：tag `p19-rc1`（commit `09c3b8a064b4f3e204c671486f20b73e405184aa`，2026-12-15）
> 仓库：`ocean-roguelike`（推送前远端无 `deliver/P19-13` 分支）
> 交付分支：`deliver/P19-13`
> 执行日期：2026-12-18

## 1. 结论

P19-13 完成：

1. **30 秒竖屏卖点片**：1080×1920 / 30fps / H.264 High / yuv420p(tv) / AAC 48k，恰好 30.0s，有中文字幕；0.0–3.0s 即「开船出海 + 万珊瑚开奇观」实机强钩子，无开场 logo。
2. **对外 Demo**：由 `p19-rc1`（09c3b8a）沿用 P19-01 `build-playable.mjs` 构建的单文件离线 HTML，文件名带 `rc1`；`file://` 打开即主菜单，无联网、无 Node；实测 0 网络请求、0 报错。
3. **60 秒横屏剪辑（可选项已完成）**：1920×1080 / 30fps / H.264 High / AAC，60.0s，16:9 给媒体/商店用，按横屏重新采集，不是竖版裁切。
4. **镜头表**：`docs/handoff/P19-13/SHOTLIST.md`，逐镜列出成片时间、实机时间、种子/模式、取景步骤、13 可拍镜覆盖、待补镜头与自检。
5. **自检**：片中玩法元素均可在 rc1 包复现；无旧版画面、无 beta/preview 水印、无外部版权音乐（BGM 为包内 `js/audio.js` 合成器录制）；未改 `js/**`、`assets/**`、`project.config.json`。

---

## 2. 交付物（路径 / 大小 / sha256）

| 交付物 | 路径 | 大小 | sha256 |
|---|---|---|---|
| 30s 竖屏卖点片（1080×1920） | `deliver/P19-13/p19-13-30s-vertical-1080x1920.mp4` | 24,694,366 B | `2466e429f9be6ffbefce0250e2a9f08106f6f0ae4a153342219cf89c798609de` |
| 60s 横屏剪辑（1920×1080） | `deliver/P19-13/p19-13-60s-horizontal-1920x1080.mp4` | 42,337,139 B | `312ab182eba63d53109adc945f1d682d0d6527f2ffe8ffa796fc67e87611e7bb` |
| 对外 Demo（单文件离线 HTML） | `deliver/P19-13/ocean-roguelike-p19-rc1.html` | 3,727,562 B | `f1dc2314afe06ddbfe9898b90a2b480b8814ddbd6af530c72b94106a843300d2` |
| 镜头表 | `docs/handoff/P19-13/SHOTLIST.md` | — | 见 git 提交 |
| 本报告 | `docs/handoff/REPORT_P19-13.md` | — | 见 git 提交 |
| 校验清单 | `deliver/P19-13/SHA256SUMS` | 297 B | 含以上三件 sha256 |
| 采集/复现工具 | `docs/handoff/P19-13/tools/{capture_film,make_bgm,compose_video,verify_demo}.py` | — | 见 git 提交 |
| 证据 | `docs/handoff/P19-13/evidence/{clips-v30.json,clips-h60.json,demo-verify.json,video-probe.json,contact-30s.jpg,contact-60s.jpg}` | — | 见 git 提交 |

### 视频规格（ffprobe，原始证据 `docs/handoff/P19-13/evidence/video-probe.json`）

- 30s：`h264 (High) 1080×1920 30fps yuv420p color_range=tv` + `aac LC 48000Hz stereo`，`duration=30.000000`，`bit_rate=6.59 Mbps`。
- 60s：`h264 (High) 1920×1080 30fps yuv420p color_range=tv` + `aac LC 48000Hz stereo`，`duration=60.000000`，`bit_rate=5.64 Mbps`。
- 音频响度（`volumedetect`）：30s 平均 -15.8 dB / 峰值 -5.1 dB；60s 平均 -15.8 dB / 峰值 -4.2 dB。

---

## 3. 对外 Demo 详情

- **构建**：沿用可玩包构建脚本 `docs/handoff/P19-01/tools/build-playable.mjs`，从 tag `p19-rc1`（`09c3b8a`）重新构建，内嵌注释已核对：
  `<!-- 怒潮孤帆 P19-13 rc1 桌面可玩包 · 版本 p19-rc1 @ 09c3b8a064b4f3e204c671486f20b73e405184aa -->`
- **对外处理**：仅改 `<title>` 为「怒潮孤帆 · P19-rc1 可玩 Demo」并移除预览页调试 div `<div id="hud">preview · 拖动=摇杆</div>`；未改游戏逻辑与资源（`js/**`、`assets/**` 零改动）。
- **文件名带 rc1**：`ocean-roguelike-p19-rc1.html`。
- **离线验证**（`verify_demo.py`，5 次全新 context，阻断全部 http/https + `set_offline(True)`）：
  - 网络请求：仅 `file:///.../ocean-roguelike-p19-rc1.html` 1 个，`offlineNoNetwork=true`（5/5）→ 无需联网、无需 Node、无外部资源。
  - 打开即主菜单：`scene=menu`，标题 `怒潮孤帆 · P19-rc1 可玩 Demo`，按钮 `start/world/lobby/codex/shipyard/daily/today/help/settings` 就绪，画布 1080×1920。
  - 报错：`0`（5/5，无 pageerror / console error）。
- **冷启到可操作时长**（5 次冷启上下文，1080×1920 @ DPR 2.5，Chromium headless）：
  - 打开 → 主菜单可点：中位 **1,349.8 ms**（范围 1,321.4–1,413.4 ms；页面 `performance.now()` 中位 1,376.3 ms）。
  - 实际点击「起锚出海」→ 进入游戏场景且 `running=true`、玩家船存在：中位 **303.5 ms**（范围 301.2–307.9 ms）。
  - 合计打开到可操控约 **1.65 s**；点击后实测 `director.time` 在推进（0.45s 内 +0.2s）。
  - 原始数据：`docs/handoff/P19-13/evidence/demo-verify.json`。

---

## 4. 成片内容与分镜检查

- 30s 竖屏顺序（逐镜时间/种子/步骤详见 `SHOTLIST.md`）：
  - 0.0–3.0 珊瑚礁湖「万珊瑚开」奇观 + 开船开火（`p19seed0`，实机 0:42.67）
  - 3.0–5.4 逆潮 / 雷暴（`p19r5` / `p19r1`）
  - 5.4–7.8 血月 / 鱼汛 / 沉雾 / 金潮（`p19r2` / `p19r0` / `p19r3` / `p19r16`）
  - 7.8–10.2 冰峡崩雪 / 沉船鸣炮 / 裂谷喷涌（`p19seed35` / `p19seed4` / `p19seed16`）
  - 10.2–14.2 清鱼升级 → 双选面板 → 进化「连环炮阵」（`p19firstrun5`）
  - 14.2–18.9 Boss 2:20 入场 → 二阶段转场「解锁【三向礁刺】」→ 红虚线斜纹扇区 + 琥珀船在安全缝（`p19seed0`）
  - 18.9–22.0 2:50 撤离倒计时 → 3:00 撤离成功结算（`p19firstrun5`，自动试玩至 3:00）
  - 22.0–26.5 首屏双入口卡 → 图鉴「新潮」→ 船坞 5 船 × 5 级
  - 26.5–30.0 落版（珊瑚实机帧压暗 + 标题/副标/适龄文案「适龄提示：本游戏适龄级别为 12+」）
- 60s 横屏在 30s 基础上补全 5 大奇观（含渔村灯潮）与 6 大异象完整轮播、Boss 入场/二阶段/新招 4.5s、撤离/结算/菜单/图鉴/船坞更长停留。
- P19-STORE 27 镜中 13 个「实机可拍」镜号全部覆盖（对照表见 `SHOTLIST.md` §1）。
- 所有画面由 rc1 单文件包逐帧 `update(1/30)+render()` 采集；未用旧版素材、静态图替代无法拍摄的镜头；未修改运行时。

---

## 5. 自检结果

| 项 | 结果 | 依据 |
|---|---|---|
| 前 3 秒出现「开船 + 一次进化/奇观」强画面，无大段 logo | 通过 | 0.0–3.0s 为 `coral` 实机：船绕锚点航行开火 +「万珊瑚开」花潮绽放 |
| 每镜来自 `p19-rc1` 实机 | 通过 | 采集入口唯一为 `deliver/P19-13/ocean-roguelike-p19-rc1.html`；证据 `clips-*.json` 记录每镜实机 t/biome/anomaly |
| 片中玩法元素在 rc1 包可复现 | 通过 | 6 异象种子、5 奇观锚点、升级/进化、Boss 三向礁刺、撤离/结算、入口卡/图鉴新潮/船坞均在 rc1 实机页面复现；`SHOTLIST.md` §2–§4 |
| 无旧版画面 / 静态图代替不可拍摄镜头 | 通过 | 不可拍摄项列入待补清单（§SHOTLIST 5），未用概念图顶替；落版仅用本片实机帧重绘 |
| 无 beta / preview 水印 | 通过 | Demo 已移除 `#hud` 调试 div；采集时页面 CSS 再次隐藏；成片无 preview/beta 字样 |
| 无版权音乐 | 通过 | BGM 由包内 `js/audio.js` 合成器按时间线实时录制（仅将预览 shim 的 WebAudio 句柄接到标准 AudioContext），未用外部曲 |
| 字幕/文案合规 | 通过 | 无「最 / 第一 / 稳赚 / 必赢」、无收益承诺、无 PvP/联机卖点；结算页「第一层 潮底」为真实游戏内终局层名，非宣传用语 |
| 适龄/隐私口径与 `docs/release/` 一致 | 通过 | 落版使用 `docs/release/适龄提示.md` §5.3 规范文案「适龄提示：本游戏适龄级别为 12+」；未自绘官方 12+ 标识（已在待补清单列明需补官方标识原图）；无隐私入口改口 |
| 未改 `js/**`、`assets/**`、`project.config.json` | 通过 | `git diff --stat p19-rc1 -- . ':!docs/handoff/P19-13' ':!deliver/P19-13'` 为空 |
| `docs/marketing` 未进打包白名单 | 通过 | 未改 `project.config.json` 或构建白名单 |
| 未把自动脚本冒充真人连续试玩 | 通过 | `SHOTLIST.md` §0 与 §2 明示：升级/进化为真实面板/真实 `_evolve` 的脚本化取景；撤离/结算为确定性自动试玩；连续真人 22s/65s 镜头列入待补 |
| 诚实标注采集环境 | 通过 | 明示 headless Chromium 无 GPU，走游戏内置 2D 海面回退；建议投放前真机复拍（WebGL 海面、触控） |

---

## 6. 已知边界 / 待补清单

详见 `docs/handoff/P19-13/SHOTLIST.md` §5，摘要：

1. 入口卡点击进入「海王试炼/每日潮汐」与模式内画面未拍（只拍首屏静态）。
2. 图鉴「新潮」滑动翻页/条目点击未拍（静态首屏）。
3. 开局→约 22s 首升级→约 65s 首进化「同一局连续、真实时间码」未连续录；当前为真实升级面板（落点 1:08.5）与真实 `_evolve`（1:04.6）取景。
4. 船坞升级回执 toast 未拍（只拍 5×5 矩阵）。
5. 色弱模式开关/灰阶对比（60-A10）未拍。
6. Boss 击杀高潮卡（60-A11 前半）未拍（当前只拍撤离/结算）。
7. 全片为 headless Chromium 2D 海面回退采集；正式投放前建议真机复拍。
8. 官方 12+ 适龄标识原图未提供，片尾只用规范文案、未自绘标识。
9. 无真人口播（字幕 + 包内 BGM）。

---

## 7. 复现与推送

- 复现命令见 `docs/handoff/P19-13/SHOTLIST.md` §4。
- 分支：`deliver/P19-13`（基于 `p19-rc1` 09c3b8a；仅新增 `deliver/P19-13/**`、`docs/handoff/P19-13/**`、`docs/handoff/REPORT_P19-13.md`）。
- 远程验证命令：`git ls-remote origin refs/heads/deliver/P19-13`
  - 推送交付物提交后实测输出（原始记录 `docs/handoff/P19-13/evidence/ls-remote.txt`）：
    ```
    39f223dd313a844a08daa9a4d2df78faeba684b0	refs/heads/deliver/P19-13
    ```
  - 说明：`39f223d` 为交付物（视频/Demo/镜头表/工具/本报告）提交；随后仅追加 `ls-remote` 证据文件与本段记录的文档提交，远端 `deliver/P19-13` HEAD 会再前进一个文档提交，可用同一命令复核。
