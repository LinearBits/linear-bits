import { resizeTextScale } from '@/lib/canvas/resizeTextScale';
import { SKETCH_WIDTH, sketchViewHeight, type SketchBox } from '@/lib/canvas/ideaSketchBasics';
import { IDEA_META_VALUE_LIMIT } from './ideaBoardDocument';
import {
  CORE_SYSTEM_PRIMITIVE_TYPES,
  SYSTEM_NODE_NOTE_TAG_IDS,
  SYSTEM_NODE_STATUS_IDS,
  SYSTEM_NODE_TIER_IDS,
  SYSTEM_PRIMITIVE_TYPES,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
  type SystemNodeComment,
  type SystemNodeNoteTag,
  type SystemNodeStatus,
  type SystemNodeTier,
  type SystemPrimitiveType,
} from '@/lib/session/systemDesignElement';

export const SYSTEM_ELEMENT_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export const DEFAULT_SKETCH_SIZE = { width: 720, height: 520 } as const;
export const MIN_SKETCH_SIZE = { width: 440, height: 320 } as const;
export const SYSTEM_PANEL_WIDTH = 116;

export {
  CORE_SYSTEM_PRIMITIVE_TYPES,
  SYSTEM_PRIMITIVE_TYPES,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
  type SystemPrimitiveType,
};

interface SystemNodeNoteTagConfig {
  id: SystemNodeNoteTag;
  label: string;
  shortLabel: string;
  color: string;
  bg: string;
  border: string;
  bgColor: string;
}

export const SYSTEM_NODE_NOTE_TAGS: readonly SystemNodeNoteTagConfig[] = [
  {
    id: 'info',
    label: 'Spec / Info',
    shortLabel: 'SPEC',
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.16)',
    border: 'rgba(59, 130, 246, 0.45)',
    bgColor: 'rgba(59, 130, 246, 0.16)',
  },
  {
    id: 'sla',
    label: 'SLA / Latency',
    shortLabel: 'SLA',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.16)',
    border: 'rgba(16, 185, 129, 0.45)',
    bgColor: 'rgba(16, 185, 129, 0.16)',
  },
  {
    id: 'bottleneck',
    label: 'Bottleneck / Risk',
    shortLabel: 'RISK',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.18)',
    border: 'rgba(245, 158, 11, 0.48)',
    bgColor: 'rgba(245, 158, 11, 0.18)',
  },
  {
    id: 'security',
    label: 'Security / Auth',
    shortLabel: 'SEC',
    color: '#e11d48',
    bg: 'rgba(225, 29, 72, 0.16)',
    border: 'rgba(225, 29, 72, 0.45)',
    bgColor: 'rgba(225, 29, 72, 0.16)',
  },
  {
    id: 'todo',
    label: 'Todo / Question',
    shortLabel: 'TODO',
    color: '#8b5cf6',
    bg: 'rgba(139, 92, 246, 0.16)',
    border: 'rgba(139, 92, 246, 0.45)',
    bgColor: 'rgba(139, 92, 246, 0.16)',
  },
  {
    id: 'resolved',
    label: 'Resolved',
    shortLabel: 'DONE',
    color: '#64748b',
    bg: 'rgba(100, 116, 139, 0.16)',
    border: 'rgba(100, 116, 139, 0.45)',
    bgColor: 'rgba(100, 116, 139, 0.16)',
  },
] as const;

export const SYSTEM_NODE_NOTE_TAG_MAP: Record<SystemNodeNoteTag, SystemNodeNoteTagConfig> = {
  info: SYSTEM_NODE_NOTE_TAGS[0]!,
  sla: SYSTEM_NODE_NOTE_TAGS[1]!,
  bottleneck: SYSTEM_NODE_NOTE_TAGS[2]!,
  security: SYSTEM_NODE_NOTE_TAGS[3]!,
  todo: SYSTEM_NODE_NOTE_TAGS[4]!,
  resolved: SYSTEM_NODE_NOTE_TAGS[5]!,
};

export function isSystemNodeNoteTag(val: unknown): val is SystemNodeNoteTag {
  return typeof val === 'string' && (SYSTEM_NODE_NOTE_TAG_IDS as readonly string[]).includes(val);
}

function isSystemNodeStatus(val: unknown): val is SystemNodeStatus {
  return typeof val === 'string' && (SYSTEM_NODE_STATUS_IDS as readonly string[]).includes(val);
}

function isSystemNodeTier(val: unknown): val is SystemNodeTier {
  return typeof val === 'string' && (SYSTEM_NODE_TIER_IDS as readonly string[]).includes(val);
}

export function sanitizeSystemNodeComment(raw: unknown): SystemNodeComment | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  if (typeof item.id !== 'string' || !item.id.trim()) return null;
  const id = item.id
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  if (!id) return null;
  const text = typeof item.text === 'string' ? item.text.trim().slice(0, 500) : '';
  if (!text) return null;
  const rawAuthor =
    typeof item.authorName === 'string' && item.authorName.trim()
      ? item.authorName
      : typeof item.author === 'string' && item.author.trim()
        ? item.author
        : 'Collaborator';
  const authorName = rawAuthor.trim().slice(0, 64);
  const parsedTime =
    typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
      ? Math.max(0, Math.round(item.createdAt))
      : typeof item.createdAt === 'string' && Number.isFinite(Date.parse(item.createdAt))
        ? Math.max(0, Math.round(Date.parse(item.createdAt)))
        : Date.now();
  const comment: SystemNodeComment = {
    id,
    authorName,
    author: authorName,
    text,
    createdAt: parsedTime,
  };
  if (typeof item.authorId === 'string' && item.authorId.trim()) {
    comment.authorId = item.authorId.trim().slice(0, 64);
  }
  if (typeof item.authorColor === 'string' && item.authorColor.trim()) {
    comment.authorColor = item.authorColor.trim().slice(0, 32);
  }
  if (isSystemNodeNoteTag(item.tag)) {
    comment.tag = item.tag;
  }
  if (typeof item.resolved === 'boolean' && item.resolved) {
    comment.resolved = true;
  }
  return comment;
}

export function openSystemNodeCommentCount(elem: SystemDesignElement): number {
  if (!elem.comments || elem.comments.length === 0) return 0;
  return elem.comments.filter((c) => !c.resolved).length;
}

export function hasSystemNodeAnnotations(elem: SystemDesignElement): boolean {
  return Boolean(
    (typeof elem.note === 'string' && elem.note.trim().length > 0) ||
    elem.noteTag !== undefined ||
    (elem.comments && elem.comments.length > 0),
  );
}

export type SystemPrimitiveGroupId =
  | 'clients-edge'
  | 'networking'
  | 'compute'
  | 'storage'
  | 'caching-search'
  | 'messaging'
  | 'platform-ai'
  | 'reliability-ops';

interface SystemPrimitiveGroup {
  id: SystemPrimitiveGroupId;
  label: string;
  types: readonly SystemPrimitiveType[];
}

export const SYSTEM_PRIMITIVE_GROUPS: readonly SystemPrimitiveGroup[] = [
  {
    id: 'clients-edge',
    label: 'Clients & Edge',
    types: ['client', 'mobile-app', 'cdn', 'dns', 'waf'],
  },
  {
    id: 'networking',
    label: 'Networking & Gateways',
    types: ['load-balancer', 'api-gateway', 'reverse-proxy', 'service-mesh'],
  },
  {
    id: 'compute',
    label: 'Compute & Runtime',
    types: ['server', 'microservice', 'worker', 'serverless', 'container'],
  },
  {
    id: 'storage',
    label: 'Storage & Databases',
    types: ['database', 'nosql-db', 'blob-storage', 'graph-db', 'timeseries-db', 'data-warehouse'],
  },
  {
    id: 'caching-search',
    label: 'Caching & Search',
    types: ['cache', 'search-engine', 'vector-db'],
  },
  {
    id: 'messaging',
    label: 'Messaging & Streaming',
    types: ['queue', 'event-stream', 'pubsub', 'notification'],
  },
  {
    id: 'platform-ai',
    label: 'Platform, AI & Zones',
    types: ['auth-service', 'rate-limiter', 'observability', 'ml-service', 'zone-box'],
  },
  {
    id: 'reliability-ops',
    label: 'Resilience, Data & FinOps',
    types: [
      'cdc-stream',
      'stream-processor',
      'consensus-lock',
      'kms-vault',
      'circuit-breaker',
      'iot-gateway',
      'payment-ledger',
      'ai-agent',
    ],
  },
] as const;

interface SystemPrimitiveConfig {
  type: SystemPrimitiveType;
  label: string;
  category: string;
  group: SystemPrimitiveGroupId;
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
  accentColor: string;
  description: string;
}

export const DEFAULT_PRIMITIVE_CONFIGS: Record<SystemPrimitiveType, SystemPrimitiveConfig> = {
  client: {
    type: 'client',
    label: 'Client / App',
    category: 'Web / Mobile',
    group: 'clients-edge',
    defaultWidth: 106,
    defaultHeight: 64,
    minWidth: 60,
    minHeight: 40,
    accentColor: '#0284c7',
    description: 'Web client, browser application, or desktop front-end',
  },
  'load-balancer': {
    type: 'load-balancer',
    label: 'Load Balancer',
    category: 'Reverse Proxy',
    group: 'networking',
    defaultWidth: 116,
    defaultHeight: 56,
    minWidth: 70,
    minHeight: 35,
    accentColor: '#6366f1',
    description: 'L4/L7 traffic distributor across server pools',
  },
  server: {
    type: 'server',
    label: 'API Server',
    category: 'Compute',
    group: 'compute',
    defaultWidth: 130,
    defaultHeight: 90,
    minWidth: 60,
    minHeight: 40,
    accentColor: '#10b981',
    description: 'Stateless application server or backend service',
  },
  queue: {
    type: 'queue',
    label: 'Message Queue',
    category: 'FIFO Buffer',
    group: 'messaging',
    defaultWidth: 122,
    defaultHeight: 52,
    minWidth: 65,
    minHeight: 35,
    accentColor: '#f59e0b',
    description: 'Asynchronous task queue (SQS, RabbitMQ)',
  },
  database: {
    type: 'database',
    label: 'Primary DB',
    category: 'Storage',
    group: 'storage',
    defaultWidth: 100,
    defaultHeight: 110,
    minWidth: 50,
    minHeight: 45,
    accentColor: '#3b82f6',
    description: 'Relational SQL database (PostgreSQL, MySQL)',
  },
  cache: {
    type: 'cache',
    label: 'Distributed Cache',
    category: 'In-Memory',
    group: 'caching-search',
    defaultWidth: 106,
    defaultHeight: 56,
    minWidth: 55,
    minHeight: 38,
    accentColor: '#f43f5e',
    description: 'In-memory key-value store (Redis, Memcached)',
  },
  'mobile-app': {
    type: 'mobile-app',
    label: 'Mobile App',
    category: 'iOS / Android',
    group: 'clients-edge',
    defaultWidth: 102,
    defaultHeight: 66,
    minWidth: 60,
    minHeight: 45,
    accentColor: '#0ea5e9',
    description: 'Native mobile client on iOS or Android',
  },
  cdn: {
    type: 'cdn',
    label: 'CDN Edge',
    category: 'Edge Cache',
    group: 'clients-edge',
    defaultWidth: 108,
    defaultHeight: 60,
    minWidth: 65,
    minHeight: 42,
    accentColor: '#06b6d4',
    description: 'Global content delivery network POP (Cloudflare, CloudFront)',
  },
  dns: {
    type: 'dns',
    label: 'DNS Resolver',
    category: 'Anycast Routing',
    group: 'clients-edge',
    defaultWidth: 106,
    defaultHeight: 56,
    minWidth: 60,
    minHeight: 38,
    accentColor: '#0284c7',
    description: 'Authoritative DNS & geo-routing (Route53)',
  },
  waf: {
    type: 'waf',
    label: 'WAF / Firewall',
    category: 'Edge Security',
    group: 'clients-edge',
    defaultWidth: 108,
    defaultHeight: 58,
    minWidth: 65,
    minHeight: 40,
    accentColor: '#e11d48',
    description: 'Web application firewall & DDoS mitigation shield',
  },
  'api-gateway': {
    type: 'api-gateway',
    label: 'API Gateway',
    category: 'Ingress Router',
    group: 'networking',
    defaultWidth: 118,
    defaultHeight: 60,
    minWidth: 70,
    minHeight: 40,
    accentColor: '#4f46e5',
    description: 'Unified ingress routing, TLS termination, and request auth',
  },
  'reverse-proxy': {
    type: 'reverse-proxy',
    label: 'Reverse Proxy',
    category: 'Nginx / Envoy',
    group: 'networking',
    defaultWidth: 112,
    defaultHeight: 56,
    minWidth: 65,
    minHeight: 38,
    accentColor: '#7c3aed',
    description: 'Ingress proxy for connection pooling, compression, and routing',
  },
  'service-mesh': {
    type: 'service-mesh',
    label: 'Service Mesh',
    category: 'mTLS Sidecar',
    group: 'networking',
    defaultWidth: 112,
    defaultHeight: 58,
    minWidth: 65,
    minHeight: 40,
    accentColor: '#8b5cf6',
    description: 'East-west service discovery, mTLS, and circuit breaking',
  },
  microservice: {
    type: 'microservice',
    label: 'Microservice',
    category: 'Domain Svc',
    group: 'compute',
    defaultWidth: 114,
    defaultHeight: 60,
    minWidth: 65,
    minHeight: 40,
    accentColor: '#059669',
    description: 'Independently deployable domain microservice',
  },
  worker: {
    type: 'worker',
    label: 'Worker / Cron',
    category: 'Async Consumer',
    group: 'compute',
    defaultWidth: 114,
    defaultHeight: 58,
    minWidth: 65,
    minHeight: 40,
    accentColor: '#d97706',
    description: 'Background queue worker, DAG executor, or scheduled cron job',
  },
  serverless: {
    type: 'serverless',
    label: 'Serverless Fn',
    category: 'Lambda / Edge',
    group: 'compute',
    defaultWidth: 110,
    defaultHeight: 56,
    minWidth: 65,
    minHeight: 38,
    accentColor: '#eab308',
    description: 'Event-driven ephemeral function (AWS Lambda, Cloud Run)',
  },
  container: {
    type: 'container',
    label: 'Container / Pod',
    category: 'Kubernetes',
    group: 'compute',
    defaultWidth: 112,
    defaultHeight: 60,
    minWidth: 65,
    minHeight: 40,
    accentColor: '#2563eb',
    description: 'Containerized workload pod orchestrated on Kubernetes',
  },
  'nosql-db': {
    type: 'nosql-db',
    label: 'NoSQL / KV Store',
    category: 'Wide-Col / Doc',
    group: 'storage',
    defaultWidth: 110,
    defaultHeight: 68,
    minWidth: 65,
    minHeight: 45,
    accentColor: '#0d9488',
    description: 'Horizontally partitioned NoSQL database (DynamoDB, Cassandra, MongoDB)',
  },
  'blob-storage': {
    type: 'blob-storage',
    label: 'Object Store',
    category: 'S3 / Media Blob',
    group: 'storage',
    defaultWidth: 112,
    defaultHeight: 66,
    minWidth: 65,
    minHeight: 45,
    accentColor: '#ea580c',
    description: 'Durable blob storage for photos, videos, and backups (S3, GCS)',
  },
  'graph-db': {
    type: 'graph-db',
    label: 'Graph DB',
    category: 'Relations / Nodes',
    group: 'storage',
    defaultWidth: 110,
    defaultHeight: 64,
    minWidth: 65,
    minHeight: 45,
    accentColor: '#9333ea',
    description: 'Graph store for social followers, knowledge graphs, and fraud rings',
  },
  'timeseries-db': {
    type: 'timeseries-db',
    label: 'Time-Series DB',
    category: 'Telemetry / IoT',
    group: 'storage',
    defaultWidth: 114,
    defaultHeight: 66,
    minWidth: 65,
    minHeight: 45,
    accentColor: '#0891b2',
    description: 'High-ingest append store for metrics, GPS pings, and financial ticks',
  },
  'data-warehouse': {
    type: 'data-warehouse',
    label: 'Data Warehouse',
    category: 'OLAP / Lakehouse',
    group: 'storage',
    defaultWidth: 118,
    defaultHeight: 68,
    minWidth: 70,
    minHeight: 45,
    accentColor: '#1d4ed8',
    description: 'Columnar analytics warehouse (BigQuery, Snowflake, ClickHouse)',
  },
  'search-engine': {
    type: 'search-engine',
    label: 'Search Index',
    category: 'Full-Text / BM25',
    group: 'caching-search',
    defaultWidth: 116,
    defaultHeight: 60,
    minWidth: 65,
    minHeight: 40,
    accentColor: '#ca8a04',
    description: 'Inverted index for full-text, faceted, and geo search (Elasticsearch)',
  },
  'vector-db': {
    type: 'vector-db',
    label: 'Vector DB',
    category: 'HNSW / Embeddings',
    group: 'caching-search',
    defaultWidth: 114,
    defaultHeight: 62,
    minWidth: 65,
    minHeight: 42,
    accentColor: '#c026d3',
    description: 'Approximate nearest-neighbor vector index for AI RAG & similarity',
  },
  'event-stream': {
    type: 'event-stream',
    label: 'Event Stream',
    category: 'Kafka / Log',
    group: 'messaging',
    defaultWidth: 124,
    defaultHeight: 54,
    minWidth: 70,
    minHeight: 38,
    accentColor: '#d97706',
    description: 'Partitioned append-only event log (Apache Kafka, Kinesis)',
  },
  pubsub: {
    type: 'pubsub',
    label: 'Pub/Sub Topic',
    category: 'Fan-Out Bus',
    group: 'messaging',
    defaultWidth: 116,
    defaultHeight: 56,
    minWidth: 65,
    minHeight: 38,
    accentColor: '#f97316',
    description: 'One-to-many event broadcast router (SNS, Google Pub/Sub)',
  },
  notification: {
    type: 'notification',
    label: 'Push / Notify',
    category: 'APNs / FCM / Email',
    group: 'messaging',
    defaultWidth: 114,
    defaultHeight: 56,
    minWidth: 65,
    minHeight: 38,
    accentColor: '#ec4899',
    description: 'Multi-channel notification delivery (APNs, FCM, SMS, Webhook)',
  },
  'auth-service': {
    type: 'auth-service',
    label: 'Auth / IAM',
    category: 'OAuth / OIDC / JWT',
    group: 'platform-ai',
    defaultWidth: 112,
    defaultHeight: 58,
    minWidth: 65,
    minHeight: 40,
    accentColor: '#dc2626',
    description: 'Identity provider, token issuer, and RBAC policy engine',
  },
  'rate-limiter': {
    type: 'rate-limiter',
    label: 'Rate Limiter',
    category: 'Token Bucket',
    group: 'platform-ai',
    defaultWidth: 114,
    defaultHeight: 58,
    minWidth: 65,
    minHeight: 40,
    accentColor: '#f43f5e',
    description: 'Quota enforcement via token bucket or sliding window counter',
  },
  observability: {
    type: 'observability',
    label: 'Observability',
    category: 'Metrics & Traces',
    group: 'platform-ai',
    defaultWidth: 116,
    defaultHeight: 60,
    minWidth: 65,
    minHeight: 40,
    accentColor: '#14b8a6',
    description: 'Telemetry collector for Prometheus metrics, logs, and OpenTelemetry traces',
  },
  'ml-service': {
    type: 'ml-service',
    label: 'AI / LLM Engine',
    category: 'Model Inference',
    group: 'platform-ai',
    defaultWidth: 120,
    defaultHeight: 62,
    minWidth: 70,
    minHeight: 42,
    accentColor: '#a855f7',
    description: 'GPU model serving for LLM generation, embeddings, or ranking',
  },
  'zone-box': {
    type: 'zone-box',
    label: 'VPC / Cluster Zone',
    category: 'Boundary Group',
    group: 'platform-ai',
    defaultWidth: 230,
    defaultHeight: 150,
    minWidth: 100,
    minHeight: 70,
    accentColor: '#64748b',
    description: 'Visual VPC, availability zone, or microservice boundary container',
  },
  'cdc-stream': {
    type: 'cdc-stream',
    label: 'CDC / Debezium',
    category: 'WAL / Binlog Sync',
    group: 'reliability-ops',
    defaultWidth: 118,
    defaultHeight: 56,
    minWidth: 68,
    minHeight: 38,
    accentColor: '#ea580c',
    description: 'Change data capture streaming WAL/binlog mutations to Kafka & caches',
  },
  'stream-processor': {
    type: 'stream-processor',
    label: 'Flink / Spark',
    category: 'Stateful Stream',
    group: 'reliability-ops',
    defaultWidth: 118,
    defaultHeight: 58,
    minWidth: 68,
    minHeight: 40,
    accentColor: '#f97316',
    description: 'Stateful window aggregation, CEP, and stream join engine (Apache Flink)',
  },
  'consensus-lock': {
    type: 'consensus-lock',
    label: 'etcd / ZooKeeper',
    category: 'Raft / Lock Svc',
    group: 'reliability-ops',
    defaultWidth: 116,
    defaultHeight: 58,
    minWidth: 68,
    minHeight: 40,
    accentColor: '#0284c7',
    description: 'Linearizable Raft/Paxos quorum for leader election and distributed fencing locks',
  },
  'kms-vault': {
    type: 'kms-vault',
    label: 'KMS / Vault',
    category: 'HSM / Secrets',
    group: 'reliability-ops',
    defaultWidth: 112,
    defaultHeight: 58,
    minWidth: 65,
    minHeight: 40,
    accentColor: '#be123c',
    description: 'Hardware security module, envelope encryption, and dynamic secret rotation',
  },
  'circuit-breaker': {
    type: 'circuit-breaker',
    label: 'Circuit Breaker',
    category: 'Bulkhead / Shed',
    group: 'reliability-ops',
    defaultWidth: 116,
    defaultHeight: 56,
    minWidth: 65,
    minHeight: 38,
    accentColor: '#e11d48',
    description: 'Adaptive load shedding, fail-fast tripwire, and fallback degradation shield',
  },
  'iot-gateway': {
    type: 'iot-gateway',
    label: 'IoT / MQTT Edge',
    category: 'Telemetry Broker',
    group: 'reliability-ops',
    defaultWidth: 116,
    defaultHeight: 58,
    minWidth: 65,
    minHeight: 40,
    accentColor: '#0d9488',
    description: 'High-fan-in MQTT/CoAP edge broker for millions of connected devices/vehicles',
  },
  'payment-ledger': {
    type: 'payment-ledger',
    label: 'Payment Ledger',
    category: 'Double-Entry',
    group: 'reliability-ops',
    defaultWidth: 118,
    defaultHeight: 62,
    minWidth: 68,
    minHeight: 42,
    accentColor: '#4f46e5',
    description: 'Immutable append-only double-entry financial ledger with idempotency keys',
  },
  'ai-agent': {
    type: 'ai-agent',
    label: 'AI Agent / Router',
    category: 'Tool / Memory',
    group: 'reliability-ops',
    defaultWidth: 120,
    defaultHeight: 62,
    minWidth: 70,
    minHeight: 42,
    accentColor: '#9333ea',
    description: 'Autonomous agent orchestrator with tool calling, guardrails, and episodic memory',
  },
};

export const MAX_LABEL_LENGTH = 128;
const MAX_SUBLABEL_LENGTH = 64;
const MAX_TELEMETRY_LENGTH = 32;
const MAX_NOTE_LENGTH = 500;
export const MAX_COMMENTS_PER_NODE = 50;
export const MAX_SYSTEM_ELEMENTS = 100;
export const MAX_SYSTEM_VERSIONS = 8;

export function isSystemPrimitiveType(val: unknown): val is SystemPrimitiveType {
  return typeof val === 'string' && (SYSTEM_PRIMITIVE_TYPES as readonly string[]).includes(val);
}

/**
 * Creates a unique system design element with valid geometry from catalog defaults.
 */
export function createSystemElement(
  type: SystemPrimitiveType,
  x = 100,
  y = 100,
  customLabel?: string,
): SystemDesignElement {
  const config = DEFAULT_PRIMITIVE_CONFIGS[type];
  const id = `elem-${type}-${Math.random().toString(36).slice(2, 9)}`;
  return {
    id,
    type,
    x,
    y,
    width: config.defaultWidth,
    height: config.defaultHeight,
    label: customLabel ?? config.label,
  };
}

/**
 * Validates and clamps a single raw element, preserving optional node notes, comments & telemetry.
 */
export function sanitizeSystemElement(
  raw: unknown,
  viewHeight: number = 722,
): SystemDesignElement | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;

  if (typeof item.id !== 'string' || !item.id.trim()) return null;
  const rawId = item.id.trim();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!id || !SYSTEM_ELEMENT_ID_REGEX.test(id)) return null;

  if (!isSystemPrimitiveType(item.type)) return null;
  const type = item.type;

  const width = Math.max(
    40,
    Math.min(800, Number.isFinite(item.width) ? Math.round(Number(item.width)) : 120),
  );
  const height = Math.max(
    30,
    Math.min(600, Number.isFinite(item.height) ? Math.round(Number(item.height)) : 80),
  );

  const maxX = Math.max(0, SKETCH_WIDTH - width);
  const maxY = Math.max(0, viewHeight - height);

  const rawX = Number.isFinite(item.x) ? Math.round(Number(item.x)) : 0;
  const rawY = Number.isFinite(item.y) ? Math.round(Number(item.y)) : 0;

  const x = Math.max(0, Math.min(maxX, rawX));
  const y = Math.max(0, Math.min(maxY, rawY));

  const rawLabel = typeof item.label === 'string' ? item.label.trim() : '';
  const label = (
    rawLabel || type.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  ).slice(0, MAX_LABEL_LENGTH);

  const result: SystemDesignElement = { id, type, x, y, width, height, label };

  if (typeof item.subLabel === 'string') {
    const trimmedSub = item.subLabel.trim().slice(0, MAX_SUBLABEL_LENGTH);
    if (trimmedSub.length > 0) result.subLabel = trimmedSub;
  }

  if (typeof item.qps === 'string') {
    const trimmedQps = item.qps.trim().slice(0, MAX_TELEMETRY_LENGTH);
    if (trimmedQps.length > 0) result.qps = trimmedQps;
  }

  if (typeof item.latency === 'string') {
    const trimmedLatency = item.latency.trim().slice(0, MAX_TELEMETRY_LENGTH);
    if (trimmedLatency.length > 0) result.latency = trimmedLatency;
  }

  if (typeof item.replicas === 'number' && Number.isFinite(item.replicas)) {
    const clampedReplicas = Math.max(1, Math.min(99, Math.round(item.replicas)));
    if (clampedReplicas >= 1) result.replicas = clampedReplicas;
  }

  if (typeof item.protocol === 'string') {
    const trimmedProtocol = item.protocol.trim().slice(0, 24);
    if (trimmedProtocol.length > 0) result.protocol = trimmedProtocol;
  }

  if (isSystemNodeStatus(item.status)) {
    result.status = item.status;
  }

  if (isSystemNodeTier(item.tier)) {
    result.tier = item.tier;
  }

  if (typeof item.locked === 'boolean' && item.locked) {
    result.locked = true;
  }

  if (typeof item.note === 'string') {
    const trimmedNote = item.note.trim().slice(0, MAX_NOTE_LENGTH);
    if (trimmedNote.length > 0) {
      result.note = trimmedNote;
    }
  }

  if (isSystemNodeNoteTag(item.noteTag)) {
    result.noteTag = item.noteTag;
  }

  if (Array.isArray(item.comments) && item.comments.length > 0) {
    const sanitizedComments: SystemNodeComment[] = [];
    for (const rawComment of item.comments) {
      const c = sanitizeSystemNodeComment(rawComment);
      if (c) sanitizedComments.push(c);
      if (sanitizedComments.length >= MAX_COMMENTS_PER_NODE) break;
    }
    if (sanitizedComments.length > 0) {
      result.comments = sanitizedComments;
    }
  }

  return result;
}

/**
 * Parses a JSON string from note.meta.sysElements into an array of sanitized SystemDesignElements.
 */
export function decodeSystemElements(
  raw: unknown,
  viewHeight: number = 722,
): SystemDesignElement[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const elements: SystemDesignElement[] = [];
    for (const item of parsed) {
      const sanitized = sanitizeSystemElement(item, viewHeight);
      if (sanitized) elements.push(sanitized);
      if (elements.length >= MAX_SYSTEM_ELEMENTS) break;
    }
    return elements;
  } catch {
    return [];
  }
}

/**
 * Serializes an array of SystemDesignElements into a sanitized JSON string.
 * Returns null if the array is empty or exceeds the storage limit.
 * `viewHeight` is the card's virtual canvas height (a tall card keeps low elements).
 */
export function encodeSystemElements(
  elements: readonly SystemDesignElement[],
  viewHeight: number = 722,
): string | null {
  if (!elements || elements.length === 0) return null;
  const sanitized = elements
    .slice(0, MAX_SYSTEM_ELEMENTS)
    .map((el) => sanitizeSystemElement(el, viewHeight))
    .filter((el): el is SystemDesignElement => el !== null);
  if (sanitized.length === 0) return null;
  const json = JSON.stringify(sanitized);
  return json.length <= IDEA_META_VALUE_LIMIT ? json : null;
}

/**
 * Sanitizes and decodes saved user canvas version snapshots from note.meta.sysVersions.
 */
export function decodeSystemVersions(
  raw: unknown,
  viewHeight: number = 722,
): SystemCanvasVersionSnapshot[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: SystemCanvasVersionSnapshot[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id =
        typeof rec.id === 'string' && rec.id.trim()
          ? rec.id
              .trim()
              .replace(/[^a-zA-Z0-9_-]/g, '')
              .slice(0, 32)
          : '';
      if (!id) continue;
      const label =
        typeof rec.label === 'string' && rec.label.trim()
          ? rec.label.trim().slice(0, 48)
          : id.toUpperCase();
      const scaleTarget =
        typeof rec.scaleTarget === 'string' && rec.scaleTarget.trim()
          ? rec.scaleTarget.trim().slice(0, 48)
          : undefined;
      const summary =
        typeof rec.summary === 'string' && rec.summary.trim()
          ? rec.summary.trim().slice(0, 180)
          : undefined;
      const createdAt =
        typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt)
          ? Math.max(0, Math.round(rec.createdAt))
          : Date.now();
      const rawElements = Array.isArray(rec.elements) ? rec.elements : [];
      const elements: SystemDesignElement[] = [];
      for (const el of rawElements) {
        const s = sanitizeSystemElement(el, viewHeight);
        if (s) elements.push(s);
        if (elements.length >= MAX_SYSTEM_ELEMENTS) break;
      }
      const strokes = Array.isArray(rec.strokes)
        ? rec.strokes
            .filter((st): st is string => typeof st === 'string' && st.trim().length > 0)
            .slice(0, 64)
        : [];
      const snap: SystemCanvasVersionSnapshot = {
        id,
        label,
        createdAt,
        elements,
        strokes,
      };
      if (scaleTarget) snap.scaleTarget = scaleTarget;
      if (summary) snap.summary = summary;
      out.push(snap);
      if (out.length >= MAX_SYSTEM_VERSIONS) break;
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Encodes user canvas version snapshots into a compact JSON string guaranteed to fit IDEA_META_VALUE_LIMIT.
 */
export function encodeSystemVersions(
  versions: readonly SystemCanvasVersionSnapshot[],
): string | null {
  if (!versions || versions.length === 0) return null;
  const trimmed = versions.slice(-MAX_SYSTEM_VERSIONS);
  for (let count = trimmed.length; count >= 1; count--) {
    const slice = trimmed.slice(trimmed.length - count);
    const json = JSON.stringify(slice);
    if (json.length <= IDEA_META_VALUE_LIMIT) {
      return json;
    }
  }
  return null;
}

/**
 * Measures the combined bounding box of all system design elements.
 */
export function systemElementsBounds(elements: readonly SystemDesignElement[]): SketchBox | null {
  if (!elements || elements.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + el.width);
    maxY = Math.max(maxY, el.y + el.height);
  }

  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * Projects screen pixel coordinates into the 1000-unit virtual canvas.
 */
export function screenToVirtual(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return { x: 0, y: 0 };
  const scale = SKETCH_WIDTH / rect.width;
  const viewHeight = sketchViewHeight(rect.width, rect.height);
  const x = Math.max(0, Math.min(SKETCH_WIDTH, Math.round((clientX - rect.left) * scale)));
  const y = Math.max(0, Math.min(viewHeight, Math.round((clientY - rect.top) * scale)));
  return { x, y };
}

/* =========================================================================
   Component Text Scale
   ========================================================================= */

const MAX_TEXT_SCALE = 8;
/** Ids of free-text notes placed with the sketch's Text tool. */
export const SYSTEM_TEXT_NOTE_ID_PREFIX = 'elem-text-';

/** The box a text note is drawn at for its label (the Text tool's own sizing). */
function textNoteBase(label: string): { width: number; height: number } {
  return { width: Math.max(80, Math.min(280, label.length * 8 + 28)), height: 44 };
}

/**
 * How much a component's text grows when it is resized: the smaller of its
 * width and height ratios over the size it is drawn at (the primitive's
 * default, or a text note's own), so the text keeps fitting the box. Never
 * below 1 — compact template parts keep the size they were drawn at. Zones
 * are frames sized to wrap other components, so their title stays put.
 */
export function systemTextScale(
  elem: Pick<SystemDesignElement, 'id' | 'type' | 'width' | 'height' | 'label'>,
): number {
  const textNote = elem.id.startsWith(SYSTEM_TEXT_NOTE_ID_PREFIX);
  if (elem.type === 'zone-box' && !textNote) return 1;
  const cfg = DEFAULT_PRIMITIVE_CONFIGS[elem.type] ?? DEFAULT_PRIMITIVE_CONFIGS.server;
  const base = textNote
    ? textNoteBase(elem.label)
    : { width: cfg.defaultWidth, height: cfg.defaultHeight };
  return resizeTextScale(elem, base, MAX_TEXT_SCALE);
}

/** A base SVG length times the text scale, trimmed for attribute output. */
export function scaled(base: number, scale: number): number {
  return Math.round(base * scale * 100) / 100;
}

/** A corner pill (replicas, status) riding the component's top edge, grown with its text. */
export function badgeTransform(x: number, scale: number): string {
  const lift = `translate(${x}, ${scaled(-9, scale)})`;
  return scale === 1 ? lift : `${lift} scale(${scale})`;
}
