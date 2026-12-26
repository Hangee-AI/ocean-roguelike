// P27 子包内置矢量美术：8 武器/8 进化/6 被动/12 敌人/8 遗物/2 船/2 Boss/2 海图。
// 所有图形在运行时用 Canvas 2D 现画并注入 Images 缓存；不引外部文件，不占主包，无水印。
const TAU = Math.PI * 2;
function mk(w, h) {
  try {
    if (typeof document !== 'undefined' && document.createElement) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
    }
  } catch (e) {  }
  try {
    if (typeof tt !== 'undefined' && tt.createCanvas) { const c = tt.createCanvas(); c.width = w; c.height = h; return c; }
  } catch (e) {  }
  return null;
}
function grad(g, x0, y0, x1, y1, stops) {
  try { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [p, c] of stops) q.addColorStop(p, c); return q; } catch (e) { return '#888'; }
}
function rad(g, x, y, r0, r1, stops) {
  try { const q = g.createRadialGradient(x, y, r0, x, y, r1); for (const [p, c] of stops) q.addColorStop(p, c); return q; } catch (e) { return '#888'; }
}
function poly(g, pts, fill, stroke, lw = 2) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
function circ(g, x, y, r, fill, stroke, lw = 2) {
  g.beginPath(); g.arc(x, y, r, 0, TAU);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
function glowDot(g, x, y, r, c) {
  g.save(); const _c7 = c.replace('1)', '0.7)'), _c25 = c.replace('1)', '0.25)'), _c0 = c.replace('1)', '0)'); g.fillStyle = rad(g, x, y, 0, r * 2.6, [[0, _c7], [0.45, _c25], [1, _c0]]); g.beginPath(); g.arc(x, y, r * 2.6, 0, TAU); g.fill(); g.restore();
  circ(g, x, y, r, c, 'rgba(255,255,255,0.85)', 1.2);
}
function label(g, text, x, y, size, color = '#f4ead6') {
  try { g.font = `600 ${size}px "Noto Serif SC", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, x, y); } catch (e) {  }
}

// ── 武器/进化/被动 图标 ──
function weaponIcon(id) {
  const c = mk(96, 96); if (!c) return null; const g = c.getContext('2d');
  g.clearRect(0, 0, 96, 96);
  const bg = rad(g, 48, 48, 2, 46, [[0, 'rgba(28,50,68,0.95)'], [1, 'rgba(6,16,26,0.98)']]);
  circ(g, 48, 48, 44, bg, 'rgba(217,162,92,0.6)', 2);
  const evo = id.startsWith('evo_');
  const base = id.replace(/^evo_/, '').replace(/^branch/, '').toLowerCase();
  const acc = evo ? '#ffe0a0' : '#9fd8ea';
  const line = (pts, col = acc, lw = 3.2) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); };
  if (base.includes('mirrorcannon')) {
    poly(g, [[24, 62], [42, 38], [56, 38], [72, 62], [48, 72]], '#223a50', acc, 2.4);
    line([[46, 40], [46, 20]], '#eaf6ff', 4); glowDot(g, 46, 20, 6, 'rgba(200,240,255,1)');
    line([[68, 46], [84, 46]], 'rgba(200,240,255,0.85)', 2.2); line([[12, 46], [28, 46]], 'rgba(200,240,255,0.85)', 2.2);
    if (evo) { line([[28, 30], [20, 22]], '#ffe0a0', 2); line([[68, 30], [76, 22]], '#ffe0a0', 2); }
  } else if (base.includes('mirrorblade')) {
    g.save(); g.translate(48, 48); g.rotate(-0.5);
    poly(g, [[0, -32], [15, -4], [8, 28], [0, 34], [-8, 28], [-15, -4]], '#bcd8e8', acc, 2.4);
    line([[0, -24], [0, 26]], '#6c8fa8', 2); g.restore();
    circ(g, 48, 48, 20, null, 'rgba(200,240,255,0.45)', 1.6);
    if (evo) { circ(g, 30, 58, 14, null, '#ffe0a0', 2); }
  } else if (base.includes('refractlance')) {
    line([[16, 70], [36, 36], [60, 56], [80, 20]], acc, 3.4);
    poly(g, [[80, 20], [70, 26], [77, 34]], '#eaf6ff', null);
    glowDot(g, 36, 36, 4, 'rgba(200,240,255,1)'); glowDot(g, 60, 56, 4, 'rgba(200,240,255,1)');
    if (evo) { line([[16, 30], [36, 36], [60, 56], [80, 60]], 'rgba(255,224,160,0.85)', 2.2); }
  } else if (base.includes('twincase')) {
    g.strokeStyle = acc; g.lineWidth = 2.5;
    g.strokeRect(16, 30, 18, 36); g.strokeRect(62, 30, 18, 36);
    circ(g, 25, 48, 6, '#bcd8f0', '#eaf6ff', 1.4); circ(g, 71, 48, 6, '#bcd8f0', '#eaf6ff', 1.4);
    line([[34, 48], [62, 48]], 'rgba(200,240,255,0.7)', 2);
    if (evo) { g.strokeRect(10, 24, 26, 48); g.strokeRect(60, 24, 26, 48); }
  } else if (base.includes('moltencannon')) {
    poly(g, [[20, 58], [40, 40], [58, 42], [78, 58], [48, 72]], '#3a2820', '#ff9a50', 2.4);
    line([[48, 42], [48, 18]], '#ffb060', 5); glowDot(g, 48, 18, 7, 'rgba(255,160,80,1)');
    line([[26, 64], [70, 66]], '#ffd080', 2.2);
    if (evo) { line([[34, 44], [30, 26]], '#ffd080', 3); line([[62, 44], [66, 26]], '#ffd080', 3); }
  } else if (base.includes('oilbag')) {
    circ(g, 48, 52, 24, '#2a2a28', '#c8a050', 2.4);
    circ(g, 40, 44, 6, 'rgba(200,160,80,0.5)', null);
    line([[48, 28], [54, 14]], '#c8a050', 3); glowDot(g, 48, 62, 5, 'rgba(255,160,80,1)');
    if (evo) { circ(g, 26, 58, 12, '#222', '#ffb060', 2); circ(g, 70, 58, 12, '#222', '#ffb060', 2); }
  } else if (base.includes('steamcloud')) {
    circ(g, 48, 34, 8, '#d8e8e0', '#8fb0a8', 2); line([[48, 42], [48, 52]], '#c8a050', 2.5);
    circ(g, 30, 58, 14, 'rgba(220,236,232,0.28)', '#bfe0d8', 2); circ(g, 62, 60, 16, 'rgba(220,236,232,0.25)', '#bfe0d8', 2);
    circ(g, 48, 66, 12, 'rgba(220,236,232,0.22)', '#bfe0d8', 2);
    if (evo) { circ(g, 48, 64, 24, null, 'rgba(255,224,160,0.7)', 1.8); }
  } else if (base.includes('emberlamp')) {
    g.beginPath(); g.moveTo(48, 24); g.quadraticCurveTo(70, 48, 48, 72); g.quadraticCurveTo(26, 48, 48, 24); g.fillStyle = '#ffb060'; g.fill(); g.strokeStyle = '#ffe0a0'; g.lineWidth = 2; g.stroke();
    glowDot(g, 48, 48, 6, 'rgba(255,240,190,1)'); line([[36, 76], [60, 76]], '#c8a050', 3);
    if (evo) { glowDot(g, 26, 30, 4, 'rgba(255,220,140,1)'); glowDot(g, 70, 30, 4, 'rgba(255,220,140,1)'); }
  } else if (base.includes('lightning')) {
    poly(g, [[54, 14], [30, 50], [46, 50], [38, 82], [68, 42], [52, 42]], '#b8e0ff', '#eaf6ff', 2.2);
  } else if (base.includes('frostlance')) {
    line([[14, 74], [80, 22]], '#d0e8ff', 4); line([[24, 78], [40, 56]], '#9fd8ea', 2.2); line([[62, 30], [76, 42]], '#9fd8ea', 2.2); glowDot(g, 80, 22, 5, 'rgba(210,240,255,1)');
  } else if (base.includes('whaleoil')) {
    poly(g, [[46, 18], [68, 48], [46, 78], [24, 48]], '#ffb060', '#ffe0a0', 2.4); glowDot(g, 46, 50, 7, 'rgba(255,240,190,1)');
  } else if (base.includes('frost')) {
    for (let k = 0; k < 3; k++) { g.save(); g.translate(48, 48); g.rotate(k * Math.PI / 3); line([[-26, 0], [26, 0]], '#c0ecff', 3); line([[16, 0], [8, -8]], '#c0ecff', 2.4); line([[16, 0], [8, 8]], '#c0ecff', 2.4); g.restore(); }
  } else {
    const nm = { mirrorRes: '镜', refractFocus: '聚', twinEcho: '影', oilTouch: '油', heatCore: '热', ashBell: '烬' }[id] || '镜';
    label(g, nm, 48, 50, 36, acc);
  }
  return c;
}

// ── 敌人图标/立绘 ──
function enemyArt(id) {
  const defs = {
    twinEcho: ['#b8d8ff', 'ray'], prismRay: ['#b0e8ff', 'ray'], mirrorShell: ['#9fc8e8', 'shell'], echoFish: ['#c8c0ff', 'fish'],
    zoneAnchor: ['#a8b8f0', 'fish'], mirrorDart: ['#e0f0ff', 'dart'], oilSac: ['#c8a050', 'blob'], lavaShell: ['#e07050', 'shell'],
    steamWisp: ['#d8e0d8', 'wisp'], ventGuard: ['#e09858', 'crab'], fuseEel: ['#ffd060', 'eel'], slagRoller: ['#ff8848', 'roller'],
  };
  const [col, shape] = defs[id] || ['#9fd8ea', 'fish'];
  const c = mk(144, 144); if (!c) return null; const g = c.getContext('2d');
  g.clearRect(0, 0, 144, 144);
  g.save(); g.translate(72, 72);
  // 水下柔和光晕
  g.fillStyle = rad(g, 0, 0, 4, 60, [[0, col + '55'], [0.5, col + '22'], [1, col + '00']]); g.beginPath(); g.arc(0, 0, 60, 0, TAU); g.fill();
  const body = grad(g, -40, -40, 40, 40, [[0, '#e8eef2'], [0.35, col], [1, '#162028']]);
  if (shape === 'ray') {
    g.beginPath(); g.moveTo(-46, 4); g.quadraticCurveTo(-16, -34, 4, -26); g.quadraticCurveTo(26, -40, 48, -2); g.quadraticCurveTo(24, 26, 0, 14); g.quadraticCurveTo(-22, 30, -46, 4); g.closePath(); g.fillStyle = body; g.fill(); g.strokeStyle = '#eaf6ff'; g.lineWidth = 2; g.stroke();
    g.beginPath(); g.moveTo(0, 14); g.quadraticCurveTo(-4, 42, -22, 52); g.strokeStyle = col; g.lineWidth = 2.6; g.stroke();
    circ(g, -8, -2, 4, '#041018', '#eaf6ff', 1.4); circ(g, 12, -4, 4, '#041018', '#eaf6ff', 1.4);
    if (id === 'twinEcho') { g.globalAlpha = 0.5; g.translate(-18, 6); g.beginPath(); g.moveTo(-38, 0); g.quadraticCurveTo(0, -28, 38, 0); g.quadraticCurveTo(0, 20, -38, 0); g.fillStyle = col; g.fill(); g.globalAlpha = 1; }
    if (id === 'prismRay') { poly(g, [[34, -21], [52, -8], [42, 8], [26, -4]], 'rgba(220,246,255,0.72)', '#ffffff', 1.6); }
  } else if (shape === 'shell') {
    g.save();
    if (id === 'lavaShell') { g.fillStyle = '#35201a'; g.beginPath(); g.ellipse(0, 2, 42, 34, 0, 0, TAU); g.fill(); for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 14, -26); g.lineTo(i * 18, 8); g.lineTo(i * 14 + 8, 30); g.strokeStyle = '#ff8a50'; g.lineWidth = 4; g.stroke(); } }
    else { g.fillStyle = grad(g, -40, -30, 40, 30, [[0, '#e6f4ff'], [0.4, '#8fb8d8'], [1, '#1a2c3a']]); g.beginPath(); g.ellipse(0, 0, 40, 34, 0, 0, TAU); g.fill(); g.strokeStyle = '#e6f4ff'; g.lineWidth = 2; g.stroke(); for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(Math.cos(i * 1.25) * 10, Math.sin(i * 1.25) * 8); g.lineTo(Math.cos(i * 1.25) * 34, Math.sin(i * 1.25) * 28); g.strokeStyle = 'rgba(210,240,255,0.55)'; g.lineWidth = 2; g.stroke(); } }
    for (const sx of [-1, 1]) { for (const sy of [-1, 1]) { g.beginPath(); g.moveTo(sx * 30, sy * 22); g.lineTo(sx * 56, sy * 36); g.strokeStyle = id === 'lavaShell' ? '#ff9858' : '#cfe6f4'; g.lineWidth = 6; g.lineCap = 'round'; g.stroke(); } }
    g.restore();
    circ(g, -14, -20, 4, '#061018'); circ(g, 14, -20, 4, '#061018');
  } else if (shape === 'dart') {
    poly(g, [[-44, 0], [-6, -18], [44, 0], [-6, 18]], body, '#eaf6ff', 2);
    poly(g, [[4, -12], [30, 0], [4, 12]], 'rgba(255,255,255,0.35)', null);
    line(g, [[-38, 0], [-62, 0]], '#b8e8ff', 3); glowDot(g, -10, 0, 4, 'rgba(230,248,255,1)');
  } else if (shape === 'blob') {
    g.beginPath(); g.moveTo(-34, 12); g.quadraticCurveTo(-44, -32, 0, -38); g.quadraticCurveTo(46, -34, 36, 12); g.quadraticCurveTo(24, 40, 0, 34); g.quadraticCurveTo(-24, 42, -34, 12); g.closePath(); g.fillStyle = grad(g, -30, -30, 30, 34, [[0, '#e0c070'], [0.4, '#7a6428'], [1, '#1a1810']]); g.fill(); g.strokeStyle = '#e0c070'; g.lineWidth = 2; g.stroke();
    circ(g, -12, -8, 5, 'rgba(255,230,150,0.7)', null); circ(g, 14, 4, 3, 'rgba(255,230,150,0.55)', null); circ(g, -4, 18, 4, 'rgba(255,230,150,0.5)', null);
    circ(g, -15, -16, 4, '#fff0c0'); circ(g, 15, -16, 4, '#fff0c0');
  } else if (shape === 'wisp') {
    g.globalAlpha = 0.82;
    g.beginPath(); g.moveTo(-30, 20); g.quadraticCurveTo(-48, -18, -12, -36); g.quadraticCurveTo(12, -46, 30, -20); g.quadraticCurveTo(48, 8, 20, 26); g.quadraticCurveTo(0, 42, -30, 20); g.closePath(); g.fillStyle = rad(g, 0, -8, 4, 46, [[0, '#f4faf6'], [0.5, '#b8ccc8'], [1, '#506460']]); g.fill(); g.strokeStyle = '#e8f4f0'; g.lineWidth = 2; g.stroke();
    g.globalAlpha = 1; glowDot(g, -12, -10, 4, 'rgba(255,220,140,1)'); glowDot(g, 12, -10, 4, 'rgba(255,220,140,1)');
  } else if (shape === 'crab') {
    g.beginPath(); g.ellipse(0, 0, 34, 26, 0, 0, TAU); g.fillStyle = body; g.fill(); g.strokeStyle = '#ffd0a0'; g.lineWidth = 2; g.stroke();
    for (const sx of [-1, 1]) { for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(sx * 24, -8 + k * 10); g.lineTo(sx * 52, -16 + k * 15); g.strokeStyle = '#e09858'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke(); } }
    circ(g, -12, -14, 4, '#1a0c06'); circ(g, 12, -14, 4, '#1a0c06');
    g.beginPath(); g.moveTo(0, -24); g.quadraticCurveTo(4, -42, 14, -36); g.strokeStyle = '#ffb060'; g.lineWidth = 4; g.stroke(); glowDot(g, 14, -36, 4, 'rgba(255,180,90,1)');
  } else if (shape === 'eel') {
    g.beginPath(); g.moveTo(-48, 14); g.bezierCurveTo(-30, -26, -8, 28, 12, -8); g.bezierCurveTo(24, -28, 38, -18, 48, -26); g.strokeStyle = '#3a2a1a'; g.lineWidth = 16; g.lineCap = 'round'; g.stroke();
    g.strokeStyle = '#ffd060'; g.lineWidth = 5; g.stroke();
    poly(g, [[40, -36], [58, -22], [42, -14]], '#ffe090', null); glowDot(g, 54, -25, 4, 'rgba(255,230,140,1)'); circ(g, 38, -24, 3, '#1a1008');
  } else if (shape === 'roller') {
    circ(g, 0, 0, 30, grad(g, -24, -24, 24, 24, [[0, '#ffd080'], [0.4, '#ff8848'], [1, '#4a1c10']]), '#ffd0a0', 2.4);
    g.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 1.26; g.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); g.lineTo(Math.cos(a + 0.5) * 27, Math.sin(a + 0.5) * 27); } g.strokeStyle = '#5a2412'; g.lineWidth = 4; g.stroke();
    glowDot(g, -18, -18, 5, 'rgba(255,180,90,1)'); glowDot(g, 16, 8, 4, 'rgba(255,150,70,1)');
  } else {
    // fish default
    g.beginPath(); g.moveTo(-42, 0); g.quadraticCurveTo(-8, -28, 30, -4); g.lineTo(46, -16); g.lineTo(42, 4); g.lineTo(52, 18); g.lineTo(28, 10); g.quadraticCurveTo(-8, 28, -42, 0); g.closePath(); g.fillStyle = body; g.fill(); g.strokeStyle = '#e0f0ff'; g.lineWidth = 2; g.stroke();
    circ(g, -20, -4, 4, '#061018', '#ffffff', 1.2); line(g, [[4, -16], [10, 4]], 'rgba(255,255,255,0.45)', 2);
    if (id === 'echoFish') { circ(g, 8, 0, 22, null, 'rgba(200,192,255,0.5)', 2); }
    if (id === 'zoneAnchor') { poly(g, [[0, -10], [8, 4], [0, 14], [-8, 4]], '#e0e8ff', '#9fb0ff', 1.6); }
  }
  g.restore();
  return c;
}

// ── 遗物图标 ──
function relicIcon(id) {
  const c = mk(96, 96); if (!c) return null; const g = c.getContext('2d');
  circ(g, 48, 48, 42, rad(g, 48, 44, 3, 44, [[0, '#24384a'], [1, '#08131d']]), 'rgba(217,162,92,0.55)', 2);
  if (id === 'mirrorShard') { poly(g, [[34, 20], [66, 28], [54, 70], [26, 58], [40, 48]], '#cfe6f8', '#ffffff', 2); line(g, [[40, 30], [48, 58]], 'rgba(120,160,190,0.8)', 2); }
  else if (id === 'echoPearl') { circ(g, 48, 50, 20, rad(g, 42, 42, 2, 26, [[0, '#ffffff'], [0.5, '#b8c8f0'], [1, '#34446a']]), '#e8f0ff', 2); circ(g, 50, 52, 26, null, 'rgba(200,208,255,0.45)', 1.5); }
  else if (id === 'refractedLens') { circ(g, 48, 48, 24, 'rgba(170,220,240,0.55)', '#eaf6ff', 2.4); line(g, [[18, 48], [78, 48]], 'rgba(230,250,255,0.7)', 2); line(g, [[48, 18], [48, 78]], 'rgba(230,250,255,0.45)', 1.6); }
  else if (id === 'twinTideFlag') { g.strokeStyle = '#d9a25c'; g.lineWidth = 3; g.beginPath(); g.moveTo(36, 18); g.lineTo(36, 78); g.stroke(); poly(g, [[38, 24], [70, 34], [38, 48]], '#9fc8f0', '#eaf6ff', 1.8); poly(g, [[34, 28], [12, 36], [34, 50]], 'rgba(159,200,240,0.55)', '#cfe6ff', 1.4); }
  else if (id === 'oilGourd') { circ(g, 48, 56, 20, '#2a2820', '#c8a050', 2.6); circ(g, 48, 34, 11, '#2a2820', '#c8a050', 2.4); line(g, [[48, 23], [52, 16]], '#c8a050', 3); circ(g, 42, 54, 5, 'rgba(220,180,90,0.45)', null); }
  else if (id === 'emberHeart') { g.beginPath(); g.moveTo(48, 22); g.bezierCurveTo(72, 36, 68, 64, 48, 76); g.bezierCurveTo(28, 64, 24, 36, 48, 22); g.fillStyle = rad(g, 48, 48, 3, 28, [[0, '#ffe7a0'], [0.5, '#ff9a50'], [1, '#7a2414']]); g.fill(); g.strokeStyle = '#ffd090'; g.lineWidth = 2; g.stroke(); glowDot(g, 48, 48, 5, 'rgba(255,245,200,1)'); }
  else if (id === 'steamJar') { circ(g, 48, 56, 20, '#26383a', '#a8d0c8', 2.4); g.fillStyle = 'rgba(220,240,236,0.8)'; g.fillRect(38, 28, 20, 10); g.beginPath(); g.moveTo(40, 26); g.quadraticCurveTo(48, 10, 56, 26); g.fillStyle = 'rgba(220,240,236,0.45)'; g.fill(); }
  else if (id === 'forgeBellows') { poly(g, [[20, 34], [60, 22], [58, 58], [22, 68]], '#4a3020', '#d9a25c', 2.4); line(g, [[60, 40], [78, 34]], '#d9a25c', 4); poly(g, [[42, 36], [56, 32], [54, 54], [42, 58]], 'rgba(160,120,80,0.6)', null); glowDot(g, 24, 52, 4, 'rgba(255,160,80,1)'); }
  return c;
}

// ── 大船/ Boss / 海图 ──
function mapArt(id) {
  const c = mk(360, 240); if (!c) return null; const g = c.getContext('2d');
  if (id === 'mirror') {
    g.fillStyle = grad(g, 0, 0, 360, 240, [[0, '#0b1a2c'], [0.5, '#183048'], [1, '#07121e']]); g.fillRect(0, 0, 360, 240);
    g.save(); g.translate(180, 120); g.scale(1, 0.42);
    for (let r = 30; r <= 160; r += 24) { circ(g, 0, 0, r, null, 'rgba(190,220,255,0.22)', 2); }
    circ(g, 0, 0, 140, null, 'rgba(230,246,255,0.6)', 3);
    g.beginPath(); g.moveTo(-150, -12); g.quadraticCurveTo(0, -52, 150, -12); g.strokeStyle = 'rgba(220,242,255,0.8)'; g.lineWidth = 6; g.stroke();
    g.beginPath(); g.moveTo(-150, 22); g.quadraticCurveTo(0, 58, 150, 22); g.strokeStyle = 'rgba(160,200,230,0.45)'; g.lineWidth = 4; g.stroke();
    g.restore();
    for (const [x, y] of [[78, 62], [286, 76], [96, 182], [270, 180]]) { poly(g, [[x, y - 18], [x + 16, y], [x, y + 18], [x - 16, y]], 'rgba(190,230,255,0.36)', 'rgba(220,244,255,0.8)', 2); }
    glowDot(g, 180, 120, 5, 'rgba(230,246,255,1)');
  } else {
    g.fillStyle = grad(g, 0, 0, 360, 240, [[0, '#1c0d0a'], [0.45, '#2c1610'], [1, '#090b0e']]); g.fillRect(0, 0, 360, 240);
    for (let i = 0; i < 5; i++) {
      const x = 46 + i * 68, y = 70 + (i % 2) * 100;
      circ(g, x, y, 34 + (i % 2) * 10, rad(g, x, y, 2, 44, [[0, 'rgba(255,190,90,0.75)'], [0.4, 'rgba(255,110,50,0.35)'], [1, 'rgba(255,80,30,0)']]), null);
      circ(g, x, y, 6, '#ffd080', '#fff0c0', 1.4);
    }
    g.strokeStyle = 'rgba(255,150,80,0.65)'; g.lineWidth = 3; g.beginPath(); g.moveTo(30, 150); g.bezierCurveTo(110, 70, 210, 200, 330, 110); g.stroke();
    g.strokeStyle = 'rgba(200,210,200,0.28)'; g.lineWidth = 14; g.beginPath(); g.moveTo(210, 40); g.quadraticCurveTo(150, 120, 240, 220); g.stroke();
    for (let i = 0; i < 3; i++) circ(g, 70 + i * 50, 186, 20, 'rgba(20,16,10,0.8)', 'rgba(200,160,80,0.35)', 1.6);
  }
  return c;
}
function shipArt(kind, stage = 1) {
  const c = mk(512, 512); if (!c) return null; const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 512);
  g.save(); g.translate(256, 256);
  const mirror = kind === 'mirrorship';
  const glow = mirror ? 'rgba(210,236,255,0.85)' : 'rgba(255,170,90,0.9)';
  // 船体（船头朝上）
  const hull = mirror
    ? grad(g, -90, -170, 90, 180, [[0, '#e6eef4'], [0.25, '#9fb8c8'], [0.55, '#314a5c'], [1, '#0a1620']])
    : grad(g, -90, -170, 90, 180, [[0, '#6c381e'], [0.35, '#3a2418'], [0.7, '#1c1410'], [1, '#0a0806']]);
  g.beginPath();
  g.moveTo(0, -210); g.bezierCurveTo(58, -150, 88, -60, 82, 36); g.bezierCurveTo(78, 120, 56, 176, 0, 196); g.bezierCurveTo(-56, 176, -78, 120, -82, 36); g.bezierCurveTo(-88, -60, -58, -150, 0, -210); g.closePath();
  g.fillStyle = hull; g.fill(); g.strokeStyle = mirror ? '#dceeff' : '#d9a25c'; g.lineWidth = 5; g.stroke();
  // 甲板
  g.beginPath(); g.moveTo(0, -162); g.bezierCurveTo(36, -110, 58, -40, 54, 36); g.bezierCurveTo(50, 100, 34, 144, 0, 160); g.bezierCurveTo(-34, 144, -50, 100, -54, 36); g.bezierCurveTo(-58, -40, -36, -110, 0, -162); g.closePath();
  g.fillStyle = mirror ? '#162e42' : '#1c1612'; g.fill();
  // 甲板木纹
  for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(i * 11, -130); g.lineTo(i * 13, 140); g.strokeStyle = mirror ? 'rgba(180,220,245,0.18)' : 'rgba(210,170,110,0.16)'; g.lineWidth = 2; g.stroke(); }
  // 桅杆/镜匣/熔炉
  if (mirror) {
    g.strokeStyle = '#d9c08a'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -170); g.lineTo(0, 80); g.stroke();
    poly(g, [[0, -158], [52, -106], [0, -70]], 'rgba(230,240,250,0.85)', '#ffffff', 2.4);
    poly(g, [[0, -88], [42, -40], [0, -8]], 'rgba(190,220,245,0.55)', '#dceeff', 2);
    for (const sx of [-1, 1]) { g.save(); g.translate(sx * 46, 20); g.rotate(sx * 0.12); g.strokeStyle = '#e6f2ff'; g.lineWidth = 4; g.strokeRect(-14, -22, 28, 44); circ(g, 0, 0, 9, rad(g, 0, 0, 1, 10, [[0, '#ffffff'], [1, '#7fb8dc']])); g.restore(); }
  } else {
    g.strokeStyle = '#6a4428'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, -150); g.lineTo(0, 110); g.stroke();
    g.fillStyle = rad(g, 0, 140, 6, 58, [[0, 'rgba(255,210,120,0.95)'], [0.45, 'rgba(255,110,40,0.55)'], [1, 'rgba(255,80,20,0)']]); g.beginPath(); g.arc(0, 140, 58, 0, TAU); g.fill();
    circ(g, 0, 140, 24, '#1a0e08', '#ffb060', 4);
    for (const sx of [-1, 1]) { poly(g, [[sx * 34, -74], [sx * 66, -30], [sx * 58, 52], [sx * 32, 24]], '#2c1c12', '#d9a25c', 3); }
    g.beginPath(); g.moveTo(-36, 42); g.quadraticCurveTo(0, 58, 36, 42); g.strokeStyle = '#ff9a50'; g.lineWidth = 5; g.stroke();
  }
  // 船头撞角
  poly(g, [[0, -210], [14, -176], [0, -146], [-14, -176]], mirror ? '#dceeff' : '#d9a25c', null);
  // 船尾灯
  glowDot(g, 0, 184, 8, mirror ? 'rgba(200,240,255,1)' : 'rgba(255,170,80,1)');
  if (stage >= 2) { g.strokeStyle = glow; g.lineWidth = 3; g.strokeRect(-80, -30, 160, 80); }
  if (stage >= 3) { for (const sx of [-1, 1]) glowDot(g, sx * 78, -30, 7, glow); }
  g.restore();
  return c;
}
function bossArt(kind, phase2) {
  const c = mk(512, 512); if (!c) return null; const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 512); g.save(); g.translate(256, 256);
  if (kind === 'mirror') {
    g.fillStyle = rad(g, 0, 0, 8, 230, [[0, phase2 ? 'rgba(230,246,255,0.6)' : 'rgba(190,224,255,0.5)'], [0.5, 'rgba(90,140,190,0.22)'], [1, 'rgba(10,20,40,0)']]); g.beginPath(); g.arc(0, 0, 230, 0, TAU); g.fill();
    // 镜面外壳
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + (phase2 ? 0.2 : 0); g.save(); g.rotate(a); poly(g, [[0, -26], [42, -88], [0, -156]], phase2 ? 'rgba(200,232,255,0.32)' : 'rgba(150,200,240,0.24)', 'rgba(225,245,255,0.75)', 2.4); g.restore(); }
    circ(g, 0, 0, 82, rad(g, -20, -20, 6, 88, [[0, '#ffffff'], [0.3, phase2 ? '#cce6ff' : '#9cc4e8'], [0.65, '#2c4a68'], [1, '#081420']]), '#e8f6ff', 4);
    circ(g, 0, 0, 52, '#07121e', '#bfe0ff', 2.4); circ(g, 0, 0, 28, rad(g, 0, 0, 2, 30, [[0, '#ffffff'], [0.4, '#9fe0ff'], [1, '#2050a0']]));
    if (phase2) { g.save(); g.translate(-108, 12); g.globalAlpha = 0.55; circ(g, 0, 0, 62, null, '#d8ecff', 4); circ(g, 0, 0, 26, '#9fc8e8', '#ffffff', 2); g.restore(); g.save(); g.translate(108, -12); g.globalAlpha = 0.55; circ(g, 0, 0, 62, null, '#d8ecff', 4); circ(g, 0, 0, 26, '#9fc8e8', '#ffffff', 2); g.restore(); }
  } else {
    g.fillStyle = rad(g, 0, 0, 8, 230, [[0, phase2 ? 'rgba(255,190,90,0.65)' : 'rgba(255,140,60,0.45)'], [0.5, 'rgba(150,60,24,0.25)'], [1, 'rgba(30,8,4,0)']]); g.beginPath(); g.arc(0, 0, 230, 0, TAU); g.fill();
    // 鲸身
    g.beginPath(); g.moveTo(0, -164); g.bezierCurveTo(74, -150, 114, -58, 92, 36); g.bezierCurveTo(72, 116, 44, 158, 0, 166); g.bezierCurveTo(-44, 158, -72, 116, -92, 36); g.bezierCurveTo(-114, -58, -74, -150, 0, -164); g.closePath();
    g.fillStyle = grad(g, -90, -160, 90, 160, [[0, '#4a2c20'], [0.4, '#2a1c18'], [0.75, '#171010'], [1, '#080606']]); g.fill(); g.strokeStyle = '#ffb060'; g.lineWidth = 4; g.stroke();
    // 熔岩胸腔
    g.save(); g.beginPath(); g.ellipse(0, 24, 50, 76, 0, 0, TAU); g.fillStyle = rad(g, 0, 24, 4, 78, [[0, '#fff4c0'], [0.3, '#ffc060'], [0.7, '#ff6a2c'], [1, '#4a1408']]); g.fill(); g.strokeStyle = phase2 ? '#ffe0a0' : '#ff9848'; g.lineWidth = 5; g.stroke();
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 16, -34); g.lineTo(i * 22, 24); g.lineTo(i * 15, 82); g.strokeStyle = 'rgba(80,24,10,0.65)'; g.lineWidth = 4; g.stroke(); }
    g.restore();
    // 眼眶/侧鳍
    circ(g, -42, -86, 10, '#ffd080', '#fff0c0', 2); circ(g, 42, -86, 10, '#ffd080', '#fff0c0', 2);
    for (const sx of [-1, 1]) { g.save(); g.translate(sx * 96, 6); g.rotate(sx * (phase2 ? 0.55 : 0.3)); poly(g, [[0, -26], [46, 0], [0, 34], [-18, 2]], '#3a2418', '#ffb060', 3); g.restore(); }
    // 喷口/蒸汽
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-16 + i * 16, -150); g.quadraticCurveTo(-34 + i * 30, -204, -8 + i * 10, -226); g.strokeStyle = 'rgba(255,200,130,0.35)'; g.lineWidth = 9; g.lineCap = 'round'; g.stroke(); }
    if (phase2) { for (let k = 0; k < 6; k++) { const a = k * 1.05; glowDot(g, Math.cos(a) * 150, Math.sin(a) * 150, 8, 'rgba(255,170,80,1)'); } }
  }
  g.restore();
  return c;
}

export const P27_ART = {
  icons: {},
  makeWeaponIcon: weaponIcon, makeEnemyArt: enemyArt, makeRelicIcon: relicIcon,
  makeMapArt: mapArt, makeShipArt: shipArt, makeBossArt: bossArt,
  // 为任意图片 id 生产画布；不是 P27 id 返回 null
  build(id) {
    if (!id) return null;
    let m;
    if (P27_ART.icons[id]) return P27_ART.icons[id];
    if (/^(p27Fish_|fishP27_)(\w+)$/.test(id)) { const k = RegExp.$2; if (ENEMY_IDS.includes(k)) return (P27_ART.icons[id] = enemyArt(k)); return null; }
    if (/^p27Elite_(\w+)$/.test(id)) { const k = RegExp.$1; const base = { mirrorPriest: 'prismRay', mirrorHunter: 'mirrorDart', forgeWarden: 'ventGuard', emberRay: 'slagRoller' }[k]; if (base) return (P27_ART.icons[id] = enemyArt(base)); }
    if (/^(map)(Mirror|Ember)$/.test(id)) return (P27_ART.icons[id] = mapArt(RegExp.$2.toLowerCase()));
    if (/^(bossMirrormother|bossEmberwhale|bossMirror(?:_p2)?|bossEmber(?:_p2)?|p24Boss_mirror(?:_p2)?|p24Boss_ember(?:_p2)?|p20Boss_mirror|p20Boss_ember)$/.test(id)) {
      const kind = /mirror/i.test(id) ? 'mirror' : 'ember'; const p2 = /_p2$/.test(id);
      return (P27_ART.icons[id] = bossArt(kind, p2));
    }
    if (/^p24Ship_(mirrorship|embership)_s([1-3])$/.test(id)) return (P27_ART.icons[id] = shipArt(RegExp.$1 === 'mirrorship' ? 'mirrorship' : 'embership', +RegExp.$2));
    if (/^p27Ship_(mirrorship|embership)_s([1-3])$/.test(id)) return (P27_ART.icons[id] = shipArt(RegExp.$1 === 'mirrorship' ? 'mirrorship' : 'embership', +RegExp.$2));
    if (WEAPON_ICON_IDS.includes(id)) return (P27_ART.icons[id] = weaponIcon(id));
    if (RELIC_ICON_IDS.includes(id)) return (P27_ART.icons[id] = relicIcon(id));
    return null;
  },
};
const ENEMY_IDS = ['twinEcho', 'prismRay', 'mirrorShell', 'echoFish', 'zoneAnchor', 'mirrorDart', 'oilSac', 'lavaShell', 'steamWisp', 'ventGuard', 'fuseEel', 'slagRoller'];
const WEAPON_ICON_IDS = ['mirrorcannon', 'mirrorblade', 'refractlance', 'twincase', 'moltencannon', 'oilbag', 'steamcloud', 'emberlamp', 'mirrorRes', 'refractFocus', 'twinEcho', 'oilTouch', 'heatCore', 'ashBell',
  'evo_mirrorcannon', 'evo_mirrorblade', 'evo_refractlance', 'evo_twincase', 'evo_moltencannon', 'evo_oilbag', 'evo_steamcloud', 'evo_emberlamp', 'evo_branchLightning', 'evo_branchFrost', 'evo_branchWhaleoil', 'evo_branchFrostlance'];
const RELIC_ICON_IDS = ['mirrorShard', 'echoPearl', 'refractedLens', 'twinTideFlag', 'oilGourd', 'emberHeart', 'steamJar', 'forgeBellows'];
