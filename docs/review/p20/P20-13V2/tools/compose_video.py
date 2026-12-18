#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 capture_film.py 的原始实机帧按时间线烧录字幕、生成落版并编码为 H.264 mp4。

- 字幕放在顶部 12% / 底部 15% 安全区之内（底部安全线以上），不遮挡游戏 HUD 与触控区。
- 落版背景取本片实机帧，不引入旧版或外部美术；适龄文案与 docs/release/适龄提示.md 口径一致。
- 音频只接受 make_bgm.py 用包内合成器录制的 BGM webm。
"""
from __future__ import annotations

import argparse
import json
import pathlib
import shutil
import subprocess
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[5]
FONT_SANS_BOLD = ('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 2)
FONT_SANS = ('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 2)
FONT_SERIF_BOLD = ('/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc', 2)

# clip, frames, subtitle
TIMELINES = {
    'vertical30': {
        'size': (1080, 1920), 'fps': 30, 'endcard_frames': 90,
        'clips': [
            ('coral', 84, '开船出海 · 万珊瑚花潮绽放'),
            ('reverse', 30, '每局固定抽 1 种潮汐异象'),
            ('thunder', 30, '每局固定抽 1 种潮汐异象'),
            ('blood', 18, '逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮'),
            ('fishrun', 18, '逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮'),
            ('fog', 18, '逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮'),
            ('gold', 18, '逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮'),
            ('ice', 24, '五海奇观 · 每局 40 秒固定触发'),
            ('grave', 24, '五海奇观 · 每局 40 秒固定触发'),
            ('trench', 24, '五海奇观 · 每局 40 秒固定触发'),
            ('village', 18, '五海奇观 · 每局 40 秒固定触发'),
            ('combat', 30, '清鱼升级 · 升级双选'),
            ('levelup', 36, '升级双选 · 三张里选两张'),
            ('evolve', 36, '约 65 秒首进化 · 连环炮阵'),
            ('bossEntrance', 42, '2:20 Boss 上涌'),
            ('bossPhase', 36, '二阶段不是只加血 · 换招式池'),
            ('bossTele', 30, '红虚线斜纹是危险区 · 琥珀是你的船'),
            ('bossTeleCB', 30, '色弱模式 · 红虚线斜纹不靠颜色'),
            ('bossKill', 24, '斩杀 Boss · 遗物散落海面'),
            ('evac', 30, '2:50 撤离倒计时 · 撑到 3:00'),
            ('result', 36, '3:00 撤离结算 · 活着回港才算赢'),
            ('menuClick', 36, '首屏双入口 · 点一下直接进每日潮汐'),
            ('codex', 24, '图鉴「新潮」 · 新内容一页看完'),
            ('codexFlip', 24, '图鉴成就翻页 · 44px 热区'),
            ('shipyard', 36, '5 船 × 5 级 · 下一级给什么写清楚'),
            ('yardReceipt', 30, '船坞升级 · 回执写清下一级'),
            ('settingsCB', 24, '设置 · 色弱模式一键切换'),
        ],
        'end_bg_clip': ('coral', 40),
        'subtitle_y': 1508,
        'subtitle_y_by_clip': {'menu': 900, 'menuClick': 900, 'result': 1465, 'bossEntrance': 1310, 'bossPhase': 1340, 'bossTele': 1360, 'bossTeleCB': 1360, 'bossKill': 1360},
    },
    'horizontal60': {
        'size': (1920, 1080), 'fps': 30, 'endcard_frames': 189,
        'clips': [
            ('coral', 105, '开船出海 · 万珊瑚花潮绽放'),
            ('reverse', 45, '每局固定抽 1 种潮汐异象'),
            ('thunder', 45, '每局固定抽 1 种潮汐异象'),
            ('blood', 39, '逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮'),
            ('fishrun', 39, '逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮'),
            ('fog', 39, '逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮'),
            ('gold', 39, '逆潮 · 雷暴 · 血月 · 鱼汛 · 沉雾 · 金潮'),
            ('ice', 45, '五海奇观 · 每局 40 秒固定触发'),
            ('grave', 45, '五海奇观 · 每局 40 秒固定触发'),
            ('trench', 45, '五海奇观 · 每局 40 秒固定触发'),
            ('village', 45, '五海奇观 · 每局 40 秒固定触发'),
            ('combat', 60, '清鱼升级 · 升级双选'),
            ('levelup', 90, '升级双选 · 三张里选两张'),
            ('evolve', 90, '约 65 秒首进化 · 连环炮阵'),
            ('bossEntrance', 90, '2:20 Boss 上涌'),
            ('bossPhase', 90, '二阶段不是只加血 · 换招式池'),
            ('bossTele', 135, '红虚线斜纹是危险区 · 琥珀是你的船'),
            ('evac', 90, '2:50 撤离倒计时 · 撑到 3:00'),
            ('result', 105, '3:00 撤离结算 · 活着回港才算赢'),
            ('menu', 90, '首屏双入口 · 海王试炼 / 每日潮汐'),
            ('codex', 105, '图鉴「新潮」 · 新内容一页看完'),
            ('shipyard', 135, '5 船 × 5 级 · 下一级给什么写清楚'),
        ],
        'end_bg_clip': ('coral', 50),
        'subtitle_y': 846,
        'subtitle_y_by_clip': {'menu': 505, 'result': 870, 'bossEntrance': 760, 'bossPhase': 780, 'bossTele': 790},
    },
}


def fit_font(text, size, max_w, bold=True):
    path, idx = FONT_SANS_BOLD if bold else FONT_SANS
    while size > 26:
        f = ImageFont.truetype(path, size, index=idx)
        if f.getlength(text) <= max_w:
            return f
        size -= 2
    return ImageFont.truetype(path, 26, index=idx)


def draw_subtitle(img, text, y, alpha=1.0):
    if not text:
        return img
    W, H = img.size
    max_w = int(W * 0.86)
    f = fit_font(text, 46 if W < H else 44, max_w)
    tw = f.getlength(text)
    pad_x, pad_y = 28, 17
    bw, bh = tw + pad_x * 2, f.size + pad_y * 2 + 6
    x0 = (W - bw) / 2
    y0 = y - bh / 2
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=24,
                        fill=(3, 15, 22, int(196 * alpha)), outline=(120, 220, 190, int(60 * alpha)), width=2)
    d.text(((W - tw) / 2, y0 + pad_y + 1), text, font=f, fill=(1, 8, 12, int(240 * alpha)),
           stroke_width=2, stroke_fill=(1, 8, 12, int(240 * alpha)))
    d.text(((W - tw) / 2, y0 + pad_y), text, font=f, fill=(246, 252, 248, int(255 * alpha)))
    return Image.alpha_composite(img.convert('RGBA'), layer).convert('RGB')


def make_endcard(frames_dir, cfg, workdir):
    W, H = cfg['size']
    clip, fi = cfg['end_bg_clip']
    src = Image.open(frames_dir / clip / f'f{fi:04d}.jpg').convert('RGB')
    # cover crop to target aspect
    sw, sh = src.size
    scale = max(W / sw, H / sh)
    src = src.resize((int(sw * scale + 0.5), int(sh * scale + 0.5)), Image.LANCZOS)
    cx, cy = (src.size[0] - W) // 2, (src.size[1] - H) // 2
    bg = src.crop((cx, cy, cx + W, cy + H)).filter(ImageFilter.GaussianBlur(7 if W < H else 9))
    over = Image.new('RGBA', (W, H), (4, 13, 20, 200))
    img = Image.alpha_composite(bg.convert('RGBA'), over).convert('RGB')
    d = ImageDraw.Draw(img)
    # top/bottom vignette
    if W < H:
        title_size, tag_size, age_size = 138, 50, 36
        ty, tagy, agey = int(H * 0.37), int(H * 0.37) + 166, int(H * 0.80)
        linew = 300
    else:
        title_size, tag_size, age_size = 118, 42, 30
        ty, tagy, agey = int(H * 0.33), int(H * 0.33) + 148, int(H * 0.83)
        linew = 260
    tf = ImageFont.truetype(FONT_SERIF_BOLD[0], title_size, index=FONT_SERIF_BOLD[1])
    title = '怒潮孤帆'
    tw = tf.getlength(title)
    d.text(((W - tw) / 2, ty), title, font=tf, fill=(244, 250, 244))
    # accent rule
    ly = ty + title_size + 34
    d.rounded_rectangle([(W - linew) / 2, ly, (W + linew) / 2, ly + 4], radius=2, fill=(104, 220, 188))
    sf = ImageFont.truetype(FONT_SANS[0], tag_size, index=FONT_SANS[1])
    tag = '三分钟一潮 · 活着回港才算赢'
    d.text(((W - sf.getlength(tag)) / 2, tagy + 24), tag, font=sf, fill=(222, 240, 230))
    af = ImageFont.truetype(FONT_SANS[0], age_size, index=FONT_SANS[1])
    age = '适龄提示：本游戏适龄级别为 12+'
    d.text(((W - af.getlength(age)) / 2, agey), age, font=af, fill=(196, 216, 214))
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preset', default='vertical30', choices=list(TIMELINES))
    ap.add_argument('--frames', required=True)
    ap.add_argument('--bgm', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--work', default='/tmp/p19-13/final_frames')
    ap.add_argument('--keep-frames', action='store_true')
    args = ap.parse_args()
    cfg = TIMELINES[args.preset]
    W, H = cfg['size']; fps = cfg['fps']
    frames_dir = pathlib.Path(args.frames)
    clips_meta = json.loads((frames_dir / 'clips.json').read_text(encoding='utf-8')) if (frames_dir / 'clips.json').exists() else {}
    work = pathlib.Path(args.work); work.mkdir(parents=True, exist_ok=True)
    total = sum(n for _, n, _ in cfg['clips']) + cfg['endcard_frames']
    print('compose', args.preset, W, H, 'frames', total, 'sec', total / fps)
    # verify source frame counts
    for clip, n, _ in cfg['clips']:
        have = len(list((frames_dir / clip).glob('f*.jpg')))
        if have < n:
            raise SystemExit(f'clip {clip} needs {n} frames, have {have}')
    idx = 0
    for clip, n, sub in cfg['clips']:
        for i in range(n):
            img = Image.open(frames_dir / clip / f'f{i:04d}.jpg').convert('RGB')
            if img.size != (W, H):
                img = img.resize((W, H), Image.LANCZOS)
            a = 1.0
            if i < 3:
                a = min(a, (i + 1) / 4)
            if i >= n - 2:
                a = min(a, (n - i) / 3)
            sy = cfg.get('subtitle_y_by_clip', {}).get(clip, cfg['subtitle_y'])
            img = draw_subtitle(img, sub, sy, alpha=min(1.0, a + 0.15))
            img.save(work / f'f{idx:04d}.jpg', quality=93)
            idx += 1
    end_base = make_endcard(frames_dir, cfg, work)
    ne = cfg['endcard_frames']
    for i in range(ne):
        img = end_base.copy()
        # fade in / out
        if i < 10:
            fade = (i + 1) / 11
        elif i >= ne - 12:
            fade = max(0.0, (ne - 1 - i) / 12)
        else:
            fade = 1.0
        if fade < 1.0:
            black = Image.new('RGB', (W, H), (4, 12, 18))
            img = Image.blend(black, img, fade)
        img.save(work / f'f{idx:04d}.jpg', quality=93)
        idx += 1
    dur = total / fps
    out = pathlib.Path(args.out); out.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        'ffmpeg', '-y', '-v', 'error',
        '-framerate', str(fps), '-start_number', '0', '-i', str(work / 'f%04d.jpg'),
        '-i', args.bgm,
        '-filter_complex',
        f'[1:a]loudnorm=I=-16:TP=-1.5:LRA=11,atrim=0:{dur:.3f},asetpts=PTS-STARTPTS[a]',
        '-map', '0:v', '-map', '[a]',
        '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '19',
        '-profile:v', 'high', '-level', '4.2', '-r', str(fps),
        '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
        '-t', f'{dur:.3f}', '-movflags', '+faststart',
        str(out),
    ]
    subprocess.run(cmd, check=True)
    print('wrote', out, out.stat().st_size, 'bytes', 'dur', dur, 's')
    if not args.keep_frames:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == '__main__':
    main()
