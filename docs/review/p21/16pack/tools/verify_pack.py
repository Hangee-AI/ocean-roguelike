#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""验收脚本：校验 P21-playtest-kit 内外 zip、sha256、解压与离线 HTML 可打开。"""
from __future__ import annotations

import hashlib
import json
import pathlib
import tempfile
import zipfile

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
KIT = ROOT / "P21-playtest-kit"
OUT = ROOT / "docs/review/p21/16pack"
EXPECTED_HTML_SHA = "972d92429c64ba20fcc6ca155e2c9d1c8f2d64ffe58b8d6aa04ed260d7280539"


def sha256(p: pathlib.Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def main():
    inner = KIT / "ocean-playtest-p21-v0.zip"
    outer = ROOT / "P21-playtest-kit.zip"
    res = {
        "inner": {"path": str(inner.relative_to(ROOT)), "bytes": inner.stat().st_size, "sha256": sha256(inner)},
        "outer": {"path": str(outer.relative_to(ROOT)), "bytes": outer.stat().st_size, "sha256": sha256(outer)} if outer.exists() else None,
    }
    with zipfile.ZipFile(inner) as z:
        res["inner"]["badzip"] = z.testzip()
        names = z.namelist()
        files = [n for n in names if not n.endswith("/")]
        res["inner"]["entries"] = len(names)
        res["inner"]["files"] = sorted(files)
        res["inner"]["fileCount"] = len(files)
        html_info = z.getinfo("ocean-playtest-p21-v0/ocean-roguelike.html")
        html_bytes = z.read("ocean-playtest-p21-v0/ocean-roguelike.html")
        res["inner"]["htmlBytes"] = html_info.file_size
        res["inner"]["htmlSha256"] = hashlib.sha256(html_bytes).hexdigest()
        res["inner"]["htmlShaMatchesBaseline"] = res["inner"]["htmlSha256"] == EXPECTED_HTML_SHA
        res["inner"]["hasLaunchGuide"] = "ocean-playtest-p21-v0/启动说明.txt" in names
        res["inner"]["has7Files"] = len(files) == 7

    # kit zip 清单
    kit_files = sorted(p for p in KIT.rglob("*") if p.is_file())
    lines = []
    for p in kit_files:
        lines.append(f"{sha256(p)}  {p.relative_to(ROOT)}")
    (OUT / "kit-sha256.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    res["kitFiles"] = [{"path": str(p.relative_to(ROOT)), "bytes": p.stat().st_size, "sha256": sha256(p)} for p in kit_files]

    # 解压到临时目录并用 file:// 离线打开
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="p21-pack-verify-"))
    with zipfile.ZipFile(inner) as z:
        z.extractall(tmp)
    html_path = tmp / "ocean-playtest-p21-v0" / "ocean-roguelike.html"
    offline = {"path": str(html_path), "exists": html_path.exists()}
    with sync_playwright() as pw:
        args = ["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader"]
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True, args=args)
        except Exception:
            browser = pw.chromium.launch(headless=True, args=args)
        ctx = browser.new_context(viewport={"width": 1280, "height": 720})
        page = ctx.new_page()
        errs, external = [], []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.on("request", lambda r: external.append(r.url) if r.url.startswith(("http://", "https://")) else None)
        page.goto(html_path.resolve().as_uri(), wait_until="load", timeout=120000)
        page.wait_for_function("window.__game && window.__game.scene", timeout=120000)
        page.wait_for_timeout(600)
        scene0 = page.evaluate("() => ({scene: __game.scene, buttons: (__game.menu && __game.menu.buttons || []).map(b => b.id)})")
        # 主菜单 → 出发 → 战前备战
        try:
            page.evaluate("__game.running = false")
            b = page.evaluate("() => { const b = __game.menu.buttons.find(x => x.id === 'start'); return b ? {x:b.x+b.w/2,y:b.y+b.h/2} : null; }")
            if b:
                page.mouse.click(b["x"], b["y"])
                page.wait_for_timeout(250)
            prep = page.evaluate("() => ({showPrep: !!__game.menu.showPrep, ships: (__game.menu._prepShipRects||[]).length})")
        except Exception as e:
            prep = {"error": str(e)}
        page.screenshot(path=str(OUT / "offline_menu_check.png"))
        browser.close()
    offline.update({"scene": scene0, "prep": prep, "errors": errs[:10], "externalRequests": external[:10],
                    "pass": bool(scene0.get("scene") == "menu" and not errs and not external and prep.get("showPrep"))})
    res["offline"] = offline
    res["pass"] = bool(
        res["inner"]["badzip"] is None
        and res["inner"]["has7Files"]
        and res["inner"]["hasLaunchGuide"]
        and res["inner"]["htmlShaMatchesBaseline"]
        and offline["pass"]
    )
    if outer.exists():
        with zipfile.ZipFile(outer) as z:
            res["outer"]["badzip"] = z.testzip()
            res["outer"]["entries"] = len(z.namelist())
    (OUT / "pack-verify.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(res, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
