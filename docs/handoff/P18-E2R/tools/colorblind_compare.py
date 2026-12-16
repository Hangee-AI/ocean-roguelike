#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-E2R 敌我危险区色弱/灰度对比图：同一场景 E2 旧 vs E2R 新，
做正常 / 红色盲 / 绿色盲 / 蓝黄色盲 / 全色盲灰度模拟。
用法：python3 docs/handoff/P18-E2R/tools/colorblind_compare.py [OLD_ROOT] [NEW_ROOT] [OUT_DIR]
"""
import asyncio, pathlib, subprocess, sys, time
from PIL import Image, ImageDraw, ImageFont
import numpy as np
from playwright.async_api import async_playwright

HERE = pathlib.Path(__file__).resolve()
REPO = HERE.parents[4]
OLD_ROOT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path('/tmp/ocean_e2')
NEW_ROOT = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else REPO
OUT = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else HERE.parents[1] / 'evidence'
OUT.mkdir(parents=True, exist_ok=True)
FONT_CJK = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
CHROME = '/opt/google/chrome/chrome'

SCENE_JS = """()=>{
  const g=__game,p=g.players[0],s=p.ship,b=g.boss;
  g.running=false;
  // 玩家暖色区：诱灯 + 灯塔光束 + 已上膛水雷（旧版水雷引信为红色，新版改琥珀）
  p.lantern.setLevel(5);
  p.beacon.setLevel(5); p.beacon.phase=0.55;
  p.mine.setLevel(5);
  p.mine.mines.push({x:s.x-150,y:s.y+120,r:160,dmg:10,age:2,arm:0.5,t:8,seed:1.2,detonate:false,flash:0});
  // 焚村海妖：前摇火圈（预警）+ 已落下火圈（持续伤害）
  b.active=true; b.done=false; b.type='village'; b.archetype='pyre'; b.spawnT=1; b.timer=0.55;
  b.x=s.x+230; b.y=s.y-110;
  b.fireAt=[{x:s.x+105,y:s.y-45},{x:s.x-95,y:s.y+200},{x:s.x+25,y:s.y-195}];
  b.state='telegraph';
  b.fires=[{x:s.x+255,y:s.y+165,r:120,t:3,max:3},{x:s.x-230,y:s.y-75,r:120,t:2,max:3}];
  // 河豚引信（小鱼敌方预警圈）
  const pf=g.fishSchool._makeKind(s.x-235,s.y+95,'puffer',4);
  pf.angle=0.4; pf.puff=0.78; pf.wobble=1.7;
  g.fishSchool.fishes.push(pf);
  g.camera.zoom=0.92; g.camera.viewW=g.viewW/0.92; g.camera.viewH=g.viewH/0.92;
  g.camera.x=s.x-g.camera.viewW/2; g.camera.y=s.y-g.camera.viewH/2;
  g.camera.shake=0; g.camera.kickX=0; g.camera.kickY=0;
  g.sea.time=4.2;
  g.render();
  return {tier:g.renderTier,ok:true};
}"""

async def capture(root: pathlib.Path, out: pathlib.Path, port: int):
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'],
                           cwd=str(root), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=CHROME, headless=True,
                                        args=['--no-sandbox', '--use-gl=swiftshader'])
            pg = await b.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.goto(f'http://127.0.0.1:{port}/preview.html?seed=scan2&tlm=off&auto=1&warp=8&clear=1&god=1&hud=off',
                          wait_until='load')
            await pg.wait_for_function('window.__game && window.__game._worldReady', timeout=30000)
            await pg.wait_for_timeout(500)
            info = await pg.evaluate(SCENE_JS)
            await pg.wait_for_timeout(100)
            out.parent.mkdir(parents=True, exist_ok=True)
            await pg.screenshot(path=str(out))
            print('capture', root.name, info, 'errs', errs[:3], flush=True)
            await b.close()
    finally:
        srv.terminate()

# Machado et al. 2009 severity 1.0 color vision deficiency matrices (linear RGB)
CVD = {
    'normal': np.eye(3, dtype=np.float64),
    'protanopia': np.array([[0.152286, 1.052583, -0.204868],
                            [0.114503, 0.786281, 0.099216],
                            [-0.003882, -0.048116, 1.051998]]),
    'deuteranopia': np.array([[0.367322, 0.860646, -0.227968],
                              [0.280085, 0.672501, 0.047413],
                              [-0.011820, 0.042940, 0.968881]]),
    'tritanopia': np.array([[1.255528, -0.076749, -0.178779],
                            [-0.078411, 0.930809, 0.147602],
                            [0.004733, 0.691367, 0.303900]]),
}
LABELS = {
    'normal': '正常色觉',
    'protanopia': '红色盲（Protanopia）',
    'deuteranopia': '绿色盲（Deuteranopia）',
    'tritanopia': '蓝黄色盲（Tritanopia）',
    'gray': '全色盲 / 灰度（Achromatopsia）',
}

def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

def lin_to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.clip(c, 0, None), 1 / 2.4) - 0.055)

def simulate(img: Image.Image, kind: str) -> Image.Image:
    arr = np.asarray(img.convert('RGB')).astype(np.float64) / 255.0
    lin = srgb_to_lin(arr)
    if kind == 'gray':
        y = lin @ np.array([0.2126, 0.7152, 0.0722])
        out = np.stack([y, y, y], axis=-1)
    else:
        out = lin @ CVD[kind].T
    out = np.clip(lin_to_srgb(np.clip(out, 0, 1)), 0, 1)
    return Image.fromarray((out * 255 + 0.5).astype(np.uint8))

def main():
    old_raw = OUT / '_colorblind_old_raw.png'
    new_raw = OUT / '_colorblind_new_raw.png'
    asyncio.run(capture(OLD_ROOT, old_raw, 19120))
    asyncio.run(capture(NEW_ROOT, new_raw, 19121))
    old_img = Image.open(old_raw).convert('RGB')
    new_img = Image.open(new_raw).convert('RGB')
    font = lambda s: ImageFont.truetype(FONT_CJK, s)
    order = ['normal', 'protanopia', 'deuteranopia', 'tritanopia', 'gray']
    # 裁掉边缘少量空白，保留世界画面
    box = (20, 10, 1260, 710)
    old_img = old_img.crop(box)
    new_img = new_img.crop(box)
    CW, CH = 600, 338
    H = 92 + len(order) * (CH + 46) + 46
    sheet = Image.new('RGB', (CW * 2 + 24, H), (16, 28, 27))
    d = ImageDraw.Draw(sheet)
    d.text((18, 14), 'P18-E2R · 敌方危险区 vs 玩家暖色区：色弱 / 灰度模拟对比', font=font(23), fill=(238, 222, 190))
    d.text((18, 48), '敌方 = 红虚线 + 45°斜纹 + 呼吸；玩家 = 琥珀/纸白/铜绿柔光（旧版水雷红引信已改琥珀）',
           font=font(13), fill=(170, 190, 180))
    d.text((18, 72), '左列：E2 旧（焚村火圈/火场为暖橙）  右列：E2R 新（敌方危险区统一红虚线+斜纹）',
           font=font(13), fill=(170, 190, 180))
    for ri, kind in enumerate(order):
        y0 = 96 + ri * (CH + 46)
        d.text((18, y0), LABELS[kind], font=font(15), fill=(238, 222, 190))
        for ci, (tag, img) in enumerate([('E2 旧', old_img), ('E2R 新', new_img)]):
            sim = simulate(img, kind).resize((CW, CH), Image.LANCZOS)
            x = 12 + ci * (CW + 12)
            sheet.paste(sim, (x, y0 + 24))
            d.rectangle([x, y0 + 24, x + 86, y0 + 46], fill=(6, 16, 15))
            d.text((x + 7, y0 + 24), tag, font=font(13), fill=(238, 222, 190))
    out = OUT / 'colorblind_danger_compare.png'
    sheet.save(out)
    # 同时保存关键的单图（正常 + 绿色盲 + 灰度）方便报告直引
    sims = OUT / 'colorblind_sims'
    sims.mkdir(exist_ok=True)
    for tag, img in [('old', old_img), ('new', new_img)]:
        img.save(sims / f'{tag}_normal.png')
        for kind in ['protanopia', 'deuteranopia', 'tritanopia', 'gray']:
            simulate(img, kind).save(sims / f'{tag}_{kind}.png')
    print('saved', out, sheet.size)

if __name__ == '__main__':
    main()
