# P21-16 收尾（5 人盲测材料 + 前后对比册）· 交付报告

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：`deliver/P21-INT1` @ `0a5ed24cf4b6a8d47e364568264eb64140ca916d`（CAL 合入的最终树）
- 分支：`deliver/P21-16-pack`
- 范围：只做玩家盲测材料、对比册与证据；**不改 `js/**`、`assets/**`、`tools/**`、`project.config.json`、平衡数值与可玩包内容**（可玩包按基线树重建引用）。
- 证据目录：`docs/review/p21/16pack/`
- 结论：材料已装成 `P21-playtest-kit/` 并可离线使用；对比册 7 组 HTML+PNG 完成；真人测试仍未开始（5 名玩家 0/5、真机录屏 0/10，BLOCKED）。

---

## 1. 交付文件清单与 sha256

### 1.1 `P21-playtest-kit/`（并打成 `P21-playtest-kit.zip`）

| 文件 | 字节 | sha256 |
|---|---:|---|
| `P21-playtest-kit/ocean-playtest-p21-v0.zip` | 4,014,615 | `1c23233dec33f4ff1395a656cb6d2bd9f57fc4ccfaac0b2a699031b381d193a3` |
| `P21-playtest-kit/01-招募话术-135字.txt` | 388 | `471c4cfb182560e8b263ce51103e46f21d54d4cb34e5564a3f6029b20e93d91b` |
| `P21-playtest-kit/02-玩家须知-一页.md` | 1,582 | `75144448719c34c3bc7a7c64d63466e88ddb050cda38022c002a26561e59a22a` |
| `P21-playtest-kit/03-第一眼问卷-5项.md` | 1,777 | `98843807d7df65cc5e68d345f2bce53e64e4ea3c9850fa0baffb7e0312d32c16` |
| `P21-playtest-kit/04-两局体验问卷.md` | 2,202 | `c70d1d85ba4a3cc8eb46cde925257b4721bd0b831ea0467ebda99fea8c967142` |
| `P21-playtest-kit/05-主持人单页流程-30分钟.md` | 3,306 | `a7fdb6e2a64d63f6c5be0fe3eff104aec57b56659f96c1d5e40cabe318628cb6` |
| `P21-playtest-kit/06-记录表.csv` | 367 | `bafe28d58c3193176a764f16b450ada030a1be73f3582630201154474a9c5650` |
| `P21-playtest-kit/README.md` | 1,924 | `3ca61625cd0e6ea9ac6f145fdcf54bdd52b0e072438768f869273b26f7a20b06` |
| `P21-playtest-kit.zip`（外层） | 4,022,540 | `7e9840272d7fba57604cc0ccea60076cb50691496ecefc82b9d3b237359e6736` |

包内清单：`docs/review/p21/16pack/kit-sha256.txt`（校验脚本 `tools/verify_pack.py`）。

### 1.2 前后对比册 `docs/review/p21/compare/`

| 文件 | 字节 | 说明 |
|---|---:|---|
| `docs/review/p21/compare/index.html` | 1,348,704 | 单页离线 HTML；7 组三栏 × 3 图 = 21 张图全部内嵌 `data:image/jpeg;base64`，无外链图片；sha256 `568b3b32efadc1012890e099d908bc1536aef14db742745e2d77d2bf7725daa0` |
| `docs/review/p21/compare/P21-compare.png` | 2,685,943 | 1720×4579 全页 PNG；sha256 `ba4cd3a163dd3bd6caf0dc17aa7699ddab05491c60f55741d79db25a67e7e2be` |

对比册 7 组：主菜单、战前备战、升级三选一、船体改造、潮涌激活、Boss 二阶段、海王试炼；三栏为 **P19/P20 旧版**（仓库历史图，不重画）/ **P21 前**（`p20-rc2` @ `5747608` 同机位重新采集）/ **P21 后**（`0a5ed24` 同机位实跑）。每组下方按「这轮改了哪几处」一行一句列出改动。离线检查见 `docs/review/p21/16pack/compare-check.json`（`groups=7, imgs=21, imgDataUri=21, externalImgRefs=0`）。

### 1.3 文档更新

- 从 `deliver/P21-16-prep`（`f0ca508`）合入：`docs/handoff/P21-PLAYTEST-KIT.md`、`P21-FUN-REPORT-TEMPLATE.md`、`P21-RECRUIT-ONEPAGER.md`、`docs/review/p21/16/README.md`（仅文档）。
- 新增：`docs/handoff/REPORT_P21-16-PACK.md`（本报告）。
- 更新：手册/模板/招募页/证据 README 的状态与 v1.1 口径（见 §2）。

---

## 2. 手册口径核对（任务书 v1.1）

已把 `docs/handoff/P21-PLAYTEST-KIT.md` 修订为 v1.1，并在 §0.1 增加任务书 v1.1 对照表；`P21-FUN-REPORT-TEMPLATE.md` 同步判定线。

| 口径项 | 任务书 v1.1 | 手册改动 | 基线代码核对（只读，未改） |
|---|---|---|---|
| 一局升级次数 | 8–10 次 | §0.1 新增观察项 | 正确 |
| 每次升级 | 单选 1 张 | §0.1 新增；§6.2 #2 口径按单选 | `js/config.js:272` `picksPerLevel: 1` |
| 奇遇 | 每局 1–2 次 | §0.1 新增 | `js/game.js:2453-2454`（seq 3 必出；seq 7 60%） |
| 首升级 | ≤25s | §6.2 #2 由 30s 改为 25s；模板同步 | `js/config.js:572` `firstUpgrade: [5, 25]` |
| 首进化 | ≤80s | §6.2 #3 由「120s 内且中位 80–110s」改为「80s 内且中位 ≤80s」；模板同步 | `js/config.js:574` `firstEvolution: [45, 80]`；CAL 首进化中位 65.02s |
| Boss 二阶段 | 50–60% 血量 | §0.1 新增观察项 | `js/bossPhase2.js:5,18,31,44,57` 阈值 56/54/57/53/52% |
| 船体改造 | 8 件；第 3/7 次升级出现 | §0.1 新增观察项 | `js/config.js:761` `slots:[3,7]`；`js/codexdata.js:412` 8 件 `HULL_MOD_ORDER` |
| 契约 | 8 个；开局三选一 | §0.1 新增观察项；记录表增加「每局契约」 | **基线代码仍为 3 张**（`js/contracts.js:25`），P21-04 只合入文案/规格未接线；按纪律未改代码，见 §5 |
| 潮涌 | 10 杀触发 | §0.1 新增观察项 | **CAL 配置为 9**（`js/config.js:1008` `threshold: 9`，REPORT_P21-CAL 记录 10→9）；按任务书手册写 10，见 §5 |

记录表已可直接填写：`P21-playtest-kit/06-记录表.csv`（P1–P5；每局流派/契约/是否通关/首升级秒数/首进化秒数/是否注意潮涌/记得的瞬间/想不想再来；UTF-8 BOM，Excel 可直接打开）。

---

## 3. 验收结果与可玩包哈希说明

### 3.1 验收结果（`docs/review/p21/16pack/pack-verify.json`，`pass: true`）

- **zip 能解开**：内层 zip `zipfile.testzip()` = `None`；`unzip -t` 输出 `No errors detected`；7 文件 + 根目录条目（`启动说明.txt`、`README.md`、`ocean-roguelike.html`、`start-windows.bat`、`start-macos.command`、`start-linux.sh`、`玩家可见更新.md`）。
- **包内 HTML sha256**：`972d92429c64ba20fcc6ca155e2c9d1c8f2d64ffe58b8d6aa04ed260d7280539`（6,657,240 B），与 `docs/review/p21/INT2/playable-manifest-cal.json` 完全一致。
- **HTML 离线可看**：解压后 `file://` 用 Chrome 打开，`scene=menu`，按钮 `start/world/shipyard/more`；点击「出发」`showPrep=true, ships=5`；`errors=[]`，`externalRequests=[]`；实拍 `docs/review/p21/16pack/offline_menu_check.png`。
- **外层 kit zip**：`unzip -t` 通过（9 条含目录，8 文件 + 目录）；sha256 见 §1.1。
- **对比册离线**：`index.html` 21 张图全部 data URI、0 外链；PNG 1720×4579 已渲染并由人工目视核对 7 组排版与中文字体。

### 3.2 可玩包容器 sha256 与任务给定值的差异（如实记录，不伪造）

任务给定原包信息：`4,014,414 B / 7 文件 / sha256 fcff46b9a4cffda9cf09fe84cfb3574d6324d030d118ac617b9b3e1df56f991b`。该 zip 文件不在仓库任何分支/对象中，也不在本任务沙箱内；按任务要求从 `deliver/P21-INT1` @ `0a5ed24` 用既有构建脚本 `docs/handoff/P19-01/tools/build-playable.mjs`（esbuild 0.25.0，version `ddb7d87`，label `P21-INT2+CAL playtest v0 完整版`）重建：

- 包内单文件 HTML 字节数与 sha256 **与既有清单一致**（6,657,240 B / `972d9242…80539`），说明可玩内容完全一致；
- 外层 zip 容器因缺少上一轮生成的 `启动说明.txt` 原文与文件时间戳，无法逐字节复现原容器哈希：本次重写 `启动说明.txt`（含包版本、启动步骤、CAL 648 结果与离线三局信息）并用 UTF-8 文件名标志重新压缩，得到 `4,014,615 B / 1c23233dec33f4ff1395a656cb6d2bd9f57fc4ccfaac0b2a699031b381d193a3`。
- 如验收必须使用原容器 `fcff46b9…`，需由上一轮环境提供原 `ocean-playtest-p21-v0.zip` 原件；本报告不把重建容器冒充原哈希。

---

## 4. 与既有 kit（`deliver/P21-16-prep`）的差异

| 项 | 既有 kit（prep） | 本次 16-pack |
|---|---|---|
| 可玩包 | 缺构建包（BLOCKED） | 已放入按基线重建的 `ocean-playtest-p21-v0.zip`（包内 HTML 哈希对齐既有清单） |
| 发给玩家的材料 | 只有手册/模板/招募长页 | 新增 `01-招募话术-135字.txt`、`02-玩家须知-一页.md`、`03-第一眼问卷-5项.md`、`04-两局体验问卷.md` |
| 主持人现场材料 | 手册 408 行需翻页 | 新增 `05-主持人单页流程-30分钟.md`（30 分钟时间轴 + 红线话术 + 开测核对）、`06-记录表.csv`（P1–P5 可直接填） |
| 手册口径 | v1.0（首升级 30s、首进化 120s/中位 80–110s、无 8 升级/单选/奇遇/改造/契约/潮涌/Boss 二阶段表） | v1.1：按任务书 v1.1 逐项对齐（§0.1 + §4.1 + §6.2）；报告模板同步 |
| 记录字段 | 无每局流派/契约/是否通关/是否注意潮涌 | 手册 §4.1/§5 与 `06-记录表.csv` 均补齐 |
| 证据与对比 | 无对比册/截图 | 新增 `docs/review/p21/compare/index.html` + `P21-compare.png`（7 组三栏）；`docs/review/p21/16pack/` 存全部截图/脚本/校验 |

未改：`js/**`、`assets/**`、`tools/**`、`project.config.json`、平衡数值、可玩包内容（仅按基线树重建引用）；未推 `main` / `p20/integration`；未 force push。

---

## 5. 仍然缺什么 / BLOCKED

| 项 | 状态 | 说明 |
|---|---|---|
| 5 名真人测试者 P1–P5 | **BLOCKED** | 未招募、未测试、无任何评分/原话；0/5 |
| 真机录屏/录音 | **BLOCKED** | 0/10 局；需按 `docs/review/p21/16/README.md` 命名归档 |
| 第一眼 A/B 映射与当场所用素材 | 待测试侧执行 | 素材可取 `docs/review/p21/compare/`；每场左右映射需主持人按 P 编号登记，不预填 |
| 激励金额/形式 | 待用户确认 | 手册中为 `¥___` 占位，未擅自设定 |
| `docs/handoff/P21-fun-report.md` | 未生成 | 已有空白模板；真测后填，缺数据写 `BLOCKED` |
| 24h 返修与 ≥3 人复测 | 未触发 | 仅在真测 FAIL 后按手册 §7 执行 |
| 原可玩包容器原件 | **缺** | 原 `4,014,414 B / fcff46b9…` zip 不在仓库/环境；当前为同内容重建容器 `1c23233…`（见 §3.2） |
| 任务书 v1.1 与基线代码两处口径差 | 已记录，未改代码 | ① 契约：任务书为 8 契约开局三选一，基线 `js/contracts.js` 仍 3 契约、无开局三选一（P21-04 仅文档规格）；② 潮涌：任务书 10 杀，基线 CAL `js/config.js:1008` 为 9 杀。按纪律不顺手改代码，待主线决定 |

---

## 6. 关键命令与证据路径

- 截图采集：`python3 docs/review/p21/16pack/tools/capture_compare.py --root . --out docs/review/p21/16pack/shots/p21_after --variant after`；`--root /tmp/pre21`（`p20-rc2` worktree）`--variant before`。
- 对比册生成：`python3 docs/review/p21/16pack/tools/build_compare_html.py`（产出 `docs/review/p21/compare/index.html`、`P21-compare.png`）。
- 打包验收：`python3 docs/review/p21/16pack/tools/verify_pack.py`（产出 `docs/review/p21/16pack/pack-verify.json`、`kit-sha256.txt`、`offline_menu_check.png`）。
- 对比册检查：`docs/review/p21/16pack/compare-check.json`。
- 旧版图来源：`docs/review/p21/16pack/shots/old-sources.json`（P20-01 old、P20-07 shipviewer、P20-04 levelup、P19-01 boss、P19-INT2 bossrush_open）。

## 7. 推送

- 分支：`deliver/P21-16-pack`；非 force；未推 `main` / `p20/integration`。
- 主交付提交：`67c7774217533958f445a3e2d565ab7e0f4b0f2b`（`docs(P21-16): 盲测材料包与 P21 前后对比册`）。
- 推送：首次成功、0 次重试、无 403（`docs/review/p21/16pack/push.txt`）：
  `* [new branch] HEAD -> deliver/P21-16-pack`。
- `git ls-remote`（`docs/review/p21/16pack/ls-remote.txt`）：
  `67c7774217533958f445a3e2d565ab7e0f4b0f2b refs/heads/deliver/P21-16-pack`；
  `main` 仍为 `28244a0…`，`p20/integration` 仍为 `18e6041…`。
- `git remote -v` 不含 token；`credential.helper` 已 unset；临时 `GIT_ASKPASS` 脚本已删除。
- PAT 仅通过进程环境变量 + 临时 `GIT_ASKPASS` 使用；未落盘、未写入 commit message / remote URL / 报告 / 日志。
