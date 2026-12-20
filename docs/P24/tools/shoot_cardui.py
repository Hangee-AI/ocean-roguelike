#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24-CARDUI 升级选卡重做稿截图与布局检查。

输出：docs/P24/cardui/*.png 与 docs/P24/cardui/layout-check.json
只读 docs/P24/src/cardui.html，不改运行时文件。
"""
import os
import json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = 'file://' + os.path.join(ROOT, 'src', 'cardui.html')
OUT = os.path.join(ROOT, 'cardui')
os.makedirs(OUT, exist_ok=True)

JOBS = []
for w, h, tag in [(1280, 720, '1280x720'), (960, 540, '960x540'), (844, 390, '844x390')]:
    for state, scroll in [('default', 'top'), ('hover', 'top'), ('pressed', 'top'), ('selected', 'top'), ('locked', 'locked' if tag == '844x390' else 'top')]:
        name = 'available' if state == 'default' else ('unavailable' if state == 'locked' else state)
        JOBS.append({
            'url': f'{APP}?state={state}&scroll={scroll}&anim=0',
            'w': w, 'h': h, 'view': 'screen',
            'out': os.path.join(OUT, f'upgrade-v2-{tag}-{name}.png'),
        })
# 844 短屏再补一张滚到第 2 张的滑动示意
JOBS.append({
    'url': f'{APP}?state=default&scroll=2&anim=0',
    'w': 844, 'h': 390, 'view': 'screen',
    'out': os.path.join(OUT, 'upgrade-v2-844x390-scrolled-2.png'),
})
# 减少动效帧
JOBS.append({
    'url': f'{APP}?state=selected&reduced=1&anim=0',
    'w': 1280, 'h': 720, 'view': 'screen',
    'out': os.path.join(OUT, 'upgrade-v2-1280x720-reduced-motion.png'),
})
# 四态对照板
JOBS.append({
    'url': f'{APP}?view=board&anim=0',
    'w': 1900, 'h': 620, 'view': 'board',
    'out': os.path.join(OUT, 'state-board-1900x620.png'),
})

CHECK_JS = """() => {
  const W = window.innerWidth, H = window.innerHeight;
  const size = document.documentElement.dataset.size;
  const cards = [...document.querySelectorAll('.cv-card')];
  const heights = cards.map(c => Math.round(c.getBoundingClientRect().height * 10) / 10);
  const overflows = [];
  cards.forEach((c, i) => {
    if (c.scrollHeight > c.clientHeight + 1) overflows.push({ i, id: c.dataset.card, scrollH: c.scrollHeight, clientH: c.clientHeight });
    // 卡片内容底边不得越过卡片底边
    const cr = c.getBoundingClientRect();
    for (const el of c.querySelectorAll('.cv-cta, .cv-deltas, .cv-path, .cv-rule')) {
      const r = el.getBoundingClientRect();
      if (r.bottom > cr.bottom + 1) overflows.push({ i, id: c.dataset.card, el: el.className, bottom: Math.round(r.bottom), cardBottom: Math.round(cr.bottom) });
    }
  });
  const foot = document.querySelector('.cv-foot');
  const fr = foot ? foot.getBoundingClientRect() : null;
  const scroll = document.getElementById('cvScroll');
  const sr = scroll ? scroll.getBoundingClientRect() : null;
  const hint = document.querySelector('.cv-mobile-hint');
  const hint2 = document.querySelector('.cv-mobile-hint2');
  const hintVisible = (hint && getComputedStyle(hint).display !== 'none' && hint.getBoundingClientRect().width > 0)
    || (hint2 && getComputedStyle(hint2).display !== 'none' && hint2.getBoundingClientRect().width > 0);
  // 视口越界（滚动容器内的卡片跳过）
  const bad = [];
  for (const el of document.querySelectorAll('.cv-stage *')) {
    if (el.closest('.grain') || el.closest('.cv-bg') || el.closest('.cv-scrim') || el.closest('.cv-fog')) continue;
    if (scroll && scroll.contains(el) && el !== scroll) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) {
      bad.push({ cls: String(el.className).slice(0, 40), l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) });
    }
  }
  const states = cards.map(c => c.dataset.state);
  const footerFixed = !!(fr && sr && fr.top >= sr.bottom - 1 && fr.bottom <= H + 1);
  const scrollable = !!(scroll && scroll.scrollHeight > scroll.clientHeight + 2);
  const scrollTop = scroll ? Math.round(scroll.scrollTop) : 0;
  return {
    size, W, H, states, heights,
    equalHeight: heights.length ? Math.max(...heights) - Math.min(...heights) <= 1 : true,
    overflows: overflows.slice(0, 8),
    bad: bad.slice(0, 8), badCount: bad.length,
    hintVisible: !!hintVisible,
    footerFixed, footerBottom: fr ? Math.round(fr.bottom) : null,
    scrollable, scrollTop,
    pager: (document.querySelector('.cv-pager') || {}).textContent || '',
  };
}"""

report = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/opt/google/chrome/chrome',
                                args=['--force-color-profile=srgb', '--font-render-hinting=none'])
    for job in JOBS:
        page = browser.new_page(viewport={'width': job['w'], 'height': job['h']}, device_scale_factor=1)
        page.goto(job['url'])
        page.wait_for_function('window.__CARDUI_READY === true', timeout=15000)
        page.evaluate('() => document.fonts.ready')
        page.wait_for_timeout(160)
        info = page.evaluate(CHECK_JS)
        page.screenshot(path=job['out'], type='png')
        info['file'] = os.path.basename(job['out'])
        info['view'] = job['view']
        report.append(info)
        print(info['file'], f"{job['w']}x{job['h']}", 'states', info['states'],
              'eq', info['equalHeight'], info['heights'], 'overflow', len(info['overflows']),
              'oob', info['badCount'], 'hint', info['hintVisible'], 'footFixed', info['footerFixed'],
              'scroll', info['scrollable'], info['scrollTop'], info['pager'])
        page.close()
    browser.close()

with open(os.path.join(OUT, 'layout-check.json'), 'w', encoding='utf-8') as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print('done ->', OUT)
