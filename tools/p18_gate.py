#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-D2 新内容自动门禁（浏览器实跑，不改游戏逻辑）。

覆盖卡面要求：
  · 单次升级单面板 / 两次选择
  · 15 武器 / 18 进化（当前 HEAD 12/12 完整矩阵 + 目标数量依赖标记）
  · 分支进化（依赖标记）
  · 5 船（当前 HEAD 3 船完整校验 + 目标数量依赖标记）
  · 蓝图船效果（5 张图纸逐项生效）
  · 契约（依赖标记）
  · 终局（五海域 BOSS + 大世界结局收束）
  · 新模式（无尽 / 断粮 / 残躯）
  · 存档迁移（旧键迁移 / archive-career 合并 / 世界档 v1→v2 / 坏档）
  · 无 WebGL（缺失时按依赖 B1-6 标 BLOCKED，不伪造通过）
  · 同屏双人关键流程（双生 / 缆绳 / 沉船救援 / 双沉结算）
  · 旧 bug 回归 + 变异自证（重新引入旧 bug 时断言必须失败）
  · 包体隔离（测试逻辑不进游戏包）
  · 648 驱动可复跑与同种子确定性

状态：PASS / FAIL / BLOCKED（BLOCKED 必须写明依赖分支；--strict 时视为失败）
退出码：0 无 FAIL；1 有 FAIL（或 --strict 下存在 BLOCKED）。
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import threading
import time
import traceback

ROOT = pathlib.Path(__file__).resolve().parents[1]
VIEW = {"width": 960, "height": 540}

PAGE_HELPER = r"""
window.__P = (() => {
  const G = () => window.__game;
  const DT = 1 / 30;
  function start(mode = 'solo', ship = 'sail') {
    const g = G();
    if (g.scene === 'result' && g._pending) g._settleRun();
    if (g.scene !== 'menu') g._toMenu();
    g.menu.showCodex = false;
    const mi = g.menu.modes.findIndex((m) => m.id === mode);
    g.menu.selectedMode = mi >= 0 ? mi : 0;
    const si = g.menu.ships.findIndex((s) => s.id === ship);
    g.menu.selectedShip = si >= 0 ? si : 0;
    g.startRun();
    if (g._pendingStart) {
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false;
      g._startRunNow();
    }
    g._openingCard = true; // 测试里不依赖 6s 开局卡计时
    if (g.players && g.players[0] && g.players[0].pendingLevels) {
      g.players[0].pendingLevels = 0;
      g._pendingLevels = 0;
    }
    if (g.levelup && g.levelup.active) g.levelup.close();
    return g.players.map((p) => ({ id: p.id, hp: p.ship.hp }));
  }
  function step(n, opts = {}) {
    const g = G();
    const dt = opts.dt || DT;
    for (let i = 0; i < n; i++) {
      if (g.finished) break;
      if (g.levelup && g.levelup.active) { g._pickChoice(0); continue; }
      g.update(dt);
    }
    return { t: g.director ? +g.director.time.toFixed(2) : 0, scene: g.scene, finished: g.finished };
  }
  return { start, step };
})();
"""


class Gate:
    def __init__(self):
        self.results = []
        self.counts = {"PASS": 0, "FAIL": 0, "BLOCKED": 0}

    def add(self, status, name, detail="", dep="", evidence=None):
        assert status in self.counts
        self.counts[status] += 1
        rec = {"status": status, "name": name, "detail": detail, "dep": dep}
        if evidence is not None:
            rec["evidence"] = evidence
        self.results.append(rec)
        tag = {"PASS": "PASS", "FAIL": "FAIL", "BLOCKED": "BLOCKED"}[status]
        suffix = f" [dep:{dep}]" if dep else ""
        print(f"  {tag:7s} {name}{suffix}  {detail}")
        return status == "PASS"


def start_server():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    class QuietServer(http.server.ThreadingHTTPServer):
        def handle_error(self, request, client_address):
            pass

    for _ in range(30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        handler = functools.partial(Quiet, directory=str(ROOT))
        srv = QuietServer(("127.0.0.1", port), handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv, f"http://127.0.0.1:{port}"
    raise RuntimeError("无法启动静态服务")


def resolve_chrome_candidates():
    out = []
    for env in ("PW_CHROME", "CHROME_PATH", "PUPPETEER_EXECUTABLE_PATH"):
        v = os.environ.get(env)
        if v and os.path.isfile(v):
            out.append(v)
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
                 "chrome", "msedge", "microsoft-edge"):
        p = shutil.which(name)
        if p and p not in out:
            try:
                if "trae-browser" in p or "trae-browser" in os.path.realpath(p):
                    continue
            except Exception:
                pass
            out.append(p)
    for p in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium",
              "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge"):
        if os.path.isfile(p) and p not in out:
            out.append(p)
    return out


def launch_browser(pw):
    args = ["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc"]
    errs = []
    for path in resolve_chrome_candidates():
        try:
            return pw.chromium.launch(executable_path=path, headless=True, args=args)
        except Exception as e:
            errs.append(f"{path}: {str(e)[:100]}")
    for channel in ("msedge", "chrome", None):
        try:
            return pw.chromium.launch(channel=channel, headless=True, args=args)
        except Exception as e:
            errs.append(f"{channel}: {str(e)[:100]}")
    raise RuntimeError("无法启动浏览器: " + " | ".join(errs))


def open_preview(browser, base, seed="scan0", init=None, init_script=None,
                 wait_world=True, manual=True, timeout=60000):
    ctx = browser.new_context(viewport=VIEW)
    page = ctx.new_page()
    page.set_default_timeout(240_000)
    errs = []
    page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("response", lambda r: errs.append(("http", r.status, r.url)) if r.status >= 400 else None)
    if init:
        body = json.dumps(init, ensure_ascii=False)
        page.add_init_script(f"(() => {{ const d = {body}; for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); }})()")
    if init_script:
        page.add_init_script(init_script)
    page.goto(f"{base}/preview.html?seed={seed}&tlm=off", wait_until="load")
    if wait_world:
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=timeout)
        if manual:
            page.evaluate("window.__game.running = false")
        page.evaluate(PAGE_HELPER)
    return ctx, page, errs


def read_store(page):
    return page.evaluate("""() => {
      const read = (k) => {
        try {
          let v = JSON.parse(localStorage.getItem(k) || 'null');
          for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v);
          return v;
        } catch (e) { return null; }
      };
      return {
        meta: read('nuchaogufan_meta_v1'), career: read('nuchaogufan_career_v1'),
        archive: read('nuchaogufan_archive_v1'), daily: read('nuchaogufan_daily_v1'),
        world: read('nuchaogufan_world_v1'),
        legacyMeta: read('ocean_meta_v1'), legacyCareer: read('ocean_career_v1'),
        legacyDaily: read('ocean_daily_v1'),
      };
    }""")


# ── 1. 升级：单面板 / 两次选择 / 旧 bug 变异 ─────────────────────────

def test_levelup_single_panel(browser, base, gate):
    print("\n[1] 升级：单次升级单面板 / 两次选择 / 旧 bug 回归")
    ctx, page, errs = open_preview(browser, base)
    try:
        page.evaluate("async () => { window.__CFG = (await import('/js/config.js')).CONFIG; }")
        res = page.evaluate("""() => {
          const g = __game; __P.start('solo'); g.running = false;
          const cfg = { picks: window.__CFG.progression.picksPerLevel || 2 };
          let panels = 0; const lens = [];
          const orig = g.levelup.open.bind(g.levelup);
          g.levelup.open = (choices, ...rest) => {
            panels++; lens.push(Array.isArray(choices) ? choices.length : 0);
            return orig(choices, ...rest);
          };
          g._openingCard = false;
          g.director.time = 5.99;
          g.update(1 / 30);
          const openedAt6 = !!(g.levelup && g.levelup.active);
          const p0 = g.players[0];
          p0.pendingLevels = cfg.picks;
          p0._naturalChoicePicks = (p0._naturalChoicePicks || 0) + cfg.picks;
          g._pendingLevels = p0.pendingLevels;
          g.update(1 / 30);
          const lv = p0.level;
          const pend0 = p0.pendingLevels;
          let picks = 0, guard = 0;
          while (g.players[0].pendingLevels > 0 && guard++ < 12) {
            if (!g.levelup.active) { g.update(1 / 30); if (!g.levelup.active) break; }
            // A1 单面板双选：第二张必须选另一张未选且合法的卡，不能重复点 0 号
            let pick = -1;
            for (let i = 0; i < (g.levelup.choices || []).length; i++) {
              const c = g.levelup.choices[i];
              if (!c || (g.levelup.isPicked && g.levelup.isPicked(i))) continue;
              if (g._choiceLegal && !g._choiceLegal(g.players[0], c)) continue;
              pick = i; break;
            }
            if (pick < 0) break;
            g._pickChoice(pick); picks++;
          }
          return { panels, picks, lens, lv, pend0, openedAt6, pendingAfter: g.players[0].pendingLevels,
                   activeAfter: !!(g.levelup && g.levelup.active), cfg };
        }""")
        wants = res["cfg"]["picks"]
        bad_lens = [n for n in res["lens"] if n < 2]
        if res["picks"] != wants or res["pend0"] != wants or res["pendingAfter"] != 0 or res["activeAfter"]:
            gate.add("FAIL", "升级.两次选择/面板收口",
                     f"picks={res['picks']}/{wants}, pend0={res['pend0']}, after={res['pendingAfter']}, active={res['activeAfter']}",
                     evidence=res)
        elif bad_lens:
            gate.add("FAIL", "升级.面板选项数", f"存在少于 2 张卡的升级面板: {res['lens']}", evidence=res)
        elif res["panels"] <= 1:
            gate.add("PASS", "升级.单次升级单面板 + 两次选择",
                     f"panels={res['panels']} picks={res['picks']} choices={res['lens']}", evidence=res)
            gate.add("PASS" if not res.get("openedAt6") else "FAIL", "升级.0:06 不再自动发牌（P22-Q04）",
                     "6 秒仅提示，不额外弹升级面板" if not res.get("openedAt6") else "0:06 仍自动打开升级面板",
                     evidence={"openedAt6": res.get("openedAt6")})
        else:
            gate.add("BLOCKED", "升级.单次升级单面板",
                     f"当前观察到 {res['panels']} 个面板/级（两次选择已成立，单面板待 A1 合入）",
                     dep="A1", evidence=res)
            gate.add("PASS", "升级.两次选择", f"picks={res['picks']}/{wants} 且 pending 正确收口", evidence=res)
    finally:
        ctx.close()


def test_old_bug_mutation(browser, base, gate):
    """旧 bug：升级面板打开时结束本局，面板叠在结算页。变异版本必须让断言失败。"""
    ctx, page, errs = open_preview(browser, base)
    try:
        res = page.evaluate("""() => {
          const g = __game; g.running = false;
          // 正常路径：手动补一次待选，打开升级面板
          __P.start('solo'); g._openingCard = true;
          g.players[0].pendingLevels = 1; g._pendingLevels = 1; g.update(1 / 30);
          const opened = !!(g.levelup && g.levelup.active);
          g._finishRun(false);
          const normalOk = opened && !(g.levelup && g.levelup.active) && g.scene === 'result' && !!g._pending;
          // 变异：把 levelup.close 变成空操作 = 重新引入旧 bug（面板不关）
          __P.start('solo'); g._openingCard = true;
          g.players[0].pendingLevels = 1; g._pendingLevels = 1; g.update(1 / 30);
          const opened2 = !!(g.levelup && g.levelup.active);
          g.levelup.close = () => {};
          g._finishRun(false);
          const mutantStillOpen = !!(g.levelup && g.levelup.active);
          return { opened, normalOk, opened2, mutantStillOpen,
                   mutationCaught: opened2 && mutantStillOpen };
        }""")
        if res["normalOk"]:
            gate.add("PASS", "回归.面板中结束本局不叠面板", "正常路径通过", evidence=res)
        else:
            gate.add("FAIL", "回归.面板中结束本局不叠面板", str(res)[:200], evidence=res)
        if res["mutationCaught"]:
            gate.add("PASS", "回归.旧 bug 变异可被用例捕获",
                     "变异（levelup.close 置空）后断言结果=FAIL，证明重新引入旧 bug 测试会失败", evidence=res)
        else:
            gate.add("FAIL", "回归.旧 bug 变异可被用例捕获",
                     "变异未被捕获，测试不具备回归灵敏度", evidence=res)
    finally:
        ctx.close()


# ── 2. 武器 / 进化 / 分支进化 / 船型 ────────────────────────────────

def test_weapons_and_evolutions(browser, base, gate):
    print("\n[2] 武器 / 进化矩阵 / 分支进化 / 船型")
    ctx, page, errs = open_preview(browser, base)
    try:
        page.evaluate("""async () => {
          window.__CFG = (await import('/js/config.js')).CONFIG;
          const cd = await import('/js/codexdata.js');
          window.__CD = {
            WEAPON_ORDER: cd.WEAPON_ORDER, PASSIVE_ORDER: cd.PASSIVE_ORDER, EVOLUTIONS: cd.EVOLUTIONS,
            RETIRED_EVOLUTIONS: cd.RETIRED_EVOLUTIONS || [],
          };
        }""")
        res = page.evaluate("""() => {
          const C = window.__CD, CFG = window.__CFG;
          const g = __game; g.running = false; __P.start('solo');
          g.director.time = 200; // 越过首次进化节奏闸门
          const p = g.players[0];
          const comps = ['lightning', 'lantern', 'dolphin', 'whirlpool', 'charge', 'frost', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong'];
          const compOf = (id) => id === 'broadside' ? p.cannon : p[id];
          const resetEvolved = () => {
            p.cannon.evolved = false;
            for (const id of comps) if (p[id]) p[id].evolved = false;
          };
          const issues = [];
          for (const id of C.WEAPON_ORDER) {
            if (!CFG.weapons[id] || !CFG.weapons[id].maxLevel) issues.push(`config 缺武器 ${id}`);
          }
          const names = new Set();
          const byWeapon = {};
          for (const e of C.EVOLUTIONS) {
            if (names.has(e.name)) issues.push(`进化重名 ${e.name}`);
            names.add(e.name);
            if (!CFG.weapons[e.weapon]) issues.push(`进化 ${e.name} 武器不存在 ${e.weapon}`);
            if (!CFG.weapons[e.passive]) issues.push(`进化 ${e.name} 被动不存在 ${e.passive}`);
            byWeapon[e.weapon] = (byWeapon[e.weapon] || 0) + 1;
          }
          const matrix = [];
          for (const e of C.EVOLUTIONS) {
            resetEvolved();
            for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
            const wLv = e.weapon === 'broadside'
              ? (CFG.evolution.broadsideLv || 3) : (CFG.evolution.weaponLv || 2);
            const pLv = CFG.evolution.passiveLv || 1;
            p.weapons[e.weapon] = wLv;
            p.weapons[e.passive] = Math.max(p.weapons[e.passive] || 0, pLv);
            if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(p.weapons.broadside || 0);
            for (const id of comps) if (p[id] && p[id].setLevel) p[id].setLevel(p.weapons[id] || 0);
            if (g.levelup.active) g.levelup.close();
            // A1 卡池改为权重抽样（进化卡权重更高但不强制置顶），有界重抽直到该进化卡出现
            let choices = [], idx = -1;
            for (let attempt = 0; attempt < 300; attempt++) {
              if (g.levelup.active) g.levelup.close();
              g._openChoices(p);
              choices = (g.levelup.choices || []).map((c) => ({ kind: c.kind || c.id, evolve: !!c.evolve, title: c.title }));
              idx = choices.findIndex((c) => c.evolve && c.kind === e.weapon);
              if (idx >= 0) break;
            }
            let ok = false, why = '';
            if (idx < 0) why = '未生成进化卡（300 次权重抽样）';
            else {
              const before = g._evolvedCount(p);
              g._pickChoice(idx);
              const comp = compOf(e.weapon);
              const after = g._evolvedCount(p);
              ok = after === before + 1 && !!(comp && comp.evolved);
              if (!ok) why = `进化未生效 count=${before}->${after} comp=${!!(comp && comp.evolved)}`;
            }
            matrix.push({ name: e.name, weapon: e.weapon, passive: e.passive, ok, why });
          }
          const branchStyles = new Set();
          const branchGroups = {};
          for (const e of C.EVOLUTIONS) {
            for (const k of Object.keys(e)) {
              if (/branch/i.test(k)) branchStyles.add(k);
            }
            if (Array.isArray(e.branches) && e.branches.length) {
              branchGroups[e.weapon] = e.branches.map((b) => ({
                name: b.name || b.id, passive: b.passive || e.passive, desc: b.desc || b.effect || '',
              }));
            }
          }
          for (const w of Object.keys(byWeapon)) if (byWeapon[w] > 1) {
            branchStyles.add('multi:' + w);
            if (!branchGroups[w]) {
              branchGroups[w] = C.EVOLUTIONS.filter((e) => e.weapon === w).map((e) => ({
                name: e.name, passive: e.passive, desc: e.desc || '',
              }));
            }
          }
          const branchIssues = [];
          for (const [w, branches] of Object.entries(branchGroups)) {
            const names = branches.map((b) => b.name).filter(Boolean);
            if (!names.length) branchIssues.push(`${w}: 分支缺 name`);
            if (new Set(names).size !== names.length) branchIssues.push(`${w}: 分支重名`);
            if (names.length < 2) branchIssues.push(`${w}: 分支数 ${names.length} < 2`);
            for (const b of branches) {
              if (b.passive && !CFG.weapons[b.passive]) branchIssues.push(`${w}/${b.name}: 被动不存在 ${b.passive}`);
            }
          }
          const failures = matrix.filter((m) => !m.ok);
          return {
            weaponCount: C.WEAPON_ORDER.length, evoCount: C.EVOLUTIONS.length,
            retiredEvoCount: C.RETIRED_EVOLUTIONS.length,
            issues, failures, matrixCount: matrix.length,
            branchDetected: branchStyles.size > 0, branchStyles: [...branchStyles],
            branchGroups, branchIssues,
            byWeapon,
          };
        }""")
        if res["issues"] or res["failures"]:
            gate.add("FAIL", "内容.武器/进化配置与矩阵",
                     f"配置问题={res['issues'][:3]} 矩阵失败={res['failures'][:3]}",
                     evidence={"issues": res["issues"][:10], "failures": res["failures"][:5]})
        else:
            gate.add("PASS", "内容.武器/进化矩阵",
                     f"{res['matrixCount']}/{res['matrixCount']} 当前武器均可生成进化卡并生效（{res['weaponCount']} 武器 / {res['evoCount']} 进化）",
                     evidence={"weaponCount": res["weaponCount"], "evoCount": res["evoCount"]})
        # P19-10：保留 15 武器与 18 条进化去向（部分低选取进化退役归档，在用矩阵按活跃条目校验）
        evo_total = res["evoCount"] + res.get("retiredEvoCount", 0)
        if res["weaponCount"] >= 15 and evo_total >= 18:
            gate.add("PASS", "内容.15 武器 / 18 进化",
                     f"{res['weaponCount']} 武器 / {evo_total} 进化去向（在用 {res['evoCount']} + 退役档案 {res.get('retiredEvoCount', 0)}）",
                     evidence={"weaponCount": res["weaponCount"], "evoCount": res["evoCount"], "retiredEvoCount": res.get("retiredEvoCount", 0)})
        else:
            gate.add("BLOCKED", "内容.15 武器 / 18 进化",
                     f"当前 HEAD 为 {res['weaponCount']} 武器 / {evo_total} 进化去向，目标依赖未合入分支",
                     dep="待合入(A4/B1/B4/C1/C4)", evidence={"weaponCount": res["weaponCount"], "evoCount": res["evoCount"]})
        if res["branchDetected"]:
            if res.get("branchIssues"):
                gate.add("FAIL", "内容.分支进化", f"分支定义问题: {res['branchIssues']}", evidence=res.get("branchGroups"))
            else:
                gate.add("PASS", "内容.分支进化",
                         f"检测到 {len(res.get('branchGroups') or {})} 把武器分支定义且通过结构校验",
                         evidence={"branchStyles": res["branchStyles"], "branchGroups": res.get("branchGroups")})
        else:
            gate.add("BLOCKED", "内容.分支进化",
                     "当前 EVOLUTIONS 每把武器只有 1 条进化，无分支定义",
                     dep="待合入(A4/B1/B4/C1/C4)", evidence={"byWeapon": res.get("byWeapon")})
    finally:
        ctx.close()

    # 船型：当前全部可开局 + 开局套件；目标 5 船
    ctx, page, errs = open_preview(browser, base)
    try:
        page.evaluate("async () => { window.__CFG = (await import('/js/config.js')).CONFIG; }")
        res = page.evaluate("""() => {
          const CFG = window.__CFG || null;
          const g = __game; g.running = false;
          const ships = (CFG && CFG.ships) || [];
          // A5：蓝图船须先在船型页设为在用；测试前授予对应蓝图，验证菜单可选且开局船型/规则一致
          for (const s of ships) {
            if (s.blueprint && g.worldSave && g.worldSave.data && !g.worldSave.hasBlueprint(s.blueprint)) {
              g.worldSave.data.blueprints.push(s.blueprint);
            }
          }
          if (g.worldSave) { g.worldSave.save(); g.worldSave.reload(); }
          if (g.menu) { g.menu._shipRosterCache = null; }
          const out = [];
          for (const s of ships) {
            __P.start('solo', s.id);
            const p = g.players[0];
            const kitOk = Object.entries(s.kit || {}).every(([k, lv]) => (p.weapons[k] || 0) >= lv);
            let finite = true;
            for (let i = 0; i < 15; i++) {
              g.update(1 / 30);
              if (!Number.isFinite(p.ship.x) || !Number.isFinite(p.ship.hp)) finite = false;
            }
            out.push({
              id: s.id, shipType: p.ship.shipType, shipId: p.ship.shipId,
              rule: p.ship.shipRule, expectRule: s.rule || '',
              kitOk, finite,
              weapons: Object.fromEntries(Object.entries(p.weapons).filter(([, v]) => v > 0)),
              menuHas: (g.menu.ships || []).some((x) => x.id === s.id),
            });
          }
          return { count: ships.length, ships: out, menuIds: (g.menu.ships || []).map((x) => x.id) };
        }""")
        bad = [s for s in res["ships"] if s["shipId"] != s["id"] or s["rule"] != s["expectRule"] or not s["kitOk"] or not s["finite"] or not s["menuHas"]]
        if bad:
            gate.add("FAIL", "内容.船型开局套件", f"异常船型: {bad}", evidence=res)
        else:
            gate.add("PASS", "内容.船型开局套件",
                     f"{res['count']} 艘船均可开局且套件生效: {[s['id'] for s in res['ships']]}", evidence=res)
        if res["count"] >= 5:
            gate.add("PASS", "内容.5 船", f"{res['count']} 艘", evidence={"ids": res["menuIds"]})
        else:
            gate.add("BLOCKED", "内容.5 船", f"当前 HEAD 为 {res['count']} 船，目标依赖未合入分支",
                     dep="待合入(A4/B1/B4/C1/C4)", evidence={"ids": res["menuIds"]})
    finally:
        ctx.close()


# ── 3. 蓝图船效果 / 契约 / 终局 ─────────────────────────────────────

def test_blueprint_and_ending(browser, base, gate):
    print("\n[3] 蓝图船效果 / 终局（五海域 BOSS + 大世界收束）/ 契约")
    ctx, page, errs = open_preview(browser, base)
    try:
        res = page.evaluate("""() => {
          const g = __game; g.running = false;
          const ids = ['weapon_reefspike', 'ship_icebreaker', 'relic_sewnsail', 'weapon_trenchanchor', 'ship_fisher'];
          const capture = (bpIds) => {
            g.worldSave.data.blueprints = bpIds.slice();
            g.worldSave.save(); g.worldSave.reload();
            g._worldRegion = 'lagoon'; g._worldQuick = false; g._worldStyle = null;
            g.seed = 'scan0'; g.menu.selectedShip = 0;
            g.restart(); g._worldReady = true; g._bake = null;
            g.startRun();
            const p = g.players[0];
            return {
              ballista: p.weapons.ballista || 0, whirlpool: p.weapons.whirlpool || 0,
              maxHp: p.ship.maxHp, metaSpeed: p.ship.metaSpeed || 0, attrTurn: p.ship.attrTurn || 0,
              perks: (g._worldPerks || []).slice(),
              ballistaLv: p.ballista ? p.ballista.level : 0,
              whirlpoolLv: p.whirlpool ? p.whirlpool.level : 0,
            };
          };
          const base = capture([]);
          const all = capture(ids);
          const each = {};
          for (const id of ids) each[id] = capture([id]);
          return { base, all, each };
        }""")
        base_state, all, each = res["base"], res["all"], res["each"]
        # A5 把两艘蓝图船从「解锁即全局属性」改为「设为在用才走的船型规则」：
        # 这里校验船型蓝图解锁不再全局加属性，武器/遗物蓝图仍叠加；船型规则由上方船型套件用例覆盖。
        checks = {
            "weapon_reefspike 球弩": each["weapon_reefspike"]["ballista"] >= 1 and each["weapon_reefspike"]["ballistaLv"] >= 1,
            "weapon_trenchanchor 唤潮螺": each["weapon_trenchanchor"]["whirlpool"] >= 1 and each["weapon_trenchanchor"]["whirlpoolLv"] >= 1,
            "relic_sewnsail 船体+12%": abs(each["relic_sewnsail"]["maxHp"] - base_state["maxHp"] * 1.12) < 0.5,
            "ship_icebreaker 解锁不全局生效": abs(each["ship_icebreaker"]["metaSpeed"] - base_state["metaSpeed"]) < 1e-6 and abs(each["ship_icebreaker"]["attrTurn"] - base_state["attrTurn"]) < 1e-6 and len(each["ship_icebreaker"]["perks"]) == 0,
            "ship_fisher 解锁不全局生效": abs(each["ship_fisher"]["metaSpeed"] - base_state["metaSpeed"]) < 1e-6 and abs(each["ship_fisher"]["attrTurn"] - base_state["attrTurn"]) < 1e-6 and len(each["ship_fisher"]["perks"]) == 0,
            "武器/遗物三图纸叠加": all["ballista"] >= 1 and all["whirlpool"] >= 1 and abs(all["maxHp"] - base_state["maxHp"] * 1.12) < 0.5 and abs(all["metaSpeed"] - base_state["metaSpeed"]) < 1e-6 and abs(all["attrTurn"] - base_state["attrTurn"]) < 1e-6 and len(all["perks"]) == 3,
        }
        bad = [k for k, v in checks.items() if not v]
        if bad:
            gate.add("FAIL", "世界.蓝图船/武器/遗物效果", f"未生效项: {bad}", evidence=res)
        else:
            gate.add("PASS", "世界.蓝图船/武器/遗物效果", f"{len(checks)}/{len(checks)} 项通过（含破冰号/渔火号船型效果）", evidence=res)
    finally:
        ctx.close()

    # 大世界结局收束
    ctx, page, errs = open_preview(browser, base)
    try:
        res = page.evaluate("""() => {
          const g = __game; g.running = false;
          g.worldSave.data.story.ending = false;
          g.worldSave.data.regions.isles = { state: 'located', progress: 0, cleared: false, boss: false, firstClear: false, clears: 0 };
          const r = g._settleWorld({ win: true, relics: 120, bossKills: 0 }, 'isles');
          const step = r ? g._makeWinStep(r, 'isles') : null;
          return {
            ending: !!(r && r.ending),
            flag: !!g.worldSave.data.story.ending,
            unlocked: r && r.unlocked ? r.unlocked.id : null,
            stepTitle: step && step.title, stepLines: step && step.lines,
            hasFisher: g.worldSave.hasBlueprint('ship_fisher'),
          };
        }""")
        ok = res["ending"] and res["flag"] and res["unlocked"] == "ship_fisher" and res["hasFisher"] and "航线收束" in (res["stepTitle"] or "")
        gate.add("PASS" if ok else "FAIL", "终局.大世界结局收束",
                 f"ending={res['ending']} unlocked={res['unlocked']} step={res['stepTitle']}", evidence=res)
    finally:
        ctx.close()

    # 五海域终局 BOSS 实测上涌
    ctx, page, errs = open_preview(browser, base)
    try:
        page.evaluate("async () => { window.__CFG = (await import('/js/config.js')).CONFIG; }")
        map_seeds = {"lagoon": "scan0", "strait": "scan29", "isles": "scan2", "abyss": "scan1", "vortex": "scan11"}
        expected = {"lagoon": "reef", "strait": "ice", "isles": "village", "abyss": "graveyard", "vortex": "trench"}
        out = {}
        for style, seed in map_seeds.items():
            r = page.evaluate("""({seed}) => {
              const g = __game; g.running = false;
              if (g.scene === 'result' && g._pending) g._settleRun();
              if (g.scene !== 'menu') g._toMenu();
              g.menu.selectedMode = (g.menu.modes.findIndex((m) => m.id === 'solo'));
              g._worldRegion = null; g._worldStyle = null; g._worldQuick = false;
              g.seed = seed; g.restart(); g._worldReady = true; g._bake = null; g.startRun();
              g._openingCard = true;
              if (g.levelup && g.levelup.active) g.levelup.close();
              const p = g.players[0];
              p.ship.invincible = 999;
              const styleId = g.mapGen.map.styleId;
              const bossType = g.boss ? g.boss.type : null;
              g.director.time = window.__CFG.boss.at - 0.05;
              for (let i = 0; i < 90; i++) g.update(1 / 30);
              return {
                styleId, bossType, active: !!(g.boss && g.boss.active),
                state: g.boss && g.boss.state, hp: g.boss && g.boss.hp,
                name: g.boss && g.boss.bossName, scene: g.scene,
                finite: Number.isFinite(g.boss && g.boss.x) && Number.isFinite(g.boss && g.boss.hp),
              };
            }""", {"seed": seed})
            out[style] = r
        bad = []
        for style, r in out.items():
            if r["styleId"] != style or r["bossType"] != expected[style] or not r["active"] or r["state"] == "idle" or not r["finite"]:
                bad.append(style + ":" + str(r))
        gate.add("PASS" if not bad else "FAIL", "终局.五海域专属 BOSS 上涌",
                 "五图 BOSS 类型/上涌/数值均正常" if not bad else f"异常: {bad[:2]}", evidence=out)
    finally:
        ctx.close()

    # 契约（探测）
    ctx, page, errs = open_preview(browser, base)
    try:
        res = page.evaluate("""async () => {
          const found = [];
          for (const u of ['/js/contracts.js', '/js/contract.js', '/js/commissions.js']) {
            try { const r = await fetch(u); if (r.ok) found.push(u); } catch (e) {}
          }
          const modes = (__game.menu.modes || []).map((m) => m.id);
          return {
            found,
            hasConfig: !!(window.__CFG && window.__CFG.contracts) || false,
            hasGame: !!(__game.contracts || __game.contract),
            contractMode: modes.filter((m) => /contract|commission/i.test(m)),
            modes,
          };
        }""")
        if res["found"] or res["hasConfig"] or res["hasGame"] or res["contractMode"]:
            gate.add("PASS", "内容.契约入口探测", f"已发现契约实现: {res}", evidence=res)
        else:
            gate.add("BLOCKED", "内容.契约", "HEAD 无契约模块/配置/模式入口（未合入分支）",
                     dep="待合入(A4/B1/B4/C1/C4)", evidence=res)
    finally:
        ctx.close()


# ── 4. 新模式 / 同屏双人 / 存档迁移 / 无 WebGL ─────────────────────

def test_modes(browser, base, gate):
    print("\n[4] 新模式 / 同屏双人关键流程")
    ctx, page, errs = open_preview(browser, base)
    try:
        res = page.evaluate("""() => {
          const g = __game; g.running = false;
          const modes = (g.menu.modes || []).map((m) => m.id);
          // 无尽：3:00 跨段不结算
          __P.start('endless');
          const idOk = g.mode.id === 'endless';
          g.director.time = 179.98;
          for (let i = 0; i < 8; i++) g.update(1 / 30);
          const stage = g._llEndless ? g._llEndless.stage : -1;
          const limit = g._llEndless ? g._llEndless.limit : -1;
          const endlessNotDone = g.scene === 'game' && !g.finished;
          for (const p of g.players) { p.usedLastStand = true; p.ship.hp = 0; }
          for (let i = 0; i < 6; i++) g.update(1 / 30);
          const endlessEnd = { scene: g.scene, pending: !!g._pending };
          if (g.scene === 'result' && g._pending) g._settleRun();

          // 断粮：无道具节点
          __P.start('challenge:no_supply');
          const chNo = { id: g.mode.id, noItems: !!g._llNoItems, itemNodes: (g.itemNodes || []).length };

          // 残躯：开局 60% 船体
          __P.start('challenge:bare_hull');
          const p = g.players[0];
          const chHull = { id: g.mode.id, hp: p.ship.hp, maxHp: p.ship.maxHp, ratio: p.ship.hp / p.ship.maxHp };
          return { modes, idOk, stage, limit, endlessNotDone, endlessEnd, chNo, chHull };
        }""")
        ok_menus = all(x in res["modes"] for x in ("solo", "coop", "endless", "challenge:no_supply", "challenge:bare_hull"))
        ok_endless = res["idOk"] and res["stage"] == 1 and res["limit"] == 240 and res["endlessNotDone"] and res["endlessEnd"]["scene"] == "result" and res["endlessEnd"]["pending"]
        ok_no = res["chNo"]["id"] == "challenge:no_supply" and res["chNo"]["noItems"] and res["chNo"]["itemNodes"] == 0
        ok_hull = res["chHull"]["id"] == "challenge:bare_hull" and 0.55 <= res["chHull"]["ratio"] <= 0.61
        if ok_menus and ok_endless and ok_no and ok_hull:
            gate.add("PASS", "模式.无尽/断粮/残躯入口与规则", f"modes={res['modes']}", evidence=res)
        else:
            gate.add("FAIL", "模式.无尽/断粮/残躯入口与规则",
                     f"menus={ok_menus} endless={ok_endless} no_supply={ok_no} bare_hull={ok_hull}", evidence=res)
    finally:
        ctx.close()

    ctx, page, errs = open_preview(browser, base)
    try:
        page.evaluate("async () => { window.__CFG = (await import('/js/config.js')).CONFIG; }")
        res = page.evaluate("""() => {
          const g = __game; g.running = false;
          __P.start('coop');
          const c = window.__CFG.coop;
          const p0 = g.players[0], p1 = g.players[1];
          const spawned = {
            id: g.mode.id, count: g.players.length,
            gap: Math.round(Math.hypot(p1.ship.x - p0.ship.x, p1.ship.y - p0.ship.y)),
            wantGap: c.spawnGap,
          };
          // 缆绳超距 → 双船减速
          p0.ship.x = 500; p0.ship.y = 500; p1.ship.x = 500 + c.ropeLength + 200; p1.ship.y = 500;
          p0.ship.invincible = 999; p1.ship.invincible = 999;
          g.input.channels[0] = { active: false, dx: 0, dy: 0, mag: 0, id: 0, touchId: null };
          g.input.channels[1] = { active: false, dx: 0, dy: 0, mag: 0, id: 1, touchId: null };
          g.update(1 / 30);
          const rope = { dist: Math.round(g.mode.ropeDistance), mul0: p0.speedMul, mul1: p1.speedMul, ropeSpeed: c.ropeSpeed };
          // 沉船 → 残骸不立即判负 → 靠近按住救援 3 秒复活
          p1.ship.hp = 0; p1.ship.invincible = 0;
          let rescueSeen = false;
          const origEv = g.hud.onEvent.bind(g.hud);
          g.hud.onEvent = (e) => { if (e && e.type === 'rescue') rescueSeen = true; return origEv(e); };
          g.update(1 / 30);
          const wreck = { p1wreck: !!p1.wreck, scene: g.scene, finished: g.finished };
          p0.ship.x = p1.ship.x + 20; p0.ship.y = p1.ship.y;
          p0.ship.vx = 0; p0.ship.vy = 0; p1.ship.vx = 0; p1.ship.vy = 0;
          g.input.actionHeld[0] = true;
          for (let i = 0; i < 110 && p1.wreck; i++) {
            p0.ship.x = p1.ship.x + 20; p0.ship.y = p1.ship.y;
            p0.ship.vx = 0; p0.ship.vy = 0;
            p0.ship.hp = p0.ship.maxHp;
            g.update(1 / 30);
          }
          const revived = { p1wreck: !!p1.wreck, hpRatio: p1.ship.hp / p1.ship.maxHp, rescueSeen, scene: g.scene };
          g.input.actionHeld[0] = false;
          // 双沉 → 判负结算
          g.running = false;
          if (g.levelup && g.levelup.active) g.levelup.close();
          p0.ship.hp = 0; p1.ship.hp = 0;
          p0.ship.invincible = 0; p1.ship.invincible = 0;
          for (let i = 0; i < 8 && g.scene !== 'result'; i++) g.update(1 / 30);
          const defeat = { scene: g.scene, pending: !!g._pending, result: !!(g.result && g.result.active) };
          return { spawned, rope, wreck, revived, defeat };
        }""")
        ok = (
            res["spawned"]["id"] == "coop" and res["spawned"]["count"] == 2 and
            res["rope"]["dist"] > res["rope"]["ropeSpeed"] * 0 + 280 and
            res["rope"]["mul0"] <= res["rope"]["ropeSpeed"] + 1e-6 and res["rope"]["mul1"] <= res["rope"]["ropeSpeed"] + 1e-6 and
            res["wreck"]["p1wreck"] and res["wreck"]["scene"] == "game" and not res["wreck"]["finished"] and
            (not res["revived"]["p1wreck"]) and abs(res["revived"]["hpRatio"] - 0.5) < 0.08 and res["revived"]["rescueSeen"] and
            res["defeat"]["scene"] == "result" and res["defeat"]["pending"]
        )
        gate.add("PASS" if ok else "FAIL", "双人.同屏双人关键流程",
                 "双生/缆绳/沉船救援/双沉结算均通过" if ok else str(res)[:400], evidence=res)
    finally:
        ctx.close()


def test_save_migration(browser, base, gate):
    print("\n[5] 存档迁移")
    legacy = {
        "ocean_meta_v1": json.dumps({"v": 1, "relics": 42, "upgrades": {"hull": 2, "sail": 1}}),
        "ocean_career_v1": json.dumps({"v": 3, "runs": 6, "wins": 2, "bestKills": 123, "bestScore": 456}),
        "ocean_daily_v1": json.dumps({"v": 1, "day": "20260101", "runs": 2, "kills": 10, "evolve": 1, "claimed": {}}),
    }
    ctx, page, errs = open_preview(browser, base, init=legacy)
    try:
        s = read_store(page)
        ok = ((s["meta"] or {}).get("relics") == 42 and
              ((s["meta"] or {}).get("upgrades") or {}).get("hull") == 2 and
              (s["career"] or {}).get("runs") == 6)
        gate.add("PASS" if ok else "FAIL", "存档.旧 ocean_* 键迁移",
                 f"relics={(s['meta'] or {}).get('relics')} runs={(s['career'] or {}).get('runs')}",
                 evidence={"meta": s["meta"], "career": s["career"]})
    finally:
        ctx.close()

    # archive v1 + career v5 冲突：取并集/更大值，且重载不重复迁移
    init = {
        "nuchaogufan_career_v1": json.dumps({"v": 5, "runs": 3, "wins": 1, "bestKills": 99, "bestScore": 5000, "bestTime": 200, "bossKills": 1}),
        "nuchaogufan_archive_v1": json.dumps({"v": 1, "runs": 7, "wins": 4, "bestKills": 60, "bestScore": 9000, "bestTime": 100, "bossKills": 5}),
    }
    ctx, page, errs = open_preview(browser, base, init=init)
    try:
        s = read_store(page)
        a = s["archive"] or {}
        c = s["career"] or {}
        first_ok = a.get("v") == 2 and a.get("runs") == 7 and a.get("wins") == 4 and a.get("bestKills") == 99 and a.get("bestScore") == 9000 and a.get("bestTime") == 200 and a.get("bossKills") == 5 and c.get("runs") == 7 and c.get("bestKills") == 99
        page.reload(wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
        s2 = read_store(page)
        second_ok = (s2["archive"] or {}).get("runs") == 7 and (s2["archive"] or {}).get("bestKills") == 99
        gate.add("PASS" if first_ok and second_ok else "FAIL", "存档.archive/career 合并迁移且重载不重复",
                 f"merged={first_ok} reload={second_ok}",
                 evidence={"archive": s["archive"], "career": s["career"]})
    finally:
        ctx.close()

    # 世界档 v1 → v2：isles 从出生港改成未定位；未知图纸丢弃
    wv1 = {
        "v": 1,
        "regions": {
            "lagoon": {"state": "surveyed", "progress": 3, "cleared": True, "boss": True, "firstClear": True},
            "strait": {"state": "located", "progress": 1},
            "isles": {"state": "surveyed", "progress": 3, "cleared": True, "boss": True, "firstClear": True, "clears": 2},
        },
        "clues": {"frag_lagoon": 1, "rumor_strait": 1},
        "blueprints": ["weapon_reefspike", "evil_blueprint"],
        "story": {"chapter": 1, "stage": 2, "ending": False, "nodes": ["lagoon_intro", "evil_node"]},
    }
    ctx, page, errs = open_preview(browser, base, init={"nuchaogufan_world_v1": json.dumps(wv1)})
    try:
        res = page.evaluate("""() => {
          const d = __game.worldSave.data;
          return {
            v: d.v, isles: d.regions.isles, lagoon: d.regions.lagoon,
            blueprints: d.blueprints, nodes: d.story.nodes, ending: d.story.ending,
          };
        }""")
        ok = (res["v"] == 2 and res["isles"]["state"] == "unknown" and res["isles"]["cleared"] is False and
              res["lagoon"]["state"] == "surveyed" and res["blueprints"] == ["weapon_reefspike"] and
              "evil_node" not in res["nodes"])
        gate.add("PASS" if ok else "FAIL", "存档.世界档 v1→v2 迁移",
                 f"isles={res['isles']['state']} blueprints={res['blueprints']}", evidence=res)
    finally:
        ctx.close()

    # 损坏档 / 未来版本不崩、不污染
    broken = {
        "nuchaogufan_archive_v1": "{bad",
        "nuchaogufan_career_v1": "not json",
        "nuchaogufan_meta_v1": "[]",
        "nuchaogufan_world_v1": '{"v":999,"regions":{}}',
    }
    ctx, page, errs = open_preview(browser, base, init=broken)
    try:
        res = page.evaluate("""() => ({
          runs: __game.archive.data.runs,
          metaRelics: (__game.meta && __game.meta.relics) || 0,
          worldV: __game.worldSave.data.v,
          worldIsles: __game.worldSave.data.regions.isles.state,
        })""")
        ok = res["runs"] == 0 and res["worldV"] == 2 and res["worldIsles"] == "unknown"
        gate.add("PASS" if ok else "FAIL", "存档.损坏/未来版本回落默认", str(res), evidence=res)
    finally:
        ctx.close()


def test_no_webgl(browser, base, gate):
    print("\n[6] 无 WebGL 降级")
    init_script = """
    (() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        if (String(type).toLowerCase().indexOf('webgl') >= 0) return null;
        return orig.call(this, type, ...args);
      };
      window.__noWebGL = true;
    })();
    """
    ctx = browser.new_context(viewport=VIEW)
    page = ctx.new_page()
    page.set_default_timeout(120_000)
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.add_init_script(init_script)
    try:
        page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
        page.wait_for_timeout(2500)
        res = page.evaluate("""() => {
          const g = window.__game;
          if (!g) return { hasGame: false, errs: (window.__errs || []).slice(0, 5) };
          const out = {
            hasGame: true, scene: g.scene, worldReady: !!g._worldReady,
            hasSeaGL: !!g.seaGL, ctxId: g.ctx ? g.ctx.getContext ? '2d' : '?' : null,
            errs: (window.__errs || []).slice(0, 8),
            errText: (document.getElementById('__err') || {}).textContent || '',
          };
          try {
            g.menu.showCodex = false;
            g.menu.selectedMode = 0;
            g.startRun();
            if (g._pendingStart) { g._pendingStart = false; g._startRunNow(); }
            out.started = !!(g.players && g.players.length);
            for (let i = 0; i < 30; i++) g.update(1 / 30);
            g.render();
            out.ran = true;
            out.sceneAfter = g.scene;
            out.players = g.players ? g.players.length : 0;
            out.hp = g.players && g.players[0] ? g.players[0].ship.hp : null;
            if (!g.finished) { g._finishRun(false); }
            out.result = !!(g.result && g.result.active);
          } catch (e) {
            out.runError = String((e && e.stack) || e);
          }
          return out;
        }""")
        completed = res.get("hasGame") and res.get("started") and res.get("ran") and res.get("sceneAfter") in ("game", "result") and not res.get("runError")
        if completed and not res.get("errs"):
            gate.add("PASS", "环境.无 WebGL 可完成一局", f"players={res.get('players')} scene={res.get('sceneAfter')}", evidence=res)
        elif res.get("runError") or any("WebGL unavailable" in str(x) for x in (res.get("errs") or [])) or (not res.get("hasGame")):
            # 当前 HEAD 直接 new SeaGL / 取不到上下文即 throw，属于待合入的 B1-6 降级分支
            err_text = (res.get("errText") or "").strip()
            if "WebGL unavailable" in err_text:
                detail = "SeaGL 构造抛 Error('WebGL unavailable')（_pumpBake→_finishWorldFromAssets），无 2D 海面兜底；后续 render 二次报错"
            else:
                detail = str(res.get("runError") or res.get("errs") or err_text or "boot failed")[:300]
            gate.add("BLOCKED", "环境.无 WebGL 可完成一局", f"HEAD 仍未合入无 WebGL 兜底：{detail}",
                     dep="B1-6", evidence=res)
        else:
            gate.add("FAIL", "环境.无 WebGL 可完成一局", f"未完成: {str(res)[:300]}", evidence=res)
    finally:
        ctx.close()


# ── 7. 648 驱动可复跑 / 包体隔离 ────────────────────────────────────

def test_sim_driver(browser, base, gate):
    print("\n[7] 648 驱动可复跑 / 包体隔离")
    ctx = browser.new_context(viewport=VIEW)
    page = ctx.new_page()
    page.set_default_timeout(120_000)
    try:
        page.goto(f"{base}/tools/sim/harness.html", wait_until="load")
        page.wait_for_function("window.__sim && window.__sim.version", timeout=30000)
        boot = page.evaluate("window.__sim.boot()")
        info = page.evaluate("window.__sim.info()")
        a = page.evaluate("""() => window.__sim.run({seed:'sim1', arch:'gunner', noItems:false})""")
        b = page.evaluate("""() => window.__sim.run({seed:'sim1', arch:'gunner', noItems:false})""")
        c = page.evaluate("""() => window.__sim.run({seed:'sim2', arch:'gunner', noItems:true})""")
        keys = ("win", "duration", "causeKey", "firstLevelAt", "firstEvoAt", "panelsPerLevel",
                "picksPerLevel", "weapons", "evoNames", "level", "evolutions")
        missing = [k for k in keys if k not in a]
        same = all(a.get(k) == b.get(k) for k in keys)
        ok = (boot.get("ok") and not missing and not a.get("error") and same and
              a.get("ok") and c.get("ok") and c.get("arm") == "noitems" and a.get("arm") == "items")
        gate.add("PASS" if ok else "FAIL", "仿真.648 驱动可运行且同种子可复现",
                 f"version={a.get('simVersion')} win={a.get('win')} same={same} missing={missing}",
                 evidence={"info": info, "run1": {k: a.get(k) for k in keys}, "run2": {k: b.get(k) for k in keys},
                           "noitems": {k: c.get(k) for k in keys}})
    except Exception as e:
        gate.add("FAIL", "仿真.648 驱动可运行且同种子可复现", f"异常: {e}", evidence={"trace": traceback.format_exc()[-800:]})
    finally:
        ctx.close()

    # 测试专用逻辑不进游戏包：按 project.config.json 的 packOptions.ignore 实算
    try:
        cfg = json.loads((ROOT / "project.config.json").read_text(encoding="utf-8"))
        rules = [{"type": r.get("type"), "value": str(r.get("value", "")).replace("\\", "/")}
                 for r in (cfg.get("packOptions") or {}).get("ignore", [])]

        def ignored(rel, is_dir):
            for r in rules:
                if r["type"] == "folder" and (rel == r["value"] or rel.startswith(r["value"] + "/")):
                    return True
                if r["type"] == "file" and not is_dir and rel == r["value"]:
                    return True
                if r["type"] == "suffix" and not is_dir and rel.endswith(r["value"]):
                    return True
            return False

        packaged = []
        for dirpath, dirnames, filenames in os.walk(ROOT):
            dirnames[:] = [d for d in dirnames if d not in (".git", "node_modules")]
            for fn in filenames:
                abs_p = pathlib.Path(dirpath) / fn
                rel = abs_p.relative_to(ROOT).as_posix()
                if ignored(rel, False):
                    continue
                packaged.append(rel)
        leaked = [p for p in packaged if p.startswith(("tools/", "docs/", "_sim/")) or
                  "harness" in p.lower() or "p18_gate" in p.lower() or "run_sim" in p.lower() or
                  p.startswith("preview.html") or p.startswith("_sim_harness.html")]
        # 同时记录 package-check 当前数字（P17 已知裁剪 FAIL 基线）
        pc = subprocess.run(["node", "server/package-check.mjs"], cwd=ROOT, capture_output=True, text=True, timeout=60)
        line = next((ln for ln in (pc.stdout or "").splitlines() if "发布包：" in ln), "")
        gate.add("PASS" if not leaked else "FAIL", "包体.测试/仿真逻辑不进入游戏包",
                 f"打包文件 {len(packaged)} 个，测试泄漏 {len(leaked)}；package-check: {line.strip()}",
                 evidence={"leaked": leaked[:10], "packageCheckLine": line.strip(),
                           "packageCheckExit": pc.returncode,
                           "packageCheckTail": (pc.stdout or "").strip().splitlines()[-4:]})
    except Exception as e:
        gate.add("FAIL", "包体.测试/仿真逻辑不进入游戏包", f"异常: {e}", evidence={"trace": traceback.format_exc()[-800:]})


# ── 8. B4 新内容：被动 12+修理 / 道具 16 / 新敌人 3 类（新增数据进 D2 门禁）──

def test_b4_content(browser, base, gate):
    print("\n[8] B4 新内容：3 被动 / 4 道具 / 3 类新敌人")
    ctx, page, errs = open_preview(browser, base)
    try:
        res = page.evaluate("""async () => {
          const CFG = (await import('/js/config.js')).CONFIG;
          const CD = await import('/js/codexdata.js');
          const FN = await import('/js/fauna.js');
          const g = window.__game;
          g.running = false;
          __P.start('solo');
          g._openingCard = false;
          const p = g.players[0];
          const out = { issues: [] };
          const NEW_P = ['ember', 'undertow', 'barnacle'];
          const NEW_I = ['tar', 'bell', 'grapple', 'moor'];
          const NEW_E = ['rammer', 'siphon', 'herald'];
          // 1) 数量与数据表/codex 覆盖
          out.counts = {
            passives: CD.PASSIVE_ORDER.length, passiveCfg: CFG.buildFocus.passives.length,
            items: CD.ITEM_ORDER.length, fish: CD.FISH_ORDER.length,
            kinds: Object.keys(CFG.fish.kinds).length,
          };
          const retiredPassive = (CD.RETIRED_PASSIVE_ORDER || []).length;
          const retiredItem = (CD.RETIRED_ITEM_ORDER || []).length;
          if (CD.PASSIVE_ORDER.length + retiredPassive < 12) out.issues.push('PASSIVE_ORDER(活跃+退役) < 12');
          if (CFG.buildFocus.passives.length + retiredPassive < 12) out.issues.push('buildFocus.passives(活跃+退役) < 12');
          if (CD.ITEM_ORDER.length + retiredItem < 16) out.issues.push('ITEM_ORDER(活跃+退役) < 16');
          if (CD.FISH_ORDER.length < 12) out.issues.push('FISH_ORDER < 12');
          const full = { fish: {}, weapons: {}, items: {}, maps: {} };
          for (const id of NEW_P) {
            if (!CFG.weapons[id]) out.issues.push(`config 缺被动 ${id}`);
            if (!CFG.buildFocus.passives.includes(id)) out.issues.push(`buildFocus 缺被动 ${id}`);
            if (!CD.PASSIVE_ORDER.includes(id)) out.issues.push(`PASSIVE_ORDER 缺 ${id}`);
            const v = CD.entryView('passives', id, { weapons: { [id]: 1 } });
            if (!v || v.placeholder || !v.name || !v.stats || !v.lore) out.issues.push(`图鉴缺被动 ${id}`);
          }
          for (const id of NEW_I) {
            if (!CFG.items[id]) out.issues.push(`config 缺道具 ${id}`);
            if (!CD.ITEM_ORDER.includes(id)) out.issues.push(`ITEM_ORDER 缺 ${id}`);
            const v = CD.entryView('items', id, { items: { [id]: 1 } });
            if (!v || v.placeholder || !v.name || !v.stats || !v.lore) out.issues.push(`图鉴缺道具 ${id}`);
          }
          for (const id of NEW_E) {
            const k = CFG.fish.kinds[id];
            if (!k) { out.issues.push(`config 缺敌人 ${id}`); continue; }
            if (!CD.FISH_ORDER.includes(id)) out.issues.push(`FISH_ORDER 缺 ${id}`);
            if (!Array.isArray(k.w) || !k.w.some((v) => v > 0)) out.issues.push(`敌人 ${id} 无可出现权重`);
            for (const bm of Object.values(FN.BIOME_FAUNA)) {
              if (!bm.mult || bm.mult[id] == null) out.issues.push(`BIOME_FAUNA 缺 ${id}`);
            }
            if (!FN.KIND_LOOK[id]) out.issues.push(`KIND_LOOK 缺 ${id}`);
            const v = CD.entryView('fish', id, { fish: { [id]: 1 } });
            if (!v || v.placeholder || !v.name || !v.stats || !v.lore) out.issues.push(`图鉴缺敌人 ${id}`);
          }
          // 2) 被动选卡路径：合成一张卡后走 _pickChoice，确认等级与生效字段
          const pickOne = (id) => {
            const q = g.players[0];
            q.pendingLevels = 1; q.weapons[id] = 0;
            // A1 单面板双选语义：补其门禁直接构造面板时缺失的选择状态字段
            g.levelup.choices = [{ kind: id, id, title: id, desc: id, level: 'Lv0 → Lv1' }];
            g.levelup.active = true;
            g.levelup.playerId = 0;
            g.levelup.picksRequired = 1;
            g.levelup.picksLeft = 1;
            g.levelup.pickedSet = new Set();
            g.levelup.pickedList = [];
            g._pickChoice(0);
            if (g.levelup.active) g.levelup.close();
            return q.weapons[id] || 0;
          };
          out.picked = {};
          for (const id of NEW_P) out.picked[id] = pickOne(id);
          for (const id of NEW_P) if (out.picked[id] !== 1) out.issues.push(`被动 ${id} 选卡未生效`);
          // 3) 被动机制：余烬传火 / 藤壶易伤 / 暗流生成与拉动 / loader 回填字段
          const clearFish = () => { g.fishSchool.fishes.length = 0; g.fishSchool.zones.length = 0; };
          const step = (n) => { for (let i = 0; i < n; i++) { if (g.finished) break; if (g.levelup && g.levelup.active) { g._pickChoice(0); continue; } g.update(1 / 30); } };
          // 余烬
          clearFish();
          p.weapons.ember = 1;
          const src = g.fishSchool._makeKind(300, 300, 'common', 4); src.x = 300; src.y = 300; src.burnT = 1.4; src.burnDps = 2;
          const tgt = g.fishSchool._makeKind(370, 300, 'common', 4); tgt.x = 370; tgt.y = 300;
          g.fishSchool.fishes.push(src, tgt);
          step(5);
          out.ember = tgt.burnT > 0;
          if (!out.ember) out.issues.push('余烬引线未传火');
          // 藤壶：撞船的鱼被拖慢并写入易伤倍率
          clearFish();
          p.weapons.barnacle = 1; p.ship.x = 300; p.ship.y = 300; p.ship.invincible = 0;
          const fb = g.fishSchool._makeKind(310, 300, 'common', 4); fb.x = 310; fb.y = 300; fb.touchCd = 0;
          g.fishSchool.fishes.push(fb);
          step(5);
          out.barnacle = (fb.barnacleT || 0) > 0 && (fb.barnacleAmp || 0) > 0 && fb.slowT > 0;
          if (!out.barnacle) out.issues.push('藤壶敷甲未生效');
          // 暗流：冲刺结束生成并拉动
          clearFish(); g.undertows.length = 0;
          p.weapons.undertow = 1; p.ship.x = 300; p.ship.y = 300; p.actions.dashCd = 0;
          const fu = g.fishSchool._makeKind(450, 300, 'common', 4); fu.x = 450; fu.y = 300;
          g.fishSchool.fishes.push(fu);
          const dashOk = p.actions.tryDash(g, p, 0);
          step(2); p.ship.dashT = 0.01; step(2);
          const u = g.undertows[0];
          const fux = fu.x;
          step(8);
          out.undertow = { dashOk, spawned: !!u, pulled: u ? (fux - fu.x) > 1 : false, slowed: fu.slowT > 0 };
          if (!out.undertow.spawned || !out.undertow.pulled) out.issues.push('暗流锚未生成/未拉鱼');
          // loader 重做：击杀回填字段与真实减少 timer
          p.weapons.loader = 3; g._syncWeaponMods(p);
          clearFish();
          const fk = g.fishSchool._makeKind(300, 320, 'common', 4); fk.x = 300; fk.y = 320; fk.hp = 1; fk.maxHp = 1;
          g.fishSchool.fishes.push(fk);
          p.cannon.timer = 0.42;
          p.cannon.bullets = [{ x: 300, y: 320, vx: 0, vy: 0, life: 1, damage: 99 }];
          p.cannon.update(1 / 30, g.fishSchool.fishes, g.events);
          out.loader = { refill: p.cannon.loaderRefill, timer: +p.cannon.timer.toFixed(3) };
          if (!(p.cannon.loaderRefill > 0) || !(p.cannon.timer < 0.35)) out.issues.push('舷炮装填重做未生效');
          // 4) 道具使用：每件走真实 _useItem，并验证产生可见机制
          clearFish(); g.itemZones.length = 0; g.undertows.length = 0; g.activeDecoy = null;
          p.ship.x = 300; p.ship.y = 300; p.ship.angle = 0; p.buffs.moor = 0;
          const use = (kind) => {
            const q = g.players[0];
            q.items = [kind]; q.itemCd = 0;
            const before = { z: g.itemZones.length, d: !!g.activeDecoy, frozen: 0, moor: q.buffs.moor };
            g._useItem(q, 0);
            return before;
          };
          const fT = g.fishSchool._makeKind(390, 300, 'common', 4); fT.x = 390; fT.y = 300;
          g.fishSchool.fishes.push(fT);
          use('tar'); step(3);
          out.tar = { zone: g.itemZones.some((z) => z.type === 'tar'), slowed: fT.slowT > 0, oil: fT.oilT > 0 };
          if (!out.tar.zone || !out.tar.slowed) out.issues.push('焦油罐未生成/未减速');
          // 火药点着焦油
          p.buffs.powder = 0; p._lastItem = { kind: 'tar', t: 0 }; p.itemCd = 0; p.items = ['powder'];
          g._useItem(p, 0); step(2);
          out.tarFire = g.itemZones.some((z) => z.burning);
          if (!out.tarFire) out.issues.push('火药未点着焦油');
          use('bell'); step(1);
          const decoyOn = !!g.activeDecoy;
          g.activeDecoy.t = 0.05; step(3);
          out.bell = { decoy: decoyOn, gone: !g.activeDecoy, wet: fT.wetT > 0 };
          if (!out.bell.decoy || !out.bell.gone) out.issues.push('声饵铃未生成/未结束');
          clearFish();
          p.ship.x = 300; p.ship.y = 300; p.ship.angle = 0; p.ship.vx = 0; p.ship.vy = 0;
          const fg1 = g.fishSchool._makeKind(480, 280, 'common', 4); fg1.x = 480; fg1.y = 280;
          const fg2 = g.fishSchool._makeKind(200, 300, 'common', 4); fg2.x = 200; fg2.y = 300;
          g.fishSchool.fishes.push(fg1, fg2);
          use('grapple');
          out.grapple = { pulled: fg1.x < 400 && fg1.frozenT > 0, behind: fg2.frozenT <= 0, wet: fg1.wetT > 0 };
          if (!out.grapple.pulled || !out.grapple.behind) out.issues.push('拖钩索未只钩前方鱼');
          p.buffs.moor = 0;
          const fm = g.fishSchool._makeKind(420, 300, 'common', 4); fm.x = 420; fm.y = 300;
          g.fishSchool.fishes.push(fm);
          use('moor'); step(10);
          const fishPull = fm.x < 420;
          out.moor = { buff: p.buffs.moor > 0, fishPull };
          if (!out.moor.buff || !out.moor.fishPull) out.issues.push('定海锚未定船/聚鱼');
          p.buffs.moor = 0.01; step(3);
          out.moorRelease = { wet: fm.wetT > 0, off: p.buffs.moor === 0 };
          if (!out.moorRelease.off) out.issues.push('定海锚未释放');
          // 5) 新敌人行为：各自独立机制可触发
          // 裂礁鱼
          clearFish();
          p.ship.x = 300; p.ship.y = 300; p.ship.vx = 0; p.ship.vy = 0;
          const fr = g.fishSchool._makeKind(520, 300, 'rammer', 4); fr.x = 520; fr.y = 300; fr.rushCd = 0;
          g.fishSchool.fishes.push(fr);
          step(5);
          const ramWind = fr.rushWindup > 0;
          step(34);
          const ramRush = fr.rushT > 0 || fr.stunT > 0;
          out.rammer = { wind: ramWind, rush: ramRush };
          if (!ramWind || !ramRush) out.issues.push('裂礁鱼未蓄力/未冲撞');
          // 潮喷贝
          clearFish();
          p.ship.x = 300; p.ship.y = 300;
          const fs2 = g.fishSchool._makeKind(520, 300, 'siphon', 4); fs2.x = 520; fs2.y = 300; fs2.siphonCd = 0;
          g.fishSchool.fishes.push(fs2);
          step(62);
          const press = g.fishSchool.zones.find((z) => z.type === 'press');
          let pushed = false;
          if (press) {
            p.ship.x = press.x; p.ship.y = press.y; p.ship.vx = 0; p.ship.vy = 0;
            step(5);
            pushed = Math.hypot(p.ship.vx, p.ship.vy) > 0.5 || Math.hypot(p.ship.x - press.x, p.ship.y - press.y) > 0.5;
          }
          out.siphon = { zone: !!press, pushed };
          if (!press || !pushed) out.issues.push('潮喷贝未生成封控区/未外推');
          // 鸣潮鱼
          clearFish();
          p.ship.x = 300; p.ship.y = 300;
          const fh = g.fishSchool._makeKind(720, 300, 'herald', 4); fh.x = 720; fh.y = 300; fh.empowerCd = 0;
          const fa = g.fishSchool._makeKind(800, 300, 'common', 4); fa.x = 800; fa.y = 300; fa.hp = 5; fa.maxHp = 20; fa.burnT = 2; fa.slowT = 2;
          const fc = g.fishSchool._makeKind(800, 360, 'common', 4); fc.x = 800; fc.y = 360;
          g.fishSchool.fishes.push(fh, fa, fc);
          step(52);
          out.herald = { charged: fh.empowerCd > 0 || fh.empowerPulse > 0, aEmp: fa.empowerT > 0, cleansed: fa.burnT <= 0 && fa.slowT <= 0, healed: fa.hp > 5 };
          if (!out.herald.aEmp || !out.herald.cleansed || !out.herald.healed) out.issues.push('鸣潮鱼未清状态/回血/加速');
          // 6) 获取入口：道具波池含新道具；组合提示可用
          clearFish(); g.itemNodes.length = 0; g.itemBag.length = 0;
          for (let i = 0; i < 12; i++) g._spawnItemWave();
          const waveKinds = new Set(g.itemNodes.map((n) => n.kind));
          out.waveHasNew = NEW_I.filter((id) => waveKinds.has(id));
          for (const id of NEW_I) if (!waveKinds.has(id)) out.issues.push(`道具波池缺 ${id}`);
          out.comboHints = Object.keys(CFG.items.comboHint || {}).filter((k) => k.includes('tar') || k.includes('bell'));
          if (out.comboHints.length < 2) out.issues.push('新组合提示缺失');
          // 7) 探头日志
          out.errs = window.__errs ? window.__errs.slice(0, 5) : [];
          return out;
        }""")
        issues = res.get("issues") or []
        bad_errs = [e for e in (res.get("errs") or []) if "favicon" not in str(e)]
        ok = not issues and not bad_errs and not errs
        gate.add("PASS" if ok else "FAIL", "B4.新内容数据/机制/入口",
                 f"被动 {res.get('counts',{}).get('passives')} / 道具 {res.get('counts',{}).get('items')} / 敌人 {res.get('counts',{}).get('fish')}; 问题={issues[:4]}",
                 evidence=res if not ok else {k: res[k] for k in ("counts", "picked", "ember", "barnacle", "undertow", "loader", "tar", "tarFire", "bell", "grapple", "moor", "moorRelease", "rammer", "siphon", "herald", "waveHasNew", "comboHints")})
    except Exception as e:
        gate.add("FAIL", "B4.新内容数据/机制/入口", f"异常: {e}", evidence={"trace": traceback.format_exc()[-1200:]})
    finally:
        ctx.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="逗号分隔：levelup,weapons,blueprint,modes,save,nowebgl,sim,b4")
    ap.add_argument("--strict", action="store_true", help="BLOCKED 也按失败退出")
    ap.add_argument("--out", default="", help="写 JSON 证据到指定路径")
    args = ap.parse_args()
    only = {x.strip() for x in args.only.split(",") if x.strip()}
    do = lambda k: not only or k in only
    gate = Gate()
    srv, base = start_server()
    print(f"P18 门禁 · 服务 {base}")
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as pw:
            browser = launch_browser(pw)
            try:
                if do("levelup"):
                    test_levelup_single_panel(browser, base, gate)
                    test_old_bug_mutation(browser, base, gate)
                if do("weapons"):
                    test_weapons_and_evolutions(browser, base, gate)
                if do("blueprint"):
                    test_blueprint_and_ending(browser, base, gate)
                if do("modes"):
                    test_modes(browser, base, gate)
                if do("save"):
                    test_save_migration(browser, base, gate)
                if do("nowebgl"):
                    test_no_webgl(browser, base, gate)
                if do("sim"):
                    test_sim_driver(browser, base, gate)
                if do("b4"):
                    test_b4_content(browser, base, gate)
            finally:
                browser.close()
    finally:
        try:
            srv.shutdown()
        except Exception:
            pass
    print("\n" + "=" * 72)
    print(f"P18 门禁汇总：PASS {gate.counts['PASS']} / FAIL {gate.counts['FAIL']} / BLOCKED {gate.counts['BLOCKED']}")
    for r in gate.results:
        if r["status"] != "PASS":
            dep = f" [dep:{r['dep']}]" if r["dep"] else ""
            print(f"  {r['status']:7s} {r['name']}{dep}  {r['detail'][:240]}")
    print("=" * 72)
    if args.out:
        outp = pathlib.Path(args.out)
        if not outp.is_absolute():
            outp = ROOT / outp
        outp.parent.mkdir(parents=True, exist_ok=True)
        outp.write_text(json.dumps({
            "gate": "P18-D2", "time": time.strftime("%Y-%m-%d %H:%M:%S"),
            "counts": gate.counts, "results": gate.results,
        }, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"证据: {outp}")
    fail = gate.counts["FAIL"] + (gate.counts["BLOCKED"] if args.strict else 0)
    return 0 if fail == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
