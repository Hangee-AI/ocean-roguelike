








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
  } catch (e) {  }
  return { url: NET_DEV_URL, source: 'default-dev', env };
}
