import { useMemo, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { DownloadIcon, FileTextIcon, RefreshCwIcon } from 'lucide-react';
import { writeClipboardText } from '@/platform/clipboard';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { StudioStatusChip } from '@/shell/studioPrimitives';
import {
  getTimelineEvents,
  useCandidateBeatCount,
  useTimelineEventCount,
} from '../sessionTimeline';
import { useStudioSessionData, useStudioSessionMeta } from '../StudioSessionProvider';
import { hostPanel } from '../hostPanel';
import { recommendationLabel } from '../interviewDomain';
import { useConsoleConfig, useFeatureEnabled } from '../consoleConfig';
import { useRubricTemplate } from '../logic/rubricLibrary';
import { scoreRubric } from '../logic/scoreRubric';
import { computeCoverage } from '../logic/questionCoverage';
import { parseNotes } from '../logic/noteEntries';
import { buildDebrief } from '../logic/buildDebrief';
import { useTransientValue } from '@/hooks/useTransientValue';
import { downloadBlob } from '@/lib/utils/downloadBlob';

function RecapBody() {
  const runtime = useAppRuntime();
  // Notes and the beat log change constantly during a live interview; the
  // markdown that needs them is only built when the host copies or downloads.
  const beatCount = useTimelineEventCount();
  const {
    brief,
    questions: sessionQuestions,
    rubric: sessionRubric,
    recommendation,
  } = useStudioSessionData();
  const { sessionId, loading, refresh: refreshSession, getNotes } = useStudioSessionMeta();
  const config = useConsoleConfig();
  const templatesEnabled = useFeatureEnabled('scorecardTemplates');
  const [copied, flashCopied] = useTransientValue(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const rubric = useMemo(() => sessionRubric ?? [], [sessionRubric]);
  const questions = useMemo(() => sessionQuestions ?? [], [sessionQuestions]);
  const template = useRubricTemplate(config.rubricTemplateId);
  const score = useMemo(
    () => scoreRubric(rubric, templatesEnabled ? template : null),
    [rubric, template, templatesEnabled],
  );
  const coverage = useMemo(() => computeCoverage(questions), [questions]);
  // From the store's counter, not the array: the beat log is capped, so a long
  // session would under-report the trail in the artifact the host hands off.
  const candidateInteractions = useCandidateBeatCount();

  const buildRecapText = () => {
    const parsedNotes = parseNotes(getNotes());
    return buildDebrief({
      brief,
      questions,
      rubric,
      score,
      coverage,
      recommendation,
      entries: parsedNotes.entries,
      freeNotes: parsedNotes.freeText,
      beats: getTimelineEvents(runtime).map((e) => ({ at: e.at, kind: e.kind, label: e.label })),
    });
  };

  // A practice debrief is local-only: `refresh()` returns before it even
  // sets `loading`, so a Refresh button there is permanently dead. Hide it
  // rather than disable it — there is nothing server-backed to re-read.
  const canRefresh = sessionId != null;
  const refresh = () => {
    void refreshSession();
  };

  const downloadMarkdown = () => {
    downloadBlob(
      'interview-debrief.md',
      new Blob([buildRecapText()], { type: 'text/markdown;charset=utf-8' }),
    );
  };

  const copyRecap = async () => {
    setCopyFailed(false);
    try {
      await writeClipboardText(buildRecapText());
      flashCopied(true, 1400);
    } catch {
      // A denied permission or a non-secure context left the button reading
      // "Copy" with nothing on the clipboard — and the host pasted stale text
      // into the hiring thread believing the debrief was there.
      setCopyFailed(true);
    }
  };

  return (
    <div className="interview-recap-node flex h-full min-h-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <StudioStatusChip label="ASKED" value={`${coverage.asked}/${coverage.total}`} />
        {/* An unscored rubric is not 0.0/5 — same guard the debrief summary and
            the exported markdown use. */}
        <StudioStatusChip
          label="SCORE"
          value={score.scoredCount > 0 ? `${score.weighted.toFixed(1)}/5` : '—'}
          tone="accent"
        />
        <StudioStatusChip label="COVERAGE" value={`${coverage.percent}%`} />
        <StudioStatusChip label="BEATS" value={beatCount} />
        <StudioStatusChip label="ACTIVITY" value={candidateInteractions} tone="accent" />
      </div>
      <p className={cn('min-h-5 truncate text-ink2', chromeText.xs)}>
        {recommendationLabel(recommendation) || 'Recommendation not selected'}
      </p>
      {copyFailed ? (
        <p role="alert" className={cn('text-bad', chromeText.xs)}>
          Copy failed — use Download debrief instead.
        </p>
      ) : null}
      <div className="mt-auto flex items-center gap-1.5">
        {canRefresh ? (
          <button
            tabIndex={loading ? -1 : 0}
            type="button"
            onClick={refresh}
            disabled={loading}
            className={cn(
              'inline-flex h-[26px] flex-1 items-center justify-center gap-1 rounded-theme border border-border px-2 text-muted-foreground hover:bg-secondary hover:text-ink disabled:opacity-60',
              chromeText.xs,
            )}
          >
            <RefreshCwIcon className={cn('h-3 w-3', loading && 'animate-spin')} />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          onClick={() => void copyRecap()}
          className={cn(
            'inline-flex h-[26px] flex-1 items-center justify-center gap-1 rounded-theme border border-border px-2 text-muted-foreground hover:bg-secondary hover:text-ink',
            chromeText.xs,
          )}
        >
          <FileTextIcon className="h-3 w-3" />
          {copied && !copyFailed ? 'Copied' : 'Copy'}
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={downloadMarkdown}
          className={cn(
            'inline-flex h-[26px] flex-1 items-center justify-center gap-1 rounded-theme bg-primary px-2 font-semibold text-primary-foreground',
            chromeText.xs,
          )}
        >
          <DownloadIcon className="h-3 w-3" />
          Download debrief
        </button>
      </div>
    </div>
  );
}

// Routed through hostPanel so the body gets the shared scroll container: in a
// short docked cell the mt-auto action row was clipped, not scrolled, before.
export const InterviewRecapPanelBody = hostPanel('Session recap', RecapBody);
