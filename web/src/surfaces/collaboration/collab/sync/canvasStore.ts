import { platformFetchResult, type PlatformResult } from '@/platform/api/platformClient';

export interface SavedCanvasSummary {
  id: string;
  title: string;
  roomCode: string | null;
  updatedAt: string;
  /** Set while the canvas is archived: out of the working list, still openable. */
  archivedAt: string | null;
}

export interface SavedCanvas extends SavedCanvasSummary {
  doc: unknown;
  ownerProfileId: string | null;
}

/** Wire row of `GET /api/canvases`. */
export interface CanvasListRow {
  id: string;
  title: string;
  roomCode?: string | null;
  updatedAt?: string;
  archivedAt?: string | null;
}

export type CanvasMutationResult<T> = PlatformResult<T>;

export async function createCanvasResult(
  title: string,
  doc: unknown,
  roomCode?: string,
): Promise<CanvasMutationResult<{ id: string; title: string; updatedAt: string }>> {
  return platformFetchResult<{ id: string; title: string; updatedAt: string }>('/api/canvases', {
    method: 'POST',
    body: JSON.stringify({ title, doc, roomCode }),
  });
}

export async function fetchCanvasResult(id: string): Promise<CanvasMutationResult<SavedCanvas>> {
  return platformFetchResult<SavedCanvas>(`/api/canvases/${encodeURIComponent(id)}`);
}

/**
 * `expectedUpdatedAt` is the `updatedAt` the board was opened (or last saved)
 * at, echoed exactly as the server sent it: a newer save elsewhere answers 409
 * instead of being replaced. Omit it to overwrite.
 */
export async function updateCanvasResult(
  id: string,
  doc: unknown,
  patch?: { title?: string; roomCode?: string; expectedUpdatedAt?: string },
): Promise<CanvasMutationResult<{ id: string; updatedAt: string }>> {
  return platformFetchResult<{ id: string; updatedAt: string }>(
    `/api/canvases/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ doc, ...patch }),
    },
  );
}

export type ListCanvasesResult =
  { ok: true; items: SavedCanvasSummary[] } | { ok: false; error: string; status: number };

function mapCanvasListRow(r: CanvasListRow): SavedCanvasSummary {
  return {
    id: r.id,
    title: r.title,
    roomCode: r.roomCode ?? null,
    updatedAt: r.updatedAt ?? '',
    archivedAt: r.archivedAt ?? null,
  };
}

export function mapListCanvasesResult(result: PlatformResult<CanvasListRow[]>): ListCanvasesResult {
  if (!result.ok) {
    return { ok: false, error: result.error ?? 'Failed to load canvases', status: result.status };
  }
  return { ok: true, items: (result.data ?? []).map(mapCanvasListRow) };
}

/** Rows per GET /api/canvases page; a full page means older canvases may follow. */
export const CANVAS_LIST_PAGE = 100;

export async function listCanvasesResult(
  before?: Pick<SavedCanvasSummary, 'id' | 'updatedAt'>,
): Promise<ListCanvasesResult> {
  const query = before
    ? `?before=${encodeURIComponent(before.updatedAt)}&beforeId=${encodeURIComponent(before.id)}`
    : '';
  const result = await platformFetchResult<CanvasListRow[]>(`/api/canvases${query}`);
  return mapListCanvasesResult(result);
}

export async function deleteCanvasResult(id: string): Promise<CanvasMutationResult<{ ok: true }>> {
  return platformFetchResult<{ ok: true }>(`/api/canvases/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

/** Archive (or restore) an owned canvas. Never deletes; the row stays openable. */
export async function setCanvasArchivedResult(
  id: string,
  archived: boolean,
): Promise<CanvasMutationResult<{ id: string; archivedAt: string | null }>> {
  return platformFetchResult<{ id: string; archivedAt: string | null }>(
    `/api/canvases/${encodeURIComponent(id)}/${archived ? 'archive' : 'restore'}`,
    { method: 'POST' },
  );
}
