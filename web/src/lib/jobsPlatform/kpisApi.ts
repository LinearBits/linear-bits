import {
  platformFetchStatus,
  requireDocument,
  type FetchResult,
} from '@linearbits/shared/api/client';

/**
 * Jobs platform overview KPIs shared by the Admin Dashboard summary and the
 * sibling `../linear-job-oss/web/jobsPlatform` operator console.
 */
export type JobsKpis = {
  generatedAt: string;
  catalog: {
    boards: number;
    pollEnabledBoards: number;
    pollFailedBoards: number;
    visibleJobs: number;
    newJobs24h: number;
    hiddenNotIT: number;
    hiddenByOperator: number;
    keptByOperator: number;
    unclassified: number;
    /** Minutes since the most recent poll of any poll-enabled board; null before the first. */
    pollStaleMinutes: number | null;
  };
  byRole: Partial<Record<string, number>>;
  candidates: {
    applications: number;
    applications7d: number;
    resumes: number;
    savedSearches: number;
    activeExtensionTokens: number;
  };
  employers: {
    organizations: number;
    verified: number;
    manualPending: number;
    publishedPostings: number;
    submissions7d: number;
  };
  credits: { spent30d: number; granted30d: number };
  outbox: {
    notificationPending: number;
    notificationDead: number;
    forwardPending: number;
    forwardStuck: number;
    emailApplyNeedsReview: number;
  };
};

const INVALID = 'The Jobs API returned an unexpected response.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function fetchJobsKpis(): Promise<FetchResult<JobsKpis>> {
  const res = await platformFetchStatus<JobsKpis>('/api/jobs/admin/kpis');
  const doc = requireDocument(
    res,
    ['catalog', 'candidates', 'employers', 'credits', 'outbox'],
    INVALID,
  );
  if (!doc.ok) return doc;
  return {
    ...doc,
    data: { ...doc.data, byRole: isRecord(doc.data.byRole) ? doc.data.byRole : {} },
  };
}
