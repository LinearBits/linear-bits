import {
  LEARNING_CONTRACT_VERSION,
  type LearningEvent,
  type LearningEventSource,
  type RecommendationFeedback,
} from '@linearbits/shared/api/learningContracts';
import { syncFailure, type SyncResult } from '@/lib/network/syncResult';
import { safeSessionStorage } from '@/lib/persistence/safeStorage';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { pushAttempts, type AttemptRow } from '@/platform/api/learningApi';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { isSyncActive } from '@/store/persistence/sync/syncSession';
import { resetSyncStatus, setSyncStatus } from '@/store/persistence/sync/syncStatus';
import { onPageHidden } from '@/lib/utils/onPageHidden';
import { emitPlatformEvent } from '@/lib/extensions/events';
import { readStorageText, writeStorageText } from './storage';
import { canonicalItemId } from '@/lib/content/itemAliases';

/** Status-badge key: this queue is not one of the sync-engine stores
 * `allSyncs()` tracks, so it must report into the shared badge itself. Before
 * this, a batch this module dropped as poison (audit item 19) was invisible
 * everywhere except a deduped crash report — the existing "sync failed"
 * signal other stores already surface never fired for it. */
const SYNC_STATUS_STORE = 'learning-events';

const QUEUE_VERSION = 1;
const MAX_QUEUE_SIZE = 1000;
const BATCH_SIZE = 100;
const MAX_RETRY_MS = 60_000;
/**
 * A row the server keeps answering `locked` is paywalled, not unlucky: after a
 * few tries it waits this long between sends instead of re-POSTing every minute
 * for as long as the tab stays open.
 */
const LOCKED_BACKOFF_ATTEMPTS = 5;
const LOCKED_PARK_MS = 30 * 60_000;
const SESSION_KEY = STORAGE_KEYS.LEARNING_SESSION;
const DEFAULT_SCOPE = 'guest';

/** True while the queue is bound to a signed-in profile rather than the guest scope. */
export function learningEventQueueIsAccountScope(): boolean {
  return queueScope !== DEFAULT_SCOPE;
}

interface QueuedLearningEvent {
  event: LearningEvent;
  attempts: number;
  nextAttemptAt: number;
}

interface LearningEventQueueState {
  version: typeof QUEUE_VERSION;
  events: QueuedLearningEvent[];
}

export interface LearningEventFlushResult {
  sent: number;
  remaining: number;
  retryAt?: number;
  /** True when the backend rejected the write as unauthorized/forbidden. */
  paused?: boolean;
}

/** The batch was sent and not taken (offline, 5xx, auth): it is still queued. */
type FlushOutcome = LearningEventFlushResult & { failed?: true };

type FlushOptions = {
  now?: number;
  send?: AttemptSender;
  force?: boolean;
  /** Send these events whatever their backoff (a sign-out drain). */
  only?: ReadonlySet<string>;
};

export type NewLearningEvent = Omit<
  LearningEvent,
  'contractVersion' | 'eventId' | 'occurredAt' | 'correct'
> & {
  eventId?: string;
  occurredAt?: string;
  /** Omit ⇒ false (recommendation impressions, reflections, etc.). */
  correct?: boolean;
};

type AttemptSender = (attempts: AttemptRow[]) => Promise<boolean | SyncResult>;

const VALID_SOURCES = new Set<LearningEventSource>([
  'lesson',
  'practice',
  'quiz',
  'run',
  'reflect',
  'review',
  'checkpoint',
  'recommendation',
]);
const VALID_RECOMMENDATION_FEEDBACK = new Set<RecommendationFeedback>([
  'helpful',
  'not_helpful',
  'too_easy',
  'too_hard',
]);
const VALID_RECOMMENDATION_ACTIONS = new Set(['impression', 'started', 'dismissed', 'feedback']);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Active queue scope (profile id). Defaults to guest until auth binds a user. */
let queueScope = DEFAULT_SCOPE;

function normalizeScope(scope: string | null | undefined): string {
  const trimmed = typeof scope === 'string' ? scope.trim() : '';
  return trimmed || DEFAULT_SCOPE;
}

/**
 * Bind the offline queue to a profile id. Call on session resolve / account switch.
 * Does not clear the previous scope — use `clearLearningEventQueue` first when the
 * prior account must not retain events on this device.
 */
export function setLearningEventQueueScope(scope: string | null | undefined): void {
  queueScope = normalizeScope(scope);
}

/** Current queue storage scope (for tests / diagnostics). */
export function learningEventQueueScope(): string {
  return queueScope;
}

/**
 * Move queued events from one scope into another (guest → signed-in migration).
 * Dedupes by eventId; destination wins on collision.
 */
export function transferLearningEventQueue(
  fromScope: string | null | undefined,
  toScope: string | null | undefined,
): void {
  const from = normalizeScope(fromScope);
  const to = normalizeScope(toScope);
  if (from === to) {
    queueScope = to;
    return;
  }
  const fromEvents = readQueueAt(from).events;
  const toState = readQueueAt(to);
  const seen = new Set(toState.events.map((entry) => entry.event.eventId));
  for (const entry of fromEvents) {
    if (seen.has(entry.event.eventId)) continue;
    toState.events.push(entry);
    seen.add(entry.event.eventId);
  }
  writeQueueAt(to, toState.events);
  // Only drop the source once the destination write is confirmed on disk. A quota
  // Verify what actually landed in storage rather than memory: a quota
  // or security failure inside writeStorageText is swallowed by design, so clearing
  // unconditionally threw away the guest's queued events when nothing had landed.
  const landed = new Set(
    parseQueueRaw(readStorageText(STORAGE_KEYS.LEARNING_EVENTS(to))).map(
      (entry) => entry.event.eventId,
    ),
  );
  const expected = toState.events.slice(-MAX_QUEUE_SIZE); // writeQueueAt caps the tail
  if (expected.every((entry) => landed.has(entry.event.eventId))) writeQueueAt(from, []);
  queueScope = to;
}

/** Empty the queue for the active scope (sign-out / account switch). */
export function clearLearningEventQueue(): void {
  writeQueue([]);
  authPaused = false;
  resetSyncStatus(SYNC_STATUS_STORE); // do not leak the previous account's badge
  if (replayTimer) {
    clearTimeout(replayTimer);
    replayTimer = undefined;
  }
}

function uuidFromBytes(bytes: Uint8Array): string {
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex
    .slice(6, 8)
    .join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10).join('')}`;
}

function hash32(value: string, seed: number): number {
  let hash = seed >>> 0;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function stableLearningEventId(key: string): string {
  const normalized = key.trim();
  const bytes = new Uint8Array(16);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, hash32(normalized, 0x811c9dc5));
  view.setUint32(4, hash32(normalized, 0x9e3779b1));
  view.setUint32(8, hash32(normalized, 0x85ebca77));
  view.setUint32(12, hash32(normalized, 0xc2b2ae3d));
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  return uuidFromBytes(bytes);
}

function localId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  return uuidFromBytes(bytes);
}

function optionalFinite(value: unknown, min: number, max: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : undefined;
}

function optionalInteger(value: unknown, min: number, max: number): number | undefined {
  const finite = optionalFinite(value, min, max);
  return finite !== undefined && Number.isInteger(finite) ? finite : undefined;
}

function canonicalEvent(value: unknown): LearningEvent | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as Partial<LearningEvent>;
  if (
    candidate.contractVersion !== LEARNING_CONTRACT_VERSION ||
    typeof candidate.eventId !== 'string' ||
    !UUID_PATTERN.test(candidate.eventId.trim()) ||
    typeof candidate.sessionId !== 'string' ||
    !candidate.sessionId.trim() ||
    typeof candidate.occurredAt !== 'string' ||
    !Number.isFinite(Date.parse(candidate.occurredAt)) ||
    typeof candidate.itemId !== 'string' ||
    !candidate.itemId.trim() ||
    !Array.isArray(candidate.skillIds) ||
    candidate.skillIds.length > 50 ||
    candidate.skillIds.some((id) => typeof id !== 'string' || !id.trim() || id.length > 200) ||
    !candidate.source ||
    !VALID_SOURCES.has(candidate.source) ||
    typeof candidate.contentVersion !== 'string' ||
    !candidate.contentVersion.trim() ||
    typeof candidate.policyVersion !== 'string' ||
    !candidate.policyVersion.trim()
  ) {
    return null;
  }

  const event: LearningEvent = {
    contractVersion: LEARNING_CONTRACT_VERSION,
    eventId: candidate.eventId.trim(),
    sessionId: candidate.sessionId.trim(),
    occurredAt: new Date(candidate.occurredAt).toISOString(),
    itemId: canonicalItemId(candidate.itemId.trim()),
    skillIds: [...new Set(candidate.skillIds.map((id) => id.trim()))],
    source: candidate.source,
    contentVersion: candidate.contentVersion.trim(),
    policyVersion: candidate.policyVersion.trim(),
    // Server requires correct on learning_event attempts. Missing means
    // non-success (recommendation impressions, reflections, etc.).
    correct: candidate.correct === true,
  };
  const scorePct = optionalFinite(candidate.scorePct, 0, 100);
  if (scorePct !== undefined) event.scorePct = scorePct;
  const durationMs = optionalInteger(candidate.durationMs, 0, 24 * 60 * 60 * 1000);
  if (durationMs !== undefined) event.durationMs = durationMs;
  const confidence = optionalInteger(candidate.confidence, 1, 5);
  if (confidence !== undefined) event.confidence = confidence as 1 | 2 | 3 | 4 | 5;
  const hintCount = optionalInteger(candidate.hintCount, 0, 100);
  if (hintCount !== undefined) event.hintCount = hintCount;
  const hintLevelReached = optionalInteger(candidate.hintLevelReached, 0, 3);
  if (hintLevelReached !== undefined) event.hintLevelReached = hintLevelReached;
  const testRunCount = optionalInteger(candidate.testRunCount, 0, 10_000);
  if (testRunCount !== undefined) event.testRunCount = testRunCount;
  const idleMs = optionalInteger(candidate.idleMs, 0, 24 * 60 * 60 * 1000);
  if (idleMs !== undefined) event.idleMs = idleMs;
  if (typeof candidate.recommendationId === 'string' && candidate.recommendationId.trim()) {
    event.recommendationId = candidate.recommendationId.trim();
  }
  if (
    typeof candidate.recommendationAction === 'string' &&
    VALID_RECOMMENDATION_ACTIONS.has(candidate.recommendationAction)
  ) {
    event.recommendationAction = candidate.recommendationAction;
  }
  if (
    typeof candidate.recommendationFeedback === 'string' &&
    VALID_RECOMMENDATION_FEEDBACK.has(candidate.recommendationFeedback as RecommendationFeedback)
  ) {
    event.recommendationFeedback = candidate.recommendationFeedback as RecommendationFeedback;
  }
  return event;
}

function isQueueState(value: unknown): value is LearningEventQueueState {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as LearningEventQueueState).version === QUEUE_VERSION &&
    Array.isArray((value as LearningEventQueueState).events)
  );
}

function parseQueueEvents(raw: LearningEventQueueState): QueuedLearningEvent[] {
  return raw.events
    .map((entry) => {
      if (typeof entry !== 'object' || entry === null) return null;
      const event = canonicalEvent(entry.event);
      if (!event) return null;
      return {
        event,
        attempts: optionalFinite(entry.attempts, 0, 1000) ?? 0,
        nextAttemptAt: optionalFinite(entry.nextAttemptAt, 0, Number.MAX_SAFE_INTEGER) ?? 0,
      };
    })
    .filter((entry): entry is QueuedLearningEvent => entry !== null);
}

function parseQueueRaw(raw: string | null): QueuedLearningEvent[] {
  if (raw == null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return isQueueState(parsed) ? parseQueueEvents(parsed) : [];
  } catch {
    return [];
  }
}

/**
 * The parsed queue, keyed on the raw storage string it came from. Every enqueue
 * used to re-parse and re-validate up to 1000 entries; comparing the raw string
 * first tells us whether anyone (this tab's own write included) changed it,
 * without parsing. A write refreshes the memo with the bytes it sent, so a
 * failed write is caught by the next read seeing different bytes in storage.
 */
let parsedQueue: { scope: string; raw: string | null; events: QueuedLearningEvent[] } | null = null;

function readStoredQueueAt(scope: string): LearningEventQueueState {
  const raw = readStorageText(STORAGE_KEYS.LEARNING_EVENTS(scope));
  if (!parsedQueue || parsedQueue.scope !== scope || parsedQueue.raw !== raw) {
    parsedQueue = { scope, raw, events: parseQueueRaw(raw) };
  }
  return { version: QUEUE_VERSION, events: [...parsedQueue.events] };
}

/**
 * Enqueues not yet written to storage. A guest queue is never drained, so it
 * grows toward MAX_QUEUE_SIZE, and every learner action used to re-stringify
 * and synchronously re-write all of it. Appends now land together, once per
 * interval or on page hide. Every other reader and writer flushes (or, for a
 * clear, drops) them first, so only `enqueueLearningEvent` ever sees storage
 * behind memory.
 */
const APPEND_WRITE_INTERVAL_MS = 1000;
let pendingAppend: { scope: string; events: QueuedLearningEvent[] } | null = null;
let appendTimer: ReturnType<typeof setTimeout> | undefined;

function dropPendingAppend(): void {
  if (appendTimer) clearTimeout(appendTimer);
  appendTimer = undefined;
  pendingAppend = null;
}

function flushPendingAppend(): void {
  const pending = pendingAppend;
  dropPendingAppend();
  if (!pending || pending.events.length === 0) return;
  // Re-read rather than trusting memory: another tab may have written this
  // scope since the appends started, and its events must survive ours.
  const stored = readStoredQueueAt(pending.scope);
  const seen = new Set(stored.events.map((entry) => entry.event.eventId));
  for (const entry of pending.events) {
    if (!seen.has(entry.event.eventId)) stored.events.push(entry);
  }
  writeQueueAt(pending.scope, stored.events);
}

onPageHidden(flushPendingAppend);

function readQueueAt(scope: string): LearningEventQueueState {
  flushPendingAppend();
  return readStoredQueueAt(scope);
}

/** Queue length without forcing pending appends to storage. */
function queuedEventCount(): number {
  if (pendingAppend?.scope === queueScope && parsedQueue?.scope === queueScope) {
    return parsedQueue.events.length + pendingAppend.events.length;
  }
  return readQueue().events.length;
}

function writeQueueAt(scope: string, events: QueuedLearningEvent[]): void {
  // A direct write supersedes appends queued for the same scope; every caller
  // but a clear has already flushed them through `readQueueAt`.
  if (pendingAppend?.scope === scope) dropPendingAppend();
  const kept = events.slice(-MAX_QUEUE_SIZE);
  const key = STORAGE_KEYS.LEARNING_EVENTS(scope);
  const raw = JSON.stringify({
    version: QUEUE_VERSION,
    events: kept,
  } satisfies LearningEventQueueState);
  writeStorageText(key, raw);
  parsedQueue = { scope, raw: readStorageText(key), events: kept };
}

function readQuarantineAt(scope: string): QueuedLearningEvent[] {
  const raw = readStorageText(STORAGE_KEYS.LEARNING_EVENTS_QUARANTINE(scope));
  if (!raw) return [];
  return parseQueueRaw(raw);
}

function writeQuarantineAt(scope: string, events: QueuedLearningEvent[]): void {
  const kept = events.slice(-MAX_QUEUE_SIZE);
  writeStorageText(
    STORAGE_KEYS.LEARNING_EVENTS_QUARANTINE(scope),
    JSON.stringify({ version: QUEUE_VERSION, events: kept } satisfies LearningEventQueueState),
  );
}

function readQueue(): LearningEventQueueState {
  return readQueueAt(queueScope);
}

function writeQueue(events: QueuedLearningEvent[]): void {
  writeQueueAt(queueScope, events);
}

function toAttempt(event: LearningEvent): AttemptRow {
  // Unknown correctness must not inflate mastery — treat as non-success.
  // Mirror onto detail.learningEvent: the API validates the nested field.
  const correct = event.correct === true;
  const learningEvent: LearningEvent = { ...event, correct };
  return {
    id: event.eventId,
    problemId: event.itemId,
    kind: 'learning_event',
    correct,
    ...(event.durationMs !== undefined ? { durationMs: event.durationMs } : {}),
    detail: { learningEvent },
    createdAt: event.occurredAt,
  };
}

function retryDelay(attempts: number): number {
  return Math.min(MAX_RETRY_MS, 1000 * 2 ** Math.min(attempts, 6));
}

let replayStarted = false;
let replayTimer: ReturnType<typeof setTimeout> | undefined;
let memorySessionId: string | undefined;
/** Stop hammering /api/progress/attempts after a non-retryable auth failure. */
let authPaused = false;
/**
 * Bumped by every resume, so a 401 from a request sent before the learner
 * signed back in cannot re-pause the queue the resume just unpaused.
 */
let authEpoch = 0;
/**
 * One replay flush at a time. Each flush-on event used to start its own, and a
 * burst of answers inside one round trip POSTed 1..N overlapping copies of the
 * same queued rows. A kick that lands mid-flight asks for one more pass instead.
 */
let flushRunning = false;
let flushRequested = false;

function runReplayFlush(): void {
  if (flushRunning) {
    flushRequested = true;
    return;
  }
  flushRunning = true;
  let retryAt: number | undefined;
  void flushLearningEventQueue()
    .then((result) => {
      retryAt = result.retryAt;
    })
    .finally(() => {
      flushRunning = false;
      if (flushRequested) {
        flushRequested = false;
        kickFlush();
        return;
      }
      scheduleReplay(retryAt);
    });
}

function scheduleReplay(retryAt?: number): void {
  if (typeof window === 'undefined' || retryAt === undefined || authPaused) return;
  if (replayTimer) clearTimeout(replayTimer);
  const delay = Math.max(0, retryAt - Date.now());
  replayTimer = setTimeout(runReplayFlush, delay);
}

function kickFlush(): void {
  if (typeof window === 'undefined' || authPaused) return;
  runReplayFlush();
}

export function startLearningEventReplay(): void {
  if (typeof window === 'undefined') return;
  // Only the listener is one-time. Returning early once the replay loop had gone
  // idle meant every later enqueue sat in localStorage until the next reload —
  // and was deleted outright if the learner signed out first.
  if (!replayStarted) {
    replayStarted = true;
    window.addEventListener('online', () => {
      // Coming back online does not clear an auth pause — sign-in does.
      kickFlush();
    });
  }
  kickFlush();
}

/** Clear an auth pause and retry queued learning events (call after sign-in). */
export function resumeLearningEventFlush(): void {
  authPaused = false;
  authEpoch += 1;
  if (replayTimer) {
    clearTimeout(replayTimer);
    replayTimer = undefined;
  }
  if (!replayStarted) {
    startLearningEventReplay();
    return;
  }
  kickFlush();
}

/** @internal Vitest helper — resets module timers/flags between cases. */
export function resetLearningEventQueueRuntime(): void {
  authPaused = false;
  replayStarted = false;
  memorySessionId = undefined;
  queueScope = DEFAULT_SCOPE;
  parsedQueue = null;
  dropPendingAppend();
  flushRunning = false;
  flushRequested = false;
  resetSyncStatus(SYNC_STATUS_STORE);
  if (replayTimer) clearTimeout(replayTimer);
  replayTimer = undefined;
}

function resolveSendResult(result: boolean | SyncResult): SyncResult {
  if (typeof result === 'boolean') {
    // Legacy boolean senders: treat failure as retryable (network-ish).
    return result ? { ok: true, retryable: false, status: 200, code: 'synced' } : syncFailure(0);
  }
  return result;
}

export function createLearningEvent(input: NewLearningEvent): LearningEvent {
  return {
    ...input,
    contractVersion: LEARNING_CONTRACT_VERSION,
    eventId: input.eventId?.trim() || localId(),
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    // Server requires correct on learning_event attempts; omit ⇒ non-success.
    correct: input.correct === true,
  };
}

function currentLearningSessionId(): string {
  if (memorySessionId) return memorySessionId;
  const store = safeSessionStorage();
  if (store) {
    try {
      const saved = store.getItem(SESSION_KEY)?.trim();
      if (saved) {
        memorySessionId = saved;
        return saved;
      }
    } catch {
      // Memory-only sessions still preserve a stable id for this page lifetime.
    }
  }
  memorySessionId = localId();
  if (store) {
    try {
      store.setItem(SESSION_KEY, memorySessionId);
    } catch {
      // Storage can be unavailable in private or sandboxed contexts.
    }
  }
  return memorySessionId;
}

export function recordLearningEvent(
  input: Omit<NewLearningEvent, 'sessionId'> & { sessionId?: string },
  options: { flush?: boolean } = {},
): LearningEvent {
  const event = createLearningEvent({
    ...input,
    sessionId: input.sessionId?.trim() || currentLearningSessionId(),
  });
  enqueueLearningEvent(event, options);
  emitPlatformEvent('learning.recorded', {
    itemId: event.itemId,
    source: event.source,
    correct: event.correct,
    scorePct: event.scorePct ?? null,
  });
  return event;
}

export function enqueueLearningEvent(
  value: LearningEvent,
  options: { flush?: boolean } = {},
): boolean {
  const event = canonicalEvent(value);
  if (!event) return false;
  if (pendingAppend?.scope !== queueScope) {
    // First append of a burst: read storage once, which also refreshes the memo
    // the appends after it dedupe against.
    flushPendingAppend();
    readStoredQueueAt(queueScope);
    pendingAppend = { scope: queueScope, events: [] };
  }
  const isSame = (entry: QueuedLearningEvent) => entry.event.eventId === event.eventId;
  const stored = parsedQueue?.scope === queueScope ? parsedQueue.events : [];
  if (!stored.some(isSame) && !pendingAppend.events.some(isSame)) {
    pendingAppend.events.push({ event, attempts: 0, nextAttemptAt: 0 });
    appendTimer ??= setTimeout(flushPendingAppend, APPEND_WRITE_INTERVAL_MS);
  }
  if (options.flush !== false) {
    startLearningEventReplay();
  }
  return true;
}

export function learningEventQueueSize(): number {
  return readQueue().events.length;
}

export async function flushLearningEventQueue(
  options: Omit<FlushOptions, 'only'> = {},
): Promise<LearningEventFlushResult> {
  const { failed: _failed, ...result } = await flushQueue(options);
  return result;
}

async function flushQueue(options: FlushOptions): Promise<FlushOutcome> {
  const now = options.now ?? Date.now();
  const send = options.send ?? pushAttempts;
  // Keep events local while signed out — avoid 401 retry storms in the console.
  // Pre-check sync (not only after the first 401) so a guest quiz swipe never
  // hits the network; resumeLearningEventFlush runs once sync arms after sign-in.
  if (!isSyncActive() && !options.force && options.send === undefined) {
    return { sent: 0, remaining: queuedEventCount() };
  }
  if (authPaused && !options.force && options.send === undefined) {
    return { sent: 0, remaining: queuedEventCount(), paused: true };
  }
  const epoch = authEpoch;
  const scope = queueScope;
  const queue = readQueue();
  const only = options.only;
  const due = queue.events
    .filter((entry) => (only ? only.has(entry.event.eventId) : entry.nextAttemptAt <= now))
    .slice(0, BATCH_SIZE);
  if (due.length === 0) {
    const retryAt = queue.events.reduce<number | undefined>(
      (earliest, entry) =>
        earliest === undefined || entry.nextAttemptAt < earliest ? entry.nextAttemptAt : earliest,
      undefined,
    );
    return {
      sent: 0,
      remaining: queue.events.length,
      ...(retryAt !== undefined ? { retryAt } : {}),
    };
  }

  let result: SyncResult = syncFailure(0);
  try {
    result = resolveSendResult(await send(due.map((entry) => toAttempt(entry.event))));
  } catch {
    result = syncFailure(0);
  }
  // A sign-out or account switch during the POST moved the module to another
  // scope; every read/write below would land in that scope's keys (the guest
  // quarantine, the next account's queue). The new scope owns its own flush.
  if (queueScope !== scope) return { sent: 0, remaining: 0 };
  const dueIds = new Set(due.map((entry) => entry.event.eventId));
  const latest = readQueue();
  if (result.ok) {
    authPaused = false;
    // A 200 does not mean every id in the batch was written: a paywalled event
    // never reached the database, and treating this ack as "delivered" for it
    // too would delete the only copy of that practice from the device with no
    // way to replay it once the problem unlocks. See Learn infra flaw audit
    // item 38. Conflicted ids did already land (as a prior attempt), so they
    // are still safe to drop the same as a genuinely delivered id.
    const ack = result.value as { locked?: unknown } | undefined;
    const locked = new Set(
      Array.isArray(ack?.locked)
        ? ack.locked.filter((id): id is string => typeof id === 'string')
        : [],
    );
    const deliveredIds = new Set([...dueIds].filter((id) => !locked.has(id)));
    // Locked rows stay queued on the normal backoff instead of being retried
    // immediately on the next flush — the same problem is still locked.
    const updated = latest.events
      .filter((entry) => !deliveredIds.has(entry.event.eventId))
      .map((entry) => {
        if (!dueIds.has(entry.event.eventId)) return entry;
        const attempts = entry.attempts + 1;
        const delay =
          attempts > LOCKED_BACKOFF_ATTEMPTS ? LOCKED_PARK_MS : retryDelay(attempts - 1);
        return { ...entry, attempts, nextAttemptAt: now + delay };
      });
    writeQueue(updated);
    setSyncStatus(
      { health: updated.length > 0 ? 'pending' : 'synced', status: result.status, code: '' },
      SYNC_STATUS_STORE,
    );
    const retryAt = updated.reduce<number | undefined>(
      (earliest, entry) =>
        earliest === undefined || entry.nextAttemptAt < earliest ? entry.nextAttemptAt : earliest,
      undefined,
    );
    return {
      sent: deliveredIds.size,
      remaining: updated.length,
      ...(retryAt !== undefined ? { retryAt } : {}),
    };
  }

  // Auth failures: keep the queue, stop replaying until resumeLearningEventFlush()
  // after sign-in. Leave nextAttemptAt alone so a resume can send immediately.
  if (!result.retryable && (result.status === 401 || result.status === 403)) {
    if (epoch !== authEpoch) {
      // Sent with the old session; the resume since then owns the retry.
      return { sent: 0, remaining: latest.events.length };
    }
    authPaused = true;
    if (replayTimer) {
      clearTimeout(replayTimer);
      replayTimer = undefined;
    }
    setSyncStatus(
      { health: 'signed-out', status: result.status, code: result.code },
      SYNC_STATUS_STORE,
    );
    return {
      sent: 0,
      remaining: latest.events.length,
      paused: true,
      failed: true,
    };
  }

  // Other non-retryable client errors (400/404/…): drop the rejected batch so
  // one poison payload cannot stall every subsequent learning event. A single
  // stale attempt id no longer lands here — POST /api/attempts commits what it
  // can and names the conflicting ids in a 200 instead of failing the batch.
  if (!result.retryable) {
    reportCrash(new Error(`Learning event batch rejected (${result.code})`), {
      where: 'learning-event-batch-quarantined',
      extra: { status: result.status, code: result.code, dropped: due.length },
    });
    setSyncStatus({ health: 'error', status: result.status, code: result.code }, SYNC_STATUS_STORE);
    const quarantine = readQuarantineAt(scope);
    const seen = new Set(quarantine.map((entry) => entry.event.eventId));
    for (const entry of due) {
      if (seen.has(entry.event.eventId)) continue;
      quarantine.push(entry);
      seen.add(entry.event.eventId);
    }
    writeQuarantineAt(scope, quarantine);
    const remaining = latest.events.filter((entry) => !dueIds.has(entry.event.eventId));
    writeQueue(remaining);
    const retryAt = remaining.reduce<number | undefined>(
      (earliest, entry) =>
        earliest === undefined || entry.nextAttemptAt < earliest ? entry.nextAttemptAt : earliest,
      undefined,
    );
    return {
      sent: 0,
      remaining: remaining.length,
      ...(retryAt !== undefined ? { retryAt } : {}),
    };
  }

  setSyncStatus({ health: 'pending', status: result.status, code: result.code }, SYNC_STATUS_STORE);
  const updated = latest.events.map((entry) => {
    if (!dueIds.has(entry.event.eventId)) return entry;
    const attempts = entry.attempts + 1;
    return { ...entry, attempts, nextAttemptAt: now + retryDelay(attempts - 1) };
  });
  writeQueue(updated);
  const retryAt = updated.reduce<number | undefined>(
    (earliest, entry) =>
      earliest === undefined || entry.nextAttemptAt < earliest ? entry.nextAttemptAt : earliest,
    undefined,
  );
  return {
    sent: 0,
    remaining: updated.length,
    failed: true,
    ...(retryAt !== undefined ? { retryAt } : {}),
  };
}

/**
 * Send every queued event now, backoff or not, before a sign-out clears the
 * queue: until this ran, an event waiting out a 503's backoff (or queued behind
 * a flush in flight) was deleted by the cleanup the server never saw it.
 * True when nothing deliverable is left; rows the server answered as locked
 * cannot land under any session and do not hold the sign-out.
 */
export async function drainLearningEventQueue(
  options: { send?: AttemptSender } = {},
): Promise<boolean> {
  if (!isSyncActive() && options.send === undefined) return true;
  const scope = queueScope;
  const tried = new Set<string>();
  for (;;) {
    if (queueScope !== scope) return true;
    const batch = readQueue()
      .events.filter((entry) => !tried.has(entry.event.eventId))
      .slice(0, BATCH_SIZE)
      .map((entry) => entry.event.eventId);
    if (batch.length === 0) return true;
    for (const id of batch) tried.add(id);
    const result = await flushQueue({ ...options, force: true, only: new Set(batch) });
    if (result.failed) return false;
  }
}
