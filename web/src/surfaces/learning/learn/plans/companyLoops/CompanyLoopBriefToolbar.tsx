import { CheckIcon, CopyIcon, FlameIcon } from 'lucide-react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import type { CompanyInterviewRound, CompanyLoopLevel } from '@/platform/api/companyLoopsApi';

export interface CompanyLoopBriefToolbarProps {
  readonly companyName: string;
  readonly level: CompanyLoopLevel;
  readonly rounds: readonly CompanyInterviewRound[];
  readonly completedSet: ReadonlySet<string>;
  readonly notes: string;
  readonly locked: boolean;
}

function buildCompanyLoopMarkdown(params: {
  companyName: string;
  level: CompanyLoopLevel;
  rounds: readonly CompanyInterviewRound[];
  completedSet: ReadonlySet<string>;
  notes: string;
}): string {
  const doneCount = params.rounds.filter((r) => params.completedSet.has(r.id)).length;
  const pct = params.rounds.length > 0 ? Math.round((doneCount / params.rounds.length) * 100) : 0;
  const lines = [
    `# ${params.companyName} Interview Loop Playbook (${params.level.toUpperCase()})`,
    `Readiness: ${doneCount}/${params.rounds.length} rounds (${pct}%)`,
    '',
    '## Rounds Checklist',
    ...params.rounds.map((round) => {
      const box = params.completedSet.has(round.id) ? '[x]' : '[ ]';
      const highCut = round.highCut ? ' [HIGH-CUT]' : '';
      return `- ${box} **${round.title}** (${round.durationMinutes}m)${highCut} — ${round.summary}`;
    }),
  ];
  if (params.notes.trim()) {
    lines.push('', '## Personal Loop Notes', params.notes.trim());
  }
  return lines.join('\n');
}

/**
 * Surfaces the highest-cut unfinished round to focus on next plus 1-click
 * Markdown export of the full company loop checklist & notes.
 */
export function CompanyLoopBriefToolbar({
  companyName,
  level,
  rounds,
  completedSet,
  notes,
  locked,
}: CompanyLoopBriefToolbarProps) {
  const { copied, copy } = useCopyFeedback(1800);

  if (locked || rounds.length === 0) return null;

  const remaining = rounds.filter((r) => !completedSet.has(r.id));
  const priorityRound = remaining.find((r) => r.highCut) ?? remaining[0] ?? null;
  const readinessPct = Math.round(((rounds.length - remaining.length) / rounds.length) * 100);

  return (
    <div
      data-testid="company-loop-brief-toolbar"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-edge bg-surface-100 px-3.5 py-2.5 text-xs"
    >
      <div className="min-w-0 flex-1">
        {priorityRound ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded border border-warn/35 bg-warnbg px-1.5 py-0.5 font-semibold text-warn">
              <FlameIcon className="size-3.5" aria-hidden="true" />
              {priorityRound.highCut ? 'High-cut priority' : 'Next round'}
            </span>
            <strong className="text-ink">{priorityRound.title}</strong>
            <span className="font-mono tabular-nums text-ink3">
              ({priorityRound.durationMinutes}m · {readinessPct}% loop ready)
            </span>
          </div>
        ) : (
          <span className="font-semibold text-good">
            All {rounds.length} rounds checked off — loop ready ({readinessPct}%)!
          </span>
        )}
      </div>

      <button
        tabIndex={0}
        type="button"
        data-testid="copy-loop-brief-btn"
        onClick={() =>
          void copy(
            buildCompanyLoopMarkdown({
              companyName,
              level,
              rounds,
              completedSet,
              notes,
            }),
          )
        }
        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 py-1.5 text-xs font-medium text-ink2 transition-[color,border-color,transform] duration-150 hover:border-border-control-hover hover:text-ink active:scale-[0.98]"
      >
        {copied ? (
          <>
            <CheckIcon className="size-3.5 text-good" aria-hidden="true" />
            <span>Copied loop brief</span>
          </>
        ) : (
          <>
            <CopyIcon className="size-3.5" aria-hidden="true" />
            <span>Copy loop brief (.md)</span>
          </>
        )}
      </button>
    </div>
  );
}
