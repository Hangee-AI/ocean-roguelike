#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-10 三视口 UI 快照回归（6 屏 × 3 视口 = 18 张）。

覆盖屏幕：主菜单 menu / 升级三选 levelup / 战斗 HUD hud / 结算 result / 船坞 shipyard / 海图 worldmap
覆盖视口：1280x720 / 960x540 / 390x844（与 P20-01 报告同口径）
对比：与 tools/ui_snapshots/baseline/ 同名 PNG 做像素差（changed_ratio / mean_abs），超阈值即失败。
故意回退验证：
  --self-test         菜单 960x540 正常必须过，注入标题右移 48px 必须被判定失败（脚本返回 0 = 自测通过）
  --inject-regression 同注入但按回归流程返回 1（用于证明“故意回退能触发失败”）

用法：
  python3 tools/ui_snapshots/run.py                  # 与基线对比（npm run test:snapshots）
  python3 tools/ui_snapshots/run.py --update         # 重写基线（仅在确认 UI 改动后）
  python3 tools/ui_snapshots/run.py --self-test      # 故意回退自检
  python3 tools/ui_snapshots/run.py --report out.json
运行前：pip install playwright pillow && python -m playwright install chrome
"""
from __future__ import annotations

import argparse
import json
import pathlib
import socket
import subprocess
import sys
import time
import urllib.request
from typing import Any

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
BASELINE = ROOT / "tools" / "ui_snapshots" / "baseline"
VIEWPORTS = [
    ("1280x720", {"width": 1280, "height": 720}),
    ("960x540", {"width": 960, "height": 540}),
    ("390x844", {"width": 390, "height": 844}),
]
SCREENS = ["menu", "levelup", "hud", "result", "shipyard", "worldmap"]
# 像素差阈值：同一构建/同机应稳定为 0；留极小容差给抗锯齿
MAX_CHANGED_RATIO = 0.0015   # >16/255 差异像素占比
MAX_MEAN_ABS = 0.8           # 平均通道差

COMMON_PREP = r"""
async () => {
  const g = window.__game;
  g.running = false;
  // 等待字体与图片就绪（快照确定性）
  try { await document.fonts.ready; } catch (e) {}
  try {
    await Promise.all([
      document.fonts.load('700 24px "Night WenKai"'),
      document.fonts.load('13px "Night MiSans"'),
    ]);
  } catch (e) {}
  try { g.images.ensureIcons && g.images.ensureIcons(); } catch (e) {}
  try { g.images.ensureExtra && g.images.ensureExtra(); } catch (e) {}
  // P20-INT5：图集（卡框按稀有度 / HUD 延后预热）在快照前显式加载完成，保证跨机确定性
  try {
    if (g.images.ensureP20) {
      const atlas = await g.images.ensureP20();
      if (atlas) await atlas.preload();
    }
  } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 6000) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    const pending = imgs.filter((im) => im && !im.__ready);
    if (!pending.length) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  g.sound.update = () => {};
  g.sound.play = () => {};
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.menu) { g.menu.time = 4; g.menu.bg._artAt = 0; g.menu.pressed = null; g.menu._unlockToast = null; }
  return { images: Object.keys(g.images._imgs || {}).length };
}
"""

PRNG_JS = r"""
window.__seedRandom = function (seed) {
  let a = seed >>> 0;
  Math.random = function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
"""

START_RUN = r"""
() => {
  window.__seedRandom(0xA11CE);
  const g = window.__game;
  if (g.scene === 'world') g._toMenu();
  g.menu._closeModals && g.menu._closeModals();
  g.menu.showCodex = false;
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  g.menu.selectedMode = mi >= 0 ? mi : 0;
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false;
    g._startRunNow();
  }
  g.running = false;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.sound.update = () => {}; g.sound.play = () => {};
  window.__seedRandom(0xA11CE);
  if (g._initGulls) g._initGulls();
  return { scene: g.scene, ready: g._worldReady };
}
"""

SET_LOADOUT = r"""
() => {
  window.__seedRandom(0xB0A7);
  const g = window.__game, p = g.players[0];
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  Object.assign(p.weapons, {
    broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, net: 1,
    frost: 2, tide: 1, charge: 2, ram: 1,
  });
  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
  for (const k of ['lightning', 'lantern', 'frost', 'charge']) {
    if (p[k] && p[k].setLevel) p[k].setLevel(2);
  }
  p.pendingLevels = 0; g._pendingLevels = 0;
  g._openingCard = true;
  g.director.time = 12;
  for (let i = 0; i < 90; i++) g.update(1 / 30);
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.sea.time = 2.5;
  if (g.sea._refreshWind) g.sea._refreshWind(2.5);
  if (g.seaLife) g.seaLife.time = 1.25;
  if (g.vfx) g.vfx.clear();
  if (g.fx) g.fx.clear();
  if (g.hud) { g.hud.intro = null; g.hud.hideBanner = true; g.hud._cine = null; g.hud.time = 0; }
  p.ship.invincible = 9999;
  return { t: g.director.time, hp: p.ship.hp };
}
"""


def start_server(root: pathlib.Path):
    last = None
    for _ in range(30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        proc = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
            cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        base = f"http://127.0.0.1:{port}"
        for _ in range(120):
            if proc.poll() is not None:
                last = f"server exit {proc.returncode}"
                break
            try:
                with urllib.request.urlopen(f"{base}/preview.html", timeout=0.5) as r:
                    if r.status == 200:
                        return proc, base
            except Exception as e:
                last = e
            time.sleep(0.05)
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except Exception:
            proc.kill()
    raise RuntimeError(f"无法启动静态服务: {last}")


def launch(pw):
    import os
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader"]
    for exe in (os.environ.get("P24_CHROMIUM"), "/usr/local/bin/chromium"):
        if exe and os.path.exists(exe):
            try:
                return pw.chromium.launch(executable_path=exe, headless=True, args=args)
            except Exception:
                pass
    try:
        return pw.chromium.launch(channel="chrome", headless=True, args=args)
    except Exception:
        return pw.chromium.launch(headless=True, args=args)


def setup_screen(page, screen: str):
    page.evaluate(COMMON_PREP)
    if screen == "menu":
        page.evaluate("""() => {
          const g = window.__game;
          if (g.scene !== 'menu') g._toMenu();
          g.menu._closeModals && g.menu._closeModals();
          g.menu.showShipyard = false; g.menu.showCodex = false;
          g.menu.time = 4; g.menu.bg._artAt = 0;
          if (window.__P26) window.__P26.home();
          g.render(); g.render();
        }""")
    elif screen == "shipyard":
        page.evaluate("""() => {
          const g = window.__game;
          if (g.scene !== 'menu') g._toMenu();
          g.menu._closeModals && g.menu._closeModals('showShipyard');
          g.menu.showShipyard = false; g.menu.showCodex = false;
          g.menu.time = 4; g.menu.bg._artAt = 0;
          if (window.__P26) window.__P26.go('dock');
          g.render(); g.render();
        }""")
    elif screen == "codex":
        page.evaluate("""() => {
          const g = window.__game;
          if (g.scene !== 'menu') g._toMenu();
          g.menu._closeModals && g.menu._closeModals('showCodex');
          g.menu.showShipyard = false; g.menu.showMore = false;
          g.menu.time = 4; g.menu.bg._artAt = 0;
          if (window.__P26) window.__P26.go('codex');
          g.render(); g.render();
        }""")
    elif screen == "worldmap":
        page.evaluate("""() => {
          const g = window.__game;
          if (g.scene !== 'menu') g._toMenu();
          g.menu._closeModals && g.menu._closeModals();
          g.menu.showShipyard = false; g.menu.showCodex = false;
          g.menu.time = 4; g.menu.bg._artAt = 0;
          if (window.__P26) window.__P26.go('chart');
          g.render(); g.render();
        }""")
    elif screen == "hud":
        page.evaluate(START_RUN)
        page.evaluate(SET_LOADOUT)
        page.evaluate("""() => {
          const g = window.__game, p = g.players[0];
          p.items = ['recon'];
          p.buffs.recon = 6; p.buffs.sonar = 10;
          if (g.hud) { g.hud.intro = null; g.hud.hideBanner = true; g.hud._cine = null; g.hud.floaters.length = 0; }
          g.director.time = 12;
          g.render(); g.render();
        }""")
    elif screen == "levelup":
        page.evaluate(START_RUN)
        page.evaluate(SET_LOADOUT)
        page.evaluate("""() => {
          const g = window.__game, p = g.players[0];
          if (g.levelup && g.levelup.active) g.levelup.close();
          p.level = 12;
          p.pendingLevels = 1; g._pendingLevels = 1;
          g.director.time = 50;
          // 固定三选卡（不依赖随机抽样），保证跨机/跨次一致
          const choices = [
            { kind: 'lightning', id: 'lightning', title: '引雷桅杆', desc: '连锁落雷 · 命中湿身传导', level: 'Lv2 → Lv3', rarity: 'numeric' },
            { kind: 'frost', id: 'frost', title: '寒潮领域', desc: '贴身减速 · 冻结易伤', level: 'Lv2 → Lv3', rarity: 'numeric' },
            { kind: 'evolve', id: 'evolveBroadside', title: '连环炮阵', desc: '舷炮 + 风帆进化 · 每舷五连发', level: '进化', evolve: true, icon: 'evo_broadside', rarity: 'evolve' },
          ];
          g.levelup.open(choices, null, { left: 0, cost: 0, max: 0 }, p.weapons, null, {
            picks: 1, evolved: g._evolvedMap ? g._evolvedMap(p) : {}, kind: 'level',
          });
          g.levelup.gate = 0; g.levelup.time = 2;
          if (window.__P26) g._p26Pick = true;
          g.render(); g.render();
        }""")
    elif screen == "result":
        page.evaluate(START_RUN)
        page.evaluate(SET_LOADOUT)
        page.evaluate("""() => {
          const g = window.__game, p = g.players[0];
          if (g.levelup && g.levelup.active) g.levelup.close();
          p.level = 12;
          g.director.time = 118;
          g.director.totalKills = 186;
          p.pendingLevels = 0; g._pendingLevels = 0;
          if (!g.finished) g._finishRun(true);
          g.running = false;
          if (g.result) {
            g.result.time = 5;
            g.result.gradeK = 1;
            if (g.result.stats) g.result.shownScore = g.result.stats.score;
            g.result.notice = ''; g.result._noticeT = 0;
          }
          g.render(); g.render();
        }""")
    else:
        raise ValueError(f"unknown screen {screen}")
    page.wait_for_timeout(60)
    err = page.evaluate("""() => (document.getElementById('__err') || {}).textContent || ''""")
    if err:
        raise RuntimeError(f"{screen} 页面报错：{err[:500]}")


def capture(page, out_path: pathlib.Path):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(out_path), full_page=False)


def compare_images(a_path: pathlib.Path, b_path: pathlib.Path) -> dict[str, Any]:
    a = Image.open(a_path).convert("RGB")
    b = Image.open(b_path).convert("RGB")
    if a.size != b.size:
        return {"ok": False, "reason": f"size {a.size} != {b.size}", "changed_ratio": 1.0, "mean_abs": 255.0,
                "changed_pixels": a.size[0] * a.size[1], "total_pixels": a.size[0] * a.size[1]}
    diff = ImageChops.difference(a, b)
    # 逐通道最大差 > 16 视为变化像素
    gray = diff.convert("L")
    hist = gray.histogram()
    total = a.size[0] * a.size[1]
    changed = sum(hist[17:])
    # 平均通道差（精确）
    stat = diff.resize((1, 1), Image.Resampling.BOX).getpixel((0, 0))
    # 用统计通道均值近似（足够判定）
    raw = diff.tobytes()
    mean_abs = sum(raw) / max(1, len(raw))
    ratio = changed / max(1, total)
    ok = ratio <= MAX_CHANGED_RATIO and mean_abs <= MAX_MEAN_ABS
    return {
        "ok": ok, "changed_pixels": changed, "total_pixels": total,
        "changed_ratio": round(ratio, 6), "mean_abs": round(mean_abs, 4),
        "thresholds": {"changed_ratio": MAX_CHANGED_RATIO, "mean_abs": MAX_MEAN_ABS},
    }


def collect_case(browser, base, screen, vp_name, vp, out_path, inject=None):
    ctx = browser.new_context(viewport=vp, device_scale_factor=1, has_touch=True)
    page = ctx.new_page()
    page.set_default_timeout(120000)
    errs = []
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
    page.add_init_script(PRNG_JS)
    page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.wait_for_function("window.__P26 && window.__P26.ui", timeout=20000)
    page.add_style_tag(content="#hud,#__err{display:none!important}")
    setup_screen(page, screen)
    if inject:
        page.evaluate("""(kind) => {
          const g = window.__game;
          if (kind === 'title-shift') {
            if (g.scene !== 'menu') { g._toMenu(); g.menu._closeModals && g.menu._closeModals(); g.menu.showShipyard = false; }
            if (window.__P26) window.__P26.home();
            g.menu.time = 4; g.menu.bg._artAt = 0;
            if (window.__P26) window.__P26.ui.titleShiftX = 48;
            else if (g.menu._titlePos) g.menu._titlePos.x += 48;
            g.render();
          } else if (kind === 'hud-banner') {
            const ctx = g.ctx;
            ctx.save(); ctx.fillStyle = '#ff00ff'; ctx.fillRect(12, 12, 160, 36); ctx.restore();
          }
        }""", inject)
        page.wait_for_timeout(60)
    capture(page, out_path)
    state = page.evaluate("""() => {
      const g = window.__game;
      return { scene: g.scene, err: (document.getElementById('__err') || {}).textContent || '',
               fonts: { serif: document.fonts.check('700 24px "Night WenKai"'), sans: document.fonts.check('13px "Night MiSans"'), num: document.fonts.check('600 20px "Night Cinzel"') } };
    }""")
    ctx.close()
    return {"errs": errs, "state": state}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(ROOT))
    ap.add_argument("--baseline", default=str(BASELINE))
    ap.add_argument("--update", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--inject-regression", action="store_true")
    ap.add_argument("--only", default="")
    ap.add_argument("--viewport", default="")
    ap.add_argument("--report", default="")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    baseline = pathlib.Path(args.baseline).resolve()
    tmp_dir = pathlib.Path("/tmp") / f"p20_10_snap_{int(time.time() * 1000)}"
    tmp_dir.mkdir(parents=True, exist_ok=True)

    proc, base = start_server(root)
    failures = []
    results = []
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            if args.self_test or args.inject_regression:
                screen, vp_name, vp = "menu", "960x540", {"width": 960, "height": 540}
                normal = tmp_dir / "selftest_normal.png"
                bad = tmp_dir / "selftest_bad.png"
                info = collect_case(browser, base, screen, vp_name, vp, normal)
                if info["errs"] or info["state"]["err"]:
                    print("[FAIL] self-test 页面错误", info["errs"][:2], info["state"]["err"][:200])
                    return 2
                base_file = baseline / f"{screen}_{vp_name}.png"
                cmp_normal = compare_images(base_file, normal)
                collect_case(browser, base, screen, vp_name, vp, bad, inject="title-shift")
                cmp_bad = compare_images(base_file, bad)
                detected = not cmp_bad["ok"]
                print(f"[self-test] 正常对比：{'PASS' if cmp_normal['ok'] else 'FAIL'} "
                      f"(changed={cmp_normal['changed_ratio']:.4%}, mean={cmp_normal['mean_abs']:.3f})")
                print(f"[self-test] 注入标题右移 48px：{'已触发失败' if detected else '未触发'} "
                      f"(changed={cmp_bad['changed_ratio']:.4%}, mean={cmp_bad['mean_abs']:.3f})")
                if args.inject_regression:
                    # 模拟真实回归：返回 1 表示“快照回归抓到了”
                    return 1 if detected else 0
                ok = cmp_normal["ok"] and detected
                print("SNAPSHOT SELF-TEST:", "PASS" if ok else "FAIL")
                return 0 if ok else 1

            screens = [args.only] if args.only else SCREENS
            vps = [(n, v) for n, v in VIEWPORTS if not args.viewport or n == args.viewport]
            for screen in screens:
                for vp_name, vp in vps:
                    out_path = (baseline if args.update else tmp_dir) / f"{screen}_{vp_name}.png"
                    info = collect_case(browser, base, screen, vp_name, vp, out_path)
                    if info["errs"] or info["state"]["err"]:
                        failures.append(f"{screen}_{vp_name}: 页面错误 {info['errs'][:2]} {info['state']['err'][:200]}")
                        print(f"  FAIL {screen}_{vp_name} 页面错误")
                        continue
                    if args.update:
                        print(f"  UPDATE {screen}_{vp_name} ({out_path.stat().st_size // 1024}KB)")
                        results.append({"case": f"{screen}_{vp_name}", "saved": str(out_path), "state": info["state"]})
                        continue
                    base_file = baseline / f"{screen}_{vp_name}.png"
                    if not base_file.exists():
                        failures.append(f"{screen}_{vp_name}: 缺少基线 {base_file}")
                        print(f"  FAIL {screen}_{vp_name} 缺少基线")
                        continue
                    cmp = compare_images(base_file, out_path)
                    if not cmp["ok"]:
                        failures.append(f"{screen}_{vp_name}: changed={cmp['changed_ratio']:.4%} mean={cmp['mean_abs']}")
                    print(f"  {'PASS' if cmp['ok'] else 'FAIL'} {screen}_{vp_name}: "
                          f"changed={cmp['changed_ratio']:.4%} mean={cmp['mean_abs']:.3f} "
                          f"fonts={info['state']['fonts']}")
                    results.append({"case": f"{screen}_{vp_name}", "ok": cmp["ok"], "diff": cmp, "state": info["state"]})
            browser.close()
    finally:
        try:
            proc.terminate()
            proc.wait(timeout=3)
        except Exception:
            proc.kill()

    if args.report:
        pathlib.Path(args.report).parent.mkdir(parents=True, exist_ok=True)
        pathlib.Path(args.report).write_text(json.dumps({
            "schema": "p20-10-ui-snapshots-v1", "update": bool(args.update),
            "thresholds": {"changed_ratio": MAX_CHANGED_RATIO, "mean_abs": MAX_MEAN_ABS},
            "results": results, "failures": failures,
        }, ensure_ascii=False, indent=2), encoding="utf-8")
    if args.update:
        print(f"SNAPSHOT UPDATE: {len(results)} 张写入 {baseline}")
        return 0
    if failures:
        print(f"SNAPSHOT REGRESSION: FAIL（{len(failures)} 项）")
        for f in failures:
            print("  -", f)
        return 1
    print(f"SNAPSHOT REGRESSION: PASS（{len(results)} 张，6 屏 × 3 视口）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
