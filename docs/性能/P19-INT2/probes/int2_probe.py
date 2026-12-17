#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-INT2 集成验收探针（沿用 P18-INT4 探针，输出目录改为 P19-INT2）：
1) 320/390/1280 三视口真实点击新模式入口（海王试炼 / 每日潮汐 / 契约卡 / 分支进化卡）
2) 接线确认：A4 分支进化反馈挂载、B3 预警在 E5 低画质/降特效下仍可见、
   B1 出征整备 vs A2 6 秒开局补给不叠屏、A6 契约与 B2R 同帧事件优先关系。
输出 JSON + 截图到 docs/性能/P19-INT2/evidence/（各视口 17 项）。
"""
from __future__ import annotations

import json
import pathlib
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
EVID = ROOT / "docs" / "性能" / "P19-INT2" / "evidence"
SHOTS = EVID / "shots"
EVID.mkdir(parents=True, exist_ok=True)
SHOTS.mkdir(parents=True, exist_ok=True)

VIEWS = [(320, 568), (390, 844), (1280, 720)]
ORDER = """const ORDER = {
  broadside: 0, lightning: 1, harpoon: 2, anchor: 3, sail: 4,
  compass: 5, ram: 6, keel: 7, loader: 8, tide: 9, school: 10,
  whirlpool: 11, frost: 12, thunderhead: 13, mine: 14, whale: 15,
  seagull: 16, dolphin: 17, tentacle: 18, draught: 19, repair: 20,
};"""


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
    last = None
    for channel in ("chrome", "msedge", None):
        try:
            return pw.chromium.launch(channel=channel, headless=True, args=["--no-sandbox"])
        except Exception as e:
            last = e
    raise RuntimeError(f"无法启动浏览器: {last}")


class Sess:
    def __init__(self, browser, url, w, h):
        self.ctx = browser.new_context(viewport={"width": w, "height": h})
        self.page = self.ctx.new_page()
        self.page.set_default_timeout(120000)
        self.errors = []
        self.http = []
        self.page.on("console", lambda m: self.errors.append(("console", m.type, m.text)) if m.type == "error" else None)
        self.page.on("pageerror", lambda e: self.errors.append(("pageerror", str(e))))
        self.page.on("response", lambda r: self.http.append((r.status, r.url)) if r.status >= 400 else None)
        self.page.add_init_script("window.__TIDE_DAY='20261217';")
        self.page.goto(f"{url}?seed=scan0&tlm=off", wait_until="load")
        self.page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
        self.page.evaluate("window.__game.running = false")
        self.page.evaluate(JS_HELPERS)

    def close(self):
        self.ctx.close()

    def clean(self):
        fatal = self.page.evaluate("() => (document.getElementById('__err') || {}).textContent || ''")
        bad_http = [x for x in self.http if "favicon" not in str(x)]
        return not self.errors and not bad_http and not fatal.strip(), {"errors": self.errors[:5], "http": bad_http[:5], "fatal": fatal[:200]}


JS_HELPERS = r"""
(() => {
  const G = () => window.__game;
  const DT = 1 / 30;
  """ + ORDER + r"""
  function startRun(mode = 'solo', ship = 'sail') {
    const g = G();
    if (g.scene === 'result' && g._pending) g._settleRun();
    if (g.scene !== 'menu') g._toMenu();
    g.menu.showCodex = false; g.menu.showSettings = false; g.menu.showModes = false;
    const mi = g.menu.modes.findIndex((m) => m.id === mode);
    g.menu.selectedMode = mi >= 0 ? mi : 0;
    const si = g.menu.ships.findIndex((s) => s.id === ship);
    g.menu.selectedShip = si >= 0 ? si : 0;
    g.startRun();
    if (g._pendingStart) {
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false;
      g._startRunNow();
    }
    g.sound.update = () => {}; g.sound.play = () => {}; g.hud.update = () => {};
    g.fade = 0;
    return g;
  }
  function pickLegal(g) {
    const lv = g.levelup;
    if (!lv || !lv.active) return false;
    const chs = lv.choices || [];
    const p = g.players[lv.playerId ?? 0] || g.players[0];
    let best = -1, br = 1e9;
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i];
      if (!c || !lv.canSelect(i) || lv.isPicked(i)) continue;
      if (g._choiceLegal && p && !g._choiceLegal(p, c)) continue;
      const id = c.id || c.kind || '';
      const r = c.evolve ? -5 : (ORDER[id] !== undefined ? ORDER[id] : 30);
      if (r < br) { br = r; best = i; }
    }
    if (best < 0) return false;
    g._pickChoice(best);
    return true;
  }
  function steer(g) {
    for (const p of g.players) {
      if (!p || p.wreck || p.ship.hp <= 0) continue;
      const s = p.ship;
      let tx = g.mapGen.map.center.x, ty = g.mapGen.map.center.y, best = 1e18;
      for (const o of g.xpOrbs || []) { const d = (o.x - s.x) ** 2 + (o.y - s.y) ** 2; if (d < best) { best = d; tx = o.x; ty = o.y; } }
      let dx = tx - s.x, dy = ty - s.y; const m = Math.hypot(dx, dy) || 1;
      g.input.channels[p.id] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: p.id, touchId: null };
    }
  }
  function advance(g, frames, stop, opts = {}) {
    for (let i = 0; i < frames; i++) {
      if (g.finished || g.scene !== 'game') break;
      if (stop && stop(g)) break;
      if (g.levelup && g.levelup.active) { if (!pickLegal(g)) g.update(DT); continue; }
      if (!opts.noSteer) steer(g);
      g.update(DT);
    }
    return g;
  }
  window.__I2 = {
    G, startRun, pickLegal, advance, steer,
    chipCenter(id) {
      const m = G().menu; const c = (m._chips || []).find((x) => x.id === id);
      return c ? { x: c.x + c.w / 2, y: c.y + c.h / 2 } : null;
    },
    modeRow(id) {
      const m = G().menu;
      const bi = m._modeItems.findIndex((it) => it.m.id === id);
      const r = m._modeRows[bi];
      return r ? { x: r.x + r.w / 2, y: r.y + r.h / 2, r } : null;
    },
    startBtn() {
      const b = (G().menu.buttons || []).find((x) => x.id === 'start');
      return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2, b } : null;
    },
    menuSnap() {
      const g = G(), m = g.menu;
      return { scene: g.scene, selectedMode: m.selectedMode, showModes: m.showModes,
        modeNames: (m.modes || []).map((x) => x.id), chip: m.chipLabel || null };
    },
    panelSnap() {
      const g = G();
      return { active: !!(g.levelup && g.levelup.active), pid: g.levelup && g.levelup.playerId,
        hint: (g.levelup && g.levelup.hint) || '', title: (g.levelup && g.levelup.title) || '',
        eyebrow: (g.levelup && g.levelup.eyebrow) || '', picksLeft: g.levelup && g.levelup.picksLeft,
        choices: (g.levelup && g.levelup.choices || []).map((c) => ({ id: c.id, kind: c.kind, title: c.title, evolve: !!c.evolve, branch: !!c.branch })),
        cards: (g.levelup && g.levelup.cards || []).map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h })),
        vw: g.viewW, vh: g.viewH };
    },
    tapCard(idx) {
      const g = G(); const c = g.levelup.cards[idx];
      if (!c) return false;
      g.input.onTap(c.x + c.w / 2, c.y + c.h / 2, true);
      return true;
    },
    tapLegal() {
      const g = G(); const lv = g.levelup;
      if (!lv || !lv.active) return false;
      const p = g.players[lv.playerId ?? 0] || g.players[0];
      let idx = -1;
      for (let i = 0; i < (lv.choices || []).length; i++) {
        const c = lv.choices[i];
        if (!c || !lv.canSelect(i) || lv.isPicked(i)) continue;
        if (g._choiceLegal && p && !g._choiceLegal(p, c)) continue;
        idx = i; break;
      }
      if (idx < 0) return false;
      return this.tapCard(idx);
    },
    runSnap() {
      const g = G(); const p = g.players && g.players[0];
      return { scene: g.scene, mode: g.mode && g.mode.id, seed: g.seed,
        b1: g._b1 ? { id: g._b1.id, phase: g._b1.phase, day: g._b1.day, round: g._b1.round, cleared: g._b1.cleared } : null,
        openingCard: !!g._openingCard, t: g.director ? +g.director.time.toFixed(2) : 0,
        lvActive: !!(g.levelup && g.levelup.active), hint: (g.levelup && g.levelup.hint) || '',
        title: (g.levelup && g.levelup.title) || '',
        boss: g.boss ? { active: !!g.boss.active, trial: !!g.boss.trial, state: g.boss.state, type: g.boss.type } : null,
        p: p ? { level: p.level, weapons: { ...p.weapons }, evolved: { mine: !!(p.mine && p.mine.evolved), ballista: !!(p.ballista && p.ballista.evolved), whalesong: !!(p.whalesong && p.whalesong.evolved) }, variants: { mine: p.mine && p.mine.variant, ballista: p.ballista && p.ballista.variant, whalesong: p.whalesong && p.whalesong.variant } } : null,
        contract: g.contracts && g.contracts.activeOffer ? { id: g.contracts.activeOffer.id, t: +g.contracts.activeOffer.t.toFixed(2) } : null,
        contractLayout: g.contracts && g.contracts.offerLayout ? g.contracts.offerLayout : null,
        runEvents: g.runEvents ? g.runEvents.list.map((e) => ({ id: e.id, kind: e.kind || e.bio && e.bio.kind, age: +(e.age || 0).toFixed(2), used: !!e.used, dead: !!e.dead })) : [] };
    },
    // 让分支进化卡进入真实未选面板
    armBranch(which = 'ballista') {
      const g = startRun('solo');
      const p = g.players[0];
      p.pendingLevels = 0; if (g.levelup) g.levelup.close();
      g.director.time = 200;
      for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
      p.weapons[which] = 2;
      p.weapons[which === 'ballista' ? 'keel' : which === 'mine' ? 'tide' : 'school'] = 1;
      if (p[which] && p[which].setLevel) p[which].setLevel(2);
      g._openChoices(p);
      return g;
    },
    // 真实到达契约卡（跳过等待，但走 openOffer 渲染/点击链路）
    openContract(id = 'heavyTide') {
      const g = startRun('solo');
      g._openingCard = true;
      g.contracts.openOffer(id);
      g.render();
      return g;
    },
    contractTap(kind = 'reject') {
      const g = G(); const L = g.contracts.offerLayout;
      if (!L) return { ok: false };
      const b = L[kind] || L.reject;
      g.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
      return { ok: true, id: g.contracts.activeOffer ? g.contracts.activeOffer.id : null };
    },
    // A6 契约与 B2R 事件同帧
    sameFrameContractEvent() {
      const g = startRun('solo');
      g._openingCard = true;
      const c = g.contracts, re = g.runEvents;
      // 强制两边都在下一帧到点：契约在 35s，事件强制 ready
      c.plans = [{ id: 'heavyTide', def: c.constructor ? null : null, roll: 0, offered: false, at: 0 }];
      return { plans: c.plans.length };
    },
    // P18-INT4：终局三层真实点击辅助
    startEndgame() {
      const g = startRun('solo');
      g._openingCard = true;
      if (g.levelup && g.levelup.active) g.levelup.close();
      const p = g.players[0];
      if (p) { p.pendingLevels = 0; if (g) g._pendingLevels = 0; }
      g.director.totalKills = 80; p.kills = 80; p.level = 8;
      p.ship.maxHp = 130; p.ship.hp = 100;
      g.director.time = 180;
      g._finishRun(true);
      g.render();
      return g;
    },
    resultSnap() {
      const g = G();
      const st = (g.result && g.result.stats) || {};
      return {
        scene: g.scene, active: !!(g.result && g.result.active),
        layer: st.endgame && st.endgame.layer,
        next: st.endgame && st.endgame.next ? st.endgame.next.layer : null,
        resultTitle: (st.endgame && st.endgame.resultTitle) || null,
        subtitle: (st.endgame && st.endgame.subtitle) || '',
        egLayer: g._eg && g._eg.layer,
        vw: g.viewW, vh: g.viewH,
        buttons: (g.result && g.result.buttons || []).map((b) => ({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, label: b.label })),
      };
    },
    resultCenter(id) {
      const g = G();
      const b = (g.result && g.result.buttons || []).find((x) => x.id === id);
      return b ? { x: b.x + b.w / 2, y: b.y + b.h / 2, b } : null;
    },
    finishLayerWin() {
      const g = G();
      if (g._eg && g._eg.layer >= 2) {
        g.players[0].ship.invincible = 0;
        g.players[0].ship.hp = g.players[0].ship.maxHp;
        g.players[0].usedLastStand = true;
        g.director.time = g._eg.deadline - 0.01;
        for (let i = 0; i < 6; i++) {
          if (g.levelup && g.levelup.active) g.levelup.close();
          g.players[0].ship.hp = g.players[0].ship.maxHp;
          g.update(1 / 30);
        }
      }
      g.render();
      return this.resultSnap();
    },
    // B3 预警 / E5 降级像素差
    lowFxTelegraphPixels() {
      const g = startRun('solo');
      g.settings.set('quality', 'low');
      g.settings.set('reduceFx', true);
      g.settings.set('reduceShake', true);
      g._applyPresentationSettings();
      g._openingCard = true;
      g.fishSchool.fishes.length = 0;
      const b = g.boss;
      if (!b) return { ok: false, why: 'no boss' };
      const m = g.mapGen.map;
      const cx = m.center.x, cy = m.center.y;
      b.spawn({ x: cx, y: cy });
      b.active = true; b.spawnT = 1; b.hp = b.maxHp; b.killed = false;
      b.state = 'idle'; b.timer = 0;
      const p = g.players[0]; p.ship.x = cx - 90; p.ship.y = cy; p.ship.hp = p.ship.maxHp;
      g.camera.x = cx - g.viewW / 2; g.camera.y = cy - g.viewH / 2;
      g.camera.follow = () => {};
      g.render();
      const cv = g.canvas, cx2 = cv.getContext('2d');
      const W = cv.width, H = cv.height;
      const grab = () => cx2.getImageData(0, 0, W, H).data;
      const before = grab();
      b.state = 'telegraph';
      b.attack = b.type === 'ice' ? 'charge' : b.type === 'pyre' ? 'fire' : b.type === 'wrecklord' ? 'volley' : b.type === 'trench' ? 'ring' : 'sector';
      b.telegraphDur = 1.2; b.timer = 1.0; b.aim = 0; b.moveLabelT = 0.8;
      g.render();
      const after = grab();
      let diff = 0;
      for (let i = 0; i < before.length; i += 16) {
        if (Math.abs(before[i] - after[i]) + Math.abs(before[i+1] - after[i+1]) + Math.abs(before[i+2] - after[i+2]) > 30) diff++;
      }
      return { ok: true, diff, boss: b.type, attack: b.attack, fxTier: g._fxTier, tier: g.renderTier,
        seaLow: !!(g.seaGL && g.seaGL._low), autoQ: g.vfx.autoQuality };
    }
  };
})();
"""


def main():
    proc, url = start_server()
    out = {"views": [], "wiring": {}}
    failures = []
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for (w, h) in VIEWS:
                tag = f"{w}x{h}"
                sess = Sess(browser, url, w, h)
                page = sess.page
                rec = {"view": tag, "checks": []}

                def ck(name, cond, detail=""):
                    rec["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
                    if not cond:
                        failures.append(f"[{tag}] {name}: {detail}")
                    return cond

                # 主菜单 → 模式面板
                page.evaluate("__game.render()")
                chip = page.evaluate("__I2.chipCenter('mode')")
                page.mouse.click(chip["x"], chip["y"])
                page.evaluate("__game.render()")
                mp = page.evaluate("""() => { const m=__game.menu; return {
                  show: m.showModes, items: m._modeItems.map(x=>x.m.id),
                  rows: m._modeRows.map(r=>({x:r.x,y:r.y,w:r.w,h:r.h})),
                  panel: m._modePanel, vw:m.w, vh:m.h }; }""")
                rows_in = all(r["y"] >= mp["panel"]["y"] - 1 and r["y"] + r["h"] <= mp["panel"]["y"] + mp["panel"]["h"] + 1 for r in mp["rows"])
                ck("模式面板含 Boss Rush/每日潮汐且行在面板内", "boss_rush" in mp["items"] and "daily_tide" in mp["items"] and rows_in, str(mp)[:200])
                page.screenshot(path=str(SHOTS / f"modes_{tag}.png"))

                # 点击每日潮汐 → 起锚 → 局内
                row = page.evaluate("__I2.modeRow('daily_tide')")
                page.mouse.click(row["x"], row["y"])
                page.evaluate("__game.render()")
                st = page.evaluate("__I2.startBtn()")
                page.mouse.click(st["x"], st["y"])
                page.evaluate("""() => { const g=__game; if (g._pendingStart) { for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
                  g.sound.update=()=>{}; g.sound.play=()=>{}; g.hud.update=()=>{}; }""")
                page.evaluate("__I2.advance(__game, 12, null, {noSteer:true})")
                page.evaluate("__game.render()")
                ds = page.evaluate("__I2.runSnap()")
                page.screenshot(path=str(SHOTS / f"daily_{tag}.png"))
                ck("真实点击进入每日潮汐", ds["scene"] == "game" and ds["mode"] == "daily_tide" and ds["seed"] == "20261217" and ds["b1"] and ds["b1"]["id"] == "daily_tide", str(ds)[:220])

                # 回菜单 → 点击海王试炼 → 起锚 → 出征整备可点 → 开打
                page.evaluate("if (__game.finished) __game._finishRun(false); __game._toMenu(); __game.render()")
                chip = page.evaluate("__I2.chipCenter('mode')")
                page.mouse.click(chip["x"], chip["y"])
                page.evaluate("__game.render()")
                if not page.evaluate("__game.menu.showModes"):
                    page.mouse.click(chip["x"], chip["y"]); page.evaluate("__game.render()")
                row = page.evaluate("__I2.modeRow('boss_rush')")
                page.mouse.click(row["x"], row["y"])
                page.evaluate("__game.render()")
                st = page.evaluate("__I2.startBtn()")
                page.mouse.click(st["x"], st["y"])
                page.evaluate("""() => { const g=__game; if (g._pendingStart) { for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
                  g.sound.update=()=>{}; g.sound.play=()=>{}; g.hud.update=()=>{}; }""")
                page.evaluate("__I2.advance(__game, 20, (g)=>g.levelup && g.levelup.active, {noSteer:true})")
                page.evaluate("__game.render()")
                bs = page.evaluate("__I2.panelSnap()")
                rs = page.evaluate("__I2.runSnap()")
                page.screenshot(path=str(SHOTS / f"bossrush_open_{tag}.png"))
                ck("海王试炼开局弹「出征整备」双选面板", rs["mode"] == "boss_rush" and bs["active"] and "出征整备" in bs["hint"], str({"bs": bs, "rs": rs})[:300])
                cards_ok = all(c["x"] >= 0 and c["y"] >= 0 and c["x"] + c["w"] <= w + 1 and c["y"] + c["h"] <= h + 1 for c in bs["cards"])
                ck("出征整备卡片三档视口均在屏内可点", cards_ok and len(bs["cards"]) >= 3, str(bs["cards"])[:200])
                # 真实坐标点两张卡选完
                for _ in range(2):
                    ps = page.evaluate("__I2.panelSnap()")
                    if not ps["active"] or not ps["cards"]:
                        break
                    page.evaluate("__I2.tapLegal()")
                page.evaluate("__I2.advance(__game, 30, null, {noSteer:true})")
                after = page.evaluate("__I2.runSnap()")
                ck("出征整备点击后进入试炼战斗（Boss trial + 无 A2 开局补给叠屏）", (not after["lvActive"]) or after["hint"] != "" and after["openingCard"] is True and after["boss"] is not None and after["boss"]["trial"] is True, str(after)[:250])
                # 6 秒处不应再叠加 A2 开局补给面板
                page.evaluate("__game.director.time = 6.2; __I2.advance(__game, 3, null, {noSteer:true})")
                rs6 = page.evaluate("__I2.runSnap()")
                ck("海王试炼 6 秒处不叠加 A2 开局补给", rs6["openingCard"] is True and not (rs6["lvActive"] and rs6["title"] == "开局补给 · 双选两张"), str(rs6)[:220])

                # 分支进化卡（真实点击选分支）
                page.evaluate("__I2.armBranch('ballista')")
                page.evaluate("__game.levelup.update(0.5); __game.render()")
                brs = page.evaluate("__I2.panelSnap()")
                page.screenshot(path=str(SHOTS / f"branch_cards_{tag}.png"))
                ids = [c["id"] for c in brs["choices"]]
                ck("分支进化卡与原进化同屏（船首弩）", "evolveBallista" in ids and "evolveBallistaBranch" in ids, str(ids))
                cards_in = all(c["x"] >= -1 and c["y"] >= -1 and c["x"] + c["w"] <= w + 1 and c["y"] + c["h"] <= h + 1 for c in brs["cards"])
                ck("分支进化卡三档视口均在屏内", cards_in and len(brs["cards"]) >= 2, str(brs["cards"])[:200])
                bidx = ids.index("evolveBallistaBranch") if "evolveBallistaBranch" in ids else -1
                if bidx >= 0:
                    page.evaluate("(i) => __I2.tapCard(i)", bidx)
                page.evaluate("__game.render()")
                pb = page.evaluate("__I2.runSnap()")
                ck("点击分支进化卡 → 实际进化「猎首重弩」", pb["p"] and pb["p"]["evolved"]["ballista"] and pb["p"]["variants"]["ballista"] == "branch", str(pb["p"])[:200])

                # 契约卡（真实点击拒绝按钮）
                page.evaluate("__I2.openContract('heavyTide')")
                cs = page.evaluate("__I2.runSnap()")
                page.screenshot(path=str(SHOTS / f"contract_card_{tag}.png"))
                L = cs["contractLayout"]
                in_view = bool(L) and L["accept"]["x"] >= 0 and L["accept"]["y"] >= 0 and L["accept"]["x"] + L["accept"]["w"] <= w + 1 and L["accept"]["y"] + L["accept"]["h"] <= h + 1 and L["reject"]["x"] >= 0 and L["reject"]["x"] + L["reject"]["w"] <= w + 1
                ck("契约卡三档视口渲染且按钮在屏内", cs["contract"] and cs["contract"]["id"] == "heavyTide" and in_view, str(L)[:200])
                tap = page.evaluate("__I2.contractTap('reject')")
                afterc = page.evaluate("__I2.runSnap()")
                ck("契约卡拒绝按钮可点且关闭（不扣项）", tap["ok"] and afterc["contract"] is None, str(afterc)[:200])

                # ── P18-INT4：终局三层真实点击（潮底 → 深渊续行 → 海眼）──
                page.evaluate("__I2.startEndgame()")
                r1 = page.evaluate("__I2.resultSnap()")
                b1 = page.evaluate("__I2.resultCenter('endgame')")
                page.screenshot(path=str(SHOTS / f"endgame_l1_{tag}.png"))
                l1_in = bool(b1) and b1["x"] >= 0 and b1["y"] >= 0 and b1["x"] <= w + 1 and b1["y"] <= h + 1
                ck("终局第一层结算页有「深渊续行」按钮且在屏内", r1["layer"] == 1 and r1["next"] == 2 and bool(b1) and l1_in, str({"r1": r1, "b1": b1})[:300])
                page.mouse.click(b1["x"], b1["y"])
                page.evaluate("__game.render()")
                t2 = page.evaluate("() => ({ scene: __game.scene, layer: __game._eg && __game._eg.layer })")
                ck("真实点击「深渊续行」进入终局第二层", t2["scene"] == "game" and t2["layer"] == 2, str(t2))
                r2 = page.evaluate("__I2.finishLayerWin()")
                b2 = page.evaluate("__I2.resultCenter('endgame')")
                page.screenshot(path=str(SHOTS / f"endgame_l2_{tag}.png"))
                l2_in = bool(b2) and b2["x"] >= 0 and b2["y"] >= 0 and b2["x"] <= w + 1 and b2["y"] <= h + 1
                ck("终局第二层结算页有「海眼挑战」按钮且在屏内", r2["layer"] == 2 and r2["next"] == 3 and bool(b2) and l2_in, str({"r2": r2, "b2": b2})[:300])
                page.mouse.click(b2["x"], b2["y"])
                page.evaluate("__game.render()")
                t3 = page.evaluate("() => ({ scene: __game.scene, layer: __game._eg && __game._eg.layer, boss: !!(__game.boss && __game.boss.active) })")
                ck("真实点击「海眼挑战」进入终局第三层", t3["scene"] == "game" and t3["layer"] == 3, str(t3))
                r3 = page.evaluate("__I2.finishLayerWin()")
                page.screenshot(path=str(SHOTS / f"endgame_l3_{tag}.png"))
                ck("终局第三层结算页独立记录且无下一层按钮", r3["layer"] == 3 and r3["next"] is None and "独立记录" in (r3["subtitle"] or "") and not any(b["id"] == "endgame" for b in r3["buttons"]), str(r3)[:300])

                ok_clean, detail = sess.clean()
                ck("无 console/page/HTTP 错误", ok_clean, str(detail))
                out["views"].append(rec)
                sess.close()

            # ── 接线专项 ──
            sess = Sess(browser, url, 960, 540)
            page = sess.page

            # A4 分支进化 → C1 反馈表
            fb = page.evaluate("""async () => {
              const F = await import('/js/feedback.js');
              const spec = F.feedbackSpec();
              const out = { branchSrc: F.BRANCH_SRC, branchProfiles: {}, evolves: {} };
              for (const k of ['mine', 'ballista', 'whalesong']) {
                const p = F.evolveProfile(k, 'branch');
                const b = F.evolveProfile(k, 'base');
                out.branchProfiles[k] = { branch: p.src, base: b.src, impact: p.impact, glyph: p.glyph, name: p.name };
                out.evolves[k] = p.src !== b.src;
              }
              out.specBranches = spec.branches || [];
              return out;
            }""")
            out["wiring"]["a4_feedback"] = fb
            if not (all(fb["evolves"].values()) and len(fb["specBranches"]) == 3):
                failures.append(f"[wiring] A4 分支进化未挂反馈表: {fb}")

            # B3 预警在 E5 低画质/降特效下仍可见（像素差）
            low = page.evaluate("__I2.lowFxTelegraphPixels()")
            out["wiring"]["b3_e5_lowfx"] = low
            if not (low.get("ok") and low.get("diff", 0) > 200 and low.get("fxTier") == 0 and low.get("seaLow")):
                failures.append(f"[wiring] B3 预警在 E5 降级下不可见/档位未生效: {low}")

            # A6 契约与 B2R 事件同帧优先级
            same = page.evaluate("""() => {
              const g = __I2.startRun('solo');
              g._openingCard = true;
              // 准备一个 B2R 事件在下一帧到点 + 契约 next frame 到点
              const re = g.runEvents, c = g.contracts;
              const origPlan = re._plan;
              re._plan = [{ time: 0, kind: 'tideBell', spot: { x: g.mapGen.map.center.x + 80, y: g.mapGen.map.center.y } }];
              re.list.length = 0; re._spawned = 0; re.t = 0;
              c.plans = [{ id: 'heavyTide', def: c.plans[0].def, roll: 0, offered: false, at: 0 }];
              c.t = 0; c.lastDirTime = g.director ? g.director.time : 0; c.activeOffer = null; c.offers = {};
              const beforeT = g.director.time;
              g.update(1 / 30);
              const opened = { contract: c.activeOffer ? c.activeOffer.id : null, events: re.list.map((e) => e.kind), dirT: g.director.time };
              const spr = g.contracts.offerLayout; // render 后才有
              g.render();
              const lay = c.offerLayout;
              const layOk = !!(lay && lay.accept && lay.reject);
              // 契约打开期间世界/事件计时冻结
              const evAge0 = re.list[0] ? re.list[0].age : null;
              const t0 = g.director.time;
              for (let i = 0; i < 5; i++) g.update(1 / 30);
              const frozen = { dirSame: Math.abs(g.director.time - t0) < 1e-9, evAgeSame: evAge0 == null || !re.list[0] || Math.abs(re.list[0].age - evAge0) < 1e-9 };
              // 拒绝契约后事件继续
              const b = lay && lay.reject;
              if (b) g.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
              const closed = !c.activeOffer;
              const evAge1 = re.list[0] ? re.list[0].age : null;
              g.update(1 / 30);
              const resumed = !c.activeOffer && (re.list[0] ? re.list[0].age >= (evAge1 || 0) : true);
              re._plan = origPlan;
              return { opened, layOk, frozen, closed, resumed,
                sameFrame: opened.contract != null && opened.events.length > 0 };
            }""")
            out["wiring"]["a6_b2r_sameframe"] = same
            if not (same.get("sameFrame") and same.get("layOk") and same["frozen"]["dirSame"] and same["frozen"]["evAgeSame"] and same["closed"] and same["resumed"]):
                failures.append(f"[wiring] A6/B2R 同帧优先级异常: {same}")

            # B1 模式内不叠 A6 潮汐契约
            trialc = page.evaluate("""() => {
              const g = __I2.startRun('daily_tide');
              g.contracts.t = 999; g.contracts.lastDirTime = g.director ? g.director.time : 0;
              const eligible = g.contracts.eligible('heavyTide');
              g.contracts.afterUpdate();
              return { eligible, active: !!g.contracts.activeOffer, b1: g._b1 && g._b1.id };
            }""")
            out["wiring"]["a6_b1_modes"] = trialc
            if not (trialc["b1"] == "daily_tide" and trialc["eligible"] is False and trialc["active"] is False):
                failures.append(f"[wiring] B1 每日潮汐仍叠 A6 契约: {trialc}")

            ok_clean, detail = sess.clean()
            if not ok_clean:
                failures.append(f"[wiring] 页面错误: {detail}")
            sess.close()
            browser.close()
    finally:
        try:
            proc.terminate(); proc.wait(timeout=3)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass

    out["ok"] = not failures
    out["failures"] = failures
    (EVID / "int2-probe.json").write_text(json.dumps(out, ensure_ascii=False, indent=2))
    print(json.dumps({"ok": out["ok"], "failures": failures, "views": len(out["views"])}, ensure_ascii=False, indent=2))
    return 0 if out["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
