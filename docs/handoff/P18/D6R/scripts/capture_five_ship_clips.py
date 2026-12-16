#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""P18-D6R 五船规则局内特写录制（DRAFT，仅素材与脚本，不改游戏代码）。

录制参数（固定值，复跑一致）：
  - 素材源：P18-A5 分支 `deliver/P18-A5 @ 616dcf6f1fcf9c882a35e79bb8020cfe25d2a568`
    （由 --repo 指向该提交的只读 worktree；本脚本不写目标 worktree）
  - 地图种子：`scan0`（固定）；预览参数仅 `?seed=scan0&tlm=off`，不加载任何调试叠层
  - 视口 / 画布：540×960 CSS + deviceScaleFactor=2 → 原生 1080×1920 画布（直接取 canvas 像素）
  - 帧推进：固定 dt=1/30s，30fps CFR；每船 7.0s = 210 帧（符合 6–8s）
  - 输入：固定脚本走位（逐船策略见 BOT_JS），升级自动选卡（不暂停、不出现升级面板）
  - 随机：页面加载前用固定种子 PRNG 覆盖 Math.random（仅表现层抖动可复现；玩法随机流仍用游戏自身种子）
  - 录制：Canvas `toBlob('image/jpeg', 0.97)` 逐帧 POST 到本地收集器；另在首次规则触发帧存 PNG 海报
  - 编码：H.264 High / yuv420p / 30fps CFR / 目标 10 Mbps（max 12M, buf 20M）2-pass；
          音频为 48kHz 立体声静音 AAC 192k 占位（无头环境无法录 WebAudio，DRAFT 说明见 manifest）
  - 隐藏：仅注入 CSS 隐藏 preview.html 的 `#hud` 开发水印；不截浏览器窗口/地址栏，直接取 canvas
  - 无头软件 GL 加速说明：主画布/UI/船/鱼/礁石等仍为原生 1080×1920；仅程序化海面 GL 离屏层在录制视频时
    以 540×960 渲染后 2× 合成（D6 08 规格允许低端机世界层降档同思路；游戏低档 renderScale=0.62）。
    海报帧临时切回 1080×1920 GL 渲染，保证单帧清晰度。DRAFT 最终版应真机/硬件 GL 重录。

规则触发验证（录制窗口内计数必须 > 0，否则脚本失败）：
  - 帆船 sail：`ship.ruleStats.sailFollow`（顺浪追射）
  - 撞角船 ram：`ship.ruleStats.ramFront`（船首撞角扇区）
  - 灯船 lantern：`ship.ruleStats.wardRepel`（灯域弹开灼烧）
  - 破冰号 ship_icebreaker：`player.shipRuleState.stats.dashHits`（冲刺撞鱼）
  - 渔火号 ship_fisher：`player.shipRuleState.stats.emberHits`（渔火尾迹点燃）

用法：
  git worktree add --detach /tmp/wt_a5 616dcf6f1fcf9c882a35e79bb8020cfe25d2a568
  python3 docs/handoff/P18/D6R/scripts/capture_five_ship_clips.py --repo /tmp/wt_a5
  # 可选：--only sail / --out <dir> / --keep-frames
"""
from __future__ import annotations

import argparse
import base64
import functools
import hashlib
import http.server
import json
import os
import pathlib
import re
import shutil
import socketserver
import struct
import subprocess
import threading
import time
import urllib.parse
from datetime import datetime, timezone, timedelta

from PIL import Image  # type: ignore
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[5]
TZ = timezone(timedelta(hours=8))
SRC_COMMIT = "616dcf6f1fcf9c882a35e79bb8020cfe25d2a568"
DATE_TAG = "20261217"

SHIPS = [
    # id, 输出内容名, 目标规则计数, 字幕组
    ("sail", "sail-follow", "sailFollow", [
        (0.0, 2.0, "帆船 · 顺浪连射"),
        (2.0, 4.5, "压住浪脊再开火"),
        (4.5, 7.0, "顺浪多追一轮炮"),
    ]),
    ("ram", "ram-bow", "ramFront", [
        (0.0, 2.0, "撞角船 · 船首顶鱼"),
        (2.0, 4.5, "船头对准才撞得动"),
        (4.5, 7.0, "侧后受撞更疼"),
    ]),
    ("lantern", "lantern-ward", "wardRepel", [
        (0.0, 2.0, "灯船 · 灯域庇护"),
        (2.0, 4.5, "饵鱼贴船被弹开"),
        (4.5, 7.0, "危险鱼不买账"),
    ]),
    ("ship_icebreaker", "icebreaker-dash", "dashHits", [
        (0.0, 2.0, "破冰号 · 冲刺犁海"),
        (2.0, 4.5, "冲刺沿途撞开鱼群"),
        (4.5, 7.0, "撞上就冻缓"),
    ]),
    ("ship_fisher", "fisher-trail", "emberHits", [
        (0.0, 2.0, "渔火号 · 尾迹点燃"),
        (2.0, 4.5, "一路拖火等追兵"),
        (4.5, 7.0, "停船就没有尾迹"),
    ]),
]

BOT_JS = r"""
window.__SHIP = {
  start(ship) {
    const g = window.__game;
    if (g.scene !== 'menu') g._toMenu();
    const si = g.menu.ships.findIndex((s) => s.id === ship);
    g.menu.selectedShip = si >= 0 ? si : 0;
    const mi = g.menu.modes.findIndex((m) => m.id === 'solo');
    g.menu.selectedMode = mi >= 0 ? mi : -1;
    g.startRun();
    if (g._pendingStart) {
      for (let i = 0; i < 600 && !g._worldReady; i++) g._pumpBake(50);
      g._pendingStart = false;
      g._startRunNow();
    }
    g.menu.showShipViewer = false;
    g.sound.update = () => {};
    g.sound.play = () => {};
    return { shipId: g.players[0].ship.shipId, rule: g.players[0].ship.shipRule, seed: g.seed };
  },
  pickAll(g) {
    let n = 0;
    while (g.levelup && g.levelup.active && n < 8) {
      const chs = g.levelup.choices || [];
      const p = g.players[g.levelup.playerId ?? 0] || g.players[0];
      let ok = false;
      for (let i = 0; i < chs.length; i++) {
        const c = chs[i];
        if (!c || c.picked) continue;
        if (g.levelup.pickedSet && g.levelup.pickedSet.has(i)) continue;
        if (g._choiceLegal && !g._choiceLegal(p, c)) continue;
        g._pickChoice(i);
        ok = true; n += 1;
        break;
      }
      if (!ok) break;
    }
    return n;
  },
  steer(g, p, dx, dy) {
    const m = Math.hypot(dx, dy) || 1;
    g.input.channels[0] = { active: true, dx: dx / m, dy: dy / m, mag: 1, id: 0, touchId: null };
  },
  nearest(g, p) {
    let best = null, bd = 1e18;
    for (const f of g.fishSchool.fishes) {
      if (f.dead) continue;
      const d = (f.x - p.ship.x) ** 2 + (f.y - p.ship.y) ** 2;
      if (d < bd) { bd = d; best = f; }
    }
    return best ? { f: best, d: Math.sqrt(bd) } : null;
  },
  avoid(g, s, dx, dy) {
    // 远离地图边界与雾墙，避免镜头贴边导致船被裁切
    const m = g.mapGen.map;
    const margin = 460;
    let ax = 0, ay = 0;
    if (s.x < margin) ax += (margin - s.x) / margin;
    if (s.x > m.width - margin) ax -= (s.x - (m.width - margin)) / margin;
    if (s.y < margin) ay += (margin - s.y) / margin;
    if (s.y > m.height - margin) ay -= (s.y - (m.height - margin)) / margin;
    return [dx + ax * 3.2, dy + ay * 3.2];
  },
  bot(g, ship) {
    const p = g.players[0];
    if (!p || p.wreck) return;
    const s = p.ship, c = g.mapGen.map.center;
    if (ship === 'sail') {
      const grad = g.sea.gradientAt(s.x, s.y);
      const h = g.sea.heightAt(s.x, s.y);
      const m = Math.hypot(grad.gx, grad.gy) || 1;
      const sg = h > 0 ? 1 : -1;
      const d = this.avoid(g, s, sg * -grad.gx / m, sg * -grad.gy / m);
      this.steer(g, p, d[0], d[1]);
    } else if (ship === 'ram' || ship === 'lantern') {
      const near = this.nearest(g, p);
      let dx, dy;
      if (near) { dx = near.f.x - s.x; dy = near.f.y - s.y; }
      else { dx = c.x - s.x; dy = c.y - s.y; }
      const d = this.avoid(g, s, dx, dy);
      this.steer(g, p, d[0], d[1]);
    } else if (ship === 'ship_icebreaker') {
      const near = this.nearest(g, p);
      if (near) {
        const d = this.avoid(g, s, near.f.x - s.x, near.f.y - s.y);
        this.steer(g, p, d[0], d[1]);
        if (p.actions && p.actions.dashCd <= 0 && near.d < 120) g._tryDash(p);
      } else {
        const d = this.avoid(g, s, c.x - s.x, c.y - s.y);
        this.steer(g, p, d[0], d[1]);
      }
    } else if (ship === 'ship_fisher') {
      const rx = s.x - c.x, ry = s.y - c.y;
      const r = Math.hypot(rx, ry) || 1;
      let tx = -ry / r, ty = rx / r;
      const err = (r - 280) / 280;
      tx += -rx / r * err * 1.5;
      ty += -ry / r * err * 1.5;
      const d = this.avoid(g, s, tx, ty);
      this.steer(g, p, d[0], d[1]);
    }
  },
  target(g, ship) {
    const p = g.players[0], s = p.ship;
    if (ship === 'sail') return s.ruleStats.sailFollow;
    if (ship === 'ram') return s.ruleStats.ramFront;
    if (ship === 'lantern') return s.ruleStats.wardRepel;
    if (ship === 'ship_icebreaker') return p.shipRuleState.stats.dashHits;
    if (ship === 'ship_fisher') return p.shipRuleState.stats.emberHits;
    return 0;
  },
  allStats(g, ship) {
    const p = g.players[0], s = p.ship, st = p.shipRuleState && p.shipRuleState.stats;
    return {
      target: this.target(g, ship),
      sailFollow: s.ruleStats.sailFollow, ramFront: s.ruleStats.ramFront, ramFlank: s.ruleStats.ramFlank,
      wardRepel: s.ruleStats.wardRepel, wardDanger: s.ruleStats.wardDanger,
      dashHits: st ? st.dashHits : 0, dashKills: st ? st.dashKills : 0,
      emberDrops: st ? st.emberDrops : 0, emberHits: st ? st.emberHits : 0,
      emberKills: st ? st.emberKills : 0, emberTicks: st ? st.emberTicks : 0,
      hp: +s.hp.toFixed(1), maxHp: s.maxHp, level: p.level, fish: g.fishSchool.fishes.length,
      t: +g.director.time.toFixed(3), riding: !!s.riding, finished: !!g.finished,
    };
  },
  tick(g, ship) {
    if (g.levelup && g.levelup.active) this.pickAll(g);
    this.bot(g, ship);
    if (!g.finished) g.update(1 / 30);
    if (g.levelup && g.levelup.active) this.pickAll(g);
  },
  pass1(ship, maxFrames) {
    const g = window.__game;
    const info = this.start(ship);
    const trig = [];
    let prev = this.target(g, ship);
    for (let i = 0; i < maxFrames; i++) {
      if (g.finished) break;
      this.tick(g, ship);
      const v = this.target(g, ship);
      if (v > prev) {
        trig.push({ f: i, t: +g.director.time.toFixed(3), v, stats: this.allStats(g, ship) });
        prev = v;
      }
    }
    return { info, trig, endT: +g.director.time.toFixed(2), finished: g.finished };
  },
  async postBlob(blob, url) {
    const r = await fetch(url, { method: 'POST', body: blob });
    if (!r.ok) throw new Error('post failed ' + r.status + ' ' + url);
  },
  async record(ship, startFrame, count, slug, posterSlug) {
    const g = window.__game;
    this.start(ship);
    const info = { shipId: g.players[0].ship.shipId, rule: g.players[0].ship.shipRule, seed: g.seed };
    const before = this.allStats(g, ship);
    for (let i = 0; i < startFrame; i++) {
      if (g.finished) break;
      this.tick(g, ship);
    }
    const startStats = this.allStats(g, ship);
    const startT = +g.director.time.toFixed(3);
    // 录制视频时：仅海面 GL 离屏层降为 540×960（主画布仍 1080×1920；实体/UI 原生清晰）
    g.glCanvas.width = 540;
    g.glCanvas.height = 960;
    const events = [];
    let prev = this.target(g, ship);
    let posterSaved = false;
    let posterAt = null;
    for (let k = 0; k < count; k++) {
      if (g.finished) break;
      this.tick(g, ship);
      g.render();
      const blob = await new Promise((res) => g.canvas.toBlob(res, 'image/jpeg', 0.97));
      await this.postBlob(blob, `/__frame?dir=${encodeURIComponent(slug)}&name=${String(k).padStart(5, '0')}.jpg`);
      const v = this.target(g, ship);
      if (v > prev) {
        events.push({ k, t: +g.director.time.toFixed(3), stat: v });
        if (!posterSaved) {
          posterSaved = true;
          posterAt = k;
          // 海报帧切回原生 1080×1920 GL 渲染，保证单帧清晰度
          g.glCanvas.width = 1080;
          g.glCanvas.height = 1920;
          g.render();
          const png = await new Promise((res) => g.canvas.toBlob(res, 'image/png'));
          await this.postBlob(png, `/__poster?dir=${encodeURIComponent(slug)}&name=${posterSlug}.png`);
          g.glCanvas.width = 540;
          g.glCanvas.height = 960;
          g.render();
        }
        prev = v;
      }
    }
    const endStats = this.allStats(g, ship);
    return {
      ship, slug, info,
      startFrame, frames: count, startT, endT: +g.director.time.toFixed(3),
      startStats, endStats, events, posterAt, posterSaved,
      canvas: { w: g.canvas.width, h: g.canvas.height, viewW: g.viewW, viewH: g.viewH, dpr: g.dpr },
      errors: (document.getElementById('__err') || {}).textContent || '',
    };
  },
};
"""

INIT_JS = (
    "localStorage.setItem('nuchaogufan_world_v1', JSON.stringify({v:2,regions:{},clues:{},"
    "blueprints:['ship_icebreaker','ship_fisher'],story:{chapter:1,stage:1,ending:false,nodes:[]},"
    "pity:{clueMiss:0},daily:{day:'',runs:{}},updatedAt:0}));"
    "window.Math.random = (()=>{let s=123456789; return ()=>{s=(s*1664525+1013904223)>>>0; return s/4294967296;};})();"
)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):  # noqa: A003
        pass

    def do_POST(self):  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(parsed.query)
        folder = (q.get("dir") or [""])[0]
        name = (q.get("name") or [""])[0]
        if not re.fullmatch(r"[A-Za-z0-9_.-]+", folder) or not re.fullmatch(r"[A-Za-z0-9_.-]+", name):
            self.send_error(400, "bad path")
            return
        n = int(self.headers.get("Content-Length") or 0)
        data = self.rfile.read(n) if n > 0 else b""
        root = pathlib.Path(self.server.frame_root)  # type: ignore[attr-defined]
        dest = root / folder / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        self.send_response(200)
        self.send_header("Content-Length", "2")
        self.end_headers()
        self.wfile.write(b"ok")


class ThreadedServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def find_chrome():
    env = os.environ.get("CHROME_PATH")
    cands = [env] if env else []
    cands += ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]
    for c in cands:
        if c and pathlib.Path(c).exists():
            return c
    return None


def sha256_file(path: pathlib.Path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def srt_time(sec: float):
    ms = int(round(sec * 1000))
    h = ms // 3600000
    ms %= 3600000
    m = ms // 60000
    ms %= 60000
    s = ms // 1000
    ms %= 1000
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def write_srt(path: pathlib.Path, cues):
    lines = []
    for i, (a, b, text) in enumerate(cues, 1):
        lines.append(str(i))
        lines.append(f"{srt_time(a)} --> {srt_time(b)}")
        lines.append(text)
        lines.append("")
    path.write_text("\n".join(lines), encoding="utf-8")


def open_page(browser, base, frame_root):
    ctx = browser.new_context(viewport={"width": 540, "height": 960}, device_scale_factor=2)
    page = ctx.new_page()
    page.set_default_timeout(240000)
    errs = []
    page.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))
    page.on("console", lambda m: errs.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.add_init_script(INIT_JS)
    page.goto(f"{base}/preview.html?seed=scan0&tlm=off", wait_until="load", timeout=120000)
    page.wait_for_function("() => window.__game && window.__game._worldReady", timeout=90000)
    page.add_style_tag(content="#hud{display:none!important}")
    page.evaluate("() => { const g = window.__game; g.running = false; g.sound.update = () => {}; g.sound.play = () => {}; }")
    page.evaluate(BOT_JS)
    return ctx, page, errs


def choose_window(trig, fps=30, pre=2.0, dur=7.0, min_start=6.0):
    """在触发序列中选 7s 窗口：优先避开开局横幅（start>=6s）且窗内≥2 次触发的最早窗口；否则取触发最多窗口。"""
    if not trig:
        raise RuntimeError("no rule trigger in pass1")
    pre_f = int(round(pre * fps))
    win_f = int(round(dur * fps))
    min_f = int(round(min_start * fps))
    best = None
    for idx, tr in enumerate(trig):
        f0 = max(0, tr["f"] - pre_f)
        f1 = f0 + win_f
        cnt = sum(1 for x in trig if f0 <= x["f"] < f1)
        if f0 >= min_f and cnt >= 2:
            return f0, idx, cnt
        score = (cnt, -f0)
        if best is None or score > best[0]:
            best = (score, f0, idx)
    return best[1], best[2], best[0][0]


def encode_video(frames_dir: pathlib.Path, out_mp4: pathlib.Path, fps: int = 30, bitrate: str = "10M"):
    pattern = str(frames_dir / "%05d.jpg")
    log = out_mp4.parent / ("ffmpeg2pass_" + out_mp4.stem[:24])
    common = [
        "ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps), "-i", pattern,
        "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
    ]
    venc = [
        "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p",
        "-vf", "scale=in_range=full:out_range=tv,format=yuv420p",
        "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-b:v", bitrate, "-maxrate", "12M", "-bufsize", "20M",
        "-r", str(fps), "-g", "60",
    ]
    subprocess.run(common + venc + ["-pass", "1", "-passlogfile", str(log), "-an", "-f", "mp4", os.devnull], check=True)
    subprocess.run(
        common + venc + [
            "-pass", "2", "-passlogfile", str(log),
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-shortest",
            "-movflags", "+faststart", str(out_mp4),
        ],
        check=True,
    )
    for p in out_mp4.parent.glob(log.name + "*"):
        try:
            p.unlink()
        except OSError:
            pass


def probe_video(path: pathlib.Path):
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries",
         "format=duration,bit_rate,size:stream=codec_name,profile,width,height,pix_fmt,r_frame_rate,avg_frame_rate,codec_type,sample_rate,channels",
         "-of", "json", str(path)],
        text=True,
    )
    return json.loads(out)


def make_contact_sheet(frames_dir: pathlib.Path, out_jpg: pathlib.Path, n=6):
    files = sorted(frames_dir.glob("*.jpg"))
    if not files:
        return
    picks = [files[min(len(files) - 1, int(i * (len(files) - 1) / max(1, n - 1)))] for i in range(n)]
    thumbs = [Image.open(p).convert("RGB").resize((216, 384)) for p in picks]
    sheet = Image.new("RGB", (216 * n, 384), (0, 0, 0))
    for i, im in enumerate(thumbs):
        sheet.paste(im, (216 * i, 0))
    out_jpg.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_jpg, quality=88)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True, help="P18-A5 worktree 路径（616dcf6）")
    ap.add_argument("--out", default=None, help="交付根目录（默认 docs/handoff/P18/D6R）")
    ap.add_argument("--only", default=None, help="只录某艘船 id")
    ap.add_argument("--frames-root", default="/tmp/p18d6r_ship_frames")
    ap.add_argument("--keep-frames", action="store_true")
    args = ap.parse_args()

    repo = pathlib.Path(args.repo).resolve()
    out_root = pathlib.Path(args.out).resolve() if args.out else (ROOT / "docs/handoff/P18/D6R")
    videos_dir = out_root / "videos"
    frames_out = out_root / "frames/ship_rules"
    srt_dir = out_root / "srt"
    for d in (videos_dir, frames_out, srt_dir):
        d.mkdir(parents=True, exist_ok=True)
    frames_root = pathlib.Path(args.frames_root)
    if frames_root.exists():
        shutil.rmtree(frames_root)
    frames_root.mkdir(parents=True, exist_ok=True)

    try:
        commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip()
    except Exception:
        commit = "unknown"
    if commit != SRC_COMMIT:
        print(f"[warn] 源 worktree HEAD={commit}，预期 {SRC_COMMIT}")

    handler = functools.partial(QuietHandler, directory=str(repo))
    httpd = ThreadedServer(("127.0.0.1", 0), handler)
    httpd.frame_root = str(frames_root)  # type: ignore[attr-defined]
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    chrome = find_chrome()
    launch_kwargs = {"headless": True, "args": ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"]}
    if chrome:
        launch_kwargs["executable_path"] = chrome

    results = []
    t_all = time.time()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(**launch_kwargs)
            for ship_id, content, stat_key, cues in SHIPS:
                if args.only and args.only != ship_id:
                    continue
                t0 = time.time()
                # pass 1: 找最佳触发窗口
                ctx1, page1, errs1 = open_page(browser, base, frames_root)
                p1 = page1.evaluate("(s) => window.__SHIP.pass1(s, 3600)", ship_id)
                ctx1.close()
                if errs1:
                    raise RuntimeError(f"pass1 errors: {errs1[:3]}")
                start_frame, trig_idx, trig_in_win = choose_window(p1["trig"])
                start_frame = int(start_frame)
                count = 210  # 7.0s @ 30fps
                slug = ship_id
                poster_name = f"ncgf_p18d6r_src_V30-{ { 'sail':'03','ram':'04','lantern':'05','ship_icebreaker':'06','ship_fisher':'07' }[ship_id] }_{content}-poster_1080x1920_{SRC_COMMIT[:7]}_{DATE_TAG}_v01_DRAFT"
                # pass 2: 预热到 startFrame 后逐帧录制（全新上下文保证随机流一致）
                ctx2, page2, errs2 = open_page(browser, base, frames_root)
                rec = page2.evaluate(
                    "(a) => window.__SHIP.record(a.ship, a.startFrame, a.count, a.slug, a.poster)",
                    {"ship": ship_id, "startFrame": start_frame, "count": count, "slug": slug, "poster": poster_name},
                )
                ctx2.close()
                if errs2 or rec.get("errors"):
                    raise RuntimeError(f"pass2 errors: {errs2[:3]} / {rec.get('errors')}")

                fdir = frames_root / slug
                n_frames = len(list(fdir.glob("*.jpg")))
                if n_frames != count:
                    raise RuntimeError(f"{ship_id} 帧数不符 {n_frames}/{count}")
                trig_events = [e for e in rec["events"]]
                if not trig_events:
                    raise RuntimeError(f"{ship_id} 录制窗口内规则未触发（{stat_key} 增量为 0）")

                shot_no = { 'sail':'03','ram':'04','lantern':'05','ship_icebreaker':'06','ship_fisher':'07' }[ship_id]
                vname = f"ncgf_p18d6r_dyvid_V30-{shot_no}_{content}_1080x1920_{SRC_COMMIT[:7]}_{DATE_TAG}_v01_DRAFT"
                mp4 = videos_dir / (vname + ".mp4")
                srt = srt_dir / (vname + ".srt")
                encode_video(fdir, mp4)
                write_srt(srt, cues)
                probe = probe_video(mp4)
                vstream = next(s for s in probe["streams"] if s["codec_type"] == "video")
                astream = next((s for s in probe["streams"] if s["codec_type"] == "audio"), None)
                if vstream["width"] != 1080 or vstream["height"] != 1920 or vstream["pix_fmt"] != "yuv420p":
                    raise RuntimeError(f"video spec mismatch: {vstream}")
                dur = float(probe["format"]["duration"])
                if abs(dur - 7.0) > 0.15:
                    raise RuntimeError(f"duration mismatch {dur}")

                # 海报复制为交付命名 PNG
                poster_src = fdir / f"{poster_name}.png"
                poster_out = frames_out / (poster_name + ".png")
                if poster_src.exists():
                    shutil.copyfile(poster_src, poster_out)
                    with Image.open(poster_out) as im:
                        if im.size != (1080, 1920):
                            raise RuntimeError(f"poster size {im.size}")
                    poster_sha = sha256_file(poster_out)
                else:
                    poster_sha = None
                    poster_out = None

                # contact sheet 放临时目录供人工检查，不进交付
                make_contact_sheet(fdir, pathlib.Path("/tmp") / f"sheet_{ship_id}.jpg")
                if not args.keep_frames:
                    shutil.rmtree(fdir)

                rec_out = {
                    "id": f"V30-{shot_no}",
                    "ship": ship_id,
                    "rule": p1["info"]["rule"],
                    "stat": stat_key,
                    "source_commit": commit,
                    "seed": "scan0",
                    "start_frame": start_frame,
                    "start_t": rec["startT"],
                    "end_t": rec["endT"],
                    "frames": count,
                    "fps": 30,
                    "duration_s": round(dur, 3),
                    "file": mp4.name,
                    "srt": srt.name,
                    "poster": poster_out.name if poster_out else None,
                    "poster_sha256": poster_sha,
                    "sha256": sha256_file(mp4),
                    "srt_sha256": sha256_file(srt),
                    "bytes": mp4.stat().st_size,
                    "video": vstream,
                    "audio": astream,
                    "bit_rate": int(probe["format"].get("bit_rate") or 0),
                    "triggers_in_clip": rec["events"],
                    "stats_start": rec["startStats"],
                    "stats_end": rec["endStats"],
                    "pass1_triggers_total": len(p1["trig"]),
                    "chosen_trigger_index": trig_idx,
                    "triggers_in_window_pass1": trig_in_win,
                    "poster_frame": rec.get("posterAt"),
                    "errors": errs1 + errs2,
                    "status": "DRAFT",
                    "captured_at": datetime.now(TZ).isoformat(timespec="seconds"),
                    "seconds": round(time.time() - t0, 1),
                }
                results.append(rec_out)
                print(f"[ship] {ship_id} {content} {dur:.2f}s triggers={len(trig_events)} bytes={rec_out['bytes']} ({rec_out['seconds']}s)", flush=True)
            browser.close()
    finally:
        httpd.shutdown()

    meta_path = videos_dir / "ship_clips_manifest.json"
    meta_path.write_text(json.dumps({
        "task": "P18-D6R",
        "status": "DRAFT",
        "source_commit": commit,
        "seed": "scan0",
        "viewport": "540x960 CSS dsf2 -> canvas 1080x1920",
        "recording": {
            "fps": 30, "dt": "1/30", "duration_s": 7.0, "frames": 210,
            "video": "H.264 High yuv420p 10Mbps 2-pass", "audio": "AAC 48k 192k stereo silent placeholder",
            "random": "Math.random overridden with fixed seed before page load",
            "ui": "preview #hud hidden via CSS; canvas pixels captured directly (no browser chrome)",
        },
        "clips": results,
        "elapsed_s": round(time.time() - t_all, 1),
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[ship] manifest -> {meta_path} ({len(results)} clips)")


if __name__ == "__main__":
    main()
