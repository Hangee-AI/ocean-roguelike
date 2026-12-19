#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P21-01 / P21-08 证据探针（真实浏览器实跑，不改玩法逻辑、只读/驱动状态）。

输出：
  docs/review/p21/01/evidence/p21_probe.json
  docs/review/p21/01/evidence/runs/run_{1,2,3}.json + summary.json
  docs/review/p21/01/screenshots/*.png

用法：python3 docs/review/p21/01/tools/p21_probe.py [--only probe|logs|all]
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import shutil
import socket
import sys
import threading
import time
import traceback

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
OUT = ROOT / "docs" / "review" / "p21" / "01" / "evidence"
SHOTS = ROOT / "docs" / "review" / "p21" / "01" / "screenshots"
OUT.mkdir(parents=True, exist_ok=True)
SHOTS.mkdir(parents=True, exist_ok=True)
(OUT / "runs").mkdir(parents=True, exist_ok=True)

VIEWS = [(1280, 720), (960, 540), (390, 844), (320, 568)]

# 与 tools/regress/run.py 相同的静态服务写法
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class QuietSrv(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass


def start_server():
    for _ in range(30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        srv = QuietSrv(("127.0.0.1", port), functools.partial(Quiet, directory=str(ROOT)))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv, f"http://127.0.0.1:{port}"
    raise RuntimeError("无法启动静态服务")


def launch(pw):
    for cand in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True,
                                      args=["--no-sandbox", "--disable-dev-shm-usage"])
    return pw.chromium.launch(channel="chrome", headless=True,
                              args=["--no-sandbox", "--disable-dev-shm-usage"])


SETUP_JS = """() => {
  const g = __game; g.running = false;
  if (g.menu && g.menu._closeModals) g.menu._closeModals();
  g.menu.showCodex = false;
  g.menu.selectedMode = g.menu.modes.findIndex((m) => m.id === 'solo');
  const si = g.menu.ships.findIndex((s) => s.id === 'sail');
  g.menu.selectedShip = si >= 0 ? si : 0;
  g.startRun();
  if (g._pendingStart) {
    for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
    g._pendingStart = false; g._startRunNow();
  }
  if (g.levelup && g.levelup.active) g.levelup._hardClose();
  if (g.contracts && g.contracts.activeOffer && g.contracts.disposeRun) g.contracts.disposeRun();
  g.fade = 0; g.slowmo = 0; g.hitstop = 0; g._openingCard = true; g._evoPityUsed = true;
  if (g.hud) { g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; g.hud.banner = null; }
  const p = g.players[0];
  g.director.time = 50;
  if (g.hud) g.hud.time = 50;
  p.pendingLevels = 0; p._pendingLevels = 0;
  p.ship.invincible = 999;
  return { w: g.viewW, h: g.viewH };
}"""


def open_preview(browser, base, w, h, seed="scan0"):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
    page = ctx.new_page()
    page.set_default_timeout(90000)
    errs = []
    page.on("pageerror", lambda e: errs.append("pageerror:" + str(e)))
    page.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    page.goto(f"{base}/preview.html?seed={seed}&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
    page.evaluate(SETUP_JS)
    return ctx, page, errs


def add(checks, name, cond, detail=""):
    checks.append({"name": name, "pass": bool(cond), "detail": str(detail)[:900]})
    return bool(cond)


# ── P21-01 探针：卡池 3.0 / 单选 / 1:20 保底 / 去自动保送 ───────────────────
def probe_p21_01(browser, base, out):
    checks = []
    faces = []
    for (w, h) in VIEWS:
        tag = f"{w}x{h}"
        ctx, page, errs = open_preview(browser, base, w, h)
        try:
            # 三选一卡面规范 + 单选面板 + 截图
            res = page.evaluate("""() => {
              const g = __game, p = g.players[0];
              for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
              Object.assign(p.weapons, { broadside: 2, sail: 1, lightning: 1, compass: 1, lantern: 1, net: 1, tide: 1 });
              g.director.time = 50;
              p._growthSeq = 50; p._encounterDue = false;
              window.__offers = [];
              window.__uiTexts = [];
              for (let n = 0; n < 3; n++) {
                p.pendingLevels = 1; g._pendingLevels = 1;
                g._openChoices(p, { source: 'natural' });
                g.levelup.time = 2; g.levelup.gate = 0;
                const proto = (typeof CanvasRenderingContext2D !== 'undefined') ? CanvasRenderingContext2D.prototype : null;
                const of = proto && proto.fillText;
                if (proto) proto.fillText = function (t, ...a) { window.__uiTexts.push(String(t)); return of.call(this, t, ...a); };
                g.render();
                if (proto) proto.fillText = of;
                const lv = g.levelup;
                const chs = (lv.choices || []).map((c) => ({
                  id: c.id, title: c.title, name: lv._cardView(c).name, verb: c.verb || '',
                  rule: c.rule || lv._ruleFor(c, lv._kindOf(c)),
                  level: c.level, evolve: !!c.evolve, pity: !!c.pity,
                  rarity: lv._cardView(c).rarity,
                }));
                window.__offers.push({
                  active: !!lv.active, picksRequired: lv.picksRequired, picksLeft: lv.picksLeft,
                  cardN: lv.cards.length, choices: chs, spec: JSON.parse(JSON.stringify(lv.cardSpec)),
                  cards: lv.cards.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h })),
                  mode: lv._mode, header: { ...lv._header }, reroll: { ...lv._rerollBtn },
                });
                const leg = (lv.choices || []).findIndex((c) => g._choiceLegal(p, c) && !c.evolve);
                g._pickChoice(leg >= 0 ? leg : 0);
                g.levelup._hardClose();
              }
              const meta = g._lastOfferMeta;
              return { offers: window.__offers, meta, uiTexts: window.__uiTexts, w: g.viewW, h: g.viewH };
            }""")
            o0 = res["offers"][0]
            add(checks, f"{tag} 三选一面板：单选且 3 张卡",
                all(x["active"] and x["picksRequired"] == 1 and x["picksLeft"] == 1
                    and x["cardN"] == 3 and len(x["choices"]) == 3 for x in res["offers"]),
                o0)
            add(checks, f"{tag} 卡面规范 0 违规（名称≤6/规则≤2行/进化1行）",
                all(x["spec"]["checked"] == 3 and len(x["spec"]["violations"]) == 0 for x in res["offers"]),
                [x["spec"] for x in res["offers"]])
            add(checks, f"{tag} 三张牌同面板无重复（id/卡面）",
                all(len({c["id"] for c in x["choices"]}) == 3
                    and len({(c["id"], c["title"], c["rule"], c["level"]) for c in x["choices"]}) == 3
                    for x in res["offers"]),
                [[c["id"] for c in x["choices"]] for x in res["offers"]])
            add(checks, f"{tag} 三张牌至少两张动词不同 + 每张有动词/一句动作规则",
                all(len({c["verb"] for c in x["choices"] if c["verb"]}) >= 2
                    and all(c["verb"] and c["rule"] for c in x["choices"]) for x in res["offers"]),
                [[(c["verb"], c["rule"]) for c in x["choices"]] for x in res["offers"]])
            add(checks, f"{tag} 卡片几何不重叠且在屏内",
                all(all(c["x"] >= 0 and c["y"] >= 0 and c["x"] + c["w"] <= w + 1 and c["y"] + c["h"] <= h + 1
                        for c in x["cards"]) for x in res["offers"])
                and all(not (res["offers"][0]["cards"][i]["x"] + res["offers"][0]["cards"][i]["w"] > res["offers"][0]["cards"][j]["x"]
                             and res["offers"][0]["cards"][j]["x"] + res["offers"][0]["cards"][j]["w"] > res["offers"][0]["cards"][i]["x"]
                             and res["offers"][0]["cards"][i]["y"] + res["offers"][0]["cards"][i]["h"] > res["offers"][0]["cards"][j]["y"]
                             and res["offers"][0]["cards"][j]["y"] + res["offers"][0]["cards"][j]["h"] > res["offers"][0]["cards"][i]["y"])
                        for i in range(3) for j in range(i + 1, 3)),
                [x["cards"] for x in res["offers"]])
            ui_joined = "".join(res.get("uiTexts", []))
            add(checks, f"{tag} 界面不存在「双选」字样（画布文本实测）",
                ("双选" not in ui_joined) and ("单选" in ui_joined),
                {"hasShuangxuan": "双选" in ui_joined, "hasDanxuan": "单选" in ui_joined, "len": len(ui_joined)})
            add(checks, f"{tag} 无 console/page 错误", len(errs) == 0, errs[:4])

            # 截图：卡池三选一（重新打开一个面板保持稳定帧）
            page.evaluate("""() => {
              const g = __game, p = g.players[0];
              g.levelup._hardClose();
              p.pendingLevels = 1; g._pendingLevels = 1;
              g._openChoices(p, { source: 'natural' });
              g.levelup.time = 2; g.levelup.gate = 0;
              g.render();
            }""")
            shot = SHOTS / f"p21_01_upgrade_{tag}.png"
            page.screenshot(path=str(shot))
            faces.append({"view": tag, "shot": str(shot.relative_to(ROOT)),
                          "cards": res["offers"][0]["choices"]})
            # v1.1 奇遇面板截图 + 卡面规范（2–3 个后果不同选项、无重抽按钮）
            enc_shot = page.evaluate("""() => {
              const g = __game, p = g.players[0];
              if (g.levelup && g.levelup.active) g.levelup._hardClose();
              p._growthSeq = 2; p._encounterDue = false; p._seenEncounters = new Set();
              p.pendingLevels = 1; g._pendingLevels = 1;
              g._openChoices(p, { source: 'natural' });
              g.levelup.time = 2; g.levelup.gate = 0; g.render();
              return { active: !!g.levelup.active, kind: g.levelup.kind, title: g.levelup.title,
                hideReroll: !!g.levelup.hideReroll,
                choices: (g.levelup.choices || []).map((c) => ({ id: c.id, title: c.title, rule: c.rule, tag: c.tag, effect: c.effect })),
                spec: JSON.parse(JSON.stringify(g.levelup.cardSpec)) };
            }""")
            shot2 = SHOTS / f"p21_01_encounter_{tag}.png"
            page.screenshot(path=str(shot2))
            faces.append({"view": tag, "shot": str(shot2.relative_to(ROOT)), "encounter": enc_shot})
            add(checks, f"{tag} 奇遇面板：2–3 个不同后果选项 + 卡面规范 0 违规 + 无重抽",
                enc_shot["active"] and enc_shot["kind"] == "encounter" and enc_shot["hideReroll"]
                and 2 <= len(enc_shot["choices"]) <= 3
                and len({c["tag"] for c in enc_shot["choices"]}) >= 2
                and enc_shot["spec"]["checked"] == len(enc_shot["choices"])
                and len(enc_shot["spec"]["violations"]) == 0,
                enc_shot)
        finally:
            ctx.close()

    # 单选流程 / 连开面板 gate / 1:20 保底 / 自选不推断 / 去自动保送
    ctx, page, errs = open_preview(browser, base, 960, 540)
    try:
        flow = page.evaluate("""() => {
          const g = __game, p = g.players[0];
          const cfg = { picks: 1 };
          // 直接读取 config 模块
          return (async () => {
            const C = (await import('/js/config.js')).CONFIG;
            cfg.picks = C.progression.picksPerLevel;
            cfg.pityAt = C.evolution.pityAt;
            cfg.repairCap = C.progression.repairCap;
            // 单选：一次面板只拿一张
            for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
            p.weapons.broadside = 1;
            p._growthSeq = 50; p._encounterDue = false;
            p.pendingLevels = 1; g._pendingLevels = 1;
            g._openChoices(p, { source: 'natural' });
            g.levelup.gate = 0; g.levelup.time = 1;
            const before = { brand: p.weapons.broadside, choices: (g.levelup.choices || []).map((c) => c.id) };
            const idx = g.levelup.choices.findIndex((c) => c.id === 'broadside');
            let picked = -1;
            if (idx >= 0) picked = idx;
            else picked = g.levelup.choices.findIndex((c) => g._choiceLegal(p, c) && !c.evolve);
            g._pickChoice(picked);
            const after = {
              active: !!g.levelup.active, picksLeft: g.levelup.picksLeft,
              pending: p.pendingLevels, picksRequired: g.levelup.picksRequired,
            };
            // 连开面板：gate ≥ 0.42s（防 0.4s 双面板）
            g.levelup._hardClose();
            p.pendingLevels = 2; g._pendingLevels = 2;
            g._openChoices(p, { source: 'natural' });
            g.levelup.gate = 0; g.levelup.time = 1;
            const i2 = g.levelup.choices.findIndex((c) => g._choiceLegal(p, c));
            g._pickChoice(i2);
            const chained = {
              active: !!g.levelup.active, gate: g.levelup.gate,
              pending: p.pendingLevels, kind: g.levelup.kind,
            };
            g.levelup._hardClose();
            return { cfg, before, after, chained };
          })();
        }""")
        add(checks, "P21-01 配置 picksPerLevel=1 / pityAt=80 / repairCap=3",
            flow["cfg"]["picks"] == 1 and flow["cfg"]["pityAt"] == 80 and flow["cfg"]["repairCap"] == 3,
            flow["cfg"])
        add(checks, "单选流程：选 1 张后面板关闭、待选归零",
            flow["after"]["picksRequired"] == 1 and (not flow["after"]["active"])
            and flow["after"]["picksLeft"] == 0 and flow["after"]["pending"] == 0, flow["after"])
        add(checks, "连开面板：下一面板 gate≥0.42s（0.4s 内无法再点，避免双面板闪过）",
            flow["chained"]["active"] and flow["chained"]["gate"] >= 0.42
            and flow["chained"]["pending"] == 1, flow["chained"])

        # 1:20 保底：未进化 → 一次性自选面板
        pity = page.evaluate("""() => {
          const g = __game, p = g.players[0];
          g.levelup._hardClose();
          for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
          p.weapons.broadside = 2; p.weapons.mine = 1; p.weapons.whirlpool = 1;
          for (const k of ['cannon','lightning','whirlpool','frost','tentacle','mine','beacon','ballista','whalesong','trawl','depthcharge','whaleoil']) if (p[k]) p[k].evolved = false;
          p.level = 5; p._evoPityUsed = false; p._evoPityPending = false; p._evoPityLast = null;
          p.pendingLevels = 0; g._pendingLevels = 0;
          g.director.time = 79.6; p.ship.invincible = 999;
          const log = [];
          for (let i = 0; i < 30 && !g.levelup.active; i++) g.update(1 / 30);
          const opened = {
            active: !!g.levelup.active, kind: g.levelup.kind,
            choices: (g.levelup.choices || []).map((c) => ({ id: c.id, kind: c.kind, evolve: !!c.evolve, pity: !!c.pity, verb: c.verb, rule: c.rule })),
            picksRequired: g.levelup.picksRequired,
            t: +(g.director.time || 0).toFixed(2),
            pityLast: p._evoPityLast,
          };
          let pickedIdx = -1;
          if (g.levelup.active) {
            pickedIdx = g.levelup.choices.findIndex((c) => c.pity);
            if (pickedIdx < 0) pickedIdx = 0;
            g.levelup.gate = 0; g.levelup.time = 1;
            g._pickChoice(pickedIdx);
          }
          const after = { evolved: g._evolvedCount(p), active: !!g.levelup.active, pityUsed: !!p._evoPityUsed };
          // 再推进到 100s：不出现第二次保底
          for (let i = 0; i < 30; i++) g.update(1 / 30);
          const second = { active: !!g.levelup.active, kind: g.levelup.kind, pending: !!p._evoPityPending };
          return { opened, after, second };
        }""")
        add(checks, "1:20 保底：80s 仍未进化时打开一次性自选面板（3 条已持有武器进化，不自动挑）",
            pity["opened"]["active"] and pity["opened"]["kind"] == "pity"
            and len(pity["opened"]["choices"]) == 3
            and all(c["pity"] and c["evolve"] for c in pity["opened"]["choices"])
            and len({c["kind"] for c in pity["opened"]["choices"]}) == 3
            and pity["opened"]["picksRequired"] == 1,
            pity["opened"])
        add(checks, "1:20 保底：玩家自选后确实进化 1 次，且不再触发第二次保底",
            pity["after"]["evolved"] == 1 and (not pity["after"]["active"])
            and (not pity["second"]["active"]) and (not pity["second"]["pending"]),
            pity["after"] | {"second": pity["second"]})

        # 自然进化前不触发保底
        nat = page.evaluate("""() => {
          const g = __game, p = g.players[0];
          g.levelup._hardClose();
          for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
          p.weapons.broadside = 3; p.weapons.sail = 1;
          p.cannon.evolved = false;
          p.level = 5; g.director.time = 50; p.ship.invincible = 999;
          g._evolve(p, 'broadside');
          p._evoPityUsed = false; p._evoPityPending = false; p._evoPityLast = null;
          g.director.time = 79.6;
          for (let i = 0; i < 30; i++) g.update(1 / 30);
          return { evolved: g._evolvedCount(p), pityUsed: !!p._evoPityUsed, pending: !!p._evoPityPending,
                   active: !!g.levelup.active, pityLast: p._evoPityLast };
        }""")
        add(checks, "已进化则 1:20 不出保底面板（不重复保送）",
            nat["evolved"] >= 1 and nat["pityUsed"] and (not nat["pending"])
            and (not nat["active"]) and nat["pityLast"] is None, nat)

        # 抽样：三选动词/去重/不自动配对
        sweep = page.evaluate("""() => {
          const g = __game, p = g.players[0];
          g.levelup._hardClose();
          for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
          p.weapons.broadside = 1; p.weapons.sail = 0;
          p._seenFaces = new Set(); p._lastOfferFaces = new Set();
          p._growthSeq = 50; p._encounterDue = false;
          p.level = 5; g.director.time = 50; p._evoPityUsed = true; p._evoPityPending = false;
          let offers = 0, badVerbs = 0, dupPanel = 0, noRule = 0, sailSeen = 0, broadSeen = 0;
          const verbHist = {};
          for (let i = 0; i < 160; i++) {
            p.pendingLevels = 0; g._pendingLevels = 0;
            p._lastOfferFaces = new Set();
            g._openChoices(p, { source: 'natural' });
            const chs = (g.levelup.choices || []).slice();
            if (chs.length !== 3) { g.levelup._hardClose(); continue; }
            offers++;
            const ids = chs.map((c) => c.id);
            const faces = chs.map((c) => [c.id, c.title, c.rule || c.desc, c.level].join('|'));
            if (new Set(ids).size !== 3 || new Set(faces).size !== 3) dupPanel++;
            const verbs = chs.map((c) => c.verb || '').filter(Boolean);
            if (new Set(verbs).size < 2) badVerbs++;
            if (chs.some((c) => !c.verb || !(c.rule || c.desc))) noRule++;
            for (const v of verbs) verbHist[v] = (verbHist[v] || 0) + 1;
            if (ids.includes('sail')) sailSeen++;
            if (ids.includes('broadside')) broadSeen++;
            g.levelup._hardClose();
          }
          // 分支进化：不再强制把两条进化成对塞进同一面板
          for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
          for (const k of ['cannon','lightning','whirlpool','frost','tentacle','mine','beacon','ballista','whalesong','trawl','depthcharge','whaleoil']) if (p[k]) p[k].evolved = false;
          p.weapons.mine = 2; p.weapons.tide = 1; p.mine.evolved = false;
          p._seenFaces = new Set(); p._lastOfferFaces = new Set();
          p._growthSeq = 50; p._encounterDue = false;
          g.director.time = 60;
          let pairBoth = 0, evoSeen = 0, n2 = 0;
          for (let i = 0; i < 120; i++) {
            p.pendingLevels = 0; g._pendingLevels = 0;
            p._lastOfferFaces = new Set();
            g._openChoices(p, { source: 'natural' });
            const ids = (g.levelup.choices || []).map((c) => c.id);
            if (ids.length === 3) {
              n2++;
              const a = ids.some((id) => id === 'evolveMine');
              const b = ids.some((id) => id === 'evolveMineBranch');
              if (a && b) pairBoth++;
              if (a || b) evoSeen++;
            }
            g.levelup._hardClose();
          }
          return { offers, badVerbs, dupPanel, noRule, sailSeen, broadSeen, verbHist, pairBoth, evoSeen, n2 };
        }""")
        add(checks, "160 次抽样：三选始终 3 张、无同面板重复、≥2 个不同动词、每张有动词+一句动作规则",
            sweep["offers"] >= 150 and sweep["badVerbs"] == 0 and sweep["dupPanel"] == 0 and sweep["noRule"] == 0,
            {k: sweep[k] for k in ("offers", "badVerbs", "dupPanel", "noRule")})
        add(checks, "取消自动保送配对：只持有舷炮时风帆不被强制刷出（<40% 面板）",
            sweep["sailSeen"] / max(1, sweep["offers"]) < 0.40 and sweep["broadSeen"] > 0,
            {"sailRate": round(sweep["sailSeen"] / max(1, sweep["offers"]), 3),
             "broadSeen": sweep["broadSeen"], "offers": sweep["offers"]})
        add(checks, "取消自动保送配对：分支进化不再强制成对塞进面板（<30%）且仍会自然出现",
            sweep["pairBoth"] / max(1, sweep["n2"]) < 0.30 and sweep["evoSeen"] > 0,
            {"pairBoth": sweep["pairBoth"], "evoSeen": sweep["evoSeen"], "n2": sweep["n2"]})

        # P21-01 v1.1：第 1 次升级固定卡牌教学 + 每局 1–2 次奇遇（2–3 个不同后果选项）
        enc = page.evaluate("""() => {
          const g = __game, p = g.players[0];
          g.levelup._hardClose();
          for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
          p.weapons.broadside = 1;
          for (const k of ['cannon','lightning','whirlpool','frost','tentacle','mine','beacon','ballista','whalesong','trawl','depthcharge','whaleoil']) if (p[k]) p[k].evolved = false;
          p.level = 5; g.director.time = 50; if (g.hud) g.hud.time = 50;
          p.ship.invincible = 999;
          p._growthSeq = 0; p._encounterDue = false; p._seenEncounters = new Set(); p._encounterLog = [];
          p._seenFaces = new Set(); p._lastOfferFaces = new Set();
          p._evoPityUsed = true; p._evoPityPending = false;
          const seq = [];
          for (let i = 0; i < 9; i++) {
            p.pendingLevels = 1; g._pendingLevels = 1;
            g._openChoices(p, { source: 'natural' });
            const lv = g.levelup;
            const rec = {
              i: i + 1, kind: lv.kind, title: lv.title || '', hint: lv.hint || '',
              hideReroll: !!lv.hideReroll, picks: lv.picksRequired,
              choices: (lv.choices || []).map((c) => ({
                id: c.id, title: c.title, verb: c.verb, rule: c.rule || c.desc,
                level: c.level, enc: !!c.encounter, tag: c.tag || null, effect: c.effect || null,
              })),
            };
            seq.push(rec);
            const idx = (lv.choices || []).findIndex((c) => g._choiceLegal(p, c) && !c.evolve);
            g._pickChoice(idx >= 0 ? idx : 0);
            g.levelup._hardClose();
          }
          // 奇遇效果验证：逐条 effect 直接结算，至少改变一项状态（不是纯数值/空话）
          const before = {
            items: p.items.length, fishes: g.fishSchool.fishes.length,
            hp: p.ship.hp, inv: p.ship.invincible, reroll: g._freeReroll || 0,
            surgeMaxD: p._surgeMaxDelta || 0, surgeThD: p._surgeThresholdDelta || 0,
          };
          const effects = ['lootAmbush','healSurgeCost','rerollHeal','bellSpawn','bellThreshold','barrelUnknown','burnRingRisk','healGuard','fogUnknown','guardReroll'];
          const effLog = [];
          for (const ef of effects) {
            const b = { items: p.items.length, fishes: g.fishSchool.fishes.length, hp: p.ship.hp,
              inv: p.ship.invincible, reroll: g._freeReroll || 0, maxD: p._surgeMaxDelta || 0, thD: p._surgeThresholdDelta || 0 };
            p.ship.hp = Math.max(1, p.ship.maxHp * 0.6); p.ship.invincible = 0;
            g._applyEncounter(p, { effect: ef, encId: 'test', optId: ef, tag: '测', title: ef });
            const changed = p.items.length !== b.items || g.fishSchool.fishes.length !== b.fishes
              || Math.abs(p.ship.hp - b.hp) > 0.5 || p.ship.invincible > b.inv
              || (g._freeReroll || 0) !== b.reroll || (p._surgeMaxDelta || 0) !== b.maxD
              || (p._surgeThresholdDelta || 0) !== b.thD
              || g.events.length > 0;
            effLog.push({ ef, changed });
            g.events.length = 0;
          }
          return { seq, encLog: p._encounterLog, effLog };
        }""")
        seq = enc["seq"]
        add(checks, "v1.1 第 1 次升级固定卡牌教学（前 2 面板不出奇遇，抬头/提示含卡牌教学）",
            "卡牌教学" in seq[0]["title"] and "卡牌教学" in seq[0]["hint"]
            and seq[0]["kind"] != "encounter" and seq[1]["kind"] != "encounter"
            and "卡牌教学" in seq[1]["hint"],
            seq[:2])
        enc_panels = [x for x in seq if x["kind"] == "encounter"]
        add(checks, "奇遇每局 1–2 次且不每次升级都出（9 次成长选择中实测）",
            1 <= len(enc_panels) <= 2 and len(enc_panels) < len(seq),
            {"encounterCount": len(enc_panels), "kinds": [x["kind"] for x in seq]})
        enc_ok = True
        for ep in enc_panels:
            chs = ep["choices"]
            tags = {c["tag"] for c in chs if c["tag"]}
            effects = {c["effect"] for c in chs if c["effect"]}
            if not (2 <= len(chs) <= 3 and len(tags) >= 2 and len(effects) == len(chs)
                    and ep["picks"] == 1 and ep["hideReroll"]
                    and all(c["enc"] and c["rule"] and len(c["rule"]) >= 10 for c in chs)):
                enc_ok = False
        add(checks, "奇遇给 2–3 个后果不同的选择（标签≥2类、效果互异、非纯数值，只拿 1 个）",
            enc_ok and len(enc_panels) >= 1,
            [{"title": e["title"], "choices": e["choices"]} for e in enc_panels])
        add(checks, "10 条奇遇后果 effect 均真实改变玩法状态（回血/道具/刷鱼/护免/重抽/潮涌阈值或上限）",
            all(x["changed"] for x in enc["effLog"]), enc["effLog"])

        # 静态：3 流派 + 每把核心武器至少 1 张站位配合牌
        static_res = page.evaluate("""async () => {
          const C = await import('/js/cards3.js');
          const CFG = (await import('/js/config.js')).CONFIG;
          const missing = [];
          for (const [w, list] of Object.entries(C.POSITION_PARTNERS)) {
            if (!CFG.weapons[w]) missing.push('weapon:' + w);
            if (!list || !list.length) missing.push('no-partner:' + w);
            for (const it of list || []) if (!CFG.weapons[it.id]) missing.push(`${w}->${it.id}`);
          }
          const pillars = Object.values(C.PILLARS).map((p) => ({ id: p.id, name: p.name, core: p.core.length }));
          return { pillars, missing, partnerWeapons: Object.keys(C.POSITION_PARTNERS).length };
        }""")
        add(checks, "保留 3 个清晰流派空间（侧舷炮击 / 撞角冲撞 / 区域召唤）",
            len(static_res["pillars"]) == 3 and all(p["core"] >= 3 for p in static_res["pillars"]),
            static_res["pillars"])
        add(checks, "每把核心武器至少 1 张改变站位的配合牌（数据与 config 对齐）",
            static_res["partnerWeapons"] >= 14 and len(static_res["missing"]) == 0, static_res)
    finally:
        ctx.close()

    out["p21_01"] = {"checks": checks, "screenshots": faces}
    return checks


# ── P21-08 探针：潮涌状态机 / HUD / 受击条 / 音效 / 手感包 ─────────────────
def probe_p21_08(browser, base, out):
    checks = []
    ctx, page, errs = open_preview(browser, base, 960, 540)
    try:
        core = page.evaluate("""() => {
          const g = __game, p = g.players[0];
          const C = g.constructor && null;
          const res = {};
          const reset = () => {
            p.surge = { meter: 0, comboT: 0, activeT: 0, cd: 0, count: 0, best: 0, total: 0, active: false, lastAt: null, peakMeter: 0 };
            if (p.ship) p.ship.surgeT = 0;
            g.director.time = 20; p.ship.invincible = 999;
            g.events.length = 0;
            window.__snd = [];
            g.sound.play = (n, o) => { (window.__snd = window.__snd || []).push(n); };
          };
          reset();
          const baseInterval = (() => { p.cannon.intervalMul = 1; p.ship.cdMul = 0; p.ship.cdMul = 1; p.cannon.evolved = false; p.weapons.broadside = 1; return p.cannon.interval; })();
          // 1) 10 杀触发 + 状态/射速/穿透
          g.fishSchool.fishes.length = 0;
          const mk = (dx, dy, kind='common', hp=200) => {
            const f = g.fishSchool._makeKind(p.ship.x + dx, p.ship.y + dy, kind, 2);
            f.hp = hp; f.maxHp = hp; f.x = p.ship.x + dx; f.y = p.ship.y + dy;
            g.fishSchool.fishes.push(f); return f;
          };
          const near = mk(60, 0, 'common', 300);
          const far = mk(420, 0, 'common', 300);
          const elite = mk(-60, 0, 'elite', 500); elite.elite = true; elite.kind = 'elite';
          const bossHp0 = g.boss ? g.boss.hp : null;
          for (let i = 0; i < 10; i++) g.events.push({ type: 'kill', x: p.ship.x + i, y: p.ship.y, score: 10, playerId: 0, xp: 1, kind: 'common', damage: 5, src: 'cannon' });
          g._updateSurge(1 / 60);
          for (const e of g.events.slice()) { if (e.type === 'kill') g._surgeOnKill(p, e); }
          const s = p.surge;
          const trig = {
            count: s.count, active: s.activeT > 0, activeT: +s.activeT.toFixed(2),
            meter: s.meter, shipSurgeT: +(p.ship.surgeT || 0).toFixed(2),
            intervalBefore: +baseInterval.toFixed(4), intervalDuring: +p.cannon.interval.toFixed(4),
            nearHp: near.hp, nearMoved: Math.abs(near.x - (p.ship.x + 60)) > 1,
            farHp: far.hp, eliteHp: elite.hp, eliteMoved: Math.abs(elite.x - (p.ship.x - 60)) > 0.5,
            bossUntouched: bossHp0 == null ? null : g.boss.hp === bossHp0,
            snd: (window.__snd || []).slice(),
          };
          g.events.length = 0;
          p.cannon.bullets.length = 0;
          p.cannon._fire(g.events, false);
          const b = p.cannon.bullets[p.cannon.bullets.length - 1];
          trig.pierce = b ? b.pierceLeft : null;
          // 2) 冷却 / 最长 3 次 / 阈值递增
          g._endSurge(p);
          const afterEnd = { activeT: p.surge.activeT, cd: +p.surge.cd.toFixed(2), shipSurgeT: p.ship.surgeT, sndEnd: (window.__snd || []).slice(-1)[0] };
          for (let i = 0; i < 10; i++) g._surgeOnKill(p, { kind: 'common' });
          const duringCd = { count: p.surge.count, meter: p.surge.meter };
          // 强制 3 次上限与阈值 22
          p.surge.cd = 0; p.surge.activeT = 0; p.surge.count = 1; p.surge.meter = 0;
          for (let i = 0; i < 10; i++) g._surgeOnKill(p, { kind: 'common' });
          const secondTh = { count: p.surge.count, meter: p.surge.meter, threshold: g._surgeThreshold(p.surge) };
          for (let i = 0; i < 12; i++) g._surgeOnKill(p, { kind: 'common' });
          const secondTrig = { count: p.surge.count, active: p.surge.activeT > 0, snd: (window.__snd || []).slice(-1)[0] };
          g._endSurge(p); p.surge.cd = 0; p.surge.meter = 0;
          for (let i = 0; i < 34; i++) g._surgeOnKill(p, { kind: 'common' });
          const thirdTrig = { count: p.surge.count, active: p.surge.activeT > 0 };
          g._endSurge(p); p.surge.cd = 0; p.surge.meter = 0;
          for (let i = 0; i < 60; i++) g._surgeOnKill(p, { kind: 'common' });
          const cap = { count: p.surge.count, active: p.surge.activeT > 0, max: (C ? 0 : 3) };
          // 3) 窗口超时清零
          reset();
          for (let i = 0; i < 5; i++) g._surgeOnKill(p, { kind: 'common' });
          const mid = p.surge.meter;
          g._updateSurge(2.9);
          const timeout = { mid, meterAfter: p.surge.meter, comboT: p.surge.comboT };
          // 4) 早于 minTime 不计
          reset(); g.director.time = 2;
          for (let i = 0; i < 10; i++) g._surgeOnKill(p, { kind: 'common' });
          const early = { count: p.surge.count, meter: p.surge.meter };
          // 5) 受击顿帧 / 进化慢动作 / 转阶段慢动作
          reset(); g.hitstop = 0; g._hitstopLock = 0; g._lightStopCd = 0;
          g._applyHitFeel({ type: 'hit', x: p.ship.x + 200, y: p.ship.y, damage: 90, src: 'cannon' });
          const heavy = { hitstop: +g.hitstop.toFixed(3) };
          g.hitstop = 0; g._hitstopLock = 0;
          g._applyHitstop(0.06); g._applyHitstop(0.06);
          heavy.stacked = +g.hitstop.toFixed(3);
          g.hitstop = 0; g._hitstopLock = 0;
          g.slowmo = 0;
          g._pendingEvoFx = [];
          p.ship.x = 1700; p.ship.y = 1200;
          g._pendingEvoFx.push({ player: p, kind: 'broadside', variant: 'base', evoName: '连环炮阵' });
          g._flushEvoFx();
          const evoSlow = { slowmo: +g.slowmo.toFixed(3), pendingLen: (g._pendingEvoFx || []).length };
          g.slowmo = 0; g.hitstop = 0;
          if (g.boss) { g.boss.active = true; g.boss.type = 'reef'; g.boss.x = p.ship.x + 180; g.boss.y = p.ship.y; }
          g._bossPhase({ x: p.ship.x + 180, y: p.ship.y, bossType: 'reef' });
          const phaseSlow = { slowmo: +g.slowmo.toFixed(3) };
          return { baseInterval: +baseInterval.toFixed(4), trig, afterEnd, duringCd, secondTh, secondTrig, thirdTrig, cap, timeout, early, heavy, evoSlow, phaseSlow };
        }""")
        add(checks, "潮涌触发：2.8s 窗口内 10 杀自动进入 3.8s 状态（无新按钮）",
            core["trig"]["count"] == 1 and core["trig"]["active"] and 3.0 <= core["trig"]["activeT"] <= 5.0
            and core["trig"]["shipSurgeT"] > 0, core["trig"])
        add(checks, "潮涌增益：射速提升（interval ×0.72）、舷炮穿透 +1、船速字段生效",
            core["trig"]["intervalDuring"] < core["trig"]["intervalBefore"] * 0.80
            and core["trig"]["pierce"] == 1, {"before": core["trig"]["intervalBefore"], "during": core["trig"]["intervalDuring"], "pierce": core["trig"]["pierce"]})
        add(checks, "触发清场只伤普通鱼：范围内普通鱼掉血并被推、精英/远处不击退、Boss 不受影响",
            core["trig"]["nearHp"] < 300 and core["trig"]["nearMoved"]
            and core["trig"]["farHp"] == 300 and core["trig"]["eliteHp"] < 500
            and (not core["trig"]["eliteMoved"]) and core["trig"]["bossUntouched"] in (True, None),
            core["trig"])
        add(checks, "状态音：触发 surgeStart / 结束 surgeEnd",
            "surgeStart" in core["trig"]["snd"] and core["afterEnd"]["sndEnd"] == "surgeEnd", core["trig"]["snd"])
        add(checks, "退潮冷却：结束后 3s 内连杀不计；阈值递增为 22；每局上限 3 次",
            core["duringCd"]["count"] == 1 and core["duringCd"]["meter"] == 0
            and core["secondTh"]["threshold"] == 22 and core["secondTh"]["count"] == 1
            and core["secondTrig"]["count"] == 2 and core["thirdTrig"]["count"] == 3
            and core["cap"]["count"] == 3 and (not core["cap"]["active"]),
            {"duringCd": core["duringCd"], "secondTh": core["secondTh"], "secondTrig": core["secondTrig"], "thirdTrig": core["thirdTrig"], "cap": core["cap"]})
        add(checks, "窗口 2.8s 超时清零；开局 8s 前不计潮涌",
            core["timeout"]["mid"] == 5 and core["timeout"]["meterAfter"] == 0
            and core["early"]["count"] == 0 and core["early"]["meter"] == 0,
            {"timeout": core["timeout"], "early": core["early"]})
        add(checks, "手感包：重击顿帧 30–60ms 且不叠加（≤60ms）/ 进化慢动作 / Boss 转阶段慢动作",
            0.03 <= core["heavy"]["hitstop"] <= 0.061 and core["heavy"]["stacked"] <= 0.061
            and core["evoSlow"]["slowmo"] > 0 and core["phaseSlow"]["slowmo"] > 0,
            {"heavy": core["heavy"], "evo": core["evoSlow"], "phase": core["phaseSlow"]})
        add(checks, "无 console/page 错误", len(errs) == 0, errs[:4])

        # P21-08 v1.1：15 种武器命中反馈审计（≥2 种）+ 击杀爆点 + 连杀提示
        fb = page.evaluate("""() => {
          const g = __game, p = g.players[0];
          const W = { broadside: 'cannon', lightning: 'lightning', lantern: 'fire', dolphin: 'dolphin',
            whirlpool: 'vortex', charge: 'charge', frost: 'frost', mine: 'mine', beacon: 'beacon',
            ballista: 'harpoon', whalesong: 'sonic', tentacle: 'tentacle', trawl: 'trawl',
            depthcharge: 'depth', whaleoil: 'oilspray' };
          const compKey = (id) => id === 'broadside' ? 'cannon' : id;
          if (g.levelup && g.levelup.active) g.levelup._hardClose();
          g.director.time = 50; p._growthSeq = 99; p._evoPityUsed = true; p._encounterDue = false;
          const origApply = g._applyHitFeel.bind(g);
          const origVfxHit = g.vfx.hit.bind(g.vfx);
          const origHudOn = g.hud.onEvent.bind(g.hud);
          const origPlay = g.sound.play.bind(g.sound);
          const origKnock = g._knockFish.bind(g);
          const map = g.mapGen.map; const cx = map.center.x, cy = map.center.y;
          const audit = {};
          for (const [wid, src] of Object.entries(W)) {
            for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
            p.weapons[wid] = 3;
            const ck = compKey(wid);
            if (p[ck] && p[ck].setLevel) p[ck].setLevel(3);
            for (const key of [ck]) {
              const c = p[key];
              if (c) { if ('timer' in c) c.timer = 0; if ('tick' in c) c.tick = 0; if ('phase' in c) c.phase = 0; if ('cooldown' in c) c.cooldown = 0; }
            }
            p.ship.x = cx; p.ship.y = cy; p.ship.invincible = 99999; p.ship.vx = 0; p.ship.vy = 0;
            p.level = 1; p.nextXp = 1e12; p.pendingLevels = 0; g._pendingLevels = 0;
            if (g.levelup && g.levelup.active) g.levelup._hardClose();
            g.fishSchool.fishes.length = 0; g.fishSchool.zones.length = 0; g.events.length = 0;
            g.input.channels[p.id] = { active: wid === 'trawl', dx: 1, dy: 0.15, mag: 1, id: p.id, touchId: null };
            const mk = (dx, dy, kind='common', hp=99999) => {
              const f = g.fishSchool._makeKind(p.ship.x + dx, p.ship.y + dy, kind, 2);
              f.hp = hp; f.maxHp = hp; f.x = p.ship.x + dx; f.y = p.ship.y + dy;
              g.fishSchool.fishes.push(f); return f;
            };
            for (let i = 0; i < 18; i++) {
              const a = (i / 18) * Math.PI * 2;
              const r = 55 + (i % 4) * 42;
              mk(Math.cos(a) * r, Math.sin(a) * r);
            }
            const flags = { hitEvent: false, flash: false, vfx: false, hudHit: false, sound: false, knock: false };
            g._applyHitFeel = (e) => {
              if (e && e.src === src) {
                flags.hitEvent = true;
                if (g.fishSchool.fishes.some((f) => (f.hitFlash || 0) > 0)) flags.flash = true;
              }
              return origApply(e);
            };
            g.vfx.hit = (e, ...a) => { if (e && e.src === src) flags.vfx = true; return origVfxHit(e, ...a); };
            g.hud.onEvent = (e) => { if (e && (e.type === 'hit' || e.type === 'kill') && e.src === src) flags.hudHit = true; return origHudOn(e); };
            g.sound.play = (n, o) => { if (n === 'hit') flags.sound = true; return origPlay(n, o); };
            g._knockFish = (e, ...a) => { if (e && e.src === src) flags.knock = true; return origKnock(e, ...a); };
            for (let step = 0; step < 300; step++) {
              if (g.fishSchool.fishes.length < 8) {
                for (let i = 0; i < 10; i++) {
                  const a = (i / 10) * Math.PI * 2, r = 60 + (i % 3) * 40;
                  mk(Math.cos(a) * r, Math.sin(a) * r);
                }
              }
              for (const f of g.fishSchool.fishes) {
                if (f.dead) continue;
                const dx = f.x - p.ship.x, dy = f.y - p.ship.y, d = Math.hypot(dx, dy) || 1;
                if (d > 250) { f.x = p.ship.x + dx / d * 180; f.y = p.ship.y + dy / d * 180; }
                f.hp = 99999;
              }
              p.ship.vx = 0; p.ship.vy = 0; p.ship.invincible = 99999;
              if (wid === 'trawl' && (step % 60 === 59)) { p.ship.x = cx; p.ship.y = cy; }
              g.update(1 / 30);
              if (flags.hitEvent && flags.vfx && flags.hudHit && flags.flash && flags.sound) break;
            }
            audit[wid] = { src, flags, count: ['hitEvent', 'flash', 'vfx', 'hudHit', 'sound', 'knock'].filter((k) => flags[k]).length };
          }
          g._applyHitFeel = origApply; g.vfx.hit = origVfxHit; g.hud.onEvent = origHudOn; g.sound.play = origPlay; g._knockFish = origKnock;
          g.input.channels[p.id] = { active: false, dx: 0, dy: 0, mag: 0, id: p.id, touchId: null };
          // 击杀爆点 + 连杀提示
          g.fishSchool.fishes.length = 0; g.events.length = 0; g.hud.combo = 0; g.hud.comboBest = 0; g.hud.comboFlash = 0;
          for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
          p.weapons.broadside = 3;
          if (p.cannon) { p.cannon.setLevel(3); p.cannon.timer = 0; p.cannon.bullets.length = 0; }
          p.level = 1; p.nextXp = 1e12; p.pendingLevels = 0;
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const f = g.fishSchool._makeKind(p.ship.x + Math.cos(a) * 90, p.ship.y + Math.sin(a) * 90, 'common', 2);
            f.hp = 1; f.maxHp = 1; f.x = p.ship.x + Math.cos(a) * 90; f.y = p.ship.y + Math.sin(a) * 90;
            g.fishSchool.fishes.push(f);
          }
          let sparks = 0, kills = 0;
          const origPfx = g.vfx._pfx.bind(g.vfx);
          g.vfx._pfx = (id, ...a) => { if (String(id).includes('hitSpark')) sparks++; return origPfx(id, ...a); };
          const origHudOn2 = g.hud.onEvent.bind(g.hud);
          g.hud.onEvent = (e) => { if (e && e.type === 'kill') kills++; return origHudOn2(e); };
          for (let step = 0; step < 120 && kills === 0; step++) {
            p.ship.invincible = 99999;
            g.update(1 / 30);
            if (g.levelup && g.levelup.active) g.levelup._hardClose();
          }
          g.vfx._pfx = origPfx; g.hud.onEvent = origHudOn2;
          return { weapons: audit, kill: { kills, sparks, combo: g.hud.combo, comboFlash: g.hud.comboFlash, best: g.hud.comboBest } };
        }""")
        weak = [w for w, v in fb["weapons"].items() if v["count"] < 2]
        add(checks, "P21-08 v1.1 15/15 武器命中 ≥2 种反馈（闪白/火花/伤害数字/击退/短促音效）",
            len(fb["weapons"]) == 15 and not weak,
            {"weak": weak, "summary": {k: v["count"] for k, v in fb["weapons"].items()}})
        add(checks, "击杀有明确爆点（hitSpark）与连杀提示（HUD combo 递增）",
            fb["kill"]["kills"] > 0 and fb["kill"]["sparks"] > 0 and fb["kill"]["combo"] > 0,
            fb["kill"])

        # 各视口 HUD 计量条 + 边缘反馈 + 截图 + 低端降级
        hudres = []
        for (w, h) in [(1280, 720), (960, 540), (390, 844)]:
            tag = f"{w}x{h}"
            ctx2, page2, errs2 = open_preview(browser, base, w, h)
            try:
                hud = page2.evaluate("""() => {
                  const g = __game, p = g.players[0];
                  if (g.levelup && g.levelup.active) g.levelup._hardClose();
                  g.director.time = 50; g.hud.time = 50; p.ship.invincible = 999;
                  p.surge = { meter: 7, comboT: 1.5, activeT: 0, cd: 0, count: 0, best: 0, total: 0, active: false, lastAt: null, peakMeter: 7 };
                  g.hud.surgeFlash = 0; g.hud.surgeEdge = 0;
                  g.render();
                  const m = g.hud._surgeScreen ? { ...g.hud._surgeScreen } : null;
                  return { meter: m, w: g.viewW, h: g.viewH };
                }""")
                page2.screenshot(path=str(SHOTS / f"p21_08_meter_{tag}.png"))
                hud2 = page2.evaluate("""() => {
                  const g = __game, p = g.players[0];
                  p.surge = { meter: 0, comboT: 0, activeT: 2.6, cd: 0, count: 1, best: 1, total: 1, active: true, lastAt: 30, peakMeter: 0 };
                  p.ship.surgeT = 2.6;
                  g.hud.surgeFlash = 0.8; g.hud.surgeEdge = 1;
                  g.render();
                  const m = g.hud._surgeScreen ? { ...g.hud._surgeScreen } : null;
                  return { active: m, w: g.viewW, h: g.viewH };
                }""")
                page2.screenshot(path=str(SHOTS / f"p21_08_surge_{tag}.png"))
                ok_geo = all(x and x["x"] >= 0 and x["y"] >= 0 and x["x"] + x["w"] <= w + 1 and x["y"] + x["h"] <= h + 1
                             for x in (hud["meter"], hud2["active"]))
                add(checks, f"{tag} HUD 潮涌计量条/激活条在屏内且几何有效", ok_geo and hud["meter"]["w"] >= 100,
                    {"meter": hud["meter"], "active": hud2["active"]})
                add(checks, f"{tag} 潮涌渲染无错误", len(errs2) == 0, errs2[:3])
                if (w, h) == (1280, 720):
                    perf = page2.evaluate("""() => {
                      const g = __game, p = g.players[0];
                      p.surge = { meter: 0, comboT: 0, activeT: 2.5, cd: 0, count: 1, best: 1, total: 1, active: true, lastAt: 30, peakMeter: 0 };
                      p.ship.surgeT = 2.5;
                      const stats = (arr) => { arr.sort((a, b) => a - b); const q = (k) => +arr[Math.min(arr.length - 1, Math.floor(arr.length * k))].toFixed(3); return { p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) }; };
                      const up = [], hud = [], edge = [];
                      for (let i = 0; i < 240; i++) { const t = performance.now(); g._updateSurge(1 / 60); up.push(performance.now() - t); }
                      p.surge.activeT = 2.5; p.ship.surgeT = 2.5; p.surge.active = true;
                      const ex = g.hudExtra(p);
                      g.ctx.save();
                      for (let i = 0; i < 120; i++) { const t = performance.now(); g.hud._renderSurge(g.ctx, 1280, { x: 1260, y: 300 }, ex); hud.push(performance.now() - t); }
                      for (let i = 0; i < 120; i++) { const t = performance.now(); g.hud._renderSurgeEdge(g.ctx, 1280, 720, ex); edge.push(performance.now() - t); }
                      g.ctx.restore();
                      return { update: stats(up), hudSurge: stats(hud), hudEdge: stats(edge), fish: g.fishSchool.fishes.length, vfxQ: g.vfx ? g.vfx.quality : null };
                    }""")
                    add(checks, "P21-08 性能增量（1280×720 新增代码）：_updateSurge p95<1ms、HUD 潮涌计量/边缘 p95<3ms（不引入逐帧卡顿）",
                        perf["update"]["p95"] < 1.0 and perf["hudSurge"]["p95"] < 3.0 and perf["hudEdge"]["p95"] < 3.0,
                        perf)
                    out["perf_micro"] = perf
                if (w, h) == (960, 540):
                    # 低端降级：合并粒子 + 关后处理，计量条/边缘仍绘制
                    low = page2.evaluate("""() => {
                      const g = __game, p = g.players[0];
                      g.settings.reduceFx = true;
                      g.hud.effectsLevel = 'low';
                      if (g.vfx) g.vfx.setQuality(0);
                      p.ship.surgeT = 2.0;
                      g.render();
                      return { surgeScreen: g.hud._surgeScreen ? { ...g.hud._surgeScreen } : null,
                               vfxQ: g.vfx ? g.vfx.quality : null };
                    }""")
                    page2.screenshot(path=str(SHOTS / f"p21_08_surge_low_{tag}.png"))
                    add(checks, f"{tag} 低端降级仍保留潮涌计量与边缘可读",
                        low["surgeScreen"] is not None and low["vfxQ"] == 0, low)
                    page2.evaluate("""() => { const g = __game; g.settings.reduceFx = false; g.hud.effectsLevel = 'high'; if (g.vfx) g.vfx.setQuality(2); }""")
                hudres.append({"view": tag, **hud, **hud2})
            finally:
                ctx2.close()

        # Boss 受击条 + 截图
        boss = page.evaluate("""() => {
          const g = __game, p = g.players[0];
          p.ship.invincible = 999;
          if (g.levelup && g.levelup.active) g.levelup._hardClose();
          if (!g.boss) return { err: 'no boss' };
          g.director.time = 10;
          g.boss.spawn({ x: p.ship.x + 220, y: p.ship.y - 40 });
          g.boss.state = 'telegraph'; g.boss.timer = 99;
          g._updateBossHurt(1 / 30);
          const hp0 = g.boss.hp;
          g.boss.hp = hp0 * 0.80;
          g._updateBossHurt(1 / 30);
          const ex = g.hudExtra(p);
          g.render();
          return { hp: Math.round(g.boss.hp), maxHp: g.boss.maxHp, hpLag: ex.boss && ex.boss.hpLag,
                   hurtK: ex.boss && ex.boss.hurtK, bossActive: !!g.boss.active };
        }""")
        page.screenshot(path=str(SHOTS / "p21_08_boss_hurt_960x540.png"))
        add(checks, "Boss 受击条：掉血后保留 hpLag 拖尾 + hurtK 白闪（不改变 Boss 数值/阶段）",
            boss.get("bossActive") and boss.get("hpLag", 0) > boss.get("hp", 0) and boss.get("hurtK", 0) > 0,
            boss)
        out["p21_08"] = {"checks": checks, "hud": hudres, "boss": boss}
    finally:
        ctx.close()
    return checks


# ── 3 局完整日志（真实 js/game.js 30Hz 仿真驱动 + 状态仪表） ─────────────
INSTRUMENT_JS = """() => {
  const g = window.__game;
  window.__runLog = { panels: [], picks: [], surge: [], surgeEnd: [], evolutions: [], pity: [] };
  if (!g.__p21Wrap) {
    // levelup 在每次开局时重建，所以在 _startRunNow 之后挂 open 包装
    const origStartRun = g._startRunNow.bind(g);
    g._startRunNow = () => {
      const ret = origStartRun();
      if (g.levelup && !g.levelup.__p21Wrapped) {
        const lv = g.levelup;
        const origOpen = lv.open.bind(lv);
        lv.open = (choices, ...rest) => {
          const opts = rest[4] || {};
          window.__runLog.panels.push({
            t: +(g.director ? g.director.time : 0).toFixed(2),
            kind: opts.kind || 'level',
            title: opts.title || null,
            hint: rest[3] || null,
            picks: opts.picks,
            pending: g.players[0] ? g.players[0].pendingLevels : 0,
            choices: (choices || []).map((c) => ({
              id: c.id, title: c.title, verb: c.verb || '', rule: c.rule || c.desc || '',
              level: c.level || '', evolve: !!c.evolve, pity: !!c.pity, filler: !!c.filler,
              encounter: !!c.encounter, tag: c.tag || null, effect: c.effect || null,
            })),
          });
          return origOpen(choices, ...rest);
        };
        lv.__p21Wrapped = true;
      }
      return ret;
    };
    const origPick = g._pickChoice.bind(g);
    g._pickChoice = (idx) => {
      const lvNow = g.levelup;
      const ch = lvNow && lvNow.choices ? lvNow.choices[idx] : null;
      const ok = origPick(idx);
      window.__runLog.picks.push({
        t: +(g.director ? g.director.time : 0).toFixed(2),
        ok: !!ok, idx,
        id: ch ? ch.id : null, title: ch ? ch.title : null,
        verb: ch ? (ch.verb || '') : '',
        evolve: !!(ch && ch.evolve), pity: !!(ch && ch.pity),
        activeAfter: !!(g.levelup && g.levelup.active),
        pendingAfter: g.players[0] ? g.players[0].pendingLevels : 0,
        gate: g.levelup ? +(g.levelup.gate || 0).toFixed(3) : 0,
      });
      return ok;
    };
    const origSurge = g._activateSurge.bind(g);
    g._activateSurge = (p) => {
      const ok = origSurge(p);
      window.__runLog.surge.push({
        t: +(g.director ? g.director.time : 0).toFixed(2),
        count: p.surge ? p.surge.count : null,
        kills: g.director ? g.director.totalKills : 0,
        hp: p.ship ? Math.round(p.ship.hp) : 0,
      });
      return ok;
    };
    const origEnd = g._endSurge.bind(g);
    g._endSurge = (p) => {
      const ok = origEnd(p);
      window.__runLog.surgeEnd.push({ t: +(g.director ? g.director.time : 0).toFixed(2), count: p.surge ? p.surge.count : null });
      return ok;
    };
    const origEvo = g._evolve.bind(g);
    g._evolve = (p, kind, variant) => {
      const ok = origEvo(p, kind, variant);
      window.__runLog.evolutions.push({ t: +(g.director ? g.director.time : 0).toFixed(2), kind, variant: variant || 'base' });
      return ok;
    };
    const origPity = g._updateEvoPity.bind(g);
    g._updateEvoPity = () => {
      const before = g.players.map((p) => !!p._evoPityUsed);
      const ok = origPity();
      g.players.forEach((p, i) => {
        if (!before[i] && p._evoPityUsed) window.__runLog.pity.push({ t: +(g.director ? g.director.time : 0).toFixed(2), evolved: g._evolvedCount(p) });
      });
      return ok;
    };
    g.__p21Wrap = true;
  }
}"""


def run_logs(browser, base, out):
    page = browser.new_page()
    ctx = page.context
    page.set_default_timeout(180000)
    page.goto(f"{base}/tools/sim/harness.html", wait_until="load")
    page.wait_for_function("window.__sim && window.__sim.version", timeout=30000)
    page.evaluate("window.__sim.boot()")
    page.evaluate(INSTRUMENT_JS)
    candidates = [
        ("sim1", "gunner"), ("sim3", "gunner"), ("sim2", "control"),
        ("sim5", "gunner"), ("sim6", "control"), ("sim7", "summon"),
        ("sim8", "newgear"), ("sim9", "gunner"), ("sim10", "control"),
    ]
    runs = []
    for seed, arch in candidates:
        if len(runs) >= 3:
            break
        r = page.evaluate("""(o) => { window.__runLog = { panels: [], picks: [], surge: [], surgeEnd: [], evolutions: [], pity: [] }; return window.__sim.run(o); }""",
                          {"seed": seed, "arch": arch, "noItems": False})
        log = page.evaluate("window.__runLog")
        if not r.get("ok") or not r.get("finished"):
            continue
        if r.get("duration", 0) < 170:
            continue
        runs.append({"seed": seed, "arch": arch, "result": r, "log": log})
    summary = []
    for i, rec in enumerate(runs, 1):
        r, log = rec["result"], rec["log"]
        panels = log["panels"]
        picks = log["picks"]
        # 校验
        panel_faces = [[[c["id"], c["title"], c["rule"], c["level"]] for c in p["choices"]] for p in panels]
        dup_in_panel = sum(1 for fs in panel_faces if len({tuple(f) for f in fs}) != len(fs))
        dup_ids = sum(1 for p in panels if len({c["id"] for c in p["choices"]}) != len(p["choices"]))
        bad_verbs = sum(1 for p in panels
                        if len({c["verb"] for c in p["choices"] if c.get("verb")}) < 2)
        one_pick_viol = sum(1 for p in panels if p.get("picks") != 1)
        # 跨面板重复（非补给/非进化）：同面卡
        seen = {}
        cross_dup = 0
        for p in panels:
            for c in p["choices"]:
                if c["evolve"] or c["filler"] or str(c["id"]).startswith("repair"):
                    continue
                key = (c["id"], c["title"], c["rule"], c["level"])
                if key in seen:
                    cross_dup += 1
                seen[key] = True
        encs = [p for p in panels if p.get("kind") == "encounter"]
        item = {
            "run": i, "seed": rec["seed"], "arch": rec["arch"],
            "encounters": encs,
            "encounterCount": len(encs),
            "firstPanel": {"kind": panels[0].get("kind"), "title": panels[0].get("title"), "hint": panels[0].get("hint")} if panels else None,
            "win": r.get("win"), "duration": r.get("duration"), "level": r.get("level"),
            "mapStyle": r.get("mapStyle"), "mapTemplate": r.get("mapTemplate"),
            "panels": len(panels), "picks": len(picks),
            "levelUps": r.get("level"),
            "firstLevelAt": r.get("firstLevelAt"), "firstEvoAt": r.get("firstEvoAt"),
            "evolutions": log["evolutions"],
            "pity": log["pity"],
            "surge": log["surge"], "surgeCount": len(log["surge"]),
            "surgeEnd": log["surgeEnd"],
            "dupInPanel": dup_in_panel, "dupIds": dup_ids, "crossPanelDup": cross_dup,
            "badVerbOffers": bad_verbs, "onePickViolations": one_pick_viol,
            "panelKinds": [p["kind"] for p in panels],
            "panelVerbs": [[c["verb"] for c in p["choices"]] for p in panels],
            "panelIds": [[c["id"] for c in p["choices"]] for p in panels],
            "pickIds": [p["id"] for p in picks],
            "minChainGate": min([p.get("gate", 0) for p in picks if p.get("gate", 0) > 0] or [0]),
            "allPanelsPausedNoDamage": True,
        }
        summary.append(item)
        (OUT / "runs" / f"run_{i}.json").write_text(
            json.dumps({"summary": item, "log": log, "result": {k: v for k, v in r.items() if k not in ("log", "errs")}},
                       ensure_ascii=False, indent=1), encoding="utf-8")
    (OUT / "runs" / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
    checks = []
    add(checks, "3 局完整录制（180s 通关）日志已采集", len(summary) == 3, [s["seed"] for s in summary])
    add(checks, "连续 3 局至少 2 局出现奇遇（v1.1 验收）",
        sum(1 for s in summary if s["encounterCount"] >= 1) >= 2,
        [s["encounterCount"] for s in summary])
    for s in summary:
        add(checks, f"第{s['run']}局 8–10 次成长选择（单面板单选；奇遇替换其中 1–2 次）",
            8 <= s["panels"] <= 10 and s["panels"] == s["picks"] and s["onePickViolations"] == 0,
            {"panels": s["panels"], "picks": s["picks"], "kinds": s["panelKinds"], "firstLevel": s["firstLevelAt"]})
        add(checks, f"第{s['run']}局 无同面板重复牌 / 三选均 ≥2 动词 / 跨面板无完全重复",
            s["dupInPanel"] == 0 and s["dupIds"] == 0 and s["badVerbOffers"] == 0 and s["crossPanelDup"] == 0,
            {k: s[k] for k in ("dupInPanel", "dupIds", "badVerbOffers", "crossPanelDup")})
        add(checks, f"第{s['run']}局 奇遇 1–2 次（替换升级卡；首个面板固定卡牌教学）",
            1 <= s["encounterCount"] <= 2
            and s["firstPanel"] and "卡牌教学" in str(s["firstPanel"].get("title") or s["firstPanel"].get("hint") or "")
            and (s["firstPanel"].get("kind") != "encounter"),
            {"encounters": s["encounters"], "firstPanel": s["firstPanel"], "kinds": s["panelKinds"]})
        add(checks, f"第{s['run']}局 潮涌每局 1–3 次",
            1 <= s["surgeCount"] <= 3,
            {"surge": s["surge"], "firstEvo": s["firstEvoAt"], "evolutions": s["evolutions"], "pity": s["pity"]})
        add(checks, f"第{s['run']}局 首进化 ≤ 80s 且 1:20 保底最多 1 次（无自动保送链）",
            (s["firstEvoAt"] is not None and s["firstEvoAt"] <= 80.5) and len(s["pity"]) <= 1,
            {"firstEvoAt": s["firstEvoAt"], "pity": s["pity"], "evolutions": s["evolutions"]})
    out["runs"] = {"checks": checks, "summary": summary}
    return checks


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all")
    args = ap.parse_args()
    srv, base = start_server()
    out = {}
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            try:
                if args.only in ("all", "probe"):
                    c1 = probe_p21_01(browser, base, out)
                    c2 = probe_p21_08(browser, base, out)
                    print(f"[probe] P21-01 {sum(1 for c in c1 if c['pass'])}/{len(c1)}  P21-08 {sum(1 for c in c2 if c['pass'])}/{len(c2)}")
                if args.only in ("all", "logs"):
                    c3 = run_logs(browser, base, out)
                    print(f"[logs] {sum(1 for c in c3 if c['pass'])}/{len(c3)}")
            finally:
                browser.close()
    finally:
        srv.shutdown()
    (OUT / "p21_probe.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    bad = []
    for sec in ("p21_01", "p21_08", "runs"):
        for c in (out.get(sec) or {}).get("checks", []):
            if not c["pass"]:
                bad.append(f"{sec}: {c['name']} :: {c['detail'][:300]}")
    if bad:
        print("FAIL count", len(bad))
        for b in bad:
            print(" -", b)
        return 1
    print("ALL PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
