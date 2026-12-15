// 平台能力封装（抖音小游戏）：震动 / 安全区 / 前后台 / 分享 / 录屏
// 所有调用都做了存在性判断与 try/catch：没有 tt API 的环境静默降级，绝不影响游戏。
export class Platform {
  constructor() {
    this.safe = { top: 0, right: 0, bottom: 0, left: 0 };
    this.canShare = false;
    this._recSupported = false;
    this._rec = null;
    this._recHooked = false;
    this._videoPath = '';
    this._lastVibrate = 0;
    this._readSafeArea();
    try {
      this.canShare = typeof tt !== 'undefined' && typeof tt.shareAppMessage === 'function';
      this._recSupported = typeof tt !== 'undefined' && typeof tt.getGameRecorderManager === 'function';
    } catch (e) { /* 无平台环境 */ }
  }

  // 安全区：优先用调试覆盖 __SAFE_AREA，否则读系统信息；异常时保持 0 内边距
  _readSafeArea() {
    const forced = globalThis.__SAFE_AREA;
    if (forced && typeof forced === 'object') {
      this.safe = { top: forced.top | 0, right: forced.right | 0, bottom: forced.bottom | 0, left: forced.left | 0 };
      return;
    }
    try {
      const i = tt.getSystemInfoSync();
      const sa = i && i.safeArea;
      if (sa && i.screenWidth && i.screenHeight) {
        this.safe = {
          top: Math.max(0, Math.round(sa.top || 0)),
          left: Math.max(0, Math.round(sa.left || 0)),
          right: Math.max(0, Math.round(i.screenWidth - (sa.right || i.screenWidth))),
          bottom: Math.max(0, Math.round(i.screenHeight - (sa.bottom || i.screenHeight))),
        };
      }
    } catch (e) { /* ignore */ }
  }

  refreshSafeArea() {
    this._readSafeArea();
    return this.safe;
  }

  // 短震动：light / medium / heavy；45ms 内合并，避免密集命中疯狂震
  vibrate(kind = 'light') {
    if (typeof tt === 'undefined' || typeof tt.vibrateShort !== 'function') return false;
    const t = Date.now();
    if (t - this._lastVibrate < 45) return false;
    this._lastVibrate = t;
    try {
      tt.vibrateShort({ type: kind === 'heavy' ? 'heavy' : kind === 'medium' ? 'medium' : 'light' });
      return true;
    } catch (e) { return false; }
  }

  onHide(fn) {
    try { if (typeof tt !== 'undefined' && typeof tt.onHide === 'function') tt.onHide(fn); } catch (e) { /* ignore */ }
  }

  onShow(fn) {
    try { if (typeof tt !== 'undefined' && typeof tt.onShow === 'function') tt.onShow(fn); } catch (e) { /* ignore */ }
  }

  share(opts = {}) {
    if (!this.canShare) return false;
    try {
      tt.shareAppMessage(Object.assign({ title: '怒潮孤帆 · 来挑战我的种子' }, opts));
      return true;
    } catch (e) { return false; }
  }

  hasRecorder() {
    return this._recSupported;
  }

  _recorder() {
    if (!this._recSupported) return null;
    if (this._rec) return this._rec;
    try {
      this._rec = tt.getGameRecorderManager();
      if (this._rec && !this._recHooked && typeof this._rec.onStop === 'function') {
        this._recHooked = true;
        this._rec.onStop((res) => {
          this._videoPath = (res && (res.videoPath || res.path)) || this._videoPath;
        });
      }
    } catch (e) {
      this._rec = null;
      this._recSupported = false;
    }
    return this._rec;
  }

  startRecording(duration = 180) {
    const r = this._recorder();
    if (!r) return false;
    // 新一局录制开始：清掉上一局的高光路径，避免本局录制失败时误分享旧视频
    this._videoPath = '';
    try {
      r.start({ duration });
      return true;
    } catch (e) { return false; }
  }

  stopRecording() {
    const r = this._recorder();
    if (!r) return false;
    try {
      r.stop({
        success: (res) => { this._videoPath = (res && (res.videoPath || res.path)) || this._videoPath; },
        fail: () => {},
      });
      return true;
    } catch (e) { return false; }
  }

  // 分享刚录下的高光视频（能力缺失时静默返回 false）
  shareVideo(title = '我的深海高光') {
    if (!this._videoPath || !this.canShare) return false;
    return this.share({ channel: 'video', videoPath: this._videoPath, title });
  }
}
