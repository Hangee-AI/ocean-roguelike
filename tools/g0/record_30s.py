#!/usr/bin/env python3
"""G0 验收：从打开链接到第 30 秒的连续原始录屏（不剪），并保存首卡/战斗截图与数据。"""
import argparse, json, os, shutil, subprocess, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
CHROME = '/usr/local/bin/chromium'
URL = 'http://127.0.0.1:8125/preview.html'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--seed', default='g0record')
    ap.add_argument('--width', type=int, default=1280)
    ap.add_argument('--height', type=int, default=720)
    ap.add_argument('--out-video', default='docs/G0/video/g0_30s_raw.mp4')
    ap.add_argument('--evidence', default='docs/G0/g0_record.json')
    args = ap.parse_args()
    w, h = args.width, args.height
    out_video = ROOT / args.out_video
    out_video.parent.mkdir(parents=True, exist_ok=True)
    (ROOT / 'docs/G0/shots').mkdir(parents=True, exist_ok=True)
    rawdir = Path('/tmp/g0_video_raw')
    if rawdir.exists():
        shutil.rmtree(rawdir)
    rawdir.mkdir(parents=True)

    errors, bad = [], []
    timeline = []
    hit = {'skill': 0, 'dash': 0, 'drag': 0, 'card': 0}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, headless=True,
                                    args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1,
                                  record_video_dir=str(rawdir), record_video_size={'width': w, 'height': h})
        pg = ctx.new_page()
        video = pg.video
        pg.on('pageerror', lambda e: errors.append('PE:' + str(e)))
        pg.on('console', lambda m: errors.append('CE:' + m.text) if m.type == 'error' else None)
        pg.on('response', lambda r: bad.append({'status': r.status, 'url': r.url}) if r.status >= 400 else None)

        t0 = time.time()
        pg.goto(f'{URL}?seed={args.seed}&tlm=off&v=record', wait_until='load')
        # 安装逐帧探针：统计 hitstop 帧；不改变游戏逻辑，仅包一层 render。
        try:
            pg.wait_for_timeout(500)
            pg.evaluate('''()=>{const g=window.__game;window.__g0probe={frames:0,hitstopFrames:0,maxHitstop:0};const o=g.render.bind(g);g.render=()=>{const r=window.__g0probe;r.frames++;if(g.hitstop>0.0005){r.hitstopFrames++;r.maxHitstop=Math.max(r.maxHitstop,g.hitstop);}o();};}''')
        except Exception as e:
            errors.append('probe:' + str(e))

        held = False
        did = set()
        card_shot = False
        picked_once = False
        battle_shot = False
        stats = {}
        picks_log = []

        def release():
            nonlocal held
            if held:
                pg.mouse.up()
                held = False

        def down_move(tx, ty):
            nonlocal held
            pg.mouse.move(w / 2, h / 2)
            pg.mouse.down()
            held = True
            pg.mouse.move(tx, ty, steps=7)

        while True:
            el = time.time() - t0
            if el >= 30.25:
                break
            pg.wait_for_timeout(60)
            try:
                st = pg.evaluate('''()=>{const g=window.__game;if(!g||!g.g0||!g.director||!g.players||!g.players[0])return null;const c=g.g0,p=g.players[0];return {t:+g.director.time.toFixed(2),card:!!c.card,up:c.upgrades,result:!!c.result,alive:g.fishSchool.fishes.length,hp:+p.ship.hp.toFixed(1),picks:c.stats.cardPicks.length,opens:c.stats.cardOpens.length,hitstop:+g.hitstop.toFixed(3),cd:+p.skill.cd.toFixed(2),dash:+p.actions.dashCd.toFixed(2)};}''')
            except Exception:
                continue
            if not st:
                continue

            # 关键帧动作：先处理升级卡（点击即选中一张，不会连选）
            if st['card']:
                release()
                if not card_shot:
                    pg.wait_for_timeout(150)
                    pg.screenshot(path=str(ROOT / 'docs/G0/shots/g0_card_1280x720.png'))
                    card_shot = True
                    timeline.append((round(el, 2), 'card-open'))
                    # 让三选一在原始录屏里清晰停留约 1.4 秒再选卡，方便复验看见首卡。
                    pg.wait_for_timeout(1400)
                    timeline.append((round(time.time() - t0, 2), 'card-held'))
                idx = 0 if not picked_once else 1
                r = pg.evaluate(f'()=>{{const rr=window.__game.g0.cardRects()[{idx}];return {{x:rr.x+rr.w/2,y:rr.y+rr.h/2}};}}')
                pg.mouse.click(r['x'], r['y'])
                hit['card'] += 1
                picks_log.append((round(el, 2), st.get('up', 0), idx))
                timeline.append((round(el, 2), 'pick-' + ('barrage' if idx == 0 else 'rate')))
                picked_once = True
                continue

            # 开局限定操作演示
            if el >= 0.8 and 'd1start' not in did:
                did.add('d1start'); hit['drag'] += 1
                down_move(w / 2 + 95, h / 2 + 12)
                timeline.append((round(el, 2), 'drag-right'))
            if el >= 2.05 and 'd1left' not in did:
                did.add('d1left')
                if held:
                    pg.mouse.move(w / 2 - 80, h / 2 + 28, steps=8)
                    timeline.append((round(el, 2), 'drag-left'))
            if el >= 3.4 and 'd1end' not in did:
                did.add('d1end'); release()
            if el >= 4.2 and 'skill1' not in did:
                did.add('skill1'); release(); hit['skill'] += 1
                pg.mouse.click(w - 52, h - 60)
                timeline.append((round(el, 2), 'skill'))
            if el >= 6.4 and 'd3start' not in did:
                did.add('d3start'); hit['drag'] += 1
                down_move(w / 2 - 70, h / 2 - 55)
                timeline.append((round(el, 2), 'drag-up-left'))
            if el >= 8.0 and 'd3end' not in did:
                did.add('d3end'); release()
            if el >= 8.5 and 'dash' not in did:
                did.add('dash'); release(); hit['dash'] += 1
                pg.mouse.click(w - 126, h - 58)
                timeline.append((round(el, 2), 'dash'))

            # 首卡选择后：15.6s 抓战斗截图；再拖一次；第二张卡自动选；23.6s 再放技能
            if picked_once and not battle_shot and st['t'] >= 15.6:
                pg.screenshot(path=str(ROOT / 'docs/G0/shots/g0_battle_1280x720.png'))
                battle_shot = True
                timeline.append((round(el, 2), 'battle-shot'))
            if picked_once and el >= 16.5 and 'd4start' not in did:
                did.add('d4start'); hit['drag'] += 1
                down_move(w / 2 + 70, h / 2 - 40)
                timeline.append((round(el, 2), 'drag-up-right'))
            if el >= 17.8 and 'd4end' not in did:
                did.add('d4end'); release()
            if el >= 23.6 and 'skill2' not in did and not st['card']:
                did.add('skill2'); release(); hit['skill'] += 1
                pg.mouse.click(w - 52, h - 60)
                timeline.append((round(el, 2), 'skill2'))
            stats = st

        release()
        final = pg.evaluate('''()=>{const g=window.__game,c=g.g0;return {t:+g.director.time.toFixed(2),summary:c.summary(),probe:window.__g0probe||null,audio:g.sound.audioState?g.sound.audioState():null,renderTier:g.renderTier,seaFallback:!!g._seaFallback};}''')
        ctx.close()
        raw = Path(video.path()) if video else None
        browser.close()

    if raw and raw.exists():
        # 原始 webm 不剪；转 H.264 mp4 方便播放
        subprocess.run(['ffmpeg', '-y', '-i', str(raw), '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
                        '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', str(out_video)],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        probe = subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                                         'stream=width,height,r_frame_rate,nb_frames:format=duration,size', '-of', 'json', str(out_video)])
        vmeta = json.loads(probe)
    else:
        vmeta = None

    ev = {
        'url': f'{URL}?seed={args.seed}&tlm=off',
        'seed': args.seed,
        'timeline': timeline,
        'inputs': hit,
        'picksLog': picks_log,
        'final': final,
        'video': vmeta,
        'errors': errors[:30],
        'badResponses': bad[:30],
    }
    (ROOT / args.evidence).write_text(json.dumps(ev, ensure_ascii=False, indent=2))
    print(json.dumps({'video': vmeta, 'timeline': timeline, 'errors': errors[:5], 'bad': bad[:5],
                      'final': final.get('summary')}, ensure_ascii=False)[:3000])


if __name__ == '__main__':
    main()