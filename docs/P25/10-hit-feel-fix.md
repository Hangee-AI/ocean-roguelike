# 10 · 打击反馈 / 命中音效 / 屏幕稳定追补修复

> 触发：用户试玩反馈「音效改到哪去了？打击的时候没有音效；打击反馈太差，而且屏幕一抽一抽的」。
> 本页记录根因、实际改动与回归数据；证据 `docs/P25/evidence/hit_feel.json`、`docs/P25/shots/p25_hit_feedback_fix.png`、重新录制的 `docs/P25/video/p25_60s_gameplay.mp4`。

## 1. 根因（均在代码中定位）

| 现象 | 根因 |
|---|---|
| 打击几乎没声音 | `js/audio.js` 中 `hit` 音色在 B「长夜灯下」被压成 17ms、增益 0.017 的带通噪声，且 `low` 画质下不补任何中频；随后 P25 全局总线又加了 highshelf 3000Hz -6.5dB 与 `hit` 0.09s 节流；同时低画质 sfx 声部上限只有 8，密集战斗时更容易被挤掉。小喇叭/笔记本上几乎听不见。 |
| 屏幕一抽一抽 | `assets/art/code/p25game.js` 的 `_applyHitstop` 在把 hitstop 清零的同时，又对每次命中调了 `camera.punch` + `camera.addShake`；`js/game.js _applyHitFeel` 还保留旧的 `addShake/addKick/punch`。相机位移 + 缩放脉冲在连续命中时叠成持续抽动。 |
| 打击反馈差 | 取消了冻结帧，却没有任何替代的局部打击感；画面只有原 vfx 的小闪点，缺少清晰的命中环/受击后挫和可闻冲击音。 |

## 2. 实际改动

### 2.1 命中/击杀冲击音（`assets/art/code/p25core.js`）

- 新增 `HIT_IMPACTS` 三档内部冲击音（不改变 P25 16 个内容音效的账本数量）：
  - `normal`：190Hz 三角 75ms + 128Hz 正弦 100ms + 380Hz 三角 35ms + 1400→420Hz 带通噪声 55ms；
  - `heavy`（暴击/精英/Boss）：150Hz + 92Hz + 300Hz + 1000→260Hz 噪声；
  - `kill`：160Hz + 96Hz + 520Hz 轻泛音 + 1100→300Hz 噪声。
- 在 `Sound.prototype.play` 最前拦截 `hit` / `kill`：任何武器（旧武器、弹道、DoT 判定、P25 两把新武器）的命中事件都统一走冲击音，不再受 `this.low` 削弱；`priority=true` 不占 sfx 8 声部配额，低画质也不会被挤掉；保留 0.055~0.07s 节流防止高频叠音变吵。
- 按实测总线压缩器（threshold -18dB、ratio 10）反推增益：冲击音在 `sfxGain → 3000Hz highshelf -6.5dB → master 0.82 → 压缩器 → destination` 全链路下，离线确定性渲染峰值为 **normal 0.0964 / heavy 0.1218 / kill 0.0966**，明显高于环境底噪，同时仍以低中频为主、不刺耳。
- 两把 P25 新武器开火/命中/标记/处决/鲸骨齐射等音效补中频泛音并提高增益（如 `p25_brandFire` 260Hz，`p25_hookCast` 260/420Hz，`p25_whaleVolley` 96/145Hz），音乐仍保持低频暗海氛围。

### 2.2 屏幕稳定（`assets/art/code/p25core.js` + `p25game.js`）

- `installStableCamera()`：接管相机实例的 `addShake / addKick / punch` 为无操作，并在每帧 `Game.update` 后强制 `shake = 0, kickX = 0, kickY = 0, punchK = 0`；`p25Update` 与 `_applyHitstop` 中再清零一遍，`_applyHitstop` 不再触碰相机。
- 代价：Boss/技能不再有任何全屏震动和缩放冲击；画面保持稳定，不再一抽一抽。

### 2.3 不晃屏的局部打击反馈（`assets/art/code/p25game.js p25Damage`）

- 每次命中：敌人 `hitFlash = 1` 闪白 + 暖金局部命中环（普通 16px/0.15s，击杀 30px/0.28s/2.4px 宽）+ 普通敌鱼 1.2~3.2px 轻微后挫（Boss 不推动、击退免疫不推动）。
- 保留伤害数字与击杀 VFX，不引入任何全屏冻结帧或镜头位移。

## 3. 回归数据（`docs/P25/evidence/hit_feel.json`，`ok=true, errors=[]`）

| 检查 | 结果 |
|---|---|
| 实时路由 | `hit` → `p25_impact_normal`，`hit{target:'boss'}` → `p25_impact_heavy`，`kill` → `p25_impact_kill`，三者 `hitDelta/killDelta = 1`；同帧连点第二次被节流丢弃（`throttleDrop=true`） |
| 确定性电平（含压缩器链路） | normal 0.0964 / heavy 0.1218 / kill 0.0966 peak；rms 0.0086 / 0.0145 / 0.0112 |
| 归墟实时战斗（`tier=low`、真实 RAF 渲染） | 7.87s 内 72 帧渲染；`maxShake=0, maxPunch=0, maxKick=0`（每帧 render 入口采样）；`hitSfxDelta=4, killSfxDelta=5`；命中环渲染帧 51，受击闪白帧 5；0 错误 |
| 其他回归 | `verify_boss`/`verify_kraken`/`verify_systems`/`verify_saves`/`verify_icons` PASS；`verify_expedition` 修复测试对随机遗物 ID 的脆弱断言后 PASS（本次 `frostPearl`） |
| 重新录屏 | `p25_60s_gameplay.mp4`：`61.1s`、960×540、20fps、`3,660,880 B`、706 帧；战斗 `kills=611, picks=13, evos=1, evolved=[tether], bossSeen=true, resultSeen=true, win=true`，4 新敌与 5 词缀（`lampDraw/hooker/mimic/sealstone/mirror`）出现，`errors=[]`；相机稳定后录制，界面段/战斗段连续 |

## 4. 口径说明

- 实时音频电平曾受无头 Chromium 采样器抖动影响，因此最终电平表使用与线上完全相同的 `P25_HIT_IMPACTS` 数据在 `OfflineAudioContext` 内按同一总线/压缩器链路确定性渲染；实时路由另由真实 `Sound.play` 计数证明。
- 打击音仍属 WebAudio 合成，未新增音频文件；峰值在压缩器后约 0.1，若用户实际设备仍觉得偏轻/偏重，可调 `HIT_IMPACTS` 三档增益或 `throttle`。
- 真机/抖音 IDE 仍未测（BLOCKED），当前结论来自桌面 Chromium 实机页面与真实音频上下文。