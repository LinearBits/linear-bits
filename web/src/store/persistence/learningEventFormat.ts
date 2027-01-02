import {
  LEARNING_CONTRACT_VERSION,
  type LearningEvent,
  type LearningEventSource,
  type RecommendationFeedback,
} from '@linearbits/shared/api/learningContracts';
import { syncFailure, type SyncResult } from '@/lib/network/syncResult';
import type { AttemptRow } from '@/platform/api/learningApi';
import { canonicalItemId } from '@/lib/content/itemAliases';

export const QUEUE_VERSION = 1;
export const MAX_QUEUE_SIZE = 1000;
export const BATCH_SIZE = 100;
const MAX_RETRY_MS = 60_000;
export const LOCKED_BACKOFF_ATTEMPTS = 5;
export const LOCKED_PARK_MS = 30 * 60_000;

export interface QueuedLearningEvent {
  event: LearningEvent;
  attempts: number;
  nextAttemptAt: number;
}

export interface LearningEventQueueState {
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

export type NewLearningEvent = Omit<
  LearningEvent,
  'contractVersion' | 'eventId' | 'occurredAt' | 'correct'
> & {
  eventId?: string;
  occurredAt?: string;
  /** Omit ⇒ false (recommendation impressions, reflections, etc.). */
  correct?: boolean;
};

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

export function localLearningEventId(): string {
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

export function canonicalLearningEvent(value: unknown): LearningEvent | null {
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
      const event = canonicalLearningEvent(entry.event);
      if (!event) return null;
      return {
        event,
        attempts:
          typeof entry.attempts === 'number' &&
          Number.isFinite(entry.attempts) &&
          entry.attempts >= 0
            ? Math.min(Math.floor(entry.attempts), 1000)
            : 0,
        nextAttemptAt: optionalFinite(entry.nextAttemptAt, 0, Number.MAX_SAFE_INTEGER) ?? 0,
      };
    })
    .filter((entry): entry is QueuedLearningEvent => entry !== null);
}

export function parseQueueRaw(raw: string | null): QueuedLearningEvent[] {
  if (raw == null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return isQueueState(parsed) ? parseQueueEvents(parsed) : [];
  } catch {
    return [];
  }
}

export function toLearningAttempt(event: LearningEvent): AttemptRow {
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

export function learningEventRetryDelay(attempts: number): number {
  return Math.min(MAX_RETRY_MS, 1000 * 2 ** Math.min(attempts, 6));
}

export function resolveLearningEventSendResult(result: boolean | SyncResult): SyncResult {
  if (typeof result === 'boolean') {
    return result ? { ok: true, retryable: false, status: 200, code: 'synced' } : syncFailure(0);
  }
  return result;
}

export function createLearningEvent(input: NewLearningEvent): LearningEvent {
  return {
    ...input,
    contractVersion: LEARNING_CONTRACT_VERSION,
    eventId: input.eventId?.trim() || localLearningEventId(),
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    correct: input.correct === true,
  };
}
