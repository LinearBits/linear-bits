import { useMemo } from 'react';
import { diffLines } from 'diff';
import { cn } from '@/lib/utils/cn';

export interface SubmissionDiffViewProps {
  readonly baseLabel: string;
  readonly targetLabel: string;
  readonly baseCode: string;
  readonly targetCode: string;
}

/**
 * Compact line-by-line unified diff comparing two submissions (e.g., brute-force vs optimal).
 */
export function SubmissionDiffView({
  baseLabel,
  targetLabel,
  baseCode,
  targetCode,
}: SubmissionDiffViewProps) {
  const { hunks, addedLines, removedLines } = useMemo(() => {
    const parts = diffLines(baseCode, targetCode);
    let added = 0;
    let removed = 0;
    const rows: Array<{ kind: 'add' | 'remove' | 'same'; text: string }> = [];
    for (const part of parts) {
      const lines = part.value.replace(/\n$/, '').split('\n');
      const kind = part.added ? 'add' : part.removed ? 'remove' : 'same';
      if (kind === 'add') added += lines.length;
      else if (kind === 'remove') removed += lines.length;
      for (const line of lines) {
        rows.push({ kind, text: line });
      }
    }
    return { hunks: rows.slice(0, 120), addedLines: added, removedLines: removed };
  }, [baseCode, targetCode]);

  return (
    <div
      data-testid="submission-diff-view"
      className="mt-2 overflow-hidden rounded-md border border-edge bg-bg text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge bg-panel2/70 px-2.5 py-1.5">
        <span className="font-medium text-ink2">
          Diff: {baseLabel} → {targetLabel}
        </span>
        <span className="flex items-center gap-2 font-mono tabular-nums">
          <span className="text-good">+{addedLines}</span>
          <span className="text-bad">-{removedLines}</span>
        </span>
      </div>
      <div className="max-h-56 overflow-auto font-mono text-xs leading-relaxed">
        {hunks.map((row, idx) => (
          <div
            key={idx}
            className={cn(
              'whitespace-pre px-2.5 py-0.5',
              row.kind === 'add' && 'bg-goodbg text-good',
              row.kind === 'remove' && 'bg-badbg text-bad',
              row.kind === 'same' && 'text-ink2',
            )}
          >
            <span className="me-2 inline-block w-3 select-none opacity-70">
              {row.kind === 'add' ? '+' : row.kind === 'remove' ? '-' : ' '}
            </span>
            {row.text}
          </div>
        ))}
      </div>
    </div>
  );
}
