# P18-PKG 真机预检包 · 交付报告

- 任务：P18-PKG「真机预检包」——可直接导入抖音开发者工具的包 + 可照做的真机测试清单
- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`（401，按约定走 bundle，token 未写入任何文件）
- 基线：`P18-B6R.bundle`（`deliver/P18-B6R` @ `f45769e`，父 `6bbb2e3` = `p18/integration` 代码最终态）
- 交付分支：`deliver/P18-PKG`
- 写入边界：只改打包配置（`project.config.json`、`game.json`）、打包门禁（`server/package-check.mjs`）与文档；**未改 `js/**` / `game.js` / `assets/**` 玩法与美术代码**
- 交付目录：`/trae/shared/agv2_f69b6387a955e59764a8b254ba750209438f7668/P18-PKG/`

## 0. 一句话结论

已产出可直接解压导入抖音开发者工具的 `ocean-roguelike-P18-PKG.zip`（257 文件 / 3,460,142 B = 3.300 MiB，≤4 MiB，`check:pack` PASS），并补齐根点文件/`node_modules` 等打包忽略与回归；`build-gate --skip-sim`、`check:text 33/0`、`server 测试`、`check:pack`、`release:check --skip-sim` 全 PASS，发布产物浏览器冒烟（正常 + 无 WebGL/断网）通过。  
**真机预览/扫码/上传仍被占位 AppID `tt0000000000000000` 阻断**（本环境也无 `douyinide`），清单里已逐条标注哪些步骤必须 AppID、无 AppID 能测到哪一步。  
**基线 `P18-B6R` 未合入 P18-B1（海王试炼+每日潮汐）、P18-A6（契约）、P18-A7（终局三层）、P18-C4（双人合流）**；清单按 12 项逐条给出「怎么看/算过/算不过」，其中这 5 项明确标为「本包算不过（未合入，不是环境问题）」。

## 1. 改了什么

| 文件 | 改动 | 原因 |
|---|---|---|
| `project.config.json` | ① `packOptions.ignore` 新增根点文件规则 `{"type":"regexp","value":"^\\\\..*"}`；② 新增 `folder` 忽略：`node_modules`、`.vscode`、`.idea`、`.trae`、`.codex`、`.cursor`、`logs`、`test-results`、`playwright-report`、`__pycache__`；③ 保留原有 `.git`（folder+file）、`.gitignore`、`.venv`、`server`、`tools`、`docs`、`_sim`、`preview.html`、`_sim_harness.html`、`blockers.json`、`*.md` 等；④ 配置格式化为可读 JSON；⑤ `description` 改为「怒潮孤帆 · 抖音小游戏」；`appid` 仍为占位 `tt0000000000000000`（不得写真实密钥/AppID 入库） | 修「`check:pack` `.gitignore`/根点文件混入」及依赖/测试夹具/文档误入包；让开发目录即使带 `.gitignore`、`.env`、`.DS_Store`、`.vscode`、`node_modules`、`.venv` 也不会被抖音打包器收进包 |
| `server/package-check.mjs` | ① 规则匹配支持 `regexp` / `prefix`（且 `regexp` 值不再被路径分隔符归一化破坏）；② `required` 增加 `regexp ^\..*`、`folder node_modules`；③ 新增忽略规则回归（`.gitignore/.env/.DS_Store/.vscode/.venv/node_modules/server/docs/tools/_sim/preview/blockers` 必须忽略，`js/game.js/assets/keyart.jpg/game.js/game.json/project.config.json` 必须保留）；④ walk 不再硬编码跳过 `.git`/`node_modules`，改由 ignore 规则实算；⑤ 禁止项补齐 `node_modules/`、`blockers.json`；新增「发布包混入点文件/点目录」双保险 | 防止忽略规则回归；让门禁按真实打包规则算包体，而不是靠脚本豁免 |
| `game.json` | `networkTimeout` 补 `connectSocket: 15000`（`request: 10000` 保留；横屏 `deviceOrientation: landscape`、`showStatusBar: false` 核对无误） | 真机联机断网/重连时有明确连接超时；其余字段已满足抖音小游戏导入与横屏真机预览要求，未发现阻断项 |
| `docs/handoff/P18-PKG/真机测试清单.md` | 新增 12 项 P18 验收清单（首屏 3 秒、1 摇杆 2 键、升级单面板双选、五船规则、Boss 预警、海王试炼、每日潮汐、契约、终局三层、双人合流、低端机降级、断网），每项给「怎么看 / 算过 / 算不过」+ 是否需要 AppID + 本包状态；含 30 分钟时间表与回填表 | 让没参与开发的人 30 分钟内照着跑完 |
| `docs/handoff/P18-PKG/包体清单.md` + `pack-manifest.json` | 实测文件数/字节/MiB/gzip、体积与目录构成、Top 20、超 4MB 项、分包候选、忽略核验、交付包 sha256 | 包体实测与可导入包清单 |

> 未改：`js/**`、`assets/**`、`game.js`、`package.json`、`preview.html`、`_sim_harness.html`、`tools/build-gate.mjs`、`tools/check_text_values.mjs`、`tools/release-check.mjs` 等均保持基线原样。

## 2. 导入路径与配置核验

- **导入方式**：解压 `ocean-roguelike-P18-PKG.zip` → 抖音开发者工具「导入项目」选解压出的 `ocean-roguelike-P18-PKG/`（根下有 `game.js`、`game.json`、`project.config.json`、`js/`、`assets/`）。
- **关键字段**：`compileType: "game"`（小游戏）、`libVersion: "latest"`、`setting.es6=true`、`setting.minified=true`、`urlCheck=false`；`game.json` 横屏 + 隐藏状态栏 + request/connectSocket 超时。
- **AppID**：`appid` 仍为占位 `tt0000000000000000`。**真机预览二维码、真机冷启动、真机触控/性能/断网必须替换为真实 AppID**；无 AppID 时可导入、看模拟器主菜单（可能报 `appid 不存在，请检查`），或使用 `ocean-roguelike-P18-PKG-desktop-preview.zip` 在浏览器 `preview.html` 做桌面预检。
- **不会进包的目录/文件**（`check:pack` 实算 + 白名单验证）：`.git`、`.gitignore`、`.venv`、`node_modules`、`server/`（含测试夹具）、`tools/`（含回归/仿真）、`docs/`、`_sim/`、`preview.html`、`_sim_harness.html`、`blockers.json`、`*.md`、`.shots/`、`log/`、`js.bak-20261202/`、`assets/sprites/fx_hit_1~3.png`；主包只允许 `js/**`、`assets/**` 与根文件 `game.js`/`game.json`/`project.config.json`/`package.json`。
- **入口兼容性说明**：本包未改 `js/**`；`game.js` 通过 `import { WorldGame } from './js/worldgame.js'` 启动，ES Module 由抖音开发者工具编译（`es6: true`）。桌面 `preview.html` 已实测可进局；真机由抖音工具编译后运行，需真实 AppID 才能最终确认。

## 3. 包体实测

- 主包：**257 文件 / 3,460,142 B = 3.300 MiB（3.46 MB）/ gzip 1.802 MiB**；上限 4 MiB，余量 **0.700 MiB（734,162 B）**，占用 **82.50%**。
- **超 4MB 项：0 个**（最大单文件 `js/game.js` 377,867 B / 369 KiB）；总量未超 4MB。
- 构成：`.js` 101 文件 2.197 MiB / `.png` 148 文件 0.871 MiB / `.jpg` 3 文件 0.228 MiB / 其余 0.004 MiB。
- 分包候选（仅候选，本次不启用）：`assets/codex/ + assets/covers/ + assets/boss/` 共 31 文件 / 334,780 B / 0.319 MiB，全部懒加载（`pack-audit --split-preview` 校验 `lazyOnly=true`），拆后主包 2.981 MiB（226 文件）；备选 `assets/icons/` 89 文件 0.223 MiB。
- 可导入 zip：`ocean-roguelike-P18-PKG.zip` 1,913,856 B（sha256 `5f7a6522…0172d6ad`）；无 AppID 桌面走查 zip：`ocean-roguelike-P18-PKG-desktop-preview.zip` 1,944,003 B（仅多 `preview.html`，已被打包规则排除，sha256 `78b8e8de…2f38dc8`）。
- 完整逐文件清单见同目录 `包体清单.md` / `pack-manifest.json`。

## 4. 门禁与实测结果

| 检查 | 命令/方式 | 结果 |
|---|---|---|
| 语法/模块图 | `node tools/build-gate.mjs --skip-sim` | **PASS**：101 文件语法通过；101 文件 / 237 条本地 import，缺失 0（模拟器重编译/console 扫描 SKIPPED：无 `douyinide`） |
| 文案数值 | `npm run check:text` | **PASS**：33 项，失败 0 |
| server 测试 | `node --test server/test/*.test.mjs`（经 `release-check`） | **PASS** |
| 打包裁剪 | `npm run check:pack` | **PASS**：257 文件 / 3.30 MB；忽略规则回归全过；`PACK CHECK: PASS` |
| 发布检查（CI） | `node tools/release-check.mjs --skip-sim` | **PASS 5/5**（跳过模拟器） |
| 包体审计 | `node tools/pack-audit.mjs --split-preview` | **PASS**：主包 3.299 MB，分包候选 0.319 MB 全懒加载，未用素材 0 |
| 发布产物冒烟（正常） | `tools/pack-audit.mjs --stage /tmp/p18-stage --with-preview` + `tools/perf/p18_d3_pack_smoke.py` | **PASS**：场景 `game`，图像 107/118 就绪，请求 211 次全部在包内，0 错误，无 404/越界请求 |
| 发布产物冒烟（断网+无 WebGL） | 同上第 2 用例 | **PASS**：`scene=game`，2D 海面兜底 `fallback=true`，`tier=low`，画面非黑（lum 89.2），0 错误 |
| 桌面主菜单/一键进局 | Playwright 实测 `preview.html`（1280×720） | 主菜单可点 **2.45s**（headless SwiftShader 参考值）；「起锚出海」**1 次点击**进入 `scene=game`，0 错误 |
| 抖音 IDE 模拟器/真机 | — | **BLOCKED**：本环境无 `douyinide`、无真实 AppID；需在有工具+真实 AppID 的机器执行清单 |
| `tools/dead_audit.mjs`（附加） | `node tools/dead_audit.mjs` | 既有 FAIL（2 项：`js/content.js` 的 `LEGACY_BOSS`），由 B3 合流引入，**非本次改动**；`LEGACY_BOSS` 属玩法代码，不在 P18-PKG 写入边界，未修，留主线处理 |

## 5. 12 项 P18 验收项在本基线的覆盖

| # | 验收项 | 本包是否包含 | 说明 |
|---|---|---|---|
| 1 | 首屏 3 秒 | ✅ 包含 | 桌面实测 2.45s；真机冷启动需真实 AppID（★） |
| 2 | 1 摇杆 2 键 | ✅ 包含（P18-E4） | 默认 streamlined：冲刺 + 风暴之眼，穿甲炮自动充能、去双击 |
| 3 | 升级单面板双选 | ✅ 包含（P18-A1） | `picksPerLevel=2`，同一面板选满 2 张关闭 |
| 4 | 五船规则 | ✅ 包含（P18-A5） | 3 基础船 + 2 蓝图船（破冰号/渔火号需解锁并「设为在用」） |
| 5 | Boss 预警 | ✅ 包含（P18-B3） | 五海域 BOSS 预警/狂潮相位/力竭窗口/屏外指向；2:37 上涌预告 |
| 6 | 海王试炼 | ❌ **未合入（依赖 P18-B1）** | 模式列表仅 5 行，无此入口 → 清单判定「算不过（未合入）」 |
| 7 | 每日潮汐 | ❌ **未合入（依赖 P18-B1）** | 同上；主菜单「今日/最佳」不是该模式 |
| 8 | 契约 | ❌ **未合入（依赖 P18-A6，含 B2R）** | 局内无重潮/静海/献祭契约卡面 → 「算不过（未合入）」 |
| 9 | 终局三层 | ❌ **未合入（依赖 P18-A7）** | 结算页无「深渊续行/海眼」；现有「五海域终局 BOSS」是另一功能 |
| 10 | 双人合流 | ❌ **未合入（依赖 P18-C4）** | 现有同屏双人（缆绳/救援）可玩，但无「双帆合流·潮汐弦」 |
| 11 | 低端机降级 | ✅ 包含（P18-E5 + P18-D3） | 高/中/低/自动四档、低端自动分级、慢帧自动降级、降低震动/特效 |
| 12 | 断网 | ✅ 行为包含（降级链路） | 单机不受影响、联机入口灰显/未连接提示；**发布口径缺口**：本包未注入生产联机地址，`js/net/endpoint.js` 仍含开发默认 `ws://127.0.0.1:8787/ws`（P0-2 未收口） |

> 未合入 5 项均已按基线事实写入 `真机测试清单.md`：测试员按步骤确认入口不存在后直接记「算不过（未合入）」，不会误判成手机/工具问题。后续若合入 B1/A6/A7/C4，需重新出包并按清单同项复测。

## 6. 未收口 / 阻塞（如实记录）

1. **真实 AppID 缺失**：`project.config.json` 仍为占位 `tt0000000000000000`；无真实 AppID 无法生成真机预览码、无法真机冷启动/触控/性能/飞行模式验收，也无法上传。配置替换与验证由发布负责人执行（不要把真实 AppID/秘钥写进仓库或报告）。
2. **无 `douyinide` 环境**：本环境无法执行模拟器重编译与 console 扫描；`build-gate --skip-sim`、发布产物浏览器冒烟已通过，模拟器/真机步骤留给有 IDE 的机器。
3. **未合入功能 5 项**：B1（海王试炼+每日潮汐）、A6（三契约，含 B2R）、A7（三层终局）、C4（双人合流）均不在 `deliver/P18-B6R` 基线；清单已标注「算不过（未合入）」。合并后需重跑 `check:pack` 并复测清单。
4. **断网发布口径（P0-2）**：`js/net/endpoint.js` 内含开发默认 `ws://127.0.0.1:8787/ws`，`game.js` 未在入口注入 `globalThis.__NET_ENV='production'`；真机上联机大厅会走本地地址连接失败并显示连接中/重连中，单机不受影响。按「发布包无 127.0.0.1 / 无 ws://」的严格口径本包未达标；需由玩法/构建 owner 处理（不在本卡写入边界）。
5. **分包未启用**：主包 3.300 MiB ≤ 4 MiB，未写 `subpackages`；候选方案见 `包体清单.md` §5。
6. **既有 `dead_audit` FAIL**：`js/content.js` 的 `LEGACY_BOSS`（B3 合流引入）未在本次处理。

## 7. 交付物

共享目录 `/trae/shared/agv2_f69b6387a955e59764a8b254ba750209438f7668/P18-PKG/`：

- `P18-PKG.bundle` —— `deliver/P18-PKG` 全部分支提交（基于 `deliver/P18-B6R @ f45769e`）
- `REPORT.md` —— 本报告
- `包体清单.md` + `pack-manifest.json` —— 实测包体与逐文件 sha256
- `真机测试清单.md` —— 12 项验收清单（30 分钟可执行）
- `ocean-roguelike-P18-PKG.zip` —— 可导入真机包（257 发布文件）
- `ocean-roguelike-P18-PKG-desktop-preview.zip` —— 无 AppID 桌面预检包（257 + preview.html）
- `evidence/` —— 门禁原始输出与发布产物冒烟 JSON
- `SHA256SUMS` —— 上述文件校验和
