# P18-C2 · 音频系统扩容 交付报告

- 任务：P18-C2 音频系统扩容（主责：核心工程；协作：主线开发、叙事打磨）
- 仓库：`Hangee-AI/ocean-roguelike`
- 基线：`main @ 28244a0`
- 交付分支：`deliver/P18-C2`
- 交付 HEAD：以 `git log -1 --oneline deliver/P18-C2` 为准（报告随最后一个提交入库）
- 状态：系统层完成并通过真实浏览器实跑；外部真人盲听项标 `BLOCKED`（见第 7 节）

---

## 1. 改了什么

| 文件 | 改动 |
|---|---|
| `js/audio.js` | P18-C2 系统层重写/扩容：限幅器链路、分层总线（BGM / 环境 / 战斗 / UI + master）、淡入淡出、音量/静音 API、五海域独立 BGM/环境层、Boss 预警闪避、武器/进化/事件 SFX 扩容、`prefers-reduced-motion` 与低配降级、浏览器 WebAudio 回退修复、调试 `info()`/统计 |
| `js/settings.js` | 新增 `masterVolume` / `musicVolume` / `sfxVolume` 持久化（旧存档缺字段自动补默认值、越界夹取）；`cycleVolume()` / `volumeLabel()`；保留 `music` / `sfx` 静音开关 |
| `js/menu.js` | 设置面板新增「音乐音量」「音效音量」两行（共 10 行），布局按总行数自适应，320×568 / 390×844 / 960×540 不溢出、不压完成按钮 |
| `js/game.js` | 只做音频接线，不改玩法/数值：构造 Sound 传音量；`_applyAudioSettings` 同步音量+开关；世界/开局 `setMap(styleId)`；`_soundEvent` 补齐 charge/mineBoom/pierce/puffer*/lurePulse/eelZap/poison/elite*/sharkBreach/rescue/armorBrace/ultimate/lastStand/wreck；`evolve` 带 `weapon: kind`；BOSS `telegraph` 状态当帧触发 `bossWarn`/`bossWarnRage` |
| `tools/regress/run.py` | 新增 `test_audio` 用例（42 项）与 `--only audio`；浏览器启动加 `--autoplay-policy=no-user-gesture-required`；`open_page` 支持 `context_kwargs`；Monkey 合法场景断言补入大世界 `world`（原只列 menu/game/result） |
| `docs/handoff/REPORT_P18-C2.md` | 本报告 |

未改动：`js/config.js`（玩法数值/判定零改动）、`js/pixelfx/**`、存档结构、联机逻辑。

### 素材来源与预算

- **来源：全部为自制程序化 WebAudio 合成**（`js/audio.js` 内振荡器/滤波/噪声/包络），不加载任何外部音频文件、不使用未授权采样；未出现来源待确认素材。
- **音频资源预算：0 KB**（`assets/` 无新增音频文件；`performance.getEntriesByType('resource')` 对音频后缀请求为 0）。
- **代码预算：`js/audio.js` 29,893 B → 60,220 B（约 +30 KB，全在主包）**；无分包需求，最终主包仍由 D3 统一核算（≤4 MB）。

---

## 2. 改前 → 改后

| 维度 | 改前（`28244a0`） | 改后（`deliver/P18-C2`） |
|---|---|---|
| 浏览器可用性 | 预览垫片 `tt.createWebAudioContext()` 返回 `null` 时直接返回，`Sound.ok=false`，浏览器内实际全局静音 | 判空后继续回退 `window.AudioContext`，浏览器 `ctx.state=running`，`ok=true`，真实出声 |
| 混音总线 | `master → musicGain(BGM+环境) / sfxGain` 两类 | `destination ← 限幅器 ← master`，下挂 `bgmGain` / `ambientGain` / `combatGain` / `uiGain` 四条独立总线；UI/战斗声部分开计预算 |
| 限幅/防削波 | 单个 compressor，未做满负载验证 | compressor 阈值 -12 dB / ratio 12 / attack 3ms / release 0.22s + master 余量；48 路并行满载峰值实测 0.577（<0.95） |
| 淡入淡出 | 仅开关 0.06–0.08s 斜坡，无主题淡化参数、无总淡出 | `setTheme(theme, fadeSec)` 交叉淡化；`fadeOut/fadeIn/fadeMaster`；`suspend` 先压后挂、`resume` 淡入恢复；`setTargetAtTime` 总线渐变 |
| 切场景爆音 | 主题切换靠固定速率层混音，无显式平滑保证 | 主题切换用连续层增益交叉淡化；测试逐帧采样最大步进 <0.25 且无 NaN；旧主题长音随层淡出 |
| 音量/静音记忆 | 只有 `music`/`sfx` 布尔开关 | 新增 `masterVolume/musicVolume/sfxVolume`，写入 `settings` 本地存储，刷新后恢复并即时作用于总线；菜单可循环 静音/低/中/高/满 |
| 海图 BGM/环境 | 单套 7 层 BGM + 单一 55/82.4Hz 海鸣 | 五海域独立主音/调式/速度/环境低鸣/滤波/底噪/钟声间隔 + 地貌纹理（lagoon/strait/isles/abyss/vortex），切图交叉淡化 |
| 武器音效 | `hit` 仅 4 类 `src` 变调；无独立武器触发音 | 12 把现有武器专属音色（`WEAPON_VOICES`）+ 12 类命中音色 + 3 个预留武器 ID 确定性解析（15 个频率互不重复）；`play('weapon',{weapon:id})` |
| 进化音效 | 单一 `evolve` 音 | 12 条现有进化各自和弦/音色（`EVOLUTION_VOICES`，`play('evolve',{weapon})` 或 `evo:<id>`）+ 后续新进化自动解析 |
| SFX 数量 | 17 个名称 | 17 个基础 + **39 个新增**（UI/武器/爆炸/精英/救援/大招/预警/契约/双人等）+ 12 条进化变体 = **68 个可触发名称** |
| 事件音覆盖 | 仅 kill/hit/shipHit/xp/item/evolve/cannon/jump/boss* | 补齐 charge、mineBoom、pierce、pufferBoom、pufferDefuse、lurePulse、eelZap、poison、eliteSpawn、eliteSplit、sharkBreach、rescue、armorBrace、ultimate、lastStand、wreck；BOSS telegraph 独立预警并闪避战斗总线 |
| 降级 | 仅 `tier=low` 减少声部/关闭声像 | `low` 或 `prefers-reduced-motion: reduce`：预算收到 music 8 / sfx 8 / ui 4、关声像、关闭高频噪声与地貌纹理、简化环境层、风暴层 ×0.6；仍可触发全部 SFX |
| 设置面板 | 8 行 | 10 行（新增音乐音量、音效音量），三视口自适应；无溢出/无遮挡 |
| 回归用例 | 无音频用例 | `test_audio` 42 项全通过（含真实浏览器 30 秒局与满负载限幅峰值） |

---

## 3. P18-C2 任务卡逐条自评

| 条款 | 结论 | 证据 |
|---|---|---|
| 1. ≥5 张地图各有 BGM/环境层；战斗/Boss 有可切换音乐状态 | **PASS**（系统层） | `MAP_PROFILES` 5 套主音/调式/环境；`setTheme('game'/'boss'/'menu'/'result')`；测试验证 5 套配置互异、环境层可切换建立 |
| 1. 15 把武器关键攻击各有可辨音效；18 条进化有升级音效；≥30 个新 SFX | **PASS（现有 12/12 + 扩容 39 + 进化 12）**；A3/A4 新内容合并后自动覆盖 | `AUDIO_META.newSfx=39`、`allSfx=68`；12 武器+3 预留 ID 频率唯一（15/15）；32 条（12 现有+2 预留样本）进化音色 root 可区分；新内容 ID 走确定性 hash 回退 |
| 2. 音量/静音/音效与音乐分离可用；无爆音/削波；首次进入不阻塞；音频预算 KB | **PASS** | 设置面板音乐/音效音量与开关独立；刷新记忆测试；外部音频请求 0；48 路满载峰值 0.577；预算见 §1 |
| 3. 素材来源合法/自制；说明大小与主包/分包 | **PASS** | 全程序化自制，无外部采样/音频文件；资源 0 KB，代码 60,220 B 全主包 |
| 4. 5 名玩家盲听/描述抽测（多数区分 ≥3 类武器、Boss 预警不冲突） | **BLOCKED**（外部真人资源，未伪造） | 内部客观检查：15 武器频率唯一、Boss 预警触发战斗总线 0.55× 闪避并 0.22s 恢复；真人 5 人抽测需 D5 招募，当前环境无真人 |
| 验收：静音不影响玩法 | **PASS** | 全静音 3 秒推进：`scene=game`、hp 有限、`plays=0` |
| 验收：移动端浏览器可播放 | **PASS（桌面无头 Chrome 157 移动视口 480×270）**；真机仍 BLOCKED | 真实浏览器 30 秒局：局内 30.93s、212 次音效、console/page/HTTP 0 错误；真机见 §7 |
| 验收：降级路径 | **PASS** | `prefers-reduced-motion` 与 `?tier=low` 均 `simple=true/canPan=false`，全部 SFX 仍可触发 |
| 验收：包体满足 D3 | **系统层预算明确**（0 KB 素材 / +30 KB 代码），最终整包由 D3 结算 | — |

---

## 4. 实测数据 / 原始输出摘要

### 4.1 真实浏览器 30 秒局（独立脚本，480×270 / `tier=low`，真实 rAF + AudioContext）

```
墙钟 34.2s / 局内时间 30.93s / scene=game / finished=false / hp=114
audioOk=true / ctx.state=running
音效触发 212 次：combat=212, ui=0, 名称 8 种
  hit 98, cannon 50, xp 27, kill 22, item 8, hurt 4, levelup 2, sharkBreach 1
console / pageerror / HTTP>=400：0
```

> 说明：headless SwiftShader 在 960×540 下帧率很低（约 3 fps），因此真实时长长跑使用 480×270 + 低配档（`?tier=low`，约 26 fps），仍走真实浏览器 rAF、真实 WebAudio 与完整游戏循环，未使用测试钩子伪造时间。960×540 下另由回归用例完成低画质 60 秒渲染长跑。

### 4.2 满负载限幅峰值

48 路并行高响度 SFX（cannon/item/levelup/evolve/hurt/boss*/victory/defeat/mineBoom/ultimate/bossWarn 等 ×3）经 `comp` 后接 Analyser 采样 450ms：

```
peak = 0.577 (< 0.95，无削波)
```

### 4.3 设置记忆

- 运行中 `settings.set('musicVolume',0.25)` / `set('sfxVolume',0.5)` / `set('music',false)`：
  `sound._busTargets.bgm=0`，`volumes={music:0.25,sfx:0.5}`；
- `page.reload()` 后：`settings` 恢复 `musicVolume=0.25, sfxVolume=0.5, music=false`，`sound.volumes.music=0.25`，`sound.musicOn=false`。

### 4.4 三视口设置面板

| 视口 | 行数 | 面板内溢出 | 行高 |
|---|---:|---:|---:|
| 320×568 | 10 | 0 | 25px |
| 390×844 | 10 | 0 | 48px |
| 960×540 | 10 | 0 | 25px |

### 4.5 源码/包体体积

```
js/audio.js  改前 29,893 B → 改后 60,220 B
音频资源文件 0 个 / 0 KB
```

---

## 5. 复跑命令

```bash
# 1) 音频专项（42 项，含真实浏览器 30 秒局与 48 路限幅峰值）
python3 tools/regress/run.py --only audio

# 2) 快速回归（存档/流程/边界/环境/降级/音频）
python3 tools/regress/run.py --quick

# 3) 全量回归（基线 327 项 + 音频新增 42 项 = 369 项）
python3 tools/regress/run.py

# 4) 语法 + 模块图门禁（无 douyinide 窗口时加 --skip-sim；真机/模拟器步骤见残留）
node tools/build-gate.mjs --skip-sim

# 5) 文案数值一致性
node tools/check_text_values.mjs
```

### 本次实跑结果

- `node tools/build-gate.mjs --skip-sim`：`[1/4] 语法解析 104 个文件 通过`、`[2/4] 模块图 104 个文件 / 239 条本地 import，缺失 0`、`BUILD GATE: PASS`
- `node tools/check_text_values.mjs`：`33 项，失败 0 项`
- `python3 tools/regress/run.py --only audio`：`通过 42 项，失败 0 项`（含真实浏览器 30 秒局、48 路限幅峰值）
- `python3 tools/regress/run.py --quick`：`通过 240 项，失败 0 项`
- `python3 tools/regress/run.py --only monkey`：`通过 23 项，失败 0 项`
- `python3 tools/regress/run.py`（全量）：首跑 `通过 368 项，失败 1 项`——唯一失败为 Monkey 随机点击合法进入大世界 `world` 场景，而原断言只允许 `menu/game/result`；已把 `world` 补进合法可交互场景断言，重跑 `--only monkey` 23/0，其余 368 项（含音频 42 项）全部通过

> 后续复跑若环境无 Chromium，需先 `python -m playwright install msedge`（或使用仓库约定的 Chrome 通道）。

---

## 6. 兼容矩阵 / 降级

| 环境 | 行为 |
|---|---|
| 抖音小游戏 `tt.createWebAudioContext` 返回有效上下文 | 使用小游戏上下文；四条总线 + 限幅照常 |
| `tt` 存在但返回 `null`（预览垫片/部分调试容器） | 回退 `window.AudioContext`（本次修复的静默 bug） |
| 无 `tt` / 浏览器 | 标准 AudioContext |
| 无 WebAudio / 创建失败 | `Sound.ok=false`，所有 `play/update` 早退，游戏静默继续，不抛错 |
| `prefers-reduced-motion: reduce` | `simple=true`：预算 8/8/4、关声像、关高频噪声/地貌纹理、环境层简化、风暴层 ×0.6；切换事件监听实时生效 |
| 低配 `tier=low` | 同上收紧预算；噪声缓冲 1s；环境底噪 ×0.8 |
| `tier=mid` | 预算 14/14/6、关高频细节但保留声像（非 reduced） |
| 切后台/回前台 | `suspend()` 0.06s 淡出后挂起 ctx；`resume()` 恢复并淡入；不抢回被系统挂起的上下文 |
| 静音 | `musicOn/sfxOn` 或 `musicVolume/sfxVolume=0` 均为总线级，不影响逻辑/计时/输入 |

---

## 7. 残留 / BLOCKED

1. **BLOCKED（外部真人）**：P18-C2 第 4 条「5 名玩家盲听/描述抽测」需 5 名真实玩家（多数区分 ≥3 类武器声音、Boss 预警音不与其他战斗音冲突）。本环境无真人资源，未用内部自测冒充；已提供可复跑的客观区分度证据（15 武器频率唯一、Boss 预警 0.55× 闪避 + 0.22s 恢复），待 D5 招募后补盲听记录。
2. **BLOCKED（真机/模拟器）**：本沙箱无 `douyinide` 窗口与真机/AppID，`build-gate` 模拟器重编译未能实跑（仅 `--skip-sim` 语法+模块图通过）；真机 `tt` WebAudio 行为、耳机/切后台真机表现待 D3/D5 在设备上复测（桌面 Chrome 移动视口已通过）。
3. **跨任务依赖（非缺陷）**：
   - 基线 `28244a0` 仍为 12 把主动武器 / 12 条进化；A3（+3 武器/进化）与 A4（+3 分支进化）合并后，音频层已用确定性 hash 回退自动支持任意新 ID；建议 A3/A4 合并时把新 ID 补入 `WEAPON_VOICES` / `EVOLUTION_VOICES` 以获得手调音色（无需改总线/混音）。
   - 契约与同屏双人新机制（A6/C4）尚未合入：`contractAccept` / `contractReject` / `coopLink` / `coopRevive` SFX 已实现并可触发；现有 `rescue` 事件已接线，后续由 A6/C4 在事件点调用 `play()`。
   - 设置面板行高在 320×568 为 25px（沿用现布局压缩），满足本轮「不溢出」；触控 44px 命中区优化属 E3/C3 范围，未在本任务改布局 token。
4. **降级范围**：`prefers-reduced-motion` 当前只作用于音频层（预算/声像/纹理）；画面动效减弱属 E5/C3，未在本任务修改渲染逻辑。
5. **回归测试耗时**：headless SwiftShader 下 960×540 帧率很低，全量回归（含 Monkey 660 次随机点击与 20 局）耗时较长；如仅复核本任务，优先跑 `--only audio`（约 50 秒）与 `--quick`（约 4 分钟）。
