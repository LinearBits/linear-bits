/**
 * Debrief workspace strip — floats above the console status bar once the room
 * closes. Shows score-so-far, unscored criteria, and coverage; carries the
 * final recommendation and a Finish action so completing the writeup is the
 * obvious next step. Gated behind the 'debrief' feature (default on).
 */
import { useMemo, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { BriefcaseBusinessIcon, ClipboardCheckIcon, FileTextIcon, HomeIcon } from 'lucide-react';
import { QuickLogMistakeButton } from '@/components/shared/QuickLogMistakeButton';
import { createMistakeJournalEntry } from '@/platform/api/learningMistakeApi';
import { SaveDebriefToJobDialog } from './SaveDebriefToJobDialog';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useWorkspaceNavigation } from '@/store/workspace';
import type { Recommendation } from '@/platform/api/interviewApi';
import { StudioStatusChip } from '@/shell/studioPrimitives';
import { RECOMMENDATIONS } from './interviewDomain';
import { useConsoleConfig, useFeatureEnabled } from './consoleConfig';
import { getRubricTemplate } from './logic/rubricTemplates';
import { scoreRubric } from './logic/scoreRubric';
import { computeCoverage } from './logic/questionCoverage';
import { summarizeDebrief } from './logic/buildDebrief';
import { useStudioSessionActions, useStudioSessionData } from './StudioSessionProvider';
import { exitPractice, useStudioField } from './studioStore';
import { clearDebriefSession } from '@/store/interview/debriefSession';
import { requestInterviewPanel } from '../board/ideaInterviewPanels';

const ACTION_BTN = cn(
  'inline-flex h-7 shrink-0 items-center gap-1 rounded-theme border border-border bg-secondary px-2 font-medium text-ink2 transition-colors hover:bg-muted hover:text-ink',
  chromeText.xs,
);

export function DebriefSummaryBar() {
  const runtime = useAppRuntime();
  const debriefMode = useStudioField('debriefMode');
  const collab = useCanvasCollab();
  const enabled = useFeatureEnabled('debrief');
  const config = useConsoleConfig();
  const templatesEnabled = useFeatureEnabled('scorecardTemplates');
  const { sessionId, patch } = useStudioSessionActions();
  const { rubric, questions, recommendation } = useStudioSessionData();
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  // Clear of the pinned question cue strip and above the board's own bottom row
  // (zoom, minimap).
  const bottomOffset = 'calc(var(--pinned-dock-bottom, 0px) + 3.75rem)';
  const { goHome } = useWorkspaceNavigation();

  const summary = useMemo(() => {
    const score = scoreRubric(
      rubric,
      templatesEnabled ? getRubricTemplate(config.rubricTemplateId) : null,
    );
    return summarizeDebrief({
      rubric,
      score,
      coverage: computeCoverage(questions),
      recommendation,
    });
  }, [rubric, questions, recommendation, config.rubricTemplateId, templatesEnabled]);

  if (!debriefMode || collab.isCollaborating || !enabled) return null;

  const finish = () => {
    // Flush the recommendation (and any pending edits) before leaving debrief.
    patch({ recommendation }, 0);
    clearDebriefSession(runtime);
    // exitPractice clears debrief AND any lingering practice run — leaving a
    // stale practiceMode here would re-seed the next studio visit as practice.
    exitPractice(runtime);
    goHome();
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-3"
      style={{ bottom: bottomOffset }}
      data-testid="debrief-summary-bar"
    >
      <div className="pointer-events-auto flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-theme border border-border bg-card px-3 py-2 shadow-theme-md">
        <span className="flex min-w-0 items-center gap-2">
          <span className="grid size-7 shrink-0 place-items-center rounded-theme bg-primary/10 text-primary">
            <ClipboardCheckIcon className="h-3.5 w-3.5" />
          </span>
          <span className="grid min-w-0 gap-0.5 leading-none">
            <span className={cn('font-semibold text-ink', chromeText.sm)}>Debrief</span>
            <span className={cn('truncate text-muted-foreground', chromeText['2xs'])}>
              {sessionId
                ? 'Cards stay editable and keep saving.'
                : 'This session isn’t saved — download the recap before you leave.'}
            </span>
          </span>
        </span>

        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <StudioStatusChip label="SCORE" value={summary.scoreLabel} tone="accent" />
          <StudioStatusChip
            label="UNSCORED"
            value={summary.unscoredCount}
            tone={summary.unscoredCount > 0 ? 'warning' : 'success'}
          />
          <StudioStatusChip label="COVERAGE" value={summary.coverageLabel} />
        </span>

        <label className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className={cn('text-muted-foreground', chromeText.xs)}>Recommendation</span>
          <select
            value={recommendation}
            onChange={(e) => patch({ recommendation: e.target.value as Recommendation })}
            aria-label="Final recommendation"
            className={cn(
              'h-7 min-w-0 max-w-full rounded-theme border border-border bg-secondary px-1.5 text-ink outline-none focus:border-[var(--focus-ring)]',
              chromeText.xs,
            )}
          >
            <option value="">Undecided</option>
            {RECOMMENDATIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>

        <div
          role="group"
          aria-label="Debrief actions"
          className="flex min-w-0 flex-wrap items-center gap-1.5"
        >
          <QuickLogMistakeButton
            sourceKind="mock_interview"
            itemId={sessionId ?? ''}
            defaultTitle="Mock interview debrief"
            defaultRootCause="communication"
            className={ACTION_BTN}
            label="Log mistake"
            onSubmit={createMistakeJournalEntry}
          />
          <button
            tabIndex={0}
            type="button"
            onClick={() => setSyncDialogOpen(true)}
            className={ACTION_BTN}
          >
            <BriefcaseBusinessIcon className="h-3 w-3" />
            Save to Job Tracker
          </button>
          <Tooltip label="Open the recap card to copy or download the debrief">
            <button
              tabIndex={0}
              type="button"
              onClick={() => requestInterviewPanel('recap')}
              aria-label="Export — open the recap card to copy or download the debrief"
              className={ACTION_BTN}
            >
              <FileTextIcon className="h-3 w-3" />
              Export
            </button>
          </Tooltip>
          <button
            tabIndex={0}
            type="button"
            onClick={finish}
            data-testid="debrief-finish"
            className={cn(
              'inline-flex h-7 shrink-0 items-center gap-1 rounded-theme bg-primary px-2.5 font-semibold text-primary-foreground transition-opacity hover:opacity-90',
              chromeText.xs,
            )}
          >
            <HomeIcon className="h-3 w-3" />
            Finish debrief
          </button>
        </div>
      </div>
      <SaveDebriefToJobDialog
        open={syncDialogOpen}
        onClose={() => setSyncDialogOpen(false)}
        sessionId={sessionId}
        defaultFeedback={`Score: ${summary.scoreLabel} · Coverage: ${summary.coverageLabel}${recommendation ? ` · Recommendation: ${recommendation}` : ''}`}
      />
    </div>
  );
}
