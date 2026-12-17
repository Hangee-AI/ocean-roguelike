# P19-13 实机镜头表（SHOTLIST）

> 基线：tag `p19-rc1` / commit `09c3b8a064b4f3e204c671486f20b73e405184aa`
> 交付分支：`deliver/P19-13`
> 成片：
> - 30s 竖屏 `deliver/P19-13/p19-13-30s-vertical-1080x1920.mp4`（1080×1920 / 30fps / H.264 High / AAC，30.0s）
> - 60s 横屏 `deliver/P19-13/p19-13-60s-horizontal-1920x1080.mp4`（1920×1080 / 30fps / H.264 High / AAC，60.0s）
> Demo：`deliver/P19-13/ocean-roguelike-p19-rc1.html`（单文件离线，打开即主菜单）
> 采集工具：`docs/handoff/P19-13/tools/capture_film.py`、`make_bgm.py`、`compose_video.py`、`verify_demo.py`
> 逐镜机读元数据：`docs/handoff/P19-13/evidence/clips-v30.json`、`clips-h60.json`

---

## 0. 采集口径与统一约定

- **每一帧都来自 rc1 实机页面**：全部由 `deliver/P19-13/ocean-roguelike-p19-rc1.html` 在 Chromium 中实际执行 `window.__game.update(1/30)` + `render()` 后取出 1080×1920 / 1920×1080 原生帧；未用旧版截图、概念图或静态贴图替代无法拍摄的镜头。
- **采集环境**：Chromium headless（`--no-sandbox --use-angle=gl --disable-dev-shm-usage`）。本机无 GPU，WebGL 海面由游戏内置的 2D 海面回退路径渲染（`_seaFallback=true`），HUD、鱼群、奇观、Boss、预警、结算等均为同一份 rc1 运行时；正式投放前可按需真机复拍（见 §5 待补清单）。页面内另设 `_fallbackNoted=true` 避免弹出设备提示条。
- **视口**：
  - 竖屏：CSS 432×768 @ DPR 2.5 → 画布 1080×1920（9:16）
  - 横屏：CSS 1280×720 @ DPR 1.5 → 画布 1920×1080（16:9）
- **去调试字样**：构建包内预览页自带的 `<div id="hud">preview · 拖动=摇杆</div>` 在对外 Demo 构建时就已移除；采集时另用页面 CSS 隐藏 `#hud`，成片无 `preview`/`beta` 字样。未修改 `js/**`、`assets/**`、`project.config.json`。
- **共同置景（只调用 rc1 真实对象/方法，不改游戏源码）**：
  - `mode='solo'`、`ship='sail'`；`_noviceArmed=false`（6 种异象均可能抽到）；`_introSeen` 含五海图（跳过海图入场）；关闭 onboarding 提示。
  - 清掉本局普通拾取点（`itemNodes.taken=true`）与初始道具 `items=[]`，避免取景时误捡道具遮挡 HUD；异象自有生成物（金箱、高亮宝箱/灯塔、精英、鱼汛群）不受影响。
  - 取景用配装：通过真实武器 `setLevel` 接口给到展示用等级（如 `broadside 3 / sail 2 / lightning 2 / ...`；进化为 `broadside 5 / sail 3`；Boss 为 `boss` 套）。船体 `setStage(2,{silent:true})`。
  - 逐帧保持 `ship.hp=maxHp`（不设 `invincible`，避免出现「护免」状态字样）；自动拒绝契约弹窗（避免模态遮挡）；本局契约选择不计入镜头。
  - 画面外时间推进：只在 `g.update(1/30)` 上推进到目标实机时间点；取景平移用 `ship.x/y` + `camera` 定位，并在这一帧之后继续调用真实 `update` 驱动动画/攻击。
  - 自动试玩脚本（仅 `evac`/`result` 使用）：沿用 P19-11 `verify_clean_run_v4.py` 的转向与选卡逻辑，确定性种子 `p19firstrun5`；**不是真人连续试玩**，也不冒充真人连续画面。
- **BGM**：`docs/handoff/P19-13/tools/make_bgm.py` 在临时副本中把预览 shim 的 `tt.createWebAudioContext` 接到标准 `AudioContext`，用包内 `js/audio.js` 的合成器按成片时间线实时录制（各段切换 `menu / game / boss / result` 主题与密度/风暴/boss 参数），再经 ffmpeg `loudnorm` 响度归一。**未使用任何外部曲/版权音乐**。
- **字幕**：底部安全区（1080×1920 默认 y=1508；横屏 1920×1080 默认 y=846），避开底部 15% 平台遮挡区；Boss 血条与主菜单/结算按镜头单独上移避免遮挡关键 UI；片尾落版由本片珊瑚实机帧虚化压暗后叠字生成，适龄文案与 `docs/release/适龄提示.md` 一致：`适龄提示：本游戏适龄级别为 12+`。

---

## 1. 分镜「13 镜可拍」覆盖对照

P19-STORE 27 镜中标注「实机可拍」的 13 镜均已覆盖：

| 分镜镜号 | 本片对应 clip | 30s 竖屏位置 | 60s 横屏位置 |
|---|---|---|---|
| 15-A2 异象三连（逆潮/雷暴/血月） | `reverse` / `thunder` / `blood` | 3.0–6.0s | 3.5–7.8s |
| 15-A3 五海奇观主体（珊瑚/冰峡/鬼舰） | `coral` / `ice` / `grave` | 0.0–3.0s / 7.8–9.4s | 0.0–3.5s / 11.7–14.7s |
| 15-A4 Boss 二阶段转场面板 | `bossPhase` | 16.0–17.4s | 28.7–31.7s |
| 15-A5 二阶段新招前摇（虚线+斜纹） | `bossTele` | 17.4–18.9s | 31.7–36.2s |
| 30-A3 异象快切 A（逆潮→雷暴） | `reverse` / `thunder` | 3.0–5.4s | 3.5–6.5s |
| 30-A4 异象快切 B（血月/鱼汛/沉雾/金潮） | `blood` / `fishrun` / `fog` / `gold` | 5.4–7.8s | 6.5–11.7s |
| 30-A5 五海奇观三连 | `coral` / `ice` / `grave` | 0.0–3.0s / 7.8–9.4s | 0.0–3.5s / 11.7–14.7s |
| 30-A8 二阶段新招前摇可读性 | `bossTele` | 17.4–18.9s | 31.7–36.2s |
| 30-A10 船坞 5 船 × 5 级矩阵 | `shipyard` | 24.5–26.5s | 49.2–53.7s |
| 60-A4 六种潮汐异象轮播 | `reverse`→`thunder`→`blood`→`fishrun`→`fog`→`gold` | — | 3.5–11.7s |
| 60-A5 五海奇观轮播 | `coral` / `ice` / `grave` / `trench` / `village` | 含前三 | 0.0–3.5s / 11.7–17.7s |
| 60-A9 二阶段新招前摇 + 安全缝 | `bossTele` | — | 31.7–36.2s |
| 60-A12 船坞矩阵 | `shipyard` | — | 49.2–53.7s |

> 另外把 P19-STORE 标为「待录」但在 rc1 已可实拍/实调的镜头一并补进成片：首屏入口卡、图鉴「新潮」、升级双选面板、进化横幅、Boss 入场、撤离倒计时、撤离成功结算页。

---

## 2. 30 秒竖屏镜头表（0.0–30.0s，900 帧）

| # | 成片时间 | clip | 实机画面时间 | 地图 / 模式 / 种子 | 异常与状态 | 字幕 | 复现步骤（取景要点） |
|---|---|---|---|---|---|---|---|
| 1 | 0.0–3.0s | `coral` | 0:42.67 | 珊瑚礁湖 `reef` / solo / `p19seed0` | `fishRun`；奇观 `万珊瑚开` active | 开船出海 · 万珊瑚花潮绽放 | 真实 `update` 推进至奇观预警→active；船移到锚点旁（anchor+20,+12），摇杆绕锚点航行，船周放 9 条真实鱼持续开火；开局即奇观+开船清鱼，满足前 3 秒强钩子，无 logo 开场。 |
| 2 | 3.0–4.2s | `reverse` | 0:00.43 | 冰峡 `ice` / solo / `p19r5` | `reverseTide` 逆潮（开局 0–5s 卡片） | 每局固定抽 1 种潮汐异象 | 种子固定抽到逆潮；开局 0.43s 把船置于海图中心，绕圈航行，录流线箭头与异象规则卡。 |
| 3 | 4.2–5.4s | `thunder` | 0:03.07 | 珊瑚礁湖 `reef` / solo / `p19r1` | `thunderstorm` 雷暴预警→落雷 | 每局固定抽 1 种潮汐异象 | 等 `zones[0]` 出现并推进到预警读条 `z.t=0.85`；船停在雷圈外（z.x-105,z.y+55），把鱼引到圈内，录预警圈转落雷。 |
| 4 | 5.4–6.0s | `blood` | 0:00.57 | 墓场海 `graveyard` / solo / `p19r2` | `bloodMoon` 血月 + 精英红环 | 逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮 | 种子抽到血月；在船旁用真实 `fishSchool._makeKind(...,'elite',2)` 生成一只带壳精英，录红月天空+红环+「硬壳」标签。 |
| 5 | 6.0–6.6s | `fishrun` | 0:07.10 | 珊瑚礁湖 `reef` / solo / `p19r0` | `fishRun` 鱼汛 | 同上 | 推进到鱼汛 `shoal.size>=7` 群刷新（约 7s），把船放到鲱鱼群侧前方 145px，镜头取船与鱼群中点，录群鱼压来。 |
| 6 | 6.6–7.2s | `fog` | 0:00.50 | 珊瑚礁湖 `reef` / solo / `p19r3` | `driftFog` 沉雾 | 同上 | 种子抽到沉雾；把船移到 `map.chest` 旁，录沉雾叠层与宝箱/灯塔高亮描边。 |
| 7 | 7.2–7.8s | `gold` | 0:14.10 | 珊瑚礁湖 `reef` / solo / `p19r16` | `goldTide` 金潮 | 同上 | 推进到金潮首个 `goldChests[0]` 生成（约 14s）；船靠近金箱，确保 `goldFish` 已刷出并置于箱旁，录金箱光柱+金环+金鱼。 |
| 8 | 7.8–8.6s | `ice` | 0:44.03 | 冰峡 `ice` / solo / `p19seed35` | 奇观 `冰峡崩雪` active | 五海奇观 · 每局 40 秒固定触发 | 推进到 0:40 奇观预警→active；船在锚点旁绕行，等 `iceZones` 落冰闪白（struck+flash）时取主体。 |
| 9 | 8.6–9.4s | `grave` | 0:44.23 | 墓场海 `graveyard` / solo / `p19seed4` | 奇观 `沉船鸣炮` active | 五海奇观 · 每局 40 秒固定触发 | 推进到奇观 active；等 `lanes` 齐射闪白（fired+flash）时取主体，船与锚点同框。 |
| 10 | 9.4–10.2s | `trench` | 0:44.03 | 裂隙海 `trench` / solo / `p19seed16` | 奇观 `裂谷喷涌` active | 五海奇观 · 每局 40 秒固定触发 | 推进到奇观 active；等 `geysers` 至少 2 处喷发闪白（erupted+flash）时取主体。 |
| 11 | 10.2–11.2s | `combat` | 0:00.27 | 珊瑚礁湖 `reef` / solo / `p19seed0` | `fishRun`；正常配装 | 清鱼升级 · 升级双选 | 开局 0.27s 正常配装（broadside3/sail2/lightning2/mine2/dolphin2/whirlpool2/lantern2 等），船周放真实鱼，绕圈 1s 取清鱼/炮火/连杀。 |
| 12 | 11.2–12.7s | `levelup` | 1:08.50 | 珊瑚礁湖 `reef` / solo / `p19firstrun5` | 自然升级面板「潮流闸口」双选 0/2 | 升级双选 · 三张里选两张 | 从开局自动选掉开局补给，按自动转向打到下一次自然升级面板出现（本脚本落在 1:08.50）；面板入场动画推进 0.7s 后停住不选卡。面板标题/三张卡（鲸歌/拖网/风帆）为真实内容。 |
| 13 | 12.7–14.2s | `evolve` | 1:04.63 | 珊瑚礁湖 `reef` / solo / `p19firstrun5` | 首次进化「连环炮阵」 | 约 65 秒首进化 · 连环炮阵 | 置展示配装 broadside 5 / sail 3，`director.time=64.5`，船置海图中心；调用真实 `g._evolve(p,'broadside')` 触发进化横幅，连录 1.5s，含横幅+新舷炮开火。 |
| 14 | 14.2–16.0s | `bossEntrance` | 2:20.03 | 珊瑚礁湖 `reef` / solo / `p19seed0` | BOSS 入场 `entrance`（dur=2s） | 2:20 Boss 上涌 | 清掉普通鱼/鲨/事件干扰；`director.time=139.6` 等 Boss 于 2:20 自然上涌；从 `hud.bossIntro.t=0.03` 录 1.8s，WARNING/「环礁的活体」/珊瑚礁母标题完整可读。 |
| 15 | 16.0–17.4s | `bossPhase` | 2:20.07 | 珊瑚礁湖 `reef` / solo / `p19seed0` | 二阶段 `phase`（dur=0.75s，规则字完整） | 二阶段不是只加血 · 换招式池 | 将 Boss 血量设为 `maxHp*enrageAt*0.985`（97.4/240），由真实 `_enrage` 触发二阶段；从 phase 信息层 t=0.03 录 1.4s，规则「二阶段 · 招式池切换：解锁【三向礁刺】 · 三向扇区留两道缝，别贴着礁母绕圈」可读。 |
| 16 | 17.4–18.9s | `bossTele` | 2:21.83 | 珊瑚礁湖 `reef` / solo / `p19seed0` | 狂潮相位·新招【三向礁刺】前摇 | 红虚线斜纹是危险区 · 琥珀是你的船 | 二阶段后等首个 `attack==='triple'` 且 `state='telegraph'`；前摇前段船在 tracking 位置让扇区跟随，读条剩 40% 锁定后把船移到扇区缝（`aim+60°`，半径 150），录虚线+45°斜纹+船在安全缝；Boss 血量下限 18% 防提前击杀。 |
| 17 | 18.9–20.3s | `evac` | 2:50.49 | 珊瑚礁湖 `reef` / solo / `p19firstrun5` | 撤离倒计时（2:50） | 2:50 撤离倒计时 · 撑到 3:00 | 确定性自动试玩脚本跑到 `evacuating && time>=170.35`；保留「撤离 10」横幅与顶部倒计时，继续摇杆移动/真实战斗 1.4s（此时击杀约 820、Lv9）。 |
| 18 | 20.3–22.0s | `result` | 3:00.02 | 珊瑚礁湖 `reef` / solo / `p19firstrun5` | 撤离成功结算 | 3:00 撤离结算 · 活着回港才算赢 | 同一自动试玩局推进到 3:00 结算（分数 11263、S、击杀 754、Lv10、180s）；推进结算入场动画 0.9s。为画面整洁隐藏自动试玩拒绝契约的摘要卡（`stats.nextStep=null`），保留主结算信息。 |
| 19 | 22.0–23.2s | `menu` | 主菜单 | 主菜单 | 首屏双入口卡 `boss_rush` / `daily_tide` | 首屏双入口 · 海王试炼 / 每日潮汐 | 结算后回主菜单，保留本局写入的档案；录 1.2s 首屏，两张入口卡与「新」标记完整入镜。 |
| 20 | 23.2–24.5s | `codex` | 图鉴 | 主菜单→图鉴 | 「新潮」页签 tab=9（23 行） | 图鉴「新潮」 · 新内容一页看完 | `menu.showCodex=true; codexTab=9`，刷新档案；录「新潮」页签首屏（本版新增 21 项/23 行可预览）。 |
| 21 | 24.5–26.5s | `shipyard` | 船坞 | 主菜单→船坞 | 熟练度 5 船 × 5 级矩阵 | 5 船 × 5 级 · 下一级给什么写清楚 | `menu.showShipyard=true`；录船坞矩阵与改造列表（`下一级/还需` 文案在列表与船熟练度区可读）。 |
| 22 | 26.5–30.0s | `endcard` | 落版 | — | 珊瑚实机帧虚化压暗 + 落版字 | — | 由 `coral/f0040.jpg` 模糊压暗生成 1080×1920 落版：标题「怒潮孤帆」、副标「三分钟一潮 · 活着回港才算赢」、适龄文案「适龄提示：本游戏适龄级别为 12+」；10 帧淡入、12 帧淡出。 |

---

## 3. 60 秒横屏镜头表（0.0–60.0s，1800 帧）

横屏按 16:9 重新在 rc1 实机 1920×1080 采集（不是竖版裁切），置景方式同上；字幕位置按 1920×1080 安全区重排。

| 成片时间 | clip | 实机画面时间 | 种子 / 场景 | 字幕 | 说明 |
|---|---|---|---|---|---|
| 0.0–3.5s | `coral` | 0:42.67 | lagoon / `p19seed0` | 开船出海 · 万珊瑚花潮绽放 | 同 30s 镜 1，横屏 3.5s 强钩子 |
| 3.5–5.0s | `reverse` | 0:00.43 | strait / `p19r5` | 每局固定抽 1 种潮汐异象 | 逆潮 |
| 5.0–6.5s | `thunder` | 0:03.07 | lagoon / `p19r1` | 每局固定抽 1 种潮汐异象 | 雷暴预警→落雷 |
| 6.5–7.8s | `blood` | 0:00.57 | abyss / `p19r2` | 逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮 | 血月精英红环 |
| 7.8–9.1s | `fishrun` | 0:07.10 | lagoon / `p19r0` | 同上 | 鱼汛鲱鱼群 |
| 9.1–10.4s | `fog` | 0:00.50 | lagoon / `p19r3` | 同上 | 沉雾宝箱/灯塔高亮 |
| 10.4–11.7s | `gold` | 0:14.10 | lagoon / `p19r16` | 同上 | 金潮金箱光柱 |
| 11.7–13.2s | `ice` | 0:44.03 | strait / `p19seed35` | 五海奇观 · 每局 40 秒固定触发 | 冰峡崩雪 |
| 13.2–14.7s | `grave` | 0:44.23 | abyss / `p19seed4` | 同上 | 沉船鸣炮 |
| 14.7–16.2s | `trench` | 0:44.03 | vortex / `p19seed16` | 同上 | 裂谷喷涌 |
| 16.2–17.7s | `village` | 0:43.60 | isles / `p19seed3` | 同上 | 渔村灯潮 |
| 17.7–19.7s | `combat` | 0:00.27 | lagoon / `p19seed0` | 清鱼升级 · 升级双选 | 开局清鱼 |
| 19.7–22.7s | `levelup` | 1:09.17 | lagoon / `p19firstrun5` | 升级双选 · 三张里选两张 | 自然升级面板 |
| 22.7–25.7s | `evolve` | 1:04.63 | lagoon / `p19firstrun5` | 约 65 秒首进化 · 连环炮阵 | 真实 `_evolve` 横幅 |
| 25.7–28.7s | `bossEntrance` | 2:20.03 | lagoon / `p19seed0` | 2:20 Boss 上涌 | 入场标题卡 2s 全程 |
| 28.7–31.7s | `bossPhase` | 2:20.07 | lagoon / `p19seed0` | 二阶段不是只加血 · 换招式池 | 二阶段转场 + 规则字 |
| 31.7–36.2s | `bossTele` | 2:21.83 | lagoon / `p19seed0` | 红虚线斜纹是危险区 · 琥珀是你的船 | 4.5s：跟踪→锁缝→落招→力竭/下一轮 |
| 36.2–39.2s | `evac` | 2:50.52 | lagoon / `p19firstrun5` | 2:50 撤离倒计时 · 撑到 3:00 | 自动试玩撤离段 |
| 39.2–42.7s | `result` | 3:00.02 | lagoon / `p19firstrun5` | 3:00 撤离结算 · 活着回港才算赢 | 结算页（分数 11151、S、击杀 754） |
| 42.7–45.7s | `menu` | 主菜单 | 首屏 | 首屏双入口 · 海王试炼 / 每日潮汐 | 横屏首屏 |
| 45.7–49.2s | `codex` | 图鉴 | 新潮 | 图鉴「新潮」 · 新内容一页看完 | 横屏「新潮」页 |
| 49.2–53.7s | `shipyard` | 船坞 | 5×5 | 5 船 × 5 级 · 下一级给什么写清楚 | 横屏船坞矩阵 |
| 53.7–60.0s | `endcard` | 落版 | — | — | 189 帧落版（带淡入淡出） |

---

## 4. 复现命令

```bash
cd /workspace/ocean-roguelike

# 1) 用 rc1 构建单文件 Demo（与可玩包同一构建脚本）
ESBUILD=/home/trae/.npm/_npx/5609b1416d188913/node_modules/@esbuild/linux-x64/bin/esbuild \
node docs/handoff/P19-01/tools/build-playable.mjs --out-dir /tmp/p19-13/pkg \
  --version 09c3b8a064b4f3e204c671486f20b73e405184aa --label "P19-13 rc1" --from "p19-rc1"
# 对外 Demo 构建后处理：改标题、移除预览页 #hud 调试 div（不碰 js/**、assets/**）

# 2) 采集成片原始实机帧
python3 docs/handoff/P19-13/tools/capture_film.py --preset vertical30   --out /tmp/p19-13/frames_v30
python3 docs/handoff/P19-13/tools/capture_film.py --preset horizontal60 --out /tmp/p19-13/frames_h60

# 3) 用包内合成器录 BGM（每版约 30s / 60s 实时）
python3 docs/handoff/P19-13/tools/make_bgm.py --preset vertical30   --out /tmp/p19-13/p19-13-bgm-30s.webm
python3 docs/handoff/P19-13/tools/make_bgm.py --preset horizontal60 --out /tmp/p19-13/p19-13-bgm-60s.webm

# 4) 烧字幕/落版并编码 H.264
python3 docs/handoff/P19-13/tools/compose_video.py --preset vertical30 \
  --frames /tmp/p19-13/frames_v30 --bgm /tmp/p19-13/p19-13-bgm-30s.webm \
  --out deliver/P19-13/p19-13-30s-vertical-1080x1920.mp4
python3 docs/handoff/P19-13/tools/compose_video.py --preset horizontal60 \
  --frames /tmp/p19-13/frames_h60 --bgm /tmp/p19-13/p19-13-bgm-60s.webm \
  --out deliver/P19-13/p19-13-60s-horizontal-1920x1080.mp4

# 5) Demo 离线/冷启/可操作验证
python3 docs/handoff/P19-13/tools/verify_demo.py --runs 5 \
  --out docs/handoff/P19-13/evidence/demo-verify.json
```

- 维度速查：`coral/thunder/combat/levelup/evolve/boss*/evac/result` = 珊瑚礁湖 `lagoon`(reef)；`reverse/ice` = 冰峡 `strait`(ice)；`blood/grave` = 墓场海 `abyss`(graveyard)；`trench` = 裂隙 `vortex`(trench)；`village` = 渔村 `isles`(village)。
- 异象种子：`p19r5`=逆潮、`p19r1`=雷暴、`p19r2`=血月、`p19r0`=鱼汛、`p19r3`=沉雾、`p19r16`=金潮；`p19seed0/35/4/16/3` 为 P19-05/P19-06 同源奇观取景种子（同时各自带一种异象）。

---

## 5. 未能拍到 / 需要真机或美术补的镜头清单

本次 30s / 60s 成片未使用旧版画面、静态概念图或外部素材替代；以下镜头未进成片或只拍了静态，需后续补录/补资源：

| 项 | 对应分镜/需求 | 现状 | 需要什么 |
|---|---|---|---|
| 1 | 30-A1 / 60-A1 / 60-A2：点击「海王试炼」「每日潮汐」入口卡进入模式、解锁/进度反馈、每日种子提示 | 只拍了主菜单首屏入口卡静态（已解锁态），未拍点击与进模式 | 补录真实点击进模式的首屏交互与模式内画面；未解锁态可用新档录条件提示 |
| 2 | 30-A2 / 60-A3：图鉴「新潮」下滑翻页/点击条目 | 只拍了「新潮」页首屏静态 | 真机/触屏补录滑动 1–2 屏与条目点击反馈 |
| 3 | 60-A6 / 60-A7：开局→约 22 秒首升级→约 65 秒首进化「同一局连续、不加速、真实时间码」 | 升级面板与进化为真实面板/真实 `_evolve`，但取自脚本化置景（自然面板落点 1:08.5 / 示教时间 1:04.6） | 如需分镜要求的连续时间码，按单人普通局从开局连续录到首次升级与首次进化（不剪辑） |
| 4 | 30-A10 / 60-A12：船坞升级回执 toast「下一级 Lv… 还需… 遗物」 | 只拍了 5×5 矩阵与列表静态 | 用带遗物的真实存档在船坞点击升级，补录回执/提示 |
| 5 | 60-A10：设置页「色弱模式」开关与同机位战斗对比 | 未拍摄 | 真机设置页开关 1s + 同机位正常/色弱对比（灰阶可在剪辑阶段叠加，不伪造游戏内滤镜） |
| 6 | 60-A11 前半：Boss 击杀高潮卡/舞台收束 | 只拍了撤离倒计时与结算 | 真实击杀 Boss 的一局补录 `bossKillCue`/击杀演出，再切撤离与结算 |
| 7 | 真机复拍（全片） | 本次为 Chromium headless 1080×1920 / 1920×1080 实机采集，无 GPU，走游戏内置 2D 海面回退 | 正式投放前建议在抖音真机（WebGL 海面、触控、真机性能档）按同种子/同步骤复拍；玩法元素与 HUD 一致 |
| 8 | 官方 12+ 适龄标识原图 | `docs/release/适龄提示.md` 要求使用官方标识、不得自绘；本片片尾仅使用规范文案「适龄提示：本游戏适龄级别为 12+」，未自绘徽章 | 美术/运营从开放平台下载官方 12+ 标识原图，用于后续物料与启动页 |
| 9 | 真人配音/口播 | 本片为字幕 + 包内合成 BGM，无口播 | 如需口播，另录配音并按平台要求复核文案 |

---

## 6. 自检

- [x] **前 3 秒强钩子**：0.0–3.0s 为「开船出海 + 万珊瑚开奇观」实机画面，无开场 logo。
- [x] **每镜来自 rc1 实机**：所有 gameplay 帧由 `p19-rc1` 09c3b8a 构建的 `ocean-roguelike-p19-rc1.html` 实际 `update/render` 采集；无旧版画面、无静态图顶替；落版仅用本片实机帧压暗叠字。
- [x] **玩法元素可在 rc1 复现**：异象（6 种，种子见 §4）、五海奇观（5 图）、双选升级、`_evolve` 进化、Boss 入场/二阶段转场/三向礁刺斜纹预警、2:50 撤离与 3:00 结算、主菜单入口卡、图鉴新潮、船坞 5×5 —— 全部在 rc1 Demo 中可复现，逐镜证据见 `evidence/clips-v30.json` / `clips-h60.json`。
- [x] **无 beta/preview 水印**：Demo 已移除预览 `#hud` div；采集时另隐藏 `#hud`；成片无 `preview`/`beta` 字样。
- [x] **无版权音乐**：BGM 由包内 `js/audio.js` 合成器录制（`make_bgm.py`），未使用外部曲。
- [x] **合规文案**：字幕/落版无「最 / 第一 / 稳赚 / 必赢」、无收益承诺、无未上线 PvP/联机卖点；适龄文案与 `docs/release/适龄提示.md` 一致（「适龄提示：本游戏适龄级别为 12+」）。注：结算页真实游戏 UI 中的「第一层 潮底」为游戏内终局层名，不属于广告宣传用语。
- [x] **未改动运行时**：未修改 `js/**`、`assets/**`、`project.config.json`；`docs/marketing` 未加入打包白名单。
- [x] **诚实标注**：脚本化置景、自动试玩、2D 海面回退与待补镜头均在本表与 `REPORT_P19-13.md` 中写明，未把自动脚本冒充真人连续试玩。
