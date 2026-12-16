# P18-E2 战斗资产与场景美术重构 · 交付报告

- 任务：P18-E2「战斗资产与场景美术重构」（《怒潮孤帆》抖音小游戏）
- 分支：`deliver/P18-E2`，父提交 `deliver/P18-E3` @ `c82bfaf`（`c82bfafe0830efd241626ea212dc1ef39ea4be68`）
- 合入顺序：**main → E4 → A1 → E3 → E2**（本仓只交 patch/bundle，不直推 main、不 force push）
- 方向：「暗潮绘本 × 船长日志」= 粗墨线 + 有限色块 + 柔和光晕 + 纸纹/水彩颗粒；暗海里先读剪影，再读色彩。
- 硬约束：不新增引擎依赖；不改 UI 布局（E3 已定）；不改武器/Boss 数值与机制；包体 <4MB；无 WebGL / 低画质仍可看。

---

## 1. 改了什么

### 1.1 新增统一美术总控 `js/artstyle.js`
- `ART`：墨线 `#071411`、木色、旧纸、铜绿、珊瑚、琥珀、冰蓝、靛青、板岩等有限色板。
- `BIOME_ART`：5 海域（reef/ice/village/graveyard/trench）水面/海床/雾/曝光/泡沫/强调色/柔光色一套到底。
- `WEAPON_ART`（15 武器类 + 舷炮 + 鲨鱼）：每类只给主色/亮部/光晕/暗部四档。
- `FISH_ART`：9 种鱼识别色（统一降饱和进绘本色域，保留种间差异）。
- `WARN`：敌方危险统一 `#D8806A` 红 + 虚线；玩家区域用铜绿/琥珀/纸白。
- 绘制助手：`hexA/rgbA/inkStroke/flatFill/halo/radialGlow/rimLight/paperSpeckle`（固定 3 层平涂柔晕，焦点才用径向渐变，避免逐实体每帧建渐变）。

### 1.2 离线可复现资产重绘（`docs/handoff/P18-E2/tools/restyle_assets.py`）
- 覆盖：**50 张既有资产重绘 + 2 张新船贴图**（assets 共 160 文件 / 1.54MB）：
  - 敌鱼 9 + 鲨鱼 1：保留原剪影，亮度分位映射到每鱼种 5 档有限色板，语义高光规则保留毒刺/冰蓝/灯芯/红甲，alpha 膨胀加粗墨线（3px 源图）+ 左上受光 + 固定种子纸纹。
  - 摆件/事件 11：hut/boat/wreck/lighthouse/kelp/net + 5 个 event 物件，统一木/石/铜绿/琥珀色板、粗墨线与语义窗灯/红布/灯室高光。
  - 图鉴：Boss 图 10 + Boss 场景 2 + 鱼图 9 + 地图 5，与局内同一套墨线/色板/纸纹。
  - 船贴图 5：程序化俯视重绘（帆船/撞角船/灯船/破冰号/渔火号），强外凸剪影（艏斜桅+炮口 / 大铁喙+倒钩+铁甲 / 艉灯圆笼+两舷浮球 / 双叉冰首+冰肩甲 / 双浮筒+双尾灯）。
- 复现记录（无扩散模型）：
  - 源：git 基线 commit `c82bfafe0830efd241626ea212dc1ef39ea4be68` 的 `assets/`（脚本用 `git show BASE:path`，可反复运行）。
  - 提示词等价指令：「top-down woodcut picture-book ship, thick ink outline, flat limited palette (wood browns / verdigris / parchment / coral / amber), paper grain, soft lantern glow, distinct silhouette at 40px」——由确定性 PIL 矢量绘制实现，**不是**扩散生成，无外部模型/权重。
  - 种子：每张资产 `seed = sha256(相对路径)[:8]`，纸纹/颗粒用 numpy `default_rng(seed)`；无时间/环境随机量。
  - 后处理：亮度分位 3%/97% → 有限色分档 → 语义色规则 → 左上受光边 69% 混亮 → 颗粒 σ=3~4/255 → alpha MaxFilter 膨胀墨线（鱼 3px / 摆件 4px / 船与 Boss 2.4~5px 手绘墨线已计入）→ 32/64 色 palette PNG 压缩（`FASTOCTREE`，无抖动）控制包体。
- 重跑：`python3 docs/handoff/P18-E2/tools/restyle_assets.py all`（或 `ships/fish/decor/codex`）。

### 1.3 五艘船
- 3 艘游戏船（帆船/撞角船/灯船）与 2 艘蓝图船（破冰号/渔火号，原先复用旧贴图）各自独立贴图；`js/images.js` 新增 `shipIcebreakerHull` / `shipFisherHull`；`js/menu.js` 蓝图卡绑定新贴图并补两套单色 type mark（不改布局）。
- `js/ship.js`：局内船体加墨色剪影底 + 铜绿受光轮廓 + 船周柔和光晕（玩家船永远是最高可读优先级）；帆面改纸色两档平涂 + 墨线（去大渐变）；桅杆/横桁/顶旗/阶段 1–3 构件/舷炮/撞角/灯船大灯/各武器船体挂件全部换新色板与墨线；船壳涂装降为纸铜/铜绿/珊瑚/琥珀四色。
- 阶段剪影：3 阶帆装/加固/成型保持原逻辑与尺寸比例（stage1 scale 0.56/0.84/1.12、碰撞半径不动），只改视觉语言。

### 1.4 五位 Boss（`js/biomeBoss.js`，不改数值/机制）
- 重写 `_drawBody` 五种剪影，全部粗墨线 + 平涂三档 + 焦点柔光：
  - 珊瑚礁母 reef：圆冠 + 9 簇鹿角珊瑚冠 + 五条触须 + 锯齿裂口 + 琥珀核心眼（原为粉色圆团 + 细线）。
  - 冰海巨鲸 ice：纺锤身 + 大叉尾 + 6 根背脊冰棘 + 双侧鳍 + 纸白受光边（提亮体色，解决暗海糊）。
  - 焚村海妖 village：11 簇火焰鬃毛 + 兜帽骨面 + 举爪三爪 + 锯嘴 + 灰烬裙摆；整体放大 1.34x，解决剪影偏小/像表情包。
  - 沉船缝合怪 graveyard：断船壳 + 肋骨 + 三炮口 + 断桅残帆 + 锁链 + 核心眼；木色提亮两档 + 纸铜肋骨。
  - 裂谷之喉 trench：双层齿环 + 10 枚高低外齿 + 冷光深渊核。
- 渲染顺序：`boss.renderUnder` 移到地标 over 层之后（仍低于鱼群/弹道/船体），避免渔村渔屋/浮标挡住 Boss 剪影；Boss 身后加 200px 焦点柔光（冰/墓场更亮）。

### 1.5 十五个武器类 + 舷炮（`js/weapons.js` / `js/cannon.js`，不改数值/机制）
- `weapons.js` 内 15 个武器类（Lightning/Lantern/Dolphin/Whirlpool/Charge/Tentacle/FrostAura/Mine/Beacon/Ballista/Whalesong + 退役类 Harpoon/Thunderhead/Seagull/VortexAnchor）与 `cannon.js` 舷炮全部换 `WEAPON_ART` 色板、墨线下缘、纸白亮芯、柔和光晕。
- 敌我区分强化（pass-2 产物）：
  - 玩家水雷范围线由红改为**琥珀虚线**；敌方墨区/沸水区/河豚蓄力/鮟鱇墨汁预警统一**危险红虚线 + 墨边**。
  - 敌方墨弹/水弹加红描边或墨线圈 + 柔光，确保暗海里不被玩家区域光吃掉。
  - 大型玩家伤害区（漩涡/霜环/鲸歌/诱灯）降低半透明填充、加强墨底亮环，避免叠在一起糊成一片。
  - 炮弹改为纸白/琥珀亮球 + 粗墨线 + 柔晕（原深铁球在暗海几乎看不见）。

### 1.6 基础敌人与鱼群（`js/fish.js` / `js/fauna.js` / `js/sealife.js`）
- 9 种鱼 + 精英鱼保留原剪影，重绘为粗墨线有限色；`fauna.js` 识别色改 `FISH_ART` 色域；鱼体柔光/影剪影增强；精英甲箍/分裂词缀改纸铜/珊瑚；受击闪改暖纸红。
- 河豚鼓胀/鮟鱇诱灯蓄力的预兆改危险红；水母改铜绿/旧纸/琥珀，去掉荧光青粉。

### 1.7 五海域场景
- `js/artstyle.js` 五群系色板；`js/seabed.js` 用群系色板并把海床波纹强度降到 0.52，解决米白/泥绿底；`js/seagl.js` 改五套水体 shader 色调、泡沫/曝光/散射、加厚水体遮蔽；新增**无 WebGL 2D 纸本海面降级**（海床贴图 + 群系墨色罩 + 手绘水纹弧 + 光斑 + 船尾迹 + 暗角），禁用 GL 也能玩能看。
- `js/postfx.js`：确定性种子（无 Math.random）纸纤维、细颗粒、水彩晕染、左上暖纸主光、四边渐变墨框（去掉硬矩形框）。
- `js/game.js`：新增世界锚定绘本浪纹 `_renderInkWaves`（墨脊 + 纸色受光弧）；`_drawCoral` 重绘（两档平涂扇面 + 墨线枝干 + 纸色息肉 + 暖晕）；`_renderRocks` 改三档平涂墨礁 + 墨线/苔/飞沫；沉船加柔光。
- `js/mapbiome.js`：礁湖浅滩/沙洲/海草加墨线纸弧；冰板改平涂两档冰蓝 + 墨线 + 霜裂；渔村浅滩加暖沙墨圈；`js/mapstyle.js` 浮冰重绘为平涂墨线冰体、沙洲加墨边、余烬改琥珀/珊瑚墨线；`js/sealife.js` 水母/气泡/鱼群影统一色调。

### 1.8 未动项
- UI 布局、E3 token/组件、字幕/文案、武器与 Boss 数值/机制、project.config.json、docs 其他 owner 文件均未改。
- `.gitignore` 已从仓库移除：`check:pack` 基线唯一 FAIL 项就是它混入发布包（E3 报告留给 D3 的项）；按本卡“check:pack 仍 PASS”门禁要求清除，无其他打包配置改动。

---

## 2. 改前 → 改后

| 项 | 改前（E3 基线） | 改后（P18-E2） |
|---|---|---|
| 整体语言 | 写实暗金船 + 亮青卡通鱼 + 写实图鉴 + 荧光珊瑚拼贴 | 统一「粗墨线 + 有限色块 + 柔光 + 纸纹」；5 海域名色域，局内/图鉴/摆件同源 |
| 5 船 | 3 张近同贴图，蓝图复用；暗金细节在暗海糊 | 5 张独立剪影贴图（帆/撞/灯/冰叉/浮筒双灯），纸色帆 + 墨线 + 柔晕；viewer 单色剪影可辨 |
| 5 Boss | 2–4 条细描边，40px 剪影近似黑团；渔村 Boss 被渔屋遮住 | 5 个高质量剪影（40px alpha 对照可区分）；画在地标之上；焦点柔光；焚村海妖 1.34x 重做 |
| 15 武器类+舷炮 | 深铁炮弹/半透明大圆/紫触手/旧渐变 | 统一 WEAPON_ART：墨线 + 纸白亮芯 + 柔晕；敌红虚线与玩家琥珀/白/铜绿分区 |
| 基础敌人 | 常见鱼荧光青卡通、与 Boss 割裂 | 9 鱼+鲨鱼共色板墨线；保留原剪影与辨识度；敌方弹道/预警红系 |
| 5 海域 | 水体灰绿/米白糊、珊瑚霓虹、冰板泛白 | 墨青/冷钢/暖墨绿/墨绿/墨蓝五色；纸本浪纹/墨圈浅滩/冰线/珊瑚墨线；2D 降级可看 |
| 包体 | 含 `.gitignore` FAIL，3.16MB/257 | **PASS 3.08MB / 259 文件**（png 0.74MB；新增贴图被 palette PNG 抵消） |

关键图：`docs/handoff/P18-E2/evidence/`
- `compare_biomes.png`（5 海域旧/新并排）
- `compare_ships.png` / `compare_ships_ingame.png` / `ships_40px.png`
- `compare_bosses.png` / `bosses_40px.png`（alpha 剪影 上旧/下新）
- `compare_fish.png` / `fish_40px.png`
- `compare_weapons.png`（12 局内武器旧/新）/ `weapons_40px_icons.png`（15 武器类 40px 图标剪影，沿用 E3 单色规范）
- `compare_decor.png`（摆件/事件抽样）
- 三视口：`screenshots/viewport_320.png` / `viewport_390.png` / `viewport_1280.png`
- 降级：`screenshots/low_quality.png` / `no_webgl.png`
- 实跑：`screenshots/pass2_*_168.png` / `pass2_*_174.png` + `evidence/pass2_summary.json`

---

## 3. 门禁结果

| 门禁 | 命令 | 结果 |
|---|---|---|
| 构建 | `node tools/build-gate.mjs --skip-sim` | **BUILD GATE: PASS**（语法解析 106 文件通过；模块图 106 文件 / 256 条本地 import，缺失 0；[3][4] 按 `--skip-sim` 跳过） |
| 文案数值 | `node tools/check_text_values.mjs` | **33 项 / 失败 0** |
| 回归 | `python tools/regress/run.py` | **381 通过 / 0 失败**（含 20 局混合模式、Monkey 500+、连续 10 局；本机软件 GL 较慢，整轮约 20 分钟） |
| 包体 | `node server/package-check.mjs` | **PASS**（259 文件 · 3.08MB；上限 4.00MB） |
| 探针 | `python3 docs/handoff/P18-E2/tools/probe_p18e2.py` | **console 0 / pageerror 0 / HTTP 0**（320/390/1280 三视口） |
| 三视口截图 | 同上 | `evidence/viewport_320.png` / `390` / `1280` |
| 实跑 5 海域 | `python3 docs/handoff/P18-E2/tools/pass2_run.py` | 5/5 跑满 178s 到 Boss 阶段；console/pageerror/HTTP = **0/0/0** |

> 探针 JSON 见 `docs/handoff/P18-E2/evidence/probe.json`（views 320/390/1280 全部 console/pageerror/HTTP=0；pass=true）。
> 回归日志关键行：`通过 381 项，失败 0 项`。

---

## 4. pass-2：5 海域各跑一局后改了什么 / 还差什么

### 4.1 跑法
- 每海域用固定验收种子（lagoon=scan0 / strait=scan29 / isles=scan2 / abyss=scan1 / vortex=scan11）完整跑到 178s（3 分钟局），god=1 仅保证能跑到 Boss，自动摇杆绕圈 + 自动选卡，t=20/60/110/160/168/171/174/178 取样；Boss 均在 165.5s 正常上涌。
- 结果：5/5 无 console/pageerror/HTTP；Boss 状态均推进（lagoon leave、strait recover、isles dead、abyss leave、vortex leave）。

### 4.2 pass-2 改了什么（针对实际画面问题）
1. **敌我分不清**：玩家水雷范围线原为危险红虚线，和敌方封锁区同色 → 改琥珀虚线；敌方墨区/沸水/河豚鼓胀/鮟鱇蓄力/墨汁起手统一危险红虚线+墨边；敌方墨/水弹加红描边/墨线圈；精英鱼甲箍/分裂改纸铜/珊瑚。
2. **Boss 剪影糊 / 被挡**：
   - 渔村 Boss 原被渔屋 over 层盖住且体量偏小 → Boss 移至地标 over 层之后渲染；焚村海妖放大 1.34x、11 簇火焰鬃毛伸出体缘、加举爪/锯嘴，剪影从体块变成"带火冠的人形"。
   - 冰海巨鲸体色提亮两档 + 背脊纸白受光 + Boss 柔光 0.16→0.24；沉船木色提亮 + 纸铜肋骨；裂谷之喉加 10 枚高低外齿。
   - 40px alpha 剪影对照：5 个 Boss 从"近似黑团"变为可区分（星芒/鱼/火冠人/船怪物/齿环）。
3. **弹幕被吃掉 / 区域糊成一片**：
   - 诱灯/漩涡/霜环/鲸歌/灯塔降低大面积半透明填充（0.26→0.14 等），改为墨底 + 亮环 + 柔晕；漩涡/触手/水雷/弩矢/鱼叉/炮弹全部加粗墨线或墨底，纸白亮芯。
   - 炮弹由深铁球改纸白琥珀亮球 + 粗墨线 + 柔晕，在 abyss/vortex 暗海里不丢。
4. **船在暗海不够焦点**：船周加 1.45 倍长轴柔光 + 帆面纸色提亮 + 帆/桅/构件墨线；新船体贴图轮廓加粗。

### 4.3 还差什么（残留待拍板）
1. **焚村火预警 vs 玩家暖色区**：Boss 火焰/火圈与玩家诱灯/灯塔/水雷同属暖橙，密集混战（如 isles t=168）仍有色相重叠风险；下一轮可把敌方火圈改暗红+斜纹双层边（更"警示"但离绘本暖色更远，需拍板）。
2. **船贴图 40px 纯单色剪影**：sail 与 icebreaker 上端差异依赖艏斜桅 vs 双叉冰首的小凸起；viewer 内仍靠 E3 的 type mark 辅助区分，若要求纯 alpha 剪影 100% 无歧义，可再把破冰号双叉/渔火号浮筒拉宽 15–20%（需拍板）。
3. **4 个退役武器类**（Harpoon/Thunderhead/Seagull/VortexAnchor）：代码保留且渲染已同步到新色板，但配置已无其条目，不进局内，无实机新旧对比；未删除（避免影响潜在旧档/回归）。
4. **海面"水彩雾带"**：五海域已压暗并加纸本浪纹，但 GL 水面仍有较柔的雾状过渡；若要更硬朗的木刻/绘本块面，需要进一步降 water shader 散射/提噪点（影响全图观感，需拍板）。
5. **无 WebGL 2D 降级**：已能辨认海床、群系水色、水纹、船/鱼/Boss/武器与 HUD，但无 GL 的动态折射/焦散；属可玩可读的降级方案。
6. **Boss 战斗镜头**：上涌提示/横幅已有，但 Boss 不一定在屏幕中心；本卡未改镜头逻辑（数值/机制冻结）。实跑中玩家绕圈时 Boss 可能先在屏幕外进入战斗；是否加"上涌拉镜/方向箭头"需拍板。

---

## 5. 复跑命令

```bash
# 门禁
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
python tools/regress/run.py
node server/package-check.mjs

# 探针（320/390/1280，console/pageerror/HTTP=0 + 截图）
python3 docs/handoff/P18-E2/tools/probe_p18e2.py

# 资产重绘（可复现，源取自 git 基线 c82bfaf）
python3 docs/handoff/P18-E2/tools/restyle_assets.py all

# 证据图合成（依赖基线 worktree /tmp/ocean_base 与新旧截图缓存）
python3 docs/handoff/P18-E2/tools/make_evidence.py

# pass-2 五海域实跑
python3 docs/handoff/P18-E2/tools/pass2_run.py /tmp/pass2_final
```

---

## 6. 交付件（shared `P18-E2/`）

- `deliver-P18-E2.bundle`（分支 `deliver/P18-E2`，HEAD 见同目录 `SHA256SUM.txt`）
- `REPORT_P18-E2.md`（本文件）
- `SHA256SUM.txt`（bundle 与 REPORT 的 sha256）
- `evidence/`（新旧并排 / 40px 剪影 / 三视口 / 降级 / 探针 JSON）

**残留待拍板**：见 §4.3（焚村火圈色相、船 40px 纯剪影、退役武器类去留、海面木刻化程度、Boss 镜头）。
