#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P20-04 升级三选 / 卡牌系统探针（真实构建浏览器实跑）
覆盖：三视口三选布局无遮挡 / 双选流程保留 / 卡面信息规范（名称≤6、规则≤2行、进化1行）
/ 选中按下禁用三态 / 翻牌盖章动效与短音效 / 图标位 P20-06 标准与替换位 / 模态层级不遮
Boss 预警与战斗状态 / 960×540 可读性与色弱 / 契约复用同一卡框。
输出：docs/handoff/P20-04/evidence/p20-04-probe.json
"""
from __future__ import annotations
import json, pathlib, socket, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[4]
OUT = ROOT / "docs" / "handoff" / "P20-04" / "evidence"
OUT.mkdir(parents=True, exist_ok=True)
VIEWS = [(1280, 720), (960, 540), (390, 844)]


def start_server():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    p = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
                         cwd=str(ROOT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}/preview.html"
    for _ in range(200):
        if p.poll() is not None:
            raise RuntimeError("server exit")
        try:
            with urllib.request.urlopen(url, timeout=0.5) as r:
                if r.status == 200:
                    return p, url
        except Exception:
            time.sleep(0.05)
    p.terminate(); raise RuntimeError("server timeout")


def launch(pw):
    for cand in ("/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"):
        if pathlib.Path(cand).exists():
            return pw.chromium.launch(executable_path=cand, headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
    return pw.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])


SETUP = """() => {
  const g = __game; g.running = false;
  g.menu._closeModals && g.menu._closeModals();
  g.menu.selectedMode = g.menu.modes.findIndex(m => m.id === 'solo'); g.startRun();
  if (g._pendingStart) { for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50); g._pendingStart = false; g._startRunNow(); }
  const q = g.players[0]; g.fade = 0; g.slowmo = 0; g.hitstop = 0;
  if (g.levelup && g.levelup.active) g.levelup._hardClose();
  if (g.contracts && g.contracts.activeOffer) g.contracts.disposeRun();
  if (g.hud) { g.hud.intro = null; g.hud.evo = null; g.hud.bossIntro = null; }
  for (const k of Object.keys(q.weapons)) q.weapons[k] = 0;
  Object.assign(q.weapons, { broadside: 2, sail: 1, lightning: 1, compass: 1, lantern: 2, net: 1, tide: 1 });
  if (q.cannon && q.cannon.setLevel) q.cannon.setLevel(2);
  q.pendingLevels = 2; g._pendingLevels = 2; g.director.time = 50;
  q._naturalChoicePicks = 2;
  window.__snd = [];
  if (!g.sound.__p20Spy) {
    const orig = g.sound.play.bind(g.sound);
    g.sound.play = (n, o) => { (window.__snd = window.__snd || []).push(n); return orig(n, o); };
    g.sound.__p20Spy = true;
  }
  return { w: g.viewW, h: g.viewH };
}"""


def overlap(a, b):
    return not (a["x"] + a["w"] <= b["x"] or b["x"] + b["w"] <= a["x"]
                or a["y"] + a["h"] <= b["y"] or b["y"] + b["h"] <= a["y"])


def inside(a, w, h):
    return a["x"] >= -1 and a["y"] >= -1 and a["x"] + a["w"] <= w + 1 and a["y"] + a["h"] <= h + 1


def main():
    proc, url = start_server()
    out = {"views": [], "failures": []}
    failures = out["failures"]
    try:
        with sync_playwright() as pw:
            browser = launch(pw)
            for (w, h) in VIEWS:
                tag = f"{w}x{h}"
                ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
                page = ctx.new_page(); page.set_default_timeout(60000)
                errs = []
                page.on("console", lambda m: errs.append(m.text) if m.type == "error" and "WebSocket" not in m.text else None)
                page.on("pageerror", lambda e: errs.append(str(e)))
                page.goto(f"{url}?seed=scan0&tlm=off", wait_until="load")
                page.wait_for_function("window.__game && window.__game._worldReady", timeout=90000)
                page.evaluate(SETUP)
                rec = {"view": tag, "checks": []}

                def ck(name, cond, detail=""):
                    rec["checks"].append({"name": name, "pass": bool(cond), "detail": str(detail)[:600]})
                    if not cond:
                        failures.append(f"[{tag}] {name}: {str(detail)[:300]}")

                # ── 1. 打开三选：翻牌入场 → 稳定 ──
                flip = page.evaluate("""() => {
                  const g = __game, q = g.players[0], lv = g.levelup;
                  window.__snd = [];
                  g._openChoices(q, { source: 'natural' });
                  lv.gate = 0; lv.time = 0; g.render();
                  const t0 = lv.lastCardLayouts.map(x => ({ face: x.face, appear: lv._appear(0) }));
                  lv.time = 2; g.render();
                  const t2 = lv.lastCardLayouts.map(x => ({ face: x.face, state: x.state }));
                  const snd = (window.__snd || []).slice();
                  return { active: lv.active, req: lv.picksRequired, cardN: lv.cards.length,
                    t0, t2, snd, spec: lv.cardSpec };
                }""")
                ck("三选面板打开且保留双选", flip["active"] and flip["req"] == 2 and flip["cardN"] == 3, flip)
                ck("翻牌入场：起手背面 → 稳定正面", all(x["face"] == "back" for x in flip["t0"]) and all(x["face"] == "front" for x in flip["t2"]), flip["t0"])
                ck("翻牌短音效 cardFlip", "cardFlip" in flip["snd"], flip["snd"])
                ck("实际三张卡卡面规范 0 违规", flip["spec"]["checked"] == 3 and len(flip["spec"]["violations"]) == 0, flip["spec"])

                # ── 2. 布局/无遮挡/页眉一行/信息规范 ──
                lay = page.evaluate("""() => {
                  const g = __game, lv = g.levelup, hd = lv._header, hl = lv.headerLayout;
                  return {
                    cards: lv.cards.map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h })),
                    header: { x: hd.x, y: hd.y, w: hd.w, h: hd.h },
                    headerLayout: hl,
                    reroll: { ...lv._rerollBtn },
                    layouts: lv.lastCardLayouts.map(x => ({
                      name: x.name, state: x.state, kind: x.kind, rarity: x.rarity,
                      lines: x.lines, ruleText: x.ruleText, evoText: x.evoText,
                      iconRect: x.iconRect, nameRect: x.nameRect, ruleRect: x.ruleRect,
                      evoRect: x.evoRect, footerRect: x.footerRect, cardRect: x.cardRect,
                      nameSize: x.nameSize, ruleSize: x.ruleSize, evoSize: x.evoSize,
                      violations: x.violations,
                    })),
                    mode: lv._mode,
                  };
                }""")
                cards = lay["cards"]
                disjoint = all(not overlap(cards[i], cards[j]) for i in range(len(cards)) for j in range(i + 1, len(cards)))
                ck("三张卡互不遮挡且全在屏内", disjoint and all(inside(c, w, h) for c in cards), cards)
                ck("卡不遮页眉 / 重抽钮在屏内", all(not overlap(c, lay["header"]) for c in cards)
                   and all(not overlap(c, lay["reroll"]) for c in cards) and inside(lay["reroll"], w, h),
                   {"header": lay["header"], "reroll": lay["reroll"]})
                hl = lay["headerLayout"]
                same_row = abs(hl["progress"]["y"] - hl["build"]["y"]) <= 1 and abs(hl["slots"]["y"] - hl["build"]["y"]) <= 1
                no_ov = (not overlap(hl["progress"], hl["build"])) and (not overlap(hl["build"], hl["slots"]))
                ck("页眉一行：双选进度 + 当前构筑 + 槽位", same_row and no_ov and inside(hl["row"], w, h), hl)
                bad = []
                for x in lay["layouts"]:
                    if len(list(x["name"])) > 6: bad.append(("name", x["name"]))
                    if len(x["lines"]) > 2: bad.append(("ruleLines", x["lines"]))
                    if not x["evoRect"] or (x["evoText"] and x["evoRect"]["h"] > 26): bad.append(("evoH", x["evoText"]))
                    if not x["evoText"]: bad.append(("evoEmpty", x["name"]))
                    if not any(k in x["evoText"] for k in ("→", "进化", "补给", "就绪", "推进")): bad.append(("evoFind", x["evoText"]))
                    if x["nameSize"] != 20 or x["ruleSize"] != 12 or x["evoSize"] != 11: bad.append(("hierarchy", x))
                    row_mode = lay["mode"] == "stacked"
                    icon_above = (x["iconRect"]["x"] + 4 < x["nameRect"]["x"]) if row_mode else (x["iconRect"]["y"] < x["nameRect"]["y"])
                    if not (icon_above and x["nameRect"]["y"] < x["ruleRect"]["y"] < x["evoRect"]["y"] < x["footerRect"]["y"]): bad.append(("order", x["name"]))
                    if x["violations"]: bad.append(("violations", x["violations"]))
                ck("信息规范：名称≤6 / 规则≤2行 / 进化1行 / 层级固定", not bad, bad)
                ck("名/图标/规则层级与字号固定", all(x["nameSize"] == 20 and x["iconRect"]["w"] >= 56 for x in lay["layouts"]), [x["nameSize"] for x in lay["layouts"]])
                if tag == "960x540":
                    ck("960×540 三卡可读：名称 20 / 图标≥80 / 进化 1 行可定位",
                       all(x["iconRect"]["w"] >= 80 and x["nameSize"] == 20 and x["evoRect"]["h"] <= 24 for x in lay["layouts"]),
                       [(x["iconRect"]["w"], x["nameSize"], x["evoRect"]["h"]) for x in lay["layouts"]])

                # ── 3. 硬规范：超限只记违规不缩字号 ──
                spec = page.evaluate("""async () => {
                  const mod = await import('/js/design/card.js');
                  const c = document.createElement('canvas'); c.width = 600; c.height = 400;
                  const ctx = c.getContext('2d');
                  const bad = { id: 'x', kind: 'weapon', rarity: 'rare', name: '超长名称测试卡', rule: '这是一条明显超过两行限制的长规则文案'.repeat(6), evo: '进化→一个非常非常长的形态名字一二三', evoTone: '', footer: 'Lv1 → Lv2' };
                  const res = mod.checkCardSpec(ctx, bad, { metrics: { nameW: 200, ruleW: 200, evoW: 180 }, ruleW: 200, evoW: 180 });
                  return { spec: mod.CARD_SPEC, ok: res.ok, fields: res.violations.map(v => v.field), rarities: mod.CARD_RARITY };
                }""")
                ck("超限文案触发违规而非缩字号", (not spec["ok"]) and {"name", "rule", "evo"} <= set(spec["fields"]), spec)
                ck("字号/行数常量冻结", spec["spec"]["nameSize"] == 20 and spec["spec"]["ruleSize"] == 12
                   and spec["spec"]["evoSize"] == 11 and spec["spec"]["nameMax"] == 6
                   and spec["spec"]["ruleMaxLines"] == 2 and spec["spec"]["evoMaxLines"] == 1, spec["spec"])
                rar_pips = sorted(v["pips"] for v in spec["rarities"].values())
                rar_labels = sorted(v["label"] for v in spec["rarities"].values())
                ck("稀有度边饰：形状点数+文字双线索（色弱可辨）", rar_pips == [1, 2, 3, 4] and len(set(rar_labels)) == 4, spec["rarities"])

                # ── 4. 按下/选中/禁用三态 + 盖章 + 短音效 + 双选流程 ──
                states = page.evaluate("""async () => {
                  const g = __game, lv = g.levelup;
                  window.__snd = [];
                  const c0 = lv.cards[0];
                  const idx = lv.onTap(c0.x + c0.w / 2, c0.y + c0.h / 2);
                  lv._press.t = 0.1; g.render();
                  const pressed = lv.lastCardLayouts.map(x => x.state);
                  const ok1 = g._pickChoice(idx);
                  const stampAfterPick = lv._stamps.has(idx);
                  lv._press.idx = -1; lv._press.t = 0;
                  lv._stamps.set(idx, 0.45); g.render();
                  const s1 = lv.lastCardLayouts.map(x => ({ state: x.state, disabled: x.disabled }));
                  const mid = { active: lv.active, left: lv.picksLeft, req: lv.picksRequired, picked: lv.pickedSet.size };
                  const dupRet = lv.onTap(c0.x + c0.w / 2, c0.y + c0.h / 2);
                  const dup = { ret: dupRet, deny: lv._deny.t > 0, notice: lv.notice, left: lv.picksLeft };
                  lv._stamps.set(idx, 1); g.render();
                  // 用 CardFrame 直接验证禁用态渲染
                  const { CardFrame } = await import('/js/design/card.js');
                  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 400;
                  const cx = cv.getContext('2d');
                  const dis = CardFrame(cx, { x: 10, y: 10, w: 280, h: 330 }, {
                    id: 'broadside', kind: 'weapon', rarity: 'common', name: '舷侧火炮',
                    rule: '每舷齐射', evo: '→连环炮阵 2/3·1/1', evoTone: '', footer: 'Lv2 → Lv3'
                  }, { state: 'disabled' });
                  // 第二张：完成双选
                  let second = -1;
                  for (let i = 0; i < lv.choices.length; i++) if (lv.canSelect(i)) { second = i; break; }
                  const ok2 = second >= 0 ? g._pickChoice(second) : false;
                  const end = { active: lv.active, left: lv.picksLeft, pending: g.players[0].pendingLevels };
                  return { idx, pressed, ok1, stampAfterPick, s1, mid, dup, ok2, end, disState: dis.state,
                    snd: (window.__snd || []).slice() };
                }""")
                ck("按下态：点卡即进入 pressed", states["idx"] == 0 and states["pressed"][0] == "pressed", states["pressed"])
                ck("选中态：盖章 + 禁用不可重复选",
                   states["ok1"] and states["stampAfterPick"] and states["s1"][0]["state"] == "selected"
                   and states["s1"][0]["disabled"] and states["s1"][1]["state"] == "default",
                   {"s1": states["s1"], "stamp": states["stampAfterPick"]})
                ck("禁用态：CardFrame 可渲染 disabled", states["disState"] == "disabled", states["disState"])
                ck("已选重复点击被拒 + 提示 + cardDeny", states["dup"]["ret"] == -1 and states["dup"]["deny"] and "已选过" in (states["dup"]["notice"] or ""), states["dup"])
                ck("盖章短音效 cardStamp / 否定短音效 cardDeny",
                   "cardStamp" in states["snd"] and "cardDeny" in states["snd"], states["snd"])
                ck("双选流程保留：同一面板选满 2 张才关",
                   states["mid"]["active"] and states["mid"]["left"] == 1 and states["mid"]["req"] == 2
                   and states["ok2"] and (not states["end"]["active"]) and states["end"]["left"] == 0,
                   {"mid": states["mid"], "end": states["end"]})

                # ── 5. 图标位：P20-06 标准 + P20-01 六图标 + 替换位 ──
                icons = page.evaluate("""async () => {
                  const g = __game;
                  const ic = await import('/js/design/icons.js');
                  const before = ic.iconSlotInfo();
                  const badPack = ic.installIconPack({ version: 'bad', viewBox: 24, stroke: 1.2, icons: { t: [['s', 'M0 0 H10']] } });
                  const good = ic.installIconPack({ version: 'P20-06-test', viewBox: 32, stroke: 1.6, icons: { p20test: [['s', 'M6 26 V10 M6 26 H26']] } });
                  const after = ic.iconSlotInfo();
                  const canDraw = ic.hasSvgIcon('p20test');
                  ic.clearIconPack();
                  const restored = ic.iconSlotInfo();
                  const cvs = document.createElement('canvas'); cvs.width = 80; cvs.height = 80;
                  const c2 = cvs.getContext('2d');
                  const r1 = ic.drawCardIcon(c2, 'broadside', 40, 40, 48, '#1b2a2b');
                  const r2 = ic.drawCardIcon(c2, 'contract_x', 40, 40, 48, '#1b2a2b', { monogram: '契' });
                  return { before, badPack, good, after, canDraw, restored, r1, r2, std: ic.ICON_ASSET_STANDARD };
                }""")
                ck("图标位按 P20-06 标准（32 viewBox / 1.6 描边 / 无位图圆团）",
                   icons["std"]["viewBox"] == 32 and icons["std"]["stroke"] == 1.6
                   and icons["std"]["bitmap"] is False and icons["std"]["roundBlob"] is False
                   and icons["std"]["emoji"] is False, icons["std"])
                ck("默认接 P20-01 六图标且留替换位",
                   icons["before"]["source"] == "P20-01-six" and set(["broadside", "lightning", "sail", "compass", "evo_broadside", "evo_lightning"]) <= set(icons["before"]["icons"])
                   and icons["badPack"] is False and icons["good"] is True and icons["canDraw"] is True
                   and "P20-06-test" in icons["after"]["source"] and icons["restored"]["source"] == "P20-01-six",
                   {"before": icons["before"], "after": icons["after"], "good": icons["good"], "bad": icons["badPack"]})
                ck("图标槽可绘制 SVG / 单字方章兜底（非圆团/emoji）",
                   icons["r1"]["drawn"] and icons["r1"]["source"] == "p20-01-svg"
                   and icons["r2"]["drawn"] and icons["r2"]["source"] == "monogram",
                   {"r1": icons["r1"], "r2": icons["r2"]})

                # ── 6. 模态层级：HUD 状态条与 Boss 预警不被遮；画面外无残留 ──
                modal = page.evaluate("""() => {
                  const g = __game, q = g.players[0], lv = g.levelup;
                  if (lv.active) lv._hardClose();
                  q.pendingLevels = 2; g._pendingLevels = 2;
                  g.hud.banner = null;
                  g._openChoices(q, { source: 'natural' });
                  lv.gate = 0; lv.time = 2; g.hud.banner = null; g.render();
                  const w = g.viewW, h = g.viewH, dpr = g.dpr || 1;
                  const portrait = w < 520;
                  const sample = (x, y, sw, sh) => {
                    const d = g.ctx.getImageData(Math.round(x * dpr), Math.round(y * dpr), Math.max(1, Math.round(sw * dpr)), Math.max(1, Math.round(sh * dpr))).data;
                    let bright = 0, n = 0;
                    for (let i = 0; i < d.length; i += 4) { n++; if (d[i] + d[i + 1] + d[i + 2] > 260) bright++; }
                    return { n, bright };
                  };
                  const hpReg = sample(14, 6, 150, 26);
                  const bannerY = portrait ? 58 : 40;
                  const beforeBanner = sample(w * 0.34, bannerY, w * 0.32, 22);
                  g.hud.banner = { text: '巨兽来袭 · BOSS 预警', t: 2, dur: 2.6, color: '#fff', priority: 2 };
                  g.render();
                  const afterBanner = sample(w * 0.34, bannerY, w * 0.32, 22);
                  const modalCompact = g.hud.modalCompact;
                  const hideBanner = g.hud.hideBanner;
                  const banner = g.hud.banner;
                  // Boss 预警前摇再压一层：spy renderOver 调用
                  const realBoss = g.boss;
                  let warnCalls = 0;
                  const origOver = realBoss.renderOver.bind(realBoss);
                  const oldState = realBoss.state, oldActive = realBoss.active, oldX = realBoss.x, oldY = realBoss.y;
                  try {
                    realBoss.renderOver = (ctx, cam) => { warnCalls++; try { origOver(ctx, cam); } catch (e) {} };
                    realBoss.active = true; realBoss.state = 'telegraph'; realBoss.timer = 1;
                    realBoss.x = q.ship.x; realBoss.y = q.ship.y;
                    g.render();
                  } finally {
                    realBoss.renderOver = origOver; realBoss.state = oldState; realBoss.active = oldActive; realBoss.x = oldX; realBoss.y = oldY;
                  }
                  g.hud.banner = null; if (lv.active) lv._hardClose();
                  return { modalCompact, hideBanner, hpReg, beforeBanner, afterBanner, warnCalls,
                    bannerText: banner && banner.text };
                }""")
                ck("模态紧凑战斗状态条：HUD 血量/等级/时间保留", modal["modalCompact"] and modal["hpReg"]["bright"] > 20, modal["hpReg"])
                ck("模态不遮 Boss 横幅预警", modal["hideBanner"] is True
                   and modal["afterBanner"]["bright"] > modal["beforeBanner"]["bright"] + 8,
                   {"before": modal["beforeBanner"], "after": modal["afterBanner"]})
                ck("模态不遮 Boss 前摇预警（世界预警压在卡片之上）", modal["warnCalls"] >= 2, modal["warnCalls"])

                # ── 7. 契约复用同一卡框 + 信息规范 ──
                contract = page.evaluate("""() => {
                  const g = __game, q = g.players[0];
                  if (g.levelup.active) g.levelup._hardClose();
                  const c = g.contracts;
                  c.resetRun(); c.openOffer('heavyTide'); c.activeOffer.t = 0.6; g.render();
                  const lay = c.offerLayout, v = c.lastCardSpec && c.lastCardSpec.view;
                  const spec = c.lastCardSpec && c.lastCardSpec.violations || [];
                  const insideBtn = lay.reject.x >= lay.x && lay.accept.x + lay.accept.w <= lay.x + lay.w
                    && lay.accept.y + lay.accept.h <= lay.y + lay.h;
                  const res = { view: v, spec, insideBtn, compact: g.hud.modalCompact, kind: v && v.kind, name: v && v.name };
                  c.disposeRun(); g.hud.modalCompact = false;
                  return res;
                }""")
                ck("契约卡复用统一卡框（kind=contract / 纸面 / 稀有度 / 规则 / 进化提示）",
                   contract["kind"] == "contract" and contract["insideBtn"] and len(contract["name"]) <= 6
                   and len(contract["spec"]) == 0, contract)

                # ── 8. 色弱 & 对比度（960 主验收） ──
                if tag == "960x540":
                    cb = page.evaluate("""() => {
                      const g = __game, q = g.players[0], lv = g.levelup;
                      g.settings.data.colorblind = true;
                      q.pendingLevels = 2; g._pendingLevels = 2;
                      g._openChoices(q, { source: 'natural' });
                      lv.gate = 0; lv.time = 2; g.render();
                      const res = { colorblind: g.settings.colorblind, lvCB: lv.colorblind,
                        spec: lv.cardSpec, states: lv.lastCardLayouts.map(x => x.state),
                        rarities: lv.lastCardLayouts.map(x => x.rarity) };
                      g.settings.data.colorblind = false;
                      if (lv.active) lv._hardClose();
                      return res;
                    }""")
                    contrast = page.evaluate("""async () => {
                      const { COLOR } = await import('/js/design/tokens.js');
                      const lum = (hex) => {
                        const h = hex.replace('#', '');
                        const rgb = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
                          .map(c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
                        return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
                      };
                      const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
                      return {
                        ink: ratio(COLOR.paperInk, COLOR.paper),
                        soft: ratio(COLOR.paperInkSoft, COLOR.paper),
                        ready: ratio(COLOR.cinnabarDim, COLOR.paper),
                        brass: ratio(COLOR.brassDeep, COLOR.paper),
                      };
                    }""")
                    ck("色弱档可渲染且规范 0 违规", cb["colorblind"] and cb["lvCB"] and len(cb["spec"]["violations"]) == 0, cb)
                    ck("960×540 文字对比度 ≥4.5（名称/规则/进化提示）",
                       all(v >= 4.5 for v in contrast.values()), contrast)

                ck("无 console / page 错误", len(errs) == 0, errs[:3])
                out["views"].append(rec)
                ctx.close()
            browser.close()
    finally:
        try:
            proc.terminate()
        except Exception:
            pass
    out["ok"] = len(failures) == 0
    (OUT / "p20-04-probe.json").write_text(json.dumps(out, ensure_ascii=False, indent=2))
    total = sum(len(v["checks"]) for v in out["views"])
    print(f"P20-04 probe: {total - len(failures)}/{total} PASS; failures={len(failures)}")
    for f in failures:
        print("FAIL", f)
    sys.exit(0 if out["ok"] else 1)


if __name__ == "__main__":
    main()
