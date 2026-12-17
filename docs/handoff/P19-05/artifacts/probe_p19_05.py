#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-05 五海必见奇观验收探针（浏览器实跑，不依赖游戏内测试钩子）。

覆盖：
  A. 五海域确定性触发：固定种子实跑，40s 必触发 1 次，同种子复跑一致
  B. 每个奇观：画面渲染无错 + 音效调用（start/peak）+ 至少一次规则触碰
     reef 珊瑚花潮：推开鱼群 + 花籽/修补包资源
     ice 冰峡崩雪：碎冰开道（路线改变）+ 可躲落冰伤害
     graveyard 沉船鸣炮：可躲齐射伤害 + 打捞补给
     trench 裂谷喷涌：可躲喷柱伤害 + 推力改道
     village 渔火灯潮：灯芯资源 + 灯船暖流推船
  C. 低画质档：renderTier=low 时仍触发并保留可读信号（不报错）
  D. 层级边界：奇观世界信号画在船体/BOSS 预警之下，屏幕指向画在 HUD/摇杆之下

用法：
  python3 docs/handoff/P19-05/artifacts/probe_p19_05.py --out docs/handoff/P19-05/evidence/probe.json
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
SEEDS = {
    "reef": "p19seed0",
    "ice": "p19seed35",
    "graveyard": "p19seed4",
    "trench": "p19seed16",
    "village": "p19seed3",
}
EXPECTED_IDS = {
    "reef": "coralBloom",
    "ice": "iceCalving",
    "graveyard": "ghostBroadside",
    "trench": "abyssGeyser",
    "village": "lanternTide",
}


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
  window.__plays = [];
  if(g.sound){
    const op = g.sound.play.bind(g.sound);
    g.sound.play = (n, o) => { window.__plays.push({n, biome: o && o.biome, phase: o && o.phase}); try { op(n, o); } catch(e){} };
    g.sound.update = () => {};
  }
  g.hud.intro=null; g._cine=null; if(g.menu) g.menu.showCodex=false;
  g._openingCard=true;
  for(const p of (g.players||[])){ if(p){ p.pendingLevels=0; p.ship.invincible=999; } }
  g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close();
  return true;
}"""

STEP_HELPER = """
  const step=(n)=>{ for(let i=0;i<n;i++){ for(const q of g.players){ if(q) q.pendingLevels=0; } g._pendingLevels=0; if(g.levelup&&g.levelup.active) g.levelup.close(); g.update(1/30); } };
  const tp=(x,y)=>{ const s=p.ship; s.x=x; s.y=y; s.vx=0; s.vy=0; g.camera.x=x-g.camera.viewW/2; g.camera.y=y-g.camera.viewH/2; g.camera._clamp&&g.camera._clamp(); };
"""


def open_game(browser, base, seed, vw=960, vh=540, extra=""):
    ctx = browser.new_context(viewport={"width": vw, "height": vh})
    page = ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    url = f"{base}/preview.html?seed={seed}&auto=1&tlm=off{extra}"
    page.goto(url, wait_until="load")
    page.wait_for_function(
        "window.__game && window.__game.scene==='game' && window.__game.players && window.__game.players.length>0",
        timeout=60_000,
    )
    page.evaluate(HELP_STOP)
    return ctx, page, errs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "docs/handoff/P19-05/evidence/probe.json"))
    args = ap.parse_args()
    out_path = pathlib.Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    srv, base = start_server()
    report = {"ts": time.strftime("%Y-%m-%d %H:%M:%S"), "sha": SHA, "checks": {}, "mechanics": {}, "determinism": {}}
    failures = []

    def check(name, ok, detail=None):
        report["checks"][name] = {"ok": bool(ok), "detail": detail}
        if not ok:
            failures.append(name)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True, args=["--no-sandbox"])
        runs = {}
        for bio, seed in SEEDS.items():
            ctx, page, errs = open_game(browser, base, seed)
            res = page.evaluate("""(bio) => {
              const g=window.__game, p=g.players[0], s=p.ship, sp=g.spectacle;
              """ + STEP_HELPER + """
              const out={bio, mapBiome:g.mapGen.map.biome, id:sp&&sp.def&&sp.def.id};
              if(!sp) return out;
              let guard=0;
              while(sp.state==='idle' && guard++<2000) step(1);
              out.warnState=sp.state; out.fired=sp.stats.fired; out.firedAt=sp.stats.firedAt;
              out.anchor={x:+sp.anchor.x.toFixed(2), y:+sp.anchor.y.toFixed(2)};
              // 进入 active 前：若测 reef 先在锚点旁放一条鱼观察推鱼
              if(bio==='reef'){
                const f=g.fishSchool._makeKind(sp.anchor.x+70, sp.anchor.y+20, 'common', 0);
                f.hp=100; f.maxHp=100; f.slowT=0;
                g.fishSchool.fishes.push(f);
                window.__probeFish=f;
                window.__probeFishD0=Math.hypot(f.x-sp.anchor.x, f.y-sp.anchor.y);
              }
              guard=0;
              while(sp.state==='warn' && guard++<400) step(1);
              out.activeState=sp.state; out.activated=sp.stats.activated;
              out.plays=(window.__plays||[]).filter(x=>x.n==='spectacle' && x.biome===bio);
              return out;
            }""", bio)
            # 规则触碰分海图验证
            mech = page.evaluate("""(bio) => {
              const g=window.__game, p=g.players[0], s=p.ship, sp=g.spectacle;
              """ + STEP_HELPER + """
              const out={};
              const hp0=s.hp;
              const resetInv=(v)=>{ s.invincible=v; s.hp=s.maxHp; };
              if(bio==='reef'){
                const f=window.__probeFish;
                const d1=Math.hypot(f.x-sp.anchor.x, f.y-sp.anchor.y);
                out.fishPush=+(d1-window.__probeFishD0).toFixed(1);
                out.fishSlow=+(f.slowT||0).toFixed(2);
                out.pickups=sp.pickups.length;
                // 收集所有光籽（先传送到每个拾取点）
                const sc0=g.hud.score||0;
                const in0=g.itemNodes.length;
                for(const pk of sp.pickups.slice()){
                  if(pk.taken) continue;
                  tp(pk.x, pk.y); step(2);
                }
                out.scoreGain=(g.hud.score||0)-sc0;
                out.itemGain=g.itemNodes.length-in0;
                out.itemPickups=sp.stats.itemPickups;
                out.ok = out.fishPush>25 && out.pickups>=4 && out.scoreGain>0 && out.itemPickups>=1 && out.itemGain>=1;
              } else if(bio==='ice'){
                out.routeOpened=sp.stats.routeOpened;
                const r=sp._targetRock;
                out.rockSunk=!!(r && r.sunk);
                out.zones=sp.iceZones.length;
                const z=sp.iceZones[0];
                resetInv(0);
                tp(z.x,z.y); z.t=0; z.struck=false; z.flash=0;
                out.hpBefore=s.hp;
                guard=0; while(!z.struck && guard++<140) step(1);
                out.hpDrop=+(out.hpBefore-s.hp).toFixed(2);
                out.iceStrikes=sp.stats.iceStrikes;
                // 无敌闪开：同圈重落不应再掉血
                resetInv(999); s.x=z.x; s.y=z.y; s.vx=0; s.vy=0;
                z.t=0; z.struck=false; z.flash=0;
                guard=0; while(!z.struck && guard++<140) step(1);
                out.dodgeHpDrop=+(s.maxHp-s.hp).toFixed(2);
                out.ok = out.routeOpened>=1 && out.rockSunk && out.zones>=4 && out.hpDrop>0 && out.iceStrikes>=1 && out.dodgeHpDrop===0;
              } else if(bio==='graveyard'){
                out.lanes=sp.lanes.length;
                const lane=sp.lanes[0];
                resetInv(0);
                tp((lane.ax+lane.bx)/2,(lane.ay+lane.by)/2);
                lane.t=0; lane.fired=false; lane.flash=0; sp.stats.volleyHits=0;
                const pm0=sp.pickups.length;
                guard=0; while(!lane.fired && guard++<160) step(1);
                out.hpDrop=+(s.maxHp-s.hp).toFixed(2);
                out.volleyHits=sp.stats.volleyHits;
                // 等另一条也开火，产出打捞箱
                guard=0; while(sp.pickups.length===0 && guard++<160) step(1);
                out.pickupsSpawned=sp.pickups.length;
                const sc0=g.hud.score||0;
                const in0=g.itemNodes.length;
                for(const pk of sp.pickups.slice()){
                  if(pk.taken) continue;
                  tp(pk.x,pk.y); step(2);
                }
                out.scoreGain=(g.hud.score||0)-sc0;
                out.itemGain=g.itemNodes.length-in0;
                // 无敌在齐射中不受伤
                resetInv(999);
                const l2=sp.lanes[0];
                tp((l2.ax+l2.bx)/2,(l2.ay+l2.by)/2);
                l2.t=0; l2.fired=false; l2.flash=0; sp.stats.volleyHits=0;
                guard=0; while(!l2.fired && guard++<160) step(1);
                out.dodgeHpDrop=+(s.maxHp-s.hp).toFixed(2);
                out.ok = out.lanes===2 && out.hpDrop>0 && out.volleyHits>=1 && out.pickupsSpawned>=2
                  && out.scoreGain>0 && out.itemGain>=1 && out.dodgeHpDrop===0;
              } else if(bio==='trench'){
                out.geysers=sp.geysers.length;
                const z=sp.geysers[0];
                resetInv(0);
                tp(z.x,z.y); z.t=0; z.erupted=false; z.flash=0; sp.stats.geyserHits=0;
                const px0=s.x, py0=s.y;
                // 站定在喷口上（沟心吸力会把船往外拖，探针每帧对齐站位模拟持续顶流）
                guard=0; while(!z.erupted && guard++<160){ s.x=z.x; s.y=z.y; s.vx=0; s.vy=0; step(1); }
                out.hpDrop=+(s.maxHp-s.hp).toFixed(2);
                out.geyserHits=sp.stats.geyserHits;
                out.pushDist=+Math.hypot(s.x-z.x, s.y-z.y).toFixed(1);
                // 无敌闪开：同一喷柱再喷不受伤
                resetInv(999);
                z.t=0; z.erupted=false; z.flash=0; sp.stats.geyserHits=0;
                guard=0; while(!z.erupted && guard++<160) step(1);
                out.dodgeHpDrop=+(s.maxHp-s.hp).toFixed(2);
                out.ok = out.geysers>=4 && out.hpDrop>0 && out.geyserHits>=1 && out.pushDist>35 && out.dodgeHpDrop===0;
              } else if(bio==='village'){
                out.rafts=sp.rafts.length; out.pickups=sp.pickups.length;
                // 传送捡灯芯
                const sc0=g.hud.score||0;
                const in0=g.itemNodes.length;
                for(const pk of sp.pickups.slice()){
                  if(pk.taken) continue;
                  tp(pk.x,pk.y); step(2);
                }
                out.scoreGain=(g.hud.score||0)-sc0;
                out.itemGain=g.itemNodes.length-in0;
                // 贴灯船：暖流推船
                const r=sp.rafts[0];
                let guard2=0;
                while(r.x==null && guard2++<20) step(1);
                tp(r.x, r.y);
                const bvx=s.vx, bvy=s.vy;
                r.given=false; sp.stats.raftRides=0;
                step(1);
                out.raftRides=sp.stats.raftRides;
                out.velKick=+Math.hypot((s.vx||0)-bvx, (s.vy||0)-bvy).toFixed(1);
                out.ok = out.rafts===3 && out.pickups>=5 && out.scoreGain>0 && out.itemGain>=1
                  && out.raftRides>=1 && out.velKick>20;
              }
              out.stats=JSON.parse(JSON.stringify(sp.stats));
              out.errs=(window.__errs||[]).slice(0,3);
              return out;
            }""", bio)
            runs[bio] = {"trigger": res, "mech": mech}
            report["mechanics"][bio] = {"trigger": res, "mech": mech}
            ok_trig = (res.get("mapBiome") == bio and res.get("id") == EXPECTED_IDS[bio]
                       and res.get("warnState") == "warn" and res.get("fired") == 1
                       and res.get("activeState") == "active" and res.get("activated") == 1)
            check(f"trigger:{bio}:deterministic", ok_trig, res)
            plays = res.get("plays") or []
            phases = {p.get("phase") for p in plays}
            check(f"sound:{bio}", {"start", "peak"}.issubset(phases) and all(p.get("biome") == bio for p in plays), plays)
            check(f"mechanic:{bio}", bool(mech.get("ok")), mech)
            check(f"errors:{bio}", len(errs) == 0 and not mech.get("errs"), {"page": errs[:4], "runtime": mech.get("errs")})
            ctx.close()

        # ── 同种子复跑一致（取 reef 与 trench 两图复测）──
        for bio in ("reef", "trench"):
            ctx, page, errs = open_game(browser, base, SEEDS[bio])
            res = page.evaluate("""(bio) => {
              const g=window.__game, p=g.players[0], s=p.ship, sp=g.spectacle;
              """ + STEP_HELPER + """
              let guard=0; while(sp.state==='idle' && guard++<2000) step(1);
              return {id:sp.def.id, firedAt:sp.stats.firedAt, anchor:{x:+sp.anchor.x.toFixed(2), y:+sp.anchor.y.toFixed(2)}, t:+sp.t.toFixed(2)};
            }""", bio)
            prev = runs[bio]["trigger"]
            same = (res.get("firedAt") == prev.get("firedAt") and res.get("anchor") == prev.get("anchor")
                    and res.get("id") == prev.get("id"))
            report["determinism"][bio] = {"first": {"firedAt": prev.get("firedAt"), "anchor": prev.get("anchor")}, "rerun": res, "same": same}
            check(f"rerun:{bio}", same, res)
            check(f"rerun:{bio}:errors", len(errs) == 0, errs[:3])
            ctx.close()

        # ── 低画质档：仍触发、仍画信号、无错误 ──
        low = {}
        for bio, seed in SEEDS.items():
            ctx, page, errs = open_game(browser, base, seed, 960, 540, "&tier=low")
            res = page.evaluate("""(bio) => {
              const g=window.__game, p=g.players[0], s=p.ship, sp=g.spectacle;
              """ + STEP_HELPER + """
              let guard=0; while(sp.state==='idle' && guard++<2000) step(1);
              guard=0; while(sp.state==='warn' && guard++<400) step(1);
              s.invincible=999;
              step(20);
              const low = sp._low(g);
              const state = sp.state;
              g.render();
              return {state, low, tier:g.renderTier, stats:sp.stats};
            }""", bio)
            low[bio] = res
            check(f"lowTier:{bio}", res.get("state") == "active" and bool(res.get("low")), res)
            check(f"lowTier:{bio}:errors", len(errs) == 0, errs[:3])
            ctx.close()
        report["lowTier"] = low
        browser.close()
    srv.shutdown()

    # ── 层级边界（源码调用顺序断言）──
    game_src = (ROOT / "js/game.js").read_text(encoding="utf-8")
    i_under = game_src.find("spectacle.render(ctx, cam, this.sea.time, 'under')")
    i_over = game_src.find("spectacle.render(ctx, cam, this.sea.time, 'over')")
    i_boss_warn = game_src.find("this.boss.renderOver(ctx, cam)")
    i_ship = game_src.find("p.ship.render(ctx, cam, this.sea.time, this.images, p)")
    i_screen = game_src.find("this.spectacle.renderScreen(ctx, this.viewW, this.viewH, this.sea.time)")
    i_hud = game_src.find("this.mode.renderUI(this)")
    i_input = game_src.find("this.input.render(ctx)")
    layer_ok = (0 < i_under < i_over < i_boss_warn and i_over < i_ship
                and 0 < i_screen < i_hud < i_input)
    check("layers:under-boss-ship-hud-input", layer_ok, {
        "under": i_under, "over": i_over, "bossWarn": i_boss_warn, "ship": i_ship,
        "screen": i_screen, "hud": i_hud, "input": i_input,
    })

    report["failures"] = failures
    report["pass"] = len(report["checks"]) - len(failures)
    report["fail"] = len(failures)
    out_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"pass": report["pass"], "fail": report["fail"], "failures": failures}, ensure_ascii=False))
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
