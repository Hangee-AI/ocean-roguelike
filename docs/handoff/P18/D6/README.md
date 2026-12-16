# P18-D6 · 商店页与短视频素材包（DRAFT）

> 任务：《怒潮孤帆》P18 总攻任务书 **D6「商店页与短视频素材」**  
> 状态：**DRAFT（P18 未验收）** — 所有产出均为草案；**最终版必须换成验收通过的构建 + 完整 SHA**。  
> 仓库：`ocean-roguelike`｜分支：`deliver/P18-D6`｜基线：`main @ 28244a074c7b9d66eeaa8784973392cf43709bac`  
> 日期：2026-12-17  
> 边界：只写发行文档与截图脚本；未改 `js/**`、`assets/**`、`game.js`、`game.json`、`project.config.json`、`tools/**`、`server/**`；未跑 build-* / vite / release-check / publish.sh；未部署、未 push。

---

## 1. 交付内容

| 交付项 | 文件 | 状态 |
|---|---|---|
| 3 条卖点 + 真实画面证据矩阵 | [01-卖点与证据矩阵.md](01-卖点与证据矩阵.md) | 完成（含 pass-2 修订；每条有实机帧/代码/探针） |
| 商店页文案（标题/短描述/长描述/标签/话题/更新说明） | [02-商店页文案.md](02-商店页文案.md) | 完成（短描述 A 35 字 / B 42 字 / C 37 字） |
| 封面文案与版式 2 套 | [03-封面文案与版式.md](03-封面文案与版式.md) | 完成文案与安全区；成稿图待验收构建重做 |
| 10 张截图清单 | [04-十条截图清单.md](04-十条截图清单.md) | 完成；含 SC-01~SC-10、当前证据/待录状态 |
| 15s 竖屏分镜 | [05-竖屏分镜-15s.md](05-竖屏分镜-15s.md) | 完成；逐镜标实机/待录，总 15.0s |
| 30s 竖屏分镜 | [06-竖屏分镜-30s.md](06-竖屏分镜-30s.md) | 完成；总 30.0s |
| 60s 竖屏分镜 | [07-竖屏分镜-60s.md](07-竖屏分镜-60s.md) | 完成；总 60.0s |
| 尺寸/时长/码率/字幕清单 | [08-素材规格与字幕清单.md](08-素材规格与字幕清单.md) | 完成（含 SRT 文本时间轴） |
| 合规逐项检查表 | [09-合规检查表.md](09-合规检查表.md) | 完成（权限/年龄/沉浸提示/字体与素材版权/绝对化/PvP/收益承诺） |
| 发布净稿（运营复制用） | [10-发布复制稿.txt](10-发布复制稿.txt) | 完成；禁用词扫描通过 |
| pass-2 复核记录 | [11-pass-2复核记录.md](11-pass-2复核记录.md) | 完成（新视角评审 + 自检 + 修订） |
| main 基线实机截图 14 张 + manifest | [screenshots/main-28244a0/](screenshots/main-28244a0/) | 本卡实拍（`main @ 28244a0`，0 页面错误） |
| P18 候选分支证据帧 11 张 | [screenshots/p18-candidate-A5-616dcf6/](screenshots/p18-candidate-A5-616dcf6/)、[screenshots/p18-candidate-B1-1a5e87f/](screenshots/p18-candidate-B1-1a5e87f/) | 候选分支真实帧（未验收，DRAFT） |
| 截图脚本 | [scripts/capture_p18d6_shots.py](scripts/capture_p18d6_shots.py)、[scripts/capture_p18_branch_tide.py](scripts/capture_p18_branch_tide.py) | 可复跑；只读运行，不改游戏代码 |
| 交付报告 | [REPORT_P18-D6.md](../../REPORT_P18-D6.md) | 改了什么 / 素材清单 / 复跑方式 / 残留待拍板 |

---

## 2. 三条卖点（DRAFT）

1. **五艘船，五套活法**：帆船顺浪追射、撞角船船首顶鱼、灯船灯域庇护、破冰号冲刺冻缓、渔火号尾迹点燃——换艘船，重学一次走位。
2. **五海五王，会预警，也会狂潮**：五位区域首领各有预警；血线压到四成进入狂潮相位，换招式、改地形，招式后还有力竭窗口。
3. **海王试炼：五王连战，一条命**：一条命连打五位海王；每斩一王回 30% 船体、再选一张卡；五王全斩试炼通过，失败可原模式重来。另有每日潮汐（每日固定种子/契约/词缀，只记首次结果）。

> 详细证据与禁止延伸见 [01-卖点与证据矩阵.md](01-卖点与证据矩阵.md)。

---

## 3. 重要前提（务必先看）

1. **P18 未验收**：三条卖点对应实现目前在候选分支——
   - `deliver/P18-A5 @ 616dcf6f1fcf9c882a35e79bb8020cfe25d2a568`（五船规则差异）
   - `deliver/P18-B1 @ 1a5e87fab812a6e1e1e2d5ae751b4637192021a4`（海王试炼/每日潮汐，内含 B3 狂潮相位 `fa864c7`）
   二者均不在 `main @ 28244a0`；本卡只写文档与截图脚本，未合入这些分支。**最终对外所有截图/成片/文案必须换成验收通过的构建 + 完整 SHA**。
2. **main 基线已知限制**：`main @ 28244a0` 在 1280×720/1920×1080 冷启动报 `gap is not defined`（B1-1 `da9f930` 已修、未合入 main）。本卡 main 实拍采用 `960×540 + dsf=2 → 1920×1080` 与 `540×960 + dsf=2 → 1080×1920` 真实渲染，不拉伸。
3. **候选分支证据不是最终素材**：`screenshots/p18-candidate-*` 只用于证明“机制已实现、画面可拍到”；`SC-03` 五船局内特写、五王连续录屏、海王试炼/每日潮汐竖屏录屏仍为 **待录**。
4. **合规缺口**：`js/boot.js` 的 12+ 与 8 句健康忠告当前未被入口引用且被 `packOptions.ignore` 排除（运行时看不到）；`js/legal.js` 仍有 `【运营主体全称】` 等占位；官方 12+ 标识未替换；`assets/` 美术来源（Meowa）与 keyart/字体授权未归档；详见 [09-合规检查表.md](09-合规检查表.md)。

---

## 4. 复跑

```bash
# 1) main 基线实机截图（只读，不改游戏代码）
python3 docs/handoff/P18/D6/scripts/capture_p18d6_shots.py

# 2) P18-B1 狂潮相位复拍（需先把 B1 bundle 恢复为独立 worktree）
#    git fetch <P18-B1.bundle> refs/heads/deliver/P18-B1:refs/heads/deliver/P18-B1
#    git worktree add --detach /tmp/wt_b1 refs/heads/deliver/P18-B1
python3 docs/handoff/P18/D6/scripts/capture_p18_branch_tide.py --repo /tmp/wt_b1 --out docs/handoff/P18/D6/screenshots/p18-candidate-B1-1a5e87f/boss-tide-phase-1920x1080.png

# 3) 证据自检
python3 docs/handoff/P18/D6/scripts/validate_p18d6.py
```

---

## 5. 阅读顺序

1. [01-卖点与证据矩阵.md](01-卖点与证据矩阵.md)
2. [02-商店页文案.md](02-商店页文案.md)（或直接复制 [10-发布复制稿.txt](10-发布复制稿.txt)）
3. [03-封面文案与版式.md](03-封面文案与版式.md)
4. [04-十条截图清单.md](04-十条截图清单.md)
5. [05-竖屏分镜-15s.md](05-竖屏分镜-15s.md) / [06-竖屏分镜-30s.md](06-竖屏分镜-30s.md) / [07-竖屏分镜-60s.md](07-竖屏分镜-60s.md)
6. [08-素材规格与字幕清单.md](08-素材规格与字幕清单.md)
7. [09-合规检查表.md](09-合规检查表.md)
8. [11-pass-2复核记录.md](11-pass-2复核记录.md)
9. [REPORT_P18-D6.md](../../REPORT_P18-D6.md)
