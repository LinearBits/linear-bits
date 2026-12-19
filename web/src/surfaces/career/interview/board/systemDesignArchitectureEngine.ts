import type { SystemDesignElement, SystemPrimitiveType } from '@/lib/session/systemDesignElement';
import { createSystemElement } from './ideaSystemPrimitives';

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

interface SystemArchitectureTelemetry {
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
  | 'left'
  | 'center'
  | 'right'
  | 'top'
  | 'middle'
  | 'bottom'
  | 'distribute-h'
  | 'distribute-v';

export function tierColumnForType(type: SystemPrimitiveType): 0 | 1 | 2 | 3 {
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
