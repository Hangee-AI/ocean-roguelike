# P21-INT2 真实对局日志摘要

> 真实 `js/game.js` `Game.update(1/30)` 驱动；无渲染加速，日志记录每面板/选择/奇遇/改造/进化/潮涌时间线。原始 JSON 同目录。

## 1. 三局完整 solo

| 局 | 种子/流派 | 结果 | 时长 | 面板/选择 | 单选校验 | 奇遇 | 船体改造 | 进化 | 首进化 | 潮涌 |
|---|---|---|---:|---:|---|---:|---:|---|---:|---:|
| solo_sim1_gunner | sim1/gunner | 胜 11770分 | 180.03s | 10/10 | picksRequired=[1] 违规0 | 1 | 2 (counterPlating, anchorPulse) | 1 (连环炮阵) | 80.02s | 3 次 |
| solo_sim3_newgear | sim3/newgear | 败 10172分 | 178.4s | 10/10 | picksRequired=[1] 违规0 | 2 | 2 (winchHook, launchDeck) | 1 (连环炮阵) | 80.02s | 3 次 |
| solo_sim2_control | sim2/control | 败 10426分 | 171.13s | 10/10 | picksRequired=[1] 违规0 | 2 | 2 (winchHook, wakeRudder) | 1 (深渊潮汐) | 80.02s | 3 次 |

### 每局关键时间线

#### solo_sim1_gunner
- 面板数/选择数：10/10；每面板 `picksRequired` 全为 [1]；单选违规 0。
- 首个面板（6.01s, kind=opening_supply, title=「卡牌教学 · 三选一」, picksRequired=1）：选项 ['获得 水雷', '舷侧火炮', '获得 斩浪斧']；选择 舷侧火炮 → 面板关闭=True。
- 奇遇：46.18s 「劈开酒桶」tag=未知 effect=barrelUnknown。
- 船体改造：[(78.02, 'counterPlating'), (137.85, 'anchorPulse')]（已持有 counterPlating, anchorPulse）。
- 进化：[(80.02, 'broadside', 'base', ['连环炮阵'])]。
- 潮涌触发：[(12.54, 1), (45.02, 2), (55.69, 3)]。

#### solo_sim3_newgear
- 面板数/选择数：10/10；每面板 `picksRequired` 全为 [1]；单选违规 0。
- 首个面板（6.01s, kind=opening_supply, title=「卡牌教学 · 三选一」, picksRequired=1）：选项 ['舷侧火炮', '获得 唤潮螺', '获得 斩浪斧']；选择 获得 斩浪斧 → 面板关闭=True。
- 奇遇：45.22s 「劈开酒桶」tag=未知 effect=barrelUnknown。
- 船体改造：[(76.62, 'winchHook'), (141.53, 'launchDeck')]（已持有 winchHook, launchDeck）。
- 进化：[(80.02, 'broadside', 'base', ['连环炮阵'])]。
- 潮涌触发：[(21.81, 1), (48.88, 2), (80.92, 3)]。

#### solo_sim2_control
- 面板数/选择数：10/10；每面板 `picksRequired` 全为 [1]；单选违规 0。
- 首个面板（6.01s, kind=opening_supply, title=「卡牌教学 · 三选一」, picksRequired=1）：选项 ['舷侧火炮', '获得 唤潮螺', '获得 斩浪斧']；选择 获得 唤潮螺 → 面板关闭=True。
- 奇遇：34.15s 「敲钟聚鱼」tag=未知 effect=bellSpawn。
- 船体改造：[(66.06, 'winchHook'), (158.56, 'wakeRudder')]（已持有 winchHook, wakeRudder）。
- 进化：[(80.02, 'whirlpool', 'base', ['深渊潮汐'])]。
- 潮涌触发：[(13.87, 1), (27.75, 2), (45.48, 3)]。

## 2. 海王试炼一局

- 结果：胜，时长 59.13s，分数 6776，击破 5/5，评级 A。
- 面板/选择：6/6，`picksRequired`=[1]，单选违规 0；奇遇 1；潮涌 2。
- 五王：
  - 珊瑚礁母（reef）清=True 二阶段=2 phase2At=5.8s 0.8–11.2s
  - 冰海巨鲸（ice）清=True 二阶段=2 phase2At=18.0s 12.2–20.8s
  - 焚村海妖（village）清=True 二阶段=2 phase2At=28.8s 21.7–32.9s
  - 沉船缝合怪（graveyard）清=True 二阶段=2 phase2At=42.7s 33.8–48.7s
  - 裂谷之喉（trench）清=True 二阶段=2 phase2At=56.6s 49.5–58.3s
