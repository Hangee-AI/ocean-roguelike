# P18-E1 交付报告：美术圣经与视觉方向定稿

> 分支：`deliver/P18-E1`  
> 基线：`28244a0`（`main`）  
> 产物提交：`80daa9c5d5f466265827447c69ff0b8f27f1d192`  
> 主责：叙事打磨（美术主持）　协作：发行包装、主线开发、质量审计  
> 状态：**方向与首版交付完成**；真人 5 人可读性抽查 `BLOCKED`（待 D5 招募），未冒充。  
> 本报告不代签 PASS；验收以分支内文件、截图、命令输出为准。

---

## 1. 结论

方向 **「暗潮绘本 × 船长日志」** 已定稿为可执行到像素级的规范，E2/E3/E4/E5 可直接消费：

1. **美术圣经**：[docs/art/P18-art-bible.md](../art/P18-art-bible.md) —— 色板/语义/五海域、实体轮廓与光源、5 船 5 Boss 的 40px 剪影判据、UI 组件与安全区、排版、动效、禁止项、交接清单。
2. **机器可读令牌**：[docs/art/p18-tokens.json](../art/p18-tokens.json) + 生成物 [docs/art/mockups/tokens.css](../art/mockups/tokens.css)；覆盖颜色、字号、间距、圆角、描边、层级、动效、组件状态、战斗可读性、剪影判据、包体/性能预算。
3. **可运行 mockup**（HTML，390×844 与 1280×720，无外链依赖）：
   - 必交 3 张：[战斗/HUD](../art/mockups/mockup-battle.html)、[升级面板](../art/mockups/mockup-levelup.html)、[结算页](../art/mockups/mockup-result.html)；
   - 附加对照：[主菜单](../art/mockups/mockup-menu.html)（任务书 §5 列出的主菜单）、[40px 剪影测试单](../art/mockups/mockup-silhouettes.html)、[索引页](../art/mockups/mockup-index.html)。
4. **40px 剪影判据与机检**：5 船 + 5 Boss 全部通过同类/跨类 IoU 门槛；测试单与 [silhouette-metrics.json](../art/silhouette-metrics.json) 已入库。
5. **验证**：对比度 21/21 PASS；双视口 9 个页面 0 控制台错误、0 溢出、关键 HUD 不重叠；触控尺寸全部 ≥44px；升级面板「单面板两次选择」交互通过。

---

## 2. 变更文件清单（全部在 `docs/`，未触碰 `js/**`、`assets/**`、`project.config.json`）

### 2.1 美术圣经与令牌

| 文件 | 说明 |
|---|---|
| `docs/art/P18-art-bible.md` | 美术圣经 v1.0（463 行）：方向、色板、语义、对比度、五海域、形状语言、5 船/5 Boss 40px 判据、UI/组件/安全区、排版、动效、禁止项、交接 |
| `docs/art/p18-tokens.json` | 唯一令牌源：43 基础色 + 42 语义色 + 5 海域 + 13 档字号 + 间距/圆角/描边/阴影/动效/层级/组件/可读性/预算 |
| `docs/art/contrast-report.json` | 对比度与语义亮度差实测输出（21/21 PASS） |
| `docs/art/silhouette-metrics.json` | 10 个剪影 40px 实测：bbox/着墨率/长宽比/两两 IoU |
| `docs/art/mockup-verify.json` | 原型自动验证输出（双视口、触控、重叠、交互） |

### 2.2 可运行原型与截图

| 文件 | 说明 |
|---|---|
| `docs/art/mockups/mockup-battle.html` | 战斗/HUD（摇杆、2 动作键、Boss 血条、斜线预警扇区、可交互） |
| `docs/art/mockups/mockup-levelup.html` | 升级面板（一次停表、单面板、两张选择、进化路径、确认/重选） |
| `docs/art/mockups/mockup-result.html` | 结算页（死因、反制、下一目标、构筑、重试） |
| `docs/art/mockups/mockup-menu.html` | 主菜单（任务书 §5 对照，不含未实现入口） |
| `docs/art/mockups/mockup-silhouettes.html` | 40px 剪影测试单（160px 母版 + 40px 原始 + 放大检查） |
| `docs/art/mockups/mockup-index.html` | 原型索引页 |
| `docs/art/mockups/tokens.css` | 由 JSON 自动生成的 CSS 变量 |
| `docs/art/mockups/mockup.css` | 原型共用组件样式 |
| `docs/art/mockups/mockup-ui.js` | 视口切换/演示工具栏/低特效与色弱开关 |
| `docs/art/mockups/scene.js` | Canvas 战斗场景（读取 CSS 令牌；含低特效/色弱绘制） |
| `docs/art/mockups/silhouette-shapes.js` | 10 个剪影形状（测试单与机检共用） |
| `docs/art/tools/build-tokens.mjs` | JSON → CSS、对比度与结构校验 |
| `docs/art/tools/silhouette-check.html` | 浏览器内 40px 剪影机检 |
| `docs/art/tools/verify-mockups.py` | Playwright 自动验证与交互截图 |
| `docs/art/screenshots/*.png` | 12 张证据图：4 界面 × 2 视口 + 升级选中态 × 2 + 色弱低特效 × 1 + 剪影整页 × 1 |

### 2.3 截图索引

- 竖屏 390×844：[battle](../art/screenshots/battle-390x844.png)、[levelup](../art/screenshots/levelup-390x844.png)、[levelup 选中](../art/screenshots/levelup-selected-390x844.png)、[result](../art/screenshots/result-390x844.png)、[menu](../art/screenshots/menu-390x844.png)、[色弱+低特效](../art/screenshots/battle-390x844-cb-low.png)
- 横屏 1280×720：[battle](../art/screenshots/battle-1280x720.png)、[levelup](../art/screenshots/levelup-1280x720.png)、[levelup 选中](../art/screenshots/levelup-selected-1280x720.png)、[result](../art/screenshots/result-1280x720.png)、[menu](../art/screenshots/menu-1280x720.png)
- 剪影：[silhouettes-1280.png](../art/screenshots/silhouettes-1280.png)

---

## 3. 验收线逐条自评

| 任务书 §5 P18-E1 要求 | 证据 | 自评 |
|---|---|---|
| 1. `docs/art/P18-art-bible.md`：方向名、角色/海洋/敌人/Boss/UI/图标/排版的色板、轮廓、光源、材质、动效、禁止项 | 圣经 §0–§9；色板 §2；五海域 §2.4；形状/轮廓 §3；UI §4；排版 §5；图标/动效 §6；禁止项 §9 | 完成 |
| 2. 3 张可运行 mockup（战斗/HUD、升级、结算），390×844 与 1280×720 各一套，可打开/查看 | 3 个 HTML + 主菜单/剪影/索引；12 张双视口/状态截图；Playwright 验证双视口 0 错误 | 完成（主菜单按任务书另附） |
| 3. 设计 token：颜色、字号、间距、圆角、描边、按钮状态、层级、动效；UI/战斗共用可读性对比；包体/性能预算 | `p18-tokens.json` 全部分组；`tokens.css`；对比度 21/21；§2.3/§8.2/`budgets` | 完成 |
| 4. 5 名玩家/内部可读性抽查：4/5 分清玩家/敌人/危险/拾取；40px 剪影、色弱检查 | 机检：40px IoU 船 0.694 / Boss 0.445 / 跨类 0.575（≤0.78）；色弱模式可运行并截图；抽查协议见圣经 §10.3 | **部分完成**：机检 PASS；真人 5 人 `BLOCKED`（无真人资源，不伪造） |
| 验收线：不出现两套风格；与 E2/E3/E5 资产清单对齐；方向产出后可立即落地 | §7 单一令牌源；§10 给 E2/E3/E4/E5 逐项交接；冻结旧 `docs/art-bible.md` 为档案 | 完成 |

**失败/限制**：真人 5 人抽查 `BLOCKED`；320×568 未出 mockup（E1 只要求 390/1280；E3 按 token 补齐）；原型数据为样例数据。

---

## 4. 复现命令与原始输出

环境：Linux，Node v22.23.4，Python 3（Playwright 可用），Chrome 157 headless（`/opt/google/chrome/chrome`）。

```bash
cd <repo>
# 1) 令牌生成 + 校验
node docs/art/tools/build-tokens.mjs
node docs/art/tools/build-tokens.mjs --check

# 2) 原型自动验证（双视口、触控尺寸、重叠、交互、选中态与色弱截图）
python3 docs/art/tools/verify-mockups.py

# 3) 40px 剪影机检（生成 DOM 后提取 <pre id="out"> JSON）
/opt/google/chrome/chrome --headless=new --no-sandbox --disable-gpu \
  --allow-file-access-from-files --virtual-time-budget=3000 \
  --dump-dom "$PWD/docs/art/tools/silhouette-check.html" > /tmp/sil-dom.html
# 将 <pre id="out"> 内容写入 docs/art/silhouette-metrics.json（本次已入库）

# 4) mockup 截图（示例：战斗竖屏）
/opt/google/chrome/chrome --headless=new --no-sandbox --disable-gpu \
  --hide-scrollbars --force-device-scale-factor=1 --window-size=390,844 \
  --virtual-time-budget=2200 --screenshot=docs/art/screenshots/battle-390x844.png \
  "file://$PWD/docs/art/mockups/mockup-battle.html?vp=390&bare=1"
```

原始输出：

```text
$ node docs/art/tools/build-tokens.mjs
tokens: palette=43, semantic=42, scale=13, ships=5, bosses=5
contrast: 21/21 pass
  semantic ΔL* player vs danger = 7 (象牙帆 + 暖橙柔光 vs 斜线/菱形)
  semantic ΔL* player vs pickup = 18.7 (象牙帆 + 暖橙柔光 vs 斜线/菱形)
  semantic ΔL* danger vs pickup = 11.7 (斜线危险纹 vs 菱形拾取)
wrote docs/art/mockups/tokens.css + contrast-report.json

$ node docs/art/tools/build-tokens.mjs --check
tokens: palette=43, semantic=42, scale=13, ships=5, bosses=5
contrast: 21/21 pass
TOKEN CHECK: PASS

$ python3 docs/art/tools/verify-mockups.py
pages: 9  interactions: 7
errors: 0
VERIFY: PASS
```

剪影机检结果（`silhouette-metrics.json`）：

```json
{
  "pass": { "shipPairMaxOk": true, "bossPairMaxOk": true, "crossMaxOk": true },
  "shipPairMax": { "a": "ram", "b": "icebreaker", "iou": 0.694 },
  "bossPairMax": { "a": "reef", "b": "graveyard", "iou": 0.445 },
  "crossClassMax": { "a": "icebreaker", "b": "graveyard", "iou": 0.575 }
}
```

自动验证交互（`mockup-verify.json` 摘要）：

```json
{
  "battle-390": { "dashToast": "冲刺（原型演示）", "knobDrag": "translate(24px, -10px)", "knobReset": "translate(0px, 0px)" },
  "battle-1280": { "dashToast": "冲刺（原型演示）", "knobDrag": "translate(24px, -10px)", "knobReset": "translate(0px, 0px)" },
  "result-390": { "retryToast": "再闯一潮 · 原型演示" },
  "result-1280": { "retryToast": "再闯一潮 · 原型演示" },
  "menu-390": { "startToast": "起锚出海 · 原型演示" },
  "menu-1280": { "startToast": "起锚出海 · 原型演示" },
  "battle-cb-low-classes": "stage cb-mode fx-low"
}
```

---

## 5. 实际测得数值与证据

1. **令牌**：43 基础色、42 语义色、5 海域、13 档字号；间距 12 档（2–64px）；圆角 ≤6px（面板切角 6/10）；描边 1/1.5/2/2.25/3px；动效 8 档（60–2400ms）+ 6 个循环；层级 12 层（0–400）。
2. **对比度**：21/21 通过。最低值：玩家对 `ice` 海面 4.51:1；危险对五海域海面最低 5.61:1；拾取最低 7.89:1；正文 14.27:1。
3. **语义亮度差**：玩家 L*=65.3、危险 72.3、拾取 84.0；玩家-危险 ΔL*=7.0（已强制 3 项非颜色线索：象牙帆≥45%、斜线填充、双线/尖角边界）；玩家-拾取 18.7；危险-拾取 11.7。
4. **40px 剪影**：同类最大 IoU 0.694（撞角船 vs 破冰号）、Boss 0.445、跨类 0.575，全部 ≤0.78；10 个形状着墨率 0.146–0.398、长宽比 0.47–1.38。
5. **原型自动验证**：9 个页面状态（4 界面 × 2 视口 + 剪影页）、7 组交互，0 错误；`overflow=[]`；关键区域（船体卡/计时/暂停/Boss 条/预警芯片/摇杆/动作键）无重叠；触控目标：暂停 44px、摇杆 112/96px、动作键 68/56px（均 ≥44px）。
6. **包体基线**：`node server/package-check.mjs` 在基线仍报 `.gitignore` 混入（256 文件 / 3.16MB / 上限 4MB，FAIL）；E1 未触碰 `project.config.json`；`docs/` 被 packOptions 排除，原型/文档进包 0KB，由 D3 处理基线问题。

---

## 6. 交接给 E2 / E3 / E4 / E5

- **E2**：按圣经 §3.2/3.3 重绘 5 船 × 3 阶、5 Boss（含狂潮相位）、5 海域套件、15 武器反馈；每船/Boss 必须提交 40px 测试单与 bbox；资产增量目标 ≤1340KB（硬上限 1400KB）。消费 `color.biome` / `stroke.entity` / `budgets.performance`。
- **E3**：按 `components` / `typography` / `spacing` / `radius` / `elevation` / `motion` / `layers` 重构全部一级界面；战斗/升级/结算直接以 3 张 mockup 为基线；升级面板必须「一次停表、单面板、两张选择、卡面写进化关系」；一级流程清理旧视觉与旧圆角卡片。
- **E4**：常规操作收敛为 1 摇杆 + 2 动作键；尺寸引用 `components.joystick` / `components.actionButton` / `layout.touchMin`；保留转向扫射；不新增控制键。
- **E5**：时长/缓动/循环/上限引用 `motion`；提供高/中/低质量档与降震/低特效；预警、危险斜线、冷却环在低特效下必须保留；单次演出遮挡战斗 ≤700ms。
- **D5（真人抽查）**：按圣经 §10.3 执行 5 人可读性抽查，回填原始记录后再把「5 名玩家 4/5」从 `BLOCKED` 改为 PASS/FAIL。E1 没有用内部自测或 AI 模拟冒充真人。

---

## 7. 失败、限制与风险

1. **真人 5 人可读性抽查 `BLOCKED`**：当前环境无真人资源；已提供可执行协议（§10.3）与机检结果，不用团队自测冒充。任务书 §1 第 8 项与 D5 统一处理。
2. **包体基线 FAIL**：`.gitignore` 被算进小游戏包（3.16MB），属 `28244a0` 既有问题；E1 无 `project.config.json` 写入权限/任务边界，交由 D3。美术预算按 4MB 主包预留 ≤1.4MB 增量空间。
3. **原型不是运行时**：mockup 为 HTML/Canvas 方向验证，使用样例数据（页面已标注）；未替换 `assets/**` 或 `js/**`，真实游戏画面需 E2/E3 落地后再验收。
4. **截图环境**：Chrome 157 headless + 系统字体回退；不同机器中文字体可能有细微字宽差异，布局以令牌和 mockup 结构为准。
5. **320×568**：E1 只要求 390/1280 两套；令牌已含 320 外边距与字号规则，由 E3 补三视口截图。
6. **旧主题 A/B/C 仍在代码中**：E1 不修改 `js/**`；E3 落地时需将一级流程统一到本圣经，旧主题可归档，避免新旧视觉混用。
