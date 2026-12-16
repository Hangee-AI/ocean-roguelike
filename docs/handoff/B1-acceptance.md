# B1 验收对应表 · B1-2 补充

> 基线 `28244a0`，分支 `deliver/B1-2`。本表只对 **B1-2 本批实测**负责，不签 B1 整体 PASS，也不替其他任务作结论。
> **总判定：B1-2 部分交付、未收口。** 主要失败项是“首升级 25–40 秒”不稳定：10 局仅 2 局达标。

## 附录 A 逐项对应

| # | 验收项 | 证据 / 文件路径 | 实测结果 | 判定 |
|---|---|---|---|---|
| 1 | 3 秒内进入可操作 | `B1/B1-2/all-10/runs.csv` 的 `menuVisibleMs`、`launchToOperableMs`、`operableMsFromNavigationStartMs`；`raw/run-*.json` | 主菜单可见 `260.9–362.8ms`；点最后一次“启航”到局内可操作 `1.754–1.872s`；但从页面加载经海图/剧情到局内为 `3.560–4.159s` | **分口径**：主菜单/启航后满足；若要求首次完整导航进局 ≤3s，则 **未达到**。需验收人明确“进入可操作”的起点与是否含海图剧情 |
| 2 | 0–30 秒无 >6 秒空等 | `B1/B1-2/all-10/runs.csv` 的 `longestNoKillGap0to30DirectorTime`；`buckets-10s.csv`；第二批 `raw/run-06..10.json` 的 `killEvents` | 第二批最长无击杀间隔 `3.000/3.883/3.533/3.733/5.767s`；第一批缺逐次 kill 事件，未计算。三桶完整，6 秒面板为主动选卡且暂停局内钟 | **未见 >6s 无战斗间隔，但证据不覆盖第一批且不等于严格“无任何空等”**；不签无条件 PASS |
| 3 | 首升级 25–40 秒 | `B1/B1-2/all-10/runs.csv`、`summary.json`；每局 `panels[].firstNaturalReachedAt` | `48.383/34.817/44.783/37.850/55.517/45.883/47.417/48.483/43.017/49.450s`；中位 `46.650s`；**2/10 达标，8/10 >40s** | **未通过** |
| 4 | 提示不挡操作 | `B1/B1-2/screenshots/run-*-03s.png`、`05s.png`；`raw` 的 `tips`、`joystick`、`ship`；`videos/` | `control` 均在 `3.017s` 触发；开场 intro 期间 HUD 暂时隐藏，约 5s 完整可见；非模态，10 局均有有效摇杆和实际航程。6s 补给面板是模态选卡，与操作提示分开 | **通过（960×540 浏览器口径）**；真机触控/1280 仍未覆盖 |
| 5 | 无直接加怪/加经验 | `B1/B1-2/batch-01/code.patch`；`git diff 28244a0..HEAD -- js/`；采集工具 `tools/collect_opening.py` | 未改刷怪、经验曲线/掉落；唯一数值为 D4 `regen 0.365→0.32`。采集仅包装 `_gainXp` 记录，不调用注入；自然升级由 XP 结算触发，6s 补给保持原发卡路径 | **通过（代码与采集路径审计）** |
| 6 | diff/路径、10 局桶、0–30 摘要、录屏、索引、逐项表 | `B1/B1-2/README.md`、`raw/`、`all-10/buckets-10s.csv`、`batch-01|02/README.md`、`videos/`、`screenshots/`、本文件 | 10 份 JSON、30 行桶、10 段 webm、每局关键帧、SHA-256、代码 diff、环境与门禁日志均在 `docs/handoff/B1/B1-2/` | **证据已交付**；录屏为逻辑步进/软件渲染的时间压缩证据，非真机性能视频 |

## D2 口径

- `0:06` 补给：`opening_supply`，面板标题“开局补给 · 三选一”，**不计首升级**。
- 首升级：自然经验 **Lv2→Lv3**，记录 `_firstNaturalLv3At` 与首次自然选择面板打开时间。
- 原有 `run_levelup` 保留，新增 `source/openingSupply/firstNaturalLv3/reachedAt/openedAt`，并新增 `run_first_upgrade`。
- 未把补给造成的 Lv1→Lv2 当作首升级，也未把后续 `Lv3→Lv4` 算作首次。

## 已知外部阻塞与未覆盖

1. **1280×720 冷启动**：`js/menu.js` 的 `gap/ch` 未声明崩溃属 B1-1；本任务未修改该文件，按指示记录并跳过。实测 `gap is not defined`、`window.__game` 未建立；结果与黑屏截图见 `B1/B1-2/logs/cold-start-1280/`。
2. **抖音真机**：本环境只有桌面 Chrome + SwiftShader，未提供真机/平台 API 性能证据。
3. **推送**：环境无 GitHub 凭据，`git push` 未能执行成功；因此只有本地 commit SHA，无远端 SHA。恢复授权后应推送同一分支并核对 `git ls-remote`。
4. **门禁**：build `104/239 PASS`、text `33/0`；全量回归首次 `326/1`（`run.py:985` 的 world 白名单），按授权单独应用 `bb36898` 的一行并提交 `6cbc986` 后，复跑 **327/0、EXIT 0**。日志见 `B1/B1-2/logs/`。

## 下一步建议（不扩大本任务改动）

首升级中位数仍约 46.65s，说明“只把提示提前 + D4 小幅降回复”不足以让 10 局稳定进入 25–40s。后续若要继续调平衡，应由 owner 明确允许的第二个杠杆（例如早期经验/拾取/刷怪）并重新做同机、同视口、同策略前后对照；不得用测试注入或把 6 秒补给计入首升级来美化结果。
