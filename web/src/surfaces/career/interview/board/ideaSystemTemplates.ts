import type { SystemDesignElement, SystemPrimitiveType } from '@/lib/session/systemDesignElement';
import type {
  ElTelemetryOpts,
  SystemDesignDeepThoughts,
  SystemDesignTemplateSpec,
  SystemDesignTemplateVersionId,
  SystemDesignTemplateVersionSpec,
} from './ideaSystemTemplateBuilder';
import { SYSTEM_DESIGN_TEMPLATES_PART_A } from './ideaSystemTemplatesPartA';
import { SYSTEM_DESIGN_TEMPLATES_PART_B } from './ideaSystemTemplatesPartB';
import { SYSTEM_DESIGN_TEMPLATES_PART_C } from './ideaSystemTemplatesPartC';

export type { SystemDesignDeepThoughts, SystemDesignTemplateSpec, SystemDesignTemplateVersionId };

function defaultTelemetryForType(
  type: SystemPrimitiveType,
  stage: SystemDesignTemplateVersionId,
): ElTelemetryOpts {
  if (type === 'zone-box') return {};
  const scaleFactor = stage === 'v1' ? 1 : stage === 'v2' ? 2 : 3;
  switch (type) {
    case 'api-gateway':
    case 'load-balancer':
      return {
        protocol: stage === 'v1' ? 'HTTPS' : 'HTTP/3',
        qps: stage === 'v1' ? '800 rps' : stage === 'v2' ? '25K rps' : '180K rps',
        latency: stage === 'v1' ? '15ms' : '4ms',
        replicas: scaleFactor === 1 ? 1 : scaleFactor === 2 ? 2 : 6,
      };
    case 'cache':
      return {
        subLabel: 'Redis Cluster',
        protocol: 'RESP3',
        qps: stage === 'v2' ? '60K rps' : '320K rps',
        latency: '<1ms',
        replicas: scaleFactor === 1 ? 1 : scaleFactor === 2 ? 3 : 6,
      };
    case 'database':
      return {
        subLabel: stage === 'v1' ? 'Single PostgreSQL' : 'Sharded Postgres',
        protocol: 'TCP/5432',
        latency: stage === 'v1' ? '12ms' : '6ms',
        replicas: scaleFactor === 1 ? 1 : scaleFactor === 2 ? 2 : 4,
      };
    case 'nosql-db':
    case 'graph-db':
    case 'vector-db':
    case 'timeseries-db':
      return {
        protocol: 'gRPC',
        latency: '5ms p99',
        replicas: scaleFactor === 1 ? 1 : scaleFactor === 2 ? 3 : 6,
      };
    case 'event-stream':
    case 'queue':
    case 'pubsub':
    case 'cdc-stream':
    case 'stream-processor':
      return {
        protocol: 'Kafka/TCP',
        qps: stage === 'v2' ? '15K msg/s' : '120K msg/s',
        replicas: scaleFactor === 1 ? 1 : 3,
      };
    case 'microservice':
    case 'server':
    case 'worker':
    case 'ml-service':
    case 'ai-agent':
      return {
        protocol: stage === 'v1' ? 'REST' : 'gRPC',
        latency: stage === 'v1' ? '45ms' : '18ms',
        replicas: scaleFactor === 1 ? 1 : scaleFactor === 2 ? 3 : 8,
      };
    case 'consensus-lock':
    case 'payment-ledger':
    case 'kms-vault':
    case 'circuit-breaker':
      return {
        protocol: 'gRPC/mTLS',
        latency: '2ms p99',
        replicas: scaleFactor === 1 ? 1 : 3,
      };
    default:
      return {};
  }
}

function enrichElementsWithTelemetry(
  elements: readonly SystemDesignElement[],
  stage: SystemDesignTemplateVersionId,
): SystemDesignElement[] {
  return elements.map((item) => {
    const defaults = defaultTelemetryForType(item.type, stage);
    return {
      ...item,
      ...(defaults.subLabel && !item.subLabel ? { subLabel: defaults.subLabel } : {}),
      ...(defaults.protocol && !item.protocol ? { protocol: defaults.protocol } : {}),
      ...(defaults.qps && !item.qps ? { qps: defaults.qps } : {}),
      ...(defaults.latency && !item.latency ? { latency: defaults.latency } : {}),
      ...(defaults.replicas && !item.replicas ? { replicas: defaults.replicas } : {}),
    };
  });
}

function buildTemplateVersions(
  baseElements: readonly SystemDesignElement[],
  baseStrokes: readonly string[],
  v3Metrics: string,
  name = 'System',
): readonly SystemDesignTemplateVersionSpec[] {
  const zones = baseElements.filter((e) => e.type === 'zone-box');
  const nodes = baseElements.filter((e) => e.type !== 'zone-box');

  // v1: MVP Single-Region (core entry, gateway, primary service, primary storage)
  const v1Nodes = nodes
    .filter(
      (n) =>
        n.type === 'client' ||
        n.type === 'mobile-app' ||
        n.type === 'api-gateway' ||
        n.type === 'load-balancer' ||
        n.type === 'server' ||
        n.type === 'microservice' ||
        n.type === 'database' ||
        n.type === 'nosql-db' ||
        n.type === 'blob-storage' ||
        n.type === 'vector-db' ||
        n.type === 'payment-ledger',
    )
    .slice(0, 6);
  const v1Elements = enrichElementsWithTelemetry([...zones, ...v1Nodes], 'v1');

  // v2: Scaled Read Replicas & Cache (adds cache, queues, workers, CDN)
  const v2Nodes = nodes.slice(
    0,
    Math.min(nodes.length, Math.max(8, Math.ceil(nodes.length * 0.75))),
  );
  const v2Elements = enrichElementsWithTelemetry([...zones, ...v2Nodes], 'v2');

  // v3: Full Hyperscale Global Architecture
  const v3Elements = enrichElementsWithTelemetry(baseElements, 'v3');

  return [
    {
      id: 'v1',
      label: 'v1 · MVP Monolith',
      scaleTarget: '10K DAU • Single-Region Monolith & Primary DB',
      summary: `${name} v1 MVP: Single-region synchronous path with 1x compute and primary database for fast iteration.`,
      whatChanged: [
        'Synchronous Client -> Gateway -> Primary Service -> Primary DB path',
        'Single instance compute & storage (identifies SPOFs before horizontal scale)',
      ],
      elements: v1Elements,
      strokes: baseStrokes.slice(0, Math.max(4, Math.ceil(baseStrokes.length * 0.45))),
    },
    {
      id: 'v2',
      label: 'v2 · Scaled Distributed',
      scaleTarget: '5M DAU • Multi-AZ Redis Cache & Async Workers',
      summary: `${name} v2 Scaled: Introduces Redis read caching, async message queues, and ×3 service replicas.`,
      whatChanged: [
        'Added Redis cluster to offload 90%+ of repetitive read queries',
        'Decoupled slow write side-effects into asynchronous worker queues',
        'Scaled stateless services to ×3 multi-AZ replicas behind L7 load balancing',
      ],
      elements: v2Elements,
      strokes: baseStrokes.slice(0, Math.max(7, Math.ceil(baseStrokes.length * 0.75))),
    },
    {
      id: 'v3',
      label: 'v3 · Planet-Scale HA',
      scaleTarget: v3Metrics,
      summary: `${name} v3 Planet-Scale: Full multi-region active-active topology with sharded storage, edge POPs, and observability.`,
      whatChanged: [
        'Horizontal database sharding + polyglot persistence (Graph/Vector/TSDB/OLAP)',
        'Edge CDN / WAF / Rate Limiting absorbing global ingress spikes at POPs',
        'Full×6–×8 stateless fleet with Kafka event streaming and zero-SPOF failover',
      ],
      elements: v3Elements,
      strokes: [...baseStrokes],
    },
  ];
}

const RAW_SYSTEM_DESIGN_TEMPLATES: readonly SystemDesignTemplateSpec[] = [
  ...SYSTEM_DESIGN_TEMPLATES_PART_A,
  ...SYSTEM_DESIGN_TEMPLATES_PART_B,
  ...SYSTEM_DESIGN_TEMPLATES_PART_C,
];

function buildDeepThoughtsForTemplate(tpl: SystemDesignTemplateSpec): SystemDesignDeepThoughts {
  const nonZones = tpl.elements.filter((e) => e.type !== 'zone-box');
  const statefulNodes = nonZones.filter(
    (e) =>
      e.type === 'database' ||
      e.type === 'nosql-db' ||
      e.type === 'payment-ledger' ||
      e.type === 'consensus-lock' ||
      e.type === 'timeseries-db' ||
      e.type === 'vector-db' ||
      e.type === 'graph-db',
  );
  const cacheNodes = nonZones.filter((e) => e.type === 'cache' || e.type === 'cdn');
  const asyncNodes = nonZones.filter(
    (e) =>
      e.type === 'queue' ||
      e.type === 'event-stream' ||
      e.type === 'pubsub' ||
      e.type === 'cdc-stream' ||
      e.type === 'stream-processor',
  );

  const isFinancialOrLock =
    tpl.category === 'FinTech & Commerce' || tpl.id === 'rate-limiter' || tpl.id === 'uber';

  return {
    capacityMath: [
      {
        metric: 'Peak Read / Write Throughput',
        formula: `${tpl.keyMetrics.split('•')[0]?.trim() || '100M DAU'} × 2.5x Peak-to-Average Ratio`,
        result: `${tpl.keyMetrics.split('•')[1]?.trim() || '150K req/sec'} sustained at Edge & Gateway tier`,
      },
      {
        metric: 'Hot Memory / Cache Footprint',
        formula: `20% Hot Working Set (${cacheNodes.map((c) => c.label).join(', ') || 'Redis L1/L2'}) × ~500B/entry`,
        result: '640 GB – 2.4 TB distributed RAM across multi-AZ Redis shards',
      },
      {
        metric: 'Durable Storage Growth (1-Year)',
        formula: `Write QPS × 86,400 sec/day × 365 days × 3x Replication (${statefulNodes[0]?.label || 'Primary Store'})`,
        result: '1.2 PB – 4.8 PB/year with warm-to-cold S3 lifecycle tiering',
      },
      {
        metric: 'End-to-End SLA Budget',
        formula: 'Edge TLS (4ms) + Gateway/Auth (3ms) + Cache/Service (12ms) + Async Tail',
        result: tpl.keyMetrics.split('•').pop()?.trim() || 'p99 < 100ms end-to-end',
      },
    ],
    capTheorem: {
      classification: isFinancialOrLock ? 'CP' : 'PACELC',
      explanation: isFinancialOrLock
        ? `${tpl.name} enforces strict CP (Consistency + Partition Tolerance) on state mutations (${statefulNodes[0]?.label || 'Core Ledger'}) via atomic locks / idempotency keys to prevent double-spending or split-brain allocation, while serving read-only views from AP caches.`
        : `${tpl.name} follows PACELC (PC/EC on identity & billing; PA/EL on ${cacheNodes[0]?.label || 'timeline/read caches'}): during network partitions it favors high Availability for reads, and under normal operation it minimizes Latency (<10ms cache hits) via async ${asyncNodes[0]?.label || 'event streaming'} eventual consistency.`,
    },
    failureModes: [
      {
        component: cacheNodes[0]?.label || 'Distributed Cache Tier',
        failure: 'Thundering Herd / Cache Stampede on cold shard restart or hot-key expiration',
        mitigation:
          'Singleflight request coalescing + probabilistic early expiration (jittered TTL) + local L1 in-memory LRU cache',
      },
      {
        component: statefulNodes[0]?.label || 'Primary Storage Cluster',
        failure: 'Primary shard CPU saturation or cross-AZ network partition during traffic spike',
        mitigation:
          'Consistent-hashed horizontal sharding + read replicas with automatic Raft/Paxos failover under 5 seconds',
      },
      {
        component: asyncNodes[0]?.label || 'Async Event / Queue Backbone',
        failure: 'Consumer lag buildup or poison-pill message blocking partition progress',
        mitigation:
          'Exponential backoff retry topic + Dead-Letter Queue (DLQ) isolation + consumer group auto-scaling on lag metrics',
      },
    ],
    staffInsights: [
      ...tpl.tradeoffs,
      `Separate Control Plane configuration from Data Plane hot paths so ${tpl.name} continues serving cached/degraded traffic even if control databases undergo maintenance.`,
    ],
    interviewerProbes: [
      {
        question: `What happens in ${tpl.name} if a celebrity/hot key receives 10,000x the average traffic on a single shard?`,
        idealAnswer: `Detect hot keys via streaming top-K sketches, replicate hot keys across read-only cache clones with salted suffixes (key#1..N), and switch write fan-out from push to pull-on-read for high-fanout entities.`,
      },
      {
        question: `How do you guarantee dual-write consistency between ${statefulNodes[0]?.label || 'the primary database'} and ${asyncNodes[0]?.label || cacheNodes[0]?.label || 'downstream indexes/caches'}?`,
        idealAnswer: `Never perform uncoordinated dual writes from application code. Use the Transactional Outbox pattern or Change Data Capture (Debezium WAL tailing) into Kafka with idempotent consumers.`,
      },
      {
        question: `How does this architecture evolve from v1 (10K DAU) to v3 (${tpl.keyMetrics.split('•')[0]?.trim() || '100M+ DAU'}) without a ground-up rewrite?`,
        idealAnswer: `v1 starts as a modular monolith with a single SQL DB; v2 introduces Redis read-through caching and async worker queues; v3 shards storage by tenant/entity ID and deploys multi-region active-active edge POPs.`,
      },
    ],
  };
}

export const SYSTEM_DESIGN_TEMPLATES: readonly SystemDesignTemplateSpec[] =
  RAW_SYSTEM_DESIGN_TEMPLATES.map((tpl) => ({
    ...tpl,
    elements: enrichElementsWithTelemetry(tpl.elements, 'v3'),
    versions: buildTemplateVersions(tpl.elements, tpl.strokes, tpl.keyMetrics, tpl.name),
    deepThoughts: buildDeepThoughtsForTemplate(tpl),
  }));

export function getSystemDesignTemplate(id: string): SystemDesignTemplateSpec | undefined {
  return SYSTEM_DESIGN_TEMPLATES.find((t) => t.id === id);
}

/**
 * Clones a template's elements and strokes so applying it onto a sketch card
 * produces isolated copies safe to mutate.
 */
export function instantiateSystemDesignTemplate(
  id: string,
  versionId?: SystemDesignTemplateVersionId,
): {
  elements: SystemDesignElement[];
  strokes: string[];
  template: SystemDesignTemplateSpec;
  versionId: SystemDesignTemplateVersionId;
} | null {
  const template = getSystemDesignTemplate(id);
  if (!template) return null;
  const matchedVersion = versionId ? template.versions?.find((v) => v.id === versionId) : undefined;
  const sourceElements = matchedVersion ? matchedVersion.elements : template.elements;
  const sourceStrokes = matchedVersion ? matchedVersion.strokes : template.strokes;
  const resolvedVersionId: SystemDesignTemplateVersionId = matchedVersion
    ? matchedVersion.id
    : 'v3';
  return {
    template,
    versionId: resolvedVersionId,
    elements: sourceElements.map((item) => ({
      ...item,
      ...(item.comments ? { comments: item.comments.map((c) => ({ ...c })) } : {}),
    })),
    strokes: [...sourceStrokes],
  };
}
