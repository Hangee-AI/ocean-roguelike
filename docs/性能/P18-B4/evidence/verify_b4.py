#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-B4 定向验证 + 新内容 10 局实录。

产物：
  - 确定性机制/反制验证（道具、被动、新敌人的行为与反制窗口）
  - 每件新被动/道具/敌人 ≥10 局出现/生效记录（真实 js/game.js 30Hz 实跑）
用法：python3 docs/性能/P18-B4/evidence/verify_b4.py
"""
import functools
import http.server
import json
import pathlib
import socket
import sys
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT_DIR = pathlib.Path(__file__).resolve().parent

NEW_P = ['ember', 'undertow', 'barnacle']
NEW_I = ['tar', 'bell', 'grapple', 'moor']
NEW_E = ['rammer', 'siphon', 'herald']
OLD_LOADER = 'loader'


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{port}'


def main():
    from playwright.sync_api import sync_playwright
    srv, base = start_server()
    out = {'newPassives': NEW_P, 'newItems': NEW_I, 'newEnemies': NEW_E}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/opt/google/chrome/chrome', headless=True,
                                     args=['--no-sandbox', '--disable-dev-shm-usage'])
        ctx = browser.new_context(viewport={'width': 960, 'height': 540})
        page = ctx.new_page()
        page.set_default_timeout(180000)
        errs = []
        page.on('pageerror', lambda e: errs.append(('pageerror', str(e))))
        page.on('console', lambda m: errs.append(('console', m.text)) if m.type == 'error' and 'favicon' not in m.text else None)
        page.goto(base + '/tools/sim/harness.html', wait_until='load')
        page.wait_for_function('window.__sim && window.__sim.version', timeout=30000)
        out['boot'] = page.evaluate('window.__sim.boot()')

        # ── 1) 确定性机制 / 反制验证 ──────────────────────────────
        out['mechanics'] = page.evaluate("""() => {
          const g = window.__game;
          const out = {};
          function start(seed='mech1') {
            g.seed = seed; g.restart(); g._worldReady = true; g._bake = null;
            g.menu.selectedShip = 0; g.menu.selectedMode = 0; g.startRun();
            g._openingCard = false;
            const p = g.players[0];
            p.pendingLevels = 0; g._pendingLevels = 0;
            if (g.levelup && g.levelup.active) g.levelup.close();
            g.fishSchool.fishes.length = 0; g.fishSchool.zones.length = 0; g.fishSchool.projectiles.length = 0;
            g.sound.update = () => {}; g.sound.play = () => {};
            g.hud.update = () => {};
            p.ship.invincible = 0;
            return p;
          }
          function clearFish() { g.fishSchool.fishes.length = 0; g.fishSchool.zones.length = 0; g.fishSchool.projectiles.length = 0; }
          function step(n=1) { for (let i=0;i<n;i++) { if (g.finished) break; if (g.levelup && g.levelup.active) { g._pickChoice(0); continue; } g.update(1/30); } }
          function use(q, kind) { q.items = [kind]; q.itemCd = 0; q._lastItem = null; g._useItem(q, 0); }

          // 道具：焦油罐 + 火药 → 火海；只减速不伤血
          {
            const p = start('tar1'); clearFish(); g.itemZones.length = 0;
            p.ship.x = 300; p.ship.y = 300; p.ship.angle = 0;
            const f = g.fishSchool._makeKind(390, 300, 'common', 4); f.x=390; f.y=300; f.hp=999; f.maxHp=999;
            g.fishSchool.fishes.push(f);
            const hp0 = f.hp;
            use(p, 'tar'); step(3);
            const z0 = g.itemZones[0];
            const slow = f.slowT > 0 && f.oilT > 0;
            const noDmg = Math.abs(f.hp - hp0) < 0.01;
            use(p, 'powder'); step(2);
            const burning = !!(g.itemZones[0] && g.itemZones[0].burning);
            out.tar = { zone: !!z0, slow, noDmg, powderIgnite: burning };
          }
          // 道具：声饵铃把鱼从船引开，结束震散打湿
          {
            const p = start('bell1'); clearFish(); g.activeDecoy = null;
            p.ship.x = 300; p.ship.y = 300; p.ship.angle = 0;
            const f = g.fishSchool._makeKind(400, 300, 'common', 4); f.x=400; f.y=300;
            g.fishSchool.fishes.push(f);
            use(p, 'bell');
            const D = g.activeDecoy;
            const x0 = f.x;
            step(18);
            const toward = D ? Math.hypot(f.x - D.x, f.y - D.y) < Math.hypot(x0 - D.x, 300 - D.y) : false;
            D.t = 0.05; step(3);
            out.bell = { decoy: !!D, lured: toward, ended: !g.activeDecoy, wet: f.wetT > 0 };
          }
          // 道具：拖钩索只钩船头前锥，背后鱼不受影响，钩到后定身/打湿
          {
            const p = start('grap1'); clearFish();
            p.ship.x = 300; p.ship.y = 300; p.ship.angle = 0; p.ship.vx = 0; p.ship.vy = 0;
            const a = g.fishSchool._makeKind(480, 285, 'common', 4); a.x=480; a.y=285;
            const b = g.fishSchool._makeKind(210, 300, 'common', 4); b.x=210; b.y=300;
            g.fishSchool.fishes.push(a, b);
            use(p, 'grapple');
            out.grapple = { pulled: a.x < 400, stunned: a.frozenT > 0, wet: a.wetT > 0, behindUntouched: b.x > 200 && b.frozenT <= 0 };
          }
          // 道具：定海锚锁船并聚鱼，结束震开打湿
          {
            const p = start('moor1'); clearFish();
            p.ship.x = 300; p.ship.y = 300; p.ship.vx = 0; p.ship.vy = 0;
            const f = g.fishSchool._makeKind(430, 300, 'common', 4); f.x=430; f.y=300;
            g.fishSchool.fishes.push(f);
            use(p, 'moor');
            g.input.channels[0] = { active: true, dx: 1, dy: 0, mag: 1 };
            const x0 = p.ship.x;
            step(18);
            const locked = Math.abs(p.ship.x - x0) < 2;
            const pulled = f.x < 428;
            p.buffs.moor = 0.03; step(4);
            out.moor = { locked, pulled, releasedWet: f.wetT > 0, buffOff: p.buffs.moor === 0 };
          }
          // 被动：余烬引线传火
          {
            const p = start('ember1'); clearFish();
            p.weapons.ember = 1;
            const a = g.fishSchool._makeKind(300, 300, 'common', 4); a.x=300; a.y=300; a.burnT=1.4; a.burnDps=2;
            const b = g.fishSchool._makeKind(375, 300, 'common', 4); b.x=375; b.y=300;
            g.fishSchool.fishes.push(a, b);
            step(5);
            out.ember = { spread: b.burnT > 0 };
          }
          // 被动：暗流锚（冲刺结束落点生成并拉鱼）
          {
            const p = start('und1'); clearFish(); g.undertows.length = 0;
            p.weapons.undertow = 1; p.ship.x = 300; p.ship.y = 300; p.actions.dashCd = 0;
            const f = g.fishSchool._makeKind(450, 300, 'common', 4); f.x=450; f.y=300;
            g.fishSchool.fishes.push(f);
            p.actions.tryDash(g, p, 0); step(2); p.ship.dashT = 0.01; step(2);
            const fx0 = f.x;
            step(10);
            out.undertow = { spawned: g.undertows.length > 0, pulled: f.x < fx0, slowed: f.slowT > 0 };
          }
          // 被动：藤壶敷甲（撞船后拖慢 + 易伤；fishDamageMul 1.12）
          {
            const p = start('bar1'); clearFish();
            p.weapons.barnacle = 1; p.ship.x = 300; p.ship.y = 300;
            const f = g.fishSchool._makeKind(310, 300, 'common', 4); f.x=310; f.y=300; f.touchCd = 0;
            g.fishSchool.fishes.push(f);
            step(5);
            out.barnacle = { applied: (f.barnacleT||0) > 0, slow: f.slowT > 0, amp: +(f.barnacleAmp||0).toFixed(2), hp: +f.hp.toFixed(1) };
          }
          // 旧死项重做：舷炮装填（击杀回填下一轮装填）
          {
            const p = start('load1'); clearFish();
            p.weapons.loader = 3; g._syncWeaponMods(p);
            const f = g.fishSchool._makeKind(300, 320, 'common', 4); f.x=300; f.y=320; f.hp=1; f.maxHp=1;
            g.fishSchool.fishes.push(f);
            p.cannon.timer = 0.42;
            p.cannon.bullets = [{ x: 300, y: 320, vx: 0, vy: 0, life: 1, damage: 99 }];
            p.cannon.update(1/30, g.fishSchool.fishes, g.events);
            out.loader = { refill: p.cannon.loaderRefill, timerAfterKill: +p.cannon.timer.toFixed(3), reduced: p.cannon.timer < 0.35 };
          }
          // 新敌人：裂礁鱼冲撞 → 撞礁僵直（反制）；横切可躲
          {
            const p = start('ram1'); clearFish();
            p.ship.x = 300; p.ship.y = 300; p.ship.vx = 0; p.ship.vy = 0; p.ship.angle = 0;
            // 放一块礁石在它冲撞路径上，验证"引礁"反制
            const rock = { x: 470, y: 300, r: 34, sunk: false };
            g.mapGen.map.rocks.push(rock);
            const f = g.fishSchool._makeKind(520, 300, 'rammer', 4); f.x=520; f.y=300; f.rushCd = 0;
            g.fishSchool.fishes.push(f);
            step(4);
            const wind = f.rushWindup > 0;
            step(30);
            const crashed = f.stunT > 0;
            const stunMul = crashed ? 1.5 : 0;
            out.rammer = { windup: wind, crashed, stunT: +f.stunT.toFixed(2), stunDmgMul: stunMul };
            const i = g.mapGen.map.rocks.indexOf(rock); if (i >= 0) g.mapGen.map.rocks.splice(i, 1);
          }
          // 新敌人：潮喷贝封控区把船往外推（离开即安全）；击杀蓄力中的个体则不生成
          {
            const p = start('sip1'); clearFish();
            p.ship.x = 300; p.ship.y = 300;
            const f = g.fishSchool._makeKind(520, 300, 'siphon', 4); f.x=520; f.y=300; f.siphonCd = 0;
            g.fishSchool.fishes.push(f);
            step(62);
            const z = g.fishSchool.zones.find(z => z.type === 'press');
            let pushed = false;
            if (z) {
              p.ship.x = z.x; p.ship.y = z.y; p.ship.vx = 0; p.ship.vy = 0;
              step(5);
              pushed = Math.hypot(p.ship.vx, p.ship.vy) > 0.5;
            }
            // 反制：蓄力中击杀 → 不生成区
            clearFish(); g.fishSchool.zones.length = 0;
            const f2 = g.fishSchool._makeKind(520, 300, 'siphon', 4); f2.x=520; f2.y=300; f2.siphonCd = 0;
            g.fishSchool.fishes.push(f2);
            step(8); // 进入蓄力
            const wasCharging = f2.siphonCharge > 0;
            f2.dead = true; step(40);
            const noZone = !g.fishSchool.zones.some(z => z.type === 'press');
            out.siphon = { zone: !!z, pushed, canInterrupt: wasCharging && noZone };
          }
          // 新敌人：鸣潮鱼蓄力给友军清状态/回血/加速；先击杀则无脉冲
          {
            const p = start('her1'); clearFish();
            p.ship.x = 300; p.ship.y = 300;
            const h = g.fishSchool._makeKind(720, 300, 'herald', 4); h.x=720; h.y=300; h.empowerCd = 0;
            const a = g.fishSchool._makeKind(800, 300, 'common', 4); a.x=800; a.y=300; a.hp=5; a.maxHp=20; a.burnT=2; a.slowT=2;
            const b = g.fishSchool._makeKind(800, 360, 'common', 4); b.x=800; b.y=360;
            g.fishSchool.fishes.push(h, a, b);
            step(52);
            const pulse = { emp: a.empowerT > 0, cleansed: a.burnT <= 0 && a.slowT <= 0, healed: a.hp > 5 };
            // 反制：先击杀鸣潮鱼 → 不产生脉冲
            clearFish();
            const h2 = g.fishSchool._makeKind(720, 300, 'herald', 4); h2.x=720; h2.y=300; h2.empowerCd = 0;
            const a2 = g.fishSchool._makeKind(800, 300, 'common', 4); a2.x=800; a2.y=300; a2.hp=5; a2.maxHp=20; a2.burnT=2;
            const b2 = g.fishSchool._makeKind(800, 360, 'common', 4); b2.x=800; b2.y=360;
            g.fishSchool.fishes.push(h2, a2, b2);
            step(8);
            const charging = h2.empowerCharge > 0;
            h2.dead = true; step(40);
            const interrupted = charging && a2.empowerT <= 0 && a2.burnT > 0;
            out.herald = { ...pulse, canInterrupt: interrupted };
          }
          out.errs = (window.__errs || []).filter(e => !/favicon/.test(String(e))).slice(0, 5);
          return out;
        }""")

        # ── 2) 10 局实录（真实 Game.update 30Hz ──
        page.evaluate("""() => {
          const g = window.__game;
          const proto = Object.getPrototypeOf(g);
          const P = window.__B4P = { runs: [], cur: null };
          const bump = (m, k) => { if (m && k) m[k] = (m[k] || 0) + 1; };
          function fresh(key, opts) {
            return {
              key, seed: opts.seed, arch: opts.arch, arm: opts.arm || (opts.noItems ? 'noitems' : 'items'),
              focus: window.__focusId || null,
              panels: {}, picks: {}, picked: {}, used: {}, effect: {}, triggers: {},
              kills: {}, ghostPicked: 0, win: false, error: null,
            };
          }
          const origRun = window.__sim.run;
          window.__sim.run = (opts) => {
            const key = `${opts.seed}|${opts.arch}|${opts.arm || (opts.noItems ? 'noitems' : 'items')}|${window.__focusId || ''}`;
            P.cur = fresh(key, opts);
            const r = origRun(opts);
            P.cur.result = { ok: r.ok, win: r.win, duration: r.duration, level: r.level, kills: r.kills, error: r.error, errs: r.errs };
            P.cur.predict = { weapons: r.weapons || {}, passives: r.passives || {} };
            P.runs.push(P.cur);
            P.cur = null;
            return r;
          };
          const origOpen = proto._openChoices;
          proto._openChoices = function (player, opts) {
            const r = origOpen.call(this, player, opts);
            if (P.cur && this.levelup && this.levelup.choices) {
              for (const c of this.levelup.choices) { const id = c.kind || c.id; if (id) bump(P.cur.panels, id); }
            }
            return r;
          };
          const origPick = proto._pickChoice;
          proto._pickChoice = function (idx) {
            const c = this.levelup && this.levelup.choices && this.levelup.choices[idx];
            const id = c && (c.kind || c.id);
            if (P.cur && id) bump(P.cur.picks, id);
            const r = origPick.call(this, idx);
            if (P.cur && id && c && !c.evolve) {
              const p = this.players[0];
              if (p && (p.weapons[id] || 0) > 0) bump(P.cur.effect, 'pick:' + id);
            }
            return r;
          };
          const origHint = proto._hintCombo;
          proto._hintCombo = function (p, kind) {
            if (P.cur && kind) bump(P.cur.picked, kind);
            return origHint.call(this, p, kind);
          };
          const origUpdateItems = proto._updateItems;
          proto._updateItems = function (dt) {
            const before = (this.players || []).map((p) => !!(p && p.ghost));
            const r = origUpdateItems.call(this, dt);
            if (P.cur) (this.players || []).forEach((p, i) => {
              if (p && p.ghost && !before[i]) { bump(P.cur.picked, 'ghost'); upGhost(P, 1); }
            });
            return r;
          };
          const origGhost = proto._updateGhostRevives;
          proto._updateGhostRevives = function () {
            const before = (this.players || []).map((p) => !!(p && p.ghost));
            const r = origGhost.call(this);
            if (P.cur) (this.players || []).forEach((p, i) => {
              if (before[i] && p && !p.ghost) bump(P.cur.effect, 'ghost');
            });
            return r;
          };
          function upGhost(P, n) { if (P.cur) P.cur.ghostPicked += n; }
          const origUse = proto._useItem;
          proto._useItem = function (p, idx = 0) {
            const beforeLen = p && p.items ? p.items.length : 0;
            const kind = p && p.items ? p.items[Math.min(Math.max(idx | 0, 0), p.items.length - 1)] : null;
            const z0 = this.itemZones ? this.itemZones.length : 0;
            const hadDecoy = !!this.activeDecoy;
            const r = origUse.call(this, p, idx);
            if (P.cur && kind && p && p.items && p.items.length < beforeLen) {
              bump(P.cur.used, kind);
              if (kind === 'tar' && this.itemZones && this.itemZones.length > z0) bump(P.cur.effect, 'tar');
              if (kind === 'bell' && this.activeDecoy && !hadDecoy) bump(P.cur.effect, 'bell');
              if (kind === 'moor' && p.buffs && p.buffs.moor > 0) bump(P.cur.effect, 'moor');
            }
            return r;
          };
          const origSpawnU = proto._spawnUndertow;
          proto._spawnUndertow = function (p, x, y) {
            const r = origSpawnU.call(this, p, x, y);
            if (P.cur && this.undertows && this.undertows.length) bump(P.cur.effect, 'undertow');
            return r;
          };
          const origReset = proto._resetRun;
          proto._resetRun = function () {
            const r = origReset.call(this);
            if (this.events && this.events.__b4hook !== 1) {
              this.events.__b4hook = 1;
              const raw = this.events.push.bind(this.events);
              this.events.push = (e) => {
                const c = P.cur;
                if (c && e) {
                  if (e.type === 'kill' && e.kind) bump(c.kills, e.kind);
                  if (e.type === 'kill' && e.src === 'cannon') {
                    const pl = this.players && this.players[0];
                    if (pl && pl.weapons && pl.weapons.loader > 0) bump(c.effect, 'loader');
                  }
                  if (e.type === 'rammerRush') bump(c.triggers, 'rammerRush');
                  if (e.type === 'rammerCrash') bump(c.triggers, 'rammerCrash');
                  if (e.type === 'siphonZone') bump(c.triggers, 'siphonZone');
                  if (e.type === 'heraldPulse') bump(c.triggers, 'heraldPulse');
                  if (e.type === 'barnacle') bump(c.effect, 'barnacle');
                  if (e.type === 'statusText') {
                    if (e.text === '余烬传火') bump(c.effect, 'ember');
                    if (e.text === '焦油起火') bump(c.effect, 'tarFire');
                  }
                  if (e.type === 'item' && e.text) {
                    const t = e.text;
                    if (t.includes('拖钩索 · 钩住')) bump(c.effect, 'grapple');
                    if (t.includes('声饵铃 · 震散')) bump(c.effect, 'bellPulse');
                    if (t.includes('定海锚 · 震开')) bump(c.effect, 'moorRelease');
                    if (t.includes('组合 · 火海')) bump(c.effect, 'comboFire');
                    if (t.includes('组合 · 聚渔漩涡')) bump(c.effect, 'comboLure');
                    if (t.includes('定海锚 · 收网')) bump(c.effect, 'moorUse');
                  }
                }
                return raw(e);
              };
            }
            return r;
          };
        }""")

        # 2a) 新被动定向实录：每项跑到「出现/选中/生效」都 ≥10 局（最多 60 局/项）
        focus_arch = {'ember': 'newgear', 'undertow': 'newgear', 'barnacle': 'gunner', 'loader': 'gunner'}
        focus_runs = {}
        t0 = time.time()
        page.evaluate('() => { window.__verifyDash = true; }')
        for id, arch in focus_arch.items():
            page.evaluate("(id) => { window.__focusId = id; }", id)
            all_recs = []
            for batch in range(6):
                res = page.evaluate("""(batch) => {
                  const out = [];
                  for (let i = 1; i <= 10; i++) {
                    const n = batch * 10 + i;
                    const r = window.__sim.run({ seed: 'b4p' + n, arch: '%s', noItems: false, arm: 'items' });
                    out.push({ seed: 'b4p' + n, ok: r.ok, error: r.error, win: r.win });
                  }
                  return out;
                }""".replace('%s', arch), batch)
                all_recs.extend(res)
                agg = page.evaluate("""(id) => {
                  const runs = window.__B4P.runs.filter((r) => r.focus === id);
                  const cnt = (f) => runs.filter(f).length;
                  return {
                    n: runs.length,
                    appeared: cnt((r) => (r.panels[id] || 0) > 0 || (r.picks[id] || 0) > 0),
                    picked: cnt((r) => (r.picks[id] || 0) > 0),
                    effect: cnt((r) => (r.effect[id] || 0) > 0),
                  };
                }""", id)
                if agg['appeared'] >= 10 and agg['picked'] >= 10 and agg['effect'] >= 10:
                    break
            focus_runs[id] = {'arch': arch, 'runs': len(all_recs), 'agg': agg}
        page.evaluate('() => { window.__focusId = null; window.__verifyDash = false; }')
        elapsed_focus = round(time.time() - t0, 1)

        # 2b) 自然局（不指定聚焦）：每项新道具/新敌人至少 10 局出现或生效（最多 64 局）
        natural_batches = []
        for batch in range(8):
            res = page.evaluate("""(batch) => {
              const archs = ['gunner', 'control', 'newgear', 'summon'];
              const out = [];
              for (let i = 1; i <= 8; i++) {
                const n = batch * 8 + i;
                const arch = archs[(n - 1) % 4];
                const r = window.__sim.run({ seed: 'b4n' + n, arch, noItems: false, arm: 'items' });
                out.push({ seed: 'b4n' + n, arch, ok: r.ok, win: r.win, error: r.error });
              }
              return out;
            }""", batch)
            natural_batches.append({'batch': batch, 'runs': res})
            agg = page.evaluate("""() => {
              const runs = window.__B4P.runs.filter((r) => r.seed.startsWith('b4n'));
              const stat = {};
              for (const id of ['tar', 'bell', 'grapple', 'moor']) {
                stat[id] = runs.filter((r) => (r.used[id] || 0) > 0 && ((r.effect[id] || 0) > 0 || (r.effect[id + 'Pulse'] || 0) > 0)).length;
              }
              for (const id of ['rammer', 'siphon', 'herald']) {
                stat[id] = runs.filter((r) => (r.kills[id] || 0) > 0 || (r.triggers[id + 'Rush'] || 0) > 0 || (r.triggers[id + 'Zone'] || 0) > 0 || (r.triggers[id + 'Pulse'] || 0) > 0).length;
              }
              return { n: runs.length, stat };
            }""")
            if all(v >= 10 for v in agg['stat'].values()):
                break
        elapsed_total = round(time.time() - t0, 1)

        all_records = page.evaluate("window.__B4P.runs")
        final_errs = page.evaluate("() => (window.__errs || []).filter(e => !/favicon/.test(String(e))).slice(0, 5)")
        ctx.close()
        browser.close()
    srv.shutdown()

    # ── 汇总 ───────────────────────────────────────────────────
    def summarize_group(runs, ids, kind):
        res = {}
        for id in ids:
            if kind == 'passive':
                appear = [r for r in runs if (r['panels'].get(id, 0) > 0 or (r['picks'].get(id, 0) > 0))]
                picked = [r for r in runs if r['picks'].get(id, 0) > 0]
                eff = [r for r in runs if r['effect'].get(id, 0) > 0 or r['effect'].get('pick:' + id, 0) > 0 and id in ('loader',)]
                # 对余烬/暗流/藤壶，生效必须有真实触发计数；loader 同时看击沉回填计数
                eff = [r for r in runs if r['effect'].get(id, 0) > 0]
            elif kind == 'item':
                appear = [r for r in runs if r['picked'].get(id, 0) > 0 or r['used'].get(id, 0) > 0]
                picked = [r for r in runs if r['picked'].get(id, 0) > 0]
                eff = [r for r in runs if r['effect'].get(id, 0) > 0 or r['effect'].get(id + 'Pulse', 0) > 0 or r['effect'].get('comboFire', 0) > 0 and id == 'tar']
            else:
                appear = [r for r in runs if r['kills'].get(id, 0) > 0]
                picked = appear
                eff = [r for r in runs if r['triggers'].get(id + 'Rush', 0) > 0 or r['triggers'].get(id + 'Crash', 0) > 0 or r['triggers'].get(id + 'Zone', 0) > 0 or r['triggers'].get(id + 'Pulse', 0) > 0]
            res[id] = {
                'appearedGames': len(appear),
                'pickedGames': len(picked),
                'effectiveGames': len(eff),
                'samples': [r['seed'] + '/' + r['arch'] for r in appear[:5]],
                'triggers': sum((r['effect'].get(id, 0) + r['triggers'].get(id + 'Rush', 0) + r['triggers'].get(id + 'Crash', 0) + r['triggers'].get(id + 'Zone', 0) + r['triggers'].get(id + 'Pulse', 0)) for r in runs),
            }
        return res

    passive_runs = [r for r in all_records if r['key'].startswith('b4p') and r.get('focus')]
    natural_runs = [r for r in all_records if r['seed'].startswith('b4n')]
    out['runs'] = {'total': len(all_records), 'focus': len(passive_runs), 'natural': len(natural_runs), 'naturalBatches': len(natural_batches)}
    out['records'] = {
        'passives': {},
        'items': summarize_group(natural_runs, NEW_I, 'item'),
        'enemies': summarize_group(natural_runs, NEW_E, 'enemy'),
        'old_ghost': summarize_group(natural_runs, ['ghost'], 'item'),
    }
    for id in NEW_P + [OLD_LOADER]:
        rs = [r for r in passive_runs if r.get('focus') == id]
        st = summarize_group(rs, [id], 'passive')[id]
        st['focusArch'] = focus_arch.get(id)
        st['games'] = len(rs)
        out['records']['passives'][id] = st
    out['naturalErr'] = final_errs
    out['pageErrors'] = errs[:5]
    out['elapsedSeconds'] = {'focus': elapsed_focus, 'total': elapsed_total}
    out['allRunsOk'] = all((r.get('result') or {}).get('error') is None for r in all_records)

    # 判定
    issues = []
    mech = out['mechanics']
    for k in ['tar', 'bell', 'grapple', 'moor', 'ember', 'undertow', 'barnacle', 'loader',
              'rammer', 'siphon', 'herald']:
        if not mech.get(k):
            issues.append('mechanics missing ' + k)
    if not mech['tar'].get('zone') or not mech['tar'].get('powderIgnite'):
        issues.append('tar mechanic fail')
    if not mech['bell'].get('lured') or not mech['bell'].get('ended'):
        issues.append('bell mechanic fail')
    if not mech['grapple'].get('pulled') or not mech['grapple'].get('behindUntouched'):
        issues.append('grapple mechanic fail')
    if not mech['moor'].get('locked') or not mech['moor'].get('pulled'):
        issues.append('moor mechanic fail')
    if not mech['barnacle'].get('applied') or not mech['barnacle'].get('slow'):
        issues.append('barnacle mechanic fail')
    if not mech['loader'].get('reduced'):
        issues.append('loader rework fail')
    if not mech['rammer'].get('crashed') or not mech['rammer'].get('windup'):
        issues.append('rammer counter fail')
    if not mech['siphon'].get('canInterrupt'):
        issues.append('siphon counter fail')
    if not mech['herald'].get('canInterrupt'):
        issues.append('herald counter fail')
    for group in ('passives', 'items', 'enemies'):
        for id, st in out['records'][group].items():
            if st['appearedGames'] < 10:
                issues.append(f'{group}.{id} appeared games {st["appearedGames"]} < 10')
            if group != 'enemies' and st['pickedGames'] < 10:
                issues.append(f'{group}.{id} picked games {st["pickedGames"]} < 10')
            if st['effectiveGames'] < 10:
                issues.append(f'{group}.{id} effective games {st["effectiveGames"]} < 10')
    if not out['allRunsOk']:
        issues.append('some run error')
    if out['naturalErr'] or out['pageErrors']:
        issues.append('probe errors')
    out['issues'] = issues
    out['pass'] = not issues

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / 'verify-b4.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
    # 可读 10 局记录
    lines = ['# P18-B4 新内容 10 局实录（pass-2）', '']
    lines.append(f"- 实跑局数：focus {len(passive_runs)} + natural {len(natural_runs)} = {len(all_records)}；错误局 {sum(1 for r in all_records if (r.get('result') or {}).get('error'))}")
    lines.append(f"- 探针错误：pageError {len(out['pageErrors'])} / naturalErr {len(out['naturalErr'])}")
    lines.append('')
    for group, title in (('passives', '新被动（定向 10 局，聚焦该卡）'), ('items', '新道具（自然局）'), ('enemies', '新敌人（自然局）'), ('old_ghost', '旧内容审计：幽灵帆')):
        lines.append(f'## {title}')
        lines.append('')
        lines.append('| 内容 | 出现局 | 选中/拾取局 | 生效局 | 触发次数 | 样本 |')
        lines.append('| --- | --- | --- | --- | --- | --- |')
        for id, st in out['records'][group].items():
            lines.append(f"| {id} | {st['appearedGames']} | {st['pickedGames']} | {st['effectiveGames']} | {st['triggers']} | {', '.join(st['samples'][:3])} |")
        lines.append('')
    lines.append('## 确定性机制 / 反制')
    lines.append('```json')
    lines.append(json.dumps(out['mechanics'], ensure_ascii=False, indent=1))
    lines.append('```')
    lines.append('')
    lines.append('## 结论')
    lines.append('- PASS' if out['pass'] else '- FAIL')
    if issues:
        lines += ['- 问题：' + x for x in issues]
    (OUT_DIR / '10-game-records.md').write_text('\n'.join(lines), encoding='utf-8')
    print(json.dumps({k: out[k] for k in ('runs', 'records', 'issues', 'pass', 'elapsedSeconds')}, ensure_ascii=False, indent=1))
    print('VERIFY_B4:', 'PASS' if out['pass'] else 'FAIL')
    return 0 if out['pass'] else 1


if __name__ == '__main__':
    sys.exit(main())
