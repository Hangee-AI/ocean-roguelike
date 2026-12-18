#!/usr/bin/env node
// P19-01 可玩包构建：把 preview.html + game.js 模块图 + assets 打成单文件离线 HTML，
// 再生成 Windows / macOS / Linux 启动脚本与 README，并打 zip。
// 用户无需安装 Node / Python：HTML 直接双击用浏览器打开即可。
// 用法：
//   ESBUILD=/path/to/esbuild node docs/handoff/P19-01/tools/build-playable.mjs --out-dir /tmp/pkg --version <SHA>
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, statSync, copyFileSync, chmodSync, rmSync, existsSync } from 'node:fs';
import { dirname, join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../');
const argv = process.argv.slice(2);
const opt = (n, d = '') => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const outDir = resolve(opt('--out-dir', join(ROOT, 'dist/p19-01')));
const version = opt('--version', '');
const label = opt('--label', 'P19-INT3 v2');
const builtFrom = opt('--from', 'p19/integration');
const pkgName = opt('--pkg-name', 'ocean-playable-p19');
const zipName = opt('--zip-name', `${pkgName}.zip`);
const mgZipName = opt('--minigame-zip', 'ocean-roguelike-p19-minigame.zip');
const esbuild = process.env.ESBUILD || opt('--esbuild', 'esbuild');

function run(cmd, args, cwd = ROOT) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
  return r.stdout;
}

// 1) 抽取 preview.html 的模块脚本并打包成 IIFE
const html = readFileSync(join(ROOT, 'preview.html'), 'utf8');
const m = html.match(/<script type="module">\n([\s\S]*)\n<\/script>\s*<\/body>/);
if (!m) throw new Error('preview.html 中未找到模块脚本');
let head = html.slice(0, m.index);
// P20-INT5：@font-face 字体同样内联为 data URL，离线 file:// 单文件不再依赖相对路径
head = head.replace(/url\((['"]?)\.?\/?(assets\/fonts\/[^)'"]+)\1\)/g, (all, q, rel) => {
  const p = join(ROOT, rel);
  if (!existsSync(p)) return all;
  return `url('data:font/woff2;base64,${readFileSync(p).toString('base64')}')`;
});
let body = m[1];
const importLine = "import { game } from './game.js';";
if (!body.includes(importLine)) throw new Error('preview.html 模块入口缺少 game.js import');
body = body.replace(importLine, `import { game } from ${JSON.stringify(join(ROOT, 'game.js'))};`);

const tmp = mkdtempSync(join(tmpdir(), 'p19-01-build-'));
try {
  writeFileSync(join(tmp, 'entry.js'), body);
  run(esbuild, ['entry.js', '--bundle', '--format=iife', '--target=es2020', '--minify', '--outfile=bundle.js'], tmp);
  let bundle = readFileSync(join(tmp, 'bundle.js'), 'utf8');

  // 2) 把 assets/** 全部内联为 data URL（含 preview 里的 fx_hit 引用）
  const mime = (p) => (/\.jpe?g$/i.test(p) ? 'image/jpeg' : /\.png$/i.test(p) ? 'image/png' : 'application/octet-stream');
  // P20-INT5：manifest 内的图集路径先替换成 data URL，再把 manifest 作为 data URL 内联，
  // 否则离线 file:// 下 P20Atlas 取不到 assets/p20/atlas/*.png（会退回矢量，卡框/字体换装丢失）。
  const manifestP = join(ROOT, 'assets/p20/manifest.json');
  if (existsSync(manifestP)) {
    const man = JSON.parse(readFileSync(manifestP, 'utf8'));
    for (const info of Object.values(man.atlases || {})) {
      if (!info || !info.file) continue;
      const ap = join(ROOT, info.file);
      if (existsSync(ap)) info.file = `data:image/png;base64,${readFileSync(ap).toString('base64')}`;
    }
    const manData = `data:application/json;base64,${Buffer.from(JSON.stringify(man), 'utf8').toString('base64')}`;
    bundle = bundle.replace(/(['"])assets\/p20\/manifest\.json\1/g, `${JSON.stringify(manData)}`);
  }
  const missing = [];
  bundle = bundle.replace(/(['"])(assets\/[A-Za-z0-9_/.\-]+)\1/g, (all, q, rel) => {
    const p = join(ROOT, rel);
    if (!existsSync(p) || !statSync(p).isFile()) { if (!existsSync(p)) missing.push(rel); return all; }
    return `${q}data:${mime(rel)};base64,${readFileSync(p).toString('base64')}${q}`;
  });
  if (missing.length) throw new Error(`bundle 引用了不存在的素材：${missing.join(', ')}`);
  bundle = bundle.replace(/<\/script/g, '<\\/script');

  const comment = `<!-- 怒潮孤帆 ${label} 桌面可玩包 · 版本 ${builtFrom}${version ? ` @ ${version}` : ''} -->\n`;
  const outHtml = `${comment}${head}<script>\n${bundle}\n</script>\n</body>\n</html>\n`;

  // 3) 组装可玩包目录
  const pkgDir = join(outDir, pkgName);
  if (existsSync(pkgDir)) rmSync(pkgDir, { recursive: true, force: true });
  mkdirSync(pkgDir, { recursive: true });
  writeFileSync(join(pkgDir, 'ocean-roguelike.html'), outHtml, 'utf8');
  writeFileSync(join(pkgDir, 'start-windows.bat'), '@echo off\r\nstart "" "%~dp0ocean-roguelike.html"\r\n', 'utf8');
  writeFileSync(join(pkgDir, 'start-macos.command'), '#!/bin/bash\nDIR="$(cd "$(dirname "$0")" && pwd)"\nopen "$DIR/ocean-roguelike.html"\n', 'utf8');
  writeFileSync(join(pkgDir, 'start-linux.sh'), '#!/bin/sh\nDIR="$(cd "$(dirname "$0")" && pwd)"\nif command -v xdg-open >/dev/null 2>&1; then xdg-open "$DIR/ocean-roguelike.html"; else echo "请用浏览器打开 $DIR/ocean-roguelike.html"; fi\n', 'utf8');
  chmodSync(join(pkgDir, 'start-macos.command'), 0o755);
  chmodSync(join(pkgDir, 'start-linux.sh'), 0o755);

  const readme = `# 怒潮孤帆 · 桌面可玩包（${label}）

- 版本：${builtFrom}${version ? ` @ ${version}` : ''}
- 一局 3 分钟：活到 3:00 撤离；击败 Boss 可得额外奖励。
- **不需要安装 Node / Python / 任何运行库**，解压后双击即可玩。

## 三步开始

1. **解压** 整个压缩包到任意文件夹（请先解压，不要只双击 zip 里的文件）。
2. **启动**：
   - Windows：双击 \`start-windows.bat\`
   - macOS：双击 \`start-macos.command\`
   - Linux：双击 \`start-linux.sh\`
   - 也可以直接双击 \`ocean-roguelike.html\`，用 Chrome / Edge / Safari 打开。
3. 浏览器打开主菜单后，点击 **「起锚出海」** 即可进入游戏；一局约 3 分钟。

## 常见问题

- **Windows 提示“已保护你的电脑”**：点「更多信息 → 仍要运行」。脚本只做一件事：用默认浏览器打开同目录的 \`ocean-roguelike.html\`。
- **macOS 首次双击 \`.command\` 提示未验证**：右键该文件 → 打开；若提示没有执行权限，在终端执行 \`chmod +x start-macos.command\`。
- **画面卡顿**：游戏内右上角「设置」→ 视觉显示可切换画质（自动/高/中/低），并可开启「降低震动」「降低特效」。
- **存档**：进度保存在浏览器本地（localStorage）；清理浏览器站点数据会重置本地进度。
- 本包为离线单文件，不含联机服务；「联机」入口在无服务器时保持灰显，不影响单人与同屏双人。
`;
  writeFileSync(join(pkgDir, 'README.md'), readme, 'utf8');
  const notes = join(ROOT, 'docs/handoff/P19-01/玩家可见更新.md');
  if (existsSync(notes)) copyFileSync(notes, join(pkgDir, '玩家可见更新.md'));

  // 4) 打 zip（保留 unix 可执行位）
  mkdirSync(outDir, { recursive: true });
  const zipPath = join(outDir, zipName);
  if (existsSync(zipPath)) rmSync(zipPath);
  run('zip', ['-r', '-X', '-q', zipPath, pkgName], outDir);

  // 5) 小游戏导入包（按 packOptions.ignore 实算，供抖音开发者工具导入）
  const stage = join(tmp, 'stage');
  run(process.execPath, ['tools/pack-audit.mjs', '--stage', stage, '--quiet']);
  const mgZip = join(outDir, mgZipName);
  if (existsSync(mgZip)) rmSync(mgZip);
  run('zip', ['-r', '-X', '-q', mgZip, '.'], stage);

  const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
  const manifest = {
    version,
    packageVersion: label,
    builtFrom,
    htmlBytes: Buffer.byteLength(outHtml),
    htmlSha256: sha256(join(pkgDir, 'ocean-roguelike.html')),
    zip: { file: zipPath, bytes: statSync(zipPath).size, sha256: sha256(zipPath) },
    minigameZip: { file: mgZip, bytes: statSync(mgZip).size, sha256: sha256(mgZip) },
    files: readdirSync(pkgDir).sort(),
  };
  writeFileSync(join(outDir, 'playable-manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify(manifest, null, 2));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
