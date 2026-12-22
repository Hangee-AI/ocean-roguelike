#!/usr/bin/env python3
# 清理生成版 Boss 立绘不透明白底：保留原 alpha 外形范围，从边缘泛洪去白，边缘做去白溢色软 alpha。
import sys, pathlib
import numpy as np
from PIL import Image
from collections import deque

def cutout(src, dst, th_core=244, th_band=140, band=2):
    im = Image.open(src).convert('RGBA'); a = np.array(im); rgb = a[:, :, :3].astype(np.float32); al0 = a[:, :, 3]
    h, w = al0.shape; valid = al0 > 0
    mn = rgb.min(axis=2); mx = rgb.max(axis=2)
    core = np.zeros((h, w), bool); q = deque()
    for y in range(h):
        for x in range(w):
            if not valid[y, x] or mn[y, x] < th_core: continue
            border = (x == 0 or y == 0 or x == w - 1 or y == h - 1
                      or not valid[y - 1, x] or not valid[y + 1, x] or not valid[y, x - 1] or not valid[y, x + 1])
            if border and not core[y, x]: core[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and valid[ny, nx] and not core[ny, nx] and mn[ny, nx] >= th_core:
                core[ny, nx] = True; q.append((ny, nx))
    # 封闭在触须/珊瑚之间的纯白背景孔洞：按连通域去掉（>=8px），保留眼内小高光
    from scipy import ndimage
    sat_all = mx - mn
    wp = valid & (~core) & (mn >= 246) & (sat_all <= 14)
    lab, nlab = ndimage.label(wp)
    if nlab:
        sizes = ndimage.sum(wp, lab, range(1, nlab + 1))
        for i, sz in enumerate(sizes):
            if sz >= 6: core[lab == (i + 1)] = True
    # 膨胀 core 得到边缘带（像素距离背景核心 <= band）
    near = core.copy()
    for _ in range(band):
        p = np.pad(near, 1, mode='constant', constant_values=False)
        near = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    out = np.zeros((h, w, 4), np.float32)
    out[:, :, :3] = rgb
    alpha = np.where(valid, 255.0, 0.0)
    alpha[core] = 0.0
    edge = valid & (~core) & near & (mn > th_band)
    # 仅对偏灰白（低饱和）的边缘像素做去白；彩色主体保持
    sat = mx - mn
    edge &= sat < 55
    # 依据与纯白距离估算 alpha；暗部接近 1，白混色处更透明
    a_est = np.clip((255.0 - mn) / 105.0, 0.06, 1.0)
    alpha[edge] = 255.0 * a_est[edge]
    # 白底去溢色：C = (C_obs - 255*(1-a)) / a
    for c in range(3):
        ch = out[:, :, c]
        ch[edge] = np.clip((ch[edge] - 255.0 * (1.0 - a_est[edge])) / a_est[edge], 0, 255)
    out[:, :, 3] = alpha
    out[alpha <= 0.5] = 0
    Image.fromarray(out.astype(np.uint8), 'RGBA').save(dst, optimize=True)
    return {'alpha0': round(float((alpha <= 0.5).mean()), 3), 'opaque': round(float((alpha >= 250).mean()), 3), 'edge': int(edge.sum())}

if __name__ == '__main__':
    if len(sys.argv) >= 3:
        print(cutout(sys.argv[1], sys.argv[2]))
