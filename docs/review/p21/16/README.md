# P21-16 真人测试证据目录规范

> 路径：`docs/review/p21/16/`
> 状态：材料已装包（`P21-playtest-kit/`），当前**尚未开测**；无任何真人数据，缺 5 名玩家与真机录屏
> 配套：`docs/handoff/P21-PLAYTEST-KIT.md`、`docs/handoff/P21-FUN-REPORT-TEMPLATE.md`

---

## 1. 目录结构

每位玩家一个独立子目录（编号固定 `P1`–`P5`，不写实名）：

```
docs/review/p21/16/
├── README.md                     # 本规范
├── _materials/                   # 第一眼素材与 A/B 对照（开测前准备）
│   ├── icon_new.png
│   ├── menu_new_<视口>.png
│   ├── combat_new_<视口>.png
│   ├── icon_old_p20rc2.png
│   ├── menu_old_p20rc2_<视口>.png
│   ├── combat_old_p20rc2_<视口>.png
│   └── ab_mapping.json           # 每位玩家的 A/B 映射（新版在左/右）
├── _build/
│   ├── build.txt                 # 构建 SHA、入口、测试日期
│   └── SHA256SUMS.txt
├── P1/
│   ├── P1_survey.md              # 第一眼 4 题 + O1 记录（或问卷扫描件）
│   ├── P1_survey_scan.jpg        # 可选：纸质问卷扫描/拍照
│   ├── P1_notes.md               # 局内时间轴 + 局后访谈原话（原始记录）
│   ├── P1_run1_screen.mp4        # 第一局录屏（原始，不剪）
│   ├── P1_run2_screen.mp4        # 第二局录屏（如拒绝第二局则不建文件，在 notes 注明）
│   ├── P1_audio.m4a              # 可选：同意录音时的原声（原始，不剪）
│   └── P1_screens/               # 可选：玩家卡点/结算的补充截图
├── P2/ … P5/                     # 同上
├── _summary/
│   ├── summary_table.md          # 5 人汇总表（PLAYTEST-KIT §6）
│   └── fun-report.md             # 最终报告副本/链接（或直接指向 docs/handoff/P21-fun-report.md）
└── _retest/                      # 仅触发 24h 返修时创建（R1–R3）
    ├── R1/ …
    └── retest_summary.md
```

> `_materials/` 里“新版”素材必须来自被测构建实际截图，不得用设计稿/旧版 P20 图冒充；P20 旧版取自 `p20-rc2` 同口径截图（同视口、同场景优先）。

---

## 2. 文件命名约定

| 类型 | 命名 | 要求 |
|---|---|---|
| 第一眼问卷 | `P{n}_survey.md` 或 `P{n}_survey_scan.{jpg,png}` | 原话逐字；扫描件清晰可读，不裁掉题号与评分 |
| 局内/访谈原始记录 | `P{n}_notes.md` | 按 PLAYTEST-KIT §5 模板；含构建 SHA、机型、视口、时间戳 |
| 录屏 | `P{n}_run{1,2}_screen.mp4` | 原始录屏不剪辑、不配乐、不加滤镜；一份录屏含多局时用 `P{n}_screen_full.mp4` 并在 notes 写明分段时间 |
| 录音 | `P{n}_audio.m4a`（或 `.wav`） | 仅同意录音时保留；原始未剪 |
| 摘录片段 | `P{n}_clip_{主题}.mp4` | 必须另留原文件；片段名加 `_clip`，不得替代原始文件 |
| 补充截图 | `P{n}_screens/{描述}.png` | 描述用英文/拼音小写，避免空格 |
| 对照材料 | `_materials/*_{new,old_p20rc2}_<视口>.{png,jpg}` | 标明新版/旧版与视口；不写进玩家可见目录 |
| A/B 映射 | `_materials/ab_mapping.json` | 字段：`player`、`new_side`（`left`/`right`）、`assets`、`set_by`、`set_at` |
| 复测 | `_retest/R{n}/...` | 编号 R1–R3；记录中注明是否原 P#（如 `R1(P3)`） |

编码/格式：
- 文本统一 UTF-8；时间戳 `mm:ss`（局内）/ `YYYY-MM-DD HH:mm`（绝对时间）。
- 录屏保持原分辨率，不转竖屏/不裁剪；文件名不带空格与中文更稳妥。
- 同一玩家同一局只保留一份原始文件；覆盖前先备份，不允许匿名替换。

---

## 3. 校验与哈希（SHA）

- 文件放齐后生成 `SHA256SUMS.txt`，放在 `_build/` 与每个 `P{n}/` 下（或顶层统一一份，路径写全）：
  ```bash
  cd docs/review/p21/16
  find . -type f ! -name SHA256SUMS.txt -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS.txt
  ```
- 提交前校验：
  ```bash
  sha256sum -c SHA256SUMS.txt
  ```
- 大文件（>20MB 录屏）如需入库，先和用户/主线确认；不在仓库里放能公开识别个人身份的音视频（画面含人脸/通知需遮挡或在备注注明风险）。
- `_build/build.txt` 必须记录：
  - 构建标识 / `git rev-parse HEAD`；
  - 获取方式（链接/本地包）；
  - 测试日期与测试人（用编号/角色，不写真名）。
- 原始记录与 `_summary/` 不一致时，以 `P{n}/` 原始记录为准，并在 `summary_table.md` 追加差异说明，不直接改原始记录。

---

## 4. 隐私与合规

- 目录内只用 `P1`–`P5` / `R1`–`R3`，**不出现姓名、手机号、微信号、身份证号**。
- 录屏/录音使用需已取得知情同意（PLAYTEST-KIT §1.4）；未同意录屏者不纳入本轮，未同意录音者不建 `P{n}_audio.m4a`。
- 12–17 岁测试者须有监护人同意记录（放测试侧登记表，不入本目录）。
- 本目录仅内部测试使用，不作为商店/投放素材发布；不用于对外宣传或市场验证结论。
- 玩家要求删除时，删除对应 `P{n}/` 及其哈希条目，并在汇总表注明“按玩家要求删除”。
