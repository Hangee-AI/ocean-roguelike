# 验收环境与复现命令（P17-B2 · B2-03）

> 本文件只登记「在哪台机器、用什么版本、跑哪几条命令、怎么读结果」。
> 所有命令都从**仓库根目录**执行，不含 `/workspace`、`/tmp`、`/home/<user>` 等本机私有路径。
> 原始指纹： [`evidence/00-env.txt`](evidence/00-env.txt)；门禁原始输出： [`evidence/`](evidence/)。

## 1. 本批实测环境指纹（2026-12-16 13:30 CST）

| 项 | 值 |
|---|---|
| OS / 内核 | Debian GNU/Linux 13 (trixie) / Linux 6.18.5 x86_64 |
| Node | v22.23.4（`package.json` engines 要求 `>=22`） |
| npm | 10.9.9 |
| Python | 3.13.5（系统 `python3`） |
| 浏览器（回归实际使用） | Google Chrome 157.0.8103.38，headless，`channel="chrome"`；真实二进制 `/opt/google/chrome/chrome`（`PATH` 上的 `google-chrome` 是启动器 shim） |
| Playwright（Python） | 1.61.0（临时 venv 内安装，见 §2） |
| Edge / msedge | **未安装**；回归脚本按 `msedge → chrome → bundled` 回退到 chrome |
| 抖音开发者工具 CLI（`douyinide` / `trae`） | **未安装** |
| 真实 AppID | **无**；`project.config.json` 为占位 `tt0000000000000000` |
| 屏幕 | 无物理屏幕（headless 容器）；云桌面 `DISPLAY=:99` 仅用于人工预览 |
| 回归视口 / DPR | `960×540`，DPR 1（`tools/regress/run.py` 的 `VIEW`） |

## 2. 前置：一个临时 venv（仓库内，相对路径）

系统 Python 走 PEP 668，不能直接 `pip install`；在 clone 里建 venv 即可，路径是相对路径，换机器不用改：

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -q playwright==1.61.0
python -m playwright install ffmpeg   # B1-3 的 verify_cold_click.py 要录屏，缺 ffmpeg 会直接报错退出
python -c "import playwright, sys; print('playwright ok', sys.version.split()[0])"
```

说明：

- **不要**执行 `python -m playwright install msedge`：Linux 上不提供 msedge，且本环境已有系统 Chrome，脚本会自动用 `channel="chrome"`。
- 若某台机器既没有 msedge 也没有系统 Chrome，才需要 `python -m playwright install chromium` 走 bundled 通道。
- `playwright install ffmpeg` 只在需要录屏的脚本（B1-3 的 `verify_cold_click.py` / `verify_click.py`）才必需；不装时 `context.new_page()` 会抛 `Executable doesn't exist at …/ffmpeg-linux`（本批实测）。
- venv 目录名 `.venv` 已在 `.gitignore`（`.env` 规则之外，`node_modules/` 同级习惯），不会进包也不会入库。

## 3. 四条门禁命令（每个分支 / 每次合并后都跑）

```bash
node tools/build-gate.mjs --skip-sim     # 语法 + 模块图；跳过需要抖音 IDE 的模拟器
node tools/check_text_values.mjs         # 文案数值 33 项
node server/package-check.mjs            # 打包裁剪与体积（等价 npm run check:pack）
node tools/release-check.mjs --skip-sim  # 上面三项 + server 测试 + 降级断言汇总
```

需要抖音 IDE 的完整形态（本环境必然 BLOCKED）：

```bash
node tools/build-gate.mjs                # 步骤 3/4 需要 IDE 已打开本项目窗口
```

## 4. 浏览器回归

```bash
# 全量（约 9–10 分钟，327 项，含 Monkey 与连续 10 局）
PYTHONUNBUFFERED=1 python tools/regress/run.py

# 只跑单一分组（更快，用于定点复核）
PYTHONUNBUFFERED=1 python tools/regress/run.py --only nogl     # B1-6 的 14 项
PYTHONUNBUFFERED=1 python tools/regress/run.py --quick         # 跳过 20 局与 monkey

# 结果落到文件（推荐，供交付证据）
PYTHONUNBUFFERED=1 python tools/regress/run.py > regress.txt 2>&1; echo "EXIT=$?" >> regress.txt
```

- 脚本自己起本地静态服务（随机端口）并加载 `preview.html`，无需另起 server。
- `PYTHONUNBUFFERED=1` 必须加：否则重定向到文件时输出按块缓冲，看起来像卡死（本批实测踩过）。

## 5. 屏幕方向与视口矩阵

| 档位 | 方向 | 用途 | 本批状态 |
|---|---|---|---|
| `960×540` | 横屏 | 回归脚本默认视口；B1-8 素材探针视口 | 可用（全部浏览器证据的来源） |
| `320×568` | 竖屏 | B1-3 冷启动点击验收 | 可用 |
| `390×844` | 竖屏 | B1-3 冷启动点击验收 | 可用 |
| `1280×720` | 横屏 | 桌面预览 | **BLOCKED**：`js/menu.js` 构造期 `gap is not defined`（main 既有，依赖 B1-1） |
| 抖音真机（Android / iOS） | 竖屏为主 | 触控、性能、断网、GPU 黑名单 | **BLOCKED**：无真机、无真实 AppID、无 IDE |

> 未经 B1-1 修复前，任何 1280×720 的菜单/启动类结论都不成立；B1-3 已主动撤回该档的「垫片通过」效力。

## 6. 环境陷阱（都是本批实测，不是推测）

1. **不要在待测 clone 内建 git worktree**：`server/package-check.mjs` 会遍历工作区，worktree 目录不在 `packOptions.ignore` 内，实测把包体从 `256 文件 / 3.16 MB` 抬到 `794 文件 / 83.18 MB` 并新增 FAIL。多个分支并测时，worktree 放 clone 的**同级目录**。
2. **`check:pack` 的基线 FAIL 与业务无关**：根 `.gitignore` 不在 `ALLOWED_ROOT_FILES` 白名单，任何干净 clone 都复现。
3. **`build-gate` 全量必然 FAIL**：本环境无 `douyinide`，脚本报「找不到项目窗口」；只有 `--skip-sim` 是可比的形态。
4. **回归总数会随分支变化**：基线 327 项；B1-6 自带 14 项新用例，按此推算合并后为 341 项（本批未实际合并验证）。不要把 327 当固定阈值。
5. **Monkey 终态依赖机器速度**：固定种子 `20261204`，但点击节奏依赖真实 rAF，快慢机可能落在不同终态（`world` / `menu` / `game` / `result`），这是 B1-3 `tools/regress/run.py:985` 断言的争议来源。
6. **浏览器二进制的坑**：本机 `PATH` 上的 `google-chrome` 是启动器 shim，不是 Chrome 本体；Playwright 的 `channel="chrome"` 走 `/opt/google/chrome/chrome` 正常，但把 `B18_CHROME=$(command -v google-chrome)` 传给 B1-8 探针会报 `Cannot open managed browser`。显式写真实二进制路径。
7. **后台服务不跨命令存活**：`python3 -m http.server … &` 起的服务在单次命令结束后会被回收；起服务与跑探针/脚本必须在同一次 shell 调用里完成。

## 7. 换机复现的最小清单

```text
Node >= 22、npm 10+、Python 3.11+、一个 Chromium 内核浏览器
（本批：Node 22.23.4 / Python 3.13.5 / Chrome 157.0.8103.38 / playwright 1.61.0）
```

换机后先跑 §3 的四条命令 + §4 的 `--only nogl`（约 1–2 分钟）确认环境自洽，再跑全量回归。
