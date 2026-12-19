# P21-15 · 三流派固定构筑跑通矩阵

- 代码/仿真联合指纹：`b231f793bdbb77bc171f4ed42484e3d41ab800a76cc6252a13c5d18c6947dc06`（125 文件）
- git：`0e5d949947a6e42b53cb8395b996b0864561cd90`（deliver/P21-15，dirty=False）
- 时间：2026-12-19 11:17:49 → 2026-12-19 11:18:01（12.1s）
- 结论：**PASS**；共 8 局，3 流派均有 ≥2 局有效记录且都能通关；不同核心牌 12 张（非起始舷炮：charge, frost, keel, loader, ram, sail, school, tentacle, tide, whalesong, whirlpool）

| 流派 | 子类 | 种子 | 船 | 地图/Boss | 核心牌（命中/计划） | 进化 | 改造/成长 | 打法 | 结果 |
|---|---|---|---|---|---|---|---|---|---|
| 侧舷炮击 | 炮击 | scan0 | sail | lagoon/礁湖之眼 · reef | broadside, sail, loader / broadside, sail, loader<br>武器 ballista3, broadside5, depthcharge1, lantern2；被动 loader1, sail3, undertow1 | 连环炮阵 | 成型；帆船（顺浪追射）+ 风帆/装填/罗盘被动改造；局内成长：胚船→加固→成型 | 中距绕行，保持两舷对鱼群；优先叠舷炮与风帆开「连环炮阵」，装填续火，残血才拿修理 | 撤离 180.02s Lv9 |
| 侧舷炮击 | 炮击 | scan29 | sail | strait/双海峡 · ice | broadside, sail / broadside, sail, loader<br>武器 broadside5, lantern2, lightning2, trawl1；被动 barnacle3, ram1, sail3 | 连环炮阵 | 成型；帆船（顺浪追射）+ 风帆/装填/罗盘被动改造；局内成长：胚船→加固→成型 | 中距绕行，保持两舷对鱼群；优先叠舷炮与风帆开「连环炮阵」，装填续火，残血才拿修理 | 撤离 180.02s Lv10 |
| 撞角冲撞 | 冲撞 | scan0 | ram | lagoon/礁湖之眼 · reef | charge, ram, keel / charge, ram, keel<br>武器 broadside3, charge3, depthcharge2, dolphin1；被动 keel3, ram3, sail1, school1 | 连环炮阵, 连环震爆 | 成型；撞角船开局套件（舷炮/突进冲角/撞角）+ 撞角/龙骨/藤壶被动改造；局内成长：加固→成型 | 贴脸压迫：靠撞角船船首 +60° 增伤与突进冲角反复切入鱼群，破浪龙骨加冲撞/碎冰，冲刺躲招 | 撤离 180.02s Lv9 |
| 撞角冲撞 | 冲撞 | scan29 | ram | strait/双海峡 · ice | charge, ram / charge, ram, keel<br>武器 beacon1, broadside4, charge2, trawl4；被动 loader2, ram3, sail2, tide1 | 深渊拖网, 连环炮阵 | 成型；撞角船开局套件（舷炮/突进冲角/撞角）+ 撞角/龙骨/藤壶被动改造；局内成长：加固→成型 | 贴脸压迫：靠撞角船船首 +60° 增伤与突进冲角反复切入鱼群，破浪龙骨加冲撞/碎冰，冲刺躲招 | 撤离 180.02s Lv10 |
| 区域/召唤 | 区域 | scan11 | lantern | vortex/漩涡之心 · trench | frost, tide / whirlpool, frost, tide<br>武器 broadside4, frost3, lantern1, trawl4；被动 net2, sail3, tide3 | 深渊寒潮, 深渊拖网, 连环炮阵 | 成型；灯船（灯域庇护）+ 潮汐/罗盘/风帆被动改造；局内成长：加固→成型 | 船周控场：寒潮/唤潮螺聚怪减速打湿，拖网与舷炮收割；保持中距不被贴身 | 撤离 180.02s Lv11 |
| 区域/召唤 | 区域 | sim1 | lantern | isles/群岛散布 · village | whirlpool, tide / whirlpool, frost, tide<br>武器 broadside3, lantern1, trawl4, whirlpool4；被动 ember2, net2, sail1, tide1 | 深渊拖网, 深渊潮汐, 连环炮阵 | 成型；灯船（灯域庇护）+ 潮汐/罗盘/风帆被动改造；局内成长：加固→成型 | 船周控场：寒潮/唤潮螺聚怪减速打湿，拖网与舷炮收割；保持中距不被贴身 | 撤离 180.02s Lv10 |
| 区域/召唤 | 召唤 | sim15 | sail | lagoon/礁湖之眼 · reef | tentacle, whalesong, school / dolphin, tentacle, whalesong, school<br>武器 broadside2, depthcharge3, tentacle3, whalesong3；被动 keel1, sail2, school2 | 引潮鲸歌, 深渊触须, 连环震爆 | 成型；帆船 + 群游/潮汐/风帆被动改造；局内成长：加固→成型 | 召唤物自动接敌：海豚补刀、触手近防、鲸歌聚怪控场，群游本能打湿叠加；本体绕行保命 | 撤离 180.02s Lv10 |
| 区域/召唤 | 召唤 | sim22 | sail | lagoon/礁湖之眼 · reef | tentacle, whalesong, school / dolphin, tentacle, whalesong, school<br>武器 ballista2, broadside3, tentacle3, whalesong3；被动 keel1, sail2, school1 | 引潮鲸歌, 深渊触须, 猎首重弩, 连环炮阵 | 成型；帆船 + 群游/潮汐/风帆被动改造；局内成长：加固→成型 | 召唤物自动接敌：海豚补刀、触手近防、鲸歌聚怪控场，群游本能打湿叠加；本体绕行保命 | 撤离 180.02s Lv10 |

## 流派汇总

| 流派 | 记录数 | 有效记录 | 通关 | 胜率 | 实际核心牌 |
|---|---:|---:|---:|---:|---|
| 侧舷炮击 | 2 | 2 | 2 | 100.0% | broadside, loader, sail |
| 撞角冲撞 | 2 | 2 | 2 | 100.0% | charge, keel, ram |
| 区域/召唤 | 4 | 4 | 4 | 100.0% | frost, school, tentacle, tide, whalesong, whirlpool |

- 固定构筑统一拒绝潮汐契约（拒绝零代价），用于隔离构筑自身强度；潮汐契约见 10 局记录与覆盖统计。
- 撞角冲撞当前无专属可用进化（P19-10 已退役「破城冲角」）；表中「进化」列如实列出该局实际吃到的进化。
- 干净档下蓝图船（破冰号/渔火号）未解锁，撞角流使用基础撞角船；这是现网新档可达路径。
