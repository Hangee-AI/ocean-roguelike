#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-05 战斗 HUD 与局内可读性验收探针（真实构建浏览器实跑）。

覆盖：
  1. 三视口（1280×720 / 960×540 / 390×844）HUD 版式：安全区内、无互相遮挡、触控 ≥44
  2. 镜头缩放/震屏时 HUD 不跟着抖（HUD 渲染变换无缩放分量 + 布局矩形不变）
  3. P19 进化标题 / Boss 条 / Boss 预警 / 撤离 / 动作键 不互相遮挡，警告中心不被 HUD 覆盖
  4. 低画质 + 色弱档：后处理关闭（无全屏模糊/压暗遮罩），危险预警与拾取物像素仍可检出
  5. 旧 HUD 黑框：新 HUD 纸签/黄铜刻度调用计数 + 旧样式机检（由 check_old_style 另跑）
  6. 随机 10 张战斗帧可读性抽检（玩家 / 下一步危险 / 可捡物）+ 联系表截图
输出：docs/handoff/P20-05/evidence/p20-05-probe.json 与 screenshots/random10/
"""
from __future__ import annotations
import argparse, json, pathlib, random, re, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

VIEWS = [(1280, 720), (960, 540), (390, 844)]
FRAME_SEEDS = [("scan0", "lagoon"), ("scan29", "strait"), ("scan2", "isles"), ("scan1", "abyss"), ("scan11", "vortex")]
RANDOM_SEED = 20261218

START_JS = """() => {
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
  return true;
}"""

SETUP_JS = """(opts) => {
  const g = __game, p = g.players[0], s = p.ship;
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.levelup) { if (g.levelup._hardClose) g.levelup._hardClose(); else if (g.levelup.active) g.levelup.close(); }
  p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
  if (g.hud) {
    g.hud.intro = null; g.hud.hideBanner = false; g.hud.banner = null;
    g.hud.score = 7; g.hud.time = 42; g.hud.feed = []; g.hud.evo = null; g.hud.bossIntro = null;
  }
  p.items = ['recon', 'repair'];
  p.buffs.recon = 8; p.buffs.sonar = 10;
  for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
  Object.assign(p.weapons, { broadside: 3, sail: 1, lightning: 2, compass: 1, lantern: 2, net: 1, frost: 2, tide: 1, charge: 2, ram: 1 });
  if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
  for (const k of ['lightning','lantern','frost','charge']) if (p[k] && p[k].setLevel) p[k].setLevel(2);
  p.ship.invincible = 999;
  const m = g.mapGen.map, c = m.center;
  s.x = c.x; s.y = c.y; s.vx = 0; s.vy = 0;
  const z = opts.zoom || 1;
  if (g.camera) {
    g.camera.zoom = z; g.camera.punchK = 0; g.camera.x = 0; g.camera.y = 0;
    g.camera.viewW = g.viewW / z; g.camera.viewH = g.viewH / z;
    g.camera.x = s.x - g.camera.viewW / 2; g.camera.y = s.y - g.camera.viewH / 2;
  }
  g.director.time = opts.time || 12;
  if (g.xpOrbs) {
    g.xpOrbs.length = 0;
    const vals = [1, 1, 1, 2, 5];
    for (let i = 0; i < vals.length; i++) {
      const a = -0.8 + i * 0.9;
      g.xpOrbs.push({ x: s.x + Math.cos(a) * (78 + i * 9), y: s.y + Math.sin(a) * (62 + i * 5), value: vals[i], t: 12, phase: i * 1.2 });
    }
  }
  if (g.itemNodes && g.itemNodes.length) {
    g.itemNodes[0].x = s.x - 96; g.itemNodes[0].y = s.y + 58; g.itemNodes[0].taken = false; g.itemNodes[0].fog = false;
    if (g.itemNodes[1]) { g.itemNodes[1].x = s.x + 102; g.itemNodes[1].y = s.y - 62; g.itemNodes[1].taken = false; g.itemNodes[1].fog = false; }
  }
  if (p.cannon) {
    p.cannon.bullets.length = 0;
    p.cannon.bullets.push({ x: s.x + 64, y: s.y, vx: 500, vy: 0, life: 0.4, damage: 12 });
    p.cannon.bullets.push({ x: s.x - 62, y: s.y + 12, vx: -500, vy: 60, life: 0.4, damage: 12 });
    p.cannon.bullets.push({ x: s.x + 30, y: s.y - 62, vx: 180, vy: -420, life: 0.4, damage: 12 });
  }
  if (g.fishSchool) {
    g.fishSchool.projectiles.length = 0;
    g.fishSchool.projectiles.push({ type: 'water', x: s.x + 110, y: s.y - 40, vx: -220, vy: 40, r: 8, life: 3, dmg: 8 });
    g.fishSchool.projectiles.push({ type: 'water', x: s.x - 105, y: s.y + 46, vx: 220, vy: -30, r: 8, life: 3, dmg: 8 });
    g.fishSchool.projectiles.push({ type: 'ink', x: s.x + 48, y: s.y + 118, vx: -30, vy: -160, r: 9, life: 3, dmg: 10 });
    const f = g.fishSchool.fishes.find(q => !q.dead);
    if (f) { f.kind = 'puffer'; f.x = s.x + 128; f.y = s.y + 96; f.puff = 0.78; f.radius = 22; f.wobble = 1.2; }
  }
  if (opts.boss) {
    const b = g.boss;
    if (b && b.spawn) {
      b.spawn({ x: s.x + 40, y: s.y - 210 });
      b.state = 'telegraph'; b.timer = 0.9; b.telegraphDur = 1.6; b.attack = 'sector';
      b.moveLabelT = 0.9; b.aim = 0.2; b.spawnT = 1;
    }
    if (opts.evo && g.hud) {
      g.hud.onEvent({ type: 'evolve', x: s.x, y: s.y, kind: 'broadside', playerId: 0 });
      if (g.hud.evo) g.hud.evo.t = 0.4;
    }
  }
  g.settings.data.quality = opts.low ? 'low' : 'high';
  g.settings.data.colorblind = !!opts.low;
  g.settings.save();
  if (g.hud && g.hud.update) g.hud.update(0.01, 0.01);
  g.render();
  return { w: g.viewW, h: g.viewH, tier: g.renderTier, post: g.postfx && g.postfx.tier };
}"""

LAYOUT_JS = """() => {
  const g = __game, p = g.players[0], s = p.ship;
  const sa = g.safe || { left: 0, top: 0, right: 0, bottom: 0 };
  const sw = Math.max(160, g.viewW - (sa.left || 0) - (sa.right || 0));
  const sh = Math.max(160, g.viewH - (sa.top || 0) - (sa.bottom || 0));
  let paperTags = 0, plates = 0, fillRects = 0;
  const origPaper = g.hud._paperTag, origPlate = g.hud._plate;
  const hctx = g.ctx;
  const origFillRect = hctx.fillRect;
  g.hud._paperTag = function(...a) { paperTags++; return origPaper.apply(this, a); };
  g.hud._plate = function(...a) { plates++; return origPlate.apply(this, a); };
  g.render();
  const LL = g.hud._lastLayout;
  if (!LL) return { error: 'no _lastLayout' };
  const L = LL.L, rc = LL.rc;
  const rects = {
    left: { x: L.bx - 6, y: L.by - 6, w: L.leftW + 6, h: L.leftBottom - L.by + 12 },
    info: { x: rc.panelX, y: rc.panelY, w: rc.panelW, h: rc.panelH },
    minimap: { x: sw - 14 - rc.mmW, y: rc.mmTop, w: rc.mmW, h: rc.mmH },
  };
  // Boss 区
  if (!(g.boss && g.boss.active)) g.boss.spawn({ x: s.x + 40, y: s.y - 210 });
  g.boss.state = 'telegraph'; g.boss.timer = 0.9; g.boss.telegraphDur = 1.6; g.boss.attack = 'sector';
  g.boss.moveLabelT = 0.9; g.boss.aim = 0.2; g.boss.spawnT = 1;
  g.render();
  const br = g.hud._bossBarRect(sw, sh);
  rects.boss = { x: br.x, y: br.y, w: br.w, h: br.h };
  // 动作键热区（安全区坐标）
  g._updateActionZones();
  const zones = (g.input.zones || []).map(z => ({ name: z.kind, x: z.x - (sa.left || 0), y: z.y - (sa.top || 0), r: z.r }));
  const slots = g.itemSlots(sw).map((s0, i) => ({ name: 'item' + i, x: s0.x, y: s0.y, w: s0.w, h: s0.h }));
  const boundsFail = [];
  for (const [k, r] of Object.entries(rects)) {
    if (!(r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= sw + 0.5 && r.y + r.h <= sh + 0.5)) boundsFail.push(k);
  }
  for (const z of zones) if (!(z.x - z.r >= 0 && z.y - z.r >= 0 && z.x + z.r <= sw && z.y + z.r <= sh)) boundsFail.push('zone:' + z.name);
  for (const it of slots) if (!(it.x >= 0 && it.y >= 0 && it.x + it.w <= sw && it.y + it.h <= sh)) boundsFail.push(it.name);
  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const overlaps = [];
  for (const [a, b] of [['left', 'info'], ['left', 'minimap'], ['info', 'minimap'], ['left', 'boss'], ['info', 'boss'], ['minimap', 'boss']]) {
    if (hit(rects[a], rects[b])) overlaps.push(a + 'x' + b);
  }
  const circHit = (c, r) => {
    const nx = Math.max(r.x, Math.min(c.x, r.x + r.w));
    const ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
    return Math.hypot(c.x - nx, c.y - ny) < c.r;
  };
  for (const z of zones) for (const k of ['left', 'info', 'minimap', 'boss']) if (circHit(z, rects[k])) overlaps.push('zone:' + z.name + 'x' + k);
  const touchOk = zones.length > 0 && zones.every(z => z.r * 2 >= 44);
  // 进化标题 / 横幅区与 HUD 的关系
  g.hud.onEvent({ type: 'evolve', x: s.x, y: s.y, kind: 'broadside', playerId: 0 });
  if (g.hud.evo) g.hud.evo.t = 0.4;
  const ev = g.hud.evolveBannerRect(sw, sh, { evacuating: false, finished: false, boss: {} });
  // 精确左侧 HUD 内容矩形（顶部船徽/血条/标签 + 下方构筑），避免用粗包络误判
  let statusUsedW = 0;
  for (const it of (L.sl.items || [])) statusUsedW = Math.max(statusUsedW, it.x + it.w);
  const headRight = Math.max(L.barX + L.bw, L.bx + statusUsedW) + 4;
  const headBottom = (L.statusH > 0 ? L.statusY + L.statusH : L.labelY + 22) + 4;
  const precise = {
    head: { x: L.bx - 6, y: L.by - 6, w: headRight - (L.bx - 6), h: headBottom - (L.by - 6) },
    build: { x: L.bx - 6, y: L.cy0 - 4, w: L.maxW + 8, h: Math.max(0, L.leftBottom - L.cy0) + 8 },
    info: rects.info, minimap: rects.minimap, boss: rects.boss,
  };
  const ban = { x: sw / 2 - 90, y: g.hud._topBannerY(sw), w: 180, h: 24 };
  const evOverlap = [];
  for (const [k, r] of Object.entries(precise)) if (hit(ev, r)) evOverlap.push('evo x ' + k);
  for (const z of zones) if (circHit(z, ev)) evOverlap.push('evo x zone:' + z.name);
  const evBounds = ev.x >= 0 && ev.y >= 0 && ev.x + ev.w <= sw && ev.y + ev.h <= sh;
  // BOSS 预警存在且本体不在 HUD 矩形下
  const warn = g._bossWarningObstacles(g.camera) || [];
  const zoom0 = (g.camera.zoom || 1) * (1 + (g.camera.punchK || 0));
  const bossScr = { x: (g.boss.x - g.camera.x) * zoom0, y: (g.boss.y - g.camera.y) * zoom0 };
  const bossCovered = Object.entries(rects).some(([k, r]) => bossScr.x >= r.x && bossScr.x <= r.x + r.w && bossScr.y >= r.y && bossScr.y <= r.y + r.h);
  // 镜头缩放/震屏时 HUD 渲染变换与布局不变
  const orig = g.hud.renderScreen; const trans = [];
  g.hud.renderScreen = function(ctx, w0, h0, s1, m1, sh1, e1) {
    const m = ctx.getTransform();
    trans.push({ a: m.a, b: m.b, c: m.c, d: m.d, e: m.e, f: m.f, w: w0, h: h0 });
    return orig.call(this, ctx, w0, h0, s1, m1, sh1, e1);
  };
  const c0 = { x: g.camera.x, y: g.camera.y, zoom: g.camera.zoom, viewW: g.camera.viewW, viewH: g.camera.viewH, punchK: g.camera.punchK, shake: g.camera.shake };
  g.camera.zoom = 1; g.camera.viewW = g.viewW; g.camera.viewH = g.viewH; g.camera.punchK = 0; g.camera.shake = 0;
  g.render();
  const layoutA = g.hud._leftLayout(sw, sh, g.hudExtra(p), s, p);
  g.camera.zoom = 1.35; g.camera.viewW = g.viewW / 1.35; g.camera.viewH = g.viewH / 1.35; g.camera.punchK = 0.04; g.camera.shake = 8;
  g.render();
  const layoutB = g.hud._leftLayout(sw, sh, g.hudExtra(p), s, p);
  g.hud.renderScreen = orig;
  Object.assign(g.camera, c0);
  const transOk = trans.length >= 2 && trans.every(t => Math.abs(t.a - trans[0].a) < 1e-6 && Math.abs(t.d - trans[0].d) < 1e-6
    && Math.abs(t.b) < 1e-6 && Math.abs(t.c) < 1e-6 && t.w === trans[0].w && t.h === trans[0].h);
  const layoutStable = ['bx', 'by', 'bw', 'bh', 'labelY', 'leftBottom', 'cy0'].every(k => layoutA[k] === layoutB[k]);
  g.hud._paperTag = origPaper; g.hud._plate = origPlate;
  return {
    sw, sh, rects, overlaps, boundsFail, touchOk, zones, safe: sa,
    ev, evBounds, evOverlap, ban, bossCovered, warnCount: warn.length,
    transOk, layoutStable, transform: trans[0] || null, dpr: g.dpr,
    paperTags, plates,
  };
}"""

LOW_CB_JS = """() => {
  const g = __game, p = g.players[0], s = p.ship;
  g.render();
  const cv = g.canvas, dpr = g.dpr;
  const ctx = cv.getContext('2d');
  const cam = g.camera, zoom = (cam.zoom || 1) * (1 + (cam.punchK || 0));
  const toS = (wx, wy) => [Math.round((wx - cam.x) * zoom), Math.round((wy - cam.y) * zoom)];
  const scan = (cx, cy, rx, ry, fn) => {
    const x = Math.max(0, Math.round((cx - rx) * dpr)), y = Math.max(0, Math.round((cy - ry) * dpr));
    const w = Math.max(1, Math.round(rx * 2 * dpr)), h = Math.max(1, Math.round(ry * 2 * dpr));
    const d = ctx.getImageData(x, y, w, h).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (fn(d[i], d[i + 1], d[i + 2], d[i + 3])) n++;
    return n;
  };
  // 船体中心（镜头跟随船）
  const [sx, sy] = toS(s.x, s.y);
  const [px, py] = toS(s.x + 128, s.y + 96);   // 河豚危险圈
  const [ix, iy] = toS(s.x - 96, s.y + 58);    // 道具纸牌
  const [xx, xy] = toS(s.x + Math.cos(-0.8) * 78, s.y + Math.sin(-0.8) * 62); // 经验星
  const dangerPixels = scan(px, py, 62, 62, (r, gg, b) => r > gg + 24 && r > b + 4 && r > 70);
  const pickupPixels = scan(ix, iy, 24, 24, (r, gg, b) => r > 150 && gg > 132 && b > 92 && r >= gg - 8);
  const xpPixels = scan(xx, xy, 22, 22, (r, gg, b) => (gg > r + 10 && gg > 92 && b > 76) || (r > 160 && gg > 145 && b > 115));
  const shipPixels = scan(sx, sy, 42, 52, (r, gg, b) => r > 92 && gg > 64);
  const pal = g.settings.palette();
  return {
    tier: g.renderTier, postfx: g.postfx ? g.postfx.tier : -1, fx: g._fxTier,
    colorblind: !!g.settings.colorblind, danger: pal.danger, safe: pal.safe,
    dangerPixels, pickupPixels, xpPixels, shipPixels,
    filters: { canvasFilter: getComputedStyle(cv).filter || 'none' },
  };
}"""


def start_server(root: pathlib.Path):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                            cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f'http://127.0.0.1:{port}/preview.html'
    for _ in range(200):
        if proc.poll() is not None:
            raise RuntimeError(f'server exit {proc.returncode}')
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200:
                    return proc, url
        except Exception:
            time.sleep(0.05)
    proc.terminate(); raise RuntimeError('server timeout')


def launch(pw):
    for cand in ('/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True,
                                      args=['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--expose-gc'])
    return pw.chromium.launch(headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])


def static_scan(root: pathlib.Path):
    files = ['js/hud.js', 'js/game.js', 'js/actions.js', 'js/cannon.js', 'js/fish.js', 'js/boss.js',
             'js/biomeBoss.js', 'js/runEvents.js', 'js/input.js', 'js/levelup.js', 'js/design/worldkit.js']
    src = {f: (root / f).read_text(encoding='utf-8') for f in files}
    out = {
        'sansSerifLeft': {f: len(re.findall(r'sans-serif|Microsoft YaHei|PingFang', s)) for f, s in src.items()},
        'worldkitImports': {f: ('worldkit.js' in src[f]) for f in files if f in (
            'js/game.js', 'js/cannon.js', 'js/fish.js', 'js/biomeBoss.js', 'js/runEvents.js')},
        'bossUsesP19DangerPath': 'dangerPath(' in src['js/boss.js'],
        'hasBlackPanelVars': {f: len(re.findall(r'rgba\((?:11,32,28|8,26,24|4,16,15)', s)) for f, s in src.items()},
        'hasPauseTag': '暂 停' in src['js/levelup.js'],
        'hasShipBadge': '_renderShipBadge' in src['js/hud.js'],
        'hasPaperTag': '_paperTag' in src['js/hud.js'],
        'hasStickHint': '_renderStickHint' in src['js/hud.js'],
    }
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo', default='.')
    ap.add_argument('--out', default='')
    a = ap.parse_args()
    root = pathlib.Path(a.repo).resolve()
    outdir = pathlib.Path(a.out).resolve() if a.out else root / 'docs/handoff/P20-05'
    evdir = outdir / 'evidence'; evdir.mkdir(parents=True, exist_ok=True)
    shots = outdir / 'screenshots'; (shots / 'random10').mkdir(parents=True, exist_ok=True)
    out = {'views': [], 'failures': [], 'static': static_scan(root), 'random10': {}}
    failures = out['failures']

    def fail(msg):
        failures.append(msg)

    proc, url = start_server(root)
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            # ── 三视口：布局 / 缩放 / Boss+进化 / 低画质色弱 ──
            for (w, h) in VIEWS:
                tag = f'{w}x{h}'
                ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
                page = ctx.new_page(); page.set_default_timeout(120000)
                errs = []
                page.on('pageerror', lambda e: errs.append(str(e)))
                page.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'WebSocket' not in m.text else None)
                page.goto(f'{url}?seed=scan0&tlm=off', wait_until='load')
                page.wait_for_function('window.__game && window.__game._worldReady', timeout=90000)
                page.evaluate(START_JS)
                page.evaluate(SETUP_JS, {'boss': False, 'evo': False, 'low': False, 'time': 12})
                page.wait_for_timeout(100)
                page.screenshot(path=str(shots / f'after_hud_{tag}.png'))
                lay = page.evaluate(LAYOUT_JS)
                rec = {'view': tag, 'layout': lay, 'checks': []}

                def ck(name, cond, detail=''):
                    rec['checks'].append({'name': name, 'pass': bool(cond), 'detail': str(detail)[:400]})
                    if not cond:
                        fail(f'[{tag}] {name}: {detail}')

                ck('HUD 无越界', len(lay['boundsFail']) == 0, lay['boundsFail'])
                ck('HUD 模块互不遮挡', len(lay['overlaps']) == 0, lay['overlaps'])
                ck('动作键触控 ≥44px', lay['touchOk'] is True, lay['zones'])
                ck('进化标题在安全区内且不压 HUD/Boss 条', lay['evBounds'] and len(lay['evOverlap']) == 0, {'ev': lay['ev'], 'over': lay['evOverlap']})
                ck('Boss 预警存在且 Boss 本体不被 HUD 覆盖', lay['warnCount'] > 0 and not lay['bossCovered'], {'warn': lay['warnCount'], 'covered': lay['bossCovered']})
                ck('镜头缩放/震屏时 HUD 变换与布局不变', lay['transOk'] and lay['layoutStable'], {'transOk': lay['transOk'], 'layoutStable': lay['layoutStable'], 'tr': lay['transform']})
                ck('新 HUD 纸签/铜牌组件在用', lay['paperTags'] >= 3 and lay['plates'] >= 2, {'paperTags': lay['paperTags'], 'plates': lay['plates']})

                # Boss + 进化 截图
                page.evaluate(START_JS)
                page.evaluate(SETUP_JS, {'boss': True, 'evo': True, 'low': False, 'time': 170})
                page.wait_for_timeout(100)
                page.screenshot(path=str(shots / f'after_boss_evo_{tag}.png'))
                # 低画质 + 色弱
                page.evaluate(START_JS)
                page.evaluate(SETUP_JS, {'boss': True, 'evo': False, 'low': True, 'time': 170})
                page.wait_for_timeout(100)
                page.screenshot(path=str(shots / f'after_low_cb_{tag}.png'))
                cb = page.evaluate(LOW_CB_JS)
                rec['lowCb'] = cb
                ck('低画质档生效且无全屏后处理/滤镜', cb['tier'] == 'low' and cb['postfx'] == 0 and cb['filters']['canvasFilter'] == 'none', cb)
                ck('低画质+色弱：危险预警仍可见', cb['dangerPixels'] > 120, cb['dangerPixels'])
                ck('低画质+色弱：可拾取物仍可见', cb['pickupPixels'] > 120 and cb['xpPixels'] > 8, {'pickup': cb['pickupPixels'], 'xp': cb['xpPixels']})
                ck('低画质+色弱：玩家船体可读', cb['shipPixels'] > 120, cb['shipPixels'])
                ck('色弱 palette 危险/安全可分', cb['danger'] != cb['safe'], {'danger': cb['danger'], 'safe': cb['safe']})
                ck('无 console/page 错误', len(errs) == 0, errs[:3])
                out['views'].append(rec)
                ctx.close()

            # ── 安全区（竖屏刘海/底部指示条）──
            ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1)
            page = ctx.new_page(); page.set_default_timeout(120000)
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            page.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'WebSocket' not in m.text else None)
            page.goto(f'{url}?seed=scan0&tlm=off&safe=44,0,34,0', wait_until='load')
            page.wait_for_function('window.__game && window.__game._worldReady', timeout=90000)
            page.evaluate(START_JS)
            page.evaluate(SETUP_JS, {'boss': False, 'evo': False, 'low': False, 'time': 12})
            sl = page.evaluate(LAYOUT_JS)
            page.wait_for_timeout(100)
            page.screenshot(path=str(shots / 'after_hud_390x844_safe.png'))
            tr = sl.get('transform') or {}
            dpr = sl.get('dpr') or 1
            safe_ok = (sl['sw'] == 390 and sl['sh'] == 766 and not sl['boundsFail'] and not sl['overlaps']
                       and not sl['evOverlap'] and abs(tr.get('e', 0) - 0) < 1e-3 and abs(tr.get('f', 0) - 44 * dpr) < 1e-3)
            if not safe_ok:
                fail(f"[safe] 安全区 HUD: {sl}")
            out['safeArea'] = {'ok': safe_ok, 'sw': sl['sw'], 'sh': sl['sh'], 'boundsFail': sl['boundsFail'],
                               'overlaps': sl['overlaps'], 'evOverlap': sl['evOverlap'], 'transform': tr}
            ctx.close()

            # ── 随机 10 张战斗帧可读性抽检 ──
            rng = random.Random(RANDOM_SEED)
            slots = []
            for seed, mapname in FRAME_SEEDS:
                slots.append((seed, mapname, rng.choice([26, 48, 74, 108, 136, 162])))
                slots.append((seed, mapname, rng.choice([88, 120, 152, 176])))
            rng.shuffle(slots)
            picks = slots[:10]
            frames = []
            from PIL import Image, ImageDraw
            for idx, (seed, mapname, t_target) in enumerate(picks):
                ctx = browser.new_context(viewport={'width': 960, 'height': 540}, device_scale_factor=1)
                page = ctx.new_page(); page.set_default_timeout(120000)
                errs = []
                page.on('pageerror', lambda e: errs.append(str(e)))
                page.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'WebSocket' not in m.text else None)
                page.goto(f'{url}?seed={seed}&tlm=off', wait_until='load')
                page.wait_for_function('window.__game && window.__game._worldReady', timeout=90000)
                page.evaluate(START_JS)
                fr = page.evaluate("""(t) => {
                  const g = __game, p = g.players[0], s = p.ship;
                  g.fade = 0; g.slowmo = 0; g.hitstop = 0; g._openingCard = true;
                  if (g.levelup) { if (g.levelup._hardClose) g.levelup._hardClose(); else if (g.levelup.active) g.levelup.close(); }
                  p.ship.invincible = 999;
                  g.director.time = Math.max(8, t - 5);
                  if (g.hud) { g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.banner = null; }
                  for (let i = 0; i < 150; i++) {
                    if (g.levelup && g.levelup.active) {
                      if (g.levelup._hardClose) g.levelup._hardClose(); else g.levelup.close();
                      for (const q of g.players) q.pendingLevels = 0;
                      g._pendingLevels = 0;
                    }
                    p.ship.invincible = 999;
                    g.update(1 / 30);
                  }
                  if (g.hud) { g.hud.intro = null; g.hud.banner = null; }
                  g.render();
                  const cam = g.camera, zoom = (cam.zoom || 1) * (1 + (cam.punchK || 0));
                  const toS = (wx, wy) => [(wx - cam.x) * zoom, (wy - cam.y) * zoom];
                  const [sx, sy] = toS(s.x, s.y);
                  const cv = g.canvas, dpr = g.dpr, ctx = cv.getContext('2d');
                  const scan = (cx, cy, rx, ry, fn) => {
                    const x = Math.max(0, Math.round((cx - rx) * dpr)), y = Math.max(0, Math.round((cy - ry) * dpr));
                    const w = Math.max(1, Math.round(rx * 2 * dpr)), h = Math.max(1, Math.round(ry * 2 * dpr));
                    if (x >= cv.width || y >= cv.height) return 0;
                    const d = ctx.getImageData(x, y, Math.min(w, cv.width - x), Math.min(h, cv.height - y)).data;
                    let n = 0;
                    for (let i = 0; i < d.length; i += 4) if (fn(d[i], d[i + 1], d[i + 2], d[i + 3])) n++;
                    return n;
                  };
                  // 玩家：中心 60×76 的亮/暖像素与对比
                  const shipPixels = scan(sx, sy, 46, 58, (r, gg, b) => r > 92 && gg > 64);
                  let shipSum = 0, shipN = 0;
                  const bx = Math.max(0, Math.round((sx - 46) * dpr)), by = Math.max(0, Math.round((sy - 58) * dpr));
                  const bw = Math.round(92 * dpr), bh = Math.round(116 * dpr);
                  if (bx < cv.width && by < cv.height) {
                    const d = ctx.getImageData(bx, by, Math.min(bw, cv.width - bx), Math.min(bh, cv.height - by)).data;
                    let s1 = 0, s2 = 0, n = 0;
                    for (let i = 0; i < d.length; i += 4) { const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; s1 += l; s2 += l * l; n++; }
                    shipSum = (s1 / n); shipN = Math.sqrt(Math.max(0, s2 / n - (s1 / n) * (s1 / n)));
                  }
                  // 最近敌鱼（下一步危险）
                  let enemyNear = 1e9, enemyVis = 0;
                  for (const f of (g.fishSchool ? g.fishSchool.fishes : [])) {
                    if (f.dead) continue;
                    const [fx, fy] = toS(f.x, f.y);
                    if (fx < -20 || fx > g.viewW + 20 || fy < -20 || fy > g.viewH + 20) continue;
                    enemyVis++;
                    enemyNear = Math.min(enemyNear, Math.hypot(f.x - s.x, f.y - s.y));
                  }
                  // 最近可捡物（经验星 / 道具牌）
                  let pick = null;
                  for (const o of (g.xpOrbs || [])) {
                    const [ox, oy] = toS(o.x, o.y);
                    if (ox < 10 || ox > g.viewW - 10 || oy < 10 || oy > g.viewH - 10) continue;
                    const d = Math.hypot(o.x - s.x, o.y - s.y);
                    if (!pick || d < pick.d) pick = { kind: 'xp', x: ox, y: oy, d };
                  }
                  for (const n of (g.itemNodes || [])) {
                    if (n.taken) continue;
                    const [nx, ny] = toS(n.x, n.y);
                    if (nx < 14 || nx > g.viewW - 14 || ny < 14 || ny > g.viewH - 14) continue;
                    const d = Math.hypot(n.x - s.x, n.y - s.y);
                    if (!pick || d < pick.d) pick = { kind: 'item', x: nx, y: ny, d };
                  }
                  const pickPixels = pick ? scan(pick.x, pick.y, pick.kind === 'item' ? 26 : 22, pick.kind === 'item' ? 26 : 22,
                    (r, gg, b) => (r > 145 && gg > 128 && b > 90 && r >= gg - 12)
                      || (gg > r + 9 && gg > 95 && b > 78)
                      || (r > 155 && gg > 140 && b > 112)) : 0;
                  // 全帧危险/预警像素（红虚线/斜纹/河豚引信/敌方弹）
                  const redPixels = scan(g.viewW / 2, g.viewH / 2, g.viewW / 2, g.viewH / 2, (r, gg, b) => r > gg + 24 && r > b + 4 && r > 70);
                  // 玩家子弹可读：中心外圈亮尖梭像素（纸白/黄铜）
                  const bulletPixels = scan(sx, sy, 170, 120, (r, gg, b) => r > 185 && gg > 160 && b > 105);
                  return {
                    t: +(g.director.time).toFixed(1), map: g.mapGen.map.styleId,
                    shipPixels: +shipPixels, shipLum: +shipSum.toFixed(1), shipStd: +shipN.toFixed(1),
                    enemyVis, enemyNear: enemyNear > 1e8 ? null : +enemyNear.toFixed(0),
                    pick: pick ? { kind: pick.kind, d: +pick.d.toFixed(0) } : null, pickPixels,
                    redPixels, bulletPixels,
                    fish: g.fishSchool ? g.fishSchool.fishes.filter(f => !f.dead).length : 0,
                    orbs: g.xpOrbs ? g.xpOrbs.length : 0,
                    err: (document.getElementById('__err') || {}).textContent || '',
                  };
                }""", t_target)
                shot = shots / 'random10' / f'rand_{idx + 1:02d}_{seed}_{t_target}s.png'
                page.screenshot(path=str(shot))
                fr.update({'idx': idx + 1, 'seed': seed, 'map': mapname, 'target': t_target,
                           'file': str(shot.relative_to(outdir)), 'errs': errs[:2]})
                frames.append(fr)
                ctx.close()
            # 联系表
            ims = []
            for fr in frames:
                im = Image.open(outdir / fr['file']).convert('RGB')
                im = im.resize((480, 270))
                ims.append(im)
            sheet = Image.new('RGB', (480 * 2, 270 * 5), (6, 22, 27))
            dr = ImageDraw.Draw(sheet)
            for i, (im, fr) in enumerate(zip(ims, frames)):
                x = (i % 2) * 480; y = (i // 2) * 270
                sheet.paste(im, (x, y))
                dr.rectangle([x, y, x + 480, y + 20], fill=(6, 22, 27))
                dr.text((x + 6, y + 4), f"#{fr['idx']} {fr['seed']} {fr['map']} t={fr['t']}s  enemy={fr['enemyVis']} pick={fr['pick']['kind'] if fr['pick'] else 'none'} shipStd={fr['shipStd']}")
            sheet.save(shots / 'random10' / 'contact_sheet.png')
            out['random10'] = {'seed': RANDOM_SEED, 'frames': frames, 'contact': str((shots / 'random10' / 'contact_sheet.png').relative_to(outdir))}
            for fr in frames:
                ok = fr['shipPixels'] > 120 and fr['shipStd'] > 12 and fr['enemyVis'] > 0 and fr['err'] == ''
                if not ok:
                    fail(f"random frame #{fr['idx']} unreadable: {fr}")
                if fr['pick'] is not None and fr['pickPixels'] < 25:
                    fail(f"random frame #{fr['idx']} pickup weak: {fr['pickPixels']} ({fr['pick']})")
            browser.close()
    finally:
        try: proc.terminate()
        except Exception: pass

    # 静态项
    st = out['static']
    if any(v for v in st['sansSerifLeft'].values()):
        fail(f"old font still in touched files: {st['sansSerifLeft']}")
    if not all(st['worldkitImports'].values()):
        fail(f"worldkit not wired: {st['worldkitImports']}")
    if not st['bossUsesP19DangerPath']:
        fail('boss telegraph not using P19-08 dangerPath')
    if any(v for v in st['hasBlackPanelVars'].values()):
        fail(f"old green/black panel colors in touched files: {st['hasBlackPanelVars']}")
    out['ok'] = len(failures) == 0
    (evdir / 'p20-05-probe.json').write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
    total = sum(len(v['checks']) for v in out['views'])
    passed = total - len(failures)
    print(f'P20-05 probe: {passed}/{total + (0 if failures else 0)} checks; failures={len(failures)}; random frames={len(out["random10"].get("frames", []))}')
    for f in failures[:20]:
        print('FAIL', f)
    sys.exit(0 if out['ok'] else 1)


if __name__ == '__main__':
    main()
