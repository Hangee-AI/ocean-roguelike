// 船（§2 船=主角；§5.4 转向手感：惯性视觉、街机手感，转向延迟≤100ms；§6.2 浪推船+横摇）
// 俯视双桅帆船：船壳/甲板板缝/艉楼/炮门/双横帆/船头三角帆/桅顶旗，浪上横摇+随浪起伏
import { CONFIG } from './config.js';
import { ART, WEAPON_ART, hexA as shipHexA, inkStroke } from './artstyle.js';

// 船体贴图的纯色剪影缓存：暗边/轮廓光各画一次，成本固定，不逐帧重算
const _SIL_CACHE = new WeakMap();
function _silCanvas(img, color) {
  if (!img) return null;
  let byColor = _SIL_CACHE.get(img);
  if (!byColor) { byColor = new Map(); _SIL_CACHE.set(img, byColor); }
  if (byColor.has(color)) return byColor.get(color);
  const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
  if (!nw || !nh) return null;
  let c = null;
  try { if (globalThis.tt && tt.createCanvas) c = tt.createCanvas(); } catch (e) { /* ignore */ }
  if (!c && typeof document !== 'undefined') c = document.createElement('canvas');
  if (!c) return null;
  c.width = nw; c.height = nh;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, nw, nh);
  byColor.set(color, c);
  return c;
}

// P20-08：灯点统一用四芒刻线（去掉圆形光晕，避免与敌方预警圈混淆）
function lampTicks(ctx, x, y, r, color = ART.amberLight, alpha = 0.62, lw = 1.5) {
  if (!(r > 0) || !(alpha > 0)) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.38;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5);
    ctx.lineTo(x + Math.cos(a) * r * 1.55, y + Math.sin(a) * r * 1.55);
    ctx.stroke();
  }
  ctx.restore();
}

export class Ship {
  constructor(x, y) {
    const c = CONFIG.ship;
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.angle = -Math.PI / 2;
    this.turnVel = 0;            // 转向角速度（惯性：先给舵，船身再慢慢跟上）
    this.bank = 0;               // 转向侧倾（惯性视觉）
    this.roll = 0;               // 合成横摇（浪+转向）
    this.heave = 0;              // 随浪起伏位移
    this.maxHp = c.hp;          // 船坞「加固船肋」会覆盖
    this.hp = this.maxHp;
    // 局内船体成长：阶段决定外观缩放与碰撞半径；radius 是对外唯一碰撞出口（怪物/礁石都读它）
    const g = c.growth;
    this.stage = 1;
    this.stageScale = g ? g.stages[0].scale : 1;
    this.stageFlash = 0;        // 升阶瞬间的船体局部亮起（纯表现）
    this.skinId = 0;            // 船坞「船体涂装」解锁的外观形态
    // 船型熟练度（P18-B5）：等级/涂装/构件/称号，只做外观与规则标记，默认 1 级无变化
    this.masteryLevel = 1;
    this.masteryFlags = {};
    this.masteryPaint = null;
    this.masteryPart = '';
    this.masteryTitle = '';
    this.shipType = 'sail';     // 外观分支：sail / ram / lantern（蓝图船沿用既有外观分支）
    this.shipId = 'sail';       // 船型 id（sail / ram / lantern / ship_icebreaker / ship_fisher）
    this.artHullId = 'shipMainHull';
    this.shipRule = '';         // 规则级差异 id（见 js/shipRules.js）
    this.ruleCfg = {};
    this.metaSpeed = 0;         // 船坞「改良风帆」加成（叠加在局内风帆之上）
    this.attrSpeed = 0;         // 基础属性卡：航速（叠加倍率）
    this.attrTurn = 0;          // 基础属性卡：转向（叠加倍率）
    this.cdMul = 1;             // 基础属性卡：装填（武器冷却乘数）
    this.rangeMul = 1;          // 基础属性卡：射程（武器作用距离乘数）
    this.radius = g ? g.stages[0].radius : c.radius;
    this.wakeTimer = 0;
    this.speedNorm = 0;
    this.wavePush = { x: 0, y: 0 };
    this.riding = false;        // 顺浪借浪中（HUD 提示 + 速度加成）
    this.invincible = 0;        // 幽灵帆复活后的短暂无敌
    this.poison = 0;            // 中毒剩余时间（毒刺鱼）
    this.poisonDps = 0;
    this.shock = 0;             // 电麻剩余时间（电鳗：转向/极速下降）
    this.current = { x: 0, y: 0, k: 0 }; // 当前所受洋流（HUD/表现可读）
    // §6.2 跳浪：蓄力 → 腾空无敌 → 落地范围伤害
    this.jumpCharge = 0;
    this.airborne = 0;
    this.airLift = 0;
    this.jumpCd = 0;
    this.landed = null;         // 落地信息由 game 消费（范围伤害）
    // 冲撞主动技：突进剩余时间与方向
    this.ramming = 0;
    this.ramAngle = 0;
    // 操作轴冲刺：短时高速度位移（由 actions.js 写入，冲完自动归零）
    this.dashT = 0;
    this.dashSpeed = 0;
    this.dashAngle = 0;
    // 纯表现层动效：开炮后坐 / 加减速俯仰 / 停船轻晃（不参与任何数值与碰撞）
    this.recoil = 0;
    this._recoilAt = -9;
    this.lean = 0;
    this._prevSpd = 0;
    this.hurt = 0; // 受击闪烁余量（回血/免伤时也能一眼看出"刚挨了一下"）
    // 受击横摇（纯表现）：记录来源方向与衰减量，不参与航向/碰撞/数值
    this.hitShake = 0;
    this.hitDir = 0;
    this._lastHp = this.hp;
  }

  // P20-08：局内五船各自的永久外观分支（蓝图船不再只复用 ram/lantern 画法）
  _shipKind() {
    const id = this.shipId || '';
    if (id === 'ship_icebreaker') return 'icebreaker';
    if (id === 'ship_fisher') return 'fisher';
    return this.shipType || 'sail';
  }

  // 阶数推进：外观缩放与碰撞半径同步更新；返回是否跨阶（游戏层据此给横幅/震屏）
  setStage(stage, opts = {}) {
    const g = CONFIG.ship.growth;
    if (!g) return false;
    const s = Math.max(1, Math.min(g.maxStage, stage | 0));
    if (s === this.stage) return false;
    this.stage = s;
    const cfg = g.stages[s - 1];
    this.stageScale = cfg.scale;
    this.radius = cfg.radius;
    if (!opts.silent) this.stageFlash = 1;
    return true;
  }

  update(dt, input, sea, map, speedMul = 1) {
    const c = CONFIG.ship;
    const jump = CONFIG.sea.jump;
    if (this.invincible > 0) this.invincible = Math.max(0, this.invincible - dt);
    if (this.jumpCd > 0) this.jumpCd = Math.max(0, this.jumpCd - dt);
    if (this.dashT > 0) this.dashT = Math.max(0, this.dashT - dt);
    // 后坐余量衰减（约 0.22s 回正）：只影响船体绘制偏移，不改航向/速度
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 4.5);
    if (this.hurt > 0) this.hurt = Math.max(0, this.hurt - dt * 5);
    // 受击横摇约 0.18s 回正：短促一顿就恢复操控，不拖走位
    if (this.hitShake > 0) this.hitShake = Math.max(0, this.hitShake - dt * 5.5);
    // 升阶亮起约 1.2s：只做表现，不参与碰撞/数值
    if (this.stageFlash > 0) this.stageFlash = Math.max(0, this.stageFlash - dt * 0.85);
    // 单帧掉血超过 1.2 才算"挨打"（毒伤是持续小额扣血，不触发泛红）
    if (this._lastHp - this.hp > 1.2) this.hurt = 1;
    this._lastHp = this.hp;
    // 中毒：穿透护盾的持续掉血（毒刺鱼命中后生效）
    if (this.poison > 0) {
      this.poison = Math.max(0, this.poison - dt);
      this.hp -= this.poisonDps * dt * c.dmgTaken;
      if (this.hp <= 0) this._killedByPoison = true;
    }
    // 基础被动回复（附八）：只在存活时缓慢回血，靠走位而不是数值硬扛
    if (this.hp > 0) this.hp = Math.min(this.maxHp, this.hp + c.regen * dt);
    if (this.shock > 0) this.shock = Math.max(0, this.shock - dt);
    // 腾空：抛物线抬升 + 全程无敌；落地时留下落点
    if (this.airborne > 0) {
      this.airborne = Math.max(0, this.airborne - dt);
      const k = 1 - this.airborne / jump.airTime;
      this.airLift = Math.sin(Math.min(1, k) * Math.PI) * jump.height;
      this.invincible = Math.max(this.invincible, this.airborne);
      if (this.airborne <= 0) {
        this.airLift = 0;
        this.landed = { x: this.x, y: this.y };
      }
    }
    const airK = this.airborne > 0 ? 0.35 : 1;
    // 海面阵风强度：驱动帆腹鼓起与旗帜摆动（纯表现，不参与航速计算）
    this.gust = sea && typeof sea.gust === 'number' ? sea.gust : 0;

    // 突进冲角：沿冲刺方向持续加速（极速倍率在下方上限处放大）
    if (this.ramming > 0) {
      this.ramming = Math.max(0, this.ramming - dt);
      const ch = CONFIG.weapons.charge;
      this.vx += Math.cos(this.ramAngle) * ch.accel * dt;
      this.vy += Math.sin(this.ramAngle) * ch.accel * dt;
    }

    if (input.active && input.mag > 0) {
      this.vx += input.dx * input.mag * c.accel * speedMul * airK * dt;
      this.vy += input.dy * input.mag * c.accel * speedMul * airK * dt;
    }

    // 浪推：沿波高梯度下坡方向施力
    const grad = sea.gradientAt(this.x, this.y);
    const push = CONFIG.sea.pushForce;
    this.vx += -grad.gx * push * dt;
    this.vy += -grad.gy * push * dt;
    this.wavePush.x = -grad.gx * push;
    this.wavePush.y = -grad.gy * push;

    // 洋流：航道恒定推力（"高速公路"），顺流冲高危、逆流被拖住
    const cur = sea.currentAt ? sea.currentAt(this.x, this.y) : null;
    if (cur) {
      this.vx += cur.x * dt;
      this.vy += cur.y * dt;
      this.current = cur;
    }

    // 漩涡：向心吸力（§7.3 借弹射 or 怕被卷；2:00 还会浮出新漩涡）
    for (const v of [map.vortex, map.liveVortex]) {
      if (!v) continue;
      const vx = v.x - this.x, vy = v.y - this.y;
      const vd = Math.sqrt(vx * vx + vy * vy);
      const vr = v.r * (v.grow === undefined ? 1 : v.grow);
      if (vd < vr && vd > 1) {
        const k = (1 - vd / vr) * CONFIG.run.vortexPull * dt;
        this.vx += (vx / vd) * k;
        this.vy += (vy / vd) * k;
      }
    }

    const dragK = Math.exp(-c.drag * dt);
    this.vx *= dragK;
    this.vy *= dragK;
    // 冲刺：直接给位移速度，绕过正常加速度，短促可读；碰撞/边界仍走下面同一套
    if (this.dashT > 0) {
      this.vx = Math.cos(this.dashAngle) * this.dashSpeed;
      this.vy = Math.sin(this.dashAngle) * this.dashSpeed;
    }

    // 顺浪加成（§6.2 借浪）：只有船头方向与浪的下坡方向一致、且在浪峰上才触发
    const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    const gradMag = Math.sqrt(grad.gx * grad.gx + grad.gy * grad.gy);
    const align = speed > 1 && gradMag > 1e-5
      ? (this.vx * -grad.gx + this.vy * -grad.gy) / (speed * gradMag)
      : 0;
    this.riding = align > 0.35 && sea.heightAt(this.x, this.y) > 0.08;
    let maxSpeed = c.maxSpeed * speedMul * (1 + (this.sailBonus || 0) + (this.metaSpeed || 0) + (this.attrSpeed || 0));
    if (this.dashT > 0) maxSpeed = Math.max(maxSpeed, this.dashSpeed);
    if (this.riding) {
      maxSpeed *= 1 + CONFIG.sea.rideBoost;
    }
    // 雾墙边界（§6.3）：边缘雾带里极速下降，进雾找补给要算好退路
    const fog = CONFIG.fog;
    this.inFog = this.x < fog.width || this.x > map.width - fog.width
      || this.y < fog.width || this.y > map.height - fog.width;
    if (this.inFog) maxSpeed *= fog.slow;
    if (this.shock > 0) maxSpeed *= 0.72;  // 电鳗麻痹：极速与转向上限下降
    if (this.ramming > 0) maxSpeed *= CONFIG.weapons.charge.speedMul;
    if (speed > maxSpeed) {
      const k = maxSpeed / speed;
      this.vx *= k; this.vy *= k;
    }

    // 跳浪蓄力：顺浪高速才涨（对齐波向下坡即可，不要求正好在峰顶），蓄满自动起跳
    const jumpOk = align > 0.35 && speed > maxSpeed * jump.speedMin;
    if (this.airborne <= 0 && this.jumpCd <= 0 && jumpOk) {
      this.jumpCharge = Math.min(1, this.jumpCharge + dt / jump.chargeTime);
      if (this.jumpCharge >= 1) {
        this.jumpCharge = 0;
        this.airborne = jump.airTime;
        this.jumpCd = jump.cooldown;
        this.invincible = Math.max(this.invincible, jump.airTime);
      }
    } else {
      this.jumpCharge = Math.max(0, this.jumpCharge - dt * jump.decay);
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // 礁石碰撞（1:00 涨潮后 tide 礁石沉没，不再挡路）
    let shallow = false;
    for (const rock of map.rocks) {
      if (rock.sunk) {
        // 沉没礁石变成浅滩：不挡路，但拖慢船（"路通了，浅滩危险变多"）
        const sx = this.x - rock.x, sy = this.y - rock.y;
        const sr = rock.r * 1.5;
        if (sx * sx + sy * sy < sr * sr) shallow = true;
        continue;
      }
      const dx = this.x - rock.x, dy = this.y - rock.y;
      const rr = rock.r + this.radius * 0.8;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d;
        this.x = rock.x + nx * rr;
        this.y = rock.y + ny * rr;
        const vn = this.vx * nx + this.vy * ny;
        if (vn < 0) { this.vx -= vn * nx * 1.6; this.vy -= vn * ny * 1.6; }
      }
    }
    if (shallow) {
      const k = Math.exp(-CONFIG.run.shallowDrag * dt);
      this.vx *= k;
      this.vy *= k;
    }

    // 世界边界
    const m = 40;
    if (this.x < m) { this.x = m; this.vx = Math.abs(this.vx) * 0.5; }
    if (this.x > CONFIG.world.width - m) { this.x = CONFIG.world.width - m; this.vx = -Math.abs(this.vx) * 0.5; }
    if (this.y < m) { this.y = m; this.vy = Math.abs(this.vy) * 0.5; }
    if (this.y > CONFIG.world.height - m) { this.y = CONFIG.world.height - m; this.vy = -Math.abs(this.vy) * 0.5; }

    // 朝向：有输入时朝杆头方向转，松手后回正到实际航向（速度方向）；
    // 角速度带惯性追赶，既有"舵感"又保证 90° 转向约 0.13 秒内完成
    const spd = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    this.speedNorm = Math.min(1, spd / c.maxSpeed);
    // 加减速俯仰：加速时船身微微后沉、减速时前倾（纯表现，惯性更"重"）
    const dvDt = (spd - this._prevSpd) / Math.max(dt, 1e-3);
    this._prevSpd = spd;
    const leanT = clamp(dvDt / 1400, -0.7, 0.7);
    this.lean += (leanT - this.lean) * Math.min(1, dt * 6);
    const steer = input.active && input.mag > 0.04;
    if (steer || spd > 12) {
      const target = steer ? Math.atan2(input.dy, input.dx) : Math.atan2(this.vy, this.vx);
      let diff = target - this.angle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const turnMax = (c.turnMax || 18) * (1 + (this.attrTurn || 0));
      const desired = clamp(diff * (c.turnGain || 30), -turnMax, turnMax);
      const k = 1 - Math.exp(-(c.turnInertia || 30) * (this.shock > 0 ? 0.7 : 1) * dt);
      this.turnVel += (desired - this.turnVel) * k;
      this.angle += this.turnVel * dt;
      // 侧倾跟随角速度而不是逐帧角度差，转向惯性看起来更"重"
      const bankT = clamp(this.turnVel * (c.bankK || 0.009), -c.bankMax, c.bankMax);
      this.bank += (bankT - this.bank) * Math.min(1, dt * 8);
    } else {
      // 松手滑行：舵回中，船身自然回正
      this.turnVel *= Math.exp(-dt * 9);
      this.bank *= Math.exp(-dt * 4);
    }
    // 急转减速：舵角越大，船体切水阻力越高（满舵额外掉速，平舵几乎无感）
    if (this.airborne <= 0 && spd > 36) {
      const turnK = Math.min(1, Math.abs(this.turnVel) / ((c.turnMax || 9) * (1 + (this.attrTurn || 0))));
      if (turnK > 0.2) {
        const brake = Math.exp(-dt * (c.turnBrake || 0.5) * turnK);
        this.vx *= brake;
        this.vy *= brake;
      }
    }

    // 浪上横摇：横向波梯度 → 船体侧倾；随浪起伏：波高 → 垂直位移
    const rx = Math.cos(this.angle + Math.PI / 2), ry = Math.sin(this.angle + Math.PI / 2);
    const latGrad = grad.gx * rx + grad.gy * ry;
    const rollTarget = clamp(-latGrad * c.rollWaveK, -c.rollMax, c.rollMax) + this.bank;
    this.roll += (rollTarget - this.roll) * Math.min(1, dt * 5);
    this.heave = sea.heightAt(this.x, this.y) * 4;
  }

  render(ctx, cam, time = 0, images = null, rig = null) {
    const c = CONFIG.ship;
    const stage = this.stage || 1;
    const kind = this._shipKind();
    const sscale = this.stageScale || 1;
    const air = this.airLift || 0; // 跳浪腾空高度（影子留在水面）
    let px = this.x - cam.x, py = this.y - cam.y + this.heave;
    // 受击横摇：沿来源方向的垂直方向抖动，1→0 衰减；只改绘制坐标
    if (this.hitShake > 0) {
      const sway = Math.sin(this.hitShake * Math.PI * 3) * 4.2 * this.hitShake;
      px += Math.cos((this.hitDir || 0) + Math.PI / 2) * sway;
      py += Math.sin((this.hitDir || 0) + Math.PI / 2) * sway;
    }
    const L = c.hullLength, W = c.hullWidth;
    const hl = L / 2, hw = W / 2;
    // 战损表现：血量越低甲板裂纹/拖烟越明显，濒危时轻微侧倾（不参与碰撞）
    const hpK = clamp((this.hp || 0) / (this.maxHp || 1), 0, 1);

    // 开炮后坐：舷炮齐射时炮口会留下一帧满时长的火光，借它触发船体一顿
    // （只读表现数据，不向玩法层要事件；双舷同射，所以表现为沿船长后坐而非横移）
    let kick = this.recoil || 0;
    const cannon = rig && rig.cannon;
    if (cannon && cannon.flashes && cannon.flashes.length) {
      let newest = 0;
      for (let i = 0; i < cannon.flashes.length; i++) {
        if (cannon.flashes[i].t > newest) newest = cannon.flashes[i].t;
      }
      const mt = CONFIG.cannon.muzzleFlashTime || 0.08;
      if (newest >= mt - 1e-4 && time - this._recoilAt > 0.05) {
        kick = 1;
        this.recoil = 1;
        this._recoilAt = time;
      }
    }
    const kickK = kick * kick;

    // 分层渲染（路线图 P1「分层船」）：三船型各自一套船体贴图——
    // 船壳/甲板/炮门/艉楼用 Meowa 成品贴图（更清晰的剪影与明暗），
    // 帆、索具、桅顶旗、撞角、尾灯仍走矢量层叠加，保留受风/横摇动效。
    const artHullId = this.artHullId || (this.shipType === 'ram' ? 'shipRamHull'
      : this.shipType === 'lantern' ? 'shipLanternHull' : 'shipMainHull');
    const artHullSrc = this.artShip !== false && images ? images.get(artHullId) : null;
    const AH = artHullSrc ? L * 1.18 : L;
    const AW = artHullSrc
      ? AH * ((artHullSrc.naturalWidth || artHullSrc.width) / (artHullSrc.naturalHeight || artHullSrc.height))
      : W;

    // 水下投影（体积感；腾空时影子放大变淡）
    ctx.save();
    ctx.translate(px + 3, py + 6);
    ctx.rotate(this.angle + Math.PI / 2);
    if (sscale !== 1) ctx.scale(sscale, sscale);
    ctx.globalAlpha = air > 0 ? 0.2 : 0.35;
    if (air > 0) ctx.scale(1 + air * 0.006, 1 + air * 0.006);
    ctx.fillStyle = 'rgba(2,6,10,0.9)';
    ctx.beginPath();
    ctx.ellipse(0, 0, hw * 0.95, hl * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(px, py - air);
    ctx.rotate(this.angle + Math.PI / 2);
    if (sscale !== 1) ctx.scale(sscale, sscale); // 船体随阶数长大；碰撞半径在 setStage 同步
    // 后坐 / 加减速：沿船长方向真实后滑 + 船身压缩，再叠一点横摇"扭"一下
    ctx.translate(0, (kickK * 14 + this.lean * 9) * (air > 0 ? 0.3 : 1));
    ctx.scale(1, 1 + this.speedNorm * 0.018 - kickK * 0.06);
    // 停船轻晃：低速时补一点缓慢横摇，静止也不"钉"在水面上
    const idleRoll = (1 - this.speedNorm) * 0.012 * Math.sin(time * 1.15 + this.x * 0.004);
    // 濒危侧倾：血量 <18% 时整个船身向一侧微歪（表现层，不参与碰撞）
    const list = hpK < 0.18 ? (0.18 - hpK) / 0.18 * 0.055 : 0;
    const rollDraw = this.roll + idleRoll + list + kickK * 0.03;
    ctx.transform(1, rollDraw, rollDraw * 0.25, 1, 0, 0); // 横摇+侧倾+战损侧歪

    // ── 尾流 V 浪：速度越快拖得越长，补足尾迹颗粒之间的"线"（纯表现，压在海面之上）
    const wakeK = this.speedNorm || 0;
    const turnK = Math.min(1, Math.abs(this.turnVel) / (c.turnMax || 18)); // 满舵 0..1
    if (wakeK > 0.18) {
      ctx.save();
      ctx.strokeStyle = '#d8f0f1';
      ctx.lineWidth = 0.8 + wakeK * 1.2;
      const len = 14 + wakeK * 34;
      const outer = this.turnVel > 0 ? 1 : -1;
      for (const s of [-1, 1]) {
        // 转向时外侧尾浪更白：把"惯性"画在水面上
        ctx.globalAlpha = 0.07 + wakeK * 0.15 + (s === outer ? turnK * 0.12 : 0);
        ctx.beginPath();
        ctx.moveTo(s * hw * 0.78, hl * 0.72);
        ctx.quadraticCurveTo(s * hw * (1.25 + wakeK * 0.35), hl * 0.72 + len * 0.55,
          s * hw * (1.75 + wakeK * 0.55), hl * 0.72 + len);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 船体层：主力帆船用 Meowa 成品贴图，其余船型仍为手绘矢量（路线图 §1 资产分层）

    // ── 船头斜桅（向前伸的细杆，末端收细）；贴图船体已含斜桅，避免重复
    if (!artHullSrc) {
      ctx.strokeStyle = '#2a1d10';
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.6);
      ctx.lineTo(0, -hl - 16);
      ctx.stroke();
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = '#6b4e2c';
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.42);
      ctx.lineTo(0, -hl - 14);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    // ── 船首破浪白沫（速度越快越明显）
    const spdK = this.speedNorm || 0;
    if (spdK > 0.08) {
      ctx.save();
      ctx.globalAlpha = 0.3 + spdK * 0.5 + (this.riding ? 0.18 : 0);
      ctx.strokeStyle = '#dff3f4';
      ctx.lineWidth = 2.2 + (this.riding ? 0.6 : 0);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * hw * 0.3, -hl * 0.92);
        ctx.quadraticCurveTo(side * hw * 1.2, -hl * 0.58, side * hw * 1.4, -hl * 0.1);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!artHullSrc) {
    // ── 船壳（尖头梭形）：深木底 + 左侧受光 / 右侧背光
    this._hullPath(ctx, hl, hw, 1);
    ctx.fillStyle = '#2b1d11';
    ctx.fill();
    ctx.save();
    this._hullPath(ctx, hl, hw, 1);
    ctx.clip();
    const hullGrad = ctx.createLinearGradient(-hw, 0, hw, 0);
    hullGrad.addColorStop(0, '#6a4a2c');
    hullGrad.addColorStop(0.42, '#4d3520');
    hullGrad.addColorStop(1, '#2a1b0e');
    ctx.fillStyle = hullGrad;
    ctx.fillRect(-hw, -hl, W, L);
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#c9a878';
    ctx.fillRect(-hw, -hl, hw * 0.2, L);
    ctx.restore();
    ctx.strokeStyle = '#0d0805';
    ctx.lineWidth = 2.2;
    this._hullPath(ctx, hl, hw, 1);
    ctx.stroke();

    // ── 甲板（木色；板缝沿船长方向，符合俯视读法）
    this._hullPath(ctx, hl, hw, 0.76);
    const deckGrad = ctx.createLinearGradient(-hw * 0.7, 0, hw * 0.7, 0);
    deckGrad.addColorStop(0, '#94714a');
    deckGrad.addColorStop(0.5, '#7d5c34');
    deckGrad.addColorStop(1, '#5a4023');
    ctx.fillStyle = deckGrad;
    ctx.fill();

    ctx.save();
    this._hullPath(ctx, hl, hw, 0.76);
    ctx.clip();
    ctx.strokeStyle = 'rgba(38,24,10,0.45)';
    ctx.lineWidth = 0.9;
    for (let i = -3; i <= 3; i++) {
      const x = i * hw * 0.21;
      ctx.beginPath();
      ctx.moveTo(x, -hl * 0.95);
      ctx.lineTo(x, hl * 0.95);
      ctx.stroke();
    }
    // 甲板中央龙骨梁
    ctx.strokeStyle = 'rgba(48,30,12,0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -hl * 0.94);
    ctx.lineTo(0, hl * 0.94);
    ctx.stroke();
    ctx.restore();

    // ── 船舷栏（加厚内沿 + 冷光细边，读得出"船帮"）
    ctx.strokeStyle = '#3a2614';
    ctx.lineWidth = 3.2;
    this._hullPath(ctx, hl, hw, 0.95);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(200,170,120,0.26)';
    ctx.lineWidth = 1;
    this._hullPath(ctx, hl, hw, 0.99);
    ctx.stroke();

    // ── 甲板细节：舱口 / 木桶 / 缆绳盘
    ctx.fillStyle = '#3d2a17';
    ctx.fillRect(-hw * 0.28, -hl * 0.02, hw * 0.56, hl * 0.2);
    ctx.strokeStyle = 'rgba(210,180,130,0.22)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-hw * 0.28, -hl * 0.02, hw * 0.56, hl * 0.2);
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#4f3a22';
      ctx.beginPath();
      ctx.arc(s * hw * 0.42, -hl * 0.34, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,20,10,0.6)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(190,160,110,0.5)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(hw * 0.34, hl * 0.3, 3.4 - i * 1.1, 0, Math.PI * 2);
      ctx.stroke();
    }

    // ── 战损裂纹：沿两舷内沿（帆面之外），血量越低越明显
    if (hpK < 0.6) {
      const dmg = Math.min(1, (0.6 - hpK) / 0.6);
      ctx.save();
      ctx.strokeStyle = 'rgba(26,16,9,0.62)';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.55 + dmg * 0.4;
      const cracks = [
        [-hw * 0.92, -hl * 0.2, -hw * 0.72, -hl * 0.09, -hw * 0.58, -hl * 0.24],
        [hw * 0.9, hl * 0.14, hw * 0.68, hl * 0.05, hw * 0.52, hl * 0.19],
      ];
      for (const p of cracks) {
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(p[2], p[3]);
        ctx.lineTo(p[4], p[5]);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ── 艉楼（船尾高台 + 暖光舷窗）
    ctx.fillStyle = '#241708';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.62, hl * 0.44);
    ctx.lineTo(hw * 0.62, hl * 0.44);
    ctx.quadraticCurveTo(hw * 0.66, hl * 0.86, 0, hl * 0.92);
    ctx.quadraticCurveTo(-hw * 0.66, hl * 0.86, -hw * 0.62, hl * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6b4e2c';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.5, hl * 0.48);
    ctx.lineTo(hw * 0.5, hl * 0.48);
    ctx.quadraticCurveTo(hw * 0.52, hl * 0.8, 0, hl * 0.85);
    ctx.quadraticCurveTo(-hw * 0.52, hl * 0.8, -hw * 0.5, hl * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,206,122,0.85)';
    for (const wx of [-hw * 0.24, 0, hw * 0.24]) {
      ctx.fillRect(wx - 1.3, hl * 0.56, 2.6, 3.4);
    }

    // ── 炮门：随舷炮等级增加排数；炮管外伸，黄铜炮口
    const bsLv = rig && rig.weapons ? (rig.weapons.broadside || 1) : 1;
    const rows = bsLv >= 4 ? 3 : bsLv >= 2 ? 2 : 1;
    const ember = rig && rig.cannon && rig.cannon.evolved;
    for (let i = 0; i < rows; i++) {
      const gy = -hl * 0.26 + i * hl * 0.26;
      for (const side of [-1, 1]) {
        const bx = side * hw * 0.86;
        ctx.fillStyle = '#120a05';
        ctx.fillRect(side > 0 ? bx : bx - 4.4, gy - 2.2, 4.4, 4.4);
        ctx.fillStyle = '#1d1a16';
        ctx.fillRect(side > 0 ? bx + 3.6 : bx - 8, gy - 1.5, 4.4, 3);
        ctx.fillStyle = ember ? '#ffb060' : '#a8894e';
        ctx.fillRect(side > 0 ? bx + 7.4 : bx - 8.4, gy - 1.6, 1.6, 3.2);
      }
    }
    } else {
      // 船体层：Meowa 成品贴图（透明底）。
      // 先垫深色剪影（暗部），再垫一层略偏左上的冷青剪影（轮廓光），
      // 让船从低饱和海里"立"起来，而不是整屏融成一块。
      const silDark = _silCanvas(artHullSrc, ART.ink);
      const silRim = _silCanvas(artHullSrc, ART.verdigLight);
      if (silDark) {
        ctx.save();
        ctx.globalAlpha = 0.95;
        ctx.drawImage(silDark, -AW / 2 - 2.4, -AH / 2 - 2.4, AW + 4.8, AH + 4.8);
        if (silRim) {
          ctx.globalAlpha = 0.62;
          ctx.drawImage(silRim, -AW / 2 - 1.1, -AH / 2 - 1.8, AW + 2.2, AH + 2.2);
        }
        ctx.restore();
      }
      ctx.drawImage(artHullSrc, -AW / 2, -AH / 2, AW, AH);
    }

    this._drawHullSkin(ctx, artHullSrc ? AH : L, artHullSrc ? AW : W, time);
    this._drawMasteryPaint(ctx, artHullSrc ? AH : L, artHullSrc ? AW : W, time);
    this._drawStageParts(ctx, hl, hw, time);

    // 帆装按阶数长（撞角船不张帆，靠铁甲/撞角认船）：
    // 第 1 阶只有主桅一面小帆（小舢板）→ 第 2 阶加前帆与索具 → 第 3 阶再上船头三角帆与舵。
    // 注意：必须画在船体贴图之上，否则帆被不透明船体盖住（此前就画在下面，导致"看不出进化"）。
    if (kind !== 'ram') {
    // ── 索具：艏斜桅→前桅→主桅→艉 + 两舷侧支索（让船读起来"有结构"）
    // 桅位：贴图船体的桅杆落点按贴图比例取；矢量船沿用原比例
    const mastForeY = artHullSrc ? -AH * 0.154 : -L * 0.2;
    const mastMainY = artHullSrc ? AH * 0.175 : L * 0.12;
    const bowTipY = artHullSrc ? -AH * 0.5 + 3 : -hl - 14;
    const sternY = artHullSrc ? AH * 0.5 - 8 : hl * 0.5;

    // ── 索具：第 2 阶起才有（先"加固"，再"张帆"）；转向时中心索具随惯性轻摆
    const rigSway = clamp(this.turnVel * 0.12, -2.2, 2.2);
    if (stage >= 2) {
    ctx.strokeStyle = 'rgba(26,18,9,0.5)';
    ctx.lineWidth = 0.9;
    for (const [y1, y2] of [[bowTipY, mastForeY], [mastForeY, mastMainY], [mastMainY, sternY]]) {
      ctx.beginPath();
      ctx.moveTo(0, y1);
      ctx.quadraticCurveTo(1.4 + rigSway, (y1 + y2) / 2, 0, y2);
      ctx.stroke();
    }
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, mastForeY);
      ctx.lineTo(s * hw * 0.8, -hl * 0.26);
      ctx.moveTo(0, mastMainY);
      ctx.lineTo(s * hw * 0.84, hl * 0.1);
      ctx.moveTo(0, mastMainY);
      ctx.lineTo(s * hw * 0.78, hl * 0.4);
      ctx.stroke();
    }
    }

    // ── 帆与桅杆（前桅小帆 + 主桅大帆 + 船头三角帆）
    // 顺浪满帆：借浪时帆腹再鼓一档，配 HUD 的「顺浪 +26%」形成因果闭环；
    // 海面阵风（sea.gust）也会把帆腹吹鼓、让帆缘与桅旗抖得更明显。
    const gust = Math.max(0, Math.min(1, this.gust || 0));
    const billow = Math.min(1.35, 0.38 + this.speedNorm * 0.58 + (this.riding ? 0.22 : 0) + gust * 0.14);
    const flutter = Math.sin(time * 3.1) * 0.06 * (1 - this.speedNorm)
      + Math.sin(time * 5.4 + this.x * 0.01) * 0.018 * gust;

    // 船头三角帆：第 3 阶才有（船头尖 → 前桅，收窄一些，别把船体盖成白块）
    if (stage >= 3) {
    const jibStartY = artHullSrc ? bowTipY + 2 : -hl - 10;
    const jibEndY = artHullSrc ? mastForeY - 2 : -hl * 0.24;
    ctx.beginPath();
    ctx.moveTo(0, jibStartY);
    ctx.quadraticCurveTo(hw * (0.38 + billow * 0.2), (jibStartY + jibEndY) * 0.55, 0, jibEndY);
    ctx.closePath();
    ctx.fillStyle = ART.paper;
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = ART.paperDim;
    ctx.beginPath();
    ctx.moveTo(0, (jibStartY + jibEndY) * 0.5);
    ctx.quadraticCurveTo(hw * 0.22, (jibStartY + jibEndY) * 0.55, 0, jibEndY);
    ctx.closePath();
    ctx.fill();
    }

    // 帆要"读得出进化"：主帆再放大一档（原来 0.66W×0.2L 太小，远看像甲板花纹）
    // 灯船是渔船：帆收一档，把辨识度让给船灯与渔网
    const sailK = kind === 'lantern' ? 0.76 : kind === 'fisher' ? 0.72 : kind === 'icebreaker' ? 0.94 : 1;
    const torn = hpK < 0.45 ? Math.min(1, (0.45 - hpK) / 0.45) : 0;
    const foreSailW = (artHullSrc ? W * 0.74 : W * 0.84) * sailK;
    const mainSailW = (artHullSrc ? W * 0.9 : W * 1.0) * sailK;
    const foreSailL = (artHullSrc ? L * 0.22 : L * 0.24) * sailK;
    const mainSailL = (artHullSrc ? L * 0.3 : L * 0.32) * sailK;
    // 第 1 阶：一面"斜杠小三角帆"，缩到 1/8 屏也一眼是帆船；第 2 阶起换成双面方帆
    const solo = stage < 2;
    if (solo) {
      // 小帆船：帆要压过整条船身，否则远看只是甲板上的一块白斑
      this._lateenSail(ctx, mastMainY - mainSailL * 0.34, mainSailW * 1.55, mainSailL * 1.85, billow, flutter, time);
    } else {
      this._mastSail(ctx, mastForeY, foreSailW, foreSailL, billow, flutter + 0.02, time, 0);  // 前桅
      this._mastSail(ctx, mastMainY, mainSailW, mainSailL, billow, flutter, time + 1.3, torn);  // 主桅
    }

    // ── 舵（船尾，第 3 阶成型）
    if (stage >= 3) {
    ctx.fillStyle = '#2c1e10';
    ctx.fillRect(-1.5, hl * 0.8, 3, 6);
    }
    }

    // 船型标记最后画：灯船灯晕/渔网、撞角船铁甲要压在帆与构件之上，否则被帆挡住
    this._drawShipType(ctx, L, W, time);
    if (rig) this._drawRig(ctx, rig, L, W, time);
    // P19-04：进化后的持续形变层（15 条进化各有可辨剪影，不依赖一次性粒子）
    if (rig) this._drawEvoForms(ctx, rig, hl, hw, time);
    if (rig) this._drawHullMods(ctx, rig, hl, hw, time);
    if (this.stageFlash > 0) this._drawStageFlash(ctx, hl, hw, time);

    // ── 战损：船尾拖烟 / 濒危余烬（只读本船血量，纯表现；裂纹在船帮内侧单独绘制）
    if (hpK < 0.6) {
      const dmg = Math.min(1, (0.6 - hpK) / 0.6);
      ctx.save();
      // 船尾拖烟：三缕循环上飘，越残越快
      for (let i = 0; i < 3; i++) {
        const ph = (time * (0.42 + dmg * 0.25) + i * 0.37) % 1;
        ctx.globalAlpha = (1 - ph) * (0.18 + dmg * 0.24);
        ctx.fillStyle = '#2b241f';
        ctx.beginPath();
        ctx.arc((i - 1) * hw * 0.16 + Math.sin(time * 1.7 + i * 2) * 2.5,
          hl * 0.55 + ph * 18, 2.6 + ph * 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // 濒危余烬：两舷帮边跳动的橙色火点
      if (hpK < 0.22) {
        for (let i = 0; i < 4; i++) {
          const side = i % 2 ? 1 : -1;
          const fl = 0.5 + 0.5 * Math.sin(time * 11 + i * 2.1);
          ctx.globalAlpha = 0.32 + fl * 0.42;
          ctx.fillStyle = '#ff8a3c';
          ctx.beginPath();
          ctx.arc(side * hw * (0.78 + (i >> 1) * 0.1), hl * (0.16 + (i >> 1) * 0.12),
            1.5 + fl * 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 成品船体美术：Meowa 生成的俯视图替换手绘甲板观感（矢量层保留在下方，炮口/帆影仍可叠）
    const artShip = images && images.get('shipArt');
    if (artShip && this.artShip !== false && !artHullSrc) {
      const ah = L * 1.14;
      const aw = ah * (artShip.naturalWidth || artShip.width) / (artShip.naturalHeight || artShip.height);
      ctx.drawImage(artShip, -aw / 2, -ah / 2, aw, ah);
      // 局部提亮：只抬帆面与船首，用普通叠加，不再用 lighter 发光
      const lit = images.get('shipArtLit');
      if (lit) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.drawImage(lit, -aw / 2, -ah / 2, aw, ah);
        ctx.restore();
      }
    }

    // 受击闪红：刚挨打时整船轮廓短促泛红（约 0.2s）
    if (this.hurt > 0) {
      ctx.save();
      ctx.globalAlpha = 0.4 * this.hurt;
      ctx.fillStyle = '#ff5a3c';
      this._hullPath(ctx, hl, hw, 1);
      ctx.fill();
      ctx.restore();
    }

    // 开炮后坐：两舷炮位各溅起两小簇白沫，与炮口火光同步（贴船帮外侧，不盖甲板与帆）
    if (kickK > 0.02) {
      ctx.save();
      ctx.fillStyle = '#eaf7f8';
      ctx.globalAlpha = 0.34 * kickK;
      for (const s of [-1, 1]) {
        for (const oy of [-hl * 0.24, hl * 0.1]) {
          ctx.beginPath();
          ctx.ellipse(s * hw * 1.06, oy, 4 + kickK * 3, 1.5 + kickK * 1.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    // P20-08：接 P20-06 三阶船图 —— 船尾甲板铜印（常态小徽记，抬升局内辨识）
    const crest = images && images.get(`p20Ship_${kind}_s${stage}`);
    if (crest) {
      const cr = Math.max(6.6, hw * 0.40);
      const cx = 0, cy = hl * 0.60;
      ctx.save();
      ctx.globalAlpha *= 0.96;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(6,22,27,0.82)';
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, cr - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(crest, cx - cr, cy - cr, cr * 2, cr * 2);
      ctx.restore();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = ART.amber;
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(cx, cy, cr + 1.4, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // P20-08：升阶瞬间在船顶亮出 P20-06 对应阶船图（短暂铭牌，淡出；不参与判定）
    if (this.stageFlash > 0) {
      const stamp = images && images.get(`p20Ship_${kind}_s${stage}`);
      if (stamp) {
        const a = Math.min(1, this.stageFlash * 1.5);
        const sz = 92;
        const sx = px, sy = py - air - 92;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(6,22,27,0.78)';
        ctx.beginPath(); ctx.arc(sx, sy, sz * 0.52, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = ART.ink; ctx.lineWidth = 4; ctx.stroke();
        ctx.strokeStyle = ART.amber; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(sx, sy, sz * 0.52 + 2.5, 0, Math.PI * 2); ctx.stroke();
        ctx.drawImage(stamp, sx - sz / 2, sy - sz / 2, sz, sz);
        ctx.restore();
      }
    }
  }

  // 局内逐阶长出的外挂构件（与船型查看层同源）：第 1 阶只有船体，第 2 阶炮位+撞角，第 3 阶帆索+舵轮+甲板灯
  _drawStageParts(ctx, hl, hw, time) {
    const stage = this.stage || 1;
    if (stage < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 撞角：船首包铁尖刺 + 中线高光（撞角/破冰/渔火各有专用船首，不再叠通用尖刺）
    const kind = this._shipKind();
    if (kind !== 'ram' && kind !== 'icebreaker' && kind !== 'fisher') {
    ctx.beginPath();
    ctx.moveTo(0, -hl - 14);
    ctx.lineTo(-hw * 0.3, -hl * 0.9);
    ctx.lineTo(hw * 0.3, -hl * 0.9);
    ctx.closePath();
    ctx.fillStyle = ART.slateLight;
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = shipHexA(ART.paperLight, 0.8);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -hl - 13);
    ctx.lineTo(0, -hl * 0.92);
    ctx.stroke();
    }
    // 舷侧炮位：第 2 阶两排、第 3 阶三排，炮管主动探出船帮（与查看层一致的构件语汇）
    const gunRows = stage >= 3 ? 3 : 2;
    for (let i = 0; i < gunRows; i++) {
      const gy = -hl * 0.18 + i * hl * 0.22;
      for (const side of [-1, 1]) {
        const bx = side * hw * 0.86;
        ctx.fillStyle = ART.ink;
        ctx.fillRect(side > 0 ? bx : bx - 5, gy - 2.5, 5, 5);
        ctx.fillStyle = ART.slate;
        ctx.fillRect(side > 0 ? bx + 4.5 : bx - 9.5, gy - 1.4, 5, 2.8);
        ctx.fillStyle = ART.paper;
        ctx.fillRect(side > 0 ? bx + 9 : bx - 10, gy - 1.1, 1.8, 2.2);
      }
    }
    if (stage >= 3) {
      // 帆索：从桅心拉向两舷与艉部的支索
      ctx.strokeStyle = 'rgba(160,178,170,0.55)';
      ctx.lineWidth = 0.8;
      const top = { x: 0, y: -hl * 0.2 };
      for (const p of [
        { x: -hw * 0.86, y: hl * 0.16 },
        { x: hw * 0.86, y: hl * 0.16 },
        { x: -hw * 0.52, y: hl * 0.62 },
        { x: hw * 0.52, y: hl * 0.62 },
      ]) {
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      // 舵轮
      const wy = hl * 0.62, wr = Math.max(3, hw * 0.2);
      ctx.strokeStyle = 'rgba(216,199,164,0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, wy, wr, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * wr, wy + Math.sin(a) * wr);
        ctx.lineTo(-Math.cos(a) * wr, wy - Math.sin(a) * wr);
        ctx.stroke();
      }
      // 甲板灯
      const lx = hw * 0.36, ly = hl * 0.3;
      const pulse = 0.72 + 0.28 * Math.sin(time * 3.1);
      lampTicks(ctx, lx, ly, 11, ART.amberLight, 0.50 + 0.25 * pulse);
      ctx.fillStyle = ART.amberLight;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 升阶瞬间：船体轮廓 + 新构件位置短促亮起（纯表现，不参与数值）
  _drawStageFlash(ctx, hl, hw, time) {
    const k = this.stageFlash;
    const stage = this.stage || 1;
    ctx.save();
    ctx.globalAlpha = 0.14 + 0.4 * k;
    ctx.strokeStyle = '#ffd98e';
    ctx.lineWidth = 1.2 + 2.4 * k;
    this._hullPath(ctx, hl * 1.02, hw * 1.02, 1);
    ctx.stroke();
    // 新构件位置补亮：撞角 → 两舷炮位 → 舵轮/甲板灯
    const dots = [{ x: 0, y: -hl - 4 }];
    if (stage >= 2) {
      for (let i = 0; i < 3; i++) {
        const gy = -hl * 0.18 + i * hl * 0.22;
        dots.push({ x: hw * 0.9, y: gy }, { x: -hw * 0.9, y: gy });
      }
    }
    if (stage >= 3) {
      dots.push({ x: 0, y: hl * 0.62 }, { x: hw * 0.36, y: hl * 0.3 });
    }
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      const p = 0.55 + 0.45 * Math.sin(time * 9 + i);
      ctx.globalAlpha = k * 0.75 * p;
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath();
      ctx.arc(d.x, d.y, 1.6 + 1.6 * p, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 船型外观：三船型要"一眼认得出"（缩到拇指大也分得开）
  //   帆船 = 高桅帆装；撞角船 = 包铁船首 + 长撞角 + 两舷铁甲条；灯船 = 船尾大灯 + 船头小灯 + 两舷渔网
  // 只做表现，数值在 CONFIG.ships
  _drawShipType(ctx, L, W, time) {
    const hl = L / 2, hw = W / 2;
    const stage = this.stage || 1;
    const kind = this._shipKind();
    if (kind === 'icebreaker') {
      _drawIcebreakerLook(ctx, hl, hw, stage, time);
      return;
    }
    if (kind === 'fisher') {
      _drawFisherLook(ctx, hl, hw, stage, time);
      return;
    }
    if (kind === 'ram') {
      ctx.save();
      // 两舷铁甲条：包铁是撞角船的识别符，第 1 阶就有，第 2 阶起加厚
      const plateK = stage >= 2 ? 1 : 0.68;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const y0 = -hl * 0.2 + i * hl * 0.28;
          ctx.beginPath();
          ctx.moveTo(side * hw * 0.98, y0);
          ctx.lineTo(side * hw * 0.58, y0 + hl * 0.04);
          ctx.lineTo(side * hw * 0.58, y0 + hl * 0.17);
          ctx.lineTo(side * hw * 0.98, y0 + hl * 0.21);
          ctx.closePath();
          ctx.globalAlpha = 0.92 * plateK;
          ctx.fillStyle = ART.slate;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = ART.ink;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = ART.paperLight;
          for (const ry of [0.07, 0.14]) {
            ctx.beginPath();
            ctx.arc(side * hw * 0.86, y0 + hl * ry, 1.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      // 船首包铁带（加宽加深：小尺寸下也要"一眼是铁船头"）
      ctx.fillStyle = ART.slate;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.74, -hl * 0.66);
      ctx.quadraticCurveTo(0, -hl * 1.04, hw * 0.74, -hl * 0.66);
      ctx.lineTo(hw * 0.6, -hl * 0.5);
      ctx.quadraticCurveTo(0, -hl * 0.86, -hw * 0.6, -hl * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = shipHexA(ART.iceLight, 0.72);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.7, -hl * 0.68);
      ctx.quadraticCurveTo(0, -hl * 1.06, hw * 0.7, -hl * 0.68);
      ctx.stroke();
      // 破浪铁角：第 1 阶 hl*0.34，第 2 阶起 hl*0.62（局内成长看得见）
      const ramLen = stage >= 2 ? hl * 0.62 : hl * 0.36;
      ctx.beginPath();
      ctx.moveTo(0, -hl - ramLen);
      ctx.lineTo(7.2, -hl * 0.72);
      ctx.lineTo(0, -hl * 0.54);
      ctx.lineTo(-7.2, -hl * 0.72);
      ctx.closePath();
      ctx.fillStyle = ART.slateLight;
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -hl - ramLen + 1);
      ctx.lineTo(2.4, -hl * 0.7);
      ctx.lineTo(0, -hl * 0.58);
      ctx.closePath();
      ctx.fillStyle = ART.iceLight;
      ctx.fill();
      // 倒刺：第 2 阶起，撞角读起来更"凶"
      if (stage >= 2) {
        ctx.fillStyle = ART.slate;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * 6.4, -hl * 0.62);
          ctx.lineTo(side * 14, -hl * 0.5);
          ctx.lineTo(side * 5.6, -hl * 0.44);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = ART.ink;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }
      // 刃口高光 + 铆钉
      ctx.strokeStyle = shipHexA(ART.paperLight, 0.8);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -hl - ramLen + 1);
      ctx.lineTo(0, -hl * 0.57);
      ctx.stroke();
      ctx.fillStyle = ART.paper;
      for (const p of [[-2.4, -hl * 0.8], [2.4, -hl * 0.8], [0, -hl * 0.9]]) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (kind === 'lantern') {
      ctx.save();
      const pulse = 0.78 + 0.22 * Math.sin(time * 3.2);
      // 一盏灯：墨色灯杆 + 柔和琥珀光晕 + 灯罩 + 纸白灯芯
      const lamp = (x, y, k) => {
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 2.4 * k;
        ctx.beginPath();
        ctx.moveTo(x * 0.42, y);
        ctx.quadraticCurveTo(x, y - 6 * k, x, y - 16 * k);
        ctx.stroke();
        ctx.strokeStyle = ART.woodLight;
        ctx.lineWidth = 1.1 * k;
        ctx.beginPath();
        ctx.moveTo(x * 0.44, y);
        ctx.quadraticCurveTo(x + 0.6 * k, y - 6 * k, x + 0.6 * k, y - 15 * k);
        ctx.stroke();
        lampTicks(ctx, x, y - 21 * k, 24 * k, ART.amberLight, 0.42 + 0.24 * pulse, 1.7 * k);
        ctx.fillStyle = ART.amber;
        ctx.beginPath();
        ctx.arc(x, y - 21 * k, 8 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 1.8 * k;
        ctx.stroke();
        ctx.fillStyle = ART.amberLight;
        ctx.beginPath();
        ctx.arc(x - 1 * k, y - 22 * k, 3.2 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ART.paperLight;
        ctx.beginPath();
        ctx.arc(x - 1.2 * k, y - 22.3 * k, 1.4 * k, 0, Math.PI * 2);
        ctx.fill();
      };
      // 船尾大灯（第 1 阶）
      lamp(hw * 0.66, hl * 0.5, 1.15);
      // 船头小灯（第 2 阶）
      if (stage >= 2) lamp(-hw * 0.6, -hl * 0.32, 0.8);
      // 两舷渔网（第 3 阶）：三张下垂的网 + 网浮，灯船"捕灯引鱼"的身份
      if (stage >= 3) {
        ctx.strokeStyle = shipHexA(ART.paper, 0.62);
        ctx.lineWidth = 1.2;
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const y0 = -hl * 0.48 + i * hl * 0.4;
            ctx.beginPath();
            ctx.moveTo(side * hw * 0.9, y0);
            ctx.quadraticCurveTo(side * hw * 1.2, y0 + hl * 0.18, side * hw * 0.9, y0 + hl * 0.36);
            ctx.stroke();
            ctx.fillStyle = ART.amber;
            ctx.beginPath();
            ctx.arc(side * hw * 1.13, y0 + hl * 0.2, 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = ART.ink;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }

  // 构筑形态（§2 支柱1 "船=主角"）：已获得的武器以部件形式挂在船体上，Build 成型肉眼可见
  // rig 传入玩家对象（读 weapons 与各武器 evolved）
  _drawRig(ctx, p, L, W, time) {
    if (!p || !p.weapons) return;
    const w = p.weapons;
    const hl = L / 2, hw = W / 2;

    // 舷侧火炮：Lv2 起船壳两侧露出炮管，Lv3 三排；进化后炮口带余烬光
    // 第 1 阶胚船不露炮位（成长阶段优先于武器等级的外观）
    if (w.broadside >= 2 && (this.stage || 1) >= 2) {
      const rows = w.broadside >= 3 ? 3 : 2;
      const glow = p.cannon && p.cannon.evolved;
      const wa = WEAPON_ART.broadside;
      for (let i = 0; i < rows; i++) {
        const gy = L * 0.02 + i * L * 0.13;
        for (const side of [-1, 1]) {
          const bx = side > 0 ? hw * 0.78 : -hw * 0.78 - 7;
          ctx.fillStyle = ART.ink;
          ctx.fillRect(bx, gy - 1.8, 7, 3.6);
          ctx.fillStyle = glow ? wa.glow : ART.slate;
          ctx.fillRect(side > 0 ? bx + 6 : bx, gy - 0.9, 2.2, 1.8);
        }
      }
    }

    // 引雷桅杆：船尾左舷细杆 + 顶端电光；进化成风暴之心后弧光外溢
    if (w.lightning > 0) {
      const evo = p.lightning && p.lightning.evolved;
      const wa = WEAPON_ART.lightning;
      const mx = -hw * 0.55;
      const my = hl * 0.28;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx, my - 18);
      ctx.stroke();
      ctx.strokeStyle = evo ? wa.light : ART.woodLight;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(mx - 0.5, my);
      ctx.lineTo(mx - 0.5, my - 17);
      ctx.stroke();
      lampTicks(ctx, mx, my - 19, 8, wa.light, evo ? 0.62 : 0.34, 1.3);
      ctx.fillStyle = evo ? wa.light : wa.main;
      ctx.beginPath();
      ctx.arc(mx, my - 19, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1;
      ctx.stroke();
      if (evo) {
        ctx.strokeStyle = shipHexA(wa.light, 0.55 + Math.sin(time * 9) * 0.2);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(mx, my - 19);
        ctx.lineTo(mx + 4, my - 25);
        ctx.lineTo(mx + 1, my - 29);
        ctx.stroke();
      }
    }

    // 路线图 §3 五把新武器的船体构件（Build 成型肉眼可见）
    if (w.mine > 0) {
      // 船尾水雷架
      const wa = WEAPON_ART.mine;
      ctx.fillStyle = wa.main;
      ctx.beginPath();
      ctx.arc(0, hl * 0.82, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 3, hl * 0.82 + Math.sin(a) * 3);
        ctx.lineTo(Math.cos(a) * 5.4, hl * 0.82 + Math.sin(a) * 5.4);
        ctx.stroke();
      }
      if (p.mine && p.mine.evolved) {
        ctx.fillStyle = wa.glow;
        ctx.beginPath();
        ctx.arc(0, hl * 0.82, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (w.beacon > 0) {
      // 船头灯室
      const wa = WEAPON_ART.beacon;
      lampTicks(ctx, 0, -hl * 0.66, 10, wa.light, 0.45, 1.4);
      ctx.fillStyle = p.beacon && p.beacon.evolved ? wa.light : wa.main;
      ctx.beginPath();
      ctx.arc(0, -hl * 0.66, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    if (w.ballista > 0) {
      // 船头弩架
      const wa = WEAPON_ART.ballista;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-6, -hl * 0.86);
      ctx.lineTo(6, -hl * 0.86);
      ctx.stroke();
      ctx.strokeStyle = p.ballista && p.ballista.evolved ? wa.light : wa.main;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-5.4, -hl * 0.86 - 0.4);
      ctx.lineTo(5.4, -hl * 0.86 - 0.4);
      ctx.stroke();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.7);
      ctx.lineTo(0, -hl * 0.99);
      ctx.stroke();
      ctx.strokeStyle = wa.main;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.74);
      ctx.lineTo(0, -hl * 0.96);
      ctx.stroke();
    }
    if (w.whalesong > 0) {
      // 船首鲸骨号角
      const wa = WEAPON_ART.whalesong;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -hl * 0.76, 4, Math.PI * 0.2, Math.PI * 1.3);
      ctx.stroke();
      ctx.strokeStyle = p.whalesong && p.whalesong.evolved ? wa.light : wa.main;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -hl * 0.76, 4, Math.PI * 0.2, Math.PI * 1.3);
      ctx.stroke();
    }
    if (w.trawl > 0) {
      // 船尾拖网绞盘：木辊 + 向后张开的网纲
      const evo = p.trawl && p.trawl.evolved;
      ctx.strokeStyle = evo ? '#ffd98e' : '#8a7a58';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, hl * 0.56, 3.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-2.4, hl * 0.56);
      ctx.lineTo(-5.5, hl * 0.78);
      ctx.moveTo(2.4, hl * 0.56);
      ctx.lineTo(5.5, hl * 0.78);
      ctx.stroke();
    }
    if (w.depthcharge > 0) {
      // 船头深弹抛架：两枚深色弹筒
      const evo = p.depthcharge && p.depthcharge.evolved;
      ctx.fillStyle = '#263034';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * 5, -hl * 0.72, 3.2, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = evo ? '#ffd98e' : '#b8aa80';
        ctx.fillRect(s * 5 - 0.8, -hl * 0.72 - 3.6, 1.6, 1.8);
        ctx.fillStyle = '#263034';
      }
    }
    if (w.whaleoil > 0) {
      // 船头鲸油喷筒：短粗喷管 + 琥珀油环
      const evo = p.whaleoil && p.whaleoil.evolved;
      ctx.strokeStyle = evo ? '#ffcf8a' : '#6a5a3c';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.58);
      ctx.lineTo(0, -hl * 0.86);
      ctx.stroke();
      ctx.fillStyle = evo ? '#ffd98e' : '#c8a860';
      ctx.beginPath();
      ctx.arc(0, -hl * 0.86, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // P21-05 三把新武器的船体构件
    if (w.cleaver > 0) {
      // 船首横斧：短柄 + 弧刃
      const wa = WEAPON_ART.cleaver;
      const evo = p.cleaver && p.cleaver.evolved;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -hl * 0.80);
      ctx.lineTo(0, -hl * 1.02);
      ctx.stroke();
      ctx.strokeStyle = evo ? wa.light : wa.main;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -hl * 0.90, 6.4, -Math.PI * 0.86, -Math.PI * 0.14);
      ctx.stroke();
      if (evo) {
        ctx.strokeStyle = wa.glow;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, -hl * 0.90, 8.4, -Math.PI * 0.80, -Math.PI * 0.20);
        ctx.stroke();
      }
    }
    if (w.tether > 0) {
      // 船尾绞盘 + 钩索盘
      const wa = WEAPON_ART.tether;
      const evo = p.tether && p.tether.evolved;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, hl * 0.62, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = evo ? wa.light : wa.main;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, hl * 0.62, 2.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, hl * 0.62);
      ctx.lineTo(0, hl * 0.86);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, hl * 0.88, 2.2, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
      if (evo) {
        ctx.strokeStyle = wa.glow;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, hl * 0.62, 5.8, Math.PI * 0.2, Math.PI * 1.8);
        ctx.stroke();
      }
    }
    if (w.ricochet > 0) {
      // 船尾回旋刃架
      const wa = WEAPON_ART.ricochet;
      const evo = p.ricochet && p.ricochet.evolved;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, hl * 0.56, 5.2, -0.75, 1.45);
      ctx.stroke();
      ctx.strokeStyle = evo ? wa.light : wa.main;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, hl * 0.56, 5.2, -0.75, 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, hl * 0.56);
      ctx.lineTo(0, hl * 0.72);
      ctx.stroke();
    }
    // 照明灯笼：船尾挂灯 + 暖光（P19-10 起无进化形态，保留 evolved 渲染兜底）
    if (w.lantern > 0) {
      const evo = p.lantern && p.lantern.evolved;
      const wa = WEAPON_ART.lantern;
      const lx = hw * 0.5, ly = hl * 0.4;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 10);
      ctx.lineTo(lx, ly - 4);
      ctx.stroke();
      lampTicks(ctx, lx, ly, evo ? 18 : 13, evo ? ART.verdigLight : wa.light, evo ? 0.62 : 0.48, 1.6);
      ctx.fillStyle = evo ? ART.verdigLight : wa.main;
      ctx.beginPath();
      ctx.arc(lx, ly, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = evo ? ART.paperLight : wa.light;
      ctx.beginPath();
      ctx.arc(lx - 0.8, ly - 0.8, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // P19-04 进化形变：15 条进化各自在船体/武器上留下持续可见的剪影变化。
  // 只读 rig（玩家对象）里的 evolved / variant，不改任何碰撞、数值与判定。
  _drawEvoForms(ctx, p, hl, hw, time) {
    if (!p) return;
    const w = p.weapons || {};
    const t = time || 0;
    const outline = (fill, lw = 1.8) => {
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = ART.ink; ctx.lineWidth = lw;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    };
    const ink = (lw = 1.6, color = ART.ink) => {
      ctx.strokeStyle = color; ctx.lineWidth = lw;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    };
    const ring = (x, y, r, fill, lw = 1.6) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); outline(fill, lw);
    };
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    ctx.save();

    // 1. 连环炮阵：两舷铜甲炮廊 + 三排双管炮口（进化前只有小炮门）
    //    裂浪重炮：每舷一尊超长裂浪重炮 + 青色瞄准鳍，不再铺炮廊
    if (p.cannon && p.cannon.evolved) {
      const wa = WEAPON_ART.broadside;
      const cannonBranch = p.cannon.variant === 'branch';
      if (cannonBranch) {
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * hw * 0.92, -hl * 0.16);
          ctx.lineTo(side * hw * 1.20, -hl * 0.10);
          ctx.lineTo(side * hw * 1.20, hl * 0.10);
          ctx.lineTo(side * hw * 0.92, hl * 0.16);
          ctx.closePath();
          outline('#3a2a1c', 2.0);
          // 长炮管
          ctx.beginPath();
          ctx.moveTo(side * hw * 1.04, 0);
          ctx.lineTo(side * hw * 1.92, 0);
          ink(7.2);
          ctx.beginPath();
          ctx.moveTo(side * hw * 1.04, 0);
          ctx.lineTo(side * hw * 1.90, 0);
          ink(3.4, '#bfe8ff');
          // 炮口箍与瞄准鳍
          ring(side * hw * 1.86, 0, 5.0, '#8fe8ff', 1.6);
          ctx.beginPath();
          ctx.moveTo(side * hw * 1.38, -6);
          ctx.lineTo(side * hw * 1.62, -13);
          ctx.lineTo(side * hw * 1.72, -3);
          ctx.closePath();
          outline('#8fe8ff', 1.4);
          ctx.beginPath();
          ctx.moveTo(side * hw * 1.38, 6);
          ctx.lineTo(side * hw * 1.62, 13);
          ctx.lineTo(side * hw * 1.72, 3);
          ctx.closePath();
          outline('#8fe8ff', 1.4);
        }
      } else {
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * hw * 1.02, -hl * 0.38);
          ctx.lineTo(side * hw * 1.26, -hl * 0.28);
          ctx.lineTo(side * hw * 1.26, hl * 0.30);
          ctx.lineTo(side * hw * 1.02, hl * 0.40);
          ctx.closePath();
          outline('#3a2a1c', 2.2);
          for (let i = 0; i < 3; i++) {
            const gy = -hl * 0.22 + i * hl * 0.23;
            for (const dy of [-2.6, 2.6]) {
              ctx.beginPath();
              ctx.moveTo(side * hw * 1.06, gy + dy);
              ctx.lineTo(side * hw * 1.46, gy + dy);
              ink(3.6);
              ctx.beginPath();
              ctx.moveTo(side * hw * 1.06, gy + dy);
              ctx.lineTo(side * hw * 1.44, gy + dy);
              ink(1.6, i === 1 ? wa.light : wa.main);
            }
            ring(side * hw * 1.13, gy, 3.6, wa.dark, 1.4);
            ctx.beginPath(); ctx.arc(side * hw * 1.13, gy, 1.5, 0, Math.PI * 2);
            ctx.fillStyle = wa.glow; ctx.fill();
          }
        }
      }
    }

    // 2. 风暴之心：船尾双叉引雷高桅 + 线圈环 + 常驻小电弧
    if (p.lightning && p.lightning.evolved) {
      const wa = WEAPON_ART.lightning;
      const mx = -hw * 0.34, baseY = hl * 0.56, topY = -hl * 0.74;
      ctx.beginPath(); ctx.moveTo(mx, baseY); ctx.lineTo(mx, topY); ink(4.6);
      ctx.beginPath(); ctx.moveTo(mx, baseY); ctx.lineTo(mx, topY); ink(2.0, wa.main);
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(mx, topY + 4);
        ctx.quadraticCurveTo(mx + sd * hw * 0.55, topY - 4, mx + sd * hw * 0.52, topY - hl * 0.30);
        ink(3.6);
        ctx.beginPath();
        ctx.moveTo(mx, topY + 4);
        ctx.quadraticCurveTo(mx + sd * hw * 0.55, topY - 4, mx + sd * hw * 0.52, topY - hl * 0.30);
        ink(1.5, wa.light);
      }
      ctx.beginPath(); ctx.arc(mx, -hl * 0.10, 6.4, 0, Math.PI * 2); ink(1.8, wa.glow);
      ctx.beginPath(); ctx.moveTo(mx - hw * 0.38, -hl * 0.36); ctx.lineTo(mx + hw * 0.38, -hl * 0.36); ink(1.6);
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.34 * pulse;
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(mx + sd * hw * 0.50, topY - hl * 0.30);
        ctx.lineTo(mx + sd * hw * 0.10, topY - hl * 0.20);
        ctx.lineTo(mx + sd * hw * 0.34, topY - hl * 0.12);
        ink(1.3, wa.light);
      }
      ctx.restore();
      lampTicks(ctx, mx, topY - 2, 12, wa.light, 0.62, 1.6);
      ring(mx, topY - 2, 4.2, wa.light, 1.6);
    }

    // 3. 深渊诱灯：船尾吊架 + 巨型铜绿灯体（眼形灯芯）+ 两舷副灯
    if (p.lantern && p.lantern.evolved) {
      ctx.beginPath();
      ctx.moveTo(-hw * 0.74, hl * 0.56);
      ctx.quadraticCurveTo(0, hl * 0.44, hw * 0.74, hl * 0.56);
      ink(2.6);
      const lx = 0, ly = hl * 0.92;
      ctx.beginPath(); ctx.moveTo(lx, hl * 0.5); ctx.lineTo(lx, ly - 9); ink(1.4);
      lampTicks(ctx, lx, ly, 20, ART.verdigLight, 0.58, 1.7);
      ctx.beginPath();
      ctx.moveTo(lx, ly - 10);
      ctx.quadraticCurveTo(lx + 9, ly - 3, lx + 6, ly + 6);
      ctx.quadraticCurveTo(lx, ly + 11, lx - 6, ly + 6);
      ctx.quadraticCurveTo(lx - 9, ly - 3, lx, ly - 10);
      ctx.closePath(); outline(ART.verdigLight, 2.0);
      ctx.beginPath(); ctx.ellipse(lx, ly, 4.4, 2.3, 0, 0, Math.PI * 2);
      ctx.fillStyle = ART.ink; ctx.fill();
      ctx.beginPath(); ctx.arc(lx, ly, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = ART.amberLight; ctx.fill();
      for (const sd of [-1, 1]) {
        const sx = sd * hw * 0.78, sy = hl * 0.62;
        ctx.beginPath(); ctx.moveTo(sx, hl * 0.56); ctx.lineTo(sx, sy - 5); ink(1.2);
        ring(sx, sy, 4.2, ART.amberLight, 1.4);
        ctx.beginPath(); ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
        ctx.fillStyle = ART.ink; ctx.fill();
      }
    }

    // 4. 鲸群：船头双豚领航像 + 两道前导水弧
    //    破浪箭豚：船头双弩轨 + 待发箭豚剪影，青色前向箭纹
    if (p.dolphin && p.dolphin.evolved) {
      const wa = WEAPON_ART.dolphin;
      const dolphinBranch = p.dolphin.variant === 'branch';
      if (dolphinBranch) {
        for (const sd of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.44, -hl * 0.62);
          ctx.lineTo(sd * hw * 0.72, -hl * 1.18);
          ink(4.2);
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.44, -hl * 0.62);
          ctx.lineTo(sd * hw * 0.72, -hl * 1.18);
          ink(1.8, '#8fe8ff');
          // 弩轨上的箭豚
          ctx.save();
          ctx.translate(sd * hw * 0.68, -hl * 1.06);
          ctx.rotate(-0.16 * sd);
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.quadraticCurveTo(0, -5, -11, 0);
          ctx.quadraticCurveTo(0, 5, 10, 0);
          ctx.closePath(); outline('#bfe8ff', 1.4);
          ctx.beginPath(); ctx.moveTo(-4, -4); ctx.lineTo(1, -9); ctx.lineTo(4, -4); ctx.closePath();
          outline('#8fe8ff', 1.0);
          ctx.restore();
        }
        ctx.beginPath();
        ctx.moveTo(0, -hl * 1.2);
        ctx.lineTo(0, -hl * 1.52);
        ctx.moveTo(-6, -hl * 1.40);
        ctx.lineTo(0, -hl * 1.54);
        ctx.lineTo(6, -hl * 1.40);
        ink(1.8, '#8fe8ff');
      } else {
        for (const sd of [-1, 1]) {
          ctx.save();
          ctx.translate(sd * hw * 0.80, -hl * 0.76);
          ctx.rotate(sd * 0.52);
          ctx.beginPath();
          ctx.moveTo(-11, 0);
          ctx.quadraticCurveTo(-2, -9, 10, -2);
          ctx.quadraticCurveTo(2, 5, -6, 2);
          ctx.lineTo(-12, 7); ctx.lineTo(-9, 1);
          ctx.closePath(); outline(wa.light, 1.8);
          ctx.beginPath(); ctx.moveTo(-3, -5); ctx.lineTo(3, -11); ctx.lineTo(5, -4); ctx.closePath();
          outline(ART.amber, 1.2);
          ctx.beginPath(); ctx.arc(4, -1.5, 1.2, 0, Math.PI * 2);
          ctx.fillStyle = ART.ink; ctx.fill();
          ctx.restore();
        }
        ctx.beginPath(); ctx.arc(0, -hl * 0.84, hw * 0.92, -Math.PI * 0.78, -Math.PI * 0.22);
        ink(1.6, wa.glow);
      }
    }

    // 5. 深渊潮汐：船周旋螺水环 + 船首海螺 + 两舷涡鳍
    if (p.whirlpool && p.whirlpool.evolved) {
      const wa = WEAPON_ART.whirlpool;
      ctx.save();
      ctx.globalAlpha = 0.32;
      for (let i = 0; i < 3; i++) {
        const a0 = t * 0.8 + i * (Math.PI * 2 / 3);
        ctx.beginPath();
        for (let s = 0; s <= 12; s++) {
          const rr = hl * 0.96 * (1 - 0.34 * s / 12);
          const aa = a0 + s * 0.28;
          const xx = Math.cos(aa) * rr, yy = Math.sin(aa) * rr * 0.86;
          if (s === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ink(2.0, ART.verdigLight);
      }
      ctx.restore();
      ctx.save();
      ctx.translate(0, -hl * 0.80);
      ctx.rotate(t * 0.45);
      lampTicks(ctx, 0, 0, 14, wa.light, 0.52, 1.5);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, 8.6 - i * 2.4, i * 1.1, i * 1.1 + Math.PI * 1.35);
        ink(3.4);
        ctx.beginPath();
        ctx.arc(0, 0, 8.6 - i * 2.4, i * 1.1, i * 1.1 + Math.PI * 1.35);
        ink(1.6, i === 0 ? ART.paperLight : wa.light);
      }
      ctx.restore();
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.98, -hl * 0.06);
        ctx.quadraticCurveTo(sd * hw * 1.56, hl * 0.02, sd * hw * 1.62, hl * 0.22);
        ctx.quadraticCurveTo(sd * hw * 1.26, hl * 0.14, sd * hw * 1.0, hl * 0.20);
        ctx.closePath(); outline(ART.verdig, 1.8);
      }
    }

    // 6. 破城冲角：巨型铁甲船首 + 双倒刺 + 铆钉
    //    回旋冲角：双月弧刃 + 船尾回旋鳍 + 青蓝折返纹
    if (p.charge && p.charge.evolved) {
      const chargeBranch = p.charge.variant === 'branch';
      if (chargeBranch) {
        for (const sd of [-1, 1]) {
          // 双月弧刃
          ctx.beginPath();
          ctx.arc(0, -hl * 0.32, hw * 1.04, sd * 0.86 - 0.28, sd * 0.86 + 0.28);
          ink(7.2);
          ctx.beginPath();
          ctx.arc(0, -hl * 0.32, hw * 1.04, sd * 0.86 - 0.26, sd * 0.86 + 0.26);
          ink(3.4, '#8fe8ff');
          // 刃尖
          const a0 = sd * 0.86 + Math.PI / 2 - Math.PI / 2;
          const tx = Math.sin(a0) * hw * 1.04 * sd, ty = -hl * 0.32 + Math.cos(a0) * hw * 1.04;
          ring(tx, ty, 3.0, '#dff6ff', 1.4);
          // 船尾回旋鳍：去而复返
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.78, hl * 0.68);
          ctx.quadraticCurveTo(sd * hw * 1.30, hl * 0.90, sd * hw * 1.02, hl * 1.18);
          ink(4.4);
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.78, hl * 0.68);
          ctx.quadraticCurveTo(sd * hw * 1.30, hl * 0.90, sd * hw * 1.02, hl * 1.18);
          ink(1.8, '#8fe8ff');
        }
        ctx.beginPath();
        ctx.moveTo(0, -hl * 1.06);
        ctx.quadraticCurveTo(hw * 0.34, -hl * 0.72, 0, -hl * 0.42);
        ctx.quadraticCurveTo(-hw * 0.34, -hl * 0.72, 0, -hl * 1.06);
        ink(2.2, '#bfe8ff');
      } else {
        ctx.beginPath();
        ctx.moveTo(-hw * 0.86, -hl * 0.54);
        ctx.lineTo(0, -hl * 1.54);
        ctx.lineTo(hw * 0.86, -hl * 0.54);
        ctx.quadraticCurveTo(0, -hl * 0.72, -hw * 0.86, -hl * 0.54);
        ctx.closePath(); outline(ART.slate, 2.4);
        for (const sd of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.56, -hl * 0.82);
          ctx.lineTo(sd * hw * 1.16, -hl * 0.50);
          ctx.lineTo(sd * hw * 0.46, -hl * 0.50);
          ctx.closePath(); outline(ART.slateLight, 2.0);
          ctx.beginPath(); ctx.moveTo(sd * hw * 0.82, -hl * 0.28); ctx.lineTo(sd * hw * 0.60, hl * 0.18);
          ink(3.0);
          ctx.beginPath(); ctx.moveTo(sd * hw * 0.80, -hl * 0.28); ctx.lineTo(sd * hw * 0.58, hl * 0.18);
          ink(1.4, ART.slateLight);
        }
        ctx.beginPath(); ctx.moveTo(0, -hl * 1.50); ctx.lineTo(0, -hl * 0.66); ink(1.6, ART.paperLight);
        for (const [rx, ry] of [[-6, -hl * 0.55], [6, -hl * 0.55], [0, -hl * 0.90]]) {
          ctx.beginPath(); ctx.arc(rx, ry, 1.5, 0, Math.PI * 2); ctx.fillStyle = ART.paperLight; ctx.fill();
        }
      }
    }

    // 7. 深渊寒潮：两舷霜甲 + 船首冰冠 + 四枚常驻冰棱
    if (p.frost && p.frost.evolved) {
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.96, -hl * 0.46);
        ctx.lineTo(sd * hw * 1.18, -hl * 0.18);
        ctx.lineTo(sd * hw * 0.96, hl * 0.12);
        ctx.lineTo(sd * hw * 0.56, -hl * 0.12);
        ctx.closePath(); outline(ART.ice, 1.8);
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.90, -hl * 0.32);
        ctx.lineTo(sd * hw * 1.05, -hl * 0.16);
        ctx.lineTo(sd * hw * 0.90, 0);
        ctx.closePath(); ctx.fillStyle = ART.iceLight; ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(-hw * 0.42, -hl * 0.78);
      ctx.lineTo(0, -hl * 1.10);
      ctx.lineTo(hw * 0.42, -hl * 0.78);
      ctx.lineTo(0, -hl * 0.86);
      ctx.closePath(); outline(ART.ice, 1.6);
      for (let i = 0; i < 4; i++) {
        const a = t * 0.5 + i * Math.PI / 2;
        const cx = Math.cos(a) * hl * 0.72, cy = Math.sin(a) * hl * 0.62;
        ctx.save();
        ctx.translate(cx, cy); ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(0, -6); ctx.lineTo(3, 0); ctx.lineTo(0, 6); ctx.lineTo(-3, 0);
        ctx.closePath(); outline(ART.iceLight, 1.4);
        ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 4); ink(0.9, ART.ice);
        ctx.restore();
      }
    }

    // 8. 深渊触须：两舷盘卷触手 + 吸盘 + 船首深渊眼纹
    if (p.tentacle && p.tentacle.evolved) {
      const wa = WEAPON_ART.tentacle;
      for (const sd of [-1, 1]) {
        const curl = () => {
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.86, hl * 0.04);
          ctx.bezierCurveTo(sd * hw * 1.66, hl * 0.20, sd * hw * 1.20, hl * 0.56, sd * hw * 1.70, hl * 0.70);
        };
        curl(); ink(7.4);
        curl(); ink(4.4, ART.coralLight);
        curl(); ink(1.4, wa.light);
        for (const [px, py] of [[sd * hw * 1.34, hl * 0.22], [sd * hw * 1.36, hl * 0.44], [sd * hw * 1.56, hl * 0.60]]) {
          ring(px, py, 2.0, wa.light, 1.0);
        }
      }
      ctx.beginPath(); ctx.ellipse(0, -hl * 0.62, 6.4, 4.2, 0, 0, Math.PI * 2);
      outline(wa.dark, 1.6);
      ctx.beginPath(); ctx.arc(0, -hl * 0.62, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = ART.amber; ctx.fill();
    }

    // 9. 深渊雷区：船尾双联链雷架 + 船首猎雷标记（分支用青蓝）
    if (p.mine && p.mine.evolved) {
      const hunt = p.mine.variant === 'branch';
      const col = hunt ? '#8fe8ff' : ART.amber;
      const my = hl * 0.80;
      ctx.beginPath(); ctx.moveTo(-hw * 0.76, my); ctx.lineTo(hw * 0.76, my); ink(2.2);
      ctx.beginPath(); ctx.moveTo(-hw * 0.76, my); ctx.lineTo(hw * 0.76, my); ink(1.0, col);
      for (const sd of [-1, 1]) {
        const mx = sd * hw * 0.56, mry = hl * 0.98;
        lampTicks(ctx, mx, mry, 13, col, 0.52, 1.5);
        ctx.beginPath(); ctx.arc(mx, mry, 6.2, 0, Math.PI * 2);
        outline(WEAPON_ART.mine.main, 1.8);
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(mx + Math.cos(a) * 5.2, mry + Math.sin(a) * 5.2);
          ctx.lineTo(mx + Math.cos(a) * 8.8, mry + Math.sin(a) * 8.8);
          ink(2.0);
        }
        ctx.beginPath(); ctx.arc(mx, mry, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
      }
      if (hunt) {
        for (let i = 0; i < 2; i++) {
          ctx.beginPath();
          ctx.arc(0, -hl * 0.78, hw * (0.42 + i * 0.28), -Math.PI * 0.78, -Math.PI * 0.22);
          ink(1.8, '#8fe8ff');
        }
      }
    }

    // 10. 焚天灯塔：船首双灯头灯塔（塔身条纹 + 顶冠）
    //     猎潮灯塔：船首独塔单眼大镜 + 追踪刻线（不再双灯头）
    if (p.beacon && p.beacon.evolved) {
      const wa = WEAPON_ART.beacon;
      const beaconBranch = p.beacon.variant === 'branch';
      const by = -hl * 0.72;
      if (beaconBranch) {
        ctx.beginPath();
        ctx.moveTo(-hw * 0.24, by);
        ctx.lineTo(-hw * 0.16, -hl * 1.34);
        ctx.lineTo(hw * 0.16, -hl * 1.34);
        ctx.lineTo(hw * 0.24, by);
        ctx.closePath(); outline(ART.woodDark, 2.0);
        for (const yy of [-hl * 0.94, -hl * 1.15]) {
          ctx.beginPath();
          ctx.moveTo(-hw * 0.22, yy);
          ctx.lineTo(hw * 0.22, yy);
          ink(1.4, '#8fe8ff');
        }
        ctx.beginPath(); ctx.rect(-hw * 0.30, -hl * 1.42, hw * 0.60, 5.0);
        outline('#bfe8ff', 1.4);
        lampTicks(ctx, 0, -hl * 1.52, 12, '#bfe8ff', 0.68, 1.5);
        ring(0, -hl * 1.52, 5.2, '#dff6ff', 1.7);
        ctx.beginPath(); ctx.arc(0, -hl * 1.52, 2.0, 0, Math.PI * 2);
        ctx.fillStyle = '#8fe8ff'; ctx.fill();
        // 追踪刻线：三条前向短线
        for (const sd of [-1, 0, 1]) {
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.22, -hl * 1.48);
          ctx.lineTo(sd * hw * 0.34, -hl * 1.78);
          ink(1.4, '#8fe8ff');
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(-hw * 0.34, by);
        ctx.lineTo(-hw * 0.24, -hl * 1.26);
        ctx.lineTo(hw * 0.24, -hl * 1.26);
        ctx.lineTo(hw * 0.34, by);
        ctx.closePath(); outline(ART.woodDark, 2.0);
        for (const yy of [-hl * 0.92, -hl * 1.10]) {
          ctx.beginPath();
          ctx.moveTo(-hw * 0.32 + (yy + hl * 0.72) * -0.06, yy);
          ctx.lineTo(hw * 0.32 - (yy + hl * 0.72) * -0.06, yy);
          ink(1.4, ART.paperDim);
        }
        ctx.beginPath(); ctx.rect(-hw * 0.44, -hl * 1.34, hw * 0.88, 5.2);
        outline(ART.paperDim, 1.4);
        for (const sd of [-1, 1]) {
          const lx = sd * hw * 0.22, ly = -hl * 1.44;
          lampTicks(ctx, lx, ly, 9, wa.light, 0.60, 1.4);
          ring(lx, ly, 4.0, wa.light, 1.6);
        }
        ctx.beginPath();
        ctx.moveTo(0, -hl * 1.72);
        ctx.lineTo(-hw * 0.20, -hl * 1.36);
        ctx.lineTo(hw * 0.20, -hl * 1.36);
        ctx.closePath(); outline(ART.slate, 1.6);
      }
    }

    // 11. 鲸骨巨弩：船首巨弩臂 + 三矢待发（分支：单发巨型猎首重矢）
    if (p.ballista && p.ballista.evolved) {
      const hunt = p.ballista.variant === 'branch';
      const wa = WEAPON_ART.ballista;
      const by = -hl * 0.72;
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, by + 2);
        ctx.quadraticCurveTo(sd * hw * 0.92, by - 8, sd * hw * 1.55, by + 3);
        ink(6.2);
        ctx.beginPath();
        ctx.moveTo(0, by + 2);
        ctx.quadraticCurveTo(sd * hw * 0.92, by - 8, sd * hw * 1.55, by + 3);
        ink(3.4, ART.paperLight);
        ring(sd * hw * 1.55, by + 3, 3.2, ART.paperDim, 1.4);
      }
      ctx.beginPath(); ctx.moveTo(0, by + 2); ctx.lineTo(0, -hl * 0.16); ink(4.0);
      ctx.beginPath(); ctx.moveTo(0, by + 2); ctx.lineTo(0, -hl * 0.16); ink(2.0, ART.woodLight);
      ctx.beginPath();
      ctx.moveTo(-hw * 1.55, by + 3); ctx.lineTo(0, by - 2); ctx.lineTo(hw * 1.55, by + 3);
      ink(1.2, ART.paper);
      if (hunt) {
        ctx.beginPath(); ctx.moveTo(0, by - 6); ctx.lineTo(0, -hl * 1.50); ink(3.6);
        ctx.beginPath(); ctx.moveTo(0, by - 6); ctx.lineTo(0, -hl * 1.46); ink(1.8, '#ffe0b0');
        ctx.beginPath();
        ctx.moveTo(0, -hl * 1.60); ctx.lineTo(-6, -hl * 1.38); ctx.lineTo(0, -hl * 1.44);
        ctx.lineTo(6, -hl * 1.38); ctx.closePath(); outline('#ffe0b0', 1.8);
      } else {
        for (const sd of [-1, 0, 1]) {
          const ox = sd * hw * 0.32;
          ctx.beginPath(); ctx.moveTo(ox, by - 4); ctx.lineTo(ox * 1.25, -hl * 1.22); ink(2.4);
          ctx.beginPath(); ctx.moveTo(ox, by - 4); ctx.lineTo(ox * 1.25, -hl * 1.22); ink(1.0, wa.light);
          ctx.beginPath();
          ctx.moveTo(ox * 1.25, -hl * 1.34);
          ctx.lineTo(ox * 1.25 - 3, -hl * 1.18);
          ctx.lineTo(ox * 1.25 + 3, -hl * 1.18);
          ctx.closePath(); outline(wa.light, 1.0);
        }
      }
    }

    // 12. 深渊鲸歌：船首双鲸骨号角 + 常驻声波弧（分支：内吸紫调）
    if (p.whalesong && p.whalesong.evolved) {
      const branch = p.whalesong.variant === 'branch';
      const wa = WEAPON_ART.whalesong;
      const col = branch ? '#c8a8ff' : '#ffd98e';
      for (const sd of [-1, 1]) {
        const horn = () => {
          ctx.beginPath();
          ctx.moveTo(sd * hw * 0.35, -hl * 0.60);
          ctx.bezierCurveTo(sd * hw * 0.75, -hl * 1.05, sd * hw * 1.40, -hl * 1.10, sd * hw * 1.55, -hl * 0.72);
        };
        horn(); ink(6.0);
        horn(); ink(3.4, wa.light);
        ctx.beginPath(); ctx.ellipse(sd * hw * 1.55, -hl * 0.72, 4.2, 2.6, sd * 0.5, 0, Math.PI * 2);
        outline(wa.main, 1.4);
      }
      ctx.save();
      ctx.globalAlpha = 0.28 + 0.20 * pulse;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(0, -hl * 0.40, hl * 0.58 + i * 8 + pulse * 2, -Math.PI * 0.80, -Math.PI * 0.20);
        ink(1.6, col);
      }
      ctx.restore();
    }

    // 13. 深渊拖网：船尾双绞盘 + 金线网架 + 常驻网兜（停船也张着）
    if (p.trawl && p.trawl.evolved) {
      const col = ART.paper;
      for (const sd of [-1, 1]) {
        const dx = sd * hw * 0.36, dy = hl * 0.56;
        ring(dx, dy, 5.4, ART.woodLight, 1.8);
        ring(dx, dy, 2.2, ART.paper, 1.0);
        ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(sd * hw * 1.06, hl * 0.96);
        ink(3.2);
        ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(sd * hw * 1.06, hl * 0.96);
        ink(1.6, ART.woodLight);
      }
      const y0 = hl * 0.68, y1 = hl * 1.14;
      ctx.save();
      ctx.globalAlpha = 0.78;
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sd * hw * 0.46, y0); ctx.lineTo(sd * hw * 1.06, y1);
        ink(1.8);
        ctx.beginPath(); ctx.moveTo(sd * hw * 0.46, y0); ctx.lineTo(sd * hw * 1.06, y1);
        ink(0.8, col);
      }
      for (let i = 1; i <= 3; i++) {
        const k = i / 3;
        const halfw = hw * (0.46 + 0.68 * k), yy = y0 + (y1 - y0) * k;
        ctx.beginPath(); ctx.moveTo(-halfw, yy); ctx.lineTo(halfw, yy); ink(1.0, col);
      }
      for (const k of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(hw * 0.46 * k, y0);
        ctx.lineTo(hw * 1.06 * k, y1);
        ink(0.8, col);
      }
      for (const sd of [-1, 1]) ring(sd * hw * 1.06, y1, 2.6, ART.amberLight, 1.0);
      ctx.restore();
    }

    // 14. 连环震爆：船首两舷双联深弹抛射架（四枚弹筒 + 引信）
    if (p.depthcharge && p.depthcharge.evolved) {
      const col = '#ffd98e';
      for (const sd of [-1, 1]) {
        const x = sd * hw * 0.62, y0 = -hl * 0.82, y1 = -hl * 0.48;
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + sd * 4, y1);
        ink(4.8);
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + sd * 4, y1);
        ink(2.4, ART.slate);
        for (let i = 0; i < 2; i++) {
          const cx = x + sd * (i * 4 + 2), cy = y0 + (y1 - y0) * (0.2 + i * 0.46);
          ctx.save();
          ctx.translate(cx, cy); ctx.rotate(sd * 0.30);
          ctx.beginPath(); ctx.ellipse(0, 0, 4.0, 6.0, 0, 0, Math.PI * 2);
          outline(WEAPON_ART.mine.main, 1.6);
          ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ink(1.6, col);
          ctx.beginPath(); ctx.arc(0, 6, 1.4, 0, Math.PI * 2);
          ctx.fillStyle = col; ctx.fill();
          ctx.restore();
        }
      }
      ctx.beginPath();
      ctx.moveTo(-hw * 0.62, -hl * 0.60);
      ctx.quadraticCurveTo(0, -hl * 0.50, hw * 0.62, -hl * 0.60);
      ink(1.4);
    }

    // P21-05 三把新武器进化：16. 回澜斩：船首双弧重斧 + 回澜纹；17. 绞海双索：两舷双绞盘；18. 裂潮轮刃：两舷双月牙
    if (p.cleaver && p.cleaver.evolved) {
      const col = '#ffe2a8';
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, -hl * 0.82);
        ctx.lineTo(sd * hw * 0.72, -hl * 1.02);
        ink(3.8);
        ctx.beginPath();
        ctx.moveTo(0, -hl * 0.82);
        ctx.lineTo(sd * hw * 0.72, -hl * 1.02);
        ink(1.8, col);
        ctx.beginPath();
        ctx.arc(sd * hw * 0.36, -hl * 0.94, 9.0, sd > 0 ? -Math.PI * 0.86 : Math.PI * 0.14, sd > 0 ? -Math.PI * 0.14 : Math.PI * 0.86);
        ink(5.2);
        ctx.beginPath();
        ctx.arc(sd * hw * 0.36, -hl * 0.94, 9.0, sd > 0 ? -Math.PI * 0.86 : Math.PI * 0.14, sd > 0 ? -Math.PI * 0.14 : Math.PI * 0.86);
        ink(2.4, col);
      }
      ctx.save();
      ctx.globalAlpha = 0.34 + 0.16 * pulse;
      ctx.beginPath();
      ctx.arc(0, 0, hl * 1.06, -Math.PI * 0.72, -Math.PI * 0.28);
      ink(1.6, col);
      ctx.restore();
    }
    if (p.tether && p.tether.evolved) {
      const col = '#ffe2a8';
      for (const sd of [-1, 1]) {
        const wx = sd * hw * 0.74, wy = hl * 0.34;
        ring(wx, wy, 5.0, ART.woodDark, 1.8);
        ring(wx, wy, 2.5, col, 1.2);
        ctx.beginPath();
        ctx.arc(0, 0, hl * 0.92, sd > 0 ? -0.5 : Math.PI - 0.5, sd > 0 ? 0.5 : Math.PI + 0.5);
        ink(1.6, col);
      }
    }
    if (p.ricochet && p.ricochet.evolved) {
      const col = '#ffe2a8';
      for (const sd of [-1, 1]) {
        const bx = sd * hw * 0.70, by = hl * 0.42;
        ctx.beginPath();
        ctx.arc(bx, by, 6.8, sd > 0 ? -0.9 : Math.PI - 1.1, sd > 0 ? 1.3 : Math.PI + 1.1);
        ink(4.8);
        ctx.beginPath();
        ctx.arc(bx, by, 6.8, sd > 0 ? -0.9 : Math.PI - 1.1, sd > 0 ? 1.3 : Math.PI + 1.1);
        ink(2.2, col);
        ctx.beginPath();
        ctx.arc(bx, by, 10.4, sd > 0 ? -0.5 : Math.PI - 0.7, sd > 0 ? 0.9 : Math.PI + 0.7);
        ink(1.2, col);
      }
    }

    // 15. 燃海鲸油：两舷铜箍油罐 + 双管喷口
    if (p.whaleoil && p.whaleoil.evolved) {
      for (const sd of [-1, 1]) {
        const tx = sd * hw * 0.78, ty = hl * 0.08;
        ctx.beginPath(); ctx.ellipse(tx, ty, 4.8, 7.2, 0, 0, Math.PI * 2);
        outline(ART.woodDark, 1.8);
        ctx.beginPath(); ctx.ellipse(tx, ty + 1, 2.7, 4.0, 0, 0, Math.PI * 2);
        outline(ART.amber, 1.0);
        ctx.beginPath(); ctx.moveTo(tx - 4.7, ty - 2); ctx.lineTo(tx + 4.7, ty - 2); ink(1.2, ART.paperLight);
        ctx.beginPath(); ctx.moveTo(tx - 4.7, ty + 2); ctx.lineTo(tx + 4.7, ty + 2); ink(1.2, ART.paperLight);
        ctx.beginPath();
        ctx.moveTo(tx, ty - 7);
        ctx.quadraticCurveTo(tx, -hl * 0.55, sd * hw * 0.28, -hl * 0.84);
        ink(3.0);
        ctx.beginPath();
        ctx.moveTo(tx, ty - 7);
        ctx.quadraticCurveTo(tx, -hl * 0.55, sd * hw * 0.28, -hl * 0.84);
        ink(1.4, ART.amber);
        ring(sd * hw * 0.28, -hl * 0.87, 3.0, ART.amberLight, 1.2);
      }
    }

    ctx.restore();
  }

  // 横帆（俯视：横桁横在船宽方向，帆腹向船尾鼓起 + 拼缝 + 受光弧带）
  // 小三角帆（第 1 阶）：一根桅 + 一片斜杠三角帆 + 顶旗。
  // 1/8 屏高时方帆容易糊成"白补丁"，三角剪影在最小尺寸下仍读得出"这是帆船"。
  _lateenSail(ctx, my, sailW, sailLen, billow, flutter, t) {
    const w = sailW / 2;
    const l = sailLen;
    const belly = l * (0.18 + billow * 0.22) + flutter * l * 0.5;
    ctx.save();
    // 帆影
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#03100f';
    ctx.beginPath();
    ctx.moveTo(0, my + 2);
    ctx.quadraticCurveTo(w * 0.9, my + l * 0.55, 0, my + l + 3);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    // 帆面：桅(0,my) → 帆角(w*0.86, my+l*0.3) → 帆脚(0, my+l)
    ctx.beginPath();
    ctx.moveTo(0, my);
    ctx.quadraticCurveTo(w * 0.46, my + l * 0.42, 0, my + l);
    ctx.quadraticCurveTo(w * 0.9, my + l * 0.5 + belly * 0.3, w * 0.86, my + l * 0.3);
    ctx.closePath();
    ctx.fillStyle = ART.paperLight;
    ctx.fill();
    // 帆面背光侧：一块平涂暗面，不用渐变
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, my);
    ctx.quadraticCurveTo(w * 0.46, my + l * 0.42, 0, my + l);
    ctx.quadraticCurveTo(w * 0.9, my + l * 0.5 + belly * 0.3, w * 0.86, my + l * 0.3);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = ART.paperDim;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, my + l * 0.2);
    ctx.quadraticCurveTo(w * 0.8, my + l * 0.46 + belly * 0.2, w * 0.9, my + l * 0.34);
    ctx.lineTo(w * 0.7, my + l * 0.9);
    ctx.closePath();
    ctx.fill();
    // 灯金帆脚箍带 + 木刻斜排线
    ctx.fillStyle = shipHexA(ART.amber, 0.72);
    ctx.fillRect(0, my + l * 0.78, w * 0.52, Math.max(1.6, l * 0.055));
    ctx.strokeStyle = shipHexA(ART.ink, 0.34);
    ctx.lineWidth = 0.9;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.06 * i, my + l * 0.82);
      ctx.lineTo(w * 0.22 + w * 0.06 * i, my + l * 0.42);
      ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(0, my);
    ctx.quadraticCurveTo(w * 0.46, my + l * 0.42, 0, my + l);
    ctx.quadraticCurveTo(w * 0.9, my + l * 0.5 + belly * 0.3, w * 0.86, my + l * 0.3);
    ctx.closePath();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // 桅杆 + 斜杠
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, my - 3);
    ctx.lineTo(0, my + l + 2);
    ctx.stroke();
    ctx.strokeStyle = ART.woodLight;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, my + 1);
    ctx.lineTo(w * 0.72, my + l * 0.26);
    ctx.stroke();
    // 顶旗：一点珊瑚红，远看也能认出"有帆"
    const fl = Math.sin(t * 5) * 0.5;
    ctx.fillStyle = ART.coral;
    ctx.beginPath();
    ctx.moveTo(0, my - 3);
    ctx.lineTo(w * 0.3 + fl, my - 1.5);
    ctx.lineTo(0, my + 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _mastSail(ctx, my, sailW, sailLen, billow, flutter, flagT, torn = 0) {
    const sw = sailW / 2;
    const belly = sailLen * (0.16 + billow * 0.2) + flutter * sailLen * 0.6;
    // 俯视方帆：上缘贴横桁，下缘略收，向船尾鼓出；收掉大椭圆高光，避免在亮船体上读成"蛋"
    const sailPath = () => {
      ctx.beginPath();
      ctx.moveTo(-sw, my);
      ctx.quadraticCurveTo(-sw * 0.99, my + sailLen * 0.5, -sw * 0.9, my + sailLen * 0.86);
      ctx.quadraticCurveTo(0, my + sailLen * 0.86 + belly, sw * 0.9, my + sailLen * 0.86);
      ctx.quadraticCurveTo(sw * 0.99, my + sailLen * 0.5, sw, my);
      ctx.closePath();
    };

    // 帆在甲板上的投影（沿船尾方向偏移，读得出帆是"立"在桅上的）
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#03100f';
    ctx.beginPath();
    ctx.moveTo(-sw * 0.98, my + sailLen * 0.1);
    ctx.quadraticCurveTo(0, my + sailLen * 0.98 + belly, sw * 0.98, my + sailLen * 0.1);
    ctx.quadraticCurveTo(0, my + sailLen * 0.55, -sw * 0.98, my + sailLen * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 帆面：纸色平涂 + 背光/受光两块有限色，不再用大渐变
    sailPath();
    ctx.fillStyle = ART.paper;
    ctx.fill();
    ctx.save();
    sailPath();
    ctx.clip();
    ctx.fillStyle = ART.paperLight;
    ctx.fillRect(-sw, my, sw * 2, sailLen * 0.34 + belly * 0.2);
    ctx.fillStyle = ART.paperDim;
    ctx.fillRect(-sw, my + sailLen * 0.62 + belly * 0.4, sw * 2, sailLen * 0.6 + belly);
    // 灯金帆脚箍带（P20-06 五船共用识别色）
    ctx.fillStyle = shipHexA(ART.amber, 0.72);
    ctx.fillRect(-sw, my + sailLen * 0.80 + belly * 0.3, sw * 2, Math.max(1.8, sailLen * 0.06));
    // 木刻斜排线（右下暗面）
    ctx.strokeStyle = shipHexA(ART.ink, 0.34);
    ctx.lineWidth = 0.9;
    for (let i = -3; i <= 3; i++) {
      const x = i * sw * 0.3;
      ctx.beginPath();
      ctx.moveTo(x, my + sailLen * 0.86 + belly * 0.45);
      ctx.lineTo(x + sw * 0.22, my + sailLen * 0.40);
      ctx.stroke();
    }
    // 帆布拼缝：墨线
    ctx.strokeStyle = shipHexA(ART.ink, 0.30);
    ctx.lineWidth = 1.1;
    for (let i = -2; i <= 2; i++) {
      const x = i * sw * 0.4;
      ctx.beginPath();
      ctx.moveTo(x, my);
      ctx.quadraticCurveTo(x * 1.02, my + sailLen * 0.5, x * 1.08, my + sailLen * 0.96);
      ctx.stroke();
    }
    ctx.restore();
    sailPath();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 战损破口：主帆被撕开一角，透出暗底；破口随血量扩大
    if (torn > 0) {
      ctx.save();
      sailPath();
      ctx.clip();
      const ty = my + sailLen * 0.46;
      ctx.fillStyle = 'rgba(16,12,8,0.85)';
      ctx.beginPath();
      ctx.moveTo(-sw * 0.62, ty);
      ctx.lineTo(-sw * 0.16, ty + sailLen * (0.1 + torn * 0.12));
      ctx.lineTo(-sw * 0.34, ty + sailLen * (0.26 + torn * 0.28));
      ctx.lineTo(-sw * 0.6, ty + sailLen * (0.18 + torn * 0.16));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,222,196,0.4)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }

    // 横桁（墨线木杆 + 受光细边）
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-sw * 1.06, my);
    ctx.lineTo(sw * 1.06, my);
    ctx.stroke();
    ctx.strokeStyle = ART.woodLight;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-sw * 1.04, my - 0.7);
    ctx.lineTo(sw * 1.04, my - 0.7);
    ctx.stroke();
    ctx.lineCap = 'butt';

    // 桅杆（俯视是圆截面）
    ctx.fillStyle = ART.ink;
    ctx.beginPath();
    ctx.arc(0, my, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ART.woodLight;
    ctx.beginPath();
    ctx.arc(-0.7, my - 0.7, 2.1, 0, Math.PI * 2);
    ctx.fill();

    // 桅顶旗（飘动）
    const wave = Math.sin(flagT * 5) * 1.8;
    ctx.beginPath();
    ctx.moveTo(0, my - 3);
    ctx.quadraticCurveTo(5, my - 6.4, 8.4, my - 2.4 + wave * 0.5);
    ctx.quadraticCurveTo(4.6, my - 1 + wave * 0.3, 0, my - 1);
    ctx.closePath();
    ctx.fillStyle = ART.coral;
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // P21-03 船体改造：八件改造各自在船上留下持久可见的部件/轮廓/烟/帆/炮口/光效。
  // 只读 p.hullMods；随三阶缩放/横摇一起画，不改碰撞与数值。
  _drawHullMods(ctx, p, hl, hw, time) {
    const mods = p && p.hullMods;
    if (!mods) return;
    const t = time || 0;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);
    const ink = (lw = 1.8, col = ART.ink) => {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    };
    const fill = (col, lw = 1.8) => {
      ctx.fillStyle = col; ctx.fill(); ink(lw);
    };

    // 1) 破浪撞艏：船首犁形铁撞角 + 两枚前刺
    if (mods.ramBow) {
      ctx.beginPath();
      ctx.moveTo(-hw * 0.78, -hl * 0.56);
      ctx.lineTo(0, -hl * 1.34);
      ctx.lineTo(hw * 0.78, -hl * 0.56);
      ctx.quadraticCurveTo(0, -hl * 0.74, -hw * 0.78, -hl * 0.56);
      ctx.closePath(); fill('#5a6470', 2.2);
      ctx.beginPath();
      ctx.moveTo(0, -hl * 1.32); ctx.lineTo(0, -hl * 0.82);
      ink(1.8, '#ffcf8a');
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.34, -hl * 0.92);
        ctx.lineTo(sd * hw * 0.86, -hl * 1.06);
        ctx.lineTo(sd * hw * 0.56, -hl * 0.78);
        ctx.closePath(); fill('#ffcf8a', 1.4);
      }
    }

    // 2) 倒钩拖索：船尾绞盘 + 拖向后方的铁索与倒钩
    if (mods.winchHook) {
      ctx.beginPath();
      ctx.arc(0, hl * 0.62, hw * 0.26, 0, Math.PI * 2);
      fill('#3a2a1c', 1.8);
      ctx.beginPath();
      ctx.arc(0, hl * 0.62, hw * 0.12, 0, Math.PI * 2);
      fill('#c8b0e0', 1.2);
      ctx.beginPath();
      ctx.moveTo(0, hl * 0.76);
      ctx.quadraticCurveTo(hw * 0.34, hl * 1.02, hw * 0.10, hl * 1.26);
      ink(2.4);
      ctx.beginPath();
      ctx.moveTo(0, hl * 0.76);
      ctx.quadraticCurveTo(hw * 0.34, hl * 1.02, hw * 0.10, hl * 1.26);
      ink(1.0, '#c8b0e0');
      ctx.beginPath();
      ctx.arc(hw * 0.10, hl * 1.28, hw * 0.12, 0.2, Math.PI * 1.25);
      ink(1.8, '#e0d0ff');
    }

    // 3) 弹射甲板：甲板横置弹射轨 + 琥珀弹簧片
    if (mods.launchDeck) {
      ctx.beginPath();
      ctx.moveTo(-hw * 0.64, hl * 0.04);
      ctx.lineTo(hw * 0.64, hl * 0.04);
      ink(3.4);
      ctx.beginPath();
      ctx.moveTo(-hw * 0.64, hl * 0.04);
      ctx.lineTo(hw * 0.64, hl * 0.04);
      ink(1.4, '#ffb56a');
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.64, hl * 0.04);
        ctx.lineTo(sd * hw * 0.80, hl * (-0.04 + 0.08 * pulse));
        ink(2.0, '#ffb56a');
      }
      ctx.beginPath();
      ctx.rect(-hw * 0.30, hl * 0.11, hw * 0.60, hl * 0.12);
      fill('#3a2a1c', 1.4);
    }

    // 4) 冲阵折帆：帆面两道青色折风带 + 桅顶双风旗
    if (mods.squallSail) {
      ctx.save();
      ctx.globalAlpha = 0.78;
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.18, -hl * 0.42);
        ctx.quadraticCurveTo(sd * hw * 0.52, -hl * 0.14, sd * hw * 0.30, hl * 0.18);
        ink(2.0, '#8fe8ff');
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.34, -hl * 0.44);
        ctx.quadraticCurveTo(sd * hw * 0.68, -hl * 0.16, sd * hw * 0.46, hl * 0.14);
        ink(1.2, '#dff6ff');
      }
      ctx.restore();
      // 桅顶风旗（两条）
      for (let i = 0; i < 2; i++) {
        const yy = -hl * 0.06 + i * hl * 0.16;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.quadraticCurveTo(hw * 0.44, yy - 3 + Math.sin(t * 7 + i) * 1.5, hw * 0.72, yy + 2);
        ctx.quadraticCurveTo(hw * 0.40, yy + 4, 0, yy + 2);
        ctx.closePath(); fill(i === 0 ? '#8fe8ff' : '#dff6ff', 1.2);
      }
    }

    // 5) 反震护舷：两舷黄铜齿板（受击反震的装置，脉冲时亮边）
    if (mods.counterPlating) {
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 1.02, -hl * 0.34);
        ctx.lineTo(sd * hw * 1.20, -hl * 0.24);
        ctx.lineTo(sd * hw * 1.20, hl * 0.22);
        ctx.lineTo(sd * hw * 1.02, hl * 0.34);
        ctx.closePath(); fill('#4a3a26', 1.8);
        for (let i = 0; i < 3; i++) {
          const gy = -hl * 0.18 + i * hl * 0.18;
          ctx.beginPath();
          ctx.moveTo(sd * hw * 1.18, gy);
          ctx.lineTo(sd * hw * 1.42, gy + hl * 0.02);
          ink(2.2, '#ff9f7a');
        }
        ctx.globalAlpha = 0.5 + 0.35 * pulse;
        ctx.beginPath();
        ctx.moveTo(sd * hw * 1.04, -hl * 0.30);
        ctx.lineTo(sd * hw * 1.04, hl * 0.30);
        ink(1.2, '#ffcf8a');
        ctx.globalAlpha = 1;
      }
    }

    // 6) 冲阵炮闸：两舷中段额外联动炮口 + 船头到炮闸的黄色联动索
    if (mods.ramBroadside) {
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.98, hl * 0.28);
        ctx.lineTo(sd * hw * 1.36, hl * 0.28);
        ink(4.0);
        ctx.beginPath();
        ctx.moveTo(sd * hw * 0.98, hl * 0.28);
        ctx.lineTo(sd * hw * 1.34, hl * 0.28);
        ink(1.8, '#ffd98e');
        ctx.beginPath();
        ctx.arc(sd * hw * 1.32, hl * 0.28, hw * 0.14, 0, Math.PI * 2);
        fill('#3a2a1c', 1.4);
        ctx.beginPath();
        ctx.moveTo(sd * hw * 1.10, hl * 0.28);
        ctx.quadraticCurveTo(sd * hw * 0.76, -hl * 0.24, sd * hw * 0.40, -hl * 0.54);
        ink(1.2, '#ffd98e');
      }
    }

    // 7) 潮痕舵：船尾加宽青色舵鳍 + 常驻潮纹
    if (mods.wakeRudder) {
      ctx.beginPath();
      ctx.moveTo(-hw * 0.22, hl * 0.78);
      ctx.lineTo(0, hl * 1.16);
      ctx.lineTo(hw * 0.22, hl * 0.78);
      ctx.quadraticCurveTo(0, hl * 0.90, -hw * 0.22, hl * 0.78);
      ctx.closePath(); fill('#2f6f86', 1.8);
      ctx.beginPath();
      ctx.moveTo(0, hl * 0.84); ctx.lineTo(0, hl * 1.12);
      ink(1.4, '#a8e8f4');
      ctx.save();
      ctx.globalAlpha = 0.45 + 0.25 * pulse;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(0, hl * 1.02, hw * (0.34 + i * 0.22), 0.15, Math.PI - 0.15);
        ink(1.4, '#8fd8f0');
      }
      ctx.restore();
    }

    // 8) 落锚定波：船尾侧挂锚 + 垂链 + 青色定波环
    if (mods.anchorPulse) {
      const ax = -hw * 0.48, ay = hl * 0.44;
      ctx.beginPath();
      ctx.moveTo(ax, ay - hl * 0.10);
      ctx.lineTo(ax, ay + hl * 0.06);
      ink(2.4);
      ctx.beginPath();
      ctx.moveTo(ax, ay - hl * 0.06);
      ctx.lineTo(ax - hw * 0.16, ay + hl * 0.02);
      ctx.moveTo(ax, ay - hl * 0.06);
      ctx.lineTo(ax + hw * 0.16, ay + hl * 0.02);
      ink(1.8, '#b8e8dc');
      ctx.beginPath();
      ctx.arc(ax, ay + hl * 0.08, hw * 0.20, 0.15, Math.PI - 0.15);
      ink(2.2, '#b8e8dc');
      ctx.save();
      ctx.globalAlpha = 0.4 + 0.3 * pulse;
      ctx.beginPath();
      ctx.arc(0, 0, hw * 1.16, 0, Math.PI * 2);
      ctx.strokeStyle = '#b8e8dc';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 船体外观形态：涂装描边 + 桅顶旗 + 船尾灯（只做可见装饰，不参与数值）
  _drawHullSkin(ctx, L, W, time) {
    const skins = CONFIG.ship.skins || [];
    const skin = skins[Math.max(0, Math.min(skins.length - 1, this.skinId | 0))];
    if (!skin || !skin.glow) return;
    const hl = L / 2, hw = W / 2;
    // 涂装只落进共享色板（旧纸铜 / 铜绿 / 珊瑚 / 琥珀），不再用金/紫/彩光
    const trimCols = [ART.paper, ART.verdig, ART.coralLight, ART.amber];
    const trim = trimCols[Math.max(0, Math.min(trimCols.length - 1, this.skinId | 0))];
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.1 + this.x * 0.01);
    ctx.save();
    // 船舷描色（软光，不盖轮廓）
    ctx.strokeStyle = trim;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 1.6;
    this._hullPath(ctx, hl * 0.99, hw * 0.99, 0.94);
    ctx.stroke();
    ctx.globalAlpha = skin.glow * (0.28 + 0.22 * pulse);
    ctx.lineWidth = 4;
    this._hullPath(ctx, hl * 0.99, hw * 0.99, 0.94);
    ctx.stroke();
    // 桅顶旗：涂装色，随风摆动
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = trim;
    const wave = Math.sin(time * 5) * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -hl * 0.2);
    ctx.lineTo(8, -hl * 0.2 + 2 + wave * 0.4);
    ctx.lineTo(0, -hl * 0.2 + 5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 1;
    ctx.stroke();
    // 船尾灯
    ctx.globalAlpha = 0.3 + 0.35 * pulse;
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.arc(0, hl * 0.62, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 熟练度涂装：只画描边/桅旗/船尾灯，1 级或未解锁涂装时不画（零变化）
  _drawMasteryPaint(ctx, L, W, time) {
    const col = this.masteryPaint;
    if (!col) return;
    const hl = L / 2, hw = W / 2;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + this.x * 0.01);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.4;
    this._hullPath(ctx, hl * 0.99, hw * 0.99, 0.9);
    ctx.stroke();
    ctx.globalAlpha = 0.18 + 0.16 * pulse;
    ctx.lineWidth = 4.5;
    this._hullPath(ctx, hl * 0.99, hw * 0.99, 0.9);
    ctx.stroke();
    // 桅顶旗换成熟练度色
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = col;
    const wave = Math.sin(time * 5) * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -hl * 0.2);
    ctx.lineTo(8, -hl * 0.2 + 2 + wave * 0.4);
    ctx.lineTo(0, -hl * 0.2 + 5);
    ctx.closePath();
    ctx.fill();
    // 船尾灯
    ctx.globalAlpha = 0.35 + 0.35 * pulse;
    ctx.beginPath();
    ctx.arc(0, hl * 0.62, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 船体轮廓（scale 内缩比例）
  _hullPath(ctx, hl, hw, k) {
    const l = hl * k, w = hw * k;
    ctx.beginPath();
    ctx.moveTo(0, -l);
    ctx.bezierCurveTo(w * 0.9, -l * 0.52, w, -l * 0.1, w * 0.86, l * 0.42);
    ctx.quadraticCurveTo(w * 0.72, l * 0.86, 0, l * 0.9);
    ctx.quadraticCurveTo(-w * 0.72, l * 0.86, -w * 0.86, l * 0.42);
    ctx.bezierCurveTo(-w, -l * 0.1, -w * 0.9, -l * 0.52, 0, -l);
    ctx.closePath();
  }
}

// P20-08：破冰号 / 渔火号 局内永久外观（对应 P20-06 五船三阶的船首/帆/灯/旗语言）
function _drawIcebreakerLook(ctx, hl, hw, stage, time) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const k = stage >= 2 ? 1 : 0.72;
  // 加强梁：第 2 阶起沿船身纵向包两道墨青钢梁 + 铜钉
  if (stage >= 2) {
    for (const sx of [-1, 1]) {
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(sx * hw * 0.66, -hl * 0.58);
      ctx.lineTo(sx * hw * 0.72, hl * 0.42);
      ctx.stroke();
      ctx.strokeStyle = ART.verdig;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sx * hw * 0.66, -hl * 0.58);
      ctx.lineTo(sx * hw * 0.72, hl * 0.42);
      ctx.stroke();
      ctx.fillStyle = ART.amber;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(sx * hw * 0.68, (-hl * 0.44) + i * hl * 0.34, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // 船首破冰刃：s1 短楔 / s2 长刃 / s3 双刃 + 侧冰排
  const blade = stage >= 3 ? hl * 0.62 : stage >= 2 ? hl * 0.48 : hl * 0.26;
  ctx.beginPath();
  ctx.moveTo(0, -hl - blade);
  ctx.lineTo(hw * 0.42, -hl * 0.78);
  ctx.lineTo(hw * 0.26, -hl * 0.54);
  ctx.lineTo(-hw * 0.26, -hl * 0.54);
  ctx.lineTo(-hw * 0.42, -hl * 0.78);
  ctx.closePath();
  ctx.fillStyle = ART.ice;
  ctx.fill();
  inkStroke(ctx, 2.4, ART.ink);
  // 冰刃中脊受光 + 铜箍
  ctx.strokeStyle = ART.paperLight;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -hl - blade + 2);
  ctx.lineTo(0, -hl * 0.58);
  ctx.stroke();
  ctx.strokeStyle = ART.amber;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.38, -hl * 0.76);
  ctx.lineTo(hw * 0.38, -hl * 0.76);
  ctx.stroke();
  if (stage >= 2) {
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * hw * 0.34, -hl * 0.58);
      ctx.lineTo(sx * hw * 0.78, -hl * 0.50);
      ctx.lineTo(sx * hw * 0.58, -hl * 0.38);
      ctx.closePath();
      ctx.fillStyle = ART.iceLight;
      ctx.fill();
      inkStroke(ctx, 1.6, ART.ink);
    }
  }
  if (stage >= 3) {
    // 两舷冰排与雪线
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const yy = -hl * 0.18 + i * hl * 0.36;
        ctx.beginPath();
        ctx.moveTo(sx * hw * 0.98, yy - 5);
        ctx.lineTo(sx * hw * 1.22, yy);
        ctx.lineTo(sx * hw * 0.98, yy + 6);
        ctx.closePath();
        ctx.fillStyle = ART.iceLight;
        ctx.fill();
        inkStroke(ctx, 1.6, ART.ink);
      }
    }
  }
  // 桅顶旗：铜青底朱砂尖（破冰号与普通帆船区分）
  const wave = Math.sin(time * 5) * 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -hl * 0.84);
  ctx.lineTo(hw * 0.54, -hl * 0.78 + wave * 0.4);
  ctx.lineTo(0, -hl * 0.72);
  ctx.closePath();
  ctx.fillStyle = ART.verdigLight;
  ctx.fill();
  inkStroke(ctx, 1.3, ART.ink);
  ctx.restore();
}

function _drawFisherLook(ctx, hl, hw, stage, time) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pulse = 0.5 + 0.5 * Math.sin(time * 5.2);
  // 船尾渔火盆：铜盆 + 朱砂火舌（三阶逐级加高）
  const fireAt = (x, y, k) => {
    ctx.fillStyle = ART.ink;
    ctx.beginPath(); ctx.ellipse(x, y + 2, 8 * k, 4 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ART.wood;
    ctx.beginPath(); ctx.ellipse(x, y, 7 * k, 3.4 * k, 0, 0, Math.PI * 2); ctx.fill();
    inkStroke(ctx, 1.4, ART.ink);
    for (let i = 0; i < 3; i++) {
      const fl = Math.sin(time * 9 + i * 1.8) * 2.2 * k;
      ctx.beginPath();
      ctx.moveTo(x + (i - 1) * 4.2 * k, y - 2 * k);
      ctx.quadraticCurveTo(x + (i - 1) * 4.8 * k + fl, y - (10 + i * 2) * k, x + (i - 1) * 3.4 * k, y - (18 + i * 3) * k);
      ctx.quadraticCurveTo(x + (i - 1) * 1.6 * k, y - 8 * k, x + (i - 1) * 1.4 * k, y - 2 * k);
      ctx.closePath();
      ctx.fillStyle = i === 1 ? ART.amberLight : (i === 0 ? ART.amber : ART.coral);
      ctx.fill();
      inkStroke(ctx, 1.0, ART.ink);
    }
    lampTicks(ctx, x, y - 12 * k, 12 * k, ART.amberLight, 0.42 + 0.22 * pulse, 1.3);
  };
  // 船尾大渔火（第 1 阶即有）
  fireAt(hw * 0.5, hl * 0.56, stage >= 3 ? 1.15 : 0.95);
  // 第 2 阶：两舷渔网架
  if (stage >= 2) {
    for (const sx of [-1, 1]) {
      const x0 = sx * hw * 0.88;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(x0, -hl * 0.28); ctx.lineTo(x0, hl * 0.26); ctx.stroke();
      ctx.strokeStyle = ART.woodLight;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x0, -hl * 0.28); ctx.lineTo(x0, hl * 0.26); ctx.stroke();
      // 网面：网格线 + 黄铜浮子
      ctx.strokeStyle = shipHexA(ART.paper, 0.62);
      ctx.lineWidth = 1.0;
      for (let i = 0; i < 3; i++) {
        const yy = -hl * 0.2 + i * hl * 0.16;
        ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 + sx * hw * 0.34, yy + hl * 0.06); ctx.stroke();
      }
      for (let i = 0; i < 2; i++) {
        const xx = x0 + sx * hw * (0.14 + i * 0.16);
        ctx.beginPath(); ctx.moveTo(xx, -hl * 0.24); ctx.lineTo(xx, hl * 0.24); ctx.stroke();
      }
      ctx.fillStyle = ART.amber;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.arc(x0 + sx * hw * 0.34, -hl * 0.2 + i * hl * 0.16 + hl * 0.06, 1.7, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // 第 3 阶：船头渔火盆 + 旗
  if (stage >= 3) {
    fireAt(0, -hl * 0.74, 0.8);
    const wave = Math.sin(time * 5) * 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -hl * 0.86);
    ctx.lineTo(hw * 0.46, -hl * 0.80 + wave * 0.4);
    ctx.lineTo(0, -hl * 0.74);
    ctx.closePath();
    ctx.fillStyle = ART.coral;
    ctx.fill();
    inkStroke(ctx, 1.2, ART.ink);
  }
  ctx.restore();
}

function lerpAngle(a, b, t) {
  let d = b - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return a + d * t;
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
