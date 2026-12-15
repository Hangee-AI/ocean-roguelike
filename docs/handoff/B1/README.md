# B1 交付索引

> 本索引只登记 B1 批次的交付物与证据包，不改动各审计报告的结论。

## B1-4 · P17 全量审计（2026-12-15）

- 报告：[`../../audit/P17-audit-20261215.md`](../../audit/P17-audit-20261215.md)（`28244a0`，P0×2 / P1×5 / P2×5）
- 证据包：[`B1-4/evidence/p17-20261215.zip`](B1-4/evidence/p17-20261215.zip)
- 源目录：`.shots/p17-20261215/`（按 `.gitignore` 约定不入库；打包后以 zip 形式随本分支交付）

| 项 | 值 |
|---|---|
| 文件数 | **107**（根目录证据输出 88：PNG 83 + JSON 4 + TXT 1；`harness/` 复现脚本 19） |
| 压缩包大小 | **62,892,474 字节**（60.0 MiB；`du -h` 约 60M；未压缩 62,967,238 字节） |
| SHA-256 | `122becdc2e6e196c8d69b790ebbc66a116a27c87fdadcc08b7e265875827d2d8` |
| 顶层目录 | `p17-20261215/`（解压后直接得到该目录） |
| 完整性 | `unzip -t` 全部 OK（109 entries = 107 文件 + 2 目录） |

### 生成方式

在仓库根目录、已存在 `.shots/p17-20261215/` 的工作区执行（**只读打包，未重跑审计、未改报告**）：

```bash
mkdir -p docs/handoff/B1/B1-4/evidence
rm -f docs/handoff/B1/B1-4/evidence/p17-20261215.zip
cd .shots
zip -r -9 -X ../docs/handoff/B1/B1-4/evidence/p17-20261215.zip p17-20261215
cd ..
sha256sum docs/handoff/B1/B1-4/evidence/p17-20261215.zip
unzip -t docs/handoff/B1/B1-4/evidence/p17-20261215.zip
```

说明：

- 打包时 `.shots/p17-20261215/` 共 107 个普通文件（`find .shots/p17-20261215 -type f | wc -l` = 107）；报告开头的「88 个文件」指根目录证据输出，不含本轮一并归档的 `harness/` 19 个复现脚本，报告结论与该计数均未改动。
- `harness/` 是审计当时使用的最小 CDP 驱动与场景脚本（Node 22 + 本机 Chrome），默认连接 `http://127.0.0.1:18990/preview.html`；复跑前需自行在仓库根启动静态服务，并按本机路径调整脚本中的 `OUT` 常量。脚本仅作复现留档，不属于运行时代码。
- 仓库 `.gitignore:42` 有 `*.zip` 规则，证据包需 `git add -f` 强制入库；仅此一个 zip 例外，不改变 `.shots/` 不入库的约定。
