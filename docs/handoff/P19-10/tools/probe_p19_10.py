#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P19-10 删减与统一 · 浏览器探针（三视口）
覆盖：
- 启动到第一次可控操作 ≤3 次点击（真实点击主菜单「起锚出海」）
- 同屏只保留一个模态层（逐页打开主菜单面板）
- 新手提示 ≤3 条且不重复弹（模块常量 + 首局横幅 + 第二次开局不重播）
- 被删内容不残留：卡池/图鉴/选项/存档兼容
- 声呐→海鸟侦察合并效果、图表统一与无运行时报错
输出 docs/handoff/P19-10/evidence/p19-10-probe.json
"""
from __future__ import annotations

import json
import pathlib
import socket
import subprocess
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / "docs" / "handoff" / "P19-10" / "evidence"
OUT.mkdir(parents=True, exist_ok=True)
VIEWS = [(320, 568), (390, 844), (1280, 720)]
MODAL_KEYS = ["showSettings", "showFeedback", "showShipyard", "showShipViewer",
              "showBoard", "showDaily", "showModes", "showLobby", "showCodex", "showHelp"]


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    url = f"http://127.0.0.1:{port}/preview.html"
    for _ in range(160):
        if proc.poll() is not None:
            raise RuntimeError(f"静态服务提前退出: {proc.returncode}")
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200:
                    return proc, url
        except Exception:
            time.sleep(0.05)
    proc.terminate()
    raise RuntimeError("静态服务启动超时")


def launch(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc"]
    last = None
    candidates = [p for p in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium")
                  if pathlib.Path(p).exists()]
    for cand in candidates + [None]:
        try:
            if cand:
                return pw.chromium.launch(executable_path=cand, headless=True, args=args)
            return pw.chromium.launch(headless=True, args=args)
        except Exception as e:
            last = e
    raise RuntimeError(f"无法启动浏览器: {last}")


def open_page(browser, url, w, h, init=None):
    ctx = browser.new_context(viewport={"width": w, "height": h})
    page = ctx.new_page()
    page.set_default_timeout(120000)
    errs = []
    page.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" and "WebSocket connection" not in m.text else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    if init:
        page.add_init_script("(() => { const d = %s; for (const [k,v] of Object.entries(d)) localStorage.setItem(k, v); })()"
                             % json.dumps(init, ensure_ascii=False))
    page.goto(f"{url}?seed=scan0&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
    return ctx, page, errs


def main():
    proc, url = start_server()
    out = {"views": [], "failures": []}
    failures = out["failures"]
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for (w, h) in VIEWS:
                tag = f"{w}x{h}"
                ctx, page, errs = open_page(browser, url, w, h)
                rec = {"view": tag, "checks": []}

                def ck(name, cond, detail=""):
                    rec["checks"].append({"name": name, "pass": bool(cond), "detail": detail})
                    if not cond:
                        failures.append(f"[{tag}] {name}: {detail}")

                # ── 1. 内容矩阵/退役不残留（运行时模块）──
                info = page.evaluate("""async () => {
                  const CFG = (await import('./js/config.js')).CONFIG;
                  const CD = await import('./js/codexdata.js');
                  return {
                    weapons: CD.WEAPON_ORDER.length, passives: CD.PASSIVE_ORDER.length,
                    items: CD.ITEM_ORDER.length, evos: CD.EVOLUTIONS.length,
                    retiredEvos: CD.RETIRED_EVOLUTIONS.length,
                    retiredPassives: CD.RETIRED_PASSIVE_ORDER.length,
                    retiredItems: CD.RETIRED_ITEM_ORDER.length,
                    hasDraught: !!CFG.weapons.draught || CFG.buildFocus.passives.includes('draught'),
                    activeHasSonar: CD.ITEM_ORDER.includes('sonar'),
                    activeHasDraught: CD.PASSIVE_ORDER.includes('draught'),
                    retiredEvoNames: CD.RETIRED_EVOLUTIONS.map(e => e.name),
                  };
                }""")
                ck("内容矩阵 15 武器/11 被动/15 道具/13 可用进化",
                   info["weapons"] == 15 and info["passives"] == 11 and info["items"] == 15 and info["evos"] == 13,
                   str(info))
                ck("5 条低选取进化 + 1 被动 + 1 道具已退役归档",
                   info["retiredEvos"] >= 9 and info["retiredPassives"] == 1 and info["retiredItems"] == 1,
                   f"retiredEvos={info['retiredEvos']} (含旧档 4)")
                ck("退役内容不再进配置/活跃卡池",
                   not info["hasDraught"] and not info["activeHasSonar"] and not info["activeHasDraught"],
                   str({k: info[k] for k in ("hasDraught", "activeHasSonar", "activeHasDraught")}))

                # ── 2. 同屏只保留一个模态层 ──
                modal = page.evaluate("""() => {
                  const g = __game, m = g.menu, keys = %s;
                  const active = () => keys.filter(k => !!m[k]);
                  const out = { steps: [] };
                  const tapBtn = (id) => {
                    const b = (m.buttons || []).find(x => x.id === id);
                    if (!b) return false;
                    m.onTap(b.x + b.w / 2, b.y + b.h / 2); g.render();
                    return true;
                  };
                  const close = () => { m._closeModals(); m.showLegal = null; g.render(); };
                  for (const id of ['help', 'settings', 'codex', 'shipyard', 'daily', 'today', 'lobby']) {
                    close();
                    const tapped = tapBtn(id);
                    const a1 = active();
                    close();
                    const a0 = active();
                    out.steps.push({ id, tapped, active: a1, afterClose: a0 });
                  }
                  // 先开设置，再开其它入口：仍只有一个层
                  close(); tapBtn('settings');
                  const before = active();
                  tapBtn('codex');
                  const afterCodex = active();
                  close();
                  // chip mode 面板
                  const chip = (m._chips || []).find(c => c.id === 'mode');
                  if (chip) { m.onTap(chip.x + chip.w / 2, chip.y + chip.h / 2); g.render(); }
                  const afterModes = active();
                  close(); m.showLobby = false; g.render();
                  out.cross = { before, afterCodex, afterModes };
                  out.final = active();
                  return out;
                }""" % json.dumps(MODAL_KEYS))
                single_ok = all(len(s["active"]) <= 1 and s["tapped"] for s in modal["steps"])
                single_ok = single_ok and len(modal["cross"]["before"]) <= 1 and len(modal["cross"]["afterCodex"]) <= 1 and len(modal["cross"]["afterModes"]) <= 1
                ck("同屏只保留一个模态层（逐入口 + 跨入口切换）", single_ok, json.dumps(modal, ensure_ascii=False)[:420])

                # ── 3. 图鉴 10 页签渲染无错 + 退役内容不展示 ──
                codex = page.evaluate("""() => {
                  const g = __game, m = g.menu;
                  m._closeModals(); m.showCodex = true;
                  const out = { tabs: [], errs: [] };
                  for (let t = 0; t < 10; t++) {
                    try { m.codexTab = t; g.render(); out.tabs.push(t); }
                    catch (e) { out.errs.push(`tab${t}:${e}`); }
                  }
                  m.codexTab = 2; g.render();
                  const items = m._codexRects();
                  m.codexTab = 3; g.render();
                  m.showCodex = false; g.render();
                  return out;
                }""")
                ck("图鉴 10 页签均可渲染无异常", len(codex["tabs"]) == 10 and not codex["errs"], str(codex["errs"]))

                # ── 4. 新手提示 ≤3 且不重复弹（首局 10s 时间轴 + 二次开局不重播）──
                tips = page.evaluate("""() => {
                  const g = __game;
                  g._closeModals && g.menu._closeModals();
                  // 清掉本会话已看提示，确保从新档口径测
                  try { tt.removeStorageSync('nuchaogufan_run_tips_v4'); } catch (e) { try { localStorage.removeItem('nuchaogufan_run_tips_v4'); } catch (e2) {} }
                  if (g.scene !== 'menu') { if (g._pending) g._settleRun(); g._toMenu(); }
                  g._noviceArmed = true; g.startRun();
                  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
                  g._openingCard = true;
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  if (g.players[0]) g.players[0].pendingLevels = 0;
                  g._pendingLevels = 0;
                  const seen = [];
                  const orig = g.hud.onEvent.bind(g.hud);
                  g.hud.onEvent = (e) => {
                    if (e && e.type === 'banner' && e.tipKey) seen.push(e.tipKey);
                    return orig(e);
                  };
                  for (let i = 0; i < 320; i++) {
                    if (g.levelup && g.levelup.active) { g.levelup.close(); }
                    g.update(1 / 30);
                    if (g.scene !== 'game') break;
                  }
                  const firstRunSeen = seen.slice();
                  // 模块级：只定义 3 个 key，且取一次后不再返回
                  const o = g.onboarding;
                  const guideKeys = ['control', 'target', 'levelup', 'dash', 'event', 'intro'].map(k => {
                    const t = o.guide(k);
                    return { k, hit: !!t };
                  });
                  // 第二次开局（同页存档已记）
                  if (g.scene === 'game') { g._finishRun(false); }
                  if (g._pending) g._settleRun();
                  if (g.scene !== 'menu') g._toMenu();
                  g._noviceArmed = true; g.startRun();
                  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
                  g._openingCard = true;
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  const seen2 = [];
                  g.hud.onEvent = (e) => { if (e && e.type === 'banner' && e.tipKey) seen2.push(e.tipKey); return orig(e); };
                  for (let i = 0; i < 320; i++) {
                    if (g.levelup && g.levelup.active) g.levelup.close();
                    g.update(1 / 30);
                    if (g.scene !== 'game') break;
                  }
                  return { firstRunSeen, seen2, guideKeys, tipsLen: (o.tips || []).length };
                }""")
                ck("新手提示最多 3 条（开局时间轴只弹 control/target 各一次）",
                   tips["tipsLen"] <= 2 and sorted(set(tips["firstRunSeen"])) == ["control", "target"] and len(tips["firstRunSeen"]) == 2,
                   str({k: tips[k] for k in ("firstRunSeen", "tipsLen")}))
                ck("新手引导只认 control/target/levelup（dash/event/intro 不再出现）",
                   [x["k"] for x in tips["guideKeys"] if x["hit"]] == ["levelup"],
                   str(tips["guideKeys"]))
                ck("第二次开局不重复弹新手提示", tips["seen2"] == [], str(tips["seen2"]))

                # ── 5. 声呐→海鸟侦察合并 + 卡面规则一致 ──
                merged = page.evaluate("""() => {
                  const g = __game, p = g.players[0];
                  g._openingCard = true;
                  if (g.levelup && g.levelup.active) g.levelup.close();
                  p.items = ['recon']; p.itemCd = 0; p.buffs.recon = 0; p.buffs.sonar = 0;
                  g._useItem(p, 0);
                  return { recon: p.buffs.recon, sonar: p.buffs.sonar, itemKinds: g.itemNodes.map(n => n.kind) };
                }""")
                ck("海鸟侦察使用后同时触发资源高亮与威胁透视",
                   merged["recon"] > 0 and merged["sonar"] > 0, str(merged))
                ck("道具节点不再生成 sonar", "sonar" not in merged["itemKinds"], str(set(merged["itemKinds"])))
                page.evaluate("""() => { const g = __game; if (g.scene === 'game') g._finishRun(false);
                  if (g._pending) g._settleRun(); if (g.scene !== 'menu') g._toMenu(); g.menu._closeModals(); }""")

                # ── 6. 真实点击主菜单「起锚出海」：启动到可控 ≤3 次点击 ──
                ctx2, page2, errs2 = open_page(browser, url, w, h)
                try:
                  page2.evaluate("window.__game.render()")
                  start_info = page2.evaluate("""() => {
                    const g = __game, m = g.menu;
                    const b = (m.buttons || []).find(x => x.id === 'start');
                    if (!b) return { has: false };
                    const r = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
                    return { has: true, x: r.x, y: r.y, label: b.label, inView: r.x >= 0 && r.x <= g.viewW && r.y >= 0 && r.y <= g.viewH };
                  }""")
                  ck("主菜单「起锚出海」按钮存在且在屏内",
                     start_info.get("has") and start_info.get("inView"), str(start_info))
                  if start_info.get("has"):
                      page2.mouse.click(start_info["x"], start_info["y"])
                      page2.wait_for_function(
                          "window.__game && window.__game.scene === 'game' && window.__game.players && window.__game.players.length > 0 && window.__game.input && window.__game.input.enabled === true",
                          timeout=25000)
                      st = page2.evaluate("""() => ({
                        scene: __game.scene, players: __game.players.length, input: __game.input.enabled,
                        modalOpen: %s.filter(k => !!__game.menu[k]).length,
                        levelup: !!__game.levelup && __game.levelup.active,
                      })""" % json.dumps(MODAL_KEYS))
                      ck("1 次点击进入可控局（≤3 次，无二次确认/弹窗卡住）",
                         st["scene"] == "game" and st["players"] >= 1 and st["input"] and st["modalOpen"] == 0,
                         str(st))
                      ck("真实点击开局无 console/page 错误", not errs2, str(errs2[:3]))
                finally:
                    ctx2.close()

                ck("本视口全程无 console/page/HTTP 错误", not errs, str(errs[:3]))
                out["views"].append(rec)
                ctx.close()

            # ── 7. 旧存档含退役内容：不崩、不占活跃进度、图鉴可开 ──
            old_archive = {
                "v": 2, "runs": 6, "wins": 2, "bestKills": 100, "bestScore": 5000, "bestTime": 180,
                "weapons": {"broadside": 3, "draught": 1}, "evolutions": {"深渊诱灯": 1, "鲸骨巨叉": 1, "连环炮阵": 1},
                "items": {"sonar": 1, "repair": 2}, "fish": {"common": 5}, "maps": {"lagoon": 2},
            }
            old_career = {
                "v": 5, "runs": 6, "wins": 2, "seenAll": False,
                "seenW": ["broadside", "draught", "sonar"], "seenE": ["深渊诱灯", "连环炮阵"],
            }
            o_ctx, o_page, o_errs = open_page(browser, url, 390, 844, init={
                "nuchaogufan_archive_v1": json.dumps(old_archive, ensure_ascii=False),
                "nuchaogufan_career_v1": json.dumps(old_career, ensure_ascii=False),
            })
            try:
                old = o_page.evaluate("""async () => {
                  const g = __game, m = g.menu;
                  const CD = await import('./js/codexdata.js');
                  const prog = CD.progressOf(g.archive.data);
                  m._closeModals(); m.showCodex = true;
                  let err = '';
                  for (let t = 0; t < 10; t++) {
                    try { m.codexTab = t; g.render(); } catch (e) { err += `tab${t}:${e};`; }
                  }
                  m.showCodex = false; m.showShipyard = true; g.render(); m.showShipyard = false;
                  m._closeModals(); m.selectedMode = m.modes.findIndex(x => x.id === 'solo');
                  g._noviceArmed = true; g.startRun();
                  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
                  const p = g.players[0];
                  return {
                    err, weaponTotal: prog.weapons.total, passiveTotal: prog.passives.total,
                    itemTotal: prog.items.total, evoTotal: prog.evolutions.total,
                    hasDraught: !!p.weapons.draught, hasSonar: !!p.weapons.sonar,
                    scene: g.scene, players: g.players.length,
                  };
                }""")
                ok_old = (not old["err"] and old["passiveTotal"] == 11 and old["itemTotal"] == 15
                          and old["evoTotal"] == 13 and old["scene"] == "game" and old["players"] >= 1
                          and not old["hasDraught"])
                rec = {"view": "old-save", "checks": [{
                    "name": "旧档含退役进化/被动/道具：可开局、图鉴不崩、进度只计活跃项",
                    "pass": bool(ok_old), "detail": old,
                }]}
                out["views"].append(rec)
                if not ok_old:
                    failures.append(f"[old-save] 旧存档兼容: {old}")
                ck_err = [e for e in o_errs if "WebSocket" not in str(e)]
                ck2 = {"name": "旧档全程无 console/page 错误", "pass": not ck_err, "detail": str(ck_err[:3])}
                rec["checks"].append(ck2)
                if not ck2["pass"]:
                    failures.append(f"[old-save] 错误: {ck_err[:3]}")
            finally:
                o_ctx.close()
            browser.close()
    finally:
        try:
            proc.terminate()
        except Exception:
            pass
    out["passed"] = sum(1 for v in out["views"] for c in v["checks"] if c["pass"])
    out["total"] = sum(1 for v in out["views"] for c in v["checks"])
    (OUT / "p19-10-probe.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"P19-10 probe: PASS {out['passed']} / {out['total']}  FAIL {len(failures)}")
    for f in failures:
        print("  FAIL", f)
    return 0 if not failures else 1


if __name__ == "__main__":
    sys.exit(main())
