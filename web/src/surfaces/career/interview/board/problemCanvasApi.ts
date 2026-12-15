import { platformFetchResult, type PlatformResult } from '@/platform/api/platformClient';

/** The account copy of one study canvas: the whole board as one base64 Yjs update. */
export interface ProblemCanvasRecord {
  itemId: string;
  update: string;
  updatedAt: string;
  resetAt: string | null;
}

export interface ProblemCanvasSaved {
  itemId: string;
  updatedAt: string;
  resetAt: string | null;
}

/** Under the browsers' 64KiB keepalive cap, with room for headers (the body is ASCII). */
const KEEPALIVE_BODY_LIMIT = 60 * 1024;

const path = (itemId: string) => `/api/problem-canvases/${encodeURIComponent(itemId)}`;

/** 404 means this account has no copy of the canvas yet. */
export function fetchProblemCanvas(itemId: string): Promise<PlatformResult<ProblemCanvasRecord>> {
  return platformFetchResult<ProblemCanvasRecord>(path(itemId), { cache: 'no-store' });
}

/**
 * Create or replace the account copy. There is no delete: a study canvas is
 * only ever reset. `baseUpdatedAt` is the copy this save builds on (null: no
 * copy yet); a newer one on the server answers 412, so a stale tab or device
 * never overwrites it — the caller merges the newer copy in and saves again.
 */
export function saveProblemCanvas(
  itemId: string,
  update: string,
  options: { reset?: boolean; baseUpdatedAt?: string | null; keepalive?: boolean } = {},
): Promise<PlatformResult<ProblemCanvasSaved>> {
  const body = JSON.stringify({
    update,
    reset: options.reset === true,
    ...('baseUpdatedAt' in options ? { baseUpdatedAt: options.baseUpdatedAt ?? null } : {}),
  });
  return platformFetchResult<ProblemCanvasSaved>(path(itemId), {
    method: 'PUT',
    body,
    // Lets a save made as the tab closes outlive it. Browsers refuse a keepalive
    // body past 64KB outright, so a larger canvas goes as an ordinary request.
    ...(options.keepalive && body.length <= KEEPALIVE_BODY_LIMIT ? { keepalive: true } : {}),
  });
}

export interface ProblemCanvasVersionSummary {
  canvasUpdatedAt: string;
  capturedAt: string;
}

export interface ProblemCanvasVersion extends ProblemCanvasVersionSummary {
  update: string;
}

export interface ProblemCanvasHistoryState {
  available: boolean;
  canCapture: boolean;
  versions: ProblemCanvasVersionSummary[];
}

const historyPath = (itemId: string) => `${path(itemId)}/versions`;
const versionPath = (itemId: string, version: string) =>
  `${historyPath(itemId)}/${encodeURIComponent(version)}`;

export function fetchProblemCanvasHistory(itemId: string, signal: AbortSignal) {
  return platformFetchResult<ProblemCanvasHistoryState>(historyPath(itemId), {
    cache: 'no-store',
    signal,
  });
}

export function captureProblemCanvasVersion(itemId: string, signal: AbortSignal) {
  return platformFetchResult<ProblemCanvasVersionSummary>(historyPath(itemId), {
    method: 'POST',
    signal,
  });
}

export function fetchProblemCanvasVersion(itemId: string, version: string, signal: AbortSignal) {
  return platformFetchResult<ProblemCanvasVersion>(versionPath(itemId, version), {
    cache: 'no-store',
    signal,
  });
}

export function deleteProblemCanvasVersion(itemId: string, version: string, signal: AbortSignal) {
  return platformFetchResult<unknown>(versionPath(itemId, version), { method: 'DELETE', signal });
}
