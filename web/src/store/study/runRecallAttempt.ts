import { recordRunStudioRecallAttempt } from '@/store/persistence/codeDrafts';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export type RunRecallInvalidationReason =
  | 'reference'
  | 'ghost'
  | 'guided-assist'
  | 'copy-panel'
  | 'code-studio-reference'
  | 'code-studio-copy';

export interface RunRecallAttemptState {
  version: 1;
  attemptId: string;
  eligible: boolean;
  invalidatedBy?: RunRecallInvalidationReason;
}

export const RUN_RECALL_ATTEMPT_EVENT = 'linear-pad:run-recall-attempt-changed';

interface RunRecallAttemptEventDetail {
  key: string;
  state: RunRecallAttemptState;
}

function isRunRecallAttemptState(value: unknown): value is RunRecallAttemptState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<RunRecallAttemptState>;
  return (
    state.version === 1 &&
    typeof state.attemptId === 'string' &&
    state.attemptId.length > 0 &&
    typeof state.eligible === 'boolean'
  );
}

function attemptId(): string {
  const randomUUID = globalThis.crypto?.randomUUID?.bind(globalThis.crypto);
  return randomUUID
    ? randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function publish(key: string, state: RunRecallAttemptState): void {
  if (typeof window === 'undefined' || typeof CustomEvent === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<RunRecallAttemptEventDetail>(RUN_RECALL_ATTEMPT_EVENT, {
      detail: { key, state },
    }),
  );
}

function persist(itemId: string, variant: string, state: RunRecallAttemptState): void {
  const key = STORAGE_KEYS.RUN_RECALL_ATTEMPT(itemId, variant);
  writeStorageJson(key, state);
  recordRunStudioRecallAttempt(key, JSON.stringify(state));
  publish(key, state);
}

export function readRunRecallAttempt(
  itemId: string,
  variant: string,
): RunRecallAttemptState | null {
  return readStorageJson<RunRecallAttemptState | null>(
    STORAGE_KEYS.RUN_RECALL_ATTEMPT(itemId, variant),
    null,
    (value): value is RunRecallAttemptState | null =>
      value === null || isRunRecallAttemptState(value),
  );
}

/** The only operation that grants eligibility: a new starter-backed attempt. */
export function startFreshRunRecallAttempt(itemId: string, variant: string): RunRecallAttemptState {
  const state: RunRecallAttemptState = {
    version: 1,
    attemptId: attemptId(),
    eligible: true,
  };
  persist(itemId, variant, state);
  return state;
}

/**
 * Permanently invalidate the current item+variant attempt until Start recall
 * creates a different attempt id. Safe to call before Run Studio mounts.
 */
export function invalidateRunRecallAttempt(
  itemId: string,
  variant: string,
  invalidatedBy: RunRecallInvalidationReason,
): RunRecallAttemptState {
  const current = readRunRecallAttempt(itemId, variant);
  if (current && !current.eligible) return current;
  const state: RunRecallAttemptState = {
    version: 1,
    attemptId: current?.attemptId ?? attemptId(),
    eligible: false,
    invalidatedBy,
  };
  persist(itemId, variant, state);
  return state;
}

export function isRunRecallAttemptEventFor(event: Event, key: string): boolean {
  if (event.type === 'storage') return (event as StorageEvent).key === key;
  if (event.type !== RUN_RECALL_ATTEMPT_EVENT) return false;
  return (event as CustomEvent<RunRecallAttemptEventDetail>).detail?.key === key;
}
