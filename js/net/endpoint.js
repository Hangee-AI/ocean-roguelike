// 联机服务地址解析：开发 / 生产按环境切换，生产地址必须由构建期注入。
//
// 注入项（构建期写进入口，或调试时在 Console 设置；优先级从高到低）：
//   globalThis.__NET_URL = 'wss://ws.example.com/ws'     // 最终地址（生产必填）
//   globalThis.__NET_ENV = 'production' | 'development'  // 环境，缺省 development
//   URL ?server=...                                       // 仅浏览器开发页 / 真机联调
//
// 生产环境（__NET_ENV='production'）未注入 __NET_URL 时返回空串：
// 调用方必须把联机入口置为不可用，绝不能静默回退到 127.0.0.1。
export const NET_DEV_URL = 'ws://127.0.0.1:8787/ws';

export const NET_ENV = {
  DEVELOPMENT: 'development',
  PRODUCTION: 'production',
};

export function resolveNetEnv() {
  return globalThis.__NET_ENV === NET_ENV.PRODUCTION
    ? NET_ENV.PRODUCTION
    : NET_ENV.DEVELOPMENT;
}

export function resolveNetEndpoint({ search = '', env = resolveNetEnv(), overrideUrl = '' } = {}) {
  const direct = overrideUrl || globalThis.__NET_URL;
  if (direct) return { url: String(direct), source: 'injected', env };
  if (env === NET_ENV.PRODUCTION) {
    return { url: '', source: 'missing-production', env };
  }
  try {
    const q = new URLSearchParams(search).get('server');
    if (q) return { url: q, source: 'query', env };
  } catch (e) { /* 非浏览器环境 */ }
  return { url: NET_DEV_URL, source: 'default-dev', env };
}
