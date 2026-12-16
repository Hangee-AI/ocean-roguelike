#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-A6 潮汐契约校验：3/3 可触发、可拒绝（拒绝不扣东西）、接受效果与结算正确、地图/结算/图鉴对齐。
用法：python3 docs/handoff/P18-A6/artifacts/verify_p18a6_contracts.py > docs/handoff/P18-A6/verify-contracts.json
"""
import importlib.util
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[4]
spec = importlib.util.spec_from_file_location("regress_run", ROOT / "tools/regress/run.py")
R = importlib.util.module_from_spec(spec)
spec.loader.exec_module(R)
from playwright.sync_api import sync_playwright

JS = r"""
async () => {
  const mod = await import('./js/contracts.js');
  const codex = await import('./js/codexdata.js');
  const cfg = await import('./js/config.js');
  const { CONTRACTS, CONTRACT_ORDER } = mod;
  const g = __game;
  const c = g.contracts;
  const checks = [];
  const failures = [];
  const ok = (name, cond, detail) => {
    checks.push({ name, pass: !!cond, detail: detail === undefined ? '' : detail });
    if (!cond) failures.push(`${name}${detail === undefined ? '' : ` :: ${detail}`}`);
  };
  const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got=${JSON.stringify(got)} want=${JSON.stringify(want)}`);
  const fresh = () => {
    __R.start('solo');
    g.sound.update = () => {};
    g.sound.play = () => {};
    g.hud.update = () => {};
    const p = g.players[0];
    p.ship.maxHp = 100; p.ship.hp = 100; p.ship.invincible = 9999;
    p.items = ['repair', 'sail'];
    return p;
  };
  const tune = () => {
    const out = g.mode.tunePhase(g.director.phase);
    return { spawnRate: +out.spawnRate.toFixed(6), cap: out.cap, speedMul: +out.speedMul.toFixed(6), dmgMul: +out.dmgMul.toFixed(6) };
  };
  const openOffer = (id, roll) => {
    const pl = c.plans.find((x) => x.id === id);
    if (!pl) return null;
    for (const q of c.plans) q.offered = (q.id !== id);
    pl.roll = roll === undefined ? 0.001 : roll;
    c.t = pl.at - 0.01;
    c.lastDirTime = g.director.time;
    for (let i = 0; i < 90 && !c.activeOffer; i++) g.update(1 / 30);
    if (!c.activeOffer || c.activeOffer.id !== id) return null;
    g.render();
    return { id, layout: c.offerLayout };
  };
  const tapBtn = (which) => {
    const b = c.offerLayout && c.offerLayout[which];
    if (!b) return false;
    g.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
    return true;
  };
  const stateSnap = (p) => ({
    hp: Math.round(p.ship.hp * 1000) / 1000,
    maxHp: p.ship.maxHp,
    items: p.items.slice(),
    cannonEvolved: !!p.cannon.evolved,
    weaponRate: c.weaponRate(),
    tune: tune(),
    metaRelics: g.meta ? g.meta.relics : null,
    pending: !!g._pending,
  });

  // 1) 定义/卡面/概率/无新货币
  eq('契约数量 3', CONTRACT_ORDER.length, 3);
  ok('构造函数已接 ContractGame', g.constructor.name === 'ContractGame', g.constructor.name);
  for (const id of ['heavyTide', 'calmSea', 'sacrifice']) {
    const d = CONTRACTS[id];
    ok(`${id}: 定义完整`, !!d && d.id === id && d.name && d.rule && d.cost && d.benefit && d.refuse);
    ok(`${id}: 出现时机与概率`, !!d && d.offerAt > 0 && d.chance > 0 && d.chance < 1
      && !!d.trigger && d.trigger.at === d.offerAt && d.trigger.chance === d.chance && !!d.trigger.timing,
      `${d && d.offerAt}s / ${d && d.chance}`);
    ok(`${id}: 图鉴条目已挂 08 海图`, !!codex.MAPS[id] && codex.MAP_ORDER.includes(id) && codex.MAPS[id].name === d.name);
  }
  eq('CONFIG.meta 未新增货币/字段', Object.keys(cfg.CONFIG.meta).sort(), ['relicPerKill', 'relicWin', 'score', 'upgrades']);

  // 2) 概率门：roll >= chance 不出现；roll < chance 可触发（走真实 update/afterUpdate）
  fresh();
  ok('概率门: 未中签不出现', openOffer('heavyTide', 0.99) === null);
  // 上一步把 offered 标记改过；重新开一局验证触发
  fresh();
  const trig = {};
  for (const id of CONTRACT_ORDER) {
    fresh();
    const o = openOffer(id, 0.001);
    trig[id] = !!o;
    ok(`${id}: 可由真实 update 触发`, !!o && c.activeOffer && c.activeOffer.id === id);
    if (o) {
      const L = o.layout;
      ok(`${id}: 卡面可渲染且按钮坐标有限`,
        !!L && [L.reject, L.accept].every((b) => b && Number.isFinite(b.x) && Number.isFinite(b.y) && b.w > 0 && b.h > 0));
      c.resolve(id, false, 'verify-close');
    }
  }

  // 3) 拒绝：三契约都不扣任何东西
  const rejectRows = [];
  for (const id of CONTRACT_ORDER) {
    const p = fresh();
    const o = openOffer(id, 0.001);
    const before = stateSnap(p);
    const storeBefore = c.store.contract[id].rejected | 0;
    const tapped = o ? tapBtn('reject') : false;
    const after = stateSnap(p);
    const row = {
      id, tapped,
      activeOfferClosed: !c.activeOffer,
      offerState: c.offers[id],
      acceptedEmpty: c.accepted.size === 0,
      rejectedFlag: c.rejected.has(id),
      stateEqual: JSON.stringify(before) === JSON.stringify(after),
      storeRejectedInc: (c.store.contract[id].rejected | 0) === storeBefore + 1,
      before, after,
    };
    rejectRows.push(row);
    ok(`${id}: 可拒绝且按钮命中`, tapped && row.activeOfferClosed && row.offerState === 'rejected');
    ok(`${id}: 拒绝不扣东西（船体/补给/进化/压力/遗物原样）`, row.stateEqual, JSON.stringify({ before, after }));
    ok(`${id}: 拒绝记录到契约档`, row.rejectedFlag && row.storeRejectedInc);
  }

  // 4) 接受：重潮
  const acceptRows = {};
  {
    const p = fresh();
    const base = tune();
    const o = openOffer('heavyTide', 0.001);
    const tapped = o ? tapBtn('accept') : false;
    const aft = tune();
    const exp = {
      spawnRate: base.spawnRate * CONTRACTS.heavyTide.effect.spawn,
      cap: Math.max(6, Math.round(base.cap * CONTRACTS.heavyTide.effect.cap)),
      speedMul: base.speedMul * CONTRACTS.heavyTide.effect.speed,
      dmgMul: base.dmgMul * CONTRACTS.heavyTide.effect.dmg,
    };
    // 卡质：全普通卡时 afterChoices 必须补一张高质卡
    g.levelup.open([
      { kind: 'repair', id: 'repair', title: '船体修理', desc: '回复', level: '消耗品' },
      { kind: 'broadside', id: 'broadside', title: '舷侧火炮', desc: '升级', level: 'Lv1 → Lv2' },
      { kind: 'sail', id: 'sail', title: '风帆', desc: '升级', level: 'Lv0 → Lv1' },
    ], null, null, p.weapons, null);
    c.afterChoices(p);
    const choices = g.levelup.choices.slice();
    const hasHigh = choices.some((x) => x && (x.evolve || x.rarity === 'newWeapon' || x.oneAway));
    g.levelup.close();
    g.director.totalKills = 10; g.director.time = 100; g.bossKilled = false;
    g._finishRun(true);
    const pend = g._pending;
    const expectedRelics = Math.round((10 * cfg.CONFIG.meta.relicPerKill + cfg.CONFIG.meta.relicWin) * CONTRACTS.heavyTide.effect.relicMul);
    const row = {
      id: 'heavyTide', tapped,
      accepted: c.accepted.has('heavyTide'),
      base, after: aft, expected: exp,
      tuneMatched: Math.abs(aft.spawnRate - exp.spawnRate) < 1e-5 && aft.cap === exp.cap
        && Math.abs(aft.speedMul - exp.speedMul) < 1e-5 && Math.abs(aft.dmgMul - exp.dmgMul) < 1e-5,
      cardBoosted: hasHigh && c.cardBoosts >= 1,
      boostCard: choices.find((x) => x && (x.rarity === 'newWeapon' || x.oneAway || x.evolve)) || null,
      relicsBefore: 10 + cfg.CONFIG.meta.relicWin,
      relicsAfter: pend.relics,
      expectedRelics,
      contract: pend.contract,
      resultCard: g.result.stats && g.result.stats.nextStep,
      codex: codex.entryView('maps', 'heavyTide', g.archive.data),
    };
    acceptRows.heavyTide = row;
    ok('heavyTide: 接受生效', tapped && row.accepted);
    ok('heavyTide: 敌群更密更凶倍率与卡面一致', row.tuneMatched, JSON.stringify({ base, aft, exp }));
    ok('heavyTide: 升级卡质提升（全普通卡→补高质卡）', row.cardBoosted, JSON.stringify(choices.map((x) => [x.id, x.rarity])));
    ok('heavyTide: 遗物结算 +35% 精确', pend.relics === expectedRelics, `${pend.relics} != ${expectedRelics}`);
    ok('heavyTide: 结算页契约卡对齐', !!row.resultCard && String(row.resultCard.title).includes('重潮'), JSON.stringify(row.resultCard));
    ok('heavyTide: 图鉴收录且名称对齐', g.archive.unlocked('maps', 'heavyTide') === true && row.codex && row.codex.name === CONTRACTS.heavyTide.name);
    g._settleRun();
  }

  // 5) 接受：静海
  {
    const p = fresh();
    const base = tune();
    const o = openOffer('calmSea', 0.001);
    const tapped = o ? tapBtn('accept') : false;
    const aft = tune();
    const exp = {
      spawnRate: base.spawnRate * CONTRACTS.calmSea.effect.spawn,
      cap: Math.max(6, Math.round(base.cap * CONTRACTS.calmSea.effect.cap)),
      speedMul: base.speedMul * CONTRACTS.calmSea.effect.speed,
      dmgMul: base.dmgMul * CONTRACTS.calmSea.effect.dmg,
    };
    const rate = c.weaponRate();
    // 接受后实跑几秒：武器停火，不应有击杀
    __R.run(4);
    const killsAfterRun = g.director.totalKills;
    g.director.totalKills = 0; g.director.time = 100; g.bossKilled = false;
    g._finishRun(true);
    const pend = g._pending;
    const baseRelics = 0 + cfg.CONFIG.meta.relicWin;
    const calmBonus = Math.floor(100 / CONTRACTS.calmSea.effect.interval) * CONTRACTS.calmSea.effect.relicStep;
    const expectedRelics = Math.round((baseRelics + calmBonus) * CONTRACTS.calmSea.effect.winMul);
    const row = {
      id: 'calmSea', tapped,
      accepted: c.accepted.has('calmSea'),
      base, after: aft, expected: exp, weaponRate: rate,
      tuneMatched: Math.abs(aft.spawnRate - exp.spawnRate) < 1e-5 && aft.cap === exp.cap
        && Math.abs(aft.speedMul - exp.speedMul) < 1e-5 && Math.abs(aft.dmgMul - exp.dmgMul) < 1e-5,
      killsAfterRun,
      relicsBase: baseRelics, calmBonus, relicsAfter: pend.relics, expectedRelics,
      contract: pend.contract,
      resultCard: g.result.stats && g.result.stats.nextStep,
      codex: codex.entryView('maps', 'calmSea', g.archive.data),
    };
    acceptRows.calmSea = row;
    ok('calmSea: 接受生效', tapped && row.accepted);
    ok('calmSea: 武器停火（weaponRate=0）', rate === 0 && killsAfterRun === 0, `rate=${rate} kills=${killsAfterRun}`);
    ok('calmSea: 敌群变稀变慢倍率与卡面一致', row.tuneMatched, JSON.stringify({ base, aft, exp }));
    ok('calmSea: 遗物结算公式精确', pend.relics === expectedRelics, `${pend.relics} != ${expectedRelics} (base ${baseRelics}+${calmBonus})`);
    ok('calmSea: 结算页契约卡对齐', !!row.resultCard && String(row.resultCard.title).includes('静海'), JSON.stringify(row.resultCard));
    ok('calmSea: 图鉴收录且名称对齐', g.archive.unlocked('maps', 'calmSea') === true && row.codex && row.codex.name === CONTRACTS.calmSea.name);
    g._settleRun();
  }

  // 6) 接受：献祭（有补给 + 无补给兜底）
  {
    const p = fresh();
    p.ship.maxHp = 100; p.ship.hp = 100; p.items = ['repair', 'sail'];
    const o = openOffer('sacrifice', 0.001);
    const tapped = o ? tapBtn('accept') : false;
    const row1 = {
      tapped,
      accepted: c.accepted.has('sacrifice'),
      maxHp: p.ship.maxHp, hp: p.ship.hp, items: p.items.slice(),
      evolved: !!p.cannon.evolved,
      evoNames: g._evolveNames(p),
      sacrifice: c.sacrifice ? { ...c.sacrifice } : null,
    };
    g.director.totalKills = 5; g.director.time = 30; g.bossKilled = false;
    g._finishRun(true);
    const pend = g._pending;
    const expectedRelics = 5 * cfg.CONFIG.meta.relicPerKill + cfg.CONFIG.meta.relicWin;
    row1.contract = pend.contract;
    row1.relicsAfter = pend.relics;
    row1.expectedRelics = expectedRelics;
    row1.resultCard = g.result.stats && g.result.stats.nextStep;
    row1.codex = codex.entryView('maps', 'sacrifice', g.archive.data);
    acceptRows.sacrifice = row1;
    ok('sacrifice: 接受生效', row1.tapped && row1.accepted);
    ok('sacrifice: 最大船体 -25% 且当前船体被夹住', row1.maxHp === 75 && row1.hp === 75, `${row1.maxHp}/${row1.hp}`);
    ok('sacrifice: 失去 1 件已有补给', JSON.stringify(row1.items) === JSON.stringify(['repair']), JSON.stringify(row1.items));
    ok('sacrifice: 舷炮立刻进化连环炮阵', row1.evolved === true && row1.evoNames.includes('连环炮阵'));
    ok('sacrifice: 不可逆（已记入本局契约且不返还）', row1.contract && row1.contract.accepted.includes('sacrifice') && row1.sacrifice && row1.sacrifice.evolved === 'broadside');
    ok('sacrifice: 遗物不被额外扣/加', pend.relics === expectedRelics, `${pend.relics} != ${expectedRelics}`);
    ok('sacrifice: 结算页契约卡对齐', !!row1.resultCard && String(row1.resultCard.title).includes('献祭'));
    ok('sacrifice: 图鉴收录且名称对齐', g.archive.unlocked('maps', 'sacrifice') === true && row1.codex && row1.codex.name === CONTRACTS.sacrifice.name);
    g._settleRun();

    // 无补给兜底：再扣 10% 最大船体
    const p2 = fresh();
    p2.ship.maxHp = 100; p2.ship.hp = 100; p2.items = [];
    const o2 = openOffer('sacrifice', 0.001);
    const t2 = o2 ? tapBtn('accept') : false;
    const afterCut = Math.max(1, 100 - Math.round(100 * 0.25));
    const expectedMax = Math.max(1, afterCut - Math.max(1, Math.round(afterCut * 0.10)));
    row1.noItem = { tapped: t2, maxHp: p2.ship.maxHp, expectedMax, evolved: !!p2.cannon.evolved, sacrifice: c.sacrifice ? { ...c.sacrifice } : null };
    ok('sacrifice: 无补给时额外扣 10% 最大船体', t2 && p2.ship.maxHp === expectedMax && p2.cannon.evolved, `${p2.ship.maxHp} want ${expectedMax}`);
  }

  // 7) 图鉴页真实渲染 + 地图印章渲染
  let codexView = null;
  try {
    g._settleRun && g._settleRun();
    g.scene = 'menu';
    g.menu.showCodex = true;
    g.menu.codexTab = 7;
    g.render();
    codexView = {
      rendered: true,
      mapEntries: codex.MAP_ORDER.filter((id) => CONTRACTS[id]).map((id) => ({ id, name: codex.MAPS[id].name, unlocked: g.archive.unlocked('maps', id) })),
      progressMaps: codex.progressOf(g.archive.data).maps,
    };
    g.menu.showCodex = false;
  } catch (e) {
    codexView = { rendered: false, error: String(e && e.stack || e) };
  }
  ok('图鉴 08 海图页可渲染三张契约', codexView.rendered === true && codexView.mapEntries.length === 3, JSON.stringify(codexView));

  let mapStampOk = false;
  try {
    g.contracts.drawMapStamp(g.ctx, { mapRect: { x: 0, y: 0, w: 600, h: 400 } });
    mapStampOk = true;
  } catch (e) { mapStampOk = false; }
  ok('海图契约印章可渲染', mapStampOk);

  return {
    ok: failures.length === 0,
    failures,
    checks,
    contractDefs: CONTRACT_ORDER.map((id) => ({ ...CONTRACTS[id], effect: CONTRACTS[id].effect })),
    triggers: trig,
    rejects: rejectRows,
    accepts: acceptRows,
    codexView,
    mapStampOk,
    configMetaKeys: Object.keys(cfg.CONFIG.meta).sort(),
    errs: (window.__errs || []).slice(0, 5),
  };
}
"""


def main():
    srv, base = R.start_server()
    out = None
    try:
        with sync_playwright() as pw:
            browser = None
            last = None
            for ch in ("msedge", "chrome", None):
                try:
                    browser = pw.chromium.launch(channel=ch, headless=True, args=["--js-flags=--expose-gc"])
                    break
                except Exception as e:
                    last = e
            if browser is None:
                raise RuntimeError(last)
            try:
                ctx, page, errs = R.open_page(browser, base, seed="scan0")
                res = page.evaluate(JS)
                res["pageErrs"] = errs[:5]
                res["fatal"] = page.evaluate("() => (document.getElementById('__err') || {}).textContent || ''")
                if res["pageErrs"] or res["fatal"]:
                    res["ok"] = False
                    res["failures"].append(f"page errs: {res['pageErrs']} fatal: {res['fatal'][:200]}")
                out = res
                ctx.close()
            finally:
                browser.close()
    except Exception as e:
        out = {"ok": False, "failures": [f"script error: {e}"], "checks": []}
    finally:
        try:
            srv.terminate()
            srv.wait(timeout=3)
        except Exception:
            try:
                srv.kill()
            except Exception:
                pass
    print(json.dumps(out, ensure_ascii=False, indent=2))
    if not out.get("ok"):
        print(f"FAIL {len(out.get('failures', []))} 项", file=sys.stderr)
        for m in out.get("failures", []):
            print(" - " + m, file=sys.stderr)
        sys.exit(1)
    print(f"PASS 契约 {len(out.get('triggers', {}))}/3 可触发 · 拒绝 3/3 不扣东西 · 接受与结算校验 {sum(1 for c in out['checks'] if c['pass'])}/{len(out['checks'])}", file=sys.stderr)


if __name__ == "__main__":
    main()
