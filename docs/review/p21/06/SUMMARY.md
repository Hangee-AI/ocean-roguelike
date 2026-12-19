# P21-06 证据摘要（10 局敌群构成）

> 浏览器无头实跑真实 `js/game.js` + `js/fish.js`；非真机、非手编。

- 局数：10；全部 ok=True；五图：graveyard, ice, reef, trench, village
- 招牌组合：梭鱼破冰冲锋 / 河豚电鳗交替 / 裂谷重压合围 / 铁甲护航鮟鱇 / 鲱鱼环合围
- 10 局构成两两不同：True
- 编队类型覆盖：alternating, charge_ranged, encircle, escort
- 新精英覆盖：bulwark, reaver, warden

| # | 种子 | 海域 | 招牌组合 | 时长 | 击杀 | 编队 | 新精英 | Top3 鱼种 |
|---|---|---|---|---|---|---|---|---|
| 1 | scan0 | 珊瑚礁湖(reef) | 鲱鱼环合围 | 180.01s | 752 | encircle×3, alternating×6, escort×6, charge_ranged×6 | warden, reaver | common 30.3%, herring 29.2%, poison 11.5% |
| 2 | scan3 | 珊瑚礁湖(reef) | 鲱鱼环合围 | 180.01s | 740 | encircle×3, alternating×6, escort×6, charge_ranged×6 | warden, reaver | common 32.6%, herring 28.4%, poison 11.3% |
| 3 | scan29 | 冰裂海峡(ice) | 梭鱼破冰冲锋 | 180.02s | 774 | alternating×3, encircle×6, charge_ranged×6, escort×6 | bulwark, reaver | swift 26.4%, common 24.0%, armored 14.5% |
| 4 | scan77 | 冰裂海峡(ice) | 梭鱼破冰冲锋 | 180.01s | 801 | alternating×6, encircle×6, charge_ranged×6, escort×6 | bulwark, reaver | swift 28.5%, common 23.3%, armored 15.1% |
| 5 | scan2 | 渔村浅滩(village) | 河豚电鳗交替 | 180.03s | 784 | encircle×6, alternating×3, escort×6, charge_ranged×6 | warden | common 31.3%, herring 17.6%, puffer 12.2% |
| 6 | scan7 | 渔村浅滩(village) | 河豚电鳗交替 | 180.01s | 774 | encircle×3, alternating×6, escort×6, charge_ranged×6 | warden | common 29.0%, herring 21.4%, swift 11.3% |
| 7 | scan1 | 沉船墓场(graveyard) | 铁甲护航鮟鱇 | 180.02s | 786 | alternating×5, charge_ranged×6, escort×6, encircle×6 | warden, bulwark | common 33.0%, armored 11.5%, swift 10.4% |
| 8 | scan5 | 沉船墓场(graveyard) | 铁甲护航鮟鱇 | 180.03s | 870 | alternating×6, charge_ranged×6, escort×6, encircle×6 | warden, bulwark | common 29.3%, herring 14.1%, armored 12.6% |
| 9 | scan11 | 深渊裂谷(trench) | 裂谷重压合围 | 129.17s | 443 | encircle×3, alternating×6, charge_ranged×6, escort×6 | warden, bulwark, reaver | common 36.8%, swift 15.6%, armored 8.6% |
| 10 | scan17 | 深渊裂谷(trench) | 裂谷重压合围 | 180.03s | 764 | encircle×3, alternating×3, charge_ranged×6, escort×6 | warden, bulwark, reaver | common 30.7%, armored 12.3%, puffer 11.4% |

## 新精英行为采样（真实 game.update 驱动 300 帧）

```json
{"wardenCharge": 65, "wardenLinks": 5, "bulwarkCharge": 62, "bulwarkExpose": 137, "reaverCharge": 58, "reaverDash": 32, "reaverExpose": 117}
```

奖励样本：

```json
{"hp0": 50, "hp1": 61.60866666666667, "score0": 0, "score1": 25, "banner": "令旗官倒下 · 旗阵溃散，船体回复 10%", "finished": false, "scene": "game", "wreck": false}
```

提示横幅（去重前 20 条）：

- 宝箱 · 锁扣弹开，遗物浮出水面
- 先去珊瑚花园采一株活珊瑚｜停住，别让船蹭碎了它
- 令旗官倒下 · 旗阵溃散，船体回复 10%
- 断潮猎手：外圈换位后锁直线突刺，前摇 0.9s 画车道；横切躲开，突刺后 1.8s 易伤
- 礁甲卫：扎根占位，正面扇形潮刺有 1s 预警；蓄力核心外露、出招后 2s 易伤，绕背打
- 令旗官：外圈立旗，旗下鱼群加速回防；先斩旗，旗倒阵散并回血
- 令旗官立旗 · 4 条鱼回防加速（先斩旗）
- 令旗官立旗 · 5 条鱼回防加速（先斩旗）

## 视觉证据

- `new_elites.png`：令旗官 / 礁甲卫 / 断潮猎手 独立形体与蓄力预警
- `formation_demo.png`：护航编队（令旗官核心 + 护卫环 + 连线）
