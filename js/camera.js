// 摄像机：平滑跟随 + 速度预瞄 + 世界边界约束
import { CONFIG } from './config.js';

export class Camera {
  constructor(viewW, viewH, x, y) {
    this.viewW = viewW;
    this.viewH = viewH;
    this.x = x - viewW / 2;
    this.y = y - viewH / 2;
    this.shake = 0; // 震屏（§5.4：只给进化武器、精英死亡、鲨鱼破水）
    this.shakeScale = 1; // P18-C1 设置：屏幕震动 标准/减弱/关闭
    this.kickX = 0; // 定向后坐（开火/受击），与随机震屏分开，可读为"推了一下"
    this.kickY = 0;
    this.punchK = 0; // 缩放脉冲（开火时轻微推近）
    // 玩家设置「降低震动」：0 = 完全关闭震屏/后坐/缩放脉冲（表现层只降幅度，不改判定）
    this.shakeScale = 1;
    this._lookX = 0; // 阻尼后的预瞄向量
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
    const caps = (CONFIG.feedback && CONFIG.feedback.caps) || {};
    const max = caps.screenShake || 16;
    const scaled = Math.max(0, amount * (this.shakeScale == null ? 1 : this.shakeScale));
    this.shake = Math.min(max, Math.max(this.shake, scaled));
  }

  // 定向后坐：amount 为像素，方向由单位向量 (dx,dy) 给出
  addKick(dx, dy, amount) {
    const k = this.shakeScale == null ? 1 : this.shakeScale;
    if (k <= 0) return;
    const cap = (CONFIG.feedback && CONFIG.feedback.caps && CONFIG.feedback.caps.kick) || 4;
    const d = Math.hypot(dx, dy) || 1;
    const add = amount * k;
    this.kickX = Math.max(-cap, Math.min(cap, this.kickX + (dx / d) * add));
    this.kickY = Math.max(-cap, Math.min(cap, this.kickY + (dy / d) * add));
  }

  // 镜头缩放脉冲：正数推近，负数拉远（开火震感 / 击杀拉远）
  punch(amount) {
    const k = this.shakeScale == null ? 1 : this.shakeScale;
    if (k <= 0) return;
    const cap = (CONFIG.feedback && CONFIG.feedback.caps && CONFIG.feedback.caps.punch) || 0.08;
    this.punchK = Math.max(-cap, Math.min(cap, this.punchK + amount * k));
  }

  update(dt) {
    // 震屏衰减
    if (this.shake > 0.1) {
      this.shake *= Math.exp(-dt * 7);
    } else {
      this.shake = 0;
    }
    const kd = Math.exp(-dt * (CONFIG.camera.kickDamp || 16));
    this.kickX *= kd;
    this.kickY *= kd;
    if (Math.abs(this.kickX) < 0.05) this.kickX = 0;
    if (Math.abs(this.kickY) < 0.05) this.kickY = 0;
    if (Math.abs(this.punchK) > 0.0001) this.punchK *= Math.exp(-dt * 11);
    else this.punchK = 0;
  }

  follow(dt, target) {
    const c = CONFIG.camera;
    // 预瞄先过一层阻尼：船速突变时镜头"慢半拍"，不跟着甩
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
