# P20-12 美术重构后全量回归矩阵 · 审计报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`p20/integration` @ `ce61b35`（P20-INT6，含 P20-01/03/04/05/06/07/08/09/10）
- 交付分支：`deliver/P20-12`
- 写入边界：只新增 `docs/handoff/REPORT_P20-12.md` 与 `docs/handoff/P20-12/**`；**未改 `js/**`、`assets/**`、`tools/**`、`project.config.json`**（`git status` 仅 `docs/handoff/P20-12/` 与本报）
- 环境：Linux / Node 22 / Playwright + 本机 Chrome headless（SwiftShader 软件渲染）/ 默认 960×540，三视口按卡面 1280×720、960×540、390×844
- 结论口径：P0 阻塞（R0 内报）、P1 须在 R1 内修、P2 可排期；同一条不跨级别重复；不写无验收动作的「建议重构」

## 0. 一句话结论

**未发现 P0 阻塞**；全流程三视口、色弱/低画质、旧档 0.2.0/0.3.0/0.4.0、离线/4G/分包降级、四处转场与输入锁、包体/资源、可读性对比度均通过或有明确数据结论。**发现 3 条 P1 + 3 条 P2**，其中最关键的是 **390×844 竖屏战斗 HUD 出现 3 处重叠（P19-08「三视口 0 重叠」结论在合流后的 P20 换皮树上不再成立）**，以及 **结算页辅助按钮热区不足 44px 且与「深渊续行」热区重叠导致误触**。

门禁复跑（基线树实测）：`build-gate --skip-sim` PASS（121 文件 / 346 本地 import，缺失 0）；`check:text` 33/0；`assets:check` PASS（177 帧 / 13 图集 / 7 个 9-slice）；`check:fonts` 0 缺字；`check:pack` PASS（主包 218 文件 / 4,088,204 B / 3.8990 MiB，余量 106,100 B = 103.6 KiB；分包 92 文件 / 1,418,936 B / 1.3532 MiB）；`p18_gate` 22/0/0；`regress --quick` 521/0；`ui_snapshots` 18/18（changed=0.0000%）；`assets/verify_runtime` PASS（177 帧 / 13 图集 / 7 9-slice，centerAlpha=246）。

> 包体字节说明：任务给定基线写 3.8975 MiB / 余量 107 KB；本次在 `ce61b35` 上 `pack-audit`/`package-check` 同口径实算为 4,088,204 B（3.8990 MiB），比给定值多 1,380 B，余量 106,100 B（103.6 KiB），仍为 PASS；未改任何打包文件，差异不影响判定。

---

## 1. 七项逐项结论与证据

### 1.1 三视口全流程（1280×720 / 960×540 / 390×844）

**结论：流程全部走通，无 console/page 错误、无白屏、无越界；`elementFromPoint` 全部命中主 canvas（栈 `[canvas, BODY, HTML]`，无隐形 DOM 拦截）；发现 2 类触控热区问题与 1 处竖屏热区重叠（见 P1-2/P1-3/P2-1），以及 960×540 船坞行热区重叠（P2-2）。**

路径实测（真实鼠标点击驱动，非只调内部函数）：主菜单 → 海图（剧情卡按钮关闭 → 航路卡 → 启航按钮 → 航线动画 → 开局）→ 回菜单 → 船坞 → 船型 → 图鉴（16 页签逐页渲染）→ 模式面板（首行 1 次点击直达开局）→ 局内开局 → 暂停/继续 → 升级三选（点卡选中）→ 首次进化（`连环炮阵` 演出触发）→ Boss（上涌/预警/血条）→ 结算（胜利页）→「再来一局」重开进入新局。

| 屏幕 | 1280×720 | 960×540 | 390×844 | 备注 |
|---|---|---|---|---|
| 主菜单（按钮/模式牌/入口卡/下一步条） | PASS | PASS | PASS | 热区有效尺寸均 ≥44；无互压；elementFromPoint=canvas |
| 海图剧情卡（剧情卡点击） | PASS | PASS | PASS | 进入海图自动弹 `lagoon_intro`；点按钮关闭并落 `story` |
| 海图航路图（5 航路卡/页签/启航/潮汐） | PASS | PASS | PASS | 5 卡、启航 46px、潮汐 44px 有效 |
| 船坞（11 行/关闭/外观阶） | PASS | PASS（行热区有 6px 重叠，P2-2） | PASS | 11 项全部在面板内，无越界 |
| 船型（5 船/3 阶卡/上一/下一/设为在用） | PASS | PASS | PASS | 触控均 ≥44，无互压 |
| 图鉴（16 页签/关闭/启航） | PASS | PASS | PASS | 16 页签 44px；成就翻页条 64×36（P1-3） |
| 模式选择（7 行/关闭） | PASS | PASS | PASS | 行高 46/60；首行真实点击直接开局 |
| 局内 HUD（暂停/动作键/道具槽） | PASS | PASS | PASS（暂停×冲刺 7px 热区重叠，P2-1） | 动作键 48/56，道具槽 44 有效 |
| 暂停面板（继续/回船坞） | PASS | PASS | PASS | 两按钮均 ≥44 |
| 升级三选（3 卡/重抽） | PASS | PASS | PASS | 卡 280×390；重抽 160×44 有效；点卡可选中 |
| 首次进化 / Boss / 结算 / 重开 | PASS | PASS | PASS | 结算主/次按钮 46–48px；辅助按钮见 P1-2 |

逐屏证据：`docs/handoff/P20-12/evidence/flow-audit.json`；截图：`docs/handoff/P20-12/screens/{1280x720,960x540,390x844}_01_menu … _15_restart.png`（共 51 张）。
- 三视口所有被审交互目标 `elementFromPoint` 采样（中心 + 四角）均返回主 canvas，`elementsFromPoint` 栈无任何覆盖元素；`#__err` 未出现。
- 全程 `console`/`pageerror` 为空（三视口均为 `[]`）。

### 1.2 色弱与低画质

**结论：PASS。** 危险预警（Boss 火圈：红虚线 + 45°斜纹 + 呼吸）、友方区（实线双环 + 同心涟漪 + 8 向刻线）、拾取物（灯金四芒 + 墨盘 + 铜环 + 实线双弧）、经验晶片（墨线菱形）在正常/灰度/deuteranopia/protanopia 模拟下均保持可检出对比与纹理冗余；低画质档（`tier=low`、`renderScale=0.62`、`postfx=0`、`filter=none`）仍完整保留预警与拾取。

像素实测（三视口一致，下表为 1280×720 数值；960×540 与 390×844 同量级）：

| 变体 | 危险环对比 | 友方环对比 | 敌我环对比 | 拾取物对比（repair/powder） | 经验晶片对比 | 危险区斜纹 std |
|---|---:|---:|---:|---:|---:|---:|
| normal | 2.96 | 11.97 | 3.71 | 10.29 / 6.27 | 4.24 | 0.0567 |
| gray | 2.96 | 11.97 | 3.71 | 10.29 / 6.27 | 4.24 | 0.0567 |
| deuteranopia | 3.07 | 12.32 | 3.69 | 9.86 / 6.57 | 4.18 | 0.0581 |
| protanopia | 2.80 | 11.41 | 3.74 | 10.91 / 5.74 | 3.96 | 0.0546 |
| 低画质 normal | 3.55 | 8.25 | 2.26 | 6.44 / 6.82 | 3.84 | 0.0570 |
| 低画质 gray | 3.55 | 8.25 | 2.26 | 6.44 / 6.82 | 3.84 | 0.0570 |

- 灰度与正常亮度指标一致（灰度按亮度定义保持相对亮度），说明编码不依赖色相；敌我除亮度差外仍有线型/斜纹/刻线冗余（代码核对：`js/artstyle.js:254-345`、`js/game.js:7687-7751`）。
- 色弱设置开关：normal `danger=#C94B3A / safe=#F0C36A`，cb `danger=#E26A56 / safe=#6FBDB1`，两者可区分；`levelup.colorblind` 同步。
- 证据：`docs/handoff/P20-12/evidence/colorblind-low.json`；截图：`docs/handoff/P20-12/screens/cb_{1280x720,960x540,390x844}_{high,low}.png`。

### 1.3 旧档迁移（0.2.0 / 0.3.0 / 0.4.0）

**结论：PASS。** 三份旧档（0.2.0：改名日前 `ocean_*` v3 + meta v1 + world v1；0.3.0：新键 career v5 含退役记录 + world v2；0.4.0：archive v1 与 career v5 冲突 + meta paint=3 + world v2 通关）全部无损迁移；960×540 三份 + 390×844 0.4.0 均 0 失败。

| 核查点 | 0.2.0 | 0.3.0 | 0.4.0 |
|---|---|---|---|
| archive 迁移 v2 / 六项并集 | runs 8 / wins 4 | runs 5 / wins 2 | runs 8 / wins 4（v1 archive 7/3 与 career 8/4 取大） |
| 船坞遗物 / 永久外观阶 paint | 120 / paint=2 → skinId=2 | 60 / paint=1 → skinId=1 | 300 / paint=3 → skinId=3 |
| 船坞/船型当前阶 | 第 2 阶（hull2+sail2）；船型查看层显示 3 阶卡 | 第 2 阶；3 阶卡 | 第 2 阶；3 阶卡（390×844 亦显示） |
| 旧解锁补发 / 出海装备 | `anchorUnlock/thunderheadUnlock` → 补发 `ballistaUnlock/whirlpoolUnlock`；开局带 `ballista` | 开局带 `lightning` | 开局带 `ballista + lightning` |
| 图鉴 16 页签 / 逐页渲染 | 16 页签，无异常 | 16 页签，无异常 | 16 页签，无异常（960 与 390 均过） |
| 退役徽标 / 旧船坞 | 无退役记录 → 不显示旧船坞（符合口径） | career `seenW:anchor` / `seenE:鲸骨巨叉` → 武器/进化页出现「档案 · 旧船坞」+「已退役」 | archive 保留 `anchor=2`、`鲸骨巨叉=1`、`draught=1`、`sonar=1`；武器/被动/道具/进化 4 页均出现「已退役」 |
| 已解锁区域 / 异象 / 奇观 | world v1→v2 迁移：`isles` 重置未定位（旧出生港），`lagoon/strait` 保留；海图显示 5 图奇观名 + 异象池 6 种 | `lagoon/strait` 已通关 + `abyss` 已定位可启航；海图显示奇观/异象池 | 五区全解锁；海图显示五海奇观名 + 异象池；图鉴异象页 6 种、奇观页 5 种齐全 |
| 旧设置布尔音量迁移 | music=false→0，sfx=true→3；quality=low 保留 | music=true→3，sfx=false→0；quality=high 保留 | musicVol=2 / sfxVol=1 保留；colorblind=true 保留 |
| 全流程错误 | 0 | 0 | 0 |

- 说明：0.2.0 的 world v1 迁移结果在**内存中**生效（`worldSave.data` 中 isles=unknown），磁盘保持 v1 直到下一次 `save()` 再写 v2；重复启动迁移幂等，无数据丢失。
- 说明：`archive.maps` 白名单为 `MAP_ORDER`（`js/archive.js:28`），旧档里若带 `anomaly_*` 键会在 reload 时被规范化剔除；但图鉴异象页始终展示 6 种（`js/anomalies.js:177-206`），海图按区域展示奇观名/异象池，**无用户可见内容丢失**（见 §4 观察）。
- 证据：`docs/handoff/P20-12/evidence/oldsaves.json`；截图：`docs/handoff/P20-12/screens/oldsave_{0.2.0,0.3.0,0.4.0}_960x540_{shipyard,codex_tab0,codex_tab3,codex_tab11,worldmap}.png` 与 `oldsave_0.4.0_390x844_*`。

### 1.4 离线与弱网

**结论：PASS。** 真离线（浏览器 `offline=true` + 所有请求从本地磁盘 route.fulfill，模拟包内资源）可首启、可玩到结算并落档、可关闭重开且存档仍在；4G 模拟首屏可完成；分包 `loadSubpackage` 失败或 4s 超时时均优雅降级，不白屏、不抛 JS 错误、仍可进局。

| 场景 | 实测结果 |
|---|---|
| 断网首启（960×540） | 1.50s 到 `_worldReady`；270 个请求全部为本地包内文件，0 外网请求；菜单/局内/结算均非白屏（采样 std 78.22 / 86.03）；0 console/page 错误 |
| 断网一局 + 落档 | 真实点击「起锚出海」→ 局内 → 胜利结算 →「回船坞」；`archive` 写 v2 `runs=1,wins=1`、`ach` 含 `first_win/no_item_win/ship_sail/map_lagoon_clear/endgame_tidefloor` |
| 断网重开（同 context 新页） | 菜单非白屏（std 78.0）；`archive runs=1` 仍在；0 错误、0 外网请求 |
| 4G 模拟首次加载（60ms / 4Mbps 下 / 1.5Mbps 上） | DOMContentLoaded 6.85s；`__game` 6.96s；`_worldReady` 8.64s；268 请求 / 4.21 MB；菜单非白屏；0 错误（注：浏览器预览为 121 个独立 JS 文件，小游戏端为本地包，此数值偏保守） |
| 分包失败（`loadSubpackage` fail + 拦截 `assets/art/**`） | `ensureArtPackage()` 返回 false（调用 1 次）；菜单/船坞/图鉴 0/11/15/海图/开局全部非白屏；海图仍 5 张航路卡；仍可进入 game；仅 4 个被拦截图片的 `net::ERR_FAILED`，无 JS/page 错误、无致命浮层 |
| 分包超时（无任何回调） | 首次调用后 **4000ms** 回退 false，`_artReady=false`；菜单仍渲染非白屏；0 错误 |

- 证据：`docs/handoff/P20-12/evidence/offline-weak-subpkg.json`；截图：`docs/handoff/P20-12/screens/offline_{01_menu,02_result,03_restart_menu}.png`、`4g_01_menu.png`、`nosub_{01_menu,02_shipyard,03_codex0,03_codex11,03_codex15,04_worldmap,05_game}.png`。

### 1.5 输入锁与转场

**结论：PASS。** 四处转场规格 0.36s / 减少动效 0.12s，实测按 60Hz 逐帧推进为 367–400ms（正常）/ 133ms（减少动效，7.2 帧向上取整到 8 帧）；四处 `_transLog` 的 `inputLockMs` 均为 0，转场进行中真实点击均被接受。

| 转场 | 正常实测 | 减少动效实测 | 规格/日志 | 转场中输入验证 |
|---|---:|---:|---|---|
| 进入战斗 `enter` | 400ms（`_fadeDur=0.36`） | 133ms（`_fadeDur=0.12`） | `durMs=360/120, inputLockMs=0` | 点暂停纸签 → 暂停打开 |
| Boss 入场后 `boss` | 367ms（`dur=0.36`） | 133ms（`dur=0.12`） | `durMs=360/120, inputLockMs=0` | 点暂停纸签 → 暂停打开 |
| 结算 `result` | 367ms（`appearDur=0.36`） | 133ms（`appearDur=0.12`） | `durMs=360/120, inputLockMs=0` | 点「留下航记」→ 接受并产生回执 |
| 回菜单 `menu` | 367ms（`dur=0.36`） | 133ms（`dur=0.12`） | `durMs=360/120, inputLockMs=0` | 点「设置」→ 设置面板打开 |

- 减少动效（`reduceFx=true`）时 `settings.reduceMotion=true`，四处统一降到 0.12s（实测 133ms ≤ 0.2s 要求）；`transitionSpec()` 与日志见证据。
- 证据：`docs/handoff/P20-12/evidence/transitions.json`。

### 1.6 包体与资源

**结论：PASS。** 主包 218 文件 / 4,088,204 B（3.8990 MiB，余量 106,100 B = 103.6 KiB）；分包 92 文件 / 1,418,936 B（1.3532 MiB）；`check:pack`、`assets:check`、`assets/verify_runtime` 全 PASS；主包**新增位图无未入图集散图**。

- `check:pack`：PASS，忽略规则 24/24；体积构成 `.js 3.00MB/121 · .png 0.41MB/85 · .woff2 0.28MB/2 · .jpg 0.16MB/3 · .json 0.05MB/4`。
- `assets:check`：PASS（177 帧 / 13 图集 / 7 个 9-slice）；`assets/verify_runtime`：PASS（preload/frameOk/nineOk 全 true，centerAlpha=246）。
- 分包实际请求（浏览器预览逐阶段统计 `assets/art/**`）：初始菜单预热后 63 个唯一文件；船坞 +1（64）；图鉴 16 页 +2（66）；海图 +0（66）；开局+Boss +3（69）。全流程共请求 **69 / 92** 文件、**1,246,005 / 1,418,936 B**；未请求 23 个为本次未用到的运行时船图（ram/lantern/icebreaker/fisher 多阶、sail s2/s3）、4 张运行时地图徽章、4 个 Boss 肖像与 `atlas_bosses`。
  - 说明：`Menu` 构造即 `_warmP20('p20icons')`（`js/menu.js:264`）→ `ensureP20Group` → `ensureArtPackage()`，因此小游戏端首次进菜单就会整包拉取 92 文件 / 1.3532 MiB；浏览器预览里随后 1.2s/1.8s 的 `ensureIcons/ensureExtra` 预热会继续拉取 63 个 art 文件。
- 主包新增资源核查（对比 `p19-rc1` `09c3b8a`）：主包内新增/修改资源共 16 项 = 8 张 P20 图集 PNG（`assets/p20/atlas/atlas_{card_common,card_rare,card_epic,card_legendary,hud,icons,illustrations,ui9}.*.png`，全部在 manifest 图集内）+ 2 个 woff2 字体 + `OFL.txt` + `manifest.json` + 4 张**历史散图重压缩**（`assets/icons/evacuate.png`、`assets/keyart.jpg`、`assets/keyart_1024.jpg`、`assets/tex/sand_ground.jpg`，非新增美术）。**新增未入图集散图：0**；`assets/icons/svg/**` 被 `project.config.json` 排除，不进主包。
- 证据：`docs/handoff/P20-12/evidence/check-pack.txt`、`assets-check.txt`、`atlas-runtime.json`、`pack-audit.json`、`offline-weak-subpkg.json`（`subpkgRequests`）。

### 1.7 可读性回归（P19-08 的 0 重叠与对比度结论）

**结论：对比度结论仍成立（且环带对比更好）；0 重叠结论在 390×844 不再成立（3 处重叠，P1-1），1280×720 与 960×540 仍为 0。**

- 重叠：复用 `tools/p19_08_overlap.py`（同场景：混战 + Boss 火圈预警 + 撤离倒计时 + 激活摇杆 + 5 状态 + 13 伤害数字）：
  - 1280×720：overlapCount=0，PASS
  - 960×540：overlapCount=0，PASS
  - **390×844：overlapCount=3，FAIL**：`boss_warning×evac_countdown=1`、`boss_warning×joystick=2`
  - 说明：P20-08 的 `p19-08-overlap` 证据是在其分支（`p19-rc1` 世界层 + 旧 HUD）上采集的 0 重叠；合流 P20-05 HUD 后未再复跑该探针，且它不在 `npm test` 门禁里，因此回归漏出。
- 对比度：复用 `tools/p19_08_capture.py` 在基线重拍 15 张 + 色弱对照（输出到独立目录，不污染 P19-08）：
  - 语义色未变（`WARN danger #D24A3C` / `dangerDeep #5A1713` / `hatch #F2D8C4`；友方 `#F6D79C/#E8B36A`），语义对比与 P19-08 完全一致：normal 3.16、protanopia 3.97、deuteranopia 2.81、tritanopia 3.15、gray 3.16。
  - 渲染环带 p95 对比由 P19-08 的 3.64/3.61/3.64 提升到 **4.08/4.10/4.06**（normal/protanopia/deuteranopia）；填充亮度对比由 1.18→1.42（normal）。
- 证据：`docs/handoff/P20-12/evidence/p19-08-overlap/overlap-{1280x720,960x540,390x844}.json`、`overlap-summary.json`；`docs/handoff/P20-12/evidence/p19-08-capture/grayscale-contrast.json`、`colorblind_zones_compare.png`、`screens/390x844-boss-telegraph.png`。

---

## 2. 分级问题清单

### P0（阻塞，R0 内出）

**无。** 已检查：三视口主流程无阻断、无白屏/致命浮层；断网首启/重开、4G 首屏、分包失败/超时均可进入游戏；存档迁移无异常；包体 ≤4 MiB；无 console/page 错误。

### P1（须在 R1 内修）

#### P1-1 · 390×844 竖屏战斗 HUD 3 处重叠（P19-08 0 重叠回归）

- **影响面**：390×844 竖屏、Boss 战 + 2:50 撤离倒计时 + 摇杆激活时：①顶部 Boss 预警横幅压住撤离倒计时牌（倒计时主数值被盖）；②底部 Boss 血条压住激活中的摇杆底盘/杆头。1280×720、960×540 不受影响。
- **复现步骤（≤6）**：
  1. 在仓库根运行 `python3 tools/p19_08_overlap.py --viewports 1280x720,960x540,390x844 --out-dir docs/handoff/P20-12/evidence/p19-08-overlap`。
  2. 或打开 `preview.html?seed=scan2&tlm=off`，视口设 390×844，进局后设 `director.time=171.4`、`evacuating=true`、Boss `state=telegraph/attack=fire`、摇杆 `origin=(104,686)`、横幅「焚村海妖现身 · 火圈预警」。
  3. 读取 `hud.overlapReport(...)`：`overlapCount=3`（`boss_warning×evac_countdown=1`、`boss_warning×joystick=2`）。
  4. 对照截图 `docs/handoff/P20-12/evidence/p19-08-capture/screens/390x844-boss-telegraph.png`：横幅盖住撤离牌，摇杆盖在 Boss 条上。
  5. 实测几何：banner `x120.8,y282,w148.4,h22` vs evac `x99,y272,w192,h58`（重叠 y282–304）；boss bar `x8,y678,w374,h54` vs joystick `(104,686,r68)`/`(136,668,r30)`。
- **期望**：三视口（至少 390×844 / 960×540 / 1280×720）`overlapCount=0`，与 P19-08 验收口径一致。
- **实际**：390×844 = 3；1280×720 / 960×540 = 0。
- **证据**：`docs/handoff/P20-12/evidence/p19-08-overlap/overlap-390x844.json`、`overlap-summary.json`；截图 `docs/handoff/P20-12/evidence/p19-08-capture/screens/390x844-boss-telegraph.png`。
- **代码位置**：`js/hud.js:684`（portrait Boss 条 `y=h-162,h=46`）、`js/hud.js:690-692`（portrait 顶部横幅 `y=282`）、`js/hud.js:791-792`（portrait `evacEy=leftBottom+10=276`）、`js/hud.js:860-866`（evac 与 boss bar 障碍矩形）、`js/game.js:7858-7870`（摇杆 reportShapes）。
- **建议 owner**：P20-05 HUD 版式 owner（`js/hud.js`），协同 P20-09 / P20-08。
- **验收动作**：调整 portrait 的 Boss 条/撤离牌/顶部横幅/摇杆避让几何（或让 Boss 条与摇杆在竖屏分居），使三视口 `p19_08_overlap.py` 复跑 `overlap=0`；不得放宽探针阈值。

#### P1-2 · 结算页「留下航记 / 录下这一潮」热区高 35px 且与「深渊续行」热区重叠 10px，误触深渊续行

- **影响面**：三视口结算页均存在（含首通后出现「深渊续行」时）；`share/record` 有效热区仅 92×35（<44），且与 `endgame` 有效热区纵向重叠 10px；`onTap` 按 `endgame → again → menu → share/record` 顺序命中，点 `share/record` 下缘/其下方 1–9px 会返回 `endgame`，误触发继续下潜。
- **复现步骤（≤6）**：
  1. 打开 `preview.html?seed=scan0&tlm=off`，视口 960×540（1280×720、390×844 同样）。
  2. 进局并胜利结算（或 `_finishRun(true)`），读取 `result.buttons`：`share/record` y=390 h=26，`endgame` y=422 h=30。
  3. 调 `result.onTap(share.x+46, share.y+26+5)` → 返回 `'endgame'`（应 `'share'`）；`record` 同理；`share` 中心仍返回 `'share'`。
  4. 按 `js/result.js:416-423` 计算有效热区：`share` y390–425（h35）、`endgame` y415–459 → 重叠 10px×92px。
  5. 查看截图 `docs/handoff/P20-12/screens/960x540_14_result.png` 与 `docs/handoff/P20-12/evidence/result-hit-test.json`。
- **期望**：所有可点按钮有效热区 ≥44×44 且互不重叠；`share/record` 下缘点击返回自身，不触发 `endgame`。
- **实际**：`share/record` 有效高 35px；与 `endgame` 重叠 10px；重叠区返回 `endgame`。
- **证据**：`docs/handoff/P20-12/evidence/result-hit-test.json`、`flow-audit.json`；截图 `docs/handoff/P20-12/screens/{1280x720,960x540,390x844}_14_result.png`。
- **代码位置**：`js/result.js:416-423`（ad 只向上扩、mini 只向下扩，未对称补到 44）、`js/result.js:185-240`（辅助行布局/排序 `order`）。
- **建议 owner**：P20-09 结算页 owner（`js/result.js`）。
- **验收动作**：`share/record` 热区上下对称补足到 ≥44 且与 `endgame` 零交叠（或调整辅助行布局/命中顺序）；三视口复跑 `onTap` 下缘测试均返回自身、热区审计无 overlap。

#### P1-3 · 图鉴成就页翻页按钮有效热区 64×36（<44）

- **影响面**：三视口图鉴「成就」页（第 8 页签）底部「上一页/下一页」；视觉 56×20，`hitBox(..., 4, 36)` 有效 64×36，低于 `TOUCH.min=44`，移动端难点按。
- **复现步骤（≤6）**：
  1. 打开 `preview.html?seed=scan0&tlm=off`，任意视口。
  2. 打开图鉴并切到成就页（`menu.showCodex=true; menu.codexTab=8`）。
  3. 读取 `menu._achNavRects`：`prev/next = {w:56,h:20}`。
  4. 按 `js/menu.js:5073-5074` 的 `hitBox(...,4,36)` 计算有效热区 = 64×36。
  5. 对照截图 `docs/handoff/P20-12/screens/390x844_07_codex_tab8.png` 与 `flow-audit.json` → `成就翻页: ['achPrev:64x36','achNext:64x36']`。
- **期望**：翻页按钮有效热区 ≥44×44。
- **实际**：64×36。
- **证据**：`docs/handoff/P20-12/evidence/flow-audit.json`；截图 `docs/handoff/P20-12/screens/{1280x720,960x540,390x844}_07_codex_tab8.png`。
- **代码位置**：`js/menu.js:5988-5990`（`w:56,h:20`）、`js/menu.js:5073-5074`（`hitBox(...,4,36)`）。
- **建议 owner**：P20-07 图鉴 owner / P18-B5 原实现 owner。
- **验收动作**：翻页按钮视觉/命中高度提到 ≥44（`min=44`），三视口探针确认 `achPrev/achNext ≥44×44` 且不与底部按钮/内容重叠。

### P2（可排期）

#### P2-1 · 390×844 暂停纸签与冲刺键热区重叠 7px

- **影响面**：390×844 竖屏局内；暂停纸签（x163..215,y782..806，热区 52×44 即 x163..215,y772..816）与冲刺键 `(238,792,r24)` 的输入扩展半径 `r+6=30`（左缘 x=208）重叠 7px×24px；`Game.onTap` 先判暂停，导致冲刺键左缘 7px 触发暂停而非冲刺（视觉上两者仅 1px 相切）。
- **复现步骤（≤6）**：
  1. 打开 `preview.html?seed=scan0&tlm=off`，视口 390×844，进入局内。
  2. 读 `_pauseBtnRect` = `{x:163,y:782,w:52,h:24}`；读 `input.zones` 中 dash = `{x:238,y:792,r:24}`。
  3. 取点 `(210,792)`：`_pauseBtnHit(210,792)=true`，且到 dash 中心距离 28 ≤ 24+6=30。
  4. 走 `game.input.onTap(210,792,true)` → `paused=true`（应走冲刺）。
  5. 证据 `docs/handoff/P20-12/evidence/hud-hit-test.json`；截图 `docs/handoff/P20-12/screens/390x844_09_game_start.png`。
- **期望**：暂停与动作键热区不相交。
- **实际**：7px 热区重叠；重叠带内暂停优先。
- **代码位置**：`js/game.js:815-831`（`_pauseBtnRect/_pauseBtnHit`）、`js/actions.js:109-113`（portrait dash）、`js/input.js:132-139`（`_zoneAt` +6）。
- **建议 owner**：P20-09（暂停纸签）+ P20-05 动作键 owner。
- **验收动作**：390×844 下把暂停纸签左移/上移或缩小其命中宽，确保与 dash 热区（r+6）无交叠；复跑 `hud-hit-test.json` 同点应 `pause=false, zone=true`。

#### P2-2 · 960×540 船坞改造行热区重叠 6px，行顶误触上一行

- **影响面**：960×540（compact 横屏）船坞 11 张改造卡视觉高 30px、行距 38px；`hitBox(...,0,44)` 把每行有效高扩到 44px，相邻行有效热区重叠 6px；重叠带内按数组顺序命中上一行（例如点「瞭望台」行顶部 6px 触发「加固船肋」）。
- **复现步骤（≤6）**：
  1. 打开 `preview.html?seed=scan0&tlm=off`，视口 960×540，打开船坞。
  2. 读 `menu._yardRows`：hull `y=181,h=30`，lookout `y=219,h=30`，间距 38。
  3. 有效热区：hull y174–218，lookout y212–256 → 重叠 y212–218（6px）。
  4. 调 `menu.onTap(400,214)` → `_yardMsg='遗物不足 · 还差 30'`（hull 费用）；点 `(400,220)` → `'还差 80'`（lookout）。
  5. 证据 `docs/handoff/P20-12/evidence/hud-hit-test.json`；截图 `docs/handoff/P20-12/screens/960x540_05_shipyard.png`。
- **期望**：有效热区 ≥44 且相邻行不重叠（行距 ≥44）。
- **实际**：视觉 30px / 行距 38px；重叠 6px，行顶 6px 命中上一行。
- **代码位置**：`js/menu.js:549-556`（compact `rowH=30, gapY=8`）、`js/menu.js:911`（`hitBox(r,x,y,0,44)`）。
- **建议 owner**：P20-07 船坞 owner（`js/menu.js`）。
- **验收动作**：compact 下把行距调到 ≥44（或两列改三列/压缩其它块）并复跑 `hud-hit-test`，确认 `(400,214)` 命中 lookout。

#### P2-3 · 分包不可用时 `ensureP20Group` 仍调用 `atlas.preload`，产生 4 个必败请求

- **影响面**：分包 `assets/art` 加载失败/离线时，`ensureArtPackage()` 已正确返回 false 且画面降级正常，但 `ensureP20Group` 未检查该布尔值仍调用 `atlas.preload(groups)`，对缺失的分包图集发起 4 次必败图片请求（控制台 `net::ERR_FAILED` ×4）。无白屏/无 JS 错误。
- **复现步骤（≤6）**：
  1. 注入 `tt.loadSubpackage` 失败回调（模拟分包离线），并拦截 `**/assets/art/**`。
  2. 打开 `preview.html?seed=scan0&tlm=off`，等待 `_worldReady` 后调用 `images.ensureArtPackage()`。
  3. 观察 `images._artReady=false`、`__subpkgCalls=1`，但页面仍出现 4 个 `assets/art/**` 请求失败（`artAttempts=4`）。
  4. 证据 `docs/handoff/P20-12/evidence/offline-weak-subpkg.json` → `subpkgDegrade.artAttempts=4`、`errors` 4 条 `Failed to load resource`；截图 `docs/handoff/P20-12/screens/nosub_01_menu.png`、`nosub_05_game.png`。
- **期望**：分包不可用时跳过分包图集 preload，不产生必败请求；降级画面与现在一致。
- **实际**：仍 preload 4 个分包图集（`p20icons/ships/maps/anomalies/bosses` 中首轮需要项），4 个失败请求。
- **代码位置**：`js/images.js:295-296`（`const ready = needArt ? this.ensureArtPackage() : Promise.resolve(true); return ready.then(() => atlas.preload(groups)...` 未判断 `ready` 结果）。
- **建议 owner**：P20-07 图集/分包 owner（`js/images.js`）。
- **验收动作**：`ensureP20Group` 在 `needArt` 且 `ensureArtPackage()` 返回 false 时直接返回 `null`/不调用 `atlas.preload`；复跑分包失败探针应 `artAttempts=0` 且各屏仍非白屏。

---

## 3. 证据与探针脚本清单

脚本（均在 `docs/handoff/P20-12/tools/`，只读游戏状态，不改 `js/**`/`assets/**`）：

| 脚本 | 覆盖 |
|---|---|
| `probe_flow.py` | 三视口全流程真实点击 + 逐屏矩形/有效热区/越界/互压/elementFromPoint/截图 |
| `probe_colorblind.py` | 正常/灰度/deuteranopia/protanopia 模拟 + high/low 像素对比与纹理指标 |
| `probe_oldsaves.py` | 0.2.0 / 0.3.0 / 0.4.0 旧档迁移（船坞外观阶/16 页签/退役徽标/异象奇观） |
| `probe_offline.py` | 断网首启/重开、4G 模拟、分包失败/超时降级、分包实际请求数 |
| `probe_transitions.py` | 四处转场逐帧时长、输入锁与减少动效 120ms |
| 复用 `tools/p19_08_overlap.py` | 三视口重叠回归（输出到 `evidence/p19-08-overlap/`） |
| 复用 `tools/p19_08_capture.py --out-dir` | 15 张场景 + 色弱/灰度对比重拍（输出到 `evidence/p19-08-capture/`） |

证据 JSON/文本（`docs/handoff/P20-12/evidence/`）：`flow-audit.json`、`colorblind-low.json`、`oldsaves.json`、`offline-weak-subpkg.json`、`transitions.json`、`result-hit-test.json`、`hud-hit-test.json`、`p19-08-overlap/*`、`p19-08-capture/*`、`check-pack.txt`、`assets-check.txt`、`atlas-runtime.json`、`check-text.txt`、`check-fonts.txt`、`build-gate.txt`、`pack-audit.json`、`p18-gate.txt`、`regress-quick.txt`、`snapshots.txt`。

截图（`docs/handoff/P20-12/screens/`）：三视口全流程 51 张（`<view>_01_menu` … `_15_restart`）、色弱/低画质 6 张（`cb_<view>_{high,low}.png`）、离线/弱网/分包降级 11 张（`offline_*`、`4g_*`、`nosub_*`）、旧档 4 组共 20 张（`oldsave_*`）；P19-08 重拍 15 张 + 色弱对照 1 张在 `evidence/p19-08-capture/`。

---

## 4. 观察与口径说明（非缺陷）

1. **旧档 `anomaly_*` 键**：`js/archive.js:28` 的 `maps` 白名单只含 `MAP_ORDER`，旧档里若带 `anomaly_*` 键会在 reload 规范化时剔除（本次 0.4.0 注入 `anomaly_reverseTide` 实测 `anomalyArchiveKeySurvives=false`）；但 `js/anomalies.js:177-206` 在渲染异象页时始终展示 6 种，海图也按区域展示奇观名/异象池，因此无用户可见内容丢失。按现有设计注释（`js/anomalies.js:90-92`）属预期口径。
2. **world v1 迁移落盘时机**：0.2.0 的 world v1→v2 迁移在内存中生效（isles 重置未定位），磁盘原档保留 v1 直到下次 `save()`；重复启动迁移幂等，无数据丢失。
3. **分包请求口径**：浏览器预览按文件逐个请求 `assets/art/**`（流程 69/92 文件、1.246MB）；小游戏端 `tt.loadSubpackage('art')` 是整包 92 文件 / 1.3532 MiB，且 `Menu` 构造即 `_warmP20('p20icons')` 触发 `ensureArtPackage()`，首进菜单即开始拉取整包；`ensureIcons/ensureExtra` 在 1.2s/1.8s 后继续预热 art 图标/立绘。
4. **4G 模拟**：浏览器预览的 121 个独立 JS 模块经 4G 限速首屏 6.85s DCL / 8.64s 可玩；小游戏端为本地包，不等价于真机弱网下载耗时，仅作回归参考。
5. **P19-08 重叠探针未进门禁**：`tools/p19_08_overlap.py` 不在 `npm test` 链里；P20-08 的 0 重叠证据早于 P20-05/INT6 合流，建议后续把该探针（至少 390×844）纳入合流门禁，避免再次回归（本条属流程建议，不另立问题）。

---

## 5. 复现命令汇总

```bash
# 静态门禁
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
node tools/assets/build_atlas.mjs --check
node tools/fonts/check_fonts.mjs
node server/package-check.mjs
python3 tools/assets/verify_runtime.py

# 浏览器探针（均只读）
python3 tools/p19_08_overlap.py --viewports 1280x720,960x540,390x844 --out-dir docs/handoff/P20-12/evidence/p19-08-overlap
python3 tools/p19_08_capture.py --out-dir docs/handoff/P20-12/evidence/p19-08-capture
python3 docs/handoff/P20-12/tools/probe_flow.py
python3 docs/handoff/P20-12/tools/probe_colorblind.py
python3 docs/handoff/P20-12/tools/probe_oldsaves.py
python3 docs/handoff/P20-12/tools/probe_offline.py
python3 docs/handoff/P20-12/tools/probe_transitions.py
```
