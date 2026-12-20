#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P22-Q10 模式与长线验证：模式一句话/结算下一局/无尽轮换/每日固定/BossRush/双人3局。"""
import functools, http.server, json, pathlib, socket, sys, threading

ROOT = pathlib.Path(sys.argv[1]).resolve()
OUT = sys.argv[2] if len(sys.argv) > 2 else ""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class QS(http.server.ThreadingHTTPServer):
    def handle_error(self, *a): pass

def start_server():
    for _ in range(30):
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
        h = functools.partial(Quiet, directory=str(ROOT))
        srv = QS(("127.0.0.1", port), h)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv, f"http://127.0.0.1:{port}"
    raise RuntimeError("no port")

def launch(pw):
    for p in ("/usr/bin/google-chrome", "/usr/local/bin/chromium", "/usr/local/bin/google-chrome", "/opt/google/chrome/chrome"):
        try: return pw.chromium.launch(executable_path=p, headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        except Exception: pass
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])

def main():
    srv, base = start_server()
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b = launch(pw)
        ctx = b.new_context(viewport={"width": 960, "height": 540})
        page = ctx.new_page(); page.set_default_timeout(180000)
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load")
        page.wait_for_function("window.__game && window.__game._worldReady", timeout=60000)
        res = page.evaluate("""async () => {
          const g = window.__game; g.running = false;
          const CFG = (await import('/js/config.js')).CONFIG;
          const EN = await import('/js/endless.js');
          const TR = await import('/js/trials.js');
          const CD = await import('/js/codexdata.js');
          const CH = await import('/js/challenges.js');
          const out = { modes: [], records: {}, endless: {}, daily: {}, bossrush: {}, coop: [], nextSteps: {}, issues: [] };

          const step = (n, dt=1/30) => {
            for (let i=0;i<n;i++) {
              if (g.finished) break;
              if (g.levelup && g.levelup.active) {
                const choices = g.levelup.choices || [];
                let pick = 0;
                for (let k=0;k<choices.length;k++) { if (choices[k] && g._choiceLegal && g._choiceLegal(g.players[g.levelup.playerId||0], choices[k])) { pick = k; break; } }
                g._pickChoice(pick); continue;
              }
              g.update(dt);
            }
          };
          const start = (mode, ship='sail') => {
            if (g.scene === 'result' && g._pending) { try { g._settleRun(); } catch (e) {} }
            if (g.scene !== 'menu') g._toMenu();
            g.menu.showCodex = false;
            const mi = (g.menu.modes || []).findIndex(m => m.id === mode);
            g.menu.selectedMode = mi >= 0 ? mi : 0;
            const si = (g.menu.ships || []).findIndex(s => s.id === ship);
            g.menu.selectedShip = si >= 0 ? si : 0;
            g.startRun();
            if (g._pendingStart) {
              for (let i=0;i<600 && !g._worldReady;i++) g._pumpBake(50);
              g._pendingStart = false;
              g._startRunNow();
            }
            g._openingCard = true;
            if (g.players && g.players[0] && g.players[0].pendingLevels) { g.players[0].pendingLevels = 0; g._pendingLevels = 0; }
            if (g.levelup && g.levelup.active) g.levelup.close();
          };
          const finishAndRead = () => {
            if (g.scene === 'game' && !g.finished) g._finishRun(false);
            const st = g._resultStats();
            const rec = {
              scene: g.scene, win: !!(st && st.win), time: st ? +(st.time||0).toFixed(1) : 0,
              nextStep: st && st.nextStep ? (st.nextStep.title || st.nextStep.short || '') : '',
              b1: st && st.b1 ? { kind: st.b1.kind, short: st.b1.short, lines: st.b1.lines } : null,
              daily: st && st.daily ? st.daily : null,
              score: st ? st.score : 0,
            };
            try { g._settleRun(); } catch (e) {}
            try { g._toMenu(); } catch (e) {}
            return rec;
          };

          out.modes = (g.menu.modes || []).map(m => ({ id: m.id, name: m.name, desc: m.desc }));
          out.challenges = Object.keys(CH.CHALLENGES).map(k => ({ id: CH.CHALLENGES[k].id, name: CH.CHALLENGES[k].name, rule: CH.CHALLENGES[k].rule }));
          out.endlessMods = EN.ENDLESS_MODS.map(m => ({ id: m.id, name: m.name, rule: m.rule }));

          // ---- 1) 每模式 1 局记录 + 结算下一局试什么 ----
          const modesToRun = ['solo', 'coop', 'boss_rush', 'daily_tide', 'endless', 'challenge:no_supply', 'challenge:bare_hull'];
          for (const mode of modesToRun) {
            try {
              start(mode);
              // 让模式进入可操作/可结算状态
              if (mode === 'boss_rush') {
                if (g._b1) { g._b1.introOpened = true; g._b1.phase = 'spawn'; g._b1.spawnDelay = 0.01; }
              }
              step(mode === 'coop' ? 60 : 45);
              const snap = {
                mode: g.mode && g.mode.id, scene: g.scene, t: +(g.director ? g.director.time : 0).toFixed(2),
                players: g.players.length, level: g.players[0] ? g.players[0].level : 0,
                hp: g.players[0] ? Math.round(g.players[0].ship.hp) : 0,
                bossActive: !!(g.boss && g.boss.active),
              };
              const rec = finishAndRead();
              out.records[mode] = { snap, rec };
              const ns = rec.nextStep || (rec.b1 && rec.b1.lines ? rec.b1.lines.join(' | ') : '');
              out.nextSteps[mode] = ns;
              if (!ns) out.issues.push(`模式 ${mode} 结算页缺少下一局提示`);
            } catch (e) { out.issues.push(`模式 ${mode} 异常: ${String(e)}`); }
          }

          // ---- 2) 无尽：轮换海况，不是无脑堆怪 ----
          try {
            start('endless');
            g.director.time = 179.98;
            step(4);
            const st1 = g._llEndless.stage;
            const mod1 = g.mode.mod && g.mode.mod.name;
            const mods = [];
            for (let s=1;s<=7;s++) mods.push(EN.endlessModAt(s) ? EN.endlessModAt(s).name : null);
            const ph4 = CFG.pressure[CFG.pressure.length-1];
            g._llEndless.stage = 1; g.mode.stage = 1;
            const p1 = g.mode.tunePhase(ph4);
            g._llEndless.stage = 3; g.mode.stage = 3;
            const p3 = g.mode.tunePhase(ph4);
            // boss 轮换
            g._llEndless.stage = 3; g.mode.stage = 3;
            if (g.boss) { g.boss.done = true; g.boss.active = false; g.boss.type = 'reef'; }
            g.mode.beforeUpdate(1/30, g);
            const rotatedBoss = g.boss ? g.boss.type : null;
            const wantBoss = EN.endlessBossAt(3);
            // HUD 阶段文本
            const hx = g.hudExtra(g.players[0]);
            out.endless = {
              stageAfter180: st1, modAtStage1: mod1, mods7: mods,
              spawnStage1: +p1.spawnRate.toFixed(2), spawnStage3: +p3.spawnRate.toFixed(2),
              capStage1: p1.cap, capStage3: p3.cap,
              rotatedBoss, wantBoss, hudPhase: hx.phase || '', hudMod: hx.endlessMod || null,
              nextStep: (finishAndRead().nextStep || ''),
            };
            if (st1 !== 1 || !mod1) out.issues.push('无尽 3:00 未进入第 1 段或未挂海况');
            if (new Set(mods.filter(Boolean)).size < 4) out.issues.push('无尽海况轮换不足');
            if (p1.spawnRate === p3.spawnRate) out.issues.push('无尽段间无变化');
            if (rotatedBoss !== wantBoss) out.issues.push(`无尽 Boss 未轮换 ${rotatedBoss} != ${wantBoss}`);
            if (!String(hx.phase).includes('第') && !String(hx.phase).includes('无尽')) out.issues.push('无尽 HUD 阶段不可读');
          } catch (e) { out.issues.push('无尽异常: ' + String(e)); }

          // ---- 3) 每日潮汐：固定种子/条件可读/奖励明确/本地记录 ----
          try {
            try { globalThis.__TIDE_DAY = '20261220'; } catch (e) {}
            const planA = TR.dailyTidePlan('20261220');
            const planB = TR.dailyTidePlan('20261220');
            const planC = TR.dailyTidePlan('20261221');
            start('daily_tide');
            const seedNow = g.seed;
            const plan = g._b1 && g._b1.plan;
            // 结算一次记录
            g._finishRun(false);
            try { g._settleRun(); } catch (e) {}
            const sum1 = TR.tideTodaySummary('20261220');
            try { g._toMenu(); } catch (e) {}
            out.daily = {
              deterministic: JSON.stringify(planA.contractNames) === JSON.stringify(planB.contractNames) && planA.affix === planB.affix,
              differsByDay: JSON.stringify(planA.contractNames) !== JSON.stringify(planC.contractNames) || planA.affix !== planC.affix,
              seedNow, planSeed: plan ? plan.seed : null,
              contractText: plan ? plan.contractText : '', affixText: plan ? plan.affixText : '',
              rewardText: plan ? plan.rewardText : '',
              summary: { challenged: sum1.challenged, attempts: sum1.attempts, best: sum1.best, first: sum1.first ? { score: sum1.first.score, time: sum1.first.time } : null },
            };
            if (!out.daily.deterministic || !out.daily.differsByDay) out.issues.push('每日潮汐种子/条件不确定');
            if (seedNow !== '20261220') out.issues.push('每日潮汐开局种子未固定为当日');
            if (!plan || !plan.rewardText || !plan.affixText) out.issues.push('每日潮汐条件/奖励不可读');
            if (!sum1.challenged || sum1.attempts < 1) out.issues.push('每日潮汐本地记录未落库');
          } catch (e) { out.issues.push('每日异常: ' + String(e)); }

          // ---- 4) Boss Rush：独立规则/奖励/评级 ----
          try {
            const br = TR.BOSS_RUSH;
            start('boss_rush');
            if (g._b1) { g._b1.introOpened = true; g._b1.phase = 'spawn'; g._b1.spawnDelay = 0.01; }
            step(10);
            const b1 = g._b1 || {};
            const rec = finishAndRead();
            const grade = TR.bossRushGrade({ win: false, cleared: 2, total: 5, time: 80, hpPct: 0.5, evolutions: 1 });
            out.bossrush = {
              order: br.order, orderNames: br.orderNames, openPicks: br.openPicks, nodePicks: br.nodePicks,
              heal: br.heal, perBossRelics: br.perBossRelics, winRelics: br.winRelics,
              noItems: !!g._llNoItems, phase: b1.phase, cleared: b1.cleared, grade,
              reviewNext: rec.b1 && rec.b1.lines ? rec.b1.lines.join(' | ') : '',
              nextStep: rec.nextStep,
            };
            if (br.openPicks !== 1 || br.nodePicks !== 1) out.issues.push('Boss Rush 选牌口径不是单选');
            if (!out.bossrush.noItems) out.issues.push('Boss Rush 未禁用道具');
            if (!out.bossrush.reviewNext && !out.bossrush.nextStep) out.issues.push('Boss Rush 结算无下一局提示');
          } catch (e) { out.issues.push('BossRush 异常: ' + String(e)); }

          // ---- 5) 同屏双人 3 局无死锁 ----
          try {
            for (let r=0;r<3;r++) {
              start('coop');
              step(80);
              const mid = { scene: g.scene, players: g.players.length, active: !g.finished, t: +(g.director?g.director.time:0).toFixed(2) };
              // 触发一次沉船+救援流程
              const p0 = g.players[0], p1 = g.players[1];
              if (p1 && !p1.wreck) { p1.ship.hp = 0; p1.ship.invincible = 0; }
              step(3);
              const wrecked = p1 ? !!p1.wreck : false;
              if (p0 && p1) {
                p0.ship.x = p1.ship.x + 20; p0.ship.y = p1.ship.y;
                g.input.actionHeld[0] = true;
                for (let i=0;i<120 && p1.wreck;i++) { p0.ship.x = p1.ship.x + 20; p0.ship.y = p1.ship.y; p0.ship.hp = p0.ship.maxHp; step(1); }
                g.input.actionHeld[0] = false;
              }
              const revived = p1 ? !p1.wreck : false;
              const rec = finishAndRead();
              out.coop.push({ run: r+1, mid, wrecked, revived, nextStep: rec.nextStep, sceneEnd: rec.scene });
              if (!mid.active && !mid.scene) out.issues.push(`双人第 ${r+1} 局中途死锁`);
              if (!revived) out.issues.push(`双人第 ${r+1} 局救援未复活`);
              if (!rec.nextStep) out.issues.push(`双人第 ${r+1} 局结算无下一局提示`);
            }
          } catch (e) { out.issues.push('双人异常: ' + String(e)); }

          out.errs = window.__errs || [];
          return out;
        }""")
        print(json.dumps(res, ensure_ascii=False, indent=2))
        if OUT:
            pathlib.Path(OUT).parent.mkdir(parents=True, exist_ok=True)
            pathlib.Path(OUT).write_text(json.dumps({"root": str(ROOT), "result": res, "pageErrs": errs}, ensure_ascii=False, indent=2), encoding="utf-8")
        ctx.close(); b.close()
    srv.shutdown()

if __name__ == "__main__":
    main()
