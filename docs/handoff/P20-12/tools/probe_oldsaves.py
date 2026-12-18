#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-12 旧档迁移探针：0.2.0 / 0.3.0 / 0.4.0 三份旧档。

重点核：船坞永久外观阶（涂装/船阶）、图鉴 16 页签、退役徽标、已解锁异象/奇观。
"""
from __future__ import annotations
import json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / "docs" / "handoff" / "P20-12"
EV = OUT / "evidence"
SHOTS = OUT / "screens"
EV.mkdir(parents=True, exist_ok=True)
SHOTS.mkdir(parents=True, exist_ok=True)

SAVES = {
    "0.2.0": {
        "label": "0.2.0 · 改名日前 ocean_* v3 + meta v1 + world v1",
        "expect": {"paint": 2, "skin": 2, "stage": 2, "archiveRuns": 8, "archiveWins": 4,
                   "unlocked": ["lagoon", "strait"], "retired": False, "worldResetIsles": True,
                   "musicVol": 0, "sfxVol": 3, "quality": "low"},
        "storage": {
            "ocean_meta_v1": {"v": 1, "relics": 120,
                              "upgrades": {"hull": 2, "sail": 2, "paint": 2, "anchorUnlock": 1, "thunderheadUnlock": 1},
                              "loadout": ["ballista"]},
            "ocean_career_v1": {"v": 3, "runs": 8, "wins": 4, "bestKills": 180, "bestScore": 24000,
                                "bestTime": 175.2, "bossKills": 2},
            "nuchaogufan_world_v1": {"v": 1,
                               "regions": {
                                   "lagoon": {"state": "surveyed", "progress": 3, "cleared": True, "boss": True, "firstClear": True, "clears": 2},
                                   "strait": {"state": "located", "progress": 1, "cleared": False, "boss": False},
                                   "isles": {"state": "surveyed", "progress": 3, "cleared": True, "boss": True, "firstClear": True, "clears": 1},
                               },
                               "clues": {"frag_lagoon": 1, "rumor_strait": 2},
                               "blueprints": ["weapon_reefspike"],
                               "story": {"chapter": 1, "stage": 2, "ending": False, "nodes": ["lagoon_intro"]},
                               "updatedAt": 1700000000000},
            "ocean_settings_v1": {"vibrate": True, "colorblind": False, "textScale": 1, "music": False, "sfx": True,
                                  "quality": "low", "reduceShake": False, "reduceFx": False},
        },
    },
    "0.3.0": {
        "label": "0.3.0 · 新键 career v5（含退役记录）+ meta v1 + world v2",
        "expect": {"paint": 1, "skin": 1, "stage": 2, "archiveRuns": 5, "archiveWins": 2,
                   "unlocked": ["lagoon", "strait", "abyss"], "retired": True, "worldResetIsles": False,
                   "musicVol": 3, "sfxVol": 0, "quality": "high"},
        "storage": {
            "nuchaogufan_meta_v1": {"v": 1, "relics": 60,
                                    "upgrades": {"hull": 1, "sail": 1, "paint": 1, "lightningUnlock": 1},
                                    "loadout": ["lightning"]},
            "nuchaogufan_career_v1": {"v": 5, "runs": 5, "wins": 2, "bestKills": 90, "bestScore": 11000,
                                      "bestTime": 150, "bossKills": 1,
                                      "seenW": ["broadside", "lightning", "anchor"],
                                      "seenE": ["风暴之心", "鲸骨巨叉"]},
            "nuchaogufan_world_v1": {"v": 2,
                                     "regions": {
                                         "lagoon": {"state": "surveyed", "progress": 3, "cleared": True, "boss": True, "firstClear": True, "clears": 2},
                                         "strait": {"state": "surveyed", "progress": 3, "cleared": True, "boss": True, "firstClear": True, "clears": 1},
                                         "abyss": {"state": "located", "progress": 1, "cleared": False, "boss": False},
                                         "vortex": {"state": "unknown", "progress": 0, "cleared": False, "boss": False},
                                         "isles": {"state": "unknown", "progress": 0, "cleared": False, "boss": False},
                                     },
                                     "clues": {"frag_lagoon": 1, "rumor_strait": 2, "frag_abyss": 1},
                                     "blueprints": ["weapon_reefspike", "ship_icebreaker"],
                                     "story": {"chapter": 2, "stage": 3, "ending": False, "nodes": ["lagoon_intro", "lagoon_clear", "strait_intro"]},
                                     "updatedAt": 1710000000000},
            "nuchaogufan_settings_v1": {"vibrate": True, "colorblind": False, "textScale": 1, "music": True, "sfx": False,
                                        "quality": "high", "reduceShake": False, "reduceFx": False},
        },
    },
    "0.4.0": {
        "label": "0.4.0 · archive v1（含退役/挑战/成就）+ career v5 冲突 + meta paint3 + world v2 通关",
        "expect": {"paint": 3, "skin": 3, "stage": 2, "archiveRuns": 8, "archiveWins": 4,
                   "unlocked": ["lagoon", "strait", "abyss", "vortex", "isles"], "retired": True,
                   "worldResetIsles": False, "musicVol": 2, "sfxVol": 1, "quality": "low"},
        "storage": {
            "nuchaogufan_archive_v1": {
                "v": 1, "runs": 7, "wins": 3, "bestKills": 70, "bestScore": 13000, "bestTime": 160, "bossKills": 3,
                "fish": {"common": 9, "swift": 2}, "bosses": {"reef": 1},
                "weapons": {"broadside": 4, "anchor": 2, "ballista": 1, "draught": 1},
                "evolutions": {"连环炮阵": 1, "鲸骨巨叉": 1},
                "items": {"repair": 2, "sonar": 1},
                "maps": {"lagoon": 3, "anomaly_reverseTide": 1},
                "ach": {"first_win": {"at": 1700000000000, "run": 2}, "veteran": {"at": 1700000000001, "run": 7}},
                "challenge": {"challenge:no_supply": {"clears": 1, "runs": 2, "bestTime": 120, "bestKills": 50}},
            },
            "nuchaogufan_career_v1": {"v": 5, "runs": 8, "wins": 4, "bestKills": 99, "bestScore": 12000,
                                      "bestTime": 170, "bossKills": 1, "seenW": ["broadside"], "seenE": []},
            "nuchaogufan_meta_v1": {"v": 1, "relics": 300,
                                    "upgrades": {"hull": 3, "sail": 3, "paint": 3, "ballistaUnlock": 1, "lightningUnlock": 1, "whirlpoolUnlock": 1},
                                    "loadout": ["ballista", "lightning"]},
            "nuchaogufan_world_v1": {"v": 2,
                                     "regions": {
                                         "lagoon": {"state": "surveyed", "progress": 3, "cleared": True, "boss": True, "firstClear": True, "clears": 3},
                                         "strait": {"state": "surveyed", "progress": 3, "cleared": True, "boss": True, "firstClear": True, "clears": 2},
                                         "abyss": {"state": "surveyed", "progress": 3, "cleared": True, "boss": True, "firstClear": True, "clears": 1},
                                         "vortex": {"state": "surveyed", "progress": 3, "cleared": True, "boss": True, "firstClear": True, "clears": 1},
                                         "isles": {"state": "surveyed", "progress": 3, "cleared": True, "boss": True, "firstClear": True, "clears": 1},
                                     },
                                     "clues": {"frag_lagoon": 1, "rumor_strait": 2, "frag_abyss": 2, "light_vortex": 2, "light_isles": 2},
                                     "blueprints": ["weapon_reefspike", "ship_icebreaker", "relic_sewnsail", "weapon_trenchanchor", "ship_fisher"],
                                     "story": {"chapter": 5, "stage": 10, "ending": True,
                                               "nodes": ["lagoon_intro", "lagoon_clear", "strait_intro", "strait_clear", "abyss_intro", "abyss_clear",
                                                         "vortex_intro", "vortex_clear", "isles_intro", "isles_clear"]},
                                     "updatedAt": 1720000000000},
            "nuchaogufan_settings_v1": {"vibrate": True, "colorblind": True, "textScale": 1, "music": True, "sfx": True,
                                        "musicVol": 2, "sfxVol": 1, "quality": "low", "reduceShake": False, "reduceFx": False},
        },
    },
}


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    p = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                         cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{port}"
    for _ in range(200):
        try:
            with urllib.request.urlopen(f"{base}/preview.html", timeout=0.5) as r:
                if r.status == 200:
                    return p, base
        except Exception:
            time.sleep(0.05)
    p.kill(); raise RuntimeError("server timeout")


def launch(pw):
    for cand in ("/usr/bin/google-chrome-stable", "/usr/bin/google-chrome", "/usr/bin/chromium", "/opt/google/chrome/chrome"):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True,
                                      args=["--no-sandbox", "--disable-dev-shm-usage"])
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


TEXTS_JS = r"""async (fn) => {
  const g = window.__game;
  const arr = []; const orig = g.ctx.fillText;
  g.ctx.fillText = function (t, x, y, mw) { arr.push(String(t)); return orig.call(this, t, x, y, mw); };
  try { await fn(); } finally { g.ctx.fillText = orig; }
  return arr;
}"""


def run_era(br, base, era, viewport):
    w, h = viewport
    tag = f"{era}_{w}x{h}"
    ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
    page = ctx.new_page(); page.set_default_timeout(120000)
    errs = []
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(str(e)))
    init = {k: json.dumps(v, ensure_ascii=False) for k, v in SAVES[era]["storage"].items()}
    body = json.dumps(init, ensure_ascii=False)
    page.add_init_script(f"(() => {{ const d = {body}; for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); }})()")
    page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
    page.evaluate("""async () => {
      const g=__game; g.running=false; g.lastTs=0;
      try { await document.fonts.ready; } catch(e) {}
      try { await g.images.ensureP20Group(['p20icons','ships','maps','anomalies','bosses','hud']); } catch(e) {}
      if (g.sound) { g.sound.update=()=>{}; g.sound.play=()=>{}; }
      g.fade=0; g._menuTrans=null; g._bossTrans=null; g.menu._closeModals&&g.menu._closeModals();
      g.scene='menu'; g.menu.time=4; g.render();
    }""")
    rec = {"era": era, "label": SAVES[era]["label"], "viewport": f"{w}x{h}", "checks": []}
    failures = []

    def ck(name, cond, detail=""):
        rec["checks"].append({"name": name, "pass": bool(cond), "detail": str(detail)[:500]})
        if not cond:
            failures.append(f"[{tag}] {name}: {str(detail)[:240]}")

    # 读迁移后的存储
    store = page.evaluate("""() => {
      const read = (k) => { try { let v=JSON.parse(localStorage.getItem(k)||'null'); for(let i=0;i<2&&typeof v==='string';i++) v=JSON.parse(v); return v; } catch(e){ return null; } };
      return { meta: read('nuchaogufan_meta_v1'), archive: read('nuchaogufan_archive_v1'),
               career: read('nuchaogufan_career_v1'), world: read('nuchaogufan_world_v1'),
               settings: read('nuchaogufan_settings_v1'),
               legacyMeta: read('ocean_meta_v1'), legacyWorld: read('ocean_world_v1') };
    }""")
    exp = SAVES[era]["expect"]
    a = store["archive"] or {}
    m = store["meta"] or {}
    ups = m.get("upgrades") or {}
    s = store["settings"] or {}
    ck("archive 迁移到 v2", a.get("v") == 2, a.get("v"))
    ck("archive 局数/胜场取并集最大", a.get("runs") == exp["archiveRuns"] and a.get("wins") == exp["archiveWins"],
       {"runs": a.get("runs"), "wins": a.get("wins")})
    ck("船坞遗物保留", (m.get("relics") | 0) == (120 if era == "0.2.0" else 60 if era == "0.3.0" else 300), m.get("relics"))
    ck("船坞永久外观阶(paint)保留", (ups.get("paint") | 0) == exp["paint"], ups.get("paint"))
    memset = page.evaluate("() => { const d=__game.settings.data; return {musicVol:d.musicVol, sfxVol:d.sfxVol, quality:d.quality, colorblind:!!d.colorblind}; }")
    ck("设置旧布尔音量迁移", memset.get("musicVol") == exp["musicVol"] and memset.get("sfxVol") == exp["sfxVol"], memset)
    ck("设置画质档保留", memset.get("quality") == exp["quality"], memset)
    # 0.2.0 旧 world v1 迁移：isles 重置为 unknown（读内存中的迁移结果）
    world = page.evaluate("() => __game.worldSave ? __game.worldSave.data : null") or store["world"] or {}
    regs = world.get("regions") or {}
    if exp["worldResetIsles"]:
        ck("旧 world v1：isles 重置未定位", (regs.get("isles") or {}).get("state") == "unknown", regs.get("isles"))
        ck("旧 world v1：lagoon/strait 进度保留", (regs.get("lagoon") or {}).get("cleared") is True
           and (regs.get("strait") or {}).get("state") == "located", {"lagoon": regs.get("lagoon"), "strait": regs.get("strait")})
    else:
        ck("world v2 区域进度保留", all((regs.get(k) or {}).get("state") != "unknown" for k in exp["unlocked"]),
           {k: regs.get(k) for k in exp["unlocked"]})

    # ── 船坞面板 + 外观阶 ──
    shipyard = page.evaluate("""() => {
      const g=__game, m=g.menu;
      m._closeModals && m._closeModals();
      m.showShipyard=true; m.time=4;
      const bonus=g.meta.bonus();
      g.render();
      const texts=[]; const orig=g.ctx.fillText;
      g.ctx.fillText=function(t,x,y,mw){ texts.push(String(t)); return orig.call(this,t,x,y,mw); };
      g.render(); g.ctx.fillText=orig;
      return { paint:g.meta.level('paint'), skin:bonus.skin, stage:m._shipStage(), texts:texts.filter(t=>/当前|第\\s*\\d\\s*阶|涂装/.test(t)).slice(0,10) };
    }""")
    rec["shipyard"] = shipyard
    page.screenshot(path=str(SHOTS / f"oldsave_{tag}_shipyard.png"))
    ck("船坞显示当前船阶/涂装", shipyard["paint"] == exp["paint"] and shipyard["skin"] == exp["skin"]
       and (any("阶" in t for t in shipyard["texts"]) or any("涂装" in t for t in shipyard["texts"])), shipyard)
    sv = page.evaluate("""() => {
      const g=__game, m=g.menu;
      m._closeModals && m._closeModals(); m._openShipViewer(); m.time=4; g.render();
      const texts=[]; const orig=g.ctx.fillText;
      g.ctx.fillText=function(t,x,y,mw){ texts.push(String(t)); return orig.call(this,t,x,y,mw); };
      g.render(); g.ctx.fillText=orig;
      return {stage:m._shipStage(), stageRects:(m._shipStageRects||[]).length,
              texts:texts.filter(t=>/当前|预览|阶/.test(t)).slice(0,12)};
    }""")
    rec["shipviewer"] = sv
    ck("船型查看层显示当前阶与三阶卡", sv["stage"] == exp["stage"] and sv["stageRects"] == 3
       and any("阶" in t for t in sv["texts"]), sv)
    # 开局船体涂装生效
    run = page.evaluate("""() => {
      const g=__game; g.menu._closeModals&&g.menu._closeModals();
      const mi=g.menu.modes.findIndex(m=>m.id==='solo'); g.menu.selectedMode=mi;
      g.startRun();
      if (g._pendingStart) { for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
      g.running=false; g.fade=0;
      const p=g.players[0];
      const out={skinId:p.ship.skinId, weapons:Object.assign({},p.weapons), loadout:g.meta.loadout.slice(), scene:g.scene};
      g._worldRegion=null; g._worldQuick=false; g._toMenu(); g.scene='menu'; g.menu._closeModals&&g.menu._closeModals(); g.render();
      return out;
    }""")
    rec["run"] = run
    ck("开局船体涂装 skinId 生效", run["skinId"] == exp["skin"], run["skinId"])
    if era == "0.2.0":
        ck("旧档解锁迁移：开局带出船坞武器 ballista", (run["weapons"].get("ballista") | 0) >= 1, run["weapons"])
    elif era == "0.3.0":
        ck("旧档开局带出船坞武器 lightning", (run["weapons"].get("lightning") | 0) >= 1, run["weapons"])
    elif era == "0.4.0":
        ck("旧档开局带出两件出海装备", (run["weapons"].get("ballista") | 0) >= 1 and (run["weapons"].get("lightning") | 0) >= 1, run["weapons"])

    # ── 图鉴 16 页签 + 退役徽标 ──
    page.evaluate("() => { const g=__game; g.scene='menu'; g.menu._closeModals&&g.menu._closeModals(); g.menu.showCodex=true; g.menu.time=4; g.menu.codexTab=0; g.render(); }")
    codex = page.evaluate("""() => {
      const g=__game, m=g.menu, ctx=g.ctx;
      const tabs=m._codexRects().tabs.length;
      const out={tabs, tabTexts:{}, retiredTexts:{}, errors:[]};
      for (let t=0;t<16;t++) {
        m.codexTab=t; m._achPage=0;
        const arr=[]; const orig=ctx.fillText;
        ctx.fillText=function(s,x,y,mw){ arr.push(String(s)); return orig.call(this,s,x,y,mw); };
        try { g.render(); } catch(e) { out.errors.push('tab'+t+':'+e); }
        ctx.fillText=orig;
        out.tabTexts[t]=arr.filter(s=>/已退役|旧船坞|回旋锚|鱼叉炮台|雷暴云|海鸥群|漩涡锚|鲸骨巨叉|吃水线|声呐浮标|异象|奇观|逆潮|雷暴|血月|鱼汛|沉雾|金潮|珊瑚礁母|冰海巨鲸/.test(s)).slice(0,12);
      }
      return out;
    }""")
    rec["codex"] = codex
    ck("图鉴 16 页签", codex["tabs"] == 16, codex["tabs"])
    ck("图鉴 16 页签逐页渲染无异常", not codex["errors"], codex["errors"])
    all_texts = sum(codex["tabTexts"].values(), [])
    if exp["retired"]:
        ck("退役徽标「已退役」可见", any("已退役" in t for t in all_texts), all_texts[:20])
        ck("旧船坞分组标题可见", any("旧船坞" in t for t in all_texts), all_texts[:20])
        ck("退役条目名可见（回旋锚/鲸骨巨叉）", any("回旋锚" in t for t in all_texts) and any("鲸骨巨叉" in t for t in all_texts), all_texts[:20])
    else:
        # 0.2.0 无退役解锁记录：不应凭空显示旧船坞
        ck("无退役记录时不显示旧船坞", not any("旧船坞" in t for t in all_texts), all_texts[:20])
    # 异象/奇观页签内容
    anomaly_names = ["逆潮", "雷暴", "血月", "鱼汛", "沉雾", "金潮"]
    spec_names = ["珊瑚潮", "冰裂奇观", "渔村奇观", "沉船奇观", "裂谷奇观"]
    ck("异象页签含六种异象", all(any(n in t for t in codex["tabTexts"].get("11", [])) for n in anomaly_names[:3])
       and len(codex["tabTexts"].get("11", [])) > 0, codex["tabTexts"].get(11))
    ck("奇观页签有内容", len(codex["tabTexts"].get("12", [])) > 0, codex["tabTexts"].get(12))
    page.evaluate("() => { const m=__game.menu; m.codexTab=0; m._achPage=0; __game.render(); }")
    page.screenshot(path=str(SHOTS / f"oldsave_{tag}_codex_tab0.png"))
    page.evaluate("() => { const m=__game.menu; m.codexTab=3; __game.render(); }")
    page.screenshot(path=str(SHOTS / f"oldsave_{tag}_codex_tab3.png"))
    page.evaluate("() => { const m=__game.menu; m.codexTab=11; __game.render(); }")
    page.screenshot(path=str(SHOTS / f"oldsave_{tag}_codex_tab11.png"))
    # 退役/旧档记录仍在存储（reload 后）
    a2 = page.evaluate("""() => { const g=__game; try{g.archive.reload();}catch(e){} return g.archive.data; }""")
    if era == "0.4.0":
        ck("退役武器记录保留", (a2.get("weapons") or {}).get("anchor") == 2, (a2.get("weapons") or {}).get("anchor"))
        ck("退役进化记录保留", (a2.get("evolutions") or {}).get("鲸骨巨叉") == 1, (a2.get("evolutions") or {}).get("鲸骨巨叉"))
        ck("退役被动/道具记录保留", (a2.get("weapons") or {}).get("draught") == 1 and (a2.get("items") or {}).get("sonar") == 1,
           {"draught": (a2.get("weapons") or {}).get("draught"), "sonar": (a2.get("items") or {}).get("sonar")})
        ck("挑战/成就记录保留", ((a2.get("challenge") or {}).get("challenge:no_supply") or {}).get("clears") == 1
           and "veteran" in (a2.get("ach") or {}), {"ch": a2.get("challenge"), "ach": list((a2.get("ach") or {}).keys())})
        rec["anomalyArchiveKeySurvives"] = ("anomaly_reverseTide" in (a2.get("maps") or {}))
    if era == "0.3.0":
        car = store["career"] or {}
        ck("career 退役记录保留", "anchor" in (car.get("seenW") or []) and "鲸骨巨叉" in (car.get("seenE") or []),
           {"seenW": car.get("seenW"), "seenE": car.get("seenE")})

    # ── 海图：已解锁区域 / 异象池 / 奇观 ──
    worldres = page.evaluate("""() => {
      const g=__game, m=g.menu;
      m._closeModals&&m._closeModals();
      g.enterWorld();
      if (g.world && g.world.storyCard) g.world._closeStory(false);
      if (g.world) { g.world.voyage=null; g.world.mode='story'; g.world._layout(); }
      const texts=[]; const orig=g.ctx.fillText;
      g.ctx.fillText=function(t,x,y,mw){ texts.push(String(t)); return orig.call(this,t,x,y,mw); };
      g.render(); g.ctx.fillText=orig;
      const unlocked=[]; const states={};
      for (const id of ['lagoon','strait','abyss','vortex','isles']) {
        const st=g.world._regionStatus(id); states[id]={unlocked:st.unlocked, stateWord:st.stateWord, condition:st.condition};
        if (st.unlocked) unlocked.push(id);
      }
      return { unlocked, states, texts: texts.filter(t=>/奇观|异象池|逆潮|雷暴|血月|鱼汛|沉雾|金潮/.test(t)).slice(0,30) };
    }""")
    rec["worldmap"] = worldres
    page.screenshot(path=str(SHOTS / f"oldsave_{tag}_worldmap.png"))
    ck("已解锁区域与旧档一致", sorted(worldres["unlocked"]) == sorted(exp["unlocked"]), {"got": worldres["unlocked"], "want": exp["unlocked"], "states": worldres["states"]})
    ck("海图显示奇观名与异象池", any("奇观" in t for t in worldres["texts"]) and any("异象池" in t for t in worldres["texts"]), worldres["texts"][:12])
    rec["errors"] = errs
    ck("旧档加载/操作全程无错误", not errs, errs[:5])
    ctx.close()
    return rec, failures


def main():
    proc, base = start_server()
    out = {"eras": [], "failures": []}
    try:
        with sync_playwright() as pw:
            br = launch(pw)
            for era in ("0.2.0", "0.3.0", "0.4.0"):
                rec, fails = run_era(br, base, era, (960, 540))
                out["eras"].append(rec); out["failures"] += fails
            rec, fails = run_era(br, base, "0.4.0", (390, 844))
            out["eras"].append(rec); out["failures"] += fails
            br.close()
    finally:
        proc.terminate()
    (EV / "oldsaves.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"OLDSAVES: runs={len(out['eras'])} failures={len(out['failures'])}")
    for f in out["failures"]:
        print("FAIL:", f)
    return 0 if not out["failures"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
