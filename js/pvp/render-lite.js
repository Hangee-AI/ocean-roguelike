// 竞技场 2.0 轻量渲染：鱼/子弹/弩箭/光环/BOSS/复活点/事件图元。
// 只读 view；不引入旧版重型渲染层（js/pvp/render.js 已于 P18-D4 清理）。
import { CONFIG } from '../config.js';

const FISH_COLORS = {
  common: '#7fd0c8',
  swift: '#d8b978',
  armored: '#a9b6b3',
};
const BOSS_COLOR = '#ff7a5a';

function visible(x, y, cam, w, h, pad = 80) {
  return x >= cam.x - pad && x <= cam.x + w + pad && y >= cam.y - pad && y <= cam.y + h + pad;
}

function ownerColor(owner, view) {
  if (owner === -2) return BOSS_COLOR;
  if (owner === view.selfId) return '#f0d79c';
  return view.mode === 'coop' ? '#8fd8b0' : '#ff8a7a';
}

function drawFish(ctx, f, cam, w, h) {
  if (!visible(f.x, f.y, cam, w, h)) return;
  const x = f.x - cam.x;
  const y = f.y - cam.y;
  const col = FISH_COLORS[f.kind] || FISH_COLORS.common;
  const wob = Math.sin((f.a || 0) * 2 + (f.id || 0)) * 0.16;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((f.a || 0) + wob);
  ctx.fillStyle = col;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.ellipse(0, 0, 12, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.62;
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-18, -5);
  ctx.lineTo(-18, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const max = f.maxHp || f.hp || 1;
  if (f.hp < max) {
    const bw = 22;
    ctx.fillStyle = 'rgba(4,10,14,0.7)';
    ctx.fillRect(x - bw / 2, y - 14, bw, 3);
    ctx.fillStyle = '#c8544a';
    ctx.fillRect(x - bw / 2, y - 14, bw * Math.max(0, f.hp / max), 3);
  }
}

function drawBullets(ctx, view, cam, w, h) {
  for (const b of view.bullets || []) {
    if (!visible(b.x, b.y, cam, w, h, 40)) continue;
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    const col = ownerColor(b.owner, view);
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.96;
    ctx.beginPath();
    ctx.arc(x, y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of view.bolts || []) {
    if (!visible(b.x, b.y, cam, w, h, 40)) continue;
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    const sp = Math.hypot(b.vx || 0, b.vy || 0) || 1;
    ctx.strokeStyle = ownerColor(b.owner, view);
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - (b.vx / sp) * 26, y - (b.vy / sp) * 26);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawMines(ctx, view, cam, w, h, time) {
  for (const m of view.mines || []) {
    if (!visible(m.x, m.y, cam, w, h, 120)) continue;
    const x = m.x - cam.x;
    const y = m.y - cam.y;
    const pulse = 0.5 + 0.5 * Math.sin((time || 0) * 6 + (m.id || 0));
    ctx.save();
    if (m.armed) {
      ctx.strokeStyle = `rgba(255,122,90,${0.08 + pulse * 0.08})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, (m.r || 70) * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#1a2226';
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = m.armed ? `rgba(255,110,80,${0.55 + pulse * 0.45})` : 'rgba(255,200,120,0.5)';
    ctx.beginPath();
    ctx.arc(x, y - 2, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawWaves(ctx, view, cam, w, h) {
  for (const wv of view.waves || []) {
    if (!visible(wv.x, wv.y, cam, w, h, 420)) continue;
    const x = wv.x - cam.x;
    const y = wv.y - cam.y;
    const k = Math.max(0, Math.min(1, (wv.r || 0) / Math.max(1, wv.max || 1)));
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.42;
    ctx.strokeStyle = '#bfeef2';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(4, wv.r || 0), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawBeams(ctx, view, cam, w, h) {
  for (const b of view.beams || []) {
    if (!visible(b.x, b.y, cam, w, h, 500)) continue;
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    const len = b.len || 300;
    const half = b.half || 15;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(b.a || 0);
    ctx.globalAlpha = 0.16 + (b.pulse > 0 ? 0.16 : 0.06);
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(len, -half * 1.6);
    ctx.lineTo(len, half * 1.6);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#fff0c0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.restore();
  }
}

function drawFx(ctx, view, cam, w, h) {
  for (const e of view.fx || []) {
    if (!e) continue;
    if (!visible(e.x, e.y, cam, w, h, 120)) continue;
    const x = e.x - cam.x;
    const y = e.y - cam.y;
    const k = Math.max(0, Math.min(1, (e.life || 0) / 0.5));
    ctx.save();
    ctx.globalAlpha = 0.25 + k * 0.7;
    if (e.k === 'bolt') {
      const x2 = (e.x2 || e.x) - cam.x;
      const y2 = (e.y2 || e.y) - cam.y;
      ctx.strokeStyle = '#bfe8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const mx = (x + x2) / 2 + Math.sin((e.life || 0) * 70) * 10;
      const my = (y + y2) / 2 + Math.cos((e.life || 0) * 60) * 10;
      ctx.lineTo(mx, my);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (e.k === 'boom') {
      ctx.strokeStyle = '#ffb06a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, (e.r || 20) * (1.2 - k * 0.4), 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.k === 'muzzle') {
      ctx.fillStyle = '#ffd98e';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.k === 'ring') {
      ctx.strokeStyle = '#bff2ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(8, e.r || 40), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPickups(ctx, view, cam, w, h, time) {
  for (const p of view.pickups || []) {
    if (!visible(p.x, p.y, cam, w, h, 60)) continue;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const pulse = 0.5 + 0.5 * Math.sin((time || 0) * 4 + (p.id || 0));
    ctx.save();
    ctx.strokeStyle = `rgba(143,216,176,${0.35 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 18 + pulse * 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(143,216,176,0.9)';
    ctx.fillRect(x - 2, y - 9, 4, 18);
    ctx.fillRect(x - 9, y - 2, 18, 4);
    ctx.restore();
  }
}

function drawAuras(ctx, view, cam, w, h) {
  for (const s of view.ships || []) {
    if (!s.alive || !s.build || !s.build.weapons) continue;
    const lv = s.build.weapons.frost || 0;
    if (!lv) continue;
    if (!visible(s.x, s.y, cam, w, h, 300)) continue;
    const r = (CONFIG.weapons.frost.radius[Math.min(lv, 5) - 1] || 160);
    ctx.save();
    ctx.strokeStyle = 'rgba(159,232,255,0.20)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s.x - cam.x, s.y - cam.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawBoss(ctx, game, view, cam, w, h) {
  const b = view.boss;
  if (!b) return;
  if (!visible(b.x, b.y, cam, w, h, 260)) return;
  const x = b.x - cam.x;
  const y = b.y - cam.y;
  const img = game.images && game.images.get ? game.images.get('bossBeast') : null;
  ctx.save();
  ctx.globalAlpha = b.dead ? 0.32 : 1;
  if (img && img.width) {
    const scale = Math.min(2.6, 190 / Math.max(img.width, img.height));
    const iw = img.width * scale;
    const ih = img.height * scale;
    ctx.drawImage(img, x - iw / 2, y - ih / 2, iw, ih);
  } else {
    ctx.fillStyle = '#1b2a33';
    ctx.strokeStyle = BOSS_COLOR;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, 70, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (!b.dead && (b.state === 'volley' || b.state === 'charge')) {
    const k = Math.min(1, (b.stateT || 0) / 0.8);
    ctx.strokeStyle = `rgba(255,122,90,${0.25 + k * 0.55})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 70 + k * 50, 0, Math.PI * 2);
    ctx.stroke();
    if (b.state === 'charge' && typeof b.a === 'number') {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(b.a) * 320, y + Math.sin(b.a) * 320);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawWorld(ctx, game, view) {
  if (!view) return;
  const cam = game.camera;
  const w = game.viewW;
  const h = game.viewH;
  drawAuras(ctx, view, cam, w, h);
  for (const f of view.fish || []) drawFish(ctx, f, cam, w, h);
  drawBullets(ctx, view, cam, w, h);
  drawMines(ctx, view, cam, w, h, view.time);
  drawWaves(ctx, view, cam, w, h);
  drawBeams(ctx, view, cam, w, h);
  drawFx(ctx, view, cam, w, h);
  drawBoss(ctx, game, view, cam, w, h);
  drawPickups(ctx, view, cam, w, h, view.time);
}
