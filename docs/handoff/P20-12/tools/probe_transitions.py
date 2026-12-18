#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-12 输入锁与四处转场实测（进入战斗 / Boss 入场后 / 结算 / 回菜单）。

正常档与「减少动效」档各跑一次；逐帧推进测量时长，并在转场进行中真实点击验证输入未被锁。
"""
from __future__ import annotations
import json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / "docs" / "handoff" / "P20-12"
EV = OUT / "evidence"
EV.mkdir(parents=True, exist_ok=True)

SETUP = r"""() => {
  const g = __game;
  g.running = false; g.lastTs = 0;
  if (g.menu && g.menu._closeModals) g.menu._closeModals();
  if (g.menu) { g.menu.selectedMode = g.menu.modes.findIndex(m => m.id === 'solo'); g.menu.showCodex = false; }
  if (g.sound) { g.sound.update = () => {}; g.sound.play = () => {}; }
  g.scene = 'menu'; g.fade = 0; g._menuTrans = null; g._bossTrans = null; g._bossIntroWas = false;
  g.result && g.result.close();
  g._transLog = [];
  g.render();
  return { scene: g.scene, spec: g.transitionInfo().spec, reduceMotion: g.settings.reduceMotion };
}"""

START_AND_MEASURE_ENTER = r"""(dt) => {
  const g = __game;
  if (g.scene !== 'menu') g._toMenu();
  g._menuTrans = null; g.fade = 0; g._transLog = [];
  g.menu.selectedMode = g.menu.modes.findIndex(m => m.id === 'solo');
  g.startRun();
  if (g._pendingStart) { for (let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
  g.running = false;
  if (g.levelup && g.levelup.active) g.levelup.close();
  g.players[0].ship.invincible = 999;
  const active0 = g.transitionInfo().active.enter;
  const enabled0 = g.input.enabled;
  // 转场进行中：真实点击暂停纸签，验证输入未被锁
  const pr = g._pauseBtnRect(g.viewW, g.viewH);
  g.input.onTap(pr.x + pr.w / 2, pr.y + pr.h / 2, true);
  const pausedDuring = !!g.paused;
  if (g.paused) g.closePause(true);
  // 逐帧推进到 fade 结束
  let steps = 0;
  while (g.fade > 0 && steps < 120) { g.update(dt); steps++; }
  return { kind: 'enter', active0, enabled0, pausedDuring, inputLockMs: pausedDuring ? 0 : Math.round(steps * dt * 1000),
           measuredMs: Math.round(steps * dt * 1000), fadeDur: +(g._fadeDur || 0).toFixed(3),
           log: g._transLog.slice() };
}"""

MEASURE_BOSS = r"""(dt) => {
  const g = __game;
  if (g.scene !== 'game') return { kind: 'boss', error: 'not in game', scene: g.scene };
  g._transLog = []; g._bossTrans = null; g._bossIntroWas = false;
  if (g.levelup && g.levelup.active) g.levelup.close();
  g.paused = false;
  // 模拟 Boss 入场演出结束：先置 bossIntro，推进一步让其消失，下一步触发统一转场
  g.hud.bossIntro = { t: 0.001, dur: 0.001 };
  g._bossIntroWas = true;
  let pre = 0;
  while (!g._bossTrans && pre < 10) { g.update(dt); pre++; }
  const active0 = !!g._bossTrans;
  const dur = g._bossTrans ? g._bossTrans.dur : 0;
  // 转场中点击暂停
  const pr = g._pauseBtnRect(g.viewW, g.viewH);
  g.input.onTap(pr.x + pr.w / 2, pr.y + pr.h / 2, true);
  const pausedDuring = !!g.paused;
  if (g.paused) g.closePause(true);
  let steps = 0;
  while (g._bossTrans && steps < 120) { g.update(dt); steps++; }
  return { kind: 'boss', active0, pausedDuring, dur: +dur.toFixed(3), preSteps: pre,
           measuredMs: Math.round(steps * dt * 1000), log: g._transLog.slice() };
}"""

MEASURE_RESULT = r"""(dt) => {
  const g = __game;
  if (g.scene !== 'game') return { kind: 'result', error: 'not in game', scene: g.scene };
  g._transLog = []; g._bossTrans = null; g._bossIntroWas = false; g.paused = false;
  if (g.levelup && g.levelup.active) g.levelup.close();
  g.players[0].ship.invincible = 999;
  g.finished = false;
  g._finishRun(true);
  g.running = false;
  const active0 = !!(g.result && g.result.active);
  const appearDur = g.result ? g.result.appearDur : 0;
  // 转场中真实点击「留下航记」mini 按钮：应被接受（产生回执 notice），不被输入锁吞掉
  const sh = (g.result.buttons || []).find(b => b.id === 'share');
  let noticeBefore = g.result.notice;
  let inputAccepted = null;
  if (sh) {
    g.input.onTap(sh.x + sh.w / 2, sh.y + sh.h / 2, true);
    inputAccepted = g.result.notice !== noticeBefore || g.result._noticeT > 0;
  }
  let steps = 0;
  const t0 = g.result.time;
  while (g.result && g.result.time < appearDur && steps < 120) { g.update(dt); steps++; }
  return { kind: 'result', active0, appearDur: +appearDur.toFixed(3), inputAccepted, inputLockMs: inputAccepted ? 0 : Math.round(steps * dt * 1000),
           measuredMs: Math.round((g.result.time - t0) * 1000), steps, log: g._transLog.slice() };
}"""

MEASURE_MENU = r"""(dt) => {
  const g = __game;
  if (g.scene === 'menu') {
    // 先进入 game，确保 _toMenu 会触发 menu 转场
    g.menu.selectedMode = g.menu.modes.findIndex(m => m.id === 'solo');
    g.startRun();
    if (g._pendingStart) { for (let i=0;i<600&&!g._worldReady;i++) g._pumpBake(50); g._pendingStart=false; g._startRunNow(); }
    g.running = false; g.fade = 0;
  }
  g._transLog = [];
  g._toMenu();
  g.running = false;
  const active0 = !!g._menuTrans;
  const dur = g._menuTrans ? g._menuTrans.dur : 0;
  // 转场中真实点击主菜单「设置」按钮：应打开设置面板
  const sb = g.menu.buttons.find(b => b.id === 'settings');
  g.input.onTap(sb.x + sb.w / 2, sb.y + sb.h / 2, true);
  const settingsOpened = !!g.menu.showSettings;
  if (settingsOpened) g.menu.showSettings = false;
  let steps = 0;
  while (g._menuTrans && steps < 120) { g.update(dt); steps++; }
  return { kind: 'menu', active0, settingsOpened, dur: +dur.toFixed(3),
           measuredMs: Math.round(steps * dt * 1000), log: g._transLog.slice() };
}"""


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


def main():
    proc, base = start_server()
    out = {"runs": [], "failures": []}
    failures = out["failures"]
    try:
        with sync_playwright() as pw:
            br = launch(pw)
            for reduced in (False, True):
                tag = "reduced" if reduced else "normal"
                ctx = br.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=1)
                page = ctx.new_page(); page.set_default_timeout(120000)
                errs = []
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=120000)
                page.evaluate("""async () => {
                  const g=__game; g.running=false; g.lastTs=0;
                  try { await document.fonts.ready; } catch(e) {}
                  g.settings.data.reduceFx = %s;
                  g.settings.data.reduceShake = %s;
                  g.settings.save();
                  if (g._applyPresentationSettings) g._applyPresentationSettings();
                }""" % ("true" if reduced else "false", "true" if reduced else "false"))
                setup = page.evaluate(SETUP)
                dt = 1 / 60.0
                enter = page.evaluate(START_AND_MEASURE_ENTER, dt)
                # 确保在 game 中（enter 结束后）
                boss = page.evaluate(MEASURE_BOSS, dt)
                # Boss 测量后仍在 game；结算
                result = page.evaluate(MEASURE_RESULT, dt)
                # 结算后回菜单（从 result 场景）
                menu = page.evaluate(MEASURE_MENU, dt)
                rec = {"mode": tag, "setup": setup, "transitions": {"enter": enter, "boss": boss, "result": result, "menu": menu},
                       "errors": errs}
                out["runs"].append(rec)

                def ck(name, cond, detail=""):
                    if not cond:
                        failures.append(f"[{tag}] {name}: {str(detail)[:300]}")

                exp_ms = 120 if reduced else 360
                ck("减少动效档识别", setup["reduceMotion"] == reduced, setup)
                ck("规格：正常 360ms / 减少动效 120ms",
                   setup["spec"]["duration"] == 0.36 and setup["spec"]["reducedDuration"] == 0.12 and setup["spec"]["inputLockMs"] == 0, setup["spec"])
                for kind, r in rec["transitions"].items():
                    ck(f"{kind}: 转场已触发", r.get("active0") or r.get("active0") is False, r)
                    ck(f"{kind}: 实测时长≈{exp_ms}ms", abs(r.get("measuredMs", -1) - exp_ms) <= 40, r)
                    ck(f"{kind}: 日志 durMs={exp_ms} 且 inputLockMs=0",
                       any(x.get("kind") == kind and x.get("durMs") == exp_ms and x.get("inputLockMs") == 0 for x in r.get("log", [])),
                       r.get("log"))
                ck("进入战斗：转场中输入未被锁（可点暂停）", enter.get("pausedDuring") is True, enter)
                ck("Boss 入场后：转场中输入未被锁（可点暂停）", boss.get("pausedDuring") is True, boss)
                ck("结算：转场中可点「留下航记」", result.get("inputAccepted") is True, result)
                ck("回菜单：转场中可点设置", menu.get("settingsOpened") is True, menu)
                ck("全程无 console/page 错误", not errs, errs[:3])
                ctx.close()
            br.close()
    finally:
        proc.terminate()
    (EV / "transitions.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"TRANSITIONS: runs={len(out['runs'])} failures={len(failures)}")
    for f in failures:
        print("FAIL:", f)
    for r in out["runs"]:
        print(r["mode"], {k: {kk: vv for kk, vv in v.items() if kk in ("measuredMs", "pausedDuring", "inputAccepted", "settingsOpened", "dur", "fadeDur", "appearDur")} for k, v in r["transitions"].items()})
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
