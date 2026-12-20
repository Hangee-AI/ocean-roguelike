# P22-Q05 5 局完整选牌记录

- 文件：`runs5.json`；5 局全部胜出，单选面板 = 选择数。

## sim11 · gunner（船 sail）
- 结果：胜 · 180.02s · 击杀 736 · Lv 9 · 面板 9 / 选择 9（每面板 picksRequired=1）
- 时间轴：首升级 28.54s · 首进化 79.96s · Boss 140.01s · 击杀Boss 148.48s · 撤离 165.02s · 结算 180.02s · 最大反馈/动作间隔 5.24s
- 构筑：武器 {'broadside': 5, 'lightning': 2} · 被动 {} · 进化 ['连环炮阵']
- 逐次选牌：

| # | 时间 | 面板 | 选中卡 | 规则/数值 | 类型 |
|---:|---:|---:|---|---|---|
| 1 | 28.54s | 1 | 舷侧火炮 `broadside` | 贴舷齐射：每舷 3 发 · 伤害 7 | broadside |
| 2 | 46.15s | 2 | 舷侧火炮 `broadside` | 贴舷齐射：每舷 3 发 · 伤害 8 | broadside |
| 3 | 54.72s | 3 | 舷侧火炮 `broadside` | 贴舷齐射：每舷 4 发 · 伤害 10 | broadside |
| 4 | 71.86s | 4 | 舷侧火炮 `broadside` | 贴舷齐射：每舷 5 发 · 伤害 11 | broadside |
| 5 | 79.96s | 5 | 保底进化 · 连环炮阵 `pityEvolve:broadside` | 每舷扇形 5 连发；炮弹引燃，油污遇火爆燃 | broadside |
| 6 | 87.66s | 6 | 循声深入 `enc:fogWhisper:fogFollow` | 雾里可能是道具，也可能是 15% 船体代价 | encounter |
| 7 | 100.47s | 7 | 获得 引雷桅杆 `lightning` | 引雷点杀：伤害 13 · 连锁 +0 | lightning |
| 8 | 120.71s | 8 | 撬开暗格 `enc:wreckCache:wreckOpen` | 得 1 件道具，同时惊动 6 条鱼围上来 | encounter |
| 9 | 156.96s | 9 | 引雷桅杆 `lightning` | 引雷点杀：伤害 17 · 连锁 +1 | lightning |

## sim2 · ram（船 ram）
- 结果：胜 · 180.03s · 击杀 594 · Lv 10 · 面板 9 / 选择 9（每面板 picksRequired=1）
- 时间轴：首升级 19.74s · 首进化 65.56s · Boss 140.02s · 击杀Boss 148.68s · 撤离 165.02s · 结算 180.03s · 最大反馈/动作间隔 4.1s
- 构筑：武器 {'broadside': 2, 'charge': 5} · 被动 {'ram': 2} · 进化 ['回旋冲角']
- 逐次选牌：

| # | 时间 | 面板 | 选中卡 | 规则/数值 | 类型 |
|---:|---:|---:|---|---|---|
| 1 | 19.74s | 1 | 突进冲角 `charge` | 突进撞开：伤害 23 · 冷却 2.9s | charge |
| 2 | 32.65s | 2 | 舷侧火炮 `broadside` | 贴舷齐射：每舷 3 发 · 伤害 7 | broadside |
| 3 | 52.08s | 3 | 突进冲角 `charge` | 突进撞开：伤害 28 · 冷却 2.6s | charge |
| 4 | 65.56s | 4 | 分支进化 · 回旋冲角 `evolveChargeBranch` | 去 0.95s 回 0.95s · 伤害 ×1.45；去而复返连撞两次 | charge |
| 5 | 74.52s | 5 | 撬开暗格 `enc:wreckCache:wreckOpen` | 得 1 件道具，同时惊动 6 条鱼围上来 | encounter |
| 6 | 88.43s | 6 | 突进冲角 `charge` | 突进撞开：伤害 34 · 冷却 2.3s | charge |
| 7 | 108.4s | 7 | 撞角 `ram` | 包撞角：船头撞击伤害 11 · 冲撞附带湿身 | ram |
| 8 | 140.71s | 8 | 突进冲角 `charge` | 突进撞开：伤害 42 · 冷却 2s | charge |
| 9 | 168.4s | 9 | 船体修理 `repair` | 船体修理：回复 40% 船体 · 清除毒/电 | repair |

## sim16 · summon（船 sail）
- 结果：胜 · 180.03s · 击杀 751 · Lv 10 · 面板 10 / 选择 10（每面板 picksRequired=1）
- 时间轴：首升级 22.54s · 首进化 79.96s · Boss 140.01s · 击杀Boss 146.82s · 撤离 165.02s · 结算 180.03s · 最大反馈/动作间隔 4.93s
- 构筑：武器 {'broadside': 4, 'tentacle': 2} · 被动 {'school': 1} · 进化 ['连环炮阵', '深渊触须']
- 逐次选牌：

| # | 时间 | 面板 | 选中卡 | 规则/数值 | 类型 |
|---:|---:|---:|---|---|---|
| 1 | 22.54s | 1 | 舷侧火炮 `broadside` | 贴舷齐射：每舷 3 发 · 伤害 7 | broadside |
| 2 | 37.38s | 2 | 舷侧火炮 `broadside` | 贴舷齐射：每舷 3 发 · 伤害 8 | broadside |
| 3 | 59.29s | 3 | 舷侧火炮 `broadside` | 贴舷齐射：每舷 4 发 · 伤害 10 | broadside |
| 4 | 68.66s | 4 | 群游本能 `school` | 群游本能：召唤伤害 +26% · 命中附带湿身 | school |
| 5 | 77.52s | 5 | 撬开暗格 `enc:wreckCache:wreckOpen` | 得 1 件道具，同时惊动 6 条鱼围上来 | encounter |
| 6 | 79.96s | 6 | 保底进化 · 连环炮阵 `pityEvolve:broadside` | 每舷扇形 5 连发；炮弹引燃，油污遇火爆燃 | broadside |
| 7 | 87.2s | 7 | 获得 章鱼幼体 `tentacle` | 触手近防：1 条 · 伤害 11 | tentacle |
| 8 | 103.9s | 8 | 劈开酒桶 `enc:driftBarrel:barrelOpen` | 一半得道具，一半船体 -15% 并引来追鱼 | encounter |
| 9 | 127.64s | 9 | 章鱼幼体 `tentacle` | 触手近防：2 条 · 伤害 17 | tentacle |
| 10 | 148.82s | 10 | 进化 · 深渊触须 `evolveTentacle` | 触手 +1 条 · 抽打伤害 ×1.5 | tentacle |

## sim5 · control（船 sail）
- 结果：胜 · 180.03s · 击杀 753 · Lv 9 · 面板 8 / 选择 8（每面板 picksRequired=1）
- 时间轴：首升级 23.41s · 首进化 66.56s · Boss 140.02s · 击杀Boss 151.82s · 撤离 165.03s · 结算 180.03s · 最大反馈/动作间隔 3.2s
- 构筑：武器 {'broadside': 3, 'whirlpool': 1, 'tentacle': 1} · 被动 {'sail': 1} · 进化 ['连环炮阵']
- 逐次选牌：

| # | 时间 | 面板 | 选中卡 | 规则/数值 | 类型 |
|---:|---:|---:|---|---|---|
| 1 | 23.41s | 1 | 风帆 `sail` | 顺风提速：航速 +6% · 冲刺冷却 -0.06s | sail |
| 2 | 40.55s | 2 | 舷侧火炮 `broadside` | 贴舷齐射：每舷 3 发 · 伤害 7 | broadside |
| 3 | 55.25s | 3 | 舷侧火炮 `broadside` | 贴舷齐射：每舷 3 发 · 伤害 8 | broadside |
| 4 | 66.56s | 4 | 进化 · 连环炮阵 `evolveBroadside` | 每舷扇形 5 连发；炮弹引燃，油污遇火爆燃 | broadside |
| 5 | 85.17s | 5 | 循声深入 `enc:fogWhisper:fogFollow` | 雾里可能是道具，也可能是 15% 船体代价 | encounter |
| 6 | 105.27s | 6 | 获得 唤潮螺 `whirlpool` | 放涡聚怪：1 涡 · 伤害 6 · 半径 90 | whirlpool |
| 7 | 119.61s | 7 | 撬开暗格 `enc:wreckCache:wreckOpen` | 得 1 件道具，同时惊动 6 条鱼围上来 | encounter |
| 8 | 153.59s | 8 | 获得 章鱼幼体 `tentacle` | 触手近防：1 条 · 伤害 11 | tentacle |

## sim15 · newgear（船 sail）
- 结果：胜 · 180.03s · 击杀 727 · Lv 10 · 面板 10 / 选择 10（每面板 picksRequired=1）
- 时间轴：首升级 27.34s · 首进化 79.96s · Boss 140.01s · 击杀Boss 151.12s · 撤离 165.02s · 结算 180.03s · 最大反馈/动作间隔 3.73s
- 构筑：武器 {'broadside': 2, 'beacon': 2, 'whalesong': 2} · 被动 {'compass': 1} · 进化 ['裂浪重炮', '猎潮灯塔']
- 逐次选牌：

| # | 时间 | 面板 | 选中卡 | 规则/数值 | 类型 |
|---:|---:|---:|---|---|---|
| 1 | 27.34s | 1 | 获得 鲸歌 `whalesong` | 鲸歌震场：伤害 36 · 半径 200 | whalesong |
| 2 | 40.72s | 2 | 舷侧火炮 `broadside` | 贴舷齐射：每舷 3 发 · 伤害 7 | broadside |
| 3 | 53.82s | 3 | 获得 灯塔光束 `beacon` | 光柱扫射：伤害 19 · 长度 320 | beacon |
| 4 | 58.32s | 4 | 灯塔光束 `beacon` | 光柱扫射：伤害 25 · 长度 365 | beacon |
| 5 | 76.82s | 5 | 劈开酒桶 `enc:driftBarrel:barrelOpen` | 一半得道具，一半船体 -15% 并引来追鱼 | encounter |
| 6 | 79.96s | 6 | 保底进化 · 裂浪重炮 `pityEvolve:broadside:branch` | 单舷 5 发重炮 · 伤害 ×2.25 · 穿透 4；震湿拖慢，放弃扇面 | broadside |
| 7 | 97.1s | 7 | 罗盘 `compass` | 引雷罗盘：连锁范围 +15% · Lv3 额外连锁 +1 | compass |
| 8 | 114.83s | 8 | 敲钟聚鱼 `enc:tideBell:bellRing` | 敲响：12 条鱼绕船现身，清了就是荧光 | encounter |
| 9 | 140.83s | 9 | 分支进化 · 猎潮灯塔 `evolveBeaconBranch` | 单束锁群 · 长度 ×1.4 · 伤害 ×2.0；放弃双束，背后盲区 | beacon |
| 10 | 171.4s | 10 | 鲸歌 `whalesong` | 鲸歌震场：伤害 50 · 半径 235 | whalesong |

## 三流派通关记录

| 流派 | 局 | 核心武器/进化 | 结果 | 依据 |
|---|---|---|---|---|
| 侧舷炮击 | sim11/gunner（sail） | broadsideLv5、lightningLv2 · 进化 连环炮阵 | 通关 180.02s | 玩家 bot 按流派偏好主动选牌（见上方逐次记录） |
| 撞角冲撞 | sim2/ram（ram） | broadsideLv2、chargeLv5 · 进化 回旋冲角 | 通关 180.03s | 玩家 bot 按流派偏好主动选牌（见上方逐次记录） |
| 区域/召唤控制 | sim16/summon（sail） | broadsideLv4、tentacleLv2 · 进化 连环炮阵、深渊触须 | 通关 180.03s | 玩家 bot 按流派偏好主动选牌（见上方逐次记录） |