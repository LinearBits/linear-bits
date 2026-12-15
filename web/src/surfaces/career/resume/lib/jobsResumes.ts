import { toLearnResumeMapping } from '@/surfaces/career/resume/lib/learnResumeAdapter';
import { getResumeRecord, listResumeRecords, type ResumeSummary } from '@/platform/api/resumesApi';
import type { AtsScoreBreakdown, ResumeMapping } from '@/lib/resume/types';
import { calculateClientAtsScore } from '@/lib/resume/resumeGrade';

/** A Jobs résumé read into Learn's shape, with the shared strength score. */
export interface JobsResumeForLearn {
  id: string;
  title: string;
  resume: ResumeMapping;
  score: AtsScoreBreakdown;
}

/** The viewer's Jobs résumés, newest first; null when the read fails. */
async function readJobsResumes(): Promise<ResumeSummary[] | null> {
  const res = await listResumeRecords();
  if (!res.ok || !Array.isArray(res.data)) return null;
  return [...res.data].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
}

/** The viewer's Jobs résumés, newest first; empty when the read fails. */
export async function listJobsResumes(): Promise<ResumeSummary[]> {
  return (await readJobsResumes()) ?? [];
}

/** One Jobs résumé translated for Learn; null when it can't be read. */
export async function loadJobsResume(id: string): Promise<JobsResumeForLearn | null> {
  const res = await getResumeRecord(id);
  if (!res.ok || !res.data?.mapping) return null;
  const resume = toLearnResumeMapping(res.data.mapping);
  return { id: res.data.id, title: res.data.title, resume, score: calculateClientAtsScore(resume) };
}

/**
 * The viewer's newest Jobs résumé, or null when they have none. A failed read
 * throws instead of answering "no résumé", so it is never cached as one.
 */
export async function readLatestJobsResume(): Promise<JobsResumeForLearn | null> {
  const list = await readJobsResumes();
  if (!list) throw new Error('Could not list the Jobs résumés');
  if (!list[0]) return null;
  const latest = await loadJobsResume(list[0].id);
  if (!latest) throw new Error('Could not read the newest Jobs résumé');
  return latest;
}
