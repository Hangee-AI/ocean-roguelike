#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""验证 P19-13 对外 Demo：单文件离线、打开即主菜单、冷启到可操作时长、可实际点击起锚进入游戏。"""
from __future__ import annotations

import argparse
import json
import pathlib
import statistics
import time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
DEFAULT_HTML = ROOT / 'deliver' / 'P20-13V2' / 'ocean-roguelike-p20-rc2.html'
CHROME = '/opt/google/chrome/chrome'


def one_run(pw, html, idx):
    br = pw.chromium.launch(executable_path=CHROME, headless=True, args=['--no-sandbox', '--use-angle=gl', '--disable-dev-shm-usage'])
    ctx = br.new_context(viewport={'width': 432, 'height': 768}, device_scale_factor=2.5)
    reqs = []
    page = ctx.new_page()
    page.on('request', lambda r: reqs.append(r.url))
    errors = []
    page.on('pageerror', lambda e: errors.append('pageerror:' + str(e)))
    page.on('console', lambda m: errors.append('console:' + m.text) if m.type == 'error' else None)
    # 断网验证：阻止所有 http/https 请求（file:// 本地单文件仍可打开）
    ctx.route('**/*', lambda route: route.abort() if route.request.url.startswith(('http://', 'https://')) else route.continue_())
    ctx.set_offline(True)
    t0 = time.perf_counter()
    page.goto(html.as_uri(), wait_until='load')
    page.wait_for_function("""() => {
      const g = window.__game;
      return g && g._worldReady && g.scene === 'menu' && g.menu && g.menu.buttons && g.menu.buttons.length > 0;
    }""", timeout=60000)
    wall_menu_ms = (time.perf_counter() - t0) * 1000
    perf_menu_ms = page.evaluate("() => performance.now()")
    # 主菜单首帧已经绘制 & 有“起锚出海”按钮
    menu_info = page.evaluate("""() => {
      const g = window.__game, m = g.menu;
      const b = m.buttons.find(x => x.id === 'start');
      const c = g.canvas;
      const ctx2 = c.getContext('2d');
      let nonEmpty = false;
      try {
        const d = ctx2.getImageData(c.width/2|0, c.height/2|0, 1, 1).data;
        nonEmpty = d[3] > 0;
      } catch (e) { nonEmpty = true; }
      return {
        scene: g.scene, title: document.title, buttons: m.buttons.map(x => x.id),
        startBtn: b ? { x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w, h: b.h } : null,
        canvas: [c.width, c.height], nonEmpty,
      };
    }""")
    # 实际点击“起锚出海”，测点击到可操控（场景进入游戏、玩家船存在、时间在推进）
    t_click = time.perf_counter()
    page.mouse.click(menu_info['startBtn']['x'], menu_info['startBtn']['y'])
    page.wait_for_function("""() => {
      const g = window.__game;
      return g.scene === 'game' && g.players && g.players[0] && g.players[0].ship && g.running === true;
    }""", timeout=60000)
    t_playable = (time.perf_counter() - t_click) * 1000
    t_play0 = page.evaluate("() => window.__game.director.time")
    page.wait_for_timeout(450)
    t_play1 = page.evaluate("() => window.__game.director.time")
    game_state = page.evaluate("""() => {
      const g = window.__game, p = g.players[0];
      return { scene: g.scene, running: g.running, t: +g.director.time.toFixed(2), ship: {x: +p.ship.x.toFixed(1), y: +p.ship.y.toFixed(1), hp: p.ship.hp, maxHp: p.ship.maxHp}, level: p.level };
    }""")
    net_ok = all(u.startswith('file://') or u.startswith('data:') or u.startswith('blob:') for u in reqs)
    res = {
        'run': idx, 'wallMenuMs': round(wall_menu_ms, 1), 'perfMenuMs': round(perf_menu_ms, 1),
        'clickToPlayableMs': round(t_playable, 1), 'menu': menu_info,
        'game': game_state, 'timeAdvance': round(t_play1 - t_play0, 3),
        'requests': reqs, 'offlineNoNetwork': net_ok, 'errors': errors,
    }
    ctx.close(); br.close()
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--html', default=str(DEFAULT_HTML))
    ap.add_argument('--runs', type=int, default=5)
    ap.add_argument('--out', default='')
    args = ap.parse_args()
    html = pathlib.Path(args.html).resolve()
    runs = []
    with sync_playwright() as pw:
        for i in range(args.runs):
            r = one_run(pw, html, i + 1)
            runs.append(r)
            print(f"run {i+1}: menu wall {r['wallMenuMs']}ms / perf {r['perfMenuMs']}ms, click->playable {r['clickToPlayableMs']}ms, offline={r['offlineNoNetwork']}, t={r['game']['t']}, advance={r['timeAdvance']}, reqs={len(r['requests'])}, errs={len(r['errors'])}")
    wall = [r['wallMenuMs'] for r in runs]
    perf = [r['perfMenuMs'] for r in runs]
    click = [r['clickToPlayableMs'] for r in runs]
    summary = {
        'html': str(html), 'htmlBytes': html.stat().st_size,
        'runs': runs,
        'summary': {
            'menuWallMsMedian': round(statistics.median(wall), 1), 'menuWallMsMin': round(min(wall), 1), 'menuWallMsMax': round(max(wall), 1),
            'menuPerfMsMedian': round(statistics.median(perf), 1),
            'clickToPlayableMsMedian': round(statistics.median(click), 1), 'clickToPlayableMsMin': round(min(click), 1), 'clickToPlayableMsMax': round(max(click), 1),
            'offlineOkAll': all(r['offlineNoNetwork'] for r in runs),
            'errorsAll': [r['errors'] for r in runs if r['errors']],
            'menuTitle': runs[0]['menu']['title'],
            'menuButtons': runs[0]['menu']['buttons'],
            'canvas': runs[0]['menu']['canvas'],
        },
    }
    if args.out:
        out = pathlib.Path(args.out); out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
        print('wrote', out)
    print(json.dumps(summary['summary'], ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
