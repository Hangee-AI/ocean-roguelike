// 联机服务地址解析：只在构建期显式注入地址时才出网。
//
// 注入项（构建期写进入口，或调试时在 Console 设置；优先级从高到低）：
//   globalThis.__NET_URL = 'wss://ws.example.com/ws'     // 最终地址（生产必填）
//   globalThis.__NET_ENV = 'production' | 'development'  // 环境，缺省 development
//   URL ?server=...                                       // 仅开发环境，浏览器调试页显式指定
//
// 代码里不内置任何本机/开发默认地址：缺配置时返回空串，调用方必须把联机入口置灰且不出网。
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
    const q = search ? new URLSearchParams(search).get('server') : '';
    if (q) return { url: q, source: 'query', env };
  } catch (e) { /* 非浏览器环境 */ }
  return { url: '', source: 'unconfigured', env };
}
