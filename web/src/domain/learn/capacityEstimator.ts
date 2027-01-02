export interface CapacityPreset {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  readonly dauMillions: number;
  readonly actionsPerUserPerDay: number;
  readonly readToWriteRatio: number;
  readonly avgPayloadKb: number;
  readonly peakMultiplier: number;
  readonly retentionYears: number;
  readonly replicationFactor: number;
}

export interface CapacityInput {
  readonly dauMillions: number;
  readonly actionsPerUserPerDay: number;
  readonly readToWriteRatio: number;
  readonly avgPayloadKb: number;
  readonly peakMultiplier: number;
  readonly retentionYears: number;
  readonly replicationFactor: number;
}

export interface CapacityResult {
  readonly writeQps: number;
  readonly readQps: number;
  readonly peakWriteQps: number;
  readonly peakReadQps: number;
  readonly dailyStorageGb: number;
  readonly yearlyStorageTb: number;
  readonly totalRetentionTb: number;
  readonly hotCacheGb: number;
  readonly writeBandwidthMbps: number;
  readonly readBandwidthMbps: number;
  readonly architectureNotes: readonly string[];
}

export const CAPACITY_PRESETS: readonly CapacityPreset[] = [
  {
    id: 'url-shortener',
    name: 'URL Shortener',
    summary: 'Read-heavy redirect service (100:1 read/write, tiny payloads).',
    dauMillions: 50,
    actionsPerUserPerDay: 2,
    readToWriteRatio: 100,
    avgPayloadKb: 0.5,
    peakMultiplier: 3,
    retentionYears: 5,
    replicationFactor: 3,
  },
  {
    id: 'social-feed',
    name: 'Social Timeline',
    summary: 'High-fanout feed with media metadata and bursty reads.',
    dauMillions: 100,
    actionsPerUserPerDay: 3,
    readToWriteRatio: 50,
    avgPayloadKb: 2,
    peakMultiplier: 4,
    retentionYears: 5,
    replicationFactor: 3,
  },
  {
    id: 'chat-app',
    name: 'Real-Time Chat',
    summary: 'Write-heavy bidirectional messaging (1:1 read/write ratio).',
    dauMillions: 40,
    actionsPerUserPerDay: 40,
    readToWriteRatio: 2,
    avgPayloadKb: 0.4,
    peakMultiplier: 5,
    retentionYears: 5,
    replicationFactor: 3,
  },
  {
    id: 'payment-ledger',
    name: 'Payment Ledger',
    summary: 'Strongly consistent financial writes with multi-year audit retention.',
    dauMillions: 15,
    actionsPerUserPerDay: 4,
    readToWriteRatio: 5,
    avgPayloadKb: 1.5,
    peakMultiplier: 5,
    retentionYears: 7,
    replicationFactor: 3,
  },
  {
    id: 'video-platform',
    name: 'Video Upload Metadata & Chunks',
    summary: 'Large media objects with CDN-heavy read distribution.',
    dauMillions: 80,
    actionsPerUserPerDay: 0.2,
    readToWriteRatio: 200,
    avgPayloadKb: 5120,
    peakMultiplier: 3,
    retentionYears: 5,
    replicationFactor: 3,
  },
];

export interface LatencyReferenceRow {
  readonly operation: string;
  readonly latency: string;
  readonly interviewCue: string;
}

export const LATENCY_REFERENCE_NUMBERS: readonly LatencyReferenceRow[] = [
  {
    operation: 'L1 / L2 cache reference',
    latency: '0.5–7 ns',
    interviewCue: 'CPU-local, virtually free.',
  },
  {
    operation: 'Main memory (RAM) read',
    latency: '~100 ns',
    interviewCue: 'In-memory Redis/hash lookup scale.',
  },
  {
    operation: 'NVMe / SSD random read (4 KB)',
    latency: '~100 µs',
    interviewCue: '1,000× slower than RAM; batch reads.',
  },
  {
    operation: 'Intra-DC network round-trip',
    latency: '~0.5 ms',
    interviewCue: 'Budget ~1ms per internal RPC hop.',
  },
  {
    operation: 'Read 1 MB sequentially from SSD',
    latency: '~1 ms',
    interviewCue: 'Sequential scan beats random I/O.',
  },
  {
    operation: 'Cross-continent packet (US ↔ EU)',
    latency: '~80–150 ms',
    interviewCue: 'Push static/reads to edge CDN or regional replicas.',
  },
];

const SECONDS_PER_DAY = 86_400;

export function estimateSystemCapacity(input: CapacityInput): CapacityResult {
  const dau = Math.max(0.01, input.dauMillions) * 1_000_000;
  const writesPerDay = dau * Math.max(0.01, input.actionsPerUserPerDay);
  const writeQps = writesPerDay / SECONDS_PER_DAY;
  const readQps = writeQps * Math.max(0.1, input.readToWriteRatio);
  const peakMult = Math.max(1, input.peakMultiplier);
  const peakWriteQps = writeQps * peakMult;
  const peakReadQps = readQps * peakMult;

  const payloadBytes = Math.max(0.05, input.avgPayloadKb) * 1024;
  const dailyRawBytes = writesPerDay * payloadBytes;
  const dailyReplicatedBytes = dailyRawBytes * Math.max(1, input.replicationFactor);
  const dailyStorageGb = dailyReplicatedBytes / 1e9;
  const yearlyStorageTb = (dailyStorageGb * 365) / 1000;
  const totalRetentionTb = yearlyStorageTb * Math.max(1, input.retentionYears);

  // 80/20 rule: cache 20% of daily unique read working set (approximate from daily raw data * min(readRatio, 10))
  const dailyReadWorkingBytes = dailyRawBytes * Math.min(Math.max(1, input.readToWriteRatio), 10);
  const hotCacheGb = (dailyReadWorkingBytes * 0.2) / 1e9;

  // Bandwidth in Mbps (bytes/s * 8 / 1e6)
  const writeBandwidthMbps = (peakWriteQps * payloadBytes * 8) / 1e6;
  const readBandwidthMbps = (peakReadQps * payloadBytes * 8) / 1e6;

  const architectureNotes: string[] = [];
  if (peakWriteQps > 15_000) {
    architectureNotes.push(
      `Peak write QPS (${formatCompactNumber(peakWriteQps)}) exceeds a single primary RDBMS — shard writes or buffer via partitioned log (Kafka/Pulsar).`,
    );
  } else {
    architectureNotes.push(
      `Peak write QPS (${formatCompactNumber(peakWriteQps)}) fits on a single tuned Postgres primary or small sharded cluster.`,
    );
  }
  if (peakReadQps > 50_000) {
    architectureNotes.push(
      `High read fan-out (${formatCompactNumber(peakReadQps)} peak QPS) — front with Redis cluster (~${formatStorageGb(hotCacheGb)} hot cache) and read replicas.`,
    );
  }
  if (readBandwidthMbps > 5_000) {
    architectureNotes.push(
      `Peak egress (${formatCompactNumber(readBandwidthMbps)} Mbps) warrants CDN edge caching and object storage.`,
    );
  }
  if (totalRetentionTb > 50) {
    architectureNotes.push(
      `${totalRetentionTb.toFixed(1)} TB retention total — tier cold partitions to object storage (S3/GCS) with lifecycle policies.`,
    );
  }

  return {
    writeQps,
    readQps,
    peakWriteQps,
    peakReadQps,
    dailyStorageGb,
    yearlyStorageTb,
    totalRetentionTb,
    hotCacheGb,
    writeBandwidthMbps,
    readBandwidthMbps,
    architectureNotes,
  };
}

export function formatCompactNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  if (value >= 10) return `${Math.round(value)}`;
  return value.toFixed(1);
}

export function formatStorageGb(gb: number): string {
  if (gb >= 1000) return `${(gb / 1000).toFixed(2)} TB`;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  return `${Math.max(1, Math.round(gb * 1000))} MB`;
}

export function formatCapacityMarkdown(
  name: string,
  input: CapacityInput,
  result: CapacityResult,
): string {
  return [
    `# Capacity Estimate — ${name}`,
    `- DAU: ${input.dauMillions}M · Actions/user/day: ${input.actionsPerUserPerDay} · Read:Write = ${input.readToWriteRatio}:1 · Payload: ${input.avgPayloadKb} KB`,
    `- **Write QPS:** ${formatCompactNumber(result.writeQps)} avg / ${formatCompactNumber(result.peakWriteQps)} peak (${input.peakMultiplier}×)`,
    `- **Read QPS:** ${formatCompactNumber(result.readQps)} avg / ${formatCompactNumber(result.peakReadQps)} peak`,
    `- **Storage (${input.replicationFactor}× repl):** ${formatStorageGb(result.dailyStorageGb)}/day · ${result.yearlyStorageTb.toFixed(2)} TB/yr · ${result.totalRetentionTb.toFixed(1)} TB (${input.retentionYears} yr)`,
    `- **Hot Cache (20% rule):** ~${formatStorageGb(result.hotCacheGb)}`,
    `- **Peak Bandwidth:** ${formatCompactNumber(result.writeBandwidthMbps)} Mbps in / ${formatCompactNumber(result.readBandwidthMbps)} Mbps out`,
    '',
    '## Architectural Takeaways',
    ...result.architectureNotes.map((note) => `- ${note}`),
  ].join('\n');
}
