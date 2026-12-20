# 怒潮孤帆 · P24 视觉线主线接入说明

- 版本：v1（对应 `art-bible-v2.md` / `ui-system-v1.md` / P24-03 切片资产）
- 基线：`deliver/P22Q-INT` @ `93987f2` · 交付分支：`deliver/P24-visual`
- 交付边界：**本包只出图与规范，未改游戏代码**。`js/**`、`assets/**`、`project.config.json`、版本号均未改动；所有新资产放在 `docs/P24/` 下，不进入打包白名单。
- 接入原则：主线按本文复制需要的 PNG 到运行时目录、补 manifest 与绘制分支；保留全部旧资产与旧 key，不删除、不覆盖；分阶段接入、可回退。

---

## 1. 交付物索引

| 文件 | 内容 |
|---|---|
| `docs/P24/art-bible-v2.md` | 美术圣经 v2：色彩 / 材质 / 光照 / 噪点笔触 / 字体 / 图标规则 / 禁止样式 |
| `docs/P24/ui-system-v1.md` | UI 设计系统 v1：Token / 字号 / 组件 / 状态 / 升级卡层级 / 命中 / 动效 / 三档适配 |
| `docs/P24/integration-guide.md` | 本文：颜色变量、字号、素材命名、接入点、预算、合规、验收与 BLOCKED |
| `docs/P24/benchmarks/01-main-menu-1280x720.png` | 风格标杆 01 主菜单 |
| `docs/P24/benchmarks/02-lagoon-combat-1280x720.png` | 风格标杆 02 珊瑚礁湖中段战斗 |
| `docs/P24/benchmarks/03-upgrade-result-combo-1280x720.png` | 风格标杆 03 升级 / 结算组合界面 |
| `docs/P24/screens/main-menu-1280x720.png` | 高保真：主菜单（真实档案数据：最佳 9910 / 遗物 128 / 帆船第 2 阶） |
| `docs/P24/screens/upgrade-1280x720.png` | 高保真：单张升级三选一（真实三张卡与进化路径 / 数值变化） |
| `docs/P24/screens/result-1280x720.png` | 高保真：结算（9910 / 671 / 180.0s / Lv10 / S / 真实构筑） |
| `docs/P24/screens/*-960x540*.png` | 960×540 适配（含 `-safe` 安全区标注） |
| `docs/P24/screens/*-844x390*.png` | 844×390 适配（含 `-safe` 安全区标注） |
| `docs/P24/forbidden-examples-1600.png` | 禁止样式示例（扁平纸面 / 字形图标 / 高饱和色块 / 空框） |
| `docs/P24/ui-kit-1600.png` | UI 组件看板（色板 / 字号 / 按钮 / 卡片三态 / 命中 / 动效） |
| `docs/P24/assets/asset-board-1600.png` | P24-03 切片资产总表（帆船三阶 / Boss / 三敌人 / 三武器与进化 / FX / 演出） |
| `docs/P24/assets/composite/composite-ingame-1280x720.png` | 局内使用合成示意（切片资产置入珊瑚礁湖场景） |
| `docs/P24/assets/composite/composite-asset-map-1280x720.png` | 带文件名标注的合成示意 |
| `docs/P24/assets/**` | 帆船 / Boss / 敌人 / 武器图标 / 弹道命中 / 进化演出 / 背景 |
| `docs/P24/src/**` | 可复现源文件：HTML/CSS/JS、切图与截图脚本、布局检查结果、AI 生成原始图（仅作来源留档，非运行时素材） |

---

## 2. 颜色变量

### 2.1 CSS 变量（与 `docs/P24/src/p24.css` 一致）

```css
:root {
  /* 深海墨青 */
  --ink-950: #06161B;  --ink-900: #0A1F25;  --ink-800: #0E2A2F;
  --ink-700: #123B3B;  --line: rgba(240,230,210,.14);
  --line-strong: rgba(240,230,210,.28);
  /* 骨白 */
  --bone: #F0E6D2;  --bone-soft: #D9CEB8;  --bone-dim: #B7AC96;
  --bone-faint: #8C8472;  --plaque-ink: #10262B;
  /* 琥珀 */
  --amber: #D9A441;  --amber-hi: #F0C36A;  --amber-deep: #8C6A2E;
  --amber-wash: rgba(217,164,65,.14);
  /* 朱红 */
  --vermilion: #C94B3A;  --vermilion-hi: #E26A56;  --vermilion-deep: #7E2A20;
  /* 支撑 */
  --teal: #4A9E93;  --teal-soft: #7FB8AE;
  --shadow: #020A0C;
}
```

### 2.2 映射到 `js/design/tokens.js`

现有 `COLOR`（lines 4–42）已包含核心色，**保持旧值不变**；P24 只需追加别名/补充色，不破坏旧调用：

| P24 语义 | 现有 token | 现有值 | P24 建议 |
|---|---|---|---|
| 深海墨青底 | `COLOR.ink` | `#06161B` | 直接用 |
| 面板底 / 次级底 | `COLOR.ink2` / `COLOR.ink3` | `#0A1F25` / `#0E2A2F` | 直接用 |
| 选中底 / 海 | `COLOR.tide` | `#123B3B` | 直接用 |
| 分隔线 | `COLOR.inkLine` | `#1B3A3F` | 直接用 |
| 骨白主文本 | `COLOR.bone` | `#F0E6D2` | 直接用 |
| 骨白次文本 | 新增 `COLOR.boneSoft` | `#D9CEB8` | 兼容旧 `boneDim` |
| 骨白元信息 | 新增 `COLOR.boneMid` | `#B7AC96` | 兼容旧 `boneFaint` |
| 最弱文字 / 禁用 | 新增 `COLOR.boneFaint2` | `#8C8472` | 仅非关键信息 |
| 题签墨字 | 新增 `COLOR.plaqueInk` | `#10262B` | 仅骨白题签 |
| 琥珀主操作 / 灯火 | `COLOR.brass` | `#D9A441` | 直接用 |
| 琥珀高亮 | `COLOR.brassHi` | `#F0C36A` | 直接用 |
| 琥珀暗部 | `COLOR.brassDim` / `COLOR.brassDeep` | `#8C6A2E` / `#5E4620` | 直接用 |
| 朱红危险 / 溢价 | `COLOR.cinnabar` | `#C94B3A` | 直接用 |
| 朱红高亮 | `COLOR.cinnabarHi` | `#E26A56` | 直接用 |
| 朱红暗部 | `COLOR.cinnabarDim` | `#8E2F25` | 直接用 |
| 支撑青 / 潮汐 | `COLOR.wave` / 新增 `COLOR.waveHi` | `#4A9E93` / `#7FB8AE` | `waveHi` 可复用已有 `#7FB8AE` |
| 硬阴影 | `COLOR.shadow` | `#020A0C` | 直接用 |
| 高光白 | `COLOR.white` | `#FFF6E4` | 仅点状高光 |

**JS 片段（主线在 tokens.js `COLOR` 内追加）**：

```js
// P24 additions (aliases, keep legacy keys untouched)
boneSoft: '#D9CEB8',
boneMid: '#B7AC96',
boneFaint2: '#8C8472',
plaqueInk: '#10262B',
waveHi: '#7FB8AE',
```

语义使用约束：暗部 60–68%、骨白 18–25%、琥珀 ≤10%、朱红 ≤3–5%、支撑青 ≤5%；禁止霓虹/高饱和大色块。对比度表见 `art-bible-v2.md §2.3`。

---

## 3. 字号、间距与动效 Token

### 3.1 三档字号（CSS 变量 / 建议同步到 `TYPE`）

| CSS 变量 | 1280×720 | 960×540 | 844×390 | 用途 |
|---|---|---|---|---|
| `--fs-display` | 76px | 60px | 40px | 题签主标题 |
| `--fs-h1` | 34px | 27px | 20px | 屏标题 / 升级标题 |
| `--fs-h2` | 24px | 20px | 16px | 卡名 |
| `--fs-h3` | 19px | 16px | 13px | 区块 / 大按钮 |
| `--fs-body` | 14px | 12px | 10.5px | 规则 / 描述 |
| `--fs-small` | 12px | 10px | 9px | 标签 / 路径 |
| `--fs-micro` | 10px | 8px | 7.5–8px | Kicker / 元信息 |
| `--pad-x` / `--pad-y` | 40 / 32 | 24 / 24 | 44 / 16 | 安全区内边距 |
| `--gap` | 20px | 14px | 9px | 卡片列距 |

现有 `TYPE`（tokens.js 61–74）为单一字号（适用于基准画布）；若做响应式，建议按档位选表或使用 CSS 变量，不改旧导出。字体栈：`FONT.display`（NuChao Serif + Noto Serif CJK SC 回退）与 `FONT.body`（NuChao Sans + Noto Sans CJK SC）保持；缺字回退已实测必须保留。

### 3.2 动效（对应 `MOTION`）

| Token | 时长 | 用途 |
|---|---|---|
| `fast` | 120ms | 按钮按压 / 松手 |
| `card` | 160ms | 卡牌 hover / 选中上浮 4px |
| `panel` | 200ms | 面板 / 弹窗进入、择牌确认 |
| `page` | 360ms | 页面切换、评级章定型 |
| `count` | 900ms | 结算评分滚动 |
| `evo` | 1200ms | 进化演出（0→320→740→1200ms，可跳过） |
| `ease` | `cubic-bezier(0.22,1,0.36,1)` | 统一缓动 |

`TOUCH.min = 44`、`TOUCH.pad = 8` 继续沿用；844 档视觉按钮可缩到 26–30px，但命中盒必须扩到 44×44。

---

## 4. 素材命名规范与资产表

### 4.1 命名规则

- 资料包内保持现有目录：`docs/P24/assets/{ships,boss,enemies,weapons,fx,evo,backgrounds,composite}/`。
- 主线运行时建议统一前缀 `p24_` 或 `p24` key，**不要覆盖现有 `assets/art/p20/**` 与 `assets/icons/**`**；建议复制到 `assets/p24/` 下并复用同名文件名：
  - 船：`assets/p24/ships/ship_sail_tier1.png` ~ `tier3.png`（建议运行时缩到 512；保留三阶轮廓）。
  - Boss：`assets/p24/boss/boss_reef_mother.png`。
  - 敌人：`assets/p24/enemies/enemy_rammer.png` / `enemy_siphon.png` / `enemy_herald.png`。
  - 武器图标：`assets/p24/weapons/icon_broadside.png`、`icon_evo_chain_battery.png`、`icon_whirlpool.png`、`icon_evo_abyss_tide.png`、`icon_ballista.png`、`icon_evo_headhunter_ballista.png`。
  - FX：`assets/p24/fx/fx_<weapon>_<projectile|hit>.png`（4 帧横条）。
  - 进化演出：`assets/p24/evo/evo_<weapon>_sequence.png`（或接入时拆成 3 帧）。
  - 背景（可选，用于 P24 视觉主题场景）：`assets/p24/backgrounds/bg_*.png`。
- 新文件不写中文名（跨平台安全）；不在文件名写版本号；不删除旧资产；不把 `docs/` 加入打包白名单。

### 4.2 资产表（文件名 / 尺寸 / 用途 / 使用场景）

| 文件（`docs/P24/assets/` 下） | 尺寸 | 用途 | 使用场景 |
|---|---|---|---|
| `ships/ship_sail_tier1.png` | 1024×1024 | 帆船第 1 阶「单帆初帆」完整造型 | 主菜单船型卡、船坞、局内船（1 阶）、结算/图鉴 |
| `ships/ship_sail_tier2.png` | 1024×1024 | 帆船第 2 阶「铜箍加固」 | 主菜单默认展示、局内 2 阶、结算高保真 |
| `ships/ship_sail_tier3.png` | 1024×1024 | 帆船第 3 阶「三帆成型」 | 局内 3 阶、Boss 战、合成示意、图鉴 |
| `boss/boss_reef_mother.png` | 1024×1024 | 珊瑚礁湖 Boss「珊瑚礁母 · 环礁的活体」 | 珊瑚礁湖 Boss 战、Boss 血条头像、图鉴、结算已斩展示 |
| `enemies/enemy_rammer.png` | 768×768 | 敌「裂礁鱼」（重甲冲撞） | 珊瑚礁湖局内、图鉴、战斗标杆 |
| `enemies/enemy_siphon.png` | 768×768 | 敌「潮喷贝」（喷射） | 珊瑚礁湖局内、图鉴 |
| `enemies/enemy_herald.png` | 768×768 | 敌「鸣潮鱼」（号令 / 诱灯） | 珊瑚礁湖局内、图鉴 |
| `weapons/icon_broadside.png` | 512×512 | 武器「舷侧火炮」插画级图标 | 升级卡、构筑条、HUD、结算、图鉴 |
| `weapons/icon_evo_chain_battery.png` | 512×512 | 进化「连环炮阵」图标 | 进化卡、已进化构筑、结算亮点、图鉴 |
| `weapons/icon_whirlpool.png` | 512×512 | 武器「唤潮螺」图标 | 升级卡、构筑条、结算 |
| `weapons/icon_evo_abyss_tide.png` | 512×512 | 进化「深渊潮汐」图标 | 进化卡、图鉴、结算 |
| `weapons/icon_ballista.png` | 512×512 | 武器「船首弩」图标 | 升级卡、构筑条、结算 |
| `weapons/icon_evo_headhunter_ballista.png` | 512×512 | 分支进化「猎首重弩」图标 | 分支进化卡、图鉴、结算 |
| `fx/fx_broadside_projectile.png` | 1200×260（4×300×260） | 舷侧火炮弹道：炮口火 → 双弹 → 飞行 → 命中 | 开火事件、弹道表现 |
| `fx/fx_broadside_hit.png` | 1200×260 | 舷侧火炮命中：闪爆 → 溅射 → 余烬 → 消散 | 命中事件、AOE 引燃 |
| `fx/fx_whirlpool_projectile.png` | 1200×260 | 唤潮螺：潮环 → 涡旋 → 强涡 → 收束 | 生成漩涡、牵引阶段 |
| `fx/fx_whirlpool_hit.png` | 1200×260 | 唤潮螺命中：湿环 → 卷吸 → 泡沫 → 消散 | 漩涡吸附/打湿反馈 |
| `fx/fx_ballista_projectile.png` | 1200×260 | 船首弩：弦光 → 巨矢 → 飞行 → 穿透 | 发射事件、直线弹道 |
| `fx/fx_ballista_hit.png` | 1200×260 | 船首弩命中：破甲闪 → 碎屑 → 贯穿 → 余烬 | 命中精英/硬壳、定身反馈 |
| `evo/evo_broadside_sequence.png` | 1440×520 | 舷侧火炮 → 连环炮阵 进化演出三帧板 | 进化触发时的全屏/卡片演出参考（0/320/740ms） |
| `evo/evo_whirlpool_sequence.png` | 1440×520 | 唤潮螺 → 深渊潮汐 演出 | 同上 |
| `evo/evo_ballista_sequence.png` | 1440×520 | 船首弩 → 猎首重弩 演出 | 同上 |
| `backgrounds/bg_menu.png` | 1920×1080 | 主菜单背景（可选） | 主菜单 / 若主线启用 P24 视觉主题 |
| `backgrounds/bg_lagoon.png` | 1920×1080 | 珊瑚礁湖场景背景（可选） | 海域选择 / 合成示意 / 过场 |
| `backgrounds/bg_upgrade.png` | 1920×1080 | 升级界面背景（可选） | 升级择牌 / 组合界面 |
| `backgrounds/bg_result.png` | 1920×1080 | 结算背景（可选） | 结算 / 胜利 |
| `backgrounds/bg_combat.png` | 1920×1080 | 珊瑚礁湖中段战斗插画（可选） | 宣传/标杆/加载图；如需局内使用请评估与现有渲染管线关系 |
| `asset-board-1600.png` | 1600×2639 | 资产总表（含文件名与说明） | 评审 / 归档 / 素材索引 |
| `composite/composite-ingame-1280x720.png` | 1280×720 | 局内合成示意（切片资产置入场景） | 评审 / 视觉验收（替代真实局内截图，见 BLOCKED） |
| `composite/composite-asset-map-1280x720.png` | 1280×720 | 带文件名标注的合成示意 | 对接沟通 / 资产对应 |

**其他交付图**：`benchmarks/` 3 张 1280×720；`screens/` 3 张 1280×720 + 3 屏 ×2 档 ×（clean + safe）共 12 张；`forbidden-examples-1600.png`、`ui-kit-1600.png`。

### 4.3 运行时资源预算建议（接入时执行，本包未改）

当前文档 PNG 为高保真母版（合计约 55MB，含源文件与重复适配图），**不可直接打包**。建议切换时：
- 图标 512 → 运行时 256（或 128）WebP，单张 ≤ 60–90KB；
- 帆船 1024 → 512 WebP，单张 ≤ 150–220KB；
- Boss / 敌人 1024/768 → 512 WebP，单张 ≤ 150–220KB；
- 背景 1920×1080 → 1280×720 WebP q80，单张 ≤ 180–300KB；
- FX 精灵条合并为一张 atlas 或按武器 2 条 WebP，单条 ≤ 80KB；
- 新增总预算建议 **≤ 4MB**；使用现有预加载清单与懒加载（图鉴）机制；保留旧 P20 资产直至切换验收通过，不删除。

---

## 5. 接入点（按文件）

> 行号基于基线 `deliver/P22Q-INT @ 93987f2`。本包未修改这些文件。

### 5.1 `js/design/tokens.js`
- `COLOR`（4–42）：按 §2.2 追加 P24 别名；不改旧 key。
- `FONT`（54–59）：保持 NuChao Serif/Sans 与 Noto 回退。
- `TYPE` / `LINE`（61–88）：如需三档响应式，用 CSS 变量方案（§3.1），不要破坏旧导出；可新增 `TYPE_P24`。
- `MOTION`（135–145）：补 `evo: 1.2` 或与 UI 文档一致的分段常量。
- `TOUCH`（147–150）：保持 `min:44, pad:8`。
- `SHADOW`（119–124）：对齐 `0 3px 0` 硬阴影 + 环境阴影。

### 5.2 `js/design/components.js`
- `hit()`（15–21）：沿用 44px 命中扩展，接入时检查 844 档所有按钮（重抽、回船坞、图鉴等）视觉缩小后仍命中 44px。
- `InkCard`（329）与 `PaperCard`（389）：P24 面板/题签材质参考 `ui-system-v1.md §4`；题签可增加毛边 `clip-path` 与纸纤维；不要新增空框样式。
- `PrimaryButton`（452）/ `SecondaryButton`（537）：颜色与状态对齐 P24：Primary 琥珀渐变 + 墨字 + 琥珀高亮边 + 硬阴影；Selected 用 `focused/active` 语义区分；Disabled 灰化；主按钮文字允许两行（标题 + 副标题）。
- `Bar`（685）：船体/ Boss 朱红渐变、经验青色；保持 1px 琥珀框。
- `glyph()`（219）绘制的是**路径 SVG 图形**，可继续用于功能小图标；P24 禁止的是把字符当图标。`seal()`（173）当前用文字绘制印章；P24 界面装饰印章改用波浪 SVG（见 `docs/P24/src/app.js` 的 `svgWave`），不要把单字印章挪作功能图标。

### 5.3 `js/images.js`
- 现有 key（55–79 船 / Boss；94+ 图标）保持不变。
- 追加 P24 key（示例，接入时落地）：
  - `p24Ship_sail_s1/s2/s3` → `assets/p24/ships/ship_sail_tier1/2/3.png`
  - `p24Boss_reefMother` → `assets/p24/boss/boss_reef_mother.png`
  - `p24Enemy_rammer/siphon/herald` → `assets/p24/enemies/enemy_rammer/siphon/herald.png`
  - `p24Icon_broadside/whirlpool/ballista`、`p24Icon_evo_broadside/whirlpool/ballista`
  - `p24Fx_<weapon>_projectile/hit`、`p24Evo_<weapon>`
  - 可选背景：`p24Bg_menu/lagoon/upgrade/result/combat`
- 注意加载器对 PNG/WebP 与尺寸缓存的处理；透明 FX 条需保留 alpha。

### 5.4 `js/ship.js`（帆船三阶）
- `_drawShipType()`／船体绘制在 857、885 使用 `images.get(\`p20Ship_${kind}_s${stage}\`)`；接入时对 `kind === 'sail'` 可切换 `p24Ship_sail_s${stage}`（或统一映射到 P24 三阶，其他 4 船暂保留 P20，避免一次性扩大包体）。
- 三阶轮廓差异：单帆 1 灯 → 双帆 2 灯铜箍 → 三帆 3 灯铜甲撞角；局内缩到 ~48–96px 时仍可辨（HUD 船徽 48px、世界船 ~96px）。
- 不改变碰撞/属性/等级解锁逻辑（Lv2 解锁青帆等由 `mastery.js`/`shipRules.js` 决定）。

### 5.5 `js/levelup.js`（升级卡）
- 卡片数据在 715–727 组装（`rule` / `evo` / `evoTone`）；`_ruleFor`（617）与 `_evoHintFor`（648）已有真实规则与进化提示。
- 接入 P24 卡片层级需补：`lineage`（来源）、`pathNodes`（当前→目标 + 条件）、`statDeltas`（旧→新 / 倍率）、`state`（default/selected/locked/evolved）。
- `_icon()`（1159–1180）当前优先 SVG 图标；对武器/进化 ID（`broadside`、`whirlpool`、`ballista`、`evo_broadside`、`evo_whirlpool`、`evo_ballista`）优先绘制 P24 PNG 插画（裁剪圆角卡片），无 PNG 时再回退 SVG，**不得回退到字符**。
- 保持 P22Q Q05 逻辑不变：三张候选至少 2 个方向、进化优先、1:20 保底、重抽不重置保底；P24 只改视觉与信息层级，不改概率/数值。
- 进化触发时播放 P24 演出（`evo/*_sequence.png` 或拆帧）：0 聚势 → 320 质变 → 740 成型 → 1200 收束，可点击跳过，不阻塞输入。

### 5.6 `js/result.js`（结算）
- 结算构筑图标在 839–863；当前进化图标回退用 `evo` 名称首字（**与 P24 反例「字形当图标」同类，接入时必须替换为 `p24Icon_evo_*` PNG**）。
- 三句摘要与亮点来自 `_buildHighlight`（371）等；保持现有按真实数据生成：
  - 战果：`撤离成功 · 斩杀巨兽 珊瑚礁母`
  - 亮点：`最佳 舷炮 Lv4 · 连杀 ×24 · 进化 连环炮阵`
  - 下局：沿用 `result.js` 第 405 行现有文案（胜利：`换个流派或换艘船，再冲更高分`）。
- 评分拆分与真实数值：`击杀 671×10 + 等级 10×80 + 存活 180×5 + 进化 500 + 胜利 1000 = 9910`（与 P22Q-INT 报告一致）；主按钮「再来一局」、次按钮「回船坞 / 图鉴」。
- 布局参考 `screens/result-1280x720.png`：右侧主面板、左侧船型信息（960 隐藏左侧信息，844 全宽紧凑）。

### 5.7 珊瑚礁湖 Boss 与敌人
- Boss 入口：`js/biomeBoss.js`（`BIOME_BOSSES` 的 `reef`）、`js/content.js`、`js/images.js` 75 行 `p20Boss_reef`；接入 `p24Boss_reefMother` 用于图鉴/结算/Boss 血条头像；技能与数值（扇形礁刺·内圈震击、击退、破绽、力竭期）不变。
- 敌人：`js/fauna.js`、`js/fish.js`、`js/sealife.js` 与 `images.js` 32–41 行鱼类 key；为礁湖三种敌人（裂礁鱼 / 潮喷贝 / 鸣潮鱼）接入 P24 插画，保持现有行为、预警时间与碰撞不变。
- 若运行时仍使用 Canvas 矢量绘制敌人，可先只替换图鉴/UI 头像，局内保持原逻辑，避免与碰撞体错位；需单独验收。

### 5.8 武器与 FX
- 武器图标：升级卡（`levelup.js`）、构筑条（`hud.js` / `game.js`）、结算（`result.js`）、图鉴（`codex` 相关）。
- FX 接入 `js/fx.js` / `js/pixelfx/**`：P24 精灵条 4 帧，每帧 300×260，建议 12–18fps；按现有粒子优先级绘制，透明叠在场景上，不遮挡 HUD；命中反馈在 `hitSpark` / `splash` 同类时机触发。若现有 Canvas FX 继续保留，也可把 P24 FX 用作图鉴演示 / 宣传素材，分步替换。

### 5.9 主菜单与合规入口
- `js/menu.js`：主菜单布局、按钮、船型卡、统计胶囊参考 `screens/main-menu-1280x720.png`；「12+ 适龄提示」在交付图中为设计占位，**上线必须替换为平台官方适龄标识**。
- `js/legal.js`：隐私政策 / 用户协议入口与文本保持与 `docs/release/` 一致；不隐藏、不改成装饰文字。
- 启动页健康游戏忠告按 `docs/release/` 版本展示；主菜单底部保留入口（844 档仅保留链接，入口仍可达）。
- `project.config.json`：本视觉线**不需要改动 AppID / 合规字段**；如主线另有发行需求，另行处理，不在本包范围。

---

## 6. 合规口径（与 `docs/release/` 对齐）

- 适龄提示：**12+**；文案「本游戏适龄级别为 12+」需与 `docs/release/适龄提示.md` 一致；官方标识仅由平台提供，本包图为占位设计，不可当官方标识直接上线。
- 隐私与协议：主菜单底部固定入口「隐私政策 / 用户协议」，内容以 `docs/release/隐私政策.md` 与 `docs/release/用户协议.md` 为准。
- 健康游戏忠告：按 `docs/release/` 现行 8 句展示；不得删改。
- 宣传与界面文案禁用：`最`、`第一`、`稳赚`、`必赢`、收益承诺、投资/提现暗示；不使用未上线功能（含 PvP / 联机、未上线模式）做卖点。
- 本包 UI 中出现的数据均来自仓库真实配置 / P22Q-INT 报告：9910 / 671 / 180.0s / Lv10 / ×24 / 9910 分项 / 舷侧火炮 Lv4 / 唤潮螺 Lv2 / 船首弩 Lv2 / 连环炮阵 / 猎首重弩 / 深渊潮汐等；无 Lorem / TODO / 空框。

---

## 7. 接入建议顺序（主线）

1. **Token 先行**：`tokens.js` 追加颜色别名与字号/动效常量（不改旧值）。
2. **组件换肤**：`components.js` 的 `InkCard` / `PrimaryButton` / `SecondaryButton` / `Bar` 对齐 P24；保持 API 兼容。
3. **主菜单 + 合规入口**：`menu.js` / `legal.js`；替换官方 12+ 标识；验证 12+ 与隐私入口。
4. **升级与结算**：`levelup.js` 卡片三层信息（规则 / 路径 / 数值）+ 插画图标；`result.js` 去掉字符回退，换 PNG 图标与真实构筑条。
5. **帆船三阶 + Boss / 敌人 / 武器 / FX 切片**：按 §5.3–5.8 分阶段接入，先 UI 图标后局内大图，逐阶段截图回归。
6. **三档回归**：在 1280×720、960×540、844×390 实机/模拟器检查安全区、44px 命中、无裁切；对照 `docs/P24/src/layout-check.json`。
7. **资源压缩与包体检查**：按 §4.3 压缩后替换母版，统计新增包体；不删除旧资产。

---

## 8. 验收自查

| 验收项 | 状态 | 证据 |
|---|---|---|
| 3 张 1280×720 风格标杆，并排成一套、暗底轮廓清楚 | 通过 | `benchmarks/01-main-menu-1280x720.png`、`02-lagoon-combat-1280x720.png`、`03-upgrade-result-combo-1280x720.png` |
| 无字形 / 字母 / emoji 当图标 | 通过 | 全部图标为插画 PNG 或路径 SVG；UI 中 `→` 为路径数据符号、`S` 为评级、`12+` 为适龄标，均非图标；反例板明确列出 |
| 无空框占位 | 通过 | 所有高保真/标杆/资产板均填真实数据或本包资产；交付图无 TODO/Lorem/待补 |
| 帆船三阶、珊瑚礁母、3 敌人、3 武器及其进化全齐 | 通过 | `assets/ships/ship_sail_tier1..3.png`、`assets/boss/boss_reef_mother.png`、`assets/enemies/enemy_{rammer,siphon,herald}.png`、`assets/weapons/icon_*.png`（6 张）、`asset-board-1600.png` |
| 每把武器有插画级图标、弹道/命中表现、进化演出 | 通过 | 图标 6 张 512×512；`fx/fx_*_{projectile,hit}.png` 6 条；`evo/evo_*_sequence.png` 3 张 1440×520 |
| 资产表（文件名 / 用途 / 使用场景） | 通过 | 本文 §4.2 |
| 局内使用截图或合成示意 | 通过（合成为主） | `assets/composite/composite-ingame-1280x720.png`、`composite-asset-map-1280x720.png`；**真实运行时截图为 BLOCKED（见 §9）** |
| 主菜单与局内同质量档 | 通过 | 同一色温/材质/光照/面板语言；`screens/main-menu-1280x720.png` 与 `benchmarks/02`、`screens/upgrade`、`screens/result` 并排一致 |
| 三档不裁切（1280 / 960 / 844） | 通过 | `src/layout-check.json` 18 张截图内容越界 0；`src/safe-check.json` 三屏 × 三档安全区检查 0 违规；适配图 `screens/*-960x540-safe.png`、`*-844x390-safe.png` |
| 高保真 3 屏填真实数据 | 通过 | 主菜单（最佳 9910 / 遗物 128 / 帆船第 2 阶）；升级三卡（连环炮阵 / 猎首重弩 / 唤潮螺，真实规则/路径/数值）；结算（9910 = 671×10 + 10×80 + 180×5 + 500 + 1000，S，舷侧火炮 Lv4 / 唤潮螺 Lv2 / 船首弩 Lv2 / 连环炮阵，三句摘要） |
| 只出图与规范、不改游戏代码 | 通过 | `git diff --stat` 仅新增 `docs/P24/**`；未改 `js/**`、`assets/**`、`project.config.json`、版本号 |
| 分支与推送纪律 | 通过 | 工作分支 `deliver/P24-visual`；未 force、未推 main / p20 / integration；token 仅进程环境变量 + 临时 askpass，已删除，不落盘/不进日志/commit message |

---

## 9. BLOCKED 与如实说明

1. **P24 任务书缺失**：仓库全部远端分支与上传目录均未找到 `怒潮孤帆_P24_全方面升级任务书.md`。本包依据任务消息中的 P24-01/02/03 卡面要求 + 基线仓库既有文档完成；若补入任务书，需逐条比对，可能存在口径差异。
2. **真实运行时接入截图 BLOCKED**：按「只出图和规范，不改游戏代码」约束，未修改 `js/**` / `assets/**`，因此没有「新资产在真实游戏内运行」的截图；已用 `composite-ingame-1280x720.png` 与带文件标注的 `composite-asset-map-1280x720.png` 作为局内使用合成示意。主链接入后需补真实局内回归截图。
3. **切片范围**：P24-03 按卡面只交付帆船三阶（未覆盖撞角船 / 灯船 / 破冰号 / 渔火号三阶），Boss / 敌人仅珊瑚礁湖切片（未覆盖其他海域）；武器为三家族代表各 1 把 + 进化，不是全部 17 把。
4. **字体缺字**：`assets/fonts/nuchao-serif-title.woff2` 为子集，缺 P24 部分汉字；HTML 设计稿已回退 Noto Serif CJK SC，运行时需确认 fallback 可用或扩充字集（本包未改运行时字体）。
5. **未在真实抖音小游戏设备/容器验证**：三档适配与安全区用 headless Chrome 在 1280×720 / 960×540 / 844×390 验证；真机刘海、安全区 API 与触控命中需主线在容器内回归。
6. **原始生成图水印**：`docs/P24/src/raw_*.jpg` 为生成原始图（带生成平台水印），交付用资产已裁除水印并重新调色；原始图只作留档，不进入运行时。原始图与生成资产均未使用外部版权素材。
7. **资产体积**：当前 `docs/P24/` 约 55MB（含母版 PNG、重复适配图、源文件）；未按 §4.3 做运行时压缩，打包前必须由主线压缩并按预算验收。
8. **未做项**：P24-02 组件看板与 P24-03 资产表为设计与示意资产，不含真实引擎动画实现（进化演出、FX 播放、卡片锁定逻辑均由主线实现）。
