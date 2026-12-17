import { useEffect } from 'react';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  syncStudyLists,
  useStudyLists,
  type StudyListsState,
} from '@/store/persistence/studyLists';

/**
 * Subscribe to the learner's custom study lists and trigger cloud sync
 * whenever the signed-in identity settles or changes.
 */
export function useSyncedStudyLists(): StudyListsState {
  const auth = useAuthOptional();
  const state = useStudyLists();
  const signedInKey =
    auth?.configured && !auth.loading && !auth.isAnonymous && auth.userId
      ? `${auth.userId}:${auth.identityEpoch}`
      : 'guest';

  useEffect(() => {
    void syncStudyLists(signedInKey !== 'guest');
  }, [signedInKey]);

  return state;
}
