# P20-13V2 实机镜头表（SHOTLIST）

> 基线：tag `p20-rc2` / commit `57476088a9e6a3a97fd50ac9813ec3e106ff8cab`
> 交付分支：`deliver/P20-13V2`
> 成片：`deliver/P20-13V2/p20-13v2-30s-vertical-1080x1920.mp4`（1080×1920 / 30fps / H.264 High / yuv420p tv / AAC 48k stereo，30.0s）
> Demo：`deliver/P20-13V2/ocean-roguelike-p20-rc2.html`（单文件离线，打开即主菜单）
> 采集工具：`docs/review/p20/P20-13V2/tools/{capture_film,make_bgm,compose_video,verify_demo,verify_clean_run}.py`
> 逐镜机读元数据：`docs/review/p20/P20-13V2/evidence/clips-v30.json`
> 本表 30s 含 27 个镜头（含 4 个补拍交互/回执镜）+ 落版，合计 900 帧 = 30.0s。

---

## 0. 采集口径（如实标注）

- **素材来源**：所有 gameplay / UI 帧都由 `deliver/P20-13V2/ocean-roguelike-p20-rc2.html`（由 tag `p20-rc2` @ `5747608` 构建的单文件离线包）在 Chromium headless 中实际执行 `window.__game.update(1/30)` + `render()` 后取出 1080×1920 原生帧；未用旧版 rc1 画面、静态概念图或外部素材替代。
- **采集环境**：Chromium headless（`/opt/google/chrome/chrome --no-sandbox --use-angle=gl --disable-dev-shm-usage`）。本机无 GPU，WebGL 海面走游戏内置 2D 海面回退（`_seaFallback=true`）；HUD、鱼群、奇观、Boss、预警、结算等为同一份 rc2 运行时。页面 CSS 隐藏 `#hud`；rc2 预览页本身无 `#hud` 调试 div，成片无 `preview`/`beta` 字样。
- **视口**：CSS 432×768 @ DPR 2.5 → 画布 1080×1920（9:16）。
- **采集方式分类**（每镜见 §2「采集方式」列）：
  - **脚本化取景**：用真实 Game API 定位到目标状态（种子、传送镜头、真实武器 `setLevel`、真实 `fishSchool._makeKind` 摆鱼、真实 `_evolve`、Boss 真血线/真招式等），随后逐帧调用真实 `update/render`；仅调用真实对象/方法，不改 `js/**`。
  - **状态注入**：为复现特定 UI 状态写入少量局内/存档状态（例如船坞演示补 500 遗物、色弱开关状态、Boss 击杀前把 Boss 置入力竭残血），之后由真实 `onTap` / `update` 驱动。
  - **脚本化点击**：交互镜头通过游戏真实 `g.input.onTap(x, y, true)` 触发（与触摸垫片进入 `Game.onTap` 的路径一致），不是真人手指连续操作。
  - **自动试玩（仅 `evac` / `result`）**：沿用 `verify_clean_run_v4.py` 的转向与选卡逻辑、确定性种子 `p19firstrun5`；**不是真人连续试玩**。
- **共同置景**：`mode='solo'`、`ship='sail'`；`_noviceArmed=false`；`_introSeen` 含五海图；关闭 onboarding 提示；清掉普通拾取点与初始道具；逐帧保持 `ship.hp=maxHp`（不设 `invincible` 避免「护免」字样）；自动拒绝契约弹窗。取景配装通过真实 `setLevel` 给展示等级。
- **BGM**：`make_bgm.py` 在临时副本中把预览 shim 的 `tt.createWebAudioContext` 接到标准 `AudioContext`，用包内 `js/audio.js` 合成器按成片时间线实时录制，再经 ffmpeg `loudnorm` 响度归一；**未使用外部曲/版权音乐**。实测 mean -15.7 dB / max -3.8 dB。
- **字幕 / 落版**：字幕在底部安全区（默认 y=1508，避开底部 15% 平台遮挡区；菜单/Boss 等按镜头单独调位）；落版由本片 `coral` 实机帧虚化压暗叠字生成；适龄文案与 `docs/release/适龄提示.md` §5.3 一致：`适龄提示：本游戏适龄级别为 12+`；**未自绘官方 12+ 标识**（缺官方原图，仍列 §3 待补）。

---

## 1. P19-STORE 标「实机可拍」13 镜覆盖对照

| 分镜镜号 | 分镜内容 | 本片对应 clip | 30s 成片位置 |
|---|---|---|---|
| 15-A2 | 异象三连（逆潮/雷暴/血月） | `reverse` / `thunder` / `blood` | 2.8–3.8s / 3.8–4.8s / 4.8–5.4s |
| 15-A3 | 五海奇观主体（珊瑚/冰峡/鬼舰） | `coral` / `ice` / `grave` | 0.0–2.8s / 7.2–8.0s / 8.0–8.8s |
| 15-A4 | Boss 二阶段转场面板 | `bossPhase` | 15.0–16.2s |
| 15-A5 | 二阶段新招前摇（虚线+斜纹） | `bossTele` | 16.2–17.2s |
| 30-A3 | 异象快切 A（逆潮→雷暴） | `reverse` / `thunder` | 2.8–4.8s |
| 30-A4 | 异象快切 B（血月/鱼汛/沉雾/金潮） | `blood` / `fishrun` / `fog` / `gold` | 4.8–7.2s |
| 30-A5 | 五海奇观三连 | `coral` / `ice` / `grave` | 0.0–2.8s / 7.2–8.8s |
| 30-A8 | 二阶段新招前摇可读性 | `bossTele` / `bossTeleCB` | 16.2–18.2s |
| 30-A10 | 船坞 5 船 × 5 级矩阵 | `shipyard` / `yardReceipt` | 24.0–26.2s |
| 60-A4 | 六种潮汐异象轮播 | `reverse`→`thunder`→`blood`→`fishrun`→`fog`→`gold` | 2.8–7.2s |
| 60-A5 | 五海奇观轮播 | `coral` / `ice` / `grave` / `trench` / `village` | 0.0–2.8s / 7.2–10.2s |
| 60-A9 | 二阶段新招前摇 + 安全缝 | `bossTele` / `bossTeleCB` | 16.2–18.2s |
| 60-A12 | 船坞矩阵 + 升级回执 | `shipyard` / `yardReceipt` | 24.0–26.2s |

> 另把 P19-13 §5 中可补拍的交互/回执镜补进成片：入口卡点击进每日潮汐（`menuClick`）、图鉴成就页真实翻页 44px 热区（`codexFlip`）、船坞升级回执 toast（`yardReceipt`）、色弱模式开关与同置景对比（`settingsCB` / `bossTeleCB`）、Boss 击杀高潮卡（`bossKill`）。

---

## 2. 30 秒竖屏镜头表（0.0–30.0s，900 帧）

| 成片时间 | 帧数 | clip | 实机画面时间 | 地图/异象（机读） | 字幕 | 采集方式与取景要点 |
|---|---:|---|---:|---|---|---|
| 0.0–2.8s | 84 | `coral` | 0:42.67 | reef / fishRun；奇观「万珊瑚开」active | 开船出海 · 万珊瑚花潮绽放 | 脚本化取景：真 `update` 推进至奇观预警→active；船绕锚点航行，船周放真实鱼持续开火；**前 3 秒即可辨识实机动作，无 logo 开场** |
| 2.8–3.8s | 30 | `reverse` | 0:00.43 | ice / reverseTide | 每局固定抽 1 种潮汐异象 | 脚本化取景：种子 `p19r5` 固定抽逆潮；船置海图中心绕圈，录流线与规则卡 |
| 3.8–4.8s | 30 | `thunder` | 0:03.07 | reef / thunderstorm | 每局固定抽 1 种潮汐异象 | 脚本化取景：种子 `p19r1`；等雷圈出现推进到预警读条 `z.t≈0.85`，鱼引到圈内，录预警→落雷 |
| 4.8–5.4s | 18 | `blood` | 0:00.57 | graveyard / bloodMoon | 逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮 | 脚本化取景：种子 `p19r2`；真实 `_makeKind(...,'elite',2)` 在船旁生带壳精英，录红月+红环+「硬壳」 |
| 5.4–6.0s | 18 | `fishrun` | 0:07.10 | reef / fishRun | 逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮 | 脚本化取景：种子 `p19r0`；推进到鱼汛 `shoal.size>=7` 刷新，船置鱼群侧前 145px |
| 6.0–6.6s | 18 | `fog` | 0:00.50 | reef / driftFog | 逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮 | 脚本化取景：种子 `p19r3`；船移宝箱旁，录沉雾叠层与宝箱/灯塔高亮描边 |
| 6.6–7.2s | 18 | `gold` | 0:14.10 | reef / goldTide | 逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮 | 脚本化取景：种子 `p19r16`；推进到首个金箱生成，金鱼置箱旁，录金箱光柱+金环 |
| 7.2–8.0s | 24 | `ice` | 0:44.03 | ice / bloodMoon；奇观「冰峡崩雪」active | 五海奇观 · 每局 40 秒固定触发 | 脚本化取景：种子 `p19seed35`；等 `iceZones` 落冰闪白取主体 |
| 8.0–8.8s | 24 | `grave` | 0:44.23 | graveyard / thunderstorm；奇观「沉船鸣炮」active | 五海奇观 · 每局 40 秒固定触发 | 脚本化取景：种子 `p19seed4`；等 `lanes` 齐射闪白取主体 |
| 8.8–9.6s | 24 | `trench` | 0:44.03 | trench / goldTide；奇观「裂谷喷涌」active | 五海奇观 · 每局 40 秒固定触发 | 脚本化取景：种子 `p19seed16`；等 ≥2 处喷发闪白 |
| 9.6–10.2s | 18 | `village` | 0:43.57 | village / driftFog；奇观「渔火灯潮」active | 五海奇观 · 每局 40 秒固定触发 | 脚本化取景：种子 `p19seed3`；奇观 active 主体（P19-13 30s 未含渔村，本次补全五海） |
| 10.2–11.2s | 30 | `combat` | 0:00.27 | reef / fishRun；正常配装 | 清鱼升级 · 升级双选 | 脚本化取景：种子 `p19seed0`；船周放真实鱼，绕圈清鱼/开火/连杀 |
| 11.2–12.4s | 36 | `levelup` | 1:08.50 | reef / fishRun；自然升级面板「潮流闸口」双选 0/2 | 升级双选 · 三张里选两张 | 脚本化取景：真实自然升级面板（落点 1:08.5），面板入场后停住不选卡 |
| 12.4–13.6s | 36 | `evolve` | 1:04.63 | reef / fishRun；首次进化「连环炮阵」 | 约 65 秒首进化 · 连环炮阵 | 脚本化取景：展示配装 `broadside 5 / sail 3`，真实 `g._evolve(p,'broadside')` 触发进化横幅 |
| 13.6–15.0s | 42 | `bossEntrance` | 2:20.03 | reef / —；BOSS 入场 `entrance` | 2:20 Boss 上涌 | 脚本化取景：`director.time=139.6` 等 Boss 2:20 自然上涌，录 WARNING/「环礁的活体」/珊瑚礁母 |
| 15.0–16.2s | 36 | `bossPhase` | 2:20.07 | reef / —；二阶段 `phase`（dur=0.75s） | 二阶段不是只加血 · 换招式池 | 脚本化取景：Boss 血量置 `maxHp*enrageAt*0.985`，由真实 `_enrage` 触发二阶段，录规则字「二阶段 · 招式池切换：解锁【三向礁刺】…」 |
| 16.2–17.2s | 30 | `bossTele` | 2:21.83 | reef / —；狂潮相位新招【三向礁刺】前摇（`colorblind=false`） | 红虚线斜纹是危险区 · 琥珀是你的船 | 脚本化取景：等首个 `attack==='triple'` 且 `state='telegraph'`；锁定后船移扇区缝，录虚线+45°斜纹+安全缝 |
| 17.2–18.2s | 30 | `bossTeleCB` | 2:21.83 | reef / —；同一前摇，`settings.colorblind=true` | 色弱模式 · 红虚线斜纹不靠颜色 | **状态注入+脚本化取景**：与 `bossTele` 同种子/同状态，仅打开游戏内色弱设置；同置景对比，未叠加伪造滤镜 |
| 18.2–19.0s | 24 | `bossKill` | 2:20.04 | reef / —；Boss 击杀高潮卡 | 斩杀 Boss · 遗物散落海面 | **状态注入+真实击杀事件**：Boss 置 `state='recover'`、残血并贴近输出，由真实 `boss.update` 结算 `_die` → `bossKill` 事件 → HUD `bossKillCue`「礁母碎成珊瑚沙 · 环礁重新让开了路」 |
| 19.0–20.0s | 30 | `evac` | 2:50.49 | reef / fishRun；撤离倒计时 | 2:50 撤离倒计时 · 撑到 3:00 | **自动试玩**：确定性脚本跑到 `evacuating && time>=170.35`，保留「撤离 10」与顶部倒计时 |
| 20.0–21.2s | 36 | `result` | 3:00.02 | reef / fishRun；撤离成功结算 | 3:00 撤离结算 · 活着回港才算赢 | **自动试玩**：同一自动局推进到 3:00 结算（`win=true`、180.0s、Lv10、击杀 741）；隐藏自动试玩拒绝契约的摘要卡，保留主结算信息 |
| 21.2–22.4s | 36 | `menuClick` | 主菜单→每日潮汐 | — | 首屏双入口 · 点一下直接进每日潮汐 | **脚本化点击**：真实 `input.onTap` 点「每日潮汐」入口卡（`tapTarget x220 y248 w194 h78`）→ `_entryCardTap`→`startRun` 进 `daily_tide`；取景清理：关闭新手/地图目标提示与 2D 海面提示，重播本局真实「每日潮汐 · 今日种子 20261219…」模式横幅；`live.mode="daily_tide"` |
| 22.4–23.2s | 24 | `codex` | 图鉴 | — | 图鉴「新潮」 · 新内容一页看完 | 状态注入：`showCodex=true; codexTab=9`，真实渲染 23 行 |
| 23.2–24.0s | 24 | `codexFlip` | 图鉴成就页 | — | 图鉴成就翻页 · 44px 热区 | **脚本化点击**：成就页 `codexTab=8`，真实 `input.onTap` 点「下一页」（56×44），`live.achPage` 0→1（P20-14 修复验证） |
| 24.0–25.2s | 36 | `shipyard` | 船坞 | — | 5 船 × 5 级 · 下一级给什么写清楚 | 状态注入：`showShipyard=true`；真实渲染 5 船×5 级矩阵与 11 条改造行（390 竖屏行高 44px） |
| 25.2–26.2s | 30 | `yardReceipt` | 船坞升级回执 | — | 船坞升级 · 回执写清下一级 | **状态注入+脚本化点击**：用真实 `meta.addRelics()` 补到 500 遗物，真实 `input.onTap` 点「加固船肋」→ `meta.buy` 扣 30 遗物，录回执 toast「加固船肋 · Lv 1/3 / 下一级 Lv2/3：最大船体 +12 · 还需 60 遗物」；`live.relics=470` |
| 26.2–27.0s | 24 | `settingsCB` | 设置面板 | — | 设置 · 色弱模式一键切换 | **脚本化点击**：打开真实设置面板，`input.onTap` 点「色弱模式」行，`live.colorblind` false→true，录开关回执 |
| 27.0–30.0s | 90 | `endcard` | 落版 | — | —（落版字） | 由 `coral/f0040.jpg` 虚化压暗生成 1080×1920 落版：标题「怒潮孤帆」、副标「三分钟一潮 · 活着回港才算赢」、适龄文案「适龄提示：本游戏适龄级别为 12+」；淡入淡出 |

---

## 3. P19-13 §5 待补清单在 rc2 的补拍结果

| # | 原待补项 | rc2 结果 | 说明 / 证据 |
|---|---|---|---|
| 1 | 入口卡点击进入模式、解锁/进度反馈、每日种子提示 | **部分补齐**（点击进入 + 今日种子横幅） | `menuClick`：真实 `input.onTap` 点「每日潮汐」入口卡 → 进入 `daily_tide` 局（`live.mode=daily_tide`），重播本局真实模式横幅「每日潮汐 · 今日种子 20261219｜词缀「迅捷」｜契约 怒潮…」；未拍未解锁态，未在真机手指点击 |
| 2 | 图鉴「新潮」下滑翻页/点击条目 | **未补（当前版本无此交互）** | rc2 代码中「新潮」页签 23 行一屏全显、无滚动状态、`_codexTap` 无条目点击详情；不造假滚动。改拍 `codexFlip`：成就页真实点击翻页（P20-14 44px 热区修复）；图鉴新潮仅静态首屏 `codex` |
| 3 | 开局→约 22s 首升级→约 65s 首进化「同一局连续、真实时间码」 | **仍未补** | 仍为脚本化取景：真实自然升级面板（落点 1:08.5）与真实 `_evolve`（1:04.63）；`evac/result` 为确定性自动试玩；未把自动脚本冒充真人连续试玩 |
| 4 | 船坞升级回执 toast | **已补** | `yardReceipt`：真实存档补遗物 + 真实点击升级 → 回执 toast 写在 `clips-v30.json` `live.toast`；见 §2 |
| 5 | 色弱模式开关与同机位对比 | **已补（开关+同置景对比）** | `settingsCB` 真实点击开启色弱模式；`bossTele` / `bossTeleCB` 同种子同前摇帧 `colorblind=false/true` 对比；未做剪辑阶段灰阶叠加，未伪造游戏内滤镜 |
| 6 | Boss 击杀高潮卡 | **已补** | `bossKill`：真实 `boss.update` 力竭输出致死 → `bossKill` 事件 → HUD 击杀高潮卡；证据 `clips-v30.json` `info.killed=true` + `cue{name:'珊瑚礁母', line:'礁母碎成珊瑚沙 · 环礁重新让开了路'}` |
| 7 | 真机复拍（全片） | **仍待补** | 本次仍为 Chromium headless 1080×1920 实机采集；无 GPU，走游戏内置 2D 海面回退。正式投放前建议在抖音真机（WebGL 海面、触控、真机性能档）按同种子/同步骤复拍 |
| 8 | 官方 12+ 适龄标识原图 | **仍待补** | 落版仅使用规范文案「适龄提示：本游戏适龄级别为 12+」，未自绘徽章；仍需运营/美术从开放平台下载官方 12+ 标识原图 |
| 9 | 真人配音/口播 | **仍待补** | 本片为字幕 + 包内 `js/audio.js` 合成 BGM，无口播 |

---

## 4. 复现命令

```bash
cd /workspace/ocean-roguelike

# 1) 从 p20-rc2 构建单文件离线可玩包（与可玩包同一脚本）
ESBUILD=/home/trae/.npm/_npx/5609b1416d188913/node_modules/@esbuild/linux-x64/bin/esbuild \
node docs/handoff/P19-01/tools/build-playable.mjs --out-dir /tmp/p20-13v2-build \
  --version 57476088a9e6a3a97fd50ac9813ec3e106ff8cab --label "P20-13V2 rc2" --from p20-rc2 \
  --pkg-name ocean-playable-p20-13v2 --zip-name ocean-playable-p20-13v2.zip \
  --minigame-zip ocean-roguelike-p20-13v2-minigame.zip
# 后处理：仅把 <title> 改为「怒潮孤帆 · P20-rc2 可玩 Demo」，写入
# deliver/P20-13V2/ocean-roguelike-p20-rc2.html

# 2) Demo 离线验证（5 次全新 context，阻断 http/https + offline）
python3 docs/review/p20/P20-13V2/tools/verify_demo.py \
  --html deliver/P20-13V2/ocean-roguelike-p20-rc2.html --runs 5 \
  --out docs/review/p20/P20-13V2/evidence/demo-verify.json
python3 docs/review/p20/P20-13V2/tools/verify_clean_run.py \
  --html deliver/P20-13V2/ocean-roguelike-p20-rc2.html \
  --out-json docs/review/p20/P20-13V2/evidence/clean-run-rc2.json

# 3) 采集 30s 竖屏实机帧（rc2 单文件包，逐帧 update/render）
python3 docs/review/p20/P20-13V2/tools/capture_film.py --preset vertical30 \
  --html deliver/P20-13V2/ocean-roguelike-p20-rc2.html --out /tmp/p20-13v2/frames_v30

# 4) 包内合成器录 BGM + 烧字幕/落版编码
python3 docs/review/p20/P20-13V2/tools/make_bgm.py --preset vertical30 \
  --html deliver/P20-13V2/ocean-roguelike-p20-rc2.html --out /tmp/p20-13v2/bgm-30s.webm
python3 docs/review/p20/P20-13V2/tools/compose_video.py --preset vertical30 \
  --frames /tmp/p20-13v2/frames_v30 --bgm /tmp/p20-13v2/bgm-30s.webm \
  --out deliver/P20-13V2/p20-13v2-30s-vertical-1080x1920.mp4

# 5) 商店截图前后对照（rc1 / rc2 同状态注入）
python3 docs/review/p20/P20-13V2/tools/capture_store_diff.py \
  --html deliver/P20-13V2/ocean-roguelike-p20-rc2.html --tag p20-rc2 \
  --out-dir docs/review/p20/P20-13V2/store/p20-rc2
```

---

## 5. 自检

- [x] **前 3 秒强钩子**：0.0–2.8s 为「开船出海 + 万珊瑚开奇观」实机画面（含开火/清鱼/绕行），2.8s 起切异象；无开场 logo。
- [x] **每镜来自 rc2 实机**：所有 gameplay 帧由 `p20-rc2` @ `5747608` 构建的 `ocean-roguelike-p20-rc2.html` 实际 `update/render` 采集；无旧版 rc1 画面、无静态图顶替；落版仅用本片实机帧压暗叠字。
- [x] **P19-STORE 13 个「实机可拍」镜全部覆盖**：见 §1 对照表；另补齐 P19-13 §5 的 4 项（入口卡点击、船坞回执、色弱对比、Boss 击杀），图鉴新潮滚动因版本无此交互未造假。
- [x] **无 beta/preview 水印**：rc2 单文件包预览页无 `#hud` 调试 div，采集时另隐藏 `#hud`；成片无 `preview`/`beta` 字样。
- [x] **无版权音乐**：BGM 由包内 `js/audio.js` 合成器录制（`make_bgm.py`），未使用外部曲。
- [x] **合规文案**：字幕/落版无「最 / 第一 / 稳赚 / 必赢」、无收益承诺、无未上线 PvP/联机卖点；适龄文案与 `docs/release/适龄提示.md` 一致（「适龄提示：本游戏适龄级别为 12+」）。结算页真实游戏 UI 中的「第一层 潮底」为游戏内终局层名，非宣传用语。
- [x] **未改动运行时**：未修改 `js/**`、`assets/**`；`project.config.json` 仅新增 `packOptions.ignore` 的 `deliver` 目录（避免交付物进入小游戏包；主包仍 218 文件 3.90 MB ≤4MB）；`docs/marketing` 未进入任何打包白名单。
- [x] **诚实标注**：脚本化取景、状态注入、脚本化点击、自动试玩、2D 海面回退与未补镜均在本表与 `REPORT_P20-13V2.md` 写明，未把自动脚本冒充真人连续试玩。
