import { useCallback, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import {
  INTERVIEW_PREP_STORAGE_KEY,
  interviewPrepDraftForBoard,
  prepHasUnsavedWork,
  prepNamesBoard,
} from '@/lib/interview/interviewLaunch';
import type { InterviewSummary } from '@/platform/api/interviewApi';
import { requestResume } from '@/store/navigation/resumeHandoff';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { useWorkspaceNavigation } from '@/store/workspace';
import {
  seedInterviewPrepFromResume,
  type useResumeStudioState,
} from '@/surfaces/career/resume/lib/resumeStore';
import { phaseOf } from '../sessions';

type ResumeState = ReturnType<typeof useResumeStudioState>[0];

/**
 * Shared board & interview launch actions reused by the unified Collaboration Hub's
 * Overview and Boards panels so session resume, draft replace prompts, Practice runs,
 * and Resume Studio mocks share one implementation.
 */
export function useCollabBoardActions(onCloseHub: () => void, resumeStudioState?: ResumeState) {
  const runtime = useAppRuntime();
  const { enterCanvas } = useWorkspaceNavigation();
  const [practiceError, setPracticeError] = useState<string | null>(null);

  const openSession = useCallback(
    (session: InterviewSummary) => {
      if (phaseOf(session) === 'draft') {
        const stored = readStorageJson<unknown>(INTERVIEW_PREP_STORAGE_KEY, null);
        const proceed = () => {
          if (!prepNamesBoard(stored, session.id)) {
            writeStorageJson(
              INTERVIEW_PREP_STORAGE_KEY,
              interviewPrepDraftForBoard(session.id, session.brief ?? {}),
            );
          }
          onCloseHub();
          enterCanvas();
        };
        if (!prepNamesBoard(stored, session.id) && prepHasUnsavedWork(stored)) {
          void requestConfirm({
            title: 'Replace interview prep draft?',
            body: 'Replace the interview prep you are drafting? Its candidate, brief and question edits will be lost.',
            confirmLabel: 'Replace draft',
            tone: 'danger',
          }).then((ok) => {
            if (ok) proceed();
          });
          return;
        }
        proceed();
        return;
      }
      requestResume(session, runtime);
      onCloseHub();
      enterCanvas();
    },
    [enterCanvas, onCloseHub, runtime],
  );

  const startPracticeRun = useCallback(() => {
    setPracticeError(null);
    void Promise.all([import('@/store/interview/prepDraftStore'), import('../console/studioStore')])
      .then(([prep, studio]) => {
        studio.startPractice(prep.getPrepConfig(runtime), runtime);
        onCloseHub();
        enterCanvas();
      })
      .catch((error: unknown) => {
        if (reloadOnceForStaleChunk(error)) return;
        setPracticeError('Practice could not open. Check your connection and try again.');
      });
  }, [enterCanvas, onCloseHub, runtime]);

  const startMockFromResume = useCallback(() => {
    if (!resumeStudioState?.resume) {
      setPracticeError('Save a resume in Resume Studio before starting a mock.');
      return;
    }
    setPracticeError(null);
    seedInterviewPrepFromResume(resumeStudioState);
    void Promise.all([import('@/store/interview/prepDraftStore'), import('../console/studioStore')])
      .then(([prep, studio]) => {
        prep.reloadPrepDraftFromStorage(runtime);
        studio.startPractice(prep.getPrepConfig(runtime), runtime);
        onCloseHub();
        enterCanvas();
      })
      .catch((error: unknown) => {
        if (reloadOnceForStaleChunk(error)) return;
        setPracticeError('Practice could not open. Check your connection and try again.');
      });
  }, [enterCanvas, onCloseHub, resumeStudioState, runtime]);

  return {
    openSession,
    startPracticeRun,
    startMockFromResume,
    practiceError,
    setPracticeError,
  };
}
