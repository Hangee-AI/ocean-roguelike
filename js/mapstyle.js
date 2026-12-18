// 地图专属地貌绘制：冰面 / 冰裂 / 渔村 / 浅滩 / 深沟 / 热泉余烬
// 只负责画“这张图长什么样”，不参与碰撞与数值；具体密度由 MapGen 按 low/mid/high 生成。
// 与 game.js 的通用地标（海藻/沉船/珊瑚/灯塔）分开，避免和画面特效线改同一批函数。
import { ART, WARN, hexA as artHexA, inkStroke } from './artstyle.js';

// 与 game.js._rockPath 同一套不规则轮廓：保证冰面/礁石共用碰撞外形
export function rockPath(ctx, rock, k = 1) {
  const sh = rock.shape || [1, 1, 1, 1, 1, 1];
  const n = 10;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const ph = rock.phase || 0;
    const asym = 1 + 0.2 * Math.sin(a * 2 + ph * 1.7) + 0.11 * Math.sin(a * 3 - ph);
    const wob = (sh[i % sh.length] * 0.62 + sh[(i + 2) % sh.length] * 0.38) * asym
      * (0.94 + 0.06 * Math.sin(a * 5 + ph));
    pts.push({
      x: Math.cos(a) * rock.r * k * wob * (rock.sx || 1),
      y: Math.sin(a) * rock.r * k * wob * (rock.sy || 1),
    });
  }
  ctx.beginPath();
  const last = pts[n - 1];
  ctx.moveTo((last.x + pts[0].x) / 2, (last.y + pts[0].y) / 2);
  for (let i = 0; i < n; i++) {
    const cur = pts[i], nxt = pts[(i + 1) % n];
    ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + nxt.x) / 2, (cur.y + nxt.y) / 2);
  }
  ctx.closePath();
}

// 冰裂海峡的浮冰 / 厚冰脊
// 厚冰脊用"多层侧壁 + 顶面 + 雪帽"画出高度：远看是冰崖，不是白色圆点。
export function drawIceRock(ctx, rock, t, h, tier) {
  const low = tier === 'low';
  const r = rock.r;
  const ridge = !!rock.ridge;
  const girth = rock.sx || 1;
  const ph = rock.phase || 0;

  // ① 水下暗部：冰体压在水里，周围一圈深水
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = '#021019';
  ctx.beginPath();
  ctx.ellipse(r * 0.16, r * 0.22, r * 1.30 * girth, r * 1.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ② 水线：深墨青边，把冰从深水里切出来
  ctx.globalAlpha = 1;
  rockPath(ctx, rock, 1.08);
  ctx.fillStyle = '#0B2530';
  ctx.fill();

  // ③ 侧壁：平涂错层叠（暗蓝 / 冰蓝 / 浅冰），层数=高度感（冰脊更厚）
  const layers = low ? 2 : ridge ? 4 : 3;
  const sideCols = ['#14303A', '#274C58', '#3F727C', '#86AEB6'];
  for (let i = layers; i >= 1; i--) {
    const k = 1 - i * 0.075;
    ctx.save();
    ctx.translate(r * 0.055 * i, r * 0.05 * i);
    rockPath(ctx, rock, 0.98 * k);
    ctx.fillStyle = sideCols[Math.min(sideCols.length - 1, layers - i)] || '#6E9EAC';
    ctx.fill();
    inkStroke(ctx, 1.6, artHexA(ART.ink, 0.75));
    ctx.restore();
  }

  // ④ 顶面（受光）：偏左上，平涂浅冰 + 粗墨线勾边
  ctx.save();
  ctx.translate(-r * 0.10, -r * 0.14);
  rockPath(ctx, rock, ridge ? 0.74 : 0.68);
  ctx.fillStyle = '#B8D2D4';
  ctx.fill();
  inkStroke(ctx, 3.0, ART.ink);
  // 顶面受光块（左上）
  rockPath(ctx, rock, ridge ? 0.56 : 0.48);
  ctx.fillStyle = '#E4ECE2';
  ctx.fill();
  ctx.restore();

  // ⑤ 冰裂纹：墨蓝折线（撞冰反馈），按受击次数加裂
  ctx.save();
  rockPath(ctx, rock, 0.99);
  ctx.clip();
  const hits = rock.hits || 0;
  const crackN = 3 + Math.min(4, hits * 2);
  ctx.strokeStyle = artHexA(ART.tide, 0.85);
  ctx.lineWidth = Math.max(1.6, r * 0.045);
  for (let i = 0; i < crackN; i++) {
    const a = ph + i * 1.7;
    const r0 = r * (0.10 + (i % 3) * 0.08);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a + 0.4) * r0 * 2.1, Math.sin(a + 0.4) * r0 * 2.1);
    ctx.lineTo(Math.cos(a + 0.12) * r0 * 2.9, Math.sin(a + 0.12) * r0 * 2.9);
    ctx.stroke();
  }
  if (ridge) {
    // 冰脊棱线：纸色长折光，强调"整条冰墙"
    ctx.strokeStyle = artHexA(ART.paper, 0.78);
    ctx.lineWidth = Math.max(2.0, r * 0.06);
    ctx.beginPath();
    ctx.moveTo(-r * 1.05 * girth, -r * 0.18);
    ctx.quadraticCurveTo(0, -r * 0.5, r * 1.0 * girth, -r * 0.05);
    ctx.stroke();
  }
  // 雪帽/霜斑：两笔纸白块
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = ART.paper;
  const caps = ridge ? 3 : 2;
  for (let i = 0; i < caps; i++) {
    const a = ph * 1.7 + i * 1.9;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * r * 0.4 * girth, Math.sin(a) * r * 0.3,
      r * (0.22 + (i % 3) * 0.05), r * (0.10 + (i % 2) * 0.04), a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // ⑥ 外轮廓墨线 + 左上受光边
  rockPath(ctx, rock, 0.99);
  ctx.globalAlpha = 1;
  inkStroke(ctx, ridge ? 3.6 : 3.1, ART.ink);
  ctx.save();
  rockPath(ctx, rock, 0.99);
  ctx.clip();
  ctx.strokeStyle = artHexA(ART.paperLight, 0.78);
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(-r * 0.12, -r * 0.14, r * 0.94, Math.PI * 0.86, Math.PI * 1.92);
  ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = 0.35;
  rockPath(ctx, rock, 1.08);
  inkStroke(ctx, 2.2, '#1A4A5A');

  // ⑦ 撞冰白沫
  if (h > 0.1) {
    ctx.globalAlpha = 0.34 * Math.min(1, h * 2.2);
    ctx.fillStyle = '#eafaff';
    for (let i = 0; i < 4; i++) {
      const a = t * 0.7 + i * 1.5 + ph;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 1.18 * girth, Math.sin(a) * r * 1.04, 1.3 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // ⑧ 已撞碎：碎冰区（浅色裂片 + 水色，可通行）
  if (rock.sunk) {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = 'rgba(214,240,246,0.55)';
    for (let i = 0; i < 7; i++) {
      const a = ph + i * 0.9;
      const rr = r * (0.5 + (i % 4) * 0.25);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.8);
      ctx.lineTo(Math.cos(a + 0.5) * rr * 1.15, Math.sin(a + 0.5) * rr * 0.9);
      ctx.lineTo(Math.cos(a + 0.2) * rr * 1.3, Math.sin(a + 0.2) * rr * 0.6);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// 冰裂：水面上的分叉裂缝，给“这是冰海不是礁湖”的第一眼证据
export function drawIceCrack(ctx, x, y, L, t) {
  const pts = L.pts;
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(L.a || 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pulse = 0.5 + 0.12 * Math.sin(t * 0.9 + (L.phase || 0));
  // 暗缝
  ctx.globalAlpha = 0.42;
  ctx.strokeStyle = '#031018';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  // 冰晶高光：先铺一层宽冷光，保证 1280 总览下也读得出裂缝
  ctx.globalAlpha = pulse * 0.22;
  ctx.strokeStyle = ART.paper;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  ctx.globalAlpha = Math.min(0.85, pulse + 0.1);
  ctx.strokeStyle = ART.paperLight;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  // 分叉
  ctx.globalAlpha = pulse * 0.8;
  ctx.lineWidth = 1.6;
  for (const b of L.branches || []) {
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
  }
  ctx.restore();
}

// 渔村高脚屋：暖色窗光 + 木桩 + 茅草顶，和礁石/沉船剪影完全不同
export function drawHut(ctx, x, y, L, t, tier, images) {
  const s = L.scale || 1;
  const ph = L.phase || 0;
  const low = tier === 'low';
  // Meowa 成品贴图优先；加载失败时退回矢量绘制
  const tex = images && images.get('hut');
  if (tex) {
    ctx.save();
    const bob = Math.sin(t * 0.8 + ph) * 0.7;
    const h = 72 * s;
    const w = h * (tex.width / tex.height);
    const ay = y + bob;
    const top = ay - h * 0.62;
    // ① 水下投影：光在左上，影子偏右下
    ctx.globalAlpha = L.burnt ? 0.2 : 0.28;
    ctx.fillStyle = '#04141a';
    ctx.beginPath();
    ctx.ellipse(x + 5 * s, ay + 13 * s, w * 0.54, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // ② 桩基在水下的虚影
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#020c10';
    ctx.fillRect(x - w * 0.3, ay + 4 * s, w * 0.11, 14 * s);
    ctx.fillRect(x + w * 0.19, ay + 4 * s, w * 0.11, 14 * s);
    // ③ 贴图本体：屋顶朝上、桩尖沉进水里（先垫一圈柔和暖光/墨边，暗海里读得出屋子轮廓）
    ctx.globalAlpha = 1;
    ctx.drawImage(tex, x - w / 2, top, w, h);
    // ④ 烧毁：屋顶压暗
    if (L.burnt) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#20150e';
      ctx.beginPath();
      ctx.ellipse(x, top + h * 0.32, w * 0.4, h * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // ⑤ 暖灯：灯金四芒刻线（不画圆形光晕，避免和预警圈混淆）
    if (!L.burnt) {
      const pulse = 0.6 + 0.3 * Math.sin(t * 2.1 + ph);
      const ly = top + h * 0.66;
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.3 * pulse;
      ctx.strokeStyle = ART.amberLight;
      ctx.lineWidth = Math.max(1.2, 1.6 * s);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + (i % 2 ? 0.35 : -0.2);
        const r0 = 3.2 * s, r1 = (9 + 3 * pulse) * s;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r0, ly + Math.sin(a) * r0);
        ctx.lineTo(x + Math.cos(a) * r1, ly + Math.sin(a) * r1);
        ctx.stroke();
      }
      ctx.fillStyle = ART.paperLight;
      ctx.beginPath(); ctx.arc(x, ly, 2.0 * s, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // ⑥ 被点燃：火舌 + 浓烟（机制不变，火焰贴在贴图屋顶上）
    if (L.burning > 0 || L.burnt) {
      const fireK = L.burning > 0 ? Math.min(1, L.burning / 1.2 + 0.35) : 0;
      if (fireK > 0) {
        const cy = top + h * 0.3;
        for (let i = 0; i < 3; i++) {
          const flick = Math.sin(t * 11 + i * 2.1 + ph) * 2.4;
          ctx.globalAlpha = (0.85 - i * 0.18) * fireK;
          ctx.fillStyle = i === 0 ? WARN.dangerDeep : i === 1 ? WARN.danger : WARN.hatch;
          ctx.beginPath();
          ctx.moveTo(x + (-12 + i * 5) * s, cy + 8 * s);
          ctx.quadraticCurveTo(x + (-6 + i * 5 + flick) * s, cy - 10 * s, x + (-1 + i * 5) * s, cy - 19 * s);
          ctx.quadraticCurveTo(x + (4 + i * 5 + flick) * s, cy - 9 * s, x + (9 + i * 5) * s, cy + 8 * s);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 0.2;
        ctx.strokeStyle = '#3a3630';
        ctx.lineWidth = 2 * s;
        for (let i = 0; i < 3; i++) {
          const k = (t * 0.42 + i * 0.3) % 1;
          ctx.beginPath();
          ctx.arc(x + 3 * s + Math.sin(k * 4 + i) * 8 * s, cy - 12 * s - k * 44 * s, (4 + k * 7) * s, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
    return;
  }
  const bob = Math.sin(t * 0.8 + ph) * 0.7;
  ctx.save();
  ctx.translate(x, y + bob);

  // ① 水下投影：光在左上，影子偏右下
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#04141a';
  ctx.beginPath();
  ctx.ellipse(6 * s, 13 * s, 36 * s, 12 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // ② 木桩在水下的虚影：屋子是"种"进水里，不是贴图
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#020c10';
  for (const dx of [-17, -6, 8, 19]) ctx.fillRect((dx - 1.3) * s, 9 * s, 2.6 * s, 13 * s);

  // ③ 木桩：湿痕 + 藤壶，四根桩有粗细差
  const piles = [-17, -6, 8, 19];
  for (let i = 0; i < piles.length; i++) {
    const dx = piles[i];
    const lw = (i % 2 ? 2.6 : 3.2) * s;
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = i % 2 ? '#4a3724' : '#56402a';
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(dx * s, 6 * s);
    ctx.lineTo((dx + 1.2) * s, 20 * s);
    ctx.stroke();
    // 水线以下的湿痕：木桩下半截发黑
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = '#1b2824';
    ctx.lineWidth = lw * 0.85;
    ctx.beginPath();
    ctx.moveTo((dx + 0.7) * s, 12 * s);
    ctx.lineTo((dx + 1.2) * s, 20 * s);
    ctx.stroke();
    // 藤壶
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#c6cab2';
    for (let b = 0; b < 2; b++) {
      ctx.beginPath();
      ctx.arc((dx + 0.5 + b * 0.9) * s, (14.5 + b * 2.1) * s, 0.7 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // ④ 交叉斜撑：四根直桩顶块板会像桌子，加两道撑
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.moveTo(-17 * s, 10 * s);
  ctx.lineTo(8 * s, 4 * s);
  ctx.moveTo(19 * s, 10 * s);
  ctx.lineTo(-6 * s, 4 * s);
  ctx.stroke();

  // ⑤ 平台：厚板 + 板缝 + 前缘受光/厚度
  ctx.globalAlpha = 1;
  const deck = ctx.createLinearGradient(0, 2 * s, 0, 11 * s);
  deck.addColorStop(0, '#7a5a38');
  deck.addColorStop(1, '#4e3822');
  ctx.fillStyle = deck;
  ctx.beginPath();
  ctx.moveTo(-27 * s, 2 * s);
  ctx.lineTo(27 * s, 2 * s);
  ctx.lineTo(22 * s, 10 * s);
  ctx.lineTo(-22 * s, 10 * s);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = '#2e2012';
  ctx.lineWidth = 0.8;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 9 * s, 3 * s);
    ctx.lineTo(i * 7.4 * s, 9.2 * s);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#b08a58';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-26 * s, 2.5 * s);
  ctx.lineTo(26 * s, 2.5 * s);
  ctx.stroke();
  // 前缘暗边（板厚）
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#3a2816';
  ctx.beginPath();
  ctx.moveTo(-22 * s, 9 * s);
  ctx.lineTo(22 * s, 9 * s);
  ctx.lineTo(21 * s, 11 * s);
  ctx.lineTo(-21 * s, 11 * s);
  ctx.closePath();
  ctx.fill();

  // ⑥ 屋身：竖向板条 + 横梁；左亮右暗（主光左上）
  const wallG = ctx.createLinearGradient(-20 * s, 0, 20 * s, 0);
  wallG.addColorStop(0, low ? '#957149' : '#a17c50');
  wallG.addColorStop(0.55, low ? '#7d5e3a' : '#8a6a42');
  wallG.addColorStop(1, '#583f27');
  ctx.globalAlpha = 1;
  ctx.fillStyle = wallG;
  ctx.beginPath();
  ctx.moveTo(-18 * s, -14 * s);
  ctx.lineTo(18 * s, -14 * s);
  ctx.lineTo(20 * s, 3 * s);
  ctx.lineTo(-20 * s, 3 * s);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  // 板条竖缝
  ctx.globalAlpha = 0.36;
  ctx.strokeStyle = '#3c2a18';
  ctx.lineWidth = 0.8;
  const seams = low ? 4 : 8;
  for (let i = -seams; i <= seams; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 2.3 * s, -14 * s);
    ctx.lineTo(i * 2.55 * s, 3 * s);
    ctx.stroke();
  }
  // 横梁
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#4a3420';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(-19 * s, -4.5 * s);
  ctx.lineTo(19.5 * s, -4.5 * s);
  ctx.stroke();
  // 屋檐投在墙上的暗带
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = '#2a1a0e';
  ctx.fillRect(-22 * s, -14 * s, 44 * s, 4.2 * s);
  ctx.restore();

  // 角柱：把墙从"一块板"变成"有骨架的棚屋"
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#4a3420';
  ctx.fillRect(-19 * s, -14 * s, 2.2 * s, 17 * s);
  ctx.fillRect(17.4 * s, -14 * s, 2.2 * s, 17 * s);

  // ⑦ 门：暗门板 + 门缝暖光
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = '#38260f';
  ctx.fillRect(6.5 * s, -11 * s, 7.5 * s, 14 * s);
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#1c1208';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(6.5 * s, -11 * s, 7.5 * s, 14 * s);
  ctx.beginPath();
  ctx.moveTo(10.2 * s, -11 * s);
  ctx.lineTo(10.2 * s, 3 * s);
  ctx.stroke();
  // 门把手
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = '#b99a62';
  ctx.beginPath();
  ctx.arc(12.2 * s, -3.4 * s, 0.9 * s, 0, Math.PI * 2);
  ctx.fill();

  // ⑧ 暖窗：四格窗棂，烧毁后变黑洞
  const lit = 0.55 + 0.35 * Math.sin(t * 2.1 + ph);
  if (!L.burnt) {
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = `rgba(255,214,132,${(0.55 + 0.4 * lit).toFixed(3)})`;
    ctx.fillRect(-11 * s, -10.5 * s, 9 * s, 7 * s);
    // 灯金窗棱洒光：四道短刻线 + 平台暖斑，不用圆形径向光晕
    ctx.globalAlpha = 0.45 + 0.25 * lit;
    ctx.strokeStyle = ART.amberLight;
    ctx.lineWidth = Math.max(1.0, 1.3 * s);
    for (let i = 0; i < 4; i++) {
      const a = -0.4 + i * 0.72;
      ctx.beginPath();
      ctx.moveTo((-6.5 + Math.cos(a) * 8) * s, (-7 + Math.sin(a) * 6) * s);
      ctx.lineTo((-6.5 + Math.cos(a) * (16 + 3 * lit)) * s, (-7 + Math.sin(a) * (12 + 2 * lit)) * s);
      ctx.stroke();
    }
    // 窗光洒到平台上的暖斑
    ctx.globalAlpha = 0.16 + 0.06 * lit;
    ctx.beginPath();
    ctx.ellipse(-6 * s, 7 * s, 13 * s, 3.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // 窗棂
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#4a3420';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(-11 * s, -10.5 * s, 9 * s, 7 * s);
    ctx.beginPath();
    ctx.moveTo(-6.5 * s, -10.5 * s);
    ctx.lineTo(-6.5 * s, -3.5 * s);
    ctx.moveTo(-11 * s, -7 * s);
    ctx.lineTo(-2 * s, -7 * s);
    ctx.stroke();
  } else {
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#0c0805';
    ctx.fillRect(-11 * s, -10.5 * s, 9 * s, 7 * s);
  }

  // ⑨ 檐下提灯：渔村晚上的第二盏"活着的灯"
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = '#2a1c10';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(14 * s, -13 * s);
  ctx.lineTo(14 * s, -17.5 * s);
  ctx.stroke();
  if (!L.burnt) {
    const lamp = 0.6 + 0.3 * Math.sin(t * 2.6 + ph * 1.7);
    ctx.globalAlpha = 0.55 + 0.3 * lamp;
    ctx.strokeStyle = ART.amberLight;
    ctx.lineWidth = 1.2 * s;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo((14 + Math.cos(a) * 3.6) * s, (-19 + Math.sin(a) * 3.6) * s);
      ctx.lineTo((14 + Math.cos(a) * 8.5) * s, (-19 + Math.sin(a) * 8.5) * s);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = `rgba(255,222,150,${(0.55 + 0.35 * lamp).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(14 * s, -19 * s, 1.8 * s, 2.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = '#3a2816';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(12.4 * s, -21 * s);
    ctx.lineTo(15.6 * s, -21 * s);
    ctx.stroke();
  }

  // ⑩ 茅草顶：下层暗檐 + 上层草面 + 草束纹理 + 屋脊
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#8a6a38';
  ctx.beginPath();
  ctx.moveTo(-23.5 * s, -12.5 * s);
  ctx.quadraticCurveTo(-6 * s, -30.5 * s, 0, -31.5 * s);
  ctx.quadraticCurveTo(8 * s, -30.5 * s, 23.5 * s, -12.5 * s);
  ctx.lineTo(14 * s, -10.5 * s);
  ctx.quadraticCurveTo(0, -24 * s, -14 * s, -10.5 * s);
  ctx.closePath();
  ctx.fill();
  // 上层草面（左上受光）
  const roofG = ctx.createLinearGradient(-18 * s, -30 * s, 18 * s, -12 * s);
  roofG.addColorStop(0, '#cdae6e');
  roofG.addColorStop(0.55, low ? '#b0925a' : '#bfa061');
  roofG.addColorStop(1, '#8f7442');
  ctx.fillStyle = roofG;
  ctx.beginPath();
  ctx.moveTo(-22 * s, -13.5 * s);
  ctx.quadraticCurveTo(-6 * s, -29.5 * s, 0, -30.5 * s);
  ctx.quadraticCurveTo(8 * s, -29.5 * s, 22 * s, -13.5 * s);
  ctx.lineTo(15 * s, -12 * s);
  ctx.quadraticCurveTo(0, -22.5 * s, -15 * s, -12 * s);
  ctx.closePath();
  ctx.fill();
  // 草束：沿坡向的短弧线，密一点才像茅草不是塑料片
  ctx.globalAlpha = 0.32;
  ctx.strokeStyle = '#e2c488';
  ctx.lineWidth = 0.8;
  const strawN = low ? 6 : 13;
  for (let i = 0; i < strawN; i++) {
    const k = (i + 0.5) / strawN;
    const bx = -19 * s + k * 38 * s;
    const by = -13 * s - Math.sin(k * Math.PI) * 15.5 * s;
    ctx.beginPath();
    ctx.moveTo(bx, by + 1.5 * s);
    ctx.quadraticCurveTo(bx - 2 * s, by - 3.5 * s, bx - 1 * s, by - 7.5 * s);
    ctx.stroke();
  }
  // 檐口暗边
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = 'rgba(90,66,34,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-22 * s, -13.5 * s);
  ctx.quadraticCurveTo(0, -24.6 * s, 22 * s, -13.5 * s);
  ctx.stroke();
  // 屋脊：一道受光草脊 + 两端压暗
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = '#e6c98e';
  ctx.lineWidth = 1.8 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3.5 * s, -29.5 * s);
  ctx.quadraticCurveTo(0, -31.2 * s, 4 * s, -29.3 * s);
  ctx.stroke();
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = '#6e5326';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-23 * s, -12.8 * s);
  ctx.lineTo(-15 * s, -11 * s);
  ctx.moveTo(23 * s, -12.8 * s);
  ctx.lineTo(15 * s, -11 * s);
  ctx.stroke();

  // ⑪ 炊烟：从屋顶左侧的烟囱位置升起
  if (!low && !L.burnt) {
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#d8e2e0';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.2 + i * 0.28 + ph * 0.1) % 1;
      ctx.beginPath();
      ctx.arc(5 * s + Math.sin(k * 5 + i) * 5 * s, -31 * s - k * 26 * s, (3 + k * 5) * s, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // 被点燃：火舌 + 浓烟 + 焦黑屋身（机制：炮弹打中渔屋后燃烧，烧完掉补给）
  if (L.burning > 0 || L.burnt) {
    const fireK = L.burning > 0 ? Math.min(1, L.burning / 1.2 + 0.35) : 0;
    if (L.burnt) {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#2a1c12';
      ctx.beginPath();
      ctx.moveTo(-18 * s, -14 * s);
      ctx.lineTo(18 * s, -14 * s);
      ctx.lineTo(20 * s, 4 * s);
      ctx.lineTo(-20 * s, 4 * s);
      ctx.closePath();
      ctx.fill();
    }
    if (fireK > 0) {
      // 火舌：三层由大到小，带随机摆动（去圆形火光晕）
      for (let i = 0; i < 3; i++) {
        const flick = Math.sin(t * 11 + i * 2.1 + ph) * 3 * s;
        ctx.globalAlpha = (0.85 - i * 0.18) * fireK;
        ctx.fillStyle = i === 0 ? WARN.dangerDeep : i === 1 ? WARN.danger : WARN.hatch;
        ctx.beginPath();
        ctx.moveTo((-12 + i * 7) * s, -10 * s);
        ctx.quadraticCurveTo((-6 + i * 7 + flick) * s, (-26 - i * 6) * s, (0 + i * 7) * s, (-34 - i * 7) * s);
        ctx.quadraticCurveTo((8 + i * 7 + flick) * s, (-24 - i * 5) * s, (14 + i * 7) * s, -10 * s);
        ctx.closePath();
        ctx.fill();
      }
      // 浓烟
      ctx.globalAlpha = 0.20;
      ctx.strokeStyle = '#3a3630';
      ctx.lineWidth = 2.2 * s;
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.42 + i * 0.3) % 1;
        ctx.beginPath();
        ctx.arc(4 * s + Math.sin(k * 4 + i) * 9 * s, -38 * s - k * 54 * s, (4 + k * 8) * s, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// 渔网架：两根桩 + 下垂网面 + 浮子，浅滩的“生产”符号
export function drawNet(ctx, x, y, L, t, images) {
  const s = L.scale || 1;
  const ph = L.phase || 0;
  // Meowa 成品网架优先；加载失败时退回矢量网
  const tex = images && images.get('netRack');
  if (tex) {
    ctx.save();
    ctx.translate(x, y);
    // 水下投影：世界对齐，不随网架旋转
    ctx.globalAlpha = 0.26;
    ctx.fillStyle = '#04140f';
    ctx.beginPath();
    ctx.ellipse(3 * s, 8 * s, 30 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // 网架随浪轻摆
    const sway = Math.sin(t * 1.2 + ph) * 0.018;
    ctx.rotate((L.a || 0) + sway);
    const w = 62 * s;
    const h = w * (tex.height / tex.width);
    ctx.globalAlpha = 1;
    ctx.drawImage(tex, -w / 2, -h * 0.55, w, h);
    // 桩脚水线泡沫
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '#d8eef0';
    ctx.lineWidth = 1.3 * s;
    for (const dx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(dx * w * 0.36, h * 0.36, w * 0.14, 3 * s, 0, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  const sway = Math.sin(t * 1.2 + ph) * 2.2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(L.a || 0);
  // 水下投影
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#04140f';
  ctx.beginPath();
  ctx.ellipse(3 * s, 9 * s, 31 * s, 10 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // 两根桩：上段干木、下段湿木，桩顶缠绳
  for (const dx of [-26, 26]) {
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = '#5a4328';
    ctx.lineWidth = Math.max(1.4, 2.8 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(dx * s, -15 * s);
    ctx.lineTo((dx + 2) * s, 12 * s);
    ctx.stroke();
    // 湿痕
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = '#25352c';
    ctx.lineWidth = Math.max(1, 2.2 * s);
    ctx.beginPath();
    ctx.moveTo((dx + 1.1) * s, 4 * s);
    ctx.lineTo((dx + 2) * s, 12 * s);
    ctx.stroke();
    // 桩顶缠绳（两圈）
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = '#8a7448';
    ctx.lineWidth = 1;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.moveTo((dx - 3) * s, (-15 + k * 2.2) * s);
      ctx.lineTo((dx + 3) * s, (-14.4 + k * 2.2) * s);
      ctx.stroke();
    }
  }

  // 网面上缘的横绳（随浪轻摆）
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = '#7c6a48';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-26 * s, -15 * s);
  ctx.quadraticCurveTo(0, -12.5 * s + sway, 26 * s, -15 * s);
  ctx.stroke();

  // 网面：上缘、下缘各自下垂，中间三道横网线
  const topY = (u) => -15 * s + 1.0 * s * (1 - u * u);
  const botY = (u) => 6 * s + sway * 0.5 * (1 - u * u);
  const nx = (u) => u * 24 * s;
  const netLine = (u0, u1, yFn) => {
    ctx.beginPath();
    ctx.moveTo(nx(u0), yFn(u0));
    ctx.quadraticCurveTo(0, yFn(0) + (yFn === topY ? 1 : 2) * s, nx(u1), yFn(u1));
    ctx.stroke();
  };
  ctx.globalAlpha = 0.58;
  ctx.strokeStyle = '#8fb8ae';
  ctx.lineWidth = Math.max(0.8, 1.1 * s);
  netLine(-1, 1, topY);
  netLine(-1, 1, botY);
  // 横网线：按上下缘插值，跟着一起垂
  for (let j = 1; j <= 3; j++) {
    const k = j / 4;
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const u = -1 + (i / 12) * 2;
      const yy = topY(u) + (botY(u) - topY(u)) * k;
      const xx = nx(u);
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
  }
  // 竖网线：从网口垂到网兜，越靠边越斜
  for (let i = -3; i <= 3; i++) {
    const u = i / 3;
    ctx.beginPath();
    ctx.moveTo(nx(u), topY(u));
    ctx.quadraticCurveTo(nx(u * 0.82), (topY(u) + botY(u)) * 0.5, nx(u * 0.7), botY(u * 0.72));
    ctx.stroke();
  }
  // 网结：交叉点的小亮点，近看像真网目
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#b8d0c4';
  for (let i = -2; i <= 2; i++) {
    for (let j = 1; j <= 2; j++) {
      const u = i / 2.2;
      const k = j / 3;
      const uu = u * (1 - k * 0.3);
      const xx = nx(uu);
      const yy = topY(u) + (botY(u) - topY(u)) * k;
      ctx.beginPath();
      ctx.arc(xx, yy, 0.9 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 浮子：上缘的木浮球 + 每颗一点高光
  ctx.globalAlpha = 0.92;
  for (let i = -2; i <= 2; i++) {
    const u = i / 2.4;
    const fx = nx(u);
    const fy = topY(u) - 1.6 * s;
    ctx.fillStyle = i % 2 ? '#c8a86a' : '#d8b070';
    ctx.beginPath();
    ctx.arc(fx, fy, 1.9 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#f0dcae';
    ctx.beginPath();
    ctx.arc(fx - 0.6 * s, fy - 0.6 * s, 0.7 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.92;
  }

  // 网兜底部的压网石：告诉玩家这网是沉在水里的
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#6c7568';
  for (const dx of [-10, 11]) {
    ctx.beginPath();
    ctx.ellipse(dx * s, (6 + sway * 0.4) * s, 2.6 * s, 1.8 * s, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // 挂住的一缕海草
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = 'rgba(52,102,76,0.9)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-18 * s, 4 * s);
  ctx.quadraticCurveTo(-21 * s, 10 * s, -18 * s, 15 * s);
  ctx.stroke();
  ctx.restore();
}

// 系泊小渔船：完整船体 + 桅灯，区别于半沉残骸
export function drawBoat(ctx, x, y, L, t, images) {
  const s = L.scale || 1;
  const ph = L.phase || 0;
  const bob = Math.sin(t * 1.1 + ph) * 1.4;
  // Meowa 成品小木船优先；加载失败时退回矢量小船
  const tex = images && images.get('boatRow');
  if (tex) {
    ctx.save();
    ctx.translate(x, y + bob);
    // 投影：世界对齐
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = '#04140f';
    ctx.beginPath();
    ctx.ellipse(1 * s, 8 * s, 28 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // 贴图船头朝上，转 90° 对齐原来的 +x 船头
    ctx.rotate((L.a || 0) + Math.PI * 0.5);
    const len = 50 * s;
    const wid = len * (tex.width / tex.height);
    ctx.globalAlpha = 1;
    ctx.drawImage(tex, -wid / 2, -len / 2, wid, len);
    // 船尾灯：灯金四芒信标（无圆形光晕）
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + ph);
    const ly = len * 0.34;
    ctx.globalAlpha = 0.5 + 0.3 * pulse;
    ctx.strokeStyle = ART.amberLight;
    ctx.lineWidth = 1.3 * s;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 2.4 * s, ly + Math.sin(a) * 2.4 * s);
      ctx.lineTo(Math.cos(a) * (6 + 2 * pulse) * s, ly + Math.sin(a) * (6 + 2 * pulse) * s);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = `rgba(255,226,158,${(0.55 + 0.35 * pulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, ly, 1.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(L.a || 0);
  ctx.globalAlpha = 0.26;
  ctx.fillStyle = '#04140f';
  ctx.beginPath();
  ctx.ellipse(0, 8 * s, 26 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // 船体
  ctx.globalAlpha = 0.96;
  ctx.fillStyle = '#7d5630';
  ctx.beginPath();
  ctx.moveTo(-24 * s, -1 * s);
  ctx.quadraticCurveTo(-8 * s, -9 * s, 12 * s, -6 * s);
  ctx.lineTo(24 * s, -1 * s);
  ctx.quadraticCurveTo(10 * s, 7 * s, -14 * s, 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2a1a0e';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // 船舷
  ctx.strokeStyle = 'rgba(220,190,140,0.7)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-20 * s, -1 * s);
  ctx.quadraticCurveTo(-4 * s, -6 * s, 20 * s, -2 * s);
  ctx.stroke();
  // 桅杆 + 灯
  ctx.strokeStyle = '#3a2a18';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(2 * s, -5 * s);
  ctx.lineTo(2 * s, -26 * s);
  ctx.stroke();
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + ph);
  ctx.globalAlpha = 0.5 + 0.3 * pulse;
  ctx.strokeStyle = ART.amberLight;
  ctx.lineWidth = 1.3 * s;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(2 * s + Math.cos(a) * 2.6 * s, -27 * s + Math.sin(a) * 2.6 * s);
    ctx.lineTo(2 * s + Math.cos(a) * (6.4 + 2 * pulse) * s, -27 * s + Math.sin(a) * (6.4 + 2 * pulse) * s);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgba(255,226,158,${(0.6 + 0.35 * pulse).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(2 * s, -27 * s, 1.8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 浅滩沙洲：只做水色/亮度，不挡路；让渔村周围读成“能搁浅的浅水”
export function drawShoal(ctx, x, y, L, t) {
  const r = L.r || 70;
  const ph = L.phase || 0;
  ctx.save();
  ctx.translate(x, y);

  // 不规则沙洲轮廓：正圆会露馅，用相位扰动出滩形
  const n = 9;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + 0.12 * Math.sin(a * 3 + ph * 2.3) + 0.07 * Math.sin(a * 5 - ph);
    pts.push({ x: Math.cos(a) * r * k, y: Math.sin(a) * r * 0.72 * k });
  }
  const g = ctx.createRadialGradient(-r * 0.14, -r * 0.12, r * 0.08, 0, 0, r * 1.05);
  g.addColorStop(0, 'rgba(170,156,112,0.36)');
  g.addColorStop(0.55, 'rgba(132,124,90,0.22)');
  g.addColorStop(1, 'rgba(100,104,80,0.05)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo((pts[n - 1].x + pts[0].x) / 2, (pts[n - 1].y + pts[0].y) / 2);
  for (let i = 0; i < n; i++) {
    const c = pts[i], nx = pts[(i + 1) % n];
    ctx.quadraticCurveTo(c.x, c.y, (c.x + nx.x) / 2, (c.y + nx.y) / 2);
  }
  ctx.closePath();
  ctx.fill();
  // 滩缘：墨线圈出沙洲轮廓（绘本里的一块暖沙）
  ctx.globalAlpha = 0.72;
  inkStroke(ctx, 2.4, artHexA(ART.ink, 0.8));
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = artHexA(ART.paperLight, 0.65);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(-r * 0.08, -r * 0.12, r * 0.62, r * 0.38, 0, Math.PI * 1.02, Math.PI * 1.78);
  ctx.stroke();

  // 沙纹：纸色短弧，三档粗细
  for (let i = 0; i < 3; i++) {
    const rr = r * (0.3 + i * 0.2);
    ctx.globalAlpha = 0.28 - i * 0.05;
    ctx.strokeStyle = ART.paper;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, rr, rr * 0.7, 0, 0.2 + i * 0.25, Math.PI * 1.1 + i * 0.3);
    ctx.stroke();
  }

  // 滩上的碎石/贝壳：位置由相位推导，保持每帧稳定
  for (let i = 0; i < 7; i++) {
    const a = ph * 3.1 + i * 2.399;
    const rr = r * (0.16 + ((i * 0.23) % 0.6));
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr * 0.68;
    const sz = 1.3 + (i % 3) * 0.7;
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = i % 3 === 0 ? ART.paper : ART.slateLight;
    ctx.beginPath();
    ctx.ellipse(px, py, sz, sz * 0.68, a, 0, Math.PI * 2);
    ctx.fill();
  }

  // 两道浅水波纹，提示“这里水浅”
  ctx.globalAlpha = 0.2;
  ctx.strokeStyle = ART.paper;
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.14 + i * 0.5 + ph * 0.1) % 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * (0.3 + k * 0.62), r * (0.2 + k * 0.45), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// 深沟余烬：裂谷边缘的热源点，给“海沟在呼吸”的微动
export function drawEmber(ctx, x, y, L, t) {
  const ph = L.phase || 0;
  const pulse = 0.45 + 0.35 * Math.sin(t * 1.7 + ph);
  ctx.save();
  ctx.translate(x, y);
  // 热源用四道短刻线表示（不用圆形光晕，不与预警圈混淆）
  ctx.globalAlpha = 0.45 + 0.25 * pulse;
  ctx.strokeStyle = ART.amber;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
    ctx.lineTo(Math.cos(a) * (13 + 3 * pulse), Math.sin(a) * (13 + 3 * pulse));
    ctx.stroke();
  }
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#3A2418';
  ctx.beginPath();
  ctx.ellipse(0, 2, 9, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  inkStroke(ctx, 1.8, ART.ink);
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = ART.amber;
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  inkStroke(ctx, 1.4, ART.ink);
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = ART.amberLight;
  ctx.beginPath();
  ctx.arc(-0.8, -0.8, 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = ART.coralLight;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.3 + i * 0.33 + ph) % 1;
    ctx.beginPath();
    ctx.arc(Math.sin(k * 6 + i) * 4, -k * 22, 1 + k, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// 深渊裂谷：环绕中心的同心断崖，压暗 + 折线岩壁 + 少量冷光，读成“深沟”而不是普通深水
export function drawTrench(ctx, cam, T, t, tier) {
  const x = T.x - cam.x, y = T.y - cam.y;
  if (x < -T.r1 || x > cam.viewW + T.r1 || y < -T.r1 || y > cam.viewH + T.r1) return;
  const low = tier === 'low';
  ctx.save();
  ctx.translate(x, y);
  // 外围压暗：裂谷把光吸进去
  const g = ctx.createRadialGradient(0, 0, T.r0 * 0.5, 0, 0, T.r1);
  g.addColorStop(0, 'rgba(1,4,10,0.52)');
  g.addColorStop(0.62, 'rgba(2,8,14,0.30)');
  g.addColorStop(1, 'rgba(4,12,18,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, T.r1, 0, Math.PI * 2);
  ctx.fill();

  const rings = T.rings || [];
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    const pts = ring.pts;
    if (!pts || pts.length < 3) continue;
    // 岩壁阴影
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
    ctx.closePath();
    ctx.globalAlpha = 0.16 + i * 0.05;
    ctx.fillStyle = i % 2 ? '#02070c' : '#01050a';
    ctx.fill();
    // 裂谷边缘冷光：只在迎光侧亮
    ctx.globalAlpha = (0.16 + 0.05 * Math.sin(t * 0.8 + i)) * (low ? 0.7 : 1);
    ctx.strokeStyle = i === 0 ? ART.verdig : '#2C5A5C';
    ctx.lineWidth = low ? 2 : 3 - i * 0.4;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
    ctx.stroke();
  }
  // 沟底一点热光，和余烬呼应
  ctx.globalAlpha = 0.12 + 0.05 * Math.sin(t * 1.4);
  ctx.fillStyle = ART.amber;
  ctx.beginPath();
  ctx.arc(0, 0, T.r0 * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}
