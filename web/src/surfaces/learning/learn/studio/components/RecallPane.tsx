import { ScanEyeIcon } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { cn } from '@/lib/utils/cn';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import { useWorkspaceAppearance } from '@/store/workspace';
import {
  useCodeStudioContent,
  useCodeStudioDraft,
  useCodeStudioEditor,
} from '../hooks/useCodeStudio';
import { useRecallDraftHandler } from '../hooks/useRecallDraftHandler';
import { SourceEmptyState } from './CodeStudioSourceNotice';
import { SolutionViewConsent } from '@/surfaces/learning/learn/premium/SolutionViewConsent';

const RecallEditorShell = lazy(() =>
  import('./RecallEditorShell').then((module) => ({ default: module.RecallEditorShell })),
);

/** Split reference/draft diff editor — used by Learn Recall tab and Overview. */
export function RecallPane({ className, showTitle }: { className?: string; showTitle?: boolean }) {
  const { reference, code, solutionView } = useCodeStudioContent();
  const {
    draft,
    score,
    blind,
    setBlind,
    peek,
    setPeek,
    persistDraft,
    timerRunning,
    setTimerRunning,
  } = useCodeStudioDraft();
  // The provider's draft ref, not a local one: the provider's recall shortcuts
  // act only for the editor bound to it, so a private ref left this pane with
  // no shortcuts at all.
  const { editorPrefs, setEditorPrefs, draftViewRef } = useCodeStudioEditor();
  const isMobile = useIsMobile();
  const { theme, themePreset } = useWorkspaceAppearance();
  const onDraftChange = useRecallDraftHandler();

  if (!reference) {
    if (solutionView?.needsConsent) {
      return (
        <div className={cn('grid min-h-0 flex-1 place-items-center p-6', className)}>
          <SolutionViewConsent gate={solutionView} title="Reference solution" />
        </div>
      );
    }
    return (
      <div className={cn('grid min-h-0 flex-1 place-items-center p-6', className)}>
        <SourceEmptyState
          icon={<ScanEyeIcon className="h-4 w-4" />}
          title="No source"
          hint="This problem has no solution to recall."
        />
      </div>
    );
  }

  const compact = editorPrefs.recallCompact !== false || isMobile;

  return (
    <div
      className={cn('recall-pane-shell flex min-h-0 flex-1 flex-col overflow-hidden', className)}
    >
      <Suspense fallback={<div role="status">Loading code editor…</div>}>
        <RecallEditorShell
          reference={reference}
          draft={draft}
          {...(code?.lang !== undefined ? { lang: code.lang } : {})}
          dark={theme === 'dark'}
          themeKey={themePreset}
          editorPrefs={editorPrefs}
          setEditorPrefs={setEditorPrefs}
          blind={blind}
          setBlind={setBlind}
          peek={peek}
          setPeek={setPeek}
          persistDraft={persistDraft}
          timerRunning={timerRunning}
          setTimerRunning={setTimerRunning}
          scorePct={Math.round(score)}
          onDraftChange={onDraftChange}
          compact={compact}
          draftViewRef={draftViewRef}
          {...(showTitle !== undefined ? { showToolbarTitle: showTitle } : {})}
        />
      </Suspense>
    </div>
  );
}
