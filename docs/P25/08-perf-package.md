# 08 · 性能、包体与音频总线

> 所有数字来自最终工作区的门禁输出（`/tmp/p25_final_gates.log`，不提交临时文件）与 `docs/P25/evidence/soak_wall.json`、`docs/P25/evidence/icons.json`、`tools/pack-audit.mjs`、`server/package-check.mjs`。本轮最终文档/证据不改动主包运行时代码；若提交前再改任何主包 JS/资源，必须全量重跑本页门禁。

## 1. 主包 / 分包预算（硬上限 4.00 MB）

| 项 | 实测 | 上限 / 判定 |
|---|---|---|
| 主包精确字节 | **4,186,596 B** | 4,194,304 B（4.00 MiB），余 **7,708 B**，PASS |
| 主包文件数/体积 | 227 文件 · 3.99 MB（pack-audit 3.993 MB，占 99.82%，gzip 估算 1.571 MB） | PASS |
| 主包构成 | `.js` 3.231 MB/133；`.png` 0.389 MB/84；`.woff2` 0.283 MB/3；`.json` 0.047 MB/4；`.jpg` 0.042 MB/1 | — |
| Top 文件 | `js/game.js` 463.9 KB、`js/menu.js` 352.7 KB、`night-misans-body.woff2` 192.3 KB、`js/hud.js` 160 KB、`js/weapons.js` 156.7 KB、`js/fish.js` 156.5 KB、`js/ship.js` 92.6 KB、`night-wenkai-title.woff2` 89.4 KB | 仅记录，不必再动 |
| 分包 `assets/art/` | 232 文件 · **15.06 MB**，独立于主包按需加载 | 全部 lazy，PASS |
| 分包新增 `assets/art/p25/` | 62 个文件 · 约 6.5 MB（Boss 2 态、2 船 3 阶、4 敌、图标、10 遗物、15 舰装、海图 `mapGuixu.png`） | 不进主包 |
| 忽略规则回归 | 24/24 通过（根点文件/依赖/开发目录排除，运行时文件保留） | PASS |
| 敏感/开发文件 | 未用素材混入主包 0；已排除敏感/开发文件 OK（docs/、tools/、.shots/、_sim/、server/、js.bak/、开发页等） | PASS |
| `pack-audit` | 包审计 PASS（`tools/pack-audit.mjs` 允许 `docs/`、`tools/` 等被 package-check 忽略；新增 P25 不改打包白名单） | PASS |

**结论**：P25 新增运行时代码 `assets/art/code/p25*.js` 5 个文件与全部新美术均在分包，主包相对 P24 仅增加入口接线等极小字节，仍守 4 MB 上限；但余量只有 7,708 B，后续任何主包改动须先过 `node server/package-check.mjs` 与 `node tools/pack-audit.mjs`，禁止再把 P25 代码搬进 `js/`。

## 2. 静态门禁（全量复跑，全 PASS）

| 门禁 | 命令 | 实测结果 |
|---|---|---|
| 包体 | `node server/package-check.mjs` | PASS：忽略规则 24/24；主包 4,186,596 / 4,194,304 B（余 7,708 B）；分包 232 文件 15.06 MB |
| 包审计 | `node tools/pack-audit.mjs` | PASS：主包占比 99.82%、未用素材混入 0、敏感/开发排除 OK、分包懒加载 true |
| 构建 | `node tools/build-gate.mjs --skip-sim` | PASS：语法解析 133 文件；模块图 133 文件 / 380 条本地 import，缺失 0；重编译与 console 扫描按 `--skip-sim` SKIPPED（模拟器未验证，见 §5） |
| 文案数值 | `npm run check:text` | PASS：34 项，失败 0；武器/进化/卡面/回血/被动/拖网/鲸油/钉身单源一致 |
| 图集资源 | `npm run assets:check` | PASS：177 帧 / 13 图集 / 7 个 9-slice |
| 字体 | `npm run check:fonts` | PASS：title 91,544 B / body 196,896 B / num 8,028 B / 合计 296,468 B；1702 字符，0 缺字 |
| 音频映射 | `npm run check:audio` | PASS：静态 cue 88 个 / 调用点 62 个全部有实现；7 家族、5 Boss×3 段、5 环境层覆盖 |
| P20 守卫 | `npm run check:p20-guards` | PASS：BackdropFX 降级 low=1 层/无模糊、mid=2 层、high 回退 2 层；全屏模糊只在 `js/postfx.js` BackdropFX；字体/图集产物存在 |
| 玩家可见英文扫描 | `node tools/check_ui_clean.mjs` | PASS：132 个 JS，命中 0 |
| 旧风格扫描 | `node tools/check_old_style.mjs` | PASS：UI 范围 0 命中；全 js 历史 66 命中（worldmap/artstyle/postfx 等非本轮三屏遗留）；旧字体/残留圆团图标/开发文字/emoji 均 0 |
| 死代码审计 | `node tools/dead_audit.mjs` | PASS：132 个 js 从 `game.js` 全部可达；20 项旧文件均不存在；运行时/打包不再引用已清理模块；死配置/死导出已移除 12 项；ignore 13 条均指向存在文件 |

> `check_old_style` 的全 js 66 处历史命中不属于本轮 UI 新增，未通过放宽规则掩盖；本轮三屏（模式大卡/舰装坞/归墟战斗）范围内 0 命中。

## 3. 运行时性能与稳定性（30 分钟墙钟 soak 实测）

来源：`docs/P25/evidence/soak_wall.json`、`/tmp/p25_soak_30.log`；脚本 `tools/p25/soak_wall.py`。

| 指标 | 实测 |
|---|---|
| 墙钟时长 | `wallSec=1891.9`（31m32s） |
| 局数/轮次 | `roundCount=11`（rounds 0~9 完整；round 10 由 `cutAtTarget` 在 123.7s 主动截断，`allRoundsFinished=false`） |
| 覆盖模式/地图 | 新 `guixu`、`expedition`、`coop_kraken`；旧 `lagoon`、`abyss` 回退局 |
| 错误 | 顶层 `errors=[]`、`consoleErrors=[]`、`loopErr=[]`；**round 0 `state.errors` 2 条** `g.xpOrbs is not iterable`，来自 soak wrapper 首次 `steer(g,q)` 时 `g.xpOrbs` 未初始化，后续 10 轮 0 条，非游戏/控制台报错（见 06 §6） |
| 堆内存 | `24.75 → 24.33 MB`，32 个采样点，无单调增长 |
| 帧/渲染/音频调用 | `frames=75466`、`renders=75468`、`p25Sfx=1780`（guixu 轮 356/386/364 等，远征 283/362，旧图 4~10，海王短局 0） |
| renderMs | 各轮 avg 均值约 24.5ms；p95 均值 34.2ms；单轮 p95 最大 56.3ms；单帧峰值最大 158.7ms |
| 目标 | 不卡死、不崩、不泄漏、长局内存稳定；renderMs 峰值为无头 Chromium + 截图/机器人脚本环境数据，不能等同于真机 60fps 承诺（真机 BLOCKED） |

### 攻击流畅性（P0 追加质量）

- `hitstop` 在 P25 路径恒 0：命中不再冻结主循环出帧；原来造成顿挫的短冻结被移除，改为即时伤害数字、受击闪白/火花与低频命中音。
- 渲染侧：新特效（涡眼、猎印、渊眼四招预警、潮鸣钟、鲸骨齐射、词缀触发、遗物激活）用轻量 canvas 图元与对象复用，避免每帧分配；soak 覆盖归墟/远征/海王/旧图混合，顶层无错误、无 OOM。
- 边界：未在真机与抖音 IDE 上跑 profiler（BLOCKED）；当前给的是云端无头实测与 60s 实机录屏观感。

## 4. 音频总线：低频、暗海压迫感、不吵

来源：`assets/art/code/p25core.js`（`P25_SFX`/`P25_SFX_GRAPH`/`P25_PHRASES`/`installAudio`/`p25EnsureTone`）、soak `p25Sfx=1780`、`check:audio` PASS、实机录屏回放检查。

### 4.1 2 首新音乐（WebAudio 合成，不新增音频文件，避免主包/分包膨胀）

| 曲目 | 结构（`P25_PHRASES`） | 使用场景 |
|---|---|---|
| `p25_music_guixu` | `gap=8.6s`；36.71Hz 正弦持续 12s（2.6s attack）+ 55Hz 三角 10.5s + 73.42Hz 9s + 110/146.83/220Hz 低幅泛音 + 64/57Hz 两下龙骨心跳（4.1/6.9s）+ 85→48Hz 低通噪声 7.2s | 归墟海图及深渊类归墟战斗 |
| `p25_music_expedition` | `gap=7.4s`；43.65Hz 持续 11s + 65.41/87.31/98/130.81Hz 低幅 + 两下 68/58Hz 心跳 + 95→52Hz 低通噪声 6.4s | 远征、海王试炼（`_p25Exp` / `coop_kraken`） |

- 选曲逻辑：`modeId==='expedition' || game._p25Exp || modeId==='coop_kraken'` → 远征曲；否则 `style==='guixu'` → 归墟曲；其余旧图不启用 P25 音乐，保留原环境层（不覆盖旧体验）。
- 全局音色：`installAudio` 挂 `p25EnsureTone`，主输出 `highshelf 3000Hz -6.5dB`；P25 音乐激活时 `Sound.update` 压低旧音乐/环境层（duck），避免两套氛围叠加变吵。
- 循环与静音：乐句按 `gap` 间隔循环；`musicOn=false` / `sfxOn=false` / 音量 0 时不触发；接入实机运行与录屏回放检查通过。

### 4.2 16 个新音效（全部正弦/三角 + 低通/带通噪声，无 saw/square）

| 分组 | 精确 ID（`P25_SFX`） | 听感设计 |
|---|---|---|
| 引潮钩 | `p25_hookCast`、`p25_hookLand`、`p25_vortexPulse`、`p25_vortexBurst` | 130/210Hz 甩出下坠 + 92Hz 落点低击 + 55Hz 长脉冲/78Hz 破涡，带 throttle 防连发刷屏 |
| 刻潮弩 | `p25_brandFire`、`p25_brandHit`、`p25_brandMark`、`p25_execute` | 230→122Hz 短弩、98Hz 命中、293.66/440Hz 轻印、82Hz 处决重击 |
| 钟/船/齐射 | `p25_bell`、`p25_shipShield`、`p25_whaleVolley`、`p25_whaleHit` | 146.83Hz 长钟 1.9s、98Hz 护盾、72→108Hz 鲸骨齐射、58Hz 骨矢命中 |
| 系统/契约/发现 | `p25_refitPulse`、`p25_contractAccept`、`p25_contractReject`、`p25_discover` | 65Hz 舰装脉冲、110/164.8/246.9Hz 接契、110→65Hz 拒契、164.8/220/329.6/110Hz 发现卡轻提示 |

- 峰值：全部音效增益 ≤0.105，节流 0.09~0.35s 不等；无高频锯齿/方波，避免刺耳。
- 实机：soak 共触发 `p25Sfx=1780` 次无异常；录屏可听到低沉底噪/钟声与命中反馈；`check:audio` 88 cue / 62 调用点全部实现。
- 局限：无真人声学仪器测得分贝/响度，仅能以代码参数、运行状态与实机回放判断；该外部测量属 BLOCKED。

### 4.3 打击音追补（详见 `10-hit-feel-fix.md`）

- 旧 `hit` 为 17ms/0.017 增益，且受低画质 8 声部与 0.09s 节流影响，实战几乎不可闻；现统一由 `HIT_IMPACTS` 的 normal/heavy/kill 三档低中频冲击音接管，`priority=true` 不占 sfx 声部配额，节流 0.055~0.07s。
- 同一总线（sfxGain→highshelf 3000Hz -6.5dB→master 0.82→压缩器 -18dB/10:1）离线确定性渲染：normal peak 0.0964、heavy 0.1218、kill 0.0966；实时战斗 7.87s 命中音 4 次、击杀音 5 次、0 错误。
- 相机稳定：`addShake/addKick/punch` 接管为空操作并每帧清零；实时战斗 72 帧 render 入口采样 `maxShake=0,maxPunch=0,maxKick=0`。

## 5. 未验证 / 降级说明

- `build-gate --skip-sim`：重编译与 console 扫描 SKIPPED；未做全量模拟器回归（时间预算优先给真实浏览器验证、20 局矩阵与 30 分钟 soak）。语法/模块图已检查无缺失。
- 无头 Chromium 渲染数据不等于真机帧率；真机（Android/iOS）、抖音 IDE、真实 AppID、商店包、5 人真人盲测、真人双人组队均未执行（BLOCKED）。
- 降级路径：`?tlm=off&tier=low` 用于稳定截图/测试；P20 BackdropFX 守卫确保低画质降级仍成立。低端真机未实测。