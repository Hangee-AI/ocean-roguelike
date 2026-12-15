// 商业化挂点（§10）：激励视频广告，套抖音选题表（复活 / 刷新技能 / 奖励加成）
// 设计约束：广告不可用（unitId 未配置 / 加载失败）时调用方必须灰显按钮，绝不白送奖励
import { CONFIG } from './config.js';

export class Ads {
  constructor() {
    const cfg = CONFIG.ads || {};
    // 构建期可用 globalThis.__AD_UNIT_ID 覆盖（与埋点 __TLM_ENDPOINT 同一注入口径）
    this.unitId = globalThis.__AD_UNIT_ID || cfg.unitId || '';
    this.ready = false;
    this.ad = null;
    this.reason = '';   // unconfigured | unsupported | loading | ready | load-failed
    this._pending = []; // show() 的未决 Promise（onClose 统一结算）
    if (!this.unitId) {
      this.reason = 'unconfigured'; // 未配置：available 恒为 false，调用方灰显
      return;
    }
    try {
      if (typeof tt !== 'undefined' && tt.createRewardedVideoAd) {
        this.ad = tt.createRewardedVideoAd({ adUnitId: this.unitId });
        this.reason = 'loading';
        this.ad.onLoad(() => { this.ready = true; this.reason = 'ready'; });
        this.ad.onError(() => { this.ready = false; this.reason = 'load-failed'; });
        this.ad.onClose((res) => {
          // isEnded=true 才算完整观看；老版本回调无参数按完整处理
          const ok = !res || res.isEnded !== false;
          this._flush(ok);
        });
      } else {
        this.reason = 'unsupported'; // 非抖音环境（浏览器/测试）：静默降级
      }
    } catch (e) {
      this.ad = null;
      this.ready = false;
      this.reason = 'load-failed';
    }
  }

  get configured() {
    return !!this.unitId;
  }

  get available() {
    return !!this.ad && this.ready;
  }

  _flush(ok) {
    const list = this._pending;
    this._pending = [];
    for (const resolve of list) resolve(ok);
  }

  // 展示广告：Promise<boolean>，任何异常都 resolve(false)，不抛到游戏主循环
  show() {
    if (!this.ad) return Promise.resolve(false);
    return new Promise((resolve) => {
      this._pending.push(resolve);
      try {
        const p = this.ad.show();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            // 拉取失败：标记不可用并按"没看成"结算，避免按钮长期假可用
            this.ready = false;
            this.reason = 'load-failed';
            const i = this._pending.indexOf(resolve);
            if (i >= 0) { this._pending.splice(i, 1); resolve(false); }
            try { if (this.ad.load) this.ad.load(); } catch (e) { /* 忽略 */ }
          });
        }
      } catch (e) {
        const i = this._pending.indexOf(resolve);
        if (i >= 0) this._pending.splice(i, 1);
        resolve(false);
      }
    });
  }
}
