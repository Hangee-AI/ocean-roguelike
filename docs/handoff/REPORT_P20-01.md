# P20-01 + P20-02「墨海手记」三屏换装与组件库 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：tag `p19-rc1`（`09c3b8a`）
- 分支：`deliver/P20-01`（P20-01 + P20-02 同分支）
- 代码提交：`117f1f09be1f1a7a8e865662c43d5c8633497456`（本报告与证据/截图/视频为后续 docs 提交；`screenshots/SHA.txt` 记录代码 SHA）
- 推送状态：已推送 `deliver/P20-01` 到 origin（非 force，远端 SHA 见 §6）
- PAT 仅通过临时 `GIT_ASKPASS` 注入，未落盘、未进 remote URL、未写入日志/报告
- 证据目录：`docs/handoff/P20-01/evidence/`
- 截图：`docs/handoff/P20-01/screenshots/new/`（三视口：1280×720 / 960×540 / 390×844；旧版对照在 `screenshots/old/`）
- 视频：`docs/handoff/P20-01/video/p20-old-vs-new-60s.mp4`（60.0s / 1280×720 / H.264）
- 风格板：`docs/art/P20/01-风格板.md` + 3 张旧界面标注图 `old-{menu,levelup,hud}-issues.png`
- 旧样式清单：`docs/handoff/P20-01/旧样式清理清单.md`

## 0. 一句话结论

在真实可运行构建里把**主菜单、升级三选、战斗 HUD** 换成「墨海手记」：局外纸/墨/朱砂印/黄铜扣/绳索，局内 HUD 为钉在甲板上的黄铜刻度；建立集中令牌（`js/design/tokens.js`）、13 个组件（`js/design/components.js`）与 6 个可复现 SVG 木刻/铜版画图标（`assets/icons/svg/*.svg` → `js/design/icon-data.js` → `js/design/icons.js`），并在真实构建内提供 `?uikit=1` 组件示例页（键盘 + 触控）。UI 范围旧色值/旧字体/圆团图标/开发文字命中 **0**；`build-gate --skip-sim` PASS、`check:text` 33/0、`check:pack` 280 文件 3.86MB（≤4MB）PASS、`p18_gate` 22/0/0 PASS、`regress`（见 §4）PASS、P20 探针 39/39 PASS；未改任何战斗数值与胜率目标。

## 1. 改前 → 改后

| 屏幕 | 改前（p19-rc1） | 改后（P20） | 证据 |
|---|---|---|---|
| 主菜单 | 深绿半透明面板 + 铜绿描边（`rgba(11,32,28,0.88)` / `rgba(8,26,24,0.88)`）、旧铜绿主行动、首页常驻 `v0.5.0 · 种子`、`preview · 拖动=摇杆` 开发文字 | 风暴墨海手绘海面（浪线/月轮/远帆/纸纹）+ 旧纸标题签（墨字 + 朱砂「怒潮」两字印 + 黄铜扣）+ 纸面选择牌 + 两张模式入口纸卡 + 手记纸页控制台；唯一黄铜主按钮「起锚出海」；「进入」降为墨线次按钮；开发文字全部移除 | `screenshots/new/new_menu_{1280x720,960x540,390x844}.png`、`old-menu-issues.png` |
| 升级三选 | 深绿卡底 + 铜绿顶带 + 圆形光环位图图标（圆团）、深绿协同小框、深色近似默认按钮的重抽 | 墨海遮罩 + 旧纸 `PaperCard` + 墨字；分类仅靠题签/描边/朱砂「进化」方印；6 个 SVG 木刻/铜版画图标接入（两武器/两被动/两进化）；重抽为描边次按钮；已选盖朱砂「已选」印 | `new_levelup_{view}.png`、`new_levelup_icons_a/b_{view}.png`、`old-levelup-issues.png` |
| 战斗 HUD | 深绿半透明面板 + 旧铜绿血条 + 旧位图构筑/道具图标（圆团/圆环）+ 霓虹散点小地图 | 墨底黄铜刻度牌（切角 + 角钉 + 刻度）；血条/经验条 `Bar`（黄铜刻度）；右上信息板铜牌化；小地图黄铜框 + 角钉 + 刻度；构筑条/道具槽改 SVG 线描 / 木刻线描 / 单字方章；技能/冲刺/蓄力为圆形黄铜刻度盘；状态徽章保留形状+线型+文字三重冗余 | `new_hud_{view}.png`、`old-hud-issues.png` |
| 组件库 | 仅 `E1` 常量与旧 `drawPanel/drawButton`，无集中令牌/图标/示例页 | `js/design/tokens.js`（颜色/字体/字号/间距/圆角切角/描边/阴影/纹理/动效/触控）；`js/design/components.js`：PrimaryButton / SecondaryButton / IconButton / Panel / PaperCard / InkCard / Tabs / Bar / Tooltip / Modal / Toast / IconBadge / SafeArea；主/次按钮 默认/按下/禁用/聚焦；`?uikit=1` 示例页（真实构建内） | `new_uikit_{view}.png`、`new_modal_{view}.png`、`evidence/p20-probe.json` |
| 图标系统 | 升级/HUD 依赖位图 PNG（AI 位图圆团） | 6 个 SVG 源 + 生成器 `tools/build_icons.mjs` + Canvas 路径解析器（含圆弧）`js/design/icons.js`；统一 32×32 viewBox / 1.6 描边 / 圆角端点；16/24/32/48 可辨；无位图依赖 | `assets/icons/svg/*.svg`、`new_icons_{view}.png`、`evidence/check-icons.txt` |

### 1.1 6 个新图标（SVG 矢量，已接入升级面板）

| ID | 名称 | 类型 | 32px 验证 |
|---|---|---|---|
| `broadside` | 舷侧火炮 | 武器 | `new_levelup_icons_a_390x844.png` / `new_icons_*` |
| `lightning` | 引雷桅杆 | 武器 | 同上 |
| `sail` | 风帆 | 被动 | `new_levelup_icons_b_390x844.png` / `new_icons_*` |
| `compass` | 罗盘 | 被动 | 同上 |
| `evo_broadside` | 连环炮阵 | 进化 | `new_levelup_icons_b_390x844.png` / `new_icons_*` |
| `evo_lightning` | 风暴之心 | 进化 | `new_levelup_icons_a_390x844.png` / `new_icons_*` |

复现：`node tools/build_icons.mjs`（生成）与 `node tools/build_icons.mjs --check`（校验源一致性）。

### 1.2 规则落实

- 一屏只有一个主按钮：主按钮 brass（`PrimaryButton`），次级入口降级（`SecondaryButton`/纸面行/墨线小钮）。探针实测主菜单 `primaries === 1`。
- 8px 栅格：间距 `SPACE.xxs=4`（仅角标/注记）到 `8/16/24/32/40/48/64`；组件内边距按 8 的倍数。
- 面板最多两级层次：背景 → `PaperCard`/`InkCard`；卡内不再叠第三层阴影面板（如升级卡协同条用纸面内嵌墨线签）。
- 触控区 ≥44px：`PrimaryButton` 实高 46–72、`SecondaryButton` 44+、`IconButton` 44×44、`hit()` 默认 `min=44`；探针实测主按钮 ≥44。
- 键盘与触控：组件支持 `state` 四态；示例页 `Tab/方向键` 移焦点、`Enter/Space` 启用、`Esc` 关闭模态，触控点按同热区；探针实测触控点主按钮 +1、键盘 Enter +1、Tab 移焦、Esc 关模态。
- 低画质/色弱：`settings.palette()` 改为令牌（色弱档 danger/safe 不再红绿对立），状态/预警保留形状+线型+文字；探针以 `quality=low + colorblind=true` 实跑 HUD 无报错。
- 禁止项：旧深绿半透明面板、浏览器默认按钮、纯白正文、无来源霓虹青、emoji、浅色圆团图标、黑框 HUD、开发用文字均已清理（见 §3）。

## 2. 组件清单（P20-02）

令牌（`js/design/tokens.js`）：`COLOR`（ink/tide/wave/brass/bone/cinnabar + 同色相派生）、`FONT`（display/body/data）、`TYPE`、`LINE`、`SPACE`（8px 栅格）、`RADIUS`（含切角）、`STROKE`、`SHADOW`、`TEXTURE`、`MOTION`、`TOUCH`、`ICON`。

组件（`js/design/components.js`，业务页面只引用）：
`PrimaryButton`、`SecondaryButton`、`IconButton`、`Panel`、`PaperCard`、`InkCard`、`Tabs`、`Bar`、`Tooltip`、`Modal`、`Toast`、`IconBadge`、`SafeArea`（`safeRect`/`withSafeArea`）。

示例页：`js/uikit.js`，真实构建启动参数 `?uikit=1`（或宿主调用 `game.openUiKit()`），5 个页签覆盖全部组件、三态、6 个图标 16/32/48 尺寸、模态/轻提示、安全区示意；`uikit` 激活时接管渲染/更新/触摸，不依赖 preview.html 独有逻辑。

## 3. 旧样式清理

机检命令：`node tools/check_old_style.mjs`（结果见 `evidence/check-old-style.txt` / `.json`，逐项位置见 `旧样式清理清单.md`）。

- 三屏 + 组件库 + 交互层（11 个文件）：旧色值/旧深绿面板 **0**；旧字体 **0**；残留圆团图标 **0**；开发用文字 **0**；emoji **0**；手写色值 **0**（仅 `tokens.js` 定义）。
- 全 js 历史遗留（非本轮三屏范围）：`121` 处（`worldmap.js=61`、`artstyle.js=16`、`content.js=16`、`contracts.js=13`、`runEvents.js=4`、`postfx.js=3`、`ship.js=3`、其余各 1），已登记 P20-06 全量替换，未在本轮跨模块改动。

## 4. 门禁与证据

| 检查 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁（语法/模块图） | `node tools/build-gate.mjs --skip-sim` | **PASS**（116 文件 / 315 import，缺失 0） | `evidence/build-gate.txt` |
| 构建门禁（含模拟器窗口） | `node tools/build-gate.mjs` | 本机无 IDE 窗口，模拟器步骤 FAIL（环境限制；语法/模块图通过） | 本次输出 |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `evidence/check-text.txt` |
| 单一数据源 | `node tools/check_single_source.mjs` | **PASS 全部** | `evidence/check-single-source.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS 280 文件 / 3.86 MB（≤4.00 MB）** | `evidence/check-pack.txt` |
| 旧样式清理 | `node tools/check_old_style.mjs` | **PASS**（UI 范围 0；全 js 历史 121 已披露） | `evidence/check-old-style.txt` |
| 图标可复现 | `node tools/build_icons.mjs --check` | **PASS**（6 个 SVG 与生成数据一致） | `evidence/check-icons.txt` |
| P18 门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt` |
| 回归（quick） | `python3 tools/regress/run.py --quick` | **PASS 521 / 0** | 本次输出 |
| 回归（完整 650） | `python3 tools/regress/run.py` | **PASS 650 / 0**（完整档：20 局混合模式 + Monkey + 连续 10 局） | `evidence/regress-full.txt` |
| P20 三视口组件探针 | `python3 docs/handoff/P20-01/tools/probe_p20.py` | **PASS 39 / 39**（触控/键盘/模态/图标/低画质+色弱/唯一主按钮/无 console 错误） | `evidence/p20-probe.json`、`p20-probe.txt` |
| 648 | 未重跑 | 未改战斗数值/胜率目标；仅 UI 视觉与组件 | — |

说明：`build-gate` 全量模式在本环境因无 `douyinide`/项目窗口而停在窗口发现（与基线 P17 记录的环境限制一致）；已用 `--skip-sim` 完成语法与模块图门禁，并用真实构建浏览器回归/探针覆盖运行路径。

## 5. 截图 / 视频 / SHA

- 代码 SHA：`117f1f09be1f1a7a8e865662c43d5c8633497456`（`screenshots/SHA.txt` 同值；视频片头/片尾标注）
- 三视口截图（真实构建 `preview.html` = 打包同源 `game.js`，同一种子 `scan0`）：
  - `screenshots/new/new_menu_{1280x720,960x540,390x844}.png`
  - `screenshots/new/new_levelup_{1280x720,960x540,390x844}.png`
  - `screenshots/new/new_levelup_icons_a_{...}.png`（舷侧火炮 / 引雷桅杆 / 风暴之心）
  - `screenshots/new/new_levelup_icons_b_{...}.png`（风帆 / 罗盘 / 连环炮阵）
  - `screenshots/new/new_hud_{1280x720,960x540,390x844}.png`
  - `screenshots/new/new_uikit_{...}.png`、`new_icons_{...}.png`、`new_modal_{...}.png`
  - 旧版对照：`screenshots/old/old_{menu,levelup,hud}_{1280x720,960x540,390x844}.png`（`/workspace/old` 为 `p19-rc1` 独立 worktree）
- 60 秒旧版 vs 新版对比视频：`docs/handoff/P20-01/video/p20-old-vs-new-60s.mp4`
  - `ffprobe`：`duration=60.000000`，1280×720 H.264，约 4.45MB
  - 段落：片头 6s → 主菜单对比 12s → 升级三选对比 12s → HUD 对比 12s → 组件库/图标 10s → 交付核对 8s
- 旧界面问题标注图：`docs/art/P20/old-menu-issues.png`、`old-levelup-issues.png`、`old-hud-issues.png`
- 风格板：`docs/art/P20/01-风格板.md`

## 6. 分支与远端证明

- 本地分支：`deliver/P20-01`，HEAD = `43de775`（代码 `117f1f0` + 报告/截图/视频/证据 `7b06707` + 推送阻塞记录 `43de775`；其后另有 docs-only 远端证明提交）
- 首次推送 401 根因（已排查并修复）：本地 `.git/config` 残留了克隆时写入的 `credential.helper`（`!f() { echo username=x-access-token; echo "password=$GHTOKEN"; }; f`），优先级高于 `GIT_ASKPASS` 且当时环境无 `GHTOKEN`，导致向 Git 返回空密码；PAT 本身有效（`curl -H "Authorization: Bearer $TOKEN" https://api.github.com/user` 返回 `200`，token 长度 93）。
- 处理：仅移除本地 `.git/config` 的残留 `credential.helper`（不改代码、不重建分支、不改 remote URL）；按提示分别返回 `Username → x-access-token`、`Password → $GH_TOKEN` 的临时 `GIT_ASKPASS`（Python `memfd_create`，不落盘）配合 `GIT_TERMINAL_PROMPT=0` 非 force 推送成功。
- 推送输出：`* [new branch] deliver/P20-01 -> deliver/P20-01`（RC 0）。
- 推送后 `git ls-remote origin refs/heads/deliver/P20-01` 原始输出（见 `evidence/ls-remote.txt`）：

```
43de775a55a36d9f5109ce9e6debc5f3c40f1526	refs/heads/deliver/P20-01
```

- 本地 `git rev-parse HEAD`：`43de775a55a36d9f5109ce9e6debc5f3c40f1526`
- `git remote -v`：`origin https://github.com/Hangee-AI/ocean-roguelike.git`（fetch/push 均不含 token）
- 交付 bundle（保留备用）：`/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P20-01/p20-01-deliver.bundle`

## 7. 已知限制 / 未做

- 无 `douyinide` 模拟器窗口：`build-gate` 全量重编译步骤无法在本机执行，已跑 `--skip-sim` 语法/模块图 + `p18_gate` + `regress`（真实浏览器）+ `probe_p20`。
- 6 个 SVG 图标为 P20-01 首批可扩展样例；其余武器/道具/进化图标仍走现有矢量兜底/单字方章，P20-06 由美术主持全量替换。
- 全 js 剩余 121 处旧色值位于三屏之外的历史模块（`worldmap/artstyle/content/contracts/postfx` 等），本轮未跨 owner/模块改动，已在清理清单中逐文件披露。
- 角色视觉与手感最终由用户拍板；本报告只提供同机位前后截图/视频与门禁数据。
