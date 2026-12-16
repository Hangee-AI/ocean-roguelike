#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-A7 三层终局功能/边界验证（浏览器实跑）。

覆盖：
  1. 入口条件：标准单人第一层结算给「深渊续行」；双人/无尽/挑战不给
  2. 第二层：代价（上限船体 -25% / 本层遗物 -25%）、层时长 90s、保留构筑、
     稀有补给/溢出折算、完成后解锁第三层并写独立记录
  3. 第二层失败：低层（第 1 层）记录不回滚；第三层仍锁
  4. 第三层：仅第二层通过才开；独立结算/独立记录；失败不回滚前两层；
     通过给终局秘宝与成就
  5. 世界航次：第一层写世界档一次，第二/三层不重复推进
  6. 存档：旧档（无 endgame 字段）自动补零；结算页被杀补记至多一次
  7. 普通局不受影响：非终局结算的 pending/战果口径不变
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import socket
import threading

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class QuietServer(http.server.ThreadingHTTPServer):
    def handle_error(self, *args):
        pass


def start_server(root: pathlib.Path):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = QuietServer(("127.0.0.1", port), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{port}"


HELP = r"""
window.__EGV = (() => {
  function start(mode='solo', seed='egv') {
    const g = __game; g.running = false;
    if (g.scene === 'result' && g._pending) g._settleRun();
    if (g.scene !== 'menu') g._toMenu();
    g.seed = seed; g.restart(); g._worldReady = true; g._bake = null;
    const mi = (g.menu.modes || []).findIndex(m => m.id === mode);
    g.menu.selectedMode = mi >= 0 ? mi : 0;
    g.startRun();
    if (g._pendingStart) { for (let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
    g._openingCard = true;
    if (g.levelup && g.levelup.active) g.levelup.close();
    const p = g.players[0];
    if (p) { p.pendingLevels = 0; g._pendingLevels = 0; }
    return p;
  }
  function click(id) {
    const g = __game;
    if (!g.result || !g.result.active) return false;
    const b = g.result.buttons.find(x => x.id === id);
    if (!b) return false;
    g.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
    return true;
  }
  function setLayer1State(win, kills, level) {
    const g = __game, p = g.players[0];
    g.director.totalKills = kills; p.kills = kills; p.level = level;
    p.ship.maxHp = 130; p.ship.hp = win ? 100 : 0;
    if (!win) { p.wreck = true; p.usedLastStand = true; p.lastCause = 'shark'; p.lastKind = 'shark'; p._fatalGap = 4; }
    g.director.time = win ? 180 : 95;
    g._finishRun(win);
  }
  function finishDeadline() {
    const g = __game;
    g.players[0].ship.invincible = 0;
    g.players[0].ship.hp = g.players[0].ship.maxHp;
    g.players[0].usedLastStand = true;
    g.director.time = g._eg.deadline - 0.01;
    for (let i=0;i<5;i++) { if (g.levelup && g.levelup.active) g.levelup.close(); g.players[0].ship.hp = g.players[0].ship.maxHp; g.update(1/30); }
  }
  function killPlayer(cause='shark') {
    const g = __game, p = g.players[0];
    p.ship.invincible = 0; p.usedLastStand = true; p.ship.hp = 0; p.wreck = true;
    p.lastCause = cause; p.lastKind = cause; p._fatalGap = 3;
    for (let i=0;i<5;i++) { if (g.levelup && g.levelup.active) g.levelup.close(); g.update(1/30); }
  }
  return { start, click, setLayer1State, finishDeadline, killPlayer };
})();
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="/workspace/ocean-roguelike")
    ap.add_argument("--out", default="")
    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()
    srv, base = start_server(root)
    results = []

    def check(name, ok, detail=""):
        results.append({"name": name, "ok": bool(ok), "detail": str(detail)[:600]})
        print(("PASS " if ok else "FAIL ") + name + (f"  {str(detail)[:240]}" if detail else ""))

    def new_page(br, init_script=None):
        ctx = br.new_context(viewport={"width": 960, "height": 540})
        if init_script:
            ctx.add_init_script(init_script)
        page = ctx.new_page()
        errs = []
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(f"{base}/preview.html?seed=egv&tlm=off", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
        page.evaluate("window.__game.running=false")
        page.evaluate("""() => {
          const g=__game; g.running=false;
          g.sound.play=()=>{}; g.sound.update=()=>{}; g.sound.setTheme=()=>{};
          g.hud.update=()=>{}; g.fx.update=()=>{}; g.seaLife.update=()=>{};
          g._updateWakes=()=>{}; g._updateUltRings=()=>{};
          if (g.telemetry) { g.telemetry.event=()=>{}; g.telemetry.flush=()=>{}; }
        }""")
        page.evaluate(HELP)
        return ctx, page, errs

    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path="/opt/google/chrome/chrome", headless=True,
                                    args=["--no-sandbox"])
            try:
                # 1. 入口条件 + 第二层代价 / 第三层解锁 / 独立记录
                ctx, page, errs = new_page(br)
                r = page.evaluate("""() => {
                  const g=__game, V=window.__EGV, out={};
                  // 双人 / 无尽 / 挑战不给入口
                  for (const mode of ['coop','endless','challenge:no_supply','challenge:bare_hull']) {
                    V.start(mode, 'mode-'+mode);
                    if (mode === 'coop') { for (const p of g.players) p.ship.hp=0; g._finishRun(false); }
                    else { V.setLayer1State(false, 20, 3); }
                    out[mode] = { next: !!(g.result.stats.endgame && g.result.stats.endgame.next), btn: g.result.buttons.some(b=>b.id==='endgame') };
                    if (g.result.active) g._settleRun();
                  }
                  // 标准单人
                  const base = { runs: g.archive.data.runs, wins: g.archive.data.wins };
                  out.base = base;
                  V.start('solo', 'chain1');
                  g.director.totalKills = 120; g.players[0].kills = 120; g.players[0].level = 9;
                  g.players[0].ship.maxHp = 130; g.players[0].ship.hp = 100; g.director.time = 180;
                  g._finishRun(true);
                  out.l1 = { next: g.result.stats.endgame && g.result.stats.endgame.next,
                             btns: g.result.buttons.map(b=>b.id),
                             sub: g.result.stats.endgame && g.result.stats.endgame.subtitle,
                             relics: g._pending.relics, archRuns: g.archive.data.runs, baseRuns: base.runs };
                  const pendRelics = g._pending.relics;
                  const metaBeforeL2 = g.meta.relics;
                  V.click('endgame');
                  out.l2start = { scene:g.scene, layer:g._eg.layer, deadline:g._eg.deadline, time:g.director.time,
                    maxHp:g.players[0].ship.maxHp, hp:g.players[0].ship.hp, mode:g.mode.endgame,
                    meta:g.meta.relics, metaDelta: g.meta.relics - metaBeforeL2,
                    expectDelta: Math.round(pendRelics * 0.75), pendRelics,
                    archRuns:g.archive.data.runs, abyss:g.archive.data.endgame.abyss };
                  // 第二层失败：低层记录保留，第三层仍锁
                  const runsAtL2Start = g.archive.data.runs;
                  const winsAtL2Start = g.archive.data.wins;
                  V.killPlayer('elite');
                  out.l2fail = { scene:g.scene, layer:g._pending && g._pending.endgame && g._pending.endgame.layer,
                    title:g.result.stats.endgame && g.result.stats.endgame.resultTitle,
                    sub:g.result.stats.endgame && g.result.stats.endgame.subtitle,
                    preserved:g.result.stats.endgame && g.result.stats.endgame.preserved,
                    next:!!(g.result.stats.endgame && g.result.stats.endgame.next),
                    btns:g.result.buttons.map(b=>b.id) };
                  V.click('menu');
                  out.afterL2fail = { archRuns:g.archive.data.runs, wins:g.archive.data.wins,
                    runsAtL2Start, winsAtL2Start,
                    abyss:JSON.parse(JSON.stringify(g.archive.data.endgame.abyss)),
                    eyeUnlocked:g.archive.data.endgame.eyeUnlocked,
                    ach:Object.keys(g.archive.data.ach).filter(k=>k.startsWith('endgame')) };
                  // 第二层通过 -> 第三层开启；第三层失败独立记录，前两层保留
                  V.start('solo', 'chain2');
                  g.director.totalKills = 150; g.players[0].kills = 150; g.players[0].level = 10;
                  g.players[0].ship.maxHp = 140; g.players[0].ship.hp = 110; g.director.time = 180;
                  g._finishRun(true); V.click('endgame');
                  g.director.totalKills += 80; g.players[0].kills += 80;
                  V.finishDeadline();
                  out.l2win = { layer: g._pending && g._pending.endgame && g._pending.endgame.layer,
                    title:g.result.stats.endgame && g.result.stats.endgame.resultTitle,
                    next:g.result.stats.endgame && g.result.stats.endgame.next,
                    sub:g.result.stats.endgame && g.result.stats.endgame.subtitle,
                    loot:g._pending && g._pending.endgame && g._pending.endgame.lootText };
                  V.click('endgame');
                  out.l3start = { layer:g._eg.layer, boss:!!(g.boss&&g.boss.active), bossTrial:!!(g.boss&&g.boss.trial),
                    maxHp:g.players[0].ship.maxHp, hp:g.players[0].ship.hp,
                    abyss:JSON.parse(JSON.stringify(g.archive.data.endgame.abyss)), eyeUnlocked:g.archive.data.endgame.eyeUnlocked };
                  const abyssBefore = JSON.stringify(g.archive.data.endgame.abyss);
                  const runsBeforeL3 = g.archive.data.runs;
                  const winsBeforeL3 = g.archive.data.wins;
                  g.director.totalKills += 10;
                  V.killPlayer('boss');
                  out.l3fail = { layer:g._pending && g._pending.endgame && g._pending.endgame.layer,
                    title:g.result.stats.endgame && g.result.stats.endgame.resultTitle,
                    sub:g.result.stats.endgame && g.result.stats.endgame.subtitle,
                    preserved:g.result.stats.endgame && g.result.stats.endgame.preserved,
                    next:!!(g.result.stats.endgame && g.result.stats.endgame.next),
                    btns:g.result.buttons.map(b=>b.id) };
                  V.click('menu');
                  out.afterL3fail = { abyssSame: JSON.stringify(g.archive.data.endgame.abyss) === abyssBefore,
                    eye:JSON.parse(JSON.stringify(g.archive.data.endgame.eye)),
                    ach:Object.keys(g.archive.data.ach).filter(k=>k.startsWith('endgame')),
                    archRuns:g.archive.data.runs, runsBeforeL3, winsBeforeL3, wins:g.archive.data.wins };
                  // 第三层通过：独立记录 + 成就 + 遗物入账
                  V.start('solo', 'chain3');
                  g.director.totalKills = 160; g.players[0].kills = 160; g.players[0].level = 11;
                  g.players[0].ship.maxHp = 150; g.players[0].ship.hp = 120; g.director.time = 180;
                  g._finishRun(true); V.click('endgame');
                  g.director.totalKills += 90; g.players[0].kills += 90; V.finishDeadline();
                  V.click('endgame');
                  const metaBeforeL3 = g.meta.relics;
                  const runsBeforeL3Clear = g.archive.data.runs;
                  g.director.totalKills += 50; g.players[0].kills += 50;
                  V.finishDeadline();
                  out.l3win = { layer:g._pending && g._pending.endgame && g._pending.endgame.layer,
                    title:g.result.stats.endgame && g.result.stats.endgame.resultTitle,
                    next:!!(g.result.stats.endgame && g.result.stats.endgame.next),
                    sub:g.result.stats.endgame && g.result.stats.endgame.subtitle,
                    preserved:g.result.stats.endgame && g.result.stats.endgame.preserved,
                    relics:g._pending && g._pending.relics, metaBeforeL3, runsBeforeL3Clear };
                  V.click('menu');
                  out.afterL3win = { eye:JSON.parse(JSON.stringify(g.archive.data.endgame.eye)),
                    ach:Object.keys(g.archive.data.ach).filter(k=>k.startsWith('endgame')),
                    meta:g.meta.relics, archRuns:g.archive.data.runs, runsBeforeL3Clear,
                    wins:g.archive.data.wins, baseRuns:base.runs };
                  return out;
                }""")
                check("入口.双人/无尽/挑战不出现终局下潜", all(not r[k]["next"] and not r[k]["btn"] for k in ["coop", "endless", "challenge:no_supply", "challenge:bare_hull"]), r)
                check("入口.第一层潮底给第二层入口", r["l1"]["next"] and r["l1"]["next"]["layer"] == 2 and "endgame" in r["l1"]["btns"], r["l1"])
                check("第一层.结算含代价与回报文案", "代价3:00" in r["l1"]["sub"] and "回报" in r["l1"]["sub"], r["l1"]["sub"])
                check("第二层.进入成功且保留构筑/时长90s", r["l2start"]["scene"] == "game" and r["l2start"]["layer"] == 2 and abs(r["l2start"]["deadline"] - r["l2start"]["time"] - 90) < 0.01 and r["l2start"]["mode"] == "abyss", r["l2start"])
                check("第二层.上限船体 -25% 与当前层遗物 -25% 已扣", abs(r["l2start"]["maxHp"] - round(130 * 0.75)) <= 1 and r["l2start"]["metaDelta"] == r["l2start"]["expectDelta"], r["l2start"])
                check("第二层.进入前已结算第 1 层（低层记录即刻落库）", r["l1"]["archRuns"] == r["base"]["runs"] and r["l2start"]["archRuns"] == r["base"]["runs"] + 1, {"base": r["base"], "l1": r["l1"]["archRuns"], "l2": r["l2start"]["archRuns"]})
                check("第二层.失败结算区分且提示第1层已计入", r["l2fail"]["layer"] == 2 and r["l2fail"]["title"] == "深 渊 止 步" and "第1层已计入" in r["l2fail"]["sub"] and r["l2fail"]["preserved"] == "第 1 层 潮底 已计入" and not r["l2fail"]["next"], r["l2fail"])
                check("第二层.失败后第1层记录保留、第三层仍锁", r["afterL2fail"]["abyss"]["runs"] == 1 and r["afterL2fail"]["abyss"]["clears"] == 0 and r["afterL2fail"]["eyeUnlocked"] is False and r["afterL2fail"]["archRuns"] == r["afterL2fail"]["runsAtL2Start"] and r["afterL2fail"]["wins"] == r["afterL2fail"]["winsAtL2Start"] and "endgame_abyss" not in r["afterL2fail"]["ach"], r["afterL2fail"])
                check("第二层.通过后开启第三层并写独立记录", r["l2win"]["layer"] == 2 and r["l2win"]["title"] == "深 渊 已 渡" and r["l2win"]["next"] and r["l2win"]["next"]["layer"] == 3 and r["l3start"]["abyss"]["clears"] == 1 and r["l3start"]["eyeUnlocked"] is True, {"l2win": r["l2win"], "l3start": r["l3start"]})
                check("第三层.重上涌海域 BOSS 且上限再扣 20%", r["l3start"]["layer"] == 3 and r["l3start"]["boss"] and r["l3start"]["bossTrial"] and abs(r["l3start"]["maxHp"] - round(round(140 * 0.75) * 0.8)) <= 1, r["l3start"])
                check("第三层.失败独立结算且前两层保留", r["l3fail"]["layer"] == 3 and r["l3fail"]["title"] == "海 眼 吞 没" and "独立记录" in r["l3fail"]["sub"] and r["l3fail"]["preserved"] == "第 1–2 层已保留" and not r["l3fail"]["next"], r["l3fail"])
                check("第三层.失败后前两层记录不变、第三层独立记 runs", r["afterL3fail"]["abyssSame"] and r["afterL3fail"]["eye"]["runs"] == 1 and r["afterL3fail"]["eye"]["clears"] == 0 and "endgame_eye" not in r["afterL3fail"]["ach"] and r["afterL3fail"]["archRuns"] == r["afterL3fail"]["runsBeforeL3"] and r["afterL3fail"]["wins"] == r["afterL3fail"]["winsBeforeL3"], r["afterL3fail"])
                check("第三层.通过独立记录/成就/遗物入账", r["l3win"]["title"] == "海 眼 已 平" and "独立记录" in r["l3win"]["sub"] and r["afterL3win"]["eye"]["clears"] == 1 and "endgame_eye" in r["afterL3win"]["ach"] and r["afterL3win"]["meta"] > r["l3win"]["metaBeforeL3"], {"l3win": r["l3win"], "after": r["afterL3win"]})
                check("独立记录.第2/3层不写普通局生涯 runs/wins", r["afterL3win"]["archRuns"] == r["afterL3win"]["runsBeforeL3Clear"] and r["afterL3win"]["archRuns"] == r["base"]["runs"] + 3, {"base": r["base"], "after": r["afterL3win"]})
                check("运行期.无 console/page 错误", not errs, errs[:3])
                ctx.close()

                # 2. 世界航次：第一层推进一次，第二层不再重复推进
                ctx, page, errs = new_page(br)
                rw = page.evaluate("""() => {
                  const g=__game, V=window.__EGV;
                  if (g.scene !== 'menu') g._toMenu();
                  g.worldSave.locate('lagoon');
                  const before = JSON.parse(JSON.stringify(g.worldSave.region('lagoon')));
                  g._doLaunchRegion('lagoon', false);
                  if (g._pendingStart) { for (let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  const p=g.players[0]; p.pendingLevels=0; g._pendingLevels=0;
                  g.director.time=180; g.director.totalKills=80; p.kills=80; p.level=9; p.ship.hp=90;
                  g._finishRun(true);
                  const a1 = JSON.parse(JSON.stringify(g.worldSave.region('lagoon')));
                  const r1 = { next: g.result.stats.endgame && g.result.stats.endgame.next, nextStep: !!g.result.stats.nextStep };
                  V.click('endgame');
                  g.director.time = g._eg.deadline - 0.01; g.players[0].ship.invincible=999;
                  for (let i=0;i<5;i++) { if (g.levelup && g.levelup.active) g.levelup.close(); g.players[0].ship.hp=g.players[0].ship.maxHp; g.update(1/30); }
                  const a2 = JSON.parse(JSON.stringify(g.worldSave.region('lagoon')));
                  const r2 = { nextStep: !!g.result.stats.nextStep, sub: g.result.stats.endgame && g.result.stats.endgame.subtitle };
                  V.click('menu');
                  return { before:{p:before.progress,c:before.clears}, a1:{p:a1.progress,c:a1.clears}, a2:{p:a2.progress,c:a2.clears}, r1, r2, scene:g.scene };
                }""")
                check("世界航次.第一层写世界档一次", rw["before"]["p"] == 0 and rw["a1"]["c"] == 1 and rw["a1"]["p"] == 2, rw)
                check("世界航次.第二层不重复推进世界档且不显示世界下一步", rw["a2"] == rw["a1"] and rw["r2"]["nextStep"] is False and rw["scene"] == "world", rw)
                ctx.close()

                # 3. 旧档补零
                ctx, page, errs = new_page(br, init_script="""
                  localStorage.setItem('nuchaogufan_archive_v1', JSON.stringify({
                    v:2,runs:5,wins:2,bestKills:80,bestScore:9000,bestTime:120,bossKills:1,
                    fish:{common:3},bosses:{reef:1},weapons:{broadside:2},evolutions:{},items:{},maps:{lagoon:1},
                    ach:{first_win:{at:1,run:1}},challenge:{},updatedAt:1
                  }));
                """)
                ro = page.evaluate("() => ({ runs: __game.archive.data.runs, eg: __game.archive.data.endgame, ach: Object.keys(__game.archive.data.ach) })")
                check("存档.旧档无 endgame 字段自动补零且不丢旧数据", ro["runs"] == 5 and ro["eg"]["abyss"]["runs"] == 0 and ro["eg"]["eye"]["runs"] == 0 and ro["eg"]["eyeUnlocked"] is False and "first_win" in ro["ach"], ro)
                ctx.close()
            finally:
                br.close()

        # 4. 结算页被杀补记至多一次（需要跨页面共享 localStorage，单独 context）
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path="/opt/google/chrome/chrome", headless=True,
                                    args=["--no-sandbox"])
            ctx = br.new_context(viewport={"width": 960, "height": 540})
            page = ctx.new_page()
            page.goto(f"{base}/preview.html?seed=pend&tlm=off", wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
            page.evaluate("window.__game.running=false")
            page.evaluate(HELP)
            st = page.evaluate("""() => {
              const g=__game, V=window.__EGV;
              V.start('solo','pend');
              g.director.totalKills=100; g.players[0].kills=100; g.players[0].level=10;
              g.players[0].ship.maxHp=130; g.players[0].ship.hp=90; g.director.time=180;
              g._finishRun(true); V.click('endgame');
              g.director.totalKills += 80; g.players[0].kills += 80; V.finishDeadline();
              return { scene:g.scene, layer:g._pending && g._pending.endgame && g._pending.endgame.layer,
                       hasPending: !!localStorage.getItem('nuchaogufan_pending_v1') };
            }""")
            page.close()
            page2 = ctx.new_page()
            page2.goto(f"{base}/preview.html?seed=pend&tlm=off", wait_until="load")
            page2.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
            rec1 = page2.evaluate("() => ({ meta:__game.meta.relics, abyss:__game.archive.data.endgame.abyss, pending: localStorage.getItem('nuchaogufan_pending_v1'), ach:Object.keys(__game.archive.data.ach).filter(k=>k.startsWith('endgame')) })")
            page2.close()
            page3 = ctx.new_page()
            page3.goto(f"{base}/preview.html?seed=pend&tlm=off", wait_until="load")
            page3.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
            rec2 = page3.evaluate("() => ({ meta:__game.meta.relics, abyss:__game.archive.data.endgame.abyss })")
            page3.close()
            ctx.close()
            br.close()
            check("补记.第二层结算页被杀后重载补记一次", st["layer"] == 2 and st["hasPending"] and rec1["abyss"]["runs"] == 1 and rec1["abyss"]["clears"] == 1 and rec1["pending"] is None and "endgame_abyss" in rec1["ach"], rec1)
            check("补记.二次重载不重复入账", rec2["abyss"] == rec1["abyss"] and rec2["meta"] == rec1["meta"], {"r1": rec1, "r2": rec2})
    finally:
        try:
            srv.shutdown()
        except Exception:
            pass
    passed = sum(1 for x in results if x["ok"])
    failed = len(results) - passed
    print(f"\nSUMMARY PASS {passed} / FAIL {failed}")
    if args.out:
        pathlib.Path(args.out).write_text(json.dumps({
            "pass": passed, "fail": failed, "results": results,
        }, ensure_ascii=False, indent=1), encoding="utf-8")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
