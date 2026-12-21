import { useCallback, useSyncExternalStore } from 'react';
import type { ReadResume } from '@/surfaces/career/resume/lib/resumeApi';
import type { ResumeStudioPersistedState } from '@/surfaces/career/resume/lib/resumeStore';

/**
 * The candidate résumé and JD analysed in one interview. The account's Resume
 * Studio state is the host's own résumé, so writing a candidate's upload there
 * replaced it (and seeded "Mock from résumé" with the candidate). Kept in memory
 * per session instead: nothing about the candidate outlives the tab.
 */
type CandidateResume = Partial<
  Pick<ResumeStudioPersistedState, 'resume' | 'atsScore' | 'questions' | 'targetRole'>
> & {
  jobDescription?: string;
  /** The full reading of an upload; the sample has none. */
  reading?: Pick<ReadResume, 'mapping' | 'unplaced'> | undefined;
};
const candidateResumes = new Map<string, CandidateResume>();
const candidateListeners = new Set<() => void>();
const subscribeCandidateResumes = (l: () => void) => {
  candidateListeners.add(l);
  return () => {
    candidateListeners.delete(l);
  };
};

export function useCandidateResume(
  key: string,
): [CandidateResume | null, (p: CandidateResume) => void] {
  const value = useSyncExternalStore(
    subscribeCandidateResumes,
    () => candidateResumes.get(key) ?? null,
    () => null,
  );
  const update = useCallback(
    (partial: CandidateResume) => {
      candidateResumes.set(key, { ...candidateResumes.get(key), ...partial });
      candidateListeners.forEach((l) => l());
    },
    [key],
  );
  return [value, update];
}

export function resetCandidateResumesForTests(): void {
  candidateResumes.clear();
}
