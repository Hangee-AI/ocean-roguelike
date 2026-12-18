#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""用 p19-rc1 包内 js/audio.js 的合成器录制 BGM（不使用任何外部曲）。

浏览器预览 shim 的 tt.createWebAudioContext 默认返回 null；本脚本只在临时副本里把它接到
标准 AudioContext，让包内 Sound 引擎（与真机同一套合成逻辑）出声，再用 MediaRecorder 录成 webm。
用法：
  python3 docs/handoff/P19-13/tools/make_bgm.py --preset vertical30 --out /tmp/p19-13/p19-13-bgm-30s.webm
"""
from __future__ import annotations

import argparse
import base64
import json
import pathlib
import re
import tempfile
import time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
DEFAULT_HTML = ROOT / 'deliver' / 'P20-13V2' / 'ocean-roguelike-p20-rc2.html'
CHROME = '/opt/google/chrome/chrome'

# (startSec, endSec, theme, state)
PHASES = {
    'vertical30': [
        (0.0, 2.8, 'game', {'t': 45, 'density': 0.78, 'storm': 0.35, 'hp': 0.9}),
        (2.8, 10.2, 'game', {'t': 80, 'density': 0.82, 'storm': 0.45, 'hp': 0.85}),
        (10.2, 13.6, 'game', {'t': 62, 'density': 0.72, 'storm': 0.35, 'hp': 0.8}),
        (13.6, 19.0, 'boss', {'t': 140, 'density': 0.95, 'storm': 0.55, 'hp': 0.8, 'bossHp': 0.45}),
        (19.0, 20.0, 'game', {'t': 172, 'density': 0.95, 'storm': 0.8, 'hp': 0.8}),
        (20.0, 21.2, 'result', {'win': True}),
        (21.2, 30.0, 'menu', {}),
    ],
    'horizontal60': [
        (0.0, 3.5, 'game', {'t': 45, 'density': 0.8, 'storm': 0.35, 'hp': 0.9}),
        (3.5, 11.7, 'game', {'t': 80, 'density': 0.82, 'storm': 0.45, 'hp': 0.85}),
        (11.7, 25.7, 'game', {'t': 68, 'density': 0.78, 'storm': 0.4, 'hp': 0.82}),
        (25.7, 36.2, 'boss', {'t': 140, 'density': 0.95, 'storm': 0.55, 'hp': 0.8, 'bossHp': 0.45}),
        (36.2, 39.2, 'game', {'t': 172, 'density': 0.95, 'storm': 0.8, 'hp': 0.8}),
        (39.2, 42.7, 'result', {'win': True}),
        (42.7, 60.0, 'menu', {}),
    ],
}
DURATIONS = {'vertical30': 30.2, 'horizontal60': 60.2}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--html', default=str(DEFAULT_HTML))
    ap.add_argument('--preset', default='vertical30', choices=list(PHASES))
    ap.add_argument('--out', required=True)
    args = ap.parse_args()
    src = pathlib.Path(args.html).read_text(encoding='utf-8')
    patched, n = re.subn(r'createWebAudioContext:\s*\(\)\s*=>\s*null',
                         'createWebAudioContext: () => (new (window.AudioContext || window.webkitAudioContext)())', src, count=1)
    if n != 1:
        raise SystemExit('createWebAudioContext shim not found')
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='p19-13-audio-')) / 'audio.html'
    tmp.write_text(patched, encoding='utf-8')
    phases = PHASES[args.preset]
    dur = DURATIONS[args.preset]
    JS = r"""
    async (cfg) => {
      const g = window.__game; g.running = false;
      const s = g.sound;
      if (!s || !s.ok) return { ok: false, reason: 'sound not ok', hasSound: !!s };
      const ctx = s.ctx;
      if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) {} }
      const dest = ctx.createMediaStreamDestination();
      s.master.connect(dest);
      const rec = new MediaRecorder(dest.stream, { mimeType: 'audio/webm;codecs=opus' });
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.start(200);
      s.resetRun(); s.setTheme('menu');
      const phases = cfg.phases, dur = cfg.dur;
      const t0 = performance.now();
      let last = t0, curTheme = 'menu';
      await new Promise((resolve) => {
        const iv = setInterval(() => {
          const now = performance.now();
          const dt = Math.min(0.1, (now - last) / 1000);
          last = now;
          const el = (now - t0) / 1000;
          let ph = phases[phases.length - 1];
          for (const p of phases) { if (el >= p[0] && el < p[1]) { ph = p; break; } }
          const theme = ph[2];
          if (theme !== curTheme) { s.setTheme(theme); curTheme = theme; }
          const st = Object.assign({ scene: theme }, ph[3]);
          s.update(dt, st);
          if (el >= dur) { clearInterval(iv); resolve(); }
        }, 20);
      });
      rec.stop();
      await new Promise((res) => { rec.onstop = res; });
      const blob = new Blob(chunks, { type: 'audio/webm' });
      const buf = await blob.arrayBuffer();
      let bin = ''; const u8 = new Uint8Array(buf); const CH = 0x8000;
      for (let i = 0; i < u8.length; i += CH) bin += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
      return { ok: true, bytes: u8.length, b64: btoa(bin), sampleRate: ctx.sampleRate, state: ctx.state };
    }
    """
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME, headless=True, args=['--no-sandbox', '--use-angle=gl', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'])
        ctx = br.new_context(viewport={'width': 432, 'height': 768})
        page = ctx.new_page(); page.set_default_timeout(120000)
        page.goto(tmp.as_uri() + '?tlm=off', wait_until='load')
        page.wait_for_function('window.__game && window.__game._worldReady', timeout=120000)
        t0 = time.time()
        res = page.evaluate(JS, {'phases': phases, 'dur': dur})
        print('recorded', round(time.time() - t0, 1), 's', {k: v for k, v in res.items() if k != 'b64'})
        if not res.get('ok'):
            raise SystemExit('audio record failed: ' + json.dumps(res))
        out = pathlib.Path(args.out)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(base64.b64decode(res['b64']))
        print('wrote', out, out.stat().st_size, 'bytes')
        ctx.close(); br.close()


if __name__ == '__main__':
    main()
