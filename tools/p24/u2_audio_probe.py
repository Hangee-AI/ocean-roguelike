#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24 U2 音频实证：真实 preview 的 WebAudio 引擎录制 5 段音频 + 8 层混合/5Boss 提示/24+ SFX/设置实测。
无头 Chromium 启用 fake audio + autoplay；用 MediaStreamDestination 接在 DynamicsCompressor 之后实录，ffmpeg 计算峰值/RMS。
输出：docs/P24/u2/audio/*.webm、docs/P24/u2/audio_probe.json
"""
import base64, json, pathlib, subprocess, sys, re, time
HERE = pathlib.Path(__file__).resolve(); ROOT = HERE.parents[2]
OUTDIR = ROOT / "docs" / "P24" / "u2" / "audio"; OUTDIR.mkdir(parents=True, exist_ok=True)
OUT = ROOT / "docs" / "P24" / "u2" / "audio_probe.json"
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8125"
from playwright.sync_api import sync_playwright

def analyze(path):
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size", "-of", "json", str(path)], capture_output=True, text=True)
        meta = json.loads(r.stdout or "{}").get("format", {})
        r2 = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True)
        txt = r2.stderr
        mean = re.search(r"mean_volume:\s*([-\d.]+) dB", txt); mx = re.search(r"max_volume:\s*([-\d.]+) dB", txt)
        return {"duration_s": round(float(meta.get("duration", 0)), 2), "bytes": int(meta.get("size", 0)),
                "mean_dbfs": float(mean.group(1)) if mean else None, "max_dbfs": float(mx.group(1)) if mx else None}
    except Exception as e:
        return {"err": str(e)}

PREP_JS = r"""
async () => {
  const s = window.__game.sound;
  if (!window.__u2rec) {
    const ctx = s.ctx; const dest = ctx.createMediaStreamDestination(); (s.comp || s.master).connect(dest);
    window.__u2rec = { ctx, dest, rec: null, chunks: [] };
  }
  return { ok: s.ok, state: s.ctx && s.ctx.state, tier: s.tier };
}
"""
START_JS = r"""
async () => { const R = window.__u2rec; R.chunks = [];
  R.rec = new MediaRecorder(R.dest.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 128000 });
  R.rec.ondataavailable = (e) => { if (e.data && e.data.size) R.chunks.push(e.data); };
  R.rec.start(); window.__game.sound.unlock(); return true; }
"""
STOP_JS = r"""
async () => { const R = window.__u2rec; const rec = R.rec;
  await new Promise((res) => { rec.onstop = res; rec.stop(); });
  const blob = new Blob(R.chunks, { type: 'audio/webm' });
  const buf = new Uint8Array(await blob.arrayBuffer()); let bin = '';
  for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
  return btoa(bin); }
"""

def rec_seg(page, name, body_js, wait_ms=200):
    page.evaluate(START_JS)
    res = page.evaluate(body_js)
    page.wait_for_timeout(wait_ms)
    b64 = page.evaluate(STOP_JS)
    path = OUTDIR / name; path.write_bytes(base64.b64decode(b64))
    return path, res

def main():
    out = {"base": BASE, "segments": {}, "checks": {}, "errors": []}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/local/bin/chromium", headless=True,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required",
                  "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
        ctx = browser.new_context(viewport={"width": 1280, "height": 720}); page = ctx.new_page(); page.set_default_timeout(120000)
        page.on("pageerror", lambda e: out["errors"].append(str(e)))
        page.goto(f"{BASE}/preview.html?seed=scan0&tlm=off&audio=u2", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        page.mouse.click(640, 360); page.wait_for_timeout(300)
        out["engine"] = page.evaluate(PREP_JS)
        out["audioMapCounts"] = page.evaluate("""async () => { const { AUDIO_MAP } = await import('/js/audio.js');
          const launches = new Set(); for (const f of AUDIO_MAP.weaponFamilies) for (const c of f.launch) launches.add(c);
          const hits = new Set(); for (const f of AUDIO_MAP.weaponFamilies) for (const c of f.hit) if (c.startsWith('hit:src=')) hits.add(c.slice(8));
          return { schema: AUDIO_MAP.schema, families: AUDIO_MAP.weaponFamilies.length, launches: [...launches], hits: [...hits],
            bosses: AUDIO_MAP.bosses.map(b => [b.boss, b.entrance, b.phase, b.kill]), evolutions: AUDIO_MAP.evolutions,
            env: AUDIO_MAP.environment.map(e => [e.biome, e.layer, e.rootHz]), ui: AUDIO_MAP.ui, enemies: AUDIO_MAP.enemies,
            surge: AUDIO_MAP.surgeAndEvents, result: AUDIO_MAP.result, mixing: AUDIO_MAP.mixing }; }""")

        # 1. 主菜单主题（3.2s 实时渲染）
        body_menu = r"""async () => { const s = window.__game.sound; s.setTheme('menu'); const orig = s.update; s.update = () => {}; const t0 = performance.now();
          let last = performance.now();
          while (performance.now() - t0 < 3200) { const nw = performance.now(); const dt = Math.min(0.25, Math.max(0.02, (nw - last) / 1000)); last = nw; orig.call(s, dt, { scene: 'menu', biome: 'reef', storm: 0.05 }); await new Promise(r => setTimeout(r, 28)); }
          s.update = orig; const a = s.audioState(); return { mix: a.mix, layerGains: a.layerGains, envMix: a.envMix }; }"""
        path, res = rec_seg(page, "u2_menu_theme.webm", body_menu)
        out["segments"]["menu_theme"] = {"file": str(path.relative_to(ROOT)), **analyze(path), "state": res}

        # 2. 局内 8 层混合（calm → rise → clash → boss → boss2 → danger → result）
        body_layers = r"""async () => { const s = window.__game.sound; s.setTheme('game'); s.resetRun(); const orig = s.update; s.update = () => {};
          const phases = [
            { name: 'calm', dur: 1800, st: { scene: 'game', t: 8, density: 0.1, hp: 1, storm: 0.12 } },
            { name: 'rise', dur: 1800, st: { scene: 'game', t: 55, density: 0.35, hp: 0.9, storm: 0.35 } },
            { name: 'clash', dur: 1800, st: { scene: 'game', t: 120, density: 0.85, hp: 0.8, storm: 0.7 } },
            { name: 'boss', dur: 2000, st: { scene: 'game', t: 140, density: 0.7, hp: 0.8, storm: 0.5, boss: true, bossHp: 1, bossPhase: 1 } },
            { name: 'boss2', dur: 2000, st: { scene: 'game', t: 160, density: 0.9, hp: 0.7, storm: 0.6, boss: true, bossHp: 0.3, bossPhase: 2 } },
            { name: 'danger', dur: 1800, st: { scene: 'game', t: 170, density: 0.8, hp: 0.04, storm: 0.7, boss: true, bossHp: 0.25, bossPhase: 2 } },
            { name: 'result', dur: 1500, st: { scene: 'result', win: true, biome: 'reef' } },
          ];
          const snap = {};
          for (const ph of phases) {
            const t0 = performance.now(); let guard = 0, last = performance.now();
            while (performance.now() - t0 < ph.dur) { const nw = performance.now(); const dt = Math.min(0.25, Math.max(0.02, (nw - last) / 1000)); last = nw; orig.call(s, dt, ph.st); await new Promise(r => setTimeout(r, 28)); guard++; }
            const a = s.audioState(); snap[ph.name] = { mix: Object.fromEntries(Object.entries(a.mix).map(([k,v])=>[k,+v.toFixed(3)])),
              layerGains: Object.fromEntries(Object.entries(a.layerGains).map(([k,v])=>[k,v==null?null:+v.toFixed(3)])), theme: a.theme }; }
          s.update = orig; return snap; }"""
        path, res = rec_seg(page, "u2_music_layers.webm", body_layers)
        out["segments"]["music_layers"] = {"file": str(path.relative_to(ROOT)), **analyze(path), "phases": res}

        # 3. 5 Boss 入场/预警/二阶段/击杀 + 进化乐句
        body_boss = r"""async () => { const s = window.__game.sound; s.setTheme('boss'); s.resetRun();
          const log = []; let peakDuck = 0, maxVoices = 0;
          const snap = (tag) => { const a = s.audioState(); peakDuck = Math.max(peakDuck, a.warningDuckOn ? 1 : 0);
            maxVoices = Math.max(maxVoices, (s._voices.sfx || []).length, (s._voices.warn || []).length); log.push({ tag, duck: a.warningDuckOn, mix: +(a.mix.boss || 0).toFixed(2) }); };
          for (const b of ['reef','ice','village','graveyard','trench']) {
            s.play('bossRise_' + b); await new Promise(r => setTimeout(r, 380)); snap('rise_' + b);
            s.play('bossTell', { bossType: b, move: 'slam' }); await new Promise(r => setTimeout(r, 260)); snap('tell_' + b);
            s.play('bossPhase_' + b); await new Promise(r => setTimeout(r, 380)); snap('phase_' + b);
            s.play('bossKill_' + b); await new Promise(r => setTimeout(r, 300)); snap('kill_' + b);
          }
          return { log, peakDuck: !!peakDuck, maxVoices }; }"""
        path, res = rec_seg(page, "u2_boss_cues.webm", body_boss)
        out["segments"]["boss_cues"] = {"file": str(path.relative_to(ROOT)), **analyze(path), "result": res}

        body_evo = r"""async () => { const s = window.__game.sound; s.setTheme('game'); s.resetRun();
          s.play('evolve', { kind: 'lantern' }); await new Promise(r => setTimeout(r, 650));
          s.play('evolveSting', { kind: 'lantern' }); await new Promise(r => setTimeout(r, 500));
          s.play('resultWin'); await new Promise(r => setTimeout(r, 600)); return { voices: (s._voices.sfx || []).length }; }"""
        path, res = rec_seg(page, "u2_evolve_phrase.webm", body_evo)
        out["segments"]["evolve_phrase"] = {"file": str(path.relative_to(ROOT)), **analyze(path), "result": res}

        # 4. 24+ 非 Boss SFX 全量（发射/命中/环境/事件/UI/敌人/进化）
        body_sfx = r"""async () => { const { AUDIO_MAP } = await import('/js/audio.js'); const s = window.__game.sound; s.setTheme('game'); s.resetRun();
          const calls = []; const add = (name, opts) => calls.push([name, opts || {}]);
          for (const f of AUDIO_MAP.weaponFamilies) for (const c of f.launch) add(c);
          for (const f of AUDIO_MAP.weaponFamilies) for (const c of f.hit) if (c.startsWith('hit:src=')) add('hit', { src: c.slice(8) });
          for (const c of AUDIO_MAP.ui.slice(0, 6)) add(c);
          for (const c of AUDIO_MAP.enemies) add(c);
          for (const c of AUDIO_MAP.surgeAndEvents) add(c);
          for (const c of AUDIO_MAP.evolutions) add(c);
          add('victory'); add('defeat'); add('bossSummon'); add('bossSweep'); add('bossTell');
          const before = (s._voices.sfx || []).length + (s._voices.warn || []).length;
          const errs = [];
          for (const [name, opts] of calls) { try { s.play(name, opts); } catch (e) { errs.push(name + ':' + e.message); } await new Promise(r => setTimeout(r, 140)); }
          const a = s.audioState();
          return { attempted: calls.length, unique: new Set(calls.map(c => c[0] + (c[1].src || ''))).size, errs,
            voicesBefore: before, voicesAfter: (s._voices.sfx || []).length + (s._voices.warn || []).length, sfxGain: a.gains.sfx, master: a.gains.master }; }"""
        path, res = rec_seg(page, "u2_sfx_set.webm", body_sfx)
        out["segments"]["sfx_set"] = {"file": str(path.relative_to(ROOT)), **analyze(path), "result": res}

        # 5. 音量/静音/失焦恢复 & 命中克制检查
        out["settings"] = page.evaluate(r"""async () => { const s = window.__game.sound; const wait = (ms) => new Promise(r => setTimeout(r, ms));
          s.setTheme('game'); s.resetRun(); s.update(0.05, { scene: 'game', t: 30, density: 0.2, hp: 1 }); await wait(300);
          const base = s.audioState();
          s.setMusicOn(false); await wait(250); const musicOff = s.audioState();
          s.setMusicOn(true); s.setMusicVolume(0.5); await wait(250); const m50 = s.audioState();
          s.setSfxOn(false); await wait(150); const sfxOff = s.audioState();
          s.setSfxOn(true); s.setSfxVolume(0.5); await wait(150); const s50 = s.audioState();
          s.setMusicVolume(1); s.setSfxVolume(1); s.setMasterVolume(0.5); await wait(250); const mast50 = s.audioState();
          s.setMasterVolume(1); await wait(250); s.suspend(); await wait(200); const susp = s.audioState();
          s.resume(); await wait(250); const resumed = s.audioState();
          s._applySfxGain(s.sfxOn ? s.sfxVol : 0, 0); const warnBefore = s.audioState().gains.sfx;
          s._duckForWarn(0.25); await wait(120); const duck = s.audioState(); await wait(400); const unduck = s.audioState();
          return { base: { music: base.gains.music, sfx: base.gains.sfx, master: base.gains.master, state: base.ctxState, layer: base.layerGains },
            musicOff: musicOff.gains.music, musicOffFlag: musicOff.musicOn, music50: m50.gains.music, sfxOff: sfxOff.gains.sfx,
            sfx50: s50.gains.sfx, master50: mast50.gains.master, suspended: { state: susp.ctxState, paused: susp.paused },
            resumed: { state: resumed.ctxState, paused: resumed.paused }, warnBefore, duck: { sfx: duck.gains.sfx, on: duck.warningDuckOn }, unduck: { sfx: unduck.gains.sfx, on: unduck.warningDuckOn } }; }""")
        browser.close()

    # 校验
    seg = out["segments"]; phases = seg["music_layers"]["phases"]
    reached = {k: [] for k in ["menu", "calm", "rise", "clash", "boss", "boss2", "danger", "result"]}
    reached["menu"].append(round(seg["menu_theme"]["state"]["mix"].get("menu", 0), 3))
    for ph, s in phases.items():
        for k, v in s["mix"].items(): reached[k].append(round(v, 3))
    out["checks"]["all_8_layers_reached"] = all(max(v) >= 0.08 for k, v in reached.items())
    out["checks"]["layer_max"] = {k: max(v) for k, v in reached.items()}
    out["checks"]["boss_cues_5x4"] = len(seg["boss_cues"]["result"]["log"]) == 20 and seg["boss_cues"]["result"]["peakDuck"]
    out["checks"]["sfx_attempted"] = seg["sfx_set"]["result"]["attempted"]
    out["checks"]["sfx_errors"] = seg["sfx_set"]["result"]["errs"]
    out["checks"]["no_silent_segment"] = all((s.get("mean_dbfs") or -99) > -60 for s in seg.values())
    out["checks"]["no_clip"] = all((s.get("max_dbfs") or -99) < -0.1 for s in seg.values())
    out["checks"]["segments"] = {k: {"dur": v["duration_s"], "mean": v["mean_dbfs"], "max": v["max_dbfs"], "bytes": v["bytes"]} for k, v in seg.items()}
    out["checks"]["settings_ok"] = {
        "musicOff_zero": out["settings"]["musicOff"] < 0.02, "music50_halved": out["settings"]["music50"] < out["settings"]["base"]["music"],
        "sfxOff_zero": out["settings"]["sfxOff"] < 0.01, "duck_lowered": out["settings"]["duck"]["sfx"] < out["settings"]["warnBefore"],
        "suspend": out["settings"]["suspended"]["paused"] is True, "resume": out["settings"]["resumed"]["paused"] is False,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(out["checks"], ensure_ascii=False, indent=1))
    print("->", OUT)

if __name__ == "__main__": main()
