#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24-04 规则探针：单屏三选一（picksRequired=1）、一次免费重抽、无自动进化保送。
用法：python3 tools/p24/probe_rules.py --out docs/review/p24/evidence/rules_probe.json
"""
from __future__ import annotations
import argparse, functools, http.server, json, pathlib, shutil, socket, threading, time

ROOT = pathlib.Path(__file__).resolve().parents[2]

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, *a): pass

def start_server(root):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    srv = QuietServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"

def launch(pw):
    cands = []
    for n in ("google-chrome", "chromium", "google-chrome-stable"):
        e = shutil.which(n)
        if e: cands.append(e)
    for p in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"):
        if pathlib.Path(p).is_file(): cands.append(p)
    for e in cands:
        try:
            return pw.chromium.launch(executable_path=e, headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        except Exception:
            pass
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])

JS = r"""
() => {
  const g = window.__game, p = g.players[0];
  const lvAfter = () => g.levelup ? { active: !!g.levelup.active, picksRequired: g.levelup.picksRequired,
    picksLeft: g.levelup.picksLeft, ids: (g.levelup.choices || []).map((c) => c.id) } : null;
  const startFree = g._freeReroll;
  p.pendingLevels = 0; g._pendingLevels = 0;
  g._openingCard = true; p._growthSeq = 90; p._encounterDue = false;
  p._evoPityUsed = true; p._evoPityPending = false; p._evoPityLast = null;
  g.director.time = 20;
  if (g.levelup && g.levelup.active) g.levelup._hardClose();
  p.pendingLevels = 1; g._pendingLevels = 1;
  g._openChoices(p);
  const opened = lvAfter();
  const firstIds = [...(opened.ids || [])];
  const rerollStateBefore = { ...(g._rerollState || {}) };
  g._rerollChoices();
  const afterIds = (g.levelup.choices || []).map((c) => c.id);
  const freeAfter = g._freeReroll;
  const rerollUsedAfter = !!(g._rerollState && g._rerollState.used);
  // 第二次重抽必须被拒绝/无效
  const idsBeforeSecond = (g.levelup.choices || []).map((c) => c.id);
  g._rerollChoices();
  const idsAfterSecond = (g.levelup.choices || []).map((c) => c.id);
  const secondBlocked = idsAfterSecond.join(',') === idsBeforeSecond.join(',');
  // 重抽后仍为单选一张；选一张后面板关闭
  const openedAfterReroll = lvAfter();
  g._pickChoice(0);
  const closedAfterPick = !g.levelup.active;
  return { startFree, opened, firstIds, rerollStateBefore, afterIds, rerollChanged: firstIds.join(',') !== afterIds.join(','),
    freeAfter, rerollUsedAfter, secondBlocked, openedAfterReroll, closedAfterPick,
    doublePanelViolation: opened.picksRequired !== 1 || openedAfterReroll.picksRequired !== 1 };
}
"""

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True); ap.add_argument("--seed", default="sim2")
    args = ap.parse_args()
    srv, base = start_server(ROOT)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b = launch(pw)
        c = b.new_context(viewport={"width": 1280, "height": 720}, has_touch=True)
        p = c.new_page(); errs = []
        p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto(f"{base}/preview.html?seed={args.seed}&tlm=off", wait_until="load")
        p.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        p.evaluate("""() => { const g=window.__game; g._noviceArmed=false; g.menu._closeModals&&g.menu._closeModals();
          g.menu.selectedShip = Math.max(0, g.menu.ships.findIndex(s=>s.id==='sail'));
          g.startRun(); if (g._pendingStart){for(let i=0;i<600&&!g._worldReady;i++)g._pumpBake(50); g._pendingStart=false; g._startRunNow();}
          g.running=false; g.fade=0; g.sound.update=()=>{}; g.sound.play=()=>{}; }""")
        res = p.evaluate(JS)
        res["errors"] = errs
        res["checks"] = {
            "singleCardOnly": res["opened"]["picksRequired"] == 1 and res["openedAfterReroll"]["picksRequired"] == 1 and not res["doublePanelViolation"],
            "oneFreeReroll": res["startFree"] == 1 and res["rerollChanged"] and res["freeAfter"] == 0 and res["secondBlocked"],
            "pickClosesPanel": res["closedAfterPick"],
        }
        out = pathlib.Path(args.out)
        if not out.is_absolute(): out = (ROOT / out).resolve()
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
        print(json.dumps(res, ensure_ascii=False, indent=2)[:1600])
        c.close(); b.close()
    srv.shutdown()

if __name__ == "__main__":
    main()
