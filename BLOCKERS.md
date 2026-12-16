# 《怒潮孤帆》P18-D5 发布阻塞清单（BLOCKERS）

> 基准：`main @ 28244a074c7b9d66eeaa8784973392cf43709bac`（2026-12-15 快照；P18 各分支尚未合入 main）
> 整理日期：2026-12-17　分支：`deliver/P18-D5`（只写文档/模板，未改 `js/**`、`project.config.json`、构建脚本）
> 同源机器可读清单：`blockers.json`（字段与本文一致，便于门禁/看板读取）
> 图例：`BLOCKED`=当前环境/资源不足，无法执行；`PARTIAL`=有部分证据但验收未完成；`OPEN`=工程内待修；`NEEDS_DECISION`=需产品拍板后才能确定路径。
> 级别：**P0/R2 阻断**=不解决不能提审或无法验证；**P1**=影响转化/口碑/验收；**P2**=优化/补齐。**内部走查、AI 模拟、脚本数据均不替代真人/真机。**

---

## 0. 一页总表（R2 发布阻塞与 P18 已知 BLOCKED）

| ID | 阻塞项 | 状态 | 进度/现状 | 级别 | 建议 owner | 解锁条件（摘要） | 来源 |
|---|---|---|---|---|---|---|---|
| `APPID-REAL` | 真实 AppID 与可运行验证环境 | BLOCKED | 占位 `tt0000000000000000`；平台账号下无可用 AppID | P0 | 运营主体 + 发布负责人 | 开放平台注册/认证→提供真实 AppID→替换配置→`build-gate --pack`→真机冷启动 | `project.config.json:1`、`RELEASE-GAP.md` P0-1、`docs/release/资质与备案清单.md` D2 |
| `DEVICE-ANDROID` | Android 中端/低端真机矩阵 | BLOCKED | 0 台；仅 headless/SwiftShader 浏览器 | P0 | 测试/设备 owner + 性能 owner | 提供中端+低端各 1 台（记录型号/系统/网络）→E.2 冒烟 10 项+5 分钟性能 | `RELEASE-GAP.md` P1-5、`docs/制作手册.md` 附录 E.1/E.2、`P18-D2/REPORT.md` §7 |
| `DEVICE-DESKTOP` | Win10/11 × Chrome/Edge/Firefox | BLOCKED | 0 台 Windows；当前仅 Linux Chrome 157 | P1 | 测试/前端 | Win10+Win11 真机/虚拟机 × 三浏览器完成开局/整局/输入/分辨率矩阵 | D5 卡面「真机/设备矩阵」、`P18-D2/REPORT.md` §2 环境 |
| `HUMAN-R1` | R1 首触基线 3–5 名外部新玩家 | BLOCKED | **0/3（最低），0/5（目标）** | P0 | D5/测试负责人 + 用户招募 | 按 `01-招募文案.md` 招 5–7 名 18+ 外部首触玩家，签同意、1 局/人、表单齐全 | D5 卡面；`docs/handoff/P18-D5/05-R1与G1排期表.md` |
| `HUMAN-G1` | G1 复测 ≥5 名全新玩家（每人≥2 局） | BLOCKED | **0/5**；未参加 R1 | P0 | D5/测试负责人 + 用户招募 | R1 返修并冻结 G1 构建后，招 7–8 名全新玩家（非 R1/内部），每人完成 2 局 | D5 卡面；`docs/handoff/P18-D5/05-R1与G1排期表.md` |
| `PACK-REAL` | 真实包体实测/真实打包 | PARTIAL → BLOCKED | `check:pack` FAIL（`.gitignore` 混入）256 文件/3.16MB<4MB；`--pack` 因占位 AppID 未跑 | P0 | 发布/打包 owner（D3）+ 测试 | 修忽略规则→`check:pack` PASS→真实 AppID→`build-gate --pack` 退出码 0→记录真机包体/预览码 | 本地实跑、`RELEASE-GAP.md` P1-6、`P18-A1/B3/E4/D2` 报告 |
| `STORE-QUALIFICATION` | 主体/软著/版号/备案/类目/实名防沉迷 | BLOCKED | 工程内无记录，均待外部确认 | P0 | 运营主体/法务 | 提供主体认证、软著、按类目要求的版号/小游戏备案、类目确认（捕鱼/海战风险）、实名/防沉迷配置 | `docs/release/资质与备案清单.md` D1–D15/G1–G10 |
| `STORE-PRIVACY` | 隐私政策/用户协议与数据口径 | PARTIAL → BLOCKED | 游戏内「设置→关于→隐私政策/用户协议」已内置（`js/legal.js`、`menu.js`）；主体占位符未填 | P0 | 客户端 + 合规/运营 | 替换占位主体信息→复核埋点/广告/联机口径→开放平台隐私指引/协议提交→截图留证 | `js/legal.js:16-21`、`js/menu.js:186/1057/1228-1237`、`docs/release/隐私政策.md`、`docs/release/资质与备案清单.md` D7/D8 |
| `STORE-AGE-PERMISSIONS` | 适龄 12+/健康忠告/权限声明 | BLOCKED | `js/boot.js` 有 12+ 与 8 句忠告但未被 `game.js` 引入且被 `packOptions.ignore` 排除→运行时未展示；自绘徽章非官方素材 | P0 | 客户端 + 运营主体 | 接入/替换为平台官方 12+ 标识并确保启动可见（或平台启动页）→8 句健康忠告上屏→后台配置适龄/权限/实名防沉迷→真机截图 | `js/boot.js:6-8/190-216`、`project.config.json:1`、`game.js:4-16`、`docs/release/适龄提示.md` |
| `ADS-DEFER` | 广告变现（首发启用 or 延期） | NEEDS_DECISION / BLOCKED | `CONFIG.ads.unitId=''`，三处入口灰显「广告未配置」；无流量主/广告位/版号确认 | P1 | 产品 + 运营主体 + 客户端 | 产品拍板延期（灰显+提审说明+隐私口径）或启用（流量主→广告位→版号/资质→真机验证三入口） | `js/config.js:808-814`、`js/ads.js`、`RELEASE-GAP.md` P1-4、`资质与备案清单.md` D12/G2 |
| `PVP-DEFER` | 联机/PvP 首发上线 or 延期 | NEEDS_DECISION / BLOCKED | 未注入生产 `__NET_URL`；无 wss/ICP/域名白名单/账号鉴权/持久化；入口未配置时灰显 | P0/P1（取决于拍板） | 产品 + 联机 owner + 运营主体 | 延期：锁死/灰显+文案一致+提审注明+发布包无 `127.0.0.1/ws://`；上线：wss+ICP+证书+白名单+鉴权+双真机 5 局 | `RELEASE-GAP.md` P0-2、`联机接入说明.md`、`资质与备案清单.md` D11/G4 |
| `WEBGL-FALLBACK` | 无 WebGL 兜底 | OPEN | `js/seagl.js:337` 直接 `throw Error('WebGL unavailable')`；D2 门禁 BLOCKED | P1 | 渲染/B1-6 owner | 加 2D 海面兜底，或确认目标设备全支持 WebGL 并用禁用 WebGL 场景+低端机实测证明不崩 | `js/seagl.js:337`、`P18-D2/REPORT.md` §3.4/§6.2 |
| `A1-HUMAN-5` | P18-A1 5 名新玩家盲测 | BLOCKED | 0/5；A1 分支未并入 main | P1 | A1 owner + D5 | 5 名外部新玩家（每人≥2 局，至少 3/5 说出两个想尝试的构筑方向）；可与 G1 同场复用（需构建含 A1） | `P18-A1/REPORT_P18-A1.md` §3 第5行、§10.1 |
| `B3-HUMAN-BLIND` | P18-B3 真人盲测（预警可读/可躲） | BLOCKED | 0/5；仅 15 招躲避实跑+截图/录屏 | P1 | B3 owner + D5 | 5 名外部新玩家 3 秒读懂预警并说出躲法；B3 分支合入后复测 | `P18-B3/REPORT_P18-B3.md` §8.2 |
| `E4-HUMAN-5` | P18-E4 5 名新玩家操作盲测 | BLOCKED | 0/5；仅脚本/注入验证 | P1 | E4 owner + D5 | 5 名新玩家（4/5 无需口头帮助完成移动/开炮/冲刺/技能；3/5 说出两套动作用途；A/B 对比） | `P18-E4/REPORT_P18-E4.md` §7 |
| `E4-TOUCH-DEVICE` | P18-E4 真机触控 | BLOCKED | 仅浏览器 pointer/视口模拟 | P1 | E4 owner + 测试 | 真实手机上 20 连操作不丢、热区不误触、暂停/切后台无残留 | `P18-E4/REPORT_P18-E4.md` §7 |
| `E4-GAMEPAD` | P18-E4 实体手柄 | BLOCKED | 仅 Gamepad API 注入（`synthetic_gamepad_api_injection`） | P2 | E4 owner + 测试 | 实体手柄（USB/蓝牙）20 连操作+双人归属+失焦清空 | `P18-E4/REPORT_P18-E4.md` §4.3/§7 |
| `D2-DEVICE-FPS` | D2 真机帧率/性能实测 | BLOCKED | 648 为 headless 玩法层，无真机帧率/内存/发热数据 | P1 | 性能/D2 owner + 测试 | 中端/低端/高端真机各跑 5 分钟，强制三档，记录 FPS/内存/冷启动/发热；中端≥55fps、低端不崩 | `P18-D2/REPORT.md` §7/§8、`RELEASE-GAP.md` P1-5、`制作手册.md` E.2 第 8 项 |
| `E1-HUMAN-READ` | P18-E1 5 人可读性抽查 | BLOCKED | 0/5；机检 21/21 对比度通过 | P1 | E1 owner + D5 | 5 名未参与设计者看 1280/390 静帧各 3 秒，4/5 指认玩家/敌人/危险/拾取；40px 剪影≥4/5 | `P18-E1/REPORT_P18-E1.md` §7.1、`art-bible.md` §10.3 |
| `E3-HUMAN-BLIND` | P18-E3 真人盲测/真机触控 3 秒找入口 | BLOCKED | 未执行；仅三视口截图/点击路径 | P1 | E3 owner + D5 | 真人 3 秒找到「开局/选船/升级/重开」；真机触控温度 | `P18-E3/REPORT_P18-E3.md` §8.1/§8.8 |

> 计数：**20 项**（详见 `blockers.json` 与 `summary` 字段）：`BLOCKED` 17、`NEEDS_DECISION` 2、`OPEN` 1；按级别 P0 9 / P1 10 / P2 1（`PACK-REAL`/`STORE-PRIVACY` 在 JSON 中以 `BLOCKED` 计、`progress` 记录部分证据）。
> 说明：D5 卡面要求并入的 4 个已知 BLOCKED（A1 / E4 / B3 / D2）已全部列出并标明来源；E4 拆为盲测/真机触控/实体手柄 3 项，D2 对应 `D2-DEVICE-FPS`。

---

## 1. 外部硬阻塞（必须先由项目方/负责人解锁）

### 1.1 `APPID-REAL` 真实 AppID 与可运行验证环境

- **当前状态**：`BLOCKED`。`project.config.json` 的 `appid` 仍是 `tt0000000000000000`；`docs/release/资质与备案清单.md` 与 `RELEASE-GAP.md` 记录开发者工具曾返回 `get-user-appids: []`；本环境无抖音 IDE，`build-gate --skip-sim` 可跑，但 `--pack`/真机预览不可用。
- **影响面**：模拟器重编译与 console 扫描、真实打包/预览码、真机冒烟、真人真机测试、商店提审全部不可验收；任何“真机已验证”的说法均不成立。
- **解锁条件**：
  1. 运营主体在抖音开放平台完成注册/认证并创建小游戏，取得真实 AppID（非 `tt000...`）；
  2. 由有配置写入权限的 owner 替换 `project.config.json` 的 `appid`（D5 不改配置）；
  3. 在装有抖音开发者工具的环境跑 `node tools/build-gate.mjs --pack`，退出码 0、产出预览码、模拟器 console 无 `appid 不存在`；
  4. 真机扫码冷启动进主菜单并完成一局，留截图/录屏。
- **owner**：运营主体（注册/认证/提供 AppID）+ 发布负责人（配置/打包验证）；验证：测试。
- **来源**：`project.config.json:1`；`README.md:31`；`RELEASE-GAP.md` P0-1；`docs/release/资质与备案清单.md` D2；本次本地实跑 `build-gate --skip-sim` PASS / 无 `douyinide`。

### 1.2 `DEVICE-ANDROID` Android 中端/低端真机

- **当前状态**：`BLOCKED`，0 台可用真机。当前只有 headless Chrome + SwiftShader；不能代表真机触控、帧率、发热、内存。
- **需要设备**：Android 中端 1 台（主力帧率样本）、Android 低端 1 台（自动降级/不崩）；记录型号、系统版本、网络（Wi-Fi/4G）。（`制作手册.md` E.1 还列了 iPhone 刘海屏 D3 作为安全区样本，见 §6 补充项。）
- **解锁条件**：设备落实 + 构建可运行（真实 AppID 或可访问的预览包）；每台跑 `制作手册.md` E.2 单机冒烟 10 项（冷启动<3s、6s/18s 引导、80–100s 首次进化、BOSS 预警、撤离、安全区、热区、5 分钟性能、前后台、包体）+ 记录平均/最低 FPS、峰值内存、冷启动、发热；中端≥55fps、低端自动降级且不崩。
- **owner**：测试/设备 owner + 性能 owner + 客户端（配合修设备差异）。
- **来源**：`RELEASE-GAP.md` P1-5；`docs/制作手册.md` 附录 E.1/E.2；`P18-D2/REPORT.md` §7（648 为无头玩法层，录制/真机验收另行完成）。

### 1.3 `DEVICE-DESKTOP` Win10/11 × Chrome/Edge/Firefox

- **当前状态**：`BLOCKED`，无 Windows 机器与 Firefox/Edge 实测记录；现有证据只有 Linux headless Chrome 157（D2）与本地 Chrome 157（D5 内部走查）。
- **测试矩阵**：Win10 + Win11 × Chrome / Edge / Firefox（最低 2 OS × 3 浏览器；记录版本）；每格验证：`preview.html` 加载无报错、主菜单→海图/剧情卡→可玩、整局/结算、键鼠操作（默认方案下）、分辨率 1280×720 / 390×844 / 320×568 不遮挡。
- **解锁条件**：提供 Win10/11 环境（实体机/虚拟机）与三种浏览器；按矩阵逐格跑并留版本号+截图/录屏+控制台错误；将结果写入 `docs/handoff/P18-D5/evidence/` 与报告。
- **owner**：测试/前端兼容 owner。
- **来源**：D5 卡面「真机（Android 中端/低端、Win10/11×Chrome/Edge/Firefox）」；`P18-D2/REPORT.md` §2 运行环境；`README.md` 浏览器回归仅列 Edge。

### 1.4 `HUMAN-R1` R1 首触基线（3–5 名外部新玩家）

- **当前状态**：`BLOCKED`，**0/3（最低要求），0/5（目标）**。本环境无外部真人资源；未用内部/AI 冒充。
- **影响面**：无法验证“陌生玩家 10 秒内进入可玩、30 秒复述目标、第一次选择/首升级/首进化/死因理解、卡面/反馈障碍、再玩意愿”；`REPORT_P18-D5.md` 每项只能给模板与内部走查，不产生真人结论。
- **解锁条件**：按 `docs/handoff/P18-D5/01-招募文案.md` 招募 5–7 名（至少 3 名有效，目标 5 名）18+ 外部首触玩家；非内部/外包/家属；此前未玩过/未看过游戏；签 `02-知情同意.md`；每人 1 局（约 30–35 分钟）；按 `04-单场观察表.md` 完整记录 + 录屏；按 `03-匿名编号规则.md` 编号。
- **owner**：D5/测试负责人（排期/现场/汇总）+ 用户/招募联系人（外部人员）。
- **来源**：D5 卡面要求；`docs/handoff/P18-D5/05-R1与G1排期表.md`；`blockers.json#HUMAN-R1`。

### 1.5 `HUMAN-G1` G1 复测（≥5 名全新玩家，每人≥2 局）

- **当前状态**：`BLOCKED`，**0/5**。必须是**未参加 R1、从没玩过/看过**的外部新玩家；每人同一场连续 2 局且 2 局都完成。
- **解锁条件**：R1 完成、返修并冻结 G1 构建；按 `01` 招募 7–8 名全新玩家（非 R1、非内部）；每人 2 局（约 45 分钟）；按 `04` 记录、`06` 回填 A2/B3/B6/C3 闭环；至少 5 名合格完成才可关闭 P0/P1 真人项。
- **owner**：D5/测试负责人 + 用户/招募联系人。
- **来源**：D5 卡面；`05-R1与G1排期表.md`；`06-真人结论回填与A2-B3-B6-C3闭环.md`。

### 1.6 `PACK-REAL` 包体实测与真实打包

- **当前状态**：`BLOCKED`（有部分基线证据）。本地实跑 `npm run check:pack`：
  - `[FAIL] 发布包混入非运行时文件：.gitignore`；
  - `发布包：256 文件 · 3.16 MB（上限 4.00 MB）`；体积构成 `.js 2.06MB/99`、`.png 0.87MB/148`、`.jpg 0.23MB/3`、`.json 0.00MB/3`、`(none) 0.00MB/2`。
  - 真实 `build-gate --pack` 依赖真实 AppID，尚未跑；平台上传实际包体/下载大小也未测。
- **影响面**：包体无法按提审口径宣称 PASS；`docs/release` 等不进包但 `.gitignore` 混入需打包 owner 修忽略规则；真机下载/首包体验未知。
- **解锁条件**：由打包 owner（D3/发布）修 `packOptions.ignore`/`package-check` 白名单使 `check:pack` PASS；真实 AppID 就位后 `node tools/build-gate.mjs --pack` 退出码 0；记录真实包文件数/体积/平台预览码大小，并在中端/低端真机记录启动/下载耗时。
- **owner**：发布/打包 owner（D3）+ 测试。
- **来源**：本地实跑输出；`RELEASE-GAP.md` P1-6；`P18-A1` §10.3、`P18-B3` §8.2、`P18-E4` §5、`P18-D2` §6.5 均记录同一 `.gitignore` 基线 FAIL。

### 1.7 `STORE-QUALIFICATION` 资质与备案（主体/软著/版号/备案/类目/实名防沉迷）

- **当前状态**：`BLOCKED`。工程内无软著/版号/小游戏备案/ICP 等编号或记录；是否已在外部办理需运营主体确认；主体认证、类目（捕鱼/海战可能触发更严审核与版号）、实名认证/防沉迷是否开启未确认。
- **解锁条件**（以开放平台当期必填为准）：
  1. 主体注册/认证；2. 计算机软件著作权（名称与游戏一致）；3. 按类目/变现确认版号（如启用广告/内购通常需要）；4. 小游戏备案；5. 如上线联机：ICP 备案 + 域名实名 + 证书 + 公安备案；6. 后台确认类目、实名认证/防沉迷、适龄配置；7. 准备审材料/内容自审承诺/截图图标简介（名称、素材一致）。
- **owner**：运营主体/法务 + 发布负责人；研发配合提供名称/软著材料/隐私文本。
- **来源**：`docs/release/资质与备案清单.md` D1–D15/G1–G10；`RELEASE-GAP.md` P0-3。

### 1.8 `STORE-PRIVACY` 隐私政策/用户协议与数据口径

- **当前状态**：`PARTIAL → BLOCKED`。
  - 已有：游戏内「设置 → 关于 → 隐私政策 / 用户协议」入口与内置文本（`js/legal.js`，`js/menu.js:186/1057/1119/1228-1237`）；`docs/release/隐私政策.md`、`用户协议.md` 已按代码核对；`LEGAL_VERSION='0.5.0'` 与 `configured telemetry.version='0.5.0'`、`package.json 0.5.0` 对齐（旧文档“0.1.0/v0.5 不一致”已过时）。
  - 未完成：`js/legal.js` 中仍保留 `【运营主体全称】`、`【统一社会信用代码】`、`【注册地址】`、`【联系邮箱】`、`【联系电话】`、`【隐私保护负责人】` 占位（`js/legal.js:16-21` 等）；开放平台隐私保护指引/协议/适龄/权限尚未配置；`docs/release` 的 `.md` 不进包，若改政策必须同步 `js/legal.js`。
  - 口径事实（当前 HEAD）：埋点 `endpoint=''` 只写本地队列不上传；广告 `unitId=''` 不启用；生产联机地址未注入→入口灰显；无 `tt.login`、无 openid、无支付、无定位/相机/麦克风/通讯录/相册/剪贴板；无聊天/UGC。**若上线前启用广告/联机/埋点上报，必须先改政策再提审**。
- **解锁条件**：替换全部 `【】` 主体/联系信息（与后台认证主体一致）；确认上述三项能力保持关闭或同步改政策；开放平台提交隐私指引/用户协议/适龄/权限声明；在真机/模拟器打开游戏内两份文档截图留证；版本号与提审版本一致。
- **owner**：合规/运营主体 + 客户端（文本同步/入口）。
- **来源**：`js/legal.js`；`js/menu.js:186-192/1057/1228-1237`；`js/config.js:808-826`；`docs/release/隐私政策.md`；`docs/release/资质与备案清单.md` D7/D8/R6。

### 1.9 `STORE-AGE-PERMISSIONS` 适龄 12+ / 健康忠告 / 权限与未成年保护

- **当前状态**：`BLOCKED`。
  - `js/boot.js:6-8` 已有「适龄提示：本游戏适龄级别为 12+」与**完整 8 句**健康忠告，`190-216` 有自绘 12+ 徽章；但 `game.js` 没有 import `Boot`，且 `project.config.json` 把 `js/boot.js` 列在 `packOptions.ignore` → **当前运行时启动页看不到这段**；`docs/release/适龄提示.md`、`资质与备案清单.md` 仍写“只有两句/自拟”，与代码不一致（文档漂移）。
  - 页面为自绘徽章，非平台官方 12+ 资源；开放平台「适龄提示」「实名认证/防沉迷」「隐私权限」均未配置确认。
  - 权限现状：无敏感权限调用（无 login/定位/相机/麦克风/通讯录/相册/剪贴板/支付）；分享与录屏为用户主动触发；合规风险主要在“启动页适龄/忠告不可见”和“隐私声明”而非权限滥用。
- **解锁条件**：由研发把适龄/忠告接进实际启动路径（或使用平台启动页/官方组件），下载并使用官方 12+ 标识（不改色/不变形），启动页完整展示 8 句忠告；后台配置适龄 12+、实名/防沉迷、隐私权限声明；真机截图留证；同步修正 `docs/release/适龄提示.md` 与 `资质与备案清单.md` 的过期描述。
- **owner**：客户端/美术（资源与接入）+ 运营主体（后台配置）+ 合规复核。
- **来源**：`js/boot.js:6-8/190-216`；`project.config.json`（`packOptions.ignore` 含 `js/boot.js`）；`game.js:4-16`（未引入 boot）；`docs/release/适龄提示.md`；`docs/release/资质与备案清单.md` D9/D10/R3/R4。

---

## 2. 产品拍板项（广告 / 联机 PvP 延期）

### 2.1 `ADS-DEFER` 广告变现：首发启用或延期

- **当前状态**：`NEEDS_DECISION`（技术上 `BLOCKED`）。`js/config.js:808-814` `ads.unitId=''`；`js/ads.js` 在未配置时不初始化、`available=false`；复活/刷新/遗物翻倍入口灰显并提示“广告未配置”；无流量主/广告位记录；版号是否因广告必须办理未确认。文档口径冲突：`发售路线图.md` 写“商业化一律不碰”，`设计文档.md §10` 定义复活/刷新/奖励加成，`RELEASE-GAP.md` P1-4 列为变现缺口。
- **两条路径与解锁**：
  - **延期（建议先确认）**：首发不接广告→保持 `unitId=''` 与入口灰显、提审说明写明“无广告”、隐私政策保持“当前未启用”、不申请流量主；需产品拍板并记录到提审口径。
  - **启用**：开通流量主→创建激励视频广告位→填 `unitId`→确认版号/主体资质→真机验证三处入口（`onLoad/onClose/isEnded`、完整观看才发奖、取消/失败不发奖、无填充灰显、频控合规）→同步改隐私政策/SDK 清单。
- **owner**：产品（拍板）+ 运营主体（资质/流量主）+ 客户端（配置/验证）。
- **来源**：`js/config.js:808-814`；`js/ads.js`；`RELEASE-GAP.md` P1-4；`资质与备案清单.md` D12/G2；`发售路线图.md` 开头 vs `设计文档.md §10`。

### 2.2 `PVP-DEFER` 联机/PvP：首发上线或延期

- **当前状态**：`NEEDS_DECISION`（技术链路 `BLOCKED`）。
  - 客户端生产地址未注入：`js/net/endpoint.js` 在未注入 `__NET_URL`/`__NET_ENV=production` 时返回空串、联机入口灰显；开发默认 `ws://127.0.0.1:8787/ws` 仅本地。
  - 服务端为单进程内存房间，无账号体系/鉴权/持久化（`server/`）；上线需 wss 域名 + ICP 备案 + 证书 + 抖音后台合法域名白名单 + `tt.login`/token 绑定 + `/healthz`；`server/部署手册.md` 要求的域名/备案/探活未落地。
  - 文档口径冲突：`发售路线图.md §5/§6` 把联机/PvP 列为 P0；`设计文档.md §10` 明确“不做实时 PvP 同步优先”；`RELEASE-GAP.md` P0-2 要求先拍板。
- **两条路径与解锁**：
  - **延期（首发单机）**：产品拍板并写入提审说明；联机/PvP 入口灰显/锁定且文案一致（不出现“可玩”假入口）；发布包全局检索无 `127.0.0.1`/`ws://`；隐私政策保持“生产联机未注入不可用”。
  - **上线**：注入 wss 地址（构建期/`globalThis.__NET_URL`）→完成 ICP/域名实名/证书/公安备案（按属地）→后台白名单→服务端鉴权加固（`tt.login`/签名 token）→`/healthz` 探活/告警→两台真机（不同网络）连续 5 局建房/加入/开局/断线 30s 内重连/同房重开/空位/房主离开全过。
- **owner**：产品（拍板）+ 联机 owner（server/client）+ 运营主体（ICP/白名单）。
- **来源**：`RELEASE-GAP.md` P0-2；`联机接入说明.md`；`资质与备案清单.md` D11/G4；`js/net/endpoint.js`；`js/menu.js:535-550/708-725`。

---

## 3. P18 已知 BLOCKED 并入（按要求标明来源）

> 这些不是 D5 新引入，而是各分支已如实标出的外部依赖；D5 统一纳入本清单，避免发布时漏项。均可与 R1/G1 同场复用外部真人，但**构建必须包含对应分支**才有效。

| ID | 来源原文位置 | 阻塞内容 | 需要人数/方式 | owner | 解锁条件 |
|---|---|---|---|---|---|
| `A1-HUMAN-5` | `P18-A1/REPORT_P18-A1.md` §3 第5行、§10.1 | 5 名新玩家验证升级选择 2.0（至少 3/5 玩两局后说出两个想尝试的构筑方向） | 5 名外部新玩家、每人≥2 局；可与 G1 复用同 5 人（需构建含 A1） | A1 owner + D5 | 分支合入/合入候选构建；5 人完成 2 局；逐字记录两个构筑方向；回填 `06` |
| `B3-HUMAN-BLIND` | `P18-B3/REPORT_P18-B3.md` §8.2 | 5 名玩家 3 秒读懂 Boss 预警/知道怎么躲；视觉最终拍板 | 5 名外部新玩家看预警片段/截图或真机试玩；录屏已备 | B3 owner + D5 | 5 人盲测记录 + 预警可读/可躲通过；B3 合入后复测 |
| `E4-HUMAN-5` | `P18-E4/REPORT_P18-E4.md` §7 | 5 名新玩家盲测（4/5 无需口头帮助完成移动/开炮/冲刺/技能；3/5 说出两套动作用途；A/B 对比） | 5 名新玩家；同构建用 `?controls=legacy` 对照；可与 G1 复用（需含 E4） | E4 owner + D5 | E4 合入构建；5 人完成 A/B 观察与访谈 |
| `E4-TOUCH-DEVICE` | `P18-E4/REPORT_P18-E4.md` §7/§4.2 | 真机触控（20 连不丢、热区、切后台） | Android 真机（配合 `DEVICE-ANDROID`） | E4 owner + 测试 | 真机可用 + 实机手指 20 连操作 + 截图/录屏 |
| `E4-GAMEPAD` | `P18-E4/REPORT_P18-E4.md` §4.3/§7 | 实体手柄映射与双人归属（当前仅 Gamepad API 注入） | 1 只有线/蓝牙手柄 + 真机/桌面 | E4 owner + 测试 | 实体手柄 20 连操作+双人 pad0/pad1 归属+失焦清空 |
| `D2-DEVICE-FPS` | `P18-D2/REPORT.md` §7/§8；`RELEASE-GAP.md` P1-5；`制作手册.md` E.2 第8项 | 真机帧率/内存/发热/冷启动（648 为 headless 玩法层，不能替代） | Android 中端/低端各 1 台；每台 5 分钟完整局+BOSS；强制 `__RENDER_TIER` 三档 | 性能/D2 owner + 测试 | 记录平均/最低 FPS、峰值内存、冷启动、发热；中端≥55fps、低端自动降级不崩 |
| `E1-HUMAN-READ` | `P18-E1/REPORT_P18-E1.md` §7.1；`P18-art-bible.md` §10.3 | 5 名未参与设计者静帧可读性抽查（指认玩家/敌人/危险/拾取 4/5、40px 剪影 ≥4/5） | 5 名外部新玩家看 1280×720 与 390×844 静帧各 3 秒；可在 R1/G1 结束后附加 | E1 owner + D5 | 5 人结果表（含色弱模拟/错误项）回填 E1 报告 |
| `E3-HUMAN-BLIND` | `P18-E3/REPORT_P18-E3.md` §8.1/§8.8 | 真人 3 秒找到「开局/选船/升级/重开」；真机触控验证 | 5 名外部新玩家 + 真机（配合 G1/DEVICE-ANDROID） | E3 owner + D5 | 5 人 3 秒任务记录 + 真机触控结果 |
| `WEBGL-FALLBACK` | `P18-D2/REPORT.md` §3.4/§6.2；`js/seagl.js:337` | 无 WebGL 时 `SeaGL` 直接 throw，无法完成一局；无 2D 兜底 | 代码修复或目标设备声明；用 `--disable-webgl` 或低端机验证 | 渲染/B1-6 owner | 加 2D 海面兜底并通过门禁 `环境.无 WebGL 可完成一局`，或证明目标设备全部支持并留测试记录 |

---

## 4. 当前门禁与基线实测（D5 本地，2026-12-17）

| 检查 | 命令 | 结果 | 说明 |
|---|---|---|---|
| 语法/模块门禁 | `node tools/build-gate.mjs --skip-sim` | **PASS**：104 文件 / 239 条本地 import / 缺失 0 | 模拟器步骤跳过（无 `douyinide`） |
| 完整构建门禁 | `node tools/build-gate.mjs` | **BLOCKED**：无抖音开发者工具/模拟器环境 | 与 P17 基线一致；需在装有 IDE 的机器复跑 |
| 文案数值 | `npm run check:text` | **PASS**：33 项 / 0 失败 | 与基线一致 |
| 包体裁剪 | `npm run check:pack` | **FAIL**：`.gitignore` 混入；256 文件 / 3.16MB（上限 4MB） | P17 基线既有；交发布/打包 owner（D3） |
| 真实打包/预览码 | `node tools/build-gate.mjs --pack` | **BLOCKED**：占位 AppID + 无抖音 IDE | 见 `APPID-REAL` |
| 稳定性回归 | `npm run test:regress` | 本轮未跑（D5 只写文档；基线为 327/0） | 不作为本轮验证证据；门禁复跑由对应构建 owner 负责 |

---

## 5. R2 发布阻塞清单（按解锁顺序）

| 顺序 | 事项 | 对应 ID | owner | 解锁条件 | 当前状态 |
|---:|---|---|---|---|---|
| 1 | 主体认证 + 真实 AppID | `STORE-QUALIFICATION` → `APPID-REAL` | 运营主体/发布 | 平台注册认证完成、AppID 写入配置（由有权限 owner） | BLOCKED |
| 2 | 软著/版号/小游戏备案/类目确认 | `STORE-QUALIFICATION` | 运营主体/法务 | 后台必填资质齐全；确认捕鱼类目与版号要求 | BLOCKED |
| 3 | 隐私/协议/适龄/权限口径 | `STORE-PRIVACY`、`STORE-AGE-PERMISSIONS` | 合规/客户端 | 替换占位主体信息；适龄官方标识与 8 句忠告确实上屏；后台配置隐私指引/协议/适龄/实名防沉迷 | PARTIAL/BLOCKED |
| 4 | 真机矩阵 + 性能 | `DEVICE-ANDROID`、`DEVICE-DESKTOP`、`D2-DEVICE-FPS` | 测试/性能 | 设备到位 + E.2 冒烟 10/10；中端≥55fps、低端不崩；Win10/11 × 三浏览器通过 | BLOCKED |
| 5 | 包体实测 | `PACK-REAL` | 发布/打包（D3） | `check:pack` PASS、`--pack` 产出预览码、记录真实体量/下载 | BLOCKED |
| 6 | 广告是否首发 | `ADS-DEFER` | 产品/运营 | 拍板延期（灰显+提审说明）或补齐流量主/广告位/版号+真机验证 | NEEDS_DECISION |
| 7 | 联机/PvP 是否首发 | `PVP-DEFER` | 产品/联机 | 拍板延期（锁入口+提审注明+无本机地址）或 wss/ICP/白名单/鉴权+双真机 5 局 | NEEDS_DECISION |
| 8 | 真人 R1/G1 | `HUMAN-R1`、`HUMAN-G1` | D5/招募 | R1 至少 3 名（目标 5）；G1 至少 5 名全新、每人 2 局；闭环回填 | BLOCKED（0/3、0/5） |
| 9 | 分支 BLOCKED 项收口 | `A1-HUMAN-5`、`B3-HUMAN-BLIND`、`E4-*`、`E1-HUMAN-READ`、`E3-HUMAN-BLIND`、`WEBGL-FALLBACK` | 对应分支 owner | 分支合入/候选构建冻结 + 真人复测/代码兜底 | BLOCKED/OPEN |
| 10 | 提审上传与测试版本 | 依赖以上 | 发布负责人 | 真实 AppID、必填资质、测试版本上传、真机冷启动完成 | BLOCKED |

---

## 6. 备注与边界

- **iOS 刘海/安全区**：`制作手册.md` E.1 列了 iPhone 刘海屏（D3）作为安全区样本；D5 卡面明确要求的设备矩阵是 Android 中端/低端 + Win10/11×Chrome/Edge/Firefox。若抖音首发需覆盖 iOS，建议追加 `DEVICE-IOS`（owner：测试；解锁：iPhone 刘海屏真机 + 安全区横竖屏截图）。本次不将其计入 20 项必填阻塞，避免与卡面口径混淆。
- **配置/代码改动不在 D5**：本清单只记录阻塞与解锁条件；`project.config.json`、`js/**`、`assets/**`、`tools/**` 均未改。AppID、包体忽略、适龄接入、隐私占位符替换分别由 owner 在对应任务处理。
- **数据来源优先级**：以当前代码（HEAD `28244a0`）+ 本地实跑 + 各 P18 分支报告为准；`RELEASE-GAP.md`、`资质与备案清单.md`、`适龄提示.md` 中少数日期较早的条目已被当前代码更新（如 `js/legal.js` 入口已存在、健康忠告已是 8 句、版本号已 0.5.0），本清单已在对应条目注明“文档漂移/需同步”。
- **Token**：本文件及 `blockers.json` 不包含任何 GitHub/平台 token、AppSecret、联系方式等敏感信息。
