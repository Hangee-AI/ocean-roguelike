# REPORT_B1-8 · 抖音首轮素材包

> 任务：P17-B1-8（《怒潮孤帆》抖音首轮素材）  
> 主责：发行包装  
> 日期：2026-12-15  
> 分支：`deliver/B1-8`  
> 基线：`main@28244a074c7b9d66eeaa8784973392cf43709bac`  
> 主体交付 commit：`3014a56daa3bee3fe69da75acebb87f57dbce92e`  
> 报告 commit：见本文件提交后的 Git 记录（报告提交仅新增本文件）  
> 结论：**PARTIAL / 内部交付完成；正式投放与提审素材 BLOCKED on final build, device capture and release prerequisites。**

---

## 1. 本轮交付

完整入口：`docs/handoff/B1/B1-8/README.md`。

| 交付项 | 路径 / 证据 | 结果 |
|---|---|---|
| 抖音首轮素材包主文档（3 卖点、总策略、合规口径） | `docs/handoff/B1/B1-8/抖音首轮素材包.md` | 已完成 |
| 卖点逐条对应真实画面 | `docs/handoff/B1/B1-8/卖点证据矩阵.md` | 已完成；含五海域 / 船阶边界 |
| 15s 竖屏分镜 | `docs/handoff/B1/B1-8/分镜-15s.md` | 已完成；成片时间、来源、字幕、拍法齐备 |
| 30s 竖屏分镜 | `docs/handoff/B1/B1-8/分镜-30s.md` | 已完成；成功 / 失败结尾约束明确 |
| 封面文案 2 套 | `docs/handoff/B1/B1-8/封面文案.md` | 已完成 |
| 封面与任务图样稿 | `docs/handoff/B1/B1-8/covers/` | 1080×1920、1080×1440、512×512、312×444；均标内部样稿 |
| 标题 / 话题 / 简介 | `docs/handoff/B1/B1-8/标题与话题.md`、`发布复制稿.txt` | 已完成；净稿扫描无禁用词命中 |
| 尺寸清单 | `docs/handoff/B1/B1-8/尺寸与导出清单.md` | 含 **1080×1920**；官方核到 512×512、312×444、494×670 |
| 实际可拍素材清单 | `docs/handoff/B1/B1-8/实际可拍素材清单.md` | S01–S18，含路径、时长、缺口与记录模板 |
| 合规检查表 | `docs/handoff/B1/B1-8/合规检查表.md` | 文案 / 画面 / 版权 / 适龄 / 隐私 / 资质 / 签字表 |
| 真实游戏关键帧 | `docs/handoff/B1/B1-8/screenshots/` | 17 张，960×540 |
| 动态分镜样片 | `docs/handoff/B1/B1-8/animatics/` | 15.0s / 30.0s，1080×1920，H.264，无声；非连续真人录屏 |
| 对局与海域证据 | `evidence/probe-run-02.json`、`probe-run.json`、`map-captures.json` | 含选卡、等级、Boss 状态、种子、逻辑时间与 HUD 差异说明 |
| 复现 / 排版脚本 | `evidence/capture-probe.mjs`、`render_previews.py` | 仅文档证据用途；默认输出 /tmp，不改运行时 |
| 校验结果 | `evidence/validation.json`、`SHA256SUMS.txt` | 90 个相对链接无缺失；50 项 SHA256 全部 OK |
| 原任务书入口 | `docs/marketing/抖音首轮素材包.md` | 已建并链接完整包 |

主体 commit 共 **51 个文件**（B1-8 50 个 + `docs/marketing` 入口 1 个），约 16MB；未创建 zip。

## 2. 卖点与画面核验摘要

1. **拖舵走位、舷炮自动开火**：有开局 / 30 秒战斗帧与输入、武器更新代码依据；最终真机连续触控视频待补。
2. **升级三选一与进化**：
   - 普通三选一参考逻辑时间 `6.01s`。
   - 获胜局 `98.43s` 出现“进化 · 连环炮阵”，`98.93s` 后记录进化；最终 `evolvedIds=["broadside"]`。
   - 另一死亡局 `88.46s` 出现“连环炮阵 / 风暴之心”双进化卡。
   - 自动探针证明正常选卡路径可达，不等于真人操作或出现概率结论。
3. **风暴 / Boss / 撤离**：
   - `130.01s` 风暴帧；`165.52s` Boss `rise`；`168.21s` `recover`。
   - 同一获胜局 `180s` 撤离成功，Lv9；`bossKilled=false`，Boss 后续 `leave`。
   - 因此只支持“迎战巨兽 / 力竭 / 撤离”，不支持“击杀 Boss”。

五海域仅完成地貌 / 种子证据：礁湖、冰峡、渔村、墓场、裂谷；未宣称五 Boss 或五海域事件全部实拍。

## 3. 质量检查与原始输出

| 命令 / 检查 | 结果 | 证据 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **PASS**：104 文件 / 239 import / 缺失 0；重编译与 console 扫描按参数跳过 | `evidence/build-gate.txt` |
| `node tools/check_text_values.mjs` | **PASS**：33 项 / 失败 0 | `evidence/check-text.txt` |
| `node server/package-check.mjs` | **FAIL（基线已知）**：混入 `.gitignore`；256 文件 / 3.16MB，低于 4MB；未报告任何 `docs/` 或 B1-8 文件 | `evidence/package-check.txt` |
| 相对 Markdown 链接 | **PASS**：11 个文档、90 个链接，缺失 0 | `evidence/validation.json` |
| 发布复制稿禁用词扫描 | **PASS**：最强 / 第一 / 稳赚 / 必赢 / PvP / 联机开黑等扫描词无命中；检查表里的禁用示例不计入净稿 | `evidence/validation.json` |
| 凭据模式扫描 | **PASS**：交付文档 / JSON / 脚本未发现 GitHub token 模式 | `evidence/validation.json` |
| 图片规格 | **PASS**：两套 1080×1920 / 1080×1440；3 张 312×444；512 图标 190,747 bytes（<200KB） | `evidence/validation.json` |
| 视频规格 | **PASS（样片）**：1080×1920；15.000s / 30.000s；H.264 | `evidence/validation.json` |
| `sha256sum -c SHA256SUMS.txt` | **PASS**：50 / 50 OK | 本地提交前执行；清单随包 |
| 运行时写入边界 | **PASS**：`js/**`、`assets/**`、`game.js`、`game.json`、`project.config.json`、`tools/**`、`server/**` 等暂存 / 提交差异为 0 | `git diff --cached --name-only` 与 `git show` |

**未复跑**：完整 `npm run test:regress`、648 局平衡、真实 AppID 预览、抖音真机性能 / 触控 / 录屏。不得把上述跳过项写成通过。

## 4. 发现的问题与口径漂移（只记录，未越界修改）

1. **基线启动 P0**：`28244a0` 在 `1280×720` 因菜单布局未声明 `gap` 黑屏；本包使用 B1-4 审计确认可启动的 `960×540` 取证。最终广告素材必须在修复后的 SHA 与正式视口 / 真机重录。
2. **HUD 与探针计时不同**：固定步长 `director.time=168.21s` 的帧，HUD 可显示约 `3:16`；升级面板会暂停世界更新，HUD 另累计。分镜以事件和画面为准，不把 JSON 秒数当视频时间码。
3. **B1-2 节奏未验收**：本包首次普通升级在探针 `6.01s`，不能用于证明 B1-2 的“首升级 25–40 秒”目标，也不作为对外节奏承诺。
4. **适龄文档部分落后于代码**：`docs/release/适龄提示.md` 仍写“只有前两句健康忠告”，但 `js/boot.js` 已有完整八句；官方 12+ 标识仍需取得。
5. **隐私入口文档部分落后于代码**：`js/legal.js` 与设置页已有内置隐私政策 / 用户协议入口；旧资质清单“无入口”描述需后续更新。平台隐私授权 API、后台配置、主体占位与真机流程仍未完成。
6. **打包门禁基线失败**：`.gitignore` 被计入；本任务未改 `project.config.json` 或打包脚本，避免越权改变 ignore 规则。`docs` 文件夹仍在忽略列表，且打包白名单禁止 `docs/`。

## 5. 尚未满足 / 下一棒动作

### 对 B1-1 / B1-2 / 主线开发

- 提供最终 SHA 与可用的一阶小船 / 三阶同机位素材、前 30 秒连续录屏。
- 修复并复验 P0 启动 / WebGL 等阻断；至少覆盖 `1280×720`、主流横屏与抖音真机。
- 若节奏 / Boss / 进化数值改变，同步更新分镜数字与证据。

### 对发行 / 拍摄 / 剪辑

- 用真实 AppID 与抖音真机完成 S01–S12；优先真人连续操作，不用自动探针冒充。
- 补 `170–180s` 撤离倒计时、Boss 预警→横扫→力竭连续视频、三阶无遮挡镜头。
- 正式片替换内部 `PREVIEW` 帧 / 水印，清理调试字样；取得授权音乐、音效、字体与肖像 / 录屏同意。
- 按目标后台重新导出并检查尺寸、大小、安全区；494×670 游戏中心图注意顶部 50px / 底部 100px 不放主要内容。

### 对运营主体 / 质量验收

- 确认真实 AppID、主体 / 资质 / 备案 / 版号类目、隐私政策主体占位、平台授权与适龄配置。
- 验收本包事实口径与最终画面一致性；未确认前不得宣称“已上线 / 已过审 / 已备案”。

## 6. 写入与安全声明

- 仅写 `docs/handoff/B1/B1-8/**`、`docs/marketing/抖音首轮素材包.md` 与本报告；未改游戏代码、运行时素材或 AppID / 合规配置。
- 未把 `docs/marketing` 加入任何打包白名单；未改 `project.config.json`。
- 未把 GitHub token 写入仓库文件、交付报告、remote URL、`.git/config` 或 Git credential store；认证信息仅用于本次 push 进程的一次性 helper，未创建额外 askpass 文件。
- 本报告中的 commit SHA 为主体交付 SHA；报告自身 SHA 以 `git rev-parse HEAD` 的最终回报为准。
