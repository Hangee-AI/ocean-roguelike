# P18-E3 UI 全面重构 · 交付报告

- 任务：P18-E3「UI 全面重构」（《怒潮孤帆_P18_总攻任务书》E3）
- 分支：`deliver/P18-E3`
- 写入范围：`js/ui.js`、`js/theme.js`、`js/menu.js`、`js/levelup.js`、`js/result.js`、`js/hud.js`、`js/actions.js`（仅渲染/UI 配色）、`js/actionconfig.js`（仅 `ui` 颜色）、`js/settings.js`（仅色盲调色板）、`js/game.js`（仅 `render()` 文字缩放挂载 + HUD 道具槽绘制），以及本任务说明/证据 `docs/handoff/P18-E3/`。未改玩法数值、Boss 逻辑、控制方案、`project.config.json`、未新增引擎依赖。

## 0. 最终基线与合入顺序

- 最终 `p18/ui-base`：`e58cf7e`（merge: P18-E4 + P18-A1 into p18/ui-base）
- 最终 `deliver/P18-E3`：基于 `p18/ui-base @ e58cf7e`，本报告与代码同提交（commit: `feat(P18-E3): UI 全面重构（E1 token/组件统一/三视口/文字缩放/双人归属）`）
- 合入顺序（实际执行）：`main @ 28244a0` → **E4**（`deliver/P18-E4 @ 8eccf0d`，git merge 快进）→ **A1**（共享包 `P18-A1-bundle.tar.gz` 内只有 `p18a1.patch`，无 git bundle；用 `git apply --3way` 应用，手工合并 3 处冲突，保留 E4 的 `input.reset` / 面板暂停清输入与 A1 的单面板双选/卡池）→ **E3**（本报告）。
  - 冲突 1：`js/game.js::_openChoices` 末尾：A1 重写抽卡/双选，E4 在 `levelup.open` 前加 `_cancelCharges/input.reset`；两者都保留。
  - 冲突 2：`js/menu.js::_renderHelp`：保留 E4 的「冲刺 / 穿甲自动充能」两行，并把「升级」替换为 A1 的「同一面板连选 2 张」。
  - 冲突 3：`js/menu.js::_layoutShipViewer`：1280×720 冷启动 `gap/ch` 修复同时被 B1-1-r2 与 A1 带入，合并为一行。
- 合入后先验证：`build-gate --skip-sim` PASS；`check:text` 33/0；`test:regress --quick` 252/0；再开始 E3。

## 1. 一句话结论

按 E1《美术宪法》把一级/二级界面全部收敛到一套**扁平、单一铜绿、无渐变、无模糊投影、受光统一左上**的组件与 token：主菜单、模式选择、船坞/选船、局内 HUD、升级面板、结算/死亡、图鉴、设置、每日/契约入口与双人 HUD 全部使用同一套按钮/卡牌/资源条/标签/弹窗/页签/横幅；重要操作命中区 ≥44px；全局文字缩放（标准 / 1.15 / 1.3）通过 Canvas `font` 包装统一生效，并在三视口复测不溢出/不遮挡；主菜单「起锚出海」**1 次点击直接开局**；图鉴旧退役内容明确标「档案」。门禁：`build-gate --skip-sim` PASS、`check:text` 33/0、`test:regress` 381/0、三视口点击探针 console/pageerror/HTTP=0。

## 2. 改了什么

### 2.1 E1 token 与组件层
| 文件 | 改动 |
|---|---|
| `js/ui.js` | 新增 E1 token（`#04100F/#081A18/#0B201C/#102A24/#2A1E14/#3A2A1C/#6FAF98/#8FC4B0/#D8C7A4/#D6E2DC/#B9C9C2/#A0B2AA/#73857E/#B4655A/#E2ECE7`）；新增统一 `drawPanel`/`drawCard`/`drawButton`/`drawTag`/`drawBar`/`drawDivider`/`hitBox`；面板统一 2–3px 小圆角、1px 暗边+上左 1px 受光+偏移暗底（无 blur 阴影）；按钮支持 primary/secondary/ghost/ad/danger/disabled 与按下位移反馈；全局 `setUiScale` + `patchContext` 包装 Canvas `font` setter，使所有直接写 `ctx.font` 的旧绘制也跟随 1.15/1.3 缩放；`tintImage` 统一单色图标缓存。 |
| `js/theme.js` | 三套主题统一落到 E1 唯一色板（只保留字体气质差异），删除 B/C 的浅色/白底/金色/青蓝/糖果色与 `radius:12`、`shadow:true`。 |
| `js/ui.js` 兼容 | 保留旧导出 `MOTION/UI/roundRect/panel`，避免其它模块 break。 |

### 2.2 各界面
| 界面 | 改动 |
|---|---|
| 主菜单 | 删除舷窗烘焙/木纹牌/黄铜铭牌/玻璃渐变/绳线纹理；改用 E1 扁平控制台 + 选择牌（单色矢量图标：模式罗盘/船型剪影）；主行动「起锚出海」1 次点击直接开局（不再默认绕海图）；「海图·大世界」保留独立入口；窄屏底部入口短文案（今日/最佳/须知/设置）；标题去渐变与发光，只留上左受光+铜绿竖线；竖屏模式/船型牌 44px。 |
| 模式选择 | 5 行扁平列表；封面彩图改为单色矢量图标（罗盘/双环/波纹/旗）；难度标签统一 `drawTag`（标准/合作=铜绿，进阶=旧纸铜，困难/极难=危险红）；选中行左侧 2px 铜绿条；行命中 ≥44px。 |
| 船坞/升级商店 | 遗迹计数牌扁平化；改造行统一 `_card` 扁平卡；320×568 改 2 列紧凑态（11 项全展示、行高 67 ≥44、不裁末项），390/1280 保持单列/双列并去掉旧渐变竖线；已满/可买/不足状态分层明确。 |
| 选船 | 320×568 修复立绘/三阶卡/数值三区重叠：立绘+数值并排、三阶卡横排下方；三阶卡窄卡只显示「阶名+当前」不压字；船型图标统一单色材质（不再金/蓝/棕分层）；前后翻页箭头方向修正；按钮命中 ≥44。 |
| 局内 HUD | 血条/经验条改 `drawBar`；面板/底衬改 E1 扁平件；技能键/冲刺键去外发光改 1px 铜绿细环+就绪呼吸 ≤2px；P2 归属改旧纸铜；双人 320 血条收窄防重叠，团队击杀/计时下移；道具槽改 E1+单色道具图标（10px 字）；构筑徽章/双人技能图标 `tintImage` 单色；横幅色统一铜绿/危险红。 |
| 升级面板（A1 2.0） | 保留 A1 单面板双选、不可重复选、重抽禁用、补位/保底与卡面文案；视觉改 E1 扁卡：分类色带+单色剪影图标+细线边框，移除金/紫/蓝分类底、渐变卡底、外发光、彩色稀有度画框；协同条/已选遮罩/关闭高亮改旧纸铜/铜绿；320/390/1280 卡高与顶栏留白按缩放适配（320×568 顶栏不再出屏）。 |
| 结算/死亡 | 去径向光/胜利金射线/渐变遮罩；E1 扁平遮罩+顶部一条胜/负色细线；主/次/广告/分享按钮统一 `drawButton`（主按钮 44px、左铜绿条、按下位移）；死因卡扁平化+单色图腾；评级/新纪录/遗物行/构筑徽章统一 E1 色；320 按钮宽度修正不再贴边。 |
| 图鉴/档案 | 320 竖屏 9 个页签改 5×2 / 44px 高；1280 侧栏页签加大到 44 步距；进度条改 `drawBar`；选中页签扁平高亮；旧退役武器/进化分组标题明确写「档案 · 旧船坞（历史内容）」，条目 tag 改「档案」；生态/海图/成就卡片沿用统一扁平卡+标签；职业生涯图表去渐变填充。 |
| 设置 | 移除「界面主题」行（E1 唯一色板，三主题仅字体差异）；行高统一 ≥44（320×568 7 行全部 44+），开关改扁平矩形+铜绿块；短竖屏隐藏脚注避免和最后一行重叠；色盲/文字/震动/音乐/音效/隐私/新手引导保留。 |
| 每日/个人最佳 | 每日三条进度改 `drawBar`，完成行/领取按钮统一 E1 按钮与扁平行；个人最佳榜去旧金/青徽章色，统一旧纸铜/铜绿/注释色；320/390/1280 无溢出。 |
| 联机大厅/房间 | 标题/状态/模式切换/快速匹配/建房/刷新/房间列表/房号键盘全部扁平化；按键/开关圆角改 2px，主操作走 `drawButton`；PvP/合作/离线提示改用 E1 危险红/铜绿/旧纸铜；未配置/离线仍可读可退化。 |
| 双人 UI 归属 | 顶栏血条/经验条镜像，P1 铜绿 / P2 旧纸铜；双人技能键下方写 `P1·风暴之眼` / `P2·风暴之眼`；冲刺/蓄力键上方加 P1/P2 小标牌（不挤进圆钮）；团队击杀/计时窄屏下移；救援进度条/救援按钮统一配色。 |

### 2.3 可访问性/交互
- **重要命中区 ≥44px**：主菜单行 44/46、选择牌 44、模式行 46–60、设置行 44–56、船坞行 44–67（320 两列）、选船 roster 44/主按钮 44、升级卡 118–212、重抽命中 44、结算主/次/广告按钮 44、图鉴页签 44（竖屏 5×2）、各弹窗关闭 X 用 44 扩展命中、大厅键位/按钮用 44 扩展命中。
- **文字放大**：`setUiScale` 随 `settings.textScale` 在每帧 `render()` 前应用；HUD 原 `_scale()` 置 1 防止双倍缩放；1.15/1.3 全屏覆盖主菜单/设置/帮助/船坞/选船/模式/图鉴/HUD/升级/结算/双人 HUD，三视口截图无溢出/遮挡；帮助页长句按像素折行并保留 config 数值原文。
- **色弱**：HUD 命中/危险/安全语义色改 E1 内三档（亮白/旧纸铜/铜绿+危险红），同时保留字重、底衬与形态差异；色弱开关只改语义提示色，不改布局。
- **主菜单到开局**：`起锚出海` 1 次点击直接进入单人局（点击探针 3 视口均 `menu → game`，1 click）。
- **图标与档案**：模式图标改单色矢量；船体/武器/道具/双人技能图标统一单色 `tintImage`；旧退役内容标「档案」。

## 3. 改前 → 改后

| 项 | 改前 | 改后 |
|---|---|---|
| 主菜单材质 | 舷窗木/铁框烘焙纹理、木牌、黄铜铭牌、玻璃渐变、绳线分隔 | E1 扁平控制台+选择牌；偏移暗底+1px 边；无渐变/纹理/发光 |
| 主菜单到开局 | 默认指向海图，需经大世界再启航 | 「起锚出海」1 次点击开局；海图独立入口保留 |
| 模式/船型图标 | 彩色封面/木牌插画，E1 单色规则不满足 | 单色矢量/单色剪影；模式 5 个图标统一线性风格 |
| 320 船坞 | 11 项单列，行高不足、末项被预览浮层/面板裁切 | 2 列紧凑，行高 67，11 项全部可见，命中 ≥44 |
| 320 选船 | 立绘/三阶卡/数值三区重叠，窄卡标签压「当前」 | 立绘+数值并排、三阶卡下方，标签简化不压字 |
| 选船箭头 | 左键显示 `>`、右键显示 `<` | 修正为左 `<` / 右 `>` |
| 升级卡 | 金/紫/蓝渐变卡底、彩色稀有度框、外发光、金沙放射 | 扁平 E1 卡+分类色带+单色图标+旧纸铜/铜绿细线；无渐变/发光 |
| 升级面板顶栏（320×568 / 1.3） | 卡片最大行高挤压导致顶部 kicker 出屏 | 紧凑卡最大 118，顶部实测首行亮像素 y=27 |
| 结算页 | 径向光、胜利金射线、渐变遮罩、圆角 9 按钮 | 扁平遮罩+胜/负细线；按钮统一 `drawButton`；320 按钮不再贴边 |
| HUD 操作键 | 大面积就绪外光、8/9px 小字、旧青色/金色 | 1px 铜绿环+≤2px 呼吸、最小 10px；P1 铜绿/P2 旧纸铜；单色图标 |
| 双人 320 | 左右 154px 血条在 320 宽重叠、团队击杀压血条 | 血条按 `(w-56)/2` 收窄，团队信息下移，P1/P2 标牌分离 |
| 设置 | 8 行（含主题）在 320 被压到 28–30px；脚注压最后一行 | 7 行（移除主题）全 ≥44；短竖屏隐藏脚注；开关扁平化 |
| 文字缩放 | 只有 HUD 飘字/横幅局部生效，菜单/升级/结算不缩放 | 全局 Canvas `font` 包装，1/1.15/1.3 全界面生效并复测 |
| 图鉴旧内容 | 「旧船坞 · 已退役」+ 灰色 tag | 「档案 · 旧船坞（历史内容）」+ 旧纸铜「档案」tag |
| 渐变/圆角 | 菜单 16+ 处 `createLinearGradient`/`createRadialGradient`、圆角 8–20 | 菜单/升级/结算/设置/职业/图鉴 0 处渐变；圆角 2–3；删除舷窗烘焙 300+ 行 |
| 纯白/彩色高亮 | `#FFFFFF`/金/青/紫/荧光绿散布 | 只用 E1 色板；最亮 `#E2ECE7`；语义仅铜绿/旧纸铜/危险红 |

## 4. pass-2 改了什么 / 还差什么

### pass-2 改了什么（第一版截图/自查后逐屏走查修复）
1. **按钮文字消失**：`drawButton` 的 `textOffsetX` 未给默认值导致 `tx=NaN`，设置/图鉴/结算按钮只有空框 → 修默认 0 后全部恢复文字。
2. **横屏主菜单选择牌被盖住**：`_renderChips` 在 `_renderDeck` 之前，扁平不透明控制台盖住 inBar 选择牌 → 调为先画控制台再画选择牌。
3. **320 船坞溢出**：11 项单列放不下 → 改 2 列紧凑卡（隐藏说明句、保留名称/等级/价格/状态），并隐藏短屏英文 kicker 避免与遗物牌重叠。
4. **320 选船三区重叠**：重排为立绘+数值并排、三阶卡下方；窄卡标签缩短并隐藏构件行；修正左右箭头方向。
5. **320 升级顶栏被裁**：压缩紧凑堆叠卡最大行高，顶部留白 27px。
6. **1.3 倍文字下设置脚注压行 / 帮助长句被压扁 / 升级卡文字顶到协同条**：短竖屏隐藏设置脚注；帮助按像素折行并保留 `check:text` 校验的原文数值（大招 1.2 秒无敌/冷却 30 秒、2:50 撤离倒计时 10 秒、长按救援 3 秒）；升级卡宽度/行高重新分配。
7. **图标仍像彩色贴图/灰块**：模式封面 tint 成实心灰矩形 → 改矢量单色图标；船体 tint 统一；HUD 构筑/双人技能/道具槽统一 `tintImage` 单色；升级卡去彩色稀有度框。
8. **双人 320 顶栏相撞**：收窄血条、下移团队击杀/计时；冲刺/蓄力 P1/P2 改为上方小标牌，技能键下方显示 `P1/P2·风暴之眼`。
9. **旧视觉残留清理**：删除舷窗烘焙/麻绳/铆钉/木牌/黄铜铭牌代码；清理 menu 全部渐变与纯白 rgba；9px 全提到 10px；结算去径向光/射线；图鉴旧内容标「档案」。
10. **帮助/模式图标/船坞/选船/结算/设置重新截图复核**：三视口 + 1.15/1.3 + 色弱 + 双人 HUD 均重新出图核对；点击探针三轮通过。

### 还差什么（残留 / 未做 / BLOCKED）
1. **真人盲测、真机触控、真机 3 秒找「开局/选船/升级/重开」：BLOCKED**。环境无真人受试者与真机，未用脚本冒充真人；需用户安排真机/盲测后拍板。
2. **独立手动「暂停」界面：基线不存在，本次未新增**。当前局的暂停态只有升级面板（已按 E1 重构，面板期间时间/伤害/刷怪暂停）。新增手动暂停入口会超出 E4 的「1 摇杆 + 2 动作键」并需要新输入/热键方案，留给产品拍板。
3. **320×568 船坞紧凑态隐藏每条说明句**（保留名称/等级/价格/状态）；若要求小屏也显示完整描述，需要滚动容器或改信息架构，留待拍板。
4. **960×540 等矮横屏**不在三必测视口内：图鉴侧栏页签视觉高度仍较矮（命中用 44 扩展），未做专门版面重排。
5. **角色/船体/Boss 立绘/海面主视觉**沿用既有美术素材，未重绘；本次只做 UI 组件与图标/标志/配色，不伪造新美术资产。
6. **超长竖屏结算/升级面板**仍沿用原 `h*0.5` 中心锚点，390×844 上中部留白偏多（不影响可读/可点）；如需更紧凑可下一轮微调。
7. **`check:pack` 基线 FAIL**（`.gitignore` 混入，3.16MB/256 文件）属打包配置问题，E3 未改 `project.config.json`，仍待 D3 处理。
8. **真人/盲测未做**，故不宣称「3 秒内可找到」已由真人验证；仅验证了三视口截图、点击路径与尺寸/不遮挡。

## 5. 门禁与复跑命令

| 命令 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**（语法 105 文件，模块图 105 文件 / 246 import，缺失 0；模拟器重编译仍 SKIPPED，本机无 douyinide） | `docs/handoff/P18-E3/evidence/build_gate.log` |
| `node tools/check_text_values.mjs` | **33 项，失败 0 项** | `docs/handoff/P18-E3/evidence/check_text.log` |
| `PYTHONUNBUFFERED=1 python3 tools/regress/run.py` | **通过 381 项，失败 0 项** | `docs/handoff/P18-E3/evidence/regress_full.log` |
| `python docs/handoff/P18-E3/scripts/e3_click_probe.py` | 三视口真实鼠标点击路径全通过；console/pageerror/HTTP 均 0 | `docs/handoff/P18-E3/evidence/e3_click_probe.json` + `screenshots/click/` |

复跑：
```bash
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
PYTHONUNBUFFERED=1 python3 tools/regress/run.py
python docs/handoff/P18-E3/scripts/e3_click_probe.py
```

## 6. 三视口点击验证结果（真实鼠标点击）

| 视口 | 主菜单→开局 | 选船（开层→选→设为在用→关） | 模式 | 设置 | 升级双选 | 结算重开/回港 |
|---|---|---|---|---|---|---|
| 320×568 | 1 click，`menu→game`，按钮 h≥44 | opened=true，focus=1，selectedShip=1，closed=true，use_h=44 | row_h=60，selectedMode=1 | textScale 1→1.15，colorblind→true，row_h=45 | required=2，card_h=118，中 1/2 仍开，末 2/2 关闭 | again_h=44 → game；menu_h=44 → menu |
| 390×844 | 1 click，`menu→game` | same，use_h=44 | row_h=60 | row_h=56 | card_h=132，2→0 关闭 | same |
| 1280×720 | 1 click，`menu→game` | same，use_h=44 | row_h=46 | row_h=44 | card_h=212，2→0 关闭 | same |

- 三视口 `errors=[]`、`http=[]`（console/pageerror/HTTP=0）。
- 截图：`screenshots/click/<视口>/click_1_start_game.png`、`click_2_ship_viewer.png`、`click_3_modes.png`、`click_4_settings.png`、`click_5_levelup_before.png`、`click_6_result.png`。
- 静态全屏截图：`screenshots/standard/<视口>/{menu,settings,help,shipyard,shipviewer,modes,codex,daily,hud,levelup,result_win,result_lose}.png`。
- 放大 1.15：`screenshots/scale115/<视口>/`；放大 1.3：`screenshots/scale13/<视口>/`；双人 HUD：`screenshots/coop/`。

## 7. 交付方式（实际）

- 尝试 `git push` 到 `origin` 分支 `deliver/P18-E3`：两次鉴权失败（GitHub 返回 `Invalid username or token` / `Password authentication is not supported for Git operations`；未把 token 写入任何文件/`.git/config`/报告/日志）。**未推 main、未 force push。**
- 已按约定退化到共享目录：`/trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-E3/`
  - `deliver-P18-E3.bundle`（分支 `deliver/P18-E3`，含 `p18/ui-base` 的 E4+A1 合入与 E3 提交）
  - `REPORT_P18-E3.md`（本报告）
  - `SHA256SUM.txt`（bundle + 报告 sha256）
- 恢复方式：`git fetch /trae/shared/.../P18-E3/deliver-P18-E3.bundle 'refs/heads/deliver/P18-E3:refs/heads/deliver/P18-E3'` 后合入/审核。

## 8. 证据清单

- `docs/handoff/P18-E3/evidence/e3_click_probe.json`
- `docs/handoff/P18-E3/evidence/build_gate.log`
- `docs/handoff/P18-E3/evidence/check_text.log`
- `docs/handoff/P18-E3/evidence/regress_full.log`
- `docs/handoff/P18-E3/screenshots/{standard,click,scale13,scale115,coop}/`
- `docs/handoff/P18-E3/scripts/e3_click_probe.py`
