#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-A2 前 90 秒节奏 · 可复跑 10 局采集器（all-10 口径，参照 B1-2 all-10）。

口径：
- 960×540 / DPR1 / 全新 context / 空 localStorage；从主菜单真实点击「起锚出海」进局（新手局）。
- 逻辑时钟固定 `update(1/30)`（director.time），走位由确定性 bot 写入 Input 通道（不注入经验/怪/随机数/跳关）。
- 选卡通过真实鼠标点击卡面命中区（A1 单面板双选，每级 2 张）；选择策略是普通玩家式构筑倾向：
  有进化卡先拿；否则补当前已锚定进化线缺件；再否则拿已有升级/流派倾向卡（不跳过面板、不读档）。
- 采集逐次 kill、逐次 XP、逐次面板/选择、逐秒状态、HUD 横幅、教学提示、进化/阶段变化。
- 不调用 _gainXp / _spawn* / _evolve / _pickChoice 直接改状态；仅读字段 + 包装只读记录。

用法：
  python3 -m http.server 8137 --bind 127.0.0.1 &
  python3 docs/handoff/P18-A2/tools/collect_a2.py --out docs/handoff/P18-A2/evidence/after \
    --seeds sim1,sim2,sim3,sim4,sim5,sim6,sim7,sim8,sim9,sim10 --observe-seconds 115
"""
import argparse, json, os, sys, time, statistics
from pathlib import Path
from playwright.sync_api import sync_playwright

DEFAULT_SEEDS = ['sim1', 'sim2', 'sim3', 'sim4', 'sim5', 'sim6', 'sim7', 'sim8', 'sim9', 'sim10']
PAIRS = {
    'broadside': 'sail', 'lightning': 'compass', 'lantern': 'net',
    'dolphin': 'school', 'tentacle': 'school', 'whalesong': 'school',
    'whirlpool': 'tide', 'frost': 'tide', 'mine': 'tide',
    'charge': 'ram', 'ballista': 'keel', 'beacon': 'compass',
}
_ALL_IDS = list(PAIRS.keys()) + list(PAIRS.values())
NEED_W = {k: 2 for k in _ALL_IDS}
NEED_W['broadside'] = 3
NEED_P = {k: 1 for k in _ALL_IDS}

INSTALL = r"""() => {
  const g = window.__game;
  if (window.__a2) return;
  const now = () => performance.now();
  const b = window.__a2 = {
    events: { kills: [], xp: [], levels: [], panels: [], picks: [], tips: [], banners: [], evolves: [], squads: [] },
    samples: [], errors: [], wall0: now(), lastSampleT: -1, stopT: 3.0, logicMode: true,
  };
  const tNow = () => (g.director ? g.director.time : 0);
  const origGain = g._gainXp.bind(g);
  g._gainXp = function (p, amount) {
    const t = tNow();
    const before = { level: p.level, xp: p.xp };
    const r = origGain(p, amount);
    b.events.xp.push({ t: +t.toFixed(3), amount, from: before.level, to: p.level });
    if (p.level > before.level) {
      b.events.levels.push({ t: +t.toFixed(3), from: before.level, to: p.level, source: 'natural_xp', amount });
    }
    return r;
  };
  const origDrop = g._dropXp.bind(g);
  g._dropXp = function (e) {
    if (g.director) {
      b.events.kills.push({
        t: +g.director.time.toFixed(3), kind: e.kind || '?', xp: e.xp || 1,
        x: Math.round(e.x), y: Math.round(e.y), src: e.src || '',
      });
    }
    return origDrop(e);
  };
  const origOpen = g._openChoices.bind(g);
  g._openChoices = function (p, opts = {}) {
    const rec = {
      t: +tNow().toFixed(3), level: p.level, pending: p.pendingLevels,
      xp: +p.xp.toFixed(2), reroll: !!opts.reroll, wall: now(),
    };
    b.events.panels.push(rec);
    const r = origOpen(p, opts);
    rec.source = g._choiceSource || null;
    rec.firstNaturalLv3At = g._firstNaturalLv3At != null ? +g._firstNaturalLv3At.toFixed(3) : null;
    rec.hint = g.levelup.hint || null;
    rec.title = g.levelup.title || null;
    rec.kind = g.levelup.kind || null;
    rec.choices = (g.levelup.choices || []).map((c) => c ? ({
      id: c.id, kind: c.kind, title: c.title, evolve: !!c.evolve, level: c.level,
    }) : null);
    return r;
  };
  const origPick = g._pickChoice.bind(g);
  g._pickChoice = function (i) {
    const p = g.players[(g.levelup.playerId != null ? g.levelup.playerId : 0)] || g.players[0];
    const ch = g.levelup.choices[i];
    const rec = {
      t: +tNow().toFixed(3), i, id: ch && ch.id, kind: ch && ch.kind,
      title: ch && ch.title, evolve: !!(ch && ch.evolve), level: p && p.level,
      wall: now(),
    };
    b.events.picks.push(rec);
    const ok = origPick(i);
    rec.ok = ok;
    return ok;
  };
  const origEvolve = g._evolve.bind(g);
  g._evolve = function (p, kind) {
    b.events.evolves.push({ t: +tNow().toFixed(3), kind, level: p && p.level });
    return origEvolve(p, kind);
  };
  if (g.onboarding) {
    const origPoll = g.onboarding.poll.bind(g.onboarding);
    g.onboarding.poll = function (t) {
      const tip = origPoll(t);
      if (tip) b.events.tips.push({ t: +t.toFixed(3), key: tip.key, text: tip.text, kind: 'poll' });
      return tip;
    };
    const origGuide = g.onboarding.guide.bind(g.onboarding);
    g.onboarding.guide = function (key) {
      const tip = origGuide(key);
      if (tip) b.events.tips.push({ t: +tNow().toFixed(3), key, text: tip.text, kind: 'guide' });
      return tip;
    };
  }
  if (g.hud && g.hud.onEvent) {
    const origOn = g.hud.onEvent.bind(g.hud);
    g.hud.onEvent = function (e) {
      if (e && e.type === 'banner') {
        b.events.banners.push({ t: +tNow().toFixed(3), text: e.text, color: e.color || null, long: !!e.long });
      }
      if (e && e.type === 'squadSpawn') {
        b.events.squads.push({ t: +tNow().toFixed(3), name: e.name, kinds: e.kinds || [], tip: e.tip || '' });
      }
      return origOn(e);
    };
    g.hud.__a2Wrapped = true;
  }
  function wrapHud() {
    if (!g.hud || g.hud.__a2Wrapped || typeof g.hud.onEvent !== 'function') return;
    g.hud.__a2Wrapped = true;
    const origOn = g.hud.onEvent.bind(g.hud);
    g.hud.onEvent = function (e) {
      if (e && e.type === 'banner') {
        b.events.banners.push({ t: +tNow().toFixed(3), text: e.text, color: e.color || null, long: !!e.long });
      }
      if (e && e.type === 'squadSpawn') {
        b.events.squads.push({ t: +tNow().toFixed(3), name: e.name, kinds: e.kinds || [], tip: e.tip || '' });
      }
      return origOn(e);
    };
  }
  const origStart = g._startRunNow.bind(g);
  g._startRunNow = function () {
    const r = origStart();
    wrapHud();
    b.events.runStart = { t: tNow(), wall: now() };
    if (b.logicMode) g.running = false;
    return r;
  };
  window.addEventListener('error', (e) => b.errors.push(String(e.message || e)));
  window.addEventListener('unhandledrejection', (e) => b.errors.push(String(e.reason || e)));

  function sample(t) {
    const p = g.players && g.players[0];
    const cam = g.camera;
    const fish = g.fishSchool ? g.fishSchool.fishes : [];
    let alive = 0, near = 1e9, near300 = 0, inView = 0, nf = null;
    if (p) {
      for (const f of fish) {
        if (f.dead) continue;
        alive++;
        const d = Math.hypot(f.x - p.ship.x, f.y - p.ship.y);
        if (d < near) { near = d; nf = f; }
        if (d < 300) near300++;
        if (cam) {
          const sx = (f.x - cam.x) * (cam.zoom || 1);
          const sy = (f.y - cam.y) * (cam.zoom || 1);
          if (sx >= -20 && sx <= g.viewW + 20 && sy >= -20 && sy <= g.viewH + 20) inView++;
        }
      }
    }
    let nfInfo = null;
    if (p && nf) {
      const rel = Math.atan2(nf.y - p.ship.y, nf.x - p.ship.x) - (p.ship.angle || 0);
      const wrap = Math.atan2(Math.sin(rel), Math.cos(rel));
      nfInfo = {
        dx: Math.round(nf.x - p.ship.x), dy: Math.round(nf.y - p.ship.y),
        kind: nf.kind, hp: +nf.hp.toFixed(1), relDeg: Math.round(wrap * 180 / Math.PI),
      };
    }
    return {
      t: +t.toFixed(3), sec: Math.floor(t + 1e-6),
      angleDeg: p ? Math.round((p.ship.angle || 0) * 180 / Math.PI) : null,
      bullets: g.cannon ? g.cannon.bullets.length : 0, nf: nfInfo, steerMode: p ? (p.__steerMode || null) : null,
      level: p ? p.level : 0, xp: p ? +p.xp.toFixed(2) : 0, nextXp: p ? p.nextXp : 0,
      pending: p ? p.pendingLevels : 0, kills: g.director.totalKills,
      hp: p ? +p.ship.hp.toFixed(1) : 0, maxHp: p ? p.ship.maxHp : 0,
      ship: p ? { x: Math.round(p.ship.x), y: Math.round(p.ship.y), vx: +(p.ship.vx || 0).toFixed(1), vy: +(p.ship.vy || 0).toFixed(1) } : null,
      fishAlive: alive, fishNear: near > 1e8 ? null : Math.round(near), fishNear300: near300, fishInView: inView,
      joystick: g.input && g.input.channels ? g.input.channels.map((ch) => ({ active: !!ch.active, dx: +ch.dx.toFixed(2), dy: +ch.dy.toFixed(2), mag: +ch.mag.toFixed(2) })) : [],
      phase: g.director.phase ? g.director.phase.name : null,
      evo: p ? g._evolveNames(p) : [], evoN: p ? g._evolvedCount(p) : 0,
      weapons: p ? { ...p.weapons } : null,
      banner: g.hud && g.hud.banner ? { text: g.hud.banner.text, t: +g.hud.banner.t.toFixed(2), dur: g.hud.banner.dur } : null,
      intro: g.hud && g.hud.intro ? { t: +g.hud.intro.t.toFixed(2), dur: g.hud.intro.dur } : null,
      tipQueue: g.onboarding ? g.onboarding.tips.map((x) => x.key) : [],
      lvActive: !!(g.levelup && g.levelup.active),
      result: !!(g.result && g.result.active),
      scene: g.scene,
    };
  }

  function steer() {
    const p = g.players && g.players[0];
    if (!p || p.wreck || p.ship.hp <= 0) return;
    const s = p.ship;
    const fish = g.fishSchool ? g.fishSchool.fishes : [];
    let orb = null, od = 1e18;
    for (const o of g.xpOrbs || []) {
      const d2 = (o.x - s.x) ** 2 + (o.y - s.y) ** 2;
      if (d2 < od) { od = d2; orb = o; }
    }
    let nearFish = null, fd = 1e18, nearDanger = null, dd = 1e18;
    for (const f of fish) {
      if (f.dead) continue;
      const dx = f.x - s.x, dy = f.y - s.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < fd) { fd = d; nearFish = f; }
      if ((f.kind === 'puffer' || f.kind === 'angler') && d < dd) { dd = d; nearDanger = f; }
    }
    const mapNow = g.mapGen && g.mapGen.map;
    if (mapNow && !g.__a2LosBlockers) {
      const bs = [];
      for (const r of mapNow.rocks || []) if (r && r.kind === 'ice' && !r.sunk) bs.push({ x: r.x, y: r.y, r: r.r || 40 });
      for (const L of mapNow.landmarks || []) if (L && L.type === 'coral') bs.push({ x: L.x, y: L.y, r: L.r || 48 });
      const mfx = mapNow.fx || {};
      for (const r of mfx.wrecks || []) bs.push({ x: r.x, y: r.y, r: r.r || 58 });
      for (const r of mfx.huts || []) bs.push({ x: r.x, y: r.y, r: 46 * (r.scale || 1) });
      for (const r of mfx.floes || []) if (!r.sunk) bs.push({ x: r.x, y: r.y, r: r.r || 40 });
      g.__a2LosBlockers = bs;
    }
    const losBlocked = (x1, y1) => {
      const bs = g.__a2LosBlockers || [];
      if (!bs.length) return false;
      const dxs = x1 - s.x, dys = y1 - s.y;
      for (const b of bs) {
        for (const k of [0.25, 0.5, 0.75, 1]) {
          const px = s.x + dxs * k, py = s.y + dys * k;
          const rr = b.r + 8;
          if ((px - b.x) ** 2 + (py - b.y) ** 2 < rr * rr) return true;
        }
      }
      return false;
    };
    let clearFish = null, clearD = 1e18;
    for (const f of fish) {
      if (f.dead) continue;
      const dx = f.x - s.x, dy = f.y - s.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > 720 || d >= clearD) continue;
      if (losBlocked(f.x, f.y)) continue;
      clearD = d; clearFish = f;
    }
    let dx = 0, dy = 0, mode = 'idle';
    const lowHp = s.hp < s.maxHp * 0.55;
    const targetFish = clearFish || nearFish;
    const targetD = clearFish ? clearD : fd;
    const tgt = nearDanger && dd < 240 ? nearDanger : targetFish;
    const td = nearDanger && dd < 240 ? dd : targetD;
    if (orb && Math.sqrt(od) <= 165 && !(nearDanger && dd < 140)) {
      dx = orb.x - s.x; dy = orb.y - s.y; mode = 'orb-collect';
    } else if (tgt && td <= 720) {
      const rx = (s.x - tgt.x) / td, ry = (s.y - tgt.y) / td;
      let ax = -ry * 0.95, ay = rx * 0.95;
      if (td > 260) { ax += -rx * 0.85; ay += -ry * 0.85; }
      else if (td < 130) { ax += rx * 0.38; ay += ry * 0.38; }
      if (nearDanger && dd < 260) { ax += rx * 1.1; ay += ry * 1.1; }
      dx = ax; dy = ay; mode = 'orbit';
    } else if (orb) {
      dx = orb.x - s.x; dy = orb.y - s.y; mode = 'orb-far';
    } else if (nearFish) {
      dx = nearFish.x - s.x; dy = nearFish.y - s.y; mode = 'approach';
    }
    for (const r of ((g.mapGen && g.mapGen.map && g.mapGen.map.rocks) || [])) {
      if (!r || r.sunk) continue;
      const rx = r.x - s.x, ry = r.y - s.y, d = Math.hypot(rx, ry) || 1;
      const dl = Math.hypot(dx, dy) || 1;
      const ahead = (rx * dx + ry * dy) / (d * dl);
      if (d < (r.r || 40) + 95 && ahead > 0.4) { dx += -ry / d * 1.3; dy += rx / d * 1.3; }
    }
    const m = 260, W = g.mapGen.map.width, H = g.mapGen.map.height;
    if (s.x < m) dx += 1;
    if (s.x > W - m) dx -= 1;
    if (s.y < m) dy += 1;
    if (s.y > H - m) dy -= 1;
    if (mode === 'evade' || mode === 'orbit') { dx += (p.__ldx || 0) * 0.2; dy += (p.__ldy || 0) * 0.2; }
    const len = Math.hypot(dx, dy) || 1;
    p.__ldx = dx / len; p.__ldy = dy / len; p.__steerMode = mode;
    const ch = g.input.channels[0];
    ch.active = true; ch.dx = dx / len; ch.dy = dy / len; ch.mag = 1;
    ch.originX = g.viewW * 0.22; ch.originY = g.viewH * 0.72;
    ch.knobX = ch.originX + (dx / len) * 54; ch.knobY = ch.originY + (dy / len) * 54;
    if (p.skill && p.skill.cd <= 0 && g._castSkill && g.director && g.director.time >= 10) {
      let near = 0;
      for (const f of fish) if (!f.dead && Math.hypot(f.x - s.x, f.y - s.y) < 130) near++;
      if (near >= 3 || lowHp) g._castSkill(p);
    }
    if (p.actions && p.actions.dashCd <= 0 && g._tryDash && g.director && g.director.time >= 3) {
      if (lowHp || (nearDanger && dd < 150)) g._tryDash(p);
    }
    if (p.items && p.items.length && p.itemCd <= 0) {
      if (s.hp < s.maxHp * 0.7 || (nearDanger && dd < 170)) {
        const hi = p.items.findIndex((k) => k === 'repair' || k === 'raft' || k === 'ghost');
        if (g._useItem) g._useItem(p, hi >= 0 ? hi : 0);
      }
    }
  }

  b.step = function (maxFrames) {
    const DT = 1 / 30;
    let frames = 0;
    while (frames < maxFrames) {
      if (g.scene !== 'game' || g.finished) break;
      if (g.levelup && g.levelup.active) break;
      steer();
      g.update(DT);
      frames++;
      const t = g.director ? g.director.time : 0;
      const sec = Math.floor(t + 1e-6);
      if (sec > b.lastSampleT) {
        b.lastSampleT = sec;
        b.samples.push(sample(t));
      }
      if (t >= b.stopT) break;
    }
    return {
      frames, t: g.director ? +g.director.time.toFixed(3) : 0,
      panel: !!(g.levelup && g.levelup.active), finished: !!g.finished, scene: g.scene,
    };
  };
  b.panelState = function () {
    if (!g.levelup || !g.levelup.active) return null;
    const p = g.players[(g.levelup.playerId != null ? g.levelup.playerId : 0)] || g.players[0];
    return {
      t: +tNow().toFixed(3), level: p.level, picksRequired: g.levelup.picksRequired, picksLeft: g.levelup.picksLeft,
      gate: g.levelup.gate,
      picked: [...(g.levelup.pickedSet || [])],
      cards: g.levelup.cards.map((r, i) => {
        const c = g.levelup.choices[i];
        return {
          i, x: r.x, y: r.y, w: r.w, h: r.h, gate: g.levelup.gate,
          id: c && c.id, kind: c && c.kind, title: c && c.title,
          evolve: !!(c && c.evolve), level: c && c.level, filler: !!(c && c.filler),
        };
      }),
      weapons: p ? { ...p.weapons } : {},
      hint: g.levelup.hint || null, kind: g.levelup.kind || null, title: g.levelup.title || null,
    };
  };
  b.settlePanel = function () {
    // 只推进面板自身入场时间/门槛（不推进 director.time，世界仍暂停）
    g.levelup.update(1 / 30);
    return b.panelState();
  };
  b.snapshot = function () { return sample(tNow()); };
}"""


def choose_card(panel):
    cards = [c for c in panel['cards'] if c['id'] and c['i'] not in panel['picked']]
    if not cards:
        return None
    weapons = panel.get('weapons') or {}
    def score(c):
        cid = c['kind'] or c['id']
        if c['evolve']:
            return 100000
        if c['filler'] or str(c['id']).startswith('repair'):
            return 0
        cur = weapons.get(cid, 0)
        best_steps = None
        for w, p in PAIRS.items():
            wcur = weapons.get(w, 0)
            pcur = weapons.get(p, 0)
            if wcur <= 0 and pcur <= 0:
                continue
            if wcur >= NEED_W[w] and pcur >= NEED_P[p]:
                continue
            nw = max(0, NEED_W[w] - min(wcur, NEED_W[w]))
            np = max(0, NEED_P[w] - min(pcur, NEED_P[w]))
            if cid == w and nw > 0:
                steps = (nw - 1) + np
            elif cid == p and np > 0:
                steps = nw + (np - 1)
            else:
                continue
            if best_steps is None or steps < best_steps:
                best_steps = steps
        s = 10
        if best_steps is not None:
            s += 5000 - best_steps * 100
        elif cur > 0:
            # 已有卡升级：若它所属进化线还没成型，而这条线已经不需要这张武器/被动的等级了，
            # 继续堆它不推进进化（普通玩家会先补另一件），只给低优先级。
            blocked = False
            any_ready = False
            for w, p in PAIRS.items():
                if cid not in (w, p):
                    continue
                wcur = weapons.get(w, 0)
                pcur = weapons.get(p, 0)
                ready = wcur >= NEED_W[w] and pcur >= NEED_P[p]
                if ready:
                    any_ready = True
                elif (cid == w and wcur >= NEED_W[w]) or (cid == p and pcur >= NEED_P[p]):
                    blocked = True
            s += 80 if any_ready else (100 if blocked else 300)
        elif cid in ('broadside', 'sail'):
            s += 220
        elif cid in PAIRS or cid in PAIRS.values():
            s += 120
        else:
            s += 40
        return s * 10 - c['i']
    return max(cards, key=score)


def run_one(browser, outdir, idx, seed, args):
    name = f'run-{idx:02d}'
    sdir = outdir / 'screenshots'
    sdir.mkdir(parents=True, exist_ok=True)
    ctx = browser.new_context(viewport={'width': args.width, 'height': args.height}, device_scale_factor=1)
    page = ctx.new_page()
    rec = {
        'run': idx, 'seed': seed, 'viewport': [args.width, args.height],
        'startedAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'freshContext': True, 'input': 'deterministic bot -> Input channel; real mouse clicks for cards',
        'logicStep': 'update(1/30)', 'url': f'http://127.0.0.1:{args.port}/preview.html?seed={seed}&tlm=off',
    }
    errors = []
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    try:
        page.goto(rec['url'], wait_until='domcontentloaded', timeout=30000)
        page.wait_for_function('window.__game && __game._worldReady && __game.menu', timeout=30000)
        page.evaluate(INSTALL)
        # 真实点击主菜单「起锚出海」，走新手入口（_noviceArmed=true）
        btn = page.evaluate("(()=>{const b=(__game.menu.buttons||[]).find(x=>x.id==='start'); return b?{x:b.x,y:b.y,w:b.w,h:b.h}:null;})()")
        rec['startButton'] = btn
        if not btn:
            raise RuntimeError('menu start button not found')
        page.mouse.click(btn['x'] + btn['w'] / 2, btn['y'] + btn['h'] / 2)
        page.wait_for_function("__game.scene==='game' && __game.players && __game.players.length>0", timeout=15000)
        st = page.evaluate("window.__a2.snapshot()")
        rec['shipAtStart'] = st.get('ship')
        rec['map'] = page.evaluate("({biome:__game.mapGen.map.biome,style:__game.mapGen.map.styleId,tpl:__game.mapGen.map.template,seed:__game.seed})")

        # 推进到 3.0s：真实鼠标按住左下 -> 摇杆可见 + 可操作证据 -> 停留截图
        page.evaluate("window.__a2.stopT = 3.0")
        page.evaluate("window.__a2.step(300)")
        jx, jy = args.width * 0.22, args.height * 0.72
        page.mouse.move(jx, jy)
        page.mouse.down()
        page.mouse.move(jx + 48, jy - 14, steps=3)
        page.wait_for_timeout(30)
        drag = page.evaluate("(()=>{const c=__game.input.channels[0]; return {active:!!c.active,dx:+c.dx.toFixed(2),dy:+c.dy.toFixed(2),mag:+c.mag.toFixed(2),originX:Math.round(c.originX),originY:Math.round(c.originY),knobX:Math.round(c.knobX),knobY:Math.round(c.knobY)};})()")
        page.evaluate("__game.render()")
        page.screenshot(path=str(sdir / f'{name}-03s.png'))
        st3 = page.evaluate("window.__a2.snapshot()")
        page.mouse.up()
        page.wait_for_timeout(20)
        rec['at3s'] = {
            't': st3['t'], 'ship': st3.get('ship'), 'fishAlive': st3.get('fishAlive'),
            'fishInView': st3.get('fishInView'), 'fishNear': st3.get('fishNear'),
            'joystick': st3.get('joystick'), 'realDrag': drag, 'intro': st3.get('intro'), 'banner': st3.get('banner'),
            'lvActive': st3.get('lvActive'), 'screenShip': page.evaluate(
                "(()=>{const g=__game,c=g.camera,p=g.players[0]; const sx=(p.ship.x-c.x)*(c.zoom||1), sy=(p.ship.y-c.y)*(c.zoom||1); return {x:sx,y:sy,onScreen:sx>=0&&sx<=g.viewW&&sy>=0&&sy<=g.viewH};})()"),
            'inputEnabled': page.evaluate("!!(__game.input&&__game.input.enabled)"),
        }

        # 分段推进；遇到面板用真实鼠标点击卡片（每级 2 张）
        shot_times = [float(x) for x in (args.shots or '').split(',') if x and 3.05 < float(x) <= args.observe_seconds]
        si = 0
        shots_done = []
        evo_seen = 0
        page.evaluate(f"window.__a2.stopT = {args.observe_seconds + 0.5}")
        panel_log = []
        card_shots = 0
        for _ in range(160):
            next_stop = shot_times[si] if si < len(shot_times) else args.observe_seconds + 0.5
            page.evaluate("(t) => { window.__a2.stopT = t; }", next_stop)
            res = page.evaluate("window.__a2.step(900)")
            if res['scene'] != 'game':
                break
            if res['finished']:
                break
            if res['panel']:
                # 等入场门槛/动画结束
                for _k in range(30):
                    ps = page.evaluate("window.__a2.settlePanel()")
                    if ps['gate'] <= 0 and ps['t'] >= 0:
                        break
                # 轻微等到卡片出现动画接近完成（不推进世界时间）
                page.evaluate("for(let i=0;i<8;i++) __game.levelup.update(1/30)")
                for _pick_try in range(6):
                    ps = page.evaluate("window.__a2.panelState()")
                    pick = choose_card(ps)
                    if not pick:
                        break
                    if card_shots < 2 and len(panel_log) == 0:
                        page.evaluate("__game.render()")
                        page.screenshot(path=str(sdir / f'{name}-first-panel.png'))
                        card_shots += 1
                    cx = pick['x'] + pick['w'] / 2
                    cy = pick['y'] + pick['h'] / 2
                    page.mouse.click(cx, cy)
                    page.wait_for_timeout(40)
                    ps2 = page.evaluate("window.__a2.panelState()")
                    panel_log.append({
                        't': ps['t'], 'level': ps['level'], 'picksRequired': ps['picksRequired'],
                        'picksLeftBefore': ps['picksLeft'], 'offered': [c['id'] for c in ps['cards']],
                        'chose': pick['id'], 'choseEvolve': pick['evolve'],
                        'kind': ps.get('kind'), 'title': ps.get('title'),
                        'afterActive': bool(ps2),
                    })
                    if not ps2:
                        break
                    if ps2 and len(ps2.get('picked', [])) <= len(ps.get('picked', [])):
                        raise RuntimeError(f"card click missed: card={pick} ps={ps} ps2={ps2}")
                    page.wait_for_timeout(10)
                if not page.evaluate("!!(__game.levelup && __game.levelup.active)"):
                    page.wait_for_timeout(30)
                evo_now = page.evaluate("window.__a2.events.evolves.length")
                if evo_now > evo_seen:
                    first_evo_shot = (evo_seen == 0)
                    evo_seen = evo_now
                    if first_evo_shot:
                        try:
                            # 推 ~0.42s 让进化事件进 HUD（名字/慢动作）再截图；只截首次进化
                            page.evaluate("(()=>{const s=window.__a2.stopT; window.__a2.stopT=__game.director.time+0.42; window.__a2.step(30); window.__a2.stopT=s;})()")
                            page.evaluate("__game.render()")
                            page.screenshot(path=str(sdir / f'{name}-first-evo.png'))
                            shots_done.append({'t': page.evaluate("+__game.director.time.toFixed(2)"), 'kind': 'evolve', 'file': f'{name}-first-evo.png'})
                        except Exception:
                            pass
            if res['t'] >= args.observe_seconds:
                break
            if res['panel']:
                continue
            if si < len(shot_times) and res['t'] >= shot_times[si] - 0.02:
                page.evaluate("__game.render()")
                fname = f'{name}-{int(round(shot_times[si])):02d}s.png'
                page.screenshot(path=str(sdir / fname))
                shots_done.append({'t': res['t'], 'kind': 'shot', 'file': fname})
                si += 1
        # 收尾渲染 90s 截图（若还在局内）
        try:
            page.evaluate("__game.render()")
            page.screenshot(path=str(sdir / f'{name}-end.png'))
        except Exception:
            pass
        probe = page.evaluate("({events:window.__a2.events, samples:window.__a2.samples, errors:window.__a2.errors})")
        final = page.evaluate("(()=>{const g=__game,p=g.players&&g.players[0]; return {t:g.director?g.director.time:0,scene:g.scene,finished:!!g.finished,level:p&&p.level,hp:p&&p.ship.hp,kills:g.director&&g.director.totalKills,firstEvoAt:g._firstEvoAt!=null?g._firstEvoAt:null,firstNaturalLv3At:g._firstNaturalLv3At!=null?g._firstNaturalLv3At:null,evo:p&&g._evolveNames(p),weapons:p&&p.weapons};})()")
        rec.update({
            'status': 'completed', 'final': final, 'panels': probe['events']['panels'], 'panelPicks': panel_log,
            'picks': probe['events']['picks'], 'kills': probe['events']['kills'], 'levels': probe['events']['levels'],
            'xpEvents': probe['events']['xp'], 'tips': probe['events']['tips'], 'banners': probe['events']['banners'],
            'squads': probe['events']['squads'], 'evolves': probe['events']['evolves'],
            'shots': shots_done,
            'samples': probe['samples'], 'errors': (probe['errors'] or []) + errors,
        })
    except Exception as e:
        rec['status'] = 'error'
        rec['exception'] = repr(e)
        try:
            rec['failureState'] = page.evaluate("window.__game ? {scene:__game.scene,t:__game.director&&__game.director.time,lv:__game.levelup&&__game.levelup.active} : null")
            page.screenshot(path=str(sdir / f'{name}-FAIL.png'))
        except Exception:
            pass
    finally:
        rec['endedAt'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
        (outdir / f'{name}.json').write_text(json.dumps(rec, ensure_ascii=False, indent=2), encoding='utf-8')
        ctx.close()
    return rec


def summarize(outdir, recs):
    rows = []
    summary_rows = []
    for rec in recs:
        if rec.get('status') != 'completed':
            rows.append({'run': rec['run'], 'seed': rec['seed'], 'status': rec.get('status'), 'error': rec.get('exception')})
            continue
        samples = rec.get('samples', [])
        kills = [k for k in rec.get('kills', []) if 0 <= k['t'] <= 30]
        # 0-30s no-kill gap (prev=0, end=30)
        gaps = []
        prev = 0.0
        for k in sorted(kills, key=lambda x: x['t']):
            gaps.append((k['t'] - prev, prev, k['t']))
            prev = k['t']
        gaps.append((30.0 - prev, prev, 30.0))
        longest_gap = max(gaps, key=lambda x: x[0])
        nat = rec.get('final', {}).get('firstNaturalLv3At')
        if nat is None:
            lv = [e for e in rec.get('levels', []) if e.get('from') == 2 and e.get('to') == 3]
            nat = lv[0]['t'] if lv else None
        first_evo = rec.get('final', {}).get('firstEvoAt')
        if first_evo is None and rec.get('evolves'):
            first_evo = rec['evolves'][0]['t']
        # path ready before 110: derived from samples (weapon/passive levels)
        ready_at = None
        for s in samples:
            if s['t'] > 110:
                break
            w = s.get('weapons') or {}
            for wp, pp in PAIRS.items():
                if (w.get(wp, 0) >= NEED_W[wp] and w.get(pp, 0) >= NEED_P[pp]):
                    if ready_at is None or s['t'] < ready_at[0]:
                        ready_at = (s['t'], wp, pp)
                    break
        seen_evo_card_110 = [p for p in rec.get('panels', []) if p.get('t', 999) <= 110 and any((c or {}).get('evolve') for c in (p.get('choices') or []))]
        # stage changes: banners + phase changes + squads within 0-90
        stages = []
        last_phase = None
        for s in samples:
            if s['t'] > 90:
                break
            if s.get('phase') and s['phase'] != last_phase:
                if last_phase is not None:
                    stages.append({'t': s['t'], 'kind': 'phase', 'text': s['phase']})
                last_phase = s['phase']
        for b in rec.get('banners', []):
            if 0 <= b['t'] <= 90:
                stages.append({'t': b['t'], 'kind': 'banner', 'text': b['text']})
        for q in rec.get('squads', []):
            if 0 <= q['t'] <= 90:
                stages.append({'t': q['t'], 'kind': 'squad', 'text': q['name']})
        # tips duplicate check
        tip_keys = [t['key'] for t in rec.get('tips', [])]
        rows.append({
            'run': rec['run'], 'seed': rec['seed'], 'status': rec['status'],
            'biome': (rec.get('map') or {}).get('biome'),
            'firstNaturalLv3At': round(nat, 3) if nat is not None else None,
            'firstUpgradeIn25to40': bool(nat is not None and 25 <= nat <= 40),
            'longestNoKillGap0to30': round(longest_gap[0], 3),
            'kills0to30': len(kills),
            'firstEvoAt': round(first_evo, 3) if first_evo is not None else None,
            'pathReadyAt110': ready_at,
            'evoCardOfferedBy110': len(seen_evo_card_110) > 0,
            'at3sFishInView': (rec.get('at3s') or {}).get('fishInView'),
            'at3sShipOnScreen': ((rec.get('at3s') or {}).get('screenShip') or {}).get('onScreen'),
            'at3sJoystickActive': bool(((rec.get('at3s') or {}).get('realDrag') or {}).get('active')) and ((rec.get('at3s') or {}).get('realDrag') or {}).get('mag', 0) > 0,
            'tips': tip_keys, 'tipDuplicates': sorted({k for k in tip_keys if tip_keys.count(k) > 1}),
            'panels': len(rec.get('panels', [])),
            'stageChanges0to90': len(stages),
            'stageList': sorted(stages, key=lambda x: x['t'])[:20],
            'errors': len(rec.get('errors', [])),
        })
    up_times = [r['firstNaturalLv3At'] for r in rows if r.get('firstNaturalLv3At') is not None]
    evo_times = [r['firstEvoAt'] for r in rows if r.get('firstEvoAt') is not None]
    summary = {
        'runCount': len(recs), 'completed': sum(1 for r in rows if r.get('status') == 'completed'),
        'firstUpgradeDefinition': 'natural XP Lv2 -> Lv3; 6s opening supply excluded',
        'firstUpgradeTimes': up_times,
        'firstUpgradeIn25to40': sum(1 for r in rows if r.get('firstUpgradeIn25to40')),
        'firstUpgradeMedian': round(statistics.median(up_times), 3) if up_times else None,
        'firstUpgradeMin': min(up_times) if up_times else None,
        'firstUpgradeMax': max(up_times) if up_times else None,
        'longestNoKillGapMax': max([r.get('longestNoKillGap0to30') for r in rows if r.get('longestNoKillGap0to30') is not None], default=None),
        'runsNoOver6sGap': sum(1 for r in rows if (r.get('longestNoKillGap0to30') or 99) <= 6),
        'firstEvoTimes': evo_times,
        'firstEvoMedian': round(statistics.median(evo_times), 3) if evo_times else None,
        'runsEvolvedBy110': sum(1 for r in rows if r.get('firstEvoAt') is not None and r['firstEvoAt'] <= 110),
        'runsPathReadyBy110': sum(1 for r in rows if r.get('pathReadyAt110') is not None),
        'runsEvoCardOfferedBy110': sum(1 for r in rows if r.get('evoCardOfferedBy110')),
        'runs3sEvidence': sum(1 for r in rows if r.get('at3sFishInView') and r['at3sFishInView'] > 0 and r.get('at3sShipOnScreen') and r.get('at3sJoystickActive')),
        'runs3StageChanges': sum(1 for r in rows if (r.get('stageChanges0to90') or 0) >= 3),
        'runsTipNoDup': sum(1 for r in rows if not r.get('tipDuplicates')),
        'runsZeroErrors': sum(1 for r in rows if r.get('errors') == 0),
        'rows': rows,
    }
    (outdir / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    (outdir / 'runs.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding='utf-8')
    return summary


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--seeds', default=','.join(DEFAULT_SEEDS))
    ap.add_argument('--observe-seconds', type=float, default=115)
    ap.add_argument('--width', type=int, default=960)
    ap.add_argument('--height', type=int, default=540)
    ap.add_argument('--port', type=int, default=8137)
    ap.add_argument('--chrome', default=os.environ.get('CHROME_PATH') or '/opt/google/chrome/chrome')
    ap.add_argument('--shots', default='', help='逗号分隔的节点秒数：到点渲染并截图（如 9,30,40,60,90）')
    ap.add_argument('--from-run', type=int, default=1)
    ap.add_argument('--count', type=int, default=0)
    args = ap.parse_args()
    out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
    seeds = [s.strip() for s in args.seeds.split(',') if s.strip()]
    if args.count:
        seeds = seeds[args.from_run - 1: args.from_run - 1 + args.count]
    recs = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, executable_path=args.chrome,
            args=['--no-sandbox', '--enable-unsafe-swiftshader'])
        for i, seed in enumerate(seeds, start=1):
            rec = run_one(browser, out, i, seed, args)
            recs.append(rec)
            fin = rec.get('final') or {}
            print(json.dumps({
                'run': i, 'seed': seed, 'status': rec['status'],
                'firstNatural': fin.get('firstNaturalLv3At'), 'firstEvo': fin.get('firstEvoAt'),
                't': fin.get('t'), 'level': fin.get('level'), 'errors': len(rec.get('errors', [])),
                'exception': rec.get('exception'),
            }, ensure_ascii=False), flush=True)
        browser.close()
    summary = summarize(out, recs)
    print(json.dumps({k: v for k, v in summary.items() if k != 'rows'}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
