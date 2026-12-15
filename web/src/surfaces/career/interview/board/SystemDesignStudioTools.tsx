import React, { useEffect, useMemo, useRef, useState } from 'react';
import { copyText } from '@/platform/clipboard';
import { useTransientValue } from '@/hooks/useTransientValue';
import { countLabel } from '@/lib/utils/plural';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  Flame,
  Grid,
  History,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import {
  SYSTEM_PRIMITIVE_TYPES,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
  type SystemPrimitiveType,
} from '@/lib/session/systemDesignElement';
import { createSystemElement, DEFAULT_PRIMITIVE_CONFIGS } from './ideaSystemPrimitives';
import { CapacityEstimatorPanel, type PinnedCapacityCardSpec } from './CapacityEstimatorPanel';
import { decodeStroke } from './ideaSketchStrokes';
import {
  getSystemDesignTemplate,
  SYSTEM_DESIGN_TEMPLATES,
  type SystemDesignDeepThoughts,
  type SystemDesignTemplateSpec,
  type SystemDesignTemplateVersionId,
} from './ideaSystemTemplates';
import { isImeComposing } from '@/lib/utils/keyboard';

/* =========================================================================
   1. Live Architecture Linter, SPOF Detector & Capacity/Cost Estimator
   ========================================================================= */

export interface SystemArchitectureLintFinding {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  recommendation: string;
  elementIds: string[];
  fixAction: 'scale-replicas' | 'add-gateway' | 'add-cache' | 'add-observability' | 'heal-nodes';
  fixLabel: string;
}

export interface SystemArchitectureTelemetry {
  totalNodes: number;
  estimatedPeakQps: string;
  estimatedP99Ms: number;
  availabilityTier: '99.9%' | '99.95%' | '99.99%' | '99.999%';
  estimatedMonthlyCostUsd: number;
  healthScore: number;
  findings: SystemArchitectureLintFinding[];
  flaggedElementIds: Set<string>;
}

function parseQpsString(qps?: string): number {
  if (!qps) return 0;
  const match = qps.match(/(\d+(?:\.\d+)?)\s*([kKmM])?/);
  if (!match) return 0;
  const base = Number.parseFloat(match[1] ?? '0');
  const unit = (match[2] ?? '').toLowerCase();
  if (unit === 'm') return base * 1_000_000;
  if (unit === 'k') return base * 1_000;
  return base;
}

function formatCompactQps(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M req/s`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}K req/s`;
  return `${Math.max(100, Math.round(val))} req/s`;
}

export function analyzeSystemArchitecture(
  elements: readonly SystemDesignElement[],
): SystemArchitectureTelemetry {
  const nodes = elements.filter((e) => e.type !== 'zone-box');
  const findings: SystemArchitectureLintFinding[] = [];
  const flaggedElementIds = new Set<string>();

  if (nodes.length === 0) {
    return {
      totalNodes: 0,
      estimatedPeakQps: '0 req/s',
      estimatedP99Ms: 0,
      availabilityTier: '99.9%',
      estimatedMonthlyCostUsd: 0,
      healthScore: 100,
      findings: [],
      flaggedElementIds,
    };
  }

  const hasClient = nodes.some((n) => n.type === 'client' || n.type === 'mobile-app');
  const hasEdgeGateway = nodes.some(
    (n) =>
      n.type === 'api-gateway' ||
      n.type === 'load-balancer' ||
      n.type === 'reverse-proxy' ||
      n.type === 'waf' ||
      n.type === 'rate-limiter',
  );
  const hasCacheOrCdn = nodes.some((n) => n.type === 'cache' || n.type === 'cdn');
  const hasObservability = nodes.some(
    (n) => n.type === 'observability' || n.type === 'timeseries-db',
  );
  const storageNodes = nodes.filter(
    (n) =>
      n.type === 'database' ||
      n.type === 'nosql-db' ||
      n.type === 'graph-db' ||
      n.type === 'vector-db' ||
      n.type === 'payment-ledger',
  );
  const computeNodes = nodes.filter(
    (n) => n.type === 'server' || n.type === 'microservice' || n.type === 'container',
  );

  // 1. Check for degraded / down / explicit SPOF status nodes
  const unhealthyNodes = nodes.filter(
    (n) => n.status === 'down' || n.status === 'spof' || n.status === 'degraded',
  );
  if (unhealthyNodes.length > 0) {
    for (const n of unhealthyNodes) flaggedElementIds.add(n.id);
    findings.push({
      id: 'lint-unhealthy-nodes',
      severity: 'critical',
      title: `${unhealthyNodes.length} Faulty / SPOF Node${unhealthyNodes.length > 1 ? 's' : ''} Active`,
      description: `${unhealthyNodes.map((n) => n.label).join(', ')} marked as ${unhealthyNodes[0]?.status?.toUpperCase()}.`,
      recommendation: 'Restore node health and provision multi-AZ failover replicas.',
      elementIds: unhealthyNodes.map((n) => n.id),
      fixAction: 'heal-nodes',
      fixLabel: 'Heal & Replicate (×3)',
    });
  }

  // 2. Check for single-replica stateful or compute SPOFs
  const spofNodes = [...storageNodes, ...computeNodes].filter(
    (n) => (n.replicas ?? 1) <= 1 && n.status !== 'down' && n.status !== 'spof',
  );
  if (spofNodes.length > 0) {
    for (const n of spofNodes) flaggedElementIds.add(n.id);
    findings.push({
      id: 'lint-single-replica-spof',
      severity: 'critical',
      title: `Single Point of Failure (${spofNodes.length} node${spofNodes.length > 1 ? 's' : ''} at ×1 replica)`,
      description: `${spofNodes
        .slice(0, 3)
        .map((n) => n.label)
        .join(', ')} run on a single instance without failover quorum.`,
      recommendation:
        'Scale stateless services to ×3+ pods and configure primary-replica failover for stateful stores.',
      elementIds: spofNodes.map((n) => n.id),
      fixAction: 'scale-replicas',
      fixLabel: 'Scale to ×3 Replicas',
    });
  }

  // 3. Check for unprotected ingress
  if (hasClient && !hasEdgeGateway && computeNodes.length + storageNodes.length > 0) {
    const clientIds = nodes
      .filter((n) => n.type === 'client' || n.type === 'mobile-app')
      .map((n) => n.id);
    for (const id of clientIds) flaggedElementIds.add(id);
    findings.push({
      id: 'lint-unprotected-ingress',
      severity: 'warning',
      title: 'Unprotected Client Ingress (No API Gateway / LB)',
      description:
        'Client applications connect directly to backend compute/storage without TLS termination, auth, or L7 load balancing.',
      recommendation:
        'Insert an API Gateway or Load Balancer between edge clients and backend services.',
      elementIds: clientIds,
      fixAction: 'add-gateway',
      fixLabel: '+ Add API Gateway',
    });
  }

  // 4. Check for uncached database read path
  if (storageNodes.length > 0 && !hasCacheOrCdn) {
    for (const s of storageNodes) flaggedElementIds.add(s.id);
    findings.push({
      id: 'lint-uncached-storage',
      severity: 'warning',
      title: 'Uncached Database Read Path',
      description: `${storageNodes.map((s) => s.label).join(', ')} receive direct read traffic without an in-memory Redis cache or CDN tier.`,
      recommendation:
        'Add a Distributed Cache (Redis) to absorb hot read queries and prevent DB saturation.',
      elementIds: storageNodes.map((s) => s.id),
      fixAction: 'add-cache',
      fixLabel: '+ Add Redis Cache',
    });
  }

  // 5. Check for missing observability on medium/large architectures
  if (nodes.length >= 5 && !hasObservability) {
    findings.push({
      id: 'lint-missing-observability',
      severity: 'info',
      title: 'No Observability / Metrics Collector',
      description:
        'Distributed topology has 5+ services without Prometheus/OpenTelemetry tracing or alerting.',
      recommendation:
        'Add an Observability node to collect p99 latency histograms, logs, and traces.',
      elementIds: [],
      fixAction: 'add-observability',
      fixLabel: '+ Add Observability',
    });
  }

  // Calculate aggregate QPS, latency, availability, and monthly cloud cost
  let maxParsedQps = 0;
  let costUsd = 0;
  for (const n of nodes) {
    const q = parseQpsString(n.qps);
    if (q > maxParsedQps) maxParsedQps = q;
    const rep = Math.max(1, n.replicas ?? 1);
    if (n.type === 'ml-service' || n.type === 'ai-agent') costUsd += rep * 950;
    else if (
      n.type === 'database' ||
      n.type === 'nosql-db' ||
      n.type === 'data-warehouse' ||
      n.type === 'vector-db'
    )
      costUsd += rep * 380;
    else if (n.type === 'cache' || n.type === 'event-stream' || n.type === 'search-engine')
      costUsd += rep * 240;
    else if (n.type !== 'client' && n.type !== 'mobile-app') costUsd += rep * 140;
  }

  if (maxParsedQps === 0) {
    const totalComputeReplicas = computeNodes.reduce(
      (acc, n) => acc + Math.max(1, n.replicas ?? 1),
      0,
    );
    maxParsedQps = Math.max(500, totalComputeReplicas * 4500 + (hasCacheOrCdn ? 25000 : 0));
  }

  const baseLatency =
    (hasEdgeGateway ? 4 : 8) +
    (hasCacheOrCdn ? 6 : 28) +
    (storageNodes.length > 0 ? (hasCacheOrCdn ? 5 : 22) : 8);

  const penalty = findings.reduce(
    (sum, f) => sum + (f.severity === 'critical' ? 22 : f.severity === 'warning' ? 12 : 5),
    0,
  );
  const healthScore = Math.max(15, Math.min(100, 100 - penalty));

  const availabilityTier: SystemArchitectureTelemetry['availabilityTier'] =
    healthScore >= 92 && hasEdgeGateway && hasCacheOrCdn
      ? '99.999%'
      : healthScore >= 80
        ? '99.99%'
        : healthScore >= 65
          ? '99.95%'
          : '99.9%';

  return {
    totalNodes: nodes.length,
    estimatedPeakQps: formatCompactQps(maxParsedQps),
    estimatedP99Ms: baseLatency,
    availabilityTier,
    estimatedMonthlyCostUsd: costUsd,
    healthScore,
    findings,
    flaggedElementIds,
  };
}

export function applyArchitectureLintFix(
  elements: readonly SystemDesignElement[],
  finding: SystemArchitectureLintFinding,
): SystemDesignElement[] {
  switch (finding.fixAction) {
    case 'heal-nodes':
    case 'scale-replicas': {
      const targetSet = new Set(finding.elementIds);
      return elements.map((el) => {
        if (!targetSet.has(el.id)) return el;
        return {
          ...el,
          replicas: Math.max(3, el.replicas ?? 3),
          status: 'healthy',
        };
      });
    }
    case 'add-gateway': {
      const gw = createSystemElement('api-gateway', 265, 195, 'API Gateway');
      gw.subLabel = 'TLS + Auth + Rate Limit';
      gw.protocol = 'HTTP/3';
      gw.qps = '50K rps';
      gw.latency = '3ms';
      gw.replicas = 3;
      return [...elements, gw];
    }
    case 'add-cache': {
      const cache = createSystemElement('cache', 715, 110, 'Redis Hot Cache');
      cache.subLabel = 'Read-Through Cluster';
      cache.protocol = 'RESP3';
      cache.qps = '120K rps';
      cache.latency = '<1ms';
      cache.replicas = 3;
      return [...elements, cache];
    }
    case 'add-observability': {
      const obs = createSystemElement('observability', 715, 510, 'OpenTelemetry & Metrics');
      obs.subLabel = 'Prometheus + Jaeger';
      obs.protocol = 'OTLP';
      obs.replicas = 2;
      return [...elements, obs];
    }
  }
}

/* =========================================================================
   2. Auto-Layout & Multi-Node Alignment Engine
   ========================================================================= */

export type SystemAlignMode =
  'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'distribute-h' | 'distribute-v';

function tierColumnForType(type: SystemPrimitiveType): 0 | 1 | 2 | 3 {
  switch (type) {
    case 'client':
    case 'mobile-app':
    case 'cdn':
    case 'dns':
    case 'waf':
    case 'iot-gateway':
      return 0;
    case 'load-balancer':
    case 'api-gateway':
    case 'reverse-proxy':
    case 'service-mesh':
    case 'rate-limiter':
    case 'auth-service':
    case 'circuit-breaker':
      return 1;
    case 'server':
    case 'microservice':
    case 'worker':
    case 'serverless':
    case 'container':
    case 'queue':
    case 'event-stream':
    case 'pubsub':
    case 'cdc-stream':
    case 'stream-processor':
    case 'ml-service':
    case 'ai-agent':
    case 'notification':
      return 2;
    default:
      return 3;
  }
}

export function autoLayoutSystemElements(
  elements: readonly SystemDesignElement[],
  viewHeight = 680,
): SystemDesignElement[] {
  const zones = elements.filter((e) => e.type === 'zone-box');
  const nodes = elements.filter((e) => e.type !== 'zone-box');
  if (nodes.length === 0) return [...elements];

  const columns: SystemDesignElement[][] = [[], [], [], []];
  for (const node of nodes) {
    columns[tierColumnForType(node.type)]!.push(node);
  }

  const colX = [50, 285, 515, 755] as const;
  const laidOutNodes: SystemDesignElement[] = [];

  columns.forEach((col, colIdx) => {
    if (col.length === 0) return;
    const x = colX[colIdx] ?? 500;
    const usableH = Math.max(260, viewHeight - 100);
    const stepY = Math.min(115, Math.max(72, Math.floor(usableH / Math.max(1, col.length))));
    const startY = Math.max(55, Math.round((viewHeight - stepY * (col.length - 1) - 70) / 2));

    col.forEach((node, rowIdx) => {
      if (node.locked) {
        laidOutNodes.push(node);
        return;
      }
      laidOutNodes.push({
        ...node,
        x,
        y: Math.min(viewHeight - node.height - 12, startY + rowIdx * stepY),
      });
    });
  });

  return [...zones, ...laidOutNodes];
}

export function alignSystemElements(
  elements: readonly SystemDesignElement[],
  selectedIds: ReadonlySet<string>,
  mode: SystemAlignMode,
): SystemDesignElement[] {
  const targets = elements.filter(
    (e) => selectedIds.has(e.id) && e.type !== 'zone-box' && !e.locked,
  );
  if (targets.length < 2) return [...elements];

  const minX = Math.min(...targets.map((t) => t.x));
  const maxX = Math.max(...targets.map((t) => t.x + t.width));
  const minY = Math.min(...targets.map((t) => t.y));
  const maxY = Math.max(...targets.map((t) => t.y + t.height));
  const centerX = Math.round((minX + maxX) / 2);
  const centerY = Math.round((minY + maxY) / 2);

  if (mode === 'distribute-h' && targets.length >= 3) {
    const sorted = [...targets].sort((a, b) => a.x - b.x);
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    const span = last.x - first.x;
    const step = span / (sorted.length - 1);
    const posMap = new Map<string, number>();
    sorted.forEach((item, idx) => posMap.set(item.id, Math.round(first.x + idx * step)));
    return elements.map((el) => (posMap.has(el.id) ? { ...el, x: posMap.get(el.id)! } : el));
  }

  if (mode === 'distribute-v' && targets.length >= 3) {
    const sorted = [...targets].sort((a, b) => a.y - b.y);
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    const span = last.y - first.y;
    const step = span / (sorted.length - 1);
    const posMap = new Map<string, number>();
    sorted.forEach((item, idx) => posMap.set(item.id, Math.round(first.y + idx * step)));
    return elements.map((el) => (posMap.has(el.id) ? { ...el, y: posMap.get(el.id)! } : el));
  }

  const targetIds = new Set(targets.map((t) => t.id));
  return elements.map((el) => {
    if (!targetIds.has(el.id)) return el;
    switch (mode) {
      case 'left':
        return { ...el, x: minX };
      case 'center':
        return { ...el, x: Math.round(centerX - el.width / 2) };
      case 'right':
        return { ...el, x: maxX - el.width };
      case 'top':
        return { ...el, y: minY };
      case 'middle':
        return { ...el, y: Math.round(centerY - el.height / 2) };
      case 'bottom':
        return { ...el, y: maxY - el.height };
      default:
        return el;
    }
  });
}

/* =========================================================================
   3. Mermaid.js Flowchart & Staff+ Markdown RFC Exporter
   ========================================================================= */

function safeMermaidId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_') || 'node';
}

/** Node text as Mermaid entity codes: peer-written labels never become markup. */
function mermaidText(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/&/g, '#amp;')
    .replace(/</g, '#lt;')
    .replace(/>/g, '#gt;')
    .replace(/"/g, '#quot;');
}

const CONNECTION_REACH = 16;

/**
 * Node-to-node links the user drew: an arrow or line whose start and far end
 * land on two different nodes. Returns [fromId, toId] pairs, deduplicated.
 */
function systemConnectionsFromStrokes(
  elements: readonly SystemDesignElement[],
  strokes: readonly string[],
): [string, string][] {
  const nodes = elements.filter((e) => e.type !== 'zone-box');
  const nodeAt = ([x, y]: readonly [number, number]) => {
    let best: SystemDesignElement | undefined;
    for (const n of nodes) {
      if (
        x < n.x - CONNECTION_REACH ||
        x > n.x + n.width + CONNECTION_REACH ||
        y < n.y - CONNECTION_REACH ||
        y > n.y + n.height + CONNECTION_REACH
      )
        continue;
      if (!best || n.width * n.height < best.width * best.height) best = n;
    }
    return best;
  };
  const pairs: [string, string][] = [];
  const seen = new Set<string>();
  for (const raw of strokes) {
    const points = decodeStroke(raw)?.points;
    if (!points || points.length < 2) continue;
    const start = points[0]!;
    // An arrow's tip is its farthest point from the tail (the head wings fold back).
    const end = points.reduce((far, p) =>
      Math.hypot(p[0] - start[0], p[1] - start[1]) >
      Math.hypot(far[0] - start[0], far[1] - start[1])
        ? p
        : far,
    );
    const from = nodeAt(start);
    const to = nodeAt(end);
    if (!from || !to || from.id === to.id) continue;
    const key = `${from.id}>${to.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push([from.id, to.id]);
  }
  return pairs;
}

/**
 * strokes: the canvas strokes, read for drawn connections. Without them the
 * export lists nodes only; it never guesses links the diagram does not have.
 */
export function exportSystemArchitectureMermaid(
  elements: readonly SystemDesignElement[],
  title = 'System Architecture',
  strokes?: readonly string[],
): string {
  const nodes = elements.filter((e) => e.type !== 'zone-box');
  if (nodes.length === 0) {
    return `flowchart LR\n  %% ${title} (Empty Canvas)`;
  }

  const lines: string[] = [`flowchart LR`, `  %% ${title}`];
  const tierNames = [
    'Edge_and_Clients',
    'Gateways_and_Security',
    'Compute_and_Streaming',
    'Storage_and_State',
  ] as const;
  const buckets: SystemDesignElement[][] = [[], [], [], []];

  for (const n of nodes) {
    buckets[tierColumnForType(n.type)]!.push(n);
  }

  buckets.forEach((bucket, idx) => {
    if (bucket.length === 0) return;
    lines.push(`  subgraph ${tierNames[idx]}`);
    for (const n of bucket) {
      const mid = safeMermaidId(n.id);
      const rep = n.replicas && n.replicas > 1 ? ` ×${n.replicas}` : '';
      const sub = n.subLabel ? `<br/><small>${mermaidText(n.subLabel)}</small>` : '';
      const cleanLabel = mermaidText(n.label);
      const isDb =
        n.type === 'database' ||
        n.type === 'nosql-db' ||
        n.type === 'timeseries-db' ||
        n.type === 'vector-db' ||
        n.type === 'graph-db' ||
        n.type === 'blob-storage';
      const openBracket = isDb ? '[("' : '["';
      const closeBracket = isDb ? '")]' : '"]';
      lines.push(`    ${mid}${openBracket}${cleanLabel}${rep}${sub}${closeBracket}`);
    }
    lines.push(`  end`);
  });

  if (!strokes) {
    lines.push('  %% Connections are not included in this export.');
    return lines.join('\n');
  }
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const [fromId, toId] of systemConnectionsFromStrokes(nodes, strokes)) {
    const src = byId.get(fromId)!;
    const dst = byId.get(toId)!;
    const proto = dst.protocol || src.protocol;
    const edge = proto ? `-- "${mermaidText(proto)}" -->` : '-->';
    lines.push(`  ${safeMermaidId(src.id)} ${edge} ${safeMermaidId(dst.id)}`);
  }

  return lines.join('\n');
}

/**
 * The canvas still holds the template's diagram (the same nodes), not a
 * design grown away from it: only then does the template's dossier describe it.
 */
function canvasMatchesTemplate(
  elements: readonly SystemDesignElement[],
  template: SystemDesignTemplateSpec,
  versionId: SystemDesignTemplateVersionId = 'v3',
): boolean {
  const shape = (list: readonly SystemDesignElement[]) =>
    list
      .filter((e) => e.type !== 'zone-box')
      .map((e) => `${e.id}:${e.type}`)
      .sort()
      .join('|');
  const current = shape(elements);
  const version = template.versions?.find((v) => v.id === versionId);
  return (
    (version !== undefined && shape(version.elements) === current) ||
    shape(template.elements) === current
  );
}

export function synthesizeDeepThoughtsForCanvas(
  elements: readonly SystemDesignElement[],
  activeTemplate?: SystemDesignTemplateSpec | null,
  versionId: SystemDesignTemplateVersionId = 'v3',
): SystemDesignDeepThoughts {
  if (activeTemplate?.deepThoughts && canvasMatchesTemplate(elements, activeTemplate, versionId)) {
    return activeTemplate.deepThoughts;
  }
  const telemetry = analyzeSystemArchitecture(elements);
  const nodes = elements.filter((e) => e.type !== 'zone-box');
  const stateful = nodes.filter(
    (n) =>
      n.type === 'database' ||
      n.type === 'nosql-db' ||
      n.type === 'payment-ledger' ||
      n.type === 'vector-db' ||
      n.type === 'timeseries-db',
  );
  const caches = nodes.filter((n) => n.type === 'cache' || n.type === 'cdn');

  return {
    capacityMath: [
      {
        metric: 'Aggregate Peak Throughput',
        formula: `${nodes.length} active components × replica concurrency factor`,
        result: telemetry.estimatedPeakQps,
      },
      {
        metric: 'Critical Path P99 Latency',
        formula: 'Ingress Gateway + Service Hop + Cache/Storage Lookup',
        result: `~${telemetry.estimatedP99Ms}ms p99 (${telemetry.availabilityTier} SLA)`,
      },
      {
        metric: 'Estimated Cloud Footprint',
        formula: 'Compute pods + Managed Storage + Cache RAM clusters',
        result: `~$${telemetry.estimatedMonthlyCostUsd.toLocaleString()}/month`,
      },
    ],
    capTheorem: {
      classification: 'PACELC',
      explanation: `Custom architecture with ${stateful.length} stateful store(s) and ${caches.length} cache/CDN node(s). Favor CP (linearizable/ACID) for identity and ledger writes, and AP/EL (<10ms cache reads) for high-fanout read queries.`,
    },
    failureModes:
      telemetry.findings.length > 0
        ? telemetry.findings.map((f) => ({
            component: f.title,
            failure: f.description,
            mitigation: f.recommendation,
          }))
        : [
            {
              component: caches[0]?.label || 'Cache / Edge Tier',
              failure: 'Hot-key expiration causing thundering-herd DB stampede',
              mitigation: 'Request coalescing (Singleflight) + jittered TTLs + local L1 cache',
            },
            {
              component: stateful[0]?.label || 'Primary Storage',
              failure: 'Primary shard saturation or AZ network partition',
              mitigation: 'Multi-AZ synchronous standby + automated read replica promotion',
            },
          ],
    staffInsights: [
      'Decouple synchronous user-facing read/write paths from heavy background processing via durable Kafka/SQS queues.',
      'Enforce idempotency keys on all state-mutating endpoints so client retries never cause duplicate side effects.',
      'Use circuit breakers and load shedding at the API Gateway to prevent cascading downstream timeouts.',
    ],
    interviewerProbes: [
      {
        question: 'Where is the first bottleneck if traffic spikes 10x in 60 seconds?',
        idealAnswer:
          'Stateful database connections and uncached dynamic queries saturate first. Absorb spikes at the Edge CDN/WAF, batch writes in Kafka, and serve degraded read-only cached views if DB CPU exceeds 80%.',
      },
      {
        question: 'How do we prevent dual-write inconsistency between DB and Cache/Search?',
        idealAnswer:
          'Use Change Data Capture (Debezium WAL tailing) or a Transactional Outbox table rather than application-level dual writes.',
      },
    ],
  };
}

/** One Markdown table cell: pipes and line breaks would split the row. */
function markdownCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

export function exportSystemArchitectureMarkdown(
  elements: readonly SystemDesignElement[],
  template?: SystemDesignTemplateSpec | null,
  versionId: SystemDesignTemplateVersionId = 'v3',
  strokes?: readonly string[],
): string {
  const activeTemplate =
    template && canvasMatchesTemplate(elements, template, versionId) ? template : null;
  const title = activeTemplate
    ? `${activeTemplate.name} (${versionId.toUpperCase()})`
    : 'System Architecture RFC';
  const telemetry = analyzeSystemArchitecture(elements);
  const deep = synthesizeDeepThoughtsForCanvas(elements, activeTemplate, versionId);
  const nodes = elements.filter((e) => e.type !== 'zone-box');
  const mermaid = exportSystemArchitectureMermaid(elements, title, strokes);

  const lines: string[] = [
    `# ${title} — Staff+ Architecture Specification`,
    ``,
    activeTemplate ? `> **${activeTemplate.subtitle}** — ${activeTemplate.description}` : '',
    ``,
    `## 1. Telemetry & Capacity Summary`,
    `- **Active Components:** ${telemetry.totalNodes}`,
    `- **Estimated Peak Throughput:** ${telemetry.estimatedPeakQps}`,
    `- **Critical Path Latency:** ~${telemetry.estimatedP99Ms}ms p99`,
    `- **Target Availability Tier:** ${telemetry.availabilityTier}`,
    `- **Architecture Health Score:** ${telemetry.healthScore}/100`,
    `- **Est. Monthly Cloud Run-Rate:** $${telemetry.estimatedMonthlyCostUsd.toLocaleString()}/mo`,
    ``,
    `## 2. Back-of-the-Envelope Capacity Math`,
    ...deep.capacityMath.map((m) => `- **${m.metric}:** \`${m.formula}\` → **${m.result}**`),
    ``,
    `## 3. CAP / PACELC Consistency Model (${deep.capTheorem.classification})`,
    `${deep.capTheorem.explanation}`,
    ``,
    `## 4. Component Inventory (${nodes.length} Nodes)`,
    `| Component | Type | Replicas | Protocol | Throughput / SLA | Architectural Note |`,
    `| :--- | :--- | :--- | :--- | :--- | :--- |`,
    ...nodes.map(
      (n) =>
        `| **${markdownCell(n.label)}** ${n.subLabel ? `(${markdownCell(n.subLabel)})` : ''} | \`${n.type}\` | ×${n.replicas ?? 1} | ${markdownCell(n.protocol ?? '—')} | ${markdownCell([n.qps, n.latency].filter(Boolean).join(' · ') || '—')} | ${markdownCell(n.note ?? '—')} |`,
    ),
    ``,
    `## 5. Failure Modes & Mitigations`,
    ...deep.failureModes.map(
      (fm) => `- **${fm.component}:** *${fm.failure}* → **Mitigation:** ${fm.mitigation}`,
    ),
    ``,
    `## 6. Architecture Topology (Mermaid)`,
    '```mermaid',
    mermaid,
    '```',
  ];

  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
}

/* =========================================================================
   4. Interactive Studio Top Bar Component
   ========================================================================= */

export type SketchGridMode = 'dots' | 'blueprint' | 'iso' | 'plain';

/** The last spec copy, shown on its button for a moment. */
interface ExportCopyResult {
  kind: 'mermaid' | 'markdown';
  ok: boolean;
}

export interface SystemStudioTopBarProps {
  elements: readonly SystemDesignElement[];
  /** Canvas strokes: the exports read drawn connections from them. */
  strokes?: readonly string[] | undefined;
  activeTemplateId?: string | null | undefined;
  activeTemplateVersion?: SystemDesignTemplateVersionId | undefined;
  savedVersions?: readonly SystemCanvasVersionSnapshot[] | undefined;
  activeSavedVersionId?: string | null | undefined;
  deepThoughtsOpen: boolean;
  linterOpen: boolean;
  trafficSimActive: boolean;
  chaosModeActive?: boolean | undefined;
  gridMode: SketchGridMode;
  readOnly?: boolean | undefined;
  onSelectTemplateVersion?: ((versionId: SystemDesignTemplateVersionId) => void) | undefined;
  onSaveVersionSnapshot?: (() => void) | undefined;
  onRestoreVersionSnapshot?: ((snapshot: SystemCanvasVersionSnapshot) => void) | undefined;
  onToggleDeepThoughts: () => void;
  onToggleLinter: () => void;
  onToggleTrafficSim: () => void;
  onToggleChaosMode?: (() => void) | undefined;
  onAutoLayout: () => void;
  onOpenQuickInsert: () => void;
  onCycleGridMode: () => void;
  onCopySpec?: ((kind: 'mermaid' | 'markdown') => void) | undefined;
}

export const SystemStudioTopBar: React.FC<SystemStudioTopBarProps> = ({
  elements,
  strokes,
  activeTemplateId,
  activeTemplateVersion = 'v3',
  savedVersions = [],
  activeSavedVersionId,
  deepThoughtsOpen,
  linterOpen,
  trafficSimActive,
  chaosModeActive = false,
  gridMode,
  readOnly = false,
  onSelectTemplateVersion,
  onSaveVersionSnapshot,
  onRestoreVersionSnapshot,
  onToggleDeepThoughts,
  onToggleLinter,
  onToggleTrafficSim,
  onToggleChaosMode,
  onAutoLayout,
  onOpenQuickInsert,
  onCycleGridMode,
  onCopySpec,
}) => {
  const [copied, showCopied] = useTransientValue<ExportCopyResult | null>(null);
  const copiedKind = copied?.ok ? copied.kind : null;
  const failedKind = copied && !copied.ok ? copied.kind : null;
  const activeTemplate = useMemo(
    () => (activeTemplateId ? getSystemDesignTemplate(activeTemplateId) : undefined),
    [activeTemplateId],
  );
  const telemetry = useMemo(() => analyzeSystemArchitecture(elements), [elements]);
  // The template's dossier is the answer key, as in the Deep Thoughts drawer:
  // a guest in a room exports their canvas, never the template behind it.
  const collab = useCanvasCollabOptional();
  const exportTemplate = !collab?.isCollaborating || collab.isHost ? activeTemplate : undefined;

  const handleCopy = (kind: 'mermaid' | 'markdown') => {
    const text =
      kind === 'mermaid'
        ? exportSystemArchitectureMermaid(elements, exportTemplate?.name, strokes)
        : exportSystemArchitectureMarkdown(
            elements,
            exportTemplate,
            activeTemplateVersion,
            strokes,
          );
    // "Copied!" only once the clipboard took it; a denied write says so.
    void copyText(text).then((ok) => {
      if (ok) onCopySpec?.(kind);
      showCopied({ kind, ok }, 1600);
    });
  };

  return (
    <div
      className="idea-sketch__studio-bar nodrag"
      data-testid="sketch-studio-bar"
      role="toolbar"
      aria-label="System Architecture Studio Controls"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Template Evolution Stage Switcher (v1 / v2 / v3) */}
      {activeTemplate && onSelectTemplateVersion ? (
        <div
          className="idea-sketch__studio-group"
          data-testid="sketch-template-version-bar"
          title={`${activeTemplate.name} Evolution Stages`}
        >
          <span
            className="idea-sketch__studio-tpl-badge"
            style={{ borderColor: activeTemplate.accentColor, color: activeTemplate.accentColor }}
          >
            {activeTemplate.name}
          </span>
          {(['v1', 'v2', 'v3'] as const).map((verId) => {
            const isVerActive = activeTemplateVersion === verId;
            const verSpec = activeTemplate.versions?.find((v) => v.id === verId);
            return (
              <button
                key={verId}
                type="button"
                className={`idea-sketch__studio-ver-btn${isVerActive ? ' is-active' : ''}`}
                data-testid={`sketch-template-version-${verId}`}
                disabled={readOnly}
                aria-pressed={isVerActive}
                title={verSpec ? `${verSpec.label}: ${verSpec.scaleTarget}` : verId.toUpperCase()}
                onClick={() => onSelectTemplateVersion(verId)}
              >
                {verId.toUpperCase()}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* User Canvas Version Snapshots */}
      {!readOnly && onSaveVersionSnapshot ? (
        <div className="idea-sketch__studio-group" data-testid="sketch-canvas-versions-group">
          <button
            type="button"
            className="idea-sketch__studio-btn"
            data-testid="sketch-save-version-btn"
            onClick={onSaveVersionSnapshot}
            title="Save a version snapshot of the current architecture canvas"
          >
            <History size={11} />
            <span>Snap v{savedVersions.length + 1}</span>
          </button>
          {savedVersions.map((snap) => (
            <button
              key={snap.id}
              type="button"
              className={`idea-sketch__studio-ver-btn${activeSavedVersionId === snap.id ? ' is-active' : ''}`}
              data-testid={`sketch-restore-version-${snap.id}`}
              onClick={() => onRestoreVersionSnapshot?.(snap)}
              title={`Restore ${snap.label} (${countLabel(snap.elements.length, 'node')})`}
            >
              {snap.label}
            </button>
          ))}
        </div>
      ) : null}

      {/* Core Intelligence & Simulation Controls */}
      <div className="idea-sketch__studio-group">
        <button
          type="button"
          className={`idea-sketch__studio-btn idea-sketch__studio-btn--thoughts${deepThoughtsOpen ? ' is-active' : ''}`}
          data-testid="sketch-deep-thoughts-btn"
          aria-pressed={deepThoughtsOpen}
          onClick={onToggleDeepThoughts}
          title="Open Staff+ Deep Thoughts Dossier (Capacity Math, CAP/PACELC, Failure Modes, Probes)"
        >
          <BookOpen size={11} />
          <span>Deep Thoughts</span>
        </button>

        <button
          type="button"
          className={`idea-sketch__studio-btn${linterOpen ? ' is-active' : ''}${telemetry.findings.some((f) => f.severity === 'critical') ? ' is-warn' : ''}`}
          data-testid="sketch-linter-btn"
          aria-pressed={linterOpen}
          onClick={onToggleLinter}
          title="Run Architecture Health Linter & SPOF Detector"
        >
          {telemetry.findings.length > 0 ? <AlertTriangle size={11} /> : <CheckCircle2 size={11} />}
          <span>{telemetry.totalNodes ? `Health ${telemetry.healthScore}%` : 'Health —'}</span>
          {telemetry.findings.length > 0 ? (
            <span className="idea-sketch__studio-pill-count" data-testid="sketch-linter-count">
              {telemetry.findings.length}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          className={`idea-sketch__studio-btn${trafficSimActive ? ' is-active is-sim' : ''}`}
          data-testid="sketch-traffic-sim-btn"
          aria-pressed={trafficSimActive}
          onClick={onToggleTrafficSim}
          title="Simulate live packet flow and I/O telemetry pulses across the architecture"
        >
          {trafficSimActive ? <Square size={10} /> : <Play size={10} />}
          <span>{trafficSimActive ? 'Live Flow' : 'Traffic'}</span>
        </button>

        {onToggleChaosMode ? (
          <button
            type="button"
            className={`idea-sketch__studio-btn${chaosModeActive ? ' is-active is-chaos' : ''}`}
            data-testid="sketch-chaos-mode-btn"
            aria-pressed={chaosModeActive}
            onClick={onToggleChaosMode}
            title="Chaos Monkey Fault Injection: click any node to simulate outage blast radius"
          >
            <Flame size={11} />
            <span>Chaos</span>
          </button>
        ) : null}
      </div>

      {/* Layout, Quick-Add, Grid & Export Micro-Tools */}
      <div className="idea-sketch__studio-group">
        {!readOnly ? (
          <>
            <button
              type="button"
              className="idea-sketch__studio-btn"
              data-testid="sketch-autolayout-btn"
              onClick={onAutoLayout}
              disabled={telemetry.totalNodes === 0}
              title="Auto-organize components into Edge -> Gateway -> Compute -> Storage tiers"
            >
              <Wand2 size={11} />
              <span>Tier Layout</span>
            </button>
            <button
              type="button"
              className="idea-sketch__studio-btn"
              data-testid="sketch-quick-insert-btn"
              onClick={onOpenQuickInsert}
              title="Quick-insert component or template (/)"
            >
              <Plus size={11} />
              <span>Add (/)</span>
            </button>
          </>
        ) : null}

        <button
          type="button"
          className="idea-sketch__studio-btn"
          data-testid="sketch-grid-mode-btn"
          onClick={onCycleGridMode}
          title={`Canvas backdrop: ${gridMode} (click to cycle)`}
        >
          <Grid size={11} />
          <span>{gridMode}</span>
        </button>

        <button
          type="button"
          className="idea-sketch__studio-btn"
          data-testid="sketch-export-mermaid-btn"
          onClick={() => handleCopy('mermaid')}
          title="Copy architecture as Mermaid.js flowchart"
        >
          {copiedKind === 'mermaid' ? <Check size={11} /> : <FileCode2 size={11} />}
          <span>
            {copiedKind === 'mermaid'
              ? 'Copied!'
              : failedKind === 'mermaid'
                ? 'Copy failed'
                : 'Mermaid'}
          </span>
        </button>

        <button
          type="button"
          className="idea-sketch__studio-btn"
          data-testid="sketch-export-rfc-btn"
          onClick={() => handleCopy('markdown')}
          title="Copy complete Staff+ System Design RFC Markdown"
        >
          {copiedKind === 'markdown' ? <Check size={11} /> : <Copy size={11} />}
          <span>
            {copiedKind === 'markdown'
              ? 'Copied!'
              : failedKind === 'markdown'
                ? 'Copy failed'
                : 'RFC Doc'}
          </span>
        </button>
      </div>

      {/* Live Capacity & Cost Telemetry Pill */}
      {telemetry.totalNodes > 0 ? (
        <div
          className="idea-sketch__studio-telemetry"
          data-testid="sketch-live-telemetry"
          title="Real-time estimated throughput, critical-path latency, SLA tier, and cloud run-rate"
        >
          <span>⚡ {telemetry.estimatedPeakQps}</span>
          <span>•</span>
          <span>p99 ~{telemetry.estimatedP99Ms}ms</span>
          <span>•</span>
          <span>{telemetry.availabilityTier}</span>
          <span>•</span>
          <span>${telemetry.estimatedMonthlyCostUsd.toLocaleString()}/mo</span>
        </div>
      ) : null}
    </div>
  );
};

/**
 * A panel beside the canvas (not modal): focus moves into it when it opens,
 * Esc closes it, and focus goes back to what opened it.
 */
function useNonModalPanel(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    node?.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      if (!active || active === document.body || node?.contains(active))
        opener?.focus({ preventScroll: true });
    };
  }, []);
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };
  return { ref, onKeyDown };
}

/* =========================================================================
   5. Staff+ Deep Thoughts Architecture Dossier Drawer
   ========================================================================= */

export interface SystemDeepThoughtsDrawerProps {
  elements: readonly SystemDesignElement[];
  /** Canvas strokes: the exports read drawn connections from them. */
  strokes?: readonly string[] | undefined;
  activeTemplateId?: string | null | undefined;
  activeTemplateVersion?: SystemDesignTemplateVersionId | undefined;
  savedVersions?: readonly SystemCanvasVersionSnapshot[] | undefined;
  readOnly?: boolean | undefined;
  onSelectTemplateVersion?: ((versionId: SystemDesignTemplateVersionId) => void) | undefined;
  /** elementIds: the linted nodes when the failure mode came from a lint finding. */
  onInjectFault?: ((componentLabel: string, elementIds?: readonly string[]) => void) | undefined;
  /** Pins a computed Back-of-the-Envelope capacity card onto the whiteboard canvas (#17). */
  onPinCapacityCard?: ((card: PinnedCapacityCardSpec) => void) | undefined;
  onClose: () => void;
}

export const SystemDeepThoughtsDrawer: React.FC<SystemDeepThoughtsDrawerProps> = ({
  elements,
  strokes,
  activeTemplateId,
  activeTemplateVersion = 'v3',
  savedVersions = [],
  readOnly = false,
  onSelectTemplateVersion,
  onInjectFault,
  onPinCapacityCard,
  onClose,
}) => {
  const [tab, setTab] = useState<'math' | 'estimator' | 'cap' | 'failures' | 'probes' | 'versions'>(
    'math',
  );
  const [revealedProbes, setRevealedProbes] = useState<ReadonlySet<number>>(() => new Set([0]));
  const [copiedOut, showCopiedOut] = useTransientValue<ExportCopyResult | null>(null);
  const panel = useNonModalPanel(onClose);
  // Interviewer probes carry model answers and a template's dossier is its
  // answer key: in a room only the host gets them, a guest reads their canvas.
  const collab = useCanvasCollabOptional();
  const interviewer = !collab?.isCollaborating || collab.isHost;

  const activeTemplate = useMemo(
    () => (interviewer && activeTemplateId ? getSystemDesignTemplate(activeTemplateId) : undefined),
    [interviewer, activeTemplateId],
  );
  // Once the diagram grows away from the template, the dossier describes the canvas.
  const dossierTemplate =
    activeTemplate && canvasMatchesTemplate(elements, activeTemplate, activeTemplateVersion)
      ? activeTemplate
      : undefined;
  const deep = useMemo(
    () => synthesizeDeepThoughtsForCanvas(elements, dossierTemplate, activeTemplateVersion),
    [elements, dossierTemplate, activeTemplateVersion],
  );
  const telemetry = useMemo(() => analyzeSystemArchitecture(elements), [elements]);

  const toggleProbe = (idx: number) => {
    setRevealedProbes((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleCopyExport = (kind: 'mermaid' | 'markdown') => {
    const content =
      kind === 'mermaid'
        ? exportSystemArchitectureMermaid(elements, dossierTemplate?.name, strokes)
        : exportSystemArchitectureMarkdown(
            elements,
            activeTemplate,
            activeTemplateVersion,
            strokes,
          );
    void copyText(content).then((ok) => {
      showCopiedOut({ kind, ok }, 1600);
    });
  };
  const copyLabel = (kind: 'mermaid' | 'markdown', done: string, idle: string) =>
    copiedOut?.kind !== kind ? idle : copiedOut.ok ? done : 'Copy failed';

  return (
    <div
      ref={panel.ref}
      tabIndex={-1}
      onKeyDown={panel.onKeyDown}
      className="idea-sketch__deep-drawer nodrag"
      data-testid="sketch-deep-thoughts-drawer"
      role="dialog"
      aria-label="Staff+ Deep Thoughts Architecture Dossier"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="idea-sketch__deep-header">
        <div className="idea-sketch__deep-title-row">
          <Sparkles size={13} className="idea-sketch__deep-icon" />
          <div>
            <div className="idea-sketch__deep-title">
              {dossierTemplate
                ? `${dossierTemplate.name} — Deep Thoughts`
                : 'Architecture Deep Thoughts'}
            </div>
            <div className="idea-sketch__deep-subtitle">
              {dossierTemplate
                ? dossierTemplate.keyMetrics
                : `${telemetry.totalNodes} nodes • ${telemetry.estimatedPeakQps} • ${telemetry.availabilityTier} SLA`}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="idea-sketch__node-note-close"
          data-testid="sketch-deep-thoughts-close"
          onClick={onClose}
          aria-label="Close Deep Thoughts"
        >
          <X size={13} />
        </button>
      </div>

      {/* Dossier Navigation Tabs */}
      <div className="idea-sketch__deep-tabs" role="tablist">
        {(
          [
            { id: 'math', label: 'Capacity Math' },
            { id: 'estimator', label: 'Estimator' },
            { id: 'cap', label: `CAP (${deep.capTheorem.classification})` },
            { id: 'failures', label: `Failures (${deep.failureModes.length})` },
            { id: 'probes', label: `Staff+ Probes (${deep.interviewerProbes.length})` },
            { id: 'versions', label: 'Versions & RFC' },
          ] as const
        )
          .filter((item) => interviewer || item.id !== 'probes')
          .map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              data-testid={`sketch-deep-tab-${item.id}`}
              className={`idea-sketch__deep-tab${tab === item.id ? ' is-active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
      </div>

      {/* Tab Content */}
      <div className="idea-sketch__deep-body">
        {tab === 'math' ? (
          <div className="idea-sketch__deep-section" data-testid="sketch-deep-panel-math">
            <div className="idea-sketch__deep-kpis">
              <div className="idea-sketch__deep-kpi">
                <span className="idea-sketch__deep-kpi-label">Peak Throughput</span>
                <span className="idea-sketch__deep-kpi-val">{telemetry.estimatedPeakQps}</span>
              </div>
              <div className="idea-sketch__deep-kpi">
                <span className="idea-sketch__deep-kpi-label">Critical P99</span>
                <span className="idea-sketch__deep-kpi-val">~{telemetry.estimatedP99Ms}ms</span>
              </div>
              <div className="idea-sketch__deep-kpi">
                <span className="idea-sketch__deep-kpi-label">Availability</span>
                <span className="idea-sketch__deep-kpi-val">{telemetry.availabilityTier}</span>
              </div>
              <div className="idea-sketch__deep-kpi">
                <span className="idea-sketch__deep-kpi-label">Cloud Est.</span>
                <span className="idea-sketch__deep-kpi-val">
                  ${telemetry.estimatedMonthlyCostUsd.toLocaleString()}/mo
                </span>
              </div>
            </div>
            {deep.capacityMath.map((row, idx) => (
              <div key={idx} className="idea-sketch__deep-card">
                <div className="idea-sketch__deep-card-head">{row.metric}</div>
                <div className="idea-sketch__deep-formula">{row.formula}</div>
                <div className="idea-sketch__deep-result">→ {row.result}</div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'estimator' ? (
          <CapacityEstimatorPanel readOnly={readOnly} onPinCapacityCard={onPinCapacityCard} />
        ) : null}

        {tab === 'cap' ? (
          <div className="idea-sketch__deep-section" data-testid="sketch-deep-panel-cap">
            <div className="idea-sketch__deep-card idea-sketch__deep-card--accent">
              <div className="idea-sketch__deep-card-head">
                Consistency & Partition Model: {deep.capTheorem.classification}
              </div>
              <p className="idea-sketch__deep-p">{deep.capTheorem.explanation}</p>
            </div>
            <div className="idea-sketch__deep-subhead">Staff+ Principal Engineering Insights</div>
            <ul className="idea-sketch__deep-list">
              {deep.staffInsights.map((insight, idx) => (
                <li key={idx}>{insight}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {tab === 'failures' ? (
          <div className="idea-sketch__deep-section" data-testid="sketch-deep-panel-failures">
            {deep.failureModes.map((fm, idx) => (
              <div key={idx} className="idea-sketch__deep-card">
                <div className="idea-sketch__deep-card-head">
                  <span>⚠️ {fm.component}</span>
                  {!readOnly && onInjectFault ? (
                    <button
                      type="button"
                      className="idea-sketch__studio-ver-btn"
                      data-testid={`sketch-inject-fault-${idx}`}
                      onClick={() =>
                        onInjectFault(
                          fm.component,
                          telemetry.findings.find((f) => f.title === fm.component)?.elementIds,
                        )
                      }
                      title="Simulate this failure mode on the canvas"
                    >
                      Simulate Fault
                    </button>
                  ) : null}
                </div>
                <div className="idea-sketch__deep-failure-line">
                  <strong>Failure Mode:</strong> {fm.failure}
                </div>
                <div className="idea-sketch__deep-mitigation-line">
                  <strong>Mitigation:</strong> {fm.mitigation}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'probes' && interviewer ? (
          <div className="idea-sketch__deep-section" data-testid="sketch-deep-panel-probes">
            {deep.interviewerProbes.map((probe, idx) => {
              const isOpen = revealedProbes.has(idx);
              return (
                <div key={idx} className="idea-sketch__deep-card">
                  <button
                    type="button"
                    className="idea-sketch__deep-probe-q"
                    data-testid={`sketch-deep-probe-toggle-${idx}`}
                    onClick={() => toggleProbe(idx)}
                  >
                    <span>
                      Q{idx + 1}: {probe.question}
                    </span>
                    <span>{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen ? (
                    <div
                      className="idea-sketch__deep-probe-a"
                      data-testid={`sketch-deep-probe-answer-${idx}`}
                    >
                      <strong>Staff+ Answer:</strong> {probe.idealAnswer}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {tab === 'versions' ? (
          <div className="idea-sketch__deep-section" data-testid="sketch-deep-panel-versions">
            {activeTemplate?.versions ? (
              <>
                <div className="idea-sketch__deep-subhead">
                  Template Evolution Roadmap ({activeTemplate.name})
                </div>
                {activeTemplate.versions.map((ver) => {
                  const isCurrent = activeTemplateVersion === ver.id;
                  return (
                    <div
                      key={ver.id}
                      className={`idea-sketch__deep-card${isCurrent ? ' idea-sketch__deep-card--accent' : ''}`}
                    >
                      <div className="idea-sketch__deep-card-head">
                        <span>
                          <strong>{ver.label}</strong> — {ver.scaleTarget}
                        </span>
                        {!readOnly && onSelectTemplateVersion ? (
                          <button
                            type="button"
                            className={`idea-sketch__studio-ver-btn${isCurrent ? ' is-active' : ''}`}
                            data-testid={`sketch-deep-load-version-${ver.id}`}
                            onClick={() => onSelectTemplateVersion(ver.id)}
                          >
                            {isCurrent ? 'Loaded' : `Load ${ver.id.toUpperCase()}`}
                          </button>
                        ) : null}
                      </div>
                      <p className="idea-sketch__deep-p">{ver.summary}</p>
                      <ul className="idea-sketch__deep-list">
                        {ver.whatChanged.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </>
            ) : null}

            <div className="idea-sketch__deep-subhead">Export Architecture Spec</div>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="idea-sketch__studio-btn"
                data-testid="sketch-deep-copy-mermaid"
                onClick={() => handleCopyExport('mermaid')}
              >
                <FileCode2 size={12} />
                <span>{copyLabel('mermaid', 'Copied Mermaid!', 'Copy Mermaid Flowchart')}</span>
              </button>
              <button
                type="button"
                className="idea-sketch__studio-btn"
                data-testid="sketch-deep-copy-markdown"
                onClick={() => handleCopyExport('markdown')}
              >
                <Copy size={12} />
                <span>
                  {copyLabel('markdown', 'Copied RFC Markdown!', 'Copy Full RFC Markdown')}
                </span>
              </button>
            </div>
            <pre className="idea-sketch__deep-code" data-testid="sketch-deep-mermaid-preview">
              {exportSystemArchitectureMermaid(elements, dossierTemplate?.name, strokes)}
            </pre>
            {savedVersions.length > 0 ? (
              <div className="idea-sketch__deep-subhead">
                Saved Canvas Snapshots ({savedVersions.length})
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
};

/* =========================================================================
   6. Live Architecture Linter & Auto-Fix Popover
   ========================================================================= */

export interface SystemArchitectureLinterPopoverProps {
  elements: readonly SystemDesignElement[];
  readOnly?: boolean | undefined;
  onApplyFix: (finding: SystemArchitectureLintFinding) => void;
  onApplyAllFixes: (findings: readonly SystemArchitectureLintFinding[]) => void;
  onSelectElement?: ((id: string) => void) | undefined;
  onClose: () => void;
}

export const SystemArchitectureLinterPopover: React.FC<SystemArchitectureLinterPopoverProps> = ({
  elements,
  readOnly = false,
  onApplyFix,
  onApplyAllFixes,
  onSelectElement,
  onClose,
}) => {
  const telemetry = useMemo(() => analyzeSystemArchitecture(elements), [elements]);
  const panel = useNonModalPanel(onClose);
  const empty = telemetry.totalNodes === 0;

  return (
    <div
      ref={panel.ref}
      tabIndex={-1}
      onKeyDown={panel.onKeyDown}
      className="idea-sketch__linter-popover nodrag"
      data-testid="sketch-linter-popover"
      role="dialog"
      aria-label="Architecture Health Linter and SPOF Detector"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="idea-sketch__deep-header">
        <div className="idea-sketch__deep-title-row">
          <ShieldAlert size={13} className="idea-sketch__deep-icon" />
          <div>
            <div className="idea-sketch__deep-title">
              {empty
                ? 'Architecture Linter'
                : `Architecture Linter • Score ${telemetry.healthScore}/100`}
            </div>
            <div className="idea-sketch__deep-subtitle">
              {empty
                ? 'Nothing to analyse yet'
                : telemetry.findings.length === 0
                  ? 'Zero SPOFs or critical bottlenecks detected'
                  : `${telemetry.findings.length} architectural issue${telemetry.findings.length === 1 ? '' : 's'} flagged`}
            </div>
          </div>
        </div>
        {!readOnly && telemetry.findings.length > 1 ? (
          <button
            type="button"
            className="idea-sketch__studio-ver-btn is-active"
            data-testid="sketch-linter-fix-all"
            onClick={() => onApplyAllFixes(telemetry.findings)}
          >
            Fix All ({telemetry.findings.length})
          </button>
        ) : null}
        <button
          type="button"
          className="idea-sketch__node-note-close"
          data-testid="sketch-linter-close"
          onClick={onClose}
          aria-label="Close Architecture Linter"
        >
          <X size={13} />
        </button>
      </div>

      <div className="idea-sketch__deep-body">
        {empty ? (
          <div className="idea-sketch__deep-card" data-testid="sketch-linter-empty">
            <p className="idea-sketch__deep-p">
              Add components to the canvas to check it for single points of failure and bottlenecks.
            </p>
          </div>
        ) : telemetry.findings.length === 0 ? (
          <div className="idea-sketch__deep-card idea-sketch__deep-card--accent">
            <div className="idea-sketch__deep-card-head">✅ Production-Ready Topology</div>
            <p className="idea-sketch__deep-p">
              All stateful and compute tiers have multi-replica redundancy, protected gateway
              ingress, and read caching.
            </p>
          </div>
        ) : (
          telemetry.findings.map((finding) => (
            <div key={finding.id} className="idea-sketch__deep-card" data-testid={finding.id}>
              <div className="idea-sketch__deep-card-head">
                <span
                  className={`idea-sketch__lint-sev idea-sketch__lint-sev--${finding.severity}`}
                >
                  {finding.severity.toUpperCase()}
                </span>
                <span style={{ flex: 1, fontWeight: 700 }}>{finding.title}</span>
                {!readOnly ? (
                  <button
                    type="button"
                    className="idea-sketch__studio-ver-btn is-active"
                    data-testid={`sketch-linter-autofix-${finding.id}`}
                    onClick={() => onApplyFix(finding)}
                  >
                    {finding.fixLabel}
                  </button>
                ) : null}
              </div>
              <p className="idea-sketch__deep-p">{finding.description}</p>
              <div className="idea-sketch__deep-mitigation-line">
                <strong>Fix:</strong> {finding.recommendation}
              </div>
              {finding.elementIds.length > 0 && onSelectElement ? (
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '4px' }}>
                  {finding.elementIds.slice(0, 4).map((elId) => {
                    const target = elements.find((e) => e.id === elId);
                    if (!target) return null;
                    return (
                      <button
                        key={elId}
                        type="button"
                        className="idea-sketch__studio-btn"
                        onClick={() => onSelectElement(elId)}
                      >
                        Focus {target.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   7. Quick-Insert Command Palette (/)
   ========================================================================= */

export interface SystemQuickInsertPaletteProps {
  onAddPrimitive: (type: SystemPrimitiveType) => void;
  onApplyTemplate?:
    ((templateId: string, versionId?: SystemDesignTemplateVersionId) => void) | undefined;
  onClose: () => void;
}

export const SystemQuickInsertPalette: React.FC<SystemQuickInsertPaletteProps> = ({
  onAddPrimitive,
  onApplyTemplate,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const matchedPrimitives = useMemo(() => {
    return SYSTEM_PRIMITIVE_TYPES.filter((t) => {
      if (!q) return true;
      const cfg = DEFAULT_PRIMITIVE_CONFIGS[t];
      return (
        cfg.label.toLowerCase().includes(q) ||
        cfg.category.toLowerCase().includes(q) ||
        t.toLowerCase().includes(q)
      );
    }).slice(0, 12);
  }, [q]);

  const matchedTemplates = useMemo(() => {
    if (!onApplyTemplate) return [];
    return SYSTEM_DESIGN_TEMPLATES.filter((tpl) => {
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.subtitle.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q)
      );
    }).slice(0, 6);
  }, [q, onApplyTemplate]);

  return (
    <div
      className="idea-sketch__quick-palette nodrag"
      data-testid="sketch-quick-insert-palette"
      role="dialog"
      aria-label="Quick Insert System Component or Template"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="idea-sketch__quick-palette-head">
        <input
          type="search"
          autoFocus
          className="idea-sketch__system-search"
          data-testid="sketch-quick-insert-input"
          placeholder="Type component or template (e.g. Kafka, Redis, Stripe, LLM)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (isImeComposing(e)) return;
            if (e.key === 'Escape') {
              e.preventDefault();
              onClose();
            } else if (e.key === 'Enter' && matchedPrimitives.length > 0) {
              e.preventDefault();
              onAddPrimitive(matchedPrimitives[0]!);
              onClose();
            }
          }}
        />
        <button
          type="button"
          className="idea-sketch__node-note-close"
          onClick={onClose}
          aria-label="Close quick insert"
        >
          <X size={13} />
        </button>
      </div>

      <div className="idea-sketch__quick-palette-body">
        <div className="idea-sketch__deep-subhead">Components ({matchedPrimitives.length})</div>
        <div className="idea-sketch__quick-grid">
          {matchedPrimitives.map((type) => {
            const cfg = DEFAULT_PRIMITIVE_CONFIGS[type];
            return (
              <button
                key={type}
                type="button"
                className="idea-sketch__quick-item"
                data-testid={`sketch-quick-add-${type}`}
                onClick={() => {
                  onAddPrimitive(type);
                  onClose();
                }}
              >
                <span
                  className="idea-sketch__template-dot"
                  style={{ backgroundColor: cfg.accentColor }}
                />
                <span>{cfg.label}</span>
              </button>
            );
          })}
        </div>

        {matchedTemplates.length > 0 && onApplyTemplate ? (
          <>
            <div className="idea-sketch__deep-subhead">
              Architecture Templates ({matchedTemplates.length})
            </div>
            <div className="idea-sketch__quick-grid">
              {matchedTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className="idea-sketch__quick-item"
                  data-testid={`sketch-quick-tpl-${tpl.id}`}
                  onClick={() => {
                    onApplyTemplate(tpl.id, 'v3');
                    onClose();
                  }}
                >
                  <span
                    className="idea-sketch__template-dot"
                    style={{ backgroundColor: tpl.accentColor }}
                  />
                  <span>{tpl.name}</span>
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
