# P22-Q10 现有模式与长线质量返修 · 报告

- 基线：`deliver/P21-INT1` @ `0a5ed24`
- 分支：`deliver/P22Q-10`
- 证据目录：`docs/review/p22q/10/`
- 结论：**通过**（模式价值一句话、无尽/每日返修、Boss Rush 独立成立、双人 3 局无死锁、前 20 局路径、所有模式结算给下一局提示、门禁全绿）

## 碰热文件

- `js/longline.js`：无尽段海况横幅/HUD/下一段预告；Boss Rush 出征提示「选 1 项」；每日条件/奖励文案；`_modeNextStep` 统一结算下一局提示；`_pauseTap` 退出时保存无尽/每日/Boss Rush 记录；`_nextUnlockHint` 长线目标提示。
- `js/trials.js`：`DAILY_TIDE.rules`、`dailyTidePlan` 增加 `affixText/rewardText`。
- `js/endless.js`：重做每段海况轮换 + 每 2 段海兽轮换（不再单调累乘）。
- 未触碰 `js/hud.js`、`js/menu.js` 视觉呈现、`js/levelup.js`、`js/config.js`、`js/biomeBoss.js`、`js/biomes*`、`js/result.js`（复用既有 `nextStep` 渲染链）。

## 交付物

| 验收项 | 证据 |
|---|---|
| 模式质量表（每模式一句话存在价值/独立规则/判定） | `mode_quality.md` §1 |
| 每模式 1 局记录 | `mode_quality.md` §2、`verify_q10.json` |
| 最弱 2 个模式返修说明（无尽/每日） | `mode_quality.md` §1/§3、`js/endless.js`、`js/trials.js`、`js/longline.js` |
| 前 20 局解锁路径表 | `mode_quality.md` §4 |
| 双人 3 局测试记录 | `mode_quality.md` §5、`verify_q10.json` → `coop` |
| 所有模式结算「下一局试什么」 | `verify_q10.json` → `nextSteps` / `records` |
| 门禁 | `gates/build-gate.txt`、`gates/check-text.txt`、`gates/check-pack.txt`、`gates/p18_gate.txt`、`gates/regress-full.txt` |

## 关键改动

1. **无尽不再无脑堆怪**：`EndlessMode` 改为 5 种海况轮换（鱼汛/重浪/疾流/精英潮/静潮），每段是不同攻防取舍；每 2 段海兽轮换（`endlessBossAt`）；HUD 阶段显示 `无尽 N · 海况`；结算给下一段海况与海兽预告。
2. **每日潮汐可读可记**：`dailyTidePlan` 输出 `affixText`（含应对提示）与 `rewardText`（首次遗物倍率/重玩规则）；开局横幅与结算页都显示；本地记录/首次/最佳照旧落库。
3. **Boss Rush 口径一致**：出征整备提示从「选 2 张」改为「选 1 项」（`openPicks=1/nodePicks=1`）；五王顺序、回血 30%、每王 20 遗物/通关 40 遗物、S/A/B/C 评级与本地记录保持独立。
4. **所有模式结算页给「下一局试什么」**：`_modeNextStep` 覆盖 solo/coop/endless/daily/challenge；Boss Rush 用既有复盘 `review.next`。
5. **退出不吞记录**：暂停→回船坞时，无尽/每日/Boss Rush 会先 `_finishRun(false)` + `_settleRun()` 落库再回菜单；失败照常结算。

## 门禁结果

- `node tools/build-gate.mjs --skip-sim`：PASS
- `npm run check:text`：PASS
- `npm run check:pack`：PASS
- `python3 tools/p18_gate.py`：PASS 22 / FAIL 0 / BLOCKED 0（`gates/p18_gate.txt`）
- `python3 tools/regress/run.py`：通过 737 项 / 失败 0 项（`gates/regress-full.txt`）

## 未解决 / 下一轮观察

- 无尽海兽轮换只替换 `game.boss` 并复用现有 5 个 Boss；不新增 Boss。
- 前 20 局路径表基于 648 遗物均值与现有船坞/图纸/契约/成就成本推算，未做 20 局真人长测（本轮不做外部盲测）。
