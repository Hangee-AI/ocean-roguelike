#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22Q-12 音频与演出证据生成（可复跑）。

产出 docs/review/p22q/12/：
  audio_mapping.md / audio_mapping.json   现有内容音频映射表（由 js/audio.js AUDIO_MAP 生成 + 触发点说明）
  audio/*.wav                             关键音频样本（离线 OfflineAudioContext 渲染）
  audio_index.json                        样本时长/峰值/RMS/频谱质心/主频
  biome_env.json                          5 张海图环境层频谱差异
  volume_mute_test.json                   主音量/音乐/音效/静音/预警优先/暂停/失焦实测
"""
from __future__ import annotations

import base64
import functools
import http.server
import io
import json
import math
import os
import pathlib
import shutil
import socket
import threading
import time
import wave

import numpy as np
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = ROOT / "docs" / "review" / "p22q" / "12"
AUDIO_DIR = OUT / "audio"


def start_server():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    handler = functools.partial(Quiet, directory=str(ROOT))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


def chrome_candidates():
    out = []
    for env in ("PW_CHROME", "CHROME_PATH", "PUPPETEER_EXECUTABLE_PATH"):
        v = os.environ.get(env)
        if v and os.path.isfile(v):
            out.append(v)
    for p in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"):
        if os.path.isfile(p) and p not in out:
            out.append(p)
    return out


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required",
            "--enable-unsafe-swiftshader", "--js-flags=--expose-gc"]
    errs = []
    for path in chrome_candidates():
        try:
            return pw.chromium.launch(executable_path=path, headless=True, args=args)
        except Exception as e:
            errs.append(f"{path}: {e}")
    for ch in ("chrome", "msedge", None):
        try:
            return pw.chromium.launch(channel=ch, headless=True, args=args)
        except Exception as e:
            errs.append(f"{ch}: {e}")
    raise RuntimeError("无法启动浏览器: " + " | ".join(errs))


# 关键样本：(输出名, play 名称/特殊, options, 时长秒, amb, biome)
SAMPLES = [
    ("weapon_light_cannon", "cannon", {}, 0.9, False, None),
    ("weapon_heavy_cannon", "heavyCannon", {}, 1.0, False, None),
    ("weapon_heavy_cannon_branch", "cannonBranch", {}, 1.0, False, None),
    ("weapon_ram_charge", "charge", {}, 1.0, False, None),
    ("weapon_ram_branch", "chargeBranch", {}, 1.0, False, None),
    ("weapon_cleaver", "cleaverSlash", {}, 0.9, False, None),
    ("weapon_ballista", "ballistaShot", {}, 0.9, False, None),
    ("weapon_area_vortex", "vortexCast", {}, 1.0, False, None),
    ("weapon_area_frost", "frostPulse", {}, 0.9, False, None),
    ("weapon_area_lantern", "lanternWave", {}, 0.9, False, None),
    ("weapon_area_mine", "mineBoom", {}, 1.0, False, None),
    ("weapon_area_depth", "depthBoom", {}, 1.2, False, None),
    ("weapon_area_oil", "oilSpray", {}, 0.9, False, None),
    ("weapon_area_beacon", "beaconPulse", {}, 0.9, False, None),
    ("weapon_summon_dolphin", "dolphinLaunch", {}, 0.9, False, None),
    ("weapon_summon_tentacle", "tentacleLash", {}, 0.9, False, None),
    ("weapon_summon_sonic", "sonicWave", {}, 1.2, False, None),
    ("weapon_control_tether", "tetherSlam", {}, 0.9, False, None),
    ("weapon_control_net", "trawlSnag", {}, 0.9, False, None),
    ("weapon_chain_lightning", "lightningCast", {}, 0.9, False, None),
    ("weapon_chain_ricochet", "ricochetThrow", {}, 0.9, False, None),
    ("evolve", "evolve", {"weapon": "broadside", "branch": False}, 1.4, False, None),
    ("evolve_branch", "evolve", {"weapon": "lightning", "branch": True}, 1.4, False, None),
    ("surge_start", "surgeStart", {}, 1.0, False, None),
    ("surge_end", "surgeEnd", {}, 0.9, False, None),
    ("event_ping", "eventPing", {}, 0.9, False, None),
    ("event_reward", "eventReward", {}, 1.0, False, None),
    ("event_hazard", "eventHazard", {}, 1.0, False, None),
    ("result_win", "victory", {}, 2.2, False, None),
    ("result_fail", "defeat", {}, 2.4, False, None),
    ("ui_btn", "ui_btn", {}, 0.5, False, None),
    ("ui_confirm", "ui_confirm", {}, 0.6, False, None),
    ("ui_toggle", "ui_toggle", {}, 0.5, False, None),
    ("ui_cancel", "ui_cancel", {}, 0.6, False, None),
    ("ui_error", "ui_error", {}, 0.6, False, None),
    ("ui_primary", "ui_primary", {}, 0.8, False, None),
    ("enemy_elite_spawn", "eliteSpawn", {}, 1.0, False, None),
    ("enemy_elite_tell", "eliteTell", {}, 0.9, False, None),
    ("enemy_puffer_boom", "pufferBoom", {}, 0.9, False, None),
    ("enemy_eel_zap", "eelZap", {}, 0.7, False, None),
    ("enemy_shark_breach", "sharkBreach", {}, 1.0, False, None),
    ("warn_boss_reef", "bossTell", {"bossType": "reef", "phase": 1}, 1.0, False, None),
    ("warn_boss_ice", "bossTell", {"bossType": "ice", "phase": 1}, 1.0, False, None),
    ("warn_boss_trench_phase2", "bossTell", {"bossType": "trench", "phase": 2}, 1.1, False, None),
    ("spectacle_reef_start", "spectacle", {"biome": "reef", "phase": "start"}, 1.0, False, None),
    ("spectacle_ice_peak", "spectacle", {"biome": "ice", "phase": "peak"}, 1.3, False, None),
    ("spectacle_graveyard_hit", "spectacle", {"biome": "graveyard", "phase": "hit"}, 0.9, False, None),
    ("spectacle_trench_peak", "spectacle", {"biome": "trench", "phase": "peak"}, 1.4, False, None),
    ("spectacle_village_start", "spectacle", {"biome": "village", "phase": "start"}, 1.0, False, None),
]
for b in ("reef", "ice", "village", "graveyard", "trench"):
    SAMPLES.append((f"boss_{b}_rise", f"bossRise_{b}", {}, 2.3, False, None))
    SAMPLES.append((f"boss_{b}_phase", f"bossPhase_{b}", {}, 1.5, False, None))
    SAMPLES.append((f"boss_{b}_kill", f"bossKill_{b}", {}, 2.0, False, None))
    SAMPLES.append((f"boss_{b}_warn", "bossTell", {"bossType": b, "phase": 1}, 1.0, False, None))
    SAMPLES.append((f"boss_{b}_sweep", "bossSweep", {"bossType": b}, 0.9, False, None))


TRIGGERS = {
    "broadside": "Ship.cannon 开火 event.type='cannon'（分支 branch=true → 重炮）",
    "charge": "Charge 武器 back=false/true 或 hullRam；action 蓄力炮走 cannon",
    "cleaver": "Cleaver 横扫 event.type='cleaverSlash'（heavy=true 加低频）",
    "ballista": "Ballista 发射 event.type='ballistaShot'；命中 pierce/ballistaRoot → ballistaHit",
    "lightning": "Lightning 落雷 event.type='lightningCast' + hit:src=lightning",
    "ricochet": "Ricochet 投掷/弹射/潮爆 event'ricochetThrow'/'ricochetHit'/'markBurst'",
    "vortex": "Whirlpool 生成水池 event'vortexCast'",
    "frost": "FrostAura 脉冲 event'frostPulse'",
    "lantern": "Lantern 灼烧脉冲 event'lanternWave'",
    "mine": "Mine 投掷/爆炸 event'mineThrow'/'mineBoom'",
    "depthcharge": "DepthCharge 投放/爆炸 event'depthLaunch'/'depthBoom'",
    "whaleoil": "WhaleOil 喷射 event'oilSpray'",
    "beacon": "Beacon 脉冲 event'beaconPulse'",
    "dolphin": "Dolphin 冲刺 event'dolphinLaunch'",
    "tentacle": "Tentacle 拍击 event'tentacleLash'",
    "whalesong": "Whalesong 起波 event'sonicWave'",
    "tether": "Tether 绑定/拖撞/崩断 event'tetherBind'/'tetherSlam'/'tetherSnap'",
    "trawl": "Trawl 收网 event'netSnag' → trawlSnag",
    "net": "netSnag（同拖网）",
    "evolve": "game._evolve 发 event'evolve'（武器/分支决定根音）",
    "surge": "潮涌触发/结束 _activateSurge/_endSurge",
    "events": "RunEvents 奇遇 _cue 映射：ui→eventPing, item→eventReward, levelup→eventChoice, bossSummon→eventHazard",
    "spectacle": "5 图奇观 SpectacleRuntime 'start'/'peak'/'hit' 按 biome 区分",
    "boss": "BiomeBoss spawn/_enrage/_die → bossRise_/bossPhase_/bossKill_<biome>; bossTelegraph/bossSweep 带 bossType/phase",
    "elite": "FishSchool eliteSpawn/eliteTell/eliteSplit + pufferBoom/eelZap/sharkBreach/rammerRush/rammerCrash",
    "ui": "Menu/Result/LevelUp/Pause 主操作：ui_btn/ui_toggle/ui_confirm/ui_primary/ui_cancel/ui_error/cardFlip/cardStamp/cardDeny",
    "result": "game._finishRun → victory/defeat（别名 resultWin/resultFail）+ result 主题短乐句",
}

JS_RENDER = r"""
async (jobs) => {
  const { Sound, AUDIO_MAP } = await import('./js/audio.js');
  const encWav = (buf) => {
    const ch = buf.numberOfChannels, sr = buf.sampleRate, len = buf.length;
    const chans = [];
    for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
    const mono = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      let s = 0;
      for (let c = 0; c < ch; c++) s += chans[c][i];
      mono[i] = s / Math.max(1, ch);
    }
    let peak = 0, sum = 0, zc = 0, prev = 0;
    for (let i = 0; i < len; i++) {
      const v = mono[i];
      if (Math.abs(v) > peak) peak = Math.abs(v);
      sum += v * v;
      if ((v >= 0) !== (prev >= 0)) zc++;
      prev = v;
    }
    const bytes = new Uint8Array(44 + len * 2);
    const dv = new DataView(bytes.buffer);
    const wr = (o, s) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i); };
    wr(0, 'RIFF'); dv.setUint32(4, 36 + len * 2, true); wr(8, 'WAVE'); wr(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    wr(36, 'data'); dv.setUint32(40, len * 2, true);
    let norm = peak > 0.95 ? 0.95 / peak : 1;
    for (let i = 0; i < len; i++) dv.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, Math.round(mono[i] * norm * 32767))), true);
    let bin = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    return { b64: btoa(bin), peak: +peak.toFixed(4), rms: +Math.sqrt(sum / len).toFixed(5), zcr: +(zc / len).toFixed(4), sr };
  };
  const out = { samples: {}, env: {}, map: AUDIO_MAP };
  for (const job of jobs) {
    const dur = job.dur || 1.2;
    const off = new OfflineAudioContext(1, Math.floor(44100 * dur), 44100);
    const s = new Sound({ ctx: off, ambient: !!job.ambient, tier: 'high', biome: job.biome || null });
    if (job.kind === 'env') {
      s.musicOn = true; s.musicVol = 1; s.setTheme('game');
      s.setBiome(job.biome);
      s._envMix[job.biome] = 1;
      for (const k of Object.keys(s._env)) {
        try { s._env[k].gain.value = k === job.biome ? 1 : 0; } catch (e) {}
      }
      try { s._playEnvCue(job.biome); } catch (e) {}
      // 静态底层外，再叠一条该图特征和弦（模拟 update 中调性）
      const root = { reef: 196, ice: 740, village: 147, graveyard: 62, trench: 37 }[job.biome] || 110;
      s._tone(root, 'sine', dur * 0.9, 0.012, { bus: s._layer.calm, track: 'music' });
    } else {
      s.musicOn = false;
      s.play(job.name, job.opts || {});
    }
    const buf = await off.startRendering();
    out.samples[job.id] = encWav(buf);
  }
  return out;
}
"""

JS_VOLUME = r"""
async () => {
  const g = window.__game, s = g.sound;
  g.running = false;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = { ok: s.ok, err: s.error || '', initial: s.audioState() };
  // 采集实际输出峰值（comp 输出，接 analyser）
  let analyser = null, data = null;
  try {
    analyser = s.ctx.createAnalyser();
    analyser.fftSize = 2048;
    (s.comp || s.master).connect(analyser);
    data = new Float32Array(analyser.fftSize);
  } catch (e) { out.analyserErr = String(e); }
  const tapPeak = async (ms) => {
    if (!analyser) return null;
    let peak = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      analyser.getFloatTimeDomainData(data);
      for (let i = 0; i < data.length; i++) {
        const a = Math.abs(data[i]);
        if (a > peak) peak = a;
      }
      await wait(12);
    }
    return +peak.toFixed(4);
  };
  // 1) 音量档位
  g.settings.set('masterVol', 1); g.settings.set('musicVol', 2); g.settings.set('sfxVol', 1);
  await wait(400);
  out.levelsLow = { ...s.audioState().gains, masterVol: s.masterVol, musicVol: s.musicVol, sfxVol: s.sfxVol,
    settings: { master: g.settings.masterVolume, music: g.settings.musicVolume, sfx: g.settings.sfxVolume } };
  g.settings.set('masterVol', 3); g.settings.set('musicVol', 3); g.settings.set('sfxVol', 3);
  await wait(400);
  out.levelsHigh = { ...s.audioState().gains, masterVol: s.masterVol, musicVol: s.musicVol, sfxVol: s.sfxVol,
    settings: { master: g.settings.masterVolume, music: g.settings.musicVolume, sfx: g.settings.sfxVolume } };
  // 2) 实际输出：正常 vs 静音
  s.play('cannon'); s.play('cannon', { branch: true }); s.play('drip', {});
  out.outputNormalPeak = await tapPeak(260);
  g.settings.set('musicVol', 0); g.settings.set('sfxVol', 0);
  await wait(450);
  s.play('cannon'); s.play('victory'); s.play('bossTell', { bossType: 'ice' });
  out.outputMutedPeak = await tapPeak(260);
  out.mutedState = { musicOn: s.musicOn, sfxOn: s.sfxOn, ...s.audioState().gains };
  g.settings.set('masterVol', 3); g.settings.set('musicVol', 3); g.settings.set('sfxVol', 3);
  await wait(400);
  out.unmutedState = { musicOn: s.musicOn, sfxOn: s.sfxOn, ...s.audioState().gains };
  s.play('cannon');
  out.outputUnmutedPeak = await tapPeak(260);
  // 3) 预警优先：bossTell 触发 warn 总线，压低普通 sfx
  s.play('bossTell', { bossType: 'ice', phase: 2 });
  await wait(160);
  out.warningDuck = { on: s._warnDuckOn, t: +s._warnDuck.toFixed(3), ...s.audioState().gains };
  for (let i = 0; i < 60; i++) s.update(1 / 30, { scene: 'game', t: 100, density: .8, hp: .6, boss: true, bossHp: .4, bossPhase: 2, biome: 'ice' });
  await wait(220);
  out.warningRestored = { on: s._warnDuckOn, ...s.audioState().gains };
  // 4) 暂停：音乐层 sceneDuck
  for (let i = 0; i < 90; i++) s.update(1 / 30, { scene: 'game', t: 120, density: .8, hp: .6, boss: true, bossHp: .4, bossPhase: 2, biome: 'ice' });
  out.beforePause = s.audioState().layerGains;
  for (let i = 0; i < 90; i++) s.update(1 / 30, { scene: 'paused', biome: 'ice' });
  out.paused = s.audioState().layerGains;
  // 5) 失焦/返回
  s.suspend(); await wait(120);
  out.suspendState = s.ctx.state;
  s.resume(); await wait(120);
  out.resumeState = s.ctx.state;
  // 6) 最坏叠加防爆音（离线）
  const { Sound } = await import('./js/audio.js');
  const off = new OfflineAudioContext(1, 44100 * 2, 44100);
  const st = new Sound({ ctx: off, ambient: false });
  st._can = () => true;
  const all = ['cannon','heavyCannon','charge','ballistaShot','lightningCast','vortexCast','frostPulse','lanternWave','beaconPulse','mineBoom','depthBoom','oilSpray','dolphinLaunch','tentacleLash','sonicWave','tetherSlam','tetherSnap','trawlSnag','ricochetHit','markBurst','evolve','victory','defeat','surgeStart','surgeEnd','eliteTell','eliteSpawn','bossTell','bossSweep','spectacle','pufferBoom','eelZap','sharkBreach','ultimate','bossRise_ice','bossPhase_reef','hullmod','levelup','item','hurt','hit'];
  for (const n of all) st.play(n, { bossType: 'ice', phase: 2, src: 'cannon' });
  const sb = await off.startRendering(); const sd = sb.getChannelData(0);
  let pk = 0, sm = 0, over = 0;
  for (let i = 0; i < sd.length; i++) { const a = Math.abs(sd[i]); if (a > pk) pk = a; sm += sd[i] * sd[i]; if (a > 0.99) over++; }
  out.denseStack = { peak: +pk.toFixed(4), rms: +Math.sqrt(sm / sd.length).toFixed(4), over099: over };
  return out;
}
"""


def analyze_wav(b64):
    raw = base64.b64decode(b64)
    with wave.open(io.BytesIO(raw), "rb") as w:
        sr = w.getframerate()
        n = w.getnframes()
        data = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768.0
    if not len(data):
        return {"sr": sr, "sec": 0, "peak": 0, "rms": 0}
    spec = np.abs(np.fft.rfft(data * np.hanning(len(data))))
    freqs = np.fft.rfftfreq(len(data), 1 / sr)
    power = spec ** 2
    tot = float(power.sum()) or 1.0
    centroid = float((freqs * power).sum() / tot)
    dom = float(freqs[int(np.argmax(spec))])
    bands = {}
    for name, lo, hi in (("sub", 0, 80), ("low", 80, 300), ("mid", 300, 1500), ("high", 1500, 5000), ("air", 5000, 12000)):
        m = (freqs >= lo) & (freqs < hi)
        bands[name] = round(float(power[m].sum() / tot), 4)
    return {
        "sr": sr, "sec": round(len(data) / sr, 3),
        "peak": round(float(np.max(np.abs(data))), 4),
        "rms": round(float(np.sqrt(np.mean(data ** 2))), 5),
        "zcr": round(float(np.mean(np.abs(np.diff(np.signbit(data).astype(np.int8))))), 4),
        "centroidHz": round(centroid, 1), "dominantHz": round(dom, 1), "bands": bands,
    }


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    result = {"mapping": None, "samples": {}, "env": {}, "volume": {}, "envAnalysis": {}}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            # 1) 离线样本 + 环境层
            ctx = browser.new_context()
            page = ctx.new_page()
            page.set_default_timeout(180000)
            errs = []
            page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
            page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
            page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
            jobs = []
            for sid, name, opts, dur, amb, biome in SAMPLES:
                jobs.append({"id": sid, "name": name, "opts": opts, "dur": dur, "ambient": amb, "biome": biome})
            for b in ("reef", "ice", "village", "graveyard", "trench"):
                jobs.append({"id": f"env_{b}", "kind": "env", "dur": 4.0, "ambient": True, "biome": b})
            rendered = page.evaluate(JS_RENDER, jobs)
            result["mapping"] = rendered["map"]
            for job in jobs:
                sid = job["id"]
                rec = rendered["samples"][sid]
                fname = f"{sid}.wav"
                (AUDIO_DIR / fname).write_bytes(base64.b64decode(rec["b64"]))
                stats = analyze_wav(rec["b64"])
                stats["file"] = f"audio/{fname}"
                if job.get("kind") == "env":
                    result["envAnalysis"][sid] = stats
                else:
                    result["samples"][sid] = stats
            result["offlineErrors"] = errs[:5]
            ctx.close()

            # 2) 音量/静音/预警/暂停/失焦
            ctx2 = browser.new_context(viewport={"width": 960, "height": 540})
            page2 = ctx2.new_page()
            errs2 = []
            page2.on("pageerror", lambda e: errs2.append(("pageerror", str(e))))
            page2.on("console", lambda m: errs2.append(("console", m.text)) if m.type == "error" else None)
            page2.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
            page2.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
            page2.mouse.click(220, 200)
            result["volume"] = page2.evaluate(JS_VOLUME)
            result["volumeErrors"] = errs2[:5]
            ctx2.close()
            browser.close()
    finally:
        try:
            srv.shutdown()
            srv.server_close()
        except Exception:
            pass

    # 3) 生成映射表（JSON + Markdown）
    mp = result["mapping"] or {}
    mapping_json = {**mp, "triggers": TRIGGERS}
    (OUT / "audio_mapping.json").write_text(json.dumps(mapping_json, ensure_ascii=False, indent=2), encoding="utf-8")
    lines = []
    lines.append("# P22Q-12 现有内容音频映射表\n")
    lines.append("> 来源：`js/audio.js` 的 `AUDIO_MAP`（单一事实源）+ 触发点核对；样本见 `audio/`，静态检查 `node tools/check_audio_map.mjs`。\n")
    lines.append("## 1. 武器家族（7 类，互不共用起手/命中音色）\n")
    lines.append("| 家族 | 武器 | 起手 cue | 命中 cue | 音色特征 |")
    lines.append("|---|---|---|---|---|")
    for f in mp.get("weaponFamilies", []):
        lines.append(f"| **{f.get('label')}** ({f.get('family')}) | {', '.join(f.get('weapons', []))} | {', '.join(f.get('launch', []))} | {', '.join(f.get('hit', []))} | {f.get('timbre', '')} |")
    lines.append("\n## 2. 5 个 Boss（入场 / 转阶段 / 击杀各不同）\n")
    lines.append("| Boss | 入场 | 转阶段 | 击杀 | 预警（warn 总线） | 招式 |")
    lines.append("|---|---|---|---|---|---|")
    for b in mp.get("bosses", []):
        lines.append(f"| {b.get('boss')} | `{b.get('entrance')}` | `{b.get('phase')}` | `{b.get('kill')}` | `{b.get('warning')}` | `{b.get('attack')}` |")
    lines.append("\n## 3. 进化 / 潮涌 / 奇遇 / 结算 / UI / 敌人\n")
    lines.append("| 类别 | Cues | 触发 |")
    lines.append("|---|---|---|")
    lines.append(f"| 进化 sting | {', '.join(mp.get('evolutions', []))} | {TRIGGERS['evolve']} |")
    lines.append(f"| 潮涌与奇遇 | {', '.join(mp.get('surgeAndEvents', []))} | {TRIGGERS['events']}；{TRIGGERS['spectacle']} |")
    lines.append(f"| 结算/失败 | {', '.join(mp.get('result', []))} | {TRIGGERS['result']} |")
    lines.append(f"| UI 主操作 | {', '.join(mp.get('ui', []))} | {TRIGGERS['ui']} |")
    lines.append(f"| 敌人/精英 | {', '.join(mp.get('enemies', []))} | {TRIGGERS['elite']} |")
    lines.append("\n## 4. 5 张海图环境层\n")
    lines.append("| 海图 | 环境层 | 基调 Hz | 主要构成 |")
    lines.append("|---|---|---|---|")
    env_desc = {
        "reef": "珊瑚礁湖：196Hz 暖底 + 294Hz 三角泛音 + 1.2k 带通气泡噪声；偶发上滑气泡音",
        "ice": "冰裂海峡：740/1110Hz 玻璃正弦泛音 + 3.6k 高通冰屑；偶发 1174Hz 冰晶叮声",
        "village": "渔村浅滩：147/220Hz 暖三角 + 620Hz 低通集市底噪；偶发 262Hz 木铃/钟",
        "graveyard": "沉船墓场：61.7/65.2Hz 失谐锯齿/方波 + 240Hz 带通铁链；偶发铁链刮擦 + 73Hz 闷响",
        "trench": "深渊裂谷：36.7Hz 次低频 + 49Hz 锯齿 + 90Hz 低通暗流；偶发 32Hz 次声脉冲",
    }
    for e in mp.get("environment", []):
        lines.append(f"| {e.get('name')} ({e.get('biome')}) | `{e.get('layer')}` | {e.get('rootHz')} | {env_desc.get(e.get('biome'), '')} |")
    lines.append("\n## 5. 混音与优先级\n")
    lines.append(f"- 总线：{', '.join(mp.get('mixing', {}).get('buses', []))}（主音量/音乐/音效/预警）")
    lines.append(f"- 预警优先：{mp.get('mixing', {}).get('warningPriority', '')}")
    lines.append(f"- 限幅：{mp.get('mixing', {}).get('limiter', '')}")
    lines.append("\n## 6. 触发点核对\n")
    lines.append("| 键 | 触发/说明 |")
    lines.append("|---|---|")
    for k, v in TRIGGERS.items():
        lines.append(f"| `{k}` | {v} |")
    lines.append("\n## 7. W7 下线 sfx 说明\n")
    lines.append("- 本分支**未沿用** W7 的 24 条下线 sfx（基线仓库中未找到 W7 清单与音频文件）；全部 cue 由 `js/audio.js` 程序化合成重新编写并用离线渲染/实录验证，未直接搬运任何旧资源。若后续要恢复 W7 条目，需要按本表重新做音色区分与频谱去重，不能直接搬回。")
    (OUT / "audio_mapping.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    (OUT / "audio_index.json").write_text(json.dumps({
        "samples": result["samples"], "env": result["envAnalysis"], "volume": result["volume"],
        "errors": {"offline": result["offlineErrors"], "volume": result["volumeErrors"]},
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT / "biome_env.json").write_text(json.dumps(result["envAnalysis"], ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT / "volume_mute_test.json").write_text(json.dumps(result["volume"], ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"wrote {len(result['samples'])} cue samples + 5 env samples -> {AUDIO_DIR}")
    print("samples:", len(result["samples"]), "volume ok:", result["volume"].get("ok"))
    print("dense stack:", result["volume"].get("denseStack"))
    print("muted peak:", result["volume"].get("outputMutedPeak"), "normal:", result["volume"].get("outputNormalPeak"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
