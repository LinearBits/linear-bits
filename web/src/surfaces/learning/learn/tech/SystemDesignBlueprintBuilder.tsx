import { useMemo, useState } from 'react';
import { CheckIcon, ClockIcon, CopyIcon, FileCode2Icon, RotateCcwIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { openQuickScratch } from '@/store/learn/quickScratchStore';
import { createScratch } from '@/store/persistence/multiScratchStore';

type ConsistencyStance = 'cp' | 'ap' | 'hybrid';

interface BlueprintDraft {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly stance: ConsistencyStance;
  readonly functionalReqs: string;
  readonly nonFunctionalReqs: string;
  readonly apiEndpoints: string;
  readonly dataModel: string;
  readonly highLevelComponents: string;
  readonly scalingAndFailures: string;
}

const BLUEPRINT_TEMPLATES: readonly BlueprintDraft[] = [
  {
    id: 'rate-limiter',
    name: 'Distributed Rate Limiter',
    title: 'Global API Rate Limiter (Token Bucket / Sliding Window)',
    stance: 'ap',
    functionalReqs:
      '- Throttle requests per API key, IP, or route tier\n- Return HTTP 429 with Retry-After and remaining quota headers\n- Support dynamic rule updates without gateway restart',
    nonFunctionalReqs:
      '- Sub-5ms p99 overhead on the hot path\n- Fail-open on cache outage so traffic is not blackholed\n- 99.99% availability across multi-region edges',
    apiEndpoints:
      'POST /internal/v1/ratelimit/check { key, route, cost } -> { allowed, remaining, resetAt }\nPUT  /admin/v1/rules/{ruleId} { limit, windowSec, burst }',
    dataModel:
      'Redis Hash/Lua key: rl:{tenant}:{route}:{bucket} -> { tokens, lastRefillMs } with TTL = 2 * windowSec\nPostgres rules table replicated to edge config cache',
    highLevelComponents:
      'API Gateway Middleware -> Regional Redis Cluster (atomic Lua token bucket) -> Async Metrics Pipeline (Kafka -> ClickHouse) -> Control Plane Rule Store',
    scalingAndFailures:
      '- Hot key mitigation: local in-memory L1 token lease (sync every 500ms) for viral tenants\n- Race condition fix: single-script Redis Lua check-and-decrement\n- Redis shard failover: circuit breaker fails open with local fallback limiter',
  },
  {
    id: 'url-shortener',
    name: 'Global URL Shortener',
    title: 'High-Throughput URL Shortener & Analytics',
    stance: 'ap',
    functionalReqs:
      '- Generate collision-free short alias (7-char Base62) for long URL\n- 301/302 redirect short code to target URL\n- Optional custom alias, expiration TTL, and click counts',
    nonFunctionalReqs:
      '- 100:1 read/write ratio, < 20ms p99 redirect globally\n- 5-year link retention, zero lost created links\n- Abuse/malware URL screening on creation',
    apiEndpoints:
      'POST /v1/urls { longUrl, customAlias?, expiresAt? } -> { shortCode, shortUrl }\nGET  /{shortCode} -> 302 Location: <longUrl>',
    dataModel:
      'urls(short_code PK, long_url, user_id, created_at, expires_at) sharded by hash(short_code)\nRange-allocated snowflake/KGS IDs encoded in Base62',
    highLevelComponents:
      'CDN / Edge Redirect Cache -> Stateless Redirect Fleet -> Redis Cluster (80/20 hot links) -> Sharded Postgres / DynamoDB -> Kafka Click-Event Stream',
    scalingAndFailures:
      '- Prevent DB thundering herd on unknown codes: Bloom filter + negative cache (60s TTL)\n- 301 vs 302 trade-off: 302 preserves click analytics; 301 minimizes server load\n- Counter generator SPOF: pre-allocated ZooKeeper/etcd numeric ranges per app node',
  },
  {
    id: 'realtime-chat',
    name: 'Real-Time Chat Service',
    title: 'Multi-Device 1:1 & Group Chat Platform',
    stance: 'cp',
    functionalReqs:
      '- 1:1 and group messaging (up to 500 members) with ordered history\n- Delivery / read receipts and online presence indicators\n- Multi-device sync and offline push notifications',
    nonFunctionalReqs:
      '- < 150ms p99 end-to-end delivery within region\n- Strictly monotonic per-conversation ordering\n- Zero dropped messages once acknowledged by server',
    apiEndpoints:
      'WSS  /v1/stream (frames: send_msg, ack, typing, presence)\nGET  /v1/conversations/{id}/messages?beforeSeq=&limit=50',
    dataModel:
      'messages(conversation_id PK, seq_id CLUSTERING, sender_id, body, created_at) in Cassandra / ScyllaDB\nconversation_members(conversation_id, user_id, last_read_seq)',
    highLevelComponents:
      'L4 Load Balancer -> Stateful WebSocket Gateways -> Session Registry (Redis) -> Message Router & Sequencer -> Wide-Column Store + Push Fanout Worker',
    scalingAndFailures:
      '- Ordering: per-conversation Snowflake/monotonic sequence generator\n- Connection storms on gateway deploy: jittered exponential reconnect backoff\n- Presence fan-out: heartbeat TTL in Redis + lazy pull on chat open',
  },
  {
    id: 'social-feed',
    name: 'Social News Feed',
    title: 'Hybrid Fan-Out Social Timeline Service',
    stance: 'ap',
    functionalReqs:
      '- Publish text/media posts to followers\n- Fetch ranked home timeline paginated by cursor\n- Support follow/unfollow and post deletion propagation',
    nonFunctionalReqs:
      '- < 200ms p99 timeline read at 50K+ peak QPS\n- Eventual visibility within 5s for celebrity accounts\n- Graceful degradation if ranking ML service times out',
    apiEndpoints:
      'POST /v1/posts { authorId, text, mediaIds[] } -> { postId }\nGET  /v1/timeline/home?cursor=&limit=30 -> { items[], nextCursor }',
    dataModel:
      'posts(post_id PK, author_id, payload, created_at)\nfollows(follower_id, followee_id)\nRedis Sorted Set per user: feed:{userId} -> postIds scored by timestamp',
    highLevelComponents:
      'Post Service -> Kafka Event Bus -> Fan-Out Workers (push for normal users) + Celebrity Merge-on-Read -> Timeline Hydrator + Ranking Service -> CDN Media',
    scalingAndFailures:
      '- Celebrity problem (>100k followers): hybrid fan-out — skip write fan-out and merge celebrity posts at read time\n- Cache cold start for inactive users: hydrate lazily from DB on login\n- Ranking fallback: serve reverse-chronological precomputed feed if ML p99 spikes',
  },
];

const PACING_PHASES = [
  { window: '0–5m', title: 'Clarify Scope', cue: 'Confirm users, scale, and out-of-scope items.' },
  { window: '5–12m', title: 'API & Math', cue: 'Sketch 2–3 core endpoints + QPS & storage.' },
  { window: '12–28m', title: 'High-Level', cue: 'Draw read/write paths end-to-end cleanly.' },
  { window: '28–40m', title: 'Deep Dive', cue: 'Partitioning, caching, hot keys, consistency.' },
  { window: '40–45m', title: 'Failure Modes', cue: 'Name SPOFs, backpressure, and observability.' },
] as const;

const STANCE_LABELS: Record<ConsistencyStance, string> = {
  cp: 'Strong Consistency (CP)',
  ap: 'High Availability & Eventual (AP)',
  hybrid: 'Hybrid (CP writes, AP reads)',
};

function formatBlueprintMarkdown(draft: BlueprintDraft): string {
  return [
    `# System Design Blueprint — ${draft.title}`,
    '',
    `> **Consistency / Availability Stance:** ${STANCE_LABELS[draft.stance]}`,
    '',
    '## 1. Functional Requirements',
    draft.functionalReqs.trim(),
    '',
    '## 2. Non-Functional SLAs & Constraints',
    draft.nonFunctionalReqs.trim(),
    '',
    '## 3. Core API Contract',
    '```http',
    draft.apiEndpoints.trim(),
    '```',
    '',
    '## 4. Data Model & Partitioning',
    draft.dataModel.trim(),
    '',
    '## 5. High-Level Architecture',
    draft.highLevelComponents.trim(),
    '',
    '## 6. Bottlenecks, Scaling & Failure Modes',
    draft.scalingAndFailures.trim(),
  ].join('\n');
}

export function SystemDesignBlueprintBuilder({
  onCopyText,
  copied,
}: {
  onCopyText: (text: string) => void;
  copied: boolean;
}) {
  const runtime = useAppRuntime();
  const initialTemplate = BLUEPRINT_TEMPLATES[0]!;
  const [templateId, setTemplateId] = useState(initialTemplate.id);
  const [draft, setDraft] = useState<BlueprintDraft>(initialTemplate);
  const [activePhase, setActivePhase] = useState(0);

  const markdown = useMemo(() => formatBlueprintMarkdown(draft), [draft]);

  const selectTemplate = (tpl: BlueprintDraft) => {
    setTemplateId(tpl.id);
    setDraft(tpl);
  };

  const updateField = <K extends keyof BlueprintDraft>(key: K, value: BlueprintDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleOpenInScratch = () => {
    const scratch = createScratch({
      title: `Design: ${draft.title.slice(0, 48)}`,
      type: 'markdown',
      content: markdown,
      tags: ['system-design', 'blueprint', draft.id],
    });
    openQuickScratch({ scratchId: scratch.id }, runtime);
  };

  return (
    <div className="space-y-5" data-testid="system-design-blueprint-builder">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">
            45-Minute System Design Blueprint Worksheet
          </h2>
          <p className="mt-0.5 text-xs text-ink3">
            Structure requirements, APIs, partitioning, and failure modes like a Staff interview
            loop—then export or continue in Quick Scratch.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              const tpl = BLUEPRINT_TEMPLATES.find((t) => t.id === templateId) ?? initialTemplate;
              setDraft(tpl);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 py-1.5 text-xs font-medium text-ink2 transition-colors hover:border-accent/60 hover:text-ink active:scale-[0.98]"
          >
            <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden />
            Reset
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={handleOpenInScratch}
            className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent/60 active:scale-[0.98]"
          >
            <FileCode2Icon className="h-3.5 w-3.5 text-accent" aria-hidden />
            Open in Scratch
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => onCopyText(markdown)}
            className="inline-flex items-center gap-1.5 rounded-md border border-accent/50 bg-accent-bg px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/15 active:scale-[0.98]"
          >
            {copied ? (
              <CheckIcon className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <CopyIcon className="h-3.5 w-3.5" aria-hidden />
            )}
            {copied ? 'Copied Blueprint' : 'Copy Blueprint'}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Design prompts">
        {BLUEPRINT_TEMPLATES.map((tpl) => {
          const active = tpl.id === templateId;
          return (
            <button
              tabIndex={0}
              key={tpl.id}
              type="button"
              aria-pressed={active}
              onClick={() => selectTemplate(tpl)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors active:scale-[0.98] ${
                active
                  ? 'border-accent bg-accent-bg text-accent'
                  : 'border-edge bg-panel text-ink2 hover:border-accent/50 hover:text-ink'
              }`}
            >
              {tpl.name}
            </button>
          );
        })}
      </div>

      <div className="rounded-lg border border-edge bg-panel p-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <ClockIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
          45-Minute Interview Pacing Guide
        </div>
        <div className="mt-2 grid gap-1.5 sm:grid-cols-5">
          {PACING_PHASES.map((phase, idx) => {
            const active = activePhase === idx;
            return (
              <button
                tabIndex={0}
                key={phase.window}
                type="button"
                aria-pressed={active}
                onClick={() => setActivePhase(idx)}
                className={`rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
                  active
                    ? 'border-accent bg-accent-bg text-ink'
                    : 'border-edge bg-panel2 text-ink2 hover:border-accent/40'
                }`}
              >
                <span className="block font-mono font-semibold tabular-nums text-accent">
                  {phase.window}
                </span>
                <span className="block font-semibold text-ink">{phase.title}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-ink2">
          <span className="font-semibold text-ink">Focus cue: </span>
          {PACING_PHASES[activePhase]!.cue}
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="block rounded-lg border border-edge bg-panel p-3 text-xs">
          <span className="font-semibold text-ink">Design Title</span>
          <input
            type="text"
            value={draft.title}
            onChange={(event) => updateField('title', event.target.value)}
            className="mt-1.5 block w-full rounded border border-edge bg-panel2 px-2.5 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
          />
        </label>

        <div className="rounded-lg border border-edge bg-panel p-3 text-xs">
          <span className="block font-semibold text-ink">CAP & Consistency Trade-Off</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="CAP trade-off">
            {(['cp', 'ap', 'hybrid'] as const).map((stance) => {
              const active = draft.stance === stance;
              return (
                <button
                  tabIndex={0}
                  key={stance}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateField('stance', stance)}
                  className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-accent bg-accent-bg text-accent'
                      : 'border-edge bg-panel2 text-ink2 hover:text-ink'
                  }`}
                >
                  {STANCE_LABELS[stance]}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block rounded-lg border border-edge bg-panel p-3 text-xs">
          <span className="font-semibold text-ink">1. Functional Requirements</span>
          <textarea
            rows={4}
            value={draft.functionalReqs}
            onChange={(event) => updateField('functionalReqs', event.target.value)}
            className="mt-1.5 block w-full rounded border border-edge bg-panel2 px-2.5 py-1.5 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
          />
        </label>

        <label className="block rounded-lg border border-edge bg-panel p-3 text-xs">
          <span className="font-semibold text-ink">2. Non-Functional SLAs</span>
          <textarea
            rows={4}
            value={draft.nonFunctionalReqs}
            onChange={(event) => updateField('nonFunctionalReqs', event.target.value)}
            className="mt-1.5 block w-full rounded border border-edge bg-panel2 px-2.5 py-1.5 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
          />
        </label>

        <label className="block rounded-lg border border-edge bg-panel p-3 text-xs">
          <span className="font-semibold text-ink">3. Core API Contract</span>
          <textarea
            rows={3}
            value={draft.apiEndpoints}
            onChange={(event) => updateField('apiEndpoints', event.target.value)}
            className="mt-1.5 block w-full rounded border border-edge bg-panel2 px-2.5 py-1.5 font-mono text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
          />
        </label>

        <label className="block rounded-lg border border-edge bg-panel p-3 text-xs">
          <span className="font-semibold text-ink">4. Data Model & Partitioning</span>
          <textarea
            rows={3}
            value={draft.dataModel}
            onChange={(event) => updateField('dataModel', event.target.value)}
            className="mt-1.5 block w-full rounded border border-edge bg-panel2 px-2.5 py-1.5 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
          />
        </label>

        <label className="block rounded-lg border border-edge bg-panel p-3 text-xs md:col-span-2">
          <span className="font-semibold text-ink">5. High-Level Components & Request Flow</span>
          <textarea
            rows={2}
            value={draft.highLevelComponents}
            onChange={(event) => updateField('highLevelComponents', event.target.value)}
            className="mt-1.5 block w-full rounded border border-edge bg-panel2 px-2.5 py-1.5 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
          />
        </label>

        <label className="block rounded-lg border border-edge bg-panel p-3 text-xs md:col-span-2">
          <span className="font-semibold text-ink">6. Bottlenecks, Scaling & Failure Modes</span>
          <textarea
            rows={3}
            value={draft.scalingAndFailures}
            onChange={(event) => updateField('scalingAndFailures', event.target.value)}
            className="mt-1.5 block w-full rounded border border-edge bg-panel2 px-2.5 py-1.5 text-xs leading-relaxed text-ink focus:border-accent focus:outline-none"
          />
        </label>
      </div>
    </div>
  );
}
