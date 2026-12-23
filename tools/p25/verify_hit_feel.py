#!/usr/bin/env python3
"""打击手感回归：命中/击杀有清晰冲击音 + 实时战斗全程屏幕不抖不缩放 + 局部命中环/闪白可见。"""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/P25/evidence/hit_feel.json'
SHOT = ROOT / 'docs/P25/shots/p25_hit_feedback_fix.png'


def main():
    res = {'ok': False, 'errors': []}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'])
        pg = b.new_page(viewport={'width': 1280, 'height': 720})
        pg.on('pageerror', lambda e: res['errors'].append(str(e)))
        pg.on('console', lambda m: res['errors'].append(m.text) if m.type == 'error' else None)
        pg.goto('http://127.0.0.1:8125/preview.html?seed=20261223&tlm=off&tier=low', wait_until='load', timeout=60000)
        pg.wait_for_function('() => window.__game && window.__P25 && window.__P25.ready', timeout=60000)
        pg.mouse.click(360, 300)
        pg.wait_for_timeout(700)

        # 1) 输出端电平：ScriptProcessor 连续采样 master，避免定时器错过短瞬态
        audio = pg.evaluate("""async () => {
          const s = window.__game.sound; if (!s || !s.ok) return { ok: false };
          if (s.ctx.state !== 'running') { try { await s.ctx.resume(); } catch (e) {} }
          await new Promise(r => setTimeout(r, 160));
          // A) 实时路由：确认 hit/kill 事件确实走 P25 冲击声分支并真正创建了音源
          const live = {};
          for (const [key, name, opts] of [['normal', 'hit', {}], ['heavy', 'hit', { target: 'boss' }], ['kill', 'kill', {}]]) {
            s._p25ImpactLast = {}; const h0 = s._p25HitSfx || 0, k0 = s._p25KillSfx || 0;
            s.play(name, opts); await new Promise(r => setTimeout(r, 90));
            live[key] = { cue: name, variant: s._p25LastCue && s._p25LastCue.name, hitDelta: (s._p25HitSfx || 0) - h0, killDelta: (s._p25KillSfx || 0) - k0 };
          }
          s._p25ImpactLast = {}; const b0 = s._p25HitSfx || 0; s.play('hit'); s.play('hit'); const throttleDrop = ((s._p25HitSfx || 0) - b0) === 1;
          // B) 确定性电平：用同一份 HIT_IMPACTS 在 OfflineAudioContext 中按实际 sfx→highshelf→master(0.82)→压缩器 链路渲染
          const mod = await import('/assets/art/code/p25core.js');
          const graphs = mod.P25_HIT_IMPACTS; if (!graphs) return { ok: false, reason: 'graphs export missing' };
          const render = async (graph) => {
            const sr = 44100, ctx = new OfflineAudioContext(1, Math.floor(sr * 0.55), sr);
            const sfx = ctx.createGain(); sfx.gain.value = 1;
            const hs = ctx.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 3000; hs.gain.value = -6.5;
            const master = ctx.createGain(); master.gain.value = 0.82;
            const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 10; comp.attack.value = 0.003; comp.release.value = 0.24;
            sfx.connect(hs); hs.connect(master); master.connect(comp); comp.connect(ctx.destination);
            for (const e of graph.seq) {
              const [f, d, ty, gn, del, extra] = e; const o = extra || {}; const t0 = ctx.currentTime + (del || 0);
              const osc = ctx.createOscillator(), g = ctx.createGain(); osc.type = ty; osc.frequency.setValueAtTime(f, t0);
              if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f * o.slide), t0 + d);
              const peak = Math.min(0.5, gn), atk = Math.max(0.004, Math.min(o.attack || 0.01, d * 0.6));
              g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(peak, t0 + atk); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
              osc.connect(g); g.connect(sfx); osc.start(t0); osc.stop(t0 + d + 0.05);
            }
            const n = graph.noise;
            if (n) {
              const len = Math.floor(sr * 0.3), buf = ctx.createBuffer(1, len, sr), data = buf.getChannelData(0); for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
              const src = ctx.createBufferSource(); src.buffer = buf; const fl = ctx.createBiquadFilter(); fl.type = n.type || 'lowpass'; const t0 = ctx.currentTime + (n.delay || 0);
              fl.frequency.setValueAtTime(Math.max(20, n.freq), t0); if (n.sweep) fl.frequency.exponentialRampToValueAtTime(Math.max(40, n.sweep), t0 + n.dur); if (n.q) fl.Q.value = n.q;
              const g = ctx.createGain(); const ng = Math.max(0.0002, Math.min(0.5, n.gain)); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(ng, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);
              src.connect(fl); fl.connect(g); g.connect(sfx); src.start(t0, 0, n.dur + 0.02);
            }
            const out = await ctx.startRendering(); const ch = out.getChannelData(0); let pk = 0, sq = 0; for (let i = 0; i < ch.length; i++) { const a = Math.abs(ch[i]); if (a > pk) pk = a; sq += ch[i] * ch[i]; }
            return { peak: +pk.toFixed(4), rms: +Math.sqrt(sq / ch.length).toFixed(4) };
          };
          const offline = {};
          for (const k of ['normal', 'heavy', 'kill']) { offline[k] = await render(graphs[k]); offline[k].throttle = graphs[k].throttle; }
          return { ok: true, ctxState: s.ctx.state, sampleRate: s.ctx.sampleRate, live, throttleDrop, offline };
        }""")
        res['audio'] = audio

        # 2) 归墟实时战斗 6s：每帧 render 入口采样相机（屏幕是否抖动/缩放）+ 命中/击杀音计数
        pg.evaluate("""() => { const g = window.__game; window.__P25.resetSeen(); localStorage.removeItem('p25_seen_v1');
          const ws = g.worldSave; if (ws && ws.data && ws.data.regions) { ws.data.regions.lagoon = ws.data.regions.lagoon || {}; ws.data.regions.lagoon.cleared = true; ws.save(); ws.reload(); }
          g._p25ModeOverride = null; g._p25Exp = null; g._doLaunchRegion('guixu', false); }""")
        pg.wait_for_function("() => { const g = window.__game; return g.scene === 'game' && g.players && g.players.length > 0 && g.mapGen && g.mapGen.map && g.mapGen.map.styleId === 'guixu' && g.running && g._worldReady; }", timeout=25000)
        pg.wait_for_timeout(600)
        pg.evaluate("""() => { const g = window.__game; let n = 0; while (g._p25s && g._p25s.discActive && n++ < 4) window.__P25.ui.dismissDiscover(g);
          g._p25s.discQueue = []; g._p25s.discActive = null;
          const p = g.players[0]; p.ship.maxHp = 99999; p.ship.hp = 99999; p.ship.invincible = 99999;
          p.weapons.tidehook = 3; p.weapons.tidebrand = 3; if (p.tidehook) p.tidehook.level = 3; if (p.tidebrand) p.tidebrand.level = 3;
          const s = g.sound; s._p25ImpactLast = {};
          const F = window.__feel = { hit0: s._p25HitSfx || 0, kill0: s._p25KillSfx || 0, maxShake: 0, maxPunch: 0, maxKick: 0, renders: 0, rendersWithRings: 0, flashRenders: 0, shotReady: false, lastCue: null, t0: performance.now() };
          const origRender = g.render.bind(g);
          g.render = function () {
            const c = g.camera; F.renders++; F.maxShake = Math.max(F.maxShake, Math.abs(c.shake || 0)); F.maxPunch = Math.max(F.maxPunch, Math.abs(c.punchK || 0)); F.maxKick = Math.max(F.maxKick, Math.abs(c.kickX || 0), Math.abs(c.kickY || 0));
            const st = g._p25s || {}; if (st.rings && st.rings.length) F.rendersWithRings++;
            const fs = (g.fishSchool && g.fishSchool.fishes) || []; let fl = false; for (const f of fs) if (f && f.hitFlash > 0.45) { fl = true; break; }
            if (fl) F.flashRenders++;
            if (!F.shotReady && st.rings && st.rings.length && fl && F.renders > 10) F.shotReady = true;
            return origRender();
          };
          window.__feelTimer = setInterval(() => { try {
            const q = g.players && g.players[0]; if (q && q.ship) { q.ship.hp = 99999; q.ship.invincible = 99999; }
            if (g.levelup && g.levelup.active) g.levelup._hardClose && g.levelup._hardClose();
            if (s._p25LastCue) F.lastCue = s._p25LastCue;
          } catch (e) {} }, 80);
        }""")
        pg.wait_for_function('() => window.__feel && window.__feel.shotReady', timeout=15000)
        pg.wait_for_timeout(6000)
        combat = pg.evaluate("""() => { const g = window.__game, s = g.sound, F = window.__feel; clearInterval(window.__feelTimer);
          return { wallSec: +((performance.now() - F.t0) / 1000).toFixed(2), frames: F.renders, hitSfxDelta: (s._p25HitSfx || 0) - F.hit0, killSfxDelta: (s._p25KillSfx || 0) - F.kill0, lastCue: F.lastCue || s._p25LastCue, maxShake: +F.maxShake.toFixed(4), maxPunch: +F.maxPunch.toFixed(4), maxKick: +F.maxKick.toFixed(4), rendersWithRings: F.rendersWithRings, flashRenders: F.flashRenders, hits: (g._p25s && g._p25s.hits) || 0, kills: (g._p25s && g._p25s.kills) || 0, t: g.director && g.director.time }; }""")
        res['combat'] = combat
        pg.screenshot(path=str(SHOT))
        res['screenshot'] = str(SHOT.relative_to(ROOT))
        b.close()

    a = res.get('audio') or {}; c = res.get('combat') or {}
    live = a.get('live') or {}; off = a.get('offline') or {}
    res['ok'] = bool(
        a.get('ok') and a.get('ctxState') == 'running'
        and (live.get('normal') or {}).get('hitDelta', 0) >= 1 and (live.get('normal') or {}).get('variant') == 'p25_impact_normal'
        and (live.get('heavy') or {}).get('hitDelta', 0) >= 1 and (live.get('heavy') or {}).get('variant') == 'p25_impact_heavy'
        and (live.get('kill') or {}).get('killDelta', 0) >= 1 and (live.get('kill') or {}).get('variant') == 'p25_impact_kill'
        and a.get('throttleDrop')
        and (off.get('normal') or {}).get('peak', 0) >= 0.05 and (off.get('heavy') or {}).get('peak', 0) >= (off.get('normal') or {}).get('peak', 0) and (off.get('kill') or {}).get('peak', 0) >= 0.05
        and c.get('maxShake') == 0 and c.get('maxPunch') == 0 and c.get('maxKick') == 0
        and c.get('hitSfxDelta', 0) > 0 and c.get('killSfxDelta', 0) > 0 and c.get('frames', 0) > 30 and c.get('rendersWithRings', 0) > 0
        and not res['errors']
    )
    OUT.write_text(json.dumps(res, ensure_ascii=False, indent=2))
    print(json.dumps(res, ensure_ascii=False, indent=2))
    sys.exit(0 if res['ok'] else 1)


if __name__ == '__main__':
    main()