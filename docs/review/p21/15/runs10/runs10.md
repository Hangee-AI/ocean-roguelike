# P21-15 · 连续 10 局组合记录

- 代码/仿真联合指纹：`b231f793bdbb77bc171f4ed42484e3d41ab800a76cc6252a13c5d18c6947dc06`（125 文件）
- git：`0e5d949947a6e42b53cb8395b996b0864561cd90`（deliver/P21-15，dirty=False）
- 时间：2026-12-19 11:17:36 → 2026-12-19 11:17:48（12.0s）
- 结论：**PASS**；组合数 10（要求 ≥6）；模板+核心物品+契约去重 10；连续 3 局同模板违规 0 处

| # | 种子 | 船 | 模式 | 地图/模板/Boss | 契约（接受/拒绝） | 核心武器 | 进化 | 船体改造/成长 | 结果 | 组合哈希 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | scan0 | sail | solo | lagoon/礁湖之眼/reef · reef | calmSea+sacrifice / — | broadside2, charge4, depthcharge2, lightning2 | 连环炮阵+风暴之心 | 加固(阶2)，被动 compass, undertow | 撤离 180.02s Lv8 fish | `a7545121685b` |
| 2 | scan29 | ram | solo | strait/双海峡/ice · ice | heavyTide / calmSea | broadside5, charge4, trawl2, whaleoil2 | 连环炮阵 | 成型(阶3)，被动 loader, ram, sail | 撤离 180.02s Lv11 shark | `104abe56e6ad` |
| 3 | scan2 | lantern | solo | isles/群岛散布/village · village | — / heavyTide+sacrifice | broadside4, lantern2, trawl4, whaleoil2 | 燃海鲸油+连环炮阵 | 成型(阶3)，被动 loader, net, sail | 撤离 180.02s Lv9 boss | `4a35f77e7853` |
| 4 | scan1 | ship_icebreaker | solo | abyss/开阔深渊/graveyard · graveyard | heavyTide+sacrifice / — | broadside5, charge1, lantern2, whirlpool2 | 连环炮阵 | 成型(阶3)，被动 loader, net, sail | 撤离 180.01s Lv11 rammer | `07922c67c1db` |
| 5 | scan11 | ship_fisher | solo | vortex/漩涡之心/trench · trench | calmSea+sacrifice / heavyTide | broadside1, lantern1, trawl1, whaleoil3 | 燃海鲸油+连环炮阵 | 加固(阶2)，被动 barnacle, ember, net | 沉船 147.2s Lv7 angler | `71a9a4dec961` |
| 6 | scan29 | sail | solo | strait/双海峡/ice · ice | calmSea+heavyTide / sacrifice | broadside5, dolphin1, lantern1, whaleoil1 | 连环炮阵 | 加固(阶2)，被动 barnacle, ram, sail | 沉船 126.31s Lv7 ice | `fd28cab56de8` |
| 7 | scan2 | lantern | solo | isles/群岛散布/village · village | sacrifice / calmSea+heavyTide | broadside2, lantern5, trawl1, whaleoil5 | 燃海鲸油+连环炮阵 | 成型(阶3)，被动 loader, net, ram | 撤离 180.01s Lv10 shark | `f57cae5b4064` |
| 8 | scan1 | sail | challenge:no_supply | abyss/开阔深渊/graveyard · graveyard | calmSea+heavyTide+sacrifice / — | ballista4, broadside1, depthcharge5, lightning2 | 连环炮阵 | 加固(阶2)，被动 compass, keel | 沉船 100.27s Lv8 eel | `e8f0bfd43810` |
| 9 | scan11 | ram | challenge:bare_hull | vortex/漩涡之心/trench · trench | — / sacrifice | beacon1, broadside1, charge1, lightning2 | — | 加固(阶2)，被动 loader, ram | 沉船 49.68s Lv4 puffer | `4a120e86e3b7` |
| 10 | scan0 | sail | daily_tide | lagoon/礁湖之眼/reef · reef | — / — | ballista4, beacon2, broadside4, whirlpool3 | 深渊潮汐+猎首重弩+连环炮阵 | 成型(阶3)，被动 keel, sail, tide | 撤离 180.02s Lv10 shark | `d2ff16c7a5fc` |

## 连续 3 局检查

| 窗口 | 3 局模板+核心物品+契约是否完全相同 | 3 局组合哈希 |
|---|---|---|
| 1–3 … 8–10 | 全部否（0 违规） | — |

判定口径：组合哈希包含 船+模式+地图/模板/生物群系+Boss+契约+核心武器(等级)+进化+改造/成长；连续 3 局检查只看「模板+核心物品+契约」，与验收条文一致。
