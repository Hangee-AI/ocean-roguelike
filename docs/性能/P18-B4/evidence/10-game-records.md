# P18-B4 新内容 10 局实录（pass-2）

- 实跑局数：focus 150 + natural 24 = 174；错误局 0
- 探针错误：pageError 0 / naturalErr 0

## 新被动（定向 10 局，聚焦该卡）

| 内容 | 出现局 | 选中/拾取局 | 生效局 | 触发次数 | 样本 |
| --- | --- | --- | --- | --- | --- |
| ember | 11 | 11 | 10 | 410 | b4p1/newgear, b4p2/newgear, b4p3/newgear |
| undertow | 13 | 13 | 13 | 368 | b4p1/newgear, b4p2/newgear, b4p4/newgear |
| barnacle | 19 | 19 | 15 | 78 | b4p8/gunner, b4p14/gunner, b4p15/gunner |
| loader | 15 | 15 | 15 | 3008 | b4p1/gunner, b4p5/gunner, b4p7/gunner |

## 新道具（自然局）

| 内容 | 出现局 | 选中/拾取局 | 生效局 | 触发次数 | 样本 |
| --- | --- | --- | --- | --- | --- |
| tar | 20 | 20 | 19 | 25 | b4n1/gunner, b4n2/control, b4n3/newgear |
| bell | 17 | 17 | 16 | 22 | b4n3/newgear, b4n4/summon, b4n5/gunner |
| grapple | 16 | 16 | 12 | 13 | b4n1/gunner, b4n2/control, b4n3/newgear |
| moor | 20 | 20 | 20 | 25 | b4n1/gunner, b4n2/control, b4n3/newgear |

## 新敌人（自然局）

| 内容 | 出现局 | 选中/拾取局 | 生效局 | 触发次数 | 样本 |
| --- | --- | --- | --- | --- | --- |
| rammer | 24 | 24 | 21 | 143 | b4n1/gunner, b4n2/control, b4n3/newgear |
| siphon | 24 | 24 | 23 | 189 | b4n1/gunner, b4n2/control, b4n3/newgear |
| herald | 24 | 24 | 23 | 119 | b4n1/gunner, b4n2/control, b4n3/newgear |

## 旧内容审计：幽灵帆

| 内容 | 出现局 | 选中/拾取局 | 生效局 | 触发次数 | 样本 |
| --- | --- | --- | --- | --- | --- |
| ghost | 21 | 21 | 11 | 11 | b4n1/gunner, b4n2/control, b4n3/newgear |

## 确定性机制 / 反制
```json
{
 "tar": {
  "zone": true,
  "slow": true,
  "noDmg": true,
  "powderIgnite": true
 },
 "bell": {
  "decoy": true,
  "lured": true,
  "ended": true,
  "wet": true
 },
 "grapple": {
  "pulled": true,
  "stunned": true,
  "wet": true,
  "behindUntouched": true
 },
 "moor": {
  "locked": true,
  "pulled": true,
  "releasedWet": true,
  "buffOff": true
 },
 "ember": {
  "spread": true
 },
 "undertow": {
  "spawned": true,
  "pulled": true,
  "slowed": true
 },
 "barnacle": {
  "applied": true,
  "slow": true,
  "amp": 0.12,
  "hp": 16
 },
 "loader": {
  "refill": 0.08,
  "timerAfterKill": 0.307,
  "reduced": true
 },
 "rammer": {
  "windup": true,
  "crashed": true,
  "stunT": 1.5,
  "stunDmgMul": 1.5
 },
 "siphon": {
  "zone": true,
  "pushed": true,
  "canInterrupt": true
 },
 "herald": {
  "emp": true,
  "cleansed": true,
  "healed": true,
  "canInterrupt": true
 },
 "errs": []
}
```

## 结论
- PASS