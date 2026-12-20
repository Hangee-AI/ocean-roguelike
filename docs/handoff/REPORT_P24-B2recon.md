# P24-B2recon 交付报告（B2 第二批任务书对账）

- 仓库：`Hangee-AI/ocean-roguelike`
- 基线：`93987f2acd80e11b9e83fb6747cca7e528530c55`（`deliver/P22Q-INT`，2026-12-20）
- 分支：`deliver/P24-B2-recon`（远端原本不存在该分支；已按基线本地建立）
- 对账表：`docs/review/p24/b2recon/recon.md`
- 当前门禁复核证据：`docs/review/p24/b2recon/evidence-current.txt`
- 日期：2026-12-20
- 写入边界：只新增 `docs/handoff/REPORT_P24-B2recon.md`、`docs/review/p24/b2recon/**`；未改 `js/**`、`assets/**`、`tools/**`、`project.config.json`，未动游戏数值/热文件，未 force、未推 `main` / `p20/integration`。

## 1. 结论摘要

**B2 27 项无法按原文逐条对账：原文缺失。** 已按用户规则回退查找，并把结果写死在报告与对账表中；未编造任何条款。

- `/workspace/.attachments/` 不存在，全盘无文件名含「第二批任务书_B2」的文件。
- 当前基线 `93987f2` 无 `docs/handoff/B2/`；只有未合入分支 `deliver/B2-03` / `B2-20` / `B2-22` 带有「B2 验收入口/模板/环境/证据」，其中 `deliver/B2-03:docs/handoff/B2/README.md` 明确写「仓库内没有对应的 B2 任务书或分支，本批不臆造任务 ID」，不是 27 项正文。
- `怒潮孤帆_P24_全方面升级任务书.md` 同样在仓库全部分支与历史中不存在；远端也无 `deliver/P24-B2-recon`。因此 **P24 覆盖关系无法映射卡号，本表没有一项判「被 P24 覆盖」**。
- 仓库内可回溯到 `B2-xx` 编号的只有 8 项：`B2-01/03/05/06/15/16/20/22`。其余 19 项在 `recon.md` 逐行列「未验证（缺原文）」，不猜。

可回溯 8 项的判定分布：

| 判定 | 数量 | 项号 |
|---|---:|---|
| 已满足 | 0 | — |
| 部分满足 | 4 | B2-01、B2-03、B2-20、B2-22 |
| 已完成但口径变了 | 4 | B2-05、B2-06、B2-15、B2-16 |
| 仍未做 | 0 | — |
| 被 P24 覆盖，不该重复做 | 0 | P24 原文缺失，无法映射 |
| 未验证（缺原文） | 19 | B2-02、04、07–14、17–19、21、23–27 |

**当前基线实跑（只读）**：

- `node tools/build-gate.mjs --skip-sim`：PASS（129 文件 / 370 import / 缺失 0，EXIT=0）
- `npm run check:text`：PASS（文案 34 项 / 失败 0；武器/进化单源一致性全部通过，EXIT=0）
- `node server/package-check.mjs`：PASS（226 文件 · 3.89 MB / 上限 4.00 MB，EXIT=0）
- 当前规模：武器 18 / 被动 11 / 进化 22 / 道具 15 / 海图 5；`picksPerLevel=1`
- 对比 B2 旧基线 `28244a0`：武器 12 / 被动 9 / 进化 12 / 道具 12，旧门禁 104/239、33/0、327/0、包体 255/3.15MB。

## 2. 对账表入口

完整 27 行逐项表（每行含：项号与仓库可回溯要求、判定、证据 commit/文件/报告/截图、缺口与 owner）见：

- `docs/review/p24/b2recon/recon.md`

重点行摘要：

- **B2-01 / B2-03**：交付物存在但只在 `deliver/B2-01`（`688a8ba`）、`deliver/B2-03`（`46edbcf`），当前基线没有 `docs/handoff/B1/**`、`docs/handoff/B2/**`；判「部分满足」。
- **B2-05 / B2-06**：`REPORT_P18-A1.md:3,12` 明确吸收为「单面板选 2 张」，但 P21-01 已改为「三选一单选 1 张」（`REPORT_P21-01.md:16-18,37`；`js/config.js:272`）；判「已完成但口径变了」。
- **B2-15**：旧 `js/evochain.js` 与 `check:evo` 已被 `js/codexdata.js:299`（22 条进化）+ `check_content_single_source.mjs` 取代；海豚复盘短名问题已通过 `CONFIG.weapons.dolphin.name=海豚伙伴` + `js/game.js:3741,3823-3831` 解决；判「已完成但口径变了」。
- **B2-16**：旧 12/12 矩阵只在 `deliver/B2-16`（`ccbd753`），当前为 18 武器/22 进化；判「已完成但口径变了」。
- **B2-20**：键盘/手柄/触控核心已由 P18-E4 合入（`REPORT_P18-E4.md:48-50,106-115`；`js/input_alt.js:14-20,163-207`），当前还有触控暂停（`js/game.js:353,851-868`）与 Esc/P 暂停（`js/game.js:431`）；仍缺手柄 Start 暂停、手柄断连提示、菜单/海图键盘/手柄焦点导航；判「部分满足」。
- **B2-22**：裁剪规则已合入（`project.config.json:30,38,66,70,74,86`），本轮 `check:pack` PASS 226/3.89MB；真机/GPU/抖音模拟器/真实 AppID 仍 BLOCKED（`REPORT_P22Q-14.md:77`）；判「部分满足」。

## 3. 冲突清单（B2 ↔ P24 / 当前基线）

| # | 冲突 | B2 侧 | P24 / 当前侧 | 建议以谁为准 |
|---|---|---|---|---|
| C-1 | 1.0 加不加内容 | 用户转述 B2「1.0 不加内容」；P22-Q 也执行不加内容（`docs/review/p22q/14/before-after.md:23`） | 用户转述 P24 要加 2 武器 + 4 遗物；当前相对 28244a0 已有 18 武器/22 进化/15 道具 | **以 P24 为准，但需产品书面解冻 1.0**；未解冻前按 B2 冻结；解冻后同批重跑 648/check:text/check:pack |
| C-2 | 旧基线/旧门禁数字 | 28244a0；104/239、33/0、327/0；255/3.15MB | 93987f2；129/370、34/0、809/0（报告）；226/3.89MB PASS（实跑） | **以当前基线/P24 为准**；B2 旧数字只作历史 |
| C-3 | 升级选择数量 | B2-05/06 经 P18-A1 为双选 2 张 | P21-01 起为三选一单选 1 张（`js/config.js:272`） | **以当前单选为准**，不恢复双选 |
| C-4 | 武器/进化矩阵 | B2-15/16 为 12/12、`js/evochain.js`、`check:evo` | 当前 18/22、`js/codexdata.js:299`、`check_content_single_source` | **以当前 18/22 为准**；P24 加内容后重出矩阵 |
| C-5 | 输入原型 | B2-20 是 28244a0 上 Wave 3 可丢弃原型 | P18-E4 已落地操作 2.0（1 摇杆+2 键、去双击、自动充能） | **以 P18-E4 为基础只补缺口**（手柄 Start/断连/菜单焦点），不重做原型 |
| C-6 | 包体余量 | B2-22 交付时 255/3.16MB、`.gitignore` FAIL 已修 | 当前 226/3.89MB PASS，距 4.00MB 仅 **0.11MB**；P24 还要加 2 武器 4 遗物 | **以当前门禁为准**；P24 内容开工前先定包体预算（裁剪/分包/改上限三选一） |
| C-7 | 验收入口位置 | B2-01/03 放 `docs/handoff/B1/`、`docs/handoff/B2/`（分支未合入） | 当前基线无这两个目录；P24 对账按指定落 `docs/review/p24/b2recon/` + `docs/handoff/REPORT_P24-B2recon.md` | **以 P24 新目录为准**；旧入口迁移引用，不双开 |

## 4. 仍然该补的短清单（按优先级，给主线排期）

| 优先级 | 事项 | 阻塞点/影响面 | owner |
|---|---|---|---|
| P0 | 取回 B2 与 P24 两份任务书原文，补齐 19 项未验证行并建立 P24 卡号映射 | **阻塞点**：27 项中 19 项无条款可核、P24 覆盖关系无法判定；**影响面**：R1/R2 排期与验收范围不可信，继续开发只能靠猜 | 产品/任务书提供方 |
| P0 | B2-01/B2-03 验收入口/索引合入当前基线或迁入 P24 目录 | **阻塞点**：当前基线 `docs/handoff/B1`、`docs/handoff/B2` 均不存在（实测）；**影响面**：分支 `688a8ba`/`46edbcf` 的验收登记无法从当前树追溯，B2 旧 R1/R2 证据链断 | 文档/集成 |
| P1 | B2-20 剩余输入：手柄 Start 暂停、手柄断连提示、菜单/海图键盘/手柄焦点导航 | 当前 `js/input_alt.js:163-207` 只读 axes/0,1,2,7,12-15；`js/game.js:431` 只有 Esc/P；`js/menu.js`/`js/worldmap.js` 无 keydown；无 `gamepadconnected/disconnected` 监听。影响：桌面/手柄全流程仍非无鼠标可完成 | 代码/输入 |
| P1 | B2-22 真机/GPU/性能链路 + P24 内容前包体预算 | `REPORT_P22Q-14.md:77` 真机/GPU/模拟器/AppID BLOCKED；当前包体 3.89MB/4.00MB，余量 0.11MB，P24 加 2 武器+4 遗物极可能让 `check:pack` FAIL。影响：1.0 提审与 P24 内容同时受阻 | 构建/性能/真机验收 |
| P2 | B2-16 矩阵按当前 18/22（P24 后按新数量）重出 | 旧 12/12 矩阵不在基线且已失真；影响：武器/进化验收仍引用旧表 | 审计/文档 |
| P2 | B2-15 文档/命令同步（`evochain.js`/`check:evo` → `codexdata.js`/`check:text`） | `package.json` 已无 `check:evo`；影响：新人按旧文档复跑失败 | 文档/工程 |

## 5. 口径已作废清单（B2 涉及旧数字/旧基线/旧范围，标不作数）

| # | 旧口径 | 当前事实/证据 | 处置 |
|---|---|---|---|
| O-1 | 基线 `28244a0` | 当前 `93987f2` | 作废；验收只认当前或 P24 派生提交 |
| O-2 | 门禁 `104/239`、`33/0`、`327/0` | 实跑 `129/370`、`34/0`、`check:pack PASS`；报告 regress `809/0` | 作废 |
| O-3 | 包体 `255/3.15MB` / `256/3.16MB`、`.gitignore` FAIL | 实跑 226 文件 / 3.89MB PASS；`project.config.json:30` 已忽略 `.gitignore` | 作废；4.00MB 上限仍有效 |
| O-4 | B2-05/06 双选 2 张 | P21-01 单选取代（`REPORT_P21-01.md:16-18,37`；`js/config.js:272`） | 作废 |
| O-5 | B2-15/16 的 12 武器/12 进化、`evochain.js`、`check:evo` | 18 武器/22 进化、`js/codexdata.js:299`、`check_content_single_source.mjs` | 作废 |
| O-6 | B2-20「触控无暂停 / 1280×720 BLOCKED」 | 当前已有触控暂停（`js/game.js:353,851-868`）与 1280 截图（`docs/review/p22q/11/screens/*_1280x720.png`） | 旧限制作废；仅保留手柄 Start/断连/菜单焦点缺口 |
| O-7 | 第 6 张海图 | 当前 5 图（`js/worlddata.js:45`）；P22Q-14 明示未新增第 6 图（`before-after.md:14`） | B2 第 6 图范围条款不作数 |
| O-8 | 新货币 | 当前未加新货币（`before-after.md:23`）；存档仍只有既有 `relics`（`js/meta.js:50,198-207`） | 作废 |
| O-9 | PvP 旧范围 | `BLOCKERS.md:25,138,193` `PVP-DEFER = NEEDS_DECISION / BLOCKED`；无生产 wss/ICP/鉴权，入口灰显 | 作废；除非产品另拍板上线并另立项，否则 1.0 按延期 |
| O-10 | 「1.0 不加内容」与 P24 加内容 | 直接冲突（见 C-1），当前基线已扩内容 | 已在冲突清单 C-1 处理，不静默作废；等产品拍板 |

## 6. 交付与边界

- 交付文件：
  - `docs/handoff/REPORT_P24-B2recon.md`（本文件）
  - `docs/review/p24/b2recon/recon.md`（27 行对账表 + 三张清单）
  - `docs/review/p24/b2recon/evidence-current.txt`（当前基线只读复核原始摘要与 B2 分支元数据）
- 未改游戏代码/数值/热文件；未碰 `_sim/freeze`；未推送 `main` / `p20/integration`，未 force。
- token 仅用于进程环境变量与临时 `GIT_ASKPASS`（已删除），未写入仓库、remote、commit、报告或日志。
- 仍待补：B2 任务书原文、P24 任务书原文；补齐后本报告与 `recon.md` 的 19 行未验证项应重跑对账。
