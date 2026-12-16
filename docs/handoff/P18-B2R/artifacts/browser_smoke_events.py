#!/usr/bin/env python3
# P18-B2R 浏览器冒烟：五张海图各起一局，强制生成 3 类新增事件，确认变体读入、选项圈绘制、停圈结算与渲染无报错。
# 用法：python3 docs/handoff/P18-B2R/artifacts/browser_smoke_events.py > docs/handoff/P18-B2R/browser-smoke-events.json
import importlib.util, json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[4]
spec = importlib.util.spec_from_file_location("regress_run", ROOT / "tools/regress/run.py")
R = importlib.util.module_from_spec(spec)
spec.loader.exec_module(R)
from playwright.sync_api import sync_playwright

SEEDS = {"lagoon": "scan0", "strait": "scan29", "isles": "scan2", "abyss": "scan1", "vortex": "scan11"}
srv, base = R.start_server()
out = []
try:
    with sync_playwright() as pw:
        browser = None
        last = None
        for ch in ("msedge", "chrome", None):
            try:
                browser = pw.chromium.launch(channel=ch, headless=True, args=["--js-flags=--expose-gc"])
                break
            except Exception as e:
                last = e
        if browser is None:
            raise RuntimeError(last)
        try:
            for style, seed in SEEDS.items():
                ctx, page, errs = R.open_page(browser, base, seed=seed)
                res = page.evaluate("""(style) => {
                  const g = __game;
                  window.__R.start('solo');
                  const p = g.players[0];
                  p.ship.maxHp = 9999; p.ship.hp = 9999;
                  window.__R.run(0.2);
                  const m = g.mapGen.map;
                  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
                  const events = [];
                  for (const kind of ['tideBell', 'wreckCache', 'fogLamp']) {
                    const x = clamp(p.ship.x + 240, 220, m.width - 220);
                    const y = clamp(p.ship.y + 40, 220, m.height - 220);
                    g.runEvents._spawn({ kind, spot: { x, y } }, g);
                    const ev = g.runEvents.list[g.runEvents.list.length - 1];
                    const opts = g.runEvents._optionPositions(ev, g.camera);
                    g.render();
                    const rec = {
                      kind, biome: m.biome, id: ev.def.id, name: ev.def.name, hint: ev.def.hint,
                      options: ev.choice ? ev.choice.map((o) => o.key) : [],
                      optionCircles: opts.length,
                      posFinite: opts.every((o) => Number.isFinite(o.x) && Number.isFinite(o.y)),
                      used: false, scoreBefore: g.hud.score,
                    };
                    if (opts.length) {
                      p.ship.x = opts[0].x; p.ship.y = opts[0].y;
                      for (let i = 0; i < 3; i++) g.runEvents._updateChoice(ev, 0.5, g);
                      rec.used = ev.used;
                      rec.scoreAfter = g.hud.score;
                      rec.changed = g.hud.score !== rec.scoreBefore || ev.persist === true || g.itemNodes.length > 0;
                    }
                    g.render();
                    events.push(rec);
                  }
                  return { style, biome: m.biome, events, errs: (window.__errs || []).slice(0, 3) };
                }""", style)
                res["consoleErrs"] = errs[:3]
                out.append(res)
        finally:
            browser.close()
finally:
    try:
        srv.terminate(); srv.wait(timeout=3)
    except Exception:
        try: srv.kill()
        except Exception: pass
print(json.dumps(out, ensure_ascii=False, indent=2))
