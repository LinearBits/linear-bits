import { platformFetchResult, platformRefusalWords } from '@/platform/api/platformClient';

export function canSyncOverNetwork(): boolean {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return false;
  }
  if (import.meta.env.MODE !== 'test') {
    return true;
  }
  return Boolean((window.fetch as { mock?: unknown }).mock);
}

export type StudioRequestErrorKind = 'unavailable' | 'conflict' | 'not_found' | 'rejected';

export class StudioRequestError extends Error {
  readonly kind: StudioRequestErrorKind;
  readonly status: number;

  constructor(kind: StudioRequestErrorKind, status: number, message: string) {
    super(message);
    this.name = 'StudioRequestError';
    this.kind = kind;
    this.status = status;
  }
}

export function isStudioConflict(error: unknown): boolean {
  return error instanceof StudioRequestError && error.kind === 'conflict';
}

/**
 * The server holds a different copy of an article than the edit this browser
 * is sending was based on. The composer offers the writer the choice:
 * keepLocalArticleCopy or takeServerArticleCopy.
 */
export class StudioArticleConflictError extends StudioRequestError {
  readonly slug: string;
  /**
   * The server revision the writer was shown, or null when the server held no
   * copy. "Keep my copy" sends it as the base, so a change landing after the
   * prompt is refused again instead of overwritten unseen.
   */
  readonly serverUpdatedAt: string | null;

  constructor(slug: string, serverUpdatedAt: string | null) {
    super(
      'conflict',
      409,
      `/${slug} changed on the server after this copy was saved here. Keep your copy, or use the server copy.`,
    );
    this.name = 'StudioArticleConflictError';
    this.slug = slug;
    this.serverUpdatedAt = serverUpdatedAt;
  }
}

export function isStudioUnavailable(error: unknown): boolean {
  return !(error instanceof StudioRequestError) || error.kind === 'unavailable';
}

export const STUDIO_OFFLINE_MESSAGE = 'Studio could not reach the server. Retry when connected.';
const STUDIO_ERROR_MESSAGES: Record<StudioRequestErrorKind, string> = {
  unavailable: STUDIO_OFFLINE_MESSAGE,
  conflict: 'This changed in another tab or session. Reload the studio and try again.',
  not_found: 'This record no longer exists on the server.',
  rejected: 'The server refused this change.',
};

export async function studioRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const result = await platformFetchResult<T>(path, init);
  if (result.ok) return (result.data ?? undefined) as T;
  // Unreachable, or a 2xx whose body was not JSON (a proxy's HTML page, a truncated reply).
  if (result.status === 0 || (result.status >= 200 && result.status < 300)) {
    throw new StudioRequestError('unavailable', result.status, STUDIO_OFFLINE_MESSAGE);
  }
  const kind: StudioRequestErrorKind =
    result.status === 409 || result.status === 428
      ? 'conflict'
      : result.status === 404
        ? 'not_found'
        : result.status >= 500 || result.status === 408 || result.status === 429
          ? 'unavailable'
          : 'rejected';
  // The server's words where it wrote them for the reader; the studio's per-kind copy otherwise.
  throw new StudioRequestError(
    kind,
    result.status,
    platformRefusalWords(result) || STUDIO_ERROR_MESSAGES[kind],
  );
}
