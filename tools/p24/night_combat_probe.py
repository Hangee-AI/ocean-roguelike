#!/usr/bin/env python3
"""命中反馈探针：沿真实事件链路（g.events → g.update → hud.onEvent → _addHit/_addImpact → 渲染）
注入命中/击杀事件并逐帧步进，采样 HUD 的 impact / 伤害数字 / 连杀，并落盘截图。

用法: python3 tools/p24/night_combat_probe.py
输出: docs/P24/night/shots/combat_volley.png / combat_heavy.png / combat_kill.png
      docs/P24/night/combat_probe.json
"""
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve()
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "tools" / "ui_snapshots"))
import run as R  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = ROOT / "docs" / "P24" / "night" / "shots"

CASES = {
    "volley": """() => {
      const g = window.__game, p = g.players[0], h = g.hud;
      h.floaters.length = 0; h.impacts.length = 0;
      const s = p.ship;
      const offs = [[-150, -70], [-60, -120], [40, -95], [130, -40], [150, 50], [70, 105], [-30, 120], [-120, 60], [0, 0]];
      for (let i = 0; i < offs.length; i++) {
        g.events.push({ type: 'hit', x: s.x + offs[i][0], y: s.y + offs[i][1], damage: 9 + (i % 4) * 3, src: i % 3 === 0 ? 'fire' : 'ram', playerId: p.id });
      }
      g.update(1 / 60);
      g.render(); g.render();
      return { impacts: h.impacts.length, floaters: h.floaters.length, tiers: h.impacts.map((m) => m.tier) };
    }""",
    "heavy": """() => {
      const g = window.__game, p = g.players[0], h = g.hud;
      h.floaters.length = 0; h.impacts.length = 0;
      const s = p.ship;
      g.events.push({ type: 'hit', x: s.x - 70, y: s.y - 50, damage: 46, src: 'lightning', playerId: p.id, crit: true });
      g.events.push({ type: 'hit', x: s.x + 60, y: s.y - 80, damage: 88, src: 'fire', playerId: p.id });
      g.events.push({ type: 'hit', x: s.x + 20, y: s.y + 70, damage: 22, src: 'ram', playerId: p.id });
      g.update(1 / 30);
      g.render(); g.render();
      return { impacts: h.impacts.length, floaters: h.floaters.length, tiers: h.impacts.map((m) => m.tier), texts: h.floaters.map((f) => f.text) };
    }""",
    "kill": """() => {
      const g = window.__game, p = g.players[0], h = g.hud;
      h.floaters.length = 0; h.impacts.length = 0;
      const s = p.ship;
      for (let i = 0; i < 5; i++) {
        g.events.push({ type: 'kill', x: s.x + (i - 2) * 38, y: s.y - 60 + (i % 2) * 24, score: 20, damage: 30, kind: 'normal', src: 'fire', playerId: p.id });
      }
      g.events.push({ type: 'kill', x: s.x + 90, y: s.y + 40, score: 160, damage: 120, kind: 'elite', src: 'fire', playerId: p.id });
      g.update(1 / 30);
      g.render(); g.render();
      return { impacts: h.impacts.length, floaters: h.floaters.length, tiers: h.impacts.map((m) => m.tier), combo: h.combo ? h.combo.count : null };
    }""",
}


def main():
    base = "http://127.0.0.1:8125"
    OUT.mkdir(parents=True, exist_ok=True)
    summary = {"cases": {}, "errors": []}
    with sync_playwright() as pw:
        browser = R.launch(pw)
        ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1, has_touch=True)
        page = ctx.new_page()
        page.set_default_timeout(120000)
        page.on("pageerror", lambda e: summary["errors"].append(("pageerror", str(e))))
        page.on("console", lambda m: summary["errors"].append(("console", m.text)) if m.type == "error" else None)
        page.add_init_script(R.PRNG_JS)
        page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        page.add_style_tag(content="#hud,#__err{display:none!important}")
        R.setup_screen(page, "hud")
        page.evaluate("""() => {
          const g = window.__game, p = g.players[0];
          g.running = false; g.paused = false;
          g.levelup && g.levelup.close && g.levelup.close();
          p.pendingLevels = 0; g._pendingLevels = 0;
          p.ship.invincible = 9999;
          if (g.hud) { g.hud.intro = null; g.hud.hideBanner = true; g.hud._cine = null; }
          window.__seedRandom(0xC0FFEE);
        }""")
        for name, js in CASES.items():
            st = page.evaluate(js)
            page.wait_for_timeout(40)
            shot = OUT / f"combat_{name}.png"
            R.capture(page, shot)
            st["shot"] = shot.name
            summary["cases"][name] = st
            print(f"combat {name:7s} impacts={st['impacts']} floaters={st['floaters']} tiers={st['tiers']} {st.get('texts', '')}")
        ctx.close()
        browser.close()
    (ROOT / "docs" / "P24" / "night" / "combat_probe.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
    print("COMBAT PROBE errs=%d" % len(summary["errors"]), summary["errors"][:2])
    ok = not summary["errors"] and all(v["impacts"] > 0 for v in summary["cases"].values())
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
