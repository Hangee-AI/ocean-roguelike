// 本地存储适配：抖音小游戏 / 浏览器 / 内存（Node 测试）
// 只用于保存断线重连令牌与昵称，不存业务数据。
const memory = new Map();

function memoryStorage() {
  return {
    get: (k) => (memory.has(k) ? memory.get(k) : null),
    set: (k, v) => { memory.set(k, v); },
    remove: (k) => { memory.delete(k); },
  };
}

// 重连凭证存储：小游戏用 tt 存储（跨重启可恢复）；浏览器用 sessionStorage，
// 保证同源多标签各自持有自己的 token，不会互相顶掉；Node 测试用独立内存。
export function createTokenStorage() {
  if (typeof tt !== 'undefined' && typeof tt.getStorageSync === 'function') {
    return createStorage();
  }
  if (typeof sessionStorage !== 'undefined') {
    return {
      get: (k) => {
        try { return sessionStorage.getItem(k); } catch { return null; }
      },
      set: (k, v) => {
        try { sessionStorage.setItem(k, v); } catch { /* ignore */ }
      },
      remove: (k) => {
        try { sessionStorage.removeItem(k); } catch { /* ignore */ }
      },
    };
  }
  return memoryStorage();
}

export function createStorage() {
  if (typeof tt !== 'undefined' && typeof tt.getStorageSync === 'function') {
    return {
      get: (k) => {
        try {
          const v = tt.getStorageSync(k);
          return v === '' || v === undefined ? null : v;
        } catch {
          return null;
        }
      },
      set: (k, v) => {
        try { tt.setStorageSync(k, v); } catch { /* ignore */ }
      },
      remove: (k) => {
        try { tt.removeStorageSync(k); } catch { /* ignore */ }
      },
    };
  }
  if (typeof localStorage !== 'undefined') {
    return {
      get: (k) => {
        try { return localStorage.getItem(k); } catch { return null; }
      },
      set: (k, v) => {
        try { localStorage.setItem(k, v); } catch { /* ignore */ }
      },
      remove: (k) => {
        try { localStorage.removeItem(k); } catch { /* ignore */ }
      },
    };
  }
  return memoryStorage();
}
