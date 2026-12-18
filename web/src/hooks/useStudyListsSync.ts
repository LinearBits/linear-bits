import { useEffect } from 'react';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  syncStudyLists,
  useStudyLists,
  type StudyListsState,
} from '@/store/persistence/studyLists';
import { useAccountMarksSyncActive } from '@/store/persistence/sync/syncSession';

/**
 * Trigger initial study-list hydration once per settled account identity without
 * subscribing the caller to every list mutation.
 */
export function useEnsureStudyListsSynced(skip = false): void {
  const auth = useAuthOptional();
  const marksSyncActive = useAccountMarksSyncActive();
  const signedInKey =
    auth?.configured && !auth.loading && !auth.isAnonymous && auth.userId
      ? `${auth.userId}:${auth.identityEpoch ?? 0}`
      : 'guest';

  useEffect(() => {
    if (skip) return;
    void syncStudyLists(false, signedInKey);
  }, [signedInKey, skip, marksSyncActive]);
}

/**
 * Subscribe to the learner's custom study lists and trigger cloud sync
 * once whenever the signed-in identity settles or changes.
 */
export function useSyncedStudyLists(): StudyListsState {
  useEnsureStudyListsSynced(false);
  return useStudyLists();
}
