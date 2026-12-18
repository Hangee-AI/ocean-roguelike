# REPORT · P20-13V2 对外 Demo / 30s 卖点片 / 商店截图重建到 p20-rc2

> 基线：tag `p20-rc2` → commit `57476088a9e6a3a97fd50ac9813ec3e106ff8cab`（2026-12-15）
> 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
> 交付分支：`deliver/P20-13V2`
> 执行日期：2026-12-19
> 证据目录：`docs/review/p20/P20-13V2/`（含 `evidence/`、`store/`、`SHOTLIST.md`、`STORE_SCREENSHOT_DIFF.md`、`tools/`）

## 1. 结论

1. **对外 Demo 已重建到 rc2**：基于 `p20-rc2`（`5747608`）重新构建单文件离线 HTML（文件名带 `p20-rc2`），`file://` 离线完整一局实测 **win=true / 180.0s / 11200 分 / 736 击杀 / 0 错误 / 0 外网请求**；5 次全新 context 验证离线/冷启/点击可玩均通过。
2. **30s 竖屏卖点片已重出（1080×1920）**：全部画面来自 rc2 单文件包逐帧 `update(1/30)+render()`；0.0–2.8s 即「开船出海 + 万珊瑚开」实机动作（无 logo 开场）；覆盖 P19-STORE 全部 13 个「实机可拍」镜；并补拍入口卡点击、船坞升级回执、色弱对比、Boss 击杀高潮、成就页翻页 44px 热区，图鉴「新潮」因该版本无滚动/条目点击交互未造假（见 `SHOTLIST.md` §3）。
3. **商店截图刷新**：给出 `p19-rc1`（旧素材基线）与 `p20-rc1`（P20-14 修复前）分别对 `p20-rc2` 的四组 before/after 对照（结算 / 图鉴 / 390 HUD / 船坞），并列出**必须替换**的旧图清单；另产出 11 张 rc2 `1080×1920` 商店候选图。
4. **如实标注采集方式**：全部为 Chromium headless 实机 + 脚本化取景 / 状态注入 / 脚本化真实 `onTap` / 自动试玩；无 GPU 走游戏内置 2D 海面回退；**不是真机、不是真人连续试玩**。
5. **全部门禁通过**：`build-gate --skip-sim` PASS、`check:text` 33/0、`check:pack` PASS（主包 218 文件 3.90 MB ≤4MB）、`p18_gate` 22/0/0、`test:regress` 650/0；按任务要求未重跑 648。
6. **未改运行时**：`js/**`、`assets/**` 零改动；仅 `project.config.json` 新增 `packOptions.ignore` 的 `deliver` 目录（防止交付物混入小游戏包，主包仍 3.90MB）。

---

## 2. 交付物（路径 / 大小 / sha256）

| 交付物 | 路径 | 大小 | sha256 |
|---|---|---:|---|
| 对外 Demo（单文件离线 HTML，rc2） | `deliver/P20-13V2/ocean-roguelike-p20-rc2.html` | 6,476,502 B | `d2d201dd7dfea3f87a203b31445353bff7036e7a78af7d5e80fd934fb492d162` |
| 30s 竖屏卖点片（1080×1920） | `deliver/P20-13V2/p20-13v2-30s-vertical-1080x1920.mp4` | 27,736,231 B | `f58851ffa5c982348a7911b36a40fbc54bd94a320260f7dc6e08a1e61f3cc916` |
| rc2 商店候选图 11 张（1080×1920） | `deliver/P20-13V2/store-shots/` | 见 `MANIFEST.json` | 逐张见 `deliver/P20-13V2/SHA256SUMS` |
| 校验清单 | `deliver/P20-13V2/SHA256SUMS` | 14 行 | — |
| 镜头表（含覆盖/补拍/待补/采集口径） | `docs/review/p20/P20-13V2/SHOTLIST.md` | — | 见 git |
| 商店截图对照与必须替换清单 | `docs/review/p20/P20-13V2/STORE_SCREENSHOT_DIFF.md` | — | 见 git |
| 本报告 | `docs/handoff/REPORT_P20-13V2.md` | — | 见 git |
| 证据（验证/门禁/视频探测/对照图） | `docs/review/p20/P20-13V2/evidence/`、`store/` | — | 见 git |
| 采集/复现工具 | `docs/review/p20/P20-13V2/tools/{capture_film,compose_video,make_bgm,verify_demo,verify_clean_run,capture_store_diff}.py` | — | 见 git |

### 视频规格（ffprobe，原始证据 `docs/review/p20/P20-13V2/evidence/video-probe.json`）

- H.264 High · 1080×1920 · 30fps · yuv420p color_range=tv · 7.19 Mbps
- AAC LC · 48000Hz · stereo · 191.7 kbps
- `duration=30.000000`，`size=27,736,231` B，总码率 7.40 Mbps
- 响度（`volumedetect`，`evidence/video-loudness.txt`）：平均 **-15.7 dB** / 峰值 **-3.8 dB**

---

## 3. 对外 Demo 详情

- **构建**：沿用 `docs/handoff/P19-01/tools/build-playable.mjs`，从 `p20-rc2`（`5747608`）重新构建：
  `--version 57476088a9e6a3a97fd50ac9813ec3e106ff8cab --label "P20-13V2 rc2" --from p20-rc2`
- **后处理**：仅将 `<title>` 改为「怒潮孤帆 · P20-rc2 可玩 Demo」；rc2 预览页本身无 `#hud` 调试 div；未改任何游戏逻辑/资源。
  - 构建原始 HTML：6,476,495 B / `41d92d28d0e788b1ea1785c57a112f2778892c1c985ca7af42beea7d5313adee`
  - 交付 HTML：6,476,502 B / `d2d201dd7dfea3f87a203b31445353bff7036e7a78af7d5e80fd934fb492d162`（证据 `evidence/demo-manifest.json`）
- **离线完整一局**（`verify_clean_run.py`，`file://` + `set_offline(True)`，种子 `p19firstrun5`，`evidence/clean-run-rc2.json`）：
  - 判定 **PASS**（`ok=true`），`scene=result`，**`win=true`、`time=180.0`、`score=11200`、`Lv=9`、`kills=736`**
  - Boss：`reef` @ 140s；首次进化 62.1s（深渊拖网）；进化 2 次（连环炮阵 / 深渊拖网）
  - 错误 **0**；外网请求 **0**（唯一请求 `file:///.../ocean-roguelike-p20-rc2.html?seed=p19firstrun5&tlm=off`）
- **冷启与可操作**（`verify_demo.py --runs 5`，1080×1920 @DPR2.5，阻断全部 http/https + offline，`evidence/demo-verify.json`）：
  - 网络请求：仅 `file://` 1 个，`offlineOkAll=true`（5/5）；报错 0（5/5）
  - 打开即主菜单：`scene=menu`，标题「怒潮孤帆 · P20-rc2 可玩 Demo」，按钮 `start/world/lobby/codex/shipyard/daily/today/help/settings` 就绪，画布 1080×1920
  - 冷启到菜单可点：中位 **1,415.4 ms**（1,338.5–1,546.4 ms）；点击「起锚出海」到进入游戏可操控：中位 **331.7 ms**（326.7–334.6 ms）

---

## 4. 30s 竖屏卖点片内容

- **采集口径**：rc2 单文件包在 Chromium headless 中逐帧 `update(1/30)+render()` 取 1080×1920 原生帧；CSS 432×768 @DPR2.5；无 GPU 走游戏内置 2D 海面回退；`#hud` 隐藏，成片无 `preview`/`beta`。详见 `SHOTLIST.md` §0。
- **结构（27 镜 + 落版，900 帧 = 30.0s）**：
  - 0.0–2.8s 珊瑚礁湖「万珊瑚开」奇观 + 开船开火（前 3 秒可辨识实机动作，无 logo）
  - 2.8–7.2s 六种潮汐异象快切（逆潮/雷暴/血月/鱼汛/沉雾/金潮）
  - 7.2–10.2s 五海奇观（珊瑚/冰峡/墓场/裂谷/渔村，本次补齐渔村）
  - 10.2–13.6s 清鱼 → 真实自然升级面板「潮流闸口 双选 0/2」→ 真实 `_evolve` 进化「连环炮阵」
  - 13.6–19.0s Boss 2:20 上涌 → 二阶段转场「招式池切换：解锁【三向礁刺】」→ 新招前摇红虚线斜纹 + 安全缝 → 色弱开启同置景对比 → Boss 击杀高潮卡
  - 19.0–21.2s 2:50 撤离倒计时 → 3:00 撤离成功结算（自动试玩，win 180s）
  - 21.2–27.0s 入口卡真实点击进每日潮汐（每日种子横幅）→ 图鉴新潮 → 成就页真实翻页 44px → 船坞 5×5 → 船坞升级回执 toast → 设置色弱模式开关
  - 27.0–30.0s 落版（标题/副标/「适龄提示：本游戏适龄级别为 12+」）
- **P19-STORE 13 个「实机可拍」镜全部覆盖**（对照见 `SHOTLIST.md` §1）。
- **P19-13 §5 待补项**：补拍 4/5（入口卡点击、船坞升级回执、色弱对比、Boss 击杀高潮）；图鉴「新潮」滚动/条目点击在 rc2 无此交互未补（改拍成就页真实翻页 44px）；真机复拍、官方 12+ 标识原图、真人配音仍列待补（`SHOTLIST.md` §3）。
- **BGM**：包内 `js/audio.js` 合成器实时录制（临时副本将预览 shim WebAudio 接到标准 AudioContext），未用外部曲；经 ffmpeg loudnorm 归一。
- **合规文案**：无「最/第一/稳赚/必赢」、无收益承诺、无未上线 PvP/联机卖点；适龄口径与 `docs/release/适龄提示.md` §5.3 一致。结算页真实 UI「第一层 潮底」为游戏内终局层名，非宣传用语。

---

## 5. 商店截图刷新（rc1 vs rc2）

详见 `docs/review/p20/P20-13V2/STORE_SCREENSHOT_DIFF.md`；原始截图与 17 张对照面板在 `docs/review/p20/P20-13V2/store/`。

### 5.1 几何/热区（机读）

| 项 | p19-rc1 `09c3b8a` | p20-rc1 `fd3e590` | p20-rc2 `5747608` |
|---|---|---|---|
| 结算 share/record 有效热区 | 92×35（all44=false） | 92×35，与 endgame 重叠 92×10 ×2 对 | **92×44 explicit，重叠 0，all44=true** |
| 图鉴成就翻页 | 56×20 | 56×20 | **56×44** |
| 390 暂停×冲刺 | 旧版无 `_pauseBtnRect` | 重叠 7px，点 (210,792) 触发暂停 | 暂停 x155..207，overlap=**false** |
| 390 混战+Boss+撤离 overlap | 0（旧版布局） | **3** | **0** |
| 960 船坞面板/行高 | h330 / rowH30 / gap38 | h330 / rowH30 / gap38（9 对行重叠） | **h440 / rowH48 / gap56（0 重叠）** |

### 5.2 必须替换的旧图/旧素材

- **必须整体弃用**：`deliver/P19-13/ocean-roguelike-p19-rc1.html`、`deliver/P19-13/p19-13-30s-vertical-1080x1920.mp4`、`deliver/P19-13/p19-13-60s-horizontal-1920x1080.mp4`（本次未重出 60s 横屏，不得继续投放）、`docs/marketing/P19/evidence/*` 16 张旧美术实机图。
- **四组必须替换（p20-rc1→rc2 隔离差异）**：
  - 结算页所有旧图（`result_*`：390/960/1280 均须换；share/record 92×35→92×44、重叠 2 对→0）
  - 图鉴成就页所有旧图（`codex_tab8_*`：翻页 56×20→56×44，390 差异 6.52%）
  - 390 HUD 旧图（暂停纸签左移 8px、Boss 横幅下移、overlap 3→0，overlap 图差异 9.99%）
  - 960×540 船坞旧图（面板 330→440、行 30→48、行距 38→56，差异 14.58%）
- **P20-14 未改可保留（仅当旧图已是 p20-rc1 之后）**：`codex_tab9` 新潮（0.00%）、船坞 390/1280（0.00%）。
- 已交付 `deliver/P20-13V2/store-shots/` 11 张 1080×1920 rc2 候选图（`MANIFEST.json` 注明逐张采集方式：状态注入 / 脚本化取景 / 自动试玩）。

---

## 6. 门禁与复跑

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 121 文件；模块图 121 文件 / 346 条本地 import，缺失 0 | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：主包 218 文件 **3.90 MB**（≤4.00MB）；分包 92 文件 1.35 MB；忽略规则回归 24/24 | `evidence/check-pack.txt` |
| P18 门禁 | `python3 tools/p18_gate.py --out ...` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt` / `.json` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0**（分段证据见下） | `evidence/regress-full.txt` |

说明：

- `project.config.json` 在 `packOptions.ignore` 新增 `{ "type": "folder", "value": "deliver" }`：否则 `deliver/P20-13V2` 内的离线 HTML 与 27MB 视频会被 `package-check` 计入小游戏主包导致 FAIL；加入后主包仍为 218 文件 / 3.90 MB（与 rc2 基线一致，无运行时文件增减），`docs/marketing` 未进入任何白名单。
- **`test:regress` 环境说明（如实）**：本沙箱无 GPU，默认 WebGL/SwiftShader 路径在 `[5] Monkey` 660 次鼠标点击下逐帧阻塞（10 分钟仅完成约 10 次点击）。因此分段执行同一脚本、未改任何测试断言/阈值：
  - 默认路径（无浏览器参数补丁）跑第 1–4 段 + 20 局混合模式：**627 项通过 / 0 失败**（`evidence/regress-main-default.txt`）；
  - 临时 `PYTHONPATH` `sitecustomize.py` 仅在 Playwright `launch` 追加 `--disable-webgl --disable-gpu`，走游戏内置 2D 海面回退（P18 门禁已独立验证「无 WebGL 可完成一局」），跑 `[5] Monkey` + `[6] 连续 10 局`：**23 项通过 / 0 失败**（`evidence/regress-monkey-2dfallback.txt`）；
  - 合计 **650 通过 / 0 失败**，合并证据 `evidence/regress-full.txt`；未改仓库任何测试/运行时文件。
- **648 未重跑**：按任务要求不重跑；rc2 相对 rc1 仅合入 P20-14 的 `js/result.js`、`js/menu.js`、`js/hud.js`、`js/game.js` UI 热区/布局修复，未改玩法数值与发牌/伤害/波次/撤离逻辑，且本次 `test:regress 650/0` 与离线完整一局（win/180s/11200/736）与 P20-INT7 记录一致。

---

## 7. 写入边界与改动清单

- 新增：`deliver/P20-13V2/**`、`docs/review/p20/P20-13V2/**`、`docs/handoff/REPORT_P20-13V2.md`。
- 修改：`project.config.json`（仅新增 `packOptions.ignore` 对 `deliver` 目录的忽略；不改 AppID/合规字段/运行时白名单）。
- **未改**：`js/**`、`assets/**`、`game.js`、`game.json`、`docs/release/**`、`docs/marketing/**`、构建脚本与门禁阈值。
- `docs/marketing` 未加入打包白名单；交付物 `deliver/` 被 ignore，不影响小游戏包体。

---

## 8. 推送与 git ls-remote 证明

- 推送命令：`GIT_ASKPASS=<临时脚本> GIT_TERMINAL_PROMPT=0 git -c credential.helper= push origin HEAD:refs/heads/deliver/P20-13V2`（非 force；未推 `main`；未移动任何 tag）
- 交付物提交：**`19c50ebbea9722ec39b6acde8bc4e352087bc821`**（`feat(P20-13V2): rc2 对外 Demo、30s 竖屏卖点片与商店截图重建`）
- 推送结果：**SUCCESS**，`5747608..19c50eb  HEAD -> deliver/P20-13V2`（新建远端分支）；未触发 403/401。
- 推送后 `git ls-remote origin refs/heads/deliver/P20-13V2 refs/heads/main refs/tags/p20-rc1 'refs/tags/p20-rc1^{}' refs/tags/p20-rc2 'refs/tags/p20-rc2^{}'` 实测输出（原始记录 `docs/review/p20/P20-13V2/evidence/ls-remote.txt`）：

```text
19c50ebbea9722ec39b6acde8bc4e352087bc821	refs/heads/deliver/P20-13V2
28244a074c7b9d66eeaa8784973392cf43709bac	refs/heads/main
c08de15401f68a635a0eb3cc52a07cc26b5ee103	refs/tags/p20-rc1
fd3e59035c7288cfa99068a35cd77d57b8ecb78d	refs/tags/p20-rc1^{}
47c4d8caf6a80a12762a90f5cbcd4e4c7785c0e4	refs/tags/p20-rc2
57476088a9e6a3a97fd50ac9813ec3e106ff8cab	refs/tags/p20-rc2^{}
```

- 核对：`main` 未推（仍为 `28244a07...`）；`p20-rc1` 未移动（`c08de154...` → `fd3e5903...`）；`p20-rc2` 未移动（`47c4d8ca...` → `57476088...`）。
- 说明：本报告与本段证据随后作为 docs-only 提交推送，远端 `deliver/P20-13V2` HEAD 会再前进一个文档提交（可用同一 `ls-remote` 命令复核；最终记录见 `evidence/ls-remote-final.txt`）。
- 凭据：PAT 仅经临时 `GIT_ASKPASS`（Username→`x-access-token`，Password→token）使用，未写入 remote URL / git config / 报告 / 日志 / 提交；未使用 force push。
