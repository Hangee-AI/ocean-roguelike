

const memory = new Map();

function memoryStorage() {
  return {
    get: (k) => (memory.has(k) ? memory.get(k) : null),
    set: (k, v) => { memory.set(k, v); },
    remove: (k) => { memory.delete(k); },
  };
}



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
        try { sessionStorage.setItem(k, v); } catch {  }
      },
      remove: (k) => {
        try { sessionStorage.removeItem(k); } catch {  }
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
        try { tt.setStorageSync(k, v); } catch {  }
      },
      remove: (k) => {
        try { tt.removeStorageSync(k); } catch {  }
      },
    };
  }
  if (typeof localStorage !== 'undefined') {
    return {
      get: (k) => {
        try { return localStorage.getItem(k); } catch { return null; }
      },
      set: (k, v) => {
        try { localStorage.setItem(k, v); } catch {  }
      },
      remove: (k) => {
        try { localStorage.removeItem(k); } catch {  }
      },
    };
  }
  return memoryStorage();
}
