# P21-18 战前备战 2.0 · 证据索引

- 仓库：`https://github.com/Hangee-AI/ocean-roguelike.git`
- 基线：tag `p20-rc2`（`5747608`）
- 分支：`deliver/P21-18`
- 采集脚本：`tools/capture_18.py`（只读运行时，localStorage 注入测试档；不改源码、不落盘到包内）

## 1. 目录说明

| 路径 | 内容 |
|---|---|
| `flow/flow_1280x720.mp4` | 桌面流程录屏（12.1s）：主菜单 → `起锚出海` → 战前备战 → 选船（破冰号）→ 选初始武器（海豚伙伴）→ 确认出航 → 局内首帧（已裁掉加载空等） |
| `flow/flow_390x844.mp4` | 竖屏流程录屏（10.0s）：同一路径的 390×844 版本 |
| `screens/prep_320x568.png` | 320×568 战前备战（混合解锁档：4/5 船、3/6 初始武器；含锁定态） |
| `screens/prep_390x844.png` | 390×844 战前备战 |
| `screens/prep_1280x720.png` | 1280×720 战前备战 |
| `screens/prep_390x844_selected.png` | 390×844 选中撞角船 + 引雷桅杆后的状态（在用/已携带/预览同步） |
| `screens/prep_fresh_390x844.png` | 清档新号：默认帆船 + 舷侧火炮，蓝图船与未解锁初始武器清楚标「未解锁」 |
| `screens/layout_probe.json` | 4 视口（320×568 / 390×844 / 1280×720 / 960×540）布局探针：0 重叠、0 越界、无 console/page 错误 |
| `screens/menu_390x844.png` | 流程入口主菜单（`起锚出海`） |
| `hud/prep_selected_1280x720.png` | 备战页选定态：破冰号在用 / 本局携带 舷侧火炮·船首弩·海豚伙伴 |
| `hud/ingame_firstframe_1280x720.png` | 同一配置确认出航后的局内首帧：首帧 HUD 构筑条 `炮1 豚1 弩1`，船体为破冰号 |
| `hud/compare_prep_vs_ingame_1280x720.png` | 备战页 ↔ 局内首帧上下对照合成图 |
| `hud/verify_firstframe.json` | 备战期望 vs 局内实际（ship / artHullId / rule / weapons）与重启后持久化、存档字段记录 |
| `old-save/old_save_load.json` | 旧档读取记录：`ocean_meta_v1`（无 ship / 无 loadout、含旧 `anchorUnlock`）迁移后遗物/改造/负载逐项保留，旧键保留，选船后旧进度不丢 |
| `old-save/old_save_prep_390x844.png` | 旧档载入后的战前备战截图 |
| `gates/build-gate.txt` | `build-gate --skip-sim` / `check:text` / `package-check` / `check_single_source` / `check_old_style` 输出 |
| `gates/regress.txt` | `python3 tools/regress/run.py --quick` 输出 |
| `gates/ui-snapshots.txt` | `python3 tools/ui_snapshots/run.py` 输出：18/18 PASS（主菜单快照有 0.0026–0.0039% 抗锯齿级差异，均在阈值内） |
| `gates/release-check.txt` | `node tools/release-check.mjs --skip-sim` 输出：5/5 PASS（模拟器编译项标注未验证） |
| `gates/648.txt` / `gates/648-results.json` | `tools/sim/run_sim.py` 648 局（81 种子×4 流派×2 臂）：items 90.1% / noitems 62.3% / 依赖差 27.8pp / 0 错误，与 P20-13 定稿一致 |
| `probe_extra.json` | 补充探针：船型页「设为在用」↔备战同步与重启保留、锁定船/武器回执、模式面板叠层关闭、关闭/返回、再战复用且可改、同屏双人 2 名玩家同配置 |
| `tools/probe_extra_18.py` | 补充探针脚本 |
| `capture_result.json` | 采集脚本原始返回（含各视口、旧档、HUD 对照、流程录音摘要） |

## 2. 复跑

```bash
python3 docs/review/p21/18/tools/capture_18.py
```

脚本会自动起本地静态服务、使用本机 Chrome/Chromium 无头模式打开 `preview.html`（`tt` 垫片来自预览页），
不修改源码与正式存档；测试档只注入到当前浏览器上下文 localStorage。

## 3. 说明

- 录屏在采集后裁掉了开头静态加载段（保留主菜单→备战→选船→选武器→确认出航→局内首帧的完整交互）。
- 测试档说明：
  - 三视口截图使用「混合解锁档」：遗物 500、船肋/风帆 Lv1、3 个初始武器解锁（船首弩/引雷桅杆/海豚伙伴）、
    蓝图 `ship_icebreaker` 已解锁、`loadout=["ballista"]`、`ship="sail"`，可同时看到在用/可选/未解锁三态。
  - HUD 对照/录屏使用「全解锁档」：6 个初始武器解锁、`ship_icebreaker` 已解锁、`loadout=["ballista"]`；
    录屏中把海豚伙伴装入第 2 槽并选破冰号为在用。
  - 旧档样本为改名日前 `ocean_meta_v1`（`v1`、120 遗物、`hull=2/sail=1/anchorUnlock=1/lightningUnlock=1`，无 `loadout`、无 `ship`）。
- 真人 5 秒实测未在本证据目录中伪造；由用户组织，本目录提供同等路径的桌面/竖屏流程录屏。
