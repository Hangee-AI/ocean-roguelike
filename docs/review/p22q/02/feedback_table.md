# P22-Q02 反馈对照表（5 个武器家族）

> 数据源：`js/feedback.js` 的 `WEAPON_FAMILIES` / `HIT_PROFILES.family`、`js/audio.js` 的 `FAMILY_VOICES`、`js/game.js` 的 `_applyHitFeel` / `_soundEvent`，实测见 `metrics_after.json`、`families_after.json`、`audio_metrics.json`。

## 1. 家族总表（每家族一套专属反馈）

| 家族 | 覆盖武器（src） | 炮口/起手闪光 | 后坐/镜头 | 弹道/表现拖尾 | 命中粒子 | 音色（`FAMILY_VOICES`） | 命中停顿 | 震屏层 |
|---|---|---|---|---|---|---|---|---|
| 侧舷 broadside | broadside/cannon、ballista/harpoon（含 branch） | 双舷扇形炮口烟+火光（`vfx.fire` + 炮口闪光） | 船体后坐 `recoil=0.9`、镜头 kick 1.8/1.0 | 炮弹双尾线（`playerBullet`） | 环形火花 + 木屑/血雾/水花 | 低沉炮响：520Hz 三角波 + 1900Hz 低通噪声，时值 70ms | 中（伤害档 0.032–0.045，封顶 0.06） | 重武器层：仅中/重伤害或暴击/击杀震屏 |
| 撞角 ram | charge（含 branch）、cleaver、ram / hullRam / hullLaunch / hullCounter | 船首冲击环 + 水花（`familyMuzzle('ram')`） | `recoil=1.25`、ram 命中 kick×1.5 | 冲刺残影（`vfx.afterimage`，0.032s 间隔） | 大范围水花 + 木屑 + 撞角击退（`_knockFish` ×2） | 低频闷撞：128Hz 方波 + 520Hz 低通噪声，时值 120ms，增益 1.15 | 重（重击 ×1.18，实测 0.0378s） | 重武器层：重击震屏 + 强 kick/punch |
| 区域/召唤 area | lantern/fire、frost、mine（含 branch）、beacon（含 branch）、tentacle、dolphin（含 branch）、depthcharge、whaleoil | 领域展开/召唤脉冲（`familyMuzzle('area')`） | `recoil=0.15`，不轻颤 | 区域涟漪/召唤轨迹（各武器 render） | 属性粒子（火/冰/毒/水汽/属性色） | 轻快元素音：780Hz 正弦波 + 2400Hz 带通噪声，时值 80ms | 轻：轻层普通命中 0 停顿 | 轻层：普通轻击不震屏，仅暴击/重击/击杀 |
| 控制/拖拽 control | tether、trawl、whirlpool/vortex、whalesong/sonic（含 branch）、hullHook、hullAnchor | 索扣/吸附环（`familyMuzzle('control')`） | `recoil=0.2` | 牵引索线（`tether.render`、`netSnag`） | 张紧环 + 碎屑 + 吸拢粒子 | 张力拉弦音：340Hz 三角波 + 980Hz 带通噪声（q=1.8），时值 100ms | 轻：普通命中 0 停顿 | 轻层：普通轻击不震屏 |
| 连锁/清群 chain | lightning、ricochet | 电弧起手（`familyMuzzle('chain')` + 雷电折线） | `recoil=0.3` | 折线连锁弧（`Lightning.bolts` / `ricochet` 轨迹） | 分叉火花 + 电火花 | 高频电弧音：1480Hz 锯齿波 + 3600Hz 高通噪声；过零率 0.141（其余 ≤0.038） | 中（轻击 0.014 受节流；暴击/击杀加时） | 中武器层：中/重伤害震屏 |

## 2. 轻/重分层与目标分级（实测）

| 场景 | 改动前 | 改动后 | 证据 |
|---|---|---|---|
| 轻武器普通命中（`src=fire`, dmg 8, tier0） | 震屏 0.406、停顿 0.014s | 震屏 0、停顿 0 | `metrics_before/after.json` |
| 重击（`src=charge`, dmg 45） | 击退 8px、停顿 0.032s、kick 0.56 | 击退 16px、停顿 0.0378s、kick 0.84 | 同上 |
| 受击闪白（`fishSchool.hitFlashDecay`） | 1/0.06 → 60fps 下约 4 帧 | 1/0.032 → 60fps 下 2 帧 | 同上（`flashFrames60=2`） |
| 同帧 6 连杀全量命中特效 | `hitSpark` 4 层 | 1 层（`_frameKills <= 1`），其余 0.6 倍轻爆 | `multiKill.hitSparks: 4 → 1` |
| 击杀表现 | 碎裂/水花，无残影 | 碎裂 + 水花 + 残影（`vfx.afterimage`，精英/Boss 更大更久） | `vfx.hit`、`scenes/after_family_*` |
| 精英/Boss 受击 | 与普通鱼同一 `hit` 音，材质仅靠 `kind` | 独立受击音（Boss：74Hz 锯齿 + 420Hz 低通；精英：620Hz 方波 + 1500Hz 带通），`hitKind` 传递；震屏 ×1.3/×1.18 | `metrics_after.json.hitSoundCalls` |

## 3. 玩家侧反馈

| 项目 | 实现 | 实测/证据 |
|---|---|---|
| 冲刺残影 | `Vfx.afterimage` 固定 40 槽池；冲刺中每 0.032s 留下一枚船体残影 | `dashGhosts: 0 → 3`；`scenes/after_player_dash_ghost_1280x720.jpg` |
| 无敌闪烁 | 无敌圈改为 22Hz 方波闪烁 + 旋转虚线内圈 + 4 段弧光 + 菱形标记 | `scenes/after_player_invincible_1280x720.jpg` |
| 蓄力环 | 沿用 `actions.renderWorld` 的自动蓄力环/按住蓄力线，HUD 不遮挡 | `scenes/after_player_charge_ring_1280x720.jpg` |
| 受击红色暗角 | 中心透明、只压四边（径向 0.5→0.75），并加红色描边脉冲；不盖中心弹幕 | `scenes/before_player_hurt_vignette_1280x720.jpg` vs `after_...jpg` |
| 残血提示 | 由全屏径向改为外缘提示（内半径 0.52、最高透明度 0.13）+ 边框脉冲，中心 0 遮罩 | `scenes/after_player_lowhp_1280x720.jpg` |

## 4. 进化 / Boss 转阶段演出

| 事件 | 数值停顿 | 镜头 | 色调 | 音效 | 文字 | 证据 |
|---|---|---|---|---|---|---|
| 进化 | `_cinePause=0.14s`（世界暂停 140ms；减弱动效 100ms） | `cam.zoom` 额外拉近 0.08（0.55–0.95s） | 进化色径向 wash（`hud.evo.color`） | `sound.play('evolve', {branch})` | `hud.evo` 横幅（形态名 + 质变说明） | `evolve_after.json`、`scenes/after_evolve_1280x720.jpg` |
| Boss 转阶段 | `_cinePause=0.14s` + 原 `slowmo 0.16` | `cam.zoom` 拉近 0.07 | 按 Boss 类型着色（reef `#ff9a9a` 等） | `bossPhase_<biome>` | 顶部 `WARNING · 二阶段` 条（不挡预警；再进全屏演出） | `bosses_after.json`、`scenes/after_boss_*_phase2_1280x720.jpg` |

> 转阶段文字修复：原版在 Boss 进入 `telegraph` 时 `_renderBossIntro` 直接 return，导致 0.75s 演出文字被 0.8–1.1s 预警吞掉；现改为在 `telegraph` 期间绘制顶部紧凑条（`_renderBossRageStrip`），既保留文字/色调/镜头，又不遮预警区。

## 5. 数字与震动

- 伤害数字只保留：暴击 / 重击（tier≥1）/ 精英与 Boss 命中 / 撞角（`src=ram`）/ 合并显示；普通轻击不再生成飘字。击杀分数在 1.05s 窗口内合并为单条 `+5×N`。实测同场景：飘字 `20 → 2`（`numbers_before/after.json`）；轻击 30 次：`1 → 0`，4 次重击合并为 `暴击 80×4`。
- 震动封顶：单次命中 ≤6.5，镜头世界震屏 ≤16（`camera.addShake(9999) → 16`）；设置项支持 `std / low / off`（`settings.shakeMode` / `hitstopMode` / `flashMode` / `dmgNumMode` / `knockMode`），`shake=off` 时实测震屏 0。
- 预警不被遮：镜头 shake 只作用于世界层（`cam.x/y` 偏移在 `render` 内恢复），警告扇区/圈与 HUD/边缘提示绘制在 shake 之后；轻击不再震屏后，普通战斗画面稳定。Boss 转阶段在 telegraph 期间改用顶部条（见 §4）。

## 6. 5 家族盲听 / 0.5s 画面区分（可搜证）

- **只听声音**：按 `js/audio.js#FAMILY_VOICES` 参数离线合成（`tools/capture_q02.py` 的 `audio_evidence`），样本在 `audio/family_*.wav`（串听 `audio/families.wav`），频谱/波形对照 `audio/families_sheet.png`，测量 `audio_metrics.json`：
  - 主频：broadside 520Hz / ram 128Hz / area 780Hz / control 340Hz / chain 1480Hz，五条不重叠；
  - 波形：三角波 / 方波 / 正弦 / 三角 / 锯齿；滤波：低通 / 低通 / 带通 / 带通 / 高通；过零率 0.025 / 0.006 / 0.038 / 0.019 / 0.141。
- **只看 0.5 秒画面**：`families_sheet_after.jpg`（5 行 × 峰值帧，同机位 1.5× 镜头）；`families_after.json` 中任意两两裁剪帧平均像素差 6.96–11.74（8-bit 通道均值）。源码层每家族有独立 `glyph`（burst/chevron/spiral/ring/fork）、颜色、muzzle 与 `familyMuzzle` 粒子组。
