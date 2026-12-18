import type { SystemDesignElement } from '@/lib/session/systemDesignElement';
import { decodeStroke } from './ideaSketchStrokes';
import type {
  SystemDesignDeepThoughts,
  SystemDesignTemplateSpec,
  SystemDesignTemplateVersionId,
} from './ideaSystemTemplates';
import { analyzeSystemArchitecture, tierColumnForType } from './systemDesignArchitectureEngine';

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
export function canvasMatchesTemplate(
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
