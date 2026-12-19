# P21-16 收尾证据目录（16pack）

> 路径：`docs/review/p21/16pack/`
> 对应交付：`P21-playtest-kit/`、`P21-playtest-kit.zip`、`docs/review/p21/compare/`、`docs/handoff/REPORT_P21-16-PACK.md`
> 状态：材料已装包，**尚未开测**；无任何真人数据。

## 文件索引

| 文件 | 内容 |
|---|---|
| `pack-verify.json` | 内层可玩包/外层 kit zip 的字节数、sha256、文件清单、解压测试、离线 HTML 打点结果 |
| `kit-sha256.txt` | `P21-playtest-kit/` 内所有文件 sha256 |
| `compare-check.json` | 对比册 HTML/PNG 尺寸、sha256、7 组/21 图 data-URI 离线检查 |
| `offline_menu_check.png` | 最终可玩包解压后 `file://` 打开主菜单的实测截图 |
| `shots/old/` | P19/P20 旧版历史图（从仓库历史复制，不重画） |
| `shots/old-sources.json` | 旧版图来源路径与年代说明 |
| `shots/p21_before/` | P21 前（tag `p20-rc2` @ `5747608`）同机位 1280×720 截图 + `capture-meta.json` |
| `shots/p21_after/` | P21 后（`deliver/P21-INT1` @ `0a5ed24`）同机位 1280×720 截图 + `capture-meta.json` |
| `tools/capture_compare.py` | P21 前/后 7 组截图采集脚本（只读运行时） |
| `tools/build_compare_html.py` | 生成离线对比册 HTML + PNG |
| `tools/verify_pack.py` | kit/zip/离线 HTML 验收脚本 |
