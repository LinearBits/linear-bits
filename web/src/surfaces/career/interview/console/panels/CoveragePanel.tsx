import { useMemo } from 'react';
import { ListChecksIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { clamp } from '@/lib/utils/clamp';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_SHELL } from '@/components/shared/nodeui';
import { StudioEmpty, StudioStatusChip } from '@/shell/studioPrimitives';
import { studioChrome } from '@/shell/studioChrome';
import { useStudioSessionData } from '../StudioSessionProvider';
import { hostPanel } from '../hostPanel';
import { computeCoverage } from '../logic/questionCoverage';

/**
 * Shared coverage progress bar — one token set (muted track, primary fill,
 * good when complete) so the panel and the dock coach read identically.
 */
function CoverageBar({
  percent,
  complete = false,
  height = 'h-1.5',
  className,
}: {
  percent: number;
  complete?: boolean;
  height?: string;
  className?: string;
}) {
  const pct = clamp(Math.round(percent), 0, 100);
  return (
    <div className={cn('overflow-hidden rounded-full bg-muted', height, className)}>
      <div
        className={cn(
          'h-full rounded-full transition-[width]',
          complete ? 'bg-good' : 'bg-primary',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function CoverageBody() {
  const { questions } = useStudioSessionData();
  const coverage = useMemo(() => computeCoverage(questions), [questions]);

  if (coverage.total === 0) {
    return (
      <StudioEmpty
        title="No questions to track"
        description="Add questions to the bank, then this tracks what you've covered across categories."
        icon={ListChecksIcon}
      />
    );
  }

  return (
    <div className="interview-coverage flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className={cn('font-semibold text-ink', chromeText.sm)}>
          {coverage.asked}/{coverage.total} asked
        </span>
        <StudioStatusChip label="COVERAGE" value={`${coverage.percent}%`} tone="accent" />
      </div>
      <CoverageBar percent={coverage.percent} />

      <div className="flex flex-col gap-1.5">
        {coverage.byCategory.map((c) => {
          const pct = c.total > 0 ? Math.round((c.asked / c.total) * 100) : 0;
          return (
            <div key={c.category} className="flex flex-col gap-0.5">
              <div className={cn('flex items-center justify-between', chromeText.xs)}>
                <span className="capitalize text-ink2">{c.category}</span>
                <span className="font-mono text-muted-foreground">
                  {c.asked}/{c.total}
                </span>
              </div>
              <CoverageBar percent={pct} complete={pct === 100} height="h-1" />
            </div>
          );
        })}
      </div>

      {coverage.pendingQuestions.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className={studioChrome.sectionLabel}>Still to ask</span>
          <ul className="flex flex-col gap-1">
            {coverage.pendingQuestions.slice(0, 8).map((q) => (
              <li
                key={q.id}
                className={cn(
                  'flex items-center gap-1.5 border border-edge bg-muted px-2 py-1 text-ink',
                  RADIUS_SHELL,
                  chromeText.sm,
                )}
              >
                <span
                  className={cn(
                    'shrink-0 rounded border border-edge px-1 py-0.5 capitalize text-muted-foreground',
                    chromeText.xs,
                  )}
                >
                  {q.category}
                </span>
                <span className="min-w-0 truncate">{q.text}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export const InterviewCoveragePanelBody = hostPanel('Coverage', CoverageBody);
