#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-12 色弱（灰度/deuteranopia/protanopia）与低画质可读性探针。

渲染同屏：敌方危险预警（Boss 火圈）/ 友方水雷区 / 拾取物 / 经验晶片；
输出 normal / gray / deuteranopia / protanopia 模拟后的像素对比度与图案纹理指标，
并对比 high / low 两档是否保留预警与拾取物。
"""
from __future__ import annotations
import json, pathlib, socket, subprocess, sys, time, urllib.request
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / "docs" / "handoff" / "P20-12"
EV = OUT / "evidence"
SHOTS = OUT / "screens"
EV.mkdir(parents=True, exist_ok=True)
SHOTS.mkdir(parents=True, exist_ok=True)
VIEWS = [(1280, 720), (960, 540), (390, 844)]

CVD = {
    "deuteranopia": np.array([[0.367322, 0.860646, -0.227968],
                              [0.280085, 0.672501, 0.047413],
                              [-0.011820, 0.042940, 0.968881]]),
    "protanopia": np.array([[0.152286, 1.052583, -0.204868],
                            [0.114503, 0.786281, 0.099216],
                            [-0.003882, -0.048116, 1.051998]]),
}
ORDER = ["normal", "gray", "deuteranopia", "protanopia"]


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    p = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                         cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    for _ in range(200):
        try:
            with urllib.request.urlopen(f"{base}/preview.html", timeout=0.5) as r:
                if r.status == 200:
                    return p, base
        except Exception:
            time.sleep(0.05)
    p.kill(); raise RuntimeError("server timeout")


def launch(pw):
    for cand in ("/usr/bin/google-chrome-stable", "/usr/bin/google-chrome", "/usr/bin/chromium", "/opt/google/chrome/chrome"):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True,
                                      args=["--no-sandbox", "--disable-dev-shm-usage"])
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


SETUP = r"""() => {
  const g = __game;
  g.running = false;
  if (g.menu && g.menu._closeModals) g.menu._closeModals();
  if (g.menu) g.menu.selectedMode = g.menu.modes.findIndex(m => m.id === 'solo');
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  if (g.levelup) { if (g.levelup._hardClose) g.levelup._hardClose(); else if (g.levelup.active) g.levelup.close(); }
  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0; g._openingCard = true;
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  const p = g.players[0], s = p.ship;
  // 只留世界层：隐藏 HUD/操作轴/UI，避免文字与按钮干扰语义色采样
  if (g.hud) { g.hud.renderScreen = () => {}; g.hud.renderWorld = () => {}; }
  if (g.input) g.input.render = () => {};
  if (g.mode && g.mode.renderUI) g.mode.renderUI = () => {};
  for (const pl of g.players) if (pl.actions && pl.actions.renderUI) pl.actions.renderUI = () => {};
  if (g.fishSchool) { g.fishSchool.fishes.length = 0; g.fishSchool.zones.length = 0; g.fishSchool.projectiles.length = 0; }
  if (g.itemNodes) g.itemNodes.length = 0;
  if (g.xpOrbs) g.xpOrbs.length = 0;
  if (g.itemZones) g.itemZones.length = 0;
  if (g.undertows) g.undertows.length = 0;
  if (g.runEvents && g.runEvents.items) g.runEvents.items.length = 0;
  if (g.spectacle) { g.spectacle = null; }
  if (g.boss) { g.boss.active = false; g.boss.done = true; g.boss.state = 'idle'; g.boss.fireAt = []; g.boss.fires = []; g.boss.falls = []; g.boss.walls = []; g.boss.rays = []; }
  const W = g.viewW, H = g.viewH;
  s.x = 1600; s.y = 1200; s.vx = 0; s.vy = 0; s.angle = 0;
  s.hp = s.maxHp; s.invincible = 999; s.poison = 0; s.shock = 0; s.inFog = false; s.hurt = 0;
  g.camera.zoom = 1; g.camera.viewW = W; g.camera.viewH = H;
  g.camera.x = s.x - W / 2; g.camera.y = s.y - H / 2;
  g.camera.shake = 0; g.camera.kickX = 0; g.camera.kickY = 0; g.camera.punchK = 0;
  g.sea.time = 4.2;
  g.director.time = 60; g.evacuating = false;
  const toW = (sx, sy) => ({ x: g.camera.x + sx, y: g.camera.y + sy });
  // 敌方危险预警：焚村海妖火圈（红虚线 + 45°斜纹 + 呼吸）
  const b = g.boss;
  b.active = true; b.done = false; b.killed = false;
  b.spawnT = 1; b.state = 'telegraph'; b.attack = 'fire';
  b.timer = 0.6; b.telegraphDur = 1.2; b.moveLabelT = 0;
  const R = (b.def && b.def.fire && b.def.fire.radius) || 90;
  const eS = { x: W * 0.26, y: H * 0.38 };
  const fS = { x: W * 0.74, y: H * 0.38 };
  const eW = toW(eS.x, eS.y);
  const fW = toW(fS.x, fS.y);
  const off = toW(-2000, -2000);
  b.x = off.x; b.y = off.y;
  b.fireAt = [{ x: eW.x, y: eW.y }];
  b.fires = []; b.falls = []; b.walls = []; b.rays = [];
  // 友方编码：玩家水雷范围（实线双环 + 同心涟漪 + 8 向刻线）
  p.weapons.mine = 3; if (p.mine && p.mine.setLevel) p.mine.setLevel(3);
  p.mine.mines.length = 0;
  p.mine.mines.push({ x: fW.x, y: fW.y, r: R / 0.55, dmg: 10, age: 2, arm: 0.5, t: 8, seed: 0.7, detonate: false, flash: 0 });
  // 拾取物（灯金四芒 + 墨盘 + 铜环 + 实线双弧）
  const pk1 = { x: W * 0.5, y: H * 0.22 }, pk2 = { x: W * 0.5, y: H * 0.78 };
  g.itemNodes.push(
    { x: toW(pk1.x, pk1.y).x, y: toW(pk1.x, pk1.y).y, kind: 'repair', taken: false },
    { x: toW(pk2.x, pk2.y).x, y: toW(pk2.x, pk2.y).y, kind: 'powder', taken: false },
  );
  // 经验晶片（墨线菱形：潮青普通 / 灯金大球）
  const xpS = [[0.36, 0.52], [0.40, 0.44], [0.60, 0.44], [0.64, 0.52], [0.50, 0.62]];
  const vals = [1, 1, 2, 5, 1];
  for (let i = 0; i < xpS.length; i++) {
    const w = toW(W * xpS[i][0], H * xpS[i][1]);
    g.xpOrbs.push({ x: w.x, y: w.y, value: vals[i], t: 12, phase: i * 1.1 });
  }
  // 保留船体但挪到中心（不挡四类语义元素）
  return {
    W, H, R, eS, fS, pk1, pk2, xpS: xpS.map(([fx, fy]) => ({ x: W * fx, y: H * fy })),
    palette: { normal: g.settings.palette(), cb: (() => { const old = g.settings.data.colorblind; g.settings.data.colorblind = true; const p2 = g.settings.palette(); g.settings.data.colorblind = old; return p2; })() },
  };
}"""

RENDER_Q = r"""(q) => {
  const g = __game;
  g.settings.data.quality = q;
  g.settings.save();
  if (g._applyPresentationSettings) g._applyPresentationSettings();
  g.render();
  return { tier: g.renderTier, renderScale: g.renderScale, fxTier: g._fxTier,
           postfx: g.postfx ? g.postfx.tier : null,
           filter: (g.canvas && g.canvas.style && g.canvas.style.filter) || 'none',
           cw: g.canvas.width, ch: g.canvas.height, viewW: g.viewW, viewH: g.viewH };
}"""


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.clip(c, 0, None), 1 / 2.4) - 0.055)


def sim_img(arr, kind):
    lin = srgb_to_lin(arr.astype(np.float64))
    if kind == "normal":
        out = lin
    elif kind == "gray":
        y = lin @ np.array([0.2126, 0.7152, 0.0722])
        out = np.stack([y, y, y], axis=-1)
    else:
        out = lin @ CVD[kind].T
    return np.clip(lin_to_srgb(np.clip(out, 0, 1)), 0, 1)


def lum(arr):
    lin = srgb_to_lin(arr.astype(np.float64))
    return lin @ np.array([0.2126, 0.7152, 0.0722])


def contrast(a, b):
    return float((max(a, b) + 0.05) / (min(a, b) + 0.05))


def analyze(arr, info):
    H, W = arr.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]
    R = float(info["R"])

    def ring(c, rad, band=8):
        d = np.hypot(xx - c["x"], yy - c["y"])
        return (d >= rad - band) & (d <= rad + band)

    def disc(c, rad):
        return np.hypot(xx - c["x"], yy - c["y"]) <= rad

    def box(c, half):
        return (np.abs(xx - c["x"]) <= half) & (np.abs(yy - c["y"]) <= half)

    def annulus(c, r0, r1):
        d = np.hypot(xx - c["x"], yy - c["y"])
        return (d >= r0) & (d <= r1)

    masks = {
        "danger": ring(info["eS"], R, 8),
        "friendly": ring(info["fS"], R, 8),
        "pickup1": box(info["pk1"], 28),
        "pickup2": box(info["pk2"], 28),
        "xp": np.zeros((H, W), dtype=bool),
        "danger_inner": disc(info["eS"], max(10, R - 14)),
        "bg_e": annulus(info["eS"], R + 14, R + 46),
        "bg_f": annulus(info["fS"], R + 14, R + 46),
        "bg_p1": box(info["pk1"], 44) & ~box(info["pk1"], 32),
        "bg_p2": box(info["pk2"], 44) & ~box(info["pk2"], 32),
    }
    for c in info["xpS"]:
        cc = {"x": c[0], "y": c[1]} if isinstance(c, (list, tuple)) else c
        masks["xp"] |= box(cc, 16)
    bg_xp = np.zeros((H, W), dtype=bool)
    for c in info["xpS"]:
        cc = {"x": c[0], "y": c[1]} if isinstance(c, (list, tuple)) else c
        bg_xp |= box(cc, 30) & ~box(cc, 18)
    masks["bg_xp"] = bg_xp
    out = {}
    for k, m in masks.items():
        if not m.any():
            out[k] = None
            continue
        vals = arr[m]
        out[k] = {"n": int(m.sum()), "p95": float(np.percentile(vals, 95)), "p50": float(np.median(vals)),
                  "mean": float(vals.mean()), "std": float(vals.std())}
    res = {}
    for pair in [("danger", "bg_e"), ("friendly", "bg_f"), ("pickup1", "bg_p1"), ("pickup2", "bg_p2"), ("xp", "bg_xp")]:
        a, b = out.get(pair[0]), out.get(pair[1])
        if a and b:
            res[pair[0] + "_contrast"] = round(contrast(a["p95"], b["p50"]), 2)
            res[pair[0] + "_delta"] = round(a["p95"] - b["p50"], 3)
    if out.get("danger") and out.get("friendly"):
        res["danger_vs_friendly_ring"] = round(contrast(out["danger"]["p95"], out["friendly"]["p95"]), 2)
        res["danger_vs_friendly_delta"] = round(out["danger"]["p95"] - out["friendly"]["p95"], 3)
    if out.get("danger_inner"):
        res["danger_hatch_std"] = round(out["danger_inner"]["std"], 4)
        res["danger_hatch_p95_p50"] = round(out["danger_inner"]["p95"] - out["danger_inner"]["p50"], 4)
    res["counts"] = {k: (v["n"] if v else 0) for k, v in out.items() if not k.startswith("bg")}
    return res


def main():
    proc, base = start_server()
    out = {"views": [], "failures": []}
    failures = out["failures"]
    try:
        with sync_playwright() as pw:
            br = launch(pw)
            for (w, h) in VIEWS:
                tag = f"{w}x{h}"
                ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
                page = ctx.new_page(); page.set_default_timeout(120000)
                errs = []
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(f"{base}/preview.html?seed=scan2&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
                page.evaluate("async () => { const g=__game; g.running=false; try{await document.fonts.ready;}catch(e){} try{await g.images.ensureP20Group(['p20icons','ships','maps','anomalies','bosses','hud']);}catch(e){} }")
                info = page.evaluate(SETUP)
                hi_meta = page.evaluate(RENDER_Q, "high")
                hi_path = SHOTS / f"cb_{tag}_high.png"
                page.screenshot(path=str(hi_path))
                lo_meta = page.evaluate(RENDER_Q, "low")
                lo_path = SHOTS / f"cb_{tag}_low.png"
                page.screenshot(path=str(lo_path))
                # 色弱设置开关：palette danger/safe 可区分 + levelup.colorblind 同步
                cbcheck = page.evaluate("""() => {
                  const g=__game;
                  g.settings.data.colorblind=false; const pn=g.settings.palette();
                  g.settings.data.colorblind=true; const pc=g.settings.palette();
                  g.settings.data.colorblind=false; g.settings.save();
                  g.levelup && (g.levelup.colorblind = !!g.settings.colorblind);
                  return {normal:{danger:pn.danger,safe:pn.safe}, cb:{danger:pc.danger,safe:pc.safe}, levelupCb: g.levelup ? g.levelup.colorblind : null};
                }""")
                arr_hi = np.asarray(Image.open(hi_path).convert("RGB")).astype(np.float64) / 255.0
                arr_lo = np.asarray(Image.open(lo_path).convert("RGB")).astype(np.float64) / 255.0
                variants = {}
                for kind in ORDER:
                    sim = sim_img(arr_hi, kind)
                    m = analyze(lum(sim), info)
                    # 语义色 WCAG 对比（源码令牌）
                    variants[kind] = m
                # 低画质（正常色觉 + 灰度）检查预警/拾取保留
                low_metrics = {
                    "normal": analyze(lum(arr_lo), info),
                    "gray": analyze(lum(sim_img(arr_lo, "gray")), info),
                }
                rec = {"view": tag, "info": info, "high": hi_meta, "low": lo_meta,
                       "colorblindSetting": cbcheck, "variants": variants, "lowMetrics": low_metrics,
                       "errors": errs}
                out["views"].append(rec)

                def ck(name, cond, detail=""):
                    if not cond:
                        failures.append(f"[{tag}] {name}: {str(detail)[:300]}")

                ck("低画质档生效", lo_meta["tier"] == "low" and lo_meta["postfx"] == 0 and lo_meta["filter"] == "none", lo_meta)
                ck("色弱设置 danger!=safe", cbcheck["normal"]["danger"] != cbcheck["normal"]["safe"] and cbcheck["cb"]["danger"] != cbcheck["cb"]["safe"], cbcheck)
                for kind in ORDER:
                    v = variants[kind]
                    ck(f"{kind}: 危险预警对比>=1.5", v.get("danger_contrast", 0) >= 1.5, v)
                    ck(f"{kind}: 友方区对比>=1.5", v.get("friendly_contrast", 0) >= 1.5, v)
                    ck(f"{kind}: 敌我环可区分(对比>=1.2 或亮度差>=0.08)",
                       v.get("danger_vs_friendly_ring", 0) >= 1.2 or abs(v.get("danger_vs_friendly_delta", 0)) >= 0.08, v)
                    ck(f"{kind}: 拾取物对比>=1.5", min(v.get("pickup1_contrast", 0), v.get("pickup2_contrast", 0)) >= 1.5, v)
                    ck(f"{kind}: 经验晶片对比>=1.3", v.get("xp_contrast", 0) >= 1.3, v)
                    ck(f"{kind}: 危险区斜纹纹理仍在(std>=0.02)", v.get("danger_hatch_std", 0) >= 0.02, v)
                for kind, v in low_metrics.items():
                    ck(f"低画质[{kind}]: 预警/拾取/经验均保留",
                       v.get("danger_contrast", 0) >= 1.4 and v.get("friendly_contrast", 0) >= 1.4
                       and min(v.get("pickup1_contrast", 0), v.get("pickup2_contrast", 0)) >= 1.4
                       and v.get("xp_contrast", 0) >= 1.2, v)
                ck("全程无 console/page 错误", not errs, errs[:3])
                ctx.close()
            br.close()
    finally:
        proc.terminate()
    (EV / "colorblind-low.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"COLORBLIND/LOW: views={len(out['views'])} failures={len(failures)}")
    for f in failures:
        print("FAIL:", f)
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
