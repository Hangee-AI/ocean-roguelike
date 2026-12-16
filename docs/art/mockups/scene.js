// P18-E1 战斗场景原型（Canvas 2D）：暗潮绘本 × 船长日志
// 读取 tokens.css 的颜色，保证原型与令牌同源；只用平面色块 + 粗轮廓 + 有限柔光。
(function () {
  const css = (name, fb) => {
    try {
      const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fb;
    } catch { return fb; }
  };

  function initScene(canvas, options = {}) {
    const opts = {
      biome: options.biome || 'reef',
      frozen: !!options.frozen,
      dim: options.dim || 0,
      noBoss: !!options.noBoss,
      shipY: options.shipY || 0,
      sController: null,
    };
    const C = {
      seaDeep: css('--biome-reef-sea-deep', '#08252A'),
      seaMid: css('--biome-reef-sea-mid', '#0E3A3E'),
      seaShallow: css('--biome-reef-sea-shallow', '#185055'),
      foam: css('--biome-reef-foam', '#7FB5A8'),
      motif: css('--biome-reef-motif', '#C97A6B'),
      motifDark: css('--biome-reef-motif-dark', '#7E4A42'),
      kelp: css('--biome-reef-kelp', '#3A7A66'),
      ink: css('--c-ink950', '#030B0D'),
      player: css('--c-player-hull', '#EE8238'),
      playerLight: css('--c-player-hull-light', '#FFB56E'),
      playerDark: css('--c-player-hull-dark', '#C46122'),
      sail: css('--c-player-sail', '#F1E7D3'),
      amber: css('--c-amber400', '#E9B55E'),
      amberLight: css('--c-amber300', '#F5CF8A'),
      coral: css('--c-coral300', '#FF9482'),
      coralDeep: css('--c-coral500', '#E9584A'),
      enemyBody: css('--c-enemy-body', '#17353A'),
      enemyLight: css('--c-enemy-body-light', '#245157'),
      glass: css('--c-glass400', '#7BE4CC'),
      ivory: css('--c-ivory100', '#F1E7D3'),
      panel: css('--c-panel900', '#071316'),
      line: css('--c-line-strong', '#3D6668'),
    };
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, DPR = 1;
    const stageEl = document.getElementById('stage');
    let low = !!(stageEl && stageEl.classList.contains('fx-low'));
    let cb = !!(stageEl && stageEl.classList.contains('cb-mode'));
    let t0 = performance.now();
    let frozenT = 0;
    const state = {
      moveX: 0, moveY: 0,
      dashT: 0, skillT: 0,
      dashAt: -9999, skillAt: -9999,
    };
    const fishSeed = [
      [0.18, 0.24, 1.1, 0], [0.34, 0.18, 0.6, 1], [0.70, 0.20, 0.2, 0], [0.80, 0.62, 0.4, 2],
      [0.62, 0.72, 0.9, 0], [0.30, 0.70, 0.5, 1], [0.22, 0.48, 0.3, 0], [0.88, 0.44, 0.7, 2],
      [0.48, 0.80, 1.4, 1],
    ];
    const pickupSeed = [
      [0.26, 0.34], [0.54, 0.28], [0.70, 0.50], [0.40, 0.62], [0.65, 0.80], [0.16, 0.60],
    ];

    function resize() {
      const r = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      DPR = Math.min(2, window.devicePixelRatio || 1);
      if (low) DPR = Math.min(DPR, 1.5);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (opts.frozen) draw(frozenT);
    }

    function gradientGlow(x, y, r, color, alpha = 0.3) {
      if (low) return;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawSea(t) {
      ctx.fillStyle = C.seaMid;
      ctx.fillRect(0, 0, W, H);
      // 深浅海色块（平面、不规则），保持背景低对比
      ctx.save();
      ctx.fillStyle = C.seaDeep;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(W * 0.78, H * 0.14, W * 0.42, H * 0.24, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(W * 0.10, H * 0.88, W * 0.46, H * 0.22, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.seaShallow;
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.ellipse(W * 0.38, H * 0.46, W * 0.34, H * 0.20, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 海图等深线
      ctx.save();
      ctx.strokeStyle = C.seaShallow;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 6]);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(W * 0.44, H * 0.5, W * (0.28 + i * 0.13), H * (0.16 + i * 0.08), -0.18, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // 海面呼吸波纹（慢速）
      ctx.save();
      ctx.strokeStyle = C.foam;
      ctx.lineWidth = 1.5;
      const speed = low ? 0.15 : 0.8;
      for (let i = 0; i < (low ? 2 : 4); i++) {
        const y0 = H * (0.22 + i * 0.2) + Math.sin(t * 0.00028 * speed + i) * (low ? 1 : 5);
        ctx.globalAlpha = 0.10 + i * 0.02;
        ctx.beginPath();
        for (let x = -20; x <= W + 20; x += 24) {
          const y = y0 + Math.sin(x * 0.022 + t * 0.0005 * (1 + i * 0.2) + i) * 4;
          if (x === -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();

      drawReef(t);
    }

    function drawReef(t) {
      const blobs = W < 600
        ? [[0.10, 0.72, 0.20], [0.94, 0.70, 0.17], [0.06, 0.28, 0.10]]
        : [[0.15, 0.76, 0.115], [0.88, 0.22, 0.09], [0.06, 0.30, 0.07]];
      for (const [rx, ry, rr] of blobs) {
        const x = W * rx, y = H * ry, r = Math.max(W, H) * rr * 0.5;
        // 礁盘
        ctx.save();
        ctx.fillStyle = C.motifDark;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const rad = r * (0.78 + 0.22 * Math.sin(i * 2.3 + 1.2));
          const px = x + Math.cos(a) * rad;
          const py = y + Math.sin(a) * rad * 0.72;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 受光上缘（左上 45°）
        ctx.strokeStyle = C.motif;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x - r * 0.12, y - r * 0.18, r * 0.46, r * 0.16, -0.5, Math.PI * 1.05, Math.PI * 1.85);
        ctx.stroke();
        // 珊瑚枝
        ctx.strokeStyle = C.motif;
        ctx.lineWidth = Math.max(2, r * 0.09);
        ctx.lineCap = 'round';
        for (let k = 0; k < 3; k++) {
          const bx = x + (k - 1) * r * 0.28;
          const by = y - r * 0.10 + k * 3;
          ctx.beginPath();
          ctx.moveTo(bx, by + r * 0.25);
          ctx.lineTo(bx + (k - 1) * 4, by - r * 0.18);
          ctx.lineTo(bx + (k - 1) * 9, by - r * 0.34);
          ctx.stroke();
        }
        ctx.restore();
      }
      // 海草
      ctx.save();
      ctx.strokeStyle = C.kelp;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.75;
      const kelp = W < 600 ? [[0.92, 0.84], [0.06, 0.52]] : [[0.81, 0.86], [0.04, 0.56], [0.92, 0.05]];
      for (const [kx, ky] of kelp) {
        for (let j = 0; j < 3; j++) {
          const x = W * kx + j * 7;
          const y = H * ky;
          ctx.beginPath();
          ctx.moveTo(x, y + 22);
          ctx.quadraticCurveTo(x + Math.sin(t * 0.0008 + j) * 4, y + 8, x + (j - 1) * 3, y - 12);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    function shipPos(t) {
      const portrait = W < 600;
      const bx = W * (portrait ? 0.46 : 0.45);
      let sy = portrait ? 0.55 : 0.56;
      if (opts.shipY && typeof opts.shipY === 'object') sy = portrait ? opts.shipY.portrait : opts.shipY.desktop;
      else if (opts.shipY) sy = opts.shipY;
      const by = H * sy;
      const bob = low ? 0 : Math.sin(t * 0.0024) * 2;
      const dashActive = performance.now() - state.dashAt < 260;
      const dx = state.moveX * (portrait ? 34 : 46) + (state.dashT > 0 ? 0 : 0);
      return { x: bx + dx, y: by + state.moveY * (portrait ? 26 : 34) + bob, dashActive };
    }

    function fishPos(i, t) {
      const [fx, fy, f, kind] = fishSeed[i % fishSeed.length];
      const orbit = low ? 0 : Math.sin(t * 0.0005 * (1 + f * 0.3) + f * 5) * 12;
      const x = W * fx + Math.cos(t * 0.0004 + f * 6) * 10 + orbit;
      const y = H * fy + Math.sin(t * 0.0006 + f * 4) * 7;
      const ang = Math.atan2(Math.cos(t * 0.0006 + f * 4) * 7 * 0.0006, -Math.sin(t * 0.0004 + f * 6) * 10 * 0.0004);
      return { x, y, ang: ang + f * 0.4, kind };
    }

    function drawFish(x, y, ang, scale, elite, t, i) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      const s = scale * (W < 600 ? 0.9 : 1.05);
      if (elite) {
        ctx.strokeStyle = cb ? C.amberLight : C.coral;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 22 * s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, 27 * s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // 尾
      ctx.fillStyle = C.coral;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-13 * s, 0);
      ctx.lineTo(-23 * s, -8 * s);
      ctx.lineTo(-20 * s, 0);
      ctx.lineTo(-23 * s, 8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 身
      ctx.fillStyle = C.enemyBody;
      ctx.beginPath();
      ctx.moveTo(18 * s, 0);
      ctx.quadraticCurveTo(8 * s, -10 * s, -12 * s, -6 * s);
      ctx.quadraticCurveTo(-16 * s, 0, -12 * s, 6 * s);
      ctx.quadraticCurveTo(8 * s, 10 * s, 18 * s, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 上缘受光
      ctx.strokeStyle = C.enemyLight;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10 * s, -4 * s);
      ctx.quadraticCurveTo(0, -8 * s, -9 * s, -5 * s);
      ctx.stroke();
      // 眼/牙（珊瑚红）
      ctx.fillStyle = elite ? C.amberLight : C.coral;
      ctx.beginPath();
      ctx.arc(11 * s, -2 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
      if (elite) {
        ctx.fillStyle = C.coral;
        ctx.beginPath();
        ctx.moveTo(17 * s, 0); ctx.lineTo(12 * s, -4 * s); ctx.lineTo(12 * s, 2 * s); ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawPickup(x, y, t, i, heal) {
      const bob = low ? 0 : Math.sin(t * 0.002 + i * 1.7) * 2.5;
      const yy = y + bob;
      gradientGlow(x, yy, 22, C.glass, 0.26);
      ctx.save();
      ctx.translate(x, yy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = C.glass;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      const r = 7;
      ctx.beginPath();
      ctx.rect(-r, -r, r * 2, r * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = C.ivory;
      ctx.fillRect(-2.5, -2.5, 5, 5);
      ctx.restore();
      if (heal) {
        ctx.fillStyle = C.ink;
        ctx.fillRect(x - 1, yy - 4, 2, 8);
        ctx.fillRect(x - 4, yy - 1, 8, 2);
      }
      if (!low) {
        ctx.strokeStyle = C.glass;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - 14, yy); ctx.lineTo(x - 10, yy);
        ctx.moveTo(x + 10, yy); ctx.lineTo(x + 14, yy);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    function drawShip(x, y, t, dashActive) {
      const portrait = W < 600;
      const s = (portrait ? 0.92 : 1.22) * (dashActive ? 1.06 : 1);
      // 尾流
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.12 + state.moveX * 0.35);
      ctx.strokeStyle = C.foam;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.6;
      const wakePhase = low ? 0 : (t * 0.0015) % 1;
      for (let i = 0; i < (low ? 2 : 4); i++) {
        const d = 34 + i * 10 + wakePhase * 6;
        ctx.beginPath();
        ctx.arc(0, d + 12, 14 + i * 4, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      ctx.restore();

      gradientGlow(x, y, s * (portrait ? 52 : 66), C.player, 0.24);
      if (dashActive) {
        ctx.save();
        ctx.strokeStyle = C.amberLight;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.8;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(x + i * 9 - 3, y + 30);
          ctx.lineTo(x + i * 9 - 3, y + 64);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.12 + state.moveX * 0.35);
      ctx.scale(s, s);
      if (cb) {
        ctx.strokeStyle = C.ivory;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // 船体（暖橙 + 粗墨轮廓）
      ctx.fillStyle = C.player;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -38);
      ctx.bezierCurveTo(10, -27, 15, -10, 15, 8);
      ctx.bezierCurveTo(15, 25, 9, 36, 0, 43);
      ctx.bezierCurveTo(-9, 36, -15, 25, -15, 8);
      ctx.bezierCurveTo(-15, -10, -10, -27, 0, -38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 甲板/受光面（有限色块）
      ctx.fillStyle = C.playerDark;
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.bezierCurveTo(6, -22, 9, -8, 9, 9);
      ctx.bezierCurveTo(9, 23, 5, 32, 0, 37);
      ctx.bezierCurveTo(-5, 32, -9, 23, -9, 9);
      ctx.bezierCurveTo(-9, -8, -6, -22, 0, -30);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = C.playerLight;
      ctx.beginPath();
      ctx.ellipse(-6, -4, 3.5, 14, 0.3, 0, Math.PI * 2);
      ctx.fill();
      // 象牙帆（斜三角，右侧）
      ctx.fillStyle = C.sail;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(3, -20);
      ctx.lineTo(30, 14);
      ctx.lineTo(3, 19);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = C.amber;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(4, -18);
      ctx.lineTo(4, 18);
      ctx.stroke();
      // 船首象牙方向标
      ctx.fillStyle = C.ivory;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -38);
      ctx.lineTo(-5, -29);
      ctx.lineTo(0, -32);
      ctx.lineTo(5, -29);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 艉灯
      ctx.fillStyle = C.amberLight;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 35, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function drawBoss(t, ship) {
      const portrait = W < 600;
      const bx = W * (portrait ? 0.79 : 0.74);
      const by = H * (portrait ? 0.31 : 0.40);
      const scale = (portrait ? 1.45 : 2.35) * (1 + (low ? 0 : Math.sin(t * 0.0012) * 0.015));
      const paths = [
        'M42 40 C34 27 25 20 15 14 L11 20 C21 27 28 35 36 47 Z',
        'M58 40 C66 27 75 20 85 14 L89 20 C79 27 72 35 64 47 Z',
        'M16 15 L7 4 L14 3 L25 14 Z',
        'M84 15 L93 4 L86 3 L75 14 Z',
        'M34 54 C22 50 12 50 4 52 L4 62 C14 60 24 62 36 64 Z',
        'M66 54 C78 50 88 50 96 52 L96 62 C86 60 76 62 64 64 Z',
        'M42 72 C34 82 26 88 18 93 L24 98 C34 92 42 84 48 77 Z',
        'M58 72 C66 82 74 88 82 93 L76 98 C66 92 58 84 52 77 Z',
      ];
      // 危险扇区（先画，位于 Boss 之下、实体之上）
      const aim = Math.atan2(ship.y - by, ship.x - bx);
      const half = 0.50;
      const R = Math.min(W, H) * (portrait ? 0.80 : 0.76);
      const pulse = low ? 0.19 : 0.17 + Math.sin(t * 0.007) * 0.035;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.arc(bx, by, R, aim - half, aim + half);
      ctx.closePath();
      ctx.fillStyle = `rgba(233,88,74,${pulse.toFixed(3)})`;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = cb ? 'rgba(241,231,211,0.62)' : 'rgba(255,148,130,0.42)';
      ctx.lineWidth = 1.5;
      if (!cb) {
        for (let d = -R * 2; d < R * 2; d += 12) {
          ctx.beginPath();
          ctx.moveTo(bx + d, by - R * 2);
          ctx.lineTo(bx + d + R * 2, by + R * 2);
          ctx.stroke();
        }
      } else {
        for (let d = -R * 2; d < R * 2; d += 14) {
          ctx.beginPath();
          ctx.moveTo(bx + d, by - R * 2);
          ctx.lineTo(bx + d + R * 2, by + R * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(bx + d, by + R * 2);
          ctx.lineTo(bx + d + R * 2, by - R * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      // 双线边界 + 蓄力收拢内弧
      ctx.strokeStyle = C.coral;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.arc(bx, by, R, aim - half, aim + half);
      ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = C.coralDeep;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(bx, by, R * 0.72, aim - half * 0.92, aim + half * 0.92);
      ctx.stroke();
      ctx.setLineDash([]);
      // 倒计时圆弧（0.6s）
      const cd = 0.62;
      ctx.strokeStyle = C.ivory;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bx, by, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cd);
      ctx.stroke();
      ctx.restore();

      // Boss 剪影：珊瑚枝杈冠
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(scale, scale);
      ctx.translate(-50, -52);
      ctx.fillStyle = C.motif;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3 / scale * 1.8;
      ctx.lineJoin = 'round';
      for (const d of paths) {
        const p = new Path2D(d);
        ctx.fill(p);
        ctx.stroke(p);
      }
      // 受光上缘
      ctx.fillStyle = C.ivory;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.ellipse(50, 42, 22, 7, -0.25, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // 中央核 + 弱点双环
      ctx.fillStyle = C.coralDeep;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3 / scale * 1.8;
      ctx.beginPath();
      ctx.arc(50, 56, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = C.amberLight;
      ctx.beginPath();
      ctx.arc(50, 56, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = cb ? C.ivory : C.amberLight;
      ctx.lineWidth = 2 / scale * 1.8;
      ctx.beginPath();
      ctx.arc(50, 56, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function drawProjectiles(t, ship) {
      const angles = [-2.4, -1.9, -1.35, -0.7, -0.15, 0.35];
      const portrait = W < 600;
      const cycle = low ? 1800 : 1100;
      angles.forEach((a, i) => {
        const p = ((t + i * 230) % cycle) / cycle;
        const dist = (portrait ? 210 : 340) * p;
        const ox = Math.cos(a) * dist + ship.x;
        const oy = Math.sin(a) * dist * 0.8 + ship.y;
        if (ox < -20 || ox > W + 20 || oy < 0 || oy > H) return;
        ctx.save();
        ctx.strokeStyle = C.playerLight;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ox - Math.cos(a) * 14, oy - Math.sin(a) * 14 * 0.8);
        ctx.lineTo(ox, oy);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = C.ivory;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ox, oy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
    }

    function drawHitFx(t) {
      const burst = [
        [0.36, 0.22, 0.12], [0.66, 0.24, 0.32], [0.72, 0.62, 0.52], [0.50, 0.74, 0.72], [0.26, 0.68, 0.9],
      ];
      const tsec = t * 0.001;
      for (const [fx, fy, ph] of burst) {
        const p = ((tsec + ph) % 1.4) / 1.4;
        if (p > 0.28) continue;
        const x = W * fx, y = H * fy;
        const r = (W < 600 ? 14 : 20) * (0.4 + p * 2.2);
        ctx.save();
        ctx.strokeStyle = C.amberLight;
        ctx.globalAlpha = 1 - p / 0.28;
        ctx.lineWidth = 2;
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2 + 0.4;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4);
          ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function draw(t) {
      if (!W || !H) return;
      ctx.save();
      ctx.clearRect(0, 0, W, H);
      drawSea(t);
      // 可拾取物
      pickupSeed.forEach(([px, py], i) => drawPickup(W * px, H * py, t, i, i === 3));
      // 鱼群
      const portrait = W < 600;
      const count = portrait ? 7 : 8;
      for (let i = 0; i < count; i++) {
        const f = fishPos(i, t);
        drawFish(f.x, f.y, f.ang, (f.kind === 2 ? 1.25 : 0.85) * (portrait ? 0.9 : 1), f.kind === 2, t, i);
      }
      const ship = shipPos(t);
      if (!opts.noBoss) drawBoss(t, ship);
      drawProjectiles(t, ship);
      drawShip(ship.x, ship.y, t, ship.dashActive);
      drawHitFx(t);
      // 施放大招环
      const sinceSkill = performance.now() - state.skillAt;
      if (sinceSkill < 720) {
        const p = sinceSkill / 720;
        ctx.save();
        ctx.strokeStyle = C.amberLight;
        ctx.globalAlpha = (1 - p) * 0.9;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ship.x, ship.y, 30 + p * (portrait ? 180 : 300), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (opts.dim > 0) {
        ctx.fillStyle = `rgba(2,8,9,${opts.dim})`;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
    }

    function frame(now) {
      if (!opts.frozen) {
        draw(now - t0);
        // 交互状态自动衰减
        if (now - state.dashAt > 300) state.dashT = 0;
        if (now - state.skillAt > 800) state.skillT = 0;
        requestAnimationFrame(frame);
      }
    }

    function renderOnce() {
      if (opts.frozen) draw(frozenT);
    }

    window.addEventListener('resize', () => { resize(); renderOnce(); });
    window.addEventListener('p18-vp', () => { resize(); renderOnce(); });
    window.addEventListener('p18-toggle', (e) => {
      if (e.detail.key === 'low') low = e.detail.on;
      if (e.detail.key === 'cb') cb = e.detail.on;
      resize(); renderOnce();
    });
    window.addEventListener('p18-ready', () => { resize(); renderOnce(); });

    resize();
    if (!opts.frozen) requestAnimationFrame(frame);

    return {
      resize, renderOnce,
      setMove(x, y) { state.moveX = Math.max(-1, Math.min(1, x)); state.moveY = Math.max(-1, Math.min(1, y)); },
      dash() { state.dashAt = performance.now(); state.dashT = 1; },
      skill() { state.skillAt = performance.now(); state.skillT = 1; },
      setFrozen(v) { opts.frozen = v; if (!v) { t0 = performance.now(); requestAnimationFrame(frame); } else { frozenT = performance.now() - t0; draw(frozenT); } },
      freezeAt(ms) { frozenT = ms; opts.frozen = true; draw(frozenT); },
    };
  }

  window.P18Scene = { initScene };
})();
