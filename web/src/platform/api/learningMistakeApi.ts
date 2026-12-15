import { browserTimeZone } from './learningActivityApi';
import { platformFetchResult, type PlatformResult } from './platformClient';

export type MistakeSourceKind = 'problem' | 'mock_interview' | 'pattern_quest' | 'quiz';

export type MistakeRootCause =
  | 'edge_case'
  | 'complexity'
  | 'logic_bug'
  | 'pattern_mismatch'
  | 'communication'
  | 'star_framing'
  | 'other';

export interface MistakeJournalEntry {
  id: string;
  sourceKind: MistakeSourceKind;
  itemId: string;
  title: string;
  topic: string;
  rootCause: MistakeRootCause;
  promptExcerpt: string;
  takeaway: string;
  confidence: number;
  nextReviewAt: string;
  reviewCount: number;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StreakFreezeSummary {
  freezes: string[];
  monthlyAllowance: number;
  usedThisMonth: number;
  tokensAvailable: number;
  streak: number;
  streakWithFreezes: number;
  bestStreakWithFreezes: number;
}

export async function listMistakeJournal(
  includeResolved = false,
  limit = 100,
): Promise<PlatformResult<{ entries: MistakeJournalEntry[]; dueCount: number }>> {
  const qs = `?includeResolved=${includeResolved ? 'true' : 'false'}&limit=${limit}`;
  const res = await platformFetchResult<{ entries: MistakeJournalEntry[]; dueCount: number }>(
    `/api/learning/mistake-journal${qs}`,
  );
  if (!res.ok) return res;
  return {
    ok: true,
    status: res.status,
    data: {
      entries: res.data?.entries ?? [],
      dueCount: res.data?.dueCount ?? 0,
    },
  };
}

export async function createMistakeJournalEntry(input: {
  sourceKind: MistakeSourceKind;
  itemId?: string;
  title: string;
  topic?: string;
  rootCause: MistakeRootCause;
  promptExcerpt?: string;
  takeaway: string;
  confidence?: number;
}): Promise<PlatformResult<MistakeJournalEntry>> {
  const res = await platformFetchResult<{ entry: MistakeJournalEntry }>(
    '/api/learning/mistake-journal',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) return res;
  if (!res.data?.entry) return { ok: false, status: 500, error: 'Missing entry in response' };
  return { ok: true, status: res.status, data: res.data.entry };
}

export async function updateMistakeJournalEntry(
  id: string,
  patch: {
    takeaway?: string;
    rootCause?: MistakeRootCause;
    confidence?: number;
    advanceReview?: boolean;
    resolve?: boolean;
    reopen?: boolean;
  },
): Promise<PlatformResult<MistakeJournalEntry>> {
  const res = await platformFetchResult<{ entry: MistakeJournalEntry }>(
    `/api/learning/mistake-journal/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  if (!res.ok) return res;
  if (!res.data?.entry) return { ok: false, status: 500, error: 'Missing entry in response' };
  return { ok: true, status: res.status, data: res.data.entry };
}

export async function deleteMistakeJournalEntry(
  id: string,
): Promise<PlatformResult<{ deleted: boolean }>> {
  return platformFetchResult<{ deleted: boolean }>(
    `/api/learning/mistake-journal/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}

/** "Today", "yesterday" and the monthly allowance are counted on the browser's calendar. */
function streakFreezesPath(): string {
  return `/api/learning/streak-freezes?tz=${encodeURIComponent(browserTimeZone())}`;
}

export async function getStreakFreezes(): Promise<PlatformResult<StreakFreezeSummary>> {
  return platformFetchResult<StreakFreezeSummary>(streakFreezesPath());
}

export async function activateStreakFreeze(
  date?: string,
): Promise<PlatformResult<StreakFreezeSummary>> {
  return platformFetchResult<StreakFreezeSummary>(streakFreezesPath(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(date ? { date } : {}),
  });
}
