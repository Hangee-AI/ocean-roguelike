#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-06 六种潮汐异象验收探针（浏览器实跑，不依赖游戏内测试钩子）。

覆盖：
  A. 六种异象：固定种子实跑，机制生效（改决策而非纯数值）
  B. 三视口（320x568 / 390x844 / 1280x720）：HUD 图标/入场一句话/不越界/不与主要 HUD 重叠
  C. 暂停（升级面板）可查 + 图鉴（开局前/开局后）可查且不污染 MAP_ORDER
  D. 低画质档：雷暴预警圈/沉雾高亮仍保留
  E. 模式兼容：solo/coop/daily_tide/endless/挑战/世界+契约，BossRush 无残留
  F. 新手第一局池：只从无致命惩罚池抽（逆潮/鱼汛/沉雾/金潮）

用法：
  python3 docs/handoff/P19-06/artifacts/probe_p19_06.py --out docs/handoff/P19-06/evidence/probe.json
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import socket
import subprocess
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
def _short_sha():
    try:
        return subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], cwd=str(ROOT), text=True).strip()
    except Exception:
        return "nosha"
SHA = _short_sha()
TAG = f"P19-06_{SHA}"
SCREENS = ROOT / "docs/handoff/P19-06/evidence/screens"
SEEDS = {
    "driftFog": "scan0",
    "goldTide": "scan1",
    "thunderstorm": "scan2",
    "bloodMoon": "scan4",
    "fishRun": "scan5",
    "reverseTide": "scan10",
}
VIEWS = [(320, 568), (390, 844), (1280, 720)]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = QuietServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


HELP_STOP = """() => {
  const g=window.__game; if(!g) return false; g.running=false;
  if(g.sound){g.sound.update=()=>{};g.sound.play=()=>{};}
  g.hud.intro=null; g._cine=null; if(g.menu) g.menu.showCodex=false;
  g._openingCard=true;
  for(const p of (g.players||[])){ if(p){ p.pendingLevels=0; p.ship.invincible=999; } }
  g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close();
  return true;
}"""


def open_game(browser, base, seed, vw, vh, auto=True):
    ctx = browser.new_context(viewport={"width": vw, "height": vh})
    page = ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    url = f"{base}/preview.html?seed={seed}&tlm=off" + ("&auto=1" if auto else "")
    page.goto(url, wait_until="load")
    if auto:
        page.wait_for_function(
            "window.__game && window.__game.scene==='game' && window.__game.players && window.__game.players.length>0",
            timeout=60_000,
        )
    else:
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    page.evaluate(HELP_STOP)
    return ctx, page, errs


def rects_overlap(a, b):
    return not (a["x"] + a["w"] <= b["x"] or b["x"] + b["w"] <= a["x"]
                or a["y"] + a["h"] <= b["y"] or b["y"] + b["h"] <= a["y"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "docs/handoff/P19-06/evidence/probe.json"))
    args = ap.parse_args()
    SCREENS.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    report = {"ts": time.strftime("%Y-%m-%d %H:%M:%S"), "sha": SHA, "checks": {}, "errors": []}
    failures = []

    def check(name, ok, detail=None):
        report["checks"][name] = {"ok": bool(ok), "detail": detail}
        if not ok:
            failures.append(name)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True, args=["--no-sandbox"])
        # ── A. 机制验证（960x540） ───────────────────────────────────────────
        mech = {}
        for aid, seed in SEEDS.items():
            ctx, page, errs = open_game(browser, base, seed, 960, 540)
            res = page.evaluate("""(want) => {
              const g=window.__game, rt=g.runEvents&&g.runEvents.anomaly, p=g.players[0], s=p.ship;
              const out={id:rt&&rt.id, want, ok:false};
              if(!rt) return out;
              if(rt.id==='reverseTide'){
                s.invincible=999;
                const x0=s.x,y0=s.y;
                const dir=rt.dir;
                for(let i=0;i<30;i++){ p.pendingLevels=0; g._pendingLevels=0; if(g.levelup&&g.levelup.active)g.levelup.close(); g.update(1/30); }
                const dx=s.x-x0, dy=s.y-y0;
                out.shipMove=+Math.hypot(dx,dy).toFixed(2);
                out.dir=dir; out.aligned=+(dx*dir.cx+dy*dir.cy).toFixed(2);
                out.pushed=rt.stats.pushedShips; out.ok = rt.stats.pushedShips>=24 && (dx*dir.cx+dy*dir.cy) > 20 && out.shipMove>25;
              } else if(rt.id==='thunderstorm'){
                s.invincible=0; s.hp=s.maxHp; rt.zones.length=0;
                const f=g.fishSchool._makeKind(s.x+24, s.y, 'common', 0);
                f.hp=100; f.maxHp=100; g.fishSchool.fishes.push(f);
                rt.zones.push({x:s.x,y:s.y,r:112,warn:0.05,t:0,struck:false,flash:0,seed:2});
                for(let i=0;i<5;i++){ p.pendingLevels=0; g._pendingLevels=0; g.update(1/30); }
                out.hpDrop=+(s.maxHp-s.hp).toFixed(2);
                out.fishHp=+f.hp.toFixed(1);
                out.strikes=rt.stats.strikes;
                s.hp=s.maxHp; s.invincible=999; rt.zones.length=0;
                rt.zones.push({x:s.x,y:s.y,r:112,warn:0.05,t:0,struck:false,flash:0,seed:3});
                for(let i=0;i<5;i++){ p.pendingLevels=0; g._pendingLevels=0; g.update(1/30); }
                out.invDodged=+(s.maxHp-s.hp).toFixed(2)===0;
                out.ok = out.hpDrop>0 && out.fishHp<100 && out.strikes>=1 && out.invDodged;
              } else if(rt.id==='bloodMoon'){
                s.hp=50; p.items=['repair']; p.itemCd=0; p._lastItem=null;
                const before=s.hp; g._useItem(p,0);
                out.repairGain=+(s.hp-before).toFixed(2);
                out.repairExpected=+(s.maxHp*0.9*0.5).toFixed(2);
                s.hp=50; p.buffs.raft=4.5; const b2=s.hp; g._updateItems(0.5);
                out.raftGain=+(s.hp-b2).toFixed(2);
                out.raftExpected=+(s.maxHp*(0.5/4.5)*0.5).toFixed(2);
                s.hp=50; s.invincible=999; p.buffs.raft=0; g.fishSchool.fishes.length=0;
                const b3=s.hp; g.update(1/30);
                out.regenGain=+(s.hp-b3).toFixed(4);
                const ib=g.itemNodes.length, xb=g.xpOrbs.length;
                g.events.push({type:'kill',kind:'elite',x:s.x+120,y:s.y+40,score:30,damage:40,playerId:0,src:'probe'});
                g.update(1/30);
                out.eliteRewards=rt.stats.eliteRewards;
                out.eliteDropItems=g.itemNodes.length-ib;
                out.eliteDropXp=g.xpOrbs.length-xb;
                out.healMul=rt.healMul;
                out.ok = Math.abs(out.repairGain-out.repairExpected)<0.2
                  && Math.abs(out.raftGain-out.raftExpected)<0.1
                  && out.regenGain>0 && out.regenGain<0.008
                  && out.eliteRewards>=1 && out.eliteDropItems>=1 && out.eliteDropXp>=1;
              } else if(rt.id==='fishRun'){
                rt.nextAt=0; g.update(1/30);
                out.waves=rt.stats.shoalWaves; out.spawned=rt.stats.shoalSpawned; out.shoal=rt.shoal.size;
                out.ok = out.waves>=1 && out.spawned>=7 && out.shoal>=7;
              } else if(rt.id==='driftFog'){
                g.update(1/30);
                out.highlights=(rt.highlights||[]).map(h=>h.label);
                out.hudHighlights=(g.hud.anomaly.highlights||[]).length;
                out.ok = out.highlights.includes('宝箱') && out.hudHighlights>=1;
              } else if(rt.id==='goldTide'){
                rt.nextFishAt=0; rt.nextChestAt=0; g.update(1/30);
                out.goldFish=rt.goldFish.length; out.goldChests=rt.goldChests.length;
                const rec=rt.goldFish[0];
                if(rec){
                  const ib=g.itemNodes.length, xb=g.xpOrbs.length;
                  rec.f.dead=true; g.update(1/30);
                  out.fishDropItems=g.itemNodes.length-ib; out.fishDropXp=g.xpOrbs.length-xb;
                }
                const c=rt.goldChests[0];
                if(c){
                  const ib=g.itemNodes.length, sc=g.hud.score;
                  s.x=c.x; s.y=c.y; g.update(1/30);
                  out.chestDropItems=g.itemNodes.length-ib; out.chestScore=g.hud.score-sc;
                }
                out.ok = out.goldFish>=1 && out.goldChests>=1 && out.fishDropItems>=1
                  && out.chestDropItems>=1 && out.chestScore>0;
              }
              out.id=rt.id;
              return out;
            }""", aid)
            mech[aid] = res
            check(f"mechanic:{aid}", res.get("id") == aid and bool(res.get("ok")), res)
            check(f"mechanic:{aid}:errors", len(errs) == 0, errs[:3])
            ctx.close()
        report["mechanics"] = mech

        # ── B. 三视口 HUD 检查 + 截图 ──────────────────────────────────────
        ui = {}
        for aid, seed in SEEDS.items():
            ui[aid] = {}
            for vw, vh in VIEWS:
                ctx, page, errs = open_game(browser, base, seed, vw, vh)
                res = page.evaluate("""async ({vw,vh}) => {
                  const g=window.__game;
                  const p=g.players[0]; p.ship.invincible=999;
                  for(let i=0;i<45;i++){
                    for(const q of g.players){ if(q) q.pendingLevels=0; }
                    g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close();
                    g.hud.intro=null; g.update(1/30);
                  }
                  g.render();
                  const hv=g.hud.anomaly;
                  const geom=g.hud._anomalyGeometry(g.viewW,g.viewH,false);
                  // 算入场文案行数/是否被省略号截断
                  const ctx=g.ctx;
                  ctx.save();
                  ctx.font='10px '+((window.__themeFont)||'sans-serif');
                  const rawLines = g.hud._wrapLines(ctx, hv.line||'', geom.maxW-22-14, 3).slice(0,2);
                  ctx.restore();
                  const rc=g.hud._rightColumn(g.viewW,g.viewH);
                  const mm={x:g.viewW-16-rc.mmW,y:rc.mmTop,w:rc.mmW,h:rc.mmH};
                  const panel={x:rc.panelX,y:rc.panelY,w:rc.panelW,h:rc.panelH};
                  const geomH = 10+12+rawLines.length*11+5;
                  const card={x:geom.x,y:geom.y,w:geom.maxW,h:geomH};
                  const inView = card.x>=0 && card.y>=0 && card.x+card.w<=g.viewW && card.y+card.h<=g.viewH;
                  const overlapPanel = rc.panelX!==undefined && !(card.x+card.w<=panel.x || panel.x+panel.w<=card.x || card.y+card.h<=panel.y || panel.y+panel.h<=card.y);
                  const overlapMm = !(card.x+card.w<=mm.x || mm.x+mm.w<=card.x || card.y+card.h<=mm.y || mm.y+mm.h<=card.y);
                  return {id:hv.id, t:+hv.t.toFixed(2), line:hv.line, lines:rawLines,
                          inView, overlapPanel, overlapMm, geom:card, mm, panel};
                }""", {"vw": vw, "vh": vh})
                tag = f"{TAG}_{aid}_{vw}x{vh}_entry.png"
                page.screenshot(path=str(SCREENS / tag))
                codex = page.evaluate("""async () => {
                  const g=window.__game;
                  const cd=await import('/js/codexdata.js');
                  const lenBefore=cd.MAP_ORDER.length;
                  g.scene='menu'; g.menu.showCodex=true; g.menu.codexTab=7; g.render();
                  const lenAfter=cd.MAP_ORDER.length;
                  g.scene='game'; g.menu.showCodex=false;
                  const id=g.hud.anomaly.id;
                  return {before:lenBefore, after:lenAfter,
                          name:cd.MAPS['anomaly_'+id]?cd.MAPS['anomaly_'+id].name:null,
                          unlocked:!!(g.archive.unlocked&&g.archive.unlocked('maps','anomaly_'+id))};
                }""")
                res.update({"codexLenBefore": codex.get("before"), "codexLenAfter": codex.get("after"),
                            "codexEntry": codex.get("name"), "unlocked": codex.get("unlocked")})
                ui[aid][f"{vw}x{vh}"] = res
                ok = (res.get("id") == aid and res.get("t", 99) < 5 and res.get("inView")
                      and not res.get("overlapPanel") and not res.get("overlapMm")
                      and len(res.get("lines", [])) <= 2
                      and all("…" not in ln for ln in res.get("lines", []))
                      and res.get("codexLenBefore") == res.get("codexLenAfter")
                      and res.get("codexEntry") is not None)
                check(f"ui:{aid}:{vw}x{vh}", ok, res)
                check(f"ui:{aid}:{vw}x{vh}:errors", len(errs) == 0, errs[:3])
                ctx.close()
        report["ui"] = ui

        # ── C. 暂停可查 + 图鉴（开局前）可查 ───────────────────────────────
        ctx, page, errs = open_game(browser, base, "scan4", 390, 844)
        pause = page.evaluate("""() => {
          const g=window.__game;
          const p=g.players[0]; p.pendingLevels=1; g._openChoices(p);
          g.render();
          return {active:g.levelup.active, wrapped:!!g.levelup.__anomalyWrapped, anomaly:g.hud.anomaly&&g.hud.anomaly.id};
        }""")
        page.screenshot(path=str(SCREENS / f"{TAG}_pause_bloodMoon_390x844.png"))
        check("pause:accessible", pause.get("active") and pause.get("wrapped"), pause)
        check("pause:errors", len(errs) == 0, errs[:3])
        ctx.close()

        ctx, page, errs = open_game(browser, base, "scan0", 1280, 720, auto=False)
        codex = page.evaluate("""async () => {
          const g=window.__game; const cd=await import('/js/codexdata.js');
          const before=cd.MAP_ORDER.length;
          g.scene='menu'; g.menu.showCodex=true; g.menu.codexTab=7; g.render();
          const after=cd.MAP_ORDER.length;
          return {before, after, names:['reverseTide','thunderstorm','bloodMoon','fishRun','driftFog','goldTide'].map(id=>cd.MAPS['anomaly_'+id]&&cd.MAPS['anomaly_'+id].name)};
        }""")
        page.screenshot(path=str(SCREENS / f"{TAG}_codex_maps_1280x720.png"))
        check("codex:beforeRun", codex.get("before") == codex.get("after") and all(codex.get("names") or []), codex)
        check("codex:errors", len(errs) == 0, errs[:3])
        ctx.close()

        # ── D. 低画质档：守雷预警 + 沉雾高亮 ──────────────────────────────
        ctx, page, errs = open_game(browser, base, "scan2", 960, 540)
        low = page.evaluate("""() => {
          const g=window.__game; g.renderTier='low';
          const rt=g.runEvents.anomaly; rt.zones.length=0;
          const s=g.players[0].ship;
          rt.zones.push({x:s.x+150,y:s.y,r:112,warn:1.2,t:0,struck:false,flash:0,seed:4});
          g.render();
          return {id:rt.id, zones:rt.zones.length, low:rt._low()};
        }""")
        page.screenshot(path=str(SCREENS / f"{TAG}_low_thunderstorm_960x540.png"))
        check("low:thunderWarning", low.get("zones") == 1 and low.get("low") is True, low)
        check("low:thunderErrors", len(errs) == 0, errs[:3])
        ctx.close()

        ctx, page, errs = open_game(browser, base, "scan0", 960, 540)
        lowfog = page.evaluate("""() => {
          const g=window.__game; g.renderTier='low'; g.update(1/30); g.render();
          const rt=g.runEvents.anomaly;
          return {id:rt.id, highlights:(rt.highlights||[]).length, hud:(g.hud.anomaly.highlights||[]).length};
        }""")
        page.screenshot(path=str(SCREENS / f"{TAG}_low_driftFog_960x540.png"))
        check("low:fogHighlights", lowfog.get("highlights", 0) >= 1 and lowfog.get("hud", 0) >= 1, lowfog)
        check("low:fogErrors", len(errs) == 0, errs[:3])
        ctx.close()

        # ── E. 模式兼容 + 双人 + 契约 + 新手池 ─────────────────────────────
        ctx, page, errs = open_game(browser, base, "scan10", 960, 540, auto=False)
        modes = page.evaluate("""() => {
          const g=window.__game; const ids=(g.menu.modes||[]).map(m=>m.id);
          const out={};
          for(const mid of ids){
            if(g.scene!=='menu') g._toMenu();
            const mi=g.menu.modes.findIndex(m=>m.id===mid);
            g.menu.selectedMode=mi>=0?mi:0; g.seed='scan10';
            g.startRun();
            if(g._pendingStart){ for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; if(g._startRunNow) g._startRunNow(); }
            if(g.sound){g.sound.update=()=>{};g.sound.play=()=>{};}
            g.hud.intro=null; g._cine=null; g._openingCard=true;
            for(const p of g.players){ if(p){ p.ship.invincible=999; p.pendingLevels=0; } }
            for(let i=0;i<45;i++){
              for(const p of g.players){ if(p) p.pendingLevels=0; }
              g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close();
              g.update(1/30);
            }
            g.render();
            out[mid]={anomaly:g.runEvents&&g.runEvents.anomaly&&g.runEvents.anomaly.id,
                      gameAnomaly:g.anomaly&&g.anomaly.id, players:g.players.length,
                      hud:!!(g.hud&&g.hud.anomaly)};
          }
          return {ids, out};
        }""")
        report["modes"] = modes
        for mid, v in modes["out"].items():
            if mid == "boss_rush":
                check(f"mode:{mid}", v.get("anomaly") is None and v.get("gameAnomaly") is None and v.get("hud") is False, v)
            elif mid == "daily_tide":
                check(f"mode:{mid}", bool(v.get("anomaly")) and bool(v.get("hud")), v)
            else:
                check(f"mode:{mid}", v.get("anomaly") == "reverseTide" and bool(v.get("hud")), v)
        check("modes:errors", len(errs) == 0, errs[:3])
        # 双人：两艘船都被逆潮推动 + HUD 徽章
        coop = page.evaluate("""() => {
          const g=window.__game;
          if(g.scene!=='menu') g._toMenu();
          g.menu.selectedMode=g.menu.modes.findIndex(m=>m.id==='coop');
          g.seed='scan10'; g.startRun();
          if(g._pendingStart){ for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
          if(g.sound){g.sound.update=()=>{};g.sound.play=()=>{};}
          g.hud.intro=null; g._cine=null; g._openingCard=true;
          for(const p of g.players){ p.ship.invincible=999; p.pendingLevels=0; }
          const p0=g.players[0].ship, p1=g.players[1].ship;
          const x0=p0.x,y0=p0.y,x1=p1.x,y1=p1.y;
          for(let i=0;i<30;i++){ for(const p of g.players)p.pendingLevels=0; g._pendingLevels=0; if(g.levelup&&g.levelup.active)g.levelup.close(); g.update(1/30); }
          const rt=g.runEvents.anomaly; const d=rt&&rt.dir;
          g.render();
          return {anomaly:rt&&rt.id, players:g.players.length,
                  p0Move:+Math.hypot(p0.x-x0,p0.y-y0).toFixed(1), p1Move:+Math.hypot(p1.x-x1,p1.y-y1).toFixed(1),
                  aligned0:d?+((p0.x-x0)*d.cx+(p0.y-y0)*d.cy).toFixed(1):0,
                  aligned1:d?+((p1.x-x1)*d.cx+(p1.y-y1)*d.cy).toFixed(1):0,
                  hud:!!(g.hud&&g.hud.anomaly)};
        }""")
        report["coop"] = coop
        check("coop:bothPushed", coop.get("anomaly") == "reverseTide" and coop.get("p0Move", 0) > 20
              and coop.get("p1Move", 0) > 20 and coop.get("aligned0", 0) > 15 and coop.get("aligned1", 0) > 15 and coop.get("hud"), coop)
        # 世界+契约同局
        world = page.evaluate("""() => {
          const g=window.__game;
          if(g.scene !== 'menu') g._toMenu();
          g._worldRegion='lagoon'; g._worldQuick=false; g._worldStyle='lagoon'; g._worldTide=2;
          g.seed='scan10'; g._worldReady=false; g._bake=null; g._ensureWorld();
          for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50);
          g._pendingStart=false;
          const mi=g.menu.modes.findIndex(m=>m.id==='solo'); if(mi>=0) g.menu.selectedMode=mi;
          g.startRun();
          if(g._pendingStart){ for(let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
          if(g.sound){g.sound.update=()=>{};g.sound.play=()=>{};}
          g.hud.intro=null; g._cine=null; g._openingCard=true;
          const p=g.players[0]; p.ship.invincible=999;
          for(let i=0;i<60;i++){ p.pendingLevels=0; g._pendingLevels=0; if(g.levelup&&g.levelup.active)g.levelup.close(); g.update(1/30); }
          g.render();
          const rt=g.runEvents.anomaly;
          return {anomaly:rt&&rt.id, contract:!!g.contractBoard, contracts:!!g.contracts,
                  tide:g._tideMods&&g._tideMods.tier, plan:g.runEvents._plan.length};
        }""")
        report["worldContract"] = world
        check("world:contractCoexist", world.get("anomaly") == "reverseTide" and world.get("contract") and world.get("tide") == 2, world)
        check("world:errors", len(errs) == 0, errs[:3])
        ctx.close()

        # 新手第一局池：node 侧同一纯函数在页面导入校验（1000 个种子）
        ctx, page, errs = open_game(browser, base, "scan0", 960, 540, auto=False)
        pool = page.evaluate("""async () => {
          const m=await import('/js/anomalies.js');
          const safe=['reverseTide','fishRun','driftFog','goldTide'];
          let bad=0, seen={};
          for(let i=0;i<1200;i++){
            const id=m.pickAnomaly('novice-'+i, true);
            seen[id]=(seen[id]||0)+1;
            if(!safe.includes(id)) bad++;
          }
          const all={};
          for(let i=0;i<6000;i++){ const id=m.pickAnomaly('all-'+i,false); all[id]=(all[id]||0)+1; }
          return {bad, seen, all};
        }""")
        report["novicePool"] = pool
        check("novice:pool", pool.get("bad") == 0 and all(pool.get("all", {}).get(k, 0) > 0 for k in SEEDS), pool)
        check("novice:errors", len(errs) == 0, errs[:3])
        ctx.close()

        browser.close()
    srv.shutdown()
    report["failures"] = failures
    report["passed"] = len(failures) == 0
    pathlib.Path(args.out).write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"P19-06 probe: {'PASS' if not failures else 'FAIL'} · checks={len(report['checks'])} failures={len(failures)}")
    for f in failures[:20]:
        print("  FAIL", f, report["checks"].get(f, {}).get("detail"))
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
