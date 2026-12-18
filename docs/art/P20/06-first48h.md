# P20-06 · 48 小时先行交付（墨海手记）

> 目标：不阻塞 P20-01，让主线立刻把「升级三选一」接入新图标与新卡框。
> 基线：`p19-rc1`（tag 对象 `0942d67` → commit `09c3b8a`）；分支：`deliver/P20-06`。
> 本包只交资产与规格，不改 `js/**`；主线仍是唯一 UI 代码写入口。

## 1. 交付内容

| 项 | 键 | 中文 | 文件 |
|---|---|---|---|
| 武器 | `broadside` | 舷侧火炮 | `assets/p20/first48h/icons/weapons/broadside_{png128,png32,webp128,webp32}.{png,webp}` + `.svg` |
| 武器 | `lightning` | 引雷桅杆 | `assets/p20/first48h/icons/weapons/lightning_*` |
| 进化 | `evo_broadside` | 连环炮阵 | `assets/p20/first48h/icons/evolutions/evo_broadside_*` |
| 进化 | `evo_lightning` | 风暴之心 | `assets/p20/first48h/icons/evolutions/evo_lightning_*` |
| 被动 | `sail`（passives） | 风帆 | `assets/p20/first48h/icons/passives/sail_*` |
| 被动 | `compass` | 罗盘 | `assets/p20/first48h/icons/passives/compass_*` |
| 卡框 | `card_frame_common` | 9-slice 普通卡框（四档稀有度已备齐） | `assets/p20/first48h/card_frame_common_192.png` / `_384.png` / `.svg` |
| 卡底 | `card_bg` | 9-slice 卡牌底 | `assets/p20/first48h/card_bg_192.png` / `_384.png` / `.svg` |
| 规格 | — | JSON 规格（切片、稀有度映射、色板、线宽） | `assets/p20/first48h/9slice-spec.json` |
| 对照说明 | — | 1 张总对照图（6 图标 128/32 + 卡框切片 + 规则） | `assets/p20/first48h/first48h_sheet.png` |

同一批文件的完整路径在 `assets/p20/manifest.json`（`icons[]` / `illustrations.cards.files`）中，可程序读取。

## 2. 卡框 9-slice 规格（可直接接升级面板）

| 项 | 值 |
|---|---|
| 源图 | `card_*_384.png`：384×384，四边边距 **96px** |
| 导出图 | `card_*_192.png`：192×192，四边边距 **48px**（推荐线上使用） |
| slice | `top=48 / right=48 / bottom=48 / left=48`（按 192 导出口径） |
| 拉伸 | 四角固定不拉伸；四边与中心可拉伸 |
| 叠放顺序 | `card_bg` → `card_frame_<rarity>` → 文本/图标 |
| 内容内边距 | 建议 x/y ≥ 16px（基于 192 卡面；避开 48px 角饰） |
| 稀有度映射 | `numeric → common`；`synergy → rare`；`newWeapon → epic`；`evolve → legendary` |
| 角饰安全区 | 所有不对称/细节角饰都落在 48px 角区；边条与中心为可拉伸平面，实测见 `docs/art/P20/06-assets.md` §5 |

参考用法（仅规格示例，主线可自行实现；Canvas 用 9 次 `drawImage`，CSS 用 `border-image`）：

```css
.card {
  border-image-source: url("assets/p20/export/ui/card_frame_common_192.png");
  border-image-slice: 48 fill;
  border-image-width: 48px;
  border-image-repeat: stretch;
}
```

```js
// Canvas 9-slice 口径（192 导出 / margin 48；目标 w×h）
const m = 48, s = 192;
const xs = [[0, m, 0, m], [m, s - 2 * m, m, w - 2 * m], [s - m, m, w - m, m]];
const ys = [[0, m, 0, m], [m, s - 2 * m, m, h - 2 * m], [s - m, m, h - m, m]];
for (const [sx, sw, dx, dw] of xs) {
  for (const [sy, sh, dy, dh] of ys) {
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }
}
```

## 3. 对照说明（1 张图之外的文字口径）

对照图：`assets/p20/first48h/first48h_sheet.png`。它同时给出 128px、32px、2× 近邻放大与 9-slice 拉伸例，评审时按以下 5 条看：

1. **剪影先赢**：6 枚图标在 32px 下仍各有一个可命名的主体——炮管向两舷喷焰 / 云下折线落雷 / 三排炮管+中央火墙 / 带眼风暴心+双落雷 / 方帆+风线 / 罗盘针+刻度。进化的两枚额外带顶部朱砂宝石与断弧铜环，和基础武器不混。
2. **线宽统一**：128 viewBox 下主轮廓 5.5、细节 2.6、高光 2.4；四枚大图同样遵守同一刻度，无毛笔/水彩/扁平混用。
3. **透视与光统一**：正侧或正视符号；唯一主光左上 45°，受光只在上缘/左缘（骨白高光），右下只用墨色斜排线与暗部。
4. **限色不越界**：只用 `ink #06161B / tide #123B3B / wave #4A9E93 / brass #D9A441 / bone #F0E6D2 / cinnabar #C94B3A`；无渐变、无纯白、无 emoji、无浅色圆团。
5. **卡框不抢字**：`card_bg` 中心为纯墨底，四角铜钉与潮线留在 48px 角区；普通框只用 tide 边+wave 细线，稀有度用边色与角饰升级，不改变 9-slice 边距。拉伸 440×320 后四角不糊、边条不断、文字区干净。

## 4. 主线接入最小步骤

1. 升级面板卡面：`card_bg_192` + `card_frame_<rarity>_192`（按上面的稀有度映射），内容区留 16px。
2. 武器/进化/被动图标：按 `category + key` 取 `assets/p20/first48h/icons/..._png128.png`（卡片 96~128 用）与 `_png32.png`（小图标/HUD 用）；WebP 同路径后缀。
3. 完整四档卡框：`assets/p20/export/ui/card_frame_{common,rare,epic,legendary}_192.png`，与先行包同一规格。
4. 需要更多图标时，按 `assets/p20/manifest.json` 的 `icons[]` 路径表接入，键与 `js/codexdata.js` / `js/config.js` 对齐（见 `docs/art/P20/06-assets.md` §3/§6）。

## 5. 自检

- `python3 assets/p20/tools/verify_assets.py`：清单、键位、尺寸、透明底、限色、无位图/无字体元素、9-slice 规格均通过。
- 6 枚先行图标均含 SVG 源、128/32 PNG 与 WebP；`first48h_sheet.png` 为最终对照图。
- 本批未改 `js/**`；旧 `assets/icons/*` 的 Meowa 位图不混入本包。
