# B1-2 开局 30 秒节奏 · 交付索引

> **状态：部分交付，B1-2 未收口；不得据此宣称 B1 整体通过。**
> 10 局已实测并留存原始数据、10 秒桶、关键帧和录屏。首升级仅 **2/10** 落在 25–40 秒，**8/10 晚于 40 秒**。6 秒开局补给已与自然首升级分开统计。

- 基线：`28244a074c7b9d66eeaa8784973392cf43709bac` / `origin/main`。
- 分支：`deliver/B1-2`。
- 第一批 commit：`9daf46f`（代码 + 前 5 局）。
- 卡外 commit：`6cbc986`（仅 `tools/regress/run.py` 的 `world` 白名单一行，来源 `bb36898`）。
- 第二批证据：包含在本批最终文档提交中，准确 SHA 见 `git log origin/main..HEAD`。
- 推送：本环境无 GitHub 凭据，`git push` 返回 `could not read Username`；远端 SHA 未取得。本地 SHA 不得当作远端 SHA。

## 1. 代码 diff / 文件路径

只修改用户允许的 4 个业务文件；另按明确授权单独修改 regression 白名单：

| 文件 | 改动 |
|---|---|
| `js/onboarding.js` | `control.at: 6→3`；目标/首升级文案区分“经验”与“开局补给” |
| `js/game.js` | 记录自然 XP `Lv2→Lv3`；区分 `opening_supply` / `natural` 来源；新增只读分析字段与 `run_first_upgrade`；不改变发奖数量、经验、刷怪或掉落 |
| `js/levelup.js` | 开局补给面板显示“开局补给 · 三选一”，不再显示“第一次升级”指导 |
| `js/telemetry.js` | **最终未修改**；来源字段放在既有 `run_levelup.props` 内，无需改遥测封装 |
| `js/config.js` | **D4 唯一数值杠杆**：`ship.regen 0.365→0.32` |
| `tools/regress/run.py` | 卡外：Monkey 合法结束于 `world`，单独 commit `6cbc986` |

完整业务补丁：[`batch-01/code.patch`](batch-01/code.patch)（首批提交时 diff；第二批无业务代码变化）。最终也可用：

```bash
git diff 28244a0..HEAD -- js/config.js js/game.js js/levelup.js js/onboarding.js
```

未修改 `js/menu.js`、`js/pixelfx/**`、玩法判定、经验曲线、刷怪/掉落数值。

## 2. 10 局原始表与 10 秒桶

- [`all-10/runs.csv`](all-10/runs.csv)：10 局首升级、冷启动、提示、输入有效性、无击杀间隔。
- [`all-10/buckets-10s.csv`](all-10/buckets-10s.csv)：每局 `00–10 / 10–20 / 20–30` 三桶，共 30 行。
- [`all-10/summary.json`](all-10/summary.json)：机器可读汇总。
- [`batch-01/runs.csv`](batch-01/runs.csv)、[`batch-01/buckets-10s.csv`](batch-01/buckets-10s.csv)、[`batch-01/summary.json`](batch-01/summary.json)。
- [`batch-02/runs.csv`](batch-02/runs.csv)、[`batch-02/buckets-10s.csv`](batch-02/buckets-10s.csv)、[`batch-02/summary.json`](batch-02/summary.json)。
- [`raw/`](raw/)：`run-01.json` … `run-10.json`，含逐次 XP、面板、提示、采样、真实点击与墙钟。
- [`videos/`](videos/)：`run-01.webm` … `run-10.webm` 与 `SHA256SUMS.txt`。
- [`screenshots/`](screenshots/)：3/5/6/18/30 秒及首次自然升级面板。

### 首升级（D2：Lv2→Lv3，6 秒补给不计）

| 局 | 秒 | 25–40s |
|---|---:|---|
| 01 | 48.383 | 否 |
| 02 | 34.817 | 是 |
| 03 | 44.783 | 否 |
| 04 | 37.850 | 是 |
| 05 | 55.517 | 否 |
| 06 | 45.883 | 否 |
| 07 | 47.417 | 否 |
| 08 | 48.483 | 否 |
| 09 | 43.017 | 否 |
| 10 | 49.450 | 否 |

中位数 `46.650s`，范围 `34.817–55.517s`。**该项未达到 25–40 秒验收目标。**

### 0–30 秒摘要

- 10 局均有完整三桶、有效摇杆输入、实际航程，页面异常为 0。
- 6 秒均出现且只出现两张“开局补给”卡（`picksPerLevel` 原规则未改），均标为 `opening_supply`。
- `control` 提示均在局内约 `3.017s` 触发；约 5 秒截图可见完整文案，非模态，不阻挡摇杆。
- 第二批逐次 kill 事件完整：0–30 秒最长无击杀间隔分别为 `3.000 / 3.883 / 3.533 / 3.733 / 5.767s`，均 ≤6s。第一批未保存逐次 kill 事件，表中标 `not_recorded`，不回填、不估算。
- 上述“无击杀间隔”按 `director.time`，面板暂停不计时；它不是“无任何事件/无玩家操作”的严格空等证明。

## 3. 取证环境与限制

- `960×540`、DPR 1、全新 context / localStorage；真实鼠标点击和拖动。
- 预览页鼠标 adapter 的 pointer ID 在 move/up 不一致；仅在浏览器初始化脚本中固定为 1，未改仓库 `preview.html` 或游戏判定。
- 正式逻辑数据使用原 `update(1/30)` 逐帧推进，时钟为 `director.time`；没有修改 `dt` 数值、经验、怪物或随机数。
- 录屏是软件渲染 + 逻辑步进下的时间压缩/跳帧证据，**不是 30 秒真实性能或真机触控录像**。
- 冷启动为真实墙钟，**两个起点分开报，不合并成一个“3 秒”**：

| 起点 | 终点 | 10 局实测 | 是否 ≤3s |
|---|---|---|---:|
| 最后一次点“启航” | 局内可操作 | `1.754–1.872s` | **通过** |
| 页面加载 | 经主菜单/海图/剧情进局可操作 | `3.560–4.159s` | **不通过** |

  主菜单可见 `260.9–362.8ms` 只说明菜单渲染快，不能替代上面任何一条。
- 1280×720 冷启动：受 B1-1 的 `js/menu.js` 未声明 `gap/ch` 已知问题阻塞；未改 `menu.js`，按任务要求记录并跳过，不以 960×540 冒充该项。

## 4. 复跑

```bash
python -m http.server 8123 --bind 127.0.0.1
# 另一终端；需要 Playwright Python 与 Chrome
python docs/handoff/B1/B1-2/tools/collect_opening.py \
  --out /tmp/b12-rerun --from-run 1 --count 5 \
  --logic-step --observe-seconds 75 --render-every 0
python docs/handoff/B1/B1-2/tools/summarize.py \
  --evidence docs/handoff/B1/B1-2 --all
```

采集器不会调用加经验、加怪、升级、随机数注入或跳关接口；`_gainXp` 仅包装记录。

## 5. 门禁

最终实测：

| 门禁 | 结果 | 原始日志 |
|---|---|---|
| `node tools/build-gate.mjs --skip-sim` | **EXIT 0，104 个 JS / 239 imports，PASS** | `logs/build-gate-final.log` |
| `npm run check:text` | **33 项，失败 0** | `logs/check-text-final.log` |
| `/tmp/b12-venv/bin/python tools/regress/run.py` | **327 项，失败 0，EXIT 0** | `logs/regress-after-whitelist-327-0.log`、`logs/regress-tail.txt` |

首次全量回归为 `326/1`，失败是 `Monkey: 页面仍可交互` 的 `world` 白名单；原始日志保留在 `logs/regress-batch1-326-1.log`。随后只应用 `bb36898` 的那一行并单独提交 `6cbc986`，复跑得到 `327/0`。没有伪报首次结果。
