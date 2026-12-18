# P20-INT6 怒潮 P20 集成交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（PAT 仅通过临时 `GIT_ASKPASS` 注入：Username→`x-access-token`，Password→token；未写入 remote URL / commit / 报告 / 日志）
- 目标分支：`p20/integration`（起点 `99870a3`，非 force）
- 合入分支（逐一核 tip，与 `git ls-remote` 一致）：
  - `deliver/P20-07` @ `74a8129`（基线 INT5，海图/船坞/图鉴/模式，新增 5 组图集到 `assets/art` 分包）
  - `deliver/P20-08` @ `84b6dfb`（基线 `p19-rc1`，世界层美术：海域/船/敌人/Boss 肖像/vfx）
  - `deliver/P20-09` @ `2fc36c0`（基线 INT5，结算/引导/设置/暂停/转场/UI 音效）
- 提交链：`9eeb9ee`（merge P20-07）→ `871a8ae`（merge P20-08）→ `a67dbdb`（merge P20-09）→ `51488fb`（合流适配）→ `fd3e590`（离线包内联登记，可玩包版本）
- 仓内证据：`docs/性能/P20-INT6/evidence/`
- 可玩包：`/workspace/ocean-playable-p20.zip`

## 0. 一句话结论

P20-07 / P20-08 / P20-09 已按 tip 核对后并入 `p20/integration`。P20-07 无冲突；P20-08 与 INT5（P20-05）在 5 个文件产生冲突，已按「07 管海图/船坞/图鉴/模式面板、09 管结算/设置/暂停/转场、08 管世界层」切开：**08 的口径/船/敌/Boss/特效世界层整段保留，05 的 HUD/字体/worldkit 非冲突部分保留**；P20-09 与合流树无文本冲突，自动合并后经探针确认 07 四面板与 09 结算/设置/暂停/转场/UI 音效并存。合流后主包一度 **4.05 MB FAIL**，按 P20-10 路线把非战斗重图迁入 `assets/art` 分包（不压画质、不删美术）：主包 **218 文件 / 4,086,824 B / 3.8975 MiB**，余量 **107,480 B（104.96 KiB，> 50 KiB）**；分包 **92 文件 / 1,418,936 B / 1.3532 MiB**。P20-10 快照按合流后 UI 重定基线 9 张后 18/18 零差异。全部指定门禁/探针通过，离线可玩包完整一局 **win / 180.0s / 0 错误 / 0 外网请求**。

## 1. 合流顺序、tip 与提交

| # | 分支 | 远端 tip（`git ls-remote` 核对） | 集成提交 | 冲突 |
|---|---|---|---|---|
| 0 | `p20/integration` 基线（INT5） | `99870a3` | — | — |
| 1 | `deliver/P20-07` | `74a8129` | `9eeb9ee` | 无（自动合并） |
| 2 | `deliver/P20-08` | `84b6dfb`（merge-base `29277ca`） | `871a8ae` | 5 文件 17 处：`js/game.js`(12)、`js/fish.js`(2)、`js/cannon.js`(2)、`js/biomeBoss.js`(1)、`project.config.json`(1) |
| 3 | `deliver/P20-09` | `2fc36c0` | `a67dbdb` | 无（自动合并；已运行时复核 07/09 并存） |
| 4 | 合流后适配（世界层取色/拾取可读性/资源入分包/快照基线） | — | `51488fb` | — |
| 5 | 离线可玩包内联登记（显式字面量路径） | — | `fd3e590` | — |
| 6 | 证据与本报告 | — | 见 `git log -1` | — |

## 2. 冲突逐处与解法

### 2.1 P20-07

与 INT5 基线（`99870a3`）同源，无冲突；合流后 `check:pack` **248 文件 / 3.91 MB**（4,103,149 B / 3.9131 MiB，余量 91,155 B），与 P20-07 报告一致。

### 2.2 P20-08（与 P20-05 世界层/HUD 绘制冲突）

| 文件 | 冲突 | 处理 |
|---|---|---|
| `project.config.json` | ignore 列表整段 | 取集成侧完整 ignore（已覆盖 08 所需的 `assets/p20/{src,export,preview,tools,first48h}` 等全部排除项），不引入旧版短列表 |
| `js/cannon.js` | 导入 + 玩家子弹绘制 | 保留 05 的统一弹道 `worldkit.playerBullet`（无圆形光晕、骨白/黄铜尖梭），不再回退到 08 的旧内联圆弹绘制；08 其余改动已自动合入 |
| `js/fish.js` | 导入 + 敌方弹体绘制 | 敌方弹体保留 05 的 `worldkit.enemyBullet`（朱砂锯齿/三角尖刺，无光晕）；**08 的木刻鱼 `_woodcutFish`/矢量鱼木刻/去光晕改动整段保留** |
| `js/biomeBoss.js` | 导入 | 合并为 `ART/WARN/hexA/inkStroke/dangerPath/dangerDisc` + 05 的 `worldTag`；08 的 Boss 肖像主视觉、去 `radialGlow`/`bossHalo`、断弧与配色整段保留，招式名纸签（05）亦保留 |
| `js/game.js` | 12 处 | ① 受惊「!」字体取 05 的 `FONT.display`（非世界层美术）；②–⑫ 全部取 **08 世界层整段**：`_drawItemNodes`（墨盘+灯金四芒+实线双弧）、`_renderOrbs`（墨线菱形晶种）、`_renderPickupFx`、`_renderPickupFly`；05 的 HUD/道具槽/暂停/模态等非冲突代码原样保留 |

### 2.3 P20-09（auto-merge 后语义复核）

无文本冲突。复核结果：P20-07 的海图/船坞/图鉴/模式四块面板（`js/menu.js`、`js/worldmap.js`）与 P20-09 的结算页（`js/result.js`）、设置/反馈纸面面板（`js/menu.js::_paperSheet` 等）、暂停（`js/game.js::openPause/closePause/_pauseTap`）、四处转场（`js/transition.js`）、UI 五类音效（`js/audio.js`）均在合流树中；`hud.js` 的 09 新手提示安全位与 05/04 的 HUD 版式共存。P20-07（138/138）、P20-09（65/65）、P20-05（39/39）探针在合流树上全部通过。

### 2.4 合流后适配（`51488fb`）

1. **P20-08 取色别名补齐（`js/artstyle.js`）**：08 脚本引用了 `ART.verdig / verdigLight / tide / brass / bone`，但合流后的 `ART` 只有 `verd / verdLight` 等键，导致 `fillStyle/strokeStyle = undefined` 被 Canvas 忽略，世界层配色与拾取物/经验球落空（P20-05 低画质/随机帧拾取可读性因此失败）。补齐与 `P20_COLOR` 同源的别名（`verdig #4A9E93`、`verdigLight #86C4B4`、`tide #123B3B`、`brass #D9A441`、`bone #F0E6D2`），使 08 设计色真正生效。
2. **拾取物/经验球可读性微调（保留 08 语言）**：08 的实线双弧线宽 1.8→2.8（alpha 0.85→0.90），经验菱形半径 5.4→6.4（仍是墨线菱形晶片、无圆形光晕）；08 拾取物标签字体改用 `FONT.display`（去掉最后一处 `sans-serif`）。P20-05 探针 39/39 + 随机 10 帧 10/10 通过。
3. **离线包内联**：08 运行时的 25 张按需子集原本用模板字符串拼路径，`build-playable.mjs` 只能内联字面量；改为 `P20_RUNTIME_SPRITES` 显式字面量登记（`fd3e590`），离线 `file://` 单文件也能加载 08 世界层运行时图（同时消除主包「未用素材」误报）。

## 3. 包体与 P20-10 路线分包（关键）

### 3.1 合流后 `check:pack` 现状

| 阶段 | 主包文件 | 主包字节 / MiB | 余量 | 判定 |
|---|---:|---:|---:|---|
| 合入 07 后 | 248 | 4,103,149 B / 3.9131 MiB | 91,155 B | PASS（与 07 报告一致） |
| 合入 08 + 09 后（未处理） | 274 | 4,247,500 B / 4.0508 MiB | -53,196 B | **FAIL**（超 4 MiB） |
| **INT6 迁移后** | **218** | **4,086,824 B / 3.8975 MiB** | **107,480 B / 104.96 KiB** | **PASS** |

未压画质、未删除美术；按 P20-10 路线把非战斗重图/运行时分包到已有 `assets/art` 分包（`game.json` 声明 `subpackages: [{name:'art', root:'assets/art'}]`）。

### 3.2 本次移入分包清单（逐项字节数）

**INT5 已在分包内（本轮复核，未再动）**：`assets/art/codex` 24 文件 / 169,381 B；`assets/art/covers` 5 文件 / 61,012 B；`assets/art/boss` 2 文件 / 13,612 B；P20-07 的 `assets/art/p20/atlas` 5 文件 / 1,013,905 B（`atlas_p20icons` 582,859 / `ships` 189,029 / `maps` 95,640 / `bosses` 91,114 / `anomalies` 55,263）。小计 36 文件 / 1,257,910 B。

**本轮 INT6 新移入 `assets/art`（保留原字节，无压缩/无删除）**：

| 来源 → 目标 | 文件 | 字节 | 明细 |
|---|---:|---:|---|
| `assets/p20/runtime/**` → `assets/art/p20/runtime/**` | 25 | **95,129** | `ships` 15 / 36,385；`maps` 5 / 22,616；`bosses` 5 / 36,128（P20-08 世界层按需子集，`js/images.js` 路径同步改为 `assets/art/p20/runtime/...`，`Images.load/_isArtAsset` 先等 `ensureArtPackage()`） |
| `assets/icons/{ach_,cause_,stat_,mode_}*.png` → `assets/art/icons/` | 31 | **65,897** | 成就 `ach_*` 11 / 25,620；结算死因 `cause_*` 11 / 16,031；战绩 `stat_*` 6 / 12,806；模式 `mode_*` 3 / 11,440（均非战斗重图，`images.js` 同步更新路径） |
| **本轮合计** | **56** | **161,026** | — |

**分包最终总量**：`assets/art` **92 文件 / 1,418,936 B（1.3532 MiB）**，全部为运行时图片资源（无 js），由 `Images.ensureArtPackage()` 按需 `tt.loadSubpackage('art')`（失败/超时 4s 静默回退，浏览器相对路径直取）。主包 `js` 3.00 MB / 121 文件、`png` 0.41 MB / 85、`woff2` 0.28 MB / 2、`jpg` 0.16 MB / 3、`json` 0.05 MB / 4。

证据：`evidence/check-pack.txt`、`evidence/assets-check.txt`（177 帧 / 13 图集 / 7 个 9-slice）。

## 4. 门禁逐项（最终代码 `fd3e590`）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁（--skip-sim） | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 121 文件；模块图 121 文件 / 346 条本地 import，缺失 0 | `evidence/build-gate.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：主包 218 文件 / 3.90 MB（4,086,824 B，余量 107,480 B）；分包 92 文件 / 1.35 MB；忽略规则 24/24 | `evidence/check-pack.txt` |
| 资产图集 | `node tools/assets/build_atlas.mjs --check` | **PASS**（177 帧 / 13 图集 / 7 个 9-slice） | `evidence/assets-check.txt` |
| 字体缺字 | `node tools/fonts/check_fonts.mjs` | **PASS**（1634 字符，title 56,312B / body 235,212B，缺字 0） | `evidence/check-fonts.txt` |
| P20 守卫 | `node tools/checks/p20_10_guards.mjs` | **PASS** | `evidence/p20-guards.txt` |
| 单一数据源 | `node tools/check_single_source.mjs` | **PASS** | `evidence/check-single-source.txt` |
| 旧样式机检 | `node tools/check_old_style.mjs` | **PASS**（UI 范围 0 命中；全 js 历史 53 处非本轮范围） | `evidence/check-old-style.txt` |
| P18 门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0** | `evidence/p18-gate.txt` / `.json` |
| 稳定性回归 | `python3 tools/regress/run.py` | **PASS 650 / 0**（20 局混合模式 + Monkey 660 次随机点击 + 连续 10 局） | `evidence/regress-full.txt` |
| P19-10 探针 | `python3 docs/handoff/P19-10/tools/probe_p19_10.py` | **PASS 44 / 44** | `evidence/p19-10-probe.txt` / `.json` |
| P20-01 探针 | `python3 docs/handoff/P20-01/tools/probe_p20.py` | **PASS 39 / 39** | `evidence/p20-01-probe.txt` / `.json` |
| P20-04 探针 | `python3 docs/handoff/P20-04/tools/probe_p20_04.py` | **PASS 81 / 81** | `evidence/p20-04-probe.txt` / `.json` |
| P20-05 探针 | `python3 docs/handoff/P20-05/tools/probe_p20_05.py` | **PASS 39 / 39** + 随机 10 帧 10/10 | `evidence/p20-05-probe.txt` / `.json` |
| P20-07 探针 | `python3 docs/handoff/P20-07/tools/probe_p20_07.py` | **PASS 138 / 138** | `evidence/p20-07-probe.txt` / `.json` |
| P20-09 探针 | `python3 docs/handoff/P20-09/tools/probe_p20_09.py` | **PASS 65 / 65** | `evidence/p20-09-probe.txt` / `.json` |
| P20-10 快照回归 | `python3 tools/ui_snapshots/run.py` | **PASS 18 / 18**（6 屏 × 3 视口，`changed=0.0000% mean=0.000`，字体 serif/sans 均 true） | `evidence/snapshots.txt` / `.json` |
| P20-10 快照自测 | `python3 tools/ui_snapshots/run.py --self-test` | **PASS**（正常 0 差异；注入标题右移 48px 判定失败 `changed=3.6462%`） | `evidence/snapshots-selftest.txt` |

> 运行 P20 探针时会写回各自 `docs/handoff/PXX/...` 的 evidence/screenshots；本轮仅把探针结果复制到 `docs/性能/P20-INT6/evidence/`，已还原各交付分支的原始截图/证据文件，避免污染合流提交。

### 4.1 P20-10 快照基线重定说明

- 重定前与合流树原有基线对比：`hud_{1280x720,960x540,390x844}` 3 张失败（`changed=0.6566% / 0.9537% / 0.4357%`，`mean≈1.2–1.4`），原因是 P20-08 世界层绘制（海床铜印/海域地标/去圆形光晕/木刻鱼与拾取物）改变 HUD 背景画面；`levelup`/`result` 6 张像素差低于阈值但存在亚阈值重渲染漂移（`mean 0.006–0.041`）；`menu`/`shipyard`/`worldmap` 9 张与 P20-07 基线逐像素 0 差异。
- 已用 `python3 tools/ui_snapshots/run.py --update` 重定 **9 张**：`hud_*`（3）、`levelup_*`（3）、`result_*`（3）；`menu_*`、`shipyard_*`、`worldmap_*` 9 张未变化。
- 重定后复跑 **18/18 PASS（0 差异）**，`--self-test` 注入回退仍被判失败（未放宽阈值）；已验证快照准备流程会等待字体、`ensureIcons/ensureExtra` 与 13 组图集就绪，跨机确定性保持。

## 5. 可玩包与离线完整一局

构建命令（版本取代码/离线内联提交 `fd3e590`）：
```bash
ESBUILD=<esbuild> node docs/handoff/P19-01/tools/build-playable.mjs \
  --out-dir /tmp/int6-pkg --version fd3e590 --label "P20-INT6" \
  --from p20/integration --pkg-name ocean-playable-p20 \
  --zip-name ocean-playable-p20.zip --minigame-zip ocean-roguelike-p20-minigame.zip
```

| 产物 | 字节数 | sha256 |
|---|---:|---|
| `/workspace/ocean-playable-p20.zip`（桌面离线单文件包） | **3,963,206** | `15071c655174e84c802505aa52d1553b20c24612ecbeb61278a373d1c90dc908` |
| 包内 `ocean-roguelike.html` | **6,476,172** | `db2c57a475ddbd3f6eb430b99c0cb54fa8bb03d3319f8b8b5c33d852f75d4d7e` |
| `ocean-roguelike-p20-minigame.zip`（小游戏导入包） | **3,303,244** | `172e8e8ae83404fcbe4528d77e1f2172da4095ab0076d641b53f4739cd405734` |

包内容（zip 6 文件 + 目录项）：`ocean-roguelike.html`、`README.md`、`玩家可见更新.md`、`start-windows.bat`、`start-macos.command`（755）、`start-linux.sh`（755）；manifest 标记 `packageVersion: "P20-INT6"`、`builtFrom: "p20/integration"`、`version: "fd3e590"`（`evidence/playable-manifest.json`）。

### 5.1 包内离线完整一局

命令（解压后的 zip 内 HTML 以 `file://` 离线打开，沿用 P19-11 v4 校验脚本的通关种子 `p19firstrun5`）：
```bash
python3 verify_clean_run_v4.py --html /tmp/int6-play/ocean-playable-p20/ocean-roguelike.html \
  --out-json docs/性能/P20-INT6/evidence/clean-run-int6.json
```

- **PASS**：`ok=true`、**`win=true`**、**`time=180.0s`**、score **11200**、Lv **9**、击杀 **736**、Boss `reef`（t=140s）、首次升级 6s、首次进化 62.1s（深渊拖网）；**0 错误、0 外网请求**（唯一请求为 `file:///tmp/int6-play/ocean-playable-p20/ocean-roguelike.html?seed=p19firstrun5&tlm=off`）。
- 与 P19-11 v4 / P20-INT5 基线完全一致（11200 分 / 180s / 736 击杀），说明 07/08/09 合流与资源分包未改玩法判定与数值。证据：`evidence/clean-run-int6.json`。

## 6. 推送与 `git ls-remote` 证明

- 推送命令：`GIT_ASKPASS=<临时脚本> GIT_TERMINAL_PROMPT=0 git push origin p20/integration`（非 force；未推 main；未动 `p19-rc1` tag；本地 `.git/config` 无 `credential.helper`，remote URL 不含 token）。
- 推送结果：**SUCCESS**，`99870a3..67e6f5c  p20/integration -> p20/integration`（未触发 401，无需共享盘 bundle）。
- 推送后 `git ls-remote origin ...` 实测输出（`evidence/ls-remote.txt`）：

```text
74a8129503d4f0afdb5ddd27cf92c0db9eadcb65	refs/heads/deliver/P20-07
84b6dfbb686face8344b05d5fa0c0460acc2d016	refs/heads/deliver/P20-08
2fc36c024d89eacd30e5d2f83bf16292877e6e4a	refs/heads/deliver/P20-09
67e6f5c62f0e280177575200b57dceaa56599e9a	refs/heads/p20/integration
0942d678ff04946731818a468ff6f3898d7c7d56	refs/tags/p19-rc1
```

> `p19-rc1` 仍指向 annotated tag 对象 `0942d67` → commit `09c3b8a`（未动）。`67e6f5c` 为证据/报告提交；本条补录作为其后 docs-only 提交推到同一 `p20/integration`，最终远端头以 `git ls-remote` 为准。

## 7. 说明与遗留

- **08 世界层保真**：08 的 `artstyle/mapbiome/mapstyle/ship/fish/biomeBoss/bossshows/vfx/fx/weapons/cannon` 及 `js/game.js` 世界层绘制整段保留；仅补齐其 `ART` 令牌别名并微调拾取双弧/经验菱形尺寸以满足 P20-05 低画质/随机帧可读性阈值，未回退任何 08 画面。
- **05 弹道统一**：`js/cannon.js` / `js/fish.js` 的项目弹体沿用 05 `worldkit.playerBullet/enemyBullet`（同样无圆形光晕），08 的木刻鱼/矢量鱼/其他改动保留；两侧均为「去光晕」目标一致。
- **P20-07 与 P20-09 面板分工**：07 四面板与 09 结算/设置/暂停/转场/音效并存，menu.js 的 `_paperSheet` 纸面设置与 07 的模式入口/船坞/图鉴/海图无互相覆盖；探针 138/138 与 65/65 同时通过。
- **资源分包**：本轮只迁移，不压缩、不删除；`assets/p20/runtime` 与 31 枚非战斗图标字节不变。分包真机首下/弱网失败回退仍受无真机/AppID 限制，浏览器相对路径与 `ensureArtPackage` 失败回退路径已由回归/快照/离线包覆盖。
- **完整 `build-gate`**：本环境无 `douyinide` 窗口，沿用 `--skip-sim`（与 INT5 及 P20 各卡口径一致），未伪造模拟器重编译 PASS。
- **648**：按任务清单未跑；离线完整一局结果与 P19-11 v4 基线一致，未改数值/判定。
