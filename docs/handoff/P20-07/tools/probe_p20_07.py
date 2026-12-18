#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-07 探针：海图选择 / 船坞 / 图鉴 / 模式选择 三视口交互与可读性检查。"""
from __future__ import annotations
import json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / 'docs' / 'handoff' / 'P20-07' / 'evidence'
OUT.mkdir(parents=True, exist_ok=True)
VIEWS = [(1280, 720), (960, 540), (390, 844)]
PREP = r"""
async () => {
  const g = window.__game; g.running = false;
  try { await document.fonts.ready; } catch (e) {}
  try { g.images.ensureIcons && g.images.ensureIcons(); } catch (e) {}
  try { g.images.ensureExtra && g.images.ensureExtra(); } catch (e) {}
  try {
    if (g.images.ensureP20) {
      const atlas = await g.images.ensureP20();
      if (atlas) await atlas.preload();
    }
  } catch (e) {}
  const t0 = performance.now();
  while (performance.now() - t0 < 5000) {
    const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
    if (!imgs.some((im) => im && !im.__ready)) break;
    await new Promise((r) => setTimeout(r, 40));
  }
  g.sound.update = () => {}; g.sound.play = () => {};
  g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  g.menu.time = 4; if (g.menu.bg) g.menu.bg._artAt = 0; g.menu.pressed = null; g.menu._unlockToast = null;
  return true;
}
"""

def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                            cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f'http://127.0.0.1:{port}'
    for _ in range(120):
        try:
            with urllib.request.urlopen(f'{base}/preview.html', timeout=0.5) as r:
                if r.status == 200:
                    return proc, base
        except Exception:
            time.sleep(0.05)
    proc.kill(); raise RuntimeError('server failed')

def launch(pw):
    try:
        return pw.chromium.launch(channel='chrome', headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
    except Exception:
        return pw.chromium.launch(executable_path='/opt/google/chrome/chrome', headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])

def main():
    proc, base = start_server()
    out = {'views': [], 'failures': []}
    failures = out['failures']
    try:
        with sync_playwright() as pw:
            br = launch(pw)
            for (w, h) in VIEWS:
                tag = f'{w}x{h}'
                ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
                page = ctx.new_page(); page.set_default_timeout(60000)
                errs = []
                page.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'WebSocket' not in m.text else None)
                page.on('pageerror', lambda e: errs.append(str(e)))
                page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
                page.wait_for_function('window.__game && window.__game._worldReady', timeout=60000)
                page.evaluate(PREP)
                rec = page.evaluate("""async () => {
                  const g = __game, m = g.menu;
                  const out = { checks: {} };
                  const ck = (name, ok, detail) => { out.checks[name] = { pass: !!ok, detail: detail === undefined ? '' : detail }; };
                  const texts = (fn) => {
                    const arr = []; const orig = g.ctx.fillText;
                    g.ctx.fillText = function (t, x, y, maxW) { arr.push(String(t)); return orig.call(this, t, x, y, maxW); };
                    try { fn(); } finally { g.ctx.fillText = orig; }
                    return arr;
                  };
                  const inBounds = (rs, w, h) => rs.every((r) => r && r.x >= -1 && r.y >= -1 && r.x + r.w <= w + 2 && r.y + r.h <= h + 2);
                  const overlap = (a, b) => !!(a && b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y);

                  // ── 图集/字体 ──
                  const atlas = g.images.p20;
                  const atlasGroups = atlas && atlas.manifest ? Object.keys(atlas.manifest.atlases || {}) : [];
                  const shipFrames = atlas && atlas.manifest ? Object.keys(atlas.manifest.frames || {}).filter((k) => k.startsWith('ships/ship_')).length : 0;
                  const loaded = ['p20icons', 'ships', 'maps', 'anomalies', 'bosses'].filter((k) => !!atlas.image(k));
                  ck('图集分组齐全', ['ships', 'maps', 'anomalies', 'bosses', 'p20icons'].every((k) => atlasGroups.includes(k)), atlasGroups);
                  ck('P20-06 15 张船阶外观入图集', shipFrames === 15, shipFrames);
                  ck('分包图集已按需加载', loaded.length === 5, loaded);

                  // ── 海图选择 ──
                  g.scene = 'menu'; m._closeModals && m._closeModals();
                  g.enterWorld(); if (g.world.storyCard) g.world._closeStory(true);
                  const ws = g.world;
                  const baseTexts = texts(() => g.render());
                  ck('海图 5 张航路卡', ws.routeCards.length === 5, ws.routeCards.map((c) => c.id));
                  ck('航路卡触控高 ≥44', ws.routeCards.every((c) => c.h >= 44), ws.routeCards.map((c) => Math.round(c.h)));
                  ck('海图无横向溢出', inBounds([...ws.tabs, ws.backRect, ws.mapRect, ws.panelRect, ...ws.routeCards], ws.w, ws.h), { w: ws.w, h: ws.h });
                  ck('竖屏页签不压回港钮', !ws.portrait || !overlap(ws.tabs[1], ws.backRect), { tab: ws.tabs[1], back: ws.backRect });
                  ck('五图奇观名齐全', ['lagoon','strait','abyss','vortex','isles'].every((id) => !!(ws._spectacleOf(id) && ws._spectacleOf(id).name)), ['lagoon','strait','abyss','vortex','isles'].map((id) => ws._spectacleOf(id) && ws._spectacleOf(id).name));
                  ck('五图异象池展示', /逆潮/.test(ws._anomalyPoolText()) && /金潮/.test(ws._anomalyPoolText()), ws._anomalyPoolText());
                  ck('海图渲染含奇观/异象池/启航', baseTexts.some((t) => /奇观/.test(t)) && baseTexts.some((t) => /异象池/.test(t)) && baseTexts.some((t) => /启航/.test(t)), baseTexts.filter((t) => /奇观|异象池|启航/.test(t)).slice(0, 6));
                  ck('选中态朱砂印', baseTexts.includes('启'), 'seal 启');
                  ck('启航按钮 ≥44 与潮汐 3 档', ws.launchRect && ws.launchRect.h >= 44 && ws.tideRects.length === 3 && ws.tideRects.every((r) => r.h >= 36), { launch: ws.launchRect, tides: ws.tideRects.length });

                  // 未定位卡点击必须有反馈
                  const strait = ws.routeCards.find((c) => c.id === 'strait');
                  ws.onTap(strait.x + 8, strait.y + 8);
                  const lockTexts = texts(() => g.render());
                  ck('未解锁卡点击有选中与提示', ws.sel && ws.sel.id === 'strait' && !!ws.notice && !ws.launchRect, { sel: ws.sel, notice: ws.notice && ws.notice.text });
                  ck('未解锁显示条件与进度', /未解锁|追查线索/.test(ws.notice ? ws.notice.text : '') && /0\\//.test(ws.notice ? ws.notice.text : '') && lockTexts.some((t) => /解锁条件/.test(t)), { notice: ws.notice && ws.notice.text, texts: lockTexts.filter((t) => /解锁条件|追查线索|进度/.test(t)).slice(0, 5) });
                  const lagoon = ws.routeCards.find((c) => c.id === 'lagoon');
                  ws.onTap(lagoon.x + 8, lagoon.y + 8);
                  ck('已定位卡可重新选中并恢复启航', ws.sel && ws.sel.id === 'lagoon' && !!ws.launchRect, { sel: ws.sel, launch: !!ws.launchRect });

                  // 快速模式统一航路卡 + 随机启航
                  const qtab = ws.tabs.find((t) => t.id === 'quick');
                  ws.onTap(qtab.x + 5, qtab.y + 5);
                  const quickTexts = texts(() => g.render());
                  ck('快速模式同为 5 张航路卡', ws.mode === 'quick' && ws.routeCards.length === 5 && !!ws.randomRect, { mode: ws.mode, cards: ws.routeCards.length });
                  const isles = ws.routeCards.find((c) => c.id === 'isles');
                  ws.onTap(isles.x + 8, isles.y + 8);
                  ck('快速未测绘点击有反馈', ws.sel && ws.sel.id === 'isles' && !!ws.notice && !ws.launchRect, { sel: ws.sel, notice: ws.notice && ws.notice.text });
                  ck('快速模式渲染无旧文案', quickTexts.some((t) => /快速航行/.test(t)), '');

                  // ── 船坞 / 船型（5 船 × 3 阶）──
                  g.scene = 'menu'; m._closeModals && m._closeModals('showShipViewer'); m._openShipViewer();
                  const shipTexts = texts(() => g.render());
                  const roster = m._shipRoster();
                  const selBefore = m.selectedShip;
                  ck('船型 5 船名单', roster.length === 5, roster.map((s) => s.name));
                  ck('船阶卡 3 阶且 ≥44', m._shipStageRects.length === 3 && m._shipStageRects.every((r) => r.h >= 44), m._shipStageRects.map((r) => Math.round(r.h)));
                  ck('船型渲染含当前/下一阶/解锁进度', shipTexts.some((t) => /当前/.test(t)) && shipTexts.some((t) => /下一阶|第 3 阶|已到/.test(t)) && shipTexts.some((t) => /解锁/.test(t)), shipTexts.filter((t) => /当前|下一阶|解锁/.test(t)).slice(0, 6));
                  ck('船型页无越界', inBounds([m._shipPanel, ...(m._shipRosterRects || []), ...(m._shipStageRects || []), m._shipUse, m._shipClose], g.viewW, g.viewH), { w: g.viewW, h: g.viewH });
                  // 切换船只改预览外观，不偷换在用船
                  const lockedIdx = roster.findIndex((s) => !s.owned);
                  const target = lockedIdx >= 0 ? lockedIdx : 1;
                  const rr = m._shipRosterRects[target];
                  m._shipViewerTap(rr.x + rr.w / 2, rr.y + rr.h / 2);
                  const lockedShipTexts = texts(() => g.render());
                  ck('切换船只改预览（不改在用船）', m.shipFocus === target && m.selectedShip === selBefore, { focus: m.shipFocus, before: selBefore, after: m.selectedShip });
                  ck('未解锁船显示解锁条件与进度', lockedShipTexts.some((t) => /解锁/.test(t)) && lockedShipTexts.some((t) => /0\/1|0\/3|首通|追查|领取/.test(t)), lockedShipTexts.filter((t) => /解锁|首通|追查|领取/.test(t)).slice(0, 6));
                  // 点第 2 阶卡只改预览阶段
                  const sr = m._shipStageRects[1];
                  m._shipViewerTap(sr.x + sr.w / 2, sr.y + sr.h / 2);
                  ck('阶段卡预览切换', m.shipStageView === 2, m.shipStageView);
                  m.showShipViewer = false;
                  // 船坞面板
                  m._closeModals('showShipyard'); m.showShipyard = true;
                  const yardTexts = texts(() => g.render());
                  ck('船坞面板可渲染含当前阶', yardTexts.some((t) => /船坞/.test(t)) && yardTexts.some((t) => /熟练度|当前|船型/.test(t)), '');
                  ck('船坞无横向溢出', inBounds([m._yardPanel, ...(m._yardRows || [])], g.viewW, g.viewH), '');
                  m.showShipyard = false;

                  // ── 图鉴：旧册 10 + 新玩法 6 ──
                  m._closeModals('showCodex'); m.showCodex = true;
                  const cr = m._codexRects();
                  ck('图鉴 16 个页签', cr.tabs.length === 16, cr.tabs.length);
                  ck('图鉴页签触控高 ≥44', cr.tabs.every((t) => t.h >= 44), Math.min(...cr.tabs.map((t) => t.h)));
                  ck('图鉴页签/内容不越界', inBounds([...cr.tabs, cr.content, cr.close, cr.p], m.w, m.h), { w: m.w, h: m.h });
                  let allOk = true; const errList = [];
                  for (let i = 0; i < 16; i++) {
                    m.codexTab = i; m._achPage = 0;
                    try { g.render(); } catch (e) { allOk = false; errList.push(i + ':' + e.message); }
                  }
                  ck('图鉴 16 页签全部可渲染', allOk, errList);
                  // P19-11 退役徽标：旧档里确实解锁过的退役条目仍出现「已退役」
                  const arc = m.archive && m.archive.data;
                  const old = { anchor: arc.weapons.anchor, vortexAnchor: arc.weapons.vortexAnchor, sonar: arc.items.sonar, evo1: arc.evolutions['深渊诱灯'], evo2: arc.evolutions['深渊锚链'] };
                  arc.weapons.anchor = 1; arc.weapons.vortexAnchor = 1; arc.items.sonar = 1; arc.evolutions['深渊诱灯'] = 1; arc.evolutions['深渊锚链'] = 1;
                  let retiredHits = 0;
                  for (const tab of [0, 2, 3]) {
                    m.codexTab = tab;
                    const tx = texts(() => g.render());
                    if (tx.some((t) => /已退役/.test(t))) retiredHits++;
                  }
                  arc.weapons.anchor = old.anchor; arc.weapons.vortexAnchor = old.vortexAnchor; arc.items.sonar = old.sonar; arc.evolutions['深渊诱灯'] = old.evo1; arc.evolutions['深渊锚链'] = old.evo2;
                  ck('退役条目保留「已退役」徽标', retiredHits === 3, retiredHits);
                  // 稀有度边饰与 P20-04 一致（四档形状）
                  const rar = [m._codexRowRarity(0, { id: 'broadside' }), m._codexRowRarity(0, { id: 'frost' }), m._codexRowRarity(0, { id: 'trawl' }), m._codexRowRarity(3, { id: 'evo_broadside' })];
                  ck('图鉴稀有度四档映射', rar.join(',') === 'common,rare,epic,legendary', rar);
                  // 新玩法 6 类内容可读
                  m.codexTab = 11; const anoTexts = texts(() => g.render());
                  ck('新玩法·异象页含规则', anoTexts.some((t) => /逆潮/.test(t)) && anoTexts.some((t) => /单向水流/.test(t)), '');
                  m.codexTab = 12; const spTexts = texts(() => g.render());
                  ck('新玩法·奇观页含五海奇观', spTexts.some((t) => /万珊瑚开/.test(t)) && spTexts.some((t) => /渔火灯潮/.test(t)), '');
                  m.codexTab = 14; const modeCodexTexts = texts(() => g.render());
                  ck('新玩法·模式页含最佳/解锁条件', modeCodexTexts.some((t) => /最佳/.test(t)) && modeCodexTexts.some((t) => /解锁条件/.test(t)), '');
                  m.codexTab = 15; const shipCodexTexts = texts(() => g.render());
                  ck('新玩法·船型页含 5 船 3 阶', shipCodexTexts.some((t) => /当前 第 1 阶/.test(t)) && shipCodexTexts.some((t) => /下一阶/.test(t)), '');
                  m.showCodex = false;

                  // ── 模式选择：入口卡 + 模式面板 ──
                  g.scene = 'menu'; m._closeModals && m._closeModals(); m.selectedMode = -1;
                  const menuTexts = texts(() => g.render());
                  ck('主菜单入口卡 2 张含最佳与解锁条件', m._entryCards.length === 2 && menuTexts.some((t) => /最佳|今日最佳/.test(t)) && menuTexts.some((t) => /解锁条件/.test(t)) && menuTexts.some((t) => /海王试炼/.test(t)) && menuTexts.some((t) => /每日潮汐/.test(t)), menuTexts.filter((t) => /最佳|解锁条件|海王试炼|每日潮汐/.test(t)).slice(0, 8));
                  ck('入口卡触控 ≥44', m._entryCards.every((c) => c.h >= 44), m._entryCards.map((c) => c.h));
                  const bossCard = m._entryCards.find((c) => c.id === 'boss_rush');
                  const act1 = m._entryCardTap(bossCard.x + 12, bossCard.y + 12);
                  ck('入口卡 1 次点击直接进入模式', act1 === 'start' && (m.modes[m.selectedMode] || {}).id === 'boss_rush', { act1, selected: m.selectedMode });
                  m.selectedMode = -1;
                  m._closeModals('showModes'); m.showModes = true; m._layoutModes();
                  const modeTexts = texts(() => g.render());
                  ck('模式选择面板入口齐全', m._modeRows.length >= 7 && m._modeRows.every((r) => r.h >= 40), m._modeRows.length);
                  ck('模式选择面板含最佳/解锁条件', modeTexts.some((t) => /最佳/.test(t)) && modeTexts.some((t) => /解锁条件/.test(t)), modeTexts.filter((t) => /最佳|解锁条件/.test(t)).slice(0, 6));
                  ck('模式选择无横向溢出', inBounds([m._modePanel, ...m._modeRows], m.w, m.h), '');
                  const bossRow = m._modeItems.findIndex((it) => it.m && it.m.id === 'boss_rush');
                  const rowRect = m._modeRows[bossRow];
                  const act2 = m._modeTap(rowRect.x + 12, rowRect.y + 12);
                  ck('模式选择 ≤2 次点击进入（行点击直接启航）', act2 === 'start' && m.selectedMode === m._modeItems[bossRow].i, { act2, selected: m.selectedMode });
                  m.showModes = false;

                  // ── 色弱档可辨：形状/文字线索不丢，调色板差分 ──
                  g.settings.data.colorblind = true;
                  try { g.settings.save && g.settings.save(); } catch (e) {}
                  const pal = g.settings.palette();
                  m._closeModals && m._closeModals();
                  g.enterWorld(); if (g.world.storyCard) g.world._closeStory(true);
                  const lockedCard = g.world.routeCards.find((c) => c.id === 'strait');
                  g.world.onTap(lockedCard.x + 8, lockedCard.y + 8);
                  const cbTexts = texts(() => g.render());
                  ck('色弱档预警/安全色可分辨', pal.danger !== pal.safe, { danger: pal.danger, safe: pal.safe });
                  ck('色弱档选中/未解锁仍有文字+印章线索', cbTexts.some((t) => /未解锁/.test(t)) && cbTexts.some((t) => /解锁条件/.test(t)) && cbTexts.includes('启'), '');
                  g.scene = 'menu'; m._closeModals && m._closeModals(); g.render();
                  return out;
                }""")
                checks = rec['checks']
                for name, c in checks.items():
                    if not c['pass']:
                        failures.append(f'[{tag}] {name}: {c["detail"]}')
                rec['view'] = tag
                rec['checks_count'] = len(checks)
                rec['pass_count'] = sum(1 for c in checks.values() if c['pass'])
                rec['errs'] = errs[:5]
                if errs:
                    failures.append(f'[{tag}] console/page errors: {errs[:2]}')
                out['views'].append(rec)
                ctx.close()
            br.close()
    finally:
        try: proc.terminate()
        except Exception: pass
    total = sum(v['checks_count'] for v in out['views'])
    passed = sum(v['pass_count'] for v in out['views'])
    out['ok'] = len(failures) == 0
    out['total'] = total; out['passed'] = passed
    (OUT / 'p20-07-probe.json').write_text(json.dumps(out, ensure_ascii=False, indent=2))
    lines = [f"P20-07 probe: {passed}/{total} PASS; failures={len(failures)}"]
    for f in failures:
        lines.append('FAIL ' + f)
    (OUT / 'p20-07-probe.txt').write_text('\n'.join(lines) + '\n')
    print('\n'.join(lines))
    sys.exit(0 if out['ok'] else 1)

if __name__ == '__main__':
    main()
