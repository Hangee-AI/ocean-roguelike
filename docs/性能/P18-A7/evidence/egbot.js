
window.__EGBOT = (() => {
  const PREF = {
    gunner: ['broadside', 'lightning', 'compass', 'ram', 'keel', 'draught', 'sail', 'ballista'],
    summon: ['dolphin', 'tentacle', 'school', 'whalesong', 'broadside', 'sail'],
    control: ['whirlpool', 'frost', 'tide', 'beacon', 'broadside', 'sail'],
    newgear: ['mine', 'ballista', 'beacon', 'whalesong', 'tide', 'draught', 'compass', 'broadside', 'sail'],
  };
  const PASSIVES = new Set(['sail', 'compass', 'ram', 'net', 'school', 'tide', 'keel', 'loader', 'draught']);
  function pickChoice(g, arch) {
    const chs = g.levelup.choices;
    if (!chs || !chs.length) return false;
    const pref = PREF[arch] || PREF.gunner;
    const p = g.players[0];
    if (!p) return false;
    const P = p.weapons || {};
    const W = (window.__CFG && window.__CFG.weapons) || {};
    const EVO = (window.__CFG && window.__CFG.evolution) || { weaponLv: 2, passiveLv: 1 };
    const bot = g.__bot || (g.__bot = { lastId: null, streak: 0, rerollLv: -1 });
    const lvNow = (g.director && g.director.level) || p.level || 0;
    const repairAt = 0.32;
    const lowHp = !p.wreck && p.ship.hp < p.ship.maxHp * repairAt;
    const maxOf = (id) => (W[id] && W[id].maxLevel) || 3;
    const pairs = {};
    for (const evo of (window.__EVOLUTIONS || [])) pairs[evo.weapon] = evo.passive;
    const scoreOf = (c) => {
      if (c.evolve) return 1e6;
      const id = c.kind || c.id;
      if (id === 'repair') return lowHp ? 2e5 : 20;
      const cur = P[id] || 0;
      if (cur >= maxOf(id)) return -1e6;
      let s = 60;
      const k = pref.indexOf(id);
      if (k >= 0) s = 1000 - k * 10;
      if (PASSIVES.has(id)) {
        let need = false;
        for (const [wep, pas] of Object.entries(pairs)) {
          if (pas === id && (P[wep] || 0) >= (EVO.weaponLv || 2) && cur < (EVO.passiveLv || 1)) need = true;
        }
        s += need ? 900 : 40;
      } else if (pairs[id]) {
        const pc = P[pairs[id]] || 0;
        if (pc >= (EVO.passiveLv || 1) && cur === (EVO.weaponLv || 2) - 1) s += 700;
        else if (pc >= (EVO.passiveLv || 1) && cur >= (EVO.weaponLv || 2)) s += 500;
        if (pc < (EVO.passiveLv || 1) && cur >= (EVO.weaponLv || 2)) s -= 150;
      }
      if (id === bot.lastId && bot.streak >= 2) s -= 500;
      return s;
    };
    const scores = chs.map((c, i) => {
      if (!c || c.picked || (g.levelup.pickedSet && g.levelup.pickedSet.has(i))) return -1e7;
      if (g._choiceLegal && !g._choiceLegal(p, c)) return -1e7;
      return scoreOf(c);
    });
    const unpicked = scores.map((s, i) => (s > -1e6 ? i : -1)).filter((i) => i >= 0);
    if (!unpicked.length) { g.levelup._hardClose(); return true; }
    const allDead = scores.every((s) => s <= -1e5);
    const canReroll = g._freeReroll > 0 && g._rerollState && !g._rerollState.used
      && bot.rerollLv !== lvNow && (!g.levelup.picksRequired || g.levelup.picksLeft >= g.levelup.picksRequired);
    if (allDead && canReroll) { bot.rerollLv = lvNow; g._rerollChoices(); return true; }
    let best = unpicked[0], bestScore = -Infinity;
    for (const i of unpicked) if (scores[i] > bestScore) { bestScore = scores[i]; best = i; }
    const picked = chs[best];
    const pid = picked.kind || picked.id;
    if (pid === bot.lastId) bot.streak += 1; else { bot.lastId = pid; bot.streak = 1; }
    g._pickChoice(best);
    return true;
  }
  function steer(g, p) {
    const CONFIG = window.__CFG;
    const s = p.ship;
    const lastDx = p.__ldx || 0, lastDy = p.__ldy === undefined ? 1 : p.__ldy;
    const engage = +(g.__engage || 0);
    const boss = g.boss && g.boss.active ? g.boss : null;
    const recoverNow = !!boss && boss.state === 'recover';
    const fishes = g.fishSchool ? g.fishSchool.fishes : [];
    const threats = [];
    for (const f of fishes) {
      if (f.dead) continue;
      const dx = f.x - s.x, dy = f.y - s.y, d = Math.hypot(dx, dy);
      const r = f.kind === 'puffer' || f.kind === 'angler' ? 270 : 135;
      if (d < r) threats.push({ dx, dy, d, r, kind: f.kind });
    }
    for (const r of (g.mapGen && g.mapGen.map && g.mapGen.map.rocks) || []) {
      if (!r.tentacle) continue;
      if (engage >= 1 && recoverNow) continue;
      const dx = r.x - s.x, dy = r.y - s.y, d = Math.hypot(dx, dy);
      if (d < 170) threats.push({ dx, dy, d, r: 170, kind: 'tentacle' });
    }
    let orb = null, od = 1e18;
    for (const o of g.xpOrbs) {
      const dx = o.x - s.x, dy = o.y - s.y, d2 = dx * dx + dy * dy;
      if (d2 < od) { od = d2; orb = o; }
    }
    let item = null, idist = 1e18;
    if (CONFIG.items.maxCarry > 0 && p.items.length < CONFIG.items.maxCarry) {
      for (const n of g.itemNodes || []) {
        if (n.taken) continue;
        const dx = n.x - s.x, dy = n.y - s.y, d2 = dx * dx + dy * dy;
        if (d2 < idist) { idist = d2; item = n; }
      }
    }
    const storm = g.storm || null;
    const sr = storm ? g.stormRadius() : 0;
    const m = 260;
    let bestAng = 0, bestScore = -1e18;
    const N = 20;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2;
      const cx = Math.cos(a), cy = Math.sin(a);
      let sc = 0;
      for (const t of threats) {
        const ux = t.dx / (t.d || 1), uy = t.dy / (t.d || 1);
        const toward = cx * ux + cy * uy;
        let w = t.d < 80 ? 4.2 : t.kind === 'puffer' ? 3.2 : t.kind === 'angler' ? 3.0 : t.kind === 'tentacle' ? 3.0 : 2.0;
        if (engage >= 1 && recoverNow) w *= 0.12;
        sc -= toward * w * (1 - t.d / (t.r || 240));
      }
      if (orb) {
        const dx = orb.x - s.x, dy = orb.y - s.y, d = Math.hypot(dx, dy) || 1;
        sc += (cx * dx / d + cy * dy / d) * 1.9;
      }
      if (item) {
        const dx = item.x - s.x, dy = item.y - s.y, d = Math.hypot(dx, dy) || 1;
        sc += (cx * dx / d + cy * dy / d) * 0.85;
      }
      if (storm) {
        const dx = storm.cx - s.x, dy = storm.cy - s.y, d = Math.hypot(dx, dy) || 1;
        const w = d > sr * 0.72 ? 2.6 : 0.15;
        sc += (cx * dx / d + cy * dy / d) * w;
      }
      if (boss) {
        const dx = boss.x - s.x, dy = boss.y - s.y, d = Math.hypot(dx, dy) || 1;
        const ux = dx / d, uy = dy / d;
        const towardBoss = cx * ux + cy * uy;
        if (boss.state === 'recover') {
          const w = engage >= 1 ? 4.0 : 1.5;
          const near = engage >= 1 ? 60 : 150;
          if (d > near) sc += towardBoss * w;
        } else if (engage >= 2 && (boss.state === 'telegraph' || boss.state === 'sweep' || boss.state === 'rise')) {
          const ring = 350;
          if (d > ring + 40) sc += towardBoss * 3.2; else if (d < ring - 40) sc -= towardBoss * 3.2;
        } else if (d < 480) {
          sc -= towardBoss * (boss.state === 'sweep' || boss.state === 'telegraph' ? 4.0 : 2.8);
        }
      }
      if (s.x < m) sc += cx * 1.5;
      if (s.x > CONFIG.world.width - m) sc -= cx * 1.5;
      if (s.y < m) sc += cy * 1.5;
      if (s.y > CONFIG.world.height - m) sc -= cy * 1.5;
      sc += 0.28 * (cx * lastDx + cy * lastDy);
      if (sc > bestScore) { bestScore = sc; bestAng = a; }
    }
    p.__ldx = Math.cos(bestAng); p.__ldy = Math.sin(bestAng);
    g.input.channels[p.id] = { active: true, dx: p.__ldx, dy: p.__ldy, mag: 1 };
    if (p.skill && p.skill.cd <= 0) {
      let near = 0;
      for (const t of threats) if (t.d < 140) near++;
      const bossClose = boss && boss.state === 'recover' && Math.hypot(boss.x - s.x, boss.y - s.y) < 280;
      if (near >= 2 || bossClose || s.hp < s.maxHp * 0.6) g._castSkill(p);
    }
    if (p.items.length && p.itemCd <= 0) {
      const hurt = s.hp < s.maxHp * 0.82;
      const bossWindow = boss && boss.state === 'recover';
      const close = threats.some((t) => t.d < 180);
      if (bossWindow && p.items.includes('powder')) {
        g._useItem(p, p.items.indexOf('powder'));
      } else if (hurt) {
        const hi = p.items.findIndex((k) => k === 'repair' || k === 'raft' || k === 'ghost');
        g._useItem(p, hi >= 0 ? hi : 0);
      } else if (bossWindow || close) {
        g._useItem(p, 0);
      }
    }
  }
  function shape(g, p) {
    const map = g.mapGen && g.mapGen.map;
    return {
      map: map ? { styleId: map.styleId, biome: map.biome } : null,
      hp: p && p.ship ? +p.ship.hp.toFixed(1) : null,
      maxHp: p && p.ship ? +p.ship.maxHp.toFixed(1) : null,
      level: p ? p.level : null,
      weapons: p && p.weapons ? Object.fromEntries(Object.entries(p.weapons).filter(([k,v])=>v>0)) : {},
      evoNames: p && g._evolveNames ? g._evolveNames(p) : [],
      items: p && Array.isArray(p.items) ? p.items.slice() : [],
      ghost: !!(p && p.ghost),
    };
  }
  // 打完当前层（自然输赢），返回本层摘要
  function playLayer(g, arch, maxSeconds) {
    const DT = 1/30;
    const maxSteps = Math.ceil((maxSeconds + 30) * 30);
    const startT = g.director.time;
    let steps = 0, error = null, minHp = 9999, minRatio = 1, lastStandAt = null;
    try {
      for (; steps < maxSteps; steps++) {
        if (g.finished) break;
        if (g.levelup && g.levelup.active) { if (!pickChoice(g, arch)) break; continue; }
        for (const q of g.players) if (q && !q.wreck && q.ship.hp > 0) steer(g, q);
        g.update(DT);
        const q = g.players[0];
        if (q && q.ship) {
          if (q.ship.hp < minHp) minHp = q.ship.hp;
          if (q.ship.maxHp > 0) minRatio = Math.min(minRatio, q.ship.hp / q.ship.maxHp);
          if (q.usedLastStand && lastStandAt == null) lastStandAt = +g.director.time.toFixed(1);
        }
      }
    } catch (e) { error = String((e && e.stack) || e); }
    const p = g.players[0];
    const pend = g._pending || {};
    const eg = g.result && g.result.stats && g.result.stats.endgame;
    return {
      ok: !error, error, steps,
      scene: g.scene, finished: !!g.finished,
      layer: eg ? eg.layer : (g._eg ? g._eg.layer : 1),
      win: !!pend.win,
      duration: +(g.director.time - startT).toFixed(2),
      totalTime: +g.director.time.toFixed(2),
      kills: pend.kills || 0,
      score: pend.score || 0,
      relics: pend.relics || 0,
      cause: pend.cause || null,
      causeKey: pend.causeKey || null,
      hp: p ? +p.ship.hp.toFixed(1) : null,
      maxHp: p ? +p.ship.maxHp.toFixed(1) : null,
      minHp: minHp < 9000 ? +minHp.toFixed(1) : null,
      minHpPct: +(minRatio * 100).toFixed(0),
      lastStandAt,
      build: shape(g, p),
      result: {
        title: eg ? eg.resultTitle : null,
        subtitle: eg ? eg.subtitle : null,
        next: eg && eg.next ? eg.next.layer : null,
      bossKilled: !!g.bossKilled,
      modeEndgame: !!(g.mode && g.mode.endgame),
        preserved: eg ? eg.preserved : null,
        loot: eg ? eg.loot : null,
      },
      archived: (() => { try { return JSON.parse(JSON.stringify(g.archive.data.endgame || null)); } catch(e){ return null; } })(),
      metaRelics: g.meta ? g.meta.relics : null,
    };
  }
  function startSolo(g, seed, ship, arch) {

    g.seed = seed;
    g.__attrAlloc = false; g.__engage = 2;
    g.restart();
    g._worldReady = true; g._bake = null;
    const si = (g.menu.ships || []).findIndex((s) => s.id === ship);
    g.menu.selectedShip = si >= 0 ? si : 0;
    const mi = (g.menu.modes || []).findIndex((m) => m.id === 'solo');
    g.menu.selectedMode = mi >= 0 ? mi : 0;
    g.startRun();
    if (g._pendingStart) {
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false; g._startRunNow();
    }
    g.__bot = { lastId: null, streak: 0, rerollLv: -1 };
    const p = g.players[0];
    if (g.levelup && g.levelup.active) g.levelup.close();
    if (p && p.pendingLevels) { p.pendingLevels = 0; g._pendingLevels = 0; }
    return shape(g, p);
  }
  function clickResult(g, id) {
    if (!g.result || !g.result.active) return false;
    const b = g.result.buttons.find((x) => x.id === id);
    if (!b) return false;
    g.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
    return true;
  }
  return { pickChoice, steer, playLayer, startSolo, clickResult, shape };
})();
