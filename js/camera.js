
import { CONFIG } from './config.js';

export class Camera {
  constructor(viewW, viewH, x, y) {
    this.viewW = viewW;
    this.viewH = viewH;
    this.x = x - viewW / 2;
    this.y = y - viewH / 2;
    this.shake = 0; 
    this.shakeScale = 1; 
    this.kickX = 0; 
    this.kickY = 0;
    this.punchK = 0; 
    
    this.shakeScale = 1;
    this._lookX = 0; 
    this._lookY = 0;
    this._clamp();
  }

  setShakeScale(scale) {
    const s = Number(scale);
    this.shakeScale = Math.max(0, Math.min(1, Number.isFinite(s) ? s : 1));
    if (this.shakeScale <= 0) {
      this.shake = 0;
      this.kickX = 0;
      this.kickY = 0;
      this.punchK = 0;
    }
  }

  addShake(amount) {
    // 全模式永久关闭相机抖动：攻击/命中/技能都不再抽动画面。
    this.shake = 0;
  }

  
  addKick(dx, dy, amount) {
    this.kickX = 0;
    this.kickY = 0;
  }

  
  punch(amount) {
    this.punchK = 0;
  }

  update(dt) {
    // 画面位置只跟船平滑跟随；任何抖动/顶推/缩放冲击都保持为 0。
    this.shake = 0;
    this.kickX = 0;
    this.kickY = 0;
    this.punchK = 0;
  }

  follow(dt, target) {
    const c = CONFIG.camera;
    
    const lx = clamp(target.vx * c.lookahead, -(c.lookMax || 90), c.lookMax || 90);
    const ly = clamp(target.vy * c.lookahead, -(c.lookMax || 90), c.lookMax || 90);
    const kl = 1 - Math.exp(-(c.lookDamp || 6) * dt);
    this._lookX += (lx - this._lookX) * kl;
    this._lookY += (ly - this._lookY) * kl;
    const lookX = target.x + this._lookX - this.viewW / 2;
    const lookY = target.y + this._lookY - this.viewH / 2;
    const k = 1 - Math.exp(-c.lerp * dt);
    this.x += (lookX - this.x) * k;
    this.y += (lookY - this.y) * k;
    this._clamp();
  }

  _clamp() {
    this.x = Math.max(0, Math.min(CONFIG.world.width - this.viewW, this.x));
    this.y = Math.max(0, Math.min(CONFIG.world.height - this.viewH, this.y));
  }
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
