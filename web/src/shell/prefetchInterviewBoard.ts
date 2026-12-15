let warming: Promise<unknown> | null = null;

/**
 * Warm the board's chunks (the workspace shell and the board stage) on intent
 * to open it — a hover or focus on a control that leads there — so the click
 * does not start a cold waterfall. Memoized; a failed fetch is retried on the
 * next intent. Kept out of `openInterviewCanvas` (which the account menu and
 * pricing page import) so the board's graph never loops back through them.
 */
export function prefetchInterviewBoard(): void {
  warming ??= Promise.all([
    import('@/shell/workspace/WorkspaceRoot'),
    import('@/surfaces/career/interview/board/InterviewBoardStage'),
  ]).catch(() => {
    warming = null;
  });
}
