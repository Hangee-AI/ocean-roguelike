

import { MAX_PAYLOAD_BYTES } from './protocol.js';

export function hasWebSocket() {
  return typeof WebSocket !== 'undefined';
}

export function hasTTSocket() {
  return typeof tt !== 'undefined' && typeof tt.connectSocket === 'function';
}

function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function browserTransport(url, handlers) {
  const ws = new WebSocket(url);
  ws.onopen = () => handlers.onOpen?.();
  ws.onmessage = (ev) => {
    if (typeof ev.data !== 'string') return; 
    if (ev.data.length > MAX_PAYLOAD_BYTES) return;
    const msg = safeParse(ev.data);
    if (msg) handlers.onMessage?.(msg);
  };
  ws.onclose = (ev) => handlers.onClose?.({ code: ev.code, reason: ev.reason, wasClean: ev.wasClean });
  ws.onerror = () => handlers.onError?.(new Error('websocket error'));
  return {
    impl: 'browser',
    get state() { return ws.readyState; },
    send(obj) {
      if (ws.readyState === 1) ws.send(JSON.stringify(obj));
    },
    close(code = 1000, reason = '') {
      try { ws.close(code, reason); } catch {  }
    },
  };
}

function ttTransport(url, handlers) {
  const sock = tt.connectSocket({ url });
  sock.onOpen?.(() => handlers.onOpen?.());
  sock.onMessage?.((res) => {
    const raw = typeof res.data === 'string' ? res.data : '';
    if (!raw) return;
    const msg = safeParse(raw);
    if (msg) handlers.onMessage?.(msg);
  });
  sock.onClose?.((res) => handlers.onClose?.({
    code: res && res.code != null ? res.code : 1000,
    reason: (res && res.reason) || '',
    wasClean: true,
  }));
  sock.onError?.(() => handlers.onError?.(new Error('tt socket error')));
  return {
    impl: 'tt',
    get state() { return 1; },
    send(obj) {
      try { sock.send({ data: JSON.stringify(obj) }); } catch {  }
    },
    close() {
      try { sock.close(); } catch {  }
    },
  };
}


export function createTransport(url, handlers, transportFactory = null) {
  if (transportFactory) return transportFactory(url, handlers);
  if (hasTTSocket()) return ttTransport(url, handlers);
  if (hasWebSocket()) return browserTransport(url, handlers);
  throw new Error('当前环境不支持 WebSocket');
}
