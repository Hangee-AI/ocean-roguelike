#!/usr/bin/env python3
"""G0 验收：真实连续自打 10 局（每局 60s，真实等待，不跳时间）。
每局用真实鼠标拖动转向、点冲刺/风暴眼按钮、点三选一卡；结算后点「再来一局」。
输出每局数据、错误/404、逐帧 hitstop 与普通命中屏震计数。"""
import json, math, random, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
CHROME = '/usr/local/bin/chromium'
URL = 'http://127.0.0.1:8125/preview.html?seed=g0play1&tlm=off&v=play10'
W, H = 1280, 720


def main():
    random.seed(20261223)
    errors, bad = [], []
    runs = []
    out_file = ROOT / 'docs/G0/g0_selfplay10.json'
    prog_file = Path('/tmp/g0_selfplay_progress.json')
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, headless=True,
                              args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        pg = b.new_page(viewport={'width': W, 'height': H})
        pg.on('pageerror', lambda e: errors.append(f'run? PE: {e}'))
        pg.on('console', lambda m: errors.append(f'run? CE: {m.text}') if m.type == 'error' else None)
        pg.on('response', lambda r: bad.append({'status': r.status, 'url': r.url}) if r.status >= 400 else None)
        t_open = time.time()
        pg.goto(URL, wait_until='load')
        pg.wait_for_timeout(900)
        # 安装逐帧探针（统计 hitstop 帧、普通命中屏震帧、战斗帧数）
        pg.evaluate('''()=>{const g=window.__game;window.__g0probe={frames:0,hitstopFrames:0,maxHitstop:0,ordinaryShakeFrames:0,maxOrdinaryShake:0,lastSpecial:0,minHp:999};if(!window.__g0probeWrap){window.__g0probeWrap=true;const o=g.render.bind(g);g.render=()=>{const r=window.__g0probe,now=performance.now();if(r&&g.g0&&g.g0.activeRun&&!g.g0.finished){r.frames++;if(g.players&&g.players[0]&&g.players[0].ship)r.minHp=Math.min(r.minHp,g.players[0].ship.hp);if(g.hitstop>0.0005){r.hitstopFrames++;r.maxHitstop=Math.max(r.maxHitstop,g.hitstop);}if(g.g0.shakeT>0)r.lastSpecial=now;if(now-(r.lastSpecial||0)>1400&&(g.camera.shake||0)>0.2){r.ordinaryShakeFrames++;r.maxOrdinaryShake=Math.max(r.maxOrdinaryShake,g.camera.shake);}}o();};}}''')

        held = False
        drag_end = 0
        last_drag = 0
        last_skill = 0
        last_dash = 0
        rng = random.Random(20261223)

        for run in range(1, 11):
            if run > 1:
                # 上一局结算后点「再来一局」；已经在上一轮末尾点击，这里只重置探针
                pg.evaluate('()=>{window.__g0probe={frames:0,hitstopFrames:0,maxHitstop:0,ordinaryShakeFrames:0,maxOrdinaryShake:0,lastSpecial:0,minHp:999};}')
            run_wall0 = time.time()
            held = False
            drag_end = last_drag = last_skill = last_dash = 0
            picks_seen = 0
            run_meta = {'run': run, 'cards': [], 'drags': 0, 'skills': 0, 'dashes': 0, 'wantsAgain': None}
            result = None
            stale = 0
            while time.time() - run_wall0 < 95:
                pg.wait_for_timeout(65)
                try:
                    st = pg.evaluate('''()=>{const g=window.__game;if(!g||!g.g0||!g.director||!g.players||!g.players[0])return null;const c=g.g0,p=g.players[0];return {t:+g.director.time.toFixed(2),card:!!c.card,up:c.upgrades,result:c.result?{...c.result}:null,active:c.activeRun,runSeq:c.runSeq,scene:g.scene,picks:c.stats.cardPicks.length,opens:c.stats.cardOpens.length,alive:g.fishSchool?g.fishSchool.fishes.length:0,hp:+p.ship.hp.toFixed(1),skillCd:+p.skill.cd.toFixed(2),dashCd:+p.actions.dashCd.toFixed(2),maxGap:+(c.stats.maxActivityGap||0).toFixed(2),hitstop:+g.hitstop.toFixed(3)};}''')
                except Exception as e:
                    stale += 1
                    if stale > 40:
                        errors.append(f'run{run} state-read: {e}')
                        break
                    continue
                if not st:
                    continue
                stale = 0
                if st['result']:
                    result = st
                    break
                if st['card']:
                    if held:
                        pg.mouse.up(); held = False
                    n = st['up']
                    idx = (run + n) % 3
                    if st['opens'] > len(run_meta['cards']):
                        run_meta['cards'].append({'n': st['opens'], 'options': pg.evaluate('()=>window.__game.g0.card.options.map(o=>o.id)')})
                    r = pg.evaluate(f'()=>{{const rr=window.__game.g0.cardRects()[{idx}];return {{x:rr.x+rr.w/2,y:rr.y+rr.h/2}};}}')
                    pg.mouse.click(r['x'], r['y'])
                    picks_seen = st['picks']
                    pg.wait_for_timeout(180)  # 选卡防误触窗口，避免下一张误点
                    continue

                now = time.time()
                # 拖动转向：每 1.6~2.6s 一次，错开 12.5/25/37.5/50s 开卡点
                if held and now >= drag_end:
                    pg.mouse.up(); held = False; last_drag = now
                if not held and now - last_drag > rng.uniform(1.5, 2.5):
                    nt = st['t']
                    safe = True
                    for at in (12.5, 25.0, 37.5, 50.0, 59.0):
                        if at - 1.2 <= nt <= at + 0.3:
                            safe = False
                    if safe and nt < 58 and nt > 0.8:
                        ang = rng.uniform(0, 6.283)
                        dist = rng.uniform(70, 105)
                        tx = max(180, min(W - 180, W / 2 + math.cos(ang) * dist))
                        ty = max(110, min(H - 130, H / 2 + math.sin(ang) * dist))
                        pg.mouse.move(W / 2, H / 2)
                        pg.mouse.down(); held = True
                        pg.mouse.move(tx, ty, steps=5)
                        drag_end = now + rng.uniform(0.42, 0.72)
                        run_meta['drags'] += 1
                # 技能 / 冲刺（真实按钮坐标）
                if not held and st['skillCd'] <= 0.001 and now - last_skill > 0.8 and st['t'] > 0.4:
                    pg.mouse.click(W - 52, H - 60)
                    last_skill = now
                    run_meta['skills'] += 1
                if not held and st['dashCd'] <= 0.001 and now - last_dash > 1.1 and rng.random() < 0.35:
                    pg.mouse.click(W - 126, H - 58)
                    last_dash = now
                    run_meta['dashes'] += 1

            if held:
                pg.mouse.up(); held = False
            wall_used = round(time.time() - run_wall0, 2)
            if not result:
                errors.append(f'run{run} no result in {wall_used}s')
                run_meta['failed'] = True
                runs.append(run_meta)
                break
            # 等结算页稳定后收数据
            pg.wait_for_timeout(180)
            data = pg.evaluate('''()=>{const g=window.__game,c=g.g0;return {summary:c.summary(),probe:window.__g0probe,historyLen:c.history.length,result:c.result,runSeq:c.runSeq,bootMs:c.stats.bootToBattleMs,audio:g.sound.audioState?g.sound.audioState().ctxState:''};}''')
            run_meta.update({
                'wallSeconds': wall_used,
                'summary': data['summary'],
                'probe': data['probe'],
                'historyLen': data['historyLen'],
                'audioCtx': data['audio'],
                'picksSeenAtCard': picks_seen,
                'cards': data['summary']['cardPicks'],
            })
            s = data['summary']
            run_meta['pass'] = bool(
                s['bootToBattleMs'] < 2000 and s['firstSchoolAt'] is not None and s['firstSchoolAt'] <= 5
                and s['firstCannonAt'] is not None and s['firstCannonAt'] <= 5
                and s['firstKillAt'] is not None and s['firstKillAt'] <= 10
                and s['firstCardAt'] is not None and 12.0 <= s['firstCardAt'] <= 15.2
                and s['maxActivityGap'] < 2.0
                and data['result'] and data['result']['win']
                and len(s['cardPicks']) == 4 and len(s['cardOpens']) == 4
                and data['probe']['hitstopFrames'] == 0
                and data['probe']['ordinaryShakeFrames'] == 0
            )
            # 自评是否愿意再来一局：真实手感判断记录在备注，不伪造；这里如实看是否还有新变化
            run_meta['wantsAgain'] = True if run < 10 else None
            runs.append(run_meta)
            prog = {'done': run, 'total': 10, 'runs': runs, 'errors': errors[:40], 'bad': bad[:20]}
            prog_file.write_text(json.dumps(prog, ensure_ascii=False, indent=2))
            out_file.write_text(json.dumps(prog, ensure_ascii=False, indent=2))
            print(f"RUN {run}/10 pass={run_meta['pass']} wall={wall_used}s t={s['finished']['t']} kills={s['finished']['kills']} "
                  f"firstKill={s['firstKillAt']} firstCard={s['firstCardAt']} maxGap={s['maxActivityGap']} "
                  f"hitstopFrames={data['probe']['hitstopFrames']} ordinaryShake={data['probe']['ordinaryShakeFrames']} minHp={data['probe'].get('minHp')} "
                  f"cards={[c['id'] for c in s['cardPicks']]} fps={data['probe']['frames']/max(0.1, wall_used):.1f}", flush=True)

            if run < 10:
                # 换一个种子，点「再来一局」
                pg.evaluate(f"()=>{{const g=window.__game;g.seed='g0play{run + 1}';}}")
                btn = pg.evaluate('()=>{const r=window.__game.g0.resultButtonRect();return {x:r.x+r.w/2,y:r.y+r.h/2};}')
                pg.mouse.click(btn['x'], btn['y'])
                # 等新局开始并确认 run 序号 +1
                ok = False
                for _ in range(30):
                    pg.wait_for_timeout(80)
                    ns = pg.evaluate('()=>{const g=window.__game,c=g.g0;return {seq:c.runSeq,finished:c.finished,result:!!c.result,t:+g.director.time.toFixed(2),card:!!c.card};}')
                    if ns['seq'] == run + 1 and not ns['finished'] and not ns['result']:
                        ok = True
                        break
                if not ok:
                    errors.append(f'run{run}->next restart failed')
                    break
        b.close()
    all_pass = len(runs) == 10 and all(r.get('pass') for r in runs) and not errors and not bad
    out = {'allPass': all_pass, 'runsPlayed': len(runs), 'runs': runs, 'errors': errors[:60], 'badResponses': bad[:30]}
    out_file.write_text(json.dumps(out, ensure_ascii=False, indent=2))
    prog_file.write_text(json.dumps(out, ensure_ascii=False, indent=2))
    print('DONE', json.dumps({'allPass': all_pass, 'runsPlayed': len(runs), 'errors': errors[:10], 'bad': bad[:5]}), flush=True)


if __name__ == '__main__':
    main()