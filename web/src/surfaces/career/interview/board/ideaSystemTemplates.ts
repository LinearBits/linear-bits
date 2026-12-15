import type {
  SystemDesignElement,
  SystemNodeNoteTag,
  SystemNodeStatus,
  SystemPrimitiveType,
} from '@/lib/session/systemDesignElement';

export type SystemDesignTemplateVersionId = 'v1' | 'v2' | 'v3';

interface SystemDesignTemplateVersionSpec {
  id: SystemDesignTemplateVersionId;
  label: string;
  scaleTarget: string;
  summary: string;
  whatChanged: string[];
  elements: SystemDesignElement[];
  strokes: string[];
}

export interface SystemDesignDeepThoughts {
  capacityMath: { metric: string; formula: string; result: string }[];
  capTheorem: { classification: 'CP' | 'AP' | 'PACELC'; explanation: string };
  failureModes: { component: string; failure: string; mitigation: string }[];
  staffInsights: string[];
  interviewerProbes: { question: string; idealAnswer: string }[];
}

type SystemDesignTemplateCategory =
  | 'Social & Media'
  | 'Realtime & Mobility'
  | 'Core Infrastructure'
  | 'AI & Data'
  | 'FinTech & Commerce';

export interface SystemDesignTemplateSpec {
  id: string;
  name: string;
  subtitle: string;
  category: SystemDesignTemplateCategory;
  description: string;
  accentColor: string;
  keyMetrics: string;
  elements: SystemDesignElement[];
  strokes: string[];
  versions?: readonly SystemDesignTemplateVersionSpec[] | undefined;
  deepThoughts?: SystemDesignDeepThoughts | undefined;
  /** Architectural notes for board preset cards when spawned from the template gallery. */
  requirements: string[];
  tradeoffs: string[];
}

interface ElTelemetryOpts {
  subLabel?: string;
  qps?: string;
  latency?: string;
  replicas?: number;
  protocol?: string;
  status?: SystemNodeStatus;
}

function el(
  id: string,
  type: SystemPrimitiveType,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  note?: string,
  noteTag?: SystemNodeNoteTag,
  telemetry?: ElTelemetryOpts,
): SystemDesignElement {
  return {
    id,
    type,
    x,
    y,
    width,
    height,
    label,
    ...(note ? { note } : {}),
    ...(noteTag ? { noteTag } : {}),
    ...(telemetry?.subLabel ? { subLabel: telemetry.subLabel } : {}),
    ...(telemetry?.qps ? { qps: telemetry.qps } : {}),
    ...(telemetry?.latency ? { latency: telemetry.latency } : {}),
    ...(telemetry?.replicas ? { replicas: telemetry.replicas } : {}),
    ...(telemetry?.protocol ? { protocol: telemetry.protocol } : {}),
    ...(telemetry?.status ? { status: telemetry.status } : {}),
  };
}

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

function arrow(
  from: readonly [number, number],
  to: readonly [number, number],
  color = '#475569',
  size = 2.5,
): string {
  const [x0, y0] = from;
  const [x1, y1] = to;
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 6) {
    return `${color.toLowerCase()}|${size}|${x0},${y0} ${x1},${y1}`;
  }
  const angle = Math.atan2(y1 - y0, x1 - x0);
  const head = Math.max(12, Math.min(28, len * 0.22));
  const a1 = angle - Math.PI / 6;
  const a2 = angle + Math.PI / 6;
  const w1x = Math.round(x1 - head * Math.cos(a1));
  const w1y = Math.round(y1 - head * Math.sin(a1));
  const w2x = Math.round(x1 - head * Math.cos(a2));
  const w2y = Math.round(y1 - head * Math.sin(a2));
  return `${color.toLowerCase()}|${size}|${x0},${y0} ${x1},${y1} ${w1x},${w1y} ${x1},${y1} ${w2x},${w2y}`;
}

const RAW_SYSTEM_DESIGN_TEMPLATES: readonly SystemDesignTemplateSpec[] = [
  {
    id: 'instagram',
    name: 'Instagram',
    subtitle: 'Photo Sharing, CDN Edge & Hybrid Fan-Out Feed',
    category: 'Social & Media',
    description:
      'Decouples heavy media uploads (S3 + CDN + async transcoding) from low-latency timeline generation (Redis fan-out cache + social graph store).',
    accentColor: '#e11d48',
    keyMetrics: '500M DAU • 95M photos/day • 100:1 Read/Write • <150ms Feed p99',
    requirements: [
      'Upload photos/reels with high durability and global low-latency delivery via CDN',
      'Generate personalized home feed ordered by recency & ranking score under 150ms p99',
      'Follow/unfollow users and handle celebrity accounts (millions of followers) via hybrid fan-out',
    ],
    tradeoffs: [
      'Push (Fan-out on Write) for normal users vs. Pull (Fan-out on Read) for high-follower celebrities',
      'Direct client-to-S3 pre-signed URL uploads to keep media bytes off stateless API servers',
      'Read replicas + Redis feed cache to absorb 100:1 read-to-write ratio',
    ],
    elements: [
      el('ig-zone-edge', 'zone-box', 20, 24, 210, 595, 'Clients & Edge'),
      el('ig-zone-app', 'zone-box', 255, 24, 435, 595, 'Stateless Services & Async Fan-Out'),
      el('ig-zone-data', 'zone-box', 715, 24, 265, 595, 'Storage & Cache Tier'),
      el('ig-mobile', 'mobile-app', 48, 85, 145, 78, 'Mobile App (iOS/Android)'),
      el('ig-web', 'client', 48, 225, 145, 78, 'Web Client'),
      el('ig-cdn', 'cdn', 48, 420, 145, 78, 'Global Media CDN'),
      el(
        'ig-apigw',
        'api-gateway',
        280,
        150,
        145,
        72,
        'API Gateway / Auth',
        'JWT auth + TLS termination',
        'security',
      ),
      el(
        'ig-upload',
        'microservice',
        495,
        75,
        165,
        74,
        'Media Upload Svc',
        'Pre-signed S3 upload URLs',
        'info',
      ),
      el(
        'ig-worker',
        'worker',
        495,
        185,
        165,
        70,
        'Media Transcoder',
        'Async WebP/AVIF + multi-res',
        'info',
      ),
      el(
        'ig-feed',
        'server',
        495,
        305,
        165,
        78,
        'Feed & Timeline Svc',
        'p99 < 150ms hybrid fan-out',
        'sla',
      ),
      el(
        'ig-queue',
        'queue',
        495,
        435,
        165,
        64,
        'Fan-Out Job Queue',
        'Skip push for >100k followers',
        'bottleneck',
      ),
      el('ig-notif', 'notification', 495, 545, 165, 68, 'Push Notification'),
      el('ig-blob', 'blob-storage', 745, 80, 205, 82, 'S3 Media Object Store'),
      el(
        'ig-cache',
        'cache',
        745,
        225,
        205,
        76,
        'Redis Timeline Cache',
        'Last 500 post IDs per active user',
        'sla',
      ),
      el('ig-db', 'database', 745, 360, 205, 92, 'User & Photo SQL DB'),
      el('ig-graph', 'graph-db', 745, 505, 205, 86, 'Social Graph Store'),
    ],
    strokes: [
      arrow([193, 124], [280, 175], '#0284c7'),
      arrow([193, 264], [280, 195], '#0284c7'),
      arrow([120, 420], [120, 165], '#06b6d4'),
      arrow([425, 170], [495, 112], '#4f46e5'),
      arrow([425, 195], [495, 340], '#4f46e5'),
      arrow([660, 112], [745, 118], '#ea580c'),
      arrow([577, 149], [577, 185], '#d97706'),
      arrow([660, 220], [745, 140], '#ea580c'),
      arrow([745, 150], [193, 455], '#06b6d4'),
      arrow([660, 335], [745, 265], '#f43f5e'),
      arrow([660, 355], [745, 405], '#3b82f6'),
      arrow([577, 383], [577, 435], '#f59e0b'),
      arrow([660, 467], [745, 285], '#f59e0b'),
      arrow([660, 480], [745, 545], '#9333ea'),
      arrow([577, 499], [577, 545], '#ec4899'),
    ],
  },
  {
    id: 'twitter',
    name: 'Twitter / X',
    subtitle: 'Real-Time Tweet Ingestion, Hybrid Fan-Out & Search',
    category: 'Social & Media',
    description:
      'High-velocity tweet ingestion with Kafka event streaming, Redis in-memory home timelines, inverted full-text search index, and celebrity hybrid merge.',
    accentColor: '#0284c7',
    keyMetrics: '400M DAU • 10K writes/sec • 300K timeline reads/sec • <100ms p99',
    requirements: [
      'Ingest 10,000+ tweets/sec and fan out to followers in near real time',
      'Serve home & user timelines from in-memory Redis clusters with <100ms latency',
      'Support real-time keyword & hashtag search via distributed inverted index',
    ],
    tradeoffs: [
      'Hybrid fan-out: precompute timelines in Redis for regular accounts, merge celebrity tweets at read time',
      'Snowflake 64-bit time-sortable IDs for coordination-free distributed primary keys',
      'Kafka log partitioning by author_id to preserve per-user tweet ordering',
    ],
    elements: [
      el('tw-zone-ingress', 'zone-box', 20, 24, 235, 595, 'Ingress & Edge Security'),
      el('tw-zone-core', 'zone-box', 275, 24, 420, 595, 'Write Fan-Out & Read Path'),
      el('tw-zone-store', 'zone-box', 715, 24, 265, 595, 'Timeline Cache & Storage'),
      el('tw-client', 'mobile-app', 45, 95, 175, 76, 'Mobile / Web Clients'),
      el('tw-limiter', 'rate-limiter', 45, 235, 175, 70, 'Edge Rate Limiter'),
      el('tw-lb', 'load-balancer', 45, 365, 175, 72, 'L7 Load Balancer'),
      el('tw-cdn', 'cdn', 45, 505, 175, 74, 'Media Edge CDN'),
      el(
        'tw-ingest',
        'microservice',
        305,
        85,
        170,
        74,
        'Tweet Write Service',
        'Snowflake 64-bit IDs • 10K/s',
        'sla',
      ),
      el(
        'tw-kafka',
        'event-stream',
        305,
        215,
        170,
        72,
        'Kafka Tweet Stream',
        'Partitioned by author_id',
        'info',
      ),
      el(
        'tw-fanout',
        'worker',
        505,
        215,
        165,
        72,
        'Fan-Out Workers',
        'Hot-key celebrity bypass',
        'bottleneck',
      ),
      el(
        'tw-timeline',
        'server',
        305,
        365,
        170,
        80,
        'Timeline Read Svc',
        '300K reads/s • p99 < 100ms',
        'sla',
      ),
      el('tw-trend', 'ml-service', 305, 505, 170, 76, 'Trends & Ranking ML'),
      el(
        'tw-redis',
        'cache',
        745,
        85,
        205,
        80,
        'Redis Timeline Cluster',
        'In-memory home timelines',
        'sla',
      ),
      el('tw-search', 'search-engine', 745, 215, 205, 80, 'Real-Time Search Index'),
      el('tw-nosql', 'nosql-db', 745, 355, 205, 88, 'Tweet NoSQL Store'),
      el('tw-graph', 'graph-db', 745, 495, 205, 84, 'Follower Graph DB'),
    ],
    strokes: [
      arrow([132, 171], [132, 235], '#0284c7'),
      arrow([132, 305], [132, 365], '#f43f5e'),
      arrow([220, 390], [305, 122], '#6366f1'),
      arrow([220, 405], [305, 405], '#6366f1'),
      arrow([390, 159], [390, 215], '#10b981'),
      arrow([475, 122], [745, 390], '#0d9488'),
      arrow([475, 251], [505, 251], '#d97706'),
      arrow([670, 235], [745, 130], '#f43f5e'),
      arrow([670, 251], [745, 251], '#ca8a04'),
      arrow([587, 287], [745, 535], '#9333ea'),
      arrow([475, 395], [745, 145], '#f43f5e'),
      arrow([475, 415], [745, 405], '#0d9488'),
      arrow([390, 287], [390, 505], '#a855f7'),
    ],
  },
  {
    id: 'youtube',
    name: 'YouTube / Netflix',
    subtitle: 'Adaptive Video Streaming, DAG Transcoding & Edge CDN',
    category: 'Social & Media',
    description:
      'Separates control-plane metadata & personalized discovery from the massive data-plane video ingestion, multi-bitrate DAG transcoding, and edge ISP caching.',
    accentColor: '#dc2626',
    keyMetrics: '2B Users • 500 hrs uploaded/min • HLS/DASH Adaptive Bitrate • 95% CDN Offload',
    requirements: [
      'Chunked resumable video uploads with parallel DAG transcoding (360p to 4K HDR, H.264/VP9/AV1)',
      'Adaptive Bitrate Streaming (HLS/DASH) served from ISP-colocated edge CDN nodes',
      'Low-latency metadata reads, view-count aggregation, and ML home recommendations',
    ],
    tradeoffs: [
      'Segmenting video into GOP chunks enables parallel worker transcoding and fast seek/startup',
      'Two-tier storage: hot/popular videos replicated at Edge CDN POPs; long-tail served from origin blob store',
      'Async Kafka view-count pipeline avoids write-lock contention on viral video metadata rows',
    ],
    elements: [
      el('yt-zone-client', 'zone-box', 20, 24, 215, 595, 'Creators, Viewers & Edge'),
      el('yt-zone-pipe', 'zone-box', 255, 24, 440, 595, 'Control Plane & Transcode DAG'),
      el('yt-zone-storage', 'zone-box', 715, 24, 265, 595, 'Blob, Metadata & ML Tier'),
      el('yt-creator', 'client', 45, 85, 165, 76, 'Creator Upload App'),
      el('yt-viewer', 'mobile-app', 45, 235, 165, 76, 'Viewer Smart TV / App'),
      el('yt-cdn', 'cdn', 45, 425, 165, 84, 'OpenConnect / Edge CDN'),
      el('yt-apigw', 'api-gateway', 280, 155, 150, 74, 'API Gateway'),
      el('yt-ingest', 'microservice', 485, 75, 180, 72, 'Resumable Upload Svc'),
      el('yt-queue', 'queue', 485, 190, 180, 64, 'Transcode Task Queue'),
      el('yt-workers', 'worker', 485, 295, 180, 76, 'DAG Transcode Workers'),
      el('yt-play', 'server', 280, 320, 150, 78, 'Playback & Manifest Svc'),
      el('yt-events', 'event-stream', 485, 425, 180, 68, 'Kafka Telemetry Stream'),
      el('yt-ml', 'ml-service', 485, 535, 180, 74, 'Recommendation Engine'),
      el('yt-raw', 'blob-storage', 745, 75, 205, 80, 'Raw Video Object Store'),
      el('yt-hls', 'blob-storage', 745, 205, 205, 84, 'Encoded HLS/DASH Store'),
      el('yt-meta', 'nosql-db', 745, 340, 205, 84, 'Video Metadata NoSQL'),
      el('yt-dw', 'data-warehouse', 745, 485, 205, 88, 'Analytics Warehouse'),
    ],
    strokes: [
      arrow([210, 123], [280, 180], '#0284c7'),
      arrow([210, 273], [280, 205], '#0284c7'),
      arrow([127, 425], [127, 311], '#06b6d4'),
      arrow([430, 175], [485, 111], '#4f46e5'),
      arrow([355, 229], [355, 320], '#4f46e5'),
      arrow([665, 111], [745, 115], '#ea580c'),
      arrow([575, 147], [575, 190], '#f59e0b'),
      arrow([575, 254], [575, 295], '#d97706'),
      arrow([665, 333], [745, 247], '#ea580c'),
      arrow([745, 255], [210, 467], '#06b6d4'),
      arrow([430, 359], [745, 382], '#0d9488'),
      arrow([430, 375], [485, 459], '#d97706'),
      arrow([665, 459], [745, 529], '#1d4ed8'),
      arrow([575, 493], [575, 535], '#a855f7'),
    ],
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp / Realtime Chat',
    subtitle: 'Stateful WebSocket Gateways, Presence & E2EE Messaging',
    category: 'Realtime & Mobility',
    description:
      'Persistent bidirectional WebSocket connections terminated at stateful chat gateways, backed by Redis session routing, inbox queues, and wide-column message stores.',
    accentColor: '#10b981',
    keyMetrics: '2B Users • 100B msgs/day • Stateful WebSockets • <50ms Delivery',
    requirements: [
      'Maintain millions of concurrent persistent WebSocket/MQTT connections per gateway cluster',
      'Route 1:1 and group messages with delivery/read receipts and offline push fallback',
      'Track online/last-seen presence with heartbeat coalescing to prevent fan-out storms',
    ],
    tradeoffs: [
      'Stateful WebSocket Gateway holds TCP sockets; stateless routing table in Redis maps user_id -> gateway_node',
      'Wide-column store (Cassandra/HBase) partitioned by (channel_id, bucket) for sequential chat history scans',
      'Store-and-forward inbox queue guarantees at-least-once delivery before device acknowledgement',
    ],
    elements: [
      el('wa-zone-clients', 'zone-box', 20, 24, 215, 595, 'Connected Devices'),
      el('wa-zone-realtime', 'zone-box', 255, 24, 440, 595, 'Stateful Gateways & Routing'),
      el('wa-zone-persist', 'zone-box', 715, 24, 265, 595, 'Session, History & Push'),
      el('wa-sender', 'mobile-app', 45, 95, 165, 80, 'Sender Mobile App'),
      el('wa-receiver', 'mobile-app', 45, 385, 165, 80, 'Recipient Mobile App'),
      el('wa-lb', 'load-balancer', 280, 235, 140, 74, 'L4 TCP Load Balancer'),
      el('wa-gw1', 'api-gateway', 470, 90, 195, 78, 'WebSocket Gateway A'),
      el('wa-gw2', 'api-gateway', 470, 385, 195, 78, 'WebSocket Gateway B'),
      el('wa-router', 'microservice', 470, 235, 195, 78, 'Message & Group Router'),
      el('wa-presence', 'server', 470, 520, 195, 76, 'Presence & Heartbeat Svc'),
      el('wa-session', 'cache', 745, 85, 205, 80, 'Redis Session Registry'),
      el('wa-queue', 'queue', 745, 230, 205, 72, 'Offline Inbox Queue'),
      el('wa-cass', 'nosql-db', 745, 365, 205, 88, 'Cassandra Chat Store'),
      el('wa-push', 'notification', 745, 515, 205, 78, 'APNs / FCM Push Svc'),
    ],
    strokes: [
      arrow([210, 135], [280, 260], '#0284c7'),
      arrow([210, 425], [280, 285], '#0284c7'),
      arrow([420, 255], [470, 135], '#6366f1'),
      arrow([420, 285], [470, 415], '#6366f1'),
      arrow([567, 168], [567, 235], '#10b981'),
      arrow([567, 313], [567, 385], '#10b981'),
      arrow([470, 425], [210, 425], '#10b981'),
      arrow([665, 260], [745, 125], '#f43f5e'),
      arrow([665, 274], [745, 266], '#f59e0b'),
      arrow([665, 290], [745, 405], '#0d9488'),
      arrow([847, 302], [847, 515], '#ec4899'),
      arrow([567, 463], [567, 520], '#10b981'),
      arrow([665, 558], [745, 150], '#f43f5e'),
    ],
  },
  {
    id: 'uber',
    name: 'Uber / Ride-Sharing',
    subtitle: 'Real-Time Geo-Spatial Indexing, Dispatch & ETA Pipeline',
    category: 'Realtime & Mobility',
    description:
      'Ingests millions of driver GPS pings/sec into an in-memory S2/H3 spatial index while matching riders to nearby drivers with distributed locking.',
    accentColor: '#4f46e5',
    keyMetrics: '15M trips/day • 1M GPS pings/sec • H3 Hex Spatial Index • <200ms Match',
    requirements: [
      'Ingest driver GPS coordinates every 4 seconds and update H3/QuadTree spatial index in memory',
      'Query nearby available drivers within radius, compute road-network ETAs, and dispatch atomically',
      'Stream live trip telemetry, surge pricing signals, and durable billing state transitions',
    ],
    tradeoffs: [
      'H3 hexagonal spatial index in Redis/RAM avoids expensive SQL geospatial disk queries on every ping',
      'Distributed lock per driver_id prevents double-dispatching the same driver to two concurrent riders',
      'Kafka separates high-frequency GPS firehose from durable SQL trip state machine',
    ],
    elements: [
      el('ub-zone-apps', 'zone-box', 20, 24, 215, 595, 'Driver & Rider Apps'),
      el('ub-zone-dispatch', 'zone-box', 255, 24, 440, 595, 'Geo-Spatial & Dispatch Core'),
      el('ub-zone-data', 'zone-box', 715, 24, 265, 595, 'Spatial Index & Ledger'),
      el('ub-driver', 'mobile-app', 45, 95, 165, 78, 'Driver App (GPS Stream)'),
      el('ub-rider', 'mobile-app', 45, 315, 165, 78, 'Rider App (Request)'),
      el('ub-waf', 'waf', 45, 505, 165, 74, 'Edge WAF & TLS'),
      el('ub-apigw', 'api-gateway', 280, 200, 145, 76, 'API & WS Gateway'),
      el('ub-loc', 'microservice', 485, 80, 185, 74, 'Location Ingest Svc'),
      el('ub-match', 'server', 485, 205, 185, 78, 'Dispatch & Match Svc'),
      el('ub-eta', 'ml-service', 485, 335, 185, 74, 'ETA & Route Graph ML'),
      el('ub-kafka', 'event-stream', 485, 460, 185, 70, 'Kafka Location Firehose'),
      el('ub-notif', 'notification', 280, 455, 145, 74, 'Driver Offer Push'),
      el('ub-geo', 'cache', 745, 80, 205, 82, 'H3 / QuadTree Geo Cache'),
      el('ub-lock', 'rate-limiter', 745, 210, 205, 74, 'Driver Distributed Lock'),
      el('ub-tripdb', 'database', 745, 340, 205, 88, 'Trip & Billing SQL DB'),
      el('ub-tsdb', 'timeseries-db', 745, 485, 205, 84, 'GPS Telemetry TSDB'),
    ],
    strokes: [
      arrow([210, 134], [280, 225], '#0284c7'),
      arrow([210, 354], [280, 250], '#0284c7'),
      arrow([425, 220], [485, 117], '#4f46e5'),
      arrow([425, 245], [485, 244], '#4f46e5'),
      arrow([670, 117], [745, 121], '#f43f5e'),
      arrow([577, 154], [577, 460], '#d97706'),
      arrow([670, 230], [745, 135], '#f43f5e'),
      arrow([670, 244], [745, 247], '#e11d48'),
      arrow([670, 265], [745, 384], '#3b82f6'),
      arrow([577, 283], [577, 335], '#a855f7'),
      arrow([485, 260], [352, 455], '#ec4899'),
      arrow([280, 492], [210, 155], '#ec4899'),
      arrow([670, 495], [745, 527], '#0891b2'),
    ],
  },
  {
    id: 'url-shortener',
    name: 'URL Shortener (TinyURL)',
    subtitle: 'Base62 Key Generation, 301/302 Redirect Cache & Click Analytics',
    category: 'Core Infrastructure',
    description:
      'Ultra-low-latency read redirect pipeline backed by Redis caching and collision-free pre-generated Base62 short keys.',
    accentColor: '#f59e0b',
    keyMetrics: '10B URLs • 100:1 Read/Write • <10ms Redirect Hit • 7-char Base62 (3.5T keys)',
    requirements: [
      'Generate unique 7-character Base62 short aliases with zero collision under high concurrency',
      'Redirect `GET /{shortCode}` via HTTP 301/302 in <10ms using multi-tier caching',
      'Record click analytics asynchronously without adding latency to the redirect path',
    ],
    tradeoffs: [
      'Pre-generated Key Generation Service (KGS) with in-memory key ranges eliminates DB uniqueness race conditions',
      'HTTP 302 (Temporary) preserves click analytics visibility vs. HTTP 301 (Permanent) browser-cached redirects',
      'Bloom filter + Redis cache shields the relational DB from cache-penetration attacks on invalid short codes',
    ],
    elements: [
      el('url-zone-edge', 'zone-box', 20, 24, 220, 595, 'Clients & Edge'),
      el('url-zone-svc', 'zone-box', 260, 24, 435, 595, 'Redirect Read & KeyGen Services'),
      el('url-zone-data', 'zone-box', 715, 24, 265, 595, 'Cache, Key Pool & Analytics'),
      el('url-client', 'client', 45, 120, 170, 78, 'Browser / API Client'),
      el('url-dns', 'dns', 45, 275, 170, 72, 'DNS + Anycast Edge'),
      el('url-waf', 'rate-limiter', 45, 425, 170, 74, 'WAF & Abuse Limiter'),
      el('url-apigw', 'api-gateway', 285, 245, 145, 76, 'API Gateway'),
      el('url-read', 'server', 485, 105, 185, 80, 'Redirect Read Svc (99%)'),
      el('url-write', 'microservice', 485, 255, 185, 78, 'Shorten Write Svc (1%)'),
      el('url-kgs', 'worker', 485, 395, 185, 74, 'Base62 KeyGen Svc (KGS)'),
      el('url-stream', 'event-stream', 485, 520, 185, 70, 'Click Event Stream'),
      el('url-cache', 'cache', 745, 95, 205, 80, 'Redis Hot-URL Cache'),
      el('url-db', 'database', 745, 245, 205, 90, 'URL Mapping SQL DB'),
      el('url-keydb', 'nosql-db', 745, 390, 205, 80, 'Unused Key Pool DB'),
      el('url-dw', 'data-warehouse', 745, 515, 205, 82, 'Click OLAP Warehouse'),
    ],
    strokes: [
      arrow([130, 198], [130, 275], '#0284c7'),
      arrow([130, 347], [130, 425], '#0284c7'),
      arrow([215, 462], [285, 283], '#f43f5e'),
      arrow([430, 265], [485, 145], '#10b981'),
      arrow([430, 295], [485, 294], '#4f46e5'),
      arrow([670, 135], [745, 135], '#f43f5e'),
      arrow([670, 160], [745, 275], '#3b82f6'),
      arrow([577, 185], [577, 520], '#d97706'),
      arrow([577, 333], [577, 395], '#f59e0b'),
      arrow([670, 294], [745, 294], '#3b82f6'),
      arrow([670, 432], [745, 430], '#0d9488'),
      arrow([670, 555], [745, 555], '#1d4ed8'),
    ],
  },
  {
    id: 'rate-limiter',
    name: 'Distributed Rate Limiter',
    subtitle: 'Edge Token Bucket, Atomic Redis Lua Counters & Rule Sync',
    category: 'Core Infrastructure',
    description:
      'Protects upstream microservices from traffic spikes and DDoS using atomic Redis Lua token-bucket scripts, local in-memory L1 quotas, and dynamic rule configuration.',
    accentColor: '#f43f5e',
    keyMetrics: '1M req/sec • <1ms Quota Check • Token Bucket + Sliding Window • Fail-Open/Closed',
    requirements: [
      'Enforce per-user, per-IP, and per-endpoint rate limits at 1M+ requests/sec with <1ms overhead',
      'Guarantee race-free counter increments across distributed API gateway nodes',
      'Return HTTP 429 Too Many Requests with `X-RateLimit-Remaining` and `Retry-After` headers',
    ],
    tradeoffs: [
      'Redis atomic Lua script (`EVAL`) prevents read-modify-write race conditions in a single round-trip',
      'Token Bucket handles bursty traffic gracefully; Sliding Window Log/Counter prevents boundary spike abuse',
      'Local gateway L1 token batching + graceful fail-open if Redis cluster is unreachable',
    ],
    elements: [
      el('rl-zone-ingress', 'zone-box', 20, 24, 220, 595, 'Client Traffic & Edge'),
      el('rl-zone-gateway', 'zone-box', 260, 24, 435, 595, 'Gateway & Limiter Middleware'),
      el('rl-zone-state', 'zone-box', 715, 24, 265, 595, 'Counters, Rules & Upstream'),
      el('rl-client', 'client', 45, 110, 170, 78, 'API Clients & SDKs'),
      el('rl-mobile', 'mobile-app', 45, 265, 170, 78, 'Mobile Traffic'),
      el('rl-waf', 'waf', 45, 435, 170, 76, 'L3/L4 DDoS Shield'),
      el('rl-apigw', 'api-gateway', 285, 185, 160, 82, 'API Gateway Cluster'),
      el('rl-limiter', 'rate-limiter', 485, 185, 185, 82, 'Rate Limiter Middleware'),
      el('rl-rules', 'worker', 485, 345, 185, 74, 'Rule Sync Daemon'),
      el('rl-queue', 'queue', 485, 485, 185, 68, 'Drop / Audit Log Queue'),
      el('rl-redis', 'cache', 745, 85, 205, 84, 'Redis Lua Token Bucket'),
      el('rl-up', 'microservice', 745, 225, 205, 82, 'Protected Microservices'),
      el('rl-cfgdb', 'database', 745, 360, 205, 82, 'Rate Limit Rules DB'),
      el('rl-obs', 'observability', 745, 495, 205, 82, 'Prometheus & Alerting'),
    ],
    strokes: [
      arrow([215, 149], [285, 215], '#0284c7'),
      arrow([215, 304], [285, 235], '#0284c7'),
      arrow([215, 473], [285, 250], '#e11d48'),
      arrow([445, 226], [485, 226], '#4f46e5'),
      arrow([670, 205], [745, 127], '#f43f5e'),
      arrow([670, 240], [745, 266], '#10b981'),
      arrow([577, 345], [577, 267], '#d97706'),
      arrow([670, 382], [745, 401], '#3b82f6'),
      arrow([577, 267], [577, 485], '#f59e0b'),
      arrow([670, 519], [745, 536], '#14b8a6'),
    ],
  },
  {
    id: 'ai-rag',
    name: 'AI RAG & Semantic Search',
    subtitle: 'Hybrid Vector + BM25 Retrieval, Reranking & LLM Inference',
    category: 'AI & Data',
    description:
      'Production Retrieval-Augmented Generation (RAG) architecture combining async document chunking/embedding with low-latency hybrid ANN + keyword search, cross-encoder reranking, and streaming LLM synthesis.',
    accentColor: '#a855f7',
    keyMetrics: '100M Chunks • Hybrid HNSW + BM25 • Cross-Encoder Rerank • <400ms TTFT',
    requirements: [
      'Ingest, chunk, and embed enterprise documents asynchronously with ACL permission metadata',
      'Execute hybrid retrieval (Vector ANN + BM25 lexical search) with Reciprocal Rank Fusion (RRF)',
      'Stream grounded LLM responses with inline citations and semantic query cache',
    ],
    tradeoffs: [
      'Hybrid Search (Vector + BM25) catches both semantic intent and exact product/code identifiers',
      'Two-stage retrieval: fast Top-100 bi-encoder recall followed by Top-10 cross-encoder reranker',
      'Semantic Redis cache short-circuits repeated queries before hitting GPU LLM inference nodes',
    ],
    elements: [
      el('rag-zone-client', 'zone-box', 20, 24, 215, 595, 'Client & Ingestion Sources'),
      el('rag-zone-orch', 'zone-box', 255, 24, 440, 595, 'Orchestration, Embedding & Rerank'),
      el('rag-zone-ai', 'zone-box', 715, 24, 265, 595, 'Vector Index & LLM Runtime'),
      el('rag-client', 'client', 45, 100, 165, 78, 'AI Chat Web Client'),
      el('rag-docs', 'blob-storage', 45, 425, 165, 82, 'Raw Docs Object Store'),
      el('rag-apigw', 'api-gateway', 280, 100, 155, 76, 'Streaming API Gateway'),
      el('rag-orch', 'server', 475, 100, 195, 78, 'RAG Query Orchestrator'),
      el('rag-embed', 'ml-service', 475, 235, 195, 76, 'Embedding Model Svc'),
      el('rag-rerank', 'microservice', 475, 365, 195, 74, 'Cross-Encoder Reranker'),
      el('rag-ingest', 'worker', 280, 425, 165, 80, 'Chunking & ETL Worker'),
      el('rag-queue', 'queue', 475, 505, 195, 68, 'Ingestion Job Queue'),
      el('rag-cache', 'cache', 745, 75, 205, 76, 'Semantic Prompt Cache'),
      el('rag-vec', 'vector-db', 745, 195, 205, 84, 'Vector DB (HNSW Index)'),
      el('rag-lex', 'search-engine', 745, 320, 205, 80, 'BM25 Lexical Search'),
      el('rag-llm', 'ml-service', 745, 455, 205, 92, 'LLM Inference Cluster'),
    ],
    strokes: [
      arrow([210, 139], [280, 139], '#0284c7'),
      arrow([435, 139], [475, 139], '#4f46e5'),
      arrow([670, 125], [745, 113], '#f43f5e'),
      arrow([572, 178], [572, 235], '#a855f7'),
      arrow([670, 265], [745, 237], '#c026d3'),
      arrow([670, 285], [745, 360], '#ca8a04'),
      arrow([572, 311], [572, 365], '#059669'),
      arrow([670, 402], [745, 501], '#a855f7'),
      arrow([210, 466], [280, 466], '#ea580c'),
      arrow([445, 480], [475, 535], '#f59e0b'),
      arrow([572, 505], [572, 311], '#d97706'),
    ],
  },
  {
    id: 'stripe-ledger',
    name: 'Stripe Payment Ledger',
    subtitle: 'Idempotency Keys, Double-Entry Ledger & Transactional Outbox',
    category: 'FinTech & Commerce',
    description:
      'Zero-data-loss financial payment gateway enforcing client idempotency keys, ACID double-entry ledger accounting, HSM card tokenization, and CDC outbox settlement.',
    accentColor: '#4f46e5',
    keyMetrics: '25K TPS Peak • 99.999% Availability • Zero Double-Charge • ACID Double-Entry',
    requirements: [
      'Guarantee exactly-once payment execution via `Idempotency-Key` distributed locks & state machine',
      'Record immutable credit/debit entries in an append-only double-entry financial ledger',
      'Isolate PCI-DSS cardholder PAN tokens inside a KMS/HSM Vault and settle asynchronously via PSPs',
    ],
    tradeoffs: [
      'CP over AP: financial balance mutations require strict serializable / row-lock consistency',
      'Transactional Outbox + Debezium CDC guarantees ledger commits and Kafka webhook events never diverge',
      'Two-phase Authorize -> Capture separates synchronous card hold from asynchronous batch settlement',
    ],
    elements: [
      el('st-zone-edge', 'zone-box', 20, 24, 215, 595, 'Merchant & PCI Edge'),
      el('st-zone-core', 'zone-box', 255, 24, 440, 595, 'Idempotent Payment Core'),
      el('st-zone-ledger', 'zone-box', 715, 24, 265, 595, 'Ledger, Vault & Settlement'),
      el('st-client', 'client', 45, 100, 165, 76, 'Checkout SDK / Merchant'),
      el('st-waf', 'waf', 45, 260, 165, 74, 'PCI-DSS WAF & mTLS'),
      el(
        'st-vault',
        'kms-vault',
        45,
        430,
        165,
        78,
        'Card Tokenization Vault',
        'PAN -> token_id (HSM)',
        'security',
      ),
      el('st-apigw', 'api-gateway', 280, 100, 155, 76, 'API Gateway'),
      el(
        'st-pay',
        'microservice',
        475,
        100,
        195,
        78,
        'Payment Orchestrator',
        'Idempotency-Key state machine',
        'sla',
      ),
      el(
        'st-fraud',
        'ml-service',
        280,
        260,
        155,
        76,
        'Radar Fraud Scoring',
        '<25ms inline risk check',
        'sla',
      ),
      el(
        'st-cdc',
        'cdc-stream',
        475,
        260,
        195,
        74,
        'Transactional Outbox CDC',
        'Debezium WAL -> Kafka',
        'info',
      ),
      el('st-worker', 'worker', 475, 420, 195, 78, 'PSP Settlement & Webhook'),
      el(
        'st-idem',
        'cache',
        745,
        80,
        205,
        78,
        'Redis Idempotency Lock',
        '24h TTL key + response cache',
        'sla',
      ),
      el(
        'st-ledger',
        'payment-ledger',
        745,
        215,
        205,
        86,
        'Double-Entry Ledger DB',
        'Immutable debit/credit journal',
        'security',
      ),
      el('st-kafka', 'event-stream', 745, 360, 205, 76, 'Payment Events Kafka'),
      el('st-dw', 'data-warehouse', 745, 495, 205, 84, 'Reconciliation OLAP'),
    ],
    strokes: [
      arrow([127, 176], [127, 260], '#0284c7'),
      arrow([127, 334], [127, 430], '#be123c'),
      arrow([210, 297], [280, 138], '#4f46e5'),
      arrow([435, 138], [475, 138], '#4f46e5'),
      arrow([572, 178], [357, 260], '#a855f7'),
      arrow([670, 125], [745, 119], '#f43f5e'),
      arrow([670, 155], [745, 258], '#4f46e5'),
      arrow([572, 178], [572, 260], '#ea580c'),
      arrow([670, 297], [745, 398], '#d97706'),
      arrow([745, 410], [670, 459], '#d97706'),
      arrow([670, 480], [745, 537], '#1d4ed8'),
    ],
  },
  {
    id: 'ticketmaster',
    name: 'Ticketmaster Flash Sales',
    subtitle: 'Virtual Waiting Room, Seat Redis Lock & High-Concurrency Booking',
    category: 'FinTech & Commerce',
    description:
      'Handles 10M+ fans competing for 50,000 concert seats using an edge Virtual Waiting Room queue, atomic Redis seat-hold leases with TTL, and idempotent checkout.',
    accentColor: '#ec4899',
    keyMetrics: '10M Concurrent Fans • 50K Seats • 5-Min Seat TTL Lock • Zero Double-Booking',
    requirements: [
      'Throttle 10M+ flash-sale spikes at the edge using a fair FIFO Virtual Waiting Room',
      'Render interactive venue seat maps with sub-second availability updates',
      'Hold selected seats atomically for 5 minutes with automatic TTL expiration on abandoned carts',
    ],
    tradeoffs: [
      'Edge Waiting Room token queue protects origin databases from thundering-herd stampedes',
      'Redis `SET seat_id user_id NX EX 300` provides sub-millisecond atomic seat reservation before SQL commit',
      'Optimistic versioned SQL update (`WHERE status = HELD AND lock_token = ?`) as final defense against split-brain',
    ],
    elements: [
      el('tm-zone-edge', 'zone-box', 20, 24, 220, 595, 'Fans & Edge Waiting Room'),
      el('tm-zone-svc', 'zone-box', 260, 24, 435, 595, 'Seat Map & Booking Engine'),
      el('tm-zone-data', 'zone-box', 715, 24, 265, 595, 'Seat Locks & Ticketing DB'),
      el('tm-client', 'mobile-app', 45, 95, 170, 76, 'Fan Mobile / Web App'),
      el('tm-cdn', 'cdn', 45, 250, 170, 74, 'Static Venue Map CDN'),
      el(
        'tm-wait',
        'queue',
        45,
        415,
        170,
        82,
        'Virtual Waiting Room',
        'Edge token admission queue',
        'bottleneck',
      ),
      el('tm-apigw', 'api-gateway', 285, 175, 150, 76, 'API Gateway'),
      el(
        'tm-seat',
        'server',
        480,
        90,
        190,
        76,
        'Seat Availability Svc',
        'Bitset seat map cache',
        'sla',
      ),
      el(
        'tm-book',
        'microservice',
        480,
        225,
        190,
        80,
        'Booking & Hold Svc',
        '5-min atomic TTL seat lease',
        'sla',
      ),
      el('tm-expire', 'worker', 480, 365, 190, 74, 'Hold Expiry Worker'),
      el('tm-pay', 'payment-ledger', 480, 495, 190, 76, 'Checkout & Payment Svc'),
      el(
        'tm-lock',
        'consensus-lock',
        745,
        90,
        205,
        80,
        'Redis Seat Lock Cluster',
        'SET NX EX 300s atomic hold',
        'security',
      ),
      el('tm-cache', 'cache', 745, 230, 205, 78, 'Venue Bitset Cache'),
      el('tm-db', 'database', 745, 365, 205, 88, 'Orders & Tickets SQL DB'),
      el('tm-stream', 'event-stream', 745, 505, 205, 76, 'Seat Update Pub/Sub'),
    ],
    strokes: [
      arrow([130, 171], [130, 250], '#06b6d4'),
      arrow([130, 324], [130, 415], '#f59e0b'),
      arrow([215, 456], [285, 213], '#4f46e5'),
      arrow([435, 195], [480, 128], '#10b981'),
      arrow([435, 225], [480, 265], '#059669'),
      arrow([670, 128], [745, 269], '#f43f5e'),
      arrow([670, 250], [745, 130], '#0284c7'),
      arrow([670, 280], [745, 409], '#3b82f6'),
      arrow([575, 305], [575, 495], '#4f46e5'),
      arrow([575, 365], [745, 145], '#d97706'),
      arrow([670, 533], [745, 543], '#d97706'),
    ],
  },
  {
    id: 'google-docs',
    name: 'Google Docs / Figma Collab',
    subtitle: 'Stateful CRDT/Yjs WebSocket Relay, Ephemeral Presence & Snapshot Store',
    category: 'Realtime & Mobility',
    description:
      'Real-time multiplayer document & canvas collaboration using stateful CRDT/OT room servers, ephemeral cursor awareness broadcasts, and compacted S3/Postgres snapshots.',
    accentColor: '#0ea5e9',
    keyMetrics: '50M Concurrent Editors • <30ms Cursor Sync • CRDT/Yjs Conflict-Free Merge',
    requirements: [
      'Synchronize concurrent keystrokes and canvas mutations across collaborators in <50ms without locks',
      'Broadcast ephemeral cursor positions and selection highlights without persisting them to disk',
      'Compact fine-grained CRDT operation logs into periodic durable snapshots for instant version history',
    ],
    tradeoffs: [
      'CRDT (Yjs/Automerge) guarantees eventual convergence without central OT transformation bottlenecks',
      'Sticky session routing via Consistent Hashing maps all editors of `doc_id` to the same stateful Room Pod',
      'Two-tier persistence: fast append-only WAL for live edits + background compaction into S3 snapshots',
    ],
    elements: [
      el('gd-zone-edge', 'zone-box', 20, 24, 215, 595, 'Multiplayer Clients'),
      el('gd-zone-collab', 'zone-box', 255, 24, 440, 595, 'Stateful CRDT Room Mesh'),
      el('gd-zone-store', 'zone-box', 715, 24, 265, 595, 'WAL, Snapshots & History'),
      el('gd-user1', 'client', 45, 100, 165, 78, 'Collaborator A (Browser)'),
      el('gd-user2', 'client', 45, 360, 165, 78, 'Collaborator B (Browser)'),
      el(
        'gd-lb',
        'load-balancer',
        280,
        225,
        150,
        76,
        'Consistent Hash LB',
        'Routes doc_id -> Room Pod',
        'info',
      ),
      el(
        'gd-room',
        'container',
        475,
        110,
        195,
        82,
        'CRDT / Yjs Room Pod',
        'In-memory Y.Doc state + WS',
        'sla',
      ),
      el(
        'gd-presence',
        'pubsub',
        475,
        250,
        195,
        74,
        'Ephemeral Presence Bus',
        'Cursor & selection 30Hz UDP/WS',
        'info',
      ),
      el(
        'gd-compact',
        'worker',
        475,
        405,
        195,
        78,
        'Snapshot Compactor',
        'Merges op-log deltas -> snapshot',
        'info',
      ),
      el('gd-lock', 'consensus-lock', 280, 410, 150, 74, 'etcd Room Directory'),
      el('gd-redis', 'cache', 745, 85, 205, 80, 'Redis Op-Log WAL Stream'),
      el('gd-db', 'database', 745, 225, 205, 86, 'Document Metadata SQL'),
      el('gd-blob', 'blob-storage', 745, 370, 205, 84, 'S3 Version Snapshots'),
      el('gd-search', 'search-engine', 745, 505, 205, 78, 'Full-Text Doc Index'),
    ],
    strokes: [
      arrow([210, 139], [280, 250], '#0284c7'),
      arrow([210, 399], [280, 275], '#0284c7'),
      arrow([430, 250], [475, 151], '#6366f1'),
      arrow([355, 301], [355, 410], '#0284c7'),
      arrow([572, 192], [572, 250], '#f97316'),
      arrow([670, 140], [745, 125], '#f43f5e'),
      arrow([670, 165], [745, 268], '#3b82f6'),
      arrow([572, 324], [572, 405], '#d97706'),
      arrow([670, 444], [745, 412], '#ea580c'),
      arrow([670, 460], [745, 544], '#ca8a04'),
    ],
  },
  {
    id: 'kafka-bus',
    name: 'Distributed Event Stream (Kafka)',
    subtitle: 'Partitioned Commit Log, KRaft Consensus & Consumer Group Offsets',
    category: 'Core Infrastructure',
    description:
      'High-throughput distributed event streaming backbone using append-only partitioned segments, zero-copy pagecache transfer, ISR replication, and stateful stream processing.',
    accentColor: '#d97706',
    keyMetrics: '5M msgs/sec • 10 GB/s Ingest • Zero-Copy `sendfile` • KRaft Quorum',
    requirements: [
      'Ingest millions of events/sec with sequential disk writes and OS pagecache zero-copy reads',
      'Guarantee per-partition ordering and configurable durability (`acks=all`, min.insync.replicas)',
      'Support independent Consumer Groups, replayable offsets, and Dead-Letter Queue (DLQ) recovery',
    ],
    tradeoffs: [
      'Sequential append-only log + `sendfile()` zero-copy avoids JVM heap GC pressure and random disk I/O',
      'Partition count bounds maximum consumer parallelism within a single Consumer Group',
      'KRaft controller quorum replaces external ZooKeeper for faster metadata failover',
    ],
    elements: [
      el('kf-zone-prod', 'zone-box', 20, 24, 215, 595, 'Producers & CDC Ingress'),
      el('kf-zone-brokers', 'zone-box', 255, 24, 440, 595, 'Broker Cluster & Consensus'),
      el('kf-zone-cons', 'zone-box', 715, 24, 265, 595, 'Stream Processors & Sinks'),
      el('kf-prod', 'microservice', 45, 105, 165, 78, 'Domain Microservices'),
      el('kf-cdc', 'cdc-stream', 45, 265, 165, 76, 'Debezium DB Binlog CDC'),
      el('kf-iot', 'iot-gateway', 45, 425, 165, 78, 'IoT Edge Telemetry'),
      el(
        'kf-kraft',
        'consensus-lock',
        280,
        95,
        160,
        76,
        'KRaft Controller Quorum',
        'Leader election & partition map',
        'security',
      ),
      el(
        'kf-b1',
        'event-stream',
        475,
        95,
        195,
        78,
        'Kafka Broker 1 (Leader)',
        'Partitions P0, P1 • Pagecache',
        'sla',
      ),
      el(
        'kf-b2',
        'event-stream',
        475,
        235,
        195,
        78,
        'Kafka Broker 2 (ISR)',
        'In-Sync Replica • acks=all',
        'info',
      ),
      el('kf-schema', 'server', 280, 265, 160, 74, 'Avro/Protobuf Registry'),
      el('kf-dlq', 'queue', 475, 385, 195, 72, 'Retry & Dead-Letter Topic'),
      el('kf-tier', 'blob-storage', 475, 505, 195, 76, 'Tiered S3 Cold Log Store'),
      el(
        'kf-flink',
        'stream-processor',
        745,
        95,
        205,
        82,
        'Apache Flink Stateful Job',
        'Exactly-once window joins',
        'sla',
      ),
      el('kf-worker', 'worker', 745, 235, 205, 78, 'Consumer Group Fleet'),
      el('kf-search', 'search-engine', 745, 370, 205, 78, 'Elasticsearch Sink'),
      el('kf-dw', 'data-warehouse', 745, 500, 205, 82, 'ClickHouse / Iceberg Sink'),
    ],
    strokes: [
      arrow([210, 144], [475, 134], '#10b981'),
      arrow([210, 303], [475, 150], '#ea580c'),
      arrow([210, 464], [475, 274], '#0d9488'),
      arrow([440, 134], [475, 134], '#0284c7'),
      arrow([440, 302], [475, 260], '#6366f1'),
      arrow([572, 173], [572, 235], '#d97706'),
      arrow([572, 313], [572, 385], '#f59e0b'),
      arrow([572, 457], [572, 505], '#ea580c'),
      arrow([670, 134], [745, 136], '#f97316'),
      arrow([670, 265], [745, 274], '#d97706'),
      arrow([847, 177], [847, 370], '#ca8a04'),
      arrow([847, 313], [847, 500], '#1d4ed8'),
    ],
  },
  {
    id: 'chatgpt-serving',
    name: 'ChatGPT / LLM Serving Platform',
    subtitle: 'SSE Token Streaming, KV-Cache Prefix Router, Guardrails & Tool Agent',
    category: 'AI & Data',
    description:
      'High-throughput multi-turn LLM inference architecture featuring prefix-aware KV-cache routing, continuous batching (vLLM), safety guardrails, and autonomous tool execution.',
    accentColor: '#9333ea',
    keyMetrics: '100M WAU • <250ms TTFT • 80 tok/s Decode • Prefix KV-Cache Affinity',
    requirements: [
      'Stream generated tokens over SSE/WebSockets with <250ms Time-To-First-Token (TTFT)',
      'Route multi-turn conversation turns to GPU pods holding warm PagedAttention KV-cache prefixes',
      'Enforce input/output safety guardrails, token-per-minute (TPM) quotas, and sandboxed tool calling',
    ],
    tradeoffs: [
      'Prefix-aware consistent hashing reuses system/conversation KV cache across turns, cutting prefill GPU compute by 70%',
      'Disaggregated Prefill (compute-bound) vs. Decode (memory-bandwidth-bound) GPU pools maximize H100 utilization',
      'Async Kafka write-behind persists conversation turns without blocking live token streaming',
    ],
    elements: [
      el('cg-zone-edge', 'zone-box', 20, 24, 215, 595, 'Clients & Safety Edge'),
      el('cg-zone-orch', 'zone-box', 255, 24, 440, 595, 'Agent Router & Guardrails'),
      el('cg-zone-gpu', 'zone-box', 715, 24, 265, 595, 'GPU Inference & Memory'),
      el('cg-client', 'client', 45, 100, 165, 78, 'Web / Mobile Chat UI'),
      el(
        'cg-limiter',
        'rate-limiter',
        45,
        260,
        165,
        74,
        'TPM / RPM Token Limiter',
        'Token-based leaky bucket',
        'sla',
      ),
      el('cg-apigw', 'api-gateway', 45, 425, 165, 78, 'SSE Streaming Gateway'),
      el(
        'cg-guard',
        'circuit-breaker',
        280,
        100,
        160,
        76,
        'Safety & PII Guardrail',
        'Prompt injection & moderation',
        'security',
      ),
      el(
        'cg-agent',
        'ai-agent',
        475,
        100,
        195,
        80,
        'Agent & Tool Orchestrator',
        'Function calling + ReAct loop',
        'info',
      ),
      el(
        'cg-router',
        'load-balancer',
        475,
        245,
        195,
        78,
        'KV-Cache Prefix Router',
        'Radix-tree prefix affinity',
        'sla',
      ),
      el('cg-tools', 'serverless', 280, 260, 160, 76, 'Code / Web Tool Sandbox'),
      el('cg-kafka', 'event-stream', 475, 425, 195, 72, 'Conversation Turn Stream'),
      el(
        'cg-kv',
        'cache',
        745,
        85,
        205,
        80,
        'Distributed KV-Cache Pool',
        'PagedAttention RDMA cache',
        'sla',
      ),
      el(
        'cg-gpu',
        'ml-service',
        745,
        225,
        205,
        92,
        'vLLM H100 GPU Cluster',
        'Continuous batching + FP8',
        'sla',
      ),
      el('cg-vec', 'vector-db', 745, 370, 205, 80, 'Episodic User Memory DB'),
      el('cg-db', 'nosql-db', 745, 500, 205, 82, 'Chat History Cassandra'),
    ],
    strokes: [
      arrow([127, 178], [127, 260], '#0284c7'),
      arrow([127, 334], [127, 425], '#f43f5e'),
      arrow([210, 464], [280, 138], '#4f46e5'),
      arrow([440, 138], [475, 138], '#e11d48'),
      arrow([475, 160], [440, 298], '#9333ea'),
      arrow([572, 180], [572, 245], '#9333ea'),
      arrow([670, 265], [745, 125], '#f43f5e'),
      arrow([670, 284], [745, 271], '#a855f7'),
      arrow([670, 140], [745, 410], '#c026d3'),
      arrow([572, 323], [572, 425], '#d97706'),
      arrow([670, 461], [745, 541], '#0d9488'),
    ],
  },
  {
    id: 'web-crawler',
    name: 'Planet-Scale Web Crawler',
    subtitle: 'Politeness URL Frontier, DNS Cache, SimHash Dedup & Inverted Indexer',
    category: 'Core Infrastructure',
    description:
      'Crawls billions of web pages per month using priority + politeness URL frontier queues, local async DNS resolution, SimHash near-duplicate detection, and distributed indexing.',
    accentColor: '#0891b2',
    keyMetrics: '10B Pages/Month • 4,000 Pages/sec • Per-Host Politeness • SimHash Dedup',
    requirements: [
      'Prioritize high-PageRank/fresh domains while strictly respecting `robots.txt` and per-host crawl delays',
      'Eliminate duplicate URLs (Bloom filter) and near-duplicate HTML content (64-bit SimHash / MinHash)',
      'Parse, extract outbound links, and build a distributed inverted index without DNS or I/O bottlenecks',
    ],
    tradeoffs: [
      'Two-stage URL Frontier: Front queues rank by priority/PageRank; Back queues route by `hostname` to enforce 1-req/sec politeness',
      'Local caching DNS resolver + connection pooling prevents public DNS throttling across 4,000 fetches/sec',
      'SimHash 64-bit fingerprint catches mirrored/boilerplate content with Hamming distance <= 3',
    ],
    elements: [
      el('wc-zone-frontier', 'zone-box', 20, 24, 235, 595, 'URL Frontier & Scheduling'),
      el('wc-zone-fetch', 'zone-box', 275, 24, 420, 595, 'Fetcher Fleet & Dedup Pipeline'),
      el('wc-zone-store', 'zone-box', 715, 24, 265, 595, 'Corpus, Checksums & Index'),
      el(
        'wc-seed',
        'queue',
        45,
        95,
        185,
        76,
        'Priority URL Front Queue',
        'Scored by PageRank & freshness',
        'info',
      ),
      el(
        'wc-polite',
        'queue',
        45,
        245,
        185,
        80,
        'Politeness Host Queues',
        '1 host -> 1 worker FIFO delay',
        'sla',
      ),
      el('wc-robots', 'cache', 45, 410, 185, 78, 'robots.txt Rules Cache'),
      el(
        'wc-fetcher',
        'worker',
        305,
        95,
        175,
        80,
        'Async HTTP Fetcher Fleet',
        '4,000 pages/s non-blocking I/O',
        'sla',
      ),
      el('wc-dns', 'dns', 505, 95, 165, 76, 'Local DNS Resolver Cache'),
      el('wc-parser', 'microservice', 305, 250, 175, 78, 'HTML Parser & Link Extractor'),
      el(
        'wc-dedup',
        'stream-processor',
        505,
        250,
        165,
        78,
        'SimHash Content Dedup',
        '64-bit fingerprint check',
        'bottleneck',
      ),
      el(
        'wc-bloom',
        'cache',
        305,
        415,
        175,
        76,
        'Visited URL Bloom Filter',
        '10B URLs in 12GB RAM bit-array',
        'sla',
      ),
      el('wc-blob', 'blob-storage', 745, 90, 205, 82, 'Raw HTML Archive (S3)'),
      el('wc-hashdb', 'nosql-db', 745, 230, 205, 80, 'SimHash & Metadata NoSQL'),
      el('wc-index', 'search-engine', 745, 370, 205, 84, 'Distributed Inverted Index'),
      el('wc-graph', 'graph-db', 745, 505, 205, 78, 'Web Link Graph Store'),
    ],
    strokes: [
      arrow([137, 171], [137, 245], '#f59e0b'),
      arrow([137, 325], [137, 410], '#f43f5e'),
      arrow([230, 285], [305, 135], '#d97706'),
      arrow([480, 135], [505, 135], '#0284c7'),
      arrow([392, 175], [392, 250], '#059669'),
      arrow([480, 289], [505, 289], '#f97316'),
      arrow([670, 265], [745, 131], '#ea580c'),
      arrow([670, 289], [745, 270], '#0d9488'),
      arrow([670, 310], [745, 412], '#ca8a04'),
      arrow([392, 328], [392, 415], '#f43f5e'),
      arrow([305, 453], [230, 135], '#f59e0b'),
      arrow([480, 315], [745, 544], '#9333ea'),
    ],
  },
  {
    id: 'notification-engine',
    name: 'Omnichannel Notification Hub',
    subtitle: 'Priority Queues, User Preference Dedup, Rate Throttling & APNs/FCM/SMS',
    category: 'Core Infrastructure',
    description:
      'Delivers billions of transactional and marketing notifications across Push (APNs/FCM), SMS (Twilio), Email (SES), and Webhooks with priority isolation and per-user frequency caps.',
    accentColor: '#ec4899',
    keyMetrics: '2B Notifs/Day • P0 OTP <500ms • Priority Queue Isolation • At-Least-Once',
    requirements: [
      'Isolate critical P0 transactional alerts (2FA OTPs, fraud alerts) from bulk marketing blasts',
      'Enforce user opt-out preferences, quiet hours, and per-user frequency caps before dispatch',
      'Handle 3rd-party provider outages via circuit breakers, exponential backoff retries, and DLQs',
    ],
    tradeoffs: [
      'Separate Kafka/SQS queues per priority tier (P0 Critical vs. P1 Social vs. P2 Marketing) prevent head-of-line blocking',
      'Redis deduplication (`event_id`) + sliding-window rate cap prevents spamming users during upstream retry storms',
      'Circuit breaker automatically fails over SMS/Email traffic between primary (Twilio/SES) and backup (Vonage/SendGrid) providers',
    ],
    elements: [
      el('nf-zone-in', 'zone-box', 20, 24, 215, 595, 'Trigger Producers'),
      el('nf-zone-core', 'zone-box', 255, 24, 440, 595, 'Validation, Dedup & Priority Queues'),
      el('nf-zone-out', 'zone-box', 715, 24, 265, 595, 'Channel Workers & Providers'),
      el('nf-svc', 'microservice', 45, 110, 165, 78, 'Auth / Billing Triggers'),
      el('nf-mkt', 'client', 45, 285, 165, 76, 'Campaign Scheduler UI'),
      el('nf-apigw', 'api-gateway', 280, 195, 150, 76, 'Notification API GW'),
      el(
        'nf-val',
        'server',
        475,
        95,
        195,
        78,
        'Pref & Dedup Validator',
        'Opt-out + quiet hours + cap',
        'sla',
      ),
      el('nf-redis', 'cache', 280, 360, 150, 78, 'Dedup & Rate Cap Cache'),
      el('nf-db', 'database', 280, 495, 150, 82, 'Templates & Device DB'),
      el(
        'nf-q-p0',
        'queue',
        475,
        235,
        195,
        68,
        'P0 OTP Critical Queue',
        'Dedicated fast-lane workers',
        'sla',
      ),
      el('nf-q-p2', 'queue', 475, 345, 195, 68, 'P2 Bulk Marketing Queue'),
      el('nf-cb', 'circuit-breaker', 475, 475, 195, 74, 'Provider Failover Breaker'),
      el('nf-push', 'notification', 745, 90, 205, 80, 'APNs / FCM Push Fleet'),
      el('nf-sms', 'notification', 745, 225, 205, 80, 'SMS Gateway (Twilio/Backup)'),
      el('nf-email', 'worker', 745, 360, 205, 80, 'Email & Webhook Workers'),
      el('nf-obs', 'observability', 745, 495, 205, 82, 'Delivery Receipt & DLQ Tracker'),
    ],
    strokes: [
      arrow([210, 149], [280, 220], '#10b981'),
      arrow([210, 323], [280, 245], '#0284c7'),
      arrow([430, 225], [475, 134], '#4f46e5'),
      arrow([475, 155], [430, 399], '#f43f5e'),
      arrow([475, 165], [430, 536], '#3b82f6'),
      arrow([572, 173], [572, 235], '#f59e0b'),
      arrow([572, 303], [572, 345], '#f59e0b'),
      arrow([670, 269], [745, 130], '#ec4899'),
      arrow([670, 379], [745, 400], '#d97706'),
      arrow([572, 413], [572, 475], '#e11d48'),
      arrow([670, 512], [745, 265], '#ec4899'),
      arrow([847, 440], [847, 495], '#14b8a6'),
    ],
  },
  {
    id: 'metrics-alerting',
    name: 'Datadog Metrics & Alerting',
    subtitle: 'High-Ingest Telemetry Collector, Flink Downsampling & TSDB Alert Engine',
    category: 'AI & Data',
    description:
      'Ingests tens of millions of time-series metrics and OpenTelemetry spans per second, performing real-time stream rollups, Gorilla-compressed TSDB storage, and anomaly alerting.',
    accentColor: '#14b8a6',
    keyMetrics: '50M points/sec • 12:1 Gorilla Compression • 1s/1m/1h Rollups • <5s Alert Eval',
    requirements: [
      'Ingest 50M+ metric data points/sec from fleet agents with batch compression and backpressure shedding',
      'Compute streaming 10s/1m/1h aggregations (p50, p95, p99) and store in time-partitioned TSDB blocks',
      'Evaluate thousands of threshold and anomaly alert rules every 10 seconds with deduplicated paging',
    ],
    tradeoffs: [
      'Write-heavy metric firehose buffered in Kafka + in-memory Gorilla/XOR time-series compression (1.37 bytes/point)',
      'Pre-aggregated stream rollups in Flink prevent dashboard queries from scanning billions of raw 1-second samples',
      'Consistent-hashed Alert Evaluators query hot in-memory TSDB head blocks instead of cold object storage',
    ],
    elements: [
      el('dd-zone-agents', 'zone-box', 20, 24, 215, 595, 'Fleet Agents & OTel SDKs'),
      el('dd-zone-stream', 'zone-box', 255, 24, 440, 595, 'Ingestion, Rollup & Alert Eval'),
      el('dd-zone-tsdb', 'zone-box', 715, 24, 265, 595, 'Hot TSDB, Cold Store & Pager'),
      el('dd-agent', 'container', 45, 100, 165, 78, 'K8s DaemonSet OTel Agent'),
      el('dd-dash', 'client', 45, 385, 165, 78, 'Live SRE Dashboard UI'),
      el('dd-lb', 'load-balancer', 280, 100, 150, 76, 'gRPC Ingest Load Balancer'),
      el(
        'dd-ingest',
        'microservice',
        475,
        95,
        195,
        76,
        'Metrics Collector Svc',
        'Tag validation + batching',
        'info',
      ),
      el('dd-kafka', 'event-stream', 475, 220, 195, 72, 'Kafka Telemetry Partition'),
      el(
        'dd-flink',
        'stream-processor',
        475,
        340,
        195,
        76,
        'Flink Rollup Aggregator',
        '1m / 1h p99 window rollups',
        'sla',
      ),
      el('dd-query', 'server', 280, 385, 150, 78, 'Query Federation Svc'),
      el(
        'dd-alert',
        'worker',
        475,
        475,
        195,
        78,
        'Alert Rule Evaluator',
        'Sliding window threshold check',
        'sla',
      ),
      el(
        'dd-tsdb',
        'timeseries-db',
        745,
        85,
        205,
        88,
        'Gorilla In-Memory TSDB',
        'XOR float + delta-of-delta time',
        'sla',
      ),
      el('dd-cache', 'cache', 745, 230, 205, 76, 'Query Result Cache'),
      el('dd-cold', 'blob-storage', 745, 360, 205, 82, 'S3 Parquet Long-Term Blocks'),
      el('dd-page', 'notification', 745, 495, 205, 80, 'PagerDuty / Slack Incident'),
    ],
    strokes: [
      arrow([210, 139], [280, 138], '#0284c7'),
      arrow([430, 138], [475, 133], '#6366f1'),
      arrow([572, 171], [572, 220], '#d97706'),
      arrow([572, 292], [572, 340], '#f97316'),
      arrow([670, 256], [745, 129], '#0891b2'),
      arrow([670, 378], [745, 150], '#0891b2'),
      arrow([670, 390], [745, 401], '#ea580c'),
      arrow([210, 424], [280, 424], '#0284c7'),
      arrow([430, 410], [745, 268], '#f43f5e'),
      arrow([430, 424], [745, 145], '#0891b2'),
      arrow([572, 416], [572, 475], '#14b8a6'),
      arrow([670, 514], [745, 535], '#ec4899'),
    ],
  },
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
