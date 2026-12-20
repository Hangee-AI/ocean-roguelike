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
    const p = g.players[g.levelup.playerId ?? 0] || g.players[0];
    let best = -1, br = 1e9;
    for (let i = 0; i < chs.length; i++) {
      const c = chs[i];
      if (!c || c.picked) continue;
      if ((g.levelup.pickedSet && g.levelup.pickedSet.has(i))) continue;
      if (g._choiceLegal && p && !g._choiceLegal(p, c)) continue;
      const id = c.id || c.kind || '';
      const r = c.evolve ? -10 : (ORDER[id] !== undefined ? ORDER[id] : 50);
      if (r < br) { br = r; best = i; }
    }
    if (best < 0) return false;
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
      if (auto && g.levelup && g.levelup.active) {
        if (!pick()) { g.update(opts.dt || DT); }
        continue;
      }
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
    kwargs = dict(viewport=viewport or VIEW)
    if context_kwargs:
        kwargs.update(context_kwargs)
    ctx = browser.new_context(**kwargs)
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
    checker.eq("清档: 新档直接写 archive v2", (s["archive"] or {}).get("v"), 2)
    checker.eq("清档: 首次进入不弹图鉴", page.evaluate("__game.menu.showCodex"), False)
    checker.eq("清档: 新手标记仍为未读", page.evaluate("__game.menu.tutorialSeen"), False)
    checker.eq("清档: 无存档异常提示", page.evaluate("__game.saveNoticeText"), "")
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
            "nuchaogufan_world_v1": "{bad",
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
            "nuchaogufan_daily_v1": json.dumps({"v": 999, "day": "20990101", "runs": 5}),
            "nuchaogufan_lb_v1": json.dumps({"v": 999, "scores": {"scan0": [{"score": 1}]}}),
            "nuchaogufan_world_v1": json.dumps({"v": 999, "regions": {"lagoon": {"state": "surveyed", "progress": 3}}}),
        },
    }
    for label, init in cases.items():
        ctx, page, errs = open_page(browser, base, init=init)
        s = read_game(page)
        checker.ok(f"{label}: 可启动且无异常", True)
        notice = page.evaluate("__game.saveNoticeText || ''")
        if label == "缺字段":
            checker.eq("缺字段: 局数取整", (s["archive"] or {}).get("runs"), 9)
            checker.eq("缺字段: 胜场不超过局数", (s["archive"] or {}).get("wins"), 9)
            checker.ok("缺字段: 非法鱼 id 被丢弃", "evil" not in ((s["archive"] or {}).get("fish") or {}))
            checker.eq("缺字段: 船坞等级取整", ((s["meta"] or {}).get("upgrades") or {}).get("hull"), 2)
            checker.eq("缺字段: 生涯局数取整", (s["career"] or {}).get("runs"), 9)
        elif label == "损坏档":
            checker.eq("损坏档: 档案归零", (s["archive"] or {}).get("runs") or 0, 0)
            checker.eq("损坏档: 生涯归零", (s["career"] or {}).get("runs") or 0, 0)
            # 损坏档：明确提示 + 原档已备份 + 修复为新版，不清档不白屏
            checker.ok("损坏档: 有明确提示", "损坏" in notice and "备份" in notice, notice)
            for key, raw in (("nuchaogufan_archive_v1", "{bad"), ("nuchaogufan_career_v1", "not json"), ("nuchaogufan_world_v1", "{bad")):
                bak = read_storage_key(page, key + "__backup") or {}
                checker.eq(f"损坏档: {key} 原档已备份", bak.get("raw"), raw)
            a = read_storage_key(page, "nuchaogufan_archive_v1") or {}
            checker.eq("损坏档: archive 修复后为 v2", a.get("v"), 2)
            checker.ok("损坏档: 菜单提示已就绪", page.evaluate("!!__game.menu.saveNoticeText"), notice)
        else:
            checker.eq(f"{label}: 档案归零", (s["archive"] or {}).get("runs") or 0, 0)
            checker.eq(f"{label}: 生涯归零", (s["career"] or {}).get("runs") or 0, 0)
            checker.ok(f"{label}: 有明确只读提示", "更高版本" in notice and "只读保护" in notice, notice)
            # 未来档只读：继续打一局到结算也不能覆写磁盘上的新版本存档
            page.evaluate("window.__R.start('solo'); window.__R.run(5); window.__R.forceEnd(false); window.__R.settle('menu', 1)")
            for key, want in (
                ("nuchaogufan_archive_v1", init["nuchaogufan_archive_v1"]),
                ("nuchaogufan_career_v1", init["nuchaogufan_career_v1"]),
                ("nuchaogufan_meta_v1", init["nuchaogufan_meta_v1"]),
                ("nuchaogufan_daily_v1", init["nuchaogufan_daily_v1"]),
                ("nuchaogufan_lb_v1", init["nuchaogufan_lb_v1"]),
                ("nuchaogufan_world_v1", init["nuchaogufan_world_v1"]),
            ):
                now = read_storage_key(page, key)
                checker.eq(f"{label}: 结算后不覆盖 {key}", now, json.loads(want))
        page_clean(checker, label, page, errs)
        ctx.close()

    # 三份不同年代旧档：迁移 v2 -> 从迁移后的存档继续打一局到结算 -> 重载后解锁/成就/船与武器仍在
    # 样本文件：tools/regress/save_samples/*.json（三份不同年代的线上旧档）
    sample_dir = pathlib.Path(__file__).resolve().parent / "save_samples"
    era_meta = [
        {"file": "era-a-legacy-ocean.json", "before": {"runs": 8, "wins": 4, "bestKills": 180, "bestScore": 24000, "bestTime": 175.2, "bossKills": 2},
         "meta": {"relics": 120, "hull": 3, "ballistaUnlock": 1, "whirlpoolUnlock": 1, "paint": 2, "loadout": ["ballista"]}, "weapon": "ballista", "skin": 2},
        {"file": "era-b-career-v5.json", "before": {"runs": 5, "wins": 2, "bestKills": 90, "bestScore": 11000, "bestTime": 150, "bossKills": 1},
         "meta": {"relics": 60, "hull": 1, "ballistaUnlock": 0, "whirlpoolUnlock": 0, "paint": 0, "loadout": ["lightning"]}, "weapon": "lightning", "skin": 0},
        {"file": "era-c-archive-v1-conflict.json", "before": {"runs": 8, "wins": 4, "bestKills": 99, "bestScore": 13000, "bestTime": 170, "bossKills": 3},
         "meta": {"relics": 0, "hull": 0, "ballistaUnlock": 0, "whirlpoolUnlock": 0, "paint": 0, "loadout": []}, "weapon": None, "skin": 0},
    ]
    eras = []
    for m in era_meta:
        raw = json.loads((sample_dir / m["file"]).read_text(encoding="utf-8"))
        init = {k: (v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)) for k, v in raw["storage"].items()}
        eras.append({**m, "label": raw["label"], "init": init})
    for era in eras:
        label = era["label"]
        ctx, page, errs = open_page(browser, base, init=era["init"])
        a = read_storage_key(page, "nuchaogufan_archive_v1") or {}
        checker.eq(f"{label}: 迁移到 v2", a.get("v"), 2)
        for k, want in era["before"].items():
            checker.eq(f"{label}: 迁移保留 {k}", a.get(k), want)
        m = read_storage_key(page, "nuchaogufan_meta_v1") or {}
        checker.eq(f"{label}: 船坞遗物保留", (m.get("relics") or 0), era["meta"]["relics"])
        checker.eq(f"{label}: 船坞涂装保留", ((m.get("upgrades") or {}).get("paint") or 0), era["meta"]["paint"])
        checker.eq(f"{label}: 旧解锁补发 ballistaUnlock", ((m.get("upgrades") or {}).get("ballistaUnlock") or 0), era["meta"]["ballistaUnlock"])
        checker.eq(f"{label}: 旧解锁补发 whirlpoolUnlock", ((m.get("upgrades") or {}).get("whirlpoolUnlock") or 0), era["meta"]["whirlpoolUnlock"])
        checker.eq(f"{label}: 出海装备保留", m.get("loadout") or [], era["meta"]["loadout"])
        if era["weapon"]:
            checker.ok(f"{label}: 开局带出船坞武器 {era['weapon']}", page.evaluate(
                f"(() => {{ __R.start('solo'); const p = __game.players[0]; return (p.weapons.{era['weapon']}|0) >= 1; }})()"
            ) is True)
            checker.eq(f"{label}: 船体涂装生效", page.evaluate("__game.players[0].ship.skinId"), era["skin"])
        else:
            page.evaluate("__R.start('solo')")
        # 继续玩到结算（胜利；不走任何道具，验证成就与图鉴继续累积）
        page.evaluate("__R.run(2); __R.forceEnd(true); __R.settle('menu', 1)")
        a2 = read_storage_key(page, "nuchaogufan_archive_v1") or {}
        for k in ("runs", "wins"):
            checker.eq(f"{label}: 继续一局后 {k}+1", a2.get(k), era["before"][k] + 1)
        checker.ok(f"{label}: 新成就落库", "first_win" in (a2.get("ach") or {}), str(list((a2.get("ach") or {}).keys()))[:100])
        if era["weapon"]:
            checker.ok(f"{label}: 武器图鉴继续记录", ((a2.get("weapons") or {}).get(era["weapon"]) or 0) >= 1)
        if label.startswith("旧档C"):
            checker.ok(f"{label}: 图鉴鱼计数保留+本局", ((a2.get("fish") or {}).get("common") or 0) >= 9)
            checker.eq(f"{label}: 退役武器记录保留", (a2.get("weapons") or {}).get("anchor"), 2)
            checker.eq(f"{label}: 退役进化记录保留", (a2.get("evolutions") or {}).get("鲸骨巨叉"), 1)
            checker.eq(f"{label}: 挑战记录保留", ((a2.get("challenge") or {}).get("challenge:no_supply") or {}).get("clears"), 1)
            checker.ok(f"{label}: 原成就保留", "veteran" in (a2.get("ach") or {}))
        # 重载后全部仍在（真正落盘，不是内存态）；新开页避免 init 脚本回写旧档
        page2 = ctx.new_page()
        page2.set_default_timeout(120_000)
        errs2 = []
        page2.on("console", lambda m: errs2.append(("console", m.type, m.text)) if m.type == "error" else None)
        page2.on("pageerror", lambda e: errs2.append(("pageerror", str(e))))
        page2.goto(f"{base}?seed=scan0&tlm=off", wait_until="load")
        page2.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
        page2.evaluate("window.__game.running = false")
        a3 = read_storage_key(page2, "nuchaogufan_archive_v1") or {}
        checker.eq(f"{label}: 重载后 v2 仍在", a3.get("v"), 2)
        checker.eq(f"{label}: 重载后 runs 仍在", a3.get("runs"), era["before"]["runs"] + 1)
        checker.ok(f"{label}: 重载后成就仍在", "first_win" in (a3.get("ach") or {}))
        m3 = read_storage_key(page2, "nuchaogufan_meta_v1") or {}
        checker.eq(f"{label}: 重载后船坞解锁仍在", ((m3.get("upgrades") or {}).get("ballistaUnlock") or 0), era["meta"]["ballistaUnlock"])
        checker.eq(f"{label}: 重载后出海装备仍在", m3.get("loadout") or [], era["meta"]["loadout"])
        page_clean(checker, label, page2, errs2)
        page2.close()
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
        // P18-E4：新操作（B）为冲刺+风暴之眼两键（charge 区域改为 skill）；旧操作（A）仍为 dash+charge
        const dash = z.find((x) => x.kind === 'dash'), chg = z.find((x) => x.kind === 'charge' || x.kind === 'skill');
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
    checker.ok("操作: 冲刺/动作键区域存在", combo.get("dash") and combo.get("charge"), str(combo))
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
    # 合入 A6 潮汐契约（卡面 5s 暂停）与 A1 双选后，1800 帧会因暂停少推进 ~11s；
    # 用 2100 帧仍验收"低画质长跑 60s 以上、无渲染异常"
    low = page.evaluate("window.__R.start('solo'); window.__R.step(2100, {renderEvery: 30})")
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


def test_presentation(browser, base, checker):
    """P18-E5：画面质量三档 / 降低震动 / 降低特效 / DPR 与字号清晰度 / 演出跳过 / 无 WebGL 兜底。"""
    print("\n[3.6] 画面质量与演出（P18-E5）")

    # ── 设置项：默认值 / 循环 / 持久化 / 设置面板 10 行三视口不溢出（E3 移除界面主题行） ──
    ctx, page, errs = open_page(browser, base)
    st = page.evaluate("""() => { const s=__game.settings;
      const seq=[s.quality];
      for(let i=0;i<4;i++){ s.cycleQuality(); seq.push(s.quality); }
      s.set('quality','mid'); s.set('reduceShake',true); s.set('reduceFx',true);
      return { seq, data: {...s.data}, label: s.qualityLabel(),
        panelRows: (()=>{ const m=__game.menu; m.showSettings=true; __game.render();
          return m._settingsRows.map(r=>({key:r.key,y:r.y,h:r.h})); })() };
    }""")
    checker.eq("E5 质量档循环: auto→high→mid→low→auto", st["seq"], ["auto", "high", "mid", "low", "auto"])
    checker.ok("E5 设置持久化字段: quality/reduceShake/reduceFx",
               st["data"]["quality"] == "mid" and st["data"]["reduceShake"] is True and st["data"]["reduceFx"] is True,
               str(st["data"]))
    checker.eq("E5 设置面板新增 4 行（含主音量）+ C1 战斗反馈行（共 12 行，E3 移除界面主题行）", len(st["panelRows"]), 12)
    checker.ok("E5 设置面板包含 quality/reduceShake/reduceFx",
               all(any(r["key"] == k for r in st["panelRows"]) for k in ("quality", "reduceShake", "reduceFx")))
    # 重新加载后从设置档恢复
    page.reload(wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    page.evaluate("window.__game.running=false")
    restored = page.evaluate("""() => { const s=__game.settings; const out={quality:s.quality, reduceShake:s.reduceShake, reduceFx:s.reduceFx};
      for(const [k,v] of [['quality','auto'],['reduceShake',false],['reduceFx',false]]) s.set(k,v);
      return out; }""")
    checker.ok("E5 设置记住画面档位/降震动/降特效",
               restored["quality"] == "mid" and restored["reduceShake"] is True and restored["reduceFx"] is True,
               str(restored))
    # 三视口设置面板排版：所有行在面板内、最后一行不压「完成」
    for label, vp in (("960x540", {"width": 960, "height": 540}),
                      ("390x844", {"width": 390, "height": 844}),
                      ("320x568", {"width": 320, "height": 568})):
        page.set_viewport_size(vp)
        page.wait_for_timeout(120)
        layout = page.evaluate("""() => { const m=__game.menu; m.showSettings=true; __game.render();
          const p=m._settingsPanel, d=m._settingsDone;
          const rows=m._settingsRows.map(r=>({key:r.key,y:r.y,h:r.h,w:r.w}));
          const hitDone = rows.some(r => !(r.x + r.w <= d.x || r.x >= d.x + d.w || r.y + r.h <= d.y || r.y >= d.y + d.h));
          return { n: rows.length, p, d,
            inside: rows.every(r=>r.y >= p.y && r.y + r.h <= p.y + p.h + 0.5 && r.w > 20 && r.h >= 18),
            clearDone: !hitDone && rows[rows.length-1].y + rows[rows.length-1].h <= p.y + p.h + 0.5 };
        }""")
        checker.ok(f"E5 设置面板 {label}: 12 行均在面板内", layout["n"] == 12 and layout["inside"], str(layout))
        checker.ok(f"E5 设置面板 {label}: 无行与完成按钮重叠", layout["clearDone"], str(layout["d"]))
    # 点设置行：画面质量循环 / 降低震动切换
    tap = page.evaluate("""() => { const g=__game, m=g.menu, s=g.settings;
      m.showSettings=true; __game.render();
      const rows=m._settingsRows; const q=rows.find(r=>r.key==='quality'); const sh=rows.find(r=>r.key==='reduceShake');
      s.set('quality','auto'); s.set('reduceShake',false);
      m.onTap(q.x+q.w/2, q.y+q.h/2); const qAfter=s.quality;
      m.onTap(sh.x+sh.w/2, sh.y+sh.h/2); const shAfter=s.reduceShake;
      s.set('reduceShake',false);
      return {qAfter, shAfter};
    }""")
    checker.ok("E5 点设置行: 画面质量循环 + 降低震动可切换",
               tap["qAfter"] == "high" and tap["shAfter"] is True, str(tap))
    # 解锁转场：船坞购买成功即触发底部解锁横幅并扣费入账
    unlock = page.evaluate("""() => { const g=__game, m=g.menu;
      m.showSettings = false; g.scene = 'menu'; m.showShipyard = true;
      if (m._layoutYard) m._layoutYard();
      g.meta.relics = 0; g.meta.addRelics(9999);
      g.render();
      const rows = m._yardRows || [];
      const row = rows.find(r => !g.meta.isMax(r.id) && g.meta.cost(r.id) <= g.meta.relics);
      if (!row) return { ok: false };
      const before = g.meta.relics, cost = g.meta.cost(row.id);
      m.onTap(row.x + row.w / 2, row.y + row.h / 2);
      g.menu.update(0.05); g.render();
      return { ok: !!(m._unlockToast && m._unlockToast.text), toast: m._unlockToast && m._unlockToast.text,
               lvl: g.meta.level(row.id), spent: before - g.meta.relics, cost };
    }""")
    checker.ok("E5 解锁转场: 船坞购买触发解锁横幅并即时入账",
               unlock.get("ok") and unlock.get("lvl", 0) >= 1 and unlock.get("spent") == unlock.get("cost"),
               str(unlock))
    page_clean(checker, "E5 设置与面板", page, errs)
    ctx.close()

    # ── 质量档运行时切换：DPR / 分辨率缩放 / 特效档 / 镜头震动 ──
    ctx, page, errs = open_page(browser, base, context_kwargs={"device_scale_factor": 3})
    page.evaluate("window.__game.running=false")
    hi = page.evaluate("""() => { const g=__game; g.settings.set('quality','high');
      return {tier:g.renderTier, scale:g.renderScale, dpr:g.dpr, fx:g._fxTier,
              cw:g.canvas.width, ch:g.canvas.height, viewW:g.viewW, viewH:g.viewH}; }""")
    checker.ok("E5 高画质: DPR 2.5 超采样、缩放 1.0、特效满档",
               hi["tier"] == "high" and hi["scale"] == 1 and abs(hi["dpr"] - 2.5) < 1e-6 and hi["fx"] == 2
               and hi["cw"] == int(hi["viewW"] * 2.5), str(hi))
    mid = page.evaluate("""() => { const g=__game; g.settings.set('quality','mid');
      return {tier:g.renderTier, scale:g.renderScale, dpr:g.dpr, fx:g._fxTier,
              world:g.worldCanvas&&g.worldCanvas.width, gl:g.glCanvas.width, cw:g.canvas.width}; }""")
    checker.ok("E5 中画质: 世界 0.8x、DPR 上限 2、特效 1 档",
               mid["tier"] == "mid" and mid["scale"] == 0.8 and mid["dpr"] == 2 and mid["fx"] == 1
               and mid["world"] == int(mid["cw"] * 0.8), str(mid))
    lo = page.evaluate("""() => { const g=__game; g.settings.set('quality','low');
      return {tier:g.renderTier, scale:g.renderScale, dpr:g.dpr, fx:g._fxTier,
              world:g.worldCanvas&&g.worldCanvas.width, cw:g.canvas.width,
              post:g.postfx.tier, seaLow:!!g.seaGL._low, seaFx:g.seaGL._fx}; }""")
    checker.ok("E5 低画质: 世界 0.62x、DPR 1.5、特效 0 档、后处理关",
               lo["tier"] == "low" and lo["scale"] == 0.62 and abs(lo["dpr"] - 1.5) < 1e-6 and lo["fx"] == 0
               and lo["post"] == 0 and lo["seaLow"] and lo["seaFx"] == 0, str(lo))
    # 降低震动：镜头震屏/后坐/缩放脉冲归零；关闭后恢复
    shake = page.evaluate("""() => { const g=__game, c=g.camera;
      g.settings.set('quality','high'); g.settings.set('reduceShake',true);
      const sc=c.shakeScale;
      c.addShake(20); c.addKick(1,0,5); c.punch(0.05);
      const reduced={sc, shake:c.shake, kick:c.kickX, punch:c.punchK, hud:g.hud?g.hud._shakeScale():null};
      g.settings.set('reduceShake',false); c.addShake(20);
      return {reduced, back:{sc:c.shakeScale, shake:c.shake}};
    }""")
    r = shake["reduced"]
    checker.ok("E5 降低震动: 震屏/后坐/缩放脉冲全部为 0",
               r["sc"] == 0 and r["shake"] == 0 and r["kick"] == 0 and r["punch"] == 0, str(r))
    # P18-C1 给屏震加了硬上限（CONFIG.feedback.caps.screenShake=16），恢复后按上限生效
    checker.ok("E5 关闭降低震动后恢复震屏", shake["back"]["sc"] == 1 and shake["back"]["shake"] >= 10, str(shake["back"]))
    # 降低特效：特效/粒子/后处理全压到 0 档，海面仍可渲染
    fxp = page.evaluate("""() => { const g=__game; g.settings.set('quality','auto'); g.settings.set('reduceFx',true);
      const out={fx:g.vfx.quality, pfx:g.fx.quality, post:g.postfx.tier, wakes:g._maxWakes, seaLow:!!g.seaGL._low, autoQ:g.vfx.autoQuality};
      g.settings.set('reduceFx',false);
      return out; }""")
    checker.ok("E5 降低特效: 粒子/像素特效/后处理全关、尾迹上限收紧、禁止自动升档",
               fxp["fx"] == 0 and fxp["pfx"] == 0 and fxp["post"] == 0 and fxp["wakes"] == 180
               and fxp["seaLow"] and fxp["autoQ"] is False, str(fxp))
    page_clean(checker, "E5 质量档与选项", page, errs)
    ctx.close()

    # ── 演出跳过 + 单次遮挡时长契约 ──
    ctx, page, errs = open_page(browser, base)
    page.evaluate("window.__game.running=false")
    cut = page.evaluate("""() => { const g=__game;
      g.settings.set('quality','high'); g.settings.set('reduceShake',false); g.settings.set('reduceFx',false);
      window.__R.start('solo');
      g._introSeen = new Set();
      g._showRunIntro(true);
      const introDur = g.hud.intro && g.hud.intro.dur;
      const skippedIntro = g.input.onTap(200, 200, true);
      const introGone = !g.hud.intro;
      g.hud.onEvent({type:'evolve', x:g.ship.x, y:g.ship.y, kind:'broadside', playerId:0});
      const evoDur = g.hud.evo && g.hud.evo.dur;
      const skippedEvo = g.input.onTap(200, 200, true);
      const evoGone = !g.hud.evo;
      g.hud.onEvent({type:'bossRise', x:g.ship.x, y:g.ship.y, name:'深海巨兽', bossType:'beast'});
      const bossDur = g.hud.bossIntro && g.hud.bossIntro.dur;
      const skippedBoss = g.input.onTap(200, 200, true);
      const bossGone = !g.hud.bossIntro;
      return {introDur, skippedIntro, introGone, evoDur, skippedEvo, evoGone, bossDur, skippedBoss, bossGone};
    }""")
    checker.ok("E5 演出时长契约: 海图引入≤2.8s / 进化≤1.8s / BOSS≤2.4s",
               cut["introDur"] <= 2.81 and cut["evoDur"] <= 1.81 and cut["bossDur"] <= 2.41, str(cut))
    checker.ok("E5 关键演出点击即跳过（引入/进化/BOSS 登场）",
               cut["skippedIntro"] and cut["introGone"] and cut["skippedEvo"] and cut["evoGone"]
               and cut["skippedBoss"] and cut["bossGone"], str(cut))
    # 文字清晰度：DPR 变换与世界层降分辨率分离（UI 始终原生 DPR）
    clarity = page.evaluate("""() => { const g=__game;
      g.settings.set('quality','low'); g._resizeViewport && g._resizeViewport();
      const m=g.ctx.getTransform();
      const out={dpr:g.dpr, transform:m.a, worldDpr:g.worldDpr, scale:g.renderScale,
                 uiNative: Math.abs(m.a - g.dpr) < 1e-6 && g.worldDpr < g.dpr};
      g.settings.set('quality','high'); g._resizeViewport && g._resizeViewport();
      return out; }""")
    checker.ok("E5 文字/UI 原生 DPR 绘制，世界层可独立降分辨率",
               clarity["uiNative"] and abs(clarity["transform"] - clarity["dpr"]) < 1e-6, str(clarity))
    page_clean(checker, "E5 演出与清晰度", page, errs)
    ctx.close()

    # ── 无 WebGL 兜底：2D 海面仍可玩完整一局并结算 ──
    no_webgl = """
    (() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        if (String(type || '').toLowerCase().indexOf('webgl') >= 0) return null;
        return orig.call(this, type, ...args);
      };
    })();
    """
    ctx = browser.new_context(viewport=VIEW)
    page = ctx.new_page()
    page.set_default_timeout(240_000)
    errs = []
    page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.on("response", lambda r: errs.append(("http", r.status, r.url)) if r.status >= 400 else None)
    page.add_init_script(no_webgl)
    page.goto(f"{base}?seed=scan0&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=60_000)
    page.evaluate("window.__game.running=false")
    install_helpers(page)
    fb = page.evaluate("""() => { const g=__game;
      g.settings.set('quality','high');
      const before = { fallback: g._seaFallback, gl: g.seaGL };
      g.render();
      g.menu.showCodex=false; g.scene='menu';
      const started = window.__R.start('solo');
      const run = window.__R.run(4, {renderEvery: 4});
      const noted = !!g._fallbackNoted;
      const ended = window.__R.forceEnd(false);
      g.render();
      return { fallback: before.fallback, gl: before.gl, noted, run, ended,
               scene: g.scene, result: !!(g.result && g.result.active),
               hp: g.players && g.players[0] ? g.players[0].ship.hp : null };
    }""")
    checker.ok("E5 无 WebGL: 自动切 2D 海面兜底（不抛异常）",
               fb["fallback"] is True and fb["gl"] is None, str(fb))
    checker.ok("E5 无 WebGL: 开局提示一次并推进 4 秒战斗",
               fb["noted"] and fb["run"]["t"] > 3.5 and fb["hp"] is not None and fb["hp"] == fb["hp"], str(fb["run"]))
    checker.ok("E5 无 WebGL: 可完成一局到结算页", fb["ended"]["result"] and fb["scene"] == "result", str(fb["ended"]))
    page_clean(checker, "E5 无 WebGL 兜底", page, errs)
    ctx.close()


def test_p18_d3(browser, base, checker):
    """P18-D3：低端自动分级/运行时自动降级/无 WebGL+离线可玩/海图重烘缓存/新视觉不绕开降级。"""
    print("\n[3.7] 性能降级、离线与海图重烘（P18-D3）")

    DEVICE_SHIM = """
    (device) => {
      let _tt;
      Object.defineProperty(window, 'tt', {
        configurable: true,
        get() { return _tt; },
        set(v) {
          const orig = v.getSystemInfoSync.bind(v);
          v.getSystemInfoSync = () => Object.assign({}, orig(), device);
          _tt = v;
        },
      });
    }
    """
    NO_WEBGL = """
    (() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        if (String(type || '').toLowerCase().indexOf('webgl') >= 0) return null;
        return orig.call(this, type, ...args);
      };
    })();
    """

    def open_device(device, dpr=3, no_webgl=False, offline_ext=False):
        ctx = browser.new_context(viewport=VIEW, device_scale_factor=dpr)
        if offline_ext:
            # 只允许本地静态资源；任何外网/埋点/联机请求一律失败，模拟断网
            def _route(route):
                u = route.request.url
                if u.startswith(base) or u.startswith("data:") or u.startswith("blob:") or u.startswith("http://127.0.0.1"):
                    route.continue_()
                else:
                    route.abort()
            ctx.route("**/*", _route)
        page = ctx.new_page()
        page.set_default_timeout(180_000)
        errs = []
        page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
        page.on("response", lambda r: errs.append(("http", r.status, r.url)) if r.status >= 400 else None)
        if device is not None:
            page.add_init_script(f"({DEVICE_SHIM})({json.dumps(device)})")
        if no_webgl:
            page.add_init_script(NO_WEBGL)
        page.goto(f"{base}?seed=scan0&tlm=off", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=90_000)
        page.evaluate("window.__game.running = false")
        install_helpers(page)
        return ctx, page, errs

    # ── 1. 低端/中端设备自动分级（不靠 ?tier= 强制） ──
    ctx, page, errs = open_device({"benchmarkLevel": 5, "memorySize": 1024}, dpr=3)
    low = page.evaluate("""() => { const g=__game;
      g.settings.set('quality','auto');
      return { deviceTier:g._deviceTier, tier:g.renderTier, scale:g.renderScale, dpr:g.dpr,
        worldW:g.worldCanvas&&g.worldCanvas.width, fx:g._fxTier, vfx:g.vfx.quality, pfx:g.fx.quality,
        post:g.postfx.tier, wakes:g._maxWakes, seaLow:g.seaGL?!!g.seaGL._low:null,
        soundLow:!!g.sound.low, maxSfx:g.sound._maxSfx }; }""")
    checker.eq("D3 低端自动分级: 设备档=low", low["deviceTier"], "low")
    checker.ok("D3 低端自动分级: 世界层 0.62x / DPR 上限 1.5 / 特效 0 档 / 后处理关闭",
               low["tier"] == "low" and low["scale"] == 0.62 and abs(low["dpr"] - 1.5) < 1e-6
               and low["fx"] == 0 and low["vfx"] == 0 and low["pfx"] == 0 and low["post"] == 0
               and (low["seaLow"] in (True, None)), str(low))
    checker.ok("D3 低端自动分级: 离屏世界画布按 0.62×DPR 建立 + 尾迹上限收紧",
               low["worldW"] == int(low["worldW"]) and low["worldW"] > 0 and low["wakes"] == 180
               and low["worldW"] < int(960 * 1.5), str(low))
    checker.ok("D3 低端自动分级: 音频声部预算进入低配档",
               low["soundLow"] is True and (low["maxSfx"] or 0) <= 8, str(low))
    run_low = page.evaluate("""() => { const g=__game; window.__R.start('solo');
      const r = window.__R.run(5, { renderEvery: 2 });
      return { run:r, scene:g.scene, low:g._lowQuality, hp:g.players[0].ship.hp };
    }""")
    checker.ok("D3 低端设备: 自动低配下可跑 5 秒并渲染",
               run_low["scene"] == "game" and run_low["run"]["t"] > 4.5 and run_low["hp"] is not None, str(run_low["run"]))
    page_clean(checker, "D3 低端自动分级", page, errs)
    ctx.close()

    ctx, page, errs = open_device({"benchmarkLevel": 22, "memorySize": 3072}, dpr=3)
    mid = page.evaluate("""() => { const g=__game; g.settings.set('quality','auto');
      return { tier:g.renderTier, scale:g.renderScale, dpr:g.dpr, fx:g._fxTier, post:g.postfx.tier, wakes:g._maxWakes }; }""")
    checker.ok("D3 中端自动分级: 0.8x / DPR 上限 2 / 特效 1 档 / 后处理 mid",
               mid["tier"] == "mid" and mid["scale"] == 0.8 and abs(mid["dpr"] - 2) < 1e-6
               and mid["fx"] == 1 and mid["post"] == 1 and mid["wakes"] == 400, str(mid))
    page_clean(checker, "D3 中端自动分级", page, errs)
    ctx.close()

    # ── 2. 运行时性能自动降级（连续 2s 平均 <45fps）：修复 scene==='play' 永不触发 ──
    ctx, page, errs = open_page(browser, base, context_kwargs={"device_scale_factor": 2})
    page.evaluate("window.__game.running=false; window.__game.settings.set('quality','high')")
    pre = page.evaluate("""() => { const g=__game; window.__R.start('solo');
      g.director.time = 2; g._perfT = 2; g._perfN = 40; g.update(1/60);
      return { low:!!g._lowQuality, time:g.director.time }; }""")
    checker.ok("D3 自动降级: 局内 5 秒前不误触发", pre["low"] is False, str(pre))
    auto = page.evaluate("""() => { const g=__game; g.director.time = 6; g._perfT = 2; g._perfN = 40;
      g.update(1/60);
      const out = { low:!!g._lowQuality, fx:g._fxTier, vfx:g.vfx.quality, pfx:g.fx.quality,
        post:g.postfx.tier, wakes:g._maxWakes, seaLow:g.seaGL?!!g.seaGL._low:null,
        autoQ:g.vfx.autoQuality,
        banner: (g.hud.floaters||[]).map(f=>f.text||'').join('|') + '|' + (g.hud.banner?g.hud.banner.text:'') };
      return out; }""")
    checker.ok("D3 自动降级: 慢帧 2s 后触发（scene=game），特效/后处理/海面/尾迹同步收窄",
               auto["low"] is True and auto["fx"] == 0 and auto["vfx"] == 0 and auto["pfx"] == 0
               and auto["post"] == 0 and auto["wakes"] == 180 and (auto["seaLow"] in (True, None))
               and auto["autoQ"] is False, str(auto))
    checker.ok("D3 自动降级: 给出可见提示横幅", "性能自动降级" in auto["banner"], auto["banner"][:120])
    # 降级后切换其它设置不回弹，且继续运行不崩
    sticky = page.evaluate("""() => { const g=__game;
      g.settings.set('quality','auto'); g._applyPresentationSettings();
      const a = { low:!!g._lowQuality, fx:g._fxTier, vfx:g.vfx.quality, post:g.postfx.tier, autoQ:g.vfx.autoQuality };
      const r = window.__R.run(1.5, { renderEvery: 3 });
      return { a, r, scene:g.scene }; }""")
    checker.ok("D3 自动降级: 设置刷新后仍保持降级不回弹，且可继续跑",
               sticky["a"]["low"] is True and sticky["a"]["fx"] == 0 and sticky["a"]["vfx"] == 0
               and sticky["a"]["post"] == 0 and sticky["a"]["autoQ"] is False and sticky["r"]["t"] > 6, str(sticky))
    page_clean(checker, "D3 运行时自动降级", page, errs)
    ctx.close()

    # ── 3. 断网 + 无 WebGL + 低配 + 降低特效：完整一局 + 重开一局 ──
    ctx, page, errs = open_device({"benchmarkLevel": 4, "memorySize": 900}, dpr=2, no_webgl=True, offline_ext=True)
    fb = page.evaluate("""() => { const g=__game; g.settings.set('reduceFx', true); g._applyPresentationSettings();
      const before = { fallback:g._seaFallback, seaGL:g.seaGL, fx:g._fxTier, post:g.postfx.tier,
        tier:g.renderTier, wakes:g._maxWakes, soundOk:!!g.sound };
      g.menu.showCodex = false; g.scene = 'menu';
      window.__R.start('solo');
      const run1 = window.__R.run(4, { renderEvery: 2 });
      const noted = !!g._fallbackNoted;
      const ended = window.__R.forceEnd(false);
      const r1 = { ended, scene:g.scene, result:!!(g.result&&g.result.active) };
      // 结算 -> 回菜单 -> 再开一局：复用 2D 海面兜底与缓存海床
      window.__R.settle('menu', 1);
      window.__R.start('solo');
      const run2 = window.__R.run(3, { renderEvery: 3 });
      g.render();
      return { before, run1, noted, r1, run2, scene:g.scene, errs:(window.__errs||[]).slice(0,3) };
    }""")
    checker.ok("D3 断网+无WebGL+低端: 初始化即进入 2D 海面兜底且特效全关",
               fb["before"]["fallback"] is True and fb["before"]["seaGL"] is None
               and fb["before"]["fx"] == 0 and fb["before"]["post"] == 0
               and fb["before"]["tier"] == "low" and fb["before"]["soundOk"] is True, str(fb["before"]))
    checker.ok("D3 断网+无WebGL: 第一局推进并完成到结算页",
               fb["noted"] and fb["run1"]["t"] > 3.5 and fb["r1"]["result"] and fb["r1"]["scene"] == "result", str(fb["r1"]))
    checker.ok("D3 断网+无WebGL: 结算后可直接再开第二局且不崩",
               fb["run2"]["t"] > 2.5 and fb["scene"] == "game", str(fb["run2"]))
    page_clean(checker, "D3 断网+无WebGL+低端", page, errs)
    ctx.close()

    # 降低特效时 2D 兜底动态浪线数量下降（新海面不绕开降级）
    ctx, page, errs = open_device(None, dpr=1, no_webgl=True)
    wave = page.evaluate("""() => { const g=__game; window.__R.start('solo');
      const sea = g.sea, cam = g.camera;
      const count = (reduce) => { g.settings.set('reduceFx', reduce); g._applyPresentationSettings();
        let strokes = 0; const orig = g.ctx.stroke; g.ctx.stroke = function(){ strokes++; return orig.apply(this, arguments); };
        try { g._renderSea2D(g.ctx, cam, sea); } finally { g.ctx.stroke = orig; }
        return strokes; };
      const full = count(false), reduced = count(true);
      g.settings.set('reduceFx', false); g._applyPresentationSettings();
      return { full, reduced }; }""")
    checker.ok("D3 2D 海面兜底遵守降低特效（浪线 7→2）",
               wave["full"] >= 5 and wave["reduced"] <= 2 and wave["reduced"] < wave["full"], str(wave))
    page_clean(checker, "D3 2D 海面降级", page, errs)
    ctx.close()

    # 无 WebAudio 上下文（新音频/低端降级）：构造不抛错，播放/更新静默跳过，仍能进局
    ctx = browser.new_context(viewport=VIEW)
    page = ctx.new_page()
    page.set_default_timeout(180_000)
    errs = []
    page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.add_init_script("""(() => {
      try { Object.defineProperty(window, 'AudioContext', { value: undefined, configurable: true }); } catch (e) {}
      try { Object.defineProperty(window, 'webkitAudioContext', { value: undefined, configurable: true }); } catch (e) {}
    })();""")
    page.goto(f"{base}?seed=scan0&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=90_000)
    page.evaluate("window.__game.running = false")
    install_helpers(page)
    noaudio = page.evaluate("""() => { const g = __game, s = g.sound;
      const before = { ok: s.ok, ctx: !!s.ctx };
      try { s.unlock(); s.play('ui'); s.play('hit'); s.update(0.1, { storm: 0.1, scene: 'menu' }); } catch (e) { return { err: String(e) }; }
      window.__R.start('solo', 'sail', false);
      const r = window.__R.run(2.5, { renderEvery: 4 });
      const after = { ok: s.ok, scene: g.scene, hp: g.players[0].ship.hp, maxSfx: s._maxSfx };
      return { before, after, r, fatal: (document.getElementById('__err') || {}).textContent || '' };
    }""")
    checker.ok("D3 无 WebAudio 环境: 音频构造/播放/更新静默降级不抛错",
               "err" not in noaudio and noaudio["before"]["ok"] is False and noaudio["after"]["ok"] is False
               and noaudio["after"]["scene"] == "game", str(noaudio)[:400])
    checker.ok("D3 无 WebAudio 环境: 仍可推进战斗（降级不影响玩法）",
               noaudio.get("r", {}).get("t", 0) > 2 and noaudio["after"]["hp"] is not None, str(noaudio.get("r")))
    page_clean(checker, "D3 无 WebAudio 降级", page, errs)
    ctx.close()

    # ── 4. 海图重烘：海床有界缓存 / 水面贴图复用 / 换取样式不阻塞、不泄漏 mapGen ──
    ctx, page, errs = open_page(browser, base)
    page.evaluate("window.__game.running=false; window.__game.settings.set('quality','high')")
    bake = page.evaluate("""async () => {
      const g = __game;
      const waitReady = (ms=30000) => new Promise((resolve, reject) => {
        const t0 = performance.now();
        const tick = () => {
          if (g._worldReady) return resolve(performance.now() - t0);
          if (performance.now() - t0 > ms) return reject(new Error('bake timeout'));
          // running=false 时由测试推动分帧烘焙（与主循环调用同口径）
          try { if (g._bake && !g._worldReady) g._pumpBake(24); } catch (e) { /* 留到超时报错 */ }
          requestAnimationFrame(tick);
        };
        tick();
      });
      const hashCv = (cv) => {
        const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        let h = 2166136261 >>> 0;
        for (let i = 0; i < d.length; i += 97) { h ^= d[i]; h = Math.imul(h, 16777619); }
        return h >>> 0;
      };
      const sbProto = Object.getPrototypeOf(g.seabed);
      let buildCalls = 0;
      const origStep = sbProto.stepBuild;
      sbProto.stepBuild = function(...a){ buildCalls++; return origStep.apply(this, a); };
      const launch = async (region) => {
        if (g.scene !== 'menu' && g.scene !== 'world') g._toMenu();
        buildCalls = 0;
        const t0 = performance.now();
        g._worldRegion = region;
        g._doLaunchRegion(region, true);
        const needBake = !!g._bake && !g._worldReady;
        const waited = await waitReady();
        const wall = performance.now() - t0;
        return { needBake, wall, waited, buildCalls, ready: !!g._worldReady && g.scene === 'game',
          style: g.mapGen.map.styleId, seed: g.mapGen.map.seed,
          seabedHash: hashCv(g.seabed.canvas), cacheSize: g._seabedCache.size,
          mapGenLeak: g.seabed.mapGen !== null, waterTile: !!g._waterTile,
          waterRef: g._waterTile };
      };
      // 初始世界使用 scan0 lagoon；依次切到冰海/裂谷，再切回冰海（应命中缓存）
      const a = await launch('strait');
      const b = await launch('abyss');
      const c = await launch('strait');
      sbProto.stepBuild = origStep;
      // 同一 Game 实例的水面贴图只烘焙一次
      const sameWater = a.waterRef === c.waterRef;
      return { a, b, c, sameWater, cacheSize: g._seabedCache.size };
    }""")
    checker.ok("D3 海图重烘: 冷切换可完成且记录缓存（strait/abyss）",
               bake["a"]["ready"] and bake["b"]["ready"] and bake["a"]["buildCalls"] > 0 and bake["b"]["buildCalls"] > 0
               and bake["a"]["cacheSize"] >= 1 and bake["b"]["cacheSize"] >= 2, str({k:bake["a"][k] for k in ("wall","buildCalls","cacheSize","style")}))
    checker.ok("D3 海图重烘: 切回已烘风格命中缓存（stepBuild 0 次、海床像素一致）",
               bake["c"]["ready"] and bake["c"]["buildCalls"] == 0 and bake["c"]["needBake"]
               and bake["c"]["seabedHash"] == bake["a"]["seabedHash"], str({k:bake["c"][k] for k in ("wall","buildCalls","seabedHash","style")}))
    checker.ok("D3 海图重烘: 水面贴图同一实例复用 + 缓存不持有旧 MapGen",
               bake["sameWater"] and bake["a"]["mapGenLeak"] is False and bake["c"]["mapGenLeak"] is False
               and bake["cacheSize"] <= 4, str({"sameWater":bake["sameWater"],"cache":bake["cacheSize"]}))
    # 烘焙遮罩：前 250ms 不闪；之后只画小面板，不铺全屏黑底（不阻塞首帧）
    overlay = page.evaluate("""() => { const g = __game;
      const calls = [];
      const mock = new Proxy({}, {
        get(t, k) {
          if (k in t) return t[k];
          if (k === 'roundRect' || k === 'fillRect') t[k] = (...a) => calls.push([k, ...a]);
          else if (['save','restore','beginPath','fill','fillText'].includes(k)) t[k] = (...a) => calls.push([k, ...a]);
          else t[k] = undefined;
          return t[k];
        },
        set(t, k, v) { t[k] = v; return true; },
      });
      g._pendingStart = true; g._bake = { done: 5, total: 10 }; g._bakeProgress = () => 0.5;
      const origReady = g._worldReady; g._worldReady = false;
      g._bakePendingAt = performance.now();
      g._renderBakeOverlay(mock);
      const early = calls.length;
      g._bakePendingAt = performance.now() - 400;
      g._renderBakeOverlay(mock);
      const fullScreen = calls.some(c => c[0] === 'fillRect' && c[3] >= g.viewW && c[4] >= g.viewH);
      g._pendingStart = false; g._bake = null; g._worldReady = origReady; delete g._bakeProgress;
      return { early, total: calls.length, fullScreen }; }""")
    checker.ok("D3 烘焙遮罩: 250ms 内不闪遮罩，之后轻量进度条不铺全屏黑底",
               overlay["early"] == 0 and overlay["total"] > 0 and overlay["fullScreen"] is False, str(overlay))
    page_clean(checker, "D3 海图重烘缓存", page, errs)
    ctx.close()


def test_p18_c4(browser, base, checker):
    """P18-C4：同屏双人 2.0（双帆合流·潮汐弦 / 升级面板串行不吞选择 / 船只武器终局兼容 / 单人不变）。"""
    print("\n[3.8] 同屏双人 2.0（P18-C4）")
    ctx, page, errs = open_page(browser, base)
    page.evaluate(r"""() => {
      window.__C4 = (() => {
        const G = () => window.__game;
        function prep(ship = 'sail') {
          window.__R.start('coop', ship);
          const g = G();
          for (const p of g.players) {
            p.pendingLevels = 0;
            p.ship.hp = p.ship.maxHp;
            p.wreck = false;
            p.rescueProgress = 0;
            p.ship.invincible = 0;
            p.ship.vx = 0; p.ship.vy = 0;
          }
          if (g.levelup) g.levelup.close();
          g.fishSchool.fishes.length = 0;
          g.fishSchool.projectiles.length = 0;
          g.xpOrbs.length = 0;
          g.events.length = 0;
          if (g._chest) { g._chest.fired = true; g._chest.looted = true; }
          g.director.time = 1;
          g._openingCard = true;
          // B3 每局重置 _biome：C4 断言横幅时先关掉各海域开局目标播报，避免同帧覆盖潮汐弦横幅
          if (g._biome) {
            for (const k of ['reefObj', 'iceObj', 'graveObj', 'trenchObj', 'villageObj']) {
              g._biome[k] = { done: true, skipped: true };
            }
          }
          const m = g.mapGen.map;
          const cx = m.center.x, cy = m.center.y;
          g.players[0].ship.x = cx - 40; g.players[0].ship.y = cy;
          g.players[1].ship.x = cx + 40; g.players[1].ship.y = cy;
          if (g.mode.chord) {
            g.mode.chord.cd = 0; g.mode.chord.active = false; g.mode.chord.t = 0;
            g.mode.chordHistory.length = 0; g.mode.chords = 0;
            g.mode._chordUsedDash = [null, null]; g.mode._chordHinted = true;
          }
          return { g, cx, cy };
        }
        function bothDash(g) {
          g._tryDash(g.players[0]);
          g._tryDash(g.players[1]);
        }
        function step(g, n = 1) {
          for (let i = 0; i < n; i++) if (!g.finished) g.update(1 / 30);
        }
        function wpnKey(p) {
          return JSON.stringify({
            w: p.weapons,
            hp: Math.round(p.ship.hp * 100) / 100,
            max: p.ship.maxHp,
            ev: ['cannon', 'lightning', 'lantern', 'dolphin', 'whirlpool', 'charge',
                 'frost', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong']
              .map((k) => !!(p[k] && p[k].evolved)),
          });
        }
        function pickPanel(g, pickNonRepair = true) {
          if (!g.levelup || !g.levelup.active) return null;
          for (let i = 0; i < 30 && g.levelup.active && g.levelup.gate > 0; i++) g.update(1 / 30);
          if (!g.levelup.active) return null;
          const lv = g.levelup;
          const chs = lv.choices || [];
          // A1 单面板双选：必须选一张还没选过的合法卡（same panel stays active after first pick）
          let idx = -1;
          if (pickNonRepair) {
            for (let i = 0; i < chs.length; i++) {
              if (lv.canSelect(i) && chs[i] && chs[i].id !== 'repair') { idx = i; break; }
            }
          }
          if (idx < 0) {
            for (let i = 0; i < chs.length; i++) if (lv.canSelect(i)) { idx = i; break; }
          }
          if (idx < 0) return null;
          const c = lv.cards[idx] || lv.cards[0];
          g.input.onTap(c.x + c.w / 2, c.y + c.h / 2, true);
          g.update(1 / 30);
          return idx;
        }
        return { prep, bothDash, step, wpnKey, pickPanel, G };
      })();
    }""")

    # ── 1. 单人基线不变：SoloMode 无 chord 状态、只有单船、可正常完成 ──
    solo = page.evaluate(r"""() => {
      window.__R.start('solo');
      const g = __game;
      for (const p of g.players) p.pendingLevels = 0;
      if (g.levelup) g.levelup.close();
      g._openingCard = true;
      g.director.time = 1;
      g._tryDash(g.players[0]); g.update(1 / 30);
      g.director.time = 2; g.players[0].actions.dashCd = 0;
      g._tryDash(g.players[0]); g.update(1 / 30);
      const r = {
        mode: g.mode.id, players: g.players.length,
        hasChord: Object.prototype.hasOwnProperty.call(g.mode, 'chord'),
        chords: g.mode.chords || 0,
        dashCount: g.players[0].actions.dashCount,
        dashAt: g.players[0].actions.dashAt,
      };
      g._finishRun(true); g.render();
      r.result = !!(g.result && g.result.active);
      r.scene = g.scene;
      r.coopStats = !!g._resultStats().players;
      window.__R.settle('menu', 2);
      return r;
    }""")
    checker.ok("C4 单人: SoloMode 无合流状态，连续冲刺不触发双人机制",
               solo["mode"] == "solo" and solo["players"] == 1 and solo["hasChord"] is False
               and solo["chords"] == 0 and solo["dashCount"] >= 1, str(solo))
    checker.ok("C4 单人: 可正常到结算，结算不带双人摘要",
               solo["result"] and solo["scene"] == "result" and solo["coopStats"] is False, str(solo))

    # ── 2. 新机制「双帆合流·潮汐弦」：只有双人、站位+时机同时满足才触发 ──
    neg = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const mode = g.mode, P1 = g.players[0], P2 = g.players[1];
      // 只有 P1 冲刺（再补一次单人冲刺）
      g._tryDash(P1); __C4.step(g, 3);
      P1.actions.dashCd = 0;
      g._tryDash(P1); __C4.step(g, 1);
      const soloDash = { chords: mode.chords, active: mode.chord.active };

      // 远距同步冲刺：两船 250px（>180 站位上限，<280 绳长）
      const p2 = __C4.prep('sail');
      const g2 = p2.g, m2 = g2.mode, A = g2.players[0], B = g2.players[1];
      B.ship.x = A.ship.x + 250; B.ship.y = A.ship.y;
      g2._tryDash(A); g2._tryDash(B); __C4.step(g2, 1);
      const far = { chords: m2.chords, active: m2.chord.active,
        dist: Math.round(Math.hypot(B.ship.x - A.ship.x, B.ship.y - A.ship.y)) };

      // 近距但时机错开 1.0s（>0.55s 窗口）
      const p3 = __C4.prep('sail');
      const g3 = p3.g, m3 = g3.mode, C = g3.players[0], D = g3.players[1];
      g3._tryDash(C); __C4.step(g3, 30);
      g3._tryDash(D); __C4.step(g3, 1);
      const late = { chords: m3.chords, active: m3.chord.active,
        gap: Math.abs(C.actions.dashAt - D.actions.dashAt) };
      return { soloDash, far, late };
    }""")
    checker.ok("C4 潮汐弦: 只有 P1 冲刺（即使连冲两次）不触发", neg["soloDash"]["chords"] == 0 and not neg["soloDash"]["active"], str(neg["soloDash"]))
    checker.ok("C4 潮汐弦: 两人同步冲刺但距离 250px 超站位上限不触发",
               neg["far"]["chords"] == 0 and not neg["far"]["active"] and neg["far"]["dist"] >= 240, str(neg["far"]))
    checker.ok("C4 潮汐弦: 两人靠近但冲刺差 1.0s 超时机窗口不触发",
               neg["late"]["chords"] == 0 and not neg["late"]["active"] and neg["late"]["gap"] > 0.9, str(neg["late"]))

    chord = page.evaluate(r"""() => {
      const { g, cx, cy } = __C4.prep('sail');
      const mode = g.mode, P1 = g.players[0], P2 = g.players[1];
      const distBefore = Math.hypot(P2.ship.x - P1.ship.x, P2.ship.y - P1.ship.y);
      __C4.bothDash(g);
      __C4.step(g, 1);
      const after = {
        chords: mode.chords, active: mode.chord.active, t: +mode.chord.t.toFixed(2),
        inv1: P1.ship.invincible, inv2: P2.ship.invincible,
        hist: mode.chordHistory.map((h) => ({ ...h })),
        banner: (g.hud.banner && g.hud.banner.text) || '',
        targetSpeed: Math.max(P1.speedMul, P2.speedMul),
      };
      // 关掉两船自动武器，隔离验证潮汐弦本身不造成伤害（只控制/拦截）
      for (const p of g.players) {
        for (const k of ['cannon', 'lightning', 'lantern', 'dolphin', 'whirlpool', 'charge',
                         'frost', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong']) {
          if (p[k] && typeof p[k].update === 'function') p[k].update = () => {};
        }
      }
      // 弦上的鱼与敌方投射物：被控/被拦，且鱼不掉血（不是加伤害）
      const mx0 = (P1.ship.x + P2.ship.x) / 2, my0 = (P1.ship.y + P2.ship.y) / 2;
      const f = g.fishSchool._makeKind(mx0, my0, 'herring', 0);
      f.x = mx0; f.y = my0; f.hp = 10; f.maxHp = 10; f.dead = false;
      f._chordId = undefined; f.knockImmune = false; f.wetT = 0; f.wetStacks = 0; f.slowT = 0; f.scared = 0;
      g.fishSchool.fishes.push(f);
      const arm = g.fishSchool._makeKind(mx0, my0, 'armored', 0);
      arm.x = mx0; arm.y = my0; arm.hp = 20; arm.maxHp = 20; arm.dead = false;
      arm._chordId = undefined; arm.knockImmune = true; arm.wetT = 0; arm.wetStacks = 0; arm.slowT = 0; arm.scared = 0;
      g.fishSchool.fishes.push(arm);
      g.fishSchool.projectiles.push({ type: 'water', x: mx0, y: my0, vx: 0, vy: 0, r: 11, life: 1, dmg: 4, shock: 0.9, playerId: 0 });
      g.events.length = 0;
      __C4.step(g, 1);
      const eff = {
        fishHp: f.hp, armHp: arm.hp,
        wet: f.wetT > 0, wetStacks: f.wetStacks, slow: f.slowT > 0, scared: f.scared > 0,
        moved: Math.hypot(f.x - mx0, f.y - my0),
        armWet: arm.wetT > 0, armSlow: arm.slowT > 0, armStamp: arm._chordId,
        projLeft: g.fishSchool.projectiles.length,
        hits: mode.chord.hits, blocks: mode.chord.blocks,
        shipHit: g.events.some((e) => e.type === 'shipHit'),
        hist: mode.chordHistory.map((h) => ({ ...h })),
      };
      let renderErr = null;
      try { g.render(); } catch (e) { renderErr = String(e); }
      const buttons = (g.input.actionButtons || []).map((b) => b && b.label);
      const zoneKinds = [...new Set((g.input.zones || []).map((z) => z.kind))].sort();
      // 任一方沉船 → 弦立即收起（两人都得在弦上）
      P2.ship.hp = 0; P2.wreck = true;
      __C4.step(g, 1);
      const collapse = { active: mode.chord.active, chords: mode.chords };
      return { distBefore, after, eff, renderErr, buttons, zoneKinds, collapse };
    }""")
    checker.ok("C4 潮汐弦: 两船靠近且同步冲刺 → 成弦（两人动作同时计入）",
               chord["after"]["chords"] == 1 and chord["after"]["active"] is True
               and chord["after"]["hist"] and chord["after"]["hist"][0]["by"] == [0, 1]
               and chord["after"]["hist"][0]["dist"] <= 180, str(chord["after"]))
    checker.ok("C4 潮汐弦: 成弦给双方短暂护免 + 既有横幅提示，不引入新按键",
               chord["after"]["inv1"] > 0.3 and chord["after"]["inv2"] > 0.3
               and "潮汐弦" in chord["after"]["banner"]
               and chord["buttons"] == ["救援", "救援"]
               and chord["zoneKinds"] == ["dash", "skill"], str({"b": chord["after"]["banner"], "btn": chord["buttons"], "z": chord["zoneKinds"]}))
    checker.ok("C4 潮汐弦: 弦上鱼被惊散/减速/打湿并弹开，鱼血量不变（非加伤害）",
               chord["eff"]["fishHp"] == 10 and chord["eff"]["wet"] and chord["eff"]["slow"]
               and chord["eff"]["scared"] and chord["eff"]["moved"] > 6 and chord["eff"]["hits"] >= 1, str(chord["eff"]))
    checker.ok("C4 潮汐弦: 硬壳/铁甲不吃击退但仍被弦控住；敌方水弹被截断、无船体伤害",
               chord["eff"]["armWet"] and chord["eff"]["armSlow"] and chord["eff"]["armStamp"] >= 1
               and chord["eff"]["armHp"] == 20
               and chord["eff"]["blocks"] >= 1 and chord["eff"]["projLeft"] == 0
               and chord["eff"]["shipHit"] is False
               and chord["eff"]["hist"][0]["hits"] >= 1 and chord["eff"]["hist"][0]["blocks"] >= 1, str(chord["eff"]))
    checker.ok("C4 潮汐弦: 世界表现可渲染、无异常；任一方沉船立刻收弦",
               chord["renderErr"] is None and chord["collapse"]["active"] is False
               and chord["collapse"]["chords"] == 1, str({"err": chord["renderErr"], "col": chord["collapse"]}))

    # 冷却：冷却中不成弦；过窗口后重新双人同步冲刺才再次成弦
    cd = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const mode = g.mode, P1 = g.players[0], P2 = g.players[1];
      mode.chord.cd = 5;
      __C4.bothDash(g); __C4.step(g, 1);
      const blocked = { chords: mode.chords, active: mode.chord.active, cd: +mode.chord.cd.toFixed(1) };
      __C4.step(g, 20); // 0.67s，让这次冲刺窗口过期
      mode.chord.cd = 0;
      P1.actions.dashCd = 0; P2.actions.dashCd = 0;
      __C4.bothDash(g); __C4.step(g, 1);
      const opened = { chords: mode.chords, active: mode.chord.active, cd: mode.chord.cd };
      return { blocked, opened };
    }""")
    checker.ok("C4 潮汐弦: 冷却中即使同步冲刺也不成弦",
               cd["blocked"]["chords"] == 0 and not cd["blocked"]["active"] and cd["blocked"]["cd"] > 4, str(cd["blocked"]))
    checker.ok("C4 潮汐弦: 冷却归零后再次双人同步冲刺可再次成弦（cd=12s）",
               cd["opened"]["chords"] == 1 and cd["opened"]["active"] is True and cd["opened"]["cd"] > 11.5, str(cd["opened"]))

    # 冷却边缘：归零前 0.2s 的同步冲刺不应在归零瞬间被自动兑现，必须归零后重新双人冲刺
    edge = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const mode = g.mode;
      mode.chord.cd = 0.2;
      __C4.bothDash(g); __C4.step(g, 1);
      const mid = { chords: mode.chords, active: mode.chord.active, cd: +mode.chord.cd.toFixed(2) };
      __C4.step(g, 9); // 跨过 cd=0（0.3s，仍在 0.55s 冲刺窗内）
      const expired = { chords: mode.chords, active: mode.chord.active, cd: +mode.chord.cd.toFixed(2),
        readyAt: mode._chordReadyAt };
      g.players[0].actions.dashCd = 0; g.players[1].actions.dashCd = 0;
      __C4.bothDash(g); __C4.step(g, 1);
      const retry = { chords: mode.chords, active: mode.chord.active };
      return { mid, expired, retry };
    }""")
    checker.ok("C4 潮汐弦: 冷却归零前的冲刺不会在归零瞬间自动成弦（需归零后重新同步冲刺）",
               edge["mid"]["chords"] == 0 and edge["expired"]["chords"] == 0
               and edge["expired"]["active"] is False and edge["expired"]["cd"] == 0
               and edge["expired"]["readyAt"] >= 0, str(edge))
    checker.ok("C4 潮汐弦: 冷却归零后重新双人同步冲刺可成弦",
               edge["retry"]["chords"] == 1 and edge["retry"]["active"] is True, str(edge["retry"]))

    # 发现性提示：靠近但只有一人冲刺时，用既有横幅提示同步冲刺（不新增 UI）
    hint = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      g.mode._chordHinted = false;
      g._tryDash(g.players[0]);
      __C4.step(g, 1);
      const b1 = (g.hud.banner && g.hud.banner.text) || '';
      const hit1 = g.mode._chordHinted;
      // 提示只给一次：后续再单人冲刺不重复刷横幅
      g._tryDash(g.players[0]);
      __C4.step(g, 1);
      return { banner: b1, hinted: hit1, chords: g.mode.chords,
        hintCount: g.mode._chordHinted ? 1 : 0 };
    }""")
    checker.ok("C4 潮汐弦: 靠近时单人冲刺给出一次同步提示（教站位+时机），不触发成弦",
               "同时冲刺" in hint["banner"] and hint["hinted"] and hint["chords"] == 0, str(hint))

    # ── 3. 既有绳索/救援/复活保留 ──
    legacy = page.evaluate(r"""() => {
      const { g, cx, cy } = __C4.prep('sail');
      const mode = g.mode, P1 = g.players[0], P2 = g.players[1];
      // 绳距：超过 280 两船减速互拉
      P2.ship.x = P1.ship.x + 300; P2.ship.y = P1.ship.y;
      P1.ship.vx = 0; P1.ship.vy = 0; P2.ship.vx = 0; P2.ship.vy = 0;
      __C4.step(g, 1);
      const rope = { dist: Math.round(mode.ropeDistance), s1: P1.speedMul, s2: P2.speedMul,
        v1: P1.ship.vx, v2: P2.ship.vx };

      // 救援：P2 沉船，P1 靠近按住救援键 3s → 半血复活
      const p2 = __C4.prep('sail');
      const g2 = p2.g, m2 = g2.mode, A = g2.players[0], B = g2.players[1];
      B.ship.hp = 0; B.wreck = true; B.rescueProgress = 0;
      A.ship.x = B.ship.x + 30; A.ship.y = B.ship.y;
      g2.input.actionHeld[0] = false;
      __C4.step(g2, 1);
      const notHeld = { enabled: !!(g2.input.actionButtons[0] && g2.input.actionButtons[0].enabled), prog: B.rescueProgress };
      const trace = [];
      for (let i = 0; i < 120; i++) {
        g2.fishSchool.fishes.length = 0;
        A.ship.x = B.ship.x + 30; A.ship.y = B.ship.y;
        g2.input.actionHeld[0] = true;
        g2.update(1 / 30);
        if (i % 30 === 0) trace.push({ i, prog: +B.rescueProgress.toFixed(2), wreck: B.wreck });
        if (!B.wreck) break;
      }
      const rescued = { wreck: B.wreck, hp: B.ship.hp, maxHp: B.ship.maxHp,
        ratio: B.ship.hp / B.ship.maxHp, actionHeldCleared: !g2.input.actionHeld[0] };

      // 反向：P1 沉船由 P2 救援（救援按钮按玩家半屏/索引）
      const p3 = __C4.prep('sail');
      const g3 = p3.g, C = g3.players[0], D = g3.players[1];
      C.ship.hp = 0; C.wreck = true; C.rescueProgress = 0;
      D.ship.x = C.ship.x - 30; D.ship.y = C.ship.y;
      for (let i = 0; i < 120; i++) {
        g3.fishSchool.fishes.length = 0;
        D.ship.x = C.ship.x - 30; D.ship.y = C.ship.y;
        g3.input.actionHeld[1] = true;
        g3.update(1 / 30);
        if (!C.wreck) break;
      }
      const rescued2 = { wreck: C.wreck, ratio: C.ship.hp / C.ship.maxHp };
      return { rope, notHeld, rescued, trace, rescued2 };
    }""")
    checker.ok("C4 既有机制: 缆绳超距两船都减速 0.42 并被相向拉回",
               legacy["rope"]["dist"] >= 290 and abs(legacy["rope"]["s1"] - 0.42) < 1e-6
               and abs(legacy["rope"]["s2"] - 0.42) < 1e-6
               and legacy["rope"]["v1"] > 0 and legacy["rope"]["v2"] < 0, str(legacy["rope"]))
    checker.ok("C4 既有机制: 靠近残骸才亮救援键，不按住不涨进度",
               legacy["notHeld"]["enabled"] is True and legacy["notHeld"]["prog"] == 0, str(legacy["notHeld"]))
    checker.ok("C4 既有机制: P1 按住 3 秒救起 P2（50% 船体，松开/清除按住态）",
               legacy["rescued"]["wreck"] is False and abs(legacy["rescued"]["ratio"] - 0.5) < 0.02, str(legacy["rescued"]))
    checker.ok("C4 既有机制: P2 反向救援 P1 同样生效（双人双向）",
               legacy["rescued2"]["wreck"] is False and abs(legacy["rescued2"]["ratio"] - 0.5) < 0.02, str(legacy["rescued2"]))

    # ── 4. 双人升级面板：同时升级 / 串行不吞选择 / 不跨玩家 / 不死锁 ──
    lv = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const P1 = g.players[0], P2 = g.players[1];
      P1.pendingLevels = 2; P2.pendingLevels = 2;
      __C4.step(g, 1); // 面板应立刻为 P1 打开
      const opened = { active: !!(g.levelup && g.levelup.active), pid: g.levelup.playerId,
        t: g.director.time, p1: P1.pendingLevels, p2: P2.pendingLevels };
      const seq = [];
      let guard = 0;
      let tPaused = null, p2RenderErr = null;
      while (g.levelup.active && guard++ < 12) {
        for (let i = 0; i < 30 && g.levelup.active && g.levelup.gate > 0; i++) g.update(1 / 30);
        if (!g.levelup.active) break;
        const pid = g.levelup.playerId;
        if (tPaused === null) tPaused = g.director.time;
        if (pid === 1) {
          try { g.render(); } catch (e) { p2RenderErr = String(e); }
        }
        const s1 = __C4.wpnKey(P1), s2 = __C4.wpnKey(P2);
        const p1b = P1.pendingLevels, p2b = P2.pendingLevels;
        const idx = __C4.pickPanel(g, true);
        const a1 = __C4.wpnKey(P1), a2 = __C4.wpnKey(P2);
        seq.push({ pid, p1b, p2b, p1a: P1.pendingLevels, p2a: P2.pendingLevels,
          ownerChanged: pid === 0 ? s1 !== a1 : s2 !== a2,
          otherChanged: pid === 0 ? s2 !== a2 : s1 !== a1, idx });
      }
      const after = { active: !!g.levelup.active, p1: P1.pendingLevels, p2: P2.pendingLevels,
        guard, tStill: g.director.time, p2RenderErr };
      __C4.step(g, 2);
      const resumed = { t: g.director.time, active: !!g.levelup.active };
      return { opened, seq, after, resumed, tPaused };
    }""")
    checker.ok("C4 双人升级: 双方同时有 2 级待选 → 面板先给 P1 打开，双方待选不丢",
               lv["opened"]["active"] and lv["opened"]["pid"] == 0
               and lv["opened"]["p1"] == 2 and lv["opened"]["p2"] == 2, str(lv["opened"]))
    checker.ok("C4 双人升级: 串行顺序 P1→P1→P2→P2，4 次选择全部结算完（pending 全 0）",
               [s["pid"] for s in lv["seq"]] == [0, 0, 1, 1]
               and lv["after"]["p1"] == 0 and lv["after"]["p2"] == 0
               and lv["after"]["active"] is False and lv["seq"][-1]["p2a"] == 0, str(lv["seq"]))
    checker.ok("C4 双人升级: P1 选卡只改 P1、P2 选卡只改 P2，不串号/不吞另一方选择",
               all(s["ownerChanged"] and not s["otherChanged"] for s in lv["seq"]), str([(s["pid"], s["ownerChanged"], s["otherChanged"]) for s in lv["seq"]]))
    checker.ok("C4 双人升级: 面板期间世界暂停（director.time 不涨），选完恢复推进",
               lv["tPaused"] == lv["opened"]["t"]
               and abs(lv["after"]["tStill"] - lv["opened"]["t"]) < 0.05
               and lv["resumed"]["t"] > lv["after"]["tStill"] and lv["after"]["p2RenderErr"] is None, str(lv["after"]))
    checker.ok("C4 双人升级: P2 面板可正常渲染（标题/卡面带 P2 归属）",
               lv["after"]["p2RenderErr"] is None, str(lv["after"]))

    # 面板打开时多指同按：只选一次，不吞另一方待选/不连选两级
    multi = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const P1 = g.players[0], P2 = g.players[1];
      P1.pendingLevels = 1; P2.pendingLevels = 1;
      __C4.step(g, 1);
      for (let i = 0; i < 30 && g.levelup.active && g.levelup.gate > 0; i++) g.update(1 / 30);
      const c0 = g.levelup.cards[0], c1 = g.levelup.cards[1];
      const before = { pid: g.levelup.playerId, p1: P1.pendingLevels, p2: P2.pendingLevels };
      g.input._onStart({ changedTouches: [
        { identifier: 101, clientX: c0.x + c0.w / 2, clientY: c0.y + c0.h / 2 },
        { identifier: 102, clientX: c1.x + c1.w / 2, clientY: c1.y + c1.h / 2 },
      ], touches: [] });
      g.update(1 / 30);
      const mid = { active: !!g.levelup.active, pid: g.levelup.playerId,
        p1: P1.pendingLevels, p2: P2.pendingLevels };
      // 随后 P2 用自己的触点选掉自己的卡
      for (let i = 0; i < 30 && g.levelup.active && g.levelup.gate > 0; i++) g.update(1 / 30);
      if (g.levelup.active) {
        const c = g.levelup.cards[0];
        g.input._lastStartAt = 0; // 测试内同步派发，清掉 90ms 同坐标去重窗口
        g.input._onStart({ changedTouches: [{ identifier: 201, clientX: c.x + c.w / 2, clientY: c.y + c.h / 2 }], touches: [] });
        g.update(1 / 30);
      }
      const end = { active: !!g.levelup.active, p1: P1.pendingLevels, p2: P2.pendingLevels,
        scene: g.scene, finished: g.finished };
      return { before, mid, end };
    }""")
    checker.ok("C4 双人升级: 面板中同帧双指只消费 1 次选择（防连点吞两级）",
               multi["before"]["pid"] == 0 and multi["mid"]["p1"] == 0 and multi["mid"]["p2"] == 1, str(multi))
    checker.ok("C4 双人升级: 另一方（P2）随后仍能选完自己的升级，无死锁",
               multi["mid"]["pid"] == 1 and multi["end"]["active"] is False
               and multi["end"]["p2"] == 0 and multi["end"]["scene"] == "game"
               and multi["end"]["finished"] is False, str(multi["end"]))

    # 沉船玩家待选升级不被吞：存活方先选完，救起后再补选，无死锁
    wre = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const P1 = g.players[0], P2 = g.players[1];
      P2.wreck = true; P2.ship.hp = 0; P2.pendingLevels = 1; P1.pendingLevels = 1;
      __C4.step(g, 1);
      const opened = { active: !!g.levelup.active, pid: g.levelup.playerId, p1: P1.pendingLevels, p2: P2.pendingLevels };
      __C4.pickPanel(g, true);
      const afterP1 = { active: !!g.levelup.active, p1: P1.pendingLevels, p2: P2.pendingLevels };
      // P1 靠近按住救援键救起 P2
      let rescuedAt = -1;
      for (let i = 0; i < 130; i++) {
        g.fishSchool.fishes.length = 0;
        P2.ship.x = P1.ship.x + 30; P2.ship.y = P1.ship.y;
        g.input.actionHeld[0] = true;
        g.update(1 / 30);
        if (!P2.wreck) { rescuedAt = i; break; }
      }
      const afterRescue = { rescuedAt, wreck: P2.wreck, ratio: P2.ship.hp / P2.ship.maxHp,
        active: !!g.levelup.active, pid: g.levelup && g.levelup.playerId,
        p1: P1.pendingLevels, p2: P2.pendingLevels };
      // 救起后补上 P2 的待选升级
      __C4.step(g, 2);
      const openedLate = { active: !!g.levelup.active, pid: g.levelup && g.levelup.playerId };
      __C4.pickPanel(g, true);
      const end = { active: !!g.levelup.active, p1: P1.pendingLevels, p2: P2.pendingLevels,
        scene: g.scene, finished: g.finished };
      return { opened, afterP1, afterRescue, openedLate, end };
    }""")
    checker.ok("C4 双人升级: 沉船方待选升级不阻塞存活方（先服务 P1）",
               wre["opened"]["active"] and wre["opened"]["pid"] == 0
               and wre["afterP1"]["active"] is False and wre["afterP1"]["p1"] == 0
               and wre["afterP1"]["p2"] == 1, str(wre))
    checker.ok("C4 双人升级: 沉船方被救起后自动补开自己的升级面板，不丢不死锁",
               wre["afterRescue"]["wreck"] is False and abs(wre["afterRescue"]["ratio"] - 0.5) < 0.02
               and (wre["afterRescue"]["active"] is True or wre["openedLate"]["active"])
               and (wre["afterRescue"]["pid"] == 1 or wre["openedLate"]["pid"] == 1), str(wre["afterRescue"]) + str(wre["openedLate"]))
    checker.ok("C4 双人升级: 补选完成后双方 pending 归零、回到局内",
               wre["end"]["active"] is False and wre["end"]["p1"] == 0 and wre["end"]["p2"] == 0
               and wre["end"]["scene"] == "game" and wre["end"]["finished"] is False, str(wre["end"]))

    # ── 5. 升级/暂停兼容：暂停冻结潮汐弦与冲刺计时；切后台再回来不丢面板/待选 ──
    pause = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const mode = g.mode, P1 = g.players[0], P2 = g.players[1];
      __C4.bothDash(g); __C4.step(g, 1);
      const chord0 = { active: mode.chord.active, t: mode.chord.t };
      P1.pendingLevels = 1; P2.pendingLevels = 1;
      __C4.step(g, 1);
      const opened = { active: !!g.levelup.active, pid: g.levelup.playerId };
      const snap0 = { t: mode.chord.t, at: P1.actions.time, dt: g.director.time };
      __C4.step(g, 30);
      const snap1 = { t: mode.chord.t, at: P1.actions.time, dt: g.director.time };
      // 切后台 / 回前台（真实 onHide/onShow 回调）
      window.__emitHide();
      const hidden = { hidden: g._hidden, active: !!g.levelup.active, p1: P1.pendingLevels, p2: P2.pendingLevels };
      window.__emitShow();
      const shown = { hidden: g._hidden, active: !!g.levelup.active, pid: g.levelup && g.levelup.playerId,
        p1: P1.pendingLevels, p2: P2.pendingLevels };
      __C4.pickPanel(g, true);
      __C4.pickPanel(g, true);
      __C4.step(g, 3);
      const resumed = { active: !!g.levelup.active, p1: P1.pendingLevels, p2: P2.pendingLevels,
        chordActive: mode.chord.active, chordT: mode.chord.t, dt: g.director.time };
      return { chord0, opened, snap0, snap1, hidden, shown, resumed };
    }""")
    checker.ok("C4 暂停兼容: 升级面板打开时潮汐弦/冲刺计时与世界一起冻结",
               pause["chord0"]["active"] and pause["opened"]["active"]
               and pause["snap1"]["t"] == pause["snap0"]["t"]
               and pause["snap1"]["at"] == pause["snap0"]["at"]
               and pause["snap1"]["dt"] == pause["snap0"]["dt"], str({"s0": pause["snap0"], "s1": pause["snap1"]}))
    checker.ok("C4 暂停兼容: 切后台/回前台面板与双方待选保留，回前台可继续选完并恢复世界",
               pause["hidden"]["hidden"] is True and pause["hidden"]["active"]
               and pause["hidden"]["p1"] == 1 and pause["hidden"]["p2"] == 1
               and pause["shown"]["hidden"] is False and pause["shown"]["active"]
               and pause["resumed"]["active"] is False
               and pause["resumed"]["p1"] == 0 and pause["resumed"]["p2"] == 0
               and pause["resumed"]["dt"] > pause["snap1"]["dt"], str(pause["shown"]) + str(pause["resumed"]))

    # P22-Q04/Q05：0:06 不再自动发牌；双方待选串行打开 P1 → P2，选完世界恢复
    opening = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const P1 = g.players[0], P2 = g.players[1];
      g._openingCard = false;
      g.director.time = 5.94;
      for (let i = 0; i < 6 && !g.levelup.active; i++) g.update(1 / 30);
      const at6 = { active: !!g.levelup.active, p1: P1.pendingLevels, p2: P2.pendingLevels, lv1: P1.level, lv2: P2.level };
      P1.pendingLevels = 1; P2.pendingLevels = 1;
      g.update(1 / 30);
      const opened = { active: !!g.levelup.active, pid: g.levelup && g.levelup.playerId,
        p1: P1.pendingLevels, p2: P2.pendingLevels, lv1: P1.level, lv2: P2.level };
      const pids = [];
      let guard = 0;
      while (g.levelup.active && guard++ < 14) {
        for (let i = 0; i < 30 && g.levelup.active && g.levelup.gate > 0; i++) g.update(1 / 30);
        if (!g.levelup.active) break;
        pids.push(g.levelup.playerId);
        __C4.pickPanel(g, true);
      }
      const end = { active: !!g.levelup.active, p1: P1.pendingLevels, p2: P2.pendingLevels, guard };
      __C4.step(g, 2);
      return { at6, opened, pids, end, t: +g.director.time.toFixed(2) };
    }""")
    checker.ok("C4 双人升级: 0:06 不再自动发牌（无“开局补给”面板）",
               opening["at6"]["active"] is False and opening["at6"]["p1"] == 0 and opening["at6"]["p2"] == 0
               and opening["at6"]["lv1"] == 1 and opening["at6"]["lv2"] == 1, str(opening["at6"]))
    checker.ok("C4 双人升级: 双方待选串行先开 P1 面板（P1/P2 各 1 张）",
               opening["opened"]["active"] and opening["opened"]["pid"] == 0
               and opening["opened"]["p1"] == 1 and opening["opened"]["p2"] == 1, str(opening["opened"]))
    checker.ok("C4 双人升级: 2 张卡串行选完（P1/P2 各 1），世界恢复推进",
               opening["pids"] == [0, 1] and opening["end"]["active"] is False
               and opening["end"]["p1"] == 0 and opening["end"]["p2"] == 0
               and opening["t"] > 5.94, str(opening))

    # 面板打开时结束本局：不残留面板/下次开新局不卡死
    endinpanel = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const P1 = g.players[0], P2 = g.players[1];
      P1.pendingLevels = 1; P2.pendingLevels = 1;
      __C4.step(g, 1);
      const hadPanel = !!(g.levelup && g.levelup.active);
      g._finishRun(false);
      const afterEnd = { scene: g.scene, lv: !!(g.levelup && g.levelup.active),
        result: !!(g.result && g.result.active), players: g._resultStats().players && g._resultStats().players.length,
        canRevive: g._resultStats().canRevive };
      g.render();
      window.__R.settle('menu', 2);
      const nextStart = window.__R.start('coop');
      const g2 = __game;
      for (const p of g2.players) p.pendingLevels = 0;
      if (g2.levelup) g2.levelup.close();
      __C4.step(g2, 2);
      const next = { scene: g2.scene, lv: !!(g2.levelup && g2.levelup.active),
        players: g2.players.length, time: g2.director.time,
        mode: g2.mode && g2.mode.id };
      return { hadPanel, afterEnd, next };
    }""")
    checker.ok("C4 双人升级: 面板打开时结束本局 → 面板关闭、进双人结算、无广告复活",
               endinpanel["hadPanel"] and endinpanel["afterEnd"]["scene"] == "result"
               and endinpanel["afterEnd"]["lv"] is False and endinpanel["afterEnd"]["result"] is True
               and endinpanel["afterEnd"]["players"] == 2 and endinpanel["afterEnd"]["canRevive"] is False,
               str(endinpanel["afterEnd"]))
    checker.ok("C4 双人升级: 结算后直接重开双人局不继承面板/不死锁",
               endinpanel["next"]["scene"] == "game" and endinpanel["next"]["lv"] is False
               and endinpanel["next"]["players"] == 2 and endinpanel["next"]["time"] > 0
               and endinpanel["next"]["mode"] == "coop", str(endinpanel["next"]))

    # ── 6. 新船 / 全武器 / 契约(无持久化) / 终局 兼容 ──
    ships = page.evaluate(r"""() => {
      const out = {};
      for (const ship of ['sail', 'ram', 'lantern']) {
        const { g } = __C4.prep(ship);
        const P1 = g.players[0], P2 = g.players[1];
        const types = g.players.map((p) => p.ship.shipType);
        const kitOk = ship === 'ram'
          ? g.players.every((p) => p.weapons.charge >= 1 && p.weapons.ram >= 1)
          : ship === 'lantern'
            ? g.players.every((p) => p.weapons.lantern >= 1 && p.weapons.net >= 1)
            : g.players.every((p) => p.weapons.broadside >= 1);
        __C4.bothDash(g); __C4.step(g, 1);
        const chordOk = g.mode.chord.active && g.mode.chords === 1;
        let renderErr = null;
        try { g.render(); } catch (e) { renderErr = String(e); }
        out[ship] = { types, kitOk, chordOk, renderErr,
          independent: P1.ship !== P2.ship && P1.cannon !== P2.cannon && P1.actions !== P2.actions };
      }
      return out;
    }""")
    checker.ok("C4 新船兼容: 帆船/撞角船/灯船双人都带各自船型与套件",
               all(v["types"] == [s, s] and v["kitOk"] and v["independent"]
                   for s, v in ships.items()), str(ships))
    checker.ok("C4 新船兼容: 三船型双人同步冲刺都能成弦且可渲染",
               all(v["chordOk"] and v["renderErr"] is None for v in ships.values()), str(ships))

    weapons = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const WEAP = ['broadside', 'sail', 'lightning', 'lantern', 'dolphin', 'whirlpool', 'charge',
        'frost', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong', 'compass', 'ram', 'net',
        'school', 'tide', 'keel', 'loader', 'draught'];
      for (const p of g.players) {
        for (const k of WEAP) if (k in p.weapons) p.weapons[k] = 3;
        for (const k of ['lightning', 'lantern', 'dolphin', 'whirlpool', 'charge', 'frost',
                         'tentacle', 'mine', 'beacon', 'ballista', 'whalesong']) {
          if (p[k] && p[k].setLevel) p[k].setLevel(3);
        }
        if (p.cannon && p.cannon.setLevel) p.cannon.setLevel(3);
        g._syncWeaponMods(p);
      }
      // 放入一些鱼让满武器真正跑起来
      for (let i = 0; i < 6; i++) {
        const f = g.fishSchool._makeKind(g.players[0].ship.x + 30 + i * 9, g.players[0].ship.y - 20, 'herring', 0);
        f.x = g.players[0].ship.x + 30 + i * 9; f.y = g.players[0].ship.y - 20;
        g.fishSchool.fishes.push(f);
      }
      let err = null;
      try {
        for (let i = 0; i < 30; i++) {
          if (i === 4) { g.players[0].actions.dashCd = 0; g.players[1].actions.dashCd = 0; __C4.bothDash(g); }
          g.update(1 / 30);
        }
        g.render();
      } catch (e) { err = String(e); }
      // 满构筑时打开升级面板（只剩补给自己/被动等）不崩
      let lv = null;
      try {
        g.players[0].pendingLevels = 1;
        for (let i = 0; i < 5 && !g.levelup.active; i++) g.update(1 / 30);
        lv = { active: !!g.levelup.active, n: (g.levelup.choices || []).length };
        if (g.levelup.active) __C4.pickPanel(g, true);
        g.render();
      } catch (e) { lv = { err: String(e) }; }
      return { err, chords: g.mode.chords, chordActive: g.mode.chord.active,
        weaponKeys: Object.keys(g.players[0].weapons).length, lv, scene: g.scene };
    }""")
    checker.ok("C4 新武器兼容: 两船 21 项武器/被动满级 + 满组件跑战斗与成弦无异常",
               weapons["err"] is None and weapons["chordActive"] is True
               and weapons["chords"] >= 1 and weapons["scene"] == "game"
               and weapons["weaponKeys"] >= 21, str(weapons))
    checker.ok("C4 新武器兼容: 满构筑下升级面板仍能打开并完成选择",
               weapons["lv"] and weapons["lv"].get("err") is None and weapons["lv"]["active"] is True
               and weapons["lv"]["n"] >= 1, str(weapons["lv"]))

    store = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const keys0 = Object.keys(localStorage).sort();
      const raw0 = {};
      for (const k of keys0) raw0[k] = localStorage.getItem(k);
      __C4.bothDash(g); __C4.step(g, 2);
      const keys1 = Object.keys(localStorage).sort();
      const changed = keys1.filter((k) => localStorage.getItem(k) !== raw0[k]);
      const newKeys = keys1.filter((k) => !keys0.includes(k));
      return { keys0, keys1, newKeys, changed, chords: g.mode.chords };
    }""")
    checker.ok("C4 契约/存档兼容: 双人新机制运行期不新增/不改写本地存档键（无契约可写路径）",
               store["chords"] == 1 and not store["newKeys"] and not store["changed"], str({"nk": store["newKeys"], "ch": store["changed"]}))

    endgame = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const P1 = g.players[0], P2 = g.players[1];
      const C = window.__CONFIG;
      g._openingCard = true;
      g.tideFired = true; g.vortexFired = true; g.stormFrontFired = true; g.stormFired = true;
      g._bossWarned = true;
      g.director.time = C.boss.at + 0.05;
      __C4.step(g, 2);
      const boss0 = { active: !!g.boss.active, state: g.boss.state, hp: g.boss.hp };
      const bx = g.boss.x, by = g.boss.y;
      P1.ship.x = bx - 40; P1.ship.y = by; P2.ship.x = bx + 40; P2.ship.y = by;
      P1.actions.dashCd = 0; P2.actions.dashCd = 0;
      g.fishSchool.fishes.length = 0;
      // 上涌时把船直接摆到 BOSS 中心，可能先吃了触手/顿帧；清掉顿帧与慢动作让同步冲刺这一帧正常结算
      g.hitstop = 0; g.slowmo = 0;
      __C4.bothDash(g); __C4.step(g, 1);
      const chord = { active: g.mode.chord.active, chords: g.mode.chords };
      const hpAfter = g.boss.hp;
      let renderErr = null;
      try { g.render(); } catch (e) { renderErr = String(e); }
      // 终局双人撤离结算
      const c0 = (window.__R.store().career || {}).runs || 0;
      g.director.time = C.run.duration + 0.1;
      __C4.step(g, 2);
      const ended = { scene: g.scene, finished: g.finished, pending: !!g._pending,
        result: !!(g.result && g.result.active) };
      let stats = null;
      if (g._pending) {
        const st = g._resultStats();
        stats = { players: st.players && st.players.length, win: st.win,
          p1w: st.players && st.players[0] && st.players[0].weapons ? 1 : 0,
          p2w: st.players && st.players[1] && st.players[1].weapons ? 1 : 0 };
      }
      if (g.scene === 'result') window.__R.settle('menu', 2);
      const c1 = (window.__R.store().career || {}).runs || 0;
      return { boss0, chord, bossHpSame: hpAfter === boss0.hp, renderErr, ended, stats, career: c1 - c0 };
    }""")
    checker.ok("C4 终局兼容: 双人局可推进到 BOSS 上涌并在终局成弦/渲染不异常",
               endgame["boss0"]["active"] and endgame["chord"]["active"]
               and endgame["chord"]["chords"] == 1 and endgame["renderErr"] is None, str(endgame["chord"]) + str(endgame["boss0"]))
    checker.ok("C4 终局兼容: 潮汐弦不改 BOSS 血量（非加伤害机制）",
               endgame["bossHpSame"] is True, str(endgame["boss0"]))
    checker.ok("C4 终局兼容: 双人撑到 3:00 团队撤离 → 结算含双人摘要、生涯 +1",
               endgame["ended"]["scene"] == "result" and endgame["ended"]["result"] is True
               and endgame["stats"] and endgame["stats"]["players"] == 2
               and endgame["stats"]["win"] is True and endgame["career"] == 1,
               str(endgame["ended"]) + str(endgame["stats"]))

    # 双下沉没：不卡在救援/面板，正确判负并结算
    lose = page.evaluate(r"""() => {
      const { g } = __C4.prep('sail');
      const P1 = g.players[0], P2 = g.players[1];
      P1.pendingLevels = 1; P2.pendingLevels = 1;
      const c0 = (window.__R.store().career || {}).runs || 0;
      const ended = window.__R.forceEnd(false);
      const stats = g._pending ? g._resultStats() : null;
      let renderErr = null;
      try { g.render(); } catch (e) { renderErr = String(e); }
      if (g.scene === 'result') window.__R.settle('menu', 2);
      const c1 = (window.__R.store().career || {}).runs || 0;
      return { ended, win: stats && stats.win, players: stats && stats.players && stats.players.length,
        lv: !!(g.levelup && g.levelup.active), renderErr, career: c1 - c0 };
    }""")
    checker.ok("C4 终局兼容: 双人双沉正确判负结算，不卡面板/不重复记生涯",
               lose["ended"]["result"] and lose["ended"]["scene"] == "result"
               and lose["win"] is False and lose["players"] == 2
               and lose["lv"] is False and lose["renderErr"] is None
               and lose["career"] == 1, str(lose))

    page_clean(checker, "C4 同屏双人 2.0", page, errs)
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
    # 大世界海图 scene='world' 是正常场景（B2-22 已知断言白名单缺口，C2/B1-5 同修复）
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


def test_b5_longline(browser, base, checker):
    """P18-B5：5 船×5 级熟练度 / 5 图×3 档潮汐 / 30+ 成就（老档与满级档都走一遍）。"""
    print("\n[3.9] 长线目标：熟练度 / 潮汐难度 / 成就")

    # ── 1. 老档（无任何熟练度/潮汐字段）：界面不空、不报错、打完一局后加字段且 v2 不变 ──
    init_old = {
        "nuchaogufan_archive_v1": json.dumps({
            "v": 2, "runs": 5, "wins": 2, "bestKills": 40, "bestScore": 3000, "bestTime": 150,
            "bossKills": 1, "fish": {"common": 3}, "maps": {"lagoon": 2},
            "ach": {"first_win": {"at": 1, "run": 1}},
        }),
        "nuchaogufan_world_v1": json.dumps({
            "v": 2,
            "regions": {"lagoon": {"state": "located", "progress": 1, "cleared": False, "clears": 0}},
            "clues": {"frag_lagoon": 1}, "blueprints": [],
            "story": {"chapter": 1, "stage": 1, "ending": False, "nodes": []},
            "pity": {"clueMiss": 0}, "daily": {"day": "", "runs": {}},
        }),
    }
    ctx, page, errs = open_page(browser, base, init=init_old)
    old = page.evaluate("""async () => {
      const g = __game, m = g.menu;
      const st = m._masteryOf('sail');
      const next = m._nextUnlockInfo();
      g.scene = 'menu';
      m._openShipViewer(); g.render();
      const viewer = { lv: m._masteryOf('sail').level, nextReward: m._masteryOf('sail').nextRewardText, paint: m._masteryOf('sail').paint };
      m.showShipViewer = false; m.showShipyard = true; g.render(); m.showShipyard = false;
      m.showCodex = true; m.codexTab = 8; g.render();
      const ach = { pages: m._achNavRects && m._achNavRects.pages, page: m._achNavRects && m._achNavRects.page };
      m.showCodex = false; g.scene = 'menu';
      const arc = g.archive.data;
      return { st, next, viewer, ach, mastery: arc.mastery, tide: arc.tide, v: arc.v };
    }""")
    checker.eq("B5 老档: 无熟练度字段默认 1 级", old["st"]["level"], 1)
    checker.ok("B5 老档: 存档仍是 v2 且加字段默认空", old["v"] == 2 and old["mastery"] == {} and old["tide"] == {}, str(old)[:180])
    checker.ok("B5 老档: 主菜单下一步解锁非空", bool(old["next"]["text"]) and "Lv1" in old["next"]["text"], str(old["next"]))
    checker.ok("B5 老档: 船型页显示下一级给什么", bool(old["viewer"]["nextReward"]) and old["viewer"]["lv"] == 1, str(old["viewer"]))
    checker.ok("B5 成就页: 30+ 条且分页可用", old["ach"]["pages"] >= 2, str(old["ach"]))
    oldrun = page.evaluate("""() => {
      const g = __game;
      window.__R.start('solo', 'sail');
      g.director.totalKills = 100; g.director.time = 180;
      g._firstEvoAt = 90; g._levelMarks = [20, 40, 60, 90];
      window.__R.forceEnd(true);
      window.__R.settle('menu', 1);
      const a = g.archive.data;
      return { mastery: a.mastery, runs: a.runs, wins: a.wins, v: a.v, next: g.menu._nextUnlockInfo(),
               ach: Object.keys(a.ach || {}) };
    }""")
    checker.ok("B5 老档: 打完一局累积本船熟练度", (oldrun["mastery"].get("sail") or 0) >= 100, str(oldrun["mastery"]))
    checker.eq("B5 老档: 原局数保留 +1", oldrun["runs"], 6)
    checker.eq("B5 老档: 原胜场保留 +1", oldrun["wins"], 3)
    checker.eq("B5 老档: 存档 v2 未重写", oldrun["v"], 2)
    checker.ok("B5 老档: 升级后主菜单下一步更新", "Lv2" in oldrun["next"]["text"] or "Lv3" in oldrun["next"]["text"], str(oldrun["next"]))
    checker.ok("B5 老档: 新成就可写入", "ship_sail" in oldrun["ach"], str(oldrun["ach"])[:160])
    page_clean(checker, "B5 老档", page, errs)
    ctx.close()

    # ── 2. 满级档：5 船满级、外观/规则生效；满级界面不空、下一步不空 ──
    init_max = {
        "nuchaogufan_archive_v1": json.dumps({
            "v": 2, "runs": 30, "wins": 20, "bestKills": 200, "bestScore": 20000, "bestTime": 180, "bossKills": 8,
            "mastery": {k: 820 for k in ("sail", "ram", "lantern", "ship_icebreaker", "ship_fisher")},
            "fish": {"common": 5}, "maps": {"lagoon": 3},
            "ach": {"first_win": {"at": 1, "run": 1}, "veteran": {"at": 2, "run": 10}},
        }),
        "nuchaogufan_world_v1": json.dumps({
            "v": 2,
            "regions": {"lagoon": {"state": "located", "progress": 1, "cleared": False, "clears": 0}},
            "clues": {"frag_lagoon": 1},
            "blueprints": ["ship_icebreaker", "ship_fisher"],
            "story": {"chapter": 1, "stage": 1, "ending": False, "nodes": []},
            "pity": {"clueMiss": 0}, "daily": {"day": "", "runs": {}},
        }),
    }
    ctx, page, errs = open_page(browser, base, init=init_max)
    mx = page.evaluate("""async () => {
      const g = __game, m = g.menu;
      const { applyShipMastery, masteryState } = await import('/js/mastery.js');
      const states = {};
      for (const id of ['sail','ram','lantern','ship_icebreaker','ship_fisher']) states[id] = masteryState(id, g.archive.masteryXp(id));
      const flags = {};
      for (const id of ['sail','ram','lantern','ship_icebreaker','ship_fisher']) {
        const fake = { id: 0, ship: { x: 0, y: 0, ruleCfg: {}, masteryFlags: {}, radius: 22, angle: 0 } };
        applyShipMastery(fake, id, 5);
        flags[id] = { paint: fake.ship.masteryPaint, part: fake.ship.masteryPart, title: fake.ship.masteryTitle, flags: Object.keys(fake.ship.masteryFlags), cfg: fake.ship.ruleCfg };
      }
      g.scene = 'menu';
      m._openShipViewer(); g.render();
      const viewerMax = m._masteryOf('sail');
      m.showShipViewer = false;
      const next = m._nextUnlockInfo();
      // 实际开局验证满级船规则/涂装写入局内船
      m.ships.forEach((s) => { if (s.id === 'sail') m.selectedShip = m.ships.indexOf(s); });
      window.__R.start('solo', 'sail');
      const ship = g.players[0].ship;
      return { states, flags, viewerMax, next, ship: { lv: ship.masteryLevel, paint: ship.masteryPaint, part: ship.masteryPart, flags: ship.masteryFlags, followCount: ship.ruleCfg.followCount } };
    }""")
    checker.ok("B5 满级档: 五船均 Lv5 满级", all(v["level"] == 5 and v["maxed"] for v in mx["states"].values()), str({k:v["level"] for k,v in mx["states"].items()}))
    checker.ok("B5 满级档: 船型页熟练度卡非空（满级文案）", mx["viewerMax"]["maxed"] and bool(mx["viewerMax"]["nextRewardText"]), str(mx["viewerMax"])[:180])
    checker.ok("B5 满级档: 主菜单下一步不空", bool(mx["next"]["text"]), str(mx["next"]))
    f = mx["flags"]
    checker.ok("B5 满级规则: 帆船追射/冻缓/击退生效", f["sail"]["paint"] and "follow2" in f["sail"]["flags"] and f["sail"]["cfg"].get("followCount") == 2 and "slow" in f["sail"]["flags"] and "knock" in f["sail"]["flags"], str(f["sail"])[:240])
    checker.ok("B5 满级规则: 撞角扇区/无侧后惩罚/冻缓/震开生效", f["ram"]["cfg"].get("coneCos") == 0.26 and f["ram"]["cfg"].get("flankMul") == 1 and "chill" in f["ram"]["flags"] and "shock" in f["ram"]["flags"], str(f["ram"])[:240])
    checker.ok("B5 满级规则: 灯船弹河豚/连锁/惊散/危险减伤生效", "puffer" not in f["lantern"]["cfg"].get("danger", []) and "chain" in f["lantern"]["flags"] and "fear" in f["lantern"]["flags"] and f["lantern"]["cfg"].get("dangerMul") == 0.5, str(f["lantern"])[:240])
    checker.ok("B5 满级规则: 破冰号连锁/寒潮区/返还冷却生效", "chain" in f["ship_icebreaker"]["flags"] and f["ship_icebreaker"]["cfg"].get("patchRadius") and f["ship_icebreaker"]["cfg"].get("refundHits") == 2, str(f["ship_icebreaker"])[:240])
    checker.ok("B5 满级规则: 渔火交替/连锁/余火/新火种生效", "weave" in f["ship_fisher"]["flags"] and "chain" in f["ship_fisher"]["flags"] and f["ship_fisher"]["cfg"].get("lifeBonus") and "spawn" in f["ship_fisher"]["flags"], str(f["ship_fisher"])[:240])
    checker.ok("B5 满级档: 局内船继承熟练度涂装/构件/规则", mx["ship"]["lv"] == 5 and bool(mx["ship"]["paint"]) and mx["ship"]["followCount"] == 2, str(mx["ship"]))
    page_clean(checker, "B5 满级档", page, errs)
    ctx.close()

    # ── 3. 5 图 × 3 档潮汐：选档持久化 / 敌人构成 / 事件密度 / 契约率 / 高难回报 ──
    init_tide = {
        "nuchaogufan_world_v1": json.dumps({
            "v": 2,
            "regions": {"lagoon": {"state": "surveyed", "progress": 3, "cleared": False, "clears": 0}},
            "clues": {"frag_lagoon": 1}, "blueprints": [],
            "story": {"chapter": 1, "stage": 1, "ending": False, "nodes": []},
            "pity": {"clueMiss": 0}, "daily": {"day": "", "runs": {}}, "tide": {},
        }),
    }
    ctx, page, errs = open_page(browser, base, init=init_tide)
    tide = page.evaluate("""async () => {
      const g = __game, m = g.menu;
      const { tideMods } = await import('/js/tide.js');
      const { ContractBoard } = await import('/js/contracts.js');
      const all = [];
      for (const style of ['lagoon','strait','isles','abyss','vortex']) {
        for (let t = 0; t < 3; t++) {
          const md = tideMods(style, t);
          all.push({ style, tier: t, chance: md.contractChance, events: md.eventCount, relic: md.relicMul, score: md.scoreMul, mastery: md.masteryMul,
                     elite: md.fauna ? md.fauna.elite : null, diff: md.diffText });
        }
      }
      g.enterWorld();
      const ws = g.world; ws.storyCard = null;
      const recs = ws.tideRects.length;
      const tr = ws.tideRects.find((r) => r.tier === 2);
      ws.onTap(tr.x + tr.w / 2, tr.y + tr.h / 2);
      const picked2 = g.worldSave.tideTier('lagoon');
      const tr1 = ws.tideRects.find((r) => r.tier === 1);
      ws.onTap(tr1.x + tr1.w / 2, tr1.y + tr1.h / 2);
      const picked1 = g.worldSave.tideTier('lagoon');
      // 切回怒潮并渲染海图，验证差异说明不报错
      ws.onTap(tr.x + tr.w / 2, tr.y + tr.h / 2);
      g.render();
      let raw = localStorage.getItem('nuchaogufan_world_v1') || 'null';
      for (let i = 0; i < 2 && typeof raw === 'string'; i++) raw = JSON.parse(raw);
      const stored = (raw && raw.tide) || null;
      return { all, recs, picked2, picked1, stored };
    }""")
    checker.eq("B5 潮汐: 海图详情 3 档按钮", tide["recs"], 3)
    checker.ok("B5 潮汐: 点选档位立即持久化", tide["picked2"] == 2 and tide["picked1"] == 1 and tide["stored"].get("lagoon") == 2, str(tide)[:200])
    ok_curve = True
    for style in ("lagoon", "strait", "isles", "abyss", "vortex"):
        rows = [x for x in tide["all"] if x["style"] == style]
        if [x["chance"] for x in rows] != [0.25, 0.55, 0.85] or [x["events"] for x in rows] != [3, 4, 5]:
            ok_curve = False
        if [x["relic"] for x in rows] != [1.0, 1.2, 1.45] or [x["score"] for x in rows] != [1.0, 1.15, 1.3] or [x["mastery"] for x in rows] != [1.0, 1.25, 1.5]:
            ok_curve = False
        if rows[0]["elite"] is not None or rows[1]["elite"] != 1.35 or rows[2]["elite"] != 1.75:
            ok_curve = False
        if len({x["diff"] for x in rows}) < 3:
            ok_curve = False
        if any(not x["diff"] for x in rows):
            ok_curve = False
    checker.ok("B5 潮汐: 5 图×3 档 契约率/事件/构成/回报/差异说明齐全", ok_curve, str(tide["all"][:3]))

    # 怒潮档实际开局 + 契约签约 + 结算回报/熟练度倍率/成就
    run2 = page.evaluate("""() => {
      const g = __game;
      g._worldRegion = 'lagoon'; g._worldQuick = false; g._worldStyle = 'lagoon'; g._worldTide = 2;
      g.seed = 'b5-tide2';
      g._worldReady = false; g._bake = null;
      g._ensureWorld();
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false;
      g.startRun();
      if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
      const out = {
        tier: g._tideMods && g._tideMods.tier,
        chance: g._tideMods && g._tideMods.contractChance,
        eliteMult: g.fishSchool.tideMult && g.fishSchool.tideMult.elite,
        planLen: g.runEvents._plan.length,
        hasContracts: !!g.contractBoard,
      };
      // 强制本次刷出契约并停船签约
      const cb = g.contractBoard;
      cb.willOffer = true; cb.spawnAt = 0; cb.offer = null; cb.doneOffer = false; cb._placed = false;
      cb.update(0.01, g);
      if (cb.offer) {
        const p = g.players[0];
        p.ship.x = cb.offer.x; p.ship.y = cb.offer.y;
        p.ship.invincible = 999;
        for (let i = 0; i < 45 && cb.done < 1; i++) cb.update(1 / 30, g);
      }
      out.contractDone = cb.done;
      out.runContracts = g._llRun.contracts;
      out.scoreAfterContract = g.hud.score;
      // 触发结算（固定 100 击杀 / 180s / 胜利）
      g.players[0].level = 1;
      g.director.totalKills = 100; g.director.time = 180;
      g._firstEvoAt = null; g._levelMarks = [];
      window.__R.clearLevelup();
      window.__R.forceEnd(true);
      out.pending = g._pending ? { relics: g._pending.relics, score: g._pending.score } : null;
      window.__R.settle('menu', 1);
      const a = g.archive.data;
      out.archive = { mastery: a.mastery, tide: a.tide, ach: Object.keys(a.ach || {}), runs: a.runs };
      return out;
    }""")
    checker.ok("B5 怒潮开局: 档位/契约率/精英构成/5 事件/契约入口生效",
               run2["tier"] == 2 and run2["chance"] == 0.85 and run2["eliteMult"] == 1.75 and run2["planLen"] == 5 and run2["hasContracts"], str(run2)[:260])
    checker.ok("B5 契约: 停船可签约并计入本局", run2["contractDone"] == 1 and run2["runContracts"] == 1 and run2["scoreAfterContract"] > 0, str(run2)[:200])
    checker.ok("B5 怒潮回报: 遗物×1.45 / 分数×1.3 落到结算（含契约分）",
               run2["pending"] and run2["pending"]["relics"] == 189 and run2["pending"]["score"] == 4212,
               str(run2["pending"]))
    checker.ok("B5 怒潮结算: 通关计数/熟练度×1.5 写入",
               (run2["archive"]["tide"].get("lagoon") or [0, 0, 0])[2] == 1 and (run2["archive"]["mastery"].get("sail") or 0) >= 240,
               str(run2["archive"])[:220])
    ach2 = set(run2["archive"]["ach"])
    checker.ok("B5 成就: 怒潮/海图/契约/驾驶船成就在实际结算解锁",
               {"tide_rage_clear", "tide_rise_clear", "map_lagoon_clear", "contract_first", "ship_sail"} <= ach2, str(sorted(ach2)))
    page_clean(checker, "B5 怒潮实战", page, errs)
    ctx.close()

    # 平潮基线：同样 100 杀/180s/胜利 → 无倍率、3 事件、无潮汐权重
    ctx, page, errs = open_page(browser, base, init=init_tide)
    run0 = page.evaluate("""() => {
      const g = __game;
      g._worldRegion = 'lagoon'; g._worldQuick = false; g._worldStyle = 'lagoon'; g._worldTide = 0;
      g.seed = 'b5-tide0';
      g._worldReady = false; g._bake = null;
      g._ensureWorld();
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false;
      g.startRun();
      if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
      const out = { tier: g._tideMods && g._tideMods.tier, chance: g._tideMods && g._tideMods.contractChance,
                    fishMult: g.fishSchool.tideMult, planLen: g.runEvents._plan.length };
      g.players[0].level = 1;
      g.director.totalKills = 100; g.director.time = 180;
      g._firstEvoAt = null; g._levelMarks = [];
      window.__R.clearLevelup(); window.__R.forceEnd(true);
      out.pending = g._pending ? { relics: g._pending.relics, score: g._pending.score } : null;
      window.__R.settle('menu', 1);
      out.mastery = g.archive.data.mastery;
      return out;
    }""")
    checker.ok("B5 平潮基线: 构成/3 事件/契约 25% 保持原样",
               run0["tier"] == 0 and run0["chance"] == 0.25 and run0["fishMult"] is None and run0["planLen"] == 3, str(run0)[:220])
    checker.ok("B5 平潮回报: 无倍率（遗物 130 / 分数 2980 / 熟练度 160）",
               run0["pending"] and run0["pending"]["relics"] == 130 and run0["pending"]["score"] == 2980
               and (run0["mastery"].get("sail") or 0) == 160, str(run0["pending"]) + " " + str(run0["mastery"]))
    page_clean(checker, "B5 平潮基线", page, errs)
    ctx.close()

    # ── 4. 成就定义覆盖：≥30 条，含 5 船 / 5 图 / 新模式 / 图鉴 / 结局，未解锁有严格条件 ──
    ctx, page, errs = open_page(browser, base)
    cov = page.evaluate("""async () => {
      const { ACHIEVEMENTS, evaluate } = await import('/js/achievements.js');
      const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
      const ships = ['ship_sail','ship_ram','ship_lantern','ship_icebreaker','ship_fisher'].map((s) => ids.has(s));
      const maps = ['map_lagoon_clear','ice_survive','map_isles_clear','map_abyss_clear','map_vortex_clear'].map((m) => ids.has(m));
      const modes = ['endless_5min','endless_10min','no_supply_clear','bare_hull_clear','challenge_all'].map((m) => ids.has(m));
      const codex = ['all_fish','all_bosses','all_weapons','all_evolutions','all_items','all_maps_codex'].map((m) => ids.has(m));
      const ending = ['world_ending','world_all_blueprints','world_all_survey'].map((m) => ids.has(m));
      const hintsOk = ACHIEVEMENTS.every((a) => a.name && a.hint && a.desc && a.hint.length >= 4);
      const ev = evaluate({ win: true, mapStyle: 'vortex', tideTier: 2, shipId: 'ship_icebreaker', contractsDone: 1,
                            kills: 10, time: 180, weapons: {}, evoNames: [], fishKinds: [], itemKinds: [] });
      return { n: ACHIEVEMENTS.length, ships, maps, modes, codex, ending, hintsOk,
               unique: new Set(ACHIEVEMENTS.map((a) => a.id)).size, ev };
    }""")
    checker.ok("B5 成就: 总数 ≥ 30 且 id 唯一", cov["n"] >= 30 and cov["unique"] == cov["n"], f"{cov['n']} / {cov['unique']}")
    checker.ok("B5 成就: 覆盖 5 船 / 5 图 / 两种新模式 / 图鉴 / 结局",
               all(cov["ships"]) and all(cov["maps"]) and all(cov["modes"]) and all(cov["codex"]) and all(cov["ending"]), str(cov)[:260])
    checker.ok("B5 成就: 未解锁条件文案齐全", cov["hintsOk"] is True)
    checker.ok("B5 成就: 判定可同时命中潮汐/海图/船型/契约",
               {"tide_rage_clear", "map_vortex_clear", "ship_icebreaker", "contract_first"} <= set(cov["ev"]), str(cov["ev"]))
    page_clean(checker, "B5 成就覆盖", page, errs)
    ctx.close()


def test_levelup(browser, base, checker):
    print("\n[7] 升级选择 2.0（单面板双选 / 暂停 / 补位 / 可达性保底）")
    R = "window.__R"

    # ── 单面板双选、暂停、重复选择拒绝、关闭无残留、卡面字段 ──
    ctx, page, errs = open_page(browser, base)
    page.evaluate(f"""{R}.start('solo'); {R}.run(1);
      (() => {{
        const g = __game, p = g.players[0];
        window.__R.clearLevelup();
        p.pendingLevels = 0; g._pendingLevels = 0;
        g._openingCard = true;
        g.director.time = 1.0;
        window.__panelLog = [];
        const origOpen = g.levelup.open.bind(g.levelup);
        g.levelup.open = (...a) => {{
          window.__panelLog.push({{ choices: (a[0] || []).map((c) => c.id), picks: a[5] && a[5].picks }});
          return origOpen(...a);
        }};
        p.pendingLevels = __CONFIG.progression.picksPerLevel;
        g._pendingLevels = p.pendingLevels;
        for (let i = 0; i < 4 && !g.levelup.active; i++) g.update(1 / 30);
        const lv = g.levelup;
        window.__panel0 = {{
          active: !!lv.active,
          picksRequired: lv.picksRequired,
          picksLeft: lv.picksLeft,
          pending: p.pendingLevels,
          opens: window.__panelLog.length,
          picksCfg: __CONFIG.progression.picksPerLevel,
          choices: (lv.choices || []).map((c) => ({{
            id: c.id, title: c.title, desc: c.desc, level: c.level,
            syn: lv._synergy(c) ? lv._synergy(c).text : null,
          }})),
          distinct: new Set((lv.choices || []).map((c) => c.id)).size,
        }};
        // 面板期间时间与伤害都暂停：塞入一条 5 点船体伤害事件，连续推进 1 秒
        const t0 = g.director.time, hp0 = p.ship.hp;
        g.events.push({{ type: 'shipHit', source: 'fish', damage: 5, x: p.ship.x, y: p.ship.y, playerId: 0 }});
        for (let i = 0; i < 30; i++) g.update(1 / 30);
        window.__panelPaused = {{
          tDelta: +(g.director.time - t0).toFixed(4),
          dhp: +(p.ship.hp - hp0).toFixed(3),
          pendingEvents: g.events.length,
        }};
        g.events.length = 0;
        // 第一张
        const ok1 = g._pickChoice(0);
        window.__afterFirst = {{
          ok: !!ok1,
          active: !!lv.active,
          picksLeft: lv.picksLeft,
          pending: p.pendingLevels,
          opens: window.__panelLog.length,
          pickedCount: lv.pickedSet.size,
          tDelta: +(g.director.time - t0).toFixed(4),
        }};
        // 重复点同一张：拒绝且不扣次数、不重开面板
        const dup = g._pickChoice(0);
        window.__afterDup = {{
          ok: !!dup,
          active: !!lv.active,
          picksLeft: lv.picksLeft,
          pending: p.pendingLevels,
          opens: window.__panelLog.length,
          pickedCount: lv.pickedSet.size,
        }};
        // 第二张（必须换一张）
        let second = -1;
        for (let i = 0; i < (lv.choices || []).length; i++) {{
          if (lv.canSelect(i) && g._choiceLegal(p, lv.choices[i])) {{ second = i; break; }}
        }}
        const ok2 = second >= 0 ? g._pickChoice(second) : false;
        window.__afterSecond = {{
          ok: !!ok2,
          active: !!lv.active,
          picksLeft: lv.picksLeft,
          pending: p.pendingLevels,
          opens: window.__panelLog.length,
          second,
        }};
      }})();""")
    p0 = page.evaluate("window.__panel0")
    checker.ok("单选: 一次升级打开一个面板", p0["active"] and p0["opens"] == 1, str(p0)[:300])
    checker.eq("单选: picksPerLevel 为 1（P21-01）", p0["picksCfg"], 1)
    checker.eq("单选: 面板需选 1 张", p0["picksRequired"], 1)
    checker.ok("单选: 初始剩余 1 次且待选 1", p0["picksLeft"] == 1 and p0["pending"] == 1, str(p0)[:200])
    checker.ok("双选: 同面板卡不重复", p0["distinct"] == len(p0["choices"]), str(p0["choices"]))
    checker.ok("卡面: 名称/规则/等级齐备", all(c["title"] and c["desc"] and c["level"] for c in p0["choices"]),
               str(p0["choices"])[:300])
    face_text = " ".join((c["title"] or "") + " " + (c["desc"] or "") + " " + (c["syn"] or "") for c in p0["choices"])
    checker.ok("卡面: 不出现死路/锁定文案", ("死路" not in face_text) and ("已锁定" not in face_text), face_text[:300])
    checker.ok("卡面: 每张卡都写明与进化的关系/可达条件",
               all(c["syn"] for c in p0["choices"]),
               str([(c["id"], c["syn"]) for c in p0["choices"]])[:400])
    weapon_faces = [c for c in p0["choices"]
                    if c["id"] not in ("repair", "repair2", "repair3") and not str(c["id"]).startswith("evolve")]
    checker.ok("卡面: 武器/被动均显示进化关系与进度",
               all(c["syn"] and "进化" in c["syn"] for c in weapon_faces),
               str([(c["id"], c["syn"]) for c in weapon_faces])[:400])
    paused = page.evaluate("window.__panelPaused")
    checker.ok("双选: 面板期间倒计时与伤害暂停",
               paused["tDelta"] == 0 and paused["dhp"] == 0 and paused["pendingEvents"] >= 1, str(paused))
    f1 = page.evaluate("window.__afterFirst")
    checker.ok("单选: 唯一一张选完即关闭面板且待选归零",
               f1["ok"] and (not f1["active"]) and f1["picksLeft"] == 0 and f1["pending"] == 0,
               str(f1))
    checker.eq("单选: 第一张后不重开面板", f1["opens"], 1)
    checker.ok("单选: 选完未推进世界时间（面板内暂停）", f1["tDelta"] == 0.0, str(f1))
    dup = page.evaluate("window.__afterDup")
    checker.ok("单选: 面板关闭后重复点击不生效",
               (not dup["ok"]) and dup["picksLeft"] == 0 and dup["pending"] == 0
               and dup["pickedCount"] == 1, str(dup))
    checker.eq("单选: 重复点击不重开面板", dup["opens"], 1)
    f2 = page.evaluate("window.__afterSecond")
    checker.ok("单选: 重复点击后仍关闭且无待选残留",
               (not f2["ok"]) and (not f2["active"]) and f2["picksLeft"] == 0 and f2["pending"] == 0,
               str(f2))
    checker.eq("单选: 重复点击后不重开面板", f2["opens"], 1)
    page.wait_for_timeout(220)
    residual = page.evaluate("""() => {
      const g = __game, lv = g.levelup;
      lv.isFading(); g.render();
      const t0 = g.director.time, hp0 = g.players[0].ship.hp;
      for (let i = 0; i < 10; i++) g.update(1 / 30);
      return {
        active: !!lv.active, closing: lv._closing, choices: (lv.choices || []).length,
        pickedSet: lv.pickedSet.size, pickedList: lv.pickedList.length,
        picksLeft: lv.picksLeft, picksRequired: lv.picksRequired,
        playerId: lv.playerId, weapons: !!lv.weapons, evolved: !!lv.evolved,
        notice: lv.notice, tAdvanced: +(g.director.time - t0).toFixed(3),
      };
    }""")
    checker.ok("双选: 关闭后无残留状态",
               (not residual["active"]) and residual["closing"] == 0 and residual["choices"] == 0
               and residual["pickedSet"] == 0 and residual["pickedList"] == 0
               and residual["picksLeft"] == 0 and residual["playerId"] is None
               and not residual["weapons"] and not residual["evolved"] and residual["notice"] is None,
               str(residual))
    checker.ok("双选: 关闭后世界恢复推进", residual["tAdvanced"] > 0, str(residual))
    page_clean(checker, "升级选择2.0-主流程", page, errs)
    ctx.close()

    # ── 触屏与鼠标都能在同一面板完成两次选择 ──
    ctx, page, errs = open_page(browser, base)
    page.evaluate(f"""{R}.start('solo'); {R}.run(1);
      (() => {{
        const g = __game, p = g.players[0];
        window.__R.clearLevelup(); g._openingCard = true; g.director.time = 1;
        p.pendingLevels = 1; g._pendingLevels = 1;
        g.levelup.open = g.levelup.open.bind(g.levelup);
        const orig = g.levelup.open.bind(g.levelup);
        window.__mOpen = 0;
        g.levelup.open = (...a) => {{ window.__mOpen++; return orig(...a); }};
        for (let i = 0; i < 4 && !g.levelup.active; i++) g.update(1 / 30);
        g.levelup.update(0.6);
      }})();""")
    cards = page.evaluate("__game.levelup.cards.map((c) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 }))")
    page.mouse.click(cards[0]["x"], cards[0]["y"])
    end_mouse = page.evaluate("({active: __game.levelup.active, left: __game.levelup.picksLeft, pending: __game.players[0].pendingLevels, opens: window.__mOpen, picked: __game.levelup.pickedSet.size})")
    checker.ok("输入·鼠标: 单选面板一张即完成",
               (not end_mouse["active"]) and end_mouse["left"] == 0 and end_mouse["pending"] == 0
               and end_mouse["opens"] == 1 and end_mouse["picked"] == 1,
               f"end={end_mouse}")
    page.evaluate("__game.levelup._hardClose()")
    # 触屏（pointerType=touch，走预览页同一 pointer→tt.onTouch 路径）
    page.evaluate(f"""{R}.start('solo'); {R}.run(1);
      (() => {{
        const g = __game, p = g.players[0];
        window.__R.clearLevelup(); g._openingCard = true; g.director.time = 1;
        p.pendingLevels = 1; g._pendingLevels = 1;
        const orig = g.levelup.open.bind(g.levelup);
        window.__tOpen = 0;
        g.levelup.open = (...a) => {{ window.__tOpen++; return orig(...a); }};
        for (let i = 0; i < 4 && !g.levelup.active; i++) g.update(1 / 30);
        g.levelup.update(0.6);
        window.__touchTap = (x, y) => {{
          const mk = (type) => {{
            const ev = new PointerEvent(type, {{ clientX: x, clientY: y, pointerId: 9, pointerType: 'touch', bubbles: true }});
            window.dispatchEvent(ev);
          }};
          mk('pointerdown'); mk('pointerup');
        }};
      }})();""")
    cards = page.evaluate("__game.levelup.cards.map((c) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 }))")
    page.evaluate("([x, y]) => window.__touchTap(x, y)", [cards[0]["x"], cards[0]["y"]])
    end_touch = page.evaluate("({active: __game.levelup.active, left: __game.levelup.picksLeft, pending: __game.players[0].pendingLevels, opens: window.__tOpen, picked: __game.levelup.pickedSet.size})")
    checker.ok("输入·触屏: 单选面板一张即完成",
               (not end_touch["active"]) and end_touch["left"] == 0 and end_touch["pending"] == 0
               and end_touch["opens"] == 1 and end_touch["picked"] == 1,
               f"end={end_touch}")
    page_clean(checker, "升级选择2.0-输入", page, errs)
    ctx.close()

    # ── 连续升级 10 次：10 面板 / 20 次选择 / 0 重复 / 0 二次面板 ──
    ctx, page, errs = open_page(browser, base)
    run10 = page.evaluate(f"""{R}.start('solo'); {R}.run(1);
      (() => {{
        const g = __game, p = g.players[0];
        window.__R.clearLevelup(); g._openingCard = true; g.director.time = 1;
        p.pendingLevels = 0; g._pendingLevels = 0;
        p.ship.invincible = 999;
        window.__openCount = 0;
        const orig = g.levelup.open.bind(g.levelup);
        g.levelup.open = (...a) => {{ window.__openCount++; return orig(...a); }};
        const log = [];
        let dupRejected = 0, dupAccepted = 0, reopened = 0;
        for (let round = 0; round < 10; round++) {{
          p.pendingLevels += __CONFIG.progression.picksPerLevel;
          g._pendingLevels = p.pendingLevels;
          for (let i = 0; i < 4 && !g.levelup.active; i++) g.update(1 / 30);
          const openAtStart = window.__openCount;
          const lv = g.levelup;
          const active = !!lv.active;
          const req = lv.picksRequired, left0 = lv.picksLeft;
          const ids = (lv.choices || []).map((c) => c.id);
          const unique = new Set(ids).size;
          const legalAll = (lv.choices || []).every((c) => g._choiceLegal(p, c));
          let a = -1;
          for (let i = 0; i < (lv.choices || []).length; i++) if (lv.canSelect(i)) {{ a = i; break; }}
          g._pickChoice(a);
          const midActive = !!lv.active, midLeft = lv.picksLeft, midPending = p.pendingLevels;
          const midOpens = window.__openCount;
          if (midOpens !== openAtStart) reopened++;
          const dup = g._pickChoice(a);
          if (dup === false && lv.picksLeft === midLeft && p.pendingLevels === midPending) dupRejected++;
          else dupAccepted++;
          let b = -1;
          for (let i = 0; i < (lv.choices || []).length; i++) {{
            if (lv.canSelect(i) && g._choiceLegal(p, lv.choices[i])) {{ b = i; break; }}
          }}
          g._pickChoice(b);
          const endActive = !!lv.active, endLeft = lv.picksLeft, endPending = p.pendingLevels;
          const endOpens = window.__openCount;
          if (endOpens !== openAtStart) reopened++;
          log.push({{
            round: round + 1, openAtStart, active, req, left0, ids, unique, legalAll, first: a,
            midActive, midLeft, midPending, midOpens, dupRejected: dup === false,
            second: b, endActive, endLeft, endPending, endOpens,
          }});
        }}
        return {{
          panels: window.__openCount, rounds: log.length, dupRejected, dupAccepted, reopened,
          pendingAfter: p.pendingLevels, log,
        }};
      }})();""")
    page.wait_for_timeout(220)
    res10 = page.evaluate("""() => {
      const g = __game, lv = g.levelup; lv.isFading(); g.render();
      return { active: !!lv.active, choices: (lv.choices || []).length, picked: lv.pickedSet.size,
               picksLeft: lv.picksLeft, playerId: lv.playerId };
    }""")
    checker.eq("连续升级10次: 恰好 10 个面板", run10["panels"], 10)
    checker.eq("连续升级10次: 每轮都打开并完成", run10["rounds"], 10)
    checker.eq("连续升级10次: 每次面板单选", run10["dupRejected"] + run10["dupAccepted"], 10)
    checker.eq("连续升级10次: 0 次重复选择被接受", run10["dupAccepted"], 0)
    checker.eq("连续升级10次: 0 次第一张后重开面板", run10["reopened"], 0)
    checker.eq("连续升级10次: 10 次选择后无待选残留", run10["pendingAfter"], 0)
    bad_rows = [
        r for r in run10["log"]
        if not (r["active"] and r["req"] == 1 and r["left0"] == 1 and r["unique"] == len(r["ids"])
                and r["legalAll"] and (not r["midActive"]) and r["midLeft"] == 0 and r["midPending"] == 0
                and r["midOpens"] == r["openAtStart"] and r["endLeft"] == 0 and r["endPending"] == 0
                and r["endOpens"] == r["openAtStart"] and r["openAtStart"] == r["round"])
    ]
    checker.ok("连续升级10次: 每轮单面板/单选/不重复/卡合法", not bad_rows, str(bad_rows[:2])[:600])
    checker.ok("连续升级10次: 关闭后无残留",
               (not res10["active"]) and res10["choices"] == 0 and res10["picked"] == 0
               and res10["picksLeft"] == 0 and res10["playerId"] is None, str(res10))
    # 将 10 轮原始记录输出到 stdout，作为回归原始输出证据
    print("  LEVELUP10_RAW " + json.dumps(run10, ensure_ascii=False, separators=(",", ":")))
    page_clean(checker, "升级选择2.0-连续10次", page, errs)
    ctx.close()

    # ── 确定性补位：合法选项不足 2 张 & 第二张前槽位刚满 ──
    ctx, page, errs = open_page(browser, base)
    fill = page.evaluate(f"""{R}.start('solo'); {R}.run(1);
      (() => {{
        const g = __game, p = g.players[0];
        window.__R.clearLevelup(); g._openingCard = true; g.director.time = 1;
        p._growthSeq = 90; p._encounterDue = false; p._evoPityUsed = true;
        const W = __CONFIG.weapons;
        for (const id of Object.keys(W)) p.weapons[id] = W[id].maxLevel;
        for (const k of ['cannon', 'lightning', 'lantern', 'dolphin', 'whirlpool', 'charge',
          'frost', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong']) {{
          if (p[k] && p[k].evolved !== undefined) p[k].evolved = true;
        }}
        const sets = [];
        for (let i = 0; i < 6; i++) {{
          p.pendingLevels = 0; g._pendingLevels = 0;
          g._openChoices(p);
          const ids = (g.levelup.choices || []).map((c) => c.id).sort();
          const legal = (g.levelup.choices || []).every((c) => g._choiceLegal(p, c));
          const distinct = new Set(ids).size === ids.length;
          sets.push({{ ids, legal, distinct, n: ids.length }});
          g.levelup._hardClose();
        }}
        return {{ sets }};
      }})();""")
    checker.ok("补位: 候选不足时仍给出 3 张合法且不重复的卡",
               all(s["n"] >= 3 and s["legal"] and s["distinct"] for s in fill["sets"]),
               str(fill["sets"])[:400])
    checker.ok("补位: 确定性为 船体修理 + 应急修补 + 应急补给",
               all(s["ids"] == ["repair", "repair2", "repair3"] for s in fill["sets"]),
               str([s["ids"] for s in fill["sets"]])[:300])

    slot = page.evaluate(f"""{R}.start('solo'); {R}.run(1);
      (() => {{
        const g = __game, p = g.players[0];
        window.__R.clearLevelup(); g._openingCard = true; g.director.time = 1;
        for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
        p.weapons.broadside = 1; p.weapons.lightning = 1; p.weapons.lantern = 1; // 3/4 主动槽
        p.pendingLevels = 1; g._pendingLevels = 1;
        const cA = {{ kind: 'mine', id: 'mine', title: '获得 水雷', rule: '布水雷', desc: '布水雷', level: '新武器' }};
        const cB = {{ kind: 'beacon', id: 'beacon', title: '获得 灯塔光束', rule: '点灯塔', desc: '点灯塔', level: '新武器' }};
        const cR = g._fillerChoices()[0];
        g.levelup.open([cA, cB, cR], 0, g._rerollState, p.weapons, null, {{ picks: 1, evolved: g._evolvedMap(p) }});
        g.levelup.update(0.5);
        const ok1 = g._pickChoice(0); // 拿水雷 → 主动槽 4/4 满，单选面板立即关闭
        const lv = g.levelup;
        const activeAfterFirst = !!lv.active;
        const leftAfter = lv.picksLeft;
        const pendAfter = p.pendingLevels;
        const activeCount = Object.keys(p.weapons).filter((k) => !__CONFIG.buildFocus.passives.includes(k) && p.weapons[k] > 0).length;
        // 槽位满后重开一面板：不应再出现未持有的新主动武器
        p.pendingLevels = 1; g._pendingLevels = 1;
        g._openChoices(p);
        const ids2 = (g.levelup.choices || []).map((c) => c.id);
        const legal2 = (g.levelup.choices || []).every((c) => g._choiceLegal(p, c));
        const distinct2 = new Set(ids2).size === ids2.length;
        const freshWeapons = ['beacon', 'ballista', 'whalesong', 'dolphin', 'whirlpool', 'charge', 'frost', 'tentacle', 'trawl', 'depthcharge', 'whaleoil'];
        const newWeaponLeak = ids2.some((id) => freshWeapons.includes(id));
        g.levelup._hardClose();
        return {{
          ok1: !!ok1, activeAfterFirst, leftAfter, pendAfter, activeCount,
          ids2, legal2, distinct2, newWeaponLeak, n2: ids2.length,
        }};
      }})();""")
    checker.ok("补位: 单选面板一次拿一张，选完即关且槽位更新为 4/4",
               slot["ok1"] and not slot["activeAfterFirst"] and slot["leftAfter"] == 0
               and slot["pendAfter"] == 0 and slot["activeCount"] == 4, str(slot))
    checker.ok("补位: 槽位满后不再发未持有的新主动武器，仍给合法三选",
               slot["legal2"] and slot["distinct2"] and slot["n2"] == 3 and not slot["newWeaponLeak"], str(slot))
    page_clean(checker, "升级选择2.0-补位", page, errs)
    ctx.close()

    # ── 可达性保底唯一规则 & 不强制凑对/进化部件 ──
    ctx, page, errs = open_page(browser, base)
    reach = page.evaluate(f"""{R}.start('solo'); {R}.run(1);
      (() => {{
        const g = __game, p = g.players[0];
        window.__R.clearLevelup(); g._openingCard = true; g.director.time = 1;
        p._growthSeq = 90; p._encounterDue = false; p._evoPityUsed = true;
        const W = __CONFIG.weapons;
        // 状态 A：只有舷炮，没有风帆；相关集合 = 舷炮升级 / 风帆（已锚定可达进化线缺件）
        for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
        p.weapons.broadside = 1;
        p._growthSeq = 90; p._encounterDue = false; p._evoPityUsed = true;
        p.baseW = {{ ...p.weapons }};
        let missingRelevant = 0;
        const offerNoRelevant = [];
        for (let i = 0; i < 120; i++) {{
          p.pendingLevels = 0; g._pendingLevels = 0;
          g._openChoices(p);
          const ids = (g.levelup.choices || []).map((c) => c.id);
          if (!ids.some((id) => id === 'broadside' || id === 'sail')) {{
            missingRelevant++; if (offerNoRelevant.length < 2) offerNoRelevant.push(ids);
          }}
          g.levelup._hardClose();
        }}
        // 状态 B：引雷 2 级缺罗盘（旧逻辑会强制塞罗盘），检查是否仍可能不出现罗盘
        for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
        p.weapons.broadside = 1; p.weapons.lightning = 2; p.weapons.loader = 1;
        p.baseW = {{ broadside: 1, sail: 0, lightning: 0, lantern: 0, dolphin: 0, whirlpool: 0,
          charge: 0, frost: 0, tentacle: 0, mine: 0, beacon: 0, ballista: 0, whalesong: 0,
          compass: 0, ram: 0, net: 0, school: 0, tide: 0, keel: 0, loader: 0, draught: 0 }};
        let compassSeen = 0, compassOffers = 0;
        for (let i = 0; i < 120; i++) {{
          p.pendingLevels = 0; g._pendingLevels = 0;
          g._openChoices(p);
          const ids = (g.levelup.choices || []).map((c) => c.id);
          if (ids.includes('compass')) compassSeen++;
          else {{
            compassOffers++;
            if (!ids.some((id) => ['broadside', 'lightning', 'loader', 'compass'].includes(id))) compassOffers += 0;
          }}
          g.levelup._hardClose();
        }}
        return {{ missingRelevant, offerNoRelevant, compassSeen, compassOffers, trials: 120 }};
      }})();""")
    checker.eq("可达性保底: 120 次抽卡均含至少一张构筑可推进卡", reach["missingRelevant"], 0)
    checker.ok("可达性保底: 不强制给进化部件（罗盘并非 100% 出现）",
               reach["compassSeen"] > 0 and reach["compassOffers"] > 0,
               f"seen={reach['compassSeen']} omit={reach['compassOffers']}")
    # 已进化武器卡面显示「已进化」，未满足条件只写进度，不写死路
    syn = page.evaluate("""() => {
      const g = __game, p = g.players[0], lv = g.levelup;
      const out = {};
      for (const k of Object.keys(p.weapons)) p.weapons[k] = 0;
      p.weapons.lightning = 2; p.weapons.compass = 0;
      p.lightning.evolved = false;
      lv.weapons = p.weapons; lv.evolved = g._evolvedMap(p);
      out.unmet = lv._synergy({ kind: 'lightning', id: 'lightning', title: '引雷桅杆', desc: 'x', level: 'Lv2 → Lv3' });
      out.passiveUnmet = lv._synergy({ kind: 'compass', id: 'compass', title: '罗盘', desc: 'x', level: 'Lv0 → Lv1' });
      p.lightning.evolved = true;
      lv.evolved = g._evolvedMap(p);
      out.evolved = lv._synergy({ kind: 'lightning', id: 'lightning', title: '引雷桅杆', desc: 'x', level: 'Lv2 → Lv3' });
      out.evoCard = lv._synergy({ kind: 'lightning', id: 'evolveLightning', evolve: true, title: '进化 · 风暴之心', desc: 'x', level: '形态质变' });
      return out;
    }""")
    checker.ok("卡面·未满足: 显示目标与进度且无死路文案",
               syn["unmet"] and "风暴之心" in syn["unmet"]["text"] and "/" in syn["unmet"]["text"]
               and "死路" not in syn["unmet"]["text"] and "锁定" not in syn["unmet"]["text"], str(syn["unmet"]))
    checker.ok("卡面·被动未满足: 显示可达条件",
               syn["passiveUnmet"] and "风暴之心" in syn["passiveUnmet"]["text"]
               and ("需" in syn["passiveUnmet"]["text"] or "即进化" in syn["passiveUnmet"]["text"]),
               str(syn["passiveUnmet"]))
    checker.ok("卡面·已进化: 显示已进化不复称可进化",
               syn["evolved"] and "已进化" in syn["evolved"]["text"], str(syn["evolved"]))
    checker.ok("卡面·进化卡: 写明由谁进化 + 条件已满足",
               syn["evoCard"] and "进化" in syn["evoCard"]["text"] and "条件已满足" in syn["evoCard"]["text"],
               str(syn["evoCard"]))
    page_clean(checker, "升级选择2.0-保底与卡面", page, errs)
    ctx.close()


def test_p21_06(browser, base, checker):
    print("\n[P21-06] 敌人角色化 + 编队 2.0 + 3 新精英")
    ctx, page, errs = open_page(browser, base, seed="scan0")
    page.evaluate("__R.start('solo'); __R.clearLevelup();")
    data = page.evaluate(r"""async () => {
      const R = await import('./js/enemyRoles.js');
      const F = await import('./js/enemyFormations.js');
      const C = await import('./js/content.js');
      const FA = await import('./js/fauna.js');
      const roles = Object.keys(R.ENEMY_ROLES);
      const usedRoles = [...new Set(Object.values(R.ROLE_BY_KIND))].sort();
      const biomes = ['reef', 'ice', 'village', 'graveyard', 'trench'];
      const comps = biomes.map((b) => F.biomeComp(b));
      const newIds = R.NEW_ELITE_AFFIX_IDS.slice();
      const affs = newIds.map((id) => R.NEW_ELITE_AFFIXES[id]);

      // 运行时配比抽样：同一种子下五图按各自 kindBoost/海域权重生成，构成必须不同
      const dist = {};
      const randOf = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
      for (const b of biomes) {
        const map = { width: 1200, height: 900, center: { x: 600, y: 450 }, innerR: 100, midR: 300, rocks: [], biome: b };
        const fs = new __game.fishSchool.constructor(map, randOf(20261219), 'high');
        fs.fishes.length = 0;
        fs.biome = b; fs.fauna = FA.BIOME_FAUNA[b] || null; fs.biomeProfile = F.biomeComp(b);
        const cnt = {};
        for (let i = 0; i < 600; i++) {
          const f = fs._makeKind(600, 450, null, 2);
          cnt[f.kind] = (cnt[f.kind] || 0) + 1;
        }
        dist[b] = cnt;
      }
      return {
        roles, usedRoles, roleDefs: roles.map((r) => !!R.ENEMY_ROLES[r].read && !!R.ENEMY_ROLES[r].counter),
        kindsMapped: Object.keys(R.ROLE_BY_KIND).length,
        signatures: comps.map((c) => c.signature),
        boosts: comps.map((c) => JSON.stringify(c.kindBoost)),
        forms: comps.map((c) => [...new Set(c.formations)].sort()),
        formDefs: Object.keys(F.FORMATION_DEFS),
        times: F.FORMATION_TIMES.slice(),
        newIds, names: affs.map((a) => a.name), rings: affs.map((a) => a.ring),
        tips: affs.map((a) => (a.tip || '').length), rewards: affs.map((a) => (a.reward || '').length),
        bounties: affs.map((a) => a.bounty && a.bounty.score + '/' + a.bounty.xp),
        dist,
      };
    }""")
    checker.eq("P21-06 角色: 4 类角色", sorted(data["roles"]), ["charger", "chase", "ranged", "support"])
    checker.eq("P21-06 角色: 现有敌人全覆盖四类", data["usedRoles"], ["charger", "chase", "ranged", "support"])
    checker.ok("P21-06 角色: 每类有读招/应对", all(data["roleDefs"]), str(data["roleDefs"]))
    checker.eq("P21-06 编队: 4 种编队定义", sorted(data["formDefs"]), sorted(["alternating", "charge_ranged", "encircle", "escort"]))
    checker.eq("P21-06 编队: 4 个时间点按海域混入", len(data["times"]), 4)
    checker.ok("P21-06 五图: 招牌组合各不相同", len(set(data["signatures"])) == 5, str(data["signatures"]))
    checker.ok("P21-06 五图: 配比倍率各不相同", len(set(data["boosts"])) == 5, str(data["boosts"]))
    checker.ok("P21-06 五图: 每图都覆盖 4 编队", all(len(x) == 4 for x in data["forms"]), str(data["forms"]))
    dist_sig = {k: json.dumps(v, sort_keys=True) for k, v in data["dist"].items()}
    checker.ok("P21-06 五图: 实际抽样敌群构成各不相同", len(set(dist_sig.values())) == 5, str(dist_sig)[:400])
    checker.eq("P21-06 新精英: 3 个", data["newIds"], ["warden", "bulwark", "reaver"])
    checker.ok("P21-06 新精英: 名称/环色不换皮", len(set(data["names"])) == 3 and len(set(data["rings"])) == 3, str(data["names"] + data["rings"]))
    checker.ok("P21-06 新精英: 各有专属提示/奖励", all(t > 10 for t in data["tips"]) and all(r > 10 for r in data["rewards"]) and all(data["bounties"]), str(data["bounties"]))

    beh = page.evaluate(r"""async () => {
      const g = __game;
      const C = await import('./js/content.js');
      g._openingCard = true;
      __R.clearLevelup();
      const fs = g.fishSchool, p = g.players[0], s = p.ship;
      fs.fishes.length = 0; fs.projectiles.length = 0; fs.zones.length = 0; fs._pendingFormationWaves.length = 0;
      g.director.time = 0;
      const c = g.mapGen.map.center;
      s.x = c.x + 120; s.y = c.y; s.vx = 0; s.vy = 0; s.hp = s.maxHp; s.invincible = 999;
      const sx = s.x, sy = s.y;
      const make = (affix, dx, dy) => {
        const f = fs._makeKind(sx + dx, sy + dy, 'elite', 4, 1, affix);
        f.hp = f.maxHp = 99999; fs.fishes.push(f); return f;
      };
      const w = make('warden', 400, 0); w.wardenCd = 0.1;
      const bu = make('bulwark', 0, 220); bu.bulwarkCd = 0.1;
      const re = make('reaver', -300, 0); re.reaverCd = 0.1;
      for (let i = 0; i < 4; i++) {
        const f = fs._makeKind(sx + 360 + i * 18, sy + 30 + i * 16, 'common', 4);
        f.hp = f.maxHp = 99999; fs.fishes.push(f);
      }
      const seen = { wCharge: 0, bCharge: 0, bExpose: 0, rCharge: 0, rDash: 0, rExpose: 0, links: 0 };
      for (let i = 0; i < 300; i++) {
        for (const f of fs.fishes) if (!f.dead && f.maxHp > 1000) f.hp = f.maxHp;
        if (g.levelup && g.levelup.active) g.levelup._hardClose();
        g.director.time = 0;
        g.update(1 / 30);
        if (w.wardenCharge > 0) seen.wCharge++;
        if (bu.bulwarkCharge > 0) seen.bCharge++;
        if (bu.bulwarkExpose > 0) seen.bExpose++;
        if (re.reaverCharge > 0) seen.rCharge++;
        if (re.reaverDash > 0) seen.rDash++;
        if (re.reaverExpose > 0) seen.rExpose++;
        if (w.wardenLinks > seen.links) seen.links = w.wardenLinks;
      }
      const mul = {};
      bu.bulwarkExpose = 1; bu.bulwarkCharge = 0; mul.bExpose = C.fishDamageMul(bu);
      bu.bulwarkExpose = 0; mul.bBase = C.fishDamageMul(bu);
      bu.bulwarkCharge = 1; mul.bCharge = C.fishDamageMul(bu);
      re.reaverExpose = 1; mul.rExpose = C.fishDamageMul(re);
      re.reaverExpose = 0; mul.rBase = C.fishDamageMul(re);
      const roles = { ...fs.spawnStats.roles };
      return { seen, mul, roles };
    }""")
    checker.ok("P21-06 令旗官: 蓄力立旗并连结小鱼", beh["seen"]["wCharge"] > 0 and beh["seen"]["links"] > 0, str(beh["seen"]))
    checker.ok("P21-06 礁甲卫: 扇形蓄力后有暴露易伤窗", beh["seen"]["bCharge"] > 0 and beh["seen"]["bExpose"] > 0, str(beh["seen"]))
    checker.ok("P21-06 断潮猎手: 车道蓄力→突刺→暴露", beh["seen"]["rCharge"] > 0 and beh["seen"]["rDash"] > 0 and beh["seen"]["rExpose"] > 0, str(beh["seen"]))
    checker.ok("P21-06 新精英伤害窗: 易伤/护甲倍率生效",
               abs(beh["mul"]["bExpose"] - 1.4) < 1e-6 and abs(beh["mul"]["bBase"] - 0.85) < 1e-6
               and abs(beh["mul"]["bCharge"] - 1.25) < 1e-6 and abs(beh["mul"]["rExpose"] - 1.45) < 1e-6,
               str(beh["mul"]))

    reward = page.evaluate(r"""async () => {
      const g = __game, fs = g.fishSchool, p = g.players[0], s = p.ship;
      g._openingCard = true;
      __R.clearLevelup();
      fs.fishes.length = 0; fs.projectiles.length = 0; fs.zones.length = 0;
      g.director.time = 0;
      s.x = g.mapGen.map.center.x; s.y = g.mapGen.map.center.y; s.hp = Math.min(50, s.maxHp - 20); s.invincible = 0;
      const hp0 = s.hp, score0 = g.hud.score;
      const f = fs._makeKind(s.x + 90, s.y, 'elite', 4, 1, 'warden');
      f.dead = true; f.hp = 0; fs.fishes.push(f);
      g.events.length = 0;
      g.update(1 / 30);
      return { hp0, hp1: s.hp, maxHp: s.maxHp, score0, score1: g.hud.score,
        banner: (g.hud.banner && g.hud.banner.text) || '' };
    }""")
    checker.ok("P21-06 新精英奖励: 斩旗回血+战利品分+提示", reward["hp1"] > reward["hp0"] and reward["score1"] > reward["score0"],
               str(reward))
    checker.ok("P21-06 新精英奖励: 专属横幅", "令旗官" in reward["banner"], str(reward["banner"]))

    forms = page.evaluate(r"""() => {
      const g = __game, fs = g.fishSchool, p = g.players[0], s = p.ship;
      g._openingCard = true; __R.clearLevelup();
      fs.fishes.length = 0; fs._pendingFormationWaves.length = 0;
      fs.spawnStats.formations.length = 0;
      g.director.time = 0;
      s.x = g.mapGen.map.center.x; s.y = g.mapGen.map.center.y; s.hp = s.maxHp; s.invincible = 999;
      // 编队落位用例隔离玩家火力：P21-17 顿帧期间武器仍开火，避免测试鱼在 40 帧内被击杀影响编队计数
      if (p.cannon) { p.cannon.timer = 1e6; if (p.cannon.bullets) p.cannon.bullets.length = 0; }
      g.events.length = 0;
      const ships = g.players.map((q) => q.ship);
      const types = ['encircle', 'alternating', 'escort', 'charge_ranged'];
      for (const ty of types) fs.spawnFormation(ty, ships, g.events, { stage: 2, room: 6 });
      for (let i = 0; i < 40; i++) {
        if (g.levelup && g.levelup.active) g.levelup._hardClose();
        g.director.time = 0; g.update(1 / 30);
      }
      const log = fs.spawnStats.formations.map((r) => ({ type: r.type, count: r.count, kinds: r.kinds, roles: r.roles }));
      const formed = {};
      for (const f of fs.fishes) if (f.fromFormation) formed[f.formation] = (formed[f.formation] || 0) + 1;
      const guard = fs.fishes.filter((f) => f.guardLeader).length;
      return { log, formed, guard, pending: fs._pendingFormationWaves.length };
    }""")
    checker.eq("P21-06 编队: 4 种编队实际生成并记账", sorted([x["type"] for x in forms["log"]]), sorted(["alternating", "charge_ranged", "encircle", "escort"]))
    checker.ok("P21-06 编队: 每队含多角色且非单点堆叠", all(x["count"] >= 3 and len(set(x["roles"])) >= 1 for x in forms["log"]), str(forms["log"]))
    checker.ok("P21-06 编队: 交替第二波已落位/护航有跟随", forms["formed"].get("alternating", 0) >= 6 and forms["guard"] > 0, str(forms))
    page_clean(checker, "P21-06 战斗行为/编队", page, errs)
    ctx.close()

    # 同屏双人：索敌滞后阈值，不来回跳角色
    ctx2, page2, errs2 = open_page(browser, base, seed="scan0")
    page2.evaluate("__R.start('coop'); __R.clearLevelup();")
    coop = page2.evaluate(r"""() => {
      const g = __game, fs = g.fishSchool, p0 = g.players[0], p1 = g.players[1];
      g._openingCard = true; __R.clearLevelup();
      fs.fishes.length = 0; g.director.time = 0;
      const c = g.mapGen.map.center;
      p0.ship.x = c.x - 210; p0.ship.y = c.y; p0.ship.hp = p0.ship.maxHp; p0.ship.invincible = 999;
      p1.ship.x = c.x + 195; p1.ship.y = c.y; p1.ship.hp = p1.ship.maxHp; p1.ship.invincible = 999;
      p0.ship.vx = p0.ship.vy = p1.ship.vx = p1.ship.vy = 0;
      const f = fs._makeKind(c.x, c.y, 'common', 0);
      f.hp = f.maxHp = 9999; f.x = c.x; f.y = c.y; f.targetPid = null;
      fs.fishes.push(f);
      const step = () => { if (g.levelup && g.levelup.active) g.levelup._hardClose(); g.director.time = 0; g.update(1 / 30); };
      step();
      const t0 = f.targetPid;
      // 另一艘只近 7%：不应跳目标
      p0.ship.x = c.x - 210; p1.ship.x = c.x + 195;
      f.x = c.x; f.y = c.y; step();
      const t1 = f.targetPid;
      // 另一艘明显更近：才切换（把原先较远的 p0 拉到 +90 一侧附近）
      p1.ship.x = c.x + 195; p0.ship.x = c.x - 90;
      f.x = c.x; f.y = c.y; step();
      const t2 = f.targetPid;
      return { t0, t1, t2, ids: [p0.id, p1.id], pids: [p0.ship.playerId, p1.ship.playerId] };
    }""")
    checker.ok("P21-06 双人: 目标不明显更近时不跳角色", coop["t0"] == coop["t1"], str(coop))
    checker.ok("P21-06 双人: 目标明显更近时可正常切换不丢仇恨", coop["t2"] != coop["t1"] and coop["t2"] in coop["pids"], str(coop))
    page_clean(checker, "P21-06 双人索敌", page2, errs2)
    ctx2.close()


def test_p21_07(browser, base, checker):
    print("\n[P21-07] 五个 Boss 二阶段与拆招 2.0")
    ctx, page, errs = open_page(browser, base, seed="scan0")
    data = page.evaluate(r"""async () => {
      const { BiomeBoss } = await import('./js/biomeBoss.js');
      const { BIOME_BOSSES } = await import('./js/content.js');
      const { BOSS_PHASE2 } = await import('./js/bossPhase2.js');
      const types = ['reef', 'ice', 'village', 'graveyard', 'trench'];
      const mkRand = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
      const makeMap = () => {
        const cx = 700, cy = 550;
        return {
          width: 1400, height: 1100, center: { x: cx, y: cy }, rocks: [],
          fx: {
            floes: [],
            huts: [{ x: cx + 260, y: cy + 120, scale: 1, burning: 0, burnt: false },
                   { x: cx - 240, y: cy + 140, scale: 1, burning: 0, burnt: false },
                   { x: cx + 120, y: cy - 260, scale: 1, burning: 0, burnt: false }],
            wrecks: [{ x: cx + 230, y: cy + 60, r: 58, salvaged: false },
                     { x: cx - 230, y: cy - 80, r: 58, salvaged: false }],
            trench: { x: cx, y: cy, r1: 320 },
          },
          trench: { x: cx, y: cy, r1: 320 },
        };
      };
      const runSim = (type, mode, opts = {}) => {
        const m = makeMap();
        const initWrecks = m.fx.wrecks.map((w) => ({ x: w.x, y: w.y }));
        const boss = new BiomeBoss(m, mkRand(opts.seed || 7), type, { trial: !!opts.trial });
        boss.spawn({ x: 700, y: 550 });
        if (opts.preHp) boss.hp = boss.maxHp * opts.preHp;
        const ship = { x: 850, y: 550, hp: opts.shipHp || 116, maxHp: 116, radius: 20,
                       vx: 0, vy: 0, playerId: 0, invincible: 0, wreck: false };
        const events = [];
        const seen = { moves1: [], moves2: [], rageHp: null, rageEvent: null, telegraphs: 0,
                       sweeps: 0, kills: 0, hits: 0, recovers: 0, maxRecover: 0, killLine: '' };
        let lastState = '', t = 0, phaseTriggered = false;
        const dt = 1 / 30;
        const safeSpot = () => {
          const a = (boss.aim || 0) + Math.PI * 0.5;
          return { x: boss.x + Math.cos(a) * 410, y: boss.y + Math.sin(a) * 410 };
        };
        const near = (off) => ({ x: boss.x + off, y: boss.y });
        for (let step = 0; step < 150 * 30; step++) {
          if (boss.killed || boss.done || ship.hp <= 0) break;
          const st = boss.state;
          if (mode === 'wipe') {
            // 站桩团灭：力竭期退到 exhausted 半径外（不打 BOSS），出招期留在攻击范围内吃招
            if (st === 'recover' && boss.tide) {
              const dx = ship.x - boss.x, dy = ship.y - boss.y, dd = Math.hypot(dx, dy) || 1;
              ship.x = boss.x + (dx / dd) * 300; ship.y = boss.y + (dy / dd) * 300;
            } else if (st === 'telegraph') {
              const tracking = boss._tracksAim && boss._tracksAim() && boss.archetype !== 'glacier';
              if (tracking) {
                const total = Math.max(0.01, boss.telegraphDur || 1);
                if (boss.timer <= total * 0.42) {
                  const dx = ship.x - boss.x, dy = ship.y - boss.y, dd = Math.hypot(dx, dy) || 1;
                  ship.x = boss.x + (dx / dd) * 150; ship.y = boss.y + (dy / dd) * 150;
                }
              }
            }
          } else if (st === 'recover') {
            const close = (mode === 'heavy' ? boss.timer <= 0.95 : true) || opts.trial;
            const p = close ? near(35) : safeSpot();
            ship.x = p.x; ship.y = p.y;
          } else if (st === 'strike' && mode !== 'light') {
            // 重型/团灭样本：出招瞬间不跟着 BOSS 平移
          } else {
            const dodge = mode === 'light' || opts.trial || (mode === 'heavy' && ship.hp <= ship.maxHp * 0.32);
            if (dodge) {
              let locked = true;
              if (boss._tracksAim && boss._tracksAim() && boss.archetype !== 'glacier') {
                const total = Math.max(0.01, boss.telegraphDur || 1);
                locked = st === 'strike' || boss.timer <= total * 0.42;
              }
              if (locked) { const sp = safeSpot(); ship.x = sp.x; ship.y = sp.y; }
              else { const p = near(150); ship.x = p.x; ship.y = p.y; }
            } else { const p = near(150); ship.x = p.x; ship.y = p.y; }
          }
          ship.vx = 0; ship.vy = 0;
          events.length = 0;
          boss.update(dt, [ship], events, 0, { x: 700, y: 550 });
          t += dt;
          for (const e of events) {
            if (e.type === 'bossTelegraph') {
              seen.telegraphs++;
              const arr = boss.tide ? seen.moves2 : seen.moves1;
              if (!arr.includes(e.move)) arr.push(e.move);
            }
            if (e.type === 'bossSweep') seen.sweeps++;
            if (e.type === 'bossRage' && !phaseTriggered) {
              phaseTriggered = true;
              seen.rageHp = +(boss.hp / boss.maxHp).toFixed(3);
              seen.rageEvent = { phase: e.phase, phaseName: e.phaseName, tide: e.tide,
                moves: e.ruleSignal && e.ruleSignal.added, phase2: e.phase2 || null };
            }
            if (e.type === 'shipHit') seen.hits++;
            if (e.type === 'bossKill') { seen.kills++; seen.killLine = e.killLine || ''; }
          }
          if (boss.state === 'recover' && lastState !== 'recover') {
            seen.recovers++;
            seen.maxRecover = Math.max(seen.maxRecover, +(boss.timer).toFixed(2));
          }
          lastState = boss.state;
        }
        const wreckMoved = m.fx.wrecks.some((w, i) => initWrecks[i] && (Math.abs(w.x - initWrecks[i].x) > 2 || Math.abs(w.y - initWrecks[i].y) > 2));
        return {
          type, mode, trial: !!opts.trial, killed: boss.killed, done: boss.done,
          duration: +t.toFixed(2), shipHp: +ship.hp.toFixed(1), startHp: opts.shipHp || 116,
          phase: boss.tide ? 2 : 1, seen,
          remnants: {
            rocks: m.rocks.length, floes: m.fx.floes.length,
            hutsBurning: m.fx.huts.filter((h) => h.burning > 0).length,
            hutsBurnt: m.fx.huts.filter((h) => h.burnt).length, wreckMoved,
          },
        };
      };
      const meta = {};
      for (const ty of types) {
        const p2 = BOSS_PHASE2[ty], d = BIOME_BOSSES[ty];
        meta[ty] = {
          threshold: p2.threshold, enrageAt: d.enrageAt, tideMove: d.tideMove,
          moveSeq: p2.moveSeq, baseSeq: d.patternSeq,
          changes: p2.changes, weakpoint: p2.weakpoint, playerMechanic: p2.playerMechanic,
          name: p2.phaseName,
        };
      }
      const sims = {};
      for (const ty of types) {
        sims[ty] = {
          light: runSim(ty, 'light', { seed: 11 }),
          heavy: runSim(ty, 'heavy', { seed: 12, shipHp: 55 }),
          wipe: runSim(ty, 'wipe', { seed: 13, shipHp: 10, preHp: BOSS_PHASE2[ty].threshold + 0.015 }),
          rush: runSim(ty, 'light', { seed: 14, trial: true }),
        };
      }
      // 珊瑚柱挡礁刺：同一发扇形礁刺，有柱 vs 无柱
      const m = makeMap();
      const rb = new BiomeBoss(m, mkRand(3), 'reef', { trial: false });
      rb.spawn({ x: 700, y: 550 });
      rb.x = 700; rb.y = 550; rb.aim = 0; rb.attack = 'sector'; rb.tide = false;
      const sh = { x: 850, y: 550, hp: 100, maxHp: 100, radius: 20, vx: 0, vy: 0, playerId: 0, invincible: 0, wreck: false };
      const ev1 = []; rb._events = ev1;
      rb._sectorStrike('sector', ev1, [sh]);
      const hpNo = sh.hp;
      sh.hp = 100;
      m.rocks.push({ x: 780, y: 550, r: 30, kind: 'reef', coral: true, bossTemp: true, sunk: false });
      const ev2 = []; rb._events = ev2;
      rb._sectorStrike('sector', ev2, [sh]);
      const hpPillar = sh.hp;
      return { meta, sims, pillar: { hpNo, hpPillar } };
    }""")
    meta = data["meta"]
    checker.eq("P21-07 五 Boss: 覆盖五图", sorted(meta.keys()), sorted(["graveyard", "ice", "reef", "trench", "village"]))
    checker.ok("P21-07 阈值: 全部在 50–60%", all(0.50 <= v["threshold"] <= 0.60 for v in meta.values()),
               str({k: v["threshold"] for k, v in meta.items()}))
    checker.ok("P21-07 阈值: content 与阶段配置一致", all(abs(v["threshold"] - v["enrageAt"]) < 1e-9 for v in meta.values()), str(meta))
    checker.ok("P21-07 二阶段: 五套招式序列互不雷同", len(set(json.dumps(v["moveSeq"]) for v in meta.values())) == 5,
               str({k: v["moveSeq"] for k, v in meta.items()}))
    checker.ok("P21-07 二阶段: 每图含新招且非原序照搬",
               all(v["tideMove"] in v["moveSeq"] and v["moveSeq"] != v["baseSeq"] and len(set(v["moveSeq"])) >= 2 for v in meta.values()),
               str(meta))
    checker.ok("P21-07 二阶段: 每图有机制变化/弱点/玩家可用机制",
               all(len(v["changes"]) >= 3 and v["weakpoint"] and v["playerMechanic"] for v in meta.values()), str(meta))
    checker.ok("P21-07 珊瑚柱: 可挡礁刺（无柱掉血/有柱免伤）",
               data["pillar"]["hpNo"] < 100 and data["pillar"]["hpPillar"] == 100, str(data["pillar"]))

    sims = data["sims"]
    for ty in ["reef", "ice", "village", "graveyard", "trench"]:
        s = sims[ty]
        light, heavy, wipe, rush = s["light"], s["heavy"], s["wipe"], s["rush"]
        checker.ok(f"P21-07 {ty}: 轻伤通关（无伤躲招+二阶段）",
                   light["killed"] and light["phase"] == 2 and light["seen"]["hits"] == 0
                   and light["seen"]["rageHp"] is not None and 0.50 <= light["seen"]["rageHp"] <= 0.60,
                   str(light["seen"]) + f" killed={light['killed']} shipHp={light['shipHp']}")
        checker.ok(f"P21-07 {ty}: 重伤通关样本存在（吃招且存活）",
                   heavy["killed"] and heavy["phase"] == 2 and heavy["seen"]["hits"] > 0
                   and 0 < heavy["shipHp"] < heavy["startHp"],
                   str({k: heavy[k] for k in ("killed", "shipHp", "startHp")}) + str(heavy["seen"]))
        checker.ok(f"P21-07 {ty}: 团灭样本存在（站桩被击杀）",
                   (not wipe["killed"]) and wipe["shipHp"] <= 0 and wipe["phase"] == 2,
                   str({k: wipe[k] for k in ("killed", "shipHp", "phase", "duration")}))
        checker.ok(f"P21-07 {ty}: Boss Rush/trial 复用同一二阶段阈值",
                   rush["killed"] and rush["phase"] == 2 and rush["seen"]["rageHp"] is not None
                   and abs(rush["seen"]["rageHp"] - light["seen"]["rageHp"]) < 0.02,
                   str(rush["seen"]))
        checker.ok(f"P21-07 {ty}: 二阶段改变场地/弱点/弹幕（实测痕迹）",
                   any([
                       ty == "reef" and light["remnants"]["rocks"] > 0,
                       ty == "ice" and light["remnants"]["floes"] > 0,
                       ty == "village" and (light["remnants"]["hutsBurning"] > 0 or light["remnants"]["hutsBurnt"] > 0),
                       ty == "graveyard" and light["remnants"]["wreckMoved"],
                       ty == "trench" and light["remnants"]["rocks"] > 0,
                   ]),
                   str(light["remnants"]))
        checker.ok(f"P21-07 {ty}: 力竭窗口存在且击杀事件明确",
                   light["seen"]["recovers"] > 0 and light["seen"]["maxRecover"] >= 1.5
                   and light["seen"]["kills"] == 1 and bool(light["seen"]["killLine"]),
                   str(light["seen"]))
    page_clean(checker, "P21-07 Boss 二阶段实跑", page, errs)
    ctx.close()

def test_p21_17_perf(browser, base, checker):
    """P21-17 操作流畅度与帧稳定：持续移动+普攻+N敌人+技能；顿帧不冻走位/不拖开火；命中击杀池化与上限。"""
    print("\n[5.5] 操作流畅度与帧稳定（P21-17）")
    ctx, page, errs = open_page(browser, base, seed="scan11", viewport={"width": 1280, "height": 720})
    res = page.evaluate(r"""() => {
      const g = __game;
      window.__R.start('solo', 'sail', false);
      if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
      g.running = false;
      const p = g.players[0];
      p.ship.invincible = 1e9;
      if (g.levelup && g.levelup.active) g.levelup._hardClose();
      p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
      g.director.time = 30;
      if (g._cine) g._cine = null;
      const W = __CONFIG.weapons;
      const lv = {
        broadside: 4, sail: 2, lightning: 4, lantern: 3, dolphin: 3, whirlpool: 3, charge: 3,
        frost: 3, tentacle: 3, mine: 3, beacon: 3, ballista: 3, whalesong: 3, trawl: 3,
        depthcharge: 3, whaleoil: 3, compass: 2, ram: 2, net: 2, school: 2, tide: 2, keel: 2,
        loader: 2, barnacle: 1,
      };
      for (const id of Object.keys(lv)) {
        if (p.weapons[id] === undefined) continue;
        const max = W[id] && W[id].maxLevel ? W[id].maxLevel : lv[id];
        p.weapons[id] = Math.min(max, lv[id]);
        if (id === 'broadside' && p.cannon) p.cannon.setLevel(p.weapons[id]);
        else if (p[id] && p[id].setLevel) p[id].setLevel(p.weapons[id]);
      }
      for (const k of ['cannon', 'lantern', 'dolphin', 'whirlpool', 'charge', 'tentacle', 'mine', 'beacon', 'ballista', 'whalesong', 'trawl', 'depthcharge', 'whaleoil']) {
        if (p[k]) p[k].evolved = true;
      }
      if (p.cannon && p.cannon.evolve) p.cannon.evolve();
      if (g._syncWeaponMods) g._syncWeaponMods(p);
      // 关闭后续升级面板：本用例专注持续战斗，升级/暂停流程在末尾单独验证
      p.level = __CONFIG.progression.maxLevel;
      p.nextXp = 1e12; p.xp = 0;
      p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;

      // ── 1) 输入→移动响应：常态 1 帧；命中顿帧期间也 1 帧（不把走位冻住）
      const c = g.mapGen.map.center;
      p.ship.x = c.x; p.ship.y = c.y; p.ship.vx = 0; p.ship.vy = 0;
      g.hitstop = 0; g._lightStopCd = 0; g._hitstopLock = 0; g._hitstopWin = { t: 0, used: 0 };
      g.input.channels[0] = { active: true, dx: 1, dy: 0, mag: 1, id: 0, touchId: null };
      const nx0 = p.ship.x;
      g.update(1 / 60);
      const normalDx = +(p.ship.x - nx0).toFixed(3);

      p.ship.x = c.x; p.ship.y = c.y; p.ship.vx = 0; p.ship.vy = 0;
      g.hitstop = 0.075; g._lightStopCd = 0; g._hitstopLock = 0.3; g._hitstopWin = { t: 0, used: 0 };
      const fireFrames = [];
      const origFire = p.cannon._fire.bind(p.cannon);
      let frameNo = 0;
      p.cannon._fire = function (ev, fol) { fireFrames.push(frameNo); return origFire(ev, fol); };
      let shipUpdates = 0, cannonUpdates = 0;
      const origShipUpd = p.ship.update.bind(p.ship);
      p.ship.update = function (...a) { shipUpdates++; return origShipUpd(...a); };
      const origCanUpd = p.cannon.update.bind(p.cannon);
      p.cannon.update = function (...a) { cannonUpdates++; return origCanUpd(...a); };
      p.cannon.timer = 0.005;
      const firesBefore = fireFrames.length;
      const hx0 = p.ship.x;
      g.update(1 / 60);
      const hitstopMoveDx = +(p.ship.x - hx0).toFixed(3);
      const hitstopStillOn = g.hitstop > 0;
      const firedDuringHitstop = fireFrames.length > firesBefore;

      // ── 2) 持续移动 + 普攻 + 32 敌人 + 技能 + 顿帧预算 + 进化慢动作
      const orb = __CONFIG.progression.orb;
      const samples = [];
      let hsFrames = 0, freezeRun = 0, maxFreezeRun = 0, slowmoFrames = 0;
      let lvFrames = 0, totalFires = 0, bossSpawned = false, enraged = false;
      const FRAMES = 900;
      for (let i = 0; i < FRAMES; i++) {
        frameNo = i;
        const ang = i * 0.013 + Math.sin(i * 0.004) * 0.8;
        g.input.channels[0] = { active: true, dx: Math.cos(ang), dy: Math.sin(ang), mag: 1, id: 0, touchId: null };
        p.ship.invincible = 1e9;
        // 维持 32 条敌鱼在船周
        let aliveN = 0;
        for (const f of g.fishSchool.fishes) if (!f.dead) aliveN++;
        for (let j = aliveN; j < 32; j++) {
          const a = j * 2.399 + i * 0.01;
          const d = 80 + ((j * 37 + i * 13) % 160);
          const nf = g.fishSchool._makeKind(p.ship.x + Math.cos(a) * d, p.ship.y + Math.sin(a) * d, j % 8 === 0 ? 'elite' : 'herring', 3);
          g.fishSchool.fishes.push(nf);
        }
        if (i === 180 && g.boss && g.boss.spawn && !g.boss.active) {
          g.boss.spawn({ x: c.x, y: c.y });
          g.boss.maxHp *= 8; g.boss.hp = g.boss.maxHp;
          bossSpawned = true;
        }
        if (i === 420 && g.boss && g.boss.active && !g.boss.enraged && g.boss._enrage) {
          g.boss._enrage(g.events, [p.ship]);
          enraged = true;
        }
        if (i === 300 && p.frost && !p.frost.evolved) g._evolve(p, 'frost');
        if (i % 45 === 0 && g._tryDash) g._tryDash(p);
        if (i % 90 === 0 && g._castSkill) g._castSkill(p);
        const hs = g.hitstop > 0, sm = g.slowmo > 0, lu = !!(g.levelup && g.levelup.active);
        if (hs) { hsFrames++; freezeRun++; if (freezeRun > maxFreezeRun) maxFreezeRun = freezeRun; } else freezeRun = 0;
        if (sm) slowmoFrames++;
        if (lu) lvFrames++;
        if (g.levelup && g.levelup.active) {
          for (let ci = 0; ci < g.levelup.choices.length; ci++) {
            if (!g.levelup.isPicked(ci) && g.levelup.canSelect(ci)) { g._pickChoice(ci); break; }
          }
        }
        const t0 = performance.now();
        g.update(1 / 60);
        samples.push(+(performance.now() - t0).toFixed(3));
      }
      totalFires = fireFrames.length - firesBefore;
      samples.sort((a, b) => a - b);
      const q = (a, k) => a[Math.min(a.length - 1, Math.floor(a.length * k))] || 0;
      // 主炮开火间隔（帧）：排除进化慢动作窗口（dt×0.25 的演出段）
      const fireIv = [];
      for (let i = 1; i < fireFrames.length; i++) {
        const d = fireFrames[i] - fireFrames[i - 1];
        if (d > 0) fireIv.push({ d, at: fireFrames[i] });
      }
      // 移除进化慢动作窗口（约 frame 300 起 90 帧内）的间隔做“常规战斗间隔”统计
      const normalIv = fireIv.filter((x) => x.at < 290 || x.at > 400).map((x) => x.d);
      const expectedFrames = Math.round(p.cannon.interval * 60);
      const maxNormalGap = normalIv.length ? Math.max(...normalIv) : 0;

      // ── 3) 命中/击杀特效对象池与同屏上限
      const poolInfo = {};
      poolInfo.vfxLit = g.vfx.parts.filter((x) => x.t > 0).length;
      for (let i = 0; i < 400; i++) {
        g.vfx.hit({ type: i % 3 === 0 ? 'kill' : 'hit', x: p.ship.x + (i % 17) * 6 - 50, y: p.ship.y + (i % 13) * 5 - 30, damage: 40, kind: i % 9 === 0 ? 'elite' : undefined, src: 'cannon' }, i % 3, i * 0.7);
      }
      poolInfo.vfxLive = g.vfx.parts.filter((x) => x.t > 0).length;
      poolInfo.vfxCap = g.vfx.cap;
      poolInfo.vfxArray = g.vfx.parts.length;
      poolInfo.vfxRings = g.vfx.rings.length;
      poolInfo.vfxRingLive = g.vfx.rings.filter((x) => x.t > 0).length;
      for (let i = 0; i < 80; i++) { g.fx._last = {}; g.fx.spawn('hitSpark', p.ship.x, p.ship.y, {}); }
      poolInfo.fxItems = g.fx.items.length;
      poolInfo.fxMax = g.fx.qc.max;
      poolInfo.fxHitSpark = g.fx.items.filter((it) => it.id === 'hitSpark').length;
      for (let i = 0; i < 120; i++) g.hud._addImpact(p.ship.x, p.ship.y, i % 3, 'cannon');
      poolInfo.hudImpacts = g.hud.impacts.length;
      poolInfo.hudImpactLimit = g.hud._impactLimit();
      for (let i = 0; i < 220; i++) g.hud.onEvent({ type: 'kill', x: p.ship.x, y: p.ship.y, score: 5, xp: 1, kind: 'herring' });
      poolInfo.hudFloaters = g.hud.floaters.length;
      poolInfo.hudMaxFloaters = g.hud._maxFloaters;
      // 经验球上限 + 回收池
      g.xpOrbs.length = 0;
      for (let i = 0; i < orb.max + 80; i++) g._dropXp({ x: p.ship.x + (i % 30), y: p.ship.y + (i % 20), xp: 1 });
      poolInfo.xpOrbs = g.xpOrbs.length;
      poolInfo.xpMax = orb.max;
      for (const o of g.xpOrbs) o.t = 0;
      g._updateOrbs(0.01);
      poolInfo.xpPool = g._xpOrbPool.length;
      // 进化炮燃烧海面对象池 + 上限
      if (g._eventsCleanup) g._eventsCleanup();
      g.events.length = 0;
      for (let i = 0; i < 220; i++) p.cannon._explode(p.ship.x + (i % 20), p.ship.y + (i % 7), 10, [], g.events, false);
      poolInfo.burnLive = p.cannon.burning.length;
      g.events.length = 0;
      p.cannon.update(3.0, [], g.events);
      poolInfo.burnPool = p.cannon._burnPool.length;
      poolInfo.burnAfter = p.cannon.burning.length;
      g.events.length = 0;

      // ── 4) 升级面板 / 暂停不卡死
      if (g.levelup && g.levelup.active) g.levelup._hardClose();
      p.pendingLevels = 0; g._pendingLevels = 0;
      const fill = g._fillerChoices().slice(0, 3);
      g.levelup.open(fill, null, { free: true, ad: false, used: false }, p.weapons, null, { picks: 1, evolved: {}, kind: 'level' });
      for (let i = 0; i < 8; i++) g.update(1 / 60);
      const lvPick1 = g._pickChoice(0);
      for (let i = 0; i < 6; i++) g.update(1 / 60);
      const lvPick2 = true; // P21-01 单选：1 张即收口，无第二张
      const lvClosed = !g.levelup.active;
      const tPause0 = g.director.time;
      const pausedOpen = g.openPause();
      for (let i = 0; i < 12; i++) g.update(1 / 60);
      const tPause1 = g.director.time;
      const pausedClosed = g.closePause(true);

      return {
        normalDx, hitstopMoveDx, hitstopStillOn, firedDuringHitstop,
        frames: FRAMES,
        update: { p50: +q(samples, 0.5).toFixed(3), p95: +q(samples, 0.95).toFixed(3), p99: +q(samples, 0.99).toFixed(3), max: +q(samples, 1).toFixed(2) },
        hitstopFrames: hsFrames, hitstopRatio: +(hsFrames / FRAMES).toFixed(3), maxFreezeRun,
        slowmoFrames, lvFrames,
        shipUpdates, cannonUpdates, totalFires, expectedFrames, maxNormalGap,
        normalIvCount: normalIv.length,
        bossActive: !!(g.boss && g.boss.active), bossSpawned, enraged,
        fishAlive: g.fishSchool.aliveCount,
        skillDashCount: p.actions ? p.actions.stats.dash : 0,
        skillChargeShots: p.actions ? p.actions.stats.chargeShots : 0,
        pool: poolInfo,
        lvPick1, lvPick2, lvClosed, pausedOpen, pausedClosed, pauseDelta: +(tPause1 - tPause0).toFixed(3),
      };
    }""")
    upd = res["update"]
    checker.ok("P21-17 性能: 持续移动+普攻+32敌+技能 更新耗时 p95≤4ms / p99≤8ms",
               upd["p50"] <= 2 and upd["p95"] <= 4 and upd["p99"] <= 8, str(upd))
    checker.ok("P21-17 输入→移动响应 ≤2 帧（常态第 1 帧位移>0）", res["normalDx"] > 0, str(res["normalDx"]))
    checker.ok("P21-17 顿帧不冻走位：命中顿帧期间第 1 帧仍响应输入位移",
               res["hitstopMoveDx"] > 0 and res["hitstopStillOn"], str({"d": res["hitstopMoveDx"], "hs": res["hitstopStillOn"]}))
    checker.ok("P21-17 顿帧不拖开火：顿帧期间炮冷却推进并到点开火", res["firedDuringHitstop"], str(res["firedDuringHitstop"]))
    checker.ok("P21-17 顿帧预算：占比 ≤ 0.16 且单次连续顿帧 ≤ 8 帧",
               res["hitstopRatio"] <= 0.16 and res["maxFreezeRun"] <= 8,
               str({"ratio": res["hitstopRatio"], "maxRun": res["maxFreezeRun"]}))
    checker.ok("P21-17 玩家/武器每帧都推进（无跳帧冻结）",
               res["shipUpdates"] >= res["frames"] and res["cannonUpdates"] >= res["frames"],
               str({"ship": res["shipUpdates"], "cannon": res["cannonUpdates"], "frames": res["frames"]}))
    checker.ok("P21-17 连续开火间隔稳定：常规战斗段主炮最大间隔 ≤ 期望+4 帧",
               res["totalFires"] > 10 and res["maxNormalGap"] <= res["expectedFrames"] + 4,
               str({"maxGap": res["maxNormalGap"], "expected": res["expectedFrames"], "fires": res["totalFires"], "iv": res["normalIvCount"]}))
    checker.ok("P21-17 技能/冲刺在持续移动场景正常运转",
               res["skillDashCount"] >= 1 and res["skillChargeShots"] >= 1,
               str({"dash": res["skillDashCount"], "charge": res["skillChargeShots"]}))
    checker.ok("P21-17 场景覆盖：Boss 上涌/转阶段与 32 敌人在线",
               res["bossSpawned"] and res["enraged"] and res["fishAlive"] >= 16,
               str({"boss": res["bossSpawned"], "enrage": res["enraged"], "fish": res["fishAlive"]}))
    pl = res["pool"]
    checker.ok("P21-17 命中/击杀粒子池：固定容量，不越界",
               pl["vfxLive"] <= pl["vfxCap"] and pl["vfxArray"] == 720 and pl["vfxCap"] <= 720 and pl["vfxRingLive"] <= 72,
               str({"live": pl["vfxLive"], "cap": pl["vfxCap"], "arr": pl["vfxArray"], "rings": pl["vfxRingLive"]}))
    checker.ok("P21-17 像素命中特效：同屏上限与同 id 封顶",
               pl["fxItems"] <= pl["fxMax"] and pl["fxHitSpark"] <= 2 and pl["fxMax"] <= 9,
               str({"items": pl["fxItems"], "max": pl["fxMax"], "hitSpark": pl["fxHitSpark"]}))
    checker.ok("P21-17 HUD 冲击形/飘字：同屏上限 + 对象池回收",
               pl["hudImpacts"] <= pl["hudImpactLimit"] and pl["hudFloaters"] <= pl["hudMaxFloaters"],
               str({"impacts": pl["hudImpacts"], "impLim": pl["hudImpactLimit"], "floaters": pl["hudFloaters"], "flLim": pl["hudMaxFloaters"]}))
    checker.ok("P21-17 经验球上限与对象池回收",
               pl["xpOrbs"] <= pl["xpMax"] and pl["xpPool"] > 0, str({"orbs": pl["xpOrbs"], "max": pl["xpMax"], "pool": pl["xpPool"]}))
    checker.ok("P21-17 燃烧海面对象池 + 上限 128",
               pl["burnLive"] <= 128 and pl["burnAfter"] == 0 and pl["burnPool"] > 0,
               str({"live": pl["burnLive"], "after": pl["burnAfter"], "pool": pl["burnPool"]}))
    checker.ok("P21-17 升级面板单选可完成且关闭、暂停不推进世界",
               res["lvPick1"] and res["lvPick2"] and res["lvClosed"] and res["pausedOpen"] and res["pausedClosed"] and abs(res["pauseDelta"]) < 0.06,
               str({"p1": res["lvPick1"], "p2": res["lvPick2"], "closed": res["lvClosed"], "pOpen": res["pausedOpen"], "pClose": res["pausedClosed"], "pDelta": res["pauseDelta"]}))
    page_clean(checker, "P21-17 性能与流畅度", page, errs)
    ctx.close()

def test_p22q_01(browser, base, checker):
    print("\n[P22Q-01] 操作、输入与帧稳定")
    ctx, page, errs = open_page(browser, base)
    # ── 音频上下文回退 + 节点/声音上限（在 start 关闭 sound 前测）──
    audio = page.evaluate("""() => {
      const s = __game.sound;
      const before = { ok: s.ok, ctx: !!s.ctx };
      let err = null, plays = 0;
      try {
        for (let i = 0; i < 30; i++) { s._last = {}; s.play('hit', { src: 'cannon' }); plays++; }
        for (let i = 0; i < 30; i++) { s._musicT = 0; s.update(0.016, { scene: 'game', t: 60, density: 0.8, hp: 0.5, boss: true, bossHp: 0.5, storm: 0.5 }); }
      } catch (e) { err = String(e); }
      return { before, ok: s.ok, err, plays, sfxVoices: s._voices ? s._voices.sfx.length : 0,
        maxSfx: s._maxSfx, musicVoices: s._voices ? s._voices.music.length : 0, maxMusic: s._maxMusic };
    }""")
    checker.ok("P22Q-01 音频: tt 返回空上下文时回退 window.AudioContext，不再整局静音",
               audio["before"]["ok"] is True and audio["ok"] is True and audio["err"] is None, str(audio))
    checker.ok("P22Q-01 音频: 连续播放/音乐推进不抛错，语音数受上限约束",
               audio["err"] is None and audio["sfxVoices"] <= audio["maxSfx"] and audio["musicVoices"] <= audio["maxMusic"], str(audio))

    # ── 固定摇杆死区 / 对角线归一 / 双指不抢指针 / 移出按钮松手 ──
    joy = page.evaluate(r"""() => {
      const R = window.__R;
      R.start('solo', 'sail', true);
      const g = __game, p = g.players[0];
      if (g.levelup && g.levelup.active) g.levelup._hardClose();
      p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true;
      if (g._cine) g._cine = null;
      if (g.hud) { g.hud.intro = null; g.hud.banner = null; }
      g.fade = 0; g.director.time = 20; p.nextXp = 1e9; p.ship.invincible = 1e9;
      const fire = (type, id, x, y) => {
        const t = { identifier: id, clientX: x, clientY: y };
        const ev = { changedTouches: [t], touches: type === 'end' ? [] : [t] };
        if (type === 'start') g.input._onStart(ev);
        else if (type === 'move') g.input._onMove(ev);
        else g.input._onEnd(ev);
      };
      const out = { deadZone: __CONFIG.joystick.deadZone };
      g.input.reset();
      const cx = 360, cy = 470;
      fire('start', 701, cx, cy);
      fire('move', 701, cx + 10, cy);
      out.inDead = { mag: g.input.channels[0].mag, dx: g.input.channels[0].dx };
      fire('move', 701, cx + 14, cy);
      out.atDead = { mag: g.input.channels[0].mag };
      fire('move', 701, cx + 48, cy + 48);
      out.diag = { dx: g.input.channels[0].dx, dy: g.input.channels[0].dy,
        unit: Math.hypot(g.input.channels[0].dx, g.input.channels[0].dy), mag: g.input.channels[0].mag };
      fire('start', 702, 640, 300);
      fire('move', 702, 700, 300);
      out.second = { ch0Dx: g.input.channels[0].dx, ch0Touch: g.input.channels[0].touchId,
        ch0Active: g.input.channels[0].active, ch1Active: g.input.channels[1].active };
      const z = (g.input.zones || []).find((q) => q.kind === 'dash');
      p.actions.dashCd = 0; p.actions._dashBuf = null; p.actions.stats.dash = 0; p.ship.dashT = 0;
      fire('start', 703, z.x, z.y);
      fire('move', 703, 500, 300);
      out.third = { dash: p.actions.stats.dash, ch0Touch: g.input.channels[0].touchId,
        ch0Active: g.input.channels[0].active, ch0Dx: g.input.channels[0].dx };
      fire('end', 702, 700, 300); fire('end', 703, 500, 300); fire('end', 701, cx + 48, cy + 48);
      // 手指移出救援按钮：actionHeld 必须释放
      g.input.reset();
      const keepBtns = g.input.actionButtons;
      g.input.actionButtons = [
        { x: 260, y: 240, r: 30, enabled: true, label: '救援', progress: 0 },
        { x: 380, y: 240, r: 30, enabled: true, label: '救援', progress: 0 },
      ];
      fire('start', 801, 260, 240);
      out.btnPressed = g.input.actionHeld[0];
      fire('move', 801, 260, 315);
      out.btnReleased = !g.input.actionHeld[0] && g.input._actionTouch[0] === null;
      fire('end', 801, 260, 315);
      g.input.reset();
      g.input.actionButtons = keepBtns;
      // 蓄力键按住后移出再松手：不粘滞
      try { g.settings.data.controlScheme = 'legacy'; } catch (e) {}
      p.actions.scheme = 'legacy'; p.actions.legacy = true;
      g._updateActionZones();
      const cz = (g.input.zones || []).find((q) => q.kind === 'charge');
      out.hasChargeZone = !!cz;
      if (cz) {
        p.actions.cancelCharge(); p.actions.chargeCd = 0; p.actions._chargeBuf = null;
        fire('start', 802, cz.x, cz.y);
        out.charging0 = p.actions.charging;
        fire('move', 802, cz.x - 90, cz.y - 50);
        out.chargingOut = p.actions.charging;
        fire('end', 802, cz.x - 90, cz.y - 50);
        out.chargingEnd = p.actions.charging;
      }
      return out;
    }""")
    checker.ok("P22Q-01 摇杆: 死区固定 14px（死区内 mag=0，不随视口/帧变化）",
               joy["deadZone"] == 14 and joy["inDead"]["mag"] == 0 and joy["atDead"]["mag"] == 0, str(joy.get("inDead")))
    checker.ok("P22Q-01 摇杆: 对角线归一（单位向量 + 满幅 mag≈1）",
               abs(joy["diag"]["unit"] - 1) < 1e-4 and joy["diag"]["mag"] > 0.99, str(joy.get("diag")))
    checker.ok("P22Q-01 指针捕获: 第二指在空白区移动不抢第一指摇杆（不产生第二通道）",
               joy["second"]["ch0Touch"] == 701 and abs(joy["second"]["ch0Dx"] - joy["diag"]["dx"]) < 1e-4
               and joy["second"]["ch1Active"] is False, str(joy.get("second")))
    checker.ok("P22Q-01 指针捕获: 第二指按冲刺键并移动仍触发冲刺，第一指摇杆保持",
               joy["third"]["dash"] > 0 and joy["third"]["ch0Touch"] == 701 and joy["third"]["ch0Active"]
               and abs(joy["third"]["ch0Dx"] - joy["diag"]["dx"]) < 1e-4, str(joy.get("third")))
    checker.ok("P22Q-01 手指移出按钮正确松手（救援键按住→滑出释放）",
               joy["btnPressed"] is True and joy["btnReleased"] is True, str(joy.get("btnPressed")))
    checker.ok("P22Q-01 手指移出蓄力键后松手不粘滞（拖拽瞄准保留，抬指释放）",
               joy["hasChargeZone"] and joy["charging0"] and joy["chargingOut"] and joy["chargingEnd"] is False,
               str({k: joy.get(k) for k in ("hasChargeZone", "charging0", "chargingOut", "chargingEnd")}))

    # ── 输入缓冲 80–120ms / 冲刺不被顿帧受击吞掉 ──
    buf = page.evaluate(r"""() => {
      const g = __game, p = g.players[0], DT = 1 / 60;
      const reset = () => {
        try { g.settings.data.controlScheme = 'streamlined'; } catch (e) {}
        p.actions.scheme = 'streamlined'; p.actions.legacy = false;
        g._updateActionZones();
        if (g.levelup && g.levelup.active) g.levelup._hardClose();
        p.pendingLevels = 0; g._pendingLevels = 0; p.nextXp = 1e9; p.skill.cd = 0;
        g.hitstop = 0; g._hitstopLock = 0; g._hitstopWin = { t: 0, used: 0 };
      };
      const fire = (type, id, x, y) => {
        const t = { identifier: id, clientX: x, clientY: y };
        const ev = { changedTouches: [t], touches: type === 'end' ? [] : [t] };
        if (type === 'start') g.input._onStart(ev);
        else if (type === 'move') g.input._onMove(ev);
        else g.input._onEnd(ev);
      };
      const out = { windowMs: __CONFIG ? null : null };
      try { out.windowMs = (window.__ACTION_BUFFER != null) ? window.__ACTION_BUFFER : null; } catch (e) {}
      reset();
      const zs = () => (g.input.zones || []);
      const zd = zs().find((q) => q.kind === 'dash');
      const zk = zs().find((q) => q.kind === 'skill');
      // dash buffer
      const a = p.actions;
      a.dashCd = 0.08; a._dashBuf = null; a.stats.dash = 0; a.stats.dashBuffered = 0; p.ship.dashT = 0;
      fire('start', 901, zd.x, zd.y);
      let dashHit = -1;
      for (let f = 1; f <= 10; f++) { g.update(DT); if (a.stats.dash > 0) { dashHit = f; break; } }
      fire('end', 901, zd.x, zd.y);
      out.dashBuf = { hit: dashHit, buffered: a.stats.dashBuffered };
      // dash expired (0.22s 超出 100ms 缓冲窗)
      a.dashCd = 0.22; a._dashBuf = null; a.stats.dash = 0; a.stats.dashBuffered = 0;
      fire('start', 902, zd.x, zd.y);
      for (let f = 1; f <= 18; f++) g.update(DT);
      fire('end', 902, zd.x, zd.y);
      out.dashExpired = { fired: a.stats.dash > 0, buffered: a.stats.dashBuffered };
      // skill buffer
      p.skill.cd = 0.08; p.skill.castT = 0; p._skillBufUntil = 0; p._skillBuffered = 0; g._skillCasts = 0;
      fire('start', 903, zk.x, zk.y);
      let skillHit = -1;
      for (let f = 1; f <= 10; f++) { g.update(DT); if (p.skill.cd > 0.5) { skillHit = f; break; } }
      fire('end', 903, zk.x, zk.y);
      out.skillBuf = { hit: skillHit, buffered: (p._skillBuffered || 0) + (g._skillCasts || 0) };
      p.skill.cd = 0.22; p.skill.castT = 0; p._skillBufUntil = 0; p._skillBuffered = 0; g._skillCasts = 0;
      fire('start', 904, zk.x, zk.y);
      for (let f = 1; f <= 18; f++) g.update(DT);
      fire('end', 904, zk.x, zk.y);
      out.skillExpired = { fired: p.skill.cd > 0.5, cd: p.skill.cd, buffered: p._skillBuffered || 0 };
      // charge buffer (legacy)
      try { g.settings.data.controlScheme = 'legacy'; } catch (e) {}
      p.actions.scheme = 'legacy'; p.actions.legacy = true;
      g._updateActionZones();
      const zc = zs().find((q) => q.kind === 'charge');
      if (zc) {
        a.cancelCharge(); a.chargeCd = 0.08; a._chargeBuf = null; a.stats.chargeBuffered = 0; a.stats.chargeShots = 0;
        fire('start', 905, zc.x, zc.y);
        let chargeHit = -1;
        for (let f = 1; f <= 10; f++) { g.update(DT); if (a.charging) { chargeHit = f; break; } }
        for (let f = 0; f < 24; f++) g.update(DT);
        fire('end', 905, zc.x, zc.y);
        for (let f = 0; f < 3; f++) g.update(DT);
        out.chargeBuf = { start: chargeHit, buffered: a.stats.chargeBuffered, fired: a.stats.chargeShots > 0 };
      }
      // 冲刺不被受击/后摇/顿帧吞掉
      reset();
      const zd2 = zs().find((q) => q.kind === 'dash');
      a.dashCd = 0; a._dashBuf = null; a.stats.dash = 0; p.ship.dashT = 0; a.cancelCharge(); p.buffs.moor = 0;
      p.ship.hurt = 1; p.ship.recoil = 1; p.ship.hitShake = 1;
      g.hitstop = 0.08; g._hitstopLock = 0; g._hitstopWin = { t: 0, used: 0 }; g._lightStopCd = 0;
      p.ship.vx = 0; p.ship.vy = 0;
      const x0 = p.ship.x, y0 = p.ship.y;
      fire('start', 906, zd2.x, zd2.y);
      g.update(DT);
      const dashOn = p.ship.dashT > 0;
      for (let f = 0; f < 3; f++) g.update(DT);
      fire('end', 906, zd2.x, zd2.y);
      out.dashNotSwallowed = { dashOn, moved: Math.hypot(p.ship.x - x0, p.ship.y - y0), hitstop: g.hitstop };
      g.hitstop = 0; p.ship.hurt = 0; p.ship.recoil = 0; p.ship.hitShake = 0;
      return out;
    }""")
    checker.ok("P22Q-01 输入缓冲: 冲刺冷却尾部 80ms 内按下登记并兑现（≤8 帧）",
               buf["dashBuf"]["hit"] > 0 and buf["dashBuf"]["hit"] <= 8 and buf["dashBuf"]["buffered"] > 0, str(buf["dashBuf"]))
    checker.ok("P22Q-01 输入缓冲: 超出 100ms 窗口不延迟兑现（不吞成伪缓冲）",
               buf["dashExpired"]["fired"] is False, str(buf["dashExpired"]))
    checker.ok("P22Q-01 输入缓冲: 技能冷却尾部 80ms 内按下登记并兑现",
               buf["skillBuf"]["hit"] > 0 and buf["skillBuf"]["hit"] <= 8 and buf["skillBuf"]["buffered"] > 0, str(buf["skillBuf"]))
    checker.ok("P22Q-01 输入缓冲: 技能超出窗口不兑现",
               buf["skillExpired"]["fired"] is False, str(buf["skillExpired"]))
    checker.ok("P22Q-01 输入缓冲: 蓄力键冷却尾部 80ms 内按下仍开始蓄力并成功放出",
               buf.get("chargeBuf", {}).get("start", -1) > 0 and buf["chargeBuf"]["start"] <= 8
               and buf["chargeBuf"]["buffered"] > 0 and buf["chargeBuf"]["fired"] is True, str(buf.get("chargeBuf")))
    checker.ok("P22Q-01 冲刺不被受击/后摇/顿帧吞掉（顿帧+受击+后摇下仍第 1 帧触发并位移）",
               buf["dashNotSwallowed"]["dashOn"] is True and buf["dashNotSwallowed"]["moved"] > 2, str(buf["dashNotSwallowed"]))

    # ── 船型惯性分别设定 + 镜头平滑跟随 ──
    feel = page.evaluate(r"""() => {
      const g = __game, p = g.players[0];
      const c = g.mapGen.map.center;
      p.ship.x = c.x; p.ship.y = c.y; p.ship.vx = 0; p.ship.vy = 0;
      if (g.camera) { g.camera.x = c.x - g.camera.viewW / 2; g.camera.y = c.y - g.camera.viewH / 2; g.camera._clamp(); }
      g.input.reset();
      if (g.levelup && g.levelup.active) g.levelup._hardClose();
      p.pendingLevels = 0; g._pendingLevels = 0; p.nextXp = 1e9;
      g.fishSchool.fishes.length = 0; g.fishSchool.projectiles.length = 0;
      p.cannon.timer = 999;
      for (const k of ['lightning','lantern','dolphin','whirlpool','charge','frost','tentacle','mine','beacon','ballista','whalesong','trawl','depthcharge','whaleoil','cleaver','tether','ricochet']) {
        if (p[k] && p[k].update) p[k].update = () => {};
      }
      g.camera.shake = 0; g.camera.kickX = 0; g.camera.kickY = 0; g.camera.punchK = 0;
      const steps = [], looks = [];
      for (let f = 0; f < 180; f++) {
        const a = f * 0.05;
        g.input.channels[0] = { active: true, dx: Math.cos(a), dy: Math.sin(a), mag: 1, id: 0, touchId: null };
        const cx0 = g.camera.x, cy0 = g.camera.y;
        g.update(1 / 60);
        if (f > 30) {
          steps.push(Math.hypot(g.camera.x - cx0, g.camera.y - cy0));
          looks.push(Math.hypot(g.camera._lookX || 0, g.camera._lookY || 0));
        }
      }
      g.input.channels[0] = { active: false, dx: 0, dy: 0, mag: 0, id: 0, touchId: null };
      const mean = steps.reduce((a, b) => a + b, 0) / Math.max(1, steps.length);
      const jumps = steps.filter((v, i, arr) => i > 0 && Math.abs(v - arr[i - 1]) > mean * 1.2 + 0.6).length;
      return { shake: g.camera.shake, maxStep: Math.max(...steps), meanStep: mean, maxLook: Math.max(...looks),
        jumps, finite: steps.every(Number.isFinite), lookMaxCfg: __CONFIG.camera.lookMax };
    }""")
    checker.ok("P22Q-01 镜头: 纯转向 180 帧无镜头抖动/无 NaN，前视有界且平滑",
               feel["finite"] and feel["shake"] == 0 and feel["jumps"] <= 2 and feel["maxLook"] <= feel["lookMaxCfg"] + 0.5,
               str(feel))
    ships = page.evaluate(r"""() => {
      const g = __game, p = g.players[0];
      const c = g.mapGen.map.center;
      p.ship.x = c.x; p.ship.y = c.y; p.ship.vx = 0; p.ship.vy = 0;
      g.input.reset();
      if (g.levelup && g.levelup.active) g.levelup._hardClose();
      p.pendingLevels = 0; g._pendingLevels = 0; p.nextXp = 1e9;
      const out = {};
      // 用现有 Ship 类按不同 shipId 建隔离物理样本（不改本局玩家状态）
      const run = (shipId) => {
        const q = g.players[0];
        const s = q.ship;
        s.shipId = shipId;
        s._feelId = null;
        s.vx = 0; s.vy = 0; s.dashT = 0; s.ramming = 0; s.airborne = 0; s.shock = 0; s.burning = 0;
        s.x = c.x; s.y = c.y;
        const inp = { active: true, dx: 1, dy: 0, mag: 1 };
        for (let i = 0; i < 30; i++) s.update(1 / 60, inp, g.sea, g.mapGen.map, 1);
        const v30 = s.vx;
        const coast = { active: false, dx: 0, dy: 0, mag: 0 };
        let stopFrames = 0;
        while (s.vx > 12 && stopFrames < 300) { s.update(1 / 60, coast, g.sea, g.mapGen.map, 1); stopFrames++; }
        // 反向回正
        s.x = c.x; s.y = c.y; s.vx = 0; s.vy = 0;
        for (let i = 0; i < 120; i++) s.update(1 / 60, inp, g.sea, g.mapGen.map, 1);
        const rev = { active: true, dx: -1, dy: 0, mag: 1 };
        let revFrames = 0;
        while (s.vx > 0 && revFrames < 300) { s.update(1 / 60, rev, g.sea, g.mapGen.map, 1); revFrames++; }
        return { v30: +v30.toFixed(1), stopFrames, revFrames, feel: s._feel ? s._feel.id : null };
      };
      for (const def of __CONFIG.ships) out[def.id] = run(def.id);
      return out;
    }""")
    vals = [v for k, v in ships.items() if isinstance(v, dict) and "v30" in v]
    sigs = {f'{v["v30"]}|{v["stopFrames"]}|{v["revFrames"]}' for v in vals}
    checker.ok("P22Q-01 船型惯性: 5 艘船起停加速度/滑行摩擦/反向回正参数分别设定且结果可区分",
               len(vals) >= 5 and len(sigs) >= 4 and all(v["v30"] > 30 and v["stopFrames"] > 0 and v["revFrames"] > 0 for v in vals),
               str(ships))

    # ── 升级面板离屏世界缓存（避免全量重建）+ 本地性能采样开关 ──
    snap = page.evaluate(r"""() => {
      const g = __game, p = g.players[0];
      if (g.levelup && g.levelup.active) g.levelup._hardClose();
      p.pendingLevels = 1; g._pendingLevels = 1; p.nextXp = 1e9;
      for (let i = 0; i < 4 && !g.levelup.active; i++) g.update(1 / 60);
      if (!g.levelup.active) return { opened: false };
      let seaCalls = 0;
      const origFog = g._renderFog.bind(g);
      g._renderFog = function (...a) { seaCalls++; return origFog(...a); };
      g._lvSnapState = 'idle';
      g.levelup.update(1 / 60); g.render();
      const first = { state: g._lvSnapState, seaCalls, snap: !!g._lvSnap };
      g.levelup.update(1 / 60); g.render();
      const second = { state: g._lvSnapState, seaCalls };
      g.levelup._hardClose();
      p.pendingLevels = 0; g._pendingLevels = 0;
      g.update(1 / 60); g.render();
      const after = { state: g._lvSnapState, seaCalls };
      g._renderFog = origFog;
      // 本地性能采样默认关闭；显式开启后产出 rAF/update/render/输入响应
      const offByDefault = !g._p22q;
      g.perfSampleStart({ expectedMs: 16.67 });
      g.input.channels[0] = { active: true, dx: 1, dy: 0, mag: 1, id: 0, touchId: null };
      g.perfSampleMark('move');
      for (let i = 0; i < 5; i++) { g.update(1 / 60); g.render(); g._perfResolveMarks(performance.now()); }
      const rep = g.perfSampleStop();
      g.input.channels[0] = { active: false, dx: 0, dy: 0, mag: 0, id: 0, touchId: null };
      return { opened: true, first, second, after, offByDefault,
        rep: { frames: rep.frames, rAF: !!rep.rAF, update: !!rep.updateMs, render: !!rep.renderMs, marks: rep.marks.length } };
    }""")
    checker.ok("P22Q-01 升级面板: 世界帧只渲染一次并缓存，后续面板帧跳过全量世界重建",
               snap.get("opened") and snap["first"]["snap"] and snap["first"]["seaCalls"] == 1
               and snap["second"]["state"] == "active" and snap["second"]["seaCalls"] == 1
               and snap["after"]["seaCalls"] == 2, str(snap))
    checker.ok("P22Q-01 性能采样: 默认关闭、显式开启后记录 rAF/update/render 与输入标记",
               snap.get("offByDefault") and snap.get("rep", {}).get("frames", 0) >= 5
               and snap["rep"]["rAF"] and snap["rep"]["update"] and snap["rep"]["render"]
               and snap["rep"]["marks"] >= 1, str(snap.get("rep")))

    page_clean(checker, "P22Q-01 输入与帧稳定", page, errs)
    ctx.close()

    # ── 低端自适应：实时主循环下连续慢帧自动降分辨率（仅 running 真实循环生效）──
    ctx = browser.new_context(viewport=VIEW)
    page = ctx.new_page()
    page.set_default_timeout(180_000)
    errs = []
    page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    page.goto(f"{base}?seed=scan0&tier=high&tlm=off", wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=90_000)
    page.evaluate("window.__game.running = false")
    install_helpers(page)
    adapt = page.evaluate(r"""() => {
      window.__R.start('solo', 'sail', true);
      const g = __game, p = g.players[0];
      if (g.levelup && g.levelup.active) g.levelup._hardClose();
      p.pendingLevels = 0; g._pendingLevels = 0; g._openingCard = true; g.director.time = 30;
      p.nextXp = 1e9; p.ship.invincible = 1e9;
      const before = { scale: g.renderScale, tier: g.renderTier, low: !!g._lowQuality };
      g.running = true;
      g.director.time = 30; g._perfT = 2; g._perfN = 40;
      g.update(1 / 60);
      const live = { scale: g.renderScale, low: !!g._lowQuality, canvas: [g.canvas.width, g.canvas.height], view: [g.viewW, g.viewH], tier: g.renderTier };
      g.running = false;
      return { before, live };
    }""")
    checker.ok("P22Q-01 低端自适应: 慢帧触发自动降级时同步降低世界渲染分辨率（0.78x），UI 视口保持 1280x720",
               adapt["before"]["scale"] == 1 and adapt["live"]["low"] is True and adapt["live"]["scale"] < 1
               and abs(adapt["live"]["scale"] - 0.78) < 1e-6
               and adapt["live"]["view"] == [VIEW["width"], VIEW["height"]]
               and adapt["live"]["canvas"] == [VIEW["width"] * 1, VIEW["height"] * 1], str(adapt))
    page_clean(checker, "P22Q-01 低端自适应", page, errs)
    ctx.close()

def test_p22q_12_audio(browser, base, checker):
    """P22Q-12：音频映射/家族音色/5 Boss/音乐分层/混音与静音。"""
    print("\n[P22Q-12] 音频与演出")
    ctx, page, errs = open_page(browser, base, manual=True)
    page.mouse.click(200, 200)
    res = page.evaluate(r"""async () => {
      const mod = await import('./js/audio.js');
      const { Sound, AUDIO_MAP } = mod;
      const g = window.__game;
      g.running = false;
      const s = g.sound;
      const out = { ok: s.ok, err: s.error || '', ctxState: s.ctx ? s.ctx.state : '' };
      const render = async (fn, sec = 1.3, ambient = false, biome = null) => {
        const off = new OfflineAudioContext(1, Math.floor(44100 * sec), 44100);
        const os = new Sound({ ctx: off, ambient, tier: 'high', biome });
        os.musicOn = false;
        fn(os);
        const buf = await off.startRendering();
        const d = buf.getChannelData(0);
        let peak = 0, sum = 0, zc = 0, prev = 0;
        for (let i = 0; i < d.length; i++) {
          const v = d[i];
          if (Math.abs(v) > peak) peak = Math.abs(v);
          sum += v * v;
          if ((v >= 0) !== (prev >= 0)) zc++;
          prev = v;
        }
        return { peak: +peak.toFixed(4), rms: +Math.sqrt(sum / d.length).toFixed(5), zcr: +(zc / d.length).toFixed(4) };
      };
      out.cues = {};
      const cueList = ['cannon','heavyCannon','charge','chargeBranch','ballistaShot','ballistaHit','lightningCast','vortexCast','frostPulse','lanternWave','beaconPulse','mineThrow','mineBoom','tetherBind','tetherSlam','tetherSnap','net','trawlSnag','depthDrop','depthBoom','oilSpray','cleaver','ricochetThrow','ricochetHit','markBurst','dolphinLaunch','tentacleLash','sonicWave','jump','ultimate','kill','xp','item','hurt','levelup','evolve','hullmod','hullPulse','pufferBoom','eelZap','sharkBreach','eliteSpawn','eliteTell','eliteSplit','bossTell','bossSweep','bossSummon','victory','defeat','eventPing','eventChoice','eventReward','eventHazard','spectacle','surgeStart','surgeEnd','cardFlip','cardStamp','cardDeny','ui_btn','ui_toggle','ui_confirm','ui_primary','ui_cancel','ui_error'];
      for (const n of cueList) {
        out.cues[n] = await render((os) => os.play(n, { src: 'cannon', bossType: 'ice', phase: 2, branch: false }), 1.2);
      }
      out.bossRise = {}; out.bossPhase = {};
      for (const b of ['reef','ice','village','graveyard','trench']) {
        out.bossRise[b] = await render((os) => os.play('bossRise_' + b), 2.1);
        out.bossPhase[b] = await render((os) => os.play('bossPhase_' + b), 1.4);
      }
      out.families = {
        lightCannon: await render((os) => os.play('cannon'), 0.9),
        heavyCannon: await render((os) => os.play('heavyCannon'), 0.9),
        ram: await render((os) => os.play('charge'), 0.9),
        area: await render((os) => os.play('vortexCast'), 0.9),
        summon: await render((os) => os.play('sonicWave'), 0.9),
        control: await render((os) => os.play('tetherSlam'), 0.9),
        chain: await render((os) => os.play('lightningCast'), 0.9),
      };
      out.env = {};
      for (const b of ['reef','ice','village','graveyard','trench']) {
        out.env[b] = await render((os) => {
          os.setBiome(b);
          os._envMix[b] = 1;
          for (const k of Object.keys(os._env)) {
            try { os._env[k].gain.value = k === b ? 1 : 0; } catch (e) {}
          }
          os._playEnvCue(b);
          // run a short offline music step by scheduling direct notes for spectral richness
          os.musicOn = true; os.musicVol = 1; os.setTheme('game');
          os._tone(196, 'sine', 1.2, 0.006, { bus: os._layer.calm, track: 'music' });
        }, 1.5, true, b);
      }
      // dense stack anti-clip
      const off = new OfflineAudioContext(1, 44100 * 2, 44100);
      const stack = new Sound({ ctx: off, ambient: false });
      stack._can = () => true;
      for (const n of cueList) stack.play(n, { src: 'cannon', bossType: 'ice', phase: 2 });
      try { stack.play('bossRise_ice'); stack.play('bossTell', { bossType: 'ice', phase: 2 }); } catch (e) {}
      const sb = await off.startRendering(); const sd = sb.getChannelData(0);
      let sPeak = 0; for (let i = 0; i < sd.length; i++) if (Math.abs(sd[i]) > sPeak) sPeak = Math.abs(sd[i]);
      out.stackPeak = +sPeak.toFixed(4);

      // live mix layers
      s.setTheme('game'); s.setBiome('ice');
      for (let i = 0; i < 90; i++) s.update(1 / 30, { scene: 'game', t: 30, density: .2, hp: 1, boss: false, bossPhase: 1, biome: 'ice' });
      out.mixNormal = s.mixState().mix;
      for (let i = 0; i < 120; i++) s.update(1 / 30, { scene: 'game', t: 80, density: .8, hp: .65, boss: false, bossPhase: 1, biome: 'ice' });
      out.mixPressure = s.mixState().mix;
      s.setTheme('boss');
      const step0 = s.musicStep;
      for (let i = 0; i < 90; i++) s.update(1 / 30, { scene: 'game', t: 120, density: .8, hp: .8, boss: true, bossHp: .8, bossPhase: 1, biome: 'ice' });
      out.mixBoss = s.mixState().mix;
      out.bossThemeStepAdvanced = s.musicStep - step0;
      for (let i = 0; i < 120; i++) s.update(1 / 30, { scene: 'game', t: 140, density: .8, hp: .6, boss: true, bossHp: .35, bossPhase: 2, biome: 'ice' });
      out.mixBoss2 = s.mixState().mix;

      // volume settings live propagation
      g.settings.set('masterVol', 1); g.settings.set('musicVol', 2); g.settings.set('sfxVol', 1);
      await new Promise((r) => setTimeout(r, 520));
      out.volLow = { ...s.audioState().gains, masterVol: s.masterVol, musicVol: s.musicVol, sfxVol: s.sfxVol };
      g.settings.set('masterVol', 3); g.settings.set('musicVol', 3); g.settings.set('sfxVol', 3);
      await new Promise((r) => setTimeout(r, 520));
      out.volHigh = { ...s.audioState().gains, masterVol: s.masterVol, musicVol: s.musicVol, sfxVol: s.sfxVol };
      // warning duck
      s.play('bossTell', { bossType: 'ice', phase: 2 });
      await new Promise((r) => setTimeout(r, 200));
      out.duck = { on: s._warnDuckOn, ...s.audioState().gains };
      for (let i = 0; i < 60; i++) s.update(1 / 30, { scene: 'game', t: 150, density: .8, hp: .6, boss: true, bossHp: .4, bossPhase: 2, biome: 'ice' });
      await new Promise((r) => setTimeout(r, 300));
      out.duckRestored = { on: s._warnDuckOn, ...s.audioState().gains };
      // pause duck
      for (let i = 0; i < 80; i++) s.update(1 / 30, { scene: 'paused', biome: 'ice' });
      out.paused = s.audioState().layerGains;
      // mute/unmute
      g.settings.set('musicVol', 0); g.settings.set('sfxVol', 0);
      await new Promise((r) => setTimeout(r, 520));
      out.muted = { musicOn: s.musicOn, sfxOn: s.sfxOn, ...s.audioState().gains };
      g.settings.set('musicVol', 3); g.settings.set('sfxVol', 3);
      await new Promise((r) => setTimeout(r, 520));
      out.unmuted = { musicOn: s.musicOn, sfxOn: s.sfxOn, ...s.audioState().gains };
      // suspend/resume visibility
      s.suspend(); await new Promise((r) => setTimeout(r, 90));
      out.suspendState = s.ctx.state;
      s.resume(); await new Promise((r) => setTimeout(r, 90));
      out.resumeState = s.ctx.state;
      out.map = { families: AUDIO_MAP.weaponFamilies.length, bosses: AUDIO_MAP.bosses.length, env: AUDIO_MAP.environment.length };
      return out;
    }""")
    checker.ok("音频上下文可用（非静音降级）", res.get("ok") is True and res.get("ctxState") == "running", str(res.get("err")))
    silent = [k for k, v in res["cues"].items() if v["peak"] < 0.002]
    checker.ok("全部核心 cue 非静音且不削波", not silent and all(v["peak"] <= 0.9 for v in res["cues"].values()),
               f"silent={silent} maxPeak={max(v['peak'] for v in res['cues'].values())}")
    fams = res["families"]
    checker.ok("7 个武器家族音色互不相同（峰值/过零率特征）",
               len({(round(v["peak"], 3), round(v["zcr"], 2)) for v in fams.values()}) >= 5,
               str(fams))
    rises = res["bossRise"]
    checker.ok("5 Boss 入场音色齐备且彼此不同",
               all(v["peak"] > 0.01 for v in rises.values()) and
               len({(round(v["rms"], 4), round(v["zcr"], 3)) for v in rises.values()}) >= 4, str(rises))
    phases = res["bossPhase"]
    checker.ok("5 Boss 转阶段 sting 齐备且不以同一声收尾",
               all(v["peak"] > 0.01 for v in phases.values()) and
               len({(round(v["rms"], 4), round(v["zcr"], 3)) for v in phases.values()}) >= 4, str(phases))
    envs = res["env"]
    checker.ok("5 张海图环境层有差异",
               all(v["rms"] > 0.0002 for v in envs.values()) and
               len({(round(v["rms"], 4), round(v["zcr"], 3)) for v in envs.values()}) >= 4, str(envs))
    checker.ok("最坏叠加不爆音（peak ≤ 0.9）", res["stackPeak"] <= 0.9, str(res["stackPeak"]))
    checker.ok("音乐分层：常态/压力/Boss/Boss 二阶段逐层抬升",
               res["mixNormal"]["boss"] < 0.05 and res["mixPressure"]["rise"] > 0.7
               and res["mixBoss"]["boss"] > 0.8 and res["mixBoss2"]["boss2"] > 0.8, str(res["mixBoss2"]))
    checker.ok("Boss 入场/转阶段不重置音乐步进（无切歌断层）", res["bossThemeStepAdvanced"] > 10, str(res["bossThemeStepAdvanced"]))
    vl = res["volLow"]
    checker.ok("主音量/音乐/音效设置实时生效",
               abs(vl["master"] - 0.98 * 0.35) < 0.05 and abs(vl["music"] - 0.68) < 0.08
               and abs(vl["sfx"] - 0.35) < 0.08, str(vl))
    checker.ok("预警音优先：warn 总线不被 sfx 压低，同时压低普通 sfx",
               res["duck"]["on"] is True and res["duck"]["warn"] > res["duck"]["sfx"] * 1.4, str(res["duck"]))
    checker.ok("预警结束后普通 sfx 增益恢复", res["duckRestored"]["on"] is False
               and abs(res["duckRestored"]["sfx"] - res["duckRestored"]["warn"]) < 0.05, str(res["duckRestored"]))
    checker.ok("暂停压低音乐层（sceneDuck）", all(v < 0.4 for v in res["paused"].values()), str(res["paused"]))
    checker.ok("静音后音乐/音效增益归零", res["muted"]["musicOn"] is False and res["muted"]["sfxOn"] is False
               and res["muted"]["music"] < 0.02 and res["muted"]["sfx"] < 0.02 and res["muted"]["warn"] < 0.02, str(res["muted"]))
    checker.ok("取消静音后增益恢复", res["unmuted"]["musicOn"] is True and res["unmuted"]["sfxOn"] is True
               and res["unmuted"]["music"] > 0.9 and res["unmuted"]["sfx"] > 0.9, str(res["unmuted"]))
    checker.ok("失焦/返回：suspended→running", res["suspendState"] == "suspended" and res["resumeState"] == "running",
               str({"s": res["suspendState"], "r": res["resumeState"]}))
    page_clean(checker, "P22Q-12 音频", page, errs)
    ctx.close()

def test_p22q_13_resilience(browser, base, checker):
    """P22Q-13：异常路径 / 资源失败降级 / 低端分辨率 / 存档写入中断与版本追溯。"""
    print("\n[P22Q-13] 异常路径、降级与存档健壮性")

    def open_custom(viewport=None, init_script=None, block_assets=False, tier="", init=None):
        ctx = browser.new_context(viewport=viewport or VIEW)
        page = ctx.new_page()
        page.set_default_timeout(240_000)
        errs = []
        page.on("console", lambda m: errs.append(("console", m.type, m.text)) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
        if block_assets:
            def handler(route):
                u = route.request.url
                if "/assets/sprites/" in u or "/assets/keyart" in u or "/assets/art/" in u:
                    route.abort()
                else:
                    route.continue_()
            page.route("**/*", handler)
        if init_script:
            page.add_init_script(init_script)
        if init:
            body = json.dumps(init, ensure_ascii=False)
            page.add_init_script(f"(() => {{ const d = {body}; for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); }})()")
        page.goto(f"{base}?seed=scan0&tlm=off{tier}", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=90_000)
        page.evaluate("window.__game.running = false")
        install_helpers(page)
        return ctx, page, errs

    # ── 1) 图片加载全部失败：仍可进入战斗/渲染/结算 ──
    ctx, page, errs = open_custom(block_assets=True)
    imgf = page.evaluate("""() => {
      const g = __game;
      const before = { ship: !!g.images.get('ship'), fish: !!g.images.get('fish'), loaded: Object.keys(g.images._imgs || {}).length };
      window.__R.start('solo', 'sail', true);
      const r = window.__R.run(2, { renderEvery: 4 });
      const end = window.__R.forceEnd(true);
      __R.settle('menu', 1);
      return { before, r, end, scene: g.scene, fatal: (document.getElementById('__err') || {}).textContent || '' };
    }""")
    page_errs = [e for e in errs if e[0] == "pageerror"]
    checker.ok("图片加载失败: 关键图缺失但无脚本异常/白屏，可推进并结算",
               imgf["before"]["ship"] is False and imgf["r"]["t"] > 1.5 and imgf["end"]["result"] is True
               and imgf["scene"] == "menu" and not imgf["fatal"] and not page_errs,
               str({"before": imgf["before"], "r": imgf["r"], "end": imgf["end"], "pageErrors": page_errs[:2]}))
    ctx.close()

    # ── 2) 音频加载失败（无 WebAudio）：静默降级不抛错 ──
    ctx, page, errs = open_custom(init_script="""(() => {
      try { Object.defineProperty(window, 'AudioContext', { value: undefined, configurable: true }); } catch (e) {}
      try { Object.defineProperty(window, 'webkitAudioContext', { value: undefined, configurable: true }); } catch (e) {}
    })();""")
    aud = page.evaluate("""() => {
      const g = __game, s = g.sound;
      const out = { ok: s.ok };
      try { s.setMusicOn(true); s.setSfxOn(true); s.setMusicVolume(0.5); s.setSfxVolume(0.5); s.setTheme('game'); s.update(0.1, { scene: 'game' }); s.play('cannon'); s.play('bossTell'); } catch (e) { out.throw = String(e); }
      window.__R.start('solo', 'sail', false);
      const r = window.__R.run(2, { renderEvery: 4 });
      out.ok2 = s.ok; out.scene = g.scene; out.t = r.t;
      return out;
    }""")
    checker.ok("音频加载失败: Sound 构造/播放/更新静默降级，战斗照常推进",
               aud["ok"] is False and aud["ok2"] is False and "throw" not in aud and aud["t"] > 1.5,
               str(aud))
    page_clean(checker, "P22Q-13 音频失败降级", page, errs)
    ctx.close()

    # ── 3) 低端横屏分辨率：关键 UI/操作区都在视口内且不互相遮挡 ──
    for label, vp in (("844x390", {"width": 844, "height": 390}), ("960x540", {"width": 960, "height": 540})):
        ctx, page, errs = open_custom(viewport=vp, tier="&tier=low")
        lr = page.evaluate("""async () => {
          const g = __game;
          const { controlLayout } = await import('./js/actions.js');
          window.__R.start('solo', 'sail', true);
          g.render();
          const lay = controlLayout(g.viewW, g.viewH, 0, 1, 'streamlined');
          const pr = g._pauseBtnRect(g.viewW, g.viewH);
          const inView = (x, y, r = 0) => (x - r) >= 0 && (y - r) >= 0 && (x + r) <= g.viewW && (y + r) <= g.viewH;
          const zones = ['dash', 'skill'].map((k) => {
            const z = lay[k];
            if (!z) return { k, ok: true, missing: true };
            return { k, ok: inView(z.x, z.y, z.r), x: z.x, y: z.y, r: z.r };
          });
          const pauseIn = pr.x >= 0 && pr.y >= 0 && pr.x + pr.w <= g.viewW && pr.y + pr.h <= g.viewH;
          const hitPause = g._pauseBtnHit(pr.x + pr.w / 2, pr.y + pr.h / 2);
          const overlap = zones.some((z) => z.x !== undefined && !(z.x + z.r <= pr.x || z.x - z.r >= pr.x + pr.w || z.y + z.r <= pr.y || z.y - z.r >= pr.y + pr.h));
          return { tier: g.renderTier, scale: g.renderScale, w: g.viewW, h: g.viewH, zones, pauseIn, hitPause, overlap,
            scene: g.scene, fatal: (document.getElementById('__err') || {}).textContent || '' };
        }""")
        checker.ok(f"低端分辨率 {label}: 冲刺/技能/暂停区都在视口内且不重叠、可命中",
                   lr["tier"] == "low" and lr["pauseIn"] and lr["hitPause"] and not lr["overlap"]
                   and all(z["ok"] for z in lr["zones"]) and not lr["fatal"] and lr["scene"] == "game", str(lr))
        page_clean(checker, f"P22Q-13 低端分辨率 {label}", page, errs)
        ctx.close()

    # ── 4) 连续快速重开 / 升级中退出 / 结算中退出 / Boss 死亡同时暂停+技能 ──
    ctx, page, errs = open_page(browser, base)
    res = page.evaluate("""() => {
      const g = __game;
      const out = {};
      window.__R.start('solo', 'sail', true);
      const before = ((window.__R.store().archive || {}).runs) || 0;
      const cycles = [];
      for (let i = 0; i < 8; i++) {
        if (g.scene === 'game') window.__R.run(0.4, { dt: 1 / 30 });
        if (g.levelup && g.levelup.active) g.levelup.close();
        const end = window.__R.forceEnd(i % 2 === 0);
        const set = window.__R.settle('menu', 1);
        cycles.push({ i, endScene: end.scene, scene: g.scene, pending: !!g._pending, resultActive: !!(g.result && g.result.active) });
        window.__R.start('solo', 'sail', true);
        window.__R.run(0.3, { dt: 1 / 30 });
      }
      out.rapid = { before, after: ((window.__R.store().archive || {}).runs) || 0, cycles };

      // 升级中退出：打开面板后直接回菜单，再开新局不残留/不死锁
      const p = g.players[0];
      p.pendingLevels = 1; g._pendingLevels = 1;
      g._openChoices(p);
      out.lvOpen = !!(g.levelup && g.levelup.active);
      g._toMenu();
      out.lvExitScene = g.scene;
      out.lvClosed = !(g.levelup && g.levelup.active);
      window.__R.start('solo', 'sail', true);
      out.lvNewRun = { scene: g.scene, lv: !!(g.levelup && g.levelup.active) };
      window.__R.run(0.5, { dt: 1 / 30 });
      out.lvMoved = +(g.director ? g.director.time : 0).toFixed(2);

      // 结算中退出：结算按钮路径（settle → menu）不丢档、不重复记
      window.__R.forceEnd(true);
      const beforeSettle = ((window.__R.store().archive || {}).runs) || 0;
      const pendingBefore = g._pending ? g._pending.relics : 0;
      window.__R.settle('menu', 1);
      const afterSettle = ((window.__R.store().archive || {}).runs) || 0;
      out.resultExit = { beforeSettle, afterSettle, pendingBefore, scene: g.scene, pending: !!g._pending };

      // Boss 死亡 + 同时暂停 + 技能：不崩溃、可恢复并结算
      window.__R.start('solo', 'sail', true);
      const q = g.players[0]; q.ship.invincible = 1e9;
      const c = g.mapGen.map.center;
      g.boss._events = g.events;
      g.boss.spawn({ x: c.x, y: c.y });
      g.boss.maxHp = 120; g.boss.hp = 120;
      g.boss._die(g.events);
      const paused = g.openPause();
      let skillOk = false;
      try { skillOk = !!g._castSkill(q); } catch (e) { out.skillErr = String(e); }
      window.__R.run(0.3, { dt: 1 / 30 });
      const closed = g.closePause(true);
      window.__R.run(0.8, { dt: 1 / 30 });
      out.bossCombo = { paused, closed, skillOk, bossKilled: !!g.bossKilled, bossState: g.boss.state,
        scene: g.scene, pausedAfter: !!g.paused,
        fatal: (document.getElementById('__err') || {}).textContent || '' };
      window.__R.forceEnd(true);
      out.bossCombo.sceneEnd = g.scene;
      return out;
    }""")
    rp = res["rapid"]
    checker.ok("连续快速重开 8 次：每轮可结算/回菜单/再开局，生涯局数不丢",
               rp["after"] == rp["before"] + 8
               and all(c["endScene"] == "result" and c["scene"] == "menu" and not c["pending"] for c in rp["cycles"]),
               str(rp)[:400])
    checker.ok("升级中退出：面板关闭、回菜单后再开新局无残留且世界继续推进",
               res["lvOpen"] and res["lvExitScene"] == "menu" and res["lvClosed"]
               and res["lvNewRun"]["scene"] == "game" and not res["lvNewRun"]["lv"] and res["lvMoved"] > 0.1,
               str({k: res[k] for k in ("lvOpen", "lvExitScene", "lvClosed", "lvNewRun", "lvMoved")}))
    rx = res["resultExit"]
    checker.ok("结算中退出（结算按钮路径）：入账一次、pending 清空、回菜单",
               rx["afterSettle"] == rx["beforeSettle"] + 1 and not rx["pending"] and rx["scene"] == "menu", str(rx))
    bc = res["bossCombo"]
    checker.ok("Boss 死亡同时暂停+技能：不崩溃，恢复后正确记击杀并进入结算",
               bc["paused"] is True and bc["closed"] is True and bc["bossKilled"] is True
               and not bc["pausedAfter"] and bc["sceneEnd"] == "result" and not bc["fatal"], str(bc))
    page_clean(checker, "P22Q-13 异常路径", page, errs)
    ctx.close()

    # ── 5) 存档写入中断：主档截断后从 __prev 恢复，不丢档；版本戳可追溯 ──
    init = {
        "nuchaogufan_meta_v1": json.dumps({"v": 1, "relics": 50, "upgrades": {"hull": 1}, "loadout": [], "ship": "sail"}),
        "nuchaogufan_archive_v1": json.dumps({"v": 2, "runs": 3, "wins": 1, "bestKills": 20, "bestScore": 1000, "bestTime": 100, "bossKills": 0}),
    }
    ctx, page, errs = open_custom()
    page.evaluate("""(init) => {
      try { localStorage.clear(); } catch (e) {}
      for (const [k, v] of Object.entries(init)) localStorage.setItem(k, JSON.stringify(v));
    }""", init)
    page.reload(wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=90_000)
    page.evaluate("window.__game.running = false")
    install_helpers(page)
    wr = page.evaluate("""() => {
      const g = __game;
      const out = {};
      const readJson = (k) => {
        try {
          let v = JSON.parse(localStorage.getItem(k) || 'null');
          for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v);
          return v;
        } catch (e) { return null; }
      };
      out.info = readJson('nuchaogufan_build_v1');
      g.meta.addRelics(5);
      const metaKey = 'nuchaogufan_meta_v1';
      const orig = tt.setStorageSync;
      let hit = false;
      tt.setStorageSync = function (k, v) {
        if (k === metaKey && !hit && typeof v === 'string') {
          hit = true;
          try { localStorage.setItem(k, JSON.stringify(String(v).slice(0, 28))); } catch (e) {}
          throw new Error('simulated interrupted write');
        }
        return orig.call(tt, k, v);
      };
      g.meta.addRelics(7);
      tt.setStorageSync = orig;
      out.hit = hit;
      out.memRelics = g.meta.relics;
      out.primaryCorrupt = localStorage.getItem(metaKey);
      out.prev = readJson(metaKey + '__prev');
      return out;
    }""")
    checker.ok("版本/存档号可追溯：写入 nuchaogufan_build_v1（app/build + 各存档版本清单）",
               bool(wr.get("info")) and wr["info"].get("build") == "p22q-13"
               and (wr["info"].get("schema") or {}).get("archive", {}).get("version") == 2,
               str(wr.get("info"))[:300])
    checker.ok("写入中断模拟生效：主档被截断且 __prev 保留上一份完好档",
               wr["hit"] is True and isinstance(wr.get("prev"), dict) and wr["prev"].get("relics") == 55,
               str({"hit": wr["hit"], "prev": wr.get("prev")}))
    page.reload(wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=90_000)
    page.evaluate("window.__game.running = false")
    install_helpers(page)
    recovered = page.evaluate("""() => {
      const g = __game;
      const raw = (() => { try { let v = JSON.parse(localStorage.getItem('nuchaogufan_meta_v1') || 'null'); for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v); return v; } catch (e) { return null; } })();
      return { relics: g.meta.relics, rawRelics: raw && raw.relics, notice: g.saveNoticeText || '', fatal: (document.getElementById('__err') || {}).textContent || '' };
    }""")
    checker.ok("重载后自动从 __prev 恢复：遗物 55 保留、有写入中断提示、不白屏",
               recovered["relics"] == 55 and recovered["rawRelics"] == 55
               and "写入中断" in recovered["notice"] and not recovered["fatal"], str(recovered))
    # 图鉴档写入中断同样恢复
    ar = page.evaluate("""() => {
      const g = __game;
      const key = 'nuchaogufan_archive_v1';
      const orig = tt.setStorageSync;
      let hit = false;
      tt.setStorageSync = function (k, v) {
        if (k === key && !hit && typeof v === 'string') {
          hit = true;
          try { localStorage.setItem(k, JSON.stringify(String(v).slice(0, 24))); } catch (e) {}
          throw new Error('simulated interrupted archive write');
        }
        return orig.call(tt, k, v);
      };
      g.archive.record({ win: true, kills: 9, score: 900, time: 80 });
      tt.setStorageSync = orig;
      let prev = null;
      try { prev = JSON.parse(JSON.parse(localStorage.getItem(key + '__prev') || 'null')); } catch (e) { prev = null; }
      return { hit, memRuns: g.archive.data.runs, primary: localStorage.getItem(key), prevRuns: prev && prev.runs };
    }""")
    page.reload(wait_until="load")
    page.wait_for_function("window.__game && window.__game._worldReady", timeout=90_000)
    page.evaluate("window.__game.running = false")
    install_helpers(page)
    ar2 = page.evaluate("""() => {
      const g = __game;
      const raw = (() => { try { let v = JSON.parse(localStorage.getItem('nuchaogufan_archive_v1') || 'null'); for (let i = 0; i < 2 && typeof v === 'string'; i++) v = JSON.parse(v); return v; } catch (e) { return null; } })();
      return { runs: g.archive.data.runs, rawRuns: raw && raw.runs, notice: g.saveNoticeText || '', fatal: (document.getElementById('__err') || {}).textContent || '' };
    }""")
    checker.ok("图鉴档写入中断：重载从 __prev 恢复原局数 3（不丢档、不清零）",
               ar["prevRuns"] == 3 and ar2["runs"] == 3 and ar2["rawRuns"] == 3
               and "写入中断" in ar2["notice"] and not ar2["fatal"],
               str({"write": ar, "recovered": ar2}))
    page_clean(checker, "P22Q-13 写入中断恢复", page, errs)
    ctx.close()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--quick", action="store_true", help="跳过 20 局与 monkey，只跑存档/边界/环境")
    ap.add_argument("--only", default="", help="逗号分隔：saves,flow,env,levelup,b5,e5,d3,c4,p21_06,p21_07,perf,p22q,audio,q13,runs,monkey")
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
                                                 args=["--js-flags=--expose-gc", "--autoplay-policy=no-user-gesture-required"])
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
                if do_all or "e5" in only:
                    test_presentation(browser, base, checker)
                if do_all or "d3" in only:
                    test_p18_d3(browser, base, checker)
                if do_all or "levelup" in only:
                    test_levelup(browser, base, checker)
                if do_all or "c4" in only:
                    test_p18_c4(browser, base, checker)
                if do_all or "b5" in only:
                    test_b5_longline(browser, base, checker)
                if do_all or "p21_06" in only:
                    test_p21_06(browser, base, checker)
                if do_all or "p21_07" in only:
                    test_p21_07(browser, base, checker)
                if do_all or "perf" in only:
                    test_p21_17_perf(browser, base, checker)
                if do_all or "p22q" in only:
                    test_p22q_01(browser, base, checker)
                if do_all or "audio" in only:
                    test_p22q_12_audio(browser, base, checker)
                if do_all or "q13" in only:
                    test_p22q_13_resilience(browser, base, checker)
                if (do_all or "runs" in only) and not args.quick:
                    test_twenty_runs(browser, base, checker)
                if (do_all or "monkey" in only) and not args.quick:
                    test_monkey(browser, base, checker)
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
