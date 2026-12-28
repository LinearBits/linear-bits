import { apiUrl } from '@linearbits/shared/api/request';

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
  let res: Response;
  try {
    res = await window.fetch(apiUrl(path), {
      credentials: 'include',
      ...init,
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new StudioRequestError('unavailable', 0, STUDIO_OFFLINE_MESSAGE);
  }
  const contentType = res.headers?.get?.('content-type') ?? '';
  if (res.ok && !contentType.includes('text/html')) {
    const text = res.status === 204 ? '' : await res.text();
    try {
      return (text ? JSON.parse(text) : undefined) as T;
    } catch {
      throw new StudioRequestError('unavailable', res.status, STUDIO_OFFLINE_MESSAGE);
    }
  }
  if (res.ok) throw new StudioRequestError('unavailable', res.status, STUDIO_OFFLINE_MESSAGE);
  let message = '';
  if (res.status < 500 || res.status === 501 || res.status === 503) {
    try {
      const body = (await res.json()) as { detail?: unknown; error?: unknown; title?: unknown };
      if (body && typeof body === 'object') {
        message =
          (typeof body.detail === 'string' && body.detail.trim()) ||
          (typeof body.error === 'string' && body.error.trim()) ||
          (typeof body.title === 'string' && body.title.trim()) ||
          '';
      }
    } catch {
      // No JSON body: the generic message for the status applies.
    }
  }
  const kind: StudioRequestErrorKind =
    res.status === 409 || res.status === 428
      ? 'conflict'
      : res.status === 404
        ? 'not_found'
        : res.status >= 500 || res.status === 408 || res.status === 429
          ? 'unavailable'
          : 'rejected';
  throw new StudioRequestError(kind, res.status, message || STUDIO_ERROR_MESSAGES[kind]);
}
