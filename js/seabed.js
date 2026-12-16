// 海底（参考 godot_water_pro 的程序化沙质海床 + 焦散）
// 生成静态世界海底纹理：RGB = 海床颜色（细沙/淤泥/深渊/礁石/海草/沉船），A = 连续深度
// 用途：GL pass0 采样做折射+焦散+吸收；alpha 通道同时是水体透明度分层的依据
import { CONFIG } from './config.js';
import { Rng } from './rng.js';
import { biomeArt } from './artstyle.js';

export class Seabed {
  constructor(mapGen, images) {
    this.mapGen = mapGen;
    this.sandTex = images && images.get('sandTex');
    this._buildDepthGrid();
    this.build();
  }

  // 深度场先算粗网格再双线性插值（避免逐像素求噪声，启动快 20 倍）
  beginGrid() {
    this._gw = 160; this._gh = 120;
    this._grid = new Float32Array(this._gw * this._gh);
    this._gy = 0;
  }

  stepGrid(rows) {
    const gw = this._gw, gh = this._gh;
    const end = Math.min(gh, this._gy + Math.max(1, rows | 0));
    for (let gy = this._gy; gy < end; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const wx = ((gx + 0.5) / gw) * CONFIG.world.width;
        const wy = ((gy + 0.5) / gh) * CONFIG.world.height;
        this._grid[gy * gw + gx] = this.mapGen.depthContinuousAt(wx, wy);
      }
    }
    this._gy = end;
    return this._gy >= gh;
  }

  _buildDepthGrid() {
    this.beginGrid();
    while (!this.stepGrid(1 << 30)) { /* run */ }
  }

  depthAt(x, y) {
    const fxp = (x / CONFIG.world.width) * this._gw - 0.5;
    const fyp = (y / CONFIG.world.height) * this._gh - 0.5;
    const x0 = Math.max(0, Math.min(this._gw - 1, Math.floor(fxp)));
    const y0 = Math.max(0, Math.min(this._gh - 1, Math.floor(fyp)));
    const x1 = Math.min(this._gw - 1, x0 + 1);
    const y1 = Math.min(this._gh - 1, y0 + 1);
    const tx = Math.max(0, Math.min(1, fxp - x0));
    const ty = Math.max(0, Math.min(1, fyp - y0));
    const g = this._grid, gw = this._gw;
    const a = g[y0 * gw + x0], b = g[y0 * gw + x1];
    const c = g[y1 * gw + x0], d = g[y1 * gw + x1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }

  // ── 分帧构建：beginBuild → stepBuild(rows)* → finishBuild
  // 首屏之后的遮罩里每帧只推 8ms，避免一次 2.5s 的主线程冻结
  beginBuild() {
    const cfg = CONFIG.seabed;
    const s = cfg.resolution;
    const w = Math.max(2, Math.floor(CONFIG.world.width * s));
    const h = Math.max(2, Math.floor(CONFIG.world.height * s));
    const cv = tt.createCanvas();
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(w, h);
    // 深度网格的列插值与世界 x 坐标只和 px 有关；行插值在 stepBuild 中按 py 计算。
    // 预计算与原 depthAt 完全相同的浮点运算顺序，避免每像素重复 floor/clamp。
    const gw = this._gw;
    const gh = this._gh;
    const wxAt = new Float64Array(w);
    const x0 = new Int32Array(w);
    const x1 = new Int32Array(w);
    const txAt = new Float64Array(w);
    for (let px = 0; px < w; px++) {
      const wx = ((px + 0.5) / w) * CONFIG.world.width;
      const fxp = (wx / CONFIG.world.width) * gw - 0.5;
      const ix0 = Math.max(0, Math.min(gw - 1, Math.floor(fxp)));
      wxAt[px] = wx;
      x0[px] = ix0;
      x1[px] = Math.min(gw - 1, ix0 + 1);
      txAt[px] = Math.max(0, Math.min(1, fxp - ix0));
    }
    // 地图模板自带海床色优先：珊瑚白沙 / 冰海灰砾 / 渔村暖沙 / 墓场淤泥 / 裂谷黑岩
    const pal = (this.mapGen.map.palette && this.mapGen.map.palette.seabed) || {};
    const art = biomeArt(this.mapGen.map.biome || this.mapGen.map.styleId).seabed;
    this._bs = {
      cfg, s, w, h, cv, ctx, img, data: img.data, py: 0,
      gw, gh, wxAt, x0, x1, txAt,
      sand: hexToRgb(art.sand || pal.sandColor || cfg.sandColor),
      silt: hexToRgb(art.silt || pal.siltColor || cfg.siltColor),
      abyss: hexToRgb(art.abyss || pal.abyssColor || cfg.abyssColor),
      rock: hexToRgb(pal.rockColor || cfg.rockColor),
      grass: hexToRgb(art.grass || pal.grassColor || cfg.grassColor),
      wreck: hexToRgb(art.wreck || pal.wreckColor || cfg.wreckColor),
      ripple: (pal.rippleStrength || cfg.rippleStrength) * 0.52,
    };
    // 手绘沙地纹理：预取 512×512 亮度表，逐像素只做一次乘法（镜像平铺）
    if (this.sandTex) {
      try {
        const TS = this.sandTex.width || 384;
        const tc = tt.createCanvas();
        tc.width = tc.height = TS;
        const tctx = tc.getContext('2d');
        tctx.drawImage(this.sandTex, 0, 0, TS, TS);
        const td = tctx.getImageData(0, 0, TS, TS).data;
        const lum = new Uint8Array(TS * TS);
        for (let i = 0, j = 0; i < lum.length; i++, j += 4) {
          lum[i] = td[j] * 0.3 + td[j + 1] * 0.59 + td[j + 2] * 0.11;
        }
        this._bs.sandLum = lum;
        this._bs.sandSize = TS;
      } catch (e) { /* 纹理读取失败则退回程序化沙纹 */ }
    }
  }

  stepBuild(rows) {
    const B = this._bs;
    const { w, h, data, sand, silt, abyss, gw, gh, wxAt, x0, x1, txAt } = B;
    const grid = this._grid;
    const end = Math.min(h, B.py + Math.max(1, rows | 0));
    for (let py = B.py; py < end; py++) {
      const wy = ((py + 0.5) / h) * CONFIG.world.height;
      // 与 depthAt(wx, wy) 相同的行坐标、clamp 与双线性权重。
      const fyp = (wy / CONFIG.world.height) * gh - 0.5;
      const y0 = Math.max(0, Math.min(gh - 1, Math.floor(fyp)));
      const y1 = Math.min(gh - 1, y0 + 1);
      const ty = Math.max(0, Math.min(1, fyp - y0));
      const row0 = y0 * gw, row1 = y1 * gw;
      for (let px = 0; px < w; px++) {
        const wx = wxAt[px];
        const gx0 = x0[px], gx1 = x1[px], tx = txAt[px];
        const ga = grid[row0 + gx0], gb = grid[row0 + gx1];
        const gc = grid[row1 + gx0], gd = grid[row1 + gx1];
        const depth = (ga * (1 - tx) + gb * tx) * (1 - ty)
          + (gc * (1 - tx) + gd * tx) * ty;

        // 三段基色插值：沙 → 淤泥 → 深渊
        let r, g, b;
        if (depth < 0.5) {
          const t = depth / 0.5;
          r = sand.r + (silt.r - sand.r) * t;
          g = sand.g + (silt.g - sand.g) * t;
          b = sand.b + (silt.b - sand.b) * t;
        } else {
          const t = (depth - 0.5) / 0.5;
          r = silt.r + (abyss.r - silt.r) * t;
          g = silt.g + (abyss.g - silt.g) * t;
          b = silt.b + (abyss.b - silt.b) * t;
        }

        // 细沙纹理只在浅水可见（深水看不见底）
        const vis = Math.max(0, 1 - depth * 1.6);
        if (vis > 0.02) {
          const RS = B.ripple * 2.0;   // 沙纹对比：纹理 1/4 分辨率放大后仍要读得出
          // 主沙垄：低频弯曲正弦带；波峰提亮、波谷压暗，读成一条条沙脊而不是均匀明暗
          const w1 = Math.sin(wx * 0.024 + Math.sin(wy * 0.0085) * 2.4 + wy * 0.012);
          const w2 = Math.sin(wx * 0.057 - wy * 0.029 + 1.9);
          let shade = (w1 * 0.62 + w2 * 0.2) * RS * vis;
          const crest = w1 > 0.26 ? w1 - 0.26 : 0;
          shade += crest * crest * 14 * vis;          // 脊顶受光
          const trough = w1 < -0.4 ? -w1 - 0.4 : 0;
          shade -= trough * trough * 13 * vis;        // 脊间湿沙
          // 交错细沙纹：高频小振幅，让沙底有"水洗纹"而不是一块渐变
          const fine = Math.sin(wx * 0.092 + wy * 0.034 + 1.7)
            * Math.sin(wx * 0.013 - wy * 0.051 + 0.6);
          shade += fine * RS * 0.34 * vis;
          // 大尺度沙洲明暗（双频，平滑，不用方块噪声避免马赛克）
          const mott = Math.sin(wx * 0.008 + 1.7) * Math.sin(wy * 0.0075 + 0.4)
            + 0.5 * Math.sin(wx * 0.017 - wy * 0.012 + 2.3);
          shade += mott * 12 * vis;
          // 单像素沙粒：细碎随机明暗，放大后是一层砂感，而不是平滑渐变
          let hv = Math.imul(px * 374761393 + py * 668265263, 1274126177);
          hv = (hv ^ (hv >>> 15)) & 255;
          const grain = (hv / 255 - 0.5) * 12 * vis;
          // 受光偏暖、背光偏冷：沙不是灰色
          r += shade * 1.05 + grain;
          g += shade * 0.99 + grain * 0.94;
          b += shade * 0.9 + grain * 0.82;
          // 手绘沙地：只取亮度做乘法细节，保留各海域的沙色
          if (B.sandLum) {
            const TS = B.sandSize;
            const tw = TS / 2048;            // 一块贴图覆盖 2048 世界像素
            let tx = ((wx * tw) | 0) % TS;
            let ty = ((wy * tw) | 0) % TS;
            if (tx < 0) tx += TS;
            if (ty < 0) ty += TS;
            if (tx >= TS >> 1) tx = TS - 1 - tx;   // 镜像拼接，消除接缝
            if (ty >= TS >> 1) ty = TS - 1 - ty;
            // 高通细节以 128 为中心：只叠颗粒/碎石，不叠低频明暗（避免镜像蝴蝶纹）
            const lk = 1 + ((B.sandLum[ty * TS + tx] - 128) / 128) * 0.38;
            r *= lk; g *= lk; b *= lk;
          }
        }

        const i = (py * w + px) * 4;
        data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
        data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
        data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
        data[i + 3] = 255; // 完全不透明（深度由 shader 径向计算，不占 alpha 通道）
      }
    }
    B.py = end;
    return B.py >= h;
  }

  finishBuild() {
    const B = this._bs;
    const { w, h, cv, ctx, img, data, s, cfg } = B;

    // ── 细节层：海草丛、贝壳、沉船（世界坐标绘制，随后合并进 base）
    const det = tt.createCanvas();
    det.width = w; det.height = h;
    const dc = det.getContext('2d');
    dc.scale(s, s); // 之后用世界坐标绘制
    const rng = new Rng(this.mapGen.map.seed + '::seabed');
    const m = this.mapGen.map;
    const styleId = m.styleId;
    const dens = this.mapGen.tierFactor || 1;

    // 海草丛：珊瑚礁湖与渔村浅滩才有；冰海/墓场/裂谷不长
    const grass = B.grass;
    const grassN = (styleId === 'lagoon' || styleId === 'isles')
      ? Math.round(CONFIG.seabed.grassClusters * (styleId === 'isles' ? 1.35 : 1.15) * dens)
      : 0;
    for (let i = 0; i < grassN; i++) {
      const a = rng.range('ga', 0, Math.PI * 2);
      const rr = m.innerR * 1.05 + rng.range('gr', 0, m.midR - m.innerR * 1.02);
      const x = m.center.x + Math.cos(a) * rr;
      const y = m.center.y + Math.sin(a) * rr;
      const depth = this.depthAt(x, y);
      if (depth > 0.5) continue; // 深渊不长草
      const blades = rng.int('gb', 6, 11);
      // 底噪：一撮海草先压一片暗绿，叶片才不是"凭空长出来的线"
      dc.fillStyle = `rgba(${Math.round(grass.r * 0.8)},${Math.round(grass.g * 0.9)},${Math.round(grass.b * 0.8)},${(0.30 * (1 - depth)).toFixed(3)})`;
      dc.beginPath();
      dc.ellipse(x, y + 3, 20, 9, 0, 0, Math.PI * 2);
      dc.fill();
      // 叶宽 ≥ 3 世界像素（海床纹理 1/4 分辨率下仍有 1 个纹素，缩放后可见）
      dc.strokeStyle = `rgba(${grass.r},${grass.g},${grass.b},${(0.88 * (1 - depth)).toFixed(3)})`;
      dc.lineCap = 'round';
      for (let k = 0; k < blades; k++) {
        const bx = x + (rng.range('gx', -1, 1)) * 22;
        const by = y + (rng.range('gy', -1, 1)) * 13;
        const hgt = rng.range('gh', 22, 48);
        const sway = rng.range('gs', -9, 9);
        dc.lineWidth = rng.range('gw', 3.2, 5.0);
        dc.beginPath();
        dc.moveTo(bx, by);
        dc.quadraticCurveTo(bx + sway * 0.5, by - hgt * 0.6, bx + sway, by - hgt);
        dc.stroke();
      }
      // 受光叶尖：浅绿短线，读得出"成片的海草"
      dc.strokeStyle = `rgba(96,168,120,${(0.55 * (1 - depth)).toFixed(3)})`;
      for (let k = 0; k < 3; k++) {
        const bx = x + (rng.range('gtx', -1, 1)) * 18;
        const by = y + (rng.range('gty', -1, 1)) * 10;
        const hgt = rng.range('gth', 18, 34);
        const sway = rng.range('gts', -6, 6);
        dc.lineWidth = 1.6;
        dc.beginPath();
        dc.moveTo(bx, by);
        dc.quadraticCurveTo(bx + sway * 0.5, by - hgt * 0.6, bx + sway, by - hgt);
        dc.stroke();
      }
    }

    // 贝壳/碎石亮点（浅滩）：冰海与裂谷不铺暖色贝壳
    const shellN = (styleId === 'strait' || styleId === 'vortex') ? 0 : Math.round(CONFIG.seabed.shells * dens);
    for (let i = 0; i < shellN; i++) {
      const a = rng.range('sa2', 0, Math.PI * 2);
      const rr = m.midR * rng.range('sr2', 0.95, 1.45);
      const x = m.center.x + Math.cos(a) * rr;
      const y = m.center.y + Math.sin(a) * rr;
      if (x < 20 || y < 20 || x > m.width - 20 || y > m.height - 20) continue;
      const depth = this.depthAt(x, y);
      if (depth > 0.35) continue;
      dc.fillStyle = `rgba(214,206,182,${(0.5 * (1 - depth)).toFixed(3)})`;
      dc.beginPath();
      dc.ellipse(x, y, rng.range('sx2', 1.6, 3.4), rng.range('sy2', 1.2, 2.4), rng.range('srot', 0, 3.14), 0, Math.PI * 2);
      dc.fill();
    }

    // 沙垄脊线：沿地形环向的成组长弧线，暗侧 + 亮侧两笔，远看读出"水洗过的沙纹"
    const ripN = (styleId === 'abyss' || styleId === 'vortex') ? 0 : Math.round(70 * dens);
    for (let i = 0; i < ripN; i++) {
      const a = rng.range('rpa' + i, 0, Math.PI * 2);
      const rr = m.innerR * 0.5 + rng.range('rpr' + i, 0, m.midR * 1.55);
      const x = m.center.x + Math.cos(a) * rr;
      const y = m.center.y + Math.sin(a) * rr;
      if (x < 20 || y < 20 || x > m.width - 20 || y > m.height - 20) continue;
      const depth = this.depthAt(x, y);
      if (depth > 0.32) continue;
      const ang = Math.atan2(y - m.center.y, x - m.center.x) + Math.PI * 0.5
        + rng.range('rpt' + i, -0.26, 0.26);
      const len = rng.range('rpl' + i, 34, 96);
      const amp = rng.range('rph' + i, 4, 11);
      const lw = rng.range('rpw' + i, 1.6, 3.2);
      const k = 1 - depth * 2.4;
      dc.save();
      dc.translate(x, y);
      dc.rotate(ang);
      // 暗侧：先压一道深色，沙脊才有厚度
      dc.globalAlpha = Math.max(0, 0.22 * k);
      dc.strokeStyle = 'rgba(26,32,28,0.9)';
      dc.lineWidth = lw;
      dc.beginPath();
      dc.moveTo(-len / 2, 1.8);
      dc.bezierCurveTo(-len * 0.18, amp + 1.8, len * 0.18, -amp + 1.8, len / 2, 1.8);
      dc.stroke();
      // 亮侧：脊顶受光
      dc.globalAlpha = Math.max(0, 0.3 * k);
      dc.strokeStyle = 'rgba(210,200,166,0.9)';
      dc.beginPath();
      dc.moveTo(-len / 2, 0);
      dc.bezierCurveTo(-len * 0.18, amp, len * 0.18, -amp, len / 2, 0);
      dc.stroke();
      // 同一组沙纹的第二道脊：形成"波列"，不是单根划线
      dc.globalAlpha = Math.max(0, 0.16 * k);
      dc.lineWidth = lw * 0.8;
      dc.beginPath();
      dc.moveTo(-len * 0.42, 8);
      dc.bezierCurveTo(-len * 0.1, amp * 0.8 + 8, len * 0.2, -amp * 0.8 + 8, len * 0.45, 8);
      dc.stroke();
      dc.restore();
    }

    // 碎石/贝壳碎屑：沙底不是平涂，凑近有颗粒层；深渊只留少量灰砾
    const pebN = Math.round(200 * dens * (styleId === 'abyss' ? 0.4 : 1));
    const pebCols = ['118,126,112', '92,102,100', '136,140,122', '190,180,152', '150,134,106'];
    for (let i = 0; i < pebN; i++) {
      const a = rng.range('pba' + i, 0, Math.PI * 2);
      const rr = m.innerR * 0.55 + rng.range('pbr' + i, 0, m.midR * 1.55);
      const x = m.center.x + Math.cos(a) * rr;
      const y = m.center.y + Math.sin(a) * rr;
      if (x < 16 || y < 16 || x > m.width - 16 || y > m.height - 16) continue;
      const depth = this.depthAt(x, y);
      if (depth > 0.42) continue;
      const k = 1 - depth * 1.9;
      const pw = rng.range('pbw' + i, 4, 11);
      const ph = pw * rng.range('pbh' + i, 0.5, 0.88);
      const rot = rng.range('pbs' + i, 0, 3.14);
      const col = pebCols[i % pebCols.length];
      // 投影：主光在左上，影子落右下
      dc.globalAlpha = Math.max(0, 0.26 * k);
      dc.fillStyle = '#0b1412';
      dc.beginPath();
      dc.ellipse(x + pw * 0.44, y + ph * 0.58, pw, ph * 0.82, rot, 0, Math.PI * 2);
      dc.fill();
      // 石body
      dc.globalAlpha = Math.max(0, (0.4 + 0.3 * k));
      dc.fillStyle = `rgb(${col})`;
      dc.beginPath();
      dc.ellipse(x, y, pw, ph, rot, 0, Math.PI * 2);
      dc.fill();
      // 迎光上缘：一小段亮边，不画完整描边
      dc.globalAlpha = Math.max(0, 0.34 * k);
      dc.strokeStyle = 'rgba(224,218,192,0.85)';
      dc.lineWidth = 1;
      dc.beginPath();
      dc.ellipse(x - pw * 0.12, y - ph * 0.14, pw * 0.78, ph * 0.7, rot, Math.PI * 1.02, Math.PI * 1.92);
      dc.stroke();
    }

    // 贝壳碎片：几片浅色小扇形，浅滩上最容易被认出的"海滩感"
    const shardN = (styleId === 'abyss' || styleId === 'strait') ? 0 : Math.round(40 * dens);
    for (let i = 0; i < shardN; i++) {
      const a = rng.range('sha' + i, 0, Math.PI * 2);
      const rr = m.innerR * 0.7 + rng.range('shr' + i, 0, m.midR * 1.3);
      const x = m.center.x + Math.cos(a) * rr;
      const y = m.center.y + Math.sin(a) * rr;
      if (x < 16 || y < 16 || x > m.width - 16 || y > m.height - 16) continue;
      const depth = this.depthAt(x, y);
      if (depth > 0.3) continue;
      const k = 1 - depth * 2.2;
      const sz = rng.range('shs' + i, 5, 10);
      const rot = rng.range('shr2' + i, 0, Math.PI * 2);
      dc.save();
      dc.translate(x, y);
      dc.rotate(rot);
      // 影子
      dc.globalAlpha = Math.max(0, 0.2 * k);
      dc.fillStyle = '#0c1512';
      dc.beginPath();
      dc.ellipse(1.2, 1.4, sz, sz * 0.55, 0, 0, Math.PI * 2);
      dc.fill();
      // 扇形壳片
      dc.globalAlpha = Math.max(0, 0.42 * k);
      dc.fillStyle = i % 3 ? '#c9c1a6' : '#b3ab90';
      dc.beginPath();
      dc.moveTo(-sz, 0);
      dc.quadraticCurveTo(-sz * 0.2, -sz * 0.75, sz, sz * 0.1);
      dc.quadraticCurveTo(-sz * 0.1, sz * 0.45, -sz, 0);
      dc.closePath();
      dc.fill();
      // 壳纹
      dc.globalAlpha = Math.max(0, 0.3 * k);
      dc.strokeStyle = 'rgba(110,104,84,0.9)';
      dc.lineWidth = 0.7;
      for (let kk = -1; kk <= 1; kk++) {
        dc.beginPath();
        dc.moveTo(-sz * 0.1, sz * 0.15);
        dc.quadraticCurveTo(sz * 0.3, kk * sz * 0.22, sz * 0.92, kk * sz * 0.26 + sz * 0.08);
        dc.stroke();
      }
      dc.restore();
    }

    // 沙底小洞（蟹洞/贝孔）：压暗的小坑 + 下缘受光，沙面因此"有生物住过"
    const holeN = (styleId === 'abyss' || styleId === 'vortex') ? 8 : Math.round(30 * dens);
    for (let i = 0; i < holeN; i++) {
      const a = rng.range('hoa' + i, 0, Math.PI * 2);
      const rr = m.innerR * 0.6 + rng.range('hor' + i, 0, m.midR * 1.5);
      const x = m.center.x + Math.cos(a) * rr;
      const y = m.center.y + Math.sin(a) * rr;
      if (x < 16 || y < 16 || x > m.width - 16 || y > m.height - 16) continue;
      const depth = this.depthAt(x, y);
      if (depth > 0.34) continue;
      const k = 1 - depth * 2;
      const rw = rng.range('hos' + i, 2.6, 5.4);
      dc.globalAlpha = Math.max(0, 0.34 * k);
      dc.fillStyle = '#0d1512';
      dc.beginPath();
      dc.ellipse(x, y, rw, rw * 0.7, rng.range('hor2' + i, 0, 3.14), 0, Math.PI * 2);
      dc.fill();
      dc.globalAlpha = Math.max(0, 0.2 * k);
      dc.strokeStyle = 'rgba(214,204,172,0.9)';
      dc.lineWidth = 0.9;
      dc.beginPath();
      dc.ellipse(x, y + rw * 0.18, rw * 0.9, rw * 0.55, 0, Math.PI * 0.15, Math.PI * 0.85);
      dc.stroke();
    }

    // 沉船残骸：墓场铺成墓场，渔村/裂谷不摆大残骸；其余模板保留一艘"出过事"的叙事
    const wreck = B.wreck;
    const wrecks = [
      { x: m.chest.x + rng.range('wrx', 60, 130), y: m.chest.y + rng.range('wry', -90, 90) },
    ];
    if (styleId !== 'isles' && styleId !== 'vortex') {
      // 出生点附近再放一艘浅水沉船：主画面就能看到"这海上出过事"
      wrecks.push({ x: m.spawns[0].x + rng.range('wrx2', 120, 210), y: m.spawns[0].y + rng.range('wry2', -140, 140) });
    }
    if (styleId === 'abyss') {
      for (let i = 0; i < 3; i++) {
        const a = rng.range('wa' + i, 0, Math.PI * 2);
        const rr = m.innerR * rng.range('wr' + i, 0.75, 1.7);
        wrecks.push({ x: m.center.x + Math.cos(a) * rr, y: m.center.y + Math.sin(a) * rr });
      }
    }
    for (const wk of wrecks) {
      const wx0 = wk.x, wy0 = wk.y;
      dc.save();
      dc.translate(wx0, wy0);
      dc.rotate(rng.range('wrot', 0, Math.PI));
      dc.fillStyle = `rgba(${wreck.r},${wreck.g},${wreck.b},0.9)`;
      dc.beginPath();
      dc.ellipse(0, 0, 64, 21, 0, 0, Math.PI * 2);
      dc.fill();
      dc.beginPath();
      dc.moveTo(-42, -9);
      dc.lineTo(46, -15);
      dc.lineTo(52, 6);
      dc.lineTo(-38, 13);
      dc.closePath();
      dc.fillStyle = `rgba(${wreck.r + 14},${wreck.g + 10},${wreck.b + 5},0.95)`;
      dc.fill();
      dc.strokeStyle = `rgba(${wreck.r - 6},${wreck.g - 4},${wreck.b - 2},0.95)`;
      dc.lineWidth = 4;
      dc.beginPath();
      dc.moveTo(-6, 4);
      dc.lineTo(-42, 42);
      dc.stroke();
      dc.restore();
    }

    // ── 合并细节层（alpha 通道保持深度不被覆盖）
    const dd = dc.getImageData(0, 0, w, h).data;
    for (let i = 0; i < data.length; i += 4) {
      const a = dd[i + 3] / 255;
      if (a > 0.004) {
        const ia = 1 - a;
        data[i] = data[i] * ia + dd[i] * a;
        data[i + 1] = data[i + 1] * ia + dd[i + 1] * a;
        data[i + 2] = data[i + 2] * ia + dd[i + 2] * a;
      }
    }

    ctx.putImageData(img, 0, 0);
    this.canvas = cv;
    this.width = w;
    this.height = h;
    this._bs = null;
  }

  build() {
    this.beginBuild();
    while (!this.stepBuild(1 << 30)) { /* run */ }
    this.finishBuild();
  }
}

function hexToRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
}

// 焦散贴图：一次性生成 256×256 可平铺的细胞边界光网（之后 shader 只做 2 次采样）
// 避免逐像素 voronoi 在移动端软件光栅上把帧率打崩
export function buildCausticTile(size = 256, cells = 6) {
  const cv = tt.createCanvas();
  cv.width = size; cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const R = cells;
  const pts = [];
  for (let y = 0; y < R; y++) {
    for (let x = 0; x < R; x++) {
      pts.push({
        x: x + 0.15 + 0.7 * hash2(x, y),
        y: y + 0.15 + 0.7 * hash2(x + 7, y + 3),
      });
    }
  }
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const u = (px / size) * R, v = (py / size) * R;
      let d1 = 9, d2 = 9;
      for (let k = 0; k < pts.length; k++) {
        let dx = Math.abs(u - pts[k].x); dx = Math.min(dx, R - dx);
        let dy = Math.abs(v - pts[k].y); dy = Math.min(dy, R - dy);
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
      let a = 1 - Math.min(1, (d2 - d1) / 0.15); // 细线：只留细胞边界的窄带
      a = a * a;
      const i = (py * size + px) * 4;
      data[i] = 255; data[i + 1] = 255; data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

function hash2(x, y) {
  let v = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return (((v ^ (v >>> 16)) >>> 0) % 1000) / 1000;
}
