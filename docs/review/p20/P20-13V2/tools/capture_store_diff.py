#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-13V2 商店截图对照采集：同一套状态注入脚本分别跑 rc1 / rc2 单文件离线 pack。

采集方式（如实标注）：Chromium headless + 单文件离线 HTML（file://）+ 状态注入 / 脚本化取景；
不是真人连续试玩，也不是真机录屏。
覆盖：
  - 结算页 result（1280x720 / 960x540 / 390x844）
  - 图鉴成就页 codex_tab8（翻页 44px 修复；同上三视口）
  - 图鉴新潮页 codex_tab9（390x844 / 1280x720）
  - 局内 390 HUD game_hud（暂停纸签左移 / Boss 横幅下移；三视口）
  - 船坞 shipyard（960x540 面板 440px / 行高 48px；三视口）
  - 390/960 混战+Boss 预警+撤离+摇杆 overlap（同 tools/p19_08_overlap.py 场景）
可选 --store-shots：额外以 432x768 @DPR2.5 输出 1080x1920 rc2 商店竖版截图。
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import pathlib
import time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
CHROME = '/opt/google/chrome/chrome'
VIEWS = [('1280x720', 1280, 720), ('960x540', 960, 540), ('390x844', 390, 844)]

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
    const p = Math.max(0, (44 - b.h) / 2);
    if (b.ad) return { x: b.x, y: b.y - p, w: b.w, h: b.h + p };
    if (b.mini) return { x: b.x, y: b.y, w: b.w, h: b.h + p };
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
  for (let i = 0; i < buttons.length; i++) for (let j = i + 1; j < buttons.length; j++) {
    const ov = overlap(buttons[i].eff, buttons[j].eff);
    if (ov) overlaps.push({ a: buttons[i].id, b: buttons[j].id, ...ov });
  }
  return {
    buttons,
    overlaps,
    overlapCount: overlaps.length,
    allEffMin44: buttons.every((b) => b.eff.w >= 44 && b.eff.h >= 44),
    share: buttons.find((b) => b.id === 'share') || null,
    record: buttons.find((b) => b.id === 'record') || null,
    endgame: buttons.find((b) => b.id === 'endgame') || null,
  };
}"""

CODEX_JS = """(tab) => {
  const g = window.__game, m = g.menu;
  if (g.scene !== 'menu') g._toMenu();
  g._menuTrans = null; g.fade = 0;
  m._closeModals && m._closeModals();
  m._unlockToast = null; m._yardMsg = ''; m.selectedMode = -1;
  m.showCodex = true; m.codexTab = tab; m._achPage = 0; m.time = 2;
  try { if (m.archive) m.archive.reload(); } catch (e) {}
  g.render(); g.render();
  const out = { tab, rows: m._p18NewRows ? m._p18NewRows().length : null };
  if (tab === 8 && m._achNavRects) {
    out.pages = m._achNavRects.pages;
    out.prev = { w: m._achNavRects.prev.w, h: m._achNavRects.prev.h };
    out.next = { w: m._achNavRects.next.w, h: m._achNavRects.next.h };
  }
  return out;
}"""

YARD_JS = """() => {
  const g = window.__game, m = g.menu;
  if (g.scene !== 'menu') g._toMenu();
  g._menuTrans = null; g.fade = 0;
  m._closeModals && m._closeModals();
  m._unlockToast = null; m._yardMsg = ''; m.selectedMode = -1;
  m.meta.relics = 0; m.showShipyard = true; m.time = 2;
  m._layoutYard();
  g.render(); g.render();
  const rows = (m._yardRows || []).map((r) => ({
    id: r.id,
    visual: { x: r.x, y: r.y, w: r.w, h: r.h },
  }));
  return {
    panel: m._yardPanel,
    rows,
    rowH: rows[0] ? rows[0].visual.h : null,
    rowGap: rows.length > 2 ? rows[2].visual.y - rows[0].visual.y : null,
    cols: m._yardCols,
  };
}"""

PAUSE_JS = """() => {
  const g = window.__game;
  if (typeof g._pauseBtnRect !== 'function') { g.render(); return { skip: 'no _pauseBtnRect in this build' }; }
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
  const probePt = { x: 210, y: 792 };
  const wasPaused = g.paused;
  g.paused = false;
  g.input.onTap(probePt.x, probePt.y, true);
  const pausedAfterTap = g.paused;
  g.paused = wasPaused;
  g.render();
  return { rect, eff, dash: dashHit, overlap: overlap(eff, dashHit), pausedAfterTap };
}"""

MENU_JS = """() => {
  const g = window.__game, m = g.menu;
  if (g.scene !== 'menu') g._toMenu();
  g._menuTrans = null; g.fade = 0;
  m._closeModals && m._closeModals();
  m._unlockToast = null; m._yardMsg = ''; m.selectedMode = -1;
  m.time = 4; m.bg._artAt = 0;
  g.render(); g.render();
  return { scene: g.scene, entryCards: (m._entryCards || []).map((c) => c.id) };
}"""

SETTINGS_CB_JS = """() => {
  const g = window.__game, m = g.menu;
  if (g.scene !== 'menu') g._toMenu();
  g._menuTrans = null; g.fade = 0;
  m._closeModals && m._closeModals();
  m._unlockToast = null; m._yardMsg = ''; m.selectedMode = -1;
  m.showSettings = true; m.showFeedback = false; m.time = 2;
  if (g.settings) { g.settings.data.colorblind = true; }
  m._settingsLayout();
  g.render(); g.render();
  return { colorblind: !!(g.settings && g.settings.colorblind) };
}"""


def load_overlap_scene_js():
    p = ROOT / 'tools' / 'p19_08_overlap.py'
    spec = importlib.util.spec_from_file_location('p1908overlap', p)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.SCENE_JS


def capture_one(pw, html, tag, out_dir, store=False):
    out_dir.mkdir(parents=True, exist_ok=True)
    scene_js = load_overlap_scene_js()
    meta = {'tag': tag, 'html': str(html), 'sha256': __import__('hashlib').sha256(html.read_bytes()).hexdigest(), 'views': {}}
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, headless=True, args=['--no-sandbox', '--use-gl=swiftshader'])
        views = [('1080x1920', 432, 768, 2.5)] if store else [(n, w, h, 1) for n, w, h in VIEWS]
        for vp_name, vw, vh, dpr in views:
            ctx = br.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=dpr)
            page = ctx.new_page()
            page.set_default_timeout(120000)
            errs = []
            page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
            page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
            page.goto(html.as_uri() + '?tlm=off', wait_until='load')
            page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
            page.add_style_tag(content='#hud,#__err{display:none!important}')
            try:
                page.evaluate('() => document.fonts && document.fonts.ready')
            except Exception:
                pass
            page.wait_for_timeout(250)
            rec = {}

            if store:
                # 1080x1920 竖版商店候选图（rc2 only）
                page.evaluate(MENU_JS); page.wait_for_timeout(80)
                page.screenshot(path=str(out_dir / f'menu_{vp_name}.png'))
                page.evaluate(START_RUN_JS); page.evaluate(RESULT_JS); page.wait_for_timeout(100)
                page.screenshot(path=str(out_dir / f'result_{vp_name}.png'))
                page.evaluate('(t) => { const g=window.__game; if(g.scene!=="menu") g._toMenu(); }', 9)
                page.evaluate(CODEX_JS, 9); page.wait_for_timeout(60)
                page.screenshot(path=str(out_dir / f'codex_new_{vp_name}.png'))
                page.evaluate(CODEX_JS, 8); page.wait_for_timeout(60)
                page.screenshot(path=str(out_dir / f'codex_ach_{vp_name}.png'))
                page.evaluate(YARD_JS); page.wait_for_timeout(60)
                page.screenshot(path=str(out_dir / f'shipyard_{vp_name}.png'))
                page.evaluate(SETTINGS_CB_JS); page.wait_for_timeout(60)
                page.screenshot(path=str(out_dir / f'settings_cb_{vp_name}.png'))
                rec['errors'] = errs
                meta['views'][vp_name] = rec
                ctx.close()
                continue

            # 1) 结算页
            page.evaluate(START_RUN_JS)
            page.evaluate(RESULT_JS)
            page.wait_for_timeout(80)
            page.screenshot(path=str(out_dir / f'result_{vp_name}_{tag}.png'))
            rec['result'] = page.evaluate(RESULT_HIT_JS)

            # 2) 图鉴成就页 + 新潮
            page.evaluate('() => { const g=window.__game; if(g.scene!=="menu") g._toMenu(); }')
            rec['codex_tab8'] = page.evaluate(CODEX_JS, 8)
            page.wait_for_timeout(60)
            page.screenshot(path=str(out_dir / f'codex_tab8_{vp_name}_{tag}.png'))
            rec['codex_tab9'] = page.evaluate(CODEX_JS, 9)
            page.wait_for_timeout(60)
            page.screenshot(path=str(out_dir / f'codex_tab9_{vp_name}_{tag}.png'))

            # 3) 船坞
            rec['yard'] = page.evaluate(YARD_JS)
            page.wait_for_timeout(60)
            page.screenshot(path=str(out_dir / f'yard_{vp_name}_{tag}.png'))

            # 4) 局内 HUD
            page.evaluate(START_RUN_JS)
            page.wait_for_timeout(60)
            rec['pauseDash'] = page.evaluate(PAUSE_JS)
            page.wait_for_timeout(40)
            page.screenshot(path=str(out_dir / f'game_hud_{vp_name}_{tag}.png'))

            # 5) 混战+Boss 预警+撤离+摇杆 overlap（390/960）
            if vp_name in ('390x844', '960x540'):
                page.goto(html.as_uri() + '?seed=scan2&tlm=off', wait_until='load')
                page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
                page.add_style_tag(content='#hud,#__err{display:none!important}')
                page.wait_for_timeout(200)
                page.evaluate(scene_js)
                rec['overlap'] = page.evaluate('([w,h]) => window.__P1908.mixed(w,h)', [vw, vh]).get('report', {})
                page.wait_for_timeout(80)
                page.screenshot(path=str(out_dir / f'overlap_{vp_name}_{tag}.png'))

            rec['errors'] = errs
            meta['views'][vp_name] = rec
            ctx.close()
        br.close()
    (out_dir / f'capture-{tag}.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding='utf-8')
    print('captured', tag, '->', out_dir, 'errors', [k for k, v in meta['views'].items() if v.get('errors')])
    return meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--html', required=True)
    ap.add_argument('--tag', required=True)
    ap.add_argument('--out-dir', required=True)
    ap.add_argument('--store-shots', action='store_true')
    args = ap.parse_args()
    html = pathlib.Path(args.html).resolve()
    out_dir = pathlib.Path(args.out_dir)
    if not out_dir.is_absolute():
        out_dir = ROOT / out_dir
    capture_one(None, html, args.tag, out_dir, store=args.store_shots)


if __name__ == '__main__':
    main()
