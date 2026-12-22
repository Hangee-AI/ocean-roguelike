#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24 U1 新内容实机探针：新武器/进化、4 遗物、2 事件链、4 精英词缀、叙事2.0、船规结算、手记页签。
用真实 preview 页面与真实 Game.update 步进，记录数值证据并落盘截图。
用法: python3 tools/p24/u1_probe.py [base_url]
输出: docs/P24/u1/shots/u1_*.png, docs/P24/u1/u1_probe.json
"""
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve()
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "tools" / "ui_snapshots"))
import run as R  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = ROOT / "docs" / "P24" / "u1" / "shots"
OUT.mkdir(parents=True, exist_ok=True)


def main():
    base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8125"
    summary = {"weapons": {}, "items": {}, "chains": {}, "affixes": {}, "narrative": {}, "result": {}, "journal": {}, "errors": []}
    with sync_playwright() as pw:
        browser = R.launch(pw)
        for vp_name, (w, h) in [("1280x720", (1280, 720)), ("844x390", (844, 390))]:
            ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, has_touch=True)
            page = ctx.new_page()
            page.set_default_timeout(120000)
            page.on("pageerror", lambda e: summary["errors"].append(("pageerror", str(e))))
            page.on("console", lambda m: summary["errors"].append(("console", m.text)) if m.type == "error" else None)
            page.add_init_script(R.PRNG_JS)
            page.goto(f"{base}/preview.html?seed=u1probe&tlm=off", wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
            page.add_style_tag(content="#hud,#__err{display:none!important}")
            R.setup_screen(page, "hud")
            if vp_name == "1280x720":
                # ---- 1) 新武器/3条新进化：真实 update 开火 ----
                r = page.evaluate("""() => {
                  const g = window.__game, p = g.players[0], s = p.ship;
                  window.__seedRandom(0xC0FFEE);
                  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  p.weapons.frostlance = 2; p.frostlance.setLevel(2);
                  p.weapons.tidestele = 2; p.tidestele.setLevel(2);
                  p.weapons.lantern = 2; p.lantern.setLevel(2);
                  p.weapons.compass = 1; p.weapons.tide = 1; p.weapons.net = 1;
                  s.angle = 0; s.hp = s.maxHp;
                  const targets = [];
                  for (let i = 0; i < 8; i++) {
                    const f = g.fishSchool._makeKind(s.x + 100 + i * 34, s.y + (i % 2 ? 6 : -6), 'herring', 3);
                    f.hp = f.maxHp = 9999; f.speedK = 0; f.x0 = f.x; f.y0 = f.y;
                    g.fishSchool.fishes.push(f); targets.push(f);
                  }
                  const ev = [];
                  p.frostlance.timer = 0;
                  p.frostlance.update(1 / 30, targets, ev);
                  const frostEv = ev.filter((e) => e.src === 'frostlance').length;
                  const chilled = targets.filter((f) => (f.slowT || 0) > 0 || (f.hp || 0) < 9999).length;
                  const hpAfterFrost = targets.map((f) => Math.round(9999 - f.hp));
                  const ev2 = [];
                  p.tidestele.timer = 0;
                  p.tidestele.update(1 / 30, targets, ev2);
                  const steles = p.tidestele.steles.length;
                  for (let i = 0; i < 30; i++) p.tidestele.update(1 / 30, targets, ev2);
                  const tideEv = ev2.filter((e) => e.src === 'tidestele').length;
                  const out = {
                    shots: p.frostlance.shots.length, steles, frostEv, tideEv, chilled,
                    hpAfterFrost, steleDrop: ev2.some((e) => e.type === 'steleDrop'),
                    zones: (g.fishSchool.zones || []).length,
                    evo: { frost: !!p.frostlance.evolved, tide: !!p.tidestele.evolved, lantern: !!p.lantern.evolved },
                  };
                  // 进化形态：真实 update 触发渲染与特效
                  p.frostlance.evolved = true; p.frostlance.variant = 'base';
                  p.tidestele.evolved = true; p.tidestele.variant = 'base';
                  p.lantern.evolved = true; p.lantern.variant = 'base';
                  p.frostlance.timer = 0; p.frostlance.update(1 / 30, targets, []);
                  p.tidestele.timer = 0; p.tidestele.update(1 / 30, targets, []);
                  out.evoShots = p.frostlance.shots.length;
                  out.evoSteles = p.tidestele.steles.length;
                  out.evoSteleDrop = p.tidestele.steles.length >= 2;
                  // 走真实更新让 VFX 与 draw 生效（短暂步进）
                  for (let i = 0; i < 3; i++) g.update(1 / 30);
                  p.frostlance.timer = 0; p.frostlance.update(1 / 60, targets, []);
                  p.tidestele.timer = 0; p.tidestele.update(1 / 60, targets, []);
                  p.lantern.timer = 0; p.lantern.update(1 / 60, targets, []);
                  g.render(); g.render();
                  return out;
                }""")
                summary["weapons"]["base"] = r
                page.screenshot(path=str(OUT / "u1_combat_newweapons_1280x720.png"))
                # 升级卡新图标
                r2 = page.evaluate("""() => {
                  const g = window.__game, p = g.players[0];
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
                  p.level = 12; p.pendingLevels = 1; g._pendingLevels = 1; g.director.time = 50;
                  const choices = [
                    { kind: 'frostlance', id: 'frostlance', title: '获得 霜铳', desc: '船头贯列：贯穿 3 · 伤害 30 · 挂霜 1.4s', level: '新武器 · 船头贯列', icon: 'frostlance', rarity: 'weapon' },
                    { kind: 'tidestele', id: 'tidestele', title: '获得 镇潮碑', desc: '落碑镇潮：碑圈 108 · 碎碑 26 · 镇 0.9s', level: '新武器 · 落碑镇潮', icon: 'tidestele', rarity: 'weapon' },
                    { kind: 'evolve', id: 'evolveLantern', evoName: '灯海长明', title: '灯海长明', desc: '灯笼 + 渔网进化 · 灯域常明并灼烧整团鱼', level: '进化', evolve: true, icon: 'evo_lantern', rarity: 'evolve' },
                  ];
                  g.levelup.open(choices, null, { left: 0, cost: 0, max: 0 }, p.weapons, null, { picks: 1, evolved: g._evolvedMap ? g._evolvedMap(p) : {}, kind: 'level' });
                  g.levelup.gate = 0; g.levelup.time = 2;
                  g.render(); g.render();
                  const imgs = g.images || {};
                  const ok = {};
                  for (const k of ['p24Card_icon_frostlance','p24Card_icon_evo_frostlance','p24Card_icon_tidestele','p24Card_icon_evo_tidestele','p24Card_icon_lantern','p24Card_icon_evo_lantern']) {
                    ok[k] = !!(imgs.get && imgs.get(k));
                  }
                  return { active: !!(g.levelup && g.levelup.active), icons: ok };
                }""")
                summary["weapons"]["icons"] = r2
                page.screenshot(path=str(OUT / "u1_levelup_newicons_1280x720.png"))
                page.evaluate("() => { const g = window.__game; if (g.levelup && g.levelup.active) g.levelup.close(); g._pendingLevels = 0; g.players[0].pendingLevels = 0; }")

                # ---- 2) 4 件新遗物 ----
                r3 = page.evaluate("""() => {
                  const g = window.__game, p = g.players[0], s = p.ship;
                  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
                  s.hp = s.maxHp * 0.8; s.invincible = 0; p.itemCd = 0; p._lastItem = null;
                  const out = {};
                  // bloodpact
                  p.items = ['bloodpact']; const hp0 = s.hp;
                  g._useItem(p, 0);
                  out.bloodpact = { hpBefore: Math.round(hp0), hpAfter: Math.round(s.hp), maxHp: s.maxHp, dmgMul: +(p.lightning.dmgMul || 1).toFixed(2), guard: +(s.invincible || 0).toFixed(2), buff: !!(p.buffs && p.buffs.bloodpact) };
                  for (let i = 0; i < 400; i++) g._updateItems(0.03);
                  out.bloodpact.after10s = { hp: Math.round(s.hp), maxHp: s.maxHp, dmgMul: +(p.lightning.dmgMul || 1).toFixed(2), buff: +(p.buffs.bloodpact || 0).toFixed(2) };
                  // shipwright
                  s.hp = s.maxHp * 0.4; p.itemCd = 0; p.items = ['shipwright'];
                  const sailBefore = (s.ruleStats && s.ruleStats.sailFollow) || 0;
                  g._useItem(p, 0);
                  out.shipwright = { hpAfter: Math.round(s.hp), pct: +(s.hp / s.maxHp).toFixed(2), guard: +(s.invincible || 0).toFixed(2), ruleBefore: sailBefore, ruleAfter: (s.ruleStats && s.ruleStats.sailFollow) || 0, freeEmbers: p.buffs && p.buffs.freeEmbers || 0 };
                  // painter
                  p.itemCd = 0; p.weapons.broadside = 2; p.weapons.sail = 1; p.relics = 3; p.items = ['painter'];
                  if (g._bonusRelics == null) g._bonusRelics = 0;
                  const br0 = g._bonusRelics || 0;
                  g._useItem(p, 0);
                  out.painter = { bonusBefore: br0, bonusAfter: g._bonusRelics || 0, relics: p.relics || 0, reroll: g._freeReroll || 0 };
                  // moonmirror
                  s.hp = s.maxHp * 0.5; p.itemCd = 0; p.items = ['moonmirror'];
                  g._useItem(p, 0);
                  out.moonmirror = { hpAfter: Math.round(s.hp), pct: +(s.hp / s.maxHp).toFixed(2), guard: +(s.invincible || 0).toFixed(2) };
                  g.render(); g.render();
                  return out;
                }""")
                summary["items"] = r3
                page.screenshot(path=str(OUT / "u1_items_after_use_1280x720.png"))

                # ---- 3) 两条三连事件链（真实 _spawn → 停船触发 → 链式下一幕） ----
                r4 = page.evaluate("""() => {
                  const g = window.__game, p = g.players[0], s = p.ship, RE = g.runEvents;
                  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
                  s.hp = s.maxHp; s.invincible = 0; s.vx = 0; s.vy = 0;
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  p.pendingLevels = 0; g._pendingLevels = 0;
                  RE.list.length = 0; RE._chainWait.length = 0; RE._chainLog.length = 0; RE._echoes.length = 0;
                  const out = {};
                  const runChain = (startKind, wantDone) => {
                    const log = [];
                    let kind = startKind;
                    for (let step = 0; step < 3; step++) {
                      const ev0 = RE.list.find((e) => e.kind === kind && !e.used && !e.dead);
                      let ev = ev0;
                      if (!ev) {
                        RE._spawn({ kind, time: RE.t, spot: { x: s.x, y: s.y } }, g);
                        ev = RE.list[RE.list.length - 1];
                      }
                      ev.age = 0; ev.dead = false; ev.used = false;
                      s.x = ev.x; s.y = ev.y; s.vx = 0; s.vy = 0; s.hp = s.maxHp;
                      for (let i = 0; i < 40 && !ev.used; i++) RE.update(0.05, g);
                      log.push({ kind, used: !!ev.used, listAfter: RE.list.filter((e) => !e.dead).map((e) => e.kind) });
                      if (step < 2) {
                        const c = RE._chainWait.find((q) => q.kind);
                        if (!c) { log.push({ error: 'no chainWait after ' + kind }); break; }
                        c.delay = 0.05;
                        for (let i = 0; i < 6; i++) RE.update(0.05, g);
                        kind = c.kind;
                      }
                    }
                    return { log, chainLog: JSON.parse(JSON.stringify(RE._chainLog)), notes: Array.from(g._story.notes) };
                  };
                  out.lantern = runChain('lanternFleet1', 'lanternFleet');
                  RE.list.length = 0; RE._chainWait.length = 0;
                  out.whale = runChain('whaleFall1', 'whaleFall');
                  g._updateNarrative(0.1);
                  out.notesAfter = Array.from(g._story.notes);
                  // 留下一个事件用于截图：清掉前序武器残留，贴近选项让“停船”提示浮现
                  const FS = g.fishSchool;
                  FS.fishes.length = 0; FS.zones.length = 0; FS.projectiles.length = 0;
                  p.frostlance.shots.length = 0; p.tidestele.steles.length = 0;
                  if (p.lantern) for (const k of ['fields', 'lamps', 'orbs', 'zones', 'beams', 'targets']) if (Array.isArray(p.lantern[k])) p.lantern[k].length = 0;
                  g.events.length = 0;
                  s.vx = 0; s.vy = 0;
                  RE.list.length = 0; RE._spawn({ kind: 'lanternFleet2', time: RE.t, spot: { x: s.x + 60, y: s.y } }, g);
                  const shotEv = RE.list[RE.list.length - 1];
                  shotEv.age = 1.4;
                  const opt0 = RE._optionPositions(shotEv, g.camera)[0];
                  s.x = opt0.x; s.y = opt0.y;
                  for (let i = 0; i < 10 && !shotEv.used; i++) RE.update(0.03, g);
                  out.shotChoice = !!shotEv.choice; out.shotUsed = !!shotEv.used;
                  out.shotHold = +(shotEv.hold || 0).toFixed(2);
                  out.shotTitle = shotEv.title || (shotEv.def && shotEv.def.title) || '';
                  g.render(); g.render();
                  return out;
                }""")
                summary["chains"] = r4
                # 干净页面重拍事件链选项：避免前序武器/进化演出残留遮挡
                pg2 = ctx.new_page()
                pg2.set_default_timeout(120000)
                pg2.add_init_script(R.PRNG_JS)
                pg2.goto(f"{base}/preview.html?seed=u1chain&tlm=off", wait_until="load")
                pg2.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
                pg2.add_style_tag(content="#hud,#__err{display:none!important}")
                R.setup_screen(pg2, "hud")
                r4b = pg2.evaluate("""() => {
                  const g = window.__game, p = g.players[0], s = p.ship, RE = g.runEvents;
                  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
                  s.hp = s.maxHp; s.invincible = 0; s.vx = 0; s.vy = 0;
                  RE.list.length = 0; RE._spawn({ kind: 'lanternFleet2', time: RE.t, spot: { x: s.x + 60, y: s.y } }, g);
                  const ev = RE.list[RE.list.length - 1];
                  ev.age = 1.4;
                  const opts = RE._optionPositions(ev, g.camera);
                  s.x = opts[0].x; s.y = opts[0].y;
                  for (let i = 0; i < 10 && !ev.used; i++) RE.update(0.03, g);
                  g.render(); g.render();
                  return { choice: !!ev.choice, used: !!ev.used, hold: +(ev.hold || 0).toFixed(2), near: ev.nearKey || '' };
                }""")
                pg2.screenshot(path=str(OUT / "u1_chain_event_1280x720.png"))
                pg2.close()
                summary["chains"]["shotClean"] = r4b

                # ---- 4) 4 个新精英词缀：真实 AI 蓄力-释放-击破 ----
                r5 = page.evaluate("""() => {
                  const g = window.__game, p = g.players[0], s = p.ship, FS = g.fishSchool;
                  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
                  s.hp = s.maxHp; s.invincible = 0; s.x = 1200; s.y = 800; s.vx = 0; s.vy = 0;
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  p.pendingLevels = 0; g._pendingLevels = 0;
                  FS.fishes.length = 0; FS.zones.length = 0; FS.projectiles.length = 0;
                  const out = {};
                  for (const affix of ['hooker', 'venomer', 'sniper', 'trapper']) {
                    FS.fishes.length = 0; FS.zones.length = 0; FS.projectiles.length = 0;
                    s.hp = s.maxHp; s.invincible = 0; s.x = 1200; s.y = 800; s.vx = 0; s.vy = 0;
                    const f = FS._makeKind(s.x + 230, s.y, 'elite', 4, 1, affix);
                    f.aiDelay = 0; f.aggro = true; f.x = s.x + 230; f.y = s.y;
                    FS.fishes.push(f);
                    let hp0 = s.hp, sawCharge = false, sawZone = 0, sawProj = 0, tells = 0;
                    for (let i = 0; i < 260; i++) {
                      g.director.time = 60;
                      FS.update(1 / 30, [s], g.camera, g.viewW, g.viewH, g.events, { spawnRate: 0, cap: 0, speedMul: 1, dmgMul: 1, stage: 4 });
                      if (f.hookCharge > 0 || f.venomCharge > 0 || f.sniperCharge > 0 || f.trapCharge > 0) sawCharge = true;
                      if (FS.zones.length) sawZone = FS.zones.length;
                      if (FS.projectiles.length) sawProj = FS.projectiles.length;
                      if (g.events.some((e) => e.type === 'eliteTell' && e.move === affix)) tells++;
                      g.events.length = 0;
                      if (affix === 'hooker') { if (sawCharge && !(f.hookCharge > 0) && (s.hp < hp0 - 0.5 || f.hookExpose > 0)) break; }
                      else if (affix === 'trapper') { if (sawCharge && sawZone) break; }
                      else if (sawCharge && (sawZone || sawProj)) break;
                    }
                    const dealt = Math.round(hp0 - s.hp);
                    const zone = FS.zones.find((z) => z.type === 'venom' || z.type === 'press');
                    // 击破
                    g.director.time = 60;
                    f.hp = 0; f.dead = true;
                    FS._onNewEliteDeath ? FS._onNewEliteDeath(f, [s], g.events) : null;
                    let deathBanner = '';
                    // 使用真实 kill 流程
                    out[affix] = {
                      spawned: f.affix === affix, newElite: !!f.newElite, sawCharge, tells, playerDmg: dealt,
                      pullV: Math.round(Math.hypot(s.vx || 0, s.vy || 0)), exposed: +(f.hookExpose || 0).toFixed(2),
                      zone: zone ? zone.type : '', proj: sawProj, aggro: !!f.aggro,
                    };
                  }
                  FS.fishes.length = 0; FS.zones.length = 0; FS.projectiles.length = 0;
                  g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null;
                  if (g.runEvents) { g.runEvents.list.length = 0; if (g.runEvents._chainWait) g.runEvents._chainWait.length = 0; }
                  if (g._story) { if (g._story.queue) g._story.queue.length = 0; g._story.cardT = 0; }
                  p.frostlance.shots.length = 0; p.tidestele.steles.length = 0;
                  if (p.lantern) for (const k of ['fields', 'lamps', 'orbs', 'zones', 'beams', 'targets']) if (Array.isArray(p.lantern[k])) p.lantern[k].length = 0;
                  g.events.length = 0;
                  s.x = 1200; s.y = 800; s.vx = 0; s.vy = 0; s.hp = s.maxHp; s.invincible = 0;
                  g.camera.x = s.x - g.camera.viewW / 2; g.camera.y = s.y - g.camera.viewH / 2;
                  const poses = { hooker: [190, -10], venomer: [10, 165], sniper: [-190, -120], trapper: [-160, 140] };
                  for (const affix of ['hooker', 'venomer', 'sniper', 'trapper']) {
                    const [ox, oy] = poses[affix];
                    const f = FS._makeKind(s.x + ox, s.y + oy, 'elite', 4, 1, affix);
                    f.aiDelay = 0; f.aggro = true; f.x = s.x + ox; f.y = s.y + oy;
                    if (affix === 'hooker') { f.hookCharge = 0.34; f.hookAim = Math.atan2(s.y - f.y, s.x - f.x); }
                    if (affix === 'venomer') { f.venomCharge = 0.34; f.venomTx = s.x + 30; f.venomTy = s.y + 40; }
                    if (affix === 'sniper') { f.sniperCharge = 0.34; f.sniperAim = Math.atan2(s.y - f.y, s.x - f.x); }
                    if (affix === 'trapper') { f.trapCharge = 0.34; f.trapTx = s.x - 20; f.trapTy = s.y + 30; }
                    FS.fishes.push(f);
                  }
                  for (let i = 0; i < 2; i++) { g.director.time = 60; FS.update(1 / 30, [s], g.camera, g.viewW, g.viewH, g.events, { spawnRate: 0, cap: 0, speedMul: 1, dmgMul: 1, stage: 4 }); }
                  g.events.length = 0;
                  g.render(); g.render();
                  return out;
                }""")
                summary["affixes"] = r5
                page.screenshot(path=str(OUT / "u1_elite_affixes_1280x720.png"))

                # ---- 5) 叙事 2.0：开场条/故事卡/Boss入场/手记页签 ----
                r6 = page.evaluate("""() => {
                  const g = window.__game;
                  const out = {};
                  const st = g._storyState();
                  out.style = st.style; out.notes0 = Array.from(st.notes);
                  st.shown = new Set(); st.queue.length = 0; st.t = 19;
                  g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null;
                  g._updateNarrative(0.1);
                  out.queued = st.queue.map((q) => q.card.title);
                  for (let i = 0; i < 20 && !g.hud.intro; i++) g._updateNarrative(0.1);
                  out.introShown = g.hud.intro ? { name: g.hud.intro.name, story: g.hud.intro.story, lines: g.hud.intro.lines } : null;
                  if (g.hud.intro) g.hud.intro.t = 1.2;
                  g.render(); g.render();
                  return out;
                }""")
                summary["narrative"] = r6
                page.screenshot(path=str(OUT / "u1_story_card_1280x720.png"))

                # 图鉴手记页签（直接切到 tab 16）
                r7 = page.evaluate("""() => {
                  const g = window.__game;
                  if (g.hud) g.hud.intro = null;
                  g.scene = 'menu';
                  g.menu._closeModals && g.menu._closeModals();
                  g.menu.showShipyard = false; g.menu.showMore = false; g.menu.showCodex = true;
                  g.menu.codexTab = 16; g.menu._codexScroll = 0; g.menu._codexOpen = null; g.menu._codexOpenK = 0;
                  g.menu.time = 4; g.menu.bg._artAt = 0;
                  g.render(); g.render();
                  const rects = (g.menu._codexCardRects || []).map((r) => ({ name: r.it.name, locked: !!r.locked }));
                  return { tab: g.menu.codexTab, tabName: '手记', rowsVisible: rects.length, first: rects.slice(0, 4), maxScroll: g.menu._codexListMax || 0 };
                }""")
                summary["journal"] = r7
                page.screenshot(path=str(OUT / "u1_journal_tab_1280x720.png"))
                # 展开一条手记抽屉
                r8 = page.evaluate("""() => {
                  const g = window.__game, m = g.menu;
                  const c = (m._codexCardRects || [])[0];
                  if (c) { m._codexOpen = { tab: 16, id: c.it.id, it: c.it, locked: !!c.locked }; m._codexOpenK = 1; }
                  g.render(); g.render();
                  return { open: !!m._codexOpen, id: m._codexOpen && m._codexOpen.id, scrollMax: m._codexListMax };
                }""")
                summary["journal"]["drawer"] = r8
                page.screenshot(path=str(OUT / "u1_journal_drawer_1280x720.png"))

                # 船规结算行
                r9 = page.evaluate("""() => {
                  const g = window.__game, p = g.players[0], s = p.ship;
                  const out = {};
                  for (const [sid, stats, state] of [
                    ['sail', { sailFollow: 14 }, null],
                    ['ram', { ramFront: 5, ramFlank: 3 }, null],
                    ['lantern', { wardRepel: 9, wardDanger: 2 }, null],
                    ['ship_icebreaker', null, { dashHits: 11, dashKills: 4 }],
                    ['ship_fisher', null, { emberHits: 17, emberKills: 5 }],
                  ]) {
                    s.shipId = sid; s.ruleStats = stats || {}; p.shipRuleState = { stats: state || {} };
                    out[sid] = g._shipRuleLine(p);
                  }
                  s.shipId = 'sail'; s.ruleStats = { sailFollow: 14 };
                  return out;
                }""")
                summary["result"] = r9
            else:
                # 844x390：手记页签 + 升级卡图标在小屏不裁切
                rj = page.evaluate("""() => {
                  const g = window.__game;
                  g.scene = 'menu'; g.menu._closeModals && g.menu._closeModals();
                  g.menu.showCodex = true; g.menu.codexTab = 16; g.menu._codexScroll = 0; g.menu._codexOpen = null; g.menu._codexOpenK = 0;
                  g.menu.time = 4; g.menu.bg._artAt = 0; g.render(); g.render();
                  return { rows: (g.menu._codexCardRects || []).length, maxScroll: g.menu._codexListMax || 0 };
                }""")
                summary["journal"]["844x390"] = rj
                page.screenshot(path=str(OUT / "u1_journal_tab_844x390.png"))
                page.evaluate("""() => {
                  const g = window.__game;
                  g.menu.showCodex = false;
                  R_SETUP_DUMMY = 0;
                }""")
                R.setup_screen(page, "hud")
                page.evaluate("""() => {
                  const g = window.__game, p = g.players[0];
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  g.running = false; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
                  p.level = 12; p.pendingLevels = 1; g._pendingLevels = 1; g.director.time = 50;
                  const choices = [
                    { kind: 'frostlance', id: 'frostlance', title: '获得 霜铳', desc: '船头贯列：贯穿 3 · 伤害 30 · 挂霜 1.4s', level: '新武器 · 船头贯列', icon: 'frostlance', rarity: 'weapon' },
                    { kind: 'tidestele', id: 'tidestele', title: '获得 镇潮碑', desc: '落碑镇潮：碑圈 108 · 碎碑 26 · 镇 0.9s', level: '新武器 · 落碑镇潮', icon: 'tidestele', rarity: 'weapon' },
                    { kind: 'evolve', id: 'evolveFrostlance', evoName: '冰河贯潮', title: '冰河贯潮', desc: '霜铳 + 罗盘进化 · 冰芯贯穿整列并炸开碎冰圈', level: '进化', evolve: true, icon: 'evo_frostlance', rarity: 'evolve' },
                  ];
                  g.levelup.open(choices, null, { left: 0, cost: 0, max: 0 }, p.weapons, null, { picks: 1, evolved: g._evolvedMap ? g._evolvedMap(p) : {}, kind: 'level' });
                  g.levelup.gate = 0; g.levelup.time = 2; g.render(); g.render();
                }""")
                page.screenshot(path=str(OUT / "u1_levelup_newicons_844x390.png"))
            ctx.close()
        browser.close()
    (ROOT / "docs" / "P24" / "u1").mkdir(parents=True, exist_ok=True)
    (ROOT / "docs" / "P24" / "u1" / "u1_probe.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2)[:6000])
    return 0 if not summary["errors"] else 1


if __name__ == "__main__":
    sys.exit(main())
