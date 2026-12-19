结论：PASS（D+1 playtest v0 已完成集成、可玩包、截屏/录屏与门禁；第二轮 01/02/03/05/08/09/17 待接入）

# P21-INT1 第一轮集成交付报告（D+1 可玩 v0）

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：tag `p20-rc2`（`5747608`，`p20/integration`）
- 集成分支：`deliver/P21-INT1`
- 集成树：`8931f09` → `344d118`（8 条分支按序 `--no-ff` 合并），外加合并后修复 `8fa5bfc`、证据提交 `bcac846`
- 说明：本轮没有修改 `js/**` 玩法数值；仅解合并冲突、统一船型持久化，并重定受 P21-06 编队变化影响的 HUD 快照基线。

## 1. 合并顺序表与 commit SHA

| 顺序 | 卡片 | 合入分支 tip SHA | merge commit SHA | 合并结果 |
|---:|---|---|---|---|
| 1 | P21-18 船坞备战（选船/初始武器） | `a2a425f` | `8931f09` (`8931f09b033bced5dc005b9c634091f57c8e7049`) | 无冲突 |
| 2 | P21-06 敌人四角色/四编队/3 新精英 | `a0b2cd7` | `5ecdea0` (`5ecdea0249e8dcbc8b3fa867b62c2b3883873750`) | 无冲突（自动合入 `js/fish.js` `js/content.js` `tools/regress/run.py`） |
| 3 | P21-07 五 Boss 二阶段/拆招 2.0 | `12e2bbf` | `1b867f9` (`1b867f93328228b193d8c9a264bc209b32b06830`) | 冲突 1 处：`tools/regress/run.py`（见 §2） |
| 4 | P21-11 暗黑第一眼/主视觉 | `b2fba47` | `57befec` (`57befeca0565c5e6c3523a968a5ad7ad0e2740b9`) | 冲突 2 处：`js/menu.js`（见 §2） |
| 5 | P21-13 UI 黑金统一（基于 11） | `7f1c989` | `32ce4ff` (`32ce4ffd184c791ed53b671e48de0a18e9174b03`) | 无冲突（其历史已含 P21-11 合并） |
| 6 | P21-12 局内画面（基于 13） | `9ffd0ef` | `6f6fb7b` (`6f6fb7b23d3a491375ed65862d9fd6cd3933584b`) | 无冲突 |
| 7 | P21-10 减法（含 3 项已实现） | `ad582c3` | `36cbc7b` (`36cbc7b60141a7619cb1827fa29658bed73550a3`) | 冲突 2 处：`js/content.js`、`js/menu.js`（见 §2） |
| 8 | P21-04 契约文案/文档（纯文本） | `ef43fd1` | `344d118` (`344d1186c7b7d6abb07e8fcfc884316cf277cf4d`) | 无冲突 |
| — | 合并后修复 | — | `8fa5bfc` (`8fa5bfc26c9a4bfa4113c1804504dad7d2f0ca51`) | 统一船型持久化 + HUD 快照基线重定 |

> 已核对：8 条分支的成果均保留，未丢弃任何一卡；未推 `main`、未推 `p20/integration`、未 force push。

## 2. 冲突与解法（均按“两边都保留语义”解决；需谁定：无）

1. **P21-07 × P21-06 — `tools/regress/run.py`**
   - 两边都在同一位置追加回归函数与 `--only` 选项。
   - 解法：同时保留 `test_p21_06` 与 `test_p21_07` 两段函数；`--only` 帮助改为 `...,p21_06,p21_07,...`；执行入口同时调用二者。
   - 验证：`regress --quick` 中 P21-06 与 P21-07 用例全部执行并通过（590/0）。

2. **P21-11 × P21-18 — `js/menu.js`**
   - P21-18 新增 `showPrep`、`openPrep()/_layoutPrep()/_prepTap()/_renderPrep()`；P21-11 新增 `showMore`、暗黑主菜单「出发/海图/船坞/手记」布局，并移除常驻入口卡/下一步条。
   - 解法：
     - `_closeModals` 同时保留 `showPrep` 与 `showMore`；
     - `_layout` 同时调用 `_layoutPrep()`、`_layoutMore()`、`_layoutEntryCards()`；保留 P21-11 的单一「出发」主按钮与手记抽屉，不恢复旧入口卡/下一步条；
     - 主按钮「出发」保持 P21-18 语义：只打开 `openPrep()`，不会直接进局；
     - 「手记」里的海王试炼/每日潮汐原返回 `'start'` 会绕过备战，改为打开 `openPrep({ from: 'entry' })`；模式选择保持先回备战确认。

3. **P21-10 × 合并树 — `js/content.js`**
   - P21-10 移除已退役的 `LEGACY_BOSS` 与不再使用的 `CONFIG` 导入；P21-06 新增 `newEliteDamageMul` 导入。
   - 解法：保留 P21-10 的移除（`grep LEGACY_BOSS` 无残留），保留 `import { newEliteDamageMul } from './enemyRoles.js'`；语法/模块图门禁均通过。

4. **P21-10 × P21-18 — `js/menu.js` 船型持久化**
   - P21-18 使用 `meta.ship`/`meta.setShip()`；P21-10 使用 `SHIP_KEY`（`nuchaogufan_ship_v1`）兼容读取与船型页写入。
   - 解法：以 `meta.ship` 为主、`SHIP_KEY` 为旧记录回退；在船型页「设为在用」、备战页选船、确认出航都双写两处；`_normalizeShip()` 回落时也同步。已验证旧档/重启后选船保持（旧档读取与持久化回归通过）。

5. **合并后快照基线**
   - `ui_snapshots` 首次对比：`hud_*` 三张 FAIL（2.9%–4.9%），其余 15 张 PASS。逐图核对为 P21-06 敌人编队改变同种子下局内实体（击杀数/鱼群构成）所致，HUD 边框/文案/布局未回退。
   - 解法：仅对 `hud` 3 个视口用合并树重拍基线；复跑 `ui_snapshots` 18/18 PASS。

## 3. 流程与可玩性验证

流程（预览页与离线包均实跑）：**主菜单（暗黑英雄船）→ 点击「出发」→ 战前备战（选船 / 初始武器）→ 确认出航 → 局内 → Esc/P 暂停（继续航行 / 回船坞）→ 撤离结算**。

- 预览页采集结果 `docs/review/p21/INT1/capture_result.json`：
  - `prep`: `showPrep=true`，5 艘船、6 个初始武器位；选中撞角船后 `selectedShip=ram`；
  - 桌面流程与移动端流程均 `paused=true, hasOverlay=true`、`scene=result, result=true`，无 console/page 错误。
  - 流程录屏结尾为验证结算，在测试脚本中将本局时钟推进到 179.8s（未改任何玩法数值/判定），结算走真实 `_finishRun`。
- 离线包解压后 `file://` 实跑（`gates/offline-package-flow.txt`）：
  `{"prep":{"showPrep":true,"scene":"menu"},"scene":{"scene":"game"},"paused":true,"result":{"scene":"result","result":true},"errs":[],"externalRequests":[]}`。
- 验收要点：
  - 暗黑电影感：主菜单英雄船主视觉、黑金面板、船坞/备战/局内均为暗色海面，无米白纸卡回归；
  - 完整旧船体模型：主菜单背景英雄船、备战 5 船选择卡、船坞、船型查看器（3 阶船体）均可见；
  - 起锚出海不跳过备战：主按钮文案「出发」点击后 `showPrep=true`，录屏中可见备战页。

## 4. 门禁输出

原始日志保存在 `docs/review/p21/INT1/gates/`（所有命令在合并树最终提交上重跑）。

### 4.1 `build-gate --skip-sim`
```text
$ node tools/build-gate.mjs --skip-sim
[1/4] 语法解析 124 个文件 通过
[2/4] 模块图 124 个文件 / 349 条本地 import，缺失 0
[3/4] 重编译 SKIPPED（--skip-sim，模拟器未验证）
[4/4] console 扫描 SKIPPED（--skip-sim）
BUILD GATE: PASS
```

### 4.2 `check:text`
```text
文案数值检查：33 项，失败 0 项。
全部与 config 一致。
```

### 4.3 `check:pack`
```text
忽略规则回归：24/24 通过（根点文件/依赖/开发目录排除，运行时文件保留）
发布包：221 文件 · 4.00 MB（主包，上限 4.00 MB）
体积构成：.js 3.10MB/124  .png 0.41MB/85  .woff2 0.28MB/2  .jpg 0.16MB/3  .json 0.05MB/4
分包：92 文件 · 1.35 MB（assets/art，独立/按需加载）
PACK CHECK: PASS（根点文件、docs/、.shots/、_sim/、tools/、server/、js.bak/、开发页与中间件均已排除）
```
> `project.config.json` 已含 `regexp ^\..*` 与 `.gitignore` 忽略规则，`server/package-check.mjs` 含 24 项忽略规则回归；本轮无需再改工具，根点文件未混入。

### 4.4 `p18_gate`
```text
P18 门禁 · 服务 http://127.0.0.1:55029
[1] 升级：单次升级单面板 / 两次选择 / 旧 bug 回归       PASS ×3
[2] 武器 / 进化矩阵 / 分支进化 / 船型                 PASS ×5
    （13/13 武器进化生效；15 武器/22 进化去向；5 船开局套件生效）
[3] 蓝图船效果 / 终局 / 契约                          PASS ×4
[4] 新模式 / 同屏双人关键流程                          PASS ×2
[5] 存档迁移（旧键/archive+career/世界档 v1→v2/坏档）  PASS ×4
[6] 无 WebGL 降级                                     PASS ×1
[7] 648 驱动可复跑 / 包体隔离                          PASS ×2（打包 313 文件，测试泄漏 0）
[8] B4 新内容数据/机制/入口                            PASS ×1
P18 门禁汇总：PASS 22 / FAIL 0 / BLOCKED 0
```

### 4.5 `test:regress --quick`
```text
$ python3 tools/regress/run.py --quick
...（含 P21-06 敌人角色/编队/新精英/双人索敌、P21-07 五 Boss 二阶段轻伤/重伤/团灭/Rush 等）
========================================================================
通过 590 项，失败 0 项
========================================================================
```

### 4.6 `ui_snapshots`
```text
PASS menu_1280x720/960x540/390x844: changed=0.0000% mean=0.000
PASS levelup_1280x720/960x540/390x844: changed=0.0000% mean≈0.006–0.009
PASS hud_1280x720/960x540/390x844: changed=0.0000% mean=0.000
PASS result_1280x720/960x540/390x844: changed≤0.0135% mean≤0.042
PASS shipyard_1280x720/960x540/390x844: changed=0.0000% mean=0.000
PASS worldmap_1280x720/960x540/390x844: changed=0.0000% mean=0.000
SNAPSHOT REGRESSION: PASS（18 张，6 屏 × 3 视口）
```

### 4.7 附加检查
```text
release-check --skip-sim: PASS（5 项；模拟器重编译/console 扫描未验证）
check_ui_clean: PASS（123 个 JS 命中 0；7 个关键界面组件接入 11/11）
```

### 4.8 未验证 / BLOCKED（如实标注）
- 模拟器重编译与模拟器 console 扫描：环境无 `douyinide`，按指定命令 `build-gate --skip-sim` 跳过，标 **未验证**。
- 真机/抖音端预览、真机性能：本轮未执行（离线桌面与浏览器无头实测均通过）。

## 5. 可玩包信息

| 产物 | 路径 | 字节数 | 文件数 | sha256 |
|---|---|---:|---:|---|
| 桌面可玩包 | `/workspace/ocean-playtest-p21-v0.zip` | **3,979,306** | **7**（另含根目录条目） | **`3c2e605bc80499aa44a089a52eb49cd1d8cbdcb588d4eb169c616e0ee0d42987`** |
| 包内单文件 HTML | `ocean-playtest-p21-v0/ocean-roguelike.html` | 6,536,679 | — | `241a339c9fc65a0ec22871fdba2a5e8c662d1039bb6150b0f73af8ff18b48d3d` |
| 小游戏导入包（附） | `/workspace/pkg-build/ocean-roguelike-p21-int1-minigame.zip` | 3,331,556 | — | `73d3bc8bcb808d74c337f73b38a3e857b50bb3a8703c40726b870cabc9168569` |

- 包含文件：`启动说明.txt`、`README.md`、`ocean-roguelike.html`、`start-windows.bat`、`start-macos.command`、`start-linux.sh`、`玩家可见更新.md`。
- 打包方式：`docs/handoff/P19-01/tools/build-playable.mjs`（version `bcac846`，label `P21-INT1 playtest v0`），追加 `启动说明.txt` 后以 UTF-8 文件名重新压缩。
- `unzip -t ocean-playtest-p21-v0.zip`：**No errors detected in compressed data**。
- 离线实测：无外网请求、无错误，主菜单→备战→局内→暂停→结算通过（见 §3）。
- 包清单：`docs/review/p21/INT1/playable-manifest.json`。

## 6. 截屏与录屏

### 6.1 截屏（1280×720，`docs/review/p21/INT1/`）
| 内容 | 文件 |
|---|---|
| 主菜单（暗黑英雄船） | `screens/menu_1280x720.png` |
| 战前备战页（5 船 + 初始武器） | `screens/prep_1280x720.png` |
| 备战选中撞角船 | `screens/prep_selected_1280x720.png` |
| 船坞 | `screens/shipyard_1280x720.png` |
| 船型查看器（完整旧船体 1→3 阶） | `screens/shipviewer_1280x720.png` |
| Boss 二阶段（珊瑚礁湖 · 珊瑚狂潮） | `screens/boss_phase2_reef_1280x720.png` |
| 局内 · 珊瑚礁湖 | `shots/battle_lagoon_1280x720.png` |
| 局内 · 冰裂海峡 | `shots/battle_strait_1280x720.png` |
| 局内 · 渔村浅滩 | `shots/battle_isles_1280x720.png` |
| 局内 · 沉船墓场（深渊） | `shots/battle_abyss_1280x720.png` |
| 局内 · 漩涡裂谷 | `shots/battle_vortex_1280x720.png` |

### 6.2 流程录屏
| 视口 | 文件 | 时长 | 内容 |
|---|---|---|---|
| 1280×720 | `flow/flow_1280x720.mp4` | 34.28s | 主菜单 → 出发 → 备战 → 选撞角船 → 确认出航 → 局内 → 暂停 → 继续 → 结算 |
| 390×844 | `flow/flow_390x844.mp4` | 21.00s | 同上（竖屏） |

- 采集脚本：`docs/review/p21/INT1/tools/capture_int1.py`；结果清单：`docs/review/p21/INT1/capture_result.json`。
- 所有截屏/录屏均来自合并后的 `deliver/P21-INT1` 树；未使用占位图。

## 7. 第二轮仍缺的卡

截至本轮 `git fetch origin`，以下卡片分支尚未出现/尚未交付，未合入本包：

| 卡片 | 状态 | 第二轮动作 |
|---|---|---|
| P21-01 | 未交付/未合入 | 交付后按序合并并复跑全部门禁 |
| P21-02 | 未交付/未合入 | 同上 |
| P21-03 | 未交付/未合入 | 同上 |
| P21-05 | 未交付/未合入 | 同上 |
| P21-08 | 未交付/未合入 | 同上 |
| P21-09 | 未交付/未合入 | 同上 |
| P21-17 | 未交付/未合入 | 同上 |

> 本轮已覆盖交付分支：P21-04/06/07/10/11/12/13/18。第二轮合并后需重跑 `build-gate --skip-sim`、`check:text`、`check:pack`、`p18_gate`、`regress --quick`、`ui_snapshots` 并重出可玩包。

## 8. 推送与仓库证据

- 分支：`deliver/P21-INT1`（从 `p20-rc2` 拉出，不推 `main`、不推 `p20/integration`，未 force push）。
- 推送方式：临时 `GIT_ASKPASS` 提供 `x-access-token` / PAT，推送后删除脚本；token 未落盘、未写入 remote URL/commit message/报告/日志。
- 推送结果：**首次成功，0 次重试，无 403**（日志 `docs/review/p21/INT1/gates/push.txt`）：

```text
 * [new branch]      HEAD -> deliver/P21-INT1
```

- `git ls-remote` 证据（日志 `docs/review/p21/INT1/gates/ls-remote.txt`）：

```text
371c1fed53a088981852c6a905a3cae2910b66a4	refs/heads/deliver/P21-INT1
28244a074c7b9d66eeaa8784973392cf43709bac	refs/heads/main
18e60419d5fd2376e642ae8be492ae32bde9933f	refs/heads/p20/integration
```

- 分支 HEAD 为报告提交 `371c1fe`（其后仅追加本次补录证据提交）；`main` 与 `p20/integration` 未被本任务修改。
