#!/usr/bin/env python3
import json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]

def start_server():
    for _ in range(30):
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
        p = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                             cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base = f'http://127.0.0.1:{port}'
        for _ in range(100):
            try:
                with urllib.request.urlopen(base + '/preview.html', timeout=0.5) as r:
                    if r.status == 200: return p, base
            except Exception: pass
            time.sleep(0.05)
        p.terminate()
    raise RuntimeError('server fail')

def launch(pw):
    args = ['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']
    try: return pw.chromium.launch(channel='chrome', headless=True, args=args)
    except Exception: return pw.chromium.launch(headless=True, args=args)

def measure(page, w, h):
    page.set_viewport_size({'width': w, 'height': h})
    page.goto(f'{base}/preview.html?seed=scan0&tlm=off', wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
    page.add_style_tag(content='#hud,#__err{display:none!important}')
    page.evaluate('''async () => {
      const g = window.__game;
      g.running = false;
      try { await document.fonts.ready; } catch(e) {}
      try { g.images.ensureIcons && g.images.ensureIcons(); } catch(e) {}
      const t0 = performance.now();
      while (performance.now() - t0 < 3000) {
        const imgs = g.images && g.images._imgs ? Object.values(g.images._imgs) : [];
        if (!imgs.some((im) => im && !im.__ready)) break;
        await new Promise(r => setTimeout(r, 40));
      }
      g.sound.update = () => {}; g.sound.play = () => {};
      g.seed && (g.seed = 'scan0');
      g.menu._closeModals && g.menu._closeModals();
      const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
      g.menu.selectedMode = mi >= 0 ? mi : 0;
      const si = g.menu.ships.findIndex((s) => s.id === 'sail');
      g.menu.selectedShip = si >= 0 ? si : 0;
      g.startRun();
      if (g._pendingStart) { for (let i=0;i<600 && !g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
      g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
      const p = g.players[0];
      for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
      Object.assign(p.weapons, { broadside: 2, sail: 1, whirlpool: 1, lightning: 2, compass: 1 });
      p.level = 7;
      if (g.levelup && g.levelup.active) g.levelup.close();
      p.pendingLevels = 1; g._pendingLevels = 1; g.director.time = 50;
      const choices = [
        { kind: 'broadside', id: 'evolveBroadside', title: '进化 · 连环炮阵', desc: '每舷扇形 5 连发；炮弹引燃，油污遇火爆燃', level: '形态质变', evolve: true, icon: 'evo_broadside', rarity: 'evolve', evoName: '连环炮阵' },
        { kind: 'broadside', id: 'evolveBroadsideBranch', title: '分支进化 · 裂浪重炮', desc: '双舷重炮 5 发 · 伤害 ×1.15 · 穿透 4；重弹震湿点燃，射速较慢', level: '形态质变', evolve: true, branch: true, icon: 'evo_broadside_branch', rarity: 'evolve', evoName: '裂浪重炮' },
        { kind: 'whirlpool', id: 'whirlpool', title: '唤潮螺', desc: '放涡聚怪：1 涡 · 伤害 6 · 半径 90', level: 'Lv1 → Lv2', rarity: 'numeric' },
      ];
      g.levelup.open(choices, null, { free: true, ad: false, used: false }, p.weapons, null, { picks: 1, evolved: g._evolvedMap ? g._evolvedMap(p) : {}, kind: 'level', meta: g._levelupMeta ? g._levelupMeta(p) : null });
      g.levelup.gate = 0; g.levelup.time = 2;
      g.render();
    }''')
    res = page.evaluate('''async () => {
      const g = window.__game, lv = g.levelup;
      const logic = [];
      for (let i = 0; i < 400; i++) {
        const t = performance.now(); g.update(1/60); logic.push(performance.now() - t);
      }
      logic.sort((a,b)=>a-b);
      const q = (a,k) => a[Math.min(a.length-1, Math.floor(a.length*k))] || 0;
      const renderCost = [], rafDt = [];
      let last = performance.now();
      await new Promise((resolve) => {
        let n = 0;
        const tick = (ts) => {
          const now = performance.now();
          rafDt.push(now - last); last = now;
          const t = performance.now();
          lv.update(1/60); g.render();
          renderCost.push(performance.now() - t);
          if (++n < 120) requestAnimationFrame(tick); else resolve();
        };
        requestAnimationFrame(tick);
      });
      renderCost.sort((a,b)=>a-b); rafDt.sort((a,b)=>a-b);
      return {
        logicP50: +q(logic,0.5).toFixed(3), logicP95: +q(logic,0.95).toFixed(3), logicP99: +q(logic,0.99).toFixed(3),
        renderP50: +q(renderCost,0.5).toFixed(3), renderP95: +q(renderCost,0.95).toFixed(3), renderP99: +q(renderCost,0.99).toFixed(3),
        rafP50: +q(rafDt,0.5).toFixed(2), rafP95: +q(rafDt,0.95).toFixed(2), rafP99: +q(rafDt,0.99).toFixed(2),
        cards: lv.cards.map((c)=>({x:c.x,y:c.y,w:c.w,h:c.h})), mode: lv._mode, short: lv._short,
      };
    }''')
    return res

proc, base = start_server()
try:
    with sync_playwright() as pw:
        b = launch(pw)
        out = {}
        for w, h in [(1280,720),(960,540),(844,390)]:
            ctx = b.new_context(viewport={'width':w,'height':h}, device_scale_factor=1, has_touch=True)
            page = ctx.new_page(); page.set_default_timeout(120000)
            out[f'{w}x{h}'] = measure(page, w, h)
            ctx.close()
        b.close()
        print(json.dumps(out, ensure_ascii=False, indent=2))
finally:
    proc.terminate()
