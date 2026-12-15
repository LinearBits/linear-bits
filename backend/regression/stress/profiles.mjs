const profiles = {
  smoke: {
    description: 'Fast harness and semantic smoke check',
    accounts: 8,
    websocket: { manyRoomClients: 4, fanoutPlayers: 4, fanoutSpectators: 4, messagesPerSecond: 2 },
    stages: [
      { name: 'warmup', durationSeconds: 5, vus: 4, rps: 4 },
      { name: 'steady', durationSeconds: 10, vus: 8, rps: 8 }
    ],
    thresholds: {
      achievedScheduleRatio: 0.95,
      httpErrorRate: 0,
      unexpectedStatusRate: 0,
      httpP95Ms: 400,
      httpP99Ms: 1000,
      writeP95Ms: 750,
      writeP99Ms: 1500,
      healthP95Ms: 100,
      healthP99Ms: 250,
      coldCacheP99Ms: 1500,
      eventLoopLagP99Ms: 100,
      arrivalLatenessP99Ms: 100,
      minimumHttpSamples: 100,
      minimumWriteSamples: 1,
      minimumHealthSamples: 1,
      minimumRelaySamples: 1,
      websocketConnectRate: 1,
      websocketDeliveryRatio: 0.99,
      websocketRelayP95Ms: 100,
      websocketRelayP99Ms: 250
    }
  },
  stress: {
    description: 'Canonical warm, steady, peak, burst, and recovery stress profile',
    accounts: 96,
    websocket: { manyRoomClients: 24, fanoutPlayers: 8, fanoutSpectators: 16, messagesPerSecond: 5 },
    stages: [
      { name: 'warmup', durationSeconds: 20, vus: 8, rps: 8 },
      { name: 'steady', durationSeconds: 120, vus: 24, rps: 24 },
      { name: 'peak', durationSeconds: 60, vus: 48, rps: 72 },
      { name: 'burst', durationSeconds: 15, vus: 96, rps: 96, synchronized: true },
      { name: 'recovery', durationSeconds: 10, vus: 8, rps: 8 }
    ],
    thresholds: {
      achievedScheduleRatio: 0.95,
      httpErrorRate: 0,
      unexpectedStatusRate: 0,
      httpP95Ms: 400,
      httpP99Ms: 1000,
      writeP95Ms: 750,
      writeP99Ms: 1500,
      healthP95Ms: 100,
      healthP99Ms: 250,
      coldCacheP99Ms: 1500,
      eventLoopLagP99Ms: 150,
      arrivalLatenessP99Ms: 100,
      minimumHttpSamples: 1000,
      minimumWriteSamples: 100,
      minimumHealthSamples: 100,
      minimumRelaySamples: 100,
      websocketConnectRate: 1,
      websocketDeliveryRatio: 0.9999,
      websocketRelayP95Ms: 100,
      websocketRelayP99Ms: 250
    }
  },
  spike: {
    description: 'Synchronized 96-client traffic spike with recovery',
    accounts: 96,
    websocket: { manyRoomClients: 40, fanoutPlayers: 8, fanoutSpectators: 32, messagesPerSecond: 10 },
    stages: [
      { name: 'baseline', durationSeconds: 10, vus: 8, rps: 8 },
      { name: 'spike', durationSeconds: 15, vus: 96, rps: 96, synchronized: true },
      { name: 'recovery', durationSeconds: 20, vus: 8, rps: 8 }
    ],
    thresholds: {
      achievedScheduleRatio: 0.95,
      httpErrorRate: 0,
      unexpectedStatusRate: 0,
      httpP95Ms: 750,
      httpP99Ms: 1500,
      writeP95Ms: 1000,
      writeP99Ms: 2000,
      healthP95Ms: 150,
      healthP99Ms: 350,
      coldCacheP99Ms: 1500,
      eventLoopLagP99Ms: 250,
      arrivalLatenessP99Ms: 250,
      minimumHttpSamples: 1000,
      minimumWriteSamples: 100,
      minimumHealthSamples: 40,
      minimumRelaySamples: 100,
      websocketConnectRate: 1,
      websocketDeliveryRatio: 0.999,
      websocketRelayP95Ms: 150,
      websocketRelayP99Ms: 350
    }
  },
  soak: {
    description: 'Ten-minute sustained load and resource-recovery profile',
    accounts: 16,
    websocket: { manyRoomClients: 16, fanoutPlayers: 8, fanoutSpectators: 16, messagesPerSecond: 5 },
    stages: [
      { name: 'warmup', durationSeconds: 20, vus: 8, rps: 8 },
      { name: 'soak', durationSeconds: 600, vus: 16, rps: 16 },
      { name: 'recovery', durationSeconds: 20, vus: 8, rps: 8 }
    ],
    thresholds: {
      achievedScheduleRatio: 0.98,
      httpErrorRate: 0,
      unexpectedStatusRate: 0,
      httpP95Ms: 400,
      httpP99Ms: 1000,
      writeP95Ms: 750,
      writeP99Ms: 1500,
      healthP95Ms: 100,
      healthP99Ms: 250,
      coldCacheP99Ms: 1500,
      eventLoopLagP99Ms: 150,
      arrivalLatenessP99Ms: 100,
      minimumHttpSamples: 1000,
      minimumWriteSamples: 100,
      minimumHealthSamples: 100,
      minimumRelaySamples: 100,
      websocketConnectRate: 1,
      websocketDeliveryRatio: 0.9999,
      websocketRelayP95Ms: 100,
      websocketRelayP99Ms: 250
    }
  }
};

export const profileNames = Object.freeze(Object.keys(profiles));

export function loadProfile(name, durationScale = 1) {
  if (!profileNames.includes(name)) {
    throw new Error(`unknown stress profile ${name}; expected ${profileNames.join(', ')}`);
  }
  if (!Number.isFinite(durationScale) || durationScale < 0.05 || durationScale > 10) {
    throw new Error('duration scale must be between 0.05 and 10');
  }
  const source = profiles[name];
  return {
    ...structuredClone(source),
    name,
    durationScale,
    canonical: durationScale === 1,
    stages: source.stages.map((stage) => ({
      ...stage,
      durationMs: Math.max(1000, Math.round(stage.durationSeconds * 1000 * durationScale))
    }))
  };
}

export function expectedScheduledRequests(profile) {
  return profile.stages.reduce((total, stage) => total + Math.ceil((stage.rps * stage.durationMs / 1000) - Number.EPSILON), 0);
}
