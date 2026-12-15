# B1-8 · 抖音首轮素材包交付索引

- 任务：P17-B1-8 / 抖音首轮素材
- 主责：发行包装
- 代码基线：`28244a074c7b9d66eeaa8784973392cf43709bac`
- 分支：`deliver/B1-8`
- 交付日期：2026-12-15
- **状态：PARTIAL — 发行文档、封面与预演样片已交付；最终可投放素材待最终 SHA / P0 修复 / 真机与资质前置。**

## 1. 验收入口

| 要求 | 交付 | 状态 |
|---|---|---|
| 3 条卖点，各配真实可拍画面 | [主文档 §2](抖音首轮素材包.md#2-三条首轮卖点每条都有可拍画面)、[证据矩阵](卖点证据矩阵.md) | 已完成基线核验；最终画面待替换 |
| 15s / 30s 分镜，标时间点 / 来源 / 字幕 | [15s](分镜-15s.md)、[30s](分镜-30s.md) | 已完成；含必补镜头 |
| 封面文案 2 套 | [封面文案](封面文案.md)、`covers/A-*`、`covers/B-*` | 已完成内部样稿 |
| 标题与话题 | [标题与话题](标题与话题.md) | 已完成 |
| 尺寸清单含 1080×1920 | [尺寸与导出清单](尺寸与导出清单.md) | 已完成；含 512×512、312×444 官方规格 |
| 实际可拍素材清单 / 样片说明 | [实际可拍素材清单](实际可拍素材清单.md) | 已完成 |
| 合规检查 | [合规检查表](合规检查表.md) | 已完成自检；资质 / 平台 / 法务待签 |
| 样片 | 17 张真实游戏帧 + 2 支 1080×1920 无声 animatic | 内部预演，不是最终广告片 |
| 不写绝对化 / 未上线 / PvP 卖点 | [合规检查表 §1](合规检查表.md) | 自检通过；后续改动需复查 |

## 2. 先看这些文件

1. [抖音首轮素材包.md](抖音首轮素材包.md)
2. [卖点证据矩阵.md](卖点证据矩阵.md)
3. [分镜-15s.md](分镜-15s.md) / [分镜-30s.md](分镜-30s.md)
4. [实际可拍素材清单.md](实际可拍素材清单.md)
5. [合规检查表.md](合规检查表.md)
6. [证据总览图](covers/evidence-contact-sheet.jpg)
7. [A 套竖版封面](covers/A-brand-1080x1920_PREVIEW.png) / [B 套竖版封面](covers/B-evolution-1080x1920_PREVIEW.png)
8. [15s 动态分镜](animatics/15s-evolution-1080x1920.mp4) / [30s 动态分镜](animatics/30s-storm-boss-1080x1920.mp4)

## 3. 关键证据

| 证据 | 文件 | 说明 |
|---|---|---|
| 180 秒撤离成功局 | `evidence/probe-run-02.json` | `marketing008` / `isles` / gunner bot；Lv9、1 进化、Boss 未击杀后离场 |
| 首次进化双卡 / 死亡局 | `evidence/probe-run.json` | `88.46s` 两张进化卡；`116.3s` 死亡，不可配成功结局 |
| 五海域 | `evidence/map-captures.json` + `screenshots/map-*.png` | 只证明地貌与种子；不证明五 Boss / 事件全实拍 |
| 截图事件元数据 | 两个 `probe-run*.json` 的 `shotMeta` | 逻辑时间、等级、船阶、Boss 状态；不等于视频时间码 |
| 文件完整性 | `SHA256SUMS.txt` | 对本包交付文件计算；提交前生成 / 更新 |

## 4. 明确没有交付的内容

- 没有最终版本（B1-1/B1-2）的一阶小船 / 前 30 秒优化录屏。
- 没有真实 AppID、抖音开发者工具或 Android/iOS 真机录屏。
- 没有真人从开局到首次进化的连续操作录像。
- 没有 Boss 击杀、另外四个 Boss 实战、五海域事件选项的完整素材。
- 没有音乐、配音、最终工程文件或可直接发布的成片。
- 没有修改 `js/**`、`assets/**`、`game.json` 或 `project.config.json`。

## 5. 复现环境

- 浏览器：Chromium（Playwright 驱动，直接使用 `/opt/google/chrome/chrome`）。
- 视口：`960×540`，dpr 1；此尺寸可避开基线 `1280×720` 的启动 P0，但不是正式验收尺寸。
- 预览：`python3 -m http.server 8123 --bind 127.0.0.1` + `preview.html`。
- 完整对局：`_sim_harness.html?ui=1`，既有 `gunner` bot，固定 `update(0.05)`；未改数值。
- 图片 / 视频：Pillow、Noto CJK、FFmpeg；生成脚本 `evidence/render_previews.py`。
- 所有本地路径、临时依赖与浏览器 profile 均在 `/tmp` 或工具缓存，未写入仓库 / 报告。

## 6. 合并与验收注意

本分支基于 `main@28244a0`，只新增文档 / 图片 / MP4。若与其他 B1 分支同时修改 `docs/handoff/B1/README.md` 或 `docs/handoff/REPORT_B1-8.md`，由团队助理统一处理索引；本任务不修改他人报告。

`project.config.json` 的 `packOptions.ignore` 已排除 `docs` 文件夹与 `.md` 后缀；本包位于 `docs/handoff/`，不会因新增营销文档进入小游戏包。未改动打包白名单。
