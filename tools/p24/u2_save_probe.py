#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P24 U2 存档迁移与异常恢复探针（真实 preview 页面 + 真实 localStorage/tt 垫片）。
覆盖：旧档 A（改名前 v3）、旧档 B（生涯 v5 无 archive）、旧档 C（archive v1 与生涯冲突）、
旧档 + __prev 写入中断恢复、坏档无备份（不崩溃、保留 __backup、提示不静默清空）、
新状态跨重启保留（新武器/新进化/遗物/熟练度/潮汐层级/成就/最近对局摘要/每日目标）。
输出：docs/P24/u2/save_probe.json
"""
import json, pathlib, sys
HERE = pathlib.Path(__file__).resolve(); ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "tools" / "ui_snapshots"))
import run as R
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8125"
OUT = ROOT / "docs" / "P24" / "u2" / "save_probe.json"
SAMPLES = ROOT / "tools" / "regress" / "save_samples"

def seed_script(storage):
    return """(() => { try { if (sessionStorage.getItem('__u2seed')) return; sessionStorage.setItem('__u2seed', '1');
      const M = %s; for (const k of Object.keys(M)) { const v = M[k];
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } } catch (e) {} })()""" % json.dumps(storage, ensure_ascii=False)

def load_case(browser, storage, tag):
    ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1, has_touch=True)
    page = ctx.new_page(); page.set_default_timeout(120000)
    errs = []
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
    page.add_init_script(seed_script(storage)); page.add_init_script(R.PRNG_JS)
    page.goto(f"{BASE}/preview.html?seed=scan0&tlm=off&save={tag}", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    return ctx, page, errs

def read_state(page):
    return page.evaluate("""async () => {
      const { Career } = await import('/js/career.js');
      const { Archive } = await import('/js/archive.js');
      const S = await import('/js/storage.js');
      const g = window.__game;
      const c = Career.load();
      const a = new Archive();
      const rawCareer = localStorage.getItem('nuchaogufan_career_v1') || '';
      let parsed = null; try { const x = JSON.parse(rawCareer); parsed = typeof x === 'string' ? JSON.parse(x) : x; } catch (e) {}
      return {
        scene: g.scene, err: (document.getElementById('__err') || {}).textContent || '',
        career: { runs: c.runs, wins: c.wins, bestKills: c.bestKills, bestScore: c.bestScore, bossKills: c.bossKills, recent: c.recent, seenW: c.seenW, seenE: c.seenE, deaths: c.deathsByCause },
        archive: { v: a.data.v, runs: a.data.runs, wins: a.data.wins, weapons: a.data.weapons, evolutions: a.data.evolutions, items: a.data.items, maps: a.data.maps, ach: a.data.ach, mastery: a.data.mastery, tide: a.data.tide, challenge: a.data.challenge },
        meta: { relics: g.menu && g.menu.meta ? g.menu.meta.relics : null },
        notices: S.getSaveNotices(),
        rawCareer, parsedCareer: parsed,
        backup: localStorage.getItem('nuchaogufan_career_v1__backup') || '',
        prev: localStorage.getItem('nuchaogufan_career_v1__prev') || '',
        menuNotice: (g.menu && g.menu.saveNoticeText) || '',
        daily: g.daily && g.daily.summary ? g.daily.summary() : null,
      };
    }""")

def main():
    out = {"base": BASE, "cases": {}, "errors": []}
    samples = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in SAMPLES.glob("*.json")}
    with sync_playwright() as pw:
        browser = R.launch(pw)
        # A: legacy ocean keys → new keys + 记一局
        ctx, page, errs = load_case(browser, samples["era-a-legacy-ocean"]["storage"], "a")
        st = read_state(page)
        rec = page.evaluate("""async () => { const { Career } = await import('/js/career.js');
          const c = Career.record({ win: false, kills: 55, score: 2100, time: 133.3, causeKey: 'shark', bossKills: 0, ship: 'sail', weapons: ['舷侧炮'], evos: [], relics: 4, event: '沉雾' }); return c; }""")
        after = read_state(page); ctx.close()
        out["cases"]["A_legacy_ocean_v3"] = {"label": samples["era-a-legacy-ocean"]["label"], "before": st, "afterRecord": after, "errs": errs}

        # B: career v5 without archive → default new fields + record summary + reload persistence
        ctx, page, errs = load_case(browser, samples["era-b-career-v5"]["storage"], "b")
        st = read_state(page)
        page.evaluate("""async () => { const { Career } = await import('/js/career.js'); const { Archive } = await import('/js/archive.js');
          const a = new Archive(); a.record({ win: true, kills: 144, score: 4100, time: 180.0, shipId: 'lantern', weapons: { lantern: 2, frostlance: 2 }, evoNames: ['灯海长明'], mapStyle: 'lagoon' }); a.save();
          Career.record({ win: true, kills: 144, score: 4100, time: 180.0, causeKey: 'win', bossKills: 1, ship: 'lantern', weapons: ['灯笼', '霜铳'], evos: ['灯海长明'], relics: 12, event: '灯下 · 退潮线' }); }""")
        page.reload(wait_until="load"); page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        after = read_state(page); ctx.close()
        out["cases"]["B_career_v5_no_archive"] = {"label": samples["era-b-career-v5"]["label"], "before": st, "afterRecordReload": after, "errs": errs}

        # C: archive v1 + career v5 conflict → archive migration, no crash
        ctx, page, errs = load_case(browser, samples["era-c-archive-v1-conflict"]["storage"], "c")
        st = read_state(page)
        page.evaluate("""async () => { const { Archive } = await import('/js/archive.js'); const a = new Archive();
          a.record({ win: true, kills: 66, score: 2500, time: 180, shipId: 'sail', weapons: { frostlance: 2, tidestele: 1 }, evoNames: ['冰河贯潮'], itemKinds: ['bloodpact'], mapStyle: 'lagoon', achIds: ['first_win'], tideTier: 1, masteryXp: 300 }); a.save(); }""")
        page.reload(wait_until="load"); page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        after = read_state(page); ctx.close()
        out["cases"]["C_archive_v1_conflict"] = {"label": samples["era-c-archive-v1-conflict"]["label"], "before": st, "afterRecordReload": after, "errs": errs}

        # D: 写入中断：主档截断 + __prev 完整 → 自动恢复
        good = {"v": 5, "runs": 9, "wins": 5, "bestKills": 199, "bestScore": 5200, "bestTime": 180, "bossKills": 4,
                "deathsByCause": {"shark": 1}, "recent": [{"w": 1, "k": 199, "s": 5200, "t": 180, "c": "win"}],
                "seenW": ["broadside"], "seenE": ["连环炮阵"], "updatedAt": 1}
        ctx, page, errs = load_case(browser, {"nuchaogufan_career_v1": '{"v":5,"runs":9,', "nuchaogufan_career_v1__prev": good}, "d")
        st = read_state(page); ctx.close()
        out["cases"]["D_truncated_with_prev"] = {"before": st, "errs": errs,
            "expect": {"recovered": st["career"]["runs"] == 9 and st["career"]["wins"] == 5,
                       "noticeKind": [n.get("kind") for n in st["notices"]]}}

        # E: 坏档无备份 → 不崩溃、写 __backup、提示可见；再写一局不清掉备份
        ctx, page, errs = load_case(browser, {"nuchaogufan_career_v1": '{"v":6,"runs":12,"wins":4,"bestScore":'}, "e")
        st = read_state(page)
        page.wait_for_timeout(100)
        after = page.evaluate("""async () => { const { Career } = await import('/js/career.js');
          Career.record({ win: false, kills: 3, score: 40, time: 12, causeKey: 'fish', ship: 'sail', weapons: [], evos: [], relics: 0 }); }""")
        st2 = read_state(page); ctx.close()
        out["cases"]["E_corrupt_no_prev"] = {"before": st, "afterRecord": st2, "errs": errs,
            "expect": {"noCrash": st["scene"] == "menu" and not st["err"],
                       "backupKept": 'runs' in st2["backup"], "notice": bool(st["notices"]),
                       "menuNoticeVisible": bool(st["menuNotice"])}}

        # F: 新状态跨重启保留（武器/进化/遗物/熟练度/潮汐/成就/图鉴/摘要/每日目标）
        ctx, page, errs = load_case(browser, {}, "f")
        page.evaluate("""async () => {
          const { Archive } = await import('/js/archive.js');
          const { Career } = await import('/js/career.js');
          const { WorldSave } = await import('/js/worldsave.js');
          const a = new Archive();
          a.record({ win: true, kills: 88, score: 4200, time: 180, shipId: 'lantern', weapons: { frostlance: 2, tidestele: 1, broadside: 3 }, evoNames: ['冰河贯潮', '双碑镇海'], itemKinds: ['bloodpact', 'moonmirror'], mapStyle: 'lagoon', achIds: ['first_win', 'first_evolve'], tideTier: 2, masteryXp: 500, bossType: 'reef' });
          a.save();
          const ws = new WorldSave(); ws.setTide('lagoon', 2); ws.save();
          Career.record({ win: true, kills: 88, score: 4200, time: 180, causeKey: 'win', bossKills: 1, ship: 'lantern', weapons: ['灯笼', '霜铳'], evos: ['冰河贯潮', '双碑镇海'], relics: 14, event: '灯下 · 退潮线' });
          window.__game.daily && window.__game.daily.record && window.__game.daily.record('kills', 88);
        }""")
        page.wait_for_timeout(120)
        ctx.close()
        # 重新起一个干净页面（同一 localStorage 不存在跨 context，所以改用同一 context 内 reload）
        ctx, page, errs = load_case(browser, {}, "f2")
        st0 = read_state(page)
        # 由于 new_context 隔离 localStorage，改为在同一页面内种入再 reload
        ctx.close()
        ctx = browser.new_context(viewport={"width": 1280, "height": 720}, device_scale_factor=1, has_touch=True)
        page = ctx.new_page(); errs = []
        page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
        page.add_init_script(R.PRNG_JS)
        page.goto(f"{BASE}/preview.html?seed=scan0&tlm=off", wait_until="load"); page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        page.evaluate("""async () => {
          const { Archive } = await import('/js/archive.js');
          const { Career } = await import('/js/career.js');
          const { WorldSave } = await import('/js/worldsave.js');
          const a = new Archive();
          a.record({ win: true, kills: 88, score: 4200, time: 180, shipId: 'lantern', weapons: { frostlance: 2, tidestele: 1, broadside: 3 }, evoNames: ['冰河贯潮', '双碑镇海'], itemKinds: ['bloodpact', 'moonmirror'], mapStyle: 'lagoon', achIds: ['first_win', 'first_evolve'], tideTier: 2, masteryXp: 500, bossType: 'reef' });
          a.save();
          const ws = new WorldSave(); ws.setTide('lagoon', 2); ws.save();
          Career.record({ win: true, kills: 88, score: 4200, time: 180, causeKey: 'win', bossKills: 1, ship: 'lantern', weapons: ['灯笼', '霜铳'], evos: ['冰河贯潮', '双碑镇海'], relics: 14, event: '灯下 · 退潮线' });
          window.__game.daily && window.__game.daily.addProgress ? window.__game.daily.addProgress('runs', 1) : null;
        }""")
        page.wait_for_timeout(100)
        before_reload = read_state(page)
        page.reload(wait_until="load"); page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
        after_reload = read_state(page)
        tide_after = page.evaluate("""async () => { const { WorldSave } = await import('/js/worldsave.js'); const ws = new WorldSave(); return { tideLagoon: ws.tideTier('lagoon'), raw: localStorage.getItem('nuchaogufan_world_v1') }; }""")
        ctx.close()
        out["cases"]["F_new_state_persist"] = {"beforeReload": before_reload, "afterReload": after_reload, "worldSave": tide_after, "errs": errs}
        browser.close()
    OUT.parent.mkdir(parents=True, exist_ok=True); OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    # 终端摘要
    for k, v in out["cases"].items():
        st = v.get("afterRecordReload") or v.get("afterRecord") or v.get("afterReload") or v.get("before") or {}
        ce = st.get("career", {}) if isinstance(st, dict) else {}
        print(k, "errs", len(v.get("errs", [])), "runs", ce.get("runs"), "recent0", (ce.get("recent") or [{}])[0])
    print("->", OUT)

if __name__ == "__main__":
    main()
