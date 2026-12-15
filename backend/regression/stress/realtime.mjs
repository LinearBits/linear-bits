import { performance } from 'node:perf_hooks';
import WebSocket from 'ws';
import { percentile } from './metrics.mjs';
import { requireResponse } from './http.mjs';

function wsURL(baseUrl, code, client) {
  const url = new URL(baseUrl);
  url.protocol = 'ws:';
  url.pathname = '/ws';
  url.searchParams.set('room', code);
  url.searchParams.set('name', client.name);
  url.searchParams.set('pid', client.pid);
  url.searchParams.set('cap', '8');
  if (client.spectator) url.searchParams.set('role', 'spectator');
  return url.toString();
}

async function openClient({ baseUrl, origin, code, client, metrics }) {
  const startedAt = performance.now();
  return new Promise((resolve) => {
    const socket = new WebSocket(wsURL(baseUrl, code, client), {
      headers: { Origin: origin, 'X-Forwarded-For': client.ip },
      handshakeTimeout: 5000
    });
    let settled = false;
    let opened = false;
    let handshakeDurationMs = 0;
    const welcomeTimeout = setTimeout(() => {
      if (socket.readyState === WebSocket.OPEN) socket.terminate();
      finish({ socket, opened: false, error: 'welcome timed out', durationMs: handshakeDurationMs || performance.now() - startedAt });
    }, 5000);
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(welcomeTimeout);
      resolve(result);
    };
    socket.on('open', () => {
      opened = true;
      handshakeDurationMs = performance.now() - startedAt;
    });
    socket.on('unexpected-response', (_request, response) => finish({ socket, opened: false, status: response.statusCode, durationMs: performance.now() - startedAt }));
    socket.on('error', (error) => finish({ socket, opened: false, error: error.message, durationMs: performance.now() - startedAt }));
    socket.on('close', () => {
      if (opened && !metrics.plannedClose) metrics.unexpectedCloses++;
      if (!settled) finish({ socket, opened: false, error: 'closed before welcome', durationMs: handshakeDurationMs || performance.now() - startedAt });
    });
    socket.on('message', (data) => {
      metrics.messagesReceived++;
      try {
        const message = JSON.parse(data.toString());
        if (message.t === 'welcome') {
          metrics.welcomes++;
          finish({ socket, opened: true, durationMs: handshakeDurationMs || performance.now() - startedAt });
        }
        if (message.t === 'relay' && Number.isFinite(message.d?.sentAt)) {
          metrics.relaysReceived++;
          metrics.relayLatencyMs.push(Math.max(0, Date.now() - message.d.sentAt));
          const key = `${message.d.messageId}\u0000${client.pid}`;
          if (!metrics.expectedDeliveryKeys.has(key)) {
            metrics.unexpectedRelayDeliveries++;
          } else if (metrics.deliveredRelayKeys.has(key)) {
            metrics.duplicateRelayDeliveries++;
          } else {
            metrics.deliveredRelayKeys.add(key);
          }
        }
      } catch {
        metrics.invalidMessages++;
      }
    });
  });
}

export async function runRealtimeWorkload({ config, bootstrap, profile }) {
  const definition = profile.websocket;
  const metrics = {
    requestedConnections: 0,
    openedConnections: 0,
    connectionErrors: 0,
    unexpectedCloses: 0,
    welcomes: 0,
    messagesSent: 0,
    messagesReceived: 0,
    relaysReceived: 0,
    expectedRelayDeliveries: 0,
    invalidMessages: 0,
    handshakeLatencyMs: [],
    relayLatencyMs: []
  };
  metrics.plannedClose = false;
  metrics.expectedDeliveryKeys = new Set();
  metrics.deliveredRelayKeys = new Set();
  metrics.duplicateRelayDeliveries = 0;
  metrics.unexpectedRelayDeliveries = 0;
  metrics.forcedTerminations = 0;
  const groups = [];
  const roomCount = Math.ceil(definition.manyRoomClients / 2) + 1;
  const roomCodes = await Promise.all(Array.from({ length: roomCount }, async (_, index) => {
    const response = await requireResponse({
      ...config,
      path: '/new',
      ip: `198.28.0.${index + 1}`
    }, [200], `realtime room ${index + 1}`);
    return response.body?.code;
  }));
  if (roomCodes.some((code) => !code)) throw new Error('realtime room setup omitted a code');

  for (let index = 0; index < definition.manyRoomClients; index += 2) {
    groups.push({
      code: roomCodes[index / 2],
      clients: Array.from({ length: Math.min(2, definition.manyRoomClients - index) }, (_, offset) => ({
        name: `Many ${index + offset + 1}`,
        pid: `many-${bootstrap.runId}-${index + offset}`,
        ip: `198.28.1.${index + offset + 1}`,
        sender: offset === 0,
        spectator: false
      }))
    });
  }
  groups.push({
    code: roomCodes.at(-1),
    clients: [
      ...Array.from({ length: definition.fanoutPlayers }, (_, index) => ({
        name: `Fanout Player ${index + 1}`,
        pid: `fanout-player-${bootstrap.runId}-${index}`,
        ip: `198.28.2.${index + 1}`,
        sender: index === 0,
        spectator: false
      })),
      ...Array.from({ length: definition.fanoutSpectators }, (_, index) => ({
        name: `Fanout Spectator ${index + 1}`,
        pid: `fanout-spectator-${bootstrap.runId}-${index}`,
        ip: `198.28.3.${index + 1}`,
        sender: false,
        spectator: true
      }))
    ]
  });

  const opened = [];
  for (const group of groups) {
    for (const client of group.clients) {
      metrics.requestedConnections++;
      const connection = await openClient({ ...config, code: group.code, client, metrics });
      metrics.handshakeLatencyMs.push(connection.durationMs);
      if (connection.opened) {
        metrics.openedConnections++;
        opened.push({ ...connection, client, code: group.code });
      } else {
        metrics.connectionErrors++;
      }
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  }

  for (const connection of opened) {
    connection.peers = opened.filter((candidate) => candidate.code === connection.code && candidate.client.pid !== connection.client.pid);
  }
  await new Promise((resolve) => setTimeout(resolve, 250));
  const senders = opened.filter((connection) => connection.client.sender);
  const timers = senders.map((connection, senderIndex) => setInterval(() => {
    if (connection.socket.readyState !== WebSocket.OPEN || connection.socket.bufferedAmount > 64 * 1024) return;
    const messageId = `${bootstrap.runId}:${senderIndex}:${metrics.messagesSent}`;
    const payload = JSON.stringify({ t: 'relay', d: { messageId, sender: senderIndex, sequence: metrics.messagesSent, sentAt: Date.now() } });
    for (const peer of connection.peers) metrics.expectedDeliveryKeys.add(`${messageId}\u0000${peer.client.pid}`);
    connection.socket.send(payload);
    metrics.messagesSent++;
  }, 1000 / definition.messagesPerSecond));
  const heartbeatTimer = setInterval(() => {
    for (const connection of opened) {
      if (connection.socket.readyState === WebSocket.OPEN && connection.socket.bufferedAmount <= 64 * 1024) {
        connection.socket.send('{"t":"ping"}');
      }
    }
  }, 20_000);

  const durationMs = profile.stages.reduce((sum, stage) => sum + stage.durationMs, 0);
  await new Promise((resolve) => setTimeout(resolve, durationMs));
  timers.forEach(clearInterval);
  clearInterval(heartbeatTimer);
  await new Promise((resolve) => setTimeout(resolve, 250));
  metrics.plannedClose = true;
  for (const connection of opened) connection.socket.close(1000, 'stress complete');
  await Promise.race([
    Promise.all(opened.map((connection) => new Promise((resolve) => {
      if (connection.socket.readyState === WebSocket.CLOSED) resolve();
      else connection.socket.once('close', resolve);
    }))),
    new Promise((resolve) => setTimeout(resolve, 3000))
  ]);
  for (const connection of opened) {
    if (connection.socket.readyState !== WebSocket.CLOSED) {
      metrics.forcedTerminations++;
      connection.socket.terminate();
    }
  }

  const expectedRelayDeliveries = metrics.expectedDeliveryKeys.size;
  const uniqueRelayDeliveries = metrics.deliveredRelayKeys.size;

  return {
    requestedConnections: metrics.requestedConnections,
    openedConnections: metrics.openedConnections,
    connectionErrors: metrics.connectionErrors,
    connectRate: metrics.requestedConnections === 0 ? 1 : metrics.openedConnections / metrics.requestedConnections,
    unexpectedCloses: metrics.unexpectedCloses,
    welcomes: metrics.welcomes,
    messagesSent: metrics.messagesSent,
    messagesReceived: metrics.messagesReceived,
    relaysReceived: metrics.relaysReceived,
    expectedRelayDeliveries,
    uniqueRelayDeliveries,
    duplicateRelayDeliveries: metrics.duplicateRelayDeliveries,
    unexpectedRelayDeliveries: metrics.unexpectedRelayDeliveries,
    deliveryRatio: expectedRelayDeliveries === 0 ? 0 : uniqueRelayDeliveries / expectedRelayDeliveries,
    forcedTerminations: metrics.forcedTerminations,
    invalidMessages: metrics.invalidMessages,
    handshakeLatencyMs: {
      p95: percentile(metrics.handshakeLatencyMs, 0.95),
      p99: percentile(metrics.handshakeLatencyMs, 0.99),
      max: metrics.handshakeLatencyMs.length ? Math.max(...metrics.handshakeLatencyMs) : 0
    },
    relayLatencyMs: {
      p95: percentile(metrics.relayLatencyMs, 0.95),
      p99: percentile(metrics.relayLatencyMs, 0.99),
      max: metrics.relayLatencyMs.length ? Math.max(...metrics.relayLatencyMs) : 0
    }
  };
}
