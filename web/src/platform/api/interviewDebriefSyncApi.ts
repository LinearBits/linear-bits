import { platformFetchResult, type PlatformResult } from './platformClient';

export interface ActiveJobApplicationOption {
  id: string;
  jobTitle: string;
  jobCompany: string;
  status: string;
}

export interface SavePrepFromSessionInput {
  sessionId?: string;
  mode?: string;
  topic?: string;
  prompt?: string;
  roundName: string;
  roundType:
    | 'recruiter'
    | 'technical'
    | 'system_design'
    | 'behavioral'
    | 'hiring_manager'
    | 'onsite'
    | 'final'
    | 'other';
  score?: number | null;
  feedback?: string;
  strengths?: string[];
  improvements?: string[];
  recommendedProblemIds?: string[];
  boardSummary?: string;
  durationMinutes?: number;
}

export async function listActiveJobApplicationsForDebrief(): Promise<
  PlatformResult<ActiveJobApplicationOption[]>
> {
  const res = await platformFetchResult<{ applications?: ActiveJobApplicationOption[] }>(
    '/api/jobs/applications?limit=50&offset=0',
  );
  if (!res.ok) return res;
  const rows = (res.data?.applications ?? []).filter(
    (app) => app.status !== 'rejected' && app.status !== 'withdrawn',
  );
  return { ok: true, status: res.status, data: rows };
}

export async function saveInterviewDebriefToApplication(
  applicationId: string,
  payload: SavePrepFromSessionInput,
): Promise<PlatformResult<{ note: { id: string } }>> {
  return platformFetchResult<{ note: { id: string } }>(
    `/api/jobs/applications/${encodeURIComponent(applicationId)}/prep-from-session`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
}
