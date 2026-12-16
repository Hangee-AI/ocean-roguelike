# P18-E2R 可读性收口 · 交付报告

- 任务：A7 主线收口（E2R）「敌方危险区 / Boss 40px 剪影 / Boss 地标让位 / 退役武器图鉴」
- 分支：`deliver/P18-E2R`，父提交 `deliver/P18-E2` @ `7464c63`（E3 `c82bfaf`）
- 合入顺序：**main → E4 → A1 → E3 → E2 → E2R**（本仓只交 bundle，不直推 main、不 force push）
- 边界：只改绘制与色板（`js/artstyle.js` + 渲染函数）与图鉴过滤；不改战斗数值、不改 Boss/鱼/武器预警时长、不改 UI 布局；包体 <4MB

---

## 1. 改了什么

### 1.1 敌方危险区独立视觉语言（红虚线 + 45°斜纹 + 呼吸）
- `js/artstyle.js`：
  - `WARN` 收紧为敌方专用：`danger #D24A3C` / `dangerDeep #5A1713` / `hatch #F2D8C4`，与玩家琥珀 `#E8B36A`、纸白、铜绿彻底分区。
  - 新增 `dangerBreath()`、`dangerPath()`、`dangerDisc()`：统一半透明深红底 + 裁剪在路径内的 45° 斜纹 + 墨底/红虚线双层描边 + 约 1.4s 呼吸；虚线随时间流动，提示读条。
- 应用于所有敌方/环境危险区：
  - `js/biomeBoss.js`：五 Boss 前摇（珊瑚扇形、冰鲸直线冲锋、焚村火圈、沉船三线舷炮、裂谷环形冲击）+ 焚村火场 + 裂谷落石；Boss 暴怒环/舷炮实线改警示红。
  - `js/fish.js`：河豚引信鼓胀、灯鮟鱇诱灯蓄力、墨区/沸水封锁区；敌方墨弹光晕改 `WARN.danger`。
  - `js/shark.js`：鲨鱼突进落点预警。
  - `js/mapbiome.js`：裂谷沟缘落石预警。
  - `js/mapstyle.js`：燃烧渔屋火舌/火光改深红 + 纸色焰芯（不再与玩家暖橙同色）。
- 玩家侧去红：`js/weapons.js` 水雷上膛引信灯由红改琥珀亮芯；范围线维持琥珀虚线；其他玩家区域维持琥珀/铜绿/纸白柔光。
- **效果**：玩家能造成伤害的区域 = 琥珀/纸白/铜绿柔光或虚线；会杀死你的区域 = 红虚线 + 斜纹 + 呼吸。色弱/灰度下靠斜纹和虚线仍可分。

### 1.2 五 Boss 40px 单色剪影（靠轮廓本身区分）
- `js/biomeBoss.js` `_drawBody` 按识别特征重塑（颜色/细节保留，剪影优先）：
  - 珊瑚礁母 reef = **鹿角冠**：3 根粗主枝 + 分叉高耸头顶，圆冠压低；余 3 条粗垂须。
  - 冰海巨鲸 ice = **大叉尾**：两片宽尾叶 + 深缺口，背脊冰棘减到 3 根大棘，避免 40px 变鱼骨团。
  - 焚村海妖 village = **火冠**：5 簇高耸火焰从兜帽顶升起 + 举爪双臂 + 窄高躯干/灰烬裙摆（替代原来的 11 簇放射毛边）。
  - 沉船缝合怪 graveyard = **桅杆**：高断桅 + 宽斜桁 + 大破帆 + 桅顶破旗，船壳略收窄让桅帆成为剪影主体。
  - 裂谷之喉 trench = **齿环**：12 枚大齿均匀咬合外环（齿尖 194/162），保留内外齿与深渊核。
- 证据矩阵见 `evidence/bosses_40px_gray_matrix.png`（E2 旧 alpha / E2R 新 alpha / 新灰度 / 新彩色四行），40px 纯单色下 5 个轮廓互不混淆；名称/type mark 仅作辅助。

### 1.3 Boss 与地标重叠：地标让位（高/低画质同路径）
- `js/game.js` `_renderLandmarks`：Boss 激活时，over 层地标（灯塔/渔屋/渔船）在 Boss 260px（+地标自身尺度）内按距离衰减为 0.58→0.18 半透明，让出 Boss 轮廓；低画质档走同一函数/同一分支（已在 `tier=low` 复测）。
- Boss `renderUnder` 仍在所有地标之后渲染，双重保证不被遮挡。

### 1.4 退役武器不再出现在图鉴
- `js/menu.js`：图鉴「武器」「进化」页不再生成 `RETIRED_WEAPON_ORDER` / `RETIRED_EVOLUTIONS` 旧船坞行；`archive.js` 白名单与 `codexdata.js` 旧档数据保留（旧档不报错、不污染进度）。
- 核对：Harpoon / Thunderhead / Seagull / VortexAnchor 等 4 个退役武器类只保留配色/渲染代码，不进局、不出现在图鉴；见 `evidence/codex_weapons_no_retired.png`（注入旧档含退役记录后，武器页仍只有 12 个在役条目，无「找不到的武器」）。

---

## 2. 关键证据图

| 文件 | 内容 |
|---|---|
| `evidence/colorblind_danger_compare.png` | E2 旧 vs E2R 新同场景；正常 / 红色盲 / 绿色盲 / 蓝黄色盲 / 全色盲灰度 5 行对比（Boss 火圈 + 火场 + 河豚 + 玩家诱灯/灯塔/水雷） |
| `evidence/bosses_40px_gray_matrix.png` | 5 Boss 40px 单色/灰度剪影矩阵（旧/新/灰度/彩色）与识别特征（冠/鲸尾/火冠/桅杆/齿环） |
| `evidence/boss_telegraphs_5biomes.png` | 五海域 Boss 前摇统一危险区（扇形/直线/火圈/三射线/环+落石） |
| `evidence/boss_landmark_yield.png` | Boss 与渔屋重叠：E2 旧全不透明 vs E2R 新半透明让位（高画质 + 低画质） |
| `evidence/fish_hazard_zones.png` | 河豚引信 + 灯鮟鱇蓄力危险圈（实机尺寸） |
| `evidence/pass2_telegraphs.png` | pass-2 五海域实跑抓到的 Boss 前摇帧 |
| `evidence/codex_weapons_no_retired.png` | 旧档含退役武器时图鉴武器页（12 条在役，无退役行） |
| `evidence/viewport_320.png` / `390` / `1280` | 三视口探针截图 |
| `evidence/probe.json` | 三视口 console/pageerror/HTTP = 0/0/0，pass=true |
| `evidence/pass2_summary.json` | 5 海域 god 模式完整实跑到 178s（含前摇帧/状态） |
| `evidence/pass2_death_summary.json` | 5 海域不带无敌实跑：沉船时间与真实受击来源 |

---

## 3. 门禁结果

| 门禁 | 命令 | 结果 |
|---|---|---|
| 构建 | `node tools/build-gate.mjs --skip-sim` | **BUILD GATE: PASS**（语法解析 106 文件通过；模块图 106 文件 / 257 条本地 import，缺失 0） |
| 文案数值 | `node tools/check_text_values.mjs` | **33 项 / 失败 0** |
| 回归 | `python tools/regress/run.py` | **381 项通过 / 0 失败**（日志：通过 381 项，失败 0 项） |
| 包体 | `node server/package-check.mjs` | **PACK CHECK: PASS**（259 文件 · 3.08 MB；上限 4.00 MB） |
| 探针 | `python3 docs/handoff/P18-E2R/tools/probe_p18e2r.py` | **console 0 / pageerror 0 / HTTP 0**（320/390/1280 三视口） |
| 实跑 | `python3 docs/handoff/P18-E2R/tools/pass2_run.py` | 5/5 跑满 178s 到 Boss 阶段；console/pageerror/HTTP = **0/0/0** |

---

## 4. pass-2：5 局实跑与「我刚才为什么会死 / 红圈是谁的」

### 4.1 五海域完整局（god 模式，固定验收种子，跑满 178s）
- 种子：lagoon=scan0 / strait=scan29 / isles=scan2 / abyss=scan1 / vortex=scan11；均抓到真实 Boss 前摇帧（t≈166.8–167s）。
- 结果：5/5 正常推进（lagoon/strait/isles/abyss/vortex 均到 Boss 阶段），console/pageerror/HTTP = 0/0/0；对应帧见 `evidence/pass2_telegraphs.png` 与共享 `screenshots/pass2_*`。

### 4.2 五海域无无敌实跑（回答「我刚才为什么会死」）
- 记录真实受击来源（`evidence/pass2_death_summary.json`）：
  - 珊瑚礁湖 lagoon：152.1s 沉船，最近受击来源 **puffer**（河豚自爆）。
  - 冰裂海峡 strait：撑满 178s，残血 44，最近受击来源 **storm**（风暴边界）。
  - 渔村浅滩 isles：101.9s 沉船，来源 **fish / puffer**（河豚自爆）。
  - 沉船墓场 abyss：84.7s 沉船，来源 **fish / common**（鱼群撞沉）。
  - 深渊裂谷 vortex：101.9s 沉船，来源 **corrosion**（深海腐蚀）。
- 结论：实际最常杀死自动玩家的是**河豚自爆**。本轮已把河豚鼓胀范围做成红虚线 + 斜纹 + 呼吸危险圈（见 `fish_hazard_zones.png`），与玩家水雷琥珀虚线、诱灯/灯塔暖光彻底分开。

### 4.3 专门盯「这个红圈是我的还是它的」后改掉的地方
1. 旧版玩家水雷上膛引信仍用危险红（`WARN.danger`），混战时会和敌方红圈混读 → 改琥珀亮芯 `ART.amberLight`，范围线保持琥珀虚线。
2. 焚村海妖前摇火圈/火场原是暖橙半透明圆，与玩家诱灯/灯塔/水雷暖橙同域 → 统一改为红虚线 + 45°斜纹 + 呼吸；燃烧渔屋火舌同步改深红/纸芯。
3. 河豚引信、灯鮟鱇诱灯蓄力、墨区/沸水/落石/鲨鱼落点/五 Boss 前摇各自零散用色 → 全部收敛到同一套 `dangerPath/dangerDisc` 语言，色弱/灰度不靠色相也能读。
4. 五 Boss 40px 剪影旧版 reef/trench/village 都像圆团/星芒 → 重做成鹿角冠/大叉尾/火冠举爪/高桅残帆/大齿环，纯轮廓可辨。
5. 渔村/墓场 Boss 与渔屋重叠时地标仍显眼干扰剪影 → Boss 260px 内地标半透明让位，高/低画质同路径生效。
6. 图鉴旧档注入退役武器后会出现玩家永远找不到的「鱼叉炮台/雷暴云/海鸥群/漩涡锚」→ 图鉴不再生成退役武器/退役进化行。

---

## 5. 复跑命令

```bash
# 门禁
node tools/build-gate.mjs --skip-sim
node tools/check_text_values.mjs
python tools/regress/run.py
node server/package-check.mjs

# 三视口探针（console/pageerror/HTTP=0 + 截图）
python3 docs/handoff/P18-E2R/tools/probe_p18e2r.py

# 证据图（旧 E2 工作树需在 /tmp/ocean_e2 或传参指定）
python3 docs/handoff/P18-E2R/tools/boss_matrix.py /tmp/ocean_e2 . docs/handoff/P18-E2R/evidence
python3 docs/handoff/P18-E2R/tools/colorblind_compare.py /tmp/ocean_e2 . docs/handoff/P18-E2R/evidence
python3 docs/handoff/P18-E2R/tools/landmark_yield.py /tmp/ocean_e2 . docs/handoff/P18-E2R/evidence

# pass-2
python3 docs/handoff/P18-E2R/tools/pass2_run.py /tmp/pass2_e2r
python3 docs/handoff/P18-E2R/tools/pass2_death_run.py /tmp/pass2_death_e2r
```

---

## 6. 交付件（shared `P18-E2R/`）

- `deliver-P18-E2R.bundle`（分支 `deliver/P18-E2R`）
- `REPORT_P18-E2R.md`（本文件）
- `SHA256SUM.txt`（bundle 与 REPORT 的 sha256）
- `evidence/`（色盲模拟对比、40px 灰度剪影矩阵、Boss 让位、五海域前摇、鱼危险区、图鉴、探针 JSON、三视口）
- `screenshots/`（pass-2 关键帧）
