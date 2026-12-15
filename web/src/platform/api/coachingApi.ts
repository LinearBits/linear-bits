import type {
  Assignment,
  EligibleEducator,
  LearnerSharingGrant,
  CoachingScope,
} from '@linearbits/shared';
import { platformAuthRequest, platformFetchResult } from './platformClient';

export async function getEligibleEducators(): Promise<EligibleEducator[] | null> {
  const result = await platformFetchResult<{ educators: EligibleEducator[] }>(
    '/api/coaching/educators',
  );
  if (result.ok) return result.data?.educators ?? [];
  // Older backends returned 403 for "no coaching relationship" — that is an
  // empty list, not a hard failure the profile UI should alarm on.
  if (result.status === 403) return [];
  return null;
}

export async function getCoachingShares(): Promise<LearnerSharingGrant[] | null> {
  const result = await platformFetchResult<{ shares: LearnerSharingGrant[] }>(
    '/api/coaching/sharing',
  );
  if (result.ok) return result.data?.shares ?? [];
  // Older backends returned 403 for "no coaching relationship" — same empty
  // list the educators route already treats as a quiet empty state.
  if (result.status === 403) return [];
  return null;
}

export function saveCoachingShare(educatorId: string, scopes: CoachingScope[]) {
  return platformAuthRequest<LearnerSharingGrant>(
    `/api/coaching/sharing/${encodeURIComponent(educatorId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ scopes }),
    },
  );
}

export function removeCoachingShare(educatorId: string) {
  return platformAuthRequest<LearnerSharingGrant>(
    `/api/coaching/sharing/${encodeURIComponent(educatorId)}`,
    { method: 'DELETE' },
  );
}

export function getLearnerAssignments(cursor?: string) {
  const query = new URLSearchParams({ limit: '50' });
  if (cursor) query.set('cursor', cursor);
  return platformFetchResult<{ assignments: Assignment[]; nextCursor?: string }>(
    `/api/assignments?${query.toString()}`,
  );
}

export function saveLearnerAssignmentStatus(
  assignmentId: string,
  status: Extract<Assignment['status'], 'assigned' | 'in_progress' | 'completed'>,
) {
  return platformAuthRequest<Assignment>(`/api/assignments/${encodeURIComponent(assignmentId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}
