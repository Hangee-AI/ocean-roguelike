# P22-Q C 级清单（待返修 / 待删）

- 收口树：`deliver/P22Q-14`（已合 Q01/Q02/Q03/Q06/Q07/Q08/Q09/Q10/Q11/Q12/Q13；Q04、Q05 未回传）
- 判定口径：C = 不能说出一句话身份 / 无专属反馈 / 玩家不会选 / 流程不清楚 / 干扰可读性 / 规格未接线不可见；必须返修或删除。
- 证据根：`docs/review/p22q/14/evidence/`；数据源 `docs/review/p21/INT2/results-cal648.json`。
- 本清单不含 B 级（B 级见 `matrix.md`）。

## 一、未解决 C（17 项）

| # | 对象 | 级别 | 复现（≤6 步） | 期望 | 实际 | 证据 | file:line | 建议 owner | 动作 |
|---:|---|---|---|---|---|---|---|---|---|
| C-01 | 契约 `leakTide` 残船 | C | 1 主菜单进单人局；2 等 0:35/0:55/1:10 契约卡；3 只有重潮/静海/献祭；4 图鉴→契约只计 3 类；5 查看 P21-04 规格存在 `leakTide` | 8 契约可选、残船按规格生效 | 代码仅 3 契约；Q09 只审现有 3 张，5 张仍未落地 | `docs/叙事/P21-04-潮汐契约.md:27`、`js/contracts.js:25`、`../09/content_quality.md` | `js/contracts.js:25-85` | 主线 + 叙事 | 落地或删 8 契约口径 |
| C-02 | 契约 `bountyTide` 悬赏 | C | 同 C-01 | 同上 | 未接线 | 同上 | `js/contracts.js:25-85` | 主线 + 叙事 | 同上 |
| C-03 | 契约 `lootTide` 贪潮 | C | 同 C-01 | 同上 | 未接线 | 同上 | `js/contracts.js:25-85` | 主线 + 叙事 | 同上 |
| C-04 | 契约 `ripenTide` 速成 | C | 同 C-01 | 同上 | 未接线 | 同上 | `js/contracts.js:25-85` | 主线 + 叙事 | 同上 |
| C-05 | 契约 `squallTide` 赶潮 | C | 同 C-01 | 同上 | 未接线 | 同上 | `js/contracts.js:25-85` | 主线 + 叙事 | 同上 |
| C-06 | 被动 渔网 `net` | C | 1 开一局；2 选鲸油喷筒；3 升级面板出现渔网；4 卡面只写燃烧/油污时长 +12%；5 648 选取 2.5%/1.2% | 规则卡或合并进鲸油，不再占纯数值卡位 | 纯数值被动，低选取 | `js/config.js:493`、`results-cal648.json` | `js/config.js:493`、`docs/audit/P21-10-audit.md` | 主线 Q05/Q09 | 合并/重做 |
| C-07 | 武器 深水炸弹 `depthcharge` | C | 1 开 648 同口径/实玩；2 统计三选一选取；3 items 仅 0.6%（2/324），noitems 0.6%；4 Q08 未返修只列观察；5 查 `weapons_quality.md` | 有明确身份且能被玩家选中 | 0.6% 选取，无返修证据 | `docs/review/p22q/08/weapons_quality.md`、`results-cal648.json` | `js/config.js:445` | 主线 Q08 | 重做或并入他武器 |
| C-08 | 进化 迎潮猎雷 | C | 1 用水雷+潮汐 Lv1 满足进化；2 面板同时出深渊雷区+迎潮猎雷；3 只能二选一；4 648 两分支 0%/0%；5 查 P21-10 建议拆门槛 | 分支有独立门槛/可被主动选中 | 同门槛互斥、0 选取 | `js/codexdata.js:315`、`docs/audit/P21-10-audit.md` | `js/codexdata.js:299-390` | 主线 Q05/Q08 | 拆门槛或合并 |
| C-09 | 进化 连环震爆 | C | 1 用深弹+龙骨满足进化；2 查 648；3 0%/0%；4 查 P21-10 合并候选；5 实玩进化只“双弹+范围” | 有非数值质变或从卡池移除 | 0 选取，偏数值 | `js/codexdata.js:377`、`results-cal648.json` | `js/codexdata.js:377` | 主线 Q05/Q08 | 并入深弹等级或重做 |
| C-10 | 进化 裂浪重炮（分支） | C | 1 舷炮 Lv3+风帆 Lv1；2 进化为二选一；3 648 items 0.3%、noitems 0%；4 对比连环炮阵 79.9%/82.4%；5 查 `EVOLUTIONS` | 分支可主动选、有可见差异 | 几乎不可见 | `js/codexdata.js:305`、`results-cal648.json` | `js/codexdata.js:305` | 主线 Q05/Q08 | 提升可见性或砍分支 |
| C-11 | 进化 风暴之心 | C | 1 引雷+罗盘满足；2 648 0.6%/1.2%；3 引雷 6.2%/4.3%、罗盘 21.3%/13.9%；4 查图鉴；5 实玩 | 低依赖下可成型 | 低选取组合 | `js/codexdata.js:309` | `js/codexdata.js:309` | 主线 Q05/Q08 | 重做或调整门票 |
| C-12 | 进化 猎潮灯塔（分支） | C | 1 灯塔+罗盘满足；2 648 0.3%/0%；3 对比焚天灯塔 3.4%/2.8%；4 实玩分支只单束锁群；5 查 `EVOLUTIONS` | 分支可辨、可选择 | 几乎不可见 | `js/codexdata.js:320` | `js/codexdata.js:320` | 主线 Q05/Q08 | 提升可见性或砍分支 |
| C-13 | 进化 破城冲角 | C | 1 冲角+撞角满足；2 648 0.9%/—；3 对比回旋冲角 0%；4 实玩“更长更重”偏数值；5 查 `EVOLUTIONS` | 非数值质变、有选取 | 0.9% 且偏数值 | `js/codexdata.js:325` | `js/codexdata.js:325` | 主线 Q05/Q08 | 重做或并入 |
| C-14 | 进化 回旋冲角（分支） | C | 1 冲角+撞角满足；2 二选一面板只选一个；3 648 0%；4 查图鉴；5 实玩 | 分支可主动选 | 0 选取 | `js/codexdata.js:326` | `js/codexdata.js:326` | 主线 Q05/Q08 | 提升可见性或砍分支 |
| C-15 | 进化 破浪箭豚（分支） | C | 1 海豚+群游满足；2 648 0%/0.3%；3 对比鲸群 3.1%/1.9%；4 实玩分支只船头直线；5 查图鉴 | 分支可辨、可选择 | 几乎不可见 | `js/codexdata.js:336` | `js/codexdata.js:336` | 主线 Q05/Q08 | 提升可见性或砍分支 |
| C-16 | 进化 回澜斩 | C | 1 斩浪斧+撞角满足；2 648 武器/进化均未入 bot 偏好；3 0 选取；4 Q08 只补规则未补覆盖；5 查 `weapons_quality.md` | 有实际选取/通关证据 | 无覆盖证据 | `js/codexdata.js:381`、`../08/weapons_quality.md` | `js/codexdata.js:381` | 主线 Q08 + 审计 | 补 648/实战覆盖；仍 0 则返修 |
| C-17 | 进化 裂潮轮刃 | C | 1 回潮刃+余烬满足；2 648 未覆盖回潮刃；3 0 选取；4 Q08 只补规则未补覆盖；5 查 `weapons_quality.md` | 有实际选取/通关证据 | 无覆盖证据 | `js/codexdata.js:389`、`../08/weapons_quality.md` | `js/codexdata.js:389` | 主线 Q08 + 审计 | 同上 |

## 二、已返修（由 C 降 B，附保留意见）

| 对象 | 依据分支 | 返修证据 | 保留意见 |
|---|---|---|---|
| 拖网 `trawl` | P22-Q08 `632fc81` | `../08/weakest3_before_after.md`：`netSweep 0→3`、伤害 150→280 | 648 选取仍 0.6%（items）/—（noitems），未证明玩家愿选 |
| 鲸油喷筒 `whaleoil` | P22-Q08 | 同表：Lv2 第二喷 `burnAfterSecond false→true`、`oilIgnite 0→1` | 648 选取仍 0.6%/0.3% |
| 缚潮索 `tether` | P22-Q08 | 同表：`tetherT 0.45/tetherAmp 0.18`、其他武器伤害 1.18× | 648 选取仍 0.3%/0% |
| 深渊拖网 / 燃海鲸油 / 绞海双索 | P22-Q08 | 与上述 3 把武器联动；`weapons_quality.md` 判定“重做联动” | 0 选取，需 Q05 卡池验证 |
| 无尽航行 `endless` | P22-Q10 `182ac49` | `../10/mode_quality.md`：5 海况轮换 + 海兽轮换，删除单调累乘 | 未做 20 分钟/真人长测 |
| 每日潮汐 `daily_tide` | P22-Q10 | 同文：`affixText/rewardText` + 结算下一局提示 | 同上 |
| 海王试炼出征文案 | P22-Q10 | 同文：“选 2 张”→“选 1 项” | — |
| 船坞 `shipyard` 844×390 | P22-Q11 `8cef776` | `../11/screens/shipyard_844x390.png`、`evidence/final/shipyard_844x390.png`：14 项完整不裁切 | 真机/安全区未验 |
| 船型页 `shipviewer` 844×390 | P22-Q11 | `../11/screens/shipviewer_844x390.png`、`evidence/final/shipviewer_844x390.png`：熟练度/特性/下一级不再重叠 | 下一级长说明尾部仍紧凑 |
| 模式选择 `modes` 844×390 | P22-Q11 | `../11/screens/modes_844x390.png`、`evidence/final/modes_844x390.png`：7 模式完整可见 | 真机安全区未验 |
| 蓝图船假可选（非 C，P1） | P22-Q09 | `../09/verify_q09.json`：无图纸 `setShip` 返回 false、回落 `sail` | — |
| 10 件纯数值道具（非 C，P1） | P22-Q09 | `../09/verify_q09.json`：10 项可见触发/规则变化；`../09/content_quality.md` | 依赖差 28.4pp 在窗内 |
| 旧档写入中断（非 C，P1） | P22-Q13 | `../13/resilience.json`：`__prev` 恢复 relics 55 / archive runs 3；版本戳落库 | 长跑为 60Hz 加速非墙钟 |

> 说明：Q08/Q10 未删除任何内容；已返修项回到 B 级。C 级未解决项需在下一轮逐项返修或删除，不能以“其他项已通过”掩盖。
