#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-14 三条 P1 + 两条 P2 回归探针（浏览器实跑，只读游戏状态，不改玩法）。

用法：
  python3 docs/handoff/P20-14/tools/probe_p20_14.py --phase before
  python3 docs/handoff/P20-14/tools/probe_p20_14.py --phase after
产出：
  docs/handoff/P20-14/evidence/probe-<phase>.json
  docs/handoff/P20-14/evidence/result-hit-test-<phase>.json
  docs/handoff/P20-14/evidence/hud-hit-test-<phase>.json
  docs/handoff/P20-14/screenshots/<phase>/*.png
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

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / 'docs' / 'handoff' / 'P20-14'
EVID = OUT / 'evidence'
SHOTS = OUT / 'screenshots'
VIEWS = [(1280, 720), (960, 540), (390, 844)]


def start_server():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    class QuietServer(http.server.ThreadingHTTPServer):
        def handle_error(self, request, client_address):
            pass

    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    handler = functools.partial(Quiet, directory=str(ROOT))
    srv = QuietServer(('127.0.0.1', port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{port}'


def chrome_path():
    for cand in ('/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
                 '/usr/bin/chromium', '/usr/bin/chromium-browser'):
        if pathlib.Path(cand).is_file():
            return cand
    return None


START_RUN_JS = """() => {
  const g = window.__game;
  if (g.scene !== 'menu') g._toMenu();
  g._menuTrans = null; g.fade = 0;
  g.menu._closeModals && g.menu._closeModals();
  g.menu.showCodex = false;
  const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
  if (mi >= 0) g.menu.selectedMode = mi;
  g._introSeen = new Set(['lagoon', 'strait', 'isles', 'abyss', 'vortex']);
  g.running = false;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false;
    g._startRunNow();
  }
  if (g.levelup && g.levelup.active) g.levelup.close();
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  g.fade = 0; g.slowmo = 0; g.hitstop = 0; g.running = false;
  if (g.hud) {
    g.hud.evo = null; g.hud.intro = null; g.hud.bossIntro = null; g.hud.banner = null;
    g.hud.floaters.length = 0; g.hud.impacts.length = 0;
  }
  g.render();
  return true;
}"""

RESULT_JS = """() => {
  const g = window.__game, p = g.players[0];
  g.director.time = 41; g.director.level = 12; g.director.totalKills = 120;
  g._openingCard = true; p.ship.invincible = 999;
  for (let i = 0; i < 24; i++) {
    if (g.levelup && g.levelup.active) g.levelup.close();
    p.ship.invincible = 999; g.update(1 / 30);
  }
  if (g.runEvents && g.runEvents.anomaly) g.runEvents.anomaly.update(0.01, g);
  p.weapons.broadside = 3; p.weapons.sail = 2; p.weapons.lightning = 2; p.weapons.compass = 1;
  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
  g._evolve && g._evolve(p, 'broadside');
  g.finished = false; g._finishRun(true); g.running = false;
  if (g.result) {
    g.result.time = 5; g.result.gradeK = 1;
    if (g.result.stats) g.result.shownScore = g.result.stats.score;
    g.result.notice = '';
  }
  g.fade = 0; g.render(); g.render();
  return true;
}"""

RESULT_HIT_JS = """() => {
  const g = window.__game, r = g.result;
  const effRect = (b) => {
    if (b.hit) return { x: b.hit.x, y: b.hit.y, w: b.hit.w, h: b.hit.h };
    if (b.ad) {
      const p = Math.max(0, (44 - b.h) / 2);
      return { x: b.x, y: b.y - p, w: b.w, h: b.h + p };
    }
    if (b.mini) {
      const p = Math.max(0, (44 - b.h) / 2);
      return { x: b.x, y: b.y, w: b.w, h: b.h + p };
    }
    const p = Math.max(0, (44 - b.h) / 2);
    return { x: b.x, y: b.y - p, w: b.w, h: b.h + 2 * p };
  };
  const buttons = r.buttons.map((b) => ({
    id: b.id, label: b.label,
    visual: { x: b.x, y: b.y, w: b.w, h: b.h },
    eff: effRect(b),
    hitSource: b.hit ? 'explicit' : 'derived',
  }));
  const overlap = (a, b) => {
    const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return x > 0 && y > 0 ? { w: Math.round(x * 100) / 100, h: Math.round(y * 100) / 100 } : null;
  };
  const overlaps = [];
  for (let i = 0; i < buttons.length; i++) {
    for (let j = i + 1; j < buttons.length; j++) {
      const ov = overlap(buttons[i].eff, buttons[j].eff);
      if (ov) overlaps.push({ a: buttons[i].id, b: buttons[j].id, ...ov });
    }
  }
  const byId = {};
  for (const b of buttons) byId[b.id] = b;
  const tapAt = (x, y) => r.onTap(x, y);
  const taps = {};
  for (const b of buttons) {
    const v = b.visual;
    taps[b.id + 'Center'] = tapAt(v.x + v.w / 2, v.y + v.h / 2);
    taps[b.id + 'TopMinus2'] = tapAt(v.x + v.w / 2, v.y - 2);
    taps[b.id + 'BottomMinus2'] = tapAt(v.x + v.w / 2, v.y + v.h - 2);
    taps[b.id + 'BottomPlus5'] = tapAt(v.x + v.w / 2, v.y + v.h + 5);
    taps[b.id + 'BottomPlus8'] = tapAt(v.x + v.w / 2, v.y + v.h + 8);
  }
  // 旧重叠带代表点：share/record 视觉下方 5px（原误触 endgame）
  const share = byId.share, record = byId.record;
  const shareBottomPlus5 = share ? tapAt(share.visual.x + share.visual.w / 2, share.visual.y + share.visual.h + 5) : null;
  const recordBottomPlus5 = record ? tapAt(record.visual.x + record.visual.w / 2, record.visual.y + record.visual.h + 5) : null;
  return {
    buttons, overlaps, taps,
    shareBottomPlus5, recordBottomPlus5,
    allEffMin44: buttons.every((b) => b.eff.w >= 44 && b.eff.h >= 44),
    overlapCount: overlaps.length,
  };
}"""

CODEX_JS = """() => {
  const g = window.__game, m = g.menu;
  if (g.scene !== 'menu') g._toMenu();
  g._menuTrans = null; g.fade = 0;
  m._closeModals && m._closeModals();
  m.showCodex = true; m.codexTab = 8; m._achPage = 0; m.time = 2;
  g.render();
  const n = m._achNavRects;
  const scanButton = (which) => {
    const b = n[which];
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const hitAt = (x, y) => {
      m.showCodex = true; m.codexTab = 8; m.time = 2;
      if (which === 'next') {
        if (n.pages <= 1) return false;
        m._achNavRects = Object.assign({}, n, { page: 0 });
        m._achPage = 0;
        m.onTap(x, y);
        return m._achPage === 1;
      }
      m._achNavRects = Object.assign({}, n, { page: n.pages - 1 });
      m._achPage = n.pages - 1;
      m.onTap(x, y);
      return m._achPage === n.pages - 2;
    };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let dx = -40; dx <= 40; dx++) {
      if (hitAt(cx + dx, cy)) { minX = Math.min(minX, cx + dx); maxX = Math.max(maxX, cx + dx); }
    }
    for (let dy = -40; dy <= 40; dy++) {
      if (hitAt(cx, cy + dy)) { minY = Math.min(minY, cy + dy); maxY = Math.max(maxY, cy + dy); }
    }
    const eff = Number.isFinite(minX)
      ? { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }
      : { x: cx, y: cy, w: 0, h: 0 };
    return { visual: b, eff, w: eff.w, h: eff.h };
  };
  const prev = scanButton('prev');
  const next = scanButton('next');
  m._achPage = 0; m.showCodex = true; m.codexTab = 8; m.time = 2; g.render();
  return { pages: n.pages, prev, next };
}"""

PAUSE_JS = """() => {
  const g = window.__game;
  const sa = g.safe || { top: 0, left: 0, right: 0, bottom: 0 };
  const sw = Math.max(160, g.viewW - (sa.left || 0) - (sa.right || 0));
  const sh = Math.max(160, g.viewH - (sa.top || 0) - (sa.bottom || 0));
  g._updateActionZones();
  const rect = g._pauseBtnRect(sw, sh);
  const hw = Math.max(rect.w, 44), hh = Math.max(rect.h, 44);
  const eff = { x: rect.x - (hw - rect.w) / 2, y: rect.y - (hh - rect.h) / 2, w: hw, h: hh };
  const dash = (g.input.zones || []).find((z) => z.kind === 'dash');
  const dashHit = dash ? { kind: dash.kind, x: dash.x, y: dash.y, r: dash.r, hitR: dash.r + 6 } : null;
  const overlap = (r, c) => {
    if (!r || !c) return null;
    const nx = Math.max(r.x, Math.min(c.x, r.x + r.w));
    const ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
    const dx = c.x - nx, dy = c.y - ny;
    return dx * dx + dy * dy < c.hitR * c.hitR;
  };
  // 代表点：旧证据 (210,792)
  const probePt = { x: 210, y: 792 };
  const pauseHitAtPt = g._pauseBtnHit(probePt.x, probePt.y);
  const dashHitAtPt = dash ? Math.hypot(probePt.x - dash.x, probePt.y - dash.y) <= dash.r + 6 : false;
  // 走真实 input.onTap 判定暂停优先
  const wasPaused = g.paused;
  g.paused = false;
  g.input.onTap(probePt.x, probePt.y, true);
  const pausedAfterTap = g.paused;
  g.paused = wasPaused;
  g.render();
  return {
    rect, eff, effW: eff.w, effH: eff.h,
    dash: dashHit,
    overlap: overlap(eff, dashHit),
    probePoint: { ...probePt, pauseHit: pauseHitAtPt, dashHit: dashHitAtPt, pausedAfterTap },
    allMin44: eff.w >= 44 && eff.h >= 44,
  };
}"""

YARD_JS = """() => {
  const g = window.__game, m = g.menu;
  if (g.scene !== 'menu') g._toMenu();
  g._menuTrans = null; g.fade = 0;
  m._closeModals && m._closeModals();
  m.meta.relics = 0; m.showShipyard = true; m.time = 2;
  g.render();
  const effRect = (r) => {
    const w = Math.max(r.w, 44), h = Math.max(r.h, 44);
    return { x: r.x - (w - r.w) / 2, y: r.y - (h - r.h) / 2, w, h };
  };
  const rows = m._yardRows.map((r) => ({
    id: r.id,
    visual: { x: r.x, y: r.y, w: r.w, h: r.h },
    eff: effRect(r),
  }));
  const overlap = (a, b) => {
    const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return x > 0 && y > 0 ? { w: Math.round(x * 100) / 100, h: Math.round(y * 100) / 100 } : null;
  };
  const overlaps = [];
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const ov = overlap(rows[i].eff, rows[j].eff);
      if (ov) overlaps.push({ a: rows[i].id, b: rows[j].id, ...ov });
    }
  }
  const tapAt = (x, y) => {
    m._yardMsg = '';
    m.showShipyard = true;
    m.onTap(x, y);
    return m._yardMsg;
  };
  return {
    panel: m._yardPanel,
    rows, overlaps, overlapCount: overlaps.length,
    allMin44: rows.every((r) => r.eff.w >= 44 && r.eff.h >= 44),
    tap400_214: tapAt(400, 214),
    tap400_220: tapAt(400, 220),
    rowGap: rows.length > 2 ? (rows[2].visual.y - rows[0].visual.y) : null,
    rowH: rows[0].visual.h,
    rowW: rows[0].visual.w,
    cols: m._yardCols,
  };
}"""

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--phase', choices=['before', 'after'], required=True)
    args = ap.parse_args()
    phase = args.phase
    shot_dir = SHOTS / phase
    shot_dir.mkdir(parents=True, exist_ok=True)
    EVID.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    probe = {'phase': phase, 'time': time.strftime('%Y-%m-%d %H:%M:%S'), 'views': {}}
    result_evidence = {}
    hud_evidence = {}
    try:
        with sync_playwright() as pw:
            kw = {'headless': True, 'args': ['--no-sandbox', '--use-gl=swiftshader']}
            cp = chrome_path()
            if cp:
                kw['executable_path'] = cp
            br = pw.chromium.launch(**kw)
            try:
                for vw, vh in VIEWS:
                    tag = f'{vw}x{vh}'
                    rec = {}
                    ctx = br.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=1)
                    page = ctx.new_page()
                    errs = []
                    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
                    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
                    page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
                    page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
                    page.wait_for_timeout(150)

                    # 1) 结算页
                    page.evaluate(START_RUN_JS)
                    page.evaluate(RESULT_JS)
                    page.wait_for_timeout(80)
                    page.screenshot(path=str(shot_dir / f'result_{tag}_{phase}.png'))
                    rec['result'] = page.evaluate(RESULT_HIT_JS)
                    result_evidence[tag] = rec['result']

                    # 2) 图鉴成就页翻页
                    page.evaluate("() => { const g=__game; if(g.scene!=='menu') g._toMenu(); }")
                    page.evaluate(CODEX_JS)
                    page.wait_for_timeout(60)
                    page.screenshot(path=str(shot_dir / f'codex_tab8_{tag}_{phase}.png'))
                    rec['codex'] = page.evaluate(CODEX_JS)

                    # 3) 船坞与局内 HUD
                    page.evaluate("() => { const g=__game; if(g.scene!=='menu') g._toMenu(); }")
                    rec['yard'] = page.evaluate(YARD_JS)
                    page.wait_for_timeout(60)
                    page.screenshot(path=str(shot_dir / f'yard_{tag}_{phase}.png'))
                    page.evaluate(START_RUN_JS)
                    page.wait_for_timeout(60)
                    rec['pauseDash'] = page.evaluate(PAUSE_JS)
                    page.wait_for_timeout(40)
                    page.screenshot(path=str(shot_dir / f'game_hud_{tag}_{phase}.png'))
                    rec['errors'] = errs
                    probe['views'][tag] = rec
                    ctx.close()

                # 4) 390×844 与 960×540：P19-08 重叠场景截图（同 tools/p19_08_overlap.py）
                import importlib.util
                spec = importlib.util.spec_from_file_location('p1908overlap', ROOT / 'tools' / 'p19_08_overlap.py')
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                for vw, vh in [(390, 844), (960, 540)]:
                    tag = f'{vw}x{vh}'
                    ctx = br.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=1)
                    page = ctx.new_page()
                    page.goto(f'{base}/preview.html?seed=scan2&tlm=off', wait_until='load')
                    page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
                    page.wait_for_timeout(200)
                    page.evaluate(mod.SCENE_JS)
                    page.evaluate('([w,h]) => window.__P1908.mixed(w,h)', [vw, vh])
                    page.wait_for_timeout(80)
                    page.screenshot(path=str(shot_dir / f'overlap_{tag}_{phase}.png'))
                    ctx.close()
            finally:
                br.close()
    finally:
        srv.shutdown()

    hud_evidence = {
        '390x844': probe['views'].get('390x844', {}).get('pauseDash'),
        '960x540_yard': probe['views'].get('960x540', {}).get('yard'),
        '960x540_pauseDash': probe['views'].get('960x540', {}).get('pauseDash'),
        'yard_views': {k: v.get('yard') for k, v in probe['views'].items()},
        'codex_views': {k: v.get('codex') for k, v in probe['views'].items()},
    }
    (EVID / f'probe-{phase}.json').write_text(json.dumps(probe, ensure_ascii=False, indent=2), encoding='utf-8')
    (EVID / f'result-hit-test-{phase}.json').write_text(json.dumps(result_evidence, ensure_ascii=False, indent=2), encoding='utf-8')
    (EVID / f'hud-hit-test-{phase}.json').write_text(json.dumps(hud_evidence, ensure_ascii=False, indent=2), encoding='utf-8')
    for tag, r in result_evidence.items():
        print(f"[result {tag}] overlap={r['overlapCount']} allMin44={r['allEffMin44']} "
              f"shareBottomPlus5={r['shareBottomPlus5']} recordBottomPlus5={r['recordBottomPlus5']}")
    for tag, c in hud_evidence['codex_views'].items():
        print(f"[codex {tag}] prev={c['prev']['w']}x{c['prev']['h']} next={c['next']['w']}x{c['next']['h']}")
    print('[pauseDash 390]', json.dumps(hud_evidence['390x844'], ensure_ascii=False))
    print('[yard 960]', json.dumps({k: hud_evidence['960x540_yard'][k] for k in ('overlaps', 'tap400_214', 'tap400_220', 'rowH', 'rowGap', 'allMin44')}, ensure_ascii=False))
