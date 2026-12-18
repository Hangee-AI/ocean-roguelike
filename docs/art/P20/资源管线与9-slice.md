# P20 资源管线、9-slice 与字体约定（P20-10）

## 1. 图集 / 插画 / 9-slice 目录约定

源素材放入下列目录，**不要手改** `assets/p20/atlas/*` 与 `assets/p20/manifest.json`：

```text
assets/p20/
  icons/*.png            图标（帧 id: icons/<name>）
  illustrations/*.png    插画（帧 id: illustrations/<name>）
  ui9/*.png              9-slice 面板/按钮（帧 id: ui9/<name>）
  ui9/insets.json        {"<name>": [left, top, right, bottom], ...}（非负整数，像素）
  atlas/atlas_<group>.<hash8>.png   由脚本生成（内容寻址）
  manifest.json          由脚本生成（运行时唯一索引）
```

生成 / 校验（纯 Node，无 npm 依赖）：

```bash
npm run assets:build          # 扫描 assets/p20 自动生成图集与 manifest，清理旧哈希图集
npm run assets:check          # CI 校验：源素材、manifest、图集字节必须一致
npm run assets:runtime        # 浏览器实测 drawFrame / draw9Slice 与回退
```

产物文件名带内容哈希，静态服务可设 `Cache-Control: public, max-age=31536000, immutable`；
`manifest.json` 用短缓存/no-cache。源 PNG 不进发布包（`project.config.json` 已忽略三处源目录），
发布包只含 `manifest.json` + 哈希图集。新增图标/插画后重新 `assets:build`，再由 `check:pack` 验证 ≤4MiB。

压缩策略：
- 源图标：≤64×64，PNG8-256 量化，单张目标 ≤4KB；插画 ≤320px 宽、单张目标 ≤20KB。
- 图集：PNG 8-bit RGBA，zlib level 9，统一 2px 透明 padding（防相邻帧渗色），按高度降序 shelf 排布。
- 运行时按需加载：`Images.ensureP20()` 或 `await loadP20Atlas()`，不阻塞首帧；失败时接口 no-op 返回 `false`，调用方保留矢量/文字回退。

### 9-slice 边距落地

`assets/p20/ui9/insets.json` 的 `[left, top, right, bottom]` 与源图像素一致，脚本校验
`left+right < w`、`top+bottom < h`，并写入 manifest 的 `nineSlice`：

```json
"nineSlice": {
  "ui9/panel_paper": {
    "frame": "ui9/panel_paper",
    "insets": [12, 12, 12, 12],
    "sourceSize": [48, 48],
    "minWidth": 25,
    "minHeight": 25
  }
}
```

运行时（`js/p20atlas.js`）：

```js
import { loadP20Atlas } from './js/p20atlas.js';
const atlas = await loadP20Atlas();          // 读取 manifest 并预加载图集
atlas.drawFrame(ctx, 'icons/mark_anchor', x, y, 32, 32);
atlas.draw9Slice(ctx, 'ui9/panel_paper', x, y, w, h);  // 四角固定，四边与中心拉伸
```

## 2. 字体（2 个可商用中文家族，SIL OFL 1.1）

| 用途 | 家族 | 来源 | 文件 | 体积目标 |
|---|---|---|---|---:|
| 标题 | `NuChao Serif` | Noto Serif CJK SC Bold 子集 | `assets/fonts/nuchao-serif-title.woff2` | ≤120KB |
| 正文 | `NuChao Sans` | Noto Sans CJK SC Regular 子集 | `assets/fonts/nuchao-sans-body.woff2` | ≤250KB |
| 合计 | — | — | — | **≤360KB** |

- 许可：`assets/fonts/OFL.txt`（SIL OFL 1.1，允许商用/嵌入/再分发）。
- 预览页通过 `preview.html` 的 `@font-face` 加载；`js/fonts.js` 在平台提供 `tt.loadFont` 时尝试加载，
  失败/不支持时回退系统字体栈（标题缺字回退正文家族，不出现方框）。
- 字表来源：`tools/fonts/extract_charset.mjs` 扫描 `game.js + js/**/*.js` 的字符串字面量
  （data/config/图鉴/引导/文案），跳过注释；标题子集取高频 200 字 + ASCII/标点 + 标题硬样本，
  正文子集覆盖全字符表（含生僻字）。

命令：

```bash
npm run fonts:build                   # 抽字表 + 子集化（重新生成需系统装有 Noto CJK，产物已入库）
npm run check:fonts                   # 缺字检测（Node 零依赖，干净 clone 可跑）
node tools/fonts/check_fonts.mjs --text "新文案测试"   # 指定文本缺字检测
```
