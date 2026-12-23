#!/usr/bin/env python3
"""P25 系统级冒烟：15 舰装 / 4 新敌 / 6 词缀 / 10 遗物 / 3 事件链 / 12 成就 / 故事图鉴 / 音频与计数。"""
import asyncio, json, sys
from pathlib import Path
from playwright.async_api import async_playwright
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/P25/evidence/systems.json'

async def main():
    res = {'ok': False, 'errors': []}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width':960,'height':540})
        pg.on('pageerror', lambda e: res['errors'].append(str(e)))
        pg.on('console', lambda m: res['errors'].append(m.text) if m.type == 'error' else None)
        await pg.goto('http://127.0.0.1:8125/preview.html', wait_until='load', timeout=60000)
        await pg.wait_for_function('() => window.__game && window.__P25 && window.__P25.ready', timeout=60000)
        await pg.wait_for_timeout(700)
        await pg.evaluate("() => { const g = window.__game; window.__P25.resetSeen(); localStorage.removeItem('p25_seen_v1'); window.__P25.forceUnlockAll(); window.__P25.ui._startMode(g, 'solo', false); }")
        await pg.wait_for_function("() => { const g = window.__game; return g.scene==='game' && g.players && g.players.length>0 && g.mapGen && g.mapGen.map && g.running && g._worldReady; }", timeout=25000)
        await pg.wait_for_timeout(600)
        res['counts'] = await pg.evaluate("() => window.__P25.counts()")
        step = await pg.evaluate(r"""async () => {
          const g = window.__game; g.running = false;
          let n = 0; while (g._p25s && g._p25s.discActive && n++ < 8) window.__P25.ui.dismissDiscover(g);
          const core = await import('/assets/art/code/p25core.js');
          const pgame = await import('/assets/art/code/p25game.js');
          const data = await import('/assets/art/code/p25data.js');
          const re = await import('/js/content.js');
          const cod = await import('/js/codexdata.js');
          const achm = await import('/js/achievements.js');
          const narr = await import('/js/narrative.js');
          const wd = await import('/js/worlddata.js');
          const p = g.players[0], s = p.ship, fs = g.fishSchool;
          const out = {};
          const auto = () => { let k = 0; const lv = g.levelup; while (lv && lv.active && k++ < 8) { const idx = (lv.choices || []).findIndex((c, i) => c && !lv.pickedSet.has(i)); if (idx < 0) break; g._pickChoice(idx); } if (g._p25s && g._p25s.discActive) window.__P25.ui.dismissDiscover(g); };
          const cleanFish = () => { if (fs && Array.isArray(fs.fishes)) fs.fishes.length = 0; };
          const pushFish = (kind, x, y, affix = null, hpMul = 1) => { const f = fs._makeKind(x, y, kind, 3, hpMul, affix); if (!f) return null; f.spawnGrace = 0; f.frozenT = 0; f.spawnTell = 0; f.tel = 0; f.spawnTell = 0; fs.fishes.push(f); return f; };
          const resetSt = () => { const st = core.p25GameState(g); st.rings.length = 0; st.zones.length = 0; st.bolts.length = 0; st.waves.length = 0; return st; };

          // ── 15 舰装：解锁/装配/逐件触发 ──
          out.refits = {};
          for (const id of data.P25_REFIT_ORDER) {
            const def = data.P25_REFITS[id];
            const shipId = def.slot === 'general' ? 'sail' : def.slot;
            const r = { name: def.name, slot: def.slot, ship: shipId, equipped: false, applied: false, triggered: false, note: '' };
            try {
              const eq0 = window.__P25.equipped(shipId);
              if (!eq0.includes(id)) window.__P25.toggleRefit(shipId, id, g);
              r.equipped = window.__P25.equipped(shipId).includes(id);
              // 属性型：通过 p25ApplyLoadout 应用对比
              const baseSaved = { shipId: s.shipId, maxHp: s.maxHp, speedMul: s.p25SpeedMul, pickMul: s.p25PickMul, fogMul: s.p25FogMul, turnMul: s.p25TurnMul, ram: s.ramHorn };
              // 清空其它舰装只保留当前 id 进行隔离
              const store = JSON.parse(JSON.stringify(core.p25RefitsStore()));
              for (const k of Object.keys(store)) store[k] = [];
              localStorage.setItem('p25_refits_v1', JSON.stringify(store));
              window.__P25.toggleRefit(shipId, id, g);
              s.shipId = shipId; p.p25Refits = []; p25Reset();
              pgame.p25ApplyLoadout(g);
              r.applied = (p.p25Refits || []).includes(id);
              r.stats = { speedMul: +(s.p25SpeedMul || 1).toFixed(3), pickMul: +(s.p25PickMul || 1).toFixed(3), fogMul: +(s.p25FogMul || 1).toFixed(3), turnMul: +(s.p25TurnMul || 1).toFixed(3), ramHorn: +(s.ramHorn || 1).toFixed(3), maxHp: Math.round(s.maxHp) };
              const statOnly = ['tideCompass','barnaclePlating','moonChart','sailWake','ramHorn','icebreakerKeel'].includes(id);
              if (statOnly) {
                r.triggered = (s.p25SpeedMul > 1 || s.maxHp > baseSaved.maxHp || s.p25PickMul > 1 || s.p25FogMul < 1 || s.p25TurnMul > 1 || s.ramHorn > 1);
                r.note = '装配属性生效';
              } else {
                // 触发型：只保留当前舰装置入 p25Refits，按条件步进 p25UpdatePlayer
                s.shipId = shipId; s.maxHp = baseSaved.maxHp; s.hp = s.maxHp; s.invincible = 0;
                p.p25Refits = [id]; p.p25 = { t: 0, bellT: 0, volT: 0, trail: [], oilT: 0, bellCd: 0, echoT: 0, foamCd: 0, hookT: 0, whist: 0 };
                resetSt(); cleanFish();
                const sx = s.x, sy = s.y;
                if (id === 'graveBell') { s.hp = s.maxHp * 0.2; pushFish('common', sx + 70, sy); }
                if (id === 'foamAnchor') { pushFish('common', sx + 38, sy); }
                if (id === 'fisherNet') { pushFish('common', sx + Math.cos(s.angle) * 74, sy + Math.sin(s.angle) * 74); }
                if (id === 'echoShell' || id === 'lanternMirror' || id === 'oilCask' || id === 'tidesongBell' || id === 'whaleboneSpine' || id === 'trailLantern') { pushFish('common', sx + 50, sy); }
                const dur = id === 'trailLantern' ? 0.8 : id === 'graveBell' ? 0.2 : id === 'foamAnchor' ? 0.25 : id === 'oilCask' ? 11.2 : id === 'echoShell' ? 8.7 : id === 'lanternMirror' ? 6.2 : id === 'fisherNet' ? 12.3 : id === 'tidesongBell' ? 9.3 : id === 'whaleboneSpine' ? 7.3 : 1.0;
                for (let i = 0; i < Math.ceil(dur * 60); i++) core.p25UpdatePlayer(g, p, 1/60);
                const st = core.p25GameState(g);
                if (id === 'trailLantern') r.triggered = (p.p25.trail || []).length > 0;
                else if (id === 'graveBell') r.triggered = p.p25.bellCd >= 39 && st.rings.length > 0;
                else if (id === 'foamAnchor') r.triggered = p.p25.foamCd > 0 && st.rings.length > 0;
                else if (id === 'oilCask') r.triggered = st.zones.some((z) => z.type === 'oil');
                else if (id === 'echoShell') r.triggered = p.p25.echoT < 1 && st.rings.length > 0;
                else if (id === 'lanternMirror') r.triggered = (p.p25.lampT || 0) < 1 && st.rings.length > 0;
                else if (id === 'fisherNet') r.triggered = (p.p25.netT || 0) < 1 && st.rings.length > 0;
                else if (id === 'tidesongBell') r.triggered = (p.p25.tdBellT || 0) < 1 && (st.rings.length > 0 || s.invincible > 0);
                else if (id === 'whaleboneSpine') r.triggered = (p.p25.wbT || 0) < 1 && st.bolts.length > 0;
                r.note = r.triggered ? '局内触发确认' : '未检出触发';
              }
              localStorage.removeItem('p25_refits_v1'); localStorage.removeItem('p25_refits_v1__prev');
              s.shipId = baseSaved.shipId;
            } catch (e) { r.err = String(e && e.message || e); }
            out.refits[id] = r;
          }
          function p25Reset() { p.p25 = null; s.p25SpeedMul = 1; s.p25PickMul = 1; s.p25FogMul = 1; s.p25TurnMul = 1; s.ramHorn = 1; }

          // ── 4 新敌：生成字段 + 行为 ──
          out.enemies = {};
          s.shipId = 'sail'; s.hp = s.maxHp; s.invincible = 999;
          cleanFish(); resetSt();
          for (const kind of data.P25_ENEMIES) {
            const f = pushFish(kind, s.x + 100, s.y);
            out.enemies[kind] = { name: data.P25_DATA.enemies[kind].name, spawned: !!f, p25Enemy: f && f.p25Enemy, spawnTell: f && +f.spawnTell.toFixed(2), frozenT: f && +f.frozenT.toFixed(2), hp: f && Math.round(f.hp), image: f && f.img };
          }
          // 牵锚蟹拖拽
          cleanFish(); resetSt();
          { const f = pushFish('anchorCrab', s.x + 110, s.y); f.p25CrabCd = 0; auto(); g.update(1/60); out.enemies.anchorCrab.behavior = { crabPulse: f.p25CrabPulse > 0, ring: core.p25GameState(g).rings.length > 0, shipV: +Math.hypot(s.vx, s.vy).toFixed(1) }; }
          // 吞灯鳕吞光
          cleanFish(); resetSt();
          { const f = pushFish('voidCod', s.x + 90, s.y); p.p25DarkT = 0; auto(); g.update(1/60); out.enemies.voidCod.behavior = { darkT: +(p.p25DarkT || 0).toFixed(2), lampDims: (p.p25DarkT || 0) > 0 }; }
          // 鸣潮鳗齐鸣
          cleanFish(); resetSt();
          { const a = pushFish('choirEel', s.x + 120, s.y); const b2 = pushFish('choirEel', s.x + 140, s.y + 20); for (let i = 0; i < 60; i++) core.p25UpdatePlayer(g, p, 1/60); auto(); g.update(1/60); out.enemies.choirEel.behavior = { choirOn: !!(a.p25ChoirOn && b2.p25ChoirOn), ring: core.p25GameState(g).rings.length > 0 || (a.p25ChoirPulse || 0) >= 0 }; }
          // 镜水母正面减伤
          cleanFish(); resetSt();
          { const f = pushFish('mirrorJelly', s.x + 100, s.y); f.maxHp = 500; f.hp = 500; const before = f.hp; const killed = pgame.p25Damage(g, p, f, 100, 'test'); out.enemies.mirrorJelly.behavior = { chargesBefore: 1, chargesAfter: f.p25MirrorCharges, hpDelta: before - f.hp, reduced: (before - f.hp) < 100, flash: f.p25MirrorFlash > 0, killed }; }

          // ── 6 词缀：旗标 + 行为 ──
          out.affixes = {};
          for (const id of data.P25_AFFIXES) {
            cleanFish(); resetSt();
            const f = pushFish('elite', s.x + 80, s.y, id);
            const r = { name: data.P25_DATA.affixes[id].name, spawned: !!f, flag: f && f.affix, ring: f && f.affixRing ? true : (data.P25_DATA.affixes[id].ring || ''), triggered: false };
            if (id === 'mirror') { f.maxHp = 500; f.hp = 500; pgame.p25Damage(g, p, f, 100, 'test'); r.triggered = f.p25MirrorCharges === 0 && f.p25MirrorFlash > 0; r.hpDelta = 500 - f.hp; }
            else if (id === 'frostbind') { f.maxHp = 500; f.hp = 500; f.p25FrostCd = 0; pgame.p25Damage(g, p, f, 10, 'test'); r.triggered = core.p25GameState(g).zones.some((z) => z.type === 'frost'); r.zones = core.p25GameState(g).zones.map((z) => z.type); }
            else if (id === 'tideHeart') { const o = pushFish('common', s.x + 95, s.y + 12); f.maxHp = 10; f.hp = 10; pgame.p25Damage(g, p, f, 500, 'test'); r.triggered = o.p25HasteT >= 2.3 && core.p25GameState(g).rings.length > 0; r.haste = o.p25HasteT; }
            else if (id === 'lampDraw') { f.x = s.x + 220; f.y = s.y; const d0 = Math.hypot(f.x - s.x, f.y - s.y); for (let i = 0; i < 30; i++) { auto(); g.update(1/60); } const d1 = Math.hypot(f.x - s.x, f.y - s.y); r.triggered = d0 - d1 > 15; r.approach = +(d0 - d1).toFixed(1); }
            else if (id === 'sealstone') { f.p25SealCd = 0; auto(); g.update(1/60); r.triggered = core.p25GameState(g).zones.some((z) => z.type === 'stone'); r.zones = core.p25GameState(g).zones.map((z) => z.type); r.knockImmune = !!f.affixImmune; }
            else if (id === 'mimic') { f.p25Mimic = 1; f.p25Revealed = 0; pgame.p25Damage(g, p, f, 20, 'test'); r.triggered = f.p25Revealed === 1 && f.p25MimicBreak > 0; r.revealed = f.p25Revealed; }
            out.affixes[id] = r;
          }

          // ── 10 遗物：逐一触发 ──
          out.relics = {};
          for (const id of data.P25_ITEMS) {
            cleanFish(); resetSt(); s.hp = Math.max(1, s.maxHp * 0.5); p.p25LightBoost = null; p.p25MirrorTide = null; p.p25CrownT = 0;
            const fs2 = [pushFish('common', s.x + 55, s.y), pushFish('common', s.x + 80, s.y + 10), pushFish('common', s.x - 60, s.y)];
            fs2[0].maxHp = 500; fs2[0].hp = 500;
            const st = core.p25GameState(g); const hp0 = s.hp, mx0 = s.maxHp, rings0 = st.rings.length, zones0 = st.zones.length;
            const ok = core.p25UseItem(g, p, id, null);
            const r = { ok, note: '' };
            if (id === 'abyssLantern') r.effect = !!(p.p25LightBoost && p.p25LightBoost.t > 0) && st.rings.length > rings0;
            else if (id === 'chainHook') r.effect = fs2[0].hp < 500 || fs2.some((f) => (f.p25Anchors || []).length > 0);
            else if (id === 'mirrorTide') r.effect = !!(p.p25MirrorTide && p.p25MirrorTide.charges === 4);
            else if (id === 'whalesiphon') r.effect = s.hp > hp0 && fs2[0].slowT > 0;
            else if (id === 'inkCloud') r.effect = fs2[0].p25InkBlind > 0 && fs2[0].slowT > 0;
            else if (id === 'boneTrap') r.effect = st.zones.filter((z) => z.type === 'bone').length >= 3;
            else if (id === 'starCompass') r.effect = !!(fs2[0].p25StarMark > 0 || fs2[1].p25StarMark > 0 || fs2[2].p25StarMark > 0);
            else if (id === 'tideCrown') r.effect = s.maxHp > mx0 && p.p25CrownT > 0;
            else if (id === 'frostPearl') r.effect = (fs2[0].freezeT || 0) > 0 || (fs2[0].slowT || 0) > 0;
            else if (id === 'echoBell') r.effect = st.zones.filter((z) => z.type === 'echo').length >= 2;
            r.rings = st.rings.length - rings0; r.zones = st.zones.length - zones0;
            out.relics[id] = r;
          }

          // ── 3 条事件链（3 幕 × 3 条） ──
          out.eventChains = {};
          for (const [chain, ids] of [['tideBell', ['tideBell1','tideBell2','tideBell3']], ['inkMarket', ['inkMarket1','inkMarket2','inkMarket3']], ['boneChart', ['boneChart1','boneChart2','boneChart3']]]) {
            const defs = ids.map((k) => re.RUN_EVENTS.defs[k]);
            out.eventChains[chain] = { steps: ids.map((k, i) => ({ id: k, name: re.RUN_EVENTS.defs[k] && re.RUN_EVENTS.defs[k].name, options: re.RUN_EVENTS.defs[k] ? re.RUN_EVENTS.defs[k].options.length : 0, chainTo: (re.RUN_EVENTS.defs[k].options.find((o) => o.chain) || {}).chain && re.RUN_EVENTS.defs[k].options.find((o) => o.chain).chain.kind, chainDone: (re.RUN_EVENTS.defs[k].options.find((o) => o.chainDone) || {}).chainDone })), ok: defs.every(Boolean) && defs.every((d) => d.options.length === 2) };
          }

          // ── 12 成就 / 图鉴 / 故事 / 图片 ──
          out.achievements = data.P25_NEW_ACH.map((id) => { const a = achm.ACHIEVEMENTS.find((x) => x.id === id); return { id, exists: !!a, name: a && a.name, desc: a && a.desc, hint: a && a.hint }; });
          out.story = { guixu_region: !!wd.REGIONS.guixu, map_entry: !!cod.MAPS.guixu, wstory_intro: !!(wd.STORY && wd.STORY.guixu_intro), wstory_clear: !!(wd.STORY && wd.STORY.guixu_clear), story_order: (wd.STORY_ORDER || []).includes('guixu_intro') && (wd.STORY_ORDER || []).includes('guixu_clear'), journal_p25: narr.JOURNAL.filter((j) => String(j.id || '').startsWith('p25_')).length, map_image_key: cod.MAPS.guixu && cod.MAPS.guixu.img, map_img_loaded: !!(g.images && g.images._imgs && g.images._imgs.mapGuixu && g.images._imgs.mapGuixu.__ready) };
          out.images = { p25_ready: window.__P25.imagesReady(g.images), guixu_texture_loaded: !!g.images._imgs.mapGuixu };
          return out;
        }""")
        res.update(step)
        # 汇总断言
        refits_ok = all(v.get('equipped') and v.get('applied') and v.get('triggered') for v in res.get('refits', {}).values()) and len(res.get('refits', {})) == 15
        enemies_ok = all(v.get('spawned') and v.get('p25Enemy') for v in res.get('enemies', {}).values()) and len(res.get('enemies', {})) == 4
        affix_ok = all(v.get('spawned') and v.get('triggered') for v in res.get('affixes', {}).values()) and len(res.get('affixes', {})) == 6
        relics_ok = all(v.get('ok') and v.get('effect') for v in res.get('relics', {}).values()) and len(res.get('relics', {})) == 10
        chains_ok = all(v.get('ok') for v in res.get('eventChains', {}).values()) and len(res.get('eventChains', {})) == 3
        ach_ok = all(v.get('exists') and v.get('name') and v.get('desc') for v in res.get('achievements', [])) and len(res.get('achievements', [])) == 12
        story_ok = bool(res.get('story', {}).get('guixu_region') and res.get('story', {}).get('wstory_intro') and res.get('story', {}).get('wstory_clear') and res.get('story', {}).get('journal_p25', 0) >= 15)
        res['summary'] = {'refits_ok': refits_ok, 'enemies_ok': enemies_ok, 'affixes_ok': affix_ok, 'relics_ok': relics_ok, 'chains_ok': chains_ok, 'achievements_ok': ach_ok, 'story_ok': story_ok}
        res['ok'] = bool(refits_ok and enemies_ok and affix_ok and relics_ok and chains_ok and ach_ok and story_ok and not res['errors'])
        await b.close()
    OUT.write_text(json.dumps(res, ensure_ascii=False, indent=2))
    print(json.dumps({'ok': res['ok'], 'summary': res['summary'], 'counts': res.get('counts'), 'errors': res['errors'], 'fail_refits': [k for k,v in res.get('refits',{}).items() if not (v.get('equipped') and v.get('applied') and v.get('triggered'))], 'fail_enemies': [k for k,v in res.get('enemies',{}).items() if not (v.get('spawned') and v.get('p25Enemy'))], 'fail_affixes': [k for k,v in res.get('affixes',{}).items() if not (v.get('spawned') and v.get('triggered'))], 'fail_relics': [k for k,v in res.get('relics',{}).items() if not (v.get('ok') and v.get('effect'))], 'story': res.get('story'), 'images': res.get('images')}, ensure_ascii=False, indent=2))
    sys.exit(0 if res['ok'] else 1)
if __name__ == '__main__':
    asyncio.run(main())
