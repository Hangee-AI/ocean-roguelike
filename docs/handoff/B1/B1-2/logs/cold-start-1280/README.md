# 1280×720 冷启动：BLOCKED / SKIPPED（B1-1）

未修改 `js/menu.js`，未注入测试垫片。2026-12-16 在本分支实测：

- 页面 `pageerror`: `gap is not defined`；
- `window.__game` 不存在，菜单未建立；
- 因此 1280×720 的“3 秒内可操作”及 0–30 秒项目按任务要求跳过，不以 960×540 结果替代。

同目录 `result.json` 为原始状态，`black-screen.png` 为截图。该问题属于 B1-1 的已知 `gap/ch` 崩溃。
