# P20-INT5 怒潮 P20 中间可玩包 · 集成交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（PAT 仅通过临时 `GIT_ASKPASS` 注入，未落盘、未写入 remote URL / commit / 报告 / 日志）
- 基线：tag `p19-rc1`（`09c3b8a`）
- 目标分支：`p20/integration`（从 `p19-rc1` 新建，非 force）
- 代码/集成提交：`1587583`（`fix(P20-INT5): 06 资产接入 10 图集与分包，卡框按稀有度懒加载/HUD 延后预热`）
- 证据提交：`b53a864`（`docs(P20-INT5): 合流门禁、探针、快照与离线完整一局证据`；本报告为后续 docs 提交）
- 仓内证据：`docs/性能/P20-INT5/evidence/`
- 可玩包：`/workspace/ocean-playable-p20i.zip`（`ocean-playable-p20i.zip`）

## 0. 一句话结论

六个 P20 已完成分支已按 tip 核对后并入 `p20/integration`：`deliver/P20-01` @ `372a0e9`、`P20-03` @ `da88dde`、`P20-06` @ `29277ca`、`P20-10` @ `4f84b6e`、`P20-04` @ `b31ae4f`、`P20-05` @ `d93d80c`。合流仅 1 处代码冲突（`js/hud.js::_renderBanner`）与 2 处资产/主题配置冲突（`assets/p20/manifest.json`、`js/theme.js` / `preview.html`），均已按「卡框走 `card.js`、HUD 走黄铜刻度牌/纸签、两边视觉规范都保留」处理。P20-06 纯资产接入 P20-10 图集管线并按需加载/分包：卡框按稀有度拆 4 张图集懒加载、HUD 图集首帧后延后预热、非战斗重图移入 `assets/art` 分包；主包 **248 文件 / 3,888 MiB（4,076,401 B）≤ 4 MiB**，分包 31 文件 / 0.233 MiB。门禁：`build-gate --skip-sim` PASS（120 文件 / 334 import）、`check:text` 33/0、`check:pack` PASS、`p18_gate` 22/0/0、`test:regress` **650/0**、P20-01 探针 **39/39**、P20-04 探针 **81/81**、P20-05 探针 **39/39**、P20-10 快照 **18/18** + 自测 PASS、`check:fonts` PASS、干净 clone `npm test` 与 `release:check:ci` PASS。可玩包已重打并离线完整一局通关（**win、180.0s、0 错误、0 外网**）。**648 本轮按要求未跑。**

## 1. 合流顺序、tip 与提交

| # | 分支 | 远端 tip（核对于 `git ls-remote`） | 集成提交 | 冲突 |
|---|---|---|---|---|
| 0 | 基线 `p19-rc1` | commit `09c3b8a`（annotated tag 对象 `0942d67`） | — | — |
| 1 | `deliver/P20-01` 设计系统 tokens/components + 三屏换装 | `372a0e9` | `0c8e580` | 无 |
| 2 | `deliver/P20-03` Logo 资产与版式规格（资产+规格，无 js） | `da88dde` | `5e61954` | 无 |
| 3 | `deliver/P20-06` 108 图标/插画/卡框纯资产 | `29277ca` | `451c4d2` | 无 |
| 4 | `deliver/P20-10` 图集/字体管线、9-slice、快照回归 | `4f84b6e` | `38ec5db` | `assets/p20/manifest.json`、`js/theme.js`、`preview.html` |
| 5 | `deliver/P20-04` 卡牌系统（基于 P20-01） | `b31ae4f` | `bea23a7` | 无（自动合并） |
| 6 | `deliver/P20-05` HUD 重生（基于 P20-01，未基于 P20-04） | `d93d80c` | `f3c9e94` | `js/hud.js::_renderBanner` 1 处 |
| 7 | 合流后适配（06 资产进 10 管线/分包/卡框与 HUD 引用） | — | `1587583` | — |
| 8 | 证据归档 | — | `b53a864` | — |

> `deliver/P20-03` 基于 `deliver/P20-01`（tip 含 `372a0e9`），故 01 先合入后 03 为无冲突合并；`P20-04`/`P20-05` 同样基于 P20-01 但彼此独立，按「先 04 后 05」合入以显式暴露 `hud.js` 相邻冲突。

## 2. 冲突逐处与解法

### 2.1 `assets/p20/manifest.json`（P20-06 与 P20-10 add/add）

- **两侧**：P20-06 是美术资产包清单（`pack: P20-06` / 108 图标 / 插画 / first48h 元数据，约 85 KB）；P20-10 是运行时图集索引（`schema: p20-atlas-manifest-v1` / `atlases` / `frames` / `nineSlice`，由 `tools/assets/build_atlas.mjs` 生成）。
- **解法**：保留 P20-10 运行时清单为 `assets/p20/manifest.json`；P20-06 原清单另存为 `assets/p20/artpack-manifest.json`，并同步修改 `assets/p20/tools/build_assets.py` 写该文件名、`assets/p20/tools/verify_assets.py` 读该文件名。P20-06 资产自检复跑 `checks=1703 errors=0`。两者均不进入主包源目录（`artpack-manifest.json` 在 `packOptions.ignore`）。

### 2.2 `js/theme.js`（P20-01 vs P20-10）

- **HEAD（P20-01）**：导入 `COLOR as C, FONT, alpha`；`THEMES` 名称为「墨海手记 / 手记 · 行书 / 手记 · 铜版」，字体取 `FONT.display/body`。
- **P20-10**：导入 `fontStack, ensureFonts`；主题字体走 `fontStack('title')/('body')`。
- **解法**：同时保留两端能力：色板/主题名称沿用 P20-01 token；引入 `fontStack, ensureFonts` 并调用 `ensureFonts()`；三主题字体改用 `fontStack('title')` / `fontStack('body')`，使 P20-10 子集字体（NuChao Serif/Sans）被 01/04/05 换装实际引用；同时在 `js/design/tokens.js` 的 `FONT.display/body/data` 首位加入 `NuChao Serif/Sans`，覆盖直接读 token 的 `components.js`、`card.js`、`hud.js`。离线可玩包中两套字体均内联并实测 `document.fonts.check` 为 true。

### 2.3 `preview.html`（P20-01 vs P20-10）

- **解法**：保留 P20-10 两段 `@font-face`（指向 `assets/fonts/*.woff2`），页面底色采用 P20-01 令牌 `#06161B`，保留 `#hud { display:none; }`。构建可玩包时 `build-playable.mjs` 额外把 `@font-face` 的字体与 P20 图集 manifest/图集内联为 data URL，保证 `file://` 离线单文件仍用上 10 的字体与 05/04 的换装资产。

### 2.4 `js/hud.js::_renderBanner`（P20-04 vs P20-05，唯一代码冲突）

- **HEAD（P20-04）**：`by = this.modalCompact ? (w < 520 ? 58 : 40) : 2`；旧 `_plate` + `E1` 色，保留模态期 Boss 预警（`bossBanner`）逻辑。
- **P20-05**：`by = this._topBannerY(w)`（横屏 12 / 竖屏 282），`_paperTag` 旧纸签 + 危险朱砂/常规纸墨配色。
- **解法**：保留 P20-05 的黄铜/纸签视觉与 `_topBannerY(w)` 安全位，同时保留 P20-04 的 `modalCompact` 语义：
  ```js
  const by = this.modalCompact ? (w < 520 ? 58 : 40) : this._topBannerY(w);
  const dangerBanner = /巨兽|母巢|风暴|撤离|危险/.test(b.text);
  this._paperTag(ctx, bx, by, bw, bh, { ... });
  ctx.fillStyle = dangerBanner ? C.cinnabar : C.paperInk;
  ```
  `bossBanner` 在 `hideBanner` 期间仍保留（P20-04 的模态 Boss 预警不被卡片遮住）；横幅宽度/文案折行/居中与 P20-05 一致。

### 2.5 自动合并后语义核对（未产生文本冲突但重点复核）

- **`js/levelup.js`**：P20-04 的 `CardFrame` 重写完整保留；P20-05 的暂停态纸签（「暂 停」）自动合入保留。卡框绘制现在优先使用 P20-06 卡框图集（`card_<rarity>/card_frame_<rarity>`），按稀有度懒加载；图集未就绪/失败时回退到 P20-04 矢量边饰（`drawRarityEdge`），卡面信息规范（名称≤6 / 规则≤2 行 / 进化 1 行 / 字号 20/12/11）未改。
- **`js/game.js`**：P20-04 的模态层级（`lvLayer` 遮罩在 HUD/Boss 预警之下、`hud.modalCompact`、Boss 预警再压一层）与 P20-05 的 `worldkit` 世界实体、道具纸签槽、`itemSlots` 几何均保留；P20-05 修改的 `fish/cannon/boss/biomeBoss/actions/input/runEvents` 仅视觉/触感表现层，未改玩法判定与数值（648 未跑，但离线完整一局得分/时长与 P19-11 v4 基线一致：11200 分 / 180.0s）。
- **`js/contracts.js`**：契约卡复用同一 `CardFrame`，并同样接入按稀有度懒加载的卡框图集（`this.game.images.p20`），回退矢量。
- **P20-06 纯资产**：不参与玩法逻辑；108 图标/插画/first48h/export/src 保留在仓库，运行时只把接入所需资产编入 P20-10 图集。

## 3. 包体（≤ 4 MiB）与按需加载/分包

合并后初始 `check:pack` 因 P20-06 的 13 MB 源/导出/预览资产直接混入主包达 **14.32 MB（1095 文件）FAIL**。按 P20-10 建议落地：

1. **源目录不进包**：`project.config.json` 排除 `assets/p20/{src,export,preview,first48h,tools}`、各图集源目录（`icons/illustrations/ui9/card_*/hud`）、`artpack-manifest.json`、`assets/icons/svg`（图标构建源，运行时用 `icon-data.js`）与 `assets/ui/logo`（P20-03 设计资产/规格，未接运行时；保留在仓库）。
2. **P20-06 → P20-10 图集**：`tools/assets/build_atlas.mjs` 扩展分组：
   - `card_common` / `card_rare` / `card_epic` / `card_legendary`：P20-06 卡框 192 版（9-slice 边距 48）分 4 张图集（合计 ~25 KB）；`CardFrame`/`LevelUp`/`Contracts` 按稀有度调用 `ensureP20Group('card_<rarity>')`，首次遇到才加载；`P20Atlas.draw9Slice` 也支持未加载时惰性触发。
   - `hud`：P20-06 16 状态 + 12 导航图标 32px 合 1 张图集（23.4 KB）；`Images.loadAll()` 首帧后 1.6s `ensureP20Hud()` 延后预热；HUD 状态徽章就绪时用位图、未就绪回退原矢量图标。
   - 保留 `icons`/`illustrations`/`ui9` 既有 6 帧。
   - 当前 `assets:check`：**PASS（38 帧 / 8 图集 / 7 个 9-slice）**；图集 manifest 内联进离线 HTML。
3. **非战斗重图分包**：`assets/codex`、`assets/covers`、`assets/boss`（31 文件 / 244,005 B）移入 `assets/art/`，`game.json` 声明 `subpackages: [{name:'art', root:'assets/art'}]`；`js/images.js` 更新路径并新增 `ensureArtPackage()`（`tt.loadSubpackage` 成功/失败/超时 4s 后静默回退，`Images.get()` 返回 null 走既有矢量兜底；浏览器无 `tt.loadSubpackage` 直接相对路径）；`server/package-check.mjs` 支持按 `game.json` 分包口径分别统计主包/分包，主包仍校验 ≤ 4 MiB、分包仅允许资源且合计 ≤ 20 MiB。
4. **字体**：P20-10 两套 woff2 子集保留在主包（0.28 MB），`tokens.js`/`theme.js` 均引用；`check:fonts` PASS（0 缺字）。

| 口径 | 文件数 | 字节 | MiB | 说明 |
|---|---:|---:|---:|---|
| 主包（`check:pack` / `pack-audit`） | 248 | 4,076,401 | 3.888 | 上限 4 MiB，余量 ~112 KiB；`.js` 2.95MB/120、`.png` 0.47MB/116、`.woff2` 0.28MB/2、`.jpg` 0.16MB/3 |
| 分包 `art` | 31 | 244,005 | 0.233 | 仅 `.png`，全部 `LAZY_SPRITES`/`ICONS` 非首屏加载 |
| 合并前（未处理 06 资产） | 1095 | ~15,014,000 | 14.32 | FAIL（P20-06 全量源/导出资产混入主包） |

证据：`evidence/check-pack.txt`、`evidence/pack-audit.json`、`evidence/assets-check.txt`、`evidence/atlas-runtime.txt`。

## 4. 门禁逐项（合流树 @ `b53a864` / 代码 @ `1587583`）

| 门禁 | 命令 | 结果 | 证据 |
|---|---|---|---|
| 构建门禁（--skip-sim） | `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 120 文件；模块图 120 文件 / 334 条本地 import，缺失 0；模拟器重编译/console 按 `--skip-sim` SKIPPED | `evidence/build-gate-skip-sim.txt` |
| 构建门禁（全量） | `node tools/build-gate.mjs` | 语法/模块图 PASS；**`[FAIL] 找不到项目窗口` / `BUILD GATE: FAIL`（exit 1）**：本环境无 `douyinide`/IDE 窗口，未伪造通过（与 P20-01/04/05/10 既有环境限制一致） | `evidence/build-gate-full.txt` |
| 文案数值 | `node tools/check_text_values.mjs` | **PASS 33 / 0** | `evidence/check-text.txt` |
| 打包裁剪 | `node server/package-check.mjs` | **PASS**：主包 248 文件 / 3.89 MB（≤4.00 MB）；分包 31 文件 / 0.23 MB（`assets/art`）；忽略规则回归 24/24 | `evidence/check-pack.txt` |
| P20-10 资产图集校验 | `node tools/assets/build_atlas.mjs --check` | **PASS**（38 帧 / 8 图集 / 7 个 9-slice） | `evidence/assets-check.txt` |
| 图集运行时/9-slice 实测 | `python3 tools/assets/verify_runtime.py` | **PASS**（`preload/frameOk/nineOk/centerAlpha` 全通过） | `evidence/atlas-runtime.txt` |
| P20 性能/降级守卫 | `node tools/checks/p20_10_guards.mjs` | **PASS**（BackdropFX 三档、模糊仅 postfx、字体/图集产物存在） | `evidence/p20-guards.txt` |
| 字体缺字 | `node tools/fonts/check_fonts.mjs` | **PASS**（1634 字符，title 56,312B / body 235,212B，合计 291,524B，缺字 0） | `evidence/check-fonts.txt` |
| 旧样式机检 | `node tools/check_old_style.mjs` | **PASS**（UI 范围旧色/旧字体/圆团/开发文字/emoji 均 0） | `evidence/check-old-style.txt` |
| P18 新内容门禁 | `python3 tools/p18_gate.py` | **PASS 22 / FAIL 0 / BLOCKED 0**（包体隔离检查主包 3.94 MB；无 WebGL 可完成一局 PASS） | `evidence/p18-gate.txt` |
| 稳定性回归（完整） | `python3 tools/regress/run.py` | **PASS 650 / 0**（20 局混合模式 + Monkey 660 次随机点击 + 连续 10 局） | `evidence/regress-full.txt` |
| P20-01 探针 | `python3 docs/handoff/P20-01/tools/probe_p20.py` | **PASS 39 / 39** | `evidence/p20-01-probe.txt`、`.json` |
| P20-04 卡牌探针 | `python3 docs/handoff/P20-04/tools/probe_p20_04.py` | **PASS 81 / 81** | `evidence/p20-04-probe.txt`、`.json` |
| P20-05 HUD 探针 | `python3 docs/handoff/P20-05/tools/probe_p20_05.py` | **PASS 39 / 39** + 随机 10 帧可读性抽检 10/10 | `evidence/p20-05-probe.txt`、`.json` |
| P20-10 快照回归 | `python3 tools/ui_snapshots/run.py` | **PASS 18 / 18**（6 屏 × 3 视口，`changed=0.0000% mean=0.000`，字体加载 serif/sans 均 true） | `evidence/snapshots.txt`、`snapshots-result.json` |
| P20-10 快照自测 | `python3 tools/ui_snapshots/run.py --self-test` | **PASS**（正常 0 差异；注入标题右移 48px 判定失败 3.6462%） | `evidence/snapshots-selftest.txt` |
| 发布门禁 CI | `node tools/release-check.mjs --skip-sim` | **PASS 5 项**（模拟器重编译/console 扫描 SKIPPED） | `evidence/release-check-ci.txt` |
| 干净 clone `npm test` | clone `p20/integration` @ `b53a864` 后 `npm test` | **PASS exit=0**（build-gate/text/assets/fonts/guards/pack/18 快照/自测） | `evidence/clean-clone-npm-test.txt` |
| 干净 clone `release:check:ci` | 同上 | **PASS exit=0**（5 项；模拟器跳过） | `evidence/clean-clone-release-check-ci.txt` |
| 包体审计 | `node tools/pack-audit.mjs` | **PASS**（主包 3.888 MB / 余量 0.112 MB / 未用素材 0 / 分包 0.233 MB） | `evidence/pack-audit.txt`、`.json` |
| 648 | — | **本轮不跑**（纯 UI 合流，按任务约定留给 P20-13 终局） | — |

快照基线说明：P20-10 合入的 18 张基线来自 p19-rc1 旧 UI；合入 P20-01/04/05 后旧基线按预期全部变化。已用 `--update` 重定基线到合流后墨海手记界面（`tools/ui_snapshots/baseline/*.png`），随后 `18/18` 逐像素 0 差异，并保留 `--self-test` 注入回退可被判定失败（非放宽阈值）。快照脚本在截图前显式等待 P20 图集加载，保证跨机确定性。

## 5. 可玩包 `ocean-playable-p20i.zip` 与离线验证

构建命令（版本取代码/集成提交 `1587583`）：
```bash
ESBUILD=<esbuild> node docs/handoff/P19-01/tools/build-playable.mjs \
  --out-dir /tmp/int5-pkg-final --version 1587583 --label "P20-INT5" \
  --from p20/integration --pkg-name ocean-playable-p20i \
  --zip-name ocean-playable-p20i.zip --minigame-zip ocean-roguelike-p20-minigame.zip
```

| 产物 | 字节数 | sha256 |
|---|---:|---|
| `/workspace/ocean-playable-p20i.zip`（桌面离线单文件包） | **2,581,432 B** | **`21ad04c2aa4d33c2b5873197d4b7d8e2dee5734d245c2731ef1b9dbd130345be`** |
| 包内 `ocean-roguelike.html` | 4,471,981 B | `6fe11710d29af296fea3f390268b4e8c2a10ad71a0c84cd74b854d58c2096256` |
| `ocean-roguelike-p20-minigame.zip`（小游戏导入包） | 2,190,251 B | `5f92e20f0515ad80d219e75cfe2cfc89e9ab3e4aa6d810374b9e2b6c7266da22` |

包内容：`ocean-roguelike.html`、`README.md`、`玩家可见更新.md`、`start-windows.bat`、`start-macos.command`（755）、`start-linux.sh`（755）。manifest 标记 `packageVersion: "P20-INT5"`、`builtFrom: "p20/integration"`、version `1587583`（`evidence/playable-manifest.json`）。

### 5.1 包内离线完整一局

命令（解压后的 zip 内 HTML 以 `file://` 离线打开；沿用 P19-11 v4 校验脚本的可通关种子 `p19firstrun5`）：
```bash
python3 verify_clean_run_v4.py --html /tmp/int5-play/ocean-playable-p20i/ocean-roguelike.html \
  --out-json docs/性能/P20-INT5/evidence/clean-run-int5.json
```

- **PASS**：`ok=true`、**`win=true`**、**`time=180.0s`**、score 11200、Lv 9、击杀 736、进化 2 次（连环炮阵 / 深渊拖网）、Boss `reef`（t=140s）、首次自然升级面板 6s、首次进化 62.1s；**0 错误、0 外网请求**（唯一请求为 `file://…/ocean-roguelike.html?seed=p19firstrun5&tlm=off`）。证据：`evidence/clean-run-int5.json`。
- 说明：默认种子 `p19firstrun` 在 145.1s 败于 Boss 窗口（0 错误），与 P19-11 报告记录一致（`evidence/clean-run-default-seed-lose.json`）；P19-11 同样改用 `p19firstrun5` 作为通关证据种子。本包离线结果与 P19-11 v4 基线数值一致（11200 分 / 180s / 736 击杀），佐证纯 UI 合流未改玩法判定/数值。
- 离线字体/图集探针：`document.fonts.check('NuChao Serif'/'NuChao Sans')` 均 true；`P20Atlas` 8 张图集全部加载成功（含 `card_epic/card_frame_epic` 与 `hud/status_poison`），0 pageerror/console error。
- 5 段截图可参考 `tools/ui_snapshots/baseline/*`（合流后 6 屏 × 3 视口重定基线，18 张 0 差异）。

## 6. `git ls-remote` 与远端状态

推送命令：`GIT_ASKPASS=<临时脚本> GIT_TERMINAL_PROMPT=0 git push -u origin p20/integration`（非 force；未推 main；未动 `p19-rc1` tag）。

推送后 `git ls-remote` 实际输出（`evidence/ls-remote-pre-report.txt`，均为远端真实 heads/tag）：
```text
372a0e95f17037bd2fb277ceecfb4155e84cb8ec	refs/heads/deliver/P20-01
da88ddec8c327a6b46565a503e45fce57ddd09ac	refs/heads/deliver/P20-03
b31ae4f4b32287a9df3c9bd41352690c13633fc5	refs/heads/deliver/P20-04
d93d80cf4beca923eea4754056a620a271363900	refs/heads/deliver/P20-05
29277caea6eda47f8447481f320be843f5114047	refs/heads/deliver/P20-06
4f84b6e15d27932d1f0d7f12af10cb7cc0e2fd33	refs/heads/deliver/P20-10
b53a8648f1c9a007a668904512dc7c210974341c	refs/heads/p20/integration
0942d678ff04946731818a468ff6f3898d7c7d56	refs/tags/p19-rc1
```
（`p19-rc1` 仍指向 annotated tag 对象 `0942d67` → commit `09c3b8a`，未动；`b53a864` 为本次证据提交；本报告作为后续 docs-only 提交推到同一 `p20/integration`，最终远端头见交付说明。）

## 7. 说明与遗留

- **完整 `build-gate`**：本环境无 `douyinide`/模拟器窗口，全量重编译步骤无法执行（输出已如实留档 `evidence/build-gate-full.txt`，未伪造 PASS）；`--skip-sim` 语法/模块图 + `p18_gate` + `regress 650/0` + 四个探针 + 全量快照 + 干净 clone 门禁覆盖运行路径，与 P20-01/04/05/10 既有口径一致。
- **P20-03 Logo**：本卡为资产+版式规格、未改 `js/**`；两枚标题 Logo SVG 保留在 `assets/ui/logo/`，未接线到运行时，为满足 4 MiB 主包预算已在 `packOptions.ignore` 中排除（不进入小游戏主包）；后续若接菜单标题再纳入包体预算。
- **P20-06 资产**：源/导出/预览/first48h/tools 全部保留在仓库；运行时仅主包图集（卡框 4 + HUD 1 + 既有 3）与分包 `assets/art` 重图。`verify_assets.py` 仍可用 `artpack-manifest.json` 复现 1703 项自检。
- **分包真机验证**：`tt.loadSubpackage('art')` 在真机的首下/弱网失败回退仍属环境 BLOCKED（无真机/AppID）；已在浏览器无该 API 路径与失败兜底路径上验证不影响流程与 650 回归。
- **648**：按要求本轮不跑；未改玩法数值/判定，离线通关结果与 P19-11 v4 基线一致。
