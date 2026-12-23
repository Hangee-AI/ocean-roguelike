#!/usr/bin/env python3
"""P25 60 秒原始实机展示：主菜单 → 模式大卡滚动 → 舰装坞滚动/展开/装备 → 潮鸣号启航归墟 →
初见卡 → 新武器/新敌/词缀战斗与渊眼 Boss → 结算 → 远征营地。CDP 原始帧直编，无后期补画。"""
import base64, json, pathlib, shutil, subprocess, time
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
VID = ROOT / 'docs/P25/video'; VID.mkdir(parents=True, exist_ok=True)
OUT = ROOT / 'docs/P25/evidence/record.json'
BASE = 'http://127.0.0.1:8125'
HAR = (ROOT / 'tools/p24/evidence_harness.html').read_text()
HAR = HAR[HAR.index('const PREF = {'):HAR.index('let game = null;')]
PICK_JS = r"""() => {
  window.__p25Pick = (g, focus = [], preferEvo = true) => {
    const lv = g.levelup; if (!lv || !lv.active) return false;
    const cs = lv.choices || [];
    const legal = (i) => { const c = cs[i]; if (!c || c.picked || (lv.pickedSet && lv.pickedSet.has(i))) return false; if (g._choiceLegal && !g._choiceLegal(g.players[0], c)) return false; return true; };
    if (lv.canSelect && lv.canSelect.length === 0 && lv.picksLeft > 0) { try { lv._hardClose(); return true; } catch (e) {} }
    if (preferEvo) for (let i = 0; i < cs.length; i++) if (legal(i) && cs[i].evolve && (!lv.canSelect || lv.canSelect(i)) && g._pickChoice(i)) return true;
    for (const id of focus) for (let i = 0; i < cs.length; i++) { const c = cs[i]; if (legal(i) && (c.kind === id || c.id === id) && (!lv.canSelect || lv.canSelect(i)) && g._pickChoice(i)) return true; }
    for (let i = 0; i < cs.length; i++) if (legal(i) && cs[i].p25 && (!lv.canSelect || lv.canSelect(i)) && g._pickChoice(i)) return true;
    return !!window.__u2bot.pickChoice(g, 'gunner');
  };
  return true;
}"""

class Screencast:
    def __init__(self, page, tag='p25_60s'):
        self.dir = VID / ('_frames_' + tag); shutil.rmtree(self.dir, ignore_errors=True); self.dir.mkdir(parents=True)
        self.frames = []; self.cdp = page.context.new_cdp_session(page)
        self.cdp.on('Page.screencastFrame', self._on)
        self.cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 80, 'maxWidth': 960, 'maxHeight': 540, 'everyNthFrame': 1})
    def _on(self, params):
        try:
            idx = len(self.frames); fp = self.dir / f'f_{idx:05d}.jpg'; fp.write_bytes(base64.b64decode(params['data']))
            self.frames.append((fp, float(params.get('metadata', {}).get('timestamp') or time.time())))
            self.cdp.send('Page.screencastFrameAck', {'sessionId': params['sessionId']})
        except Exception: pass
    def stop(self, out_path, fps=20):
        try: self.cdp.send('Page.stopScreencast')
        except Exception: pass
        try: self.cdp.detach()
        except Exception: pass
        if not self.frames: return {'error': 'no frames'}
        lines = []
        for i, (fp, ts) in enumerate(self.frames):
            nxt = self.frames[i + 1][1] if i + 1 < len(self.frames) else ts + 0.4
            dur = max(0.02, min(1.5, nxt - ts)); lines += [f"file '{fp.name}'", f'duration {dur:.4f}']
        lines.append(f"file '{self.frames[-1][0].name}'"); (self.dir / 'list.txt').write_text('\n'.join(lines))
        cmd = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(self.dir / 'list.txt'), '-vf', f'fps={fps},scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(out_path)]
        ret = subprocess.run(cmd, capture_output=True, text=True); shutil.rmtree(self.dir, ignore_errors=True)
        v = probe(out_path); v['framesCaptured'] = len(self.frames); v['ffmpegError'] = ret.stderr.strip()[:400] if ret.returncode else ''
        return v

def probe(p):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate', '-of', 'json', str(p)], capture_output=True, text=True)
    try: return json.loads(out.stdout)
    except Exception: return {'raw': out.stdout + out.stderr}

def hot_center(page, hid, arg=None):
    return page.evaluate("""(o) => { const h=window.__P25.ui.state.hub; if(!h) return null;
      const list=(h.hot||[]).slice().reverse();
      const x=list.find(q=>q.id===o.id && (o.arg===null || o.arg===undefined || q.arg===o.arg));
      if(!x) return null; return {x:x.x+x.w/2, y:(x.fixed? x.y : x.y-(h.hotScroll||0))+x.h/2, w:x.w, h:x.h, rawY:x.y, scroll:h.scroll||0}; }""", {'id': hid, 'arg': arg})

BATTLE_DRIVER = r"""
(a) => {
  const g = window.__game, DT = 1/30, focus = ['tidehook','tide','tidebrand','compass'];
  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0; g._bossTrans = null; g._menuTrans = null; if (g.hud) g.hud.intro = null;
  const R = window.__rec = {mode:'battle', startWall: performance.now(), targetWall: a.targetWall, lastWall: performance.now(), marks:[], picks:0, evos:0, bossSeen:false, bossP2:false, resultSeen:false, errors:[], steps:0, maxSteps:0, enemies:{}, affixes:{}};
  const mark = (name, extra) => R.marks.push(Object.assign({name, wall:+((performance.now()-R.startWall)/1000).toFixed(2), t:+(g.director?g.director.time:0).toFixed(2)}, extra||{}));
  const evoCount = () => (g.players||[]).reduce((s,q)=>s+Object.entries((q&&q.weapons)||{}).filter(([k,v])=>v>0&&q[k]&&q[k].evolved).length,0);
  R.evo0 = evoCount(); mark('battle_start', {ship: g.players&&g.players[0]&&g.players[0].ship&&g.players[0].ship.shipId});
  window.__recTimer = setInterval(() => {
    if (!R || R.mode !== 'battle') return;
    try {
      const now = performance.now(), wall = (now - R.startWall)/1000;
      if (g.result && g.result.active) {
        if (!R.resultSeen) { R.resultSeen = true; R.resultWall = wall; mark('result_open', {win: !!(g.result.win === true || (g.result.stats && g.result.stats.win === true))}); }
        try { g.result.update(0.055); } catch(e) {}
        g.render(); return;
      }
      if (R.resultSeen) { g.render(); return; }
      const dtWall = Math.min(0.2, Math.max(0.01, (now - R.lastWall)/1000)); R.lastWall = now;
      const remWall = Math.max(0.25, R.targetWall - wall);
      const remSim = Math.max(0, 180.0 - (g.director ? g.director.time : 0));
      let n = Math.round((remSim / remWall) * dtWall / DT) + 1;
      n = Math.max(1, Math.min(a.maxUpdates, n));
      R.steps += n; R.maxSteps = Math.max(R.maxSteps, n);
      for (let i = 0; i < n; i++) {
        if (g.finished || (g.result && g.result.active)) break;
        if (g._p25s && g._p25s.discActive) { window.__P25.ui.dismissDiscover(g); continue; }
        if (g.levelup && g.levelup.active) { if (window.__p25Pick(g, focus, true)) R.picks++; else break; continue; }
        if (g.contracts && g.contracts.activeOffer) { g.contracts.resolve(g.contracts.activeOffer.id, false, 'demo'); continue; }
        for (const q of g.players || []) if (q && !q.wreck && q.ship && q.ship.hp > 0) window.__u2bot.steer(g, q);
        g.update(DT);
        const b = g.boss;
        if (b && b.active) { if (!R.bossSeen) { R.bossSeen = true; mark('boss_enter', {bossType: b.type || (b.def && b.def.type), bossHp: Math.round(b.hp), bossName: b.def && b.def.name}); } if (b.enraged || b.tide || b.phase === 2) { if (!R.bossP2) { R.bossP2 = true; mark('boss_phase2'); } } }
        if (R.evos < (evoCount() - R.evo0)) { R.evos = evoCount() - R.evo0; mark('evolution', {n: R.evos}); }
        for (const f of (g.fishSchool && g.fishSchool.fishes) || []) { if (f.dead) continue; if (f.p25Enemy) R.enemies[f.p25Enemy] = 1; if (f.affix) R.affixes[f.affix] = 1; }
      }
      if (g.finished && !R.finishMarked) { R.finishMarked = true; mark('finished'); }
      if (wall > R.targetWall + 3.0 && !R.resultSeen) { R.timeoutAt = wall; }
      g.render();
    } catch (e) { R.errors.push(String(e && e.stack || e)); }
  }, 33);
  return true;
}
"""

EXP_DRIVER = r"""
(a) => {
  const g = window.__game, DT = 1/30;
  window.__expRec = {startWall: performance.now(), errors:[], steps:0, phase:'sim', picks:0};
  const X = window.__expRec;
  window.__expTimer = setInterval(() => {
    try {
      if (X.phase === 'sim') {
        for (let i = 0; i < 14; i++) {
          if (g._p25s && g._p25s.discActive) { window.__P25.ui.dismissDiscover(g); continue; }
          if (g.levelup && g.levelup.active) { window.__p25Pick(g, ['tidehook','tide','tidebrand','compass'], true); X.picks++; continue; }
          if (g.contracts && g.contracts.activeOffer) { g.contracts.resolve(g.contracts.activeOffer.id, false, 'demo'); continue; }
          for (const q of g.players || []) if (q && !q.wreck && q.ship && q.ship.hp > 0) window.__u2bot.steer(g, q);
          g.update(DT); X.steps++;
        }
      } else if (X.phase === 'camp') { if (g._p25s && g._p25s.camp) { try { g.render(); } catch(e) {} } }
      else g.render();
    } catch (e) { X.errors.push(String(e && e.stack || e)); }
  }, 33);
  return true;
}
"""

def main():
    meta = {'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'viewport': '960x540', 'mode': 'low / headless Chromium / CDP 原始帧 20fps / H.264；战斗段为引擎逐帧时间压缩以在 60s 内展示 180s 归墟流程与渊眼 Boss；UI 段为真实滚轮与点击，无后期补画', 'marks': [], 'errors': [], 'sections': []}
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width':960,'height':540}, device_scale_factor=1)
        pg = ctx.new_page(); pg.set_default_timeout(120000); errs=[]
        pg.on('pageerror', lambda e: errs.append('pageerror: '+str(e)))
        pg.on('console', lambda m: errs.append('console: '+m.text) if m.type=='error' else None)
        pg.goto(f'{BASE}/preview.html?seed=p25rec60&tlm=off&tier=low', wait_until='load')
        pg.wait_for_function('() => window.__game && window.__game._worldReady && window.__P25 && window.__P25.ready', timeout=120000)
        pg.evaluate("""async () => {
          const g=window.__game; window.__P25.forceUnlockAll();
          const ws=g.menu._worldSave||g.worldSave; ws.reload();
          for (const b of ['ship_icebreaker','ship_fisher','ship_tidesong','ship_whalebone']) { try { ws.addBlueprint&&ws.addBlueprint(b); } catch(e){} }
          try { const core=await import('/assets/art/code/p25core.js'); core.ensureGuixuRegion&&core.ensureGuixuRegion(ws); } catch(e){}
          if (ws.data.regions) { ws.data.regions.lagoon.cleared=true; if (ws.data.regions.guixu) ws.data.regions.guixu.cleared=false; }
          ws.save(); ws.reload();
          const si=g.menu.ships.findIndex(s=>s.id==='ship_tidesong'); if (si>=0) g.menu.selectedShip=si; g.menu._normalizeShip&&g.menu._normalizeShip();
          try { localStorage.removeItem('p25_refits_v1'); localStorage.removeItem('p25_refits_v1__prev'); } catch(e){}
          window.__P25.resetSeen();
          g.scene='menu'; g.fade=0; g._menuTrans=null; g.running=false; g.menu.showModes=false; g.menu.showPrep=false; g.menu.showCodex=false; g.menu._closeModals&&g.menu._closeModals(); g.menu.time=3; g.start();
        }""")
        pg.evaluate("""async (har) => {
          const { CONFIG } = await import('/js/config.js'); const { WEAPON_ORDER, EVOLUTIONS } = await import('/js/codexdata.js');
          const fn = new Function('CONFIG','WEAPON_ORDER','EVOLUTIONS', har + '; return { pickChoice, steer };'); window.__u2bot = fn(CONFIG, WEAPON_ORDER, EVOLUTIONS); return true;
        }""", HAR)
        pg.evaluate(PICK_JS)
        pg.wait_for_timeout(400)
        rec = Screencast(pg); t0 = time.time()
        def at(sec): pg.wait_for_timeout(max(0, int((sec - (time.time()-t0))*1000)))
        def mark(name, **kw): meta['marks'].append(dict(name=name, wall=round(time.time()-t0, 2), **kw))
        # 1) 主菜单 0-3s
        mark('menu')
        at(3.0)
        # 2) 模式大卡：滚轮下滑到底，展示大卡而非密铺
        pg.evaluate("""() => { const g=window.__game,m=g.menu; m._closeModals&&m._closeModals(); m.showModes=true; const i=m.modes.findIndex(x=>x.id==='solo'); m.selectedMode=i>=0?i:0; m._layoutModes(); }""")
        pg.wait_for_timeout(800); mark('modes_top')
        pg.mouse.move(480, 280)
        for _ in range(4): pg.mouse.wheel(0, 140); pg.wait_for_timeout(160)
        pg.wait_for_timeout(900); mark('modes_scroll_mid')
        for _ in range(6): pg.mouse.wheel(0, 260); pg.wait_for_timeout(150)
        pg.wait_for_timeout(1100); mark('modes_bottom')
        at(9.5)
        # 3) 舰装坞：滚轮滑动 + 点击展开 + 装备 + 归墟页签
        pg.evaluate("""() => { const g=window.__game,m=g.menu; m.showModes=false; window.__P25.ui.openHub(g,'refit'); const h=window.__P25.ui.state.hub; const si=g.menu.ships.findIndex(s=>s.id==='ship_tidesong'); h.shipIdx=si>=0?si:0; h.expanded=null; h.scroll=0; }""")
        pg.wait_for_timeout(900); mark('hub_refit_top')
        pg.mouse.move(480, 300)
        for _ in range(5): pg.mouse.wheel(0, 120); pg.wait_for_timeout(140)
        pg.wait_for_timeout(500)
        row = hot_center(pg, 'hub_expand', 'refit:tidesongBell')
        if row and not (80 < row['y'] < 460):
            pg.evaluate("""(y) => { const h=window.__P25.ui.state.hub; h.scroll=Math.max(0, y-210); }""", row['rawY'])
            pg.wait_for_timeout(450); row = hot_center(pg, 'hub_expand', 'refit:tidesongBell')
        if row: pg.mouse.click(row['x'], row['y']); pg.wait_for_timeout(1000); mark('hub_refit_expand', id='tidesongBell')
        btn = hot_center(pg, 'refit_equip', 'tidesongBell')
        if btn and 80 < btn['y'] < 470: pg.mouse.click(btn['x'], btn['y']); pg.wait_for_timeout(800); mark('hub_refit_equip')
        tab = hot_center(pg, 'hub_tab', 'guixu')
        if tab: pg.mouse.click(tab['x'], tab['y']); pg.wait_for_timeout(1400); mark('hub_guixu')
        at(15.7)
        go = hot_center(pg, 'hub_startGuixu')
        if go: pg.mouse.click(go['x'], go['y']); mark('click_launch_guixu', hot=go)
        else:
            pg.evaluate("() => window.__P25.ui._launchGuixu(window.__game)"); mark('launch_guixu_fallback')
        # 4) 进入归墟：等场景就绪，展示阻塞初见卡约 2.6s，再关闭
        pg.wait_for_function("() => { const g=window.__game; return g.scene==='game' && g.players && g.players.length>0 && g.mapGen && g.mapGen.map && g.mapGen.map.styleId==='guixu' && g.running && g._worldReady; }", timeout=30000)
        pg.wait_for_timeout(300)
        pg.evaluate("() => { const g=window.__game; g.running=false; g.render(); g.render(); }")
        intro_t = time.time()-t0; mark('guixu_intro', t=round(intro_t,2))
        pg.wait_for_timeout(2600)
        pg.evaluate("() => { const g=window.__game; if (g._p25s && g._p25s.discActive) window.__P25.ui.dismissDiscover(g); g.render(); }")
        pg.wait_for_timeout(500); mark('battle_start_ui')
        # 5) 归墟战斗（自动走位/选牌，8x 时间压缩，180s 流程含渊眼 Boss）
        pg.evaluate(BATTLE_DRIVER, {'targetWall': 23.9, 'maxUpdates': 22})
        # 等到 wall 约 24s 或结算已开
        deadline = time.time() + 29.0
        while time.time() < deadline:
            st = pg.evaluate("() => { const g=window.__game, R=window.__rec||{}; return {result: !!(g.result&&g.result.active), finished:!!g.finished, t:+(g.director?g.director.time:0).toFixed(1), boss: !!(g.boss&&g.boss.active), bossHp: g.boss?Math.round(g.boss.hp):null, bossSeen:!!R.bossSeen, bossP2:!!R.bossP2, resultSeen:!!R.resultSeen, timeoutAt: R.timeoutAt||0}; }")
            if st['result'] and st.get('resultSeen'): break
            if time.time() > deadline - 0.2: break
            pg.wait_for_timeout(250)
        pg.wait_for_timeout(1300)
        bstat = pg.evaluate("() => { const g=window.__game, R=window.__rec||{}; const p=g.players&&g.players[0]; const evo=Object.keys((p&&p.weapons)||{}).filter(k=>p.weapons[k]>0&&p[k]&&p[k].evolved); return {marks:R.marks||[], picks:R.picks, evos:R.evos, steps:R.steps, errors:R.errors||[], t:+(g.director?g.director.time:0).toFixed(1), kills:g.director?g.director.totalKills:0, bossSeen:!!R.bossSeen, bossP2:!!R.bossP2, bossHp:g.boss?Math.round(g.boss.hp):null, resultSeen:!!R.resultSeen, win:!!(g.result&&(g.result.win===true||(g.result.stats&&g.result.stats.win===true))), enemies:Object.keys(R.enemies||{}), affixes:Object.keys(R.affixes||{}), evolved:evo, weapons:Object.fromEntries(Object.entries((p&&p.weapons)||{}).filter(([,v])=>v>0))}; }")
        meta['battle'] = bstat; mark('battle_end', t=bstat['t'], bossSeen=bstat['bossSeen'], result=bstat['resultSeen'])
        # 结算 real hold ~2.8s then expedition
        pg.wait_for_timeout(1500)
        # 6) 远征三图连航：真实入口启动 → 引擎步进一小段 → 真实 _finishRun 进营地 → 展示大卡与选卡
        mark('expedition_start')
        pg.evaluate("""() => { const g=window.__game; if (window.__recTimer) clearInterval(window.__recTimer); window.__P25.ui._startMode(g,'expedition',true); g.start(); }""")
        pg.wait_for_function("() => { const g=window.__game; return g.scene==='game' && g.players && g.players.length>0 && g.mapGen && g.mapGen.map && g._worldReady && g.running; }", timeout=30000)
        pg.wait_for_timeout(350)
        pg.evaluate("""() => { const g=window.__game; g.running=false; g.fade=0; g.slowmo=0; g.hitstop=0; g._bossTrans=null; if (g.hud) g.hud.intro=null; }""")
        pg.evaluate(EXP_DRIVER, {})
        pg.wait_for_timeout(1500)
        pg.evaluate("""() => { const g=window.__game; if (g._p25s && g._p25s.discActive) window.__P25.ui.dismissDiscover(g); g._finishRun(true); if (window.__expRec) window.__expRec.phase='camp'; }""")
        pg.wait_for_timeout(1200)
        camp = pg.evaluate("() => { const g=window.__game; const c=g._p25s&&g._p25s.camp; return {camp:!!c, stage:c&&c.stage, style:g.mapGen&&g.mapGen.map&&g.mapGen.map.styleId}; }")
        meta['camp'] = camp; mark('camp', **camp)
        pg.wait_for_timeout(1600)
        pick = pg.evaluate("() => { const g=window.__game; const ok=window.__P25.campPick(g,'relic'); if (g.render) g.render(); return {ok, chosen:(window.__P25.readCamp()||{}).chosen, text:(window.__P25.readCamp()||{}).chosenText}; }")
        meta['campPick'] = pick; mark('camp_pick', **pick)
        pg.wait_for_timeout(1400)
        # 补齐到 60 秒
        at(61.8)
        pg.evaluate("() => { if (window.__expTimer) clearInterval(window.__expTimer); if (window.__recTimer) clearInterval(window.__recTimer); }")
        pg.wait_for_timeout(250)
        errs_final = pg.evaluate("() => ({page: window.__pageErrs||[], rec: (window.__rec||{}).errors||[], exp: (window.__expRec||{}).errors||[]})")
        meta['pageErrors'] = errs_final
        target = VID / 'p25_60s_gameplay.mp4'
        meta['video'] = rec.stop(target); meta['wallSec'] = round(time.time()-t0, 2)
        ctx.close(); b.close()
    meta['errors'] = errs + meta.get('pageErrors', {}).get('rec', []) + meta.get('pageErrors', {}).get('exp', [])
    OUT.write_text(json.dumps(meta, ensure_ascii=False, indent=2))
    print(json.dumps({'wall': meta['wallSec'], 'video': meta['video'], 'battle': {k:meta.get('battle',{}).get(k) for k in ('t','kills','picks','evos','bossSeen','bossP2','resultSeen','win','enemies','affixes','evolved')}, 'camp': meta.get('camp'), 'marks': meta['marks']}, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    main()
