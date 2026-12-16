#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E4 操作与输入 2.0 证据探针（浏览器实跑）。

产出（默认 docs/handoff/P18-E4/evidence/）：
  ab_sim.json / ab_sim.csv        同种子 A（旧操作 legacy）vs B（新操作 streamlined）30 局对照
  input_matrix.json               三视口布局、触控 20 连操作、双击移除、自动充能、键盘/手柄 20 连操作、
                                  暂停/恢复/切后台不残留、双人按键归属
  screens/*.png                   三视口 × 两方案 HUD 截图（含双人）
  videos/*.webm                   三视口新操作实机录屏（摇杆 / 冲刺 / 自动充能穿甲 / 风暴之眼）

用法：
  python3 tools/p18_e4_probe.py --only all
  python3 tools/p18_e4_probe.py --only sim,touch,keys,video
"""
from __future__ import annotations

import argparse
import csv
import http.server
import json
import math
import pathlib
import socket
import statistics
import subprocess
import sys
import threading
import time
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
VIEWS = [(320, 568), (390, 844), (1280, 720)]
SCHEMES = ["legacy", "streamlined"]
SEEDS = [f"scan{i}" for i in range(30)]

ORDER = {
    "broadside": 0, "lightning": 1, "harpoon": 2, "anchor": 3, "sail": 4,
    "compass": 5, "ram": 6, "keel": 7, "loader": 8, "tide": 9, "school": 10,
    "whirlpool": 11, "frost": 12, "thunderhead": 13, "mine": 14, "whale": 15,
    "seagull": 16, "dolphin": 17, "tentacle": 18, "draught": 19, "repair": 20,
}

SIM_JS = r"""
(order) => {
  const g = __game;
  const p = g.players[0];
  const dt = 1/30;
  g.sound.update = () => {}; g.sound.play = () => {}; g.hud.update = () => {};
  const legacy = g.settings.controlScheme === 'legacy';
  let steps = 0, picks = 0, guard = 0;
  function steer() {
    const s = p.ship;
    let tx = g.mapGen.map.center.x, ty = g.mapGen.map.center.y, best = 1e18;
    // 两方案共用同一条走位脚本（朝最近经验球 + 贴边拉回）。
    // B 的“转向扫射”由玩家用同一条走位把船头扫过鱼群；脚本不额外替 B 瞄准（避免把转向优势写进脚本）。
    if (best >= 0) for (const o of g.xpOrbs) {
      const d = (o.x - s.x) ** 2 + (o.y - s.y) ** 2;
      if (d < best) { best = d; tx = o.x; ty = o.y; }
    }
    let dx = tx - s.x, dy = ty - s.y;
    if (s.x < 260) dx += 500;
    if (s.x > g.mapGen.map.width - 260) dx -= 500;
    if (s.y < 260) dy += 500;
    if (s.y > g.mapGen.map.height - 260) dy -= 500;
    const m = Math.hypot(dx, dy) || 1;
    g.input.channels[p.id] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: p.id, touchId: null };
  }
  function nearestThreat(maxD) {
    const s = p.ship; let best = null, bd = maxD * maxD;
    for (const f of g.fishSchool.fishes) {
      if (f.dead) continue;
      const d = (f.x - s.x) ** 2 + (f.y - s.y) ** 2;
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }
  function pick() {
    const chs = g.levelup.choices || [];
    if (!chs.length) return false;
    let best = 0, br = 1e9;
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i]; const id = c.id || c.kind || '';
      const r = c.evolve ? -10 : (order[id] !== undefined ? order[id] : 50);
      if (r < br) { br = r; best = i; }
    }
    g._pickChoice(best); picks++;
    return true;
  }
  while (!g.finished && steps < 260 * 30 && g.director.time < 195) {
    if (g.levelup && g.levelup.active) {
      if (!pick()) { guard++; if (guard > 30) break; }
      continue;
    }
    steer();
    // 冲刺策略：两方案相同（最近威胁 150px 内且冷却好）
    if (p.actions.dashCd <= 0 && nearestThreat(150)) g._tryDash(p);
    // 蓄力策略：A（旧）= 按住并 360° 拖动瞄准最近鱼；B（新）= 无输入，自动充能沿船头射出
    if (legacy) {
      if (!p.actions.charging && p.actions.chargeCd <= 0) {
        p.actions.startCharge(p, 0, 0, 1);
        p.actions.aimManual = false;
      }
      if (p.actions.charging) {
        const tgt = nearestThreat(560);
        if (tgt) {
          p.actions.aimAngle = Math.atan2(tgt.y - p.ship.y, tgt.x - p.ship.x);
          p.actions.aimManual = true;
        }
        if (p.actions.chargeT >= 1.15) p.actions.releaseCharge(g, p, 1);
      }
    }
    // 大招策略：两方案相同（近身鱼群 >=5 或 BOSS 近身）
    if (p.skill && p.skill.cd <= 0) {
      let near = 0;
      for (const f of g.fishSchool.fishes) {
        if (!f.dead && (f.x - p.ship.x) ** 2 + (f.y - p.ship.y) ** 2 < 320 * 320) near++;
      }
      const bossNear = g.boss && g.boss.active && Math.hypot(g.boss.x - p.ship.x, g.boss.y - p.ship.y) < 380;
      if (near >= 5 || bossNear) g._castSkill(p);
    }
    g.update(dt);
    steps++;
  }
  const pend = g._pending || {};
  return {
    finished: g.finished, scene: g.scene,
    win: !!pend.win, time: +(pend.time ?? g.director.time).toFixed(2),
    kills: pend.kills ?? g.director.totalKills,
    level: pend.level ?? g.director.level,
    hp: +Math.max(0, p.ship.hp).toFixed(1),
    cause: pend.cause || '',
    dash: p.actions.stats.dash,
    chargeShots: p.actions.stats.chargeShots,
    chargeHits: p.actions.stats.chargeHits,
    chargeKills: p.actions.stats.chargeKills,
    picks, steps, map: g.mapGen.map.styleId,
  };
}
"""


def start_server():
    last = None
    for _ in range(20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        proc = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
            cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        url = f"http://127.0.0.1:{port}/preview.html"
        for _ in range(80):
            if proc.poll() is not None:
                last = f"exit {proc.returncode}"
                break
            try:
                with urllib.request.urlopen(url, timeout=0.5) as r:
                    if r.status == 200:
                        return proc, url
            except Exception as e:
                last = e
            time.sleep(0.05)
        proc.terminate()
        try:
            proc.wait(timeout=2)
        except Exception:
            proc.kill()
    raise RuntimeError(f"server failed: {last}")


class Collector:
    def __init__(self):
        self.errors = []

    def attach(self, page, label):
        page.on("console", lambda m: self.errors.append({"label": label, "kind": "console", "text": m.text})
                if m.type == "error" else None)
        page.on("pageerror", lambda e: self.errors.append({"label": label, "kind": "pageerror", "text": str(e)}))
        page.on("response", lambda r: self.errors.append({"label": label, "kind": "http", "text": f"{r.status} {r.url}"})
                if r.status >= 400 else None)


def open_page(browser, base, vp, controls="streamlined", seed="scan0", record_video_dir=None, col=None, label="page"):
    kw = {"viewport": {"width": vp[0], "height": vp[1]}}
    if record_video_dir:
        kw["record_video_dir"] = str(record_video_dir)
        kw["record_video_size"] = {"width": vp[0], "height": vp[1]}
    ctx = browser.new_context(**kw)
    page = ctx.new_page()
    page.set_default_timeout(60000)
    if col is not None:
        col.attach(page, label)
    page.goto(f"{base}?controls={controls}&seed={seed}&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=45000, polling=100)
    return ctx, page


START_RUN_JS = """(opts) => {
  const g = __game;
  const o = opts || {};
  if (o.pause) g.running = false;
  if (o.mode) {
    const mi = g.menu.modes.findIndex((m) => m.id === o.mode);
    if (mi >= 0) g.menu.selectedMode = mi;
  }
  g.menu.showCodex = false;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 800 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false;
    g._startRunNow();
  }
  if (o.invincible) {
    for (const p of g.players) { p.ship.invincible = 99999; p.ship.hp = p.ship.maxHp; }
  }
  if (o.noLevel) {
    for (const p of g.players) { p.xp = 0; p.nextXp = 1e9; p.pendingLevels = 0; }
  }
  if (o.fast) { g.sound.update = () => {}; g.sound.play = () => {}; g.hud.update = () => {}; }
  for (const p of g.players) { p.pendingLevels = 0; }
  g._pendingLevels = 0;
  if (g.levelup && g.levelup.active) g.levelup.close();
  if (o.update !== false) g.update(1 / 30);
  return {
    scheme: g.settings.controlScheme, scene: g.scene, players: g.players.length,
    viewW: g.viewW, viewH: g.viewH, safe: g.safe,
  };
}"""


# ───────────────────────── 布局 + 触控 ─────────────────────────
def geometry_js():
    return """() => {
      const g = __game;
      const sa = g.safe || { top: 0, left: 0, right: 0, bottom: 0 };
      const sw = Math.max(160, g.viewW - (sa.left || 0) - (sa.right || 0));
      const sh = Math.max(160, g.viewH - (sa.top || 0) - (sa.bottom || 0));
      const count = g.players.length;
      const zones = (g.input.zones || []).map((z) => ({ kind: z.kind, pid: z.playerId, x: z.x, y: z.y, r: z.r }));
      const rescue = (g.input.actionButtons || []).filter(Boolean).map((b, i) => ({ kind: 'rescue', pid: i, x: b.x, y: b.y, r: b.r }));
      const skills = [];
      for (let i = 0; i < count; i++) {
        const sb = g.hud.skillButton(sw, sh, i, count);
        skills.push({ kind: 'skill', pid: i, x: sb.x + (sa.left || 0), y: sb.y + (sa.top || 0), r: sb.r });
      }
      const legacy = g.settings.controlScheme === 'legacy';
      const all = [...zones.filter((z) => z.kind !== 'skill'), ...skills, ...rescue];
      for (const b of all) {
        // 触控命中半径：zone 在 Input._zoneAt 里 +6；旧方案技能走 HUD hitSkill 的 +10；救援为 r
        b.hitR = b.kind === 'rescue' ? b.r : (legacy && b.kind === 'skill' ? b.r + 10 : b.r + 6);
      }
      // 血条区域（与 hud 绘制口径一致；用于检查按键不与血条重叠）
      const hpRects = [];
      if (count > 1) {
        hpRects.push({ x: 18, y: 16, w: 154, h: 16, who: 'P1-hp' });
        hpRects.push({ x: g.viewW - 176, y: 16, w: 154, h: 16, who: 'P2-hp' });
      } else {
        const rc = g.hud._rightColumn(sw, sh);
        const portrait = rc.portrait;
        const bx = portrait ? 16 : 20;
        const bw = portrait ? Math.max(96, rc.panelX - bx - 8) : 180;
        hpRects.push({ x: bx, y: rc.top, w: bw, h: 16, who: 'P1-hp' });
      }
      return {
        scheme: g.settings.controlScheme, count, viewW: g.viewW, viewH: g.viewH,
        buttons: all, hpRects,
      };
    }"""


def check_geometry(geo):
    vw, vh = geo["viewW"], geo["viewH"]
    btns = geo["buttons"]
    issues = []
    for b in btns:
        if b["x"] - b["r"] < -0.01 or b["x"] + b["r"] > vw + 0.01 or b["y"] - b["r"] < -0.01 or b["y"] + b["r"] > vh + 0.01:
            issues.append(f"OOB {b}")
        lw = 88 if b["kind"] == "skill" else (54 if b["kind"] in ("dash", "charge") else 0)
        if lw and (b["x"] - lw / 2 < -0.51 or b["x"] + lw / 2 > vw + 0.51):
            issues.append(f"LABEL_OOB {b['kind']} pid={b['pid']} x={b['x']:.1f} labelW={lw}")
        if lw and b["y"] + b["r"] + 22 > vh + 0.5:
            issues.append(f"LABEL_BOTTOM_OOB {b['kind']} pid={b['pid']} y={b['y']:.1f}")
    for i in range(len(btns)):
        for j in range(i + 1, len(btns)):
            a, c = btns[i], btns[j]
            d = math.hypot(a["x"] - c["x"], a["y"] - c["y"])
            if d < a["hitR"] + c["hitR"] - 0.01:
                issues.append(f"HIT_OVERLAP {a['kind']}#{a['pid']} vs {c['kind']}#{c['pid']} d={d:.1f} need={a['hitR'] + c['hitR']:.1f}")
    for b in btns:
        for h in geo["hpRects"]:
            # circle vs axis-aligned rect
            nx = max(h["x"], min(b["x"], h["x"] + h["w"]))
            ny = max(h["y"], min(b["y"], h["y"] + h["h"]))
            if math.hypot(b["x"] - nx, b["y"] - ny) < b["hitR"] - 0.01:
                issues.append(f"HUD_OVERLAP {b['kind']}#{b['pid']} vs {h['who']}")
    return {"issues": issues, "pass": len(issues) == 0}


def test_touch_viewport(browser, base, vw, vh, col, screens_dir, out):
    """三视口：布局检查 + 新操作（B）20 连操作 + 双击取消 + 自动充能 + 旧操作 A 双击/hold 对照。"""
    entry = {"viewport": f"{vw}x{vh}", "layouts": [], "touch_reliability": {}, "double_tap": {}, "charge": {}}
    # 布局（两方案 × 单/双人）
    for scheme in SCHEMES:
        for mode in ("solo", "coop"):
            ctx, page = open_page(browser, base, (vw, vh), scheme, "scan0", col=col, label=f"layout-{vw}x{vh}-{scheme}-{mode}")
            page.evaluate(START_RUN_JS, {"mode": mode, "invincible": True, "fast": True, "pause": True})
            geo = page.evaluate(geometry_js())
            chk = check_geometry(geo)
            entry["layouts"].append({
                "viewport": f"{vw}x{vh}", "scheme": scheme, "mode": mode,
                "buttons": [{"kind": b["kind"], "pid": b["pid"], "x": round(b["x"], 1), "y": round(b["y"], 1), "r": b["r"], "hitR": b["hitR"]} for b in geo["buttons"]],
                "hpRects": geo["hpRects"], "issues": chk["issues"], "pass": chk["pass"],
            })
            if mode == "solo":
                page.evaluate("() => { const g=__game; g.render(); }")
                name = f"{vw}x{vh}_{scheme}_solo_hud.png"
                page.screenshot(path=str(screens_dir / name))
            elif mode == "coop" and scheme == "streamlined":
                page.evaluate("() => { const g=__game; g.render(); }")
                page.screenshot(path=str(screens_dir / f"{vw}x{vh}_streamlined_coop_hud.png"))
            ctx.close()

    # 新操作 B 触控可靠性（真实 pointer 事件 → preview tt 垫片 → Input；暂停 rAF 后手动步进，避免无头软件渲染掉帧）
    ctx, page = open_page(browser, base, (vw, vh), "streamlined", "scan0", col=col, label=f"touch-{vw}x{vh}")
    page.evaluate(START_RUN_JS, {"invincible": True, "fast": True, "noLevel": True, "pause": True})
    page.evaluate("""() => {
      const g = __game, p = g.players[0];
      g.sound.update = () => {}; g.sound.play = () => {}; g.hud.update = () => {};
      window.__step = (n) => { for (let i = 0; i < n; i++) { const gg = __game; for (const q of gg.players) { q.pendingLevels = 0; q.ship.invincible = 99999; } gg._pendingLevels = 0; if (gg.levelup && gg.levelup.active) gg.levelup.close(); gg.update(1/30); } };
    }""")
    geo = page.evaluate(geometry_js())
    btns = {b["kind"]: b for b in geo["buttons"] if b["pid"] == 0}
    dash_xy = (btns["dash"]["x"], btns["dash"]["y"])
    skill_xy = (btns["skill"]["x"], btns["skill"]["y"])
    ops = []
    dirs = [(0.8, -0.6), (-0.8, -0.6), (0.8, 0.6), (-0.8, 0.6), (1, 0),
            (-1, 0), (0, 1), (0, -1), (0.7, 0.7), (-0.7, 0.7)]
    joy = (vw * 0.30, vh * 0.44)
    for i in range(20):
        kind = "joystick" if i < 10 else ("dash" if i < 15 else "skill")
        if kind == "joystick":
            dx, dy = dirs[i]
            page.mouse.move(joy[0], joy[1])
            page.mouse.down()
            page.mouse.move(joy[0] + dx * 70, joy[1] + dy * 70, steps=3)
            mid = page.evaluate("""() => { const g=__game; window.__step(5); const ch=g.input.channel(0);
              return {active:ch.active, dx:ch.dx, dy:ch.dy, mag:ch.mag}; }""")
            page.mouse.up()
            after = page.evaluate("() => { const g=__game; window.__step(2); const ch=g.input.channel(0); return {active:ch.active, mag:ch.mag}; }")
            ok = (mid["active"] and mid["mag"] > 0.15 and
                  mid["dx"] * dx + mid["dy"] * dy > 0.5 and not after["active"])
            ops.append({"i": i + 1, "kind": kind, "dir": [dx, dy], "ok": bool(ok),
                        "channel": {k: round(mid[k], 2) for k in ("dx", "dy", "mag")},
                        "released": not after["active"]})
        elif kind == "dash":
            page.evaluate("() => { const p=__game.players[0]; p.actions.dashCd=0; window.__b=JSON.parse(JSON.stringify(p.actions.stats)); }")
            page.mouse.click(dash_xy[0], dash_xy[1])
            got = page.evaluate("() => { const g=__game,p=g.players[0]; window.__step(2); return {dash:p.actions.stats.dash-window.__b.dash, cd:+p.actions.dashCd.toFixed(2)}; }")
            ops.append({"i": i + 1, "kind": kind, "ok": got["dash"] == 1, "delta": got["dash"], "cd": got["cd"]})
        else:
            page.evaluate("() => { const p=__game.players[0]; p.skill.cd=0; }")
            page.mouse.click(skill_xy[0], skill_xy[1])
            got = page.evaluate("() => { const g=__game,p=g.players[0]; window.__step(2); return {cd:+p.skill.cd.toFixed(2), castT:+p.skill.castT.toFixed(2)}; }")
            ops.append({"i": i + 1, "kind": kind, "ok": got["cd"] > 25, "cd": got["cd"]})
    # 用真实 pointer 事件补测 5 次冲刺 + 5 次技能（验证浏览器 pointer → tt 垫片链路，而非仅内部事件）
    for i in range(10):
        kind = "dash" if i < 5 else "skill"
        if kind == "dash":
            page.evaluate("() => { const p=__game.players[0]; p.actions.dashCd=0; window.__b=JSON.parse(JSON.stringify(p.actions.stats)); }")
            page.mouse.click(dash_xy[0], dash_xy[1])
            got = page.evaluate("() => { const g=__game,p=g.players[0]; window.__step(2); return {dash:p.actions.stats.dash-window.__b.dash}; }")
            ops.append({"i": 21 + i, "kind": "dash_pointer", "ok": got["dash"] == 1, "delta": got["dash"]})
        else:
            page.evaluate("() => { const p=__game.players[0]; p.skill.cd=0; }")
            page.mouse.click(skill_xy[0], skill_xy[1])
            got = page.evaluate("() => { const g=__game,p=g.players[0]; window.__step(2); return {cd:+p.skill.cd.toFixed(2)}; }")
            ops.append({"i": 21 + i, "kind": "skill_pointer", "ok": got["cd"] > 25, "cd": got["cd"]})
    ok_count = sum(1 for o in ops if o["ok"])
    entry["touch_reliability"] = {"total": len(ops), "ok": ok_count, "lost": len(ops) - ok_count, "ops": ops}

    # 双击取消：新方案双击空海不应触发冲刺；旧方案应触发
    page.evaluate("() => { const p=__game.players[0]; p.actions.dashCd=0; window.__db=JSON.parse(JSON.stringify(p.actions.stats)); }")
    empty = (vw * 0.52, vh * 0.35)
    for _ in range(2):
        page.mouse.click(empty[0], empty[1])
        page.wait_for_timeout(70)
    new_d = page.evaluate("() => { window.__step(3); return __game.players[0].actions.stats.dash - window.__db.dash; }")
    # 自动充能：不给任何输入，步进 3.0s 应至少发射 1 发穿甲炮
    auto = page.evaluate("""() => { const g=__game,p=g.players[0]; p.actions.autoCharge=0; p.actions.autoCd=0; const b=p.actions.stats.chargeShots;
      window.__step(90);
      return {shots:p.actions.stats.chargeShots-b, auto:+p.actions.autoCharge.toFixed(2)}; }""")
    auto_shots = auto["shots"]
    page.evaluate("() => { __game.render(); }")
    page.screenshot(path=str(screens_dir / f"{vw}x{vh}_streamlined_charge_ring.png"))
    ctx.close()
    # 旧方案对照：双击冲刺 + 按住蓄力松开发射
    ctx, page = open_page(browser, base, (vw, vh), "legacy", "scan0", col=col, label=f"legacy-dbl-{vw}x{vh}")
    page.evaluate(START_RUN_JS, {"invincible": True, "fast": True, "noLevel": True, "pause": True})
    page.evaluate("""() => { const g=__game,p=g.players[0]; g.sound.update=()=>{}; g.sound.play=()=>{}; g.hud.update=()=>{};
      window.__step=(n)=>{ for(let i=0;i<n;i++){ const gg=__game; for(const q of gg.players){q.pendingLevels=0;q.ship.invincible=99999;} gg._pendingLevels=0; if(gg.levelup&&gg.levelup.active) gg.levelup.close(); gg.update(1/30); } };
      window.__db={dash:p.actions.stats.dash}; }""")
    for _ in range(2):
        page.mouse.click(empty[0], empty[1])
        page.wait_for_timeout(70)
    old_d = page.evaluate("() => { window.__step(3); return __game.players[0].actions.stats.dash - window.__db.dash; }")
    geo2 = page.evaluate(geometry_js())
    chg = next(b for b in geo2["buttons"] if b["kind"] == "charge" and b["pid"] == 0)
    page.evaluate("() => { const p=__game.players[0]; p.actions.chargeCd=0; window.__cs=p.actions.stats.chargeShots; }")
    page.mouse.move(chg["x"], chg["y"])
    page.mouse.down()
    page.mouse.move(chg["x"] + 30, chg["y"] - 30, steps=3)
    page.evaluate("() => window.__step(41)")
    page.mouse.up()
    old_shots = page.evaluate("() => { window.__step(3); return __game.players[0].actions.stats.chargeShots - window.__cs; }")
    ctx.close()
    entry["double_tap"] = {"streamlined_dash": new_d, "legacy_dash": old_d,
                           "streamlined_removed": new_d == 0, "legacy_kept": old_d == 1}
    entry["charge"] = {"streamlined_auto_shots_3s": auto_shots, "legacy_hold_release_shots": old_shots,
                       "streamlined_auto_ok": auto_shots >= 1, "legacy_hold_ok": old_shots >= 1}
    out.append(entry)
    return entry


# ───────────────────────── 键盘 / 手柄 / 暂停 ─────────────────────────
def test_keys_pad_pause(browser, base, col, out):
    entry = {"keyboard": {}, "gamepad": {}, "pause_background": {}, "coop_pad_ownership": {}}
    # 键盘（1280×720，手动推进保证确定性）
    ctx, page = open_page(browser, base, (1280, 720), "streamlined", "scan0", col=col, label="keyboard")
    page.evaluate(START_RUN_JS, {"invincible": True, "fast": True, "noLevel": True, "pause": True, "update": False})
    page.evaluate("() => { const g=__game; g.update(1/30); }")
    # 读通道 + 推进若干帧
    def kb_state():
        return page.evaluate("""() => { const g=__game,p=g.players[0];
          for (let i=0;i<4;i++) g.update(1/30);
          const ch=g.input.channel(0);
          return { active:ch.active, dx:+ch.dx.toFixed(2), dy:+ch.dy.toFixed(2), mag:+ch.mag.toFixed(2),
                   altEnabled:g.input.alt.enabled, keys:[...g.input.alt.keys], src:g.input.lastAltSource }; }""")
    dirs_kb = [("KeyW", 0, -1), ("KeyS", 0, 1), ("KeyA", -1, 0), ("KeyD", 1, 0),
               ("ArrowUp", 0, -1), ("ArrowLeft", -1, 0)]
    kb_ops = []
    # 20 连操作：6 次方向按下/抬起检查 + 7 次冲刺 + 7 次技能
    for idx, (key, ex, ey) in enumerate(dirs_kb):
        page.keyboard.down(key)
        st = kb_state()
        ok = st["active"] and st["dx"] * ex + st["dy"] * ey > 0.5 and st["mag"] > 0.5
        page.keyboard.up(key)
        st2 = kb_state()
        ok = ok and not st2["active"] and len(st2["keys"]) == 0
        kb_ops.append({"i": len(kb_ops) + 1, "kind": "move", "key": key, "ok": bool(ok), "state": st})
    for idx in range(7):
        page.evaluate("() => { const p=__game.players[0]; p.actions.dashCd=0; window.__b=JSON.parse(JSON.stringify(p.actions.stats)); }")
        page.keyboard.press("Space" if idx % 2 == 0 else "KeyJ")
        st = page.evaluate("() => { const g=__game,p=g.players[0]; g.update(1/30); return {dash:p.actions.stats.dash-window.__b.dash}; }")
        kb_ops.append({"i": len(kb_ops) + 1, "kind": "dash", "key": "Space" if idx % 2 == 0 else "KeyJ",
                       "ok": st["dash"] == 1, "delta": st["dash"]})
    for idx in range(7):
        page.evaluate("() => { const p=__game.players[0]; p.skill.cd=0; }")
        page.keyboard.press("KeyK" if idx % 2 == 0 else "KeyE")
        st = page.evaluate("() => { const g=__game,p=g.players[0]; g.update(1/30); return {cd:+p.skill.cd.toFixed(2)}; }")
        kb_ops.append({"i": len(kb_ops) + 1, "kind": "skill", "key": "KeyK" if idx % 2 == 0 else "KeyE",
                       "ok": st["cd"] > 25, "cd": st["cd"]})
    kb_ok = sum(1 for o in kb_ops if o["ok"])
    # 窗口失焦清空
    page.keyboard.down("KeyW")
    kb_state()
    page.evaluate("() => window.dispatchEvent(new Event('blur'))")
    blur_st = page.evaluate("() => { const g=__game,p=g.players[0]; for(let i=0;i<3;i++) g.update(1/30); const ch=g.input.channel(0); return {active:ch.active, mag:ch.mag, keys:[...g.input.alt.keys]}; }")
    page.keyboard.up("KeyW")
    entry["keyboard"] = {
        "total": len(kb_ops), "ok": kb_ok, "lost": len(kb_ops) - kb_ok, "ops": kb_ops,
        "blur_clears": {"active": blur_st["active"], "mag": blur_st["mag"], "keys": blur_st["keys"],
                        "pass": not blur_st["active"] and len(blur_st["keys"]) == 0},
    }
    ctx.close()

    # 手柄（无实体手柄环境：注入标准 Gamepad 状态验证同一映射代码路径，报告如实标注 synthetic）
    ctx, page = open_page(browser, base, (1280, 720), "streamlined", "scan0", col=col, label="gamepad")
    page.evaluate(START_RUN_JS, {"invincible": True, "fast": True, "noLevel": True, "pause": True, "update": False})
    page.evaluate("""() => {
      const mk = () => ({ axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) });
      window.__pads = [mk(), mk()];
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__pads });
      __game.update(1/30);
    }""")
    gp_ops = []
    # 6 次方向 + 7 次冲刺(A) + 7 次技能(B)
    for dx, dy in [(1, 0), (-1, 0), (0, 1), (0, -1), (0.7, -0.7), (-0.7, 0.7)]:
        st = page.evaluate("""([dx,dy]) => { const g=__game; const p0=window.__pads[0];
          p0.axes=[dx,dy]; g.update(1/30); g.update(1/30);
          const ch=g.input.channel(0);
          const out={active:ch.active, dx:+ch.dx.toFixed(2), dy:+ch.dy.toFixed(2), mag:+ch.mag.toFixed(2), pads:g.input.alt.padConnected, src:g.input.lastAltSource};
          p0.axes=[0,0]; g.update(1/30);
          const ch2=g.input.channel(0); out.after=ch2.active;
          return out; }""", [dx, dy])
        ok = st["active"] and st["dx"] * dx + st["dy"] * dy > 0.5 and (not st["after"])
        gp_ops.append({"i": len(gp_ops) + 1, "kind": "move", "dir": [dx, dy], "ok": bool(ok), "state": st})
    for idx in range(7):
        st = page.evaluate("""(btn) => { const g=__game,p=g.players[0]; p.actions.dashCd=0;
          const p0=window.__pads[0]; p0.buttons[btn].pressed=true; p0.buttons[btn].value=1; g.update(1/30);
          p0.buttons[btn].pressed=false; p0.buttons[btn].value=0; g.update(1/30);
          return {cd:+p.actions.dashCd.toFixed(2), en:g.input.alt.enabled, scene:g.scene, lv:!!(g.levelup&&g.levelup.active),
                  alive:!p.wreck&&p.ship.hp>0, fin:g.finished, prev:JSON.parse(JSON.stringify(g.input.alt._padPrev))}; }""", 0 if idx % 2 == 0 else 7)
        gp_ops.append({"i": len(gp_ops) + 1, "kind": "dash", "button": 0 if idx % 2 == 0 else 7,
                       "ok": st["cd"] > 2.5, "cd": st["cd"], "dbg": st if st["cd"] <= 2.5 else None})
    for idx in range(7):
        st = page.evaluate("""(btn) => { const g=__game,p=g.players[0]; p.skill.cd=0;
          const p0=window.__pads[0]; p0.buttons[btn].pressed=true; p0.buttons[btn].value=1; g.update(1/30);
          p0.buttons[btn].pressed=false; p0.buttons[btn].value=0; g.update(1/30);
          return {cd:+p.skill.cd.toFixed(2), en:g.input.alt.enabled, scene:g.scene, lv:!!(g.levelup&&g.levelup.active),
                  alive:!p.wreck&&p.ship.hp>0, fin:g.finished, prev:JSON.parse(JSON.stringify(g.input.alt._padPrev))}; }""", 1 if idx % 2 == 0 else 2)
        gp_ops.append({"i": len(gp_ops) + 1, "kind": "skill", "button": 1 if idx % 2 == 0 else 2,
                       "ok": st["cd"] > 25, "cd": st["cd"], "dbg": st if st["cd"] <= 25 else None})
    gp_ok = sum(1 for o in gp_ops if o["ok"])
    entry["gamepad"] = {
        "mode": "synthetic_gamepad_api_injection", "physical_hardware": "BLOCKED (CI 无实体手柄)",
        "total": len(gp_ops), "ok": gp_ok, "lost": len(gp_ops) - gp_ok, "ops": gp_ops,
    }
    ctx.close()

    # 双人手柄归属：pad0 → P1，pad1 → P2
    ctx, page = open_page(browser, base, (1280, 720), "streamlined", "scan0", col=col, label="gamepad-coop")
    page.evaluate(START_RUN_JS, {"mode": "coop", "invincible": True, "fast": True, "noLevel": True, "pause": True, "update": False})
    owner = page.evaluate("""() => {
      const g=__game;
      const mk = () => ({ axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) });
      window.__pads = [mk(), mk()];
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__pads });
      g.update(1/30);
      window.__pads[0].axes=[1,0]; g.update(1/30); g.update(1/30);
      const c0={active:g.input.channel(0).active, dx:+g.input.channel(0).dx.toFixed(2), dy:+g.input.channel(0).dy.toFixed(2)};
      const c1={active:g.input.channel(1).active, dx:+g.input.channel(1).dx.toFixed(2), dy:+g.input.channel(1).dy.toFixed(2)};
      window.__pads[0].axes=[0,0]; window.__pads[1].axes=[0,-1]; g.update(1/30); g.update(1/30);
      const c1b={active:g.input.channel(1).active, dx:+g.input.channel(1).dx.toFixed(2), dy:+g.input.channel(1).dy.toFixed(2)};
      const c0b={active:g.input.channel(0).active, dx:+g.input.channel(0).dx.toFixed(2), dy:+g.input.channel(0).dy.toFixed(2)};
      window.__pads[1].axes=[0,0]; g.update(1/30);
      // pad1 技能键应只消耗 P2 技能冷却
      const p1=g.players[1], p0=g.players[0];
      p0.skill.cd=0; p1.skill.cd=0;
      window.__pads[1].buttons[1].pressed=true; g.update(1/30);
      window.__pads[1].buttons[1].pressed=false; g.update(1/30);
      return {p1_only:c0, p1_idle:c1, p2_only:c1b, p2_idle:c0b, cd0:+p0.skill.cd.toFixed(2), cd1:+p1.skill.cd.toFixed(2),
              zones:(g.input.zones||[]).map(z=>({kind:z.kind,pid:z.playerId,x:Math.round(z.x)}))};
    }""")
    entry["coop_pad_ownership"] = owner
    ctx.close()

    # 暂停 / 恢复 / 切后台：触控 + 键盘 + 旧方案蓄力不残留
    for scheme in SCHEMES:
        ctx, page = open_page(browser, base, (390, 844), scheme, "scan0", col=col, label=f"pause-{scheme}")
        page.evaluate(START_RUN_JS, {"invincible": True, "fast": True, "noLevel": True})
        page.evaluate("() => { const g=__game; g.sound.update=()=>{}; g.sound.play=()=>{}; g.hud.update=()=>{}; }")
        geo = page.evaluate(geometry_js())
        btn_dash = next(b for b in geo["buttons"] if b["kind"] == "dash" and b["pid"] == 0)
        btn_chg = next((b for b in geo["buttons"] if b["kind"] == "charge" and b["pid"] == 0), None)
        joy = (90, 420)
        def press_hold():
            if scheme == "legacy" and btn_chg:
                page.mouse.move(btn_chg["x"], btn_chg["y"]); page.mouse.down()
                page.mouse.move(btn_chg["x"] + 20, btn_chg["y"] - 20, steps=2)
            else:
                page.mouse.move(joy[0], joy[1]); page.mouse.down(); page.mouse.move(joy[0] + 50, joy[1] - 40, steps=3)
        press_hold()
        page.keyboard.down("KeyW")
        page.wait_for_timeout(220)
        before_hide = page.evaluate("() => { const g=__game; for(const q of g.players){q.pendingLevels=0;q.nextXp=1e9;} g._pendingLevels=0; if(g.levelup&&g.levelup.active)g.levelup.close(); g.update(1/30); return {ch:g.input.channel(0).active, keys:[...g.input.alt.keys], charging:g.players[0].actions.charging}; }")
        page.evaluate("() => window.__emitHide()")
        page.wait_for_timeout(120)
        after_hide = page.evaluate("() => { const g=__game; const ch=g.input.channel(0); return {hidden:g._hidden, active:ch.active, mag:ch.mag, keys:[...g.input.alt.keys], charging:g.players[0].actions.charging}; }")
        page.mouse.up(); page.keyboard.up("KeyW")
        page.evaluate("() => window.__emitShow()")
        page.wait_for_timeout(160)
        after_show = page.evaluate("() => { const g=__game; g.update(1/30); const ch=g.input.channel(0); return {hidden:g._hidden, active:ch.active, mag:ch.mag, keys:[...g.input.alt.keys], charging:g.players[0].actions.charging}; }")
        # 恢复后新输入应正常
        page.mouse.move(joy[0], joy[1]); page.mouse.down(); page.mouse.move(joy[0] + 50, joy[1], steps=3)
        page.wait_for_timeout(120)
        recovery = page.evaluate("() => { const g=__game; g.update(1/30); const ch=g.input.channel(0); return {active:ch.active, mag:+ch.mag.toFixed(2)}; }")
        page.mouse.up()
        # 升级面板暂停：按住摇杆/蓄力 + 键盘 → 弹面板 → 输入清空；关闭后无残留
        press_hold()
        page.keyboard.down("KeyD")
        page.wait_for_timeout(120)
        lv = page.evaluate("""() => { const g=__game,p=g.players[0];
          p.pendingLevels=1; g._pendingLevels=1; g.director.time=5.85;
          for (let i=0;i<12 && !(g.levelup && g.levelup.active); i++) g.update(1/30);
          const open = !!(g.levelup && g.levelup.active);
          const ch=g.input.channel(0);
          const st={open, active:ch.active, mag:ch.mag, keys:[...g.input.alt.keys], charging:p.actions.charging};
          if (open) { try { g._pickChoice(0); } catch(e) { g.levelup.close(); } }
          for (let i=0;i<20 && g.levelup && g.levelup.active; i++) { try { g._pickChoice(0); } catch(e) { g.levelup.close(); } }
          g.update(1/30);
          const ch2=g.input.channel(0);
          st.after={active:ch2.active, mag:ch2.mag, keys:[...g.input.alt.keys], charging:p.actions.charging, lv:!!(g.levelup && g.levelup.active)};
          return st; }""")
        page.mouse.up(); page.keyboard.up("KeyD")
        entry["pause_background"][scheme] = {
            "before_hide": before_hide, "after_hide": after_hide, "after_show": after_show,
            "recovery_new_input": recovery, "levelup_pause": lv,
            "pass": (after_hide["hidden"] and not after_hide["active"] and len(after_hide["keys"]) == 0 and
                     not after_hide["charging"] and not after_show["active"] and
                     len(after_show["keys"]) == 0 and not after_show["charging"] and
                     recovery["active"] and lv["open"] and not lv["active"] and
                     len(lv["keys"]) == 0 and not lv["charging"] and not lv["after"]["active"] and
                     len(lv["after"]["keys"]) == 0 and not lv["after"]["charging"]),
        }
        ctx.close()
    out.append(entry)
    return entry


# ───────────────────────── A/B 同种子模拟 ─────────────────────────
def test_ab_sim(browser, base, col, out):
    rows = []
    for scheme in SCHEMES:
        for seed in SEEDS:
            ctx, page = open_page(browser, base, (960, 540), scheme, seed, col=col, label=f"sim-{scheme}-{seed}")
            page.evaluate(START_RUN_JS, {"fast": True, "pause": True, "update": False})
            r = page.evaluate(SIM_JS, ORDER)
            r["scheme"] = scheme
            r["seed"] = seed
            rows.append(r)
            ctx.close()
            if len(rows) % 10 == 0:
                print(f"  sim {len(rows)}/{len(SEEDS) * 2} ...", flush=True)
    # 汇总
    summary = {}
    for sc in SCHEMES:
        rs = [r for r in rows if r["scheme"] == sc]
        summary[sc] = {
            "n": len(rs),
            "wins": sum(1 for r in rs if r["win"]),
            "winrate": round(sum(1 for r in rs if r["win"]) / len(rs), 3),
            "avg_time": round(statistics.mean(r["time"] for r in rs), 2),
            "median_time": round(statistics.median(r["time"] for r in rs), 2),
            "avg_kills": round(statistics.mean(r["kills"] for r in rs), 1),
            "avg_level": round(statistics.mean(r["level"] for r in rs), 2),
            "avg_hp_end": round(statistics.mean(r["hp"] for r in rs), 1),
            "dash_total": sum(r["dash"] for r in rs),
            "charge_shots": sum(r["chargeShots"] for r in rs),
            "charge_hits": sum(r["chargeHits"] for r in rs),
            "charge_kills": sum(r["chargeKills"] for r in rs),
            "maps": sorted(set(r["map"] for r in rs)),
        }
    # 同种子配对差（B - A）
    paired = []
    for seed in SEEDS:
        a = next((r for r in rows if r["seed"] == seed and r["scheme"] == "legacy"), None)
        b = next((r for r in rows if r["seed"] == seed and r["scheme"] == "streamlined"), None)
        if a and b:
            paired.append({"seed": seed, "map": a["map"], "win_a": a["win"], "win_b": b["win"],
                           "dt": round(b["time"] - a["time"], 2), "dk": b["kills"] - a["kills"],
                           "dlv": b["level"] - a["level"]})
    agg = {
        "seeds": len(SEEDS), "policy": "同种子同走位脚本（朝最近经验球+贴边拉回）；冲刺/大招策略相同；A 旧操作=按住蓄力并 360° 瞄准最近鱼；B 新操作=自动充能沿船头自动发射；无自动瞄准；禁用音效/HUD 更新；等级三选一按固定优先级。",
        "summary": summary,
        "paired": {
            "n": len(paired),
            "both_win": sum(1 for p in paired if p["win_a"] and p["win_b"]),
            "a_only_win": sum(1 for p in paired if p["win_a"] and not p["win_b"]),
            "b_only_win": sum(1 for p in paired if not p["win_a"] and p["win_b"]),
            "mean_dt": round(statistics.mean(p["dt"] for p in paired), 2),
            "median_dt": round(statistics.median(p["dt"] for p in paired), 2),
            "mean_dk": round(statistics.mean(p["dk"] for p in paired), 1),
            "median_dk": round(statistics.median(p["dk"] for p in paired), 1),
        },
        "rows": rows,
    }
    out["ab_sim"] = agg
    return agg


# ───────────────────────── 录屏 ─────────────────────────
DRIVE_JS = """() => {
  const g = __game;
  g.running = false;
  g.sound.update = () => {}; g.sound.play = () => {}; g.hud.update = () => {};
  window.__drive = { stop: false, renders: 0 };
  const tick = () => {
    if (window.__drive.stop) return;
    const gg = __game;
    for (const q of gg.players) { q.pendingLevels = 0; q.ship.invincible = 99999; }
    gg._pendingLevels = 0;
    if (gg.levelup && gg.levelup.active) gg.levelup.close();
    gg.update(1 / 30); gg.update(1 / 30);
    gg.render();
    window.__drive.renders++;
    setTimeout(tick, 0);
  };
  setTimeout(tick, 0);
}"""


def wait_game_time(page, t, timeout=120000):
    page.wait_for_function("(t) => window.__game && window.__game.director && window.__game.director.time >= t", arg=t, timeout=timeout, polling=120)


def test_videos(browser, base, col, videos_dir, screens_dir, out):
    entries = []
    for vw, vh in VIEWS:
        ctx = browser.new_context(viewport={"width": vw, "height": vh},
                                  record_video_dir=str(videos_dir),
                                  record_video_size={"width": vw, "height": vh})
        page = ctx.new_page()
        page.set_default_timeout(60000)
        col.attach(page, f"video-{vw}x{vh}")
        page.goto(f"{base}?controls=streamlined&seed=scan0&tlm=off", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=45000, polling=100)
        page.evaluate(START_RUN_JS, {"invincible": True, "fast": True, "noLevel": True, "pause": True, "update": False})
        page.evaluate(DRIVE_JS)
        geo = page.evaluate(geometry_js())
        btns = {b["kind"]: b for b in geo["buttons"] if b["pid"] == 0}
        joy = (vw * 0.30, vh * 0.44)
        wait_game_time(page, 0.4)
        # 摇杆拖动（转向扫射）
        page.mouse.move(joy[0], joy[1])
        page.mouse.down()
        page.mouse.move(joy[0] + 70, joy[1] - 40, steps=8)
        wait_game_time(page, 2.2)
        page.mouse.move(joy[0] + 40, joy[1] + 55, steps=8)
        wait_game_time(page, 3.6)
        page.mouse.move(joy[0] - 60, joy[1] + 30, steps=8)
        wait_game_time(page, 4.6)
        page.mouse.up()
        # 冲刺（明确按钮）
        page.mouse.click(btns["dash"]["x"], btns["dash"]["y"])
        wait_game_time(page, 5.3)
        # 风暴之眼
        page.mouse.click(btns["skill"]["x"], btns["skill"]["y"])
        wait_game_time(page, 5.9)
        # 继续走位 + 自动充能穿甲炮（2.2s 周期）
        page.mouse.move(joy[0], joy[1])
        page.mouse.down()
        page.mouse.move(joy[0] + 55, joy[1] - 60, steps=6)
        wait_game_time(page, 7.6)
        page.evaluate("() => { const g=__game; g.render(); }")
        page.screenshot(path=str(screens_dir / f"{vw}x{vh}_streamlined_action.png"))
        wait_game_time(page, 8.8)
        page.mouse.move(joy[0] - 65, joy[1] + 20, steps=6)
        wait_game_time(page, 10.0)
        page.mouse.up()
        wait_game_time(page, 10.4)
        stats = page.evaluate("() => { const g=__game,p=g.players[0]; const r={dash:p.actions.stats.dash, chargeShots:p.actions.stats.chargeShots, chargeHits:p.actions.stats.chargeHits, skillCd:+p.skill.cd.toFixed(1), time:+g.director.time.toFixed(2), renders:window.__drive.renders}; window.__drive.stop=true; return r; }")
        page.wait_for_timeout(300)
        page.close()
        ctx.close()
        vids = sorted(videos_dir.glob("*.webm"), key=lambda p: p.stat().st_mtime)
        raw = vids[-1]
        target = videos_dir / f"p18-e4_{vw}x{vh}_streamlined_controls.webm"
        # 以游戏时长重定时（无头软件渲染慢于实时；按游戏时钟还原为真实节奏）
        dur = None
        try:
            pr = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(raw)], capture_output=True, text=True)
            dur = float(pr.stdout.strip())
        except Exception:
            dur = None
        retimed = False
        if dur and dur > 0.5:
            factor = max(1.0, dur / max(1.0, stats["time"]))
            tmp = videos_dir / f"__tmp_{vw}x{vh}.webm"
            r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw),
                                "-filter:v", f"setpts=PTS/{factor:.4f}", "-r", "30", "-an",
                                "-c:v", "libvpx", "-b:v", "1200k", str(tmp)], capture_output=True, text=True)
            if r.returncode == 0 and tmp.exists() and tmp.stat().st_size > 1000:
                if target.exists():
                    target.unlink()
                tmp.rename(target)
                raw.unlink()
                retimed = True
                stats["raw_duration_s"] = round(dur, 2)
                stats["retime_factor"] = round(factor, 2)
        if not retimed:
            if target.exists():
                target.unlink()
            raw.rename(target)
        entries.append({"viewport": f"{vw}x{vh}", "file": target.name,
                        "bytes": target.stat().st_size, "stats": stats, "retimed": retimed})
        print(f"  video {vw}x{vh}: {target.stat().st_size} bytes, retimed={retimed}, stats={stats}", flush=True)
    out["videos"] = entries
    return entries


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all")
    ap.add_argument("--out", default=str(ROOT / "docs/handoff/P18-E4/evidence"))
    args = ap.parse_args()
    only = {x.strip() for x in args.only.split(",")}
    do_all = "all" in only
    out_dir = pathlib.Path(args.out)
    screens_dir = out_dir / "screens"
    videos_dir = out_dir / "videos"
    screens_dir.mkdir(parents=True, exist_ok=True)
    videos_dir.mkdir(parents=True, exist_ok=True)

    srv, base = start_server()
    print(f"server: {base}", flush=True)
    col = Collector()
    result = {"generated_at": time.strftime("%Y-%m-%d %H:%M:%S"), "base": base, "viewports": [f"{w}x{h}" for w, h in VIEWS], "seeds": SEEDS}
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chrome", headless=True, args=["--js-flags=--expose-gc"])
            try:
                if do_all or "sim" in only:
                    print("[sim] A/B 同种子 30 seeds × 2 schemes ...", flush=True)
                    t0 = time.time()
                    res = test_ab_sim(browser, base, col, result)
                    print(f"[sim] done in {time.time()-t0:.1f}s", flush=True)
                    (out_dir / "ab_sim.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
                    fields = ["seed", "map", "scheme", "win", "time", "kills", "level", "hp", "cause", "dash", "chargeShots", "chargeHits", "chargeKills", "picks", "steps"]
                    with (out_dir / "ab_sim.csv").open("w", newline="", encoding="utf-8") as f:
                        wcsv = csv.DictWriter(f, fieldnames=fields)
                        wcsv.writeheader()
                        for r in res["rows"]:
                            wcsv.writerow({k: r.get(k) for k in fields})
                if do_all or "touch" in only:
                    print("[touch] 3 viewports layout + touch ...", flush=True)
                    entries = []
                    for vw, vh in VIEWS:
                        print(f"  {vw}x{vh} ...", flush=True)
                        test_touch_viewport(browser, base, vw, vh, col, screens_dir, entries)
                    result["touch"] = entries
                    (out_dir / "input_matrix.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
                if do_all or "keys" in only:
                    print("[keys] keyboard / gamepad / pause ...", flush=True)
                    entries = []
                    test_keys_pad_pause(browser, base, col, entries)
                    existing = {}
                    p = out_dir / "input_matrix.json"
                    if p.exists():
                        existing = json.loads(p.read_text(encoding="utf-8"))
                    existing.update(result)
                    existing["keys_pad_pause"] = entries[0]
                    p.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
                    result = existing
                if do_all or "video" in only:
                    print("[video] 3 viewport recordings ...", flush=True)
                    test_videos(browser, base, col, videos_dir, screens_dir, result)
            finally:
                browser.close()
    finally:
        try:
            srv.terminate()
            srv.wait(timeout=3)
        except Exception:
            try:
                srv.kill()
            except Exception:
                pass
    # 结果落盘 + 错误统计
    result["console_page_http_errors"] = col.errors
    result["error_count"] = len(col.errors)
    p = out_dir / "input_matrix.json"
    if p.exists():
        existing = json.loads(p.read_text(encoding="utf-8"))
        existing.update({k: v for k, v in result.items() if k not in ("touch", "keys_pad_pause")})
        p.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
    else:
        p.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"errors: {len(col.errors)}", flush=True)
    if col.errors:
        print(json.dumps(col.errors[:5], ensure_ascii=False, indent=2), flush=True)
    return 0 if not col.errors else 1


if __name__ == "__main__":
    sys.exit(main())
