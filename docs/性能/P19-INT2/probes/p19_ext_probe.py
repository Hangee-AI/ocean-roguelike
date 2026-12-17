#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-INT2 补充集成探针：
- P19-02 首屏露出新内容：入口卡 / 版本「新」标记 / 图鉴「新潮」页签
- P19-09 船坞成长可见：320/390/1280 三视口布局、5 船 × 5 级熟练度、升级/解锁回执与音效
输出 docs/性能/P19-INT2/evidence/p19-ext-probe.json 与截图。
"""
from __future__ import annotations

import json
import pathlib
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
EVID = ROOT / "docs" / "性能" / "P19-INT2" / "evidence"
SHOTS = EVID / "p19-ext-shots"
EVID.mkdir(parents=True, exist_ok=True)
SHOTS.mkdir(parents=True, exist_ok=True)
VIEWS = [(320, 568), (390, 844), (1280, 720)]


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    url = f"http://127.0.0.1:{port}/preview.html"
    for _ in range(160):
        if proc.poll() is not None:
            raise RuntimeError(f"静态服务提前退出: {proc.returncode}")
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200:
                    return proc, url
        except Exception:
            time.sleep(0.05)
    proc.terminate()
    raise RuntimeError("静态服务启动超时")


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc"]
    last = None
    candidates = [p for p in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium") if pathlib.Path(p).exists()]
    for cand in candidates + [None]:
        try:
            if cand:
                return pw.chromium.launch(executable_path=cand, headless=True, args=args)
            return pw.chromium.launch(headless=True, args=args)
        except Exception as e:
            last = e
    raise RuntimeError(f"无法启动浏览器: {last}")


def open_page(browser, url, w, h):
    ctx = browser.new_context(viewport={"width": w, "height": h})
    page = ctx.new_page()
    page.set_default_timeout(120000)
    errs = []
    http = []
    page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("response", lambda r: http.append((r.status, r.url)) if r.status >= 400 else None)
    page.goto(f"{url}?seed=scan0&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
    page.evaluate("window.__game.running = false")
    return ctx, page, errs, http


def box_in(b, w, h, tol=1):
    return b and b["x"] >= -tol and b["y"] >= -tol and b["x"] + b["w"] <= w + tol and b["y"] + b["h"] <= h + tol


def overlap(a, b):
    return not (a["x"] + a["w"] <= b["x"] or b["x"] + b["w"] <= a["x"] or a["y"] + a["h"] <= b["y"] or b["y"] + b["h"] <= a["y"])


def main():
    proc, url = start_server()
    out = {"views": [], "checks": [], "failures": []}
    failures = out["failures"]
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for (w, h) in VIEWS:
                tag = f"{w}x{h}"
                ctx, page, errs, http = open_page(browser, url, w, h)
                rec = {"view": tag, "checks": []}

                def ck(name, cond, detail=""):
                    rec["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
                    if not cond:
                        failures.append(f"[{tag}] {name}: {detail}")
                    return cond

                # ── P19-02：首屏入口卡 / 版本新标记 ──
                page.evaluate("__game.render()")
                ent = page.evaluate("""async () => {
                  const g = __game, m = g.menu;
                  const C = await import('./js/codexdata.js');
                  const { CONFIG } = await import('./js/config.js');
                  return {
                    version: CONFIG.telemetry && CONFIG.telemetry.version,
                    badge: C.p18BadgeActive(),
                    modes: m.modes.map(x => x.id),
                    cards: m._entryCards.map(c => ({id:c.id, x:c.x, y:c.y, w:c.w, h:c.h})),
                    states: m._entryCards.map(c => { const s = m._modeEntryState(c.id); return {id:c.id, unlocked:s.unlocked, isNew:s.isNew, name:s.name}; }),
                    deck: m._deck ? {x:m._deck.x, y:m._deck.y, w:m._deck.w, h:m._deck.h} : null,
                    nextRect: m._nextRect,
                    vw: g.viewW, vh: g.viewH,
                  };
                }""")
                out["views"].append(rec)
                page.screenshot(path=str(SHOTS / f"menu_{tag}.png"))
                cards_ok = len(ent["cards"]) == 2 and all(box_in(c, w, h, 2) for c in ent["cards"])
                ck("P19-02 首屏两张模式入口卡在屏内", cards_ok and all(c["id"] in ent["modes"] for c in ent["cards"]), str(ent["cards"]))
                states_ok = all(s["isNew"] and s["name"] for s in ent["states"])
                ck("P19-02 版本 0.5.0 新标记生效且入口可读",
                   ent["version"] == "0.5.0" and ent["badge"] is True and states_ok,
                   str({"version": ent["version"], "badge": ent["badge"], "states": ent["states"]}))
                no_overlap = all(not overlap(c, ent["deck"]) for c in ent["cards"]) if ent["deck"] else True
                if ent["nextRect"]:
                    no_overlap = no_overlap and all(not overlap(c, ent["nextRect"]) for c in ent["cards"])
                ck("P19-02 入口卡不压底部控制台 / 下一步条", no_overlap, str({"deck": ent["deck"], "next": ent["nextRect"]})[:300])

                # ── P19-02：图鉴 10 页签 + 新潮页真实点击 ──
                codex = page.evaluate("""() => {
                  const g = __game, m = g.menu;
                  m.showCodex = true; m.codexTab = 9; g.render();
                  const r = m._codexRects();
                  const rows = m._p18NewRows();
                  return {
                    tabs: r.tabs,
                    tabCount: r.tabs.length,
                    rows: rows.length,
                    tab9: m.codexTab,
                    sample: rows.slice(0, 3).map(x => x.name || x.id),
                    vw: g.viewW, vh: g.viewH,
                    panel: r.panel ? {x:r.panel.x, y:r.panel.y, w:r.panel.w, h:r.panel.h} : null,
                  };
                }""")
                page.screenshot(path=str(SHOTS / f"codex_new_{tag}.png"))
                tabs_in = bool(codex["tabs"]) and all(box_in(t, w, h, 2) for t in codex["tabs"])
                ck("P19-02 图鉴新增第 10 枚「新潮」页签且全部在屏内",
                   codex["tabCount"] == 10 and tabs_in and codex["tab9"] == 9, str({"tabs": codex["tabCount"], "rows": codex["rows"]})[:300])
                ck("P19-02 新潮页含 P18 新内容清单（≥22 条）", codex["rows"] >= 22, str(codex["rows"]))
                # 真实点击「新潮」页签（先切回 0）
                tab_click = page.evaluate("""async () => {
                  const g = __game, m = g.menu;
                  m.codexTab = 0; g.render();
                  const t = m._codexRects().tabs[9];
                  g.input.onTap(t.x + t.w / 2, t.y + t.h / 2, true);
                  g.render();
                  return { tab: m.codexTab, show: m.showCodex };
                }""")
                ck("P19-02 真实点击「新潮」页签切换成功", tab_click["tab"] == 9 and tab_click["show"], str(tab_click))
                page.evaluate("__game.menu.showCodex = false; __game.render()")

                # ── P19-09：船坞布局 + 熟练度矩阵 + 解锁进度 ──
                setup = page.evaluate("""() => {
                  const g = __game, m = g.menu;
                  const mastery = { sail: 350, ram: 150, lantern: 30, ship_icebreaker: 900, ship_fisher: 620 };
                  if (m.archive && m.archive.data) m.archive.data.mastery = Object.assign({}, mastery);
                  if (g.archive && g.archive.data) g.archive.data.mastery = Object.assign({}, mastery);
                  g.meta.relics = 2000;
                  g.meta.upgrades.hull = 1;
                  g.meta.upgrades.dolphinUnlock = 0;
                  g.meta.upgrades.lightningUnlock = 1;
                  g.meta._save();
                  m.showShipyard = true;
                  m._yardMsg = '';
                  m._layoutYard();
                  g.render();
                  const b = m._yardPanel, mb = m._yardMasteryBox, ub = m._yardUnlockBox;
                  const rows = m._yardRows.map(r => ({id:r.id, x:r.x, y:r.y, w:r.w, h:r.h}));
                  const overlapAny = rows.some(r => (mb && !(r.x+r.w<=mb.x||mb.x+mb.w<=r.x||r.y+r.h<=mb.y||mb.y+mb.h<=r.y))
                    || (ub && !(r.x+r.w<=ub.x||ub.x+ub.w<=r.x||r.y+r.h<=ub.y||ub.y+ub.h<=r.y)));
                  return {
                    panel: b, mastery: mb, unlock: ub, rows,
                    overlapMasteryUnlock: mb && ub ? !(mb.x+mb.w<=ub.x||ub.x+ub.w<=mb.x||mb.y+mb.h<=ub.y||ub.y+ub.h<=mb.y) : null,
                    rowsOverlapBoxes: overlapAny,
                    minRowH: Math.min(...rows.map(r => r.h)),
                    levels: {
                      sail: m._masteryOf('sail').level, ram: m._masteryOf('ram').level,
                      lantern: m._masteryOf('lantern').level,
                      ship_icebreaker: m._masteryOf('ship_icebreaker').level,
                      ship_fisher: m._masteryOf('ship_fisher').level,
                    },
                    unlockData: (() => { const u = m._yardUnlockData(); return {
                      ships: `${u.ships.owned}/${u.ships.total}`,
                      weapons: `${u.weapons.owned}/${u.weapons.total}`,
                      next: u.weapons.next ? u.weapons.next.name : null,
                      codexGot: u.codex ? u.codex.total.got : null,
                    }; })(),
                  };
                }""")
                page.screenshot(path=str(SHOTS / f"yard_{tag}.png"))
                p_in = box_in(setup["panel"], w, h, 2)
                boxes_in = box_in(setup["mastery"], w, h, 2) and box_in(setup["unlock"], w, h, 2)
                rows_in = all(box_in(r, w, h, 2) for r in setup["rows"])
                rows_n = len(setup["rows"])
                no_overlap_yard = not setup["rowsOverlapBoxes"] and setup["overlapMasteryUnlock"] is False
                rows_h = setup["minRowH"]
                lv_ok = setup["levels"] == {"sail": 3, "ram": 2, "lantern": 1, "ship_icebreaker": 5, "ship_fisher": 4}
                ck("P19-09 船坞熟练度矩阵/解锁进度/改造卡均在面板内且不重叠",
                   p_in and boxes_in and rows_in and rows_n == 11 and no_overlap_yard,
                   str({"rows": rows_n, "minRowH": rows_h, "boxes": boxes_in, "rowsIn": rows_in, "overlap": no_overlap_yard})[:300])
                ck("P19-09 320/390 行高 ≥44 可点（1280 宽松行高）",
                   rows_h >= 44, f"minRowH={rows_h}")
                ck("P19-09 5 船 × 5 级熟练度等级矩阵正确", lv_ok and setup["unlockData"]["codexGot"] is not None,
                   str({"levels": setup["levels"], "unlock": setup["unlockData"]})[:300])

                # ── P19-09：升级回执 + 音效 ──
                receipt = page.evaluate("""() => {
                  const g = __game, m = g.menu;
                  const calls = [];
                  g.sound.play = (name) => { calls.push(name); };
                  const before = { relics: g.meta.relics, hull: g.meta.level('hull') };
                  const r = m._yardRows.find(x => x.id === 'hull');
                  g.input.onTap(r.x + r.w / 2, r.y + r.h / 2, true);
                  g.render();
                  const toast = m._unlockToast ? { text: m._unlockToast.text, sub: m._unlockToast.sub } : null;
                  return { before, after: { relics: g.meta.relics, hull: g.meta.level('hull') }, toast, calls };
                }""")
                page.screenshot(path=str(SHOTS / f"yard_receipt_{tag}.png"))
                ck("P19-09 船坞升级真实点击触发双行回执 + levelup 音效",
                   bool(receipt["toast"]) and "加固船肋" in receipt["toast"]["text"]
                   and "下一级 Lv3/3" in receipt["toast"]["sub"]
                   and "levelup" in receipt["calls"] and receipt["after"]["hull"] == 2
                   and receipt["after"]["relics"] < receipt["before"]["relics"],
                   str(receipt)[:300])

                # ── P19-09：武器解锁回执 + 音效 ──
                unlock = page.evaluate("""() => {
                  const g = __game, m = g.menu;
                  m.showShipyard = true; m._layoutYard(); g.render();
                  const calls = [];
                  g.sound.play = (name) => { calls.push(name); };
                  const r = m._yardRows.find(x => x.id === 'dolphinUnlock');
                  g.input.onTap(r.x + r.w / 2, r.y + r.h / 2, true);
                  g.render();
                  const toast = m._unlockToast ? { text: m._unlockToast.text, sub: m._unlockToast.sub } : null;
                  return { toast, calls, lvl: g.meta.level('dolphinUnlock') };
                }""")
                ck("P19-09 武器解锁真实点击触发解锁回执 + item 音效",
                   bool(unlock["toast"]) and "已解锁" in unlock["toast"]["text"]
                   and "可出海携带" in unlock["toast"]["sub"]
                   and "item" in unlock["calls"] and unlock["lvl"] == 1,
                   str(unlock)[:300])

                bad_http = [x for x in http if "favicon" not in str(x)]
                fatal = page.evaluate("() => (document.getElementById('__err') || {}).textContent || ''")
                ck("P19-INT2 补充探针：无 console/page/HTTP 错误", not errs and not bad_http and not fatal.strip(),
                   str({"errors": errs[:5], "http": bad_http[:5], "fatal": fatal[:200]}))
                rec["errors"] = errs[:5]
                ctx.close()
            browser.close()
    finally:
        try:
            proc.terminate(); proc.wait(timeout=3)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
    total = sum(len(v["checks"]) for v in out["views"])
    passed = sum(1 for v in out["views"] for c in v["checks"] if c["pass"])
    out["ok"] = not failures
    out["passed"] = passed
    out["total"] = total
    (EVID / "p19-ext-probe.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"ok": out["ok"], "passed": passed, "total": total, "failures": failures}, ensure_ascii=False, indent=2))
    return 0 if out["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
