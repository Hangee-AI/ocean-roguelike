# P21-05 新武器 10 局独立测试

- 时间：2026-12-19 12:51:31（17.3s）；960×540 无头 Chrome；真实 `Game.update(1/30)`
- 口径：每局焦点武器轮换（cleaver/tether/ricochet），bot 按焦点偏好 + 进化配套被动选卡；有道具（maxCarry=2）

| # | 种子 | 船 | 焦点武器 | 被选(等级) | 进化 | 实战事件 | 结果 | 时长 | 等级/击杀 | 构筑 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | sim1 | ram | cleaver | 否 (Lv0) | 连环炮阵 | ricochetThrow=64 ricochetHit=75 markBurst=95 | 通关 | 180s | 10/774 | broadside5 sail3 charge3 ram3 lightning2 ricochet2 compass2 |
| 2 | sim2 | sail | tether | 是 (Lv5) | 连环炮阵,深渊潮汐,深渊拖网,绞海双索 | tetherBind=301 tetherSlam=21 | 通关 | 180s | 10/755 | tether5 broadside3 whirlpool2 trawl2 tide2 sail1 |
| 3 | sim3 | lantern | ricochet | 是 (Lv5) | 连环炮阵,燃海鲸油,裂潮轮刃 | ricochetThrow=186 ricochetHit=176 markBurst=277 | 通关 | 180s | 11/787 | whaleoil5 ricochet5 broadside4 sail2 ember2 lantern1 net1 |
| 4 | sim5 | ram | cleaver | 是 (Lv4) | 连环炮阵,回澜斩 | cleaverSlash=111 | 通关 | 180s | 10/737 | broadside5 cleaver4 sail3 dolphin2 charge1 ram1 tide1 |
| 5 | sim7 | sail | tether | 是 (Lv2) | 绞海双索 | cleaverSlash=5 tetherBind=134 tetherSlam=12 | 失败 | 128.9s | 8/467 | whirlpool3 broadside2 tether2 tide2 sail1 cleaver1 loader1 |
| 6 | sim9 | sail | ricochet | 是 (Lv2) | 引潮鲸歌,深渊拖网,裂潮轮刃 | ricochetThrow=131 ricochetHit=125 markBurst=187 | 通关 | 180s | 10/728 | broadside3 trawl3 ember3 whalesong2 ricochet2 tide2 school1 |
| 7 | sim11 | ram | cleaver | 是 (Lv2) | 连环炮阵,回澜斩 | cleaverSlash=125 | 通关 | 180s | 9/734 | broadside5 net3 charge2 beacon2 cleaver2 ram2 sail1 |
| 8 | sim13 | lantern | tether | 是 (Lv2) | 连环炮阵,连环震爆 | tetherBind=121 tetherSlam=9 | 通关 | 180s | 9/767 | broadside5 keel3 sail2 depthcharge2 tether2 net2 lantern1 |
| 9 | sim15 | sail | ricochet | 是 (Lv3) | 连环炮阵,裂潮轮刃 | ricochetThrow=149 ricochetHit=139 markBurst=199 | 通关 | 180s | 9/745 | broadside5 ricochet3 sail2 undertow2 tentacle1 mine1 ember1 |
| 10 | sim17 | sail | cleaver | 是 (Lv3) | 连环炮阵,回澜斩 | cleaverSlash=81 | 通关 | 180s | 9/767 | broadside4 cleaver3 whirlpool2 tide2 sail1 mine1 ram1 |

- **10 局中有新武器被选入实战**：10/10；**带新武器通关**：9/10
- **焦点武器被选**：9/10；**带焦点武器通关**：8/10
- **三把新武器各自被选 / 通关**：回澜斩 4/3、绞海双索 3/2、裂潮轮刃 4/4
- **发生进化**：10/10
- **页面错误**：0；运行错误：0
