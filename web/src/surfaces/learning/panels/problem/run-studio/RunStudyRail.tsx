import { Maximize2, Minimize2 } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { ProblemTagsButton } from '@/surfaces/learning/learn/marks/ProblemTagsButton';
import { ProblemScratchButton } from '@/shell/ProblemScratchButton';
import { SubmissionHistoryPopover } from '@/surfaces/learning/learn/submissions/SubmissionHistoryPopover';
import { cn, CTRL_BTN, nodeText } from './runStudioStyles';
import { CodeInsightPopover } from './CodeInsightPopover';
import { OutlinePopover } from './OutlinePopover';
import { RunHistoryPopover } from './RunHistoryPopover';
import { StudyNotesPopover } from './StudyNotesPopover';
import { ToolbarPopoverSideContext } from '@/components/shared/ToolbarPopover';
import type { RunHistoryEntry } from '@/store/persistence/runHistory';

/**
 * Study-tools cluster on the run header: outline, history, submissions,
 * notes, and focus. Bringing a folded console back is the console dock's job.
 *
 * Icon-only by design: every trigger already carries a tooltip and an
 * aria-label, and the sub-8px captions this cluster used to print under them
 * were decoration no one could read.
 */
export function RunStudyRail({
  draft,
  lang,
  onJump,
  history,
  shapeOnlyCases,
  onClearHistory,
  itemId,
  onRestoreSubmission,
  showFocus,
  focusMode,
  onToggleFocusMode,
}: {
  draft: string;
  lang: string;
  onJump: (line: number) => void;
  history: RunHistoryEntry[];
  shapeOnlyCases: boolean;
  onClearHistory: () => void;
  itemId: string;
  onRestoreSubmission: (code: string) => void;
  showFocus: boolean;
  focusMode: boolean;
  onToggleFocusMode: () => void;
}) {
  return (
    <ToolbarPopoverSideContext.Provider value="left">
      <aside className="tal-run__study-rail tal-run__study-rail--bar">
        <div key={itemId} className="tal-run__study-cluster" role="group" aria-label="Study tools">
          <span className="tal-run__dock-section-label" aria-hidden>
            Study
          </span>
          <OutlinePopover code={draft} lang={lang} onJump={onJump} />
          <CodeInsightPopover code={draft} lang={lang} lastRunMs={history[0]?.ms} onJump={onJump} />
          <RunHistoryPopover
            entries={history}
            shapeOnlyCases={shapeOnlyCases}
            onClear={onClearHistory}
          />
          <SubmissionHistoryPopover
            itemId={itemId}
            entries={history}
            shapeOnlyCases={shapeOnlyCases}
            activeLanguage={lang}
            onRestore={onRestoreSubmission}
          />
          <StudyNotesPopover itemId={itemId} />
          <ProblemScratchButton itemId={itemId} variant="rail" />
          <ProblemTagsButton itemId={itemId} variant="rail" />
          <ProblemSaveButton itemId={itemId} variant="rail" />
        </div>
        {showFocus ? (
          <Tooltip label={focusMode ? 'Exit focus mode (Esc)' : 'Focus editor'} side="left">
            <button
              type="button"
              className={cn(
                CTRL_BTN,
                nodeText['2xs'],
                'tal-run__focus-toggle',
                focusMode && 'tal-run__control--active',
              )}
              aria-label={focusMode ? 'Exit focus mode (Esc)' : 'Enter focus mode'}
              aria-pressed={focusMode}
              onClick={onToggleFocusMode}
            >
              {focusMode ? (
                <Minimize2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              ) : (
                <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              )}
              <span className="tal-run__dock-label" aria-hidden>
                {focusMode ? 'Exit focus' : 'Focus'}
              </span>
            </button>
          </Tooltip>
        ) : null}
      </aside>
    </ToolbarPopoverSideContext.Provider>
  );
}
