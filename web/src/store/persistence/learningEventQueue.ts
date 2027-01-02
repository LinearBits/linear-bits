import type { LearningEvent } from '@linearbits/shared/api/learningContracts';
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
import {
  BATCH_SIZE,
  LOCKED_BACKOFF_ATTEMPTS,
  LOCKED_PARK_MS,
  MAX_QUEUE_SIZE,
  QUEUE_VERSION,
  canonicalLearningEvent,
  createLearningEvent,
  learningEventRetryDelay,
  localLearningEventId,
  parseQueueRaw,
  resolveLearningEventSendResult,
  toLearningAttempt,
  type LearningEventFlushResult,
  type LearningEventQueueState,
  type NewLearningEvent,
  type QueuedLearningEvent,
} from './learningEventFormat';

export {
  createLearningEvent,
  stableLearningEventId,
  type LearningEventFlushResult,
  type NewLearningEvent,
} from './learningEventFormat';

const SYNC_STATUS_STORE = 'learning-events';
const MAX_SERVER_RETRY_ATTEMPTS = 8;
const SESSION_KEY = STORAGE_KEYS.LEARNING_SESSION;
const DEFAULT_SCOPE = 'guest';

/** The batch was sent and not taken (offline, 5xx, auth): it is still queued. */
type FlushOutcome = LearningEventFlushResult & { failed?: true };

type FlushOptions = {
  now?: number;
  send?: AttemptSender;
  force?: boolean;
  /** Send these events whatever their backoff (a sign-out drain). */
  only?: ReadonlySet<string>;
};

type AttemptSender = (attempts: AttemptRow[]) => Promise<boolean | SyncResult>;

/** Active queue scope (profile id). Defaults to guest until auth binds a user. */
let queueScope = DEFAULT_SCOPE;

/** True while the queue is bound to a signed-in profile rather than the guest scope. */
export function learningEventQueueIsAccountScope(): boolean {
  return queueScope !== DEFAULT_SCOPE;
}

function normalizeScope(scope: string | null | undefined): string {
  const trimmed = typeof scope === 'string' ? scope.trim() : '';
  return trimmed || DEFAULT_SCOPE;
}

export function setLearningEventQueueScope(scope: string | null | undefined): void {
  queueScope = normalizeScope(scope);
}

export function learningEventQueueScope(): string {
  return queueScope;
}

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
  const landed = new Set(
    parseQueueRaw(readStorageText(STORAGE_KEYS.LEARNING_EVENTS(to))).map(
      (entry) => entry.event.eventId,
    ),
  );
  const expected = toState.events.slice(-MAX_QUEUE_SIZE);
  if (expected.every((entry) => landed.has(entry.event.eventId))) writeQueueAt(from, []);
  queueScope = to;
}

export function clearLearningEventQueue(): void {
  writeQueue([]);
  authPaused = false;
  resetSyncStatus(SYNC_STATUS_STORE);
  if (replayTimer) {
    clearTimeout(replayTimer);
    replayTimer = undefined;
  }
}

let parsedQueue: { scope: string; raw: string | null; events: QueuedLearningEvent[] } | null = null;

function readStoredQueueAt(scope: string): LearningEventQueueState {
  const raw = readStorageText(STORAGE_KEYS.LEARNING_EVENTS(scope));
  if (!parsedQueue || parsedQueue.scope !== scope || parsedQueue.raw !== raw) {
    parsedQueue = { scope, raw, events: parseQueueRaw(raw) };
  }
  return { version: QUEUE_VERSION, events: [...parsedQueue.events] };
}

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

function queuedEventCount(): number {
  if (pendingAppend?.scope === queueScope && parsedQueue?.scope === queueScope) {
    return parsedQueue.events.length + pendingAppend.events.length;
  }
  return readQueue().events.length;
}

function writeQueueAt(scope: string, events: QueuedLearningEvent[]): void {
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

let replayStarted = false;
let replayTimer: ReturnType<typeof setTimeout> | undefined;
let memorySessionId: string | undefined;
let authPaused = false;
let authEpoch = 0;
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
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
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
  if (!replayStarted) {
    replayStarted = true;
    window.addEventListener('online', () => {
      kickFlush();
    });
  }
  kickFlush();
}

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
  memorySessionId = localLearningEventId();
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
  const event = canonicalLearningEvent(value);
  if (!event) return false;
  if (pendingAppend?.scope !== queueScope) {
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

function earliestRetryAt(events: readonly QueuedLearningEvent[]): number | undefined {
  return events.reduce<number | undefined>(
    (earliest, entry) =>
      earliest === undefined || entry.nextAttemptAt < earliest ? entry.nextAttemptAt : earliest,
    undefined,
  );
}

async function flushQueue(options: FlushOptions): Promise<FlushOutcome> {
  const now = options.now ?? Date.now();
  const send = options.send ?? pushAttempts;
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
    const retryAt = earliestRetryAt(queue.events);
    return {
      sent: 0,
      remaining: queue.events.length,
      ...(retryAt !== undefined ? { retryAt } : {}),
    };
  }

  let result: SyncResult = syncFailure(0);
  try {
    result = resolveLearningEventSendResult(
      await send(due.map((entry) => toLearningAttempt(entry.event))),
    );
  } catch {
    result = syncFailure(0);
  }
  if (queueScope !== scope) return { sent: 0, remaining: 0 };
  const dueIds = new Set(due.map((entry) => entry.event.eventId));
  const latest = readQueue();
  if (result.ok) {
    authPaused = false;
    const ack = result.value as { locked?: unknown } | undefined;
    const locked = new Set(
      Array.isArray(ack?.locked)
        ? ack.locked.filter((id): id is string => typeof id === 'string')
        : [],
    );
    const deliveredIds = new Set([...dueIds].filter((id) => !locked.has(id)));
    const updated = latest.events
      .filter((entry) => !deliveredIds.has(entry.event.eventId))
      .map((entry) => {
        if (!dueIds.has(entry.event.eventId)) return entry;
        const attempts = entry.attempts + 1;
        const delay =
          attempts > LOCKED_BACKOFF_ATTEMPTS
            ? LOCKED_PARK_MS
            : learningEventRetryDelay(attempts - 1);
        return { ...entry, attempts, nextAttemptAt: now + delay };
      });
    writeQueue(updated);
    setSyncStatus(
      { health: updated.length > 0 ? 'pending' : 'synced', status: result.status, code: '' },
      SYNC_STATUS_STORE,
    );
    const retryAt = earliestRetryAt(updated);
    return {
      sent: deliveredIds.size,
      remaining: updated.length,
      ...(retryAt !== undefined ? { retryAt } : {}),
    };
  }

  if (!result.retryable && (result.status === 401 || result.status === 403)) {
    if (epoch !== authEpoch) {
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
    return { sent: 0, remaining: latest.events.length, paused: true, failed: true };
  }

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
    const retryAt = earliestRetryAt(remaining);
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
    const backoff =
      attempts >= MAX_SERVER_RETRY_ATTEMPTS
        ? LOCKED_PARK_MS
        : learningEventRetryDelay(attempts - 1);
    return { ...entry, attempts, nextAttemptAt: now + backoff };
  });
  writeQueue(updated);
  const retryAt = earliestRetryAt(updated);
  return {
    sent: 0,
    remaining: updated.length,
    failed: true,
    ...(retryAt !== undefined ? { retryAt } : {}),
  };
}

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
