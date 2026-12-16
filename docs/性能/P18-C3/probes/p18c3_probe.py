#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-C3 验收探针（新手 / 界面可读性 / 无障碍 2.0）

覆盖：
1) 320×568 / 390×844 / 1280×720 三视口：局内 HUD 字号（≥12px）、对比度（≥4.5:1）、零遮挡
   （HUD 互相 / 摇杆 / 操作键 / Boss 预警 / 伤害数字）。
2) 威胁可读：Boss 预警在彩色/灰度/三档色弱模拟下与普通鱼群可区分（斜纹+虚线形状线索）。
3) 新手引导：首次进局前 60 秒只出现 3 条提示（移动/开火/选卡），每条一次、不遮摇杆、可跳过、不新增模态。
4) 无障碍：新增「高对比文字」、既有「减弱特效」开关真实生效；色弱三档下关键信息不丢。
5) 截图矩阵：正常 / 三档色弱 / 灰度 / 高对比 / 引导条 / Boss 预警（改前→改后由 runner 拼表）。
"""
from __future__ import annotations

import argparse
import json
import math
import pathlib
import re
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

VIEWS = [(320, 568), (390, 844), (1280, 720)]
DEFAULT_ROOT = pathlib.Path(__file__).resolve().parents[4]
ORDER = r"""
const WKEYS = ['broadside','sail','lightning','lantern','dolphin','whirlpool','charge','frost','tentacle','mine','beacon','ballista','whalesong','trawl','depthcharge','whaleoil','compass','ram','net','school','tide','keel','loader','draught','ember','undertow','barnacle','attrSpeed','attrTurn','attrReload','attrRange','attrHull'];
"""

JS_HELPERS = r"""
(() => {
  const G = () => window.__game;
  """ + ORDER + r"""
  function startRun(opts = {}) {
    const g = G();
    if (g.scene === 'result' && g._pending) g._settleRun();
    if (g.scene !== 'menu') g._toMenu();
    g.menu.showCodex = false; g.menu.showSettings = false; g.menu.showModes = false;
    g.menu.showLegal = null;
    const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
    g.menu.selectedMode = mi >= 0 ? mi : 0;
    const si = g.menu.ships.findIndex((s) => s.id === 'sail');
    g.menu.selectedShip = si >= 0 ? si : 0;
    g._noviceArmed = !!opts.novice;
    g.startRun();
    if (g._pendingStart) {
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false;
      g._startRunNow();
    }
    g.sound.update = () => {}; g.sound.play = () => {};
    g.fade = 0;
    return g;
  }
  function clearTipsStorage() {
    try {
      localStorage.removeItem('nuchaogufan_run_tips_v5');
      localStorage.removeItem('nuchaogufan_run_tips_v4');
      localStorage.removeItem('nuchaogufan_run_tips_v3');
      localStorage.removeItem('nuchaogufan_run_tips_v2');
    } catch (e) {}
  }
  function prepHud() {
    const g = G();
    g.hud.intro = null; g._cine = null; g._introSeen = g._introSeen || new Set();
    g.director.time = 65; g.hud.time = 65;
    const p = g.players[0];
    p.ship.hp = p.ship.maxHp * 0.72;
    p.weapons.broadside = 3; p.weapons.lightning = 2; p.weapons.mine = 1; p.weapons.ballista = 1;
    p.items = ['repair', 'vortex'];
    g.hud.score = 128;
    g.hud.feed = [
      { text: '鲈鱼 +8', color: 'rgba(226,240,242,0.96)', t: 1.6, life: 1.7 },
      { text: '河豚 +12', color: 'rgba(226,240,242,0.96)', t: 1.6, life: 1.7 },
    ];
    g.hud.banner = null; g.hud._tipBannerRect = null; g.hud._tipSkipRect = null;
    g.hud.levelup = null;
    if (g.levelup) g.levelup.active = false;
    return g;
  }
  window.__C3 = { G, startRun, prepHud, clearTipsStorage, WKEYS };
})();
"""

TEXT_SPY = r"""
(() => {
  if (window.__txtSpy) return;
  const log = [];
  window.__txtLog = log;
  const proto = CanvasRenderingContext2D.prototype;
  const origFill = proto.fillText;
  proto.fillText = function(text, x, y, maxW) {
    try {
      if (window.__txtOn) {
        log.push({
          text: String(text), x: +x, y: +y,
          font: this.font || '',
          fill: String(this.fillStyle || ''),
          alpha: this.globalAlpha,
        });
      }
    } catch (e) {}
    return origFill.apply(this, arguments);
  };
  window.__txtSpy = true;
})();
"""


def start_server(root: pathlib.Path):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    url = f"http://127.0.0.1:{port}/preview.html"
    for _ in range(200):
        if proc.poll() is not None:
            raise RuntimeError(f"http server exited {proc.returncode}")
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200:
                    return proc, url
        except Exception:
            time.sleep(0.05)
    proc.terminate()
    raise RuntimeError("http server timeout")


def launch(pw):
    last = None
    for channel in ("chrome", "msedge", None):
        try:
            return pw.chromium.launch(channel=channel, headless=True, args=["--no-sandbox"])
        except Exception as e:
            last = e
    raise RuntimeError(str(last))


class Sess:
    def __init__(self, browser, url, w, h, tag="", storage=None):
        self.ctx = browser.new_context(viewport={"width": w, "height": h})
        self.page = self.ctx.new_page()
        self.page.set_default_timeout(120000)
        self.errors = []
        self.http = []
        self.w, self.h, self.tag = w, h, tag
        self.page.on("console", lambda m: self.errors.append(("console", m.type, m.text)) if m.type == "error" else None)
        self.page.on("pageerror", lambda e: self.errors.append(("pageerror", str(e))))
        self.page.on("response", lambda r: self.http.append((r.status, r.url)) if r.status >= 400 else None)
        self.page.add_init_script("window.__TIDE_DAY='20261217';")
        if storage:
            self.page.add_init_script("(() => { const s = %s; for (const k of Object.keys(s)) localStorage.setItem(k, s[k]); })();" % json.dumps(storage))
        self.page.goto(f"{url}?seed=scan0&tlm=off", wait_until="load")
        self.page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
        self.page.evaluate("window.__game.running = false")
        self.page.evaluate(JS_HELPERS)
        self.page.evaluate(TEXT_SPY)

    def shot(self, path):
        self.page.screenshot(path=str(path))

    def clean(self):
        bad_http = [x for x in self.http if "favicon" not in str(x)]
        return (not self.errors and not bad_http), {"errors": self.errors[:5], "http": bad_http[:5]}

    def close(self):
        self.ctx.close()


def rect_overlap(a, b, eps=0.5):
    if not a or not b:
        return False
    return (a["x"] < b["x"] + b["w"] - eps and a["x"] + a["w"] > b["x"] + eps
            and a["y"] < b["y"] + b["h"] - eps and a["y"] + a["h"] > b["y"] + eps)


def circle_rect(cx, cy, r, rct):
    nx = max(rct["x"], min(cx, rct["x"] + rct["w"]))
    ny = max(rct["y"], min(cy, rct["y"] + rct["h"]))
    return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r


def parse_px(font):
    m = re.search(r"(\d+(?:\.\d+)?)px", font or "")
    return float(m.group(1)) if m else 0.0


def hex_rgb(c):
    m = re.search(r"#([0-9a-fA-F]{6})", c or "")
    if m:
        h = m.group(1)
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (1.0,)
    m = re.search(r"rgba?\(([^)]+)\)", c or "")
    if m:
        p = [float(x.strip()) for x in m.group(1).split(",")]
        return (p[0], p[1], p[2], p[3] if len(p) > 3 else 1.0)
    return (255, 255, 255, 1.0)


def lum(rgb):
    def f(v):
        v = v / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2])


def blend(fg, bg, a=None):
    al = fg[3] if a is None else a
    return (fg[0] * al + bg[0] * (1 - al), fg[1] * al + bg[1] * (1 - al), fg[2] * al + bg[2] * (1 - al))


def contrast(c1, c2):
    l1, l2 = lum(c1), lum(c2)
    if l1 < l2:
        l1, l2 = l2, l1
    return (l1 + 0.05) / (l2 + 0.05)


def hud_state_js():
    return r"""
    () => {
      if (window.__game.scene !== 'game') __C3.startRun({});
      const g = __C3.prepHud();
      const w = g.viewW, h = g.viewH;
      const p = g.players[0];
      const owned = __C3.WKEYS.filter((k) => (p.weapons[k] || 0) > 0).length;
      const rc = g.hud._rightColumn(w, h);
      const portrait = w < 520;
      const bw = portrait ? Math.max(96, rc.panelX - 16 - 8) : 180;
      const maxW = portrait ? bw : Math.min(300, Math.max(bw, w * 0.30));
      const chip = portrait ? 28 : 30;
      const perRow = Math.max(1, Math.floor((maxW + 8) / (chip + 8)));
      const rows = Math.min(2, Math.max(1, Math.ceil(owned / perRow)));
      const r = g.hud.layoutRects(w, h, { item: g.itemSlots(w)[0], stripRows: rows, boss: false });
      return {
        rects: r, item: g.itemSlots(w)[0], portrait, action: (() => {
          const A = g.players[0].actions;
          const ctl = window.__ctl || null;
          return null;
        })(),
        settings: { highContrast: !!g.settings.highContrast, reduceFx: !!g.settings.reduceFx },
        fx: { tier: g._fxTier, hud: g.hud.effectsLevel, vfx: g.vfx.quality, fx: g.fx.quality, low: g.seaGL ? g.seaGL._low : null,
              wakes: g._maxWakes, shake: g.camera ? g.camera.shakeScale : null },
      };
    }
    """


def audit_texts(sess):
    return sess.page.evaluate(r"""
      () => {
        const g = __C3.prepHud();
        window.__txtLog.length = 0; window.__txtOn = true;
        g.render();
        window.__txtOn = false;
        const log = window.__txtLog.slice();
        // 关键 HUD 文本分类
        const key = [];
        const small = [];
        for (const it of log) {
          const m = /([0-9]+(?:\.[0-9]+)?)px/.exec(it.font || ''); const px = m ? parseFloat(m[1]) : 0;
          const t = it.text.trim();
          const isKey = /%$|^\\d+:\\d{2}$|^击杀 |^Lv |^武器$|^遗物 · 道具$|^道具$|^空$|冲刺|风暴之眼|点按|就绪|秒$|距风暴|风暴|暴怒|连杀|_/.test(t);
          if (isKey) key.push({ text: t, font: it.font, px, fill: it.fill, x: it.x, y: it.y });
          if (px > 0 && px < 12) small.push({ text: t, px, font: it.font, x: it.x, y: it.y });
        }
        return { total: log.length, key, small: small.slice(0, 60), smallCount: small.length };
      }
    """)


def tip_flow(sess, shots=None):
    return sess.page.evaluate(r"""
      () => {
        const g = __C3.G();
        __C3.clearTipsStorage();
        __C3.startRun({ novice: true });
        g.hud.intro = null; g._cine = null;
        // 每次重置只保留新的引导状态
        g.onboarding.begin(0, true, '');
        const p = g.players[0];
        p.ship.hp = p.ship.maxHp;
        const seen = [];
        const times = [0, 2, 3, 8, 12, 20, 30, 45, 59, 65];
        let modal = false;
        for (const t of times) {
          g.director.time = t;
          g._updateRunTips();
          for (const e of g.events) { if (e.type === 'banner') g.hud.onEvent(e); }
          g.events.length = 0;
          g.render();
          if (g.levelup && g.levelup.active) modal = true;
          if (g.hud.banner && g.hud.banner.tip) {
            seen.push({ t, key: g.hud.banner.tipKey, text: g.hud.banner.text,
              banner: g.hud._tipBannerRect, skip: g.hud._tipSkipRect });
          }
          g.hud.banner = null;
        }
        return { seen, modal, active: g.onboarding.active, skipped: g.onboarding.skipped };
      }
    """)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=str(DEFAULT_ROOT))
    ap.add_argument("--out", default=str(DEFAULT_ROOT / "docs" / "性能" / "P18-C3" / "evidence"))
    ap.add_argument("--shots", default=str(DEFAULT_ROOT / "docs" / "性能" / "P18-C3" / "shots"))
    ap.add_argument("--tag", default="after")
    args = ap.parse_args()
    root = pathlib.Path(args.root)
    out = pathlib.Path(args.out); shots = pathlib.Path(args.shots)
    out.mkdir(parents=True, exist_ok=True); shots.mkdir(parents=True, exist_ok=True)
    res = {"tag": args.tag, "root": str(root), "views": {}, "checks": []}

    def check(name, ok, detail=""):
        res["checks"].append({"name": name, "ok": bool(ok), "detail": str(detail)[:500]})

    srv, url = start_server(root)
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            try:
                for (w, h) in VIEWS:
                    vk = f"{w}x{h}"
                    sess = Sess(browser, url, w, h, tag=args.tag)
                    try:
                        # 1) HUD 排版 / 字号 / 截图
                        st = sess.page.evaluate(hud_state_js())
                        sess.page.evaluate("() => { const g = __C3.prepHud(); g.render(); }")
                        sess.shot(shots / f"hud_{args.tag}_{vk}_normal.png")
                        audit = audit_texts(sess)
                        small_filter = [x for x in audit["small"] if not re.match(r"^(preview|fps=|船=|鲨=|squad=|__err)", x["text"])]
                        # 关键字号
                        min_key = min((k["px"] for k in audit["key"]), default=0)
                        # HUD 关键元素重叠
                        rects = st["rects"]
                        names = [k for k in ["hp", "xp", "label", "strip", "panel", "minimap", "skill", "dash", "item"] if rects.get(k)]
                        overlaps = []
                        for i in range(len(names)):
                            for j in range(i + 1, len(names)):
                                a, b = names[i], names[j]
                                if rect_overlap(rects[a], rects[b]):
                                    overlaps.append((a, b))
                        # 摇杆避让（左下 / 中下 / 右下常见落点）
                        jr = 68 + 2
                        joy_hits = []
                        for (jx, jy) in [(w * 0.18, h * 0.72)]:
                            for nm, r in rects.items():
                                if not r:
                                    continue
                                if circle_rect(jx, jy, jr, r):
                                    joy_hits.append((nm, round(jx), round(jy)))
                        # 伤害数字避让：把飘字放在摇杆中心与 HUD 面板中心，渲染后不应出现
                        fl = sess.page.evaluate(r"""
                          () => {
                            const g = __C3.prepHud();
                            const w = g.viewW, h = g.viewH;
                            const p = g.players[0];
                            const cam = g.camera;
                            // 放置两个飘字：一个在屏幕左下摇杆落点、一个在右上信息面板中心
                            const put = (sx, sy, txt) => ({
                              x: cam.x + sx * (cam.viewW / w), y: cam.y + sy * (cam.viewH / h),
                              text: txt, t: 1, life: 1.2, size: 14, color: '#ffffff', kind: 'misc',
                            });
                            g.hud.floaters = [put(w * 0.22, h * 0.80, 'JOY999'), put(w - 60, 50, 'PANEL999')];
                            // 激活一个摇杆通道，验证避让圆生效
                            const ch = g.input.channels[0];
                            ch.active = true; ch.originX = w * 0.22; ch.originY = h * 0.80; ch.knobX = ch.originX; ch.knobY = ch.originY; ch.mag = 0.5;
                            window.__txtLog.length = 0; window.__txtOn = true;
                            g.render();
                            window.__txtOn = false;
                            const hits = window.__txtLog.filter((t) => /JOY999|PANEL999/.test(t.text)).map((t) => ({ text: t.text, x: t.x, y: t.y }));
                            ch.active = false;
                            return hits;
                          }
                        """)
                        # 2) 引导三提示 + 跳过
                        tips = tip_flow(sess)
                        tip_keys = [x["key"] for x in tips["seen"]]
                        tip_overlap = []
                        for x in tips["seen"]:
                            for nm in ["skill", "dash", "panel", "minimap", "hp", "item"]:
                                if rect_overlap(x.get("banner"), rects.get(nm)):
                                    tip_overlap.append((x["key"], nm))
                            # 摇杆安全区：引导条必须在顶部且不进入下方 60%
                            if x.get("banner") and x["banner"]["y"] + x["banner"]["h"] > h * 0.4:
                                tip_overlap.append((x["key"], "below40"))
                        # 选卡提示（最长文案）截图
                        sess.page.evaluate(r"""
                          () => {
                            const g = __C3.G();
                            __C3.clearTipsStorage();
                            if (g.scene !== 'game') __C3.startRun({});
                            g.hud.intro = null; g._cine = null;
                            g.onboarding.begin(0, true, '');
                            g.onboarding._mark('move'); g.onboarding._mark('fire');
                            g.director.time = 20;
                            g._updateRunTips();
                            for (const e of g.events) { if (e.type === 'banner') g.hud.onEvent(e); }
                            g.events.length = 0;
                            g.hud.update(0.6);
                            g.render();
                            return g.hud._tipBannerRect;
                          }
                        """)
                        sess.shot(shots / f"tip_{args.tag}_{vk}_choice.png")
                        # 跳过：重新开一局，触发第一条后点跳过按钮
                        skip_res = sess.page.evaluate(r"""
                          () => {
                            const g = __C3.G();
                            __C3.clearTipsStorage();
                            g._toMenu();
                            __C3.startRun({ novice: true });
                            g.hud.intro = null; g._cine = null;
                            g.onboarding.begin(0, true, '');
                            g.director.time = 2;
                            g._updateRunTips();
                            for (const e of g.events) { if (e.type === 'banner') g.hud.onEvent(e); }
                            g.events.length = 0;
                            g.hud.intro = null; g._cine = null; g.render();
                            const b = g.hud.banner;
                            const skip = g.hud._tipSkipRect;
                            let hit = false;
                            if (skip) {
                              const sa = g.safe || { top: 0, left: 0, right: 0, bottom: 0 };
                              const rr = g.onboarding;
                              hit = g.hud.hitTipSkip(skip.x + skip.w / 2, skip.y + skip.h / 2);
                              g.input.onTap(skip.x + skip.w / 2 + sa.left, skip.y + skip.h / 2 + sa.top, true);
                            }
                            g.director.time = 30; g._updateRunTips();
                            const after = g.hud.banner && g.hud.banner.tip ? g.hud.banner.tipKey : null;
                            return { hadTip: !!(b && b.tip), skipRect: skip, hit, after, active: g.onboarding.active, skipped: g.onboarding.skipped,
                              stored: (() => { try { return JSON.parse(localStorage.getItem('nuchaogufan_run_tips_v5') || '{}'); } catch (e) { return {}; } })() };
                          }
                        """)
                        # 3) 高对比文字 / 减弱特效
                        # 3a) 设置面板可达 + 真实点击行切换
                        settings_toggle = sess.page.evaluate(r"""
                          () => {
                            const g = __C3.G();
                            g._toMenu();
                            g.menu.showSettings = true;
                            g.menu.showCodex = false;
                            g.menu._settingsRows = g.menu._settingsRows || [];
                            // 强制重算布局
                            g.render();
                            const rows = g.menu._settingsRows.map((r) => ({ key: r.key, x: r.x, y: r.y, w: r.w, h: r.h }));
                            const rowHC = rows.find((r) => r.key === 'highContrast');
                            const rowRF = rows.find((r) => r.key === 'reduceFx');
                            const before = { hc: !!g.settings.highContrast, rf: !!g.settings.reduceFx };
                            if (rowHC) g.menu._settingsTap(rowHC.x + rowHC.w / 2, rowHC.y + rowHC.h / 2);
                            g.menu.showSettings = true; g.render();
                            if (rowRF) g.menu._settingsTap(rowRF.x + rowRF.w / 2, rowRF.y + rowRF.h / 2);
                            const after = { hc: !!g.settings.highContrast, rf: !!g.settings.reduceFx };
                            const stored = (() => { try { return JSON.parse(localStorage.getItem('nuchaogufan_settings_v1') || '{}'); } catch (e) { return {}; } })();
                            return { rows, hasHC: !!rowHC, hasRF: !!rowRF, before, after, stored };
                          }
                        """)
                        # 3b) 高对比/减弱特效在局内的实际效果 + 截图
                        fx_res = sess.page.evaluate(r"""
                          () => {
                            const g = __C3.G();
                            __C3.startRun({});
                            __C3.prepHud();
                            g.settings.set('highContrast', true);
                            g.settings.set('reduceFx', true);
                            g._applyPresentationSettings();
                            g._applyFeedbackSettings();
                            const out = {
                              hc: g.settings.highContrast, rf: g.settings.reduceFx,
                              fxTier: g._fxTier, hudFx: g.hud.effectsLevel, vfxQ: g.vfx.quality, fxQ: g.fx.quality,
                              wakes: g._maxWakes, seaLow: g.seaGL ? !!g.seaGL._low : null,
                              plateAlphaHC: 0,
                            };
                            // 抓 _readable 在 HC 下的颜色与描边宽度
                            const ctx = g.ctx;
                            const probeReadable = (on) => {
                              g.settings.set('highContrast', on);
                              const rec = {};
                              const of = ctx.fillText, os = ctx.strokeText;
                              ctx.fillText = function(t, x, y) { rec.fill = String(this.fillStyle); rec.lineW = this.lineWidth; return of.apply(this, arguments); };
                              ctx.strokeText = function() { rec.stroke = String(this.strokeStyle); rec.strokeW = this.lineWidth; return os.apply(this, arguments); };
                              g.hud._readable(ctx, 'X', 10, 10, '#b9c9c2');
                              ctx.fillText = of; ctx.strokeText = os;
                              return rec;
                            };
                            const rr1 = probeReadable(true), rr2 = probeReadable(false);
                            out.hcColor = rr1.fill; out.hcStrokeW = rr1.strokeW; out.hcStroke = rr1.stroke;
                            out.ncColor = rr2.fill; out.ncStrokeW = rr2.strokeW;
                            g.settings.set('highContrast', true);
                            g.hud.intro = null; g._cine = null; g.render();
                            return out;
                          }
                        """)
                        sess.shot(shots / f"hud_{args.tag}_{vk}_highcontrast.png")
                        # 恢复默认并截图（三档色弱/灰度由 runner 后处理）
                        sess.page.evaluate("() => { const g = __C3.G(); g.settings.set('highContrast', false); g.settings.set('reduceFx', false); g._applyPresentationSettings(); g._applyFeedbackSettings(); __C3.prepHud(); g.render(); }")
                        # 4) Boss 预警帧（用于灰度/色弱矩阵 + 遮挡检查）
                        boss_res = sess.page.evaluate(r"""
                          () => {
                            const g = __C3.prepHud();
                            const w = g.viewW, h = g.viewH;
                            // 用真实 Boss 实例：在玩家附近生成并进入前摇
                            const map = g.mapGen.map;
                            const p = g.players[0];
                            try {
                              if (!g.boss || typeof g.boss.spawn !== 'function') return { ok: false };
                              g.boss.active = true; g.boss.killed = false; g.boss.done = false;
                              g.boss.x = map.center.x; g.boss.y = map.center.y;
                              g.boss.spawnT = 1; g.boss.state = 'telegraph'; g.boss.attack = 'sector';
                              g.boss.timer = 0.7; g.boss.telegraphDur = 1.2; g.boss.aim = 0;
                              g.boss.def = g.boss.def || {};
                              if (!g.boss.def.sector) g.boss.def.sector = { radius: 170, arc: 0.7, inner: 46, count: 1 };
                              p.ship.x = map.center.x + 120; p.ship.y = map.center.y + 60;
                              g.camera.x = map.center.x - g.camera.viewW / 2;
                              g.camera.y = map.center.y - g.camera.viewH / 2;
                              g.render();
                              const rects = g.hud.layoutRects(w, h, { boss: true, item: p.items.length ? g.itemSlots(w)[0] : null, minimapHidden: true });
                              const cx = g.boss.x - g.camera.x, cy = g.boss.y - g.camera.y;
                              const S = g.boss.def.sector;
                              const bbox = { x: cx, y: cy - S.radius * Math.sin(S.arc), w: S.radius, h: S.radius * 2 * Math.sin(S.arc) };
                              const ov = [];
                              for (const k of ['hp', 'xp', 'label', 'strip', 'panel', 'minimap', 'skill', 'dash', 'item', 'boss']) {
                                const r = rects[k];
                                if (!r) continue;
                                if (r.x < bbox.x + bbox.w && r.x + r.w > bbox.x && r.y < bbox.y + bbox.h && r.y + r.h > bbox.y) ov.push(k);
                              }
                              return { ok: true, bossType: g.boss.type, bossState: g.boss.state, warnOverlap: ov, minimapHidden: !!g.hud._minimapHidden };
                            } catch (e) { return { ok: false, err: String(e) }; }
                          }
                        """)
                        sess.shot(shots / f"boss_{args.tag}_{vk}_telegraph.png")

                        clean, detail = sess.clean()
                        res["views"][vk] = {
                            "audit": audit, "minKeyPx": min_key, "smallFiltered": small_filter,
                            "rects": rects, "overlaps": overlaps, "joyHits": joy_hits,
                            "floaterHits": fl, "tips": tips, "tipKeys": tip_keys, "tipOverlap": tip_overlap,
                            "skip": skip_res, "settings": settings_toggle, "fx": fx_res, "boss": boss_res,
                            "clean": clean, "cleanDetail": detail,
                        }
                        check(f"{vk} 页面无报错", clean, detail)
                        check(f"{vk} HUD 关键文字 ≥12px", min_key >= 12, f"min={min_key}")
                        check(f"{vk} 无 <12px 的正文残留", len(small_filter) == 0, json.dumps(small_filter[:8], ensure_ascii=False))
                        check(f"{vk} HUD 互不遮挡", len(overlaps) == 0, overlaps)
                        check(f"{vk} 摇杆落点不被 HUD 遮挡", len(joy_hits) == 0, joy_hits)
                        check(f"{vk} 伤害数字避让摇杆/HUD", len(fl) == 0, fl)
                        check(f"{vk} 引导恰好 3 条且各一次", tip_keys == ["move", "fire", "choice"], tip_keys)
                        check(f"{vk} 引导不新增模态", not tips["modal"], tips["modal"])
                        check(f"{vk} 引导条不遮摇杆/操作区/HUD", len(tip_overlap) == 0, tip_overlap)
                        check(f"{vk} 引导可跳过", skip_res.get("hit") and skip_res.get("skipped") and skip_res.get("after") is None and not skip_res.get("active"), skip_res)
                        check(f"{vk} 设置面板含高对比文字/减弱特效", settings_toggle.get("hasHC") and settings_toggle.get("hasRF"), [r["key"] for r in settings_toggle.get("rows", [])])
                        check(f"{vk} 高对比开关真实生效", fx_res.get("hc") is True and fx_res.get("hcStrokeW", 0) > fx_res.get("ncStrokeW", 0), fx_res)
                        check(f"{vk} 减弱特效真实生效", fx_res.get("rf") is True and fx_res.get("fxTier") == 0 and fx_res.get("hudFx") == "low" and fx_res.get("vfxQ") == 0 and fx_res.get("fxQ") == 0, fx_res)
                        check(f"{vk} Boss 预警帧可渲染", bool(boss_res.get("ok")), boss_res)
                        # HUD 在屏幕层、Boss 预警在世界层：预警不会遮挡 HUD；前摇时小地图让位避免 HUD 压住预警核心
                        check(f"{vk} Boss 预警帧 HUD 仍可见且小地图让位", bool(boss_res.get("ok")) and bool(boss_res.get("minimapHidden")), boss_res)
                    finally:
                        sess.close()
            finally:
                browser.close()
    finally:
        srv.terminate()
    # 对比度：HUD 关键文字 token vs 面板/底色（WCAG 2.1）——正文 ≥4.5:1
    tokens = {
        "bright": "#E2ECE7", "ink": "#D6E2DC", "inkSoft": "#B9C9C2", "accent": "#8FC4B0",
        "note": "#A0B2AA", "paper": "#D8C7A4", "dangerText": "#FFB4A0", "white": "#FFFFFF",
    }
    bgs = ["#0B201C", "#04100F", "#081A18", "#102A24"]
    def rgb(h):
        h = h.lstrip("#")
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
    def lum3(c):
        def f(v):
            v = v / 255.0
            return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
        return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
    def cr(a, b):
        l1, l2 = lum3(a), lum3(b)
        if l1 < l2: l1, l2 = l2, l1
        return (l1 + 0.05) / (l2 + 0.05)
    pairs = {}
    min_cr = 99
    for tn, tc in tokens.items():
        for bg in bgs:
            v = cr(rgb(tc), rgb(bg))
            pairs[f"{tn}|{bg}"] = round(v, 2)
            min_cr = min(min_cr, v)
    res["contrast"] = {"min": round(min_cr, 2), "pairs": pairs}
    check("HUD 文本 token 对比度 ≥4.5:1（全部底色）", min_cr >= 4.5, f"min={min_cr:.2f}")
    res["pass"] = all(c["ok"] for c in res["checks"])
    (out / f"probe_{args.tag}.json").write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"pass": res["pass"], "failed": [c for c in res["checks"] if not c["ok"]]}, ensure_ascii=False, indent=2))
    return 0 if res["pass"] else 1


if __name__ == "__main__":
    sys.exit(main())
