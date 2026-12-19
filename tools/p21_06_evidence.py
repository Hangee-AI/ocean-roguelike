#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-06 验收证据采集：10 局敌群构成 + 新精英行为/提示日志 + 画面截图。

输出目录：docs/review/p21/06/
  - enemy_composition_10runs.json
  - SUMMARY.md
  - new_elites.png
  - formation_demo.png
所有数据来自浏览器实跑真实 js/game.js / js/fish.js，不手编。
"""
from __future__ import annotations

import functools
import http.server
import json
import pathlib
import socket
import sys
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "review" / "p21" / "06"

RUNS = [
    ("scan0", "reef"), ("scan3", "reef"),
    ("scan29", "ice"), ("scan77", "ice"),
    ("scan2", "village"), ("scan7", "village"),
    ("scan1", "graveyard"), ("scan5", "graveyard"),
    ("scan11", "trench"), ("scan17", "trench"),
]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    try:
        with sync_playwright() as pw:
            browser = None
            for channel in ("chrome", "msedge", None):
                try:
                    browser = pw.chromium.launch(channel=channel, headless=True)
                    break
                except Exception:
                    continue
            if browser is None:
                raise RuntimeError("no browser")
            ctx = browser.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page()
            page.set_default_timeout(180_000)
            page.goto(base + "/tools/sim/harness.html", wait_until="load")
            page.wait_for_function("window.__sim && window.__sim.version")
            boot = page.evaluate("window.__sim.boot()")
            if not boot.get("ok"):
                raise RuntimeError(f"boot failed: {boot}")
            runs = []
            for i, (seed, planned) in enumerate(RUNS):
                t0 = time.time()
                res = page.evaluate("o => window.__sim.run(o)", {
                    "seed": seed, "arch": "gunner", "noItems": False,
                    "mode": "solo", "ship": "sail",
                })
                stats = page.evaluate("""() => {
                  const fs = __game.fishSchool;
                  const p = fs.biomeProfile || {};
                  return { biome: fs.biome, label: p.label || '', signature: p.signature || '',
                           stats: fs.spawnStats, formIdx: fs._formIdx,
                           alive: fs.aliveCount };
                }""")
                kinds = stats["stats"]["kinds"]
                total = sum(kinds.values()) or 1
                top = sorted(kinds.items(), key=lambda kv: -kv[1])[:5]
                rec = {
                    "index": i + 1,
                    "seed": seed,
                    "planned_biome": planned,
                    "biome": stats["biome"],
                    "map_style": res.get("mapStyle"),
                    "label": stats["label"],
                    "signature": stats["signature"],
                    "ok": res.get("ok"),
                    "error": res.get("error"),
                    "win": res.get("win"),
                    "duration": res.get("duration"),
                    "kills": res.get("kills"),
                    "elapsed_s": round(time.time() - t0, 2),
                    "kinds": kinds,
                    "roles": stats["stats"]["roles"],
                    "elites": stats["stats"]["elites"],
                    "formations": stats["stats"]["formations"],
                    "top_kinds": [{"kind": k, "n": n, "pct": round(n * 100.0 / total, 1)} for k, n in top],
                    "new_elites_seen": [a for a in ("warden", "bulwark", "reaver") if stats["stats"]["elites"].get(a)],
                }
                runs.append(rec)
                print(f"[{i+1}/10] {seed} {stats['biome']} ok={res.get('ok')} "
                      f"dur={res.get('duration')} forms={len(stats['stats']['formations'])} "
                      f"new={rec['new_elites_seen']}")

            # 行为/提示日志：在真实 game.update 驱动下采样新精英状态与奖励
            behavior = page.evaluate(r"""async () => {
              const R = await import('./js/enemyRoles.js');
              const g = __game;
              g.seed = 'scan0'; g.restart(); g._worldReady = true; g._bake = null;
              g.menu.showCodex = false; g.startRun();
              if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
              g._openingCard = true;
              g.sound.play = () => {}; g.sound.update = () => {}; g.hud.update = () => {};
              if (g.levelup && g.levelup.active) g.levelup.close();
              const fs = g.fishSchool, p = g.players[0], s = p.ship;
              fs.fishes.length = 0; fs.projectiles.length = 0; fs.zones.length = 0; fs._pendingFormationWaves.length = 0;
              g.director.time = 0;
              s.x = g.mapGen.map.center.x; s.y = g.mapGen.map.center.y; s.hp = s.maxHp; s.invincible = 999;
              const sx = s.x, sy = s.y;
              const banners = [];
              const orig = g.hud.onEvent.bind(g.hud);
              g.hud.onEvent = (e) => { if (e && e.type === 'banner') banners.push(e.text); return orig(e); };
              for (const f of g.fishSchool.fishes) if (f && f.newElite) banners.push('seen:' + f.affix);
              // 击杀奖励样本（先采，保证不受后续长循环状态影响）
              fs.fishes.length = 0; g.director.time = 0;
              s.hp = Math.min(50, s.maxHp - 20); s.invincible = 0;
              const hp0 = s.hp, score0 = g.hud.score;
              const victim = fs._makeKind(s.x + 80, s.y, 'elite', 4, 1, 'warden');
              victim.dead = true; victim.hp = 0; fs.fishes.push(victim);
              g.events.length = 0;
              g.update(1 / 30);
              const reward = { hp0, hp1: s.hp, score0, score1: g.hud.score,
                               banner: (g.hud.banner && g.hud.banner.text) || '',
                               finished: !!g.finished, scene: g.scene, wreck: !!p.wreck };
              fs.fishes.length = 0; g.director.time = 0;
              s.x = sx; s.y = sy; s.hp = s.maxHp; s.invincible = 999;
              const make = (affix, dx, dy) => {
                const f = fs._makeKind(sx + dx, sy + dy, 'elite', 4, 1, affix);
                f.hp = f.maxHp = 99999; fs.fishes.push(f); return f;
              };
              const w = make('warden', 400, 0); w.wardenCd = 0.1;
              const bu = make('bulwark', 0, 220); bu.bulwarkCd = 0.1;
              const re = make('reaver', -300, 0); re.reaverCd = 0.1;
              for (let i = 0; i < 4; i++) {
                const f = fs._makeKind(sx + 360 + i * 18, sy + 30 + i * 16, 'common', 4);
                f.hp = f.maxHp = 99999; fs.fishes.push(f);
              }
              const seen = { wardenCharge: 0, wardenLinks: 0, bulwarkCharge: 0, bulwarkExpose: 0,
                             reaverCharge: 0, reaverDash: 0, reaverExpose: 0 };
              for (let i = 0; i < 300; i++) {
                for (const f of fs.fishes) if (!f.dead && f.maxHp > 1000) f.hp = f.maxHp;
                if (g.levelup && g.levelup.active) g.levelup._hardClose();
                g.director.time = 0;
                g.update(1 / 30);
                if (w.wardenCharge > 0) seen.wardenCharge++;
                if (w.wardenLinks > seen.wardenLinks) seen.wardenLinks = w.wardenLinks;
                if (bu.bulwarkCharge > 0) seen.bulwarkCharge++;
                if (bu.bulwarkExpose > 0) seen.bulwarkExpose++;
                if (re.reaverCharge > 0) seen.reaverCharge++;
                if (re.reaverDash > 0) seen.reaverDash++;
                if (re.reaverExpose > 0) seen.reaverExpose++;
              }
              return {
                newEliteDefs: R.NEW_ELITE_AFFIX_IDS.map((id) => ({
                  id, name: R.NEW_ELITE_AFFIXES[id].name, ring: R.NEW_ELITE_AFFIXES[id].ring,
                  tip: R.NEW_ELITE_AFFIXES[id].tip, reward: R.NEW_ELITE_AFFIXES[id].reward,
                })),
                seen, reward,
                banners: banners.filter((b, i, arr) => arr.indexOf(b) === i).slice(0, 20),
              };
            }""")

            # 截图 1：3 个新精英与预警（真实 preview 渲染）
            ctx2 = browser.new_context(viewport={"width": 960, "height": 540})
            pv = ctx2.new_page()
            pv.goto(base + "/preview.html?seed=scan0", wait_until="load")
            pv.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
            pv.evaluate(r"""() => {
              const g = __game; g.running = false;
              if (g.scene !== 'menu') g._toMenu();
              g.menu.showCodex = false; g.startRun();
              if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
              g._openingCard = true; g.sound.play = () => {};
              if (g.levelup && g.levelup.active) g.levelup.close();
              const fs = g.fishSchool, s = g.players[0].ship;
              fs.fishes.length = 0; fs.projectiles.length = 0; fs.zones.length = 0;
              const c = g.mapGen.map.center;
              g.fade = 0;
              s.x = c.x; s.y = c.y; s.vx = s.vy = 0; s.hp = s.maxHp; s.invincible = 999;
              g.camera.x = s.x - g.camera.viewW / 2; g.camera.y = s.y - g.camera.viewH / 2;
              const add = (affix, dx, dy, state) => {
                const f = fs._makeKind(s.x + dx, s.y + dy, 'elite', 4, 1, affix);
                f.hp = f.maxHp = 999; f.angle = 0; f.wobble = 0.8;
                if (affix === 'warden') { f.wardenCharge = 0.55; f.wardenCd = 2; }
                if (affix === 'bulwark') { f.bulwarkCharge = 0.55; f.bulwarkAim = -0.4; f.bulwarkCd = 2; }
                if (affix === 'reaver') { f.reaverCharge = 0.5; f.reaverAim = 2.7; f.reaverCd = 2; }
                fs.fishes.push(f); return f;
              };
              add('warden', -150, -40);
              add('bulwark', 0, 90);
              add('reaver', 150, -40);
              g.director.time = 0;
              g.render();
            }""")
            pv.wait_for_timeout(120)
            pv.screenshot(path=str(OUT / "new_elites.png"))
            ctx2.close()

            # 截图 2：护航编队 / 实际编队生成画面
            ctx3 = browser.new_context(viewport={"width": 960, "height": 540})
            pv2 = ctx3.new_page()
            pv2.goto(base + "/preview.html?seed=scan0", wait_until="load")
            pv2.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
            pv2.evaluate(r"""() => {
              const g = __game; g.running = false;
              if (g.scene !== 'menu') g._toMenu();
              g.menu.showCodex = false; g.startRun();
              if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
              g._openingCard = true; g.sound.play = () => {};
              if (g.levelup && g.levelup.active) g.levelup.close();
              const fs = g.fishSchool, s = g.players[0].ship;
              fs.fishes.length = 0; fs.projectiles.length = 0; fs.zones.length = 0;
              const c = g.mapGen.map.center;
              g.fade = 0;
              s.x = c.x; s.y = c.y; s.vx = s.vy = 0; s.hp = s.maxHp; s.invincible = 999;
              g.camera.x = s.x - g.camera.viewW / 2; g.camera.y = s.y - g.camera.viewH / 2;
              const ev = [];
              fs.spawnFormation('escort', g.players.map((q) => q.ship), ev, { stage: 2, room: 6 });
              g.director.time = 0;
              // 让跟随/连线状态显形，但不跑玩法判定
              for (const f of fs.fishes) { f.spawnTell = 0.35; f.guardT = 8; }
              g.render();
            }""")
            pv2.wait_for_timeout(120)
            pv2.screenshot(path=str(OUT / "formation_demo.png"))
            ctx3.close()

            browser.close()
    finally:
        try:
            srv.shutdown()
        except Exception:
            pass

    # 汇总校验
    biomes = sorted(set(r["biome"] for r in runs))
    distinct_sig = sorted(set(r["signature"] for r in runs))
    all_new = sorted(set(a for r in runs for a in r["new_elites_seen"]))
    form_types = sorted(set(f["type"] for r in runs for f in r["formations"]))
    payload = {
        "generated_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "note": "全部为浏览器无头模拟（真实 js 代码，非真机）；每局使用 solo/gunner/sail，无道具",
        "runs": runs,
        "behavior": behavior,
        "checks": {
            "maps_seen": biomes,
            "signatures_seen": distinct_sig,
            "new_elites_seen": all_new,
            "formation_types_seen": form_types,
            "all_ok": all(r["ok"] for r in runs),
            "compositions_distinct": len(set(json.dumps(r["kinds"], sort_keys=True) for r in runs)) == len(runs),
        },
    }
    (OUT / "enemy_composition_10runs.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    lines = [
        "# P21-06 证据摘要（10 局敌群构成）",
        "",
        "> 浏览器无头实跑真实 `js/game.js` + `js/fish.js`；非真机、非手编。",
        "",
        f"- 局数：{len(runs)}；全部 ok={payload['checks']['all_ok']}；五图：{', '.join(biomes)}",
        f"- 招牌组合：{' / '.join(distinct_sig)}",
        f"- 10 局构成两两不同：{payload['checks']['compositions_distinct']}",
        f"- 编队类型覆盖：{', '.join(form_types)}",
        f"- 新精英覆盖：{', '.join(all_new)}",
        "",
        "| # | 种子 | 海域 | 招牌组合 | 时长 | 击杀 | 编队 | 新精英 | Top3 鱼种 |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for r in runs:
        top = ", ".join(f"{t['kind']} {t['pct']}%" for t in r["top_kinds"][:3])
        forms = ", ".join(f"{f['type']}×{f['count']}" for f in r["formations"])
        lines.append(
            f"| {r['index']} | {r['seed']} | {r['label']}({r['biome']}) | {r['signature']} | "
            f"{r['duration']}s | {r['kills']} | {forms} | {', '.join(r['new_elites_seen']) or '-'} | {top} |")
    lines += [
        "",
        "## 新精英行为采样（真实 game.update 驱动 300 帧）",
        "",
        "```json",
        json.dumps(behavior["seen"], ensure_ascii=False),
        "```",
        "",
        "奖励样本：",
        "",
        "```json",
        json.dumps(behavior["reward"], ensure_ascii=False),
        "```",
        "",
        "提示横幅（去重前 20 条）：",
        "",
    ]
    for b in behavior["banners"]:
        lines.append(f"- {b}")
    lines += [
        "",
        "## 视觉证据",
        "",
        "- `new_elites.png`：令旗官 / 礁甲卫 / 断潮猎手 独立形体与蓄力预警",
        "- `formation_demo.png`：护航编队（令旗官核心 + 护卫环 + 连线）",
    ]
    (OUT / "SUMMARY.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("wrote", OUT)
    print(json.dumps(payload["checks"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
