import { ProblemScratchButton } from '@/shell/ProblemScratchButton';
import { SubmissionHistoryPopover } from '@/surfaces/learning/learn/submissions/SubmissionHistoryPopover';
import { ToolbarPopoverSideContext } from '@/components/shared/ToolbarPopover';
import type { RunHistoryEntry } from '@/store/persistence/runHistory';
import { CodeInsightPopover } from '@/surfaces/learning/learn/problems/CodeInsightPopover';
import { OutlinePopover } from './OutlinePopover';
import { RunHistoryPopover } from './RunHistoryPopover';
import { StudyNotesPopover } from './StudyNotesPopover';

/**
 * Study tools on the editor rail: outline, insight, past runs, submissions, notes
 * and the scratchpad. Tags and Save describe the problem, so they sit on its header.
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
}: {
  draft: string;
  lang: string;
  onJump: (line: number) => void;
  history: RunHistoryEntry[];
  shapeOnlyCases: boolean;
  onClearHistory: () => void;
  itemId: string;
  onRestoreSubmission: (code: string) => void;
}) {
  return (
    <ToolbarPopoverSideContext.Provider value="left">
      <div key={itemId} className="tal-run__rail-group" role="group" aria-label="Study tools">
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
      </div>
    </ToolbarPopoverSideContext.Provider>
  );
}
