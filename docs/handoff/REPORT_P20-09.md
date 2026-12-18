# P20-09 结算 / 新手引导 / 设置 / 暂停 / 转场 / UI 音效统一 · 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（PAT 仅通过临时 `GIT_ASKPASS` 注入，未落盘、未写入 remote URL / commit / 报告）
- 基线：`p20/integration` @ `99870a3`（P20-INT5，含 P20-01/03/04/05/06/10）
- 分支：`deliver/P20-09`
- 证据目录：`docs/handoff/P20-09/evidence/`
- 截图目录：`docs/handoff/P20-09/screenshots/`
- 探针：`docs/handoff/P20-09/tools/probe_p20_09.py`

## 0. 一句话结论

在 `p20/integration @ 99870a3` 上完成 P20-09：结算页、新手引导、设置、暂停、四处转场、五类 UI 音效全部收敛到「墨海手记」纸面 / 纸签 / 黄铜刻度语言。结算页只保留「再来一局 / 回船坞」两个主/次按钮，并补齐本局进化武器图标与名称、Boss 击杀、异象名、奇观触发；设置页统一为纸面面板并新增音乐/音效四档音量，全部开关真落盘真生效；暂停为纸签 + 两个按钮；四处转场统一 0.36s（减少动效 0.12s）、输入锁 0ms；UI 五类短音效统一三角波 + 0.036 峰值增益并跟随音效音量档。未改玩法数值与判定，未触碰 P20-07 的海图选择/船坞/图鉴/模式选择面板，`hud.js` 仅做新手提示纸签安全位与 `_setBanner` 兼容签名、`card.js` 未改。门禁全部通过（详见 §3），P20-10 快照仅重定 HUD/结算 6 张并 18/18 通过。

## 1. 改动清单（改前 → 改后）

### 1.1 结算页（`js/result.js`、`js/game.js::_resultStats`）

| 项 | 改前 | 改后 |
|---|---|---|
| 整体版式 | 深墨底 + `E1` 旧扁平风格 + 旧 `drawCard/drawButton/drawTag`；文字直接压海面 | 墨海暗角 + 旧纸主卡（切角/四角铜钉/内描线/纸纤维）+ 纸面统计/航迹卡 + 底部黄铜刻度；全部令牌化（`js/design/tokens.js`） |
| 胜负/死因/避免提示 | 死因卡为旧深色卡片 | 保留标题、死因卡（死因图腾/死因/避免提示 `tip`）、失败复盘（`nearMiss/nextTip`）；改为纸签卡片 + 朱砂边 |
| 本局进化武器 | 只有一行 `★ 进化名` 文本，无图标 | `stats.evoList`（图标键 `evo_<weapon>` + 名称）；图标优先 P20-01 SVG 线描（连环炮阵/风暴之心），其余回退既有进化图标/单字朱砂印；图标 + 名称并排 |
| Boss 击杀 | 只有 `（含巨兽 +N）` 附注 | 本局航迹纸签：`斩杀巨兽 · {bossName}` + 朱砂「兽」印；`stats.bossName` 由 Game 注入 |
| 异象名 | 结算页无展示 | 本局航迹纸签：`异象 · {name}`；`stats.anomaly` 来自 `game.anomaly` / `runEvents.anomaly` |
| 奇观触发 | 结算页无展示 | 本局航迹纸签：`奇观 · {name} · 已触发`；`stats.spectacle` 来自 `game.spectacle.def/stats` |
| 主/次按钮 | 「再闯一潮 / 收帆回港」+ 终局三列按钮，文案随场景变化 | 唯一主/次按钮：**「再来一局」**（黄铜主按钮）+ **「回船坞」**（纸面次按钮），带黄铜刻度；终局下潜/广告/分享录屏降为上方辅助纸签/文字链，不抢主次层级 |
| 原有信息 | 分数/评级/四项统计/构筑/遗物/今日目标/图鉴/榜单/种子 | 全部保留；纸面重排，960×540 失败页压缩后仍能同屏显示进化武器 + Boss/异象/奇观 |

### 1.2 新手引导（`js/hud.js` 最小调用兼容、`js/onboarding.js` 保持 P19-10 收敛）

| 项 | 改前 | 改后 |
|---|---|---|
| 条数与不重播 | P19-10 已收敛 `ORDER=['control','target','levelup']`，逐条写档 | 保持 3 条上限与逐条落档不重播；`dash/event/intro` 不返回 |
| 提示样式 | 走 HUD 顶部横幅纸签，横屏单行可能横向压到左上血条/右上信息板 | 提示纸签（`_paperTag` + 黄铜底缘刻度 + 黄铜 accent）：竖屏放在左侧构筑/道具之下（y≥`leftBottom+12`），横屏只占左右 HUD 之间的中缝，最多 2 行；新增 `_lastBannerRect` 供探针/避让读取 |
| 不遮控件 | 未针对新手提示做几何校验 | 390×844 与 960×540 实测提示纸签与血条/信息板/摇杆/动作键/暂停键均无交叠（§4） |

### 1.3 设置 / 暂停（`js/menu.js`、`js/settings.js`、`js/game.js`、`js/audio.js`）

| 项 | 改前 | 改后 |
|---|---|---|
| 设置面板 | 深墨 `InkCard` 面板 + 深色文字 | 统一纸面 `PaperCard`（墨海遮罩 + 旧纸主卡 + 四角铜钉 + 黄铜刻度），反馈二级面板同样纸面；纸面关闭钮与纸面分隔线 |
| 设置项 | 震动/战斗反馈/音乐开/音效开/画质/降低震动/降低特效/色盲/文字/法务/引导（11 行） | 仍 11 行，键位不变（兼容回归/探针）：`震动反馈`、`战斗反馈`、`音乐音量`（静音/低/中/高）、`音效音量`（静音/低/中/高，带四格黄铜刻度）、`画面质量`、`镜头震动`、`减少动效`、`色弱友好配色`、`字号大小`、`隐私政策/用户协议`、`新手引导·重看` |
| 音量档 | 仅音乐/音效布尔开关 | `Settings.musicVol/sfxVol` 四档（0/1/2/3 → 增益 0/0.35/0.68/1）；旧档布尔自动迁移（false→静音，true→高）；`Sound.setMusicVolume/setSfxVolume` 即时 ramp；UI 短音效走 `sfxGain` 跟随音效音量档 |
| 真落盘真生效 | 布尔开关部分即时生效 | 全部经 `Settings.set/save` 写入 `nuchaogufan_settings_v1`，刷新后恢复；画质→渲染档/缩放、镜头震动→震屏归零、减少动效→特效/后处理 0 档 + 转场 0.12s、色弱→palette/升级面板、字号→`ui.scale`、震动→`platform.vibrate` 开关、音乐/音效→Sound 音量（§4 实测） |
| 暂停 | 仅升级三选面板有「暂 停」纸签，无独立暂停界面 | 局内新增暂停：HUD 底部/顶部纸签「暂停」按钮（单人/同屏离线；联机不暂停）+ `Esc/P`；暂停面板为墨海遮罩 + 旧纸卡 + 纸签「暂 停」+ **两个按钮：继续航行（主）/ 回船坞（次）**；暂停期间世界/计时/血量冻结，音频压低，继续/回船坞均清输入 |

### 1.4 转场（新增 `js/transition.js`、`js/game.js`、`js/result.js`）

| 转场 | 改前 | 改后 |
|---|---|---|
| 进入战斗 | `fade=1`，`dt*2.8`（≈0.357s），独立实现 | 统一 `transitionDuration('enter') = 0.36s`；减少动效 0.12s；墨色遮罩 + 黄铜收束线，输入锁 0ms |
| Boss 入场后 | 无独立转场 | Boss 入场演出（P19-07 既有 2.0/2.4s 演出）结束或被跳过后，接统一 0.36s（减少动效 0.12s）转场；输入锁 0ms |
| 结算 | 结果面板内部 0.20s 淡入 | `result.appearDur = 0.36s`（减少动效 0.12s），内容淡入 + 统一墨色退场遮罩 |
| 回菜单 | 直接切换 | `_toMenu` 触发统一 0.36s（减少动效 0.12s）墨色转场；输入锁 0ms |
| 输入 | 无统一口径 | 四处转场只做视觉过渡，不 `input.enabled=false`、不吞点击；实测 `inputLockMs=0`（≤600ms 约束） |

### 1.5 UI 音效（`js/audio.js`、`js/menu.js`、`js/game.js`）

| 项 | 改前 | 改后 |
|---|---|---|
| 类别 | 只有通用 `ui`（square 0.03）与卡片 `cardDeny`（square 0.016） | 统一五类：`UI_SFX = { button:'ui_btn', toggle:'ui_toggle', confirm:'ui_confirm', cancel:'ui_cancel', error:'ui_error' }`；`ui` 兼容别名指向按钮类 |
| 音色/音量 | 波形/增益不一 | 五类统一 `triangle` 波形 + 0.036 峰值增益 + 短包络；只以单音/两音上行/下行/低音区分；`cardDeny` 同步为错误类音色 |
| 跟随音量档 | 只有开关 | 全部走 `sfxGain`，跟随设置音效音量四档；`sfxVol=0` 时静默；无 WebAudio 上下文时 `play` 入口静默返回不抛错 |
| 接入点 | 菜单/结算/暂停多播通用 `ui` | 菜单按钮/切换/确认/取消/错误按交互语义选类；结算按钮确认/错误；暂停打开/继续/回船坞；设置行切换/完成/关闭；P20-04 的 `cardFlip/cardStamp/cardDeny` 事件名保留 |

## 2. 改前 → 改后（用户可见）

- **结算页**：从旧深墨扁平风格 → 旧纸航海手记；只保留「再来一局 / 回船坞」两个主次按钮；本局进化武器图标+名称、斩杀巨兽、异象名、奇观触发全部在「本局航迹」纸签区可见；死因卡与避免提示保留。
- **新手引导**：3 条上限、不重播；纸签样式（纸底 + 黄铜刻度）；390/960 均不遮血条、摇杆、动作键、暂停键。
- **设置**：深墨面板 → 纸面手记；新增音乐/音效四档音量；所有开关真落盘真生效。
- **暂停**：新增纸签 + 两个按钮的暂停面板；世界冻结；可继续或回船坞。
- **转场**：进入战斗 / Boss 入场后 / 结算 / 回菜单统一 0.36s（减少动效 0.12s），不遮输入。
- **UI 音效**：按钮/切换/确认/取消/错误五类统一音色与音量，跟随音效音量档。

## 3. 门禁与验收（最终结果）

| 检查 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 121 文件 / 模块图 121 文件 340 条本地 import，缺失 0 | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：主包 249 文件 / 3.91 MB（≤4.00 MB）；分包 31 文件 / 0.23 MB；忽略规则 24/24 | `evidence/check-pack.txt` |
| 单一数据源 | `node tools/check_single_source.mjs` | PASS 全部 | `evidence/check-single-source.txt` |
| 旧样式清理 | `node tools/check_old_style.mjs` | PASS（UI 范围旧色/旧字体/圆团/开发文字/emoji 均 0；手写色值 0） | `evidence/check-old-style.txt` |
| P18 门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt` |
| 回归完整 | `python3 tools/regress/run.py` | **PASS 650 / 0**（20 局混合模式 + Monkey + 连续 10 局） | `evidence/regress-full.txt` |
| P20-01 探针 | `python3 docs/handoff/P20-01/tools/probe_p20.py` | **PASS 39 / 39** | `evidence/p20-01-probe.txt`、`.json` |
| P20-04 探针 | `python3 docs/handoff/P20-04/tools/probe_p20_04.py` | **PASS 81 / 81** | `evidence/p20-04-probe.txt`、`.json` |
| P20-05 探针 | `python3 docs/handoff/P20-05/tools/probe_p20_05.py` | **PASS 39 / 39** + 随机 10 帧 | `evidence/p20-05-probe.txt`、`.json` |
| P20-09 探针 | `python3 docs/handoff/P20-09/tools/probe_p20_09.py` | **PASS 65 / 65**（三视口） | `evidence/p20-09-probe.json` / `.txt` |
| P20-10 快照回归 | `python3 tools/ui_snapshots/run.py` | **PASS 18 / 18**（6 屏 × 3 视口，`changed=0.0000%`） | `evidence/snapshots-result.json` / `snapshots.txt` |
| P20-10 快照自测 | `python3 tools/ui_snapshots/run.py --self-test` | **PASS**（正常 0 差异；注入标题右移 48px 判定失败 3.6462%） | `evidence/snapshots-selftest.txt` |
| 发布门禁 CI | `node tools/release-check.mjs --skip-sim` | **PASS 5 项** | `evidence/release-check-ci.txt` |
| 字体缺字 | `node tools/fonts/check_fonts.mjs` | **PASS 0 缺字** | `evidence/check-fonts.txt` |
| P20-10 守卫 | `node tools/checks/p20_10_guards.mjs` | PASS | `evidence/p20-guards.txt` |
| 图集校验 | `node tools/assets/build_atlas.mjs --check` | PASS（8 图集 / 38 帧） | `evidence/assets-check.txt` |
| P19-10 探针 | `python3 docs/handoff/P19-10/tools/probe_p19_10.py` | **PASS 44 / 44**（含新手提示 ≤3 不重播） | `evidence/p19-10-probe.txt`、`.json` |
| 648 | — | 本轮不跑（B 类 UI/表现层，未改玩法数值/判定） | — |

> 回归补充说明：全量回归首次在 Monkey 阶段出现 1 项失败（随机点击进入联机大厅后，静态预览页面仍尝试连接默认开发服 `ws://127.0.0.1:8787/ws`，浏览器打印连接拒绝）。修复为 `Menu._netUrl()` 仅在页面实际运行于 8787 端口时才使用开发默认地址（`?server=` / 构建注入 `__NET_URL` / 生产未注入空串逻辑均不变），静态预览与离线包不再尝试连接不存在的本地服；复跑全量回归 **650/0**，`断网联机` 25/25 通过。

## 4. 转场时长与输入锁实测（`evidence/p20-09-probe.json`，960×540 实测）

统一规格（`js/transition.js`）：`TRANSITION_DUR=0.36s`、`TRANSITION_DUR_REDUCED=0.12s`、`TRANSITION_INPUT_LOCK=0ms`、ease `cubic-bezier(0.22, 1, 0.36, 1)`。

| 转场 | 正常时长 | 减少动效时长 | 输入锁 | 帧推进实测（dt=0.03） |
|---|---:|---:|---:|---|
| 进入战斗 `enter` | **360 ms** | **120 ms** | **0 ms** | 13 步（0.39s，含取整） |
| Boss 入场后 `boss` | **360 ms** | **120 ms** | **0 ms** | 12 步（0.36s；入场演出结束/跳过后触发） |
| 结算 `result` | **360 ms** | **120 ms** | **0 ms** | 12 步（`result.appearDur=0.36`） |
| 回菜单 `menu` | **360 ms** | **120 ms** | **0 ms** | 12 步（0.36s） |

- 四处均 ≤ 0.6s；「减少动效」(`reduceFx`/`reduceShake`/`reduceMotion`) 均降到 0.12s ≤ 0.2s。
- 输入锁实测恒为 0ms（转场仅做视觉遮罩，不置 `input.enabled=false`、不吞点击），满足「不许遮输入超过 0.6s」。
- 逻辑记录：`evidence/p20-09-probe.json` → `transitions`（含每次 `durMs` / `inputLockMs`）。

## 5. 降级实跑（reduceFx / reduceShake / 色弱）

| 档位 | 实测 | 截图 |
|---|---|---|
| `reduceFx=true`（减少动效） | `_fxTier=0`、`vfx.quality=0`、`postfx.tier=0`；四处转场 120ms；无报错 | `screenshots/reduceFx_960x540.png` |
| `reduceShake=true`（减弱镜头震动） | `camera.shakeScale=0`，`addShake(20)` 后 `camera.shake=0`；无报错 | `screenshots/reduceShake_960x540.png` |
| `colorblind=true`（色弱模式） | `palette().danger=#E26A56` / `safe=#6FBDB1` 可分；升级面板 `levelup.colorblind` 同步；无报错 | `screenshots/colorblind_960x540.png` |
| 设置落盘 | 改 `quality/reduceShake/reduceFx/colorblind/textScale/musicVol/sfxVol/vibrate` 后刷新页面全部恢复；音乐/音效档驱动 `sound.musicVol/sfxVol`（低 0.35 / 中 0.68）；字号驱动 `getUiScale()=1.3`；震动开关 `_evolve` 路径实测 on=1/off=0 | `evidence/p20-09-probe.json` → `settings` |

## 5.1 UI 五类短音效实测

- 类别：`ui_btn`（按钮）/ `ui_toggle`（切换）/ `ui_confirm`（确认）/ `ui_cancel`（取消）/ `ui_error`（错误，`cardDeny` 同步为同音色）。
- 音色/增益：五类统一 `triangle` 波形 + `0.036` 峰值增益（探针 spy `Sound._tone` 实测）；`sfxVol=0` 静音、`sfxVol=2` → 0.68；无 WebAudio（`ok=false`）静默降级无异常。
- 接入：菜单按钮/设置切换/关闭/主行动、结算确认/错误、暂停打开/继续/回船坞均按语义选择类别；`ui` 兼容别名保留。

## 6. P20-10 快照基线重定说明

- 本次外观改动仅影响 **HUD**（新增局内暂停纸签按钮）与 **结算页**（整页 P20 纸面重做）。
- 重定基线后 `git status tools/ui_snapshots/baseline` 仅 6 张变化：`hud_{1280x720,960x540,390x844}.png`、`result_{1280x720,960x540,390x844}.png`；其余 12 张（menu/levelup/shipyard/worldmap）逐字节未变。
- 重定后 `python3 tools/ui_snapshots/run.py` 18/18 逐像素 0 差异；`--self-test` 正常对比 PASS、注入标题右移 48px 仍被判定失败（changed=3.6462%），未放宽阈值。

## 7. 截图

- 三视口（1280×720 / 960×540 / 390×844）：
  - 结算胜利：`screenshots/result_win_{1280x720,960x540,390x844}.png`
  - 结算失败（含死因/避免提示）：`screenshots/result_loss_{...}.png`
  - 设置纸面面板：`screenshots/settings_{...}.png`
  - 暂停纸签+两按钮：`screenshots/pause_{...}.png`
  - 新手引导纸签：`screenshots/onboard_tip_{...}.png`
- 降级实跑：`screenshots/reduceFx_960x540.png`、`reduceShake_960x540.png`、`colorblind_960x540.png`

## 8. 残留 / 待拍板

- 视觉与手感（纸面结算信息密度、暂停按钮在 HUD 的位置、主/次按钮配色）最终由用户拍板；本报告提供三视口同机位截图与数据。
- Boss 入场演出本身仍沿用 P19-07 的 2.0/2.4s 展示（非本次「Boss 入场后转场」；转场 0.36s 不锁输入）；如需把旧 Boss 入场展示也压到 ≤0.6s，需另开任务确认，避免影响 P19-07 演出验收。
- 未改 P20-07 的海图选择/船坞/图鉴/模式选择四块面板；未改 `js/design/card.js`；`hud.js` 仅改新手提示横幅纸签安全位与 `_setBanner` 兼容参数。
- 无 `douyinide` 窗口，`build-gate` 全量模拟器重编译沿用 `--skip-sim`（与 P20-01/04/05/10 同环境限制）。
- 648 未跑：本卡为 B 类 UI/表现层，未改武器/鱼/道具/BOSS/发牌/胜率数值与判定。

## 9. 分支与交付

- 本地分支：`deliver/P20-09`（基于 `p20/integration @ 99870a3`，非 force）。
- 代码/证据提交：`009395b0a2682304dc72042d91a8bc944a9252e5`（`feat(P20-09): 结算/新手引导/设置/暂停/转场/UI 音效统一为墨海手记纸面与纸签`；本报告为后续 docs 提交）。
- 推送：已推送 `deliver/P20-09` 到 origin（RC 0，`* [new branch] deliver/P20-09 -> deliver/P20-09`）；未推 main、未改其他分支。
- 推送后 `git ls-remote origin refs/heads/deliver/P20-09`：`009395b0a2682304dc72042d91a8bc944a9252e5	refs/heads/deliver/P20-09`。
- PAT 仅通过临时 `GIT_ASKPASS`（Username→`x-access-token`，Password→token）注入，未写入 remote URL / `.git/config` / commit / 报告；推送前确认本地无残留 `credential.helper`。
- 交付物：`deliver/P20-09` 分支、`docs/handoff/REPORT_P20-09.md`、`docs/handoff/P20-09/{evidence,screenshots,tools}`、`tools/ui_snapshots/baseline/` 重定的 HUD/结算 6 张基线。
