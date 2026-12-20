#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q09 质量返修定向验证：船/契约/道具/事件。"""
import functools, http.server, json, pathlib, socket, sys, threading

ROOT = pathlib.Path(sys.argv[1]).resolve()
OUT = sys.argv[2] if len(sys.argv) > 2 else ""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class QS(http.server.ThreadingHTTPServer):
    def handle_error(self, *a): pass

def start_server():
    for _ in range(30):
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
        h = functools.partial(Quiet, directory=str(ROOT))
        srv = QS(("127.0.0.1", port), h)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv, f"http://127.0.0.1:{port}"
    raise RuntimeError("no port")

def launch(pw):
    for p in ("/usr/bin/google-chrome", "/usr/local/bin/chromium", "/usr/local/bin/google-chrome", "/opt/google/chrome/chrome"):
        try: return pw.chromium.launch(executable_path=p, headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        except Exception: pass
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])

def main():
    srv, base = start_server()
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b = launch(pw)
        ctx = b.new_context(viewport={"width": 960, "height": 540})
        page = ctx.new_page(); page.set_default_timeout(120000)
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
        res = page.evaluate("""async () => {
          const g = window.__game; g.running = false;
          const CFG = (await import('/js/config.js')).CONFIG;
          const CD = await import('/js/codexdata.js');
          const CT = await import('/js/content.js');
          const W = CFG.weapons;
          g.menu.showCodex = false;
          g.menu.selectedMode = Math.max(0, g.menu.modes.findIndex(m => m.id === 'solo'));
          g.menu.selectedShip = 0;
          g.startRun();
          if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
          g._openingCard = true;
          const p = g.players[0];
          if (g.levelup && g.levelup.active) g.levelup.close();
          p.pendingLevels = 0;
          const map = g.mapGen.map;
          p.ship.x = 400; p.ship.y = 400; p.ship.angle = 0; p.ship.vx = 0; p.ship.vy = 0;
          p.ship.invincible = 999;
          const clear = () => { g.fishSchool.fishes.length = 0; g.fishSchool.zones.length = 0; g.itemZones.length = 0; g.events.length = 0; };
          const mk = (x,y,kind='common',hp=9999) => { const f = g.fishSchool._makeKind(x,y,kind,0); f.x=x; f.y=y; f.hp=hp; f.maxHp=hp; f.speedK=0; f.wander=0; return f; };
          const step = (n) => { for (let i=0;i<n;i++){ if (g.levelup && g.levelup.active) g.levelup.close(); g.update(1/30); } };
          const use = (kind) => { p.items = [kind]; p.itemCd = 0; g._useItem(p, 0); };

          // ---------- 1) 船：蓝图锁 + 规则不同 ----------
          const ships = {};
          try { g.meta._load(); } catch (e) {}
          ships.rules = (CFG.ships || []).map(s => ({ id: s.id, rule: s.rule, feature: s.feature, blueprint: s.blueprint || null }));
          ships.ruleUnique = new Set(ships.rules.map(s => s.rule)).size === ships.rules.length;
          ships.featureAll = ships.rules.every(s => !!s.feature);
          // 清掉世界档图纸
          try {
            g.worldSave.data.blueprints = [];
            g.worldSave.save(); g.worldSave.reload();
            g.menu._shipRosterCache = null;
          } catch (e) {}
          ships.lockedSetFalse = g.meta.setShip('ship_icebreaker') === false;
          ships.lockedFallback = g.meta.shipId() === 'sail';
          // 授予图纸后可设
          try {
            g.worldSave.data.blueprints = ['ship_icebreaker'];
            g.worldSave.save(); g.worldSave.reload();
            g.menu._shipRosterCache = null;
          } catch (e) {}
          ships.unlockedSetTrue = g.meta.setShip('ship_icebreaker') === true;
          ships.unlockedId = g.meta.shipId();
          g.meta.setShip('sail');

          // ---------- 2) 契约：8 改造 + 3 契约；静海覆盖全部主动武器 ----------
          const contracts = {
            list: Object.keys(CD.HULL_MOD_ORDER ? {} : {}),
            hullmods: CD.HULL_MOD_ORDER.map(id => ({ id, name: CD.HULL_MODS[id].name, rule: CD.HULL_MODS[id].rule, card: CD.HULL_MODS[id].card })),
            contracts: null,
          };
          try {
            const mod = await import('/js/contracts.js');
            contracts.contracts = mod.CONTRACT_ORDER.map(id => {
              const d = mod.CONTRACTS[id];
              return { id, name: d.name, rule: d.rule, cost: d.cost, benefit: d.benefit, refuse: d.refuse, offerAt: d.offerAt };
            });
          } catch (e) { contracts.err = String(e); }
          contracts.wrapped = g.contracts ? g.contracts.wrappedWeapons() : [];
          const passiveSet = new Set(CFG.buildFocus.passives || []);
          const expectKeys = CD.WEAPON_ORDER.filter(id => !passiveSet.has(id)).map(id => id === 'broadside' ? 'cannon' : id);
          contracts.allWeaponsWrapped = expectKeys.every(k => contracts.wrapped.includes(k)) && contracts.wrapped.length === expectKeys.length;

          // ---------- 3) 道具：10 件重做的可见触发/规则 ----------
          const items = {};
          // repair
          clear(); p.ship.hp = 40; p.ship.maxHp = 100; p.ship.invincible = 0;
          use('repair');
          items.repair = { hp: Math.round(p.ship.hp), invincible: +(p.ship.invincible||0).toFixed(2) };
          // sail wake
          clear(); p.ship.x = 400; p.ship.y = 400; p.ship.invincible = 999;
          const fs1 = mk(430, 400); g.fishSchool.fishes.push(fs1);
          use('sail'); step(10);
          items.sail = { wakeZones: g.itemZones.filter(z => z.type === 'sailWake').length, fishSlow: +(fs1.slowT||0).toFixed(2) };
          // powder pulse
          clear(); p.ship.x = 400; p.ship.y = 400; p.ship.invincible = 999;
          const fp1 = mk(450, 400); g.fishSchool.fishes.push(fp1);
          use('powder'); const px0 = fp1.x; step(50);
          items.powder = { moved: +(fp1.x - px0).toFixed(1), scared: +(fp1.scared||0).toFixed(2) };
          // ghost burst
          clear(); p.ship.x = 400; p.ship.y = 400; p.ship.hp = 20; p.ship.maxHp = 100; p.ship.invincible = 0; p.ghost = true;
          const fg1 = mk(430, 400); g.fishSchool.fishes.push(fg1); const gx0 = fg1.x;
          step(1);
          items.ghost = { triggered: p.ghost === false, invincible: +(p.ship.invincible||0).toFixed(1), moved: +(fg1.x - gx0).toFixed(1) };
          p.ship.hp = 100; p.ship.invincible = 999;
          // light
          clear(); p.ship.x = 400; p.ship.y = 400; p.ship.invincible = 999;
          const fl1 = mk(520, 400); g.fishSchool.fishes.push(fl1);
          use('light');
          items.light = { slow: +(fl1.slowT||0).toFixed(2), scared: +(fl1.scared||0).toFixed(2) };
          // cloak
          clear(); p.ship.x = 400; p.ship.y = 400; p.ship.invincible = 999;
          const fc1 = mk(450, 400); g.fishSchool.fishes.push(fc1);
          use('cloak');
          items.cloak = { scared: +(fc1.scared||0).toFixed(2), cloaked: !!p.ship.cloaked };
          // horn
          clear(); p.ship.x = 400; p.ship.y = 400; p.ship.invincible = 999;
          const fh1 = mk(460, 400); g.fishSchool.fishes.push(fh1);
          use('horn');
          items.horn = { scared: +(fh1.scared||0).toFixed(2), slow: +(fh1.slowT||0).toFixed(2) };
          // recon
          clear(); p.ship.x = 400; p.ship.y = 400; p.ship.invincible = 999;
          const fr1 = mk(460, 400); g.fishSchool.fishes.push(fr1); const rx0 = fr1.x;
          use('recon');
          items.recon = { moved: +(fr1.x - rx0).toFixed(1), recon: +(p.buffs.recon||0).toFixed(1), sonar: +(p.buffs.sonar||0).toFixed(1) };
          // stasis
          clear(); p.ship.x = 400; p.ship.y = 400; p.ship.invincible = 999;
          const fst = mk(450, 400, 'common', 500); g.fishSchool.fishes.push(fst);
          use('stasis');
          items.stasis = { frozen: +(fst.frozenT||0).toFixed(2), dmg: 500 - fst.hp };
          // raft: pulse + save
          clear(); p.ship.x = 400; p.ship.y = 400; p.ship.invincible = 999; p.ship.hp = 100; p.ship.maxHp = 100;
          const frf = mk(450, 400); g.fishSchool.fishes.push(frf); const rfx0 = frf.x;
          use('raft'); step(30);
          const raftMoved = +(frf.x - rfx0).toFixed(1);
          p.buffs.raft = 1.5; p.ship.hp = 0; g._updateLastStand();
          items.raft = { moved: raftMoved, savedHp: p.ship.hp, raftAfter: p.buffs.raft };
          p.ship.hp = 100; p.ship.invincible = 999;

          // ---------- 4) 事件：选项 >=2 且不同选项产生不同结果 ----------
          const ev = { defs: [], biome: [], branches: {} };
          const optsOf = (def) => Array.isArray(def.options) ? def.options : [];
          for (const kind of Object.keys(CT.RUN_EVENTS.defs)) {
            const d = CT.RUN_EVENTS.defs[kind];
            const variants = d.variants ? Object.keys(d.variants).map(b => ({ biome: b, n: optsOf(d.variants[b]).length, keys: optsOf(d.variants[b]).map(o => o.key) })) : null;
            ev.defs.push({ kind, options: optsOf(d).length, keys: optsOf(d).map(o => o.key), variants });
          }
          for (const b of Object.keys(CT.BIOME_EVENTS)) {
            const d = CT.BIOME_EVENTS[b];
            ev.biome.push({ biome: b, kind: d.kind, options: optsOf(d).length, keys: optsOf(d).map(o => o.key) });
          }
          const spawnEv = (kind) => {
            const before = g.runEvents.list.length;
            g.runEvents._spawn({ kind, spot: { x: p.ship.x + 160, y: p.ship.y } }, g);
            return g.runEvents.list[g.runEvents.list.length - 1];
          };
          const resetRunState = () => {
            p.ship.hp = 100; p.ship.maxHp = 100; p.ship.invincible = 0; p.ship.poison = 0; p.ship.shock = 0;
            p.cannon.damageAdd = 0; p.speedMul = 1; p.weapons.broadside = 1; p.items = [];
            g.hud.score = 0; g.eventScore = 0; g.itemNodes.length = 0; g.runEvents._echoes.length = 0; g.fishSchool.fishes.length = 0;
          };
          const applyOpt = (kind, key) => {
            resetRunState();
            const e = spawnEv(kind);
            const hit = { opt: e.choice.find(o => o.key === key), p, s: p.ship, x: e.x, y: e.y };
            const before = { score: g.hud.score, hp: p.ship.hp, items: g.itemNodes.length, echo: g.runEvents._echoes.length };
            g.runEvents._applyChoiceOption(e, hit, g);
            return { score: g.hud.score - before.score, hp: +(p.ship.hp - before.hp).toFixed(1), items: g.itemNodes.length - before.items,
                     echoes: g.runEvents._echoes.length - before.echo, maxHp: p.ship.maxHp, dmgAdd: p.cannon.damageAdd, speed: p.speedMul };
          };
          ev.branches.driftChest = { open: applyOpt('driftChest', 'open'), leave: applyOpt('driftChest', 'leave') };
          ev.branches.altar = { sacrifice: applyOpt('altar', 'sacrifice'), leave: applyOpt('altar', 'leave') };
          ev.branches.merchant = { take: applyOpt('merchant', 'take'), leave: applyOpt('merchant', 'leave') };

          return { ships, contracts, items, events: ev, errs: window.__errs || [] };
        }""")
        print(json.dumps(res, ensure_ascii=False, indent=2))
        if OUT:
            pathlib.Path(OUT).parent.mkdir(parents=True, exist_ok=True)
            pathlib.Path(OUT).write_text(json.dumps({"root": str(ROOT), "result": res, "pageErrs": errs}, ensure_ascii=False, indent=2), encoding="utf-8")
        ctx.close(); b.close()
    srv.shutdown()

if __name__ == "__main__":
    main()
