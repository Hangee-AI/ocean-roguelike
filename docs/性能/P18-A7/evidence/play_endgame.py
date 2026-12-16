#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-A7 三层终局实跑记录（浏览器真跑，每局独立干净存档）。

口径：
  - 每局在全新 browser context（空 localStorage）里用预览页真跑；
  - 与 648 同口径：30Hz 真实 Game.update；只关表现层 update / 音效 / 埋点，不改玩法；
  - 自动操作同 648 bot（选卡 + 走位 + 道具 + 大招），由玩家视角主动在结算页点「深渊续行 / 海眼挑战」；
  - 记录每层结算、代价扣款、低层记录保留、独立记录与成就。

用法：
  python3 play_endgame.py --root /path/to/repo --plan '[...]' --out records.json
  python3 play_endgame.py --root /tmp/pass2-a7 --plan-file plan.json --out records.json --md records.md
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import socket
import threading
import time

from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
BOT_JS = (HERE / "egbot.js").read_text(encoding="utf-8")

DEFAULT_PLAN = [
    {"id": "C1", "seed": "sim11", "ship": "sail", "arch": "gunner"},
    {"id": "C2", "seed": "sim12", "ship": "ram", "arch": "summon"},
    {"id": "C3", "seed": "sim13", "ship": "lantern", "arch": "control"},
    {"id": "C4", "seed": "sim14", "ship": "sail", "arch": "newgear"},
    {"id": "C5", "seed": "sim15", "ship": "ram", "arch": "gunner"},
]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, *args):
        pass


def start_server(root: pathlib.Path):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = QuietServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def run_chain(br, base: str, item: dict):
    seed, ship, arch = item["seed"], item["ship"], item["arch"]
    ctx = br.new_context(viewport={"width": 960, "height": 540})
    page = ctx.new_page()
    logs = []
    page.on("console", lambda m: logs.append((m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: logs.append(("pageerror", str(e))))
    page.goto(f"{base}/preview.html?seed={seed}&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
    page.evaluate("window.__game.running=false")
    page.evaluate("""async () => {
      const m = await import('/js/config.js'); window.__CFG = m.CONFIG;
      const cd = await import('/js/codexdata.js'); window.__EVOLUTIONS = cd.EVOLUTIONS;
    }""")
    page.evaluate(BOT_JS)
    page.evaluate("""() => {
      const g=__game; g.running=false;
      g.sound.play=()=>{}; g.sound.update=()=>{}; g.sound.setTheme=()=>{};
      g.hud.update=()=>{}; g.fx.update=()=>{}; g.seaLife.update=()=>{};
      g._updateWakes=()=>{}; g._updateUltRings=()=>{};
      if (g.telemetry) { g.telemetry.event=()=>{}; g.telemetry.flush=()=>{}; }
    }""")
    if item.get("noItems"):
        page.evaluate("() => { window.__CFG.items.maxCarry = 0; }")
    t0 = time.time()
    res = page.evaluate("""({seed, ship, arch}) => {
      const g = __game; const B = window.__EGBOT;
      const startBuild = B.startSolo(g, seed, ship, arch);
      const init = {
        scene: g.scene, map: startBuild.map, hp: startBuild.hp, maxHp: startBuild.maxHp,
        meta: g.meta.relics, archiveRuns: g.archive.data.runs,
      };
      const layers = [];
      const transitions = [];
      let cur = B.playLayer(g, arch, 420);
      layers.push(cur);
      if (cur.finished && cur.result && cur.result.next === 2) {
        const before = {
          relics: g._pending ? g._pending.relics : 0, meta: g.meta.relics,
          maxHp: g.players[0].ship.maxHp, hp: g.players[0].ship.hp, time: g.director.time,
          archiveRuns: g.archive.data.runs, careerRuns: g.archive.data.runs,
          abyss: JSON.parse(JSON.stringify(g.archive.data.endgame.abyss)),
        };
        B.clickResult(g, 'endgame');
        const pl = g.players[0];
        transitions.push({
          from: 1, to: 2, scene: g.scene, layerNow: g._eg && g._eg.layer,
          pendingRelicsBefore: before.relics, costPercent: 25,
          relicCostActual: before.relics - Math.round(before.relics * 0.75),
          metaBefore: before.meta, metaAfterSettle: g.meta.relics,
          maxHpBefore: before.maxHp, maxHpAfter: pl.ship.maxHp,
          hpAfter: +pl.ship.hp.toFixed(1),
          timeStart: g.director.time, deadline: g._eg && g._eg.deadline,
          archiveRunsAfter: g.archive.data.runs,
          mode: g.mode && g.mode.endgame,
          abyssBefore: before.abyss,
        });
        if (g.scene === 'game' && g._eg && g._eg.layer === 2) {
          cur = B.playLayer(g, arch, 260);
          layers.push(cur);
          if (cur.finished && cur.result && cur.result.next === 3) {
            const b2 = {
              relics: g._pending ? g._pending.relics : 0, meta: g.meta.relics,
              maxHp: g.players[0].ship.maxHp, hp: g.players[0].ship.hp, time: g.director.time,
              abyss: JSON.parse(JSON.stringify(g.archive.data.endgame.abyss)),
              eye: JSON.parse(JSON.stringify(g.archive.data.endgame.eye)),
            };
            B.clickResult(g, 'endgame');
            const pl2 = g.players[0];
            transitions.push({
              from: 2, to: 3, scene: g.scene, layerNow: g._eg && g._eg.layer,
              pendingRelicsBefore: b2.relics, costPercent: 20,
              relicCostActual: b2.relics - Math.round(b2.relics * 0.8),
              metaBefore: b2.meta, metaAfterSettle: g.meta.relics,
              maxHpBefore: b2.maxHp, maxHpAfter: pl2.ship.maxHp,
              hpAfter: +pl2.ship.hp.toFixed(1),
              timeStart: g.director.time, deadline: g._eg && g._eg.deadline,
              bossActive: !!(g.boss && g.boss.active),
              abyssAfterSettle: JSON.parse(JSON.stringify(g.archive.data.endgame.abyss)),
              eyeBefore: b2.eye,
            });
            if (g.scene === 'game' && g._eg && g._eg.layer === 3) {
              cur = B.playLayer(g, arch, 200);
              layers.push(cur);
            }
          }
        }
      }
      const beforeSettle = {
        arch: JSON.parse(JSON.stringify(g.archive.data.endgame)),
        ach: Object.keys(g.archive.data.ach).filter((k) => k.startsWith('endgame')),
        archiveRuns: g.archive.data.runs, wins: g.archive.data.wins, meta: g.meta.relics,
      };
      if (g.result && g.result.active) B.clickResult(g, 'menu');
      const afterSettle = {
        scene: g.scene,
        arch: JSON.parse(JSON.stringify(g.archive.data.endgame)),
        ach: Object.keys(g.archive.data.ach).filter((k) => k.startsWith('endgame')),
        archiveRuns: g.archive.data.runs, wins: g.archive.data.wins, meta: g.meta.relics,
      };
      return {
        seed, ship, arch, noItems: false, init, layers, transitions,
        beforeSettle, afterSettle, errs: window.__errs ? window.__errs.slice() : [],
      };
    }""", {"seed": seed, "ship": ship, "arch": arch})
    res["noItems"] = bool(item.get("noItems"))
    res["elapsed"] = round(time.time() - t0, 2)
    res["consoleErrors"] = logs[:5]
    ctx.close()
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="/workspace/ocean-roguelike")
    ap.add_argument("--plan", default="")
    ap.add_argument("--plan-file", default="")
    ap.add_argument("--out", default="")
    ap.add_argument("--md", default="")
    args = ap.parse_args()
    if args.plan_file:
        plan = json.loads(pathlib.Path(args.plan_file).read_text(encoding="utf-8"))
    elif args.plan:
        plan = json.loads(args.plan)
    else:
        plan = DEFAULT_PLAN
    root = pathlib.Path(args.root).resolve()
    srv, base = start_server(root)
    out = []
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path="/opt/google/chrome/chrome", headless=True,
                                    args=["--no-sandbox"])
            try:
                for i, item in enumerate(plan):
                    r = run_chain(br, base, item)
                    r["chainId"] = item.get("id") or f"C{i + 1}"
                    out.append(r)
                    print(json.dumps({
                        "chain": r["chainId"], "seed": r["seed"], "ship": r["ship"],
                        "arch": r["arch"], "noItems": r["noItems"], "elapsed": r["elapsed"],
                        "layers": [
                            {
                                "layer": x.get("layer"), "win": x.get("win"), "duration": x.get("duration"),
                                "kills": x.get("kills"), "score": x.get("score"), "relics": x.get("relics"),
                                "hp": x.get("hp"), "maxHp": x.get("maxHp"), "minHpPct": x.get("minHpPct"),
                                "causeKey": x.get("causeKey"), "bossKilled": x.get("result", {}).get("bossKilled"),
                                "result": x.get("result"),
                            } for x in r["layers"]
                        ],
                        "errs": len(r["errs"]) + len(r["consoleErrors"]),
                    }, ensure_ascii=False))
            finally:
                br.close()
    finally:
        try:
            srv.shutdown()
        except Exception:
            pass
    if args.out:
        pathlib.Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    if args.md:
        lines = [
            "| 局 | 链 | 种子 | 船/流派 | 层 | 结果 | 本层时长 | 击杀 | 分数 | 遗物 | 结束HP/上限 | 最低HP% | 死因/击杀BOSS | 结算标题/提示 |",
            "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|",
        ]
        for r in out:
            for j, x in enumerate(r["layers"]):
                res = x.get("result") or {}
                title = (res.get("title") or "标准结算")
                sub = res.get("subtitle") or ""
                extra = sub
                if res.get("preserved"):
                    extra += f"（{res.get('preserved')}）"
                if res.get("loot"):
                    extra += f"；{res.get('loot')}"
                lines.append(
                    f"| L{j + 1} | {r['chainId']} | {r['seed']} | {r['ship']}/{r['arch']}"
                    f"{'（无道具）' if r.get('noItems') else ''} | {x.get('layer')} | "
                    f"{'通过' if x.get('win') else '止步'} | {x.get('duration')}s | {x.get('kills')} | "
                    f"{x.get('score')} | {x.get('relics')} | {x.get('hp')}/{x.get('maxHp')} | "
                    f"{x.get('minHpPct')}% | {x.get('causeKey') or '—'}/"
                    f"{'是' if (res.get('bossKilled')) else '否'} | {title} · {extra} |"
                )
        pathlib.Path(args.md).write_text("\n".join(lines) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
