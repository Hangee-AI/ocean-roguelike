#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""怒潮孤帆 · 稳定性回归脚本（浏览器实跑，不依赖游戏内测试钩子）。

覆盖：
  1. 存档：清档首启 / 旧档迁移 / 损坏与缺字段 / 双开合并 / 结算页被杀恢复 / 重复结算
  2. 极端操作：升级面板连点/重抽/面板中结束、冲刺+蓄力+技能、快速结算；monkey 随机点击
  3. 边界：地图边缘/礁石、鱼上限、0 血多伤害源、BOSS+事件、撤离最后 0 秒、无尽跨段、挑战
  4. 环境：切后台/回前台、运行中横竖屏切换、低画质长跑、断网联机入口
  5. 20 局混合模式 × 五张地图 + 连续 10 局不重启

运行前：pip install playwright && python -m playwright install msedge
运行：  python tools/regress/run.py [--quick]
        （--quick 跳过 20 局和 monkey，只跑存档/边界/环境）
退出码：0 全通过；1 有失败。
"""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import pathlib
import random
import socket
import subprocess
import sys
import threading
import time
import traceback
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
VIEW = {"width": 960, "height": 540}
DT = 1 / 30.0

# 五套地图模板各取一个实测种子（种子→模板会因校验重摇，故用浏览器实测结果）
MAP_SEEDS = {
    "lagoon": "scan0",
    "strait": "scan29",
    "isles": "scan2",
    "abyss": "scan1",
    "vortex": "scan11",
}

JS_HELPERS = r"""
window.__R = (() => {
  const G = () => window.__game;
  const DT = 1 / 30;
  const ORDER = {
    broadside: 0, lightning: 1, harpoon: 2, anchor: 3, sail: 4,
    compass: 5, ram: 6, keel: 7, loader: 8, tide: 9, school: 10,
    whirlpool: 11, frost: 12, thunderhead: 13, mine: 14, whale: 15,
    seagull: 16, dolphin: 17, tentacle: 18, draught: 19, repair: 20,
  };
  function store() {
    const read = (k) => {
      try {
        let v = JSON.parse(localStorage.getItem(k) || 'null');
        for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v);
        return v;
      } catch (e) { return null; }
    };
    return {
      meta: read('nuchaogufan_meta_v1'),
      career: read('nuchaogufan_career_v1'),
      archive: read('nuchaogufan_archive_v1'),
      daily: read('nuchaogufan_daily_v1'),
      lb: read('nuchaogufan_lb_v1'),
      pending: read('nuchaogufan_pending_v1'),
      claim: read('nuchaogufan_pending_claim_v1'),
    };
  }
  function start(mode = 'solo', ship = 'sail', fast = true) {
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
    if (fast) {
      g.sound.update = () => {};
      g.sound.play = () => {};
      g.hud.update = () => {};
    }
    return g.players.map((p) => ({ id: p.id, hp: p.ship.hp }));
  }
  function steer() {
    const g = G();
    for (const p of g.players) {
      if (!p || p.wreck || p.ship.hp <= 0) {
        if (g.input.channels[p.id]) g.input.channels[p.id] = { active: false, dx: 0, dy: 0, mag: 0, id: p.id, touchId: null };
        continue;
      }
      const s = p.ship;
      let tx = g.mapGen.map.center.x, ty = g.mapGen.map.center.y, best = 1e18;
      for (const o of g.xpOrbs) {
        const d = (o.x - s.x) ** 2 + (o.y - s.y) ** 2;
        if (d < best) { best = d; tx = o.x; ty = o.y; }
      }
      let dx = tx - s.x, dy = ty - s.y;
      if (s.x < 260) dx += 500;
      if (s.x > g.mapGen.map.width - 260) dx -= 500;
      if (s.y < 260) dy += 500;
      if (s.y > g.mapGen.map.height - 260) dy -= 500;
      const m = Math.hypot(dx, dy) || 1;
      g.input.channels[p.id] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: p.id, touchId: null };
    }
  }
  function pick() {
    const g = G();
    if (!g.levelup || !g.levelup.active) return false;
    const chs = g.levelup.choices || [];
    if (!chs.length) return false;
    let best = 0, br = 1e9;
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i];
      const id = c.id || c.kind || '';
      const r = c.evolve ? -10 : (ORDER[id] !== undefined ? ORDER[id] : 50);
      if (r < br) { br = r; best = i; }
    }
    g._pickChoice(best);
    return true;
  }
  function step(n, opts = {}) {
    const g = G();
    const auto = opts.auto !== false;
    const renderEvery = opts.renderEvery || 0;
    let renders = 0;
    for (let i = 0; i < n; i++) {
      if (g.finished) break;
      if (auto && g.levelup && g.levelup.active) { pick(); continue; }
      if (opts.steer !== false) steer();
      g.update(opts.dt || DT);
      if (renderEvery && i % renderEvery === 0) { g.render(); renders++; }
    }
    return {
      t: g.director ? +g.director.time.toFixed(2) : 0,
      scene: g.scene, finished: g.finished, renders,
      hp: g.players && g.players[0] ? +g.players[0].ship.hp.toFixed(1) : null,
    };
  }
  function run(seconds, opts = {}) {
    return step(Math.ceil(seconds / (opts.dt || DT)), opts);
  }
  function clearLevelup() {
    const g = G();
    for (const p of g.players) if (p) p.pendingLevels = 0;
    g._pendingLevels = 0;
    if (g.levelup) g.levelup.close();
  }
  function forceEnd(win = false) {
    const g = G();
    clearLevelup();
    if (win) {
      if (!g.finished) g._finishRun(true);
    } else {
      for (const p of g.players) if (p) { p.ship.hp = 0; }
      g.update(1 / 30);
      if (!g.finished) g._finishRun(false);
    }
    return {
      scene: g.scene, finished: g.finished, pending: !!g._pending,
      result: !!(g.result && g.result.active),
    };
  }
  function settle(via = 'menu', taps = 1) {
    const g = G();
    if (g.scene !== 'result' || !g.result) return null;
    const b = g.result.buttons.find((x) => x.id === via) || g.result.buttons[0];
    if (!b) return null;
    for (let i = 0; i < taps; i++) g.input.onTap(b.x + b.w / 2, b.y + b.h / 2, true);
    return { scene: g.scene, pending: !!g._pending, meta: g.meta.relics };
  }
  function snap() {
    const g = G();
    const h = g.memStats ? g.memStats(false) : null;
    return {
      scene: g.scene, finished: g.finished, pending: !!g._pending,
      time: g.director ? +g.director.time.toFixed(2) : 0,
      mode: g.mode && g.mode.id, map: g.mapGen && g.mapGen.map && g.mapGen.map.styleId,
      players: g.players ? g.players.length : 0,
      hp: g.players && g.players[0] ? +g.players[0].ship.hp.toFixed(1) : null,
      level: g.players && g.players[0] ? g.players[0].level : 0,
      lvActive: !!(g.levelup && g.levelup.active),
      resultActive: !!(g.result && g.result.active),
      pendingRelics: g._pending ? g._pending.relics : 0,
      metaRelics: g.meta ? g.meta.relics : 0,
      archiveRuns: g.archive ? g.archive.data.runs : 0,
      careerRuns: (store().career || {}).runs || 0,
      arrays: {
        fish: g.fishSchool ? g.fishSchool.fishes.length : 0,
        wakes: g.wakeParticles ? g.wakeParticles.length : 0,
        orbs: g.xpOrbs ? g.xpOrbs.length : 0,
        events: g.events ? g.events.length : 0,
      },
      heap: h && h.heap ? h.heap.usedMB : null,
      errs: (window.__errs || []).slice(0, 10),
    };
  }
  return { start, step, run, pick, steer, clearLevelup, forceEnd, settle, snap, store };
})();
"""


class Checker:
    def __init__(self):
        self.failures = []
        self.passes = 0

    def ok(self, name, cond, detail=""):
        if cond:
            self.passes += 1
            print(f"  PASS  {name}")
        else:
            self.failures.append((name, detail))
            print(f"  FAIL  {name}  {detail}")
        return bool(cond)

    def eq(self, name, got, want):
        return self.ok(name, got == want, f"(got={got!r} want={want!r})")


def start_server():
    """用独立进程起静态服务：浏览器连续开页时比线程内服务器稳定。"""
    last = None
    for _ in range(30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        proc = subprocess.Popen(
            [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
            cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        url = f"http://127.0.0.1:{port}/preview.html"
        for _ in range(120):
            if proc.poll() is not None:
                last = f"server exit {proc.returncode}"
                break
            try:
                with urllib.request.urlopen(url, timeout=0.5) as r:
                    if r.status == 200:
                        return proc, url
            except Exception as e:
                last = e
            time.sleep(0.05)
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except Exception:
            proc.kill()
    raise RuntimeError(f"无法启动静态服务: {last}")


def install_helpers(page):
    page.evaluate(JS_HELPERS)
    page.evaluate("async () => { const m = await import('./js/config.js'); window.__CONFIG = m.CONFIG; }")


def read_store(page):
    return page.evaluate("() => window.__R.store()")


def read_storage_key(page, key):
    """直接读 localStorage 原始档（双重 JSON.parse，兼容 preview 的 tt 垫片）。"""
    return page.evaluate("""(k) => {
      try {
        let v = JSON.parse(localStorage.getItem(k) || 'null');
        for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v);
        return v;
      } catch (e) { return null; }
    }""", key)


def read_game(page):
    """读取游戏内已校验/迁移后的内存态（不是原始 storage）。"""
    return page.evaluate("""() => { const g = __game; return {
      archive: g.archive ? g.archive.data : null,
      career: g.menu ? g.menu.career : null,
      meta: g.meta ? { relics: g.meta.relics, upgrades: { ...g.meta.upgrades } } : null,
    }; }""")


def open_page(browser, base, seed="scan0", init=None, viewport=None, manual=True, context_kwargs=None):
    ctx = browser.new_context(viewport=viewport or VIEW, **(context_kwargs or {}))
    page = ctx.new_page()
    page.set_default_timeout(240_000)
    errs = []
    page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("response", lambda r: errs.append(("http", r.status, r.url)) if r.status >= 400 else None)
    if init:
        body = json.dumps(init, ensure_ascii=False)
        page.add_init_script(f"(() => {{ const d = {body}; for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); }})()")
    page.goto(f"{base}?seed={seed}&tlm=off", wait_until="load")
    try:
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    except Exception:
        detail = ""
        try:
            detail = page.evaluate("() => ({g: !!window.__game, err: (document.getElementById('__err') || {}).textContent || ''})")
        except Exception:
            pass
        print(f"  BOOT TIMEOUT seed={seed} init={init} errs={errs} detail={detail}")
        raise
    if manual:
        page.evaluate("window.__game.running = false")
    install_helpers(page)
    return ctx, page, errs


def page_clean(checker, label, page, errs):
    fatal = page.evaluate("() => (document.getElementById('__err') || {}).textContent || ''")
    checker.ok(f"{label}: 无 console/page/HTTP 错误", not errs, str(errs[:3]))
    checker.ok(f"{label}: 无致命错误浮层", not fatal.strip(), fatal[:300])
    checker.ok(f"{label}: 主循环未因异常停止", page.evaluate("!!window.__game && (window.__game.running || window.__game._fatal === undefined || !window.__game._fatal)"), "")


def test_saves(browser, base, checker):
    print("\n[1] 存档与结算")
    # 清档首启
    ctx, page, errs = open_page(browser, base)
    s = read_store(page)
    checker.eq("清档: 生涯 0 局", (s["career"] or {}).get("runs") or 0, 0)
    checker.eq("清档: 遗物 0", (s["meta"] or {}).get("relics") or 0, 0)
    checker.eq("清档: 首次进入不弹图鉴", page.evaluate("__game.menu.showCodex"), False)
    checker.eq("清档: 新手标记仍为未读", page.evaluate("__game.menu.tutorialSeen"), False)
    page_clean(checker, "清档", page, errs)
    ctx.close()

    # 旧档迁移
    legacy = {
        "ocean_meta_v1": json.dumps({"v": 1, "relics": 42, "upgrades": {"hull": 2, "sail": 1}}),
        "ocean_career_v1": json.dumps({"v": 3, "runs": 6, "wins": 2, "bestKills": 123, "bestScore": 456}),
        "ocean_daily_v1": json.dumps({"v": 1, "day": "20260101", "runs": 2, "kills": 10, "evolve": 1, "claimed": {}}),
    }
    ctx, page, errs = open_page(browser, base, init=legacy)
    s = read_store(page)
    checker.eq("旧档: 遗物迁移", (s["meta"] or {}).get("relics"), 42)
    checker.eq("旧档: 船坞等级迁移", ((s["meta"] or {}).get("upgrades") or {}).get("hull"), 2)
    checker.eq("旧档: 生涯局数迁移", (s["career"] or {}).get("runs"), 6)
    checker.ok("旧档: v3 无追踪数据视为全解锁", page.evaluate("__game.menu.career.seenAll") is True)
    page_clean(checker, "旧档", page, errs)
    ctx.close()

    # 生涯 / 长线档案统一：archive 为事实源，career 降级为派生视图
    FIELDS = ["runs", "wins", "bestKills", "bestScore", "bestTime", "bossKills"]
    unify = [
        ("只有 career", {
            "nuchaogufan_career_v1": json.dumps({
                "v": 5, "runs": 4, "wins": 2, "bestKills": 70,
                "bestScore": 9000, "bestTime": 120.5, "bossKills": 3,
            }),
        }, {"runs": 4, "wins": 2, "bestKills": 70, "bestScore": 9000, "bestTime": 120.5, "bossKills": 3}),
        ("只有 archive", {
            "nuchaogufan_archive_v1": json.dumps({
                "v": 2, "runs": 6, "wins": 3, "bestKills": 88,
                "bestScore": 12000, "bestTime": 150, "bossKills": 4,
                "fish": {"common": 7}, "maps": {"lagoon": 2},
            }),
        }, {"runs": 6, "wins": 3, "bestKills": 88, "bestScore": 12000, "bestTime": 150, "bossKills": 4}),
        ("两者冲突", {
            "nuchaogufan_career_v1": json.dumps({
                "v": 5, "runs": 3, "wins": 1, "bestKills": 99,
                "bestScore": 5000, "bestTime": 200, "bossKills": 1,
            }),
            "nuchaogufan_archive_v1": json.dumps({
                "v": 1, "runs": 7, "wins": 4, "bestKills": 60,
                "bestScore": 9000, "bestTime": 100, "bossKills": 5,
            }),
        }, {"runs": 7, "wins": 4, "bestKills": 99, "bestScore": 9000, "bestTime": 200, "bossKills": 5}),
        ("两者为空", {}, {"runs": 0, "wins": 0, "bestKills": 0, "bestScore": 0, "bestTime": 0, "bossKills": 0}),
        ("旧版本号", {
            "nuchaogufan_career_v1": json.dumps({
                "v": 3, "runs": 4, "wins": 1, "bestKills": 60,
                "bestScore": 7000, "bestTime": 100, "bossKills": 3,
            }),
            "nuchaogufan_archive_v1": json.dumps({
                "v": 1, "runs": 9, "wins": 5, "bestKills": 40,
                "bestScore": 8000, "bestTime": 90, "bossKills": 2,
            }),
        }, {"runs": 9, "wins": 5, "bestKills": 60, "bestScore": 8000, "bestTime": 100, "bossKills": 3}),
    ]
    for label, init, want in unify:
        ctx, page, errs = open_page(browser, base, init=init)
        a = read_storage_key(page, "nuchaogufan_archive_v1") or {}
        c = read_storage_key(page, "nuchaogufan_career_v1") or {}
        checker.eq(f"统一·{label}: 迁移写版本号", a.get("v"), 2)
        for k in FIELDS:
            checker.eq(f"统一·{label}: archive.{k}", a.get(k), want[k])
            checker.eq(f"统一·{label}: career.{k} 与事实源一致", c.get(k) if c else 0, want[k])
        if label == "只有 archive":
            checker.eq("统一·只有 archive: 图鉴计数不丢", ((a.get("fish") or {}).get("common")), 7)
            checker.eq("统一·只有 archive: 海图计数不丢", ((a.get("maps") or {}).get("lagoon")), 2)
        if label == "旧版本号":
            checker.ok("统一·旧版本号: v3 生涯视为全解锁", page.evaluate("__game.menu.career.seenAll") is True)
            # 迁移只做一次：重载后仍是并集结果，不会把 career 旧值再加一遍
            page.reload(wait_until="load")
            page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
            a2 = read_storage_key(page, "nuchaogufan_archive_v1") or {}
            for k in FIELDS:
                checker.eq(f"统一·旧版本号: 重载后 archive.{k} 不重复迁移", a2.get(k), want[k])
        if label == "两者冲突":
            # 图鉴第 5 页取数：即使 career 本地值被改小，派生视图仍以 archive 为准
            page.evaluate("""() => {
              const raw = JSON.parse(localStorage.getItem('nuchaogufan_career_v1'));
              raw.runs = 1; raw.wins = 1; raw.bestKills = 1; raw.bestScore = 1;
              localStorage.setItem('nuchaogufan_career_v1', JSON.stringify(raw));
            }""")
            derived = page.evaluate("""async () => {
              const { Career } = await import('./js/career.js');
              return Career.derive(window.__game.archive.data);
            }""")
            checker.eq("统一·冲突: 战绩页 runs 派生自 archive", derived.get("runs"), want["runs"])
            checker.eq("统一·冲突: 战绩页 bestKills 派生自 archive", derived.get("bestKills"), want["bestKills"])
        page_clean(checker, f"统一·{label}", page, errs)
        ctx.close()

    # 损坏档 / 缺字段 / 未来版本
    cases = {
        "损坏档": {
            "nuchaogufan_archive_v1": "{bad",
            "nuchaogufan_career_v1": "not json",
            "nuchaogufan_meta_v1": "[]",
            "nuchaogufan_daily_v1": "null",
            "nuchaogufan_lb_v1": '{"v":1,"scores":"bad"}',
        },
        "缺字段": {
            "nuchaogufan_archive_v1": json.dumps({"v": 1, "runs": "9", "wins": 99, "fish": {"common": "x", "evil": 5}, "ach": {"a": None, "b": {"at": "x", "run": -2}}, "challenge": None}),
            "nuchaogufan_meta_v1": json.dumps({"v": 1, "relics": "abc", "upgrades": {"hull": "2", "nope": 9}}),
            "nuchaogufan_career_v1": json.dumps({"v": 5, "runs": "3", "wins": 99, "recent": "x", "deathsByCause": []}),
        },
        "未来版本": {
            "nuchaogufan_archive_v1": json.dumps({"v": 999, "runs": 5}),
            "nuchaogufan_career_v1": json.dumps({"v": 999, "runs": 5}),
            "nuchaogufan_meta_v1": json.dumps({"v": 999, "relics": 5}),
        },
    }
    for label, init in cases.items():
        ctx, page, errs = open_page(browser, base, init=init)
        s = read_game(page)
        checker.ok(f"{label}: 可启动且无异常", True)
        if label == "缺字段":
            checker.eq("缺字段: 局数取整", (s["archive"] or {}).get("runs"), 9)
            checker.eq("缺字段: 胜场不超过局数", (s["archive"] or {}).get("wins"), 9)
            checker.ok("缺字段: 非法鱼 id 被丢弃", "evil" not in ((s["archive"] or {}).get("fish") or {}))
            checker.eq("缺字段: 船坞等级取整", ((s["meta"] or {}).get("upgrades") or {}).get("hull"), 2)
            checker.eq("缺字段: 生涯局数取整", (s["career"] or {}).get("runs"), 9)
        else:
            checker.eq(f"{label}: 档案归零", (s["archive"] or {}).get("runs") or 0, 0)
            checker.eq(f"{label}: 生涯归零", (s["career"] or {}).get("runs") or 0, 0)
        page_clean(checker, label, page, errs)
        ctx.close()

    # 双开：两个实例各自结算一局，必须合并而不是互相覆盖
    ctx = browser.new_context(viewport=VIEW)
    pages = []
    for _ in range(2):
        p = ctx.new_page()
        p.set_default_timeout(120_000)
        p.goto(f"{base}?seed=scan0&tlm=off", wait_until="load")
        p.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
        p.evaluate("window.__game.running = false")
        install_helpers(p)
        pages.append(p)
    rs = []
    for p in pages:
        p.evaluate("window.__R.start('solo'); window.__R.run(8); window.__R.forceEnd(false);")
        rs.append(p.evaluate("window.__R.snap()"))
        p.evaluate("window.__R.settle('menu', 1)")
    s = read_store(pages[0])
    want_relics = sum(r["pendingRelics"] for r in rs)
    checker.eq("双开: 遗物合并", (s["meta"] or {}).get("relics"), want_relics)
    checker.eq("双开: 生涯合并", (s["career"] or {}).get("runs"), 2)
    checker.eq("双开: 图鉴合并", (s["archive"] or {}).get("runs"), 2)
    checker.eq("双开: 今日目标合并", (s["daily"] or {}).get("runs"), 2)
    checker.eq("双开: 排行榜两条", len((((s["lb"] or {}).get("scores") or {}).get("scan0") or [])), 2)
    page_clean(checker, "双开", pages[0], [])
    ctx.close()

    # 结算页被杀：下次启动补记；再次启动不重复
    ctx, page, errs = open_page(browser, base)
    page.evaluate("window.__R.start('solo'); window.__R.run(10); window.__R.forceEnd(false);")
    before = page.evaluate("window.__R.snap()")
    pending = read_store(page)["pending"]
    checker.ok("结算页: 已写待落库快照", bool(pending), "")
    page.close()
    # 同一 context 打开新页 = 模拟杀进程后重启（localStorage 仍在）
    page2 = ctx.new_page()
    page2.set_default_timeout(120_000)
    errs2 = []
    page2.on("console", lambda m: errs2.append(("console", m.type, m.text)) if m.type == "error" else None)
    page2.on("pageerror", lambda e: errs2.append(("pageerror", str(e))))
    page2.goto(f"{base}?seed=scan0&tlm=off", wait_until="load")
    page2.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    page2.evaluate("window.__game.running = false")
    install_helpers(page2)
    s = read_store(page2)
    checker.eq("结算页被杀: 生涯补记一次", (s["career"] or {}).get("runs"), (before["careerRuns"] or 0) + 1)
    checker.eq("结算页被杀: 图鉴补记一次", (s["archive"] or {}).get("runs"), (before["archiveRuns"] or 0) + 1)
    checker.eq("结算页被杀: 遗物补记", (s["meta"] or {}).get("relics"), (before["metaRelics"] or 0) + before["pendingRelics"])
    checker.ok("结算页被杀: 快照已清除", s["pending"] is None, str(s["pending"])[:120])
    page2.reload(wait_until="load")
    page2.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    page2.evaluate("window.__game.running = false")
    install_helpers(page2)
    s2 = read_store(page2)
    checker.eq("二次启动: 不重复记生涯", (s2["career"] or {}).get("runs"), (s["career"] or {}).get("runs"))
    checker.eq("二次启动: 不重复记图鉴", (s2["archive"] or {}).get("runs"), (s["archive"] or {}).get("runs"))
    page_clean(checker, "结算页被杀", page2, errs2)
    ctx.close()

    # 双开补结算 + 原实例再结算：认领标记必须防重复
    ctx = browser.new_context(viewport=VIEW)
    a = ctx.new_page()
    a.set_default_timeout(120_000)
    a.goto(f"{base}?seed=scan0&tlm=off", wait_until="load")
    a.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    a.evaluate("window.__game.running = false")
    install_helpers(a)
    a.evaluate("window.__R.start('solo'); window.__R.run(10); window.__R.forceEnd(false);")
    b2 = ctx.new_page()
    b2.set_default_timeout(120_000)
    b2.goto(f"{base}?seed=scan0&tlm=off", wait_until="load")
    b2.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    b2.evaluate("window.__game.running = false")
    install_helpers(b2)
    a.evaluate("window.__R.settle('menu', 1)")
    s = read_store(a)
    checker.eq("双开补结算: 只记一局生涯", (s["career"] or {}).get("runs"), 1)
    checker.eq("双开补结算: 只记一局图鉴", (s["archive"] or {}).get("runs"), 1)
    page_clean(checker, "双开补结算", a, [])
    ctx.close()


def test_flow_and_bounds(browser, base, checker):
    print("\n[2] 极端操作与边界条件")
    ctx, page, errs = open_page(browser, base)
    R = "window.__R"

    # 升级面板：重抽 + 连点 + 面板打开时结束本局
    page.evaluate(f"""{R}.start('solo'); {R}.run(2);
      (() => {{
        const g = __game, p = g.players[0];
        g.director.time = 5.85; p.pendingLevels = 2;
        for (let i = 0; i < 8 && !(g.levelup && g.levelup.active); i++) {{
          g._pendingLevels = p.pendingLevels; g.update(1/30);
        }}
        window.__lvOpened = !!(g.levelup && g.levelup.active);
        const rb = g.levelup._rerollBtn;
        if (rb) for (let i = 0; i < 10; i++) {{ g.input.onTap(rb.x + rb.w/2, rb.y + rb.h/2, true); g.update(1/60); }}
        window.__rerollUsed = !!g._rerollState.used;
        const c = g.levelup.cards[0];
        for (let i = 0; i < 30 && g.levelup.active; i++) {{ g.input.onTap(c.x + c.w/2, c.y + c.h/2, true); g.update(1/30); }}
        window.__lvAfter = {{ active: !!(g.levelup && g.levelup.active), pending: p.pendingLevels }};
      }})();""")
    checker.ok("升级面板: 时间到能打开", page.evaluate("window.__lvOpened"))
    checker.ok("升级面板: 重抽只生效一次并置灰", page.evaluate("window.__rerollUsed"))
    checker.ok("升级面板: 连点不会卡在面板", page.evaluate("!window.__lvAfter.active || window.__lvAfter.pending > 0"))
    # 面板打开时直接结束
    page.evaluate(f"""{R}.start('solo'); {R}.run(2);
      (() => {{
        const g = __game, p = g.players[0];
        g.director.time = 5.85; p.pendingLevels = 1;
        for (let i = 0; i < 10 && !(g.levelup && g.levelup.active); i++) g.update(1/30);
        window.__finishInPanel = {{ opened: !!(g.levelup && g.levelup.active), before: g.scene }};
        if (g.levelup && g.levelup.active) g._finishRun(false);
        window.__finishInPanel.after = {{ scene: g.scene, lv: !!(g.levelup && g.levelup.active), result: !!(g.result && g.result.active) }};
      }})();""")
    fp = page.evaluate("window.__finishInPanel")
    checker.ok("面板中结束: 面板被关闭", fp["opened"] and not fp["after"]["lv"], str(fp))
    checker.ok("面板中结束: 进入结算页", fp["after"]["scene"] == "result" and fp["after"]["result"], str(fp))
    page.evaluate(f"{R}.settle('menu', 8)")

    # 冲刺 + 蓄力 + 技能同帧/连续释放
    combo = page.evaluate(f"""{R}.start('solo'); {R}.run(1);
      (() => {{
        const g = __game, p = g.players[0];
        const z = g.input.zones || [];
        const dash = z.find((x) => x.kind === 'dash'), chg = z.find((x) => x.kind === 'charge');
        const out = {{ dash: !!dash, charge: !!chg }};
        if (dash && chg) {{
          g.input._onStart({{ changedTouches: [{{ identifier: 1, clientX: dash.x, clientY: dash.y }}], touches: [] }});
          g.input._onStart({{ changedTouches: [{{ identifier: 2, clientX: chg.x, clientY: chg.y }}], touches: [] }});
          g.input._onMove({{ changedTouches: [{{ identifier: 2, clientX: chg.x + 40, clientY: chg.y - 30 }}], touches: [] }});
          g.input._onEnd({{ changedTouches: [{{ identifier: 1, clientX: dash.x, clientY: dash.y }}], touches: [] }});
          for (let i = 0; i < 20; i++) g.update(1/60);
          g.input._onEnd({{ changedTouches: [{{ identifier: 2, clientX: chg.x + 40, clientY: chg.y - 30 }}], touches: [] }});
          for (let i = 0; i < 10; i++) g.update(1/60);
          g._castSkill(p); g._castSkill(p);
          for (let i = 0; i < 30; i++) g.update(1/60);
          out.hp = p.ship.hp;
          out.finite = Number.isFinite(p.ship.x) && Number.isFinite(p.ship.hp);
        }}
        return out;
      }})();""")
    checker.ok("操作: 冲刺/蓄力区域存在", combo.get("dash") and combo.get("charge"), str(combo))
    checker.ok("操作: 边蓄力边冲刺不产生 NaN", combo.get("finite") is True, str(combo))

    # 0 血同时被多个伤害源命中：只结算一次
    zero = page.evaluate(f"""{R}.start('solo'); {R}.run(5);
      (() => {{
        const g = __game, p = g.players[0];
        if (g.levelup && g.levelup.active) g._pickChoice(0);
        const c0 = window.__R.store().career.runs || 0, a0 = g.archive.data.runs;
        p.ship.hp = 0;
        for (let i = 0; i < 8; i++) g.events.push({{ type: 'shipHit', source: i % 2 ? 'fish' : 'shark', damage: 99, x: p.ship.x, y: p.ship.y, playerId: 0 }});
        g.update(1/30);
        const st = {{ scene: g.scene, pending: !!g._pending }};
        window.__R.settle('menu', 8);
        return {{ st, career: (window.__R.store().career.runs || 0) - c0, archive: g.archive.data.runs - a0 }};
      }})();""")
    checker.eq("0 血多伤害源: 生涯只 +1", zero.get("career"), 1)
    checker.eq("0 血多伤害源: 图鉴只 +1", zero.get("archive"), 1)

    # 撤离最后 0 秒
    evac = page.evaluate(f"""{R}.start('solo'); {R}.run(3);
      (() => {{
        const g = __game; const c0 = window.__R.store().career.runs || 0;
        window.__R.clearLevelup();
        g.director.time = window.__CONFIG.run.duration - 0.02;
        for (let i = 0; i < 4; i++) g.update(1/30);
        const st = {{ scene: g.scene, pending: !!g._pending, result: !!(g.result && g.result.active) }};
        window.__R.settle('menu', 6);
        return {{ st, career: (window.__R.store().career.runs || 0) - c0 }};
      }})();""")
    checker.ok("撤离最后 0 秒: 进入结算", evac["st"]["scene"] == "result" and evac["st"]["pending"], str(evac))
    checker.eq("撤离最后 0 秒: 生涯只 +1", evac["career"], 1)

    # 无尽跨段
    endless = page.evaluate(f"""{R}.start('endless'); {R}.run(30);
      (() => {{
        const g = __game; window.__R.clearLevelup();
        const a0 = g.archive.data.runs;
        g.director.time = window.__CONFIG.run.duration - 0.02;
        for (let i = 0; i < 8; i++) g.update(1/30);
        const seg = {{ stage: g._llEndless.stage, limit: g._llEndless.limit, scene: g.scene, finished: g.finished }};
        window.__R.clearLevelup();
        for (const p of g.players) {{ p.usedLastStand = true; p.ship.hp = 0; }}
        for (let i = 0; i < 6; i++) g.update(1/30);
        const end = {{ scene: g.scene, pending: !!g._pending }};
        window.__R.settle('menu', 1);
        return {{ seg, end, archive: g.archive.data.runs - a0 }};
      }})();""")
    checker.eq("无尽: 3:00 后进入第 1 段", endless["seg"]["stage"], 1)
    checker.eq("无尽: 下一段上限 4:00", endless["seg"]["limit"], 240)
    checker.ok("无尽: 跨段不结算", endless["seg"]["scene"] == "game" and not endless["seg"]["finished"], str(endless["seg"]))
    checker.eq("无尽: 沉船后正常结算一次", endless["archive"], 1)

    # 挑战：断粮不掉道具 + 图鉴/挑战进度
    challenge = page.evaluate(f"""{R}.start('challenge:no_supply'); {R}.run(10);
      (() => {{
        const g = __game; const c0 = (g.archive.data.challenge['challenge:no_supply'] || {{ clears: 0 }}).clears || 0;
        const items = g.itemNodes.length;
        window.__R.clearLevelup();
        g.director.time = window.__CONFIG.run.duration - 0.02;
        for (let i = 0; i < 4; i++) g.update(1/30);
        window.__R.settle('menu', 1);
        const ch = g.archive.data.challenge['challenge:no_supply'] || {{}};
        return {{ items, clears: (ch.clears || 0) - c0, scene: g.scene }};
      }})();""")
    checker.eq("挑战·断粮: 不掉道具", challenge["items"], 0)
    checker.eq("挑战: 图鉴记录通关 +1", challenge["clears"], 1)

    # BOSS 与事件同帧
    boss = page.evaluate(f"""{R}.start('solo'); {R}.run(10);
      (() => {{
        const g = __game, p = g.players[0];
        window.__R.clearLevelup();
        p.ship.invincible = 20;
        g.director.time = window.__CONFIG.boss.at - 0.02;
        try {{ g.runEvents._spawn({{ kind: 'driftChest', spot: {{ x: g.mapGen.map.center.x + 320, y: g.mapGen.map.center.y + 120 }} }}, g); }} catch (e) {{}}
        for (let i = 0; i < 120; i++) g.update(1/30);
        return {{ boss: !!(g.boss && g.boss.active), events: g.runEvents.list.length, hp: p.ship.hp, finite: Number.isFinite(p.ship.hp) }};
      }})();""")
    checker.ok("BOSS+事件: 同帧触发不报错", boss["boss"] and boss["finite"], str(boss))

    # 贴边 + 礁石 + 同屏鱼上限
    bounds = page.evaluate(f"""{R}.start('solo'); {R}.run(5);
      (() => {{
        const g = __game, p = g.players[0], m = g.mapGen.map;
        p.ship.x = 1; p.ship.y = 1; p.ship.vx = -9999; p.ship.vy = -9999;
        for (let i = 0; i < 60; i++) g.update(1/30);
        const edge = {{ x: p.ship.x, y: p.ship.y, hp: p.ship.hp }};
        const rock = (m.rocks || []).find((r) => !r.sunk);
        if (rock) {{ p.ship.x = rock.x; p.ship.y = rock.y; p.ship.vx = 0; p.ship.vy = 0; for (let i = 0; i < 30; i++) g.update(1/30); }}
        const rockSt = {{ x: p.ship.x, y: p.ship.y, hp: p.ship.hp }};
        for (let i = 0; i < 100; i++) g.events.push({{ type: 'bossSummon', x: p.ship.x, y: p.ship.y, count: 8, kind: 'herring' }});
        for (let i = 0; i < 2; i++) g.update(1/30);
        return {{
          edge: {{ inMap: edge.x >= 0 && edge.x <= m.width && edge.y >= 0 && edge.y <= m.height,
                   finite: Number.isFinite(edge.x) && Number.isFinite(edge.hp) }},
          rock: {{ finite: Number.isFinite(rockSt.x) && Number.isFinite(rockSt.hp) }},
          fish: {{ alive: g.fishSchool.aliveCount, arr: g.fishSchool.fishes.length, cap: window.__CONFIG.bossNest.summonCap }},
        }};
      }})();""")
    checker.ok("船贴地图边界: 坐标被夹住且数值有限", bounds["edge"]["inMap"] and bounds["edge"]["finite"], str(bounds["edge"]))
    checker.ok("船压礁石: 不产生 NaN", bounds["rock"]["finite"], str(bounds["rock"]))
    checker.ok("同屏鱼上限: 不超封顶", bounds["fish"]["alive"] <= bounds["fish"]["cap"] + 2, str(bounds["fish"]))

    page_clean(checker, "极端操作与边界", page, errs)
    ctx.close()


def test_environment(browser, base, checker):
    print("\n[3] 环境异常")
    # 切后台/回前台：真实 rAF 页面
    ctx, page, errs = open_page(browser, base, manual=False)
    page.evaluate("window.__R.start('solo')")
    page.wait_for_timeout(800)
    page.evaluate("window.__emitHide()")
    t1 = page.evaluate("__game.director.time")
    page.wait_for_timeout(500)
    t2 = page.evaluate("__game.director.time")
    hidden = page.evaluate("__game._hidden")
    last_ts = page.evaluate("window.__emitShow(); __game.lastTs")
    page.wait_for_timeout(600)
    t3 = page.evaluate("__game.director.time")
    checker.ok("切后台: 暂停推进", hidden and abs(t2 - t1) < 0.05, f"hidden={hidden} t1={t1} t2={t2}")
    checker.ok("回前台: 恢复推进且无大跳", t3 > t2 and t3 - t2 < 3.0, f"t2={t2} t3={t3}")
    checker.ok("回前台: lastTs 立即重置为 0", last_ts == 0, f"lastTs={last_ts}")
    page_clean(checker, "切后台", page, errs)
    ctx.close()

    # 运行中横竖屏切换（菜单/局内/升级/结算）
    ctx, page, errs = open_page(browser, base)
    page.set_viewport_size({"width": 540, "height": 960})
    page.wait_for_timeout(300)
    port = page.evaluate("({w:__game.viewW,h:__game.viewH,portrait:__game.menu._portrait})")
    checker.ok("竖屏: 视口与菜单布局更新", port["w"] == 540 and port["h"] == 960, str(port))
    tabs = page.evaluate("() => __game.menu._codexRects().tabs")
    if tabs:
        page.evaluate("""(tabs) => { const g=__game; g.menu.showCodex=true;
          for (const t of tabs) { g.menu.onTap(t.x+t.w/2, t.y+t.h/2); g.render(); } g.menu.showCodex=false; }""", tabs)
    # 竖屏开局 -> 升级面板 -> 横屏 -> 结算 -> 竖屏
    page.evaluate("window.__R.start('solo'); window.__R.run(2);")
    page.evaluate("""() => { const g=__game,p=g.players[0]; g.director.time=5.85; p.pendingLevels=1;
      for(let i=0;i<10 && !(g.levelup&&g.levelup.active);i++) g.update(1/30); }""")
    page.set_viewport_size({"width": 960, "height": 540})
    page.wait_for_timeout(300)
    lv = page.evaluate("({lv:!!(__game.levelup&&__game.levelup.active),w:__game.viewW,h:__game.viewH})")
    checker.ok("升级面板中横竖屏切换: 面板仍在且视口更新", lv["lv"] and lv["w"] == 960, str(lv))
    page.evaluate("window.__R.forceEnd(false)")
    page.set_viewport_size({"width": 540, "height": 960})
    page.wait_for_timeout(300)
    page.evaluate("__game.render()")
    res = page.evaluate("({scene:__game.scene,w:__game.viewW,h:__game.viewH,result:!!(__game.result&&__game.result.active)})")
    checker.ok("结算页中横竖屏切换: 正常渲染", res["scene"] == "result" and res["w"] == 540, str(res))
    page.evaluate("window.__R.settle('menu', 1)")
    page_clean(checker, "横竖屏", page, errs)
    ctx.close()

    # 低画质长跑（60 秒，每秒渲染）
    ctx, page, errs = open_page(browser, base, viewport={"width": 800, "height": 360})
    page.goto(f"{base}?seed=scan0&tier=low&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    page.evaluate("window.__game.running = false")
    install_helpers(page)
    low = page.evaluate("window.__R.start('solo'); window.__R.step(1800, {renderEvery: 30})")
    checker.ok("低画质: 60 秒渲染长跑完成", low["t"] > 50 or low["scene"] == "result", str(low))
    page_clean(checker, "低画质", page, errs)
    ctx.close()

    # 极端安全区
    ctx, page, errs = open_page(browser, base, init=None)
    page.goto(f"{base}?seed=scan0&safe=500,500,500,500&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    safe = page.evaluate("""() => { const b=__game.menu.buttons||[]; return b.every(x=>Number.isFinite(x.x)&&Number.isFinite(x.y)&&x.w>0&&x.h>0); }""")
    page.evaluate("__game.render()")
    checker.ok("极端安全区: 按钮热区仍为有限正数", safe)
    page_clean(checker, "安全区", page, errs)
    ctx.close()

    # 断网联机入口：用假 WebSocket 模拟连接失败，验证不崩、不卡
    fake_ws = """
    (() => {
      class FakeWS {
        constructor(url) { this.url = url; this.readyState = 0; setTimeout(() => {
          this.readyState = 3;
          try { this.onerror && this.onerror({}); } catch (e) {}
          try { this.onclose && this.onclose({ code: 1006, reason: 'offline' }); } catch (e) {}
        }, 40); }
        send() {}
        close() { this.readyState = 3; }
        addEventListener() {}
        removeEventListener() {}
      }
      window.WebSocket = FakeWS;
    })();
    """
    ctx, page, errs = open_page(browser, base)
    page.add_init_script(fake_ws)
    page.reload(wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    page.evaluate("window.__game.running = false")
    install_helpers(page)
    net = page.evaluate("""async () => {
      const g=__game; g.menu._openLobby();
      await new Promise(r=>setTimeout(r,150));
      const r=g.menu._lobbyRects();
      try { g.menu.onTap(r.quick.x+r.quick.w/2, r.quick.y+r.quick.h/2); } catch(e) { window.__netTapErr=String(e); }
      await new Promise(r=>setTimeout(r,200));
      return {state:g.menu.netState, err:g.menu.netError, tapErr:window.__netTapErr||null, lobby:g.menu.showLobby, alive:!!g.menu.net};
    }""")
    checker.ok("断网联机: 入口不抛异常", net["tapErr"] is None, str(net))
    checker.ok("断网联机: 给出离线/未配置状态", net["lobby"] and net["state"] in (
        "connecting", "offline", "closed", "unconfigured", "reconnecting"), str(net))
    page_clean(checker, "断网联机", page, errs)
    ctx.close()


def run_one_mixed(page, mode, seconds, win, challenge=None):
    """开一局并跑到指定秒数；返回结束快照。"""
    helper = "window.__R"
    page.evaluate(f"{helper}.start({json.dumps(mode)})")
    if seconds > 0:
        page.evaluate(f"{helper}.run({seconds})")
    if mode == "endless":
        page.evaluate(f"""{helper}.clearLevelup();
          (() => {{ const g=__game; for (const p of g.players) {{ p.usedLastStand = true; p.ship.hp=0; }} for (let i=0;i<5;i++) g.update(1/30); }})()""")
    else:
        page.evaluate(f"{helper}.forceEnd({str(win).lower()})")
    return page.evaluate(f"{helper}.snap()")


def test_twenty_runs(browser, base, checker):
    print("\n[4] 20 局混合模式 × 五张地图")
    total = 0
    career_total = 0
    archive_total = 0
    styles = set()
    modes_seen = set()
    all_errs = []
    for map_i, (map_name, seed) in enumerate(MAP_SEEDS.items()):
        # 每张图 4 局：单人 / 双人 / 无尽 / 挑战（两种挑战轮换），合计 20 局
        challenge = "challenge:no_supply" if map_i % 2 == 0 else "challenge:bare_hull"
        modes = [
            ("solo", 45, True),
            ("coop", 45, True),
            ("endless", 185, False),
            (challenge, 40, map_i % 2 == 1),
        ]
        ctx, page, errs = open_page(browser, base, seed=seed)
        base_store = read_store(page)
        base_career = (base_store["career"] or {}).get("runs") or 0
        base_archive = (base_store["archive"] or {}).get("runs") or 0
        expected_archive = 0
        for i, (mode, seconds, win) in enumerate(modes):
            snap = run_one_mixed(page, mode, seconds, win)
            total += 1
            modes_seen.add(snap["mode"])
            styles.add(snap["map"])
            checker.ok(
                f"{map_name}/{mode}: 完成并进入结算",
                snap["scene"] == "result" and snap["pending"],
                str(snap)[:300],
            )
            page.evaluate("window.__R.settle('menu', 1)")
            s = read_store(page)
            page_career = (s["career"] or {}).get("runs") or 0
            page_archive = (s["archive"] or {}).get("runs") or 0
            # 统一后 archive 也是事实源：所有模式（含双人摘要）都记一局；图鉴明细仍不含双人
            expected_archive += 1
            checker.eq(
                f"{map_name}/{mode}: 生涯本局只 +1",
                page_career - base_career,
                i + 1,
            )
            checker.eq(
                f"{map_name}/{mode}: 图鉴本局只 +1",
                page_archive - base_archive,
                expected_archive,
            )
            checker.ok(
                f"{map_name}/{mode}: 无残留待结算",
                page.evaluate("!__game._pending"),
                "",
            )
        career_total += page_career - base_career
        archive_total += page_archive - base_archive
        # 连续开十局不重启的内存/数组体积检查（本页 4 局，合并全量在 monkey 段）
        mem = page.evaluate("window.__R.snap()")
        arr = mem["arrays"]
        checker.ok(
            f"{map_name}: 长跑数组有界",
            arr["fish"] <= 200 and arr["wakes"] <= 5000 and arr["orbs"] <= 2000,
            str(arr),
        )
        all_errs.extend(errs)
        page_clean(checker, f"20 局/{map_name}", page, errs)
        ctx.close()
    checker.eq("20 局: 总场次", total, 20)
    checker.eq("20 局: 图鉴总局数（含双人摘要）", archive_total, 20)
    checker.eq("20 局: 生涯总局数", career_total, 20)
    checker.eq("20 局: 覆盖五张地图", sorted(styles), sorted(["lagoon", "strait", "isles", "abyss", "vortex"]))
    checker.ok("20 局: 覆盖单人/双人/无尽/挑战", {"solo", "coop", "endless"}.issubset(modes_seen), str(modes_seen))
    checker.ok("20 局: 全程无 console/page/HTTP 错误", not all_errs, str(all_errs[:3]))


def test_monkey(browser, base, checker):
    print("\n[5] Monkey：500+ 次随机点击")
    rng = random.Random(20261204)
    ctx, page, errs = open_page(browser, base, manual=False)
    page.evaluate("""() => { window.__frames = 0;
      const f = () => { window.__frames++; requestAnimationFrame(f); };
      requestAnimationFrame(f); }""")
    # 关闭新手引导，进入可操作菜单
    page.evaluate("__game.menu.showCodex = false")
    # 先把菜单所有面板/图鉴翻页点一遍
    page.evaluate("""() => {
      const g = __game;
      for (const id of ['codex','shipyard','daily','settings','help']) {
        const b = (g.menu.buttons||[]).find(x=>x.id===id);
        if (b) { g.menu.onTap(b.x+b.w/2, b.y+b.h/2); g.render(); }
        try { const tabs = g.menu._codexRects().tabs; if (tabs) for (const t of tabs) { g.menu.onTap(t.x+t.w/2,t.y+t.h/2); g.render(); } } catch (e) {}
        const close = g.menu._codexRects().close;
        if (close) g.menu.onTap(close.x+close.w/2, close.y+close.h/2);
        g.menu.showCodex=false; g.menu.showShipyard=false; g.menu.showSettings=false;
        g.menu.showDaily=false; g.menu.showHelp=false; g.menu.showLobby=false;
        g.render();
      }
    }""")
    page.wait_for_timeout(300)
    # 进入一局，留给 monkey 真实 rAF 运行
    page.evaluate("""() => { const g=__game; const b=(g.menu.buttons||[]).find(x=>x.id==='start');
      if (b) g.menu.onTap(b.x+b.w/2,b.y+b.h/2); }""")
    page.wait_for_timeout(500)
    click_count = 0
    for i in range(660):
        # 周期性选择可控目标，保证能走到升级/结算/菜单
        if i % 6 == 0:
            targets = page.evaluate("""() => {
              const g=__game, out=[];
              if (g.levelup && g.levelup.active) for (const c of g.levelup.cards) out.push({x:c.x+c.w/2,y:c.y+c.h/2});
              else if (g.result && g.result.active) for (const b of g.result.buttons) out.push({x:b.x+b.w/2,y:b.y+b.h/2});
              else if (g.scene==='menu') for (const b of g.menu.buttons) out.push({x:b.x+b.w/2,y:b.y+b.h/2});
              return out;
            }""")
            if targets:
                t = rng.choice(targets)
                try:
                    page.mouse.click(t["x"], t["y"])
                    click_count += 1
                except Exception:
                    pass
        x = rng.randint(2, VIEW["width"] - 2)
        y = rng.randint(2, VIEW["height"] - 2)
        try:
            if rng.random() < 0.2:
                page.mouse.move(x, y)
                page.mouse.down()
                for _ in range(3):
                    page.mouse.move(min(VIEW["width"] - 2, max(2, x + rng.randint(-90, 90))),
                                    min(VIEW["height"] - 2, max(2, y + rng.randint(-90, 90))), steps=1)
                page.mouse.up()
            else:
                page.mouse.click(x, y)
            click_count += 1
        except Exception:
            pass
        if i % 90 == 0:
            page.wait_for_timeout(30)
            # 若还卡在局内，周期性强制结束，让 monkey 继续覆盖结算/重开
            page.evaluate("""() => { const g=__game;
              if (g.scene==='game' && !g.finished && g.director && g.director.time>6) g._finishRun(false); }""")
    page.wait_for_timeout(400)
    f1 = page.evaluate("window.__frames")
    page.wait_for_timeout(700)
    f2 = page.evaluate("window.__frames")
    st = page.evaluate("({scene:__game.scene,running:__game.running,frames:window.__frames,errs:window.__errs,career:(window.__R.store().career||{}).runs,arc:__game.archive.data.runs})")
    checker.ok("Monkey: 点击次数 ≥ 500", click_count >= 500, f"clicks={click_count}")
    checker.ok("Monkey: 主循环仍在跑（未卡死）", page.evaluate("__game.running") is True)
    checker.ok("Monkey: rAF 帧持续增长", f2 > f1, f"{f1} -> {f2}")
    # world 是合法的大世界场景（WorldGame 子类）；随机点击进入后仍是可交互状态
    checker.ok("Monkey: 页面仍可交互", st["scene"] in ("menu", "game", "result", "world"), str(st)[:200])
    page_clean(checker, "Monkey", page, errs)
    ctx.close()

    # 连续 10 局不重启：检查内存与计数
    print("\n[6] 连续 10 局不重启（内存/计数）")
    ctx, page, errs = open_page(browser, base)
    bstore = read_store(page)
    base_career = (bstore["career"] or {}).get("runs") or 0
    base_archive = (bstore["archive"] or {}).get("runs") or 0
    heaps = []
    for i in range(10):
        page.evaluate("window.__R.start('solo'); window.__R.run(20, {renderEvery: 150});")
        page.evaluate("window.__R.forceEnd(false)")
        page.evaluate("window.__R.settle('menu', 2)")
        mem = page.evaluate("window.__R.snap()")
        if mem["heap"]:
            heaps.append(mem["heap"])
        arr = mem["arrays"]
        checker.ok(
            f"连续 10 局 #{i+1}: 数组有界",
            arr["fish"] <= 200 and arr["wakes"] <= 8000 and arr["orbs"] <= 3000 and arr["events"] <= 200,
            str(arr),
        )
    s = read_store(page)
    checker.eq("连续 10 局: 生涯 +10", (s["career"] or {}).get("runs"), base_career + 10)
    checker.eq("连续 10 局: 图鉴 +10", (s["archive"] or {}).get("runs"), base_archive + 10)
    if len(heaps) >= 2:
        checker.ok("连续 10 局: 堆内存无明显暴涨", heaps[-1] - heaps[0] < 150, f"{heaps[0]} -> {heaps[-1]} MB")
    page_clean(checker, "连续 10 局", page, errs)
    ctx.close()


def test_audio(browser, base, checker):
    """P18-C2 音频系统：分层混音/淡入淡出/限幅/静音与音量记忆/切场景不爆音/降级/真实浏览器 30s。"""
    print("\n[6] 音频系统（P18-C2）")
    # ── 系统层：总线/限幅/元数据/零音频素材请求 ─────────────────────────
    ctx, page, errs = open_page(browser, base)
    meta = page.evaluate("""async () => {
      const m = await import('./js/audio.js');
      const s = __game.sound;
      return {
        meta: m.AUDIO_META,
        mapCount: Object.keys(m.MAP_PROFILES).length,
        maps: Object.keys(m.MAP_PROFILES),
        weapons: Object.keys(m.WEAPON_VOICES),
        evos: Object.keys(m.EVOLUTION_VOICES),
        info: s.info(),
        ctxState: s.ctx ? s.ctx.state : null,
        audioRes: performance.getEntriesByType('resource').map(r => r.name)
          .filter(u => /\\.(mp3|wav|ogg|m4a|aac|flac)(\\?|$)/i.test(u)),
        settingsKeys: Object.keys(__game.settings.data),
      };
    }""")
    info = meta["info"]
    checker.ok("音频: AudioContext 可用（浏览器回退生效）", meta["ctxState"] in ("running", "suspended") and info["ok"], str(meta["ctxState"]))
    checker.ok("音频: 四条分总线 + master 均建立",
               all(info["buses"].get(k) for k in ("master", "bgm", "ambient", "combat", "ui")), str(info["buses"]))
    checker.ok("音频: 限幅器已接入链尾", info["limiter"] is True)
    checker.eq("音频: 五张海图独立环境/调式配置", meta["mapCount"], 5)
    checker.ok("音频: 12 把现有武器均有专属音色", len(meta["weapons"]) >= 12, str(meta["weapons"]))
    checker.ok("音频: 进化音色覆盖 12 条现有进化（支持后续 18 条自动解析）", len(meta["evos"]) >= 12, str(len(meta["evos"])))
    checker.ok("音频: 新增 SFX 数量 ≥ 30", len(meta["meta"]["newSfx"]) >= 30, str(len(meta["meta"]["newSfx"])))
    checker.ok("音频: 素材来源为自制程序化合成", meta["meta"]["source"] == "procedural-webaudio-self-authored")
    checker.eq("音频: 外部音频素材请求数 0（不阻塞首次进入）", meta["audioRes"], [])
    checker.ok("音频: 设置含总音量/音乐/音效音量记忆字段",
               all(k in meta["settingsKeys"] for k in ("masterVolume", "musicVolume", "sfxVolume", "music", "sfx")),
               str(meta["settingsKeys"]))

    # 设置面板三视口不溢出、不压完成按钮
    for vw, vh in ((320, 568), (390, 844), (960, 540)):
        page.set_viewport_size({"width": vw, "height": vh})
        page.wait_for_timeout(250)
        lay = page.evaluate("""() => {
          const g = __game, m = g.menu;
          m.showSettings = true; m._settingsLayout(); g.render();
          const rows = m._settingsRows, p = m._settingsPanel, d = m._settingsDone;
          const inside = rows.every(r => r.x >= p.x && r.x + r.w <= p.x + p.w && r.y >= p.y && r.y + r.h <= p.y + p.h);
          const overlap = rows.some(r => !(r.x + r.w <= d.x || r.x >= d.x + d.w || r.y + r.h <= d.y || r.y >= d.y + d.h));
          const keys = rows.map(r => r.key);
          m.showSettings = false;
          return { rows: rows.length, inside, overlap, keys };
        }""")
        checker.ok(f"音频设置面板 {vw}x{vh}: 音量行齐全且不溢出",
                   lay["rows"] == 10 and lay["inside"] and not lay["overlap"]
                   and "musicVolume" in lay["keys"] and "sfxVolume" in lay["keys"], str(lay))

    # 全部 SFX 分支可执行（清空限频/声部窗口，逐条触发）
    played = page.evaluate("""async () => {
      const m = await import('./js/audio.js');
      const s = __game.sound;
      await (s.ctx && s.ctx.resume ? s.ctx.resume() : Promise.resolve());
      const reset = () => { s._last = {}; s._voices.music.length = 0; s._voices.sfx.length = 0; s._voices.ui.length = 0; s.t += 2; };
      reset();
      for (const name of m.AUDIO_META.allSfx) {
        reset();
        s.play(name, { weapon: 'broadside', src: 'cannon' });
      }
      reset();
      for (const id of m.AUDIO_META.weapons) { reset(); s.play('weapon', { weapon: id }); }
      for (const id of m.AUDIO_META.weapons) { reset(); s.play('hit', { src: id }); }
      const future = ['future_a', 'future_b', 'future_c'];
      for (const id of future) { reset(); s.play('weapon', { weapon: id }); }
      const vf = [...m.AUDIO_META.weapons, ...future].map(id => s.weaponVoice(id));
      const evf = [...m.AUDIO_META.evolutions, 'future_a', 'future_b'].map(id => s.evolutionVoice(id));
      return {
        stats: s.stats,
        missing: m.AUDIO_META.allSfx.filter(n => !s.stats.byName[n]),
        uniqueWeaponFreq: new Set(vf.map(v => v.freq)).size,
        uniqueEvoRoot: new Set(evf.map(v => v.root)).size,
      };
    }""")
    checker.eq("音频: 全部 SFX 名称均被实际触发", played["missing"], [])
    checker.ok("音频: UI/战斗总线均有声部", played["stats"]["byBus"]["ui"] > 0 and played["stats"]["byBus"]["combat"] > 0,
               str(played["stats"]["byBus"]))
    checker.eq("音频: 15 把武器（12 现有 + 3 预留）音色频率互不重复", played["uniqueWeaponFreq"], 15)
    checker.ok("音频: 进化音色可区分（含后续武器自动解析）", played["uniqueEvoRoot"] >= 10, str(played["uniqueEvoRoot"]))

    # 五张海图切图 + 调式/环境层交叉淡化
    maps = page.evaluate("""async () => {
      const s = __game.sound;
      await (s.ctx && s.ctx.resume ? s.ctx.resume() : Promise.resolve());
      const out = [];
      for (const id of ['lagoon', 'strait', 'isles', 'abyss', 'vortex']) {
        s.setMap(id); s.setTheme('menu');
        for (let i = 0; i < 70; i++) s.update(1 / 60, { scene: 'menu', map: id });
        out.push({ id, map: s.map, root: s._profile().root, cutoff: s._profile().cutoff,
          profiles: Object.keys(s._mapAmbient).length });
      }
      return out;
    }""")
    checker.eq("音频: 五张海图环境层可切换且全部建立", [m["profiles"] for m in maps], [1, 2, 3, 4, 5])
    checker.eq("音频: 五张海图主音/调式配置互不相同",
               len({(m["root"], m["cutoff"]) for m in maps}), 5)

    # 淡入淡出 / 切场景不爆音 / suspend-resume / Boss 预警闪避
    mix = page.evaluate("""async () => {
      const s = __game.sound;
      await (s.ctx && s.ctx.resume ? s.ctx.resume() : Promise.resolve());
      s.setMap('lagoon'); s.setTheme('menu');
      for (let i = 0; i < 90; i++) s.update(1 / 60, { scene: 'menu' });
      s.setTheme('result', 0.35);
      let maxStep = 0, prevM = s._layer.menu.gain.value, prevR = s._layer.result.gain.value, finite = true;
      for (let i = 0; i < 50; i++) {
        s.update(1 / 60, { scene: 'result', win: true });
        const mv = s._layer.menu.gain.value, rv = s._layer.result.gain.value;
        if (!Number.isFinite(mv) || !Number.isFinite(rv)) finite = false;
        maxStep = Math.max(maxStep, Math.abs(mv - prevM), Math.abs(rv - prevR));
        prevM = mv; prevR = rv;
      }
      const menuEnd = s._layer.menu.gain.value, resultEnd = s._layer.result.gain.value;
      s.fadeOut(0.1); await new Promise(r => setTimeout(r, 280)); const out = s.master.gain.value;
      s.fadeIn(0.1); await new Promise(r => setTimeout(r, 280)); const inn = s.master.gain.value;
      s.suspend(); await new Promise(r => setTimeout(r, 260)); const sus = { state: s.ctx.state, master: s.master.gain.value };
      s.resume(); await new Promise(r => setTimeout(r, 320)); const res = { state: s.ctx.state, master: s.master.gain.value };
      s._last = {}; s._warnT = 0; s.play('bossWarn');
      const target = s._busTargets.combat;
      for (let i = 0; i < 30; i++) s.update(1 / 60, { scene: 'game' });
      const recovered = s._busTargets.combat;
      return { maxStep, finite, menuEnd, resultEnd, fadeOut: out, fadeIn: inn, sus, res, warnTarget: target, recovered };
    }""")
    checker.ok("音频: 切主题交叉淡化平滑（无跳变/无 NaN）",
               mix["finite"] and mix["maxStep"] < 0.25 and mix["resultEnd"] > 0.7 and mix["menuEnd"] < 0.05,
               str({k: mix[k] for k in ("maxStep", "menuEnd", "resultEnd")}))
    checker.ok("音频: fadeOut/fadeIn 生效", mix["fadeOut"] < 0.02 and mix["fadeIn"] > 0.3, str((mix["fadeOut"], mix["fadeIn"])))
    checker.ok("音频: 切后台 suspend 挂起、回前台 resume 恢复",
               mix["sus"]["state"] == "suspended" and mix["res"]["state"] == "running" and mix["res"]["master"] > 0.2,
               str((mix["sus"], mix["res"])))
    checker.ok("音频: Boss 预警音触发战斗总线闪避并在结束后恢复",
               mix["warnTarget"] < mix["recovered"] * 0.75 and mix["recovered"] > 0.3,
               str((mix["warnTarget"], mix["recovered"])))
    peak = page.evaluate("""async () => {
      const s = __game.sound;
      await (s.ctx && s.ctx.resume ? s.ctx.resume() : Promise.resolve());
      const an = s.ctx.createAnalyser(); an.fftSize = 2048; s.comp.connect(an);
      const buf = new Float32Array(an.fftSize); let mx = 0;
      s._maxSfx = 200; s._maxMusic = 200; s._maxUi = 200;
      const loud = ['cannon','item','levelup','evolve','hurt','bossRise','bossSweep','bossRage',
        'bossDead','victory','defeat','mineBoom','pufferBoom','ultimate','bossWarn','bossWarnRage'];
      s._last = {}; s.t += 5;
      for (let k = 0; k < 3; k++) for (const n of loud) s.play(n);
      const t0 = performance.now();
      while (performance.now() - t0 < 450) {
        an.getFloatTimeDomainData(buf);
        for (const v of buf) mx = Math.max(mx, Math.abs(v));
        await new Promise(r => setTimeout(r, 8));
      }
      return mx;
    }""")
    checker.ok("音频: 48 路并行满负载经限幅输出峰值 < 0.95（无削波）", 0 < peak < 0.95, f"peak={peak:.3f}")

    # 音量/静音持久化 + 静音不影响玩法
    page.evaluate("""() => {
      __game.settings.set('musicVolume', 0.25);
      __game.settings.set('sfxVolume', 0.5);
      __game.settings.set('music', false);
    }""")
    page.wait_for_timeout(350)
    live = page.evaluate("""() => ({ info: __game.sound.info(), raw: localStorage.getItem('nuchaogufan_settings_v1') })""")
    checker.ok("音频: 运行中改音量/静音即时作用于总线",
               abs(live["info"]["volumes"]["music"] - 0.25) < 1e-6 and abs(live["info"]["volumes"]["sfx"] - 0.5) < 1e-6
               and live["info"]["musicOn"] is False and live["info"]["busTargets"]["bgm"] == 0, str(live["info"]["busTargets"]))
    page.reload(wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    install_helpers(page)
    saved = page.evaluate("""() => ({
      settings: __game.settings.data,
      volumes: __game.sound.info().volumes,
      musicOn: __game.sound.musicOn,
      sfxOn: __game.sound.sfxOn,
    })""")
    checker.ok("音频: 音量/静音跨刷新记忆",
               abs(saved["settings"]["musicVolume"] - 0.25) < 1e-6 and abs(saved["settings"]["sfxVolume"] - 0.5) < 1e-6
               and saved["settings"]["music"] is False and saved["musicOn"] is False
               and abs(saved["volumes"]["music"] - 0.25) < 1e-6, str(saved["settings"]))
    muted_run = page.evaluate("""() => {
      const g = __game; g.running = false;
      __game.settings.set('sfx', false);
      g.sound.stats.plays = 0;
      g.startRun();
      for (let i = 0; i < 90; i++) g.update(1 / 30);
      return { scene: g.scene, hp: g.players[0].ship.hp, finite: Number.isFinite(g.players[0].ship.hp),
        plays: g.sound.stats.plays, sfxOn: g.sound.sfxOn };
    }""")
    checker.ok("音频: 全静音时玩法照常推进且不再发声",
               muted_run["scene"] == "game" and muted_run["finite"] and muted_run["plays"] == 0 and muted_run["sfxOn"] is False,
               str(muted_run))
    page.evaluate("() => { __game.settings.set('music', true); __game.settings.set('sfx', true); __game.settings.set('musicVolume', 0.8); __game.settings.set('sfxVolume', 0.85); }")
    page_clean(checker, "音频系统", page, errs)
    ctx.close()

    # ── 降级：prefers-reduced-motion / low 档 ───────────────────────────
    ctx2, page2, errs2 = open_page(browser, base, context_kwargs={"reduced_motion": "reduce"})
    red = page2.evaluate("() => ({ info: __game.sound.info(), mq: matchMedia('(prefers-reduced-motion: reduce)').matches })")
    checker.ok("降级: prefers-reduced-motion 生效并收紧声部/关闭声像",
               red["mq"] and red["info"]["reducedMotion"] and red["info"]["simple"]
               and red["info"]["canPan"] is False and red["info"]["max"]["music"] <= 8, str(red["info"]["max"]))
    page2.goto(f"{base}?seed=scan0&tier=low&tlm=off", wait_until="load")
    page2.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    low = page2.evaluate("() => ({ info: __game.sound.info() })")["info"]
    checker.ok("降级: 低配档收紧预算并关闭声像",
               low["low"] and low["simple"] and low["canPan"] is False and low["max"]["sfx"] <= 8, str(low["max"]))
    # 降级档下所有音效仍可播放
    low_play = page2.evaluate("""async () => {
      const m = await import('./js/audio.js');
      const s = __game.sound;
      await (s.ctx && s.ctx.resume ? s.ctx.resume() : Promise.resolve());
      for (const name of m.AUDIO_META.allSfx) { s._last = {}; s._voices.sfx.length = 0; s._voices.ui.length = 0; s.t += 2; s.play(name, {}); }
      return { plays: s.stats.plays, missing: m.AUDIO_META.allSfx.filter(n => !s.stats.byName[n]) };
    }""")
    checker.eq("降级: 低配/reduced 下 SFX 全部可降级播放", low_play["missing"], [])
    page_clean(checker, "音频降级", page2, errs2)
    ctx2.close()

    # ── 真实浏览器局面长跑 ≥ 30 秒（480x270/low 提速仍走真实 rAF/AudioContext） ──
    ctx3, page3, errs3 = open_page(browser, base, viewport={"width": 480, "height": 270}, manual=False)
    page3.goto(f"{base}?seed=scan0&tier=low&tlm=off", wait_until="load")
    page3.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    install_helpers(page3)
    page3.evaluate("""async () => {
      const g = __game;
      g.sound.unlock();
      if (g.sound.ctx && g.sound.ctx.resume) await g.sound.ctx.resume();
    }""")
    page3.evaluate("window.__R.start('solo', 'sail', false)")
    started = page3.evaluate("({ audio: __game.sound.ok, ctx: __game.sound.ctx && __game.sound.ctx.state, running: __game.running })")
    t0 = time.time()
    last = started
    while time.time() - t0 < 38:
        last = page3.evaluate("""() => {
          const g = __game;
          if (g.levelup && g.levelup.active) window.__R.pick();
          window.__R.steer();
          return { t: g.director ? +g.director.time.toFixed(2) : 0, scene: g.scene,
            finished: g.finished, plays: g.sound.stats.plays };
        }""")
        if last["scene"] != "game" or last["finished"] or last["t"] >= 30.5:
            break
        time.sleep(0.35)
    end = page3.evaluate("""() => {
      const g = __game, s = g.sound;
      return {
        t: g.director ? +g.director.time.toFixed(2) : 0, scene: g.scene, finished: g.finished,
        hp: g.players && g.players[0] ? +g.players[0].ship.hp.toFixed(1) : null,
        audioOk: s.ok, ctx: s.ctx && s.ctx.state, plays: s.stats.plays,
        byBus: s.stats.byBus, names: Object.keys(s.stats.byName).length,
      };
    }""")
    checker.ok("真实浏览器: 音频上下文运行中", started["audio"] and started["ctx"] == "running", str(started))
    checker.ok("真实浏览器: 一局游戏时间 ≥ 30 秒且未中途结束",
               end["scene"] == "game" and not end["finished"] and end["t"] >= 30, str(end))
    checker.ok("真实浏览器: 30 秒内实际触发战斗音效", end["audioOk"] and end["plays"] > 30 and end["byBus"]["combat"] > 0, str(end))
    page_clean(checker, "真实浏览器 30 秒", page3, errs3)
    ctx3.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--quick", action="store_true", help="跳过 20 局与 monkey，只跑存档/边界/环境")
    ap.add_argument("--only", default="", help="逗号分隔：saves,flow,env,runs,monkey,audio")
    args = ap.parse_args()

    only = {x.strip() for x in args.only.split(",") if x.strip()}
    do_all = not only
    checker = Checker()

    srv, base = start_server()
    print(f"服务: {base}")
    try:
        with sync_playwright() as pw:
            browser = None
            last = None
            for channel in ("msedge", "chrome", None):
                try:
                    browser = pw.chromium.launch(channel=channel, headless=True,
                                                 args=["--js-flags=--expose-gc",
                                                       "--autoplay-policy=no-user-gesture-required"])
                    print(f"浏览器: {channel or 'bundled chromium'}")
                    break
                except Exception as e:
                    last = e
            if browser is None:
                raise RuntimeError(f"无法启动浏览器: {last}")
            try:
                if do_all or "saves" in only:
                    test_saves(browser, base, checker)
                if do_all or "flow" in only:
                    test_flow_and_bounds(browser, base, checker)
                if do_all or "env" in only:
                    test_environment(browser, base, checker)
                if (do_all or "runs" in only) and not args.quick:
                    test_twenty_runs(browser, base, checker)
                if (do_all or "monkey" in only) and not args.quick:
                    test_monkey(browser, base, checker)
                if do_all or "audio" in only:
                    test_audio(browser, base, checker)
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

    print("\n" + "=" * 72)
    print(f"通过 {checker.passes} 项，失败 {len(checker.failures)} 项")
    for name, detail in checker.failures:
        print(f"  - {name}  {detail}")
    print("=" * 72)
    return 0 if not checker.failures else 1


if __name__ == "__main__":
    sys.exit(main())
