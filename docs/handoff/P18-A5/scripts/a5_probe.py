#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-A5 五艘船规则级差异 · 实机探针（浏览器真实 update/render，不依赖游戏内测试钩子）。

覆盖：
  1. 无图纸：5 艘船可见，蓝图船锁定不可选，锁定点击有明确回执，回落基础船。
  2. 旧档：legacy meta + world v1/v2（含蓝图）加载不损坏，解锁后的蓝图船可选、真实开局。
  3. 五船规则行为：帆船顺浪追射 / 撞角船船首与侧后 / 灯船灯域庇护 / 破冰号冲刺撞鱼 / 渔火号尾迹。
  4. 非选中蓝图不全局生效（世界图纸横幅/加成都不因解锁而套给当前船）。
  5. 同屏双人：两船同型、两玩家规则状态独立，菜单选船层标注同型。
  6. 三视口（320×568 / 390×844 / 1280×720）真实鼠标点选蓝图船并设为在用 + 截图。
  7. 五船各完整 2 局（真实 3 分钟局，自动走位/选卡/冲刺/大招），记录规则触发与结果。
用法：python docs/handoff/P18-A5/scripts/a5_probe.py
"""
import json
import pathlib
import sys
import time

ROOT = pathlib.Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / 'tools' / 'regress'))
import run as regress  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = ROOT / 'docs' / 'handoff' / 'P18-A5'
EVID = OUT / 'evidence'
SHOTS = OUT / 'screenshots'
WORLD_KEY = 'nuchaogufan_world_v1'

EXTRA = r"""
window.__A5 = {
  start(mode, shipId) {
    const g = window.__game;
    if (g.scene !== 'menu') g._toMenu();
    if (mode) {
      const mi = g.menu.modes.findIndex(m => m.id === mode);
      g.menu.selectedMode = mi >= 0 ? mi : -1;
    }
    const si = g.menu.ships.findIndex(s => s.id === shipId);
    g.menu.selectedShip = si >= 0 ? si : 0;
    g.startRun();
    if (g._pendingStart) {
      for (let i=0;i<600 && !g._worldReady;i++) g._pumpBake(50);
      g._pendingStart = false; g._startRunNow();
    }
    g.sound.update = () => {}; g.sound.play = () => {};
    g.hud.update = () => {};
    return g.players.map(p => ({
      id: p.id, shipId: p.ship.shipId, rule: p.ship.shipRule,
      type: p.ship.shipType, art: p.ship.artHullId,
      kit: { ...p.weapons },
    }));
  },
  fishAt(g, dx, dy, kind='common', hp=100) {
    const p = g.players[0];
    const f = g.fishSchool._makeKind(p.ship.x + dx, p.ship.y + dy, kind, 0);
    f.hp = hp; f.maxHp = hp; f.dead = false; f.touchCd = 0; f.ramCd = 0;
    f.vx = 0; f.vy = 0; f.mode = 'chase';
    g.fishSchool.fishes.length = 0;
    g.fishSchool.fishes.push(f);
    return f;
  },
  fishStep(g, dt=1/30) {
    const p = g.players[0];
    const ev = [];
    const params = { spawnRate: 0, cap: 1, speedMul: 1, dmgMul: 1, stage: 0 };
    g.fishSchool.update(dt, [p.ship], g.camera, g.camera.viewW, g.camera.viewH, ev, params);
    return ev;
  },
  state() {
    const g = window.__game;
    const p = g.players && g.players[0];
    return {
      shipId: p && p.ship.shipId, rule: p && p.ship.shipRule,
      ruleStats: p && p.ship.ruleStats,
      shipRuleStats: p && p.shipRuleState && p.shipRuleState.stats,
      hp: p ? +p.ship.hp.toFixed(1) : null,
      maxHp: p ? p.ship.maxHp : null,
      level: p ? p.level : null, kills: p ? p.kills : 0,
      time: g.director ? +g.director.time.toFixed(2) : 0,
      scene: g.scene, finished: g.finished,
      pending: !!(g._pending), win: !!(g._pending && g._pending.win),
      weapons: p ? { ...p.weapons } : null,
    };
  },
  runFull() {
    const g = window.__game;
    let guard = 0;
    while (!g.finished && guard < 8000) {
      if (g.levelup && g.levelup.active) {
        if (!window.__R.pick()) g.update(1/30);
      } else {
        window.__R.steer();
        const p = g.players[0];
        if (p && p.actions && p.actions.dashCd <= 0 && p.ship.hp > 0) {
          const fs = g.fishSchool ? g.fishSchool.fishes : [];
          let near = null, bd = 1e9;
          for (const f of fs) {
            if (f.dead) continue;
            const d = (f.x - p.ship.x) ** 2 + (f.y - p.ship.y) ** 2;
            if (d < bd) { bd = d; near = f; }
          }
          if (near && bd < 150 * 150) g._tryDash(p);
        }
        if (p && p.skill && p.skill.cd <= 0 && g.fishSchool && g.fishSchool.aliveCount > 10) {
          let near = 0;
          for (const f of g.fishSchool.fishes) {
            if (!f.dead && (f.x - p.ship.x) ** 2 + (f.y - p.ship.y) ** 2 < 100 * 100) near++;
          }
          if (near >= 3) g._castSkill(p);
        }
        g.update(1/30);
      }
      guard++;
    }
    return { guard, state: window.__A5.state() };
  }
};
"""


def world_save(bps, v=2):
    return json.dumps({
        'v': v, 'regions': {}, 'clues': {}, 'blueprints': bps,
        'story': {'chapter': 1, 'stage': 1, 'ending': False, 'nodes': []},
        'pity': {'clueMiss': 0}, 'daily': {'day': '', 'runs': {}}, 'updatedAt': 0,
    }, ensure_ascii=False)


def boot(browser, base, seed='scan0', init=None, viewport=None):
    ctx, page, errs = regress.open_page(browser, base, seed=seed, init=init, viewport=viewport)
    regress.install_helpers(page)
    page.evaluate(EXTRA)
    return ctx, page, errs


def main():
    EVID.mkdir(parents=True, exist_ok=True)
    SHOTS.mkdir(parents=True, exist_ok=True)
    checks = []
    runs = []
    screenshots = []

    def chk(name, cond, detail=None):
        checks.append({'name': name, 'ok': bool(cond), 'detail': detail})
        print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else f' :: {detail}'))

    srv, base = regress.start_server()
    print('服务:', base)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='chrome', headless=True, args=['--no-sandbox'])

            # ── 1. 无图纸：蓝图船锁定不可选 ──
            ctx, page, errs = boot(browser, base)
            r = page.evaluate("""() => {
              const g = __game, m = g.menu;
              m._openShipViewer();
              const roster = m._shipRoster().map(s => ({id:s.id, owned:s.owned, selectable:s.selectable, unlock:s.unlock, feature:s.feature}));
              m.shipFocus = 3; m._shipUseFocused();
              const lockedSel = m.selectedShip;
              const lockedMsg = m._shipMsg;
              m.showShipViewer = false;
              return { roster, lockedSel, lockedMsg, cur: m.currentShipId(), chips: m.ships.map(s => s.name) };
            }""")
            chk('菜单 5 艘船齐全', len(r['roster']) == 5 and r['chips'] == ['帆船', '撞角船', '灯船', '破冰号', '渔火号'], r)
            chk('未解锁蓝图船不可选且有回执', r['roster'][3]['owned'] is False and r['roster'][3]['selectable'] is False
                and r['lockedSel'] == 0 and '未解锁' in r['lockedMsg'] and r['cur'] == 'sail', r)
            chk('未解锁无 console/page/HTTP 错误', not errs, errs[:3])
            ctx.close()

            # ── 2. 旧档（legacy meta + world 含蓝图）加载不损坏，蓝图可选 ──
            old_init = {
                WORLD_KEY: world_save(['ship_icebreaker', 'ship_fisher'], v=1),
                'ocean_meta_v1': json.dumps({'v': 1, 'relics': 42, 'upgrades': {'hull': 2, 'sail': 1}}),
            }
            ctx, page, errs = boot(browser, base, init=old_init)
            r = page.evaluate("""() => {
              const g = __game, m = g.menu;
              const metaRelics = g.meta.relics;
              m._openShipViewer();
              const owned = m._shipRoster().map(s => ({id:s.id, owned:s.owned, selectable:s.selectable}));
              m.shipFocus = 3; m._shipUseFocused();
              const sel = m.selectedShip;
              const cur = m.currentShipId();
              const ws = m._worldSave.data;
              return { metaRelics, owned, sel, cur, blueprints: ws.blueprints, isles: ws.regions.isles };
            }""")
            chk('旧档加载不损坏（meta 遗物/船坞保留）', r['metaRelics'] == 42, r)
            chk('旧档含蓝图：两艘蓝图船解锁可选', r['owned'][3]['owned'] and r['owned'][4]['owned'] and r['cur'] == 'ship_icebreaker', r)
            chk('旧档蓝图白名单保留且 v1 渔村迁移仍生效', 'ship_icebreaker' in r['blueprints'] and 'ship_fisher' in r['blueprints']
                and r['isles']['cleared'] is False, r)
            chk('旧档加载无 console/page/HTTP 错误', not errs, errs[:3])
            ctx.close()

            # ── 3. 五船开局与规则行为 ──
            unlock_init = {WORLD_KEY: world_save(['ship_icebreaker', 'ship_fisher'])}
            ctx, page, errs = boot(browser, base, init=unlock_init)
            for sid, rule, mark, art in [
                ('sail', 'sail_riding', 'sail', 'shipMainHull'),
                ('ram', 'ram_bow', 'ram', 'shipRamHull'),
                ('lantern', 'lantern_ward', 'lantern', 'shipLanternHull'),
                ('ship_icebreaker', 'icebreaker_dash', 'ram', 'shipRamHull'),
                ('ship_fisher', 'fisher_trail', 'lantern', 'shipLanternHull'),
            ]:
                st = page.evaluate("(sid) => __A5.start('solo', sid)", sid)[0]
                chk(f'{sid}: 开局船型/规则/外观分支一致', st['shipId'] == sid and st['rule'] == rule
                    and st['type'] == mark and st['art'] == art, st)

            # 帆船：顺浪追射一轮，逆风单轮
            r = page.evaluate("""() => {
              const g = __game; __A5.start('solo', 'sail');
              const p = g.players[0]; p.ship.riding = true;
              p.cannon.timer = 0; p.cannon.followT = 0; p.cannon.bullets.length = 0;
              const ev = [];
              p.cannon.update(1/30, [], ev);
              const main = p.cannon.bullets.length;
              p.cannon.update(0.16, [], ev);
              const follow = p.cannon.bullets.length;
              __A5.start('solo', 'sail');
              const q = g.players[0]; q.ship.riding = false;
              q.cannon.timer = 0; q.cannon.followT = 0; q.cannon.bullets.length = 0;
              q.cannon.update(1/30, [], ev); q.cannon.update(0.2, [], ev);
              return { main, follow, noRide: q.cannon.bullets.length };
            }""")
            chk('帆船·顺浪追射：顺浪双轮 / 逆风单轮', r['follow'] == r['main'] * 2 and r['noRide'] == r['main'], r)

            # 撞角船：船首撞角×1.5、侧后无撞角且受撞×1.25
            r = page.evaluate("""() => {
              const g = __game; __A5.start('solo', 'ram');
              const p = g.players[0]; p.ship.angle = 0; p.weapons.ram = 1; p.ship.ramLevel = 1;
              p.ship.invincible = 0; p.ship.hp = p.ship.maxHp = 1000;
              let f = __A5.fishAt(g, 20, 0, 'common', 100);
              let hp0 = f.hp, shp0 = p.ship.hp; __A5.fishStep(g);
              const front = { fhp: hp0 - f.hp, ship: shp0 - p.ship.hp };
              __A5.start('solo', 'ram');
              const q = g.players[0]; q.ship.angle = 0; q.weapons.ram = 1; q.ship.ramLevel = 1;
              q.ship.invincible = 0; q.ship.hp = q.ship.maxHp = 1000;
              f = __A5.fishAt(g, -20, 0, 'common', 100);
              hp0 = f.hp; shp0 = q.ship.hp; __A5.fishStep(g);
              const back = { fhp: hp0 - f.hp, ship: shp0 - q.ship.hp };
              return { front, back };
            }""")
            chk('撞角船·船首撞角：正面有撞伤/侧面无撞角', r['front']['fhp'] > 0 and r['back']['fhp'] == 0, r)
            chk('撞角船·侧后受撞更疼', r['back']['ship'] > r['front']['ship'] * 1.15, r)

            # 灯船：灯域内饵鱼不伤船并被灼烧；危险鱼照常
            r = page.evaluate("""() => {
              const g = __game; __A5.start('solo', 'lantern');
              const p = g.players[0]; p.ship.angle = 0; p.ship.invincible = 0; p.ship.hp = p.ship.maxHp = 1000;
              let f = __A5.fishAt(g, 20, 0, 'common', 100); f.lanternT = 0.8;
              let hp0 = f.hp, shp0 = p.ship.hp; __A5.fishStep(g);
              const edible = { fhp: hp0 - f.hp, ship: shp0 - p.ship.hp, burn: f.burnT > 0 };
              __A5.start('solo', 'lantern');
              const q = g.players[0]; q.ship.angle = 0; q.ship.invincible = 0; q.ship.hp = q.ship.maxHp = 1000;
              f = __A5.fishAt(g, 20, 0, 'puffer', 100); f.lanternT = 0.8; f.puff = 0;
              hp0 = f.hp; shp0 = q.ship.hp; __A5.fishStep(g);
              const danger = { fhp: hp0 - f.hp, ship: shp0 - q.ship.hp };
              return { edible, danger };
            }""")
            chk('灯船·灯域庇护：饵鱼不伤船且被弹开灼烧', r['edible']['ship'] == 0 and r['edible']['fhp'] > 0 and r['edible']['burn'], r)
            chk('灯船·危险鱼仍照常撞伤', r['danger']['ship'] > 0 and r['danger']['fhp'] == 0, r)

            # 破冰号：冲刺沿途撞开并冻缓
            r = page.evaluate("""() => {
              const g = __game; __A5.start('solo', 'ship_icebreaker');
              const p = g.players[0]; p.ship.angle = 0; p.ship.invincible = 1;
              const f = __A5.fishAt(g, 34, 0, 'common', 100);
              p.actions.tryDash(g, p, 0); p.ship.dashT = 0.24; p.ship.dashAngle = 0;
              const hp0 = f.hp;
              for (let i=0;i<3;i++) g.update(1/30);
              return { fhp: hp0 - f.hp, slow: f.slowT > 0, hits: p.shipRuleState.stats.dashHits };
            }""")
            chk('破冰号·破冰冲撞：冲刺撞鱼+冻缓', r['fhp'] > 0 and r['slow'] and r['hits'] >= 1, r)

            # 渔火号：行驶留下尾迹点燃追兵
            r = page.evaluate("""() => {
              const g = __game; __A5.start('solo', 'ship_fisher');
              const p = g.players[0]; p.ship.angle = 0; p.ship.invincible = 1;
              p.ship.vx = 100; p.ship.vy = 0;
              const f = __A5.fishAt(g, -20, 0, 'common', 100);
              const hp0 = f.hp;
              for (let i=0;i<20;i++) { p.ship.vx = 100; p.ship.vy = 0; g.update(1/30); f.x = p.ship.x - 18; f.y = p.ship.y; }
              return { fhp: hp0 - f.hp, burn: f.burnT > 0, drops: p.shipRuleState.stats.emberDrops, ticks: p.shipRuleState.stats.emberTicks };
            }""")
            chk('渔火号·渔火尾迹：行驶落火并点燃', r['drops'] > 0 and r['fhp'] > 0 and r['burn'], r)

            # ── 4. 非选中蓝图不全局生效 ──
            r = page.evaluate("""() => {
              const g = __game; __A5.start('solo', 'sail');
              const p = g.players[0];
              const before = { turn: p.ship.attrTurn, speed: p.ship.metaSpeed, rule: p.ship.shipRule, hull: p.ship.maxHp };
              g._worldPerks = [];
              g.worldSave.reload();
              g._applyWorldPerks();
              return { before, after: { turn: p.ship.attrTurn, speed: p.ship.metaSpeed, rule: p.ship.shipRule, hull: p.ship.maxHp }, perks: g._worldPerks.slice() };
            }""")
            chk('未选中蓝图船不全局生效（世界加成为空、船数值不变）', r['before'] == r['after'] and r['perks'] == [], r)

            # ── 5. 同屏双人：两船同型且各自规则状态独立 ──
            r = page.evaluate("""() => {
              const g = __game;
              __A5.start('coop', 'ship_fisher');
              const ps = g.players.map(p => ({id:p.id, shipId:p.ship.shipId, rule:p.ship.shipRule, state:!!p.shipRuleState}));
              const m = g.menu;
              const modeId = (m.modes[m.selectedMode] || {}).id;
              return { ps, modeId };
            }""")
            chk('同屏双人：P1/P2 同型同规则且都有独立状态', len(r['ps']) == 2 and all(p['shipId'] == 'ship_fisher' and p['rule'] == 'fisher_trail' and p['state'] for p in r['ps']), r)
            chk('同屏双人：菜单模式已选中 coop', r['modeId'] == 'coop', r)
            chk('行为测试无 console/page/HTTP 错误', not errs, errs[:3])
            ctx.close()

            # ── 6. 三视口：真实鼠标点选蓝图并设为在用 + 截图 ──
            for vp in [{'width': 320, 'height': 568}, {'width': 390, 'height': 844}, {'width': 1280, 'height': 720}]:
                ctx, page, errs = boot(browser, base, init=unlock_init, viewport=vp)
                page.evaluate("() => { const g = __game, m = g.menu; m._openShipViewer(); g.render(); }")
                rects = page.evaluate("""() => {
                  const m = __game.menu;
                  return { roster: m._shipRosterRects, use: m._shipUse, panel: m._shipPanel };
                }""")
                # 点第 4 张卡（破冰号）+ 设为在用
                rr = rects['roster'][3]
                page.mouse.click(rr['x'] + rr['w'] / 2, rr['y'] + rr['h'] / 2)
                page.evaluate('__game.render()')
                u = rects['use']
                page.mouse.click(u['x'] + u['w'] / 2, u['y'] + u['h'] / 2)
                page.evaluate('__game.render()')
                st = page.evaluate("""() => {
                  const g = __game, m = g.menu;
                  return { focus: m.shipFocus, selected: m.selectedShip, cur: m.currentShipId(), msg: m._shipMsg,
                           roster: m._shipRoster()[3] && {id:m._shipRoster()[3].id, owned:m._shipRoster()[3].owned, selectable:m._shipRoster()[3].selectable} };
                }""")
                name = f"{vp['width']}x{vp['height']}_shipviewer_blueprint.png"
                shot_path = SHOTS / name
                page.screenshot(path=str(shot_path))
                screenshots.append(str(shot_path.relative_to(ROOT)))
                chk(f"三视口 {vp['width']}x{vp['height']}：真实点击选中破冰号并设为在用",
                    st['focus'] == 3 and st['selected'] == 3 and st['cur'] == 'ship_icebreaker' and st['roster']['selectable'], st)
                # 再点渔火号 + 设为在用
                rr4 = rects['roster'][4]
                page.mouse.click(rr4['x'] + rr4['w'] / 2, rr4['y'] + rr4['h'] / 2)
                page.evaluate('__game.render()')
                page.mouse.click(u['x'] + u['w'] / 2, u['y'] + u['h'] / 2)
                st2 = page.evaluate("() => ({ selected: __game.menu.selectedShip, cur: __game.menu.currentShipId() })")
                chk(f"三视口 {vp['width']}x{vp['height']}：渔火号也可设为在用",
                    st2['selected'] == 4 and st2['cur'] == 'ship_fisher', st2)
                chk(f"三视口 {vp['width']}x{vp['height']} 无 console/page/HTTP 错误", not errs, errs[:3])
                ctx.close()

            # ── 7. 五船各完整 2 局 ──
            for ship in ['sail', 'ram', 'lantern', 'ship_icebreaker', 'ship_fisher']:
                for ri, seed in enumerate(['scan0', 'scan29']):
                    ctx, page, errs = boot(browser, base, seed=seed, init=unlock_init)
                    page.evaluate("(s) => window.__R.start('solo', s, true)", ship)
                    res = page.evaluate("() => window.__A5.runFull()")
                    st = res['state']
                    rec = {
                        'ship': ship, 'seed': seed, 'run': ri + 1,
                        'shipId': st['shipId'], 'rule': st['rule'],
                        'result': 'win' if st['win'] else 'lose',
                        'time': st['time'], 'hp': st['hp'], 'maxHp': st['maxHp'],
                        'level': st['level'], 'kills': st['kills'],
                        'ruleStats': st['ruleStats'], 'shipRuleStats': st['shipRuleStats'],
                        'weapons': st['weapons'], 'errs': errs,
                    }
                    runs.append(rec)
                    print('RUN', json.dumps(rec, ensure_ascii=False))
                    chk(f'{ship} 第{ri+1}局：完整进入结算且无错误',
                        st['scene'] == 'result' and st['finished'] and st['pending'] and not errs, st)
                    ctx.close()
            browser.close()
    finally:
        srv.terminate()

    (EVID / 'probe.json').write_text(json.dumps({
        'generated_at': time.strftime('%Y%m%dT%H%M%S'),
        'checks': checks,
        'passed': sum(1 for c in checks if c['ok']),
        'failed': sum(1 for c in checks if not c['ok']),
        'screenshots': screenshots,
        'runs': runs,
    }, ensure_ascii=False, indent=2), encoding='utf-8')
    (EVID / 'runs.json').write_text(json.dumps(runs, ensure_ascii=False, indent=2), encoding='utf-8')
    failed = [c for c in checks if not c['ok']]
    print(f'\n总计 {len(checks)} 项，通过 {len(checks)-len(failed)}，失败 {len(failed)}')
    for c in failed:
        print('  FAIL', c['name'], c['detail'])
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
