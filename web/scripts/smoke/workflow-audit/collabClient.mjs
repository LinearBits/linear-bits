import { HocuspocusProvider, HocuspocusProviderWebsocket } from '@hocuspocus/provider';
import WebSocket from 'ws';
import * as Y from 'yjs';

export function waitForProviderSync(provider, label, config) {
  if (provider.synced) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} did not sync`)), config.timeoutMs);
    provider.on('synced', ({ state }) => {
      if (!state) return;
      clearTimeout(timer);
      resolve();
    });
    provider.on('authenticationFailed', ({ reason }) => {
      clearTimeout(timer);
      reject(new Error(`${label} authentication failed: ${reason || 'unknown'}`));
    });
  });
}

export async function waitForValue(read, expected, label, { config, delay }) {
  const deadline = Date.now() + config.timeoutMs;
  do {
    if (read() === expected) return;
    await delay(50);
  } while (Date.now() < deadline);
  throw new Error(`${label} did not propagate`);
}

export async function collabToken(role, documentName, apiRequest, guestToken) {
  const result = await apiRequest(role, '/api/collab/token', {
    method: 'POST',
    body: { documentName, ...(guestToken ? { guestToken } : {}) },
  });
  if (typeof result.body?.token !== 'string')
    throw new Error('collab token response is incomplete');
  if (!result.body.token && result.body.optional !== true) {
    throw new Error('collab token is empty without an explicit local optional marker');
  }
  return result.body.token;
}

export function collabClient(documentName, token, config) {
  const doc = new Y.Doc();
  class OriginWebSocket extends WebSocket {
    constructor(address, protocols) {
      super(address, protocols, { origin: config.appUrl.origin });
    }
  }
  const socket = new HocuspocusProviderWebsocket({
    url: config.hocuspocusUrl.href,
    WebSocketPolyfill: OriginWebSocket,
    autoConnect: false,
    maxAttempts: 3,
    timeout: config.timeoutMs,
  });
  const provider = new HocuspocusProvider({
    websocketProvider: socket,
    name: documentName,
    document: doc,
    token: token || null,
  });
  provider.attach();
  return { doc, socket, provider };
}

export function destroyCollab(client) {
  client.provider.destroy();
  client.socket.destroy();
  client.doc.destroy();
}
