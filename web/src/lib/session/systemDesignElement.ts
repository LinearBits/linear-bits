/**
 * The system-design primitives a whiteboard scene can carry. The shape lives
 * below the board because sub-document payloads (`WhiteboardPayload`) persist it.
 */
export const CORE_SYSTEM_PRIMITIVE_TYPES = [
  'client',
  'load-balancer',
  'server',
  'queue',
  'database',
  'cache',
] as const;

export const SYSTEM_PRIMITIVE_TYPES = [
  // Core 6 (preserved in original order for backward compatibility)
  'client',
  'load-balancer',
  'server',
  'queue',
  'database',
  'cache',
  // Clients & Edge
  'mobile-app',
  'cdn',
  'dns',
  'waf',
  // Networking & Gateways
  'api-gateway',
  'reverse-proxy',
  'service-mesh',
  // Compute & Runtime
  'microservice',
  'worker',
  'serverless',
  'container',
  // Storage & Databases
  'nosql-db',
  'blob-storage',
  'graph-db',
  'timeseries-db',
  'data-warehouse',
  // Caching & Search
  'search-engine',
  'vector-db',
  // Messaging & Streaming
  'event-stream',
  'pubsub',
  'notification',
  // Platform, AI & Zones
  'auth-service',
  'rate-limiter',
  'observability',
  'ml-service',
  'zone-box',
  // Resilience, Data & FinOps
  'cdc-stream',
  'stream-processor',
  'consensus-lock',
  'kms-vault',
  'circuit-breaker',
  'iot-gateway',
  'payment-ledger',
  'ai-agent',
] as const;

export type SystemPrimitiveType = (typeof SYSTEM_PRIMITIVE_TYPES)[number];

export const SYSTEM_NODE_NOTE_TAG_IDS = [
  'info',
  'sla',
  'bottleneck',
  'security',
  'todo',
  'resolved',
] as const;

export type SystemNodeNoteTag = (typeof SYSTEM_NODE_NOTE_TAG_IDS)[number];

export const SYSTEM_NODE_STATUS_IDS = ['healthy', 'degraded', 'down', 'spof'] as const;

export type SystemNodeStatus = (typeof SYSTEM_NODE_STATUS_IDS)[number];

export const SYSTEM_NODE_TIER_IDS = ['edge', 'stateless', 'stateful', 'async', 'ai'] as const;

export type SystemNodeTier = (typeof SYSTEM_NODE_TIER_IDS)[number];

export interface SystemNodeComment {
  id: string;
  authorId?: string | undefined;
  authorName: string;
  /** Alias for `authorName` for convenience. */
  author?: string | undefined;
  authorColor?: string | undefined;
  text: string;
  tag?: SystemNodeNoteTag | undefined;
  createdAt: number;
  resolved?: boolean | undefined;
}

export interface SystemDesignElement {
  id: string;
  type: SystemPrimitiveType;
  x: number; // 0 to 1000 virtual units
  y: number; // 0 to viewHeight virtual units
  width: number;
  height: number;
  label: string;
  /** Optional tech stack / role subtitle rendered beneath the primary label. */
  subLabel?: string | undefined;
  /** Optional throughput telemetry badge (e.g. "120K/s", "50K msg/s"). */
  qps?: string | undefined;
  /** Optional latency SLA telemetry badge (e.g. "p99 4ms", "<1ms"). */
  latency?: string | undefined;
  /** Optional cluster replica count (1..99) rendering stacked 3D silhouette + ×N badge. */
  replicas?: number | undefined;
  /** Optional wire protocol badge (e.g. "gRPC", "HTTPS", "Kafka", "WS", "SQL"). */
  protocol?: string | undefined;
  /** Optional live operational health / chaos simulation status. */
  status?: SystemNodeStatus | undefined;
  /** Optional architectural tier classification. */
  tier?: SystemNodeTier | undefined;
  /** Optional lock flag preventing accidental canvas move/resize/delete. */
  locked?: boolean | undefined;
  /** Optional persistent architectural note / spec attached to this node. */
  note?: string | undefined;
  /** Optional semantic priority/status tag for the node's note. */
  noteTag?: SystemNodeNoteTag | undefined;
  /** Optional threaded comments on this node (works in solo and multi-user sync). */
  comments?: SystemNodeComment[] | undefined;
}

export interface SystemCanvasVersionSnapshot {
  id: string;
  label: string;
  scaleTarget?: string | undefined;
  summary?: string | undefined;
  createdAt: number;
  elements: SystemDesignElement[];
  strokes: string[];
}
