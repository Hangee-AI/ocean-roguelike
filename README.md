# 怒潮孤帆 · Ocean Roguelike

一款以航海生存战斗为核心的抖音小游戏：单局约 3 分钟、自动开火、升级三选一、五片海域与 BOSS 战，并包含大世界探索、船只/武器成长及联机相关代码。

当前处于持续开发阶段。已知问题、发布差距和验收记录以 [RELEASE-GAP.md](RELEASE-GAP.md) 为准；设计与实现细节见 [设计文档.md](设计文档.md)、[docs/制作手册.md](docs/制作手册.md) 和 [docs/](docs/)。文档可能落后于代码，发生冲突时以当前代码和实际运行为准。

## 环境要求

- Node.js >= 22（语法检查、构建门禁、联机服务）
- Python 3（本地静态预览与回归脚本）
- 抖音开发者工具（导入、编译和真机调试）
- 浏览器回归需要 Playwright 与 Microsoft Edge：

```powershell
pip install playwright
python -m playwright install msedge
```

游戏本体与联机服务均无第三方运行时 npm 依赖，通常不需要执行 `npm install`。

## 本地运行

在项目根目录启动任意静态 HTTP 服务，例如：

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

浏览器打开 <http://127.0.0.1:8080/preview.html>。`preview.html` 只提供浏览器调试垫片，不进入小游戏发布包。

使用抖音开发者工具导入本目录。`project.config.json` 中的 AppID 是占位值，正式真机预览、上传和发布前必须替换成自己的 AppID。

## 验证命令

```powershell
# JS 语法与本地模块依赖检查（不需要打开抖音 IDE）
node tools/build-gate.mjs --skip-sim

# 文案数值检查
npm run check:text

# 联机服务测试
npm run test:server

# 浏览器稳定性回归（需要 Playwright；quick 不是完整验收）
npm run test:regress:quick
npm run test:regress
```

完整构建门禁与发布检查还包括抖音 IDE 编译、模拟器 console、真实打包和平衡模拟，具体见 [docs/制作手册.md](docs/制作手册.md)。

## 联机服务

联机服务位于 [server/](server/)，零第三方运行时依赖：

```powershell
cd server
npm start
npm test
```

客户端不内置任何本机或开发默认地址：只有构建期注入 `globalThis.__NET_URL = 'wss://你的域名/ws'`（生产可配 `globalThis.__NET_ENV = 'production'`）或开发页显式 `?server=` 时才会出网；未配置时联机入口置灰并显示说明，彻底不发起网络连接。广告单元和遥测地址同样需要通过构建期配置注入。

部署步骤见 [server/部署手册.md](server/部署手册.md) 与 [联机接入说明.md](联机接入说明.md)。

## 目录导航

| 路径 | 内容 |
| --- | --- |
| `game.js`、`game.json` | 抖音小游戏入口与配置 |
| `js/` | 游戏逻辑、渲染、输入、存档、世界地图、UI 与联机客户端 |
| `assets/` | 随包发布的图片、图标与地图素材 |
| `server/` | WebSocket 房间、转发、重连服务及测试 |
| `tools/` | 构建门禁、文案检查、发布检查与浏览器回归 |
| `docs/` | 设计、剧情、发布合规、制作手册及历史截图 |
| `_sim_harness.html` | 开发期模拟与截图测试入口，不进入小游戏发布包 |

## 给后续开发者 / AI 的交接提示

1. 先运行 `node tools/build-gate.mjs --skip-sim` 和 `npm run check:text`，再修改代码。
2. 数值平衡改动与纯表现改动分开验证；不要仅凭截图或单次手感调整战斗数值。
3. 本地截图、日志、冻结备份、`js.bak-*`、`.trae/` 和私有环境文件不纳入版本控制。
4. 不要把真实 AppSecret、私钥、生产 token、个人隐私数据或 `.env` 提交到仓库。
5. 正式发布前仍需完成真实 AppID、广告、备案、隐私合规、生产 WSS 与两台真机联机验收。
