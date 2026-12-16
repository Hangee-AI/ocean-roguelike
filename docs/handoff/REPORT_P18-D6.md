# REPORT_P18-D6 · 商店页与短视频素材（DRAFT）

> 任务：《怒潮孤帆》P18 总攻任务书 **D6「商店页与短视频素材」**（只做这一张）  
> 仓库：`Hangee-AI/ocean-roguelike`（本地 `/workspace/repo`）  
> 分支：`deliver/P18-D6`（基于 `origin/main @ 28244a074c7b9d66eeaa8784973392cf43709bac`）  
> 日期：2026-12-17  
> 状态：**DRAFT（P18 未验收）** — 所有文案/截图/分镜均为草案；**最终版必须换成验收通过的构建 + 完整 SHA**。  
> 边界：只新增发行文档与截图脚本；未改 `js/**`、`assets/**`、`game.js`、`game.json`、`project.config.json`、`tools/**`、`server/**`；未跑 build-* / vite / release-check / publish.sh；未部署、未 push；未写入任何 token。  
> 交付副本：`/trae/shared/agv2_4b4b9800d4a28307567ff33a00866025daa5eb15/P18-D6/`（bundle + REPORT + sha256 + 截图/分镜）。

---

## 0. 一句话结论

**3 条卖点（五船差异 / Boss 狂潮 / 海王试炼·每日潮汐）、10 张截图清单、15/30/60 秒竖屏分镜、封面/标题/简介/话题、尺寸/码率/字幕与合规逐项表全部写完并过了 pass-2 与自动自检；main 基线实拍 14 张（0 页面错误），P18 候选分支实机证据 11 张（含本卡复拍的 Boss 狂潮相位帧）。** 但 P18 尚未验收：三条卖点对应实现目前在 `deliver/P18-A5` / `deliver/P18-B1` 候选分支，不在 main；最终 10 张截图、3 支视频、封面与日期/数字必须用验收通过的构建重录并写完整 SHA。

---

## 1. 改了什么（仅 docs 与截图脚本，未碰游戏代码）

| 路径 | 内容 |
|---|---|
| `docs/handoff/P18/D6/README.md` | 任务索引、DRAFT 前提、交付内容、复跑与阅读顺序 |
| `docs/handoff/P18/D6/01-卖点与证据矩阵.md` | 3 条卖点（S1 五船差异 / S2 Boss 狂潮 / S3 海王试炼+每日潮汐）、逐条用户钩子/真实玩法/画面证据/代码依据/禁止延伸 |
| `docs/handoff/P18/D6/02-商店页文案.md` | 标题、3 条短描述（A 35 / B 41 / C 29 字）、长描述（466 字）、标签、话题、更新说明模板、自查 |
| `docs/handoff/P18/D6/03-封面文案与版式.md` | 封面文案 2 套（品牌向 / 玩法钩子向）、备选钩子、尺寸/安全区/字体与素材授权注意 |
| `docs/handoff/P18/D6/04-十条截图清单.md` | SC-01~SC-10 必拍内容、尺寸、当前证据、实机/待录状态、海域/模式/新内容覆盖、main 基线缺陷说明 |
| `docs/handoff/P18/D6/05-竖屏分镜-15s.md` | 15s 竖屏分镜（Boss 狂潮），6 镜，逐镜标实机/待录，合计 15.0s |
| `docs/handoff/P18/D6/06-竖屏分镜-30s.md` | 30s 竖屏分镜（五船差异），9 镜，合计 30.0s |
| `docs/handoff/P18/D6/07-竖屏分镜-60s.md` | 60s 竖屏分镜（海王试炼 + 每日潮汐），10 镜，合计 60.0s |
| `docs/handoff/P18/D6/08-素材规格与字幕清单.md` | 图片/视频规格（1080×1920、30fps、H.264、8–12 Mbps、AAC 192k、-14 LUFS）、SRT 文本清单、命名/manifest/目录 |
| `docs/handoff/P18/D6/09-合规检查表.md` | 权限/隐私、年龄 12+、沉浸/健康提示、字体与素材版权（含 AI/Meowa 记录）、绝对化/PvP/收益承诺红线、资质/备案、旧文档漂移 |
| `docs/handoff/P18/D6/10-发布复制稿.txt` | 运营复制净稿（标题/短描述/长描述/标签/话题/封面/字幕/合规小字/DRAFT 声明） |
| `docs/handoff/P18/D6/11-pass-2复核记录.md` | 陌生用户视角评审原话、v1→v2 修改表、三条自检（看得懂/想点开/不吹牛）与残留 |
| `docs/handoff/P18/D6/scripts/capture_p18d6_shots.py` | **新增**：main 基线无头截图脚本（真实点击 + 真实 `Game.update`，只读，不改代码） |
| `docs/handoff/P18/D6/scripts/capture_p18_branch_tide.py` | **新增**：在 P18-B1 独立 worktree 复拍 Boss 狂潮相位的只读脚本 |
| `docs/handoff/P18/D6/scripts/validate_p18d6.py` | **新增**：交付自检（文件/字数/禁用词/时长/链接/横竖图尺寸/DRAFT/凭据） |
| `docs/handoff/P18/D6/screenshots/main-28244a0/` | **新增**：14 张 main 基线实机截图（1920×1080 / 1080×1920）+ `capture-manifest.json` |
| `docs/handoff/P18/D6/screenshots/p18-candidate-A5-616dcf6/` | **新增**：2 张 P18-A5 船型页候选证据帧（从分支提交原样提取） |
| `docs/handoff/P18/D6/screenshots/p18-candidate-B1-1a5e87f/` | **新增**：9 张 P18-B1 候选证据帧（8 张分支提交原样提取 + 1 张本卡复拍狂潮相位帧及状态 JSON） |
| `docs/handoff/P18/D6/evidence/validation.json` | **新增**：自检结果 |
| `docs/handoff/REPORT_P18-D6.md` | 本报告 |

> 未改动：`js/**`、`assets/**`、`game.js`、`game.json`、`project.config.json`、`tools/**`、`server/**`；未把 `docs` 加入打包白名单（`project.config.json` 已忽略 `docs`）。
> 备注：`git status` 在抓图时包含本卡新增的 untracked docs，故 `capture-manifest.json` 的 `worktree_dirty_at_capture=true` 属预期（仅本卡文档/脚本，不是游戏代码改动）。

---

## 2. 素材清单

### 2.1 main 基线实机截图（本卡实拍，`main @ 28244a0`）

目录：`docs/handoff/P18/D6/screenshots/main-28244a0/`（14 张，0 页面错误）
脚本：`scripts/capture_p18d6_shots.py`｜台账：`capture-manifest.json`（含每张 sha256、尺寸、状态、耗时）

- `SC-01-menu-1920x1080.png` / `SC-01-menu-1080x1920.png`（主菜单）
- `SC-02-shipviewer-1920x1080.png` / `SC-02-shipviewer-1080x1920.png`（船型页：3 可切换 + 破冰号/渔火号未解锁）
- `SC-03-combat-sail-1920x1080.png` / `SC-03-combat-sail-1080x1920.png`（局内战斗基线）
- `SC-04-levelup-1920x1080.png`（升级选卡面板）
- `SC-05-boss-telegraph-1920x1080.png`（冰海巨鲸上涌预警）
- `SC-06-modes-1920x1080.png` / `SC-06-modes-1080x1920.png`（模式面板 5 行）
- `SC-07-result-1920x1080.png`（普通局撤离结算）
- `SC-08-daily-goals-1920x1080.png`（今日目标，非每日潮汐）
- `SC-09-world-1920x1080.png`（大世界海图）
- `SC-10-codex-1920x1080.png`（图鉴）

### 2.2 P18 候选分支证据帧（DRAFT，未验收）

| 目录 | 张数 | 来源 commit | 关键内容 |
|---|---:|---|---|
| `screenshots/p18-candidate-A5-616dcf6/` | 2 | `deliver/P18-A5 @ 616dcf6f1fcf9c882a35e79bb8020cfe25d2a568` | 船型页 5 船标签、破冰号“在用”、特性行（1280×720 / 390×844） |
| `screenshots/p18-candidate-B1-1a5e87f/` | 9 | `deliver/P18-B1 @ 1a5e87fab812a6e1e1e2d5ae751b4637192021a4`（含 B3 `fa864c7`） | **狂潮相位复拍帧 1920×1080**（珊瑚礁母 狂潮相位 29% / 狂潮·三向礁刺 / 海王试炼 1/5）、五王预警、海王试炼入口/HUD/结算、每日潮汐入口/HUD/结算 |
| `screenshots/p18-candidate-A5-616dcf6/` 等 | — | `deliver/P18-A5` / `deliver/P18-B1` | 关联探针与实跑记录：`docs/handoff/P18-A5/evidence/runs.json`（5 船×2 局）、`docs/handoff/P18-B1/evidence/{bossrush,dailytide,ui}_probe.json`（28/28、35/35、3×15） |

### 2.3 文档 / 脚本 / 分镜

- 文档 12 份（README + 01~11） + 发布复制稿 txt + 3 个截图/自检脚本 + 本报告。
- 分镜 3 套：15s（6 镜，Boss 狂潮）/ 30s（9 镜，五船差异）/ 60s（10 镜，海王试炼+每日潮汐），逐镜标注“实机已有 / 待录”，全部 1080×1920 规格。
- 字幕：`08-素材规格与字幕清单.md` §4 含 15/30/60s 全部字幕时间轴（烧录净稿），最终需导出 `V15.srt` / `V30.srt` / `V60.srt`。

### 2.4 未交付（如实）

- 最终可投放的 10 张 1920×1080 验收版截图与 1080×1920 竖版。
- 15/30/60s 30fps 带音频成片、clean 版、封面成稿。
- 五船规则局内特写、五王连续录屏、海王试炼/每日潮汐竖屏连续录屏。
- 官方 12+ 标识、字体/音乐/美术授权与生成记录台账（`licenses/`）。

---

## 3. 复跑方式

```bash
# 0) 切分支（若在干净 clone）
git fetch origin && git reset --hard origin/main
git checkout deliver/P18-D6   # 或从交付 bundle 恢复

# 1) main 基线实机截图（只读，不改游戏代码；默认输出 screenshots/main-<short>）
python3 docs/handoff/P18/D6/scripts/capture_p18d6_shots.py

# 2) P18-B1 狂潮相位复拍（需 P18-B1 分支/ bundle；独立 worktree，不污染 main）
git fetch /trae/shared/agv2_f56419f4d5e04fe9a8bf23326d491ae3ca6fc92b/P18-B1/deliver-P18-B1.bundle \
  refs/heads/deliver/P18-B1:refs/heads/deliver/P18-B1
git worktree add --detach /tmp/wt_b1 refs/heads/deliver/P18-B1
python3 docs/handoff/P18/D6/scripts/capture_p18_branch_tide.py \
  --repo /tmp/wt_b1 \
  --out docs/handoff/P18/D6/screenshots/p18-candidate-B1-1a5e87f/boss-tide-phase-1920x1080.png
git worktree remove /tmp/wt_b1

# 3) 交付自检（文件/字数/禁用词/时长/链接/图片尺寸/DRAFT/凭据）
python3 docs/handoff/P18/D6/scripts/validate_p18d6.py

# 4) 边界确认
git diff --name-only main...HEAD | grep -E '^(js|assets|server|tools)/|^(game\.js|game\.json|project\.config\.json)$' && echo "越界！" || echo "仅 docs 变更"
```

- 截图脚本依赖：Python 3 + Playwright + 本机 Chrome/Chromium（脚本会自动找 `/opt/google/chrome/chrome` 等；可用 `CHROME_PATH` 指定）。
- 未运行（按边界）：`build-gate`、`vite`、`release-check`、`publish.sh`、`git push`。
- 远端 push 按约定未尝试（token 401 不重试）；交付走 bundle。

---

## 4. 残留待拍板

1. **P18 验收构建与 SHA（P0）**：P18 总攻尚未验收；A5（`616dcf6`）/ B1（`1a5e87f`）未合入 main。请给出验收通过构建完整 SHA 与合入顺序（main → E4 → A1 → E3 → B3/B1 / A5 等，以验收报告为准），本卡据此重拍 10 张截图与 3 支视频并重写日期/数量。
2. **五船规则局内特写（SC-03）**：待验收构建录 5 船各 ≥3s（撞角/灯域/冲刺/尾迹），当前只有探针 runs.json 与船型页帧。
3. **五王连续录屏**：每王“预警 → 狂潮 → 力竭”需验收版连续片段；目前狂潮帧为单帧（本卡复拍）且只在 B1 候选分支。
4. **海王试炼/每日潮汐竖屏 1080×1920 录屏与当天真实日期**：现有候选证据为 1280×720 横屏；每日潮汐日期必须用拍摄当天。
5. **视觉一致性（E1/E3）**：P18-E1 美术圣经/token 在 E1 分支、E3 UI token 在 B1/A5 分支，均未进 main；最终封面/视频包装/截图版式需按验收版 token 重排；当前封面只有文案与版式规范，无成稿。
6. **main 1280+ 冷启动崩溃**：`main @ 28244a0` 在 1280×720/1920×1080 报 `gap is not defined`（B1-1 `da9f930` 已修未合）；本卡用 960×540 dsf2 抓 1920×1080。验收前必须合入修复并用原生 1920×1080 重拍。
7. **适龄/健康忠告运行时缺口（P0 合规）**：`js/boot.js` 已有 12+ 与完整 8 句健康忠告，但未被入口引用且被 `packOptions.ignore` 排除，当前运行时看不到；官方 12+ 标识未替换；是否/如何接入启动路径、是否使用官方标识，**待 lead/研发拍板**。
8. **法务/隐私占位**：`js/legal.js` 仍含 `【运营主体全称】` 等占位；后台隐私指引/协议/适龄/实名防沉迷未配置；AppID 为 `tt0000000000000000`；软著/备案/版号/类目待运营主体办理。
9. **素材版权与 AI 披露**：`assets/` 多数美术在代码注释中标为 Meowa 生成；仓库无授权/生成台账；`assets/keyart.jpg` 仅 1600×720 且授权未归档；封面/视频字体未定（游戏内仅系统字体）。是否需要 AI 披露、是否取得商业授权、是否换图/换字体，**待 lead/法务/美术拍板**。
10. **广告/联机去留**：`ads.unitId=''` 未配置、生产联机未注入（PvP 不作卖点）；首发延期还是启用、提审口径如何写，**待产品/运营拍板**。
11. **文案口径拍板**：① 标题是否加副标题“五艘船，五海五王”；② 每日潮汐在对外文案中用“种子/契约/词缀”还是人话“固定地图/规则/词缀”（本卡倾向人话，但截图 UI 仍显示种子/契约/词缀）；③ S3 主打海王试炼、每日潮汐作补充是否符合发行节奏（`每日潮汐/海王试炼任选`，本卡两者都写进 S3，需 lead 确认主次）；④ 是否保留“本地记录，不联网”这句如实披露（本卡保留）。
12. **真实用户 pass-2**：本轮用全新上下文评审代理模拟陌生用户 + 本人二次自检，未做真人测试、也未真的隔一天复看；上线前建议用真人/隔日复看再校一遍 3 秒钩子与 S3 规则文案。

---

## 5. 验证结果

| 检查 | 结果 | 证据 |
|---|---|---|
| `python3 docs/handoff/P18/D6/scripts/validate_p18d6.py` | **PASS**（`ok:true` / `fails:[]`）：必交文件齐、DRAFT、短描述 35/41/29、禁用词 0、分镜 15/30/60 秒合计、10 张 SC、3 条 S、14 张 main 截图尺寸与 manifest、107 个链接 0 死链、无凭据模式 | `docs/handoff/P18/D6/evidence/validation.json` |
| main 无头截图 | **14 张，0 页面错误、0 console error**；1920×1080 与 1080×1920 像素尺寸与文件名一致 | `screenshots/main-28244a0/capture-manifest.json` |
| B1 狂潮相位复拍 | 真实推进到 `mode=boss_rush`、`boss.name=珊瑚礁母`、`boss.tide=true`、`state=telegraph`、`attack=triple`、画面含“狂潮相位”与“狂潮 · 三向礁刺” | `screenshots/p18-candidate-B1-1a5e87f/boss-tide-phase-1920x1080.json` |
| 写入边界 | 仅 `docs/handoff/P18/D6/**` 与 `docs/handoff/REPORT_P18-D6.md`；未改游戏代码/素材/配置 | `git diff --name-only main...HEAD`（合并提交后核对） |
| 未跑项 | `build-gate` / `vite` / `release-check` / `publish.sh` / 真机 / 抖音 IDE / 真人测试均未跑（按边界或 BLOCKED） | — |

---

## 6. 交付与安全声明

- 共享盘交付目录：`/trae/shared/agv2_4b4b9800d4a28307567ff33a00866025daa5eb15/P18-D6/`  
  - `P18-D6.bundle`（分支 `deliver/P18-D6`，含 docs、脚本、截图）
  - `REPORT_P18-D6.md`（本报告副本）
  - `sha256.txt` / `P18-D6.bundle.sha256`
  - `screenshots/`（main + 候选证据原样副本）
  - `storyboards/`（15s/30s/60s 分镜副本）
- 未写入任何 token / PAT / 密钥；仓库与文档中无凭据模式；未 push。
- 若本卡后续需要 push：按约定由有凭据的父级/集成环境用 bundle 恢复后推送，不在本环境重试 401。
