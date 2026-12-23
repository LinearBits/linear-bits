import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  PinIcon,
  PlusIcon,
  SparklesIcon,
  TargetIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL, RADIUS_SHELL } from '@/components/shared/nodeui';
import type { InterviewQuestion } from '@/platform/api/interviewApi';
import { StudioSection } from '@/shell/studioPrimitives';
import type { ExtractedQuestion, InsightItem, ResumeInsights } from '../analysis/types';

function InsightList({
  title,
  items,
  icon: Icon,
  tone,
  empty,
}: {
  title: string;
  items: InsightItem[];
  icon: typeof TargetIcon;
  tone: string;
  empty?: string;
}) {
  if (items.length === 0 && !empty) return null;
  return (
    <StudioSection title={title} defaultOpen>
      {items.length === 0 ? (
        <p className={cn('text-muted-foreground', chromeText.xs)}>{empty}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {items.map((it) => (
            <li key={it.id} className="flex items-start gap-1.5">
              <Icon className={cn('mt-0.5 h-3 w-3 shrink-0', tone)} />
              <span className="min-w-0">
                <span className={cn('block font-medium text-ink', chromeText.sm)}>{it.label}</span>
                <span className={cn('block text-muted-foreground', chromeText.xs)}>
                  {it.detail}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </StudioSection>
  );
}

export function ResumeInsightsResults({
  insights,
  pinnedNotice,
  extractionEnabled,
  extracted,
  onPinInsightsToBoard,
  onAddQuestions,
}: {
  insights: ResumeInsights;
  pinnedNotice: boolean;
  extractionEnabled: boolean;
  extracted: ExtractedQuestion[];
  onPinInsightsToBoard: () => void;
  onAddQuestions: (texts: { text: string; category: InterviewQuestion['category'] }[]) => void;
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        {insights.summary ? (
          <p className={cn('text-ink2 flex-1', chromeText.sm)}>{insights.summary}</p>
        ) : (
          <span />
        )}
        <button
          tabIndex={0}
          type="button"
          onClick={onPinInsightsToBoard}
          className={cn(
            'inline-flex shrink-0 items-center gap-1 border border-edge bg-secondary px-2 py-1 font-medium text-ink2 hover:text-ink',
            RADIUS_CTRL,
            chromeText.xs,
          )}
        >
          <PinIcon className="h-3 w-3 text-primary" />
          <span>{pinnedNotice ? 'Pinned to board' : 'Pin brief'}</span>
        </button>
      </div>

      <InsightList
        title="Gaps to probe"
        items={insights.gaps}
        icon={AlertTriangleIcon}
        tone="text-warn"
        empty="No obvious gaps surfaced from this JD."
      />
      <InsightList
        title="Areas to probe"
        items={insights.probes}
        icon={TargetIcon}
        tone="text-primary"
      />
      <InsightList
        title="Highlights"
        items={insights.highlights}
        icon={SparklesIcon}
        tone="text-muted-foreground"
      />
      <InsightList
        title="Strengths to confirm"
        items={insights.strengths}
        icon={CheckCircle2Icon}
        tone="text-good"
      />

      {extractionEnabled && extracted.length > 0 ? (
        <StudioSection title={`Generated questions (${extracted.length})`} defaultOpen>
          <div className="mb-1.5 flex justify-end">
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                onAddQuestions(extracted.map((q) => ({ text: q.text, category: q.category })))
              }
              className={cn(
                'inline-flex items-center gap-1 bg-primary px-2 py-1 font-medium text-primary-foreground',
                RADIUS_CTRL,
                chromeText.xs,
              )}
            >
              <PlusIcon className="h-3 w-3" /> Add all to bank
            </button>
          </div>
          <ul className="flex flex-col gap-1">
            {extracted.map((q) => (
              <li
                key={q.id}
                className={cn(
                  'flex items-start gap-1.5 border border-edge bg-muted px-2 py-1',
                  RADIUS_SHELL,
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-ink', chromeText.sm)}>{q.text}</span>
                  <span className={cn('block text-muted-foreground', chromeText.xs)}>
                    {q.category} · {q.rationale}
                  </span>
                </span>
                <Tooltip label="Add to bank">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Add "${q.text}" to bank`}
                    onClick={() => onAddQuestions([{ text: q.text, category: q.category }])}
                    className={cn(
                      'grid h-6 w-6 shrink-0 place-items-center border border-edge bg-secondary text-ink2 hover:text-ink',
                      RADIUS_CTRL,
                    )}
                  >
                    <PlusIcon className="h-3 w-3" />
                  </button>
                </Tooltip>
              </li>
            ))}
          </ul>
        </StudioSection>
      ) : null}
    </>
  );
}
