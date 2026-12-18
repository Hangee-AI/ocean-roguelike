# P20-04「升级三选 / 卡牌系统重做」交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P20-01` @ `372a0e9`（含 tokens / components / 6 个 SVG 图标）
- 分支：`deliver/P20-04`
- 代码提交：`8668a9b143ffd85335b83427b4869e6fb06942d9`（`feat(P20-04)`，本报告与证据/截图为后续 docs 提交）
- 证据目录：`docs/handoff/P20-04/evidence/`
- 截图目录：`docs/handoff/P20-04/screenshots/`（含 960×540 三选、三视口、旧/新对比）
- 探针/截图脚本：`docs/handoff/P20-04/tools/probe_p20_04.py`、`capture_p20_04.py`

## 0. 一句话结论

在 P20-01/02 的令牌与组件库上新增**唯一卡框组件** `CardFrame`（`js/design/card.js`），以纸面打底统一覆盖武器 / 被动 / 召唤 / 补给（道具）/ 进化 / 契约六类卡；三张卡在 1280×720、960×540、390×844 三视口互不遮挡，保留「一次选两张」流程，页眉一行同时给出双选进度与当前构筑；卡面信息规范（名称 ≤6 字、规则 ≤2 行、进化提示 1 行、固定字号 20/12/11）落到代码实测检查；补齐按下/选中/禁用三态、翻牌与盖章动效、短音效、模态层级（战斗状态条与 Boss 预警不被遮）；图标位按 P20-06 资产标准接入并留替换位（当前接 P20-01 六图标，禁止浅色圆团与 emoji）。门禁：build-gate PASS、check:text 33/0、check:pack 281 文件 3.89MB（≤4MB）、p18_gate 22/0/0、regress 650/0、P20-04 探针 81/81、P20-01 探针 39/39；**未改玩法数值、未新增卡**。

## 1. 统一卡框系统（`js/design/card.js`）

同一套 `CardFrame(ctx, rect, view, opts)` 覆盖全部卡种，不再按卡种各画一套框：

| 槽位 | 规范 | 实现 |
|---|---|---|
| 打底 | 纸面（`PaperCard`）二选一 | 统一纸面打底 + 切角 + 纸纤维/墨渍；不按卡种换底 |
| 稀有度边饰 | 形状 + 文字双线索（色弱可辨） | `CARD_RARITY`：普通 1 点/细线、稀有 2 点/双线+角饰、史诗 3 点/角饰+双侧刻记、传说 4 点/朱砂双线+上下菱形+大角饰；顶带同时写稀有度文字 |
| 卡种题签 | 短标签 | `CARD_KIND`：武器 / 被动 / 召唤 / 补给 / 进化 / 契约；只换题签不改框 |
| 图标主视觉位 | 方形版位 + 四角定位线，无圆团/光环/位图 | `js/design/icons.js` `drawCardIcon`：P20-06 pack → P20-01 六 SVG → 线描兜底 → 单字方章 |
| 名称 | 固定 20px 粗体，≤6 字 | `CARD_SPEC.nameSize=20` / `nameMax=6`；超限截断显示但记违规，不缩字号 |
| 一句规则 | 固定 12px，≤2 行 | 升级卡读 config 实时数值；新武器/新召唤用短规则表 `WEAPON_CARD_RULE`；按字折行，超行记违规 |
| 进化路径 | 固定 11px，1 行高亮签 | `_evoHintFor` 输出「→形态 2/2·1/1 / 差1张→形态 / 可进化→形态 / 就绪→形态 / 推进入口 / 补给·不进进化」；就绪/临门加粗染色 |
| 页脚 | 固定 11px 等宽推进 | 等级（Lv→Lv / 形态质变 / 新武器）或契约代价收益 |

卡种覆盖：
- **武器 / 被动 / 召唤 / 道具（补给）**：`js/levelup.js` 三选面板全部经 `CardFrame` 绘制（旧 `_drawCard` / `_drawCardStacked` / 分卡种配色旧框已移除）。
- **进化**：`evolve` 卡同为 `CardFrame`，传说边饰 + 原武器承接小方章（不画圆团），题签「进化」。
- **契约**：`js/contracts.js::renderOffer` 改为同一 `CardFrame`（纸面 + 边饰 + 图标位 + 名称 + 规则 + 1 行倒计时提示 + 代价/收益页脚），按钮改用组件库 `PrimaryButton` / `SecondaryButton`；`offerLayout` 命中区保持兼容。

## 2. 三选布局与页眉

- 三张卡无遮挡、等宽同槽位：
  - 1280×720：3 列，卡 280×390，摆放在页眉/重抽之间；
  - 960×540：3 列，卡 280×336，页眉顶 `y=66` 起、卡 `y=140..476`、重抽 `y=484..518`，三卡互不重叠且全在屏内；
  - 390×844：行式堆叠（图标左、名称/规则/进化右），3 行各 374×168，`y=184/360/536`，底部重抽/回执完整可见。
- **保留「一次选两张」**：`picksRequired` 仍取 `CONFIG.progression.picksPerLevel`（2）；第一张后同面板保留、`picksLeft=1`、已选卡禁选，第二张后才关闭。
- **页眉一行**：`双选 0/2` 墨牌 + `构筑` 短方章（放不下时自动收敛为 `构筑 N 件` / `+N`）+ 右侧 `武 x/4 · 被 y/3`；旧的「被动槽已满，只出升级与武器」整句说明与副标题长句删除；新手提示只作一行小眉，不铺大段文案。卡片规则按字折行并禁止 13+ 字符不换行长串。
- 960×540 可读性：名称 20px、图标主视觉位 96px、规则 12px、进化签 11px 加粗；文字对比度全部 ≥4.5（探针实测）。3 秒内可读出三张卡是什么并定位底部进化签。

## 3. 卡面信息规范落代码

`CARD_SPEC`（`js/design/card.js`，冻结常量）：
- `nameMax: 6`、`ruleMaxLines: 2`、`evoMaxLines: 1`；
- 固定层级与字号：`nameSize: 20`、`ruleSize: 12`、`evoSize: 11`、`footerSize: 11`，层级顺序 `icon → name → rule → evo → footer`；
- `checkCardSpec(ctx, view, opts)` 同时做静态与实测检查：名称长度/宽度、规则折行数、进化提示单行宽度、禁止长 token；任何超限只记录 `violations`，**不回缩字号**（Canvas 不传 `maxW` 压缩）；
- `LevelUp` 每帧把实测结果写入 `levelup.cardSpec = { checked, violations }`，测试卡片时写入 `lastCardLayouts[i].violations`，探针断言实际三选 0 违规；契约卡同样写入 `contracts.lastCardSpec` 并由探针断言 0 违规；
- 违反规范时名称按 6 字截断显示、规则最多画 2 行 / 进化 1 行，文案必须改写（新增 `WEAPON_CARD_RULE` 为 15 件武器提供短规则，避免新武器用长段图鉴文案）。

## 4. 状态 / 动效 / 音效

- **三态**：`pressed`（下压 2px、黄铜高亮双线、顶部内阴影、切阴影）、`selected`（墨色压暗 + 朱砂双框 + 「已选」方印）、`disabled`（纸面压暗；已选卡同时 `disabled=true`，重复点击给回执并拒绝）。
- **翻牌**：入场 0.2s 翻牌（背面墨底黄铜浪纹/「择」印 → 侧转 → 正面），逐张 0.03s 错峰；`LevelUp.renderBackdrop` 与卡面内容分层，遮罩先于 HUD 绘制。
- **盖章**：选中后 0.22s 印章由 1.85 倍回落 + 朱砂冲击环；重复点击/不可用触发 `cardDeny`。
- **短音效**（`js/audio.js`）：`cardFlip`（纸页翻动+上行轻音）、`cardStamp`（低频落章+纸面回弹）、`cardDeny`（短促下行否定）；`game.js` 在开面板/选卡/拒绝时触发，保留原 `levelup`/`evolve` 音。

## 5. 模态层级（不遮 Boss 预警与战斗状态）

- `game.render`：升级三选激活/淡出时，先画 `levelup.renderBackdrop(ctx)`（墨海遮罩）→ 重画 `boss.renderOver`（世界前摇预警）→ 画 HUD → 再画卡面内容；Boss 处于 `telegraph / rise / moveLabelT>0` 时在卡面之后再压一层 `renderOver`，保证前摇预警不被卡片挡住。
- HUD 新增 `modalCompact` 紧凑战斗状态条（`_renderModalHud`）：保留血条/经验条/等级/阶段 + 击杀/时间/距风暴 + Boss/撤离横幅；三选/契约模态期间不再叠道具槽、小地图、构筑条、技能圆盘与摇杆，避免与卡片互压。
- `_renderBanner` 在 `hideBanner` 为真时仍放行 Boss/危险类横幅；紧凑态横幅下移到状态条下方（横屏 `y=40`、竖屏 `y=58`），页眉让出安全高度（390 竖屏页眉 `y≥100`）。
- 契约弹层同样使用紧凑 HUD，遮罩顶部完整留空（横屏 62px / 竖屏 94px），战斗状态条与 Boss 横幅保持原亮度可读。

## 6. 图标位接入 P20-06 标准

- `js/design/icons.js` 新增：
  - `ICON_ASSET_STANDARD`：`{ id:'P20-06', viewBox:32, stroke:1.6, endpoints:'round', format:'svg-path', bitmap:false, roundBlob:false, emoji:false, slot:'js/design/icons.js#installIconPack' }`；
  - `installIconPack(pack)` / `clearIconPack()` / `iconSlotInfo()`：P20-06 交付后按 `{ version, viewBox:32, stroke:1.6, icons:{ id:[[kind,path],...] } }` 注册即替换全部图标位；非法 viewBox/描边会被拒绝；
  - `drawCardIcon`：优先 P20-06 pack → P20-01 六 SVG（`broadside / lightning / sail / compass / evo_broadside / evo_lightning`）→ 调用方线描兜底 → 单字切角方章；无位图圆团、无 emoji。
- 当前状态：`iconSlotInfo().source === 'P20-01-six'`，替换位已由探针验证（安装/拒绝非法包/清除复原）。`tools/build_icons.mjs --check` 通过（6 个 SVG 与生成数据一致），`check_old_style` 的圆团图标/emoji 扫描均为 0。

## 7. 门禁与证据

| 检查 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**（117 文件 / 322 本地 import，缺失 0；模拟器步骤按环境跳过） | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS 281 文件 / 3.89 MB（≤4.00 MB）** | `evidence/check-pack.txt` |
| 单一数据源 | `node tools/check_single_source.mjs` | **PASS 全部** | `evidence/check-single-source.txt` |
| 旧样式清理 | `node tools/check_old_style.mjs` | **PASS**（UI 范围 0 命中；全 js 历史 111 为既有非三屏遗留） | `evidence/check-old-style.txt` |
| 图标可复现 | `node tools/build_icons.mjs --check` | **PASS** | `evidence/check-icons.txt` |
| P18 门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt` |
| 回归（完整 650） | `python3 tools/regress/run.py` | ****PASS 650 / 0**** | `evidence/regress-full.txt` |
| P20-04 探针 | `python3 docs/handoff/P20-04/tools/probe_p20_04.py` | **PASS 81 / 81**（三视口布局/规范/三态/动效音效/图标替换位/模态层级/契约/色弱对比度） | `evidence/p20-04-probe.json`、`p20-04-probe.txt` |
| P20-01 探针 | `python3 docs/handoff/P20-01/tools/probe_p20.py` | **PASS 39 / 39**（组件库回归未破） | 实跑输出 39/39 |
| 648 | 未重跑 | 仅 UI/卡面视觉与模态排版，未改战斗数值/发牌权重/卡池（无新增卡） | — |

说明：`build-gate` 全量模拟器重编译同基线 P17/P20-01 的环境限制（无 `douyinide` 窗口），以 `--skip-sim` 语法/模块图 + `p18_gate` + `regress` + 真实构建浏览器探针覆盖运行路径。

## 8. 截图（旧/新对比与三视口）

目录：`docs/handoff/P20-04/screenshots/`

- `old-vs-new_levelup_960x540.png`：旧 `deliver/P20-01` @ `372a0e9` vs 新 P20-04 同机位 960×540 三选对比。
- 新 960×540：`new_levelup_960x540.png`（自然三选）、`new_levelup_icons_a_960x540.png` / `new_levelup_icons_b_960x540.png`（P20-01 六图标 + 两进化）、`new_levelup_pressed_960x540.png`、`new_levelup_selected_960x540.png`、`new_levelup_colorblind_960x540.png`、`new_levelup_boss_960x540.png`、`new_contract_960x540.png`。
- 三视口：`new_levelup_1280x720.png`、`new_levelup_960x540.png`、`new_levelup_390x844.png`（及 icons a/b 三视口）。
- 旧基线：`old_levelup_1280x720.png`、`old_levelup_960x540.png`、`old_levelup_390x844.png`（由 `/workspace/repo-old` 的 `372a0e9` 独立 worktree 同脚本拍摄）。

## 9. 分支与远端状态（推送 401 阻塞，已交 bundle）

- 本地分支：`deliver/P20-04`，基于 `deliver/P20-01` @ `372a0e9`。
- 本地产出提交：
  - 代码：`8668a9b143ffd85335b83427b4869e6fb06942d9`（`feat(P20-04)`）
  - 报告/截图/证据：`6724815c4be9810b30f9c5e167aefe8557880adc`（`docs(P20-04)`）
  - 其后另有 docs-only 提交补录 401 阻塞与本 bundle 路径。
- 远端 URL 不含 token；推送前已检查 `.git/config` 无残留 `credential.helper`（输出 `no-helper`）。
- 推送尝试：PAT 仅通过临时 `GIT_ASKPASS` 注入（Username → `x-access-token`，Password → 环境变量 `P20_PAT`），`GIT_TERMINAL_PROMPT=0`，非 force。
- **结果：401 鉴权失败，已按规则立刻停手**：
  - `git push -u origin deliver/P20-04` → `remote: Invalid username or token. Password authentication is not supported for Git operations.`（未推送任何提交，未伪造 `git ls-remote` 证明）
  - 用同一 PAT 调 `https://api.github.com/user` → `HTTP:401 {"message":"Bad credentials"}`，确认是 PAT 本身失效/过期而非本地 `credential.helper` 抢占（探针脚本验证 Username/Password 输出正常）。
  - 证据：`docs/handoff/P20-04/evidence/push-status.txt`。
- 交付 bundle（备用，含 `372a0e9..deliver/P20-04` 全量提交）：
  - `/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P20-04/p20-04-deliver.bundle`
  - SHA256 与交接说明见同目录 `SHA256.txt` / `HANDOFF.md`。
- `git ls-remote` 证明：**无（推送 401，未连接远端成功；不报假 push）**；待有效 PAT 重试后用 `git bundle` 或重新推送补录。

## 10. 已知限制 / 未做

- 无 `douyinide` 模拟器窗口：`build-gate` 全量重编译步骤无法在本机执行（同基线限制），已以 `--skip-sim` + `p18_gate` + `regress` + 浏览器探针覆盖。
- P20-06 图标包未回来：当前图标位接 P20-01 六 SVG，其余武器/被动/道具/进化沿用线描矢量/单字方章（已按 P20-06 标准留 `installIconPack` 替换位），未新增位图/圆团/emoji。
- 648 未重跑：本轮不改 `js/config.js`、`js/content.js`、`js/codexdata.js` 的数值/卡池/发牌概率，无新增卡；仅卡面文案短规则表与 UI 呈现变化。
- 联机 PvP 的独立侧栏 `js/pvp/choice-ui.js` 属线上 PvP 专用非模态面板，不在离线三选/卡框覆盖范围，未跨 owner 改动。
- 视觉/手感最终由用户拍板；本报告仅提供同机位 old/new 截图、探针数据与门禁证据。
