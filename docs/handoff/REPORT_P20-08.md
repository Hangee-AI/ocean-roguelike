# REPORT P20-08 · 局内场景、敌人、Boss 与特效风格统一

> 任务：P20-08 局内表现层风格统一（墨海 / 潮青 / 灯金）。
> 仓库：`Hangee-AI/ocean-roguelike`。基线：`p19-rc1`（tag 对象 `0942d67` → commit `09c3b8a`）。
> 交付分支：`deliver/P20-08`（先接入 P20-06 资产提交 `2ce2741`/`29277ca`，本卡改动在其上）。
> 写入边界：未改 `js/menu.js`、`js/hud.js`、`js/levelup.js`；未改 `js/config.js` / `js/content.js`；未改任何碰撞、伤害、触发、射程、读招、预警时长与阶段判定。

---

## 0. 结论摘要

- **五海域**：统一到 P20-06 六色令牌（墨海 `ink/tide` + 潮青 `wave` + 灯金 `brass` + 骨白 `bone` + 朱砂 `cinnabar`），P19-08 危险红 `WARN.danger` 原样保留；每图给出底色 / 危险色 / 高亮色对照表；海床加 P20-06 海图徽章铜印，地标全部去掉圆形光晕并按木刻线描重勾。
- **五艘船**：`sail / ram / lantern / ship_icebreaker / ship_fisher` 在局内按 P19 三阶永久外观区分（船体 / 帆 / 灯 / 旗 / 船首），并接入 P20-06 15 张三阶船图（常态船尾铜印 + 升阶铭牌）。
- **敌人与 Boss**：12 种敌鱼统一木刻化（六色令牌映射 + 45° 斜排线 + 纸白切边剪影 + 墨线剪影）；5 个 Boss 直接以 P20-06 肖像/关键帧为主辨识面；**预警/读招/阶段规则零改动**。
- **特效统一**：常规特效、进化演出、Boss 转场、拾取反馈统一色板与线宽；删除过去与预警混淆的圆形发光（船周 / Boss / 拾取物 / 经验球 / 道具点 / 侦察脉冲 / 武器弹体 / 灯屋 / 残骸 / 珊瑚 / 热泉 / 浮标 / 灯塔 / 雾墙灯）。
- **P19-08 编码保留**：`WARN` 常量、`dangerPath/dangerDisc` 与 `game._drawFriendlyZone` 未改；重叠检测复跑三视口 0 重叠 PASS。
- **验收**：截图 33 张/组（before/after）+ 敌人 12 种独立裁切；包体 **3.89 MB ≤ 4MB**；`build-gate` PASS、`check:text` 33/0、`p18_gate` 22/0/0、`regress` **650/0**；性能高画质 fps **99.7%**、低画质 **101.6%**（均 ≥95%）。

---

## 1. 改动清单

| 文件 | 改动（全部为绘制 / 资源 / 配置层） |
|---|---|
| `js/artstyle.js` | 新增 `P20_COLOR` 六色令牌；`ART` 统一到 P20 六色；`BIOME_ART` 每图增补 `base/base2/danger/highlight/secondary` 并重调五图墨海底/海床色；`WARN` 原样未动 |
| `js/mapbiome.js` | 五图水面结构（环礁浅水 / 冰板 / 渔村暖浅水 / 墓场浑水 / 裂谷吸力纹）改 P20 墨青+灯金；目标圈由琥珀虚线改为**灯金实线双环 + 4 向菱形刻线**（避免与敌方红虚线混淆）；落石/碎屑/珊瑚孢子配色统一 |
| `js/mapstyle.js` | 冰岩/冰裂改墨青+骨白；高脚屋/渔网/渔船/浅滩/余烬/深沟改 P20；删除木屋/渔船/余烬/灯塔的圆形径向光晕，改四芒灯金刻线 |
| `js/game.js` | 新增 `_renderMapSeal`（P20-06 海图徽章海床铜印）；重写拾取点/侦察脉冲/拾取反馈/拾取飞行/经验球为墨金菱晶语言；地标与雾墙灯去圆形光晕；船尾浪/精英/首领入场冲击色统一 P20；详见 §2 |
| `js/ship.js` | 去船周 `radialGlow` 与全部 `shipHalo` → 四芒刻线；新增 `_shipKind()` 五船分支；破冰号（冰刃/钢梁/冰排/三阶帆）与渔火号（渔火盆/网架/船头火盆）永久外观；帆面加灯金箍带与斜排线；接入 P20-06 船图（船尾铜印 + 升阶铭牌） |
| `js/fish.js` | 新增 `_woodcutFish()` 缓存：把 9 张成品敌鱼压到 P20 六色 + 45° 斜排线；纸白切边剪影 + 墨线；去掉鱼体柔光椭圆；`rammer/siphon/herald/elite` 矢量敌人同步木刻化；敌方弹体去圆形光晕改刻线；`_drawAffixTell` / 行为与刷新零改动 |
| `js/biomeBoss.js` | `renderUnder(ctx, cam, sea, images)`；去 Boss 圆形 `radialGlow`；新增 `_drawPortrait()` 以 P20-06 Boss 肖像为主视觉，旧剪影仅作无图兜底；去除 `bossHalo`；`_drawTelegraph/_drawHazards/_drawWalls/_drawVolley` 与阶段规则零改动 |
| `js/bossshows.js` | 五 Boss 入场/转场/击杀演出色统一为潮青 `#4A9E93` + 灯金 `#D9A441`；主环由满圆发光改木刻 4 段断弧 + 8 向刻线 + 内细弧；镜头/时长/阶段文案/规则信号字段不改 |
| `js/vfx.js` | `FAM` 材质色全部落到 P20 六色；纯白 → 骨白；R_WAVE/R_WALL/R_FOAM 环宽统一 1.6/2.4/3.2；进化/升级默认色改骨白/潮青 |
| `js/fx.js` | 像素特效 WATER/HIT/SMOKE/CAN 调色板统一 P20（去纯白）；**未改 `js/pixelfx/**`** |
| `js/weapons.js` | 灯/引信/灯塔/弩口/弩矢 `weaponHalo` → 四芒刻线或删除；水雷虚线琥珀圈删除（统一由 `game._drawFriendlyZone` 的 P19-08 友方实线双环表达） |
| `js/cannon.js` | 玩家炮弹去 `cannonHalo`，保留墨线 + 暖芯 + 短尾迹 |
| `js/images.js` | 注册 P20-06 运行时子集（船 5×3、海图 5、Boss 5），**按需 get() 加载**（不预热、不一次性占纹理内存） |
| `assets/p20/runtime/**` | 从 P20-06 `export/illustrations` 生成的运行时精简副本（64 色索引 PNG，共 25 张 ~96KB 文件） |
| `project.config.json` | 忽略 `assets/p20/{src,export,preview,tools,first48h}` 与 `manifest.json`，仅保留 runtime 子集进包 |
| `tools/p20_08_capture.py` | before/after 截图采集（5 图高/低、5 船×3 阶、12 敌人、5 Boss、预警+拾取高低画质） |
| `tools/p20_08_perf.py` | 同机同种子 960x540 高/低性能探针（对 p19-rc1 worktree 与 after 各跑一次） |

**未改**：`js/menu.js`、`js/hud.js`、`js/levelup.js`、`js/config.js`、`js/content.js`、`js/pixelfx/**`、所有数值/判定/掉落/生成算法、存档/联机逻辑。

---

## 2. `js/game.js` 绘制改动逐段 Before / After

| 段 / 函数 | Before（p19-rc1） | After（P20-08） |
|---|---|---|
| 地图海床徽章（新增 `_renderMapSeal`，插入 `renderBiomeWater` 与 `_renderInkWaves` 之间） | 无海域徽章；只有浅水渐变与海床 | 绘制 P20-06 `map_*_badge` 铜印（240–400px，高画质 α .075 / 低画质 α .045），压在水面结构之下、地标/实体/预警之上方不遮挡，只做海域身份 |
| `_drawItemNodes` 拾取物 | 3 层圆形填充光晕 + 卡片图标 + 细旋转弧 | 去光晕；灯金四芒刻线 + 墨底盘 + 铜环 + 34/38px 图标 + 灯金实线双弧；靠近 210px 内显 12px 骨白标签 |
| `_drawReconPulse` 侦察脉冲 | 扩散金色圆环 | 扩散灯金菱形（无圆环） |
| `_renderPickupFx` 拾取反馈 | 圆形扩散环 + 5 个圆点火花 | 墨底 + 灯金菱形描边扩散 + 8 向短刻线火花（无圆形扩散/发光） |
| `_renderPickupFly` 拾取飞行 | 白色圆形底光 + `shadowBlur` 泛光 + 图标拖尾 | 墨底菱形托 + 灯金边 + 菱形拖尾；去 `shadowBlur` |
| `_renderOrbs` 经验球 | 两层圆形填充光晕 + 白点高光 | 墨线勾边菱形晶片 + 左上受光面；普通潮青、大球灯金 |
| `_drawWreck` / `_drawCoral` | 冷色/暖色 `paintHalo` 圆形柔光 | 删除柔光；残骸加墨框，珊瑚靠墨线/受光边 |
| `_drawVent` / `_drawBuoy` / `_drawLighthouse` / `_renderFog` 灯点 | 径向渐变或圆形填充发光 | 统一四芒刻线 + 骨白/灯金芯 |
| 船尾浪 / `_renderEliteFx` / Boss 入场冲击 | `#e6f6f7`、`#ff9a5c`、`#cfe6e2` 等旧色 | 统一 `ART.paper / ART.verdig / ART.verdigLight / ART.amber` |
| `render()` 调用 Boss | `boss.renderUnder(ctx, cam, sea)` | `boss.renderUnder(ctx, cam, sea, this.images)`，让 Boss 肖像走同一 `Images` 管线 |
| P19-08 `_drawFriendlyZone` / `_renderPlayerFriendlyZones` | 敌我编码体系 | **未改动**；`p19_08_overlap.py` 三视口重叠 0 PASS；水雷旧琥珀虚线已从 `weapons.js` 移除，避免重复/推翻编码 |

对应 before/after 见 `evidence/compare_maps.png`、`compare_clarity_high.png`、`compare_clarity_low.png`。

---

## 3. 五海图色彩脚本与对照表

### 3.1 全局限色（与 P20-06「墨海手记」同源）

| 令牌 | 色值 | 用途 |
|---|---|---|
| `ink` 墨海 | `#06161B` | 轮廓、深底、墨线、海床深处 |
| `tide` 潮青暗 | `#123B3B` | 暗部块面、船壳暗面、海床中调 |
| `wave` 潮青 | `#4A9E93` | 主水体高光、受光边、次要高亮 |
| `brass` 灯金 | `#D9A441` | 灯、铜件、目标圈、拾取物高亮（唯一暖高亮） |
| `bone` 骨白 | `#F0E6D2` | 帆面、浪脊、刻线、敌人纸白切边 |
| `cinnabar` 朱砂 | `#C94B3A` | 火、旗、危险装饰（**不作为敌我区域语义色**） |

危险语义色保持 P19-08：`danger #D24A3C` + `dangerDeep #5A1713` + 纸色斜纹 `hatch #F2D8C4`（红虚线 + 45° 斜纹 + 呼吸），五图一致，不随海域漂移。

### 3.2 每图对照表

| 海图（代码键） | 背景深墨 `base` | 水面 `water` / `base2` | 危险色 `danger` | 高亮色 `highlight` | 潮青辅色 `secondary` | 海床主色（沙/淤泥/深渊） |
|---|---|---|---|---|---|---|
| 珊瑚礁湖 `reef`（style `lagoon`） | `#071C1C` | `#0B2F2C` | `#D24A3C` | `#D9A441` | `#4A9E93` | `#2C3D34` / `#1A2D28` / `#030D0C` |
| 冰裂海峡 `ice`（style `strait`） | `#071A22` | `#0C2833` | `#D24A3C` | `#D9A441` | `#4A9E93` | `#28383E` / `#182A32` / `#030D13` |
| 渔村浅滩 `village`（style `isles`） | `#0A1D18` | `#0E2C25` | `#D24A3C` | `#D9A441` | `#4A9E93` | `#343327` / `#1F2C23` / `#030B08` |
| 沉船墓场 `graveyard`（style `abyss`） | `#071711` | `#0A231D` | `#D24A3C` | `#D9A441` | `#4A9E93` | `#242B22` / `#16231C` / `#020806` |
| 深渊裂谷 `trench`（style `vortex`） | `#050E18` | `#081C2E` | `#D24A3C` | `#D9A441` | `#4A9E93` | `#18232D` / `#0F1A24` / `#010508` |

配套线宽约定：

| 层 | 墨线/主轮廓 | 细节/纹理 | 高亮/刻线 |
|---|---|---|---|
| 场景地标（冰岩/礁石/沉船/高脚屋/渔网/渔船/深沟） | 2.8–3.6 | 1.4–2.0（排线 1.0–1.4） | 1.4–2.2 灯金/骨白受光边 |
| 敌人木刻（精灵） | 2.4px 纸白切边 + 原墨线 | 45° 斜排线（7px 间隔） | 2.0–2.4 轮廓强调 |
| 五船（船体/帆/灯/旗/船首） | 2.2–2.4 | 1.0–1.6 拼缝/排线 | 1.5–2.2 灯金箍带/四芒刻线 |
| 拾取物/经验球 | 3.2 墨底盘 / 1.8 晶体 | — | 1.4–1.8 灯金环/弧/刻线 |
| 常规特效（vfx） | R_WAVE 2.4 / R_WALL 3.2 / R_FOAM 1.6 | 1.0–1.4 碎屑/气泡 | — |
| Boss 转场（bossshows） | 3.2–4.0 墨底断弧 | 1.4–2.2 内弧/刻线 | 2.2–2.8 灯金断弧 |
| 敌方预警 / 友方区域（P19-08） | **保持原值**：危险 `lw 2.2–2.6` 红虚线 + 斜纹；友方琥珀实线双环 + 刻线 | — | — |

背景与前景分离口径：
- 背景只使用 `ink/tide` 低饱和底（最多 `wave` ≤ 7% 面积），**灯金只留给拾取/目标/灯/UI 焦点**。
- 敌人一律带纸白切边 + 墨线，即使低画质也先读出剪影；拾取物一律墨底盘 + 灯金环 + 实线双弧，两者与背景的亮度/线型均不同。
- 海图铜印 α ≤ .075（低画质 ≤ .045），且压在水体结构层，不与预警/拾取争夺注意。

---

## 4. 五船三阶与 P20-06 资产接线

| `CONFIG.ships` id | 局内分支 | 三阶永久外观要点 | P20-06 资产文件（运行时副本） |
|---|---|---|---|
| `sail` | `sail` | s1 单面斜三角帆；s2 双横帆 + 索具；s3 加船头三角帆 + 舵 + 三排炮位；朱砂顶旗 + 灯金帆脚箍带 | `assets/p20/runtime/ships/ship_sail_s{1,2,3}.png` |
| `ram` | `ram` | 不张帆；s1 短撞角 + 铁甲；s2 加长撞角 + 倒刺；s3 更重铁首 + 两舷铁甲条/铆钉 | `ship_ram_s{1,2,3}.png` |
| `lantern` | `lantern` | s1 船尾大灯；s2 船头小灯；s3 两舷渔网 + 小帆；灯金四芒刻线替代圆形光晕 | `ship_lantern_s{1,2,3}.png` |
| `ship_icebreaker` | `icebreaker` | s1 短冰楔 + 单帆；s2 加长冰刃 + 纵向钢梁铜钉 + 双帆；s3 双冰刃 + 两舷冰排 + 三帆 | `ship_icebreaker_s{1,2,3}.png` |
| `ship_fisher` | `fisher` | s1 船尾渔火盆；s2 加两舷渔网架 + 双帆；s3 船头渔火盆 + 旗帜 + 渔火盆加高 | `ship_fisher_s{1,2,3}.png` |

接线方式：
- 常态：船尾甲板中央绘制 **P20-06 三阶船图铜印**（墨底圆牌 + 灯金边，随阶数换图）；
- 升阶瞬间：船顶亮出对应阶 92px 铭牌（`stageFlash` 淡出，纯表现）；
- 局内俯视轮廓按 P20-06 三阶特征与同一六色令牌重绘，保证俯视镜头下仍能一眼分辨 5 船 / 3 阶。

---

## 5. 敌人与 Boss：木刻线描 + P20-06 肖像

### 5.1 敌人

- **9 种精灵鱼**（`common / swift / armored / poison / puffer / eel / angler / herring / elite`）：`_woodcutFish()` 首次使用时把原精灵映射到 P20 六色（保留冷暖倾向：暖红→朱砂/灯金，黄褐→灯金/骨白，青蓝→潮青/骨白），叠加 45° 斜排线；绘制时加 2.4px 纸白切边剪影（硬边，非发光），暗海与低画质都能先读剪影。
- **3 种矢量鱼**（`rammer / siphon / herald`）与精英本体：改 P20 令牌 + 2.2–2.4px 墨线 + 木刻排线/甲片，保留原速度/蓄力/形状预警动作。
- **未改**：`_drawAffixTell`（精英词缀预警环）、鱼群 AI、刷新权重、碰撞/受击；木刻缓存只生成一次，之后仍是一张 `drawImage`。

### 5.2 五 Boss

- 5 张 P20-06 肖像/关键帧直接作为 Boss 主视觉（`boss_reef/ice/village/graveyard/trench_portrait.png`，300–344px，带呼吸/轻微摇摆），旧矢量剪影保留为图片未就绪时兜底；Boss 圆环柔光删除。
- `_drawTelegraph`（扇形/冲锋/火圈/火墙/舷炮/环击）、`_drawWalls`、`_drawVolley`、`_drawHazards`、`_drawOffscreenCue` **零改动**；`BIOME_BOSSES` 数值、`_beginTelegraph` 时长、阶段切换/狂潮逻辑零改动。
- 只把 Boss 入场/二阶段/击杀的舞台色与断弧样式统一到潮青/灯金（`bossshows.js`），镜头与规则信号字段原样保留。

---

## 6. 特效 / 进化 / 转场 / 拾取统一 & 去圆形发光

- **移除的圆形发光清单**：船周 `radialGlow`、Boss `radialGlow`/`bossHalo`、船灯/甲板灯/破冰渔船灯 `shipHalo`、武器 `weaponHalo`（雷/引信/灯塔/弩/弩矢）、炮弹 `cannonHalo`、水雷旧琥珀虚线圆、敌方弹体 `paintHalo`、鱼体柔光椭圆、拾取物三层圆光、经验球圆光、侦察圆环、拾取反馈圆环、拾取飞行底光/`shadowBlur`、宝箱底光/开箱圆环、木屋（含燃烧屋）/渔船/余烬/灯塔/残骸/珊瑚/浮标/热泉/雾墙灯圆形光晕、Boss 转场满圆环。
- **语义保留**：状态系统（燃烧/湿身/感电/冰霜/油污/碎裂）与 P19-08 关键状态徽章仍保留其状态语义色与形状，不改其判定与提示规则；本轮只统一通用特效材质、线宽与去圆形发光。
- **替代语言**：灯金四芒刻线（灯/拾取/目标）、墨线菱形（经验/拾取反馈/飞行）、木刻断弧 + 8 向刻线（Boss 转场）、实线双弧（拾取物）、实线双环 + 4 向菱形刻线（目标圈）。
- **进化演出**：`vfx.evolveBurst / evolveSignature / levelUp` 的材质色、环宽纳入统一规范；`ship._drawEvoForms` 仍走 `ART` 六色；未改触发时机/时长/演出遮挡规则。
- **Boss 转场**：`bossshows.js` 统一 `#4A9E93 / #D9A441`，断弧 + 刻线；入场/转场/击杀时间、镜头、`ruleSignal` 不改。
- **拾取反馈**：`_renderPickupFx / _renderPickupFly / _drawItemNodes` 全部改为墨金菱形/刻线，低画质同样可辨（见 `clarity/low-1280x720.png`）。
- **P19-08 保留证据**：`p19_08_overlap.py` 复跑：390×844 / 1280×800 / 960×540 均 `overlap=0 PASS`，JSON 见 `evidence/p19-08-overlap/`。

---

## 7. 截图索引

目录：`docs/handoff/P20-08/evidence/`。Before 在基线表现层（p19-rc1 + P20-06 资产、未接本卡绘制改动）采集；After 为本卡最终采集；同一脚本、同种子、同机 1280×720 Chrome 实拍，`pageerror/console/HTTP` 错误 0。

| 类别 | Before | After | 数量/组 |
|---|---|---|---:|
| 五海域（高画质） | `before/maps/{lagoon,strait,isles,abyss,vortex}.png` | `after/maps/{...}.png` | 5 |
| 五海域（低画质） | `before/maps-low/{...}.png` | `after/maps-low/{...}.png` | 5 |
| 五船 × 三阶 | `before/ships/{sail,ram,lantern,icebreaker,fisher}-s{1,2,3}.png` | `after/ships/{...}.png` | 15 |
| 全部敌人（带标注总表） | `before/enemies/all-enemies.png` | `after/enemies/all-enemies.png` | 1 |
| 全部敌人（12 种独立裁切） | `before/enemies/{common,swift,armored,poison,puffer,eel,angler,herring,elite,rammer,siphon,herald}.png` | `after/enemies/{...}.png` | 12 |
| 五 Boss | `before/bosses/{reef,ice,village,graveyard,trench}.png` | `after/bosses/{...}.png` | 5 |
| 预警 + 拾取（高/低画质） | `before/clarity/{high,low}-1280x720.png` | `after/clarity/{high,low}-1280x720.png` | 2 |
| 对照总图 | — | `compare_maps.png`、`compare_ships.png`、`compare_bosses.png`、`compare_enemies.png`、`compare_clarity_high.png`、`compare_clarity_low.png` | 6 |

每张截图内容：
- **地图**：该图签名地貌（珊瑚园/冰盖/渔村/残骸/裂谷）+ 1 个敌方危险圈 + 2 个拾取物 + 船；
- **船**：拉近 2.4× 的 5 船 × 3 阶，清除武器外挂，只看船体/帆/灯/旗/船首；
- **敌人**：12 种鱼 4×3 排布，带中英字标（含精英词缀环与三类 P18-B4 新敌）；
- **Boss**：5 个终局本体（P20-06 肖像为主视觉，旧剪影兜底）；
- **clarity**：同屏焚村火圈（红虚线+斜纹）+ 河豚危险区 + 玩家水雷友方区（琥珀实线双环+刻线）+ 5 个拾取物 + 拾取反馈，高/低画质各一张。

`before/capture-manifest.json` / `after/capture-manifest.json` 记录每张镜头与错误清单（均 `errors=0`）。12 种敌人独立裁切由 `tools/p20_08_capture.py` 从带标注总图按坐标自动切出。

---

## 8. 性能对比（同机同种子，960×540，vortex 重场景）

探针：`tools/p20_08_perf.py`（60 帧预热 + 60 帧 `update+render` 采样；满武器全进化 + BOSS + 风暴）。
基线：`/tmp/ocean-p19rc1`（`p19-rc1` @ `09c3b8a` worktree）用同一条命令跑；原始 JSON：`evidence/perf-baseline.json`、`evidence/perf-after.json`。
> 无头 Chrome SwiftShader 软件渲染，绝对 fps 很低，仅用于**同机相对比较**，不代表真机 GPU 帧率。

| 配置 | p19-rc1 | P20-08 | 相对 |
|---|---:|---:|---:|
| 960×540 高画质 fps | 3.14 | 3.13 | **99.7%** |
| 960×540 高画质 帧 avg / p95 (ms) | 318.07 / 342.2 | 319.77 / 342.1 | 时间 100.5% / 100.0% |
| 960×540 高画质 纹理估算 | 17.03 MB | 17.52 MB | +0.49 MB（+2.9%） |
| 960×540 高画质 JS 堆 | 12.0 MB | 12.0 MB | 100% |
| 960×540 低画质 fps | 6.88 | 6.99 | **101.6%** |
| 960×540 低画质 帧 avg / p95 (ms) | 145.36 / 160.8 | 143.03 / 149.3 | 时间 98.4% / 92.8% |
| 960×540 低画质 纹理估算 | 13.62 MB | 13.62 MB | 100% |
| 960×540 低画质 JS 堆 | 11.1 MB | 11.1 MB | 100% |

结论：帧率保持率 99.7%（高）/ 101.6%（低），均 ≥95%；内存纹理估算高画质 +2.9%、低画质 0%，JS 堆持平；P20-06 运行时图片按需加载，只在实际画到时占 1–3 张纹理。
（另：`p18_e5_probe.py` 也在 after 上跑过一轮 6 配置，但基线侧未跑完整对称探针，故验收表以上表同口径 lightweight 探针对为准。）

---

## 9. 验收门禁

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建 | `node tools/build-gate.mjs --skip-sim` | **BUILD GATE: PASS**（111 文件语法通过；模块图 111 文件 / 290 本地 import 缺失 0） | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **33 项，失败 0 项** | `evidence/check-text.txt` |
| 包体 | `node server/package-check.mjs` | **PASS：294 文件 · 3.89 MB（≤4.00 MB）** | `evidence/check-pack.txt` |
| P18 门禁 | `python3 tools/p18_gate.py --out .../p18-gate.json` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt`、`p18-gate.json` |
| 回归 | `python3 tools/regress/run.py` | **通过 650 项，失败 0 项** | `evidence/regress-full.txt` |
| 可读性重叠 | `python3 tools/p19_08_overlap.py --out-dir ...` | **OVERLAP CHECK: PASS**（390×844 / 1280×800 / 960×540 均 0） | `evidence/p19-08-overlap/*.json` |
| 截图 | `python3 tools/p20_08_capture.py` | 33 张/组 + 12 敌人裁切 + 6 对比图，错误 0 | `evidence/{before,after}/capture-manifest.json` |

---

## 10. 说明与局限

1. **P20-06 船图是侧视 3/4 插画**，不能直接当俯视船体贴图旋转使用；本卡采用「局内俯视按 P20-06 三阶特征重绘 + 同六色令牌 + 船尾铜印/升阶铭牌接入 P20-06 船图」的方式接线，保证局内可辨且不破坏方向/命中手感。
2. **Boss 肖像为主视觉**：5 张 P20-06 肖像本身已完成木刻线描；旧矢量 Boss 仅保留为图片未就绪兜底（fallback），不参与规则。
3. **敌人木刻为运行时一次性像素映射缓存**：首帧遇到某鱼种时生成一次，之后 1 次 `drawImage`；60 帧预热后性能与基线持平。
4. **真机 / 抖音 IDE 模拟器**：本环境无 `douyinide`/真机，`build-gate --skip-sim` 按 CI 口径；性能为同机 SwiftShader 相对数据，不冒充真机帧率。
5. **包体**：`assets/p20/src|export|preview|tools|first48h|manifest.json` 通过 `project.config.json` 排除出包；运行时子集 25 张索引 PNG 约 96KB；总包 3.89MB（较 p19-rc1 3.57MB 增加约 0.32MB，主因为运行时 P20 子集 + JS 绘制逻辑）。

---

## 11. git 推送与 `git ls-remote` 证明

- **远端推送：SUCCESS。** 分支 `deliver/P20-08` 已推送到 `https://github.com/Hangee-AI/ocean-roguelike.git`（使用临时 `GIT_ASKPASS`，Username→`x-access-token`，Password→token；本地 `credential.helper` 已清；token 未写入任何仓库文件/报告/提交）。
- 功能提交：`c740ac01b6a115ebc136bb2d8d3eef50d0ad0387`（`feat(P20-08): 局内五海域/五船/敌人/Boss 与特效木刻统一并去圆形发光`）。
- `git ls-remote` 实测输出（推送后、本报告 docs 提交前）：

```text
$ git ls-remote https://github.com/Hangee-AI/ocean-roguelike.git refs/heads/deliver/P20-08 refs/tags/p19-rc1
c740ac01b6a115ebc136bb2d8d3eef50d0ad0387	refs/heads/deliver/P20-08
0942d678ff04946731818a468ff6f3898d7c7d56	refs/tags/p19-rc1
```

- 本报告随后的 docs 提交在 `c740ac0` 之上（交付 HEAD 以 `git log -1 --oneline deliver/P20-08` 为准）；`docs/` 已在 `project.config.json` 中排除，不影响包体。
