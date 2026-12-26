

import { CONFIG } from './config.js';

export class Ads {
  constructor() {
    const cfg = CONFIG.ads || {};
    
    this.unitId = globalThis.__AD_UNIT_ID || cfg.unitId || '';
    this.ready = false;
    this.ad = null;
    this.reason = '';   
    this._pending = []; 
    if (!this.unitId) {
      this.reason = 'unconfigured'; 
      return;
    }
    try {
      if (typeof tt !== 'undefined' && tt.createRewardedVideoAd) {
        this.ad = tt.createRewardedVideoAd({ adUnitId: this.unitId });
        this.reason = 'loading';
        this.ad.onLoad(() => { this.ready = true; this.reason = 'ready'; });
        this.ad.onError(() => { this.ready = false; this.reason = 'load-failed'; });
        this.ad.onClose((res) => {
          
          const ok = !res || res.isEnded !== false;
          this._flush(ok);
        });
      } else {
        this.reason = 'unsupported'; 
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

  
  show() {
    if (!this.ad) return Promise.resolve(false);
    return new Promise((resolve) => {
      this._pending.push(resolve);
      try {
        const p = this.ad.show();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            
            this.ready = false;
            this.reason = 'load-failed';
            const i = this._pending.indexOf(resolve);
            if (i >= 0) { this._pending.splice(i, 1); resolve(false); }
            try { if (this.ad.load) this.ad.load(); } catch (e) {  }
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
