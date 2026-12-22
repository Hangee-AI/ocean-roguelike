#!/usr/bin/env python3
# P24-32 U3：同一最终构建 HEAD 录制 30s / 60s 原始实机流程（CDP 原始帧直编，无后期补画）
# 连续流程：主菜单 → 真实点击起锚 → 战斗 → 升级三选一 → 进化 → Boss → 结算
import json, pathlib, sys, time, shutil, subprocess, importlib.util, base64
ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools' / 'ui_snapshots')); import run as R
spec = importlib.util.spec_from_file_location('vfx', str(ROOT / 'tools' / 'p24' / 'u2_vfx_probe.py')); V = importlib.util.module_from_spec(spec); spec.loader.exec_module(V)
from playwright.sync_api import sync_playwright
BASE = 'http://127.0.0.1:8125'; VID = ROOT / 'docs' / 'P24' / 'u3' / 'video'; VID.mkdir(parents=True, exist_ok=True)
JS = (ROOT / 'tools' / 'p24' / 'u3_flows.py').read_text(); JS = JS[JS.index('JS = r"""') + len('JS = r"""'):JS.index('\n"""', JS.index('JS = r"""'))]

class Screencast:
    def __init__(self, page, tag):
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
        v = probe_video(out_path); v['framesCaptured'] = len(self.frames); v['ffmpegError'] = ret.stderr.strip()[:400] if ret.returncode else ''
        return v

def probe_video(p):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate', '-of', 'json', str(p)], capture_output=True, text=True)
    try: return json.loads(out.stdout)
    except Exception: return {'raw': out.stdout + out.stderr}

DRIVER_JS = r"""
(a) => {
  const g = window.__game, bot = window.__u2bot, DT = 1 / 30;
  g.running = false; g.fade = 0; g._bossTrans = null; g.slowmo = 0; g.hitstop = 0;
  window.__rec = {startWall: performance.now(), target: a.targetSec, gameEndBy: Math.max(4, a.targetSec - a.resultHold - a.beforeSec), holdTicks: a.holdTicks, hold: 0, holdResult: 0, resultSeen: false,
    picks: 0, evoPicked: 0, ticks: 0, milestones: [], errors: [], updatesTotal: 0, maxUpdates: 0, stats: {}};
  const R = window.__rec; const mark = (name, extra) => { R.milestones.push(Object.assign({name, wall: +((performance.now() - R.startWall) / 1000).toFixed(2), t: +(g.director ? g.director.time : 0).toFixed(2), kills: g.director ? g.director.totalKills : 0, evos: g.players ? g.players.reduce((s,q)=>s+(g._evolvedCount?g._evolvedCount(q):0),0) : 0}, extra || {})); };
  mark('combat_start');
  window.__recTimer = setInterval(() => {
    if (!R) return;
    try {
      const wall = (performance.now() - R.startWall) / 1000; R.ticks++;
      if (g.result && g.result.active) {
        if (!R.resultSeen) { R.resultSeen = true; R.resultWall = wall; mark('result_open', {win: !!(g.result.stats && g.result.stats.win), score: g.result.stats && g.result.stats.score}); }
        R.holdResult++;
        try { g.result.update(0.055); } catch (e) {}
        g.render();
        return;
      }
      if (g.finished && !R.resultSeen) { /* 结算转场：让引擎自己打开 */ }
      if (g.levelup && g.levelup.active) {
        if (!R.hold) { R.hold = 1; const cs=(g.levelup.choices||[]).map(c=>c && (c.title||c.name||c.id)); mark('levelup_' + R.picks, {choices: cs}); }
        R.hold++;
        try { g.levelup.update(0.045); } catch (e) {}
        if (R.hold >= R.holdTicks) { const ok = window.__u3Pick(true); if (ok) R.picks++; R.hold = 0; mark('pick_' + R.picks, {evo: R.picks > 0 && false}); }
        g.render(); return;
      }
      if (R.bossMarked !== true && g.boss && g.boss.active && g.boss.hp > 0) { R.bossMarked = true; mark('boss_enter', {bossType: g.boss.type, bossName: g.boss.def && g.boss.def.name, bossHp: Math.round(g.boss.hp)}); }
      if (R.evoSeen !== true && g.players && g.players.reduce((s,q)=>s+(g._evolvedCount?g._evolvedCount(q):0),0) > 0) { R.evoSeen = true; mark('evolution_first'); }
      if (R.hudEvo !== true && g.hud && g.hud.evo) { R.hudEvo = true; mark('evolution_banner', {evoName: (g.hud.evo && (g.hud.evo.name || g.hud.evo.title)) || null}); }
      const budget = Math.max(0.3, R.gameEndBy - wall);
      const remSim = Math.max(0, 180.05 - (g.director ? g.director.time : 0));
      const tickRate = Math.max(4, R.ticks / Math.max(0.25, wall));
      let n = Math.ceil(remSim / (budget * tickRate * 0.74) / DT);
      n = Math.max(1, Math.min(a.maxUpdates, n));
      R.updatesTotal += n; R.maxUpdates = Math.max(R.maxUpdates, n);
      for (let i = 0; i < n && !g.finished; i++) {
        if (g.levelup && g.levelup.active) break;
        for (const q of g.players) if (!q.wreck && q.ship && q.ship.hp > 0) bot.steer(g, q);
        g.update(DT);
        if (g.hud && g.hud.bossIntro) g.hud.bossIntro = null;
        if (g._bossTrans) g._bossTrans = null;
      }
      if (g.finished && !R.finishMarked) { R.finishMarked = true; mark('finished', {win: !!(g.result && g.result.stats && g.result.stats.win)}); }
      g.render();
      if (wall > R.target + 1.5) { R.stopped = true; }
    } catch (e) { R.errors.push(String(e && e.stack || e)); }
  }, 50);
  return true;
}
"""

def record_one(b, tag, duration, segs, seed, hold_ticks, max_updates):
    ctx = b.new_context(viewport={'width': 960, 'height': 540}, device_scale_factor=1, has_touch=True)
    page = ctx.new_page(); page.set_default_timeout(120000); errs = []
    page.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    page.add_init_script(R.PRNG_JS)
    page.goto(f'{BASE}/preview.html?seed={seed}&tlm=off&tier=low', wait_until='load')
    page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
    page.add_script_tag(content=V.JS); page.evaluate('window.__vfxReady'); page.add_script_tag(content=JS); page.evaluate('window.__u3Unlock()')
    try: page.wait_for_function('() => { const im = window.__game.images; return !!(im && im._iconsLoaded && im._extraLoaded); }', timeout=9000)
    except Exception: pass
    # 主菜单真实循环
    page.evaluate("()=>{const g=window.__game,m=g.menu; g.scene='menu'; g.fade=0; g._menuTrans=null; g.running=false; g._perfT=-1e9; m.time=4; g.start();}")
    page.wait_for_timeout(350)
    rec = Screencast(page, tag); t0 = time.time(); marks = []
    page.wait_for_timeout(int(segs['menu'] * 1000))
    # 真实点击主菜单“起锚”按钮 → 船坞/准备面板 → 真实点击确认出航
    page.evaluate("()=>{const g=window.__game; g.render(); g.render();}")
    sb = page.evaluate("()=>{const m=window.__game.menu; const b=(m.buttons||[]).find(b=>b.id==='start'); return b?{x:b.x,y:b.y,w:b.w,h:b.h,label:b.label}:null;}")
    if sb: page.mouse.click(sb['x'] + sb['w'] / 2, sb['y'] + sb['h'] / 2)
    marks.append({'name': 'menu_start_click', 'wall': round(time.time() - t0, 2), 'btn': sb})
    page.wait_for_timeout(int(segs['prep'] * 650))
    page.evaluate("()=>{const g=window.__game,m=g.menu; m.render(g.ctx); m.render(g.ctx); g.render(); g.render();}")
    go = page.evaluate("()=>{const m=window.__game.menu; const r=m._prepGo; return r?{x:r.x,y:r.y,w:r.w,h:r.h}:null;}")
    if go: page.mouse.click(go['x'] + go['w'] / 2, go['y'] + go['h'] / 2)
    page.wait_for_timeout(int(segs['prep'] * 350))
    page.wait_for_timeout(350)
    st0 = page.evaluate("()=>{const g=window.__game; return {scene:g.scene, running:!!g.running, t:+(g.director?g.director.time:0).toFixed(2), prepGo:!!window.__game.menu._prepGo};}")
    # 若准备面板未成功点击（例如需要先选模式），回退到同一引擎的 __vfxLaunch（仍为实机画面）
    if st0.get('scene') != 'game':
        meta = page.evaluate('(o)=>window.__vfxLaunch(o)', {'modeId': 'solo', 'region': 'lagoon', 'ship': 'sail', 'seed': seed, 'loadout': {'broadside': 3, 'sail': 2, 'lightning': 2, 'compass': 1}})
        st0['fallback'] = meta
    # 冻结真实 RAF 后由引擎逐帧步进（时间压缩仅用于 30/60s 内覆盖完整 180s 流程）
    page.evaluate('(a)=>window.__game.running=false', {})
    page.evaluate("(o)=>{ const g=window.__game; if (g.levelup && g.levelup.active) g.levelup.close(); g._bossTrans=null; }", {})
    before = round(time.time() - t0, 3)
    page.evaluate(DRIVER_JS, {'targetSec': duration, 'holdTicks': hold_ticks, 'maxUpdates': max_updates, 'resultHold': segs['result'], 'beforeSec': before})
    # 连续录到目标时长（若提前结算则继续展示真实结算面板），保证 30s/60s 片长与覆盖
    deadline = t0 + duration - 0.35
    while time.time() < deadline:
        page.wait_for_timeout(200)
    page.evaluate("()=>{ if(window.__recTimer) clearInterval(window.__recTimer); const g=window.__game; if(g.render) g.render(); }")
    page.wait_for_timeout(250)
    stats = page.evaluate("()=>{const g=window.__game,R=window.__rec||{}; return {milestones:R.milestones||[], picks:R.picks, evoPicked:R.evoPicked, ticks:R.ticks, updatesTotal:R.updatesTotal, maxUpdates:R.maxUpdates, errors:R.errors||[], resultSeen:!!R.resultSeen, wall:+((performance.now()-(R.startWall||performance.now()))/1000).toFixed(2), t:+(g.director?g.director.time:0).toFixed(2), kills:g.director?g.director.totalKills:0, finished:!!g.finished, scene:g.scene, evos:g.players?g.players.reduce((s,q)=>s+(g._evolvedCount?g._evolvedCount(q):0),0):0, bossSeen:!!(R.bossMarked), stats:g.result&&g.result.stats?{win:!!g.result.stats.win,kills:g.result.stats.kills,time:+(g.result.stats.time||0).toFixed(1),score:g.result.stats.score}:null};}")
    target = VID / f'u3_fullrun_{duration:g}s.mp4'; vinfo = rec.stop(target)
    full_wall = round(time.time() - t0, 2)
    ctx.close()
    return {'file': str(target.relative_to(ROOT)), 'video': vinfo, 'wall': full_wall, 'segmentsTarget': segs, 'prepClickState': st0, 'marks': marks, 'stats': stats, 'errors': errs}

def main():
    data = {'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'codeCommit': 'f89131b6381097dbd382c10c373a6537450e810b', 'mode': '960x540 low 无 GPU headless Chromium；CDP Page.startScreencast 原始帧直接 ffmpeg 编码 H.264，无后期补画；为在 30s/60s 内连续覆盖 3 分钟流程，游戏由引擎逐帧步进并做时间压缩（详见 milestones wall 与 t）', 'videos': {}, 'errors': []}
    with sync_playwright() as pw:
        b = R.launch(pw)
        v30 = record_one(b, '30s', 30.0, {'menu': 2.2, 'prep': 0.55, 'result': 2.2}, 'u3-rec-30', 4, 60)
        print('REC30', v30['video'].get('format'), 'frames', v30['video'].get('framesCaptured'), 'stats', v30['stats']['t'], v30['stats']['kills'], 'result', v30['stats']['resultSeen'], 'milestones', [(m['name'], m['wall'], m['t']) for m in v30['stats']['milestones']])
        data['videos']['30s'] = v30
        v60 = record_one(b, '60s', 60.0, {'menu': 4.0, 'prep': 1.0, 'result': 3.0}, 'u3-rec-60', 6, 40)
        print('REC60', v60['video'].get('format'), 'frames', v60['video'].get('framesCaptured'), 'stats', v60['stats']['t'], v60['stats']['kills'], 'result', v60['stats']['resultSeen'], 'milestones', [(m['name'], m['wall'], m['t']) for m in v60['stats']['milestones']])
        data['videos']['60s'] = v60
        data['errors'] = v30['errors'] + v60['errors']; b.close()
    (VID.parent / 'record_probe.json').write_text(json.dumps(data, ensure_ascii=False, indent=2))
    print('WROTE record_probe.json')

if __name__ == '__main__': main()
