import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

interface PrefetchInterviewBoardState {
  warming: Promise<unknown> | null;
}

const PREFETCH_INTERVIEW_BOARD_TOKEN = createRuntimeToken<PrefetchInterviewBoardState>(
  'shell/prefetchInterviewBoard',
);

/**
 * Warm the board's chunks (the workspace shell and the board stage) on intent
 * to open it — a hover or focus on a control that leads there — so the click
 * does not start a cold waterfall. Memoized per runtime; a failed fetch is
 * retried on the next intent. Kept out of `openInterviewCanvas` (which the
 * account menu and pricing page import) so the board's graph never loops back
 * through them.
 */
export function prefetchInterviewBoard(runtime: AppRuntime = currentAppRuntime()): void {
  const start = (onError?: () => void) =>
    Promise.all([
      import('@/shell/workspace/WorkspaceRoot'),
      import('@/surfaces/career/interview/board/InterviewBoardStage'),
    ]).catch(() => {
      onError?.();
    });
  const state = runtime.get(PREFETCH_INTERVIEW_BOARD_TOKEN, () => ({ warming: null }));
  state.warming ??= start(() => {
    state.warming = null;
  });
}
