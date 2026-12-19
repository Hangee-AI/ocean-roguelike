# P21-05 机制与非数值协同验证

| 检查 | 结果 | 数据 | 说明 |
|---|---|---|---|
| 斩浪斧满势重斩 + 冻结 → 碎冰 | PASS | `{"shatterDelta": 1, "fishDead": false, "fishHp": 308}` | 满势重斩走 impact 重击通道，冻结目标触发碎冰 |
| 斩浪斧 + 突进冲角 → 冲刺追加回斩 | PASS | `{"optsSeen": [{"heavy": true, "dash": true, "mul": 1.35}]}` | 突进冲角触发 ship.ramming → 斩浪斧追加回斩 |
| 斩浪斧 + 撞角被动 → 重斩附带湿身 | PASS | `{"wetT": 4.97}` | 撞角被动使满势重斩附带湿身 |
| 缚潮索 → 系留拖拽 / 拖撞 / 打湿（接雷/冰） | PASS | `{"events": {"bind": 3, "slam": 3, "hit": 29}, "wetAny": true, "links": 3}` | 系留拖拽把鱼拴在船侧拖撞；每拍与拖撞均打湿（+引雷/寒潮） |
| 绞海双索 + 冻结 → 拖撞碎冰 | PASS | `{"shatterDelta": 10}` | 绞海双索拖撞走 impact 重击通道，拖碎冻结目标（+寒潮/静滞） |
| 回潮刃 + 燃烧/油污 → 潮爆引爆油池 | PASS | `{"bursts": 1, "igniteDelta": 1}` | 带印鱼燃烧死亡 → 潮爆当火种引爆油池（+鲸油/灯笼/水雷油区） |
| 回潮刃 → 死亡潮爆连锁传印 | PASS | `{"bursts": 6, "killsDelta": 5}` | 带印死亡 → 潮爆伤邻鱼并传印 → 下一条死亡继续炸（链深 2） |

- 6 个新 SVG 图标注册（w/ evo）：PASS（{'cleaver': True, 'tether': True, 'ricochet': True, 'evo_cleaver': True, 'evo_tether': True, 'evo_ricochet': True}）
- 页面错误：0
- **总判定：PASS**
