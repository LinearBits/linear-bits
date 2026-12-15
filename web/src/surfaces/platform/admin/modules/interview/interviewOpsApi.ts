import { platformAuthRequest } from '@linearbits/shared/api/client';
import type { ResourceRow } from '@admin/modules/data/resourceApi';

/** The session fields Interview Ops may change. The server refuses any other key. */
export type InterviewSessionPatch = {
  notes?: string;
  /** The notes text a notes edit started from; a changed text answers 409. */
  expected_notes?: string;
  recommendation?: string;
  guest_link_enabled?: boolean;
  canvas_locked?: boolean;
  status?: 'active' | 'ended';
};

/**
 * Interview Ops' own write route, authorized by the Interview module grant.
 *
 * The generic `/api/admin/resources/interview_sessions/{id}` PATCH belongs to the
 * Database module: using it meant an operator needed raw-row write on every
 * table to end a session or file a review. The response is the same session row
 * the resource read returns, so callers can drop it straight into their list.
 */
export function updateInterviewSession(id: string, patch: InterviewSessionPatch) {
  return platformAuthRequest<ResourceRow>(
    `/api/admin/interview/sessions/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(patch) },
  );
}

/** End a batch of interview sessions with bounded concurrency (5 in flight). */
export async function endInterviewSessionsBatched(ids: readonly string[]): Promise<{
  ended: number;
  failed: number;
  updatedById: Map<string, ResourceRow>;
}> {
  let ended = 0;
  let failed = 0;
  const updatedById = new Map<string, ResourceRow>();
  for (let i = 0; i < ids.length; i += 5) {
    const settled = await Promise.allSettled(
      ids.slice(i, i + 5).map(async (id) => ({
        id,
        res: await updateInterviewSession(id, { status: 'ended' }),
      })),
    );
    for (const r of settled) {
      if (r.status !== 'fulfilled' || !r.value.res.ok) {
        failed += 1;
        continue;
      }
      ended += 1;
      updatedById.set(r.value.id, r.value.res.data);
    }
  }
  return { ended, failed, updatedById };
}
