#!/usr/bin/env python3
# P24-28 / P24-22 录屏：双人同屏实战（新内容+双 HUD+选牌） + B 风格 UI 真实点击/滚轮流
import json, pathlib, sys, time, shutil, subprocess, importlib.util, base64
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'ui_snapshots')); import run as R
spec = importlib.util.spec_from_file_location('vfx', str(ROOT / 'tools' / 'p24' / 'u2_vfx_probe.py')); V = importlib.util.module_from_spec(spec); spec.loader.exec_module(V)
spec2 = importlib.util.spec_from_file_location('goals', str(ROOT / 'tools' / 'p24' / 'u2_goals_probe.py')); G = importlib.util.module_from_spec(spec2); spec2.loader.exec_module(G)
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8125'; OUT = ROOT / 'docs' / 'P24' / 'u2'; VID = OUT / 'video'; SHOTS = OUT / 'shots'
VID.mkdir(parents=True, exist_ok=True)


class Screencast:
    """用 CDP Page.startScreencast 抓 JPEG 帧，再用系统 ffmpeg 合成 H.264 MP4（Playwright 自带 ffmpeg 缺失）"""
    def __init__(self, page, tag):
        self.dir = VID / ('_frames_' + tag); shutil.rmtree(self.dir, ignore_errors=True); self.dir.mkdir(parents=True)
        self.frames = []; self.cdp = page.context.new_cdp_session(page)
        self.cdp.on('Page.screencastFrame', self._on)
        self.cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 82, 'maxWidth': 960, 'maxHeight': 540, 'everyNthFrame': 1})
    def _on(self, params):
        try:
            idx = len(self.frames); fp = self.dir / f'f_{idx:05d}.jpg'
            fp.write_bytes(base64.b64decode(params['data']))
            self.frames.append((fp, float(params.get('metadata', {}).get('timestamp') or time.time())))
            self.cdp.send('Page.screencastFrameAck', {'sessionId': params['sessionId']})
        except Exception:
            pass
    def stop(self, out_path, fps=15):
        try: self.cdp.send('Page.stopScreencast')
        except Exception: pass
        try: self.cdp.detach()
        except Exception: pass
        if not self.frames:
            return {'error': 'no frames'}
        lines = []
        for i, (fp, ts) in enumerate(self.frames):
            nxt = self.frames[i + 1][1] if i + 1 < len(self.frames) else ts + 0.4
            dur = max(0.02, min(1.5, nxt - ts))
            lines.append(f"file '{fp.name}'"); lines.append(f'duration {dur:.4f}')
        lines.append(f"file '{self.frames[-1][0].name}'")
        (self.dir / 'list.txt').write_text('\n'.join(lines))
        cmd = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(self.dir / 'list.txt'), '-vf', f'fps={fps},scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(out_path)]
        ret = subprocess.run(cmd, capture_output=True, text=True)
        shutil.rmtree(self.dir, ignore_errors=True)
        v = probe_video(out_path); v['framesCaptured'] = len(self.frames); v['ffmpegError'] = ret.stderr.strip()[:400] if ret.returncode else ''
        return v

def probe_video(p):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate', '-of', 'json', str(p)], capture_output=True, text=True)
    try: return json.loads(out.stdout)
    except Exception: return {'raw': out.stdout + out.stderr}

def main():
    data = {'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'coop': {}, 'ui': {}, 'errors': []}
    with sync_playwright() as pw:
        b = R.launch(pw)
        # ---------- 1) 双人同屏实战录屏 ----------
        ctx = b.new_context(viewport={'width': 960, 'height': 540}, device_scale_factor=1, has_touch=True)
        page = ctx.new_page(); page.add_init_script(R.PRNG_JS)
        errs = []; page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e))); page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        page.goto(f'{BASE}/preview.html?seed=u2-rec-coop&tlm=off&tier=low', wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        page.add_script_tag(content=V.JS); page.evaluate('window.__vfxReady')
        rec = Screencast(page, 'coop')
        meta = page.evaluate("(o)=>window.__vfxLaunch(o)", {'modeId': 'coop', 'region': 'lagoon', 'seed': 'u2-rec-coop'})
        page.evaluate("""()=>{ const g=window.__game; g._lowQuality=false; g._forcedTier='low'; g.settings.data.quality='low'; g.settings.data.fx='low'; g.settings.data.reduceFx=true; try{g._applyPresentationSettings();}catch(e){}
          for (const q of g.players) { for (const k of ['frostlance','tidestele','lantern','tether','cleaver','broadside']) { if (k in q.weapons) { q.weapons[k] = 2; if (q[k] && q[k].setLevel) q[k].setLevel(2); } }
            if (q.items.length < 2) q.items.push('moonmirror'); if (q.items.length < 2) q.items.push('lanternoil'); }
          g._hidden=false; g.paused=false; g.fade=0; g._menuTrans=null; }""")
        page.wait_for_timeout(140)
        page.evaluate("""()=>{ const g=window.__game, bot=window.__u2bot; const orig=g.update.bind(g); window.__recPicks=0; window.__recWait=0; window.__recErr=null;
          g.update=function(dt){ try{ if(g.levelup && g.levelup.active){ if(!window.__recWait) window.__recWait=performance.now(); if(performance.now()-window.__recWait>1100){ bot.pickChoice(g); window.__recPicks++; window.__recWait=0; } } else window.__recWait=0;
            for(const q of g.players) if(!q.wreck && q.ship && q.ship.hp>0) bot.steer(g,q); orig(dt); }catch(e){ window.__recErr=String(e.stack||e); } };
          g._perfT=-1e9; g._perfN=0; g.running=false; g.start(); }""")
        page.wait_for_timeout(21000)
        st = page.evaluate("()=>{const g=window.__game; return {t:+g.director.time.toFixed(2), kills:g.director.totalKills, players:g.players.map(q=>({id:q.id,hp:Math.round(q.ship.hp),wreck:!!q.wreck,weapons:Object.entries(q.weapons).filter(([,v])=>v>0),items:q.items.slice()})), picks:window.__recPicks, err:window.__recErr, scene:g.scene, fpsTier:g.renderTier};}")
        page.screenshot(path=str(SHOTS / 'u2_coop_rec_frame_960x540.png'))
        page.evaluate("()=>{const g=window.__game; g.running=false;}")
        page.wait_for_timeout(600)
        target = VID / 'u2_coop_demo.mp4'; vinfo = rec.stop(target); ctx.close()
        data['coop'] = {'meta': meta, 'stats': st, 'errors': errs, 'file': str(target.relative_to(ROOT)), 'video': vinfo}
        print('COOP video', target.name, vinfo.get('format', {}), 'frames', vinfo.get('framesCaptured'), 'stats', st['t'], st['kills'], 'picks', st['picks'], 'players', len(st['players']), 'errs', len(errs))

        # ---------- 2) UI 点击/滚动录屏 ----------
        ctx = b.new_context(viewport={'width': 960, 'height': 540}, device_scale_factor=1, has_touch=True)
        page = ctx.new_page(); page.add_init_script(R.PRNG_JS)
        errs2 = []; page.on('pageerror', lambda e: errs2.append('pageerror: ' + str(e))); page.on('console', lambda m: errs2.append('console: ' + m.text) if m.type == 'error' else None)
        page.goto(f'{BASE}/preview.html?seed=u2-rec-ui&tlm=off&tier=low', wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        page.evaluate("""(D)=>{ const day=(()=>{const d=new Date(); return ''+d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0');})();
          const w=(k,o)=>localStorage.setItem(k,JSON.stringify(JSON.stringify(o))); w('nuchaogufan_career_v1',D.c); w('nuchaogufan_archive_v1',D.a); w('nuchaogufan_world_v1',D.w); w('nuchaogufan_daily_v1',{v:1,day,runs:3,kills:88,evolve:1,claimed:{},updatedAt:Date.now()}); }""", {'c': G.CAREER, 'a': G.ARCHIVE, 'w': G.WORLD})
        page.reload(wait_until='load'); page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        page.add_style_tag(content='#hud,#__err{display:none!important}')
        rec2 = Screencast(page, 'ui')
        page.evaluate("""()=>{const g=window.__game,m=g.menu; g.scene='menu'; g.running=false; g._menuTrans=null; g.fade=0; m._closeModals(); m.time=4; try{m.archive.reload();}catch(e){} try{m.career=null;}catch(e){} g._hidden=false; g._perfT=-1e9; g.start();}""")
        steps = []
        def snap(label):
            page.wait_for_timeout(120)
            info = page.evaluate("()=>{const g=window.__game,m=g.menu; return {goals:!!m.showGoals,daily:!!m.showDaily,codex:!!m.showCodex,codexTab:m.codexTab,shipyard:!!m.showShipyard,codexScroll:+(m._codexScroll||0).toFixed(1),yardScroll:+(m._yardScroll||0).toFixed(1),msg:m.goalsMsg,relics:m.meta.relics};}")
            steps.append({'step': label, **info})
        page.wait_for_timeout(1600); snap('menu')
        gb = G.btn(page, 'goals')
        if gb:
            page.mouse.click(gb['x']+gb['w']/2, gb['y']+gb['h']/2); page.wait_for_timeout(2100); snap('goals_opened')
            cl = page.evaluate("()=>window.__game.menu._goalsClaim")
            page.mouse.click(cl['x']+cl['w']/2, cl['y']+cl['h']/2); page.wait_for_timeout(1700); snap('goals_claimed')
            ach = page.evaluate("()=>window.__game.menu._goalsAchBtn")
            page.mouse.click(ach['x']+ach['w']/2, ach['y']+ach['h']/2); page.wait_for_timeout(1900); snap('achievements_opened')
            page.mouse.move(480, 300); page.mouse.wheel(0, 420); page.wait_for_timeout(1300); snap('achievements_scrolled')
        # 返回菜单 → 船坞 → 滚动展开 → 图鉴 → 滚动 → 每日
        page.evaluate("()=>{const g=window.__game,m=g.menu; m.showCodex=false; m._closeModals(); m.time=4; g.scene='menu'; g.render();}")
        page.wait_for_timeout(900); snap('back_menu')
        sb = G.btn(page, 'shipyard')
        if sb:
            page.mouse.click(sb['x']+sb['w']/2, sb['y']+sb['h']/2); page.wait_for_timeout(1900); snap('shipyard_opened')
            page.mouse.move(480, 320); page.mouse.wheel(0, 380); page.wait_for_timeout(1300); snap('shipyard_scrolled')
        page.evaluate("()=>{const g=window.__game,m=g.menu; m.showShipyard=false; m._closeModals(); m.time=4; g.scene='menu'; g.render();}")
        page.wait_for_timeout(900); snap('back_menu2')
        cb = G.btn(page, 'codex')
        if cb:
            page.mouse.click(cb['x']+cb['w']/2, cb['y']+cb['h']/2); page.wait_for_timeout(1800); snap('codex_opened')
            page.mouse.move(480, 320); page.mouse.wheel(0, 360); page.wait_for_timeout(1300); snap('codex_scrolled')
        page.evaluate("()=>{const g=window.__game,m=g.menu; m.showCodex=false; m._closeModals(); m.time=4; g.scene='menu'; g.render();}")
        page.wait_for_timeout(800); snap('back_menu3')
        db = G.btn(page, 'daily')
        if db:
            page.mouse.click(db['x']+db['w']/2, db['y']+db['h']/2); page.wait_for_timeout(1700); snap('daily_opened')
        page.wait_for_timeout(500)
        page.evaluate("()=>{const g=window.__game; g.running=false;}")
        page.wait_for_timeout(600)
        target2 = VID / 'u2_ui_flow.mp4'; vinfo2 = rec2.stop(target2); ctx.close()
        data['ui'] = {'steps': steps, 'errors': errs2, 'file': str(target2.relative_to(ROOT)), 'video': vinfo2}
        print('UI video', target2.name, vinfo2.get('format', {}), 'frames', vinfo2.get('framesCaptured'), 'steps', [(s['step'], s['goals'], s['codex'], s['codexScroll'], s['shipyard'], s['yardScroll']) for s in steps], 'errs', len(errs2))
        data['errors'] = errs + errs2
        b.close()
    (OUT / 'record_probe.json').write_text(json.dumps(data, ensure_ascii=False, indent=2))
    print('WROTE record_probe.json')

if __name__ == '__main__':
    main()
