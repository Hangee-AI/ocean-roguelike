# 怒潮孤帆 · 桌面可玩包（P19-01）

- 版本：p18/integration4 @ ac07c7d2f2a7b719003993ae236c2775ada328fc
- 一局 3 分钟：活到 3:00 撤离；击败 Boss 可得额外奖励。
- **不需要安装 Node / Python / 任何运行库**，解压后双击即可玩。

## 三步开始

1. **解压** 整个压缩包到任意文件夹（请先解压，不要只双击 zip 里的文件）。
2. **启动**：
   - Windows：双击 `start-windows.bat`
   - macOS：双击 `start-macos.command`
   - Linux：双击 `start-linux.sh`
   - 也可以直接双击 `ocean-roguelike.html`，用 Chrome / Edge / Safari 打开。
3. 浏览器打开主菜单后，点击 **「起锚出海」** 即可进入游戏；一局约 3 分钟。

## 常见问题

- **Windows 提示“已保护你的电脑”**：点「更多信息 → 仍要运行」。脚本只做一件事：用默认浏览器打开同目录的 `ocean-roguelike.html`。
- **macOS 首次双击 `.command` 提示未验证**：右键该文件 → 打开；若提示没有执行权限，在终端执行 `chmod +x start-macos.command`。
- **画面卡顿**：游戏内右上角「设置」→ 视觉显示可切换画质（自动/高/中/低），并可开启「降低震动」「降低特效」。
- **存档**：进度保存在浏览器本地（localStorage）；清理浏览器站点数据会重置本地进度。
- 本包为离线单文件，不含联机服务；「联机」入口在无服务器时保持灰显，不影响单人与同屏双人。
