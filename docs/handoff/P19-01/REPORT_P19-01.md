# P19-01 交付报告：不装开发环境即可玩的离线包 + 60 秒新旧对比片

- 任务：《怒潮孤帆》P19-01「把 p18/integration4 打成用户不装开发环境就能打开的包」（D+2 硬节点）
- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`p18/integration4 @ ed41ebe`
- 交付分支：`deliver/P19-01`
- **构建 commit（包 / 两段视频 / 18 张截图同源）：`ac07c7d2f2a7b719003993ae236c2775ada328fc`**
- 交付目录：`/trae/shared/agv2_f69b6387a955e59764a8b254ba750209438f7668/P19-01/`
- 写作边界：只改打包配置与打包门禁（`project.config.json`、`server/package-check.mjs`）＋新增 `docs/handoff/P19-01/` 下的构建/采集脚本与交付文档；**未改 `js/**`、`assets/**`、`game.js` 玩法与美术代码，未改任何玩法数值**。

## 0. 一句话结论

已产出**解压后双击即可用浏览器打开的离线可玩包** `ocean-playable-p19.zip`（单文件 HTML，内联全部脚本与素材，**不需要 Node / Python / 本地服务器**），在干净目录离线实测：打开菜单 → 点击「起锚出海」→ 完整打完 3:00 一局到「撤离成功」结算，零报错、零外网请求；同时交付 60 秒新旧左右对比片 `before-after-60s.mp4`、完整首局录屏 `first-run-3min.mp4`、10 条 `玩家可见更新.md`、三视口×6 场景共 18 张截图，以及小游戏导入包 `ocean-roguelike-p19-minigame.zip`。包 / 视频 / 截图均来自同一构建 commit `ac07c7d2`。

## 1. 交付物与 sha256

| 产物 | 路径（交付目录内） | 大小 | sha256 |
|---|---|---|---|
| 可玩包（桌面离线） | `ocean-playable-p19.zip` | 2,024,337 B | `5e890346bc40bcfff52883e4c97846939db814a8954deb70fc047f16456b7a5c` |
| 小游戏导入包 | `ocean-roguelike-p19-minigame.zip` | 1,892,619 B | `59d83ec90b957e6ee4935b9b1d1155384b1d9619dd17ea2d9cb96daab5926d75` |
| 60 秒新旧对比片 | `before-after-60s.mp4` | 14,206,564 B | `c81e9b11c50390bb135d4cd1fbb2c6bbaff190b00f280ccdda06571448629877` |
| 首局完整录屏 | `first-run-3min.mp4` | 46,416,259 B | `a27c88e92890394603373f821c48ac85e016b1a4a7e757b8d0ddc63b87158a3e` |
| 玩家可见更新 10 条 | `玩家可见更新.md` | 4,520 B | `2183e565644f16182a9f948783b56627ab796b3c0ebfe86c7f6d83b180b589d6` |
| 三步启动 README | `README.md`（包内同名） | 1,505 B | `e8ea5cd093462fdf3b1c3af404cc854578381f1e0f1eeb25c115eb201277137c` |
| 三视口×6 场景截图 | `screenshots/P19-01_ac07c7d_<scene>_<WxH>.png` | 18 张 / 11 MB | 见 `SHA256SUMS` |
| 干净目录验证证据 | `evidence/clean-run-p19-01.json` | — | — |
| 采集/门禁原始记录 | `evidence/` | — | — |

- 可玩包内 HTML：`ocean-roguelike.html`，3,600,504 B，sha256 `be48a128ee4d2ecd68ef8e145b01f977d094eef200c539e8f5e7e716e2ebe2ad`。
- 已按要求复制到工作区：`/workspace/ocean-playable-p19.zip`、`/workspace/before-after-60s.mp4`、`/workspace/first-run-3min.mp4`（sha256 与上表一致）。
- 完整逐文件校验：`SHA256SUMS`（24 项：6 个顶层产物 + 18 张截图）。

## 2. 可玩包怎么做到“不装开发环境”

- 做法：把 `preview.html` 的浏览器垫片 + `game.js` 模块图（esbuild 打成单个 IIFE）+ `assets/**`（全部转 data URL 内联）合成**一个自包含 HTML**；包内附带 `start-windows.bat`、`start-macos.command`、`start-linux.sh` 与 `README.md`。
- 启动脚本只做一件事：用系统默认程序打开同目录的 `ocean-roguelike.html`，不需要 Node/Python/服务器/安装器。
- `README.md` 给出三步说明：① 解压整个 zip → ② Windows 双击 `start-windows.bat` / macOS 双击 `start-macos.command` / 直接双击 `ocean-roguelike.html` → ③ 浏览器主菜单点「起锚出海」。
- 构建脚本：`docs/handoff/P19-01/tools/build-playable.mjs`（可复跑；本次使用临时目录中的 esbuild 0.25.0，未加入仓库依赖）。
- 可玩包内已写入构建 SHA `ac07c7d2f2a7b719003993ae236c2775ada328fc`（README 与 HTML 注释）。

## 3. 干净目录实测（解压 → 进菜单 → 打完一局）

环境：Linux 无头 Chrome 157（SwiftShader），**离线上下文**，`file://` 直接打开 `/tmp/clean-machine/ocean-playable-p19/ocean-roguelike.html`（由 zip 实际解压而来）。脚本：`tools/verify_clean_run.py`（真实鼠标点击主菜单按钮 + 自动走位/选卡）。

| 检查 | 结果 |
|---|---|
| 解压后目录结构 / 可执行位 | `ocean-playable-p19/` 含 HTML、README、`玩家可见更新.md`、3 个启动脚本；`.command`/`.sh` 保留 755 |
| 启动脚本调用路径 | `start-macos.command` / `start-linux.sh` 用 mock `open`/`xdg-open` 实测传入正确 HTML 绝对路径；`start-windows.bat` 为 ASCII CRLF 一行 `start "" "%~dp0ocean-roguelike.html"`，`bash -n`/`sh -n` 语法通过 |
| 菜单加载 | `worldReady=1.43s`；主菜单可点「起锚出海」；模式 7 项（含海王试炼/每日潮汐）、船 5 艘 |
| 进局 | 真实鼠标点击「起锚出海」→ `scene=game`、`players=1` |
| 打完一局 | `scene=result`、`result=true`、`win=true`、`time=180.0s`（自动走位/选卡脚本；score 7390、Lv 8、击杀 435；局中出现 3 张契约且全拒绝、165.5s Boss `trench` 上涌；进局到结算逻辑耗时 1.29s 纯模拟） |
| 错误 / 外网 | `pageerror` 0、console error 0、`externalRequests=[]`（唯一请求是 `file://…/ocean-roguelike.html`） |
| 结论 | **PASS**（`evidence/clean-run-p19-01.json` 中 `ok=true`） |

> 限制说明（不冒充）：本环境是 Linux，无法真的在 Windows/macOS 桌面双击 `.bat`/`.command`；已通过解压后 `file://` 离线打开 + 启动脚本内容/mock 调用验证其等价路径。真实 Windows/macOS 双击交互仍建议在目标机各点一次确认。

## 4. 玩家可见更新（10 条）

见 `玩家可见更新.md`（只写玩家能看到的 10 条，每条「以前 → 现在」，不写 gate/测试数）。10 条均可在包内复现：

1. 模式入口 5 → 7（+海王试炼、每日潮汐）
2. 船只 3 → 5（+破冰号、渔火号）
3. 操作：旧 3 键/双击 → 1 摇杆 + 2 键（冲刺/风暴之眼）+ 自动充能主炮 + 键盘 WASD/Space/K
4. 升级面板：两次弹窗各选 1 → 同面板连选 2（双选 0/2）
5. 卡池扩容：12 武器/12 进化/9 被动 → 15/18/12；+4 道具、+3 类敌人
6. 潮汐契约：35/55/70 秒 献祭/重潮/静海 卡，接受改规则、拒绝零扣
7. Boss 多招预警/力竭/狂潮相位 + 精英 6 词缀
8. 同屏双人「双帆合流·潮汐弦」
9. 设置：画质自动/高/中/低 + 降低震动/降低特效 + 更清晰
10. 结算：终局层数与下一层选择 + 船熟练度成长提示 + 构筑/进化一览

对应证据：`before-after-60s.mp4` 覆盖 1/3/4/6/7/10；`first-run-3min.mp4` 自然出现 4/5/6/7/10；`screenshots/` 覆盖菜单/开局/升级/首次进化/Boss/结算；2/8/9 可在包内主菜单/设置/双人模式直接复现。

## 5. 两段视频（与包同一构建 commit）

### 5.1 `before-after-60s.mp4`

- 规格：1280×720，12fps，H.264，**60.0s / 720 帧**，14.2MB。
- 左右对比：左＝旧版 `main @ 28244a0`（本地静态服务加载其 `preview.html`），右＝当前可玩包内 HTML（`file://`）；同脚本/同视口每侧 640×360、同种子 `p19cmp`、同场景序列，逐帧合成加标题与中文说明条。
- 7 个场景（合计 60s）：主菜单/模式面板（0–10s）、开局战斗（10–20s）、升级双选（20–28s）、第 35 秒潮汐契约（28–36s）、首次进化（36–44s）、Boss 与招式预警（44–52s）、撤离结算（52–60s）。
- 采集错误：旧版 0、新版 0（`evidence/compare-capture.json`）。
- 画面中每处变化都能在可玩包内复现；片中右侧画面全部来自可玩包 HTML 本体（非仓库预览页）。

### 5.2 `first-run-3min.mp4`

- 规格：640×360，10fps，H.264，**248.3s / 2483 帧**，46.4MB。
- 流程：新鲜上下文打开可玩包 → 1.8s 主菜单 → 真实鼠标点击「起锚出海」→ 自动走位/自动选卡 → 完整 3:00 局内时钟 → 「撤离成功」结算停留 4s。**未剪死亡/结算（本局为成功撤离），无后期拼接**。
- 本局关键时间点（`evidence/first-run-meta.json`）：开局补给 6.0s；首次自然升级 39.2s；首次进化 103.6s（连环炮阵），第二次进化 129.3s（结算展示「连环炮阵 / 猎首重弩」）；契约 35/55/70s（献祭/重潮/静海，全部拒绝）；Boss 165.5s（`trench`）；180.0s 结算；score 11640、Lv 11、击杀 782；采集错误 0。
- 说明（不冒充）：这是**脚本自动试玩**录制的完整一局，不是真人手打；HUD 上本局显示为成功撤离而非死亡。视频时长 248.3s 大于 180s 局内时钟，是因为逐帧固定步长采集时把升级面板/契约停留时间与顿帧/慢动作都按实际帧保留下来了，没有加速或剪掉任何一段。

## 6. 三视口截图（18 张）

- 命名：`screenshots/P19-01_ac07c7d_<scene>_<WxH>.png`（`scene ∈ menu/start/levelup/first-evolve/boss/result`；视口 `320x568`、`390x844`、`1280x720`）。
- 全部由**可玩包解压后的 HTML** 经 `file://` 渲染，18 张均 0 报错（`evidence/screenshots-manifest.json`）。
- 内容对应：菜单（主菜单）、开局（Lv1 战斗 + 1 摇杆 2 键 HUD）、升级面板（双选 0/2 + 新武器卡「拖网」「寒潮领域」等）、首次进化（「连环炮阵」演出卡）、Boss（珊瑚礁母入场 + 红色预警扇区）、结算（撤离成功 + 终局层数/深渊续行 + 熟练度提示）。

## 7. 代码改动与门禁

| 文件 | 改动 |
|---|---|
| `project.config.json` | `packOptions.ignore` 新增根点文件规则 `{"type":"regexp","value":"^\\..*"}` 与 `node_modules`/`.vscode`/`.idea`/`.trae`/`.codex`/`.cursor`/`logs`/`test-results`/`playwright-report`/`__pycache__` 等 folder 规则；保留既有 `.git`/`.gitignore`/`server`/`tools`/`docs`/`_sim`/`preview.html`/`*.md` 等 |
| `server/package-check.mjs` | 支持 `regexp`/`prefix` 规则（regexp 值不再被路径分隔符归一化破坏）；`required` 增加根点 regexp / `node_modules` / `logs` 等；新增 24 条忽略规则回归（根点文件/开发目录必须排除、运行时文件必须保留）；双保险禁止项增加根点文件与 `node_modules`/`logs`；不再硬编码跳过目录，按真实 ignore 规则实算 |
| `docs/handoff/P19-01/**` | 玩家可见更新、README、本报告、构建脚本、截图/录屏采集脚本、干净目录验证脚本与证据 |

门禁结果：

| 检查 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**：语法 108 文件；模块图 108 文件 / 278 条 import，缺失 0（模拟器重编译/console 扫描 SKIPPED：无 `douyinide`） | `evidence/build-gate.txt` |
| `npm run check:text` | **PASS**：33 项，失败 0 | `evidence/check-text.txt` |
| `npm run check:pack` | **PASS**：忽略规则回归 **24/24**；266 文件 / **3.54 MB**（上限 4.00 MB，余量 0.46 MB） | `evidence/check-pack.txt` |
| `node tools/release-check.mjs --skip-sim` | **PASS 5/5**（跳过模拟器） | `evidence/release-check.txt` |
| `python3 tools/regress/run.py --quick` | **PASS 521 / 0**（saves/flow/env/levelup/b5/e5/d3/c4） | `evidence/regress-quick.txt` |
| 干净目录离线完整一局 | **PASS**，0 错误 / 0 外网请求 | `evidence/clean-run-p19-01.json` |
| 小游戏导入包 | 282 zip 条目（266 文件 + 目录项），266 文件 / 3.54 MB，无 `.md`/`docs`/`tools`/`.gitignore` 混入 | `ocean-roguelike-p19-minigame.zip` |

> 回归说明：本轮未改 `js/**`；另跑过全量 `tools/regress/run.py`，在 SwiftShader 环境下前序 saves/flow/env/levelup/b5/e5/d3/c4 与 20 局全部 PASS，跑到 `[5] Monkey` 阶段耗时过长被中止（中止前无 FAIL，原始日志见 `evidence/regress-full.txt`）；以 `--quick` 的 521/0 作为本轮工具改动的回归证据，P18 基线全量 650/0 记录仍在 `docs/性能/P18-INT4/`。

## 8. 阻塞 / 未验证（如实标注）

- **Windows / macOS 真机双击**：本环境为 Linux，未实际在 Windows/macOS 桌面执行 `.bat`/`.command`；已验证解压后 `file://` 离线可玩与脚本调用路径，建议在目标机各双击一次确认。
- **抖音开发者工具 / 真实 AppID / 真机**：仍缺 `douyinide` 与真实 AppID（配置保持占位 `tt0000000000000000`），`build-gate` 模拟器项为 SKIPPED；小游戏导入包可供有环境的人导入，但真机预览/上传未验证（BLOCKED）。
- **5 名新玩家真人验证**：本任务不含真人样本；`first-run` 为脚本自动试玩录制，不是真人行为数据。
- **联机**：离线可玩包不含联机服务，联机入口保持灰显，不影响单人与同屏双人。
- **定位**：本包是 P19-01 的可玩预览交付（P18 可见包），不是 P19-11 内容冻结后的最终候选；P19-02~P19-13 的改动不在本 commit 内。

## 9. 复跑命令

```bash
cd ocean-roguelike
npm run check:pack
node tools/build-gate.mjs --skip-sim
npm run check:text
node tools/release-check.mjs --skip-sim

# 构建可玩包（需要 esbuild 可执行文件；本次用临时目录 esbuild 0.25.0，未入库）
ESBUILD=/path/to/esbuild node docs/handoff/P19-01/tools/build-playable.mjs \
  --out-dir /tmp/p19-out --version ac07c7d2f2a7b719003993ae236c2775ada328fc

# 解压到干净目录并离线验证完整一局
mkdir -p /tmp/clean-machine && cd /tmp/clean-machine && unzip -q /tmp/p19-out/ocean-playable-p19.zip
cd /workspace/ocean-roguelike
python3 docs/handoff/P19-01/tools/verify_clean_run.py \
  --html /tmp/clean-machine/ocean-playable-p19/ocean-roguelike.html --out-json /tmp/clean-run.json

# 截图 / 对比片 / 首局录屏
python3 docs/handoff/P19-01/tools/capture_screens.py --html <pkg-html> --out-dir <shots> --version <SHA>
python3 docs/handoff/P19-01/tools/capture_compare.py --old-root <main-28244a0-worktree> --new-html <pkg-html> --out before-after-60s.mp4 --work /tmp/p19compare --version <SHA>
python3 docs/handoff/P19-01/tools/capture_first_run.py --html <pkg-html> --out first-run-3min.mp4 --work /tmp/p19firstrun --version <SHA>
```
