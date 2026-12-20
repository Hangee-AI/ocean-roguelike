# P22-Q07 敌人池角色审计、淘汰/返修清单与刷怪公平性

> 范围：现有 12 类敌人（common / swift / armored / poison / puffer / eel / angler / herring / elite / rammer / siphon / herald）+ 精英词缀。
> 运行时代码仍归入 4 个行为大类（`ENEMY_ROLES`：chase / ranged / charger / support），审计表用 6 个职责标签（`KIND_AUDIT`，`js/enemyRoles.js`）。
> 不新增敌人、不新增第 6 Boss。数据：`after/mechanic_checks.json`（`audit.kinds=12`、`audit.reworked=5`）、`after/boss_probe.json`。

## 1. 敌人角色表（逐类）

| 敌人 | 职责标签 | 运行时大类 | 行为/读招 | 应对 | 状态 |
|---|---|---|---|---|---|
| 游鱼 common | 追击/燃料 | chase | 绕船/拦截/侧切后短冲刺，起手收身压水纹 | 横切或减速甩开；成片就是经验 | 保留 |
| 群体鲱鱼 herring | 追击/合围 | chase | 环船收圈合围，落单失压 | 朝缺口切出；范围清场 | 保留 |
| 梭鱼 swift | 冲撞/突刺 | charger | 高速直线突刺（0.46s 前摇） | 横切走出直线；减速后集火 | 保留 |
| 裂礁鱼 rammer | 冲撞/直线 | charger | 0.95s 直线水纹冲锋；撞礁硬直 1.6s 易伤 1.5× | 横切或引它撞礁，僵直再打 | 保留 |
| 爆裂河豚 puffer | 自爆/区域 | ranged | 近身鼓胀引信 2.2s 后自爆 + 沸水区 3s | 鼓胀就横切拉开；可引炸鱼群 | 保留 |
| 电鳗 eel | 远程/控制 | ranged | 停住蓄力 0.72s 后直线电弹，命中电麻压舵 0.9s | 离开预警线；贴近打断蓄力 | 保留 |
| 精英鲈 elite | 精英 | support | 8 种词缀（迅捷/硬壳/分裂/毒棘/雷躯/唤潮 + 令旗官/礁甲卫/断潮猎手），各有环色/预警/解法 | 按词缀解法（破盾/斩旗/等暴露） | 保留 |
| 铁甲鱼 armored | 冲撞/护阵 | charger | **重做**：顶盾 0.9s 减伤 65%，收盾后 1.6s 破甲易伤 1.35×；破甲圈可见 | 等收盾破甲窗集火，或绕后/船首弩 | **重做** |
| 毒刺鱼 poison | 区域/远程 | ranged | **重做**：淘汰贴脸挂毒；蓄力 0.72s 吐出毒池（半径 40，先亮绿圈），池内挂毒；喷后 1.4s 易伤 1.35× | 离开毒池圈；趁蓄力先击杀 | **重做** |
| 灯鮟鱇 angler | 远程/诱捕 | ranged | **重做**：淘汰重叠墨水弹；保留诱灯蓄力拉船 + 召唤；诱灯脉冲后灯灭 2s 易伤 1.35× | 红圈亮起外切；灯灭 2s 反打 | **重做** |
| 潮喷贝 siphon | 区域控制 | ranged | **重做**：逆流区封路（减速+外推）；喷发后贝壳敞开 2s 易伤 1.4× | 绕开落点圈；喷后/蓄力期集火 | **重做** |
| 鸣潮鱼 herald | 支援 | support | **重做**：蓄力脉冲清状态/回血/加速（连线可见）；脉冲后自身核心暴露 1.8s 易伤 1.35× | 先斩鸣潮鱼或脉冲后集火 | **重做** |

## 2. 淘汰/返修清单（最弱 5 类）

| 类 | 判定依据（返修前） | 处理 | 返修后验证（`after/mechanic_checks.json`） |
|---|---|---|---|
| armored 铁甲鱼 | 仅“血厚+顶盾”，缺少可拆招窗口；数据中 15 局仅 11 次命中/125 伤 | **重做**：顶盾→破甲 1.6s 易伤 1.35× | `exposeMax=1.57`、`mulBrace=0.35`、`mulExpose=1.35` |
| poison 毒刺鱼 | 贴脸挂毒与游鱼同质，缺独立读招 | **重做**：淘汰贴脸挂毒/死亡毒池；蓄力吐毒池+喷后易伤 | `tell=true`、`pool=true`、`maxZone=1`、`exposeMax=1.4`、`mulExpose=1.35`、`deathPool=0` |
| angler 灯鮟鱇 | 诱灯+墨水弹+召唤三招重叠，墨水弹预警弱 | **重做**：删墨水弹，留诱灯+召唤，加灯灭易伤 | `ink=0`、`exposeMax=2.0`、`mulExpose=1.35` |
| siphon 潮喷贝 | 只有减速推船，无收益/无打断窗口 | **重做**：喷发后 2s 易伤 1.4× | `zone=true`、`exposeMax=2.0`、`mulExpose=1.4` |
| herald 鸣潮鱼 | 支援无存在感，只有回血/加速 | **重做**：脉冲后核心暴露 1.8s 易伤 1.35×（连线可见） | `exposeMax=1.8`、`exposeEvent=true`、`mulExpose=1.35` |

> 淘汰 0 类：12 类各自承担不同职责，删类会让图鉴/编队/成就出现空链；因此全部保留定义，其中 5 类重做，旧 angler 墨水弹招式被淘汰。

## 3. 保留敌人形成不同编队（`js/enemyFormations.js`）

| 图 | 招牌 | 编队序列 | 各编队构成（示例） |
|---|---|---|---|
| 珊瑚礁湖 | 鲱鱼环合围 | encircle→alternating→escort→charge_ranged | encircle 鲱鱼/游鱼/毒刺/鸣潮；alternating 鲱鱼/毒刺/梭鱼；escort 令旗官+鲱鱼/毒刺；charge_ranged 梭鱼/电鳗/裂礁鱼/毒刺 |
| 冰裂海峡 | 梭鱼破冰冲锋 | alternating→encircle→charge_ranged→escort | alternating 梭鱼/铁甲/裂礁鱼/电鳗；encircle 梭鱼/裂礁/铁甲/潮喷贝；charge_ranged 断潮猎手/裂礁/电鳗/潮喷贝；escort 礁甲卫+铁甲/梭鱼 |
| 渔村浅滩 | 河豚电鳗交替 | encircle→alternating→escort→charge_ranged | encircle 鲱鱼/河豚/毒刺/鸣潮/潮喷贝；alternating 河豚/电鳗/毒刺；escort 令旗官+河豚/电鳗/毒刺/鸣潮；charge_ranged 裂礁/电鳗/河豚/梭鱼 |
| 沉船墓场 | 铁甲护航鮟鱇 | alternating→charge_ranged→escort→encircle | alternating 铁甲/鮟鱇/潮喷贝/电鳗；charge_ranged 裂礁/鮟鱇/铁甲/电鳗/潮喷贝；escort 礁甲卫+铁甲/鮟鱇/潮喷贝；encircle 铁甲/鮟鱇/电鳗/鸣潮 |
| 深渊裂谷 | 裂谷重压合围 | encircle→alternating→charge_ranged→escort | encircle 河豚/电鳗/裂礁/铁甲/潮喷贝；alternating 电鳗/河豚/裂礁/鮟鱇/潮喷贝/鸣潮；charge_ranged 断潮猎手/裂礁/电鳗/河豚；escort 令旗官+铁甲/河豚/电鳗/裂礁/鮟鱇 |

编队时间点仍为 24 / 62 / 98 / 126s，避开 140s Boss 上涌；4 类编队按海域轮转，五图 `signature`/`kindBoost` 两两不同（P21-06 回归通过）。

## 4. 刷怪公平性

| 要求 | 落地 | 验证 |
|---|---|---|
| 屏幕外攻击有预警 | 远程/冲撞/自爆/区域敌人开始蓄力前必须 `_inView`（视野 + 40px 边距）；编队入场带 1.1s `spawnTell` 圈；Boss 有 `_drawOffscreenCue` + `bossTelegraph` | `eelOffscreen=0`、`eelOnscreen=0.09` |
| 同一时刻不可躲组合上限 | Boss 处于 rise/telegraph/strike 时，`phaseParams.bossBusy=true`，鱼群攻击预算上限从 3–6 压到 **1**（同一时刻最多 1 个 Boss 预警招 + 1 个小怪蓄力招；编队最晚 126s 早于 140s Boss） | `bossBusy: free=4 / capped=1` |
| 出生点不在玩家脚下 | 边缘刷新/爆发刷新经 `_safeSpawnPoint` 距最近玩家 ≥150/170px；编队 300–420px；召唤 ≥90px | `minDistEdge=415`（40 次采样） |
| 暂停/恢复不偷袭 | `closePause(true)` 与 `platform.onShow` 设 0.6s `_resumeGrace`；缓冲期内冻结鱼群/Boss/鲨鱼更新，玩家可先走位 | `pause: grace=0.60, graceAfter=0.57` |
| 精英词缀有可见提示与解法 | 8 种词缀各有 `ring` 环色、`eliteTell` 预警圈与 `tip`；新精英 3 类独立形体与伤害窗 | P21-06 回归通过 |

## 5. 3 局死亡原因追溯

见 `BOSS_CARDS.md` §7 与 `after/boss_probe.json.deathTraces`：reef 内圈震击、village 十字火墙/渔屋红圈、trench 环带，每次伤害前 1.05–1.1s 均有 `bossTelegraph` 或 `hutWarn` 预警。
