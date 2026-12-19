/**
 * Pure retry, refusal-classification, and persistence-signal helpers for
 * `useYjsCanvasCollab`.
 */

/**
 * The mint itself was unavailable (network, 429, a 5xx), as opposed to refused.
 */
export function isTransientMintFailure(status: number): boolean {
  return status === 0 || status === 429 || status >= 500;
}

/** 403 raised by the interview waiting room, as opposed to a locked canvas. */
export function isAdmissionError(status: number, error: string): boolean {
  return status === 403 && /approval/i.test(error);
}

/** 403 raised while the host has the interview board locked. */
export function isLockedError(status: number, error: string): boolean {
  return status === 403 && /locked/i.test(error);
}

/** 403 raised once the host removed this guest. */
export function isKickedError(status: number, error: string): boolean {
  return status === 403 && /removed/i.test(error);
}

/** 404 from the mint for an ended interview document. */
export function isEndedError(status: number, roomId: string): boolean {
  return status === 404 && roomId.startsWith('interview:');
}

/** Capped exponential backoff delay (deterministic). */
export function collabRetryDelayMs(attempt: number, baseMs: number, maxMs: number): number {
  return Math.min(baseMs * 2 ** Math.min(Math.max(0, attempt), 20), maxMs);
}

/** Capped exponential backoff with jitter in [0.8x, 1.0x] to avoid reconnect thundering herds. */
export function collabJitteredRetryDelayMs(attempt: number, baseMs: number, maxMs: number): number {
  const cap = collabRetryDelayMs(attempt, baseMs, maxMs);
  return Math.round(cap * (0.8 + Math.random() * 0.2));
}

export type MintRefusal = 'admission' | 'locked' | 'kicked' | 'ended';

/**
 * The persistence banner for a relay stateless signal: its copy for
 * `persistence-error`, null (clear it) for `persistence-recovered`, undefined
 * for any other message.
 */
export function persistenceSignalMessage(signal: {
  type?: unknown;
  reason?: unknown;
}): string | null | undefined {
  if (signal.type === 'persistence-recovered') return null;
  if (signal.type !== 'persistence-error') return undefined;
  if (signal.reason === 'document-too-large') {
    return 'This board is too large to save. Remove some content (large pastes or panels) and saving resumes.';
  }
  return 'Cloud persistence is temporarily unavailable. Keep this room open while automatic retries continue.';
}

/** Empty collab tokens are a local-dev escape hatch only. Production must refuse. */
export function acceptOptionalCollabToken(
  optional: boolean | undefined,
  isDev = import.meta.env.DEV,
): boolean {
  return optional === true && isDev;
}
