# P18-D6R · 素材实拍补全（DRAFT）

> 接续 **P18-D6**（`deliver/P18-D6 @ f66a8a9`）：把 D6 分镜中「待录」的五船规则特写、五王连拍、每日潮汐竖屏帧录掉。  
> 状态：**DRAFT（P18 未验收）** —— 素材来自候选分支 `deliver/P18-A5 @ 616dcf6` 与 `deliver/P18-B1 @ 1a5e87f`（含 B3），最终必须用验收通过的构建重拍并写完整 SHA。  
> 仓库：`ocean-roguelike`｜本分支：`deliver/P18-D6R`（基于 `deliver/P18-D6 @ f66a8a9`）｜日期：2026-12-17  
> 边界：只新增 `docs/handoff/P18/D6R/**`、更新 `docs/handoff/P18/D6/manifest.json`；**未改** `js/**`、`assets/**`、`game.js`、`game.json`、`project.config.json`、`tools/**`、`server/**`；未把 `docs` 加进打包白名单；未写入任何 token。

---

## 1. 交付内容

| 交付项 | 路径 | 说明 |
|---|---|---|
| 五船规则局内特写 5 条（1080×1920 / 7.0s / 30fps） | `videos/ncgf_p18d6r_dyvid_V30-03..07_*.mp4` | 帆船顺浪追射 / 撞角船船首撞角 / 灯船灯域弹开 / 破冰号冲刺撞鱼 / 渔火号尾迹点燃；每条窗口内规则计数均 >0 |
| 五船海报帧 5 张（1080×1920 PNG） | `frames/ship_rules/*poster_1080x1920*.png` | 对应规则首次触发帧；原生 1080×1920 GL 渲染 |
| 五王连拍帧 20 张 | `frames/bossrush/1920x1080/`、`frames/bossrush/1080x1920/` | Boss Rush **一局内**五王各 1 帧登场 + 1 帧狂潮相位，横竖各一套 |
| 每日潮汐帧 3 张（1080×1920） | `frames/daily/1080x1920/` | 当天真实种子 20261217 模式面板 / 局内契约 HUD / 结算页 |
| SRT 字幕 8 份（每句 ≤10 字） | `srt/*.srt` | 5 条五船视频 + 五王连拍序列（横/竖）+ 每日潮汐序列 |
| 连拍预览视频 3 条 | `videos/*sequence*.mp4` | 由同局真实帧按顺序合成（Boss 横/竖各 20s；每日 9s），DRAFT 预览 |
| 素材台账 | `videos/ship_clips_manifest.json`、`frames/bossrush/bossrush_frames_manifest.json`、`frames/daily/daily_frames_manifest.json` | 每项含 commit / 种子 / 录制参数 / 状态 / SHA256 / 规则触发明细 |
| **更新后的 D6 manifest** | [`../D6/manifest.json`](../D6/manifest.json) | 标记哪些从「待录」→「已录（DRAFT）」、所用 commit、SHA256；含 44 项 assets / 13 项状态变更 |
| 录制脚本 | `scripts/capture_five_ship_clips.py`、`scripts/capture_bossrush_frames.py`、`scripts/capture_daily_tide_frames.py`、`scripts/build_deliverables.py`、`scripts/validate_p18d6r.py` | 均只读运行道具 worktree；录制参数写在脚本头注释 |
| 校验结果 | `evidence/validation.json` | 自检 PASS |
| 报告 | [REPORT_P18-D6R.md](REPORT_P18-D6R.md) | 做法 / 复跑 / manifest 变更 / 残留 |

---

## 2. 复跑

```bash
# 0) 独立 worktree（只读；不污染交付分支）
git worktree add --detach /tmp/wt_a5 616dcf6f1fcf9c882a35e79bb8020cfe25d2a568
git worktree add --detach /tmp/wt_b1 1a5e87fab812a6e1e1d5ae751b4637192021a4

# 1) 五船规则 7s 视频 + SRT + 海报（约 11 分钟，无头软件 GL）
python3 docs/handoff/P18/D6R/scripts/capture_five_ship_clips.py --repo /tmp/wt_a5

# 2) 五王连拍 20 帧（横竖各 10，一局一整套）
python3 docs/handoff/P18/D6R/scripts/capture_bossrush_frames.py --repo /tmp/wt_b1

# 3) 每日潮汐 3 帧（使用系统当天真实日期，不注入 __TIDE_DAY）
python3 docs/handoff/P18/D6R/scripts/capture_daily_tide_frames.py --repo /tmp/wt_b1

# 4) 连拍预览视频 + 全量 SRT + 更新 D6 manifest + sha256
python3 docs/handoff/P18/D6R/scripts/build_deliverables.py

# 5) 自检
python3 docs/handoff/P18/D6R/scripts/validate_p18d6r.py
```

> 每日潮汐帧的「当天真实日期」固定在拍摄日 2026-12-17（种子 `20261217`）；隔日重跑会得到新的真实日期种子，需同步更新 manifest/文件名日期标签。

---

## 3. 重要说明（DRAFT 前提与如实披露）

1. **P18 未验收**：A5/B1 不在 `main @ 28244a0`；全部素材为候选分支 DRAFT，验收构建合入后必须重录。
2. **每日潮汐无交互式「契约选择」界面**：P18-B1 的 2 条契约 + 1 个精英词缀由日期哈希固定，展示在模式面板底部（种子/状态/词缀）、局内 HUD 右上（`种子 20261217 · 重浪/丰潮`）与结算页；本卡如实交付「种子面板 / 契约 HUD / 结算」三帧，manifest 标记 `contract_selection_ui=false`。
3. **结算页拍摄辅助**：为使每日潮汐跑到完整 180s 结算，录制时保持玩家 `invincible>0`（等同 preview `?god=1` 口径）；不改变种子/契约/词缀/结算文案；画面无调试标识。
4. **无头软件 GL 限制**：五船视频录制时仅程序化海面 GL 离屏层以 540×960 渲染后 2× 合成（实体/UI/海报帧仍原生 1080×1920）；H.264 目标 10 Mbps 2-pass，音频为 48k 立体声静音 AAC 占位（无头无法录 WebAudio）。验收版需真机/硬件 GL 重录。
5. **合规缺口未解决**：`js/boot.js` 12+ 与 8 句健康忠告仍未接入启动路径；`js/legal.js` 仍含 `【运营主体全称】` 等占位；AppID 仍占位；美术/keyart 授权与 AI 记录台账未归档；官方 12+ 标识未替换（均待 lead/运营/法务）。
