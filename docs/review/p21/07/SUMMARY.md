# P21-07 证据摘要（五 Boss 二阶段 / 击杀 / 团灭 / BossRush 复用）

> 浏览器无头模拟真实 `js/biomeBoss.js`；非真机、非手编。
> 轻伤=全程躲招击杀；重伤=起始 55/116 吃招后存活；团灭=起始 10/116 站桩（残血进二阶段后被击杀）；rush=`trial:true` 复用同一二阶段阈值。

## 二阶段阈值与机制

| Boss | 阈值(enrageAt) | 二阶段名 | 二阶段招式序列 | 机制变化 | 弱点/安全窗 | 玩家可用机制 |
|---|---|---|---|---|---|---|
| reef 珊瑚礁湖 | 56% (0.56) | 二阶段 · 珊瑚狂潮 | triple → sector → triple → cross | 三向礁刺轮转（留两道缝）；每轮多立珊瑚柱；珊瑚柱可挡扇形/三向礁刺 | 力竭期贴近礁母核心（exhausted 窗） | 把珊瑚柱当掩体挡礁刺，或贴内圈/钻扇区缝隙 |
| ice 冰裂海峡 | 54% (0.54) | 二阶段 · 冰川奔涌 | glacierSurge → charge → iceFalls → glacierSurge | 破冰冲锋升级为冰川奔涌（冲锋+沿路落冰）；新增浮冰掩体；撞浮冰仍触发长僵直 | 冲锋撞浮冰后的僵直 + 力竭核心 | 把巨鲸的直线冲锋引向浮冰，撞碎后趁僵直贴脸 |
| village 渔村浅滩 | 57% (0.57) | 二阶段 · 十字火局 | pyreCross → fire → pyreCross → fireWall | 十字火墙封路（退斜角象限）；火圈数量加密；额外点燃渔屋（烧完结出补给/引鱼） | 火墙散尽后的力竭窗口，贴近本体 | 主动点燃渔屋或借 BOSS 火点烧屋，烧完拿补给并借火圈清鱼 |
| graveyard 沉船墓场 | 53% (0.53) | 二阶段 · 五线绞杀 | broadside → anchor → broadside → volley | 三线舷炮升级为五线齐射；铁锚落区 +1；最近残骸被拖离原位，掩体位置改写 | 力竭期核心；舷炮有射缝、残骸可挡弹 | 躲到残骸背后挡炮线，或穿扇间射缝贴近 |
| trench 深渊裂谷 | 52% (0.52) | 二阶段 · 狂潮吸噬 | maelstrom → ring → maelstrom → voidFalls | 狂潮吸噬：环形冲击 + 沟底落石同来；吸力加重；沟缘塌下岩体改写掩体/卡位 | 环击只扫内圈到外圈：贴喉口内圈或退到外圈之外，力竭打核心 | 利用环击内/外安全带，把落石引到空处再贴喉口 |

珊瑚柱挡礁刺对照：无柱 shipHp 93.7 / 有柱 shipHp 100（应为 100）。

## 击杀/团灭/复用记录

| Boss | 样本 | 结果 | 用时(s) | 船体(起→终) | 二阶段触发血线 | 一阶段招式 | 二阶段招式 | 吃招次数 | 力竭窗 | 击杀事件 |
|---|---|---|---|---|---|---|---|---|---|---|
| reef | 首杀/轻伤 | 击杀 | 8.63 | 116→116 | 0.558 | sector | triple | 0 | 2次/最长2.2s | 1 |
| reef | 重伤击杀 | 击杀 | 18.27 | 55→36.1 | 0.558 | sector, cross | triple, cross | 3 | 5次/最长2.2s | 1 |
| reef | 团灭 | 团灭(船沉) | 6.4 | 10→-2.6 | 0.555 | sector | triple | 2 | 1次/最长1.9s | 0 |
| reef | BossRush复用 | 击杀 | 8.63 | 116→116 | 0.558 | sector | triple | 0 | 2次/最长2.2s | 1 |
| ice | 首杀/轻伤 | 击杀 | 8.7 | 116→116 | 0.534 | charge | glacierSurge | 0 | 2次/最长2.32s | 1 |
| ice | 重伤击杀 | 击杀 | 20.67 | 55→40.6 | 0.534 | charge, iceFalls | glacierSurge, iceFalls | 2 | 5次/最长3.1s | 1 |
| ice | 团灭 | 团灭(船沉) | 7.7 | 10→-4.4 | 0.538 | charge | glacierSurge | 2 | 1次/最长3.1s | 0 |
| ice | BossRush复用 | 击杀 | 8.7 | 116→116 | 0.534 | charge | glacierSurge | 0 | 2次/最长2.32s | 1 |
| village | 首杀/轻伤 | 击杀 | 8.73 | 116→106 | 0.567 | fire | pyreCross | 0 | 2次/最长2.2s | 1 |
| village | 重伤击杀 | 击杀 | 16.23 | 55→29.8 | 0.567 | fire, fireWall | pyreCross | 1 | 4次/最长2.2s | 1 |
| village | 团灭 | 团灭(船沉) | 7.4 | 10→-0.0 | 0.564 | fire | pyreCross | 1 | 2次/最长2.2s | 0 |
| village | BossRush复用 | 击杀 | 8.73 | 116→106 | 0.567 | fire | pyreCross | 0 | 2次/最长2.2s | 1 |
| graveyard | 首杀/轻伤 | 击杀 | 9.2 | 116→116 | 0.527 | volley | broadside | 0 | 2次/最长2.25s | 1 |
| graveyard | 重伤击杀 | 击杀 | 19.4 | 55→36.1 | 0.527 | volley, anchor | broadside, volley | 3 | 5次/最长2.25s | 1 |
| graveyard | 团灭 | 团灭(船沉) | 10.4 | 10→-2.6 | 0.526 | volley | broadside, anchor | 2 | 2次/最长2.25s | 0 |
| graveyard | BossRush复用 | 击杀 | 9.2 | 116→116 | 0.527 | volley | broadside | 0 | 2次/最长2.25s | 1 |
| trench | 首杀/轻伤 | 击杀 | 8.9 | 116→116 | 0.515 | ring | maelstrom | 0 | 2次/最长2.2s | 1 |
| trench | 重伤击杀 | 击杀 | 18.83 | 55→36.1 | 0.515 | ring, voidFalls | maelstrom, voidFalls | 3 | 5次/最长2.2s | 1 |
| trench | 团灭 | 团灭(船沉) | 6.53 | 10→-2.6 | 0.515 | ring | maelstrom | 2 | 1次/最长1.9s | 0 |
| trench | BossRush复用 | 击杀 | 8.9 | 116→116 | 0.515 | ring | maelstrom | 0 | 2次/最长2.2s | 1 |

检查汇总：

```json
{
  "thresholds_in_50_60": true,
  "content_matches_phase2": true,
  "five_distinct_move_seqs": true,
  "all_light_kills": true,
  "all_heavy_kills": true,
  "all_wipe_phase2_deaths": true,
  "all_rush_reuse": true,
  "pillar_cover": true
}
```

## 阶段截图

- `phase2_reef.png`：珊瑚礁湖 二阶段新招前摇 + 弱点/场地
- `phase2_ice.png`：冰裂海峡 二阶段新招前摇 + 弱点/场地
- `phase2_village.png`：渔村浅滩 二阶段新招前摇 + 弱点/场地
- `phase2_graveyard.png`：沉船墓场 二阶段新招前摇 + 弱点/场地
- `phase2_trench.png`：深渊裂谷 二阶段新招前摇 + 弱点/场地
