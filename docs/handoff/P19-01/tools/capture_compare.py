#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-01 60 秒新旧对比片：旧版 main 28244a0 与当前整合版同场景左右对比。

旧版从 --old-root 起本地静态服务（ES Module 需要 http），新版直接打开可玩包的单文件 HTML（file://）。
两版同脚本、同视口（640×360）、同种子、同场景序列，逐帧合成 1280×720 成片。
用法：
  python3 capture_compare.py --old-root /tmp/baseline-main \
      --new-html /tmp/clean/ocean-playable-p19/ocean-roguelike.html \
      --out before-after-60s.mp4 --work /tmp/p19-compare --version <SHA>
"""
import argparse, base64, json, pathlib, shutil, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

CHROME = "/opt/google/chrome/chrome"
FPS = 12
# (kind, frames) — 合计 720 帧 = 60.0s
SEGMENTS = [
    ("menu", 30), ("menu-modes", 90),
    ("combat", 120), ("levelup", 96), ("contract", 96),
    ("evolve", 96), ("boss", 96), ("result", 96),
]
CAPTIONS = [
    ("01 · 主菜单与模式入口", [
        "旧版：模式面板 5 项（剧情·海图 / 同屏双人 / 无尽 / 断粮 / 残躯）",
        "现在：模式面板 7 项，新增「海王试炼」（五王连战）与「每日潮汐」（每日固定种子/契约/词缀）",
    ]),
    ("02 · 开局战斗：操作与界面", [
        "旧版：双击/按住蓄力 + 独立大招键（3 键 + 隐藏手势）",
        "现在：1 摇杆 + 2 键（冲刺 / 风暴之眼），主炮自动充能；键盘 WASD + Space + K 可玩",
    ]),
    ("03 · 升级面板：一次升级连选两张", [
        "旧版：每次升级先后弹两次面板，各选 1 张",
        "现在：同一面板连选 2 张（双选 0/2），只暂停一次；卡池扩到 15 武器 / 18 进化",
    ]),
    ("04 · 第 35 秒：潮汐契约", [
        "旧版：没有契约系统，只能继续清场",
        "现在：献祭 / 重潮 / 静海三张契约卡；接受改变整局规则，拒绝不扣任何东西",
    ]),
    ("05 · 首次进化：连环炮阵", [
        "旧版：12 条进化，进化主要是卡面与数值变化",
        "现在：18 条进化（含分支进化），首次进化完整演出且可点击跳过，新形态战斗中可辨认",
    ]),
    ("06 · Boss 入场与招式预警", [
        "旧版：单一横扫扇区预警，没有成体系的招式名与阶段",
        "现在：名称/称号入场卡、多招红色扇区/落点预警、力竭窗口、首轮后狂潮相位；精英鱼 6 种词缀",
    ]),
    ("07 · 撤离结算：成长与下一层", [
        "旧版：结算只有本局分数、最佳武器和成就",
        "现在：终局层数与下一层选择（深渊续行 / 再战 90 秒 / 海眼）、船熟练度解锁提示、构筑与进化一览",
    ]),
]

HELPER = r"""
(() => {
  const G = () => window.__game;
  const DT = 1 / 12;
  function waitPump(g) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(40); }
  function switchStyle(style, seed) {
    const g = G();
    if (g.scene !== 'menu' && g._toMenu) g._toMenu();
    g._worldStyle = style; g.seed = seed || 'p19cmp';
    g._worldReady = false; g._bake = null; g._wtJob = null;
    g._ensureWorld(); waitPump(g);
  }
  function startRun(style, seed) {
    const g = G();
    if (style) switchStyle(style, seed);
    g.menu.showCodex = false; if (g.menu.showModes) g.menu.showModes = false;
    const mi = g.menu.modes.findIndex((m) => m.id === 'solo'); if (mi >= 0) g.menu.selectedMode = mi;
    const si = g.menu.ships.findIndex((s) => s.id === 'sail'); if (si >= 0) g.menu.selectedShip = si;
    g._introSeen = new Set(['lagoon', 'strait', 'isles', 'abyss', 'vortex']);
    g.startRun();
    if (g._pendingStart) { waitPump(g); g._pendingStart = false; g._startRunNow(); }
    g._openingCard = true;
    if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
    const p = g.players[0]; p.ship.invincible = 9999;
    return p;
  }
  function nearCombat(g, p, n = 7) {
    const fs = (g.fishSchool && g.fishSchool.fishes) || [];
    for (let i = 0; i < Math.min(n, fs.length); i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      fs[i].x = p.ship.x + Math.cos(a) * (70 + (i % 3) * 26);
      fs[i].y = p.ship.y + Math.sin(a) * (58 + (i % 2) * 20);
    }
  }
  function step(g, p, n, dt = 1 / 60) { for (let i = 0; i < n; i++) { g.update(dt); if (p) p.ship.invincible = 999; } }
  function moveCircular(g, p, dt, st) {
    st.t = (st.t || 0) + dt;
    const ch = g.input && g.input.channels && g.input.channels[0];
    if (ch) { ch.active = true; ch.dx = Math.cos(st.t * 0.55); ch.dy = Math.sin(st.t * 0.55); ch.mag = 0.75; }
  }
  let ST = null;
  window.__CMP2 = {
    init(kind, totalFrames) {
      const g = G();
      ST = { kind, i: 0, total: totalFrames, t: 0, picked: false, rejected: false };
      g.running = false;
      if (kind === 'menu') {
        if (g.scene !== 'menu' && g._toMenu) g._toMenu();
        for (let i = 0; i < 30; i++) if (g.menu) g.menu.update(1 / 30);
        return { kind };
      }
      if (kind === 'menu-modes') {
        if (g.scene !== 'menu' && g._toMenu) g._toMenu();
        if (g.menu) { g.menu.showModes = true; if (g.menu._layoutModes) g.menu._layoutModes(); if (g.menu._layout) g.menu._layout(); }
        for (let i = 0; i < 30; i++) if (g.menu) g.menu.update(1 / 30);
        return { kind, rows: (g.menu._modeRows || []).length };
      }
      const p = startRun('lagoon', 'p19cmp'); step(g, p, 6);
      ST.p = p;
      if (kind === 'combat') {
        p.ship.setStage(2, { silent: true }); p.weapons.broadside = 2; if (p.cannon) p.cannon.setLevel(2);
        p.weapons.lightning = 1; if (p.lightning && p.lightning.setLevel) p.lightning.setLevel(1);
        nearCombat(g, p, 7); step(g, p, 60);
        return { kind, t: g.director.time };
      }
      if (kind === 'levelup') {
        p.ship.setStage(2, { silent: true }); p.weapons.broadside = 2; if (p.cannon) p.cannon.setLevel(2);
        p.weapons.sail = 2; p.weapons.lightning = 1; p.weapons.compass = 1;
        p.level = 5; p.pendingLevels = 2; g._pendingLevels = 2; g._openChoices(p);
        for (let i = 0; i < 8; i++) g.update(1 / 60);
        return { kind, choices: (g.levelup && g.levelup.choices || []).map((c) => c.title || c.id) };
      }
      if (kind === 'contract') {
        p.ship.setStage(2, { silent: true }); p.weapons.broadside = 2; if (p.cannon) p.cannon.setLevel(2);
        nearCombat(g, p, 6); g.director.time = 34.7;
        if (g.contracts) { g.contracts.openOffer('sacrifice'); return { kind, offered: 'sacrifice' }; }
        step(g, p, 20); return { kind, offered: null };
      }
      if (kind === 'evolve') {
        p.ship.setStage(2, { silent: true }); p.weapons.broadside = 5; if (p.cannon) p.cannon.setLevel(5);
        p.weapons.sail = 3; g.director.time = 89.5; nearCombat(g, p, 6); step(g, p, 12);
        g._evolve(p, 'broadside');
        return { kind, evolved: !!(p.cannon && p.cannon.evolved) };
      }
      if (kind === 'boss') {
        p.ship.setStage(2, { silent: true }); const c = g.mapGen.map.center;
        p.ship.x = c.x - 230; p.ship.y = c.y + 80;
        g.camera.x = p.ship.x - g.camera.viewW / 2; g.camera.y = p.ship.y - g.camera.viewH / 2;
        g.director.time = 165.2; g.boss._events = g.events; g.boss.spawn({ x: c.x, y: c.y });
        return { kind, boss: g.boss.type };
      }
      if (kind === 'result') {
        p.kills = 128; p.level = 9; p.weapons.broadside = 5; p.weapons.sail = 5;
        g.director.totalKills = 128; g.director.level = 9; g.director.time = 180;
        g._firstEvoAt = 90.2; g._levelMarks = [18.1, 38.5, 62.0, 89.8]; g._pending = null;
        if (!g.finished) g._finishRun(true);
        for (let i = 0; i < 10; i++) g.update(1 / 60);
        return { kind, scene: g.scene };
      }
      return { kind };
    },
    next(count) {
      const g = G(), p = ST.p, kind = ST.kind, out = [];
      for (let k = 0; k < count && ST.i < ST.total; k++, ST.i++) {
        if (p) p.ship.invincible = 999;
        if (kind === 'levelup') {
          if (ST.i === Math.floor(ST.total / 2) && g.levelup && g.levelup.active) {
            const lv = g.levelup; let idx = -1;
            for (let j = 0; j < lv.choices.length; j++) {
              if (lv.canSelect && !lv.canSelect(j)) continue;
              if (lv.isPicked && lv.isPicked(j)) continue;
              idx = j; break;
            }
            if (idx < 0) idx = 0;
            g._pickChoice(idx);
          }
          g.update(DT);
        } else if (kind === 'contract') {
          const off = g.contracts && g.contracts.activeOffer;
          if (off) {
            if (ST.i >= Math.floor(ST.total * 0.62)) {
              g.contracts.resolve(off.id, false, 'auto');
              g.update(DT);
            } else {
              g.update(DT);
              if (g.contracts.activeOffer) g.contracts.activeOffer.t = 0.2; // 停住 5 秒自动拒绝，展示满 62%
            }
          } else {
            if (p) moveCircular(g, p, DT, ST);
            g.update(DT);
          }
        } else if (kind === 'menu' || kind === 'menu-modes') {
          g.update(DT);
        } else {
          if (kind === 'combat' || kind === 'evolve') { if (p) moveCircular(g, p, DT, ST); }
          g.update(DT);
        }
        if (p) p.ship.invincible = 999;
        g.render();
        out.push(g.canvas.toDataURL('image/jpeg', 0.84));
      }
      return { frames: out, done: ST.i >= ST.total, i: ST.i };
    },
  };
})();
"""

def start_server(root):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                            cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}/preview.html"
    for _ in range(100):
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200: return proc, url
        except Exception: time.sleep(0.05)
    raise RuntimeError("无法启动旧版静态服务")

def capture_side(browser, url, tag, out_dir):
    ctx = browser.new_context(viewport={"width": 640, "height": 360})
    page = ctx.new_page(); page.set_default_timeout(300000)
    errs = []
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
    page.goto(url, wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.evaluate("window.__game.running=false; if(window.__game.images&&window.__game.images.ensureIcons)window.__game.images.ensureIcons()")
    page.wait_for_timeout(1800)
    page.evaluate(HELPER)
    out_dir.mkdir(parents=True, exist_ok=True)
    fi = 0
    metas = {}
    for kind, nframes in SEGMENTS:
        info = page.evaluate("(a) => window.__CMP2.init(a[0], a[1])", [kind, nframes])
        metas[kind] = info
        got = 0
        while got < nframes:
            chunk = min(24, nframes - got)
            res = page.evaluate("(n) => window.__CMP2.next(n)", chunk)
            for u in res["frames"]:
                (out_dir / f"f{fi:04d}.jpg").write_bytes(base64.b64decode(u.split(",", 1)[1]))
                fi += 1
            got += len(res["frames"])
            if res["done"] and got < nframes: break
        print(f"[{tag}] {kind}: {info} frames={nframes} errs={len(errs)}")
    ctx.close()
    return metas, errs

def compose(raw_old, raw_new, comp_dir, out_mp4, version):
    comp_dir.mkdir(parents=True, exist_ok=True)
    font_b = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
    font_r = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
    f_hdr = ImageFont.truetype(font_b, 22)
    f_title = ImageFont.truetype(font_b, 34)
    f_line = ImageFont.truetype(font_r, 21)
    f_foot = ImageFont.truetype(font_r, 15)
    total = sum(n for _, n in SEGMENTS)
    # 帧 -> caption index
    caps = []
    idx = 0
    seg_bounds = []
    for ci, (kind, n) in enumerate(SEGMENTS):
        # menu 与 menu-modes 合并进 caption 01；其余各占一个 caption
        cidx = 0 if kind in ("menu", "menu-modes") else 1 + (ci - 2)
        for _ in range(n):
            caps.append(cidx)
    for i in range(total):
        bg = Image.new("RGB", (1280, 720), (7, 15, 22))
        d = ImageDraw.Draw(bg)
        im_o = Image.open(raw_old / f"f{i:04d}.jpg").convert("RGB")
        im_n = Image.open(raw_new / f"f{i:04d}.jpg").convert("RGB")
        bg.paste(im_o, (0, 70)); bg.paste(im_n, (640, 70))
        d.line([(640, 60), (640, 440)], fill=(40, 70, 78), width=2)
        d.line([(0, 68), (1280, 68)], fill=(40, 70, 78), width=1)
        d.line([(0, 434), (1280, 434)], fill=(40, 70, 78), width=1)
        d.text((18, 20), "旧版 · main @ 28244a0", font=f_hdr, fill=(232, 172, 116))
        d.text((658, 20), "新版 · p18/integration4（P19-01 可玩包）", font=f_hdr, fill=(126, 216, 200))
        title, lines = CAPTIONS[caps[i]]
        d.text((40, 456), title, font=f_title, fill=(238, 246, 242))
        d.text((40, 514), lines[0], font=f_line, fill=(176, 196, 194))
        d.text((40, 556), lines[1], font=f_line, fill=(214, 232, 226))
        d.text((40, 682), f"P19-01 · 视频与可玩包来自同一构建 · SHA {version} · 左=旧版 main / 右=当前整合版 · 同场景同种子", font=f_foot, fill=(110, 140, 138))
        bg.save(comp_dir / f"f{i:04d}.jpg", quality=90)
        if i % 120 == 0: print(f"compose {i}/{total}")
    subprocess.run(["ffmpeg", "-y", "-framerate", str(FPS), "-i", str(comp_dir / "f%04d.jpg"),
                    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
                    "-movflags", "+faststart", str(out_mp4)], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print("wrote", out_mp4)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--old-root", required=True)
    ap.add_argument("--new-html", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--work", required=True)
    ap.add_argument("--version", default="local")
    ap.add_argument("--skip-capture", action="store_true")
    ap.add_argument("--skip-encode", action="store_true")
    ap.add_argument("--probe", action="store_true")
    args = ap.parse_args()
    work = pathlib.Path(args.work); work.mkdir(parents=True, exist_ok=True)
    if args.probe:
        SEGMENTS[:] = [(k, 3) for k, _ in SEGMENTS]
        args.skip_encode = True
    raw_old, raw_new, comp = work / "raw-old", work / "raw-new", work / "comp"
    if not args.skip_capture:
        for d in (raw_old, raw_new):
            if d.exists(): shutil.rmtree(d)
            d.mkdir(parents=True)
        srv, url_old = start_server(pathlib.Path(args.old_root))
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=CHROME, headless=True)
                meta_old, errs_old = capture_side(browser, url_old + "?seed=p19cmp&tlm=off", "old", raw_old)
                meta_new, errs_new = capture_side(browser, pathlib.Path(args.new_html).resolve().as_uri() + "?seed=p19cmp&tlm=off", "new", raw_new)
                browser.close()
        finally:
            srv.terminate()
            try: srv.wait(timeout=3)
            except Exception: srv.kill()
        (work / "compare-capture.json").write_text(json.dumps({
            "fps": FPS, "segments": SEGMENTS, "old": meta_old, "new": meta_new,
            "errsOld": errs_old[:10], "errsNew": errs_new[:10],
            "totalFrames": sum(n for _, n in SEGMENTS),
        }, ensure_ascii=False, indent=2), encoding="utf-8")
    if not args.skip_encode:
        compose(raw_old, raw_new, comp, pathlib.Path(args.out), args.version[:7])

if __name__ == "__main__":
    main()
