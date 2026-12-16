#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-A6 pass-2：浏览器实打 10 局（五张海图各 2 局），每契约至少接受 3 次、拒绝 3 次。
记录每次选择前的状态、选择后效果、拒绝是否零扣项、卡面是否兑现、局末结算/图鉴对齐。
用法：python3 docs/handoff/P18-A6/artifacts/pass2_10runs.py > docs/handoff/P18-A6/pass2-10runs.json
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

MAP_SEEDS = [("lagoon", "scan0"), ("strait", "scan29"), ("isles", "scan2"), ("abyss", "scan1"), ("vortex", "scan11")]

RUN_JS = r"""
({ runIndex, acceptedCounts, rejectedCounts, seedLabel }) => {
  const g = __game;
  const ORDER = {
    broadside: 0, lightning: 1, harpoon: 2, anchor: 3, sail: 4,
    compass: 5, ram: 6, keel: 7, loader: 8, tide: 9, school: 10,
    whirlpool: 11, frost: 12, thunderhead: 13, mine: 14, whale: 15,
    seagull: 16, dolphin: 17, tentacle: 18, draught: 19, repair: 20,
  };
  __R.start('solo');
  g.sound.update = () => {};
  g.sound.play = () => {};
  g.hud.update = () => {};
  const p = g.players[0];
  const c = g.contracts;
  const cfg = c.plans.length ? null : null;
  const DT = 1 / 30;
  const accepted = { ...acceptedCounts };
  const rejected = { ...rejectedCounts };
  const decisions = [];
  const tuneNow = () => {
    const out = g.mode.tunePhase(g.director.phase);
    return {
      spawnRate: +out.spawnRate.toFixed(6), cap: out.cap,
      speedMul: +out.speedMul.toFixed(6), dmgMul: +out.dmgMul.toFixed(6),
    };
  };
  const snap = () => ({
    hp: Math.round(p.ship.hp * 100) / 100,
    maxHp: p.ship.maxHp,
    items: p.items.slice(),
    cannonEvolved: !!p.cannon.evolved,
    weaponRate: c.weaponRate(),
    tune: tuneNow(),
    kills: g.director.totalKills,
    time: +g.director.time.toFixed(2),
    metaRelics: g.meta.relics,
    pending: !!g._pending,
  });
  const pickCard = () => {
    const chs = g.levelup.choices || [];
    if (!chs.length) { g.levelup.close(); return; }
    const hpK = p.ship.hp / Math.max(1, p.ship.maxHp);
    let best = 0, br = 1e9;
    for (let i = 0; i < chs.length; i++) {
      const x = chs[i];
      const id = x.id || x.kind || '';
      let r = ORDER[id] !== undefined ? ORDER[id] : 50;
      if (x.evolve) r = -20;
      else if (id === 'repair' && hpK < 0.6) r = -12;
      else if (x.rarity === 'newWeapon') r = -6;
      if (r < br) { br = r; best = i; }
    }
    g._pickChoice(best);
  };
  let hpMin = p.ship.hp;
  let t = 0;
  let guard = 0;
  const MAX_STEPS = 7600; // 约 4 分钟帧数，覆盖慢动作/暂停后仍能走完 3 分钟
  for (let i = 0; i < MAX_STEPS; i++) {
    if (g.finished || g.scene !== 'game') break;
    if (g.levelup && g.levelup.active) { pickCard(); continue; }
    if (c.activeOffer) {
      const id = c.activeOffer.id;
      const def = c.activeOffer.def;
      g.render(); // 走真实卡面布局
      const L = c.offerLayout;
      const wantAccept = (accepted[id] || 0) < 3;
      const before = snap();
      const b = L && L[wantAccept ? 'accept' : 'reject'];
      let tapped = false;
      if (b) { g.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true); tapped = true; }
      const after = snap();
      const rec = {
        runIndex, seedLabel, id, name: def.name, accept: wantAccept, tapped,
        at: before.time,
        before, after,
        offeredAt: def.offerAt, chance: def.chance,
        card: { rule: def.rule, cost: def.cost, benefit: def.benefit, refuse: def.refuse },
      };
      if (wantAccept) {
        accepted[id] = (accepted[id] || 0) + 1;
        if (id === 'heavyTide') {
          const eb = before.tune, ea = after.tune, ef = def.effect;
          rec.claimMatch = Math.abs(ea.spawnRate - eb.spawnRate * ef.spawn) < 1e-4
            && ea.cap === Math.max(6, Math.round(eb.cap * ef.cap))
            && Math.abs(ea.speedMul - eb.speedMul * ef.speed) < 1e-4
            && Math.abs(ea.dmgMul - eb.dmgMul * ef.dmg) < 1e-4;
          rec.observed = { spawnRate: [eb.spawnRate, ea.spawnRate], cap: [eb.cap, ea.cap], speedMul: [eb.speedMul, ea.speedMul], dmgMul: [eb.dmgMul, ea.dmgMul] };
        } else if (id === 'calmSea') {
          const eb = before.tune, ea = after.tune, ef = def.effect;
          rec.claimMatch = after.weaponRate === 0
            && Math.abs(ea.spawnRate - eb.spawnRate * ef.spawn) < 1e-4
            && ea.cap === Math.max(6, Math.round(eb.cap * ef.cap))
            && Math.abs(ea.speedMul - eb.speedMul * ef.speed) < 1e-4
            && Math.abs(ea.dmgMul - eb.dmgMul * ef.dmg) < 1e-4;
          rec.observed = { weaponRate: after.weaponRate, spawnRate: [eb.spawnRate, ea.spawnRate], cap: [eb.cap, ea.cap], speedMul: [eb.speedMul, ea.speedMul], dmgMul: [eb.dmgMul, ea.dmgMul] };
        } else {
          const hadItem = before.items.length > 0;
          const cut1 = Math.max(1, Math.round(before.maxHp * def.effect.hullCut));
          const mid = Math.max(1, before.maxHp - cut1);
          const expMax = hadItem ? mid : Math.max(1, mid - Math.max(1, Math.round(mid * def.effect.noItemCut)));
          rec.claimMatch = after.maxHp === expMax
            && after.cannonEvolved === true
            && after.items.length === Math.max(0, before.items.length - (hadItem ? 1 : 0));
          rec.observed = { maxHp: [before.maxHp, after.maxHp], items: [before.items, after.items], cannonEvolved: [before.cannonEvolved, after.cannonEvolved] };
        }
      } else {
        rejected[id] = (rejected[id] || 0) + 1;
        const keys = ['hp', 'maxHp', 'items', 'cannonEvolved', 'weaponRate', 'tune', 'kills', 'time', 'metaRelics', 'pending'];
        rec.rejectClean = keys.every((k) => JSON.stringify(before[k]) === JSON.stringify(after[k]));
      }
      decisions.push(rec);
      continue;
    }
    __R.steer();
    g.update(DT);
    if (p.ship.hp < hpMin) hpMin = p.ship.hp;
    guard = i;
  }
  let forced = false;
  if (!g.finished && g.scene === 'game') {
    forced = true;
    __R.forceEnd(false);
  }
  const pend = g._pending || {};
  const res = g.result && g.result.stats ? g.result.stats : null;
  let resultCard = res && res.nextStep ? { title: res.nextStep.title, short: res.nextStep.short } : null;
  const contractSummary = pend.contract || (res && res.contract) || null;
  const run = {
    runIndex, seedLabel, map: g.mapGen && g.mapGen.map ? g.mapGen.map.styleId : '',
    time: +((pend.time != null ? pend.time : g.director.time) || 0).toFixed(1),
    win: !!pend.win,
    forced,
    kills: pend.kills != null ? pend.kills : g.director.totalKills,
    level: pend.level != null ? pend.level : g.director.level,
    hpEnd: +p.ship.hp.toFixed(1),
    hpMin: +hpMin.toFixed(1),
    maxHpEnd: p.ship.maxHp,
    relics: pend.relics != null ? pend.relics : null,
    contract: contractSummary,
    resultCard,
    codexContracts: ['heavyTide', 'calmSea', 'sacrifice'].filter((id) => g.archive && g.archive.data && g.archive.data.maps && (g.archive.data.maps[id] | 0) > 0),
    decisions,
    errs: (window.__errs || []).slice(0, 3),
  };
  try { g.render(); } catch (e) { run.renderErr = String(e); }
  if (g.scene === 'result' && g._pending) { try { g._settleRun(); } catch (e) { run.settleErr = String(e); } }
  return { run, accepted, rejected };
}
"""


def main():
    accepted = {k: 0 for k in ("heavyTide", "calmSea", "sacrifice")}
    rejected = {k: 0 for k in ("heavyTide", "calmSea", "sacrifice")}
    runs = []
    all_page_errs = []
    srv, base = R.start_server()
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
                run_index = 0
                for map_name, seed in MAP_SEEDS:
                    ctx, page, errs = R.open_page(browser, base, seed=seed)
                    for _ in range(2):
                        res = page.evaluate(RUN_JS, {
                            "runIndex": run_index + 1,
                            "acceptedCounts": accepted,
                            "rejectedCounts": rejected,
                            "seedLabel": f"{map_name}:{seed}",
                        })
                        accepted = res["accepted"]
                        rejected = res["rejected"]
                        runs.append(res["run"])
                        run_index += 1
                    all_page_errs.extend(errs[:2])
                    ctx.close()
            finally:
                browser.close()
    finally:
        try:
            srv.terminate()
            srv.wait(timeout=3)
        except Exception:
            try:
                srv.kill()
            except Exception:
                pass

    decision_counts = {}
    for k in ("heavyTide", "calmSea", "sacrifice"):
        acc = [d for r in runs for d in r["decisions"] if d["id"] == k and d["accept"]]
        rej = [d for r in runs for d in r["decisions"] if d["id"] == k and not d["accept"]]
        decision_counts[k] = {
            "offered": len(acc) + len(rej),
            "accepted": len(acc),
            "rejected": len(rej),
            "acceptAllClaimMatch": all(d.get("claimMatch") for d in acc),
            "rejectAllClean": all(d.get("rejectClean") for d in rej),
        }
    checks = {
        "runs": len(runs) == 10,
        "allFinished": all((not r.get("forced")) and r.get("contract") is not None for r in runs),
        "eachAccepted3": all(decision_counts[k]["accepted"] >= 3 for k in decision_counts),
        "eachRejected3": all(decision_counts[k]["rejected"] >= 3 for k in decision_counts),
        "claimsTrue": all(decision_counts[k]["acceptAllClaimMatch"] for k in decision_counts),
        "rejectsClean": all(decision_counts[k]["rejectAllClean"] for k in decision_counts),
        "noErrors": not all_page_errs and all(not r.get("errs") and not r.get("renderErr") and not r.get("settleErr") for r in runs),
    }
    out = {
        "ok": all(checks.values()),
        "checks": checks,
        "decisionCounts": decision_counts,
        "runs": runs,
        "pageErrs": all_page_errs[:5],
    }
    print(json.dumps(out, ensure_ascii=False, indent=2))
    if not out["ok"]:
        print(f"FAIL {json.dumps(checks, ensure_ascii=False)}", file=sys.stderr)
        sys.exit(1)
    print(f"PASS 10 局：{json.dumps(decision_counts, ensure_ascii=False)}", file=sys.stderr)


if __name__ == "__main__":
    main()
